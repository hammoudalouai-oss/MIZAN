import type { LifeDomain, MizanState } from '../types/mizan';

export type NutritionGoal = 'bulk' | 'maintain' | 'cut';

export interface BodyNutritionTargets {
  proteinGrams: number;
  waterLiters: number;
  calories: number;
}

export function computeBodyNutritionTargets(
  weightKg: number,
  goal: NutritionGoal
): BodyNutritionTargets {
  const safeWeight = Math.max(35, Math.min(220, Number(weightKg) || 70));
  const proteinMultiplier = goal === 'cut' ? 2.1 : goal === 'bulk' ? 1.9 : 1.7;
  const calorieBase = safeWeight * 31;
  const calories =
    goal === 'bulk'
      ? Math.round(calorieBase + 300)
      : goal === 'cut'
        ? Math.round(calorieBase - 350)
        : Math.round(calorieBase);

  return {
    proteinGrams: Math.round(safeWeight * proteinMultiplier),
    waterLiters: Math.round(safeWeight * 0.035 * 10) / 10,
    calories,
  };
}

export interface ZakatAndSavingsResult {
  isZakatDue: boolean;
  zakatAmount: number;
  needsAmount: number;
  wantsAmount: number;
  savingsAmount: number;
}

export function computeZakatAndSavings(
  eligibleSavings: number,
  nisabThreshold: number,
  monthlyIncome: number
): ZakatAndSavingsResult {
  const savings = Math.max(0, Number(eligibleSavings) || 0);
  const nisab = Math.max(0, Number(nisabThreshold) || 0);
  const income = Math.max(0, Number(monthlyIncome) || 0);
  const isZakatDue = savings >= nisab && nisab > 0;
  const zakatAmount = isZakatDue ? Math.round(savings * 0.025) : 0;

  return {
    isZakatDue,
    zakatAmount,
    needsAmount: Math.round(income * 0.5),
    wantsAmount: Math.round(income * 0.3),
    savingsAmount: Math.round(income * 0.2),
  };
}

export interface MicroSpendImpact {
  daily: number;
  weekly: number;
  monthly: number;
  yearly: number;
  yearlyEffortHours: number;
}

export function computeMicroSpendImpact(
  dailyAmount: number,
  hourlyEffortValue: number
): MicroSpendImpact {
  const daily = Math.max(0, Number(dailyAmount) || 0);
  const hourly = Math.max(1, Number(hourlyEffortValue) || 35);
  const yearly = Math.round(daily * 365);

  return {
    daily: Math.round(daily),
    weekly: Math.round(daily * 7),
    monthly: Math.round(daily * 30),
    yearly,
    yearlyEffortHours: Math.round((yearly / hourly) * 10) / 10,
  };
}

export interface DomainBalanceMetric {
  domain: LifeDomain | 'quran';
  label: string;
  count: number;
  scorePercent: number;
  accentHex: string;
}

export function computeSevenDomainBalance(
  state: MizanState,
  now: Date = new Date()
): DomainBalanceMetric[] {
  const cutoffMs = now.getTime() - 7 * 24 * 3600_000;
  const counts: Record<string, number> = {
    spirit: 0,
    focus: 0,
    body: 0,
    health: 0,
    finance: 0,
    shield: 0,
    quran: 0,
  };

  for (const ev of state.lifeEvents ?? []) {
    if (new Date(ev.createdAt).getTime() < cutoffMs) continue;
    if (ev.eventType.includes('quran') || ev.causalTag.includes('قرآن')) {
      counts.quran += 1;
    } else if (ev.domain in counts) {
      counts[ev.domain] += 1;
    }
  }

  counts.focus = Math.max(
    counts.focus,
    (state.focus.completedBlocks ?? []).filter(
      (b) => new Date(b.completedAt).getTime() >= cutoffMs
    ).length
  );
  counts.body = Math.max(
    counts.body,
    (state.body.workouts ?? []).filter(
      (w) => new Date(w.createdAt).getTime() >= cutoffMs
    ).length
  );

  const defs: Array<{
    domain: LifeDomain | 'quran';
    label: string;
    target: number;
    accentHex: string;
  }> = [
    { domain: 'spirit', label: 'الروح والصلاة', target: 14, accentHex: '#E5B869' },
    { domain: 'focus', label: 'التركيز العميق', target: 7, accentHex: '#2DD4BF' },
    { domain: 'body', label: 'الجسد واللياقة', target: 4, accentHex: '#2DD4BF' },
    { domain: 'health', label: 'الصحة والاستشفاء', target: 7, accentHex: '#2DD4BF' },
    { domain: 'quran', label: 'القرآن والحفظ', target: 7, accentHex: '#E5B869' },
    { domain: 'finance', label: 'المال والأمنيات', target: 4, accentHex: '#E5B869' },
    { domain: 'shield', label: 'الدرع والثبات', target: 3, accentHex: '#94A3B8' },
  ];

  return defs.map((d) => {
    const count = counts[d.domain] ?? 0;
    const scorePercent = Math.min(100, Math.round((count / d.target) * 100));
    return {
      domain: d.domain,
      label: d.label,
      count,
      scorePercent,
      accentHex: d.accentHex,
    };
  });
}
