import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Check, Clock, Moon, Sparkles, X } from 'lucide-react';
import {
  PRAYER_CHECKIN_OPTIONS,
  PRAYER_LABELS,
  PRAYER_ORDER,
  calculatePrayerSchedule,
  formatPrayerClock,
  getCurrentTimeBlockInfo,
  getHijriFastingNote,
  getLocalDateKeyForLocation,
  getVisiblePrayersForMode,
} from '../../engine/prayerEngine';
import { hapticsService } from '../../services/hapticsService';
import type {
  PrayerCheckInQuality,
  PrayerKey,
  SpiritState,
  UserMode,
} from '../../types/mizan';

interface PrayerBlockCardProps {
  mode: UserMode;
  spirit: SpiritState;
  onPrayerCheckIn: (prayer: PrayerKey, quality: PrayerCheckInQuality, dateKey: string) => void;
  onChangeAnchorPrayer: (prayer: PrayerKey) => void;
  onAcceptEscalation: () => void;
  onDismissEscalation: () => void;
}

export const PrayerBlockCard: React.FC<PrayerBlockCardProps> = ({
  mode,
  spirit,
  onPrayerCheckIn,
  onChangeAnchorPrayer,
  onAcceptEscalation,
  onDismissEscalation,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [selectedPrayer, setSelectedPrayer] = useState<PrayerKey | null>(null);
  const [gentleNote, setGentleNote] = useState<string | null>(null);
  const [editingAnchor, setEditingAnchor] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const dateKey = getLocalDateKeyForLocation(spirit.location, now);
  const schedule = calculatePrayerSchedule(spirit.location, now);
  const timeBlock = getCurrentTimeBlockInfo(spirit.location, now);
  const hijriFastingNote = getHijriFastingNote(now);
  const todayRecords = spirit.dailyLogs[dateKey]?.records ?? {};

  const visiblePrayers = getVisiblePrayersForMode(
    mode,
    spirit.activePrayerCount,
    spirit.anchorPrayer
  );

  const showEscalationCard =
    mode === 'silentRebuild' &&
    spirit.activePrayerCount < 5 &&
    spirit.consecutiveAnchorDays >= 7 &&
    spirit.escalationPromptDismissedAtStreak < spirit.consecutiveAnchorDays;

  const handleSelectQuality = (quality: PrayerCheckInQuality) => {
    if (!selectedPrayer) return;
    const option = PRAYER_CHECKIN_OPTIONS.find((o) => o.quality === quality);

    if (quality === 'missed') {
      hapticsService.light();
      setGentleNote(
        option?.gentleMessage || 'لا بأس، الصلوات القادمة فرصتك لصفاء المرآة'
      );
    } else {
      hapticsService.success();
      setGentleNote(null);
    }

    onPrayerCheckIn(selectedPrayer, quality, dateKey);
    setSelectedPrayer(null);
  };

  return (
    <section className="mizan-card rounded-3xl p-6 space-y-5">
      {/* Live Islamic Time Block Header + Next Prayer Countdown */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] text-[#2DD4BF]">
            <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{spirit.location.label}</span>
          </div>
          <h2 className="text-[15px] font-semibold text-[#F8FAFC] mt-0.5 truncate">
            {timeBlock.title}
          </h2>
          <p className="text-xs text-[#8191A6] mt-0.5 truncate">{timeBlock.rangeLabel}</p>
          {hijriFastingNote && (
            <p className="text-[11px] text-[#E5B869] mt-1">{hijriFastingNote}</p>
          )}
        </div>

        <div className="shrink-0 text-left">
          <div className="flex items-center justify-end gap-1 text-[11px] text-[#94A3B8]">
            <Clock className="h-3 w-3 text-[#E5B869]" aria-hidden="true" />
            <span>باقي لـ {timeBlock.nextPrayerLabel}</span>
          </div>
          <p className="text-base font-semibold text-[#E5B869] tabular-nums mt-0.5 dir-ltr">
            {timeBlock.countdownFormatted}
          </p>
        </div>
      </div>

      {/* Subtle Time Block Progress Line */}
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          style={{ width: `${timeBlock.progressPercent}%` }}
          className="h-full rounded-full bg-gradient-to-l from-[#2DD4BF] to-[#E5B869]/80 transition-all duration-700"
        />
      </div>

      {/* #10 Ethical Real-Time Window & Calm Norm Benchmark */}
      {timeBlock.progressPercent >= 70 && (
        <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/[0.08] border border-[#E5B869]/20 rounded-xl px-3 py-1.5">
          نافذة {timeBlock.title} توشك على الانتهاء — معظم الملتزمين يثبّتون صلاتهم وخطوتهم الآن قبل الأذان.
        </p>
      )}

      {/* Prayer Check-In Strip (Silent Escalation vs 5-Prayer Timeline) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#94A3B8]">
            {mode === 'silentRebuild' && spirit.activePrayerCount === 1
              ? 'مرتكزك اليومي الهادئ'
              : 'صلوات اليوم'}
          </span>

          {mode === 'silentRebuild' && spirit.activePrayerCount === 1 && (
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                setEditingAnchor((prev) => !prev);
              }}
              className="text-[11px] text-[#2DD4BF] hover:underline"
            >
              {editingAnchor ? 'إغلاق' : 'تغيير المرتكز'}
            </button>
          )}
        </div>

        {/* Anchor switcher for silentRebuild stage 1 */}
        <AnimatePresence>
          {editingAnchor && mode === 'silentRebuild' && spirit.activePrayerCount === 1 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-5 gap-1.5 pb-2">
                {PRAYER_ORDER.map((pKey) => {
                  const isCurrent = spirit.anchorPrayer === pKey;
                  return (
                    <button
                      key={pKey}
                      type="button"
                      onClick={() => {
                        hapticsService.selection();
                        onChangeAnchorPrayer(pKey);
                        setEditingAnchor(false);
                      }}
                      className={`min-h-[38px] rounded-xl text-[11px] font-medium transition-all ${
                        isCurrent
                          ? 'bg-[#2DD4BF]/20 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                          : 'bg-white/[0.04] border border-white/[0.06] text-[#94A3B8]'
                      }`}
                    >
                      {PRAYER_LABELS[pKey]}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Horizontal Prayer Pill/Timeline Bar */}
        <div
          className={`grid gap-2.5 ${
            visiblePrayers.length === 1
              ? 'grid-cols-1'
              : visiblePrayers.length <= 3
                ? 'grid-cols-3'
                : 'grid-cols-5'
          }`}
        >
          {visiblePrayers.map((pKey) => {
            const entry = todayRecords[pKey];
            const isSelected = selectedPrayer === pKey;
            const isNext = timeBlock.nextPrayerKey === pKey;
            const isMissed = entry?.quality === 'missed';
            const isDone = Boolean(entry && !isMissed);
            const clockStr = formatPrayerClock(schedule[pKey], spirit.location);

            return (
              <button
                key={pKey}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setSelectedPrayer(isSelected ? null : pKey);
                }}
                className={`min-h-[64px] rounded-2xl px-2 py-2.5 flex flex-col items-center justify-center gap-1 transition-all active:scale-95 ${
                  isSelected
                    ? 'bg-[#E5B869]/18 border border-[#E5B869]/60 text-[#F8FAFC]'
                    : isDone
                      ? 'bg-[#2DD4BF]/[0.14] border border-[#2DD4BF]/45 text-[#F8FAFC]'
                      : isMissed
                        ? 'bg-[#64748B]/15 border border-[#64748B]/35 text-[#94A3B8]'
                        : isNext
                          ? 'bg-white/[0.06] border border-[#E5B869]/30 text-[#F8FAFC]'
                          : 'bg-white/[0.03] border border-white/[0.06] text-[#CBD5E1]'
                }`}
              >
                <div className="flex items-center gap-1">
                  {isDone && (
                    <Check className="h-3 w-3 text-[#2DD4BF] stroke-[2.8]" aria-hidden="true" />
                  )}
                  <span className="text-xs font-semibold leading-tight">
                    {PRAYER_LABELS[pKey]}
                  </span>
                </div>
                <span className="text-[11px] text-[#94A3B8] tabular-nums">{clockStr}</span>
              </button>
            );
          })}
        </div>

        {/* Gentle Zero-Shame Note if missed */}
        <AnimatePresence>
          {gentleNote && (
            <motion.p
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="text-xs text-[#94A3B8] bg-[#64748B]/12 border border-[#64748B]/25 rounded-xl px-3 py-2 leading-relaxed"
            >
              {gentleNote}
            </motion.p>
          )}
        </AnimatePresence>

        {/* Fast Inline 1-Tap Zero-Shame Check-In Sheet */}
        <AnimatePresence>
          {selectedPrayer && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="mt-3 rounded-2xl bg-[#0B0F14]/90 border border-white/[0.07] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#F8FAFC]">
                  تسجيل صلاة {PRAYER_LABELS[selectedPrayer]}
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedPrayer(null)}
                  aria-label="إغلاق"
                  className="h-7 w-7 flex items-center justify-center rounded-lg text-[#8191A6] hover:text-[#CBD5E1]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {PRAYER_CHECKIN_OPTIONS.map((opt) => {
                  const isMissedOpt = opt.quality === 'missed';
                  return (
                    <button
                      key={opt.quality}
                      type="button"
                      onClick={() => handleSelectQuality(opt.quality)}
                      className={`min-h-[52px] rounded-xl px-3 py-2 text-right flex flex-col justify-center transition-all active:scale-95 ${
                        isMissedOpt
                          ? 'bg-[#64748B]/12 border border-[#64748B]/30 hover:border-[#64748B]/55'
                          : 'bg-[#131A22] border border-white/[0.08] hover:border-[#2DD4BF]/50'
                      }`}
                    >
                      <span
                        className={`text-xs font-medium ${
                          isMissedOpt ? 'text-[#CBD5E1]' : 'text-[#F8FAFC]'
                        }`}
                      >
                        {opt.label}
                      </span>
                      <span
                        className={`text-[11px] mt-0.5 tabular-nums ${
                          isMissedOpt ? 'text-[#8191A6]' : 'text-[#2DD4BF]'
                        }`}
                      >
                        {opt.sublabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Celebratory 7-Day Silent Escalation Ladder Upgrade Card */}
        <AnimatePresence>
          {showEscalationCard && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="rounded-2xl bg-[#E5B869]/[0.09] border border-[#E5B869]/35 p-4 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <Sparkles className="h-4.5 w-4.5 text-[#E5B869] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-xs leading-relaxed text-[#F8FAFC]">
                  ثبتّ خطوتك الأولى 7 أيام.. هل نفتح الصلاة التالية ونرفع سقف نقاطك؟
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    hapticsService.success();
                    onAcceptEscalation();
                  }}
                  className="flex-1 min-h-[42px] rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                >
                  <span>نعم، نفتح الصلاة التالية</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    onDismissEscalation();
                  }}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white/[0.06] text-xs text-[#CBD5E1] active:scale-95 transition-all"
                >
                  لاحقاً
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};
