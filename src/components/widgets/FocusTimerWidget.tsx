import React, { useEffect, useState } from 'react';
import { Pin, Play, Timer, X } from 'lucide-react';
import {
  adjustDailyFocusCap,
  checkAdhanOverlapInFocusWindow,
  getActiveFocusRemaining,
} from '../../engine/focusEngine';
import { applySeasonCalibration } from '../../engine/seasonEngine';
import { hapticsService } from '../../services/hapticsService';
import { isoToLocalDateKey, localDateKey } from '../../utils/dateKey';
import type { MizanState, WidgetId } from '../../types/mizan';

interface FocusTimerWidgetProps {
  state: MizanState;
  now?: Date;
  isPinned: boolean;
  showPinControl?: boolean;
  onTogglePin?: (widgetId: WidgetId) => void;
  onStartFocusBlock: () => void;
  onCancelFocusBlock: () => void;
  onOpenFocus: () => void;
}

export const FocusTimerWidget: React.FC<FocusTimerWidgetProps> = ({
  state,
  now: externalNow,
  isPinned,
  showPinControl = false,
  onTogglePin,
  onStartFocusBlock,
  onCancelFocusBlock,
  onOpenFocus,
}) => {
  const [internalNow, setInternalNow] = useState<Date>(() => externalNow ?? new Date());

  // Self-subscribe every second when no external clock is passed and a session is active
  useEffect(() => {
    if (externalNow) return;
    if (!state.focus.activeSession.active) return;
    const timer = setInterval(() => {
      setInternalNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, [externalNow, state.focus.activeSession.active]);

  const effectiveNow = externalNow ?? internalNow;
  const todayKey = localDateKey(effectiveNow);
  const active = state.focus.activeSession;
  const remaining = getActiveFocusRemaining(active, effectiveNow);

  const todayCompleted = state.focus.completedBlocks.filter(
    (b) => isoToLocalDateKey(b.completedAt) === todayKey
  ).length;
  const latestSleep = state.body.sleepLogs[0]?.hours ?? 7;
  const burnout = adjustDailyFocusCap(latestSleep, state.lifeEvents, effectiveNow);
  const adhanOverlap = checkAdhanOverlapInFocusWindow(
    state.spirit.location,
    remaining.durationMinutes,
    effectiveNow
  );
  const seasonCal = applySeasonCalibration(state);

  const seasonAdjustedCap =
    seasonCal.seasonId === 'exams'
      ? Math.min(burnout.recommendedCap, seasonCal.recommendedFocusBlocksPerDay)
      : seasonCal.seasonId === 'ramadan'
        ? Math.min(burnout.recommendedCap, 2)
        : burnout.recommendedCap;
  const cap = Math.max(1, seasonAdjustedCap);

  const isCompletedState =
    remaining.isActive && (remaining.isEnded || remaining.awaitingDeliverable);
  const isRunningState = remaining.isActive && !isCompletedState;

  const accentHex = isCompletedState
    ? '#E5B869'
    : isRunningState
      ? '#2DD4BF'
      : seasonCal.seasonId === 'ramadan'
        ? '#E5B869'
        : '#2DD4BF';

  const statusText = isCompletedState
    ? 'مكتمل'
    : isRunningState
      ? 'نشط'
      : `${todayCompleted}/${cap}`;

  const progressPercent = isCompletedState
    ? 100
    : isRunningState
      ? remaining.progressPercent
      : Math.min(100, Math.round((todayCompleted / cap) * 100));

  const secondaryHint = isCompletedState
    ? 'أثبت إنجازك لاستلام +45 نقطة'
    : isRunningState
      ? active.linkedWeeklyGoal || `تركيز عميق ${remaining.durationMinutes} دقيقة`
      : burnout.isReduced
        ? 'حماية الإرهاق مفعّلة'
        : adhanOverlap.overlaps
          ? `أذان ${adhanOverlap.nextPrayerLabel} خلال ${adhanOverlap.minutesUntilAdhan}د`
          : seasonCal.seasonId === 'exams'
            ? 'أولوية موسم الامتحانات'
            : seasonCal.seasonId === 'ramadan'
              ? 'إيقاع هادئ لموسم رمضان'
              : state.focus.pyramid.week || 'جاهز لكتلة تركيز عميق';

  // Concise SVG progress ring geometry (52x52 compact dashboard ring)
  const size = 52;
  const strokeWidth = 4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, progressPercent));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <article
      className={`h-full rounded-3xl mizan-card p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
        isPinned ? 'border-[#E5B869]/35' : ''
      }`}
    >
      {/* Top Row: Icon + Title + Pin / Status */}
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => {
            hapticsService.selection();
            onOpenFocus();
          }}
          className="flex items-center gap-1.5 min-w-0 text-right cursor-pointer hover:opacity-85"
        >
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/[0.05]"
            style={{ color: accentHex }}
          >
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-medium text-[#CBD5E1] truncate">
            العمل العميق
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {showPinControl && onTogglePin ? (
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                onTogglePin('focus_timer');
              }}
              aria-label={isPinned ? 'إلغاء تثبيت العمل العميق' : 'تثبيت العمل العميق'}
              className={`h-7 w-7 rounded-lg flex items-center justify-center transition-colors ${
                isPinned
                  ? 'bg-[#E5B869]/15 text-[#E5B869]'
                  : 'bg-white/[0.04] text-[#8191A6] hover:text-[#CBD5E1]'
              }`}
            >
              <Pin className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : (
            isPinned && (
              <Pin
                className="h-2.5 w-2.5 text-[#E5B869]/75 shrink-0"
                aria-label="مثبّت"
              />
            )
          )}

          <span
            className="text-[11px] font-semibold whitespace-nowrap tabular-nums"
            style={{ color: accentHex }}
          >
            {statusText}
          </span>
        </div>
      </div>

      {/* Middle Row: Concise Progress Ring + Live 50-min Countdown Timer */}
      <button
        type="button"
        onClick={() => {
          hapticsService.selection();
          onOpenFocus();
        }}
        className="flex items-center gap-2.5 text-right w-full group"
      >
        <div
          className="relative shrink-0 flex items-center justify-center"
          style={{ width: size, height: size }}
          aria-label={`تقدم جلسة التركيز ${clamped}%`}
        >
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="-rotate-90"
            aria-hidden="true"
          >
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={strokeWidth}
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={accentHex}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-500 ease-out"
            />
          </svg>
          <span
            className="absolute text-[11px] font-semibold tabular-nums"
            style={{ color: accentHex }}
          >
            {clamped}%
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p
            dir="ltr"
            className="text-xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums inline-block group-hover:text-white transition-colors"
          >
            {isCompletedState ? '00:00' : remaining.formattedClock}
          </p>
          <p className="text-[11px] text-[#94A3B8] truncate mt-0.5">{secondaryHint}</p>
        </div>
      </button>

      {/* Bottom Action */}
      <div>
        {isCompletedState ? (
          <button
            type="button"
            onClick={() => {
              hapticsService.success();
              onOpenFocus();
            }}
            className="w-full min-h-[38px] px-3 rounded-xl bg-[#E5B869]/15 border border-[#E5B869]/40 text-[11px] font-semibold text-[#E5B869] active:scale-95 transition-all whitespace-nowrap"
          >
            إثبات الإنجاز
          </button>
        ) : isRunningState ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                hapticsService.light();
                onOpenFocus();
              }}
              className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-[11px] font-semibold text-[#2DD4BF] active:scale-95 transition-all whitespace-nowrap"
            >
              عرض الجلسة
            </button>
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                onCancelFocusBlock();
              }}
              aria-label="إيقاف جلسة التركيز"
              className="min-h-[38px] w-[38px] shrink-0 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[#94A3B8] hover:text-[#CBD5E1] flex items-center justify-center active:scale-95 transition-all"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              hapticsService.medium();
              onStartFocusBlock();
            }}
            className="w-full min-h-[38px] px-3 rounded-xl bg-[#0F766E]/45 border border-[#2DD4BF]/35 hover:bg-[#0F766E]/65 text-[11px] font-semibold text-[#F8FAFC] active:scale-95 transition-all whitespace-nowrap flex items-center justify-center gap-1.5"
          >
            <Play className="h-3 w-3 fill-current shrink-0" aria-hidden="true" />
            <span>ابدأ {remaining.durationMinutes}د</span>
          </button>
        )}
      </div>
    </article>
  );
};
