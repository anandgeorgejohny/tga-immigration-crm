// TGA CRM — Operations program stage templates + stage gates.
// A stage may only be left when its mandatory checklist documents are
// verified, its required fields are present, and (where flagged) the
// payment gate and QA approval are satisfied. Skipping stages is an
// operations_manager override and must carry a recorded reason.
//
// TypeScript port of src/ops/workflow.mjs (tga-crm-ops-rebuild);
// behaviour and data unchanged, types added.

import { can } from './permissions.ts';
import type { Actor, Role } from './permissions.ts';

export interface AutoTaskDef {
  title: string;
  type: string;
  assigneeRole: Role;
  dueInDays: number;
  required: boolean;
}

export interface ProgramStage {
  key: string;
  label: string;
  slaDays: number;
  requiredDocuments: string[];
  requiredFields: string[];
  requiresPaymentGate?: boolean;
  requiresQaApproval?: boolean;
  autoTasks: AutoTaskDef[];
}

export type ProgramKey =
  | 'canada_express_entry'
  | 'australia_189_190'
  | 'uk_skilled_worker'
  | 'uae_golden_visa'
  | 'generic';

export interface ChecklistItem {
  key?: string;
  checklistKey?: string;
  documentKey?: string;
  status?: string;
  state?: string;
  verified?: boolean;
  [key: string]: unknown;
}

// Checklist shapes accepted (see checklistStatus): array of items OR
// object map key -> status string | boolean | item.
export type Checklist =
  | readonly (ChecklistItem | null | undefined)[]
  | Record<string, unknown>
  | null
  | undefined;

export interface StageHistoryEntry {
  from: string;
  to: string;
  at: string;
  by: string | number;
  overrideReason?: string;
  overriddenBlockers?: string[];
  [key: string]: unknown;
}

// Open-ended case record: known fields typed, anything else allowed
// (requiredFields are looked up dynamically by name).
export interface CaseRecord {
  id?: string;
  program?: string;
  stage?: string;
  currentStage?: string;
  stageKey?: string;
  status?: string;
  stageEnteredAt?: string;
  stageHistory?: StageHistoryEntry[];
  checklist?: Checklist;
  fields?: Record<string, unknown>;
  data?: Record<string, unknown>;
  paymentCleared?: boolean;
  paymentGateCleared?: boolean;
  qaApproved?: boolean;
  assignedOfficerId?: string | null;
  assigneeId?: string | null;
  assigned_to?: string | null;
  caseOfficerId?: string | null;
  [key: string]: unknown;
}

export type WorkflowActor = Actor & { username?: string };

export interface AdvanceContext {
  targetStage?: string;
  to?: string;
  actor?: WorkflowActor | null;
  overrideReason?: string;
  paymentCleared?: boolean;
  qaApproved?: boolean;
  fields?: Record<string, unknown>;
  checklist?: Checklist;
  now?: Date | string | number;
}

export interface AdvanceResult {
  ok: boolean;
  blockers: string[];
  from: string | null;
  to: string | null;
  overriddenBlockers?: string[];
}

// Error thrown by advanceStage, carrying the blocker list.
export interface AdvanceError extends Error {
  blockers: string[];
}

const T = (
  title: string,
  type: string,
  assigneeRole: Role,
  dueInDays: number,
  required = true,
): AutoTaskDef => ({ title, type, assigneeRole, dueInDays, required });

export const PROGRAM_STAGES: Record<ProgramKey, ProgramStage[]> = {
  canada_express_entry: [
    { key: 'intake_handover', label: 'Intake & Handover', slaDays: 2,
      requiredDocuments: ['signed_agreement', 'passport_bio_page'],
      requiredFields: ['clientName', 'destination', 'salesOwnerId'],
      autoTasks: [T('Verify handover checklist', 'handover', 'operations_manager', 1),
                  T('Create case file & checklist', 'setup', 'case_officer', 1)] },
    { key: 'profile_assessment', label: 'ECA & Language Assessment', slaDays: 45,
      requiredDocuments: ['eca_report', 'language_test_result', 'education_certificates'],
      requiredFields: ['crsScore'],
      autoTasks: [T('Track ECA (WES) progress', 'authority', 'case_officer', 30),
                  T('Verify language test validity', 'verification', 'documentation_officer', 7)] },
    { key: 'express_entry_profile', label: 'Express Entry Profile', slaDays: 7,
      requiredDocuments: ['employment_reference_letters', 'proof_of_funds'],
      requiredFields: ['expressEntryProfileNumber', 'profileExpiryDate'],
      autoTasks: [T('Create EE profile', 'lodgement', 'case_officer', 3),
                  T('Verify proof of funds', 'verification', 'documentation_officer', 5)] },
    { key: 'ita_received', label: 'ITA Received', slaDays: 60,
      requiredDocuments: ['invitation_to_apply'],
      requiredFields: ['itaDate', 'itaDeadline'],
      autoTasks: [T('Confirm ITA deadline with client', 'client_comms', 'case_officer', 2)] },
    { key: 'document_collection', label: 'Document Collection', slaDays: 30,
      requiredDocuments: ['police_clearance_certificates', 'medical_exam', 'digital_photo', 'proof_of_funds'],
      requiredFields: [],
      autoTasks: [T('Chase outstanding documents', 'client_comms', 'documentation_officer', 14),
                  T('QA review of full file', 'qa', 'operations_manager', 25)] },
    { key: 'application_lodged', label: 'Application Lodged (e-APR)', slaDays: 5,
      requiredDocuments: [],
      requiredFields: ['applicationReferenceNumber', 'lodgementDate'],
      requiresPaymentGate: true, requiresQaApproval: true,
      autoTasks: [T('Submit e-APR & record AOR', 'lodgement', 'case_officer', 2)] },
    { key: 'biometrics_medical', label: 'Biometrics & Medical', slaDays: 30,
      requiredDocuments: ['biometrics_confirmation'],
      requiredFields: ['biometricsDate'],
      autoTasks: [T('Book biometrics appointment', 'appointment', 'case_officer', 7)] },
    { key: 'decision', label: 'Decision', slaDays: 180,
      requiredDocuments: [],
      requiredFields: ['decision', 'decisionDate'],
      autoTasks: [T('Record decision & notify client', 'client_comms', 'case_officer', 2)] },
  ],

  australia_189_190: [
    { key: 'intake_handover', label: 'Intake & Handover', slaDays: 2,
      requiredDocuments: ['signed_agreement', 'passport_bio_page'],
      requiredFields: ['clientName', 'destination', 'salesOwnerId'],
      autoTasks: [T('Verify handover checklist', 'handover', 'operations_manager', 1),
                  T('Create case file & checklist', 'setup', 'case_officer', 1)] },
    { key: 'skills_assessment', label: 'Skills Assessment', slaDays: 90,
      requiredDocuments: ['skills_assessment_outcome', 'language_test_result', 'education_certificates'],
      requiredFields: ['anzscoCode', 'pointsScore'],
      autoTasks: [T('Lodge skills assessment', 'authority', 'case_officer', 14),
                  T('Verify employment evidence', 'verification', 'documentation_officer', 21)] },
    { key: 'eoi_submitted', label: 'EOI Submitted (SkillSelect)', slaDays: 14,
      requiredDocuments: [],
      requiredFields: ['eoiReference', 'eoiDate'],
      autoTasks: [T('Submit EOI in SkillSelect', 'lodgement', 'case_officer', 5)] },
    { key: 'invitation_received', label: 'Invitation Received', slaDays: 60,
      requiredDocuments: ['invitation_letter'],
      requiredFields: ['invitationDate', 'invitationDeadline'],
      autoTasks: [T('Confirm invitation deadline with client', 'client_comms', 'case_officer', 2)] },
    { key: 'document_collection', label: 'Document Collection', slaDays: 30,
      requiredDocuments: ['police_clearance_certificates', 'form_80', 'proof_of_funds'],
      requiredFields: [],
      autoTasks: [T('Chase outstanding documents', 'client_comms', 'documentation_officer', 14),
                  T('QA review of full file', 'qa', 'operations_manager', 25)] },
    { key: 'visa_lodged', label: 'Visa Application Lodged', slaDays: 5,
      requiredDocuments: [],
      requiredFields: ['trnReference', 'lodgementDate'],
      requiresPaymentGate: true, requiresQaApproval: true,
      autoTasks: [T('Lodge visa application in ImmiAccount', 'lodgement', 'case_officer', 2)] },
    { key: 'health_checks', label: 'Health Checks', slaDays: 30,
      requiredDocuments: ['medical_exam'],
      requiredFields: ['hapId'],
      autoTasks: [T('Book panel physician medical', 'appointment', 'case_officer', 7)] },
    { key: 'decision', label: 'Decision', slaDays: 270,
      requiredDocuments: [],
      requiredFields: ['decision', 'decisionDate'],
      autoTasks: [T('Record decision & notify client', 'client_comms', 'case_officer', 2)] },
  ],

  uk_skilled_worker: [
    { key: 'intake_handover', label: 'Intake & Handover', slaDays: 2,
      requiredDocuments: ['signed_agreement', 'passport_bio_page'],
      requiredFields: ['clientName', 'destination', 'salesOwnerId'],
      autoTasks: [T('Verify handover checklist', 'handover', 'operations_manager', 1),
                  T('Create case file & checklist', 'setup', 'case_officer', 1)] },
    { key: 'cos_awaited', label: 'Certificate of Sponsorship', slaDays: 30,
      requiredDocuments: ['certificate_of_sponsorship'],
      requiredFields: ['sponsorName', 'jobTitle', 'salaryGbp'],
      autoTasks: [T('Chase sponsor for CoS', 'authority', 'case_officer', 14)] },
    { key: 'document_collection', label: 'Document Collection', slaDays: 21,
      requiredDocuments: ['english_language_evidence', 'tb_test_certificate', 'bank_statements'],
      requiredFields: [],
      autoTasks: [T('Chase outstanding documents', 'client_comms', 'documentation_officer', 10),
                  T('QA review of full file', 'qa', 'operations_manager', 18)] },
    { key: 'application_submitted', label: 'Application Submitted', slaDays: 5,
      requiredDocuments: [],
      requiredFields: ['gwfReference', 'ihsReference', 'submissionDate'],
      requiresPaymentGate: true, requiresQaApproval: true,
      autoTasks: [T('Submit UKVI application & pay IHS', 'lodgement', 'case_officer', 2)] },
    { key: 'biometrics', label: 'Biometrics (VFS)', slaDays: 21,
      requiredDocuments: ['biometrics_confirmation'],
      requiredFields: ['biometricsDate', 'vfsCentre'],
      autoTasks: [T('Book VFS biometrics appointment', 'appointment', 'case_officer', 5)] },
    { key: 'decision', label: 'Decision', slaDays: 60,
      requiredDocuments: [],
      requiredFields: ['decision', 'decisionDate'],
      autoTasks: [T('Record decision & notify client', 'client_comms', 'case_officer', 2)] },
  ],

  uae_golden_visa: [
    { key: 'intake_handover', label: 'Intake & Handover', slaDays: 2,
      requiredDocuments: ['signed_agreement', 'passport_bio_page', 'emirates_id'],
      requiredFields: ['clientName', 'destination', 'salesOwnerId'],
      autoTasks: [T('Verify handover checklist', 'handover', 'operations_manager', 1),
                  T('Create case file & checklist', 'setup', 'case_officer', 1)] },
    { key: 'eligibility_assessment', label: 'Eligibility Assessment', slaDays: 10,
      requiredDocuments: ['salary_certificate', 'education_certificates'],
      requiredFields: ['goldenVisaCategory'],
      autoTasks: [T('Confirm Golden Visa category & criteria', 'assessment', 'case_officer', 5),
                  T('Verify eligibility evidence', 'verification', 'documentation_officer', 7)] },
    { key: 'document_collection', label: 'Document Collection', slaDays: 21,
      requiredDocuments: ['attested_degree', 'employment_contract', 'bank_statements'],
      requiredFields: [],
      autoTasks: [T('Chase outstanding documents', 'client_comms', 'documentation_officer', 10),
                  T('QA review of full file', 'qa', 'operations_manager', 18)] },
    { key: 'nomination_approval', label: 'Nomination / ICP Approval', slaDays: 30,
      requiredDocuments: ['nomination_approval'],
      requiredFields: ['icpReference'],
      requiresPaymentGate: true, requiresQaApproval: true,
      autoTasks: [T('Submit nomination via ICP/GDRFA', 'lodgement', 'case_officer', 3)] },
    { key: 'medical_emirates_id', label: 'Medical & Emirates ID', slaDays: 21,
      requiredDocuments: ['medical_fitness_certificate'],
      requiredFields: ['medicalDate'],
      autoTasks: [T('Book medical fitness test', 'appointment', 'case_officer', 5)] },
    { key: 'visa_issuance', label: 'Visa Issuance', slaDays: 14,
      requiredDocuments: ['golden_visa_copy'],
      requiredFields: ['visaNumber', 'visaExpiryDate'],
      autoTasks: [T('Collect visa & notify client', 'client_comms', 'case_officer', 2)] },
  ],

  generic: [
    { key: 'intake_handover', label: 'Intake & Handover', slaDays: 2,
      requiredDocuments: ['signed_agreement', 'passport_bio_page'],
      requiredFields: ['clientName', 'destination'],
      autoTasks: [T('Verify handover checklist', 'handover', 'operations_manager', 1),
                  T('Create case file & checklist', 'setup', 'case_officer', 1)] },
    { key: 'document_collection', label: 'Document Collection', slaDays: 30,
      requiredDocuments: ['police_clearance_certificates'],
      requiredFields: [],
      autoTasks: [T('Chase outstanding documents', 'client_comms', 'documentation_officer', 14),
                  T('QA review of full file', 'qa', 'operations_manager', 25)] },
    { key: 'application_lodged', label: 'Application Lodged', slaDays: 5,
      requiredDocuments: [],
      requiredFields: ['applicationReferenceNumber', 'lodgementDate'],
      requiresPaymentGate: true, requiresQaApproval: true,
      autoTasks: [T('Lodge application & record reference', 'lodgement', 'case_officer', 2)] },
    { key: 'decision', label: 'Decision', slaDays: 180,
      requiredDocuments: [],
      requiredFields: ['decision', 'decisionDate'],
      autoTasks: [T('Record decision & notify client', 'client_comms', 'case_officer', 2)] },
  ],
};

export function stagesFor(program: string | null | undefined): ProgramStage[] {
  return (
    (program
      ? (PROGRAM_STAGES as Record<string, ProgramStage[] | undefined>)[program]
      : undefined) ?? PROGRAM_STAGES.generic
  );
}
export function stageDef(
  program: string | null | undefined,
  stageKey: string | null | undefined,
): ProgramStage | null {
  return stagesFor(program).find(s => s.key === stageKey) ?? null;
}
export function nextStageKey(
  program: string | null | undefined,
  stageKey: string | null | undefined,
): string | null {
  const stages = stagesFor(program);
  const i = stages.findIndex(s => s.key === stageKey);
  return i >= 0 && i < stages.length - 1 ? stages[i + 1]?.key ?? null : null;
}

// Normalise checklist shapes: array of {key|checklistKey|documentKey,
// status|state, verified} OR object map key -> status string | boolean | item.
function checklistStatus(checklist: Checklist, key: string): string | null {
  if (!checklist) return null;
  if (Array.isArray(checklist)) {
    const item = checklist.find(
      i => i != null && (i.key === key || i.checklistKey === key || i.documentKey === key),
    );
    if (!item) return null;
    if (item.verified === true) return 'verified';
    return String(item.status ?? item.state ?? '').toLowerCase() || null;
  }
  const v: unknown = checklist[key];
  if (v === undefined) return null;
  if (v === true) return 'verified';
  if (typeof v === 'string') return v.toLowerCase();
  if (v && typeof v === 'object') {
    const item = v as ChecklistItem;
    if (item.verified === true) return 'verified';
    return String(item.status ?? item.state ?? '').toLowerCase() || null;
  }
  return null;
}

const present = (v: unknown): boolean =>
  v !== undefined && v !== null && v !== '' &&
  !(Array.isArray(v) && v.length === 0);

function fieldValue(caseRecord: CaseRecord, context: AdvanceContext, field: string): unknown {
  if (context?.fields && field in context.fields) return context.fields[field];
  if (field in (caseRecord ?? {})) return caseRecord[field];
  return caseRecord?.fields?.[field] ?? caseRecord?.data?.[field];
}

// canAdvance(caseRecord, checklist, context)
// context: { targetStage?, actor?, overrideReason?, paymentCleared?,
//            qaApproved?, fields? }
// Returns { ok, blockers[], from, to }. Blockers are human-readable and
// name the exact missing document/field/gate.
export function canAdvance(
  caseRecord: CaseRecord,
  checklist: Checklist,
  context: AdvanceContext = {},
): AdvanceResult {
  const blockers: string[] = [];
  const program = caseRecord?.program;
  const stages = stagesFor(program);
  const from = caseRecord?.stage ?? caseRecord?.currentStage ?? caseRecord?.stageKey;
  const fromIdx = stages.findIndex(s => s.key === from);
  if (fromIdx === -1) {
    return { ok: false, from: from ?? null, to: null,
             blockers: [`Unknown current stage "${from}" for program "${program ?? 'generic'}"`] };
  }
  const current = stages[fromIdx] as ProgramStage;
  const to = context.targetStage ?? context.to ?? nextStageKey(program, from);
  if (!to) {
    return { ok: false, from: from ?? null, to: null,
             blockers: [`Case is at final stage "${current.label}" — nothing to advance to`] };
  }
  const toIdx = stages.findIndex(s => s.key === to);
  if (toIdx === -1) blockers.push(`Unknown target stage "${to}" for program "${program ?? 'generic'}"`);
  if (toIdx === fromIdx) blockers.push(`Case is already at stage "${current.label}"`);

  const actor = context.actor;
  if (actor?.role && !can(actor.role, 'cases', 'edit')) {
    blockers.push(`Role "${actor.role}" cannot edit cases / transition stages`);
  }

  const isSkipOrRegress = toIdx !== -1 && toIdx !== fromIdx + 1;
  const overrideValid = actor?.role === 'operations_manager' &&
    typeof context.overrideReason === 'string' && context.overrideReason.trim().length > 0;
  if (isSkipOrRegress && !overrideValid) {
    blockers.push(
      `Skipping/regressing stages (${from} -> ${to}) requires operations_manager with an overrideReason`);
  }
  // A valid manager override bypasses document/field/gate blockers too;
  // the bypassed blockers are still computed and returned for the record.
  const gateBlockers: string[] = [];
  for (const docKey of current.requiredDocuments ?? []) {
    const status = checklistStatus(checklist, docKey);
    if (status !== 'verified') {
      gateBlockers.push(
        `Mandatory document "${docKey}" for stage "${current.label}" is ${status ?? 'missing'} (must be verified)`);
    }
  }
  for (const field of current.requiredFields ?? []) {
    if (!present(fieldValue(caseRecord, context, field))) {
      gateBlockers.push(`Required field "${field}" for stage "${current.label}" is missing`);
    }
  }
  // Payment/QA gates apply when leaving a stage flagged for them, and
  // when entering a lodgement stage flagged for them.
  const target = toIdx >= 0 ? stages[toIdx] ?? null : null;
  const needsPayment = current.requiresPaymentGate || target?.requiresPaymentGate;
  const needsQa = current.requiresQaApproval || target?.requiresQaApproval;
  const paymentCleared = context.paymentCleared ??
    caseRecord.paymentCleared ?? caseRecord.paymentGateCleared;
  const qaApproved = context.qaApproved ?? caseRecord.qaApproved;
  if (needsPayment && paymentCleared !== true) {
    gateBlockers.push('Payment gate not cleared — finance must confirm payment before lodgement');
  }
  if (needsQa && qaApproved !== true) {
    gateBlockers.push('QA approval missing — operations_manager QA review required before lodgement');
  }

  if (!(overrideValid && (isSkipOrRegress || context.overrideReason))) {
    blockers.push(...gateBlockers);
  }
  return { ok: blockers.length === 0, blockers, from: from ?? null, to,
           overriddenBlockers: overrideValid ? gateBlockers : [] };
}

// advanceStage(caseRecord, actor, context) -> NEW case record (input not
// mutated) with stageHistory entry {from,to,at,by,overrideReason?,
// overriddenBlockers?}. Throws Error listing blockers when gates fail.
// context: { targetStage?, checklist?, overrideReason?, paymentCleared?,
//            qaApproved?, fields?, now? }
export function advanceStage(
  caseRecord: CaseRecord,
  actor: WorkflowActor | null | undefined,
  context: AdvanceContext = {},
): CaseRecord {
  const checklist = context.checklist ?? caseRecord.checklist ?? [];
  const result = canAdvance(caseRecord, checklist, { ...context, actor: actor ?? undefined });
  if (!result.ok || !result.from || !result.to) {
    const err = new Error(
      `Cannot advance case ${caseRecord.id ?? ''} from ${result.from} to ${result.to ?? '?'}: ` +
      result.blockers.join('; ')) as AdvanceError;
    err.blockers = result.blockers;
    throw err;
  }
  const at = (context.now ? new Date(context.now) : new Date()).toISOString();
  const entry: StageHistoryEntry = { from: result.from, to: result.to, at,
                  by: actor?.id ?? actor?.username ?? actor?.role ?? 'unknown' };
  if (context.overrideReason) {
    entry.overrideReason = context.overrideReason;
    entry.overriddenBlockers = result.overriddenBlockers;
  }
  return {
    ...caseRecord,
    ...(context.fields ? { fields: { ...(caseRecord.fields ?? {}), ...context.fields } } : {}),
    stage: result.to,
    stageEnteredAt: at,
    stageHistory: [...(caseRecord.stageHistory ?? []), entry],
  };
}
