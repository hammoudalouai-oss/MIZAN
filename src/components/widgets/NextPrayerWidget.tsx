import React from 'react';
import { Check, Clock } from 'lucide-react';
import {
  PRAYER_LABELS,
  formatPrayerClock,
  getCurrentTimeBlockInfo,
  getLocalDateKeyForLocation,
} from '../../engine/prayerEngine';
import { applySeasonCalibration } from '../../engine/seasonEngine';
import { hapticsService } from '../../services/hapticsService';
import type {
  MizanState,
  PrayerCheckInQuality,
  PrayerKey,
  TimeBlockKey,
  WidgetId,
} from '../../types/mizan';
import { BaseWidgetCard } from './BaseWidgetCard';

interface NextPrayerWidgetProps {
  state: MizanState;
  now: Date;
  isPinned: boolean;
  showPinControl: boolean;
  onTogglePin: (widgetId: WidgetId) => void;
  onPrayerCheckIn: (prayer: PrayerKey, quality: PrayerCheckInQuality, dateKey: string) => void;
  onOpenPrayer: () => void;
}

function resolveActiveBlockPrayer(blockKey: TimeBlockKey, now: Date): PrayerKey | null {
  switch (blockKey) {
    case 'fajr_sunrise':
      return 'fajr';
    case 'dhuhr_asr':
      return 'dhuhr';
    case 'asr_maghrib':
      return 'asr';
    case 'maghrib_isha':
      return 'maghrib';
    case 'isha_fajr':
      return now.getHours() >= 18 ? 'isha' : null;
    case 'sunrise_dhuhr':
    default:
      return null;
  }
}

export const NextPrayerWidget: React.FC<NextPrayerWidgetProps> = ({
  state,
  now,
  isPinned,
  showPinControl,
  onTogglePin,
  onPrayerCheckIn,
  onOpenPrayer,
}) => {
  const timeBlock = getCurrentTimeBlockInfo(state.spirit.location, now);
  const seasonCal = applySeasonCalibration(state);
  const nextClock = formatPrayerClock(timeBlock.nextPrayerTime, state.spirit.location);
  const dateKey = getLocalDateKeyForLocation(state.spirit.location, now);
  const todayRecords = state.spirit.dailyLogs[dateKey]?.records ?? {};

  const activePrayer = resolveActiveBlockPrayer(timeBlock.key, now);
  const activeRecord = activePrayer ? todayRecords[activePrayer] : undefined;
  const canQuickLog = Boolean(activePrayer && !activeRecord);

  const ramadanCue =
    seasonCal.seasonId === 'ramadan'
      ? timeBlock.nextPrayerKey === 'maghrib'
        ? 'الإفطار عند أذان المغرب'
        : timeBlock.nextPrayerKey === 'fajr'
          ? 'السحور قبل أذان الفجر'
          : null
      : null;

  return (
    <BaseWidgetCard
      id="next_prayer"
      title="الصلاة القادمة"
      statusText={timeBlock.nextPrayerLabel}
      icon={Clock}
      accentTone="gold"
      isPinned={isPinned}
      showPinControl={showPinControl}
      onTogglePin={onTogglePin}
      onHeaderClick={onOpenPrayer}
      primaryValue={timeBlock.countdownFormatted}
      isLtrPrimary
      secondaryText={
        ramadanCue
          ? `${ramadanCue} (${nextClock})`
          : `الأذان ${nextClock} · ${state.spirit.location.label}`
      }
      progressPercent={timeBlock.progressPercent}
      footer={
        canQuickLog && activePrayer ? (
          <button
            type="button"
            onClick={() => {
              hapticsService.success();
              onPrayerCheckIn(activePrayer, 'on_time', dateKey);
            }}
            className="w-full min-h-[38px] px-3 rounded-xl bg-[#E5B869]/15 border border-[#E5B869]/35 text-[11px] font-semibold text-[#E5B869] hover:bg-[#E5B869]/25 active:scale-95 transition-all whitespace-nowrap flex items-center justify-center gap-1"
          >
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>سجّل {PRAYER_LABELS[activePrayer]}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              hapticsService.light();
              onOpenPrayer();
            }}
            className="w-full min-h-[38px] px-3 rounded-xl bg-white/[0.04] border border-white/[0.07] hover:border-white/15 text-[11px] font-semibold text-[#E2E8F0] active:scale-95 transition-all whitespace-nowrap"
          >
            {activePrayer && activeRecord
              ? `تمت ${PRAYER_LABELS[activePrayer]} · عرض`
              : 'سجل الصلوات'}
          </button>
        )
      }
    />
  );
};
