-- The first family is AT-00001 and each new one is the next number, five digits wide.
-- Existing serials are renumbered from 1 (live records first); unclaimed reservations are dropped.
CREATE TABLE serial_map AS
SELECT s.n AS old, s.src, s.src_id,
  ROW_NUMBER() OVER (ORDER BY CASE WHEN COALESCE(f.id, b.id) IS NULL OR COALESCE(f.deleted_at, b.deleted_at) IS NOT NULL THEN 1 ELSE 0 END, s.n) AS n
FROM family_serials s
LEFT JOIN families f ON s.src = 'f' AND f.id = s.src_id
LEFT JOIN beneficiaries b ON s.src = 'b' AND b.id = s.src_id
WHERE NOT (s.src = 'b' AND s.src_id < 0);

-- A family keeps its own serial, or the one it brought from the shared register.
UPDATE families SET file_no = COALESCE(
  (SELECT printf('AT-%05d', m.n) FROM serial_map m WHERE m.src = 'f' AND m.src_id = families.id),
  (SELECT printf('AT-%05d', m.n) FROM serial_map m WHERE m.src = 'b' AND m.old = CAST(substr(families.file_no, 4) AS INTEGER)),
  file_no)
WHERE file_no GLOB 'AT-[1-9]*';

DELETE FROM family_serials;
INSERT INTO family_serials (n, src, src_id) SELECT n, src, src_id FROM serial_map;
DELETE FROM sqlite_sequence WHERE name = 'family_serials';
INSERT INTO sqlite_sequence (name, seq) SELECT 'family_serials', COALESCE(MAX(n), 0) FROM family_serials;
DROP TABLE serial_map;
