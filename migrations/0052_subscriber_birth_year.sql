-- The age is kept as the year of birth, so it stays right as the years pass.
ALTER TABLE subscribers ADD COLUMN birth_year INTEGER;
