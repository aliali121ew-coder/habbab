-- «المسابقات والجوائز»: contests a foundation runs (religious incl. visits, Quran khatma, cultural, sharing,
-- humanitarian work, others) and each person's entry in them. A khatma contest has 30 parts to reserve and mark read;
-- the others record points. The leaderboard, feed and hall of fame are read from the entries.
CREATE TABLE IF NOT EXISTS contests (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('visit', 'quran', 'culture', 'social', 'humane', 'other')),
  title TEXT NOT NULL,
  subtitle TEXT,
  -- juz: a 30-part khatma; points: entries carry points.
  kind TEXT NOT NULL DEFAULT 'points' CHECK (kind IN ('juz', 'points')),
  starts_on TEXT NOT NULL,
  ends_on TEXT NOT NULL,
  -- Baghdad time of day the contest opens on starts_on and closes on ends_on (HH:MM).
  start_time TEXT NOT NULL DEFAULT '00:00',
  end_time TEXT NOT NULL DEFAULT '23:59',
  prize TEXT,
  -- what kind of reward: money, a trip, a device, a certificate of appreciation or a gift.
  prize_kind TEXT CHECK (prize_kind IN ('money','travel','device','certificate','gift')),
  points_per INTEGER NOT NULL DEFAULT 10,
  -- the prize's picture (encrypted in FILES), shown on the prize card.
  image_key TEXT,
  -- the contest's conditions, one per line, shown in its details sheet.
  rules TEXT,
  -- a khatma's number in its foundation (1, 2, 3 …), given automatically and never reused, even after a delete.
  seq INTEGER,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_contests_f ON contests(foundation_id, ends_on DESC) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_contests_seq ON contests(foundation_id, seq) WHERE seq IS NOT NULL;

CREATE TABLE IF NOT EXISTS contest_entries (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL,
  contest_id INTEGER NOT NULL REFERENCES contests(id),
  name TEXT NOT NULL,
  juz INTEGER CHECK (juz IS NULL OR juz BETWEEN 1 AND 30),
  -- For a part: 0 reserved, 1 read (its points count only once read).
  done INTEGER NOT NULL DEFAULT 1,
  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  note TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_centries_c ON contest_entries(contest_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_centries_f ON contest_entries(foundation_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_centries_juz ON contest_entries(contest_id, juz) WHERE deleted_at IS NULL AND juz IS NOT NULL;
