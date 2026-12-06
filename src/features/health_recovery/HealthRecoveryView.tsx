import React, { useState } from 'react';
import {
  Activity,
  Check,
  HeartPulse,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  CONTEXT_FLAG_LABELS,
  SYMPTOM_META,
  analyzeHealthTriggers,
} from '../../engine/healthEngine';
import { hapticsService } from '../../services/hapticsService';
import { localDateKey } from '../../utils/dateKey';
import type {
  DailySleepLog,
  GhostPhotoCategory,
  HealthContextFlag,
  HealthState,
  HealthSymptomId,
  LifeEvent,
} from '../../types/mizan';
import { GhostCamera } from './GhostCamera';

interface HealthRecoveryViewProps {
  health: HealthState;
  lifeEvents: LifeEvent[];
  sleepLogs: DailySleepLog[];
  onToggleHidePhotos: () => void;
  onSaveGhostPhoto: (category: GhostPhotoCategory, dataUrl: string) => void;
  onDeleteGhostPhoto: (photoId: string) => void;
  onToggleContextFlag: (flag: HealthContextFlag) => void;
  onLogSymptom: (symptom: HealthSymptomId) => void;
  onCompleteHabit: (habitId: string) => void;
  onSkipHabit: (habitId: string) => void;
}

const SYMPTOMS_LIST: HealthSymptomId[] = [
  'skin_fatigue',
  'hair_fall',
  'headache_lethargy',
  'digestion_upset',
];

const CONTEXT_FLAGS_LIST: HealthContextFlag[] = [
  'late_sugar',
  'low_sleep',
  'low_hydration',
  'late_night',
];

export const HealthRecoveryView: React.FC<HealthRecoveryViewProps> = ({
  health,
  lifeEvents,
  sleepLogs,
  onToggleHidePhotos,
  onSaveGhostPhoto,
  onDeleteGhostPhoto,
  onToggleContextFlag,
  onLogSymptom,
  onCompleteHabit,
  onSkipHabit,
}) => {
  const [recentNotice, setRecentNotice] = useState<string | null>(null);
  const todayKey = localDateKey();

  const insights = analyzeHealthTriggers(health.symptoms, lifeEvents, sleepLogs);

  return (
    <div className="space-y-5 pb-4">
      {/* 1. Ghost Overlay Progress Camera */}
      <GhostCamera
        photos={health.photos}
        hideByDefault={health.hidePhotosByDefault}
        onToggleHideByDefault={onToggleHidePhotos}
        onSavePhoto={onSaveGhostPhoto}
        onDeletePhoto={onDeleteGhostPhoto}
      />

      {/* 2. Silent Trigger Detective (2-Tap Symptom Logger + 72h Analysis) */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Search className="h-4.5 w-4.5 text-[#E5B869]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">مكتشف المسببات الصامت</h2>
            <p className="text-[11px] text-[#8191A6]">
              يفحص آخر 72 ساعة لربط الأعراض بالنوم والسكريات والترطيب
            </p>
          </div>
        </div>

        {/* Quick Context Flags */}
        <div className="space-y-1.5">
          <p className="text-[11px] text-[#94A3B8]">سياق اليوم (اختياري قبل تسجيل العرض)</p>
          <div className="flex flex-wrap gap-1.5">
            {CONTEXT_FLAGS_LIST.map((flag) => {
              const active = health.dailyContextFlags.includes(flag);
              return (
                <button
                  key={flag}
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    onToggleContextFlag(flag);
                  }}
                  className={`h-8 px-2.5 rounded-xl text-[11px] font-medium transition-all ${
                    active
                      ? 'bg-[#E5B869]/18 border border-[#E5B869]/50 text-[#F8FAFC]'
                      : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                  }`}
                >
                  {CONTEXT_FLAG_LABELS[flag]}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2-Tap Symptom Buttons */}
        <div className="grid grid-cols-2 gap-2">
          {SYMPTOMS_LIST.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => {
                hapticsService.light();
                onLogSymptom(sym);
                setRecentNotice(`تم تسجيل «${SYMPTOM_META[sym].label}» وتحليل آخر 72 ساعة.`);
              }}
              className="min-h-[46px] rounded-2xl px-3 bg-white/[0.04] border border-white/[0.08] hover:border-[#2DD4BF]/45 text-xs font-medium text-[#F1F5F9] flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <Activity className="h-3.5 w-3.5 text-[#2DD4BF] shrink-0" aria-hidden="true" />
              <span>{SYMPTOM_META[sym].label}</span>
            </button>
          ))}
        </div>

        {recentNotice && (
          <p className="text-xs text-[#2DD4BF] leading-relaxed">{recentNotice}</p>
        )}

        {/* Plain-Arabic Correlations */}
        {insights.length > 0 && (
          <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
            <p className="text-xs font-semibold text-[#E5B869]">الارتباطات المكتشفة</p>
            {insights.map((ins) => (
              <div
                key={ins.symptom}
                className="rounded-2xl bg-[#0B0F14]/80 border border-white/[0.07] p-3.5 space-y-1"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#F8FAFC]">{ins.symptomLabel}</span>
                  <span className="text-[#8191A6] tabular-nums">{ins.occurrences} مرات</span>
                </div>
                <p className="text-xs leading-relaxed text-[#CBD5E1]">{ins.summaryText}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Health Habit Escalation Ladder */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <HeartPulse className="h-4.5 w-4.5 text-[#2DD4BF]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">سلّم عادات التعافي</h2>
            <p className="text-[11px] text-[#8191A6]">
              تبدأ مقترحة، وترتقي لضرورية مع إضافة مستلزماتها للأمنيات عند الحاجة
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          {health.habits.map((habit) => {
            const doneToday = habit.lastCompletedDate === todayKey;
            const isEssential = habit.tier === 'essential';

            return (
              <div
                key={habit.id}
                className={`rounded-2xl p-3.5 border space-y-2.5 ${
                  isEssential
                    ? 'bg-[#E5B869]/[0.07] border-[#E5B869]/35'
                    : 'bg-white/[0.025] border-white/[0.06]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span
                        className={
                          isEssential
                            ? 'text-[#E5B869] font-semibold'
                            : 'text-[#2DD4BF] font-medium'
                        }
                      >
                        {isEssential ? 'ضرورية الآن' : 'مقترحة'}
                      </span>
                      {habit.injectedToWishlist && (
                        <span className="text-[#94A3B8]">· أُضيف مستلزمها للأمنيات</span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#F8FAFC] mt-0.5">
                      {habit.title}
                    </p>
                  </div>

                  {isEssential && (
                    <ShieldAlert
                      className="h-4 w-4 text-[#E5B869] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={doneToday}
                    onClick={() => {
                      hapticsService.success();
                      onCompleteHabit(habit.id);
                    }}
                    className={`flex-1 min-h-[38px] rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
                      doneToday
                        ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]'
                        : 'bg-[#2DD4BF] text-[#0B0F14] font-semibold active:scale-95'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{doneToday ? 'تمت اليوم' : 'تم اليوم (+15)'}</span>
                  </button>

                  {!doneToday && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticsService.selection();
                        onSkipHabit(habit.id);
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-white/[0.05] text-[11px] text-[#94A3B8] hover:text-[#CBD5E1]"
                    >
                      تخطي ({habit.skipCount}/3)
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
          <Sparkles className="h-3.5 w-3.5 text-[#E5B869] shrink-0" aria-hidden="true" />
          <span>تخطي العادة 3 مرات أو تكرار العرض يرقّيها إلى ضرورية ويضيف منتجها للمستوى 1.</span>
        </div>
      </section>
    </div>
  );
};
