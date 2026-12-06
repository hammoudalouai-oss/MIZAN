import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, Lock, Shield, Timer, Wind, X } from 'lucide-react';
import { formatCountdownDuration } from '../../engine/prayerEngine';
import { calculateWishlistProgress } from '../../engine/pointsEngine';
import { hapticsService } from '../../services/hapticsService';
import type { CovenantState, WishlistItem } from '../../types/mizan';

interface WaveBreakerOverlayProps {
  open: boolean;
  onClose: () => void;
  closestWishlist: WishlistItem | null;
  currentPoints: number;
  personalMessage: string;
  covenant: CovenantState;
  onStartCovenant: () => void;
  onCompleteCovenant: () => void;
}

const BREATH_PHASES = [
  { label: 'شهيق', seconds: 4, scale: 1.18 },
  { label: 'ثبات', seconds: 4, scale: 1.18 },
  { label: 'زفير', seconds: 6, scale: 0.86 },
];

export const WaveBreakerOverlay: React.FC<WaveBreakerOverlayProps> = ({
  open,
  onClose,
  closestWishlist,
  currentPoints,
  personalMessage,
  covenant,
  onStartCovenant,
  onCompleteCovenant,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [resetSecondsLeft, setResetSecondsLeft] = useState(30);
  const [covenantRemainingMs, setCovenantRemainingMs] = useState<number>(0);

  // Sync initial step if a 15-minute covenant is already active
  useEffect(() => {
    if (!open) return;
    if (covenant.active && covenant.endsAt) {
      setStep(3);
    } else {
      setStep(1);
      setResetSecondsLeft(30);
      setPhaseIndex(0);
    }
  }, [open, covenant.active, covenant.endsAt]);

  // Breathing rhythm (4s inhale -> 4s hold -> 6s exhale) + soft haptic pulses
  useEffect(() => {
    if (!open || step !== 1) return;

    const currentPhase = BREATH_PHASES[phaseIndex];
    const timer = setTimeout(() => {
      hapticsService.light();
      setPhaseIndex((prev) => (prev + 1) % BREATH_PHASES.length);
    }, currentPhase.seconds * 1000);

    return () => clearTimeout(timer);
  }, [open, step, phaseIndex]);

  // 30-second nervous system reset countdown
  useEffect(() => {
    if (!open || step !== 1) return;
    if (resetSecondsLeft <= 0) return;

    const interval = setInterval(() => {
      setResetSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(interval);
  }, [open, step, resetSecondsLeft]);

  // 15-minute Covenant persistent live timer
  useEffect(() => {
    if (!open || !covenant.active || !covenant.endsAt) {
      setCovenantRemainingMs(0);
      return;
    }

    const updateTimer = () => {
      const diff = new Date(covenant.endsAt as string).getTime() - Date.now();
      setCovenantRemainingMs(Math.max(0, diff));
    };

    updateTimer();
    const interval = setInterval(updateTimer, 500);
    return () => clearInterval(interval);
  }, [open, covenant.active, covenant.endsAt]);

  const breathPhase = BREATH_PHASES[phaseIndex];
  const wishlistSummary = closestWishlist
    ? calculateWishlistProgress(currentPoints, closestWishlist.targetPoints)
    : null;
  const covenantFinished = covenant.active && covenantRemainingMs === 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="كاسر الموجة — 90 ثانية"
          initial={{ opacity: 0, scale: 0.92, borderRadius: '28px' }}
          animate={{ opacity: 1, scale: 1, borderRadius: '0px' }}
          exit={{ opacity: 0, scale: 0.92, borderRadius: '28px' }}
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          style={{ transformOrigin: 'top left' }}
          className="fixed inset-0 z-50 flex justify-center bg-[#061817] overflow-hidden"
        >
      <div className="relative w-full max-w-[430px] min-h-[100dvh] flex flex-col justify-between px-5 pt-safe pb-safe bg-gradient-to-b from-[#0B2D2B] via-[#0F766E]/35 to-[#091518] overflow-y-auto no-scrollbar">
        {/* Top Bar */}
        <header className="flex items-center justify-between pt-2 pb-4">
          <div className="flex items-center gap-2 text-[#2DD4BF]">
            <Shield className="h-4.5 w-4.5" aria-hidden="true" />
            <span className="text-sm font-semibold text-[#F8FAFC]">كاسر الموجة</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[#94A3B8] tabular-nums">{step} / 3</span>
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                onClose();
              }}
              aria-label="إغلاق كاسر الموجة"
              className="h-10 w-10 flex items-center justify-center rounded-xl bg-white/[0.06] text-[#CBD5E1] hover:bg-white/[0.12] active:scale-95 transition-all"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Step Content */}
        <main className="flex-1 flex flex-col justify-center py-4">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.section
                key="wb-step-1"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                className="flex flex-col items-center text-center space-y-6"
              >
                <div className="space-y-1">
                  <p className="text-xs text-[#2DD4BF] font-medium">
                    تهدئة الجهاز العصبي · {resetSecondsLeft} ثانية
                  </p>
                  <h2 className="text-xl font-semibold text-[#F8FAFC]">
                    تنفّس مع الموجة حتى تهدأ
                  </h2>
                </div>

                {/* Breathing Orb */}
                <div className="relative flex h-48 w-48 items-center justify-center">
                  <div
                    style={{ transform: `scale(${breathPhase.scale})` }}
                    className="absolute inset-4 rounded-full bg-[#2DD4BF]/20 border border-[#2DD4BF]/35 transition-transform duration-[3800ms] ease-in-out"
                  />
                  <div
                    style={{ transform: `scale(${breathPhase.scale})` }}
                    className="relative flex h-32 w-32 flex-col items-center justify-center rounded-full bg-[#072624] border border-[#2DD4BF]/55 shadow-[0_0_45px_rgba(45,212,191,0.3)] transition-transform duration-[3800ms] ease-in-out"
                  >
                    <Wind className="h-6 w-6 text-[#2DD4BF]" aria-hidden="true" />
                    <span className="mt-1.5 text-base font-semibold text-[#F8FAFC]">
                      {breathPhase.label}
                    </span>
                    <span className="text-[11px] text-[#94A3B8] tabular-nums">
                      {breathPhase.seconds} ثوانٍ
                    </span>
                  </div>
                </div>

                {/* Immediate Physical Command Card */}
                <div className="w-full rounded-3xl bg-[#0B0F14]/75 border border-[#2DD4BF]/25 p-5 text-right space-y-2">
                  <p className="text-xs font-medium text-[#2DD4BF]">خطوة جسدية فورية الآن</p>
                  <p className="text-[15px] leading-relaxed font-medium text-[#F8FAFC]">
                    ضع الهاتف على الطاولة الآن، اغسل وجهك بماء بارد أو قم بـ 15 ضغطاً.
                  </p>
                </div>
              </motion.section>
            )}

            {step === 2 && (
              <motion.section
                key="wb-step-2"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                className="space-y-5"
              >
                <div className="space-y-1 text-center">
                  <p className="text-xs text-[#2DD4BF] font-medium">المرآة الشخصية</p>
                  <h2 className="text-xl font-semibold text-[#F8FAFC]">
                    تذكّر ما تبنيه بصبرك
                  </h2>
                </div>

                {/* Personal Message from Vault */}
                <div className="rounded-3xl bg-[#0B0F14]/80 border border-white/[0.08] p-5 space-y-2.5">
                  <p className="text-xs font-medium text-[#E5B869]">
                    رسالتي لنفسي في لحظة الصفاء
                  </p>
                  <p className="text-[15px] leading-relaxed text-[#F8FAFC]">
                    «{personalMessage}»
                  </p>
                </div>

                {/* Closest Locked Wishlist Item */}
                {closestWishlist && wishlistSummary && (
                  <div className="rounded-3xl bg-[#0B0F14]/80 border border-[#2DD4BF]/25 p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-[#94A3B8]">أقرب أمنية تعمل لها</p>
                        <p className="text-base font-semibold text-[#F8FAFC] mt-0.5">
                          {closestWishlist.name}
                        </p>
                      </div>
                      <Lock className="h-5 w-5 text-[#E5B869]" aria-hidden="true" />
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        style={{ width: `${wishlistSummary.progressPercent}%` }}
                        className="h-full rounded-full bg-gradient-to-l from-[#E5B869] to-[#2DD4BF]"
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#CBD5E1] tabular-nums">
                      <span>
                        {wishlistSummary.isUnlocked
                          ? 'هدفك متاح للفتح!'
                          : `باقي ${wishlistSummary.remainingPoints} نقطة فقط`}
                      </span>
                      <span className="text-[#E5B869]">
                        {wishlistSummary.currentPoints} / {wishlistSummary.targetPoints}
                      </span>
                    </div>
                  </div>
                )}
              </motion.section>
            )}

            {step === 3 && (
              <motion.section
                key="wb-step-3"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                className="flex flex-col items-center text-center space-y-6"
              >
                <div className="space-y-1.5 max-w-[300px]">
                  <p className="text-xs text-[#2DD4BF] font-medium">ميثاق الـ 15 دقيقة</p>
                  <h2 className="text-xl font-semibold text-[#F8FAFC] text-balance">
                    لا تعدني بالأبد.. اصمد 15 دقيقة فقط الآن
                  </h2>
                </div>

                <div className="flex h-44 w-44 flex-col items-center justify-center rounded-full bg-[#0B0F14]/85 border-2 border-[#2DD4BF]/45 shadow-[0_0_50px_rgba(45,212,191,0.2)]">
                  <Timer className="h-6 w-6 text-[#2DD4BF] mb-2" aria-hidden="true" />
                  <span className="text-3xl font-semibold text-[#F8FAFC] tabular-nums dir-ltr">
                    {covenant.active ? formatCountdownDuration(covenantRemainingMs) : '15:00'}
                  </span>
                  <span className="text-[11px] text-[#94A3B8] mt-1">
                    {covenantFinished
                      ? 'اكتمل الميثاق!'
                      : covenant.active
                        ? 'ميثاقك جارٍ بثبات'
                        : '+50 نقطة ثبات · +10% صفاء'}
                  </span>
                </div>

                {!covenant.active ? (
                  <button
                    type="button"
                    onClick={() => {
                      hapticsService.medium();
                      onStartCovenant();
                    }}
                    className="w-full h-13 rounded-2xl bg-[#2DD4BF] text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 active:scale-95 transition-all"
                  >
                    <span>ابدأ ميثاق الـ 15 دقيقة الآن</span>
                  </button>
                ) : covenantFinished ? (
                  <button
                    type="button"
                    onClick={() => {
                      hapticsService.success();
                      onCompleteCovenant();
                      onClose();
                    }}
                    className="w-full h-13 rounded-2xl bg-[#E5B869] text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 active:scale-95 transition-all"
                  >
                    <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
                    <span>إتمام الميثاق (+50 نقطة · +10% صفاء)</span>
                  </button>
                ) : (
                  <p className="text-xs leading-relaxed text-[#CBD5E1] max-w-[290px]">
                    يمكنك إغلاق هذه الشاشة والعودة ليومك؛ المؤقت محفوظ وسيظل يعمل في الخلفية.
                  </p>
                )}
              </motion.section>
            )}
          </AnimatePresence>
        </main>

        {/* Bottom Step Controls */}
        <footer className="pt-4 pb-2 flex items-center gap-2.5">
          {step > 1 && (
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                setStep((prev) => (prev === 3 ? 2 : 1));
              }}
              className="h-12 px-4 rounded-2xl bg-white/[0.08] text-xs font-medium text-[#F8FAFC] active:scale-95 transition-all"
            >
              السابق
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                setStep((prev) => (prev === 1 ? 2 : 3));
              }}
              className="flex-1 h-12 rounded-2xl bg-[#E5B869] text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 active:scale-95 transition-all"
            >
              <span>{step === 1 ? 'الانتقال إلى المرآة الشخصية' : 'الانتقال إلى ميثاق الـ 15 دقيقة'}</span>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-12 rounded-2xl bg-white/[0.08] text-[#F8FAFC] font-medium text-sm active:scale-95 transition-all"
            >
              العودة إلى الشاشة الرئيسية
            </button>
          )}
        </footer>
      </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
