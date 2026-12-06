import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  Shield,
  X,
} from 'lucide-react';
import type {
  BodySeasonFocus,
  CausalTrigger,
  ClothingCategory,
  ClothingFormality,
  CounterActionId,
  DashboardTab,
  EnabledModules,
  ExerciseSetEntry,
  GhostPhotoCategory,
  GoalPyramid,
  HealthContextFlag,
  HealthSymptomId,
  LifeDomain,
  MizanState,
  MuscleGroupId,
  PrayerCheckInQuality,
  PrayerKey,
  PrayerLocation,
  QuranEaseRating,
  QuranTrackMode,
  ScentVibe,
  SeasonId,
  SeasonTag,
  ServiceTaskKey,
  UserMode,
  VehicleType,
  WardrobeOccasion,
  WidgetId,
  WishlistTier,
  WorkoutLog,
  WorkoutRating,
  WorkoutSplitId,
} from '../../types/mizan';
import {
  ClarityPulseWidget,
  FocusTimerWidget,
  GarageHealthWidget,
  NextPrayerWidget,
  QuranWirdWidget,
  WardrobeQuickWidget,
  WidgetCustomizer,
} from '../../components/widgets';
import {
  type SoulPulseMoodId,
  computeDailyClarityBreakdown,
  computeWeeklyHealthHabitsTrend,
} from '../../engine/clarityEngine';
import {
  computeWeeklyFocusEfficiency,
  getActiveFocusRemaining,
} from '../../engine/focusEngine';
import {
  calculatePrayerSchedule,
  formatCountdownDuration,
  formatPrayerClock,
  getCurrentTimeBlockInfo,
} from '../../engine/prayerEngine';
import { applySeasonCalibration } from '../../engine/seasonEngine';
import {
  getAvailableWidgetDefinitions,
  resolveOrderedWidgetIds,
} from '../../engine/widgetRegistry';
import { ViewFallback } from '../../components/ViewFallback';
import { authFetch } from '../../services/apiClient';
import { hapticsService } from '../../services/hapticsService';
import { notificationService } from '../../services/notificationService';
import { localDateKey } from '../../utils/dateKey';
import type { MoreSegmentId } from '../more/MoreView';
import type { PerformanceSegmentId } from '../performance/PerformanceView';
import { WaveBreakerOverlay } from '../shield/WaveBreakerOverlay';
import type { MizanAiAction } from '../../services/aiCommandEngine';
import type { MizanAzmBackupV3, TrainingProgramPlan } from '../../shared/training';
import { BottomNav } from './BottomNav';
import { TodayView } from './TodayView';

const FinanceWishlistView = lazy(() =>
  import('../finance_wishlist/FinanceWishlistView').then((m) => ({
    default: m.FinanceWishlistView,
  }))
);
const MoreView = lazy(() =>
  import('../more/MoreView').then((m) => ({ default: m.MoreView }))
);
const PerformanceView = lazy(() =>
  import('../performance/PerformanceView').then((m) => ({
    default: m.PerformanceView,
  }))
);
const ShieldTabView = lazy(() =>
  import('../shield/ShieldTabView').then((m) => ({
    default: m.ShieldTabView,
  }))
);

interface DashboardShellProps {
  state: MizanState;
  lastRewardFeedback: { id: number; clarityDelta: number; pointsDelta: number } | null;
  onCompleteAnchor: (anchorId: string) => void;
  onDismissRadar: (radarId: string) => void;
  onUpdateClarity: (clarity: number) => void;
  onLogSoulPulse: (moodId: SoulPulseMoodId, note?: string) => void;
  onSwitchMode: (mode: UserMode) => void;
  onResetOnboarding: () => void;
  // Module 1 (V1): Spirit / Prayer
  onPrayerCheckIn: (prayer: PrayerKey, quality: PrayerCheckInQuality, dateKey: string) => void;
  onChangeAnchorPrayer: (prayer: PrayerKey) => void;
  onAcceptEscalation: () => void;
  onDismissEscalation: () => void;
  onSelectCity: (location: PrayerLocation) => void;
  // Module 2 (V1): Shield & Vault
  onStartCovenant: () => void;
  onCompleteCovenant: () => void;
  onStartSwap: (triggers: CausalTrigger[], action: CounterActionId) => void;
  onCompleteCounterAction: () => void;
  onCancelSwap: () => void;
  onSetVaultPin: (pin: string) => void;
  onToggleVaultLock: (locked: boolean) => void;
  onUpdatePersonalMessage: (message: string) => void;
  onAddStealthHabit: (alias: string, realTitle: string) => void;
  onResetHabitStreak: (habitId: string) => void;
  // Module 3 (V1): Finance & 3-Tier Wishlist
  onLogTransaction: (type: 'income' | 'expense', amount: number, category: string) => void;
  onUpdateFinanceSettings: (emergencyReserve: number, hourlyEffortValue: number) => void;
  onAddWishlistItem: (name: string, price: number, tier: WishlistTier) => void;
  onAcquireWishlistItem: (itemId: string) => void;
  onLockInCoolingVault: (name: string, price: number) => void;
  onResolveCoolingItem: (coolingId: string, decision: 'kept_blessing' | 'bought') => void;
  // V2 Module 1: Body Lab
  onLogWorkout: (params: {
    split: WorkoutSplitId;
    muscles: MuscleGroupId[];
    rating: WorkoutRating;
    steps?: number;
    cardioMinutes?: number;
    exercises?: ExerciseSetEntry[];
  }) => void;
  onImportWorkouts: (workouts: WorkoutLog[]) => void;
  onRequestHandoffToken?: (rawToken: string) => { ok: boolean; message: string };
  onMergeBackupV3?: (
    backup: MizanAzmBackupV3
  ) => { workoutsAdded: number; setsAdded: number; customAdded: number };
  onAcceptDeload?: (reasons: string[]) => void;
  onDismissDeload?: () => void;
  onToggleAiProgramConsent?: (consent: boolean) => void;
  onSaveActiveProgram?: (plan: TrainingProgramPlan | null) => void;
  onLogSleepHours: (hours: number) => void;
  onToggleHydration: () => void;
  // V2 Module 2: Focus GPS
  onUpdatePyramid: (pyramid: GoalPyramid) => void;
  onStartFocusBlock: () => void;
  onCancelFocusBlock: () => void;
  onSubmitDeliverable: (deliverable: string) => void;
  // V2 Module 3: Health & Ghost Camera
  onToggleHidePhotos: () => void;
  onSaveGhostPhoto: (category: GhostPhotoCategory, dataUrl: string) => void;
  onDeleteGhostPhoto: (photoId: string) => void;
  onToggleContextFlag: (flag: HealthContextFlag) => void;
  onLogSymptom: (symptom: HealthSymptomId) => void;
  onCompleteHabit: (habitId: string) => void;
  onSkipHabit: (habitId: string) => void;
  // V3 Plug-ins: Wardrobe & Smart Garage
  onToggleModule: (moduleKey: keyof EnabledModules) => void;
  onRefreshWeather: () => Promise<void> | void;
  onSelectOccasion: (occasion: WardrobeOccasion) => void;
  onAcceptOutfit: (clothingIds: string[], scentId: string | null) => void;
  onToggleItemLaundry: (itemId: string) => void;
  onWashAllLaundry: () => void;
  onAddClothingItem: (item: {
    name: string;
    category: ClothingCategory;
    color: string;
    formality: ClothingFormality;
    season: SeasonTag;
    price: number;
    photoDataUrl?: string;
  }) => void;
  onAddScentItem: (name: string, vibe: ScentVibe) => void;
  onUpdateVehicleProfile: (type: VehicleType, name: string) => void;
  onUpdateOdometer: (odometerKm: number) => void;
  onLogGarageExpense: (kind: 'fuel' | 'maintenance', amount: number, note: string) => void;
  onCompleteVehicleService: (taskKey: ServiceTaskKey) => void;
  onAddMaintenanceToTier1: (label: string, estimatedCost: number) => void;
  // V4 Modules: Quran & Hifz, Dynamic Seasons, Weekly Diagnosis
  onChangeTrackMode: (track: QuranTrackMode) => void;
  onChangeDailyTarget: (pages: number) => void;
  onLogQuranPages: (pagesDelta: number) => void;
  onAddMemorizedUnit: (surahId: number, surahName: string, ayahRange: string) => void;
  onReviewMemorizedUnit: (unitId: string, ease: QuranEaseRating) => void;
  onFetchQuranClip: (surahId: number) => Promise<void> | void;
  onCompleteRecitationListening: (surahName: string) => void;
  onSelectSeason: (season: SeasonId) => void;
  onSelectBodySeasonFocus: (focus: BodySeasonFocus) => void;
  onRefreshWeeklyDiagnosis: () => Promise<void> | void;
  onToggleWidgetEnabled: (widgetId: WidgetId) => void;
  onToggleWidgetPin: (widgetId: WidgetId) => void;
  // V1 + V2 + V3 + V4 Test Lab
  onSimulateSevenDayStreak: () => void;
  onAccelerateTimers: () => void;
  onResetVaultPin: () => void;
  onSimulateThreeWeekFitness: () => void;
  onSimulateLateNightRisk: () => void;
  onSeedFourteenDayData: () => void;
  onSeedDemoWardrobe: () => void;
  onSeedDemoGarage: () => void;
  onSeedSevenDayMixedEvents: () => void;
  onCyclePreviewSeason: () => void;
  // Firebase Auth & Cloud Sync
  authUid: string | null;
  authUserEmail: string | null;
  authUserName: string | null;
  authLoading: boolean;
  cloudSyncBusy: boolean;
  cloudSyncFeedback: string | null;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onCloudPush: () => void;
  onCloudPull: () => void;
  // 20-Feature Tools Suite & Backup
  onLogToolEvent: (params: {
    domain: LifeDomain;
    eventType: string;
    pointsDelta: number;
    clarityDelta: number;
    causalTag: string;
  }) => void;
  onImportBackupState: (rawJson: string) => boolean;
  onExecuteAiActions?: (actions: MizanAiAction[]) => void;
  onAddCustomAnchor?: (title: string, cueLabel: string) => void;
}

const TAB_ORDER: DashboardTab[] = ['today', 'performance', 'shield', 'wishlist', 'more'];

export const DashboardShell: React.FC<DashboardShellProps> = (props) => {
  const { state, lastRewardFeedback } = props;
  const [activeTab, setActiveTabState] = useState<DashboardTab>('today');
  const [tabDirection, setTabDirection] = useState<1 | -1>(1);
  const setActiveTab = (next: DashboardTab) => {
    setActiveTabState((prev) => {
      if (prev !== next) {
        const prevIdx = TAB_ORDER.indexOf(prev);
        const nextIdx = TAB_ORDER.indexOf(next);
        setTabDirection(nextIdx >= prevIdx ? 1 : -1);
      }
      return next;
    });
  };
  const [performanceSegment, setPerformanceSegment] = useState<PerformanceSegmentId>('body');
  const [moreSegment, setMoreSegment] = useState<MoreSegmentId>('hub');
  const [widgetsDrawerOpen, setWidgetsDrawerOpen] = useState(false);
  const [waveBreakerOpen, setWaveBreakerOpen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [customizingWidgets, setCustomizingWidgets] = useState(false);
  const [weeklyReflection, setWeeklyReflection] = useState<{
    text: string;
    eventsAnalyzed: number;
    generatedAt: string;
  } | null>(() => {
    try {
      const raw = localStorage.getItem('mizan:v1:weekly_reflection');
      return raw ? (JSON.parse(raw) as { text: string; eventsAnalyzed: number; generatedAt: string }) : null;
    } catch {
      return null;
    }
  });
  const [reflectionLoading, setReflectionLoading] = useState(false);
  const [reflectionError, setReflectionError] = useState<string | null>(null);
  const [focusSuggestions, setFocusSuggestions] = useState<{
    patternSummary: string;
    recommendedWindows: Array<{
      timeWindow: string;
      periodLabel: string;
      reason: string;
      confidence: string;
    }>;
    idealBlockNote: string;
    blocksAnalyzed: number;
    generatedAt: string;
  } | null>(() => {
    try {
      const raw = localStorage.getItem('mizan:v1:focus_time_suggestions');
      return raw
        ? (JSON.parse(raw) as {
            patternSummary: string;
            recommendedWindows: Array<{
              timeWindow: string;
              periodLabel: string;
              reason: string;
              confidence: string;
            }>;
            idealBlockNote: string;
            blocksAnalyzed: number;
            generatedAt: string;
          })
        : null;
    } catch {
      return null;
    }
  });
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [focusToastDismissed, setFocusToastDismissed] = useState(false);
  const [focusToastDeliverable, setFocusToastDeliverable] = useState('');
  const notifiedFocusSessionRef = useRef<string | null>(null);

  // Minute-level clock tick (60s) + exact focus-end timer; high-frequency seconds live in leaf countdown components
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNow(new Date());
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    const sess = state.focus.activeSession;
    if (!sess.active || !sess.endsAt || sess.awaitingDeliverable) return;
    const msUntilEnd = new Date(sess.endsAt).getTime() - Date.now();
    if (msUntilEnd <= 0) {
      setNow(new Date());
      return;
    }
    const endTimer = setTimeout(() => {
      setNow(new Date());
    }, Math.min(msUntilEnd + 50, 2_147_483_647));
    return () => clearTimeout(endTimer);
  }, [
    state.focus.activeSession.active,
    state.focus.activeSession.endsAt,
    state.focus.activeSession.awaitingDeliverable,
  ]);

  // Keyboard shortcuts Alt+1..5 for rapid tab navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const keyMap: Record<string, DashboardTab> = {
        '1': 'today',
        '2': 'performance',
        '3': 'shield',
        '4': 'wishlist',
        '5': 'more',
      };
      const nextTab = keyMap[e.key];
      if (nextTab) {
        e.preventDefault();
        hapticsService.selection();
        setActiveTab(nextTab);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const openMoreSegment = (seg: MoreSegmentId) => {
    setMoreSegment(seg);
    setActiveTab('more');
  };

  const openFocusSegment = () => {
    setPerformanceSegment('focus');
    setActiveTab('performance');
  };

  const openInsightsSegment = () => {
    setPerformanceSegment('insights');
    setActiveTab('performance');
  };

  const handleSelectBottomTab = (tab: DashboardTab) => {
    if (tab === 'more' && activeTab === 'more' && moreSegment !== 'hub') {
      setMoreSegment('hub');
      return;
    }
    setActiveTab(tab);
  };

  const scrollToPrayerBlock = () => {
    if (typeof document !== 'undefined') {
      document.getElementById('prayer-block-anchor')?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  };

  const seasonCalibration = useMemo(() => applySeasonCalibration(state), [state]);
  const liveTimeBlock = useMemo(
    () => getCurrentTimeBlockInfo(state.spirit.location, now),
    [state.spirit.location, now]
  );
  const dailyClarity = useMemo(
    () => computeDailyClarityBreakdown(state, now),
    [state, now]
  );
  const weeklyHealthHabits = useMemo(
    () => computeWeeklyHealthHabitsTrend(state, now),
    [state, now]
  );
  const weeklyFocusEfficiency = useMemo(
    () => computeWeeklyFocusEfficiency(state, now),
    [state, now]
  );
  const focusRemaining = useMemo(
    () => getActiveFocusRemaining(state.focus.activeSession, now),
    [state.focus.activeSession, now]
  );
  const isFocusSessionEnded =
    focusRemaining.isActive &&
    (focusRemaining.isEnded || focusRemaining.awaitingDeliverable);
  const activeFocusSessionKey =
    state.focus.activeSession.startedAt ||
    state.focus.activeSession.endsAt ||
    'active-focus';

  useEffect(() => {
    if (!state.focus.activeSession.active) {
      notifiedFocusSessionRef.current = null;
      setFocusToastDismissed(false);
      setFocusToastDeliverable('');
      return;
    }

    if (
      isFocusSessionEnded &&
      notifiedFocusSessionRef.current !== activeFocusSessionKey
    ) {
      notifiedFocusSessionRef.current = activeFocusSessionKey;
      setFocusToastDismissed(false);
      hapticsService.success();
      notificationService.showFocusCompleteNotification({
        goalTitle:
          state.focus.activeSession.linkedWeeklyGoal || state.focus.pyramid.week,
        durationMinutes: focusRemaining.durationMinutes,
        onClick: () => {
          setFocusToastDismissed(false);
        },
      });
    }
  }, [
    state.focus.activeSession.active,
    state.focus.activeSession.linkedWeeklyGoal,
    state.focus.pyramid.week,
    focusRemaining.durationMinutes,
    isFocusSessionEnded,
    activeFocusSessionKey,
  ]);

  const prevClarityScoreRef = useRef<number>(dailyClarity.score);

  const launchClarityConfetti = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const colors = ['#E5B869', '#2DD4BF', '#F8FAFC', '#FDE68A', '#0F766E'];
    try {
      void confetti({
        particleCount: 70,
        spread: 75,
        origin: { y: 0.35 },
        colors,
        disableForReducedMotion: true,
      });
      setTimeout(() => {
        void confetti({
          particleCount: 45,
          angle: 60,
          spread: 55,
          origin: { x: 0.15, y: 0.45 },
          colors,
          disableForReducedMotion: true,
        });
        void confetti({
          particleCount: 45,
          angle: 120,
          spread: 55,
          origin: { x: 0.85, y: 0.45 },
          colors,
          disableForReducedMotion: true,
        });
      }, 220);
    } catch {
      // gracefully ignore canvas-confetti failures in restricted WebViews
    }
  }, []);

  useEffect(() => {
    const todayKey = localDateKey(now);
    const prevScore = prevClarityScoreRef.current;
    prevClarityScoreRef.current = dailyClarity.score;

    if (dailyClarity.score === 100) {
      let alreadyCelebratedToday = false;
      try {
        alreadyCelebratedToday =
          localStorage.getItem('mizan:v1:clarity_100_celebrated_date') === todayKey;
      } catch {
        alreadyCelebratedToday = false;
      }
      if (prevScore < 100 || !alreadyCelebratedToday) {
        launchClarityConfetti();
        hapticsService.success();
        try {
          localStorage.setItem('mizan:v1:clarity_100_celebrated_date', todayKey);
        } catch {
          // ignore storage quota errors
        }
      }
    }
  }, [dailyClarity.score, now, launchClarityConfetti]);

  const weeklyLifeEvents = useMemo(() => {
    const cutoffMs = now.getTime() - 7 * 24 * 3600_000;
    return (state.lifeEvents ?? []).filter(
      (ev) => new Date(ev.createdAt).getTime() >= cutoffMs
    );
  }, [state.lifeEvents, now]);

  const handleGenerateWeeklyReflection = async () => {
    if (reflectionLoading) return;
    hapticsService.selection();
    setReflectionLoading(true);
    setReflectionError(null);
    try {
      const focusEfficiencySummary = [
        `الجلسات المنجزة هذا الأسبوع: ${weeklyFocusEfficiency.completedSessions} من أصل ${weeklyFocusEfficiency.plannedSessions} جلسة مخططة (${weeklyFocusEfficiency.totalMinutes} دقيقة).`,
        `التوافق مع هدف الأسبوع بالهرم (${weeklyFocusEfficiency.weeklyGoalTitle}): ${weeklyFocusEfficiency.alignedWithWeeklyGoal}/${weeklyFocusEfficiency.completedSessions} (${weeklyFocusEfficiency.pyramidAlignmentPercent}%).`,
        `نسبة كفاءة كتل التركيز: ${weeklyFocusEfficiency.efficiencyPercent}%.`,
      ].join('\n');

      const res = await authFetch('/api/ai/weekly-reflection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: state.profile?.name || 'صديقي',
          activeSeasonTitle: seasonCalibration.title,
          clarityScore: dailyClarity.score,
          focusEfficiencySummary,
          events: weeklyLifeEvents.map((e) => ({
            domain: e.domain,
            eventType: e.eventType,
            clarityDelta: e.clarityDelta,
            pointsDelta: e.pointsDelta,
            causalTag: e.causalTag,
            createdAt: e.createdAt,
          })),
        }),
      });
      const data = (await res.json()) as {
        reflection?: string;
        eventsAnalyzed?: number;
        generatedAt?: string;
        error?: string;
      };
      if (!res.ok || !data.reflection) {
        throw new Error(data.error || 'تعذر توليد تأمل الأسبوع الآن.');
      }
      const nextVal = {
        text: data.reflection,
        eventsAnalyzed: data.eventsAnalyzed ?? weeklyLifeEvents.length,
        generatedAt: data.generatedAt ?? new Date().toISOString(),
      };
      setWeeklyReflection(nextVal);
      try {
        localStorage.setItem('mizan:v1:weekly_reflection', JSON.stringify(nextVal));
      } catch {
        // ignore storage quota errors
      }
      hapticsService.success();
    } catch (err) {
      setReflectionError(
        err instanceof Error ? err.message : 'تعذر الاتصال بمحرك التأمل الأسبوعي.'
      );
    } finally {
      setReflectionLoading(false);
    }
  };

  const handleSuggestFocusTimes = async () => {
    if (suggestionsLoading) return;
    hapticsService.selection();
    setSuggestionsLoading(true);
    setSuggestionsError(null);
    try {
      const sched = calculatePrayerSchedule(state.spirit.location, now);
      const prayerTimesSummary = [
        `الفجر ${formatPrayerClock(sched.fajr, state.spirit.location)}`,
        `الظهر ${formatPrayerClock(sched.dhuhr, state.spirit.location)}`,
        `العصر ${formatPrayerClock(sched.asr, state.spirit.location)}`,
        `المغرب ${formatPrayerClock(sched.maghrib, state.spirit.location)}`,
        `العشاء ${formatPrayerClock(sched.isha, state.spirit.location)}`,
      ].join(' · ');

      const avgSleep =
        state.body.sleepLogs.length > 0
          ? Math.round(
              (state.body.sleepLogs
                .slice(0, 7)
                .reduce((acc, s) => acc + s.hours, 0) /
                Math.min(7, state.body.sleepLogs.length)) *
                10
            ) / 10
          : 7;

      const completedBlocksPayload = (state.focus.completedBlocks ?? [])
        .slice(0, 60)
        .map((blk) => {
          const d = new Date(blk.completedAt);
          const hh = String(d.getHours()).padStart(2, '0');
          const mm = String(d.getMinutes()).padStart(2, '0');
          return {
            completedAt: blk.completedAt,
            localHour: d.getHours(),
            localClock: `${hh}:${mm}`,
            deliverable: blk.deliverable,
            linkedWeeklyGoal: blk.linkedWeeklyGoal,
            pointsAwarded: blk.pointsAwarded,
          };
        });

      const res = await authFetch('/api/ai/focus-time-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: state.profile?.name || 'صديقي',
          activeSeasonTitle: seasonCalibration.title,
          weeklyGoal: state.focus.pyramid.week,
          prayerTimesSummary,
          averageSleepHours: avgSleep,
          completedBlocks: completedBlocksPayload,
        }),
      });
      const data = (await res.json()) as {
        patternSummary?: string;
        recommendedWindows?: Array<{
          timeWindow: string;
          periodLabel: string;
          reason: string;
          confidence: string;
        }>;
        idealBlockNote?: string;
        blocksAnalyzed?: number;
        generatedAt?: string;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.recommendedWindows)) {
        throw new Error(data.error || 'تعذر استخراج توصيات أوقات العمل العميق.');
      }

      const nextSuggestions = {
        patternSummary: data.patternSummary || '',
        recommendedWindows: data.recommendedWindows,
        idealBlockNote: data.idealBlockNote || '',
        blocksAnalyzed: data.blocksAnalyzed ?? completedBlocksPayload.length,
        generatedAt: data.generatedAt ?? new Date().toISOString(),
      };
      setFocusSuggestions(nextSuggestions);
      try {
        localStorage.setItem(
          'mizan:v1:focus_time_suggestions',
          JSON.stringify(nextSuggestions)
        );
      } catch {
        // ignore storage quota errors
      }
      hapticsService.success();
    } catch (err) {
      setSuggestionsError(
        err instanceof Error
          ? err.message
          : 'تعذر تحليل أوقات العمل العميق عبر Gemini.'
      );
    } finally {
      setSuggestionsLoading(false);
    }
  };

  // Resolve enabledIds from widget registry state (filtered to available modules & pinned-first order)
  const enabledIds = useMemo(() => {
    const availableSet = new Set(getAvailableWidgetDefinitions(state).map((def) => def.id));
    const registryEnabledIds = state.widgets?.enabledIds;
    if (!Array.isArray(registryEnabledIds)) {
      return resolveOrderedWidgetIds(state);
    }
    const orderedIds = resolveOrderedWidgetIds(state);
    return orderedIds.filter((id) => availableSet.has(id) && registryEnabledIds.includes(id));
  }, [state]);

  const pinnedSet = useMemo(
    () => new Set<WidgetId>(state.widgets?.pinnedIds ?? []),
    [state.widgets?.pinnedIds]
  );

  const hasSingleWidget = enabledIds.length === 1;
  const hasOddMultiWidgets = enabledIds.length > 1 && enabledIds.length % 2 === 1;
  const responsiveWidgetsGridClass = hasSingleWidget
    ? 'grid grid-cols-1 auto-rows-fr gap-2.5'
    : 'grid grid-cols-1 min-[340px]:grid-cols-2 lg:grid-cols-3 auto-rows-fr gap-2.5';

  const renderRegistryWidget = (widgetId: WidgetId) => {
    const isPinned = pinnedSet.has(widgetId);
    switch (widgetId) {
      case 'next_prayer':
        return (
          <NextPrayerWidget
            state={state}
            now={now}
            isPinned={isPinned}
            showPinControl={customizingWidgets}
            onTogglePin={props.onToggleWidgetPin}
            onPrayerCheckIn={props.onPrayerCheckIn}
            onOpenPrayer={scrollToPrayerBlock}
          />
        );
      case 'focus_timer':
        return (
          <FocusTimerWidget
            state={state}
            isPinned={isPinned}
            showPinControl={customizingWidgets}
            onTogglePin={props.onToggleWidgetPin}
            onStartFocusBlock={props.onStartFocusBlock}
            onCancelFocusBlock={props.onCancelFocusBlock}
            onOpenFocus={openFocusSegment}
          />
        );
      case 'quran_wird':
        return (
          <QuranWirdWidget
            state={state}
            now={now}
            isPinned={isPinned}
            showPinControl={customizingWidgets}
            onTogglePin={props.onToggleWidgetPin}
            onLogQuranPages={props.onLogQuranPages}
            onOpenQuran={() => openMoreSegment('quran')}
          />
        );
      case 'clarity_pulse':
        return (
          <ClarityPulseWidget
            state={state}
            isPinned={isPinned}
            showPinControl={customizingWidgets}
            onTogglePin={props.onToggleWidgetPin}
            onOpenSeasons={() => openMoreSegment('settings')}
          />
        );
      case 'wardrobe_quick':
        return (
          <WardrobeQuickWidget
            state={state}
            now={now}
            isPinned={isPinned}
            showPinControl={customizingWidgets}
            onTogglePin={props.onToggleWidgetPin}
            onOpenWardrobe={() => openMoreSegment('wardrobe')}
          />
        );
      case 'garage_health':
        return (
          <GarageHealthWidget
            state={state}
            isPinned={isPinned}
            showPinControl={customizingWidgets}
            onTogglePin={props.onToggleWidgetPin}
            onOpenGarage={() => openMoreSegment('garage')}
          />
        );
    }
  };

  return (
    <LayoutGroup>
      <div className="relative min-h-[100dvh] bg-transparent flex flex-col">
      {/* Ambient Atmospheric Orbs behind Liquid Glass cards */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 max-w-[430px] mx-auto overflow-hidden z-0"
      >
        <div className="liquid-orb-slow absolute -top-20 -right-16 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(45,212,191,0.16),transparent_68%)] blur-2xl" />
        <div className="liquid-orb-slow absolute top-[34%] -left-20 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(229,184,105,0.12),transparent_70%)] blur-2xl" />
        <div className="absolute bottom-12 right-6 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(15,118,110,0.22),transparent_72%)] blur-2xl" />
      </div>

      <main className="relative z-10 flex-1 px-6 pt-safe pb-[118px]">
        {state.shield.covenant.active &&
          state.shield.covenant.endsAt &&
          activeTab !== 'shield' && (
            <ActiveCovenantBanner
              endsAt={state.shield.covenant.endsAt}
              onOpenShield={() => {
                hapticsService.selection();
                setActiveTab('shield');
              }}
              onCompleteCovenant={() => {
                hapticsService.success();
                props.onCompleteCovenant();
              }}
            />
          )}
        <AnimatePresence mode="wait" custom={tabDirection}>
          <motion.div
            key={activeTab}
            custom={tabDirection}
            initial={{ opacity: 0, x: tabDirection * -18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: tabDirection * 14 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'today' && (
              <TodayView
                state={state}
                dailyClarity={dailyClarity}
                lastRewardFeedback={lastRewardFeedback}
                onCelebrateClarity={launchClarityConfetti}
                onLogSoulPulse={props.onLogSoulPulse}
                quickWidgetsSlot={
                  <section aria-label="اختصارات سريعة" className="space-y-3">
                    <div className="liquid-glass-row rounded-2xl flex items-center justify-between gap-2 px-3 py-1">
                      <button
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setWidgetsDrawerOpen((v) => !v);
                        }}
                        className="min-h-[44px] flex-1 flex items-center justify-between gap-2 text-right px-1"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <LayoutGrid
                            className="h-4 w-4 text-[#2DD4BF] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                            اختصارات سريعة
                          </span>
                          <span className="text-[11px] text-[#94A3B8] tabular-nums whitespace-nowrap">
                            · {enabledIds.length} مفعلة
                          </span>
                        </div>
                        {widgetsDrawerOpen ? (
                          <ChevronUp
                            className="h-4 w-4 text-[#8191A6] shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <ChevronDown
                            className="h-4 w-4 text-[#8191A6] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </button>

                      {widgetsDrawerOpen && (
                        <button
                          type="button"
                          onClick={() => {
                            hapticsService.selection();
                            setCustomizingWidgets((v) => !v);
                          }}
                          className="min-h-[44px] px-3 rounded-xl text-[11px] font-medium text-[#CBD5E1] hover:bg-white/[0.04] whitespace-nowrap shrink-0"
                        >
                          {customizingWidgets ? 'تم' : 'تخصيص'}
                        </button>
                      )}
                    </div>

                    <AnimatePresence>
                      {widgetsDrawerOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0, scale: 0.96 }}
                          animate={{ opacity: 1, height: 'auto', scale: 1 }}
                          exit={{ opacity: 0, height: 0, scale: 0.96 }}
                          transition={{ duration: 0.21, ease: [0.2, 0.8, 0.2, 1] }}
                          style={{ transformOrigin: 'top right' }}
                          className="overflow-hidden space-y-3"
                        >
                          {customizingWidgets && (
                            <WidgetCustomizer
                              state={state}
                              now={now}
                              onToggleEnabled={props.onToggleWidgetEnabled}
                              onTogglePin={props.onToggleWidgetPin}
                              onClose={() => setCustomizingWidgets(false)}
                            />
                          )}

                          {enabledIds.length > 0 ? (
                            <div
                              data-testid="dashboard-widgets-grid"
                              className={responsiveWidgetsGridClass}
                            >
                              {enabledIds.map((widgetId, index) => {
                                const isLastOdd =
                                  hasOddMultiWidgets && index === enabledIds.length - 1;
                                return (
                                  <div
                                    key={widgetId}
                                    className={
                                      isLastOdd
                                        ? 'min-[340px]:col-span-2 lg:col-span-1'
                                        : undefined
                                    }
                                  >
                                    {renderRegistryWidget(widgetId)}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                hapticsService.selection();
                                setCustomizingWidgets(true);
                              }}
                              className="w-full min-h-[48px] rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] text-xs text-[#94A3B8] hover:text-[#CBD5E1] transition-colors"
                            >
                              اضغط لتفعيل وتثبيت بطاقات سريعة
                            </button>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>
                }
                onCompleteAnchor={props.onCompleteAnchor}
                onOpenWishlist={() => setActiveTab('wishlist')}
                onOpenPerformance={() => setActiveTab('performance')}
                onOpenFocus={openFocusSegment}
                onOpenInsights={openInsightsSegment}
                onOpenHealth={() => openMoreSegment('health')}
                onOpenSeasons={() => openMoreSegment('settings')}
                onOpenAiStudio={() => openMoreSegment('ai')}
                onAddCustomAnchor={props.onAddCustomAnchor}
                onExecuteAiActions={(actions) => {
                  props.onExecuteAiActions?.(actions);
                  for (const a of actions) {
                    if (a.type === 'launch_wave_breaker') setWaveBreakerOpen(true);
                    if (a.type === 'navigate_tab') setActiveTab(a.tab);
                  }
                }}
                onLaunchWaveBreaker={() => setWaveBreakerOpen(true)}
                onDismissRadar={props.onDismissRadar}
                onPrayerCheckIn={props.onPrayerCheckIn}
                onChangeAnchorPrayer={props.onChangeAnchorPrayer}
                onAcceptEscalation={props.onAcceptEscalation}
                onDismissEscalation={props.onDismissEscalation}
              />
            )}

            {activeTab === 'performance' && (
              <Suspense fallback={<ViewFallback />}>
                <PerformanceView
                  state={state}
                  body={state.body}
                  focus={state.focus}
                  lifeEvents={state.lifeEvents}
                  location={state.spirit.location}
                  dailyClarityScore={dailyClarity.score}
                  weeklyHealthHabits={weeklyHealthHabits}
                  weeklyFocusEfficiency={weeklyFocusEfficiency}
                  weeklyLifeEventsCount={weeklyLifeEvents.length}
                  weeklyReflection={weeklyReflection}
                  reflectionLoading={reflectionLoading}
                  reflectionError={reflectionError}
                  onGenerateWeeklyReflection={() => void handleGenerateWeeklyReflection()}
                  focusSuggestions={focusSuggestions}
                  suggestionsLoading={suggestionsLoading}
                  suggestionsError={suggestionsError}
                  onSuggestFocusTimes={() => void handleSuggestFocusTimes()}
                  onRefreshWeeklyDiagnosis={props.onRefreshWeeklyDiagnosis}
                  activeSegment={performanceSegment}
                  onChangeSegment={setPerformanceSegment}
                  onLogWorkout={props.onLogWorkout}
                  onImportWorkouts={props.onImportWorkouts}
                  onRequestHandoffToken={props.onRequestHandoffToken}
                  onMergeBackupV3={props.onMergeBackupV3}
                  onAcceptDeload={props.onAcceptDeload}
                  onDismissDeload={props.onDismissDeload}
                  onToggleAiProgramConsent={props.onToggleAiProgramConsent}
                  onSaveActiveProgram={props.onSaveActiveProgram}
                  onLogSleepHours={props.onLogSleepHours}
                  onToggleHydration={props.onToggleHydration}
                  onUpdatePyramid={props.onUpdatePyramid}
                  onStartFocusBlock={props.onStartFocusBlock}
                  onCancelFocusBlock={props.onCancelFocusBlock}
                  onSubmitDeliverable={props.onSubmitDeliverable}
                  onOpenAiStudio={() => openMoreSegment('ai')}
                />
              </Suspense>
            )}

            {activeTab === 'shield' && (
              <Suspense fallback={<ViewFallback />}>
                <ShieldTabView
                  shield={state.shield}
                  onOpenWaveBreaker={() => setWaveBreakerOpen(true)}
                  onCompleteCovenant={props.onCompleteCovenant}
                  onStartSwap={props.onStartSwap}
                  onCompleteCounterAction={props.onCompleteCounterAction}
                  onCancelSwap={props.onCancelSwap}
                  onSetPin={props.onSetVaultPin}
                  onToggleLock={props.onToggleVaultLock}
                  onUpdatePersonalMessage={props.onUpdatePersonalMessage}
                  onAddStealthHabit={props.onAddStealthHabit}
                  onResetHabitStreak={props.onResetHabitStreak}
                />
              </Suspense>
            )}

            {activeTab === 'wishlist' && (
              <Suspense fallback={<ViewFallback />}>
                <FinanceWishlistView
                  finance={state.finance}
                  wishlist={state.wishlist}
                  points={state.points}
                  clarity={state.clarity}
                  onLogTransaction={props.onLogTransaction}
                  onUpdateFinanceSettings={props.onUpdateFinanceSettings}
                  onAddWishlistItem={props.onAddWishlistItem}
                  onAcquireWishlistItem={props.onAcquireWishlistItem}
                  onLockInCoolingVault={props.onLockInCoolingVault}
                  onResolveCoolingItem={props.onResolveCoolingItem}
                />
              </Suspense>
            )}

            {activeTab === 'more' && (
              <Suspense fallback={<ViewFallback />}>
                <MoreView
                  state={state}
                  activeSegment={moreSegment}
                  onChangeSegment={setMoreSegment}
                  onToggleHidePhotos={props.onToggleHidePhotos}
                  onSaveGhostPhoto={props.onSaveGhostPhoto}
                  onDeleteGhostPhoto={props.onDeleteGhostPhoto}
                  onToggleContextFlag={props.onToggleContextFlag}
                  onLogSymptom={props.onLogSymptom}
                  onCompleteHabit={props.onCompleteHabit}
                  onSkipHabit={props.onSkipHabit}
                  onChangeTrackMode={props.onChangeTrackMode}
                  onChangeDailyTarget={props.onChangeDailyTarget}
                  onLogQuranPages={props.onLogQuranPages}
                  onAddMemorizedUnit={props.onAddMemorizedUnit}
                  onReviewMemorizedUnit={props.onReviewMemorizedUnit}
                  onFetchQuranClip={props.onFetchQuranClip}
                  onCompleteRecitationListening={props.onCompleteRecitationListening}
                  onRefreshWeather={props.onRefreshWeather}
                  onSelectOccasion={props.onSelectOccasion}
                  onAcceptOutfit={props.onAcceptOutfit}
                  onToggleItemLaundry={props.onToggleItemLaundry}
                  onWashAllLaundry={props.onWashAllLaundry}
                  onAddClothingItem={props.onAddClothingItem}
                  onAddScentItem={props.onAddScentItem}
                  onUpdateVehicleProfile={props.onUpdateVehicleProfile}
                  onUpdateOdometer={props.onUpdateOdometer}
                  onLogGarageExpense={props.onLogGarageExpense}
                  onCompleteVehicleService={props.onCompleteVehicleService}
                  onAddMaintenanceToTier1={props.onAddMaintenanceToTier1}
                  onAddWishlistItem={props.onAddWishlistItem}
                  onUpdateClarity={props.onUpdateClarity}
                  onSwitchMode={props.onSwitchMode}
                  onSelectCity={props.onSelectCity}
                  onToggleModule={props.onToggleModule}
                  onSelectSeason={props.onSelectSeason}
                  onSelectBodySeasonFocus={props.onSelectBodySeasonFocus}
                  onRefreshWeeklyDiagnosis={props.onRefreshWeeklyDiagnosis}
                  onSimulateSevenDayStreak={props.onSimulateSevenDayStreak}
                  onAccelerateTimers={props.onAccelerateTimers}
                  onResetVaultPin={props.onResetVaultPin}
                  onSimulateThreeWeekFitness={props.onSimulateThreeWeekFitness}
                  onSimulateLateNightRisk={props.onSimulateLateNightRisk}
                  onSeedFourteenDayData={props.onSeedFourteenDayData}
                  onSeedDemoWardrobe={props.onSeedDemoWardrobe}
                  onSeedDemoGarage={props.onSeedDemoGarage}
                  onSeedSevenDayMixedEvents={props.onSeedSevenDayMixedEvents}
                  onCyclePreviewSeason={props.onCyclePreviewSeason}
                  onResetOnboarding={props.onResetOnboarding}
                  authUid={props.authUid}
                  authUserEmail={props.authUserEmail}
                  authUserName={props.authUserName}
                  authLoading={props.authLoading}
                  cloudSyncBusy={props.cloudSyncBusy}
                  cloudSyncFeedback={props.cloudSyncFeedback}
                  onSignInGoogle={props.onSignInGoogle}
                  onSignOutGoogle={props.onSignOutGoogle}
                  onCloudPush={props.onCloudPush}
                  onCloudPull={props.onCloudPull}
                  onLogToolEvent={props.onLogToolEvent}
                  onImportBackupState={props.onImportBackupState}
                  onNavigateTab={setActiveTab}
                />
              </Suspense>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={handleSelectBottomTab} />

      <WaveBreakerOverlay
        open={waveBreakerOpen}
        onClose={() => setWaveBreakerOpen(false)}
        closestWishlist={state.wishlist[0] ?? null}
        currentPoints={state.points}
        personalMessage={state.shield.vault.personalMessage}
        covenant={state.shield.covenant}
        onStartCovenant={props.onStartCovenant}
        onCompleteCovenant={props.onCompleteCovenant}
      />

      {/* Interactive Focus Completion Browser Notification Toast with Direct Verify Action */}
      <AnimatePresence>
        {isFocusSessionEnded && !focusToastDismissed && (
          <motion.div
            role="alert"
            aria-live="assertive"
            data-testid="focus-complete-notification-toast"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-24 inset-x-4 max-w-[400px] mx-auto z-50 liquid-glass-elevated rounded-3xl border border-[#2DD4BF]/40 p-3.5 space-y-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E5B869]/15 text-[#E5B869]">
                  <BellRing className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#F8FAFC]">
                    انتهت جلسة التركيز ({focusRemaining.durationMinutes} دقيقة)
                  </p>
                  <p className="text-[11px] text-[#94A3B8] truncate mt-0.5">
                    {state.focus.activeSession.linkedWeeklyGoal ||
                      state.focus.pyramid.week}
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="إغلاق التنبيه"
                onClick={() => {
                  hapticsService.selection();
                  setFocusToastDismissed(true);
                }}
                className="min-h-[40px] min-w-[40px] -mt-1 -me-1 flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={focusToastDeliverable}
                onChange={(e) => setFocusToastDeliverable(e.target.value)}
                placeholder="ملخص ما أنجزته (اختياري)..."
                aria-label="ملخص الإنجاز"
                className="flex-1 min-w-0 h-11 rounded-xl bg-[#0B0F14] border border-white/[0.1] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] outline-none focus:border-[#2DD4BF]/50"
              />
              <button
                type="button"
                data-testid="focus-toast-verify-btn"
                onClick={() => {
                  const summary =
                    focusToastDeliverable.trim() ||
                    state.focus.activeSession.linkedWeeklyGoal ||
                    state.focus.pyramid.week ||
                    'إتمام جلسة عمل عميق (50 دقيقة)';
                  hapticsService.success();
                  props.onSubmitDeliverable(summary);
                  setFocusToastDeliverable('');
                  setFocusToastDismissed(true);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>تأكيد الإنجاز</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </LayoutGroup>
  );
};

interface ActiveCovenantBannerProps {
  endsAt: string;
  onOpenShield: () => void;
  onCompleteCovenant: () => void;
}

const ActiveCovenantBanner: React.FC<ActiveCovenantBannerProps> = ({
  endsAt,
  onOpenShield,
  onCompleteCovenant,
}) => {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, new Date(endsAt).getTime() - Date.now())
  );

  useEffect(() => {
    const update = () => {
      setRemainingMs(Math.max(0, new Date(endsAt).getTime() - Date.now()));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [endsAt]);

  return (
    <div className="mb-3 rounded-2xl bg-[#0F766E]/25 border border-[#2DD4BF]/35 px-3.5 py-2 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={onOpenShield}
        className="flex items-center gap-2 text-xs text-[#F8FAFC] min-w-0 min-h-[36px]"
      >
        <Shield className="h-3.5 w-3.5 text-[#2DD4BF] shrink-0" aria-hidden="true" />
        <span className="truncate">
          {remainingMs === 0 ? 'اكتمل تحدي الـ 15 دقيقة!' : 'تحدي 15 دقيقة بدون تشتت نشط'}
        </span>
      </button>
      {remainingMs === 0 ? (
        <button
          type="button"
          onClick={onCompleteCovenant}
          className="min-h-[36px] px-3 py-1 rounded-xl bg-[#E5B869] text-[#0B0F14] text-[11px] font-semibold shrink-0"
        >
          استلام +50
        </button>
      ) : (
        <span className="text-xs font-semibold text-[#2DD4BF] tabular-nums dir-ltr shrink-0">
          {formatCountdownDuration(remainingMs)}
        </span>
      )}
    </div>
  );
};
