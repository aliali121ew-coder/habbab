-- The foundation's social accounts, as JSON such as {"facebook":"https://…"}. NULL: never set here
-- (foundation 1 then shows the accounts it had before this column).
ALTER TABLE foundations ADD COLUMN social TEXT;
