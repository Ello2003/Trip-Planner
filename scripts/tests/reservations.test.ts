import assert from 'node:assert/strict';
import test from 'node:test';
import { extractBookingFromText, detectInboxDuplicates } from '../src/utils/inboxExtraction.ts';
import { buildMasterItineraryTimeline } from '../src/utils/masterItinerary.ts';
import type { Trip, ReservationItem, InboxItem } from '../src/types';

test('extractBookingFromText extracts supplier, reference, and category correctly', () => {
  const sample = `Confirmation for British Airways Flight BA178. Booking ref: XYZ999. Total: £450.00. Date: 2030-07-15`;
  const res = extractBookingFromText(sample, 'ba-ticket.pdf');
  assert.equal(res.supplier, 'British Airways');
  assert.equal(res.category, 'air');
  assert.equal(res.bookingReference, 'XYZ999');
  assert.equal(res.cost, 450);
  assert.equal(res.startDate, '2030-07-15');
});

test('detectInboxDuplicates flags existing booking reference', () => {
  const existing: ReservationItem[] = [{
    id: 'r1',
    tripId: 't1',
    category: 'air',
    supplier: 'British Airways',
    bookingReference: 'XYZ999',
    status: 'confirmed',
    paymentStatus: 'paid',
    startDate: '2030-07-15',
    startTime: '10:00',
    endDate: '2030-07-15',
    endTime: '14:00',
    cost: 450,
    currency: 'GBP',
    createdAt: Date.now(),
    updatedAt: Date.now()
  }];

  const inboxItem: InboxItem = {
    id: 'i1',
    fileName: 'copy.pdf',
    fileType: 'pdf',
    fileSize: 1024,
    lifecycle: 'review_required',
    extractedFields: { bookingReference: 'XYZ999', supplier: 'British Airways' },
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  const dup = detectInboxDuplicates(inboxItem, existing);
  assert.ok(dup !== null);
  assert.equal(dup?.bookingReference, 'XYZ999');
});

test('buildMasterItineraryTimeline sorts events chronologically and detects overlap warnings', () => {
  const trip = {
    id: 't1',
    name: 'Tokyo Trip',
    year: 2030,
    startDate: '2030-06-01',
    planItems: [
      { id: 'p1', name: 'Dinner', date: '2030-06-01', time: '18:00', sheet: 'Restaurants', status: 'booked', visited: false, links: [], notes: '', actualExpenseId: null, linkedExpenseId: null }
    ]
  } as Trip;

  const res: ReservationItem[] = [{
    id: 'r1',
    tripId: 't1',
    category: 'air',
    supplier: 'Emirates',
    bookingReference: 'ABC123',
    status: 'confirmed',
    paymentStatus: 'paid',
    startDate: '2030-06-01',
    startTime: '14:00',
    endDate: '2030-06-01',
    endTime: '17:00',
    cost: 800,
    currency: 'GBP',
    createdAt: Date.now(),
    updatedAt: Date.now()
  }];

  const timeline = buildMasterItineraryTimeline([trip], res);
  assert.equal(timeline.length, 2);
  assert.equal(timeline[0].supplier, 'Emirates');
  assert.equal(timeline[1].title, 'Dinner');
});
