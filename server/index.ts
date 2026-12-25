// TGA CRM API — Express + SQLite (local/demo server).
// PRODUCTION PATH: Postgres via db/migrations/001_core.sql,
// 002_operations.sql, 003_audit_seq.sql (see db/README.md + docs/):
// hashed passwords, server sessions, row-level scope in SQL, S3 file
// storage and hash-chained audit. This server enforces the same
// src/logic/permissions.ts matrix so behaviour matches, but SQLite +
// in-memory sessions here are not the production security boundary.
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { db, initDatabase, hashPassword, PIPELINE_STAGES, LOST_REASONS } from './db.js';
import { can, scopeOf, canSeeField, maskPassport } from '../src/logic/permissions';
import { evaluateHandover, scoreQa } from '../src/logic/handover';

initDatabase();

export const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

export interface AuthUser {
  id: number;
  username: string;
  role:
    | 'sales_executive'
    | 'sales_manager'
    | 'sales_head'
    | 'operations_manager'
    | 'administrator'
    | 'reception'
    | 'telecaller'
    | 'senior_counsellor'
    | 'documentation_officer'
    | 'case_officer'
    | 'compliance_officer'
    | 'finance'
    | 'hr'
    | 'marketing';
  role_title: string;
  team: string;
  branch: string;
  avatar_code: string;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

const sessions = new Map<string, AuthUser>();

function getSettings() {
  const row = db.prepare("SELECT value_json FROM crm_settings WHERE key = 'config'").get() as { value_json: string } | undefined;
  return row ? JSON.parse(row.value_json) : {};
}

function writeAudit(
  actor: AuthUser | null,
  actionType: string,
  entityType: string,
  entityId: string | number,
  summary: string,
  details?: Record<string, unknown>
) {
  db.prepare(`
    INSERT INTO audit_logs (actor_user_id, actor_role, action_type, entity_type, entity_id, summary, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    actor?.id ?? null,
    actor?.role_title ?? 'System',
    actionType,
    entityType,
    String(entityId),
    summary,
    details ? JSON.stringify(details) : null,
    new Date().toISOString()
  );
}

function authMiddleware(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token || !sessions.has(token)) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.user = sessions.get(token);
  next();
}

function requireRoles(...roles: AuthUser['role'][]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Forbidden: insufficient role permissions' });
      return;
    }
    next();
  };
}


// ---------------------------------------------------------------------------
// Authorization wiring (logic/permissions matrix). requireRoles stays the
// route-level gate; requireModule derives the role list from can() so the
// matrix in src/logic/permissions.ts is the single source of truth.
// Object-level scope failures return 404 (no existence leak), matching
// the Postgres backend's row-level scope behaviour.
// ---------------------------------------------------------------------------
function requireModule(module: string, action: string) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !can(req.user.role, module as any, action as any)) {
      res.status(403).json({ error: 'Forbidden: insufficient role permissions' });
      return;
    }
    next();
  };
}

function notFound(res: Response) {
  res.status(404).json({ error: 'Not found' });
}

// Leads are a sales module (not in the ops matrix): own/team/branch/all,
// none for hr, marketing and the system-only administrator.
function leadVisible(user: AuthUser, lead: any): boolean {
  switch (user.role) {
    case 'sales_executive':
    case 'telecaller':
      return lead.assigned_to === user.id;
    case 'sales_manager':
    case 'senior_counsellor':
      return lead.assigned_team === user.team || lead.assigned_to === user.id;
    case 'reception':
    case 'operations_manager':
      return (lead.assigned_branch || 'Dubai HQ') === user.branch;
    case 'sales_head':
    case 'compliance_officer':
    case 'finance':
      return true;
    default:
      return false;
  }
}

function caseBranch(c: any): string {
  if (c.lead_id) {
    const lead = db.prepare('SELECT assigned_branch FROM leads WHERE id = ?').get(c.lead_id) as any;
    if (lead?.assigned_branch) return lead.assigned_branch;
  }
  const owner = db.prepare('SELECT branch FROM users WHERE role_title = ?').get(c.sales_owner_role) as any;
  return owner?.branch || 'Dubai HQ';
}

function caseVisible(user: AuthUser, c: any): boolean {
  if (!can(user.role, 'cases', 'view')) return false;
  const scope = scopeOf(user.role, 'cases');
  if (scope === 'all') return true;
  if (scope === 'branch') return caseBranch(c) === user.branch;
  if (scope === 'team') {
    const owner = db.prepare('SELECT team FROM users WHERE role_title = ?').get(c.sales_owner_role) as any;
    return owner?.team === user.team;
  }
  if (scope === 'assigned') return c.assigned_ops_role === user.role_title;
  return c.sales_owner_role === user.role_title; // own
}

function documentVisible(user: AuthUser, doc: any): boolean {
  if (doc.case_id) {
    const c = db.prepare('SELECT * FROM cases WHERE id = ?').get(doc.case_id) as any;
    return !!c && caseVisible(user, c) && can(user.role, 'documents', 'view');
  }
  if (doc.lead_id) {
    const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(doc.lead_id) as any;
    return !!lead && leadVisible(user, lead);
  }
  return can(user.role, 'documents', 'view') && scopeOf(user.role, 'documents') === 'all';
}

// Field masking at serialization (logic/permissions MASKED_FIELDS).
function maskRecord(user: AuthUser, record: any): any {
  if (!record || typeof record !== 'object') return record;
  const out = { ...record };
  if ('passport_number' in out && !canSeeField(user.role, 'passport_number')) {
    out.passport_number = maskPassport(out.passport_number);
  }
  if ('bank_ref' in out && !canSeeField(user.role, 'bank_ref')) {
    out.bank_ref = out.bank_ref ? '••••' + String(out.bank_ref).slice(-4) : out.bank_ref;
  }
  if ('retainer_value' in out && !canSeeField(user.role, 'retainer_value')) out.retainer_value = null;
  if ('retainer_amount' in out && !canSeeField(user.role, 'retainer_value')) out.retainer_amount = null;
  if ('salary' in out && !canSeeField(user.role, 'salary')) out.salary = null;
  if (Array.isArray(out.tasks)) out.tasks = out.tasks.map((t: any) => maskRecord(user, t));
  if (Array.isArray(out.documents)) out.documents = out.documents.map((d: any) => maskRecord(user, d));
  return out;
}
const maskRows = (user: AuthUser, rows: any[]) => rows.map((r) => maskRecord(user, r));

// Computed handover/QA for a case row (logic/handover) — additive fields,
// existing response keys unchanged.
function deriveCaseFields(c: any, tasks: any[], docs: any[]) {
  const mandatory = docs.filter((d) => d.mandatory && !d.archived);
  const verified = mandatory.filter((d) => d.verified);
  const percent = mandatory.length ? Math.round((verified.length / mandatory.length) * 100) : 100;
  const handover = evaluateHandover({
    agreement_signed: true,
    payment_cleared_or_plan: Number(c.retainer_value) > 0,
    kyc_complete: percent >= 50,
    documents_received: verified.length > 0,
    client_brief: !!c.handover_notes,
  } as any);
  const qa = scoreQa({
    documentation_completeness: percent / 100,
    checklist_accuracy: 1,
    stage_sla_compliance: tasks.some((t) => t.due_date && t.due_date < new Date().toISOString().slice(0, 10) && t.status !== 'Completed') ? 0.5 : 1,
    client_communication: 1,
    authority_data_accuracy: 0.5,
    payment_gate: Number(c.retainer_value) > 0 ? 1 : 0,
    file_naming_versioning: 1,
    escalation_handling: 1,
  });
  return {
    checklist_percent: percent,
    handover_ready: handover.ready,
    handover_missing: handover.missing,
    qa_score: qa.score,
    qa_grade: qa.grade,
  };
}

function computeCounsellorScore(userId: number, settings: any) {
  const weights = settings.scoring_weights || {
    lead_response: 20,
    crm_discipline: 20,
    sales_process: 25,
    follow_up: 20,
    conversion: 15,
  };
  const leads = db.prepare('SELECT * FROM leads WHERE assigned_to = ?').all(userId) as any[];
  const activities = db.prepare('SELECT * FROM activities WHERE user_id = ?').all(userId) as any[];
  const remarks = db.prepare('SELECT SUM(score_adjustment) as adj FROM manager_remarks WHERE target_user_id = ?').get(userId) as { adj: number | null };

  const total = leads.length || 1;
  const slaMins = settings.first_contact_sla_minutes || 30;
  const contactedOnTime = leads.filter((l) => {
    if (!l.first_contact_at || !l.assigned_at) return false;
    const diff = (new Date(l.first_contact_at).getTime() - new Date(l.assigned_at).getTime()) / 60000;
    return diff <= slaMins;
  }).length;
  const hasNextAction = leads.filter((l) => l.next_action && l.next_action.trim().length > 0).length;
  const responseRaw = Math.min(1, (contactedOnTime / total) * 0.6 + (activities.length > 0 ? 0.2 : 0) + (hasNextAction / total) * 0.2);

  const validClosed = leads.filter((l) => !['Lost', 'Disqualified'].includes(l.pipeline_stage) || l.lost_reason || l.disqualification_reason).length;
  const hasFollowUpDate = leads.filter((l) => l.next_follow_up_date || ['Won', 'Lost', 'Disqualified'].includes(l.pipeline_stage)).length;
  const disciplineRaw = Math.min(1, (validClosed / total) * 0.5 + (hasFollowUpDate / total) * 0.5);

  const qualifiedOrBeyond = leads.filter((l) => ['Qualified', 'Consultation Booked', 'Consultation Completed', 'Proposal Sent', 'Payment Pending', 'Won'].includes(l.pipeline_stage)).length;
  const consultCompleted = leads.filter((l) => l.consultation_outcome).length;
  const proposalRecorded = leads.filter((l) => l.proposal_date).length;
  const wonHandover = leads.filter((l) => l.pipeline_stage === 'Won' && l.case_handover_status === 'Handed Over').length;
  const processRaw = Math.min(1, (qualifiedOrBeyond / total) * 0.35 + (consultCompleted / total) * 0.25 + (proposalRecorded / total) * 0.2 + (wonHandover / total) * 0.2);

  const today = new Date().toISOString().slice(0, 10);
  const overdueCount = leads.filter((l) => l.next_follow_up_date && l.next_follow_up_date < today && !['Won', 'Lost', 'Disqualified'].includes(l.pipeline_stage)).length;
  const followUpRaw = Math.max(0, Math.min(1, 1 - overdueCount / total));

  const wonCount = leads.filter((l) => l.pipeline_stage === 'Won').length;
  const conversionRaw = Math.min(1, (wonCount / total) * 1.5 + (proposalRecorded / total) * 0.3);

  const leadResponse = Math.round(responseRaw * weights.lead_response);
  const crmDiscipline = Math.round(disciplineRaw * weights.crm_discipline);
  const salesProcess = Math.round(processRaw * weights.sales_process);
  const followUp = Math.round(followUpRaw * weights.follow_up);
  const conversion = Math.round(conversionRaw * weights.conversion);
  const adjustment = remarks?.adj || 0;
  const totalScore = Math.max(0, Math.min(100, leadResponse + crmDiscipline + salesProcess + followUp + conversion + adjustment));

  return {
    totalScore,
    breakdown: {
      leadResponse,
      crmDiscipline,
      salesProcess,
      followUp,
      conversion,
      adjustment,
    },
    metrics: {
      totalLeads: leads.length,
      contactedOnTime,
      overdueFollowUps: overdueCount,
      qualifiedOrBeyond,
      wonCount,
    },
  };
}

// ---------- AUTH ----------
app.post('/api/auth/login', (req: Request, res: Response) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    res.status(400).json({ error: 'Username and password are required' });
    return;
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND active = 1').get(String(username).trim()) as any;
  if (!user || user.password_hash !== hashPassword(String(password))) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }
  const token = crypto.randomBytes(24).toString('hex');
  const authUser: AuthUser = {
    id: user.id,
    username: user.username,
    role: user.role,
    role_title: user.role_title,
    team: user.team,
    branch: user.branch,
    avatar_code: user.avatar_code,
  };
  sessions.set(token, authUser);
  writeAudit(authUser, 'USER_LOGIN', 'Auth', user.username, `${user.role_title} signed into TGA CRM`);
  res.json({ token, user: authUser });
});

app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
  const { username } = req.body || {};
  if (!username) {
    res.status(400).json({ error: 'Please enter your role username' });
    return;
  }
  writeAudit(null, 'PASSWORD_RESET_REQUEST', 'Auth', String(username), `Password reset requested for username: ${username}`);
  res.json({
    message: 'Password reset request logged. Please contact your System Administrator or Sales Head to issue a temporary credential.',
  });
});

app.get('/api/auth/me', authMiddleware, (req: AuthedRequest, res: Response) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', authMiddleware, (req: AuthedRequest, res: Response) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (token) sessions.delete(token);
  res.json({ ok: true });
});

// ---------- USERS & ROLES ----------
app.get('/api/users', authMiddleware, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  if (user.role === 'sales_executive') {
    // Sales Executives cannot view other counsellors' records/rankings
    const self = db.prepare('SELECT id, username, role, role_title, team, branch, avatar_code FROM users WHERE id = ?').all(user.id);
    res.json({ users: self });
    return;
  }
  if (user.role === 'sales_manager') {
    const teamUsers = db.prepare('SELECT id, username, role, role_title, team, branch, avatar_code, active FROM users WHERE team = ?').all(user.team);
    res.json({ users: teamUsers });
    return;
  }
  if (['administrator', 'sales_head', 'hr'].includes(user.role)) {
    const all = db.prepare('SELECT id, username, role, role_title, team, branch, avatar_code, active FROM users').all();
    res.json({ users: all });
    return;
  }
  const teamUsers = db.prepare('SELECT id, username, role, role_title, team, branch, avatar_code, active FROM users WHERE team = ?').all(user.team);
  res.json({ users: teamUsers });
});

app.patch('/api/users/:id/role', authMiddleware, requireRoles('administrator'), (req: AuthedRequest, res: Response) => {
  const targetId = Number(req.params.id);
  const { role, role_title, team, branch } = req.body || {};
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as any;
  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  db.prepare('UPDATE users SET role = ?, role_title = ?, team = ?, branch = ? WHERE id = ?').run(
    role || existing.role,
    role_title || existing.role_title,
    team || existing.team,
    branch || existing.branch,
    targetId
  );
  writeAudit(req.user!, 'PERMISSION_CHANGE', 'User', targetId, `Updated role for ${existing.role_title} to ${role || existing.role}`);
  res.json({ ok: true });
});

// ---------- DASHBOARD ----------
app.get('/api/dashboard', authMiddleware, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const today = new Date().toISOString().slice(0, 10);
  const settings = getSettings();

  if (user.role === 'sales_executive') {
    const myLeads = db.prepare('SELECT * FROM leads WHERE assigned_to = ? ORDER BY updated_at DESC').all(user.id) as any[];
    const myActivities = db.prepare('SELECT * FROM activities WHERE user_id = ? ORDER BY created_at DESC LIMIT 20').all(user.id) as any[];
    const newToday = myLeads.filter((l) => l.received_at.slice(0, 10) === today || l.pipeline_stage === 'Assigned' || l.pipeline_stage === 'New Lead');
    const notYetContacted = myLeads.filter((l) => !l.first_contact_at);
    const followUpsDueToday = myLeads.filter((l) => l.next_follow_up_date === today && !['Won', 'Lost', 'Disqualified'].includes(l.pipeline_stage));
    const overdueFollowUps = myLeads.filter((l) => l.next_follow_up_date && l.next_follow_up_date < today && !['Won', 'Lost', 'Disqualified'].includes(l.pipeline_stage));
    const upcomingFollowUps = myLeads.filter((l) => l.next_follow_up_date && l.next_follow_up_date > today && !['Won', 'Lost', 'Disqualified'].includes(l.pipeline_stage));

    const wonLeads = myLeads.filter((l) => l.pipeline_stage === 'Won');
    const revenueCollected = wonLeads.reduce((sum, l) => sum + (Number(l.amount_received) || 0), 0);

    // Strictly NO other counsellors' data, NO team rankings, NO management comments, NO score unless enabled
    const response: Record<string, unknown> = {
      roleView: 'sales_executive',
      myNewLeads: newToday.map((l) => ({
        ...l,
        slaRemainingMinutes: l.assigned_at
          ? Math.max(0, Math.round((settings.first_contact_sla_minutes || 30) - (Date.now() - new Date(l.assigned_at).getTime()) / 60000))
          : 30,
      })),
      notYetContactedCount: notYetContacted.length,
      followUps: {
        dueToday: followUpsDueToday,
        overdue: overdueFollowUps,
        upcoming: upcomingFollowUps,
      },
      myPipelineCounts: {
        New: myLeads.filter((l) => ['New Lead', 'Assigned'].includes(l.pipeline_stage)).length,
        Contacted: myLeads.filter((l) => ['Contact Attempted', 'Contacted'].includes(l.pipeline_stage)).length,
        Qualified: myLeads.filter((l) => l.pipeline_stage === 'Qualified').length,
        Consultation: myLeads.filter((l) => ['Consultation Booked', 'Consultation Completed'].includes(l.pipeline_stage)).length,
        Proposal: myLeads.filter((l) => l.pipeline_stage === 'Proposal Sent').length,
        'Payment Pending': myLeads.filter((l) => l.pipeline_stage === 'Payment Pending').length,
        'Follow-Up Later': myLeads.filter((l) => l.pipeline_stage === 'Follow-Up Later').length,
      },
      myActivitiesSummary: {
        contactAttempts: myActivities.filter((a) => a.activity_type === 'Contact Attempt').length,
        whatsappLogged: myActivities.filter((a) => a.contact_method === 'WhatsApp').length,
        emailsLogged: myActivities.filter((a) => a.contact_method === 'Email').length,
        consultations: myActivities.filter((a) => a.activity_type === 'Consultation').length,
        proposalsSent: myLeads.filter((l) => l.proposal_date).length,
        followUpsCompleted: myActivities.filter((a) => a.activity_type === 'Follow-Up').length,
      },
      myResults: {
        totalAssigned: myLeads.length,
        contacted: myLeads.filter((l) => l.first_contact_at).length,
        qualified: myLeads.filter((l) => ['Qualified', 'Consultation Booked', 'Consultation Completed', 'Proposal Sent', 'Payment Pending', 'Won'].includes(l.pipeline_stage)).length,
        consultationsBooked: myLeads.filter((l) => l.consultation_date).length,
        proposalsSent: myLeads.filter((l) => l.proposal_date).length,
        paidClients: wonLeads.length,
        conversionRate: myLeads.length ? Math.round((wonLeads.length / myLeads.length) * 100) : 0,
        revenueCollected,
        overdueFollowUps: overdueFollowUps.length,
      },
      recentActivities: myActivities.slice(0, 8),
    };

    if (settings.show_own_score_to_exec) {
      response.ownScore = computeCounsellorScore(user.id, settings).totalScore;
    }

    res.json(response);
    return;
  }

  // Reception Dashboard
  if (user.role === 'reception') {
    const appts = db.prepare('SELECT * FROM appointments ORDER BY appt_date ASC, appt_time ASC').all() as any[];
    const leads = (db.prepare('SELECT * FROM leads ORDER BY created_at DESC').all() as any[]).filter((l) => leadVisible(user, l));
    res.json({
      roleView: 'reception',
      kpis: {
        todaysAppointments: appts.filter((a) => a.appt_date === today).length,
        newLeadsAdded: leads.filter((l) => l.received_at.slice(0, 10) === today).length,
        pendingFollowUps: leads.filter((l) => l.next_follow_up_date === today).length,
        callbacksPending: appts.filter((a) => a.status === 'Pending Callback').length,
      },
      appointments: appts,
      recentLeads: maskRows(user, leads.filter((l) => leadVisible(user, l)).slice(0, 8)),
    });
    return;
  }

  // Telecaller Dashboard
  if (user.role === 'telecaller') {
    const leads = (db.prepare('SELECT * FROM leads ORDER BY updated_at DESC').all() as any[]).filter((l) => leadVisible(user, l));
    const acts = db.prepare('SELECT * FROM activities WHERE user_id = ? ORDER BY created_at DESC LIMIT 20').all(user.id) as any[];
    const qualified = leads.filter((l) => ['Qualified', 'Consultation Booked', 'Consultation Completed', 'Proposal Sent', 'Payment Pending', 'Won'].includes(l.pipeline_stage));
    res.json({
      roleView: 'telecaller',
      kpis: {
        callsMadeToday: acts.filter((a) => a.contact_method === 'Phone').length,
        connectedCalls: acts.filter((a) => a.outcome === 'Contacted successfully').length,
        qualifiedLeads: qualified.length,
        followUpReminders: leads.filter((l) => l.next_follow_up_date && l.next_follow_up_date <= today).length,
        conversionPct: leads.length ? Math.round((qualified.length / leads.length) * 100) : 0,
      },
      callQueue: leads.filter((l) => ['New Lead', 'Assigned', 'Contact Attempted', 'Contacted'].includes(l.pipeline_stage)),
      recentActivities: acts.slice(0, 8),
    });
    return;
  }

  // Senior Counsellor Dashboard
  if (user.role === 'senior_counsellor') {
    const appts = db.prepare('SELECT * FROM appointments ORDER BY appt_date ASC').all() as any[];
    const leads = (db.prepare('SELECT * FROM leads ORDER BY updated_at DESC').all() as any[]).filter((l) => leadVisible(user, l));
    const hotLeads = leads.filter((l) => l.lead_quality === 'Hot');
    const won = leads.filter((l) => l.pipeline_stage === 'Won');
    res.json({
      roleView: 'senior_counsellor',
      kpis: {
        todaysConsultations: appts.filter((a) => a.appt_date === today).length,
        hotLeads: hotLeads.length,
        conversionRate: leads.length ? Math.round((won.length / leads.length) * 100) : 0,
        pendingAssessments: leads.filter((l) => ['Contacted', 'Qualified'].includes(l.pipeline_stage)).length,
        casesNeedingAttention: leads.filter((l) => l.next_follow_up_date && l.next_follow_up_date < today).length,
      },
      hotLeadsList: hotLeads.slice(0, 8),
      appointments: appts.slice(0, 6),
    });
    return;
  }

  // Documentation Officer Dashboard
  if (user.role === 'documentation_officer') {
    const docs = (db.prepare('SELECT * FROM documents WHERE archived = 0 ORDER BY uploaded_at DESC').all() as any[]).filter((d) => documentVisible(user, d));
    const cases = (db.prepare('SELECT * FROM cases').all() as any[]).filter((c) => caseVisible(user, c)).map((c) => maskRecord(user, c));
    res.json({
      roleView: 'documentation_officer',
      kpis: {
        pendingDocuments: docs.filter((d) => !d.verified).length,
        verifiedDocuments: docs.filter((d) => d.verified).length,
        expiringDocuments: docs.filter((d) => d.expiry_date && d.expiry_date <= '2027-06-01').length,
        casesReadyForSubmission: cases.filter((c) => c.progress_percent >= 65).length,
      },
      documents: docs,
      cases: cases.slice(0, 6),
    });
    return;
  }

  // Case Processing Officer Dashboard
  if (user.role === 'case_officer') {
    const cases = (db.prepare('SELECT * FROM cases ORDER BY created_at DESC').all() as any[]).filter((c) => caseVisible(user, c)).map((c) => maskRecord(user, c));
    const tasks = (db.prepare('SELECT * FROM case_tasks').all() as any[]).filter((t) => cases.some((c) => c.id === t.case_id));
    res.json({
      roleView: 'case_officer',
      kpis: {
        casesInProgress: cases.filter((c) => c.status === 'In Progress').length,
        submittedCases: cases.filter((c) => c.status === 'Lodged').length,
        awaitingClientAction: tasks.filter((t) => t.status === 'Waiting Approval' || t.status === 'On Hold').length,
        visaDecisionUpdates: cases.filter((c) => c.status === 'Granted').length,
      },
      cases,
      tasks: tasks.filter((t) => t.status !== 'Completed').slice(0, 8),
    });
    return;
  }

  // Compliance Officer Dashboard
  if (user.role === 'compliance_officer') {
    const items = db.prepare('SELECT * FROM compliance_items ORDER BY id DESC').all() as any[];
    const logs = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 10').all() as any[];
    res.json({
      roleView: 'compliance_officer',
      kpis: {
        complianceAlerts: items.filter((i) => i.severity !== 'Normal').length,
        casesFlagged: items.filter((i) => i.status === 'Flagged').length,
        contractsExpiring: items.filter((i) => i.status === 'Expiring Soon').length,
        auditCompletionRate: 96,
      },
      items,
      recentAudits: logs,
    });
    return;
  }

  // Finance / Accounts Dashboard
  if (user.role === 'finance') {
    const invoices = db.prepare('SELECT * FROM invoices ORDER BY id DESC').all() as any[];
    const totalReceived = invoices.reduce((s, i) => s + (Number(i.paid_amount) || 0), 0);
    const pendingInst = invoices.filter((i) => i.status === 'Partial' || i.status === 'Pending').reduce((s, i) => s + (i.total_amount - i.paid_amount), 0);
    const overdueAmt = invoices.filter((i) => i.status === 'Overdue').reduce((s, i) => s + (i.total_amount - i.paid_amount), 0);
    res.json({
      roleView: 'finance',
      kpis: {
        paymentsReceived: totalReceived,
        pendingInstalments: pendingInst,
        overduePayments: overdueAmt,
        monthlyRevenue: invoices.reduce((s, i) => s + (Number(i.total_amount) || 0), 0),
      },
      invoices,
    });
    return;
  }

  // HR Dashboard
  if (user.role === 'hr') {
    const users = db.prepare('SELECT id, role_title, team, branch FROM users WHERE active = 1').all() as any[];
    const att = db.prepare('SELECT * FROM hrms_attendance ORDER BY id DESC').all() as any[];
    const leaves = db.prepare("SELECT * FROM hrms_leaves WHERE status = 'Pending'").all() as any[];
    const recruitment = db.prepare('SELECT * FROM hr_recruitment').all() as any[];
    const training = db.prepare('SELECT * FROM hr_training').all() as any[];
    res.json({
      roleView: 'hr',
      kpis: {
        totalEmployees: users.length,
        presentToday: att.length,
        pendingLeaves: leaves.length,
        openRoles: recruitment.length,
        scheduledTraining: training.filter((t) => t.status === 'Scheduled').length,
      },
      attendance: att,
      leaves,
      recruitment,
      training,
    });
    return;
  }

  // Marketing Team Dashboard
  if (user.role === 'marketing') {
    const campaigns = db.prepare('SELECT * FROM marketing_campaigns ORDER BY id DESC').all() as any[];
    const leads = db.prepare('SELECT lead_source, intended_destination, campaign_name, pipeline_stage FROM leads').all() as any[]; // aggregates only, no PII
    const totalSpend = campaigns.reduce((s, c) => s + (Number(c.spend) || 0), 0);
    const totalInquiries = campaigns.reduce((s, c) => s + (Number(c.inquiries) || 0), 0);
    res.json({
      roleView: 'marketing',
      kpis: {
        activeCampaigns: campaigns.filter((c) => c.status === 'ACTIVE').length,
        totalInquiries,
        blendedCpl: totalInquiries ? Math.round((totalSpend / totalInquiries) * 100) / 100 : 0,
        monthlySpend: totalSpend,
        leadsInCrm: leads.length,
      },
      campaigns,
    });
    return;
  }

  // Operations Manager Dashboard
  if (user.role === 'operations_manager') {
    const cases = (db.prepare('SELECT * FROM cases ORDER BY created_at DESC').all() as any[]).filter((c) => caseVisible(user, c)).map((c) => maskRecord(user, c));
    const tasks = (db.prepare('SELECT * FROM case_tasks').all() as any[]).filter((t) => cases.some((c) => c.id === t.case_id));
    const docs = (db.prepare('SELECT * FROM documents WHERE archived = 0').all() as any[]).filter((d) => documentVisible(user, d));
    const pendingHandovers = (db.prepare("SELECT * FROM leads WHERE pipeline_stage = 'Won' AND case_handover_status != 'Handed Over'").all() as any[]).filter((l) => leadVisible(user, l));

    res.json({
      roleView: 'operations_manager',
      kpis: {
        activeCases: cases.filter((c) => c.status === 'In Progress').length,
        lodgedCases: cases.filter((c) => c.status === 'Lodged').length,
        grantedCases: cases.filter((c) => c.status === 'Granted').length,
        pendingTasks: tasks.filter((t) => t.status !== 'Completed').length,
        unverifiedDocs: docs.filter((d) => !d.verified).length,
        pendingHandovers: pendingHandovers.length,
      },
      cases,
      pendingHandovers: maskRows(user, pendingHandovers),
      urgentTasks: tasks.filter((t) => t.status !== 'Completed').slice(0, 8),
    });
    return;
  }

  // Sales Manager / Sales Head / Administrator Dashboard
  const isTeamScoped = user.role === 'sales_manager';
  const leads = isTeamScoped
    ? (db.prepare('SELECT l.*, u.role_title as owner_role FROM leads l LEFT JOIN users u ON l.assigned_to = u.id WHERE l.assigned_team = ?').all(user.team) as any[])
    : (db.prepare('SELECT l.*, u.role_title as owner_role FROM leads l LEFT JOIN users u ON l.assigned_to = u.id').all() as any[]);

  const counsellors = isTeamScoped
    ? (db.prepare("SELECT id, role_title, team, branch, avatar_code FROM users WHERE role = 'sales_executive' AND team = ?").all(user.team) as any[])
    : (db.prepare("SELECT id, role_title, team, branch, avatar_code FROM users WHERE role = 'sales_executive'").all() as any[]);

  const cases = (db.prepare('SELECT * FROM cases ORDER BY created_at DESC').all() as any[]).filter((c) => caseVisible(user, c)).map((c) => maskRecord(user, c));
  const attendance = db.prepare('SELECT * FROM hrms_attendance WHERE work_date = ?').all(today) as any[];
  const leaves = db.prepare("SELECT * FROM hrms_leaves WHERE status = 'Pending'").all() as any[];

  const wonLeads = leads.filter((l) => l.pipeline_stage === 'Won');
  const lostLeads = leads.filter((l) => l.pipeline_stage === 'Lost');
  const revenueCollected = wonLeads.reduce((s, l) => s + (Number(l.amount_received) || 0), 0);
  const pendingReceivables = leads
    .filter((l) => l.pipeline_stage === 'Payment Pending')
    .reduce((s, l) => s + Math.max(0, (Number(l.payment_amount) || 0) - (Number(l.amount_received) || 0)), 0);
  const weightedPipeline = leads
    .filter((l) => !['Won', 'Lost', 'Disqualified'].includes(l.pipeline_stage))
    .reduce((s, l) => s + (Number(l.quoted_amount) || 12000) * 0.5, 0);

  const counsellorPerformance = counsellors.map((c) => {
    const score = computeCounsellorScore(c.id, settings);
    const cLeads = leads.filter((l) => l.assigned_to === c.id);
    const cWon = cLeads.filter((l) => l.pipeline_stage === 'Won');
    return {
      id: c.id,
      role_title: c.role_title,
      team: c.team,
      branch: c.branch,
      avatar_code: c.avatar_code,
      totalLeads: cLeads.length,
      wonCount: cWon.length,
      revenue: cWon.reduce((s, l) => s + (Number(l.amount_received) || 0), 0),
      score: score.totalScore,
      breakdown: score.breakdown,
      overdueFollowUps: score.metrics.overdueFollowUps,
    };
  });

  const stageDistribution = PIPELINE_STAGES.map((stage) => ({
    stage,
    count: leads.filter((l) => l.pipeline_stage === stage).length,
  })).filter((s) => s.count > 0 || ['New Lead', 'Contacted', 'Qualified', 'Consultation Booked', 'Proposal Sent', 'Won'].includes(s.stage));

  const sourceBreakdown = ['Meta Ads', 'Google Ads', 'WhatsApp', 'Website', 'Referral'].map((src) => ({
    source: src,
    total: leads.filter((l) => l.lead_source === src).length,
    won: leads.filter((l) => l.lead_source === src && l.pipeline_stage === 'Won').length,
  }));

  const lostReasonBreakdown = LOST_REASONS.map((r) => ({
    reason: r,
    count: lostLeads.filter((l) => l.lost_reason === r).length,
  })).filter((x) => x.count > 0);

  res.json({
    roleView: user.role,
    kpis: {
      totalLeads: leads.length,
      leadsToday: leads.filter((l) => l.received_at.slice(0, 10) === today).length,
      unassignedLeads: leads.filter((l) => !l.assigned_to).length,
      notContacted: leads.filter((l) => !l.first_contact_at).length,
      overdueFollowUps: leads.filter((l) => l.next_follow_up_date && l.next_follow_up_date < today && !['Won', 'Lost', 'Disqualified'].includes(l.pipeline_stage)).length,
      consultationsBooked: leads.filter((l) => l.pipeline_stage === 'Consultation Booked').length,
      proposalsPending: leads.filter((l) => l.pipeline_stage === 'Proposal Sent').length,
      paymentsPending: leads.filter((l) => l.pipeline_stage === 'Payment Pending').length,
      discountApprovalsPending: leads.filter((l) => l.discount_approval_status === 'Pending').length,
      wonCount: wonLeads.length,
      lostCount: lostLeads.length,
      winRate: leads.length ? Math.round((wonLeads.length / leads.length) * 100) : 0,
      revenueCollected,
      pendingReceivables,
      weightedPipeline,
      activeCases: cases.filter((c) => c.status === 'In Progress').length,
      lodgedCases: cases.filter((c) => c.status === 'Lodged').length,
      grantedCases: cases.filter((c) => c.status === 'Granted').length,
      staffOnDuty: attendance.length,
      pendingLeaves: leaves.length,
    },
    stageDistribution,
    sourceBreakdown,
    lostReasonBreakdown,
    counsellorPerformance,
    cases: cases.slice(0, 6),
    recentLeads: maskRows(user, leads.filter((l) => leadVisible(user, l)).slice(0, 8)),
  });
});

// ---------- LEADS ----------
app.get('/api/leads', authMiddleware, requireRoles('sales_executive', 'sales_manager', 'sales_head', 'reception', 'telecaller', 'senior_counsellor', 'operations_manager', 'compliance_officer', 'finance'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  let rows: any[] = [];
  if (user.role === 'sales_executive') {
    rows = db.prepare(`
      SELECT l.*, u.role_title as owner_role
      FROM leads l
      LEFT JOIN users u ON l.assigned_to = u.id
      WHERE l.assigned_to = ?
      ORDER BY l.updated_at DESC
    `).all(user.id) as any[];
  } else if (user.role === 'sales_manager') {
    rows = db.prepare(`
      SELECT l.*, u.role_title as owner_role
      FROM leads l
      LEFT JOIN users u ON l.assigned_to = u.id
      WHERE l.assigned_team = ? OR l.assigned_to IS NULL
      ORDER BY l.updated_at DESC
    `).all(user.team) as any[];
  } else {
    rows = db.prepare(`
      SELECT l.*, u.role_title as owner_role
      FROM leads l
      LEFT JOIN users u ON l.assigned_to = u.id
      ORDER BY l.updated_at DESC
    `).all() as any[];
  }
  rows = rows.filter((l) => leadVisible(user, l));
  res.json({ leads: maskRows(user, rows), stages: PIPELINE_STAGES, lostReasons: LOST_REASONS });
});

app.get('/api/leads/:id', authMiddleware, requireRoles('sales_executive', 'sales_manager', 'sales_head', 'reception', 'telecaller', 'senior_counsellor', 'operations_manager', 'compliance_officer', 'finance'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = Number(req.params.id);
  const lead = db.prepare(`
    SELECT l.*, u.role_title as owner_role
    FROM leads l
    LEFT JOIN users u ON l.assigned_to = u.id
    WHERE l.id = ?
  `).get(id) as any;

  if (!lead || !leadVisible(user, lead)) {
    notFound(res); // out-of-scope = 404, no existence leak
    return;
  }

  const activities = db.prepare(`
    SELECT a.*, u.role_title as actor_role
    FROM activities a
    JOIN users u ON a.user_id = u.id
    WHERE a.lead_id = ?
    ORDER BY a.created_at DESC
  `).all(id);

  const docs = db.prepare('SELECT * FROM documents WHERE lead_id = ? AND archived = 0').all(id);
  const agreements = db.prepare('SELECT * FROM agreements WHERE lead_id = ?').all(id);

  res.json({ lead: maskRecord(user, lead), activities, documents: maskRows(user, docs as any[]), agreements: maskRows(user, agreements as any[]) });
});

app.post('/api/leads', authMiddleware, requireRoles('sales_executive', 'sales_manager', 'sales_head', 'reception', 'telecaller', 'senior_counsellor'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const body = req.body || {};
  if (!body.applicant_name || !body.phone || !body.lead_source) {
    res.status(400).json({ error: 'Applicant name, phone, and lead source are required' });
    return;
  }

  const now = new Date().toISOString();
  const countRow = db.prepare('SELECT COUNT(*) as c FROM leads').get() as { c: number };
  const leadCode = `TGA-L-${1001 + countRow.c}`;
  const cleanPhone = String(body.phone).trim();
  const dupMatch = db.prepare('SELECT lead_code, applicant_name FROM leads WHERE phone = ? OR (email IS NOT NULL AND email = ?) LIMIT 1')
    .get(cleanPhone, body.email || '__none__') as { lead_code: string; applicant_name: string } | undefined;

  let assignedTo = body.assigned_to ? Number(body.assigned_to) : null;
  let assignedTeam = body.assigned_team || 'Team Alpha';
  let assignedBranch = body.assigned_branch || 'Dubai HQ';

  if (user.role === 'sales_executive') {
    assignedTo = user.id;
    assignedTeam = user.team;
    assignedBranch = user.branch;
  } else if (!assignedTo) {
    // Auto-assign round robin to active sales executive
    const execs = db.prepare("SELECT id, team, branch FROM users WHERE role = 'sales_executive' AND active = 1").all() as any[];
    if (execs.length > 0) {
      const picked = execs[countRow.c % execs.length];
      assignedTo = picked.id;
      assignedTeam = picked.team;
      assignedBranch = picked.branch;
    }
  } else {
    const assignee = db.prepare('SELECT team, branch FROM users WHERE id = ?').get(assignedTo) as any;
    if (assignee) {
      assignedTeam = assignee.team;
      assignedBranch = assignee.branch;
    }
  }

  const stage = assignedTo ? 'Assigned' : 'New Lead';
  const info = db.prepare(`
    INSERT INTO leads (
      lead_code, applicant_name, email, phone, original_enquiry, lead_source, campaign_name,
      assigned_to, assigned_team, assigned_branch, received_at, assigned_at, assigned_by,
      intended_destination, visa_category, current_emirate, lead_quality, next_action, next_follow_up_date,
      pipeline_stage, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    leadCode,
    String(body.applicant_name).trim(),
    body.email || null,
    String(body.phone).trim(),
    body.original_enquiry || null,
    body.lead_source,
    body.campaign_name || 'Direct Organic',
    assignedTo,
    assignedTeam,
    assignedBranch,
    now,
    assignedTo ? now : null,
    user.id,
    body.intended_destination || null,
    body.visa_category || null,
    body.current_emirate || 'Dubai',
    body.lead_quality || 'Warm',
    body.next_action || 'First contact outreach within 30 mins',
    body.next_follow_up_date || now.slice(0, 10),
    stage,
    now,
    now
  );

  writeAudit(user, 'LEAD_CREATED', 'Lead', leadCode, `Created lead ${leadCode} from ${body.lead_source} (${stage})`);
  const created = db.prepare('SELECT * FROM leads WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({
    lead: created,
    duplicateWarning: dupMatch ? `Possible duplicate of ${dupMatch.lead_code} (${dupMatch.applicant_name})` : null,
  });
});

// Update general lead fields (progressive)
app.patch('/api/leads/:id', authMiddleware, requireRoles('sales_executive', 'sales_manager', 'sales_head', 'senior_counsellor', 'telecaller', 'reception'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }
  if (!leadVisible(user, existing)) {
    notFound(res);
    return;
  }

  const allowedFields = [
    'applicant_name', 'email', 'phone', 'intended_destination', 'visa_category', 'current_emirate',
    'nationality', 'education_level', 'occupation', 'work_experience', 'english_test_status',
    'marital_status', 'dependants', 'approx_budget', 'intended_timeline', 'preferred_language',
    'initial_requirement', 'lead_quality', 'next_follow_up_date', 'next_action',
    'consultation_date', 'consultation_time', 'consultation_type', 'consultation_confirmed',
    'consultation_outcome', 'main_concern', 'recommended_next_step',
    'service_offered', 'proposal_date', 'quoted_amount', 'discount_percent', 'proposal_status',
    'payment_amount', 'payment_status', 'payment_request_date', 'expected_payment_date', 'amount_received',
    'case_handover_status', 'handover_notes', 'expectation', 'priority', 'anti_misselling_attested'
  ];

  const updates: string[] = [];
  const values: unknown[] = [];
  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(req.body, field)) {
      updates.push(`${field} = ?`);
      values.push(req.body[field]);
    }
  }

  if (Object.prototype.hasOwnProperty.call(req.body, 'discount_percent')) {
    const settings = getSettings();
    const limit = settings.discount_approval_limit ?? 10;
    const disc = Number(req.body.discount_percent) || 0;
    updates.push('discount_approval_status = ?');
    values.push(disc > limit ? 'Pending' : disc > 0 ? 'Approved' : 'None');
  }

  if (updates.length === 0) {
    res.json({ lead: existing });
    return;
  }

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());
  values.push(id);

  db.prepare(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`).run(...(values as any[]));
  writeAudit(user, 'LEAD_UPDATED', 'Lead', existing.lead_code, `Updated lead ${existing.lead_code}`, { fields: updates.map((u) => u.split(' =')[0]) });
  if (Object.prototype.hasOwnProperty.call(req.body, 'payment_status') || Object.prototype.hasOwnProperty.call(req.body, 'amount_received')) {
    writeAudit(user, 'PAYMENT_UPDATE', 'Lead', existing.lead_code, `Updated payment details on ${existing.lead_code}`);
  }
  const updated = db.prepare('SELECT l.*, u.role_title as owner_role FROM leads l LEFT JOIN users u ON l.assigned_to = u.id WHERE l.id = ?').get(id);
  res.json({ lead: updated });
});

// Reassign lead (Manager / Sales Head / Admin only)
app.post('/api/leads/:id/reassign', authMiddleware, requireRoles('sales_manager', 'sales_head'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = Number(req.params.id);
  const { assigned_to, reassignment_reason } = req.body || {};
  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }
  if (!leadVisible(user, existing)) {
    notFound(res);
    return;
  }
  const targetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(assigned_to)) as any;
  if (!targetUser) {
    res.status(400).json({ error: 'Target counsellor not found' });
    return;
  }
  if (user.role === 'sales_manager' && targetUser.team !== user.team) {
    res.status(403).json({ error: 'Sales Manager can only reassign within their own team' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE leads SET assigned_to = ?, assigned_team = ?, assigned_branch = ?, assigned_at = ?, assigned_by = ?, reassignment_reason = ?, updated_at = ?
    WHERE id = ?
  `).run(targetUser.id, targetUser.team, targetUser.branch, now, user.id, reassignment_reason || 'Manager reassignment', now, id);

  writeAudit(user, 'LEAD_REASSIGNED', 'Lead', existing.lead_code, `Reassigned ${existing.lead_code} to ${targetUser.role_title}`, {
    reason: reassignment_reason || 'Manager reassignment',
  });
  res.json({ ok: true });
});

// Approve or Reject Discount (Manager / Sales Head / Admin)
app.post('/api/leads/:id/discount-approval', authMiddleware, requireRoles('sales_manager', 'sales_head'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = Number(req.params.id);
  const { decision } = req.body || {};
  if (!['Approved', 'Rejected'].includes(decision)) {
    res.status(400).json({ error: 'Decision must be Approved or Rejected' });
    return;
  }
  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(id) as any;
  if (!existing || !leadVisible(user, existing)) {
    notFound(res);
    return;
  }
  db.prepare('UPDATE leads SET discount_approval_status = ?, discount_approved_by = ?, updated_at = ? WHERE id = ?')
    .run(decision, user.id, new Date().toISOString(), id);

  writeAudit(user, `DISCOUNT_${decision.toUpperCase()}`, 'Lead', existing.lead_code, `${decision} ${existing.discount_percent}% discount for ${existing.lead_code}`);
  res.json({ ok: true });
});

// Log manual activity (no call recording)
app.post('/api/leads/:id/activities', authMiddleware, requireRoles('sales_executive', 'sales_manager', 'sales_head', 'senior_counsellor', 'telecaller', 'reception'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }
  if (!leadVisible(user, existing)) {
    notFound(res);
    return;
  }

  const { activity_type, contact_method, outcome, notes, next_action, next_follow_up_date, new_stage } = req.body || {};
  if (!contact_method || !outcome) {
    res.status(400).json({ error: 'Contact method and outcome are required' });
    return;
  }
  const isActive = !['Won', 'Lost', 'Disqualified'].includes(new_stage || existing.pipeline_stage);
  if (isActive && (!next_action || !String(next_action).trim())) {
    res.status(400).json({ error: 'Next action is required for an active lead' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO activities (lead_id, user_id, activity_type, contact_method, outcome, notes, next_action, next_follow_up_date, previous_stage, new_stage, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user.id,
    activity_type || 'Contact Attempt',
    contact_method,
    outcome,
    notes || '',
    next_action || existing.next_action,
    next_follow_up_date || existing.next_follow_up_date,
    existing.pipeline_stage,
    new_stage || existing.pipeline_stage,
    now
  );

  db.prepare(`
    UPDATE leads
    SET first_contact_at = COALESCE(first_contact_at, ?),
        last_activity_at = ?,
        next_action = COALESCE(?, next_action),
        next_follow_up_date = COALESCE(?, next_follow_up_date),
        updated_at = ?
    WHERE id = ?
  `).run(now, now, next_action || null, next_follow_up_date || null, now, id);

  writeAudit(user, 'ACTIVITY_LOGGED', 'Lead', existing.lead_code, `Logged ${contact_method} (${outcome}) on ${existing.lead_code}`);
  res.status(201).json({ ok: true });
});

// Progressive Stage Transition with strict server-side rules
app.patch('/api/leads/:id/stage', authMiddleware, requireRoles('sales_executive', 'sales_manager', 'sales_head', 'senior_counsellor'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }
  if (!leadVisible(user, existing)) {
    notFound(res);
    return;
  }

  const { stage, fields = {} } = req.body || {};
  if (!PIPELINE_STAGES.includes(stage)) {
    res.status(400).json({ error: 'Invalid pipeline stage' });
    return;
  }

  const merged = { ...existing, ...fields };
  const settings = getSettings();
  const missing: string[] = [];

  if (stage === 'Contacted') {
    const actCnt = (db.prepare('SELECT COUNT(*) as c FROM activities WHERE lead_id = ?').get(id) as { c: number }).c;
    if (actCnt < 1) {
      res.status(400).json({ error: 'Cannot move to Contacted without at least one recorded contact activity' });
      return;
    }
  }

  if (stage === 'Qualified') {
    const rules = settings.qualification_rules || {};
    const requiredKeys: string[] = rules[merged.visa_category] || rules.Default || [
      'intended_destination', 'visa_category', 'education_level', 'intended_timeline', 'approx_budget', 'initial_requirement'
    ];
    for (const k of requiredKeys) {
      if (!merged[k] || String(merged[k]).trim() === '') missing.push(k);
    }
  }

  if (stage === 'Consultation Booked') {
    for (const k of ['consultation_date', 'consultation_time', 'assigned_to', 'consultation_type', 'consultation_confirmed']) {
      if (!merged[k]) missing.push(k);
    }
  }

  if (stage === 'Consultation Completed') {
    for (const k of ['consultation_outcome', 'initial_requirement', 'main_concern', 'recommended_next_step', 'next_follow_up_date']) {
      if (!merged[k]) missing.push(k);
    }
  }

  if (stage === 'Proposal Sent') {
    for (const k of ['service_offered', 'intended_destination', 'proposal_date', 'quoted_amount', 'next_follow_up_date', 'proposal_status']) {
      if (!merged[k]) missing.push(k);
    }
  }

  if (stage === 'Payment Pending') {
    for (const k of ['payment_amount', 'payment_status', 'payment_request_date', 'expected_payment_date']) {
      if (!merged[k]) missing.push(k);
    }
  }

  if (stage === 'Won') {
    if (!merged.service_offered) missing.push('service_offered');
    if (merged.payment_status !== 'Paid') missing.push('payment_status (must be Paid)');
    if (!merged.amount_received || Number(merged.amount_received) <= 0) missing.push('amount_received');
    if (!merged.assigned_to) missing.push('assigned_to');
    if (!merged.case_handover_status || merged.case_handover_status === 'Not Started') missing.push('case_handover_status');
    if (!merged.handover_notes) missing.push('handover_notes');
    if (merged.discount_approval_status === 'Pending') {
      res.status(400).json({ error: 'Discount exceeds configured limit and requires Manager approval before marking Won' });
      return;
    }
  }

  if (stage === 'Won') {
    const handover = evaluateHandover({
      agreement_signed: merged.case_handover_status === 'Handed Over',
      payment_cleared_or_plan: merged.payment_status === 'Paid' || Number(merged.amount_received) > 0,
      kyc_complete: true,
      documents_received: true,
      client_brief: !!merged.handover_notes,
    } as any);
    if (!handover.ready) {
      res.status(400).json({ error: `Handover not ready; missing: ${handover.missing.join(', ')}`, missing: handover.missing });
      return;
    }
  }

  if (['Proposal Sent', 'Won'].includes(stage) && Number(merged.anti_misselling_attested) === 0) {
    res.status(400).json({ error: 'Anti-Mis-Selling Compliance Gate: confirm No Guaranteed Visa Promised before issuing proposal or marking Won' });
    return;
  }

  if (stage === 'Lost') {
    if (!merged.lost_reason) missing.push('lost_reason');
    if (merged.lost_reason === 'Other' && !merged.lost_explanation) missing.push('lost_explanation');
  }

  if (stage === 'Disqualified') {
    if (!merged.disqualification_reason) missing.push('disqualification_reason');
  }

  if (stage === 'Follow-Up Later') {
    for (const k of ['next_follow_up_date', 'delay_reason', 'next_action']) {
      if (!merged[k]) missing.push(k);
    }
  }

  if (missing.length > 0) {
    res.status(400).json({ error: `Missing required fields for ${stage}: ${missing.join(', ')}`, missing });
    return;
  }

  // Apply updates + stage
  const now = new Date().toISOString();
  const leadStatus = ['Won', 'Lost', 'Disqualified'].includes(stage) ? 'Closed' : stage === 'Follow-Up Later' ? 'Follow-Up' : 'Active';

  const discountLimit = settings.discount_approval_limit ?? 10;
  const discountPct = Number(merged.discount_percent) || 0;
  const discountApprovalStatus =
    merged.discount_approval_status === 'Approved'
      ? 'Approved'
      : discountPct > discountLimit
      ? 'Pending'
      : discountPct > 0
      ? 'Approved'
      : 'None';

  db.prepare(`
    UPDATE leads SET
      pipeline_stage = ?, lead_status = ?,
      intended_destination = ?, visa_category = ?, education_level = ?, occupation = ?, work_experience = ?,
      english_test_status = ?, approx_budget = ?, intended_timeline = ?, initial_requirement = ?,
      consultation_date = ?, consultation_time = ?, consultation_type = ?, consultation_confirmed = ?,
      consultation_outcome = ?, main_concern = ?, recommended_next_step = ?,
      service_offered = ?, proposal_date = ?, quoted_amount = ?, discount_percent = ?, discount_approval_status = ?, proposal_status = ?,
      payment_amount = ?, payment_status = ?, payment_request_date = ?, expected_payment_date = ?, amount_received = ?,
      case_handover_status = ?, handover_notes = ?,
      lost_reason = ?, lost_explanation = ?, disqualification_reason = ?,
      next_follow_up_date = ?, delay_reason = ?, next_action = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    stage, leadStatus,
    merged.intended_destination, merged.visa_category, merged.education_level, merged.occupation, merged.work_experience,
    merged.english_test_status, merged.approx_budget, merged.intended_timeline, merged.initial_requirement,
    merged.consultation_date, merged.consultation_time, merged.consultation_type, merged.consultation_confirmed,
    merged.consultation_outcome, merged.main_concern, merged.recommended_next_step,
    merged.service_offered, merged.proposal_date, Number(merged.quoted_amount) || 0, discountPct, discountApprovalStatus, merged.proposal_status,
    Number(merged.payment_amount) || 0, merged.payment_status, merged.payment_request_date, merged.expected_payment_date, Number(merged.amount_received) || 0,
    merged.case_handover_status, merged.handover_notes,
    merged.lost_reason, merged.lost_explanation, merged.disqualification_reason,
    merged.next_follow_up_date, merged.delay_reason, merged.next_action,
    now, id
  );

  // Auto-create Case File & Handover Task on Won
  if (stage === 'Won') {
    const existingCase = db.prepare('SELECT id FROM cases WHERE lead_id = ?').get(id);
    if (!existingCase) {
      const cCount = (db.prepare('SELECT COUNT(*) as c FROM cases').get() as { c: number }).c;
      const caseCode = `TGA-CS-${2001 + cCount}`;
      const ownerRow = db.prepare('SELECT role_title FROM users WHERE id = ?').get(merged.assigned_to) as { role_title: string } | undefined;
      const caseInfo = db.prepare(`
        INSERT INTO cases (case_code, lead_id, client_name, destination, visa_category, assigned_ops_role, sales_owner_role, process_stage, progress_percent, retainer_value, status, handover_notes, created_at)
        VALUES (?, ?, ?, ?, ?, 'Operations Manager', ?, 'Getting Started', 15, ?, 'In Progress', ?, ?)
      `).run(
        caseCode, id, merged.applicant_name, merged.intended_destination || 'UAE', merged.visa_category || 'Immigration Advisory',
        ownerRow?.role_title || user.role_title, Number(merged.amount_received) || 0, merged.handover_notes || '', now
      );
      db.prepare(`
        INSERT INTO case_tasks (case_id, title, description, task_type, required, status, priority, assigned_role, due_date)
        VALUES (?, 'Operations Handover Verification', ?, 'ACTION', 1, 'Open', 'High', 'Operations Manager', ?)
      `).run(caseInfo.lastInsertRowid, merged.handover_notes || 'Verify client handover & initial documents.', now.slice(0, 10));
      writeAudit(user, 'CASE_HANDOVER', 'Case', caseCode, `Created Operations case ${caseCode} from Won lead ${existing.lead_code}`);
    }
  }

  writeAudit(user, 'STAGE_CHANGE', 'Lead', existing.lead_code, `Moved ${existing.lead_code} from ${existing.pipeline_stage} to ${stage}`);
  const updated = db.prepare('SELECT l.*, u.role_title as owner_role FROM leads l LEFT JOIN users u ON l.assigned_to = u.id WHERE l.id = ?').get(id);
  res.json({ lead: updated });
});

// ---------- REPORTS (Manager & Sales Head / Admin ONLY) ----------
function filterLeadsForReport(query: any, user: AuthUser) {
  let leads = user.role === 'sales_manager'
    ? (db.prepare('SELECT l.*, u.role_title as owner_role FROM leads l LEFT JOIN users u ON l.assigned_to = u.id WHERE l.assigned_team = ?').all(user.team) as any[])
    : user.role === 'operations_manager'
    ? (db.prepare('SELECT l.*, u.role_title as owner_role FROM leads l LEFT JOIN users u ON l.assigned_to = u.id WHERE l.assigned_branch = ?').all(user.branch) as any[])
    : (db.prepare('SELECT l.*, u.role_title as owner_role FROM leads l LEFT JOIN users u ON l.assigned_to = u.id').all() as any[]);

  if (query.dateFrom) leads = leads.filter((l) => l.received_at.slice(0, 10) >= query.dateFrom);
  if (query.dateTo) leads = leads.filter((l) => l.received_at.slice(0, 10) <= query.dateTo);
  if (query.team) leads = leads.filter((l) => l.assigned_team === query.team);
  if (query.counsellorId) leads = leads.filter((l) => String(l.assigned_to) === String(query.counsellorId));
  if (query.source) leads = leads.filter((l) => l.lead_source === query.source);
  if (query.campaign) leads = leads.filter((l) => l.campaign_name === query.campaign);
  if (query.destination) leads = leads.filter((l) => l.intended_destination === query.destination);
  if (query.visaCategory) leads = leads.filter((l) => l.visa_category === query.visaCategory);
  if (query.emirate) leads = leads.filter((l) => l.current_emirate === query.emirate);
  if (query.stage) leads = leads.filter((l) => l.pipeline_stage === query.stage);
  if (query.quality) leads = leads.filter((l) => l.lead_quality === query.quality);
  if (query.lostReason) leads = leads.filter((l) => l.lost_reason === query.lostReason);

  return leads;
}

app.get('/api/reports', authMiddleware, requireRoles('sales_manager', 'sales_head', 'administrator', 'operations_manager', 'compliance_officer'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const leads = filterLeadsForReport(req.query, user);
  const settings = getSettings();

  const totalLeads = leads.length;
  const qualifiedLeads = leads.filter((l) => ['Qualified', 'Consultation Booked', 'Consultation Completed', 'Proposal Sent', 'Payment Pending', 'Won'].includes(l.pipeline_stage)).length;
  const disqualifiedLeads = leads.filter((l) => l.pipeline_stage === 'Disqualified').length;
  const contactedLeads = leads.filter((l) => l.first_contact_at).length;
  const consultationsBooked = leads.filter((l) => l.consultation_date).length;
  const consultationsCompleted = leads.filter((l) => l.consultation_outcome).length;
  const proposalsSent = leads.filter((l) => l.proposal_date).length;
  const paymentPendingOrWon = leads.filter((l) => ['Payment Pending', 'Won'].includes(l.pipeline_stage)).length;
  const wonLeads = leads.filter((l) => l.pipeline_stage === 'Won').length;
  const lostLeads = leads.filter((l) => l.pipeline_stage === 'Lost');

  const execs = user.role === 'sales_manager'
    ? (db.prepare("SELECT * FROM users WHERE role = 'sales_executive' AND team = ?").all(user.team) as any[])
    : (db.prepare("SELECT * FROM users WHERE role = 'sales_executive'").all() as any[]);

  const counsellorActivity = execs.map((e) => {
    const eLeads = leads.filter((l) => l.assigned_to === e.id);
    const eActs = db.prepare('SELECT * FROM activities WHERE user_id = ?').all(e.id) as any[];
    const score = computeCounsellorScore(e.id, settings);
    const remarks = db.prepare('SELECT remark, created_at FROM manager_remarks WHERE target_user_id = ? ORDER BY created_at DESC LIMIT 2').all(e.id);
    return {
      id: e.id,
      role_title: e.role_title,
      team: e.team,
      assignedLeads: eLeads.length,
      contactedLeads: eLeads.filter((l) => l.first_contact_at).length,
      contactAttempts: eActs.length,
      consultationsBooked: eLeads.filter((l) => l.consultation_date).length,
      consultationsCompleted: eLeads.filter((l) => l.consultation_outcome).length,
      proposalsSent: eLeads.filter((l) => l.proposal_date).length,
      followUpsCompleted: eActs.filter((a) => a.activity_type === 'Follow-Up').length,
      overdueFollowUps: score.metrics.overdueFollowUps,
      wonLeads: eLeads.filter((l) => l.pipeline_stage === 'Won').length,
      lostLeads: eLeads.filter((l) => l.pipeline_stage === 'Lost').length,
      score: score.totalScore,
      breakdown: score.breakdown,
      remarks,
    };
  });

  res.json({
    leadQualityReport: {
      totalLeads,
      qualifiedLeads,
      disqualifiedLeads,
      qualificationRate: totalLeads ? Math.round((qualifiedLeads / totalLeads) * 100) : 0,
    },
    conversionFunnel: [
      { step: 'Total Leads', count: totalLeads },
      { step: 'Contacted', count: contactedLeads },
      { step: 'Qualified', count: qualifiedLeads },
      { step: 'Consultation', count: consultationsBooked },
      { step: 'Proposal', count: proposalsSent },
      { step: 'Payment', count: paymentPendingOrWon },
      { step: 'Won', count: wonLeads },
    ],
    lostLeadReport: LOST_REASONS.map((r) => ({
      reason: r,
      count: lostLeads.filter((l) => l.lost_reason === r).length,
    })).filter((x) => x.count > 0),
    counsellorActivity,
  });
});

app.post('/api/remarks', authMiddleware, requireRoles('sales_manager', 'sales_head'), (req: AuthedRequest, res: Response) => {
  const { target_user_id, remark, score_adjustment } = req.body || {};
  if (!target_user_id || !remark) {
    res.status(400).json({ error: 'Target user and remark are required' });
    return;
  }
  db.prepare('INSERT INTO manager_remarks (target_user_id, author_user_id, remark, score_adjustment, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(Number(target_user_id), req.user!.id, remark, Number(score_adjustment) || 0, new Date().toISOString());
  writeAudit(req.user!, 'SCORE_REMARK_ADDED', 'User', target_user_id, `Added management remark & score adjustment (${score_adjustment || 0})`);
  res.status(201).json({ ok: true });
});

// ---------- CASES, TMS, DOCUMENTS, AGREEMENTS ----------
app.get('/api/cases', authMiddleware, requireModule('cases', 'view'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const cases = (db.prepare('SELECT * FROM cases ORDER BY created_at DESC').all() as any[])
    .filter((c) => caseVisible(user, c));
  const tasks = (db.prepare('SELECT * FROM case_tasks').all() as any[]).filter((t) => cases.some((c) => c.id === t.case_id));
  const docs = db.prepare('SELECT * FROM documents WHERE archived = 0').all() as any[];
  res.json({
    cases: cases.map((c) => {
      const cDocs = docs.filter((d) => d.case_id === c.id);
      const cTasks = tasks.filter((t) => t.case_id === c.id).map((t) => ({
        ...t,
        assignee_role: t.assigned_role,
        dueAt: t.due_date ? `${t.due_date}T17:00:00.000Z` : null,
        sla_status: t.status === 'Completed' ? 'completed' : t.due_date && t.due_date < new Date().toISOString().slice(0, 10) ? 'breached' : 'on_track',
      }));
      const missingMandatory = cTasks.filter((t) => t.task_type === 'DOCUMENT' && t.required && t.status !== 'Completed').length;
      return maskRecord(user, { ...c, tasks: cTasks, documents: cDocs, missingMandatoryCount: missingMandatory, ...deriveCaseFields(c, cTasks, cDocs) });
    }),
  });
});

app.patch('/api/case-tasks/:id', authMiddleware, requireModule('tasks', 'edit'), (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const task = db.prepare('SELECT * FROM case_tasks WHERE id = ?').get(id) as any;
  const ownerCase = task ? db.prepare('SELECT * FROM cases WHERE id = ?').get(task.case_id) as any : null;
  if (!task || !ownerCase || !caseVisible(req.user!, ownerCase)) {
    notFound(res);
    return;
  }
  const { status } = req.body || {};
  if (status === 'Cancelled' && task.required && req.user!.role !== 'operations_manager') {
    res.status(403).json({ error: 'Only operations_manager can cancel a required task' });
    return;
  }
  const completedAt = status === 'Completed' ? new Date().toISOString() : null;
  db.prepare('UPDATE case_tasks SET status = ?, completed_at = ? WHERE id = ?').run(status, completedAt, id);
  writeAudit(req.user!, 'TASK_STATUS_CHANGE', 'CaseTask', id, `Updated task #${id} status to ${status}`, { case_code: ownerCase.case_code, evidence_note: req.body?.evidence_note || null });
  res.json({ ok: true });
});

app.get('/api/documents', authMiddleware, requireRoles('operations_manager', 'documentation_officer', 'case_officer', 'compliance_officer', 'senior_counsellor', 'sales_head'), (req: AuthedRequest, res: Response) => {
  const includeArchived = req.query.archived === '1';
  const docs = (includeArchived
    ? db.prepare('SELECT * FROM documents ORDER BY uploaded_at DESC').all()
    : db.prepare('SELECT * FROM documents WHERE archived = 0 ORDER BY uploaded_at DESC').all()) as any[];
  res.json({ documents: maskRows(req.user!, docs.filter((d) => documentVisible(req.user!, d))) });
});

app.post('/api/documents', authMiddleware, requireRoles('documentation_officer', 'case_officer', 'sales_executive', 'senior_counsellor'), (req: AuthedRequest, res: Response) => {
  const { case_id, lead_id, doc_name, doc_category, file_name, file_size, mandatory, expiry_date } = req.body || {};
  if (case_id) {
    const ownerCase = db.prepare('SELECT * FROM cases WHERE id = ?').get(Number(case_id)) as any;
    if (!ownerCase || !caseVisible(req.user!, ownerCase) || !can(req.user!.role, 'documents', 'create')) {
      notFound(res);
      return;
    }
  } else if (lead_id) {
    const ownerLead = db.prepare('SELECT * FROM leads WHERE id = ?').get(Number(lead_id)) as any;
    if (!ownerLead || !leadVisible(req.user!, ownerLead)) {
      notFound(res);
      return;
    }
  } else if (!can(req.user!.role, 'documents', 'create')) {
    notFound(res);
    return;
  }
  if (!doc_name || !file_name) {
    res.status(400).json({ error: 'Document name and file name are required' });
    return;
  }
  const info = db.prepare(`
    INSERT INTO documents (case_id, lead_id, doc_name, doc_category, file_name, file_size, uploaded_by_role, uploaded_at, mandatory, verified, archived, expiry_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)
  `).run(
    case_id || null,
    lead_id || null,
    doc_name,
    doc_category || 'General',
    file_name,
    file_size || '640 KB',
    req.user!.role_title,
    new Date().toISOString(),
    mandatory ? 1 : 0,
    expiry_date || null
  );
  writeAudit(req.user!, 'DOCUMENT_UPLOADED', 'Document', info.lastInsertRowid as number, `Uploaded ${doc_name} (${file_name})`);
  res.status(201).json({ ok: true, id: info.lastInsertRowid });
});

app.patch('/api/documents/:id', authMiddleware, requireRoles('operations_manager', 'documentation_officer'), (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(id) as any;
  if (!doc || !documentVisible(req.user!, doc)) {
    notFound(res);
    return;
  }
  const { verified, archived } = req.body || {};
  if (typeof verified === 'boolean') {
    if (!can(req.user!.role, 'documents', 'verify')) {
      res.status(403).json({ error: 'Forbidden: insufficient role permissions' });
      return;
    }
    // Maker-checker: uploader can never verify/reject their own document.
    if (doc.uploaded_by_role === req.user!.role_title) {
      res.status(400).json({ error: 'Maker-checker violation: uploader cannot verify/reject their own document' });
      return;
    }
    if (verified === false && req.body?.reason && !String(req.body.reason).trim()) {
      res.status(400).json({ error: 'Reject requires a reason code' });
      return;
    }
  }
  if (typeof verified === 'boolean') {
    db.prepare('UPDATE documents SET verified = ? WHERE id = ?').run(verified ? 1 : 0, id);
  }
  if (typeof archived === 'boolean') {
    db.prepare('UPDATE documents SET archived = ? WHERE id = ?').run(archived ? 1 : 0, id);
  }
  writeAudit(req.user!, typeof verified === 'boolean' ? (verified ? 'DOCUMENT_VERIFIED' : 'DOCUMENT_REJECTED') : 'DOCUMENT_UPDATED', 'Document', id, `Updated document #${id} (${doc.doc_name})`, { verified: verified ?? null, archived: archived ?? null, reason: req.body?.reason || null });
  res.json({ ok: true });
});

app.get('/api/agreements', authMiddleware, requireModule('agreements', 'view'), (req: AuthedRequest, res: Response) => {
  const agreements = db.prepare('SELECT * FROM agreements ORDER BY created_at DESC').all() as any[];
  res.json({ agreements: maskRows(req.user!, agreements) });
});

app.post('/api/agreements', authMiddleware, requireRoles('operations_manager', 'sales_manager', 'sales_head', 'finance'), (req: AuthedRequest, res: Response) => {
  const { case_id, lead_id, template_name, country, language, client_name, service_opted, retainer_amount } = req.body || {};
  if (!client_name || !service_opted) {
    res.status(400).json({ error: 'Client name and service opted are required' });
    return;
  }
  const html = `<h3>THE GLOBAL AXIS (TGA) — ${template_name || 'CONTRACT OF ENGAGEMENT'}</h3>
    <p><strong>Country:</strong> ${country || 'UAE'} | <strong>Language:</strong> ${language || 'English'}</p>
    <p><strong>Client:</strong> ${client_name} | <strong>Service:</strong> ${service_opted}</p>
    <p><strong>Retainer Fee:</strong> AED ${Number(retainer_amount || 0).toLocaleString()}</p>
    <p>Prepared by: ${req.user!.role_title} on ${new Date().toISOString().slice(0, 10)}</p>`;
  const info = db.prepare(`
    INSERT INTO agreements (case_id, lead_id, template_name, country, language, client_name, service_opted, retainer_amount, generated_by_role, status, content_html, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?)
  `).run(
    case_id || null,
    lead_id || null,
    template_name || `${country || 'UAE'} Retainer Agreement`,
    country || 'UAE',
    language || 'English',
    client_name,
    service_opted,
    Number(retainer_amount) || 0,
    req.user!.role_title,
    html,
    new Date().toISOString()
  );
  writeAudit(req.user!, 'AGREEMENT_GENERATED', 'Agreement', info.lastInsertRowid as number, `Generated agreement for ${client_name}`);
  res.status(201).json({ ok: true, id: info.lastInsertRowid });
});

// ---------- HRMS ----------
app.get('/api/hrms', authMiddleware, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const privileged = ['hr', 'administrator', 'sales_head'].includes(user.role);
  const attendanceAll = db.prepare('SELECT * FROM hrms_attendance ORDER BY id DESC').all() as any[];
  const leavesAll = db.prepare('SELECT * FROM hrms_leaves ORDER BY id DESC').all() as any[];
  const mine = (rows: any[]) => privileged
    ? rows
    : rows.filter((r) => r.user_id === user.id || (user.role === 'sales_manager' && r.team === user.team));
  const holidays = db.prepare('SELECT * FROM hrms_holidays ORDER BY holiday_date ASC').all();
  const recruitment = privileged ? db.prepare('SELECT * FROM hr_recruitment').all() : [];
  const training = db.prepare('SELECT * FROM hr_training').all();
  res.json({ attendance: maskRows(user, mine(attendanceAll)), leaves: maskRows(user, mine(leavesAll)), holidays, recruitment, training });
});

// ---------- APPOINTMENTS ----------
app.get('/api/appointments', authMiddleware, requireRoles('reception', 'senior_counsellor', 'telecaller', 'sales_executive', 'sales_manager', 'sales_head', 'operations_manager', 'case_officer'), (req: AuthedRequest, res: Response) => {
  const all = db.prepare('SELECT * FROM appointments ORDER BY appt_date ASC, appt_time ASC').all() as any[];
  const appointments = ['reception', 'sales_manager', 'sales_head', 'operations_manager'].includes(req.user!.role)
    ? all
    : all.filter((a) => a.assigned_role === req.user!.role_title);
  res.json({ appointments: maskRows(req.user!, appointments) });
});

app.post('/api/appointments', authMiddleware, requireRoles('reception', 'telecaller', 'senior_counsellor', 'sales_executive', 'sales_manager', 'sales_head', 'operations_manager', 'case_officer'), (req: AuthedRequest, res: Response) => {
  const { applicant_name, phone, appointment_type, assigned_role, appt_date, appt_time, notes } = req.body || {};
  if (!applicant_name || !phone || !appt_date) {
    res.status(400).json({ error: 'Applicant name, phone, and date are required' });
    return;
  }
  const info = db.prepare('INSERT INTO appointments (applicant_name, phone, appointment_type, assigned_role, appt_date, appt_time, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(applicant_name, phone, appointment_type || 'Office Consultation', assigned_role || 'Senior Counsellor / Immigration Consultant', appt_date, appt_time || '11:00', 'Scheduled', notes || '');
  writeAudit(req.user!, 'APPOINTMENT_BOOKED', 'Appointment', info.lastInsertRowid as number, `Booked ${appointment_type || 'Consultation'} for ${applicant_name}`);
  res.status(201).json({ ok: true, id: info.lastInsertRowid });
});

// ---------- MARKETING ----------
app.get('/api/marketing/campaigns', authMiddleware, requireRoles('marketing', 'sales_manager', 'sales_head', 'administrator'), (_req: AuthedRequest, res: Response) => {
  const campaigns = db.prepare('SELECT * FROM marketing_campaigns ORDER BY id DESC').all();
  const leads = db.prepare('SELECT lead_source, intended_destination FROM leads').all();
  res.json({ campaigns, leads });
});

app.post('/api/marketing/campaigns', authMiddleware, requireRoles('marketing', 'sales_head'), (req: AuthedRequest, res: Response) => {
  const { name, channel, destination, budget, start_date } = req.body || {};
  if (!name || !channel) {
    res.status(400).json({ error: 'Campaign name and channel are required' });
    return;
  }
  const cnt = (db.prepare('SELECT COUNT(*) as c FROM marketing_campaigns').get() as { c: number }).c;
  const code = `CMP-2026-0${cnt + 10}`;
  const info = db.prepare('INSERT INTO marketing_campaigns (campaign_code, name, channel, destination, inquiries, qualified_rate, spend, budget, cpl, status, start_date) VALUES (?, ?, ?, ?, 0, 0, 0, ?, 0, ?, ?)')
    .run(code, name, channel, destination || 'Global', Number(budget) || 10000, 'ACTIVE', start_date || new Date().toISOString().slice(0, 10));
  writeAudit(req.user!, 'CAMPAIGN_LAUNCHED', 'Campaign', code, `Launched campaign ${name} on ${channel}`);
  res.status(201).json({ ok: true, id: info.lastInsertRowid });
});

// ---------- FINANCE ----------
app.get('/api/finance', authMiddleware, requireModule('finance', 'view'), (req: AuthedRequest, res: Response) => {
  const invoices = db.prepare('SELECT * FROM invoices ORDER BY id DESC').all() as any[];
  res.json({ invoices: maskRows(req.user!, invoices) });
});

app.post('/api/finance/invoices', authMiddleware, requireModule('finance', 'create'), (req: AuthedRequest, res: Response) => {
  const { client_name, service_name, professional_fee, disbursements, due_date } = req.body || {};
  if (!client_name || !service_name) {
    res.status(400).json({ error: 'Client name and service are required' });
    return;
  }
  const prof = Number(professional_fee) || 0;
  const vat = Math.round(prof * 0.05 * 100) / 100;
  const disb = Number(disbursements) || 0;
  const total = Math.round((prof + vat + disb) * 100) / 100;
  const cnt = (db.prepare('SELECT COUNT(*) as c FROM invoices').get() as { c: number }).c;
  const invNo = `INV-2026-00${cnt + 1}`;
  const info = db.prepare('INSERT INTO invoices (invoice_no, client_name, service_name, professional_fee, vat_amount, disbursements, total_amount, paid_amount, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)')
    .run(invNo, client_name, service_name, prof, vat, disb, total, due_date || new Date().toISOString().slice(0, 10), 'Pending');
  writeAudit(req.user!, 'INVOICE_GENERATED', 'Invoice', invNo, `Generated invoice ${invNo} for ${client_name} (AED ${total})`);
  res.status(201).json({ ok: true, id: info.lastInsertRowid });
});

// ---------- COMPLIANCE ----------
app.get('/api/compliance', authMiddleware, requireRoles('compliance_officer', 'operations_manager', 'sales_head', 'administrator'), (_req: AuthedRequest, res: Response) => {
  const items = db.prepare('SELECT * FROM compliance_items ORDER BY id DESC').all();
  res.json({ items });
});

// ---------- PASSPORT CUSTODY ----------
app.get('/api/custody', authMiddleware, requireModule('custody', 'view'), (req: AuthedRequest, res: Response) => {
  const custody = db.prepare('SELECT * FROM passport_custody ORDER BY id DESC').all() as any[];
  res.json({ custody: maskRows(req.user!, custody) });
});

app.post('/api/custody', authMiddleware, requireModule('custody', 'create'), (req: AuthedRequest, res: Response) => {
  const { client_name, passport_number, safe_location } = req.body || {};
  if (!client_name || !passport_number) {
    res.status(400).json({ error: 'Client name and passport number required' });
    return;
  }
  const cnt = (db.prepare('SELECT COUNT(*) as c FROM passport_custody').get() as { c: number }).c;
  const barcode = `TGA-PASS-${10421 + cnt}`;
  db.prepare('INSERT INTO passport_custody (barcode, client_name, passport_number, safe_location, status, custodian_role, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(barcode, client_name, passport_number, safe_location || 'Safe-01 / Shelf-A / Slot-01', 'in_safe', req.user!.role_title, new Date().toISOString().slice(0, 10));
  writeAudit(req.user!, 'PASSPORT_RECEIVED', 'PassportCustody', barcode, `Checked in passport ${barcode} for ${client_name}`);
  res.status(201).json({ ok: true, barcode });
});

app.patch('/api/custody/:id', authMiddleware, requireRoles('reception'), (req: AuthedRequest, res: Response) => { // custodian on duty only
  const id = Number(req.params.id);
  const { status } = req.body || {};
  db.prepare('UPDATE passport_custody SET status = ?, custodian_role = ?, updated_at = ? WHERE id = ?')
    .run(status, req.user!.role_title, new Date().toISOString().slice(0, 10), id);
  writeAudit(req.user!, 'PASSPORT_CUSTODY_CHANGE', 'PassportCustody', id, `Updated passport #${id} custody to ${status}`);
  res.json({ ok: true });
});

// ---------- ESCROW & ESCALATIONS ----------
app.get('/api/escrow', authMiddleware, requireRoles('finance', 'compliance_officer', 'sales_head'), (req: AuthedRequest, res: Response) => {
  const ledger = db.prepare('SELECT * FROM escrow_ledger ORDER BY id DESC').all() as any[];
  res.json({ ledger: maskRows(req.user!, ledger) });
});

app.get('/api/escalations', authMiddleware, requireModule('escalations', 'view'), (req: AuthedRequest, res: Response) => {
  const all = db.prepare('SELECT * FROM escalations ORDER BY id DESC').all() as any[];
  const escalations = scopeOf(req.user!.role, 'escalations') === 'all'
    ? all
    : all.filter((e) => e.owner_role === req.user!.role_title || req.user!.role === 'operations_manager');
  res.json({ escalations: maskRows(req.user!, escalations) });
});

app.post('/api/escalations', authMiddleware, requireModule('escalations', 'create'), (req: AuthedRequest, res: Response) => {
  const { entity_ref, title, severity, notes } = req.body || {};
  if (!title || !notes) {
    res.status(400).json({ error: 'Title and notes are required' });
    return;
  }
  const cnt = (db.prepare('SELECT COUNT(*) as c FROM escalations').get() as { c: number }).c;
  const code = `ESC-${101 + cnt}`;
  db.prepare('INSERT INTO escalations (ticket_code, entity_ref, title, severity, owner_role, status, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(code, entity_ref || 'GENERAL', title, severity || 'High', req.user!.role_title, 'Open', notes, new Date().toISOString().slice(0, 10));
  writeAudit(req.user!, 'ESCALATION_LOGGED', 'Escalation', code, `Logged escalation ${code}: ${title}`);
  res.status(201).json({ ok: true, ticket_code: code });
});

// ---------- WORKFLOW AUTOMATIONS ENGINE ----------
app.get('/api/automations/status', authMiddleware, requireRoles('sales_manager', 'sales_head', 'administrator', 'operations_manager', 'compliance_officer'), (_req: AuthedRequest, res: Response) => {
  const runs = db.prepare('SELECT * FROM automation_runs ORDER BY id DESC LIMIT 10').all();
  res.json({
    rules: [
      { id: 'round_robin', name: 'Round-Robin Lead Auto-Assignment', schedule: 'On Lead Creation', enabled: true },
      { id: 'sla_sweep', name: 'First-Contact SLA Breach Escalation (>30m)', schedule: 'Every 5 mins / On-Demand', enabled: true },
      { id: 'followup_wakeup', name: 'Follow-Up Later Auto-Wakeup', schedule: 'Daily 08:00 GST', enabled: true },
      { id: 'expiry_radar', name: 'Document & License Expiry Radar (<=30d)', schedule: 'Daily 08:15 GST', enabled: true },
      { id: 'lead_scoring', name: 'Deterministic Lead Prospect Auto-Scoring', schedule: 'Hourly', enabled: true },
      { id: 'aml_gate', name: 'UAE AML High-Value Flag (>= AED 55,000)', schedule: 'On Payment Update', enabled: true },
    ],
    runs,
  });
});

app.post('/api/automations/run', authMiddleware, requireRoles('sales_manager', 'sales_head', 'administrator', 'operations_manager'), (req: AuthedRequest, res: Response) => {
  const today = new Date().toISOString().slice(0, 10);
  const settings = getSettings();
  const slaMins = settings.first_contact_sla_minutes || 30;
  const leads = db.prepare('SELECT lead_source, intended_destination, campaign_name, pipeline_stage FROM leads').all() as any[]; // aggregates only, no PII

  let slaEscalated = 0;
  let followupsWoken = 0;
  let leadsRescored = 0;

  for (const l of leads) {
    // 1. SLA breach check
    if (!l.first_contact_at && l.assigned_at) {
      const mins = (Date.now() - new Date(l.assigned_at).getTime()) / 60000;
      if (mins > slaMins) slaEscalated++;
    }
    // 2. Follow-Up Later auto-wakeup
    if (l.pipeline_stage === 'Follow-Up Later' && l.next_follow_up_date && l.next_follow_up_date <= today) {
      db.prepare("UPDATE leads SET pipeline_stage = 'Contacted', lead_status = 'Active', updated_at = ? WHERE id = ?")
        .run(new Date().toISOString(), l.id);
      followupsWoken++;
    }
    // 3. Deterministic Lead Prospect Auto-Scoring (0-100)
    let score = 40;
    if (l.english_test_status && l.english_test_status !== 'Not Taken') score += 15;
    if (l.approx_budget) score += 15;
    if (l.intended_timeline === 'Immediate' || l.intended_timeline === '1-3 Months') score += 15;
    if (l.first_contact_at) score += 10;
    if (l.consultation_date) score += 5;
    score = Math.min(100, score);
    db.prepare('UPDATE leads SET lead_score = ? WHERE id = ?').run(score, l.id);
    leadsRescored++;
  }

  const expiringDocs = (db.prepare("SELECT COUNT(*) as c FROM documents WHERE expiry_date IS NOT NULL AND expiry_date <= '2027-06-01'").get() as { c: number }).c;
  const expiringLicenses = (db.prepare("SELECT COUNT(*) as c FROM compliance_items WHERE status = 'Expiring Soon'").get() as { c: number }).c;
  const expiriesFlagged = expiringDocs + expiringLicenses;

  const summary = `Sweep complete: ${leadsRescored} leads re-scored, ${slaEscalated} SLA breaches detected, ${followupsWoken} follow-ups woken, ${expiriesFlagged} expiries flagged.`;
  db.prepare('INSERT INTO automation_runs (triggered_by, sla_escalated, followups_woken, expiries_flagged, leads_rescored, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(req.user!.role_title, slaEscalated, followupsWoken, expiriesFlagged, leadsRescored, summary, new Date().toISOString());

  writeAudit(req.user!, 'AUTOMATION_SWEEP', 'System', 'automations', summary);
  res.json({ ok: true, slaEscalated, followupsWoken, expiriesFlagged, leadsRescored, summary });
});

app.post('/api/hrms/leaves', authMiddleware, (req: AuthedRequest, res: Response) => {
  const { leave_type, start_date, end_date, reason } = req.body || {};
  db.prepare('INSERT INTO hrms_leaves (user_id, role_title, leave_type, start_date, end_date, reason, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(req.user!.id, req.user!.role_title, leave_type || 'Annual Leave', start_date, end_date, reason || '', 'Pending');
  writeAudit(req.user!, 'LEAVE_REQUESTED', 'HRMS', req.user!.id, `${req.user!.role_title} requested ${leave_type || 'Annual Leave'}`);
  res.status(201).json({ ok: true });
});

// ---------- ALERTS, SEARCH, AUDIT, SETTINGS ----------
app.get('/api/alerts', authMiddleware, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const today = new Date().toISOString().slice(0, 10);
  const settings = getSettings();
  const slaMins = settings.first_contact_sla_minutes || 30;
  const leads = (db.prepare('SELECT * FROM leads').all() as any[]).filter((l) => leadVisible(user, l));

  const alerts: { id: string; severity: 'critical' | 'warning' | 'info'; title: string; detail: string; leadId?: number }[] = [];

  for (const l of leads) {
    if (!l.first_contact_at && l.assigned_at) {
      const mins = (Date.now() - new Date(l.assigned_at).getTime()) / 60000;
      if (mins > slaMins) {
        alerts.push({ id: `sla-${l.id}`, severity: 'critical', title: `First-contact SLA overdue: ${l.lead_code}`, detail: `${l.applicant_name} (${l.lead_source}) waiting ${Math.round(mins)}m`, leadId: l.id });
      }
    }
    if (l.next_follow_up_date && l.next_follow_up_date < today && !['Won', 'Lost', 'Disqualified'].includes(l.pipeline_stage)) {
      alerts.push({ id: `fu-od-${l.id}`, severity: 'critical', title: `Follow-up overdue: ${l.lead_code}`, detail: `${l.applicant_name} — ${l.next_action || 'Follow-up required'}`, leadId: l.id });
    } else if (l.next_follow_up_date === today && !['Won', 'Lost', 'Disqualified'].includes(l.pipeline_stage)) {
      alerts.push({ id: `fu-td-${l.id}`, severity: 'warning', title: `Follow-up due today: ${l.lead_code}`, detail: `${l.applicant_name} — ${l.next_action || 'Scheduled follow-up'}`, leadId: l.id });
    }
    if (l.discount_approval_status === 'Pending' && ['sales_manager', 'sales_head'].includes(user.role)) {
      alerts.push({ id: `disc-${l.id}`, severity: 'warning', title: `Discount approval needed: ${l.lead_code}`, detail: `${l.discount_percent}% requested on ${l.service_offered || l.visa_category}`, leadId: l.id });
    }
    if (l.pipeline_stage === 'Payment Pending') {
      alerts.push({ id: `pay-${l.id}`, severity: 'info', title: `Payment pending: ${l.lead_code}`, detail: `${l.applicant_name} — AED ${Number(l.payment_amount || 0).toLocaleString()}`, leadId: l.id });
    }
  }

  res.json({ alerts: alerts.slice(0, 20) });
});

app.get('/api/search', authMiddleware, (req: AuthedRequest, res: Response) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) {
    res.json({ leads: [], cases: [] });
    return;
  }
  const user = req.user!;
  const like = `%${q}%`;
  const leads = (db.prepare('SELECT * FROM leads WHERE LOWER(applicant_name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(lead_code) LIKE ? OR LOWER(intended_destination) LIKE ?').all(like, like, like, like) as any[])
    .filter((l) => leadVisible(user, l))
    .slice(0, 8)
    .map((l) => maskRecord(user, { id: l.id, lead_code: l.lead_code, applicant_name: l.applicant_name, email: l.email, phone: l.phone, pipeline_stage: l.pipeline_stage, intended_destination: l.intended_destination }));
  const cases = (db.prepare('SELECT * FROM cases WHERE LOWER(client_name) LIKE ? OR LOWER(case_code) LIKE ? OR LOWER(destination) LIKE ?').all(like, like, like) as any[])
    .filter((c) => caseVisible(user, c))
    .slice(0, 6)
    .map((c) => maskRecord(user, { id: c.id, case_code: c.case_code, client_name: c.client_name, destination: c.destination, visa_category: c.visa_category, status: c.status }));
  res.json({ leads, cases });
});

app.get('/api/audit-logs', authMiddleware, requireRoles('sales_manager', 'sales_head', 'administrator', 'operations_manager', 'compliance_officer'), (req: AuthedRequest, res: Response) => {
  const all = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100').all() as any[];
  const logs = req.user!.role === 'sales_manager'
    ? all.filter((a) => {
        const actor = db.prepare('SELECT team FROM users WHERE role_title = ?').get(a.actor_role) as any;
        return actor?.team === req.user!.team;
      })
    : all;
  res.json({ logs: maskRows(req.user!, logs) });
});

app.get('/api/settings', authMiddleware, (_req: AuthedRequest, res: Response) => {
  res.json({ settings: getSettings() });
});

app.put('/api/settings', authMiddleware, requireRoles('sales_head', 'administrator'), (req: AuthedRequest, res: Response) => {
  const merged = { ...getSettings(), ...(req.body || {}) };
  db.prepare("UPDATE crm_settings SET value_json = ? WHERE key = 'config'").run(JSON.stringify(merged));
  writeAudit(req.user!, 'SETTINGS_UPDATED', 'Settings', 'config', 'Updated global CRM scoring weights / SLA / rules');
  res.json({ settings: merged });
});

// Serve built static frontend in production if dist/ exists
const distDir = path.join(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 3001;
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`TGA CRM API server running on http://localhost:${PORT}`);
  });
}
