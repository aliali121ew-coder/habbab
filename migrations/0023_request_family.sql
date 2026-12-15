-- The family file a delivered help request was added to (routes/requests.ts, PATCH /:id/deliver).
ALTER TABLE help_requests ADD COLUMN family_id INTEGER;
