# TP01 Preservation Baseline

## Scope and limits

This is a read-only inventory of repository seed artifacts. No browser app was opened, no localStorage or Firestore records were inspected, and no configured GitHub backup was identified. The checked-in files are not proof of the current live ledger or its canonical source.

The earlier TP01 assessment found `data.json` and `public/data.json` byte-identical with 9 trips, 54 expenses, 52 plan items, 118 research items, one trashed trip, seven trashed expenses, and 181 activity-log entries. It recorded five dangling plan-to-expense references and two dangling research-to-plan references.

After the fetched `main` update (`faba79e`), the two checked-in seed files differ. Their current hashes and content-free counts are:

| Artifact | SHA-256 | Trips | Expenses | Plan items | Research | Packing | Bags / outfits / hauls / lounges | Activity log | Trash trips / expenses | Archived trips | Dangling plan → expense | Dangling research → plan |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `data.json` | `3308a963c1866b23998e1dac56422cf4b1fbdba99d9ac59c50922b5e9f46a7ae` | 9 | 63 | 136 | 218 | 30 | 4 / 4 / 4 / 4 | 200 | 1 / 7 | 8 | 5 | 5 |
| `public/data.json` | `b3178498a6cbf6fe9c46b45ab00a37cb3bbc8b417a625cd6f72f89f294ca2a69` | 9 | 54 | 52 | 118 | 30 | 0 / 0 / 0 / 0 | 181 | 1 / 7 | 0 | 5 | 2 |

Trip ordinals below are anonymous positions in each file, not identifiers or names.

| Trip ordinal | `data.json` expense / plan / research | `public/data.json` expense / plan / research |
|---:|---:|---:|
| 1 | 7 / 0 / 0 | 7 / 0 / 0 |
| 2 | 5 / 0 / 0 | 5 / 0 / 0 |
| 3 | 7 / 0 / 0 | 7 / 0 / 0 |
| 4 | 3 / 0 / 0 | 3 / 0 / 0 |
| 5 | 10 / 0 / 0 | 10 / 0 / 0 |
| 6 | 5 / 70 / 89 | 5 / 4 / 3 |
| 7 | 7 / 22 / 32 | 7 / 22 / 32 |
| 8 | 10 / 21 / 48 | 1 / 3 / 34 |
| 9 | 9 / 23 / 49 | 9 / 23 / 49 |

Both files had zero duplicate ID occurrences, zero missing IDs, and zero cross-type duplicate IDs in the audited active, trash, and activity-log record types. The two files are not byte-identical. A SHA-256 was computed directly from each checked-in file; no separate export was created.

## Live-source availability

- **Browser localStorage:** unavailable to this inspection. No Trip Planner tab was open; opening the live app could trigger the old migration.
- **Firestore:** unavailable without the owner's authenticated access. Repository rules restrict user trip and backup reads to the owning signed-in account; no sign-in was performed.
- **Configured GitHub backup:** unavailable because owner/repository/path/branch settings are held in browser state that was not read. The public repository seed is not assumed to be that configured backup.

## Owner-controlled export steps

Keep exports in a private local folder outside the repository. Do not paste their contents into chat.

1. **Browser localStorage:** If the Trip Planner is already open in the browser, use that tab's DevTools Application/Storage panel to read the existing `trips-data` value without reloading or running the app. Save it locally as a private JSON export and compute its SHA-256 locally. If the app is not already open, do not launch it for this baseline; capture the browser profile using an approved offline procedure instead, because startup normalization can write localStorage.
2. **GitHub backup:** From owner-controlled Trip Planner settings, note the configured repository, branch, and path locally. Use the GitHub web UI to download that exact file read-only. Keep token values private; they are not needed to report counts or hash the downloaded file.
3. **Firestore:** In the authorized Firebase/GCP project, use the owner's approved Firestore backup/export process for the account's trip and backup collections. Export to an owner-controlled private destination; do not run an app restore or sync. Compute hashes locally for the resulting export artifacts.
4. **Seed comparison:** Preserve the checked-in `data.json` and `public/data.json` as separate artifacts. Compare byte hashes and count records locally; do not replace one with the other during the audit.
5. **Report back:** Share only aggregate record counts, duplicate/missing ID counts, dangling-reference counts, and SHA-256 hashes. Do not share record names, notes, expenses, IDs, credentials, or export files in chat.

## Canonical-source gate

The current repository evidence establishes that the two seed files have diverged, not which one is canonical. Source-of-truth and backup-set approval remains with the owner. No production source was selected or changed.
