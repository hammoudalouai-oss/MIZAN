import type {
  PrayerBaseline,
  PrimaryDrive,
  SleepQuality,
  StruggleIntensity,
} from '../../types/mizan';

export interface DriveOption {
  id: PrimaryDrive;
  label: string;
  hint: string;
}

export const PRIMARY_DRIVE_OPTIONS: DriveOption[] = [
  {
    id: 'body_fitness',
    label: 'الجسم والرياضة',
    hint: 'طاقة أعلى وحركة ثابتة تناسب يومك',
  },
  {
    id: 'finance_goals',
    label: 'ضبط المال والأهداف',
    hint: 'تحقيق أمنياتك بميزانية مرتاحة وواعية',
  },
  {
    id: 'study_focus',
    label: 'الدراسة والتركيز',
    hint: 'إنجاز أعمق بذهن صافٍ وبلا تشتّت',
  },
  {
    id: 'spirit_calm',
    label: 'السكينة والالتزام الديني',
    hint: 'طمأنينة داخلية وعلاقة أهدأ مع وقتك',
  },
  {
    id: 'habit_freedom',
    label: 'التحرر من عادة سيئة',
    hint: 'تعافٍ تدريجي بهدوء وخصوصية تامة',
  },
];

export const PRAYER_BASELINE_OPTIONS: Array<{
  value: PrayerBaseline;
  label: string;
}> = [
  { value: 0, label: 'لا أصلي حالياً' },
  { value: 1, label: 'أصلي أحياناً وبشكل متقطع' },
  { value: 2, label: 'أحافظ على أغلب الصلوات' },
  { value: 3, label: 'أصلي الخمس مع بعض التذبذب' },
  { value: 4, label: 'أحافظ على الخمس بانتظام' },
];

export const SLEEP_QUALITY_OPTIONS: Array<{
  value: SleepQuality;
  label: string;
}> = [
  { value: 0, label: 'مضطرب جداً' },
  { value: 1, label: 'متقطع وغير كافٍ' },
  { value: 2, label: 'جيد في الغالب' },
  { value: 3, label: 'هادئ ومنتظم' },
];

export const STRUGGLE_INTENSITY_OPTIONS: Array<{
  value: StruggleIntensity;
  label: string;
}> = [
  { value: 1, label: 'خفيفة' },
  { value: 2, label: 'متوسطة' },
  { value: 3, label: 'متكررة وأريد التغيير' },
];

export const WISHLIST_PRESETS: Array<{
  name: string;
  price: number;
}> = [
  { name: 'كرياتين', price: 140 },
  { name: 'عطر', price: 280 },
  { name: 'قطعة ملابس', price: 220 },
  { name: 'إكسسوار سيارة', price: 180 },
];
