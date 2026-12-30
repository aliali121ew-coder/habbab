-- The notice sent to late subscribers, as the manager wrote it (JSON: words, colours, what is hidden), and its
-- own background picture. NULL: the ones that come with the app.
ALTER TABLE foundations ADD COLUMN notice TEXT;
ALTER TABLE foundations ADD COLUMN notice_key TEXT;
