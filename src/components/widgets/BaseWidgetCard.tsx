import React from 'react';
import { Pin } from 'lucide-react';
import type { WidgetAccentTone } from '../../engine/widgetRegistry';
import { hapticsService } from '../../services/hapticsService';
import type { WidgetId } from '../../types/mizan';

interface BaseWidgetCardProps {
  id: WidgetId;
  title: string;
  statusText: string;
  icon: React.ComponentType<{ className?: string }>;
  accentTone: WidgetAccentTone;
  isPinned: boolean;
  showPinControl?: boolean;
  onTogglePin?: (widgetId: WidgetId) => void;
  onHeaderClick?: () => void;
  primaryValue: string;
  isLtrPrimary?: boolean;
  secondaryText: string;
  progressPercent: number;
  footer: React.ReactNode;
}

export function getAccentHex(tone: WidgetAccentTone): string {
  switch (tone) {
    case 'gold':
      return '#E5B869';
    case 'teal':
    case 'ocean':
      return '#2DD4BF';
    case 'slate':
    default:
      return '#94A3B8';
  }
}

export const BaseWidgetCard: React.FC<BaseWidgetCardProps> = ({
  id,
  title,
  statusText,
  icon: Icon,
  accentTone,
  isPinned,
  showPinControl = false,
  onTogglePin,
  onHeaderClick,
  primaryValue,
  isLtrPrimary = false,
  secondaryText,
  progressPercent,
  footer,
}) => {
  const accentColor = getAccentHex(accentTone);
  const clampedProgress = Math.max(0, Math.min(100, progressPercent));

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
            if (onHeaderClick) {
              hapticsService.selection();
              onHeaderClick();
            }
          }}
          disabled={!onHeaderClick}
          className={`flex items-center gap-1.5 min-w-0 text-right ${
            onHeaderClick ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
          }`}
        >
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/[0.05]"
            style={{ color: accentColor }}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-medium text-[#CBD5E1] truncate">{title}</span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {showPinControl && onTogglePin ? (
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                onTogglePin(id);
              }}
              aria-label={isPinned ? `إلغاء تثبيت ${title}` : `تثبيت ${title}`}
              className={`h-7 w-7 rounded-lg flex items-center justify-center transition-colors ${
                isPinned
                  ? 'bg-[#E5B869]/15 text-[#E5B869]'
                  : 'bg-white/[0.04] text-[#64748B] hover:text-[#CBD5E1]'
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
            className="text-[10.5px] font-semibold whitespace-nowrap"
            style={{ color: accentColor }}
          >
            {statusText}
          </span>
        </div>
      </div>

      {/* Live Value + Context */}
      <div className="py-0.5">
        <p
          dir={isLtrPrimary ? 'ltr' : undefined}
          className="text-xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums inline-block"
        >
          {primaryValue}
        </p>
        <p className="text-[11px] text-[#94A3B8] truncate mt-0.5">{secondaryText}</p>
      </div>

      {/* Progress Track + Interactive Footer */}
      <div className="space-y-2">
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div
            style={{
              width: `${clampedProgress}%`,
              backgroundColor: accentColor,
            }}
            className="h-full rounded-full transition-all duration-500"
          />
        </div>

        {footer}
      </div>
    </article>
  );
};
