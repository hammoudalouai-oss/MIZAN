import {
  AZM_EXERCISE_LIBRARY_V2,
  EQUIPMENT_AR_TO_EN,
  EQUIPMENT_EN_TO_AR,
  buildLibraryMuscleResolver,
  collapse28To6Groups,
  computeBestE1RMFromSets,
  detectDeload,
  findExerciseV2,
  getPrimaryGroup6ForExercise,
  getSecondaryGroups6ForExercise,
  muscleRecovery,
  weeklyVolume,
  type DeloadDetectionResult,
  type EngineWorkoutSession,
  type ExerciseV2,
  type MuscleId,
  type MuscleRecoveryItem,
  type MuscleVolumeItem,
  type TrainingSetInput,
} from '@mizan/training';
import type { ExerciseMotionType } from '../components/Exercise3DAnimation';
import {
  formatLatinArabicDate,
  isoToLocalDateKey,
  kgToDisplay,
  localDateKey,
  type AzmSetType,
  type AzmUnit,
  type CoreSetDetail,
} from '../core/workoutSession';

export type MuscleGroupId = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core';

export interface AzmExerciseDef {
  id: string;
  nameAr: string;
  nameEn: string;
  muscle: MuscleGroupId;
  equipment: 'بار' | 'دمبل' | 'جهاز' | 'وزن الجسم' | 'كابل';
  tip?: string;
  motionType?: ExerciseMotionType;
  isCustom?: boolean;
  v2?: ExerciseV2;
}

const TEMPLATE_TO_LEGACY_MOTION: Record<string, ExerciseMotionType> = {
  horizontal_press: 'push_horizontal',
  incline_press: 'push_incline',
  fly: 'push_horizontal',
  dip: 'tricep',
  vertical_pull: 'pull_vertical',
  horizontal_row: 'row_horizontal',
  hinge: 'hinge',
  vertical_press: 'press_overhead',
  lateral_raise: 'press_overhead',
  shrug: 'row_horizontal',
  curl: 'curl',
  triceps_extension: 'tricep',
  carry: 'curl',
  squat: 'squat',
  lunge: 'squat',
  hip_thrust: 'hinge',
  calf_raise: 'squat',
  crunch: 'core_plank',
  plank: 'core_plank',
  rotation: 'core_plank',
};

export function toExerciseV2(
  ex: AzmExerciseDef,
  customExercises?: AzmExerciseDef[]
): ExerciseV2 {
  if (ex.v2) return ex.v2;
  const matched = findExerciseV2(
    ex.id,
    ex.nameEn,
    customExercises?.map((c) => c.v2).filter((x): x is ExerciseV2 => Boolean(x))
  );
  if (matched) return matched;

  const fallbackMuscles: Record<MuscleGroupId, ExerciseV2['muscles']> = {
    chest: { pectoralis_major_sternal: 'primary', deltoid_anterior: 'secondary' },
    back: { latissimus_dorsi: 'primary', rhomboids: 'secondary' },
    shoulders: { deltoid_lateral: 'primary', deltoid_anterior: 'secondary' },
    arms: { biceps_brachii: 'primary', triceps_lateral_medial: 'secondary' },
    legs: { quadriceps: 'primary', gluteus_maximus: 'secondary' },
    core: { rectus_abdominis: 'primary', transverse_abdominis: 'secondary' },
  };
  return {
    id: ex.id,
    nameAr: ex.nameAr,
    nameEn: ex.nameEn,
    equipment: EQUIPMENT_AR_TO_EN[ex.equipment] ?? 'barbell',
    muscles: fallbackMuscles[ex.muscle] ?? { rectus_abdominis: 'primary' },
    template:
      ex.muscle === 'chest'
        ? 'horizontal_press'
        : ex.muscle === 'back'
          ? 'horizontal_row'
          : ex.muscle === 'shoulders'
            ? 'vertical_press'
            : ex.muscle === 'arms'
              ? 'curl'
              : ex.muscle === 'legs'
                ? 'squat'
                : 'plank',
    params: { stance: 'standard', tempo: '2-1-2' },
    repRange: [8, 12],
    incrementKg: 2.5,
    targetRpe: 8,
    tip: ex.tip,
    isCustom: ex.isCustom,
  };
}

export function getExerciseMotionType(ex: AzmExerciseDef): ExerciseMotionType {
  if (ex.motionType) return ex.motionType;
  if (ex.v2?.template && TEMPLATE_TO_LEGACY_MOTION[ex.v2.template]) {
    return TEMPLATE_TO_LEGACY_MOTION[ex.v2.template];
  }
  const l = `${ex.id} ${ex.nameEn}`.toLowerCase();
  if (/incline/.test(l) && ex.muscle === 'chest') return 'push_incline';
  if (ex.muscle === 'chest') return 'push_horizontal';
  if (/deadlift|rdl|hip_thrust|extension/.test(l)) return 'hinge';
  if (/pulldown|pullup|pull-up|chin/.test(l)) return 'pull_vertical';
  if (ex.muscle === 'back') return 'row_horizontal';
  if (/squat|press|lunge|calf|goblet/.test(l) && ex.muscle === 'legs') return 'squat';
  if (ex.muscle === 'legs') return 'squat';
  if (/curl/.test(l)) return 'curl';
  if (/tricep|skull|dip/.test(l)) return 'tricep';
  if (ex.muscle === 'shoulders') return 'press_overhead';
  if (ex.muscle === 'arms') return 'curl';
  return 'core_plank';
}

export function getSecondaryMuscles(ex: AzmExerciseDef): MuscleGroupId[] {
  if (ex.v2) return getSecondaryGroups6ForExercise(ex.v2);
  switch (ex.muscle) {
    case 'chest':
      return ['shoulders', 'arms'];
    case 'back':
      return ['arms', 'shoulders'];
    case 'shoulders':
      return ['arms', 'core'];
    case 'legs':
      return ['core', 'back'];
    case 'arms':
      return ['shoulders'];
    case 'core':
    default:
      return ['back'];
  }
}

export interface AzmRoutineTemplate {
  id: string;
  title: string;
  subtitle: string;
  exerciseIds: string[];
}

export interface AzmWorkoutRecord {
  id: string;
  createdAt: string;
  muscles: MuscleGroupId[];
  exercises: Array<{
    exerciseId?: string;
    name: string;
    sets: number;
    reps: number;
    weightKg: number;
    setDetails?: CoreSetDetail[];
  }>;
  totalVolumeKg: number;
  durationSec?: number;
}

export const MUSCLE_LABELS: Record<MuscleGroupId, string> = {
  chest: 'الصدر',
  back: 'الظهر',
  shoulders: 'الأكتاف',
  arms: 'الذراعين',
  legs: 'الأرجل',
  core: 'البطن والجذع',
};

export const AZM_EXERCISE_LIBRARY: AzmExerciseDef[] = AZM_EXERCISE_LIBRARY_V2.map((v2) => ({
  id: v2.id,
  nameAr: v2.nameAr,
  nameEn: v2.nameEn,
  muscle: getPrimaryGroup6ForExercise(v2),
  equipment: EQUIPMENT_EN_TO_AR[v2.equipment],
  tip: v2.tip,
  motionType: TEMPLATE_TO_LEGACY_MOTION[v2.template],
  v2,
}));

export const AZM_ROUTINE_TEMPLATES: AzmRoutineTemplate[] = [
  {
    id: 'push',
    title: 'دفع (Push)',
    subtitle: 'صدر · أكتاف · ترايسبس',
    exerciseIds: ['bench_press', 'incline_db', 'ohp', 'lateral_raise', 'tricep_pushdown'],
  },
  {
    id: 'pull',
    title: 'سحب (Pull)',
    subtitle: 'ظهر · كتف خلفي · بايسبس',
    exerciseIds: ['pullups', 'barbell_row', 'lat_pulldown', 'face_pull', 'ez_bar_curl'],
  },
  {
    id: 'legs',
    title: 'أرجل (Legs)',
    subtitle: 'كوادز · خلفية · سمانة',
    exerciseIds: ['squat', 'rdl', 'leg_press', 'leg_curl', 'standing_calf'],
  },
  {
    id: 'upper',
    title: 'علوي متكامل',
    subtitle: 'صدر · ظهر · أكتاف · ذراع',
    exerciseIds: ['flat_db_press', 'seated_cable_row', 'db_shoulder_press', 'hammer_curl', 'overhead_tricep'],
  },
];

/** Epley formula for estimated 1-Rep Max */
export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weightKg);
  return Math.round(weightKg * (1 + reps / 30));
}

/** Barbell plate calculator per side (standard 20kg Olympic bar) */
export function calculatePlatesPerSide(targetTotalKg: number, barKg = 20): number[] {
  const perSide = (targetTotalKg - barKg) / 2;
  if (perSide <= 0) return [];
  const available = [25, 20, 15, 10, 5, 2.5, 1.25];
  const plates: number[] = [];
  let remaining = Math.round(perSide * 100) / 100;

  for (const plate of available) {
    while (remaining >= plate - 0.001) {
      plates.push(plate);
      remaining = Math.round((remaining - plate) * 100) / 100;
    }
  }
  return plates;
}

export function getLastExerciseSnapshot(
  history: AzmWorkoutRecord[],
  exerciseNameEn: string
): { weightKg: number; reps: number; dateLabel: string } | null {
  const lower = exerciseNameEn.toLowerCase();
  for (const w of history) {
    const match = w.exercises.find((e) => e.name.toLowerCase() === lower);
    if (match) {
      return {
        weightKg: match.weightKg,
        reps: match.reps,
        dateLabel: formatLatinArabicDate(w.createdAt),
      };
    }
  }
  return null;
}

export function suggestProgressiveTarget(
  lastWeightKg: number,
  lastReps: number,
  unit: AzmUnit = 'kg'
): { weightKg: number; reps: number; label: string } {
  if (lastReps >= 12) {
    const nextKg = lastWeightKg + 2.5;
    const disp = kgToDisplay(nextKg, unit);
    const inc = unit === 'lbs' ? '+5' : '+2.5';
    return {
      weightKg: nextKg,
      reps: 8,
      label: `${inc} ${unit} (${disp} × 8)`,
    };
  }
  const disp = kgToDisplay(lastWeightKg, unit);
  return {
    weightKg: lastWeightKg,
    reps: lastReps + 1,
    label: `+1 تكرار (${disp} ${unit} × ${lastReps + 1})`,
  };
}

function sanitizeCsvCell(val: string): string {
  const escaped = val.replace(/"/g, '""');
  return /^[=+\-@]/.test(escaped) ? `'${escaped}` : escaped;
}

export function buildAzmCsvExport(history: AzmWorkoutRecord[]): string {
  const rows = ['Date,Workout Name,Exercise Name,Sets,Reps,Weight (kg)'];
  for (const w of history) {
    const date = isoToLocalDateKey(w.createdAt);
    for (const ex of w.exercises) {
      const safeName = sanitizeCsvCell(ex.name);
      rows.push(`${date},"AZM Session","${safeName}",${ex.sets},${ex.reps},${ex.weightKg}`);
    }
  }
  return rows.join('\n');
}

export interface AzmBodyMeasurement {
  id: string;
  dateKey: string;
  weightKg: number;
  waistCm?: number;
  armCm?: number;
}

export function toEngineWorkouts(history: AzmWorkoutRecord[]): EngineWorkoutSession[] {
  return history.map((w) => ({
    id: w.id,
    createdAt: w.createdAt,
    exercises: w.exercises.map((ex) => {
      const sets: TrainingSetInput[] =
        ex.setDetails && ex.setDetails.length > 0
          ? ex.setDetails.map((sd) => ({
              weightKg: sd.weightKg,
              reps: sd.reps,
              rpe: sd.rpe,
              type: sd.type as AzmSetType,
              done: sd.done,
            }))
          : Array.from({ length: Math.max(1, ex.sets || 1) }, () => ({
              weightKg: ex.weightKg,
              reps: ex.reps,
              type: 'working' as const,
              done: true,
            }));
      return {
        exerciseId: ex.exerciseId,
        name: ex.name,
        sets,
      };
    }),
  }));
}

export interface AzmAnalyticsSummary {
  totalWorkouts: number;
  totalVolumeKg: number;
  muscleSessionCounts: Record<MuscleGroupId, number>;
  muscleSetsCounts: Record<MuscleGroupId, number>;
  muscleVolumeKg: Record<MuscleGroupId, number>;
  muscleRecoveryPercents: Record<MuscleGroupId, number>;
  recovery28: Record<MuscleId, MuscleRecoveryItem>;
  weeklyVolume28: Record<MuscleId, MuscleVolumeItem>;
  deload: DeloadDetectionResult;
  e1rmTrends: Array<{
    exerciseName: string;
    points: Array<{ dateKey: string; e1rmKg: number }>;
  }>;
  personalRecords: Array<{
    exerciseName: string;
    bestWeightKg: number;
    best1RM: number;
  }>;
}

export function computeAzmAnalytics(
  history: AzmWorkoutRecord[],
  nowMs: number = Date.now(),
  options?: {
    customExercises?: AzmExerciseDef[];
    lastDeloadAtMs?: number | null;
    lowMizanReadinessLast5Days?: boolean;
  }
): AzmAnalyticsSummary {
  const muscleSessionCounts: Record<MuscleGroupId, number> = {
    chest: 0,
    back: 0,
    shoulders: 0,
    arms: 0,
    legs: 0,
    core: 0,
  };
  const muscleSetsCounts: Record<MuscleGroupId, number> = {
    chest: 0,
    back: 0,
    shoulders: 0,
    arms: 0,
    legs: 0,
    core: 0,
  };
  const muscleVolumeKg: Record<MuscleGroupId, number> = {
    chest: 0,
    back: 0,
    shoulders: 0,
    arms: 0,
    legs: 0,
    core: 0,
  };

  const prMap = new Map<string, { bestWeightKg: number; best1RM: number }>();
  const trendMap = new Map<string, Array<{ dateKey: string; e1rmKg: number; ts: number }>>();
  let totalVolumeKg = 0;

  for (const w of history) {
    totalVolumeKg += w.totalVolumeKg || 0;
    const dateKey = isoToLocalDateKey(w.createdAt);
    const ts = Date.parse(w.createdAt) || 0;

    for (const m of w.muscles) {
      if (m in muscleSessionCounts) {
        muscleSessionCounts[m] += 1;
      }
    }

    for (const ex of w.exercises) {
      const inferred = inferMuscle(ex.name);
      muscleSetsCounts[inferred] += Math.max(0, ex.sets || 0);
      muscleVolumeKg[inferred] += Math.round((ex.sets || 0) * (ex.reps || 0) * (ex.weightKg || 0));

      const setsInput: TrainingSetInput[] =
        ex.setDetails && ex.setDetails.length > 0
          ? ex.setDetails
          : Array.from({ length: Math.max(1, ex.sets) }, () => ({
              weightKg: ex.weightKg,
              reps: ex.reps,
              type: 'working' as const,
              done: true,
            }));

      // Exclude low-confidence (>12 eff reps) from PR/e1RM trends cleanly
      const { bestE1RMKg } = computeBestE1RMFromSets(setsInput);
      const fallback1RM = bestE1RMKg > 0 ? bestE1RMKg : estimateOneRepMax(ex.weightKg, ex.reps);

      if (bestE1RMKg > 0) {
        const series = trendMap.get(ex.name) ?? [];
        series.push({ dateKey, e1rmKg: bestE1RMKg, ts });
        trendMap.set(ex.name, series);
      }

      const existing = prMap.get(ex.name);
      if (!existing) {
        prMap.set(ex.name, { bestWeightKg: ex.weightKg, best1RM: fallback1RM });
      } else {
        prMap.set(ex.name, {
          bestWeightKg: Math.max(existing.bestWeightKg, ex.weightKg),
          best1RM: Math.max(existing.best1RM, fallback1RM),
        });
      }
    }
  }

  const customV2 = (options?.customExercises ?? [])
    .map((c) => toExerciseV2(c))
    .filter(Boolean);
  const resolver = buildLibraryMuscleResolver(customV2);
  const engineWorkouts = toEngineWorkouts(history);

  const recovery28 = muscleRecovery(engineWorkouts, nowMs, 1.0, resolver);
  const weeklyVolume28 = weeklyVolume(engineWorkouts, nowMs, resolver);
  const muscleRecoveryPercents = collapse28To6Groups(recovery28);
  const deload = detectDeload({
    workouts: engineWorkouts,
    nowMs,
    lastDeloadAtMs: options?.lastDeloadAtMs ?? null,
    lowMizanReadinessLast5Days: options?.lowMizanReadinessLast5Days ?? false,
    resolver,
  });

  const personalRecords = Array.from(prMap.entries())
    .map(([exerciseName, stats]) => ({ exerciseName, ...stats }))
    .sort((a, b) => b.best1RM - a.best1RM)
    .slice(0, 12);

  const e1rmTrends = Array.from(trendMap.entries())
    .filter(([, pts]) => pts.length >= 2)
    .map(([exerciseName, pts]) => ({
      exerciseName,
      points: pts
        .sort((a, b) => a.ts - b.ts)
        .slice(-6)
        .map(({ dateKey, e1rmKg }) => ({ dateKey, e1rmKg })),
    }))
    .slice(0, 5);

  return {
    totalWorkouts: history.length,
    totalVolumeKg: Math.round(totalVolumeKg),
    muscleSessionCounts,
    muscleSetsCounts,
    muscleVolumeKg,
    muscleRecoveryPercents,
    recovery28,
    weeklyVolume28,
    deload,
    e1rmTrends,
    personalRecords,
  };
}

function inferMuscle(name: string): MuscleGroupId {
  const l = name.toLowerCase();
  if (/bench|chest|fly|pec|push|صدر/.test(l)) return 'chest';
  if (/row|pull|deadlift|lat|back|ظهر/.test(l)) return 'back';
  if (/shoulder|ohp|lateral|delt|arnold|كتف/.test(l)) return 'shoulders';
  if (/curl|tricep|bicep|skull|arm|ذراع/.test(l)) return 'arms';
  if (/squat|leg|rdl|lunge|calf|hip|أرجل/.test(l)) return 'legs';
  return 'core';
}

export function parseAzmCsvImport(csvText: string): AzmWorkoutRecord[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const header = lines[0].toLowerCase().split(',').map((h) => h.replace(/"/g, '').trim());
  const dateIdx = header.findIndex((h) => h.includes('date'));
  const exIdx = header.findIndex((h) => h.includes('exercise'));
  const weightIdx = header.findIndex((h) => h.includes('weight'));
  const repsIdx = header.findIndex((h) => h.includes('rep'));
  if (exIdx === -1) return [];

  const grouped = new Map<
    string,
    Map<string, { sets: number; repsSum: number; maxWeight: number }>
  >();

  const fallbackDate = localDateKey();

  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const dateStr = (dateIdx >= 0 ? cols[dateIdx] : '')?.slice(0, 10) || fallbackDate;
    const exName = cols[exIdx];
    if (!exName) continue;
    const w = weightIdx >= 0 ? Math.max(0, Number(cols[weightIdx]) || 0) : 0;
    const r = repsIdx >= 0 ? Math.max(1, Number(cols[repsIdx]) || 10) : 10;

    const exMap = grouped.get(dateStr) ?? new Map();
    const cur = exMap.get(exName) ?? { sets: 0, repsSum: 0, maxWeight: 0 };
    exMap.set(exName, {
      sets: cur.sets + 1,
      repsSum: cur.repsSum + r,
      maxWeight: Math.max(cur.maxWeight, w),
    });
    grouped.set(dateStr, exMap);
  }

  const out: AzmWorkoutRecord[] = [];
  grouped.forEach((exMap, dateStr) => {
    const exercises: AzmWorkoutRecord['exercises'] = [];
    const muscles = new Set<MuscleGroupId>();
    let totalVol = 0;

    exMap.forEach((stats, name) => {
      const avgReps = Math.round(stats.repsSum / Math.max(1, stats.sets));
      exercises.push({
        name,
        sets: stats.sets,
        reps: avgReps,
        weightKg: stats.maxWeight,
      });
      muscles.add(inferMuscle(name));
      totalVol += stats.sets * avgReps * stats.maxWeight;
    });

    const parsedDate = new Date(`${dateStr}T12:00:00`);
    const createdAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    out.push({
      id: `azm_csv_${dateStr}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt,
      muscles: Array.from(muscles),
      exercises,
      totalVolumeKg: Math.round(totalVol),
    });
  });

  return out;
}
