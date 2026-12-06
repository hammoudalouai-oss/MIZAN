import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Check,
  ChevronLeft,
  Loader2,
  Lock,
  Radar,
  Send,
  Shield,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { buildIntentScopedContext } from '../../engine/aiContextEngine';
import { evaluateGoalProximity } from '../../engine/goalProximityEngine';
import { getHijriFastingNote } from '../../engine/prayerEngine';
import {
  describeExecutedActions,
  runTodayAiCommand,
  type MizanAiAction,
} from '../../services/aiCommandEngine';
import { toolsStorage } from '../../services/toolsStorage';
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
  onOpenAiStudio?: () => void;
  onExecuteAiActions?: (actions: MizanAiAction[]) => void;
  onAddCustomAnchor?: (title: string, cueLabel: string) => void;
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
  onOpenAiStudio,
  onExecuteAiActions,
  onAddCustomAnchor,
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
  const goalProximity = evaluateGoalProximity(state);

  // Rule of 3: strictly at most 3 starter actions visible in current block
  const visibleAnchors: StarterAnchor[] = state.anchors.slice(0, 3);
  const completedCount = visibleAnchors.filter((a) => a.completed).length;
  const nextAnchorId = visibleAnchors.find((a) => !a.completed)?.id ?? null;
  const [pulseExpanded, setPulseExpanded] = React.useState(false);
  const [showAllAnchorsInColdStart, setShowAllAnchorsInColdStart] = React.useState(false);
  const [customAnchorOpen, setCustomAnchorOpen] = React.useState(false);
  const [customAnchorTitle, setCustomAnchorTitle] = React.useState('');
  const [customAnchorCue, setCustomAnchorCue] = React.useState('بعد صلاة المغرب');
  const hijriFreshStart = getHijriFastingNote();
  const masteryTier =
    state.points >= 600
      ? 'راسخ'
      : state.points >= 300
        ? 'متّزن'
        : state.points >= 120
          ? 'مواظب'
          : 'مبتدئ هادئ';
  const totalFocusMinutesInvested = state.focus.completedBlocks.length * 50;
  const livingMirrorState =
    dailyClarity.score === 0
      ? 'ضباب هادئ — خذ نفساً وابدأ بخطوة صغيرة متى شئت'
      : dailyClarity.score >= 80
        ? 'سماء صافية — إيقاعك اليوم في أوج توازنه'
        : dailyClarity.score >= 40
          ? 'فجر متصاعد — كل خطوة هادئة تزيد وضوح يومك'
          : 'بداية لطيفة — مرآتك تستجيب لخطواتك الأولى';
  const [aiInput, setAiInput] = React.useState('');
  const [aiBusy, setAiBusy] = React.useState(false);
  const [aiReply, setAiReply] = React.useState<{
    text: string;
    executed: string[];
    source: string;
  } | null>(null);

  const handleRunTodayCommand = async (overrideText?: string) => {
    const query = (overrideText ?? aiInput).trim();
    if (!query || aiBusy) return;
    hapticsService.light();
    setAiBusy(true);
    if (!overrideText) setAiInput('');
    try {
      const toolsState = toolsStorage.load();
      const scoped = buildIntentScopedContext(query, state, toolsState);
      const result = await runTodayAiCommand(query, state, scoped.contextText);
      if (result.actions.length > 0) {
        onExecuteAiActions?.(result.actions);
        hapticsService.success();
      }
      setAiReply({
        text: result.reply,
        executed: describeExecutedActions(result.actions, state),
        source: result.sourceLabel,
      });
    } finally {
      setAiBusy(false);
    }
  };
  const isColdStartZero = dailyClarity.score === 0 && completedCount === 0;
  const displayedAnchors =
    isColdStartZero && !showAllAnchorsInColdStart
      ? visibleAnchors.slice(0, 1)
      : visibleAnchors;
  const [guideDismissed, setGuideDismissed] = React.useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem('mizan:v1:quick_guide_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const dismissQuickGuide = () => {
    hapticsService.selection();
    setGuideDismissed(true);
    try {
      window.localStorage.setItem('mizan:v1:quick_guide_dismissed', '1');
    } catch {
      // ignore storage errors
    }
  };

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
    <div className="space-y-6 pb-10">
      {/* Calm 1-Row Header: Greeting + Sync + Single Focus Shield CTA */}
      <header className="flex items-center justify-between gap-3 pt-2 pb-1">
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
          <span>إيقاف التشتت</span>
        </button>
      </header>

      {/* Simple 3-Step Quick Guide for Everyday Clarity (Dismissible) */}
      {!guideDismissed && (
        <section
          aria-label="دليل البداية السريعة"
          className="mizan-card rounded-3xl p-5 border border-[#2DD4BF]/20 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-[#2DD4BF]">
              كيف تستخدم ميزان في ٣ خطوات بسيطة؟
            </h2>
            <button
              type="button"
              onClick={dismissQuickGuide}
              aria-label="إغلاق الدليل السريع"
              className="min-h-[32px] min-w-[32px] rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <ol className="space-y-1.5 text-xs text-[#CBD5E1] leading-relaxed">
            <li>
              <strong className="text-[#F8FAFC]">١. سجّل صلواتك ومهامك:</strong> اضغط على أي خطوة بالأسفل لإنجازها وكسب النقاط.
            </li>
            <li>
              <strong className="text-[#F8FAFC]">٢. راقب يومك:</strong> الدائرة في الأعلى تجمع تقدمك في الصلاة والعادات والتركيز.
            </li>
            <li>
              <strong className="text-[#F8FAFC]">٣. تشتّت؟</strong> اضغط «إيقاف التشتت» أو استخدم «الحماية» في الشريط السفلي.
            </li>
          </ol>
        </section>
      )}

      {/* Contextual Proactive Radar (only rendered when triggered) */}
      <AnimatePresence>
        {radarAlert && (
          <motion.section
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className={`mizan-card rounded-3xl p-5 space-y-3.5 border ${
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
                className="min-h-[44px] min-w-[44px] -mt-2 -me-2 flex items-center justify-center rounded-xl text-[#8191A6] hover:text-[#CBD5E1]"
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
        className="flex flex-col items-center space-y-4 py-2"
      >
        <div
          role="progressbar"
          aria-valuenow={dailyClarity.score}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`إنجاز اليوم ${dailyClarity.score}%`}
        >
          <ClarityMirror clarity={dailyClarity.score} size={192} interactive />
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
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-baseline gap-2.5">
            <span
              dir="ltr"
              className="text-4xl font-bold tracking-tight text-[#F8FAFC] tabular-nums"
            >
              {dailyClarity.score}%
            </span>
            <span className="text-sm font-semibold text-[#E5B869]">
              {dailyClarity.visualProfile.label}
            </span>
          </div>
          <p className="text-xs text-[#94A3B8] tabular-nums text-center">
            <span className="text-[#E5B869] font-medium">{state.points} نقطة</span>
            <span className="text-white/20 mx-1.5" aria-hidden="true">·</span>
            <span className="text-[#2DD4BF] font-medium">المرتبة: {masteryTier}</span>
            <span className="text-white/20 mx-1.5" aria-hidden="true">·</span>
            <span>{livingMirrorState}</span>
          </p>
          {/* #6 Sunk Cost Investment Bank (Honest Cumulative Ledger) */}
          {(totalFocusMinutesInvested > 0 || state.body.workouts.length > 0) && (
            <p className="text-[11px] text-[#8191A6] tabular-nums text-center">
              رصيدك المستثمر: {Math.round(totalFocusMinutesInvested / 60 * 10) / 10} س تركيز · {state.body.workouts.length} تمارين · {state.spirit.consecutiveAnchorDays} أيام ثبات
            </p>
          )}
        </div>

        {/* #2 Ethical Fresh-Start & Identity Banner */}
        {(hijriFreshStart || dailyClarity.score === 0) && (
          <div className="w-full rounded-2xl bg-[#E5B869]/[0.07] border border-[#E5B869]/20 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0 text-right">
              <p className="text-xs font-semibold text-[#E5B869]">
                {hijriFreshStart ? `بداية متجددة · ${hijriFreshStart}` : 'بداية متجددة بدون ضغط'}
              </p>
              <p className="text-[11px] text-[#CBD5E1] mt-0.5">
                اختر خطوة 5 دقائق تناسب الشخص المنضبط الذي تبنيه — بدون محاسبة على الأمس.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRunTodayCommand('ابدأ تركيز')}
              className="shrink-0 min-h-[34px] px-3 rounded-xl bg-[#E5B869]/20 text-[11px] font-semibold text-[#E5B869]"
            >
              5 دقائق الآن
            </button>
          </div>
        )}

        {/* Liquid Glass 3-Domain Daily Progress Strip */}
        <div className="liquid-glass-pill w-full rounded-2xl grid grid-cols-3 divide-x divide-x-reverse divide-white/[0.06] p-1.5">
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

          <motion.button
            layoutId="domain-card-focus"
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
          </motion.button>
        </div>

        {dailyClarity.todaySoulPulse && (
          <div
            data-testid="clarity-soul-pulse-reflection"
            className="w-full flex items-center justify-between gap-2 text-xs text-[#94A3B8] px-1"
          >
            <span className="truncate">
              مزاجك اليوم:{' '}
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
              className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.05] border border-[#E5B869]/35 text-xs font-semibold text-[#E5B869] hover:bg-[#E5B869]/15 active:scale-95 transition-all whitespace-nowrap shrink-0"
            >
              احتفال
            </button>
          </div>
        )}
      </section>

      {/* AI COMMAND CENTER: Essential 1-Bar App Controller on Home */}
      <motion.section
        layoutId="ai-studio-bridge"
        aria-label="مساعد مِيزَان الذكي"
        className="mizan-card rounded-3xl p-5 space-y-3.5 border border-[#2DD4BF]/25"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-4 w-4 text-[#2DD4BF] shrink-0" aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[#F8FAFC] truncate">
              تحكّم بالتطبيق عبر الذكاء الاصطناعي
            </h2>
          </div>
          {onOpenAiStudio && (
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                onOpenAiStudio();
              }}
              className="text-[11px] font-medium text-[#E5B869] hover:underline shrink-0"
            >
              فتح الاستوديو
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={aiInput}
            onChange={(e) => setAiInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleRunTodayCommand();
              }
            }}
            placeholder="اكتب أي شيء: صليت الظهر، نمت 7 ساعات، صرفت 800 دج..."
            className="flex-1 h-11 rounded-2xl bg-[#0B0F14]/85 border border-white/[0.08] px-3.5 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] outline-none focus:border-[#2DD4BF]/55"
          />
          <button
            type="button"
            disabled={aiBusy || !aiInput.trim()}
            onClick={() => void handleRunTodayCommand()}
            aria-label="تنفيذ الأمر الذكي"
            className="h-11 w-11 shrink-0 rounded-2xl bg-[#2DD4BF] text-[#0B0F14] flex items-center justify-center disabled:opacity-40 active:scale-95 transition-all shadow-[0_6px_20px_rgba(45,212,191,0.25)]"
          >
            {aiBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(dailyClarity.prayersDone === 0
            ? ['صليت الفجر', 'ابدأ تركيز']
            : ['نمت 7 ساعات', 'شربت 2 لتر ماء']
          ).map((cmd) => (
            <button
              key={cmd}
              type="button"
              disabled={aiBusy}
              onClick={() => void handleRunTodayCommand(cmd)}
              className="rounded-xl bg-white/[0.04] border border-white/[0.07] hover:border-[#2DD4BF]/40 px-2.5 py-1.5 text-[11px] text-[#CBD5E1] transition-colors disabled:opacity-40"
            >
              {cmd}
            </button>
          ))}
        </div>

        {aiBusy && (
          <div className="rounded-2xl bg-[#0B0F14]/75 border border-[#2DD4BF]/25 p-3.5 space-y-2 animate-pulse">
            <div className="h-3 w-28 rounded-full bg-[#2DD4BF]/20" />
            <div className="h-2.5 w-3/4 rounded-full bg-white/[0.08]" />
          </div>
        )}

        {!aiBusy && aiReply && (
          <div className="rounded-2xl bg-[#0B0F14]/75 border border-white/[0.06] p-3.5 space-y-2">
            {aiReply.executed.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {aiReply.executed.map((item) => (
                  <span
                    key={item}
                    className="rounded-lg bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 px-2 py-1 text-[11px] font-medium text-[#2DD4BF]"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
            <p className="text-xs leading-relaxed text-[#E2E8F0] whitespace-pre-wrap">
              {aiReply.text}
            </p>
            <p className="text-[11px] text-[#8191A6]">{aiReply.source}</p>
          </div>
        )}
      </motion.section>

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
      <section className="mizan-card rounded-3xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[#F8FAFC]">
              {isColdStartZero ? 'خطوة واحدة فقط لتبدأ' : timeInfo.blockTitle}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-1">
              {isColdStartZero
                ? 'ابدأ بهذه الخطوة الخفيفة بدون ضغط أو قوائم طويلة'
                : 'اضغط على أي مهمة لإنجازها وكسب النقاط'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onAddCustomAnchor && (
              <button
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setCustomAnchorOpen((v) => !v);
                }}
                className="text-[11px] font-medium text-[#2DD4BF] hover:underline"
              >
                {customAnchorOpen ? 'إغلاق' : '+ خطوة بموعد'}
              </button>
            )}
            <span className="text-xs font-medium text-[#94A3B8] tabular-nums">
              {completedCount} / {visibleAnchors.length}
            </span>
          </div>
        </div>

        {customAnchorOpen && onAddCustomAnchor && (
          <div className="rounded-2xl bg-[#0B0F14]/80 border border-[#2DD4BF]/25 p-3.5 space-y-2.5">
            <input
              type="text"
              value={customAnchorTitle}
              onChange={(e) => setCustomAnchorTitle(e.target.value)}
              placeholder="اكتب خطوتك الخاصة (مثلاً: قراءة صفحتين)..."
              className="w-full h-10 rounded-xl bg-[#131A22] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] outline-none"
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customAnchorCue}
                onChange={(e) => setCustomAnchorCue(e.target.value)}
                placeholder="الموعد / التذكير (مثلاً: بعد المغرب)"
                className="flex-1 h-10 rounded-xl bg-[#131A22] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] outline-none"
              />
              <button
                type="button"
                disabled={!customAnchorTitle.trim()}
                onClick={() => {
                  hapticsService.success();
                  onAddCustomAnchor(customAnchorTitle, customAnchorCue);
                  setCustomAnchorTitle('');
                  setCustomAnchorOpen(false);
                }}
                className="h-10 px-4 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold disabled:opacity-40"
              >
                حفظ
              </button>
            </div>
          </div>
        )}

        <div className="divide-y divide-white/[0.05]">
          {displayedAnchors.map((anchor) => {
            const isNextAction = anchor.id === nextAnchorId;
            return (
              <button
                key={anchor.id}
                type="button"
                onClick={() => onCompleteAnchor(anchor.id)}
                disabled={anchor.completed}
                className={`w-full min-h-[68px] py-4 px-3 -mx-3 rounded-2xl first:pt-3 last:pb-3 flex items-center justify-between gap-4 text-right transition-all ${
                  anchor.completed
                    ? 'cursor-default opacity-65'
                    : isNextAction
                      ? 'cursor-pointer bg-[#2DD4BF]/[0.05] active:scale-[0.985] group'
                      : 'cursor-pointer active:scale-[0.985] group'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
                      anchor.completed
                        ? 'bg-[#2DD4BF] border-[#2DD4BF] text-[#0B0F14] shadow-[0_0_14px_rgba(45,212,191,0.35)]'
                        : isNextAction
                          ? 'border-[#E5B869]/80 bg-[#E5B869]/10 group-hover:border-[#2DD4BF]'
                          : 'border-white/20 bg-white/[0.02] group-hover:border-[#2DD4BF]/70'
                    }`}
                  >
                    {anchor.completed && <Check className="h-4 w-4 stroke-[2.8]" />}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p
                        className={`text-[14px] font-medium transition-colors ${
                          anchor.completed ? 'text-[#94A3B8] line-through' : 'text-[#F1F5F9]'
                        }`}
                      >
                        {anchor.title}
                      </p>
                      {isNextAction && (
                        <span className="rounded-md bg-[#E5B869]/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#E5B869] shrink-0">
                          الخطوة التالية
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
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
            );
          })}
        </div>

        {isColdStartZero && visibleAnchors.length > 1 && (
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setShowAllAnchorsInColdStart((v) => !v);
            }}
            className="w-full py-2 text-center text-xs text-[#94A3B8] hover:text-[#CBD5E1] transition-colors"
          >
            {showAllAnchorsInColdStart
              ? 'إخفاء المهام الإضافية'
              : `عرض باقي خطوات اليوم (${visibleAnchors.length - 1})`}
          </button>
        )}

        {goalProximity.dynamicHelp.kind !== 'OnTrack' && (
          <div className="rounded-2xl bg-[#0B0F14]/70 border border-white/[0.07] p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#E5B869]">
                {goalProximity.dynamicHelp.title}
              </p>
              <p className="text-[11px] text-[#94A3B8] mt-0.5">
                {goalProximity.dynamicHelp.hint}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const cmd =
                  goalProximity.dynamicHelp.kind === 'MakeEasierAction'
                    ? goalProximity.dynamicHelp.templateCommand
                    : goalProximity.dynamicHelp.kind === 'MakeHarderAction'
                      ? goalProximity.dynamicHelp.stretchCommand
                      : '';
                if (cmd) void handleRunTodayCommand(cmd);
              }}
              className="shrink-0 min-h-[36px] px-3 rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/40 text-[11px] font-semibold text-[#2DD4BF]"
            >
              {goalProximity.dynamicHelp.kind === 'MakeEasierAction' ? 'تبسيط وتنفيذ' : 'تحدي +1'}
            </button>
          </div>
        )}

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
        className="mizan-card rounded-3xl divide-y divide-white/[0.05] overflow-hidden"
      >
        <button
          type="button"
          data-testid="open-insights-link"
          onClick={() => {
            hapticsService.selection();
            onOpenInsights();
          }}
          className="w-full min-h-[64px] px-5 py-4 flex items-center justify-between gap-3.5 text-right hover:bg-white/[0.03] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <BarChart3 className="h-4 w-4 text-[#2DD4BF] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-[#F8FAFC]">
                ملخص الأسبوع والتقارير
              </span>
              <span className="block text-[11px] text-[#94A3B8] truncate">
                كيف قضيت أسبوعك وتطور عاداتك
              </span>
            </div>
          </div>
          <ChevronLeft className="h-4 w-4 text-[#8191A6] shrink-0" aria-hidden="true" />
        </button>

        {closestWishlist && wishlistEval && (
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              onOpenWishlist();
            }}
            className="w-full min-h-[64px] px-5 py-4 flex items-center justify-between gap-3.5 text-right hover:bg-white/[0.03] transition-colors"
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
            <ChevronLeft className="h-4 w-4 text-[#8191A6] shrink-0" aria-hidden="true" />
          </button>
        )}
      </section>

      {/* Peak-End Rule: Calm Evening Soul Pulse Check-in (collapses once logged today) */}
      {dailyClarity.todaySoulPulse && !pulseExpanded ? (
        <button
          type="button"
          onClick={() => {
            hapticsService.selection();
            setPulseExpanded(true);
          }}
          className="w-full mizan-card rounded-2xl px-5 py-4 flex items-center justify-between gap-3 text-xs text-[#94A3B8] hover:text-[#F8FAFC] transition-colors"
        >
          <span>
            مزاجك اليوم:{' '}
            <strong className="text-[#F8FAFC] font-medium">
              {dailyClarity.todaySoulPulse.emoji} {dailyClarity.todaySoulPulse.label}
            </strong>
          </span>
          <span className="text-[11px] text-[#2DD4BF]">تحديث</span>
        </button>
      ) : (
        <SoulPulseCard
          todayPulse={dailyClarity.todaySoulPulse}
          onLogSoulPulse={(moodId, note) => {
            onLogSoulPulse(moodId, note);
            setPulseExpanded(false);
          }}
        />
      )}
    </div>
  );
};
