import React from 'react';
import { Shirt } from 'lucide-react';
import { OCCASION_LABELS, recommendOutfitAndScent } from '../../engine/wardrobeEngine';
import { hapticsService } from '../../services/hapticsService';
import type { MizanState, WidgetId } from '../../types/mizan';
import { BaseWidgetCard } from './BaseWidgetCard';

interface WardrobeQuickWidgetProps {
  state: MizanState;
  now: Date;
  isPinned: boolean;
  showPinControl: boolean;
  onTogglePin: (widgetId: WidgetId) => void;
  onOpenWardrobe: () => void;
}

export const WardrobeQuickWidget: React.FC<WardrobeQuickWidgetProps> = ({
  state,
  now,
  isPinned,
  showPinControl,
  onTogglePin,
  onOpenWardrobe,
}) => {
  const rec = recommendOutfitAndScent(
    state.wardrobe.items,
    state.wardrobe.scents,
    state.wardrobe.weather,
    state.wardrobe.selectedOccasion,
    now
  );
  const firstPiece = rec.items[0]?.name || 'أضف قطع الخزانة';

  return (
    <BaseWidgetCard
      id="wardrobe_quick"
      title="إطلالة اليوم"
      statusText={OCCASION_LABELS[state.wardrobe.selectedOccasion]}
      icon={Shirt}
      accentTone="teal"
      isPinned={isPinned}
      showPinControl={showPinControl}
      onTogglePin={onTogglePin}
      onHeaderClick={onOpenWardrobe}
      primaryValue={`${state.wardrobe.weather.tempC}°C`}
      secondaryText={rec.scent ? `${firstPiece} · ${rec.scent.name}` : firstPiece}
      progressPercent={rec.isCompleteCore ? 100 : 45}
      footer={
        <button
          type="button"
          onClick={() => {
            hapticsService.selection();
            onOpenWardrobe();
          }}
          className="w-full min-h-[38px] px-3 rounded-xl bg-white/[0.04] border border-white/[0.07] hover:border-white/15 text-[11px] font-semibold text-[#E2E8F0] active:scale-95 transition-all whitespace-nowrap"
        >
          فتح الخزانة
        </button>
      }
    />
  );
};
