CREATE TABLE IF NOT EXISTS gadgets (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  kind TEXT NOT NULL CHECK(kind IN ('table','checklist','mindmap','kpi','document')),
  data TEXT NOT NULL CHECK(length(data)<=16000),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
