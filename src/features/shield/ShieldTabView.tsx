import React, { useEffect, useState } from 'react';
import { Shield, Timer, Waves } from 'lucide-react';
import { formatCountdownDuration } from '../../engine/prayerEngine';
import { hapticsService } from '../../services/hapticsService';
import type {
  CausalTrigger,
  CounterActionId,
  ShieldState,
} from '../../types/mizan';
import { InstantSwapFlow } from './InstantSwapFlow';
import { StealthVaultCard } from './StealthVaultCard';

interface ShieldTabViewProps {
  shield: ShieldState;
  onOpenWaveBreaker: () => void;
  onCompleteCovenant: () => void;
  onStartSwap: (triggers: CausalTrigger[], action: CounterActionId) => void;
  onCompleteCounterAction: () => void;
  onCancelSwap: () => void;
  onSetPin: (pin: string) => void;
  onToggleLock: (locked: boolean) => void;
  onUpdatePersonalMessage: (message: string) => void;
  onAddStealthHabit: (alias: string, realTitle: string) => void;
  onResetHabitStreak: (habitId: string) => void;
}

export const ShieldTabView: React.FC<ShieldTabViewProps> = ({
  shield,
  onOpenWaveBreaker,
  onCompleteCovenant,
  onStartSwap,
  onCompleteCounterAction,
  onCancelSwap,
  onSetPin,
  onToggleLock,
  onUpdatePersonalMessage,
  onAddStealthHabit,
  onResetHabitStreak,
}) => {
  const [remainingMs, setRemainingMs] = useState(0);

  useEffect(() => {
    if (!shield.covenant.active || !shield.covenant.endsAt) {
      setRemainingMs(0);
      return;
    }

    const tick = () => {
      const diff = new Date(shield.covenant.endsAt as string).getTime() - Date.now();
      setRemainingMs(Math.max(0, diff));
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [shield.covenant.active, shield.covenant.endsAt]);

  const covenantReadyToClaim = shield.covenant.active && remainingMs === 0;

  return (
    <div className="space-y-8 pb-8">
      <header className="pt-2 space-y-1.5">
        <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">الدرع</h1>
        <p className="text-xs text-[#94A3B8]">
          كاسر الموجة، التبديل الفوري، والخزنة المحلية المحمية
        </p>
      </header>

      {/* Deep Ocean Wave Breaker Launch Card */}
      <section className="mizan-card rounded-3xl p-6 relative overflow-hidden border border-[#2DD4BF]/20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(15,118,110,0.42),transparent_70%)]"
        />

        <div className="relative space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-[#2DD4BF]">
                <Waves className="h-4 w-4" aria-hidden="true" />
                <span>درع الطوارئ الهادئ</span>
              </div>
              <h2 className="text-base font-semibold text-[#F8FAFC]">
                كاسر الموجة (90 ثانية)
              </h2>
              <p className="text-xs leading-relaxed text-[#CBD5E1]">
                إيقاف فوري للموجة عبر التنفس، رسالتك الخاصة، وميثاق الـ 15 دقيقة.
              </p>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E]/50 border border-[#2DD4BF]/35 text-[#2DD4BF]">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>

          {shield.covenant.active && (
            <div className="rounded-2xl bg-[#0B0F14]/75 border border-[#2DD4BF]/30 px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#2DD4BF]">
                <Timer className="h-4 w-4" aria-hidden="true" />
                <span>
                  {covenantReadyToClaim ? 'اكتمل ميثاق الـ 15 دقيقة!' : 'ميثاق الـ 15 دقيقة جارٍ'}
                </span>
              </div>
              {covenantReadyToClaim ? (
                <button
                  type="button"
                  onClick={() => {
                    hapticsService.success();
                    onCompleteCovenant();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold"
                >
                  استلام +50 نقطة
                </button>
              ) : (
                <span className="text-sm font-semibold text-[#F8FAFC] tabular-nums dir-ltr">
                  {formatCountdownDuration(remainingMs)}
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              hapticsService.medium();
              onOpenWaveBreaker();
            }}
            className="w-full min-h-[48px] rounded-2xl bg-[#0F766E] hover:bg-[#0D655E] text-[#F8FAFC] font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(15,118,110,0.35)] active:scale-[0.985] transition-all"
          >
            <Shield className="h-4.5 w-4.5" aria-hidden="true" />
            <span>تشغيل كاسر الموجة الآن</span>
          </button>
        </div>
      </section>

      {/* Instant Swap Protocol */}
      <InstantSwapFlow
        session={shield.swapSession}
        onStartSwap={onStartSwap}
        onCompleteCounterAction={onCompleteCounterAction}
        onCancelSwap={onCancelSwap}
      />

      {/* Stealth Encrypted Local Vault */}
      <StealthVaultCard
        vault={shield.vault}
        onSetPin={onSetPin}
        onToggleLock={onToggleLock}
        onUpdatePersonalMessage={onUpdatePersonalMessage}
        onAddStealthHabit={onAddStealthHabit}
        onResetHabitStreak={onResetHabitStreak}
      />
    </div>
  );
};
