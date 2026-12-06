import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  Activity,
  Award,
  BarChart3,
  Check,
  Copy,
  Download,
  Dumbbell,
  ExternalLink,
  Flame,
  History,
  Link2,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Share2,
  Sparkles,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { FilamentAnatomy3D } from './components/filament/FilamentAnatomy3D';
import { Exercise3DAnimation } from './components/Exercise3DAnimation';
import { WorkoutShareCard } from './components/WorkoutShareCard';
import {
  AZM_EXERCISE_LIBRARY,
  AZM_ROUTINE_TEMPLATES,
  MUSCLE_LABELS,
  buildAzmCsvExport,
  calculatePlatesPerSide,
  computeAzmAnalytics,
  estimateOneRepMax,
  getExerciseMotionType,
  getLastExerciseSnapshot,
  getSecondaryMuscles,
  parseAzmCsvImport,
  suggestProgressiveTarget,
  type AzmBodyMeasurement,
  type AzmExerciseDef,
  type AzmRoutineTemplate,
  type AzmWorkoutRecord,
  type MuscleGroupId,
} from './data/exercises';

type SetType = 'working' | 'warmup' | 'dropset' | 'failure';

interface ActiveSet {
  id: string;
  weightKg: number;
  reps: number;
  type: SetType;
  done: boolean;
}

interface ActiveExerciseBlock {
  exercise: AzmExerciseDef;
  note?: string;
  supersetWithNext?: boolean;
  sets: ActiveSet[];
}

const STORAGE_KEY = 'mizan:azm:v1:workouts';
const CUSTOM_EXERCISES_KEY = 'mizan:azm:v1:custom_exercises';
const MEASUREMENTS_KEY = 'mizan:azm:v1:measurements';
const UNIT_KEY = 'mizan:azm:v1:unit';

const SET_BADGE: Record<SetType, { short: string; label: string; color: string }> = {
  working: { short: '1', label: 'أساسي', color: 'text-[#F8FAFC] bg-white/[0.06]' },
  warmup: { short: 'W', label: 'تسخين', color: 'text-[#E5B869] bg-[#E5B869]/15' },
  dropset: { short: 'D', label: 'دروب', color: 'text-[#38BDF8] bg-[#38BDF8]/15' },
  failure: { short: 'F', label: 'فشل', color: 'text-[#F59E0B] bg-[#F59E0B]/15' },
};

function playRestCompleteChime() {
  try {
    navigator.vibrate?.([120, 60, 120]);
  } catch {
    // ignore
  }
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore
  }
}

function encodeMizanPayload(workout: AzmWorkoutRecord): string {
  const event = {
    id: `azm_${Date.now()}`,
    sourceApp: 'azm',
    domain: 'body',
    eventType: 'azm_workout_sync',
    title: `حصة عَزْم (${workout.exercises.length} تمارين)`,
    pointsDelta: 45,
    clarityDelta: 6,
    createdAt: workout.createdAt,
    workouts: [
      {
        id: workout.id,
        createdAt: workout.createdAt,
        split: 'custom',
        muscles: workout.muscles.length > 0 ? workout.muscles : ['chest'],
        rating: 'full',
        source: 'csv',
        exercises: workout.exercises,
        pointsAwarded: 45,
      },
    ],
  };

  const json = JSON.stringify(event);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const TAB_ORDER = ['log', 'library', 'analytics', 'tools'] as const;
type AzmTabId = (typeof TAB_ORDER)[number];

export default function App() {
  const [tab, setTabState] = useState<AzmTabId>('log');
  const [tabDirection, setTabDirection] = useState<1 | -1>(1);
  const setTab = (next: AzmTabId) => {
    setTabState((prev) => {
      if (prev !== next) {
        setTabDirection(TAB_ORDER.indexOf(next) >= TAB_ORDER.indexOf(prev) ? 1 : -1);
      }
      return next;
    });
  };

  // Lyfta-style Workout Session State (Idle Hub vs Active Workout)
  const [workoutActive, setWorkoutActive] = useState(false);
  const [activeRoutineId, setActiveRoutineId] = useState<string | null>(null);
  const [expandedExerciseId, setExpandedExerciseId] = useState<string | null>(null);
  const [active3DBlockId, setActive3DBlockId] = useState<string | null>(null);
  const [smartSaveOpen, setSmartSaveOpen] = useState(false);
  const [unit, setUnit] = useState<'kg' | 'lbs'>(() => {
    try {
      return window.localStorage.getItem(UNIT_KEY) === 'lbs' ? 'lbs' : 'kg';
    } catch {
      return 'kg';
    }
  });
  const [shareWorkout, setShareWorkout] = useState<AzmWorkoutRecord | null>(null);
  const [sessionSeconds, setSessionSeconds] = useState(0);

  const toggleUnit = () => {
    const next = unit === 'kg' ? 'lbs' : 'kg';
    setUnit(next);
    try {
      window.localStorage.setItem(UNIT_KEY, next);
    } catch {
      // ignore
    }
  };

  const displayWeight = (kg: number) =>
    unit === 'lbs' ? Math.round(kg * 2.20462) : Math.round(kg * 10) / 10;

  useEffect(() => {
    if (!workoutActive) {
      setSessionSeconds(0);
      return;
    }
    const t = setInterval(() => setSessionSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [workoutActive]);

  const [customExercises, setCustomExercises] = useState<AzmExerciseDef[]>(() => {
    try {
      const raw = window.localStorage.getItem(CUSTOM_EXERCISES_KEY);
      return raw ? (JSON.parse(raw) as AzmExerciseDef[]) : [];
    } catch {
      return [];
    }
  });

  const allExercises = useMemo(
    () => [...customExercises, ...AZM_EXERCISE_LIBRARY],
    [customExercises]
  );

  const [activeBlocks, setActiveBlocks] = useState<ActiveExerciseBlock[]>([]);

  const [history, setHistory] = useState<AzmWorkoutRecord[]>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as AzmWorkoutRecord[]) : [];
    } catch {
      return [];
    }
  });

  const [measurements, setMeasurements] = useState<AzmBodyMeasurement[]>(() => {
    try {
      const raw = window.localStorage.getItem(MEASUREMENTS_KEY);
      return raw ? (JSON.parse(raw) as AzmBodyMeasurement[]) : [];
    } catch {
      return [];
    }
  });

  const analytics = useMemo(() => computeAzmAnalytics(history), [history]);

  const strengthMasteryTier =
    analytics.totalWorkouts >= 25
      ? 'حديد'
      : analytics.totalWorkouts >= 10
        ? 'قوي'
        : analytics.totalWorkouts >= 3
          ? 'مثابر'
          : 'مبتدئ صلب';

  const sessionStats = useMemo(() => {
    let setsDone = 0;
    let totalSets = 0;
    let volumeKg = 0;
    for (const b of activeBlocks) {
      for (const s of b.sets) {
        totalSets += 1;
        if (s.done) {
          setsDone += 1;
          volumeKg += s.weightKg * s.reps;
        }
      }
    }
    return { setsDone, totalSets, volumeKg: Math.round(volumeKg) };
  }, [activeBlocks]);

  // Timestamp-based Rest Timer
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [restSecondsLeft, setRestSecondsLeft] = useState<number>(0);
  const restNotifiedRef = useRef(false);

  useEffect(() => {
    if (!restEndsAt) {
      setRestSecondsLeft(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1000));
      setRestSecondsLeft(diff);
      if (diff === 0 && !restNotifiedRef.current) {
        restNotifiedRef.current = true;
        playRestCompleteChime();
        setRestEndsAt(null);
      }
    };
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [restEndsAt]);

  const startRest = (seconds: number) => {
    restNotifiedRef.current = false;
    setRestEndsAt(Date.now() + seconds * 1000);
  };

  // Library Filter & Body Map
  const [bodyMapView, setBodyMapView] = useState<'front' | 'back'>('front');
  const [muscleFilter, setMuscleFilter] = useState<MuscleGroupId | 'all'>('all');
  const [search, setSearch] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customNameAr, setCustomNameAr] = useState('');
  const [customNameEn, setCustomNameEn] = useState('');
  const [customMuscle, setCustomMuscle] = useState<MuscleGroupId>('chest');

  // Body Measurements
  const [mWeight, setMWeight] = useState('');
  const [mWaist, setMWaist] = useState('');
  const [mArm, setMArm] = useState('');

  // Calculators
  const [targetBarWeight, setTargetBarWeight] = useState(80);
  const platesPerSide = useMemo(() => calculatePlatesPerSide(targetBarWeight), [targetBarWeight]);
  const [calcWeight, setCalcWeight] = useState(80);
  const [calcReps, setCalcReps] = useState(6);
  const calcOneRm = useMemo(() => estimateOneRepMax(calcWeight, calcReps), [calcWeight, calcReps]);

  const csvFileRef = useRef<HTMLInputElement | null>(null);
  const jsonFileRef = useRef<HTMLInputElement | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allExercises.filter((ex) => {
      if (muscleFilter !== 'all' && ex.muscle !== muscleFilter) return false;
      if (q && !ex.nameAr.includes(q) && !ex.nameEn.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allExercises, muscleFilter, search]);

  const startFreeWorkout = () => {
    try {
      navigator.vibrate?.(12);
    } catch {
      // ignore
    }
    setActiveRoutineId(null);
    if (activeBlocks.length === 0) {
      setActiveBlocks([
        {
          exercise: AZM_EXERCISE_LIBRARY[0],
          sets: [
            { id: `s_${Date.now()}_1`, weightKg: 60, reps: 10, type: 'working', done: false },
            { id: `s_${Date.now()}_2`, weightKg: 60, reps: 10, type: 'working', done: false },
          ],
        },
      ]);
    }
    setWorkoutActive(true);
    setTab('log');
  };

  const addExerciseToSession = (ex: AzmExerciseDef) => {
    const prev = getLastExerciseSnapshot(history, ex.nameEn);
    setActiveBlocks((blocks) => {
      if (blocks.some((b) => b.exercise.id === ex.id)) return blocks;
      return [
        ...blocks,
        {
          exercise: ex,
          sets: [
            {
              id: `s_${Date.now()}`,
              weightKg: prev?.weightKg ?? 40,
              reps: prev?.reps ?? 10,
              type: 'working',
              done: false,
            },
          ],
        },
      ];
    });
    setWorkoutActive(true);
    setTab('log');
  };

  const applyRoutineTemplate = (tpl: AzmRoutineTemplate) => {
    const nextBlocks: ActiveExerciseBlock[] = [];
    for (const id of tpl.exerciseIds) {
      const ex = allExercises.find((e) => e.id === id);
      if (!ex) continue;
      const prev = getLastExerciseSnapshot(history, ex.nameEn);
      nextBlocks.push({
        exercise: ex,
        sets: [
          {
            id: `s_${id}_1`,
            weightKg: prev?.weightKg ?? 40,
            reps: prev?.reps ?? 10,
            type: 'working',
            done: false,
          },
          {
            id: `s_${id}_2`,
            weightKg: prev?.weightKg ?? 40,
            reps: prev?.reps ?? 10,
            type: 'working',
            done: false,
          },
        ],
      });
    }
    if (nextBlocks.length > 0) {
      setActiveRoutineId(tpl.id);
      setActiveBlocks(nextBlocks);
      setWorkoutActive(true);
      setTab('log');
    }
  };

  const repeatLastWorkout = () => {
    const last = history[0];
    if (!last) return;
    const nextBlocks: ActiveExerciseBlock[] = last.exercises.map((savedEx, idx) => {
      const matched =
        allExercises.find((e) => e.nameEn.toLowerCase() === savedEx.name.toLowerCase()) ??
        ({
          id: `hist_${idx}`,
          nameAr: savedEx.name,
          nameEn: savedEx.name,
          muscle: last.muscles[0] ?? 'chest',
          equipment: 'بار',
        } as AzmExerciseDef);
      return {
        exercise: matched,
        sets: Array.from({ length: Math.max(1, savedEx.sets) }, (_, sIdx) => ({
          id: `rep_${idx}_${sIdx}_${Date.now()}`,
          weightKg: savedEx.weightKg,
          reps: savedEx.reps,
          type: 'working' as const,
          done: false,
        })),
      };
    });
    setActiveRoutineId(null);
    setActiveBlocks(nextBlocks);
    setWorkoutActive(true);
    setTab('log');
  };

  const handleAddCustomExercise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customNameAr.trim()) return;
    const newEx: AzmExerciseDef = {
      id: `custom_${Date.now()}`,
      nameAr: customNameAr.trim(),
      nameEn: customNameEn.trim() || customNameAr.trim(),
      muscle: customMuscle,
      equipment: 'بار',
      isCustom: true,
    };
    const next = [newEx, ...customExercises];
    setCustomExercises(next);
    try {
      window.localStorage.setItem(CUSTOM_EXERCISES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setCustomNameAr('');
    setCustomNameEn('');
    setShowCustomForm(false);
    addExerciseToSession(newEx);
  };

  const handleSaveMeasurement = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Number(mWeight);
    if (!w || w <= 0) return;
    const entry: AzmBodyMeasurement = {
      id: `m_${Date.now()}`,
      dateKey: new Date().toISOString().slice(0, 10),
      weightKg: w,
      waistCm: Number(mWaist) > 0 ? Number(mWaist) : undefined,
      armCm: Number(mArm) > 0 ? Number(mArm) : undefined,
    };
    const next = [entry, ...measurements].slice(0, 40);
    setMeasurements(next);
    try {
      window.localStorage.setItem(MEASUREMENTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setMWeight('');
    setMWaist('');
    setMArm('');
    setSyncNotice('تم حفظ قياسات الجسم.');
  };

  const updateSet = (exId: string, setId: string, patch: Partial<ActiveSet>) => {
    setActiveBlocks((prev) =>
      prev.map((block) =>
        block.exercise.id !== exId
          ? block
          : {
              ...block,
              sets: block.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
            }
      )
    );
  };

  const toggleSuperset = (exId: string) => {
    setActiveBlocks((prev) =>
      prev.map((b) =>
        b.exercise.id === exId ? { ...b, supersetWithNext: !b.supersetWithNext } : b
      )
    );
  };

  const updateNote = (exId: string, note: string) => {
    setActiveBlocks((prev) =>
      prev.map((b) => (b.exercise.id === exId ? { ...b, note } : b))
    );
  };

  const addSet = (exId: string) => {
    setActiveBlocks((prev) =>
      prev.map((block) => {
        if (block.exercise.id !== exId) return block;
        const last = block.sets[block.sets.length - 1];
        return {
          ...block,
          sets: [
            ...block.sets,
            {
              id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              weightKg: last?.weightKg ?? 40,
              reps: last?.reps ?? 10,
              type: 'working',
              done: false,
            },
          ],
        };
      })
    );
  };

  const removeBlock = (exId: string) => {
    setActiveBlocks((prev) => prev.filter((b) => b.exercise.id !== exId));
  };

  const finishAndSaveWorkout = (syncAction: 'deeplink' | 'copy' | 'local') => {
    const validExercises = activeBlocks
      .map((b) => {
        const doneSets = b.sets.filter((s) => s.done);
        const targetSets = doneSets.length > 0 ? doneSets : b.sets;
        const avgReps = Math.round(
          targetSets.reduce((sum, s) => sum + s.reps, 0) / Math.max(1, targetSets.length)
        );
        const maxWeight = Math.max(...targetSets.map((s) => s.weightKg), 0);
        return {
          muscle: b.exercise.muscle,
          name: b.exercise.nameEn,
          sets: targetSets.length,
          reps: avgReps,
          weightKg: maxWeight,
          volume: targetSets.reduce((sum, s) => sum + s.weightKg * s.reps, 0),
        };
      })
      .filter((e) => e.sets > 0);

    if (validExercises.length === 0) return;

    const workout: AzmWorkoutRecord = {
      id: `azm_wrk_${Date.now()}`,
      createdAt: new Date().toISOString(),
      muscles: Array.from(new Set(validExercises.map((e) => e.muscle))),
      exercises: validExercises.map(({ name, sets, reps, weightKg }) => ({
        name,
        sets,
        reps,
        weightKg,
      })),
      totalVolumeKg: Math.round(validExercises.reduce((sum, e) => sum + e.volume, 0)),
    };

    const nextHistory = [workout, ...history].slice(0, 120);
    setHistory(nextHistory);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextHistory));
    } catch {
      // ignore
    }

    setWorkoutActive(false);
    setActiveRoutineId(null);
    setActiveBlocks([]);
    setRestEndsAt(null);

    const encoded = encodeMizanPayload(workout);
    if (syncAction === 'deeplink') {
      window.location.href = `mizan://ingest?event=${encodeURIComponent(encoded)}`;
      setSyncNotice('تم حفظ التمرين وإرساله إلى مِيزَان.');
    } else if (syncAction === 'copy') {
      void navigator.clipboard?.writeText(encoded);
      setSyncNotice('تم حفظ التمرين ونسخ رمز المزامنة لمِيزَان.');
    } else {
      setSyncNotice('تم حفظ التمرين في سجل عَزْم.');
    }
    setShareWorkout(workout);
  };

  const handleDownloadCsv = () => {
    const csv = buildAzmCsvExport(history);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `azm-workouts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const imported = parseAzmCsvImport(text);
      if (imported.length === 0) {
        setSyncNotice('تعذر قراءة الملف — تأكد من صيغة Strong / Lyfta / GymMane CSV.');
      } else {
        const merged = [...imported, ...history].slice(0, 120);
        setHistory(merged);
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }
        setSyncNotice(`تم استيراد ${imported.length} جلسة تمرين.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportJsonBackup = () => {
    const backup = {
      app: 'mizan-azm',
      exportedAt: new Date().toISOString(),
      history,
      customExercises,
      measurements,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `azm-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJsonBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as {
          history?: AzmWorkoutRecord[];
          customExercises?: AzmExerciseDef[];
          measurements?: AzmBodyMeasurement[];
        };
        if (Array.isArray(parsed.history)) {
          setHistory(parsed.history);
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.history));
        }
        if (Array.isArray(parsed.customExercises)) {
          setCustomExercises(parsed.customExercises);
          window.localStorage.setItem(CUSTOM_EXERCISES_KEY, JSON.stringify(parsed.customExercises));
        }
        if (Array.isArray(parsed.measurements)) {
          setMeasurements(parsed.measurements);
          window.localStorage.setItem(MEASUREMENTS_KEY, JSON.stringify(parsed.measurements));
        }
        setSyncNotice('تم استرجاع النسخة الاحتياطية بنجاح.');
      } catch {
        setSyncNotice('ملف النسخة الاحتياطية غير صالح.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <LayoutGroup>
      <div className="relative min-h-[100dvh] bg-transparent flex flex-col">
        {/* Ambient Obsidian Orbs matching MIZAN */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 max-w-[430px] mx-auto overflow-hidden z-0"
        >
          <div className="liquid-orb absolute -top-20 -right-12 h-56 w-56 rounded-full bg-[#2DD4BF]/10 blur-[85px]" />
          <div className="liquid-orb absolute top-1/3 -left-16 h-52 w-52 rounded-full bg-[#E5B869]/10 blur-[85px]" />
        </div>

        <div className="relative z-10 w-full max-w-[430px] mx-auto px-5 pt-safe pb-28 space-y-5">
          {/* Calm 1-Row Header */}
          <header className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2.5">
              <span className="h-9 w-9 rounded-2xl bg-[#E5B869]/15 border border-[#E5B869]/30 flex items-center justify-center text-[#E5B869]">
                <Dumbbell className="h-4.5 w-4.5" />
              </span>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-[#F8FAFC] leading-none">
                  عَزْم
                </h1>
                <p className="text-[11px] text-[#94A3B8] mt-1">
                  {workoutActive ? 'جلسة تمرين نشطة' : 'رفيق القوة · منظومة مِيزَان'}
                </p>
              </div>
            </div>

            <a
              href="mizan://open"
              className="min-h-[38px] px-3.5 rounded-2xl liquid-glass-pill text-[11px] font-semibold text-[#2DD4BF] flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              <span>مِيزَان</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </header>

          {syncNotice && (
            <div className="rounded-2xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 px-4 py-2.5 text-xs text-[#2DD4BF] flex items-center justify-between gap-2">
              <span>{syncNotice}</span>
              <button
                type="button"
                onClick={() => setSyncNotice(null)}
                className="text-[11px] underline shrink-0"
              >
                إغلاق
              </button>
            </div>
          )}

          {/* Directional Tab Content */}
          <AnimatePresence mode="wait" custom={tabDirection}>
            <motion.div
              key={tab}
              custom={tabDirection}
              initial={{ opacity: 0, x: tabDirection * -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: tabDirection * 14 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* TAB 1: Lyfta-Inspired Mobile Workout Hub / Active Session */}
              {tab === 'log' && (
                <main className="space-y-5">
                  {!workoutActive ? (
                    <>
                      {/* Lyfta-Style Start Empty Workout Hero */}
                      <section className="mizan-card rounded-3xl p-5 space-y-4 border border-[#2DD4BF]/25">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] font-semibold text-[#2DD4BF]">
                              مرتبة القوة: {strengthMasteryTier}
                            </p>
                            <h2 className="text-lg font-bold text-[#F8FAFC] mt-0.5">
                              ابدأ تمرينك الآن
                            </h2>
                            <p className="text-xs text-[#94A3B8] mt-1">
                              تسجيل سريع بيد واحدة مع رسوم ثلاثية الأبعاد
                            </p>
                          </div>
                          <Exercise3DAnimation motionType="push_horizontal" size="sm" />
                        </div>

                        <button
                          type="button"
                          onClick={startFreeWorkout}
                          className="w-full min-h-[52px] rounded-2xl bg-[#2DD4BF] text-[#0B0F14] font-bold text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(45,212,191,0.22)] active:scale-[0.985] transition-all"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          <span>بدء تمرين حر</span>
                        </button>
                      </section>

                      {history.length === 0 && (
                        <div className="rounded-2xl bg-[#E5B869]/[0.07] border border-[#E5B869]/20 px-4 py-3">
                          <p className="text-xs font-semibold text-[#E5B869]">بداية متجددة بدون ضغط</p>
                          <p className="text-[11px] text-[#CBD5E1] mt-0.5">
                            اختر روتيناً جاهزاً بالأسفل أو ابدأ تمريناً حراً بخطوة واحدة.
                          </p>
                        </div>
                      )}

                      {history.length > 0 && (
                        <button
                          type="button"
                          onClick={repeatLastWorkout}
                          className="w-full mizan-card rounded-3xl p-4 flex items-center justify-between gap-3 active:scale-[0.985] transition-transform"
                        >
                          <div className="text-right">
                            <p className="text-xs font-semibold text-[#2DD4BF]">تكرار آخر جلسة</p>
                            <p className="text-[11px] text-[#94A3B8] mt-0.5">
                              {history[0].muscles.map((m) => MUSCLE_LABELS[m]).join(' · ')} ·{' '}
                              {history[0].exercises.length} تمارين
                            </p>
                          </div>
                          <RotateCcw className="h-4 w-4 text-[#2DD4BF]" />
                        </button>
                      )}

                      {/* Lyfta-Style Routines Grid */}
                      <section className="space-y-3">
                        <h3 className="text-xs font-semibold text-[#94A3B8] px-1">
                          برامج التمرين الجاهزة
                        </h3>
                        <div className="grid grid-cols-2 gap-3">
                          {AZM_ROUTINE_TEMPLATES.map((tpl) => (
                            <motion.button
                              layoutId={`routine-${tpl.id}`}
                              key={tpl.id}
                              type="button"
                              onClick={() => applyRoutineTemplate(tpl)}
                              className="mizan-card rounded-3xl p-4 text-right space-y-2.5 hover:border-[#E5B869]/35 active:scale-[0.98] transition-all"
                            >
                              <div className="flex items-center justify-between">
                                <span className="h-8 w-8 rounded-xl bg-[#E5B869]/15 text-[#E5B869] flex items-center justify-center">
                                  <Dumbbell className="h-4 w-4" />
                                </span>
                                <span className="text-[10px] text-[#94A3B8] tabular-nums">
                                  {tpl.exerciseIds.length} تمارين
                                </span>
                              </div>
                              <div>
                                <p className="text-sm font-bold text-[#F8FAFC]">{tpl.title}</p>
                                <p className="text-[11px] text-[#94A3B8] mt-0.5 truncate">
                                  {tpl.subtitle}
                                </p>
                              </div>
                            </motion.button>
                          ))}
                        </div>
                      </section>
                    </>
                  ) : (
                    <>
                      {/* Active Workout Sticky Mobile Bar */}
                      <div className="liquid-glass-pill rounded-2xl grid grid-cols-3 divide-x divide-x-reverse divide-white/[0.06] p-1.5">
                        <div className="min-h-[44px] flex flex-col items-center justify-center">
                          <span className="text-[10px] text-[#94A3B8]">الوقت</span>
                          <span dir="ltr" className="text-xs font-semibold text-[#F8FAFC] tabular-nums">
                            {formatElapsed(sessionSeconds)}
                          </span>
                        </div>
                        <div className="min-h-[44px] flex flex-col items-center justify-center">
                          <span className="text-[10px] text-[#94A3B8]">الحجم</span>
                          <span className="text-xs font-semibold text-[#E5B869] tabular-nums">
                            {sessionStats.volumeKg} كغ
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            restSecondsLeft > 0 ? setRestEndsAt(null) : startRest(90)
                          }
                          className="min-h-[44px] flex flex-col items-center justify-center"
                        >
                          <span className="text-[10px] text-[#94A3B8]">
                            {restSecondsLeft > 0 ? 'راحة نشطة' : 'الجولات'}
                          </span>
                          <span className="text-xs font-semibold text-[#2DD4BF] tabular-nums">
                            {restSecondsLeft > 0
                              ? `${restSecondsLeft}ث`
                              : `${sessionStats.setsDone}/${sessionStats.totalSets}`}
                          </span>
                        </button>
                      </div>

                      {/* Goal Proximity Bar */}
                      {sessionStats.totalSets > 0 && (
                        <div className="space-y-1 px-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[#94A3B8]">
                              {sessionStats.setsDone / sessionStats.totalSets >= 0.75
                                ? 'اقتربت من إنهاء حصتك!'
                                : 'تقدّم الحصة'}
                            </span>
                            <span className="text-[#2DD4BF] font-semibold tabular-nums">
                              {Math.round((sessionStats.setsDone / sessionStats.totalSets) * 100)}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              style={{
                                width: `${Math.round((sessionStats.setsDone / sessionStats.totalSets) * 100)}%`,
                              }}
                              className="h-full rounded-full bg-gradient-to-l from-[#E5B869] to-[#2DD4BF] transition-all duration-300"
                            />
                          </div>
                        </div>
                      )}

                      {/* Floating Rest Countdown Pill */}
                      <AnimatePresence>
                        {restSecondsLeft > 0 && (
                          <motion.div
                            layoutId="azm-rest-controls"
                            initial={{ opacity: 0, y: -8, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -8, scale: 0.96 }}
                            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                            className="liquid-glass rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2 border-[#2DD4BF]/35"
                          >
                            <div className="flex items-center gap-2">
                              <Timer className="h-4 w-4 text-[#2DD4BF] animate-pulse" />
                              <span className="text-xs text-[#F8FAFC] font-medium">
                                استراحة:{' '}
                                <strong dir="ltr" className="text-[#2DD4BF] tabular-nums">
                                  {restSecondsLeft}s
                                </strong>
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setRestEndsAt((prev) => (prev ?? Date.now()) + 15_000)
                                }
                                className="px-2.5 py-1 rounded-xl bg-white/[0.06] text-[11px] font-medium text-[#2DD4BF] tabular-nums"
                              >
                                +15ث
                              </button>
                              <button
                                type="button"
                                onClick={() => setRestEndsAt(null)}
                                className="px-2.5 py-1 rounded-xl bg-white/[0.06] text-[11px] text-[#94A3B8]"
                              >
                                تخطي
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Smart Save Offer */}
                      <AnimatePresence>
                        {smartSaveOpen && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: -6 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: -6 }}
                            className="liquid-glass-elevated rounded-3xl p-4 space-y-2.5 border border-[#E5B869]/35"
                          >
                            <p className="text-xs font-semibold text-[#E5B869]">
                              أنجزت {sessionStats.setsDone} جولات ({sessionStats.volumeKg} كغ) — لا تُضيّع مجهودك!
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSmartSaveOpen(false);
                                  finishAndSaveWorkout('deeplink');
                                }}
                                className="flex-1 min-h-[40px] rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-bold"
                              >
                                حفظ وإرسال لمِيزَان
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSmartSaveOpen(false);
                                  setWorkoutActive(false);
                                  setActiveRoutineId(null);
                                  setActiveBlocks([]);
                                }}
                                className="min-h-[40px] px-3 rounded-xl bg-white/[0.05] text-xs text-[#94A3B8]"
                              >
                                إلغاء الجلسة
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Mobile-Native Exercise Cards with Live 3D Animation & Touch Steppers */}
                      {activeBlocks.map((block) => {
                        const best1RM = Math.max(
                          ...block.sets.map((s) => estimateOneRepMax(s.weightKg, s.reps)),
                          0
                        );
                        const prevPr = analytics.personalRecords.find(
                          (pr) =>
                            pr.exerciseName.toLowerCase() === block.exercise.nameEn.toLowerCase()
                        );
                        const isNewPR = prevPr
                          ? best1RM > prevPr.best1RM
                          : best1RM > 0 && history.length > 0;
                        const prevSnapshot = getLastExerciseSnapshot(
                          history,
                          block.exercise.nameEn
                        );
                        const progression = prevSnapshot
                          ? suggestProgressiveTarget(prevSnapshot.weightKg, prevSnapshot.reps)
                          : null;

                        return (
                          <section
                            key={block.exercise.id}
                            className={`mizan-card rounded-3xl p-4 space-y-3.5 ${
                              block.supersetWithNext ? 'border-s-2 border-s-[#E5B869]' : ''
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <Exercise3DAnimation
                                motionType={getExerciseMotionType(block.exercise)}
                                size="sm"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <h2 className="text-sm font-bold text-[#F8FAFC] truncate">
                                    {block.exercise.nameAr}
                                  </h2>
                                  {isNewPR && (
                                    <span className="rounded-md bg-[#E5B869]/20 border border-[#E5B869]/45 px-1.5 py-0.5 text-[10px] font-bold text-[#E5B869] shrink-0">
                                      PR!
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#94A3B8] mt-0.5">
                                  {MUSCLE_LABELS[block.exercise.muscle]} · 1RM ≈{' '}
                                  <span className="text-[#2DD4BF] tabular-nums">{best1RM} كغ</span>
                                </p>
                                {prevSnapshot && progression && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const firstUndone =
                                        block.sets.find((s) => !s.done) ?? block.sets[0];
                                      if (firstUndone) {
                                        updateSet(block.exercise.id, firstUndone.id, {
                                          weightKg: progression.weightKg,
                                          reps: progression.reps,
                                        });
                                      }
                                    }}
                                    className="mt-1 rounded-lg bg-[#E5B869]/12 border border-[#E5B869]/30 px-2 py-0.5 text-[10px] text-[#E5B869] inline-flex items-center gap-1"
                                  >
                                    <Sparkles className="h-2.5 w-2.5" />
                                    <span>المقترح: {progression.label}</span>
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActive3DBlockId((cur) =>
                                      cur === block.exercise.id ? null : block.exercise.id
                                    )
                                  }
                                  className={`px-2 py-1 rounded-xl text-[10px] font-bold ${
                                    active3DBlockId === block.exercise.id
                                      ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]'
                                      : 'bg-white/[0.05] text-[#94A3B8]'
                                  }`}
                                >
                                  3D
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleSuperset(block.exercise.id)}
                                  className={`p-2 rounded-xl ${
                                    block.supersetWithNext
                                      ? 'text-[#E5B869] bg-[#E5B869]/15'
                                      : 'text-[#64748B]'
                                  }`}
                                >
                                  <Link2 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeBlock(block.exercise.id)}
                                  aria-label="حذف التمرين"
                                  className="p-2 text-[#64748B]"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </div>

                            {active3DBlockId === block.exercise.id && (
                              <FilamentAnatomy3D
                                mode="exercise"
                                motionType={getExerciseMotionType(block.exercise)}
                                primaryMuscles={[block.exercise.muscle]}
                                secondaryMuscles={getSecondaryMuscles(block.exercise)}
                                showBarbell={block.exercise.equipment === 'بار'}
                                heightClass="h-52"
                              />
                            )}

                            {/* Native Mobile Stepper Set Rows (1-handed friendly) */}
                            <div className="space-y-2">
                              {block.sets.map((s, idx) => {
                                const badge = SET_BADGE[s.type];
                                return (
                                  <div
                                    key={s.id}
                                    className={`rounded-2xl p-2.5 border flex items-center justify-between gap-2 transition-colors ${
                                      s.done
                                        ? 'bg-[#2DD4BF]/10 border-[#2DD4BF]/35'
                                        : 'bg-[#080C11]/80 border-white/[0.06]'
                                    }`}
                                  >
                                    {/* Tap Set Badge to cycle Working/Warmup/Drop/Failure */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const order: SetType[] = [
                                          'working',
                                          'warmup',
                                          'dropset',
                                          'failure',
                                        ];
                                        const next = order[(order.indexOf(s.type) + 1) % order.length];
                                        updateSet(block.exercise.id, s.id, { type: next });
                                      }}
                                      className={`h-10 w-8 rounded-xl text-xs font-bold flex items-center justify-center shrink-0 ${badge.color}`}
                                    >
                                      {s.type === 'working' ? idx + 1 : badge.short}
                                    </button>

                                    {/* Weight Stepper */}
                                    <div className="flex items-center bg-[#131A22] border border-white/[0.08] rounded-xl h-10 px-1 gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateSet(block.exercise.id, s.id, {
                                            weightKg: Math.max(0, s.weightKg - 2.5),
                                          })
                                        }
                                        className="h-8 w-7 flex items-center justify-center text-[#94A3B8] active:text-[#F8FAFC]"
                                      >
                                        <Minus className="h-3.5 w-3.5" />
                                      </button>
                                      <input
                                        type="number"
                                        value={s.weightKg}
                                        onChange={(e) =>
                                          updateSet(block.exercise.id, s.id, {
                                            weightKg: Math.max(0, Number(e.target.value) || 0),
                                          })
                                        }
                                        className="w-11 bg-transparent text-xs font-bold text-center text-[#F8FAFC] tabular-nums outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateSet(block.exercise.id, s.id, {
                                            weightKg: s.weightKg + 2.5,
                                          })
                                        }
                                        className="h-8 w-7 flex items-center justify-center text-[#2DD4BF]"
                                      >
                                        <Plus className="h-3.5 w-3.5" />
                                      </button>
                                    </div>

                                    {/* Reps Stepper */}
                                    <div className="flex items-center bg-[#131A22] border border-white/[0.08] rounded-xl h-10 px-1 gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateSet(block.exercise.id, s.id, {
                                            reps: Math.max(1, s.reps - 1),
                                          })
                                        }
                                        className="h-8 w-6 flex items-center justify-center text-[#94A3B8]"
                                      >
                                        <Minus className="h-3.5 w-3.5" />
                                      </button>
                                      <input
                                        type="number"
                                        value={s.reps}
                                        onChange={(e) =>
                                          updateSet(block.exercise.id, s.id, {
                                            reps: Math.max(1, Number(e.target.value) || 1),
                                          })
                                        }
                                        className="w-8 bg-transparent text-xs font-bold text-center text-[#F8FAFC] tabular-nums outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateSet(block.exercise.id, s.id, { reps: s.reps + 1 })
                                        }
                                        className="h-8 w-6 flex items-center justify-center text-[#E5B869]"
                                      >
                                        <Plus className="h-3.5 w-3.5" />
                                      </button>
                                    </div>

                                    {/* Checkmark */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        updateSet(block.exercise.id, s.id, { done: !s.done });
                                        if (!s.done) startRest(90);
                                      }}
                                      aria-label="إتمام الجولة"
                                      className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-all active:scale-95 ${
                                        s.done
                                          ? 'bg-[#2DD4BF] text-[#0B0F14] shadow-[0_4px_16px_rgba(45,212,191,0.3)]'
                                          : 'bg-white/[0.06] text-[#94A3B8]'
                                      }`}
                                    >
                                      <Check className="h-4.5 w-4.5" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="flex items-center gap-2 pt-0.5">
                              <input
                                type="text"
                                value={block.note ?? ''}
                                onChange={(e) => updateNote(block.exercise.id, e.target.value)}
                                placeholder="ملاحظة (اختياري)..."
                                className="flex-1 h-10 rounded-xl bg-[#080C11]/70 border border-white/[0.06] px-3 text-xs text-[#CBD5E1] placeholder:text-[#64748B] outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => addSet(block.exercise.id)}
                                className="h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-xs font-medium text-[#CBD5E1] flex items-center gap-1 shrink-0"
                              >
                                <Plus className="h-3.5 w-3.5 text-[#2DD4BF]" />
                                <span>جولة</span>
                              </button>
                            </div>
                          </section>
                        );
                      })}

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setTab('library')}
                          className="min-h-[48px] rounded-2xl bg-white/[0.05] border border-white/[0.1] text-xs font-semibold text-[#F8FAFC] flex items-center justify-center gap-1.5"
                        >
                          <Plus className="h-4 w-4 text-[#2DD4BF]" />
                          <span>إضافة تمرين</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (sessionStats.setsDone > 0) {
                              setSmartSaveOpen(true);
                            } else {
                              setWorkoutActive(false);
                              setActiveBlocks([]);
                            }
                          }}
                          className="min-h-[48px] rounded-2xl bg-white/[0.03] border border-white/[0.07] text-xs font-medium text-[#94A3B8]"
                        >
                          إلغاء الحصة
                        </button>
                      </div>

                      {activeBlocks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => finishAndSaveWorkout('deeplink')}
                          className="w-full min-h-[52px] rounded-2xl bg-[#2DD4BF] text-[#0B0F14] text-sm font-bold flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(45,212,191,0.25)] active:scale-[0.985] transition-all"
                        >
                          <Flame className="h-4.5 w-4.5" />
                          <span>إنهاء وإرسال إلى مِيزَان</span>
                        </button>
                      )}
                    </>
                  )}
                </main>
              )}

              {/* TAB 2: Exercises Library with 3D Animations & Body Map */}
              {tab === 'library' && (
                <main className="space-y-4">
                  <section className="mizan-card rounded-3xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-xs font-semibold text-[#F8FAFC]">
                          خريطة العضلات ثلاثية الأبعاد (Google Filament)
                        </h2>
                        <p className="text-[10px] text-[#94A3B8] mt-0.5">
                          اسحب للتدوير 360° أو اختر عضلة بالأسفل
                        </p>
                      </div>
                    </div>
                    <FilamentAnatomy3D
                      mode="recovery"
                      recoveryPercents={{
                        chest: analytics.muscleSessionCounts.chest > 0 ? 65 : 100,
                        back: analytics.muscleSessionCounts.back > 0 ? 65 : 100,
                        shoulders: analytics.muscleSessionCounts.shoulders > 0 ? 65 : 100,
                        arms: analytics.muscleSessionCounts.arms > 0 ? 65 : 100,
                        legs: analytics.muscleSessionCounts.legs > 0 ? 65 : 100,
                        core: analytics.muscleSessionCounts.core > 0 ? 65 : 100,
                      }}
                      selectedMuscle={muscleFilter === 'all' ? null : muscleFilter}
                      heightClass="h-56"
                    />
                  </section>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="h-4 w-4 text-[#64748B] absolute start-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={`ابحث في ${allExercises.length} تمرين...`}
                        className="w-full h-11 rounded-2xl bg-[#0F161F] border border-white/[0.08] ps-10 pe-3 text-xs text-[#F8FAFC] outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCustomForm((v) => !v)}
                      className="h-11 px-3.5 rounded-2xl bg-[#E5B869]/15 border border-[#E5B869]/35 text-[#E5B869] text-xs font-semibold shrink-0"
                    >
                      + مخصص
                    </button>
                  </div>

                  <AnimatePresence>
                    {showCustomForm && (
                      <motion.form
                        initial={{ opacity: 0, height: 0, scale: 0.94 }}
                        animate={{ opacity: 1, height: 'auto', scale: 1 }}
                        exit={{ opacity: 0, height: 0, scale: 0.94 }}
                        transition={{ duration: 0.21, ease: [0.2, 0.8, 0.2, 1] }}
                        style={{ transformOrigin: 'top left' }}
                        onSubmit={handleAddCustomExercise}
                        className="mizan-card rounded-3xl p-4 space-y-2.5 overflow-hidden"
                      >
                        <p className="text-xs font-semibold text-[#F8FAFC]">إضافة تمرين جديد</p>
                        <input
                          type="text"
                          required
                          value={customNameAr}
                          onChange={(e) => setCustomNameAr(e.target.value)}
                          placeholder="اسم التمرين بالعربية"
                          className="w-full h-10 rounded-xl bg-[#080C11] border border-white/[0.08] px-3 text-xs text-[#F8FAFC]"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={customNameEn}
                            onChange={(e) => setCustomNameEn(e.target.value)}
                            placeholder="English name (optional)"
                            className="flex-1 h-10 rounded-xl bg-[#080C11] border border-white/[0.08] px-3 text-xs text-[#F8FAFC]"
                          />
                          <select
                            value={customMuscle}
                            onChange={(e) => setCustomMuscle(e.target.value as MuscleGroupId)}
                            className="h-10 rounded-xl bg-[#080C11] border border-white/[0.08] px-2 text-xs text-[#E5B869]"
                          >
                            {(Object.keys(MUSCLE_LABELS) as MuscleGroupId[]).map((m) => (
                              <option key={m} value={m}>
                                {MUSCLE_LABELS[m]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="submit"
                          className="w-full h-10 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-bold"
                        >
                          حفظ وإضافة للجلسة
                        </button>
                      </motion.form>
                    )}
                  </AnimatePresence>

                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {(['all', 'chest', 'back', 'shoulders', 'arms', 'legs', 'core'] as const).map(
                      (m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMuscleFilter(m)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] whitespace-nowrap border ${
                            muscleFilter === m
                              ? 'bg-[#E5B869]/15 border-[#E5B869]/45 text-[#E5B869]'
                              : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                          }`}
                        >
                          {m === 'all' ? 'الكل' : MUSCLE_LABELS[m]}
                        </button>
                      )
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {filteredExercises.map((ex) => {
                      const isExpanded = expandedExerciseId === ex.id;
                      const bestPr = analytics.personalRecords.find(
                        (p) => p.exerciseName.toLowerCase() === ex.nameEn.toLowerCase()
                      );
                      const motionType = getExerciseMotionType(ex);
                      return (
                        <motion.div
                          layoutId={`azm-ex-${ex.id}`}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                          key={ex.id}
                          onClick={() => setExpandedExerciseId(isExpanded ? null : ex.id)}
                          className={`mizan-card rounded-2xl p-3.5 cursor-pointer space-y-3 ${
                            isExpanded ? 'border-[#2DD4BF]/45' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <Exercise3DAnimation motionType={motionType} size="sm" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                                  {ex.nameAr}
                                </p>
                                <p className="text-[11px] text-[#94A3B8] truncate mt-0.5">
                                  {MUSCLE_LABELS[ex.muscle]} · {ex.equipment}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addExerciseToSession(ex);
                              }}
                              className="min-h-[36px] px-3.5 rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-[#2DD4BF] text-[11px] font-semibold shrink-0"
                            >
                              + أضف
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="pt-3 border-t border-white/[0.06] space-y-3">
                              <FilamentAnatomy3D
                                mode="exercise"
                                motionType={motionType}
                                primaryMuscles={[ex.muscle]}
                                secondaryMuscles={getSecondaryMuscles(ex)}
                                showBarbell={ex.equipment === 'بار'}
                                heightClass="h-56"
                              />
                              <div className="w-full space-y-1.5 text-[11px]">
                                {ex.tip && (
                                  <p className="text-[#2DD4BF] leading-relaxed">{ex.tip}</p>
                                )}
                                <div className="flex items-center justify-between text-[#94A3B8] pt-1">
                                  <span>
                                    {bestPr
                                      ? `أفضل رقم: ${bestPr.bestWeightKg} كغ (1RM ${bestPr.best1RM})`
                                      : 'لا توجد أرقام مسجلة بعد'}
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-[#CBD5E1]">
                                    <X className="h-3 w-3" /> إغلاق
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}
                        </motion.div>
                      );
                    })}
                  </div>
                </main>
              )}

              {/* TAB 3: Analytics, PRs & Body Measurements */}
              {tab === 'analytics' && (
                <main className="space-y-4">
                  <div className="mizan-card rounded-3xl p-4 flex items-center justify-between gap-3 border border-[#2DD4BF]/25">
                    <div>
                      <p className="text-[11px] text-[#94A3B8]">مرتبة القوة الشخصية</p>
                      <p className="text-base font-bold text-[#2DD4BF] mt-0.5">
                        {strengthMasteryTier}
                      </p>
                    </div>
                    <div className="text-left text-[11px] text-[#CBD5E1] tabular-nums">
                      <p>رصيدك: {analytics.totalWorkouts} جلسات</p>
                      <p className="text-[#E5B869]">{analytics.totalVolumeKg} كغ إجمالي</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="mizan-card rounded-3xl p-4 text-center">
                      <p className="text-[11px] text-[#94A3B8]">إجمالي الجلسات</p>
                      <p className="text-2xl font-bold text-[#2DD4BF] mt-1 tabular-nums">
                        {analytics.totalWorkouts}
                      </p>
                    </div>
                    <div className="mizan-card rounded-3xl p-4 text-center">
                      <p className="text-[11px] text-[#94A3B8]">الحجم الكلي</p>
                      <p className="text-2xl font-bold text-[#E5B869] mt-1 tabular-nums">
                        {displayWeight(analytics.totalVolumeKg)}{' '}
                        <span className="text-xs">{unit}</span>
                      </p>
                    </div>
                  </div>

                  <section className="mizan-card rounded-3xl p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-[#E5B869]" />
                      <h2 className="text-sm font-semibold text-[#F8FAFC]">
                        الأرقام القياسية (PRs & 1RM)
                      </h2>
                    </div>
                    {analytics.personalRecords.length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        أكمل جلستك الأولى لحساب أرقامك القياسية.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {analytics.personalRecords.map((pr) => (
                          <div
                            key={pr.exerciseName}
                            className="rounded-2xl bg-[#080C11]/75 border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between text-xs"
                          >
                            <span className="text-[#F8FAFC] truncate">{pr.exerciseName}</span>
                            <span className="text-[#2DD4BF] font-semibold tabular-nums shrink-0">
                              {pr.bestWeightKg} كغ · 1RM {pr.best1RM}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="mizan-card rounded-3xl p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Scale className="h-4 w-4 text-[#2DD4BF]" />
                      <h2 className="text-sm font-semibold text-[#F8FAFC]">قياسات الجسم</h2>
                    </div>
                    <form onSubmit={handleSaveMeasurement} className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        step="0.1"
                        required
                        value={mWeight}
                        onChange={(e) => setMWeight(e.target.value)}
                        placeholder="الوزن kg"
                        className="h-10 rounded-xl bg-[#080C11] border border-white/[0.08] px-2 text-xs text-center text-[#F8FAFC]"
                      />
                      <input
                        type="number"
                        step="0.5"
                        value={mWaist}
                        onChange={(e) => setMWaist(e.target.value)}
                        placeholder="الخصر cm"
                        className="h-10 rounded-xl bg-[#080C11] border border-white/[0.08] px-2 text-xs text-center text-[#F8FAFC]"
                      />
                      <input
                        type="number"
                        step="0.5"
                        value={mArm}
                        onChange={(e) => setMArm(e.target.value)}
                        placeholder="الذراع cm"
                        className="h-10 rounded-xl bg-[#080C11] border border-white/[0.08] px-2 text-xs text-center text-[#F8FAFC]"
                      />
                      <button
                        type="submit"
                        className="col-span-3 h-10 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-bold"
                      >
                        حفظ القياس اليومي
                      </button>
                    </form>
                    {measurements.slice(0, 4).map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between text-xs text-[#CBD5E1] pt-2 border-t border-white/[0.05]"
                      >
                        <span className="text-[#94A3B8]">{m.dateKey}</span>
                        <span className="tabular-nums">
                          {m.weightKg} كغ {m.waistCm ? `· خصر ${m.waistCm}سم` : ''}{' '}
                          {m.armCm ? `· ذراع ${m.armCm}سم` : ''}
                        </span>
                      </div>
                    ))}
                  </section>
                </main>
              )}

              {/* TAB 4: Calculators, History & Data Portability */}
              {tab === 'tools' && (
                <main className="space-y-4">
                  <section className="mizan-card rounded-3xl p-5 space-y-3">
                    <h2 className="text-sm font-semibold text-[#F8FAFC]">
                      حاسبة أقراص البار (20 كغ)
                    </h2>
                    <div className="flex items-center gap-3">
                      <input
                        type="number"
                        value={targetBarWeight}
                        onChange={(e) =>
                          setTargetBarWeight(Math.max(20, Number(e.target.value) || 20))
                        }
                        className="w-24 h-11 rounded-xl bg-[#080C11] border border-white/[0.08] px-3 text-sm font-bold text-center text-[#E5B869] tabular-nums"
                      />
                      <span className="text-xs text-[#94A3B8]">
                        لكل جهة:{' '}
                        <strong className="text-[#2DD4BF] tabular-nums">
                          {platesPerSide.length > 0
                            ? platesPerSide.map((p) => `${p}kg`).join(' + ')
                            : 'البار فارغ'}
                        </strong>
                      </span>
                    </div>
                  </section>

                  <section className="mizan-card rounded-3xl p-5 space-y-3">
                    <h2 className="text-sm font-semibold text-[#F8FAFC]">
                      حاسبة 1RM ومناطق الشدة
                    </h2>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        value={calcWeight}
                        onChange={(e) => setCalcWeight(Math.max(1, Number(e.target.value) || 1))}
                        aria-label="الوزن"
                        className="h-10 rounded-xl bg-[#080C11] border border-white/[0.08] px-3 text-xs text-center text-[#F8FAFC] tabular-nums"
                      />
                      <input
                        type="number"
                        value={calcReps}
                        onChange={(e) => setCalcReps(Math.max(1, Number(e.target.value) || 1))}
                        aria-label="التكرارات"
                        className="h-10 rounded-xl bg-[#080C11] border border-white/[0.08] px-3 text-xs text-center text-[#F8FAFC] tabular-nums"
                      />
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-center text-[11px] tabular-nums">
                      {[100, 85, 75, 65].map((pct) => (
                        <div
                          key={pct}
                          className="rounded-xl bg-[#080C11]/75 border border-white/[0.06] py-2"
                        >
                          <p className="text-[#94A3B8]">{pct}%</p>
                          <p className="font-bold text-[#2DD4BF]">
                            {Math.round((calcOneRm * pct) / 100)}kg
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="mizan-card rounded-3xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <History className="h-4 w-4 text-[#2DD4BF]" />
                        <h2 className="text-sm font-semibold text-[#F8FAFC]">
                          ملكية البيانات (OpenLyfta Style)
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={toggleUnit}
                        className="px-3 py-1 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs font-bold text-[#E5B869] uppercase"
                      >
                        {unit}
                      </button>
                    </div>

                    <input
                      ref={csvFileRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleCsvImport}
                      className="hidden"
                    />
                    <input
                      ref={jsonFileRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleImportJsonBackup}
                      className="hidden"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => csvFileRef.current?.click()}
                        className="min-h-[40px] rounded-xl bg-white/[0.05] border border-white/[0.08] text-[11px] text-[#CBD5E1] flex items-center justify-center gap-1.5"
                      >
                        <Upload className="h-3.5 w-3.5 text-[#2DD4BF]" />
                        <span>استيراد CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadCsv}
                        className="min-h-[40px] rounded-xl bg-white/[0.05] border border-white/[0.08] text-[11px] text-[#E5B869] flex items-center justify-center gap-1.5"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>تصدير CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportJsonBackup}
                        className="min-h-[40px] rounded-xl bg-white/[0.05] border border-white/[0.08] text-[11px] text-[#CBD5E1] flex items-center justify-center gap-1.5"
                      >
                        <Download className="h-3.5 w-3.5 text-[#2DD4BF]" />
                        <span>نسخة JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => jsonFileRef.current?.click()}
                        className="min-h-[40px] rounded-xl bg-white/[0.05] border border-white/[0.08] text-[11px] text-[#CBD5E1] flex items-center justify-center gap-1.5"
                      >
                        <Upload className="h-3.5 w-3.5 text-[#E5B869]" />
                        <span>استرجاع JSON</span>
                      </button>
                    </div>

                    {history.slice(0, 6).map((w) => (
                      <div
                        key={w.id}
                        className="rounded-2xl bg-[#080C11]/75 border border-white/[0.06] p-3 flex items-center justify-between text-xs gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F8FAFC] truncate">
                            {w.muscles.map((m) => MUSCLE_LABELS[m]).join(' · ')}
                          </p>
                          <p className="text-[11px] text-[#94A3B8] tabular-nums">
                            {w.exercises.length} تمارين · حجم {displayWeight(w.totalVolumeKg)} {unit}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShareWorkout(w)}
                          className="min-h-[34px] px-2.5 rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-[#2DD4BF] text-[11px] font-semibold flex items-center gap-1 shrink-0"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          <span>بطاقة</span>
                        </button>
                      </div>
                    ))}
                  </section>
                </main>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Floating Liquid Glass Dock Bottom Nav */}
        {shareWorkout && (
          <WorkoutShareCard
            workout={shareWorkout}
            unit={unit}
            onClose={() => setShareWorkout(null)}
          />
        )}

        <nav className="fixed bottom-3 inset-x-4 max-w-[400px] mx-auto liquid-glass-dock rounded-3xl px-2.5 py-2 grid grid-cols-4 gap-1 z-40">
          {(
            [
              { id: 'log', label: 'التمرين', icon: Dumbbell },
              { id: 'library', label: 'التمارين', icon: Search },
              { id: 'analytics', label: 'التقدم', icon: BarChart3 },
              { id: 'tools', label: 'الأدوات', icon: History },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative min-h-[44px] rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? 'text-[#2DD4BF]' : 'text-[#94A3B8]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="azm-nav-pill"
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute inset-0 rounded-2xl liquid-glass-active"
                  />
                )}
                <Icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </LayoutGroup>
  );
}
