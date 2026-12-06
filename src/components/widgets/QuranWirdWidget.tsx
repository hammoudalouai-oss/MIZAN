import React from 'react';
import { BookOpen, Plus } from 'lucide-react';
import { buildSpacedReviewQueue } from '../../engine/quranEngine';
import { applySeasonCalibration } from '../../engine/seasonEngine';
import { hapticsService } from '../../services/hapticsService';
import { localDateKey } from '../../utils/dateKey';
import type { MizanState, WidgetId } from '../../types/mizan';
import { BaseWidgetCard } from './BaseWidgetCard';

interface QuranWirdWidgetProps {
  state: MizanState;
  now: Date;
  isPinned: boolean;
  showPinControl: boolean;
  onTogglePin: (widgetId: WidgetId) => void;
  onLogQuranPages: (pagesDelta: number) => void;
  onOpenQuran: () => void;
}

export const QuranWirdWidget: React.FC<QuranWirdWidgetProps> = ({
  state,
  now,
  isPinned,
  showPinControl,
  onTogglePin,
  onLogQuranPages,
  onOpenQuran,
}) => {
  const todayKey = localDateKey(now);
  const seasonCal = applySeasonCalibration(state);
  const pagesToday =
    state.quran.lastReadDateKey === todayKey ? state.quran.pagesReadToday : 0;
  const target =
    seasonCal.seasonId === 'ramadan'
      ? Math.max(state.quran.dailyPagesTarget, seasonCal.recommendedQuranPages)
      : Math.max(1, state.quran.dailyPagesTarget);
  const queue = buildSpacedReviewQueue(state.quran.memorizedUnits, now);
  const pct = Math.min(100, Math.round((pagesToday / target) * 100));

  return (
    <BaseWidgetCard
      id="quran_wird"
      title="الورد والمراجعة"
      statusText={
        seasonCal.seasonId === 'ramadan'
          ? `رمضان · ${queue.dueNow.length}`
          : `${queue.dueNow.length} مراجعة`
      }
      icon={BookOpen}
      accentTone={seasonCal.seasonId === 'ramadan' ? 'gold' : 'teal'}
      isPinned={isPinned}
      showPinControl={showPinControl}
      onTogglePin={onTogglePin}
      onHeaderClick={onOpenQuran}
      primaryValue={`${pagesToday}/${target} ص`}
      secondaryText={
        queue.dueNow.length > 0
          ? `مستحق: ${queue.dueNow[0].surahName}`
          : 'لا توجد مراجعات متأخرة'
      }
      progressPercent={pct}
      footer={
        <button
          type="button"
          onClick={() => {
            hapticsService.light();
            onLogQuranPages(1);
          }}
          className="w-full min-h-[38px] px-3 rounded-xl bg-white/[0.04] border border-white/[0.07] hover:border-white/15 text-[11px] font-semibold text-[#E2E8F0] active:scale-95 transition-all whitespace-nowrap flex items-center justify-center gap-1"
        >
          <Plus className="h-3.5 w-3.5 text-[#2DD4BF] shrink-0" aria-hidden="true" />
          <span>صفحة واحدة</span>
        </button>
      }
    />
  );
};
