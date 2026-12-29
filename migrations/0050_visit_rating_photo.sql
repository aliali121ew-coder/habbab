-- A field visit keeps the rating the delegate gave, and one picture (encrypted in R2).
ALTER TABLE family_visits ADD COLUMN rating TEXT;
ALTER TABLE family_visits ADD COLUMN photo_key TEXT;
