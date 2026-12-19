-- Ordinary people who make their own account from the sign-in page («إنشاء حساب»).
-- Kept apart from staff (users): a member's session can never pass the staff check, and what members
-- may see is decided later. They sign in with their phone number. The account opens only after the
-- six-digit code sent to the e-mail address is typed (email_verified = 1).
CREATE TABLE members (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL DEFAULT 1 REFERENCES foundations(id),
  full_name TEXT NOT NULL,
  -- Iraqi mobile in local form, 07XXXXXXXXX (normalised by the server before it is stored)
  phone TEXT NOT NULL UNIQUE CHECK (length(phone) = 11 AND phone GLOB '07[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
  -- lower-cased; unique among accounts whose address was confirmed
  email TEXT NOT NULL CHECK (length(email) BETWEEN 6 AND 254),
  email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0, 1)),
  -- 'google' for an account opened with Google and no password of its own (never matches a password)
  password_hash TEXT NOT NULL,
  -- Google's account id (the token's sub) once the account signed in with Google
  google_sub TEXT,
  token_version INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  terms_accepted_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_members_foundation ON members(foundation_id, id DESC);
CREATE UNIQUE INDEX idx_members_email ON members(email) WHERE email_verified = 1;
CREATE UNIQUE INDEX idx_members_google ON members(google_sub) WHERE google_sub IS NOT NULL;

-- The code waiting to be typed for an account not yet confirmed. Only a keyed hash of it is kept.
CREATE TABLE member_codes (
  member_id INTEGER PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,     -- ms since epoch
  attempts INTEGER NOT NULL DEFAULT 0,
  sends INTEGER NOT NULL DEFAULT 1,
  sent_at INTEGER NOT NULL
);
