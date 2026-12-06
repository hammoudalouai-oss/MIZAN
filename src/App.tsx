import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { isoToLocalDateKey, localDateKey } from './utils/dateKey';
import {
  WORKOUT_RATING_OPTIONS,
  autoUnlockGear,
} from './engine/bodyEngine';
import {
  SOUL_PULSE_MOODS,
  type SoulPulseMoodId,
  applyClarityDelta,
  clampClarity,
} from './engine/clarityEngine';
import { createDemoGarageState } from './engine/garageEngine';
import { SYMPTOM_META, evaluateHabitEscalation } from './engine/healthEngine';
import { generateStarterAnchorsForMode } from './engine/onboardingClassifier';
import { createEventId, createLifeEvent, getPreferredCurrency } from './engine/pointsEngine';
import {
  PRAYER_LABELS,
  getCheckInReward,
  getLocalDateKeyForLocation,
  getPreviousDateKey,
} from './engine/prayerEngine';
import {
  QURAN_EASE_LABELS,
  fetchQuranRecitationClip,
  scheduleNextReview,
} from './engine/quranEngine';
import { SEASON_PROFILES } from './engine/seasonEngine';
import {
  createDemoWardrobeData,
  fetchOpenMeteoWeather,
} from './engine/wardrobeEngine';
import {
  createSevenDayMixedSeedEvents,
  generateLocalWeeklyDiagnosis,
  requestWeeklyDiagnosisWithOptionalAi,
} from './engine/weeklyDiagnosisEngine';
import { MAX_PINNED_WIDGETS } from './engine/widgetRegistry';
import { getDefaultTargetPointsForTier } from './engine/wishlistEngine';
import { ViewFallback } from './components/ViewFallback';
import { firebaseService } from './services/firebaseService';

const DashboardShell = lazy(() =>
  import('./features/dashboard/DashboardShell').then((m) => ({
    default: m.DashboardShell,
  }))
);
const OnboardingFlow = lazy(() =>
  import('./features/onboarding/OnboardingFlow').then((m) => ({
    default: m.OnboardingFlow,
  }))
);
import { hapticsService } from './services/hapticsService';
import { notificationService } from './services/notificationService';
import { storageService } from './services/storageService';
import type { User } from 'firebase/auth';
import type {
  BodySeasonFocus,
  CausalTrigger,
  ClothingCategory,
  ClothingFormality,
  CounterActionId,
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
} from './types/mizan';
import type { MizanAiAction } from './services/aiCommandEngine';
import {
  computeTomorrowProb,
  detectOpenSource,
  loadLocalChurnPrediction,
  markSessionAlive,
  markSessionCleanExit,
  saveLocalChurnPrediction,
  syncAnonymizedRetention,
} from './core/churn';
import {
  MIZAN_ECOSYSTEM_APPS,
  appendIngestedEventId,
  computeHandoffRewards,
  computeWorkoutTotalVolumeKg,
  decodeVerifiedHandoff,
  extractHandoffFromUrl,
  isDuplicateHandoffEvent,
  sortWorkoutsSafely,
  type EcosystemEventV2,
  type HandoffParseResult,
} from './ecosystem/mizanBridge';
import {
  mergeBackupV3,
  type BackupWorkoutV3,
  type MizanAzmBackupV3,
  type TrainingProgramPlan,
} from './shared/training';

export default function App() {
  const [mizanState, setMizanState] = useState<MizanState | null>(() =>
    storageService.loadState()
  );
  const mizanStateRef = useRef<MizanState | null>(mizanState);
  mizanStateRef.current = mizanState;
  const [lastRewardFeedback, setLastRewardFeedback] = useState<{
    id: number;
    clarityDelta: number;
    pointsDelta: number;
  } | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const [cloudSyncFeedback, setCloudSyncFeedback] = useState<string | null>(null);
  const [pendingHandoff, setPendingHandoff] = useState<EcosystemEventV2 | null>(null);
  const [handoffNotice, setHandoffNotice] = useState<string | null>(null);
  const handoffNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushRewardFeedback = useCallback((clarityDelta: number, pointsDelta: number) => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    setLastRewardFeedback({
      id: Date.now(),
      clarityDelta,
      pointsDelta,
    });
    feedbackTimerRef.current = setTimeout(() => {
      setLastRewardFeedback(null);
    }, 2800);
  }, []);

  // Persist automatically to localStorage + debounced Firestore sync whenever signed in
  useEffect(() => {
    const crashed = markSessionAlive();
    const handleUnload = () => markSessionCleanExit();
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, []);

  useEffect(() => {
    if (!mizanState || !mizanState.onboarded) return;
    const prevPred = loadLocalChurnPrediction();
    const todayKey = localDateKey();
    const completedToday = mizanState.focus.completedBlocks.filter(
      (b) => isoToLocalDateKey(b.completedAt) === todayKey
    ).length;
    const missedToday = Object.values(
      mizanState.spirit.dailyLogs[todayKey]?.records ?? {}
    ).filter((r) => r?.quality === 'missed').length;
    const prob = computeTomorrowProb({
      previousRecordDate: mizanState.updatedAt ? isoToLocalDateKey(mizanState.updatedAt) : null,
      streak: mizanState.spirit.consecutiveAnchorDays,
      numSessionsCompletedToday: completedToday + mizanState.anchors.filter((a) => a.completed).length,
      numChallengesIncorrect: missedToday,
      crashedSinceLastOpen: prevPred ? false : markSessionAlive(),
      lastActiveTimestamp: mizanState.updatedAt ? new Date(mizanState.updatedAt).getTime() : Date.now(),
    });
    const prediction = {
      latestTomorrowProb: prob,
      riskBand: prob >= 0.7 ? ('low' as const) : prob >= 0.4 ? ('medium' as const) : ('high' as const),
      daysSinceLastRecord: 0,
      openSource: detectOpenSource(),
      computedAt: new Date().toISOString(),
    };
    saveLocalChurnPrediction(prediction);
    void syncAnonymizedRetention(prediction);
  }, [mizanState]);

  useEffect(() => {
    if (mizanState) {
      storageService.saveState(mizanState);
      if (authUser?.uid) {
        if (cloudSyncTimerRef.current) {
          clearTimeout(cloudSyncTimerRef.current);
        }
        cloudSyncTimerRef.current = setTimeout(() => {
          void firebaseService.saveCloudWorkspace(authUser.uid, mizanState).catch(() => {
            // Keep local persistence active even if cloud write hits network error
          });
        }, 2500);
      }
    }
  }, [mizanState, authUser?.uid]);

  useEffect(() => {
    const crashed = markSessionAlive();
    const handleUnload = () => markSessionCleanExit();
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, []);

  useEffect(() => {
    if (!mizanState || !mizanState.onboarded) return;
    const prevPred = loadLocalChurnPrediction();
    const todayKey = localDateKey();
    const completedToday = mizanState.focus.completedBlocks.filter(
      (b) => isoToLocalDateKey(b.completedAt) === todayKey
    ).length;
    const missedToday = Object.values(
      mizanState.spirit.dailyLogs[todayKey]?.records ?? {}
    ).filter((r) => r?.quality === 'missed').length;
    const prob = computeTomorrowProb({
      previousRecordDate: mizanState.updatedAt ? isoToLocalDateKey(mizanState.updatedAt) : null,
      streak: mizanState.spirit.consecutiveAnchorDays,
      numSessionsCompletedToday: completedToday + mizanState.anchors.filter((a) => a.completed).length,
      numChallengesIncorrect: missedToday,
      crashedSinceLastOpen: prevPred ? false : markSessionAlive(),
      lastActiveTimestamp: mizanState.updatedAt ? new Date(mizanState.updatedAt).getTime() : Date.now(),
    });
    const prediction = {
      latestTomorrowProb: prob,
      riskBand: prob >= 0.7 ? ('low' as const) : prob >= 0.4 ? ('medium' as const) : ('high' as const),
      daysSinceLastRecord: 0,
      openSource: detectOpenSource(),
      computedAt: new Date().toISOString(),
    };
    saveLocalChurnPrediction(prediction);
    void syncAnonymizedRetention(prediction);
  }, [mizanState]);

  useEffect(() => {
    const unsubAuth = firebaseService.subscribeAuth((user) => {
      setAuthUser(user);
    });
    const onQuotaExceeded = () => {
      setGmpQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);

    return () => {
      unsubAuth();
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
      if (cloudSyncTimerRef.current) {
        clearTimeout(cloudSyncTimerRef.current);
      }
    };
  }, []);

  const handleOnboardingComplete = useCallback((initialState: MizanState) => {
    storageService.saveState(initialState);
    setMizanState(initialState);
  }, []);

  const handleCompleteAnchor = useCallback(
    (anchorId: string) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const target = prev.anchors.find((a) => a.id === anchorId);
        if (!target || target.completed) return prev;

        const now = new Date().toISOString();
        const nextClarity = applyClarityDelta(prev.clarity, target.clarityReward);
        const nextPoints = prev.points + target.pointsReward;

        const updatedAnchors = prev.anchors.map((anchor) =>
          anchor.id === anchorId
            ? { ...anchor, completed: true, completedAt: now }
            : anchor
        );

        const allDone = updatedAnchors.every((a) => a.completed);
        if (allDone) {
          hapticsService.success();
        } else {
          hapticsService.light();
        }

        const newEvent = createLifeEvent({
          domain: target.domain,
          eventType: 'anchor_completed',
          clarityDelta: target.clarityReward,
          pointsDelta: target.pointsReward,
          causalTag: target.causalTag,
          createdAt: now,
        });

        pushRewardFeedback(target.clarityReward, target.pointsReward);

        return {
          ...prev,
          clarity: nextClarity,
          points: nextPoints,
          anchors: updatedAnchors,
          lifeEvents: [...prev.lifeEvents, newEvent],
          updatedAt: now,
        };
      });
    },
    [pushRewardFeedback]
  );

  const handleAddCustomAnchor = useCallback((title: string, cueLabel: string) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const nextAnchor = {
        id: createEventId('custom_anchor'),
        title: cleanTitle,
        subtitle: cueLabel.trim() ? `الموعد: ${cueLabel.trim()}` : 'خطوة مخصّصة من تصميمك',
        domain: 'focus' as const,
        estimatedMinutes: 10,
        completed: false,
        completedAt: null,
        clarityReward: 4,
        pointsReward: 20,
        causalTag: `مرتكز شخصي: ${cleanTitle}`,
      };
      return {
        ...prev,
        anchors: [nextAnchor, ...prev.anchors].slice(0, 6),
        updatedAt: now,
      };
    });
  }, []);

  const handleDismissRadar = useCallback((radarId: string) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        radarDismissedIds: [...(prev.radarDismissedIds || []), radarId],
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  // ==========================================
  // V1 MODULE 1: Spirit / Prayer Handlers
  // ==========================================
  const handlePrayerCheckIn = useCallback(
    (prayer: PrayerKey, quality: PrayerCheckInQuality, dateKey: string) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const reward = getCheckInReward(quality);
        const existingDay = prev.spirit.dailyLogs[dateKey] ?? {
          dateKey,
          records: {},
        };

        const previousEntry = existingDay.records[prayer];
        const netPointsDelta = reward.pointsDelta - (previousEntry?.pointsDelta ?? 0);
        const netClarityDelta = reward.clarityDelta - (previousEntry?.clarityDelta ?? 0);

        const nextPoints = Math.max(0, prev.points + netPointsDelta);
        const nextClarity = applyClarityDelta(prev.clarity, netClarityDelta);

        let nextConsecutive = prev.spirit.consecutiveAnchorDays;
        let nextLastDate = prev.spirit.lastAnchorCompletedDate;

        if (
          prayer === prev.spirit.anchorPrayer &&
          quality !== 'missed' &&
          prev.spirit.lastAnchorCompletedDate !== dateKey
        ) {
          const yesterday = getPreviousDateKey(dateKey);
          nextConsecutive =
            prev.spirit.lastAnchorCompletedDate === yesterday
              ? prev.spirit.consecutiveAnchorDays + 1
              : 1;
          nextLastDate = dateKey;
        }

        const lifeEvent = createLifeEvent({
          domain: 'spirit',
          eventType: `prayer_${quality}`,
          clarityDelta: netClarityDelta,
          pointsDelta: netPointsDelta,
          causalTag: `صلاة ${PRAYER_LABELS[prayer]} — ${reward.label}`,
          createdAt: now,
        });

        pushRewardFeedback(netClarityDelta, netPointsDelta);

        return {
          ...prev,
          clarity: nextClarity,
          points: nextPoints,
          spirit: {
            ...prev.spirit,
            consecutiveAnchorDays: nextConsecutive,
            lastAnchorCompletedDate: nextLastDate,
            dailyLogs: {
              ...prev.spirit.dailyLogs,
              [dateKey]: {
                dateKey,
                records: {
                  ...existingDay.records,
                  [prayer]: {
                    quality,
                    loggedAt: now,
                    pointsDelta: reward.pointsDelta,
                    clarityDelta: reward.clarityDelta,
                  },
                },
              },
            },
          },
          lifeEvents: [...prev.lifeEvents, lifeEvent],
          updatedAt: now,
        };
      });
    },
    [pushRewardFeedback]
  );

  const handleChangeAnchorPrayer = useCallback((prayer: PrayerKey) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        spirit: {
          ...prev.spirit,
          anchorPrayer: prayer,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleAcceptEscalation = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const nextCount = Math.min(5, prev.spirit.activePrayerCount + 1);
      const nextClarity = applyClarityDelta(prev.clarity, 5);
      const nextPoints = prev.points + 25;

      const event = createLifeEvent({
        domain: 'spirit',
        eventType: 'silent_escalation_accepted',
        clarityDelta: 5,
        pointsDelta: 25,
        causalTag: 'ترقية هادئة في سلّم الصلوات',
        createdAt: now,
      });

      return {
        ...prev,
        clarity: nextClarity,
        points: nextPoints,
        spirit: {
          ...prev.spirit,
          activePrayerCount: nextCount,
          escalationPromptDismissedAtStreak: prev.spirit.consecutiveAnchorDays,
        },
        lifeEvents: [...prev.lifeEvents, event],
        updatedAt: now,
      };
    });
  }, []);

  const handleDismissEscalation = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        spirit: {
          ...prev.spirit,
          escalationPromptDismissedAtStreak: prev.spirit.consecutiveAnchorDays,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleSelectCity = useCallback((location: PrayerLocation) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        spirit: {
          ...prev.spirit,
          location,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  // ==========================================
  // V1 MODULE 2: Shield & Stealth Vault Handlers
  // ==========================================
  const handleStartCovenant = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const nowMs = Date.now();
      const startedAt = new Date(nowMs).toISOString();
      const endsAt = new Date(nowMs + 15 * 60_000).toISOString();
      return {
        ...prev,
        shield: {
          ...prev.shield,
          covenant: {
            ...prev.shield.covenant,
            active: true,
            startedAt,
            endsAt,
          },
        },
        updatedAt: startedAt,
      };
    });
  }, []);

  const handleCompleteCovenant = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const nextClarity = applyClarityDelta(prev.clarity, 10);
      const nextPoints = prev.points + 50;

      const event = createLifeEvent({
        domain: 'shield',
        eventType: 'covenant_15m_completed',
        clarityDelta: 10,
        pointsDelta: 50,
        causalTag: 'إتمام ميثاق الـ 15 دقيقة بثبات',
        createdAt: now,
      });

      pushRewardFeedback(10, 50);

      return {
        ...prev,
        clarity: nextClarity,
        points: nextPoints,
        shield: {
          ...prev.shield,
          covenant: {
            active: false,
            startedAt: null,
            endsAt: null,
            completedCount: prev.shield.covenant.completedCount + 1,
          },
        },
        lifeEvents: [...prev.lifeEvents, event],
        updatedAt: now,
      };
    });
  }, [pushRewardFeedback]);

  const handleStartSwap = useCallback(
    (triggers: CausalTrigger[], action: CounterActionId) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const triggerLabels = triggers.join('، ');
        const nextClarity = applyClarityDelta(prev.clarity, -8);

        const logSlip = createLifeEvent({
          domain: 'shield',
          eventType: 'instant_swap_diagnosis',
          clarityDelta: -8,
          pointsDelta: 0,
          causalTag: `تشخيص صامت: ${triggerLabels}`,
          createdAt: now,
        });

        return {
          ...prev,
          clarity: nextClarity,
          shield: {
            ...prev.shield,
            swapSession: {
              active: true,
              triggers,
              selectedCounterAction: action,
              startedAt: now,
            },
          },
          lifeEvents: [...prev.lifeEvents, logSlip],
          updatedAt: now,
        };
      });
    },
    []
  );

  const handleCompleteCounterAction = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const nextClarity = applyClarityDelta(prev.clarity, 4);
      const nextPoints = prev.points + 15;

      const riseEvent = createLifeEvent({
        domain: 'shield',
        eventType: 'fast_rise_completed',
        clarityDelta: 4,
        pointsDelta: 15,
        causalTag: 'نهوض سريع — التبديل الفوري',
        createdAt: now,
      });

      pushRewardFeedback(4, 15);

      return {
        ...prev,
        clarity: nextClarity,
        points: nextPoints,
        shield: {
          ...prev.shield,
          swapSession: {
            active: false,
            triggers: [],
            selectedCounterAction: null,
            startedAt: null,
          },
        },
        lifeEvents: [...prev.lifeEvents, riseEvent],
        updatedAt: now,
      };
    });
  }, [pushRewardFeedback]);

  const handleCancelSwap = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        shield: {
          ...prev.shield,
          swapSession: {
            active: false,
            triggers: [],
            selectedCounterAction: null,
            startedAt: null,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleSetVaultPin = useCallback((pin: string) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        shield: {
          ...prev.shield,
          vault: {
            ...prev.shield.vault,
            pin,
            isLocked: false,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleToggleVaultLock = useCallback((locked: boolean) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        shield: {
          ...prev.shield,
          vault: {
            ...prev.shield.vault,
            isLocked: locked,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleUpdatePersonalMessage = useCallback((message: string) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        shield: {
          ...prev.shield,
          vault: {
            ...prev.shield.vault,
            personalMessage: message,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleAddStealthHabit = useCallback((alias: string, realTitle: string) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      return {
        ...prev,
        shield: {
          ...prev.shield,
          vault: {
            ...prev.shield.vault,
            habits: [
              ...prev.shield.vault.habits,
              {
                id: createEventId('sh'),
                alias,
                realTitle,
                cleanSince: now,
                resetCount: 0,
              },
            ],
          },
        },
        updatedAt: now,
      };
    });
  }, []);

  const handleResetHabitStreak = useCallback((habitId: string) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      return {
        ...prev,
        shield: {
          ...prev.shield,
          vault: {
            ...prev.shield.vault,
            habits: prev.shield.vault.habits.map((h) =>
              h.id === habitId
                ? { ...h, cleanSince: now, resetCount: h.resetCount + 1 }
                : h
            ),
          },
        },
        updatedAt: now,
      };
    });
  }, []);

  // ==========================================
  // V1 MODULE 3: Smart Finance & 3-Tier Wishlist
  // ==========================================
  const handleLogTransaction = useCallback(
    (type: 'income' | 'expense', amount: number, category: string) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const delta = type === 'income' ? amount : -amount;
        const nextBalance = Math.max(0, Math.round(prev.finance.availableBalance + delta));

        const event = createLifeEvent({
          domain: 'finance',
          eventType: type === 'income' ? 'finance_income' : 'finance_expense',
          clarityDelta: type === 'income' ? 2 : 0,
          pointsDelta: type === 'income' ? 5 : 0,
          causalTag: `${type === 'income' ? 'دخل' : 'مصروف'}: ${category} (${amount} ر.س)`,
          createdAt: now,
        });

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, type === 'income' ? 2 : 0),
          points: prev.points + (type === 'income' ? 5 : 0),
          finance: {
            ...prev.finance,
            availableBalance: nextBalance,
            transactions: [
              {
                id: createEventId('tx'),
                type,
                amount,
                category,
                createdAt: now,
              },
              ...prev.finance.transactions,
            ],
          },
          lifeEvents: [...prev.lifeEvents, event],
          updatedAt: now,
        };
      });
    },
    []
  );

  const handleUpdateFinanceSettings = useCallback(
    (emergencyReserve: number, hourlyEffortValue: number) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          finance: {
            ...prev.finance,
            emergencyReserve,
            hourlyEffortValue,
          },
          updatedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const handleAddWishlistItem = useCallback(
    (name: string, price: number, tier: WishlistTier) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const targetPoints = getDefaultTargetPointsForTier(tier, price);
        return {
          ...prev,
          wishlist: [
            ...prev.wishlist,
            {
              id: createEventId('wish'),
              name,
              price,
              currency: getPreferredCurrency(prev),
              targetPoints,
              tier,
              unlockedAt: null,
              createdAt: now,
            },
          ],
          updatedAt: now,
        };
      });
    },
    []
  );

  const handleAcquireWishlistItem = useCallback((itemId: string) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const target = prev.wishlist.find((w) => w.id === itemId);
      if (!target) return prev;

      const now = new Date().toISOString();
      const pointsCost = target.tier === 1 ? 0 : target.targetPoints;
      const nextPoints = Math.max(0, prev.points - pointsCost);
      const nextBalance = Math.max(0, prev.finance.availableBalance - target.price);

      const event = createLifeEvent({
        domain: 'finance',
        eventType: 'wishlist_acquired',
        clarityDelta: 5,
        pointsDelta: -pointsCost,
        causalTag: `فتح وشراء بضمير مرتاح: ${target.name}`,
        createdAt: now,
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 5),
        points: nextPoints,
        wishlist: prev.wishlist.filter((w) => w.id !== itemId),
        finance: {
          ...prev.finance,
          availableBalance: nextBalance,
          acquiredItems: [
            {
              id: target.id,
              name: target.name,
              price: target.price,
              currency: target.currency,
              tier: target.tier,
              acquiredAt: now,
            },
            ...prev.finance.acquiredItems,
          ],
        },
        lifeEvents: [...prev.lifeEvents, event],
        updatedAt: now,
      };
    });
  }, []);

  const handleLockInCoolingVault = useCallback((name: string, price: number) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const nowMs = Date.now();
      const createdAt = new Date(nowMs).toISOString();
      const expiresAt = new Date(nowMs + 48 * 3600_000).toISOString();

      const event = createLifeEvent({
        domain: 'finance',
        eventType: 'cooling_vault_locked',
        clarityDelta: 3,
        pointsDelta: 10,
        causalTag: `قفل تبريد 48 ساعة: ${name}`,
        createdAt,
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 3),
        points: prev.points + 10,
        finance: {
          ...prev.finance,
          coolingVault: [
            {
              id: createEventId('cool'),
              name,
              price,
              createdAt,
              expiresAt,
              status: 'cooling',
            },
            ...prev.finance.coolingVault,
          ],
        },
        lifeEvents: [...prev.lifeEvents, event],
        updatedAt: createdAt,
      };
    });
  }, []);

  const handleResolveCoolingItem = useCallback(
    (coolingId: string, decision: 'kept_blessing' | 'bought') => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const target = prev.finance.coolingVault.find((c) => c.id === coolingId);
        if (!target) return prev;

        const now = new Date().toISOString();
        const isBlessing = decision === 'kept_blessing';

        const event = createLifeEvent({
          domain: 'finance',
          eventType: isBlessing ? 'cooling_kept_blessing' : 'cooling_bought',
          clarityDelta: isBlessing ? 5 : 0,
          pointsDelta: isBlessing ? 15 : 0,
          causalTag: isBlessing
            ? `الاحتفاظ بالبركة بعد التبريد: ${target.name}`
            : `شراء واعٍ بعد التبريد: ${target.name}`,
          createdAt: now,
        });

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, isBlessing ? 5 : 0),
          points: prev.points + (isBlessing ? 15 : 0),
          finance: {
            ...prev.finance,
            availableBalance: isBlessing
              ? prev.finance.availableBalance
              : Math.max(0, prev.finance.availableBalance - target.price),
            coolingVault: prev.finance.coolingVault.map((c) =>
              c.id === coolingId ? { ...c, status: decision } : c
            ),
          },
          lifeEvents: [...prev.lifeEvents, event],
          updatedAt: now,
        };
      });
    },
    []
  );

  // ==========================================
  // V2 MODULE 1: Body Lab Handlers
  // ==========================================
  const handleLogWorkout = useCallback(
    (params: {
      split: WorkoutSplitId;
      muscles: MuscleGroupId[];
      rating: WorkoutRating;
      steps?: number;
      cardioMinutes?: number;
      exercises?: ExerciseSetEntry[];
    }) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const ratingMeta =
          WORKOUT_RATING_OPTIONS.find((r) => r.id === params.rating) ??
          WORKOUT_RATING_OPTIONS[0];

        const newWorkout: WorkoutLog = {
          id: createEventId('wrk'),
          split: params.split,
          muscles: params.muscles,
          rating: params.rating,
          steps: params.steps,
          cardioMinutes: params.cardioMinutes,
          exercises: params.exercises,
          source: 'manual',
          pointsAwarded: ratingMeta.points,
          createdAt: now,
        };

        const nextWorkouts = [newWorkout, ...prev.body.workouts];
        const gearEval = autoUnlockGear(
          nextWorkouts,
          prev.body.unlockedGearIds,
          prev.wishlist,
          getPreferredCurrency(prev)
        );

        const bodyEvent = createLifeEvent({
          domain: 'body',
          eventType: `workout_${params.rating}`,
          clarityDelta: ratingMeta.clarityDelta,
          pointsDelta: ratingMeta.points,
          causalTag: `مختبر الجسم: ${ratingMeta.label}`,
          createdAt: now,
        });

        pushRewardFeedback(ratingMeta.clarityDelta, ratingMeta.points);

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, ratingMeta.clarityDelta),
          points: prev.points + ratingMeta.points,
          wishlist: [...prev.wishlist, ...gearEval.injectedWishlistItems],
          body: {
            ...prev.body,
            preferredSplit: params.split,
            workouts: nextWorkouts,
            unlockedGearIds: [
              ...prev.body.unlockedGearIds,
              ...gearEval.newlyUnlockedIds,
            ],
            lastGearCelebrateAt:
              gearEval.newlyUnlockedIds.length > 0
                ? now
                : prev.body.lastGearCelebrateAt,
          },
          lifeEvents: [...prev.lifeEvents, bodyEvent],
          updatedAt: now,
        };
      });
    },
    [pushRewardFeedback]
  );

  const handleImportWorkouts = useCallback((imported: WorkoutLog[]) => {
    setMizanState((prev) => {
      if (!prev || imported.length === 0) return prev;
      const now = new Date().toISOString();
      const nextWorkouts = sortWorkoutsSafely([...imported, ...prev.body.workouts]);

      const gearEval = autoUnlockGear(
        nextWorkouts,
        prev.body.unlockedGearIds,
        prev.wishlist,
        getPreferredCurrency(prev)
      );

      const csvEvent = createLifeEvent({
        domain: 'body',
        eventType: 'workout_csv_imported',
        clarityDelta: 5,
        pointsDelta: 30,
        causalTag: `استيراد ${imported.length} جلسة تمرين (CSV)`,
        createdAt: now,
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 5),
        points: prev.points + 30,
        wishlist: [...prev.wishlist, ...gearEval.injectedWishlistItems],
        body: {
          ...prev.body,
          workouts: nextWorkouts,
          unlockedGearIds: [
            ...prev.body.unlockedGearIds,
            ...gearEval.newlyUnlockedIds,
          ],
        },
        lifeEvents: [...prev.lifeEvents, csvEvent],
        updatedAt: now,
      };
    });
  }, []);

  const handleMergeBackupV3 = useCallback(
    (
      backup: MizanAzmBackupV3
    ): { workoutsAdded: number; setsAdded: number; customAdded: number } => {
      const existing = mizanStateRef.current;
      const toBackupWorkout = (w: WorkoutLog): BackupWorkoutV3 => ({
        id: w.id,
        createdAt: w.createdAt,
        muscles: w.muscles,
        exercises: (w.exercises ?? []).map((ex) => ({
          exerciseId: ex.exerciseId,
          name: ex.name,
          sets: ex.sets,
          reps: ex.reps,
          weightKg: ex.weightKg,
          setDetails: ex.setDetails,
        })),
        totalVolumeKg: (w.exercises ?? []).reduce(
          (sum, ex) => sum + Math.max(0, ex.sets) * Math.max(0, ex.reps) * Math.max(0, ex.weightKg),
          0
        ),
        durationSec: w.durationSec,
        rpeAvg: w.rpeAvg,
      });

      const currentStore = {
        workouts: (existing?.body.workouts ?? []).map(toBackupWorkout),
        customExercises: existing?.body.customExercises ?? [],
        routines: [],
        measurements: [],
        prHistory: [],
        deloadHistory: existing?.body.deloadHistory ?? [],
      };
      const mergedRes = mergeBackupV3(currentStore, backup);
      const existingById = new Map((existing?.body.workouts ?? []).map((w) => [w.id, w]));

      const rebuiltWorkouts: WorkoutLog[] = sortWorkoutsSafely(
        mergedRes.merged.workouts.map((bw) => {
          const prevW = existingById.get(bw.id);
          if (prevW) return prevW;
          return {
            id: bw.id,
            split: 'custom',
            muscles: bw.muscles.length > 0 ? bw.muscles : ['chest'],
            rating: 'full',
            exercises: bw.exercises.map((ex) => ({
              exerciseId: ex.exerciseId,
              name: ex.name,
              sets: ex.sets,
              reps: ex.reps,
              weightKg: ex.weightKg,
              setDetails: ex.setDetails,
            })),
            durationSec: bw.durationSec,
            rpeAvg: bw.rpeAvg,
            source: 'csv',
            pointsAwarded: 0, // Full backup restore merges history without duplicating reward points
            createdAt: bw.createdAt,
          };
        })
      );

      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        return {
          ...prev,
          body: {
            ...prev.body,
            workouts: rebuiltWorkouts,
            customExercises: mergedRes.merged.customExercises,
            deloadHistory: mergedRes.merged.deloadHistory,
            lastFullSyncMeta: {
              at: now,
              summary: `تم دمج ${mergedRes.addedCounts.workouts} جلسة (${mergedRes.addedCounts.sets} مجموعة)`,
            },
          },
          updatedAt: now,
        };
      });

      hapticsService.success();
      return {
        workoutsAdded: mergedRes.addedCounts.workouts,
        setsAdded: mergedRes.addedCounts.sets,
        customAdded: mergedRes.addedCounts.customExercises,
      };
    },
    []
  );

  const handleAcceptDeload = useCallback((reasons: string[]) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      const rec = {
        id: createEventId('deload'),
        appliedAt: new Date(now).toISOString(),
        endsAt: new Date(now + 7 * 24 * 3600_000).toISOString(),
        reasons,
      };
      return {
        ...prev,
        body: {
          ...prev.body,
          deloadHistory: [rec, ...(prev.body.deloadHistory ?? [])].slice(0, 20),
          deloadDismissedUntil: null,
        },
        updatedAt: new Date(now).toISOString(),
      };
    });
    hapticsService.success();
  }, []);

  const handleDismissDeload = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const until = new Date(Date.now() + 7 * 24 * 3600_000).toISOString();
      return {
        ...prev,
        body: {
          ...prev.body,
          deloadDismissedUntil: until,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleToggleAiProgramConsent = useCallback((consent: boolean) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        body: {
          ...prev.body,
          aiProgramConsent: consent,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleSaveActiveProgram = useCallback((plan: TrainingProgramPlan | null) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        body: {
          ...prev.body,
          activeProgram: plan,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleLogSleepHours = useCallback((hours: number) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const dateKey = isoToLocalDateKey(now);
      const filtered = prev.body.sleepLogs.filter((s) => s.dateKey !== dateKey);

      const sleepEvent = createLifeEvent({
        domain: 'health',
        eventType: hours < 6 ? 'low_sleep_logged' : 'healthy_sleep_logged',
        clarityDelta: hours >= 7 ? 4 : -2,
        pointsDelta: hours >= 7 ? 15 : 0,
        causalTag: `تسجيل النوم: ${hours} ساعات`,
        createdAt: now,
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, hours >= 7 ? 4 : -2),
        points: prev.points + (hours >= 7 ? 15 : 0),
        body: {
          ...prev.body,
          sleepLogs: [{ dateKey, hours, loggedAt: now }, ...filtered],
        },
        lifeEvents: [...prev.lifeEvents, sleepEvent],
        updatedAt: now,
      };
    });
  }, []);

  const handleToggleHydration = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const dateKey = isoToLocalDateKey(now);
      const existing = prev.body.hydrationLogs.find((h) => h.dateKey === dateKey);
      if (existing?.completed) return prev;

      const filtered = prev.body.hydrationLogs.filter((h) => h.dateKey !== dateKey);
      const hydEvent = createLifeEvent({
        domain: 'body',
        eventType: 'hydration_nutrition_done',
        clarityDelta: 4,
        pointsDelta: 30,
        causalTag: 'الماء والتغذية البروتينية اليومية',
        createdAt: now,
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 4),
        points: prev.points + 30,
        body: {
          ...prev.body,
          hydrationLogs: [{ dateKey, completed: true, loggedAt: now }, ...filtered],
        },
        lifeEvents: [...prev.lifeEvents, hydEvent],
        updatedAt: now,
      };
    });
  }, []);

  const handleLogNutrition = useCallback(
    (waterLiters?: number, proteinGrams?: number, calories?: number) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const dateKey = isoToLocalDateKey(now);
        const existingLogs = prev.body.nutritionLogs ?? [];
        const existing = existingLogs.find((n) => n.dateKey === dateKey);
        const nextEntry = {
          dateKey,
          waterLiters: Number(
            ((existing?.waterLiters ?? 0) + (waterLiters ?? 0)).toFixed(2)
          ),
          proteinGrams: Math.round((existing?.proteinGrams ?? 0) + (proteinGrams ?? 0)),
          calories:
            typeof calories === 'number'
              ? Math.round((existing?.calories ?? 0) + calories)
              : existing?.calories,
        };
        const filteredHyd = prev.body.hydrationLogs.filter((h) => h.dateKey !== dateKey);
        const hydDone = nextEntry.waterLiters >= 1.5 || nextEntry.proteinGrams >= 60;
        const nutEvent = createLifeEvent({
          domain: 'body',
          eventType: 'nutrition_logged',
          clarityDelta: 2,
          pointsDelta: 15,
          causalTag: `تغذية: ${nextEntry.waterLiters}ل ماء · ${nextEntry.proteinGrams}غ بروتين`,
          createdAt: now,
        });
        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, 2),
          points: prev.points + 15,
          body: {
            ...prev.body,
            nutritionLogs: [
              nextEntry,
              ...existingLogs.filter((n) => n.dateKey !== dateKey),
            ].slice(0, 30),
            hydrationLogs: hydDone
              ? [{ dateKey, completed: true, loggedAt: now }, ...filteredHyd]
              : prev.body.hydrationLogs,
          },
          lifeEvents: [...prev.lifeEvents, nutEvent],
          updatedAt: now,
        };
      });
    },
    []
  );

  const handleLogGrooming = useCallback((kind: 'haircut' | 'beard' | 'jumuah') => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const dateKey = isoToLocalDateKey(now);
      const label =
        kind === 'haircut'
          ? 'حلاقة وتنسيق الشعر'
          : kind === 'beard'
            ? 'تهذيب اللحية والعناية'
            : 'سنن الجمعة والنظافة';
      const ev = createLifeEvent({
        domain: 'wardrobe',
        eventType: `grooming_${kind}`,
        clarityDelta: 2,
        pointsDelta: 15,
        causalTag: label,
        createdAt: now,
      });
      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 2),
        points: prev.points + 15,
        wardrobe: {
          ...prev.wardrobe,
          lastHaircutAt: kind === 'haircut' ? now : prev.wardrobe.lastHaircutAt,
          lastBeardTrimAt: kind === 'beard' ? now : prev.wardrobe.lastBeardTrimAt,
          jumuahPrepDateKey: kind === 'jumuah' ? dateKey : prev.wardrobe.jumuahPrepDateKey,
        },
        lifeEvents: [...prev.lifeEvents, ev],
        updatedAt: now,
      };
    });
  }, []);

  const handleAdjustQada = useCallback((delta: number) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const nextCount = Math.max(0, (prev.spirit.qadaCount ?? 0) + delta);
      return {
        ...prev,
        spirit: {
          ...prev.spirit,
          qadaCount: nextCount,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  // ==========================================
  // V2 MODULE 2: Reverse Goal GPS & Focus
  // ==========================================
  const handleUpdatePyramid = useCallback((pyramid: GoalPyramid) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        focus: {
          ...prev.focus,
          pyramid,
          activeSession: {
            ...prev.focus.activeSession,
            linkedWeeklyGoal: pyramid.week,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleStartFocusBlock = useCallback(() => {
    void notificationService.requestPermission();
    setMizanState((prev) => {
      if (!prev) return prev;
      const nowMs = Date.now();
      const startedAt = new Date(nowMs).toISOString();
      const endsAt = new Date(nowMs + 50 * 60_000).toISOString();
      return {
        ...prev,
        focus: {
          ...prev.focus,
          activeSession: {
            active: true,
            awaitingDeliverable: false,
            startedAt,
            endsAt,
            linkedWeeklyGoal: prev.focus.pyramid.week,
            durationMinutes: 50,
          },
        },
        updatedAt: startedAt,
      };
    });
  }, []);

  const handleCancelFocusBlock = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        focus: {
          ...prev.focus,
          activeSession: {
            ...prev.focus.activeSession,
            active: false,
            awaitingDeliverable: false,
            startedAt: null,
            endsAt: null,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleSubmitDeliverable = useCallback(
    (deliverable: string) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const pointsAwarded = 45;
        const clarityDelta = 7;

        const focusEvent = createLifeEvent({
          domain: 'focus',
          eventType: 'deep_work_verified',
          clarityDelta,
          pointsDelta: pointsAwarded,
          causalTag: `إنجاز 50د: ${deliverable}`,
          createdAt: now,
        });

        pushRewardFeedback(clarityDelta, pointsAwarded);

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, clarityDelta),
          points: prev.points + pointsAwarded,
          focus: {
            ...prev.focus,
            activeSession: {
              ...prev.focus.activeSession,
              active: false,
              awaitingDeliverable: false,
              startedAt: null,
              endsAt: null,
            },
            completedBlocks: [
              {
                id: createEventId('foc'),
                linkedWeeklyGoal: prev.focus.pyramid.week,
                deliverable,
                pointsAwarded,
                completedAt: now,
              },
              ...prev.focus.completedBlocks,
            ],
          },
          lifeEvents: [...prev.lifeEvents, focusEvent],
          updatedAt: now,
        };
      });
    },
    [pushRewardFeedback]
  );

  // ==========================================
  // V2 MODULE 3: Health & Ghost Camera Handlers
  // ==========================================
  const handleToggleHidePhotos = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        health: {
          ...prev.health,
          hidePhotosByDefault: !prev.health.hidePhotosByDefault,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleSaveGhostPhoto = useCallback(
    (category: GhostPhotoCategory, dataUrl: string) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const hasBaseline = prev.health.photos.some(
          (p) => p.category === category && p.isBaseline
        );

        const event = createLifeEvent({
          domain: 'health',
          eventType: 'ghost_camera_checkin',
          clarityDelta: 3,
          pointsDelta: 20,
          causalTag: `توثيق كاميرا الشبح (${category})`,
          createdAt: now,
        });

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, 3),
          points: prev.points + 20,
          health: {
            ...prev.health,
            photos: [
              ...prev.health.photos,
              {
                id: createEventId('gh'),
                category,
                dataUrl,
                isBaseline: !hasBaseline,
                createdAt: now,
              },
            ],
          },
          lifeEvents: [...prev.lifeEvents, event],
          updatedAt: now,
        };
      });
    },
    []
  );

  const handleDeleteGhostPhoto = useCallback((photoId: string) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        health: {
          ...prev.health,
          photos: prev.health.photos.filter((p) => p.id !== photoId),
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleToggleContextFlag = useCallback((flag: HealthContextFlag) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const exists = prev.health.dailyContextFlags.includes(flag);
      return {
        ...prev,
        health: {
          ...prev.health,
          dailyContextFlags: exists
            ? prev.health.dailyContextFlags.filter((f) => f !== flag)
            : [...prev.health.dailyContextFlags, flag],
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleLogSymptom = useCallback((symptom: HealthSymptomId) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const nextSymptoms = [
        ...prev.health.symptoms,
        {
          id: createEventId('sym'),
          symptom,
          contextFlags: prev.health.dailyContextFlags,
          createdAt: now,
        },
      ];

      const escalation = evaluateHabitEscalation(
        prev.health.habits,
        nextSymptoms,
        prev.wishlist,
        getPreferredCurrency(prev)
      );

      const symEvent = createLifeEvent({
        domain: 'health',
        eventType: `symptom_${symptom}`,
        clarityDelta: 0,
        pointsDelta: 5,
        causalTag: `تشخيص صحي: ${SYMPTOM_META[symptom].label}`,
        createdAt: now,
      });

      return {
        ...prev,
        points: prev.points + 5,
        wishlist: [...prev.wishlist, ...escalation.injectedTier1Items],
        health: {
          ...prev.health,
          symptoms: nextSymptoms,
          habits: escalation.updatedHabits,
        },
        lifeEvents: [...prev.lifeEvents, symEvent],
        updatedAt: now,
      };
    });
  }, []);

  const handleCompleteHabit = useCallback((habitId: string) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const dateKey = isoToLocalDateKey(now);
      const target = prev.health.habits.find((h) => h.id === habitId);
      if (!target || target.lastCompletedDate === dateKey) return prev;

      const updatedHabits = prev.health.habits.map((h) =>
        h.id === habitId
          ? {
              ...h,
              completedCount: h.completedCount + 1,
              lastCompletedDate: dateKey,
            }
          : h
      );

      const habEvent = createLifeEvent({
        domain: 'health',
        eventType: 'health_habit_completed',
        clarityDelta: 3,
        pointsDelta: 15,
        causalTag: `عادة صحية: ${target.title}`,
        createdAt: now,
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 3),
        points: prev.points + 15,
        health: {
          ...prev.health,
          habits: updatedHabits,
        },
        lifeEvents: [...prev.lifeEvents, habEvent],
        updatedAt: now,
      };
    });
  }, []);

  const handleSkipHabit = useCallback((habitId: string) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const updatedBeforeEval = prev.health.habits.map((h) =>
        h.id === habitId ? { ...h, skipCount: h.skipCount + 1 } : h
      );

      const escalation = evaluateHabitEscalation(
        updatedBeforeEval,
        prev.health.symptoms,
        prev.wishlist,
        getPreferredCurrency(prev)
      );

      return {
        ...prev,
        wishlist: [...prev.wishlist, ...escalation.injectedTier1Items],
        health: {
          ...prev.health,
          habits: escalation.updatedHabits,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  // ==========================================
  // V3 PLUG-INS: Wardrobe & Scent + Smart Garage
  // ==========================================
  const handleToggleModule = useCallback((moduleKey: keyof EnabledModules) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        enabledModules: {
          ...prev.enabledModules,
          [moduleKey]: !prev.enabledModules[moduleKey],
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleRefreshWeather = useCallback(async () => {
    const loc = mizanState?.spirit.location;
    if (!loc) return;
    const weather = await fetchOpenMeteoWeather(loc.latitude, loc.longitude);
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        wardrobe: {
          ...prev.wardrobe,
          weather,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, [mizanState?.spirit.location]);

  // Silently refresh weather on mount if wardrobe enabled & stale (> 60 min)
  const weatherBootRef = useRef(false);
  useEffect(() => {
    const crashed = markSessionAlive();
    const handleUnload = () => markSessionCleanExit();
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, []);

  useEffect(() => {
    if (!mizanState || !mizanState.onboarded) return;
    const prevPred = loadLocalChurnPrediction();
    const todayKey = localDateKey();
    const completedToday = mizanState.focus.completedBlocks.filter(
      (b) => isoToLocalDateKey(b.completedAt) === todayKey
    ).length;
    const missedToday = Object.values(
      mizanState.spirit.dailyLogs[todayKey]?.records ?? {}
    ).filter((r) => r?.quality === 'missed').length;
    const prob = computeTomorrowProb({
      previousRecordDate: mizanState.updatedAt ? isoToLocalDateKey(mizanState.updatedAt) : null,
      streak: mizanState.spirit.consecutiveAnchorDays,
      numSessionsCompletedToday: completedToday + mizanState.anchors.filter((a) => a.completed).length,
      numChallengesIncorrect: missedToday,
      crashedSinceLastOpen: prevPred ? false : markSessionAlive(),
      lastActiveTimestamp: mizanState.updatedAt ? new Date(mizanState.updatedAt).getTime() : Date.now(),
    });
    const prediction = {
      latestTomorrowProb: prob,
      riskBand: prob >= 0.7 ? ('low' as const) : prob >= 0.4 ? ('medium' as const) : ('high' as const),
      daysSinceLastRecord: 0,
      openSource: detectOpenSource(),
      computedAt: new Date().toISOString(),
    };
    saveLocalChurnPrediction(prediction);
    void syncAnonymizedRetention(prediction);
  }, [mizanState]);

  useEffect(() => {
    if (
      !weatherBootRef.current &&
      mizanState?.onboarded &&
      mizanState.enabledModules.wardrobe
    ) {
      weatherBootRef.current = true;
      const ageMs = Date.now() - new Date(mizanState.wardrobe.weather.fetchedAt).getTime();
      if (!Number.isFinite(ageMs) || ageMs > 60 * 60_000 || mizanState.wardrobe.weather.source === 'offline_fallback') {
        void handleRefreshWeather();
      }
    }
  }, [
    mizanState?.onboarded,
    mizanState?.enabledModules.wardrobe,
    mizanState?.wardrobe.weather.fetchedAt,
    mizanState?.wardrobe.weather.source,
    handleRefreshWeather,
  ]);

  const handleSelectOccasion = useCallback((occasion: WardrobeOccasion) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        wardrobe: {
          ...prev.wardrobe,
          selectedOccasion: occasion,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleAcceptOutfit = useCallback(
    (clothingIds: string[], scentId: string | null) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const chosenSet = new Set(clothingIds);
        const clarityDelta = 2;
        const pointsDelta = 10;

        const wardrobeEvent = createLifeEvent({
          domain: 'wardrobe',
          eventType: 'outfit_accepted',
          clarityDelta,
          pointsDelta,
          causalTag: 'اعتماد إطلالة اليوم وتدوير الخزانة',
          createdAt: now,
        });

        pushRewardFeedback(clarityDelta, pointsDelta);

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, clarityDelta),
          points: prev.points + pointsDelta,
          wardrobe: {
            ...prev.wardrobe,
            items: prev.wardrobe.items.map((item) =>
              chosenSet.has(item.id)
                ? { ...item, wearCount: item.wearCount + 1, inLaundry: true }
                : item
            ),
            scents: prev.wardrobe.scents.map((scent) =>
              scent.id === scentId
                ? { ...scent, wearCount: scent.wearCount + 1 }
                : scent
            ),
            lastOutfitAcceptedAt: now,
          },
          lifeEvents: [...prev.lifeEvents, wardrobeEvent],
          updatedAt: now,
        };
      });
    },
    [pushRewardFeedback]
  );

  const handleToggleItemLaundry = useCallback((itemId: string) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        wardrobe: {
          ...prev.wardrobe,
          items: prev.wardrobe.items.map((item) =>
            item.id === itemId ? { ...item, inLaundry: !item.inLaundry } : item
          ),
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleWashAllLaundry = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const washEvent = createLifeEvent({
        domain: 'wardrobe',
        eventType: 'laundry_cycled',
        clarityDelta: 1,
        pointsDelta: 5,
        causalTag: 'إتمام دورة الغسيل وترتيب الخزانة',
        createdAt: now,
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 1),
        points: prev.points + 5,
        wardrobe: {
          ...prev.wardrobe,
          items: prev.wardrobe.items.map((item) => ({ ...item, inLaundry: false })),
        },
        lifeEvents: [...prev.lifeEvents, washEvent],
        updatedAt: now,
      };
    });
  }, []);

  const handleAddClothingItem = useCallback(
    (item: {
      name: string;
      category: ClothingCategory;
      color: string;
      formality: ClothingFormality;
      season: SeasonTag;
      price: number;
      photoDataUrl?: string;
    }) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const addEvent = createLifeEvent({
          domain: 'wardrobe',
          eventType: 'clothing_added',
          clarityDelta: 1,
          pointsDelta: 5,
          causalTag: `إضافة للخزانة: ${item.name}`,
          createdAt: now,
        });

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, 1),
          points: prev.points + 5,
          wardrobe: {
            ...prev.wardrobe,
            items: [
              {
                id: createEventId('wd'),
                name: item.name,
                category: item.category,
                color: item.color,
                formality: item.formality,
                season: item.season,
                price: item.price,
                wearCount: 0,
                inLaundry: false,
                photoDataUrl: item.photoDataUrl,
                createdAt: now,
              },
              ...prev.wardrobe.items,
            ],
          },
          lifeEvents: [...prev.lifeEvents, addEvent],
          updatedAt: now,
        };
      });
    },
    []
  );

  const handleAddScentItem = useCallback((name: string, vibe: ScentVibe) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const scentEvent = createLifeEvent({
        domain: 'wardrobe',
        eventType: 'scent_added',
        clarityDelta: 0,
        pointsDelta: 5,
        causalTag: `إضافة عطر: ${name}`,
        createdAt: now,
      });

      return {
        ...prev,
        points: prev.points + 5,
        wardrobe: {
          ...prev.wardrobe,
          scents: [
            {
              id: createEventId('sc'),
              name,
              vibe,
              wearCount: 0,
              createdAt: now,
            },
            ...prev.wardrobe.scents,
          ],
        },
        lifeEvents: [...prev.lifeEvents, scentEvent],
        updatedAt: now,
      };
    });
  }, []);

  const handleUpdateVehicleProfile = useCallback((type: VehicleType, name: string) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        garage: {
          ...prev.garage,
          vehicle: {
            ...prev.garage.vehicle,
            type,
            name,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleUpdateOdometer = useCallback((odometerKm: number) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const odoEvent = createLifeEvent({
        domain: 'garage',
        eventType: 'odometer_updated',
        clarityDelta: 1,
        pointsDelta: 5,
        causalTag: `تحديث عداد المركبة: ${odometerKm.toLocaleString('en-US')} كم`,
        createdAt: now,
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 1),
        points: prev.points + 5,
        garage: {
          ...prev.garage,
          vehicle: {
            ...prev.garage.vehicle,
            odometerKm,
          },
          logs: [
            {
              id: createEventId('gar'),
              kind: 'odometer',
              odometerKm,
              note: 'تحديث قراءة العداد',
              createdAt: now,
            },
            ...prev.garage.logs,
          ],
        },
        lifeEvents: [...prev.lifeEvents, odoEvent],
        updatedAt: now,
      };
    });
  }, []);

  const handleLogGarageExpense = useCallback(
    (kind: 'fuel' | 'maintenance', amount: number, note: string) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const garageEvent = createLifeEvent({
          domain: 'garage',
          eventType: kind === 'fuel' ? 'garage_fuel_logged' : 'garage_maintenance_logged',
          clarityDelta: 1,
          pointsDelta: 5,
          causalTag: `${kind === 'fuel' ? 'وقود' : 'صيانة'}: ${note} (${amount} ${getPreferredCurrency(prev)})`,
          createdAt: now,
        });

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, 1),
          points: prev.points + 5,
          finance: {
            ...prev.finance,
            availableBalance: Math.max(0, prev.finance.availableBalance - amount),
            transactions: [
              {
                id: createEventId('tx_gar'),
                type: 'expense',
                amount,
                category: kind === 'fuel' ? 'وقود المركبة' : 'صيانة المركبة',
                createdAt: now,
              },
              ...prev.finance.transactions,
            ],
          },
          garage: {
            ...prev.garage,
            logs: [
              {
                id: createEventId('gar'),
                kind,
                amount,
                odometerKm: prev.garage.vehicle.odometerKm,
                note,
                createdAt: now,
              },
              ...prev.garage.logs,
            ],
          },
          lifeEvents: [...prev.lifeEvents, garageEvent],
          updatedAt: now,
        };
      });
    },
    []
  );

  const handleCompleteVehicleService = useCallback(
    (taskKey: ServiceTaskKey) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const target = prev.garage.vehicle.intervals.find((i) => i.key === taskKey);
        if (!target) return prev;

        const clarityDelta = 4;
        const pointsDelta = 25;

        const serviceEvent = createLifeEvent({
          domain: 'garage',
          eventType: 'vehicle_service_completed',
          clarityDelta,
          pointsDelta,
          causalTag: `إتمام صيانة: ${target.label}`,
          createdAt: now,
        });

        pushRewardFeedback(clarityDelta, pointsDelta);

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, clarityDelta),
          points: prev.points + pointsDelta,
          garage: {
            ...prev.garage,
            vehicle: {
              ...prev.garage.vehicle,
              intervals: prev.garage.vehicle.intervals.map((i) =>
                i.key === taskKey
                  ? { ...i, lastServiceKm: prev.garage.vehicle.odometerKm }
                  : i
              ),
            },
            logs: [
              {
                id: createEventId('gar'),
                kind: 'maintenance',
                amount: target.estimatedCost,
                odometerKm: prev.garage.vehicle.odometerKm,
                note: `إتمام صيانة: ${target.label}`,
                createdAt: now,
              },
              ...prev.garage.logs,
            ],
          },
          lifeEvents: [...prev.lifeEvents, serviceEvent],
          updatedAt: now,
        };
      });
    },
    [pushRewardFeedback]
  );

  const handleAddMaintenanceToTier1 = useCallback(
    (label: string, estimatedCost: number) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const wishName = `صيانة: ${label}`;
        if (prev.wishlist.some((w) => w.name === wishName)) return prev;

        const gateEvent = createLifeEvent({
          domain: 'garage',
          eventType: 'maintenance_tier1_prioritized',
          clarityDelta: 2,
          pointsDelta: 10,
          causalTag: `تقديم صيانة المركبة إلى المستوى 1: ${label}`,
          createdAt: now,
        });

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, 2),
          points: prev.points + 10,
          wishlist: [
            {
              id: createEventId('wish_gar'),
              name: wishName,
              price: estimatedCost,
              currency: getPreferredCurrency(prev),
              targetPoints: 0,
              tier: 1,
              unlockedAt: now,
              createdAt: now,
            },
            ...prev.wishlist,
          ],
          lifeEvents: [...prev.lifeEvents, gateEvent],
          updatedAt: now,
        };
      });
    },
    []
  );

  const handleSeedDemoWardrobe = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const demo = createDemoWardrobeData(now);
      const seedEvent = createLifeEvent({
        domain: 'wardrobe',
        eventType: 'wardrobe_demo_seeded',
        clarityDelta: 3,
        pointsDelta: 20,
        causalTag: 'تفعيل خزانة وعطور تجريبية',
        createdAt: now,
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 3),
        points: prev.points + 20,
        enabledModules: {
          ...prev.enabledModules,
          wardrobe: true,
        },
        wardrobe: {
          ...prev.wardrobe,
          items: demo.items,
          scents: demo.scents,
        },
        lifeEvents: [...prev.lifeEvents, seedEvent],
        updatedAt: now,
      };
    });
  }, []);

  const handleSeedDemoGarage = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const demoGarage = createDemoGarageState(now);
      const seedEvent = createLifeEvent({
        domain: 'garage',
        eventType: 'garage_demo_seeded',
        clarityDelta: 2,
        pointsDelta: 15,
        causalTag: 'إضافة مركبة تجريبية واختبار بوابة الصيانة',
        createdAt: now,
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 2),
        points: prev.points + 15,
        enabledModules: {
          ...prev.enabledModules,
          garage: true,
        },
        garage: demoGarage,
        lifeEvents: [...prev.lifeEvents, seedEvent],
        updatedAt: now,
      };
    });
  }, []);

  // ==========================================
  // V4 MODULES: Quran & Hifz, Seasons, Diagnosis
  // ==========================================
  const handleChangeTrackMode = useCallback((trackMode: QuranTrackMode) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        quran: {
          ...prev.quran,
          trackMode,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleChangeDailyTarget = useCallback((pages: number) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        quran: {
          ...prev.quran,
          dailyPagesTarget: Math.max(1, pages),
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleLogQuranPages = useCallback(
    (pagesDelta: number) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const todayKey = isoToLocalDateKey(now);
        const basePages =
          prev.quran.lastReadDateKey === todayKey ? prev.quran.pagesReadToday : 0;
        const nextPages = basePages + Math.max(1, pagesDelta);
        const clarityDelta = 4;
        const pointsDelta = 15;

        const quranEvent = createLifeEvent({
          domain: 'spirit',
          eventType: 'quran_wird_logged',
          clarityDelta,
          pointsDelta,
          causalTag: `ورد القرآن اليومي (+${pagesDelta} صفحة)`,
          createdAt: now,
        });

        pushRewardFeedback(clarityDelta, pointsDelta);

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, clarityDelta),
          points: prev.points + pointsDelta,
          quran: {
            ...prev.quran,
            pagesReadToday: nextPages,
            lastReadDateKey: todayKey,
          },
          lifeEvents: [...prev.lifeEvents, quranEvent],
          updatedAt: now,
        };
      });
    },
    [pushRewardFeedback]
  );

  const handleAddMemorizedUnit = useCallback(
    (surahId: number, surahName: string, ayahRange: string) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const addEvent = createLifeEvent({
          domain: 'spirit',
          eventType: 'hifz_unit_added',
          clarityDelta: 2,
          pointsDelta: 10,
          causalTag: `إضافة مقطع حفظ: ${surahName} (${ayahRange})`,
          createdAt: now,
        });

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, 2),
          points: prev.points + 10,
          quran: {
            ...prev.quran,
            memorizedUnits: [
              {
                id: createEventId('hifz'),
                surahId,
                surahName,
                ayahRange,
                ease: 'medium',
                intervalDays: 1,
                repetitionCount: 0,
                lastReviewedAt: now,
                nextReviewAt: now,
                createdAt: now,
              },
              ...prev.quran.memorizedUnits,
            ],
          },
          lifeEvents: [...prev.lifeEvents, addEvent],
          updatedAt: now,
        };
      });
    },
    []
  );

  const handleReviewMemorizedUnit = useCallback(
    (unitId: string, ease: QuranEaseRating) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const nowDate = new Date();
        const now = nowDate.toISOString();
        const target = prev.quran.memorizedUnits.find((u) => u.id === unitId);
        if (!target) return prev;

        const clarityDelta = 3;
        const pointsDelta = ease === 'easy' ? 20 : 15;

        const reviewEvent = createLifeEvent({
          domain: 'spirit',
          eventType: `hifz_review_${ease}`,
          clarityDelta,
          pointsDelta,
          causalTag: `مراجعة ${target.surahName} (${QURAN_EASE_LABELS[ease]})`,
          createdAt: now,
        });

        pushRewardFeedback(clarityDelta, pointsDelta);

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, clarityDelta),
          points: prev.points + pointsDelta,
          quran: {
            ...prev.quran,
            completedReviewsCount: prev.quran.completedReviewsCount + 1,
            memorizedUnits: prev.quran.memorizedUnits.map((u) =>
              u.id === unitId ? scheduleNextReview(u, ease, nowDate) : u
            ),
          },
          lifeEvents: [...prev.lifeEvents, reviewEvent],
          updatedAt: now,
        };
      });
    },
    [pushRewardFeedback]
  );

  const handleFetchQuranClip = useCallback(async (surahId: number) => {
    const clip = await fetchQuranRecitationClip(surahId);
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        quran: {
          ...prev.quran,
          cachedClip: clip,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleCompleteRecitationListening = useCallback(
    (surahName: string) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        const clarityDelta = 2;
        const pointsDelta = 10;

        const listenEvent = createLifeEvent({
          domain: 'spirit',
          eventType: 'quran_recitation_listened',
          clarityDelta,
          pointsDelta,
          causalTag: `استماع وتدبّر: سورة ${surahName}`,
          createdAt: now,
        });

        pushRewardFeedback(clarityDelta, pointsDelta);

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, clarityDelta),
          points: prev.points + pointsDelta,
          lifeEvents: [...prev.lifeEvents, listenEvent],
          updatedAt: now,
        };
      });
    },
    [pushRewardFeedback]
  );

  const handleSelectSeason = useCallback((activeSeason: SeasonId) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const seasonEvent = createLifeEvent({
        domain: 'system',
        eventType: 'season_switched',
        clarityDelta: 1,
        pointsDelta: 0,
        causalTag: `تفعيل ${SEASON_PROFILES[activeSeason].title}`,
        createdAt: now,
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 1),
        season: {
          ...prev.season,
          activeSeason,
          updatedAt: now,
        },
        lifeEvents: [...prev.lifeEvents, seasonEvent],
        updatedAt: now,
      };
    });
  }, []);

  const handleSelectBodySeasonFocus = useCallback((bodySeasonFocus: BodySeasonFocus) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      return {
        ...prev,
        season: {
          ...prev.season,
          bodySeasonFocus,
          updatedAt: now,
        },
        updatedAt: now,
      };
    });
  }, []);

  const handleRefreshWeeklyDiagnosis = useCallback(async () => {
    if (!mizanState) return;
    const report = await requestWeeklyDiagnosisWithOptionalAi(
      mizanState.lifeEvents,
      mizanState.profile?.name || 'صديقي',
      SEASON_PROFILES[mizanState.season.activeSeason].title
    );
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        weeklyDiagnosis: report,
        updatedAt: new Date().toISOString(),
      };
    });
  }, [mizanState]);

  const handleSeedSevenDayMixedEvents = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const nowDate = new Date();
      const now = nowDate.toISOString();
      const seeded = createSevenDayMixedSeedEvents(nowDate);
      const mergedEvents = [...prev.lifeEvents, ...seeded];
      const diagnosis = generateLocalWeeklyDiagnosis(mergedEvents, nowDate);

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 8),
        points: prev.points + 75,
        lifeEvents: mergedEvents,
        weeklyDiagnosis: diagnosis,
        updatedAt: now,
      };
    });
  }, []);

  const handleCyclePreviewSeason = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const order: SeasonId[] = ['ramadan', 'exams', 'bulk_cut', 'default'];
      const currentIdx = order.indexOf(prev.season.activeSeason);
      const nextSeason = order[(currentIdx + 1) % order.length];
      const now = new Date().toISOString();
      return {
        ...prev,
        season: {
          ...prev.season,
          activeSeason: nextSeason,
          updatedAt: now,
        },
        updatedAt: now,
      };
    });
  }, []);

  const handleToggleWidgetEnabled = useCallback((widgetId: WidgetId) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const currentPinned = prev.widgets?.pinnedIds ?? ['next_prayer', 'focus_timer'];
      const currentEnabled = prev.widgets?.enabledIds ?? currentPinned;
      const exists = currentEnabled.includes(widgetId);
      const nextEnabled = exists
        ? currentEnabled.filter((id) => id !== widgetId)
        : [...currentEnabled, widgetId];
      const nextPinned = exists
        ? currentPinned.filter((id) => id !== widgetId)
        : currentPinned;
      return {
        ...prev,
        widgets: {
          enabledIds: nextEnabled,
          pinnedIds: nextPinned,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleToggleWidgetPin = useCallback((widgetId: WidgetId) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const currentPinned = prev.widgets?.pinnedIds ?? ['next_prayer', 'focus_timer'];
      const currentEnabled = prev.widgets?.enabledIds ?? currentPinned;
      const isPinned = currentPinned.includes(widgetId);
      let nextPinned: WidgetId[];
      let nextEnabled: WidgetId[] = currentEnabled;

      if (isPinned) {
        nextPinned = currentPinned.filter((id) => id !== widgetId);
      } else {
        if (currentPinned.length >= MAX_PINNED_WIDGETS) return prev;
        nextPinned = [...currentPinned, widgetId];
        if (!currentEnabled.includes(widgetId)) {
          nextEnabled = [...currentEnabled, widgetId];
        }
      }

      return {
        ...prev,
        widgets: {
          enabledIds: nextEnabled,
          pinnedIds: nextPinned,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  // ==========================================
  // Design & V1/V2/V3/V4 Test Lab Handlers
  // ==========================================
  const handleUpdateClarity = useCallback((clarity: number) => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        clarity: clampClarity(clarity),
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleSwitchMode = useCallback((mode: UserMode) => {
    setMizanState((prev) => {
      if (!prev || !prev.profile) return prev;
      const nextAnchors = generateStarterAnchorsForMode(
        mode,
        prev.profile.primaryDrives,
        prev.profile.sleepQuality
      );
      return {
        ...prev,
        profile: {
          ...prev.profile,
          mode,
        },
        anchors: nextAnchors,
        spirit: {
          ...prev.spirit,
          activePrayerCount: mode === 'silentRebuild' ? 1 : 5,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleSimulateSevenDayStreak = useCallback(() => {
    setMizanState((prev) => {
      if (!prev || !prev.profile) return prev;
      const nextAnchors = generateStarterAnchorsForMode(
        'silentRebuild',
        prev.profile.primaryDrives,
        prev.profile.sleepQuality
      );
      return {
        ...prev,
        profile: {
          ...prev.profile,
          mode: 'silentRebuild',
        },
        anchors: nextAnchors,
        spirit: {
          ...prev.spirit,
          activePrayerCount: 1,
          consecutiveAnchorDays: 7,
          escalationPromptDismissedAtStreak: 0,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleAccelerateTimers = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const soonIso = new Date(Date.now() + 3000).toISOString();
      return {
        ...prev,
        shield: {
          ...prev.shield,
          covenant: prev.shield.covenant.active
            ? { ...prev.shield.covenant, endsAt: soonIso }
            : prev.shield.covenant,
        },
        focus: {
          ...prev.focus,
          activeSession: prev.focus.activeSession.active
            ? { ...prev.focus.activeSession, endsAt: soonIso }
            : prev.focus.activeSession,
        },
        finance: {
          ...prev.finance,
          coolingVault: prev.finance.coolingVault.map((c) =>
            c.status === 'cooling' ? { ...c, expiresAt: soonIso } : c
          ),
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleResetVaultPin = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        shield: {
          ...prev.shield,
          vault: {
            ...prev.shield.vault,
            pin: null,
            isLocked: false,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleSimulateThreeWeekFitness = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const nowMs = Date.now();
      const syntheticWorkouts: WorkoutLog[] = Array.from({ length: 9 }, (_, i) => ({
        id: createEventId(`wrk_sim_${i}`),
        split: i % 3 === 0 ? 'push' : i % 3 === 1 ? 'pull' : 'legs',
        muscles:
          i % 3 === 0
            ? ['chest', 'shoulders', 'arms']
            : i % 3 === 1
              ? ['back', 'arms']
              : ['legs', 'core'],
        rating: 'full',
        exercises: [
          {
            name: i % 3 === 1 ? 'Barbell Row' : 'Bench Press',
            sets: 3,
            reps: 10,
            weightKg: 65,
          },
        ],
        source: 'manual',
        pointsAwarded: 70,
        createdAt: new Date(nowMs - (i * 2 + 1) * 24 * 3600_000).toISOString(),
      }));

      const nextWorkouts = [...syntheticWorkouts, ...prev.body.workouts];
      const gearEval = autoUnlockGear(
        nextWorkouts,
        prev.body.unlockedGearIds,
        prev.wishlist,
        getPreferredCurrency(prev)
      );

      const simEvent = createLifeEvent({
        domain: 'body',
        eventType: 'simulated_3week_streak',
        clarityDelta: 12,
        pointsDelta: 150,
        causalTag: 'محاكاة 3 أسابيع التزام رياضي وفتح المعدات',
        createdAt: new Date(nowMs).toISOString(),
      });

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 12),
        points: prev.points + 150,
        wishlist: [...prev.wishlist, ...gearEval.injectedWishlistItems],
        body: {
          ...prev.body,
          workouts: nextWorkouts,
          unlockedGearIds: [
            ...prev.body.unlockedGearIds,
            ...gearEval.newlyUnlockedIds,
          ],
          lastGearCelebrateAt: new Date(nowMs).toISOString(),
        },
        lifeEvents: [...prev.lifeEvents, simEvent],
        updatedAt: new Date(nowMs).toISOString(),
      };
    });
  }, []);

  const handleSimulateLateNightRisk = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const riskEvent = createLifeEvent({
        domain: 'shield',
        eventType: 'late_night_risk',
        clarityDelta: -5,
        pointsDelta: 0,
        causalTag: 'سهر متأخر · تصفح في السرير · إرهاق',
        createdAt: now,
      });

      const yesterdayWorkout: WorkoutLog = {
        id: createEventId('wrk_yest'),
        split: 'push',
        muscles: ['chest', 'shoulders'],
        rating: 'full',
        source: 'manual',
        pointsAwarded: 70,
        createdAt: new Date(Date.now() - 36 * 3600_000).toISOString(),
      };

      const todayKey = isoToLocalDateKey(now);
      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, -5),
        radarDismissedIds: (prev.radarDismissedIds || []).filter(
          (id) => !id.includes('radar_drift_')
        ),
        body: {
          ...prev.body,
          workouts:
            prev.body.workouts.length > 0
              ? prev.body.workouts.filter((w) => isoToLocalDateKey(w.createdAt) !== todayKey)
              : [yesterdayWorkout],
          sleepLogs: [
            { dateKey: todayKey, hours: 5, loggedAt: now },
            ...prev.body.sleepLogs.filter((s) => s.dateKey !== todayKey),
          ],
        },
        lifeEvents: [...prev.lifeEvents, riskEvent],
        updatedAt: now,
      };
    });
  }, []);

  const handleSeedFourteenDayData = useCallback(() => {
    setMizanState((prev) => {
      if (!prev) return prev;
      const nowMs = Date.now();
      const seededEvents = Array.from({ length: 14 }, (_, d) => {
        const dayIso = new Date(nowMs - d * 24 * 3600_000).toISOString();
        return createLifeEvent({
          domain: d % 3 === 0 ? 'spirit' : d % 3 === 1 ? 'body' : 'focus',
          eventType: d % 3 === 0 ? 'prayer_on_time' : d % 3 === 1 ? 'workout_full' : 'deep_work_verified',
          clarityDelta: 5,
          pointsDelta: 30,
          causalTag:
            d % 3 === 0
              ? 'صلاة منتظمة وصفاء'
              : d % 3 === 1
                ? 'تمرين كامل واستشفاء'
                : 'كتلة تركيز عميق 50د',
          createdAt: dayIso,
        });
      });

      const seededSleep = [0, 1, 2, 3].map((d) => {
        const dt = new Date(nowMs - d * 24 * 3600_000);
        return {
          dateKey: localDateKey(dt),
          hours: d === 1 ? 5 : 7.5,
          loggedAt: dt.toISOString(),
        };
      });

      const seededSymptoms = [
        {
          id: createEventId('sym_seed1'),
          symptom: 'skin_fatigue' as HealthSymptomId,
          contextFlags: ['low_sleep', 'late_sugar'] as HealthContextFlag[],
          createdAt: new Date(nowMs - 2 * 24 * 3600_000).toISOString(),
        },
        {
          id: createEventId('sym_seed2'),
          symptom: 'skin_fatigue' as HealthSymptomId,
          contextFlags: ['low_sleep'] as HealthContextFlag[],
          createdAt: new Date(nowMs - 5 * 24 * 3600_000).toISOString(),
        },
      ];

      const seededWorkouts: WorkoutLog[] = [
        {
          id: createEventId('wrk_s1'),
          split: 'push',
          muscles: ['chest', 'shoulders', 'arms'],
          rating: 'full',
          source: 'manual',
          pointsAwarded: 70,
          createdAt: new Date(nowMs - 14 * 3600_000).toISOString(),
        },
        {
          id: createEventId('wrk_s2'),
          split: 'pull',
          muscles: ['back', 'arms'],
          rating: 'full',
          source: 'manual',
          pointsAwarded: 70,
          createdAt: new Date(nowMs - 40 * 3600_000).toISOString(),
        },
        {
          id: createEventId('wrk_s3'),
          split: 'legs',
          muscles: ['legs', 'core'],
          rating: 'full',
          source: 'manual',
          pointsAwarded: 70,
          createdAt: new Date(nowMs - 70 * 3600_000).toISOString(),
        },
      ];

      const escalation = evaluateHabitEscalation(
        prev.health.habits,
        seededSymptoms,
        prev.wishlist,
        getPreferredCurrency(prev)
      );

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, 18),
        points: prev.points + 120,
        wishlist: [...prev.wishlist, ...escalation.injectedTier1Items],
        body: {
          ...prev.body,
          workouts: [...seededWorkouts, ...prev.body.workouts],
          sleepLogs: seededSleep,
        },
        health: {
          ...prev.health,
          symptoms: [...prev.health.symptoms, ...seededSymptoms],
          habits: escalation.updatedHabits,
        },
        lifeEvents: [...prev.lifeEvents, ...seededEvents],
        updatedAt: new Date(nowMs).toISOString(),
      };
    });
  }, []);

  const handleResetOnboarding = useCallback(() => {
    storageService.clearState();
    setLastRewardFeedback(null);
    setMizanState(null);
  }, []);

  const handleSignInGoogle = useCallback(async () => {
    setAuthLoading(true);
    setCloudSyncFeedback(null);
    try {
      const user = await firebaseService.signInWithGoogle();
      setAuthUser(user);
      const remote = await firebaseService.loadCloudWorkspace(user.uid);
      if (remote && !mizanState) {
        storageService.saveState(remote);
        const normalized = storageService.loadState();
        if (normalized) setMizanState(normalized);
        setCloudSyncFeedback('تم تسجيل الدخول واستعادة بياناتك من السحابة بنجاح.');
      } else if (remote && mizanState) {
        const remoteMs = Date.parse(remote.updatedAt || '');
        const localMs = Date.parse(mizanState.updatedAt || '');
        if (Number.isFinite(remoteMs) && (!Number.isFinite(localMs) || remoteMs > localMs)) {
          storageService.saveState(remote);
          const normalized = storageService.loadState();
          if (normalized) setMizanState(normalized);
          setCloudSyncFeedback('تم تسجيل الدخول واستعادة النسخة الأحدث من السحابة.');
        } else {
          await firebaseService.saveCloudWorkspace(user.uid, mizanState);
          setCloudSyncFeedback('تم تسجيل الدخول ومزامنة ملفك الأحدث مع السحابة.');
        }
      } else if (mizanState) {
        await firebaseService.saveCloudWorkspace(user.uid, mizanState);
        setCloudSyncFeedback('تم تسجيل الدخول ومزامنة ملفك الحالي مع السحابة.');
      }
    } catch (err) {
      setCloudSyncFeedback(
        err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google.'
      );
    } finally {
      setAuthLoading(false);
    }
  }, [mizanState]);

  const handleSignOutGoogle = useCallback(async () => {
    await firebaseService.signOutUser();
    setAuthUser(null);
    setCloudSyncFeedback('تم تسجيل الخروج مع الاحتفاظ بنسختك المحلية.');
  }, []);

  const handleCloudPush = useCallback(async () => {
    if (!authUser?.uid || !mizanState) return;
    setCloudSyncBusy(true);
    setCloudSyncFeedback(null);
    try {
      await firebaseService.saveCloudWorkspace(authUser.uid, mizanState);
      setCloudSyncFeedback('تم حفظ النسخة السحابية على Firestore بنجاح.');
      hapticsService.success();
    } catch (err) {
      setCloudSyncFeedback(
        err instanceof Error ? err.message : 'تعذر رفع النسخة للسحابة.'
      );
    } finally {
      setCloudSyncBusy(false);
    }
  }, [authUser?.uid, mizanState]);

  const handleCloudPull = useCallback(async () => {
    if (!authUser?.uid) return;
    setCloudSyncBusy(true);
    setCloudSyncFeedback(null);
    try {
      const remote = await firebaseService.loadCloudWorkspace(authUser.uid);
      if (!remote) {
        setCloudSyncFeedback('لا توجد نسخة محفوظة في السحابة لهذا الحساب بعد.');
        return;
      }
      storageService.saveState(remote);
      const normalized = storageService.loadState();
      if (normalized) setMizanState(normalized);
      setCloudSyncFeedback('تمت استعادة ملفك من السحابة بنجاح.');
      hapticsService.success();
    } catch (err) {
      setCloudSyncFeedback(
        err instanceof Error ? err.message : 'تعذر تحميل النسخة السحابية.'
      );
    } finally {
      setCloudSyncBusy(false);
    }
  }, [authUser?.uid]);

  const handleGoogleQuickSignIn = useCallback(async () => {
    setAuthLoading(true);
    setCloudSyncFeedback(null);
    try {
      const user = await firebaseService.signInWithGoogle();
      setAuthUser(user);
      const remote = await firebaseService.loadCloudWorkspace(user.uid);
      if (remote) {
        storageService.saveState(remote);
        const normalized = storageService.loadState();
        if (normalized) {
          setMizanState(normalized);
          setCloudSyncFeedback('تم تسجيل الدخول واستعادة بياناتك من السحابة بنجاح.');
          return { displayName: user.displayName, restored: true };
        }
      }
      return { displayName: user.displayName, restored: false };
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleLogSoulPulse = useCallback(
    (moodId: SoulPulseMoodId, note?: string) => {
      const mood = SOUL_PULSE_MOODS.find((m) => m.id === moodId);
      if (!mood) return;

      setMizanState((prev) => {
        if (!prev) return prev;
        const nowDate = new Date();
        const nowIso = nowDate.toISOString();
        const todayKey = isoToLocalDateKey(nowIso);
        const prayerDateKey = getLocalDateKeyForLocation(prev.spirit.location, nowDate);
        const cleanNote = note?.trim();
        const causalTag = cleanNote
          ? `نبض الروح (${mood.emoji} ${mood.label}): ${cleanNote}`
          : `نبض الروح: ${mood.emoji} ${mood.label}`;

        const existingIdx = prev.lifeEvents.findIndex((ev) => {
          if (ev.domain !== 'spirit' || !ev.eventType.startsWith('soul_pulse_')) {
            return false;
          }
          const evDay = isoToLocalDateKey(ev.createdAt);
          return evDay === todayKey || evDay === prayerDateKey;
        });

        if (existingIdx >= 0) {
          const existingEvt = prev.lifeEvents[existingIdx];
          const netClarityAdjust = mood.clarityDelta - existingEvt.clarityDelta;
          const updatedEvents = prev.lifeEvents.map((ev, idx) =>
            idx === existingIdx
              ? {
                  ...ev,
                  eventType: `soul_pulse_${mood.id}`,
                  clarityDelta: mood.clarityDelta,
                  causalTag,
                  createdAt: nowIso,
                }
              : ev
          );
          if (netClarityAdjust !== 0) {
            pushRewardFeedback(netClarityAdjust, 0);
          }
          return {
            ...prev,
            clarity: applyClarityDelta(prev.clarity, netClarityAdjust),
            lifeEvents: updatedEvents,
            updatedAt: nowIso,
          };
        }

        const pulseEvent = createLifeEvent({
          domain: 'spirit',
          eventType: `soul_pulse_${mood.id}`,
          clarityDelta: mood.clarityDelta,
          pointsDelta: mood.pointsDelta,
          causalTag,
          createdAt: nowIso,
        });

        pushRewardFeedback(mood.clarityDelta, mood.pointsDelta);

        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, mood.clarityDelta),
          points: prev.points + mood.pointsDelta,
          lifeEvents: [...prev.lifeEvents, pulseEvent],
          updatedAt: nowIso,
        };
      });
    },
    [pushRewardFeedback]
  );

  const handleLogToolEvent = useCallback(
    (params: {
      domain: LifeDomain;
      eventType: string;
      pointsDelta: number;
      clarityDelta: number;
      causalTag: string;
    }) => {
      setMizanState((prev) => {
        if (!prev) return prev;
        const nowIso = new Date().toISOString();
        const event = createLifeEvent({
          domain: params.domain,
          eventType: params.eventType,
          pointsDelta: params.pointsDelta,
          clarityDelta: params.clarityDelta,
          causalTag: params.causalTag,
          createdAt: nowIso,
        });
        pushRewardFeedback(params.clarityDelta, params.pointsDelta);
        return {
          ...prev,
          clarity: applyClarityDelta(prev.clarity, params.clarityDelta),
          points: prev.points + params.pointsDelta,
          lifeEvents: [...prev.lifeEvents, event],
          updatedAt: nowIso,
        };
      });
    },
    [pushRewardFeedback]
  );

  const showHandoffNotice = useCallback((msg: string) => {
    setHandoffNotice(msg);
    if (handoffNoticeTimerRef.current) clearTimeout(handoffNoticeTimerRef.current);
    handoffNoticeTimerRef.current = setTimeout(() => {
      setHandoffNotice(null);
    }, 4500);
  }, []);

  const clearHandoffUrl = useCallback(() => {
    try {
      const cleanUrl = new URL(window.location.href);
      let dirty = false;
      if (cleanUrl.pathname === '/ingest' || cleanUrl.pathname.endsWith('/ingest')) {
        cleanUrl.pathname = '/';
        dirty = true;
      }
      if (cleanUrl.hash) {
        cleanUrl.hash = '';
        dirty = true;
      }
      if (cleanUrl.searchParams.has('mizan_ingest') || cleanUrl.searchParams.has('event')) {
        cleanUrl.searchParams.delete('mizan_ingest');
        cleanUrl.searchParams.delete('event');
        dirty = true;
      }
      if (dirty) {
        window.history.replaceState({}, '', cleanUrl.toString());
      }
    } catch {
      // ignore URL cleanup errors
    }
  }, []);

  const stageHandoffResult = useCallback(
    (result: HandoffParseResult | null, fromUrl: boolean): boolean => {
      if (!result) return false;
      if (!result.ok) {
        showHandoffNotice(result.message);
        if (fromUrl) clearHandoffUrl();
        return false;
      }
      const existingIds = mizanStateRef.current?.ingestedEventIds ?? [];
      if (isDuplicateHandoffEvent(result.event.id, existingIds)) {
        showHandoffNotice('تم استيراد هذه الجلسة مسبقاً — لم يتم تكرار النقاط.');
        if (fromUrl) clearHandoffUrl();
        return false;
      }
      setPendingHandoff(result.event);
      return true;
    },
    [clearHandoffUrl, showHandoffNotice]
  );

  const handleRequestHandoffToken = useCallback(
    (rawToken: string): { ok: boolean; message: string } => {
      const res = decodeVerifiedHandoff(rawToken, 'clipboard');
      if (!res.ok) {
        showHandoffNotice(res.message);
        return { ok: false, message: res.message };
      }
      const existingIds = mizanStateRef.current?.ingestedEventIds ?? [];
      if (isDuplicateHandoffEvent(res.event.id, existingIds)) {
        const msg = 'تم استيراد هذه الجلسة مسبقاً — لم يتم تكرار النقاط.';
        showHandoffNotice(msg);
        return { ok: false, message: msg };
      }
      setPendingHandoff(res.event);
      return { ok: true, message: 'تم التحقق من رمز المزامنة — راجع التفاصيل للتأكيد.' };
    },
    [showHandoffNotice]
  );

  const handleConfirmPendingHandoff = useCallback(() => {
    const ev = pendingHandoff;
    if (!ev) return;

    setMizanState((prev) => {
      if (!prev) return prev;
      const existingIds = prev.ingestedEventIds ?? [];
      if (isDuplicateHandoffEvent(ev.id, existingIds)) {
        return prev;
      }

      const now = new Date().toISOString();
      const incomingWorkouts = Array.isArray(ev.workouts) ? ev.workouts : [];
      const rewards = computeHandoffRewards(incomingWorkouts.length, prev.lifeEvents);

      const nextWorkouts =
        incomingWorkouts.length > 0
          ? sortWorkoutsSafely([...incomingWorkouts, ...prev.body.workouts])
          : prev.body.workouts;

      const gearEval =
        incomingWorkouts.length > 0
          ? autoUnlockGear(
              nextWorkouts,
              prev.body.unlockedGearIds,
              prev.wishlist,
              getPreferredCurrency(prev)
            )
          : { newlyUnlockedIds: [], injectedWishlistItems: [] };

      const handoffEvent = createLifeEvent({
        domain: ev.domain,
        eventType: 'ecosystem_handoff_import',
        clarityDelta: rewards.clarityDelta,
        pointsDelta: rewards.pointsDelta,
        causalTag: ev.title,
        createdAt: now,
      });

      pushRewardFeedback(rewards.clarityDelta, rewards.pointsDelta);

      return {
        ...prev,
        clarity: applyClarityDelta(prev.clarity, rewards.clarityDelta),
        points: prev.points + rewards.pointsDelta,
        wishlist: [...prev.wishlist, ...gearEval.injectedWishlistItems],
        body: {
          ...prev.body,
          workouts: nextWorkouts,
          unlockedGearIds: [
            ...prev.body.unlockedGearIds,
            ...gearEval.newlyUnlockedIds,
          ],
          lastGearCelebrateAt:
            gearEval.newlyUnlockedIds.length > 0
              ? now
              : prev.body.lastGearCelebrateAt,
        },
        lifeEvents: [...prev.lifeEvents, handoffEvent],
        ingestedEventIds: appendIngestedEventId(existingIds, ev.id),
        updatedAt: now,
      };
    });

    hapticsService.success();
    setPendingHandoff(null);
    clearHandoffUrl();
    showHandoffNotice('تم استيراد التمرين بنجاح وتحديث بياناتك.');
  }, [clearHandoffUrl, pendingHandoff, pushRewardFeedback, showHandoffNotice]);

  const handleCancelPendingHandoff = useCallback(() => {
    setPendingHandoff(null);
    clearHandoffUrl();
  }, [clearHandoffUrl]);

  // Verified handoff listener (/ingest#<token>, mizan://ingest?event=<token>, or deep-link bridge)
  useEffect(() => {
    const processCurrentUrl = () => {
      const parsed = extractHandoffFromUrl(window.location.href);
      if (parsed) {
        stageHandoffResult(parsed, true);
      }
      const win = window as unknown as { __MIZAN_PENDING_DEEPLINK__?: string };
      if (win.__MIZAN_PENDING_DEEPLINK__) {
        const deepRes = extractHandoffFromUrl(win.__MIZAN_PENDING_DEEPLINK__);
        stageHandoffResult(deepRes, false);
        delete win.__MIZAN_PENDING_DEEPLINK__;
      }
    };

    const handleDeepLinkEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (typeof detail === 'string') {
        const deepRes = extractHandoffFromUrl(detail);
        stageHandoffResult(deepRes, false);
        const win = window as unknown as { __MIZAN_PENDING_DEEPLINK__?: string };
        delete win.__MIZAN_PENDING_DEEPLINK__;
      }
    };

    processCurrentUrl();
    window.addEventListener('hashchange', processCurrentUrl);
    window.addEventListener('popstate', processCurrentUrl);
    window.addEventListener('mizan:deeplink', handleDeepLinkEvent);
    return () => {
      window.removeEventListener('hashchange', processCurrentUrl);
      window.removeEventListener('popstate', processCurrentUrl);
      window.removeEventListener('mizan:deeplink', handleDeepLinkEvent);
    };
  }, [stageHandoffResult]);

  const handleImportBackupState = useCallback((rawJson: string): boolean => {
    const imported = storageService.importBackupState(rawJson);
    if (!imported) return false;
    setMizanState(imported);
    return true;
  }, []);

  const pendingHandoffMeta = pendingHandoff
    ? MIZAN_ECOSYSTEM_APPS[pendingHandoff.sourceApp]
    : null;
  const pendingWorkoutCount = pendingHandoff?.workouts?.length ?? 0;
  const pendingVolumeKg = pendingHandoff?.workouts
    ? computeWorkoutTotalVolumeKg(pendingHandoff.workouts)
    : 0;
  const pendingPreviewRewards =
    pendingHandoff && mizanState
      ? computeHandoffRewards(pendingWorkoutCount, mizanState.lifeEvents)
      : null;

  return (
    <div className="min-h-[100dvh] w-full bg-[#05080C] bg-[radial-gradient(ellipse_at_top,rgba(45,212,191,0.10),#05080C_58%)] flex flex-col items-center">
      {handoffNotice && (
        <div
          role="status"
          className="fixed top-3 inset-x-4 max-w-[400px] mx-auto z-[70] rounded-2xl border border-[#E5B869]/40 bg-[#131A22]/95 px-4 py-3 text-xs text-[#F8FAFC] shadow-2xl backdrop-blur-md text-center"
        >
          {handoffNotice}
        </div>
      )}

      {pendingHandoff && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="handoff-confirm-title"
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-[400px] rounded-3xl border border-white/[0.14] bg-[#0B0F14] p-5 space-y-4 shadow-2xl">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-[#2DD4BF]">
                طلب مزامنة مُتحقَّق منه · {pendingHandoffMeta?.arabicName ?? pendingHandoff.sourceApp}
              </p>
              <h2 id="handoff-confirm-title" className="text-base font-bold text-[#F8FAFC]">
                {pendingHandoff.title}
              </h2>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#131A22]/85 p-3.5 space-y-2 text-xs text-[#CBD5E1] tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">المصدر</span>
                <span className="font-semibold text-[#F8FAFC]">
                  {pendingHandoffMeta?.arabicName} ({pendingHandoffMeta?.latinName})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">عدد الجلسات</span>
                <span className="font-semibold text-[#2DD4BF]">{pendingWorkoutCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">إجمالي الحجم</span>
                <span className="font-semibold text-[#E5B869]">{pendingVolumeKg} كجم</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">التاريخ</span>
                <span>{isoToLocalDateKey(pendingHandoff.createdAt)}</span>
              </div>
              {pendingPreviewRewards && (
                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-[#94A3B8]">
                  <span>تقدير مِيزَان اليوم</span>
                  <span className="text-[#2DD4BF] font-semibold">
                    +{pendingPreviewRewards.pointsDelta} نقطة · +{pendingPreviewRewards.clarityDelta} صفاء
                  </span>
                </div>
              )}
            </div>

            {!mizanState?.onboarded && (
              <p className="text-[11px] text-[#E5B869]">
                أكمل الإعداد الأولي أولاً لحفظ التمرين في سجلّك.
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCancelPendingHandoff}
                className="min-h-[46px] rounded-2xl border border-white/[0.12] bg-white/[0.04] text-xs font-semibold text-[#CBD5E1] hover:bg-white/[0.08]"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={!mizanState?.onboarded}
                onClick={handleConfirmPendingHandoff}
                className="min-h-[46px] rounded-2xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-bold disabled:opacity-40"
              >
                استيراد
              </button>
            </div>
          </div>
        </div>
      )}

      {gmpQuotaExceeded && (
        <div className="w-full bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <div className="w-full max-w-[430px] mx-auto min-h-[100dvh] bg-[#070B10] sm:border-x sm:border-white/[0.09] sm:shadow-[0_0_90px_rgba(0,0,0,0.82)] relative overflow-x-hidden">
        <Suspense
          fallback={
            <div className="min-h-[100dvh] flex items-center justify-center p-5">
              <ViewFallback />
            </div>
          }
        >
        {!mizanState || !mizanState.onboarded ? (
          <OnboardingFlow
            onComplete={handleOnboardingComplete}
            onGoogleQuickSignIn={handleGoogleQuickSignIn}
          />
        ) : (
          <DashboardShell
            state={mizanState}
            lastRewardFeedback={lastRewardFeedback}
            onAddCustomAnchor={handleAddCustomAnchor}
            onExecuteAiActions={(actions: MizanAiAction[]) => {
              const todayKey = localDateKey();
              for (const action of actions) {
                switch (action.type) {
                  case 'log_prayer':
                    handlePrayerCheckIn(action.prayer, action.quality, todayKey);
                    break;
                  case 'log_quran':
                    handleLogQuranPages(action.pages);
                    break;
                  case 'complete_anchor':
                    if (action.anchorId) handleCompleteAnchor(action.anchorId);
                    break;
                  case 'log_soul_pulse':
                    handleLogSoulPulse(action.moodId, action.note);
                    break;
                  case 'log_sleep':
                    handleLogSleepHours(action.hours);
                    break;
                  case 'log_nutrition':
                    handleLogNutrition(
                      action.waterLiters,
                      action.proteinGrams,
                      action.calories
                    );
                    break;
                  case 'log_workout':
                    handleLogWorkout({
                      split: action.split,
                      muscles: action.muscles,
                      rating: action.rating,
                      steps: action.steps,
                    });
                    break;
                  case 'log_finance':
                    handleLogTransaction(action.kind, action.amount, action.category);
                    break;
                  case 'add_wishlist':
                    handleAddWishlistItem(action.name, action.price, action.tier ?? 2);
                    break;
                  case 'log_odometer':
                    handleUpdateOdometer(action.odometerKm);
                    break;
                  case 'log_garage_expense':
                    handleLogGarageExpense(action.kind, action.amount, action.note);
                    break;
                  case 'complete_service':
                    handleCompleteVehicleService(action.taskKey);
                    break;
                  case 'log_grooming':
                    handleLogGrooming(action.kind);
                    break;
                  case 'start_focus':
                    handleStartFocusBlock();
                    break;
                  default:
                    break;
                }
              }
            }}
            onCompleteAnchor={handleCompleteAnchor}
            onDismissRadar={handleDismissRadar}
            onUpdateClarity={handleUpdateClarity}
            onLogSoulPulse={handleLogSoulPulse}
            onSwitchMode={handleSwitchMode}
            onResetOnboarding={handleResetOnboarding}
            onPrayerCheckIn={handlePrayerCheckIn}
            onChangeAnchorPrayer={handleChangeAnchorPrayer}
            onAcceptEscalation={handleAcceptEscalation}
            onDismissEscalation={handleDismissEscalation}
            onSelectCity={handleSelectCity}
            onStartCovenant={handleStartCovenant}
            onCompleteCovenant={handleCompleteCovenant}
            onStartSwap={handleStartSwap}
            onCompleteCounterAction={handleCompleteCounterAction}
            onCancelSwap={handleCancelSwap}
            onSetVaultPin={handleSetVaultPin}
            onToggleVaultLock={handleToggleVaultLock}
            onUpdatePersonalMessage={handleUpdatePersonalMessage}
            onAddStealthHabit={handleAddStealthHabit}
            onResetHabitStreak={handleResetHabitStreak}
            onLogTransaction={handleLogTransaction}
            onUpdateFinanceSettings={handleUpdateFinanceSettings}
            onAddWishlistItem={handleAddWishlistItem}
            onAcquireWishlistItem={handleAcquireWishlistItem}
            onLockInCoolingVault={handleLockInCoolingVault}
            onResolveCoolingItem={handleResolveCoolingItem}
            onLogWorkout={handleLogWorkout}
            onImportWorkouts={handleImportWorkouts}
            onLogSleepHours={handleLogSleepHours}
            onToggleHydration={handleToggleHydration}
            onUpdatePyramid={handleUpdatePyramid}
            onStartFocusBlock={handleStartFocusBlock}
            onCancelFocusBlock={handleCancelFocusBlock}
            onSubmitDeliverable={handleSubmitDeliverable}
            onToggleHidePhotos={handleToggleHidePhotos}
            onSaveGhostPhoto={handleSaveGhostPhoto}
            onDeleteGhostPhoto={handleDeleteGhostPhoto}
            onToggleContextFlag={handleToggleContextFlag}
            onLogSymptom={handleLogSymptom}
            onCompleteHabit={handleCompleteHabit}
            onSkipHabit={handleSkipHabit}
            onToggleModule={handleToggleModule}
            onRefreshWeather={handleRefreshWeather}
            onSelectOccasion={handleSelectOccasion}
            onAcceptOutfit={handleAcceptOutfit}
            onToggleItemLaundry={handleToggleItemLaundry}
            onWashAllLaundry={handleWashAllLaundry}
            onAddClothingItem={handleAddClothingItem}
            onAddScentItem={handleAddScentItem}
            onUpdateVehicleProfile={handleUpdateVehicleProfile}
            onUpdateOdometer={handleUpdateOdometer}
            onLogGarageExpense={handleLogGarageExpense}
            onCompleteVehicleService={handleCompleteVehicleService}
            onAddMaintenanceToTier1={handleAddMaintenanceToTier1}
            onChangeTrackMode={handleChangeTrackMode}
            onChangeDailyTarget={handleChangeDailyTarget}
            onLogQuranPages={handleLogQuranPages}
            onAddMemorizedUnit={handleAddMemorizedUnit}
            onReviewMemorizedUnit={handleReviewMemorizedUnit}
            onFetchQuranClip={handleFetchQuranClip}
            onCompleteRecitationListening={handleCompleteRecitationListening}
            onSelectSeason={handleSelectSeason}
            onSelectBodySeasonFocus={handleSelectBodySeasonFocus}
            onRefreshWeeklyDiagnosis={handleRefreshWeeklyDiagnosis}
            onToggleWidgetEnabled={handleToggleWidgetEnabled}
            onToggleWidgetPin={handleToggleWidgetPin}
            onSimulateSevenDayStreak={handleSimulateSevenDayStreak}
            onAccelerateTimers={handleAccelerateTimers}
            onResetVaultPin={handleResetVaultPin}
            onSimulateThreeWeekFitness={handleSimulateThreeWeekFitness}
            onSimulateLateNightRisk={handleSimulateLateNightRisk}
            onSeedFourteenDayData={handleSeedFourteenDayData}
            onSeedDemoWardrobe={handleSeedDemoWardrobe}
            onSeedDemoGarage={handleSeedDemoGarage}
            onSeedSevenDayMixedEvents={handleSeedSevenDayMixedEvents}
            onCyclePreviewSeason={handleCyclePreviewSeason}
            authUid={authUser?.uid ?? null}
            authUserEmail={authUser?.email ?? null}
            authUserName={authUser?.displayName ?? null}
            authLoading={authLoading}
            cloudSyncBusy={cloudSyncBusy}
            cloudSyncFeedback={cloudSyncFeedback}
            onSignInGoogle={() => void handleSignInGoogle()}
            onSignOutGoogle={() => void handleSignOutGoogle()}
            onCloudPush={() => void handleCloudPush()}
            onCloudPull={() => void handleCloudPull()}
            onLogToolEvent={handleLogToolEvent}
            onImportBackupState={handleImportBackupState}
            onRequestHandoffToken={handleRequestHandoffToken}
            onMergeBackupV3={handleMergeBackupV3}
            onAcceptDeload={handleAcceptDeload}
            onDismissDeload={handleDismissDeload}
            onToggleAiProgramConsent={handleToggleAiProgramConsent}
            onSaveActiveProgram={handleSaveActiveProgram}
          />
        )}
        </Suspense>
      </div>
    </div>
  );
}
