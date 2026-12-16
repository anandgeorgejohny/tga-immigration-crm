import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';

const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'tga-crm.sqlite');
export const db = new DatabaseSync(dbPath);

export function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(`tga-salt:${password}`).digest('hex');
}

export const PIPELINE_STAGES = [
  'New Lead',
  'Assigned',
  'Contact Attempted',
  'Contacted',
  'Qualified',
  'Consultation Booked',
  'Consultation Completed',
  'Proposal Sent',
  'Payment Pending',
  'Won',
  'Lost',
  'Follow-Up Later',
  'Disqualified',
] as const;

export const LOST_REASONS = [
  'No response',
  'Price too high',
  'Chose competitor',
  'Not ready',
  'Family decision pending',
  'Documents unavailable',
  'Destination changed',
  'Visa category changed',
  'Payment issue',
  'Not suitable',
  'Incorrect contact information',
  'Duplicate',
  'Other',
] as const;

export function initDatabase() {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      role_title TEXT NOT NULL,
      team TEXT NOT NULL,
      branch TEXT NOT NULL,
      avatar_code TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_code TEXT UNIQUE NOT NULL,
      applicant_name TEXT NOT NULL,
      email TEXT,
      phone TEXT NOT NULL,
      original_enquiry TEXT,
      lead_source TEXT NOT NULL,
      campaign_name TEXT,
      assigned_to INTEGER REFERENCES users(id),
      assigned_team TEXT,
      assigned_branch TEXT DEFAULT 'Dubai HQ',
      received_at TEXT NOT NULL,
      assigned_at TEXT,
      assigned_by INTEGER REFERENCES users(id),
      reassignment_reason TEXT,
      intended_destination TEXT,
      visa_category TEXT,
      current_emirate TEXT,
      nationality TEXT,
      education_level TEXT,
      occupation TEXT,
      work_experience TEXT,
      english_test_status TEXT,
      marital_status TEXT,
      dependants INTEGER DEFAULT 0,
      approx_budget TEXT,
      intended_timeline TEXT,
      preferred_language TEXT DEFAULT 'English',
      initial_requirement TEXT,
      lead_status TEXT NOT NULL DEFAULT 'Active',
      lead_quality TEXT DEFAULT 'Warm',
      disqualification_reason TEXT,
      lost_reason TEXT,
      lost_explanation TEXT,
      next_follow_up_date TEXT,
      next_action TEXT,
      delay_reason TEXT,
      pipeline_stage TEXT NOT NULL DEFAULT 'New Lead',
      consultation_date TEXT,
      consultation_time TEXT,
      consultation_type TEXT,
      consultation_confirmed TEXT,
      consultation_outcome TEXT,
      main_concern TEXT,
      recommended_next_step TEXT,
      service_offered TEXT,
      proposal_date TEXT,
      quoted_amount REAL DEFAULT 0,
      discount_percent REAL DEFAULT 0,
      discount_approval_status TEXT DEFAULT 'None',
      discount_approved_by INTEGER REFERENCES users(id),
      proposal_status TEXT,
      payment_amount REAL DEFAULT 0,
      payment_status TEXT DEFAULT 'Unpaid',
      payment_request_date TEXT,
      expected_payment_date TEXT,
      amount_received REAL DEFAULT 0,
      case_handover_status TEXT DEFAULT 'Not Started',
      handover_notes TEXT,
      first_contact_at TEXT,
      last_activity_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES leads(id),
      user_id INTEGER NOT NULL REFERENCES users(id),
      activity_type TEXT NOT NULL,
      contact_method TEXT NOT NULL,
      outcome TEXT NOT NULL,
      notes TEXT,
      next_action TEXT,
      next_follow_up_date TEXT,
      previous_stage TEXT,
      new_stage TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_code TEXT UNIQUE NOT NULL,
      lead_id INTEGER REFERENCES leads(id),
      client_name TEXT NOT NULL,
      destination TEXT NOT NULL,
      visa_category TEXT NOT NULL,
      assigned_ops_role TEXT NOT NULL DEFAULT 'Operations Manager',
      sales_owner_role TEXT NOT NULL,
      process_stage TEXT NOT NULL DEFAULT 'Getting Started',
      progress_percent INTEGER NOT NULL DEFAULT 15,
      retainer_value REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'In Progress',
      handover_notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS case_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_id INTEGER NOT NULL REFERENCES cases(id),
      title TEXT NOT NULL,
      description TEXT,
      task_type TEXT NOT NULL DEFAULT 'ACTION',
      required INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Open',
      priority TEXT NOT NULL DEFAULT 'Medium',
      assigned_role TEXT NOT NULL DEFAULT 'Operations Manager',
      due_date TEXT,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_id INTEGER REFERENCES cases(id),
      lead_id INTEGER REFERENCES leads(id),
      doc_name TEXT NOT NULL,
      doc_category TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_size TEXT NOT NULL,
      uploaded_by_role TEXT NOT NULL,
      uploaded_at TEXT NOT NULL,
      mandatory INTEGER NOT NULL DEFAULT 1,
      verified INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0,
      expiry_date TEXT
    );

    CREATE TABLE IF NOT EXISTS agreements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_id INTEGER REFERENCES cases(id),
      lead_id INTEGER REFERENCES leads(id),
      template_name TEXT NOT NULL,
      country TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'English',
      client_name TEXT NOT NULL,
      service_opted TEXT NOT NULL,
      retainer_amount REAL NOT NULL DEFAULT 0,
      generated_by_role TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Draft',
      content_html TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hrms_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      role_title TEXT NOT NULL,
      team TEXT NOT NULL,
      work_date TEXT NOT NULL,
      clock_in TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'On Duty'
    );

    CREATE TABLE IF NOT EXISTS hrms_leaves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      role_title TEXT NOT NULL,
      leave_type TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending'
    );

    CREATE TABLE IF NOT EXISTS hrms_holidays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      holiday_date TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT 'UAE'
    );

    CREATE TABLE IF NOT EXISTS crm_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS manager_remarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_user_id INTEGER NOT NULL REFERENCES users(id),
      author_user_id INTEGER NOT NULL REFERENCES users(id),
      remark TEXT NOT NULL,
      score_adjustment INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id),
      actor_role TEXT NOT NULL,
      action_type TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      summary TEXT NOT NULL,
      details TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER REFERENCES leads(id),
      applicant_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      appointment_type TEXT NOT NULL,
      assigned_role TEXT NOT NULL,
      appt_date TEXT NOT NULL,
      appt_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Scheduled',
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS marketing_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      channel TEXT NOT NULL,
      destination TEXT NOT NULL,
      inquiries INTEGER NOT NULL DEFAULT 0,
      qualified_rate REAL NOT NULL DEFAULT 0,
      spend REAL NOT NULL DEFAULT 0,
      budget REAL NOT NULL DEFAULT 0,
      cpl REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      start_date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_no TEXT UNIQUE NOT NULL,
      client_name TEXT NOT NULL,
      service_name TEXT NOT NULL,
      professional_fee REAL NOT NULL DEFAULT 0,
      vat_amount REAL NOT NULL DEFAULT 0,
      disbursements REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending'
    );

    CREATE TABLE IF NOT EXISTS compliance_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      reference_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Compliant',
      expiry_date TEXT,
      severity TEXT NOT NULL DEFAULT 'Normal',
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS hr_recruitment (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role_opening TEXT NOT NULL,
      department TEXT NOT NULL,
      applicants_count INTEGER NOT NULL DEFAULT 0,
      interviews_scheduled INTEGER NOT NULL DEFAULT 0,
      stage TEXT NOT NULL DEFAULT 'Screening'
    );

    CREATE TABLE IF NOT EXISTS hr_training (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      target_role TEXT NOT NULL,
      session_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Scheduled'
    );

    CREATE TABLE IF NOT EXISTS passport_custody (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barcode TEXT UNIQUE NOT NULL,
      client_name TEXT NOT NULL,
      passport_number TEXT NOT NULL,
      safe_location TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_safe',
      custodian_role TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS escrow_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref_no TEXT UNIQUE NOT NULL,
      client_name TEXT NOT NULL,
      account_type TEXT NOT NULL,
      amount REAL NOT NULL,
      direction TEXT NOT NULL,
      bank_ref TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS escalations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_code TEXT UNIQUE NOT NULL,
      entity_ref TEXT NOT NULL,
      title TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'High',
      owner_role TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      notes TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS automation_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      triggered_by TEXT NOT NULL,
      sla_escalated INTEGER NOT NULL DEFAULT 0,
      followups_woken INTEGER NOT NULL DEFAULT 0,
      expiries_flagged INTEGER NOT NULL DEFAULT 0,
      leads_rescored INTEGER NOT NULL DEFAULT 0,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const userCount = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  if (userCount === 0) {
    seedDatabase();
  }
  ensureTwelveRolesAndModuleData();
}

function seedDatabase() {
  const defaultPass = hashPassword('Tga@2026');
  const insertUser = db.prepare(`
    INSERT INTO users (username, password_hash, role, role_title, team, branch, avatar_code)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const usersSeed = [
    ['sales.exec1', defaultPass, 'sales_executive', 'Sales Executive - Desk 1', 'Team Alpha', 'Dubai HQ', 'SE1'],
    ['sales.exec2', defaultPass, 'sales_executive', 'Sales Executive - Desk 2', 'Team Alpha', 'Dubai HQ', 'SE2'],
    ['sales.exec3', defaultPass, 'sales_executive', 'Sales Executive - Desk 3', 'Team Beta', 'Abu Dhabi Desk', 'SE3'],
    ['sales.manager', defaultPass, 'sales_manager', 'Sales Manager - Team Alpha', 'Team Alpha', 'Dubai HQ', 'SM'],
    ['sales.head', defaultPass, 'sales_head', 'Sales Head', 'Executive', 'Dubai HQ', 'SH'],
    ['ops.manager', defaultPass, 'operations_manager', 'Operations Manager', 'Operations', 'Dubai HQ', 'OM'],
    ['admin', defaultPass, 'administrator', 'System Administrator', 'Executive', 'Dubai HQ', 'AD'],
  ];

  for (const u of usersSeed) {
    insertUser.run(...u);
  }

  // Default Settings
  const defaultSettings = {
    scoring_weights: {
      lead_response: 20,
      crm_discipline: 20,
      sales_process: 25,
      follow_up: 20,
      conversion: 15,
    },
    discount_approval_limit: 10,
    first_contact_sla_minutes: 30,
    inactive_lead_days: 5,
    show_own_score_to_exec: false,
    qualification_rules: {
      'Canada PR': ['intended_destination', 'visa_category', 'education_level', 'occupation', 'intended_timeline', 'approx_budget', 'initial_requirement'],
      'Australia Student Visa': ['intended_destination', 'visa_category', 'education_level', 'english_test_status', 'intended_timeline', 'approx_budget', 'initial_requirement'],
      'UK Skilled Worker': ['intended_destination', 'visa_category', 'occupation', 'work_experience', 'intended_timeline', 'approx_budget', 'initial_requirement'],
      'UAE Golden Visa': ['intended_destination', 'visa_category', 'current_emirate', 'occupation', 'intended_timeline', 'approx_budget', 'initial_requirement'],
      'Default': ['intended_destination', 'visa_category', 'education_level', 'intended_timeline', 'approx_budget', 'initial_requirement'],
    },
    assignment_rule: 'Round Robin - Dubai & Abu Dhabi Desks',
  };

  const insertSetting = db.prepare('INSERT INTO crm_settings (key, value_json) VALUES (?, ?)');
  insertSetting.run('config', JSON.stringify(defaultSettings));

  const now = new Date();
  const iso = (offsetHours = 0) => new Date(now.getTime() + offsetHours * 3600 * 1000).toISOString();
  const dateOnly = (offsetDays = 0) => new Date(now.getTime() + offsetDays * 86400 * 1000).toISOString().slice(0, 10);

  const insertLead = db.prepare(`
    INSERT INTO leads (
      lead_code, applicant_name, email, phone, original_enquiry, lead_source, campaign_name,
      assigned_to, assigned_team, assigned_branch, received_at, assigned_at, assigned_by,
      intended_destination, visa_category, current_emirate, nationality, education_level,
      occupation, work_experience, english_test_status, marital_status, dependants,
      approx_budget, intended_timeline, preferred_language, initial_requirement,
      lead_status, lead_quality, lost_reason, lost_explanation, disqualification_reason,
      next_follow_up_date, next_action, delay_reason, pipeline_stage,
      consultation_date, consultation_time, consultation_type, consultation_confirmed,
      consultation_outcome, main_concern, recommended_next_step,
      service_offered, proposal_date, quoted_amount, discount_percent, discount_approval_status, proposal_status,
      payment_amount, payment_status, payment_request_date, expected_payment_date, amount_received,
      case_handover_status, handover_notes, first_contact_at, last_activity_at, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?
    )
  `);

  const leadsData = [
    [
      'TGA-L-1001', 'Aarav Mehta', 'aarav.mehta@example.ae', '+971 50 412 8891',
      'Looking for Canada Express Entry PR for family of 3.', 'Meta Ads', 'UAE_Canada_PR_Q4',
      1, 'Team Alpha', 'Dubai HQ', iso(-2), iso(-1.9), 4,
      'Canada', 'Canada PR', 'Dubai', 'Indian', 'Masters Degree',
      'Software Architect', '8 Years', 'IELTS 8.0', 'Married', 2,
      'AED 18,000', '3-6 Months', 'English', 'Family PR via Express Entry',
      'Active', 'Hot', null, null, null,
      dateOnly(0), 'Send CRS score breakdown & consultation link', null, 'Qualified',
      null, null, null, null, null, null, null,
      null, null, 0, 0, 'None', null,
      0, 'Unpaid', null, null, 0,
      'Not Started', null, iso(-1.5), iso(-1), iso(-2), iso(-1)
    ],
    [
      'TGA-L-1002', 'Fatima Al Suwaidi', 'fatima.s@example.ae', '+971 52 998 1204',
      'Interested in UK Skilled Worker or Global Talent route.', 'Google Ads', 'UK_Skilled_Dubai',
      1, 'Team Alpha', 'Dubai HQ', iso(-26), iso(-25), 4,
      'United Kingdom', 'UK Skilled Worker', 'Abu Dhabi', 'Emirati', 'Bachelors Degree',
      'Financial Analyst', '5 Years', 'IELTS 7.5', 'Single', 0,
      'AED 14,500', '1-3 Months', 'English', 'UK Work & Residency pathway',
      'Active', 'Hot', null, null, null,
      dateOnly(1), 'Follow up on signed retainer & payment', null, 'Proposal Sent',
      dateOnly(-1), '14:30', 'Video', 'Confirmed', 'Eligible for Tier 2 Sponsorship Advisory', 'Timeline for CoS', 'Issue Retainer Proposal',
      'UK Skilled Worker Full Advisory', dateOnly(0), 14500, 15, 'Pending', 'Sent',
      0, 'Unpaid', null, null, 0,
      'Not Started', null, iso(-24), iso(-3), iso(-26), iso(-3)
    ],
    [
      'TGA-L-1003', 'Rohan Kulkarni', 'rohan.k@example.ae', '+971 55 771 3340',
      'Want Australia Student Visa for Masters in Melbourne.', 'WhatsApp', 'AUS_Study_2026',
      1, 'Team Alpha', 'Dubai HQ', iso(-0.5), iso(-0.4), 4,
      'Australia', 'Australia Student Visa', 'Dubai', 'Indian', 'Bachelors Degree',
      'Junior Engineer', '2 Years', 'PTE 72', 'Single', 0,
      'AED 9,500', '6 Months', 'English', 'Masters Intake Feb 2027',
      'Active', 'Warm', null, null, null,
      dateOnly(0), 'First contact call within 30 min SLA', null, 'Assigned',
      null, null, null, null, null, null, null,
      null, null, 0, 0, 'None', null,
      0, 'Unpaid', null, null, 0,
      'Not Started', null, null, iso(-0.4), iso(-0.5), iso(-0.4)
    ],
    [
      'TGA-L-1004', 'Elena Petrova', 'elena.p@example.ae', '+971 58 221 9087',
      'Germany Opportunity Card enquiry from Sharjah.', 'Website', 'Germany_Chancenkarte',
      2, 'Team Alpha', 'Dubai HQ', iso(-48), iso(-47), 4,
      'Germany', 'Germany Opportunity Card', 'Sharjah', 'Russian', 'Masters Degree',
      'Data Scientist', '6 Years', 'IELTS 7.0', 'Married', 1,
      'AED 12,000', 'Immediate', 'English', 'Germany Chancenkarte & Job Seeker',
      'Active', 'Hot', null, null, null,
      dateOnly(-1), 'Collect balance retainer payment', null, 'Payment Pending',
      dateOnly(-2), '11:00', 'Office', 'Confirmed', 'Strong profile (8 points)', 'Blocked account requirement', 'Send payment link',
      'Germany Opportunity Card Package', dateOnly(-2), 12000, 5, 'Approved', 'Accepted',
      11400, 'Partial', dateOnly(-2), dateOnly(0), 5700,
      'Not Started', null, iso(-46), iso(-12), iso(-48), iso(-12)
    ],
    [
      'TGA-L-1005', 'Tariq Mahmood', 'tariq.m@example.ae', '+971 56 304 5512',
      'UAE Golden Visa 10-year residency via salary route.', 'Referral', 'VIP_Referral_UAE',
      2, 'Team Alpha', 'Dubai HQ', iso(-72), iso(-71), 4,
      'UAE', 'UAE Golden Visa', 'Dubai', 'Pakistani', 'Masters Degree',
      'VP Engineering', '12 Years', 'Not Required', 'Married', 3,
      'AED 16,000', 'Immediate', 'English', '10-Year UAE Golden Visa',
      'Closed', 'Hot', null, null, null,
      dateOnly(3), 'Handover completed to Operations', null, 'Won',
      dateOnly(-4), '16:00', 'Office', 'Confirmed', 'All salary & degree attestations ready', 'Dependant visa timing', 'Proceed to retainer & handover',
      'UAE Golden Visa Executive', dateOnly(-3), 16000, 0, 'None', 'Accepted',
      16000, 'Paid', dateOnly(-3), dateOnly(-2), 16000,
      'Handed Over', 'All passport copies and salary certificates verified. Priority filing.', iso(-70), iso(-5), iso(-72), iso(-5)
    ],
    [
      'TGA-L-1006', 'Nadia Al Mansoori', 'nadia.m@example.ae', '+971 50 882 1190',
      'Europe Job Search / Portugal D7 enquiry.', 'Meta Ads', 'EU_Residency_UAE',
      3, 'Team Beta', 'Abu Dhabi Desk', iso(-30), iso(-29), 5,
      'Europe', 'Europe Job Search', 'Abu Dhabi', 'Jordanian', 'Bachelors Degree',
      'Marketing Manager', '7 Years', 'IELTS 6.5', 'Single', 0,
      'AED 11,000', '3-6 Months', 'Arabic', 'European residency & work permit',
      'Active', 'Warm', null, null, null,
      dateOnly(0), 'Conduct scheduled video consultation', null, 'Consultation Booked',
      dateOnly(0), '15:00', 'Video', 'Confirmed', null, null, null,
      null, null, 0, 0, 'None', null,
      0, 'Unpaid', null, null, 0,
      'Not Started', null, iso(-28), iso(-6), iso(-30), iso(-6)
    ],
    [
      'TGA-L-1007', 'Vikram Nair', 'vikram.n@example.ae', '+971 54 619 2241',
      'Canada PR enquiry - budget constraint.', 'Google Ads', 'UAE_Canada_PR_Q4',
      2, 'Team Alpha', 'Dubai HQ', iso(-96), iso(-95), 4,
      'Canada', 'Canada PR', 'Dubai', 'Indian', 'Bachelors Degree',
      'Accountant', '4 Years', 'Not Taken', 'Single', 0,
      'AED 4,000', '12+ Months', 'English', 'Canada PR',
      'Closed', 'Cold', 'Price too high', 'Applicant budget below minimum service fee', null,
      null, 'Closed as Lost', null, 'Lost',
      dateOnly(-5), '10:30', 'Phone', 'Confirmed', 'Needs IELTS first', 'Service fee', 'Follow up later',
      'Canada Express Entry Standard', dateOnly(-4), 15000, 0, 'None', 'Rejected',
      0, 'Unpaid', null, null, 0,
      'Not Started', null, iso(-94), iso(-20), iso(-96), iso(-20)
    ],
    [
      'TGA-L-1008', 'Sara Al Hashimi', 'sara.h@example.ae', '+971 50 119 4500',
      'Australia Skilled Migration 189/190 enquiry.', 'WhatsApp', 'AUS_Skill_UAE',
      1, 'Team Alpha', 'Dubai HQ', iso(-14), iso(-13), 4,
      'Australia', 'Australia Student Visa', 'Dubai', 'Lebanese', 'Masters Degree',
      'Civil Engineer', '6 Years', 'IELTS 7.5', 'Married', 1,
      'AED 15,500', '3-6 Months', 'English', 'Australia Migration',
      'Active', 'Warm', null, null, null,
      dateOnly(2), 'Complete qualification call', null, 'Contacted',
      null, null, null, null, null, null, null,
      null, null, 0, 0, 'None', null,
      0, 'Unpaid', null, null, 0,
      'Not Started', null, iso(-12), iso(-12), iso(-14), iso(-12)
    ],
  ];

  for (const l of leadsData) {
    insertLead.run(...l);
  }

  // Activities
  const insertActivity = db.prepare(`
    INSERT INTO activities (lead_id, user_id, activity_type, contact_method, outcome, notes, next_action, next_follow_up_date, previous_stage, new_stage, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertActivity.run(1, 1, 'Contact Attempt', 'Phone', 'Contacted successfully', 'Spoke with applicant about Express Entry CRS score (482).', 'Send CRS breakdown', dateOnly(0), 'Assigned', 'Qualified', iso(-1.5));
  insertActivity.run(2, 1, 'Consultation', 'Video', 'Contacted successfully', 'Completed consultation; applicant requested 15% corporate discount.', 'Await Manager Discount Approval', dateOnly(1), 'Consultation Completed', 'Proposal Sent', iso(-3));
  insertActivity.run(4, 2, 'Proposal', 'WhatsApp', 'Contacted successfully', 'Sent payment link for remaining 50% retainer.', 'Verify bank transfer', dateOnly(-1), 'Proposal Sent', 'Payment Pending', iso(-12));
  insertActivity.run(5, 2, 'Handover', 'In-person', 'Contacted successfully', 'Full retainer AED 16,000 received. Handed over to Operations Manager.', 'Ops Processing', dateOnly(3), 'Payment Pending', 'Won', iso(-5));
  insertActivity.run(8, 1, 'Contact Attempt', 'WhatsApp', 'WhatsApp message sent', 'Shared initial eligibility checklist.', 'Schedule qualification call', dateOnly(2), 'Assigned', 'Contacted', iso(-12));

  // Cases
  const insertCase = db.prepare(`
    INSERT INTO cases (case_code, lead_id, client_name, destination, visa_category, assigned_ops_role, sales_owner_role, process_stage, progress_percent, retainer_value, status, handover_notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertCase.run('TGA-CS-2001', 5, 'Tariq Mahmood', 'UAE', 'UAE Golden Visa', 'Operations Manager', 'Sales Executive - Desk 2', 'Personal Documents', 45, 16000, 'In Progress', 'All passport copies and salary certificates verified. Priority filing.', iso(-5));
  insertCase.run('TGA-CS-2002', null, 'Maya Al Marri', 'Canada', 'Canada PR', 'Operations Manager', 'Sales Executive - Desk 1', 'Academic & Skill Assessment', 68, 18500, 'In Progress', 'WES ECA submitted; awaiting positive report.', iso(-120));
  insertCase.run('TGA-CS-2003', null, 'Omar Al Nuaimi', 'Australia', 'Australia Student Visa', 'Operations Manager', 'Sales Executive - Desk 3', 'Application Lodged', 88, 12000, 'Lodged', 'CoE received from University of Melbourne. Visa lodged.', iso(-240));
  insertCase.run('TGA-CS-2004', null, 'Zainab Al Qasimi', 'United Kingdom', 'UK Skilled Worker', 'Operations Manager', 'Sales Executive - Desk 1', 'Visa Granted', 100, 14500, 'Granted', 'BRP and vignette approved.', iso(-360));

  // Case Tasks (TMS)
  const insertTask = db.prepare(`
    INSERT INTO case_tasks (case_id, title, description, task_type, required, status, priority, assigned_role, due_date, completed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertTask.run(1, 'Verify UAE Emirates ID & Passport', 'Check 6-month validity and clear scan.', 'DOCUMENT', 1, 'Completed', 'High', 'Operations Manager', dateOnly(-2), iso(-4));
  insertTask.run(1, 'Salary Certificate & 6-Month Bank Statement', 'Ensure AED 30,000+ monthly salary proof is attested.', 'DOCUMENT', 1, 'In Progress', 'High', 'Operations Manager', dateOnly(2), null);
  insertTask.run(1, 'ICP / GDRFA Golden Visa Portal Submission', 'Submit nomination and medical scheduling.', 'ACTION', 1, 'Open', 'High', 'Operations Manager', dateOnly(5), null);
  insertTask.run(2, 'WES Educational Credential Assessment', 'Track university transcript dispatch.', 'DOCUMENT', 1, 'Waiting Approval', 'Medium', 'Operations Manager', dateOnly(4), null);
  insertTask.run(2, 'IELTS / CELPIP Score Verification', 'Verify TRF number.', 'DOCUMENT', 1, 'Completed', 'Medium', 'Operations Manager', dateOnly(-10), iso(-90));

  // Documents
  const insertDoc = db.prepare(`
    INSERT INTO documents (case_id, lead_id, doc_name, doc_category, file_name, file_size, uploaded_by_role, uploaded_at, mandatory, verified, archived, expiry_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertDoc.run(1, 5, 'Passport Copy (Front & Back)', 'Identity', 'Tariq_Passport_2026.pdf', '1.4 MB', 'Sales Executive - Desk 2', iso(-5), 1, 1, 0, '2030-05-12');
  insertDoc.run(1, 5, 'UAE Salary Certificate', 'Employment', 'Salary_Cert_Attested.pdf', '820 KB', 'Operations Manager', iso(-3), 1, 0, 0, null);
  insertDoc.run(2, null, 'Masters Degree Certificate', 'Academic', 'Maya_MSc_Degree.pdf', '2.1 MB', 'Operations Manager', iso(-100), 1, 1, 0, null);
  insertDoc.run(2, null, 'IELTS TRF Report', 'Language', 'IELTS_TRF_8.0.pdf', '540 KB', 'Operations Manager', iso(-95), 1, 1, 0, '2027-08-01');

  // Agreements
  const insertAgreement = db.prepare(`
    INSERT INTO agreements (case_id, lead_id, template_name, country, language, client_name, service_opted, retainer_amount, generated_by_role, status, content_html, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAgreement.run(
    1,
    5,
    'UAE Golden Visa Retainer Agreement',
    'UAE',
    'English',
    'Tariq Mahmood',
    'UAE Golden Visa Executive',
    16000,
    'Operations Manager',
    'Signed',
    '<h3>THE GLOBAL AXIS (TGA) — CONTRACT OF ENGAGEMENT</h3><p>Client: <strong>Tariq Mahmood</strong> | Service: <strong>UAE Golden Visa Executive</strong> | Retainer: <strong>AED 16,000</strong></p><p>Scope: End-to-end eligibility, ICP/GDRFA filing, and dependant sponsorship advisory.</p>',
    iso(-5)
  );

  // HRMS
  const today = dateOnly(0);
  const insertAtt = db.prepare('INSERT INTO hrms_attendance (user_id, role_title, team, work_date, clock_in, status) VALUES (?, ?, ?, ?, ?, ?)');
  insertAtt.run(1, 'Sales Executive - Desk 1', 'Team Alpha', today, '08:55 GST', 'On Duty');
  insertAtt.run(2, 'Sales Executive - Desk 2', 'Team Alpha', today, '09:02 GST', 'On Duty');
  insertAtt.run(4, 'Sales Manager - Team Alpha', 'Team Alpha', today, '08:45 GST', 'On Duty');
  insertAtt.run(6, 'Operations Manager', 'Operations', today, '08:50 GST', 'On Duty');

  const insertLeave = db.prepare('INSERT INTO hrms_leaves (user_id, role_title, leave_type, start_date, end_date, reason, status) VALUES (?, ?, ?, ?, ?, ?, ?)');
  insertLeave.run(3, 'Sales Executive - Desk 3', 'Annual Leave', dateOnly(5), dateOnly(8), 'Scheduled family travel', 'Pending');

  const insertHol = db.prepare('INSERT INTO hrms_holidays (title, holiday_date, country) VALUES (?, ?, ?)');
  insertHol.run('UAE National Day', '2026-12-02', 'UAE');
  insertHol.run('New Year Day', '2027-01-01', 'UAE');

  // Manager Remarks (Restricted from Sales Executives)
  const insertRemark = db.prepare('INSERT INTO manager_remarks (target_user_id, author_user_id, remark, score_adjustment, created_at) VALUES (?, ?, ?, ?, ?)');
  insertRemark.run(1, 4, 'Strong first-contact response rate on Meta Ads leads; keep follow-ups updated on time.', 2, iso(-12));
  insertRemark.run(2, 4, 'Clean handover on UAE Golden Visa case; ensure lost reasons always include detail.', 0, iso(-24));

  // Audit Logs
  const insertAudit = db.prepare('INSERT INTO audit_logs (actor_user_id, actor_role, action_type, entity_type, entity_id, summary, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  insertAudit.run(4, 'Sales Manager - Team Alpha', 'LEAD_ASSIGNED', 'Lead', 'TGA-L-1001', 'Assigned TGA-L-1001 to Sales Executive - Desk 1', 'Auto-assigned via Round Robin rule', iso(-1.9));
  insertAudit.run(2, 'Sales Executive - Desk 2', 'STAGE_CHANGE', 'Lead', 'TGA-L-1005', 'Moved TGA-L-1005 from Payment Pending to Won', 'Retainer AED 16,000 paid; handed over to Operations', iso(-5));
  insertAudit.run(4, 'Sales Manager - Team Alpha', 'DISCOUNT_APPROVED', 'Lead', 'TGA-L-1004', 'Approved 5% discount on Germany Opportunity Card Package', 'Within manager approval threshold', iso(-12));
}

function ensureTwelveRolesAndModuleData() {
  const defaultPass = hashPassword('Tga@2026');
  const upsertUser = db.prepare(`
    INSERT OR IGNORE INTO users (username, password_hash, role, role_title, team, branch, avatar_code)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const twelveRoles: [string, string, string, string, string, string, string][] = [
    ['reception', defaultPass, 'reception', 'Front Desk / Reception', 'Front Office', 'Dubai HQ', 'RC'],
    ['telecaller', defaultPass, 'telecaller', 'Telecaller / Lead Gen Executive', 'Team Alpha', 'Dubai HQ', 'TC'],
    ['counsellor', defaultPass, 'senior_counsellor', 'Senior Counsellor / Immigration Consultant', 'Team Alpha', 'Dubai HQ', 'SC'],
    ['doc.officer', defaultPass, 'documentation_officer', 'Documentation Officer', 'Operations', 'Dubai HQ', 'DO'],
    ['case.officer', defaultPass, 'case_officer', 'Case Processing Officer', 'Operations', 'Dubai HQ', 'CO'],
    ['compliance', defaultPass, 'compliance_officer', 'Compliance Officer', 'Compliance & Legal', 'Dubai HQ', 'CL'],
    ['finance', defaultPass, 'finance', 'Finance / Accounts', 'Finance', 'Dubai HQ', 'FN'],
    ['hr', defaultPass, 'hr', 'HR Manager', 'Human Resources', 'Dubai HQ', 'HR'],
    ['marketing', defaultPass, 'marketing', 'Marketing Team Lead', 'Marketing & Growth', 'Dubai HQ', 'MK'],
  ];
  for (const r of twelveRoles) {
    upsertUser.run(...r);
  }

  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400 * 1000).toISOString().slice(0, 10);

  const apptCnt = (db.prepare('SELECT COUNT(*) as c FROM appointments').get() as { c: number }).c;
  if (apptCnt === 0) {
    const insAppt = db.prepare('INSERT INTO appointments (lead_id, applicant_name, phone, appointment_type, assigned_role, appt_date, appt_time, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insAppt.run(1, 'Aarav Mehta', '+971 50 412 8891', 'Walk-in Consultation', 'Senior Counsellor / Immigration Consultant', today, '11:30', 'Scheduled', 'Express Entry CRS Review');
    insAppt.run(6, 'Nadia Al Mansoori', '+971 50 882 1190', 'Video Consultation', 'Sales Executive - Desk 3', today, '15:00', 'Confirmed', 'Portugal D7 / Europe Job Search');
    insAppt.run(3, 'Rohan Kulkarni', '+971 55 771 3340', 'Callback Requested', 'Telecaller / Lead Gen Executive', today, '16:30', 'Pending Callback', 'Australia Student Visa Intake');
    insAppt.run(2, 'Fatima Al Suwaidi', '+971 52 998 1204', 'Office Follow-up', 'Senior Counsellor / Immigration Consultant', tomorrow, '12:00', 'Scheduled', 'UK Skilled Worker Retainer');
  }

  const campCnt = (db.prepare('SELECT COUNT(*) as c FROM marketing_campaigns').get() as { c: number }).c;
  if (campCnt === 0) {
    const insCamp = db.prepare('INSERT INTO marketing_campaigns (campaign_code, name, channel, destination, inquiries, qualified_rate, spend, budget, cpl, status, start_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insCamp.run('CMP-2026-EXPO', 'Dubai Global Immigration & Study Abroad Expo 2026', 'Immigration Seminars / Expo', 'Global', 310, 59.7, 22000, 25000, 70.97, 'ACTIVE', '2026-10-14');
    insCamp.run('CMP-2026-CAEE', 'Canada Express Entry 2026 CRS Boost Campaign', 'Meta Ads (FB/IG)', 'Canada', 142, 47.9, 9450, 15000, 66.55, 'ACTIVE', '2026-10-20');
    insCamp.run('CMP-2026-DEOP', 'Germany Chancenkarte (Opportunity Card) Direct Intake', 'Google Search (SEM)', 'Germany', 98, 44.9, 8100, 12000, 82.65, 'ACTIVE', '2026-11-01');
    insCamp.run('CMP-2026-UKWK', 'UK Skilled Worker & Expansion Worker Visa Drive', 'TikTok Video Ads', 'United Kingdom', 85, 42.4, 4900, 8000, 57.65, 'ACTIVE', '2026-11-05');
    insCamp.run('CMP-2026-UAEGV', 'UAE 10-Year Golden Visa & High Net Worth Fast-Track', 'Google Search (SEM)', 'UAE', 62, 66.1, 14500, 20000, 234.0, 'ACTIVE', '2026-09-19');
    insCamp.run('CMP-2026-AUSK', 'Australia Skilled Independent Visa (189/190) Drive', 'LinkedIn Sponsored', 'Australia', 76, 67.1, 11200, 15000, 147.37, 'ACTIVE', '2026-10-02');
  }

  const invCnt = (db.prepare('SELECT COUNT(*) as c FROM invoices').get() as { c: number }).c;
  if (invCnt === 0) {
    const insInv = db.prepare('INSERT INTO invoices (invoice_no, client_name, service_name, professional_fee, vat_amount, disbursements, total_amount, paid_amount, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insInv.run('INV-2026-001', 'Tariq Mahmood', 'UAE Golden Visa Executive', 15238.1, 761.9, 0, 16000, 16000, today, 'Paid');
    insInv.run('INV-2026-002', 'Elena Petrova', 'Germany Opportunity Card Package', 10857.14, 542.86, 0, 11400, 5700, today, 'Partial');
    insInv.run('INV-2026-003', 'Maya Al Marri', 'Canada PR Express Entry', 16000, 800, 1700, 18500, 18500, '2026-11-10', 'Paid');
    insInv.run('INV-2026-004', 'Omar Al Nuaimi', 'Australia Student Visa', 11428.57, 571.43, 0, 12000, 6000, '2026-12-01', 'Overdue');
  }

  const compCnt = (db.prepare('SELECT COUNT(*) as c FROM compliance_items').get() as { c: number }).c;
  if (compCnt === 0) {
    const insComp = db.prepare('INSERT INTO compliance_items (category, title, reference_code, status, expiry_date, severity, notes) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insComp.run('Consultant License', 'ICCRC / CICC Principal Consultant License', 'CICC-R708912', 'Compliant', '2027-06-30', 'Normal', 'Active & verified');
    insComp.run('Consultant License', 'MARA Australia Migration Registration', 'MARN-1920441', 'Expiring Soon', '2027-01-15', 'Warning', 'Renewal dossier prepared');
    insComp.run('AML Screening', 'High-Value Investor Source-of-Funds Check (TGA-CS-2001)', 'AML-2026-089', 'Cleared', null, 'Normal', 'UAE Central Bank & Sanctions clear');
    insComp.run('Fraud Alert', 'Unverified Employment Reference Flagged', 'FRD-2026-014', 'Flagged', null, 'Critical', 'Hold submission until HR verification letter received');
    insComp.run('Policy Library', 'UAE PDPL Client Data Privacy & Consent Policy v2.4', 'POL-PDPL-024', 'Active', '2027-12-31', 'Normal', 'Mandatory client sign-off');
  }

  const recCnt = (db.prepare('SELECT COUNT(*) as c FROM hr_recruitment').get() as { c: number }).c;
  if (recCnt === 0) {
    const insRec = db.prepare('INSERT INTO hr_recruitment (role_opening, department, applicants_count, interviews_scheduled, stage) VALUES (?, ?, ?, ?, ?)');
    insRec.run('Senior Counsellor - Canada & UK Desk', 'Sales & Advisory', 24, 5, 'Final Interviews');
    insRec.run('Case Processing Officer - Europe', 'Operations', 18, 3, 'Technical Screening');
    insRec.run('Telecaller - Arabic & English', 'Lead Generation', 31, 7, 'Shortlisting');
  }

  const trCnt = (db.prepare('SELECT COUNT(*) as c FROM hr_training').get() as { c: number }).c;
  if (trCnt === 0) {
    const insTr = db.prepare('INSERT INTO hr_training (title, target_role, session_date, status) VALUES (?, ?, ?, ?)');
    insTr.run('2026 IRCC Express Entry & PNP Policy Updates', 'Senior Counsellor / Case Officer', tomorrow, 'Scheduled');
    insTr.run('UAE PDPL & Anti-Fraud Document Verification', 'Documentation & Compliance Officers', today, 'Completed');
  }

  const passCnt = (db.prepare('SELECT COUNT(*) as c FROM passport_custody').get() as { c: number }).c;
  if (passCnt === 0) {
    const insPass = db.prepare('INSERT INTO passport_custody (barcode, client_name, passport_number, safe_location, status, custodian_role, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insPass.run('TGA-PASS-10421', 'Tariq Mahmood', 'PK-8841209', 'Safe-01 / Shelf-A / Slot-14', 'in_safe', 'Front Desk / Reception', today);
    insPass.run('TGA-PASS-10422', 'Omar Al Nuaimi', 'AE-4490123', 'Safe-01 / Shelf-B / Slot-03', 'checked_out_embassy', 'Case Processing Officer', today);
    insPass.run('TGA-PASS-10423', 'Maya Al Marri', 'AE-7712094', 'Safe-01 / Shelf-A / Slot-08', 'in_safe', 'Operations Manager', today);
  }

  const escCnt = (db.prepare('SELECT COUNT(*) as c FROM escrow_ledger').get() as { c: number }).c;
  if (escCnt === 0) {
    const insEsc = db.prepare('INSERT INTO escrow_ledger (ref_no, client_name, account_type, amount, direction, bank_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insEsc.run('ESC-2026-001', 'Tariq Mahmood', 'Client Trust Escrow (0% VAT)', 16000, 'Credit', 'ENBD-9821-8841', today);
    insEsc.run('ESC-2026-002', 'Maya Al Marri', 'Government Disbursements (0% VAT)', 1700, 'Credit', 'ENBD-9821-8859', today);
    insEsc.run('ESC-2026-003', 'Maya Al Marri', 'Operating Account (5% VAT Fee)', 16800, 'Transfer', 'ENBD-OP-4410', today);
  }

  const escaCnt = (db.prepare('SELECT COUNT(*) as c FROM escalations').get() as { c: number }).c;
  if (escaCnt === 0) {
    const insEsca = db.prepare('INSERT INTO escalations (ticket_code, entity_ref, title, severity, owner_role, status, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    insEsca.run('ESC-101', 'TGA-L-1002', 'Discount >10% Approval Pending >24h', 'High', 'Sales Manager - Team Alpha', 'Open', 'Corporate client requested 15% discount on UK Skilled Worker package.', today);
    insEsca.run('ESC-102', 'FRD-2026-014', 'Employment Reference Verification Hold', 'Critical', 'Compliance Officer', 'In Review', 'Awaiting direct HR verification letter before embassy lodgement.', today);
  }

  // Safely add expectation, priority, lead_score, anti_misselling_attested to leads
  const cols = db.prepare('PRAGMA table_info(leads)').all() as { name: string }[];
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has('expectation')) db.exec("ALTER TABLE leads ADD COLUMN expectation TEXT DEFAULT 'Ready to Start'");
  if (!colNames.has('priority')) db.exec("ALTER TABLE leads ADD COLUMN priority TEXT DEFAULT 'P2'");
  if (!colNames.has('lead_score')) db.exec('ALTER TABLE leads ADD COLUMN lead_score INTEGER DEFAULT 72');
  if (!colNames.has('anti_misselling_attested')) db.exec('ALTER TABLE leads ADD COLUMN anti_misselling_attested INTEGER DEFAULT 1');
}
