-- One serial for every family, AT-1000 and up, printed with a barcode. Families of the
-- families page and family records of the shared register draw from the same counter.
CREATE TABLE IF NOT EXISTS family_serials (
  n INTEGER PRIMARY KEY AUTOINCREMENT,
  src TEXT NOT NULL CHECK (src IN ('f', 'b')),
  src_id INTEGER NOT NULL,
  UNIQUE (src, src_id)
);
INSERT OR IGNORE INTO family_serials (n, src, src_id) SELECT 999 + id, 'f', id FROM families ORDER BY id;
INSERT OR IGNORE INTO family_serials (n, src, src_id) SELECT 999, 'b', 0 WHERE NOT EXISTS (SELECT 1 FROM family_serials);
INSERT OR IGNORE INTO family_serials (src, src_id) SELECT 'b', id FROM beneficiaries WHERE kind = 'family' ORDER BY id;
DELETE FROM family_serials WHERE src = 'b' AND src_id = 0;
UPDATE families SET file_no = 'AT-' || (999 + id) WHERE file_no LIKE 'FM-%';

CREATE TRIGGER IF NOT EXISTS family_serial_new AFTER INSERT ON families
BEGIN INSERT OR IGNORE INTO family_serials (src, src_id) VALUES ('f', NEW.id); END;
CREATE TRIGGER IF NOT EXISTS register_serial_new AFTER INSERT ON beneficiaries WHEN NEW.kind = 'family'
BEGIN INSERT OR IGNORE INTO family_serials (src, src_id) VALUES ('b', NEW.id); END;
CREATE TRIGGER IF NOT EXISTS register_serial_kind AFTER UPDATE OF kind ON beneficiaries WHEN NEW.kind = 'family'
BEGIN INSERT OR IGNORE INTO family_serials (src, src_id) VALUES ('b', NEW.id); END;
