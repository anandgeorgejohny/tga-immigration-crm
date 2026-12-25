// TGA CRM — Authority & appointment tracking (Operations core, Phase 1)
// TypeScript port of src/ops/authority.mjs (tga-crm-ops-rebuild); behaviour
// and data are unchanged, types are erasable-only.
//
// Replaces the cosmetic parallel-tracker dropdowns in the old
// OperationsView (local useState, hardcoded defaults, nothing persisted).
// Everything here is a persisted, audited record: tracks carry status
// history, reference numbers are typed records, appointments and ADRs
// have real lifecycle transitions, and decisions are validated.
//
// Permission contract (see permissions.ts): module "authority" —
// case_officer create/edit (assigned), operations_manager edit (branch),
// documentation_officer / compliance_officer view. Enforcement lives in
// the API layer; these functions are pure domain logic.

const DAY_MS = 24 * 60 * 60 * 1000;

// ------------------------------------------------------------------ types

/** Opaque record id (numeric in the DB, string in some API payloads). */
export type RecordId = string | number;

/** Who performed an action: a user id / username, never a full Actor. */
export type ActorRef = string | number | null;

/** Anything `new Date(...)` accepts, plus null/undefined for "now". */
export type DateInput = Date | string | number | null | undefined;

export type TrackFamily = 'canada' | 'australia' | 'generic';

export interface TrackDef {
  key: string;
  label: string;
  statuses: readonly string[];
  completingStatuses: readonly string[];
  /** Validity window in months once completing; null = no expiry. */
  expiryMonths: number | null;
}

export interface HistoryEntry {
  status: string;
  at: string;
  by: ActorRef;
  note: string | null;
  [key: string]: unknown;
}

export interface AuthorityTrack {
  caseId: RecordId;
  family: TrackFamily;
  key: string;
  label: string;
  status: string;
  statusChangedAt: string;
  createdAt: string;
  history: HistoryEntry[];
  [key: string]: unknown;
}

export interface CaseReference {
  type: string;
  value: string;
  issuedAt: string | null;
  [key: string]: unknown;
}

/** Open-ended case record: only the fields this module touches are typed. */
export interface CaseRecord {
  id?: RecordId;
  status?: string;
  references?: CaseReference[];
  decision?: Decision | null;
  [key: string]: unknown;
}

export type AppointmentType =
  | 'biometrics' | 'medical' | 'vfs' | 'embassy' | 'interview';
export type AppointmentStatus =
  | 'scheduled' | 'completed' | 'no_show' | 'cancelled';

export interface Appointment {
  id: RecordId | null;
  caseId: RecordId;
  type: AppointmentType;
  status: AppointmentStatus;
  scheduledAt: string;
  location: string | null;
  notes: string | null;
  createdAt: string;
  previousScheduledAt?: string;
  history: HistoryEntry[];
  [key: string]: unknown;
}

export interface AdrResponse {
  by: ActorRef;
  note: string | null;
  documentIds: RecordId[];
  [key: string]: unknown;
}

export interface AdrRequest {
  id: RecordId | null;
  caseId: RecordId;
  authority: string | null;
  requestedItems: string[];
  issuedAt: string;
  deadline: string;
  status: string;
  respondedAt: string | null;
  response: AdrResponse | null;
  history: HistoryEntry[];
  [key: string]: unknown;
}

/** Derived ADR status (see adrStatus); only open/responded are stored. */
export type AdrStatus = 'open' | 'due_soon' | 'overdue' | 'responded';

export type DecisionOutcome = 'granted' | 'refused';

export interface Decision {
  outcome: DecisionOutcome;
  reasons: string[];
  date: string;
  recordedBy: ActorRef;
  reference: string | null;
  [key: string]: unknown;
}

export interface RefusalStep {
  action: string;
  label: string;
  priority: 'critical' | 'high';
  dueWithinDays: number;
  [key: string]: unknown;
}

export interface CreateTrackOptions {
  caseId?: RecordId | null;
  family?: TrackFamily | null;
  destination?: string | null;
  key?: string;
  status?: string | null;
  at?: DateInput;
  by?: ActorRef;
  note?: string | null;
}

export interface UpdateTrackOptions {
  status?: string;
  at?: DateInput;
  by?: ActorRef;
  note?: string | null;
}

export interface AddReferenceOptions {
  type?: string | null;
  value?: string | null;
  issuedAt?: DateInput;
}

export interface CreateAppointmentOptions {
  id?: RecordId | null;
  caseId?: RecordId | null;
  type?: string | null;
  scheduledAt?: DateInput;
  location?: string | null;
  centre?: string | null;
  notes?: string | null;
  by?: ActorRef;
  at?: DateInput;
}

export interface TransitionOptions {
  by?: ActorRef;
  at?: DateInput;
  note?: string | null;
}

export interface CreateAdrOptions {
  id?: RecordId | null;
  caseId?: RecordId | null;
  authority?: string | null;
  requestedItems?: readonly unknown[] | null;
  issuedAt?: DateInput;
  deadline?: DateInput;
  dueAt?: DateInput;
  by?: ActorRef;
}

export interface RespondAdrOptions {
  respondedAt?: DateInput;
  by?: ActorRef;
  note?: string | null;
  documentIds?: readonly RecordId[] | null;
}

export interface RecordDecisionOptions {
  outcome?: string | null;
  reasons?: readonly unknown[] | null;
  date?: DateInput;
  by?: ActorRef;
  reference?: string | null;
}

// ---------------------------------------------------------------- tracks

// expiryMonths: validity window once the track reaches a completing
// status (null = no expiry). completingStatuses: statuses from which
// the expiry clock runs.
export const PARALLEL_TRACKS: Readonly<Record<TrackFamily, readonly TrackDef[]>> =
  Object.freeze({
    canada: Object.freeze([
      { key: 'eca', label: 'ECA (WES / designated body)',
        statuses: ['not_started', 'applied', 'documents_sent', 'in_progress', 'completed', 'expired'],
        completingStatuses: ['completed'], expiryMonths: 60 },
      { key: 'language_test', label: 'Language test (IELTS / CELPIP / PTE)',
        statuses: ['not_booked', 'booked', 'completed', 'insufficient', 'expired'],
        completingStatuses: ['completed'], expiryMonths: 24 },
      { key: 'express_entry_profile', label: 'Express Entry profile',
        statuses: ['not_created', 'created', 'in_pool', 'ita_received', 'expired', 'withdrawn'],
        completingStatuses: ['created', 'in_pool'], expiryMonths: 12 },
      { key: 'pnp_nomination', label: 'PNP nomination',
        statuses: ['not_applied', 'applied', 'in_process', 'nominated', 'declined', 'expired'],
        completingStatuses: ['nominated'], expiryMonths: 6 },
    ]),
    australia: Object.freeze([
      { key: 'skill_assessment', label: 'Skill assessment',
        statuses: ['not_started', 'applied', 'in_progress', 'positive', 'negative', 'expired'],
        completingStatuses: ['positive'], expiryMonths: 36 },
      { key: 'language_test', label: 'Language test (IELTS / PTE)',
        statuses: ['not_booked', 'booked', 'completed', 'insufficient', 'expired'],
        completingStatuses: ['completed'], expiryMonths: 24 },
      { key: 'eoi', label: 'Expression of Interest (SkillSelect)',
        statuses: ['not_submitted', 'submitted', 'invited', 'expired', 'withdrawn'],
        completingStatuses: ['submitted'], expiryMonths: 24 },
      { key: 'state_nomination', label: 'State / territory nomination',
        statuses: ['not_applied', 'roi_submitted', 'invited', 'applied', 'nominated', 'declined'],
        completingStatuses: ['nominated'], expiryMonths: 3 },
    ]),
    generic: Object.freeze([
      { key: 'portal_submission', label: 'Authority portal submission',
        statuses: ['not_submitted', 'submitted', 'under_review', 'additional_info_requested', 'decided'],
        completingStatuses: [], expiryMonths: null },
      { key: 'attestation', label: 'Attestation / legalisation',
        statuses: ['not_started', 'in_progress', 'attested', 'rejected'],
        completingStatuses: ['attested'], expiryMonths: null },
    ]),
  });

export function trackFamilyFor(destination?: unknown): TrackFamily {
  const d = String(destination ?? '').trim().toLowerCase();
  if (d.includes('canada')) return 'canada';
  if (d.includes('australia')) return 'australia';
  return 'generic';
}

export function trackDefinition(family: TrackFamily | string, key: string): TrackDef {
  const defs: readonly TrackDef[] | undefined =
    PARALLEL_TRACKS[family as TrackFamily];
  if (!defs) throw new RangeError(`Unknown track family: ${family}`);
  const def = defs.find((t) => t.key === key);
  if (!def) throw new RangeError(`Unknown track "${key}" for family "${family}"`);
  return def;
}

function toIso(value: DateInput, field: string): string {
  if (value === undefined || value === null) return new Date().toISOString();
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new TypeError(`Invalid date for ${field}: ${value}`);
  return date.toISOString();
}

function requireNonEmpty(value: unknown, field: string): string {
  const s = String(value ?? '').trim();
  if (!s) throw new TypeError(`${field} is required and must be non-empty`);
  return s;
}

export function createTrack(
  { caseId, family, destination, key, status, at, by, note }: CreateTrackOptions = {},
): AuthorityTrack {
  if (caseId === undefined || caseId === null || caseId === '') {
    throw new TypeError('caseId is required');
  }
  const fam = family ?? trackFamilyFor(destination);
  const def = trackDefinition(fam, key as string);
  const initialStatus = status ?? def.statuses[0] as string;
  if (!def.statuses.includes(initialStatus)) {
    throw new RangeError(
      `Invalid status "${initialStatus}" for track "${key}"; expected one of: ${def.statuses.join(', ')}`,
    );
  }
  const when = toIso(at, 'at');
  return {
    caseId,
    family: fam,
    key: def.key,
    label: def.label,
    status: initialStatus,
    statusChangedAt: when,
    createdAt: when,
    history: [{ status: initialStatus, at: when, by: by ?? null, note: note ?? null }],
  };
}

export function updateTrack(
  track: AuthorityTrack,
  { status, at, by, note }: UpdateTrackOptions = {},
): AuthorityTrack {
  if (!track || typeof track !== 'object') throw new TypeError('track is required');
  const def = trackDefinition(track.family, track.key);
  if (!def.statuses.includes(status as string)) {
    throw new RangeError(
      `Invalid status "${status}" for track "${track.key}"; expected one of: ${def.statuses.join(', ')}`,
    );
  }
  if (status === track.status) {
    throw new RangeError(`Track "${track.key}" is already in status "${status}"`);
  }
  const when = toIso(at, 'at');
  return {
    ...track,
    status: status as string,
    statusChangedAt: when,
    history: [
      ...(track.history ?? []),
      { status: status as string, at: when, by: by ?? null, note: note ?? null },
    ],
  };
}

// Expiry instant for a track in a completing status, else null.
export function trackExpiresAt(track: AuthorityTrack): string | null {
  const def = trackDefinition(track.family, track.key);
  if (!def.expiryMonths || !def.completingStatuses.includes(track.status)) return null;
  const from = new Date(track.statusChangedAt);
  const expires = new Date(from);
  expires.setUTCMonth(expires.getUTCMonth() + def.expiryMonths);
  return expires.toISOString();
}

export function isTrackExpired(
  track: AuthorityTrack,
  now: Date | string | number = new Date(),
): boolean {
  if (track.status === 'expired') return true;
  const expiresAt = trackExpiresAt(track);
  return expiresAt !== null && new Date(now).getTime() >= new Date(expiresAt).getTime();
}

// ------------------------------------------------------------ references

// Typed reference numbers, e.g. { type: 'IRCC', value: 'E001234567' },
// { type: 'GWF', value: 'GWF-991024' }, { type: 'TRN', value: '...' }.
// Unique per case on (type, value), case-insensitively.
export function addReference(
  caseRecord: CaseRecord,
  { type, value, issuedAt }: AddReferenceOptions = {},
): CaseRecord & { references: CaseReference[] } {
  if (!caseRecord || typeof caseRecord !== 'object') throw new TypeError('caseRecord is required');
  const refType = requireNonEmpty(type, 'reference type');
  const refValue = requireNonEmpty(value, 'reference value');
  const existing = caseRecord.references ?? [];
  const duplicate = existing.some(
    (r) => r.type.toLowerCase() === refType.toLowerCase()
      && r.value.toLowerCase() === refValue.toLowerCase(),
  );
  if (duplicate) {
    throw new RangeError(`Reference ${refType} ${refValue} already exists on this case`);
  }
  const reference: CaseReference = {
    type: refType,
    value: refValue,
    issuedAt: issuedAt === undefined || issuedAt === null ? null : toIso(issuedAt, 'issuedAt'),
  };
  return { ...caseRecord, references: [...existing, reference] };
}

// ----------------------------------------------------------- appointments

export const APPOINTMENT_TYPES: readonly AppointmentType[] = Object.freeze(
  ['biometrics', 'medical', 'vfs', 'embassy', 'interview'] as const,
);
export const APPOINTMENT_STATUSES: readonly AppointmentStatus[] = Object.freeze(
  ['scheduled', 'completed', 'no_show', 'cancelled'] as const,
);

export function createAppointment(
  { id, caseId, type, scheduledAt, location, centre, notes, by, at }: CreateAppointmentOptions = {},
  existing: readonly Appointment[] = [],
): Appointment {
  if (caseId === undefined || caseId === null || caseId === '') {
    throw new TypeError('caseId is required');
  }
  if (!APPOINTMENT_TYPES.includes(type as AppointmentType)) {
    throw new RangeError(
      `Invalid appointment type "${type}"; expected one of: ${APPOINTMENT_TYPES.join(', ')}`,
    );
  }
  if (scheduledAt === undefined || scheduledAt === null) {
    throw new TypeError('scheduledAt is required');
  }
  const when = toIso(scheduledAt, 'scheduledAt');
  // One pending appointment per case+type: a second biometrics booking
  // while one is still scheduled is almost always a data-entry error.
  const conflict = (existing ?? []).some(
    (a) => a.caseId === caseId && a.type === type && a.status === 'scheduled',
  );
  if (conflict) {
    throw new RangeError(
      `Case ${caseId} already has a scheduled ${type} appointment; complete, cancel or reschedule it first`,
    );
  }
  const createdAt = toIso(at, 'at');
  return {
    id: id ?? null,
    caseId,
    type: type as AppointmentType,
    status: 'scheduled',
    scheduledAt: when,
    location: location ?? centre ?? null,
    notes: notes ?? null,
    createdAt,
    history: [{ status: 'scheduled', at: createdAt, by: by ?? null, note: null }],
  };
}

function transitionAppointment(
  appointment: Appointment,
  to: AppointmentStatus,
  { by, at, note }: TransitionOptions = {},
  allowedFrom: readonly AppointmentStatus[],
): Appointment {
  if (!appointment || typeof appointment !== 'object') {
    throw new TypeError('appointment is required');
  }
  if (!allowedFrom.includes(appointment.status)) {
    throw new RangeError(
      `Cannot move ${appointment.type} appointment from "${appointment.status}" to "${to}"`,
    );
  }
  const when = toIso(at, 'at');
  return {
    ...appointment,
    status: to,
    history: [
      ...(appointment.history ?? []),
      { status: to, at: when, by: by ?? null, note: note ?? null },
    ],
  };
}

export function completeAppointment(
  appointment: Appointment,
  opts: TransitionOptions = {},
): Appointment {
  return transitionAppointment(appointment, 'completed', opts, ['scheduled']);
}

export function markNoShow(
  appointment: Appointment,
  opts: TransitionOptions = {},
): Appointment {
  return transitionAppointment(appointment, 'no_show', opts, ['scheduled']);
}

export function cancelAppointment(
  appointment: Appointment,
  opts: TransitionOptions = {},
): Appointment {
  return transitionAppointment(appointment, 'cancelled', opts, ['scheduled']);
}

export function rescheduleAppointment(
  appointment: Appointment,
  newScheduledAt?: DateInput,
  { by, at, note }: TransitionOptions = {},
): Appointment {
  if (!appointment || typeof appointment !== 'object') {
    throw new TypeError('appointment is required');
  }
  // A no-show may be rebooked; completed/cancelled appointments may not.
  if (!(['scheduled', 'no_show'] as readonly string[]).includes(appointment.status)) {
    throw new RangeError(
      `Cannot reschedule a ${appointment.type} appointment in status "${appointment.status}"`,
    );
  }
  if (newScheduledAt === undefined || newScheduledAt === null) {
    throw new TypeError('newScheduledAt is required');
  }
  const when = toIso(at, 'at');
  return {
    ...appointment,
    status: 'scheduled',
    scheduledAt: toIso(newScheduledAt, 'newScheduledAt'),
    previousScheduledAt: appointment.scheduledAt,
    history: [
      ...(appointment.history ?? []),
      { status: 'rescheduled', at: when, by: by ?? null, note: note ?? null },
    ],
  };
}

export function upcomingAppointments(
  list?: readonly Appointment[] | null,
  now: Date | string | number = new Date(),
  days = 7,
): Appointment[] {
  const from = new Date(now).getTime();
  if (Number.isNaN(from)) throw new TypeError(`Invalid date for now: ${now}`);
  const until = from + days * DAY_MS;
  return (list ?? [])
    .filter((a) => a.status === 'scheduled')
    .filter((a) => {
      const t = new Date(a.scheduledAt).getTime();
      return t >= from && t <= until;
    })
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
}

// ------------------------------------------------------------------- ADR

export function createAdr(
  { id, caseId, authority, requestedItems, issuedAt, deadline, dueAt, by }: CreateAdrOptions = {},
): AdrRequest {
  if (caseId === undefined || caseId === null || caseId === '') {
    throw new TypeError('caseId is required');
  }
  const items = (requestedItems ?? []).map((i) => String(i).trim()).filter(Boolean);
  if (items.length === 0) {
    throw new TypeError('requestedItems must contain at least one item');
  }
  const due = deadline ?? dueAt;
  if (due === undefined || due === null) throw new TypeError('deadline is required');
  const issued = toIso(issuedAt, 'issuedAt');
  const deadlineIso = toIso(due, 'deadline');
  if (new Date(deadlineIso) <= new Date(issued)) {
    throw new RangeError('ADR deadline must be after the issued date');
  }
  return {
    id: id ?? null,
    caseId,
    authority: authority ?? null,
    requestedItems: items,
    issuedAt: issued,
    deadline: deadlineIso,
    status: 'open',
    respondedAt: null,
    response: null,
    history: [{ status: 'open', at: issued, by: by ?? null, note: null }],
  };
}

// Derived status: responded > overdue > due_soon (within dueSoonDays) > open.
export function adrStatus(
  adr: AdrRequest,
  now: Date | string | number = new Date(),
  dueSoonDays = 3,
): AdrStatus {
  if (adr.respondedAt || adr.status === 'responded') return 'responded';
  const t = new Date(now).getTime();
  if (Number.isNaN(t)) throw new TypeError(`Invalid date for now: ${now}`);
  const deadline = new Date(adr.deadline).getTime();
  if (t > deadline) return 'overdue';
  if (deadline - t <= dueSoonDays * DAY_MS) return 'due_soon';
  return 'open';
}

export function respondAdr(
  adr: AdrRequest,
  { respondedAt, by, note, documentIds }: RespondAdrOptions = {},
): AdrRequest {
  if (!adr || typeof adr !== 'object') throw new TypeError('adr is required');
  if (adr.respondedAt || adr.status === 'responded') {
    throw new RangeError('ADR has already been responded to');
  }
  const docs = documentIds ?? [];
  if (!String(note ?? '').trim() && docs.length === 0) {
    throw new TypeError('respondAdr requires a note and/or documentIds as evidence of response');
  }
  const when = toIso(respondedAt, 'respondedAt');
  return {
    ...adr,
    status: 'responded',
    respondedAt: when,
    response: { by: by ?? null, note: note ?? null, documentIds: [...docs] },
    history: [
      ...(adr.history ?? []),
      { status: 'responded', at: when, by: by ?? null, note: note ?? null },
    ],
  };
}

// --------------------------------------------------------------- decision

export const DECISION_OUTCOMES: readonly DecisionOutcome[] = Object.freeze(
  ['granted', 'refused'] as const,
);

export function recordDecision(
  caseRecord: CaseRecord,
  { outcome, reasons, date, by, reference }: RecordDecisionOptions = {},
): CaseRecord & { status: string; decision: Decision } {
  if (!caseRecord || typeof caseRecord !== 'object') throw new TypeError('caseRecord is required');
  if (!DECISION_OUTCOMES.includes(outcome as DecisionOutcome)) {
    throw new RangeError(
      `Invalid decision outcome "${outcome}"; expected one of: ${DECISION_OUTCOMES.join(', ')}`,
    );
  }
  if (caseRecord.decision) {
    throw new RangeError('A decision has already been recorded for this case');
  }
  const cleanReasons = (reasons ?? []).map((r) => String(r).trim()).filter(Boolean);
  if (outcome === 'refused' && cleanReasons.length === 0) {
    throw new TypeError('A refusal must record at least one refusal reason');
  }
  const decision: Decision = {
    outcome: outcome as DecisionOutcome,
    reasons: cleanReasons,
    date: toIso(date, 'date'),
    recordedBy: by ?? null,
    reference: reference ?? null,
  };
  return {
    ...caseRecord,
    status: outcome === 'granted' ? 'visa_granted' : 'visa_refused',
    decision,
  };
}

// Suggested follow-up actions. Refusals fan out to appeal assessment,
// re-lodgement planning, finance refund review and client notification;
// grants only need the client notice (passport return etc. is custody).
export function refusalNextSteps(decision: Decision): RefusalStep[] {
  if (!decision || !DECISION_OUTCOMES.includes(decision.outcome)) {
    throw new RangeError('A recorded decision with a valid outcome is required');
  }
  if (decision.outcome === 'granted') {
    return [
      { action: 'client_notice', label: 'Notify client of grant and next steps',
        priority: 'high', dueWithinDays: 1 },
    ];
  }
  return [
    { action: 'client_notice', label: 'Notify client of refusal with reasons',
      priority: 'critical', dueWithinDays: 1 },
    { action: 'appeal', label: 'Assess appeal / review eligibility and deadline',
      priority: 'critical', dueWithinDays: 3 },
    { action: 're_lodge', label: 'Plan re-lodgement addressing refusal reasons',
      priority: 'high', dueWithinDays: 7 },
    { action: 'refund_review', label: 'Finance review of refund / fee adjustment per agreement',
      priority: 'high', dueWithinDays: 7 },
  ];
}
