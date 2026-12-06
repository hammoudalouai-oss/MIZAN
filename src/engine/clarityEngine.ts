import type { MizanState } from '../types/mizan';
import { adjustDailyFocusCap } from './focusEngine';
import { getLocalDateKeyForLocation } from './prayerEngine';
import { isoToLocalDateKey, localDateKey } from '../utils/dateKey';

export interface ClarityVisualProfile {
  normalized: number;
  fogOpacity: number;
  mistBlurPx: number;
  goldWeight: number;
  tealWeight: number;
  edgeSharpness: number;
  ambientGlowOpacity: number;
  label: string;
  subtitle: string;
}

export interface DailyClarityBreakdown {
  score: number;
  visualProfile: ClarityVisualProfile;
  prayersDone: number;
  prayersTarget: number;
  prayersPercent: number;
  habitsDone: number;
  habitsTotal: number;
  habitsPercent: number;
  focusDone: number;
  focusTarget: number;
  focusPercent: number;
  todaySoulPulse: {
    moodId: SoulPulseMoodId;
    emoji: string;
    label: string;
    clarityDelta: number;
    loggedAt: string;
  } | null;
}

export type SoulPulseMoodId =
  | 'serene'
  | 'grateful'
  | 'steady'
  | 'tired'
  | 'heavy';

export interface SoulPulseMoodMeta {
  id: SoulPulseMoodId;
  emoji: string;
  label: string;
  subtitle: string;
  clarityDelta: number;
  pointsDelta: number;
}

export const SOUL_PULSE_MOODS: SoulPulseMoodMeta[] = [
  {
    id: 'serene',
    emoji: '🌿',
    label: 'سكينة',
    subtitle: 'قلب مطمئن وصفاء حاضر',
    clarityDelta: 5,
    pointsDelta: 10,
  },
  {
    id: 'grateful',
    emoji: '✨',
    label: 'امتنان',
    subtitle: 'لحظات شكر ورضا جميل',
    clarityDelta: 4,
    pointsDelta: 8,
  },
  {
    id: 'steady',
    emoji: '🌤️',
    label: 'اتزان',
    subtitle: 'يوم هادئ وخطوات متزنة',
    clarityDelta: 2,
    pointsDelta: 5,
  },
  {
    id: 'tired',
    emoji: '🌙',
    label: 'إرهاق',
    subtitle: 'الراحة جزء من توازنك',
    clarityDelta: 0,
    pointsDelta: 4,
  },
  {
    id: 'heavy',
    emoji: '🌧️',
    label: 'ثِقل',
    subtitle: 'تسمية الشعور تخفف وطأته',
    clarityDelta: -3,
    pointsDelta: 3,
  },
];

export interface WeeklyHealthHabitPoint {
  dateKey: string;
  dayLabel: string;
  completed: number;
  target: number;
  isToday: boolean;
}

export interface TimeBlockGreeting {
  greeting: string;
  blockTitle: string;
  blockSubtitle: string;
  periodKey: 'morning' | 'midday' | 'evening' | 'night';
}

export function clampClarity(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function applyClarityDelta(current: number, delta: number): number {
  return clampClarity(current + delta);
}

/**
 * Computes atmospheric visual parameters and calm zero-shame Arabic copy
 * for any clarity score from 0 to 100.
 */
export function getClarityVisualProfile(clarity: number): ClarityVisualProfile {
  const clamped = clampClarity(clarity);
  const t = clamped / 100;

  // High clarity (75-100): luminous gold & teal, sharp crystalline edges, zero fog
  // Low clarity (0-40): layered slate fog, frosted softness, calm stillness
  const fogOpacity = Math.max(0, Math.min(0.88, Math.pow(1 - t, 1.45) * 0.88));
  const mistBlurPx = Math.max(0, (1 - t) * 7.5);
  const goldWeight = Math.max(0.08, Math.pow(t, 1.35));
  const tealWeight = Math.max(0.15, Math.min(1, 0.2 + t * 0.8));
  const edgeSharpness = 0.25 + t * 0.75;
  const ambientGlowOpacity = 0.14 + t * 0.56;

  if (clamped >= 75) {
    return {
      normalized: t,
      fogOpacity,
      mistBlurPx,
      goldWeight,
      tealWeight,
      edgeSharpness,
      ambientGlowOpacity,
      label: 'صفاء كريستالي',
      subtitle: 'توازنك حاضر بوضوح وهدوء',
    };
  }

  if (clamped >= 45) {
    return {
      normalized: t,
      fogOpacity,
      mistBlurPx,
      goldWeight,
      tealWeight,
      edgeSharpness,
      ambientGlowOpacity,
      label: 'اتزان يتشكّل',
      subtitle: 'خطواتك الهادئة تصنع الفارق',
    };
  }

  if (clamped >= 15) {
    return {
      normalized: t,
      fogOpacity,
      mistBlurPx,
      goldWeight,
      tealWeight,
      edgeSharpness,
      ambientGlowOpacity,
      label: 'بداية الصفاء',
      subtitle: 'خطوة واحدة صغيرة تكفي لإضاءة يومك',
    };
  }

  return {
    normalized: t,
    fogOpacity,
    mistBlurPx,
    goldWeight,
    tealWeight,
    edgeSharpness,
    ambientGlowOpacity,
    label: 'ضباب هادئ',
    subtitle: 'لا بأس — يمكنك البدء بهدوء من هذه اللحظة',
  };
}

export function getTimeBlockGreeting(name: string, now: Date = new Date()): TimeBlockGreeting {
  const safeName = name.trim() || 'صديقي';
  const hour = now.getHours();

  if (hour >= 4 && hour < 12) {
    return {
      greeting: `صباح الصفاء، ${safeName}`,
      blockTitle: 'كتلة الصباح',
      blockSubtitle: '٣ خطوات هادئة لافتتاح يومك بثبات',
      periodKey: 'morning',
    };
  }

  if (hour >= 12 && hour < 17) {
    return {
      greeting: `طاب يومك، ${safeName}`,
      blockTitle: 'كتلة الظهيرة',
      blockSubtitle: 'التركيز على ما يهم الآن فقط',
      periodKey: 'midday',
    };
  }

  if (hour >= 17 && hour < 22) {
    return {
      greeting: `مساء السكينة، ${safeName}`,
      blockTitle: 'كتلة المساء',
      blockSubtitle: 'إغلاق اليوم بخطوات خفيفة ومتزنة',
      periodKey: 'evening',
    };
  }

  return {
    greeting: `ليلة هادئة، ${safeName}`,
    blockTitle: 'كتلة السكون الليلي',
    blockSubtitle: 'تهدئة الذهن والاستعداد ليوم صافٍ',
    periodKey: 'night',
  };
}

/**
 * Computes a weighted daily Clarity Score (0-100) from:
 * - Prayer check-ins (40%)
 * - Daily habits & anchors (30%)
 * - Completed focus sessions (30%)
 */
export function computeDailyClarityBreakdown(
  state: MizanState,
  now: Date = new Date()
): DailyClarityBreakdown {
  const todayKey = localDateKey(now);
  const prayerDateKey = getLocalDateKeyForLocation(state.spirit.location, now);

  // 1. Prayer Check-ins (40%)
  const prayersTarget = Math.max(1, state.spirit.activePrayerCount || 5);
  const todayRecords = state.spirit.dailyLogs[prayerDateKey]?.records ?? {};
  let prayerCredit = 0;
  let prayersDone = 0;
  for (const entry of Object.values(todayRecords)) {
    if (!entry) continue;
    if (entry.quality === 'congregation' || entry.quality === 'on_time') {
      prayersDone += 1;
      prayerCredit += 1;
    } else if (entry.quality === 'late') {
      prayersDone += 1;
      prayerCredit += 0.65;
    }
  }
  const prayersRatio = Math.min(1, prayerCredit / prayersTarget);
  const prayersPercent = Math.round(prayersRatio * 100);

  // 2. Daily Habits & Anchors (30%)
  const recoveryHabits = state.health.habits ?? [];
  const recoveryDone = recoveryHabits.filter(
    (h) => h.lastCompletedDate === todayKey || h.lastCompletedDate === prayerDateKey
  ).length;
  const anchors = state.anchors ?? [];
  const anchorsDone = anchors.filter((a) => a.completed).length;
  const hydrationLoggedToday = (state.body.hydrationLogs ?? []).some(
    (h) => (h.dateKey === todayKey || h.dateKey === prayerDateKey) && h.completed
  );

  const habitsTotal = recoveryHabits.length + anchors.length + 1;
  const habitsDone = recoveryDone + anchorsDone + (hydrationLoggedToday ? 1 : 0);
  const habitsRatio = habitsTotal > 0 ? Math.min(1, habitsDone / habitsTotal) : 0;
  const habitsPercent = Math.round(habitsRatio * 100);

  // 3. Completed Focus Sessions (30%)
  const latestSleep = state.body.sleepLogs[0]?.hours ?? 7;
  const burnout = adjustDailyFocusCap(latestSleep, state.lifeEvents, now);
  const focusTarget = Math.max(1, burnout.recommendedCap);
  const focusDone = (state.focus.completedBlocks ?? []).filter((b) => {
    const day = isoToLocalDateKey(b.completedAt);
    return day === todayKey || day === prayerDateKey;
  }).length;
  const activeBonus = state.focus.activeSession.active ? 0.35 : 0;
  const focusRatio = Math.min(1, (focusDone + activeBonus) / focusTarget);
  const focusPercent = Math.min(100, Math.round((focusDone / focusTarget) * 100));

  // 4. Daily End-of-Day Soul Pulse Mood Check-in
  const todayPulseEvent = [...(state.lifeEvents ?? [])]
    .reverse()
    .find((ev) => {
      if (ev.domain !== 'spirit' || !ev.eventType.startsWith('soul_pulse_')) {
        return false;
      }
      const evDay = isoToLocalDateKey(ev.createdAt);
      return evDay === todayKey || evDay === prayerDateKey;
    });

  const matchedMood = todayPulseEvent
    ? SOUL_PULSE_MOODS.find(
        (m) => `soul_pulse_${m.id}` === todayPulseEvent.eventType
      ) ?? null
    : null;

  const todaySoulPulse =
    todayPulseEvent && matchedMood
      ? {
          moodId: matchedMood.id,
          emoji: matchedMood.emoji,
          label: matchedMood.label,
          clarityDelta: todayPulseEvent.clarityDelta,
          loggedAt: todayPulseEvent.createdAt,
        }
      : null;

  const soulPulseBonus = todaySoulPulse ? todaySoulPulse.clarityDelta : 0;
  const rawWeightedScore =
    prayersRatio * 40 + habitsRatio * 30 + focusRatio * 30 + soulPulseBonus;
  const score = clampClarity(rawWeightedScore);

  return {
    score,
    visualProfile: getClarityVisualProfile(score),
    prayersDone,
    prayersTarget,
    prayersPercent,
    habitsDone,
    habitsTotal,
    habitsPercent,
    focusDone,
    focusTarget,
    focusPercent,
    todaySoulPulse,
  };
}

const ARABIC_WEEKDAY_SHORT = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

/**
 * Builds a 7-day trend of completed health habits (from 6 days ago through today)
 * using health_habit_completed lifeEvents and habit lastCompletedDate records.
 */
export function computeWeeklyHealthHabitsTrend(
  state: MizanState,
  now: Date = new Date()
): WeeklyHealthHabitPoint[] {
  const habits = state.health.habits ?? [];
  const target = Math.max(1, habits.length);
  const eventsByDay = new Map<string, number>();

  for (const ev of state.lifeEvents ?? []) {
    if (ev.domain === 'health' && ev.eventType === 'health_habit_completed') {
      const key = isoToLocalDateKey(ev.createdAt);
      eventsByDay.set(key, (eventsByDay.get(key) ?? 0) + 1);
    }
  }

  const habitDatesCount = new Map<string, number>();
  for (const h of habits) {
    if (h.lastCompletedDate) {
      habitDatesCount.set(
        h.lastCompletedDate,
        (habitDatesCount.get(h.lastCompletedDate) ?? 0) + 1
      );
    }
  }

  const prayerTodayKey = getLocalDateKeyForLocation(state.spirit.location, now);
  const points: WeeklyHealthHabitPoint[] = [];

  for (let offset = 6; offset >= 0; offset--) {
    const dayDate = new Date(now.getTime() - offset * 24 * 3600_000);
    const dateKey = localDateKey(dayDate);
    const isToday = offset === 0;
    const fromEvents = eventsByDay.get(dateKey) ?? 0;
    const fromHabits = isToday
      ? Math.max(
          habitDatesCount.get(dateKey) ?? 0,
          habitDatesCount.get(prayerTodayKey) ?? 0
        )
      : habitDatesCount.get(dateKey) ?? 0;

    points.push({
      dateKey,
      dayLabel: isToday ? 'اليوم' : ARABIC_WEEKDAY_SHORT[dayDate.getUTCDay()],
      completed: Math.max(fromEvents, fromHabits),
      target,
      isToday,
    });
  }

  return points;
}

