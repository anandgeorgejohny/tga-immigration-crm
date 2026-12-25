// TGA CRM — Sales -> Operations handover + QA (Operations core, Phase 1)
// TypeScript port of src/ops/handover.mjs (tga-crm-ops-rebuild); behaviour
// and data are unchanged, types are erasable-only.
//
// The old system auto-created a case on Won with a single "Operations
// Handover Verification" task and a hardcoded QA score of 94/100.
// Here handover is a gated checklist the operations manager accepts or
// rejects with reasons, and QA is a weighted, sampled review.
//
// Permission contract (see permissions.ts): operations_manager approves
// handover (cases: approve, branch scope); QA sampling/scoring is an
// operations_manager / compliance_officer activity. Enforcement lives
// in the API layer; these functions are pure domain logic.

// ------------------------------------------------------------------ types

/** Opaque record id (numeric in the DB, string in some API payloads). */
export type RecordId = string | number;

/** Who performed an action: a user id / username, never a full Actor. */
export type ActorRef = string | number | null;

/** Anything `new Date(...)` accepts, plus null/undefined for "now". */
export type DateInput = Date | string | number | null | undefined;

export type HandoverChecklistKey =
  | 'agreement_signed'
  | 'payment_cleared_or_plan'
  | 'kyc_complete'
  | 'documents_received'
  | 'client_brief';

export interface HandoverChecklistItemDef {
  key: HandoverChecklistKey;
  label: string;
  description: string;
}

export interface HandoverChecklistEntry {
  key: HandoverChecklistKey;
  label: string;
  done: boolean;
}

/**
 * Open-ended lead record: checklist state may arrive in any of the shapes
 * itemDone() recognises (nested handover maps, snake/camel booleans, or
 * status fields), so only the id fields are typed precisely.
 */
export interface LeadRecord {
  id?: RecordId | null;
  leadId?: RecordId | null;
  handover?: Record<string, unknown> | null;
  handoverChecklist?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface HandoverEvaluation {
  ready: boolean;
  missing: HandoverChecklistKey[];
  completed: HandoverChecklistKey[];
  checklist: HandoverChecklistEntry[];
}

export type HandoverStatus = 'pending' | 'accepted' | 'rejected';

export interface HandoverHistoryEntry {
  status: string;
  at: string;
  by: ActorRef;
  note: string | null;
  [key: string]: unknown;
}

export interface HandoverRecord {
  leadId: RecordId | null;
  lead: LeadRecord;
  status: HandoverStatus;
  ready: boolean;
  missing: HandoverChecklistKey[];
  history: HandoverHistoryEntry[];
  acceptedAt?: string;
  acceptedBy?: ActorRef;
  rejectedAt?: string;
  rejectedBy?: ActorRef;
  rejectionReason?: string;
  [key: string]: unknown;
}

export interface CreateHandoverOptions {
  by?: ActorRef;
  at?: DateInput;
}

export interface AcceptHandoverOptions {
  by?: ActorRef;
  at?: DateInput;
  note?: string | null;
}

export interface RejectHandoverOptions {
  by?: ActorRef;
  at?: DateInput;
  reason?: string | null;
}

export interface QaCriterion {
  key: string;
  label: string;
  weight: number;
  critical: boolean;
}

export type QaGrade = 'pass' | 'review' | 'fail';

/** boolean, fraction 0..1, or { score: 0..1 }; missing/null scores 0. */
export type QaAnswer = boolean | number | { score: number } | null | undefined;

export interface QaBreakdownEntry {
  key: string;
  weight: number;
  fraction: number;
  points: number;
}

export interface QaResult {
  score: number;
  grade: QaGrade;
  failedCriteria: string[];
  breakdown: QaBreakdownEntry[];
}

// --------------------------------------------------------------- handover

export const HANDOVER_CHECKLIST: readonly HandoverChecklistItemDef[] = Object.freeze([
  { key: 'agreement_signed', label: 'Retainer agreement signed',
    description: 'Signed agreement on file, version recorded' },
  { key: 'payment_cleared_or_plan', label: 'Payment cleared or instalment plan active',
    description: 'First payment received, or approved instalment plan with first instalment paid' },
  { key: 'kyc_complete', label: 'KYC complete',
    description: 'Identity verified, AML screening done, consent captured' },
  { key: 'documents_received', label: 'Initial documents received',
    description: 'Passport, photo, and program-critical documents received from client' },
  { key: 'client_brief', label: 'Client brief handed over',
    description: 'Sales notes, expectations set, promises made, risks flagged' },
]);

// A checklist item counts as done when explicitly true in any of the
// shapes the lead record may carry: lead.handover[key],
// lead.handoverChecklist[key], lead[key], or a recognised status field.
const STATUS_ALIASES: Record<
  HandoverChecklistKey,
  ReadonlyArray<readonly [string, ReadonlyArray<string | true>]>
> = {
  agreement_signed: [['agreementStatus', ['signed', 'active']], ['agreement_signed', [true]]],
  payment_cleared_or_plan: [[
    'paymentStatus', ['paid', 'cleared', 'plan_active', 'instalment_plan', 'installment_plan'],
  ]],
  kyc_complete: [['kycStatus', ['complete', 'completed', 'verified']]],
  documents_received: [['documentsStatus', ['received', 'complete', 'completed']]],
  client_brief: [['clientBriefStatus', ['provided', 'complete', 'completed']]],
};

const CAMEL: Record<HandoverChecklistKey, string> = {
  agreement_signed: 'agreementSigned',
  payment_cleared_or_plan: 'paymentClearedOrPlan',
  kyc_complete: 'kycComplete',
  documents_received: 'documentsReceived',
  client_brief: 'clientBrief',
};

function itemDone(lead: LeadRecord, key: HandoverChecklistKey): boolean {
  if (lead.handover?.[key] === true) return true;
  if (lead.handoverChecklist?.[key] === true) return true;
  if (lead[key] === true) return true;
  if (lead[CAMEL[key]] === true) return true;
  for (const [field, accepted] of STATUS_ALIASES[key] ?? []) {
    const value = lead[field];
    if (value === true && accepted.includes(true)) return true;
    if (typeof value === 'string' && accepted.includes(value.trim().toLowerCase())) return true;
  }
  return false;
}

export function evaluateHandover(lead: LeadRecord): HandoverEvaluation {
  if (!lead || typeof lead !== 'object') throw new TypeError('lead is required');
  const checklist = HANDOVER_CHECKLIST.map((item) => ({
    key: item.key,
    label: item.label,
    done: itemDone(lead, item.key),
  }));
  const missing = checklist.filter((i) => !i.done).map((i) => i.key);
  return {
    ready: missing.length === 0,
    missing,
    completed: checklist.filter((i) => i.done).map((i) => i.key),
    checklist,
  };
}

function toIso(value: DateInput, field: string): string {
  if (value === undefined || value === null) return new Date().toISOString();
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new TypeError(`Invalid date for ${field}: ${value}`);
  return date.toISOString();
}

// Accepts a lead (creates the handover record) or an existing handover
// record (appends to its history). The checklist is re-evaluated from
// the lead snapshot carried on the record when present.
export function createHandover(
  lead: LeadRecord,
  { by, at }: CreateHandoverOptions = {},
): HandoverRecord {
  const evaluation = evaluateHandover(lead);
  const when = toIso(at, 'at');
  return {
    leadId: lead.id ?? lead.leadId ?? null,
    lead,
    status: 'pending',
    ready: evaluation.ready,
    missing: evaluation.missing,
    history: [{ status: 'pending', at: when, by: by ?? null, note: null }],
  };
}

function asHandover(
  input: LeadRecord | HandoverRecord,
  by: ActorRef | undefined,
  at: DateInput,
): HandoverRecord {
  if (input && typeof input === 'object' && 'status' in input && 'history' in input) {
    return input as HandoverRecord;
  }
  return createHandover(input as LeadRecord, { by, at });
}

export function acceptHandover(
  input: LeadRecord | HandoverRecord,
  { by, at, note }: AcceptHandoverOptions = {},
): HandoverRecord {
  const handover = asHandover(input, by, at);
  if (handover.status === 'accepted') {
    throw new RangeError('Handover has already been accepted');
  }
  const evaluation = evaluateHandover(handover.lead ?? (input as LeadRecord));
  if (!evaluation.ready) {
    throw new RangeError(
      `Handover is not ready; missing: ${evaluation.missing.join(', ')}`,
    );
  }
  const when = toIso(at, 'at');
  return {
    ...handover,
    status: 'accepted',
    ready: true,
    missing: [],
    acceptedAt: when,
    acceptedBy: by ?? null,
    history: [
      ...handover.history,
      { status: 'accepted', at: when, by: by ?? null, note: note ?? null },
    ],
  };
}

export function rejectHandover(
  input: LeadRecord | HandoverRecord,
  { by, at, reason }: RejectHandoverOptions = {},
): HandoverRecord {
  const cleanReason = String(reason ?? '').trim();
  if (!cleanReason) throw new TypeError('rejectHandover requires a reason');
  const handover = asHandover(input, by, at);
  if (handover.status === 'accepted') {
    throw new RangeError('An accepted handover cannot be rejected');
  }
  const evaluation = evaluateHandover(handover.lead ?? (input as LeadRecord));
  const when = toIso(at, 'at');
  return {
    ...handover,
    status: 'rejected',
    ready: evaluation.ready,
    missing: evaluation.missing,
    rejectedAt: when,
    rejectedBy: by ?? null,
    rejectionReason: cleanReason,
    history: [
      ...handover.history,
      { status: 'rejected', at: when, by: by ?? null, note: cleanReason },
    ],
  };
}

// --------------------------------------------------------------------- QA

// Weights sum to 100. Critical criteria cap the grade: a case that
// fails documentation completeness or the payment gate can never pass
// QA outright, however good everything else is.
export const QA_CRITERIA: readonly QaCriterion[] = Object.freeze([
  { key: 'documentation_completeness', label: 'Documentation completeness vs checklist',
    weight: 25, critical: true },
  { key: 'checklist_accuracy', label: 'Checklist accuracy (mandatory flags correct)',
    weight: 15, critical: false },
  { key: 'stage_sla_compliance', label: 'Stage / SLA compliance',
    weight: 15, critical: false },
  { key: 'client_communication', label: 'Client communication logged & timely',
    weight: 15, critical: false },
  { key: 'authority_data_accuracy', label: 'Authority data accuracy (refs, dates, statuses)',
    weight: 10, critical: false },
  { key: 'payment_gate', label: 'Payment gate respected before lodgement',
    weight: 10, critical: true },
  { key: 'file_naming_versioning', label: 'File naming & versioning discipline',
    weight: 5, critical: false },
  { key: 'escalation_handling', label: 'Escalations raised & handled correctly',
    weight: 5, critical: false },
]);

export const QA_PASS_MARK = 85;
export const QA_REVIEW_MARK = 70;

// answers: { [criterionKey]: boolean | number 0..1 | { score: 0..1 } }.
// Missing criteria score 0. Unknown keys are rejected so a renamed
// criterion cannot silently drop out of the score.
export function scoreQa(answers: Record<string, QaAnswer> = {}): QaResult {
  const known = new Set(QA_CRITERIA.map((c) => c.key));
  for (const key of Object.keys(answers)) {
    if (!known.has(key)) throw new RangeError(`Unknown QA criterion: ${key}`);
  }
  let score = 0;
  const failedCriteria: string[] = [];
  const breakdown = QA_CRITERIA.map((criterion) => {
    const raw = answers[criterion.key];
    let fraction: number;
    if (raw === undefined || raw === null) fraction = 0;
    else if (typeof raw === 'boolean') fraction = raw ? 1 : 0;
    else if (typeof raw === 'number') fraction = raw;
    else if (typeof raw === 'object' && typeof raw.score === 'number') fraction = raw.score;
    else throw new TypeError(`Invalid QA answer for ${criterion.key}`);
    if (fraction < 0 || fraction > 1) {
      throw new RangeError(`QA answer for ${criterion.key} must be between 0 and 1`);
    }
    const points = criterion.weight * fraction;
    score += points;
    if (fraction < 1) failedCriteria.push(criterion.key);
    return { key: criterion.key, weight: criterion.weight, fraction, points };
  });
  score = Math.round(score * 100) / 100;

  let grade: QaGrade = score >= QA_PASS_MARK ? 'pass' : score >= QA_REVIEW_MARK ? 'review' : 'fail';
  const criticalFailed = QA_CRITERIA.some(
    (c) => c.critical && failedCriteria.includes(c.key),
  );
  if (criticalFailed && grade === 'pass') grade = 'review';

  return { score, grade, failedCriteria, breakdown };
}

// Deterministic sampling: same cases + rate + seed always selects the
// same sample, so a QA sample can be reproduced and audited. Selection
// is returned in original list order.
function hashSeed(seed: unknown): number {
  const s = String(seed ?? 'tga-qa');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seedInt: number): () => number {
  let a = seedInt;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function qaSampling<T>(
  cases: readonly T[],
  rate: number,
  seed?: string | number | null,
): T[] {
  if (!Array.isArray(cases)) throw new TypeError('cases must be an array');
  if (typeof rate !== 'number' || Number.isNaN(rate) || rate < 0 || rate > 1) {
    throw new RangeError('rate must be a number between 0 and 1');
  }
  if (cases.length === 0 || rate === 0) return [];
  const count = Math.min(cases.length, Math.max(1, Math.round(cases.length * rate)));
  const rand = mulberry32(hashSeed(seed));
  const indices = cases.map((_, i) => i);
  // Fisher–Yates with the seeded PRNG.
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = indices[i] as number;
    indices[i] = indices[j] as number;
    indices[j] = tmp;
  }
  return indices
    .slice(0, count)
    .sort((a, b) => a - b)
    .map((i) => cases[i] as T);
}
