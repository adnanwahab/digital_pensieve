-- Persist one decompressed inventory sample per Cloudflare invocation.
ALTER TABLE archive_runs ADD COLUMN inventory_sample_cursor INTEGER NOT NULL DEFAULT 0;
