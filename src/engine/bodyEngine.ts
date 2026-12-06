import type {
  DailyHydrationLog,
  DailySleepLog,
  ExerciseSetEntry,
  MuscleGroupId,
  WishlistItem,
  WorkoutLog,
  WorkoutRating,
  WorkoutSplitId,
} from '../types/mizan';
import { createEventId } from './pointsEngine';
import { localDateKey } from '../utils/dateKey';

export const MUSCLE_LABELS: Record<MuscleGroupId, string> = {
  chest: 'الصدر',
  back: 'الظهر',
  shoulders: 'الأكتاف',
  arms: 'الذراعين',
  legs: 'الأرجل',
  core: 'المعدة',
};

export const WORKOUT_SPLIT_PRESETS: Array<{
  id: WorkoutSplitId;
  label: string;
  defaultMuscles: MuscleGroupId[];
}> = [
  { id: 'push', label: 'دفع (Push)', defaultMuscles: ['chest', 'shoulders', 'arms'] },
  { id: 'pull', label: 'سحب (Pull)', defaultMuscles: ['back', 'arms'] },
  { id: 'legs', label: 'أرجل (Legs)', defaultMuscles: ['legs', 'core'] },
  {
    id: 'full_body',
    label: 'جسم كامل',
    defaultMuscles: ['chest', 'back', 'legs', 'shoulders'],
  },
  { id: 'home_cardio', label: 'منزلي / كارديو', defaultMuscles: ['core', 'legs'] },
  { id: 'custom', label: 'مخصص', defaultMuscles: ['chest', 'back'] },
];

export const WORKOUT_RATING_OPTIONS: Array<{
  id: WorkoutRating;
  label: string;
  points: number;
  clarityDelta: number;
}> = [
  { id: 'full', label: 'تمرين كامل', points: 70, clarityDelta: 8 },
  { id: 'light', label: 'معدّل / خفيف', points: 45, clarityDelta: 5 },
  { id: 'active_rest', label: 'يوم راحة استشفائي', points: 60, clarityDelta: 6 },
];

const BASE_RECOVERY_HOURS: Record<MuscleGroupId, number> = {
  chest: 64,
  back: 68,
  legs: 72,
  shoulders: 52,
  arms: 48,
  core: 48,
};

export interface MuscleRecoveryStatus {
  muscle: MuscleGroupId;
  label: string;
  recoveryPercent: number;
  lastTrainedAt: string | null;
  hoursSinceTrained: number | null;
  readyToTrain: boolean;
  statusText: string;
}

export function calculateMuscleRecovery(
  workouts: WorkoutLog[],
  sleepLogs: DailySleepLog[],
  hydrationLogs: DailyHydrationLog[],
  now: Date = new Date()
): Record<MuscleGroupId, MuscleRecoveryStatus> {
  const nowMs = now.getTime();
  const todayKey = localDateKey(now);

  // Latest sleep hours (default 7h if unlogged)
  const sortedSleep = [...sleepLogs].sort((a, b) =>
    b.loggedAt.localeCompare(a.loggedAt)
  );
  const latestSleepHours = sortedSleep[0]?.hours ?? 7;
  const todayHydrated = hydrationLogs.some(
    (h) => h.dateKey === todayKey && h.completed
  );

  // Sleep < 6h slows recovery by 30%; hydration/protein boosts by 15%
  let speedMultiplier = 1;
  if (latestSleepHours < 6) {
    speedMultiplier *= 0.7;
  } else if (latestSleepHours >= 7.5) {
    speedMultiplier *= 1.08;
  }
  if (todayHydrated) {
    speedMultiplier *= 1.15;
  }

  const allMuscles: MuscleGroupId[] = [
    'chest',
    'back',
    'shoulders',
    'arms',
    'legs',
    'core',
  ];

  const result = {} as Record<MuscleGroupId, MuscleRecoveryStatus>;

  for (const muscle of allMuscles) {
    // Active rest does not induce muscle fatigue
    const relevantWorkouts = workouts
      .filter(
        (w) =>
          w &&
          w.rating !== 'active_rest' &&
          Array.isArray(w.muscles) &&
          w.muscles.includes(muscle) &&
          typeof w.createdAt === 'string' &&
          Number.isFinite(Date.parse(w.createdAt))
      )
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const latest = relevantWorkouts[0];
    if (!latest) {
      result[muscle] = {
        muscle,
        label: MUSCLE_LABELS[muscle],
        recoveryPercent: 100,
        lastTrainedAt: null,
        hoursSinceTrained: null,
        readyToTrain: true,
        statusText: 'جاهزة للتمرين بالكامل',
      };
      continue;
    }

    const latestMs = Date.parse(latest.createdAt);
    const elapsedHours = Number.isFinite(latestMs)
      ? Math.max(0, (nowMs - latestMs) / 3600_000)
      : 0;
    const effectiveHours = elapsedHours * speedMultiplier;
    const baseHours = BASE_RECOVERY_HOURS[muscle];
    const pct = Math.min(100, Math.round((effectiveHours / baseHours) * 100));
    const readyToTrain = pct >= 85;

    let statusText = 'في طور الاستشفاء الهادئ';
    if (pct >= 85) {
      statusText = 'جاهزة للتمرين';
    } else if (pct < 35) {
      statusText = 'تحتاج راحة وتغذية الآن';
    }

    result[muscle] = {
      muscle,
      label: MUSCLE_LABELS[muscle],
      recoveryPercent: pct,
      lastTrainedAt: latest.createdAt,
      hoursSinceTrained: Math.round(elapsedHours),
      readyToTrain,
      statusText,
    };
  }

  return result;
}

export interface GearCatalogEntry {
  id: string;
  name: string;
  price: number;
  reason: string;
}

const GEAR_CATALOG: GearCatalogEntry[] = [
  {
    id: 'gear_creatine',
    name: 'كرياتين مونوهيدرات',
    price: 140,
    reason: 'أتممت 3 أسابيع من الالتزام الرياضي (9+ حصص)',
  },
  {
    id: 'gear_straps',
    name: 'سترابس للسحب',
    price: 65,
    reason: 'تقدّم مستمر في تمارين السحب والظهر',
  },
  {
    id: 'gear_belt',
    name: 'حزام تمرين',
    price: 190,
    reason: 'وصولك لمستوى متقدم في الأوزان والاستمرارية',
  },
];

export function autoUnlockGear(
  workouts: WorkoutLog[],
  alreadyUnlockedIds: string[],
  existingWishlist: WishlistItem[],
  currency: string = 'ر.س'
): {
  newlyUnlockedIds: string[];
  unlockedCatalogEntries: GearCatalogEntry[];
  injectedWishlistItems: WishlistItem[];
} {
  const realSessions = workouts.filter((w) => w.rating !== 'active_rest');
  const pullSessions = realSessions.filter(
    (w) => w.split === 'pull' || w.muscles.includes('back')
  );
  const maxWeight = realSessions.reduce((acc, w) => {
    const localMax = (w.exercises ?? []).reduce(
      (m, ex) => Math.max(m, ex.weightKg || 0),
      0
    );
    return Math.max(acc, localMax);
  }, 0);

  const eligibleIds: string[] = [];
  if (realSessions.length >= 9) {
    eligibleIds.push('gear_creatine');
  }
  if (pullSessions.length >= 3 || maxWeight >= 50) {
    eligibleIds.push('gear_straps');
  }
  if (realSessions.length >= 12 || maxWeight >= 80) {
    eligibleIds.push('gear_belt');
  }

  const newlyUnlockedIds = eligibleIds.filter(
    (id) => !alreadyUnlockedIds.includes(id)
  );
  const unlockedCatalogEntries = GEAR_CATALOG.filter((g) =>
    newlyUnlockedIds.includes(g.id)
  );

  const nowIso = new Date().toISOString();
  const injectedWishlistItems: WishlistItem[] = [];

  for (const gear of unlockedCatalogEntries) {
    const alreadyInList = existingWishlist.some(
      (w) => w.name.trim() === gear.name.trim()
    );
    if (!alreadyInList) {
      injectedWishlistItems.push({
        id: createEventId('wish_gear'),
        name: gear.name,
        price: gear.price,
        currency,
        targetPoints: 0, // Unlocked directly via training consistency
        tier: 2,
        unlockedAt: nowIso,
        createdAt: nowIso,
      });
    }
  }

  return {
    newlyUnlockedIds,
    unlockedCatalogEntries,
    injectedWishlistItems,
  };
}

export function inferMuscleFromExerciseName(name: string): MuscleGroupId {
  const lower = name.toLowerCase();
  if (/bench|chest|push|fly|dip|صدر|ضغط/.test(lower)) return 'chest';
  if (/row|pull|deadlift|lat|chin|سحب|ظهر/.test(lower)) return 'back';
  if (/squat|leg|lunge|calf|rdl|أرجل|سكوات/.test(lower)) return 'legs';
  if (/shoulder|ohp|lateral|press|كتف|أكتاف/.test(lower)) return 'shoulders';
  if (/curl|tricep|bicep|arm|ذراع|باي|تراي/.test(lower)) return 'arms';
  return 'core';
}

/**
 * Parses Lyfta / Strong / generic workout CSV exports cleanly into WorkoutLogs.
 */
export function parseWorkoutCsv(csvText: string): WorkoutLog[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headerCols = lines[0]
    .split(',')
    .map((c) => c.replace(/^"|"$/g, '').trim().toLowerCase());

  const dateIdx = headerCols.findIndex((h) => h.includes('date') || h.includes('تاريخ'));
  const exIdx = headerCols.findIndex(
    (h) => h.includes('exercise') || h.includes('تمرين') || h.includes('name')
  );
  const weightIdx = headerCols.findIndex(
    (h) => h.includes('weight') || h.includes('وزن')
  );
  const repsIdx = headerCols.findIndex((h) => h.includes('rep') || h.includes('عد'));

  const groupedByDate = new Map<
    string,
    { muscles: Set<MuscleGroupId>; exercises: ExerciseSetEntry[] }
  >();

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i]
      .split(',')
      .map((c) => c.replace(/^"|"$/g, '').trim());
    if (cols.length < 2) continue;

    const rawDate =
      dateIdx >= 0 && cols[dateIdx]
        ? cols[dateIdx].slice(0, 10)
        : localDateKey();

    const exName =
      (exIdx >= 0 ? cols[exIdx] : cols[1]) || 'تمرين مستورد';
    const weight = weightIdx >= 0 ? Number.parseFloat(cols[weightIdx]) || 0 : 0;
    const reps = repsIdx >= 0 ? Number.parseInt(cols[repsIdx], 10) || 10 : 10;

    if (!groupedByDate.has(rawDate)) {
      groupedByDate.set(rawDate, { muscles: new Set(), exercises: [] });
    }
    const bucket = groupedByDate.get(rawDate)!;
    bucket.muscles.add(inferMuscleFromExerciseName(exName));
    bucket.exercises.push({
      name: exName,
      sets: 1,
      reps,
      weightKg: weight,
    });
  }

  const parsedWorkouts: WorkoutLog[] = [];
  groupedByDate.forEach((val, dateStr) => {
    const parsedDate = new Date(dateStr);
    const iso = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    parsedWorkouts.push({
      id: createEventId('wrk_csv'),
      split: 'custom',
      muscles: Array.from(val.muscles),
      rating: 'full',
      exercises: val.exercises.slice(0, 12),
      source: 'csv',
      pointsAwarded: 70,
      createdAt: iso,
    });
  });

  return parsedWorkouts;
}
