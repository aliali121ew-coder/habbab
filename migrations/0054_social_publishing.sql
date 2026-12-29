-- Publishing on the foundation's own pages: what goes out, where and when (JSON on the foundation),
-- the linked pages, and every post made or waiting.
ALTER TABLE foundations ADD COLUMN social_rules TEXT;

CREATE TABLE social_pages (
  foundation_id INTEGER NOT NULL REFERENCES foundations(id),
  network TEXT NOT NULL CHECK (network IN ('telegram', 'facebook')),
  -- the channel (@name or -100…) or the page's number
  target TEXT NOT NULL,
  name TEXT NOT NULL,
  -- the page's key, encrypted with DATA_KEY; never sent back to the app
  token_enc TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (foundation_id, network)
);

CREATE TABLE social_posts (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL REFERENCES foundations(id),
  network TEXT NOT NULL CHECK (network IN ('telegram', 'facebook')),
  kind TEXT NOT NULL CHECK (kind IN ('contests', 'ads', 'monthly')),
  -- the contest's or announcement's id, or the month (YYYY-MM)
  item TEXT NOT NULL,
  title TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'sending', 'sent', 'test', 'failed', 'cancelled')),
  text TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  -- Baghdad time, YYYY-MM-DDTHH:MM
  due_at TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- one item goes out once on each page
  UNIQUE (foundation_id, network, kind, item)
);
CREATE INDEX idx_social_posts_waiting ON social_posts(foundation_id, due_at) WHERE state IN ('waiting', 'sending');
