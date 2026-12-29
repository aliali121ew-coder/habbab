-- صفحة المستخدمين: what a manager keeps for the accounts.
-- A staff account's e-mail (its phone is already kept), and the sections the manager took away from it:
-- a JSON list of features, NULL when it has all that its role reaches.
ALTER TABLE users ADD COLUMN email TEXT;
ALTER TABLE users ADD COLUMN closed_features TEXT;
-- A member given a new password by the manager must choose their own at the next sign-in.
ALTER TABLE members ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;
