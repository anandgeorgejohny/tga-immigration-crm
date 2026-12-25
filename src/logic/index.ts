// TGA CRM — Operations logic barrel.
// TypeScript port of ~/workspace/tga-crm-ops-rebuild/src/ops/*.mjs (103 tests there).
// Zero dependencies, ESM, erasable types only: importable by React/Vite, tsx server,
// and Node --experimental-strip-types.
//
// Note: `Role` here is the full 14-role union. The repo's src/api.ts User.role
// union only lists 5 roles; widen it to `role: Role` when integrating.

// Namespaced access (avoids any name collisions between modules)
export * as permissions from './permissions.ts';
export * as documents from './documents.ts';
export * as workflow from './workflow.ts';
export * as tasks from './tasks.ts';
export * as authority from './authority.ts';
export * as handover from './handover.ts';
export * as programs from './programs.ts';
export { PROGRAMS, getProgram, programForCase, stageCoverage, seedClients } from './programs.ts';

// Runtime exports (names are unique across modules)
export {
  ROLES,
  OPS_PERMISSIONS,
  can,
  scopeOf,
  MASKED_FIELDS,
  canSeeField,
  maskPassport,
} from './permissions.ts';
export {
  CHECKLIST_TEMPLATES,
  REJECTION_REASONS,
  DOCUMENT_STATUSES,
  buildChecklist,
  transition,
  completeness,
  expiryRadar,
  reminderSchedule,
} from './documents.ts';
export {
  PROGRAM_STAGES,
  stagesFor,
  stageDef,
  nextStageKey,
  canAdvance,
  advanceStage,
} from './workflow.ts';
export {
  TASK_STATES,
  ACTIVE_STATES,
  BLOCKED_STATES,
  createTasksForStage,
  transitionTask,
  slaStatus,
  escalationLevel,
  queues,
  workload,
} from './tasks.ts';
export {
  PARALLEL_TRACKS,
  trackFamilyFor,
  trackDefinition,
  createTrack,
  updateTrack,
  trackExpiresAt,
  isTrackExpired,
  addReference,
  APPOINTMENT_TYPES,
  APPOINTMENT_STATUSES,
  createAppointment,
  completeAppointment,
  markNoShow,
  cancelAppointment,
  rescheduleAppointment,
  upcomingAppointments,
  createAdr,
  adrStatus,
  respondAdr,
  DECISION_OUTCOMES,
  recordDecision,
  refusalNextSteps,
} from './authority.ts';
export {
  HANDOVER_CHECKLIST,
  evaluateHandover,
  createHandover,
  acceptHandover,
  rejectHandover,
  QA_CRITERIA,
  QA_PASS_MARK,
  QA_REVIEW_MARK,
  scoreQa,
  qaSampling,
} from './handover.ts';

// Type exports
export type {
  Role,
  Actor,
  Scope,
  Action,
  OpsModule,
  PermissionGrant,
  MaskedField,
} from './permissions.ts';
export type {
  AppliesTo,
  FamilyRelation,
  ChecklistTemplateItem,
  DocumentMember,
  DocumentHistoryEntry,
  DocumentSlot,
  FamilyInput,
  Program,
  RejectionReason,
  DocumentStatus,
  DocumentAction,
  TransitionActor,
  TransitionPayload,
  Completeness,
  ExpiryRadarEntry,
  ExpiryRadar,
  ReminderLevel,
  ReminderEscalation,
  ReminderSchedule,
} from './documents.ts';
export type {
  AutoTaskDef,
  ProgramStage,
  ProgramKey,
  ChecklistItem,
  Checklist,
  StageHistoryEntry,
  CaseRecord as WorkflowCaseRecord,
  WorkflowActor,
  AdvanceContext,
  AdvanceResult,
  AdvanceError,
} from './workflow.ts';
export type {
  TaskStatus,
  TaskHistoryEntry,
  CaseTask,
  TaskActor,
  TransitionOptions as TaskTransitionOptions,
  SlaStatus,
  EscalationLevel,
  QueueResult,
  WorkloadEntry,
} from './tasks.ts';
export type {
  RecordId,
  ActorRef,
  DateInput,
  TrackFamily,
  TrackDef,
  HistoryEntry,
  AuthorityTrack,
  CaseReference,
  CaseRecord as AuthorityCaseRecord,
  AppointmentType,
  AppointmentStatus,
  Appointment,
  AdrResponse,
  AdrRequest,
  AdrStatus,
  DecisionOutcome,
  Decision,
  RefusalStep,
  CreateTrackOptions,
  UpdateTrackOptions,
  AddReferenceOptions,
  CreateAppointmentOptions,
  TransitionOptions as AppointmentTransitionOptions,
  CreateAdrOptions,
  RespondAdrOptions,
  RecordDecisionOptions,
} from './authority.ts';
export type {
  HandoverChecklistKey,
  HandoverChecklistItemDef,
  HandoverChecklistEntry,
  LeadRecord,
  HandoverEvaluation,
  HandoverStatus,
  HandoverHistoryEntry,
  HandoverRecord,
  CreateHandoverOptions,
  AcceptHandoverOptions,
  RejectHandoverOptions,
  QaCriterion,
  QaGrade,
  QaAnswer,
  QaBreakdownEntry,
  QaResult,
} from './handover.ts';
