# Database — TGA CRM Operations Rebuild

Postgres 14+ (Neon/Supabase/self-hosted). Connection via `DATABASE_URL`
(e.g. `postgres://user:pass@host:5432/tga_crm?sslmode=require`). Never commit it.

## Run migrations (in order, once each)
```bash
export DATABASE_URL=postgres://...
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/001_core.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/002_operations.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/seed.sql
```
Each migration is a single transaction; a failure rolls back cleanly.
Track applied migrations in your deploy tool / a `schema_migrations` table before
adding 003+. Do not edit an applied migration — add a new one.

## First admin
Seed contains no users/passwords by design. Create the administrator with the
Phase 2b admin script (argon2id hash, `must_change_password=true`, MFA enrolment).

## Rollback
No down-migrations in Phase 2a: restore from backup/snapshot taken before applying.
Take a backup first: `pg_dump "$DATABASE_URL" -Fc -f pre-migration.dump`.

## Notes
- IDs: UUIDs generated server-side (DB defaults as backstop).
- Audit logs are append-only + hash-chained; revoke UPDATE/DELETE from the app role.
- Files live in S3-compatible storage; DB stores `storage_key` + checksum only.
- Passport/bank/salary fields are masked at serialization per `src/ops/permissions.mjs`.
