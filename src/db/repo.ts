/** Repository layer: rows in, domain objects out. */

import { randomUUID } from 'node:crypto';
import { getDb } from './index.js';
import type {
  Evidence, PayerNotice, PaymentApplication, Project, Variation,
} from '../domain/types.js';

export function newId(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

const now = () => new Date().toISOString();

// ---------------------------------------------------------------- projects

type ProjectRow = {
  id: string; name: string; site_address: string; main_contractor: string;
  subcontractor_name: string; contract_sum_pence: number; start_date: string;
  contract_json: string; contract_notes: string; created_at: string;
};

function toProject(r: ProjectRow): Project {
  return {
    id: r.id,
    name: r.name,
    siteAddress: r.site_address,
    mainContractor: r.main_contractor,
    subcontractorName: r.subcontractor_name,
    contractSumPence: r.contract_sum_pence,
    startDate: r.start_date,
    contract: JSON.parse(r.contract_json),
    contractNotes: r.contract_notes,
    createdAt: r.created_at,
  };
}

export function insertProject(p: Omit<Project, 'id' | 'createdAt'> & { id?: string }): Project {
  const db = getDb();
  const id = p.id ?? newId('prj');
  const createdAt = now();
  db.prepare(
    `INSERT INTO projects (id, name, site_address, main_contractor, subcontractor_name,
       contract_sum_pence, start_date, contract_json, contract_notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id, p.name, p.siteAddress, p.mainContractor, p.subcontractorName,
    p.contractSumPence, p.startDate, JSON.stringify(p.contract), p.contractNotes, createdAt,
  );
  return { ...p, id, createdAt };
}

export function getProject(id: string): Project | null {
  const row = getDb().prepare('SELECT * FROM projects WHERE id = ?').get(id) as ProjectRow | undefined;
  return row ? toProject(row) : null;
}

export function listProjects(): Project[] {
  const rows = getDb().prepare('SELECT * FROM projects ORDER BY created_at DESC').all() as ProjectRow[];
  return rows.map(toProject);
}

// -------------------------------------------------------------- variations

type VariationRow = {
  id: string; project_id: string; ref: string; title: string; description: string;
  status: string; instructed_at: string | null; aware_of_at: string; was_verbal: number;
  instructed_by: string | null; authority_confirmed: number; notified_at: string | null;
  quoted_at: string | null; lines_json: string; net_value_pence: number; ohp_percent: number;
  claimed_value_pence: number; agreed_value_pence: number | null; delay_days: number;
  scope_confidence: number; agent_rationale: string; created_at: string;
};

function toVariation(r: VariationRow): Variation {
  return {
    id: r.id,
    projectId: r.project_id,
    ref: r.ref,
    title: r.title,
    description: r.description,
    status: r.status as Variation['status'],
    instructedAt: r.instructed_at,
    awareOfAt: r.aware_of_at,
    wasVerbal: r.was_verbal ? 1 : 0,
    instructedBy: r.instructed_by,
    authorityConfirmed: r.authority_confirmed ? 1 : 0,
    notifiedAt: r.notified_at,
    quotedAt: r.quoted_at,
    lines: JSON.parse(r.lines_json),
    netValuePence: r.net_value_pence,
    ohpPercent: r.ohp_percent,
    claimedValuePence: r.claimed_value_pence,
    agreedValuePence: r.agreed_value_pence,
    delayDays: r.delay_days,
    scopeConfidence: r.scope_confidence,
    agentRationale: r.agent_rationale,
    createdAt: r.created_at,
  };
}

export function insertVariation(v: Omit<Variation, 'id' | 'createdAt'> & { id?: string }): Variation {
  const db = getDb();
  const id = v.id ?? newId('var');
  const createdAt = now();
  db.prepare(
    `INSERT INTO variations (id, project_id, ref, title, description, status, instructed_at,
       aware_of_at, was_verbal, instructed_by, authority_confirmed, notified_at, quoted_at,
       lines_json, net_value_pence, ohp_percent, claimed_value_pence, agreed_value_pence,
       delay_days, scope_confidence, agent_rationale, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    id, v.projectId, v.ref, v.title, v.description, v.status, v.instructedAt,
    v.awareOfAt, v.wasVerbal, v.instructedBy, v.authorityConfirmed, v.notifiedAt, v.quotedAt,
    JSON.stringify(v.lines), v.netValuePence, v.ohpPercent, v.claimedValuePence,
    v.agreedValuePence, v.delayDays, v.scopeConfidence, v.agentRationale, createdAt,
  );
  return { ...v, id, createdAt };
}

const VARIATION_COLUMNS: Record<string, string> = {
  status: 'status', notifiedAt: 'notified_at', quotedAt: 'quoted_at',
  agreedValuePence: 'agreed_value_pence', claimedValuePence: 'claimed_value_pence',
  netValuePence: 'net_value_pence', ohpPercent: 'ohp_percent', lines: 'lines_json',
  title: 'title', description: 'description', delayDays: 'delay_days',
  instructedAt: 'instructed_at', authorityConfirmed: 'authority_confirmed',
  agentRationale: 'agent_rationale', scopeConfidence: 'scope_confidence',
};

export function updateVariation(id: string, patch: Partial<Variation>): void {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(VARIATION_COLUMNS)) {
    if (!(key in patch)) continue;
    const raw = (patch as Record<string, unknown>)[key];
    sets.push(`${column} = ?`);
    values.push(key === 'lines' ? JSON.stringify(raw) : raw);
  }
  if (!sets.length) return;
  values.push(id);
  getDb().prepare(`UPDATE variations SET ${sets.join(', ')} WHERE id = ?`).run(...values);
}

export function getVariation(id: string): Variation | null {
  const row = getDb().prepare('SELECT * FROM variations WHERE id = ?').get(id) as VariationRow | undefined;
  return row ? toVariation(row) : null;
}

export function listVariations(projectId: string): Variation[] {
  const rows = getDb()
    .prepare('SELECT * FROM variations WHERE project_id = ? ORDER BY aware_of_at DESC')
    .all(projectId) as VariationRow[];
  return rows.map(toVariation);
}

/** Next sequential reference, e.g. VO-007. */
export function nextVariationRef(projectId: string): string {
  const row = getDb()
    .prepare('SELECT COUNT(*) AS n FROM variations WHERE project_id = ?')
    .get(projectId) as { n: number };
  return `VO-${String(row.n + 1).padStart(3, '0')}`;
}

// ---------------------------------------------------------------- evidence

type EvidenceRow = {
  id: string; project_id: string; source: string; content: string; author: string | null;
  occurred_at: string; attachment_path: string | null; variation_id: string | null;
  triaged: number; created_at: string;
  attachments_json?: string | null; external_id?: string | null; contact_id?: string | null;
};

function toEvidence(r: EvidenceRow): Evidence {
  return {
    id: r.id, projectId: r.project_id, source: r.source as Evidence['source'],
    content: r.content, author: r.author, occurredAt: r.occurred_at,
    attachmentPath: r.attachment_path, variationId: r.variation_id,
    triaged: r.triaged ? 1 : 0, createdAt: r.created_at,
    attachments: r.attachments_json ? JSON.parse(r.attachments_json) : [],
    externalId: r.external_id ?? null,
    contactId: r.contact_id ?? null,
  };
}

/** Fields intake supplies but the manual form does not. */
export type NewEvidence =
  Omit<Evidence, 'id' | 'createdAt' | 'attachments' | 'externalId' | 'contactId'>
  & Partial<Pick<Evidence, 'attachments' | 'externalId' | 'contactId'>>
  & { id?: string };

export function insertEvidence(e: NewEvidence): Evidence {
  const db = getDb();
  const id = e.id ?? newId('ev');
  const createdAt = now();
  db.prepare(
    `INSERT INTO evidence (id, project_id, source, content, author, occurred_at,
       attachment_path, variation_id, triaged, created_at,
       attachments_json, external_id, contact_id)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(id, e.projectId, e.source, e.content, e.author, e.occurredAt,
    e.attachmentPath, e.variationId, e.triaged, createdAt,
    JSON.stringify(e.attachments ?? []), e.externalId ?? null, e.contactId ?? null);
  return {
    ...e, id, createdAt,
    attachments: e.attachments ?? [],
    externalId: e.externalId ?? null,
    contactId: e.contactId ?? null,
  };
}

export function listEvidence(projectId: string, opts: { untriagedOnly?: boolean } = {}): Evidence[] {
  const sql = opts.untriagedOnly
    ? 'SELECT * FROM evidence WHERE project_id = ? AND triaged = 0 ORDER BY occurred_at ASC'
    : 'SELECT * FROM evidence WHERE project_id = ? ORDER BY occurred_at DESC';
  return (getDb().prepare(sql).all(projectId) as EvidenceRow[]).map(toEvidence);
}

export function listEvidenceForVariation(variationId: string): Evidence[] {
  return (getDb()
    .prepare('SELECT * FROM evidence WHERE variation_id = ? ORDER BY occurred_at ASC')
    .all(variationId) as EvidenceRow[]).map(toEvidence);
}

export function markEvidenceTriaged(ids: string[], variationId: string | null): void {
  if (!ids.length) return;
  const stmt = getDb().prepare('UPDATE evidence SET triaged = 1, variation_id = ? WHERE id = ?');
  const tx = getDb().transaction((rows: string[]) => {
    for (const id of rows) stmt.run(variationId, id);
  });
  tx(ids);
}

// ------------------------------------------------------------ applications

type AppRow = {
  id: string; project_id: string; ref: string; valuation_date: string;
  submitted_at: string | null; gross_valuation_pence: number;
  previously_certified_pence: number; retention_pence: number; net_applied_pence: number;
  variation_ids_json: string; status: string; paid_pence: number; paid_at: string | null;
  created_at: string;
};

function toApp(r: AppRow): PaymentApplication {
  return {
    id: r.id, projectId: r.project_id, ref: r.ref, valuationDate: r.valuation_date,
    submittedAt: r.submitted_at, grossValuationPence: r.gross_valuation_pence,
    previouslyCertifiedPence: r.previously_certified_pence, retentionPence: r.retention_pence,
    netAppliedPence: r.net_applied_pence, variationIds: JSON.parse(r.variation_ids_json),
    status: r.status as PaymentApplication['status'], paidPence: r.paid_pence,
    paidAt: r.paid_at, createdAt: r.created_at,
  };
}

export function insertApplication(
  a: Omit<PaymentApplication, 'id' | 'createdAt'> & { id?: string },
): PaymentApplication {
  const db = getDb();
  const id = a.id ?? newId('app');
  const createdAt = now();
  db.prepare(
    `INSERT INTO applications (id, project_id, ref, valuation_date, submitted_at,
       gross_valuation_pence, previously_certified_pence, retention_pence, net_applied_pence,
       variation_ids_json, status, paid_pence, paid_at, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(id, a.projectId, a.ref, a.valuationDate, a.submittedAt, a.grossValuationPence,
    a.previouslyCertifiedPence, a.retentionPence, a.netAppliedPence,
    JSON.stringify(a.variationIds), a.status, a.paidPence, a.paidAt, createdAt);
  return { ...a, id, createdAt };
}

const APP_COLUMNS: Record<string, string> = {
  status: 'status', submittedAt: 'submitted_at', paidPence: 'paid_pence',
  paidAt: 'paid_at', grossValuationPence: 'gross_valuation_pence',
  netAppliedPence: 'net_applied_pence', retentionPence: 'retention_pence',
  previouslyCertifiedPence: 'previously_certified_pence', variationIds: 'variation_ids_json',
};

export function updateApplication(id: string, patch: Partial<PaymentApplication>): void {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(APP_COLUMNS)) {
    if (!(key in patch)) continue;
    const raw = (patch as Record<string, unknown>)[key];
    sets.push(`${column} = ?`);
    values.push(key === 'variationIds' ? JSON.stringify(raw) : raw);
  }
  if (!sets.length) return;
  values.push(id);
  getDb().prepare(`UPDATE applications SET ${sets.join(', ')} WHERE id = ?`).run(...values);
}

export function getApplication(id: string): PaymentApplication | null {
  const row = getDb().prepare('SELECT * FROM applications WHERE id = ?').get(id) as AppRow | undefined;
  return row ? toApp(row) : null;
}

export function listApplications(projectId: string): PaymentApplication[] {
  return (getDb()
    .prepare('SELECT * FROM applications WHERE project_id = ? ORDER BY valuation_date DESC')
    .all(projectId) as AppRow[]).map(toApp);
}

// ----------------------------------------------------------- payer notices

type NoticeRow = {
  id: string; application_id: string; kind: string; received_at: string;
  stated_sum_pence: number; body: string; is_valid: number; validity_rationale: string;
  created_at: string;
};

function toNotice(r: NoticeRow): PayerNotice {
  return {
    id: r.id, applicationId: r.application_id, kind: r.kind as PayerNotice['kind'],
    receivedAt: r.received_at, statedSumPence: r.stated_sum_pence, body: r.body,
    isValid: r.is_valid ? 1 : 0, validityRationale: r.validity_rationale, createdAt: r.created_at,
  };
}

export function insertNotice(n: Omit<PayerNotice, 'id' | 'createdAt'> & { id?: string }): PayerNotice {
  const db = getDb();
  const id = n.id ?? newId('not');
  const createdAt = now();
  db.prepare(
    `INSERT INTO payer_notices (id, application_id, kind, received_at, stated_sum_pence,
       body, is_valid, validity_rationale, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
  ).run(id, n.applicationId, n.kind, n.receivedAt, n.statedSumPence, n.body,
    n.isValid, n.validityRationale, createdAt);
  return { ...n, id, createdAt };
}

export function listNotices(applicationId: string): PayerNotice[] {
  return (getDb()
    .prepare('SELECT * FROM payer_notices WHERE application_id = ? ORDER BY received_at ASC')
    .all(applicationId) as NoticeRow[]).map(toNotice);
}

/** All notices for a project's applications, keyed by application id. */
export function noticesByApplication(projectId: string): Map<string, PayerNotice[]> {
  const rows = getDb().prepare(
    `SELECT n.* FROM payer_notices n
     JOIN applications a ON a.id = n.application_id
     WHERE a.project_id = ? ORDER BY n.received_at ASC`,
  ).all(projectId) as NoticeRow[];
  const map = new Map<string, PayerNotice[]>();
  for (const row of rows) {
    const n = toNotice(row);
    const list = map.get(n.applicationId) ?? [];
    list.push(n);
    map.set(n.applicationId, list);
  }
  return map;
}

// --------------------------------------------------------------- documents

export interface DocumentRecord {
  id: string; projectId: string; subjectId: string | null; kind: string;
  title: string; body: string; sentAt: string | null; createdAt: string;
}

type DocRow = {
  id: string; project_id: string; subject_id: string | null; kind: string;
  title: string; body: string; sent_at: string | null; created_at: string;
};

const toDoc = (r: DocRow): DocumentRecord => ({
  id: r.id, projectId: r.project_id, subjectId: r.subject_id, kind: r.kind,
  title: r.title, body: r.body, sentAt: r.sent_at, createdAt: r.created_at,
});

export function insertDocument(
  d: Omit<DocumentRecord, 'id' | 'createdAt'> & { id?: string },
): DocumentRecord {
  const id = d.id ?? newId('doc');
  const createdAt = now();
  getDb().prepare(
    `INSERT INTO documents (id, project_id, subject_id, kind, title, body, sent_at, created_at)
     VALUES (?,?,?,?,?,?,?,?)`,
  ).run(id, d.projectId, d.subjectId, d.kind, d.title, d.body, d.sentAt, createdAt);
  return { ...d, id, createdAt };
}

export function getDocument(id: string): DocumentRecord | null {
  const row = getDb().prepare('SELECT * FROM documents WHERE id = ?').get(id) as DocRow | undefined;
  return row ? toDoc(row) : null;
}

export function listDocuments(projectId: string): DocumentRecord[] {
  return (getDb()
    .prepare('SELECT * FROM documents WHERE project_id = ? ORDER BY created_at DESC')
    .all(projectId) as DocRow[]).map(toDoc);
}

export function markDocumentSent(id: string): void {
  getDb().prepare('UPDATE documents SET sent_at = ? WHERE id = ?').run(now(), id);
}

// ---------------------------------------------------------------- contacts

export interface Contact {
  id: string;
  projectId: string;
  phone: string;
  name: string;
  role: string;
  canInstruct: 0 | 1;
  party: 'subcontractor' | 'contractor' | 'client' | 'other';
  createdAt: string;
}

type ContactRow = {
  id: string; project_id: string; phone: string; name: string; role: string;
  can_instruct: number; party: string; created_at: string;
};

const toContact = (r: ContactRow): Contact => ({
  id: r.id, projectId: r.project_id, phone: r.phone, name: r.name, role: r.role,
  canInstruct: r.can_instruct ? 1 : 0, party: r.party as Contact['party'],
  createdAt: r.created_at,
});

export function insertContact(c: Omit<Contact, 'id' | 'createdAt'> & { id?: string }): Contact {
  const id = c.id ?? newId('con');
  const createdAt = now();
  getDb().prepare(
    `INSERT INTO contacts (id, project_id, phone, name, role, can_instruct, party, created_at)
     VALUES (?,?,?,?,?,?,?,?)`,
  ).run(id, c.projectId, c.phone, c.name, c.role, c.canInstruct, c.party, createdAt);
  return { ...c, id, createdAt };
}

/**
 * Find who a phone number belongs to.
 *
 * A number can legitimately appear on several projects — a foreman works on
 * more than one site. Returns every match so the router can decide, rather
 * than silently guessing the wrong project and filing evidence against it.
 */
export function contactsByPhone(phone: string): Contact[] {
  return (getDb()
    .prepare('SELECT * FROM contacts WHERE phone = ? ORDER BY created_at ASC')
    .all(phone) as ContactRow[]).map(toContact);
}

export function listContacts(projectId: string): Contact[] {
  return (getDb()
    .prepare('SELECT * FROM contacts WHERE project_id = ? ORDER BY name ASC')
    .all(projectId) as ContactRow[]).map(toContact);
}

export function deleteContact(id: string): void {
  getDb().prepare('DELETE FROM contacts WHERE id = ?').run(id);
}

/** Providers retry webhooks; this keeps redelivery from duplicating evidence. */
export function evidenceByExternalId(externalId: string): Evidence | null {
  const row = getDb()
    .prepare('SELECT * FROM evidence WHERE external_id = ?')
    .get(externalId) as (EvidenceRow & { external_id: string | null }) | undefined;
  return row ? toEvidence(row) : null;
}

/** Persist attachment descriptions produced by the vision pass. */
export function updateEvidenceAttachments(
  id: string,
  attachments: Evidence['attachments'],
): void {
  getDb()
    .prepare('UPDATE evidence SET attachments_json = ? WHERE id = ?')
    .run(JSON.stringify(attachments), id);
}

/** Fold a description into the stored evidence text so triage reads it. */
export function updateEvidenceContent(id: string, content: string): void {
  getDb().prepare('UPDATE evidence SET content = ? WHERE id = ?').run(content, id);
}
