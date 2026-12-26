-- «الإعلانات»: published by the manager, seen by every account of the foundation (they were kept in
-- the manager's own browser before). picture: one of the built-in drawings, or 'own' with image_key.
CREATE TABLE announcements (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL REFERENCES foundations(id),
  kind TEXT NOT NULL CHECK (kind IN ('distribution', 'charity', 'campaign', 'news')),
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  tag TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL DEFAULT '',
  date_text TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT '',
  people TEXT NOT NULL DEFAULT '',
  cost TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  picture TEXT NOT NULL DEFAULT 'food' CHECK (picture IN ('food', 'medical', 'family', 'own')),
  image_key TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);
CREATE INDEX idx_announcements_foundation ON announcements(foundation_id, id DESC) WHERE deleted_at IS NULL;
