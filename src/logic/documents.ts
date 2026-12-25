// TGA CRM — Operations document engine (Phase 1)
// TypeScript port of tga-crm-ops-rebuild/src/ops/documents.mjs —
// same data and runtime behaviour, with types added (erasable types only,
// so Node type-stripping can run this file directly).
// Checklist templates per program, document lifecycle state machine with
// maker-checker verification, completeness, expiry radar, reminder escalation.
//
// Design rules carried over from the CRM review:
//  - "Mandatory" comes from the program template, never self-declared by uploader.
//  - Uploader can never verify/reject their own document (maker-checker).
//  - Rejection requires a reason code so the client knows exactly what to fix.
//  - Documents with a validity period cannot be verified without an expiry date,
//    so the expiry radar always has data to work with.
//  - Transitions are immutable: transition() returns a new document object with
//    an appended history entry; the input is never mutated.

import type { Actor, Role } from './permissions.ts';

/** Who a checklist item applies to within the family. */
export type AppliesTo = 'main' | 'spouse' | 'dependent' | 'all';

/** Relation of a family member on a case. */
export type FamilyRelation = 'main' | 'spouse' | 'dependent';

/** One entry in a program's checklist template. */
export interface ChecklistTemplateItem {
  key: string;
  label: string;
  category: string;
  mandatory: boolean;
  /** null = no expiry tracking. */
  validityMonths: number | null;
  attestationRequired: boolean;
  translationRequired: boolean;
  appliesTo: AppliesTo;
}

interface ChecklistItemOptions {
  mandatory?: boolean;
  validityMonths?: number | null;
  attestationRequired?: boolean;
  translationRequired?: boolean;
  appliesTo?: AppliesTo;
}

const item = (
  key: string,
  label: string,
  category: string,
  opts: ChecklistItemOptions = {},
): ChecklistTemplateItem => ({
  key,
  label,
  category,
  mandatory: opts.mandatory ?? true,
  validityMonths: opts.validityMonths ?? null, // null = no expiry tracking
  attestationRequired: opts.attestationRequired ?? false,
  translationRequired: opts.translationRequired ?? false,
  appliesTo: opts.appliesTo ?? 'main', // main | spouse | dependent | all
});

/** The family member a document slot belongs to. */
export interface DocumentMember {
  relation: FamilyRelation;
  /** 0 for main/spouse; 1-based for dependents. */
  index: number;
  name: string | null;
}

/** One entry in a document slot's transition history. */
export interface DocumentHistoryEntry {
  action: DocumentAction | (string & {});
  from: DocumentStatus | (string & {});
  to: DocumentStatus;
  actorId: string | number | null;
  at: string;
  /** Present on 'reject' entries only. */
  reason?: RejectionReason | (string & {});
}

/**
 * A checklist slot: one required document for one family member, carrying
 * its lifecycle state. Extra fields from storage rows are preserved by
 * transition()'s spread, hence the index signature.
 */
export interface DocumentSlot {
  id: string;
  program: Program | (string & {});
  templateKey: string;
  label: string;
  category: string;
  mandatory: boolean;
  validityMonths: number | null;
  attestationRequired: boolean;
  translationRequired: boolean;
  appliesTo: AppliesTo;
  member: DocumentMember;
  status: DocumentStatus;
  requestedAt: string;
  uploadedBy: string | number | null;
  uploadedAt: string | null;
  fileName: string | null;
  version: number;
  verifiedBy: string | number | null;
  verifiedAt: string | null;
  expiryDate: string | null;
  rejectedBy: string | number | null;
  rejectedAt: string | null;
  rejectionReason: RejectionReason | null;
  rejectionNote: string | null;
  history: DocumentHistoryEntry[];
  // Set by later transitions, absent on a freshly built slot:
  reviewStartedBy?: string | number;
  reviewStartedAt?: string;
  expiredAt?: string;
  archivedBy?: string | number | null;
  archivedAt?: string;
  [key: string]: unknown;
}

/** Family composition input for buildChecklist(). */
export interface FamilyInput {
  spouse?: boolean;
  dependents?: number;
  members?: Array<{ relation: FamilyRelation; name?: string }>;
}

export const CHECKLIST_TEMPLATES = {
  canada_express_entry: [
    item('passport', 'Passport (bio page + all stamped pages)', 'identity', { appliesTo: 'all' }),
    item('digital_photo', 'Digital photograph (IRCC spec)', 'identity', { appliesTo: 'all', validityMonths: 6 }),
    item('language_test', 'Language test — IELTS/CELPIP (main applicant)', 'language', { validityMonths: 24 }),
    item('spouse_language_test', 'Language test — spouse (points claim)', 'language', { appliesTo: 'spouse', mandatory: false, validityMonths: 24 }),
    item('eca', 'Educational Credential Assessment (WES/ECA)', 'assessment', { validityMonths: 60 }),
    item('spouse_eca', 'ECA — spouse (points claim)', 'assessment', { appliesTo: 'spouse', mandatory: false, validityMonths: 60 }),
    item('education_credentials', 'Degree certificates & transcripts', 'education', { attestationRequired: true, translationRequired: true }),
    item('employment_reference', 'Employment reference letters (duties, hours, salary)', 'employment'),
    item('proof_of_funds', 'Proof of settlement funds (bank letter + statements)', 'financial', { validityMonths: 3 }),
    item('police_certificate', 'Police clearance certificate (main applicant)', 'police', { validityMonths: 6 }),
    item('spouse_police_certificate', 'Police clearance certificate (spouse)', 'police', { appliesTo: 'spouse', validityMonths: 6 }),
    item('medical_exam', 'Upfront medical examination', 'medical', { appliesTo: 'all', validityMonths: 12 }),
    item('marriage_certificate', 'Marriage certificate', 'civil', { appliesTo: 'spouse', translationRequired: true }),
    item('birth_certificate', 'Birth certificate (dependent)', 'civil', { appliesTo: 'dependent', translationRequired: true }),
    item('national_id', 'National ID / Emirates ID', 'identity', { mandatory: false }),
  ],

  canada_pnp: [
    item('passport', 'Passport (bio page + all stamped pages)', 'identity', { appliesTo: 'all' }),
    item('digital_photo', 'Digital photograph (IRCC spec)', 'identity', { appliesTo: 'all', validityMonths: 6 }),
    item('provincial_nomination', 'Provincial nomination certificate', 'nomination', { validityMonths: 6 }),
    item('language_test', 'Language test — IELTS/CELPIP (main applicant)', 'language', { validityMonths: 24 }),
    item('eca', 'Educational Credential Assessment (WES/ECA)', 'assessment', { validityMonths: 60 }),
    item('education_credentials', 'Degree certificates & transcripts', 'education', { attestationRequired: true, translationRequired: true }),
    item('employment_reference', 'Employment reference letters', 'employment'),
    item('job_offer', 'Job offer / employer support letter (if employer-driven stream)', 'employment', { mandatory: false }),
    item('settlement_plan', 'Settlement plan & intent-to-reside evidence', 'forms'),
    item('proof_of_funds', 'Proof of settlement funds', 'financial', { validityMonths: 3 }),
    item('police_certificate', 'Police clearance certificate (main applicant)', 'police', { validityMonths: 6 }),
    item('spouse_police_certificate', 'Police clearance certificate (spouse)', 'police', { appliesTo: 'spouse', validityMonths: 6 }),
    item('medical_exam', 'Upfront medical examination', 'medical', { appliesTo: 'all', validityMonths: 12 }),
    item('marriage_certificate', 'Marriage certificate', 'civil', { appliesTo: 'spouse', translationRequired: true }),
    item('birth_certificate', 'Birth certificate (dependent)', 'civil', { appliesTo: 'dependent', translationRequired: true }),
  ],

  australia_189_190: [
    item('passport', 'Passport (bio page + all stamped pages)', 'identity', { appliesTo: 'all' }),
    item('skills_assessment', 'Skills assessment (assessing authority outcome)', 'assessment', { validityMonths: 36 }),
    item('english_test', 'English test — IELTS/PTE (main applicant)', 'language', { validityMonths: 36 }),
    item('partner_english', 'Partner English evidence (points claim)', 'language', { appliesTo: 'spouse', mandatory: false, validityMonths: 36 }),
    item('education_credentials', 'Degree certificates & transcripts', 'education', { attestationRequired: true, translationRequired: true }),
    item('employment_evidence', 'Employment evidence (reference, payslips, tax records)', 'employment'),
    item('state_nomination', 'State nomination approval (190 only)', 'nomination', { mandatory: false, validityMonths: 2 }),
    item('police_certificate', 'Police clearance certificate (main applicant)', 'police', { validityMonths: 12 }),
    item('spouse_police_certificate', 'Police clearance certificate (spouse)', 'police', { appliesTo: 'spouse', validityMonths: 12 }),
    item('medical_exam', 'Health examination (HAP ID)', 'medical', { appliesTo: 'all', validityMonths: 12 }),
    item('form_80', 'Form 80 — personal particulars', 'forms', { appliesTo: 'main' }),
    item('spouse_form_80', 'Form 80 — spouse', 'forms', { appliesTo: 'spouse' }),
    item('marriage_certificate', 'Marriage certificate', 'civil', { appliesTo: 'spouse', translationRequired: true }),
    item('birth_certificate', 'Birth certificate (dependent)', 'civil', { appliesTo: 'dependent', translationRequired: true }),
    item('naati_ccl', 'NAATI CCL credential (points claim)', 'language', { mandatory: false, validityMonths: 60 }),
  ],

  uk_skilled_worker: [
    item('passport', 'Passport / travel document', 'identity', { appliesTo: 'all' }),
    item('certificate_of_sponsorship', 'Certificate of Sponsorship (CoS reference)', 'nomination', { validityMonths: 3 }),
    item('english_test', 'English language evidence (SELT / Ecctis)', 'language', { validityMonths: 24 }),
    item('degree_ecctis', 'Degree certificate + Ecctis statement (if applicable)', 'education', { mandatory: false, attestationRequired: true }),
    item('employment_contract', 'Employment contract / job offer letter', 'employment'),
    item('maintenance_funds', 'Maintenance funds evidence (bank statements)', 'financial', { validityMonths: 1 }),
    item('tb_certificate', 'TB test certificate (approved clinic)', 'medical', { appliesTo: 'all', validityMonths: 6 }),
    item('police_certificate', 'Criminal record certificate (main applicant)', 'police', { validityMonths: 6 }),
    item('spouse_police_certificate', 'Criminal record certificate (spouse)', 'police', { appliesTo: 'spouse', mandatory: false, validityMonths: 6 }),
    item('marriage_certificate', 'Marriage certificate', 'civil', { appliesTo: 'spouse', translationRequired: true }),
    item('birth_certificate', 'Birth certificate (dependent)', 'civil', { appliesTo: 'dependent', translationRequired: true }),
    item('previous_uk_visas', 'Previous UK visas / BRP', 'identity', { mandatory: false }),
  ],

  germany_opportunity_card: [
    item('passport', 'Passport (bio page + all stamped pages)', 'identity', { appliesTo: 'main' }),
    item('degree_recognition', 'Degree recognition (anabin / ZAB statement)', 'assessment'),
    item('education_credentials', 'Degree certificates & transcripts', 'education', { attestationRequired: true, translationRequired: true }),
    item('language_certificate', 'Language certificate — German A1 / English B2', 'language', { mandatory: false, validityMonths: 24 }),
    item('blocked_account', 'Blocked account / proof of funds (Sperrkonto)', 'financial', { validityMonths: 6 }),
    item('health_insurance', 'Health insurance cover (Germany)', 'medical', { validityMonths: 12 }),
    item('cv', 'Curriculum vitae (Europass)', 'employment'),
    item('motivation_letter', 'Motivation letter', 'forms'),
    item('employment_evidence', 'Employment evidence (experience points)', 'employment', { mandatory: false }),
    item('birth_certificate', 'Birth certificate', 'civil', { translationRequired: true }),
    item('marriage_certificate', 'Marriage certificate (family reunification, if applicable)', 'civil', { appliesTo: 'spouse', mandatory: false, translationRequired: true, attestationRequired: true }),
    item('passport_photo', 'Biometric passport photographs', 'identity', { validityMonths: 6 }),
  ],

  uae_golden_visa: [
    item('passport', 'Passport copy', 'identity', { appliesTo: 'all' }),
    item('emirates_id', 'Emirates ID (if resident)', 'identity', { appliesTo: 'all', mandatory: false }),
    item('residence_visa', 'Current UAE residence visa (if resident)', 'identity', { appliesTo: 'all', mandatory: false }),
    item('investment_proof', 'Investment proof — property title deed / fund certificate', 'financial'),
    item('bank_statements', 'Bank statements (6 months)', 'financial', { validityMonths: 1 }),
    item('salary_certificate', 'Salary certificate / employment contract', 'employment', { mandatory: false }),
    item('attested_degree', 'Attested degree certificate (MOFA)', 'education', { attestationRequired: true, translationRequired: true }),
    item('medical_fitness', 'Medical fitness certificate (UAE)', 'medical', { appliesTo: 'all', validityMonths: 3 }),
    item('good_conduct', 'Certificate of good conduct (main applicant)', 'police', { validityMonths: 3 }),
    item('spouse_good_conduct', 'Certificate of good conduct (spouse)', 'police', { appliesTo: 'spouse', mandatory: false, validityMonths: 3 }),
    item('health_insurance', 'UAE health insurance', 'medical', { appliesTo: 'all', validityMonths: 12 }),
    item('marriage_certificate', 'Attested marriage certificate', 'civil', { appliesTo: 'spouse', attestationRequired: true, translationRequired: true }),
    item('birth_certificate', 'Attested birth certificate (dependent)', 'civil', { appliesTo: 'dependent', attestationRequired: true, translationRequired: true }),
    item('passport_photo', 'Passport photograph (white background)', 'identity', { appliesTo: 'all', validityMonths: 6 }),
  ],
};

export const REJECTION_REASONS = {
  illegible: 'Scan/photo is illegible — re-upload a clear colour scan',
  expired_document: 'Document has expired — provide a renewed document',
  wrong_document: 'Wrong document uploaded for this slot',
  incomplete_pages: 'Pages missing (e.g. passport stamps, statement pages)',
  name_mismatch: 'Name does not match passport / application',
  not_attested: 'Attestation/legalisation missing',
  translation_missing: 'Certified English translation missing',
  outdated: 'Document too old for authority requirements — provide a recent one',
  damaged: 'Document damaged or altered appearance',
  other: 'Other (note required)',
} as const;

export const DOCUMENT_STATUSES = [
  'requested', 'uploaded', 'under_review', 'verified', 'rejected', 'expired', 'archived',
] as const;

/** Programs with a checklist template. */
export type Program = keyof typeof CHECKLIST_TEMPLATES;

/** Rejection reason codes (keys of REJECTION_REASONS). */
export type RejectionReason = keyof typeof REJECTION_REASONS;

/** Document lifecycle statuses. */
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

/** Lifecycle actions accepted by transition(). */
export type DocumentAction =
  | 'upload' | 'start_review' | 'verify' | 'reject'
  | 'expire' | 're_request' | 'archive';

/** Actor for transition(): a bare user id string, or an Actor (id + role). */
export type TransitionActor = string | Actor | { id: string | number; role?: Role };

/** Payload for transition(); only the fields relevant to the action are read. */
export interface TransitionPayload {
  now?: Date | string;
  asOf?: Date | string;
  fileName?: string | null;
  expiryDate?: Date | string | null;
  reason?: RejectionReason | (string & {});
  note?: string | null;
}

/** Result of completeness(). */
export interface Completeness {
  mandatoryTotal: number;
  mandatoryVerified: number;
  percent: number;
  /** Mandatory slots still awaiting the client (requested / rejected). */
  missing: DocumentSlot[];
  /** Every mandatory slot not verified — a case must not lodge while non-empty. */
  blocking: DocumentSlot[];
}

/** One entry in an expiryRadar() bucket. */
export interface ExpiryRadarEntry {
  document: DocumentSlot;
  expiryDate: string;
  daysLeft: number;
  status: DocumentStatus;
}

/** Result of expiryRadar(); '30'/'60'/'90' alias the within* buckets. */
export interface ExpiryRadar {
  expired: ExpiryRadarEntry[];
  within30: ExpiryRadarEntry[];
  within60: ExpiryRadarEntry[];
  within90: ExpiryRadarEntry[];
  30: ExpiryRadarEntry[];
  60: ExpiryRadarEntry[];
  90: ExpiryRadarEntry[];
}

export type ReminderLevel = 'none' | '3d' | '7d' | '14d';

/** Who a reminder escalates to: the client, or an ops role. */
export type ReminderEscalation = 'client' | Role;

/** Result of reminderSchedule(). */
export interface ReminderSchedule {
  level: ReminderLevel;
  daysWaiting: number;
  escalateTo: ReminderEscalation | null;
  nextReminderAt: string | null;
}

// ---------------------------------------------------------------------------
// Checklist building
// ---------------------------------------------------------------------------

interface NormalisedMember {
  relation: FamilyRelation;
  name?: string;
  index: number;
  slotSuffix: string;
}

/**
 * Build checklist slots for a program + family composition.
 * family: { spouse?: boolean, dependents?: number }
 *         or { members: [{ relation: 'main'|'spouse'|'dependent', name? }] }
 * opts:   { now?: Date|string } — requestedAt stamp (defaults to now)
 * Each slot is a document record in status 'requested'.
 */
export function buildChecklist(
  program: Program | (string & {}),
  family: FamilyInput = {},
  opts: { now?: Date | string } = {},
): DocumentSlot[] {
  const template: ChecklistTemplateItem[] | undefined =
    CHECKLIST_TEMPLATES[program as Program];
  if (!template) {
    throw new Error(
      `Unknown program "${program}". Known programs: ${Object.keys(CHECKLIST_TEMPLATES).join(', ')}`,
    );
  }
  const members = normaliseFamily(family);
  const requestedAt = toISO(opts.now ?? new Date());
  const slots: DocumentSlot[] = [];

  for (const tpl of template) {
    const targets =
      tpl.appliesTo === 'all'
        ? members
        : members.filter((m) => m.relation === tpl.appliesTo);
    for (const member of targets) {
      slots.push({
        id: `${tpl.key}:${member.slotSuffix}`,
        program,
        templateKey: tpl.key,
        label: tpl.label,
        category: tpl.category,
        mandatory: tpl.mandatory,
        validityMonths: tpl.validityMonths,
        attestationRequired: tpl.attestationRequired,
        translationRequired: tpl.translationRequired,
        appliesTo: tpl.appliesTo,
        member: { relation: member.relation, index: member.index, name: member.name ?? null },
        status: 'requested',
        requestedAt,
        uploadedBy: null,
        uploadedAt: null,
        fileName: null,
        version: 0,
        verifiedBy: null,
        verifiedAt: null,
        expiryDate: null,
        rejectedBy: null,
        rejectedAt: null,
        rejectionReason: null,
        rejectionNote: null,
        history: [],
      });
    }
  }
  return slots;
}

function normaliseFamily(family: FamilyInput): NormalisedMember[] {
  if (Array.isArray(family.members) && family.members.length) {
    let dep = 0;
    return family.members.map((m) => {
      if (m.relation === 'dependent') dep += 1;
      return {
        relation: m.relation,
        name: m.name,
        index: m.relation === 'dependent' ? dep : 0,
        slotSuffix: m.relation === 'dependent' ? `dependent_${dep}` : m.relation,
      };
    });
  }
  const members: NormalisedMember[] = [{ relation: 'main', index: 0, slotSuffix: 'main' }];
  if (family.spouse) members.push({ relation: 'spouse', index: 0, slotSuffix: 'spouse' });
  const dependents = family.dependents ?? 0;
  if (!Number.isInteger(dependents) || dependents < 0) {
    throw new Error('family.dependents must be a non-negative integer');
  }
  for (let i = 1; i <= dependents; i += 1) {
    members.push({ relation: 'dependent', index: i, slotSuffix: `dependent_${i}` });
  }
  return members;
}

// ---------------------------------------------------------------------------
// Lifecycle state machine
// ---------------------------------------------------------------------------

const TRANSITIONS: Record<DocumentAction, { from: readonly DocumentStatus[]; to: DocumentStatus }> = {
  upload:       { from: ['requested', 'rejected'], to: 'uploaded' },
  start_review: { from: ['uploaded'], to: 'under_review' },
  verify:       { from: ['under_review'], to: 'verified' },
  reject:       { from: ['under_review'], to: 'rejected' },
  expire:       { from: ['verified'], to: 'expired' },
  re_request:   { from: ['expired', 'rejected'], to: 'requested' },
  archive:      { from: ['requested', 'uploaded', 'under_review', 'verified', 'rejected', 'expired'], to: 'archived' },
};

/**
 * Apply a lifecycle action. Returns a NEW document object (input untouched).
 * actor: user id string or { id, role }.
 * payload: { now?, fileName?, expiryDate?, reason?, note?, asOf? }
 */
export function transition(
  doc: DocumentSlot | null | undefined,
  action: DocumentAction | (string & {}),
  actor?: TransitionActor | null,
  payload: TransitionPayload = {},
): DocumentSlot {
  if (!doc || typeof doc !== 'object') throw new Error('transition: document is required');
  const rule = TRANSITIONS[action as DocumentAction];
  if (!rule) {
    throw new Error(`Unknown document action "${action}". Known actions: ${Object.keys(TRANSITIONS).join(', ')}`);
  }
  if (!rule.from.includes(doc.status)) {
    throw new Error(
      `Illegal transition: cannot "${action}" a document in status "${doc.status}" (allowed from: ${rule.from.join(', ')})`,
    );
  }
  const actorId: string | number | undefined =
    typeof actor === 'string' ? actor : actor?.id;
  const now = toISO(payload.now ?? payload.asOf ?? new Date());
  const next: DocumentSlot = { ...doc, status: rule.to, history: [...(doc.history ?? [])] };

  switch (action) {
    case 'upload': {
      requireActor(actorId, action);
      next.uploadedBy = actorId;
      next.uploadedAt = now;
      next.fileName = payload.fileName ?? doc.fileName ?? null;
      next.version = (doc.version ?? 0) + 1;
      // A re-upload clears the previous rejection so queues show it as fresh work.
      next.rejectedBy = null;
      next.rejectedAt = null;
      next.rejectionReason = null;
      next.rejectionNote = null;
      break;
    }
    case 'start_review': {
      requireActor(actorId, action);
      next.reviewStartedBy = actorId;
      next.reviewStartedAt = now;
      break;
    }
    case 'verify': {
      requireActor(actorId, action);
      assertMakerChecker(doc, actorId, 'verify');
      const expiryDate = payload.expiryDate ?? doc.expiryDate ?? null;
      if (doc.validityMonths != null && !expiryDate) {
        throw new Error(
          `Cannot verify "${doc.templateKey ?? doc.id}": template has validityMonths=${doc.validityMonths}, so expiryDate is required`,
        );
      }
      if (expiryDate) {
        const exp = parseDate(expiryDate, 'expiryDate');
        if (exp.getTime() <= parseDate(now).getTime()) {
          throw new Error(`Cannot verify: expiryDate ${toISO(exp)} is not in the future`);
        }
        next.expiryDate = toISO(exp);
      }
      next.verifiedBy = actorId;
      next.verifiedAt = now;
      break;
    }
    case 'reject': {
      requireActor(actorId, action);
      assertMakerChecker(doc, actorId, 'reject');
      const reason = payload.reason;
      if (!reason || !(reason in REJECTION_REASONS)) {
        throw new Error(
          `Reject requires a reason code from REJECTION_REASONS (${Object.keys(REJECTION_REASONS).join(', ')}); got "${reason ?? ''}"`,
        );
      }
      if (reason === 'other' && !payload.note?.trim()) {
        throw new Error('Reject reason "other" requires a note explaining what the client must fix');
      }
      next.rejectedBy = actorId;
      next.rejectedAt = now;
      next.rejectionReason = reason as RejectionReason;
      next.rejectionNote = payload.note ?? null;
      break;
    }
    case 'expire': {
      if (!doc.expiryDate) throw new Error('Cannot expire: document has no expiryDate');
      if (parseDate(doc.expiryDate).getTime() > parseDate(now).getTime()) {
        throw new Error(`Cannot expire: expiryDate ${doc.expiryDate} has not passed yet`);
      }
      next.expiredAt = now;
      break;
    }
    case 're_request': {
      next.requestedAt = now;
      next.verifiedBy = null;
      next.verifiedAt = null;
      next.expiryDate = null;
      break;
    }
    case 'archive': {
      next.archivedBy = actorId ?? null;
      next.archivedAt = now;
      break;
    }
    default:
      break;
  }

  next.history.push({
    action,
    from: doc.status,
    to: rule.to,
    actorId: actorId ?? null,
    at: now,
    ...(action === 'reject' ? { reason: payload.reason } : {}),
  });
  return next;
}

function requireActor(
  actorId: string | number | undefined,
  action: string,
): asserts actorId is string | number {
  if (!actorId) throw new Error(`Action "${action}" requires an actor (user id)`);
}

function assertMakerChecker(doc: DocumentSlot, actorId: string | number, action: string): void {
  if (doc.uploadedBy && doc.uploadedBy === actorId) {
    throw new Error(
      `Maker-checker violation: uploader "${actorId}" cannot ${action} their own document — a different officer must review it`,
    );
  }
}

// ---------------------------------------------------------------------------
// Completeness
// ---------------------------------------------------------------------------

/**
 * completeness(checklist) -> { mandatoryTotal, mandatoryVerified, percent, missing, blocking }
 * missing  = mandatory slots still awaiting the client (requested / rejected)
 * blocking = every mandatory slot not verified (incl. in-review and expired) —
 *            a case must not lodge while blocking is non-empty.
 * Archived slots are retired (replaced/waived) and excluded from the totals.
 */
export function completeness(
  checklist?: readonly DocumentSlot[] | null,
): Completeness {
  const active = (checklist ?? []).filter((d) => d.status !== 'archived');
  const mandatory = active.filter((d) => d.mandatory);
  const verified = mandatory.filter((d) => d.status === 'verified');
  const missing = mandatory.filter((d) => d.status === 'requested' || d.status === 'rejected');
  const blocking = mandatory.filter((d) => d.status !== 'verified');
  return {
    mandatoryTotal: mandatory.length,
    mandatoryVerified: verified.length,
    percent: mandatory.length === 0 ? 100 : Math.round((verified.length / mandatory.length) * 100),
    missing,
    blocking,
  };
}

// ---------------------------------------------------------------------------
// Expiry radar
// ---------------------------------------------------------------------------

/**
 * expiryRadar(documents, asOfDate, horizonDays=90)
 * Buckets documents carrying an expiryDate into expired / within30 / within60 /
 * within90 (aliases '30'/'60'/'90' point at the same arrays), each entry
 * { document, expiryDate, daysLeft, status }, sorted by daysLeft ascending.
 * Archived documents are ignored.
 */
export function expiryRadar(
  documents?: readonly DocumentSlot[] | null,
  asOfDate: Date | string = new Date(),
  horizonDays = 90,
): ExpiryRadar {
  const asOf = startOfDay(parseDate(asOfDate, 'asOfDate'));
  const buckets: Omit<ExpiryRadar, 30 | 60 | 90> = {
    expired: [], within30: [], within60: [], within90: [],
  };

  for (const doc of documents ?? []) {
    if (!doc.expiryDate || doc.status === 'archived') continue;
    const daysLeft = Math.round((startOfDay(parseDate(doc.expiryDate)).getTime() - asOf.getTime()) / 86_400_000);
    if (daysLeft > horizonDays) continue;
    const entry: ExpiryRadarEntry = { document: doc, expiryDate: doc.expiryDate, daysLeft, status: doc.status };
    if (daysLeft < 0) buckets.expired.push(entry);
    else if (daysLeft <= 30) buckets.within30.push(entry);
    else if (daysLeft <= 60) buckets.within60.push(entry);
    else buckets.within90.push(entry);
  }
  for (const list of Object.values(buckets)) list.sort((a, b) => a.daysLeft - b.daysLeft);
  return { ...buckets, 30: buckets.within30, 60: buckets.within60, 90: buckets.within90 };
}

// ---------------------------------------------------------------------------
// Reminder escalation for documents awaiting the client
// ---------------------------------------------------------------------------

const REMINDER_STEPS: ReadonlyArray<{
  afterDays: number;
  level: Exclude<ReminderLevel, 'none'>;
  escalateTo: ReminderEscalation;
}> = [
  { afterDays: 14, level: '14d', escalateTo: 'operations_manager' },
  { afterDays: 7, level: '7d', escalateTo: 'case_officer' },
  { afterDays: 3, level: '3d', escalateTo: 'client' },
];

/**
 * reminderSchedule(doc, now) — for requested/rejected documents, how hard to chase.
 * Returns { level: 'none'|'3d'|'7d'|'14d', daysWaiting, escalateTo, nextReminderAt }.
 * Documents in any other status return level 'none'.
 */
export function reminderSchedule(
  doc: DocumentSlot | null | undefined,
  now: Date | string = new Date(),
): ReminderSchedule {
  const none: ReminderSchedule = { level: 'none', daysWaiting: 0, escalateTo: null, nextReminderAt: null };
  if (!doc || (doc.status !== 'requested' && doc.status !== 'rejected')) return none;

  const since = doc.status === 'rejected' ? doc.rejectedAt : doc.requestedAt;
  if (!since) return none;

  const nowDate = parseDate(now, 'now');
  const daysWaiting = Math.max(
    0,
    Math.floor((startOfDay(nowDate).getTime() - startOfDay(parseDate(since)).getTime()) / 86_400_000),
  );
  const step = REMINDER_STEPS.find((s) => daysWaiting >= s.afterDays);
  const nextStep = [...REMINDER_STEPS].reverse().find((s) => daysWaiting < s.afterDays);

  return {
    level: step?.level ?? 'none',
    daysWaiting,
    escalateTo: step?.escalateTo ?? null,
    nextReminderAt: nextStep
      ? toISO(new Date(startOfDay(parseDate(since)).getTime() + nextStep.afterDays * 86_400_000))
      : null,
  };
}

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

function parseDate(value: Date | string | number, field = 'date'): Date {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid ${field}: "${value}"`);
  return d;
}
function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
function toISO(value: Date | string | number): string {
  return parseDate(value).toISOString();
}
