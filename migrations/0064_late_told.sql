-- Who was sent the late notice in a month: they leave the bell's late count until the next month.
CREATE TABLE late_notices (
  foundation_id INTEGER NOT NULL,
  period TEXT NOT NULL,
  subscriber_id INTEGER NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  created_by INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (foundation_id, period, subscriber_id)
) WITHOUT ROWID;

-- The last unpaid month each user has seen by opening the subscriber; one row per person, so it does not grow.
CREATE TABLE unpaid_seen (
  foundation_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  subscriber_id INTEGER NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  PRIMARY KEY (user_id, subscriber_id)
) WITHOUT ROWID;
