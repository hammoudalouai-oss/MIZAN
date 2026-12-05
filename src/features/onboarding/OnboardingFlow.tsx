import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Compass,
  Dumbbell,
  Gift,
  Lock,
  LogIn,
  Moon,
  Shield,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { ClarityMirror } from '../../components/ClarityMirror';
import { buildInitialStateFromOnboarding } from '../../engine/onboardingClassifier';
import { ENDOWED_START_CLARITY, ENDOWED_START_POINTS } from '../../engine/pointsEngine';
import { hapticsService } from '../../services/hapticsService';
import type {
  MizanState,
  PrayerBaseline,
  PrimaryDrive,
  SleepQuality,
  StruggleIntensity,
} from '../../types/mizan';
import {
  PRAYER_BASELINE_OPTIONS,
  PRIMARY_DRIVE_OPTIONS,
  SLEEP_QUALITY_OPTIONS,
  STRUGGLE_INTENSITY_OPTIONS,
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

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  onComplete,
  onGoogleQuickSignIn,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleFeedback, setGoogleFeedback] = useState<string | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [primaryDrives, setPrimaryDrives] = useState<PrimaryDrive[]>([]);
  const [prayerBaseline, setPrayerBaseline] = useState<PrayerBaseline>(2);
  const [sleepQuality, setSleepQuality] = useState<SleepQuality>(2);
  const [hasQuietStruggle, setHasQuietStruggle] = useState(false);
  const [struggleIntensity, setStruggleIntensity] = useState<StruggleIntensity>(2);
  const [wishlistName, setWishlistName] = useState('');
  const [wishlistPrice, setWishlistPrice] = useState('');

  // Step 5 Calibration Animation State
  const [calibrationClarity, setCalibrationClarity] = useState(0);
  const [showEndowedReward, setShowEndowedReward] = useState(false);
  const [calibrationReady, setCalibrationReady] = useState(false);
  const [builtState, setBuiltState] = useState<MizanState | null>(null);

  const goNext = () => {
    hapticsService.selection();
    setDirection(1);
    setStep((prev) => (prev < 5 ? ((prev + 1) as 1 | 2 | 3 | 4 | 5) : prev));
  };

  const goBack = () => {
    hapticsService.selection();
    setDirection(-1);
    setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4 | 5) : prev));
  };

  const toggleDrive = (driveId: PrimaryDrive) => {
    hapticsService.selection();
    setPrimaryDrives((prev) =>
      prev.includes(driveId) ? prev.filter((item) => item !== driveId) : [...prev, driveId]
    );
  };

  const startCalibration = () => {
    hapticsService.medium();
    const numericPrice = Number.parseFloat(wishlistPrice);
    const state = buildInitialStateFromOnboarding({
      name: name.trim(),
      primaryDrives,
      prayerBaseline,
      struggleIntensity: hasQuietStruggle ? struggleIntensity : 0,
      sleepQuality,
      firstWishlistItem: {
        name: wishlistName.trim(),
        price: Number.isFinite(numericPrice) && numericPrice > 0 ? numericPrice : 150,
        currency: 'ر.س',
      },
    });

    setBuiltState(state);
    setCalibrationClarity(0);
    setShowEndowedReward(false);
    setCalibrationReady(false);
    setDirection(1);
    setStep(5);
  };

  // 2.5-second animated calibration sequence for Step 5
  useEffect(() => {
    if (step !== 5 || !builtState) return;

    const t1 = setTimeout(() => {
      setCalibrationClarity(ENDOWED_START_CLARITY);
    }, 350);

    const t2 = setTimeout(() => {
      setShowEndowedReward(true);
      hapticsService.success();
    }, 1150);

    const t3 = setTimeout(() => {
      setCalibrationReady(true);
    }, 2150);

    const t4 = setTimeout(() => {
      onComplete(builtState);
    }, 2650);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [step, builtState, onComplete]);

  const canContinueStep1 = name.trim().length >= 1;
  const canContinueStep2 = primaryDrives.length >= 1;
  const canContinueStep4 = wishlistName.trim().length >= 1 && Number(wishlistPrice) > 0;

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-[#0B0F14] px-5 pt-safe pb-safe">
      {/* Top Progress Bar & Navigation */}
      <header className="pt-2 pb-4">
        <div className="flex items-center justify-between gap-3 h-10">
          {step > 1 && step < 5 ? (
            <button
              type="button"
              onClick={goBack}
              aria-label="الخطوة السابقة"
              className="flex h-11 w-11 -mr-2 items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04] active:scale-95 transition-all"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          ) : (
            <div className="h-11 w-11" aria-hidden="true" />
          )}

          <div className="flex-1 flex items-center justify-center gap-1.5 max-w-[200px]">
            {[1, 2, 3, 4, 5].map((index) => {
              const isActive = index === step;
              const isCompleted = index < step;
              return (
                <div
                  key={index}
                  className={`h-1 rounded-full transition-all duration-300 ${
                    isActive
                      ? 'flex-[1.6] bg-[#E5B869]'
                      : isCompleted
                        ? 'flex-1 bg-[#2DD4BF]/80'
                        : 'flex-1 bg-white/10'
                  }`}
                />
              );
            })}
          </div>

          <span className="text-xs font-medium text-[#64748B] tabular-nums w-11 text-left">
            {step}/5
          </span>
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
              className="flex flex-col items-center text-center"
            >
              <ClarityMirror clarity={36} size={220} interactive />

              <div className="mt-4 space-y-2.5 max-w-[330px]">
                <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  مرحباً بك في ميزان
                </h1>
                <p className="text-[15px] leading-relaxed text-[#94A3B8]">
                  نظام هادئ لترتيب حياتك، طاقتك، وأهدافك
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (canContinueStep1) goNext();
                }}
                className="mt-8 w-full space-y-3 text-right"
              >
                <label
                  htmlFor="mizan-first-name"
                  className="block text-xs font-medium text-[#94A3B8] pr-1"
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
                  className="w-full h-14 rounded-2xl bg-[#131A22] border border-white/[0.08] px-4 text-base text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#2DD4BF]/70 focus:ring-2 focus:ring-[#2DD4BF]/20 transition-all"
                />
              </form>

              {onGoogleQuickSignIn && (
                <div className="mt-4 w-full space-y-2">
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
                          setGoogleFeedback('تم ربط حساب Google — أدخل اسمك أو اضغط التالي للمتابعة.');
                        }
                      } catch (err) {
                        setGoogleFeedback(
                          err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google.'
                        );
                      } finally {
                        setGoogleBusy(false);
                      }
                    }}
                    className="w-full min-h-[46px] rounded-2xl bg-[#131A22] border border-white/[0.08] hover:border-[#2DD4BF]/40 px-4 text-xs font-medium text-[#CBD5E1] flex items-center justify-center gap-2 transition-all active:scale-[0.985] disabled:opacity-50"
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
            </motion.section>
          )}

          {step === 2 && (
            <motion.section
              key="step-2"
              initial={{ opacity: 0, x: direction * -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col"
            >
              <div className="mb-6 space-y-1.5">
                <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  ما الذي ترغب في ترتيبه الآن؟
                </h1>
                <p className="text-sm text-[#94A3B8]">
                  اختر ما يناسب مرحلتك الحالية — يمكنك تعديلها لاحقاً
                </p>
              </div>

              <div className="space-y-2.5">
                {PRIMARY_DRIVE_OPTIONS.map((option) => {
                  const selected = primaryDrives.includes(option.id);
                  const Icon = DRIVE_ICONS[option.id];
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => toggleDrive(option.id)}
                      aria-pressed={selected}
                      className={`w-full min-h-[64px] rounded-2xl px-4 py-3.5 text-right flex items-center justify-between gap-3 transition-all active:scale-[0.985] ${
                        selected
                          ? 'bg-[#2DD4BF]/[0.11] border border-[#2DD4BF]/50'
                          : 'mizan-card hover:border-white/[0.12]'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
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
                          <p className="text-[15px] font-medium text-[#F8FAFC] truncate">
                            {option.label}
                          </p>
                          <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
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
            </motion.section>
          )}

          {step === 3 && (
            <motion.section
              key="step-3"
              initial={{ opacity: 0, x: direction * -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col space-y-5 overflow-y-auto no-scrollbar py-1"
            >
              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  نقطة بدايتك الحالية — بصدق وهدوء
                </h1>
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  لا أحكام ولا تقييم هنا؛ نستخدم إجاباتك فقط لتخفيف الحمل وبناء خطوات تناسب واقعك.
                </p>
              </div>

              {/* Prayer Baseline Selector */}
              <div className="space-y-2">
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
                        className={`w-full min-h-[44px] rounded-xl px-3.5 py-2.5 text-right text-sm flex items-center justify-between transition-all ${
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

              {/* Sleep Quality Selector */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#CBD5E1]">جودة نومك مؤخراً</p>
                <div className="grid grid-cols-2 gap-2">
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
                        className={`min-h-[44px] rounded-xl px-3 py-2.5 text-xs font-medium text-center transition-all ${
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

              {/* Discreet Private Habit Toggle */}
              <div className="mizan-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#F1F5F9]">
                      أواجه عادة أريد التحرر منها بهدوء
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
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
                    <p className="text-xs text-[#94A3B8]">مدى تأثيرها على يومك حالياً</p>
                    <div className="grid grid-cols-3 gap-1.5">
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
                            className={`min-h-[40px] rounded-xl px-2 text-xs font-medium transition-all ${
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

                <div className="flex items-center gap-2 pt-1 text-xs text-[#2DD4BF]">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>بياناتك محفوظة على جهازك فقط 100%</span>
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
              className="flex flex-col space-y-6"
            >
              <div className="space-y-2">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E5B869]/12 border border-[#E5B869]/25 text-[#E5B869]">
                  <Gift className="h-5 w-5" aria-hidden="true" />
                </div>
                <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
                  أضف أول أمنية تريد فتحها
                </h1>
                <p className="text-sm leading-relaxed text-[#94A3B8]">
                  ميزان سيساعدك تفتح هذا الهدف بالتزامك وبميزانية مرتاحة
                </p>
              </div>

              {/* Quick Suggestion Buttons */}
              <div className="space-y-2">
                <p className="text-xs text-[#64748B]">اقتراحات سريعة</p>
                <div className="flex flex-wrap gap-2">
                  {WISHLIST_PRESETS.map((preset) => {
                    const active = wishlistName.trim() === preset.name;
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setWishlistName(preset.name);
                          setWishlistPrice(String(preset.price));
                        }}
                        className={`min-h-[40px] rounded-xl px-3.5 text-xs font-medium transition-all active:scale-95 ${
                          active
                            ? 'bg-[#E5B869]/18 border border-[#E5B869]/55 text-[#F8FAFC]'
                            : 'bg-[#131A22] border border-white/[0.07] text-[#CBD5E1] hover:border-white/15'
                        }`}
                      >
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Item Name & Price Inputs */}
              <div className="space-y-4">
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
                    className="w-full h-14 rounded-2xl bg-[#131A22] border border-white/[0.08] px-4 text-base text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#E5B869]/65 focus:ring-2 focus:ring-[#E5B869]/15 transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="mizan-wishlist-price"
                    className="block text-xs font-medium text-[#94A3B8]"
                  >
                    السعر التقريبي (ر.س)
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
                      className="w-full h-14 rounded-2xl bg-[#131A22] border border-white/[0.08] pr-4 pl-14 text-base text-[#F8FAFC] tabular-nums placeholder:text-[#64748B] outline-none focus:border-[#E5B869]/65 focus:ring-2 focus:ring-[#E5B869]/15 transition-all"
                    />
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xs font-medium text-[#64748B]">
                      ر.س
                    </span>
                  </div>
                </div>
              </div>
            </motion.section>
          )}

          {step === 5 && (
            <motion.section
              key="step-5"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center text-center py-6"
            >
              <ClarityMirror
                clarity={calibrationClarity}
                size={252}
                interactive={false}
                showCenterValue
              />

              <div className="mt-6 space-y-2">
                <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
                  {calibrationReady ? 'ميزانك الشخصي جاهز الآن' : 'نضبط ميزانك الشخصي الآن...'}
                </h1>
                <p className="text-sm text-[#94A3B8]">
                  نرتّب خطواتك الأولى بهدوء لتناسب إيقاع يومك
                </p>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{
                  opacity: showEndowedReward ? 1 : 0,
                  y: showEndowedReward ? 0 : 12,
                }}
                transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                className="mt-7 mizan-card rounded-2xl px-5 py-3.5 flex items-center gap-3"
              >
                <Sparkles className="h-4.5 w-4.5 text-[#E5B869] shrink-0" aria-hidden="true" />
                <div className="text-right">
                  <p className="text-sm font-semibold text-[#E5B869] tabular-nums">
                    +{ENDOWED_START_POINTS} نقطة بداية
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    صفاء مبدئي {ENDOWED_START_CLARITY}% — بداية متزنة لا تبدأ من الصفر
                  </p>
                </div>
              </motion.div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Primary Thumb-Zone CTA Footer */}
      <footer className="pt-4 pb-2">
        {step === 1 && (
          <button
            type="button"
            disabled={!canContinueStep1}
            onClick={goNext}
            className="w-full h-13 rounded-2xl bg-[#E5B869] text-[#0B0F14] font-semibold text-[15px] flex items-center justify-center gap-2 transition-all active:scale-[0.985] disabled:opacity-35 disabled:cursor-not-allowed shadow-[0_8px_28px_rgba(229,184,105,0.2)]"
          >
            <span>متابعة</span>
            <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        )}

        {step === 2 && (
          <button
            type="button"
            disabled={!canContinueStep2}
            onClick={goNext}
            className="w-full h-13 rounded-2xl bg-[#E5B869] text-[#0B0F14] font-semibold text-[15px] flex items-center justify-center gap-2 transition-all active:scale-[0.985] disabled:opacity-35 disabled:cursor-not-allowed shadow-[0_8px_28px_rgba(229,184,105,0.2)]"
          >
            <span>متابعة</span>
            <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        )}

        {step === 3 && (
          <button
            type="button"
            onClick={goNext}
            className="w-full h-13 rounded-2xl bg-[#E5B869] text-[#0B0F14] font-semibold text-[15px] flex items-center justify-center gap-2 transition-all active:scale-[0.985] shadow-[0_8px_28px_rgba(229,184,105,0.2)]"
          >
            <span>متابعة</span>
            <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        )}

        {step === 4 && (
          <button
            type="button"
            disabled={!canContinueStep4}
            onClick={startCalibration}
            className="w-full h-13 rounded-2xl bg-[#E5B869] text-[#0B0F14] font-semibold text-[15px] flex items-center justify-center gap-2 transition-all active:scale-[0.985] disabled:opacity-35 disabled:cursor-not-allowed shadow-[0_8px_28px_rgba(229,184,105,0.2)]"
          >
            <span>ضبط ميزاني الشخصي</span>
            <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        )}

        {step === 5 && (
          <div className="h-13 flex items-center justify-center">
            {calibrationReady && builtState ? (
              <button
                type="button"
                onClick={() => onComplete(builtState)}
                className="w-full h-13 rounded-2xl bg-[#2DD4BF] text-[#0B0F14] font-semibold text-[15px] flex items-center justify-center gap-2 transition-all active:scale-[0.985]"
              >
                <span>الدخول إلى يومي</span>
                <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            ) : (
              <span className="text-xs text-[#64748B]">لحظات قليلة...</span>
            )}
          </div>
        )}
      </footer>
    </div>
  );
};
