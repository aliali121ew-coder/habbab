-- A deleted family gives its serial back, so with no families left the count starts again at
-- AT-00001. Families have no restore, so a freed number cannot collide with a returning one.
CREATE TRIGGER family_serial_freed AFTER UPDATE OF deleted_at ON families WHEN NEW.deleted_at IS NOT NULL
BEGIN
  DELETE FROM family_serials WHERE src = 'f' AND src_id = NEW.id;
  UPDATE sqlite_sequence SET seq = (SELECT COALESCE(MAX(n), 0) FROM family_serials) WHERE name = 'family_serials';
END;

-- The same for what is already there: deleted families, records that no longer exist and
-- numbers that were reserved but never saved.
DELETE FROM family_serials WHERE (src = 'f' AND src_id NOT IN (SELECT id FROM families WHERE deleted_at IS NULL))
  OR (src = 'b' AND src_id NOT IN (SELECT id FROM beneficiaries WHERE deleted_at IS NULL));
UPDATE sqlite_sequence SET seq = (SELECT COALESCE(MAX(n), 0) FROM family_serials) WHERE name = 'family_serials';
