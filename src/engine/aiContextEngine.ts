import {
  computeDailyClarityBreakdown,
  computeWeeklyHealthHabitsTrend,
} from './clarityEngine';
import { computeWeeklyFocusEfficiency } from './focusEngine';
import { SYMPTOM_META } from './healthEngine';
import { getPreferredCurrency } from './pointsEngine';
import {
  PRAYER_LABELS,
  getLocalDateKeyForLocation,
} from './prayerEngine';
import { buildSpacedReviewQueue } from './quranEngine';
import { applySeasonCalibration } from './seasonEngine';
import { computeSevenDomainBalance } from './toolsEngine';
import { isoToLocalDateKey, localDateKey } from '../utils/dateKey';
import type { CloudNote } from '../services/firebaseService';
import type { ToolsSuiteState } from '../services/toolsStorage';
import type { MizanState, PrayerKey } from '../types/mizan';

export interface DomainCoverageSummary {
  id: string;
  label: string;
  countLabel: string;
  hasData: boolean;
}

export interface ComprehensiveMizanContext {
  compactSummary: string;
  fullMarkdownReport: string;
  coverageStats: {
    connectedModulesCount: number;
    totalDataPoints: number;
    domainSummaries: DomainCoverageSummary[];
  };
}

export interface SemanticCorpusItem {
  id: string;
  title: string;
  domain: string;
  text: string;
}

const MODE_LABELS: Record<string, string> = {
  silentRebuild: 'البناء الهادئ',
  balanced: 'المتوازن',
  deepBuild: 'البناء العميق',
};

const QUALITY_LABELS: Record<string, string> = {
  congregation: 'جماعة',
  on_time: 'في الوقت',
  late: 'متأخر',
  missed: 'فاتت',
};

function daysBetweenIso(fromIso: string, now: Date): number {
  const ms = now.getTime() - new Date(fromIso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 0;
  return Math.floor(ms / (24 * 3600_000));
}

function formatShortDate(iso: string): string {
  return iso ? isoToLocalDateKey(iso) : '';
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Aggregates EVERY module and local store in MIZAN (excluding sensitive credentials like Vault PIN)
 * into a clean, structured Arabic context document for Gemini Chat & Full-App Analysis.
 */
export function buildComprehensiveMizanContext(
  state: MizanState,
  toolsState: ToolsSuiteState,
  cloudNotes: CloudNote[] = [],
  now: Date = new Date()
): ComprehensiveMizanContext {
  const todayKey = localDateKey(now);
  const prayerDateKey = getLocalDateKeyForLocation(state.spirit.location, now);
  const dailyClarity = computeDailyClarityBreakdown(state, now);
  const focusEff = computeWeeklyFocusEfficiency(state, now);
  const weeklyHabits = computeWeeklyHealthHabitsTrend(state, now);
  const sevenBalance = computeSevenDomainBalance(state, now);
  const seasonCal = applySeasonCalibration(state);
  const quranQueue = buildSpacedReviewQueue(state.quran.memorizedUnits, now);

  // 1. Profile, Season & Clarity
  const userName = state.profile?.name || 'صديقي';
  const currency = getPreferredCurrency(state);
  const modeLabel = MODE_LABELS[state.profile?.mode ?? 'balanced'] ?? 'المتوازن';
  const anchorsDone = state.anchors.filter((a) => a.completed).length;

  // 2. Prayers & Spirit
  const todayPrayerLog = state.spirit.dailyLogs[prayerDateKey]?.records ?? {};
  const prayerEntriesText = (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerKey[])
    .map((key) => {
      const rec = todayPrayerLog[key];
      return `${PRAYER_LABELS[key]}: ${rec ? QUALITY_LABELS[rec.quality] || rec.quality : 'غير مسجلة'}`;
    })
    .join(' | ');

  const quranPagesToday =
    state.quran.lastReadDateKey === todayKey || state.quran.lastReadDateKey === prayerDateKey
      ? state.quran.pagesReadToday
      : 0;

  // 3. Body & Sleep
  const recentWorkouts = state.body.workouts.slice(0, 10);
  const recentSleeps = state.body.sleepLogs.slice(0, 7);
  const avgSleep =
    recentSleeps.length > 0
      ? Math.round((recentSleeps.reduce((s, x) => s + x.hours, 0) / recentSleeps.length) * 10) / 10
      : null;
  const hydrationToday = state.body.hydrationLogs.some(
    (h) => (h.dateKey === todayKey || h.dateKey === prayerDateKey) && h.completed
  );

  // 4. Health Habits & Symptoms
  const habitsDoneToday = state.health.habits.filter(
    (h) => h.lastCompletedDate === todayKey || h.lastCompletedDate === prayerDateKey
  ).length;
  const recentSymptoms = state.health.symptoms.slice(-10);

  // 5. Focus Pyramid & Completed Blocks
  const recentFocusBlocks = state.focus.completedBlocks.slice(0, 15);

  // 6. Shield & Habits (Strictly omit numeric vault PIN!)
  const shieldHabitsSummary = state.shield.vault.habits.map((h) => ({
    title: h.alias || h.realTitle,
    cleanDays: daysBetweenIso(h.cleanSince, now),
    resets: h.resetCount,
  }));

  // 7. Finance & Wishlist
  const surplusAboveReserve = Math.max(
    0,
    state.finance.availableBalance - state.finance.emergencyReserve
  );
  const activeCooling = state.finance.coolingVault.filter((c) => c.status === 'cooling');
  const recentTxs = state.finance.transactions.slice(0, 12);

  // 8. Wardrobe & Garage
  const readyClothes = state.wardrobe.items.filter((i) => !i.inLaundry).length;
  const laundryClothes = state.wardrobe.items.filter((i) => i.inLaundry).length;
  const dueMaintenance = state.garage.vehicle.intervals.filter(
    (iv) => state.garage.vehicle.odometerKm - iv.lastServiceKm >= iv.intervalKm
  );

  // 9. Tools Suite
  const morningAdhkarDone = (toolsState.adhkarChecked[`${todayKey}:morning`] ?? []).length;
  const eveningAdhkarDone = (toolsState.adhkarChecked[`${todayKey}:evening`] ?? []).length;
  const windDownDone = (toolsState.windDownChecked[todayKey] ?? []).length;

  // 10. Recent LifeEvents (last 25)
  const recentEvents = state.lifeEvents.slice(-25).reverse();

  const sections: string[] = [
    `=== 1. الهوية والموسم ومؤشر الصفاء ===
- الاسم: ${userName} | النمط: ${modeLabel} | الموسم: ${seasonCal.title}
- الصفاء اليومي: ${dailyClarity.score}% (${dailyClarity.visualProfile.label}) | الصفاء العام: ${state.clarity}% | النقاط: ${state.points}
- تفصيل اليوم: الصلوات ${dailyClarity.prayersDone}/${dailyClarity.prayersTarget} (${dailyClarity.prayersPercent}%) · العادات ${dailyClarity.habitsDone}/${dailyClarity.habitsTotal} (${dailyClarity.habitsPercent}%) · التركيز ${dailyClarity.focusDone}/${dailyClarity.focusTarget} (${dailyClarity.focusPercent}%)
- نبض الروح اليوم: ${dailyClarity.todaySoulPulse ? `${dailyClarity.todaySoulPulse.emoji} ${dailyClarity.todaySoulPulse.label} (${dailyClarity.todaySoulPulse.clarityDelta >= 0 ? '+' : ''}${dailyClarity.todaySoulPulse.clarityDelta}%)` : 'لم يُسجل بعد'}
- خطوات اليوم (المرتكزات الثلاثة ${anchorsDone}/${state.anchors.length}): ${state.anchors.map((a) => `${a.title} [${a.completed ? 'تم' : 'قيد الانتظار'}]`).join(' | ')}`,

    `=== 2. الروح والصلوات والقرآن ===
- المدينة: ${state.spirit.location.label} | مرتكز الصلاة: ${PRAYER_LABELS[state.spirit.anchorPrayer]} | سلسلة المرتكز: ${state.spirit.consecutiveAnchorDays} يوم
- سجل صلوات اليوم (${prayerDateKey}): ${prayerEntriesText}
- القرآن والحفظ: المسار ${state.quran.trackMode === 'hifz_review' ? 'حفظ ومراجعة' : 'تلاوة يومية'} | صفحات اليوم: ${quranPagesToday}/${state.quran.dailyPagesTarget} | وحدات محفوظة: ${state.quran.memorizedUnits.length} (المستحق للمراجعة الآن: ${quranQueue.dueNow.length}) | إجمالي المراجعات: ${state.quran.completedReviewsCount}`,

    `=== 3. هرم الأهداف GPS والعمل العميق ===
- هرم الأهداف:
  * 10 سنوات: ${state.focus.pyramid.tenYear || 'غير محدد'}
  * سنة: ${state.focus.pyramid.oneYear || 'غير محدد'}
  * ربع سنوي: ${state.focus.pyramid.quarter || 'غير محدد'}
  * شهري: ${state.focus.pyramid.month || 'غير محدد'}
  * أسبوعي: ${state.focus.pyramid.week || 'غير محدد'}
- كفاءة التركيز الأسبوعية: ${focusEff.completedSessions}/${focusEff.plannedSessions} جلسة (${focusEff.efficiencyPercent}% كفاءة، ${focusEff.totalMinutes} دقيقة) | التوافق مع الهدف الأسبوعي: ${focusEff.pyramidAlignmentPercent}%
- الجلسة النشطة الآن: ${state.focus.activeSession.active ? `نعم (${state.focus.activeSession.linkedWeeklyGoal})` : 'لا توجد'}
- أحدث جلسات التركيز المكتملة (${state.focus.completedBlocks.length} إجمالاً): ${
      recentFocusBlocks.length > 0
        ? recentFocusBlocks
            .map(
              (b) =>
                `[${formatShortDate(b.completedAt)} ${formatClock(b.completedAt)}] ${b.deliverable} (هدف: ${b.linkedWeeklyGoal})`
            )
            .join('؛ ')
        : 'لا توجد جلسات مكتملة بعد'
    }`,

    `=== 4. مختبر الجسد والنوم ===
- التمرين المفضل: ${state.body.preferredSplit} | إجمالي التمارين: ${state.body.workouts.length} | الترطيب اليوم: ${hydrationToday ? 'مكتمل' : 'غير مسجل'}
- متوسط النوم (${recentSleeps.length} أيام): ${avgSleep !== null ? `${avgSleep} ساعات` : 'لا توجد سجلات'} | أحدث الليالي: ${recentSleeps.map((s) => `${s.dateKey}:${s.hours}س`).join(', ') || 'لا يوجد'}
- أحدث التمارين: ${recentWorkouts.length > 0 ? recentWorkouts.map((w) => `[${formatShortDate(w.createdAt)}] ${w.split} (${w.rating}${w.steps ? `, ${w.steps} خطوة` : ''})`).join('؛ ') : 'لا توجد تمارين مسجلة'}`,

    `=== 5. الصحة والعادات والأعراض ===
- عادات التعافي اليوم: ${habitsDoneToday}/${state.health.habits.length} | اتجاه 7 أيام: ${weeklyHabits.map((d) => `${d.dayLabel}:${d.completed}/${d.target}`).join(', ')}
- تفاصيل العادات: ${state.health.habits.map((h) => `${h.title} (منجز:${h.completedCount}, تخطي:${h.skipCount})`).join(' | ')}
- إشارات السياق اليومية: ${state.health.dailyContextFlags.length > 0 ? state.health.dailyContextFlags.join(', ') : 'لا توجد'}
- أحدث الأعراض المسجلة (${state.health.symptoms.length}): ${recentSymptoms.length > 0 ? recentSymptoms.map((s) => `[${formatShortDate(s.createdAt)}] ${SYMPTOM_META[s.symptom]?.label || s.symptom}`).join('؛ ') : 'لا توجد أعراض'}`,

    `=== 6. الدرع والانضباط ===
- مواثيق الـ 15 دقيقة المنجزة: ${state.shield.covenant.completedCount} | ميثاق نشط الآن: ${state.shield.covenant.active ? 'نعم' : 'لا'}
- عادات الثبات والتعافي (بدون أرقام سرية): ${shieldHabitsSummary.length > 0 ? shieldHabitsSummary.map((h) => `${h.title}: ${h.cleanDays} يوم نظيف (${h.resets} إعادة)`).join(' | ') : 'لا توجد عادات مضافة'}
- رسالة الذات التحفيزية: ${state.shield.vault.personalMessage || 'غير محددة'}`,

    `=== 7. المال والأمنيات وصندوق التبريد ===
- الرصيد المتاح: ${state.finance.availableBalance} ${currency} | احتياطي الطوارئ: ${state.finance.emergencyReserve} ${currency} | الفائض فوق الاحتياطي: ${surplusAboveReserve} ${currency} | قيمة الساعة: ${state.finance.hourlyEffortValue} ${currency}
- الأمنيات النشطة (${state.wishlist.length}): ${state.wishlist.map((w) => `${w.name} (${w.price} ${w.currency} - مستوى ${w.tier})`).join(' | ') || 'لا توجد'}
- صندوق التبريد 48 ساعة (نشط: ${activeCooling.length}): ${activeCooling.map((c) => `${c.name} (${c.price} ${currency})`).join(' | ') || 'فارغ'}
- أحدث المعاملات (${state.finance.transactions.length}): ${recentTxs.map((t) => `${t.type === 'income' ? '+' : '-'}${t.amount} (${t.category})`).join(' | ') || 'لا توجد'}`,

    `=== 8. الوحدات الإضافية (الخزانة والكراج) ===
- الخزانة (${state.enabledModules.wardrobe ? 'مفعلة' : 'موقفة'}): الطقس ${state.wardrobe.weather.tempC}°C (${state.wardrobe.weather.conditionLabel}) | ${readyClothes} قطعة جاهزة، ${laundryClothes} في الغسيل | ${state.wardrobe.scents.length} عطور
- الكراج (${state.enabledModules.garage ? 'مفعل' : 'موقف'}): ${state.garage.vehicle.name} | العداد ${state.garage.vehicle.odometerKm} كم | صيانات مستحقة الآن: ${dueMaintenance.length > 0 ? dueMaintenance.map((m) => m.label).join('، ') : 'لا توجد'}`,

    `=== 9. مركز الأدوات الـ 20 ===
- نية اليوم: ${toolsState.dailyIntention || 'غير محددة'}
- التسبيح التراكمي: ${toolsState.tasbihLifetimeTotal} | صدقة اليوم: ${toolsState.charityCountToday} (الإجمالي: ${toolsState.charityLifetimeCount})
- أذكار الصباح: ${morningAdhkarDone} | أذكار المساء: ${eveningAdhkarDone} | تهدئة النوم: ${windDownDone}
- التخلص من المشتتات (Detox): ${toolsState.detoxTotalMinutes} دقيقة | دورات التنفس: ${toolsState.breathingCyclesTotal}
- حاسبة الزكاة والميزانية: مدخرات ${toolsState.zakatSavings} (النصاب ${toolsState.zakatNisab}) | دخل شهري ${toolsState.monthlyIncome} | إنفاق يومي بسيط ${toolsState.microSpendDaily}
- حاسبة التغذية: ${toolsState.nutritionWeightKg} كجم (${toolsState.nutritionGoal})
- أحدث تدوينات الامتنان (${toolsState.gratitudeEntries.length}): ${toolsState.gratitudeEntries.slice(0, 5).map((g) => g.text).join(' | ') || 'لا توجد'}`,

    `=== 10. توازن الأركان السبعة وسجل الأحداث (${state.lifeEvents.length} حدث إجمالاً) ===
- توازن الأسبوع: ${sevenBalance.map((b) => `${b.label}: ${b.scorePercent}% (${b.count})`).join(' | ')}
- أحدث 25 حدثاً: ${recentEvents.map((e) => `[${formatShortDate(e.createdAt)} ${e.domain}] ${e.causalTag} (صفاء ${e.clarityDelta >= 0 ? '+' : ''}${e.clarityDelta}%, نقاط ${e.pointsDelta})`).join('؛ ') || 'لا توجد أحداث بعد'}`,
  ];

  if (cloudNotes.length > 0) {
    sections.push(
      `=== 11. ملاحظات السحابة (${cloudNotes.length}) ===\n${cloudNotes
        .slice(0, 8)
        .map((n) => `- ${n.title}: ${n.content.slice(0, 140)}`)
        .join('\n')}`
    );
  }

  const domainSummaries: DomainCoverageSummary[] = [
    {
      id: 'clarity',
      label: 'الصفاء والمرتكزات',
      countLabel: `${dailyClarity.score}% · ${anchorsDone}/${state.anchors.length}`,
      hasData: true,
    },
    {
      id: 'spirit',
      label: 'الصلوات والقرآن',
      countLabel: `${dailyClarity.prayersDone}/${dailyClarity.prayersTarget} صلاة · ${state.quran.memorizedUnits.length} محفوظ`,
      hasData: dailyClarity.prayersDone > 0 || state.quran.memorizedUnits.length > 0 || quranPagesToday > 0,
    },
    {
      id: 'focus',
      label: 'الهرم والتركيز',
      countLabel: `${state.focus.completedBlocks.length} جلسة · ${focusEff.efficiencyPercent}%`,
      hasData: state.focus.completedBlocks.length > 0 || Boolean(state.focus.pyramid.week),
    },
    {
      id: 'body',
      label: 'الجسد والنوم',
      countLabel: `${state.body.workouts.length} تمرين · ${avgSleep ?? '-'} س نوم`,
      hasData: state.body.workouts.length > 0 || state.body.sleepLogs.length > 0,
    },
    {
      id: 'health',
      label: 'الصحة والأعراض',
      countLabel: `${habitsDoneToday}/${state.health.habits.length} عادة · ${state.health.symptoms.length} عرض`,
      hasData: state.health.habits.length > 0 || state.health.symptoms.length > 0,
    },
    {
      id: 'shield',
      label: 'الدرع والانضباط',
      countLabel: `${state.shield.covenant.completedCount} ميثاق · ${state.shield.vault.habits.length} مسار`,
      hasData: state.shield.covenant.completedCount > 0 || state.shield.vault.habits.length > 0,
    },
    {
      id: 'finance',
      label: 'المال والأمنيات',
      countLabel: `${state.finance.availableBalance} ${currency} · ${state.wishlist.length} أمنية`,
      hasData: state.finance.transactions.length > 0 || state.wishlist.length > 0,
    },
    {
      id: 'plugins',
      label: 'الخزانة والكراج',
      countLabel: `${state.wardrobe.items.length} قطعة · ${state.garage.vehicle.odometerKm} كم`,
      hasData: state.enabledModules.wardrobe || state.enabledModules.garage,
    },
    {
      id: 'tools',
      label: 'الأدوات والملاحظات',
      countLabel: `${toolsState.gratitudeEntries.length} امتنان · ${state.lifeEvents.length} حدث`,
      hasData: toolsState.gratitudeEntries.length > 0 || Boolean(toolsState.dailyIntention) || state.lifeEvents.length > 0,
    },
  ];

  const totalDataPoints =
    state.anchors.length +
    Object.keys(state.spirit.dailyLogs).length +
    state.quran.memorizedUnits.length +
    state.focus.completedBlocks.length +
    state.body.workouts.length +
    state.body.sleepLogs.length +
    state.health.habits.length +
    state.health.symptoms.length +
    state.shield.vault.habits.length +
    state.finance.transactions.length +
    state.wishlist.length +
    state.wardrobe.items.length +
    state.garage.logs.length +
    toolsState.gratitudeEntries.length +
    state.lifeEvents.length +
    cloudNotes.length;

  const compactSummary = [
    `الاسم: ${userName}`,
    `الصفاء اليومي: ${dailyClarity.score}% (${state.points} نقطة)`,
    `الصلوات: ${dailyClarity.prayersDone}/${dailyClarity.prayersTarget}`,
    `الهدف الأسبوعي: ${state.focus.pyramid.week}`,
    `جلسات التركيز: ${state.focus.completedBlocks.length}`,
    `التمارين: ${state.body.workouts.length}`,
    `الرصيد: ${state.finance.availableBalance} ${currency}`,
    `الأحداث: ${state.lifeEvents.length}`,
  ].join(' — ');

  return {
    compactSummary,
    fullMarkdownReport: sections.join('\n\n'),
    coverageStats: {
      connectedModulesCount: domainSummaries.filter((d) => d.hasData).length,
      totalDataPoints,
      domainSummaries,
    },
  };
}

/**
 * Builds an exhaustive semantic search corpus across all MIZAN domains,
 * toolsStorage entries, and cloud notes for gemini-embedding-2 retrieval.
 */
export function buildFullSemanticSearchCorpus(
  state: MizanState,
  toolsState: ToolsSuiteState,
  cloudNotes: CloudNote[] = []
): SemanticCorpusItem[] {
  const items: SemanticCorpusItem[] = [];
  const corpusCurrency = getPreferredCurrency(state);
  const seen = new Set<string>();
  const pushItem = (item: SemanticCorpusItem) => {
    if (!item.text.trim() || seen.has(item.id)) return;
    seen.add(item.id);
    items.push(item);
  };

  // 1. Starter Anchors
  state.anchors.forEach((a) => {
    pushItem({
      id: `anc_${a.id}`,
      title: `مرتكز اليوم: ${a.title}`,
      domain: a.domain,
      text: `${a.subtitle} (${a.estimatedMinutes} دقيقة — ${a.completed ? 'مكتمل' : 'غير مكتمل'})`,
    });
  });

  // 2. All 5 Goal Pyramid Levels + Completed Focus Blocks
  const pyramidLevels: Array<{ key: string; label: string; value: string }> = [
    { key: 'week', label: 'هدف الأسبوع (GPS)', value: state.focus.pyramid.week },
    { key: 'month', label: 'هدف الشهر (GPS)', value: state.focus.pyramid.month },
    { key: 'quarter', label: 'الهدف الربع سنوي (GPS)', value: state.focus.pyramid.quarter },
    { key: 'oneYear', label: 'هدف السنة (GPS)', value: state.focus.pyramid.oneYear },
    { key: 'tenYear', label: 'رؤية 10 سنوات (GPS)', value: state.focus.pyramid.tenYear },
  ];
  pyramidLevels.forEach((lvl) => {
    if (lvl.value?.trim()) {
      pushItem({
        id: `pyr_${lvl.key}`,
        title: lvl.label,
        domain: 'focus',
        text: lvl.value,
      });
    }
  });

  state.focus.completedBlocks.slice(0, 18).forEach((b) => {
    pushItem({
      id: `foc_${b.id}`,
      title: `إنجاز تركيز 50د: ${b.deliverable}`,
      domain: 'focus',
      text: `مرتبط بالهدف: ${b.linkedWeeklyGoal} — التاريخ ${formatShortDate(b.completedAt)}`,
    });
  });

  // 3. Spirit & Quran
  pushItem({
    id: 'spirit_anchor',
    title: `مرتكز الصلاة: ${PRAYER_LABELS[state.spirit.anchorPrayer]}`,
    domain: 'spirit',
    text: `المدينة ${state.spirit.location.label} — استمرارية ${state.spirit.consecutiveAnchorDays} يوم`,
  });

  state.quran.memorizedUnits.forEach((u) => {
    pushItem({
      id: `qur_${u.id}`,
      title: `حفظ القرآن: ${u.surahName} (${u.ayahRange})`,
      domain: 'spirit',
      text: `السهولة: ${u.ease} — التكرارات: ${u.repetitionCount} — المراجعة القادمة ${formatShortDate(u.nextReviewAt)}`,
    });
  });

  // 4. Body Workouts & Sleep
  state.body.workouts.slice(0, 12).forEach((w) => {
    pushItem({
      id: `wrk_${w.id}`,
      title: `تمرين ${w.split} (${w.rating})`,
      domain: 'body',
      text: `عضلات: ${w.muscles.join('، ')} — التاريخ ${formatShortDate(w.createdAt)}${w.steps ? ` — ${w.steps} خطوة` : ''}`,
    });
  });

  state.body.sleepLogs.slice(0, 7).forEach((s) => {
    pushItem({
      id: `slp_${s.dateKey}`,
      title: `سجل النوم (${s.dateKey})`,
      domain: 'body',
      text: `${s.hours} ساعات نوم مسجلة`,
    });
  });

  // 5. Health Habits & Symptoms
  state.health.habits.forEach((h) => {
    pushItem({
      id: `hab_${h.id}`,
      title: `عادة صحية: ${h.title}`,
      domain: 'health',
      text: `مرات الإنجاز ${h.completedCount} — التخطي ${h.skipCount} — عنصر العناية ${h.careItemName}`,
    });
  });

  state.health.symptoms.slice(-10).forEach((s) => {
    pushItem({
      id: `sym_${s.id}`,
      title: `مؤشر صحي: ${SYMPTOM_META[s.symptom]?.label || s.symptom}`,
      domain: 'health',
      text: `التاريخ ${formatShortDate(s.createdAt)} — العوامل: ${s.contextFlags.join('، ') || 'بدون عوامل'}`,
    });
  });

  // 6. Shield (Safe fields only — never index numeric PIN)
  if (state.shield.vault.personalMessage.trim()) {
    pushItem({
      id: 'shield_msg',
      title: 'رسالتك التحفيزية في الدرع',
      domain: 'shield',
      text: state.shield.vault.personalMessage,
    });
  }
  state.shield.vault.habits.forEach((h) => {
    pushItem({
      id: `sh_${h.id}`,
      title: `مسار ثبات: ${h.alias || h.realTitle}`,
      domain: 'shield',
      text: `مرات إعادة البدء: ${h.resetCount} — نظيف منذ ${formatShortDate(h.cleanSince)}`,
    });
  });

  // 7. Finance, Wishlist & Cooling Vault
  state.wishlist.forEach((w) => {
    pushItem({
      id: `wish_${w.id}`,
      title: `أمنية: ${w.name}`,
      domain: 'finance',
      text: `السعر ${w.price} ${w.currency} — المستوى ${w.tier} — النقاط المطلوبة ${w.targetPoints}`,
    });
  });

  state.finance.coolingVault.slice(0, 8).forEach((c) => {
    pushItem({
      id: `cool_${c.id}`,
      title: `صندوق التبريد 48س: ${c.name}`,
      domain: 'finance',
      text: `السعر ${c.price} ${corpusCurrency} — الحالة: ${c.status}`,
    });
  });

  state.finance.transactions.slice(0, 12).forEach((tx) => {
    pushItem({
      id: `tx_${tx.id}`,
      title: `${tx.type === 'income' ? 'دخل' : 'مصروف'}: ${tx.category}`,
      domain: 'finance',
      text: `المبلغ ${tx.amount} ${corpusCurrency} — بتاريخ ${formatShortDate(tx.createdAt)}`,
    });
  });

  // 8. Wardrobe & Garage
  state.wardrobe.items.slice(0, 14).forEach((item) => {
    pushItem({
      id: `wd_${item.id}`,
      title: `قطعة ملابس: ${item.name}`,
      domain: 'wardrobe',
      text: `اللون ${item.color} — ${item.inLaundry ? 'في الغسيل' : 'جاهزة'} — التصنيف ${item.category}`,
    });
  });

  state.garage.vehicle.intervals.forEach((iv) => {
    pushItem({
      id: `gar_${iv.key}`,
      title: `صيانة المركبة: ${iv.label}`,
      domain: 'garage',
      text: `كل ${iv.intervalKm} كم — آخر صيانة عند ${iv.lastServiceKm} كم — التكلفة ${iv.estimatedCost} ${corpusCurrency}`,
    });
  });

  // 9. Tools Suite
  if (toolsState.dailyIntention.trim()) {
    pushItem({
      id: 'tool_intention',
      title: 'نية اليوم في مركز الأدوات',
      domain: 'spirit',
      text: toolsState.dailyIntention,
    });
  }

  toolsState.gratitudeEntries.slice(0, 10).forEach((g) => {
    pushItem({
      id: `grat_${g.id}`,
      title: `تدوينة امتنان (${formatShortDate(g.createdAt)})`,
      domain: 'spirit',
      text: g.text,
    });
  });

  // 10. Recent LifeEvents & Cloud Notes
  state.lifeEvents.slice(-20).forEach((ev) => {
    pushItem({
      id: `ev_${ev.id}`,
      title: ev.causalTag,
      domain: ev.domain,
      text: `${formatShortDate(ev.createdAt)} | صفاء ${ev.clarityDelta >= 0 ? '+' : ''}${ev.clarityDelta}% | نقاط ${ev.pointsDelta}`,
    });
  });

  cloudNotes.forEach((n) => {
    pushItem({
      id: `cn_${n.id}`,
      title: n.title,
      domain: 'notes',
      text: n.content,
    });
  });

  return items.slice(0, 120);
}

/**
 * Lazy-loads only the context slices relevant to the user's current query intent.
 * Prevents token bloat (e.g. omits car odometer/wardrobe unless asked).
 */
export function buildIntentScopedContext(
  userQuery: string,
  state: MizanState,
  toolsState: ToolsSuiteState,
  cloudNotes: CloudNote[] = [],
  now: Date = new Date()
): { contextText: string; includedDomains: string[] } {
  const q = userQuery.toLowerCase();
  const daily = computeDailyClarityBreakdown(state, now);
  const todayKey = localDateKey(now);
  const currency = getPreferredCurrency(state);
  const includedDomains: string[] = [];

  const lines: string[] = [
    `[ملخص سريع] المستخدم: ${state.profile?.name || 'صديقي'} | إنجاز اليوم: ${daily.score}% | النقاط: ${state.points} | هدف الأسبوع: ${state.focus.pyramid.week || 'غير محدد'}`,
  ];

  if (daily.score === 0) {
    lines.push('تنبيه الحالة: الإنجاز اليومي 0% — ابدأ بالحد الأدنى أو التفريغ الذهني بدون ضغط مهام.');
  }

  const wantsSpirit = /صلا|فجر|ظهر|عصر|مغرب|عشاء|قر[آا]ن|ورد|حفظ|أذكار|اذكار|ذكر|دعاء/.test(q);
  const wantsFocus = /تركيز|شغل|عمل|دراس|مشروع|هدف|مهم|تسويف|تشتت|إنتاج|انتاج|أولوي|اولوي/.test(q);
  const wantsBody = /نوم|تعب|إرهاق|ارهاق|رياض|تمرين|جيم|ماء|صح[ةه]|أعراض|اعراض|وزن|سعرات/.test(q);
  const wantsFinance = /مال|فلوس|مصروف|مصاريف|شراء|أمني|امني|ميزاني|ادخار|سعر|د\.ج|ر\.س/.test(q);
  const wantsGarage = /سيار|كراج|زيت|صيان|عداد|بنزين|كيلومتر/.test(q);
  const wantsWardrobe = /ملابس|لبس|عطر|خزان|طقس|إطلال|اطلال/.test(q);
  const wantsBroad = /شامل|تقييم|نقد|أسبوع|اسبوع|تقرير|حالتي|وضع/.test(q);

  if (wantsSpirit || wantsBroad) {
    includedDomains.push('spirit');
    const quranToday = state.quran.lastReadDateKey === todayKey ? state.quran.pagesReadToday : 0;
    lines.push(
      `[الروح] الصلوات: ${daily.prayersDone}/${daily.prayersTarget} | ورد القرآن اليوم: ${quranToday}/${state.quran.dailyPagesTarget} ص | محفوظات: ${state.quran.memorizedUnits.length}`
    );
  }

  if (wantsFocus || wantsBroad) {
    includedDomains.push('focus');
    const eff = computeWeeklyFocusEfficiency(state, now);
    const pendingAnchors = state.anchors.filter((a) => !a.completed).map((a) => a.title);
    lines.push(
      `[التركيز] اليوم: ${daily.focusDone}/${daily.focusTarget} | الأسبوع: ${eff.completedSessions} جلسات (${eff.totalMinutes}د) | المهام المعلقة: ${pendingAnchors.join('، ') || 'لا يوجد'}`
    );
  }

  if (wantsBody || wantsBroad) {
    includedDomains.push('body');
    const lastSleep = state.body.sleepLogs[0]?.hours;
    lines.push(
      `[الجسد] العادات: ${daily.habitsDone}/${daily.habitsTotal} | آخر نوم: ${typeof lastSleep === 'number' ? `${lastSleep} س` : 'غير مسجل'} | تمارين: ${state.body.workouts.length}`
    );
  }

  if (wantsFinance || wantsBroad) {
    includedDomains.push('finance');
    const topWish = state.wishlist[0];
    lines.push(
      `[المال] الرصيد: ${state.finance.availableBalance} ${currency} | الاحتياطي: ${state.finance.emergencyReserve} ${currency} | الهدف القادم: ${topWish ? `${topWish.name} (${topWish.price} ${currency})` : 'غير محدد'}`
    );
  }

  if (wantsGarage) {
    includedDomains.push('garage');
    lines.push(
      `[الكراج] المركبة: ${state.garage.vehicle.name} | العداد: ${state.garage.vehicle.odometerKm} كم`
    );
  }

  if (wantsWardrobe) {
    includedDomains.push('wardrobe');
    lines.push(
      `[الخزانة] القطع: ${state.wardrobe.items.length} | العطور: ${state.wardrobe.scents.length}`
    );
  }

  if (wantsBroad && cloudNotes.length > 0) {
    lines.push(`[ملاحظات] ${cloudNotes.slice(0, 3).map((n) => n.title).join('، ')}`);
  }

  void toolsState; // reserved for future tool-specific intent slices

  return {
    contextText: lines.join('\n'),
    includedDomains,
  };
}
