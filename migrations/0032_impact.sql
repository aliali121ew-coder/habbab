-- The five figures on the announcements page (subscribers, contributors, families, patients, money
-- spent) come from the foundation's own records. The manager may write a figure by hand instead,
-- kept here as JSON such as {"families":400}; a figure left out stays automatic.
ALTER TABLE foundations ADD COLUMN impact TEXT;
