import type {
  DailyMinutesBudget,
  EnergyPeakWindow,
  PrayerBaseline,
  PrimaryDrive,
  SeasonId,
  SleepQuality,
  StruggleIntensity,
} from '../../types/mizan';

export interface DriveOption {
  id: PrimaryDrive;
  label: string;
  hint: string;
  moduleTag: string;
}

export const PRIMARY_DRIVE_OPTIONS: DriveOption[] = [
  {
    id: 'body_fitness',
    label: 'الجسم والرياضة',
    hint: 'طاقة أعلى وحركة ثابتة تناسب يومك',
    moduleTag: 'مختبر الجسد',
  },
  {
    id: 'finance_goals',
    label: 'ضبط المال والأهداف',
    hint: 'تحقيق أمنياتك بميزانية مرتاحة وواعية',
    moduleTag: 'الميزانية والأمنيات',
  },
  {
    id: 'study_focus',
    label: 'الدراسة والتركيز',
    hint: 'إنجاز أعمق بذهن صافٍ وبلا تشتّت',
    moduleTag: 'بوصلة التركيز',
  },
  {
    id: 'spirit_calm',
    label: 'السكينة والالتزام الديني',
    hint: 'طمأنينة داخلية وعلاقة أهدأ مع وقتك',
    moduleTag: 'الصلوات والقرآن',
  },
  {
    id: 'habit_freedom',
    label: 'التحرر من عادة سيئة',
    hint: 'تعافٍ تدريجي بهدوء وخصوصية تامة',
    moduleTag: 'الدرع والخزنة',
  },
];

export const ONBOARDING_SEASON_OPTIONS: Array<{
  id: SeasonId;
  label: string;
  hint: string;
}> = [
  { id: 'default', label: 'إيقاع متوازن', hint: 'توزيع هادئ طوال العام' },
  { id: 'ramadan', label: 'رمضان', hint: 'أولوية للورد والسكينة' },
  { id: 'exams', label: 'امتحانات / مشروع', hint: 'تركيز عميق وحماية النوم' },
  { id: 'bulk_cut', label: 'لياقة وبناء جسمي', hint: 'استشفاء، ماء وتمرين' },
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

export const ENERGY_PEAK_OPTIONS: Array<{
  id: EnergyPeakWindow;
  label: string;
  hint: string;
}> = [
  { id: 'fajr_morning', label: 'الفجر والصباح', hint: 'أصفى ذهن لبدايات مبكرة' },
  { id: 'midday', label: 'الظهيرة', hint: 'إنجاز عملي منتصف اليوم' },
  { id: 'evening', label: 'العصر والمساء', hint: 'تدرّج هادئ بعد الدوام' },
  { id: 'night', label: 'الليل الهادئ', hint: 'تركيز وتأمل في السكون' },
];

export const DAILY_BUDGET_OPTIONS: Array<{
  minutes: DailyMinutesBudget;
  label: string;
  hint: string;
}> = [
  { minutes: 15, label: '15 د', hint: 'خطوة خفيفة' },
  { minutes: 30, label: '30 د', hint: 'توازن يومي' },
  { minutes: 45, label: '45 د', hint: 'بناء جاد' },
  { minutes: 60, label: '60+ د', hint: 'تركيز عميق' },
];

export const STRUGGLE_INTENSITY_OPTIONS: Array<{
  value: StruggleIntensity;
  label: string;
}> = [
  { value: 1, label: 'خفيفة' },
  { value: 2, label: 'متوسطة' },
  { value: 3, label: 'متكررة وأريد التغيير' },
];

export const CURRENCY_OPTIONS: Array<{
  code: string;
  label: string;
}> = [
  { code: 'د.ج', label: 'د.ج (الجزائر)' },
  { code: 'ر.س', label: 'ر.س (السعودية)' },
  { code: 'د.إ', label: 'د.إ (الإمارات)' },
  { code: 'ج.م', label: 'ج.م (مصر)' },
  { code: '$', label: '$ (USD)' },
];

export const WISHLIST_PRESETS: Array<{
  name: string;
  price: number;
  tag: string;
}> = [
  { name: 'كرياتين', price: 140, tag: 'لياقة' },
  { name: 'عطر', price: 280, tag: 'أناقة' },
  { name: 'قطعة ملابس', price: 220, tag: 'خزانة' },
  { name: 'إكسسوار سيارة', price: 180, tag: 'كراج' },
  { name: 'كتاب / دورة', price: 120, tag: 'تركيز' },
  { name: 'ساعة ذكية', price: 450, tag: 'هدف أكبر' },
];

export const DAILY_ROLE_OPTIONS: Array<{ id: string; label: string; hint: string }> = [
  { id: 'student', label: 'طالب', hint: 'دراسة وامتحانات وموازنة وقت' },
  { id: 'employee', label: 'موظف بدوام', hint: 'التزامات عمل وعائلة يومية' },
  { id: 'freelancer', label: 'عمل حر / مشروع', hint: 'إدارة ذاتية وإنجاز مرن' },
  { id: 'transition', label: 'مرحلة ترتيب وبحث', hint: 'بناء روتين جديد من الصفر' },
];

export const WEEKLY_GOAL_PRESETS: string[] = [
  'تثبيت الصلوات الخمس في وقتها',
  'إنجاز ساعة تركيز يومياً لعملي أو دراستي',
  'الالتزام بورد قرآن يومي وتدبر',
  'تحسين النوم واللياقة هذا الأسبوع',
  'ضبط المصاريف وتقليل الشراء العفوي',
];

export const QURAN_PAGES_OPTIONS: Array<{ pages: number; label: string; hint: string }> = [
  { pages: 1, label: 'صفحة واحدة', hint: 'بداية خفيفة ومستمرة' },
  { pages: 2, label: 'صفحتان', hint: 'توازن يومي مريح' },
  { pages: 4, label: '4 صفحات', hint: 'ورد يومي راسخ' },
  { pages: 10, label: '10 صفحات', hint: 'نصف جزء يومياً' },
];

export const SLEEP_HOURS_OPTIONS: Array<{ hours: number; label: string }> = [
  { hours: 5, label: 'أقل من 5 ساعات' },
  { hours: 6, label: 'حوالي 6 ساعات' },
  { hours: 7, label: 'حوالي 7 ساعات' },
  { hours: 8, label: '8 ساعات أو أكثر' },
];

export const FITNESS_LEVEL_OPTIONS: Array<{
  id: 'beginner' | 'intermediate' | 'active';
  label: string;
  hint: string;
}> = [
  { id: 'beginner', label: 'بداية خفيفة', hint: 'مشي أو حركة بسيطة في المنزل' },
  { id: 'intermediate', label: 'متوسط النشاط', hint: 'تمارين 2 إلى 3 مرات أسبوعياً' },
  { id: 'active', label: 'نشيط ومنتظم', hint: '4+ حصص أسبوعياً أو رياضة دائمة' },
];

export const BODY_GOAL_OPTIONS: Array<{
  id: 'strength_gain' | 'lean_cut' | 'mobility_recovery' | 'general_fitness';
  label: string;
}> = [
  { id: 'general_fitness', label: 'نشاط وصحة عامة' },
  { id: 'strength_gain', label: 'بناء القوة والعضل' },
  { id: 'lean_cut', label: 'تنزيل الوزن وحرق الدهون' },
  { id: 'mobility_recovery', label: 'الراحة وجودة النوم' },
];

export const DISTRACTION_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'phone_social', label: 'الهاتف ومواقع التواصل' },
  { id: 'procrastination', label: 'التسويف وصعوبة البداية' },
  { id: 'fatigue', label: 'الإرهاق وتقلب النوم' },
  { id: 'interruptions', label: 'كثرة المقاطعات والمهام' },
];

export const FOCUS_LENGTH_OPTIONS: Array<{ minutes: number; label: string }> = [
  { minutes: 20, label: '20 دقيقة (سريع)' },
  { minutes: 25, label: '25 دقيقة (بومودورو)' },
  { minutes: 45, label: '45 دقيقة (عميق)' },
  { minutes: 60, label: '60 دقيقة (مكثف)' },
];

export const SPENDING_STYLE_OPTIONS: Array<{
  id: 'saver' | 'balanced' | 'impulsive';
  label: string;
  hint: string;
}> = [
  { id: 'saver', label: 'أدّخر بانتظام', hint: 'أضع ميزانية وألتزم بها غالباً' },
  { id: 'balanced', label: 'متوازن أحياناً', hint: 'أضبط نفسي لكن قد أنجرف أحياناً' },
  { id: 'impulsive', label: 'أصرف بعفوية', hint: 'أحتاج تذكيراً قبل الشراء غير الضروري' },
];

export const STARTER_HABIT_OPTIONS: Array<{ id: string; title: string; hint: string }> = [
  { id: 'water', title: 'شرب 8 أكواب ماء', hint: 'طاقة وتركيز طوال اليوم' },
  { id: 'walk', title: 'مشي 20 دقيقة', hint: 'تصفية الذهن وتنشيط الجسم' },
  { id: 'adhkar', title: 'أذكار الصباح والمساء', hint: 'طمأنينة وحفظ يومي' },
  { id: 'plan_night', title: 'ترتيب مهام الغد قبل النوم', hint: 'بداية واضحة دون حيرة' },
  { id: 'no_late_screen', title: 'ترك الهاتف قبل النوم بـ 30 د', hint: 'نوم أعمق واستيقاظ أنشط' },
];
