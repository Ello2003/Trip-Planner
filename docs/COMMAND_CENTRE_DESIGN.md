# Trip Planner — Intelligent Travel Command Centre

## Goal

Transform Trip Planner into a clear, information-rich travel workspace while retaining its current trip data, workflows, integrations, and £0-first operating model.

## Product decisions

- Keep React, TypeScript, Vite, Firebase, the current trip model, and all existing modules. Improve the app in place instead of replacing it.
- Establish a deep navy shell, warm ivory work surfaces, and restrained brass accents. Use the existing data-rich cards and tables, but improve hierarchy, responsive behavior, and action feedback.
- Make the dashboard an operational overview: trip portfolio, next itinerary moments, budget pressure, planning gaps, a derived trip-readiness checklist, and direct actions into the existing trip modules.
- Keep all existing trip features reachable. Reorganize entry points; do not delete hidden tabs or user data.
- Make cloud connection explicit and non-destructive. Never overwrite a remote trip set merely because a user signs in. Require a deliberate action to push, pull, or reconcile.
- Preserve existing schemas and identifiers. Keep seed data, browser storage, cloud snapshots, GitHub JSON, trash, and local history compatible. Make startup normalization non-destructive and remove sample-data insertion and silent trash expiry.
- Do not deploy or change live Firestore data as part of implementation.

## Architecture

Keep the existing app shell and business logic, introduce a compact design-token layer and dashboard insight selectors, then improve shared navigation and responsive patterns. Data-safety changes stay isolated in storage and sync boundaries. Existing feature modules remain the source of truth until a later, separately reviewed domain refactor.

## Rollout sequence

1. Preservation safeguards: make migration behavior non-destructive; stop sample insertion and automatic trash pruning; remove sign-in overwrite; make every pull/restore path preview and preserve the displaced state.
2. Command-centre design system: navy shell, ivory surfaces, responsive layouts, consistent controls and focus treatment.
3. Dashboard: clear portfolio heading, trip status and budget signals, next itinerary, planning gaps, trip-readiness checklist, and actionable insight cards.
4. Trip workspace: consistent top-level trip identity, lifecycle actions, navigation, tab labels/counts, and mobile access across all existing feature modules.
5. Quality and delivery: static analysis/build, manual desktop/mobile review, preservation checklist against copies, branch review, and draft PR. No deployment.

## Compatibility and acceptance

- Existing JSON fields and IDs remain readable; no schema migration is introduced.
- Loading existing state does not delete records, insert demo records into matching user trips, or force existing date/timeline choices.
- Sign-in alone does not write trips or settings to Firestore.
- All existing product areas remain accessible and their state remains stored under the existing keys and Firestore paths.
- Dashboard and trip detail remain usable at desktop, tablet, and narrow mobile widths, with keyboard-visible focus and accessible labels.
- Build succeeds. Live cloud, localStorage, and deployment are not used for verification.

## Approaches considered

1. Replace the application with a new architecture: rejected because it increases schema and workflow risk and would duplicate mature domain behavior.
2. Restyle only: insufficient because startup migration and sign-in sync can alter or replace records.
3. Incrementally preserve the current domain, first harden data boundaries, then reshape the shell/dashboard: selected because it addresses safety and product direction without rewriting proven features.
