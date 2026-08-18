/**
 * Application services — the operations the UI and the nightly sweep both use.
 * Keeps route handlers thin and keeps the orchestration testable.
 */

import { today } from '../domain/calendar.js';
import { sweepProject, summarise, type RiskSummary } from '../domain/deadlines.js';
import { claimedValue, netValue } from '../domain/variation.js';
import { assessPosition } from '../domain/payment.js';
import { poundsToPence } from '../domain/money.js';
import * as repo from '../db/repo.js';
import { triageEvidence, type TriageCandidate } from '../agent/triage.js';
import { valueVariation } from '../agent/valuation.js';
import { analyseNotice } from '../agent/noticeAnalysis.js';
import { draftNarrative } from '../agent/drafting.js';
import { isSupportedImage, readPhotos } from '../agent/vision.js';
import * as templates from '../documents/templates.js';
import type {
  Deadline, PaymentApplication, PaymentPosition, Project, Variation,
} from '../domain/types.js';

export interface ProjectDashboard {
  project: Project;
  deadlines: Deadline[];
  summary: RiskSummary;
  variations: Variation[];
  applications: (PaymentApplication & { position: PaymentPosition })[];
  untriagedCount: number;
}

export function buildDashboard(projectId: string, asOf = today()): ProjectDashboard {
  const project = repo.getProject(projectId);
  if (!project) throw new Error(`Project ${projectId} not found`);

  const variations = repo.listVariations(projectId);
  const applications = repo.listApplications(projectId);
  const noticesByApp = repo.noticesByApplication(projectId);

  const deadlines = sweepProject(
    { project, variations, applications, noticesByApp }, asOf,
  );

  const withPositions = applications.map((app) => ({
    ...app,
    position: assessPosition(app, project.contract, noticesByApp.get(app.id) ?? [], asOf),
  }));

  return {
    project,
    deadlines,
    summary: summarise(
      deadlines,
      withPositions.map((a) => a.position),
      variations,
      project.contract,
      asOf,
    ),
    variations,
    applications: withPositions,
    untriagedCount: repo.listEvidence(projectId, { untriagedOnly: true }).length,
  };
}

/**
 * Run triage over untriaged evidence and create variations for candidates.
 *
 * Candidates are created in 'detected' status — visible to the subcontractor,
 * not yet notified to anyone. Nothing leaves the building without a human.
 */
export async function runTriage(projectId: string, asOf = today()): Promise<{
  created: Variation[];
  summary: string;
  discarded: number;
  photosRead: number;
}> {
  const project = repo.getProject(projectId);
  if (!project) throw new Error(`Project ${projectId} not found`);

  const pending = repo.listEvidence(projectId, { untriagedOnly: true });
  if (!pending.length) {
    return { created: [], summary: 'Nothing new to review.', discarded: 0, photosRead: 0 };
  }

  // Photos arrive described by nobody. Read them first so triage reasons over
  // what the images actually show rather than "[photo attached]".
  const photosRead = await describePendingPhotos(pending);

  const result = await triageEvidence(project, pending, asOf);
  const validIds = new Set(pending.map((e) => e.id));
  const created: Variation[] = [];

  for (const candidate of result.candidates) {
    if (!candidate.is_variation) continue;
    created.push(createVariationFromCandidate(project, candidate, validIds));
  }

  // Only close off evidence the model actually saw and explicitly discarded.
  const discarded = result.discarded_evidence_ids.filter((id) => validIds.has(id));
  repo.markEvidenceTriaged(discarded, null);

  return { created, summary: result.summary, discarded: discarded.length, photosRead };
}

/**
 * Run the vision pass over any evidence carrying undescribed photos, and fold
 * the descriptions into the evidence text so triage can read them.
 *
 * Failures here are logged and swallowed: an unreadable photo must never block
 * triage of the message it arrived with, which is usually where the money is.
 */
async function describePendingPhotos(pending: ReturnType<typeof repo.listEvidence>): Promise<number> {
  let count = 0;

  for (const evidence of pending) {
    const photos = evidence.attachments.filter(
      (a) => isSupportedImage(a.mediaType) && !a.description,
    );
    if (!photos.length) continue;

    try {
      const readings = await readPhotos(
        photos.map((p) => ({ path: p.path, mediaType: p.mediaType })),
        evidence.content,
      );

      const described = evidence.attachments.map((a) => {
        const index = photos.indexOf(a);
        const reading = index >= 0 ? readings[index] : undefined;
        if (!reading) return a;
        count++;
        return {
          ...a,
          description: [
            reading.description,
            reading.measurements_shown.length ? `Measurements shown: ${reading.measurements_shown.join('; ')}.` : '',
            reading.visible_features.length ? `Visible: ${reading.visible_features.join('; ')}.` : '',
          ].filter(Boolean).join(' '),
        };
      });

      // Keep the in-memory copy in step so triage sees the descriptions too,
      // and persist both so the UI shows them without a second vision pass.
      evidence.attachments = described;
      evidence.content = [
        evidence.content.replace(/\n?\[photo attached\]/g, ''),
        ...described.filter((a) => a.description).map((a) => `[photo] ${a.description}`),
      ].filter(Boolean).join('\n');
      repo.updateEvidenceAttachments(evidence.id, described);
      repo.updateEvidenceContent(evidence.id, evidence.content);
    } catch (err) {
      console.error(`[triage] could not read photos on ${evidence.id}:`, (err as Error).message);
    }
  }

  return count;
}

function createVariationFromCandidate(
  project: Project,
  candidate: TriageCandidate,
  validEvidenceIds: Set<string>,
): Variation {
  // Rough triage estimate only — a single lump-sum line, replaced the moment
  // the variation is properly priced. It exists so the dashboard can rank by
  // money before anyone has done any work.
  const estimate = poundsToPence(Math.max(0, candidate.estimated_value_gbp));
  const lines = estimate > 0
    ? [{
        description: `${candidate.title} (preliminary estimate — not yet priced)`,
        quantity: 1,
        unit: 'item',
        ratePence: estimate,
        basis: 'fair_rates' as const,
      }]
    : [];

  const variation = repo.insertVariation({
    projectId: project.id,
    ref: repo.nextVariationRef(project.id),
    title: candidate.title,
    description: candidate.description,
    status: 'detected',
    instructedAt: candidate.instructed_date,
    awareOfAt: candidate.aware_of_date,
    wasVerbal: candidate.was_verbal ? 1 : 0,
    instructedBy: candidate.instructed_by,
    authorityConfirmed: candidate.authority_doubt ? 0 : 1,
    notifiedAt: null,
    quotedAt: null,
    lines,
    netValuePence: netValue(lines),
    ohpPercent: 0,
    claimedValuePence: netValue(lines),
    agreedValuePence: null,
    delayDays: candidate.delay_days,
    scopeConfidence: candidate.scope_confidence,
    agentRationale: [
      candidate.rationale,
      candidate.missing_evidence.length
        ? `\n\nTo strengthen this claim, capture: ${candidate.missing_evidence.join('; ')}.`
        : '',
    ].join(''),
  });

  const linked = candidate.evidence_ids.filter((id) => validEvidenceIds.has(id));
  repo.markEvidenceTriaged(linked, variation.id);
  return variation;
}

/** Price a variation and store the build-up. */
export async function priceVariation(variationId: string) {
  const variation = repo.getVariation(variationId);
  if (!variation) throw new Error('Variation not found');
  const project = repo.getProject(variation.projectId);
  if (!project) throw new Error('Project not found');

  const evidence = repo.listEvidenceForVariation(variationId);
  const { result, lines } = await valueVariation(project, variation, evidence);

  const net = netValue(lines);
  const claimed = claimedValue(lines, result.ohp_percent);

  repo.updateVariation(variationId, {
    lines,
    netValuePence: net,
    ohpPercent: result.ohp_percent,
    claimedValuePence: claimed,
    delayDays: result.delay_days,
  });

  return { valuation: result, variation: repo.getVariation(variationId)! };
}

/** Generate a document, store it, and return it. Never sends anything. */
export async function generateDocument(
  kind: templates.DocumentKind,
  opts: { variationId?: string; applicationId?: string; asOf?: string },
): Promise<repo.DocumentRecord> {
  const asOf = opts.asOf ?? today();

  if (kind === 'cvi' || kind === 'variation_notice' || kind === 'quotation') {
    if (!opts.variationId) throw new Error(`${kind} requires a variation`);
    const variation = repo.getVariation(opts.variationId);
    if (!variation) throw new Error('Variation not found');
    const project = repo.getProject(variation.projectId)!;
    const evidence = repo.listEvidenceForVariation(variation.id);

    const { narrative } = await draftNarrative(kind, project, variation, evidence);

    let doc: templates.DraftedDocument;
    if (kind === 'cvi') {
      doc = templates.confirmationOfVerbalInstruction(project, variation, narrative, asOf);
    } else if (kind === 'variation_notice') {
      doc = templates.variationNotice(project, variation, narrative, asOf);
    } else {
      doc = templates.quotation(project, variation, narrative, [], asOf);
    }

    return repo.insertDocument({
      projectId: project.id, subjectId: variation.id,
      kind: doc.kind, title: doc.title, body: doc.body, sentAt: null,
    });
  }

  if (!opts.applicationId) throw new Error(`${kind} requires an application`);
  const app = repo.getApplication(opts.applicationId);
  if (!app) throw new Error('Application not found');
  const project = repo.getProject(app.projectId)!;
  const position = assessPosition(app, project.contract, repo.listNotices(app.id), asOf);

  let doc: templates.DraftedDocument;
  switch (kind) {
    case 'payment_application': {
      const included = repo.listVariations(project.id)
        .filter((v) => app.variationIds.includes(v.id));
      doc = templates.paymentApplication(project, app, position, included, asOf);
      break;
    }
    case 'notified_sum_demand':
      doc = templates.notifiedSumDemand(project, app, position, asOf);
      break;
    case 'suspension_notice':
      doc = templates.suspensionNotice(project, app, position, asOf);
      break;
    case 'chaser': {
      const overdue = Math.max(
        0,
        Math.round(
          (Date.parse(asOf) - Date.parse(position.finalDateForPayment)) / 86_400_000,
        ),
      );
      doc = templates.chaser(project, app, position, overdue, asOf);
      break;
    }
    default:
      throw new Error(`Unsupported document kind: ${kind}`);
  }

  return repo.insertDocument({
    projectId: project.id, subjectId: app.id,
    kind: doc.kind, title: doc.title, body: doc.body, sentAt: null,
  });
}

/** Log an incoming payer notice, with the agent's validity assessment. */
export async function logPayerNotice(
  applicationId: string,
  body: string,
  receivedAt: string,
) {
  const app = repo.getApplication(applicationId);
  if (!app) throw new Error('Application not found');
  const project = repo.getProject(app.projectId)!;

  const assessed = await analyseNotice(project, app, body, receivedAt);
  const notice = repo.insertNotice(assessed.notice);

  repo.updateApplication(app.id, {
    status: notice.kind === 'pay_less_notice' ? 'payless_received' : 'notice_received',
  });

  const position = assessPosition(
    app, project.contract, repo.listNotices(app.id), today(),
  );

  return { notice, analysis: assessed.analysis, arguable: assessed.arguable, inTime: assessed.inTime, position };
}

/** Mark a variation as notified, on the date it was actually served. */
export function markNotified(variationId: string, date = today()): void {
  repo.updateVariation(variationId, { notifiedAt: date, status: 'notified' });
}

export function markQuoted(variationId: string, date = today()): void {
  repo.updateVariation(variationId, { quotedAt: date, status: 'quoted' });
}
