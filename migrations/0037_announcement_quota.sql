-- «الحصة»: how many people an announcement can serve (0 = no limit), and who received it.
ALTER TABLE announcements ADD COLUMN quota INTEGER NOT NULL DEFAULT 0;

CREATE TABLE announcement_recipients (
  id INTEGER PRIMARY KEY,
  foundation_id INTEGER NOT NULL,
  announcement_id INTEGER NOT NULL REFERENCES announcements(id),
  family_id INTEGER REFERENCES families(id),
  payment_id INTEGER REFERENCES family_payments(id),
  patient_id INTEGER REFERENCES patients(id),
  aid_id INTEGER REFERENCES patient_aids(id),
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);
CREATE INDEX idx_arec_ad ON announcement_recipients(announcement_id, foundation_id) WHERE deleted_at IS NULL;

-- The rows that still count: a removed aid gives its place back. One person counts once (DISTINCT person).
CREATE VIEW announcement_counted AS
  SELECT r.announcement_id, r.foundation_id, r.created_at, 
    CASE WHEN r.family_id IS NOT NULL THEN 'f' || r.family_id ELSE 'p' || r.patient_id END AS person
  FROM announcement_recipients r
  WHERE r.deleted_at IS NULL
    AND (r.payment_id IS NULL OR EXISTS (SELECT 1 FROM family_payments p WHERE p.id = r.payment_id AND p.foundation_id = r.foundation_id AND p.deleted_at IS NULL))
    AND (r.aid_id IS NULL OR EXISTS (SELECT 1 FROM patient_aids a WHERE a.id = r.aid_id AND a.foundation_id = r.foundation_id AND a.deleted_at IS NULL));
