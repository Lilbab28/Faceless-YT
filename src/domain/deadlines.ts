/**
 * The deadline sweep.
 *
 * Turns projects, variations and applications into one ranked list of "things
 * that cost you money if you ignore them". This is the product's front page and
 * the reason someone opens it at 6am in a van.
 */

import { addDays, daysBetween, daysUntil, formatDate, today } from './calendar.js';
import { formatPence } from './money.js';
import { assessPosition } from './payment.js';
import {
  amountAtRisk, assessTimeBar, quotationDeadline, verbalConfirmationDeadline,
} from './variation.js';
import type {
  ContractProfile, Deadline, ISODate, PayerNotice, PaymentApplication, Project,
  Severity, Variation,
} from './types.js';

/** Map days-remaining onto a severity band. Money raises the temperature. */
function severityFor(days: number, atRiskPence: number, conditionPrecedent = false): Severity {
  if (days < 0) return 'missed';
  if (days <= (conditionPrecedent ? 5 : 2)) return 'critical';
  if (days <= 7) return 'urgent';
  if (days <= 14) return 'soon';
  if (atRiskPence > 2_500_000 && days <= 21) return 'soon';
  return 'ok';
}

export const SEVERITY_RANK: Record<Severity, number> = {
  missed: 0, critical: 1, urgent: 2, soon: 3, ok: 4,
};

export function variationDeadlines(
  project: Project,
  variations: Variation[],
  asOf: ISODate = today(),
): Deadline[] {
  const profile = project.contract;
  const out: Deadline[] = [];

  for (const v of variations) {
    if (v.status === 'abandoned' || v.status === 'paid') continue;
    const risk = amountAtRisk(v);

    // --- Notice of the variation / compensation event ---
    const bar = assessTimeBar(v, profile, asOf);
    if (!bar.satisfied) {
      out.push({
        kind: 'variation_notice',
        projectId: project.id,
        subjectId: v.id,
        subjectRef: v.ref,
        title: `Notify variation: ${v.title}`,
        consequence: bar.consequence,
        dueDate: bar.deadline,
        daysRemaining: bar.daysRemaining,
        severity: bar.severity,
        amountAtRiskPence: risk,
        authority: bar.authority,
        action: bar.isConditionPrecedent
          ? 'Serve the compensation event notice today. Do not wait for the quotation to be priced.'
          : 'Serve the variation notice, then price it.',
      });
    }

    // --- Confirmation of a verbal instruction ---
    //
    // A verbal instruction is worth nothing until it is confirmed in writing.
    // This is the highest-frequency, lowest-effort save in the whole product:
    // the subbie was told "just do it" on Tuesday and has 7 days to paper it.
    const cviDate = verbalConfirmationDeadline(v, profile);
    if (cviDate && !v.notifiedAt) {
      const days = daysBetween(asOf, cviDate);
      out.push({
        kind: 'verbal_confirmation',
        projectId: project.id,
        subjectId: v.id,
        subjectRef: v.ref,
        title: `Confirm verbal instruction in writing: ${v.title}`,
        consequence:
          'A verbal instruction is unenforceable until confirmed in writing. Without a CVI the payer can simply deny the conversation happened.',
        dueDate: cviDate,
        daysRemaining: days,
        severity: severityFor(days, risk),
        amountAtRiskPence: risk,
        authority: `Contract — confirm within ${profile.verbalConfirmDays} days; payer has ${profile.verbalDissentDays} days to dissent`,
        action: `Send the CVI to ${v.instructedBy ?? 'the instructing party'} today. If they do not dissent within ${profile.verbalDissentDays} days it takes effect.`,
      });
    }

    // --- Quotation ---
    const quoteDate = quotationDeadline(v, profile);
    if (quoteDate && !v.quotedAt && v.status !== 'agreed') {
      const days = daysUntil(quoteDate, profile.quotationBasis, asOf);
      out.push({
        kind: 'quotation',
        projectId: project.id,
        subjectId: v.id,
        subjectRef: v.ref,
        title: `Submit quotation for ${v.ref}`,
        consequence:
          profile.form === 'NEC4_Sub'
            ? 'If you do not quote in time the Contractor may assess the compensation event itself — and its assessment will not be generous.'
            : 'Late quotations invite the payer to value the work themselves at their own rates.',
        dueDate: quoteDate,
        daysRemaining: days,
        severity: severityFor(days, risk),
        amountAtRiskPence: risk,
        authority: `Contract — quotation within ${profile.quotationDays} days of notification`,
        action: 'Price the variation and submit the quotation.',
      });
    }
  }

  return out;
}

export function applicationDeadlines(
  project: Project,
  apps: PaymentApplication[],
  noticesByApp: Map<string, PayerNotice[]>,
  asOf: ISODate = today(),
): Deadline[] {
  const profile = project.contract;
  const out: Deadline[] = [];

  for (const app of apps) {
    if (app.status === 'paid') continue;
    const notices = noticesByApp.get(app.id) ?? [];
    const pos = assessPosition(app, profile, notices, asOf);

    // --- Not yet submitted: the application itself is the deadline ---
    if (!app.submittedAt) {
      const days = daysBetween(asOf, app.valuationDate);
      out.push({
        kind: 'application_submission',
        projectId: project.id,
        subjectId: app.id,
        subjectRef: app.ref,
        title: `Submit ${app.ref}`,
        consequence:
          'Miss the application date and you wait a whole cycle — typically another month of financing your own work. Late applications are also easier for the payer to reject outright.',
        dueDate: app.valuationDate,
        daysRemaining: days,
        severity: severityFor(days, app.netAppliedPence),
        amountAtRiskPence: app.netAppliedPence,
        authority: profile.applicationDayOfMonth
          ? `Contract — applications due on the ${profile.applicationDayOfMonth}th`
          : 'Contract — application due date',
        action: 'Review the draft application and submit it.',
      });
      continue;
    }

    // --- Watch for the payer's payment notice ---
    //
    // We alert the DAY AFTER the deadline, because the valuable event is the
    // payer's silence, not their notice.
    if (!pos.paymentNotice) {
      const checkDate = addDays(pos.paymentNoticeDeadline, 1, 'calendar');
      const days = daysBetween(asOf, checkDate);
      if (days >= -30) {
        const missed = days < 0;
        out.push({
          kind: missed ? 'serve_default_notice' : 'check_payment_notice',
          projectId: project.id,
          subjectId: app.id,
          subjectRef: app.ref,
          title: missed
            ? `Payer served no payment notice on ${app.ref} — your figure stands`
            : `Payment notice due from payer on ${app.ref}`,
          consequence: missed
            ? `The payer failed to serve a payment notice within ${profile.paymentNoticeDays} days of the due date. Under s110B your application becomes the notified sum: ${formatPence(pos.notifiedSumPence)} is payable unless they serve a valid pay less notice by ${formatDate(pos.payLessNoticeDeadline)}.`
            : 'If the payer serves nothing, your applied sum becomes the notified sum. Log any notice the moment it arrives.',
          dueDate: checkDate,
          daysRemaining: days,
          severity: missed ? 'urgent' : severityFor(days, app.netAppliedPence),
          amountAtRiskPence: pos.notifiedSumPence,
          authority: 'HGCRA 1996 s110A / s110B',
          action: missed
            ? 'Do not chase for a certificate. Diarise the pay less deadline and prepare to demand the notified sum in full.'
            : 'Check post and email for a payment notice and log it here.',
        });
      }
    }

    // --- The pay less deadline: the moment the money crystallises ---
    if (!pos.payLessNotice && pos.shortfallPence > 0) {
      const days = daysBetween(asOf, pos.payLessNoticeDeadline);
      out.push({
        kind: 'check_pay_less_notice',
        projectId: project.id,
        subjectId: app.id,
        subjectRef: app.ref,
        title: `Pay less notice deadline on ${app.ref}`,
        consequence:
          days >= 0
            ? `If no valid pay less notice lands by ${formatDate(pos.payLessNoticeDeadline)}, the payer must pay the notified sum in full by ${formatDate(pos.finalDateForPayment)}, whatever they think the work is worth.`
            : `The pay less deadline passed with no valid notice. ${formatPence(pos.notifiedSumPence)} is now payable in full by ${formatDate(pos.finalDateForPayment)}.`,
        dueDate: pos.payLessNoticeDeadline,
        daysRemaining: days,
        severity: days < 0 ? 'ok' : severityFor(days, pos.notifiedSumPence),
        amountAtRiskPence: pos.notifiedSumPence,
        authority: 'HGCRA 1996 s111',
        action:
          days >= 0
            ? 'Log any pay less notice immediately so its validity can be assessed.'
            : 'Prepare the demand for the notified sum.',
      });
    }

    // --- Final date for payment ---
    if (pos.shortfallPence > 0) {
      const days = daysBetween(asOf, pos.finalDateForPayment);
      out.push({
        kind: 'payment_due',
        projectId: project.id,
        subjectId: app.id,
        subjectRef: app.ref,
        title: `${app.ref} — ${formatPence(pos.notifiedSumPence)} due`,
        consequence:
          days < 0
            ? `Overdue by ${Math.abs(days)} days. Statutory interest is running and you have the right to suspend performance on 7 days' notice.`
            : 'Final date for payment under the contract.',
        dueDate: pos.finalDateForPayment,
        daysRemaining: days,
        severity: days < 0 ? 'critical' : severityFor(days, pos.shortfallPence),
        amountAtRiskPence: pos.shortfallPence,
        authority: 'HGCRA 1996 s111(1) — the notified sum must be paid by the final date',
        action:
          days < 0
            ? pos.smashAndGrabAvailable
              ? 'No valid notices were served. Demand the notified sum in full, then refer to adjudication if unpaid.'
              : 'Chase payment and start the interest clock.'
            : 'Monitor.',
      });
    }

    // --- Right to suspend ---
    if (pos.suspensionRightAccrued && pos.earliestSuspensionDate) {
      out.push({
        kind: 'suspension_notice',
        projectId: project.id,
        subjectId: app.id,
        subjectRef: app.ref,
        title: `Right to suspend has accrued on ${app.ref}`,
        consequence:
          'You may suspend performance after giving 7 days\' notice, and recover your costs and an extension of time for doing so. Suspending without the notice is a repudiatory breach — the notice is not optional.',
        dueDate: pos.earliestSuspensionDate,
        daysRemaining: daysBetween(asOf, pos.earliestSuspensionDate),
        severity: 'urgent',
        amountAtRiskPence: pos.shortfallPence,
        authority: 'HGCRA 1996 s112',
        action: `Serve the notice of intention to suspend. You may stop work from ${formatDate(pos.earliestSuspensionDate)} if still unpaid.`,
      });
    }
  }

  return out;
}

export interface SweepInput {
  project: Project;
  variations: Variation[];
  applications: PaymentApplication[];
  noticesByApp: Map<string, PayerNotice[]>;
}

/** Sweep one project. Sorted worst-first, then by money. */
export function sweepProject(input: SweepInput, asOf: ISODate = today()): Deadline[] {
  return sortDeadlines([
    ...variationDeadlines(input.project, input.variations, asOf),
    ...applicationDeadlines(input.project, input.applications, input.noticesByApp, asOf),
  ]);
}

export function sortDeadlines(deadlines: Deadline[]): Deadline[] {
  return [...deadlines].sort((a, b) => {
    const rank = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (rank !== 0) return rank;
    if (a.daysRemaining !== b.daysRemaining) return a.daysRemaining - b.daysRemaining;
    return b.amountAtRiskPence - a.amountAtRiskPence;
  });
}

/** Headline numbers for the dashboard. */
export interface RiskSummary {
  totalAtRiskPence: number;
  criticalCount: number;
  missedCount: number;
  /** Money recoverable purely because the payer missed its own notice deadlines. */
  smashAndGrabPence: number;
  unnotifiedVariationPence: number;
  overduePence: number;
}

export function summarise(
  deadlines: Deadline[],
  positions: { smashAndGrabAvailable: boolean; shortfallPence: number }[],
  variations: Variation[],
  profile: ContractProfile,
  asOf: ISODate = today(),
): RiskSummary {
  const unnotified = variations
    .filter((v) => !v.notifiedAt && v.status !== 'abandoned')
    .filter((v) => assessTimeBar(v, profile, asOf).severity !== 'ok')
    .reduce((sum, v) => sum + amountAtRisk(v), 0);

  return {
    totalAtRiskPence: deadlines
      .filter((d) => d.severity !== 'ok')
      .reduce((sum, d) => sum + d.amountAtRiskPence, 0),
    criticalCount: deadlines.filter((d) => d.severity === 'critical').length,
    missedCount: deadlines.filter((d) => d.severity === 'missed').length,
    smashAndGrabPence: positions
      .filter((p) => p.smashAndGrabAvailable)
      .reduce((sum, p) => sum + p.shortfallPence, 0),
    unnotifiedVariationPence: unnotified,
    overduePence: deadlines
      .filter((d) => d.kind === 'payment_due' && d.daysRemaining < 0)
      .reduce((sum, d) => sum + d.amountAtRiskPence, 0),
  };
}
