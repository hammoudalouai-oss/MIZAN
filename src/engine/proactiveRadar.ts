import type { MizanState } from '../types/mizan';
import { getLocalDateKeyForLocation } from './prayerEngine';
import { isoToLocalDateKey } from '../utils/dateKey';

export type RadarPatternKind =
  | 'relapse_fajr_drift'
  | 'burnout_vs_barakah'
  | 'positive_momentum';

export interface ProactiveRadarAlert {
  id: string;
  kind: RadarPatternKind;
  title: string;
  message: string;
  actionLabel: string;
  actionType: 'screen_break' | 'open_shield' | 'open_body' | 'none';
  tone: 'slate_calm' | 'amber_soft' | 'teal_momentum';
}

/**
 * Pure TypeScript 14-day Cross-Domain Correlation Engine (Balanced Sensitivity: 2+ signals).
 * Analyzes life_events, workout logs, sleep, prayer consistency, and focus load locally.
 */
export function evaluateProactiveRadar(
  state: MizanState,
  now: Date = new Date()
): ProactiveRadarAlert | null {
  const cutoffMs = now.getTime() - 14 * 24 * 3600_000;
  const recentEvents = state.lifeEvents.filter(
    (ev) => new Date(ev.createdAt).getTime() >= cutoffMs
  );

  const todayKey = getLocalDateKeyForLocation(state.spirit.location, now);
  const currentHour = now.getHours();
  const isLateHour = currentHour >= 23 || currentHour < 4;

  // Check if user skipped workout today
  const workedOutToday = state.body.workouts.some(
    (w) => isoToLocalDateKey(w.createdAt) === todayKey
  );

  // Check delayed/missed Isha or historical late-night causalTags in last 14 days
  const todayIsha = state.spirit.dailyLogs[todayKey]?.records?.isha;
  const ishaDelayedOrMissed =
    !todayIsha || todayIsha.quality === 'late' || todayIsha.quality === 'missed';

  const hasHistoricalFatiguePattern = recentEvents.some(
    (ev) =>
      ev.eventType === 'late_night_risk' ||
      ev.causalTag.includes('سهر') ||
      ev.causalTag.includes('وحدة') ||
      ev.causalTag.includes('تصفح في السرير') ||
      ev.causalTag.includes('إرهاق')
  );

  // Pattern 1: Relapse / Fajr Drift Risk (Balanced: 2+ aligned signals)
  let driftSignals = 0;
  if (isLateHour || recentEvents.some((ev) => ev.eventType === 'late_night_risk')) {
    driftSignals++;
  }
  if (!workedOutToday && state.body.workouts.length > 0) {
    driftSignals++;
  }
  if (ishaDelayedOrMissed && (isLateHour || hasHistoricalFatiguePattern)) {
    driftSignals++;
  }
  if (hasHistoricalFatiguePattern) {
    driftSignals++;
  }

  if (driftSignals >= 2 && (isLateHour || hasHistoricalFatiguePattern)) {
    const id = `radar_drift_${todayKey}`;
    if (!state.radarDismissedIds?.includes(id)) {
      return {
        id,
        kind: 'relapse_fajr_drift',
        title: 'تنبيه الرادار الاستباقي',
        message:
          'نمطك اليوم يشبه ليالي الإرهاق السابقة — 20 دقيقة بعيداً عن الشاشة الآن تحمي استشفاء عضلاتك، تحفظ فجرك، وتقربك من هدفك في الأمنيات.',
        actionLabel: 'أبدأ 20 دقيقة هدوء الآن',
        actionType: 'open_shield',
        tone: 'slate_calm',
      };
    }
  }

  // Pattern 2: Burnout vs Barakah (High focus blocks + low sleep or missed prayers)
  const focusBlocksLast3Days = state.focus.completedBlocks.filter(
    (b) => new Date(b.completedAt).getTime() >= now.getTime() - 3 * 24 * 3600_000
  ).length;
  const todaySleep = state.body.sleepLogs.find((s) => s.dateKey === todayKey)?.hours;
  const lowSleepToday = todaySleep !== undefined && todaySleep < 6;
  const missedPrayerRecent = recentEvents.some(
    (e) => e.eventType === 'prayer_missed'
  );

  if (focusBlocksLast3Days >= 3 && (lowSleepToday || missedPrayerRecent)) {
    const id = `radar_burnout_${todayKey}`;
    if (!state.radarDismissedIds?.includes(id)) {
      return {
        id,
        kind: 'burnout_vs_barakah',
        title: 'حماية البركة والتركيز',
        message:
          'مجهودك الذهني عالٍ خلال الأيام الأخيرة مع نوم قصير أو تذبذب في الصلوات. استراحة قصيرة وصلاة مطمئنة ترفعان صفاءك أكثر من ساعة ضغط إضافية.',
        actionLabel: 'تجديد التوازن في الدرع',
        actionType: 'open_shield',
        tone: 'amber_soft',
      };
    }
  }

  // Pattern 3: Positive Momentum (Consistent prayers + good sleep)
  const recentPrayerEvents = recentEvents.filter(
    (ev) =>
      ev.domain === 'spirit' &&
      ev.eventType !== 'prayer_missed' &&
      ev.pointsDelta > 0
  ).length;
  const goodSleepCount = state.body.sleepLogs.filter((s) => s.hours >= 7).length;

  if (recentPrayerEvents >= 5 && (goodSleepCount >= 2 || state.body.workouts.length >= 3)) {
    const id = `radar_momentum_${todayKey}`;
    if (!state.radarDismissedIds?.includes(id)) {
      return {
        id,
        kind: 'positive_momentum',
        title: 'زخم إيجابي متصاعد',
        message:
          'انتظام صلاتك وجودة نومك خلال الأيام الماضية يرفعان سرعة استشفاء عضلاتك وصفاء تركيزك بشكل ملموس.',
        actionLabel: 'استعراض مؤشر الأداء',
        actionType: 'open_body',
        tone: 'teal_momentum',
      };
    }
  }

  return null;
}
