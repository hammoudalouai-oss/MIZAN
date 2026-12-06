import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LayoutGrid } from 'lucide-react';
import { getCurrentTimeBlockInfo } from '../../engine/prayerEngine';
import {
  applySeasonCalibration,
  type SeasonCalibrationResult,
} from '../../engine/seasonEngine';
import { resolveOrderedWidgetIds } from '../../engine/widgetRegistry';
import { hapticsService } from '../../services/hapticsService';
import type {
  MizanState,
  PrayerCheckInQuality,
  PrayerKey,
  WidgetId,
} from '../../types/mizan';
import { ClarityPulseWidget } from './ClarityPulseWidget';
import { FocusTimerWidget } from './FocusTimerWidget';
import { GarageHealthWidget } from './GarageHealthWidget';
import { NextPrayerWidget } from './NextPrayerWidget';
import { QuranWirdWidget } from './QuranWirdWidget';
import { WardrobeQuickWidget } from './WardrobeQuickWidget';
import { WidgetCustomizer } from './WidgetCustomizer';

export interface ModularWidgetGridProps {
  state: MizanState;
  enabledIds?: WidgetId[];
  gridClassName?: string;
  seasonCalibration?: SeasonCalibrationResult;
  onToggleWidgetEnabled: (widgetId: WidgetId) => void;
  onToggleWidgetPin: (widgetId: WidgetId) => void;
  onPrayerCheckIn: (prayer: PrayerKey, quality: PrayerCheckInQuality, dateKey: string) => void;
  onOpenPrayer: () => void;
  onStartFocusBlock: () => void;
  onCancelFocusBlock: () => void;
  onOpenFocus: () => void;
  onLogQuranPages: (pagesDelta: number) => void;
  onOpenQuran: () => void;
  onOpenSeasons: () => void;
  onOpenWardrobe: () => void;
  onOpenGarage: () => void;
}

export const ModularWidgetGrid: React.FC<ModularWidgetGridProps> = ({
  state,
  enabledIds,
  gridClassName,
  seasonCalibration,
  onToggleWidgetEnabled,
  onToggleWidgetPin,
  onPrayerCheckIn,
  onOpenPrayer,
  onStartFocusBlock,
  onCancelFocusBlock,
  onOpenFocus,
  onLogQuranPages,
  onOpenQuran,
  onOpenSeasons,
  onOpenWardrobe,
  onOpenGarage,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [customizing, setCustomizing] = useState(false);

  // Live 1-second tick for prayer countdown and active deep work timer
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const orderedIds = useMemo(
    () => enabledIds ?? resolveOrderedWidgetIds(state),
    [enabledIds, state]
  );
  const pinnedSet = useMemo(
    () => new Set<WidgetId>(state.widgets?.pinnedIds ?? []),
    [state.widgets?.pinnedIds]
  );

  const activeSeason = useMemo(
    () => seasonCalibration ?? applySeasonCalibration(state),
    [seasonCalibration, state]
  );

  const liveBlock = useMemo(
    () => getCurrentTimeBlockInfo(state.spirit.location, now),
    [state.spirit.location, now]
  );

  const renderWidget = (id: WidgetId) => {
    const isPinned = pinnedSet.has(id);

    switch (id) {
      case 'next_prayer':
        return (
          <NextPrayerWidget
            state={state}
            now={now}
            isPinned={isPinned}
            showPinControl={customizing}
            onTogglePin={onToggleWidgetPin}
            onPrayerCheckIn={onPrayerCheckIn}
            onOpenPrayer={onOpenPrayer}
          />
        );
      case 'focus_timer':
        return (
          <FocusTimerWidget
            state={state}
            now={now}
            isPinned={isPinned}
            showPinControl={customizing}
            onTogglePin={onToggleWidgetPin}
            onStartFocusBlock={onStartFocusBlock}
            onCancelFocusBlock={onCancelFocusBlock}
            onOpenFocus={onOpenFocus}
          />
        );
      case 'quran_wird':
        return (
          <QuranWirdWidget
            state={state}
            now={now}
            isPinned={isPinned}
            showPinControl={customizing}
            onTogglePin={onToggleWidgetPin}
            onLogQuranPages={onLogQuranPages}
            onOpenQuran={onOpenQuran}
          />
        );
      case 'clarity_pulse':
        return (
          <ClarityPulseWidget
            state={state}
            isPinned={isPinned}
            showPinControl={customizing}
            onTogglePin={onToggleWidgetPin}
            onOpenSeasons={onOpenSeasons}
          />
        );
      case 'wardrobe_quick':
        return (
          <WardrobeQuickWidget
            state={state}
            now={now}
            isPinned={isPinned}
            showPinControl={customizing}
            onTogglePin={onToggleWidgetPin}
            onOpenWardrobe={onOpenWardrobe}
          />
        );
      case 'garage_health':
        return (
          <GarageHealthWidget
            state={state}
            isPinned={isPinned}
            showPinControl={customizing}
            onTogglePin={onToggleWidgetPin}
            onOpenGarage={onOpenGarage}
          />
        );
    }
  };

  const hasSingleCard = orderedIds.length === 1;
  const hasOddMultiCards = orderedIds.length > 1 && orderedIds.length % 2 === 1;

  return (
    <section aria-label="الودجات المثبتة" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-medium text-[#94A3B8]">
          <LayoutGrid className="h-3.5 w-3.5 text-[#2DD4BF] shrink-0" aria-hidden="true" />
          <span className="truncate">
            الودجات المثبّتة
            <span className="text-[#8191A6]" aria-hidden="true">
              {' · '}
            </span>
            <span className={activeSeason.seasonId !== 'default' ? 'text-[#E5B869]' : 'text-[#94A3B8]'}>
              {activeSeason.shortLabel}
            </span>
            <span className="text-[#8191A6]" aria-hidden="true">
              {' · '}
            </span>
            <span>{liveBlock.nextPrayerLabel}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            hapticsService.selection();
            setCustomizing((v) => !v);
          }}
          className="min-h-[34px] px-3 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[11px] font-medium text-[#CBD5E1] hover:border-white/15 active:scale-95 transition-all whitespace-nowrap shrink-0"
        >
          {customizing ? 'تم التخصيص' : 'تخصيص وتثبيت'}
        </button>
      </div>

      <AnimatePresence>
        {customizing && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <WidgetCustomizer
              state={state}
              now={now}
              onToggleEnabled={onToggleWidgetEnabled}
              onTogglePin={onToggleWidgetPin}
              onClose={() => setCustomizing(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {orderedIds.length > 0 ? (
        <div
          className={
            gridClassName ??
            `grid auto-rows-fr gap-2.5 ${
              hasSingleCard
                ? 'grid-cols-1'
                : 'grid-cols-1 min-[340px]:grid-cols-2 lg:grid-cols-3'
            }`
          }
        >
          {orderedIds.map((id, index) => {
            const isLastOdd = hasOddMultiCards && index === orderedIds.length - 1;
            return (
              <div
                key={id}
                className={isLastOdd ? 'min-[340px]:col-span-2 lg:col-span-1' : undefined}
              >
                {renderWidget(id)}
              </div>
            );
          })}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            hapticsService.selection();
            setCustomizing(true);
          }}
          className="w-full min-h-[48px] rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] text-xs text-[#94A3B8] hover:text-[#CBD5E1] transition-colors"
        >
          اضغط لتفعيل وتثبيت بطاقات سريعة على الشاشة الرئيسية
        </button>
      )}
    </section>
  );
};
