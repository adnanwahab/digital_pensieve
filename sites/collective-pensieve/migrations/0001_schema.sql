-- Physical packs are 1,000 synthetic journals each, indexed once per R2 object.
-- Explicit overrides and withdrawals are separate; virtual journals are not stored objects.
CREATE TABLE IF NOT EXISTS journal_shards (
  r2_key TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  pack_index INTEGER NOT NULL,
  start_id INTEGER NOT NULL,
  end_id INTEGER NOT NULL,
  item_count INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(day,pack_index)
);
CREATE INDEX IF NOT EXISTS idx_journal_shards_day ON journal_shards(day,pack_index);
CREATE TABLE IF NOT EXISTS journal_overrides (
  id INTEGER NOT NULL,
  day TEXT NOT NULL,
  r2_key TEXT,
  genre TEXT,
  theme TEXT,
  title TEXT,
  excerpt TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  PRIMARY KEY(day,id)
);
CREATE INDEX IF NOT EXISTS idx_journal_overrides_active ON journal_overrides(day,active);
CREATE TABLE IF NOT EXISTS archive_runs (
  day TEXT PRIMARY KEY,
  next_pack INTEGER NOT NULL DEFAULT 0,
  target_packs INTEGER NOT NULL,
  per_tick INTEGER NOT NULL DEFAULT 40,
  active INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
