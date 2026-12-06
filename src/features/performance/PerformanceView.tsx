import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BarChart3, Dumbbell, Target } from 'lucide-react';
import type { WeeklyHealthHabitPoint } from '../../engine/clarityEngine';
import type { WeeklyFocusEfficiency } from '../../engine/focusEngine';
import { hapticsService } from '../../services/hapticsService';
import type {
  BodyState,
  ExerciseSetEntry,
  FocusState,
  GoalPyramid,
  LifeEvent,
  MizanState,
  MuscleGroupId,
  PrayerLocation,
  WorkoutLog,
  WorkoutRating,
  WorkoutSplitId,
} from '../../types/mizan';
import { BodyLabView } from '../body_lab/BodyLabView';
import { FocusGpsView } from '../focus_gps/FocusGpsView';
import {
  type FocusSuggestionsPayload,
  InsightsView,
  type WeeklyReflectionPayload,
} from './InsightsView';
import type { MizanAzmBackupV3, TrainingProgramPlan } from '../../shared/training';

export type PerformanceSegmentId = 'body' | 'focus' | 'insights';

interface PerformanceViewProps {
  state: MizanState;
  body: BodyState;
  focus: FocusState;
  lifeEvents: LifeEvent[];
  location: PrayerLocation;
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
  onRefreshWeeklyDiagnosis: () => Promise<void> | void;
  onLogWorkout: (params: {
    split: WorkoutSplitId;
    muscles: MuscleGroupId[];
    rating: WorkoutRating;
    steps?: number;
    cardioMinutes?: number;
    exercises?: ExerciseSetEntry[];
  }) => void;
  onImportWorkouts: (workouts: WorkoutLog[]) => void;
  onRequestHandoffToken?: (rawToken: string) => { ok: boolean; message: string };
  onMergeBackupV3?: (
    backup: MizanAzmBackupV3
  ) => { workoutsAdded: number; setsAdded: number; customAdded: number };
  onAcceptDeload?: (reasons: string[]) => void;
  onDismissDeload?: () => void;
  onToggleAiProgramConsent?: (consent: boolean) => void;
  onSaveActiveProgram?: (plan: TrainingProgramPlan | null) => void;
  onLogSleepHours: (hours: number) => void;
  onToggleHydration: () => void;
  onUpdatePyramid: (pyramid: GoalPyramid) => void;
  onStartFocusBlock: () => void;
  onCancelFocusBlock: () => void;
  onSubmitDeliverable: (deliverable: string) => void;
  activeSegment?: PerformanceSegmentId;
  onChangeSegment?: (segment: PerformanceSegmentId) => void;
  onOpenAiStudio?: () => void;
}

export const PerformanceView: React.FC<PerformanceViewProps> = (props) => {
  const [localSegment, setLocalSegment] = useState<PerformanceSegmentId>('body');
  const segment = props.activeSegment ?? localSegment;
  const setSegment = (next: PerformanceSegmentId) => {
    setLocalSegment(next);
    props.onChangeSegment?.(next);
  };

  return (
    <div className="space-y-8 pb-8">
      <header className="pt-2 space-y-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
            الأداء والبصيرة
          </h1>
          <p className="text-xs text-[#94A3B8]">
            الجسد، التركيز العميق، والتقارير الأسبوعية الذكية
          </p>
        </div>

        {/* Liquid Glass 3-Segment Top Switcher */}
        <div className="liquid-glass-pill grid grid-cols-3 gap-1.5 p-2 rounded-2xl">
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setSegment('body');
            }}
            className={`relative min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              segment === 'body'
                ? 'text-[#2DD4BF]'
                : 'text-[#94A3B8] hover:text-[#CBD5E1]'
            }`}
          >
            {segment === 'body' && (
              <motion.span
                layoutId="performance-segment-pill"
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 rounded-xl liquid-glass-active"
              />
            )}
            <Dumbbell className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="relative z-10">الجسد</span>
          </button>

          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setSegment('focus');
            }}
            className={`relative min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              segment === 'focus'
                ? 'text-[#E5B869]'
                : 'text-[#94A3B8] hover:text-[#CBD5E1]'
            }`}
          >
            {segment === 'focus' && (
              <motion.span
                layoutId="performance-segment-pill"
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 rounded-xl liquid-glass-active"
              />
            )}
            <Target className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="relative z-10">التركيز</span>
          </button>

          <button
            type="button"
            data-testid="performance-insights-tab"
            onClick={() => {
              hapticsService.selection();
              setSegment('insights');
            }}
            className={`relative min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              segment === 'insights'
                ? 'text-[#2DD4BF]'
                : 'text-[#94A3B8] hover:text-[#CBD5E1]'
            }`}
          >
            {segment === 'insights' && (
              <motion.span
                layoutId="performance-segment-pill"
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 rounded-xl liquid-glass-active"
              />
            )}
            <BarChart3 className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="relative z-10">البصيرة</span>
          </button>
        </div>
      </header>

      <AnimatePresence mode="wait">
        <motion.div
          key={segment}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
      {segment === 'body' && (
        <BodyLabView
          body={props.body}
          dailyClarityScore={props.dailyClarityScore}
          onLogWorkout={props.onLogWorkout}
          onImportWorkouts={props.onImportWorkouts}
          onRequestHandoffToken={props.onRequestHandoffToken}
          onMergeBackupV3={props.onMergeBackupV3}
          onAcceptDeload={props.onAcceptDeload}
          onDismissDeload={props.onDismissDeload}
          onToggleAiProgramConsent={props.onToggleAiProgramConsent}
          onSaveActiveProgram={props.onSaveActiveProgram}
          onLogSleepHours={props.onLogSleepHours}
          onToggleHydration={props.onToggleHydration}
        />
      )}

      {segment === 'focus' && (
        <FocusGpsView
          focus={props.focus}
          sleepLogs={props.body.sleepLogs}
          lifeEvents={props.lifeEvents}
          location={props.location}
          onUpdatePyramid={props.onUpdatePyramid}
          onStartFocusBlock={props.onStartFocusBlock}
          onCancelFocusBlock={props.onCancelFocusBlock}
          onSubmitDeliverable={props.onSubmitDeliverable}
        />
      )}

      {segment === 'insights' && (
        <InsightsView
          state={props.state}
          dailyClarityScore={props.dailyClarityScore}
          weeklyHealthHabits={props.weeklyHealthHabits}
          weeklyFocusEfficiency={props.weeklyFocusEfficiency}
          weeklyLifeEventsCount={props.weeklyLifeEventsCount}
          weeklyReflection={props.weeklyReflection}
          reflectionLoading={props.reflectionLoading}
          reflectionError={props.reflectionError}
          onGenerateWeeklyReflection={props.onGenerateWeeklyReflection}
          focusSuggestions={props.focusSuggestions}
          suggestionsLoading={props.suggestionsLoading}
          suggestionsError={props.suggestionsError}
          onSuggestFocusTimes={props.onSuggestFocusTimes}
          onStartFocusBlock={props.onStartFocusBlock}
          onOpenFocusSegment={() => setSegment('focus')}
          onOpenAiStudio={props.onOpenAiStudio}
          onRefreshWeeklyDiagnosis={props.onRefreshWeeklyDiagnosis}
        />
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
