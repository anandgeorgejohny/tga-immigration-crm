-- TGA CRM Operations Rebuild — 002 operations domain
-- Status strings mirror src/ops/*.mjs exactly. Ownership is user FKs, never role-title text.
BEGIN;

CREATE TABLE cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE, lead_id uuid REFERENCES leads(id), client_id uuid REFERENCES clients(id),
  program text NOT NULL, destination text, visa_category text,
  stage text NOT NULL DEFAULT 'intake_handover',
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','on_hold','visa_granted','visa_refused','withdrawn','closed')),
  assigned_officer_id uuid REFERENCES users(id),   -- case_officer
  doc_officer_id uuid REFERENCES users(id),        -- documentation_officer
  sales_owner_id uuid REFERENCES users(id),
  branch_id uuid REFERENCES branches(id), team_id uuid REFERENCES teams(id),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','critical')),
  lodgement_target_date date,
  payment_gate_cleared boolean NOT NULL DEFAULT false,
  qa_approved boolean NOT NULL DEFAULT false,
  decision_outcome text CHECK (decision_outcome IN ('granted','refused')),
  decision_date date, decision_reasons text[] NOT NULL DEFAULT '{}',
  decision_reference text,
  fields jsonb NOT NULL DEFAULT '{}'::jsonb,       -- program requiredFields
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK (decision_outcome <> 'refused' OR cardinality(decision_reasons) > 0));
CREATE INDEX idx_cases_lead ON cases(lead_id); CREATE INDEX idx_cases_client ON cases(client_id);
CREATE INDEX idx_cases_assigned ON cases(assigned_officer_id);
CREATE INDEX idx_cases_doc_officer ON cases(doc_officer_id);
CREATE INDEX idx_cases_sales_owner ON cases(sales_owner_id);
CREATE INDEX idx_cases_stage ON cases(stage);
CREATE INDEX idx_cases_branch_stage ON cases(branch_id, stage);

CREATE TABLE case_stage_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  from_stage text, to_stage text NOT NULL,
  changed_by uuid REFERENCES users(id), override_reason text,
  overridden_blockers jsonb, at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX idx_stage_history_case ON case_stage_history(case_id, at);

CREATE TABLE case_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  title text NOT NULL, type text, stage_key text,
  assignee_id uuid REFERENCES users(id), assignee_role text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN
    ('open','in_progress','waiting_client','waiting_authority','waiting_payment','completed','cancelled')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','critical')),
  required boolean NOT NULL DEFAULT false, evidence_note text,
  due_at timestamptz, completed_at timestamptz, completed_by uuid REFERENCES users(id),
  history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz);
CREATE INDEX idx_tasks_case ON case_tasks(case_id);
CREATE INDEX idx_tasks_assignee_due ON case_tasks(assignee_id, due_at);
CREATE INDEX idx_tasks_status_due ON case_tasks(status, due_at);

CREATE TABLE document_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  template_key text NOT NULL, label text, category text,
  person text NOT NULL DEFAULT 'main',        -- main|spouse|dependent_1...
  mandatory boolean NOT NULL DEFAULT false,
  attestation_required boolean NOT NULL DEFAULT false,
  translation_required boolean NOT NULL DEFAULT false,
  validity_months int,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN
    ('requested','uploaded','under_review','verified','rejected','expired','archived')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (case_id, template_key, person));
CREATE INDEX idx_slots_case_status ON document_slots(case_id, status);

CREATE TABLE documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id uuid NOT NULL REFERENCES document_slots(id) ON DELETE CASCADE,
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  storage_key text NOT NULL,                  -- S3/R2 object key; file never in DB
  file_name text, content_type text, size_bytes bigint, checksum_sha256 text,
  version int NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'uploaded' CHECK (status IN
    ('requested','uploaded','under_review','verified','rejected','expired','archived')),
  uploaded_by uuid REFERENCES users(id), verified_by uuid REFERENCES users(id),
  verified_at timestamptz, rejected_at timestamptz,
  rejection_reason text CHECK (rejection_reason IN
    ('illegible','expired_document','wrong_document','incomplete_pages','name_mismatch',
     'not_attested','not_translated','outdated','mismatch_details','other')),
  rejection_note text, expiry_date date,
  history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK (status <> 'verified' OR verified_by IS NULL OR uploaded_by IS NULL OR verified_by <> uploaded_by),
  CHECK (status <> 'rejected' OR rejection_reason IS NOT NULL));
CREATE INDEX idx_documents_slot ON documents(slot_id);
CREATE INDEX idx_documents_case_status ON documents(case_id, status);
CREATE INDEX idx_documents_expiry ON documents(expiry_date) WHERE status = 'verified';
CREATE INDEX idx_documents_uploaded_by ON documents(uploaded_by);
CREATE INDEX idx_documents_verified_by ON documents(verified_by);

CREATE TABLE authority_tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  family text NOT NULL, track_key text NOT NULL, label text,
  status text NOT NULL,                        -- per-track statuses validated in authority.mjs
  status_changed_at timestamptz NOT NULL DEFAULT now(),
  expiry_months int, history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz, UNIQUE (case_id, track_key));
CREATE INDEX idx_tracks_case ON authority_tracks(case_id);

CREATE TABLE case_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  type text NOT NULL, value text NOT NULL, issued_at date,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (case_id, type, value));
CREATE INDEX idx_references_case ON case_references(case_id);

CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('biometrics','medical','vfs','embassy','interview')),
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled','completed','no_show','cancelled')),
  scheduled_at timestamptz NOT NULL, location text, centre text, notes text,
  previous_scheduled_at timestamptz, history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz);
CREATE INDEX idx_appointments_case ON appointments(case_id);
CREATE UNIQUE INDEX idx_appointments_one_scheduled ON appointments(case_id, type)
  WHERE status = 'scheduled' AND deleted_at IS NULL;
CREATE INDEX idx_appointments_when ON appointments(scheduled_at) WHERE status = 'scheduled';

CREATE TABLE adr_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  items text[] NOT NULL, issued_at timestamptz NOT NULL DEFAULT now(),
  deadline_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','responded')),
  responded_at timestamptz, response_note text, response_document_ids uuid[] NOT NULL DEFAULT '{}',
  history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz, CHECK (deadline_at > issued_at));
CREATE INDEX idx_adr_case ON adr_requests(case_id);
CREATE INDEX idx_adr_deadline ON adr_requests(deadline_at) WHERE status = 'open';

CREATE TABLE handover_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id), case_id uuid REFERENCES cases(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected')),
  checklist jsonb NOT NULL DEFAULT '{}'::jsonb, missing text[] NOT NULL DEFAULT '{}',
  decided_by uuid REFERENCES users(id), decided_at timestamptz, reason text,
  history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX idx_handover_lead ON handover_records(lead_id);
CREATE INDEX idx_handover_status ON handover_records(status);

CREATE TABLE qa_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  reviewer_id uuid REFERENCES users(id), score numeric(5,2) NOT NULL,
  grade text NOT NULL CHECK (grade IN ('pass','review','fail')),
  answers jsonb NOT NULL DEFAULT '{}'::jsonb, failed_criteria text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX idx_qa_case ON qa_reviews(case_id);

-- Passport numbers: stored for custody operations, masked at serialization for all
-- roles except compliance_officer + custodian on duty (permissions.mjs MASKED_FIELDS).
-- Dual-control: checked_out_by and released_by must differ for embassy/VFS release.
CREATE TABLE passport_custody (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES clients(id), case_id uuid REFERENCES cases(id),
  passport_number text NOT NULL, barcode text UNIQUE, safe_location text,
  status text NOT NULL DEFAULT 'in_safe'
    CHECK (status IN ('in_safe','checked_out','with_client','returned_final')),
  custodian_id uuid REFERENCES users(id), checked_out_by uuid REFERENCES users(id),
  released_by uuid REFERENCES users(id), received_at timestamptz, returned_at timestamptz,
  passport_expiry date, history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz);
CREATE INDEX idx_custody_case ON passport_custody(case_id);
CREATE INDEX idx_custody_status ON passport_custody(status);

CREATE TABLE agreements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid REFERENCES cases(id), lead_id uuid REFERENCES leads(id),
  client_id uuid REFERENCES clients(id),
  template_name text, template_version text, language text DEFAULT 'en',
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','sent','signed','active','terminated','expired')),
  retainer_amount numeric(14,2), currency text NOT NULL DEFAULT 'AED',
  signed_storage_key text, sent_at timestamptz, signed_at timestamptz,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz);
CREATE INDEX idx_agreements_case ON agreements(case_id);
CREATE INDEX idx_agreements_status ON agreements(status);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['cases','case_stage_history','case_tasks','document_slots','documents',
    'authority_tracks','case_references','appointments','adr_requests','handover_records',
    'qa_reviews','passport_custody','agreements'] LOOP
    EXECUTE format('CREATE TRIGGER trg_%s_updated BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP; END $$;
COMMIT;
