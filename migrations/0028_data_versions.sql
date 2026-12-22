-- What the whole families and patients lists show changes: counted here so an unchanged list is
-- answered 304 (src/lib/versions.ts) instead of being read and sent again at every offline sync.
-- foundation_id 0 counts changes seen across foundations (linked patients' aid, foundation names).
CREATE TABLE data_versions (
  foundation_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (foundation_id, kind)
) WITHOUT ROWID;

CREATE TRIGGER trg_ver_families_insert AFTER INSERT ON families
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'families';
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_families_update AFTER UPDATE ON families
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'families';
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_families_delete AFTER DELETE ON families
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'families';
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_family_members_insert AFTER INSERT ON family_members
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_members_update AFTER UPDATE ON family_members
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_members_delete AFTER DELETE ON family_members
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_payments_insert AFTER INSERT ON family_payments
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_payments_update AFTER UPDATE ON family_payments
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_payments_delete AFTER DELETE ON family_payments
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_visits_insert AFTER INSERT ON family_visits
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_visits_update AFTER UPDATE ON family_visits
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_visits_delete AFTER DELETE ON family_visits
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'families';
END;

CREATE TRIGGER trg_ver_patients_insert AFTER INSERT ON patients
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_patients_update AFTER UPDATE ON patients
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_patients_delete AFTER DELETE ON patients
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_patient_aids_insert AFTER INSERT ON patient_aids
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_patient_aids_update AFTER UPDATE ON patient_aids
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_patient_aids_delete AFTER DELETE ON patient_aids
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_patient_aids_shared_insert AFTER INSERT ON patient_aids
WHEN (SELECT link_id FROM patients WHERE id = NEW.patient_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_patient_aids_shared_update AFTER UPDATE ON patient_aids
WHEN (SELECT link_id FROM patients WHERE id = NEW.patient_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_patient_aids_shared_delete AFTER DELETE ON patient_aids
WHEN (SELECT link_id FROM patients WHERE id = OLD.patient_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_patients_shared_update AFTER UPDATE ON patients
WHEN NEW.link_id IS NOT NULL OR OLD.link_id IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_users_update AFTER UPDATE OF full_name, phone, address, avatar_key ON users
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'families';
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_foundations_update AFTER UPDATE OF name ON foundations
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.id, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.id AND kind = 'patients';
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'patients', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'patients';
END;

-- «سجل العمليات»: the four figures over a chosen period read only that period's rows, not the
-- foundation's whole log since the start (which grows with every sign-in and save).
CREATE INDEX idx_audit_foundation_created ON audit_log(foundation_id, created_at);
