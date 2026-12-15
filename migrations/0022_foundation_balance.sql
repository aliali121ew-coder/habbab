-- «الرصيد الحالي» on the home page: the foundation enters its balance once (an amount on a day);
-- from then on the balance shown is that amount plus every collection and cash donation, less
-- every expense, recorded on or after that day. One row per foundation; setting it again
-- replaces the starting point.
CREATE TABLE IF NOT EXISTS foundation_balance (
  foundation_id INTEGER PRIMARY KEY REFERENCES foundations(id),
  opening_amount INTEGER NOT NULL,
  opening_date TEXT NOT NULL,
  set_by INTEGER NOT NULL REFERENCES users(id),
  set_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);