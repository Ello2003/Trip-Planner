import type { InboxItem, ReservationItem, Trip } from '../types.ts';

export interface ExtractionResult {
  supplier: string;
  category: 'air' | 'accommodation' | 'transport' | 'activity' | 'other';
  bookingReference: string;
  confirmationNumber: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  location: string;
  address: string;
  cost: number;
  currency: string;
  traveller: string;
  notes: string;
  confidence: number;
  missingFields: string[];
  inferred: string[];
}

export function extractBookingFromText(text: string, fileName: string): ExtractionResult {
  const lower = text.toLowerCase();
  let category: 'air' | 'accommodation' | 'transport' | 'activity' | 'other' = 'other';
  let supplier = 'Unknown Provider';
  let bookingReference = '';
  let confirmationNumber = '';
  let startDate = new Date().toISOString().slice(0, 10);
  let startTime = '12:00';
  let endDate = startDate;
  let endTime = '14:00';
  let location = '';
  let address = '';
  let cost = 150;
  let currency = 'GBP';
  let traveller = 'Primary Traveler';
  let notes = text.slice(0, 200);

  const missingFields: string[] = [];
  const inferred: string[] = [];
  let confidence = 0.65;

  // Category detection
  if (lower.includes('flight') || lower.includes('airline') || lower.includes('boarding pass') || lower.includes('pnr') || lower.includes('airways')) {
    category = 'air';
    confidence += 0.15;
  } else if (lower.includes('hotel') || lower.includes('room') || lower.includes('stay') || lower.includes('check-in') || lower.includes('accommodation') || lower.includes('resort')) {
    category = 'accommodation';
    confidence += 0.15;
  } else if (lower.includes('train') || lower.includes('rail') || lower.includes('car hire') || lower.includes('transfer') || lower.includes('bus') || lower.includes('ferry')) {
    category = 'transport';
    confidence += 0.15;
  } else if (lower.includes('tour') || lower.includes('ticket') || lower.includes('excursion') || lower.includes('activity') || lower.includes('restaurant') || lower.includes('museum')) {
    category = 'activity';
    confidence += 0.15;
  }

  // Supplier heuristics
  const knownSuppliers = ['British Airways', 'Emirates', 'Lufthansa', 'Marriott', 'Hilton', 'Hyatt', 'Airbnb', 'Trainline', 'Eurostar', 'Hertz', 'Avis', 'Viator', 'OpenTable', 'Booking.com', 'Expedia'];
  for (const s of knownSuppliers) {
    if (lower.includes(s.toLowerCase())) {
      supplier = s;
      confidence += 0.1;
      break;
    }
  }
  if (supplier === 'Unknown Provider' && fileName) {
    supplier = fileName.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
  }

  // Booking reference regex
  const refMatch = text.match(/(?:booking ref|confirmation|pnr|reference|booking id)[:#\s]+([A-Z0-9]{5,10})/i);
  if (refMatch) {
    bookingReference = refMatch[1].toUpperCase();
    confirmationNumber = bookingReference;
    confidence += 0.1;
  } else {
    bookingReference = 'BK-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    confirmationNumber = bookingReference;
    missingFields.push('bookingReference');
    inferred.push('Generated placeholder booking reference');
  }

  // Date regex YYYY-MM-DD or DD/MM/YYYY
  const dateMatch = text.match(/\b(20\d{2}[-/]\d{1,2}[-/]\d{1,2})\b/);
  if (dateMatch) {
    startDate = dateMatch[1].replace(/\//g, '-');
    endDate = startDate;
  } else {
    inferred.push('Defaulted start date to today');
  }

  // Cost regex
  const costMatch = text.match(/(?:total|cost|price|amount|due)[:\s£$€]*([\d,]+\.\d{2})/i) || text.match(/[£$€]\s*([\d,]+(?:\.\d{2})?)/);
  if (costMatch) {
    cost = parseFloat(costMatch[1].replace(/,/g, ''));
    if (text.includes('€')) currency = 'EUR';
    else if (text.includes('$')) currency = 'USD';
    else if (text.includes('£')) currency = 'GBP';
  } else {
    missingFields.push('cost');
    cost = 120.00;
  }

  return {
    supplier,
    category,
    bookingReference,
    confirmationNumber,
    startDate,
    startTime,
    endDate,
    endTime,
    location,
    address,
    cost,
    currency,
    traveller,
    notes,
    confidence: Math.min(1.0, Math.max(0.3, confidence)),
    missingFields,
    inferred
  };
}

export function detectInboxDuplicates(
  newItem: InboxItem,
  existingReservations: ReservationItem[],
  sensitivity: 'strict' | 'balanced' | 'relaxed' = 'balanced'
): ReservationItem | null {
  const fields = newItem.extractedFields;
  const ref = (fields.bookingReference || '').trim().toLowerCase();
  if (ref) {
    const exactRef = existingReservations.find(
      r => (r.bookingReference || '').trim().toLowerCase() === ref
    );
    if (exactRef) return exactRef;
  }

  if (sensitivity === 'strict') return null;

  const supplier = (fields.supplier || '').trim().toLowerCase();
  const startDate = (fields.startDate || '').trim();
  if (supplier && startDate) {
    const sameSupplierDate = existingReservations.find(
      r =>
        (r.supplier || '').trim().toLowerCase() === supplier &&
        (r.startDate || '').trim() === startDate
    );
    if (sameSupplierDate) return sameSupplierDate;
  }

  if (sensitivity === 'relaxed') {
    const cost = Number(fields.cost || 0);
    const loc = (fields.location || '').trim().toLowerCase();
    return (
      existingReservations.find(r => {
        const sameDate = startDate && (r.startDate || '').trim() === startDate;
        const fuzzySupplier =
          supplier &&
          ((r.supplier || '').toLowerCase().includes(supplier) ||
            supplier.includes((r.supplier || '').toLowerCase()));
        const sameCost = cost > 0 && Math.abs((r.cost || 0) - cost) < 1;
        const sameLoc = loc && (r.location || '').toLowerCase().includes(loc);
        return Boolean(sameDate && (fuzzySupplier || (sameCost && sameLoc)));
      }) || null
    );
  }

  return null;
}

/**
 * Uncertain extracted confirmations NEVER auto-approve into Reservation Centre.
 * Manual review is strictly required whenever confidence is below threshold or fields are missing.
 */
export function isLowConfidenceReview(
  item: Pick<InboxItem, 'extractedFields'>,
  confidenceThreshold = 0.75
): boolean {
  const conf = item.extractedFields?.confidence ?? 0;
  const threshold = Math.max(0.5, Math.min(0.95, confidenceThreshold));
  return conf < threshold || (item.extractedFields?.missingFields?.length || 0) > 0;
}

export function formatImportedRecordName(
  fields: Pick<ExtractionResult, 'supplier' | 'category' | 'bookingReference' | 'location'>,
  fileName: string,
  format: 'supplier_dest' | 'category_ref' | 'filename' = 'supplier_dest'
): string {
  if (format === 'filename') return fileName || fields.supplier;
  if (format === 'category_ref') {
    const refPart = fields.bookingReference ? ` · ${fields.bookingReference}` : '';
    return `${fields.category.toUpperCase()}${refPart}`;
  }
  const destPart = fields.location ? ` · ${fields.location}` : '';
  return `${fields.supplier}${destPart}`;
}

export function suggestTripForInboxItem(
  fields: Pick<ExtractionResult, 'startDate' | 'location'>,
  trips: Trip[]
): string | null {
  const activeTrips = (trips || []).filter(t => !t.isArchived && t.status !== 'cancelled');
  const startDate = fields.startDate;
  if (startDate) {
    const dateMatch = activeTrips.find(
      t => t.startDate && t.endDate && startDate >= t.startDate && startDate <= t.endDate
    );
    if (dateMatch) return dateMatch.id;
  }
  const loc = (fields.location || '').trim().toLowerCase();
  if (loc) {
    const locMatch = activeTrips.find(
      t =>
        (t.country && loc.includes(t.country.toLowerCase())) ||
        (t.name && loc.includes(t.name.toLowerCase()))
    );
    if (locMatch) return locMatch.id;
  }
  return null;
}
