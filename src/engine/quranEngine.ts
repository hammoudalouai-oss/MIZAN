import type {
  MemorizedUnit,
  QuranEaseRating,
  QuranRecitationClip,
  SeasonId,
  UserMode,
} from '../types/mizan';

export interface SurahPreset {
  id: number;
  nameArabic: string;
  versesCount: number;
  sampleVerse: string;
  sampleKey: string;
}

export const SURAH_PRESETS: SurahPreset[] = [
  {
    id: 1,
    nameArabic: 'الفاتحة',
    versesCount: 7,
    sampleVerse: 'اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ',
    sampleKey: '1:6',
  },
  {
    id: 18,
    nameArabic: 'الكهف',
    versesCount: 110,
    sampleVerse: 'رَبَّنَا آتِنَا مِن لَّدُنكَ رَحْمَةً وَهَيِّئْ لَنَا مِنْ أَمْرِنَا رَشَدًا',
    sampleKey: '18:10',
  },
  {
    id: 36,
    nameArabic: 'يس',
    versesCount: 83,
    sampleVerse: 'سَلَامٌ قَوْلًا مِّن رَّبٍّ رَّحِيمٍ',
    sampleKey: '36:58',
  },
  {
    id: 55,
    nameArabic: 'الرحمن',
    versesCount: 78,
    sampleVerse: 'فَبِأَيِّ آلَاءِ رَبِّكُمَا تُكَذِّبَانِ',
    sampleKey: '55:13',
  },
  {
    id: 67,
    nameArabic: 'الملك',
    versesCount: 30,
    sampleVerse: 'تَبَارَكَ الَّذِي بِيَدِهِ الْمُلْكُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ',
    sampleKey: '67:1',
  },
  {
    id: 87,
    nameArabic: 'الأعلى',
    versesCount: 19,
    sampleVerse: 'سَبِّحِ اسْمَ رَبِّكَ الْأَعْلَى',
    sampleKey: '87:1',
  },
  {
    id: 93,
    nameArabic: 'الضحى',
    versesCount: 11,
    sampleVerse: 'وَلَسَوْفَ يُعْطِيكَ رَبُّكَ فَتَرْضَىٰ',
    sampleKey: '93:5',
  },
  {
    id: 94,
    nameArabic: 'الشرح',
    versesCount: 8,
    sampleVerse: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا',
    sampleKey: '94:5-6',
  },
  {
    id: 112,
    nameArabic: 'الإخلاص',
    versesCount: 4,
    sampleVerse: 'قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ',
    sampleKey: '112:1-2',
  },
];

export const QURAN_EASE_LABELS: Record<QuranEaseRating, string> = {
  easy: 'سهل',
  medium: 'متوسط',
  needs_review: 'يحتاج مراجعة',
};

export const SPACED_INTERVAL_LADDER = [1, 3, 7, 14, 30] as const;

export const DAILY_PAGE_TARGET_OPTIONS = [1, 2, 5, 10, 20] as const;

export function getRecommendedDailyPagesForMode(
  mode: UserMode,
  season: SeasonId = 'default'
): number {
  if (season === 'ramadan') {
    if (mode === 'silentRebuild') return 4;
    if (mode === 'balanced') return 10;
    return 20;
  }
  if (mode === 'silentRebuild') return 2;
  if (mode === 'balanced') return 5;
  return 10;
}

export function scheduleNextReview(
  unit: MemorizedUnit,
  ease: QuranEaseRating,
  now: Date = new Date()
): MemorizedUnit {
  const nowIso = now.toISOString();
  let nextInterval = 1;

  if (ease === 'needs_review') {
    nextInterval = 1;
  } else if (ease === 'medium') {
    const idx = SPACED_INTERVAL_LADDER.findIndex((d) => d >= unit.intervalDays);
    if (idx === -1) {
      nextInterval = 3;
    } else if (unit.repetitionCount < 1) {
      nextInterval = SPACED_INTERVAL_LADDER[idx];
    } else {
      nextInterval =
        SPACED_INTERVAL_LADDER[Math.min(SPACED_INTERVAL_LADDER.length - 1, idx + 1)];
    }
  } else {
    // easy
    const idx = SPACED_INTERVAL_LADDER.findIndex((d) => d > unit.intervalDays);
    nextInterval =
      idx === -1
        ? SPACED_INTERVAL_LADDER[SPACED_INTERVAL_LADDER.length - 1]
        : SPACED_INTERVAL_LADDER[idx];
  }

  const nextReviewAt = new Date(now.getTime() + nextInterval * 24 * 3600_000).toISOString();

  return {
    ...unit,
    ease,
    intervalDays: nextInterval,
    repetitionCount: unit.repetitionCount + 1,
    lastReviewedAt: nowIso,
    nextReviewAt,
  };
}

export function buildSpacedReviewQueue(
  memorizedUnits: MemorizedUnit[],
  now: Date = new Date()
): {
  dueNow: MemorizedUnit[];
  upcoming: MemorizedUnit[];
  totalCount: number;
} {
  const nowMs = now.getTime();
  const sorted = [...memorizedUnits].sort(
    (a, b) => new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime()
  );

  const dueNow = sorted.filter((u) => new Date(u.nextReviewAt).getTime() <= nowMs);
  const upcoming = sorted.filter((u) => new Date(u.nextReviewAt).getTime() > nowMs);

  return {
    dueNow,
    upcoming,
    totalCount: memorizedUnits.length,
  };
}

export async function fetchQuranRecitationClip(
  surahId: number
): Promise<QuranRecitationClip> {
  const preset =
    SURAH_PRESETS.find((s) => s.id === surahId) ?? SURAH_PRESETS[SURAH_PRESETS.length - 2];
  const nowIso = new Date().toISOString();

  const fallback: QuranRecitationClip = {
    surahId: preset.id,
    surahName: preset.nameArabic,
    audioUrl: null,
    verseArabic: preset.sampleVerse,
    verseKey: preset.sampleKey,
    source: 'offline_fallback',
    fetchedAt: nowIso,
  };

  if (typeof fetch !== 'function') {
    return fallback;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;

  try {
    const [verseRes, audioRes] = await Promise.all([
      fetch(
        `https://api.quran.com/api/v4/verses/by_chapter/${preset.id}?language=ar&fields=text_uthmani&per_page=1`,
        { signal: controller?.signal }
      ),
      fetch(`https://api.quran.com/api/v4/chapter_recitations/7/${preset.id}`, {
        signal: controller?.signal,
      }),
    ]);

    let verseArabic = preset.sampleVerse;
    let verseKey = preset.sampleKey;
    let audioUrl: string | null = null;

    if (verseRes.ok) {
      const verseJson = (await verseRes.json()) as {
        verses?: Array<{ text_uthmani?: string; verse_key?: string }>;
      };
      const firstVerse = verseJson.verses?.[0];
      if (firstVerse?.text_uthmani) {
        verseArabic = firstVerse.text_uthmani;
        verseKey = firstVerse.verse_key || preset.sampleKey;
      }
    }

    if (audioRes.ok) {
      const audioJson = (await audioRes.json()) as {
        audio_file?: { audio_url?: string };
      };
      const rawUrl = audioJson.audio_file?.audio_url;
      if (typeof rawUrl === 'string' && rawUrl.startsWith('http')) {
        audioUrl = rawUrl;
      }
    }

    if (verseRes.ok || audioRes.ok) {
      return {
        surahId: preset.id,
        surahName: preset.nameArabic,
        audioUrl,
        verseArabic,
        verseKey,
        source: 'quran_com',
        fetchedAt: new Date().toISOString(),
      };
    }

    return fallback;
  } catch {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
