-- TGA CRM Operations Rebuild — 001 core identity, sessions, clients, leads, audit
-- Postgres 14+. IDs are server-generated UUIDs (contract: src/server repo layer).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

CREATE TABLE branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE, name text NOT NULL, city text, country text DEFAULT 'AE',
  timezone text NOT NULL DEFAULT 'Asia/Dubai', is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz);
CREATE TABLE teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE, name text NOT NULL,
  branch_id uuid REFERENCES branches(id),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz);
CREATE INDEX idx_teams_branch ON teams(branch_id);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id text UNIQUE, name text NOT NULL, email citext,
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,               -- argon2id, never plaintext
  mfa_secret text, mfa_enabled boolean NOT NULL DEFAULT false,
  must_change_password boolean NOT NULL DEFAULT true,
  role text NOT NULL CHECK (role IN (
    'sales_executive','sales_manager','sales_head','administrator',
    'operations_manager','documentation_officer','case_officer',
    'compliance_officer','reception','telecaller','senior_counsellor',
    'finance','hr','marketing')),
  team_id uuid REFERENCES teams(id), branch_id uuid REFERENCES branches(id),
  manager_id uuid REFERENCES users(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deactivated')),
  last_login_at timestamptz, failed_login_count int NOT NULL DEFAULT 0, locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz);
CREATE UNIQUE INDEX idx_users_email ON users(email) WHERE email IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_users_team ON users(team_id); CREATE INDEX idx_users_branch ON users(branch_id);
CREATE INDEX idx_users_manager ON users(manager_id); CREATE INDEX idx_users_role ON users(role);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,           -- sha256 of opaque token; raw token never stored
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL, revoked_at timestamptz,
  ip inet, user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at) WHERE revoked_at IS NULL;

CREATE TABLE clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE, full_name text NOT NULL, email citext, phone text,
  nationality text, date_of_birth date,
  passport_number text,                      -- masked at serialization (permissions.mjs)
  passport_expiry date, branch_id uuid REFERENCES branches(id),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz);
CREATE INDEX idx_clients_branch ON clients(branch_id);
CREATE INDEX idx_clients_phone ON clients(phone);

-- Minimal lead link table for handover; full sales schema is a later phase.
CREATE TABLE leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE, name text NOT NULL, phone text, email citext,
  stage text NOT NULL DEFAULT 'new_lead',
  owner_id uuid REFERENCES users(id), team_id uuid REFERENCES teams(id),
  branch_id uuid REFERENCES branches(id), client_id uuid REFERENCES clients(id),
  destination text, visa_category text, program text,
  handover jsonb NOT NULL DEFAULT '{}'::jsonb,  -- HANDOVER_CHECKLIST booleans
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz);
CREATE INDEX idx_leads_owner ON leads(owner_id); CREATE INDEX idx_leads_team ON leads(team_id);
CREATE INDEX idx_leads_branch ON leads(branch_id); CREATE INDEX idx_leads_stage ON leads(stage);

-- Append-only, hash-chained. No UPDATE/DELETE grants for app role in production.
CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users(id), action text NOT NULL,
  entity text NOT NULL, entity_id uuid,
  before jsonb, after jsonb, ip inet, user_agent text,
  prev_hash text, hash text NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX idx_audit_entity ON audit_logs(entity, entity_id);
CREATE INDEX idx_audit_actor_at ON audit_logs(actor_id, at DESC);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app','email','whatsapp','sms')),
  type text NOT NULL, title text NOT NULL, body text,
  entity text, entity_id uuid, read_at timestamptz, sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX idx_notifications_user_unread ON notifications(user_id, created_at DESC) WHERE read_at IS NULL;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['branches','teams','users','sessions','clients','leads','notifications'] LOOP
    EXECUTE format('CREATE TRIGGER trg_%s_updated BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP; END $$;
COMMIT;
