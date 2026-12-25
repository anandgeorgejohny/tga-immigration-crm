// TGA CRM — Operations permission matrix (Phase 1 foundation)
// TypeScript port of tga-crm-ops-rebuild/src/ops/permissions.mjs —
// same data and runtime behaviour, with types added (erasable types only,
// so Node type-stripping can run this file directly).
// Permission = Role x Module x Action x Scope.
// This file is the single source of truth: API middleware enforces it,
// UI rendering reads it, row-level scope filters derive from it.
// Replaces the 9 duplicated boolean lists in App.tsx / QuickAccessDock.tsx.

export const ROLES = [
  'sales_executive', 'sales_manager', 'sales_head', 'administrator',
  'operations_manager', 'documentation_officer', 'case_officer',
  'compliance_officer', 'reception', 'telecaller', 'senior_counsellor',
  'finance', 'hr', 'marketing',
] as const;

/** All 14 CRM roles. */
export type Role = (typeof ROLES)[number];

/**
 * Who is acting. `id` + `role` are what the ops modules use today
 * (see ops-handlers actor(ctx)); `username` is a display fallback used by
 * workflow/tasks history entries; team/branch (names and/or ids) carry the
 * row-level scope context for 'team'/'branch' grants.
 */
export interface Actor {
  id: string | number;
  role: Role;
  username?: string;
  team?: string;
  branch?: string;
  teamId?: string | number;
  branchId?: string | number;
}

// scope: 'own' | 'team' | 'branch' | 'all' | 'assigned' (cases assigned to me)
export type Scope = 'own' | 'team' | 'branch' | 'all' | 'assigned';

// actions: view, create, edit, delete, approve, verify, assign, export
export type Action =
  | 'view' | 'create' | 'edit' | 'delete'
  | 'approve' | 'verify' | 'assign' | 'export';

/** Modules covered by the ops permission matrix. */
export type OpsModule =
  | 'cases' | 'documents' | 'tasks' | 'authority' | 'custody'
  | 'agreements' | 'finance' | 'reports' | 'escalations' | 'system';

export interface PermissionGrant {
  actions: readonly Action[];
  scope: Scope;
}

export const OPS_PERMISSIONS: Record<Role, Partial<Record<OpsModule, PermissionGrant>>> = {
  operations_manager: {
    cases:     { actions: ['view', 'create', 'edit', 'assign', 'approve', 'export'], scope: 'branch' },
    documents: { actions: ['view', 'verify', 'export'], scope: 'branch' },
    tasks:     { actions: ['view', 'create', 'edit', 'assign', 'approve'], scope: 'branch' },
    authority: { actions: ['view', 'edit'], scope: 'branch' },
    custody:   { actions: ['view'], scope: 'branch' },           // masked, no write
    agreements:{ actions: ['view'], scope: 'branch' },
    finance:   { actions: ['view'], scope: 'branch' },           // payment-status read for lodgement gate
    reports:   { actions: ['view', 'export'], scope: 'branch' }, // ops report set (was locked out)
    escalations:{ actions: ['view', 'create', 'edit', 'approve'], scope: 'branch' },
  },
  documentation_officer: {
    cases:     { actions: ['view'], scope: 'assigned' },
    documents: { actions: ['view', 'create', 'verify'], scope: 'assigned' }, // verify = verify/reject, maker-checker enforced
    tasks:     { actions: ['view', 'edit'], scope: 'own' },
    authority: { actions: ['view'], scope: 'assigned' },
    custody:   { actions: ['view'], scope: 'assigned' }, // masked last-4 only
    // no agreements, no finance, no retainer visibility
  },
  case_officer: {
    cases:     { actions: ['view', 'edit'], scope: 'assigned' }, // edit includes stage transitions (gated)
    documents: { actions: ['view', 'create'], scope: 'assigned' }, // upload/request, cannot verify
    tasks:     { actions: ['view', 'create', 'edit'], scope: 'own' },
    authority: { actions: ['view', 'create', 'edit'], scope: 'assigned' },
    custody:   { actions: ['view'], scope: 'assigned' },
    escalations:{ actions: ['view', 'create'], scope: 'own' },
    // no agreements, no finance
  },
  compliance_officer: {
    cases:     { actions: ['view', 'export'], scope: 'all' },   // read-only case visibility (was: none)
    documents: { actions: ['view', 'export'], scope: 'all' },
    tasks:     { actions: ['view'], scope: 'all' },
    authority: { actions: ['view'], scope: 'all' },
    custody:   { actions: ['view', 'export'], scope: 'all' },   // unmasked for audit
    agreements:{ actions: ['view'], scope: 'all' },
    finance:   { actions: ['view'], scope: 'all' },
    escalations:{ actions: ['view', 'create', 'edit', 'approve'], scope: 'all' },
    // no transactional writes anywhere
  },
  senior_counsellor: {
    cases:     { actions: ['view'], scope: 'own' },  // own clients only, read-only milestones
    documents: { actions: ['view'], scope: 'own' },
  },
  sales_executive: {
    cases:     { actions: ['view'], scope: 'own' },  // post-Won status strip only
  },
  sales_manager: {
    cases:     { actions: ['view'], scope: 'team' },
    reports:   { actions: ['view'], scope: 'team' },
  },
  sales_head: {
    cases:     { actions: ['view', 'export'], scope: 'all' },
    documents: { actions: ['view'], scope: 'all' },
    finance:   { actions: ['view', 'export'], scope: 'all' },
    reports:   { actions: ['view', 'export'], scope: 'all' },
    escalations:{ actions: ['view', 'approve'], scope: 'all' },
    // no custody write, no document verify, no invoice create, no user management
  },
  administrator: {
    // System configuration only. No commercial/ops transactional access.
    system:    { actions: ['view', 'create', 'edit', 'delete'], scope: 'all' },
    reports:   { actions: ['view'], scope: 'all' },
  },
  finance: {
    cases:     { actions: ['view'], scope: 'all' }, // field-masked: name/stage/amount only
    finance:   { actions: ['view', 'create', 'edit', 'approve', 'export'], scope: 'all' },
    agreements:{ actions: ['view'], scope: 'all' },
  },
  reception: {
    custody:   { actions: ['view', 'create'], scope: 'branch' }, // document receipt -> custody check-in handoff
    cases:     { actions: ['view'], scope: 'branch' },           // arrival lookup only, field-masked
  },
  telecaller: {},   // no ops access
  hr: {},           // no ops access; search must not leak cases/leads
  marketing: {},    // aggregated outcomes only, handled outside ops modules
};

/**
 * The `| (string & {})` arms keep autocomplete for known values while still
 * accepting arbitrary strings (e.g. from a session/DB row): unknown
 * role/module/action simply returns false, as in the JS original.
 */
export function can(
  role: Role | (string & {}),
  module: OpsModule | (string & {}),
  action: Action | (string & {}),
): boolean {
  const grant = OPS_PERMISSIONS[role as Role]?.[module as OpsModule];
  return !!grant && grant.actions.includes(action as Action);
}

export function scopeOf(
  role: Role | (string & {}),
  module: OpsModule | (string & {}),
): Scope | null {
  return OPS_PERMISSIONS[role as Role]?.[module as OpsModule]?.scope ?? null;
}

// Field-level masking: returns fields the role must NOT see in full.
export const MASKED_FIELDS = {
  passport_number: ['compliance_officer'],          // + custodian on duty (runtime check)
  bank_ref: ['finance', 'compliance_officer'],
  retainer_value: ['operations_manager', 'finance', 'sales_head', 'compliance_officer'],
  salary: ['hr'],
} as const satisfies Record<string, readonly Role[]>;

export type MaskedField = keyof typeof MASKED_FIELDS;

export function canSeeField(
  role: Role | (string & {}),
  field: MaskedField | (string & {}),
): boolean {
  const allowed: readonly Role[] | undefined = MASKED_FIELDS[field as MaskedField];
  return !allowed || allowed.includes(role as Role);
}

export function maskPassport<T>(value: T): T | string {
  if (!value) return value;
  const s = String(value);
  return s.length <= 4 ? '••••' : '••••' + s.slice(-4);
}
