import type {
  BackupDeloadRecordV3,
  BackupSetDetailV3,
  ExerciseV2,
  TrainingProgramPlan,
} from '../shared/training';

export type LifeDomain =
  | 'system'
  | 'spirit'
  | 'shield'
  | 'finance'
  | 'body'
  | 'health'
  | 'focus'
  | 'wardrobe'
  | 'garage';

export interface LifeEvent {
  id: string;
  domain: LifeDomain;
  eventType: string;
  clarityDelta: number;
  pointsDelta: number;
  causalTag: string;
  createdAt: string;
}

export type UserMode = 'silentRebuild' | 'balanced' | 'deepBuild';

export type PrimaryDrive =
  | 'body_fitness'
  | 'finance_goals'
  | 'study_focus'
  | 'spirit_calm'
  | 'habit_freedom';

export type PrayerBaseline = 0 | 1 | 2 | 3 | 4;
export type StruggleIntensity = 0 | 1 | 2 | 3;
export type SleepQuality = 0 | 1 | 2 | 3;
export type EnergyPeakWindow = 'fajr_morning' | 'midday' | 'evening' | 'night';
export type DailyMinutesBudget = 15 | 30 | 45 | 60;

export interface OnboardingInput {
  name: string;
  primaryDrives: PrimaryDrive[];
  prayerBaseline: PrayerBaseline;
  struggleIntensity: StruggleIntensity;
  sleepQuality: SleepQuality;
  cityLocation?: PrayerLocation;
  seasonId?: SeasonId;
  energyPeak?: EnergyPeakWindow;
  dailyMinutesBudget?: DailyMinutesBudget;
  preferredCurrency?: string;
  quranTrackMode?: QuranTrackMode;
  dailyRole?: string;
  weeklyFocusGoal?: string;
  quranDailyPages?: number;
  typicalSleepHours?: number;
  fitnessLevel?: 'beginner' | 'intermediate' | 'active';
  bodyGoalFocus?: 'strength_gain' | 'lean_cut' | 'mobility_recovery' | 'general_fitness';
  mainDistraction?: string;
  preferredFocusMinutes?: number;
  spendingStyle?: 'saver' | 'balanced' | 'impulsive';
  startingSavings?: number;
  starterHabits?: string[];
  enableWardrobe?: boolean;
  enableGarage?: boolean;
  firstWishlistItem: {
    name: string;
    price: number;
    currency?: string;
  };
}

export interface StarterAnchor {
  id: string;
  title: string;
  subtitle: string;
  domain: LifeDomain;
  estimatedMinutes: number;
  completed: boolean;
  completedAt: string | null;
  clarityReward: number;
  pointsReward: number;
  causalTag: string;
}

// ==========================================
// V1 MODULE 1: Prayer & Silent Escalation
// ==========================================
export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export type TimeBlockKey =
  | 'fajr_sunrise'
  | 'sunrise_dhuhr'
  | 'dhuhr_asr'
  | 'asr_maghrib'
  | 'maghrib_isha'
  | 'isha_fajr';

export type PrayerCheckInQuality = 'congregation' | 'on_time' | 'late' | 'missed';

export type CityId =
  | 'annaba'
  | 'algiers'
  | 'makkah'
  | 'cairo'
  | 'riyadh'
  | 'casablanca'
  | 'gps';

export type CalculationMethodId = 'algeria' | 'makkah' | 'egypt' | 'mwl';

export interface PrayerLocation {
  cityId: CityId;
  label: string;
  latitude: number;
  longitude: number;
  method: CalculationMethodId;
  asrMadhhab?: 'standard' | 'hanafi';
}

export interface PrayerRecordEntry {
  quality: PrayerCheckInQuality;
  loggedAt: string;
  pointsDelta: number;
  clarityDelta: number;
}

export interface DailyPrayerLog {
  dateKey: string;
  records: Partial<Record<PrayerKey, PrayerRecordEntry>>;
}

export interface SpiritState {
  location: PrayerLocation;
  activePrayerCount: number; // 1..5 for silentRebuild escalation ladder
  anchorPrayer: PrayerKey; // default 'maghrib'
  consecutiveAnchorDays: number;
  lastAnchorCompletedDate: string | null;
  escalationPromptDismissedAtStreak: number;
  dailyLogs: Record<string, DailyPrayerLog>;
  qadaCount?: number;
}

// ==========================================
// V1 MODULE 2: Shield, Swap & Stealth Vault
// ==========================================
export type CausalTrigger =
  | 'loneliness'
  | 'boredom'
  | 'late_night'
  | 'stress'
  | 'bed_scrolling';

export type CounterActionId =
  | 'wudu_rakat'
  | 'istighfar_50'
  | 'pushups_exit'
  | 'charity_small';

export interface CovenantState {
  active: boolean;
  startedAt: string | null;
  endsAt: string | null;
  completedCount: number;
}

export interface InstantSwapSession {
  active: boolean;
  triggers: CausalTrigger[];
  selectedCounterAction: CounterActionId | null;
  startedAt: string | null;
}

export interface StealthHabit {
  id: string;
  alias: string;
  realTitle: string;
  cleanSince: string;
  resetCount: number;
}

export interface StealthVaultState {
  pin: string | null; // 4-digit local PIN
  isLocked: boolean;
  personalMessage: string;
  habits: StealthHabit[];
}

export interface ShieldState {
  covenant: CovenantState;
  swapSession: InstantSwapSession;
  vault: StealthVaultState;
}

// ==========================================
// V1 MODULE 3: Smart Finance & 3-Tier Wishlist
// ==========================================
export type WishlistTier = 1 | 2 | 3;

export interface WishlistItem {
  id: string;
  name: string;
  price: number;
  currency: string;
  targetPoints: number;
  tier: WishlistTier;
  unlockedAt: string | null;
  createdAt: string;
}

export interface AcquiredWishlistItem {
  id: string;
  name: string;
  price: number;
  currency: string;
  tier: WishlistTier;
  acquiredAt: string;
}

export interface FinanceTransaction {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  createdAt: string;
}

export interface CoolingVaultItem {
  id: string;
  name: string;
  price: number;
  createdAt: string;
  expiresAt: string;
  status: 'cooling' | 'kept_blessing' | 'bought';
}

export interface FinanceState {
  availableBalance: number;
  emergencyReserve: number;
  hourlyEffortValue: number;
  transactions: FinanceTransaction[];
  coolingVault: CoolingVaultItem[];
  acquiredItems: AcquiredWishlistItem[];
}

// ==========================================
// V2 MODULE 1: Body Lab & Muscle Recovery
// ==========================================
export type MuscleGroupId =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'arms'
  | 'legs'
  | 'core';

export type WorkoutSplitId =
  | 'push'
  | 'pull'
  | 'legs'
  | 'full_body'
  | 'home_cardio'
  | 'custom';

export type WorkoutRating = 'full' | 'light' | 'active_rest';

export interface ExerciseSetEntry {
  exerciseId?: string;
  name: string;
  sets: number;
  reps: number;
  weightKg: number;
  setDetails?: BackupSetDetailV3[];
}

export interface WorkoutLog {
  id: string;
  split: WorkoutSplitId;
  muscles: MuscleGroupId[];
  rating: WorkoutRating;
  steps?: number;
  cardioMinutes?: number;
  exercises?: ExerciseSetEntry[];
  durationSec?: number;
  rpeAvg?: number;
  source: 'manual' | 'csv';
  pointsAwarded: number;
  createdAt: string;
}

export interface DailySleepLog {
  dateKey: string;
  hours: number;
  loggedAt: string;
}

export interface DailyHydrationLog {
  dateKey: string;
  completed: boolean;
  loggedAt: string;
}

export interface DailyNutritionEntry {
  dateKey: string;
  proteinGrams: number;
  waterLiters: number;
  calories?: number;
}

export interface BodyState {
  preferredSplit: WorkoutSplitId;
  workouts: WorkoutLog[];
  sleepLogs: DailySleepLog[];
  hydrationLogs: DailyHydrationLog[];
  nutritionLogs?: DailyNutritionEntry[];
  unlockedGearIds: string[];
  lastGearCelebrateAt: string | null;
  deloadHistory?: BackupDeloadRecordV3[];
  deloadDismissedUntil?: string | null;
  customExercises?: ExerciseV2[];
  aiProgramConsent?: boolean;
  activeProgram?: TrainingProgramPlan | null;
  lastFullSyncMeta?: {
    at: string;
    summary: string;
  } | null;
}

// ==========================================
// V2 MODULE 2: Reverse Goal GPS & Focus
// ==========================================
export interface GoalPyramid {
  tenYear: string;
  oneYear: string;
  quarter: string;
  month: string;
  week: string;
}

export interface ActiveFocusSession {
  active: boolean;
  awaitingDeliverable: boolean;
  startedAt: string | null;
  endsAt: string | null;
  linkedWeeklyGoal: string;
  durationMinutes: number;
}

export interface CompletedFocusBlock {
  id: string;
  linkedWeeklyGoal: string;
  deliverable: string;
  pointsAwarded: number;
  completedAt: string;
}

export interface FocusState {
  pyramid: GoalPyramid;
  activeSession: ActiveFocusSession;
  completedBlocks: CompletedFocusBlock[];
}

// ==========================================
// V2 MODULE 3: Health, Ghost Camera & Triggers
// ==========================================
export type GhostPhotoCategory = 'skin' | 'hair' | 'physique';

export interface GhostCheckInPhoto {
  id: string;
  category: GhostPhotoCategory;
  dataUrl: string;
  isBaseline: boolean;
  note?: string;
  createdAt: string;
}

export type HealthSymptomId =
  | 'skin_fatigue'
  | 'hair_fall'
  | 'headache_lethargy'
  | 'digestion_upset';

export type HealthContextFlag = 'late_sugar' | 'low_sleep' | 'low_hydration' | 'late_night';

export interface HealthSymptomLog {
  id: string;
  symptom: HealthSymptomId;
  contextFlags: HealthContextFlag[];
  createdAt: string;
}

export interface RecoveryHabit {
  id: string;
  title: string;
  relatedSymptom: HealthSymptomId;
  tier: 'suggested' | 'essential';
  skipCount: number;
  completedCount: number;
  lastCompletedDate: string | null;
  careItemName: string;
  careItemPrice: number;
  injectedToWishlist: boolean;
}

export interface HealthState {
  photos: GhostCheckInPhoto[];
  hidePhotosByDefault: boolean;
  symptoms: HealthSymptomLog[];
  habits: RecoveryHabit[];
  dailyContextFlags: HealthContextFlag[];
}

// ==========================================
// V3 PLUG-INS: Wardrobe & Scent + Smart Garage
// ==========================================
export interface EnabledModules {
  wardrobe: boolean;
  garage: boolean;
}

export type ClothingCategory =
  | 'top'
  | 'outerwear'
  | 'bottom'
  | 'shoes'
  | 'accessory';

export type ClothingFormality =
  | 'casual'
  | 'formal_study'
  | 'sport'
  | 'mosque';

export type SeasonTag = 'summer' | 'winter' | 'all_season';

export type WardrobeOccasion =
  | 'study_work'
  | 'workout'
  | 'outing'
  | 'mosque_friday';

export type ScentVibe =
  | 'fresh_day'
  | 'warm_oud'
  | 'evening_occasion'
  | 'versatile';

export interface ClothingItem {
  id: string;
  name: string;
  category: ClothingCategory;
  color: string;
  formality: ClothingFormality;
  season: SeasonTag;
  price: number;
  wearCount: number;
  inLaundry: boolean;
  photoDataUrl?: string;
  createdAt: string;
}

export interface ScentItem {
  id: string;
  name: string;
  vibe: ScentVibe;
  wearCount: number;
  createdAt: string;
}

export interface WeatherSnapshot {
  tempC: number;
  conditionLabel: string;
  isDay: boolean;
  source: 'open_meteo' | 'offline_fallback';
  fetchedAt: string;
}

export interface WardrobeState {
  items: ClothingItem[];
  scents: ScentItem[];
  weather: WeatherSnapshot;
  selectedOccasion: WardrobeOccasion;
  lastOutfitAcceptedAt: string | null;
  lastHaircutAt?: string | null;
  lastBeardTrimAt?: string | null;
  jumuahPrepDateKey?: string | null;
  hairType?: string;
}

export type VehicleType = 'car' | 'motorcycle';

export type ServiceTaskKey = 'engine_oil' | 'filters' | 'tires' | 'brakes';

export interface ServiceIntervalItem {
  key: ServiceTaskKey;
  label: string;
  intervalKm: number;
  lastServiceKm: number;
  intervalMonths?: number;
  lastServiceDate?: string | null;
  estimatedCost: number;
}

export interface GarageLogEntry {
  id: string;
  kind: 'odometer' | 'fuel' | 'maintenance';
  amount?: number;
  odometerKm: number;
  note: string;
  createdAt: string;
}

export interface VehicleProfile {
  id: string;
  type: VehicleType;
  name: string;
  odometerKm: number;
  oilSpec?: string;
  tirePsi?: string;
  intervals: ServiceIntervalItem[];
}

export interface GarageState {
  vehicle: VehicleProfile;
  logs: GarageLogEntry[];
}

// ==========================================
// V4 MODULES: Quran & Hifz, Seasons, Diagnosis
// ==========================================
export type QuranTrackMode = 'reading' | 'hifz_review';

export type QuranEaseRating = 'easy' | 'medium' | 'needs_review';

export interface MemorizedUnit {
  id: string;
  surahId: number;
  surahName: string;
  ayahRange: string;
  ease: QuranEaseRating;
  intervalDays: number;
  repetitionCount: number;
  lastReviewedAt: string;
  nextReviewAt: string;
  createdAt: string;
}

export interface QuranRecitationClip {
  surahId: number;
  surahName: string;
  audioUrl: string | null;
  verseArabic: string;
  verseKey: string;
  source: 'quran_com' | 'offline_fallback';
  fetchedAt: string;
}

export interface QuranState {
  trackMode: QuranTrackMode;
  dailyPagesTarget: number;
  pagesReadToday: number;
  lastReadDateKey: string | null;
  memorizedUnits: MemorizedUnit[];
  cachedClip: QuranRecitationClip | null;
  completedReviewsCount: number;
}

export type SeasonId = 'default' | 'ramadan' | 'exams' | 'bulk_cut';

export type BodySeasonFocus = 'bulk' | 'cut';

export interface SeasonState {
  activeSeason: SeasonId;
  bodySeasonFocus: BodySeasonFocus;
  updatedAt: string;
}

export interface WeeklyDomainMetric {
  domain: LifeDomain;
  label: string;
  count: number;
  points: number;
  clarity: number;
}

export interface WeeklyDiagnosisReport {
  generatedAt: string;
  windowDays: number;
  totalEvents: number;
  totalPointsEarned: number;
  netClarityDelta: number;
  strongestDomain: WeeklyDomainMetric | null;
  domainBreakdown: WeeklyDomainMetric[];
  topFrictionTag: { tag: string; count: number } | null;
  keepAction: string;
  dropAction: string;
  changeAction: string;
  summaryNarrative: string;
  narrativeSource: 'local_deterministic' | 'gemini_enhanced';
}

// ==========================================
// Unified App State
// ==========================================
export interface UserProfile {
  name: string;
  mode: UserMode;
  primaryDrives: PrimaryDrive[];
  prayerBaseline: PrayerBaseline;
  struggleIntensity: StruggleIntensity;
  sleepQuality: SleepQuality;
  preferredCurrency?: string;
  energyPeak?: EnergyPeakWindow;
  dailyMinutesBudget?: DailyMinutesBudget;
  dailyRole?: string;
  mainDistraction?: string;
  spendingStyle?: 'saver' | 'balanced' | 'impulsive';
  createdAt: string;
}

export type WidgetId =
  | 'next_prayer'
  | 'focus_timer'
  | 'quran_wird'
  | 'clarity_pulse'
  | 'wardrobe_quick'
  | 'garage_health';

export interface WidgetsConfig {
  enabledIds: WidgetId[];
  pinnedIds: WidgetId[];
}

export interface MizanState {
  version: number;
  onboarded: boolean;
  profile: UserProfile | null;
  clarity: number;
  points: number;
  anchors: StarterAnchor[];
  wishlist: WishlistItem[];
  lifeEvents: LifeEvent[];
  spirit: SpiritState;
  shield: ShieldState;
  finance: FinanceState;
  body: BodyState;
  focus: FocusState;
  health: HealthState;
  enabledModules: EnabledModules;
  wardrobe: WardrobeState;
  garage: GarageState;
  quran: QuranState;
  season: SeasonState;
  weeklyDiagnosis: WeeklyDiagnosisReport | null;
  widgets: WidgetsConfig;
  radarDismissedIds?: string[];
  ingestedEventIds?: string[];
  updatedAt: string;
}

export type SyncStatusKind = 'synced' | 'syncing' | 'offline_saved' | 'error';

export interface SyncState {
  status: SyncStatusKind;
  lastSyncedAt: string | null;
  isOnline: boolean;
  errorMessage?: string | null;
}

export type DashboardTab = 'today' | 'performance' | 'shield' | 'wishlist' | 'more';
