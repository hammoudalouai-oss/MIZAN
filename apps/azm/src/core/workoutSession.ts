export type AzmUnit = 'kg' | 'lbs';
export type AzmSetType = 'working' | 'warmup' | 'dropset' | 'failure';
export type AzmMuscleId = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core';

export interface CoreSet {
  id: string;
  weightKg: number;
  reps: number;
  rpe?: number;
  type: AzmSetType;
  done: boolean;
}

export interface CoreExerciseBlock {
  exercise: {
    id: string;
    nameAr: string;
    nameEn: string;
    muscle: AzmMuscleId;
  };
  note?: string;
  supersetWithNext?: boolean;
  sets: CoreSet[];
}

export interface CoreSetDetail {
  weightKg: number;
  reps: number;
  rpe?: number;
  type: AzmSetType;
  done: boolean;
  notes?: string;
}

export interface CoreWorkoutRecord {
  id: string;
  createdAt: string;
  muscles: AzmMuscleId[];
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

export const AZM_HANDOFF_LINK_MAX_BYTES = 8 * 1024;
export const AZM_HANDOFF_CLIPBOARD_MAX_BYTES = 64 * 1024;

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'ماي',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

/** Local device YYYY-MM-DD key (never UTC-shifted). */
export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isoToLocalDateKey(iso: string): string {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? iso.slice(0, 10) : localDateKey(parsed);
}

/** Arabic month + Latin digits (0-9) date formatting. */
export function formatLatinArabicDate(iso: string, includeYear = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const day = d.getDate();
  const month = ARABIC_MONTHS[d.getMonth()] ?? '';
  return includeYear ? `${day} ${month} ${d.getFullYear()}` : `${day} ${month}`;
}

const KG_TO_LBS = 2.20462;

export function kgToDisplay(kg: number, unit: AzmUnit): number {
  if (!Number.isFinite(kg) || kg <= 0) return 0;
  if (unit === 'lbs') {
    return Math.round(kg * KG_TO_LBS * 10) / 10;
  }
  return Math.round(kg * 10) / 10;
}

export function displayToKg(displayValue: number, unit: AzmUnit): number {
  if (!Number.isFinite(displayValue) || displayValue <= 0) return 0;
  if (unit === 'lbs') {
    return Math.round((displayValue / KG_TO_LBS) * 100) / 100;
  }
  return Math.round(displayValue * 100) / 100;
}

export function calculateUnitPlatesPerSide(
  targetDisplayWeight: number,
  unit: AzmUnit
): { barWeight: number; plates: number[] } {
  const barWeight = unit === 'lbs' ? 45 : 20;
  const perSide = (targetDisplayWeight - barWeight) / 2;
  if (!Number.isFinite(perSide) || perSide <= 0) {
    return { barWeight, plates: [] };
  }
  const available =
    unit === 'lbs'
      ? [45, 35, 25, 10, 5, 2.5]
      : [25, 20, 15, 10, 5, 2.5, 1.25];
  const plates: number[] = [];
  let remaining = Math.round(perSide * 100) / 100;

  for (const plate of available) {
    while (remaining >= plate - 0.001) {
      plates.push(plate);
      remaining = Math.round((remaining - plate) * 100) / 100;
    }
  }
  return { barWeight, plates };
}

/**
 * STRICT COMPLETED-SET RULE:
 * Only sets with `done === true` are committed.
 * If 0 sets across the entire workout are checked, returns `null` (nothing saved).
 */
export function buildCompletedWorkout(
  blocks: CoreExerciseBlock[],
  now: Date = new Date()
): CoreWorkoutRecord | null {
  const validExercises: Array<{
    exerciseId: string;
    muscle: AzmMuscleId;
    name: string;
    sets: number;
    reps: number;
    weightKg: number;
    volume: number;
    setDetails: CoreSetDetail[];
  }> = [];

  for (const b of blocks) {
    const doneSets = b.sets.filter((s) => s.done === true);
    if (doneSets.length === 0) continue;

    const avgReps = Math.round(
      doneSets.reduce((sum, s) => sum + Math.max(0, s.reps), 0) / doneSets.length
    );
    const maxWeight = Math.max(...doneSets.map((s) => Math.max(0, s.weightKg)), 0);
    const volume = doneSets.reduce(
      (sum, s) => sum + Math.max(0, s.weightKg) * Math.max(0, s.reps),
      0
    );

    validExercises.push({
      exerciseId: b.exercise.id,
      muscle: b.exercise.muscle,
      name: b.exercise.nameEn,
      sets: doneSets.length,
      reps: avgReps,
      weightKg: Math.round(maxWeight * 100) / 100,
      volume,
      setDetails: doneSets.map((s) => ({
        weightKg: s.weightKg,
        reps: s.reps,
        rpe: typeof s.rpe === 'number' ? s.rpe : undefined,
        type: s.type,
        done: true,
        notes: b.note?.trim() || undefined,
      })),
    });
  }

  if (validExercises.length === 0) {
    return null;
  }

  return {
    id: `azm_wrk_${now.getTime()}`,
    createdAt: now.toISOString(),
    muscles: Array.from(new Set(validExercises.map((e) => e.muscle))),
    exercises: validExercises.map(({ exerciseId, name, sets, reps, weightKg, setDetails }) => ({
      exerciseId,
      name,
      sets,
      reps,
      weightKg,
      setDetails,
    })),
    totalVolumeKg: Math.round(validExercises.reduce((sum, e) => sum + e.volume, 0)),
  };
}

export interface AzmHandoffBundle {
  token: string;
  rawBytes: number;
  fitsInLink: boolean;
  fitsInClipboard: boolean;
  ingestUrl: string;
  deepLinkUrl: string;
}

export function encodeVerifiedHandoffV2(
  workout: CoreWorkoutRecord,
  mizanBaseOrigin: string = 'https://mizan.run.app'
): AzmHandoffBundle {
  const safeId = `azm_${workout.id.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48)}`;
  const payload = {
    v: 2 as const,
    id: safeId.length >= 8 ? safeId : `azm_evt_${Date.now()}`,
    sourceApp: 'azm' as const,
    domain: 'body' as const,
    eventType: 'azm_workout_sync',
    title: `حصة عَزْم (${workout.exercises.length} تمارين)`,
    createdAt: workout.createdAt,
    workouts: [
      {
        id: workout.id,
        createdAt: workout.createdAt,
        split: 'custom' as const,
        muscles: workout.muscles.length > 0 ? workout.muscles : (['chest'] as AzmMuscleId[]),
        rating: 'full' as const,
        source: 'csv' as const,
        exercises: workout.exercises.slice(0, 30).map((ex) => ({
          name: ex.name,
          sets: ex.sets,
          reps: ex.reps,
          weightKg: ex.weightKg,
        })),
        pointsAwarded: 0,
      },
    ],
  };

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const token = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const rawBytes = new TextEncoder().encode(token).length;
  const cleanOrigin = mizanBaseOrigin.replace(/\/+$/, '');

  return {
    token,
    rawBytes,
    fitsInLink: rawBytes <= AZM_HANDOFF_LINK_MAX_BYTES,
    fitsInClipboard: rawBytes <= AZM_HANDOFF_CLIPBOARD_MAX_BYTES,
    ingestUrl: `${cleanOrigin}/ingest#${token}`,
    deepLinkUrl: `mizan://ingest?event=${encodeURIComponent(token)}`,
  };
}
