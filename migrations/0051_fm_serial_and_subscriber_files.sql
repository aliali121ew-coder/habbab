-- One serial for subscribers and delegates together, FM-0001 and up, printed as a barcode.
-- Delegates are numbered first, then the subscribers in the order they were added; a removed
-- subscriber keeps the number, so it is never handed to someone else.
CREATE TABLE IF NOT EXISTS fm_serials (
  n INTEGER PRIMARY KEY AUTOINCREMENT,
  src TEXT NOT NULL CHECK (src IN ('s', 'd')),
  src_id INTEGER NOT NULL,
  UNIQUE (src, src_id)
);
INSERT OR IGNORE INTO fm_serials (src, src_id) SELECT 'd', id FROM users WHERE role = 'delegate' ORDER BY id;
INSERT OR IGNORE INTO fm_serials (src, src_id) SELECT 's', id FROM subscribers WHERE deleted_at IS NULL ORDER BY id;

CREATE TRIGGER IF NOT EXISTS fm_serial_subscriber AFTER INSERT ON subscribers
BEGIN INSERT OR IGNORE INTO fm_serials (src, src_id) VALUES ('s', NEW.id); END;
CREATE TRIGGER IF NOT EXISTS fm_serial_delegate AFTER INSERT ON users WHEN NEW.role = 'delegate'
BEGIN INSERT OR IGNORE INTO fm_serials (src, src_id) VALUES ('d', NEW.id); END;

ALTER TABLE subscribers ADD COLUMN join_date TEXT;
ALTER TABLE subscribers ADD COLUMN photo_key TEXT;
ALTER TABLE subscribers ADD COLUMN card_key TEXT;
