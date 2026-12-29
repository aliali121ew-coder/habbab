-- «البحث عن المستفيدين»: one register shared by every foundation in the programme. A person found
-- nowhere (no family file, patient file or help request) is registered here, and every foundation
-- sees the record and what it was given. Only the foundation that registered it may change it.

CREATE TABLE beneficiaries (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('family', 'patient', 'request')),
  name TEXT NOT NULL,                 -- three names and the family title
  name_norm TEXT NOT NULL,
  birth_year INTEGER,
  phone TEXT,
  address TEXT,
  chronic TEXT,
  spouse_name TEXT,
  spouse_norm TEXT,
  spouse_birth INTEGER,
  spouse_chronic TEXT,
  -- [{name, gender, birth, status, chronic, notes}]
  children TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT,
  deleted_at TEXT
);
CREATE INDEX idx_benef_name ON beneficiaries(name_norm) WHERE deleted_at IS NULL;

CREATE TABLE beneficiary_aids (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL,
  beneficiary_id INTEGER NOT NULL REFERENCES beneficiaries(id),
  given_on TEXT NOT NULL,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL DEFAULT 0 CHECK (amount >= 0),
  note TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);
CREATE INDEX idx_baid_person ON beneficiary_aids(beneficiary_id, given_on DESC) WHERE deleted_at IS NULL;

-- Help requests of the same name are matched as typed; this keeps that lookup off a full scan.
CREATE INDEX idx_hreq_name ON help_requests(name) WHERE deleted_at IS NULL;
