export type PitchKey =
  | 'friend_streak'
  | 'streak_freeze'
  | 'streak_extended'
  | 'leaderboard'
  | 'progress_loss';

export interface PitchStat {
  shown: number;
  opened: number;
}

export type PitchStatsMap = Record<PitchKey, PitchStat>;

const PITCH_STATS_KEY = 'mizan:v1:pitch_stats';

export const RETENTION_PITCH_COPY: Record<PitchKey, { title: string; body: string }> = {
  friend_streak: {
    title: 'رفقة الخير في ميزان',
    body: 'خطوة واحدة اليوم تحفظ سلسلة التزامك وتبقي إيقاعك متصلاً.',
  },
  streak_freeze: {
    title: 'درع السلسلة متاح لك',
    body: 'لا تقلق من انشغال اليوم — خطوة سريعة بـ 5 دقائق تحمي سلسلتك.',
  },
  streak_extended: {
    title: 'واصل سلسلة إنجازك!',
    body: 'أنت قريب من تمديد سلسلتك ليوم جديد. دقيقة واحدة تكفي الآن.',
  },
  leaderboard: {
    title: 'تقدمك الأسبوعي ينتظرك',
    body: 'مقارنة بأمس، نقاطك هذا الأسبوع في صعود — سجّل خطوة سريعة.',
  },
  progress_loss: {
    title: 'لا تفقد ما بنيته هذا الأسبوع',
    body: 'أنجزت خطوات رائعة مؤخراً — حافظ على رصيدك بضغطة واحدة.',
  },
};

export function createDefaultPitchStats(): PitchStatsMap {
  return {
    friend_streak: { shown: 0, opened: 0 },
    streak_freeze: { shown: 0, opened: 0 },
    streak_extended: { shown: 0, opened: 0 },
    leaderboard: { shown: 0, opened: 0 },
    progress_loss: { shown: 0, opened: 0 },
  };
}

export function loadPitchStats(): PitchStatsMap {
  if (typeof window === 'undefined') return createDefaultPitchStats();
  try {
    const raw = window.localStorage.getItem(PITCH_STATS_KEY);
    if (!raw) return createDefaultPitchStats();
    return { ...createDefaultPitchStats(), ...(JSON.parse(raw) as Partial<PitchStatsMap>) };
  } catch {
    return createDefaultPitchStats();
  }
}

export function savePitchStats(stats: PitchStatsMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PITCH_STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

/**
 * Picks the pitch with the highest historical open rate, rotating when ignored
 * or when notifications are off so we never spam the same message.
 */
export function selectBestRetentionPitch(
  stats: PitchStatsMap,
  lastPitch?: PitchKey | null
): PitchKey {
  const keys = Object.keys(RETENTION_PITCH_COPY) as PitchKey[];
  let bestKey: PitchKey = keys[0];
  let bestScore = -1;

  for (const key of keys) {
    const entry = stats[key] ?? { shown: 0, opened: 0 };
    // Laplace-smoothed open rate + small exploration bonus for unseen pitches
    const rate = (entry.opened + 1) / (entry.shown + 2);
    const rotationPenalty = key === lastPitch ? 0.15 : 0;
    const score = rate - rotationPenalty;
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }

  return bestKey;
}

export function recordPitchShown(key: PitchKey): PitchStatsMap {
  const stats = loadPitchStats();
  stats[key] = {
    shown: (stats[key]?.shown ?? 0) + 1,
    opened: stats[key]?.opened ?? 0,
  };
  savePitchStats(stats);
  return stats;
}

export function recordPitchOpened(key: PitchKey): PitchStatsMap {
  const stats = loadPitchStats();
  stats[key] = {
    shown: Math.max(1, stats[key]?.shown ?? 0),
    opened: (stats[key]?.opened ?? 0) + 1,
  };
  savePitchStats(stats);
  return stats;
}
