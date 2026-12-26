-- «الفئات»: each foundation edits its own list of announcement categories (a JSON array of names);
-- no row means the starting list. An announcement keeps the name, so removing a category changes
-- nothing already published.
CREATE TABLE announcement_categories (
  foundation_id INTEGER PRIMARY KEY REFERENCES foundations(id),
  list TEXT NOT NULL
);
ALTER TABLE announcements ADD COLUMN category TEXT NOT NULL DEFAULT '';
