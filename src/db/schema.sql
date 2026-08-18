PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  site_address TEXT NOT NULL DEFAULT '',
  main_contractor TEXT NOT NULL DEFAULT '',
  subcontractor_name TEXT NOT NULL DEFAULT '',
  contract_sum_pence INTEGER NOT NULL DEFAULT 0,
  start_date TEXT NOT NULL,
  contract_json TEXT NOT NULL,
  contract_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evidence (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  content TEXT NOT NULL,
  author TEXT,
  occurred_at TEXT NOT NULL,
  attachment_path TEXT,
  variation_id TEXT REFERENCES variations(id) ON DELETE SET NULL,
  triaged INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_evidence_project ON evidence(project_id, triaged);

CREATE TABLE IF NOT EXISTS variations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  ref TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'detected',
  instructed_at TEXT,
  aware_of_at TEXT NOT NULL,
  was_verbal INTEGER NOT NULL DEFAULT 0,
  instructed_by TEXT,
  authority_confirmed INTEGER NOT NULL DEFAULT 0,
  notified_at TEXT,
  quoted_at TEXT,
  lines_json TEXT NOT NULL DEFAULT '[]',
  net_value_pence INTEGER NOT NULL DEFAULT 0,
  ohp_percent REAL NOT NULL DEFAULT 0,
  claimed_value_pence INTEGER NOT NULL DEFAULT 0,
  agreed_value_pence INTEGER,
  delay_days INTEGER NOT NULL DEFAULT 0,
  scope_confidence REAL NOT NULL DEFAULT 0,
  agent_rationale TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE (project_id, ref)
);
CREATE INDEX IF NOT EXISTS idx_variations_project ON variations(project_id, status);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  ref TEXT NOT NULL,
  valuation_date TEXT NOT NULL,
  submitted_at TEXT,
  gross_valuation_pence INTEGER NOT NULL DEFAULT 0,
  previously_certified_pence INTEGER NOT NULL DEFAULT 0,
  retention_pence INTEGER NOT NULL DEFAULT 0,
  net_applied_pence INTEGER NOT NULL DEFAULT 0,
  variation_ids_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft',
  paid_pence INTEGER NOT NULL DEFAULT 0,
  paid_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (project_id, ref)
);
CREATE INDEX IF NOT EXISTS idx_applications_project ON applications(project_id, status);

CREATE TABLE IF NOT EXISTS payer_notices (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  received_at TEXT NOT NULL,
  stated_sum_pence INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL DEFAULT '',
  is_valid INTEGER NOT NULL DEFAULT 1,
  validity_rationale TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notices_app ON payer_notices(application_id);

-- Generated correspondence. Kept forever: in a dispute the audit trail of what
-- was sent, when, and to whom is worth more than the letters themselves.
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  subject_id TEXT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  sent_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_documents_project ON documents(project_id, created_at);
