import React, { useState } from 'react';
import { HeartHandshake } from 'lucide-react';
import {
  SOUL_PULSE_MOODS,
  type SoulPulseMoodId,
} from '../../engine/clarityEngine';
import { hapticsService } from '../../services/hapticsService';

interface SoulPulseCardProps {
  todayPulse: {
    moodId: SoulPulseMoodId;
    emoji: string;
    label: string;
    clarityDelta: number;
    loggedAt: string;
  } | null;
  onLogSoulPulse: (moodId: SoulPulseMoodId, note?: string) => void;
}

export const SoulPulseCard: React.FC<SoulPulseCardProps> = ({
  todayPulse,
  onLogSoulPulse,
}) => {
  const [noteDraft, setNoteDraft] = useState('');
  const selectedMeta = todayPulse
    ? SOUL_PULSE_MOODS.find((m) => m.id === todayPulse.moodId) ?? null
    : null;

  return (
    <section
      aria-label="نبض الروح اليومي"
      data-testid="soul-pulse-card"
      className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.08]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 shrink-0 rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/25 flex items-center justify-center text-[#2DD4BF]">
            <HeartHandshake className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-[#F8FAFC] truncate">
              نبض الروح · ختام اليوم
            </h2>
            <p className="text-[10.5px] text-[#94A3B8] truncate">
              كيف تصف حال قلبك وطاقتك الآن؟
            </p>
          </div>
        </div>

        {todayPulse && (
          <span
            dir="ltr"
            className={`text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
              todayPulse.clarityDelta > 0
                ? 'text-[#2DD4BF]'
                : todayPulse.clarityDelta < 0
                  ? 'text-[#E5B869]'
                  : 'text-[#94A3B8]'
            }`}
          >
            {todayPulse.clarityDelta > 0
              ? `+${todayPulse.clarityDelta}%`
              : `${todayPulse.clarityDelta}%`}{' '}
            صفاء
          </span>
        )}
      </div>

      {/* Optional 1-line evening reflection note before picking mood */}
      <input
        type="text"
        value={noteDraft}
        onChange={(e) => setNoteDraft(e.target.value)}
        placeholder="خاطرة قصيرة لنهاية اليوم (اختياري)..."
        aria-label="خاطرة قصيرة لنهاية اليوم"
        className="w-full h-11 rounded-xl bg-[#0B0F14]/80 border border-white/[0.07] px-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#2DD4BF]/50"
      />

      {/* 5-Mood Tactile Emoji Picker */}
      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="اختر مزاج نبض الروح">
        {SOUL_PULSE_MOODS.map((mood) => {
          const isSelected = todayPulse?.moodId === mood.id;
          return (
            <button
              key={mood.id}
              type="button"
              data-testid={`soul-pulse-mood-${mood.id}`}
              aria-pressed={isSelected}
              onClick={() => {
                hapticsService.light();
                onLogSoulPulse(mood.id, noteDraft.trim() || undefined);
                if (noteDraft.trim()) {
                  setNoteDraft('');
                }
              }}
              className={`min-h-[68px] rounded-2xl px-1 py-2 flex flex-col items-center justify-center gap-1 transition-all active:scale-95 ${
                isSelected
                  ? 'liquid-glass-active border-[#2DD4BF]/55 text-[#F8FAFC] shadow-[0_0_18px_rgba(45,212,191,0.20)]'
                  : 'liquid-glass-row text-[#CBD5E1] hover:border-white/[0.16]'
              }`}
            >
              <span className="text-xl leading-none" aria-hidden="true">
                {mood.emoji}
              </span>
              <span className="text-[10.5px] font-medium leading-tight whitespace-nowrap">
                {mood.label}
              </span>
            </button>
          );
        })}
      </div>

      {selectedMeta ? (
        <div
          data-testid="soul-pulse-logged-summary"
          className="rounded-2xl bg-[#0B0F14]/65 border border-white/[0.06] px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
        >
          <span className="text-[#CBD5E1] truncate">
            {selectedMeta.emoji} {selectedMeta.subtitle}
          </span>
          <span className="text-[#64748B] whitespace-nowrap shrink-0">
            سُجّل في الأحداث
          </span>
        </div>
      ) : (
        <p className="text-[10.5px] text-[#64748B]">
          ضغطة واحدة تسجل نبض روحك في سجل الحياة وتحدّث مؤشر الصفاء اليومي.
        </p>
      )}
    </section>
  );
};
