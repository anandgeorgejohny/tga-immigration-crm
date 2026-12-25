-- TGA CRM Operations Rebuild — 003 audit sequence + document version uniqueness
-- audit.mjs hash-chain requires a monotonically increasing `seq` per row;
-- 001_core.sql omitted it, so appendAudit/verifyChain cannot work against
-- the schema as shipped. repo-pg.mjs writes seq explicitly.
BEGIN;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS seq bigint;
CREATE UNIQUE INDEX IF NOT EXISTS idx_audit_seq ON audit_logs(seq) WHERE seq IS NOT NULL;

-- repo-pg upserts the latest document per slot by version; make that
-- invariant enforceable instead of relying on check-then-insert.
CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_slot_version
  ON documents(slot_id, version) WHERE deleted_at IS NULL;
COMMIT;
