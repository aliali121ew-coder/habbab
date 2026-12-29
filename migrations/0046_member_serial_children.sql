-- Children are numbered from 1 (AT-1013-1). The head carries the family's own number (serial -1,
-- shown as AT-1013) and the wife -0. Member numbers were never released before this.
DROP TRIGGER IF EXISTS family_member_serial;

WITH ranked AS (
  SELECT id, family_id, relation,
    ROW_NUMBER() OVER (PARTITION BY family_id, (relation = 'رب الأسرة') ORDER BY serial, id) AS head_rank,
    ROW_NUMBER() OVER (PARTITION BY family_id, (COALESCE(relation, '') LIKE '%زوج%') ORDER BY serial, id) AS wife_rank
  FROM family_members
), roles AS (
  SELECT id, family_id,
    CASE WHEN relation = 'رب الأسرة' AND head_rank = 1 THEN -1
         WHEN COALESCE(relation, '') LIKE '%زوج%' AND wife_rank = 1 THEN 0 END AS fixed
  FROM ranked
), numbered AS (
  SELECT r.id, COALESCE(r.fixed, ROW_NUMBER() OVER (PARTITION BY r.family_id, (r.fixed IS NULL) ORDER BY m.serial, m.id)) AS n
  FROM roles r JOIN family_members m ON m.id = r.id
)
UPDATE family_members SET serial = numbered.n FROM numbered WHERE numbered.id = family_members.id;

CREATE TRIGGER family_member_serial AFTER INSERT ON family_members
BEGIN
  UPDATE family_members SET serial = CASE
    WHEN NEW.relation = 'رب الأسرة' AND NOT EXISTS (SELECT 1 FROM family_members WHERE family_id = NEW.family_id AND serial = -1) THEN -1
    WHEN COALESCE(NEW.relation, '') LIKE '%زوج%' AND NOT EXISTS (SELECT 1 FROM family_members WHERE family_id = NEW.family_id AND serial = 0) THEN 0
    ELSE (SELECT MAX(COALESCE(MAX(serial), 0), 0) + 1 FROM family_members WHERE family_id = NEW.family_id)
  END
  WHERE id = NEW.id;
END;
