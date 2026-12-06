import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarCheck,
  Check,
  Headphones,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  DAILY_PAGE_TARGET_OPTIONS,
  SURAH_PRESETS,
  buildSpacedReviewQueue,
} from '../../engine/quranEngine';
import { SEASON_PROFILES } from '../../engine/seasonEngine';
import { hapticsService } from '../../services/hapticsService';
import { localDateKey } from '../../utils/dateKey';
import type {
  QuranEaseRating,
  QuranState,
  QuranTrackMode,
  SeasonId,
  UserMode,
} from '../../types/mizan';

interface QuranHifzViewProps {
  quran: QuranState;
  mode: UserMode;
  activeSeason: SeasonId;
  onChangeTrackMode: (track: QuranTrackMode) => void;
  onChangeDailyTarget: (pages: number) => void;
  onLogQuranPages: (pagesDelta: number) => void;
  onAddMemorizedUnit: (surahId: number, surahName: string, ayahRange: string) => void;
  onReviewMemorizedUnit: (unitId: string, ease: QuranEaseRating) => void;
  onFetchQuranClip: (surahId: number) => Promise<void> | void;
  onCompleteRecitationListening: (surahName: string) => void;
}

export const QuranHifzView: React.FC<QuranHifzViewProps> = ({
  quran,
  mode,
  activeSeason,
  onChangeTrackMode,
  onChangeDailyTarget,
  onLogQuranPages,
  onAddMemorizedUnit,
  onReviewMemorizedUnit,
  onFetchQuranClip,
  onCompleteRecitationListening,
}) => {
  const [selectedSurahId, setSelectedSurahId] = useState<number>(
    quran.cachedClip?.surahId ?? 94
  );
  const [fetchingClip, setFetchingClip] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [showAddUnit, setShowAddUnit] = useState(false);
  const [newUnitSurahId, setNewUnitSurahId] = useState<number>(67);
  const [newAyahRange, setNewAyahRange] = useState('الآيات 1–10');

  const todayKey = localDateKey();
  const effectivePagesToday =
    quran.lastReadDateKey === todayKey ? quran.pagesReadToday : 0;
  const targetPages = Math.max(1, quran.dailyPagesTarget);
  const progressPct = Math.min(
    100,
    Math.round((effectivePagesToday / targetPages) * 100)
  );

  const queue = useMemo(
    () => buildSpacedReviewQueue(quran.memorizedUnits),
    [quran.memorizedUnits]
  );

  const seasonMeta = SEASON_PROFILES[activeSeason];

  const handleFetchClip = async () => {
    setFetchingClip(true);
    setIsPlayingAudio(false);
    if (audioRef.current) {
      audioRef.current.pause();
    }
    hapticsService.selection();
    try {
      await onFetchQuranClip(selectedSurahId);
    } finally {
      setFetchingClip(false);
    }
  };

  const handleToggleAudio = () => {
    const audio = audioRef.current;
    if (!audio) return;
    hapticsService.selection();
    if (isPlayingAudio) {
      audio.pause();
      setIsPlayingAudio(false);
    } else {
      void audio.play().then(
        () => setIsPlayingAudio(true),
        () => setIsPlayingAudio(false)
      );
    }
  };

  const handleCreateUnit = (e: React.FormEvent) => {
    e.preventDefault();
    const surah = SURAH_PRESETS.find((s) => s.id === newUnitSurahId) ?? SURAH_PRESETS[0];
    hapticsService.success();
    onAddMemorizedUnit(surah.id, surah.nameArabic, newAyahRange.trim() || 'مقطع كامل');
    setShowAddUnit(false);
    setNewAyahRange('الآيات 1–10');
  };

  return (
    <div className="space-y-5 pb-4">
      {/* Daily Wird Planner Card */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/30 text-[#2DD4BF]">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">مخطط الورد والحفظ</h2>
              <p className="text-[11px] text-[#94A3B8]">
                {activeSeason === 'ramadan'
                  ? `مُعاير لـ ${seasonMeta.title}`
                  : mode === 'silentRebuild'
                    ? 'خطوة لطيفة هادئة بدون ضغط'
                    : 'تلاوة يومية + مراجعة متباعدة'}
              </p>
            </div>
          </div>

          <span className="text-xs font-semibold text-[#E5B869] tabular-nums">
            {effectivePagesToday} / {targetPages} ص
          </span>
        </div>

        {/* Track Switcher */}
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'reading' as QuranTrackMode, label: 'ورد قراءة يومي' },
            { id: 'hifz_review' as QuranTrackMode, label: 'حفظ جديد + مراجعة' },
          ].map((track) => {
            const active = quran.trackMode === track.id;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  onChangeTrackMode(track.id);
                }}
                className={`min-h-[40px] rounded-xl text-xs font-medium transition-all whitespace-nowrap ${
                  active
                    ? 'bg-[#2DD4BF]/15 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                    : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                }`}
              >
                {track.label}
              </button>
            );
          })}
        </div>

        {/* Page Target Selector */}
        <div className="space-y-1.5">
          <p className="text-[11px] text-[#94A3B8]">الهدف اليومي المرن</p>
          <div className="grid grid-cols-5 gap-1.5">
            {DAILY_PAGE_TARGET_OPTIONS.map((pages) => {
              const active = quran.dailyPagesTarget === pages;
              return (
                <button
                  key={pages}
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    onChangeDailyTarget(pages);
                  }}
                  className={`min-h-[38px] rounded-xl text-xs font-semibold tabular-nums transition-all ${
                    active
                      ? 'bg-[#E5B869]/18 border border-[#E5B869]/55 text-[#E5B869]'
                      : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                  }`}
                >
                  {pages} ص
                </button>
              );
            })}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full rounded-full bg-gradient-to-l from-[#E5B869] to-[#2DD4BF] transition-all duration-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                hapticsService.light();
                onLogQuranPages(1);
              }}
              className="min-h-[44px] rounded-xl bg-white/[0.05] border border-white/[0.08] text-xs font-semibold text-[#F8FAFC] hover:border-[#2DD4BF]/40 active:scale-95 transition-all"
            >
              +1 صفحة الآن
            </button>

            <button
              type="button"
              onClick={() => {
                const remaining = Math.max(1, targetPages - effectivePagesToday);
                hapticsService.success();
                onLogQuranPages(remaining);
              }}
              className="min-h-[44px] rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <Check className="h-4 w-4 stroke-[2.6]" aria-hidden="true" />
              <span>إتمام ورد اليوم</span>
            </button>
          </div>
        </div>
      </section>

      {/* Spaced Repetition Review Queue */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4.5 w-4.5 text-[#E5B869]" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-[#F8FAFC]">مراجعة الحفظ المتباعدة</h3>
              <p className="text-[11px] text-[#94A3B8] tabular-nums">
                مستحق الآن: {queue.dueNow.length} · مجدول لاحقاً: {queue.upcoming.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setShowAddUnit((v) => !v);
            }}
            className="min-h-[36px] px-3 rounded-xl bg-[#E5B869]/15 border border-[#E5B869]/35 text-xs font-semibold text-[#E5B869] flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>إضافة حفظ</span>
          </button>
        </div>

        {showAddUnit && (
          <form
            onSubmit={handleCreateUnit}
            className="rounded-2xl bg-[#0B0F14]/80 border border-white/[0.08] p-3.5 space-y-2.5"
          >
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newUnitSurahId}
                onChange={(e) => setNewUnitSurahId(Number(e.target.value))}
                className="min-h-[42px] rounded-xl bg-[#131A22] border border-white/[0.08] px-2.5 text-xs text-[#F8FAFC] focus:outline-none"
              >
                {SURAH_PRESETS.map((s) => (
                  <option key={s.id} value={s.id}>
                    سورة {s.nameArabic}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={newAyahRange}
                onChange={(e) => setNewAyahRange(e.target.value)}
                placeholder="مثال: الآيات 1–15"
                className="min-h-[42px] rounded-xl bg-[#131A22] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[42px] rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold"
              >
                إضافة لجدول التكرار
              </button>
              <button
                type="button"
                onClick={() => setShowAddUnit(false)}
                className="min-h-[42px] px-3 rounded-xl bg-white/[0.05] text-xs text-[#94A3B8]"
              >
                إلغاء
              </button>
            </div>
          </form>
        )}

        {/* Due Today Queue */}
        {queue.dueNow.length > 0 ? (
          <div className="space-y-3">
            {queue.dueNow.map((unit) => (
              <div
                key={unit.id}
                className="rounded-2xl bg-[#0B0F14]/80 border border-[#E5B869]/25 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#F8FAFC]">
                      سورة {unit.surahName}
                    </p>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5 tabular-nums">
                      {unit.ayahRange} · دورة كل {unit.intervalDays} يوم
                    </p>
                  </div>
                  <span className="rounded-lg bg-[#E5B869]/12 px-2 py-1 text-[11px] font-medium text-[#E5B869]">
                    مستحقة اليوم
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      hapticsService.success();
                      onReviewMemorizedUnit(unit.id, 'easy');
                    }}
                    className="min-h-[38px] rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-[11px] font-semibold text-[#2DD4BF] active:scale-95 transition-all"
                  >
                    سهل
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hapticsService.light();
                      onReviewMemorizedUnit(unit.id, 'medium');
                    }}
                    className="min-h-[38px] rounded-xl bg-[#E5B869]/12 border border-[#E5B869]/30 text-[11px] font-semibold text-[#E5B869] active:scale-95 transition-all"
                  >
                    متوسط
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hapticsService.selection();
                      onReviewMemorizedUnit(unit.id, 'needs_review');
                    }}
                    className="min-h-[38px] rounded-xl bg-[#64748B]/20 border border-[#64748B]/40 text-[11px] font-medium text-[#CBD5E1] active:scale-95 transition-all"
                  >
                    يحتاج مراجعة
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#2DD4BF]/[0.06] border border-[#2DD4BF]/25 p-3.5 text-xs text-[#2DD4BF]">
            أتممت جميع مراجعات اليوم المستحقة — ثبات مبارك.
          </div>
        )}

        {/* Upcoming Queue Preview */}
        {queue.upcoming.length > 0 && (
          <div className="pt-2 border-t border-white/[0.06] space-y-2">
            <p className="text-[11px] text-[#8191A6]">المجدولة لاحقاً</p>
            {queue.upcoming.slice(0, 3).map((u) => {
              const daysLeft = Math.max(
                1,
                Math.ceil(
                  (new Date(u.nextReviewAt).getTime() - Date.now()) / (24 * 3600_000)
                )
              );
              return (
                <div
                  key={u.id}
                  className="flex items-center justify-between text-xs py-1 text-[#CBD5E1]"
                >
                  <span className="truncate">
                    {u.surahName} ({u.ayahRange})
                  </span>
                  <span className="text-[11px] text-[#8191A6] tabular-nums shrink-0">
                    بعد {daysLeft} يوم · تكرار {u.intervalDays}د
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Quran.com Audio & Verse Companion */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Headphones className="h-4.5 w-4.5 text-[#2DD4BF]" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-[#F8FAFC]">تلاوة وتدبّر سريع</h3>
              <p className="text-[11px] text-[#94A3B8]">
                {quran.cachedClip?.source === 'quran_com'
                  ? 'مباشر عبر Quran.com API'
                  : 'وضع محلي محفوظ بدون اتصال'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <select
            value={selectedSurahId}
            onChange={(e) => setSelectedSurahId(Number(e.target.value))}
            className="flex-1 min-h-[42px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] focus:outline-none"
          >
            {SURAH_PRESETS.map((s) => (
              <option key={s.id} value={s.id}>
                سورة {s.nameArabic} ({s.versesCount} آية)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleFetchClip}
            disabled={fetchingClip}
            className="min-h-[42px] px-3.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-xs font-medium text-[#2DD4BF] flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-all"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${fetchingClip ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>جلب التلاوة</span>
          </button>
        </div>

        {quran.cachedClip && (
          <div className="rounded-2xl bg-[#0B0F14]/80 border border-white/[0.06] p-4 space-y-3">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>سورة {quran.cachedClip.surahName}</span>
              <span className="tabular-nums">{quran.cachedClip.verseKey}</span>
            </div>

            <p className="text-base leading-loose text-[#F8FAFC] text-center py-1">
              {quran.cachedClip.verseArabic}
            </p>

            {quran.cachedClip.audioUrl && (
              <div className="flex items-center gap-2 pt-1">
                <audio
                  ref={audioRef}
                  src={quran.cachedClip.audioUrl}
                  onEnded={() => setIsPlayingAudio(false)}
                  preload="none"
                />
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className="flex-1 min-h-[40px] rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-xs font-semibold text-[#2DD4BF] flex items-center justify-center gap-1.5"
                >
                  {isPlayingAudio ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>إيقاف التلاوة</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>تشغيل التلاوة (العفاسي)</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                hapticsService.success();
                onCompleteRecitationListening(quran.cachedClip?.surahName || 'القرآن');
              }}
              className="w-full min-h-[42px] rounded-xl bg-[#E5B869]/15 border border-[#E5B869]/35 text-xs font-semibold text-[#E5B869] flex items-center justify-center gap-1.5 active:scale-[0.985] transition-all"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تم الاستماع والتدبّر (+10 نقاط)</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
