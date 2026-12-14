# TP01 UX Capability Map

This map records where the existing capabilities live in the command-centre interface. It is an implementation inventory for owner review; it does not claim that the new interaction model has been user-tested or approved.

| Existing capability | Current home | Access / notes |
|---|---|---|
| Trip overview, status, archive and restore-from-archive | Dashboard trip list and trip header | Dashboard filters and archive controls; selecting a trip opens its workspace. |
| Readiness summary and upcoming actions | Dashboard readiness panel | Aggregates trip completion signals; does not replace underlying trip records. |
| Trip identity, dates, travellers, budget and location | Trip header and Edit Trip modal | Existing trip fields and identifiers remain intact. |
| Budget, actual expenses, estimates and category breakdown | Budget tab and Charts tab | Plan-to-expense links remain part of the trip data contract. |
| Itinerary, dates, ordering, maps and plan-item expense links | Plan tab | Existing plan item IDs and expense references are retained. |
| Research places, links, notes and section maps | Research tab | Research-to-plan references are retained and diagnosed if unresolved. |
| Visited records and post-trip completion | Post-trip tab | Keeps trip history separate from archive and Trash. |
| Notes, clips, geo-pins and practical information | Notes tab | Legacy note fields are preserved by normalization even when controls are absent. |
| Packing list, bags, outfits and specialty hauls | Packing, Attire and Hauls tabs | Tab visibility/order is user-configurable; disabled tabs do not delete data. |
| Trip documents | Documents panel in trip workspace | Blob metadata and references follow the existing document storage adapter. |
| Trip-level history and undo/redo | Activity log and local history / backup history | Restore uses the same preservation replacement helper as import and GitHub pull. |
| Trash and recovery | Trash modal | Explicit restore or empty actions; startup no longer intentionally expires records by age per data contract. |
| JSON backup export/import | Settings / backup controls | Import provides count-only replacement preview and retains displaced active records in Trash. |
| GitHub backup push/pull | Data & Sync settings | Pull provides a count-only preview. Credential values are not included in exported data. |
| Cloud sign-in, trip writes and cloud backups | Cloud controls / backup manager | Sign-in itself is read-only; trip writes use an updatedAt precondition and refuse stale or colliding writes. |
| Categories, sheets and tab order | Settings modals | Existing names and keys remain stable unless the owner explicitly renames them. |
| Maps API, currency and display preferences | Settings and map settings | Settings are retained through ledger replacement. |

## Review gate

The command-centre and readiness redesign already exists on this branch. Desktop, tablet, and mobile implementation paths are present, including mobile navigation. Owner acceptance of the hierarchy and visual system remains pending; the repository contains no recorded UX sign-off or usability results.
