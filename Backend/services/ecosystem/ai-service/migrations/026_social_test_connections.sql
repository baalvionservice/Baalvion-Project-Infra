-- A connection made by staff while a platform was closed. Only such connections may be used while
-- it stays closed, so closing a platform really stops customers' posts going to it.
ALTER TABLE ai.social_connections ADD COLUMN testing boolean NOT NULL DEFAULT false;
