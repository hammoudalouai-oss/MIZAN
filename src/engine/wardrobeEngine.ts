import type {
  ClothingCategory,
  ClothingFormality,
  ClothingItem,
  ScentItem,
  ScentVibe,
  SeasonTag,
  WardrobeOccasion,
  WeatherSnapshot,
} from '../types/mizan';

export const CLOTHING_CATEGORY_LABELS: Record<ClothingCategory, string> = {
  top: 'قميص / تيشيرت',
  outerwear: 'بلوفر / جاكيت',
  bottom: 'بنطال',
  shoes: 'حذاء',
  accessory: 'إكسسوار',
};

export const FORMALITY_LABELS: Record<ClothingFormality, string> = {
  casual: 'كاجوال',
  formal_study: 'رسمي / دراسة',
  sport: 'رياضي',
  mosque: 'مسجد / جمعة',
};

export const SEASON_LABELS: Record<SeasonTag, string> = {
  summer: 'صيفي',
  winter: 'شتوي',
  all_season: 'معتدل / كل الفصول',
};

export const OCCASION_LABELS: Record<WardrobeOccasion, string> = {
  study_work: 'جامعة / عمل',
  workout: 'تمرين',
  outing: 'خروج / لقاء',
  mosque_friday: 'الجمعة / مسجد',
};

export const SCENT_VIBE_LABELS: Record<ScentVibe, string> = {
  fresh_day: 'منعش نهاري',
  warm_oud: 'دافئ / شتوي / عود',
  evening_occasion: 'مسائي / مناسبات',
  versatile: 'متعدد الاستخدام',
};

export interface OutfitRecommendation {
  items: ClothingItem[];
  scent: ScentItem | null;
  reason: string;
  isCompleteCore: boolean;
  missingCategories: ClothingCategory[];
}

export interface WardrobeGapInsight {
  id: string;
  title: string;
  description: string;
  tone: 'teal' | 'gold' | 'slate';
}

export function mapWmoWeatherCodeToArabic(code: number): string {
  if (code === 0) return 'سماء صافية';
  if (code === 1 || code === 2) return 'صافٍ إلى غائم جزئياً';
  if (code === 3) return 'غائم';
  if (code === 45 || code === 48) return 'ضباب خفيف';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'أمطار متفرقة';
  if (code >= 71 && code <= 77) return 'أجواء باردة مثلجة';
  if (code >= 95) return 'أجواء عاصفة';
  return 'طقس معتدل';
}

export async function fetchOpenMeteoWeather(
  latitude: number,
  longitude: number
): Promise<WeatherSnapshot> {
  const nowIso = new Date().toISOString();
  const hour = new Date().getHours();
  const fallbackIsDay = hour >= 6 && hour < 19;

  const fallback: WeatherSnapshot = {
    tempC: fallbackIsDay ? 22 : 16,
    conditionLabel: fallbackIsDay ? 'طقس معتدل (محلي)' : 'مساء لطيف (محلي)',
    isDay: fallbackIsDay,
    source: 'offline_fallback',
    fetchedAt: nowIso,
  };

  if (typeof fetch !== 'function') {
    return fallback;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      latitude.toFixed(4)
    )}&longitude=${encodeURIComponent(
      longitude.toFixed(4)
    )}&current=temperature_2m,is_day,weather_code`;

    const response = await fetch(url, {
      method: 'GET',
      signal: controller?.signal,
    });

    if (!response.ok) {
      return fallback;
    }

    const data = (await response.json()) as {
      current?: {
        temperature_2m?: number;
        is_day?: number;
        weather_code?: number;
      };
    };

    const temp = data.current?.temperature_2m;
    if (typeof temp !== 'number' || !Number.isFinite(temp)) {
      return fallback;
    }

    const code = typeof data.current?.weather_code === 'number' ? data.current.weather_code : 0;
    const isDay = data.current?.is_day === 1;

    return {
      tempC: Math.round(temp),
      conditionLabel: mapWmoWeatherCodeToArabic(code),
      isDay,
      source: 'open_meteo',
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function calculateCostPerWear(price: number, wearCount: number): number | null {
  if (!Number.isFinite(price) || price <= 0) return null;
  return Math.round(price / Math.max(1, wearCount));
}

function scoreClothingForContext(
  item: ClothingItem,
  tempC: number,
  occasion: WardrobeOccasion
): number {
  let score = 0;

  // Formality fit
  if (occasion === 'workout') {
    score += item.formality === 'sport' ? 50 : item.formality === 'casual' ? 15 : -25;
  } else if (occasion === 'mosque_friday') {
    score +=
      item.formality === 'mosque'
        ? 55
        : item.formality === 'formal_study'
          ? 38
          : item.formality === 'casual'
            ? 15
            : -30;
  } else if (occasion === 'study_work') {
    score +=
      item.formality === 'formal_study'
        ? 50
        : item.formality === 'casual'
          ? 30
          : item.formality === 'mosque'
            ? 20
            : -20;
  } else {
    // outing
    score +=
      item.formality === 'casual'
        ? 45
        : item.formality === 'formal_study'
          ? 32
          : item.formality === 'mosque'
            ? 15
            : 5;
  }

  // Season / temperature fit
  if (tempC <= 17) {
    score += item.season === 'winter' ? 32 : item.season === 'all_season' ? 20 : -15;
  } else if (tempC >= 26) {
    score += item.season === 'summer' ? 32 : item.season === 'all_season' ? 18 : -20;
  } else {
    score += item.season === 'all_season' ? 28 : 16;
  }

  // Variety rotation bonus: prefer less-worn clean pieces slightly
  score += Math.max(0, 12 - Math.min(12, item.wearCount));

  return score;
}

function scoreScentForContext(
  scent: ScentItem,
  weather: WeatherSnapshot,
  occasion: WardrobeOccasion,
  now: Date
): number {
  let score = 0;
  const hour = now.getHours();
  const isEvening = !weather.isDay || hour >= 18;

  if (occasion === 'workout') {
    score += scent.vibe === 'fresh_day' ? 50 : scent.vibe === 'versatile' ? 35 : -10;
  } else if (occasion === 'mosque_friday') {
    score +=
      scent.vibe === 'warm_oud'
        ? 55
        : scent.vibe === 'versatile'
          ? 35
          : scent.vibe === 'fresh_day'
            ? 25
            : 20;
  } else if (occasion === 'outing' && isEvening) {
    score +=
      scent.vibe === 'evening_occasion'
        ? 50
        : scent.vibe === 'warm_oud'
          ? 40
          : scent.vibe === 'versatile'
            ? 30
            : 10;
  } else {
    // study_work or daytime outing
    if (weather.tempC >= 23) {
      score += scent.vibe === 'fresh_day' ? 50 : scent.vibe === 'versatile' ? 38 : 5;
    } else if (weather.tempC <= 16) {
      score += scent.vibe === 'warm_oud' ? 45 : scent.vibe === 'versatile' ? 35 : 18;
    } else {
      score += scent.vibe === 'versatile' ? 44 : scent.vibe === 'fresh_day' ? 36 : 24;
    }
  }

  score += Math.max(0, 8 - Math.min(8, scent.wearCount));
  return score;
}

export function recommendOutfitAndScent(
  items: ClothingItem[],
  scents: ScentItem[],
  weather: WeatherSnapshot,
  occasion: WardrobeOccasion,
  now: Date = new Date()
): OutfitRecommendation {
  const cleanItems = items.filter((item) => !item.inLaundry);
  const categoriesOrder: ClothingCategory[] =
    weather.tempC <= 19
      ? ['top', 'outerwear', 'bottom', 'shoes', 'accessory']
      : ['top', 'bottom', 'shoes', 'accessory'];

  const chosen: ClothingItem[] = [];
  const missingCategories: ClothingCategory[] = [];

  for (const cat of categoriesOrder) {
    const candidates = cleanItems
      .filter((i) => i.category === cat)
      .sort(
        (a, b) =>
          scoreClothingForContext(b, weather.tempC, occasion) -
          scoreClothingForContext(a, weather.tempC, occasion)
      );

    if (candidates.length > 0) {
      chosen.push(candidates[0]);
    } else if (cat === 'top' || cat === 'bottom' || cat === 'shoes') {
      missingCategories.push(cat);
    }
  }

  const rankedScents = [...scents].sort(
    (a, b) =>
      scoreScentForContext(b, weather, occasion, now) -
      scoreScentForContext(a, weather, occasion, now)
  );
  const chosenScent = rankedScents[0] ?? null;

  const isCoreComplete =
    chosen.some((i) => i.category === 'top') &&
    chosen.some((i) => i.category === 'bottom') &&
    chosen.some((i) => i.category === 'shoes');

  let reason = '';
  if (chosen.length === 0) {
    reason =
      items.length === 0
        ? 'أضف قطعك الأساسية (قميص، بنطال، حذاء) وعطراً ليبدأ المنسق الذكي باقتراح إطلالتك تلقائياً.'
        : 'القطع المتاحة في الغسيل حالياً — يمكنك إخراجها من الغسيل بضغطة واحدة.';
  } else {
    const tempTone =
      weather.tempC <= 17
        ? 'الأجواء مائلة للبرودة فتم ترشيح طبقة خارجية دافئة'
        : weather.tempC >= 26
          ? 'الجو دافئ فتم اختيار خامات أخف وعطر منعش'
          : 'الطقس معتدل فتم تنسيق قطع متوازنة ومريحة';

    const occasionNote =
      occasion === 'mosque_friday'
        ? 'تليق بمقام المسجد والجمعة'
        : occasion === 'workout'
          ? 'تمنحك مرونة وحركة أثناء التمرين'
          : occasion === 'study_work'
            ? 'تعكس حضوراً مرتباً للعمل والدراسة'
            : 'تناسب الخروج واللقاءات بهدوء وأناقة';

    const scentPart = chosenScent ? ` مع عطر «${chosenScent.name}»` : '';
    reason = `${tempTone}، بإطلالة ${occasionNote}${scentPart}.`;
  }

  return {
    items: chosen,
    scent: chosenScent,
    reason,
    isCompleteCore: isCoreComplete,
    missingCategories,
  };
}

export function detectWardrobeGaps(
  items: ClothingItem[],
  scents: ScentItem[]
): WardrobeGapInsight[] {
  if (items.length === 0 && scents.length === 0) {
    return [
      {
        id: 'gap_empty',
        title: 'ابدأ بخزانة كبسولة بسيطة',
        description: 'أضف 3–5 قطع يومية وعطراً واحداً لتفعيل التنسيق وتتبّع تكلفة اللبس.',
        tone: 'teal',
      },
    ];
  }

  const insights: WardrobeGapInsight[] = [];
  const cleanItems = items.filter((i) => !i.inLaundry);

  const hasWinterLayer = items.some(
    (i) => i.category === 'outerwear' && (i.season === 'winter' || i.season === 'all_season')
  );
  if (!hasWinterLayer) {
    insights.push({
      id: 'gap_winter_layer',
      title: 'تفتقد طبقة خارجية للأجواء الباردة',
      description: 'إضافة جاكيت أو بلوفر محايد اللون يغطي المساء والشتاء مع معظم ملابسك.',
      tone: 'gold',
    });
  }

  const hasFormalOrMosque = items.some(
    (i) => i.formality === 'formal_study' || i.formality === 'mosque'
  );
  if (!hasFormalOrMosque) {
    insights.push({
      id: 'gap_formal_mosque',
      title: 'نقص في القطع الرسمية أو للمسجد',
      description: 'قطعة واحدة أنيقة للجمعة والمناسبات ترفع جاهزيتك دون تكلّف.',
      tone: 'slate',
    });
  }

  const hasDayScent = scents.some((s) => s.vibe === 'fresh_day' || s.vibe === 'versatile');
  if (!hasDayScent) {
    insights.push({
      id: 'gap_day_scent',
      title: 'لا يوجد عطر نهاري منعش',
      description: 'عطر نهاري خفيف يكمل حضورك في أوقات الدراسة والعمل والطقس الدافئ.',
      tone: 'teal',
    });
  }

  if (items.length >= 3 && cleanItems.length <= 1) {
    insights.push({
      id: 'gap_laundry_bottleneck',
      title: 'أغلب القطع النظيفة في الغسيل',
      description: 'فرغ دورة الغسيل الآن لتعود خياراتك الكاملة للتنسيق.',
      tone: 'gold',
    });
  }

  // Detect duplicates in same category + formality
  const groupCounts = new Map<string, number>();
  for (const item of items) {
    const key = `${item.category}_${item.formality}`;
    groupCounts.set(key, (groupCounts.get(key) ?? 0) + 1);
  }
  const hasExcessDuplicate = Array.from(groupCounts.values()).some((count) => count >= 4);
  if (hasExcessDuplicate) {
    insights.push({
      id: 'gap_duplicate',
      title: 'تكرار متقارب في نفس الفئة',
      description: 'لديك 4 قطع أو أكثر من نفس الطابع — التدوير المتوازن يقلل تكلفة اللبس.',
      tone: 'slate',
    });
  }

  return insights.slice(0, 3);
}

export function createDemoWardrobeData(nowIso: string = new Date().toISOString()): {
  items: ClothingItem[];
  scents: ScentItem[];
} {
  const items: ClothingItem[] = [
    {
      id: 'wd_demo_1',
      name: 'قميص أوكسفورد أبيض',
      category: 'top',
      color: 'أبيض',
      formality: 'formal_study',
      season: 'all_season',
      price: 180,
      wearCount: 9,
      inLaundry: false,
      createdAt: nowIso,
    },
    {
      id: 'wd_demo_2',
      name: 'تيشيرت قطني كحلي',
      category: 'top',
      color: 'كحلي',
      formality: 'casual',
      season: 'summer',
      price: 95,
      wearCount: 14,
      inLaundry: false,
      createdAt: nowIso,
    },
    {
      id: 'wd_demo_3',
      name: 'جاكيت صوف فحمي',
      category: 'outerwear',
      color: 'رمادي فحمي',
      formality: 'formal_study',
      season: 'winter',
      price: 360,
      wearCount: 6,
      inLaundry: false,
      createdAt: nowIso,
    },
    {
      id: 'wd_demo_4',
      name: 'بنطال تشينو بيج',
      category: 'bottom',
      color: 'بيج',
      formality: 'formal_study',
      season: 'all_season',
      price: 210,
      wearCount: 12,
      inLaundry: false,
      createdAt: nowIso,
    },
    {
      id: 'wd_demo_5',
      name: 'حذاء جلدي بني مريح',
      category: 'shoes',
      color: 'بني',
      formality: 'formal_study',
      season: 'all_season',
      price: 320,
      wearCount: 16,
      inLaundry: false,
      createdAt: nowIso,
    },
    {
      id: 'wd_demo_6',
      name: 'تيشيرت رياضي تنفسي',
      category: 'top',
      color: 'أسود',
      formality: 'sport',
      season: 'all_season',
      price: 110,
      wearCount: 8,
      inLaundry: false,
      createdAt: nowIso,
    },
    {
      id: 'wd_demo_7',
      name: 'شورت رياضي رمادي',
      category: 'bottom',
      color: 'رمادي',
      formality: 'sport',
      season: 'all_season',
      price: 90,
      wearCount: 8,
      inLaundry: false,
      createdAt: nowIso,
    },
    {
      id: 'wd_demo_8',
      name: 'حذاء جري خفيف',
      category: 'shoes',
      color: 'رمادي داكن',
      formality: 'sport',
      season: 'all_season',
      price: 340,
      wearCount: 11,
      inLaundry: false,
      createdAt: nowIso,
    },
    {
      id: 'wd_demo_9',
      name: 'ثوب أبيض مفصّل',
      category: 'top',
      color: 'أبيض ناصع',
      formality: 'mosque',
      season: 'all_season',
      price: 260,
      wearCount: 10,
      inLaundry: false,
      createdAt: nowIso,
    },
    {
      id: 'wd_demo_10',
      name: 'ساعة جلد كلاسيكية',
      category: 'accessory',
      color: 'فضي وأسود',
      formality: 'formal_study',
      season: 'all_season',
      price: 450,
      wearCount: 25,
      inLaundry: false,
      createdAt: nowIso,
    },
  ];

  const scents: ScentItem[] = [
    {
      id: 'sc_demo_1',
      name: 'أكوا برغموت نهاري',
      vibe: 'fresh_day',
      wearCount: 12,
      createdAt: nowIso,
    },
    {
      id: 'sc_demo_2',
      name: 'عود وعنبر شتوي',
      vibe: 'warm_oud',
      wearCount: 7,
      createdAt: nowIso,
    },
    {
      id: 'sc_demo_3',
      name: 'بلو خشبي متعدد',
      vibe: 'versatile',
      wearCount: 15,
      createdAt: nowIso,
    },
  ];

  return { items, scents };
}
