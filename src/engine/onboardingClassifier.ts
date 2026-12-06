import type {
  BodyState,
  DailyMinutesBudget,
  EnabledModules,
  FinanceState,
  FocusState,
  GarageState,
  HealthState,
  MizanState,
  OnboardingInput,
  PrayerBaseline,
  PrayerLocation,
  PrimaryDrive,
  QuranState,
  QuranTrackMode,
  SeasonId,
  SeasonState,
  ShieldState,
  SleepQuality,
  SpiritState,
  StarterAnchor,
  StruggleIntensity,
  UserMode,
  WardrobeState,
  WidgetsConfig,
} from '../types/mizan';
import { CITY_PRESETS } from './prayerEngine';
import {
  ACTION_CLARITY_REWARD,
  ACTION_POINTS_REWARD,
  ENDOWED_START_CLARITY,
  ENDOWED_START_POINTS,
  FIRST_WISHLIST_TARGET_POINTS,
  createEventId,
  createLifeEvent,
} from './pointsEngine';

/**
 * Silently classifies the user's hidden calibration mode.
 * Never expose clinical or judgmental labels to the user.
 */
export function classifyUserMode(
  prayerBaseline: PrayerBaseline,
  struggleIntensity: StruggleIntensity
): UserMode {
  if (prayerBaseline <= 1 || struggleIntensity >= 2) {
    return 'silentRebuild';
  }

  if (prayerBaseline === 4 && struggleIntensity === 0) {
    return 'deepBuild';
  }

  return 'balanced';
}

function buildLifestyleAnchor(primaryDrives: PrimaryDrive[], mode: UserMode): StarterAnchor {
  const hasBody = primaryDrives.includes('body_fitness');
  const hasFocus = primaryDrives.includes('study_focus');
  const hasFinance = primaryDrives.includes('finance_goals');

  if (mode === 'silentRebuild') {
    if (hasBody) {
      return {
        id: 'anchor_sr_body',
        title: 'حركة خفيفة ١٥ دقيقة',
        subtitle: 'مشي هادئ أو إطالة بسيطة لتنشيط طاقتك',
        domain: 'body',
        estimatedMinutes: 15,
        completed: false,
        completedAt: null,
        clarityReward: ACTION_CLARITY_REWARD,
        pointsReward: ACTION_POINTS_REWARD,
        causalTag: 'تنشيط الجسد بخطوة مريحة',
      };
    }

    if (hasFocus) {
      return {
        id: 'anchor_sr_focus',
        title: 'جلسة تركيز قصيرة ١٥ دقيقة',
        subtitle: 'مهمة واحدة واضحة دون مقاطعة',
        domain: 'focus',
        estimatedMinutes: 15,
        completed: false,
        completedAt: null,
        clarityReward: ACTION_CLARITY_REWARD,
        pointsReward: ACTION_POINTS_REWARD,
        causalTag: 'استعادة صفاء التركيز',
      };
    }

    return {
      id: 'anchor_sr_health',
      title: 'كوب ماء ومشي هادئ ١٠ دقائق',
      subtitle: 'بداية لطيفة لتجديد النفس والجسد',
      domain: 'health',
      estimatedMinutes: 10,
      completed: false,
      completedAt: null,
      clarityReward: ACTION_CLARITY_REWARD,
      pointsReward: ACTION_POINTS_REWARD,
      causalTag: 'عناية هادئة بالطاقة اليومية',
    };
  }

  if (mode === 'balanced') {
    if (hasBody) {
      return {
        id: 'anchor_bal_body',
        title: 'جلسة حركة أو تمرين ٣٠ دقيقة',
        subtitle: 'بناء لياقة ثابتة تدعم صفاء ذهنك',
        domain: 'body',
        estimatedMinutes: 30,
        completed: false,
        completedAt: null,
        clarityReward: ACTION_CLARITY_REWARD,
        pointsReward: ACTION_POINTS_REWARD,
        causalTag: 'انضباط جسدي متوازن',
      };
    }

    if (hasFocus) {
      return {
        id: 'anchor_bal_focus',
        title: 'كتلة تركيز عميق ٤٠ دقيقة',
        subtitle: 'إنجاز الأولوية الأهم قبل التشتّت',
        domain: 'focus',
        estimatedMinutes: 40,
        completed: false,
        completedAt: null,
        clarityReward: ACTION_CLARITY_REWARD,
        pointsReward: ACTION_POINTS_REWARD,
        causalTag: 'تركيز عميق مثمر',
      };
    }

    if (hasFinance) {
      return {
        id: 'anchor_bal_body_focus',
        title: 'مشي ٢٥ دقيقة وترتيب أولويات اليوم',
        subtitle: 'توازن بين صفاء الذهن وحركة الجسد',
        domain: 'health',
        estimatedMinutes: 25,
        completed: false,
        completedAt: null,
        clarityReward: ACTION_CLARITY_REWARD,
        pointsReward: ACTION_POINTS_REWARD,
        causalTag: 'ترتيب اليوم بنشاط متزن',
      };
    }

    return {
      id: 'anchor_bal_default',
      title: 'جلسة تركيز أو حركة ٣٠ دقيقة',
      subtitle: 'استثمار هادئ في طاقتك اليومية',
      domain: 'focus',
      estimatedMinutes: 30,
      completed: false,
      completedAt: null,
      clarityReward: ACTION_CLARITY_REWARD,
      pointsReward: ACTION_POINTS_REWARD,
      causalTag: 'تقدّم متوازن في كتلة اليوم',
    };
  }

  // deepBuild
  if (hasBody) {
    return {
      id: 'anchor_db_body',
      title: 'تمرين مركز ٤٥ دقيقة والتزام بالتغذية',
      subtitle: 'بناء الانضباط الجسدي بأعلى جودة',
      domain: 'body',
      estimatedMinutes: 45,
      completed: false,
      completedAt: null,
      clarityReward: ACTION_CLARITY_REWARD,
      pointsReward: ACTION_POINTS_REWARD,
      causalTag: 'انضباط جسدي عميق',
    };
  }

  return {
    id: 'anchor_db_focus',
    title: 'ساعة عمل أو دراسة عميقة بلا مشتتات',
    subtitle: 'الهاتف بعيداً والتركيز على الهدف الأهم',
    domain: 'focus',
    estimatedMinutes: 60,
    completed: false,
    completedAt: null,
    clarityReward: ACTION_CLARITY_REWARD,
    pointsReward: ACTION_POINTS_REWARD,
    causalTag: 'بناء عميق وانضباط عالٍ',
  };
}

/**
 * Generates strictly 3 starter anchors tailored to the hidden UserMode
 * (Hick's Law & Fogg Friction compliance).
 */
export function generateStarterAnchorsForMode(
  mode: UserMode,
  primaryDrives: PrimaryDrive[],
  sleepQuality: SleepQuality,
  options?: {
    dailyMinutesBudget?: DailyMinutesBudget;
    seasonId?: SeasonId;
  }
): StarterAnchor[] {
  const budget = options?.dailyMinutesBudget;
  const seasonId = options?.seasonId;

  const adjustAnchor = (anchor: StarterAnchor): StarterAnchor => {
    if (!budget && (!seasonId || seasonId === 'default')) {
      return anchor;
    }
    const cappedMinutes = budget
      ? Math.min(anchor.estimatedMinutes, budget)
      : anchor.estimatedMinutes;
    if (seasonId === 'ramadan' && anchor.domain === 'spirit') {
      return {
        ...anchor,
        estimatedMinutes: cappedMinutes,
        subtitle: `${anchor.subtitle} — مع بركة إيقاع رمضان`,
      };
    }
    if (seasonId === 'exams' && anchor.domain === 'focus') {
      return {
        ...anchor,
        estimatedMinutes: cappedMinutes,
        subtitle: 'تركيز هادئ على أهم مادة أو محور في موسم الامتحانات',
      };
    }
    return {
      ...anchor,
      estimatedMinutes: cappedMinutes,
    };
  };

  const buildBaseAnchors = (): StarterAnchor[] => {
    if (mode === 'silentRebuild') {
      const sleepSubtitle =
        sleepQuality <= 1
          ? 'إضاءة خافتة وهدوء قبل النوم لاستعادة راحتك'
          : 'حماية جودة نومك لإشراقة أصفى غداً';

      return [
        {
          id: 'anchor_sr_prayer',
          title: 'صلاة المغرب بهدوء وحضور',
          subtitle: 'مرتكز واحد ثابت اليوم بلا ضغط أو تعقيد',
          domain: 'spirit',
          estimatedMinutes: 5,
          completed: false,
          completedAt: null,
          clarityReward: ACTION_CLARITY_REWARD,
          pointsReward: ACTION_POINTS_REWARD,
          causalTag: 'مرتكز السكينة اليومي',
        },
        buildLifestyleAnchor(primaryDrives, 'silentRebuild'),
        {
          id: 'anchor_sr_sleep',
          title: 'تهدئة ما قبل النوم بـ ٢٠ دقيقة',
          subtitle: sleepSubtitle,
          domain: 'health',
          estimatedMinutes: 20,
          completed: false,
          completedAt: null,
          clarityReward: ACTION_CLARITY_REWARD,
          pointsReward: ACTION_POINTS_REWARD,
          causalTag: 'إغلاق اليوم بنوم هادئ',
        },
      ];
    }

    if (mode === 'balanced') {
      return [
        {
          id: 'anchor_bal_prayers',
          title: 'المحافظة على الصلوات الخمس',
          subtitle: 'حضور متزن يضبط إيقاع يومك بالكامل',
          domain: 'spirit',
          estimatedMinutes: 25,
          completed: false,
          completedAt: null,
          clarityReward: ACTION_CLARITY_REWARD,
          pointsReward: ACTION_POINTS_REWARD,
          causalTag: 'انتظام الصلوات الخمس',
        },
        buildLifestyleAnchor(primaryDrives, 'balanced'),
        {
          id: 'anchor_bal_finance',
          title: 'انضباط الميزانية نحو أمنيتك الأولى',
          subtitle: 'يوم بلا شراء اندفاعي يقربك من هدفك',
          domain: 'finance',
          estimatedMinutes: 5,
          completed: false,
          completedAt: null,
          clarityReward: ACTION_CLARITY_REWARD,
          pointsReward: ACTION_POINTS_REWARD,
          causalTag: 'انضباط مالي نحو الأمنية',
        },
      ];
    }

    // deepBuild
    return [
      {
        id: 'anchor_db_prayers',
        title: 'الصلوات الخمس في وقتها بخشوع',
        subtitle: 'تثبيت عمود اليوم مع التبكير والطمأنينة',
        domain: 'spirit',
        estimatedMinutes: 30,
        completed: false,
        completedAt: null,
        clarityReward: ACTION_CLARITY_REWARD,
        pointsReward: ACTION_POINTS_REWARD,
        causalTag: 'ثبات الصلوات الخمس بخشوع',
      },
      {
        id: 'anchor_db_quran',
        title: 'ورد القرآن والسنن الرواتب',
        subtitle: 'صفحتان بتدبّر وسنّة راتبة لصفاء القلب',
        domain: 'spirit',
        estimatedMinutes: 15,
        completed: false,
        completedAt: null,
        clarityReward: ACTION_CLARITY_REWARD,
        pointsReward: ACTION_POINTS_REWARD,
        causalTag: 'ورد القرآن والسنن',
      },
      buildLifestyleAnchor(primaryDrives, 'deepBuild'),
    ];
  };

  return buildBaseAnchors().map(adjustAnchor);
}

export function createDefaultSpiritState(
  mode: UserMode,
  location?: PrayerLocation
): SpiritState {
  const chosenLocation: PrayerLocation = location ?? {
    cityId: CITY_PRESETS.annaba.cityId,
    label: CITY_PRESETS.annaba.label,
    latitude: CITY_PRESETS.annaba.latitude,
    longitude: CITY_PRESETS.annaba.longitude,
    method: CITY_PRESETS.annaba.method,
  };
  return {
    location: chosenLocation,
    activePrayerCount: mode === 'silentRebuild' ? 1 : 5,
    anchorPrayer: 'maghrib',
    consecutiveAnchorDays: 0,
    lastAnchorCompletedDate: null,
    escalationPromptDismissedAtStreak: 0,
    dailyLogs: {},
  };
}

export function createDefaultShieldState(nowIso: string = new Date().toISOString()): ShieldState {
  return {
    covenant: {
      active: false,
      startedAt: null,
      endsAt: null,
      completedCount: 0,
    },
    swapSession: {
      active: false,
      triggers: [],
      selectedCounterAction: null,
      startedAt: null,
    },
    vault: {
      pin: null,
      isLocked: false,
      personalMessage:
        'في لحظة الصفاء هذه أتذكر أن الهدوء الذي أستحقه أثمن من رغبة عابرة لا تدوم.',
      habits: [
        {
          id: 'habit_silent_1',
          alias: 'المسار الصامت 1',
          realTitle: 'إعادة ضبط التركيز الشخصي',
          cleanSince: nowIso,
          resetCount: 0,
        },
      ],
    },
  };
}

export function createDefaultFinanceState(): FinanceState {
  return {
    availableBalance: 2400,
    emergencyReserve: 1000,
    hourlyEffortValue: 25,
    transactions: [],
    coolingVault: [],
    acquiredItems: [],
  };
}

export function createDefaultBodyState(): BodyState {
  return {
    preferredSplit: 'push',
    workouts: [],
    sleepLogs: [],
    hydrationLogs: [],
    unlockedGearIds: [],
    lastGearCelebrateAt: null,
  };
}

export function createDefaultFocusState(dailyMinutesBudget?: DailyMinutesBudget): FocusState {
  const defaultDuration =
    dailyMinutesBudget && dailyMinutesBudget <= 30 ? 25 : 50;
  return {
    pyramid: {
      tenYear: 'بناء خبرة مهنية مستقلة وحياة متزنة صحياً ومالياً',
      oneYear: 'إتقان مهارتي الأساسية وبناء عادة تعلم عميق يومية',
      quarter: 'إنجاز مشروع عملي متكامل والالتزام بـ 3 جلسات أسبوعياً',
      month: 'إنهاء المحور الأول وتطبيق خطواته بلا تشتّت',
      week: 'إتمام 4 جلسات تركيز عميق على المهمة الأهم',
    },
    activeSession: {
      active: false,
      awaitingDeliverable: false,
      startedAt: null,
      endsAt: null,
      linkedWeeklyGoal: 'إتمام 4 جلسات تركيز عميق على المهمة الأهم',
      durationMinutes: defaultDuration,
    },
    completedBlocks: [],
  };
}

export function createDefaultHealthState(): HealthState {
  return {
    photos: [],
    hidePhotosByDefault: true,
    symptoms: [],
    dailyContextFlags: [],
    habits: [
      {
        id: 'hab_water_25',
        title: 'شرب 2.5 لتر ماء يومياً',
        relatedSymptom: 'headache_lethargy',
        tier: 'suggested',
        skipCount: 0,
        completedCount: 0,
        lastCompletedDate: null,
        careItemName: 'قارورة ماء 1 لتر بمؤشر تتبع',
        careItemPrice: 45,
        injectedToWishlist: false,
      },
      {
        id: 'hab_skin_routine',
        title: 'غسول لطيف وواقي شمس صباحي',
        relatedSymptom: 'skin_fatigue',
        tier: 'suggested',
        skipCount: 0,
        completedCount: 0,
        lastCompletedDate: null,
        careItemName: 'غسول طبي وواقي شمس خفيف',
        careItemPrice: 95,
        injectedToWishlist: false,
      },
      {
        id: 'hab_hair_care',
        title: 'تدليك فروة الرأس وتجنب الماء الساخن',
        relatedSymptom: 'hair_fall',
        tier: 'suggested',
        skipCount: 0,
        completedCount: 0,
        lastCompletedDate: null,
        careItemName: 'شامبو لطيف وزيت إكليل الجبل',
        careItemPrice: 80,
        injectedToWishlist: false,
      },
      {
        id: 'hab_cut_sugar',
        title: 'إيقاف السكريات المضافة قبل النوم بـ 4 ساعات',
        relatedSymptom: 'digestion_upset',
        tier: 'suggested',
        skipCount: 0,
        completedCount: 0,
        lastCompletedDate: null,
        careItemName: 'شاي أعشاب مهدئ للهضم',
        careItemPrice: 35,
        injectedToWishlist: false,
      },
    ],
  };
}

export function createDefaultEnabledModules(): EnabledModules {
  return {
    wardrobe: true,
    garage: true,
  };
}

export function createDefaultWardrobeState(
  nowIso: string = new Date().toISOString()
): WardrobeState {
  return {
    items: [],
    scents: [],
    weather: {
      tempC: 21,
      conditionLabel: 'طقس معتدل (محلي)',
      isDay: true,
      source: 'offline_fallback',
      fetchedAt: nowIso,
    },
    selectedOccasion: 'study_work',
    lastOutfitAcceptedAt: null,
  };
}

export function createDefaultGarageState(): GarageState {
  return {
    vehicle: {
      id: 'veh_primary',
      type: 'car',
      name: 'مركبتي الأساسية',
      odometerKm: 42500,
      intervals: [
        {
          key: 'engine_oil',
          label: 'زيت المحرك',
          intervalKm: 8000,
          lastServiceKm: 36500,
          estimatedCost: 240,
        },
        {
          key: 'filters',
          label: 'الفلاتر (هواء / زيت / مكيف)',
          intervalKm: 15000,
          lastServiceKm: 32000,
          estimatedCost: 180,
        },
        {
          key: 'tires',
          label: 'الإطارات',
          intervalKm: 40000,
          lastServiceKm: 16000,
          estimatedCost: 1200,
        },
        {
          key: 'brakes',
          label: 'المكابح / الفرامل',
          intervalKm: 25000,
          lastServiceKm: 24000,
          estimatedCost: 420,
        },
      ],
    },
    logs: [],
  };
}

export function createDefaultQuranState(
  mode: UserMode,
  nowIso: string = new Date().toISOString(),
  options?: {
    trackMode?: QuranTrackMode;
    seasonId?: SeasonId;
  }
): QuranState {
  const tomorrowIso = new Date(new Date(nowIso).getTime() + 24 * 3600_000).toISOString();
  const baseTarget = mode === 'silentRebuild' ? 2 : mode === 'balanced' ? 4 : 10;
  const dailyPagesTarget =
    options?.seasonId === 'ramadan'
      ? mode === 'silentRebuild'
        ? 4
        : mode === 'balanced'
          ? 10
          : 20
      : baseTarget;
  return {
    trackMode: options?.trackMode ?? (mode === 'deepBuild' ? 'hifz_review' : 'reading'),
    dailyPagesTarget,
    pagesReadToday: 0,
    lastReadDateKey: null,
    memorizedUnits: [
      {
        id: 'hifz_default_1',
        surahId: 112,
        surahName: 'الإخلاص والفلق والناس',
        ayahRange: 'المعوذات كاملة',
        ease: 'easy',
        intervalDays: 3,
        repetitionCount: 2,
        lastReviewedAt: nowIso,
        nextReviewAt: nowIso, // Due today gently as starter item
        createdAt: nowIso,
      },
      {
        id: 'hifz_default_2',
        surahId: 67,
        surahName: 'الملك',
        ayahRange: 'الآيات 1–10',
        ease: 'medium',
        intervalDays: 1,
        repetitionCount: 1,
        lastReviewedAt: nowIso,
        nextReviewAt: tomorrowIso,
        createdAt: nowIso,
      },
    ],
    cachedClip: {
      surahId: 94,
      surahName: 'الشرح',
      audioUrl: null,
      verseArabic: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا',
      verseKey: '94:5-6',
      source: 'offline_fallback',
      fetchedAt: nowIso,
    },
    completedReviewsCount: 0,
  };
}

export function createDefaultSeasonState(
  nowIso: string = new Date().toISOString(),
  activeSeason: SeasonId = 'default'
): SeasonState {
  return {
    activeSeason,
    bodySeasonFocus: 'bulk',
    updatedAt: nowIso,
  };
}

export function createDefaultWidgetsConfig(): WidgetsConfig {
  return {
    enabledIds: ['next_prayer', 'focus_timer'],
    pinnedIds: ['next_prayer', 'focus_timer'],
  };
}

/**
 * Pure entry point that converts onboarding answers into the initial MizanState.
 * Applies the Endowed Progress Effect (clarity = 15%, points = 50)
 * and logs the opening Unified Life Ledger event.
 */
export function buildInitialStateFromOnboarding(input: OnboardingInput): MizanState {
  const now = new Date().toISOString();
  const mode = classifyUserMode(input.prayerBaseline, input.struggleIntensity);
  const safeDrives: PrimaryDrive[] =
    input.primaryDrives.length > 0 ? input.primaryDrives : ['spirit_calm'];
  const seasonId: SeasonId = input.seasonId ?? 'default';
  const currency = input.preferredCurrency || input.firstWishlistItem.currency || 'ر.س';

  const anchors = generateStarterAnchorsForMode(mode, safeDrives, input.sleepQuality, {
    dailyMinutesBudget: input.dailyMinutesBudget,
    seasonId,
  });

  const wishlistName = input.firstWishlistItem.name.trim() || 'هدفي الأول';
  const wishlistPrice =
    Number.isFinite(input.firstWishlistItem.price) && input.firstWishlistItem.price > 0
      ? Math.round(input.firstWishlistItem.price)
      : 150;

  const openingEvent = createLifeEvent({
    domain: 'system',
    eventType: 'onboarding_endowed_start',
    clarityDelta: ENDOWED_START_CLARITY,
    pointsDelta: ENDOWED_START_POINTS,
    causalTag: 'بداية متزنة — ضبط ميزانك الشخصي',
    createdAt: now,
  });

  const baseFinance = createDefaultFinanceState();
  const finance: FinanceState =
    typeof input.startingSavings === 'number' && Number.isFinite(input.startingSavings) && input.startingSavings >= 0
      ? { ...baseFinance, availableBalance: Math.round(input.startingSavings) }
      : baseFinance;

  const baseFocus = createDefaultFocusState(input.dailyMinutesBudget);
  const focus: FocusState = {
    ...baseFocus,
    ...(input.weeklyFocusGoal?.trim()
      ? {
          pyramid: {
            ...baseFocus.pyramid,
            week: input.weeklyFocusGoal.trim(),
          },
        }
      : {}),
  };

  const baseQuran = createDefaultQuranState(mode, now, {
    trackMode: input.quranTrackMode,
    seasonId,
  });
  const quran: QuranState =
    typeof input.quranDailyPages === 'number' && input.quranDailyPages > 0
      ? { ...baseQuran, dailyPagesTarget: input.quranDailyPages }
      : baseQuran;

  const baseSeason = createDefaultSeasonState(now, seasonId);
  const season: SeasonState = input.bodyGoalFocus
    ? {
        ...baseSeason,
        bodySeasonFocus: input.bodyGoalFocus === 'lean_cut' ? 'cut' : 'bulk',
      }
    : baseSeason;

  const baseModules = createDefaultEnabledModules();
  const enabledModules: EnabledModules = {
    wardrobe: input.enableWardrobe ?? baseModules.wardrobe,
    garage: input.enableGarage ?? baseModules.garage,
  };

  return {
    version: 6,
    onboarded: true,
    profile: {
      name: input.name.trim() || 'صديقي',
      mode,
      primaryDrives: safeDrives,
      prayerBaseline: input.prayerBaseline,
      struggleIntensity: input.struggleIntensity,
      sleepQuality: input.sleepQuality,
      preferredCurrency: currency,
      energyPeak: input.energyPeak,
      dailyMinutesBudget: input.dailyMinutesBudget,
      dailyRole: input.dailyRole,
      mainDistraction: input.mainDistraction,
      spendingStyle: input.spendingStyle,
      createdAt: now,
    },
    clarity: ENDOWED_START_CLARITY,
    points: ENDOWED_START_POINTS,
    anchors,
    wishlist: [
      {
        id: createEventId('wish'),
        name: wishlistName,
        price: wishlistPrice,
        currency,
        targetPoints: FIRST_WISHLIST_TARGET_POINTS,
        tier: 2,
        unlockedAt: null,
        createdAt: now,
      },
    ],
    lifeEvents: [openingEvent],
    spirit: createDefaultSpiritState(mode, input.cityLocation),
    shield: createDefaultShieldState(now),
    finance,
    body: createDefaultBodyState(),
    focus,
    health: createDefaultHealthState(),
    enabledModules,
    wardrobe: createDefaultWardrobeState(now),
    garage: createDefaultGarageState(),
    quran,
    season,
    weeklyDiagnosis: null,
    widgets: createDefaultWidgetsConfig(),
    radarDismissedIds: [],
    updatedAt: now,
  };
}
