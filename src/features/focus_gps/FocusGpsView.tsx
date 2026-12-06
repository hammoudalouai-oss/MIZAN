import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BellRing,
  CheckCircle2,
  Compass,
  Edit3,
  Flame,
  Play,
  ShieldAlert,
  Timer,
  X,
} from 'lucide-react';
import {
  FOCUS_DELIVERABLE_PRESETS,
  adjustDailyFocusCap,
  checkAdhanOverlapInFocusWindow,
} from '../../engine/focusEngine';
import { formatCountdownDuration } from '../../engine/prayerEngine';
import { buildSmartSaveOffer, type SmartSaveOffer } from '../../engine/goalProximityEngine';
import { hapticsService } from '../../services/hapticsService';
import { notificationService } from '../../services/notificationService';
import { isoToLocalDateKey, localDateKey } from '../../utils/dateKey';
import type {
  DailySleepLog,
  FocusState,
  GoalPyramid,
  LifeEvent,
  PrayerLocation,
} from '../../types/mizan';

interface FocusGpsViewProps {
  focus: FocusState;
  sleepLogs: DailySleepLog[];
  lifeEvents: LifeEvent[];
  location: PrayerLocation;
  onUpdatePyramid: (pyramid: GoalPyramid) => void;
  onStartFocusBlock: () => void;
  onCancelFocusBlock: () => void;
  onSubmitDeliverable: (deliverable: string) => void;
}

const PYRAMID_LEVELS: Array<{
  key: keyof GoalPyramid;
  label: string;
  horizon: string;
}> = [
  { key: 'tenYear', label: 'رؤية 10 سنوات', horizon: 'الأفق البعيد' },
  { key: 'oneYear', label: 'هدف السنة', horizon: '١٢ شهراً' },
  { key: 'quarter', label: 'هدف الربع', horizon: '٣ أشهر' },
  { key: 'month', label: 'هدف الشهر', horizon: '٣٠ يوماً' },
  { key: 'week', label: 'هدف الأسبوع (لبنة اليوم)', horizon: '٧ أيام' },
];

export const FocusGpsView: React.FC<FocusGpsViewProps> = ({
  focus,
  sleepLogs,
  lifeEvents,
  location,
  onUpdatePyramid,
  onStartFocusBlock,
  onCancelFocusBlock,
  onSubmitDeliverable,
}) => {
  const [remainingMs, setRemainingMs] = useState(0);
  const [deliverableText, setDeliverableText] = useState('');
  const [editingPyramid, setEditingPyramid] = useState(false);
  const [pyramidDraft, setPyramidDraft] = useState<GoalPyramid>(focus.pyramid);
  const [smartSaveOffer, setSmartSaveOffer] = useState<SmartSaveOffer | null>(null);
  const [selectedIntensityTier, setSelectedIntensityTier] = useState<'light' | 'balanced' | 'marathon'>('balanced');
  const [notifPerm, setNotifPerm] = useState(() => notificationService.getPermission());

  useEffect(() => {
    if (!focus.activeSession.active || !focus.activeSession.endsAt) {
      setRemainingMs(0);
      return;
    }

    const tick = () => {
      const diff =
        new Date(focus.activeSession.endsAt as string).getTime() - Date.now();
      setRemainingMs(Math.max(0, diff));
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [focus.activeSession.active, focus.activeSession.endsAt]);

  const todayKey = localDateKey();
  const latestSleep =
    sleepLogs.find((s) => s.dateKey === todayKey)?.hours ??
    [...sleepLogs].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))[0]?.hours ??
    7;

  const burnoutGuard = adjustDailyFocusCap(latestSleep, lifeEvents);
  const adhanOverlap = checkAdhanOverlapInFocusWindow(location, 50);

  const completedTodayCount = focus.completedBlocks.filter(
    (b) => isoToLocalDateKey(b.completedAt) === todayKey
  ).length;

  const timerFinished =
    focus.activeSession.active &&
    (focus.activeSession.awaitingDeliverable || remainingMs === 0);

  const handleSavePyramid = (e: React.FormEvent) => {
    e.preventDefault();
    hapticsService.light();
    onUpdatePyramid(pyramidDraft);
    setEditingPyramid(false);
  };

  return (
    <div className="space-y-5 pb-4">
      {/* Burnout Guard Adaptive Cap Banner */}
      <section className="mizan-card rounded-3xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F8FAFC]">حارس الطاقة اليومي</h2>
          </div>
          <span className="text-xs font-semibold text-[#2DD4BF] tabular-nums">
            {completedTodayCount} / {burnoutGuard.recommendedCap} كتل اليوم
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div
            style={{
              width: `${Math.min(
                100,
                Math.round((completedTodayCount / burnoutGuard.recommendedCap) * 100)
              )}%`,
            }}
            className="h-full rounded-full bg-gradient-to-l from-[#E5B869] to-[#2DD4BF] transition-all duration-500"
          />
        </div>

        {burnoutGuard.isReduced && burnoutGuard.reasonMessage && (
          <div className="flex items-start gap-2 rounded-xl bg-[#D97706]/12 border border-[#D97706]/30 px-3 py-2 text-xs text-[#F5D594]">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-[#F59E0B]" aria-hidden="true" />
            <p className="leading-relaxed">{burnoutGuard.reasonMessage}</p>
          </div>
        )}
      </section>

      {/* Proof-of-Work 50-Min Focus Timer Card */}
      <motion.section
        layoutId="domain-card-focus"
        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
        className="mizan-card rounded-3xl p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-[#2DD4BF] font-medium">لبنة اليوم (50 دقيقة)</p>
            <h3 className="text-sm font-semibold text-[#F8FAFC] mt-0.5 leading-snug">
              {focus.pyramid.week}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {notifPerm === 'default' && (
              <button
                type="button"
                onClick={async () => {
                  hapticsService.selection();
                  const next = await notificationService.requestPermission();
                  setNotifPerm(next);
                }}
                className="min-h-[44px] px-3 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[11px] text-[#CBD5E1] hover:border-[#2DD4BF]/40 whitespace-nowrap"
              >
                تفعيل تنبيه الانتهاء
              </button>
            )}
            <Timer className="h-5 w-5 text-[#E5B869] shrink-0" aria-hidden="true" />
          </div>
        </div>

        {/* Prayer-Aware Adhan Overlap Notice */}
        {adhanOverlap.overlaps && !timerFinished && (
          <div className="rounded-2xl bg-[#E5B869]/10 border border-[#E5B869]/30 px-3.5 py-2.5 flex items-start gap-2.5">
            <BellRing className="h-4 w-4 text-[#E5B869] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-[#F5D594]">
              تنبيه: أذان {adhanOverlap.nextPrayerLabel} يحين خلال{' '}
              <span className="tabular-nums font-semibold">
                {adhanOverlap.minutesUntilAdhan}
              </span>{' '}
              دقيقة ({adhanOverlap.adhanClock}). يمكنك التوقف للصلاة ثم المواصلة بسلام.
            </p>
          </div>
        )}

        {/* Active Timer / Deliverable Check / Idle State */}
        {!focus.activeSession.active ? (
          <div className="flex flex-col items-center py-3 space-y-4">
            {/* #7 Real Attention Scarcity Budget */}
            <div className="w-full rounded-xl bg-[#0B0F14]/70 border border-white/[0.06] px-3.5 py-2 flex items-center justify-between text-[11px] text-[#94A3B8] tabular-nums">
              <span>ميزانية طاقتك المتبقية اليوم:</span>
              <strong className="text-[#E5B869]">
                {Math.max(0, burnoutGuard.recommendedCap - completedTodayCount)} / {burnoutGuard.recommendedCap} جلسات
              </strong>
            </div>

            {/* #8 Honest Decoy Selector */}
            <div className="w-full grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'light', label: 'خفيف', mins: '15 د', hint: 'بداية سريعة' },
                  { id: 'balanced', label: 'متوازن (موصى به)', mins: '50 د', hint: 'الأنسب يومياً' },
                  { id: 'marathon', label: 'مكثّف', mins: '90 د', hint: 'مجهود شاق' },
                ] as const
              ).map((opt) => {
                const active = selectedIntensityTier === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      hapticsService.selection();
                      setSelectedIntensityTier(opt.id);
                    }}
                    className={`rounded-2xl p-2.5 text-center transition-all ${
                      active
                        ? 'bg-[#E5B869]/15 border border-[#E5B869]/55 text-[#F8FAFC]'
                        : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                    }`}
                  >
                    <p className="text-[11px] font-semibold truncate">{opt.label}</p>
                    <p className="text-xs font-bold text-[#E5B869] mt-0.5 tabular-nums">{opt.mins}</p>
                    <p className="text-[11px] text-[#8191A6] truncate">{opt.hint}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex h-36 w-36 flex-col items-center justify-center rounded-full bg-[#0B0F14] border border-white/[0.1]">
              <span className="text-3xl font-semibold text-[#F8FAFC] tabular-nums dir-ltr">
                {selectedIntensityTier === 'light' ? '15:00' : selectedIntensityTier === 'marathon' ? '90:00' : '50:00'}
              </span>
              <span className="text-[11px] text-[#94A3B8] mt-1">+45 نقطة · +7% صفاء</span>
            </div>

            <button
              type="button"
              onClick={() => {
                hapticsService.medium();
                onStartFocusBlock();
              }}
              className="w-full min-h-[52px] rounded-2xl bg-[#2DD4BF] text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.985] transition-all shadow-[0_8px_24px_rgba(45,212,191,0.22)]"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>
                ابدأ كتلة التركيز العميق (
                {selectedIntensityTier === 'light'
                  ? '15 دقيقة'
                  : selectedIntensityTier === 'marathon'
                  ? '90 دقيقة'
                  : '50 دقيقة'}
                )
              </span>
            </button>
          </div>
        ) : !timerFinished ? (
          <div className="flex flex-col items-center py-3 space-y-4">
            <div className="flex h-40 w-40 flex-col items-center justify-center rounded-full bg-[#0B0F14] border-2 border-[#2DD4BF]/50 shadow-[0_0_36px_rgba(45,212,191,0.16)]">
              <span className="text-3xl font-semibold text-[#F8FAFC] tabular-nums dir-ltr">
                {formatCountdownDuration(remainingMs)}
              </span>
              <span className="text-[11px] text-[#2DD4BF] mt-1">جلسة عمل عميق</span>
            </div>

            <div className="w-full flex items-center justify-between gap-2">
              <p className="text-[11px] text-[#94A3B8]">
                النقاط تُمنح بعد توثيق المنجز الفعلي عند انتهاء المؤقت.
              </p>
              <button
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  const totalMs = (focus.activeSession?.durationMinutes ?? 50) * 60_000;
                  const elapsedMs = Math.max(0, totalMs - remainingMs);
                  const prox = Math.max(0, Math.min(1, elapsedMs / Math.max(1, totalMs)));
                  setSmartSaveOffer(
                    buildSmartSaveOffer({
                      proximity: prox,
                      losingStreak: focus.completedBlocks.length,
                      timeInvestedMinutes: Math.round(elapsedMs / 60_000),
                    })
                  );
                }}
                aria-label="إيقاف المؤقت"
                className="h-9 px-3 rounded-xl bg-white/[0.06] text-xs text-[#CBD5E1] flex items-center gap-1 shrink-0"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>إلغاء</span>
              </button>
            </div>

            <AnimatePresence>
              {smartSaveOffer && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: -6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, y: -6 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  style={{ transformOrigin: 'top left' }}
                  className="w-full rounded-2xl bg-[#131A22] border border-[#E5B869]/35 p-3.5 space-y-2.5 text-right"
                >
                  <p className="text-xs font-semibold text-[#E5B869]">{smartSaveOffer.headline}</p>
                  <p className="text-[11px] text-[#CBD5E1] leading-relaxed">
                    {smartSaveOffer.description}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        hapticsService.success();
                        setSmartSaveOffer(null);
                      }}
                      className="flex-1 min-h-[38px] rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold"
                    >
                      {smartSaveOffer.ctaLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSmartSaveOffer(null);
                        onCancelFocusBlock();
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-white/[0.05] text-xs text-[#94A3B8]"
                    >
                      إنهاء الآن
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : (
          /* Anti-Gaming Deliverable Gate */
          <div className="rounded-2xl bg-[#0B0F14] border border-[#2DD4BF]/40 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#2DD4BF]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>اكتمل الوقت — إثبات الإنجاز (بوابة النقاط)</span>
            </div>

            <p className="text-xs text-[#CBD5E1]">ماذا أنجزت فعلياً خلال هذه الجلسة؟</p>

            <div className="flex flex-wrap gap-1.5">
              {FOCUS_DELIVERABLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    setDeliverableText(preset);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] transition-all ${
                    deliverableText === preset
                      ? 'bg-[#2DD4BF]/20 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                      : 'bg-white/[0.04] border border-white/[0.07] text-[#94A3B8]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!deliverableText.trim()) return;
                hapticsService.success();
                onSubmitDeliverable(deliverableText.trim());
                setDeliverableText('');
              }}
              className="space-y-2.5"
            >
              <input
                type="text"
                placeholder="اكتب سطراً واحداً عما أنجزته..."
                value={deliverableText}
                onChange={(e) => setDeliverableText(e.target.value)}
                className="w-full h-11 rounded-xl bg-[#131A22] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] outline-none focus:border-[#2DD4BF]/60"
              />
              <button
                type="submit"
                disabled={!deliverableText.trim()}
                className="w-full min-h-[44px] rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold disabled:opacity-35"
              >
                تثبيت الإنجاز واستلام +45 نقطة
              </button>
            </form>
          </div>
        )}
      </motion.section>

      {/* 10-Year Reverse GPS Hierarchy Pyramid */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-4.5 w-4.5 text-[#2DD4BF]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">هرم البوصلة العكسية (10 سنوات)</h2>
              <p className="text-[11px] text-[#8191A6]">ربط عمل اليوم برؤيتك الكبرى</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPyramidDraft(focus.pyramid);
              setEditingPyramid((prev) => !prev);
            }}
            className="h-8 px-2.5 rounded-lg bg-white/[0.05] text-[11px] text-[#E5B869] flex items-center gap-1"
          >
            <Edit3 className="h-3 w-3" aria-hidden="true" />
            <span>{editingPyramid ? 'إلغاء' : 'تعديل'}</span>
          </button>
        </div>

        {!editingPyramid ? (
          <div className="space-y-2">
            {PYRAMID_LEVELS.map((lvl, idx) => {
              const isWeek = lvl.key === 'week';
              return (
                <div
                  key={lvl.key}
                  className={`rounded-2xl px-3.5 py-2.5 border transition-all ${
                    isWeek
                      ? 'bg-[#E5B869]/10 border-[#E5B869]/40'
                      : 'bg-white/[0.025] border-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={isWeek ? 'text-[#E5B869] font-semibold' : 'text-[#2DD4BF]'}>
                      {idx + 1}. {lvl.label}
                    </span>
                    <span className="text-[#8191A6]">{lvl.horizon}</span>
                  </div>
                  <p className="text-xs text-[#F1F5F9] mt-1 leading-relaxed">
                    {focus.pyramid[lvl.key]}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <form onSubmit={handleSavePyramid} className="space-y-2.5">
            {PYRAMID_LEVELS.map((lvl) => (
              <div key={lvl.key} className="space-y-1">
                <label className="text-[11px] text-[#94A3B8]">{lvl.label}</label>
                <input
                  type="text"
                  value={pyramidDraft[lvl.key]}
                  onChange={(e) =>
                    setPyramidDraft((prev) => ({
                      ...prev,
                      [lvl.key]: e.target.value,
                    }))
                  }
                  className="w-full h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC]"
                />
              </div>
            ))}
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold"
            >
              حفظ هرم الأهداف
            </button>
          </form>
        )}

        {focus.completedBlocks.length > 0 && (
          <div className="pt-3 border-t border-white/[0.06] space-y-2">
            <p className="text-[11px] text-[#8191A6]">آخر الإنجازات الموثقة</p>
            {focus.completedBlocks.slice(0, 3).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 text-xs text-[#CBD5E1]"
              >
                <span className="truncate">{b.deliverable}</span>
                <span className="text-[#2DD4BF] tabular-nums shrink-0">+{b.pointsAwarded}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
