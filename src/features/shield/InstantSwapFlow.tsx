import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, RefreshCw, Sparkles, X } from 'lucide-react';
import { hapticsService } from '../../services/hapticsService';
import type {
  CausalTrigger,
  CounterActionId,
  InstantSwapSession,
} from '../../types/mizan';

interface InstantSwapFlowProps {
  session: InstantSwapSession;
  onStartSwap: (triggers: CausalTrigger[], action: CounterActionId) => void;
  onCompleteCounterAction: () => void;
  onCancelSwap: () => void;
}

const TRIGGER_OPTIONS: Array<{ id: CausalTrigger; label: string }> = [
  { id: 'loneliness', label: 'وحدة' },
  { id: 'boredom', label: 'ملل' },
  { id: 'late_night', label: 'سهر متأخر' },
  { id: 'stress', label: 'ضغط نفسي' },
  { id: 'bed_scrolling', label: 'تصفح في السرير' },
];

const COUNTER_ACTIONS: Array<{ id: CounterActionId; label: string; hint: string }> = [
  { id: 'wudu_rakat', label: 'وضوء وركعتان', hint: 'تغسل أثر اللحظة وتعيد السكينة' },
  { id: 'istighfar_50', label: '50 استغفاراً بهدوء', hint: 'تجديد عهد لطيف وبلا جلد ذات' },
  { id: 'pushups_exit', label: '15 ضغطاً وخروج من الغرفة', hint: 'تغيير البيئة والمزاج فوراً' },
  { id: 'charity_small', label: 'تصدق بمبلغ بسيط', hint: 'إحسان عاجل يمحو الأثر' },
];

export const InstantSwapFlow: React.FC<InstantSwapFlowProps> = ({
  session,
  onStartSwap,
  onCompleteCounterAction,
  onCancelSwap,
}) => {
  const [openModal, setOpenModal] = useState(false);
  const [selectedTriggers, setSelectedTriggers] = useState<CausalTrigger[]>([]);
  const [selectedAction, setSelectedAction] = useState<CounterActionId>('wudu_rakat');

  const toggleTrigger = (id: CausalTrigger) => {
    hapticsService.selection();
    setSelectedTriggers((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const activeCounterMeta = COUNTER_ACTIONS.find(
    (a) => a.id === session.selectedCounterAction
  );

  // If user already started an Instant Swap counter-action, show Step 3 Fast Rise card
  if (session.active && activeCounterMeta) {
    return (
      <section className="mizan-card rounded-3xl p-5 space-y-4 border border-[#2DD4BF]/30">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[#2DD4BF]">بروتوكول التبديل الفوري</p>
            <h3 className="text-base font-semibold text-[#F8FAFC] mt-0.5">
              خطوة النهوض خلال 10 دقائق
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancelSwap}
            aria-label="إلغاء"
            className="h-8 w-8 flex items-center justify-center rounded-lg text-[#8191A6] hover:text-[#CBD5E1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] p-4 space-y-1">
          <p className="text-sm font-semibold text-[#F8FAFC]">{activeCounterMeta.label}</p>
          <p className="text-xs text-[#94A3B8]">{activeCounterMeta.hint}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            hapticsService.success();
            onCompleteCounterAction();
          }}
          className="w-full min-h-[48px] rounded-2xl bg-[#2DD4BF] text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 active:scale-95 transition-all"
        >
          <Check className="h-4.5 w-4.5 stroke-[2.5]" aria-hidden="true" />
          <span>أنجزت التبديل الفوري — نهوض سريع (+15 نقطة شجاعة)</span>
        </button>
      </section>
    );
  }

  return (
    <section className="mizan-card rounded-3xl p-5 space-y-3">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#F8FAFC]">بروتوكول التبديل الفوري — محو الأثر</h3>
        <p className="text-xs leading-relaxed text-[#94A3B8]">
          التعثر لا يمسح تقدمك. سجّله بهدوء واستبدله فوراً بفعل طيب يعيد توازنك.
        </p>
      </div>

      <button
        type="button"
        onClick={() => {
          hapticsService.selection();
          setSelectedTriggers([]);
          setOpenModal((prev) => !prev);
        }}
        className="w-full min-h-[46px] rounded-2xl bg-[#64748B]/18 border border-[#64748B]/35 text-sm font-medium text-[#E2E8F0] hover:bg-[#64748B]/28 flex items-center justify-center gap-2 active:scale-[0.985] transition-all"
      >
        <RefreshCw className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
        <span>سجّل تعثراً لاستعادة التوازن</span>
      </button>

      <AnimatePresence>
        {openModal && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="pt-3 mt-1 border-t border-white/[0.06] space-y-4">
              {/* Step 1: 2-Tap Silent Diagnosis */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#CBD5E1]">١. ما الذي سبق اللحظة؟</p>
                <div className="flex flex-wrap gap-2">
                  {TRIGGER_OPTIONS.map((t) => {
                    const active = selectedTriggers.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleTrigger(t.id)}
                        className={`min-h-[38px] rounded-xl px-3 text-xs font-medium transition-all active:scale-95 ${
                          active
                            ? 'bg-[#2DD4BF]/18 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                            : 'bg-white/[0.04] border border-white/[0.07] text-[#94A3B8]'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Immediate Counter-Action within 10 mins */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#CBD5E1]">
                  ٢. اختر خطوة فورية خلال ١٠ دقائق لمحو الأثر
                </p>
                <div className="space-y-1.5">
                  {COUNTER_ACTIONS.map((action) => {
                    const active = selectedAction === action.id;
                    return (
                      <button
                        key={action.id}
                        type="button"
                        onClick={() => {
                          hapticsService.selection();
                          setSelectedAction(action.id);
                        }}
                        className={`w-full rounded-xl px-3.5 py-2.5 text-right transition-all ${
                          active
                            ? 'bg-[#E5B869]/15 border border-[#E5B869]/50'
                            : 'bg-white/[0.03] border border-white/[0.06]'
                        }`}
                      >
                        <p className="text-xs font-semibold text-[#F8FAFC]">{action.label}</p>
                        <p className="text-[11px] text-[#94A3B8] mt-0.5">{action.hint}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  hapticsService.light();
                  onStartSwap(
                    selectedTriggers.length > 0 ? selectedTriggers : ['boredom'],
                    selectedAction
                  );
                  setOpenModal(false);
                }}
                className="w-full min-h-[46px] rounded-2xl bg-[#E5B869] text-[#0B0F14] font-semibold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>تثبيت التبديل وبدء خطوة النهوض</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
