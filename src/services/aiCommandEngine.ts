import type { SoulPulseMoodId } from '../engine/clarityEngine';
import { getPreferredCurrency } from '../engine/pointsEngine';
import type {
  DashboardTab,
  MizanState,
  MuscleGroupId,
  PrayerCheckInQuality,
  PrayerKey,
  ServiceTaskKey,
  WishlistTier,
  WorkoutRating,
  WorkoutSplitId,
} from '../types/mizan';
import { getGeminiApiKey } from './apiClient';
import { runSmartChat } from './localAiEngine';

export type MizanAiAction =
  | { type: 'log_prayer'; prayer: PrayerKey; quality: PrayerCheckInQuality }
  | { type: 'log_quran'; pages: number }
  | { type: 'complete_anchor'; anchorId?: string }
  | { type: 'log_soul_pulse'; moodId: SoulPulseMoodId; note?: string }
  | { type: 'log_sleep'; hours: number }
  | { type: 'log_nutrition'; waterLiters?: number; proteinGrams?: number; calories?: number }
  | { type: 'log_workout'; split: WorkoutSplitId; rating: WorkoutRating; muscles: MuscleGroupId[]; steps?: number }
  | { type: 'log_finance'; kind: 'income' | 'expense'; amount: number; category: string }
  | { type: 'add_wishlist'; name: string; price: number; tier?: WishlistTier }
  | { type: 'log_odometer'; odometerKm: number }
  | { type: 'log_garage_expense'; kind: 'fuel' | 'maintenance'; amount: number; note: string }
  | { type: 'complete_service'; taskKey: ServiceTaskKey }
  | { type: 'log_grooming'; kind: 'haircut' | 'beard' | 'jumuah' }
  | { type: 'start_focus' }
  | { type: 'launch_wave_breaker' }
  | { type: 'navigate_tab'; tab: DashboardTab };

export interface AiCommandResponse {
  reply: string;
  actions: MizanAiAction[];
  sourceLabel: string;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

function extractFirstNumber(text: string): number | null {
  const m = text.match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const n = Number.parseFloat(m[1]);
  return Number.isFinite(n) ? n : null;
}

/**
 * Deterministic Arabic/English command parser so users can control every module
 * in MIZAN via natural text even with zero internet or API key.
 */
export function parseLocalAiActions(rawInput: string, state: MizanState): MizanAiAction[] {
  const q = normalize(rawInput);
  const actions: MizanAiAction[] = [];

  // 1. Prayer check-in
  const prayerMap: Array<[RegExp, PrayerKey]> = [
    [/فجر|fajr/, 'fajr'],
    [/ظهر|dhuhr/, 'dhuhr'],
    [/عصر|asr/, 'asr'],
    [/مغرب|maghrib/, 'maghrib'],
    [/عشاء|عشا\b|isha/, 'isha'],
  ];
  const quality: PrayerCheckInQuality = /مسجد|جماع|خشوع/.test(q)
    ? 'congregation'
    : /قضاء|فاتت|متاخر/.test(q)
      ? 'late'
      : 'on_time';
  for (const [re, pKey] of prayerMap) {
    if (re.test(q) && /صليت|صلا|سجل/.test(q)) {
      actions.push({ type: 'log_prayer', prayer: pKey, quality });
    }
  }

  // 2. Quran pages
  if (/قران|ورد|صفح/.test(q) && /قرات|سجل|انهيت|صفح/.test(q)) {
    const m = q.match(/(\d+)\s*(?:صفح|صفحه|قران)/) || q.match(/(?:قرات|سجل|انهيت)\s*(\d+)/);
    const num = m ? Number.parseInt(m[1], 10) : null;
    actions.push({ type: 'log_quran', pages: num && num > 0 && num <= 100 ? num : 2 });
  }

  // 3. Sleep hours
  if (/نمت|نوم|sleep/.test(q)) {
    const m = q.match(/(?:نمت|نوم|sleep)\s*(\d+(?:\.\d+)?)/);
    const hrs = m ? Number.parseFloat(m[1]) : extractFirstNumber(q);
    if (hrs && hrs >= 1 && hrs <= 16) {
      actions.push({ type: 'log_sleep', hours: hrs });
    }
  }

  // 4. Water & Protein / Nutrition
  const wantsWater = /ماء|مياه|لتر|water/.test(q);
  const wantsProtein = /بروتين|protein|سعرات|calories/.test(q);
  if (wantsWater || wantsProtein) {
    const waterMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:لتر|كوب|liter|l\b)/);
    const protMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:غ|جم|g\b|جرام)\s*(?:بروتين|protein)?/);
    const waterLiters = waterMatch
      ? Number.parseFloat(waterMatch[1])
      : wantsWater
        ? 0.5
        : undefined;
    const proteinGrams = protMatch
      ? Math.round(Number.parseFloat(protMatch[1]))
      : wantsProtein
        ? 30
        : undefined;
    actions.push({
      type: 'log_nutrition',
      waterLiters: waterLiters && waterLiters > 10 ? Number((waterLiters * 0.25).toFixed(2)) : waterLiters,
      proteinGrams,
    });
  }

  // 5. Workout
  if (/تمرنت|تمرين|رياض|جيم|workout|gym/.test(q)) {
    const muscles: MuscleGroupId[] = [];
    if (/صدر|chest/.test(q)) muscles.push('chest');
    if (/ظهر|back/.test(q)) muscles.push('back');
    if (/ارجل|رجل|leg/.test(q)) muscles.push('legs');
    if (/كتف|اكتاف|shoulder/.test(q)) muscles.push('shoulders');
    if (/ذراع|باي|تراي|arm/.test(q)) muscles.push('arms');
    if (muscles.length === 0) muscles.push('chest', 'back');
    const split: WorkoutSplitId = muscles.includes('legs')
      ? 'legs'
      : muscles.includes('back') && !muscles.includes('chest')
        ? 'pull'
        : 'push';
    actions.push({
      type: 'log_workout',
      split,
      rating: /خفيف|استشفاء/.test(q) ? 'light' : 'full',
      muscles,
    });
  }

  // 6. Finance income / expense
  if (/صرفت|انفقت|دفعت|شريت|مصروف|دخل|راتب|ربحت|مكافا/.test(q)) {
    const m = q.match(/(?:صرفت|انفقت|دفعت|شريت|مصروف|دخل|راتب|ربحت|مكافا|استلمت)\s*(\d+(?:\.\d+)?)/);
    const amount = m ? Number.parseFloat(m[1]) : extractFirstNumber(q);
    if (amount && amount > 0) {
      const isIncome = /دخل|راتب|ربحت|مكافا|استلمت/.test(q);
      const category = isIncome
        ? 'دخل إضافي'
        : /اكل|غداء|عشاء|فطور|طعام/.test(q)
          ? 'طعام'
          : /بنزين|وقود|مواصلات|سيار/.test(q)
            ? 'مواصلات'
            : 'مصروف سريع';
      actions.push({
        type: 'log_finance',
        kind: isIncome ? 'income' : 'expense',
        amount,
        category,
      });
    }
  }

  // 7. Garage odometer & service
  if (/عداد|كيلومتر|كم\b|odometer/.test(q)) {
    const m = q.match(/(\d{3,})\s*(?:كم|كيلومتر)?/);
    const km = m ? Number.parseFloat(m[1]) : extractFirstNumber(q);
    if (km && km >= 100) {
      actions.push({ type: 'log_odometer', odometerKm: Math.round(km) });
    }
  }
  if (/غيرت زيت|تبديل زيت|صيانة زيت/.test(q)) {
    actions.push({ type: 'complete_service', taskKey: 'engine_oil' });
  }

  // 8. Barber / Grooming
  if (/حلاق|قصصت شعر|شعري|حلق/.test(q)) {
    actions.push({ type: 'log_grooming', kind: 'haircut' });
  } else if (/لحي|ذقن/.test(q)) {
    actions.push({ type: 'log_grooming', kind: 'beard' });
  } else if (/جمعه|سنن الجمعه/.test(q)) {
    actions.push({ type: 'log_grooming', kind: 'jumuah' });
  }

  // 9. Mood / Soul Pulse
  if (/شعوري|مزاجي|حالتي|احس|اشعر/.test(q)) {
    const moodId: SoulPulseMoodId = /مطمئن|سكين|هادئ|مرتاح|سعيد/.test(q)
      ? 'serene'
      : /تعب|مرهق/.test(q)
        ? 'tired'
        : /مضغوط|قلق|تشتت|مشتت|ضباب/.test(q)
          ? 'heavy'
          : 'steady';
    actions.push({ type: 'log_soul_pulse', moodId, note: rawInput.trim().slice(0, 120) });
  }

  // 10. Focus / Wave Breaker / Task completion
  if (/ابدا تركيز|جلسه تركيز|بومودورو|focus/.test(q)) {
    actions.push({ type: 'start_focus' });
  }
  if (/تشتت|كاسر الموج|احميني|wave/.test(q)) {
    actions.push({ type: 'launch_wave_breaker' });
  }
  if (/انهيت المهمه|اكملت الخطوه|تمت الخطوه/.test(q)) {
    const next = state.anchors.find((a) => !a.completed);
    if (next) actions.push({ type: 'complete_anchor', anchorId: next.id });
  }

  // 11. Navigation intents
  if (/افتح (تقدمي|الاداء)/.test(q)) actions.push({ type: 'navigate_tab', tab: 'performance' });
  if (/افتح (الحمايه|الدرع)/.test(q)) actions.push({ type: 'navigate_tab', tab: 'shield' });
  if (/افتح (اهدافي|الامنيات|المال)/.test(q)) actions.push({ type: 'navigate_tab', tab: 'wishlist' });
  if (/افتح المزيد/.test(q)) actions.push({ type: 'navigate_tab', tab: 'more' });

  return actions;
}

export function describeExecutedActions(actions: MizanAiAction[], state: MizanState): string[] {
  const currency = getPreferredCurrency(state);
  const prayerNames: Record<PrayerKey, string> = {
    fajr: 'الفجر',
    dhuhr: 'الظهر',
    asr: 'العصر',
    maghrib: 'المغرب',
    isha: 'العشاء',
  };
  return actions.map((a) => {
    switch (a.type) {
      case 'log_prayer':
        return `✓ تم تسجيل صلاة ${prayerNames[a.prayer]}`;
      case 'log_quran':
        return `✓ تم تسجيل +${a.pages} صفحات قرآن`;
      case 'complete_anchor':
        return '✓ تم إنجاز خطوة اليوم';
      case 'log_soul_pulse':
        return '✓ تم تحديث مزاجك اليوم';
      case 'log_sleep':
        return `✓ تم تسجيل ${a.hours} ساعات نوم`;
      case 'log_nutrition':
        return `✓ تغذية: ${a.waterLiters ? `${a.waterLiters}ل ماء ` : ''}${a.proteinGrams ? `${a.proteinGrams}غ بروتين` : ''}`.trim();
      case 'log_workout':
        return `✓ تم تسجيل تمرين (${a.muscles.length} عضلات)`;
      case 'log_finance':
        return `✓ ${a.kind === 'income' ? 'دخل' : 'مصروف'} ${a.amount} ${currency} (${a.category})`;
      case 'add_wishlist':
        return `✓ أضيف هدف «${a.name}»`;
      case 'log_odometer':
        return `✓ عداد السيارة: ${a.odometerKm.toLocaleString('en-US')} كم`;
      case 'log_garage_expense':
        return `✓ مصروف مركبة: ${a.amount} ${currency}`;
      case 'complete_service':
        return '✓ تم توثيق صيانة المركبة';
      case 'log_grooming':
        return a.kind === 'haircut'
          ? '✓ تم تسجيل الحلاقة'
          : a.kind === 'beard'
            ? '✓ تم تسجيل تهذيب اللحية'
            : '✓ تم تسجيل سنن الجمعة';
      case 'start_focus':
        return '✓ بدأت جلسة تركيز الآن';
      case 'launch_wave_breaker':
        return '✓ تم فتح إيقاف التشتت';
      case 'navigate_tab':
        return '✓ تم الانتقال إلى القسم';
    }
  });
}

/**
 * Primary AI command runner for TodayView:
 * - Parses and executes structured app actions automatically
 * - Enriches reply via Gemini 3.5 Flash Lite when online/configured, or responds crisply offline
 */
export async function runTodayAiCommand(
  input: string,
  state: MizanState,
  scopedContext: string
): Promise<AiCommandResponse> {
  const actions = parseLocalAiActions(input, state);

  // If actions were extracted locally and no Gemini key is needed for pure logging, return instant confirmation
  // OR if user asked an open question / has a Gemini key, ask Gemini for a crisp 2-3 line answer too.
  if (getGeminiApiKey() || actions.length === 0) {
    try {
      const chatRes = await runSmartChat({
        model: 'gemini-3.5-flash-lite' as 'gemini-3.1-flash-lite',
        thinkingLevel: 'LOW',
        contextSummary: scopedContext,
        fullAppContext: scopedContext,
        messages: [
          {
            role: 'user',
            text:
              actions.length > 0
                ? `نفذت للتو في التطبيق: ${describeExecutedActions(actions, state).join('، ')}. رد بسطرين عمليين جداً واقترح الخطوة التالية فقط. طلب المستخدم الأصلي: "${input}"`
                : input,
          },
        ],
        state,
      });
      return {
        reply: chatRes.reply,
        actions,
        sourceLabel: chatRes.modelLabel,
      };
    } catch {
      // fall back cleanly below
    }
  }

  if (actions.length > 0) {
    return {
      reply: `تم التنفيذ بنجاح:\n${describeExecutedActions(actions, state).join('\n')}`,
      actions,
      sourceLabel: 'أمر ذكي فوري',
    };
  }

  return {
    reply:
      'اكتب ما فعلته أو ما تريد تنفيذه وسأسجله عنك فوراً — مثلاً:\n[1] صليت الظهر في المسجد\n[2] نمت 7 ساعات وشربت 2 لتر ماء\n[3] صرفت 1200 د.ج طعام',
    actions: [],
    sourceLabel: 'المساعد المحلي',
  };
}
