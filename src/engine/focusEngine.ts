import type { ActiveFocusSession, LifeEvent, MizanState, PrayerLocation } from '../types/mizan';
import {
  PRAYER_LABELS,
  calculatePrayerSchedule,
  formatPrayerClock,
} from './prayerEngine';
import { applySeasonCalibration } from './seasonEngine';
import { isoToLocalDateKey } from '../utils/dateKey';

export interface BurnoutGuardStatus {
  recommendedCap: number;
  baseCap: number;
  isReduced: boolean;
  reasonMessage: string | null;
}

export interface FocusRemainingSnapshot {
  isActive: boolean;
  isEnded: boolean;
  awaitingDeliverable: boolean;
  remainingMs: number;
  remainingMinutes: number;
  remainingSeconds: number;
  formattedClock: string;
  progressPercent: number;
  durationMinutes: number;
}

/**
 * Computes live remaining time and elapsed progress for an active 50-minute Deep Work session.
 */
export function getActiveFocusRemaining(
  activeSession: ActiveFocusSession,
  now: Date = new Date()
): FocusRemainingSnapshot {
  const durationMinutes = activeSession.durationMinutes || 50;
  const totalWindowSec = Math.max(60, durationMinutes * 60);

  if (!activeSession.active || !activeSession.endsAt) {
    return {
      isActive: false,
      isEnded: false,
      awaitingDeliverable: false,
      remainingMs: totalWindowSec * 1000,
      remainingMinutes: durationMinutes,
      remainingSeconds: 0,
      formattedClock: `${String(durationMinutes).padStart(2, '0')}:00`,
      progressPercent: 0,
      durationMinutes,
    };
  }

  const remainingMs = Math.max(0, new Date(activeSession.endsAt).getTime() - now.getTime());
  const totalSec = Math.ceil(remainingMs / 1000);
  const remainingMinutes = Math.floor(totalSec / 60);
  const remainingSeconds = totalSec % 60;
  const formattedClock = `${String(remainingMinutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
  const isEnded = remainingMs <= 0;
  const progressPercent = isEnded
    ? 100
    : Math.max(4, Math.min(100, Math.round(((totalWindowSec - totalSec) / totalWindowSec) * 100)));

  return {
    isActive: true,
    isEnded,
    awaitingDeliverable: activeSession.awaitingDeliverable,
    remainingMs,
    remainingMinutes,
    remainingSeconds,
    formattedClock,
    progressPercent,
    durationMinutes,
  };
}

/**
 * Automatically lowers recommended daily deep-work blocks if the user slept poorly
 * (< 6 hours) or had late-night activity for 3+ nights in the last 4 days.
 */
export function adjustDailyFocusCap(
  sleepHours: number,
  recentEvents: LifeEvent[],
  now: Date = new Date()
): BurnoutGuardStatus {
  const baseCap = 4;
  const cutoffMs = now.getTime() - 4 * 24 * 3600_000;

  const lateNightDates = new Set<string>();
  for (const evt of recentEvents) {
    const t = new Date(evt.createdAt).getTime();
    if (t < cutoffMs) continue;

    const hr = new Date(evt.createdAt).getHours();
    const isLateHour = hr >= 23 || hr < 4;
    const isLateTag =
      evt.causalTag.includes('سهر') ||
      evt.causalTag.includes('إرهاق') ||
      evt.eventType === 'late_night_risk';

    if (isLateHour || isLateTag) {
      lateNightDates.add(isoToLocalDateKey(evt.createdAt));
    }
  }

  if (sleepHours < 6 || lateNightDates.size >= 3) {
    return {
      recommendedCap: 2,
      baseCap,
      isReduced: true,
      reasonMessage: 'حمايةً لتركيزك وصفائك، خفّضنا هدف اليوم إلى كتلتين',
    };
  }

  if (sleepHours < 7) {
    return {
      recommendedCap: 3,
      baseCap,
      isReduced: true,
      reasonMessage: 'نومك دون 7 ساعات — نوصي بـ 3 كتل تركيز هادئة اليوم',
    };
  }

  return {
    recommendedCap: baseCap,
    baseCap,
    isReduced: false,
    reasonMessage: null,
  };
}

export interface FocusAdhanOverlap {
  overlaps: boolean;
  nextPrayerLabel: string;
  minutesUntilAdhan: number;
  adhanClock: string;
}

/**
 * Checks whether the next prayer Adhan falls inside the upcoming 50-minute focus window.
 */
export function checkAdhanOverlapInFocusWindow(
  location: PrayerLocation,
  durationMinutes: number = 50,
  now: Date = new Date()
): FocusAdhanOverlap {
  const schedule = calculatePrayerSchedule(location, now);
  const nowMs = now.getTime();
  const candidates: Array<{ key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'; time: Date }> = [
    { key: 'fajr', time: schedule.fajr },
    { key: 'dhuhr', time: schedule.dhuhr },
    { key: 'asr', time: schedule.asr },
    { key: 'maghrib', time: schedule.maghrib },
    { key: 'isha', time: schedule.isha },
    { key: 'fajr', time: schedule.nextFajr },
  ];

  const upcoming =
    candidates.find((c) => c.time.getTime() > nowMs) ?? candidates[candidates.length - 1];

  const minutesUntil = Math.max(
    1,
    Math.round((upcoming.time.getTime() - nowMs) / 60_000)
  );

  return {
    overlaps: minutesUntil <= durationMinutes,
    nextPrayerLabel: PRAYER_LABELS[upcoming.key],
    minutesUntilAdhan: minutesUntil,
    adhanClock: formatPrayerClock(upcoming.time, location),
  };
}

export const FOCUS_DELIVERABLE_PRESETS = [
  'حل تمارين ومسائل تطبيقية',
  'تلخيص فصل أو محاضرة',
  'برمجة وتنفيذ جزء عملي',
  'مراجعة مركّزة وتثبيت معلومات',
];

export interface WeeklyFocusEfficiency {
  completedSessions: number;
  plannedSessions: number;
  totalMinutes: number;
  alignedWithWeeklyGoal: number;
  pyramidDefinedLevels: number;
  weeklyPacePercent: number;
  pyramidAlignmentPercent: number;
  efficiencyPercent: number;
  weeklyGoalTitle: string;
  monthlyGoalTitle: string;
}

/**
 * Compares the last 7 days of completed Focus Blocks against the season/burnout
 * weekly target and alignment with the planned goals in the Reverse GPS Pyramid.
 */
export function computeWeeklyFocusEfficiency(
  state: MizanState,
  now: Date = new Date()
): WeeklyFocusEfficiency {
  const cutoffMs = now.getTime() - 7 * 24 * 3600_000;
  const recentBlocks = (state.focus.completedBlocks ?? []).filter(
    (b) => new Date(b.completedAt).getTime() >= cutoffMs
  );

  const latestSleep = state.body.sleepLogs[0]?.hours ?? 7;
  const burnout = adjustDailyFocusCap(latestSleep, state.lifeEvents, now);
  const seasonCal = applySeasonCalibration(state);
  const dailyPlanned = Math.max(
    1,
    Math.min(burnout.recommendedCap, seasonCal.recommendedFocusBlocksPerDay)
  );
  const plannedSessions = dailyPlanned * 7;

  const pyramid = state.focus.pyramid;
  const pyramidLevels = [
    pyramid.tenYear,
    pyramid.oneYear,
    pyramid.quarter,
    pyramid.month,
    pyramid.week,
  ];
  const pyramidDefinedLevels = pyramidLevels.filter(
    (v) => typeof v === 'string' && v.trim().length > 0
  ).length;

  const normalizedWeekGoal = (pyramid.week || '').trim().toLowerCase();
  const normalizedMonthGoal = (pyramid.month || '').trim().toLowerCase();

  let alignedWithWeeklyGoal = 0;
  for (const block of recentBlocks) {
    const linked = (block.linkedWeeklyGoal || '').trim().toLowerCase();
    const deliverable = (block.deliverable || '').trim().toLowerCase();
    const matchesWeek =
      normalizedWeekGoal.length > 0 &&
      (linked === normalizedWeekGoal ||
        linked.includes(normalizedWeekGoal) ||
        normalizedWeekGoal.includes(linked) ||
        deliverable.includes(normalizedWeekGoal));
    const matchesMonth =
      normalizedMonthGoal.length > 0 &&
      (linked.includes(normalizedMonthGoal) || deliverable.includes(normalizedMonthGoal));

    if (matchesWeek || matchesMonth || (!normalizedWeekGoal && linked.length > 0)) {
      alignedWithWeeklyGoal += 1;
    }
  }

  const completedSessions = recentBlocks.length;
  const totalMinutes = completedSessions * 50;
  const weeklyPacePercent = Math.min(
    100,
    Math.round((completedSessions / plannedSessions) * 100)
  );
  const pyramidAlignmentPercent =
    completedSessions > 0
      ? Math.round((alignedWithWeeklyGoal / completedSessions) * 100)
      : 0;

  const efficiencyPercent =
    completedSessions === 0
      ? 0
      : Math.min(
          100,
          Math.round(weeklyPacePercent * 0.6 + pyramidAlignmentPercent * 0.4)
        );

  return {
    completedSessions,
    plannedSessions,
    totalMinutes,
    alignedWithWeeklyGoal,
    pyramidDefinedLevels,
    weeklyPacePercent,
    pyramidAlignmentPercent,
    efficiencyPercent,
    weeklyGoalTitle: pyramid.week?.trim() || 'لم يُحدد هدف الأسبوع بعد',
    monthlyGoalTitle: pyramid.month?.trim() || 'لم يُحدد هدف الشهر بعد',
  };
}

