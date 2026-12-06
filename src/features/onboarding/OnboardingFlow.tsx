import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  ChevronRight,
  Clock,
  Compass,
  Dumbbell,
  Gift,
  LocateFixed,
  Lock,
  LogIn,
  MapPin,
  Moon,
  Shield,
  Sparkles,
  Sun,
  Wallet,
} from 'lucide-react';
import { ClarityMirror } from '../../components/ClarityMirror';
import { buildInitialStateFromOnboarding } from '../../engine/onboardingClassifier';
import { ENDOWED_START_CLARITY, ENDOWED_START_POINTS } from '../../engine/pointsEngine';
import { CITY_PRESETS } from '../../engine/prayerEngine';
import { isLocalApkRuntime } from '../../services/apiClient';
import { hapticsService } from '../../services/hapticsService';
import type {
  DailyMinutesBudget,
  EnergyPeakWindow,
  MizanState,
  PrayerBaseline,
  PrayerLocation,
  PrimaryDrive,
  QuranTrackMode,
  SeasonId,
  SleepQuality,
  StruggleIntensity,
} from '../../types/mizan';
import {
  BODY_GOAL_OPTIONS,
  CURRENCY_OPTIONS,
  DAILY_BUDGET_OPTIONS,
  DAILY_ROLE_OPTIONS,
  DISTRACTION_OPTIONS,
  ENERGY_PEAK_OPTIONS,
  FITNESS_LEVEL_OPTIONS,
  FOCUS_LENGTH_OPTIONS,
  ONBOARDING_SEASON_OPTIONS,
  PRAYER_BASELINE_OPTIONS,
  PRIMARY_DRIVE_OPTIONS,
  QURAN_PAGES_OPTIONS,
  SLEEP_HOURS_OPTIONS,
  SLEEP_QUALITY_OPTIONS,
  SPENDING_STYLE_OPTIONS,
  STARTER_HABIT_OPTIONS,
  STRUGGLE_INTENSITY_OPTIONS,
  WEEKLY_GOAL_PRESETS,
  WISHLIST_PRESETS,
} from './onboardingData';

interface OnboardingFlowProps {
  onComplete: (initialState: MizanState) => void;
  onGoogleQuickSignIn?: () => Promise<{ displayName?: string | null; restored?: boolean }>;
}

const DRIVE_ICONS: Record<PrimaryDrive, React.ComponentType<{ className?: string }>> = {
  body_fitness: Dumbbell,
  finance_goals: Wallet,
  study_focus: Compass,
  spirit_calm: Moon,
  habit_freedom: Shield,
};

type OnboardingStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

const STEP_META: Record<OnboardingStep, { title: string }> = {
  1: { title: 'التعارف والموقع' },
  2: { title: 'الأولويات وهدف الأسبوع' },
  3: { title: 'الصلاة والقرآن' },
  4: { title: 'النوم والطاقة اليومية' },
  5: { title: 'الجسم واللياقة والوحدات' },
  6: { title: 'التركيز ومقاومة التشتت' },
  7: { title: 'الميزانية والأمنية الأولى' },
  8: { title: 'العادات والمراجعة النهائية' },
  9: { title: 'تجهيز ميزانك الشخصي' },
};

const CITY_LIST = Object.values(CITY_PRESETS);

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  onComplete,
  onGoogleQuickSignIn,
}) => {
  const [step, setStep] = useState<OnboardingStep>(1);
  const [surveyMode, setSurveyMode] = useState<'quick' | 'detailed'>('quick');
  const [direction, setDirection] = useState<1 | -1>(1);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleFeedback, setGoogleFeedback] = useState<string | null>(null);
  const localApkMode = isLocalApkRuntime();

  // Form State
  const [name, setName] = useState('');
  const [cityLocation, setCityLocation] = useState<PrayerLocation>(() => ({
    cityId: CITY_PRESETS.annaba.cityId,
    label: CITY_PRESETS.annaba.label,
    latitude: CITY_PRESETS.annaba.latitude,
    longitude: CITY_PRESETS.annaba.longitude,
    method: CITY_PRESETS.annaba.method,
  }));
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const [primaryDrives, setPrimaryDrives] = useState<PrimaryDrive[]>([]);
  const [seasonId, setSeasonId] = useState<SeasonId>('default');

  const [prayerBaseline, setPrayerBaseline] = useState<PrayerBaseline>(2);
  const [sleepQuality, setSleepQuality] = useState<SleepQuality>(2);
  const [energyPeak, setEnergyPeak] = useState<EnergyPeakWindow>('fajr_morning');
  const [dailyMinutesBudget, setDailyMinutesBudget] = useState<DailyMinutesBudget>(30);
  const [quranTrackMode, setQuranTrackMode] = useState<QuranTrackMode>('reading');
  const [hasQuietStruggle, setHasQuietStruggle] = useState(false);
  const [struggleIntensity, setStruggleIntensity] = useState<StruggleIntensity>(2);

  const [preferredCurrency, setPreferredCurrency] = useState('د.ج');
  const [wishlistName, setWishlistName] = useState('');
  const [wishlistPrice, setWishlistPrice] = useState('');

  // Extended Detailed Survey State
  const [dailyRole, setDailyRole] = useState('employee');
  const [weeklyFocusGoal, setWeeklyFocusGoal] = useState('');
  const [quranDailyPages, setQuranDailyPages] = useState(2);
  const [typicalSleepHours, setTypicalSleepHours] = useState(7);
  const [fitnessLevel, setFitnessLevel] = useState<'beginner' | 'intermediate' | 'active'>('beginner');
  const [bodyGoalFocus, setBodyGoalFocus] = useState<
    'strength_gain' | 'lean_cut' | 'mobility_recovery' | 'general_fitness'
  >('general_fitness');
  const [enableWardrobe, setEnableWardrobe] = useState(false);
  const [enableGarage, setEnableGarage] = useState(false);
  const [mainDistraction, setMainDistraction] = useState('phone_social');
  const [preferredFocusMinutes, setPreferredFocusMinutes] = useState(25);
  const [spendingStyle, setSpendingStyle] = useState<'saver' | 'balanced' | 'impulsive'>('balanced');
  const [startingSavings, setStartingSavings] = useState('');
  const [starterHabits, setStarterHabits] = useState<string[]>(['water', 'adhkar']);

  // Step 5 Calibration Animation State
  const [calibrationClarity, setCalibrationClarity] = useState(0);
  const [showEndowedReward, setShowEndowedReward] = useState(false);
  const [calibrationReady, setCalibrationReady] = useState(false);
  const [builtState, setBuiltState] = useState<MizanState | null>(null);

  const selectedSeasonLabel = useMemo(
    () =>
      ONBOARDING_SEASON_OPTIONS.find((item) => item.id === seasonId)?.label ??
      'إيقاع متوازن',
    [seasonId]
  );

  const selectedEnergyLabel = useMemo(
    () =>
      ENERGY_PEAK_OPTIONS.find((item) => item.id === energyPeak)?.label ??
      'الفجر والصباح',
    [energyPeak]
  );

  const activeSteps: OnboardingStep[] =
    surveyMode === 'quick' ? [1, 2, 9] : [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const currentStepIdx = Math.max(0, activeSteps.indexOf(step));

  const livePreviewAnchors = useMemo(() => {
    const preview = buildInitialStateFromOnboarding({
      name: name.trim() || 'صديقي',
      primaryDrives: primaryDrives.length > 0 ? primaryDrives : ['spirit_calm', 'study_focus'],
      prayerBaseline,
      struggleIntensity: hasQuietStruggle ? struggleIntensity : 0,
      sleepQuality,
      cityLocation,
      seasonId,
      energyPeak,
      dailyMinutesBudget,
      preferredCurrency,
      quranTrackMode,
      dailyRole,
      weeklyFocusGoal: weeklyFocusGoal.trim() || undefined,
      quranDailyPages,
      typicalSleepHours,
      fitnessLevel,
      bodyGoalFocus,
      mainDistraction,
      preferredFocusMinutes,
      spendingStyle,
      starterHabits,
      enableWardrobe,
      enableGarage,
      firstWishlistItem: {
        name: wishlistName.trim() || 'هدفي الأول',
        price: Math.max(10, Number(wishlistPrice) || 150),
        currency: preferredCurrency,
      },
    });
    return preview.anchors;
  }, [
    name,
    primaryDrives,
    prayerBaseline,
    hasQuietStruggle,
    struggleIntensity,
    sleepQuality,
    cityLocation,
    seasonId,
    energyPeak,
    dailyMinutesBudget,
    preferredCurrency,
    quranTrackMode,
    dailyRole,
    weeklyFocusGoal,
    quranDailyPages,
    typicalSleepHours,
    fitnessLevel,
    bodyGoalFocus,
    mainDistraction,
    preferredFocusMinutes,
    spendingStyle,
    starterHabits,
    enableWardrobe,
    enableGarage,
    wishlistName,
    wishlistPrice,
  ]);

  const goNext = () => {
    hapticsService.selection();
    setDirection(1);
    if (surveyMode === 'quick' && step === 2) {
      startCalibration();
      return;
    }
    setStep((prev) => (prev < 9 ? ((prev + 1) as OnboardingStep) : prev));
  };

  const goBack = () => {
    hapticsService.selection();
    setDirection(-1);
    if (surveyMode === 'quick' && step === 9) {
      setStep(2);
      return;
    }
    setStep((prev) => (prev > 1 ? ((prev - 1) as OnboardingStep) : prev));
  };

  const toggleDrive = (driveId: PrimaryDrive) => {
    hapticsService.selection();
    setPrimaryDrives((prev) =>
      prev.includes(driveId) ? prev.filter((item) => item !== driveId) : [...prev, driveId]
    );
  };

  const handleUseGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('تعذر الوصول إلى GPS — اختر مدينتك من القائمة.');
      return;
    }
    hapticsService.selection();
    setGpsStatus('جارٍ تحديد موقعك...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCityLocation({
          cityId: 'gps',
          label: 'موقعي الحالي (GPS)',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          method: 'mwl',
        });
        setGpsStatus('تم ضبط أوقات الصلاة على موقعك الحالي.');
        hapticsService.success();
      },
      () => {
        setGpsStatus('لم يُمنح إذن الموقع — تم الإبقاء على المدينة المختارة.');
      },
      { timeout: 6000 }
    );
  };

  const startCalibration = () => {
    hapticsService.medium();
    const numericPrice = Number.parseFloat(wishlistPrice);
    const numericSavings = Number.parseFloat(startingSavings);
    const state = buildInitialStateFromOnboarding({
      name: name.trim(),
      primaryDrives,
      prayerBaseline,
      struggleIntensity: hasQuietStruggle ? struggleIntensity : 0,
      sleepQuality,
      cityLocation,
      seasonId,
      energyPeak,
      dailyMinutesBudget,
      preferredCurrency,
      quranTrackMode,
      dailyRole,
      weeklyFocusGoal: weeklyFocusGoal.trim() || undefined,
      quranDailyPages,
      typicalSleepHours,
      fitnessLevel,
      bodyGoalFocus,
      mainDistraction,
      preferredFocusMinutes,
      spendingStyle,
      startingSavings:
        Number.isFinite(numericSavings) && numericSavings >= 0 ? numericSavings : undefined,
      starterHabits,
      enableWardrobe,
      enableGarage,
      firstWishlistItem: {
        name: wishlistName.trim(),
        price: Number.isFinite(numericPrice) && numericPrice > 0 ? numericPrice : 150,
        currency: preferredCurrency,
      },
    });

    setBuiltState(state);
    setCalibrationClarity(0);
    setShowEndowedReward(false);
    setCalibrationReady(false);
    setDirection(1);
    setStep(9);
  };

  // Smooth animated calibration sequence for Step 9 (reveals full summary before entering)
  useEffect(() => {
    if (step !== 9 || !builtState) return;

    const t1 = setTimeout(() => {
      setCalibrationClarity(ENDOWED_START_CLARITY);
    }, 300);

    const t2 = setTimeout(() => {
      setShowEndowedReward(true);
      hapticsService.success();
    }, 900);

    const t3 = setTimeout(() => {
      setCalibrationReady(true);
    }, 1500);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [step, builtState]);

const CURRENCY_PRICE_MULTIPLIER: Record<string, number> = {
  'د.ج': 35,
  'ج.م': 12,
  'ر.س': 1,
  'د.إ': 1,
  '$': 0.27,
};

function scalePresetPrice(baseSar: number, currency: string): number {
  const factor = CURRENCY_PRICE_MULTIPLIER[currency] ?? 1;
  const raw = baseSar * factor;
  if (raw >= 1000) return Math.round(raw / 100) * 100;
  if (raw >= 100) return Math.round(raw / 10) * 10;
  return Math.max(5, Math.round(raw));
}

  const handleQuickStartDefault = () => {
    hapticsService.medium();
    const initial = buildInitialStateFromOnboarding({
      name: name.trim() || 'صديقي',
      primaryDrives: ['spirit_calm', 'study_focus'],
      prayerBaseline: 2,
      struggleIntensity: 0,
      sleepQuality: 2,
      cityLocation,
      seasonId: 'default',
      energyPeak: 'fajr_morning',
      dailyMinutesBudget: 30,
      preferredCurrency,
      quranTrackMode: 'reading',
      enableWardrobe: false,
      enableGarage: false,
      firstWishlistItem: {
        name: 'هدفي الأول',
        price: scalePresetPrice(150, preferredCurrency),
        currency: preferredCurrency,
      },
    });
    onComplete(initial);
  };

  const canContinueStep1 = name.trim().length >= 1;
  const canContinueStep2 = primaryDrives.length >= 1;
  const canContinueStep7 = wishlistName.trim().length >= 1 && Number(wishlistPrice) > 0;

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-[#0B0F14] px-6 pt-safe pb-safe relative">
      {/* Top Progress Bar & Step Subtitle */}
      <header className="pt-3 pb-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 h-10">
          {step > 1 && step < 9 ? (
            <button
              type="button"
              onClick={goBack}
              aria-label="الخطوة السابقة"
              className="flex h-11 w-11 -ms-1 items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04] active:scale-95 transition-all"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          ) : (
            <div className="h-11 w-12" aria-hidden="true" />
          )}

          <div className="flex-1 flex items-center justify-center gap-1 max-w-[220px]">
            {activeSteps.map((sId, idx) => {
              const isActive = sId === step;
              const isCompleted = idx < currentStepIdx;
              return (
                <div
                  key={sId}
                  className={`h-1 rounded-full transition-all duration-300 ${
                    isActive
                      ? 'flex-[1.8] bg-[#E5B869]'
                      : isCompleted
                        ? 'flex-1 bg-[#2DD4BF]/80'
                        : 'flex-1 bg-white/10'
                  }`}
                />
              );
            })}
          </div>

          <span className="text-xs font-medium text-[#8191A6] tabular-nums w-12 text-end">
            {currentStepIdx + 1}/{activeSteps.length}
          </span>
        </div>

        <div className="flex items-center justify-center text-[11px] text-[#8191A6] px-0.5">
          <span>{STEP_META[step].title}</span>
        </div>
      </header>

      {/* Animated Step Content */}
      <main className="flex-1 flex flex-col justify-center py-2 overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          {step === 1 && (
            <motion.section
              key="step-1"
              initial={{ opacity: 0, x: direction * -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center text-center space-y-6 overflow-y-auto no-scrollbar py-2"
            >
              <ClarityMirror clarity={name.trim() ? 48 : 36} size={185} interactive />

              <div className="space-y-1.5 max-w-[330px]">
                <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  {name.trim() ? `أهلاً بك يا ${name.trim()}` : 'مرحباً بك في ميزان'}
                </h1>
                <p className="text-sm leading-relaxed text-[#94A3B8]">
                  نظام شخصي هادئ لترتيب صلاتك، طاقتك، وأهدافك بوضوح واتزان
                </p>
              </div>

              <div className="w-full liquid-glass-pill p-1 rounded-2xl grid grid-cols-2 gap-1">
                {(
                  [
                    { id: 'quick', label: 'سريع (3 خطوات)' },
                    { id: 'detailed', label: 'مفصّل (9 خطوات)' },
                  ] as const
                ).map((modeOpt) => {
                  const active = surveyMode === modeOpt.id;
                  return (
                    <button
                      key={modeOpt.id}
                      type="button"
                      onClick={() => {
                        hapticsService.selection();
                        setSurveyMode(modeOpt.id);
                      }}
                      className={`min-h-[44px] rounded-xl text-xs font-semibold transition-all ${
                        active
                          ? 'liquid-glass-active text-[#E5B869]'
                          : 'text-[#94A3B8] hover:text-[#CBD5E1]'
                      }`}
                    >
                      {modeOpt.label}
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (canContinueStep1) goNext();
                }}
                className="w-full space-y-4 text-start"
              >
                <div className="space-y-1.5">
                  <label
                    htmlFor="mizan-first-name"
                    className="block text-xs font-medium text-[#94A3B8] pe-1"
                  >
                    بماذا نناديك؟
                  </label>
                  <input
                    id="mizan-first-name"
                    type="text"
                    autoComplete="given-name"
                    placeholder="اكتب اسمك الأول..."
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={28}
                    className="w-full h-13 rounded-2xl bg-[#131A22] border border-white/[0.08] px-4 text-base text-[#F8FAFC] placeholder:text-[#8191A6] outline-none focus:border-[#2DD4BF]/70 focus:ring-2 focus:ring-[#2DD4BF]/20 transition-all"
                  />
                </div>

                {/* Prayer City / Location Picker */}
                <div className="mizan-card rounded-3xl p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1]">
                      <MapPin className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
                      <span>مدينتك لأوقات الصلاة</span>
                    </div>

                    <button
                      type="button"
                      onClick={handleUseGps}
                      className="min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/30 px-3 text-[11px] font-medium text-[#2DD4BF] active:scale-95 transition-all"
                    >
                      <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>تحديد GPS</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {CITY_LIST.map((city) => {
                      const active = cityLocation.cityId === city.cityId;
                      return (
                        <button
                          key={city.cityId}
                          type="button"
                          onClick={() => {
                            hapticsService.selection();
                            setGpsStatus(null);
                            setCityLocation({
                              cityId: city.cityId,
                              label: city.label,
                              latitude: city.latitude,
                              longitude: city.longitude,
                              method: city.method,
                            });
                          }}
                          className={`min-h-[44px] rounded-xl px-3 py-1.5 text-[11px] font-medium transition-all ${
                            active
                              ? 'bg-[#2DD4BF]/18 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                              : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8] hover:text-[#CBD5E1]'
                          }`}
                        >
                          {city.label}
                        </button>
                      );
                    })}
                  </div>

                  {gpsStatus && (
                    <p className="text-[11px] text-[#2DD4BF]">{gpsStatus}</p>
                  )}
                </div>

                {/* Daily Role / Life Stage */}
                <div className="mizan-card rounded-3xl p-5 space-y-2 text-right">
                  <p className="text-xs font-medium text-[#CBD5E1]">طبيعة يومك الحالية</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {DAILY_ROLE_OPTIONS.map((role) => {
                      const active = dailyRole === role.id;
                      return (
                        <button
                          key={role.id}
                          type="button"
                          onClick={() => {
                            hapticsService.selection();
                            setDailyRole(role.id);
                          }}
                          className={`rounded-xl p-2.5 text-right transition-all ${
                            active
                              ? 'bg-[#E5B869]/15 border border-[#E5B869]/50 text-[#F8FAFC]'
                              : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8] hover:text-[#CBD5E1]'
                          }`}
                        >
                          <p className="text-xs font-semibold">{role.label}</p>
                          <p className="text-[11px] text-[#94A3B8] mt-0.5 truncate">{role.hint}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </form>

              {localApkMode ? (
                <p className="w-full rounded-2xl bg-[#131A22] border border-white/[0.07] px-4 py-3 text-[11px] text-[#94A3B8] text-center">
                  نسخة APK المحلية: بياناتك محفوظة على جهازك بالكامل بدون تسجيل دخول أو مزامنة سحابية.
                </p>
              ) : onGoogleQuickSignIn && (
                <div className="w-full space-y-2">
                  <button
                    type="button"
                    disabled={googleBusy}
                    onClick={async () => {
                      hapticsService.selection();
                      setGoogleBusy(true);
                      setGoogleFeedback(null);
                      try {
                        const res = await onGoogleQuickSignIn();
                        if (!res.restored && res.displayName && !name.trim()) {
                          setName(res.displayName.split(' ')[0] || res.displayName);
                          setGoogleFeedback(
                            'تم ربط حساب Google — أدخل اسمك أو اضغط متابعة.'
                          );
                        }
                      } catch (err) {
                        setGoogleFeedback(
                          err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google.'
                        );
                      } finally {
                        setGoogleBusy(false);
                      }
                    }}
                    className="w-full min-h-[44px] rounded-2xl bg-[#131A22] border border-white/[0.08] hover:border-[#2DD4BF]/40 px-4 text-xs font-medium text-[#CBD5E1] flex items-center justify-center gap-2 transition-all active:scale-[0.985] disabled:opacity-50"
                  >
                    <LogIn className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
                    <span>
                      {googleBusy
                        ? 'جارٍ الاتصال بحساب Google...'
                        : 'تسجيل الدخول بحساب Google (أو استعادة السحابة)'}
                    </span>
                  </button>
                  {googleFeedback && (
                    <p className="text-[11px] text-[#2DD4BF] text-center">{googleFeedback}</p>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={handleQuickStartDefault}
                className="text-xs font-medium text-[#94A3B8] hover:text-[#2DD4BF] underline underline-offset-4 py-1 transition-colors"
              >
                تخطي الأسئلة والبدء فوراً بالإعداد الافتراضي
              </button>
            </motion.section>
          )}

          {step === 2 && (
            <motion.section
              key="step-2"
              initial={{ opacity: 0, x: direction * -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col space-y-6 overflow-y-auto no-scrollbar py-2"
            >
              <div className="space-y-1">
                <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  ما الذي ترغب في ترتيبه الآن؟
                </h1>
                <p className="text-xs text-[#94A3B8]">
                  اختر ما يناسب مرحلتك — اختيارك الأول يُعدّ مرتكزك الأساسي
                </p>
              </div>

              <div className="space-y-2">
                {PRIMARY_DRIVE_OPTIONS.map((option) => {
                  const pickIndex = primaryDrives.indexOf(option.id);
                  const selected = pickIndex >= 0;
                  const Icon = DRIVE_ICONS[option.id];
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => toggleDrive(option.id)}
                      aria-pressed={selected}
                      className={`w-full min-h-[60px] rounded-2xl px-3.5 py-3 text-right flex items-center justify-between gap-3 transition-all active:scale-[0.985] ${
                        selected
                          ? 'bg-[#2DD4BF]/[0.11] border border-[#2DD4BF]/50'
                          : 'mizan-card hover:border-white/[0.12]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                            selected
                              ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]'
                              : 'bg-white/[0.04] text-[#94A3B8]'
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-[14px] font-medium text-[#F8FAFC] truncate">
                              {option.label}
                            </p>
                            {pickIndex === 0 && (
                              <span className="rounded-md bg-[#E5B869]/20 px-1.5 py-0.5 text-[11px] font-semibold text-[#E5B869]">
                                الأولوية 1
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#94A3B8] mt-0.5 truncate">
                            {option.hint}
                          </p>
                        </div>
                      </div>

                      <div
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all ${
                          selected
                            ? 'bg-[#2DD4BF] border-[#2DD4BF] text-[#0B0F14]'
                            : 'border-white/20 bg-transparent'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5 stroke-[2.8]" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Current Season Selector */}
              <div className="mizan-card rounded-3xl p-5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1]">
                  <CalendarClock className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
                  <span>موسمك الحالي (لتكييف أهداف اليوم تلقائياً)</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {ONBOARDING_SEASON_OPTIONS.map((season) => {
                    const active = seasonId === season.id;
                    return (
                      <button
                        key={season.id}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setSeasonId(season.id);
                        }}
                        aria-pressed={active}
                        className={`rounded-xl p-2.5 text-right transition-all ${
                          active
                            ? 'bg-[#E5B869]/15 border border-[#E5B869]/50 text-[#F8FAFC]'
                            : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8] hover:text-[#CBD5E1]'
                        }`}
                      >
                        <p className="text-xs font-semibold">{season.label}</p>
                        <p className="text-[11px] text-[#94A3B8] mt-0.5 truncate">{season.hint}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Weekly Focus Goal */}
              <div className="mizan-card rounded-3xl p-5 space-y-2.5">
                <p className="text-xs font-medium text-[#CBD5E1]">ما أهم هدف تريد إنجازه هذا الأسبوع؟</p>
                <div className="flex flex-wrap gap-2">
                  {WEEKLY_GOAL_PRESETS.map((preset) => {
                    const active = weeklyFocusGoal === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setWeeklyFocusGoal(preset);
                        }}
                        className={`rounded-xl px-2.5 py-1.5 text-[11px] transition-all ${
                          active
                            ? 'bg-[#2DD4BF]/18 border border-[#2DD4BF]/50 text-[#F8FAFC] font-medium'
                            : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={weeklyFocusGoal}
                  onChange={(e) => setWeeklyFocusGoal(e.target.value)}
                  placeholder="أو اكتب هدفك الأسبوعي بكلماتك..."
                  className="w-full h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] outline-none focus:border-[#2DD4BF]/50"
                />
              </div>

              {/* Live Anchor Preview */}
              <div className="liquid-glass rounded-3xl p-4 space-y-2 border border-[#2DD4BF]/25">
                <p className="text-xs font-semibold text-[#2DD4BF]">
                  معاينة فورية لمرتكزات يومك (3 مرتكزات):
                </p>
                <div className="space-y-1.5">
                  {livePreviewAnchors.map((anchor, idx) => (
                    <div
                      key={anchor.id}
                      className="rounded-xl bg-[#0B0F14]/70 border border-white/[0.05] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="text-[11px] text-[#F1F5F9] truncate">
                        {idx + 1}. {anchor.title}
                      </span>
                      <span className="text-[10px] font-medium text-[#E5B869] shrink-0 tabular-nums">
                        {anchor.estimatedMinutes}د
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.section>
          )}

          {step === 3 && (
            <motion.section
              key="step-3"
              initial={{ opacity: 0, x: direction * -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col space-y-6 overflow-y-auto no-scrollbar py-2"
            >
              <div className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  التزامك بالصلاة وورد القرآن
                </h1>
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  لا أحكام ولا تقييم هنا؛ نضبط خطواتك حسب واقعك الحالي لتثبت دون ضغط.
                </p>
              </div>

              {/* Prayer Baseline Selector */}
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#CBD5E1]">التزامك الحالي بالصلاة</p>
                <div className="space-y-1.5">
                  {PRAYER_BASELINE_OPTIONS.map((opt) => {
                    const selected = prayerBaseline === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setPrayerBaseline(opt.value);
                        }}
                        aria-pressed={selected}
                        className={`w-full min-h-[40px] rounded-xl px-3.5 py-2 text-right text-xs flex items-center justify-between transition-all ${
                          selected
                            ? 'bg-[#2DD4BF]/[0.12] border border-[#2DD4BF]/50 text-[#F8FAFC] font-medium'
                            : 'bg-[#131A22] border border-white/[0.06] text-[#CBD5E1] hover:border-white/[0.12]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span
                          className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                            selected ? 'border-[#2DD4BF] bg-[#2DD4BF]' : 'border-white/20'
                          }`}
                        >
                          {selected && <span className="h-1.5 w-1.5 rounded-full bg-[#0B0F14]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quran Track + Daily Pages */}
              <div className="mizan-card rounded-3xl p-5 space-y-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[#CBD5E1]">مسار القرآن المفضل</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { id: 'reading', label: 'ورد تلاوة يومي' },
                        { id: 'hifz_review', label: 'حفظ ومراجعة متدرجة' },
                      ] as const
                    ).map((track) => {
                      const active = quranTrackMode === track.id;
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => {
                            hapticsService.selection();
                            setQuranTrackMode(track.id);
                          }}
                          className={`min-h-[38px] rounded-xl px-2.5 text-xs font-medium transition-all ${
                            active
                              ? 'bg-[#2DD4BF]/15 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                              : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                          }`}
                        >
                          {track.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                  <p className="text-xs font-medium text-[#CBD5E1]">هدفك اليومي من القرآن</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {QURAN_PAGES_OPTIONS.map((opt) => {
                      const active = quranDailyPages === opt.pages;
                      return (
                        <button
                          key={opt.pages}
                          type="button"
                          onClick={() => {
                            hapticsService.selection();
                            setQuranDailyPages(opt.pages);
                          }}
                          className={`rounded-xl p-2.5 text-right transition-all ${
                            active
                              ? 'bg-[#E5B869]/15 border border-[#E5B869]/50 text-[#F8FAFC]'
                              : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                          }`}
                        >
                          <p className="text-xs font-semibold">{opt.label}</p>
                          <p className="text-[11px] text-[#8191A6] truncate">{opt.hint}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.section>
          )}

          {step === 4 && (
            <motion.section
              key="step-4"
              initial={{ opacity: 0, x: direction * -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col space-y-6 overflow-y-auto no-scrollbar py-2"
            >
              <div className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  النوم وساعات نشاطك اليومية
                </h1>
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  معرفة وقت ذروتك وجودة نومك تمنع الإرهاق وتختار لك أوقات الإنجاز المناسبة.
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#CBD5E1]">جودة نومك مؤخراً</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {SLEEP_QUALITY_OPTIONS.map((opt) => {
                    const selected = sleepQuality === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setSleepQuality(opt.value);
                        }}
                        aria-pressed={selected}
                        className={`min-h-[40px] rounded-xl px-3 py-2 text-xs font-medium text-center transition-all ${
                          selected
                            ? 'bg-[#2DD4BF]/[0.12] border border-[#2DD4BF]/50 text-[#F8FAFC]'
                            : 'bg-[#131A22] border border-white/[0.06] text-[#94A3B8] hover:text-[#CBD5E1]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#CBD5E1]">متوسط ساعات نومك</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {SLEEP_HOURS_OPTIONS.map((opt) => {
                    const active = typicalSleepHours === opt.hours;
                    return (
                      <button
                        key={opt.hours}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setTypicalSleepHours(opt.hours);
                        }}
                        className={`min-h-[40px] rounded-xl px-3 text-xs font-medium transition-all ${
                          active
                            ? 'bg-[#E5B869]/15 border border-[#E5B869]/50 text-[#F8FAFC]'
                            : 'bg-[#131A22] border border-white/[0.06] text-[#94A3B8]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mizan-card rounded-3xl p-5 space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1]">
                    <Sun className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
                    <span>ذروة نشاطك وصفاء ذهنك</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {ENERGY_PEAK_OPTIONS.map((opt) => {
                      const active = energyPeak === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            hapticsService.selection();
                            setEnergyPeak(opt.id);
                          }}
                          className={`rounded-xl px-2.5 py-2 text-right transition-all ${
                            active
                              ? 'bg-[#E5B869]/15 border border-[#E5B869]/50 text-[#F8FAFC]'
                              : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                          }`}
                        >
                          <p className="text-xs font-medium">{opt.label}</p>
                          <p className="text-[11px] text-[#8191A6] truncate">{opt.hint}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1]">
                    <Clock className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
                    <span>الوقت المتاح يومياً للالتزام الشخصي</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {DAILY_BUDGET_OPTIONS.map((opt) => {
                      const active = dailyMinutesBudget === opt.minutes;
                      return (
                        <button
                          key={opt.minutes}
                          type="button"
                          onClick={() => {
                            hapticsService.selection();
                            setDailyMinutesBudget(opt.minutes);
                          }}
                          className={`rounded-xl py-2 px-1 text-center transition-all ${
                            active
                              ? 'bg-[#2DD4BF]/18 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                              : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                          }`}
                        >
                          <p className="text-xs font-semibold tabular-nums">{opt.label}</p>
                          <p className="text-[11px] text-[#8191A6] mt-0.5">{opt.hint}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.section>
          )}

          {step === 5 && (
            <motion.section
              key="step-5"
              initial={{ opacity: 0, x: direction * -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col space-y-6 overflow-y-auto no-scrollbar py-2"
            >
              <div className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  الجسم واللياقة والوحدات الإضافية
                </h1>
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  حدد مستواك الحالي وأهدافك الجسدية، واختر الأدوات الإضافية التي تهمك فقط.
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#CBD5E1]">مستوى نشاطك البدني</p>
                <div className="space-y-1.5">
                  {FITNESS_LEVEL_OPTIONS.map((opt) => {
                    const active = fitnessLevel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setFitnessLevel(opt.id);
                        }}
                        className={`w-full rounded-xl p-3 text-right transition-all ${
                          active
                            ? 'bg-[#2DD4BF]/12 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                            : 'bg-[#131A22] border border-white/[0.06] text-[#CBD5E1]'
                        }`}
                      >
                        <p className="text-xs font-semibold">{opt.label}</p>
                        <p className="text-[11px] text-[#94A3B8] mt-0.5">{opt.hint}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#CBD5E1]">هدفك الصحي الأساسي</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {BODY_GOAL_OPTIONS.map((opt) => {
                    const active = bodyGoalFocus === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setBodyGoalFocus(opt.id);
                        }}
                        className={`min-h-[40px] rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                          active
                            ? 'bg-[#E5B869]/15 border border-[#E5B869]/50 text-[#F8FAFC]'
                            : 'bg-[#131A22] border border-white/[0.06] text-[#94A3B8]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mizan-card rounded-3xl p-5 space-y-2.5">
                <p className="text-xs font-medium text-[#CBD5E1]">وحدات إضافية اختيارية (تظهر في «المزيد»)</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      hapticsService.selection();
                      setEnableWardrobe((v) => !v);
                    }}
                    className={`rounded-xl p-3 text-right transition-all ${
                      enableWardrobe
                        ? 'bg-[#2DD4BF]/15 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                        : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                    }`}
                  >
                    <p className="text-xs font-semibold">الخزانة الذكية</p>
                    <p className="text-[11px] text-[#8191A6] mt-0.5">
                      {enableWardrobe ? 'مفعّلة ✓' : 'مخفية للبساطة'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      hapticsService.selection();
                      setEnableGarage((v) => !v);
                    }}
                    className={`rounded-xl p-3 text-right transition-all ${
                      enableGarage
                        ? 'bg-[#E5B869]/15 border border-[#E5B869]/50 text-[#F8FAFC]'
                        : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                    }`}
                  >
                    <p className="text-xs font-semibold">الكراج الذكي</p>
                    <p className="text-[11px] text-[#8191A6] mt-0.5">
                      {enableGarage ? 'مفعّل ✓' : 'مخفي للبساطة'}
                    </p>
                  </button>
                </div>
              </div>
            </motion.section>
          )}

          {step === 6 && (
            <motion.section
              key="step-6"
              initial={{ opacity: 0, x: direction * -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col space-y-6 overflow-y-auto no-scrollbar py-2"
            >
              <div className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  التركيز ومقاومة التشتت
                </h1>
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  أخبرنا ما الذي يسرق وقتك أكثر لنجهز لك زر «إيقاف التشتت» بدقة.
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#CBD5E1]">أكبر مشتّت في يومك</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {DISTRACTION_OPTIONS.map((opt) => {
                    const active = mainDistraction === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setMainDistraction(opt.id);
                        }}
                        className={`min-h-[44px] rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                          active
                            ? 'bg-[#2DD4BF]/15 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                            : 'bg-[#131A22] border border-white/[0.06] text-[#94A3B8]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#CBD5E1]">مدة جلسة التركيز المفضلة</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {FOCUS_LENGTH_OPTIONS.map((opt) => {
                    const active = preferredFocusMinutes === opt.minutes;
                    return (
                      <button
                        key={opt.minutes}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setPreferredFocusMinutes(opt.minutes);
                        }}
                        className={`min-h-[40px] rounded-xl px-3 text-xs font-medium transition-all ${
                          active
                            ? 'bg-[#E5B869]/15 border border-[#E5B869]/50 text-[#F8FAFC]'
                            : 'bg-[#131A22] border border-white/[0.06] text-[#94A3B8]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Discreet Private Habit Toggle */}
              <div className="mizan-card rounded-3xl p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#F1F5F9]">
                      أواجه عادة أريد التحرر منها بهدوء
                    </p>
                    <p className="text-[11px] text-[#8191A6] mt-0.5">
                      خيار سري يساعدنا على تهيئة خطوات أخف وأكثر رحمة
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasQuietStruggle}
                    aria-label="أواجه عادة أريد التحرر منها بهدوء"
                    onClick={() => {
                      hapticsService.selection();
                      setHasQuietStruggle((prev) => !prev);
                    }}
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${
                      hasQuietStruggle ? 'bg-[#0F766E]' : 'bg-white/10'
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 rounded-full bg-[#F8FAFC] shadow transition-transform duration-200 mt-1 ${
                        hasQuietStruggle ? '-translate-x-6' : '-translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {hasQuietStruggle && (
                  <div className="pt-2 border-t border-white/[0.06] space-y-2">
                    <p className="text-[11px] text-[#94A3B8]">مدى تأثيرها على يومك حالياً</p>
                    <div className="grid grid-cols-3 gap-2">
                      {STRUGGLE_INTENSITY_OPTIONS.map((item) => {
                        const active = struggleIntensity === item.value;
                        return (
                          <button
                            key={item.value}
                            type="button"
                            onClick={() => {
                              hapticsService.selection();
                              setStruggleIntensity(item.value);
                            }}
                            className={`min-h-[38px] rounded-xl px-2 text-xs font-medium transition-all ${
                              active
                                ? 'bg-[#0F766E]/45 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                                : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-0.5 text-[11px] text-[#2DD4BF]">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>بياناتك محفوظة على جهازك فقط 100%</span>
                </div>
              </div>
            </motion.section>
          )}

          {step === 7 && (
            <motion.section
              key="step-7"
              initial={{ opacity: 0, x: direction * -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col space-y-6 overflow-y-auto no-scrollbar py-2"
            >
              <div className="space-y-1.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E5B869]/12 border border-[#E5B869]/25 text-[#E5B869]">
                  <Gift className="h-5 w-5" aria-hidden="true" />
                </div>
                <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  عاداتك المالية وأول هدف شراء
                </h1>
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  ميزان يربط مكافآتك بالتزامك اليومي وبميزانية مريحة.
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs text-[#94A3B8]">أسلوبك في الصرف</p>
                <div className="space-y-1.5">
                  {SPENDING_STYLE_OPTIONS.map((opt) => {
                    const active = spendingStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setSpendingStyle(opt.id);
                        }}
                        className={`w-full rounded-xl p-2.5 text-right transition-all ${
                          active
                            ? 'bg-[#2DD4BF]/12 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                            : 'bg-[#131A22] border border-white/[0.06] text-[#CBD5E1]'
                        }`}
                      >
                        <p className="text-xs font-semibold">{opt.label}</p>
                        <p className="text-[11px] text-[#94A3B8] mt-0.5">{opt.hint}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="mizan-starting-savings" className="block text-xs text-[#94A3B8]">
                  رصيدك المخصص حالياً ({preferredCurrency}) — اختياري
                </label>
                <input
                  id="mizan-starting-savings"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  placeholder="2400"
                  value={startingSavings}
                  onChange={(e) => setStartingSavings(e.target.value)}
                  className="w-full h-11 rounded-xl bg-[#131A22] border border-white/[0.08] px-3.5 text-sm text-[#F8FAFC] tabular-nums placeholder:text-[#8191A6] outline-none focus:border-[#2DD4BF]/50"
                />
              </div>

              {/* Currency Selector */}
              <div className="space-y-1.5">
                <p className="text-xs text-[#94A3B8]">العملة المفضلة</p>
                <div className="flex flex-wrap gap-2">
                  {CURRENCY_OPTIONS.map((curr) => {
                    const active = preferredCurrency === curr.code;
                    return (
                      <button
                        key={curr.code}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setPreferredCurrency(curr.code);
                        }}
                        className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-all ${
                          active
                            ? 'bg-[#2DD4BF]/18 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                            : 'bg-[#131A22] border border-white/[0.07] text-[#94A3B8]'
                        }`}
                      >
                        {curr.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Suggestion Buttons */}
              <div className="space-y-2">
                <p className="text-xs text-[#8191A6]">اقتراحات سريعة</p>
                <div className="flex flex-wrap gap-2">
                  {WISHLIST_PRESETS.map((preset) => {
                    const scaledPrice = scalePresetPrice(preset.price, preferredCurrency);
                    const active = wishlistName.trim() === preset.name;
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setWishlistName(preset.name);
                          setWishlistPrice(String(scaledPrice));
                        }}
                        className={`min-h-[40px] rounded-xl px-3 text-xs font-medium inline-flex items-center gap-1.5 transition-all active:scale-95 ${
                          active
                            ? 'bg-[#E5B869]/18 border border-[#E5B869]/55 text-[#F8FAFC]'
                            : 'bg-[#131A22] border border-white/[0.07] text-[#CBD5E1] hover:border-white/15'
                        }`}
                      >
                        <span>{preset.name}</span>
                        <span className="text-[11px] text-[#8191A6]">· {preset.tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Item Name & Price Inputs */}
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="mizan-wishlist-name"
                    className="block text-xs font-medium text-[#94A3B8]"
                  >
                    اسم الهدف أو الغرض
                  </label>
                  <input
                    id="mizan-wishlist-name"
                    type="text"
                    placeholder="مثلاً: كرياتين، عطر، ساعة..."
                    value={wishlistName}
                    onChange={(e) => setWishlistName(e.target.value)}
                    maxLength={48}
                    className="w-full h-13 rounded-2xl bg-[#131A22] border border-white/[0.08] px-4 text-base text-[#F8FAFC] placeholder:text-[#8191A6] outline-none focus:border-[#E5B869]/65 focus:ring-2 focus:ring-[#E5B869]/15 transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="mizan-wishlist-price"
                    className="block text-xs font-medium text-[#94A3B8]"
                  >
                    السعر التقريبي ({preferredCurrency})
                  </label>
                  <div className="relative">
                    <input
                      id="mizan-wishlist-price"
                      type="number"
                      inputMode="decimal"
                      min={1}
                      placeholder="150"
                      value={wishlistPrice}
                      onChange={(e) => setWishlistPrice(e.target.value)}
                      className="w-full h-13 rounded-2xl bg-[#131A22] border border-white/[0.08] ps-4 pe-16 text-base text-[#F8FAFC] tabular-nums placeholder:text-[#8191A6] outline-none focus:border-[#E5B869]/65 focus:ring-2 focus:ring-[#E5B869]/15 transition-all"
                    />
                    <span className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-xs font-medium text-[#8191A6]">
                      {preferredCurrency}
                    </span>
                  </div>
                </div>
              </div>
            </motion.section>
          )}

          {step === 8 && (
            <motion.section
              key="step-8"
              initial={{ opacity: 0, x: direction * -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col space-y-6 overflow-y-auto no-scrollbar py-2"
            >
              <div className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  اختر عادات البداية وراجع اختياراتك
                </h1>
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  اختر العادات اليومية البسيطة التي تناسبك، ثم تأكد من ملخص حسابك قبل البدء.
                </p>
              </div>

              <div className="space-y-1.5">
                {STARTER_HABIT_OPTIONS.map((habit) => {
                  const selected = starterHabits.includes(habit.id);
                  return (
                    <button
                      key={habit.id}
                      type="button"
                      onClick={() => {
                        hapticsService.selection();
                        setStarterHabits((prev) =>
                          prev.includes(habit.id)
                            ? prev.filter((id) => id !== habit.id)
                            : [...prev, habit.id]
                        );
                      }}
                      className={`w-full rounded-xl p-3 text-right flex items-center justify-between gap-2 transition-all ${
                        selected
                          ? 'bg-[#2DD4BF]/12 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                          : 'bg-[#131A22] border border-white/[0.06] text-[#CBD5E1]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">{habit.title}</p>
                        <p className="text-[11px] text-[#94A3B8] mt-0.5">{habit.hint}</p>
                      </div>
                      <div
                        className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                          selected ? 'bg-[#2DD4BF] border-[#2DD4BF] text-[#0B0F14]' : 'border-white/20'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mizan-card rounded-3xl p-5 space-y-2 text-xs">
                <p className="font-semibold text-[#E5B869]">ملخص إعدادك:</p>
                <div className="grid grid-cols-2 gap-2.5 text-[11px] text-[#CBD5E1]">
                  <span>الاسم: {name.trim() || 'صديقي'}</span>
                  <span>المدينة: {cityLocation.label}</span>
                  <span>الموسم: {selectedSeasonLabel}</span>
                  <span>القرآن: {quranDailyPages} صفحات/يوم</span>
                  <span>النوم: {typicalSleepHours} ساعات</span>
                  <span>التركيز: {preferredFocusMinutes} دقيقة</span>
                  <span>الهدف: {wishlistName.trim() || 'أمنية'}</span>
                  <span>العادات: {starterHabits.length} مختارة</span>
                </div>
              </div>
            </motion.section>
          )}

          {step === 9 && (
            <motion.section
              key="step-9"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center text-center py-4 overflow-y-auto no-scrollbar space-y-6"
            >
              <ClarityMirror
                clarity={calibrationClarity}
                size={200}
                interactive={false}
                showCenterValue
              />

              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
                  {calibrationReady ? 'ميزانك الشخصي جاهز الآن' : 'نضبط ميزانك الشخصي الآن...'}
                </h1>
                <p className="text-xs text-[#94A3B8]">
                  رتّبنا لك 3 مرتكزات يومية لتناسب إيقاعك دون إرهاق
                </p>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{
                  opacity: showEndowedReward ? 1 : 0,
                  y: showEndowedReward ? 0 : 12,
                }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="w-full mizan-card rounded-2xl px-4 py-3 flex items-center gap-3"
              >
                <Sparkles className="h-4.5 w-4.5 text-[#E5B869] shrink-0" aria-hidden="true" />
                <div className="text-right">
                  <p className="text-sm font-semibold text-[#E5B869] tabular-nums">
                    +{ENDOWED_START_POINTS} نقطة بداية
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    صفاء مبدئي {ENDOWED_START_CLARITY}% — بداية متزنة لا تبدأ من الصفر
                  </p>
                </div>
              </motion.div>

              {builtState && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{
                    opacity: calibrationReady ? 1 : 0,
                    y: calibrationReady ? 0 : 10,
                  }}
                  transition={{ duration: 0.35 }}
                  className="w-full mizan-card rounded-2xl p-4 text-right space-y-3 border border-[#2DD4BF]/20"
                >
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <span className="rounded-lg bg-white/[0.05] px-2 py-1 text-[#CBD5E1]">
                      📍 {cityLocation.label}
                    </span>
                    <span className="rounded-lg bg-white/[0.05] px-2 py-1 text-[#CBD5E1]">
                      🌙 {selectedSeasonLabel}
                    </span>
                    <span className="rounded-lg bg-white/[0.05] px-2 py-1 text-[#CBD5E1]">
                      ⚡ {selectedEnergyLabel} · {dailyMinutesBudget}د
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#F8FAFC]">
                      مرتكزات يومك الأولى ({builtState.anchors.length}):
                    </p>
                    {builtState.anchors.map((anchor, idx) => (
                      <div
                        key={anchor.id}
                        className="rounded-xl bg-[#0B0F14]/70 border border-white/[0.05] px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#F1F5F9] truncate">
                            {idx + 1}. {anchor.title}
                          </p>
                          <p className="text-[11px] text-[#8191A6] truncate">{anchor.subtitle}</p>
                        </div>
                        <span className="text-[11px] font-medium text-[#2DD4BF] shrink-0 tabular-nums">
                          {anchor.estimatedMinutes}د
                        </span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              <button
                type="button"
                onClick={handleQuickStartDefault}
                className="text-xs font-medium text-[#94A3B8] hover:text-[#2DD4BF] underline underline-offset-4 py-1 transition-colors"
              >
                تخطي الأسئلة والبدء فوراً بالإعداد الافتراضي
              </button>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Primary Thumb-Zone CTA Footer */}
      <footer className="pt-3 pb-2">
        {(step === 1 || step === 2 || step === 3 || step === 4 || step === 5 || step === 6 || step === 7) && (
          <button
            type="button"
            disabled={
              (step === 1 && !canContinueStep1) ||
              (step === 2 && !canContinueStep2) ||
              (step === 7 && !canContinueStep7)
            }
            onClick={goNext}
            className="w-full h-13 rounded-2xl bg-[#E5B869] text-[#0B0F14] font-semibold text-[15px] flex items-center justify-center gap-2 transition-all active:scale-[0.985] disabled:opacity-35 disabled:cursor-not-allowed shadow-[0_8px_28px_rgba(229,184,105,0.2)]"
          >
            <span>متابعة</span>
            <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        )}

        {step === 8 && (
          <button
            type="button"
            onClick={startCalibration}
            className="w-full h-13 rounded-2xl bg-[#E5B869] text-[#0B0F14] font-semibold text-[15px] flex items-center justify-center gap-2 transition-all active:scale-[0.985] shadow-[0_8px_28px_rgba(229,184,105,0.2)]"
          >
            <span>ضبط ميزاني الشخصي</span>
            <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        )}

        {step === 9 && (
          <div className="h-13 flex items-center justify-center">
            {calibrationReady && builtState ? (
              <button
                type="button"
                onClick={() => onComplete(builtState)}
                className="w-full h-13 rounded-2xl bg-[#2DD4BF] text-[#0B0F14] font-semibold text-[15px] flex items-center justify-center gap-2 transition-all active:scale-[0.985] shadow-[0_8px_28px_rgba(45,212,191,0.22)]"
              >
                <span>الدخول إلى يومي</span>
                <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            ) : (
              <span className="text-xs text-[#8191A6]">جارٍ تجهيز مرتكزاتك...</span>
            )}
          </div>
        )}
      </footer>
    </div>
  );
};
