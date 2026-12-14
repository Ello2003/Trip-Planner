import type { Trip, WalletDocument } from '../types.ts';

export function maskDocumentReference(ref?: string): string {
  const clean = (ref || '').trim();
  if (!clean) return '—';
  if (clean.length <= 4) return '••••';
  const tail = clean.slice(-4);
  return `${'•'.repeat(Math.min(8, Math.max(2, clean.length - 4)))}${tail}`;
}

export type ExpiryState = 'expired' | 'critical' | 'expiring_soon' | 'valid' | 'no_expiry';

export interface DocumentExpiryAssessment {
  docId: string;
  daysRemaining: number | null;
  expiryState: ExpiryState;
  tripConflicts: { tripId: string; tripName: string; startDate: string; reason: string }[];
  verificationNote: string;
}

function diffDaysFromToday(dateIso: string, nowDate: Date): number | null {
  const target = new Date(`${dateIso}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const todayMidnight = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  return Math.round((target.getTime() - todayMidnight.getTime()) / 86400000);
}

/**
 * Evaluates wallet document expiry against configurable lead times and upcoming trips.
 * Always attaches an explicit verification reminder because destination 3-6 month passport rules
 * vary by country and must be verified officially.
 */
export function evaluateDocumentExpiry(
  doc: WalletDocument,
  trips: Trip[],
  primaryLeadDays = 180,
  secondaryLeadDays = 30,
  nowDate: Date = new Date()
): DocumentExpiryAssessment {
  const verificationNote =
    'Entry and passport validity rules (e.g., 3-month or 6-month buffer requirements) vary by destination and carrier. Confirm requirements with official government/airline sources.';

  const lead1 = doc.reminderDaysOverride ?? primaryLeadDays;
  const lead2 = Math.min(lead1, secondaryLeadDays);

  if (!doc.expiryDate) {
    return {
      docId: doc.id,
      daysRemaining: null,
      expiryState: 'no_expiry',
      tripConflicts: [],
      verificationNote
    };
  }

  const daysRemaining = diffDaysFromToday(doc.expiryDate, nowDate);
  let expiryState: ExpiryState = 'valid';
  if (daysRemaining !== null) {
    if (daysRemaining < 0) expiryState = 'expired';
    else if (daysRemaining <= lead2) expiryState = 'critical';
    else if (daysRemaining <= lead1) expiryState = 'expiring_soon';
  }

  const tripConflicts: DocumentExpiryAssessment['tripConflicts'] = [];
  const docExpiryMs = new Date(`${doc.expiryDate}T00:00:00`).getTime();

  trips.forEach(t => {
    if (t.status === 'cancelled' || t.status === 'completed' || t.status === 'archived' || t.isArchived) return;
    // Check relevance: either linked directly to trip, or holder is in trip.travellerIds, or no specific trip filter on personal ID
    const isPersonalId = doc.category === 'passport' || doc.category === 'visa' || doc.category === 'national_id' || doc.category === 'travel_insurance';
    const matchesTrip = doc.tripId === t.id || (doc.holderTravellerId && t.travellerIds?.includes(doc.holderTravellerId)) || (!doc.tripId && isPersonalId);
    if (!matchesTrip) return;

    const tripRefDate = t.endDate || t.startDate;
    if (!tripRefDate) return;
    const tripDateMs = new Date(`${tripRefDate}T00:00:00`).getTime();
    if (Number.isNaN(tripDateMs) || Number.isNaN(docExpiryMs)) return;

    const daysValidAfterTrip = Math.round((docExpiryMs - tripDateMs) / 86400000);
    if (daysValidAfterTrip < 0) {
      tripConflicts.push({
        tripId: t.id,
        tripName: t.name,
        startDate: t.startDate || tripRefDate,
        reason: `Expires ${Math.abs(daysValidAfterTrip)} day(s) before ${t.endDate ? 'trip ends' : 'departure'}`
      });
    } else if (doc.category === 'passport' && daysValidAfterTrip < lead1) {
      tripConflicts.push({
        tripId: t.id,
        tripName: t.name,
        startDate: t.startDate || tripRefDate,
        reason: `Only ${daysValidAfterTrip} day(s) validity remaining after ${t.endDate ? 'return' : 'departure'} (verify ${lead1}-day destination rule)`
      });
    }
  });

  return {
    docId: doc.id,
    daysRemaining,
    expiryState,
    tripConflicts,
    verificationNote
  };
}
