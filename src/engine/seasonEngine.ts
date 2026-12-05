import type { BodySeasonFocus, MizanState, SeasonId, UserMode } from '../types/mizan';

export interface SeasonProfileMeta {
  id: SeasonId;
  title: string;
  shortLabel: string;
  subtitle: string;
  rhythmHeadline: string;
  accentTone: 'teal' | 'gold' | 'ocean';
}

export const SEASON_PROFILES: Record<SeasonId, SeasonProfileMeta> = {
  default: {
    id: 'default',
    title: 'الموسم العادي',
    shortLabel: 'العادي',
    subtitle: 'إيقاع متوازن بين الصلاة، التركيز، وصحة الجسد طوال العام.',
    rhythmHeadline: 'توازن يومي هادئ على الكتل الست',
    accentTone: 'teal',
  },
  ramadan: {
    id: 'ramadan',
    title: 'موسم رمضان',
    shortLabel: 'رمضان',
    subtitle: 'يضبط الإيقاع نحو السحور والإفطار والتراويح ومضاعفة الورد القرآني بهدوء.',
    rhythmHeadline: 'إيقاع السحور ← الإفطار ← التراويح والورد القرآني',
    accentTone: 'gold',
  },
  exams: {
    id: 'exams',
    title: 'موسم الامتحانات',
    shortLabel: 'الامتحانات',
    subtitle: 'أولوية قصوى لجلسات التركيز 50 دقيقة، حماية النوم، وتخفيف التوتر.',
    rhythmHeadline: 'تركيز عميق 50د + حماية 7.5 ساعات نوم',
    accentTone: 'ocean',
  },
  bulk_cut: {
    id: 'bulk_cut',
    title: 'موسم التضخيم / التنشيف',
    shortLabel: 'اللياقة',
    subtitle: 'يرفع أولوية استشفاء العضلات، الماء والبروتين، وثبات التمرين.',
    rhythmHeadline: 'استشفاء عضلي منضبط + ترطيب وبروتين يومي',
    accentTone: 'teal',
  },
};

export interface SeasonCalibrationResult {
  seasonId: SeasonId;
  title: string;
  shortLabel: string;
  rhythmHeadline: string;
  accentTone: 'teal' | 'gold' | 'ocean';
  recommendedQuranPages: number;
  recommendedFocusBlocksPerDay: number;
  recommendedSleepMinHours: number;
  workoutEmphasisLabel: string;
  priorityPillars: string[];
}

function getBaseQuranPages(mode: UserMode): number {
  if (mode === 'silentRebuild') return 2;
  if (mode === 'balanced') return 5;
  return 10;
}

export function applySeasonCalibration(state: MizanState): SeasonCalibrationResult {
  const mode: UserMode = state.profile?.mode ?? 'balanced';
  const seasonId: SeasonId = state.season?.activeSeason ?? 'default';
  const bodyFocus: BodySeasonFocus = state.season?.bodySeasonFocus ?? 'bulk';
  const meta = SEASON_PROFILES[seasonId];

  if (seasonId === 'ramadan') {
    return {
      seasonId,
      title: meta.title,
      shortLabel: meta.shortLabel,
      rhythmHeadline: meta.rhythmHeadline,
      accentTone: meta.accentTone,
      recommendedQuranPages:
        mode === 'silentRebuild' ? 4 : mode === 'balanced' ? 10 : 20,
      recommendedFocusBlocksPerDay: 1,
      recommendedSleepMinHours: 6.5,
      workoutEmphasisLabel: 'تمرين خفيف أو متوسط قبل الإفطار أو بعد التراويح',
      priorityPillars: ['السحور والفجر', 'الورد والتراويح', 'حفظ السكينة'],
    };
  }

  if (seasonId === 'exams') {
    return {
      seasonId,
      title: meta.title,
      shortLabel: meta.shortLabel,
      rhythmHeadline: meta.rhythmHeadline,
      accentTone: meta.accentTone,
      recommendedQuranPages: mode === 'silentRebuild' ? 1 : 2,
      recommendedFocusBlocksPerDay: mode === 'silentRebuild' ? 2 : 3,
      recommendedSleepMinHours: 7.5,
      workoutEmphasisLabel: 'حركة قصيرة 15–20 دقيقة لتفريغ التوتر دون استنزاف',
      priorityPillars: ['كتل تركيز 50د', 'نوم ≥ 7.5 س', 'تخفيف التشتت'],
    };
  }

  if (seasonId === 'bulk_cut') {
    return {
      seasonId,
      title: meta.title,
      shortLabel: meta.shortLabel,
      rhythmHeadline:
        bodyFocus === 'bulk'
          ? 'موسم التضخيم: بناء القوة + فائض غذائي منضبط'
          : 'موسم التنشيف: حماية العضل + حركة يومية متزنة',
      accentTone: meta.accentTone,
      recommendedQuranPages: getBaseQuranPages(mode),
      recommendedFocusBlocksPerDay: 1,
      recommendedSleepMinHours: 8,
      workoutEmphasisLabel:
        bodyFocus === 'bulk'
          ? 'أولوية التدرّج في الأوزان والنوم 8 ساعات للاستشفاء'
          : 'حفظ الكتلة العضلية مع خطوات يومية وترطيب عالٍ',
      priorityPillars: ['استشفاء العضلات', 'الماء والبروتين', 'ثبات الجدول'],
    };
  }

  return {
    seasonId: 'default',
    title: meta.title,
    shortLabel: meta.shortLabel,
    rhythmHeadline: meta.rhythmHeadline,
    accentTone: meta.accentTone,
    recommendedQuranPages: getBaseQuranPages(mode),
    recommendedFocusBlocksPerDay: mode === 'deepBuild' ? 2 : 1,
    recommendedSleepMinHours: 7,
    workoutEmphasisLabel: 'تمرين متزن مع مراقبة تعافي العضلات',
    priorityPillars: ['ثبات الصلاة', 'إنجاز هادئ', 'نوم متوازن'],
  };
}
