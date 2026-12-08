-- Raw R2 ETag (MD5 for these single-PUT packs) supports verified direct-upload resume.
ALTER TABLE journal_shards ADD COLUMN r2_etag TEXT;
