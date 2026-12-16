-- Two grants the manager can give any account on top of its role: opening contests (the
-- «مسابقة جديدة» button and the contest picture) and handing prizes over (scanning a winner's
-- code and confirming delivery). A manager always has both.
ALTER TABLE users ADD COLUMN can_contests INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN can_awards INTEGER NOT NULL DEFAULT 0;
