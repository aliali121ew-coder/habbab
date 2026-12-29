-- What the manager writes for «من نحن» (JSON: vision, address, phones, map, works), the emblem that page
-- shows, and the line under the pictures shared from the app. NULL: the page keeps its own wording and picture.
ALTER TABLE foundations ADD COLUMN about TEXT;
ALTER TABLE foundations ADD COLUMN emblem_key TEXT;
ALTER TABLE foundations ADD COLUMN share_line TEXT;
