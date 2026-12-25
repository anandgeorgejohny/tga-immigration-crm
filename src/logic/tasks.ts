// TGA CRM — Operations task & SLA engine.
// Tasks are auto-created from program stage templates, carry assignee
// role (+ optional user), due dates and evidence requirements, and
// escalate automatically as SLA breaches age: officer -> ops manager
// -> sales head.
//
// TypeScript port of src/ops/tasks.mjs (tga-crm-ops-rebuild);
// behaviour and data unchanged, types added.

import { stageDef } from './workflow.ts';
import type { CaseRecord } from './workflow.ts';
import type { Actor, Role } from './permissions.ts';

export type TaskStatus =
  | 'open'
  | 'in_progress'
  | 'waiting_client'
  | 'waiting_authority'
  | 'waiting_payment'
  | 'completed'
  | 'cancelled';

export interface TaskHistoryEntry {
  from: string | null;
  to: string;
  at: string;
  by: string | number;
  [key: string]: unknown;
}

// Open-ended task record: known fields typed, anything else allowed.
export interface CaseTask {
  id?: string;
  caseId?: string;
  program?: string;
  stageKey?: string;
  title?: string;
  type?: string;
  assigneeRole?: Role;
  assigneeId?: string | null;
  required?: boolean;
  status?: TaskStatus;
  createdAt?: string;
  dueAt?: string | null;
  completedAt?: string | null;
  evidenceNote?: string | null;
  history?: TaskHistoryEntry[];
  [key: string]: unknown;
}

export type TaskActor = Actor & { username?: string };

export interface TransitionOptions {
  evidenceNote?: string | null;
  now?: Date | string | number;
  assigneeId?: string | null;
}

export interface SlaStatus {
  status: 'on_track' | 'due_soon' | 'breached' | 'completed' | 'cancelled';
  hoursLeft: number | null;
  breachedByHours: number;
}

export type EscalationLevel = 'none' | 'officer' | 'ops_manager' | 'head';

export interface QueueResult {
  myTasks: CaseTask[];
  unassigned: CaseTask[];
  overdue: CaseTask[];
  dueToday: CaseTask[];
  blocked: CaseTask[];
}

export interface WorkloadEntry {
  userId: string;
  openCases: number;
  openTasks: number;
  overdueTasks: number;
  blockedTasks: number;
}

export const TASK_STATES: TaskStatus[] = [
  'open', 'in_progress', 'waiting_client', 'waiting_authority',
  'waiting_payment', 'completed', 'cancelled',
];
export const ACTIVE_STATES: TaskStatus[] =
  TASK_STATES.filter(s => s !== 'completed' && s !== 'cancelled');
export const BLOCKED_STATES: TaskStatus[] =
  ['waiting_client', 'waiting_authority', 'waiting_payment'];

const TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  open:             ['in_progress', 'waiting_client', 'waiting_authority', 'waiting_payment', 'completed', 'cancelled'],
  in_progress:      ['open', 'waiting_client', 'waiting_authority', 'waiting_payment', 'completed', 'cancelled'],
  waiting_client:   ['in_progress', 'open', 'completed', 'cancelled'],
  waiting_authority:['in_progress', 'open', 'completed', 'cancelled'],
  waiting_payment:  ['in_progress', 'open', 'completed', 'cancelled'],
  completed:        [],            // terminal; reopen via new task
  cancelled:        ['open'],      // ops manager only (checked below)
};

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
let counter = 0;

const toDate = (v: Date | string | number | null | undefined): Date =>
  (v instanceof Date ? v : new Date(v ?? Date.now()));
const isActive = (t: CaseTask): boolean => ACTIVE_STATES.includes(t.status ?? 'open');

// createTasksForStage(program, stageKey, caseId, now, assignments?)
// assignments: optional { [assigneeRole]: userId } to pre-assign users.
// Returns task records in 'open' state with dueAt = now + dueInDays.
export function createTasksForStage(
  program: string | null | undefined,
  stageKey: string,
  caseId: string,
  now: Date | string | number = new Date(),
  assignments: Partial<Record<Role, string>> = {},
): CaseTask[] {
  const def = stageDef(program, stageKey);
  if (!def) throw new Error(`Unknown stage "${stageKey}" for program "${program}"`);
  const start = toDate(now);
  return (def.autoTasks ?? []).map((t, i): CaseTask => ({
    id: `task_${caseId}_${stageKey}_${i + 1}_${++counter}`,
    caseId,
    program: program ?? 'generic',
    stageKey,
    title: t.title,
    type: t.type,
    assigneeRole: t.assigneeRole,
    assigneeId: assignments[t.assigneeRole] ?? null,
    required: t.required !== false,
    status: 'open',
    createdAt: start.toISOString(),
    dueAt: new Date(start.getTime() + (t.dueInDays ?? def.slaDays ?? 7) * DAY_MS).toISOString(),
    completedAt: null,
    evidenceNote: null,
    history: [{ from: null, to: 'open', at: start.toISOString(), by: 'system' }],
  }));
}

// transitionTask(task, toStatus, actor, options?) -> NEW task record.
// options: { evidenceNote?, now?, assigneeId? }
// Rules: valid state machine; completing a required task needs an
// evidence note; cancelling a required task needs operations_manager;
// reopening a cancelled task needs operations_manager.
export function transitionTask(
  task: CaseTask,
  toStatus: TaskStatus,
  actor: TaskActor | null | undefined,
  options: TransitionOptions = {},
): CaseTask {
  const from: TaskStatus = task.status ?? 'open';
  if (!TASK_STATES.includes(toStatus)) {
    throw new Error(`Unknown task status "${toStatus}"`);
  }
  if (from === toStatus) throw new Error(`Task is already "${toStatus}"`);
  if (!(TRANSITIONS[from] ?? []).includes(toStatus)) {
    throw new Error(`Invalid task transition ${from} -> ${toStatus}`);
  }
  const role = actor?.role;
  if (from === 'cancelled' && toStatus === 'open' && role !== 'operations_manager') {
    throw new Error('Only operations_manager can reopen a cancelled task');
  }
  if (toStatus === 'cancelled' && task.required && role !== 'operations_manager') {
    throw new Error('Only operations_manager can cancel a required task');
  }
  const evidenceNote = options.evidenceNote ?? task.evidenceNote;
  if (toStatus === 'completed' && task.required &&
      !(typeof evidenceNote === 'string' && evidenceNote.trim().length > 0)) {
    throw new Error(`Completing required task "${task.title}" requires an evidence note`);
  }
  const at = toDate(options.now).toISOString();
  return {
    ...task,
    status: toStatus,
    ...(options.assigneeId !== undefined ? { assigneeId: options.assigneeId } : {}),
    ...(options.evidenceNote !== undefined ? { evidenceNote: options.evidenceNote } : {}),
    completedAt: toStatus === 'completed' ? at : (toStatus === 'open' ? null : task.completedAt ?? null),
    history: [...(task.history ?? []),
              { from, to: toStatus, at, by: actor?.id ?? actor?.username ?? role ?? 'unknown' }],
  };
}

// slaStatus(task, now) -> { status, hoursLeft, breachedByHours }
// status: on_track | due_soon (<=24h left) | breached | completed | cancelled
export function slaStatus(
  task: CaseTask,
  now: Date | string | number = new Date(),
): SlaStatus {
  if (task.status === 'completed') return { status: 'completed', hoursLeft: null, breachedByHours: 0 };
  if (task.status === 'cancelled') return { status: 'cancelled', hoursLeft: null, breachedByHours: 0 };
  if (!task.dueAt) return { status: 'on_track', hoursLeft: null, breachedByHours: 0 };
  const hoursLeft = (toDate(task.dueAt).getTime() - toDate(now).getTime()) / HOUR_MS;
  if (hoursLeft < 0) {
    return { status: 'breached', hoursLeft, breachedByHours: -hoursLeft };
  }
  if (hoursLeft <= 24) return { status: 'due_soon', hoursLeft, breachedByHours: 0 };
  return { status: 'on_track', hoursLeft, breachedByHours: 0 };
}

// escalationLevel(task, now): none until breached, then
// <24h breached -> officer, 24-72h -> ops_manager, >72h -> head.
export function escalationLevel(
  task: CaseTask,
  now: Date | string | number = new Date(),
): EscalationLevel {
  const { status, breachedByHours } = slaStatus(task, now);
  if (status !== 'breached') return 'none';
  if (breachedByHours > 72) return 'head';
  if (breachedByHours >= 24) return 'ops_manager';
  return 'officer';
}

const byDueAt = (a: CaseTask, b: CaseTask): number =>
  (a.dueAt ? toDate(a.dueAt).getTime() : Infinity) -
  (b.dueAt ? toDate(b.dueAt).getTime() : Infinity);

// queues(tasks, userId, now) -> work queues, each sorted by dueAt.
// dueToday uses the local calendar day of `now`.
export function queues(
  tasks: readonly CaseTask[] | null | undefined,
  userId: string,
  now: Date | string | number = new Date(),
): QueueResult {
  const n = toDate(now);
  const active = (tasks ?? []).filter(isActive);
  const sameDay = (t: CaseTask): boolean => {
    if (!t.dueAt) return false;
    const d = toDate(t.dueAt);
    return d.getFullYear() === n.getFullYear() &&
           d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  };
  const pick = (fn: (t: CaseTask) => boolean): CaseTask[] => active.filter(fn).sort(byDueAt);
  return {
    myTasks:    pick(t => t.assigneeId != null && t.assigneeId === userId),
    unassigned: pick(t => t.assigneeId == null),
    overdue:    pick(t => !!t.dueAt && toDate(t.dueAt) < n),
    dueToday:   pick(sameDay),
    blocked:    pick(t => t.status != null && BLOCKED_STATES.includes(t.status)),
  };
}

const CLOSED_CASE_STATES: string[] =
  ['completed', 'closed', 'cancelled', 'granted', 'visa_granted', 'refused'];
const caseAssignee = (c: CaseRecord): string | null =>
  c.assignedOfficerId ?? c.assigneeId ?? c.assigned_to ?? c.caseOfficerId ?? null;
const isOpenCase = (c: CaseRecord): boolean =>
  !CLOSED_CASE_STATES.includes(String(c.status ?? '').toLowerCase()) &&
  !['decision', 'visa_issuance'].includes((c.stage ?? c.currentStage) as string);

// workload(cases, tasks, now?) -> { [userId|'unassigned']:
//   { userId, openCases, openTasks, overdueTasks, blockedTasks } }
export function workload(
  cases: readonly CaseRecord[] | null | undefined,
  tasks: readonly CaseTask[] | null | undefined,
  now: Date | string | number = new Date(),
): Record<string, WorkloadEntry> {
  const out: Record<string, WorkloadEntry> = {};
  const bucket = (id: string | null | undefined): WorkloadEntry => {
    const key = id ?? 'unassigned';
    out[key] ??= { userId: key, openCases: 0, openTasks: 0, overdueTasks: 0, blockedTasks: 0 };
    return out[key] as WorkloadEntry;
  };
  for (const c of cases ?? []) {
    if (isOpenCase(c)) bucket(caseAssignee(c)).openCases += 1;
  }
  for (const t of tasks ?? []) {
    if (!isActive(t)) continue;
    const b = bucket(t.assigneeId ?? null);
    b.openTasks += 1;
    if (slaStatus(t, now).status === 'breached') b.overdueTasks += 1;
    if (t.status != null && BLOCKED_STATES.includes(t.status)) b.blockedTasks += 1;
  }
  return out;
}
