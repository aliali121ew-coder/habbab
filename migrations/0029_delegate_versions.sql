-- A delegate's own families and patients change far less often than their whole foundation's: one
-- version per delegate and list, so a save by one delegate no longer makes every other delegate of the
-- foundation download their lists again (src/lib/versions.ts). Managers keep the foundation's version.
CREATE TABLE delegate_versions (
  delegate_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (delegate_id, kind)
) WITHOUT ROWID;

-- Names shown in every list (a delegate's name, phone and photo, the foundation's name): one version
-- per foundation that every tag includes.

CREATE TRIGGER trg_dver_families_insert AFTER INSERT ON families
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT NEW.delegate_id, 'families', 0 WHERE NEW.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = NEW.delegate_id AND kind = 'families';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT NEW.delegate_id, 'patients', 0 WHERE NEW.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = NEW.delegate_id AND kind = 'patients';
END;

CREATE TRIGGER trg_dver_family_members_insert AFTER INSERT ON family_members
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = NEW.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = NEW.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = NEW.family_id) AND kind = 'families';
END;

CREATE TRIGGER trg_dver_family_payments_insert AFTER INSERT ON family_payments
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = NEW.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = NEW.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = NEW.family_id) AND kind = 'families';
END;

CREATE TRIGGER trg_dver_family_visits_insert AFTER INSERT ON family_visits
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = NEW.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = NEW.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = NEW.family_id) AND kind = 'families';
END;

CREATE TRIGGER trg_dver_patients_insert AFTER INSERT ON patients
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT NEW.delegate_id, 'patients', 0 WHERE NEW.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = NEW.delegate_id AND kind = 'patients';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = NEW.family_id), 'patients', 0 WHERE (SELECT delegate_id FROM families WHERE id = NEW.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = NEW.family_id) AND kind = 'patients';
END;

CREATE TRIGGER trg_dver_patient_aids_insert AFTER INSERT ON patient_aids
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = NEW.patient_id), 'patients', 0 WHERE (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = NEW.patient_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = NEW.patient_id) AND kind = 'patients';
END;

CREATE TRIGGER trg_dver_families_update AFTER UPDATE ON families
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT NEW.delegate_id, 'families', 0 WHERE NEW.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = NEW.delegate_id AND kind = 'families';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT NEW.delegate_id, 'patients', 0 WHERE NEW.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = NEW.delegate_id AND kind = 'patients';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT OLD.delegate_id, 'families', 0 WHERE OLD.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = OLD.delegate_id AND kind = 'families';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT OLD.delegate_id, 'patients', 0 WHERE OLD.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = OLD.delegate_id AND kind = 'patients';
END;

CREATE TRIGGER trg_dver_family_members_update AFTER UPDATE ON family_members
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = NEW.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = NEW.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = NEW.family_id) AND kind = 'families';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = OLD.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = OLD.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = OLD.family_id) AND kind = 'families';
END;

CREATE TRIGGER trg_dver_family_payments_update AFTER UPDATE ON family_payments
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = NEW.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = NEW.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = NEW.family_id) AND kind = 'families';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = OLD.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = OLD.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = OLD.family_id) AND kind = 'families';
END;

CREATE TRIGGER trg_dver_family_visits_update AFTER UPDATE ON family_visits
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = NEW.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = NEW.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = NEW.family_id) AND kind = 'families';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = OLD.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = OLD.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = OLD.family_id) AND kind = 'families';
END;

CREATE TRIGGER trg_dver_patients_update AFTER UPDATE ON patients
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT NEW.delegate_id, 'patients', 0 WHERE NEW.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = NEW.delegate_id AND kind = 'patients';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = NEW.family_id), 'patients', 0 WHERE (SELECT delegate_id FROM families WHERE id = NEW.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = NEW.family_id) AND kind = 'patients';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT OLD.delegate_id, 'patients', 0 WHERE OLD.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = OLD.delegate_id AND kind = 'patients';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = OLD.family_id), 'patients', 0 WHERE (SELECT delegate_id FROM families WHERE id = OLD.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = OLD.family_id) AND kind = 'patients';
END;

CREATE TRIGGER trg_dver_patient_aids_update AFTER UPDATE ON patient_aids
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = NEW.patient_id), 'patients', 0 WHERE (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = NEW.patient_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = NEW.patient_id) AND kind = 'patients';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = OLD.patient_id), 'patients', 0 WHERE (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = OLD.patient_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = OLD.patient_id) AND kind = 'patients';
END;

CREATE TRIGGER trg_dver_families_delete AFTER DELETE ON families
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT OLD.delegate_id, 'families', 0 WHERE OLD.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = OLD.delegate_id AND kind = 'families';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT OLD.delegate_id, 'patients', 0 WHERE OLD.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = OLD.delegate_id AND kind = 'patients';
END;

CREATE TRIGGER trg_dver_family_members_delete AFTER DELETE ON family_members
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = OLD.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = OLD.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = OLD.family_id) AND kind = 'families';
END;

CREATE TRIGGER trg_dver_family_payments_delete AFTER DELETE ON family_payments
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = OLD.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = OLD.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = OLD.family_id) AND kind = 'families';
END;

CREATE TRIGGER trg_dver_family_visits_delete AFTER DELETE ON family_visits
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = OLD.family_id), 'families', 0 WHERE (SELECT delegate_id FROM families WHERE id = OLD.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = OLD.family_id) AND kind = 'families';
END;

CREATE TRIGGER trg_dver_patients_delete AFTER DELETE ON patients
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT OLD.delegate_id, 'patients', 0 WHERE OLD.delegate_id IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = OLD.delegate_id AND kind = 'patients';
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT delegate_id FROM families WHERE id = OLD.family_id), 'patients', 0 WHERE (SELECT delegate_id FROM families WHERE id = OLD.family_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT delegate_id FROM families WHERE id = OLD.family_id) AND kind = 'patients';
END;

CREATE TRIGGER trg_dver_patient_aids_delete AFTER DELETE ON patient_aids
BEGIN
  INSERT OR IGNORE INTO delegate_versions (delegate_id, kind, version) SELECT (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = OLD.patient_id), 'patients', 0 WHERE (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = OLD.patient_id) IS NOT NULL;
  UPDATE delegate_versions SET version = version + 1 WHERE delegate_id = (SELECT COALESCE(p.delegate_id, f.delegate_id) FROM patients p LEFT JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL WHERE p.id = OLD.patient_id) AND kind = 'patients';
END;

CREATE TRIGGER trg_ver_names_users AFTER UPDATE OF full_name, phone, address, avatar_key ON users
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'names', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'names';
END;

CREATE TRIGGER trg_ver_names_foundations AFTER UPDATE OF name ON foundations
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.id, 'names', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.id AND kind = 'names';
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'names', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'names';
END;
