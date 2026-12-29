-- صلاحيات الصفحات: what an account may do on each page, as JSON {"families":"edit","reports":"view"}; a page
-- not named is closed to it. NULL = what its role has by default (src/lib/access.ts). It takes the place of
-- the list of closed sections, which was never used on the live site.
ALTER TABLE users ADD COLUMN access TEXT;
ALTER TABLE users DROP COLUMN closed_features;
