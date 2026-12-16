import type { AppState } from '../types.ts';
import type { DashNavTab } from './uiPrefs.ts';
import { maskDocumentReference } from './travelWallet.ts';

export type SearchResultKind =
  | 'trip'
  | 'reservation'
  | 'flight'
  | 'transport'
  | 'traveller'
  | 'wallet_doc'
  | 'requirement'
  | 'loyalty'
  | 'inbox'
  | 'plan_item'
  | 'research_item'
  | 'research_collection'
  | 'task'
  | 'packing_template'
  | 'packing_item'
  | 'destination'
  | 'journal'
  | 'expense';

export interface GlobalSearchResult {
  id: string;
  kind: SearchResultKind;
  title: string;
  subtitle: string;
  targetDashTab?: DashNavTab;
  targetTripId?: string;
  targetTripTab?: string;
}

export interface GlobalSearchOptions {
  limit?: number;
  kinds?: SearchResultKind[];
}

/**
 * Privacy-safe global search across Trips (including archived), Reservations, Flights, Transport,
 * Travellers, Wallet Documents (strictly masked), Requirements, Loyalty (strictly masked),
 * Travel Inbox, Plan Items, Research Library & Collections, Tasks, Packing, Destinations,
 * Journal Entries, and Expenses.
 *
 * PRIVACY GUARANTEE: Passport/ID document reference numbers, date of birth, loyalty membership
 * numbers, and financial account identifiers are NEVER matched or returned in search results.
 */
export function runGlobalSearch(
  state: AppState,
  rawQuery: string,
  limitOrOptions: number | GlobalSearchOptions = 30
): GlobalSearchResult[] {
  const opts: GlobalSearchOptions =
    typeof limitOrOptions === 'number' ? { limit: limitOrOptions } : limitOrOptions;
  const limit = opts.limit ?? 30;
  const allowedKinds = opts.kinds && opts.kinds.length > 0 ? new Set(opts.kinds) : null;
  const want = (kind: SearchResultKind) => !allowedKinds || allowedKinds.has(kind);

  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const results: GlobalSearchResult[] = [];
  const tripNameById = new Map((state.trips || []).map(t => [t.id, t.name]));

  // Trips, Plan Items, Per-Trip Research, Expenses, and Packing items
  (state.trips || []).forEach(t => {
    const isArchived = t.status === 'archived' || Boolean(t.isArchived);
    if (
      want('trip') &&
      (t.name.toLowerCase().includes(q) ||
        (t.country || '').toLowerCase().includes(q) ||
        String(t.year).includes(q) ||
        (isArchived && q.includes('archive')))
    ) {
      results.push({
        id: `s-trip-${t.id}`,
        kind: 'trip',
        title: t.name,
        subtitle: `${isArchived ? 'Archived Trip' : 'Trip'} · ${t.year}${t.country ? ` · ${t.country}` : ''} · ${t.status}`,
        targetTripId: t.id,
        targetTripTab: 'budget'
      });
    }

    if (want('plan_item')) {
      (t.planItems || []).forEach(p => {
        if (
          p.name.toLowerCase().includes(q) ||
          (p.location || '').toLowerCase().includes(q) ||
          p.sheet.toLowerCase().includes(q)
        ) {
          results.push({
            id: `s-plan-${t.id}-${p.id}`,
            kind: 'plan_item',
            title: p.name,
            subtitle: `Plan (${p.sheet}) · ${t.name}${p.date ? ` · ${p.date}` : ''}`,
            targetTripId: t.id,
            targetTripTab: 'plan'
          });
        }
      });
    }

    if (want('research_item')) {
      (t.research || []).forEach(r => {
        if (r.name.toLowerCase().includes(q) || (r.address || '').toLowerCase().includes(q)) {
          results.push({
            id: `s-res-${t.id}-${r.id}`,
            kind: 'research_item',
            title: r.name,
            subtitle: `Trip Research (${r.sheet}) · ${t.name}`,
            targetTripId: t.id,
            targetTripTab: 'research'
          });
        }
      });
    }

    if (want('expense')) {
      (t.expenses || []).forEach(exp => {
        if (
          exp.description.toLowerCase().includes(q) ||
          exp.category.toLowerCase().includes(q) ||
          (exp.notes || '').toLowerCase().includes(q)
        ) {
          const total = exp.unitCost != null ? exp.unitCost * (exp.quantity || 1) : null;
          results.push({
            id: `s-exp-${t.id}-${exp.id}`,
            kind: 'expense',
            title: exp.description,
            subtitle: `Expense (${exp.category}) · ${t.name}${total != null ? ` · ${exp.currency || state.settings?.homeCurrency || '£'}${total.toFixed(2)}` : ''}`,
            targetTripId: t.id,
            targetTripTab: 'budget'
          });
        }
      });
    }

    if (want('packing_item')) {
      (t.packingList || []).forEach(pk => {
        if (pk.name.toLowerCase().includes(q) || pk.category.toLowerCase().includes(q)) {
          results.push({
            id: `s-pk-${t.id}-${pk.id}`,
            kind: 'packing_item',
            title: pk.name,
            subtitle: `Packing (${pk.category}) · ${pk.packed ? 'Packed' : 'Unpacked'} · ${t.name}`,
            targetTripId: t.id,
            targetTripTab: 'packing'
          });
        }
      });
    }
  });

  // Discover & Research Collections + Research Library Items (Prompt 7)
  if (want('research_collection')) {
    (state.researchCollections || []).forEach(col => {
      if (
        col.name.toLowerCase().includes(q) ||
        (col.description || '').toLowerCase().includes(q) ||
        (col.folder || '').toLowerCase().includes(q) ||
        (col.tags || []).some(tag => tag.toLowerCase().includes(q))
      ) {
        results.push({
          id: `s-rcol-${col.id}`,
          kind: 'research_collection',
          title: col.name,
          subtitle: `Research Collection${col.folder ? ` · ${col.folder}` : ''}`,
          targetDashTab: 'discover'
        });
      }
    });
  }

  if (want('research_item')) {
    (state.researchItems || []).forEach(item => {
      if (
        item.title.toLowerCase().includes(q) ||
        (item.destinationLabel || '').toLowerCase().includes(q) ||
        (item.location || '').toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q) ||
        item.domain.toLowerCase().includes(q) ||
        (item.tags || []).some(tag => tag.toLowerCase().includes(q))
      ) {
        results.push({
          id: `s-rlib-${item.id}`,
          kind: 'research_item',
          title: item.title,
          subtitle: `Research (${item.domain} · ${item.status.replace(/_/g, ' ')})${item.destinationLabel ? ` · ${item.destinationLabel}` : ''}`,
          targetDashTab: 'discover'
        });
      }
    });
  }

  // Reservations
  if (want('reservation')) {
    (state.reservations || []).forEach(r => {
      if (
        r.supplier.toLowerCase().includes(q) ||
        r.bookingReference.toLowerCase().includes(q) ||
        (r.location || '').toLowerCase().includes(q) ||
        (r.customCategoryLabel || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `s-rsv-${r.id}`,
          kind: 'reservation',
          title: `${r.supplier} · ${r.bookingReference}`,
          subtitle: `Reservation (${r.customCategoryLabel || r.category}) · ${tripNameById.get(r.tripId) || 'Unassigned'}${r.startDate ? ` · ${r.startDate}` : ''}`,
          targetDashTab: 'reservations'
        });
      }
    });
  }

  // Flight segments
  if (want('flight')) {
    (state.flightSegments || []).forEach(f => {
      if (
        f.airline.toLowerCase().includes(q) ||
        f.flightNumber.toLowerCase().includes(q) ||
        f.bookingReference.toLowerCase().includes(q) ||
        f.departureAirportCode.toLowerCase().includes(q) ||
        f.arrivalAirportCode.toLowerCase().includes(q) ||
        f.departureAirport.toLowerCase().includes(q) ||
        f.arrivalAirport.toLowerCase().includes(q)
      ) {
        results.push({
          id: `s-flt-${f.id}`,
          kind: 'flight',
          title: `${f.airline} ${f.flightNumber} (${f.departureAirportCode} → ${f.arrivalAirportCode})`,
          subtitle: `Flight · Ref ${f.bookingReference} · ${f.departureDate} ${f.departureTime} · ${tripNameById.get(f.tripId) || 'Trip'}`,
          targetDashTab: 'flights_transport'
        });
      }
    });
  }

  // Transport segments
  if (want('transport')) {
    (state.transportSegments || []).forEach(tr => {
      if (
        tr.operator.toLowerCase().includes(q) ||
        tr.route.toLowerCase().includes(q) ||
        tr.departurePoint.toLowerCase().includes(q) ||
        tr.arrivalPoint.toLowerCase().includes(q) ||
        (tr.ticketReference || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `s-trn-${tr.id}`,
          kind: 'transport',
          title: `${tr.operator}: ${tr.departurePoint} → ${tr.arrivalPoint}`,
          subtitle: `Transport (${tr.mode.replace(/_/g, ' ')}) · ${tr.departureDate} · ${tripNameById.get(tr.tripId) || 'Trip'}`,
          targetDashTab: 'flights_transport'
        });
      }
    });
  }

  // Traveller profiles (never match or expose DOB or sensitive notes)
  if (want('traveller')) {
    (state.travellers || []).forEach(tr => {
      if (
        tr.preferredName.toLowerCase().includes(q) ||
        tr.legalTravelName.toLowerCase().includes(q) ||
        (tr.travelPreferences?.preferredDestinations || []).some(d => d.toLowerCase().includes(q))
      ) {
        results.push({
          id: `s-trv-${tr.id}`,
          kind: 'traveller',
          title: tr.preferredName,
          subtitle: `Traveller Profile${tr.isPrimary ? ' (Primary)' : ''} · ${tr.legalTravelName}`,
          targetDashTab: 'travellers'
        });
      }
    });
  }

  // Wallet documents (STRICT PRIVACY: NEVER match referenceNumber and always mask in subtitle)
  if (want('wallet_doc')) {
    (state.walletDocuments || []).forEach(d => {
      if (
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (d.issuingCountry || '').toLowerCase().includes(q) ||
        (d.fileName || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `s-wal-${d.id}`,
          kind: 'wallet_doc',
          title: d.name,
          subtitle: `Wallet (${d.category.replace(/_/g, ' ')}) · Ref ${maskDocumentReference(d.referenceNumber)}${d.expiryDate ? ` · Exp ${d.expiryDate}` : ''}`,
          targetDashTab: 'wallet'
        });
      }
    });
  }

  // Travel requirements
  if (want('requirement')) {
    (state.travelRequirements || []).forEach(req => {
      if (
        (req.country || '').toLowerCase().includes(q) ||
        (req.destination || '').toLowerCase().includes(q) ||
        (req.visaRequirements || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `s-req-${req.id}`,
          kind: 'requirement',
          title: `${req.country || 'Requirement'}${req.destination ? ` — ${req.destination}` : ''}`,
          subtitle: `Travel Requirement (${(req.verificationStatus || 'needs_verification').replace(/_/g, ' ')})`,
          targetDashTab: 'requirements'
        });
      }
    });
  }

  // Loyalty memberships (STRICT PRIVACY: NEVER match or expose raw membershipNumber)
  if (want('loyalty')) {
    (state.loyaltyMemberships || []).forEach(l => {
      if (
        (l.programmeName || '').toLowerCase().includes(q) ||
        (l.provider || '').toLowerCase().includes(q) ||
        (l.tier || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `s-loy-${l.id}`,
          kind: 'loyalty',
          title: `${l.programmeName || 'Loyalty'} (${l.provider || 'Provider'})`,
          subtitle: `Loyalty · ${l.tier || 'Member'} · ${(l.pointsBalance ?? 0).toLocaleString()} pts`,
          targetDashTab: 'loyalty'
        });
      }
    });
  }

  // Travel inbox
  if (want('inbox')) {
    (state.travelInbox || []).forEach(ib => {
      if (
        (ib.fileName || '').toLowerCase().includes(q) ||
        (ib.extractedFields?.supplier || '').toLowerCase().includes(q) ||
        (ib.extractedFields?.bookingReference || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `s-ib-${ib.id}`,
          kind: 'inbox',
          title: ib.fileName || 'Inbox item',
          subtitle: `Travel Inbox (${(ib.lifecycle || 'received').replace(/_/g, ' ')}) · ${ib.extractedFields?.supplier || 'Unparsed'}`,
          targetDashTab: 'inbox'
        });
      }
    });
  }

  // Travel Tasks
  if (want('task')) {
    (state.travelTasks || []).forEach(task => {
      if (
        task.title.toLowerCase().includes(q) ||
        (task.description || '').toLowerCase().includes(q) ||
        task.category.toLowerCase().includes(q)
      ) {
        results.push({
          id: `s-task-${task.id}`,
          kind: 'task',
          title: task.title,
          subtitle: `Task (${task.completed ? 'Completed' : task.priority})${task.dueDate ? ` · Due ${task.dueDate}` : ''}${task.tripId ? ` · ${tripNameById.get(task.tripId) || ''}` : ''}`,
          targetDashTab: 'tasks'
        });
      }
    });
  }

  // Packing Templates
  if (want('packing_template')) {
    (state.packingTemplates || []).forEach(tpl => {
      if (
        tpl.name.toLowerCase().includes(q) ||
        (tpl.description || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `s-ptpl-${tpl.id}`,
          kind: 'packing_template',
          title: tpl.name,
          subtitle: `Packing Template · ${tpl.items.length} item(s)`,
          targetDashTab: 'packing'
        });
      }
    });
  }

  // Destinations
  if (want('destination')) {
    (state.destinations || []).forEach(dest => {
      if (
        dest.name.toLowerCase().includes(q) ||
        dest.country.toLowerCase().includes(q) ||
        (dest.city || '').toLowerCase().includes(q) ||
        (dest.notes || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `s-dest-${dest.id}`,
          kind: 'destination',
          title: dest.name,
          subtitle: `Destination · ${dest.country}${dest.favourite ? ' · Favourite' : ''}`,
          targetDashTab: 'atlas'
        });
      }
    });
  }

  // Journal Entries
  if (want('journal') && state.settings?.journalIncludeInGlobalSearch !== false) {
    const destNameById = new Map((state.destinations || []).map(d => [d.id, `${d.name} ${d.country}`]));
    (state.journalEntries || []).forEach(entry => {
      const linkedTripName = entry.tripId ? tripNameById.get(entry.tripId) || '' : '';
      const linkedDestName = entry.destinationId ? destNameById.get(entry.destinationId) || '' : '';
      if (
        entry.title.toLowerCase().includes(q) ||
        entry.body.toLowerCase().includes(q) ||
        (entry.destinationLabel || '').toLowerCase().includes(q) ||
        linkedTripName.toLowerCase().includes(q) ||
        linkedDestName.toLowerCase().includes(q) ||
        (entry.tags || []).some(tag => tag.toLowerCase().includes(q))
      ) {
        results.push({
          id: `s-jrn-${entry.id}`,
          kind: 'journal',
          title: entry.title,
          subtitle: `Journal (${entry.status}) · ${entry.date}${entry.tripId ? ` · ${tripNameById.get(entry.tripId) || ''}` : ''}`,
          targetDashTab: 'journal'
        });
      }
    });
  }

  return results.slice(0, limit);
}
