import { User } from './api';
import { can, scopeOf, canSeeField, maskPassport } from './logic/permissions';
import { seedClients, getProgram, programForCase } from './logic/programs';
import { completeness, expiryRadar } from './logic/documents';
import { slaStatus, escalationLevel } from './logic/tasks';
import { evaluateHandover, scoreQa } from './logic/handover';

const USERS: User[] = [
  { id: 1, username: 'sales.exec1', role: 'sales_executive', role_title: 'Sales Executive - Desk 1', team: 'Team Alpha', branch: 'Dubai HQ', avatar_code: 'SE1' },
  { id: 2, username: 'sales.exec2', role: 'sales_executive', role_title: 'Sales Executive - Desk 2', team: 'Team Alpha', branch: 'Dubai HQ', avatar_code: 'SE2' },
  { id: 3, username: 'sales.exec3', role: 'sales_executive', role_title: 'Sales Executive - Desk 3', team: 'Team Beta', branch: 'Abu Dhabi Desk', avatar_code: 'SE3' },
  { id: 4, username: 'sales.manager', role: 'sales_manager', role_title: 'Sales Manager - Team Alpha', team: 'Team Alpha', branch: 'Dubai HQ', avatar_code: 'SM' },
  { id: 5, username: 'sales.head', role: 'sales_head', role_title: 'Sales Head', team: 'Executive', branch: 'Dubai HQ', avatar_code: 'SH' },
  { id: 6, username: 'ops.manager', role: 'operations_manager', role_title: 'Operations Manager', team: 'Operations', branch: 'Dubai HQ', avatar_code: 'OM' },
  { id: 7, username: 'admin', role: 'administrator', role_title: 'System Administrator', team: 'Executive', branch: 'Dubai HQ', avatar_code: 'AD' },
  { id: 8, username: 'reception', role: 'reception', role_title: 'Front Desk / Reception', team: 'Front Office', branch: 'Dubai HQ', avatar_code: 'RC' },
  { id: 9, username: 'telecaller', role: 'telecaller', role_title: 'Telecaller / Lead Gen Executive', team: 'Team Alpha', branch: 'Dubai HQ', avatar_code: 'TC' },
  { id: 10, username: 'counsellor', role: 'senior_counsellor', role_title: 'Senior Counsellor / Immigration Consultant', team: 'Team Alpha', branch: 'Dubai HQ', avatar_code: 'SC' },
  { id: 11, username: 'doc.officer', role: 'documentation_officer', role_title: 'Documentation Officer', team: 'Operations', branch: 'Dubai HQ', avatar_code: 'DO' },
  { id: 12, username: 'case.officer', role: 'case_officer', role_title: 'Case Processing Officer', team: 'Operations', branch: 'Dubai HQ', avatar_code: 'CO' },
  { id: 13, username: 'compliance', role: 'compliance_officer', role_title: 'Compliance Officer', team: 'Compliance & Legal', branch: 'Dubai HQ', avatar_code: 'CL' },
  { id: 14, username: 'finance', role: 'finance', role_title: 'Finance / Accounts', team: 'Finance', branch: 'Dubai HQ', avatar_code: 'FN' },
  { id: 15, username: 'hr', role: 'hr', role_title: 'HR Manager', team: 'Human Resources', branch: 'Dubai HQ', avatar_code: 'HR' },
  { id: 16, username: 'marketing', role: 'marketing', role_title: 'Marketing Team Lead', team: 'Marketing & Growth', branch: 'Dubai HQ', avatar_code: 'MK' },
];

const today = new Date().toISOString().slice(0, 10);

const STATE = {
  leads: [
    { id: 1, lead_code: 'TGA-L-1001', applicant_name: 'Aarav Mehta', email: 'aarav.mehta@example.ae', phone: '+971 50 412 8891', lead_source: 'Meta Ads', campaign_name: 'UAE_Canada_PR_Q4', assigned_to: 1, owner_role: 'Sales Executive - Desk 1', assigned_team: 'Team Alpha', intended_destination: 'Canada', visa_category: 'Canada PR', current_emirate: 'Dubai', lead_quality: 'Hot', pipeline_stage: 'Qualified', next_follow_up_date: today, next_action: 'Send CRS breakdown', quoted_amount: 18000, amount_received: 0, lead_score: 85, priority: 'P1', expectation: 'Ready to Start', anti_misselling_attested: 1, received_at: new Date().toISOString() },
    { id: 2, lead_code: 'TGA-L-1002', applicant_name: 'Fatima Al Suwaidi', email: 'fatima.s@example.ae', phone: '+971 52 998 1204', lead_source: 'Google Ads', campaign_name: 'UK_Skilled_Dubai', assigned_to: 1, owner_role: 'Sales Executive - Desk 1', assigned_team: 'Team Alpha', intended_destination: 'United Kingdom', visa_category: 'UK Skilled Worker', current_emirate: 'Abu Dhabi', lead_quality: 'Hot', pipeline_stage: 'Proposal Sent', next_follow_up_date: today, next_action: 'Follow up on retainer', quoted_amount: 14500, discount_percent: 15, discount_approval_status: 'Pending', amount_received: 0, lead_score: 90, priority: 'P1', expectation: 'Ready to Start', anti_misselling_attested: 1, received_at: new Date().toISOString() },
    { id: 3, lead_code: 'TGA-L-1003', applicant_name: 'Rohan Kulkarni', email: 'rohan.k@example.ae', phone: '+971 55 771 3340', lead_source: 'WhatsApp', campaign_name: 'AUS_Study_2026', assigned_to: 1, owner_role: 'Sales Executive - Desk 1', assigned_team: 'Team Alpha', intended_destination: 'Australia', visa_category: 'Australia Student Visa', current_emirate: 'Dubai', lead_quality: 'Warm', pipeline_stage: 'Assigned', next_follow_up_date: today, next_action: 'First contact call', quoted_amount: 9500, amount_received: 0, lead_score: 70, priority: 'P2', expectation: 'Needs Meeting', anti_misselling_attested: 1, received_at: new Date().toISOString() },
    { id: 4, lead_code: 'TGA-L-1004', applicant_name: 'Elena Petrova', email: 'elena.p@example.ae', phone: '+971 58 221 9087', lead_source: 'Website', campaign_name: 'Germany_Chancenkarte', assigned_to: 2, owner_role: 'Sales Executive - Desk 2', assigned_team: 'Team Alpha', intended_destination: 'Germany', visa_category: 'Germany Opportunity Card', current_emirate: 'Sharjah', lead_quality: 'Hot', pipeline_stage: 'Payment Pending', next_follow_up_date: today, next_action: 'Collect balance', quoted_amount: 12000, amount_received: 5700, lead_score: 88, priority: 'P1', expectation: 'Ready to Start', anti_misselling_attested: 1, received_at: new Date().toISOString() },
    { id: 5, lead_code: 'TGA-L-1005', applicant_name: 'Tariq Mahmood', email: 'tariq.m@example.ae', phone: '+971 56 304 5512', lead_source: 'Referral', campaign_name: 'VIP_Referral_UAE', assigned_to: 2, owner_role: 'Sales Executive - Desk 2', assigned_team: 'Team Alpha', intended_destination: 'UAE', visa_category: 'UAE Golden Visa', current_emirate: 'Dubai', lead_quality: 'Hot', pipeline_stage: 'Won', next_follow_up_date: today, next_action: 'Handover completed', quoted_amount: 16000, amount_received: 16000, lead_score: 95, priority: 'P1', expectation: 'Ready to Start', anti_misselling_attested: 1, received_at: new Date().toISOString() },
  ] as any[],
  cases: [
    { id: 1, case_code: 'TGA-CS-2001', client_name: 'Tariq Mahmood', destination: 'UAE', visa_category: 'UAE Golden Visa', assigned_ops_role: 'Operations Manager', sales_owner_role: 'Sales Executive - Desk 2', process_stage: 'Personal Documents', progress_percent: 45, retainer_value: 16000, status: 'In Progress', missingMandatoryCount: 1, tasks: [{ id: 1, title: 'Verify UAE Emirates ID & Passport', description: 'Check 6-month validity', task_type: 'DOCUMENT', required: 1, status: 'Completed' }, { id: 2, title: 'Salary Certificate & Bank Statement', description: 'Attested AED 30k+ proof', task_type: 'DOCUMENT', required: 1, status: 'In Progress' }] },
    { id: 2, case_code: 'TGA-CS-2002', client_name: 'Maya Al Marri', destination: 'Canada', visa_category: 'Canada PR', assigned_ops_role: 'Operations Manager', sales_owner_role: 'Sales Executive - Desk 1', process_stage: 'Academic & Skill Assessment', progress_percent: 68, retainer_value: 18500, status: 'In Progress', missingMandatoryCount: 0, tasks: [{ id: 3, title: 'WES Educational Credential Assessment', description: 'Track transcript dispatch', task_type: 'DOCUMENT', required: 1, status: 'Waiting Approval' }] },
    { id: 3, case_code: 'TGA-CS-2003', client_name: 'Omar Al Nuaimi', destination: 'Australia', visa_category: 'Australia Student Visa', assigned_ops_role: 'Operations Manager', sales_owner_role: 'Sales Executive - Desk 3', process_stage: 'Application Lodged', progress_percent: 88, retainer_value: 12000, status: 'Lodged', missingMandatoryCount: 0, tasks: [] },
  ] as any[],
  documents: [
    { id: 1, case_id: 1, lead_id: 5, doc_name: 'Passport Copy', doc_category: 'Identity', file_name: 'Tariq_Passport_2026.pdf', file_size: '1.4 MB', uploaded_by_role: 'Sales Executive - Desk 2', uploaded_by_id: 2, status: 'verified', mandatory: 1, verified: 1, archived: 0, expiry_date: '2030-05-12' },
    { id: 2, case_id: 1, lead_id: 5, doc_name: 'UAE Salary Certificate', doc_category: 'Employment', file_name: 'Salary_Cert.pdf', file_size: '820 KB', uploaded_by_role: 'Operations Manager', uploaded_by_id: 6, status: 'under_review', mandatory: 1, verified: 0, archived: 0, expiry_date: null },
  ] as any[],
  agreements: [
    { id: 1, template_name: 'UAE Golden Visa Retainer Agreement', country: 'UAE', language: 'English', client_name: 'Tariq Mahmood', service_opted: 'UAE Golden Visa Executive', retainer_amount: 16000, generated_by_role: 'Operations Manager', status: 'Signed', created_at: new Date().toISOString() },
  ] as any[],
  appointments: [
    { id: 1, applicant_name: 'Aarav Mehta', phone: '+971 50 412 8891', appointment_type: 'Walk-in Consultation', assigned_role: 'Senior Counsellor / Immigration Consultant', appt_date: today, appt_time: '11:30', status: 'Scheduled', notes: 'Express Entry CRS Review' },
    { id: 2, applicant_name: 'Rohan Kulkarni', phone: '+971 55 771 3340', appointment_type: 'Callback Requested', assigned_role: 'Telecaller / Lead Gen Executive', appt_date: today, appt_time: '16:30', status: 'Pending Callback', notes: 'Australia Student Visa' },
  ] as any[],
  campaigns: [
    { id: 1, campaign_code: 'CMP-2026-EXPO', name: 'Dubai Global Immigration & Study Abroad Expo 2026', channel: 'Immigration Seminars / Expo', destination: 'Global', inquiries: 310, qualified_rate: 59.7, spend: 22000, budget: 25000, cpl: 70.97, status: 'ACTIVE' },
    { id: 2, campaign_code: 'CMP-2026-CAEE', name: 'Canada Express Entry 2026 CRS Boost Campaign', channel: 'Meta Ads (FB/IG)', destination: 'Canada', inquiries: 142, qualified_rate: 47.9, spend: 9450, budget: 15000, cpl: 66.55, status: 'ACTIVE' },
  ] as any[],
  invoices: [
    { id: 1, invoice_no: 'INV-2026-001', client_name: 'Tariq Mahmood', service_name: 'UAE Golden Visa Executive', professional_fee: 15238.1, vat_amount: 761.9, total_amount: 16000, paid_amount: 16000, status: 'Paid' },
    { id: 2, invoice_no: 'INV-2026-002', client_name: 'Elena Petrova', service_name: 'Germany Opportunity Card', professional_fee: 10857.14, vat_amount: 542.86, total_amount: 11400, paid_amount: 5700, status: 'Partial' },
  ] as any[],
  compliance: [
    { id: 1, category: 'Consultant License', title: 'ICCRC / CICC Principal Consultant License', reference_code: 'CICC-R708912', status: 'Compliant', severity: 'Normal', notes: 'Active & verified' },
    { id: 2, category: 'Fraud Alert', title: 'Unverified Employment Reference Flagged', reference_code: 'FRD-2026-014', status: 'Flagged', severity: 'Critical', notes: 'Hold submission until HR verification' },
  ] as any[],
  custody: [
    { id: 1, barcode: 'TGA-PASS-10421', client_name: 'Tariq Mahmood', passport_number: 'PK-8841209', safe_location: 'Safe-01 / Shelf-A / Slot-14', status: 'in_safe', custodian_role: 'Front Desk / Reception' },
  ] as any[],
  escrow: [
    { id: 1, ref_no: 'ESC-2026-001', client_name: 'Tariq Mahmood', account_type: 'Client Trust Escrow (0% VAT)', bank_ref: 'ENBD-9821-8841', amount: 16000, direction: 'Credit' },
  ] as any[],
  escalations: [
    { id: 1, ticket_code: 'ESC-101', entity_ref: 'TGA-L-1002', title: 'Discount >10% Approval Pending >24h', severity: 'High', owner_role: 'Sales Manager - Team Alpha', status: 'Open', notes: 'Corporate client requested 15% discount.', created_at: today },
  ] as any[],
  audits: [
    { id: 1, actor_role: 'Sales Manager - Team Alpha', action_type: 'LEAD_ASSIGNED', entity_type: 'Lead', entity_id: 'TGA-L-1001', summary: 'Assigned TGA-L-1001 to Sales Executive - Desk 1', created_at: new Date().toISOString() },
  ] as any[],
  runs: [] as any[],
};


// ---------------------------------------------------------------------------
// Logic wiring (no API-shape or UI changes).
// Permissions/scope/masking, program journeys, document completeness,
// task SLA, handover and QA all come from src/logic/*.ts — the same
// modules the Postgres backend (db/migrations + docs/) enforces in
// production. This static demo keeps Anand's existing demo accounts and
// login behaviour unchanged; real authentication (hashed passwords,
// server sessions, row-level scope in SQL) is the Postgres backend in
// db/ + docs/, NOT this in-browser fallback. Treat every check below as
// demo-parity logic, never as a security boundary.
// ---------------------------------------------------------------------------

const userByRoleTitle = (title: string) => USERS.find((u) => u.role_title === title);
const userById = (id: any) => USERS.find((u) => u.id === Number(id));
const addDays = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
let auditSeq = 1000;
function audit(user: any, actionType: string, entityType: string, entityId: any, summary: string) {
  STATE.audits.unshift({
    id: ++auditSeq,
    actor_user_id: user?.id ?? null,
    actor_role: user?.role_title ?? 'System',
    action_type: actionType,
    entity_type: entityType,
    entity_id: String(entityId),
    summary,
    created_at: new Date().toISOString(),
  });
}

// --- Field masking (logic/permissions MASKED_FIELDS) -----------------------
function maskValue(field: string, value: any) {
  if (value === null || value === undefined) return value;
  if (field === 'passport_number') return maskPassport(value);
  if (field === 'bank_ref') return '••••' + String(value).slice(-4);
  return null; // retainer_value / retainer_amount / salary: hide the number
}
function masked(user: any, record: any): any {
  if (!record || typeof record !== 'object') return record;
  if (Array.isArray(record)) return record.map((r) => masked(user, r));
  const out: any = { ...record };
  for (const field of ['passport_number', 'bank_ref', 'retainer_value', 'salary']) {
    if (field in out && !canSeeField(user.role, field)) out[field] = maskValue(field, out[field]);
  }
  // Agreement/invoice spelling of the same retainer figure.
  if ('retainer_amount' in out && !canSeeField(user.role, 'retainer_value')) {
    out.retainer_amount = null;
  }
  if (Array.isArray(out.tasks)) out.tasks = out.tasks.map((t: any) => masked(user, t));
  if (Array.isArray(out.documents)) out.documents = out.documents.map((d: any) => masked(user, d));
  if (Array.isArray(out.checklist)) out.checklist = out.checklist.map((d: any) => masked(user, d));
  return out;
}
const maskedList = (user: any, rows: any[]) => rows.map((r) => masked(user, r));

// --- Scope (logic/permissions can() + scopeOf()) ---------------------------
// Leads are a sales module (not in the ops matrix), so lead scope mirrors
// the review's target RBAC: own / team / branch / all, none for hr,
// marketing and the system-only administrator.
function leadVisible(user: any, lead: any): boolean {
  switch (user.role) {
    case 'sales_executive':
    case 'telecaller':
      return lead.assigned_to === user.id;
    case 'sales_manager':
    case 'senior_counsellor':
      return lead.assigned_team === user.team || lead.assigned_to === user.id;
    case 'reception':
      return (lead.assigned_branch || 'Dubai HQ') === user.branch;
    case 'sales_head':
    case 'compliance_officer':
      return true;
    case 'operations_manager':
      return (lead.assigned_branch || 'Dubai HQ') === user.branch;
    case 'finance':
      return true; // payment fields only in practice; retainer masked below
    default:
      return false; // hr, marketing, administrator, doc/case officers
  }
}
function caseVisible(user: any, c: any): boolean {
  if (!can(user.role, 'cases', 'view')) return false;
  const scope = scopeOf(user.role, 'cases');
  if (scope === 'all') return true;
  if (scope === 'branch') return (c.branch || 'Dubai HQ') === user.branch;
  if (scope === 'team') return userByRoleTitle(c.sales_owner_role)?.team === user.team;
  if (scope === 'assigned') {
    return c.assigned_officer_id === user.id || c.assigned_ops_role === user.role_title;
  }
  // own: the sales owner who won the client
  return c.sales_owner_role === user.role_title || c.assigned_to === user.id;
}
const visibleLeadsFor = (user: any) => STATE.leads.filter((l) => leadVisible(user, l));
const visibleCasesFor = (user: any) => STATE.cases.filter((c) => caseVisible(user, c));
function documentVisible(user: any, doc: any): boolean {
  if (doc.case_id) {
    const c = STATE.cases.find((x) => x.id === doc.case_id);
    return !!c && caseVisible(user, c) && can(user.role, 'documents', 'view');
  }
  if (doc.lead_id) {
    const lead = STATE.leads.find((x) => x.id === doc.lead_id);
    return !!lead && leadVisible(user, lead);
  }
  return can(user.role, 'documents', 'view') && scopeOf(user.role, 'documents') === 'all';
}
const visibleDocumentsFor = (user: any) => STATE.documents.filter((d) => documentVisible(user, d));

// --- Task enrichment: assignee / due / SLA (logic/tasks) -------------------
const TASK_STATUS_MAP: Record<string, string> = {
  Open: 'open', 'In Progress': 'in_progress', 'Waiting Approval': 'waiting_authority',
  'Waiting Client': 'waiting_client', 'Waiting Payment': 'waiting_payment',
  Completed: 'completed', Cancelled: 'cancelled',
};
function enrichTask(task: any, caseId?: any) {
  const assignee = task.assignee_id ? userById(task.assignee_id) : userByRoleTitle(task.assigned_role || task.assignee_role);
  task.case_id = task.case_id ?? caseId ?? null;
  task.assigned_role = task.assigned_role || task.assignee_role || assignee?.role_title || 'Operations Manager';
  task.assignee_role = task.assigned_role;
  task.assignee_id = task.assignee_id ?? assignee?.id ?? null;
  task.due_date = task.due_date || task.dueAt?.slice(0, 10) || addDays(3);
  task.dueAt = task.dueAt || `${task.due_date}T17:00:00.000Z`;
  const sla = slaStatus({ status: (TASK_STATUS_MAP[task.status] || 'open') as any, dueAt: task.dueAt });
  task.sla_status = sla.status;
  task.sla_hours_left = sla.hoursLeft === null ? null : Math.round(sla.hoursLeft);
  task.escalation_level = escalationLevel({ status: (TASK_STATUS_MAP[task.status] || 'open') as any, dueAt: task.dueAt });
  return task;
}

// --- Case derivation: checklist completeness, handover, QA -----------------
function deriveCase(c: any) {
  const program = getProgram(c.program_code || '') || programForCase(c);
  if (program) {
    c.program_code = program.code;
    c.program_name = program.name;
    c.program_category = program.category;
    if (!c.program_stage) {
      c.program_stage =
        program.stages.find((s) => s.processStep === c.process_stage)?.key || program.stages[0].key;
    }
    const stage = program.stages.find((s) => s.key === c.program_stage);
    c.program_stage_label = stage?.label || c.program_stage;
    c.stage_sla_days = stage?.slaDays ?? null;
    c.exit_criteria = stage?.exitCriteria ?? [];
    c.authority_steps = program.authoritySteps;
    c.program_risks = program.risks;
  }
  c.branch = c.branch || 'Dubai HQ';
  c.assigned_officer_id = c.assigned_officer_id ?? userByRoleTitle(c.assigned_ops_role)?.id ?? null;
  c.checklist = c.checklist || [];
  const comp = completeness(
    c.checklist.map((d: any) => ({
      mandatory: !!d.mandatory,
      status: d.status || (d.verified ? 'verified' : 'requested'),
    })) as any,
  );
  c.missingMandatoryCount = comp.blocking.length;
  c.checklist_percent = comp.percent;
  // Handover + QA are computed, never hardcoded (logic/handover).
  const handover = evaluateHandover({
    agreement_signed: c.agreement_signed ?? c.progress_percent >= 15,
    payment_cleared_or_plan: c.payment_gate_cleared ?? c.retainer_value > 0,
    kyc_complete: c.kyc_complete ?? comp.percent >= 50,
    documents_received: c.documents_received ?? comp.mandatoryVerified > 0,
    client_brief: c.client_brief ?? true,
  } as any);
  c.handover = handover;
  c.handover_ready = handover.ready;
  const qa = scoreQa({
    documentation_completeness: comp.percent / 100,
    checklist_accuracy: 1,
    stage_sla_compliance: (c.tasks || []).some((t: any) => t.sla_status === 'breached') ? 0.5 : 1,
    client_communication: 1,
    authority_data_accuracy: c.authority_ref ? 1 : 0.5,
    payment_gate: c.payment_gate_cleared ?? c.retainer_value > 0 ? 1 : 0,
    file_naming_versioning: 1,
    escalation_handling: 1,
  });
  c.qa_score = qa.score;
  c.qa_grade = qa.grade;
  c.qa_approved = c.qa_approved ?? qa.grade === 'pass';
  c.payment_gate_cleared = c.payment_gate_cleared ?? c.retainer_value > 0;
  (c.tasks || []).forEach((t: any) => enrichTask(t, c.id));
  return c;
}

// Seed augmentation: merge programs.ts seedClients() coverage clients
// (110 — one per stage of every one of the 12 programs) with the existing
// hand-written seeds, deduped by case_code. Existing seeds win.
(function seedCoverageCases() {
  const seen = new Set(STATE.cases.map((c) => c.case_code));
  let docSeq = STATE.documents.length;
  let taskSeq = 1000;
  seedClients().forEach((seed, i) => {
    if (seen.has(seed.case_code)) return;
    seen.add(seed.case_code);
    const program = getProgram(seed.program_code);
    const stageIdx = program ? program.stages.findIndex((s) => s.key === seed.program_stage) : 0;
    const stage = program?.stages[stageIdx];
    const caseId = 100 + i;
    // Checklist state follows journey position: earlier stages verified,
    // current stage partly uploaded, later stages still requested.
    const checklist = (program?.checklist || []).map((item, j) => {
      const verified = stageIdx >= 2 && j < Math.ceil((program?.checklist.length || 0) * (stageIdx / Math.max(1, (program?.stages.length || 1) - 1)));
      const uploaded = !verified && stageIdx >= 1 && j % 3 === 0;
      const doc: any = {
        id: ++docSeq,
        case_id: caseId,
        lead_id: null,
        doc_name: item.label,
        doc_category: item.category,
        file_name: verified || uploaded ? `${seed.case_code}_${item.key}.pdf` : null,
        file_size: verified || uploaded ? '640 KB' : null,
        mandatory: item.mandatory ? 1 : 0,
        verified: verified ? 1 : 0,
        archived: 0,
        status: verified ? 'verified' : uploaded ? 'under_review' : 'requested',
        checklist_key: item.key,
        uploaded_by_role: uploaded || verified ? 'Case Processing Officer' : null,
        uploaded_by_id: uploaded || verified ? 12 : null,
        verified_by_role: verified ? 'Documentation Officer' : null,
        expiry_date: item.validityMonths ? addDays(item.validityMonths * 30) : null,
      };
      STATE.documents.push(doc);
      return doc;
    });
    const tasks = (stage?.autoTasks || []).map((t) => enrichTask({
      id: ++taskSeq,
      case_id: caseId,
      title: t.title,
      description: stage?.description || '',
      task_type: 'ACTION',
      required: 1,
      status: 'Open',
      priority: seed.priority,
      assigned_role: t.ownerRole,
      due_date: addDays(t.dueInDays),
    }, caseId));
    STATE.cases.push(deriveCase({
      id: caseId,
      ...seed,
      tasks,
      checklist,
      documents: checklist,
      stage_history: [],
    }));
  });
  // Enrich the original hand-written seeds the same way.
  STATE.cases.forEach((c) => {
    if (!c.checklist) {
      c.checklist = STATE.documents.filter((d) => d.case_id === c.id);
      c.documents = c.checklist;
    }
    deriveCase(c);
  });
  STATE.documents.forEach((d) => {
    d.status = d.status || (d.verified ? 'verified' : 'under_review');
    d.uploaded_by_id = d.uploaded_by_id ?? userByRoleTitle(d.uploaded_by_role)?.id ?? null;
  });
})();

// Stage-advance gate (program journey + checklist + payment/QA).
// Returns blocker strings; empty means the gate passes.
function stageGateBlockers(user: any, c: any, body: any): string[] {
  const blockers: string[] = [];
  if (!can(user.role, 'cases', 'edit')) {
    blockers.push(`Role "${user.role}" cannot transition case stages`);
    return blockers;
  }
  const program = getProgram(c.program_code || '');
  const stageIdx = program ? program.stages.findIndex((s) => s.key === c.program_stage) : -1;
  const stage = program?.stages[stageIdx];
  const next = program?.stages[stageIdx + 1];
  if (!program || !stage || !next) {
    blockers.push('Case is at the final program stage — nothing to advance to');
    return blockers;
  }
  const comp = completeness(
    (c.checklist || []).map((d: any) => ({
      mandatory: !!d.mandatory,
      status: d.status || (d.verified ? 'verified' : 'requested'),
    })) as any,
  );
  // Document gate bites when leaving document-collection style stages and
  // before lodgement; early counselling/draft stages may advance with
  // documents outstanding (they are chased by auto-tasks instead).
  const lodgementBound = next.processStep === 'Application Lodged' || stage.processStep === 'Financial Proofs';
  if (lodgementBound && comp.blocking.length > 0) {
    blockers.push(
      `${comp.blocking.length} mandatory document(s) not verified — case must not lodge`,
    );
  }
  const confirmed: string[] = body.exit_criteria_met || (body.confirm_exit_criteria ? stage.exitCriteria : []);
  for (const criterion of stage.exitCriteria) {
    if (!confirmed.includes(criterion)) blockers.push(`Exit criterion not confirmed: ${criterion}`);
  }
  if (lodgementBound && !c.payment_gate_cleared) {
    blockers.push('Payment gate not cleared — finance must confirm payment before lodgement');
  }
  if (lodgementBound && !c.qa_approved) {
    blockers.push('QA approval missing — operations_manager QA review required before lodgement');
  }
  return blockers;
}


export async function handleStaticFallback(url: string, options: RequestInit = {}): Promise<any> {
  const path = url.split('?')[0];
  const query = new URLSearchParams(url.split('?')[1] || '');
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(String(options.body)) : {};

  if (path === '/api/auth/login' && method === 'POST') {
    const found = USERS.find((u) => u.username === String(body.username).trim());
    if (!found || body.password !== 'Tga@2026') {
      throw new Error('Invalid username or password');
    }
    const token = `static-demo:${found.username}`;
    return { token, user: found };
  }

  if (path === '/api/auth/forgot-password') {
    return { message: 'Password reset request logged. Contact System Administrator for credentials.' };
  }

  const token = localStorage.getItem('tga_crm_token') || '';
  const uname = token.startsWith('static-demo:') ? token.replace('static-demo:', '') : '';
  const currentUser = USERS.find((u) => u.username === uname);
  if (!currentUser) throw new Error('Authentication required');

  if (path === '/api/auth/me') return { user: currentUser };
  if (path === '/api/auth/logout') return { ok: true };
  const visibleLeads = visibleLeadsFor(currentUser);
  const visibleCases = visibleCasesFor(currentUser);
  const visibleDocuments = visibleDocumentsFor(currentUser);
  const notFound = (): never => { throw new Error('Not found'); }; // 404-style: no existence leak

  if (path === '/api/users') {
    if (['administrator', 'sales_head', 'hr'].includes(currentUser.role)) return { users: USERS };
    if (currentUser.role === 'sales_executive') return { users: USERS.filter((u) => u.id === currentUser.id) };
    return { users: USERS.filter((u) => u.team === currentUser.team || u.id === currentUser.id) };
  }
  if (path === '/api/alerts') {
    const alerts: any[] = [];
    for (const l of visibleLeads) {
      if (l.discount_approval_status === 'Pending' && ['sales_manager', 'sales_head'].includes(currentUser.role)) {
        alerts.push({ id: `disc-${l.id}`, severity: 'warning', title: `Discount approval needed: ${l.lead_code}`, detail: `${l.discount_percent}% requested on ${l.visa_category}`, leadId: l.id });
      }
      if (l.next_follow_up_date && l.next_follow_up_date < today && !['Won', 'Lost', 'Disqualified'].includes(l.pipeline_stage)) {
        alerts.push({ id: `fu-${l.id}`, severity: 'critical', title: `Follow-up overdue: ${l.lead_code}`, detail: `${l.applicant_name} — ${l.next_action || 'Follow-up required'}`, leadId: l.id });
      }
    }
    const radar = expiryRadar(
      visibleDocuments.map((d) => ({ status: d.status, expiryDate: d.expiry_date, doc: d })) as any,
    );
    for (const entry of [...radar.expired, ...radar.within30].slice(0, 10)) {
      const d = (entry as any).document.doc;
      alerts.push({ id: `exp-${d.id}`, severity: entry.daysLeft < 0 ? 'critical' : 'warning', title: `Document expiry: ${d.doc_name}`, detail: `${entry.daysLeft < 0 ? 'Expired' : `Expires in ${entry.daysLeft}d`} (${d.expiry_date})`, caseId: d.case_id });
    }
    for (const c of visibleCases) {
      for (const t of c.tasks || []) {
        if (t.sla_status === 'breached') {
          alerts.push({ id: `sla-${t.id}`, severity: 'critical', title: `Task SLA breached: ${c.case_code}`, detail: `${t.title} (${t.assigned_role}, escalate: ${t.escalation_level})`, caseId: c.id });
        }
      }
    }
    return { alerts: alerts.slice(0, 20) };
  }
  if (path === '/api/search') {
    const q = (query.get('q') || '').trim().toLowerCase();
    const hit = (r: any, fields: string[]) =>
      !q || fields.some((f) => String(r[f] || '').toLowerCase().includes(q));
    return {
      leads: maskedList(currentUser, visibleLeads.filter((l) => hit(l, ['applicant_name', 'lead_code', 'email', 'intended_destination', 'visa_category'])).slice(0, 8)),
      cases: maskedList(currentUser, visibleCases.filter((c) => hit(c, ['client_name', 'case_code', 'destination', 'visa_category', 'program_name'])).slice(0, 6)),
    };
  }
  if (path === '/api/leads' && method === 'GET') {
    return { leads: maskedList(currentUser, visibleLeads), stages: ['New Lead', 'Assigned', 'Contact Attempted', 'Contacted', 'Qualified', 'Consultation Booked', 'Consultation Completed', 'Proposal Sent', 'Payment Pending', 'Won', 'Lost', 'Follow-Up Later', 'Disqualified'], lostReasons: ['No response', 'Price too high', 'Chose competitor', 'Other'] };
  }
  if (path === '/api/leads' && method === 'POST') {
    if (!['sales_executive', 'sales_manager', 'sales_head', 'reception', 'telecaller', 'senior_counsellor'].includes(currentUser.role)) notFound();
    const nl = { id: Math.max(0, ...STATE.leads.map((l) => l.id)) + 1, lead_code: `TGA-L-${1001 + STATE.leads.length}`, ...body, assigned_to: currentUser.role === 'sales_executive' ? currentUser.id : (body.assigned_to ?? currentUser.id), owner_role: currentUser.role_title, assigned_team: body.assigned_team || currentUser.team, assigned_branch: body.assigned_branch || currentUser.branch, pipeline_stage: 'Assigned', received_at: new Date().toISOString() };
    STATE.leads.unshift(nl);
    audit(currentUser, 'LEAD_CREATED', 'Lead', nl.lead_code, `Created lead ${nl.lead_code}`);
    return { lead: masked(currentUser, nl) };
  }
  if (path.startsWith('/api/leads/')) {
    const id = Number(path.split('/')[3]);
    const lead = STATE.leads.find((l) => l.id === id);
    // Out-of-scope = 404-style empty, never another team's record.
    if (!lead || !leadVisible(currentUser, lead)) {
      if (method === 'GET') return { lead: null, activities: [], documents: [], agreements: [] };
      notFound();
    }
    if (method === 'GET') {
      return {
        lead: masked(currentUser, lead),
        activities: lead.activities || [],
        documents: maskedList(currentUser, STATE.documents.filter((d) => d.lead_id === id)),
        agreements: maskedList(currentUser, STATE.agreements.filter((a) => a.lead_id === id)),
      };
    }
    const salesWrite = ['sales_executive', 'sales_manager', 'sales_head', 'senior_counsellor', 'telecaller', 'reception'].includes(currentUser.role);
    if (path.endsWith('/discount-approval')) {
      if (!['sales_manager', 'sales_head'].includes(currentUser.role)) notFound();
      lead.discount_approval_status = body.decision === 'Approved' ? 'Approved' : 'Rejected';
      audit(currentUser, `DISCOUNT_${String(lead.discount_approval_status).toUpperCase()}`, 'Lead', lead.lead_code, `${lead.discount_approval_status} ${lead.discount_percent || 0}% discount for ${lead.lead_code}`);
      return { ok: true, lead: masked(currentUser, lead) };
    }
    if (path.endsWith('/reassign')) {
      if (!['sales_manager', 'sales_head'].includes(currentUser.role)) notFound();
      const target = userById(body.assigned_to);
      if (!target || (currentUser.role === 'sales_manager' && target.team !== currentUser.team)) notFound();
      lead.assigned_to = target.id;
      lead.owner_role = target.role_title;
      lead.assigned_team = target.team;
      lead.assigned_branch = target.branch;
      audit(currentUser, 'LEAD_REASSIGNED', 'Lead', lead.lead_code, `Reassigned ${lead.lead_code} to ${target.role_title}`);
      return { ok: true, lead: masked(currentUser, lead) };
    }
    if (!salesWrite) notFound();
    if (path.endsWith('/activities')) {
      lead.activities = lead.activities || [];
      lead.activities.unshift({ id: lead.activities.length + 1, actor_role: currentUser.role_title, ...body, created_at: new Date().toISOString() });
      if (body.next_action) lead.next_action = body.next_action;
      if (body.next_follow_up_date) lead.next_follow_up_date = body.next_follow_up_date;
      audit(currentUser, 'ACTIVITY_LOGGED', 'Lead', lead.lead_code, `Logged activity on ${lead.lead_code}`);
      return { ok: true, lead: masked(currentUser, lead) };
    }
    // PATCH lead / stage: Won requires a ready handover (logic/handover).
    const merged = { ...lead, ...(body.fields || {}), ...body };
    if ((body.stage === 'Won' || body.pipeline_stage === 'Won') && lead.pipeline_stage !== 'Won') {
      const handover = evaluateHandover({
        agreement_signed: merged.agreement_signed ?? merged.case_handover_status === 'Handed Over',
        payment_cleared_or_plan: merged.payment_status === 'Paid' || Number(merged.amount_received) > 0,
        kyc_complete: merged.kyc_complete ?? true,
        documents_received: merged.documents_received ?? true,
        client_brief: !!(merged.handover_notes || merged.client_brief),
      } as any);
      if (!handover.ready) {
        throw new Error(`Handover not ready; missing: ${handover.missing.join(', ')}`);
      }
      lead.handover = handover;
    }
    Object.assign(lead, body.fields || {}, body);
    if (body.stage) lead.pipeline_stage = body.stage;
    delete lead.fields;
    delete lead.stage;
    audit(currentUser, 'LEAD_UPDATED', 'Lead', lead.lead_code, `Updated ${lead.lead_code} (${lead.pipeline_stage})`);
    return { ok: true, lead: masked(currentUser, lead) };
  }
  if (path === '/api/cases' && method === 'GET') {
    return { cases: maskedList(currentUser, visibleCases.map((c) => deriveCase(c))) };
  }
  if (path.startsWith('/api/cases/')) {
    const id = Number(path.split('/')[3]);
    const c = STATE.cases.find((x) => x.id === id);
    if (!c || !caseVisible(currentUser, c)) {
      if (method === 'GET') return { case: null, cases: [] };
      notFound();
    }
    if (method === 'GET') return { case: masked(currentUser, deriveCase(c)) };
    if (path.endsWith('/stage') || body.advance_stage || body.program_stage || body.process_stage) {
      const override = currentUser.role === 'operations_manager' && !!String(body.override_reason || '').trim();
      const blockers = stageGateBlockers(currentUser, c, body);
      if (blockers.length && !override) {
        throw new Error(`Cannot advance ${c.case_code}: ${blockers.join('; ')}`);
      }
      const program = getProgram(c.program_code || '');
      const idx = program ? program.stages.findIndex((s) => s.key === c.program_stage) : -1;
      const next = program?.stages[idx + 1];
      if (next) {
        c.stage_history = [...(c.stage_history || []), { from: c.program_stage, to: next.key, at: new Date().toISOString(), by: currentUser.id, ...(override ? { overrideReason: body.override_reason, overriddenBlockers: blockers } : {}) }];
        c.program_stage = next.key;
        c.process_stage = next.processStep;
        c.progress_percent = Math.round(((idx + 1.45) / (program?.stages.length || 1)) * 100);
        c.status = idx + 1 === (program?.stages.length || 0) - 1 ? 'Visa Granted' : next.processStep === 'Application Lodged' || next.processStep === 'Biometrics & Medical' ? 'Lodged' : 'In Progress';
        c.next_action = next.autoTasks[0]?.title || c.next_action;
        let seq = Math.max(1000, ...STATE.cases.flatMap((x) => (x.tasks || []).map((t: any) => Number(t.id) || 0)));
        c.tasks = [...(c.tasks || []), ...next.autoTasks.map((t) => enrichTask({ id: ++seq, case_id: c.id, title: t.title, description: next.description, task_type: 'ACTION', required: 1, status: 'Open', priority: c.priority || 'Normal', assigned_role: t.ownerRole, due_date: addDays(t.dueInDays) }, c.id))];
      }
      deriveCase(c);
      audit(currentUser, 'CASE_STAGE_ADVANCED', 'Case', c.case_code, `Advanced ${c.case_code} to ${c.program_stage_label || c.process_stage}${override ? ' (manager override)' : ''}`);
      return { ok: true, case: masked(currentUser, c), cases: maskedList(currentUser, visibleCasesFor(currentUser)) };
    }
    if (!can(currentUser.role, 'cases', 'edit') && !can(currentUser.role, 'cases', 'assign')) notFound();
    if (body.assigned_ops_role && can(currentUser.role, 'cases', 'assign')) {
      c.assigned_ops_role = body.assigned_ops_role;
      c.assigned_officer_id = userByRoleTitle(body.assigned_ops_role)?.id ?? null;
    }
    for (const f of ['priority', 'next_action', 'authority_ref', 'payment_gate_cleared', 'qa_approved', 'agreement_signed', 'kyc_complete', 'documents_received', 'client_brief']) {
      if (f in body) c[f] = body[f];
    }
    deriveCase(c);
    audit(currentUser, 'CASE_UPDATED', 'Case', c.case_code, `Updated case ${c.case_code}`);
    return { ok: true, case: masked(currentUser, c) };
  }
  if (path.startsWith('/api/case-tasks/')) {
    const id = Number(path.split('/')[3]);
    const owner = STATE.cases.find((c) => (c.tasks || []).some((t: any) => t.id === id));
    const task = owner?.tasks.find((t: any) => t.id === id);
    if (!owner || !task || !caseVisible(currentUser, owner)) notFound();
    if (!can(currentUser.role, 'tasks', 'edit')) notFound();
    if (body.status) {
      if (body.status === 'Completed' && task.required && !String(body.evidence_note || task.evidence_note || '').trim()) {
        throw new Error(`Completing required task "${task.title}" requires an evidence note`);
      }
      if (body.status === 'Cancelled' && task.required && currentUser.role !== 'operations_manager') {
        throw new Error('Only operations_manager can cancel a required task');
      }
      task.status = body.status;
      task.completed_at = body.status === 'Completed' ? new Date().toISOString() : null;
    }
    if (body.evidence_note) task.evidence_note = body.evidence_note;
    if (body.assigned_role && can(currentUser.role, 'tasks', 'assign')) {
      task.assigned_role = body.assigned_role;
      task.assignee_id = userByRoleTitle(body.assigned_role)?.id ?? null;
    }
    if (body.due_date) { task.due_date = body.due_date; task.dueAt = `${body.due_date}T17:00:00.000Z`; }
    enrichTask(task, owner.id);
    deriveCase(owner);
    audit(currentUser, 'TASK_STATUS_CHANGE', 'CaseTask', id, `Updated task #${id} (${owner.case_code}) to ${task.status}`);
    return { ok: true, task: masked(currentUser, task) };
  }
  if (path === '/api/documents' && method === 'GET') {
    const docs = query.get('archived') === '1' ? visibleDocuments : visibleDocuments.filter((d) => !d.archived);
    return { documents: maskedList(currentUser, docs) };
  }
  if (path === '/api/documents' && method === 'POST') {
    const c = body.case_id ? STATE.cases.find((x) => x.id === Number(body.case_id)) : null;
    const lead = body.lead_id ? STATE.leads.find((x) => x.id === Number(body.lead_id)) : null;
    const allowed = c
      ? caseVisible(currentUser, c) && can(currentUser.role, 'documents', 'create')
      : lead
        ? leadVisible(currentUser, lead) && ['sales_executive', 'senior_counsellor', 'documentation_officer', 'case_officer', 'operations_manager'].includes(currentUser.role)
        : can(currentUser.role, 'documents', 'create');
    if (!allowed) notFound();
    const doc = { id: Math.max(0, ...STATE.documents.map((d) => d.id)) + 1, case_id: c?.id ?? null, lead_id: lead?.id ?? null, doc_name: body.doc_name, doc_category: body.doc_category || 'General', file_name: body.file_name, file_size: body.file_size || '640 KB', uploaded_by_role: currentUser.role_title, uploaded_by_id: currentUser.id, mandatory: body.mandatory ? 1 : 0, verified: 0, archived: 0, status: 'under_review', expiry_date: body.expiry_date || null };
    STATE.documents.unshift(doc);
    if (c) { c.checklist = [...(c.checklist || []), doc]; c.documents = c.checklist; deriveCase(c); }
    audit(currentUser, 'DOCUMENT_UPLOADED', 'Document', doc.id, `Uploaded ${doc.doc_name}`);
    return { ok: true, id: doc.id, document: masked(currentUser, doc) };
  }
  if (path.startsWith('/api/documents/')) {
    const id = Number(path.split('/')[3]);
    const doc = STATE.documents.find((d) => d.id === id);
    if (!doc || !documentVisible(currentUser, doc)) notFound();
    const action = body.action || (body.verified === true ? 'verify' : body.verified === false && body.reason ? 'reject' : null);
    if (action === 'verify' || action === 'reject') {
      if (!can(currentUser.role, 'documents', 'verify')) notFound();
      // Maker-checker: uploader can never verify/reject their own document.
      if (doc.uploaded_by_id === currentUser.id || doc.uploaded_by_role === currentUser.role_title) {
        throw new Error('Maker-checker violation: uploader cannot verify/reject their own document — a different officer must review it');
      }
      if (action === 'reject' && !String(body.reason || body.rejection_reason || '').trim()) {
        throw new Error('Reject requires a reason code (see REJECTION_REASONS)');
      }
      doc.verified = action === 'verify' ? 1 : 0;
      doc.status = action === 'verify' ? 'verified' : 'rejected';
      doc.verified_by_role = action === 'verify' ? currentUser.role_title : null;
      doc.rejection_reason = action === 'reject' ? (body.reason || body.rejection_reason) : null;
      audit(currentUser, action === 'verify' ? 'DOCUMENT_VERIFIED' : 'DOCUMENT_REJECTED', 'Document', id, `${action === 'verify' ? 'Verified' : 'Rejected'} document #${id} (${doc.doc_name})`);
    }
    if (typeof body.archived === 'boolean') {
      if (!can(currentUser.role, 'documents', 'verify') && currentUser.role !== 'operations_manager') notFound();
      doc.archived = body.archived ? 1 : 0;
      if (doc.archived) doc.status = 'archived';
      audit(currentUser, 'DOCUMENT_UPDATED', 'Document', id, `Archived=${doc.archived} document #${id}`);
    }
    const owner = doc.case_id ? STATE.cases.find((c) => c.id === doc.case_id) : null;
    if (owner) deriveCase(owner);
    return { ok: true, document: masked(currentUser, doc) };
  }
  if (path === '/api/agreements' && method === 'GET') {
    const rows = can(currentUser.role, 'agreements', 'view')
      ? STATE.agreements.filter((a) => scopeOf(currentUser.role, 'agreements') === 'all' || (a.branch || 'Dubai HQ') === currentUser.branch)
      : [];
    return { agreements: maskedList(currentUser, rows) };
  }
  if (path === '/api/agreements' && method === 'POST') {
    if (!['operations_manager', 'sales_manager', 'sales_head', 'finance'].includes(currentUser.role)) notFound();
    const agreement = { id: Math.max(0, ...STATE.agreements.map((a) => a.id)) + 1, ...body, generated_by_role: currentUser.role_title, status: body.status || 'Draft', created_at: new Date().toISOString() };
    STATE.agreements.unshift(agreement);
    audit(currentUser, 'AGREEMENT_GENERATED', 'Agreement', agreement.id, `Generated agreement for ${agreement.client_name}`);
    return { ok: true, id: agreement.id, agreement: masked(currentUser, agreement) };
  }
  if (path === '/api/appointments' && method === 'GET') {
    const rows = ['reception', 'sales_manager', 'sales_head', 'operations_manager', 'administrator'].includes(currentUser.role)
      ? STATE.appointments
      : STATE.appointments.filter((a) => a.assigned_role === currentUser.role_title);
    return { appointments: maskedList(currentUser, rows) };
  }
  if (path === '/api/appointments' && method === 'POST') {
    if (!['reception', 'telecaller', 'senior_counsellor', 'sales_executive', 'sales_manager', 'sales_head', 'operations_manager', 'case_officer'].includes(currentUser.role)) notFound();
    const appt = { id: Math.max(0, ...STATE.appointments.map((a) => a.id)) + 1, status: 'Scheduled', ...body };
    STATE.appointments.unshift(appt);
    audit(currentUser, 'APPOINTMENT_BOOKED', 'Appointment', appt.id, `Booked ${appt.appointment_type || 'appointment'} for ${appt.applicant_name}`);
    return { ok: true, id: appt.id, appointment: masked(currentUser, appt) };
  }
  if (path === '/api/marketing/campaigns' && method === 'GET') {
    // Marketing sees aggregates, never lead PII (review finding).
    const leads = currentUser.role === 'marketing'
      ? STATE.leads.map((l) => ({ lead_source: l.lead_source, intended_destination: l.intended_destination, campaign_name: l.campaign_name, pipeline_stage: l.pipeline_stage }))
      : maskedList(currentUser, visibleLeads);
    return { campaigns: STATE.campaigns, leads };
  }
  if (path === '/api/marketing/campaigns' && method === 'POST') {
    if (!['marketing', 'sales_head'].includes(currentUser.role)) notFound();
    const campaign = { id: Math.max(0, ...STATE.campaigns.map((c) => c.id)) + 1, campaign_code: `CMP-2026-${10 + STATE.campaigns.length}`, inquiries: 0, qualified_rate: 0, spend: 0, cpl: 0, status: 'ACTIVE', ...body };
    STATE.campaigns.unshift(campaign);
    audit(currentUser, 'CAMPAIGN_LAUNCHED', 'Campaign', campaign.campaign_code, `Launched campaign ${campaign.name}`);
    return { ok: true, id: campaign.id, campaign };
  }
  if (path === '/api/finance' && method === 'GET') {
    const rows = can(currentUser.role, 'finance', 'view') ? STATE.invoices : [];
    return { invoices: maskedList(currentUser, rows) };
  }
  if (path === '/api/finance/invoices' && method === 'POST') {
    if (!can(currentUser.role, 'finance', 'create')) notFound();
    const prof = Number(body.professional_fee) || 0;
    const vat = Math.round(prof * 0.05 * 100) / 100;
    const invoice = { id: Math.max(0, ...STATE.invoices.map((i) => i.id)) + 1, invoice_no: `INV-2026-${String(STATE.invoices.length + 1).padStart(3, '0')}`, ...body, professional_fee: prof, vat_amount: vat, total_amount: Math.round((prof + vat + (Number(body.disbursements) || 0)) * 100) / 100, paid_amount: 0, status: 'Pending' };
    STATE.invoices.unshift(invoice);
    audit(currentUser, 'INVOICE_GENERATED', 'Invoice', invoice.invoice_no, `Generated invoice ${invoice.invoice_no} for ${invoice.client_name}`);
    return { ok: true, id: invoice.id, invoice: masked(currentUser, invoice) };
  }
  if (path === '/api/compliance') {
    const rows = ['compliance_officer', 'operations_manager', 'sales_head', 'administrator'].includes(currentUser.role) ? STATE.compliance : [];
    return { items: maskedList(currentUser, rows) };
  }
  if (path === '/api/custody' && method === 'GET') {
    const rows = can(currentUser.role, 'custody', 'view') ? STATE.custody : [];
    return { custody: maskedList(currentUser, rows) };
  }
  if (path === '/api/custody' && method === 'POST') {
    if (!can(currentUser.role, 'custody', 'create')) notFound();
    const row = { id: Math.max(0, ...STATE.custody.map((c) => c.id)) + 1, barcode: `TGA-PASS-${10421 + STATE.custody.length}`, status: 'in_safe', custodian_role: currentUser.role_title, ...body };
    STATE.custody.unshift(row);
    audit(currentUser, 'PASSPORT_RECEIVED', 'PassportCustody', row.barcode, `Checked in passport ${row.barcode}`);
    return { ok: true, barcode: row.barcode, custody: masked(currentUser, row) };
  }
  if (path.startsWith('/api/custody/')) {
    if (currentUser.role !== 'reception') notFound(); // custodian on duty only
    const row = STATE.custody.find((c) => c.id === Number(path.split('/')[3]));
    if (!row) notFound();
    if (body.status) row.status = body.status;
    row.custodian_role = currentUser.role_title;
    audit(currentUser, 'PASSPORT_CUSTODY_CHANGE', 'PassportCustody', row.id, `Updated passport custody to ${row.status}`);
    return { ok: true, custody: masked(currentUser, row) };
  }
  if (path === '/api/escrow') {
    const rows = ['finance', 'compliance_officer', 'sales_head'].includes(currentUser.role) ? STATE.escrow : [];
    return { ledger: maskedList(currentUser, rows) };
  }
  if (path === '/api/escalations' && method === 'GET') {
    const rows = can(currentUser.role, 'escalations', 'view')
      ? STATE.escalations.filter((e) => scopeOf(currentUser.role, 'escalations') === 'all' || e.owner_role === currentUser.role_title || currentUser.role === 'operations_manager')
      : [];
    return { escalations: maskedList(currentUser, rows) };
  }
  if (path === '/api/escalations' && method === 'POST') {
    if (!can(currentUser.role, 'escalations', 'create')) notFound();
    const row = { id: Math.max(0, ...STATE.escalations.map((e) => e.id)) + 1, ticket_code: `ESC-${101 + STATE.escalations.length}`, status: 'Open', owner_role: currentUser.role_title, created_at: today, ...body };
    STATE.escalations.unshift(row);
    audit(currentUser, 'ESCALATION_LOGGED', 'Escalation', row.ticket_code, `Logged escalation ${row.ticket_code}: ${row.title}`);
    return { ok: true, ticket_code: row.ticket_code, escalation: masked(currentUser, row) };
  }
  if (path === '/api/audit-logs') {
    if (!['sales_manager', 'sales_head', 'administrator', 'operations_manager', 'compliance_officer'].includes(currentUser.role)) return { logs: [] };
    const logs = currentUser.role === 'sales_manager'
      ? STATE.audits.filter((a) => userByRoleTitle(a.actor_role)?.team === currentUser.team)
      : STATE.audits;
    return { logs: maskedList(currentUser, logs) };
  }
  if (path === '/api/hrms' && method === 'GET') {
    const all = { attendance: [{ id: 1, role_title: 'Sales Executive - Desk 1', team: 'Team Alpha', clock_in: '08:55 GST', status: 'On Duty' }], leaves: [{ id: 1, role_title: 'Sales Executive - Desk 3', leave_type: 'Annual Leave', start_date: today, end_date: today, status: 'Pending' }], holidays: [{ id: 1, title: 'UAE National Day', holiday_date: '2026-12-02' }], recruitment: [{ id: 1, role_opening: 'Senior Counsellor - Canada & UK Desk', department: 'Sales', applicants_count: 24, interviews_scheduled: 5, stage: 'Final Interviews' }], training: [{ id: 1, title: '2026 IRCC Express Entry Updates', status: 'Scheduled' }] };
    if (['hr', 'administrator', 'sales_head'].includes(currentUser.role)) return masked(currentUser, all);
    const mine = (rows: any[]) => rows.filter((r) => r.role_title === currentUser.role_title || (currentUser.role === 'sales_manager' && r.team === currentUser.team));
    return masked(currentUser, { attendance: mine(all.attendance), leaves: mine(all.leaves), holidays: all.holidays, recruitment: [], training: all.training });
  }
  if (path === '/api/hrms/leaves' && method === 'POST') {
    audit(currentUser, 'LEAVE_REQUESTED', 'HRMS', currentUser.id, `${currentUser.role_title} requested ${body.leave_type || 'leave'}`);
    return { ok: true };
  }
  if (path === '/api/settings' && method === 'GET') return { settings: { scoring_weights: { lead_response: 20, crm_discipline: 20, sales_process: 25, follow_up: 20, conversion: 15 }, discount_approval_limit: 10, first_contact_sla_minutes: 30, inactive_lead_days: 5, show_own_score_to_exec: false } };
  if (path === '/api/settings') {
    if (!['administrator', 'sales_head'].includes(currentUser.role)) notFound();
    audit(currentUser, 'SETTINGS_UPDATED', 'Settings', 'config', 'Updated global CRM settings');
    return { settings: body };
  }
  if (path === '/api/automations/status') {
    if (!['sales_manager', 'sales_head', 'administrator', 'operations_manager', 'compliance_officer'].includes(currentUser.role)) return { rules: [], runs: [] };
    return { rules: [{ id: 'sla', name: 'First-Contact SLA Breach Escalation (>30m)', schedule: 'Every 5 mins', enabled: true }, { id: 'score', name: 'Deterministic Lead Prospect Auto-Scoring', schedule: 'Hourly', enabled: true }, { id: 'expiry', name: 'Document Expiry Radar (<=30d)', schedule: 'Daily 08:15 GST', enabled: true }], runs: STATE.runs };
  }
  if (path === '/api/automations/run') {
    if (!['sales_manager', 'sales_head', 'administrator', 'operations_manager'].includes(currentUser.role)) notFound();
    const breached = visibleCases.flatMap((c) => c.tasks || []).filter((t: any) => t.sla_status === 'breached').length;
    const radar = expiryRadar(visibleDocuments.map((d) => ({ status: d.status, expiryDate: d.expiry_date })) as any);
    const summary = `Sweep complete: ${visibleLeads.length} leads in scope, ${breached} task SLA breaches, ${radar.expired.length + radar.within30.length} documents expired/expiring <=30d.`;
    STATE.runs.unshift({ id: STATE.runs.length + 1, triggered_by: currentUser.role_title, summary, created_at: new Date().toISOString() });
    audit(currentUser, 'AUTOMATION_SWEEP', 'System', 'automations', summary);
    return { ok: true, summary };
  }
  if (path === '/api/reports') {
    if (!can(currentUser.role, 'reports', 'view')) {
      return { leadQualityReport: { totalLeads: 0, qualifiedLeads: 0, disqualifiedLeads: 0, qualificationRate: 0 }, conversionFunnel: [], lostLeadReport: [], counsellorActivity: [] };
    }
    // Administrator/sales_head report on aggregates; managers on their team.
    const rows = ['administrator', 'sales_head', 'compliance_officer'].includes(currentUser.role) ? STATE.leads : visibleLeads;
    const qualified = rows.filter((l) => ['Qualified', 'Consultation Booked', 'Consultation Completed', 'Proposal Sent', 'Payment Pending', 'Won'].includes(l.pipeline_stage)).length;
    const won = rows.filter((l) => l.pipeline_stage === 'Won').length;
    return {
      leadQualityReport: { totalLeads: rows.length, qualifiedLeads: qualified, disqualifiedLeads: rows.filter((l) => l.pipeline_stage === 'Disqualified').length, qualificationRate: rows.length ? Math.round((qualified / rows.length) * 100) : 0 },
      conversionFunnel: [{ step: 'Total Leads', count: rows.length }, { step: 'Qualified', count: qualified }, { step: 'Won', count: won }],
      lostLeadReport: [],
      counsellorActivity: USERS.filter((u) => u.role === 'sales_executive' && (currentUser.role !== 'sales_manager' || u.team === currentUser.team)).map((u) => {
        const mine = rows.filter((l) => l.assigned_to === u.id);
        return { id: u.id, role_title: u.role_title, assignedLeads: mine.length, contactedLeads: mine.filter((l) => l.pipeline_stage !== 'Assigned').length, consultationsBooked: mine.filter((l) => l.pipeline_stage.includes('Consultation')).length, proposalsSent: mine.filter((l) => l.pipeline_stage === 'Proposal Sent').length, wonLeads: mine.filter((l) => l.pipeline_stage === 'Won').length, score: 82, breakdown: { leadResponse: 18, crmDiscipline: 17, salesProcess: 20, followUp: 16, conversion: 11 } };
      }),
    };
  }
  if (path === '/api/dashboard') {
    if (currentUser.role === 'sales_executive') {
      const my = visibleLeads;
      return {
        roleView: 'sales_executive',
        myNewLeads: my.map((l) => ({ ...l, slaRemainingMinutes: 18 })),
        notYetContactedCount: my.filter((l) => l.pipeline_stage === 'Assigned').length,
        followUps: { dueToday: my.filter((l) => l.next_follow_up_date === today), overdue: my.filter((l) => l.next_follow_up_date < today), upcoming: my.filter((l) => l.next_follow_up_date > today) },
        myPipelineCounts: { New: 1, Contacted: 0, Qualified: 1, Consultation: 0, Proposal: 1, 'Payment Pending': 0, 'Follow-Up Later': 0 },
        myActivitiesSummary: { contactAttempts: 4, whatsappLogged: 2, consultations: 1 },
        myResults: { totalAssigned: my.length, qualified: 2, consultationsBooked: 1, proposalsSent: 1, paidClients: 0, conversionRate: 0, revenueCollected: 0, overdueFollowUps: 0 },
      };
    }
    if (currentUser.role === 'reception') return { roleView: 'reception', kpis: { todaysAppointments: 2, newLeadsAdded: 5, pendingFollowUps: 3, callbacksPending: 1 }, appointments: STATE.appointments, recentLeads: maskedList(currentUser, visibleLeads) };
    if (currentUser.role === 'telecaller') return { roleView: 'telecaller', kpis: { callsMadeToday: 14, connectedCalls: 9, qualifiedLeads: 3, followUpReminders: 2, conversionPct: 60 }, callQueue: maskedList(currentUser, visibleLeads) };
    if (currentUser.role === 'senior_counsellor') return { roleView: 'senior_counsellor', kpis: { todaysConsultations: 2, hotLeads: 4, conversionRate: 20, pendingAssessments: 2, casesNeedingAttention: 1 }, hotLeadsList: maskedList(currentUser, visibleLeads) };
    if (currentUser.role === 'documentation_officer') return { roleView: 'documentation_officer', kpis: { pendingDocuments: visibleDocuments.filter((d) => !d.verified && !d.archived).length, verifiedDocuments: visibleDocuments.filter((d) => d.verified).length, expiringDocuments: expiryRadar(visibleDocuments.map((d) => ({ status: d.status, expiryDate: d.expiry_date })) as any).within30.length, casesReadyForSubmission: visibleCases.filter((c) => c.missingMandatoryCount === 0).length }, documents: maskedList(currentUser, visibleDocuments) };
    if (currentUser.role === 'case_officer') return { roleView: 'case_officer', kpis: { casesInProgress: visibleCases.filter((c) => c.status === 'In Progress').length, submittedCases: visibleCases.filter((c) => c.status === 'Lodged').length, awaitingClientAction: visibleCases.filter((c) => c.missingMandatoryCount > 0).length, visaDecisionUpdates: visibleCases.filter((c) => c.status === 'Visa Granted').length }, cases: maskedList(currentUser, visibleCases) };
    if (currentUser.role === 'compliance_officer') return { roleView: 'compliance_officer', kpis: { complianceAlerts: 1, casesFlagged: 1, contractsExpiring: 0, auditCompletionRate: 96 }, items: STATE.compliance };
    if (currentUser.role === 'finance') return { roleView: 'finance', kpis: { paymentsReceived: 21700, pendingInstalments: 5700, overduePayments: 0, monthlyRevenue: 27400 }, invoices: maskedList(currentUser, can(currentUser.role, 'finance', 'view') ? STATE.invoices : []) };
    if (currentUser.role === 'hr') return { roleView: 'hr', kpis: { totalEmployees: 16, presentToday: 12, pendingLeaves: 1, openRoles: 1, scheduledTraining: 1 }, recruitment: [{ id: 1, role_opening: 'Senior Counsellor - Canada & UK Desk', department: 'Sales', applicants_count: 24, interviews_scheduled: 5, stage: 'Final Interviews' }] };
    if (currentUser.role === 'marketing') return { roleView: 'marketing', kpis: { activeCampaigns: 2, totalInquiries: 452, blendedCpl: 69.5, monthlySpend: 31450, leadsInCrm: 5 }, campaigns: STATE.campaigns };
    if (currentUser.role === 'operations_manager') return { roleView: 'operations_manager', kpis: { activeCases: visibleCases.filter((c) => c.status === 'In Progress').length, lodgedCases: visibleCases.filter((c) => c.status === 'Lodged').length, grantedCases: visibleCases.filter((c) => c.status === 'Visa Granted').length, pendingTasks: visibleCases.flatMap((c) => c.tasks || []).filter((t: any) => t.status !== 'Completed').length, unverifiedDocs: visibleDocuments.filter((d) => !d.verified && !d.archived).length, pendingHandovers: visibleCases.filter((c) => !c.handover_ready).length }, cases: maskedList(currentUser, visibleCases), urgentTasks: visibleCases.flatMap((c) => c.tasks || []).filter((t: any) => t.status !== 'Completed').slice(0, 10) };
    return {
      roleView: currentUser.role,
      kpis: { totalLeads: (currentUser.role === 'sales_manager' ? visibleLeads : STATE.leads).length, leadsToday: visibleLeads.length, unassignedLeads: visibleLeads.filter((l) => !l.assigned_to).length, notContacted: visibleLeads.filter((l) => l.pipeline_stage === 'Assigned').length, overdueFollowUps: visibleLeads.filter((l) => l.next_follow_up_date < today).length, discountApprovalsPending: visibleLeads.filter((l) => l.discount_approval_status === 'Pending').length, wonCount: visibleLeads.filter((l) => l.pipeline_stage === 'Won').length, winRate: visibleLeads.length ? Math.round((visibleLeads.filter((l) => l.pipeline_stage === 'Won').length / visibleLeads.length) * 100) : 0, revenueCollected: can(currentUser.role, 'finance', 'view') ? STATE.invoices.reduce((a, i) => a + (i.paid_amount || 0), 0) : 0, pendingReceivables: can(currentUser.role, 'finance', 'view') ? STATE.invoices.reduce((a, i) => a + Math.max(0, (i.total_amount || 0) - (i.paid_amount || 0)), 0) : 0, activeCases: visibleCases.filter((c) => c.status === 'In Progress').length, lodgedCases: visibleCases.filter((c) => c.status === 'Lodged').length, grantedCases: visibleCases.filter((c) => c.status === 'Visa Granted').length, staffOnDuty: 12, pendingLeaves: 1 },
      stageDistribution: [{ stage: 'Assigned', count: 1 }, { stage: 'Qualified', count: 1 }, { stage: 'Proposal Sent', count: 1 }, { stage: 'Payment Pending', count: 1 }, { stage: 'Won', count: 1 }],
      counsellorPerformance: [{ id: 1, role_title: 'Sales Executive - Desk 1', team: 'Team Alpha', branch: 'Dubai HQ', totalLeads: 3, wonCount: 0, overdueFollowUps: 0, revenue: 0, score: 82 }, { id: 2, role_title: 'Sales Executive - Desk 2', team: 'Team Alpha', branch: 'Dubai HQ', totalLeads: 2, wonCount: 1, overdueFollowUps: 0, revenue: 21700, score: 91 }],
      cases: maskedList(currentUser, visibleCases),
      recentLeads: maskedList(currentUser, visibleLeads),
    };
  }
  return { ok: true };
}
