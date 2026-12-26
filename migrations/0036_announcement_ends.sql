-- When the announced offer closes (UTC, ISO 8601); the app counts down to it. Empty = no countdown.
ALTER TABLE announcements ADD COLUMN ends_at TEXT NOT NULL DEFAULT '';
