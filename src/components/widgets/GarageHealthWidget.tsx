import React from 'react';
import { Car } from 'lucide-react';
import { calculateVehicleHealth } from '../../engine/garageEngine';
import { hapticsService } from '../../services/hapticsService';
import type { MizanState, WidgetId } from '../../types/mizan';
import { BaseWidgetCard } from './BaseWidgetCard';

interface GarageHealthWidgetProps {
  state: MizanState;
  isPinned: boolean;
  showPinControl: boolean;
  onTogglePin: (widgetId: WidgetId) => void;
  onOpenGarage: () => void;
}

export const GarageHealthWidget: React.FC<GarageHealthWidgetProps> = ({
  state,
  isPinned,
  showPinControl,
  onTogglePin,
  onOpenGarage,
}) => {
  const health = calculateVehicleHealth(state.garage.vehicle);
  const lowest = [...health.items].sort(
    (a, b) => a.remainingPercent - b.remainingPercent
  )[0];

  return (
    <BaseWidgetCard
      id="garage_health"
      title="صحة المركبة"
      statusText={state.garage.vehicle.type === 'car' ? 'سيارة' : 'دراجة'}
      icon={Car}
      accentTone={health.dueOrOverdueCount > 0 ? 'gold' : 'teal'}
      isPinned={isPinned}
      showPinControl={showPinControl}
      onTogglePin={onTogglePin}
      onHeaderClick={onOpenGarage}
      primaryValue={`${health.overallHealthPercent}%`}
      secondaryText={
        lowest
          ? `${lowest.label}: ${
              lowest.remainingKm <= 0
                ? 'مستحقة الآن'
                : `باقي ${lowest.remainingKm.toLocaleString('en-US')} كم`
            }`
          : 'الصيانة سليمة'
      }
      progressPercent={health.overallHealthPercent}
      footer={
        <button
          type="button"
          onClick={() => {
            hapticsService.selection();
            onOpenGarage();
          }}
          className="w-full min-h-[38px] px-3 rounded-xl bg-white/[0.04] border border-white/[0.07] hover:border-white/15 text-[11px] font-semibold text-[#E2E8F0] active:scale-95 transition-all whitespace-nowrap"
        >
          فتح الكراج
        </button>
      }
    />
  );
};
