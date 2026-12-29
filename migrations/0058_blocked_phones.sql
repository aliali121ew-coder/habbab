-- A blocked person may still delete their account (Google Play asks for it). What stays is only what
-- stops the same phone from signing up again: a keyed hash of it, its last two digits and the date of the block.
ALTER TABLE members ADD COLUMN blocked_at TEXT;
CREATE TABLE blocked_phones (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL REFERENCES foundations(id),
  phone_hash TEXT NOT NULL UNIQUE,
  last2 TEXT NOT NULL,
  blocked_at TEXT NOT NULL
);
CREATE INDEX idx_blocked_phones ON blocked_phones(foundation_id, id DESC);
