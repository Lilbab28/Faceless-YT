/**
 * Ordered schema migrations.
 *
 * schema.sql defines the baseline for a fresh database; everything after that
 * lands here. `CREATE TABLE IF NOT EXISTS` silently does nothing on an existing
 * database, so editing schema.sql alone would leave live installs behind —
 * which, for a product holding contractual deadlines, means silently wrong
 * answers rather than a loud crash.
 */

import type Database from 'better-sqlite3';

export interface Migration {
  id: number;
  name: string;
  up: (db: Database.Database) => void;
}

export const MIGRATIONS: Migration[] = [
  {
    id: 1,
    name: 'baseline',
    // schema.sql already ran. This records that the baseline exists so
    // migration 2 onwards has a floor to build on.
    up: () => {},
  },
  {
    id: 2,
    name: 'intake: contacts and multi-attachment evidence',
    up: (db) => {
      db.exec(`
        -- Who is allowed to send evidence in, and from which number.
        -- Unregistered numbers are rejected: anyone who knows the webhook URL
        -- could otherwise inject fabricated site records into a live claim.
        CREATE TABLE IF NOT EXISTS contacts (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          phone TEXT NOT NULL,
          name TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT '',
          -- True where this person can give instructions that bind the payer
          -- (a contractor's site agent). Changes how triage reads their words.
          can_instruct INTEGER NOT NULL DEFAULT 0,
          -- Which side they are on. A message from the payer's agent is
          -- potential evidence of an instruction; one from our own foreman is
          -- a record of what happened.
          party TEXT NOT NULL DEFAULT 'subcontractor',
          created_at TEXT NOT NULL,
          UNIQUE (phone, project_id)
        );
        CREATE INDEX IF NOT EXISTS idx_contacts_phone ON contacts(phone);
      `);

      // One WhatsApp message can carry several photos, so a single
      // attachment path no longer models reality.
      const columns = db.prepare(`PRAGMA table_info(evidence)`).all() as { name: string }[];
      if (!columns.some((c) => c.name === 'attachments_json')) {
        db.exec(`ALTER TABLE evidence ADD COLUMN attachments_json TEXT NOT NULL DEFAULT '[]'`);
        // Carry any existing single attachment across into the array form.
        db.exec(`
          UPDATE evidence
             SET attachments_json = json_array(json_object('path', attachment_path, 'mediaType', 'application/octet-stream'))
           WHERE attachment_path IS NOT NULL AND attachment_path <> ''
        `);
      }

      // Where an inbound message came from, so a claim can be traced back to
      // the phone that sent it. Evidence with no provenance is worth little in
      // a dispute.
      if (!columns.some((c) => c.name === 'external_id')) {
        db.exec(`ALTER TABLE evidence ADD COLUMN external_id TEXT`);
        db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_evidence_external ON evidence(external_id) WHERE external_id IS NOT NULL`);
      }
      if (!columns.some((c) => c.name === 'contact_id')) {
        db.exec(`ALTER TABLE evidence ADD COLUMN contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL`);
      }
    },
  },
];

/** Apply any migrations this database has not yet seen. Idempotent. */
export function migrate(db: Database.Database): number[] {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set(
    (db.prepare('SELECT id FROM schema_migrations').all() as { id: number }[]).map((r) => r.id),
  );

  const ran: number[] = [];
  const record = db.prepare(
    'INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)',
  );

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue;
    // Each migration is its own transaction: a failure half way through
    // migration 3 must not leave the database in a state migration 4 assumes.
    db.transaction(() => {
      migration.up(db);
      record.run(migration.id, migration.name, new Date().toISOString());
    })();
    ran.push(migration.id);
  }

  return ran;
}
