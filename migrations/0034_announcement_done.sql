-- «تم الإنجاز»: when the manager marked the announced work as finished. It stays in the large slide
-- for seven days, then moves to «أعمال المؤسسة», listed by the month it was finished in.
ALTER TABLE announcements ADD COLUMN done_at TEXT;
