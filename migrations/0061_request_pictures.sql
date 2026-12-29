-- Pictures attached to a help request (a report, a prescription, the house). The bytes are kept
-- encrypted in R2; whoever may see the request sees its pictures.
CREATE TABLE help_request_files (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL,
  request_id INTEGER NOT NULL REFERENCES help_requests(id),
  file_key TEXT NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);
CREATE INDEX idx_hreq_file ON help_request_files(foundation_id, request_id, id) WHERE deleted_at IS NULL;
