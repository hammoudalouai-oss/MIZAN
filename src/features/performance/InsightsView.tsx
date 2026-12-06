import React from 'react';
import {
  Activity,
  ChevronLeft,
  Clock,
  Database,
  Feather,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  Target,
} from 'lucide-react';
import { HealthHabitsTrendChart } from '../../components/widgets/HealthHabitsTrendChart';
import type { WeeklyHealthHabitPoint } from '../../engine/clarityEngine';
import type { WeeklyFocusEfficiency } from '../../engine/focusEngine';
import { computeSevenDomainBalance } from '../../engine/toolsEngine';
import { hapticsService } from '../../services/hapticsService';
import type { MizanState } from '../../types/mizan';
import { WeeklyDiagnosisCard } from '../weekly_diagnosis/WeeklyDiagnosisCard';

export interface WeeklyReflectionPayload {
  text: string;
  eventsAnalyzed: number;
  generatedAt: string;
}

export interface FocusSuggestionsPayload {
  patternSummary: string;
  recommendedWindows: Array<{
    timeWindow: string;
    periodLabel: string;
    reason: string;
    confidence: string;
  }>;
  idealBlockNote: string;
  blocksAnalyzed: number;
  generatedAt: string;
}

interface InsightsViewProps {
  state: MizanState;
  dailyClarityScore: number;
  weeklyHealthHabits: WeeklyHealthHabitPoint[];
  weeklyFocusEfficiency: WeeklyFocusEfficiency;
  weeklyLifeEventsCount: number;
  weeklyReflection: WeeklyReflectionPayload | null;
  reflectionLoading: boolean;
  reflectionError: string | null;
  onGenerateWeeklyReflection: () => void;
  focusSuggestions: FocusSuggestionsPayload | null;
  suggestionsLoading: boolean;
  suggestionsError: string | null;
  onSuggestFocusTimes: () => void;
  onStartFocusBlock: () => void;
  onOpenFocusSegment: () => void;
  onOpenAiStudio?: () => void;
  onRefreshWeeklyDiagnosis: () => Promise<void> | void;
}

export const InsightsView: React.FC<InsightsViewProps> = ({
  state,
  dailyClarityScore,
  weeklyHealthHabits,
  weeklyFocusEfficiency,
  weeklyLifeEventsCount,
  weeklyReflection,
  reflectionLoading,
  reflectionError,
  onGenerateWeeklyReflection,
  focusSuggestions,
  suggestionsLoading,
  suggestionsError,
  onSuggestFocusTimes,
  onStartFocusBlock,
  onOpenFocusSegment,
  onOpenAiStudio,
  onRefreshWeeklyDiagnosis,
}) => {
  const domainBalance = React.useMemo(() => computeSevenDomainBalance(state), [state]);
  const [correlationOpen, setCorrelationOpen] = React.useState(false);
  const [shareCopied, setShareCopied] = React.useState(false);

  const avgSleepHours = React.useMemo(() => {
    const logs = state.body.sleepLogs.slice(0, 7);
    if (logs.length === 0) return null;
    return Math.round((logs.reduce((s, l) => s + l.hours, 0) / logs.length) * 10) / 10;
  }, [state.body.sleepLogs]);

  const correlationHeadline =
    avgSleepHours !== null && avgSleepHours < 6.5
      ? `اكتشفنا نمطاً: متوسط نومك (${avgSleepHours} س) قد يفسّر تذبذب التركيز`
      : `اكتشفنا نمطاً: أتممت ${weeklyFocusEfficiency.completedSessions} جلسة تركيز بإنجاز ${dailyClarityScore}%`;

  const handleCopySafeShareCard = () => {
    const safeSummary = [
      `ملخص أسبوعي — مِيزَان`,
      `• إنجاز اليوم: ${dailyClarityScore}%`,
      `• جلسات التركيز هذا الأسبوع: ${weeklyFocusEfficiency.completedSessions} (${weeklyFocusEfficiency.totalMinutes} دقيقة)`,
      `• سلسلة الثبات: ${state.spirit.consecutiveAnchorDays} أيام`,
    ].join('\n');
    try {
      void navigator.clipboard?.writeText(safeSummary);
      setShareCopied(true);
      hapticsService.success();
      setTimeout(() => setShareCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-4 pb-4" data-testid="insights-view">
      {/* #5 Value-First Correlation & Privacy-Safe Share Card */}
      <section className="mizan-card rounded-3xl p-5 space-y-3 border border-[#2DD4BF]/25">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#2DD4BF]">كشف النمط الأسبوعي</p>
            <h2 className="text-xs font-semibold text-[#F8FAFC] mt-0.5">
              {correlationHeadline}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setCorrelationOpen((v) => !v);
            }}
            className="shrink-0 px-2.5 py-1 rounded-xl bg-white/[0.06] text-[11px] font-medium text-[#E5B869]"
          >
            {correlationOpen ? 'إخفاء' : 'كشف السبب'}
          </button>
        </div>

        {correlationOpen && (
          <p className="text-xs leading-relaxed text-[#CBD5E1] bg-[#0B0F14]/70 rounded-2xl p-3 border border-white/[0.06]">
            {avgSleepHours !== null && avgSleepHours < 6.5
              ? `خلال آخر 7 أيام كان متوسط نومك ${avgSleepHours} ساعات. رفع النوم فوق 7 ساعات يرفع عادة كفاءة جلسات التركيز في اليوم التالي.`
              : `أنجزت ${weeklyFocusEfficiency.completedSessions} جلسات (${weeklyFocusEfficiency.totalMinutes} دقيقة) مع سلسلة ثبات ${state.spirit.consecutiveAnchorDays} أيام. الاستمرار على خطوة واحدة ثابتة أهم من الكمية.`}
          </p>
        )}

        <button
          type="button"
          onClick={handleCopySafeShareCard}
          className="w-full min-h-[38px] rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] font-medium text-[#CBD5E1] hover:border-[#2DD4BF]/40 transition-colors"
        >
          {shareCopied
            ? 'تم نسخ بطاقة الإنجاز الآمنة ✓ (بدون أي بيانات خاصة)'
            : 'نسخ بطاقة الإنجاز الآمنة للمشاركة'}
        </button>
      </section>
      {onOpenAiStudio && (
        <button
          type="button"
          onClick={() => {
            hapticsService.selection();
            onOpenAiStudio();
          }}
          className="w-full liquid-glass-elevated rounded-3xl p-4 flex items-center justify-between gap-3 text-right hover:border-[#2DD4BF]/40 active:scale-[0.985] transition-all"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-10 w-10 shrink-0 rounded-2xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/30 flex items-center justify-center text-[#2DD4BF]">
              <Database className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-[#F8FAFC] truncate">
                التحليل الشامل لكل بيانات مِيزَان
              </span>
              <span className="block text-[11px] text-[#94A3B8] truncate">
                تحليل مترابط عبر Gemini للصلوات، التركيز، النوم، الصحة والمال
              </span>
            </div>
          </div>
          <ChevronLeft className="h-4 w-4 text-[#2DD4BF] shrink-0" aria-hidden="true" />
        </button>
      )}

      {/* 1. Weekly Reflection + Focus Block Efficiency + AI Deep Work Times */}
      <section
        aria-label="تأمل الأسبوع"
        data-testid="weekly-reflection-card"
        className="mizan-card rounded-3xl p-5 space-y-4 border border-[#E5B869]/20"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 shrink-0 rounded-xl bg-[#E5B869]/12 border border-[#E5B869]/25 flex items-center justify-center text-[#E5B869]">
              <Feather className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#F8FAFC] truncate">
                تأمل الأسبوع · البصيرة
              </h2>
              <p className="text-[11px] text-[#94A3B8] tabular-nums">
                قراءة {weeklyLifeEventsCount} حركة خلال 7 أيام · الصفاء {dailyClarityScore}%
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={reflectionLoading}
            onClick={onGenerateWeeklyReflection}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#E5B869]/15 border border-[#E5B869]/35 text-[11px] font-semibold text-[#E5B869] hover:bg-[#E5B869]/25 active:scale-95 transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50 whitespace-nowrap"
          >
            {reflectionLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>يتأمل...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{weeklyReflection ? 'تحديث' : 'تأمل الآن'}</span>
              </>
            )}
          </button>
        </div>

        {reflectionError && (
          <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/10 border border-[#E5B869]/25 rounded-xl px-3 py-2">
            {reflectionError}
          </p>
        )}

        {weeklyReflection ? (
          <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
            <p className="text-xs leading-relaxed text-[#E2E8F0] pt-2">
              {weeklyReflection.text}
            </p>
            <p className="text-[11px] text-[#8191A6] tabular-nums">
              خلاصة روحية عبر Gemini · {weeklyReflection.eventsAnalyzed} حركة
            </p>
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-[#94A3B8] pt-2 border-t border-white/[0.06]">
            اضغط «تأمل الآن» لقراءة أحداث أسبوعك ({weeklyLifeEventsCount} حركة) واستخراج خلاصة هادئة من ٣ جمل تعينك على الثبات.
          </p>
        )}

        {/* Focus Block Efficiency Breakdown vs. Pyramid Goals */}
        <div
          data-testid="weekly-reflection-focus-efficiency"
          className="border-t border-white/[0.06] pt-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Target className="h-3.5 w-3.5 text-[#2DD4BF] shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                كفاءة كتل التركيز مقابل هرم الأهداف
              </span>
            </div>
            <span
              dir="ltr"
              className="text-xs font-bold tabular-nums text-[#2DD4BF] shrink-0"
            >
              {weeklyFocusEfficiency.efficiencyPercent}%
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <div
              style={{ width: `${weeklyFocusEfficiency.efficiencyPercent}%` }}
              className="h-full rounded-full bg-gradient-to-l from-[#E5B869] to-[#2DD4BF] transition-all duration-500"
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-x-reverse divide-white/[0.06] pt-1">
            <div className="pe-3">
              <p className="text-[11px] text-[#94A3B8]">الجلسات المنجزة / المخططة</p>
              <p
                dir="ltr"
                className="text-sm font-semibold text-[#F8FAFC] tabular-nums mt-0.5 inline-block"
              >
                {weeklyFocusEfficiency.completedSessions} / {weeklyFocusEfficiency.plannedSessions}
              </p>
              <p className="text-[11px] text-[#8191A6] tabular-nums">
                {weeklyFocusEfficiency.totalMinutes} دقيقة عمل عميق
              </p>
            </div>

            <div className="ps-3">
              <p className="text-[11px] text-[#94A3B8]">توافق هدف الهرم الأسبوعي</p>
              <p
                dir="ltr"
                className="text-sm font-semibold text-[#E5B869] tabular-nums mt-0.5 inline-block"
              >
                {weeklyFocusEfficiency.pyramidAlignmentPercent}%
              </p>
              <p className="text-[11px] text-[#8191A6] tabular-nums">
                {weeklyFocusEfficiency.alignedWithWeeklyGoal}/{weeklyFocusEfficiency.completedSessions} جلسة مرتبطة
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
            <span className="truncate">
              هدف الأسبوع:{' '}
              <strong className="font-medium text-[#CBD5E1]">
                {weeklyFocusEfficiency.weeklyGoalTitle}
              </strong>
            </span>
            <button
              type="button"
              onClick={onOpenFocusSegment}
              className="min-h-[36px] text-[#2DD4BF] hover:underline whitespace-nowrap shrink-0 font-medium"
            >
              هرم الأهداف ({weeklyFocusEfficiency.pyramidDefinedLevels}/5)
            </button>
          </div>
        </div>

        {/* AI Deep Work Time-of-Day Recommendations */}
        <div
          data-testid="weekly-reflection-focus-suggestions"
          className="border-t border-white/[0.06] pt-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Clock className="h-3.5 w-3.5 text-[#E5B869] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                  أفضل أوقات العمل العميق بالذكاء الاصطناعي
                </p>
                <p className="text-[11px] text-[#94A3B8] tabular-nums">
                  تحليل {state.focus.completedBlocks.length} جلسة تركيز مكتملة
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="suggest-focus-times-btn"
              disabled={suggestionsLoading}
              onClick={onSuggestFocusTimes}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 text-[11px] font-semibold text-[#2DD4BF] hover:bg-[#2DD4BF]/20 active:scale-95 transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50 whitespace-nowrap"
            >
              {suggestionsLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>يحلل النمط...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{focusSuggestions ? 'تحديث الأوقات' : 'اقترح أوقاتاً'}</span>
                </>
              )}
            </button>
          </div>

          {suggestionsError && (
            <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/10 border border-[#E5B869]/25 rounded-xl px-3 py-2">
              {suggestionsError}
            </p>
          )}

          {focusSuggestions ? (
            <div className="space-y-2.5">
              {focusSuggestions.patternSummary && (
                <p className="text-xs leading-relaxed text-[#CBD5E1]">
                  {focusSuggestions.patternSummary}
                </p>
              )}

              <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                {focusSuggestions.recommendedWindows.map((win, idx) => (
                  <div key={`${win.timeWindow}-${idx}`} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        dir="ltr"
                        className="text-xs font-semibold text-[#2DD4BF] tabular-nums"
                      >
                        {win.timeWindow}
                      </span>
                      <span className="text-[11px] text-[#94A3B8] whitespace-nowrap">
                        {win.periodLabel} · {win.confidence}
                      </span>
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-[#CBD5E1]">
                      {win.reason}
                    </p>
                  </div>
                ))}
              </div>

              {focusSuggestions.idealBlockNote && (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <p className="text-[11px] text-[#94A3B8] leading-snug flex-1">
                    {focusSuggestions.idealBlockNote}
                  </p>
                  {!state.focus.activeSession.active && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticsService.medium();
                        onStartFocusBlock();
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#0F766E]/45 border border-[#2DD4BF]/35 text-[11px] font-semibold text-[#F8FAFC] flex items-center gap-1.5 shrink-0 active:scale-95 transition-all whitespace-nowrap"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>ابدأ 50د</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-[11.5px] leading-relaxed text-[#94A3B8]">
              اضغط «اقترح أوقاتاً» ليحلل Gemini توقيت جلساتك المكتملة ويوصي بأفضل نوافذ التركيز العميق خلال يومك.
            </p>
          )}
        </div>
      </section>

      {/* 2. 7-Day Health Habits Trend (Recharts) */}
      <section className="mizan-card rounded-3xl p-5 space-y-2">
        <HealthHabitsTrendChart data={weeklyHealthHabits} />
      </section>

      {/* 3. Smart Weekly Diagnosis */}
      <WeeklyDiagnosisCard
        lifeEvents={state.lifeEvents}
        savedReport={state.weeklyDiagnosis}
        onRefreshDiagnosis={onRefreshWeeklyDiagnosis}
      />

      {/* 4. 7-Domain Weekly Balance */}
      <section className="mizan-card rounded-3xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#F8FAFC]">
            توازن الأركان السبعة (آخر 7 أيام)
          </h3>
        </div>
        <div className="space-y-2.5">
          {domainBalance.map((item) => (
            <div key={item.domain} className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#CBD5E1]">{item.label}</span>
                <span dir="ltr" className="tabular-nums text-[#94A3B8]">
                  {item.scorePercent}% · {item.count}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  style={{
                    width: `${item.scorePercent}%`,
                    backgroundColor: item.accentHex,
                  }}
                  className="h-full rounded-full transition-all duration-500"
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
