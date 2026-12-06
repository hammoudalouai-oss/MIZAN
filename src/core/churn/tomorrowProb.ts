import { localDateKey } from '../../utils/dateKey';

export type OpenSource =
  | 'notification'
  | 'widget'
  | 'shortcut'
  | 'launcher'
  | 'deep_link';

export interface TomorrowProbInput {
  previousRecordDate: string | null; // YYYY-MM-DD
  streak: number;
  numSessionsCompletedToday: number;
  numChallengesIncorrect: number;
  crashedSinceLastOpen: boolean;
  lastActiveTimestamp: number; // epoch ms
  nowMs?: number;
}

export interface ChurnPrediction {
  latestTomorrowProb: number; // 0.0 .. 1.0
  riskBand: 'low' | 'medium' | 'high';
  daysSinceLastRecord: number;
  openSource: OpenSource;
  computedAt: string;
}

const CHURN_STORAGE_KEY = 'mizan:v1:churn_state';
const CRASH_FLAG_KEY = 'mizan:v1:unclean_exit';

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

function daysBetweenDateKeys(prevKey: string | null, todayKey: string): number {
  if (!prevKey) return 1;
  const prevMs = Date.parse(`${prevKey}T00:00:00Z`);
  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  if (Number.isNaN(prevMs) || Number.isNaN(todayMs)) return 0;
  return Math.max(0, Math.round((todayMs - prevMs) / 86_400_000));
}

/**
 * Logistic regression model predicting probability (0..1) that the user returns tomorrow.
 */
export function computeTomorrowProb(input: TomorrowProbInput): number {
  const nowMs = input.nowMs ?? Date.now();
  const todayKey = localDateKey(new Date(nowMs));
  const daysGap = daysBetweenDateKeys(input.previousRecordDate, todayKey);
  const hoursIdle = Math.max(0, (nowMs - input.lastActiveTimestamp) / 3_600_000);

  // Calibrated logistic regression weights
  const z =
    0.35 +
    0.18 * Math.min(input.streak, 14) +
    0.42 * Math.min(input.numSessionsCompletedToday, 6) -
    0.32 * Math.min(input.numChallengesIncorrect, 5) -
    0.65 * Math.min(daysGap, 7) -
    0.025 * Math.min(hoursIdle, 72) -
    (input.crashedSinceLastOpen ? 0.85 : 0);

  const prob = sigmoid(z);
  return Math.round(prob * 1000) / 1000;
}

export function detectOpenSource(): OpenSource {
  if (typeof window === 'undefined') return 'launcher';
  try {
    const params = new URLSearchParams(window.location.search);
    const src = params.get('open_source');
    if (
      src === 'notification' ||
      src === 'widget' ||
      src === 'shortcut' ||
      src === 'launcher' ||
      src === 'deep_link'
    ) {
      return src;
    }
    if (window.location.hash && window.location.hash.length > 2) {
      return 'deep_link';
    }
  } catch {
    // ignore URL errors
  }
  return 'launcher';
}

export function markSessionAlive(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const hadUnclean = window.localStorage.getItem(CRASH_FLAG_KEY) === '1';
    window.localStorage.setItem(CRASH_FLAG_KEY, '1');
    return hadUnclean;
  } catch {
    return false;
  }
}

export function markSessionCleanExit(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CRASH_FLAG_KEY, '0');
  } catch {
    // ignore
  }
}

export function saveLocalChurnPrediction(prediction: ChurnPrediction): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CHURN_STORAGE_KEY, JSON.stringify(prediction));
  } catch {
    // ignore storage quota
  }
}

export function loadLocalChurnPrediction(): ChurnPrediction | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CHURN_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ChurnPrediction) : null;
  } catch {
    return null;
  }
}
