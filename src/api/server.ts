import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getDb } from '../db/index.js';
import * as repo from '../db/repo.js';
import * as service from './service.js';
import { webhookRouter } from './webhooks.js';
import { today } from '../domain/calendar.js';
import { CONTRACT_FORM_DEFAULTS, CONTRACT_FORM_LABELS } from '../domain/contractForms.js';
import { poundsToPence } from '../domain/money.js';
import { assessTimeBar } from '../domain/variation.js';
import type { ContractForm } from '../domain/types.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();

// Mounted before express.json: Twilio posts form-encoded bodies, and the
// signature is computed over those exact parameters.
app.use('/webhooks', webhookRouter());

app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(here, '../../public')));

getDb();

/** Route params are always present for a matched route; this keeps strict mode happy. */
const param = (req: express.Request, name: string): string => {
  const value = req.params[name];
  if (!value) throw new Error(`Missing route parameter: ${name}`);
  return value;
};

/** Wrap async handlers so a rejected promise becomes a 500, not a hung request. */
type Handler = (req: express.Request, res: express.Response) => Promise<unknown>;
const wrap = (fn: Handler) => (req: express.Request, res: express.Response) => {
  fn(req, res).catch((err: Error) => {
    console.error(`[${req.method} ${req.path}]`, err.message);
    if (!res.headersSent) res.status(500).json({ error: err.message });
  });
};

// ------------------------------------------------------------------ meta

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    today: today(),
    aiConfigured: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
    whatsappConfigured: Boolean(
      process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WEBHOOK_URL,
    ),
  });
});

app.get('/api/contract-forms', (_req, res) => {
  res.json(
    Object.entries(CONTRACT_FORM_LABELS).map(([form, label]) => ({
      form,
      label,
      defaults: CONTRACT_FORM_DEFAULTS[form as ContractForm],
    })),
  );
});

// -------------------------------------------------------------- projects

app.get('/api/projects', (_req, res) => {
  res.json(repo.listProjects().map((p) => {
    const dash = service.buildDashboard(p.id);
    return { ...p, summary: dash.summary, deadlineCount: dash.deadlines.length };
  }));
});

app.post('/api/projects', (req, res) => {
  const b = req.body ?? {};
  const form = (b.form ?? 'JCT_SBCSub') as ContractForm;
  const base = CONTRACT_FORM_DEFAULTS[form];
  if (!base) return res.status(400).json({ error: `Unknown contract form: ${form}` });

  const project = repo.insertProject({
    name: b.name ?? 'Untitled project',
    siteAddress: b.siteAddress ?? '',
    mainContractor: b.mainContractor ?? '',
    subcontractorName: b.subcontractorName ?? '',
    contractSumPence: poundsToPence(Number(b.contractSumGbp ?? 0)),
    startDate: b.startDate ?? today(),
    contract: { ...base, ...(b.contractOverrides ?? {}) },
    contractNotes: b.contractNotes ?? '',
  });
  res.status(201).json(project);
});

app.get('/api/projects/:id', wrap(async (req, res) => {
  res.json(service.buildDashboard(param(req, 'id'), (req.query.asOf as string) ?? today()));
}));

// -------------------------------------------------------------- contacts

app.get('/api/projects/:id/contacts', (req, res) => {
  res.json(repo.listContacts(param(req, 'id')));
});

app.post('/api/projects/:id/contacts', (req, res) => {
  const b = req.body ?? {};
  if (!b.phone || !b.name) {
    return res.status(400).json({ error: 'phone and name are required' });
  }
  // Stored in E.164 so it matches what Twilio sends after the whatsapp: prefix
  // is stripped. A number saved as 07700 900123 would never match +447700900123.
  const phone = String(b.phone).replace(/[^\d+]/g, '');
  if (!phone.startsWith('+')) {
    return res.status(400).json({
      error: 'Phone must be in international format, e.g. +447700900123',
    });
  }
  try {
    res.status(201).json(repo.insertContact({
      projectId: param(req, 'id'),
      phone,
      name: b.name,
      role: b.role ?? '',
      canInstruct: b.canInstruct ? 1 : 0,
      party: b.party ?? 'subcontractor',
    }));
  } catch (err) {
    const message = (err as Error).message;
    if (message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'That number is already on this project.' });
    }
    throw err;
  }
});

app.delete('/api/contacts/:id', (req, res) => {
  repo.deleteContact(param(req, 'id'));
  res.status(204).end();
});

// -------------------------------------------------------------- evidence

app.get('/api/projects/:id/evidence', (req, res) => {
  res.json(repo.listEvidence(req.params.id, { untriagedOnly: req.query.untriaged === '1' }));
});

/**
 * Capture from site. In production this is fed by a WhatsApp webhook and a
 * voice-note transcription — the subbie never opens the app to file evidence,
 * which is the only way this ever gets used.
 */
app.post('/api/projects/:id/evidence', (req, res) => {
  const b = req.body ?? {};
  if (!b.content) return res.status(400).json({ error: 'content is required' });
  res.status(201).json(repo.insertEvidence({
    projectId: req.params.id,
    source: b.source ?? 'note',
    content: b.content,
    author: b.author ?? null,
    occurredAt: b.occurredAt ?? today(),
    attachmentPath: b.attachmentPath ?? null,
    variationId: null,
    triaged: 0,
  }));
});

app.post('/api/projects/:id/triage', wrap(async (req, res) => {
  res.json(await service.runTriage(param(req, 'id'), (req.body?.asOf as string) ?? today()));
}));

// ------------------------------------------------------------ variations

app.get('/api/variations/:id', (req, res) => {
  const variation = repo.getVariation(req.params.id);
  if (!variation) return res.status(404).json({ error: 'Not found' });
  const project = repo.getProject(variation.projectId)!;
  res.json({
    variation,
    evidence: repo.listEvidenceForVariation(variation.id),
    timeBar: assessTimeBar(variation, project.contract),
  });
});

app.patch('/api/variations/:id', (req, res) => {
  repo.updateVariation(req.params.id, req.body ?? {});
  res.json(repo.getVariation(req.params.id));
});

app.post('/api/variations/:id/price', wrap(async (req, res) => {
  res.json(await service.priceVariation(param(req, 'id')));
}));

app.post('/api/variations/:id/notified', (req, res) => {
  service.markNotified(req.params.id, req.body?.date ?? today());
  res.json(repo.getVariation(req.params.id));
});

app.post('/api/variations/:id/quoted', (req, res) => {
  service.markQuoted(req.params.id, req.body?.date ?? today());
  res.json(repo.getVariation(req.params.id));
});

// ---------------------------------------------------------- applications

app.get('/api/applications/:id', (req, res) => {
  const app_ = repo.getApplication(req.params.id);
  if (!app_) return res.status(404).json({ error: 'Not found' });
  res.json({ application: app_, notices: repo.listNotices(app_.id) });
});

app.post('/api/projects/:id/applications', (req, res) => {
  const project = repo.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const b = req.body ?? {};

  const gross = poundsToPence(Number(b.grossValuationGbp ?? 0));
  const previous = poundsToPence(Number(b.previouslyCertifiedGbp ?? 0));
  const retention = Math.round(gross * (project.contract.retentionPercent / 100));

  res.status(201).json(repo.insertApplication({
    projectId: project.id,
    ref: b.ref ?? `App ${repo.listApplications(project.id).length + 1}`,
    valuationDate: b.valuationDate ?? today(),
    submittedAt: b.submittedAt ?? null,
    grossValuationPence: gross,
    previouslyCertifiedPence: previous,
    retentionPence: retention,
    netAppliedPence: gross - previous - retention,
    variationIds: b.variationIds ?? [],
    status: b.submittedAt ? 'submitted' : 'draft',
    paidPence: 0,
    paidAt: null,
  }));
});

app.post('/api/applications/:id/submit', (req, res) => {
  repo.updateApplication(req.params.id, {
    submittedAt: req.body?.date ?? today(), status: 'submitted',
  });
  res.json(repo.getApplication(req.params.id));
});

app.post('/api/applications/:id/payment', (req, res) => {
  const app_ = repo.getApplication(req.params.id);
  if (!app_) return res.status(404).json({ error: 'Not found' });
  const paid = app_.paidPence + poundsToPence(Number(req.body?.amountGbp ?? 0));
  repo.updateApplication(app_.id, {
    paidPence: paid,
    paidAt: req.body?.date ?? today(),
    status: paid >= app_.netAppliedPence ? 'paid' : 'part_paid',
  });
  res.json(repo.getApplication(app_.id));
});

/** Paste in whatever the contractor sent; the agent works out what it is. */
app.post('/api/applications/:id/notices', wrap(async (req, res) => {
  const b = req.body ?? {};
  if (!b.body) return res.status(400).json({ error: 'body is required' });
  res.json(await service.logPayerNotice(param(req, 'id'), b.body, b.receivedAt ?? today()));
}));

// ------------------------------------------------------------- documents

app.get('/api/projects/:id/documents', (req, res) => {
  res.json(repo.listDocuments(req.params.id));
});

app.get('/api/documents/:id', (req, res) => {
  const doc = repo.getDocument(req.params.id);
  if (!doc) return res.status(404).json({ error: 'Not found' });
  res.json(doc);
});

app.post('/api/documents', wrap(async (req, res) => {
  const b = req.body ?? {};
  if (!b.kind) return res.status(400).json({ error: 'kind is required' });
  res.status(201).json(await service.generateDocument(b.kind, {
    variationId: b.variationId, applicationId: b.applicationId, asOf: b.asOf,
  }));
}));

app.post('/api/documents/:id/sent', (req, res) => {
  repo.markDocumentSent(req.params.id);
  const doc = repo.getDocument(req.params.id);
  // Serving a notice is the event that stops the clock — record it against the
  // variation so the deadline disappears from the dashboard.
  if (doc?.subjectId && (doc.kind === 'variation_notice' || doc.kind === 'cvi')) {
    service.markNotified(doc.subjectId, today());
  } else if (doc?.subjectId && doc.kind === 'quotation') {
    service.markQuoted(doc.subjectId, today());
  }
  res.json(doc);
});

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => {
  console.log(`\n  SiteCase running at http://localhost:${port}\n`);
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    console.log('  ⚠  No ANTHROPIC_API_KEY set — deadline tracking works, AI features will fail.');
  }
  if (!process.env.TWILIO_AUTH_TOKEN) {
    console.log('  ⚠  No Twilio credentials — WhatsApp intake is off. See README.');
  }
  console.log('');
});

export { app };
