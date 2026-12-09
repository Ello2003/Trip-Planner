# Trip Data Contract and Preservation Invariants

## State shape

The existing persisted `AppState` contains categories, section/sheet definitions, trips, trash, the activity log, and app settings. Each trip owns its expenses, plan items, research records, packing and travel-preparation records, notes, and optional documents. Browser storage retains the existing `trips-data` and history keys; Firestore retains the existing `users/{uid}/trips/{tripId}` and backup paths; GitHub backups retain the existing JSON envelope.

## Identity and relationships

- A trip's `id` identifies that trip across local, cloud, backup, import, and trash copies. A restore does not invent a replacement ID.
- Expense, plan-item, research, packing, document, note, and other nested IDs remain stable within their parent trip. Same-ID copies represent a collision to review, not permission to silently overwrite.
- `PlanItem.linkedExpenseId` and `PlanItem.actualExpenseId` point to an expense in the same trip. They may be absent; if populated but unresolved they are reported as dangling and are never silently retargeted or deleted.
- `ResearchItem.linkedPlanItemId` points to a plan item in the same trip. An unresolved link is retained and reported.
- Documents may reference IndexedDB blobs through `blobId`; persistence strips legacy inline binary payloads through the existing adapter while retaining document metadata and cloud URLs.
- Category names and sheet keys are references used by expenses, estimates, plans, research, maps, and hidden-section preferences. Renames use the existing explicit rename flow; startup does not guess or rewrite names.

## Lifecycle invariants

- Archive state (`status` / `isArchived`) is distinct from Trash. Archiving does not remove a trip; soft deletion adds a recoverable Trash copy with `deletedAt`.
- Trash is not expired by age during startup. Emptying Trash is an explicit irreversible action.
- Restore, import, and pull preserve displaced active records and imported Trash. Matching IDs must be shown as collisions before replacement.
- Unknown fields and legacy note/document values survive parsing and normalization. Normalization works on a copy, fills only absent structural defaults, and does not mutate the raw decoded object.
- Explicit timeline mode, date pairs, manual-order preference, expense links, IDs, and user-authored values are preserved. Unresolved references are diagnostics, not automatic repair instructions.
- Sign-in alone performs no trip or metadata write. Any future cloud write must compare the existing remote trip and surface a conflict before replacement.

## Import, pull, and sync policy

1. Read and parse the incoming snapshot without applying it.
2. Show source, active/trash counts, nested record counts, and same-ID collisions. Do not render notes, expenses, credentials, or other record contents in diagnostics.
3. Cancel leaves local state unchanged.
4. On explicit replace, move displaced active trips to Trash, retain prior and incoming Trash, retain relevant activity history, and record the action.
5. When an existing cloud trip differs, keep both versions available and require an explicit resolution choice; sign-in, listeners, and routine saves must not select a source of truth silently.

## Credential handling

GitHub credentials are used only for the configured request authorization header. They must not be included in export payloads, logs, diagnostics, activity history, or error text. Configuration values and actual credentials are never included in a preservation report.
