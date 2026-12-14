# Trip Planner Command Centre Implementation Plan

> **For agentic workers:** Implement task by task, keeping each change reviewable and data-compatible.

**Goal:** Transform Trip Planner into the Intelligent Travel Command Centre while preserving all existing features and historical records.

**Architecture:** Retain React/Vite, existing domain modules, existing JSON schemas, localStorage keys, Firestore paths, and GitHub backup format. Add a cohesive app shell and dashboard insights, and harden persistence/sync before changing navigation.

**Tech Stack:** React 19, TypeScript, Vite, Firebase, Google Maps; no paid dependencies.

**Spec:** `docs/COMMAND_CENTRE_DESIGN.md`

## Global Constraints

- Preserve every existing feature and record identifier.
- No live-data migration, schema change, or deployment.
- Startup must not delete trash or insert demo data into user records.
- Signing in must not overwrite cloud records.
- Keep the current dependency footprint unless a clear need is demonstrated.
- Retain the existing JSON import/export and backup formats.

## Review Focus

- Legacy snapshots containing null/missing arrays must remain loadable without discarding unknown fields.
- Same-ID local and remote records must never be silently overwritten on sign-in.
- Pull/restore flows must preserve displaced active records in recoverable state.
- Dashboard derived insights must handle trips without dates, estimates, or linked rows.
- Dense data tables and navigation must remain reachable on narrow viewports and keyboard.

### Task 1: Safe state normalization and sync

**Files:** `src/utils/storage.ts`, `src/App.tsx`, `src/context/FirebaseContext.tsx`, relevant backup/sync dialogs.

- Remove silent 90-day trash pruning and demo-content insertion.
- Preserve existing timeline settings and date pairs; only fill absent required defaults.
- Make state normalization operate on a copy so raw decoded payloads are not mutated.
- Remove automatic local-to-cloud writes on sign-in. Replace with explicit, user-confirmed sync choices.
- Unify pull and restore behavior so current trips are recoverable before replacement.

### Task 2: Design system and responsive shell

**Files:** `src/index.css`, `src/components/Header.tsx`, `src/components/Footer.tsx`, `src/App.tsx`.

- Establish navy/charcoal navigation and warm ivory surfaces with restrained brass accents.
- Normalize type scale, spacing, borders, focus, hover, disabled and status states.
- Keep undo, account, save, and cloud status visible and understandable at mobile widths.

### Task 3: Command-centre dashboard

**Files:** `src/components/DashboardView.tsx`, `src/components/KPIBoard.tsx`, `src/components/DashboardCharts.tsx`, new dashboard selector/component modules as needed.

- Add a clear portfolio overview with next itinerary moments, budgets requiring attention, research/planning gaps, and trip readiness.
- Derive a compact readiness checklist from dates, budget, and itinerary data without adding a new stored schema.
- Make each insight navigate into the relevant existing trip tab.
- Keep search, status/archive filters, charts, and create-trip actions.

### Task 4: Consistent trip workspace navigation

**Files:** `src/components/TripDetailView.tsx`, existing tab modules and shared CSS.

- Clarify trip identity, status, dates, budget and primary actions.
- Keep all existing tabs, map modes, currency conversion, print and settings workflows.
- Improve tab reachability on mobile and label icon-only controls.

### Task 5: Delivery review

**Files:** implementation touched in earlier tasks.

- Run TypeScript/Vite production build and static analysis.
- Review preservation behavior using in-memory fixture/copy data only.
- Review changes and create a draft PR; do not merge or deploy.
