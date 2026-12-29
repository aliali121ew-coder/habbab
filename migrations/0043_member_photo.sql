-- A personal photo for each family member (encrypted in file storage, like the family photo).
ALTER TABLE family_members ADD COLUMN photo_key TEXT;
