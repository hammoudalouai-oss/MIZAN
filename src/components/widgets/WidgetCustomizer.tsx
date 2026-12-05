import React, { useState } from 'react';
import {
  BookOpen,
  Car,
  Check,
  Clock,
  Code2,
  Pin,
  Shirt,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import {
  MAX_PINNED_WIDGETS,
  exportWidgetBridgePayload,
  getAvailableWidgetDefinitions,
  resolveOrderedWidgetIds,
} from '../../engine/widgetRegistry';
import { hapticsService } from '../../services/hapticsService';
import type { MizanState, WidgetId } from '../../types/mizan';

interface WidgetCustomizerProps {
  state: MizanState;
  now: Date;
  onToggleEnabled: (widgetId: WidgetId) => void;
  onTogglePin: (widgetId: WidgetId) => void;
  onClose: () => void;
}

function getWidgetIcon(id: WidgetId) {
  switch (id) {
    case 'next_prayer':
      return Clock;
    case 'focus_timer':
      return Timer;
    case 'quran_wird':
      return BookOpen;
    case 'clarity_pulse':
      return Sparkles;
    case 'wardrobe_quick':
      return Shirt;
    case 'garage_health':
      return Car;
  }
}

export const WidgetCustomizer: React.FC<WidgetCustomizerProps> = ({
  state,
  now,
  onToggleEnabled,
  onTogglePin,
  onClose,
}) => {
  const [copiedApi, setCopiedApi] = useState(false);

  const availableDefs = getAvailableWidgetDefinitions(state);
  const pinnedIds = state.widgets?.pinnedIds ?? [];
  const enabledIds = state.widgets?.enabledIds ?? pinnedIds;

  const handleCopyBridgeJson = () => {
    const orderedIds = resolveOrderedWidgetIds(state);
    const payload = exportWidgetBridgePayload(state, orderedIds, now);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      hapticsService.success();
      setCopiedApi(true);
      setTimeout(() => setCopiedApi(false), 2400);
    }
  };

  return (
    <div className="mizan-card rounded-3xl p-4 space-y-3 mb-1">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#F8FAFC]">
            تخصيص بطاقات الشاشة الرئيسية
          </p>
          <p className="text-[11px] text-[#94A3B8] tabular-nums mt-0.5">
            المفعّلة: {enabledIds.length} · المثبّتة بالأعلى: {pinnedIds.length} / {MAX_PINNED_WIDGETS}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق التخصيص"
          className="h-9 w-9 rounded-xl flex items-center justify-center text-[#64748B] hover:text-[#CBD5E1]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-2">
        {availableDefs.map((def) => {
          const isEnabled = enabledIds.includes(def.id);
          const isPinned = pinnedIds.includes(def.id);
          const pinLimitReached = !isPinned && pinnedIds.length >= MAX_PINNED_WIDGETS;
          const Icon = getWidgetIcon(def.id);

          return (
            <div
              key={def.id}
              className={`rounded-2xl p-2.5 border flex items-center justify-between gap-2 transition-colors ${
                isEnabled
                  ? 'bg-[#2DD4BF]/[0.06] border-[#2DD4BF]/30'
                  : 'bg-white/[0.02] border-white/[0.06]'
              }`}
            >
              {/* Toggle Visibility Button */}
              <button
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  onToggleEnabled(def.id);
                }}
                className="flex-1 min-h-[40px] flex items-center gap-2.5 text-right min-w-0"
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                    isEnabled
                      ? 'bg-[#2DD4BF] border-[#2DD4BF] text-[#0B0F14]'
                      : 'border-white/20 bg-white/[0.03] text-transparent'
                  }`}
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.6]" aria-hidden="true" />
                </span>

                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isEnabled ? 'text-[#2DD4BF]' : 'text-[#64748B]'
                  }`}
                  aria-hidden="true"
                />

                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F8FAFC] truncate">{def.title}</p>
                  <p className="text-[10.5px] text-[#94A3B8] truncate">{def.description}</p>
                </div>
              </button>

              {/* Pin-to-Top Toggle Button */}
              <button
                type="button"
                disabled={pinLimitReached}
                onClick={() => {
                  hapticsService.light();
                  onTogglePin(def.id);
                }}
                aria-label={isPinned ? `إلغاء تثبيت ${def.title}` : `تثبيت ${def.title} بالأعلى`}
                className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-medium flex items-center gap-1 shrink-0 whitespace-nowrap transition-all ${
                  isPinned
                    ? 'bg-[#E5B869]/15 border-[#E5B869]/40 text-[#E5B869]'
                    : pinLimitReached
                      ? 'bg-white/[0.02] border-white/[0.04] text-[#64748B] opacity-50 cursor-not-allowed'
                      : 'bg-white/[0.04] border-white/[0.08] text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                <Pin className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{isPinned ? 'مثبّت' : 'تثبيت'}</span>
              </button>
            </div>
          );
        })}
      </div>

      <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
        <span className="text-[10.5px] text-[#64748B]">
          واجهة بيانات موحدة جاهزة للودجات الأصلية
        </span>
        <button
          type="button"
          onClick={handleCopyBridgeJson}
          className="min-h-[34px] px-3 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[11px] font-medium text-[#E5B869] flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-all"
        >
          <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{copiedApi ? 'تم النسخ' : 'نسخ JSON'}</span>
        </button>
      </div>
    </div>
  );
};
