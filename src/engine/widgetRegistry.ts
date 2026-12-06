import type { MizanState, WidgetId } from '../types/mizan';
import { getClarityVisualProfile } from './clarityEngine';
import { adjustDailyFocusCap, getActiveFocusRemaining } from './focusEngine';
import { calculateVehicleHealth } from './garageEngine';
import { formatPrayerClock, getCurrentTimeBlockInfo } from './prayerEngine';
import { buildSpacedReviewQueue } from './quranEngine';
import { applySeasonCalibration } from './seasonEngine';
import { OCCASION_LABELS, recommendOutfitAndScent } from './wardrobeEngine';
import { isoToLocalDateKey, localDateKey } from '../utils/dateKey';

export type WidgetAccentTone = 'teal' | 'gold' | 'ocean' | 'slate';

export type WidgetActionKind =
  | 'open_prayer'
  | 'start_focus'
  | 'open_focus'
  | 'log_quran_page'
  | 'open_quran'
  | 'open_wardrobe'
  | 'open_garage'
  | 'open_seasons';

export interface WidgetDefinition {
  id: WidgetId;
  title: string;
  description: string;
  requiresPlugin?: 'wardrobe' | 'garage';
}

export interface WidgetSnapshot {
  id: WidgetId;
  title: string;
  badgeText: string;
  primaryValue: string;
  secondaryText: string;
  progressPercent: number;
  accentTone: WidgetAccentTone;
  isLtrPrimary?: boolean;
  actionLabel: string;
  actionKind: WidgetActionKind;
}

export interface WidgetBridgePayload {
  schemaVersion: number;
  generatedAt: string;
  appName: string;
  widgets: WidgetSnapshot[];
}

export const MAX_PINNED_WIDGETS = 4;

export const WIDGET_DEFINITIONS: Record<WidgetId, WidgetDefinition> = {
  next_prayer: {
    id: 'next_prayer',
    title: 'الصلاة القادمة',
    description: 'الوقت المتبقي وموعد الأذان القادم',
  },
  focus_timer: {
    id: 'focus_timer',
    title: 'عداد التركيز',
    description: 'مؤقت الـ 50 دقيقة أو بدء جلسة فورية',
  },
  quran_wird: {
    id: 'quran_wird',
    title: 'الورد والمراجعة',
    description: 'تقدم صفحات اليوم وعدد مراجعات الحفظ',
  },
  clarity_pulse: {
    id: 'clarity_pulse',
    title: 'نبض الصفاء',
    description: 'مستوى الصفاء ونقاط الالتزام والموسم',
  },
  wardrobe_quick: {
    id: 'wardrobe_quick',
    title: 'إطلالة اليوم',
    description: 'درجة الحرارة والمناسبة والترشيح السريع',
    requiresPlugin: 'wardrobe',
  },
  garage_health: {
    id: 'garage_health',
    title: 'صحة المركبة',
    description: 'جاهزية الصيانة وأقرب بند مستحق',
    requiresPlugin: 'garage',
  },
};

export function getAvailableWidgetDefinitions(state: MizanState): WidgetDefinition[] {
  return (Object.values(WIDGET_DEFINITIONS) as WidgetDefinition[]).filter((def) => {
    if (def.requiresPlugin === 'wardrobe') return state.enabledModules.wardrobe;
    if (def.requiresPlugin === 'garage') return state.enabledModules.garage;
    return true;
  });
}

export function resolveSingleWidgetSnapshot(
  widgetId: WidgetId,
  state: MizanState,
  now: Date = new Date()
): WidgetSnapshot | null {
  const todayKey = localDateKey(now);

  if (widgetId === 'next_prayer') {
    const timeBlock = getCurrentTimeBlockInfo(state.spirit.location, now);
    const nextClock = formatPrayerClock(timeBlock.nextPrayerTime, state.spirit.location);
    return {
      id: 'next_prayer',
      title: 'الصلاة القادمة',
      badgeText: timeBlock.nextPrayerLabel,
      primaryValue: timeBlock.countdownFormatted,
      secondaryText: `الأذان ${nextClock} · ${state.spirit.location.label}`,
      progressPercent: timeBlock.progressPercent,
      accentTone: 'gold',
      isLtrPrimary: true,
      actionLabel: 'تسجيل',
      actionKind: 'open_prayer',
    };
  }

  if (widgetId === 'focus_timer') {
    const active = state.focus.activeSession;
    const todayCompleted = state.focus.completedBlocks.filter(
      (b) => isoToLocalDateKey(b.completedAt) === todayKey
    ).length;

    const latestSleep = state.body.sleepLogs[0]?.hours ?? 7;
    const burnout = adjustDailyFocusCap(latestSleep, state.lifeEvents, now);

    if (active.active && active.endsAt) {
      const remaining = getActiveFocusRemaining(active, now);
      if (remaining.isEnded || remaining.awaitingDeliverable) {
        return {
          id: 'focus_timer',
          title: 'عداد التركيز',
          badgeText: 'مكتمل',
          primaryValue: '00:00',
          secondaryText: 'أثبت إنجازك لاستلام +45 نقطة',
          progressPercent: 100,
          accentTone: 'gold',
          isLtrPrimary: true,
          actionLabel: 'إثبات الإنجاز',
          actionKind: 'open_focus',
        };
      }
      return {
        id: 'focus_timer',
        title: 'عداد التركيز',
        badgeText: 'جلسة نشطة',
        primaryValue: remaining.formattedClock,
        secondaryText: active.linkedWeeklyGoal || 'تركيز عميق 50 دقيقة',
        progressPercent: remaining.progressPercent,
        accentTone: 'teal',
        isLtrPrimary: true,
        actionLabel: 'عرض الجلسة',
        actionKind: 'open_focus',
      };
    }

    const seasonCal = applySeasonCalibration(state);
    const seasonAdjustedCap =
      seasonCal.seasonId === 'exams'
        ? Math.min(burnout.recommendedCap, seasonCal.recommendedFocusBlocksPerDay)
        : seasonCal.seasonId === 'ramadan'
          ? Math.min(burnout.recommendedCap, 2)
          : burnout.recommendedCap;
    const cap = Math.max(1, seasonAdjustedCap);
    return {
      id: 'focus_timer',
      title: 'عداد التركيز',
      badgeText: `${todayCompleted}/${cap} اليوم`,
      primaryValue: '50:00',
      secondaryText: burnout.isReduced
        ? 'حماية الإرهاق مفعّلة'
        : seasonCal.seasonId === 'exams'
          ? 'أولوية موسم الامتحانات'
          : state.focus.pyramid.week || 'جاهز لكتلة تركيز عميق',
      progressPercent: Math.min(100, Math.round((todayCompleted / cap) * 100)),
      accentTone: seasonCal.seasonId === 'ramadan' ? 'gold' : 'ocean',
      isLtrPrimary: true,
      actionLabel: 'ابدأ 50د',
      actionKind: 'start_focus',
    };
  }

  if (widgetId === 'quran_wird') {
    const seasonCal = applySeasonCalibration(state);
    const pagesToday =
      state.quran.lastReadDateKey === todayKey ? state.quran.pagesReadToday : 0;
    const target =
      seasonCal.seasonId === 'ramadan'
        ? Math.max(state.quran.dailyPagesTarget, seasonCal.recommendedQuranPages)
        : Math.max(1, state.quran.dailyPagesTarget);
    const queue = buildSpacedReviewQueue(state.quran.memorizedUnits, now);
    const pct = Math.min(100, Math.round((pagesToday / target) * 100));

    return {
      id: 'quran_wird',
      title: 'الورد والمراجعة',
      badgeText: `${queue.dueNow.length} مراجعة`,
      primaryValue: `${pagesToday}/${target} ص`,
      secondaryText:
        queue.dueNow.length > 0
          ? `مستحق: ${queue.dueNow[0].surahName}`
          : 'لا توجد مراجعات متأخرة',
      progressPercent: pct,
      accentTone: seasonCal.seasonId === 'ramadan' ? 'gold' : 'teal',
      actionLabel: '+1 صفحة',
      actionKind: 'log_quran_page',
    };
  }

  if (widgetId === 'clarity_pulse') {
    const clarityProfile = getClarityVisualProfile(state.clarity);
    const seasonCal = applySeasonCalibration(state);
    return {
      id: 'clarity_pulse',
      title: 'نبض الصفاء',
      badgeText: seasonCal.shortLabel,
      primaryValue: `${state.clarity}%`,
      secondaryText: `${clarityProfile.label} · ${state.points} نقطة`,
      progressPercent: state.clarity,
      accentTone: state.clarity >= 70 ? 'gold' : 'teal',
      actionLabel: 'الموسم',
      actionKind: 'open_seasons',
    };
  }

  if (widgetId === 'wardrobe_quick') {
    if (!state.enabledModules.wardrobe) return null;
    const rec = recommendOutfitAndScent(
      state.wardrobe.items,
      state.wardrobe.scents,
      state.wardrobe.weather,
      state.wardrobe.selectedOccasion,
      now
    );
    const firstPiece = rec.items[0]?.name || 'أضف قطع الخزانة';
    return {
      id: 'wardrobe_quick',
      title: 'إطلالة اليوم',
      badgeText: OCCASION_LABELS[state.wardrobe.selectedOccasion],
      primaryValue: `${state.wardrobe.weather.tempC}°C`,
      secondaryText: rec.scent ? `${firstPiece} · ${rec.scent.name}` : firstPiece,
      progressPercent: rec.isCompleteCore ? 100 : 45,
      accentTone: 'teal',
      actionLabel: 'فتح الخزانة',
      actionKind: 'open_wardrobe',
    };
  }

  if (widgetId === 'garage_health') {
    if (!state.enabledModules.garage) return null;
    const health = calculateVehicleHealth(state.garage.vehicle);
    const lowest = [...health.items].sort(
      (a, b) => a.remainingPercent - b.remainingPercent
    )[0];

    return {
      id: 'garage_health',
      title: 'صحة المركبة',
      badgeText: state.garage.vehicle.type === 'car' ? 'سيارة' : 'دراجة',
      primaryValue: `${health.overallHealthPercent}%`,
      secondaryText: lowest
        ? `${lowest.label}: ${
            lowest.remainingKm <= 0
              ? 'مستحقة الآن'
              : `باقي ${lowest.remainingKm.toLocaleString('en-US')} كم`
          }`
        : 'الصيانة سليمة',
      progressPercent: health.overallHealthPercent,
      accentTone: health.dueOrOverdueCount > 0 ? 'gold' : 'teal',
      actionLabel: 'فتح الكراج',
      actionKind: 'open_garage',
    };
  }

  return null;
}

export function resolveOrderedWidgetIds(state: MizanState): WidgetId[] {
  const pinned = state.widgets?.pinnedIds ?? ['next_prayer', 'focus_timer'];
  const enabled = state.widgets?.enabledIds ?? pinned;
  const availableSet = new Set(getAvailableWidgetDefinitions(state).map((d) => d.id));
  const enabledAvailable = Array.from(new Set(enabled)).filter((id) => availableSet.has(id));
  const pinnedSet = new Set(pinned);
  return [
    ...enabledAvailable.filter((id) => pinnedSet.has(id)),
    ...enabledAvailable.filter((id) => !pinnedSet.has(id)),
  ];
}

export function resolveWidgetSnapshots(
  state: MizanState,
  widgetIds: WidgetId[],
  now: Date = new Date()
): WidgetSnapshot[] {
  const uniqueIds = Array.from(new Set(widgetIds));
  const snapshots: WidgetSnapshot[] = [];

  for (const id of uniqueIds) {
    const snap = resolveSingleWidgetSnapshot(id, state, now);
    if (snap) snapshots.push(snap);
  }

  return snapshots;
}

export function exportWidgetBridgePayload(
  state: MizanState,
  widgetIds: WidgetId[],
  now: Date = new Date()
): WidgetBridgePayload {
  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    appName: 'MIZAN',
    widgets: resolveWidgetSnapshots(state, widgetIds, now),
  };
}
