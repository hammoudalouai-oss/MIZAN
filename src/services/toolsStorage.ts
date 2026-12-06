import { localDateKey } from '../utils/dateKey';

export interface GratitudeEntry {
  id: string;
  text: string;
  createdAt: string;
}

export interface ToolsSuiteState {
  tasbihPhraseId: string;
  tasbihCount: number;
  tasbihTarget: number;
  tasbihLifetimeTotal: number;
  dailyIntention: string;
  dailyIntentionDate: string;
  charityCountToday: number;
  charityLifetimeCount: number;
  charityDate: string;
  gratitudeEntries: GratitudeEntry[];
  adhkarChecked: Record<string, string[]>; // key: "YYYY-MM-DD:morning|evening"
  windDownChecked: Record<string, string[]>; // key: "YYYY-MM-DD"
  detoxEndsAt: string | null;
  detoxDurationMin: number;
  detoxTotalMinutes: number;
  breathingCyclesTotal: number;
  nutritionWeightKg: number;
  nutritionGoal: 'bulk' | 'maintain' | 'cut';
  zakatSavings: number;
  zakatNisab: number;
  monthlyIncome: number;
  microSpendDaily: number;
}

const TOOLS_STORAGE_KEY = 'mizan:v1:tools_suite';

export function createDefaultToolsSuiteState(todayKey: string): ToolsSuiteState {
  return {
    tasbihPhraseId: 'subhanallah',
    tasbihCount: 0,
    tasbihTarget: 33,
    tasbihLifetimeTotal: 0,
    dailyIntention: '',
    dailyIntentionDate: todayKey,
    charityCountToday: 0,
    charityLifetimeCount: 0,
    charityDate: todayKey,
    gratitudeEntries: [],
    adhkarChecked: {},
    windDownChecked: {},
    detoxEndsAt: null,
    detoxDurationMin: 30,
    detoxTotalMinutes: 0,
    breathingCyclesTotal: 0,
    nutritionWeightKg: 72,
    nutritionGoal: 'maintain',
    zakatSavings: 25000,
    zakatNisab: 22000,
    monthlyIncome: 6000,
    microSpendDaily: 15,
  };
}

export const toolsStorage = {
  load(todayKey: string = localDateKey()): ToolsSuiteState {
    const fallback = createDefaultToolsSuiteState(todayKey);
    if (typeof window === 'undefined') return fallback;
    try {
      const raw = window.localStorage.getItem(TOOLS_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<ToolsSuiteState>;
      const charityReset = parsed.charityDate !== todayKey;
      const intentionReset = parsed.dailyIntentionDate !== todayKey;
      return {
        ...fallback,
        ...parsed,
        dailyIntention: intentionReset ? '' : parsed.dailyIntention || '',
        dailyIntentionDate: todayKey,
        charityCountToday: charityReset ? 0 : Number(parsed.charityCountToday) || 0,
        charityDate: todayKey,
        gratitudeEntries: Array.isArray(parsed.gratitudeEntries)
          ? parsed.gratitudeEntries
          : [],
        adhkarChecked:
          parsed.adhkarChecked && typeof parsed.adhkarChecked === 'object'
            ? parsed.adhkarChecked
            : {},
        windDownChecked:
          parsed.windDownChecked && typeof parsed.windDownChecked === 'object'
            ? parsed.windDownChecked
            : {},
      };
    } catch {
      return fallback;
    }
  },

  save(state: ToolsSuiteState): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(TOOLS_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  },
};
