import React, { useState, useMemo } from 'react';
import type {
  LoyaltyMembership,
  Settings,
  TravellerProfile,
  Trip,
  WalletDocCategory,
  WalletDocument
} from '../types';
import { uid } from '../utils/helpers';
import { DOC_MAX_BYTES, deleteDocBlob, formatDocSize, getDocBlob, putDocBlob } from '../utils/docStore';
import { evaluateDocumentExpiry, maskDocumentReference } from '../utils/travelWallet';
import {
  WalletCards,
  Plus,
  Eye,
  EyeOff,
  Download,
  ExternalLink,
  Trash2,
  AlertTriangle,
  ShieldCheck,
  Upload,
  FileText,
  Award,
  Phone,
  Briefcase
} from 'lucide-react';

interface TravelWalletTabProps {
  documents: WalletDocument[];
  travellers: TravellerProfile[];
  trips: Trip[];
  loyaltyMemberships?: LoyaltyMembership[];
  settings: Settings;
  onUpdateDocuments: (next: WalletDocument[]) => void;
  onNavigateTab?: (tab: 'loyalty' | 'travellers') => void;
  onShowToast: (msg: string) => void;
}

const WALLET_CATEGORIES: { value: WalletDocCategory; label: string }[] = [
  { value: 'passport', label: 'Passport' },
  { value: 'visa', label: 'Visa / ETA / ESTA' },
  { value: 'national_id', label: 'National ID' },
  { value: 'driving_licence', label: 'Driving Licence' },
  { value: 'idp', label: 'International Driving Permit (IDP)' },
  { value: 'travel_insurance', label: 'Travel Insurance' },
  { value: 'health_vaccination', label: 'Health / Vaccination' },
  { value: 'membership_card', label: 'Membership Card' },
  { value: 'flight_ticket', label: 'Flight Ticket / Boarding' },
  { value: 'rail_ticket', label: 'Rail / Coach Ticket' },
  { value: 'hotel_confirmation', label: 'Hotel Confirmation' },
  { value: 'car_hire', label: 'Car Hire Agreement' },
  { value: 'cruise', label: 'Cruise / Ferry Ticket' },
  { value: 'emergency_contact', label: 'Emergency Contact Sheet' },
  { value: 'other', label: 'Other Document' }
];

export const TravelWalletTab: React.FC<TravelWalletTabProps> = ({
  documents,
  travellers,
  trips,
  loyaltyMemberships = [],
  settings,
  onUpdateDocuments,
  onNavigateTab,
  onShowToast
}) => {
  const [walletSection, setWalletSection] = useState<'documents' | 'loyalty' | 'emergency' | 'trip_wallet'>('documents');
  const [filterMode, setFilterMode] = useState<'all' | 'expiring' | 'expired' | 'metadata_only'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [travellerFilter, setTravellerFilter] = useState<string>('all');
  const [selectedTripId, setSelectedTripId] = useState<string>(
    () => trips.find(t => t.status === 'upcoming' && !t.isArchived)?.id || trips[0]?.id || ''
  );
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [showAddModal, setShowAddModal] = useState(false);

  // Add/Edit form
  const [editing, setEditing] = useState<WalletDocument | null>(null);
  const [docCategory, setDocCategory] = useState<WalletDocCategory>('passport');
  const [docName, setDocName] = useState('');
  const [docCountry, setDocCountry] = useState('');
  const [docAuthority, setDocAuthority] = useState('');
  const [docHolderId, setDocHolderId] = useState(travellers[0]?.id || '');
  const [docTripId, setDocTripId] = useState('');
  const [docIssueDate, setDocIssueDate] = useState('');
  const [docExpiryDate, setDocExpiryDate] = useState('');
  const [docRef, setDocRef] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [docStatus, setDocStatus] = useState<WalletDocument['verificationStatus']>('verified');
  const [docReminderOverride, setDocReminderOverride] = useState('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const maskByDefault = settings.maskSensitiveWalletInUI !== false;
  const lead1 = settings.documentExpiryReminderDays ?? 180;
  const lead2 = settings.secondaryReminderDays ?? 30;

  const evaluations = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateDocumentExpiry>>();
    documents.forEach(d => map.set(d.id, evaluateDocumentExpiry(d, trips, lead1, lead2)));
    return map;
  }, [documents, trips, lead1, lead2]);

  const filteredDocs = useMemo(() => {
    return documents.filter(d => {
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;
      if (travellerFilter !== 'all' && d.holderTravellerId !== travellerFilter) return false;
      const ev = evaluations.get(d.id);
      if (filterMode === 'expired') return ev?.expiryState === 'expired';
      if (filterMode === 'expiring') {
        return ev?.expiryState === 'critical' || ev?.expiryState === 'expiring_soon' || (ev?.tripConflicts.length || 0) > 0;
      }
      if (filterMode === 'metadata_only') return !d.blobId;
      return true;
    });
  }, [documents, categoryFilter, travellerFilter, filterMode, evaluations]);

  const expiredCount = useMemo(
    () => documents.filter(d => evaluations.get(d.id)?.expiryState === 'expired').length,
    [documents, evaluations]
  );
  const expiringCount = useMemo(
    () =>
      documents.filter(d => {
        const ev = evaluations.get(d.id);
        return ev?.expiryState === 'critical' || ev?.expiryState === 'expiring_soon' || (ev?.tripConflicts.length || 0) > 0;
      }).length,
    [documents, evaluations]
  );

  // Contextual Trip Wallet (references existing records without duplicating anything)
  const selectedTrip = useMemo(
    () => trips.find(t => t.id === selectedTripId) || null,
    [trips, selectedTripId]
  );

  const tripContextualDocs = useMemo(() => {
    if (!selectedTrip) return [];
    const holderSet = new Set(selectedTrip.travellerIds || []);
    return documents.filter(d => {
      if (d.tripId === selectedTrip.id) return true;
      if (d.holderTravellerId && holderSet.has(d.holderTravellerId)) return true;
      if (!d.tripId && (d.category === 'passport' || d.category === 'travel_insurance' || d.category === 'visa' || d.category === 'national_id')) {
        return true;
      }
      return false;
    });
  }, [documents, selectedTrip]);

  const openNew = () => {
    setEditing(null);
    setDocCategory('passport');
    setDocName('');
    setDocCountry('');
    setDocAuthority('');
    setDocHolderId(travellers[0]?.id || '');
    setDocTripId('');
    setDocIssueDate('');
    setDocExpiryDate('');
    setDocRef('');
    setDocNotes('');
    setDocStatus('verified');
    setDocReminderOverride('');
    setPendingFile(null);
    setShowAddModal(true);
  };

  const openEdit = (d: WalletDocument) => {
    setEditing(d);
    setDocCategory(d.category);
    setDocName(d.name);
    setDocCountry(d.issuingCountry || '');
    setDocAuthority(d.issuingAuthority || '');
    setDocHolderId(d.holderTravellerId || '');
    setDocTripId(d.tripId || '');
    setDocIssueDate(d.issueDate || '');
    setDocExpiryDate(d.expiryDate || '');
    setDocRef(d.referenceNumber || '');
    setDocNotes(d.notes || '');
    setDocStatus(d.verificationStatus);
    setDocReminderOverride(d.reminderDaysOverride != null ? String(d.reminderDaysOverride) : '');
    setPendingFile(null);
    setShowAddModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docName.trim()) {
      onShowToast('Document name is required.');
      return;
    }
    if (pendingFile && pendingFile.size > DOC_MAX_BYTES) {
      onShowToast(`Attachment exceeds limit (${formatDocSize(DOC_MAX_BYTES)}).`);
      return;
    }
    setSaving(true);
    try {
      let blobId = editing?.blobId || null;
      let fileName = editing?.fileName;
      let mimeType = editing?.mimeType;
      let size = editing?.size;

      if (pendingFile) {
        const newBlobId = uid('wblob');
        await putDocBlob(newBlobId, docTripId || 'wallet', pendingFile.name, pendingFile.type || 'application/octet-stream', pendingFile);
        blobId = newBlobId;
        fileName = pendingFile.name;
        mimeType = pendingFile.type || 'application/octet-stream';
        size = pendingFile.size;
      }

      const record: WalletDocument = {
        id: editing?.id || uid('wdoc'),
        category: docCategory,
        name: docName.trim(),
        issuingCountry: docCountry.trim() || undefined,
        issuingAuthority: docAuthority.trim() || undefined,
        holderTravellerId: docHolderId || null,
        tripId: docTripId || null,
        issueDate: docIssueDate || null,
        expiryDate: docExpiryDate || null,
        referenceNumber: docRef.trim() || undefined,
        blobId,
        fileName,
        mimeType,
        size,
        notes: docNotes.trim() || undefined,
        verificationStatus: docStatus,
        reminderDaysOverride: docReminderOverride.trim() ? Math.max(1, Number(docReminderOverride)) : null,
        createdAt: editing?.createdAt || Date.now(),
        updatedAt: Date.now()
      };

      const next = editing ? documents.map(d => (d.id === editing.id ? record : d)) : [record, ...documents];
      onUpdateDocuments(next);
      setShowAddModal(false);
      onShowToast(editing ? `Updated ${record.name}` : `Added ${record.name} to Travel Wallet`);
    } catch (err) {
      console.error(err);
      onShowToast('Could not save document attachment.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenFile = async (d: WalletDocument, download = false) => {
    if (!d.blobId) return;
    const blob = await getDocBlob(d.blobId);
    if (!blob) {
      onShowToast('Binary attachment not found in local IndexedDB on this device.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    if (download) {
      a.download = d.fileName || `${d.name}.bin`;
    } else {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const handleDelete = async (d: WalletDocument) => {
    if (d.blobId) {
      try {
        await deleteDocBlob(d.blobId);
      } catch (_) {}
    }
    onUpdateDocuments(documents.filter(x => x.id !== d.id));
    onShowToast(`Removed ${d.name} from Travel Wallet`);
  };

  const renderDocumentCard = (d: WalletDocument) => {
    const ev = evaluations.get(d.id);
    const holder = travellers.find(t => t.id === d.holderTravellerId);
    const trip = trips.find(t => t.id === d.tripId);
    const isRevealed = Boolean(revealedIds[d.id]);
    const showRaw = !maskByDefault || isRevealed;

    const badgeClass =
      ev?.expiryState === 'expired'
        ? 'border-red-200 bg-red-50 text-red-800'
        : ev?.expiryState === 'critical'
        ? 'border-red-200 bg-red-50 text-red-700'
        : ev?.expiryState === 'expiring_soon'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-emerald-200 bg-emerald-50 text-emerald-800';

    return (
      <div key={d.id} className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-[var(--line)] bg-[var(--cream)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--ink)]">
                {d.category.replace(/_/g, ' ')}
              </span>
              <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${badgeClass}`}>
                {ev?.expiryState === 'no_expiry'
                  ? 'No Expiry'
                  : ev?.expiryState === 'expired'
                  ? 'Expired'
                  : ev?.daysRemaining != null
                  ? `${ev.daysRemaining}d remaining`
                  : 'Valid'}
              </span>
              {!d.blobId && (
                <span className="rounded border border-[var(--line)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
                  Metadata only
                </span>
              )}
            </div>
            <h3 className="mt-1.5 font-serif text-base font-medium text-[var(--ink)]">{d.name}</h3>
            <div className="mt-0.5 text-xs text-[var(--muted)]">
              {holder ? `Holder: ${holder.preferredName}` : 'Unassigned holder'}
              {d.issuingCountry ? ` · ${d.issuingCountry}` : ''}
              {trip ? ` · Trip: ${trip.name}` : ''}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => openEdit(d)}
              className="rounded px-2 py-1 text-xs text-[var(--muted)] hover:bg-[var(--cream)] hover:text-[var(--ink)]"
            >
              Edit
            </button>
            <button
              onClick={() => handleDelete(d)}
              className="rounded p-1.5 text-[var(--muted)] hover:bg-red-50 hover:text-red-700"
              title="Remove document"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-[var(--muted)]">Reference / Policy</span>
              {d.referenceNumber && maskByDefault && (
                <button
                  onClick={() => setRevealedIds(prev => ({ ...prev, [d.id]: !prev[d.id] }))}
                  className="inline-flex items-center gap-1 text-[10px] text-[var(--accent)] hover:underline"
                >
                  {isRevealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  {isRevealed ? 'Mask' : 'Reveal'}
                </button>
              )}
            </div>
            <div className="mt-0.5 font-mono text-xs text-[var(--ink)]">
              {showRaw ? d.referenceNumber || '—' : maskDocumentReference(d.referenceNumber)}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 p-2.5">
            <div className="font-mono text-[10px] uppercase text-[var(--muted)]">Recorded Issue / Expiry</div>
            <div className="mt-0.5 font-mono text-xs text-[var(--ink)]">
              {d.issueDate || '—'} → {d.expiryDate || 'No expiry'}
            </div>
          </div>
        </div>

        {ev && ev.tripConflicts.length > 0 && (
          <div className="mt-3 space-y-1 rounded-lg border border-red-200 bg-red-50/70 p-2.5 text-xs text-red-900">
            <div className="font-mono text-[10px] uppercase font-semibold">
              Calculated Trip Validity Guidance (Verify Officially)
            </div>
            {ev.tripConflicts.map(c => (
              <div key={c.tripId} className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700" />
                <span>
                  <strong>{c.tripName}:</strong> {c.reason}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2.5">
          {d.blobId ? (
            <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
              <FileText className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="max-w-[180px] truncate">{d.fileName}</span>
              {d.size ? <span className="font-mono text-[10px]">({formatDocSize(d.size)})</span> : null}
            </div>
          ) : (
            <span className="text-[11px] text-[var(--muted)]">No file uploaded (metadata record)</span>
          )}

          {d.blobId && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => handleOpenFile(d, false)}
                className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--ink)] hover:bg-[var(--cream)]"
              >
                <ExternalLink className="h-3 w-3" /> Open
              </button>
              <button
                onClick={() => handleOpenFile(d, true)}
                className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--ink)] hover:bg-[var(--cream)]"
              >
                <Download className="h-3 w-3" /> Download
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--accent)]">
            Unified Travel Wallet & Privacy Vault
          </span>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[var(--ink)]">
            Travel Wallet
          </h2>
          <p className="mt-0.5 text-sm text-[var(--muted)]">
            Documents, loyalty cards, insurance & emergency contacts, and contextual trip wallets — masked by default and excluded from global search & AI output.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--paper)] hover:opacity-95"
        >
          <Plus className="h-3.5 w-3.5" /> Add Wallet Document
        </button>
      </div>

      {/* Unified Wallet Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        <button
          onClick={() => setWalletSection('documents')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
            walletSection === 'documents'
              ? 'bg-[var(--navy)] text-[var(--paper)]'
              : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--cream)]'
          }`}
        >
          <WalletCards className="h-3.5 w-3.5" /> Documents & Expiry ({documents.length})
        </button>
        <button
          onClick={() => setWalletSection('trip_wallet')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
            walletSection === 'trip_wallet'
              ? 'bg-[var(--navy)] text-[var(--paper)]'
              : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--cream)]'
          }`}
        >
          <Briefcase className="h-3.5 w-3.5" /> Contextual Trip Wallet
        </button>
        <button
          onClick={() => setWalletSection('loyalty')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
            walletSection === 'loyalty'
              ? 'bg-[var(--navy)] text-[var(--paper)]'
              : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--cream)]'
          }`}
        >
          <Award className="h-3.5 w-3.5" /> Loyalty Cards ({loyaltyMemberships.length})
        </button>
        <button
          onClick={() => setWalletSection('emergency')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
            walletSection === 'emergency'
              ? 'bg-[var(--navy)] text-[var(--paper)]'
              : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--cream)]'
          }`}
        >
          <Phone className="h-3.5 w-3.5" /> Insurance & Emergency
        </button>
      </div>

      {/* SECTION 1: DOCUMENTS & EXPIRY */}
      {walletSection === 'documents' && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">Total Documents</div>
              <div className="mt-1 font-serif text-2xl text-[var(--ink)]">{documents.length}</div>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">Expiring ({lead1}d) / Conflicts</div>
              <div className="mt-1 font-serif text-2xl text-amber-800">{expiringCount}</div>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">Expired</div>
              <div className="mt-1 font-serif text-2xl text-red-700">{expiredCount}</div>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">Attached Files</div>
              <div className="mt-1 font-serif text-2xl text-[var(--ink)]">{documents.filter(d => Boolean(d.blobId)).length}</div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--cream)]/60 p-3.5 text-xs text-[var(--ink)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
            <div>
              <strong>Recorded Expiry vs Calculated Validity Guidance:</strong> Expiry reminders use your configured{' '}
              <span className="font-mono">{lead1}-day</span> primary and <span className="font-mono">{lead2}-day</span> urgent lead windows. Calculated trip-validity warnings are informational only—not legal or immigration advice. Sensitive numbers are masked and excluded from global search & AI output.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', 'All Documents'],
                ['expiring', 'Expiring / Trip Conflict'],
                ['expired', 'Expired'],
                ['metadata_only', 'Metadata Only']
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setFilterMode(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  filterMode === k
                    ? 'bg-[var(--navy)] text-[var(--paper)]'
                    : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--cream)]'
                }`}
              >
                {lbl}
              </button>
            ))}

            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
            >
              <option value="all">All Categories</option>
              {WALLET_CATEGORIES.map(c => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>

            {travellers.length > 0 && (
              <select
                value={travellerFilter}
                onChange={e => setTravellerFilter(e.target.value)}
                className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
              >
                <option value="all">All Travellers</option>
                {travellers.map(t => (
                  <option key={t.id} value={t.id}>{t.preferredName}</option>
                ))}
              </select>
            )}
          </div>

          {filteredDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] p-10 text-center">
              <WalletCards className="mx-auto h-8 w-8 text-[var(--muted)]" />
              <h3 className="mt-3 font-serif text-lg text-[var(--ink)]">No matching wallet documents</h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-[var(--muted)]">
                Add passport metadata, visas, international driving permits, travel insurance policies, or membership cards to track expiry dates and trip readiness.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredDocs.map(renderDocumentCard)}
            </div>
          )}
        </>
      )}

      {/* SECTION 2: CONTEXTUAL TRIP WALLET (ZERO DUPLICATION) */}
      {walletSection === 'trip_wallet' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
            <div>
              <h3 className="font-serif text-base font-medium text-[var(--ink)]">
                Trip-Specific Contextual Wallet
              </h3>
              <p className="text-xs text-[var(--muted)]">
                Dynamically filters your existing Wallet documents for a selected trip without duplicating records.
              </p>
            </div>
            <select
              value={selectedTripId}
              onChange={e => setSelectedTripId(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-3 py-2 text-xs text-[var(--ink)]"
            >
              <option value="">Select a trip…</option>
              {trips.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.year} · {t.status})
                </option>
              ))}
            </select>
          </div>

          {!selectedTrip ? (
            <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] p-8 text-center text-xs text-[var(--muted)]">
              Select a trip above to inspect its relevant passports, visas, insurance policies, and emergency contacts.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Essential coverage check */}
              {(() => {
                const hasPassport = tripContextualDocs.some(d => d.category === 'passport');
                const hasInsurance = tripContextualDocs.some(d => d.category === 'travel_insurance');
                return (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div
                      className={`rounded-lg border p-3 text-xs ${
                        hasPassport ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900' : 'border-amber-200 bg-amber-50/70 text-amber-900'
                      }`}
                    >
                      <strong>Passport / Primary ID:</strong>{' '}
                      {hasPassport ? 'Present in Trip Wallet' : 'Not yet recorded for this trip'}
                    </div>
                    <div
                      className={`rounded-lg border p-3 text-xs ${
                        hasInsurance ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900' : 'border-amber-200 bg-amber-50/70 text-amber-900'
                      }`}
                    >
                      <strong>Travel Insurance:</strong>{' '}
                      {hasInsurance ? 'Present in Trip Wallet' : 'Not yet recorded for this trip'}
                    </div>
                  </div>
                );
              })()}

              {tripContextualDocs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] p-8 text-center text-xs text-[var(--muted)]">
                  No Wallet documents are currently linked to "{selectedTrip.name}" or its assigned travellers.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {tripContextualDocs.map(renderDocumentCard)}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: LOYALTY CARDS (REUSES EXISTING LOYALTY STORE) */}
      {walletSection === 'loyalty' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--muted)]">
              Showing your live Loyalty & Membership records inside Travel Wallet (masked by default; single source of truth).
            </p>
            {onNavigateTab && (
              <button
                onClick={() => onNavigateTab('loyalty')}
                className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
              >
                Manage All Loyalty Programmes →
              </button>
            )}
          </div>
          {loyaltyMemberships.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] p-8 text-center text-xs text-[var(--muted)]">
              No loyalty programmes recorded yet. Add airline, hotel, or rail memberships in the Loyalty workspace.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {loyaltyMemberships.map(l => {
                const key = `loy-${l.id}`;
                const revealed = Boolean(revealedIds[key]);
                const holder = travellers.find(t => t.id === l.travellerId);
                return (
                  <div key={l.id} className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] uppercase text-[var(--accent)]">
                          {l.category} · {l.provider}
                        </span>
                        <h4 className="font-serif text-base font-medium text-[var(--ink)]">{l.programmeName}</h4>
                      </div>
                      <span className="rounded border border-[var(--line)] bg-[var(--cream)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink)]">
                        {l.tier || 'Member'}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-3 py-2 text-xs">
                      <span className="font-mono text-[var(--ink)]">
                        {!maskByDefault || revealed ? l.membershipNumber : maskDocumentReference(l.membershipNumber)}
                      </span>
                      {maskByDefault && (
                        <button
                          onClick={() => setRevealedIds(prev => ({ ...prev, [key]: !prev[key] }))}
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--accent)] hover:underline"
                        >
                          {revealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                          {revealed ? 'Mask' : 'Reveal'}
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--muted)]">
                      <span>{holder ? `Holder: ${holder.preferredName}` : 'Account-wide'}</span>
                      <span className="font-mono">{l.pointsBalance.toLocaleString()} pts</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 4: INSURANCE & EMERGENCY CONTACTS */}
      {walletSection === 'emergency' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-base font-medium text-[var(--ink)]">
                  Traveller Emergency Contacts
                </h3>
                {onNavigateTab && (
                  <button
                    onClick={() => onNavigateTab('travellers')}
                    className="text-xs text-[var(--accent)] hover:underline"
                  >
                    Edit Profiles →
                  </button>
                )}
              </div>
              {travellers.filter(t => t.emergencyContact?.phone).length === 0 ? (
                <p className="text-xs text-[var(--muted)]">
                  No emergency contacts recorded on traveller profiles yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {travellers
                    .filter(t => t.emergencyContact?.phone)
                    .map(t => (
                      <div key={t.id} className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 p-3 text-xs">
                        <div className="font-medium text-[var(--ink)]">
                          For {t.preferredName}: {t.emergencyContact?.name} ({t.emergencyContact?.relationship || 'Contact'})
                        </div>
                        <div className="mt-0.5 font-mono text-[var(--muted)]">
                          {t.emergencyContact?.phone}
                          {t.emergencyContact?.email ? ` · ${t.emergencyContact.email}` : ''}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4 space-y-3">
              <h3 className="font-serif text-base font-medium text-[var(--ink)]">
                Travel Insurance & Emergency Documents
              </h3>
              {documents.filter(d => d.category === 'travel_insurance' || d.category === 'emergency_contact' || d.category === 'health_vaccination').length === 0 ? (
                <p className="text-xs text-[var(--muted)]">
                  No travel insurance policies or emergency sheets stored yet. Add one via "Add Wallet Document".
                </p>
              ) : (
                <div className="space-y-2">
                  {documents
                    .filter(d => d.category === 'travel_insurance' || d.category === 'emergency_contact' || d.category === 'health_vaccination')
                    .map(d => (
                      <div key={d.id} className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <strong className="text-[var(--ink)]">{d.name}</strong>
                          <span className="font-mono text-[10px] text-[var(--muted)]">
                            Exp: {d.expiryDate || 'None'}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-[var(--muted)]">
                          Ref: {maskByDefault && !revealedIds[d.id] ? maskDocumentReference(d.referenceNumber) : d.referenceNumber || '—'}
                        </div>
                        {d.notes && <p className="mt-1 text-[11px] text-[var(--muted)]">{d.notes}</p>}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Wallet Document Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--navy)]/45 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--paper)] p-6 shadow-2xl">
            <h3 className="font-serif text-xl font-medium text-[var(--ink)]">
              {editing ? `Edit ${editing.name}` : 'Add Travel Wallet Document'}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Attachments are stored locally in IndexedDB; reference numbers are masked by default and excluded from global search & AI output.
            </p>
            <form onSubmit={handleSave} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Category</label>
                  <select
                    value={docCategory}
                    onChange={e => setDocCategory(e.target.value as WalletDocCategory)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  >
                    {WALLET_CATEGORIES.map(c => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Document Name *</label>
                  <input
                    required
                    value={docName}
                    onChange={e => setDocName(e.target.value)}
                    placeholder="e.g. UK Passport (Alex)"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Holder Traveller</label>
                  <select
                    value={docHolderId}
                    onChange={e => setDocHolderId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  >
                    <option value="">Unassigned</option>
                    {travellers.map(t => (
                      <option key={t.id} value={t.id}>{t.preferredName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Link to Trip (Optional)</label>
                  <select
                    value={docTripId}
                    onChange={e => setDocTripId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  >
                    <option value="">All relevant trips</option>
                    {trips.map(t => (
                      <option key={t.id} value={t.id}>{t.name} ({t.year})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Issuing Country</label>
                  <input
                    value={docCountry}
                    onChange={e => setDocCountry(e.target.value)}
                    placeholder="United Kingdom"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Issue Date</label>
                  <input
                    type="date"
                    value={docIssueDate}
                    onChange={e => setDocIssueDate(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Expiry Date</label>
                  <input
                    type="date"
                    value={docExpiryDate}
                    onChange={e => setDocExpiryDate(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Document / Policy Ref</label>
                  <input
                    value={docRef}
                    onChange={e => setDocRef(e.target.value)}
                    placeholder="Masked by default"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Verification Status</label>
                  <select
                    value={docStatus}
                    onChange={e => setDocStatus(e.target.value as WalletDocument['verificationStatus'])}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  >
                    <option value="verified">Verified</option>
                    <option value="pending_review">Pending review</option>
                    <option value="unverified">Unverified</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Custom Reminder (Days)</label>
                  <input
                    type="number"
                    min={1}
                    value={docReminderOverride}
                    onChange={e => setDocReminderOverride(e.target.value)}
                    placeholder={`Default (${lead1}d)`}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-dashed border-[var(--line)] bg-[var(--cream)]/30 p-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink)]">
                  <Upload className="h-4 w-4 text-[var(--accent)]" />
                  <span>
                    {pendingFile
                      ? `${pendingFile.name} (${formatDocSize(pendingFile.size)})`
                      : editing?.fileName
                      ? `Current file: ${editing.fileName} — click to replace`
                      : 'Attach PDF, PNG, or JPG scan (optional — metadata-only supported)'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,image/*,.txt"
                    className="hidden"
                    onChange={e => setPendingFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Notes</label>
                <textarea
                  rows={2}
                  value={docNotes}
                  onChange={e => setDocNotes(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-[var(--line)] px-4 py-2 text-xs text-[var(--ink)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--paper)] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
