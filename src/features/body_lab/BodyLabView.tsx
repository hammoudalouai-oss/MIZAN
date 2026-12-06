import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Award,
  Check,
  Droplets,
  Dumbbell,
  Footprints,
  KeyRound,
  Loader2,
  Moon,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  MIZAN_ECOSYSTEM_APPS,
} from '../../ecosystem/mizanBridge';
import {
  LYFTA_MCP_URL,
  loadLyftaToken,
  runLyftaMcp,
  saveLyftaToken,
  type LyftaMcpMode,
  type LyftaMcpResponse,
} from '../../services/lyftaMcpService';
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
import { FilamentAnatomy3D } from '../../components/filament/FilamentAnatomy3D';
import { MuscleRecoverySvg } from './MuscleRecoverySvg';

interface BodyLabViewProps {
  body: BodyState;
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

function formatRelativeDate(iso: string | null): string {
  if (!iso) return 'لم تُمرّن بعد';
  const hrs = Math.round((Date.now() - new Date(iso).getTime()) / 3600_000);
  if (hrs < 1) return 'منذ أقل من ساعة';
  if (hrs < 24) return `منذ ${hrs} ساعة`;
  const days = Math.floor(hrs / 24);
  return `منذ ${days} يوم`;
}

export const BodyLabView: React.FC<BodyLabViewProps> = ({
  body,
  onLogWorkout,
  onImportWorkouts,
  onRequestHandoffToken,
  onLogSleepHours,
  onToggleHydration,
}) => {
  const [svgView, setSvgView] = useState<'front' | 'back'>('front');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroupId>('chest');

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

  const recoveryMap = calculateMuscleRecovery(
    body.workouts,
    body.sleepLogs,
    body.hydrationLogs
  );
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

  const buildRecoverySummary = () => {
    const ready = ALL_MUSCLES.filter((m) => recoveryMap[m].recoveryPercent >= 75).map(
      (m) => `${MUSCLE_LABELS[m]} (${recoveryMap[m].recoveryPercent}%)`
    );
    const fatigued = ALL_MUSCLES.filter((m) => recoveryMap[m].recoveryPercent < 75).map(
      (m) => `${MUSCLE_LABELS[m]} (${recoveryMap[m].recoveryPercent}%)`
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
              <p className="text-xs leading-relaxed text-[#CBD5E1] mt-0.5">
                التزامك الرياضي ({realSessionCount} جلسة) فتح لك أدوات المستوى 2 في قائمة الأمنيات تلقائياً.
              </p>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Daily Recovery Modifiers: Sleep Hours & Hydration/Protein Toggle */}
      <section className="mizan-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-[#CBD5E1]">
            <Moon className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
            <span>ساعات النوم (تؤثر على سرعة الاستشفاء)</span>
          </div>
          {todaySleep !== undefined && (
            <span className="text-xs font-semibold text-[#E5B869] tabular-nums">
              {todaySleep} س
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { hours: 5, label: 'أقل من 6 س (-30%)' },
            { hours: 7, label: '7 ساعات (متوازن)' },
            { hours: 8, label: '8+ ساعات (+8%)' },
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
                className={`min-h-[40px] rounded-xl px-2 text-[11px] font-medium transition-all ${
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
            <span>الماء والتغذية البروتينية اليوم (+15% استشفاء)</span>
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
                <p className="rounded-xl bg-[#E5B869]/10 border border-[#E5B869]/25 px-3 py-2 text-[11px] text-[#E5B869]">
                  نومك الأخير ({lastSleepHours} س) أقل من 6 ساعات — يُفضّل تمرين استشفاء خفيف اليوم.
                </p>
              )}
            </div>
          );
        })()}
      </section>

      {/* Interactive SVG Muscle Recovery Map */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">خريطة الاستشفاء العضلي</h2>
            <p className="text-[11px] text-[#8191A6]">اضغط على أي عضلة لمعرفة جاهزيتها</p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B0F14] border border-white/[0.06]">
            {(['front', 'back'] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setSvgView(side);
                  if (side === 'back' && selectedMuscle === 'chest') {
                    setSelectedMuscle('back');
                  } else if (side === 'front' && selectedMuscle === 'back') {
                    setSelectedMuscle('chest');
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                  svgView === side
                    ? 'bg-[#131A22] text-[#E5B869]'
                    : 'text-[#8191A6] hover:text-[#CBD5E1]'
                }`}
              >
                {side === 'front' ? 'الأمام' : 'الخلف'}
              </button>
            ))}
          </div>
        </div>

        <FilamentAnatomy3D
          mode="recovery"
          recoveryPercents={{
            chest: recoveryMap.chest.recoveryPercent,
            back: recoveryMap.back.recoveryPercent,
            shoulders: recoveryMap.shoulders.recoveryPercent,
            arms: recoveryMap.arms.recoveryPercent,
            legs: recoveryMap.legs.recoveryPercent,
            core: recoveryMap.core.recoveryPercent,
          }}
          selectedMuscle={selectedMuscle}
          heightClass="h-64"
          render2DFallback={(side) => (
            <MuscleRecoverySvg
              view={side}
              recoveryMap={recoveryMap}
              selectedMuscle={selectedMuscle}
              onSelectMuscle={(muscle) => {
                setSelectedMuscle(muscle);
                setSvgView(side);
              }}
            />
          )}
        />

        {/* Quick Muscle Pills Row */}
        <div className="grid grid-cols-6 gap-1">
          {ALL_MUSCLES.map((m) => {
            const pct = recoveryMap[m].recoveryPercent;
            const active = selectedMuscle === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setSelectedMuscle(m);
                  if (m === 'back') setSvgView('back');
                  if (m === 'chest' || m === 'core') setSvgView('front');
                }}
                className={`py-1.5 rounded-xl text-center transition-all ${
                  active
                    ? 'bg-white/[0.1] border border-white/25'
                    : 'bg-white/[0.03] border border-white/[0.05]'
                }`}
              >
                <p className="text-[11px] text-[#CBD5E1] truncate">{MUSCLE_LABELS[m]}</p>
                <p
                  className={`text-[11px] font-semibold tabular-nums ${
                    pct >= 85
                      ? 'text-[#2DD4BF]'
                      : pct >= 45
                        ? 'text-[#E5B869]'
                        : 'text-[#D97706]'
                  }`}
                >
                  {pct}%
                </p>
              </button>
            );
          })}
        </div>

        {/* Selected Muscle Status Inspector */}
        <div className="rounded-2xl bg-[#0B0F14]/80 border border-white/[0.07] p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[#F8FAFC]">
                {activeMuscleStatus.label}
              </span>
              <span className="text-[11px] text-[#94A3B8]">
                · {formatRelativeDate(activeMuscleStatus.lastTrainedAt)}
              </span>
            </div>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {activeMuscleStatus.statusText}
            </p>
          </div>

          <div className="text-left shrink-0">
            <span
              className={`text-xl font-semibold tabular-nums ${
                activeMuscleStatus.readyToTrain ? 'text-[#2DD4BF]' : 'text-[#E5B869]'
              }`}
            >
              {activeMuscleStatus.recoveryPercent}%
            </span>
          </div>
        </div>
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
                className={`min-h-[38px] px-3 rounded-xl text-xs font-medium transition-all ${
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
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-all ${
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
            className="text-xs text-[#2DD4BF] flex items-center gap-1"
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
                  className="w-full h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
                />
              </div>
              <div className="relative">
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="كارديو (دقيقة)"
                  value={cardioInput}
                  onChange={(e) => setCardioInput(e.target.value)}
                  className="w-full h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
                />
              </div>
              <input
                type="text"
                placeholder="اسم تمرين (اختياري)"
                value={exName}
                onChange={(e) => setExName(e.target.value)}
                className="col-span-2 h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC]"
              />
              <input
                type="number"
                inputMode="decimal"
                placeholder="الوزن (كجم)"
                value={exWeight}
                onChange={(e) => setExWeight(e.target.value)}
                className="h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
              />
              <input
                type="number"
                inputMode="numeric"
                placeholder="التكرارات"
                value={exReps}
                onChange={(e) => setExReps(e.target.value)}
                className="h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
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
            className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-[#CBD5E1] flex items-center gap-1.5 hover:border-white/20"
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
            <p dir="ltr" className="text-[11px] text-[#8191A6] truncate mt-0.5 text-right">
              {LYFTA_MCP_URL}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setShowLyftaToken((v) => !v);
            }}
            className="min-h-[36px] px-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] text-[#CBD5E1] flex items-center gap-1 shrink-0"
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

      {/* 4. MIZAN Ecosystem Companion: عَزْم (AZM) */}
      <section className="mizan-card rounded-3xl p-5 space-y-3 border border-[#E5B869]/25">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#E5B869]">
              منظومة مِيزَان · تطبيق مستقل
            </p>
            <h2 className="text-sm font-semibold text-[#F8FAFC] mt-0.5">
              {MIZAN_ECOSYSTEM_APPS.azm.arabicName} ({MIZAN_ECOSYSTEM_APPS.azm.latinName})
            </h2>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              {MIZAN_ECOSYSTEM_APPS.azm.tagline}
            </p>
          </div>
          <a
            href={`${MIZAN_ECOSYSTEM_APPS.azm.scheme}open`}
            onClick={() => hapticsService.light()}
            className="min-h-[42px] px-4 rounded-2xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold flex items-center justify-center shrink-0 active:scale-95 transition-all"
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
      </section>
    </div>
  );
};
