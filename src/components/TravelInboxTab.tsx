import React, { useState } from 'react';
import { InboxItem, ReservationItem, Settings, Trip } from '../types';
import {
  extractBookingFromText,
  detectInboxDuplicates,
  isLowConfidenceReview,
  formatImportedRecordName,
  suggestTripForInboxItem
} from '../utils/inboxExtraction';
import { uid } from '../utils/helpers';
import { putDocBlob } from '../utils/docStore';
import {
  Inbox,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Eye,
  Trash2,
  Link2
} from 'lucide-react';

interface TravelInboxTabProps {
  inbox: InboxItem[];
  trips: Trip[];
  reservations: ReservationItem[];
  settings?: Settings;
  onUpdateInbox: (nextInbox: InboxItem[]) => void;
  onCreateReservation: (res: ReservationItem) => void;
  onUpdateReservations?: (nextRes: ReservationItem[]) => void;
  onShowToast: (msg: string) => void;
}

export const TravelInboxTab: React.FC<TravelInboxTabProps> = ({
  inbox,
  trips,
  reservations,
  settings,
  onUpdateInbox,
  onCreateReservation,
  onUpdateReservations,
  onShowToast
}) => {
  const dupSensitivity = settings?.inboxDuplicateSensitivity || 'balanced';
  const confThreshold = settings?.inboxExtractionConfidenceThreshold ?? 0.75;
  const shouldSuggestTrip = settings?.inboxSuggestTripAssociation !== false;
  const namingFormat = settings?.inboxAutoNamingFormat || 'supplier_dest';
  const [selectedItem, setSelectedItem] = useState<InboxItem | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [activeTabFilter, setActiveTabFilter] = useState<string>('all');
  const [isDragging, setIsDragging] = useState(false);

  const ingestFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;
    const createdItems: InboxItem[] = [];

    for (const file of files) {
      const blobId = uid('iblob');
      try {
        await putDocBlob(blobId, trips[0]?.id || 'inbox', file.name, file.type || 'application/octet-stream', file);
      } catch {
        // Fallback if IndexedDB unavailable
      }
      let content = '';
      if (file.type.startsWith('text/') || file.name.toLowerCase().endsWith('.txt') || file.name.toLowerCase().endsWith('.eml')) {
        content = await file.text();
      }
      const extraction = extractBookingFromText(content || file.name, file.name);
      const suggestedTripId = shouldSuggestTrip ? suggestTripForInboxItem(extraction, trips) : null;
      const item: InboxItem = {
        id: uid('inbox'),
        tripId: suggestedTripId || trips[0]?.id || null,
        fileName: file.name,
        fileType: file.type.includes('pdf') ? 'pdf' : file.type.startsWith('image/') ? 'image' : 'text',
        mimeType: file.type,
        fileSize: file.size,
        blobId,
        extractedText: content,
        lifecycle: 'review_required',
        extractedFields: extraction,
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      const dup = detectInboxDuplicates(item, reservations, dupSensitivity);
      if (dup) item.lifecycle = 'duplicate_suspected';
      createdItems.push(item);
    }

    onUpdateInbox([...createdItems, ...inbox]);
    onShowToast(`Added ${createdItems.length} file(s) to Travel Inbox`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      ingestFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      ingestFiles(e.dataTransfer.files);
    }
  };

  const handlePasteConfirmation = () => {
    if (!pastedText.trim()) return;
    const extraction = extractBookingFromText(pastedText, 'pasted-confirmation.txt');
    const suggestedTripId = shouldSuggestTrip ? suggestTripForInboxItem(extraction, trips) : null;
    const displayFileName =
      namingFormat === 'filename'
        ? 'Pasted Confirmation.txt'
        : formatImportedRecordName(extraction, 'Pasted Confirmation.txt', namingFormat);
    const newItem: InboxItem = {
      id: uid('inbox'),
      tripId: suggestedTripId || trips[0]?.id || null,
      fileName: displayFileName,
      fileType: 'text',
      fileSize: pastedText.length,
      extractedText: pastedText,
      lifecycle: 'review_required',
      extractedFields: extraction,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    const dup = detectInboxDuplicates(newItem, reservations, dupSensitivity);
    if (dup) newItem.lifecycle = 'duplicate_suspected';

    onUpdateInbox([newItem, ...inbox]);
    setPastedText('');
    onShowToast('Pasted confirmation added to Travel Inbox');
  };

  const handleApprove = (item: InboxItem) => {
    const tripId = item.tripId || trips[0]?.id || 'default';
    const fields = item.extractedFields;
    const newRes: ReservationItem = {
      id: uid('res'),
      tripId,
      category: fields.category || 'other',
      supplier: fields.supplier || 'Unknown Supplier',
      bookingReference: fields.bookingReference || 'BK-NEW',
      status: 'confirmed',
      paymentStatus: 'paid',
      startDate: fields.startDate || null,
      startTime: fields.startTime || null,
      endDate: fields.endDate || null,
      endTime: fields.endTime || null,
      location: fields.location || '',
      address: fields.address || '',
      cost: fields.cost ?? 0,
      currency: fields.currency || 'GBP',
      notes: fields.notes || '',
      documentIds: item.blobId ? [item.blobId] : [],
      sourceInboxId: item.id,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      changeHistory: [{ id: uid('ch'), ts: Date.now(), action: 'created_from_inbox', details: `Approved from ${item.fileName}` }]
    };

    onCreateReservation(newRes);
    const updated = inbox.map(i =>
      i.id === item.id
        ? { ...i, lifecycle: 'approved' as const, approvedReservationId: newRes.id, extractedFields: fields, tripId, updatedAt: Date.now() }
        : i
    );
    onUpdateInbox(updated);
    setSelectedItem(null);
    onShowToast('Reservation approved and created successfully');
  };

  const handleAttachToExisting = (item: InboxItem, existingRes: ReservationItem) => {
    if (onUpdateReservations) {
      const nextDocs = item.blobId
        ? Array.from(new Set([...(existingRes.documentIds || []), item.blobId]))
        : existingRes.documentIds;
      onUpdateReservations(
        reservations.map(r =>
          r.id === existingRes.id
            ? {
                ...r,
                documentIds: nextDocs,
                updatedAt: Date.now(),
                changeHistory: [
                  { id: uid('ch'), ts: Date.now(), action: 'inbox_doc_attached', details: `Attached document ${item.fileName} from Travel Inbox` },
                  ...(r.changeHistory || [])
                ]
              }
            : r
        )
      );
    }
    onUpdateInbox(
      inbox.map(i =>
        i.id === item.id
          ? { ...i, lifecycle: 'filed', approvedReservationId: existingRes.id, updatedAt: Date.now() }
          : i
      )
    );
    setSelectedItem(null);
    onShowToast(`Attached ${item.fileName} to existing reservation ${existingRes.bookingReference}`);
  };

  const filteredItems = inbox.filter(i => {
    if (activeTabFilter === 'all') return true;
    return i.lifecycle === activeTabFilter;
  });

  const duplicateMatch = selectedItem ? detectInboxDuplicates(selectedItem, reservations, dupSensitivity) : null;

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '20px' }}>
        <div>
          <div className="workspace-kicker">Travel Intake & Confirmations</div>
          <h1 className="detail-title">Travel Inbox</h1>
          <p className="detail-sub">
            Ingest booking confirmations, PDFs, and screenshots with IndexedDB file persistence and duplicate detection before committing to Reservations.
          </p>
        </div>
      </div>

      {/* Upload & Paste Control Panel */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '20px', marginBottom: '24px' }}>
        <div
          onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          style={{
            background: isDragging ? '#faf4e6' : 'var(--paper-raised)',
            border: isDragging ? '2px dashed var(--brass)' : '1px solid var(--paper-edge)',
            borderRadius: '12px',
            padding: '20px'
          }}
        >
          <h3 style={{ fontSize: '15px', fontWeight: 650, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Upload size={16} /> Drag & Drop or Upload Files
          </h3>
          <p style={{ fontSize: '12px', color: 'var(--ink-soft)', marginBottom: '14px' }}>
            Drop PDF confirmations, tickets, or screenshots here. Binaries are saved locally in IndexedDB and structured fields extracted for verification.
          </p>
          <label className="btn primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <Upload size={14} /> Select Files
            <input type="file" multiple accept=".pdf,.txt,.eml,.png,.jpg,.jpeg" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
        </div>

        <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '12px', padding: '20px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 650, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileText size={16} /> Paste Confirmation Text
          </h3>
          <div style={{ display: 'flex', gap: '8px', flexDirection: 'column' }}>
            <textarea
              value={pastedText}
              onChange={e => setPastedText(e.target.value)}
              placeholder="Paste airline, rail, or hotel confirmation email text here…"
              style={{ width: '100%', height: '68px', padding: '8px', fontSize: '12px' }}
            />
            <button type="button" className="btn primary" onClick={handlePasteConfirmation} style={{ alignSelf: 'flex-end' }}>
              Import Confirmation
            </button>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="tab-bar" style={{ marginBottom: '16px' }}>
        {['all', 'review_required', 'duplicate_suspected', 'approved', 'filed'].map(tab => (
          <button
            key={tab}
            type="button"
            className={`tab-btn ${activeTabFilter === tab ? 'active' : ''}`}
            onClick={() => setActiveTabFilter(tab)}
            style={{ textTransform: 'capitalize' }}
          >
            {tab.replace(/_/g, ' ')} ({inbox.filter(i => tab === 'all' || i.lifecycle === tab).length})
          </button>
        ))}
      </div>

      {/* Inbox Items List */}
      <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '12px', overflow: 'hidden' }}>
        {filteredItems.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--ink-soft)' }}>
            <Inbox size={32} style={{ opacity: 0.4, marginBottom: '12px' }} />
            <p>No items in Travel Inbox matching this filter.</p>
          </div>
        ) : (
          <table className="exp-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Source</th>
                <th>Supplier / Category</th>
                <th>Reference</th>
                <th>Confidence</th>
                <th>Lifecycle</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map(item => {
                const dup = detectInboxDuplicates(item, reservations, dupSensitivity);
                const conf = item.extractedFields.confidence ?? 0.6;
                const lowConf = isLowConfidenceReview(item, confThreshold);
                return (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 550 }}>
                      {formatImportedRecordName(
                        {
                          supplier: item.extractedFields.supplier || item.fileName,
                          category: item.extractedFields.category || 'other',
                          bookingReference: item.extractedFields.bookingReference || '',
                          location: item.extractedFields.location || ''
                        },
                        item.fileName,
                        namingFormat
                      )}
                    </td>
                    <td>
                      {item.extractedFields.supplier || 'Unparsed'} <span style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>({item.extractedFields.category || 'other'})</span>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{item.extractedFields.bookingReference || '—'}</td>
                    <td>
                      <span style={{ color: !lowConf && conf >= confThreshold ? '#35695c' : '#9a5800', fontWeight: 600 }}>
                        {Math.round(conf * 100)}%
                      </span>
                      {lowConf && item.lifecycle !== 'approved' && item.lifecycle !== 'filed' && (
                        <span style={{ marginLeft: '6px', fontSize: '10.5px', color: '#9a5800' }}>
                          Review
                        </span>
                      )}
                      {dup && item.lifecycle !== 'approved' && item.lifecycle !== 'filed' && (
                        <span title={`Matches existing booking ${dup.bookingReference}`} style={{ marginLeft: '6px', color: 'var(--red)' }}>
                          <AlertTriangle size={14} style={{ display: 'inline' }} />
                        </span>
                      )}
                    </td>
                    <td>
                      <span style={{
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        background: item.lifecycle === 'approved' || item.lifecycle === 'filed' ? '#e6f4ea' : item.lifecycle === 'duplicate_suspected' ? '#fdecea' : '#fef7e0',
                        color: item.lifecycle === 'approved' || item.lifecycle === 'filed' ? '#137333' : item.lifecycle === 'duplicate_suspected' ? '#a63a2e' : '#9a5800',
                        textTransform: 'capitalize'
                      }}>
                        {item.lifecycle.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => setSelectedItem(item)}>
                          <Eye size={12} /> Review
                        </button>
                        {item.lifecycle !== 'approved' && item.lifecycle !== 'filed' && !dup && (
                          <button type="button" className="btn-primary btn-sm" onClick={() => handleApprove(item)}>
                            <CheckCircle2 size={12} /> Approve
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          style={{ color: 'var(--red)' }}
                          onClick={() => {
                            onUpdateInbox(inbox.filter(x => x.id !== item.id));
                            onShowToast('Removed item from Travel Inbox');
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Review & Duplicate Resolution Modal */}
      {selectedItem && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Review Extracted Booking">
          <div className="modal-box wide">
            <h3>Review Extracted Booking</h3>
            <p style={{ fontSize: '12px', color: 'var(--ink-soft)', marginBottom: '16px' }}>
              Verify extracted fields from <strong>{selectedItem.fileName}</strong> before committing to the Reservation Centre.
            </p>

            {duplicateMatch && selectedItem.lifecycle !== 'approved' && selectedItem.lifecycle !== 'filed' && (
              <div style={{ marginBottom: '16px', padding: '12px 14px', borderRadius: '8px', background: '#fdecea', border: '1px solid #f5c2c0', fontSize: '12.5px' }}>
                <div style={{ fontWeight: 600, color: 'var(--red)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                  <AlertTriangle size={15} /> Potential Duplicate Detected: {duplicateMatch.supplier} ({duplicateMatch.bookingReference})
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="button" className="btn-primary btn-sm" onClick={() => handleAttachToExisting(selectedItem, duplicateMatch)}>
                    <Link2 size={12} /> Attach Document to Existing & Mark Filed
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => {
                      onUpdateInbox(inbox.map(i => (i.id === selectedItem.id ? { ...i, lifecycle: 'rejected', updatedAt: Date.now() } : i)));
                      setSelectedItem(null);
                      onShowToast('Duplicate dismissed');
                    }}
                  >
                    Dismiss as Duplicate
                  </button>
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '16px' }}>
              <div className="field">
                <label>Supplier / Provider</label>
                <input
                  type="text"
                  value={selectedItem.extractedFields.supplier || ''}
                  onChange={e => setSelectedItem({
                    ...selectedItem,
                    extractedFields: { ...selectedItem.extractedFields, supplier: e.target.value }
                  })}
                />
              </div>

              <div className="field">
                <label>Category</label>
                <select
                  value={selectedItem.extractedFields.category || 'other'}
                  onChange={e => setSelectedItem({
                    ...selectedItem,
                    extractedFields: { ...selectedItem.extractedFields, category: e.target.value as any }
                  })}
                >
                  <option value="air">Air Travel</option>
                  <option value="accommodation">Accommodation</option>
                  <option value="transport">Ground Transport</option>
                  <option value="activity">Activity & Experience</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div className="field">
                <label>Booking Reference</label>
                <input
                  type="text"
                  value={selectedItem.extractedFields.bookingReference || ''}
                  onChange={e => setSelectedItem({
                    ...selectedItem,
                    extractedFields: { ...selectedItem.extractedFields, bookingReference: e.target.value }
                  })}
                />
              </div>

              <div className="field">
                <label>Trip Association</label>
                <select
                  value={selectedItem.tripId || ''}
                  onChange={e => setSelectedItem({ ...selectedItem, tripId: e.target.value })}
                >
                  {trips.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.year})</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Start Date</label>
                <input
                  type="date"
                  value={selectedItem.extractedFields.startDate || ''}
                  onChange={e => setSelectedItem({
                    ...selectedItem,
                    extractedFields: { ...selectedItem.extractedFields, startDate: e.target.value }
                  })}
                />
              </div>

              <div className="field">
                <label>Cost & Currency</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="number"
                    value={selectedItem.extractedFields.cost || 0}
                    onChange={e => setSelectedItem({
                      ...selectedItem,
                      extractedFields: { ...selectedItem.extractedFields, cost: parseFloat(e.target.value) || 0 }
                    })}
                  />
                  <input
                    type="text"
                    value={selectedItem.extractedFields.currency || 'GBP'}
                    onChange={e => setSelectedItem({
                      ...selectedItem,
                      extractedFields: { ...selectedItem.extractedFields, currency: e.target.value }
                    })}
                    style={{ width: '75px' }}
                  />
                </div>
              </div>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn-ghost" onClick={() => setSelectedItem(null)}>Close</button>
              <button type="button" className="btn-primary" onClick={() => handleApprove(selectedItem)}>
                {duplicateMatch ? 'Create Separate Reservation Anyway' : 'Approve & Create Reservation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
