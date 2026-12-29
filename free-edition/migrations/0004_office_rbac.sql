CREATE TABLE IF NOT EXISTS office_users (
  id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','user')), salt TEXT NOT NULL, verifier TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), must_change INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS office_sessions (
  digest TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES office_users(id), expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS office_sessions_user ON office_sessions(user_id);
CREATE TABLE IF NOT EXISTS office_docs (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, chunks_json TEXT NOT NULL,
  table_json TEXT, chunk_count INTEGER NOT NULL, created_by TEXT NOT NULL REFERENCES office_users(id),
  uploader TEXT NOT NULL, created_at TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
  published_by TEXT, published_at TEXT
);
CREATE INDEX IF NOT EXISTS office_docs_public ON office_docs(published,created_at);
CREATE TABLE IF NOT EXISTS office_audit (
  id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
  subject TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS office_audit_time ON office_audit(created_at);
CREATE TABLE IF NOT EXISTS office_rate (
  key TEXT PRIMARY KEY, n INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS office_ai_usage (
  day TEXT PRIMARY KEY, used INTEGER NOT NULL
);
