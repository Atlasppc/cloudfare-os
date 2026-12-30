-- Additive: existing office_docs and legacy uploads are unchanged.
CREATE TABLE IF NOT EXISTS office_uploads (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('xlsx','csv','text','pdf')),
  created_by TEXT NOT NULL REFERENCES office_users(id),
  uploader TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires INTEGER NOT NULL,
  expected_parts INTEGER NOT NULL CHECK(expected_parts BETWEEN 1 AND 100),
  expected_items INTEGER NOT NULL CHECK(expected_items BETWEEN 1 AND 10000),
  table_meta_json TEXT,
  committed INTEGER NOT NULL DEFAULT 0 CHECK(committed IN (0,1))
);
CREATE INDEX IF NOT EXISTS office_uploads_pending ON office_uploads(committed,expires);
CREATE INDEX IF NOT EXISTS office_uploads_owner ON office_uploads(created_by,committed);
CREATE TABLE IF NOT EXISTS office_upload_parts (
  upload_id TEXT NOT NULL REFERENCES office_uploads(id) ON DELETE CASCADE,
  part_index INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  item_count INTEGER NOT NULL,
  size_bytes INTEGER NOT NULL,
  start_item INTEGER NOT NULL,
  first_row INTEGER,
  last_row INTEGER,
  PRIMARY KEY(upload_id,part_index)
);
