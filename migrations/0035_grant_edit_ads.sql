-- «القلم»: a grant the manager can give any account on top of its role: changing an announcement
-- and the foundation's figures. A manager always has it.
ALTER TABLE users ADD COLUMN can_edit_ads INTEGER NOT NULL DEFAULT 0;
