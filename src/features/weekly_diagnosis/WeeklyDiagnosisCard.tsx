import React, { useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { generateLocalWeeklyDiagnosis } from '../../engine/weeklyDiagnosisEngine';
import { hapticsService } from '../../services/hapticsService';
import type { LifeEvent, WeeklyDiagnosisReport } from '../../types/mizan';

interface WeeklyDiagnosisCardProps {
  lifeEvents: LifeEvent[];
  savedReport: WeeklyDiagnosisReport | null;
  onRefreshDiagnosis: () => Promise<void> | void;
  compact?: boolean;
}

export const WeeklyDiagnosisCard: React.FC<WeeklyDiagnosisCardProps> = ({
  lifeEvents,
  savedReport,
  onRefreshDiagnosis,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(!compact);
  const [loading, setLoading] = useState(false);

  const report = useMemo(() => {
    if (savedReport) return savedReport;
    return generateLocalWeeklyDiagnosis(lifeEvents);
  }, [savedReport, lifeEvents]);

  const handleRefresh = async () => {
    setLoading(true);
    hapticsService.selection();
    try {
      await onRefreshDiagnosis();
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="mizan-card rounded-3xl p-4.5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E5B869]/12 border border-[#E5B869]/25 text-[#E5B869]">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-[#F8FAFC] truncate">
              التشخيص الأسبوعي الذكي
            </h3>
            <p className="text-[11px] text-[#94A3B8] truncate">
              {report.narrativeSource === 'gemini_enhanced'
                ? 'خلاصة معززة بـ Gemini · آخر 7 أيام'
                : 'قراءة محلية فورية · آخر 7 أيام'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            aria-label="تحديث التشخيص الأسبوعي"
            className="min-h-[34px] px-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] font-medium text-[#2DD4BF] flex items-center gap-1 whitespace-nowrap active:scale-95 transition-all"
          >
            <RefreshCw
              className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>تحديث</span>
          </button>

          {compact && (
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                setExpanded((v) => !v);
              }}
              aria-label={expanded ? 'طي التشخيص' : 'عرض التفاصيل'}
              className="h-[34px] w-[34px] rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#94A3B8]"
            >
              {expanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Unboxed 7-day metrics row */}
      <div className="flex items-center justify-between gap-2 text-xs tabular-nums px-1">
        <div>
          <span className="text-[#64748B]">النشاط: </span>
          <span className="font-semibold text-[#F8FAFC]">{report.totalEvents} حركة</span>
        </div>
        <span className="text-white/15" aria-hidden="true">
          ·
        </span>
        <div>
          <span className="text-[#64748B]">النقاط: </span>
          <span className="font-semibold text-[#E5B869]">+{report.totalPointsEarned}</span>
        </div>
        <span className="text-white/15" aria-hidden="true">
          ·
        </span>
        <div>
          <span className="text-[#64748B]">الصفاء: </span>
          <span
            className={`font-semibold ${
              report.netClarityDelta >= 0 ? 'text-[#2DD4BF]' : 'text-[#94A3B8]'
            }`}
          >
            {report.netClarityDelta >= 0
              ? `+${report.netClarityDelta}%`
              : `${report.netClarityDelta}%`}
          </span>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-[#CBD5E1] bg-[#0B0F14]/70 rounded-2xl p-3 border border-white/[0.05]">
        {report.summaryNarrative}
      </p>

      {expanded && (
        <div className="space-y-3 pt-1">
          {/* Strongest Pillar & Top Friction */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-[#2DD4BF]/[0.07] border border-[#2DD4BF]/25 p-3">
              <div className="flex items-center gap-1 text-[10.5px] text-[#2DD4BF]">
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
                <span>أقوى ركيزة</span>
              </div>
              <p className="text-xs font-semibold text-[#F8FAFC] mt-1 truncate">
                {report.strongestDomain ? report.strongestDomain.label : 'قيد التشكل'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#64748B]/12 border border-[#64748B]/30 p-3">
              <div className="flex items-center gap-1 text-[10.5px] text-[#CBD5E1]">
                <Sparkles className="h-3 w-3 text-[#E5B869]" aria-hidden="true" />
                <span>نقطة الاحتكاك</span>
              </div>
              <p className="text-xs font-semibold text-[#F8FAFC] mt-1 truncate">
                {report.topFrictionTag ? report.topFrictionTag.tag : 'توازن هادئ'}
              </p>
            </div>
          </div>

          {/* Keep / Drop / Change Triad */}
          <div className="space-y-2">
            <div className="rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3">
              <span className="text-[10.5px] font-semibold text-[#2DD4BF]">
                حافظ على (Keep)
              </span>
              <p className="text-xs text-[#E2E8F0] mt-0.5 leading-relaxed">
                {report.keepAction}
              </p>
            </div>

            <div className="rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3">
              <span className="text-[10.5px] font-semibold text-[#E5B869]">
                أوقف بهدوء (Drop)
              </span>
              <p className="text-xs text-[#E2E8F0] mt-0.5 leading-relaxed">
                {report.dropAction}
              </p>
            </div>

            <div className="rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3">
              <span className="text-[10.5px] font-semibold text-[#94A3B8]">
                عدّل للأسبوع القادم (Change)
              </span>
              <p className="text-xs text-[#E2E8F0] mt-0.5 leading-relaxed">
                {report.changeAction}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
