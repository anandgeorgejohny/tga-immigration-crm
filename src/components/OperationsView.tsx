import React, { useEffect, useState } from 'react';
import {
  Briefcase, FileText, CheckCircle2, AlertTriangle, Upload, Archive, ShieldCheck, FileSignature
} from 'lucide-react';
import { apiFetch } from '../api';
// Operations logic modules (pure domain logic; see src/logic/*).
// NOTE (persistence): new logic state below is local component state seeded
// from API data + logic templates. Backend persistence for program stages,
// authority tracks/references/appointments/ADRs/decisions, handovers and
// checklist slots is a later phase — no endpoints are invented here. Only
// pre-existing endpoints are called (case-tasks PATCH, documents PATCH/POST,
// agreements POST, cases/documents/agreements GET).
import { programForCase, processStepForStage } from '../logic/programs';
import type { Program } from '../logic/programs';
import { completeness, expiryRadar, transition as docTransition, REJECTION_REASONS } from '../logic/documents';
import type { DocumentSlot } from '../logic/documents';
import { canAdvance, stagesFor } from '../logic/workflow';
import { queues, slaStatus, escalationLevel, transitionTask } from '../logic/tasks';
import type { CaseTask, TaskStatus } from '../logic/tasks';
import {
  PARALLEL_TRACKS, trackFamilyFor, createTrack, updateTrack, trackExpiresAt,
  isTrackExpired, addReference, APPOINTMENT_TYPES, createAppointment,
  completeAppointment, cancelAppointment, createAdr, adrStatus, respondAdr,
  recordDecision, refusalNextSteps,
} from '../logic/authority';
import type { AuthorityTrack, Appointment, AdrRequest, CaseReference, Decision } from '../logic/authority';
import {
  createHandover, evaluateHandover, acceptHandover, rejectHandover,
  scoreQa, HANDOVER_CHECKLIST,
} from '../logic/handover';
import type { HandoverRecord } from '../logic/handover';
import { can } from '../logic/permissions';

interface OperationsViewProps {
  initialTab?: 'cases' | 'documents' | 'agreements';
  // Optional signed-in user (App wiring is a later step; when absent the
  // actor is derived from the selected case's assigned ops role title).
  user?: { id: number | string; role: string; role_title?: string };
}

const PROCESS_STEPS = [
  'Getting Started',
  'Personal Documents',
  'Academic & Skill Assessment',
  'Financial Proofs',
  'Application Lodged',
  'Biometrics & Medical',
  'Visa Granted',
];
// ---------------------------------------------------------------------------
// Local helpers wiring API rows to the logic modules (no UI/design changes).
// ---------------------------------------------------------------------------
const humanise = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
const normText = (v: any) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const ROLE_TITLE_TO_KEY: Record<string, string> = {
  'Operations Manager': 'operations_manager',
  'Documentation Officer': 'documentation_officer',
  'Case Processing Officer': 'case_officer',
};
const roleKey = (roleOrTitle: any): string => {
  const raw = String(roleOrTitle ?? '').trim();
  return ROLE_TITLE_TO_KEY[raw] ?? raw.toLowerCase().replace(/\s+/g, '_');
};

const badgeEmerald = 'rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-bold';
const badgeAmber = 'rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold';
const badgeRose = 'rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-[10px] font-bold';
const badgeBlue = 'rounded-full bg-blue-50 text-blue-700 px-2 py-0.5 text-[10px] font-bold';
const badgeSlate = 'rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-bold';
const navyBtnSm = 'rounded-xl bg-[#0f2247] text-white font-semibold px-3 py-1.5 text-xs hover:bg-[#163063]';
const inputSm = 'rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800';
const panelTitle = 'font-bold text-slate-800 uppercase tracking-wider text-[10px]';
const disabledCls = ' opacity-50 cursor-not-allowed';

const addMonthsIso = (months: number) => {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
};
const fmtDate = (v: any) => (v ? new Date(v).toLocaleDateString() : '—');
const daysLeft = (v: any) => (v ? Math.round((new Date(v).getTime() - Date.now()) / 86400000) : null);

// Seed DocumentSlot[] from the program checklist, matched to API documents
// by name/category (verified -> verified, present -> under_review, absent
// -> requested; expiry from expiry_date, else validityMonths from now).
function seedSlots(program: Program | undefined, caseRow: any, docs: any[]): DocumentSlot[] {
  if (!program || !caseRow) return [];
  const mine = docs.filter((d) => d.case_id == null || String(d.case_id) === String(caseRow.id));
  const used = new Set<any>();
  return program.checklist.map((item) => {
    const keyWords = normText(item.key).split(' ').filter((w) => w.length > 2);
    const match = mine.find((d) => {
      if (used.has(d.id)) return false;
      const name = normText(d.doc_name);
      return normText(d.doc_category) === normText(item.category)
        || keyWords.some((w) => name.includes(w))
        || name.includes(normText(item.label).split(' ').slice(0, 2).join(' '));
    });
    if (match) used.add(match.id);
    const validityMonths = item.validityMonths ?? null;
    return {
      id: `${caseRow.id}:${item.key}`,
      program: program.code,
      templateKey: item.key,
      label: item.label,
      category: item.category,
      mandatory: item.mandatory,
      validityMonths,
      attestationRequired: !!item.attestation,
      translationRequired: !!item.translation,
      appliesTo: 'main',
      member: { relation: 'main', index: 0, name: caseRow.client_name ?? null },
      status: match ? (match.verified ? 'verified' : 'under_review') : 'requested',
      requestedAt: new Date().toISOString(),
      uploadedBy: match ? (match.uploaded_by ?? match.uploaded_by_id ?? match.uploaded_by_role ?? null) : null,
      uploadedAt: match?.created_at ?? null,
      fileName: match?.file_name ?? null,
      version: match ? 1 : 0,
      verifiedBy: match?.verified ? (match.verified_by ?? 'verifier') : null,
      verifiedAt: match?.verified ? (match.updated_at ?? null) : null,
      expiryDate: match?.expiry_date ?? (match && validityMonths ? addMonthsIso(validityMonths) : null),
      rejectedBy: null,
      rejectedAt: null,
      rejectionReason: null,
      rejectionNote: null,
      history: [],
      apiDocId: match?.id ?? null,
    } as DocumentSlot;
  });
}

function seedTracks(caseRow: any): AuthorityTrack[] {
  if (!caseRow) return [];
  const family = trackFamilyFor(caseRow.destination);
  const progress = Number(caseRow.progress_percent) || 0;
  return PARALLEL_TRACKS[family].map((def) => {
    let status: string = def.statuses[0];
    if (progress >= 60 && def.completingStatuses.length) status = def.completingStatuses[0];
    else if (progress >= 30 && def.statuses[1]) status = def.statuses[1];
    return createTrack({ caseId: caseRow.id, family, key: def.key, status, by: 'system' });
  });
}

interface ApplicationRow { id: string; name: string; role: string; statusIdx: number }
const JOB_FLOW = ['Draft', 'Shared with client', 'Client approved', 'Applied', 'Shortlisted / Interview'];
const STUDENT_FLOW = ['Draft', 'Submitted', 'Offer', 'Deposit paid'];
function seedApplications(program: Program, caseRow: any, stageIdx: number): ApplicationRow[] {
  const at = Math.min(stageIdx, 3);
  if (program.category === 'job_search') {
    return [
      { id: 'seed-1', name: `${program.destination} accredited employer — shortlist 1`, role: caseRow.visa_category || 'Matched occupation role', statusIdx: Math.min(at + 1, JOB_FLOW.length - 1) },
      { id: 'seed-2', name: `${program.destination} employer — shortlist 2`, role: 'Customised application draft', statusIdx: Math.min(at, JOB_FLOW.length - 1) },
      { id: 'seed-3', name: `${program.destination} employer — shortlist 3`, role: 'CV / cover letter draft', statusIdx: 0 },
    ];
  }
  return [
    { id: 'seed-1', name: `${program.destination} university — shortlist 1`, role: caseRow.visa_category || 'Course application', statusIdx: Math.min(at, STUDENT_FLOW.length - 1) },
    { id: 'seed-2', name: `${program.destination} university — shortlist 2`, role: 'SOP / LOR draft', statusIdx: Math.max(0, at - 1) },
    { id: 'seed-3', name: `${program.destination} university — shortlist 3`, role: 'Course application', statusIdx: 0 },
  ];
}

// API task status -> logic TaskStatus.
const TASK_STATUS_MAP: Record<string, TaskStatus> = {
  Open: 'open', Started: 'in_progress', 'In Progress': 'in_progress',
  'Waiting Approval': 'waiting_authority', Approved: 'in_progress',
  'On Hold': 'waiting_client', Completed: 'completed', Cancelled: 'cancelled',
};
function normaliseTask(t: any, actor: { id: string | number; role: string }): CaseTask {
  const rawAssignee = t.assigned_to ?? t.assignee ?? t.assigned_user_id ?? t.assignee_id ?? t.assigned_role ?? t.assignee_role ?? null;
  const assigneeId = rawAssignee == null ? null
    : (String(rawAssignee) === String(actor.id) || roleKey(rawAssignee) === actor.role ? String(actor.id) : String(rawAssignee));
  return {
    id: String(t.id), title: t.title, required: !!t.required,
    status: TASK_STATUS_MAP[t.status] ?? 'open',
    assigneeId, assigneeRole: t.assigned_role ? (roleKey(t.assigned_role) as any) : undefined,
    dueAt: t.due_date ?? t.dueAt ?? t.deadline ?? null,
    evidenceNote: t.evidence_note ?? null,
  };
}
const taskAssigneeLabel = (t: any) => t.assigned_to ?? t.assignee ?? t.assigned_role ?? t.assignee_role ?? 'Unassigned';
const taskDueLabel = (t: any) => fmtDate(t.due_date ?? t.dueAt ?? t.deadline);

const paymentClearedFor = (c: any): boolean => !!c && (
  c.payment_cleared === true || c.paymentCleared === true
  || ['paid', 'cleared', 'plan_active'].includes(String(c.payment_status ?? '').toLowerCase())
  || (Number(c.retainer_value) > 0 && (Number(c.progress_percent) || 0) >= 40)
);

// Sales -> Ops handover lead snapshot derived from available case fields;
// fields the API does not carry stay missing so the gates list is honest.
function leadForCase(c: any, agreements: any[]) {
  return {
    id: c.id,
    agreement_signed: agreements.some((a) => String(a.case_id) === String(c.id))
      || ['signed', 'active'].includes(String(c.agreement_status ?? '').toLowerCase()),
    payment_cleared_or_plan: paymentClearedFor(c),
    kyc_complete: c.kyc_complete === true || ['complete', 'completed', 'verified'].includes(String(c.kyc_status ?? '').toLowerCase()),
    documents_received: (c.missingMandatoryCount ?? 1) === 0
      || ['received', 'complete', 'completed'].includes(String(c.documents_status ?? '').toLowerCase()),
    client_brief: !!c.sales_owner_role || c.client_brief === true,
  };
}

export const OperationsView: React.FC<OperationsViewProps> = ({ initialTab = 'cases', user }) => {
  const [tab, setTab] = useState<'cases' | 'documents' | 'agreements'>(initialTab);
  const [cases, setCases] = useState<any[]>([]);
  const [selectedCase, setSelectedCase] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [agreements, setAgreements] = useState<any[]>([]);

  // Upload doc state
  const [docName, setDocName] = useState('');
  const [docCat, setDocCat] = useState('Identity');
  const [fileName, setFileName] = useState('');
  const [docMandatory, setDocMandatory] = useState(true);

  // Agreement generator state
  const [agClient, setAgClient] = useState('');
  const [agCountry, setAgCountry] = useState('Canada');
  const [agLang, setAgLang] = useState('English');
  const [agService, setAgService] = useState('Canada PR Express Entry');
  const [agAmount, setAgAmount] = useState('18000');


  // --- Operations logic state (local only; backend persistence later) ---
  const [programStageIdx, setProgramStageIdx] = useState<Record<string, number>>({});
  const [exitChecks, setExitChecks] = useState<Record<string, boolean>>({});
  const [stageHistory, setStageHistory] = useState<Record<string, any[]>>({});
  const [caseDisplay, setCaseDisplay] = useState<Record<string, { process_stage: string; progress_percent: number }>>({});
  const [overrideReason, setOverrideReason] = useState('');
  const [advanceMsg, setAdvanceMsg] = useState('');
  const [slotOverrides, setSlotOverrides] = useState<Record<string, DocumentSlot[]>>({});
  const [slotMsg, setSlotMsg] = useState('');
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [trackOverrides, setTrackOverrides] = useState<Record<string, AuthorityTrack[]>>({});
  const [referencesByCase, setReferencesByCase] = useState<Record<string, CaseReference[]>>({});
  const [refType, setRefType] = useState('IRCC');
  const [refValue, setRefValue] = useState('');
  const [appointmentsByCase, setAppointmentsByCase] = useState<Record<string, Appointment[]>>({});
  const [apptType, setApptType] = useState<string>(APPOINTMENT_TYPES[0]);
  const [apptWhen, setApptWhen] = useState('');
  const [apptLocation, setApptLocation] = useState('');
  const [adrsByCase, setAdrsByCase] = useState<Record<string, AdrRequest[]>>({});
  const [adrItems, setAdrItems] = useState('');
  const [adrDeadline, setAdrDeadline] = useState('');
  const [adrNotes, setAdrNotes] = useState<Record<string, string>>({});
  const [decisionByCase, setDecisionByCase] = useState<Record<string, Decision>>({});
  const [decisionOutcome, setDecisionOutcome] = useState('granted');
  const [decisionReasons, setDecisionReasons] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [applicationsByCase, setApplicationsByCase] = useState<Record<string, ApplicationRow[]>>({});
  const [appName, setAppName] = useState('');
  const [appRole, setAppRole] = useState('');
  const [handoverOverrides, setHandoverOverrides] = useState<Record<string, HandoverRecord>>({});
  const [handoverReasons, setHandoverReasons] = useState<Record<string, string>>({});
  const [handoverMsg, setHandoverMsg] = useState<Record<string, string>>({});
  const [taskQueue, setTaskQueue] = useState<'all' | 'my' | 'overdue' | 'blocked'>('all');
  const [evidenceNotes, setEvidenceNotes] = useState<Record<string, string>>({});
  const [pendingComplete, setPendingComplete] = useState<Record<string, boolean>>({});
  const [taskMsg, setTaskMsg] = useState<Record<string, string>>({});

  // Actor: signed-in user prop when wired, else derived from the selected
  // case's assigned ops role title.
  const actor = user
    ? { id: user.id, role: roleKey(user.role ?? user.role_title) }
    : { id: 'current-user', role: roleKey(selectedCase?.assigned_ops_role ?? 'Case Processing Officer') };
  const canVerifyDocs = can(actor.role, 'documents', 'verify');
  const canAdvanceCase = can(actor.role, 'cases', 'edit');
  const canApproveCase = can(actor.role, 'cases', 'approve');
  const canEditAuthority = can(actor.role, 'authority', 'edit');

  const caseKey = selectedCase ? String(selectedCase.id) : '';
  const program = selectedCase ? programForCase(selectedCase) : undefined;
  const defaultStageIdx = (() => {
    if (!program || !selectedCase) return 0;
    const byKey = program.stages.findIndex((s) => s.key === (selectedCase.program_stage ?? selectedCase.programStage));
    if (byKey >= 0) return byKey;
    const byStep = program.stages.findIndex((s) => s.processStep === selectedCase.process_stage);
    return byStep >= 0 ? byStep : 0;
  })();
  const stageIdx = program ? Math.min(programStageIdx[caseKey] ?? defaultStageIdx, program.stages.length - 1) : 0;
  const currentStage = program?.stages[stageIdx];
  const displayProcessStage = caseDisplay[caseKey]?.process_stage ?? selectedCase?.process_stage;
  const displayProgress = caseDisplay[caseKey]?.progress_percent ?? selectedCase?.progress_percent;

  const slots: DocumentSlot[] = slotOverrides[caseKey] ?? seedSlots(program, selectedCase, documents);
  const docCompleteness = completeness(slots);
  const docRadar = expiryRadar(slots);
  const tracks: AuthorityTrack[] = trackOverrides[caseKey] ?? seedTracks(selectedCase);
  const references: CaseReference[] = referencesByCase[caseKey] ?? (selectedCase?.references ?? []);
  const appointments: Appointment[] = appointmentsByCase[caseKey] ?? [];
  const adrs: AdrRequest[] = adrsByCase[caseKey] ?? [];
  const decision: Decision | undefined = decisionByCase[caseKey];
  const applications: ApplicationRow[] = program && (program.category === 'job_search' || program.category === 'student')
    ? (applicationsByCase[caseKey] ?? seedApplications(program, selectedCase, stageIdx)) : [];
  const appFlow = program?.category === 'student' ? STUDENT_FLOW : JOB_FLOW;

  const normalisedTasks = (selectedCase?.tasks ?? []).map((t: any) => normaliseTask(t, actor));
  const taskQueues = queues(normalisedTasks, String(actor.id));
  const queueIds = taskQueue === 'all' ? null
    : new Set((taskQueue === 'my' ? taskQueues.myTasks : taskQueue === 'overdue' ? taskQueues.overdue : taskQueues.blocked).map((t) => String(t.id)));
  const visibleTasks = (selectedCase?.tasks ?? []).filter((t: any) => !queueIds || queueIds.has(String(t.id)));

  // QA score computed from live case state (was hardcoded 94/100).
  const qa = (() => {
    const totalTasks = normalisedTasks.length;
    const breached = normalisedTasks.filter((t) => slaStatus(t).status === 'breached').length;
    const completed = normalisedTasks.filter((t) => t.status === 'completed').length;
    const progressedTracks = tracks.filter((t, i) => t.status !== PARALLEL_TRACKS[trackFamilyFor(selectedCase?.destination)][i]?.statuses[0]).length;
    try {
      return scoreQa({
        documentation_completeness: docCompleteness.percent / 100,
        checklist_accuracy: program ? 1 : 0.5,
        stage_sla_compliance: totalTasks ? 1 - breached / totalTasks : 1,
        client_communication: totalTasks ? Math.max(0.5, completed / totalTasks) : 0.5,
        authority_data_accuracy: tracks.length ? (progressedTracks + (references.length ? 1 : 0)) / (tracks.length + 1) : 0.5,
        payment_gate: paymentClearedFor(selectedCase) ? 1 : 0,
        file_naming_versioning: documents.length ? documents.filter((d) => d.file_name).length / documents.length : 0.5,
        escalation_handling: totalTasks ? 1 - breached / totalTasks : 1,
      });
    } catch { return { score: 0, grade: 'fail' as const, failedCriteria: [], breakdown: [] }; }
  })();

  // Program-stage gate blockers: unchecked exit criteria + mandatory
  // document completeness + workflow document/payment/QA gates.
  const exitKey = (criterion: string) => `${caseKey}:${currentStage?.key}:${criterion}`;
  const blockers: string[] = (() => {
    if (!program || !currentStage || !selectedCase) return [];
    if (stageIdx >= program.stages.length - 1) return [`Case is at final stage "${currentStage.label}" — nothing to advance to`];
    const list: string[] = [];
    currentStage.exitCriteria.forEach((c) => { if (!exitChecks[exitKey(c)]) list.push(`Exit criterion not met: ${c}`); });
    if (docCompleteness.blocking.length) {
      list.push(`${docCompleteness.blocking.length} mandatory document(s) not verified: ${docCompleteness.blocking.slice(0, 3).map((s) => s.label).join(', ')}${docCompleteness.blocking.length > 3 ? '…' : ''}`);
    }
    const wfProgram = program.code === 'CA-PR' ? 'canada_express_entry' : program.code === 'AU-PR' ? 'australia_189_190' : 'generic';
    const wfStages = stagesFor(wfProgram);
    const wfStage = wfStages[Math.min(wfStages.length - 1, Math.floor((stageIdx / program.stages.length) * wfStages.length))];
    if (wfStage) {
      const wfChecklist = [
        ...slots.map((s) => ({ key: s.templateKey, status: s.status })),
        { key: 'signed_agreement', status: agreements.some((a) => String(a.case_id) === caseKey) ? 'verified' : 'requested' },
        { key: 'passport_bio_page', status: slots.find((s) => s.templateKey === 'passport')?.status ?? 'requested' },
      ];
      const wf = canAdvance(
        { id: caseKey, program: wfProgram, stage: wfStage.key, clientName: selectedCase.client_name, destination: selectedCase.destination, salesOwnerId: selectedCase.sales_owner_role },
        wfChecklist,
        { actor: { id: actor.id, role: actor.role as any }, paymentCleared: paymentClearedFor(selectedCase), qaApproved: qa.score >= 85 },
      );
      wf.blockers
        .filter((b) => /document|payment|QA/i.test(b) && !/unknown/i.test(b))
        .forEach((b) => { if (!list.some((x) => x.includes(b.slice(0, 40)))) list.push(b); });
    }
    return list;
  })();

  const doAdvance = (override: boolean) => {
    if (!program || !currentStage || !selectedCase) return;
    if (override && !overrideReason.trim()) { setAdvanceMsg('Manager override requires a reason.'); return; }
    if (!override && blockers.length) { setAdvanceMsg(`Blocked: ${blockers.length} gate item(s) outstanding.`); return; }
    const nextIdx = Math.min(stageIdx + 1, program.stages.length - 1);
    const nextStage = program.stages[nextIdx];
    // Local only: no cases PATCH endpoint exists in this file yet.
    setProgramStageIdx((p) => ({ ...p, [caseKey]: nextIdx }));
    setCaseDisplay((p) => ({ ...p, [caseKey]: {
      process_stage: processStepForStage(program, nextStage.key) ?? displayProcessStage,
      progress_percent: Math.round(((nextIdx + 1) / program.stages.length) * 100),
    } }));
    setStageHistory((p) => ({ ...p, [caseKey]: [...(p[caseKey] ?? []), {
      from: currentStage.label, to: nextStage.label, at: new Date().toISOString(),
      by: actor.id, overrideReason: override ? overrideReason.trim() : undefined,
    }] }));
    setOverrideReason('');
    setAdvanceMsg(override ? `Advanced to ${nextStage.label} with manager override.` : `Advanced to ${nextStage.label}.`);
  };

  const setSlots = (next: DocumentSlot[]) => setSlotOverrides((p) => ({ ...p, [caseKey]: next }));
  const slotAction = (slot: DocumentSlot, action: 'verify' | 'reject' | 're_request' | 'upload') => {
    try {
      let next = slot;
      if ((action === 'verify' || action === 'reject') && next.status === 'uploaded') {
        next = docTransition(next, 'start_review', actor as any);
      }
      const payload: any = {};
      if (action === 'verify' && next.validityMonths && !next.expiryDate) payload.expiryDate = addMonthsIso(next.validityMonths);
      if (action === 'reject') { payload.reason = rejectReasons[slot.id] ?? 'illegible'; payload.note = rejectNotes[slot.id] ?? undefined; }
      if (action === 'upload') payload.fileName = `${slot.templateKey}.pdf`;
      next = docTransition(next, action, actor as any, payload);
      if (action === 'upload' && next.validityMonths && !next.expiryDate) next = { ...next, expiryDate: addMonthsIso(next.validityMonths) };
      setSlots(slots.map((s) => (s.id === slot.id ? next : s)));
      setSlotMsg(`${slot.label}: ${humanise(next.status)}.`);
      // Persist via the pre-existing documents endpoint where a row exists.
      const apiDocId = (slot as any).apiDocId;
      if (apiDocId && (action === 'verify' || action === 'reject')) {
        handleDocAction(apiDocId, { verified: action === 'verify' });
      }
    } catch (e: any) { setSlotMsg(e?.message ?? String(e)); }
  };

  const authFail = (e: any) => setAuthMsg(e?.message ?? String(e));
  const addRef = () => {
    try {
      const rec = addReference({ id: selectedCase.id, references }, { type: refType, value: refValue });
      setReferencesByCase((p) => ({ ...p, [caseKey]: rec.references }));
      setRefValue(''); setAuthMsg(`Reference ${refType} ${refValue.trim()} added.`);
    } catch (e) { authFail(e); }
  };
  const addAppointment = () => {
    try {
      const appt = createAppointment(
        { id: `appt-${Date.now()}`, caseId: selectedCase.id, type: apptType, scheduledAt: apptWhen || undefined, location: apptLocation || null, by: actor.id },
        appointments,
      );
      setAppointmentsByCase((p) => ({ ...p, [caseKey]: [...appointments, appt] }));
      setApptWhen(''); setApptLocation(''); setAuthMsg(`${humanise(appt.type)} appointment scheduled.`);
    } catch (e) { authFail(e); }
  };
  const appointmentAction = (appt: Appointment, kind: 'complete' | 'cancel') => {
    try {
      const next = kind === 'complete' ? completeAppointment(appt, { by: actor.id }) : cancelAppointment(appt, { by: actor.id });
      setAppointmentsByCase((p) => ({ ...p, [caseKey]: appointments.map((a) => (a.id === appt.id ? next : a)) }));
      setAuthMsg(`${humanise(appt.type)} appointment ${next.status}.`);
    } catch (e) { authFail(e); }
  };
  const addAdr = () => {
    try {
      const adr = createAdr({
        id: `adr-${Date.now()}`, caseId: selectedCase.id,
        requestedItems: adrItems.split(',').map((s) => s.trim()).filter(Boolean),
        deadline: adrDeadline || undefined, by: actor.id,
      });
      setAdrsByCase((p) => ({ ...p, [caseKey]: [...adrs, adr] }));
      setAdrItems(''); setAdrDeadline(''); setAuthMsg('ADR created.');
    } catch (e) { authFail(e); }
  };
  const respondToAdr = (adr: AdrRequest) => {
    try {
      const next = respondAdr(adr, { by: actor.id, note: adrNotes[String(adr.id)] ?? '' });
      setAdrsByCase((p) => ({ ...p, [caseKey]: adrs.map((a) => (a.id === adr.id ? next : a)) }));
      setAuthMsg('ADR responded.');
    } catch (e) { authFail(e); }
  };
  const recordCaseDecision = () => {
    try {
      const rec = recordDecision(
        { id: selectedCase.id, decision: decision ?? null },
        { outcome: decisionOutcome, reasons: decisionReasons.split(',').map((s) => s.trim()).filter(Boolean), by: actor.id },
      );
      setDecisionByCase((p) => ({ ...p, [caseKey]: rec.decision }));
      setDecisionReasons(''); setAuthMsg(`Decision recorded: ${humanise(rec.decision.outcome)}.`);
    } catch (e) { authFail(e); }
  };

  // Handover queue: cases indicating handover/new intake, else first cases.
  const handoverCases = (() => {
    const flagged = cases.filter((c) => /handover|new|intake|won/i.test(String(c.status ?? '')));
    return (flagged.length ? flagged : cases).slice(0, 3);
  })();
  const handoverFor = (c: any): HandoverRecord =>
    handoverOverrides[String(c.id)] ?? createHandover(leadForCase(c, agreements), { by: actor.id });
  const setHandover = (c: any, rec: HandoverRecord) =>
    setHandoverOverrides((p) => ({ ...p, [String(c.id)]: rec }));
  const toggleHandoverGate = (c: any, key: string, done: boolean) => {
    const rec = handoverFor(c);
    const lead = { ...rec.lead, [key]: done };
    const evaluation = evaluateHandover(lead);
    setHandover(c, { ...rec, lead, ready: evaluation.ready, missing: evaluation.missing });
  };
  const handoverAction = (c: any, kind: 'accept' | 'reject') => {
    const key = String(c.id);
    try {
      const rec = kind === 'accept'
        ? acceptHandover(handoverFor(c), { by: actor.id })
        : rejectHandover(handoverFor(c), { by: actor.id, reason: handoverReasons[key] ?? '' });
      setHandover(c, rec);
      setHandoverMsg((p) => ({ ...p, [key]: `Handover ${rec.status}.` }));
    } catch (e: any) { setHandoverMsg((p) => ({ ...p, [key]: e?.message ?? String(e) })); }
  };

  const handleTaskSelect = (t: any, status: string) => {
    const to = TASK_STATUS_MAP[status] ?? 'open';
    const norm = normaliseTask(t, actor);
    if (to === 'completed' && t.required && !(evidenceNotes[String(t.id)] ?? '').trim()) {
      setPendingComplete((p) => ({ ...p, [String(t.id)]: true }));
      setTaskMsg((p) => ({ ...p, [String(t.id)]: 'Evidence note required to complete this required task.' }));
      return;
    }
    try {
      if (norm.status !== to) transitionTask(norm, to, { id: actor.id, role: actor.role as any }, { evidenceNote: evidenceNotes[String(t.id)] });
    } catch (e: any) { setTaskMsg((p) => ({ ...p, [String(t.id)]: e?.message ?? String(e) })); return; }
    setPendingComplete((p) => ({ ...p, [String(t.id)]: false }));
    setTaskMsg((p) => ({ ...p, [String(t.id)]: '' }));
    handleTaskStatus(t.id, status); // pre-existing PATCH endpoint
  };
  const confirmTaskComplete = (t: any) => handleTaskSelect(t, 'Completed');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = async () => {
    const [cRes, dRes, aRes] = await Promise.all([
      apiFetch('/api/cases'),
      apiFetch(`/api/documents?archived=${showArchived ? '1' : '0'}`),
      apiFetch('/api/agreements'),
    ]);
    setCases(cRes.cases || []);
    if (cRes.cases?.length && !selectedCase) setSelectedCase(cRes.cases[0]);
    else if (selectedCase) {
      const updated = (cRes.cases || []).find((x: any) => x.id === selectedCase.id);
      if (updated) setSelectedCase(updated);
    }
    setDocuments(dRes.documents || []);
    setAgreements(aRes.agreements || []);
  };

  useEffect(() => {
    loadAll();
  }, [showArchived]);

  const handleTaskStatus = async (taskId: number, status: string) => {
    await apiFetch(`/api/case-tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    loadAll();
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/documents', {
      method: 'POST',
      body: JSON.stringify({
        case_id: selectedCase?.id || null,
        doc_name: docName,
        doc_category: docCat,
        file_name: fileName || `${docName.replace(/\s+/g, '_')}.pdf`,
        file_size: '1.1 MB',
        mandatory: docMandatory,
      }),
    });
    setDocName('');
    setFileName('');
    loadAll();
  };

  const handleDocAction = async (id: number, patch: Record<string, boolean>) => {
    await apiFetch(`/api/documents/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    loadAll();
  };

  const handleGenerateAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/agreements', {
      method: 'POST',
      body: JSON.stringify({
        case_id: selectedCase?.id || null,
        template_name: `${agCountry} Retainer Agreement`,
        country: agCountry,
        language: agLang,
        client_name: agClient,
        service_opted: agService,
        retainer_amount: Number(agAmount) || 0,
      }),
    });
    setAgClient('');
    loadAll();
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Migration Operations & Document Hub</h2>
          <p className="text-xs text-slate-500">Multi-country visa TMS, mandatory document checklists, secured vault & agreement generator</p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-slate-50">
          <button onClick={() => setTab('cases')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === 'cases' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>
            Cases & TMS ({cases.length})
          </button>
          <button onClick={() => setTab('documents')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === 'documents' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>
            Document Vault ({documents.length})
          </button>
          <button onClick={() => setTab('agreements')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === 'agreements' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>
            Agreements ({agreements.length})
          </button>
        </div>
      </div>

      {/* CASES & TMS */}
      {tab === 'cases' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-2.5">
            {cases.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCase(c)}
                className={`w-full text-left rounded-2xl border p-4 transition cursor-pointer ${
                  selectedCase?.id === c.id
                    ? 'bg-[#0f172a] text-white border-[#0f172a] shadow-md'
                    : 'bg-white border-slate-200 hover:border-blue-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`font-mono text-[11px] font-bold ${selectedCase?.id === c.id ? 'text-amber-300' : 'text-blue-600'}`}>
                    {c.case_code}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${selectedCase?.id === c.id ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-700'}`}>
                    {c.status}
                  </span>
                </div>
                <div className="text-sm font-bold mt-1">{c.client_name}</div>
                <div className={`text-xs mt-0.5 ${selectedCase?.id === c.id ? 'text-slate-300' : 'text-slate-500'}`}>
                  {c.visa_category} • {c.destination}
                </div>
                {c.missingMandatoryCount > 0 && (
                  <div className="mt-2 inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                    <AlertTriangle className="w-3 h-3" /> {c.missingMandatoryCount} mandatory checklist items pending
                  </div>
                )}
              </button>
            ))}

            {/* Sales -> Operations handover queue */}
            {handoverCases.length > 0 && (
              <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-sm space-y-2.5 text-xs">
                <span className={panelTitle}>Handover Queue ({handoverCases.length})</span>
                {handoverCases.map((c) => {
                  const rec = handoverFor(c);
                  const evaluation = evaluateHandover(rec.lead);
                  const key = String(c.id);
                  return (
                    <div key={key} className="rounded-xl bg-slate-50/90 border border-slate-200/80 p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{c.client_name}</span>
                        <span className={rec.status === 'accepted' ? badgeEmerald : rec.status === 'rejected' ? badgeRose : evaluation.ready ? badgeBlue : badgeAmber}>
                          {humanise(rec.status)}{rec.status === 'pending' ? (evaluation.ready ? ' • Ready' : ' • Gates missing') : ''}
                        </span>
                      </div>
                      <div className="text-slate-500">{c.case_code} • {c.visa_category} • {c.destination}</div>
                      <div className="space-y-1">
                        {HANDOVER_CHECKLIST.map((item) => {
                          const done = evaluation.checklist.find((i) => i.key === item.key)?.done;
                          return (
                            <label key={item.key} className="flex items-center gap-2 font-semibold text-slate-700">
                              <input type="checkbox" checked={!!done} disabled={rec.status !== 'pending'} onChange={(e) => toggleHandoverGate(c, item.key, e.target.checked)} />
                              {item.label}
                              {!done && <span className={badgeAmber}>Missing</span>}
                            </label>
                          );
                        })}
                      </div>
                      {rec.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button onClick={() => handoverAction(c, 'accept')} disabled={!canApproveCase} className={navyBtnSm + (!canApproveCase ? disabledCls : '')}>Accept</button>
                          <input value={handoverReasons[key] ?? ''} onChange={(e) => setHandoverReasons((p) => ({ ...p, [key]: e.target.value }))} placeholder="Reject reason" className={inputSm} />
                          <button onClick={() => handoverAction(c, 'reject')} disabled={!canApproveCase} className={navyBtnSm + (!canApproveCase ? disabledCls : '')}>Reject</button>
                        </div>
                      )}
                      {!canApproveCase && rec.status === 'pending' && <span className={badgeAmber}>Operations Manager approval required</span>}
                      {handoverMsg[key] && <div><span className={/not ready|requires/i.test(handoverMsg[key]) ? badgeRose : badgeBlue}>{handoverMsg[key]}</span></div>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-8">
            {selectedCase ? (
              <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="text-xs font-semibold text-blue-600">{selectedCase.case_code} • {selectedCase.destination}</div>
                    <h3 className="text-lg font-bold text-slate-900">{selectedCase.client_name} — {selectedCase.visa_category}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ops Owner: {selectedCase.assigned_ops_role} • Sales Owner: {selectedCase.sales_owner_role} • Retainer: AED {Number(selectedCase.retainer_value).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-emerald-700">{displayProgress}% Overall Case Progress</div>
                  </div>
                </div>

                {/* Multi-step Case Progress Stepper */}
                <div className="overflow-x-auto pb-2">
                  <div className="flex items-center justify-between min-w-[600px] gap-2">
                    {PROCESS_STEPS.map((step, idx) => {
                      const currentIdx = PROCESS_STEPS.indexOf(displayProcessStage);
                      const done = idx <= currentIdx;
                      return (
                        <div key={step} className="flex-1 text-center">
                          <div className={`mx-auto w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${done ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500 border border-slate-300'}`}>
                            {done ? '✓' : idx + 1}
                          </div>
                          <div className="text-[10px] font-semibold text-slate-600 mt-1.5 leading-tight">{step}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Program journey (nested under the 7-step stepper above) */}
                {program && currentStage && (
                  <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 p-3.5 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={panelTitle}>{program.name} Program Journey</span>
                      <span className="flex items-center gap-1.5">
                        <span className={badgeBlue}>{humanise(program.category)}</span>
                        <span className={badgeSlate}>{program.code}</span>
                        <span className={docCompleteness.percent === 100 ? badgeEmerald : badgeAmber}>Documents {docCompleteness.percent}%</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {program.stages.map((s, i) => (
                        <span key={s.key} className={i < stageIdx ? badgeEmerald : i === stageIdx ? 'rounded-full bg-[#0f2247] text-white px-2 py-0.5 text-[10px] font-bold' : badgeSlate}>
                          {i < stageIdx ? '✓ ' : ''}{s.label}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={badgeAmber}>Current: {currentStage.label}</span>
                      <span className={badgeSlate}>SLA {currentStage.slaDays} days</span>
                      <span className="text-slate-500">{currentStage.description}</span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-semibold text-slate-500">Exit criteria</div>
                      {currentStage.exitCriteria.map((criterion) => (
                        <label key={criterion} className="flex items-center gap-2 font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            checked={!!exitChecks[exitKey(criterion)]}
                            onChange={(e) => setExitChecks((p) => ({ ...p, [exitKey(criterion)]: e.target.checked }))}
                          />
                          {criterion}
                        </label>
                      ))}
                    </div>
                    {blockers.length > 0 && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-semibold text-amber-900 space-y-1">
                        <div className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" /> Stage gate blockers</div>
                        {blockers.map((b) => <div key={b}>• {b}</div>)}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => doAdvance(false)}
                        disabled={!canAdvanceCase || stageIdx >= program.stages.length - 1}
                        className={navyBtnSm + ((!canAdvanceCase || stageIdx >= program.stages.length - 1) ? disabledCls : '')}
                      >
                        Advance Program Stage
                      </button>
                      {blockers.length > 0 && canApproveCase && stageIdx < program.stages.length - 1 && (
                        <>
                          <input value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} placeholder="Manager override reason" className={inputSm} />
                          <button onClick={() => doAdvance(true)} className={navyBtnSm}>Override &amp; Advance</button>
                        </>
                      )}
                      {!canAdvanceCase && <span className={badgeAmber}>Role {humanise(actor.role)} cannot advance cases</span>}
                      {advanceMsg && <span className={badgeBlue}>{advanceMsg}</span>}
                    </div>
                    {(stageHistory[caseKey] ?? []).length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-semibold text-slate-500">Stage history</div>
                        {(stageHistory[caseKey] ?? []).map((h: any, i: number) => (
                          <div key={i} className="flex flex-wrap items-center gap-1.5 text-slate-600">
                            <span className={badgeSlate}>{h.from} → {h.to}</span>
                            <span>{fmtDate(h.at)} • {String(h.by)}</span>
                            {h.overrideReason && <span className={badgeAmber}>Override: {h.overrideReason}</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Program-Wise Parallel Trackers & Authority Portal (adapted from Program-Wise Ops & Dossier) */}
                <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px]">
                      {selectedCase.destination} Parallel Processing & Authority Portal
                    </span>
                    <span className={qa.grade === 'pass' ? badgeEmerald : qa.grade === 'review' ? badgeAmber : badgeRose}>
                      QA Score: {Math.round(qa.score)}/100
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {PARALLEL_TRACKS[trackFamilyFor(selectedCase.destination)].map((def, i) => {
                      const track = tracks[i];
                      if (!track) return null;
                      const expiresAt = trackExpiresAt(track);
                      const expired = isTrackExpired(track);
                      return (
                        <div key={def.key} className="space-y-1">
                          <ProgramField
                            label={def.label}
                            options={def.statuses.map((s) => humanise(s))}
                            optionValues={[...def.statuses]}
                            defaultVal={track.status}
                            value={track.status}
                            disabled={!canEditAuthority}
                            onChange={(status) => {
                              try {
                                const next = updateTrack(track, { status, by: actor.id });
                                setTrackOverrides((p) => ({ ...p, [caseKey]: tracks.map((t) => (t.key === track.key ? next : t)) }));
                                setAuthMsg(`${def.label}: ${humanise(status)}.`);
                              } catch (e) { authFail(e); }
                            }}
                          />
                          {expired
                            ? <span className={badgeRose}>Expired{expiresAt ? ` ${fmtDate(expiresAt)}` : ''}</span>
                            : expiresAt
                              ? <span className={badgeBlue}>Expires {fmtDate(expiresAt)}</span>
                              : null}
                        </div>
                      );
                    })}
                  </div>
                  {!canEditAuthority && <span className={badgeAmber}>Role {humanise(actor.role)} can view authority tracks only</span>}

                  {/* Typed authority references */}
                  <div className="space-y-1.5 border-t border-slate-200/80 pt-2.5">
                    <div className={panelTitle}>Authority References</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {references.length === 0 && <span className="text-slate-500">No references recorded.</span>}
                      {references.map((r) => <span key={`${r.type}-${r.value}`} className={badgeBlue}>{r.type}: {r.value}</span>)}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select value={refType} onChange={(e) => setRefType(e.target.value)} className={inputSm}>
                        {['IRCC', 'GWF', 'TRN', 'ICP', 'UKVI', 'ImmiAccount', 'Other'].map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <input value={refValue} onChange={(e) => setRefValue(e.target.value)} placeholder="Reference value" className={inputSm} />
                      <button onClick={addRef} disabled={!canEditAuthority} className={navyBtnSm + (!canEditAuthority ? disabledCls : '')}>Add</button>
                    </div>
                  </div>

                  {/* Appointments */}
                  <div className="space-y-1.5 border-t border-slate-200/80 pt-2.5">
                    <div className={panelTitle}>Appointments</div>
                    {appointments.map((a) => (
                      <div key={String(a.id)} className="flex flex-wrap items-center gap-1.5">
                        <span className={a.status === 'completed' ? badgeEmerald : a.status === 'cancelled' ? badgeRose : badgeAmber}>{humanise(a.type)} • {humanise(a.status)}</span>
                        <span className="text-slate-600">{new Date(a.scheduledAt).toLocaleString()}{a.location ? ` • ${a.location}` : ''}</span>
                        {a.status === 'scheduled' && (
                          <>
                            <button onClick={() => appointmentAction(a, 'complete')} disabled={!canEditAuthority} className={navyBtnSm + (!canEditAuthority ? disabledCls : '')}>Complete</button>
                            <button onClick={() => appointmentAction(a, 'cancel')} disabled={!canEditAuthority} className={navyBtnSm + (!canEditAuthority ? disabledCls : '')}>Cancel</button>
                          </>
                        )}
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select value={apptType} onChange={(e) => setApptType(e.target.value)} className={inputSm}>
                        {APPOINTMENT_TYPES.map((t) => <option key={t} value={t}>{humanise(t)}</option>)}
                      </select>
                      <input type="datetime-local" value={apptWhen} onChange={(e) => setApptWhen(e.target.value)} className={inputSm} />
                      <input value={apptLocation} onChange={(e) => setApptLocation(e.target.value)} placeholder="Location" className={inputSm} />
                      <button onClick={addAppointment} disabled={!canEditAuthority} className={navyBtnSm + (!canEditAuthority ? disabledCls : '')}>Add</button>
                    </div>
                  </div>

                  {/* Additional document requests */}
                  <div className="space-y-1.5 border-t border-slate-200/80 pt-2.5">
                    <div className={panelTitle}>Additional Document Requests (ADR)</div>
                    {adrs.map((adr) => {
                      const st = adrStatus(adr);
                      return (
                        <div key={String(adr.id)} className="flex flex-wrap items-center gap-1.5">
                          <span className={st === 'responded' ? badgeEmerald : st === 'overdue' ? badgeRose : st === 'due_soon' ? badgeAmber : badgeBlue}>{humanise(st)}</span>
                          <span className="text-slate-600">{adr.requestedItems.join(', ')} • due {fmtDate(adr.deadline)}</span>
                          {st !== 'responded' && (
                            <>
                              <input value={adrNotes[String(adr.id)] ?? ''} onChange={(e) => setAdrNotes((p) => ({ ...p, [String(adr.id)]: e.target.value }))} placeholder="Response note" className={inputSm} />
                              <button onClick={() => respondToAdr(adr)} disabled={!canEditAuthority} className={navyBtnSm + (!canEditAuthority ? disabledCls : '')}>Respond</button>
                            </>
                          )}
                        </div>
                      );
                    })}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input value={adrItems} onChange={(e) => setAdrItems(e.target.value)} placeholder="Requested items (comma separated)" className={inputSm} />
                      <input type="date" value={adrDeadline} onChange={(e) => setAdrDeadline(e.target.value)} className={inputSm} />
                      <button onClick={addAdr} disabled={!canEditAuthority} className={navyBtnSm + (!canEditAuthority ? disabledCls : '')}>Create</button>
                    </div>
                  </div>

                  {/* Decision */}
                  <div className="space-y-1.5 border-t border-slate-200/80 pt-2.5">
                    <div className={panelTitle}>Decision</div>
                    {decision ? (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={decision.outcome === 'granted' ? badgeEmerald : badgeRose}>{humanise(decision.outcome)}</span>
                          <span className="text-slate-600">{fmtDate(decision.date)}{decision.reasons.length ? ` • ${decision.reasons.join(', ')}` : ''}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {refusalNextSteps(decision).map((s) => (
                            <span key={s.action} className={s.priority === 'critical' ? badgeRose : badgeAmber}>{s.label} • {s.dueWithinDays}d</span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select value={decisionOutcome} onChange={(e) => setDecisionOutcome(e.target.value)} className={inputSm}>
                          <option value="granted">Granted</option>
                          <option value="refused">Refused</option>
                        </select>
                        <input value={decisionReasons} onChange={(e) => setDecisionReasons(e.target.value)} placeholder={decisionOutcome === 'refused' ? 'Refusal reasons (required, comma separated)' : 'Reasons (optional)'} className={inputSm} />
                        <button onClick={recordCaseDecision} disabled={!canEditAuthority} className={navyBtnSm + (!canEditAuthority ? disabledCls : '')}>Record</button>
                      </div>
                    )}
                  </div>
                  {authMsg && <span className={/already|required|invalid|cannot|must/i.test(authMsg) ? badgeRose : badgeBlue}>{authMsg}</span>}
                </div>

                {/* Job-search / admissions tracker */}
                {program && (program.category === 'job_search' || program.category === 'student') && (
                  <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 p-3.5 space-y-2.5 text-xs">
                    <span className={panelTitle}>{program.category === 'student' ? 'Admissions Tracker' : 'Job Application Tracker'}</span>
                    <div className="space-y-2">
                      {applications.map((row) => (
                        <div key={row.id} className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-800">{row.name}</div>
                            <div className="text-slate-500">{row.role}</div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className={row.statusIdx >= appFlow.length - 1 ? badgeEmerald : row.statusIdx >= 2 ? badgeBlue : badgeAmber}>{appFlow[row.statusIdx]}</span>
                            <button
                              disabled={row.statusIdx >= appFlow.length - 1}
                              onClick={() => setApplicationsByCase((p) => ({ ...p, [caseKey]: applications.map((r) => (r.id === row.id ? { ...r, statusIdx: Math.min(r.statusIdx + 1, appFlow.length - 1) } : r)) }))}
                              className={navyBtnSm + (row.statusIdx >= appFlow.length - 1 ? disabledCls : '')}
                            >
                              Advance
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input value={appName} onChange={(e) => setAppName(e.target.value)} placeholder={program.category === 'student' ? 'University name' : 'Employer name'} className={inputSm} />
                      <input value={appRole} onChange={(e) => setAppRole(e.target.value)} placeholder={program.category === 'student' ? 'Course' : 'Role'} className={inputSm} />
                      <button
                        onClick={() => {
                          if (!appName.trim()) return;
                          setApplicationsByCase((p) => ({ ...p, [caseKey]: [...applications, { id: `app-${Date.now()}`, name: appName.trim(), role: appRole.trim() || '—', statusIdx: 0 }] }));
                          setAppName(''); setAppRole('');
                        }}
                        className={navyBtnSm}
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}

                {/* Missing Mandatory Warning */}
                {selectedCase.missingMandatoryCount > 0 && (
                  <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-semibold text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Warning: {selectedCase.missingMandatoryCount} mandatory document/process items are incomplete for this visa category.</span>
                  </div>
                )}

                {/* TMS Tasks */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5" /> Task Management System (TMS) Checklist
                  </h4>
                  <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-slate-50 mb-3">
                    {([['all', 'All'], ['my', 'My Tasks'], ['overdue', 'Overdue'], ['blocked', 'Blocked']] as const).map(([key, label]) => (
                      <button key={key} onClick={() => setTaskQueue(key)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${taskQueue === key ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>
                        {label} ({key === 'all' ? (selectedCase.tasks || []).length : key === 'my' ? taskQueues.myTasks.length : key === 'overdue' ? taskQueues.overdue.length : taskQueues.blocked.length})
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2.5">
                    {visibleTasks.length === 0 && <div className="text-xs text-slate-500">No tasks in this queue.</div>}
                    {visibleTasks.map((t: any) => {
                      const norm = normaliseTask(t, actor);
                      const sla = slaStatus(norm);
                      const escalation = escalationLevel(norm);
                      return (
                      <div key={t.id} className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">{t.title}</span>
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${t.required ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                              {t.required ? 'REQUIRED' : 'OPTIONAL'}
                            </span>
                            <span className="rounded bg-blue-50 text-blue-700 px-1.5 py-0.5 text-[10px] font-semibold">
                              {t.task_type}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{t.description}</p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <span className="text-[11px] text-slate-500">Assignee: {taskAssigneeLabel(t)} • Due: {taskDueLabel(t)}</span>
                            <span className={sla.status === 'breached' ? badgeRose : sla.status === 'due_soon' ? badgeAmber : badgeEmerald}>
                              SLA {humanise(sla.status)}{escalation !== 'none' ? ` • Escalate: ${humanise(escalation)}` : ''}
                            </span>
                          </div>
                          {pendingComplete[String(t.id)] && (
                            <div className="flex flex-wrap items-center gap-1.5 mt-2">
                              <input
                                value={evidenceNotes[String(t.id)] ?? ''}
                                onChange={(e) => setEvidenceNotes((p) => ({ ...p, [String(t.id)]: e.target.value }))}
                                placeholder="Evidence note (required)"
                                className={inputSm}
                              />
                              <button onClick={() => confirmTaskComplete(t)} className={navyBtnSm}>Confirm Completion</button>
                            </div>
                          )}
                          {taskMsg[String(t.id)] && (
                            <div className="mt-1.5"><span className={badgeAmber}>{taskMsg[String(t.id)]}</span></div>
                          )}
                        </div>
                        <select
                          value={pendingComplete[String(t.id)] ? 'Completed' : t.status}
                          onChange={(e) => handleTaskSelect(t, e.target.value)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold bg-slate-50"
                        >
                          {['Open', 'Started', 'In Progress', 'Waiting Approval', 'Approved', 'On Hold', 'Completed'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white p-8 text-center text-xs text-slate-400">Select a case to view TMS checklist.</div>
            )}
          </div>
        </div>
      )}

      {/* DOCUMENT VAULT */}
      {tab === 'documents' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleUploadDoc} className="lg:col-span-4 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3 text-xs h-fit">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-blue-600" /> Secured Document Upload
            </h3>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Document Title *</label>
              <input required value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="e.g. Police Clearance Certificate" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Category</label>
              <select value={docCat} onChange={(e) => setDocCat(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option>Identity</option>
                <option>Academic</option>
                <option>Employment</option>
                <option>Financial</option>
                <option>Language</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">File Name</label>
              <input value={fileName} onChange={(e) => setFileName(e.target.value)} placeholder="e.g. PCC_Dubai_2026.pdf" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <label className="flex items-center gap-2 font-semibold text-slate-700">
              <input type="checkbox" checked={docMandatory} onChange={(e) => setDocMandatory(e.target.checked)} />
              Mandatory for Visa Filing
            </label>
            <button type="submit" className="w-full rounded-xl bg-[#0f2247] text-white font-semibold py-2 hover:bg-[#163063]">
              Upload to Vault
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-indigo-600" /> Client Document Repository
              </h3>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
                Show Archived
              </label>
            </div>

            {/* Per-program document checklist for the selected case */}
            <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 p-3.5 space-y-2.5 text-xs mb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={panelTitle}>
                  {program ? `${program.name} Document Checklist` : 'Program Document Checklist'}
                  {selectedCase ? ` — ${selectedCase.client_name}` : ''}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className={docCompleteness.percent === 100 ? badgeEmerald : badgeAmber}>
                    Completeness {docCompleteness.percent}% ({docCompleteness.mandatoryVerified}/{docCompleteness.mandatoryTotal} mandatory verified)
                  </span>
                  <span className={docRadar.expired.length ? badgeRose : badgeSlate}>Expired {docRadar.expired.length}</span>
                  <span className={docRadar.within30.length ? badgeAmber : badgeSlate}>Expiring ≤30d {docRadar.within30.length}</span>
                </span>
              </div>
              {!selectedCase || !program ? (
                <span className={badgeAmber}>Select a case in Cases &amp; TMS to see its program checklist.</span>
              ) : (
                <div className="space-y-2">
                  {slots.map((slot) => {
                    const makerChecker = slot.uploadedBy != null && String(slot.uploadedBy) === String(actor.id);
                    const left = daysLeft(slot.expiryDate);
                    const reason = rejectReasons[slot.id] ?? 'illegible';
                    return (
                      <div key={slot.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900">{slot.label}</span>
                            {slot.mandatory ? <span className={badgeRose}>Mandatory</span> : <span className={badgeSlate}>Optional</span>}
                            <span className={slot.status === 'verified' ? badgeEmerald : slot.status === 'rejected' || slot.status === 'expired' ? badgeRose : slot.status === 'under_review' || slot.status === 'uploaded' ? badgeBlue : badgeAmber}>
                              {humanise(slot.status)}
                            </span>
                            {makerChecker && <span className={badgeAmber}>Maker-checker: uploader cannot verify</span>}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-slate-500">
                            <span>{slot.category}{slot.fileName ? ` • ${slot.fileName}` : ''}</span>
                            {slot.expiryDate && (
                              <span className={left != null && left < 0 ? badgeRose : left != null && left <= 30 ? badgeAmber : badgeSlate}>
                                Expires {fmtDate(slot.expiryDate)}{left != null ? ` (${left}d)` : ''}
                              </span>
                            )}
                            {slot.rejectionReason && <span className={badgeRose}>{REJECTION_REASONS[slot.rejectionReason]}</span>}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select value={reason} onChange={(e) => setRejectReasons((p) => ({ ...p, [slot.id]: e.target.value }))} className={inputSm}>
                            {Object.entries(REJECTION_REASONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                          </select>
                          {reason === 'other' && (
                            <input value={rejectNotes[slot.id] ?? ''} onChange={(e) => setRejectNotes((p) => ({ ...p, [slot.id]: e.target.value }))} placeholder="Rejection note" className={inputSm} />
                          )}
                          <button
                            onClick={() => slotAction(slot, 'verify')}
                            disabled={!canVerifyDocs || makerChecker || slot.status === 'verified'}
                            className={navyBtnSm + ((!canVerifyDocs || makerChecker || slot.status === 'verified') ? disabledCls : '')}
                          >
                            Verify
                          </button>
                          <button
                            onClick={() => slotAction(slot, 'reject')}
                            disabled={!canVerifyDocs || makerChecker || slot.status === 'verified' || slot.status === 'rejected'}
                            className={navyBtnSm + ((!canVerifyDocs || makerChecker || slot.status === 'verified' || slot.status === 'rejected') ? disabledCls : '')}
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => slotAction(slot, 're_request')}
                            disabled={slot.status !== 'rejected' && slot.status !== 'expired'}
                            className={navyBtnSm + ((slot.status !== 'rejected' && slot.status !== 'expired') ? disabledCls : '')}
                          >
                            Request Re-upload
                          </button>
                          <button
                            onClick={() => slotAction(slot, 'upload')}
                            disabled={slot.status !== 'requested' && slot.status !== 'rejected'}
                            className={navyBtnSm + ((slot.status !== 'requested' && slot.status !== 'rejected') ? disabledCls : '')}
                          >
                            Simulate Upload
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {!canVerifyDocs && <span className={badgeAmber}>Role {humanise(actor.role)} cannot verify documents</span>}
              {slotMsg && <div><span className={/cannot|requires|illegal|violation|must/i.test(slotMsg) ? badgeRose : badgeBlue}>{slotMsg}</span></div>}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2 pr-3">Document</th>
                    <th className="py-2 pr-3">File & Size</th>
                    <th className="py-2 pr-3">Uploaded By</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {documents.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{d.doc_name}</div>
                        <div className="text-[10px] text-slate-500">{d.doc_category} {d.mandatory ? '• Mandatory' : ''}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600">{d.file_name} ({d.file_size})</td>
                      <td className="py-2.5 pr-3 text-slate-600">{d.uploaded_by_role}</td>
                      <td className="py-2.5 pr-3">
                        {d.verified ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" /> Verified
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-semibold">Pending Review</span>
                        )}
                      </td>
                      <td className="py-2.5 flex items-center gap-2">
                        {!d.verified && (
                          <button onClick={() => handleDocAction(d.id, { verified: true })} disabled={!canVerifyDocs} className={'text-blue-600 font-semibold hover:underline flex items-center gap-0.5' + (!canVerifyDocs ? disabledCls : '')}>
                            <ShieldCheck className="w-3.5 h-3.5" /> Verify
                          </button>
                        )}
                        {!d.verified && (
                          <>
                            <select value={rejectReasons[`api-${d.id}`] ?? 'illegible'} onChange={(e) => setRejectReasons((p) => ({ ...p, [`api-${d.id}`]: e.target.value }))} className={inputSm}>
                              {Object.entries(REJECTION_REASONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                            </select>
                            <button
                              onClick={() => { setSlotMsg(`${d.doc_name} rejected: ${REJECTION_REASONS[(rejectReasons[`api-${d.id}`] ?? 'illegible') as keyof typeof REJECTION_REASONS]}`); handleDocAction(d.id, { verified: false }); }}
                              disabled={!canVerifyDocs}
                              className={'text-blue-600 font-semibold hover:underline flex items-center gap-0.5' + (!canVerifyDocs ? disabledCls : '')}
                            >
                              Reject
                            </button>
                          </>
                        )}
                        <button onClick={() => handleDocAction(d.id, { archived: !d.archived })} className="text-slate-500 hover:text-slate-800 flex items-center gap-0.5">
                          <Archive className="w-3.5 h-3.5" /> {d.archived ? 'Restore' : 'Archive'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* AGREEMENT GENERATOR */}
      {tab === 'agreements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleGenerateAgreement} className="lg:col-span-4 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3 text-xs h-fit">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <FileSignature className="w-4 h-4 text-blue-600" /> Macro Agreement Generator
            </h3>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Client Name *</label>
              <input required value={agClient} onChange={(e) => setAgClient(e.target.value)} placeholder="Client full name" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Country</label>
                <select value={agCountry} onChange={(e) => setAgCountry(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                  <option>Canada</option>
                  <option>Australia</option>
                  <option>United Kingdom</option>
                  <option>Germany</option>
                  <option>UAE</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Language</label>
                <select value={agLang} onChange={(e) => setAgLang(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                  <option>English</option>
                  <option>Arabic</option>
                  <option>Bilingual (EN/AR)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Service Opted *</label>
              <input required value={agService} onChange={(e) => setAgService(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Retainer Amount (AED)</label>
              <input type="number" value={agAmount} onChange={(e) => setAgAmount(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <button type="submit" className="w-full rounded-xl bg-[#0f2247] text-white font-semibold py-2 hover:bg-[#163063]">
              Generate Agreement
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {agreements.map((a) => (
              <div key={a.id} className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{a.template_name} ({a.language})</h4>
                    <p className="text-xs text-slate-500">Generated by {a.generated_by_role} • {new Date(a.created_at).toLocaleDateString()}</p>
                  </div>
                  <span className="rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold">
                    {a.status}
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 space-y-1">
                  <div><strong>Client:</strong> {a.client_name} | <strong>Service:</strong> {a.service_opted}</div>
                  <div><strong>Country:</strong> {a.country} | <strong>Retainer:</strong> AED {Number(a.retainer_amount).toLocaleString()}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const ProgramField: React.FC<{
  label: string; options: string[]; defaultVal: string;
  optionValues?: string[]; value?: string; disabled?: boolean;
  onChange?: (value: string) => void;
}> = ({ label, options, defaultVal, optionValues, value, disabled, onChange }) => {
  const [val, setVal] = useState(defaultVal);
  const current = value ?? val;
  return (
    <div>
      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">{label}</label>
      <select
        value={current}
        disabled={disabled}
        onChange={(e) => { setVal(e.target.value); onChange?.(e.target.value); }}
        className={'w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800' + (disabled ? disabledCls : '')}
      >
        {options.map((o, i) => <option key={o} value={optionValues?.[i] ?? o}>{o}</option>)}
      </select>
    </div>
  );
};
