-- Count only stored shards. Existing pilot rows are reconciled to backfill hashes/bytes.
ALTER TABLE journal_shards ADD COLUMN status TEXT NOT NULL DEFAULT 'stored' CHECK(status IN ('stored','missing','corrupt'));
ALTER TABLE journal_shards ADD COLUMN stored_bytes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE journal_shards ADD COLUMN checksum_sha256 TEXT;
ALTER TABLE journal_shards ADD COLUMN generator_version TEXT;
ALTER TABLE journal_shards ADD COLUMN verified_at TEXT;
ALTER TABLE journal_shards ADD COLUMN generation_ms REAL NOT NULL DEFAULT 0;
ALTER TABLE journal_shards ADD COLUMN compression_ms REAL NOT NULL DEFAULT 0;
ALTER TABLE journal_shards ADD COLUMN processing_wall_ms REAL NOT NULL DEFAULT 0;
CREATE INDEX idx_journal_shards_status ON journal_shards(status,day,pack_index);
