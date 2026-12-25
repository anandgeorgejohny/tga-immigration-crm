# Logic integration — UI unchanged

Anand's instruction (2026-12-25): without changing the UI interface or the way
the CRM was made, add all the logic, new options and everything, and update the
GitHub repo.

## What did not change
- Design: light liquid-glass theme, navy/gold, floating dark-navy sidebar,
  frosted topbar, QuickAccessDock, attendance strip, Inter dense type.
- Labels, nav groups, layout, classNames, routes, API response shapes,
  demo login accounts/behaviour.
- Verified by diff: existing className/label strings identical in edited TSX.

## What was added (logic + options inside existing patterns)
- `src/logic/permissions.ts` — Role x Module x Action x Scope matrix (14 roles),
  field masking (passport/bank/retainer/salary). Single source for nav, dock,
  search, alerts, render guards, static backend and Express server.
  One visibility change: Compliance gains Clients & Cases (read-all).
- `src/logic/programs.ts` — 12 program-customised journeys (NZ AEWV, Ireland
  CSEP job-search flow; Canada/Australia PR; NZ/UK/USA/EU/Canada Student
  admissions; Canada/Italy/UK Visit), 110 stages, 112 checklist items, each
  stage mapped to the existing 7 case process steps so the stepper is unchanged.
  `seedClients()` = 110 coverage clients, every stage of every program populated.
- `src/logic/documents.ts` — checklist lifecycle, maker-checker verify/reject
  with reason codes, completeness/blocking, expiry radar, reminders.
- `src/logic/workflow.ts` — stage gates (documents/fields/payment/QA),
  manager override only with recorded reason, stage history.
- `src/logic/tasks.ts` — auto-tasks, assignee/due/SLA/escalation, queues
  (my/unassigned/overdue/blocked), workload, evidence-required completion.
- `src/logic/authority.ts` — parallel tracks, typed references, appointments
  (biometrics/medical/VFS/embassy/interview), ADR, decision/refusal next steps.
- `src/logic/handover.ts` — sales-to-operations handover gates, QA scoring
  (replaces hardcoded 94/100), auditable sampling.
- OperationsView: program journey nested under the 7-step stepper, exit
  criteria + gate blockers + Advance Program Stage, authority panel from logic
  (no hardcoded dropdowns), job-search/admissions tracker, handover queue,
  task queues, Document Vault per-program slots.
- DashboardView: ops queues/KPIs computed from logic in existing StatCard and
  white queue-card patterns; executive view visually unchanged, numbers computed.
- staticDemoBackend + server/index.ts: permission/scope enforcement,
  out-of-scope 404 (no existence leak), masking, maker-checker, stage gates,
  Won blocked until handover ready, audit on mutations. Routes unchanged.

## Production backend (next step, needs accounts)
- `db/migrations/001-003` + `db/seed.sql`: Postgres schema (21 tables),
  verified against embedded Postgres 2026-12-24. See `db/README.md`.
- Deploying needs Anand's Postgres (Neon/Supabase) + S3-compatible storage
  (Cloudflare R2) accounts; credentials via secure entry, never chat.
- Static demo backend is demo-parity logic, not a security boundary.

## Verification status
- Logic port: original 59/59 ops tests pass against the TypeScript port;
  deep-equivalence vs .mjs sources checked.
- Programs: 12 programs, 100% stage coverage, 110 seed clients verified.
- Edited app/server files: diff + parse review only (cloned code not executed
  locally). Run `npm run build` and `npm run test:acceptance` / Vercel preview
  on this branch before merging to main.
