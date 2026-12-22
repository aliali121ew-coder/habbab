-- The money, boxes, donations, requests and subscribers pages are downloaded for offline use too,
-- again at every sync, by managers and accountants. One version per foundation and group of tables
-- (the groups name what src/lib/versions.ts versioned() lists for each page), so an unchanged page is
-- answered 304 instead of being read again. A linked family's payments are seen by the other
-- foundations' copies of that family: they move the shared version (foundation 0) as well.

CREATE TRIGGER trg_grp_expenses_insert AFTER INSERT ON expenses
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'expenses', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'expenses';
END;

CREATE TRIGGER trg_grp_expenses_update AFTER UPDATE ON expenses
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'expenses', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'expenses';
END;

CREATE TRIGGER trg_grp_expenses_delete AFTER DELETE ON expenses
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'expenses', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'expenses';
END;

CREATE TRIGGER trg_grp_expense_files_insert AFTER INSERT ON expense_files
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'expenses', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'expenses';
END;

CREATE TRIGGER trg_grp_expense_files_update AFTER UPDATE ON expense_files
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'expenses', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'expenses';
END;

CREATE TRIGGER trg_grp_expense_files_delete AFTER DELETE ON expense_files
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'expenses', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'expenses';
END;

CREATE TRIGGER trg_grp_charity_boxes_insert AFTER INSERT ON charity_boxes
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'boxes', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'boxes';
END;

CREATE TRIGGER trg_grp_charity_boxes_update AFTER UPDATE ON charity_boxes
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'boxes', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'boxes';
END;

CREATE TRIGGER trg_grp_charity_boxes_delete AFTER DELETE ON charity_boxes
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'boxes', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'boxes';
END;

CREATE TRIGGER trg_grp_charity_box_collections_insert AFTER INSERT ON charity_box_collections
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'boxes', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'boxes';
END;

CREATE TRIGGER trg_grp_charity_box_collections_update AFTER UPDATE ON charity_box_collections
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'boxes', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'boxes';
END;

CREATE TRIGGER trg_grp_charity_box_collections_delete AFTER DELETE ON charity_box_collections
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'boxes', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'boxes';
END;

CREATE TRIGGER trg_grp_donations_insert AFTER INSERT ON donations
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'donations', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'donations';
END;

CREATE TRIGGER trg_grp_donations_update AFTER UPDATE ON donations
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'donations', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'donations';
END;

CREATE TRIGGER trg_grp_donations_delete AFTER DELETE ON donations
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'donations', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'donations';
END;

CREATE TRIGGER trg_grp_donor_photos_insert AFTER INSERT ON donor_photos
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'donations', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'donations';
END;

CREATE TRIGGER trg_grp_donor_photos_update AFTER UPDATE ON donor_photos
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'donations', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'donations';
END;

CREATE TRIGGER trg_grp_donor_photos_delete AFTER DELETE ON donor_photos
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'donations', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'donations';
END;

CREATE TRIGGER trg_grp_help_requests_insert AFTER INSERT ON help_requests
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'requests', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'requests';
END;

CREATE TRIGGER trg_grp_help_requests_update AFTER UPDATE ON help_requests
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'requests', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'requests';
END;

CREATE TRIGGER trg_grp_help_requests_delete AFTER DELETE ON help_requests
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'requests', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'requests';
END;

CREATE TRIGGER trg_grp_subscribers_insert AFTER INSERT ON subscribers
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_subscribers_update AFTER UPDATE ON subscribers
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_subscribers_delete AFTER DELETE ON subscribers
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_transactions_insert AFTER INSERT ON transactions
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_transactions_update AFTER UPDATE ON transactions
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_transactions_delete AFTER DELETE ON transactions
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_monthly_closings_insert AFTER INSERT ON monthly_closings
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_monthly_closings_update AFTER UPDATE ON monthly_closings
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_monthly_closings_delete AFTER DELETE ON monthly_closings
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_programs_insert AFTER INSERT ON programs
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_programs_update AFTER UPDATE ON programs
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_programs_delete AFTER DELETE ON programs
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_subscriber_programs_insert AFTER INSERT ON subscriber_programs
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_subscriber_programs_update AFTER UPDATE ON subscriber_programs
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_subscriber_programs_delete AFTER DELETE ON subscriber_programs
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'subscribers', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'subscribers';
END;

CREATE TRIGGER trg_grp_users_insert AFTER INSERT ON users
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'users', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'users';
END;

CREATE TRIGGER trg_grp_users_update AFTER UPDATE ON users
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'users', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'users';
END;

CREATE TRIGGER trg_grp_users_delete AFTER DELETE ON users
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'users', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'users';
END;

CREATE TRIGGER trg_ver_family_payments_shared_insert AFTER INSERT ON family_payments
WHEN (SELECT link_id FROM families WHERE id = NEW.family_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_payments_shared_update AFTER UPDATE ON family_payments
WHEN (SELECT link_id FROM families WHERE id = NEW.family_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_payments_shared_delete AFTER DELETE ON family_payments
WHEN (SELECT link_id FROM families WHERE id = OLD.family_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_visits_shared_insert AFTER INSERT ON family_visits
WHEN (SELECT link_id FROM families WHERE id = NEW.family_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_visits_shared_update AFTER UPDATE ON family_visits
WHEN (SELECT link_id FROM families WHERE id = NEW.family_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_visits_shared_delete AFTER DELETE ON family_visits
WHEN (SELECT link_id FROM families WHERE id = OLD.family_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_members_shared_insert AFTER INSERT ON family_members
WHEN (SELECT link_id FROM families WHERE id = NEW.family_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_members_shared_update AFTER UPDATE ON family_members
WHEN (SELECT link_id FROM families WHERE id = NEW.family_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'families';
END;

CREATE TRIGGER trg_ver_family_members_shared_delete AFTER DELETE ON family_members
WHEN (SELECT link_id FROM families WHERE id = OLD.family_id) IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'families';
END;

CREATE TRIGGER trg_ver_families_shared_update AFTER UPDATE ON families
WHEN NEW.link_id IS NOT NULL OR OLD.link_id IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (0, 'families', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = 0 AND kind = 'families';
END;
