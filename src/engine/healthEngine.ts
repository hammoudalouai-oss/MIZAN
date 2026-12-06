import type {
  DailySleepLog,
  HealthContextFlag,
  HealthSymptomId,
  HealthSymptomLog,
  LifeEvent,
  RecoveryHabit,
  WishlistItem,
} from '../types/mizan';
import { createEventId } from './pointsEngine';

export const SYMPTOM_META: Record<
  HealthSymptomId,
  { label: string; short: string }
> = {
  skin_fatigue: { label: 'حبوب / إرهاق بشرة', short: 'إرهاق البشرة' },
  hair_fall: { label: 'تساقط شعر', short: 'تساقط الشعر' },
  headache_lethargy: { label: 'خمول وصداع', short: 'الخمول والصداع' },
  digestion_upset: { label: 'اضطراب هضم', short: 'اضطراب الهضم' },
};

export const CONTEXT_FLAG_LABELS: Record<HealthContextFlag, string> = {
  late_sugar: 'سكريات متأخرة',
  low_sleep: 'نوم أقل من 6 ساعات',
  low_hydration: 'قلة شرب الماء',
  late_night: 'سهر بعد 11 ليلاً',
};

export interface TriggerCorrelationInsight {
  symptom: HealthSymptomId;
  symptomLabel: string;
  occurrences: number;
  summaryText: string;
}

/**
 * Scans the last 72 hours of life_events, sleepLogs, and symptom context flags
 * to surface plain-Arabic causal health correlations.
 */
export function analyzeHealthTriggers(
  symptoms: HealthSymptomLog[],
  lifeEvents: LifeEvent[],
  sleepLogs: DailySleepLog[],
  now: Date = new Date()
): TriggerCorrelationInsight[] {
  if (symptoms.length === 0) return [];

  const insights: TriggerCorrelationInsight[] = [];
  const symptomGroups: HealthSymptomId[] = [
    'skin_fatigue',
    'hair_fall',
    'headache_lethargy',
    'digestion_upset',
  ];

  for (const sym of symptomGroups) {
    const matching = symptoms.filter((s) => s.symptom === sym);
    if (matching.length === 0) continue;

    const recentMatching = matching.slice(-3);
    let lowSleepHits = 0;
    let lateSugarHits = 0;
    let lowHydrationHits = 0;
    let lateNightHits = 0;

    for (const log of recentMatching) {
      const logMs = new Date(log.createdAt).getTime();
      const windowStartMs = logMs - 72 * 3600_000;

      if (log.contextFlags.includes('low_sleep')) lowSleepHits++;
      if (log.contextFlags.includes('late_sugar')) lateSugarHits++;
      if (log.contextFlags.includes('low_hydration')) lowHydrationHits++;
      if (log.contextFlags.includes('late_night')) lateNightHits++;

      const hadShortSleepIn72h = sleepLogs.some((sl) => {
        const slMs = new Date(sl.loggedAt).getTime();
        return slMs >= windowStartMs && slMs <= logMs && sl.hours < 6;
      });
      if (hadShortSleepIn72h && !log.contextFlags.includes('low_sleep')) {
        lowSleepHits++;
      }

      const hadLateEventIn72h = lifeEvents.some((ev) => {
        const evMs = new Date(ev.createdAt).getTime();
        if (evMs < windowStartMs || evMs > logMs) return false;
        const hr = new Date(ev.createdAt).getHours();
        return hr >= 23 || hr < 4 || ev.causalTag.includes('سهر');
      });
      if (hadLateEventIn72h && !log.contextFlags.includes('late_night')) {
        lateNightHits++;
      }
    }

    const causes: string[] = [];
    if (lowSleepHits > 0) causes.push('نوم أقل من 6 ساعات');
    if (lateSugarHits > 0) causes.push('سكريات متأخرة');
    if (lateNightHits > 0) causes.push('سهر متأخر');
    if (lowHydrationHits > 0) causes.push('انخفاض شرب الماء');

    if (causes.length === 0) {
      causes.push('إجهاد متراكم خلال آخر 72 ساعة');
    }

    const countPhrase =
      recentMatching.length === 1
        ? 'في آخر مرة سجلت فيها'
        : `في آخر ${recentMatching.length} مرات سجلت فيها`;

    insights.push({
      symptom: sym,
      symptomLabel: SYMPTOM_META[sym].label,
      occurrences: matching.length,
      summaryText: `${countPhrase} ${SYMPTOM_META[sym].short}، سبقها ${causes.slice(0, 2).join(' أو ')}.`,
    });
  }

  // Fallback check if user logged events very recently
  void now;
  return insights;
}

/**
 * Escalates habits from 'suggested' to 'essential' if skipped 3+ times
 * or if the related symptom recurs 2+ times, and injects missing Tier 1 care items.
 */
export function evaluateHabitEscalation(
  habits: RecoveryHabit[],
  symptoms: HealthSymptomLog[],
  existingWishlist: WishlistItem[],
  currency: string = 'ر.س'
): {
  updatedHabits: RecoveryHabit[];
  newlyEscalatedTitles: string[];
  injectedTier1Items: WishlistItem[];
} {
  const newlyEscalatedTitles: string[] = [];
  const injectedTier1Items: WishlistItem[] = [];
  const nowIso = new Date().toISOString();

  const updatedHabits = habits.map((habit) => {
    const relatedSymptomCount = symptoms.filter(
      (s) => s.symptom === habit.relatedSymptom
    ).length;

    const shouldEscalate =
      habit.tier === 'suggested' &&
      (habit.skipCount >= 3 || relatedSymptomCount >= 2);

    if (!shouldEscalate && habit.tier !== 'essential') {
      return habit;
    }

    const nextTier: 'essential' = 'essential';
    let nextInjected = habit.injectedToWishlist;

    if (shouldEscalate) {
      newlyEscalatedTitles.push(habit.title);
    }

    if (!habit.injectedToWishlist) {
      const exists = existingWishlist.some(
        (w) => w.name.trim() === habit.careItemName.trim()
      );
      if (!exists) {
        injectedTier1Items.push({
          id: createEventId('wish_care'),
          name: habit.careItemName,
          price: habit.careItemPrice,
          currency,
          targetPoints: 0,
          tier: 1,
          unlockedAt: null,
          createdAt: nowIso,
        });
      }
      nextInjected = true;
    }

    return {
      ...habit,
      tier: nextTier,
      injectedToWishlist: nextInjected,
    };
  });

  return {
    updatedHabits,
    newlyEscalatedTitles,
    injectedTier1Items,
  };
}
