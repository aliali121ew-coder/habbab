-- «الجوائز»: one award per finished contest that has a prize. It starts «قيد التسليم» (pending) and the
-- manager moves it to «المسلَّمة» (delivered) by scanning the winner's code at hand-over. The winner is
-- the account with the most points in the contest; `code` is a random secret the winner's app shows as a
-- QR code — scanning it asks the server for the winner's details, so the code itself carries no personal data.
CREATE TABLE IF NOT EXISTS contest_awards (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL,
  contest_id INTEGER NOT NULL REFERENCES contests(id),
  -- the winning account, or NULL when nobody scored in the contest
  user_id INTEGER REFERENCES users(id),
  name TEXT,
  points INTEGER NOT NULL DEFAULT 0,
  code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered')),
  delivered_at TEXT,
  delivered_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_awards_contest ON contest_awards(contest_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_awards_code ON contest_awards(code);
CREATE INDEX IF NOT EXISTS idx_awards_f ON contest_awards(foundation_id, status);
CREATE INDEX IF NOT EXISTS idx_awards_user ON contest_awards(user_id, status);
