// Pure TypeScript Training Science Engine (shared between AZM and MIZAN)
// Zero DOM / React / browser dependencies.

export type LegacyMuscleGroup = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core';

export type MuscleId =
  // Chest (2)
  | 'pectoralis_major_clavicular'
  | 'pectoralis_major_sternal'
  // Back (5)
  | 'latissimus_dorsi'
  | 'trapezius_upper'
  | 'trapezius_mid_lower'
  | 'rhomboids'
  | 'erector_spinae'
  // Shoulders (4 incl. rotator cuff)
  | 'deltoid_anterior'
  | 'deltoid_lateral'
  | 'deltoid_posterior'
  | 'rotator_cuff'
  // Arms (5)
  | 'biceps_brachii'
  | 'brachialis'
  | 'triceps_long_head'
  | 'triceps_lateral_medial'
  | 'forearms'
  // Legs & Glutes (7)
  | 'gluteus_maximus'
  | 'gluteus_medius'
  | 'quadriceps'
  | 'hamstrings'
  | 'adductors'
  | 'gastrocnemius'
  | 'soleus'
  // Core & Serratus & Hip Flexors (5) -> Total = 28 muscles
  | 'rectus_abdominis'
  | 'obliques'
  | 'transverse_abdominis'
  | 'serratus_anterior'
  | 'hip_flexors';

export type MuscleSize = 'large' | 'medium' | 'small';
export type EngagementLevel = 'primary' | 'secondary' | 'stabilizer';

export type MovementTemplateId =
  | 'squat'
  | 'hinge'
  | 'horizontal_press'
  | 'incline_press'
  | 'vertical_press'
  | 'horizontal_row'
  | 'vertical_pull'
  | 'curl'
  | 'triceps_extension'
  | 'lateral_raise'
  | 'fly'
  | 'lunge'
  | 'hip_thrust'
  | 'calf_raise'
  | 'crunch'
  | 'plank'
  | 'carry'
  | 'dip'
  | 'shrug'
  | 'rotation';

export type EquipmentKind = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight';

export interface MovementParams {
  stance?: 'narrow' | 'standard' | 'wide' | 'split';
  grip?: 'pronated' | 'supinated' | 'neutral' | 'wide' | 'close';
  romCm?: number;
  tempo?: string; // e.g. '2-1-2' (eccentric-pause-concentric)
}

export interface ExerciseV2 {
  id: string;
  nameAr: string;
  nameEn: string;
  equipment: EquipmentKind;
  muscles: Partial<Record<MuscleId, EngagementLevel>>;
  template: MovementTemplateId;
  params: MovementParams;
  clipId?: string;
  repRange: [number, number];
  incrementKg: number;
  targetRpe: number;
  tip?: string;
  isCustom?: boolean;
}

export interface MuscleMeta {
  id: MuscleId;
  nameAr: string;
  nameEn: string;
  group6: LegacyMuscleGroup;
  size: MuscleSize;
  halfLifeHours: 30 | 24 | 18;
  weeklyMinSets: number;
  weeklyOptimalSets: number;
  weeklyCeilingSets: number;
  cameraSide: 'front' | 'back';
}

export const ENGAGEMENT_WEIGHT: Record<EngagementLevel, number> = {
  primary: 1.0,
  secondary: 0.5,
  stabilizer: 0.2,
};

// Strictly calm recovery colors (no alarm red)
export const RECOVERY_COLORS = {
  ready: '#2DD4BF',
  recovering: '#E5B869',
  fatigued: '#F59E0B',
  veryFatigued: '#C2410C',
} as const;

export type RecoveryBand = 'ready' | 'recovering' | 'fatigued' | 'very_fatigued';

export const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10] as const;

const HALF_LIFE_BY_SIZE: Record<MuscleSize, 30 | 24 | 18> = {
  large: 30,
  medium: 24,
  small: 18,
};

function makeMuscle(
  id: MuscleId,
  nameAr: string,
  nameEn: string,
  group6: LegacyMuscleGroup,
  size: MuscleSize,
  cameraSide: 'front' | 'back'
): MuscleMeta {
  const halfLifeHours = HALF_LIFE_BY_SIZE[size];
  const weeklyMinSets = size === 'large' ? 8 : size === 'medium' ? 6 : 4;
  const weeklyOptimalSets = size === 'large' ? 14 : size === 'medium' ? 10 : 8;
  const weeklyCeilingSets = size === 'large' ? 20 : size === 'medium' ? 16 : 14;
  return {
    id,
    nameAr,
    nameEn,
    group6,
    size,
    halfLifeHours,
    weeklyMinSets,
    weeklyOptimalSets,
    weeklyCeilingSets,
    cameraSide,
  };
}

export const MUSCLES_28: MuscleMeta[] = [
  // Chest (2)
  makeMuscle('pectoralis_major_clavicular', 'أعلى الصدر', 'Upper Chest (Clavicular)', 'chest', 'medium', 'front'),
  makeMuscle('pectoralis_major_sternal', 'منتصف وأسفل الصدر', 'Mid/Lower Chest (Sternal)', 'chest', 'large', 'front'),
  // Back (5)
  makeMuscle('latissimus_dorsi', 'عضلة الظهر العريضة (المجنص)', 'Latissimus Dorsi', 'back', 'large', 'back'),
  makeMuscle('trapezius_upper', 'الترابيس العلوي', 'Upper Trapezius', 'back', 'medium', 'back'),
  makeMuscle('trapezius_mid_lower', 'الترابيس الأوسط والسفلي', 'Mid/Lower Trapezius', 'back', 'medium', 'back'),
  makeMuscle('rhomboids', 'العضلات المعينية (وسط الظهر)', 'Rhomboids', 'back', 'small', 'back'),
  makeMuscle('erector_spinae', 'ناصبة الفقار (أسفل الظهر)', 'Erector Spinae', 'back', 'large', 'back'),
  // Shoulders (4)
  makeMuscle('deltoid_anterior', 'الكتف الأمامي', 'Anterior Deltoid', 'shoulders', 'medium', 'front'),
  makeMuscle('deltoid_lateral', 'الكتف الجانبي', 'Lateral Deltoid', 'shoulders', 'small', 'front'),
  makeMuscle('deltoid_posterior', 'الكتف الخلفي', 'Posterior Deltoid', 'shoulders', 'small', 'back'),
  makeMuscle('rotator_cuff', 'الكفة المدورة للكتف', 'Rotator Cuff', 'shoulders', 'small', 'back'),
  // Arms (5)
  makeMuscle('biceps_brachii', 'البايسبس', 'Biceps Brachii', 'arms', 'small', 'front'),
  makeMuscle('brachialis', 'العضدية (أسفل البايسبس)', 'Brachialis', 'arms', 'small', 'front'),
  makeMuscle('triceps_long_head', 'الرأس الطويل للترايسبس', 'Triceps Long Head', 'arms', 'small', 'back'),
  makeMuscle('triceps_lateral_medial', 'الترايسبس الجانبي والإنسي', 'Triceps Lateral & Medial', 'arms', 'small', 'back'),
  makeMuscle('forearms', 'الساعد والمعصم', 'Forearms', 'arms', 'small', 'front'),
  // Legs & Glutes (7)
  makeMuscle('gluteus_maximus', 'الألوية الكبرى (الأرداف)', 'Gluteus Maximus', 'legs', 'large', 'back'),
  makeMuscle('gluteus_medius', 'الألوية الوسطى', 'Gluteus Medius', 'legs', 'medium', 'back'),
  makeMuscle('quadriceps', 'عضلات الفخذ الأمامية', 'Quadriceps', 'legs', 'large', 'front'),
  makeMuscle('hamstrings', 'عضلات الفخذ الخلفية', 'Hamstrings', 'legs', 'large', 'back'),
  makeMuscle('adductors', 'المقربات الداخلية للفخذ', 'Hip Adductors', 'legs', 'medium', 'front'),
  makeMuscle('gastrocnemius', 'السمانة العليا', 'Gastrocnemius', 'legs', 'small', 'back'),
  makeMuscle('soleus', 'عضلة الساق النعلية', 'Soleus', 'legs', 'small', 'back'),
  // Core & Stabilizers (5) -> 28 total
  makeMuscle('rectus_abdominis', 'عضلات البطن المستقيمة', 'Rectus Abdominis', 'core', 'medium', 'front'),
  makeMuscle('obliques', 'عضلات الخواصر المائلة', 'Obliques', 'core', 'small', 'front'),
  makeMuscle('transverse_abdominis', 'الجذع العميق', 'Deep Core (TVA)', 'core', 'small', 'front'),
  makeMuscle('serratus_anterior', 'المنشارية الأمامية', 'Serratus Anterior', 'core', 'small', 'front'),
  makeMuscle('hip_flexors', 'مثنيات الورك', 'Hip Flexors', 'core', 'small', 'front'),
];

export const MUSCLE_META_MAP: Record<MuscleId, MuscleMeta> = MUSCLES_28.reduce(
  (acc, m) => {
    acc[m.id] = m;
    return acc;
  },
  {} as Record<MuscleId, MuscleMeta>
);

export const ALL_MUSCLE_IDS: MuscleId[] = MUSCLES_28.map((m) => m.id);

// ==========================================
// 1. RPE & Estimated 1RM (e1RM)
// ==========================================
export type E1RMConfidence = 'high' | 'medium' | 'low';

export interface Estimated1RMResult {
  e1rmKg: number;
  effectiveReps: number;
  assumedRpe: boolean;
  confidence: E1RMConfidence;
  excludeFromTrends: boolean;
}

export function clampRpe(rpe: number | undefined): { value: number; assumed: boolean } {
  if (typeof rpe !== 'number' || !Number.isFinite(rpe)) {
    return { value: 8, assumed: true };
  }
  const snapped = Math.round(Math.min(10, Math.max(5, rpe)) * 2) / 2;
  return { value: snapped, assumed: false };
}

export function estimate1RM(
  weightKg: number,
  reps: number,
  rpe?: number
): Estimated1RMResult {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(reps) || reps <= 0) {
    return {
      e1rmKg: 0,
      effectiveReps: 0,
      assumedRpe: rpe === undefined,
      confidence: 'low',
      excludeFromTrends: true,
    };
  }
  const cleanReps = Math.max(1, Math.round(reps));
  const { value: rpeVal, assumed } = clampRpe(rpe);
  const rir = Math.max(0, 10 - rpeVal);
  const effectiveReps = cleanReps + rir;

  // When 1RM lift is performed at RPE 10, e1RM equals lifted weight
  const rawE1rm =
    effectiveReps <= 1 ? weightKg : weightKg * (1 + effectiveReps / 30);

  const e1rmKg = Math.round(rawE1rm * 10) / 10;
  const excludeFromTrends = effectiveReps > 12;
  const confidence: E1RMConfidence = excludeFromTrends
    ? 'low'
    : assumed
      ? 'medium'
      : 'high';

  return {
    e1rmKg,
    effectiveReps,
    assumedRpe: assumed,
    confidence,
    excludeFromTrends,
  };
}

export function loadForReps(
  e1rmKg: number,
  targetReps: number,
  targetRpe: number = 8,
  incrementKg: number = 2.5
): number {
  if (!Number.isFinite(e1rmKg) || e1rmKg <= 0 || targetReps <= 0) return 0;
  const rir = Math.max(0, 10 - clampRpe(targetRpe).value);
  const effectiveReps = Math.max(1, Math.round(targetReps)) + rir;
  const raw = effectiveReps <= 1 ? e1rmKg : e1rmKg / (1 + effectiveReps / 30);
  const step = incrementKg > 0 ? incrementKg : 2.5;
  return Math.max(0, Math.round(raw / step) * step);
}

// ==========================================
// 2. Double Progression & Progressive Overload
// ==========================================
export interface TrainingSetInput {
  weightKg: number;
  reps: number;
  rpe?: number;
  type?: 'working' | 'warmup' | 'dropset' | 'failure';
  done?: boolean;
}

export type ProgressionReasonCode =
  | 'increase_weight'
  | 'add_rep'
  | 'hold'
  | 'reduce_load'
  | 'deload_cap';

export interface NextTargetSuggestion {
  weightKg: number;
  reps: number;
  targetRpe: number;
  reasonCode: ProgressionReasonCode;
  reasonAr: string;
  lastSummary: string;
}

function roundToStep(value: number, step: number): number {
  const safeStep = step > 0 ? step : 2.5;
  return Math.max(0, Math.round((value / safeStep)) * safeStep);
}

export function suggestNextTarget(
  lastSets: TrainingSetInput[],
  repRange: [number, number] = [8, 12],
  targetRpe: number = 8,
  incrementKg: number = 2.5,
  options?: { deloadActive?: boolean }
): NextTargetSuggestion {
  const working = lastSets.filter((s) => s.type !== 'warmup' && (s.done ?? true) && s.reps > 0);
  const pool = working.length > 0 ? working : lastSets.filter((s) => s.reps > 0);

  if (pool.length === 0) {
    return {
      weightKg: 20,
      reps: repRange[0],
      targetRpe,
      reasonCode: 'hold',
      reasonAr: 'ابدأ بوزن تحكم مريح',
      lastSummary: 'لا سجل سابق',
    };
  }

  const avgWeight = pool.reduce((sum, s) => sum + Math.max(0, s.weightKg), 0) / pool.length;
  const maxWeight = Math.max(...pool.map((s) => Math.max(0, s.weightKg)));
  const minReps = Math.min(...pool.map((s) => Math.max(1, Math.round(s.reps))));
  const avgReps = Math.round(pool.reduce((sum, s) => sum + Math.max(1, s.reps), 0) / pool.length);
  const avgRpe =
    pool.reduce((sum, s) => sum + clampRpe(s.rpe).value, 0) / pool.length;

  const baseWeight = roundToStep(maxWeight || avgWeight, incrementKg > 0 ? incrementKg : 0.5);
  const lastSummary = `${baseWeight} كجم × ${avgReps} (RPE ${Math.round(avgRpe * 10) / 10})`;

  if (options?.deloadActive) {
    const deloadWeight = roundToStep(baseWeight * 0.9, Math.min(incrementKg || 2.5, 2.5));
    return {
      weightKg: deloadWeight,
      reps: Math.min(repRange[1], Math.max(repRange[0], avgReps)),
      targetRpe: 7,
      reasonCode: 'deload_cap',
      reasonAr: 'أسبوع تخفيف',
      lastSummary,
    };
  }

  const [minRange, maxRange] = repRange;

  // 4. Far too hard -> reduce ~5%
  if (avgRpe >= targetRpe + 1.5 || (minReps < minRange && avgRpe >= targetRpe + 1)) {
    const step = incrementKg > 0 ? Math.min(incrementKg, 2.5) : 1.25;
    const reduced = Math.max(0, roundToStep(baseWeight * 0.95, step));
    return {
      weightKg: reduced,
      reps: minRange,
      targetRpe,
      reasonCode: 'reduce_load',
      reasonAr: 'خفّف قليلاً',
      lastSummary,
    };
  }

  // 1. All sets hit top of rep range cleanly at <= targetRpe -> add weight and reset reps to lower bound
  if (minReps >= maxRange && avgRpe <= targetRpe + 0.05) {
    const increased = Math.round((baseWeight + (incrementKg || 2.5)) * 100) / 100;
    return {
      weightKg: increased,
      reps: minRange,
      targetRpe,
      reasonCode: 'increase_weight',
      reasonAr: 'زِد الوزن',
      lastSummary,
    };
  }

  // 3. Slightly hard -> hold same load and reps to consolidate
  if (avgRpe > targetRpe + 0.5) {
    return {
      weightKg: baseWeight,
      reps: Math.max(minRange, avgReps),
      targetRpe,
      reasonCode: 'hold',
      reasonAr: 'كرّر نفس الوزن',
      lastSummary,
    };
  }

  // 2. Room inside repRange -> +1 rep
  const nextReps = Math.min(maxRange, Math.max(minRange, avgReps + 1));
  return {
    weightKg: baseWeight,
    reps: nextReps,
    targetRpe,
    reasonCode: 'add_rep',
    reasonAr: nextReps > avgReps ? 'أضف تكراراً' : 'كرّر نفس الوزن',
    lastSummary,
  };
}

// ==========================================
// 3. Workout Input Shape for Engine
// ==========================================
export interface EngineWorkoutExercise {
  exerciseId?: string;
  name: string;
  sets: TrainingSetInput[];
}

export interface EngineWorkoutSession {
  id: string;
  createdAt: string;
  isActiveRest?: boolean;
  exercises: EngineWorkoutExercise[];
}

export type ExerciseMuscleResolver = (
  exerciseId: string | undefined,
  exerciseName: string
) => Partial<Record<MuscleId, EngagementLevel>>;

// Fallback name-to-28-muscle mapping if called standalone without library index
const FALLBACK_MUSCLE_BY_KEYWORD: Array<{
  pattern: RegExp;
  muscles: Partial<Record<MuscleId, EngagementLevel>>;
}> = [
  {
    pattern: /incline.*(bench|press|db|chest)|عالي/,
    muscles: {
      pectoralis_major_clavicular: 'primary',
      pectoralis_major_sternal: 'secondary',
      deltoid_anterior: 'secondary',
      triceps_lateral_medial: 'stabilizer',
    },
  },
  {
    pattern: /bench|chest|pec|fly|push-?up|decline|صدر/,
    muscles: {
      pectoralis_major_sternal: 'primary',
      pectoralis_major_clavicular: 'secondary',
      deltoid_anterior: 'secondary',
      triceps_lateral_medial: 'secondary',
      serratus_anterior: 'stabilizer',
    },
  },
  {
    pattern: /pulldown|pull-?up|chin|عقلة|سحب علوي/,
    muscles: {
      latissimus_dorsi: 'primary',
      biceps_brachii: 'secondary',
      rhomboids: 'secondary',
      trapezius_mid_lower: 'secondary',
      forearms: 'stabilizer',
    },
  },
  {
    pattern: /deadlift|back extension|رفعة ميتة|أسفل الظهر/,
    muscles: {
      erector_spinae: 'primary',
      gluteus_maximus: 'primary',
      hamstrings: 'secondary',
      trapezius_upper: 'secondary',
      forearms: 'stabilizer',
    },
  },
  {
    pattern: /row|تجديف/,
    muscles: {
      latissimus_dorsi: 'primary',
      rhomboids: 'primary',
      trapezius_mid_lower: 'secondary',
      deltoid_posterior: 'secondary',
      biceps_brachii: 'secondary',
    },
  },
  {
    pattern: /shrug|هز الأكتاف|ترابيس/,
    muscles: {
      trapezius_upper: 'primary',
      forearms: 'stabilizer',
    },
  },
  {
    pattern: /face pull|rear delt|reverse pec|كتف خلفي|سحب للوجه/,
    muscles: {
      deltoid_posterior: 'primary',
      rotator_cuff: 'secondary',
      rhomboids: 'secondary',
      trapezius_mid_lower: 'secondary',
    },
  },
  {
    pattern: /lateral raise|رفرفة جانبية/,
    muscles: {
      deltoid_lateral: 'primary',
      trapezius_upper: 'stabilizer',
    },
  },
  {
    pattern: /shoulder|overhead|ohp|arnold|front raise|كتف/,
    muscles: {
      deltoid_anterior: 'primary',
      deltoid_lateral: 'secondary',
      triceps_lateral_medial: 'secondary',
      transverse_abdominis: 'stabilizer',
    },
  },
  {
    pattern: /hammer|هامر/,
    muscles: {
      brachialis: 'primary',
      biceps_brachii: 'secondary',
      forearms: 'secondary',
    },
  },
  {
    pattern: /wrist|ساعد/,
    muscles: {
      forearms: 'primary',
    },
  },
  {
    pattern: /curl|بايسبس/,
    muscles: {
      biceps_brachii: 'primary',
      brachialis: 'secondary',
      forearms: 'stabilizer',
    },
  },
  {
    pattern: /overhead tricep|skull|تمديد ترايسبس|نائم/,
    muscles: {
      triceps_long_head: 'primary',
      triceps_lateral_medial: 'secondary',
    },
  },
  {
    pattern: /tricep|pushdown|ترايسبس/,
    muscles: {
      triceps_lateral_medial: 'primary',
      triceps_long_head: 'secondary',
    },
  },
  {
    pattern: /dip|متوازي/,
    muscles: {
      triceps_lateral_medial: 'primary',
      pectoralis_major_sternal: 'secondary',
      deltoid_anterior: 'secondary',
    },
  },
  {
    pattern: /hip thrust|دفع الورك/,
    muscles: {
      gluteus_maximus: 'primary',
      hamstrings: 'secondary',
      gluteus_medius: 'stabilizer',
    },
  },
  {
    pattern: /rdl|romanian|leg curl|هامسترينغ|خلفية/,
    muscles: {
      hamstrings: 'primary',
      gluteus_maximus: 'secondary',
      erector_spinae: 'stabilizer',
    },
  },
  {
    pattern: /seated calf|النعلية/,
    muscles: {
      soleus: 'primary',
      gastrocnemius: 'secondary',
    },
  },
  {
    pattern: /calf|سمانة/,
    muscles: {
      gastrocnemius: 'primary',
      soleus: 'secondary',
    },
  },
  {
    pattern: /squat|leg press|leg extension|lunge|split|سكوات|طعن|أرجل/,
    muscles: {
      quadriceps: 'primary',
      gluteus_maximus: 'secondary',
      adductors: 'secondary',
      erector_spinae: 'stabilizer',
    },
  },
  {
    pattern: /twist|pallof|oblique|خواصر|دوران/,
    muscles: {
      obliques: 'primary',
      rectus_abdominis: 'secondary',
      transverse_abdominis: 'stabilizer',
    },
  },
  {
    pattern: /leg raise|رفع الأرجل/,
    muscles: {
      rectus_abdominis: 'primary',
      hip_flexors: 'primary',
      obliques: 'secondary',
    },
  },
  {
    pattern: /plank|dead bug|pallof|بلانك|جذع/,
    muscles: {
      transverse_abdominis: 'primary',
      rectus_abdominis: 'secondary',
      obliques: 'secondary',
    },
  },
  {
    pattern: /crunch|ab wheel|بطن/,
    muscles: {
      rectus_abdominis: 'primary',
      transverse_abdominis: 'secondary',
      serratus_anterior: 'stabilizer',
    },
  },
];

export function defaultResolveExerciseMuscles(
  _exerciseId: string | undefined,
  exerciseName: string
): Partial<Record<MuscleId, EngagementLevel>> {
  const lower = exerciseName.toLowerCase();
  for (const rule of FALLBACK_MUSCLE_BY_KEYWORD) {
    if (rule.pattern.test(lower)) return rule.muscles;
  }
  return { rectus_abdominis: 'primary', transverse_abdominis: 'secondary' };
}

// ==========================================
// 4. Muscle Recovery per Muscle (Exponential Half-Life Decay)
// ==========================================
export interface MuscleRecoveryItem {
  muscleId: MuscleId;
  meta: MuscleMeta;
  readiness: number; // 0..100
  color: string;
  band: RecoveryBand;
  bandLabelAr: string;
  hoursToReady85: number;
  lastTrainedAt: string | null;
  weeklySets: number;
}

export function getRecoveryBandAndColor(readiness: number): {
  band: RecoveryBand;
  color: string;
  labelAr: string;
} {
  if (readiness >= 85) {
    return { band: 'ready', color: RECOVERY_COLORS.ready, labelAr: 'جاهزة' };
  }
  if (readiness >= 60) {
    return { band: 'recovering', color: RECOVERY_COLORS.recovering, labelAr: 'تتعافى' };
  }
  if (readiness >= 30) {
    return { band: 'fatigued', color: RECOVERY_COLORS.fatigued, labelAr: 'مرهقة' };
  }
  return { band: 'very_fatigued', color: RECOVERY_COLORS.veryFatigued, labelAr: 'مُجهدة بشدة' };
}

export function computeRecoveryModifierFromMizan(params: {
  sleepHours?: number;
  clarityScore?: number;
  hydrated?: boolean;
  highStress?: boolean;
}): number {
  let mod = 1.0;
  if (typeof params.sleepHours === 'number') {
    if (params.sleepHours < 6) mod -= 0.16;
    else if (params.sleepHours >= 8) mod += 0.15;
    else if (params.sleepHours >= 7) mod += 0.06;
  }
  if (typeof params.clarityScore === 'number') {
    if (params.clarityScore >= 75) mod += 0.08;
    else if (params.clarityScore < 40) mod -= 0.08;
  }
  if (params.hydrated) mod += 0.12;
  if (params.highStress) mod -= 0.1;
  return Math.round(Math.min(1.4, Math.max(0.8, mod)) * 100) / 100;
}

const TEN_DAYS_MS = 10 * 24 * 3600_000;
const SEVEN_DAYS_MS = 7 * 24 * 3600_000;

export function muscleRecovery(
  workouts: EngineWorkoutSession[],
  nowMs: number = Date.now(),
  recoveryModifier: number = 1.0,
  resolver: ExerciseMuscleResolver = defaultResolveExerciseMuscles
): Record<MuscleId, MuscleRecoveryItem> {
  const safeMod = Math.min(1.4, Math.max(0.8, Number.isFinite(recoveryModifier) ? recoveryModifier : 1.0));
  const rawFatigue: Record<MuscleId, number> = {} as Record<MuscleId, number>;
  const lastTrainedMs: Partial<Record<MuscleId, number>> = {};
  const weeklyEffectiveSets = weeklyVolume(workouts, nowMs, resolver);

  for (const m of ALL_MUSCLE_IDS) {
    rawFatigue[m] = 0;
  }

  for (const session of workouts) {
    if (!session || session.isActiveRest) continue;
    const sessionMs = Date.parse(session.createdAt);
    if (!Number.isFinite(sessionMs)) continue;
    const elapsedMs = nowMs - sessionMs;
    if (elapsedMs < -5 * 60_000 || elapsedMs > TEN_DAYS_MS) continue;
    const elapsedHours = Math.max(0, elapsedMs / 3600_000);

    for (const ex of session.exercises ?? []) {
      const musclesMap = resolver(ex.exerciseId, ex.name);
      const activeSets = (ex.sets ?? []).filter(
        (s) => s.type !== 'warmup' && (s.done ?? true) && s.reps > 0
      );
      if (activeSets.length === 0) continue;

      let sessionSetStrain = 0;
      for (const s of activeSets) {
        const { value: rpeVal } = clampRpe(s.rpe);
        const rpeFactor = 0.72 + Math.max(0, rpeVal - 6) * 0.12; // 6 -> 0.72, 8 -> 0.96, 10 -> 1.20
        const failureBonus = s.type === 'failure' || rpeVal >= 9.8 ? 1.22 : 1.0;
        sessionSetStrain += 18 * rpeFactor * failureBonus;
      }

      for (const [mKey, level] of Object.entries(musclesMap) as Array<[MuscleId, EngagementLevel]>) {
        if (!(mKey in rawFatigue)) continue;
        const meta = MUSCLE_META_MAP[mKey];
        const weight = ENGAGEMENT_WEIGHT[level];
        const effectiveStrain = sessionSetStrain * weight;
        const decayed =
          effectiveStrain * Math.pow(0.5, (elapsedHours * safeMod) / meta.halfLifeHours);
        rawFatigue[mKey] += decayed;
        if (level === 'primary' || level === 'secondary') {
          lastTrainedMs[mKey] = Math.max(lastTrainedMs[mKey] ?? 0, sessionMs);
        }
      }
    }
  }

  const out = {} as Record<MuscleId, MuscleRecoveryItem>;
  // Readiness = 100 * exp(-rawFatigue / 60). Readiness >= 85% occurs when rawFatigue <= -60 * ln(0.85) ≈ 9.75
  const READY_FATIGUE_THRESHOLD = -60 * Math.log(0.85);

  for (const m of ALL_MUSCLE_IDS) {
    const meta = MUSCLE_META_MAP[m];
    const fatigueScore = rawFatigue[m];
    const readiness = Math.max(
      0,
      Math.min(100, Math.round(100 * Math.exp(-fatigueScore / 60)))
    );
    let hoursToReady85 = 0;
    if (readiness < 85 && fatigueScore > READY_FATIGUE_THRESHOLD) {
      const halfLivesNeeded = Math.log2(fatigueScore / READY_FATIGUE_THRESHOLD);
      hoursToReady85 = Math.max(
        1,
        Math.ceil((halfLivesNeeded * meta.halfLifeHours) / safeMod)
      );
    }
    const { band, color, labelAr } = getRecoveryBandAndColor(readiness);
    out[m] = {
      muscleId: m,
      meta,
      readiness,
      color,
      band,
      bandLabelAr: labelAr,
      hoursToReady85,
      lastTrainedAt: lastTrainedMs[m] ? new Date(lastTrainedMs[m]!).toISOString() : null,
      weeklySets: weeklyEffectiveSets[m].effectiveSets,
    };
  }

  return out;
}

// ==========================================
// 5. Weekly Volume per Muscle (Engagement-Weighted)
// ==========================================
export interface MuscleVolumeItem {
  muscleId: MuscleId;
  meta: MuscleMeta;
  effectiveSets: number;
  status: 'below' | 'optimal' | 'high';
}

export function weeklyVolume(
  workouts: EngineWorkoutSession[],
  nowMs: number = Date.now(),
  resolver: ExerciseMuscleResolver = defaultResolveExerciseMuscles,
  windowStartOffsetMs: number = 0
): Record<MuscleId, MuscleVolumeItem> {
  const windowEnd = nowMs - windowStartOffsetMs;
  const windowStart = windowEnd - SEVEN_DAYS_MS;

  const totals: Record<MuscleId, number> = {} as Record<MuscleId, number>;
  for (const m of ALL_MUSCLE_IDS) {
    totals[m] = 0;
  }

  for (const session of workouts) {
    if (!session || session.isActiveRest) continue;
    const ms = Date.parse(session.createdAt);
    if (!Number.isFinite(ms) || ms < windowStart || ms > windowEnd) continue;

    for (const ex of session.exercises ?? []) {
      const musclesMap = resolver(ex.exerciseId, ex.name);
      const count = (ex.sets ?? []).filter(
        (s) => s.type !== 'warmup' && (s.done ?? true) && s.reps > 0
      ).length;
      if (count === 0) continue;

      for (const [mKey, level] of Object.entries(musclesMap) as Array<[MuscleId, EngagementLevel]>) {
        if (!(mKey in totals)) continue;
        totals[mKey] += count * ENGAGEMENT_WEIGHT[level];
      }
    }
  }

  const out = {} as Record<MuscleId, MuscleVolumeItem>;
  for (const m of ALL_MUSCLE_IDS) {
    const meta = MUSCLE_META_MAP[m];
    const effectiveSets = Math.round(totals[m] * 10) / 10;
    const status =
      effectiveSets > meta.weeklyCeilingSets
        ? 'high'
        : effectiveSets < meta.weeklyMinSets
          ? 'below'
          : 'optimal';
    out[m] = {
      muscleId: m,
      meta,
      effectiveSets,
      status,
    };
  }
  return out;
}

export function computeBestE1RMFromSets(sets: TrainingSetInput[]): {
  bestE1RMKg: number;
  validCount: number;
} {
  let best = 0;
  let validCount = 0;
  for (const s of sets) {
    if (s.type === 'warmup' || s.done === false) continue;
    const est = estimate1RM(s.weightKg, s.reps, s.rpe);
    if (!est.excludeFromTrends && est.e1rmKg > 0) {
      validCount += 1;
      if (est.e1rmKg > best) best = est.e1rmKg;
    }
  }
  return { bestE1RMKg: best, validCount };
}

// ==========================================
// 6. Deload Detection (5-Signal Score >= 4)
// ==========================================
export interface DeloadPlan {
  durationWeeks: 1;
  volumeFactor: 0.5;
  intensityFactor: 0.9;
  rpeCap: 7;
}

export interface DeloadSignalFlags {
  stalledLifts: boolean;
  rpeDrift: boolean;
  excessVolumeTwoWeeks: boolean;
  lowMizanReadinessLast5Days: boolean;
  weeksSinceLastDeload: boolean;
}

export interface DeloadDetectionResult {
  recommend: boolean;
  score: number;
  signals: DeloadSignalFlags;
  reasons: string[];
  plan: DeloadPlan;
}

export interface DetectDeloadInput {
  workouts: EngineWorkoutSession[];
  nowMs?: number;
  lowMizanReadinessLast5Days?: boolean;
  lastDeloadAtMs?: number | null;
  resolver?: ExerciseMuscleResolver;
}

export function detectDeload(input: DetectDeloadInput): DeloadDetectionResult {
  const nowMs = input.nowMs ?? Date.now();
  const resolver = input.resolver ?? defaultResolveExerciseMuscles;

  const sortedWorkouts = [...input.workouts]
    .filter((w) => !w.isActiveRest && Number.isFinite(Date.parse(w.createdAt)))
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  // Signal 1: >= 2 lifts stalled over >= 3 sessions
  const e1rmHistoryByLift = new Map<string, number[]>();
  const rpeSeriesRecent: number[] = [];
  const rpeSeriesPrior: number[] = [];
  const twoWeeksAgo = nowMs - 14 * 24 * 3600_000;
  const fourWeeksAgo = nowMs - 28 * 24 * 3600_000;

  for (const w of sortedWorkouts) {
    const ms = Date.parse(w.createdAt);
    for (const ex of w.exercises ?? []) {
      const key = (ex.exerciseId || ex.name).toLowerCase();
      const { bestE1RMKg } = computeBestE1RMFromSets(ex.sets);
      if (bestE1RMKg > 0) {
        const arr = e1rmHistoryByLift.get(key) ?? [];
        arr.push(bestE1RMKg);
        e1rmHistoryByLift.set(key, arr);
      }
      for (const s of ex.sets) {
        if (s.type === 'warmup' || s.done === false || typeof s.rpe !== 'number') continue;
        if (ms >= twoWeeksAgo && ms <= nowMs) {
          rpeSeriesRecent.push(s.rpe);
        } else if (ms >= fourWeeksAgo && ms < twoWeeksAgo) {
          rpeSeriesPrior.push(s.rpe);
        }
      }
    }
  }

  let stalledLiftCount = 0;
  e1rmHistoryByLift.forEach((series) => {
    if (series.length >= 3) {
      const last3 = series.slice(-3);
      if (last3[1] <= last3[0] && last3[2] <= last3[0]) {
        stalledLiftCount += 1;
      }
    }
  });
  const stalledLifts = stalledLiftCount >= 2;

  // Signal 2: RPE drift upward (+1.0 RPE over recent 2 weeks vs prior 2 weeks)
  const avgRecentRpe =
    rpeSeriesRecent.length >= 3
      ? rpeSeriesRecent.reduce((a, b) => a + b, 0) / rpeSeriesRecent.length
      : null;
  const avgPriorRpe =
    rpeSeriesPrior.length >= 3
      ? rpeSeriesPrior.reduce((a, b) => a + b, 0) / rpeSeriesPrior.length
      : null;
  const rpeDrift =
    avgRecentRpe !== null && avgPriorRpe !== null && avgRecentRpe - avgPriorRpe >= 1.0;

  // Signal 3: Weekly volume above ceiling for 2 consecutive weeks on any muscle
  const week1 = weeklyVolume(sortedWorkouts, nowMs, resolver, 0);
  const week2 = weeklyVolume(sortedWorkouts, nowMs, resolver, SEVEN_DAYS_MS);
  const excessVolumeTwoWeeks = ALL_MUSCLE_IDS.some(
    (m) => week1[m].status === 'high' && week2[m].status === 'high'
  );

  // Signal 4: Low MIZAN readiness (sleep / clarity) over last 5 days
  const lowMizanReadinessLast5Days = Boolean(input.lowMizanReadinessLast5Days);

  // Signal 5: >= 5 weeks since last deload (when there are workouts spanning >= 5 weeks)
  const oldestWorkoutMs = sortedWorkouts.length > 0 ? Date.parse(sortedWorkouts[0].createdAt) : nowMs;
  const referenceMs = input.lastDeloadAtMs ?? oldestWorkoutMs;
  const weeksElapsed = (nowMs - referenceMs) / (7 * 24 * 3600_000);
  const weeksSinceLastDeload = sortedWorkouts.length >= 8 && weeksElapsed >= 5;

  const signals: DeloadSignalFlags = {
    stalledLifts,
    rpeDrift,
    excessVolumeTwoWeeks,
    lowMizanReadinessLast5Days,
    weeksSinceLastDeload,
  };

  const score = Object.values(signals).filter(Boolean).length;
  const reasons: string[] = [];
  if (stalledLifts) {
    reasons.push(`ثبات الأداء في ${stalledLiftCount} تمارين خلال آخر 3 حصص`);
  }
  if (rpeDrift && avgPriorRpe !== null && avgRecentRpe !== null) {
    reasons.push(`ارتفاع الجهد المُدرَك (+${(avgRecentRpe - avgPriorRpe).toFixed(1)} RPE)`);
  }
  if (excessVolumeTwoWeeks) {
    reasons.push('تجاوز سقف الحجم الأسبوعي لعضلات محددة لأسبوعين متتاليين');
  }
  if (lowMizanReadinessLast5Days) {
    reasons.push('انخفاض جاهزية النوم أو الصفاء في مِيزَان خلال آخر 5 أيام');
  }
  if (weeksSinceLastDeload) {
    reasons.push(`مرور ${Math.floor(weeksElapsed)} أسابيع دون أسبوع تخفيف`);
  }

  return {
    recommend: score >= 4,
    score,
    signals,
    reasons,
    plan: {
      durationWeeks: 1,
      volumeFactor: 0.5,
      intensityFactor: 0.9,
      rpeCap: 7,
    },
  };
}

// Map between 28 fine muscles and 6 legacy groups cleanly
export function collapse28To6Groups(
  map28: Record<MuscleId, MuscleRecoveryItem>
): Record<LegacyMuscleGroup, number> {
  const buckets: Record<LegacyMuscleGroup, number[]> = {
    chest: [],
    back: [],
    shoulders: [],
    arms: [],
    legs: [],
    core: [],
  };
  for (const m of ALL_MUSCLE_IDS) {
    const item = map28[m];
    if (item) {
      buckets[item.meta.group6].push(item.readiness);
    }
  }
  const out = {} as Record<LegacyMuscleGroup, number>;
  (Object.keys(buckets) as LegacyMuscleGroup[]).forEach((g) => {
    const vals = buckets[g];
    if (vals.length === 0) {
      out[g] = 100;
    } else {
      // Weighted toward lowest readiness so fatigued sub-muscle highlights cleanly
      const minVal = Math.min(...vals);
      const avgVal = vals.reduce((a, b) => a + b, 0) / vals.length;
      out[g] = Math.round(minVal * 0.6 + avgVal * 0.4);
    }
  });
  return out;
}
