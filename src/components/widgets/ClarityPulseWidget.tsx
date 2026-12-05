import React from 'react';
import { Sparkles } from 'lucide-react';
import { getClarityVisualProfile } from '../../engine/clarityEngine';
import { applySeasonCalibration } from '../../engine/seasonEngine';
import { hapticsService } from '../../services/hapticsService';
import type { MizanState, WidgetId } from '../../types/mizan';
import { BaseWidgetCard } from './BaseWidgetCard';

interface ClarityPulseWidgetProps {
  state: MizanState;
  isPinned: boolean;
  showPinControl: boolean;
  onTogglePin: (widgetId: WidgetId) => void;
  onOpenSeasons: () => void;
}

export const ClarityPulseWidget: React.FC<ClarityPulseWidgetProps> = ({
  state,
  isPinned,
  showPinControl,
  onTogglePin,
  onOpenSeasons,
}) => {
  const clarityProfile = getClarityVisualProfile(state.clarity);
  const seasonCal = applySeasonCalibration(state);

  return (
    <BaseWidgetCard
      id="clarity_pulse"
      title="نبض الصفاء"
      statusText={seasonCal.shortLabel}
      icon={Sparkles}
      accentTone={state.clarity >= 70 ? 'gold' : 'teal'}
      isPinned={isPinned}
      showPinControl={showPinControl}
      onTogglePin={onTogglePin}
      onHeaderClick={onOpenSeasons}
      primaryValue={`${state.clarity}%`}
      secondaryText={`${clarityProfile.label} · ${state.points} نقطة`}
      progressPercent={state.clarity}
      footer={
        <button
          type="button"
          onClick={() => {
            hapticsService.selection();
            onOpenSeasons();
          }}
          className="w-full min-h-[38px] px-3 rounded-xl bg-white/[0.04] border border-white/[0.07] hover:border-white/15 text-[11px] font-semibold text-[#E2E8F0] active:scale-95 transition-all whitespace-nowrap"
        >
          إعدادات الموسم
        </button>
      }
    />
  );
};
