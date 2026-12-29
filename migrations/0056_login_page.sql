-- The sign-in page's own logo, name (one or two lines) and address, set by the manager of foundation 1, which the
-- page belongs to. NULL: the ones that come with the app.
ALTER TABLE foundations ADD COLUMN login_logo_key TEXT;
ALTER TABLE foundations ADD COLUMN login_name TEXT;
ALTER TABLE foundations ADD COLUMN login_address TEXT;
