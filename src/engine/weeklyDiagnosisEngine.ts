import { authFetch } from '../services/apiClient';
import type {
  LifeDomain,
  LifeEvent,
  WeeklyDiagnosisReport,
  WeeklyDomainMetric,
} from '../types/mizan';

export const DOMAIN_ARABIC_LABELS: Record<LifeDomain, string> = {
  system: 'النظام',
  spirit: 'الروح والقرآن',
  shield: 'الدرع والوقاية',
  finance: 'المال والأمنيات',
  body: 'الجسد والتمرين',
  health: 'الصحة والتعافي',
  focus: 'التركيز والإنجاز',
  wardrobe: 'الخزانة والمظهر',
  garage: 'الكراج والمركبة',
};

const FRICTION_TAG_RULES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /سهر|ليل|late_night|bed_scrolling|تصفح/i, label: 'السهر وتصفح السرير' },
  { pattern: /نوم|low_sleep/i, label: 'قلة ساعات النوم' },
  { pattern: /وحدة|loneliness/i, label: 'أوقات الوحدة المسائية' },
  { pattern: /ملل|boredom/i, label: 'الفراغ والملل' },
  { pattern: /ضغط|توتر|stress|إرهاق/i, label: 'الضغط الذهني والإرهاق' },
  { pattern: /سكر|sugar/i, label: 'السكريات المتأخرة' },
  { pattern: /فائتة|missed/i, label: 'تأخر أو فوات صلاة' },
];

function classifyFrictionTag(event: LifeEvent): string | null {
  const isNegativeOrRisk =
    event.clarityDelta < 0 ||
    event.eventType.includes('risk') ||
    event.eventType.includes('missed') ||
    event.eventType.includes('swap') ||
    event.eventType.includes('low_sleep') ||
    event.eventType.includes('symptom');

  if (!isNegativeOrRisk) return null;

  for (const rule of FRICTION_TAG_RULES) {
    if (rule.pattern.test(event.causalTag) || rule.pattern.test(event.eventType)) {
      return rule.label;
    }
  }

  return event.causalTag || null;
}

export function generateLocalWeeklyDiagnosis(
  lifeEvents: LifeEvent[],
  now: Date = new Date()
): WeeklyDiagnosisReport {
  const windowDays = 7;
  const cutoffMs = now.getTime() - windowDays * 24 * 3600_000;
  const recent = lifeEvents.filter(
    (ev) => new Date(ev.createdAt).getTime() >= cutoffMs
  );

  const map = new Map<LifeDomain, WeeklyDomainMetric>();
  let totalPointsEarned = 0;
  let netClarityDelta = 0;
  const frictionCounts = new Map<string, number>();

  for (const ev of recent) {
    if (ev.pointsDelta > 0) totalPointsEarned += ev.pointsDelta;
    netClarityDelta += ev.clarityDelta;

    if (ev.domain !== 'system') {
      const existing = map.get(ev.domain) ?? {
        domain: ev.domain,
        label: DOMAIN_ARABIC_LABELS[ev.domain],
        count: 0,
        points: 0,
        clarity: 0,
      };
      existing.count += 1;
      existing.points += Math.max(0, ev.pointsDelta);
      existing.clarity += ev.clarityDelta;
      map.set(ev.domain, existing);
    }

    const frictionLabel = classifyFrictionTag(ev);
    if (frictionLabel) {
      frictionCounts.set(frictionLabel, (frictionCounts.get(frictionLabel) ?? 0) + 1);
    }
  }

  const domainBreakdown = Array.from(map.values()).sort(
    (a, b) => b.points - a.points || b.count - a.count
  );
  const strongestDomain = domainBreakdown[0] ?? null;

  const sortedFriction = Array.from(frictionCounts.entries()).sort(
    (a, b) => b[1] - a[1]
  );
  const topFrictionTag =
    sortedFriction.length > 0
      ? { tag: sortedFriction[0][0], count: sortedFriction[0][1] }
      : null;

  const keepAction = strongestDomain
    ? `حافظ على وتيرة «${strongestDomain.label}» — حقق ${strongestDomain.count} إشارات ثبات (+${strongestDomain.points} نقطة).`
    : 'حافظ على خطوة واحدة يومية ثابتة مهما كانت صغيرة لتغذية صفاء المرآة.';

  const dropAction = topFrictionTag
    ? `أوقف مسبّب الاحتكاك الأبرز: «${topFrictionTag.tag}» عبر إغلاق الشاشة قبل النوم بـ 30 دقيقة.`
    : 'تخلَّ عن التشتت غير المقصود في الساعات المتأخرة واستبدله بتهدئة سريعة.';

  const leastActiveDomain: LifeDomain =
    !map.has('focus')
      ? 'focus'
      : !map.has('body')
        ? 'body'
        : !map.has('spirit')
          ? 'spirit'
          : 'health';

  const changeAction = `أضف خطوة مصغّرة واحدة يومياً في «${DOMAIN_ARABIC_LABELS[leastActiveDomain]}» لرفع توازن الأسبوع القادم.`;

  const summaryNarrative =
    recent.length === 0
      ? 'سجلك للأيام السبعة الماضية هادئ وبلا ضغط — خطوة واحدة اليوم في الصلاة أو التركيز ستفتح قراءة أسبوعك بوضوح.'
      : `خلال آخر 7 أيام سجلت ${recent.length} حركة حياة وجمعت ${totalPointsEarned} نقطة بصفاء صافي ${
          netClarityDelta >= 0 ? `+${netClarityDelta}` : netClarityDelta
        }%. ${
          strongestDomain
            ? `أقوى ركيزة لديك كانت «${strongestDomain.label}»`
            : 'توازنك متوزع بهدوء'
        }${
          topFrictionTag
            ? `، بينما شكّل «${topFrictionTag.tag}» نقطة الاحتكاك الأبرز`
            : ' دون أي احتكاك متكرر يُذكر'
        }.`;

  return {
    generatedAt: now.toISOString(),
    windowDays,
    totalEvents: recent.length,
    totalPointsEarned,
    netClarityDelta,
    strongestDomain,
    domainBreakdown,
    topFrictionTag,
    keepAction,
    dropAction,
    changeAction,
    summaryNarrative,
    narrativeSource: 'local_deterministic',
  };
}

export async function requestWeeklyDiagnosisWithOptionalAi(
  lifeEvents: LifeEvent[],
  userName: string,
  activeSeasonTitle: string,
  now: Date = new Date()
): Promise<WeeklyDiagnosisReport> {
  const localReport = generateLocalWeeklyDiagnosis(lifeEvents, now);

  if (typeof fetch !== 'function' || localReport.totalEvents === 0) {
    return localReport;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 6000) : null;

  try {
    const response = await authFetch('/api/weekly-diagnosis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller?.signal,
      body: JSON.stringify({
        userName,
        activeSeasonTitle,
        totalEvents: localReport.totalEvents,
        totalPointsEarned: localReport.totalPointsEarned,
        netClarityDelta: localReport.netClarityDelta,
        strongestDomain: localReport.strongestDomain?.label ?? null,
        topFrictionTag: localReport.topFrictionTag?.tag ?? null,
        keepAction: localReport.keepAction,
        dropAction: localReport.dropAction,
        changeAction: localReport.changeAction,
      }),
    });

    if (!response.ok) {
      return localReport;
    }

    const data = (await response.json()) as {
      enhancedNarrative?: string | null;
      fallback?: boolean;
    };

    if (
      typeof data.enhancedNarrative === 'string' &&
      data.enhancedNarrative.trim().length > 12
    ) {
      return {
        ...localReport,
        summaryNarrative: data.enhancedNarrative.trim(),
        narrativeSource: 'gemini_enhanced',
      };
    }

    return localReport;
  } catch {
    return localReport;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function createSevenDayMixedSeedEvents(now: Date = new Date()): LifeEvent[] {
  const nowMs = now.getTime();
  const dayMs = 24 * 3600_000;

  const template: Array<{
    daysAgo: number;
    domain: LifeDomain;
    eventType: string;
    clarityDelta: number;
    pointsDelta: number;
    causalTag: string;
  }> = [
    {
      daysAgo: 0,
      domain: 'spirit',
      eventType: 'quran_wird_logged',
      clarityDelta: 5,
      pointsDelta: 25,
      causalTag: 'ورد القرآن اليومي ومراجعة السور',
    },
    {
      daysAgo: 1,
      domain: 'focus',
      eventType: 'deep_work_verified',
      clarityDelta: 7,
      pointsDelta: 45,
      causalTag: 'إنجاز 50د: إنهاء ملخص المادة الأساسية',
    },
    {
      daysAgo: 1,
      domain: 'shield',
      eventType: 'late_night_risk',
      clarityDelta: -5,
      pointsDelta: 0,
      causalTag: 'سهر متأخر · تصفح في السرير',
    },
    {
      daysAgo: 2,
      domain: 'body',
      eventType: 'workout_full',
      clarityDelta: 6,
      pointsDelta: 70,
      causalTag: 'مختبر الجسم: تمرين كامل',
    },
    {
      daysAgo: 3,
      domain: 'spirit',
      eventType: 'prayer_congregation',
      clarityDelta: 7,
      pointsDelta: 15,
      causalTag: 'صلاة الفجر — جماعة / أول الوقت',
    },
    {
      daysAgo: 3,
      domain: 'shield',
      eventType: 'late_night_risk',
      clarityDelta: -4,
      pointsDelta: 0,
      causalTag: 'سهر متأخر · تصفح في السرير',
    },
    {
      daysAgo: 4,
      domain: 'finance',
      eventType: 'cooling_kept_blessing',
      clarityDelta: 5,
      pointsDelta: 15,
      causalTag: 'الاحتفاظ بالبركة بعد التبريد',
    },
    {
      daysAgo: 5,
      domain: 'wardrobe',
      eventType: 'outfit_accepted',
      clarityDelta: 2,
      pointsDelta: 10,
      causalTag: 'اعتماد إطلالة اليوم وتدوير الخزانة',
    },
    {
      daysAgo: 5,
      domain: 'garage',
      eventType: 'vehicle_service_completed',
      clarityDelta: 4,
      pointsDelta: 25,
      causalTag: 'إتمام صيانة: زيت المحرك',
    },
    {
      daysAgo: 6,
      domain: 'health',
      eventType: 'healthy_sleep_logged',
      clarityDelta: 4,
      pointsDelta: 15,
      causalTag: 'تسجيل النوم: 7.5 ساعات',
    },
  ];

  return template.map((item, idx) => ({
    id: `ev_v4_7d_${nowMs}_${idx}`,
    domain: item.domain,
    eventType: item.eventType,
    clarityDelta: item.clarityDelta,
    pointsDelta: item.pointsDelta,
    causalTag: item.causalTag,
    createdAt: new Date(nowMs - item.daysAgo * dayMs).toISOString(),
  }));
}
