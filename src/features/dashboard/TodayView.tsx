import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Check,
  ChevronLeft,
  Lock,
  Radar,
  Shield,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { ClarityMirror } from '../../components/ClarityMirror';
import { SyncStatusIndicator } from '../../components/SyncStatusIndicator';
import type {
  DailyClarityBreakdown,
  SoulPulseMoodId,
} from '../../engine/clarityEngine';
import { getTimeBlockGreeting } from '../../engine/clarityEngine';
import { formatCurrencySAR } from '../../engine/pointsEngine';
import { evaluateProactiveRadar } from '../../engine/proactiveRadar';
import { applySeasonCalibration } from '../../engine/seasonEngine';
import { evaluateWishlistItemUnlock } from '../../engine/wishlistEngine';
import { hapticsService } from '../../services/hapticsService';
import type {
  MizanState,
  PrayerCheckInQuality,
  PrayerKey,
  StarterAnchor,
} from '../../types/mizan';
import { PrayerBlockCard } from '../spirit/PrayerBlockCard';
import { SoulPulseCard } from './SoulPulseCard';

interface TodayViewProps {
  state: MizanState;
  dailyClarity: DailyClarityBreakdown;
  lastRewardFeedback: { id: number; clarityDelta: number; pointsDelta: number } | null;
  quickWidgetsSlot?: React.ReactNode;
  onCelebrateClarity: () => void;
  onLogSoulPulse: (moodId: SoulPulseMoodId, note?: string) => void;
  onCompleteAnchor: (anchorId: string) => void;
  onOpenWishlist: () => void;
  onOpenPerformance: () => void;
  onOpenFocus: () => void;
  onOpenInsights: () => void;
  onOpenHealth: () => void;
  onOpenSeasons: () => void;
  onLaunchWaveBreaker: () => void;
  onDismissRadar: (radarId: string) => void;
  onPrayerCheckIn: (
    prayer: PrayerKey,
    quality: PrayerCheckInQuality,
    dateKey: string
  ) => void;
  onChangeAnchorPrayer: (prayer: PrayerKey) => void;
  onAcceptEscalation: () => void;
  onDismissEscalation: () => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  state,
  dailyClarity,
  lastRewardFeedback,
  quickWidgetsSlot,
  onCelebrateClarity,
  onLogSoulPulse,
  onCompleteAnchor,
  onOpenWishlist,
  onOpenPerformance,
  onOpenFocus,
  onOpenInsights,
  onOpenHealth,
  onOpenSeasons,
  onLaunchWaveBreaker,
  onDismissRadar,
  onPrayerCheckIn,
  onChangeAnchorPrayer,
  onAcceptEscalation,
  onDismissEscalation,
}) => {
  const userName = state.profile?.name || 'صديقي';
  const mode = state.profile?.mode ?? 'balanced';
  const timeInfo = getTimeBlockGreeting(userName);
  const radarAlert = evaluateProactiveRadar(state);
  const seasonCalibration = applySeasonCalibration(state);

  // Rule of 3: strictly at most 3 starter actions visible in current block
  const visibleAnchors: StarterAnchor[] = state.anchors.slice(0, 3);
  const completedCount = visibleAnchors.filter((a) => a.completed).length;

  const closestWishlist = state.wishlist[0];
  const wishlistEval = closestWishlist
    ? evaluateWishlistItemUnlock(
        closestWishlist,
        state.finance,
        state.points,
        state.clarity,
        state.wishlist
      )
    : null;

  const scrollToPrayerBlock = () => {
    if (typeof document !== 'undefined') {
      document.getElementById('prayer-block-anchor')?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  };

  return (
    <div className="space-y-6 pb-6">
      {/* Calm 1-Row Header: Greeting + Sync + Single Focus Shield CTA */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-[#F8FAFC] truncate">
            {timeInfo.greeting}
          </h1>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#94A3B8]">
            <SyncStatusIndicator variant="compact" />
            {seasonCalibration.seasonId !== 'default' && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    onOpenSeasons();
                  }}
                  className="text-[#E5B869] hover:underline truncate"
                >
                  {seasonCalibration.shortLabel}
                </button>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            hapticsService.medium();
            onLaunchWaveBreaker();
          }}
          className="liquid-glass-btn min-h-[44px] px-3.5 rounded-2xl border-[#2DD4BF]/35 text-xs font-medium text-[#2DD4BF] hover:border-[#2DD4BF]/55 flex items-center gap-1.5 shrink-0 active:scale-95 transition-all whitespace-nowrap"
        >
          <Shield className="h-3.5 w-3.5" aria-hidden="true" />
          <span>درع التركيز</span>
        </button>
      </header>

      {/* Contextual Proactive Radar (only rendered when triggered) */}
      <AnimatePresence>
        {radarAlert && (
          <motion.section
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className={`mizan-card rounded-3xl p-4 space-y-3 border ${
              radarAlert.tone === 'teal_momentum'
                ? 'border-[#2DD4BF]/35 bg-[#2DD4BF]/[0.06]'
                : radarAlert.tone === 'amber_soft'
                  ? 'border-[#D97706]/35 bg-[#D97706]/[0.08]'
                  : 'border-[#64748B]/40 bg-[#131A22]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radar
                  className={`h-4 w-4 shrink-0 ${
                    radarAlert.tone === 'teal_momentum'
                      ? 'text-[#2DD4BF]'
                      : radarAlert.tone === 'amber_soft'
                        ? 'text-[#E5B869]'
                        : 'text-[#94A3B8]'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-[#F8FAFC]">
                  {radarAlert.title}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  onDismissRadar(radarAlert.id);
                }}
                aria-label="إخفاء التنبيه"
                className="min-h-[44px] min-w-[44px] -mt-2 -me-2 flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#CBD5E1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[#CBD5E1]">{radarAlert.message}</p>

            <button
              type="button"
              onClick={() => {
                hapticsService.light();
                if (radarAlert.actionType === 'open_shield') {
                  onLaunchWaveBreaker();
                } else if (radarAlert.actionType === 'open_body') {
                  onOpenPerformance();
                }
              }}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold transition-all active:scale-95 ${
                radarAlert.tone === 'teal_momentum'
                  ? 'bg-[#2DD4BF]/20 text-[#2DD4BF] border border-[#2DD4BF]/40'
                  : 'bg-[#0F766E] text-[#F8FAFC]'
              }`}
            >
              {radarAlert.actionLabel}
            </button>
          </motion.section>
        )}
      </AnimatePresence>

      {/* ANCHOR 1: Single Unified Clarity Hero (Mirror + Daily Score Breakdown + 100% Confetti) */}
      <section
        aria-label="مؤشر الصفاء اليومي"
        data-testid="daily-clarity-score-card"
        className="flex flex-col items-center space-y-4 pt-1"
      >
        <div
          role="progressbar"
          aria-valuenow={dailyClarity.score}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`مؤشر الصفاء اليومي ${dailyClarity.score}%`}
        >
          <ClarityMirror clarity={dailyClarity.score} size={208} interactive />
        </div>

        {/* Reward Delta Feedback or Calm Clarity Label */}
        <div className="min-h-[22px] flex items-center justify-center">
          <AnimatePresence mode="wait">
            {lastRewardFeedback ? (
              <motion.div
                key={lastRewardFeedback.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="flex items-center gap-2 text-xs font-medium tabular-nums"
              >
                <span
                  className={
                    lastRewardFeedback.clarityDelta >= 0
                      ? 'text-[#2DD4BF]'
                      : 'text-[#94A3B8]'
                  }
                >
                  {lastRewardFeedback.clarityDelta >= 0
                    ? `+${lastRewardFeedback.clarityDelta}% صفاء`
                    : `${lastRewardFeedback.clarityDelta}% صفاء`}
                </span>
                <span className="text-white/20" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#E5B869]">
                  {lastRewardFeedback.pointsDelta >= 0
                    ? `+${lastRewardFeedback.pointsDelta} نقطة`
                    : `${lastRewardFeedback.pointsDelta} نقطة`}
                </span>
              </motion.div>
            ) : (
              <motion.p
                key="clarity-subtitle"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-xs text-[#94A3B8] text-center"
              >
                {dailyClarity.visualProfile.subtitle}
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        {/* Primary Unified Score + Clean Unboxed Metadata */}
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-baseline gap-2">
            <span
              dir="ltr"
              className="text-3xl font-bold tracking-tight text-[#F8FAFC] tabular-nums"
            >
              {dailyClarity.score}%
            </span>
            <span className="text-sm font-semibold text-[#E5B869]">
              {dailyClarity.visualProfile.label}
            </span>
          </div>
          <p className="text-xs text-[#94A3B8] tabular-nums">
            الصفاء العام {state.clarity}%
            <span className="text-white/20 mx-1.5" aria-hidden="true">
              ·
            </span>
            <span className="text-[#E5B869] font-medium">{state.points} نقطة التزام</span>
          </p>
        </div>

        {/* Liquid Glass 3-Domain Daily Progress Strip */}
        <div className="liquid-glass-pill w-full rounded-2xl grid grid-cols-3 divide-x divide-x-reverse divide-white/[0.09] p-1">
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              scrollToPrayerBlock();
            }}
            className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 hover:bg-white/[0.02] transition-colors"
          >
            <span className="text-[11px] text-[#94A3B8]">الصلوات</span>
            <span
              dir="ltr"
              className="text-xs font-semibold text-[#E5B869] tabular-nums"
            >
              {dailyClarity.prayersDone}/{dailyClarity.prayersTarget}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              onOpenHealth();
            }}
            className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 hover:bg-white/[0.02] transition-colors"
          >
            <span className="text-[11px] text-[#94A3B8]">العادات</span>
            <span
              dir="ltr"
              className="text-xs font-semibold text-[#2DD4BF] tabular-nums"
            >
              {dailyClarity.habitsDone}/{dailyClarity.habitsTotal}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              onOpenFocus();
            }}
            className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 hover:bg-white/[0.02] transition-colors"
          >
            <span className="text-[11px] text-[#94A3B8]">التركيز</span>
            <span
              dir="ltr"
              className="text-xs font-semibold text-[#F8FAFC] tabular-nums"
            >
              {dailyClarity.focusDone}/{dailyClarity.focusTarget}
            </span>
          </button>
        </div>

        {dailyClarity.todaySoulPulse && (
          <div
            data-testid="clarity-soul-pulse-reflection"
            className="w-full flex items-center justify-between gap-2 text-xs text-[#94A3B8] px-1"
          >
            <span className="truncate">
              نبض الروح اليوم:{' '}
              <strong className="font-medium text-[#F8FAFC]">
                {dailyClarity.todaySoulPulse.emoji} {dailyClarity.todaySoulPulse.label}
              </strong>
            </span>
            <span
              dir="ltr"
              className={`tabular-nums font-semibold shrink-0 ${
                dailyClarity.todaySoulPulse.clarityDelta > 0
                  ? 'text-[#2DD4BF]'
                  : dailyClarity.todaySoulPulse.clarityDelta < 0
                    ? 'text-[#E5B869]'
                    : 'text-[#94A3B8]'
              }`}
            >
              {dailyClarity.todaySoulPulse.clarityDelta > 0
                ? `+${dailyClarity.todaySoulPulse.clarityDelta}%`
                : `${dailyClarity.todaySoulPulse.clarityDelta}%`}
            </span>
          </div>
        )}

        {dailyClarity.score === 100 && (
          <div
            data-testid="clarity-goal-achieved-banner"
            className="w-full flex items-center justify-between gap-2 rounded-2xl bg-[#E5B869]/12 border border-[#E5B869]/30 px-3.5 py-2"
          >
            <span className="text-xs font-semibold text-[#E5B869]">
              أتممت 100% من هدف الصفاء اليوم — يوم متوازن وهادئ
            </span>
            <button
              type="button"
              onClick={() => {
                hapticsService.success();
                onCelebrateClarity();
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#E5B869]/20 text-xs font-semibold text-[#E5B869] hover:bg-[#E5B869]/30 active:scale-95 transition-all whitespace-nowrap shrink-0"
            >
              احتفال
            </button>
          </div>
        )}
      </section>

      {/* ANCHOR 2: Live Islamic Time Block + Prayer Strip */}
      <div id="prayer-block-anchor">
        <PrayerBlockCard
          mode={mode}
          spirit={state.spirit}
          onPrayerCheckIn={onPrayerCheckIn}
          onChangeAnchorPrayer={onChangeAnchorPrayer}
          onAcceptEscalation={onAcceptEscalation}
          onDismissEscalation={onDismissEscalation}
        />
      </div>

      {/* ANCHOR 3: Rule of 3 Daily Starter Actions */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[#F8FAFC]">
              {timeInfo.blockTitle}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">نقرة واحدة لتسجيل خطوتك</p>
          </div>
          <span className="text-xs font-medium text-[#94A3B8] tabular-nums">
            {completedCount} / {visibleAnchors.length}
          </span>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {visibleAnchors.map((anchor) => (
            <button
              key={anchor.id}
              type="button"
              onClick={() => onCompleteAnchor(anchor.id)}
              disabled={anchor.completed}
              className={`w-full min-h-[60px] py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3.5 text-right transition-all ${
                anchor.completed
                  ? 'cursor-default opacity-75'
                  : 'cursor-pointer active:scale-[0.985] group'
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
                    anchor.completed
                      ? 'bg-[#2DD4BF] border-[#2DD4BF] text-[#0B0F14] shadow-[0_0_14px_rgba(45,212,191,0.35)]'
                      : 'border-white/20 bg-white/[0.02] group-hover:border-[#2DD4BF]/70'
                  }`}
                >
                  {anchor.completed && <Check className="h-4 w-4 stroke-[2.8]" />}
                </div>

                <div className="min-w-0">
                  <p
                    className={`text-[14px] font-medium transition-colors ${
                      anchor.completed ? 'text-[#94A3B8] line-through' : 'text-[#F1F5F9]'
                    }`}
                  >
                    {anchor.title}
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5 truncate">
                    {anchor.subtitle}
                  </p>
                </div>
              </div>

              <div className="shrink-0 text-left tabular-nums">
                {anchor.completed ? (
                  <span className="text-xs font-medium text-[#2DD4BF]">تم</span>
                ) : (
                  <span className="text-xs text-[#94A3B8]">+{anchor.pointsReward}</span>
                )}
              </div>
            </button>
          ))}
        </div>

        {completedCount === visibleAnchors.length && visibleAnchors.length > 0 && (
          <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs text-[#2DD4BF]">
            <span>أتممت خطوات هذه الكتلة بهدوء — توازن رائع.</span>
          </div>
        )}
      </section>

      {/* Progressive Disclosure: Optional Pinned Quick Widgets Drawer */}
      {quickWidgetsSlot}

      {/* Liquid Glass Single-Line Contextual Links (Insights + Closest Wishlist) */}
      <section
        aria-label="روابط المتابعة السريعة"
        className="mizan-card rounded-3xl divide-y divide-white/[0.07] overflow-hidden"
      >
        <button
          type="button"
          data-testid="open-insights-link"
          onClick={() => {
            hapticsService.selection();
            onOpenInsights();
          }}
          className="w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3 text-right hover:bg-white/[0.03] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <BarChart3 className="h-4 w-4 text-[#2DD4BF] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-[#F8FAFC]">
                البصيرة والتحليل الأسبوعي
              </span>
              <span className="block text-[11px] text-[#94A3B8] truncate">
                تأمل Gemini · رسوم العادات · كفاءة التركيز
              </span>
            </div>
          </div>
          <ChevronLeft className="h-4 w-4 text-[#64748B] shrink-0" aria-hidden="true" />
        </button>

        {closestWishlist && wishlistEval && (
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              onOpenWishlist();
            }}
            className="w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3 text-right hover:bg-white/[0.03] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              {wishlistEval.isUnlocked ? (
                <Unlock className="h-4 w-4 text-[#E5B869] shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="h-4 w-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#F8FAFC] truncate">
                  {closestWishlist.name}
                </span>
                <span className="block text-[11px] text-[#94A3B8] tabular-nums truncate">
                  أقرب أمنية · {formatCurrencySAR(closestWishlist.price, closestWishlist.currency)} · {wishlistEval.progressPercent}%
                </span>
              </div>
            </div>
            <ChevronLeft className="h-4 w-4 text-[#64748B] shrink-0" aria-hidden="true" />
          </button>
        )}
      </section>

      {/* Peak-End Rule: Calm Evening Soul Pulse Check-in */}
      <SoulPulseCard todayPulse={dailyClarity.todaySoulPulse} onLogSoulPulse={onLogSoulPulse} />
    </div>
  );
};
