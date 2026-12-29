-- «تسجيل مستفيد جديد» holds the same fields as «إضافة عائلة»: the follow-up card (kept by the
-- registering foundation only) and a photo for each child.
ALTER TABLE beneficiaries ADD COLUMN follow TEXT;   -- {category, socialStatus, delegateId, region, housing, rent, salary, aid, job}
ALTER TABLE beneficiary_files ADD COLUMN child TEXT; -- the child's `pid` in beneficiaries.children; NULL for the person
