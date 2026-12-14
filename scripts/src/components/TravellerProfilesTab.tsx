import React, { useMemo, useState } from 'react';
import type {
  AccommodationStandard,
  AppState,
  BudgetStyle,
  FlightSegment,
  LoyaltyMembership,
  ReservationItem,
  TravelPace,
  TravellerPreferences,
  TravellerProfile,
  Trip,
  WalletDocument
} from '../types';
import { uid } from '../utils/helpers';
import {
  applyConfirmedPreferenceToProfile,
  buildPersonalTravelInsights,
  computeProfileCompleteness,
  emptyTravellerPreferences,
  getPrimaryTraveller,
  inferTravellerPreferences
} from '../utils/personalIntelligence';
import type { InferredPreferenceRecord } from '../utils/personalIntelligence';
import {
  UserCheck,
  Plus,
  Phone,
  Shield,
  Edit3,
  Trash2,
  ChevronDown,
  ChevronRight,
  Sliders,
  Sparkles,
  BarChart3,
  CheckCircle2,
  X,
  Info
} from 'lucide-react';

interface TravellerProfilesTabProps {
  state?: AppState;
  travellers: TravellerProfile[];
  trips: Trip[];
  flights: FlightSegment[];
  reservations: ReservationItem[];
  walletDocuments: WalletDocument[];
  loyaltyMemberships: LoyaltyMembership[];
  onUpdateTravellers: (next: TravellerProfile[]) => void;
  onDismissInferredPreference?: (inferredId: string) => void;
  onResetDismissedInferred?: () => void;
  onShowToast: (msg: string) => void;
}

const splitCsv = (raw: string): string[] =>
  raw
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

const joinCsv = (arr?: string[]): string => (arr || []).join(', ');

export const TravellerProfilesTab: React.FC<TravellerProfilesTabProps> = ({
  state,
  travellers,
  trips,
  flights,
  reservations,
  walletDocuments,
  loyaltyMemberships,
  onUpdateTravellers,
  onDismissInferredPreference,
  onResetDismissedInferred,
  onShowToast
}) => {
  const [subTab, setSubTab] = useState<'profiles' | 'inferred' | 'insights'>('profiles');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<TravellerProfile | null>(null);
  const [showOptionalPersonal, setShowOptionalPersonal] = useState(false);
  const [modalSection, setModalSection] = useState<'identity' | 'preferences'>('identity');

  // Identity fields
  const [isPrimary, setIsPrimary] = useState(false);
  const [preferredName, setPreferredName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [dob, setDob] = useState('');
  const [nationalities, setNationalities] = useState('');
  const [residence, setResidence] = useState('');
  const [language, setLanguage] = useState('English');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [ecName, setEcName] = useState('');
  const [ecRel, setEcRel] = useState('');
  const [ecPhone, setEcPhone] = useState('');
  const [seatPref, setSeatPref] = useState('');
  const [mealPref, setMealPref] = useState('');
  const [accessNotes, setAccessNotes] = useState('');
  const [notes, setNotes] = useState('');

  // Explicit Travel Preferences fields
  const [prefDestinations, setPrefDestinations] = useState('');
  const [prefRegions, setPrefRegions] = useState('');
  const [prefInterests, setPrefInterests] = useState('');
  const [prefAccTypes, setPrefAccTypes] = useState('');
  const [prefAccStandard, setPrefAccStandard] = useState<AccommodationStandard | ''>('');
  const [prefAirlines, setPrefAirlines] = useState('');
  const [prefCabin, setPrefCabin] = useState<'economy' | 'premium_economy' | 'business' | 'first' | ''>('');
  const [prefTransport, setPrefTransport] = useState('');
  const [prefDining, setPrefDining] = useState('');
  const [prefActivities, setPrefActivities] = useState('');
  const [prefPace, setPrefPace] = useState<TravelPace | ''>('');
  const [prefDuration, setPrefDuration] = useState('');
  const [prefExperiences, setPrefExperiences] = useState('');
  const [prefBudgetStyle, setPrefBudgetStyle] = useState<BudgetStyle | ''>('');
  const [prefDailyBudget, setPrefDailyBudget] = useState('');
  const [prefAccessReq, setPrefAccessReq] = useState('');
  const [prefPracticalNotes, setPrefPracticalNotes] = useState('');

  const primaryTraveller = useMemo(
    () => (state ? getPrimaryTraveller(state) : travellers.find(t => t.isPrimary) || travellers[0] || null),
    [state, travellers]
  );

  const inferredSignals = useMemo(
    () => (state ? inferTravellerPreferences(state) : []),
    [state]
  );

  const insightsReport = useMemo(
    () => (state ? buildPersonalTravelInsights(state) : null),
    [state]
  );

  const loadPreferencesIntoForm = (prefs?: TravellerPreferences) => {
    const p = prefs || emptyTravellerPreferences();
    setPrefDestinations(joinCsv(p.preferredDestinations));
    setPrefRegions(joinCsv(p.preferredRegions));
    setPrefInterests(joinCsv(p.interests));
    setPrefAccTypes(joinCsv(p.accommodationTypes));
    setPrefAccStandard(p.accommodationStandard || '');
    setPrefAirlines(joinCsv(p.preferredAirlines));
    setPrefCabin(p.cabinClass || '');
    setPrefTransport(joinCsv(p.transportMethods));
    setPrefDining(joinCsv(p.diningPreferences));
    setPrefActivities(joinCsv(p.activityPreferences));
    setPrefPace(p.travelPace || '');
    setPrefDuration(p.preferredTripDurationDays != null ? String(p.preferredTripDurationDays) : '');
    setPrefExperiences(joinCsv(p.preferredExperiences));
    setPrefBudgetStyle(p.budgetStyle || '');
    setPrefDailyBudget(p.dailyBudgetComfort != null ? String(p.dailyBudgetComfort) : '');
    setPrefAccessReq(p.accessibilityRequirements || '');
    setPrefPracticalNotes(p.practicalNotes || '');
  };

  const openNew = () => {
    setEditing(null);
    setModalSection('identity');
    setIsPrimary(travellers.length === 0);
    setPreferredName('');
    setLegalName('');
    setDob('');
    setNationalities('');
    setResidence('');
    setLanguage('English');
    setEmail('');
    setPhone('');
    setEcName('');
    setEcRel('');
    setEcPhone('');
    setSeatPref('');
    setMealPref('');
    setAccessNotes('');
    setNotes('');
    loadPreferencesIntoForm();
    setShowOptionalPersonal(false);
    setShowModal(true);
  };

  const openEdit = (t: TravellerProfile, initialSection: 'identity' | 'preferences' = 'identity') => {
    setEditing(t);
    setModalSection(initialSection);
    setIsPrimary(t.isPrimary);
    setPreferredName(t.preferredName);
    setLegalName(t.legalTravelName);
    setDob(t.dateOfBirth || '');
    setNationalities((t.nationalities || []).join(', '));
    setResidence(t.countryOfResidence || '');
    setLanguage(t.preferredLanguage || '');
    setEmail(t.email || '');
    setPhone(t.phone || '');
    setEcName(t.emergencyContact?.name || '');
    setEcRel(t.emergencyContact?.relationship || '');
    setEcPhone(t.emergencyContact?.phone || '');
    setSeatPref(t.seatPreference || '');
    setMealPref(t.mealPreference || '');
    setAccessNotes(t.accessibilityNotes || '');
    setNotes(t.notes || '');
    loadPreferencesIntoForm(t.travelPreferences);
    setShowOptionalPersonal(Boolean(t.dateOfBirth || t.nationalities?.length || t.countryOfResidence || t.email || t.phone));
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preferredName.trim() || !legalName.trim()) {
      onShowToast('Preferred name and legal travel name are required.');
      return;
    }

    const travelPreferences: TravellerPreferences = {
      preferredDestinations: splitCsv(prefDestinations),
      preferredRegions: splitCsv(prefRegions),
      interests: splitCsv(prefInterests),
      accommodationTypes: splitCsv(prefAccTypes),
      accommodationStandard: prefAccStandard,
      preferredAirlines: splitCsv(prefAirlines),
      cabinClass: prefCabin,
      transportMethods: splitCsv(prefTransport),
      diningPreferences: splitCsv(prefDining),
      activityPreferences: splitCsv(prefActivities),
      travelPace: prefPace,
      preferredTripDurationDays: prefDuration.trim() ? Math.max(1, Number(prefDuration)) : null,
      preferredExperiences: splitCsv(prefExperiences),
      budgetStyle: prefBudgetStyle,
      dailyBudgetComfort: prefDailyBudget.trim() ? Math.max(1, Number(prefDailyBudget)) : null,
      accessibilityRequirements: prefAccessReq.trim() || undefined,
      practicalNotes: prefPracticalNotes.trim() || undefined,
      updatedAt: Date.now()
    };

    const record: TravellerProfile = {
      id: editing?.id || uid('trv'),
      isPrimary,
      preferredName: preferredName.trim(),
      legalTravelName: legalName.trim(),
      dateOfBirth: dob || undefined,
      nationalities: nationalities.split(',').map(s => s.trim()).filter(Boolean),
      countryOfResidence: residence.trim() || undefined,
      preferredLanguage: language.trim() || undefined,
      email: email.trim() || undefined,
      phone: phone.trim() || undefined,
      emergencyContact: ecName.trim() || ecPhone.trim()
        ? { name: ecName.trim(), relationship: ecRel.trim(), phone: ecPhone.trim() }
        : undefined,
      seatPreference: seatPref.trim() || undefined,
      mealPreference: mealPref.trim() || undefined,
      accessibilityNotes: accessNotes.trim() || undefined,
      notes: notes.trim() || undefined,
      travelPreferences,
      createdAt: editing?.createdAt || Date.now(),
      updatedAt: Date.now()
    };

    let next = editing
      ? travellers.map(t => (t.id === editing.id ? record : t))
      : [...travellers, record];
    if (isPrimary) {
      next = next.map(t => (t.id === record.id ? t : { ...t, isPrimary: false }));
    }
    onUpdateTravellers(next);
    setShowModal(false);
    onShowToast(editing ? `Updated profile & preferences for ${record.preferredName}` : `Added traveller ${record.preferredName}`);
  };

  const handleDelete = (t: TravellerProfile) => {
    onUpdateTravellers(travellers.filter(x => x.id !== t.id));
    onShowToast(`Removed traveller profile ${t.preferredName}`);
  };

  const handleConfirmInferred = (signal: InferredPreferenceRecord) => {
    if (!primaryTraveller) {
      onShowToast('Create a primary traveller profile first before confirming preferences.');
      return;
    }
    const updated = applyConfirmedPreferenceToProfile(primaryTraveller, signal);
    onUpdateTravellers(travellers.map(t => (t.id === updated.id ? updated : t)));
    onShowToast(`Confirmed "${signal.value}" as an explicit preference on ${updated.preferredName}.`);
  };

  const dismissedCount = state?.dismissedInferredPreferenceIds?.length || 0;
  const personalisationDisabled = state?.settings?.personalisationEnabled === false;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--accent)]">
            Personal Travel Profile & Intelligence
          </span>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[var(--ink)]">
            Traveller Profiles, Preferences & Insights
          </h2>
          <p className="mt-0.5 text-sm text-[var(--muted)]">
            Maintain explicit travel preferences, review unconfirmed behavioural signals, and inspect verified travel history analytics.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--paper)] hover:opacity-95"
        >
          <Plus className="h-3.5 w-3.5" /> Add Traveller Profile
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        <button
          onClick={() => setSubTab('profiles')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
            subTab === 'profiles'
              ? 'bg-[var(--navy)] text-[var(--paper)]'
              : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--cream)]'
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" />
          Profiles & Explicit Preferences ({travellers.length})
        </button>
        <button
          onClick={() => setSubTab('inferred')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
            subTab === 'inferred'
              ? 'bg-[var(--navy)] text-[var(--paper)]'
              : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--cream)]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Inferred Signals ({inferredSignals.length})
        </button>
        <button
          onClick={() => setSubTab('insights')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
            subTab === 'insights'
              ? 'bg-[var(--navy)] text-[var(--paper)]'
              : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--cream)]'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          Personal Travel Insights
        </button>
      </div>

      {/* SUB-TAB 1: PROFILES & EXPLICIT PREFERENCES */}
      {subTab === 'profiles' && (
        <>
          {travellers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] p-10 text-center">
              <UserCheck className="mx-auto h-8 w-8 text-[var(--muted)]" />
              <h3 className="mt-3 font-serif text-lg text-[var(--ink)]">No traveller profiles yet</h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-[var(--muted)]">
                Create your primary profile to record explicit destinations, accommodation standards, airline preferences, and travel pace across Trip Planner.
              </p>
              <button
                onClick={openNew}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--paper)]"
              >
                <Plus className="h-3.5 w-3.5" /> Create Primary Traveller Profile
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {travellers.map(t => {
                const linkedTrips = trips.filter(tr => tr.travellerIds?.includes(t.id));
                const linkedFlights = flights.filter(f => f.travellerIds?.includes(t.id));
                const linkedRes = reservations.filter(r => r.travellerIds?.includes(t.id));
                const linkedDocs = walletDocuments.filter(d => d.holderTravellerId === t.id);
                const linkedLoyalty = loyaltyMemberships.filter(l => l.travellerId === t.id);
                const completeness = computeProfileCompleteness(t);
                const prefs = t.travelPreferences;

                return (
                  <div key={t.id} className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-5 shadow-xs space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-serif text-lg font-medium text-[var(--ink)]">{t.preferredName}</h3>
                          {t.isPrimary && (
                            <span className="rounded border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-[var(--accent)]">
                              Primary
                            </span>
                          )}
                          <span className="rounded border border-[var(--line)] bg-[var(--cream)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--muted)]">
                            Profile {completeness.scorePct}% complete
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-xs text-[var(--muted)]">
                          Legal travel name: {t.legalTravelName}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEdit(t, 'preferences')}
                          className="inline-flex items-center gap-1 rounded border border-[var(--line)] bg-[var(--cream)] px-2 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                          title="Edit explicit travel preferences"
                        >
                          <Sliders className="h-3 w-3" /> Preferences
                        </button>
                        <button
                          onClick={() => openEdit(t, 'identity')}
                          className="rounded p-1.5 text-[var(--muted)] hover:bg-[var(--cream)] hover:text-[var(--ink)]"
                          title="Edit profile details"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(t)}
                          className="rounded p-1.5 text-[var(--muted)] hover:bg-red-50 hover:text-red-700"
                          title="Delete traveller"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Completeness bar */}
                    <div className="space-y-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--cream)]">
                        <div
                          className="h-full rounded-full bg-[var(--navy)] transition-all"
                          style={{ width: `${completeness.scorePct}%` }}
                        />
                      </div>
                      {completeness.missingSections.length > 0 && (
                        <p className="text-[11px] text-[var(--muted)]">
                          Optional sections not yet recorded: {completeness.missingSections.slice(0, 3).join(', ')}
                          {completeness.missingSections.length > 3 ? ` (+${completeness.missingSections.length - 3} more)` : ''}
                        </p>
                      )}
                    </div>

                    {/* Identity & emergency */}
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/50 p-2.5">
                        <div className="text-[10px] font-mono uppercase text-[var(--muted)]">Nationalities & Residence</div>
                        <div className="mt-0.5 text-[var(--ink)]">
                          {(t.nationalities || []).join(', ') || 'Not specified'}
                          {t.countryOfResidence ? ` · ${t.countryOfResidence}` : ''}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/50 p-2.5">
                        <div className="text-[10px] font-mono uppercase text-[var(--muted)]">Seat & Meal</div>
                        <div className="mt-0.5 text-[var(--ink)]">
                          {t.seatPreference || 'Any seat'} · {t.mealPreference || 'Standard meal'}
                        </div>
                      </div>
                    </div>

                    {t.emergencyContact ? (
                      <div className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-3 py-2 text-xs text-[var(--ink)]">
                        <Phone className="h-3.5 w-3.5 text-[var(--accent)]" />
                        <span>
                          Emergency: <strong>{t.emergencyContact.name}</strong> ({t.emergencyContact.relationship || 'Contact'}) ·{' '}
                          <span className="font-mono">{t.emergencyContact.phone}</span>
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                        <Shield className="h-3.5 w-3.5 shrink-0" />
                        <span>No emergency contact recorded yet.</span>
                      </div>
                    )}

                    {/* Explicitly Recorded Travel Preferences */}
                    <div className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/35 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--ink)] font-semibold">
                          Explicitly Recorded Preferences ({completeness.explicitPreferenceCount})
                        </span>
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-mono text-emerald-800">
                          Confirmed by User
                        </span>
                      </div>
                      {completeness.explicitPreferenceCount === 0 ? (
                        <p className="text-xs text-[var(--muted)]">
                          No travel preferences recorded yet. Click <strong>Preferences</strong> to specify destinations, accommodation standard, airlines, dining, pace, and budget comfort.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-1.5 text-xs text-[var(--ink)] sm:grid-cols-2">
                          {(prefs?.preferredDestinations?.length || 0) > 0 && (
                            <div>
                              <span className="text-[var(--muted)]">Destinations:</span> {prefs?.preferredDestinations.join(', ')}
                            </div>
                          )}
                          {(prefs?.preferredRegions?.length || 0) > 0 && (
                            <div>
                              <span className="text-[var(--muted)]">Regions:</span> {prefs?.preferredRegions.join(', ')}
                            </div>
                          )}
                          {(prefs?.interests?.length || 0) > 0 && (
                            <div>
                              <span className="text-[var(--muted)]">Interests:</span> {prefs?.interests.join(', ')}
                            </div>
                          )}
                          {(prefs?.accommodationStandard || (prefs?.accommodationTypes?.length || 0) > 0) && (
                            <div>
                              <span className="text-[var(--muted)]">Stays:</span>{' '}
                              {[prefs?.accommodationStandard?.replace(/_/g, ' '), ...(prefs?.accommodationTypes || [])]
                                .filter(Boolean)
                                .join(', ')}
                            </div>
                          )}
                          {((prefs?.preferredAirlines?.length || 0) > 0 || prefs?.cabinClass) && (
                            <div>
                              <span className="text-[var(--muted)]">Air:</span>{' '}
                              {[...(prefs?.preferredAirlines || []), prefs?.cabinClass?.replace(/_/g, ' ')]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                          {(prefs?.diningPreferences?.length || 0) > 0 && (
                            <div>
                              <span className="text-[var(--muted)]">Dining:</span> {prefs?.diningPreferences.join(', ')}
                            </div>
                          )}
                          {(prefs?.travelPace || prefs?.preferredTripDurationDays) && (
                            <div>
                              <span className="text-[var(--muted)]">Pace / Length:</span>{' '}
                              {[
                                prefs?.travelPace?.replace(/_/g, ' '),
                                prefs?.preferredTripDurationDays ? `${prefs.preferredTripDurationDays} days` : ''
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                          {(prefs?.budgetStyle || prefs?.dailyBudgetComfort) && (
                            <div>
                              <span className="text-[var(--muted)]">Budget:</span>{' '}
                              {[
                                prefs?.budgetStyle,
                                prefs?.dailyBudgetComfort ? `~£${prefs.dailyBudgetComfort}/day` : ''
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Linked records */}
                    <div className="flex flex-wrap gap-2 border-t border-[var(--line)] pt-3 font-mono text-[11px] text-[var(--muted)]">
                      <span>{linkedTrips.length} trips</span>
                      <span>·</span>
                      <span>{linkedFlights.length} flights</span>
                      <span>·</span>
                      <span>{linkedRes.length} bookings</span>
                      <span>·</span>
                      <span>{linkedDocs.length} wallet docs</span>
                      <span>·</span>
                      <span>{linkedLoyalty.length} loyalty</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* SUB-TAB 2: INFERRED PREFERENCES & BEHAVIORAL LEARNING */}
      {subTab === 'inferred' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--cream)]/60 p-4">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
              <div className="text-xs text-[var(--ink)]">
                <strong>Transparent Preference Learning:</strong> Signals below are derived locally from your recorded trips, flights, saved research, and expenses.{' '}
                <strong>Inferred signals are never silently promoted to confirmed preferences</strong>—you can inspect, explicitly confirm, or dismiss each item.
              </div>
            </div>
            {dismissedCount > 0 && onResetDismissedInferred && (
              <button
                onClick={onResetDismissedInferred}
                className="rounded border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)]"
              >
                Restore {dismissedCount} dismissed signal{dismissedCount === 1 ? '' : 's'}
              </button>
            )}
          </div>

          {personalisationDisabled ? (
            <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] p-8 text-center text-xs text-[var(--muted)]">
              Personalisation is currently paused in Settings → Intelligence & Privacy. Re-enable it there to view inferred behavioural signals.
            </div>
          ) : inferredSignals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] p-8 text-center">
              <Sparkles className="mx-auto h-7 w-7 text-[var(--muted)]" />
              <h3 className="mt-2 font-serif text-base text-[var(--ink)]">No unconfirmed inferred signals right now</h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-[var(--muted)]">
                Either your recurring patterns are already confirmed in your explicit Travel Profile, or more trips, flights, and research records are needed before patterns emerge.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {inferredSignals.map(sig => (
                <div
                  key={sig.id}
                  className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--muted)]">
                        {sig.categoryLabel}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-mono uppercase ${
                          sig.status === 'inferred'
                            ? 'border-amber-200 bg-amber-50 text-amber-900'
                            : 'border-[var(--line)] bg-[var(--cream)] text-[var(--muted)]'
                        }`}
                      >
                        {sig.status} · Unconfirmed · n={sig.sampleSize}
                      </span>
                    </div>
                    <h4 className="mt-1.5 font-serif text-base font-medium text-[var(--ink)]">{sig.value}</h4>
                    <p className="mt-1 text-xs text-[var(--ink)]">{sig.basis}</p>
                    <p className="mt-1 text-[11px] text-[var(--muted)]">{sig.confidenceNote}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-2.5">
                    <button
                      onClick={() => handleConfirmInferred(sig)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--navy)] px-3 py-1.5 text-xs font-medium text-[var(--paper)] hover:opacity-95"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirm & Save to Profile
                    </button>
                    {onDismissInferredPreference && (
                      <button
                        onClick={() => onDismissInferredPreference(sig.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-medium text-[var(--muted)] hover:bg-[var(--cream)] hover:text-[var(--ink)]"
                      >
                        <X className="h-3.5 w-3.5" /> Dismiss
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: PERSONAL TRAVEL INSIGHTS */}
      {subTab === 'insights' && insightsReport && (
        <div className="space-y-5">
          {!insightsReport.hasEnoughHistoricalData ? (
            <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] p-10 text-center">
              <BarChart3 className="mx-auto h-8 w-8 text-[var(--muted)]" />
              <h3 className="mt-3 font-serif text-lg text-[var(--ink)]">Insufficient travel history for analytics</h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-[var(--muted)]">
                Record trips, expenses, or research items to populate Personal Travel Insights. Statistics are strictly computed from real saved records.
              </p>
            </div>
          ) : (
            <>
              {/* Small-sample disclosures */}
              {insightsReport.smallSampleNotices.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950 space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-wider font-semibold">
                    Sample Size & Data Honesty Disclosure
                  </div>
                  {insightsReport.smallSampleNotices.map((notice, idx) => (
                    <p key={idx}>• {notice}</p>
                  ))}
                </div>
              )}

              {/* Verified Historical Statistics */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg font-medium text-[var(--ink)]">
                    Verified Historical Statistics
                  </h3>
                  <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-mono uppercase text-emerald-800">
                    Recorded History Only
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
                    <div className="text-[10px] font-mono uppercase text-[var(--muted)]">Completed Trips</div>
                    <div className="mt-1 font-serif text-2xl text-[var(--ink)]">
                      {insightsReport.historicalStats.completedTripsCount}
                    </div>
                    <div className="text-[11px] text-[var(--muted)]">
                      {insightsReport.historicalStats.totalTripsCount} total active/past
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
                    <div className="text-[10px] font-mono uppercase text-[var(--muted)]">Footprint Visited</div>
                    <div className="mt-1 font-serif text-2xl text-[var(--ink)]">
                      {insightsReport.historicalStats.countriesVisited} countries
                    </div>
                    <div className="text-[11px] text-[var(--muted)]">
                      {insightsReport.historicalStats.citiesVisited} cities recorded
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
                    <div className="text-[10px] font-mono uppercase text-[var(--muted)]">Avg Trip Duration</div>
                    <div className="mt-1 font-serif text-2xl text-[var(--ink)]">
                      {insightsReport.historicalStats.averageTripDurationDays != null
                        ? `${insightsReport.historicalStats.averageTripDurationDays}d`
                        : '—'}
                    </div>
                    <div className="text-[11px] text-[var(--muted)]">
                      n = {insightsReport.historicalStats.durationSampleSize} dated trips
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
                    <div className="text-[10px] font-mono uppercase text-[var(--muted)]">Avg Actual Daily Spend</div>
                    <div className="mt-1 font-serif text-2xl text-[var(--ink)]">
                      {insightsReport.historicalStats.averageDailySpendBase != null
                        ? `${insightsReport.historicalStats.baseCurrency} ${insightsReport.historicalStats.averageDailySpendBase.toFixed(0)}`
                        : '—'}
                    </div>
                    <div className="text-[11px] text-[var(--muted)]">
                      n = {insightsReport.historicalStats.spendSampleSize} trips with spend
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
                    <h4 className="text-[11px] font-mono uppercase tracking-wider text-[var(--muted)]">
                      Most Frequent Countries
                    </h4>
                    {insightsReport.historicalStats.topDestinations.length === 0 ? (
                      <p className="mt-2 text-xs text-[var(--muted)]">No destination countries recorded yet.</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5 text-xs">
                        {insightsReport.historicalStats.topDestinations.map(d => (
                          <li key={d.name} className="flex items-center justify-between">
                            <span className="text-[var(--ink)]">{d.name}</span>
                            <span className="font-mono text-[var(--muted)]">{d.count} trip(s)</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
                    <h4 className="text-[11px] font-mono uppercase tracking-wider text-[var(--muted)]">
                      Top Expense Categories (Actual)
                    </h4>
                    {insightsReport.historicalStats.topExpenseCategories.length === 0 ? (
                      <p className="mt-2 text-xs text-[var(--muted)]">No actual expenses recorded yet.</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5 text-xs">
                        {insightsReport.historicalStats.topExpenseCategories.map(c => (
                          <li key={c.category} className="flex items-center justify-between">
                            <span className="text-[var(--ink)]">{c.category}</span>
                            <span className="font-mono text-[var(--muted)]">
                              {insightsReport.historicalStats.baseCurrency} {c.amount.toFixed(0)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
                    <h4 className="text-[11px] font-mono uppercase tracking-wider text-[var(--muted)]">
                      Saved Research & Memories
                    </h4>
                    <ul className="mt-2 space-y-1.5 text-xs">
                      <li className="flex items-center justify-between">
                        <span className="text-[var(--ink)]">Favourite destinations</span>
                        <span className="font-mono text-[var(--muted)]">
                          {insightsReport.historicalStats.favouriteDestinationsCount}
                        </span>
                      </li>
                      <li className="flex items-center justify-between">
                        <span className="text-[var(--ink)]">Favourite research items</span>
                        <span className="font-mono text-[var(--muted)]">
                          {insightsReport.historicalStats.favouriteResearchCount}
                        </span>
                      </li>
                      <li className="flex items-center justify-between">
                        <span className="text-[var(--ink)]">Travel journal entries</span>
                        <span className="font-mono text-[var(--muted)]">
                          {insightsReport.historicalStats.journalEntriesCount}
                        </span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* Separate Inferred Preferences Summary */}
              <div className="rounded-xl border border-[var(--line)] bg-[var(--cream)]/40 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-medium text-[var(--ink)]">
                    Observed Patterns (Unconfirmed Inferences)
                  </h3>
                  <button
                    onClick={() => setSubTab('inferred')}
                    className="text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    Review & Confirm →
                  </button>
                </div>
                {insightsReport.inferredSignals.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">
                    No unconfirmed inferred signals pending review.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {insightsReport.inferredSignals.map(sig => (
                      <span
                        key={sig.id}
                        className="rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1 text-xs text-amber-950"
                      >
                        <strong>{sig.categoryLabel}:</strong> {sig.value} (n={sig.sampleSize})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Add / Edit Traveller & Preferences Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--navy)]/45 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--paper)] p-6 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif text-xl font-medium text-[var(--ink)]">
                {editing ? `Edit ${editing.preferredName}` : 'Add Traveller Profile'}
              </h3>
              <div className="flex rounded-lg border border-[var(--line)] bg-[var(--cream)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setModalSection('identity')}
                  className={`rounded-md px-3 py-1 font-medium ${
                    modalSection === 'identity' ? 'bg-[var(--navy)] text-[var(--paper)]' : 'text-[var(--ink)]'
                  }`}
                >
                  Identity & Contact
                </button>
                <button
                  type="button"
                  onClick={() => setModalSection('preferences')}
                  className={`rounded-md px-3 py-1 font-medium ${
                    modalSection === 'preferences' ? 'bg-[var(--navy)] text-[var(--paper)]' : 'text-[var(--ink)]'
                  }`}
                >
                  Explicit Travel Preferences
                </button>
              </div>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3.5 text-xs">
              {modalSection === 'identity' ? (
                <>
                  <label className="flex items-center gap-2 text-xs text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={isPrimary}
                      onChange={e => setIsPrimary(e.target.checked)}
                    />
                    Primary account holder / primary traveller (used for personalisation)
                  </label>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Preferred Name *</label>
                      <input
                        required
                        value={preferredName}
                        onChange={e => setPreferredName(e.target.value)}
                        placeholder="e.g. Alex"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Legal Travel Name (as on Passport) *</label>
                      <input
                        required
                        value={legalName}
                        onChange={e => setLegalName(e.target.value)}
                        placeholder="e.g. ALEXANDER MORGAN"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Seat Preference</label>
                      <input
                        value={seatPref}
                        onChange={e => setSeatPref(e.target.value)}
                        placeholder="e.g. Window / Extra legroom"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Meal Preference</label>
                      <input
                        value={mealPref}
                        onChange={e => setMealPref(e.target.value)}
                        placeholder="e.g. Vegetarian / None"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Preferred Language</label>
                      <input
                        value={language}
                        onChange={e => setLanguage(e.target.value)}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 p-3">
                    <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                      Emergency Contact
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        value={ecName}
                        onChange={e => setEcName(e.target.value)}
                        placeholder="Contact name"
                        className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-2"
                      />
                      <input
                        value={ecRel}
                        onChange={e => setEcRel(e.target.value)}
                        placeholder="Relationship"
                        className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-2"
                      />
                      <input
                        value={ecPhone}
                        onChange={e => setEcPhone(e.target.value)}
                        placeholder="Telephone"
                        className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-2"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowOptionalPersonal(v => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)]"
                  >
                    {showOptionalPersonal ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    Optional personal details (DOB, nationality, residence, email, phone)
                  </button>

                  {showOptionalPersonal && (
                    <div className="space-y-3 rounded-lg border border-[var(--line)] bg-[var(--cream)]/30 p-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Date of Birth</label>
                          <input
                            type="date"
                            value={dob}
                            onChange={e => setDob(e.target.value)}
                            className="w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-2"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Nationalities</label>
                          <input
                            value={nationalities}
                            onChange={e => setNationalities(e.target.value)}
                            placeholder="UK, Ireland"
                            className="w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-2"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Country of Residence</label>
                          <input
                            value={residence}
                            onChange={e => setResidence(e.target.value)}
                            placeholder="United Kingdom"
                            className="w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-2"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Email</label>
                          <input
                            type="email"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            className="w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-2"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Phone</label>
                          <input
                            value={phone}
                            onChange={e => setPhone(e.target.value)}
                            className="w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-2"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Accessibility & Assistance Notes</label>
                    <textarea
                      rows={2}
                      value={accessNotes}
                      onChange={e => setAccessNotes(e.target.value)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-950">
                    All fields below are saved as <strong>Explicitly Recorded Preferences</strong> and drive tailored recommendations in Discover & Research, Travel Assistant, and Command Centre.
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Preferred Destinations (comma-separated)</label>
                      <input
                        value={prefDestinations}
                        onChange={e => setPrefDestinations(e.target.value)}
                        placeholder="e.g. Kyoto, Amalfi Coast, Lisbon"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Preferred Regions</label>
                      <input
                        value={prefRegions}
                        onChange={e => setPrefRegions(e.target.value)}
                        placeholder="e.g. Mediterranean, East Asia, Alps"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Interests</label>
                      <input
                        value={prefInterests}
                        onChange={e => setPrefInterests(e.target.value)}
                        placeholder="e.g. Architecture, Gardens, Fine Dining, Rail"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Preferred Experiences</label>
                      <input
                        value={prefExperiences}
                        onChange={e => setPrefExperiences(e.target.value)}
                        placeholder="e.g. Historic neighbourhoods, Artisan markets"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Accommodation Types</label>
                      <input
                        value={prefAccTypes}
                        onChange={e => setPrefAccTypes(e.target.value)}
                        placeholder="e.g. Boutique hotel, Ryokan, Serviced apartment"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Accommodation Standard</label>
                      <select
                        value={prefAccStandard}
                        onChange={e => setPrefAccStandard(e.target.value as AccommodationStandard | '')}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      >
                        <option value="">Not specified</option>
                        <option value="budget">Budget</option>
                        <option value="mid_range">Mid-Range</option>
                        <option value="boutique">Boutique</option>
                        <option value="upscale">Upscale</option>
                        <option value="luxury">Luxury</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Preferred Airlines</label>
                      <input
                        value={prefAirlines}
                        onChange={e => setPrefAirlines(e.target.value)}
                        placeholder="e.g. British Airways, ANA"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Cabin Class</label>
                      <select
                        value={prefCabin}
                        onChange={e => setPrefCabin(e.target.value as any)}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      >
                        <option value="">Not specified</option>
                        <option value="economy">Economy</option>
                        <option value="premium_economy">Premium Economy</option>
                        <option value="business">Business</option>
                        <option value="first">First</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Transport Methods</label>
                      <input
                        value={prefTransport}
                        onChange={e => setPrefTransport(e.target.value)}
                        placeholder="e.g. High-speed rail, Walking"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Dining Preferences</label>
                      <input
                        value={prefDining}
                        onChange={e => setPrefDining(e.target.value)}
                        placeholder="e.g. Local bistros, Specialty coffee, Seafood"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Activity Preferences</label>
                      <input
                        value={prefActivities}
                        onChange={e => setPrefActivities(e.target.value)}
                        placeholder="e.g. Museums, Scenic hikes, Photography"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Travel Pace</label>
                      <select
                        value={prefPace}
                        onChange={e => setPrefPace(e.target.value as TravelPace | '')}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      >
                        <option value="">Not specified</option>
                        <option value="relaxed">Relaxed</option>
                        <option value="balanced">Balanced</option>
                        <option value="fast_paced">Fast-paced</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Ideal Duration (days)</label>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={prefDuration}
                        onChange={e => setPrefDuration(e.target.value)}
                        placeholder="e.g. 7"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Budget Style</label>
                      <select
                        value={prefBudgetStyle}
                        onChange={e => setPrefBudgetStyle(e.target.value as BudgetStyle | '')}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      >
                        <option value="">Not specified</option>
                        <option value="value">Value</option>
                        <option value="balanced">Balanced</option>
                        <option value="comfort">Comfort</option>
                        <option value="luxury">Luxury</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Daily Comfort (£)</label>
                      <input
                        type="number"
                        min={1}
                        value={prefDailyBudget}
                        onChange={e => setPrefDailyBudget(e.target.value)}
                        placeholder="e.g. 220"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Optional Accessibility / Practical Requirements</label>
                    <input
                      value={prefAccessReq}
                      onChange={e => setPrefAccessReq(e.target.value)}
                      placeholder="e.g. Step-free hotel access, early check-in preference"
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Practical Travel Notes</label>
                    <textarea
                      rows={2}
                      value={prefPracticalNotes}
                      onChange={e => setPrefPracticalNotes(e.target.value)}
                      placeholder="Any recurring packing, timing, or booking preferences..."
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[var(--line)] pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-[var(--line)] px-4 py-2 text-xs text-[var(--ink)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--paper)]"
                >
                  Save Profile & Preferences
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
