export interface Category {
  name: string;
  color: string;
}

export interface Sheet {
  key: string;
  color: string;
}

export interface LinkItem {
  id: string;
  label: string;
  url: string;
}

export interface CurrencyInfo {
  code: string;
  symbol: string;
  name: string;
  flag: string;
  rateToGbp: number; // reference: 1 unit of currency in GBP
}

export const SUPPORTED_CURRENCIES: CurrencyInfo[] = [
  { code: 'GBP', symbol: '£', name: 'British Pound', flag: '🇬🇧', rateToGbp: 1.0 },
  { code: 'EUR', symbol: '€', name: 'Euro', flag: '🇪🇺', rateToGbp: 0.855 },
  { code: 'USD', symbol: '$', name: 'US Dollar', flag: '🇺🇸', rateToGbp: 0.782 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', flag: '🇯🇵', rateToGbp: 0.00512 },
  { code: 'CHF', symbol: 'Fr', name: 'Swiss Franc', flag: '🇨🇭', rateToGbp: 0.884 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', flag: '🇦🇺', rateToGbp: 0.512 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', flag: '🇨🇦', rateToGbp: 0.569 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', flag: '🇸🇬', rateToGbp: 0.582 },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', flag: '🇦🇪', rateToGbp: 0.213 },
  { code: 'THB', symbol: '฿', name: 'Thai Baht', flag: '🇹🇭', rateToGbp: 0.0215 },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', flag: '🇭🇰', rateToGbp: 0.100 },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', flag: '🇳🇿', rateToGbp: 0.465 },
  { code: 'SEK', symbol: 'kr', name: 'Swedish Krona', flag: '🇸🇪', rateToGbp: 0.074 },
  { code: 'NOK', symbol: 'kr', name: 'Norwegian Krone', flag: '🇳🇴', rateToGbp: 0.072 },
  { code: 'DKK', symbol: 'kr', name: 'Danish Krone', flag: '🇩🇰', rateToGbp: 0.115 },
  { code: 'CZK', symbol: 'Kč', name: 'Czech Koruna', flag: '🇨🇿', rateToGbp: 0.034 },
  { code: 'HUF', symbol: 'Ft', name: 'Hungarian Forint', flag: '🇭🇺', rateToGbp: 0.00215 },
  { code: 'PLN', symbol: 'zł', name: 'Polish Zloty', flag: '🇵🇱', rateToGbp: 0.198 },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira', flag: '🇹🇷', rateToGbp: 0.0232 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', flag: '🇿🇦', rateToGbp: 0.0435 },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', flag: '🇧🇷', rateToGbp: 0.141 },
  { code: 'MXN', symbol: 'Mex$', name: 'Mexican Peso', flag: '🇲🇽', rateToGbp: 0.0392 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', flag: '🇮🇳', rateToGbp: 0.0926 },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', flag: '🇮🇩', rateToGbp: 0.000049 },
  { code: 'VND', symbol: '₫', name: 'Vietnamese Dong', flag: '🇻🇳', rateToGbp: 0.000031 }
];

export interface Expense {
  id: string;
  description: string;
  category: string;
  quantity: number;
  unitCost: number | null;
  notes?: string;
  rating?: number | null;
  mirror?: boolean;
  currency?: string;
  originalCost?: number | null;
  exchangeRate?: number | null;
  homeCurrency?: string;
  date?: string | null;
  reservationId?: string | null;
  isRefund?: boolean;
}

export interface ManualEstimate {
  id: string;
  description: string;
  category: string;
  quantity: number;
  unitCost: number;
  actualExpenseId?: string | null;
  currency?: string;
  originalCost?: number | null;
  exchangeRate?: number | null;
  homeCurrency?: string;
}

export interface PlanItem {
  id: string;
  sheet: string;
  name: string;
  status: 'idea' | 'booked' | 'cancelled';
  date: string | null;
  endDate: string | null;
  time: string | null;
  dayNumber: number | null;
  dayNumberEnd: number | null;
  location: string;
  /** Resolved map coordinates (Places / manual) */
  lat?: number | null;
  lng?: number | null;
  links: LinkItem[];
  cost: number | null;
  currency?: string;
  originalCost?: number | null;
  exchangeRate?: number | null;
  homeCurrency?: string;
  linkedExpenseId: string | null;
  actualExpenseId: string | null;
  notes: string;
  visited: boolean;
  /** Star priority 1-5 carried from Research when promoted */
  priority?: number | null;

  actualNotes?: string;
  actualRating?: number | null;
  estimateQuantity?: number;
  estimateCategory?: string | null;
  estimateOriginal?: {
    name: string;
    sheet: string;
    category: string;
    quantity: number;
    cost: number | null;
  } | null;
  timelineOrder?: number;
  _start?: number;
  _span?: number;
}

export interface ResearchItem {
  id: string;
  sheet: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  priceLevel: number | null;
  priority: number | null;
  estCost: number | null;
  notes: string;
  links: LinkItem[];
  status: 'researching' | 'shortlisted' | 'promoted' | 'dismissed';
  linkedPlanItemId: string | null;
  createdAt: number;
}

export interface LuggageBag {
  id: string;
  name: string;
  type: 'carry_on' | 'checked' | 'personal_item' | 'garment_bag' | 'specialty_case';
  colorTag?: string;
  maxWeightKg: number;
  currentWeightKg?: number;
  notes?: string;
}

export interface TravelOutfitPiece {
  id: string;
  name: string;
  type: 'top' | 'jacket' | 'trousers' | 'footwear' | 'accessory' | 'fragrance' | 'other';
}

export interface TravelOutfit {
  id: string;
  dayNumber?: number | null;
  date?: string | null;
  occasion: string;
  timeOfDay: 'day' | 'evening' | 'all_day' | 'travel';
  pieces: TravelOutfitPiece[];
  footwear?: string;
  weatherNote?: string;
  wornStatus: 'planned' | 'worn' | 'packed';
  notes?: string;
}

export interface TravelHaulItem {
  id: string;
  name: string;
  category: 'cigars' | 'tailoring' | 'spirits' | 'perfume' | 'leather_goods' | 'accessories' | 'other';
  merchant: string;
  formatOrSpec?: string;
  quantity: number;
  unitPrice: number;
  currency: string;
  dutyFreeCategory?: 'tobacco' | 'alcohol' | 'goods' | 'none';
  customsValueGbp?: number;
  notes?: string;
  dateAcquired?: string;
}

export interface TravelLoungeVisit {
  id: string;
  venueName: string;
  city: string;
  date: string;
  rating: number;
  pairingOrSelection?: string;
  atmosphereNotes?: string;
  isPrivateOrMembersClub?: boolean;
}

export interface PackingItem {
  id: string;
  category: string;
  name: string;
  qty: number;
  packed: boolean;
  assignedBagId?: string | null;
  careStatus?: 'fresh' | 'worn' | 'laundry' | 'dry_clean';
  brandOrNote?: string;
  notes?: string;
  isSuggested?: boolean;
  suggestionReason?: string;
  stage?: PreparationStage;
}

// ---- Trip Notes & Web Clips ----
export interface NoteEntry {
  id: string;
  text: string;
  kind: 'note' | 'voice';
  createdAt: number;
}

export interface WebClip {
  id: string;
  site: string;
  title: string;
  url: string;
  why: string;
  createdAt: number;
}

export interface GeoPin {
  id: string;
  label: string;
  coords: string; // "lat, lng" or ''
  url: string; // Google Maps link or ''
  note: string;
  createdAt: number;
}

export type SafetyLevel = '' | 'low' | 'medium' | 'high';

export interface TripPractical {
  currency: string;
  safety: SafetyLevel;
  emergency: string;
  apps: string[];
}

export interface TripNotesData {
  entries: NoteEntry[];
  clips: WebClip[];
  pins: GeoPin[];
  practical: TripPractical;
  legacyMigrated?: boolean;
}

/** Uploaded file attached to Budget or Notes for a trip */
export interface TripDoc {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  section: 'budget' | 'notes';
  /** IndexedDB key for the binary (usually same as id) */
  blobId?: string;
  /** @deprecated Legacy inline base64 — migrated to IndexedDB then stripped */
  dataUrl?: string;
  /** Optional Firebase Storage (or other) download URL for cross-device access */
  cloudUrl?: string;
  /** Internal: trip id used when migrating legacy blobs */
  tripIdHint?: string;
  createdAt: number;
}

export interface Trip {
  id: string;
  name: string;
  year: number;
  status: 'upcoming' | 'completed' | 'cancelled' | 'archived';
  isArchived?: boolean;
  budget: number;
  startDate: string | null;
  endDate: string | null;
  travelers: number;
  notes: string;
  tripNotes?: TripNotesData;
  documents?: TripDoc[];
  expenses: Expense[];
  planItems: PlanItem[];
  timelineMode: 'dates' | 'days';
  timelineManualOrder?: boolean;
  research: ResearchItem[];
  packingList: PackingItem[];
  luggageBags?: LuggageBag[];
  outfits?: TravelOutfit[];
  hauls?: TravelHaulItem[];
  loungeVisits?: TravelLoungeVisit[];
  country: string;
  countryGuessed: boolean;
  mapEmbedUrl: string;
  manualEstimates: ManualEstimate[];
  hiddenSheets: string[];
  sectionMapUrls: Record<string, string>;
  ownerId?: string;
  homeCurrency?: string;
  defaultExpenseCurrency?: string;
  readinessExcludedChecks?: string[];
  travellerIds?: string[];
  shareConfig?: TripShareConfig;
  // Prompt 6 — Budget targets, history, completion & archive metadata
  categoryBudgets?: Record<string, number>;
  dailySpendTarget?: number | null;
  budgetHistory?: { id: string; ts: number; previousBudget: number; newBudget: number; note?: string }[];
  completedAt?: number | null;
  archiveRetrospective?: string;
  clonedFromTripId?: string | null;
  // Settings & Personalisation Transformation — per-trip preference overrides (inherit global defaults when omitted)
  settingsOverride?: TripSettingsOverride;
  createdAt: number;
  updatedAt: number;
}

export interface TrashTrip extends Trip {
  deletedAt: number;
}

export interface TrashExpenseItem {
  id: string;
  tripId: string;
  tripName: string;
  expense: Expense;
  deletedAt: number;
}

export interface TrashState {
  trips: TrashTrip[];
  expenses: TrashExpenseItem[];
}

export interface ActivityLogItem {
  id: string;
  ts: number;
  action: string;
  detail: string;
}

export interface Settings {
  mapsApiKey: string;
  homeCurrency?: string;
  githubEnabled: boolean;
  githubToken: string;
  githubOwner: string;
  githubRepo: string;
  githubPath: string;
  githubBranch: string;
  githubSha: string | null;
  githubLastSyncAt: number | null;
  tripTabOrder: string[];
  disabledTabs?: string[];
  // Feature customisation & display toggles
  showHaulBadges?: boolean;
  showAttireBadges?: boolean;
  showLuggageBadges?: boolean;
  showCountdownBadge?: boolean;
  showUpNextStrip?: boolean;
  showItineraryMap?: boolean;
  showResearchMap?: boolean;
  enableCurrencyConverter?: boolean;
  defaultShowArchived?: boolean;
  documentExpiryReminderDays?: number;
  secondaryReminderDays?: number;
  // Prompt 5 — Planning, Calendar, Reminders, Packing, Readiness & Assistant preferences
  defaultCalendarView?: CalendarViewMode;
  defaultTaskPriority?: TravelTaskPriority;
  inAppRemindersEnabled?: boolean;
  reminderRules?: ReminderRule[];
  packingIncludeWeatherGuidance?: boolean;
  readinessShowOptionalDimensions?: boolean;
  assistantConfirmActions?: boolean;
  assistantShowEvidenceDetails?: boolean;
  // Prompt 6 — Travel Atlas, Finance Intelligence, Journal & Archive preferences
  financeWarningThresholdPct?: number;
  financeShowEstimatesInSummary?: boolean;
  journalDefaultStatus?: 'draft' | 'published';
  atlasShowResearchedDestinations?: boolean;
  atlasShowIncompleteDataNotices?: boolean;
  archiveIncludeCancelled?: boolean;
  // Prompt 7 — Personal Travel Intelligence, Privacy, Research & Automation preferences
  personalisationEnabled?: boolean;
  showInferredPreferences?: boolean;
  allowPreferenceSuggestions?: boolean;
  maskSensitiveWalletInUI?: boolean;
  excludePrivateDataFromSearchAndAI?: boolean;
  showCommandCentreRecommendations?: boolean;
  automationRules?: AutomationRule[];

  // Settings & Personalisation Transformation (Areas A–K)
  activeProfileId?: string;
  // A. Personalisation & Appearance
  themeMode?: 'editorial_light' | 'editorial_dark' | 'high_contrast';
  accentPalette?: 'brass' | 'slate_blue' | 'forest' | 'plum';
  typographyScale?: 'compact' | 'standard' | 'comfortable';
  fontStyle?: 'editorial_serif' | 'clean_sans';
  uiDensity?: 'compact' | 'comfortable' | 'spacious';
  cardStyle?: 'elevated' | 'bordered' | 'flat';
  motionPreference?: 'full' | 'reduced' | 'none';
  highContrastMode?: boolean;
  // B. Dashboard & Home
  dashboardLayoutPreset?: 'standard' | 'compact' | 'planner';
  dashboardSectionOrder?: string[];
  dashboardHiddenSections?: string[];
  tripCardShowDates?: boolean;
  tripCardShowCountry?: boolean;
  tripCardShowBudgetBar?: boolean;
  tripCardShowPerPerson?: boolean;
  tripCardShowStatusChip?: boolean;
  // C. Navigation & Workspace
  hiddenDashTabs?: string[];
  pinnedDashTabs?: string[];
  dashNavOrder?: string[];
  sidebarBehavior?: 'expanded' | 'compact' | 'remember';
  defaultLandingTab?: string;
  enableKeyboardShortcuts?: boolean;
  // D. Trips & Planning
  defaultTripStatus?: 'upcoming' | 'completed';
  defaultTripTravelers?: number;
  defaultTripCategory?: string;
  customTripCategories?: string[];
  defaultTimelineMode?: 'days' | 'dates';
  dateFormat?: 'DD/MM/YYYY' | 'YYYY-MM-DD' | 'MMM D, YYYY';
  timeFormat?: '24h' | '12h';
  preferredTimezone?: string;
  connectionBufferWarningMins?: number;
  // E. Travel Inbox & Reservations
  defaultReservationCategory?: ReservationCategory;
  customReservationCategories?: string[];
  defaultReservationStatus?: ReservationStatus;
  reservationsDefaultSort?: 'date' | 'supplier' | 'category';
  inboxExtractionConfidenceThreshold?: number;
  inboxDuplicateSensitivity?: 'strict' | 'balanced' | 'relaxed';
  inboxSuggestTripAssociation?: boolean;
  inboxAutoNamingFormat?: 'supplier_dest' | 'category_ref' | 'filename';
  // F. Travel Finance
  currencySymbolPosition?: 'before' | 'after';
  financeDecimals?: 0 | 2;
  financeRoundingMode?: 'nearest' | 'floor' | 'ceil';
  financeShowCostBreakdownByCategory?: boolean;
  financeShowExchangeRateSource?: boolean;
  // G. Journal & Knowledge
  journalDefaultLayout?: 'cards' | 'timeline' | 'compact_list';
  journalDefaultCategories?: string[];
  journalShowGeoPins?: boolean;
  notesPracticalOrder?: 'standard' | 'emergency_first';
  journalIncludeInGlobalSearch?: boolean;
  journalPrivacyDefault?: 'private_local' | 'shareable';
  // H. Packing & Preparation
  packingDefaultView?: 'checklist' | 'by_category' | 'by_stage';
  packingDefaultQuantity?: number;
  packingWeightUnit?: 'kg' | 'lb';
  packingTempUnit?: 'C' | 'F';
  packingShowCompletionPct?: boolean;
  packingCustomCategories?: string[];
  // I. Travel Intelligence & Maps
  assistantSuggestionMode?: 'proactive' | 'on_demand';
  assistantWarningSensitivity?: 'all' | 'important_only' | 'critical_only';
  mapDistanceUnit?: 'km' | 'mi';
  mapMarkerClustering?: boolean;
  mapDefaultLayer?: 'roadmap' | 'terrain' | 'satellite';
  // J. Notifications & Reminders
  reminderDefaultPriority?: TravelTaskPriority;
  reminderCategoriesEnabled?: string[];
  // K. Data, Privacy & Integrations
  autoBackupReminderDays?: number;
}

export type TripOverridableSettingKey =
  | 'homeCurrency'
  | 'financeWarningThresholdPct'
  | 'financeDecimals'
  | 'financeRoundingMode'
  | 'defaultTimelineMode'
  | 'dateFormat'
  | 'timeFormat'
  | 'preferredTimezone'
  | 'connectionBufferWarningMins'
  | 'packingWeightUnit'
  | 'packingTempUnit'
  | 'packingDefaultQuantity'
  | 'assistantWarningSensitivity'
  | 'showItineraryMap'
  | 'showResearchMap'
  | 'readinessShowOptionalDimensions'
  | 'mapDistanceUnit';

export type TripSettingsOverride = Partial<Pick<Settings, TripOverridableSettingKey>>;

export interface TripSummary {
  id: string;
  name: string;
  year: number;
  status: string;
  budget: number;
  expenseCount: number;
  planItemCount: number;
  country?: string;
}

export interface BackupSnapshot {
  id: string;
  name: string;
  trigger: 'auto' | 'manual' | 'checkpoint';
  timestamp: number;
  tripCount: number;
  tripsSummary: TripSummary[];
  changesSummary?: string;
  ownerId?: string;
  state: {
    trips: Trip[];
    categories: Category[];
    sheets: Sheet[];
    settings?: Settings;
  };
}

export type ReservationCategory = 'air' | 'accommodation' | 'transport' | 'activity' | 'other';
export type ReservationStatus = 'confirmed' | 'pending' | 'cancelled' | 'changed' | 'awaiting_payment' | 'paid' | 'refund_pending' | 'refund_received' | 'needs_attention';
export type PaymentStatus = 'paid' | 'unpaid' | 'part_paid' | 'refunded';

export interface ReservationItem {
  id: string;
  tripId: string;
  category: ReservationCategory;
  supplier: string;
  bookingReference: string;
  status: ReservationStatus;
  paymentStatus: PaymentStatus;
  startDate: string | null;
  startTime: string | null;
  endDate: string | null;
  endTime: string | null;
  timezone?: string;
  location?: string;
  address?: string;
  cost: number | null;
  currency: string;
  originalCost?: number | null;
  exchangeRate?: number | null;
  cancellationDeadline?: string | null;
  travelers?: string[];
  notes?: string;
  documentIds?: string[];
  sourceInboxId?: string | null;
  createdAt: number;
  updatedAt: number;
  travellerIds?: string[];
  linkedExpenseId?: string | null;
  amountPaid?: number | null;
  refundAmount?: number | null;
  cancellationCharge?: number | null;
  customCategoryLabel?: string;
  airDetails?: {
    flightNumber?: string;
    airline?: string;
    departureAirport?: string;
    arrivalAirport?: string;
    departureTerminal?: string;
    arrivalTerminal?: string;
    seat?: string;
    baggageAllowance?: string;
  };
  accommodationDetails?: {
    propertyName?: string;
    roomType?: string;
    numberOfGuests?: number;
    checkInTime?: string;
    checkOutTime?: string;
  };
  transportDetails?: {
    operator?: string;
    route?: string;
    stationFrom?: string;
    stationTo?: string;
    vehicleNumber?: string;
    seat?: string;
  };
  activityDetails?: {
    provider?: string;
    duration?: string;
    meetingPoint?: string;
    entryRequirements?: string;
  };
  changeHistory?: {
    id: string;
    ts: number;
    action: string;
    details: string;
  }[];
}

export interface InboxItem {
  id: string;
  tripId?: string | null;
  fileName: string;
  fileType: 'pdf' | 'image' | 'text' | 'screenshot';
  mimeType?: string;
  fileSize: number;
  blobId?: string;
  dataUrl?: string;
  extractedText?: string;
  lifecycle: 'received' | 'processing' | 'review_required' | 'approved' | 'filed' | 'needs_attention' | 'duplicate_suspected' | 'rejected' | 'archived';
  extractedFields: {
    supplier?: string;
    category?: ReservationCategory;
    bookingReference?: string;
    confirmationNumber?: string;
    startDate?: string;
    startTime?: string;
    endDate?: string;
    endTime?: string;
    location?: string;
    address?: string;
    cost?: number;
    currency?: string;
    traveller?: string;
    notes?: string;
    confidence?: number;
    missingFields?: string[];
    inferred?: string[];
  };
  approvedReservationId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export type FlightStatus =
  | 'scheduled'
  | 'check_in_available'
  | 'check_in_completed'
  | 'boarding'
  | 'departed'
  | 'delayed'
  | 'cancelled'
  | 'landed'
  | 'arrived';

export interface FlightStatusUpdate {
  id: string;
  ts: number;
  status: FlightStatus;
  source: 'manual' | 'last_known' | 'provider';
  note?: string;
}

export interface FlightSegment {
  id: string;
  journeyId: string;
  legOrder: number;
  tripId: string;
  reservationId?: string | null;
  airline: string;
  operatingAirline?: string;
  flightNumber: string;
  bookingReference: string;
  ticketNumber?: string;
  departureAirport: string;
  departureAirportCode: string;
  arrivalAirport: string;
  arrivalAirportCode: string;
  departureTerminal?: string;
  arrivalTerminal?: string;
  departureGate?: string;
  arrivalGate?: string;
  departureDate: string;
  departureTime: string;
  arrivalDate: string;
  arrivalTime: string;
  departureTimezone?: string;
  arrivalTimezone?: string;
  seat?: string;
  cabinClass?: string;
  baggageAllowance?: string;
  travellerIds?: string[];
  passengerName?: string;
  checkInStatus?: 'not_open' | 'open' | 'completed';
  checkInWindow?: string;
  boardingInfo?: string;
  status: FlightStatus;
  statusSource: 'manual' | 'last_known' | 'provider';
  statusUpdatedAt: number;
  statusHistory?: FlightStatusUpdate[];
  documentIds?: string[];
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export type TransportMode =
  | 'rail'
  | 'high_speed_rail'
  | 'sleeper_train'
  | 'bus'
  | 'coach'
  | 'car_hire'
  | 'taxi'
  | 'private_transfer'
  | 'ferry'
  | 'cruise'
  | 'other';

export interface TransportSegment {
  id: string;
  tripId: string;
  reservationId?: string | null;
  mode: TransportMode;
  operator: string;
  route: string;
  departurePoint: string;
  arrivalPoint: string;
  departureDate: string;
  departureTime: string;
  arrivalDate: string;
  arrivalTime: string;
  timezone?: string;
  seatOrCarriage?: string;
  ticketReference?: string;
  vehicleDetails?: string;
  pickupLocation?: string;
  dropoffLocation?: string;
  providerContact?: string;
  collectionInstructions?: string;
  returnInstructions?: string;
  cost: number | null;
  currency: string;
  travellerIds?: string[];
  documentIds?: string[];
  status: 'scheduled' | 'confirmed' | 'delayed' | 'cancelled' | 'completed';
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface TravellerEmergencyContact {
  name: string;
  relationship: string;
  phone: string;
  email?: string;
}

export type TravelPace = 'relaxed' | 'balanced' | 'fast_paced';
export type AccommodationStandard = 'budget' | 'mid_range' | 'upscale' | 'luxury' | 'boutique';
export type BudgetStyle = 'value' | 'balanced' | 'comfort' | 'luxury';

/**
 * Explicitly recorded personal travel preferences on a TravellerProfile.
 * Never silently overwritten by behavioral inference.
 */
export interface TravellerPreferences {
  preferredDestinations: string[];
  preferredRegions: string[];
  interests: string[];
  accommodationTypes: string[];
  accommodationStandard?: AccommodationStandard | '';
  preferredAirlines: string[];
  cabinClass?: 'economy' | 'premium_economy' | 'business' | 'first' | '';
  transportMethods: string[];
  diningPreferences: string[];
  activityPreferences: string[];
  travelPace?: TravelPace | '';
  preferredTripDurationDays?: number | null;
  preferredExperiences: string[];
  budgetStyle?: BudgetStyle | '';
  dailyBudgetComfort?: number | null;
  accessibilityRequirements?: string;
  practicalNotes?: string;
  updatedAt?: number;
}

export interface TravellerProfile {
  id: string;
  isPrimary: boolean;
  preferredName: string;
  legalTravelName: string;
  dateOfBirth?: string;
  nationalities?: string[];
  countryOfResidence?: string;
  preferredLanguage?: string;
  email?: string;
  phone?: string;
  emergencyContact?: TravellerEmergencyContact;
  accessibilityNotes?: string;
  seatPreference?: string;
  mealPreference?: string;
  notes?: string;
  travelPreferences?: TravellerPreferences;
  createdAt: number;
  updatedAt: number;
}

export type WalletDocCategory =
  | 'passport'
  | 'visa'
  | 'national_id'
  | 'driving_licence'
  | 'idp'
  | 'travel_insurance'
  | 'health_vaccination'
  | 'membership_card'
  | 'flight_ticket'
  | 'rail_ticket'
  | 'hotel_confirmation'
  | 'car_hire'
  | 'cruise'
  | 'emergency_contact'
  | 'other';

export interface WalletDocument {
  id: string;
  category: WalletDocCategory;
  name: string;
  issuingAuthority?: string;
  issuingCountry?: string;
  holderTravellerId?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  referenceNumber?: string;
  tripId?: string | null;
  reservationId?: string | null;
  blobId?: string | null;
  fileName?: string;
  mimeType?: string;
  size?: number;
  notes?: string;
  verificationStatus: 'verified' | 'unverified' | 'pending_review';
  reminderDaysOverride?: number | null;
  createdAt: number;
  updatedAt: number;
}

export type RequirementVerificationStatus =
  | 'verified_official'
  | 'user_entered'
  | 'unverified_reference'
  | 'needs_review';

export interface TravelRequirementRecord {
  id: string;
  country: string;
  destination?: string;
  travellerId?: string | null;
  tripId?: string | null;
  travelDates?: string;
  visaRequirements: string;
  passportValidityRequirements: string;
  entryDocumentation: string;
  transitRequirements: string;
  drivingRequirements: string;
  insuranceConsiderations: string;
  localEmergencyInfo: string;
  generalGuidance: string;
  sourceUrl?: string;
  dateChecked?: string;
  verificationStatus: RequirementVerificationStatus;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export type LoyaltyCategory = 'airline' | 'hotel' | 'rail_transport' | 'lounge_club' | 'other';

export interface LoyaltyBalanceEntry {
  id: string;
  ts: number;
  previousBalance: number;
  newBalance: number;
  delta: number;
  note?: string;
}

export interface LoyaltyMembership {
  id: string;
  category: LoyaltyCategory;
  programmeName: string;
  provider: string;
  membershipNumber: string;
  memberName: string;
  travellerId?: string | null;
  tier?: string;
  pointsBalance: number;
  balanceUpdatedAt: number;
  expiryDate?: string | null;
  qualificationPeriod?: string;
  statusBenefits?: string;
  notes?: string;
  linkedReservationIds?: string[];
  balanceHistory: LoyaltyBalanceEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface TripCompanion {
  id: string;
  travellerId: string;
  role: 'primary' | 'companion' | 'emergency_contact';
  bookingIds?: string[];
  canReceiveItinerary?: boolean;
}

export interface TripShareConfig {
  tripId: string;
  includeOverview: boolean;
  includeItinerary: boolean;
  selectedPlanItemIds: string[];
  includeFlights: boolean;
  includeAccommodation: boolean;
  includeTransport: boolean;
  includeEmergencyContacts: boolean;
  includeAuthorizedDocs: boolean;
  authorizedDocIds: string[];
  companions: TripCompanion[];
  updatedAt: number;
}

export type CalendarViewMode = 'month' | 'week' | 'day' | 'timeline' | 'upcoming';

export type TravelTaskCategory =
  | 'personal'
  | 'trip_prep'
  | 'booking_deadline'
  | 'check_in'
  | 'payment_deadline'
  | 'document_renewal'
  | 'packing'
  | 'activity_prep'
  | 'departure'
  | 'return_home';

export type TravelTaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type PreparationStage =
  | 'before_departure'
  | 'departure_day'
  | 'during_travel'
  | 'arrival'
  | 'return_journey'
  | 'after_return';

export interface TravelTask {
  id: string;
  title: string;
  description?: string;
  tripId?: string | null;
  category: TravelTaskCategory;
  stage?: PreparationStage;
  /** Calendar date-only YYYY-MM-DD (never UTC-shifted) */
  dueDate?: string | null;
  /** Optional local time HH:mm */
  dueTime?: string | null;
  priority: TravelTaskPriority;
  completed: boolean;
  completedAt?: number | null;
  notes?: string;
  relatedReservationId?: string | null;
  relatedDocumentId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export type ReminderAnchor =
  | 'departure'
  | 'arrival'
  | 'check_in'
  | 'reservation_time'
  | 'payment_deadline'
  | 'document_expiry'
  | 'activity_date'
  | 'task_due';

export interface ReminderRule {
  id: string;
  label: string;
  anchor: ReminderAnchor;
  /** Hours relative to anchor (negative = before event, e.g. -24 for 24 hours before) */
  offsetHours: number;
  enabled: boolean;
  channel: 'in_app_only';
}

export interface PackingTemplateItem {
  category: string;
  name: string;
  qty: number;
  notes?: string;
}

export interface PackingTemplate {
  id: string;
  name: string;
  description?: string;
  tripStyle?: string;
  items: PackingTemplateItem[];
  createdAt: number;
  updatedAt: number;
}

export type DestinationClassification = 'visited' | 'booked' | 'planned' | 'researched';

export interface DestinationSavedPlace {
  id: string;
  name: string;
  category?: string;
  note?: string;
}

export interface DestinationProfile {
  id: string;
  name: string;
  city?: string;
  country: string;
  region?: string;
  lat?: number | null;
  lng?: number | null;
  classification?: DestinationClassification;
  favourite?: boolean;
  rating?: number | null;
  notes?: string;
  observations?: string;
  savedPlaces?: DestinationSavedPlace[];
  photoIds?: string[];
  createdAt: number;
  updatedAt: number;
}

export interface MediaAsset {
  id: string;
  blobId: string;
  fileName: string;
  mimeType: string;
  size: number;
  caption?: string;
  takenDate?: string | null;
  tripId?: string | null;
  destinationId?: string | null;
  journalEntryId?: string | null;
  createdAt: number;
}

export interface JournalEntry {
  id: string;
  title: string;
  date: string;
  time?: string | null;
  tripId?: string | null;
  destinationId?: string | null;
  destinationLabel?: string;
  body: string;
  personalNotes?: string;
  status: 'draft' | 'published';
  favourite?: boolean;
  rating?: number | null;
  tags: string[];
  photoIds: string[];
  isRetrospective?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type ResearchDomain =
  | 'country'
  | 'city'
  | 'region'
  | 'accommodation'
  | 'restaurant'
  | 'attraction'
  | 'activity'
  | 'transport'
  | 'shopping'
  | 'cultural'
  | 'logistics'
  | 'event'
  | 'seasonal';

export type ResearchLifecycleStatus =
  | 'researching'
  | 'shortlisted'
  | 'selected'
  | 'added_to_trip'
  | 'visited'
  | 'archived';

export type EvidenceQuality =
  | 'verified_source'
  | 'secondary_source'
  | 'user_note'
  | 'unverified';

export interface ResearchSourceRef {
  id: string;
  sourceTitle: string;
  sourceUrl?: string;
  retrievedDate?: string;
  evidenceQuality: EvidenceQuality;
  conflictingInfo?: boolean;
  verificationRequired?: boolean;
  notes?: string;
}

export interface ResearchCollection {
  id: string;
  name: string;
  description?: string;
  folder?: string;
  tags: string[];
  favourite?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ResearchLibraryItem {
  id: string;
  collectionId?: string | null;
  folder?: string;
  domain: ResearchDomain;
  title: string;
  destinationLabel?: string;
  destinationId?: string | null;
  tripId?: string | null;
  status: ResearchLifecycleStatus;
  favourite?: boolean;
  rating?: number | null;
  tags: string[];
  notes: string;
  location?: string;
  priceEstimate?: number | null;
  currency?: string;
  travelTimeMinutes?: number | null;
  pros: string[];
  cons: string[];
  sourceRefs: ResearchSourceRef[];
  photoIds: string[];
  promotedPlanItemId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface SavedResearchSearch {
  id: string;
  name: string;
  query: string;
  domain?: ResearchDomain | 'all';
  status?: ResearchLifecycleStatus | 'all';
  collectionId?: string | 'all';
  tag?: string;
  createdAt: number;
}

export type AutomationRuleId =
  | 'document_expiry_prep'
  | 'missing_research_before_departure'
  | 'unresolved_trip_prep'
  | 'budget_threshold_warning'
  | 'travel_document_requirements'
  | 'post_trip_followup'
  | 'incomplete_journal_records';

export interface AutomationRule {
  id: AutomationRuleId;
  label: string;
  description: string;
  enabled: boolean;
  leadDays?: number;
}

export interface AssistantThreadMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  summary?: string;
}

export interface AssistantConversationThread {
  id: string;
  title: string;
  scopeTripId?: string | null;
  messages: AssistantThreadMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface AppState {
  categories: Category[];
  sheets: Sheet[];
  trips: Trip[];
  trash: TrashState;
  activityLog: ActivityLogItem[];
  settings: Settings;
  reservations: ReservationItem[];
  travelInbox: InboxItem[];
  flightSegments: FlightSegment[];
  transportSegments: TransportSegment[];
  travellers: TravellerProfile[];
  walletDocuments: WalletDocument[];
  travelRequirements: TravelRequirementRecord[];
  loyaltyMemberships: LoyaltyMembership[];
  travelTasks: TravelTask[];
  packingTemplates: PackingTemplate[];
  dismissedReminderIds?: string[];
  destinations: DestinationProfile[];
  journalEntries: JournalEntry[];
  mediaAssets: MediaAsset[];
  researchCollections: ResearchCollection[];
  researchItems: ResearchLibraryItem[];
  savedResearchSearches: SavedResearchSearch[];
  dismissedInferredPreferenceIds?: string[];
  dismissedRecommendationIds?: string[];
  assistantThreads: AssistantConversationThread[];
}

export interface HistoryEntry {
  dateKey: string;
  timestamp: number;
  snapshot: string;
}

export const CUR = '£';
export const APP_VERSION = '1.33.0';

export const SHEET_TO_CAT: Record<string, string> = {
  'Hotels': 'Hotels',
  'Restaurants': 'Food & Drink',
  'Cheap Eats': 'Food & Drink',
  'Bars': 'Food & Drink',
  'Coffee': 'Food & Drink',
  'Coffee Shops': 'Food & Drink',
  'Activities': 'Excursions',
  'Sights': 'Excursions',
  'Things To Do': 'Excursions',
  'Transport / Transfers': 'Transportation',
  'Suit Supply': 'Shopping',
  'Shopping': 'Shopping',
  'Pubs': 'Food & Drink',
  'Wine Bars': 'Food & Drink',
  'Cocktails': 'Food & Drink',
  'Cigars': 'Misc',
};

export const PACKING_CATEGORIES = [
  { key: 'Clothing', color: '#35597a' },
  { key: 'Footwear', color: '#4d6073' },
  { key: 'Accessories', color: '#7d6b4d' },
  { key: 'Toiletries', color: '#6a4a6e' },
  { key: 'Electronics', color: '#5b6672' },
  { key: 'Chargers & Adapters', color: '#4a5560' },
  { key: 'Documents', color: '#a63a2e' },
  { key: 'Health', color: '#35695c' },
  { key: 'Activity Equipment', color: '#4a8a86' },
  { key: 'Misc', color: '#8a7a3a' }
];

export const PACKING_ESSENTIALS = [
  { name: 'Passport', category: 'Documents', qty: 1 },
  { name: 'Boarding passes / e-tickets', category: 'Documents', qty: 1 },
  { name: 'Travel insurance docs', category: 'Documents', qty: 1 },
  { name: 'Phone charger', category: 'Electronics', qty: 1 },
  { name: 'Travel adapter', category: 'Electronics', qty: 1 },
  { name: 'Headphones', category: 'Electronics', qty: 1 },
  { name: 'Toothbrush', category: 'Toiletries', qty: 1 },
  { name: 'Toothpaste', category: 'Toiletries', qty: 1 },
  { name: 'Deodorant', category: 'Toiletries', qty: 1 },
  { name: 'Sunscreen', category: 'Toiletries', qty: 1 },
  { name: 'Medication', category: 'Health', qty: 1 },
  { name: 'Painkillers', category: 'Health', qty: 1 },
  { name: 'Underwear', category: 'Clothing', qty: 7 },
  { name: 'Socks', category: 'Clothing', qty: 7 },
  { name: 'Sunglasses', category: 'Clothing', qty: 1 },
  { name: 'Swimwear', category: 'Clothing', qty: 1 }
];

export const TRIP_TAB_LABELS: Record<string, string> = {
  budget: 'Budget',
  charts: 'Charts',
  plan: 'Plan',
  attire: 'Attire & Bags',
  hauls: 'Lounges & Hauls',
  research: 'Research',
  posttrip: 'Visited',
  packing: 'Packing',
  notes: 'Notes'
};

export const CHANGELOG: Record<string, string> = {
  '1.33.0': 'Functional Niggles, Defect Resolution, Data Integrity & Initial Consistency Programme (Prompt 1): verified authoritative trip budget calculations and editing, in-trip calendar contextual continuity and return navigation, research-to-planning promotion integrity, document attachments, icon/typography consistency, and comprehensive automated test suites.',
  '1.32.2': 'Monochrome UI icon scheme: mobile tabs use Lucide stroke icons (ink/brass); decorative emoji removed site-wide from dashboard, trip chrome, modals, maps, and actions; currency/country flags and star ratings retained; mono-icons.css enforces currentColor strokes.',
  '1.32.1': 'Monochrome UI icon scheme: mobile tabs use Lucide stroke icons (ink/brass); decorative emoji removed site-wide from dashboard, trip chrome, modals, maps, and actions; currency/country flags and star ratings retained; mono-icons.css enforces currentColor strokes.',
  '1.32.0': 'Final Programme Completion & Release Acceptance: hardened offline-capable Cloud Synchronisation engine with persistent pending-write queue, truthful 7-state sync status, optimistic concurrency detection, and interactive Sync Conflict Resolution Modal (Keep Local, Use Cloud, Keep Both); strict external URL protocol sanitization across all 7 user-link surfaces; credential stripping on JSON, ZIP, GitHub, and Firestore backup/sync exports; pre-restore read-only ZIP archive validation and 17-domain Data Integrity Audit; Editorial-command React ErrorBoundary with credential-safe emergency export; memoised cross-workspace selectors; and full 48-requirement programme verification.',
  '1.31.0': 'Personal Travel Intelligence, Discover & Research, Travel Profile & Wallet, and Cross-Application Intelligence: structured Traveller Preferences with explicit vs inferred separation and zero silent promotion; Personal Travel Insights analytics with small-sample disclosures; unified Travel Wallet integrating documents, loyalty memberships, insurance/emergency contacts, and contextual Trip Wallet with strict privacy masking; Discover & Research library with 13 domains, collections, folders, saved searches, evidence/source quality tracking, lifecycle workflow, side-by-side comparison matrix, and research-to-trip promotion without fabricating reservations; 6-tier evidence-classified Travel Assistant with confirmation-gated multi-workspace actions and persisted threads; Cross-Application Intelligence Engine with deduplicated consolidated warnings and user-controlled rule-based automation; enhanced Command Centre, category-filtered privacy-safe Global Search & Command Palette; and ZIP v6 full backup/restore.',
  '1.30.0': 'Travel Atlas, Finance Intelligence, Travel Journal & Memories, and Trip Archive: interactive Travel Atlas with visited/booked/planned/researched separation, reusable destination intelligence profiles, travel statistics, and resilient Google Maps + offline SVG map fallback; unified Travel Finance Intelligence workspace distinguishing actual, committed, estimated, budgeted, outstanding, and refunded expenditure with multi-currency historical rate preservation, category budgets, daily targets, threshold warnings, and multi-dimensional reporting; Travel Journal & Memories with draft/published entries, IndexedDB photo library reuse, chronological Memory Timeline, and grounded Trip Retrospectives; and Trip Archive with non-destructive trip completion, retrospective notes, and independent trip cloning from historical references.',
  '1.29.0': 'Intelligent Travel Planning, Calendar, Trip Readiness & Travel Assistant: unified Travel Calendar (Monthly, Weekly, Daily, Timeline, Upcoming, Trip-specific & Multi-trip) with conflict and missing-segment detection; central Travel Tasks & In-App Reminders engine; 12-dimension Trip Readiness Centre with transparent weighted scoring and mandatory vs optional separation; interactive evidence-based Travel Assistant with fact/inference separation and user-confirmed actions; mobile-prioritised Travel Day Command Centre; and Packing & Preparation Workspace with contextual suggestions, reusable templates, non-mutating trip list cloning, and 6-stage preparation workflows.',
  '1.28.0': 'Traveller Services Ecosystem: persistent Editorial-command sidebar navigation and Cmd+K global command palette; Flights & Transport Centre with multi-leg segments, manual status history, and explainable layover analysis; Traveller Profiles; Travel Document Wallet (IndexedDB) with masked identifiers and expiry monitoring; Destination Travel Requirements; Loyalty & Membership Manager; Controlled Privacy-Safe Trip Sharing; Deterministic Travel Assistant; and complete ZIP backup/restore across all records.',
  '1.27.0': 'Reservations, Travel Inbox & Master Travel Itinerary: confirmation intake and extraction workflow with duplicate detection, Reservation Centre across Air, Accommodation, Transport, Activities and Custom categories, and chronological Master Itinerary with gap/overlap warnings.',
  '1.26.0': 'Editorial-command Visual Identity: Fraunces, Cormorant Garamond, Plus Jakarta Sans and IBM Plex Mono typography, warm vellum surfaces, navy command hero, readiness scoring, and IndexedDB ZIP backup foundations.',
  '1.24.2': 'chore: restore pre-regression snapshot (1.25.12) via workflow; fix: simplify Pages deploy (no npm cache, force gh-pages); fix: deploy built dist to gh-pages so the site loads Touched: CI workflows.',
  '1.24.1': 'chore: in-app CHANGELOG 1.24.0 entry; Document owner-controlled preservation exports; Keep trip workspace capabilities on updated PR branch; Implement TP01 preservation roadmap foundations; Restore original TripDetailView formatting (detail-header, tab-bar, figs) Touched: Dependencies, App shell, DashboardView.tsx, Header.tsx, Modals.tsx, Trip detail / tabs, TripMap.tsx, Cloud / Firebase context.',
  '1.25.12': 'Research: dismissing a promoted place also deletes it from Plan; Dismiss research item also removes linked Plan entry Touched: Changelog, Dependencies, Types / app version.',
  '1.25.11': 'Research: dismissing a promoted place also deletes it from Plan; Dismiss research item also removes linked Plan entry Touched: CI workflows, Maintenance scripts, App shell.',
  '1.25.10': 'Maintenance updates across the app.',
  '1.25.9': 'fix: reliable map geocoding (retries, batch, persist lat/lng); fix: map geocoding retries, full queue, persist coordinates Touched: Changelog, Dependencies, Types / app version.',
  '1.25.8': 'fix: reliable map geocoding (retries, batch, persist lat/lng); fix: map geocoding retries, full queue, persist coordinates; Plan: drag category sections + quick hide/collapse like Research Touched: CI workflows, Maintenance scripts, ResearchMap.tsx, TripMap.tsx, Types / app version, geocodePlace.ts.',
  '1.25.7': 'Changelog history correction applied for 1.25.x (IndexedDB docs, Notes redesign, in-browser PDFs, versioning tooling).',
  '1.25.6': 'Version notes now summarise real commits and touched areas instead of generic Auto bump lines; 1.25.0–1.25.5 history rewritten with feature detail.',
  '1.25.5': 'Trip documents stored in IndexedDB (up to ~40 MB each) instead of base64 in localStorage; legacy uploads migrate automatically; trip saves keep metadata only; optional cloudUrl field for future cross-device files.',
  '1.25.4': 'Notes section polish follow-up: collapse/remove persistence wiring and stylesheet refinements for the cleaned Notes tab.',
  '1.25.3': 'Notes tab redesign: calmer typography, text actions instead of emoji icons, collapsible and removable sections; geo-pins and practicality removed for all trips going forward.',
  '1.25.2': 'PDFs (and other viewable uploads) open in a new browser tab via blob URLs; separate Download control retained.',
  '1.25.1': 'Versioning tooling: APP_VERSION / package.json / CHANGELOG kept in sync, with automated patch bumps on main.',
  '1.25.0': 'Document uploads on Budget and Notes; Research category sections drag-reorder; Plan timeline By time or Manual; hour-by-hour only shows timed items; inline star priority on Plan; dismissed rows strikethrough; collapsed sections and views persist; tab bar shows only known enabled tabs including Notes.',
  '1.24.0': 'Improved mobile usability with a bottom tab bar and responsive Plan timeline so titles are no longer clipped on small screens. Replaced up/down reorder controls with drag-and-drop across Plan, Research and Packing lists. Added single-click inline editing for section titles. Research now offers a quick-add (+) that promotes a place to Plan without opening the form, and a Plan button that opens the edit form while staying on Research. Star priority from Research is copied onto Plan items and shown under the name in the Plan table and timeline. Moved Plan items back to Research keep their priority.',
  '1.22.0': 'Added a Notes tab to every trip with four sections: My Raw Context and Audio Logs for first-person journal notes with optional voice dictation, Web Clips and References saved as Site - Title links with a one-line reason and copy-as-Markdown, Saved Geo-Pins for coordinates or Google Maps links with one-tap Open in Maps and a use-my-location button, and a Practical Dashboard for currency, safety level, emergency number and essential apps. Added automatic migration of any existing single-line trip note into the new journal, and notes are included in trip duplicates, backups, cloud sync and GitHub sync. Improved the Reorder Tabs list so the new Notes tab can be moved or hidden like any other tab.',
  '1.21.0': 'Added a Data & Sync tab to Settings that groups Export, Import, the Backup & Recovery Vault, GitHub Push, Pull and set-up, Trash and the Activity Log into clearly labelled sections. Improved the header by moving Settings to the top-right corner beside the single version button, and moved GitHub Push and Pull out of the header into Settings with a clear connected or not-configured status. Removed the footer, as every link it held now lives in the header or in Settings, so Version History and Settings each appear only once.',
  '1.20.0': 'Added inline editing of section headers on the Plan, Research and Visited tabs: click the pencil or double-click a name to rename it, or click the colour dot to recolour it, with Enter to save, Esc to cancel and duplicate-name protection. Added automatic carry-over when a category or section is renamed, so plan and research items, per-trip map links, hidden sections, budget categories, manual estimates and trashed trips all follow the new name. Added a safeguard so a renamed section keeps its default budget category instead of dropping to Other. Fixed deleting an expense category so its expenses are moved to Other, as the confirmation promised. Fixed category name fields losing focus after every keystroke and swallowing spaces, and allowed the field to be cleared while retyping. Fixed the Version History and Backup & Recovery dialogs, which were unstyled because they relied on Tailwind classes, and rebuilt them to match the Settings dialog. Improved the header toolbar with a single consistent button row, grouped Undo/Redo and Git controls, an account menu that closes on outside click and a responsive status line. Improved the Official Website auto-fill from address lookup so it always adds a new link, never replaces existing ones and skips near-duplicate URLs.',
  '1.19.0': 'Renamed application to Trip Planner across all views and document headers. Completely overhauled and reorganized the top-right header control deck with streamlined profile authentication dropdown, live Cloud Protected status badge, compact GitHub push/pull segmented pills, split undo/redo controls, and dedicated triggers for Currency Converter and Settings. Redesigned Version History (Annals & Changelog) with category badges and instant keyword search, redesigned Backup & Recovery Vault with visual snapshots, modernized the Activity Log modal with filter tabs, and upgraded the Settings Hub into a luxury tabbed control center with custom toggle cards and live badge previews.',
  '1.18.3': 'Unified Google Maps initialization into single top-level APIProvider in App.tsx to eliminate duplicate script tags and loader conflicts, added cross-origin script error protection in main.tsx, and ensured maps helper uses anonymous crossorigin attribute.',
  '1.18.2': 'Resolved Firestore collection list permission error for users/trips by decoupling collection list queries from document ID validation, opened test probe read access, and made GitHub Pages base path conditional on GITHUB_ACTIONS environment to prevent dev server pre-warming 302 redirects.',
  '1.18.1': 'Fixed React singleton resolution and Vite dependency pre-bundling configuration (resolve.dedupe & optimizeDeps for react and react-dom), resolving the "Invalid hook call: null is not an object (evaluating resolveDispatcher().useState)" error.',
  '1.18.0': 'Added Trip Archive status allowing trips to be hidden from the dashboard and toggled via the dashboard header with instant restore. Cleaned up boarding passes by removing haul/attire badges by default, backed by comprehensive feature toggles in settings. Fixed Google Maps place search and geocoding in Name/Search to reliably resolve real addresses and display them directly on maps without legacy widget errors.',
  '1.17.0': 'Added Cloud Firestore incremental backup and recovery management with safety checkpoints, snapshot inspection, and selective single-trip restoration. Added GitHub Connection Tester with comprehensive diagnostic checks for token scopes and branch status. Introduced inline & modal tab customization with enable/disable toggles (attire & hauls disabled by default with one-click presets) and resolved duplicate packing tab rendering.',
  '1.16.0': 'Added interactive Google Maps component for the Research section featuring AdvancedMarker elements, category/sheet filtering with item counts, Places API geocoding, InfoWindows with instant "Promote to Plan" actions, and list/map view modes.',
  '1.15.0': 'Added interactive Google Maps itinerary component in TripDetailView featuring AdvancedMarker elements, day-by-day and category filtering, Places API geocoding, InfoWindows, and settings API key integration.',
  '1.14.0': 'Added Cloud Firestore real-time persistence with offline synchronization, luxury heritage aesthetic (warm vellum, burnished brass foil, perforated boarding tickets), dedicated Travel Luggage & Attire Manifest, and Travel Lounge & Specialty Haul diary.',
  '1.13.4': 'An Actual row that is still blank no longer overwrites your own edits to its description, category or quantity: it follows the estimate only until you change it yourself.',
  '1.13.3': 'Fixed the spinner arrows on Qty / Unit Cost fields: the column-resize hit area was swallowing presses on the arrows and starting a column resize instead.',
  '1.13.2': 'Quantity / unit-cost spinner arrows now work repeatedly: each click used to rebuild the whole table and drop focus after one step.',
  '1.13.1': 'Quantity and unit-cost fields now share one set of number helpers across Estimated, Actual and Visited tables.',
  '1.13.0': 'Every planned cost now has a matching Actual Expenses row for all trips.',
  '1.12.0': 'Applied the London trip layout as the shared trip default: Days timeline with manual ordering and dedicated Charts tab.',
  '1.11.8': 'Standardized Plan, Research, Visited, and Packing table resizing.',
  '1.9.0': 'GitHub Sync with push/pull buttons and backup recovery points.',
  '1.8.4': 'Google Maps toggle for Research sections.',
  '1.8.3': 'Undo/Redo covering recent session changes.',
  '1.8.2': 'Automatic rolling backup history snapshot.',
  '1.7.5': 'Added Visited tab with visit completion tracking.'
};

export const COUNTRIES = [
  {code:'AF',name:'Afghanistan'},{code:'AL',name:'Albania'},{code:'DZ',name:'Algeria'},{code:'AD',name:'Andorra'},{code:'AO',name:'Angola'},
  {code:'AG',name:'Antigua and Barbuda'},{code:'AR',name:'Argentina'},{code:'AM',name:'Armenia'},{code:'AU',name:'Australia'},{code:'AT',name:'Austria'},
  {code:'AZ',name:'Azerbaijan'},{code:'BS',name:'Bahamas'},{code:'BH',name:'Bahrain'},{code:'BD',name:'Bangladesh'},{code:'BB',name:'Barbados'},
  {code:'BY',name:'Belarus'},{code:'BE',name:'Belgium'},{code:'BZ',name:'Belize'},{code:'BJ',name:'Benin'},{code:'BT',name:'Bhutan'},
  {code:'BO',name:'Bolivia'},{code:'BA',name:'Bosnia and Herzegovina'},{code:'BW',name:'Botswana'},{code:'BR',name:'Brazil'},{code:'BN',name:'Brunei'},
  {code:'BG',name:'Bulgaria'},{code:'BF',name:'Burkina Faso'},{code:'BI',name:'Burundi'},{code:'KH',name:'Cambodia'},{code:'CM',name:'Cameroon'},
  {code:'CA',name:'Canada'},{code:'CV',name:'Cape Verde'},{code:'CF',name:'Central African Republic'},{code:'TD',name:'Chad'},{code:'CL',name:'Chile'},
  {code:'CN',name:'China'},{code:'CO',name:'Colombia'},{code:'KM',name:'Comoros'},{code:'CG',name:'Congo'},{code:'CD',name:'Congo (DRC)'},
  {code:'CR',name:'Costa Rica'},{code:'HR',name:'Croatia'},{code:'CU',name:'Cuba'},{code:'CY',name:'Cyprus'},{code:'CZ',name:'Czechia'},
  {code:'DK',name:'Denmark'},{code:'DJ',name:'Djibouti'},{code:'DM',name:'Dominica'},{code:'DO',name:'Dominican Republic'},{code:'EC',name:'Ecuador'},
  {code:'EG',name:'Egypt'},{code:'SV',name:'El Salvador'},{code:'GQ',name:'Equatorial Guinea'},{code:'ER',name:'Eritrea'},{code:'EE',name:'Estonia'},
  {code:'SZ',name:'Eswatini'},{code:'ET',name:'Ethiopia'},{code:'FJ',name:'Fiji'},{code:'FI',name:'Finland'},{code:'FR',name:'France'},
  {code:'GA',name:'Gabon'},{code:'GM',name:'Gambia'},{code:'GE',name:'Georgia'},{code:'DE',name:'Germany'},{code:'GH',name:'Ghana'},
  {code:'GR',name:'Greece'},{code:'GD',name:'Grenada'},{code:'GT',name:'Guatemala'},{code:'GN',name:'Guinea'},{code:'GW',name:'Guinea-Bissau'},
  {code:'GY',name:'Guyana'},{code:'HT',name:'Haiti'},{code:'HN',name:'Honduras'},{code:'HK',name:'Hong Kong'},{code:'HU',name:'Hungary'},
  {code:'IS',name:'Iceland'},{code:'IN',name:'India'},{code:'ID',name:'Indonesia'},{code:'IR',name:'Iran'},{code:'IQ',name:'Iraq'},
  {code:'IE',name:'Ireland'},{code:'IL',name:'Israel'},{code:'IT',name:'Italy'},{code:'JM',name:'Jamaica'},{code:'JP',name:'Japan'},
  {code:'JO',name:'Jordan'},{code:'KZ',name:'Kazakhstan'},{code:'KE',name:'Kenya'},{code:'KI',name:'Kiribati'},{code:'KW',name:'Kuwait'},
  {code:'KG',name:'Kyrgyzstan'},{code:'LA',name:'Laos'},{code:'LV',name:'Latvia'},{code:'LB',name:'Lebanon'},{code:'LS',name:'Lesotho'},
  {code:'LR',name:'Liberia'},{code:'LY',name:'Libya'},{code:'LI',name:'Liechtenstein'},{code:'LT',name:'Lithuania'},{code:'LU',name:'Luxembourg'},
  {code:'MO',name:'Macao'},{code:'MG',name:'Madagascar'},{code:'MW',name:'Malawi'},{code:'MY',name:'Malaysia'},{code:'MV',name:'Maldives'},
  {code:'ML',name:'Mali'},{code:'MT',name:'Malta'},{code:'MH',name:'Marshall Islands'},{code:'MR',name:'Mauritania'},{code:'MU',name:'Mauritius'},
  {code:'MX',name:'Mexico'},{code:'FM',name:'Micronesia'},{code:'MD',name:'Moldova'},{code:'MC',name:'Monaco'},{code:'MN',name:'Mongolia'},
  {code:'ME',name:'Montenegro'},{code:'MA',name:'Morocco'},{code:'MZ',name:'Mozambique'},{code:'MM',name:'Myanmar'},{code:'NA',name:'Namibia'},
  {code:'NR',name:'Nauru'},{code:'NP',name:'Nepal'},{code:'NL',name:'Netherlands'},{code:'NZ',name:'New Zealand'},{code:'NI',name:'Nicaragua'},
  {code:'NE',name:'Niger'},{code:'NG',name:'Nigeria'},{code:'KP',name:'North Korea'},{code:'MK',name:'North Macedonia'},{code:'NO',name:'Norway'},
  {code:'OM',name:'Oman'},{code:'PK',name:'Pakistan'},{code:'PW',name:'Palau'},{code:'PS',name:'Palestine'},{code:'PA',name:'Panama'},
  {code:'PG',name:'Papua New Guinea'},{code:'PY',name:'Paraguay'},{code:'PE',name:'Peru'},{code:'PH',name:'Philippines'},{code:'PL',name:'Poland'},
  {code:'PT',name:'Portugal'},{code:'PR',name:'Puerto Rico'},{code:'QA',name:'Qatar'},{code:'RO',name:'Romania'},{code:'RU',name:'Russia'},
  {code:'RW',name:'Rwanda'},{code:'KN',name:'Saint Kitts and Nevis'},{code:'LC',name:'Saint Lucia'},{code:'VC',name:'Saint Vincent and the Grenadines'},
  {code:'WS',name:'Samoa'},{code:'SM',name:'San Marino'},{code:'ST',name:'Sao Tome and Principe'},{code:'SA',name:'Saudi Arabia'},{code:'SN',name:'Senegal'},
  {code:'RS',name:'Serbia'},{code:'SC',name:'Seychelles'},{code:'SL',name:'Sierra Leone'},{code:'SG',name:'Singapore'},{code:'SK',name:'Slovakia'},
  {code:'SI',name:'Slovenia'},{code:'SB',name:'Solomon Islands'},{code:'SO',name:'Somalia'},{code:'ZA',name:'South Africa'},{code:'KR',name:'South Korea'},
  {code:'SS',name:'South Sudan'},{code:'ES',name:'Spain'},{code:'LK',name:'Sri Lanka'},{code:'SD',name:'Sudan'},{code:'SR',name:'Suriname'},
  {code:'SE',name:'Sweden'},{code:'CH',name:'Switzerland'},{code:'SY',name:'Syria'},{code:'TW',name:'Taiwan'},{code:'TJ',name:'Tajikistan'},
  {code:'TZ',name:'Tanzania'},{code:'TH',name:'Thailand'},{code:'TL',name:'Timor-Leste'},{code:'TG',name:'Togo'},{code:'TO',name:'Tonga'},
  {code:'TT',name:'Trinidad and Tobago'},{code:'TN',name:'Tunisia'},{code:'TR',name:'Turkey'},{code:'TM',name:'Turkmenistan'},{code:'TV',name:'Tuvalu'},
  {code:'UG',name:'Uganda'},{code:'UA',name:'Ukraine'},{code:'AE',name:'United Arab Emirates'},{code:'GB',name:'United Kingdom'},{code:'US',name:'United States'},
  {code:'UY',name:'Uruguay'},{code:'UZ',name:'Uzbekistan'},{code:'VU',name:'Vanuatu'},{code:'VA',name:'Vatican City'},{code:'VE',name:'Venezuela'},
  {code:'VN',name:'Vietnam'},{code:'YE',name:'Yemen'},{code:'ZM',name:'Zambia'},{code:'ZW',name:'Zimbabwe'}
];

export const CITY_TO_COUNTRY: Record<string, string> = {
  'bruges':'Belgium','brugge':'Belgium','brussels':'Belgium','ghent':'Belgium','antwerp':'Belgium',
  'paris':'France','nice':'France','lyon':'France','marseille':'France','bordeaux':'France','provence':'France','normandy':'France','strasbourg':'France','cannes':'France','avignon':'France','chamonix':'France',
  'london':'United Kingdom','liverpool':'United Kingdom','manchester':'United Kingdom','edinburgh':'United Kingdom','glasgow':'United Kingdom','bristol':'United Kingdom','york':'United Kingdom','bath':'United Kingdom','oxford':'United Kingdom','cambridge':'United Kingdom','cornwall':'United Kingdom','brighton':'United Kingdom','belfast':'United Kingdom','cardiff':'United Kingdom','lake district':'United Kingdom',
  'rome':'Italy','venice':'Italy','florence':'Italy','milan':'Italy','naples':'Italy','sicily':'Italy','tuscany':'Italy','amalfi':'Italy','verona':'Italy','turin':'Italy','pisa':'Italy','bologna':'Italy','sardinia':'Italy','lake como':'Italy','cinque terre':'Italy',
  'santorini':'Greece','athens':'Greece','mykonos':'Greece','crete':'Greece','rhodes':'Greece','corfu':'Greece','zakynthos':'Greece','thessaloniki':'Greece','naxos':'Greece',
  'madrid':'Spain','barcelona':'Spain','seville':'Spain','valencia':'Spain','granada':'Spain','ibiza':'Spain','mallorca':'Spain','majorca':'Spain','malaga':'Spain','bilbao':'Spain','tenerife':'Spain','canary islands':'Spain','san sebastian':'Spain',
  'lisbon':'Portugal','porto':'Portugal','algarve':'Portugal','madeira':'Portugal','sintra':'Portugal',
  'amsterdam':'Netherlands','rotterdam':'Netherlands','the hague':'Netherlands','utrecht':'Netherlands',
  'berlin':'Germany','munich':'Germany','hamburg':'Germany','cologne':'Germany','frankfurt':'Germany','bavaria':'Germany','black forest':'Germany','dresden':'Germany',
  'vienna':'Austria','salzburg':'Austria','innsbruck':'Austria','tyrol':'Austria',
  'zurich':'Switzerland','geneva':'Switzerland','interlaken':'Switzerland','zermatt':'Switzerland','lucerne':'Switzerland','bern':'Switzerland',
  'dublin':'Ireland','galway':'Ireland','cork':'Ireland',
  'reykjavik':'Iceland',
  'copenhagen':'Denmark','stockholm':'Sweden','gothenburg':'Sweden','oslo':'Norway','bergen':'Norway','lofoten':'Norway','helsinki':'Finland','lapland':'Finland',
  'prague':'Czechia','budapest':'Hungary','warsaw':'Poland','krakow':'Poland','zagreb':'Croatia','dubrovnik':'Croatia','split':'Croatia','hvar':'Croatia','ljubljana':'Slovenia','bled':'Slovenia',
  'istanbul':'Turkey','cappadocia':'Turkey','antalya':'Turkey','bodrum':'Turkey',
  'moscow':'Russia','st petersburg':'Russia',
  'malta':'Malta','valletta':'Malta','cyprus':'Cyprus','monaco':'Monaco',
  'new york':'United States','los angeles':'United States','san francisco':'United States','las vegas':'United States','chicago':'United States','miami':'United States','orlando':'United States','boston':'United States','seattle':'United States','hawaii':'United States','washington dc':'United States','new orleans':'United States','austin':'United States','denver':'United States','nashville':'United States','yellowstone':'United States',
  'toronto':'Canada','vancouver':'Canada','montreal':'Canada','banff':'Canada','quebec city':'Canada','niagara falls':'Canada',
  'cancun':'Mexico','mexico city':'Mexico','tulum':'Mexico','playa del carmen':'Mexico',
  'havana':'Cuba','kingston':'Jamaica','nassau':'Bahamas','punta cana':'Dominican Republic',
  'rio de janeiro':'Brazil','sao paulo':'Brazil','buenos aires':'Argentina','santiago':'Chile','lima':'Peru','machu picchu':'Peru','cusco':'Peru','bogota':'Colombia','cartagena':'Colombia','quito':'Ecuador','galapagos':'Ecuador',
  'cairo':'Egypt','marrakech':'Morocco','casablanca':'Morocco','fes':'Morocco','cape town':'South Africa','johannesburg':'South Africa','nairobi':'Kenya','zanzibar':'Tanzania','serengeti':'Tanzania',
  'dubai':'United Arab Emirates','abu dhabi':'United Arab Emirates','doha':'Qatar','tel aviv':'Israel','jerusalem':'Israel','amman':'Jordan','petra':'Jordan',
  'tokyo':'Japan','kyoto':'Japan','osaka':'Japan','okinawa':'Japan','hokkaido':'Japan',
  'beijing':'China','shanghai':'China','hong kong':'Hong Kong','shenzhen':'China',
  'seoul':'South Korea','busan':'South Korea','taipei':'Taiwan',
  'bangkok':'Thailand','phuket':'Thailand','chiang mai':'Thailand','koh samui':'Thailand',
  'singapore':'Singapore','kuala lumpur':'Malaysia','bali':'Indonesia','jakarta':'Indonesia','ubud':'Indonesia',
  'hanoi':'Vietnam','ho chi minh city':'Vietnam','siem reap':'Cambodia','luang prabang':'Laos',
  'manila':'Philippines','boracay':'Philippines',
  'mumbai':'India','delhi':'India','goa':'India','jaipur':'India','kerala':'India','agra':'India',
  'kathmandu':'Nepal','male':'Maldives','maldives':'Maldives',
  'sydney':'Australia','melbourne':'Australia','brisbane':'Australia','perth':'Australia','gold coast':'Australia','auckland':'New Zealand','queenstown':'New Zealand','wellington':'New Zealand',
  'fiji':'Fiji'
};
