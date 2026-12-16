import { User } from './api';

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
    { id: 1, doc_name: 'Passport Copy', doc_category: 'Identity', file_name: 'Tariq_Passport_2026.pdf', file_size: '1.4 MB', uploaded_by_role: 'Sales Executive - Desk 2', mandatory: 1, verified: 1, archived: 0, expiry_date: '2030-05-12' },
    { id: 2, doc_name: 'UAE Salary Certificate', doc_category: 'Employment', file_name: 'Salary_Cert.pdf', file_size: '820 KB', uploaded_by_role: 'Operations Manager', mandatory: 1, verified: 0, archived: 0, expiry_date: null },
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

export async function handleStaticFallback(url: string, options: RequestInit = {}): Promise<any> {
  const path = url.split('?')[0];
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
  if (path === '/api/users') return { users: USERS };
  if (path === '/api/alerts') return { alerts: [{ id: 'a1', severity: 'warning', title: 'Discount approval needed: TGA-L-1002', detail: '15% requested on UK Skilled Worker', leadId: 2 }] };
  if (path === '/api/search') return { leads: STATE.leads.slice(0, 4), cases: STATE.cases.slice(0, 2) };
  if (path === '/api/leads' && method === 'GET') {
    const visible = currentUser.role === 'sales_executive' ? STATE.leads.filter((l) => l.assigned_to === currentUser.id) : STATE.leads;
    return { leads: visible, stages: ['New Lead', 'Assigned', 'Contact Attempted', 'Contacted', 'Qualified', 'Consultation Booked', 'Consultation Completed', 'Proposal Sent', 'Payment Pending', 'Won', 'Lost', 'Follow-Up Later', 'Disqualified'], lostReasons: ['No response', 'Price too high', 'Chose competitor', 'Other'] };
  }
  if (path === '/api/leads' && method === 'POST') {
    const nl = { id: STATE.leads.length + 1, lead_code: `TGA-L-${1001 + STATE.leads.length}`, ...body, assigned_to: currentUser.id, owner_role: currentUser.role_title, pipeline_stage: 'Assigned', received_at: new Date().toISOString() };
    STATE.leads.unshift(nl);
    return { lead: nl };
  }
  if (path.startsWith('/api/leads/') && method === 'GET') {
    const id = Number(path.split('/')[3]);
    const lead = STATE.leads.find((l) => l.id === id) || STATE.leads[0];
    return { lead, activities: [], documents: [], agreements: [] };
  }
  if (path.startsWith('/api/leads/')) return { ok: true, lead: STATE.leads[0] };
  if (path === '/api/cases') return { cases: STATE.cases };
  if (path === '/api/documents') return { documents: STATE.documents };
  if (path === '/api/agreements') return { agreements: STATE.agreements };
  if (path === '/api/appointments') return { appointments: STATE.appointments };
  if (path === '/api/marketing/campaigns') return { campaigns: STATE.campaigns, leads: STATE.leads };
  if (path === '/api/finance') return { invoices: STATE.invoices };
  if (path === '/api/compliance') return { items: STATE.compliance };
  if (path === '/api/custody') return { custody: STATE.custody };
  if (path === '/api/escrow') return { ledger: STATE.escrow };
  if (path === '/api/escalations') return { escalations: STATE.escalations };
  if (path === '/api/audit-logs') return { logs: STATE.audits };
  if (path === '/api/hrms') return { attendance: [{ id: 1, role_title: 'Sales Executive - Desk 1', team: 'Team Alpha', clock_in: '08:55 GST', status: 'On Duty' }], leaves: [{ id: 1, role_title: 'Sales Executive - Desk 3', leave_type: 'Annual Leave', start_date: today, end_date: today, status: 'Pending' }], holidays: [{ id: 1, title: 'UAE National Day', holiday_date: '2026-12-02' }], recruitment: [{ id: 1, role_opening: 'Senior Counsellor - Canada & UK Desk', department: 'Sales', applicants_count: 24, interviews_scheduled: 5, stage: 'Final Interviews' }], training: [{ id: 1, title: '2026 IRCC Express Entry Updates', status: 'Scheduled' }] };
  if (path === '/api/settings') return { settings: { scoring_weights: { lead_response: 20, crm_discipline: 20, sales_process: 25, follow_up: 20, conversion: 15 }, discount_approval_limit: 10, first_contact_sla_minutes: 30, inactive_lead_days: 5, show_own_score_to_exec: false } };
  if (path === '/api/automations/status') return { rules: [{ id: 'sla', name: 'First-Contact SLA Breach Escalation (>30m)', schedule: 'Every 5 mins', enabled: true }, { id: 'score', name: 'Deterministic Lead Prospect Auto-Scoring', schedule: 'Hourly', enabled: true }], runs: STATE.runs };
  if (path === '/api/automations/run') {
    const summary = `Sweep complete: ${STATE.leads.length} leads re-scored, 1 SLA breach detected, 0 follow-ups woken.`;
    STATE.runs.unshift({ id: STATE.runs.length + 1, triggered_by: currentUser.role_title, summary, created_at: new Date().toISOString() });
    return { ok: true, summary };
  }
  if (path === '/api/reports') {
    return {
      leadQualityReport: { totalLeads: STATE.leads.length, qualifiedLeads: 3, disqualifiedLeads: 0, qualificationRate: 60 },
      conversionFunnel: [{ step: 'Total Leads', count: STATE.leads.length }, { step: 'Qualified', count: 3 }, { step: 'Won', count: 1 }],
      lostLeadReport: [],
      counsellorActivity: [{ id: 1, role_title: 'Sales Executive - Desk 1', assignedLeads: 3, contactedLeads: 2, consultationsBooked: 1, proposalsSent: 1, wonLeads: 0, score: 82, breakdown: { leadResponse: 18, crmDiscipline: 17, salesProcess: 20, followUp: 16, conversion: 11 } }],
    };
  }
  if (path === '/api/dashboard') {
    if (currentUser.role === 'sales_executive') {
      const my = STATE.leads.filter((l) => l.assigned_to === currentUser.id);
      return {
        roleView: 'sales_executive',
        myNewLeads: my.map((l) => ({ ...l, slaRemainingMinutes: 18 })),
        notYetContactedCount: 1,
        followUps: { dueToday: my, overdue: [], upcoming: [] },
        myPipelineCounts: { New: 1, Contacted: 0, Qualified: 1, Consultation: 0, Proposal: 1, 'Payment Pending': 0, 'Follow-Up Later': 0 },
        myActivitiesSummary: { contactAttempts: 4, whatsappLogged: 2, consultations: 1 },
        myResults: { totalAssigned: my.length, qualified: 2, consultationsBooked: 1, proposalsSent: 1, paidClients: 0, conversionRate: 0, revenueCollected: 0, overdueFollowUps: 0 },
      };
    }
    if (currentUser.role === 'reception') return { roleView: 'reception', kpis: { todaysAppointments: 2, newLeadsAdded: 5, pendingFollowUps: 3, callbacksPending: 1 }, appointments: STATE.appointments, recentLeads: STATE.leads };
    if (currentUser.role === 'telecaller') return { roleView: 'telecaller', kpis: { callsMadeToday: 14, connectedCalls: 9, qualifiedLeads: 3, followUpReminders: 2, conversionPct: 60 }, callQueue: STATE.leads };
    if (currentUser.role === 'senior_counsellor') return { roleView: 'senior_counsellor', kpis: { todaysConsultations: 2, hotLeads: 4, conversionRate: 20, pendingAssessments: 2, casesNeedingAttention: 1 }, hotLeadsList: STATE.leads };
    if (currentUser.role === 'documentation_officer') return { roleView: 'documentation_officer', kpis: { pendingDocuments: 1, verifiedDocuments: 1, expiringDocuments: 0, casesReadyForSubmission: 2 }, documents: STATE.documents };
    if (currentUser.role === 'case_officer') return { roleView: 'case_officer', kpis: { casesInProgress: 2, submittedCases: 1, awaitingClientAction: 1, visaDecisionUpdates: 0 }, cases: STATE.cases };
    if (currentUser.role === 'compliance_officer') return { roleView: 'compliance_officer', kpis: { complianceAlerts: 1, casesFlagged: 1, contractsExpiring: 0, auditCompletionRate: 96 }, items: STATE.compliance };
    if (currentUser.role === 'finance') return { roleView: 'finance', kpis: { paymentsReceived: 21700, pendingInstalments: 5700, overduePayments: 0, monthlyRevenue: 27400 }, invoices: STATE.invoices };
    if (currentUser.role === 'hr') return { roleView: 'hr', kpis: { totalEmployees: 16, presentToday: 12, pendingLeaves: 1, openRoles: 1, scheduledTraining: 1 }, recruitment: [{ id: 1, role_opening: 'Senior Counsellor - Canada & UK Desk', department: 'Sales', applicants_count: 24, interviews_scheduled: 5, stage: 'Final Interviews' }] };
    if (currentUser.role === 'marketing') return { roleView: 'marketing', kpis: { activeCampaigns: 2, totalInquiries: 452, blendedCpl: 69.5, monthlySpend: 31450, leadsInCrm: 5 }, campaigns: STATE.campaigns };
    if (currentUser.role === 'operations_manager') return { roleView: 'operations_manager', kpis: { activeCases: 2, lodgedCases: 1, grantedCases: 0, pendingTasks: 2, unverifiedDocs: 1, pendingHandovers: 0 }, cases: STATE.cases, urgentTasks: STATE.cases[0].tasks };
    return {
      roleView: currentUser.role,
      kpis: { totalLeads: STATE.leads.length, leadsToday: 3, unassignedLeads: 0, notContacted: 1, overdueFollowUps: 0, discountApprovalsPending: 1, wonCount: 1, winRate: 20, revenueCollected: 21700, pendingReceivables: 5700, activeCases: 2, lodgedCases: 1, grantedCases: 0, staffOnDuty: 12, pendingLeaves: 1 },
      stageDistribution: [{ stage: 'Assigned', count: 1 }, { stage: 'Qualified', count: 1 }, { stage: 'Proposal Sent', count: 1 }, { stage: 'Payment Pending', count: 1 }, { stage: 'Won', count: 1 }],
      counsellorPerformance: [{ id: 1, role_title: 'Sales Executive - Desk 1', team: 'Team Alpha', branch: 'Dubai HQ', totalLeads: 3, wonCount: 0, overdueFollowUps: 0, revenue: 0, score: 82 }, { id: 2, role_title: 'Sales Executive - Desk 2', team: 'Team Alpha', branch: 'Dubai HQ', totalLeads: 2, wonCount: 1, overdueFollowUps: 0, revenue: 21700, score: 91 }],
      cases: STATE.cases,
      recentLeads: STATE.leads,
    };
  }
  return { ok: true };
}
