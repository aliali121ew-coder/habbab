-- A person's photo and documents (pictures or PDF) on «البحث عن المستفيدين». The photo identifies
-- the person, so every foundation sees the newest one; documents stay with the foundation that
-- uploaded them. The bytes are kept encrypted in R2.
CREATE TABLE beneficiary_files (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL,
  beneficiary_id INTEGER NOT NULL REFERENCES beneficiaries(id),
  kind TEXT NOT NULL CHECK (kind IN ('photo', 'doc')),
  file_key TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);
CREATE INDEX idx_bfile_person ON beneficiary_files(beneficiary_id, id DESC) WHERE deleted_at IS NULL;
