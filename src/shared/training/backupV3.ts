import type { ExerciseV2, LegacyMuscleGroup } from './trainingScience';

export type BackupSetType = 'working' | 'warmup' | 'dropset' | 'failure';

export interface BackupSetDetailV3 {
  weightKg: number;
  reps: number;
  rpe?: number;
  type: BackupSetType;
  done: boolean;
  restSec?: number;
  notes?: string;
}

export interface BackupExerciseEntryV3 {
  exerciseId?: string;
  name: string;
  sets: number;
  reps: number;
  weightKg: number;
  setDetails?: BackupSetDetailV3[];
}

export interface BackupWorkoutV3 {
  id: string;
  createdAt: string;
  muscles: LegacyMuscleGroup[];
  exercises: BackupExerciseEntryV3[];
  totalVolumeKg: number;
  durationSec?: number;
  rpeAvg?: number;
}

export interface BackupRoutineV3 {
  id: string;
  title: string;
  subtitle: string;
  exerciseIds: string[];
}

export interface BackupMeasurementV3 {
  id: string;
  dateKey: string;
  weightKg: number;
  waistCm?: number;
  armCm?: number;
}

export interface BackupPrEntryV3 {
  exerciseName: string;
  exerciseId?: string;
  bestWeightKg: number;
  bestE1RMKg: number;
}

export interface BackupDeloadRecordV3 {
  id: string;
  appliedAt: string;
  endsAt: string;
  reasons: string[];
}

export interface MizanAzmBackupV3 {
  schemaVersion: 3;
  sourceApp: 'azm' | 'mizan';
  exportedAt: string;
  unit: 'kg' | 'lbs';
  workouts: BackupWorkoutV3[];
  customExercises: ExerciseV2[];
  routines: BackupRoutineV3[];
  measurements: BackupMeasurementV3[];
  prHistory: BackupPrEntryV3[];
  deloadHistory: BackupDeloadRecordV3[];
  preferences: {
    unit: 'kg' | 'lbs';
    defaultRestSec?: number;
    hapticsEnabled?: boolean;
  };
}

export const MAX_BACKUP_V3_BYTES = 10 * 1024 * 1024; // 10 MB

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function hasForbiddenObjectKeys(value: unknown, depth = 0): boolean {
  if (depth > 32 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenObjectKeys(item, depth + 1));
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    const child = (value as Record<string, unknown>)[key];
    if (hasForbiddenObjectKeys(child, depth + 1)) return true;
  }
  return false;
}

export function buildBackupV3(input: {
  sourceApp: 'azm' | 'mizan';
  unit: 'kg' | 'lbs';
  workouts: BackupWorkoutV3[];
  customExercises?: ExerciseV2[];
  routines?: BackupRoutineV3[];
  measurements?: BackupMeasurementV3[];
  prHistory?: BackupPrEntryV3[];
  deloadHistory?: BackupDeloadRecordV3[];
  preferences?: MizanAzmBackupV3['preferences'];
}): MizanAzmBackupV3 {
  // Recovery is NEVER exported — always recomputed from sessions on each side
  return {
    schemaVersion: 3,
    sourceApp: input.sourceApp,
    exportedAt: new Date().toISOString(),
    unit: input.unit,
    workouts: input.workouts,
    customExercises: input.customExercises ?? [],
    routines: input.routines ?? [],
    measurements: input.measurements ?? [],
    prHistory: input.prHistory ?? [],
    deloadHistory: input.deloadHistory ?? [],
    preferences: input.preferences ?? { unit: input.unit },
  };
}

export interface BackupV3Preview {
  workoutCount: number;
  totalSetCount: number;
  customExerciseCount: number;
  routineCount: number;
  measurementCount: number;
  deloadCount: number;
  exportedAt: string;
  sourceApp: 'azm' | 'mizan';
}

export type BackupV3ParseResult =
  | { ok: true; backup: MizanAzmBackupV3; preview: BackupV3Preview }
  | { ok: false; errorAr: string };

export function parseAndValidateBackupV3(rawText: string): BackupV3ParseResult {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, errorAr: 'الملف فارغ أو غير مقروء.' };
  }
  if (rawText.length > MAX_BACKUP_V3_BYTES) {
    return { ok: false, errorAr: 'حجم ملف النسخة يتجاوز الحد الأقصى المسموح (10 ميجابايت).' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, errorAr: 'تنسيق JSON غير صالح.' };
  }

  if (hasForbiddenObjectKeys(parsed)) {
    return { ok: false, errorAr: 'تم رفض الملف لاحتوائه على مفاتيح غير آمنة.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, errorAr: 'بنية النسخة الاحتياطية غير صالحة.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== 3) {
    return { ok: false, errorAr: 'نسخة الملف غير متوافقة (المطلوب Schema v3).' };
  }
  if (!Array.isArray(obj.workouts)) {
    return { ok: false, errorAr: 'سجل التمارين مفقود في الملف.' };
  }

  const safeWorkouts: BackupWorkoutV3[] = [];
  let totalSetCount = 0;

  for (const w of obj.workouts) {
    if (!w || typeof w !== 'object') continue;
    const rec = w as Record<string, unknown>;
    if (typeof rec.id !== 'string' || !rec.id.trim()) continue;
    const ms = typeof rec.createdAt === 'string' ? Date.parse(rec.createdAt) : NaN;
    if (!Number.isFinite(ms)) continue;
    if (!Array.isArray(rec.exercises)) continue;

    const exercises: BackupExerciseEntryV3[] = [];
    for (const ex of rec.exercises) {
      if (!ex || typeof ex !== 'object') continue;
      const eRec = ex as Record<string, unknown>;
      if (typeof eRec.name !== 'string' || !eRec.name.trim()) continue;
      const setsNum = Math.max(0, Math.min(50, Math.round(Number(eRec.sets) || 0)));
      const repsNum = Math.max(0, Math.min(200, Math.round(Number(eRec.reps) || 0)));
      const weightKg = Math.max(0, Math.min(1000, Number(eRec.weightKg) || 0));

      let setDetails: BackupSetDetailV3[] | undefined;
      if (Array.isArray(eRec.setDetails)) {
        setDetails = [];
        for (const sd of eRec.setDetails) {
          if (!sd || typeof sd !== 'object') continue;
          const sRec = sd as Record<string, unknown>;
          const typeVal = sRec.type;
          const safeType: BackupSetType =
            typeVal === 'warmup' || typeVal === 'dropset' || typeVal === 'failure'
              ? typeVal
              : 'working';
          setDetails.push({
            weightKg: Math.max(0, Math.min(1000, Number(sRec.weightKg) || 0)),
            reps: Math.max(0, Math.min(200, Math.round(Number(sRec.reps) || 0))),
            rpe:
              typeof sRec.rpe === 'number' && Number.isFinite(sRec.rpe)
                ? Math.min(10, Math.max(5, sRec.rpe))
                : undefined,
            type: safeType,
            done: Boolean(sRec.done),
            restSec:
              typeof sRec.restSec === 'number' && Number.isFinite(sRec.restSec)
                ? Math.max(0, Math.round(sRec.restSec))
                : undefined,
            notes: typeof sRec.notes === 'string' ? sRec.notes.slice(0, 200) : undefined,
          });
        }
        totalSetCount += setDetails.length;
      } else {
        totalSetCount += setsNum;
      }

      exercises.push({
        exerciseId: typeof eRec.exerciseId === 'string' ? eRec.exerciseId : undefined,
        name: eRec.name.slice(0, 120),
        sets: setsNum,
        reps: repsNum,
        weightKg,
        setDetails,
      });
    }

    safeWorkouts.push({
      id: rec.id.slice(0, 120),
      createdAt: new Date(ms).toISOString(),
      muscles: Array.isArray(rec.muscles)
        ? (rec.muscles.filter((m): m is LegacyMuscleGroup =>
            ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'].includes(String(m))
          ))
        : ['chest'],
      exercises,
      totalVolumeKg: Math.max(0, Number(rec.totalVolumeKg) || 0),
      durationSec:
        typeof rec.durationSec === 'number' && Number.isFinite(rec.durationSec)
          ? Math.max(0, Math.round(rec.durationSec))
          : undefined,
      rpeAvg:
        typeof rec.rpeAvg === 'number' && Number.isFinite(rec.rpeAvg)
          ? Math.min(10, Math.max(5, rec.rpeAvg))
          : undefined,
    });
  }

  const customExercises = Array.isArray(obj.customExercises)
    ? (obj.customExercises.filter(
        (x): x is ExerciseV2 =>
          Boolean(x) &&
          typeof x === 'object' &&
          typeof (x as ExerciseV2).id === 'string' &&
          typeof (x as ExerciseV2).nameAr === 'string'
      ))
    : [];

  const routines = Array.isArray(obj.routines)
    ? (obj.routines.filter(
        (r): r is BackupRoutineV3 =>
          Boolean(r) &&
          typeof r === 'object' &&
          typeof (r as BackupRoutineV3).id === 'string' &&
          Array.isArray((r as BackupRoutineV3).exerciseIds)
      ))
    : [];

  const measurements = Array.isArray(obj.measurements)
    ? (obj.measurements.filter(
        (m): m is BackupMeasurementV3 =>
          Boolean(m) &&
          typeof m === 'object' &&
          typeof (m as BackupMeasurementV3).id === 'string' &&
          Number.isFinite(Number((m as BackupMeasurementV3).weightKg))
      ))
    : [];

  const deloadHistory = Array.isArray(obj.deloadHistory)
    ? (obj.deloadHistory.filter(
        (d): d is BackupDeloadRecordV3 =>
          Boolean(d) &&
          typeof d === 'object' &&
          typeof (d as BackupDeloadRecordV3).id === 'string' &&
          typeof (d as BackupDeloadRecordV3).appliedAt === 'string'
      ))
    : [];

  const prHistory = Array.isArray(obj.prHistory)
    ? (obj.prHistory.filter(
        (p): p is BackupPrEntryV3 =>
          Boolean(p) &&
          typeof p === 'object' &&
          typeof (p as BackupPrEntryV3).exerciseName === 'string'
      ))
    : [];

  const unit: 'kg' | 'lbs' = obj.unit === 'lbs' ? 'lbs' : 'kg';
  const sourceApp: 'azm' | 'mizan' = obj.sourceApp === 'mizan' ? 'mizan' : 'azm';
  const exportedAt =
    typeof obj.exportedAt === 'string' && Number.isFinite(Date.parse(obj.exportedAt))
      ? new Date(Date.parse(obj.exportedAt)).toISOString()
      : new Date().toISOString();

  const backup: MizanAzmBackupV3 = {
    schemaVersion: 3,
    sourceApp,
    exportedAt,
    unit,
    workouts: safeWorkouts,
    customExercises,
    routines,
    measurements,
    prHistory,
    deloadHistory,
    preferences: {
      unit,
      defaultRestSec:
        obj.preferences &&
        typeof (obj.preferences as Record<string, unknown>).defaultRestSec === 'number'
          ? Math.max(15, Math.min(600, Number((obj.preferences as Record<string, unknown>).defaultRestSec)))
          : undefined,
      hapticsEnabled:
        obj.preferences &&
        typeof (obj.preferences as Record<string, unknown>).hapticsEnabled === 'boolean'
          ? Boolean((obj.preferences as Record<string, unknown>).hapticsEnabled)
          : undefined,
    },
  };

  return {
    ok: true,
    backup,
    preview: {
      workoutCount: safeWorkouts.length,
      totalSetCount,
      customExerciseCount: customExercises.length,
      routineCount: routines.length,
      measurementCount: measurements.length,
      deloadCount: deloadHistory.length,
      exportedAt,
      sourceApp,
    },
  };
}

export interface BackupStoreState {
  workouts: BackupWorkoutV3[];
  customExercises: ExerciseV2[];
  routines: BackupRoutineV3[];
  measurements: BackupMeasurementV3[];
  prHistory: BackupPrEntryV3[];
  deloadHistory: BackupDeloadRecordV3[];
}

export interface MergeBackupV3Result {
  merged: BackupStoreState;
  addedCounts: {
    workouts: number;
    sets: number;
    customExercises: number;
    routines: number;
    measurements: number;
    deloadHistory: number;
  };
}

function mergeById<T extends { id: string }>(
  existing: T[],
  incoming: T[],
  sortDesc?: (a: T, b: T) => number
): { list: T[]; added: T[] } {
  const seen = new Set(existing.map((x) => x.id));
  const added: T[] = [];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      added.push(item);
    }
  }
  const combined = [...added, ...existing];
  if (sortDesc) combined.sort(sortDesc);
  return { list: combined, added };
}

export function mergeBackupV3(
  existing: BackupStoreState,
  incoming: MizanAzmBackupV3
): MergeBackupV3Result {
  const workoutsMerge = mergeById(
    existing.workouts,
    incoming.workouts,
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
  const customMerge = mergeById(existing.customExercises, incoming.customExercises);
  const routinesMerge = mergeById(existing.routines, incoming.routines);
  const measMerge = mergeById(
    existing.measurements,
    incoming.measurements,
    (a, b) => b.dateKey.localeCompare(a.dateKey)
  );
  const deloadMerge = mergeById(
    existing.deloadHistory,
    incoming.deloadHistory,
    (a, b) => Date.parse(b.appliedAt) - Date.parse(a.appliedAt)
  );

  // Merge PR history taking best e1RM/weight per exercise
  const prMap = new Map<string, BackupPrEntryV3>();
  for (const pr of existing.prHistory) {
    prMap.set(pr.exerciseName.toLowerCase(), pr);
  }
  for (const pr of incoming.prHistory) {
    const key = pr.exerciseName.toLowerCase();
    const cur = prMap.get(key);
    if (!cur) {
      prMap.set(key, pr);
    } else {
      prMap.set(key, {
        exerciseName: cur.exerciseName,
        exerciseId: cur.exerciseId ?? pr.exerciseId,
        bestWeightKg: Math.max(cur.bestWeightKg, pr.bestWeightKg),
        bestE1RMKg: Math.max(cur.bestE1RMKg, pr.bestE1RMKg),
      });
    }
  }

  let addedSets = 0;
  for (const w of workoutsMerge.added) {
    for (const ex of w.exercises) {
      addedSets += ex.setDetails ? ex.setDetails.length : ex.sets;
    }
  }

  return {
    merged: {
      workouts: workoutsMerge.list,
      customExercises: customMerge.list,
      routines: routinesMerge.list,
      measurements: measMerge.list,
      prHistory: Array.from(prMap.values()),
      deloadHistory: deloadMerge.list,
    },
    addedCounts: {
      workouts: workoutsMerge.added.length,
      sets: addedSets,
      customExercises: customMerge.added.length,
      routines: routinesMerge.added.length,
      measurements: measMerge.added.length,
      deloadHistory: deloadMerge.added.length,
    },
  };
}
