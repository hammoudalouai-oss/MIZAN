import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Award,
  Check,
  Download,
  Droplets,
  Dumbbell,
  FileJson,
  Footprints,
  KeyRound,
  Loader2,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { MIZAN_ECOSYSTEM_APPS } from '../../ecosystem/mizanBridge';
import {
  LYFTA_MCP_URL,
  loadLyftaToken,
  runLyftaMcp,
  saveLyftaToken,
  type LyftaMcpMode,
  type LyftaMcpResponse,
} from '../../services/lyftaMcpService';
import { generateAiTrainingProgram } from '../../services/localAiEngine';
import {
  MUSCLE_LABELS,
  WORKOUT_RATING_OPTIONS,
  WORKOUT_SPLIT_PRESETS,
  calculateMuscleRecovery,
  parseWorkoutCsv,
} from '../../engine/bodyEngine';
import { hapticsService } from '../../services/hapticsService';
import { localDateKey } from '../../utils/dateKey';
import type {
  BodyState,
  ExerciseSetEntry,
  MuscleGroupId,
  WorkoutLog,
  WorkoutRating,
  WorkoutSplitId,
} from '../../types/mizan';
import {
  ALL_MUSCLE_IDS,
  AZM_EXERCISE_LIBRARY_V2,
  EXERCISE_V2_BY_ID,
  MUSCLE_META_MAP,
  RECOVERY_COLORS,
  buildAggregateTrainingSummary,
  buildBackupV3,
  collapse28To6Groups,
  computeRecoveryModifierFromMizan,
  defaultResolveExerciseMuscles,
  detectDeload,
  muscleRecovery,
  parseAndValidateBackupV3,
  weeklyVolume,
  type BackupV3Preview,
  type BackupWorkoutV3,
  type EngagementLevel,
  type EngineWorkoutExercise,
  type EngineWorkoutSession,
  type EquipmentKind,
  type ExerciseMuscleResolver,
  type MizanAzmBackupV3,
  type MuscleId,
  type ProgramExperience,
  type ProgramGoal,
  type TrainingProgramPlan,
  type UserProgramRequest,
} from '../../shared/training';
import { ThreeAnatomy3D } from '../../shared/training/three/ThreeAnatomy3D';
import { MuscleRecoverySvg } from './MuscleRecoverySvg';

interface BodyLabViewProps {
  body: BodyState;
  dailyClarityScore?: number;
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
}

const ALL_MUSCLES: MuscleGroupId[] = [
  'chest',
  'back',
  'shoulders',
  'arms',
  'legs',
  'core',
];

const QUICK_MUSCLE_BY_ID: Record<MuscleGroupId, string> = {
  chest: 'bench press صدر',
  back: 'lat pulldown row ظهر',
  shoulders: 'overhead shoulder lateral raise كتف',
  arms: 'biceps curl triceps ذراع',
  legs: 'squat rdl calf أرجل',
  core: 'crunch plank بطن',
};

const EQUIPMENT_LABELS_AR: Record<EquipmentKind, string> = {
  barbell: 'بار',
  dumbbell: 'دمبل',
  machine: 'أجهزة',
  cable: 'كيبل',
  bodyweight: 'وزن الجسم',
};

const GOAL_LABELS_AR: Record<ProgramGoal, string> = {
  hypertrophy: 'تضخيم عضلي',
  strength: 'قوة قصوى',
  recomp: 'تنشيف وبناء',
  general: 'لياقة شاملة',
};

const EXPERIENCE_LABELS_AR: Record<ProgramExperience, string> = {
  beginner: 'مبتدئ',
  intermediate: 'متوسط',
  advanced: 'متقدم',
};

const INJURY_PRESETS = ['الظهر', 'الكتف', 'الركبة', 'المعصم', 'المرفق'];

const WEAK_POINT_OPTIONS: MuscleId[] = [
  'pectoralis_major_clavicular',
  'latissimus_dorsi',
  'deltoid_lateral',
  'deltoid_posterior',
  'biceps_brachii',
  'triceps_long_head',
  'quadriceps',
  'hamstrings',
  'gluteus_maximus',
  'gastrocnemius',
  'rectus_abdominis',
];

function formatRelativeDate(iso: string | null): string {
  if (!iso) return 'لم تُمرّن بعد';
  const hrs = Math.round((Date.now() - new Date(iso).getTime()) / 3600_000);
  if (hrs < 1) return 'منذ أقل من ساعة';
  if (hrs < 24) return `منذ ${hrs} ساعة`;
  const days = Math.floor(hrs / 24);
  return `منذ ${days} يوم`;
}

function formatIsoLatin(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} · ${hh}:${min}`;
}

export const BodyLabView: React.FC<BodyLabViewProps> = ({
  body,
  dailyClarityScore,
  onLogWorkout,
  onImportWorkouts,
  onRequestHandoffToken,
  onMergeBackupV3,
  onAcceptDeload,
  onDismissDeload,
  onToggleAiProgramConsent,
  onSaveActiveProgram,
  onLogSleepHours,
  onToggleHydration,
}) => {
  const [svgView, setSvgView] = useState<'front' | 'back'>('front');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroupId>('chest');
  const [selectedMuscle28, setSelectedMuscle28] = useState<MuscleId>(
    'pectoralis_major_sternal'
  );
  const [showAll28Muscles, setShowAll28Muscles] = useState(false);
  const [customGlbUrl, setCustomGlbUrl] = useState<string | undefined>(undefined);
  const glbInputRef = useRef<HTMLInputElement | null>(null);

  // 2-Tap Workout Logger State
  const [split, setSplit] = useState<WorkoutSplitId>(body.preferredSplit || 'push');
  const [selectedMuscles, setSelectedMuscles] = useState<MuscleGroupId[]>([
    'chest',
    'shoulders',
    'arms',
  ]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [stepsInput, setStepsInput] = useState('');
  const [cardioInput, setCardioInput] = useState('');
  const [exName, setExName] = useState('');
  const [exWeight, setExWeight] = useState('');
  const [exReps, setExReps] = useState('10');
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // AI Program Builder State
  const [programDays, setProgramDays] = useState(4);
  const [programGoal, setProgramGoal] = useState<ProgramGoal>('hypertrophy');
  const [programExperience, setProgramExperience] =
    useState<ProgramExperience>('intermediate');
  const [sessionMinutes, setSessionMinutes] = useState(50);
  const [availableEquipment, setAvailableEquipment] = useState<EquipmentKind[]>([
    'barbell',
    'dumbbell',
    'cable',
    'machine',
    'bodyweight',
  ]);
  const [injuries, setInjuries] = useState<string[]>([]);
  const [customInjuryInput, setCustomInjuryInput] = useState('');
  const [weakPoints, setWeakPoints] = useState<MuscleId[]>(['deltoid_lateral']);
  const [programBusy, setProgramBusy] = useState(false);
  const [programMetaNote, setProgramMetaNote] = useState<string | null>(null);
  const [selectedProgramDayIdx, setSelectedProgramDayIdx] = useState(0);

  // Backup v3 State
  const backupV3InputRef = useRef<HTMLInputElement | null>(null);
  const [pendingBackupV3, setPendingBackupV3] = useState<{
    backup: MizanAzmBackupV3;
    preview: BackupV3Preview;
  } | null>(null);
  const [backupV3Notice, setBackupV3Notice] = useState<string | null>(null);

  // Lyfta MCP State
  const [lyftaToken, setLyftaToken] = useState<string>(() => loadLyftaToken());
  const [showLyftaToken, setShowLyftaToken] = useState(false);
  const [lyftaPrompt, setLyftaPrompt] = useState('');
  const [lyftaBusy, setLyftaBusy] = useState(false);
  const [lyftaError, setLyftaError] = useState<string | null>(null);
  const [lyftaResult, setLyftaResult] = useState<LyftaMcpResponse | null>(null);

  const todayKey = localDateKey();
  const todaySleep = body.sleepLogs.find((s) => s.dateKey === todayKey)?.hours;
  const todayHydrated = body.hydrationLogs.some(
    (h) => h.dateKey === todayKey && h.completed
  );

  // 28-muscle science calculations driven by real workouts + MIZAN sleep/clarity/hydration
  const customExMap = useMemo(() => {
    const map = new Map(Object.entries(EXERCISE_V2_BY_ID));
    for (const c of body.customExercises ?? []) {
      map.set(c.id, c);
    }
    return map;
  }, [body.customExercises]);

  const resolver: ExerciseMuscleResolver = useMemo(
    () => (exerciseId, exerciseName) => {
      if (exerciseId && customExMap.has(exerciseId)) {
        return customExMap.get(exerciseId)!.muscles;
      }
      const byName = AZM_EXERCISE_LIBRARY_V2.find(
        (ex) =>
          ex.nameEn.toLowerCase() === exerciseName.toLowerCase() ||
          ex.nameAr === exerciseName
      );
      if (byName) return byName.muscles;
      return defaultResolveExerciseMuscles(exerciseId, exerciseName) as Partial<
        Record<MuscleId, EngagementLevel>
      >;
    },
    [customExMap]
  );

  const engineWorkouts: EngineWorkoutSession[] = useMemo(() => {
    return body.workouts.map((w) => {
      let exercises: EngineWorkoutExercise[];
      if (w.exercises && w.exercises.length > 0) {
        exercises = w.exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          name: ex.name,
          sets:
            ex.setDetails && ex.setDetails.length > 0
              ? ex.setDetails.map((sd) => ({
                  weightKg: sd.weightKg,
                  reps: sd.reps,
                  rpe: sd.rpe,
                  type: sd.type,
                  done: sd.done,
                }))
              : Array.from({ length: Math.max(1, ex.sets || 1) }, () => ({
                  weightKg: ex.weightKg || 0,
                  reps: ex.reps || 10,
                  rpe: w.rpeAvg,
                  type: 'working' as const,
                  done: true,
                })),
        }));
      } else {
        const setsPerGroup = w.rating === 'light' ? 2 : 3;
        exercises = (w.muscles.length > 0 ? w.muscles : (['chest'] as MuscleGroupId[])).map(
          (m) => ({
            name: QUICK_MUSCLE_BY_ID[m] || m,
            sets: Array.from({ length: setsPerGroup }, () => ({
              weightKg: 20,
              reps: 10,
              rpe: w.rating === 'light' ? 7 : 8,
              type: 'working' as const,
              done: true,
            })),
          })
        );
      }

      return {
        id: w.id,
        createdAt: w.createdAt,
        isActiveRest: w.rating === 'active_rest',
        exercises,
      };
    });
  }, [body.workouts]);

  const recoveryModifier = useMemo(
    () =>
      computeRecoveryModifierFromMizan({
        sleepHours: todaySleep ?? body.sleepLogs[0]?.hours,
        clarityScore: dailyClarityScore,
        hydrated: todayHydrated,
      }),
    [todaySleep, body.sleepLogs, dailyClarityScore, todayHydrated]
  );

  const recovery28 = useMemo(
    () => muscleRecovery(engineWorkouts, Date.now(), recoveryModifier, resolver),
    [engineWorkouts, recoveryModifier, resolver]
  );

  const volume28 = useMemo(
    () => weeklyVolume(engineWorkouts, Date.now(), resolver),
    [engineWorkouts, resolver]
  );

  const lowMizanReadinessLast5Days = useMemo(() => {
    const cutoff = Date.now() - 5 * 24 * 3600_000;
    const recentLowSleepCount = body.sleepLogs.filter(
      (s) => Date.parse(s.loggedAt) >= cutoff && s.hours < 6
    ).length;
    return (
      recentLowSleepCount >= 2 ||
      (typeof dailyClarityScore === 'number' &&
        dailyClarityScore < 40 &&
        (todaySleep ?? 7) < 6.5)
    );
  }, [body.sleepLogs, dailyClarityScore, todaySleep]);

  const lastDeload = body.deloadHistory?.[0] ?? null;
  const activeDeload =
    lastDeload && Date.parse(lastDeload.endsAt) > Date.now() ? lastDeload : null;

  const deloadResult = useMemo(
    () =>
      detectDeload({
        workouts: engineWorkouts,
        lowMizanReadinessLast5Days,
        lastDeloadAtMs: lastDeload ? Date.parse(lastDeload.appliedAt) : null,
        resolver,
      }),
    [engineWorkouts, lowMizanReadinessLast5Days, lastDeload, resolver]
  );

  const isDeloadDismissed = Boolean(
    body.deloadDismissedUntil && Date.parse(body.deloadDismissedUntil) > Date.now()
  );

  const recoveryMap = calculateMuscleRecovery(
    body.workouts,
    body.sleepLogs,
    body.hydrationLogs
  );
  const legacy28 = useMemo(() => collapse28To6Groups(recovery28), [recovery28]);
  const activeMuscle28 = recovery28[selectedMuscle28];
  const activeMuscleStatus = recoveryMap[selectedMuscle];

  const handleSelectSplit = (nextSplit: WorkoutSplitId) => {
    hapticsService.selection();
    setSplit(nextSplit);
    const preset = WORKOUT_SPLIT_PRESETS.find((p) => p.id === nextSplit);
    if (preset) {
      setSelectedMuscles(preset.defaultMuscles);
    }
  };

  const toggleMuscleInLogger = (m: MuscleGroupId) => {
    hapticsService.selection();
    setSplit('custom');
    setSelectedMuscles((prev) =>
      prev.includes(m) ? prev.filter((item) => item !== m) : [...prev, m]
    );
  };

  const handleQuickRating = (rating: WorkoutRating) => {
    hapticsService.success();
    const exercises: ExerciseSetEntry[] =
      exName.trim() && Number(exWeight) > 0
        ? [
            {
              name: exName.trim(),
              sets: 3,
              reps: Math.max(1, Number(exReps) || 10),
              weightKg: Number(exWeight),
            },
          ]
        : [];

    onLogWorkout({
      split,
      muscles: selectedMuscles.length > 0 ? selectedMuscles : ['chest'],
      rating,
      steps: Number(stepsInput) > 0 ? Number(stepsInput) : undefined,
      cardioMinutes: Number(cardioInput) > 0 ? Number(cardioInput) : undefined,
      exercises: exercises.length > 0 ? exercises : undefined,
    });

    setStepsInput('');
    setCardioInput('');
    setExName('');
    setExWeight('');
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseWorkoutCsv(text);
      if (parsed.length === 0) {
        setCsvFeedback('تعذر قراءة التمارين من الملف — تأكد من صيغة Lyfta أو Strong CSV.');
      } else {
        hapticsService.success();
        onImportWorkouts(parsed);
        setCsvFeedback(`تم استيراد ${parsed.length} جلسة تمرين بنجاح وتحديث الاستشفاء.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleGlbUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customGlbUrl) {
      URL.revokeObjectURL(customGlbUrl);
    }
    const url = URL.createObjectURL(file);
    setCustomGlbUrl(url);
    e.target.value = '';
  };

  const toggleEquipment = (eq: EquipmentKind) => {
    hapticsService.selection();
    setAvailableEquipment((prev) => {
      if (prev.includes(eq)) {
        const next = prev.filter((item) => item !== eq);
        return next.length > 0 ? next : ['bodyweight'];
      }
      return [...prev, eq];
    });
  };

  const toggleInjury = (label: string) => {
    hapticsService.selection();
    setInjuries((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  const toggleWeakPoint = (m: MuscleId) => {
    hapticsService.selection();
    setWeakPoints((prev) =>
      prev.includes(m)
        ? prev.filter((x) => x !== m)
        : prev.length >= 4
          ? [...prev.slice(1), m]
          : [...prev, m]
    );
  };

  const handleGenerateProgram = async () => {
    if (programBusy) return;
    hapticsService.medium();
    setProgramBusy(true);
    setProgramMetaNote(null);

    const extraInj = customInjuryInput.trim();
    const combinedInjuries =
      extraInj && !injuries.includes(extraInj) ? [...injuries, extraInj] : injuries;

    const req: UserProgramRequest = {
      daysPerWeek: programDays,
      availableEquipment,
      goal: programGoal,
      experience: programExperience,
      sessionMinutes,
      injuries: combinedInjuries,
      weakPoints,
    };

    const summary = buildAggregateTrainingSummary({
      request: req,
      recoveryMap: recovery28,
      volumeMap: volume28,
    });

    try {
      const res = await generateAiTrainingProgram({
        req,
        summary,
        allowAi: Boolean(body.aiProgramConsent),
        customExercises: body.customExercises,
      });
      onSaveActiveProgram?.(res.program);
      setSelectedProgramDayIdx(0);
      setProgramMetaNote(
        res.usedFallback
          ? `تم توليد الخطة عبر ${res.modelLabel}${
              res.rejectionReasons.length > 0
                ? ` (تم تصحيح: ${res.rejectionReasons[0]})`
                : ''
            }`
          : `تم اعتماد خطة الذكاء الاصطناعي (${res.modelLabel})`
      );
      hapticsService.success();
    } finally {
      setProgramBusy(false);
    }
  };

  const handleExportBackupV3 = () => {
    hapticsService.light();
    const workoutsV3: BackupWorkoutV3[] = body.workouts.map((w) => ({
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
      totalVolumeKg: Math.round(
        (w.exercises ?? []).reduce(
          (sum, ex) => sum + Math.max(0, ex.sets) * Math.max(0, ex.reps) * Math.max(0, ex.weightKg),
          0
        )
      ),
      durationSec: w.durationSec,
      rpeAvg: w.rpeAvg,
    }));

    const backup = buildBackupV3({
      sourceApp: 'mizan',
      unit: 'kg',
      workouts: workoutsV3,
      customExercises: body.customExercises ?? [],
      deloadHistory: body.deloadHistory ?? [],
      preferences: { unit: 'kg' },
    });

    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mizan-azm-backup-v3-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupV3Notice(
      `تم تصدير نسخة كاملة v3 (${workoutsV3.length} جلسة) — تُعاد حسابات الاستشفاء تلقائياً عند الاستيراد.`
    );
  };

  const handlePickBackupV3File = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseAndValidateBackupV3(text);
      if (!parsed.ok) {
        setBackupV3Notice(parsed.errorAr);
      } else {
        setBackupV3Notice(null);
        setPendingBackupV3({ backup: parsed.backup, preview: parsed.preview });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmBackupV3Merge = () => {
    if (!pendingBackupV3 || !onMergeBackupV3) return;
    const counts = onMergeBackupV3(pendingBackupV3.backup);
    setPendingBackupV3(null);
    setBackupV3Notice(
      counts.workoutsAdded > 0
        ? `تم دمج ${counts.workoutsAdded} جلسة جديدة (${counts.setsAdded} مجموعة) وتحديث خريطة الـ 28 عضلة.`
        : 'جميع الجلسات موجودة مسبقاً — لم تتكرر أي بيانات أو نقاط.'
    );
  };

  const buildRecoverySummary = () => {
    const ready = ALL_MUSCLES.filter((m) => legacy28[m] >= 75).map(
      (m) => `${MUSCLE_LABELS[m]} (${legacy28[m]}%)`
    );
    const fatigued = ALL_MUSCLES.filter((m) => legacy28[m] < 75).map(
      (m) => `${MUSCLE_LABELS[m]} (${legacy28[m]}%)`
    );
    return [
      `عضلات جاهزة للتمرين: ${ready.join('، ') || 'لا يوجد'}`,
      `عضلات قيد الاستشفاء: ${fatigued.join('، ') || 'لا يوجد'}`,
      `نوم اليوم: ${todaySleep !== undefined ? `${todaySleep} ساعات` : 'غير مسجل'}`,
      `الترطيب اليوم: ${todayHydrated ? 'مكتمل (2.5 لتر)' : 'غير مكتمل'}`,
    ].join('\n');
  };

  const handleRunLyfta = async (mode: LyftaMcpMode) => {
    if (lyftaBusy) return;
    if (mode === 'ask_coach' && !lyftaPrompt.trim()) return;
    hapticsService.medium();
    setLyftaBusy(true);
    setLyftaError(null);

    try {
      const res = await runLyftaMcp({
        mode,
        prompt: lyftaPrompt.trim() || undefined,
        authToken: lyftaToken.trim() || undefined,
        recoverySummary: buildRecoverySummary(),
      });
      setLyftaResult(res);
      if (mode === 'sync_workouts' && res.workouts.length > 0) {
        onImportWorkouts(res.workouts);
        setCsvFeedback(`تمت مزامنة ${res.workouts.length} جلسة تمرين من Lyfta MCP بنجاح.`);
      }
      if (mode === 'ask_coach') {
        setLyftaPrompt('');
      }
      hapticsService.success();
    } catch (err) {
      setLyftaError(err instanceof Error ? err.message : 'تعذر الاتصال بخادم Lyfta MCP.');
    } finally {
      setLyftaBusy(false);
    }
  };

  const realSessionCount = body.workouts.filter(
    (w) => w.rating !== 'active_rest'
  ).length;

  const activeProgram = body.activeProgram ?? null;
  const currentProgramDay =
    activeProgram?.days[
      Math.min(selectedProgramDayIdx, Math.max(0, activeProgram.days.length - 1))
    ] ?? null;

  const visibleMuscles28 = useMemo(() => {
    if (showAll28Muscles) return ALL_MUSCLE_IDS;
    return [...ALL_MUSCLE_IDS]
      .sort((a, b) => recovery28[a].readiness - recovery28[b].readiness)
      .slice(0, 8);
  }, [showAll28Muscles, recovery28]);

  return (
    <div className="space-y-5 pb-4">
      {/* Celebratory Gear Unlock Banner */}
      <AnimatePresence>
        {body.unlockedGearIds.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mizan-card rounded-3xl p-4 border border-[#E5B869]/40 bg-[#E5B869]/[0.07] flex items-start gap-3"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E5B869]/20 text-[#E5B869]">
              <Award className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#E5B869]">
                ترقية استحقاق المعدات ({body.unlockedGearIds.length} مفتوحة)
              </p>
              <p className="text-xs leading-relaxed text-[#CBD5E1] mt-0.5 tabular-nums">
                التزامك الرياضي ({realSessionCount} جلسة) فتح لك أدوات المستوى 2 في قائمة الأمنيات تلقائياً.
              </p>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Calm Deload Detection Banner or Active Deload Badge */}
      {activeDeload ? (
        <section className="mizan-card rounded-3xl p-4 border border-[#2DD4BF]/35 bg-[#2DD4BF]/[0.06] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#2DD4BF]">
              أسبوع التخفيف (Deload) نشط
            </p>
            <p className="text-[11px] text-[#CBD5E1] mt-0.5 tabular-nums">
              نصف الحجم المعتاد · شدة 90% · سقف الجهد RPE 7 حتى{' '}
              {formatIsoLatin(activeDeload.endsAt).slice(0, 10)}
            </p>
          </div>
          <ShieldCheck className="h-5 w-5 text-[#2DD4BF] shrink-0" aria-hidden="true" />
        </section>
      ) : (
        deloadResult.recommend &&
        !isDeloadDismissed && (
          <section className="mizan-card rounded-3xl p-4 border border-[#F59E0B]/40 bg-[#F59E0B]/[0.08] space-y-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#E5B869] tabular-nums">
                اقتراح أسبوع تخفيف ذكي ({deloadResult.score}/5 مؤشرات)
              </p>
              <ul className="space-y-1 text-[11px] text-[#E2E8F0]">
                {deloadResult.reasons.slice(0, 4).map((r) => (
                  <li key={r}>• {r}</li>
                ))}
              </ul>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onAcceptDeload?.(deloadResult.reasons)}
                className="min-h-[44px] rounded-2xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold px-3"
              >
                اعتماد أسبوع التخفيف
              </button>
              <button
                type="button"
                onClick={() => onDismissDeload?.()}
                className="min-h-[44px] rounded-2xl bg-white/[0.04] border border-white/[0.1] text-xs font-medium text-[#CBD5E1] px-3"
              >
                تأجيل 7 أيام
              </button>
            </div>
          </section>
        )
      )}

      {/* Daily Recovery Modifiers: Sleep Hours & Hydration/Protein Toggle */}
      <section className="mizan-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-[#CBD5E1]">
            <Moon className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
            <span>ساعات النوم (تؤثر على معامل الاستشفاء {recoveryModifier}x)</span>
          </div>
          {todaySleep !== undefined && (
            <span className="text-xs font-semibold text-[#E5B869] tabular-nums">
              {todaySleep} س
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { hours: 5, label: 'أقل من 6 س (-16%)' },
            { hours: 7, label: '7 ساعات (+6%)' },
            { hours: 8, label: '8+ ساعات (+15%)' },
          ].map((opt) => {
            const active = todaySleep === opt.hours;
            return (
              <button
                key={opt.hours}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  onLogSleepHours(opt.hours);
                }}
                className={`min-h-[44px] rounded-xl px-2 text-[11px] font-medium transition-all tabular-nums ${
                  active
                    ? 'bg-[#2DD4BF]/18 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                    : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            hapticsService.light();
            onToggleHydration();
          }}
          className={`w-full min-h-[44px] rounded-2xl px-4 flex items-center justify-between text-xs font-medium transition-all ${
            todayHydrated
              ? 'bg-[#2DD4BF]/15 border border-[#2DD4BF]/50 text-[#F8FAFC]'
              : 'bg-white/[0.04] border border-white/[0.08] text-[#CBD5E1]'
          }`}
        >
          <span className="flex items-center gap-2">
            <Droplets
              className={`h-4 w-4 ${todayHydrated ? 'text-[#2DD4BF]' : 'text-[#94A3B8]'}`}
              aria-hidden="true"
            />
            <span>الماء والتغذية البروتينية اليوم (+12% استشفاء)</span>
          </span>
          <span className="text-[#E5B869] tabular-nums">
            {todayHydrated ? 'مكتمل ✓' : '+30 نقطة'}
          </span>
        </button>

        {(() => {
          const todayNut = (body.nutritionLogs ?? []).find((n) => n.dateKey === todayKey);
          const lastSleepHours = body.sleepLogs[0]?.hours;
          return (
            <div className="space-y-2 pt-1">
              {todayNut && (
                <div className="rounded-xl bg-[#0B0F14]/70 border border-white/[0.06] px-3 py-2 flex items-center justify-between text-[11px] text-[#CBD5E1] tabular-nums">
                  <span>ماء اليوم: {todayNut.waterLiters} لتر</span>
                  <span>بروتين اليوم: {todayNut.proteinGrams} غ</span>
                </div>
              )}
              {typeof lastSleepHours === 'number' && lastSleepHours < 6 && (
                <p className="rounded-xl bg-[#E5B869]/10 border border-[#E5B869]/25 px-3 py-2 text-[11px] text-[#E5B869] tabular-nums">
                  نومك الأخير ({lastSleepHours} س) أقل من 6 ساعات — يُفضّل تمرين استشفاء خفيف اليوم.
                </p>
              )}
            </div>
          );
        })()}
      </section>

      {/* Interactive 3D Three.js Anatomy Viewer & 28-Muscle Readiness */}
      <section className="rounded-3xl border border-white/[0.1] bg-[#0B0F14] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              خريطة الاستشفاء التشريحية (28 عضلة)
            </h2>
            <p className="text-[11px] text-[#8191A6]">
              اسحب لتدوير المجسّم أو اضغط على أي عضلة لمعرفة جاهزيتها
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              ref={glbInputRef}
              type="file"
              accept=".glb,.gltf"
              onChange={handleGlbUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => glbInputRef.current?.click()}
              className="min-h-[44px] px-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[10px] text-[#94A3B8] hover:text-[#CBD5E1]"
              title="استيراد مجسّم .glb مخصص"
            >
              نموذج .glb
            </button>
          </div>
        </div>

        {/* Never apply backdrop-blur over WebGL <canvas> */}
        <ThreeAnatomy3D
          mode="recovery"
          recoveryMap={recovery28}
          glbUrl={customGlbUrl}
          heightClassName="h-[320px] sm:h-[360px]"
          initialViewSide={svgView}
          onSelectMuscle={(mId) => {
            setSelectedMuscle28(mId);
            setSelectedMuscle(MUSCLE_META_MAP[mId].group6);
            setSvgView(MUSCLE_META_MAP[mId].cameraSide);
          }}
          renderFallback2D={({ onSelectMuscle }) => (
            <div className="space-y-3 py-2">
              <div className="flex justify-center gap-2">
                {(['front', 'back'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => {
                      hapticsService.selection();
                      setSvgView(side);
                    }}
                    className={`min-h-[44px] px-4 rounded-xl text-xs font-medium ${
                      svgView === side
                        ? 'bg-[#131A22] text-[#E5B869] border border-[#E5B869]/40'
                        : 'text-[#8191A6] bg-white/[0.03]'
                    }`}
                  >
                    {side === 'front' ? 'الأمام' : 'الخلف'}
                  </button>
                ))}
              </div>
              <MuscleRecoverySvg
                view={svgView}
                recoveryMap={recoveryMap}
                selectedMuscle={selectedMuscle}
                onSelectMuscle={(muscle) => {
                  setSelectedMuscle(muscle);
                  const first28 = ALL_MUSCLE_IDS.find(
                    (id) => MUSCLE_META_MAP[id].group6 === muscle
                  );
                  if (first28) {
                    setSelectedMuscle28(first28);
                    onSelectMuscle(first28);
                  }
                }}
              />
            </div>
          )}
        />

        {/* Quick 6-Group Summary Strip */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {ALL_MUSCLES.map((m) => {
            const pct = legacy28[m];
            const active = selectedMuscle === m;
            const colorHex =
              pct >= 85
                ? RECOVERY_COLORS.ready
                : pct >= 60
                  ? RECOVERY_COLORS.recovering
                  : pct >= 30
                    ? RECOVERY_COLORS.fatigued
                    : RECOVERY_COLORS.veryFatigued;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setSelectedMuscle(m);
                  const match28 = ALL_MUSCLE_IDS.find(
                    (id) => MUSCLE_META_MAP[id].group6 === m
                  );
                  if (match28) {
                    setSelectedMuscle28(match28);
                    setSvgView(MUSCLE_META_MAP[match28].cameraSide);
                  }
                }}
                className={`min-h-[48px] py-1.5 px-1 rounded-xl text-center transition-all ${
                  active
                    ? 'bg-white/[0.1] border border-white/25'
                    : 'bg-white/[0.03] border border-white/[0.05]'
                }`}
              >
                <p className="text-[11px] text-[#CBD5E1] truncate">{MUSCLE_LABELS[m]}</p>
                <p
                  className="text-[11px] font-semibold tabular-nums"
                  style={{ color: colorHex }}
                >
                  {pct}%
                </p>
              </button>
            );
          })}
        </div>

        {/* Selected 28-Muscle Readiness & Weekly Volume Inspector */}
        <div className="rounded-2xl bg-[#131A22]/90 border border-white/[0.08] p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-[#F8FAFC]">
                {activeMuscle28.meta.nameAr}
              </span>
              <span className="text-[11px] text-[#94A3B8]">
                · {formatRelativeDate(activeMuscle28.lastTrainedAt ?? activeMuscleStatus.lastTrainedAt)}
              </span>
            </div>
            <p className="text-xs text-[#94A3B8] mt-0.5 tabular-nums">
              {activeMuscle28.bandLabelAr} ·{' '}
              {activeMuscle28.hoursToReady85 > 0
                ? `${activeMuscle28.hoursToReady85} س للجاهزية التامة`
                : 'جاهزة للأداء الكامل'}{' '}
              · حجم الأسبوع: {volume28[selectedMuscle28].effectiveSets}/
              {activeMuscle28.meta.weeklyOptimalSets} مجموعات
            </p>
          </div>

          <div className="text-end shrink-0">
            <span
              className="text-xl font-semibold tabular-nums"
              style={{ color: activeMuscle28.color }}
            >
              {activeMuscle28.readiness}%
            </span>
          </div>
        </div>

        {/* 28-Muscle Weekly Volume Horizontal Bars */}
        <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#CBD5E1]">
              الجاهزية والحجم الأسبوعي الفعلي (MEV / MAV / MRV)
            </h3>
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                setShowAll28Muscles((v) => !v);
              }}
              className="min-h-[44px] px-2.5 text-[11px] font-medium text-[#2DD4BF]"
            >
              {showAll28Muscles ? 'عرض الملخص' : 'عرض الـ 28 عضلة'}
            </button>
          </div>

          <div className="space-y-2">
            {visibleMuscles28.map((mId) => {
              const rec = recovery28[mId];
              const vol = volume28[mId];
              const pctCeiling = Math.min(
                100,
                Math.round((vol.effectiveSets / Math.max(1, rec.meta.weeklyCeilingSets)) * 100)
              );
              return (
                <button
                  key={mId}
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    setSelectedMuscle28(mId);
                    setSelectedMuscle(rec.meta.group6);
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.025] border border-white/[0.05] px-3 py-2 text-start space-y-1.5 hover:border-white/[0.15]"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#E2E8F0] font-medium truncate">
                      {rec.meta.nameAr}
                    </span>
                    <span className="tabular-nums text-[#94A3B8] shrink-0">
                      <span style={{ color: rec.color }} className="font-semibold">
                        {rec.readiness}%
                      </span>{' '}
                      · {vol.effectiveSets}/{rec.meta.weeklyOptimalSets} م
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pctCeiling}%`,
                        backgroundColor: rec.color,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* AI Training Program Builder (Phase 5) */}
      <section className="mizan-card rounded-3xl p-5 space-y-4 border border-[#2DD4BF]/25">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#F8FAFC]">
                المصمم الذكي لبرامج التمرين
              </h2>
            </div>
            <p className="text-[11px] text-[#94A3B8]">
              يُصمّم خطة أسبوعية متوافقة مع حدود التعافي، المعدات المتاحة، والإصابات.
            </p>
          </div>
        </div>

        {/* Days per Week & Session Minutes */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#CBD5E1]">
            <span>أيام التدريب أسبوعياً</span>
            <span className="text-[#2DD4BF] font-semibold tabular-nums">
              {programDays} أيام · {sessionMinutes} دقيقة
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {[2, 3, 4, 5, 6].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setProgramDays(d);
                }}
                className={`min-h-[44px] rounded-xl text-xs font-semibold tabular-nums ${
                  programDays === d
                    ? 'bg-[#2DD4BF]/20 border border-[#2DD4BF]/60 text-[#F8FAFC]'
                    : 'bg-white/[0.03] border border-white/[0.07] text-[#94A3B8]'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        {/* Goal & Experience */}
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px] text-[#94A3B8]">
            <span>الهدف</span>
            <select
              value={programGoal}
              onChange={(e) => setProgramGoal(e.target.value as ProgramGoal)}
              className="w-full min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.1] px-2.5 text-xs text-[#F8FAFC]"
            >
              {(Object.keys(GOAL_LABELS_AR) as ProgramGoal[]).map((g) => (
                <option key={g} value={g}>
                  {GOAL_LABELS_AR[g]}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[11px] text-[#94A3B8]">
            <span>المستوى</span>
            <select
              value={programExperience}
              onChange={(e) => setProgramExperience(e.target.value as ProgramExperience)}
              className="w-full min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.1] px-2.5 text-xs text-[#F8FAFC]"
            >
              {(Object.keys(EXPERIENCE_LABELS_AR) as ProgramExperience[]).map((exp) => (
                <option key={exp} value={exp}>
                  {EXPERIENCE_LABELS_AR[exp]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Session Duration */}
        <div className="grid grid-cols-4 gap-1.5">
          {[35, 45, 60, 75].map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => {
                hapticsService.selection();
                setSessionMinutes(mins);
              }}
              className={`min-h-[44px] rounded-xl text-[11px] font-medium tabular-nums ${
                sessionMinutes === mins
                  ? 'bg-[#E5B869]/18 border border-[#E5B869]/50 text-[#F8FAFC]'
                  : 'bg-white/[0.03] border border-white/[0.07] text-[#94A3B8]'
              }`}
            >
              {mins} د
            </button>
          ))}
        </div>

        {/* Available Equipment */}
        <div className="space-y-1.5">
          <p className="text-[11px] text-[#94A3B8]">المعدات المتاحة</p>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(EQUIPMENT_LABELS_AR) as EquipmentKind[]).map((eq) => {
              const active = availableEquipment.includes(eq);
              return (
                <button
                  key={eq}
                  type="button"
                  onClick={() => toggleEquipment(eq)}
                  className={`min-h-[44px] px-3 rounded-xl text-[11px] font-medium ${
                    active
                      ? 'bg-[#2DD4BF]/18 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                      : 'bg-white/[0.03] border border-white/[0.07] text-[#8191A6]'
                  }`}
                >
                  {EQUIPMENT_LABELS_AR[eq]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Injuries & Weak Points */}
        <div className="space-y-2">
          <p className="text-[11px] text-[#94A3B8]">إصابات أو مواضع يُفضّل تجنّب ضغطها (اختياري)</p>
          <div className="flex flex-wrap gap-1.5">
            {INJURY_PRESETS.map((inj) => {
              const active = injuries.includes(inj);
              return (
                <button
                  key={inj}
                  type="button"
                  onClick={() => toggleInjury(inj)}
                  className={`min-h-[44px] px-3 rounded-xl text-[11px] font-medium ${
                    active
                      ? 'bg-[#F59E0B]/18 border border-[#F59E0B]/50 text-[#F8FAFC]'
                      : 'bg-white/[0.03] border border-white/[0.07] text-[#8191A6]'
                  }`}
                >
                  {inj}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={customInjuryInput}
            onChange={(e) => setCustomInjuryInput(e.target.value)}
            placeholder="أضف ملاحظة إصابة أخرى (مثل: أسفل الظهر)"
            className="w-full min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC]"
          />
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] text-[#94A3B8]">عضلات التركيز الإضافية (حتى 4)</p>
          <div className="flex flex-wrap gap-1.5">
            {WEAK_POINT_OPTIONS.map((mId) => {
              const active = weakPoints.includes(mId);
              return (
                <button
                  key={mId}
                  type="button"
                  onClick={() => toggleWeakPoint(mId)}
                  className={`min-h-[44px] px-2.5 rounded-xl text-[11px] ${
                    active
                      ? 'bg-[#E5B869]/18 border border-[#E5B869]/50 text-[#F8FAFC]'
                      : 'bg-white/[0.03] border border-white/[0.07] text-[#8191A6]'
                  }`}
                >
                  {MUSCLE_META_MAP[mId].nameAr}
                </button>
              );
            })}
          </div>
        </div>

        {/* Privacy Consent Toggle (Aggregate Metrics Only) */}
        <label className="flex items-start gap-2.5 rounded-2xl bg-[#0B0F14]/80 border border-white/[0.08] p-3 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(body.aiProgramConsent)}
            onChange={(e) => onToggleAiProgramConsent?.(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#2DD4BF]"
          />
          <span className="text-[11px] leading-relaxed text-[#CBD5E1]">
            أوافق على إرسال ملخصات التمرين والتعافي الرقمية فقط للذكاء الاصطناعي لتخصيص الجدول (دون إرسال الملاحظات الشخصية أو الصور).
          </span>
        </label>

        <button
          type="button"
          disabled={programBusy}
          onClick={() => void handleGenerateProgram()}
          className="w-full min-h-[48px] rounded-2xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-45"
        >
          {programBusy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {body.aiProgramConsent
              ? 'تصميم برنامج ذكي مخصّص الآن'
              : 'توليد برنامج علمي محلي فوراً'}
          </span>
        </button>

        {programMetaNote && (
          <p className="text-[11px] text-[#2DD4BF] leading-relaxed">{programMetaNote}</p>
        )}

        {/* Render Active Training Plan */}
        {activeProgram && (
          <div className="rounded-2xl bg-[#0B0F14]/90 border border-white/[0.09] p-4 space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-[#F8FAFC]">
                  {activeProgram.titleAr}
                </h3>
                <span className="text-[10px] text-[#E5B869] shrink-0">
                  {activeProgram.source === 'gemini_validated' ? 'مخصّص بالذكاء' : 'محرك علمي'}
                </span>
              </div>
              <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                {activeProgram.rationaleAr}
              </p>
            </div>

            {activeProgram.medicalNoticeAr && (
              <p className="rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/30 px-3 py-2 text-[11px] text-[#E5B869] leading-relaxed">
                {activeProgram.medicalNoticeAr}
              </p>
            )}

            {/* Day Switcher */}
            <div className="flex flex-wrap gap-1.5">
              {activeProgram.days.map((d, idx) => (
                <button
                  key={d.dayIndex}
                  type="button"
                  onClick={() => setSelectedProgramDayIdx(idx)}
                  className={`min-h-[44px] px-3 rounded-xl text-[11px] font-semibold tabular-nums ${
                    selectedProgramDayIdx === idx
                      ? 'bg-[#2DD4BF]/20 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                      : 'bg-white/[0.03] border border-white/[0.07] text-[#94A3B8]'
                  }`}
                >
                  اليوم {d.dayIndex}
                </button>
              ))}
            </div>

            {currentProgramDay && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#E5B869]">
                  {currentProgramDay.titleAr}
                </p>
                <div className="space-y-1.5">
                  {currentProgramDay.exercises.map((item, idx) => {
                    const exDef =
                      EXERCISE_V2_BY_ID[item.exerciseId] ||
                      customExMap.get(item.exerciseId);
                    return (
                      <div
                        key={`${item.exerciseId}-${idx}`}
                        className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#F8FAFC] truncate">
                            {exDef?.nameAr || item.exerciseId}
                          </p>
                          {item.noteAr && (
                            <p className="text-[10px] text-[#94A3B8] truncate">
                              {item.noteAr}
                            </p>
                          )}
                        </div>
                        <span className="text-[11px] text-[#2DD4BF] tabular-nums shrink-0">
                          {item.sets} × {item.repRange[0]}-{item.repRange[1]} · RPE {item.targetRpe}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <p className="text-[10px] text-[#8191A6] pt-1 border-t border-white/[0.06]">
              {activeProgram.disclaimerAr}
            </p>
          </div>
        )}
      </section>

      {/* Fast 2-Tap Workout Logger + CSV Import */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Dumbbell className="h-4.5 w-4.5 text-[#E5B869]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F8FAFC]">تسجيل التمرين السريع</h2>
          </div>
          <span className="text-[11px] text-[#8191A6] tabular-nums">
            {realSessionCount} جلسة مسجلة
          </span>
        </div>

        {/* Step 1: Split Selector */}
        <div className="flex flex-wrap gap-1.5">
          {WORKOUT_SPLIT_PRESETS.map((preset) => {
            const active = split === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectSplit(preset.id)}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium transition-all ${
                  active
                    ? 'bg-[#E5B869]/18 border border-[#E5B869]/55 text-[#F8FAFC]'
                    : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Customizable Muscle Selection */}
        <div className="space-y-1.5">
          <p className="text-[11px] text-[#8191A6]">العضلات المستهدفة (قابلة للتخصيص)</p>
          <div className="flex flex-wrap gap-1.5">
            {ALL_MUSCLES.map((m) => {
              const active = selectedMuscles.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleMuscleInLogger(m)}
                  className={`min-h-[44px] px-3 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-all ${
                    active
                      ? 'bg-[#2DD4BF]/18 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                      : 'bg-white/[0.03] border border-white/[0.06] text-[#8191A6]'
                  }`}
                >
                  {active && <Check className="h-3 w-3 text-[#2DD4BF]" aria-hidden="true" />}
                  <span>{MUSCLE_LABELS[m]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Sets / Steps / Cardio Drawer */}
        <div>
          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="min-h-[44px] text-xs text-[#2DD4BF] flex items-center gap-1"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showAdvanced ? 'إخفاء التفاصيل الاختيارية' : 'إضافة خطوات / كارديو / وزن تمرين'}</span>
          </button>

          {showAdvanced && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="relative">
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="الخطوات (مثلاً 8000)"
                  value={stepsInput}
                  onChange={(e) => setStepsInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
                />
              </div>
              <div className="relative">
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="كارديو (دقيقة)"
                  value={cardioInput}
                  onChange={(e) => setCardioInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
                />
              </div>
              <input
                type="text"
                placeholder="اسم تمرين (اختياري)"
                value={exName}
                onChange={(e) => setExName(e.target.value)}
                className="col-span-2 min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC]"
              />
              <input
                type="number"
                inputMode="decimal"
                placeholder="الوزن (كجم)"
                value={exWeight}
                onChange={(e) => setExWeight(e.target.value)}
                className="min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
              />
              <input
                type="number"
                inputMode="numeric"
                placeholder="التكرارات"
                value={exReps}
                onChange={(e) => setExReps(e.target.value)}
                className="min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
              />
            </div>
          )}
        </div>

        {/* Step 2: 1-Tap Rating Buttons */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          {WORKOUT_RATING_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleQuickRating(opt.id)}
              className="min-h-[58px] rounded-2xl px-2 py-2 bg-white/[0.04] border border-white/[0.08] hover:border-[#2DD4BF]/50 flex flex-col items-center justify-center text-center active:scale-95 transition-all"
            >
              <span className="text-[11.5px] font-semibold text-[#F8FAFC] leading-tight">
                {opt.label}
              </span>
              <span className="text-[11px] text-[#E5B869] tabular-nums mt-1">
                +{opt.points} نقطة
              </span>
            </button>
          ))}
        </div>

        {/* CSV Import (Lyfta / Strong compatible) */}
        <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-[#CBD5E1] flex items-center gap-1.5 hover:border-white/20"
          >
            <Upload className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
            <span>استيراد CSV (Lyfta / Strong)</span>
          </button>

          {body.workouts[0]?.steps && (
            <span className="text-[11px] text-[#94A3B8] flex items-center gap-1 tabular-nums">
              <Footprints className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
              <span>{body.workouts[0].steps} خطوة</span>
            </span>
          )}
        </div>

        {csvFeedback && (
          <p className="text-xs text-[#2DD4BF] leading-relaxed">{csvFeedback}</p>
        )}

        {/* Recent Workouts Mini History */}
        {body.workouts.length > 0 && (
          <div className="pt-2 border-t border-white/[0.06] space-y-2">
            <p className="text-[11px] text-[#8191A6]">آخر الجلسات</p>
            {body.workouts.slice(0, 3).map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between text-xs text-[#CBD5E1]"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Activity className="h-3.5 w-3.5 text-[#2DD4BF] shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {w.muscles.map((m) => MUSCLE_LABELS[m]).join(' · ')}
                  </span>
                </span>
                <span className="text-[11px] text-[#E5B869] tabular-nums shrink-0">
                  +{w.pointsAwarded}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Lyfta MCP Fitness Coach & Live Sync */}
      <section className="mizan-card rounded-3xl p-5 space-y-4 border border-[#2DD4BF]/25">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#2DD4BF] shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#F8FAFC] truncate">
                مدرب Lyfta MCP الذكي
              </h2>
            </div>
            <p dir="ltr" className="text-[11px] text-[#8191A6] truncate mt-0.5 text-start">
              {LYFTA_MCP_URL}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setShowLyftaToken((v) => !v);
            }}
            className="min-h-[44px] px-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] text-[#CBD5E1] flex items-center gap-1 shrink-0"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
            <span>{lyftaToken ? 'المفتاح محفوظ' : 'مفتاح Lyfta'}</span>
          </button>
        </div>

        <AnimatePresence>
          {showLyftaToken && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <input
                type="password"
                dir="ltr"
                value={lyftaToken}
                onChange={(e) => {
                  setLyftaToken(e.target.value);
                  saveLyftaToken(e.target.value);
                }}
                placeholder="Lyfta Bearer / API Token (اختياري إذا كان مضبوطاً في الخادم)"
                className="w-full h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] outline-none focus:border-[#2DD4BF]/50"
              />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={lyftaBusy}
            onClick={() => void handleRunLyfta('recommend_workout')}
            className="min-h-[44px] rounded-2xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-45 active:scale-95 transition-all"
          >
            <Dumbbell className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>تمرين حسب الاستشفاء</span>
          </button>

          <button
            type="button"
            disabled={lyftaBusy}
            onClick={() => void handleRunLyfta('sync_workouts')}
            className="min-h-[44px] rounded-2xl bg-white/[0.05] border border-white/[0.1] text-xs font-semibold text-[#F8FAFC] flex items-center justify-center gap-1.5 disabled:opacity-45 active:scale-95 transition-all"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#E5B869] shrink-0 ${lyftaBusy ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>مزامنة من Lyfta</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={lyftaPrompt}
            onChange={(e) => setLyftaPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleRunLyfta('ask_coach');
              }
            }}
            placeholder="اسأل Lyfta MCP: بدائل للصدر، خطة 3 أيام، تحليل أوزاني..."
            className="flex-1 h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] outline-none focus:border-[#2DD4BF]/50"
          />
          <button
            type="button"
            disabled={lyftaBusy || !lyftaPrompt.trim()}
            onClick={() => void handleRunLyfta('ask_coach')}
            className="h-11 px-4 rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold flex items-center justify-center shrink-0 disabled:opacity-40 active:scale-95 transition-all"
          >
            {lyftaBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'إرسال'}
          </button>
        </div>

        {lyftaBusy && (
          <div className="rounded-2xl bg-[#0B0F14]/75 border border-[#2DD4BF]/25 p-3.5 space-y-2 animate-pulse">
            <div className="h-3 w-32 rounded-full bg-[#2DD4BF]/20" />
            <div className="h-2.5 w-3/4 rounded-full bg-white/[0.08]" />
          </div>
        )}

        {lyftaError && (
          <p className="text-xs text-[#F59E0B] bg-[#D97706]/10 border border-[#D97706]/30 rounded-xl p-3">
            {lyftaError}
          </p>
        )}

        {!lyftaBusy && lyftaResult && (
          <div className="rounded-2xl bg-[#0B0F14]/80 border border-white/[0.07] p-3.5 space-y-2">
            {lyftaResult.steps.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {lyftaResult.steps.slice(0, 4).map((st, idx) => (
                  <span
                    key={`${st.type}-${idx}`}
                    className="rounded-lg bg-[#2DD4BF]/12 border border-[#2DD4BF]/30 px-2 py-0.5 text-[10px] text-[#2DD4BF]"
                  >
                    {st.type === 'mcp_call' ? `MCP: ${st.detail.split('(')[0]}` : 'MCP Result'}
                  </span>
                ))}
              </div>
            )}
            <p className="text-xs leading-relaxed text-[#E2E8F0] whitespace-pre-wrap">
              {lyftaResult.output}
            </p>
          </div>
        )}
      </section>

      {/* 4. MIZAN Ecosystem Companion: عَزْم (AZM) + Full Sync v3 */}
      <section className="mizan-card rounded-3xl p-5 space-y-3 border border-[#E5B869]/25">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#E5B869]">
              منظومة مِيزَان · المزامنة الكاملة v3
            </p>
            <h2 className="text-sm font-semibold text-[#F8FAFC] mt-0.5">
              {MIZAN_ECOSYSTEM_APPS.azm.arabicName} ({MIZAN_ECOSYSTEM_APPS.azm.latinName})
            </h2>
            <p className="text-[11px] text-[#94A3B8] mt-0.5 tabular-nums">
              {body.lastFullSyncMeta
                ? `آخر مزامنة: ${formatIsoLatin(body.lastFullSyncMeta.at)} (${body.lastFullSyncMeta.summary})`
                : MIZAN_ECOSYSTEM_APPS.azm.tagline}
            </p>
          </div>
          <a
            href={`${MIZAN_ECOSYSTEM_APPS.azm.scheme}open`}
            onClick={() => hapticsService.light()}
            className="min-h-[44px] px-4 rounded-2xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold flex items-center justify-center shrink-0 active:scale-95 transition-all"
          >
            فتح عَزْم
          </a>
        </div>

        <button
          type="button"
          onClick={async () => {
            try {
              const clip = await navigator.clipboard.readText();
              if (!clip.trim()) {
                setCsvFeedback('انسخ رمز المزامنة من تطبيق عَزْم أولاً ثم اضغط هنا.');
                return;
              }
              if (onRequestHandoffToken) {
                const res = onRequestHandoffToken(clip.trim());
                if (res.ok) hapticsService.light();
                setCsvFeedback(res.message);
              } else {
                setCsvFeedback('افتح رابط المزامنة /ingest من تطبيق عَزْم لإتمام الاستيراد.');
              }
            } catch {
              setCsvFeedback('تعذر قراءة الحافظة — استخدم رابط المزامنة المباشر من داخل عَزْم.');
            }
          }}
          className="w-full min-h-[44px] rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] font-medium text-[#CBD5E1] hover:border-[#E5B869]/40 transition-colors"
        >
          استلام آخر تمرين من عَزْم (عبر الحافظة)
        </button>

        {/* Full Sync Backup v3 Export / Import */}
        <div className="pt-2 border-t border-white/[0.06] grid grid-cols-2 gap-2">
          <input
            ref={backupV3InputRef}
            type="file"
            accept=".json,application/json"
            onChange={handlePickBackupV3File}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleExportBackupV3}
            className="min-h-[44px] rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] font-medium text-[#E5B869] flex items-center justify-center gap-1.5 px-2"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>تصدير نسخة v3 (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => backupV3InputRef.current?.click()}
            className="min-h-[44px] rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 text-[11px] font-medium text-[#2DD4BF] flex items-center justify-center gap-1.5 px-2"
          >
            <FileJson className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>استيراد ودمج v3</span>
          </button>
        </div>

        {backupV3Notice && (
          <p className="text-xs text-[#2DD4BF] leading-relaxed tabular-nums">
            {backupV3Notice}
          </p>
        )}
      </section>

      {/* Merge Preview Modal for Full Sync v3 */}
      {pendingBackupV3 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="backup-v3-preview-title"
          className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-[400px] rounded-3xl border border-white/[0.14] bg-[#0B0F14] p-5 space-y-4 shadow-2xl">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-[#2DD4BF]">
                معاينة دمج النسخة الكاملة v3
              </p>
              <h2 id="backup-v3-preview-title" className="text-base font-bold text-[#F8FAFC]">
                دمج السجل الرياضي بأمان (دون تكرار)
              </h2>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#131A22] p-3.5 space-y-2 text-xs text-[#CBD5E1] tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">المصدر</span>
                <span className="font-semibold text-[#F8FAFC]">
                  {pendingBackupV3.preview.sourceApp === 'azm' ? 'عَزْم (AZM)' : 'مِيزَان (MIZAN)'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">الجلسات</span>
                <span className="font-semibold text-[#2DD4BF]">
                  {pendingBackupV3.preview.workoutCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">إجمالي المجموعات</span>
                <span className="font-semibold text-[#E5B869]">
                  {pendingBackupV3.preview.totalSetCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">تمارين مخصصة / تخفيف</span>
                <span>
                  {pendingBackupV3.preview.customExerciseCount} /{' '}
                  {pendingBackupV3.preview.deloadCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">تاريخ التصدير</span>
                <span>{formatIsoLatin(pendingBackupV3.preview.exportedAt)}</span>
              </div>
            </div>

            <p className="text-[11px] text-[#94A3B8] leading-relaxed">
              تُدمج السجلات حسب المعرّف دون تكرار أو حذف جلساتك الحالية، وتُعاد حسابات الاستشفاء محلياً.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingBackupV3(null)}
                className="min-h-[46px] rounded-2xl border border-white/[0.12] bg-white/[0.04] text-xs font-semibold text-[#CBD5E1]"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmBackupV3Merge}
                className="min-h-[46px] rounded-2xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-bold"
              >
                تأكيد الدمج
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
