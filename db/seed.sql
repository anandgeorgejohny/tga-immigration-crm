-- Seed: reference data only. NO users, passwords, or PII.
-- Create the first administrator with the server admin script (Phase 2b),
-- which hashes the password with argon2id and forces a change on first login.
BEGIN;
INSERT INTO branches (code, name, city) VALUES
  ('DXB-HQ','Dubai HQ','Dubai'), ('AUH','Abu Dhabi Desk','Abu Dhabi')
ON CONFLICT (code) DO NOTHING;

INSERT INTO teams (code, name, branch_id) VALUES
  ('team_alpha','Team Alpha',(SELECT id FROM branches WHERE code='DXB-HQ')),
  ('team_beta','Team Beta',(SELECT id FROM branches WHERE code='AUH')),
  ('operations','Operations',(SELECT id FROM branches WHERE code='DXB-HQ')),
  ('front_office','Front Office',(SELECT id FROM branches WHERE code='DXB-HQ')),
  ('compliance_legal','Compliance & Legal',(SELECT id FROM branches WHERE code='DXB-HQ')),
  ('finance','Finance',(SELECT id FROM branches WHERE code='DXB-HQ')),
  ('human_resources','Human Resources',(SELECT id FROM branches WHERE code='DXB-HQ')),
  ('marketing_growth','Marketing & Growth',(SELECT id FROM branches WHERE code='DXB-HQ')),
  ('executive','Executive',(SELECT id FROM branches WHERE code='DXB-HQ'))
ON CONFLICT (code) DO NOTHING;
-- Program stage/checklist templates live in code (src/ops/workflow.mjs,
-- src/ops/documents.mjs) and are versioned with the app, not seeded as rows.
COMMIT;
