import type { MizanState } from '../types/mizan';
import { authFetch, readJsonSafe } from '../services/apiClient';
import { computeDailyClarityBreakdown } from './clarityEngine';

export interface RemoteGoalProximityConfig {
  expectedProgressPerAction: number; // default 0.25
  makeEasierThreshold: number; // default -0.10
  makeHarderThreshold: number; // default 0.15
}

export const DEFAULT_PROXIMITY_CONFIG: RemoteGoalProximityConfig = {
  expectedProgressPerAction: 0.25,
  makeEasierThreshold: -0.1,
  makeHarderThreshold: 0.15,
};

export type DynamicHelpAction =
  | {
      kind: 'MakeEasierAction';
      title: string;
      hint: string;
      templateCommand: string;
    }
  | {
      kind: 'MakeHarderAction';
      title: string;
      hint: string;
      stretchCommand: string;
    }
  | {
      kind: 'OnTrack';
      title: string;
      hint: string;
    };

export interface GoalProximitySnapshot {
  proximity: number; // 0.0 .. 1.0
  expectedProgress: number; // 0.0 .. 1.0
  delta: number;
  goalLabel: string;
  dynamicHelp: DynamicHelpAction;
}

export interface SmartSaveOffer {
  offerType: 'extra_time_boost' | 'free_retry_shield';
  headline: string;
  description: string;
  ctaLabel: string;
  bonusMinutes: number;
}

const REMOTE_CFG_CACHE_KEY = 'mizan:v1:goal_proximity_cfg';

export async function fetchGoalProximityConfig(): Promise<RemoteGoalProximityConfig> {
  try {
    const res = await authFetch('/api/config/goal-proximity');
    const data = await readJsonSafe<Partial<RemoteGoalProximityConfig>>(res);
    if (res.ok && typeof data?.expectedProgressPerAction === 'number') {
      const cfg: RemoteGoalProximityConfig = {
        expectedProgressPerAction: data.expectedProgressPerAction,
        makeEasierThreshold: data.makeEasierThreshold ?? -0.1,
        makeHarderThreshold: data.makeHarderThreshold ?? 0.15,
      };
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(REMOTE_CFG_CACHE_KEY, JSON.stringify(cfg));
      }
      return cfg;
    }
  } catch {
    // offline fallback
  }
  if (typeof window !== 'undefined') {
    try {
      const cached = window.localStorage.getItem(REMOTE_CFG_CACHE_KEY);
      if (cached) return JSON.parse(cached) as RemoteGoalProximityConfig;
    } catch {
      // ignore
    }
  }
  return DEFAULT_PROXIMITY_CONFIG;
}

/**
 * Candy Crush passProximity adaptation:
 * Evaluates 0.0..1.0 closeness to finishing today's core loop goal
 * and compares actual vs expected progress per action.
 */
export function evaluateGoalProximity(
  state: MizanState,
  config: RemoteGoalProximityConfig = DEFAULT_PROXIMITY_CONFIG,
  now: Date = new Date()
): GoalProximitySnapshot {
  const daily = computeDailyClarityBreakdown(state, now);
  const anchorsDone = state.anchors.filter((a) => a.completed).length;
  const anchorsTotal = Math.max(1, state.anchors.length);

  const totalUnits = daily.prayersTarget + daily.habitsTotal + daily.focusTarget + anchorsTotal;
  const doneUnits = daily.prayersDone + daily.habitsDone + daily.focusDone + anchorsDone;

  const proximity = Math.max(0, Math.min(1, Number((doneUnits / Math.max(1, totalUnits)).toFixed(3))));
  const expectedProgress = Math.max(
    0.1,
    Math.min(1, Number(((doneUnits + 1) * config.expectedProgressPerAction * 0.5).toFixed(3)))
  );
  const delta = Number((proximity - expectedProgress).toFixed(3));

  const nextAnchor = state.anchors.find((a) => !a.completed);
  const goalLabel = state.focus.pyramid.week || nextAnchor?.title || 'هدف اليوم';

  let dynamicHelp: DynamicHelpAction;
  if (delta < config.makeEasierThreshold) {
    dynamicHelp = {
      kind: 'MakeEasierAction',
      title: 'تبسيط الخطوة التالية (مساعدة ذكية)',
      hint: nextAnchor
        ? `اضغط لتنفيذ نسخة خفيفة من «${nextAnchor.title}» في 5 دقائق فقط.`
        : 'ابدأ بشرب كوب ماء أو جلسة تركيز قصيرة 10 دقائق.',
      templateCommand: nextAnchor ? 'انهيت المهمة' : 'شربت 1 لتر ماء',
    };
  } else if (delta > config.makeHarderThreshold && proximity < 1) {
    dynamicHelp = {
      kind: 'MakeHarderAction',
      title: 'تحدي إضافي للحفاظ على الزخم',
      hint: 'أداؤك متقدم عن المتوقع! أضف جلسة تركيز قصيرة أو صفحتين قرآن.',
      stretchCommand: 'قرأت 2 صفحة قرآن',
    };
  } else {
    dynamicHelp = {
      kind: 'OnTrack',
      title: 'إيقاعك متوازن مع هدف اليوم',
      hint: `تبقى ${Math.round((1 - proximity) * 100)}% لإغلاق دائرة اليوم.`,
    };
  }

  return {
    proximity,
    expectedProgress,
    delta,
    goalLabel,
    dynamicHelp,
  };
}

/**
 * Smart Save when a user is about to quit/fail an active focus block or streak.
 */
export function buildSmartSaveOffer(params: {
  proximity: number; // 0..1
  losingStreak: number;
  timeInvestedMinutes: number;
  weeklyRank?: number;
}): SmartSaveOffer {
  if (params.proximity > 0.8) {
    return {
      offerType: 'extra_time_boost',
      headline: 'أنت على بُعد خطوة واحدة من الإنجاز!',
      description: `أنهيت ${Math.round(params.proximity * 100)}% من الجلسة (${params.timeInvestedMinutes} دقيقة مستثمرة${params.losingStreak > 0 ? ` · سلسلتك ${params.losingStreak} أيام` : ''}). خذ تمديداً مجانياً 5 دقائق لإتمامها.`,
      ctaLabel: 'تمديد مجاني +5 دقائق',
      bonusMinutes: 5,
    };
  }

  return {
    offerType: 'free_retry_shield',
    headline: 'توقّف آمن بدون خسارة',
    description: `استثمرت ${params.timeInvestedMinutes} دقيقة حتى الآن. يمكنك أخذ استراحة قصيرة وإعادة المحاولة مجاناً بدون فقدان سلسلتك.`,
    ctaLabel: 'حفظ التقدم وإعادة لاحقاً',
    bonusMinutes: 0,
  };
}
