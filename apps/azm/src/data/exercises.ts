import type { ExerciseMotionType } from '../components/Exercise3DAnimation';
import {
  formatLatinArabicDate,
  isoToLocalDateKey,
  kgToDisplay,
  localDateKey,
  type AzmUnit,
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
}

export function getExerciseMotionType(ex: AzmExerciseDef): ExerciseMotionType {
  if (ex.motionType) return ex.motionType;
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
    name: string;
    sets: number;
    reps: number;
    weightKg: number;
  }>;
  totalVolumeKg: number;
}

export const MUSCLE_LABELS: Record<MuscleGroupId, string> = {
  chest: 'الصدر',
  back: 'الظهر',
  shoulders: 'الأكتاف',
  arms: 'الذراعين',
  legs: 'الأرجل',
  core: 'البطن والجذع',
};

export const AZM_EXERCISE_LIBRARY: AzmExerciseDef[] = [
  // Chest (10)
  { id: 'bench_press', nameAr: 'ضغط صدر مسطح بالبار', nameEn: 'Barbell Bench Press', muscle: 'chest', equipment: 'بار', tip: 'ثبّت لوحي الكتف للخلف وانزل لمنتصف الصدر' },
  { id: 'incline_db', nameAr: 'ضغط صدر عالي بالدمبل', nameEn: 'Incline Dumbbell Press', muscle: 'chest', equipment: 'دمبل', tip: 'زاوية المقعد 30 درجة لتحفيز الصدر العلوي' },
  { id: 'incline_bb', nameAr: 'ضغط صدر عالي بالبار', nameEn: 'Incline Barbell Press', muscle: 'chest', equipment: 'بار' },
  { id: 'flat_db_press', nameAr: 'ضغط صدر مسطح بالدمبل', nameEn: 'Dumbbell Bench Press', muscle: 'chest', equipment: 'دمبل' },
  { id: 'cable_fly', nameAr: 'تفتيح صدر بالكابل', nameEn: 'Cable Chest Fly', muscle: 'chest', equipment: 'كابل', tip: 'حافظ على انحناء طفيف في المرفق طوال الحركة' },
  { id: 'pec_deck', nameAr: 'تفتيح صدر على الجهاز (الفراشة)', nameEn: 'Pec Deck Machine', muscle: 'chest', equipment: 'جهاز' },
  { id: 'chest_dips', nameAr: 'متوازي للصدر', nameEn: 'Weighted Chest Dips', muscle: 'chest', equipment: 'وزن الجسم' },
  { id: 'pushups', nameAr: 'ضغط وزن الجسم', nameEn: 'Push-Ups', muscle: 'chest', equipment: 'وزن الجسم' },
  { id: 'decline_press', nameAr: 'ضغط صدر سفلي بالجهاز', nameEn: 'Decline Chest Press', muscle: 'chest', equipment: 'جهاز' },
  { id: 'db_fly', nameAr: 'تفتيح صدر بالدمبل', nameEn: 'Dumbbell Fly', muscle: 'chest', equipment: 'دمبل' },

  // Back (10)
  { id: 'pullups', nameAr: 'عقلة سحب علوي', nameEn: 'Pull-Ups', muscle: 'back', equipment: 'وزن الجسم', tip: 'اسحب بمرفقيك نحو الأسفل دون أرجحة' },
  { id: 'barbell_row', nameAr: 'تجديف بالبار', nameEn: 'Barbell Bent-Over Row', muscle: 'back', equipment: 'بار', tip: 'ظهر مستقيم بزاوية 45 درجة' },
  { id: 'lat_pulldown', nameAr: 'سحب علوي واسع', nameEn: 'Lat Pulldown', muscle: 'back', equipment: 'كابل' },
  { id: 'close_lat_pulldown', nameAr: 'سحب علوي قبضة ضيقة', nameEn: 'Close-Grip Lat Pulldown', muscle: 'back', equipment: 'كابل' },
  { id: 'deadlift', nameAr: 'رفعة ميتة تقليدية', nameEn: 'Deadlift', muscle: 'back', equipment: 'بار', tip: 'شد الجذع وادفع الأرض بقدميك' },
  { id: 'seated_cable_row', nameAr: 'تجديف جالس بالكابل', nameEn: 'Seated Cable Row', muscle: 'back', equipment: 'كابل' },
  { id: 'single_arm_db_row', nameAr: 'تجديف دمبل بذراع واحدة', nameEn: 'Single-Arm Dumbbell Row', muscle: 'back', equipment: 'دمبل' },
  { id: 't_bar_row', nameAr: 'تجديف T-Bar', nameEn: 'T-Bar Row', muscle: 'back', equipment: 'بار' },
  { id: 'straight_arm_pulldown', nameAr: 'سحب مستقيم لللاتس بالكابل', nameEn: 'Straight-Arm Pulldown', muscle: 'back', equipment: 'كابل' },
  { id: 'back_extension', nameAr: 'تمديد أسفل الظهر', nameEn: 'Back Extension', muscle: 'back', equipment: 'وزن الجسم' },

  // Shoulders (10)
  { id: 'ohp', nameAr: 'ضغط كتف أمامي بالبار', nameEn: 'Overhead Press', muscle: 'shoulders', equipment: 'بار', tip: 'تجنب تقوس أسفل الظهر' },
  { id: 'db_shoulder_press', nameAr: 'ضغط كتف جالس بالدمبل', nameEn: 'Dumbbell Shoulder Press', muscle: 'shoulders', equipment: 'دمبل' },
  { id: 'lateral_raise', nameAr: 'رفرفة جانبية بالدمبل', nameEn: 'Dumbbell Lateral Raise', muscle: 'shoulders', equipment: 'دمبل', tip: 'ارفع حتى مستوى الكتف بتحكم' },
  { id: 'cable_lateral_raise', nameAr: 'رفرفة جانبية بالكابل', nameEn: 'Cable Lateral Raise', muscle: 'shoulders', equipment: 'كابل' },
  { id: 'face_pull', nameAr: 'سحب للوجه بالكابل', nameEn: 'Cable Face Pull', muscle: 'shoulders', equipment: 'كابل', tip: 'ممتاز لصحة الكتف الخلفي والتوازن' },
  { id: 'rear_delt_fly', nameAr: 'رفرفة كتف خلفي على الجهاز', nameEn: 'Reverse Pec Deck', muscle: 'shoulders', equipment: 'جهاز' },
  { id: 'arnold_press', nameAr: 'ضغط أرنولد بالدمبل', nameEn: 'Arnold Press', muscle: 'shoulders', equipment: 'دمبل' },
  { id: 'front_raise', nameAr: 'رفرفة أمامية بالدمبل', nameEn: 'Dumbbell Front Raise', muscle: 'shoulders', equipment: 'دمبل' },
  { id: 'upright_row', nameAr: 'سحب عمودي للكتف بالكابل', nameEn: 'Cable Upright Row', muscle: 'shoulders', equipment: 'كابل' },
  { id: 'shrugs', nameAr: 'هز الأكتاف للترابيس', nameEn: 'Dumbbell Shrugs', muscle: 'shoulders', equipment: 'دمبل' },

  // Arms (10)
  { id: 'barbell_curl', nameAr: 'بايسبس بالبار المستقيم', nameEn: 'Barbell Bicep Curl', muscle: 'arms', equipment: 'بار' },
  { id: 'ez_bar_curl', nameAr: 'بايسبس بالبار المتعرج (EZ)', nameEn: 'EZ-Bar Curl', muscle: 'arms', equipment: 'بار' },
  { id: 'hammer_curl', nameAr: 'بايسبس هامر بالدمبل', nameEn: 'Hammer Curl', muscle: 'arms', equipment: 'دمبل' },
  { id: 'incline_db_curl', nameAr: 'بايسبس مائل بالدمبل', nameEn: 'Incline Dumbbell Curl', muscle: 'arms', equipment: 'دمبل' },
  { id: 'preacher_curl', nameAr: 'بايسبس على مسند الواعظ', nameEn: 'Preacher Curl', muscle: 'arms', equipment: 'جهاز' },
  { id: 'tricep_pushdown', nameAr: 'ترايسبس بالحبل بالكابل', nameEn: 'Tricep Rope Pushdown', muscle: 'arms', equipment: 'كابل' },
  { id: 'overhead_tricep', nameAr: 'تمديد ترايسبس فوق الرأس', nameEn: 'Overhead Tricep Extension', muscle: 'arms', equipment: 'كابل' },
  { id: 'skull_crusher', nameAr: 'ترايسبس نائم بالبار المتعرج', nameEn: 'Skull Crushers', muscle: 'arms', equipment: 'بار' },
  { id: 'tricep_dips', nameAr: 'متوازي للترايسبس', nameEn: 'Tricep Dips', muscle: 'arms', equipment: 'وزن الجسم' },
  { id: 'wrist_curl', nameAr: 'تقوية الساعد بالدمبل', nameEn: 'Wrist Curl', muscle: 'arms', equipment: 'دمبل' },

  // Legs (12)
  { id: 'squat', nameAr: 'سكوات بالبار', nameEn: 'Barbell Back Squat', muscle: 'legs', equipment: 'بار', tip: 'افتح الركبتين باتجاه أصابع القدم' },
  { id: 'front_squat', nameAr: 'سكوات أمامي بالبار', nameEn: 'Front Squat', muscle: 'legs', equipment: 'بار' },
  { id: 'rdl', nameAr: 'رفعة رومانية للخلفية', nameEn: 'Romanian Deadlift', muscle: 'legs', equipment: 'بار', tip: 'ادفع الورك للخلف مع ثبات الركبتين' },
  { id: 'leg_press', nameAr: 'دفع الأرجل بالجهاز', nameEn: 'Leg Press', muscle: 'legs', equipment: 'جهاز' },
  { id: 'bulgarian_split', nameAr: 'سكوات بلغاري بالدمبل', nameEn: 'Bulgarian Split Squat', muscle: 'legs', equipment: 'دمبل' },
  { id: 'lunges', nameAr: 'طعن مشي بالدمبل', nameEn: 'Dumbbell Lunges', muscle: 'legs', equipment: 'دمبل' },
  { id: 'leg_extension', nameAr: 'رفرفة أمامية للأرجل (كوادز)', nameEn: 'Leg Extension', muscle: 'legs', equipment: 'جهاز' },
  { id: 'leg_curl', nameAr: 'ثني خلفية الأرجل (هامسترينغ)', nameEn: 'Seated Leg Curl', muscle: 'legs', equipment: 'جهاز' },
  { id: 'hip_thrust', nameAr: 'دفع الورك بالبار', nameEn: 'Barbell Hip Thrust', muscle: 'legs', equipment: 'بار' },
  { id: 'standing_calf', nameAr: 'سمانة واقف بالجهاز', nameEn: 'Standing Calf Raise', muscle: 'legs', equipment: 'جهاز' },
  { id: 'seated_calf', nameAr: 'سمانة جالس', nameEn: 'Seated Calf Raise', muscle: 'legs', equipment: 'جهاز' },
  { id: 'goblet_squat', nameAr: 'سكوات كوبليت بالدمبل', nameEn: 'Goblet Squat', muscle: 'legs', equipment: 'دمبل' },

  // Core (8)
  { id: 'plank', nameAr: 'بلانك ثبات', nameEn: 'Plank', muscle: 'core', equipment: 'وزن الجسم' },
  { id: 'hanging_leg_raise', nameAr: 'رفع الأرجل معلقاً', nameEn: 'Hanging Leg Raise', muscle: 'core', equipment: 'وزن الجسم' },
  { id: 'cable_crunch', nameAr: 'طحن البطن بالكابل', nameEn: 'Cable Crunch', muscle: 'core', equipment: 'كابل' },
  { id: 'ab_wheel', nameAr: 'عجلة البطن', nameEn: 'Ab Wheel Rollout', muscle: 'core', equipment: 'وزن الجسم' },
  { id: 'russian_twist', nameAr: 'التفاف روسي للخواصر', nameEn: 'Russian Twist', muscle: 'core', equipment: 'دمبل' },
  { id: 'pallof_press', nameAr: 'ضغط بالوف لمقاومة الدوران', nameEn: 'Pallof Press', muscle: 'core', equipment: 'كابل' },
  { id: 'bicycle_crunch', nameAr: 'بطن دراجة', nameEn: 'Bicycle Crunch', muscle: 'core', equipment: 'وزن الجسم' },
  { id: 'dead_bug', nameAr: 'تمرين الحشرة الميتة للجذع', nameEn: 'Dead Bug', muscle: 'core', equipment: 'وزن الجسم' },
];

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

export interface AzmAnalyticsSummary {
  totalWorkouts: number;
  totalVolumeKg: number;
  muscleSessionCounts: Record<MuscleGroupId, number>;
  muscleSetsCounts: Record<MuscleGroupId, number>;
  muscleVolumeKg: Record<MuscleGroupId, number>;
  muscleRecoveryPercents: Record<MuscleGroupId, number>;
  personalRecords: Array<{
    exerciseName: string;
    bestWeightKg: number;
    best1RM: number;
  }>;
}

const RECOVERY_HOURS_BY_MUSCLE: Record<MuscleGroupId, number> = {
  chest: 64,
  back: 68,
  legs: 72,
  shoulders: 52,
  arms: 48,
  core: 48,
};

export function computeAzmAnalytics(
  history: AzmWorkoutRecord[],
  nowMs: number = Date.now()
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
  const lastTrainedMs: Partial<Record<MuscleGroupId, number>> = {};

  const prMap = new Map<string, { bestWeightKg: number; best1RM: number }>();
  let totalVolumeKg = 0;

  for (const w of history) {
    totalVolumeKg += w.totalVolumeKg || 0;
    const wMs = Date.parse(w.createdAt);
    for (const m of w.muscles) {
      if (m in muscleSessionCounts) {
        muscleSessionCounts[m] += 1;
        if (Number.isFinite(wMs)) {
          lastTrainedMs[m] = Math.max(lastTrainedMs[m] ?? 0, wMs);
        }
      }
    }
    for (const ex of w.exercises) {
      const inferred = inferMuscle(ex.name);
      muscleSetsCounts[inferred] += Math.max(0, ex.sets || 0);
      muscleVolumeKg[inferred] += Math.round((ex.sets || 0) * (ex.reps || 0) * (ex.weightKg || 0));

      const oneRm = estimateOneRepMax(ex.weightKg, ex.reps);
      const existing = prMap.get(ex.name);
      if (!existing) {
        prMap.set(ex.name, { bestWeightKg: ex.weightKg, best1RM: oneRm });
      } else {
        prMap.set(ex.name, {
          bestWeightKg: Math.max(existing.bestWeightKg, ex.weightKg),
          best1RM: Math.max(existing.best1RM, oneRm),
        });
      }
    }
  }

  const muscleRecoveryPercents: Record<MuscleGroupId, number> = {
    chest: 100,
    back: 100,
    shoulders: 100,
    arms: 100,
    legs: 100,
    core: 100,
  };
  (Object.keys(muscleRecoveryPercents) as MuscleGroupId[]).forEach((m) => {
    const last = lastTrainedMs[m];
    if (!last) {
      muscleRecoveryPercents[m] = 100;
      return;
    }
    const elapsedHrs = Math.max(0, (nowMs - last) / 3600_000);
    muscleRecoveryPercents[m] = Math.min(
      100,
      Math.round((elapsedHrs / RECOVERY_HOURS_BY_MUSCLE[m]) * 100)
    );
  });

  const personalRecords = Array.from(prMap.entries())
    .map(([exerciseName, stats]) => ({ exerciseName, ...stats }))
    .sort((a, b) => b.best1RM - a.best1RM)
    .slice(0, 12);

  return {
    totalWorkouts: history.length,
    totalVolumeKg: Math.round(totalVolumeKg),
    muscleSessionCounts,
    muscleSetsCounts,
    muscleVolumeKg,
    muscleRecoveryPercents,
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
