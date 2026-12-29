-- Every account the manager makes has an FM serial, not only the delegates: it is shown with its
-- barcode on the account page and is the name a new account signs in with.
INSERT OR IGNORE INTO fm_serials (src, src_id) SELECT 'd', id FROM users WHERE role <> 'delegate' ORDER BY id;

DROP TRIGGER IF EXISTS fm_serial_delegate;
CREATE TRIGGER IF NOT EXISTS fm_serial_user AFTER INSERT ON users
BEGIN INSERT OR IGNORE INTO fm_serials (src, src_id) VALUES ('d', NEW.id); END;
