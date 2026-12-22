-- «المسابقات»: the page's contests, entries and leaderboards are worked out once per change and kept in
-- the KV cache for every user of the foundation (src/routes/contests.ts); its tables count their
-- changes here. The public request link reads only what it needs: its daily ceiling today's public
-- requests, and the family check the families of that head's name in that foundation.
CREATE INDEX idx_hreq_public_day ON help_requests(foundation_id, source, created_at);
CREATE INDEX idx_fam_foundation_head ON families(foundation_id, head_norm) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_grp_contests_insert AFTER INSERT ON contests
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'contests', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'contests';
END;

CREATE TRIGGER trg_grp_contests_update AFTER UPDATE ON contests
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'contests', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'contests';
END;

CREATE TRIGGER trg_grp_contests_delete AFTER DELETE ON contests
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'contests', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'contests';
END;

CREATE TRIGGER trg_grp_contest_entries_insert AFTER INSERT ON contest_entries
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'contests', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'contests';
END;

CREATE TRIGGER trg_grp_contest_entries_update AFTER UPDATE ON contest_entries
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (NEW.foundation_id, 'contests', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = NEW.foundation_id AND kind = 'contests';
END;

CREATE TRIGGER trg_grp_contest_entries_delete AFTER DELETE ON contest_entries
BEGIN
  INSERT OR IGNORE INTO data_versions (foundation_id, kind, version) VALUES (OLD.foundation_id, 'contests', 0);
  UPDATE data_versions SET version = version + 1 WHERE foundation_id = OLD.foundation_id AND kind = 'contests';
END;
