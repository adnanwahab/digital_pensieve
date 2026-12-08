-- Durable outbox, bounded background work, measured budget approvals and constant-time storage totals.
ALTER TABLE archive_runs ADD COLUMN state TEXT NOT NULL DEFAULT 'paused';
ALTER TABLE archive_runs ADD COLUMN max_pending INTEGER NOT NULL DEFAULT 1000;
ALTER TABLE archive_runs ADD COLUMN max_attempts INTEGER NOT NULL DEFAULT 3;
ALTER TABLE archive_runs ADD COLUMN lease_until INTEGER NOT NULL DEFAULT 0;
ALTER TABLE archive_runs ADD COLUMN lease_token TEXT;
ALTER TABLE archive_runs ADD COLUMN budget_usd REAL NOT NULL DEFAULT 25;
ALTER TABLE archive_runs ADD COLUMN pause_reason TEXT;
ALTER TABLE archive_runs ADD COLUMN inventory_cursor TEXT;
ALTER TABLE archive_runs ADD COLUMN inventory_packs INTEGER NOT NULL DEFAULT 0;
ALTER TABLE archive_runs ADD COLUMN inventory_bytes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE archive_runs ADD COLUMN reconciled_at TEXT;
ALTER TABLE archive_runs ADD COLUMN started_at TEXT;
-- Never resume an earlier implementation's dispatch job implicitly during migration.
UPDATE archive_runs SET active=0,state='paused',pause_reason='Pipeline migration requires explicit resume';

CREATE TABLE archive_totals (
 day TEXT PRIMARY KEY,
 stored_packs INTEGER NOT NULL DEFAULT 0,
 stored_records INTEGER NOT NULL DEFAULT 0,
 stored_bytes INTEGER NOT NULL DEFAULT 0,
 processing_wall_ms REAL NOT NULL DEFAULT 0
);
INSERT INTO archive_totals(day,stored_packs,stored_records,stored_bytes,processing_wall_ms)
 SELECT day,SUM(status='stored'),SUM(CASE WHEN status='stored' THEN item_count ELSE 0 END),
 SUM(CASE WHEN status='stored' THEN stored_bytes ELSE 0 END),
 SUM(CASE WHEN status='stored' THEN processing_wall_ms ELSE 0 END)
 FROM journal_shards GROUP BY day;
CREATE TRIGGER archive_shard_insert AFTER INSERT ON journal_shards BEGIN
 INSERT INTO archive_totals(day,stored_packs,stored_records,stored_bytes,processing_wall_ms)
 VALUES(NEW.day,NEW.status='stored',CASE WHEN NEW.status='stored' THEN NEW.item_count ELSE 0 END,
 CASE WHEN NEW.status='stored' THEN NEW.stored_bytes ELSE 0 END,CASE WHEN NEW.status='stored' THEN NEW.processing_wall_ms ELSE 0 END)
 ON CONFLICT(day) DO UPDATE SET stored_packs=stored_packs+excluded.stored_packs,
 stored_records=stored_records+excluded.stored_records,stored_bytes=stored_bytes+excluded.stored_bytes,
 processing_wall_ms=processing_wall_ms+excluded.processing_wall_ms;
END;
CREATE TRIGGER archive_shard_update AFTER UPDATE ON journal_shards BEGIN
 UPDATE archive_totals SET stored_packs=stored_packs-(OLD.status='stored')+(NEW.status='stored'),
 stored_records=stored_records-CASE WHEN OLD.status='stored' THEN OLD.item_count ELSE 0 END+CASE WHEN NEW.status='stored' THEN NEW.item_count ELSE 0 END,
 stored_bytes=stored_bytes-CASE WHEN OLD.status='stored' THEN OLD.stored_bytes ELSE 0 END+CASE WHEN NEW.status='stored' THEN NEW.stored_bytes ELSE 0 END,
 processing_wall_ms=processing_wall_ms-CASE WHEN OLD.status='stored' THEN OLD.processing_wall_ms ELSE 0 END+CASE WHEN NEW.status='stored' THEN NEW.processing_wall_ms ELSE 0 END
 WHERE day=OLD.day;
 UPDATE archive_runs SET state='repair-needed',active=0,reconciled_at=NULL,
 pause_reason='Physical archive changed after reconciliation',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE day=NEW.day AND state='complete' AND
 (NEW.status!='stored' OR NEW.stored_bytes!=OLD.stored_bytes OR NEW.checksum_sha256 IS NOT OLD.checksum_sha256);
END;
CREATE TRIGGER archive_shard_delete AFTER DELETE ON journal_shards BEGIN
 UPDATE archive_totals SET stored_packs=stored_packs-(OLD.status='stored'),
 stored_records=stored_records-CASE WHEN OLD.status='stored' THEN OLD.item_count ELSE 0 END,
 stored_bytes=stored_bytes-CASE WHEN OLD.status='stored' THEN OLD.stored_bytes ELSE 0 END,
 processing_wall_ms=processing_wall_ms-CASE WHEN OLD.status='stored' THEN OLD.processing_wall_ms ELSE 0 END WHERE day=OLD.day;
 UPDATE archive_runs SET state='repair-needed',active=0,reconciled_at=NULL,
 pause_reason='Physical archive index changed after reconciliation',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE day=OLD.day AND state='complete';
END;

CREATE TABLE archive_pack_jobs (
 day TEXT NOT NULL,
 pack_index INTEGER NOT NULL CHECK(pack_index>=0 AND pack_index<500000),
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','queued','processing','done','failed')),
 attempts INTEGER NOT NULL DEFAULT 0,
 lease_until INTEGER NOT NULL DEFAULT 0,
 sent_at INTEGER NOT NULL DEFAULT 0,
 last_error TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 PRIMARY KEY(day,pack_index)
);
CREATE INDEX archive_jobs_pending ON archive_pack_jobs(day,state,lease_until,pack_index) WHERE state!='done';
CREATE TABLE archive_job_totals (
 day TEXT PRIMARY KEY,
 pending INTEGER NOT NULL DEFAULT 0,
 queued INTEGER NOT NULL DEFAULT 0,
 processing INTEGER NOT NULL DEFAULT 0,
 done INTEGER NOT NULL DEFAULT 0,
 failed INTEGER NOT NULL DEFAULT 0
);
CREATE TRIGGER archive_job_insert AFTER INSERT ON archive_pack_jobs BEGIN
 INSERT INTO archive_job_totals(day,pending,queued,processing,done,failed)
 VALUES(NEW.day,NEW.state='pending',NEW.state='queued',NEW.state='processing',NEW.state='done',NEW.state='failed')
 ON CONFLICT(day) DO UPDATE SET pending=pending+excluded.pending,queued=queued+excluded.queued,
 processing=processing+excluded.processing,done=done+excluded.done,failed=failed+excluded.failed;
END;
CREATE TRIGGER archive_job_update AFTER UPDATE OF state ON archive_pack_jobs BEGIN
 UPDATE archive_job_totals SET pending=pending-(OLD.state='pending')+(NEW.state='pending'),
 queued=queued-(OLD.state='queued')+(NEW.state='queued'),
 processing=processing-(OLD.state='processing')+(NEW.state='processing'),
 done=done-(OLD.state='done')+(NEW.state='done'),failed=failed-(OLD.state='failed')+(NEW.state='failed') WHERE day=OLD.day;
END;
CREATE TRIGGER archive_job_delete AFTER DELETE ON archive_pack_jobs BEGIN
 UPDATE archive_job_totals SET pending=pending-(OLD.state='pending'),queued=queued-(OLD.state='queued'),
 processing=processing-(OLD.state='processing'),done=done-(OLD.state='done'),failed=failed-(OLD.state='failed') WHERE day=OLD.day;
END;
CREATE TABLE archive_metrics (
 day TEXT PRIMARY KEY,
 queue_sends INTEGER NOT NULL DEFAULT 0,
 queue_receives INTEGER NOT NULL DEFAULT 0,
 failed_attempts INTEGER NOT NULL DEFAULT 0,
 retries INTEGER NOT NULL DEFAULT 0,
 r2_reads INTEGER NOT NULL DEFAULT 0,
 r2_writes INTEGER NOT NULL DEFAULT 0,
 processing_wall_ms REAL NOT NULL DEFAULT 0,
 successful_jobs INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE archive_budget_approvals (
 day TEXT PRIMARY KEY,
 budget_usd REAL NOT NULL,
 projected_usd REAL NOT NULL,
 measured_usd REAL,
 pilot_records INTEGER NOT NULL,
 cpu_ms_measured REAL NOT NULL,
 quotas_verified INTEGER NOT NULL,
 evidence_json TEXT NOT NULL,
 approved_at TEXT NOT NULL,
 valid_until TEXT NOT NULL
);
CREATE TABLE archive_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 day TEXT NOT NULL,
 event TEXT NOT NULL,
 detail_json TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE INDEX archive_audit_day ON archive_audit(day,id);
CREATE TABLE archive_dispatch_daily (
 utc_day TEXT PRIMARY KEY,
 messages_reserved INTEGER NOT NULL DEFAULT 0
);
