-- Additive migration. Existing tables and records are untouched.
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY, title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  kind TEXT NOT NULL CHECK(kind IN ('text','csv','xlsx','pdf','drive')),
  ready INTEGER NOT NULL DEFAULT 0 CHECK(ready IN (0,1)), created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS document_chunks (
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 59),
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1200),
  PRIMARY KEY(document_id,position)
);
CREATE TABLE IF NOT EXISTS automation_settings (
  id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  telegram INTEGER NOT NULL DEFAULT 0 CHECK(telegram IN (0,1))
);
INSERT OR IGNORE INTO automation_settings(id,enabled,telegram) VALUES(1,1,0);
CREATE TABLE IF NOT EXISTS automation_runs (
  day TEXT PRIMARY KEY, due_count INTEGER NOT NULL, open_count INTEGER NOT NULL,
  status TEXT NOT NULL, created_at TEXT NOT NULL
);
