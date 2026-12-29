-- Family members: a serial under the family's (AT-1008-2), a link to their patient file, and a
-- notification to the manager while a member with a health condition has no patient file.
ALTER TABLE family_members ADD COLUMN serial INTEGER;
ALTER TABLE patients ADD COLUMN family_member_id INTEGER;
CREATE INDEX idx_pat_member ON patients(family_member_id) WHERE family_member_id IS NOT NULL;

-- Numbers are given in order and never reused: removed members keep their row and their number.
UPDATE family_members SET serial = (SELECT COUNT(*) FROM family_members o WHERE o.family_id = family_members.family_id
  AND (o.sort < family_members.sort OR (o.sort = family_members.sort AND o.id <= family_members.id)));
CREATE TRIGGER family_member_serial AFTER INSERT ON family_members
BEGIN
  UPDATE family_members SET serial = (SELECT COALESCE(MAX(serial), 0) + 1 FROM family_members WHERE family_id = NEW.family_id)
  WHERE id = NEW.id;
END;

CREATE TRIGGER member_ill_new AFTER INSERT ON family_members
BEGIN
  INSERT INTO notifications (foundation_id, user_id, kind, title, body, link)
  SELECT m.foundation_id, u.id, 'member_ill', 'حالة مرضية تنتظر النقل إلى سجل المرضى',
    m.name || ' — ' || f.name || ' · ' || m.chronic, '#/families/' || m.family_id || '/member/' || m.id
  FROM (SELECT NEW.id AS id, NEW.foundation_id AS foundation_id, NEW.family_id AS family_id, NEW.name AS name, NEW.chronic AS chronic, NEW.deleted_at AS deleted_at) m
  JOIN families f ON f.id = m.family_id AND f.deleted_at IS NULL
  JOIN foundations fo ON fo.id = m.foundation_id AND (fo.features IS NULL OR (instr(fo.features, '"patients"') > 0 AND instr(fo.features, '"families"') > 0))
  JOIN users u ON u.foundation_id = m.foundation_id AND u.role = 'admin' AND u.active = 1
  WHERE 1 AND TRIM(COALESCE(m.chronic, '')) <> '' AND m.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM patients p WHERE p.family_member_id = m.id AND p.deleted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM patients p WHERE p.family_id = m.family_id AND p.foundation_id = m.foundation_id AND p.name = m.name AND p.deleted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.foundation_id = m.foundation_id AND n.user_id = u.id AND n.kind = 'member_ill' AND n.link = '#/families/' || m.family_id || '/member/' || m.id);
END;
CREATE TRIGGER member_ill_change AFTER UPDATE OF chronic ON family_members WHEN COALESCE(OLD.chronic, '') <> COALESCE(NEW.chronic, '')
BEGIN
  DELETE FROM notifications WHERE foundation_id = NEW.foundation_id AND kind = 'member_ill' AND link = '#/families/' || NEW.family_id || '/member/' || NEW.id;
  INSERT INTO notifications (foundation_id, user_id, kind, title, body, link)
  SELECT m.foundation_id, u.id, 'member_ill', 'حالة مرضية تنتظر النقل إلى سجل المرضى',
    m.name || ' — ' || f.name || ' · ' || m.chronic, '#/families/' || m.family_id || '/member/' || m.id
  FROM (SELECT NEW.id AS id, NEW.foundation_id AS foundation_id, NEW.family_id AS family_id, NEW.name AS name, NEW.chronic AS chronic, NEW.deleted_at AS deleted_at) m
  JOIN families f ON f.id = m.family_id AND f.deleted_at IS NULL
  JOIN foundations fo ON fo.id = m.foundation_id AND (fo.features IS NULL OR (instr(fo.features, '"patients"') > 0 AND instr(fo.features, '"families"') > 0))
  JOIN users u ON u.foundation_id = m.foundation_id AND u.role = 'admin' AND u.active = 1
  WHERE 1 AND TRIM(COALESCE(m.chronic, '')) <> '' AND m.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM patients p WHERE p.family_member_id = m.id AND p.deleted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM patients p WHERE p.family_id = m.family_id AND p.foundation_id = m.foundation_id AND p.name = m.name AND p.deleted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.foundation_id = m.foundation_id AND n.user_id = u.id AND n.kind = 'member_ill' AND n.link = '#/families/' || m.family_id || '/member/' || m.id);
END;
CREATE TRIGGER member_ill_removed AFTER UPDATE OF deleted_at ON family_members WHEN NEW.deleted_at IS NOT NULL
BEGIN
  DELETE FROM notifications WHERE foundation_id = NEW.foundation_id AND kind = 'member_ill' AND link = '#/families/' || NEW.family_id || '/member/' || NEW.id;
END;
CREATE TRIGGER member_ill_patient_new AFTER INSERT ON patients
BEGIN
  DELETE FROM notifications WHERE foundation_id = NEW.foundation_id AND kind = 'member_ill'
    AND link IN (SELECT '#/families/' || m.family_id || '/member/' || m.id FROM family_members m WHERE m.foundation_id = NEW.foundation_id
      AND (m.id = NEW.family_member_id OR (m.family_id = NEW.family_id AND m.name = NEW.name)));
  -- touched so that the families lists saved on devices are read again
  UPDATE family_members SET sort = sort WHERE id IN (SELECT m.id FROM family_members m WHERE m.foundation_id = NEW.foundation_id
      AND (m.id = NEW.family_member_id OR (m.family_id = NEW.family_id AND m.name = NEW.name)));
END;
CREATE TRIGGER member_ill_patient_change AFTER UPDATE OF family_id, name, family_member_id ON patients WHEN NEW.deleted_at IS NULL
BEGIN
  DELETE FROM notifications WHERE foundation_id = NEW.foundation_id AND kind = 'member_ill'
    AND link IN (SELECT '#/families/' || m.family_id || '/member/' || m.id FROM family_members m WHERE m.foundation_id = NEW.foundation_id
      AND (m.id = NEW.family_member_id OR (m.family_id = NEW.family_id AND m.name = NEW.name)));
  -- touched so that the families lists saved on devices are read again
  UPDATE family_members SET sort = sort WHERE id IN (SELECT m.id FROM family_members m WHERE m.foundation_id = NEW.foundation_id
      AND (m.id = NEW.family_member_id OR (m.family_id = NEW.family_id AND m.name = NEW.name)));
END;

-- The members already on file.
INSERT INTO notifications (foundation_id, user_id, kind, title, body, link)
  SELECT m.foundation_id, u.id, 'member_ill', 'حالة مرضية تنتظر النقل إلى سجل المرضى',
    m.name || ' — ' || f.name || ' · ' || m.chronic, '#/families/' || m.family_id || '/member/' || m.id
  FROM family_members m
  JOIN families f ON f.id = m.family_id AND f.deleted_at IS NULL
  JOIN foundations fo ON fo.id = m.foundation_id AND (fo.features IS NULL OR (instr(fo.features, '"patients"') > 0 AND instr(fo.features, '"families"') > 0))
  JOIN users u ON u.foundation_id = m.foundation_id AND u.role = 'admin' AND u.active = 1
  WHERE m.foundation_id = f.foundation_id AND TRIM(COALESCE(m.chronic, '')) <> '' AND m.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM patients p WHERE p.family_member_id = m.id AND p.deleted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM patients p WHERE p.family_id = m.family_id AND p.foundation_id = m.foundation_id AND p.name = m.name AND p.deleted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.foundation_id = m.foundation_id AND n.user_id = u.id AND n.kind = 'member_ill' AND n.link = '#/families/' || m.family_id || '/member/' || m.id);
