import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MIGRATIONS, migrate } from '../src/db/migrations.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA = fs.readFileSync(path.join(here, '../src/db/schema.sql'), 'utf8');

function freshDb(): Database.Database {
  const db = new Database(':memory:');
  db.exec(SCHEMA);
  return db;
}

test('migration ids are unique and ordered', () => {
  const ids = MIGRATIONS.map((m) => m.id);
  assert.deepEqual(ids, [...new Set(ids)], 'duplicate migration id');
  assert.deepEqual(ids, [...ids].sort((a, b) => a - b), 'migrations out of order');
});

test('a fresh database gets every migration', () => {
  const db = freshDb();
  const ran = migrate(db);
  assert.deepEqual(ran, MIGRATIONS.map((m) => m.id));
  db.close();
});

test('migrating twice is a no-op', () => {
  const db = freshDb();
  migrate(db);
  const second = migrate(db);
  assert.deepEqual(second, [], 'migrations re-ran on an up-to-date database');
  db.close();
});

test('migration 2 adds contacts and the new evidence columns', () => {
  const db = freshDb();
  migrate(db);

  const tables = (db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table'",
  ).all() as { name: string }[]).map((r) => r.name);
  assert.ok(tables.includes('contacts'));

  const columns = (db.prepare('PRAGMA table_info(evidence)').all() as { name: string }[])
    .map((c) => c.name);
  for (const column of ['attachments_json', 'external_id', 'contact_id']) {
    assert.ok(columns.includes(column), `evidence.${column} missing`);
  }
  db.close();
});

test('an existing single attachment is carried into the array form', () => {
  // Simulates a database created before migration 2 shipped.
  const db = freshDb();
  db.prepare(
    `INSERT INTO projects (id, name, site_address, main_contractor, subcontractor_name,
       contract_sum_pence, start_date, contract_json, contract_notes, created_at)
     VALUES ('p1','P','','','',0,'2026-01-01','{}','','2026-01-01')`,
  ).run();
  db.prepare(
    `INSERT INTO evidence (id, project_id, source, content, author, occurred_at,
       attachment_path, variation_id, triaged, created_at)
     VALUES ('e1','p1','photo','old record',NULL,'2026-01-02','/media/old.jpg',NULL,0,'2026-01-02')`,
  ).run();

  migrate(db);

  const row = db.prepare('SELECT attachments_json FROM evidence WHERE id = ?')
    .get('e1') as { attachments_json: string };
  const attachments = JSON.parse(row.attachments_json);
  assert.equal(attachments.length, 1);
  assert.equal(attachments[0].path, '/media/old.jpg');
  db.close();
});

test('evidence with no attachment migrates to an empty array, not null', () => {
  const db = freshDb();
  db.prepare(
    `INSERT INTO projects (id, name, site_address, main_contractor, subcontractor_name,
       contract_sum_pence, start_date, contract_json, contract_notes, created_at)
     VALUES ('p1','P','','','',0,'2026-01-01','{}','','2026-01-01')`,
  ).run();
  db.prepare(
    `INSERT INTO evidence (id, project_id, source, content, author, occurred_at,
       attachment_path, variation_id, triaged, created_at)
     VALUES ('e1','p1','note','text only',NULL,'2026-01-02',NULL,NULL,0,'2026-01-02')`,
  ).run();

  migrate(db);
  const row = db.prepare('SELECT attachments_json FROM evidence WHERE id = ?')
    .get('e1') as { attachments_json: string };
  assert.deepEqual(JSON.parse(row.attachments_json), []);
  db.close();
});

test('the external id index permits many rows with no external id', () => {
  const db = freshDb();
  migrate(db);
  db.prepare(
    `INSERT INTO projects (id, name, site_address, main_contractor, subcontractor_name,
       contract_sum_pence, start_date, contract_json, contract_notes, created_at)
     VALUES ('p1','P','','','',0,'2026-01-01','{}','','2026-01-01')`,
  ).run();

  const insert = db.prepare(
    `INSERT INTO evidence (id, project_id, source, content, author, occurred_at,
       attachment_path, variation_id, triaged, created_at, attachments_json, external_id)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
  );
  // Two manually-entered records, neither with a provider id.
  insert.run('e1', 'p1', 'note', 'a', null, '2026-01-02', null, null, 0, '', '[]', null);
  insert.run('e2', 'p1', 'note', 'b', null, '2026-01-02', null, null, 0, '', '[]', null);

  // But the same provider id twice must be refused.
  insert.run('e3', 'p1', 'note', 'c', null, '2026-01-02', null, null, 0, '', '[]', 'SM1');
  assert.throws(
    () => insert.run('e4', 'p1', 'note', 'd', null, '2026-01-02', null, null, 0, '', '[]', 'SM1'),
    /UNIQUE/,
  );
  db.close();
});
