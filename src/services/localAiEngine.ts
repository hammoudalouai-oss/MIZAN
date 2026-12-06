import { computeDailyClarityBreakdown } from '../engine/clarityEngine';
import { computeWeeklyFocusEfficiency } from '../engine/focusEngine';
import type { MizanState } from '../types/mizan';
import { localDateKey } from '../utils/dateKey';
import {
  authFetch,
  getGeminiApiKey,
  hasConfiguredRemoteBackend,
  readJsonSafe,
} from './apiClient';
import {
  AZM_EXERCISE_LIBRARY_V2,
  generateRuleBasedProgram,
  validateTrainingProgram,
  type AggregateTrainingSummary,
  type ExerciseV2,
  type TrainingProgramPlan,
  type UserProgramRequest,
} from '../shared/training';

const DIRECT_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
] as const;

function parseJsonClean<T>(raw: string): T {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(trimmed) as T;
}

async function callDirectGemini(params: {
  systemInstruction: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }>;
  jsonMode?: boolean;
}): Promise<{ text: string; model: string }> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('NO_KEY');
  }

  let lastErrorMsg = 'تعذر الاتصال بـ Gemini مباشرة.';
  for (const modelId of DIRECT_GEMINI_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
    const body: Record<string, unknown> = {
      systemInstruction: { parts: [{ text: params.systemInstruction }] },
      contents: params.contents,
    };
    if (params.jsonMode) {
      body.generationConfig = { responseMimeType: 'application/json' };
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      error?: { message?: string; code?: number };
    };
    if (res.ok) {
      const text =
        data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '';
      if (!text) {
        throw new Error('لم يُرجع Gemini نصاً.');
      }
      return { text, model: modelId };
    }

    lastErrorMsg = data.error?.message || lastErrorMsg;
    const lower = lastErrorMsg.toLowerCase();
    const shouldTryNextModel =
      res.status === 404 ||
      lower.includes('no longer available') ||
      lower.includes('not found') ||
      lower.includes('not supported');
    if (!shouldTryNextModel) {
      throw new Error(lastErrorMsg);
    }
  }

  // Last-resort auto-discovery: query available generateContent models for this API key
  try {
    const listRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: {
        'x-goog-api-key': apiKey,
      },
    });
    if (listRes.ok) {
      const listData = (await listRes.json()) as {
        models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
      };
      const candidate = (listData.models || []).find(
        (m) =>
          m.name?.includes('gemini') &&
          !m.name.includes('embedding') &&
          !m.name.includes('tts') &&
          m.supportedGenerationMethods?.includes('generateContent')
      );
      const discoveredId = candidate?.name?.replace(/^models\//, '');
      if (discoveredId) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${discoveredId}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: params.systemInstruction }] },
              contents: params.contents,
              ...(params.jsonMode
                ? { generationConfig: { responseMimeType: 'application/json' } }
                : {}),
            }),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text =
            data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '';
          if (text) return { text, model: discoveredId };
        }
      }
    }
  } catch {
    // preserve lastErrorMsg
  }

  throw new Error(lastErrorMsg);
}

function normalizeArabicText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

function buildLocalChatReply(userText: string, state: MizanState): string {
  const q = normalizeArabicText(userText);
  const daily = computeDailyClarityBreakdown(state);
  const eff = computeWeeklyFocusEfficiency(state);
  const todayKey = localDateKey();
  const quranToday =
    state.quran.lastReadDateKey === todayKey ? state.quran.pagesReadToday : 0;
  const userName = state.profile?.name || 'صديقي';

  if (q.includes('صلا') || q.includes('فجر') || q.includes('قران') || q.includes('ورد')) {
    return [
      `أهلاً ${userName} — ملخص جانبك الإيماني اليوم:`,
      `• الصلوات المنجزة اليوم: ${daily.prayersDone} من ${daily.prayersTarget}.`,
      `• ورد القرآن اليوم: ${quranToday} من ${state.quran.dailyPagesTarget} صفحات (الوحدات المحفوظة: ${state.quran.memorizedUnits.length}).`,
      `• الخطوة المقترحة الآن: حافظ على الصلاة القادمة في وقتها، ولو بقراءة صفحة واحدة لتثبيت الاستمرارية.`,
    ].join('\n');
  }

  if (q.includes('تركيز') || q.includes('عمل') || q.includes('هدف') || q.includes('اسبوع')) {
    return [
      `ملخص التركيز والأهداف لك يا ${userName}:`,
      `• هدف الأسبوع: «${state.focus.pyramid.week || 'غير محدد'}»`,
      `• كتل التركيز اليوم: ${daily.focusDone}/${daily.focusTarget} · هذا الأسبوع: ${eff.completedSessions} جلسة (${eff.totalMinutes} دقيقة).`,
      `• نصيحة عملية: اختر مهمة واحدة واضحة لـ 25 دقيقة بدون هاتف، وفعّل «إيقاف التشتت» إذا شعرت بالملل.`,
    ].join('\n');
  }

  if (q.includes('نوم') || q.includes('صح') || q.includes('تعب') || q.includes('رياض') || q.includes('عاد')) {
    const lastSleep = state.body.sleepLogs[0]?.hours;
    return [
      `ملخص صحتك وعاداتك اليوم:`,
      `• العادات المنجزة اليوم: ${daily.habitsDone} من ${daily.habitsTotal}.`,
      `• آخر نوم مسجل: ${typeof lastSleep === 'number' ? `${lastSleep} ساعات` : 'لم يُسجل بعد'}.`,
      `• التوصية: ابدأ بعادة واحدة خفيفة الآن (شرب الماء أو المشي 10 دقائق)، وسجّل ساعات نومك الليلة.`,
    ].join('\n');
  }

  if (q.includes('مال') || q.includes('امني') || q.includes('شراء') || q.includes('ميزان')) {
    const topWish = state.wishlist[0];
    return [
      `ملخص رصيدك وأهدافك المالية:`,
      `• نقاطك الحالية: ${state.points} نقطة.`,
      topWish
        ? `• هدفك القادم: «${topWish.name}» (${topWish.price} ${topWish.currency}).`
        : '• لم تضف أهدافاً في قائمة «أهدافي» بعد.',
      `• قاعدة بسيطة: أكمل مهام اليوم لزيادة نقاطك قبل أي شراء غير ضروري.`,
    ].join('\n');
  }

  return [
    `أهلاً ${userName} (الوضع الذكي المحلي — بدون نت):`,
    `• إنجاز اليوم: ${daily.score}% (${daily.prayersDone}/${daily.prayersTarget} صلوات · ${daily.habitsDone}/${daily.habitsTotal} عادات · ${daily.focusDone}/${daily.focusTarget} تركيز).`,
    `• نقاطك الحالية: ${state.points} نقطة · هدف الأسبوع: «${state.focus.pyramid.week || 'تحديد هدف الأسبوع'}».`,
    `• خطوتك التالية الآن: أكمل أقرب مهمة في تبويب «اليوم» أو افتح جلسة تركيز قصيرة. (لردود Gemini التفصيلية، أضف مفتاح Gemini API أو رابط الخادم من الأعلى).`,
  ].join('\n');
}

export async function runSmartChat(params: {
  model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
  thinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  contextSummary?: string;
  fullAppContext?: string;
  messages: Array<{ role: 'user' | 'model'; text: string }>;
  state: MizanState;
}): Promise<{ reply: string; modelLabel: string }> {
  if (hasConfiguredRemoteBackend()) {
    try {
      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: params.model,
          thinkingLevel: params.thinkingLevel,
          contextSummary: params.contextSummary,
          fullAppContext: params.fullAppContext,
          messages: params.messages,
        }),
      });
      const data = await readJsonSafe<{ reply?: string; model?: string; error?: string }>(res);
      if (res.ok && data?.reply) {
        return { reply: data.reply, modelLabel: data.model || params.model };
      }
    } catch {
      // fall through to direct Gemini or local assistant
    }
  }

  if (getGeminiApiKey()) {
    const sys = [
      'أنت مساعد إنتاجية ذكي داخل مِيزَان. أسلوبك مباشر، حاد، عملي جداً، يشبه سطر الأوامر الذكي.',
      'ممنوع تماماً الوعظ أو الخطب الطويلة أو عبارات التنمية البشرية المبتذلة أو اللوم.',
      'أجب في 3 إلى 5 أسطر مركّزة كحد أقصى، واختم دائماً بـ 2 إلى 3 خيارات مرقمة واضحة ([1] [2] [3]) يختار منها المستخدم.',
      'إذا كان إنجاز اليوم 0%، لا تطالب المستخدم بـ 8 عادات و4 جلسات؛ اعرض فقط التفريغ الذهني أو خطوة واحدة صغيرة.',
      params.fullAppContext ? `السياق ذو الصلة فقط:\n${params.fullAppContext}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    const { text: reply, model } = await callDirectGemini({
      systemInstruction: sys,
      contents: params.messages.map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      })),
    });
    return { reply, modelLabel: `${model} (مباشر)` };
  }

  const lastUser = [...params.messages].reverse().find((m) => m.role === 'user')?.text || '';
  return {
    reply: buildLocalChatReply(lastUser, params.state),
    modelLabel: 'المساعد المحلي (بدون نت)',
  };
}

export interface SmartAuditPayload {
  model: string;
  generatedAt: string;
  totalDataPoints: number;
  connectedModulesCount: number;
  overallSynthesis: string;
  balanceVerdict: string;
  crossDomainPatterns: Array<{ title: string; domains: string; insight: string }>;
  blindSpots: string[];
  actionPlan7Days: Array<{ domain: string; action: string; impact: string }>;
}

export async function runSmartFullAudit(params: {
  state: MizanState;
  userName: string;
  totalDataPoints: number;
  connectedModulesCount: number;
  fullAppContext: string;
}): Promise<SmartAuditPayload> {
  if (hasConfiguredRemoteBackend()) {
    try {
      const res = await authFetch('/api/ai/full-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: params.userName,
          totalDataPoints: params.totalDataPoints,
          connectedModulesCount: params.connectedModulesCount,
          fullAppContext: params.fullAppContext,
        }),
      });
      const data = await readJsonSafe<Partial<SmartAuditPayload>>(res);
      if (res.ok && data?.overallSynthesis) {
        return {
          model: data.model || 'gemini-4-hydrogen',
          generatedAt: data.generatedAt || new Date().toISOString(),
          totalDataPoints: data.totalDataPoints ?? params.totalDataPoints,
          connectedModulesCount: data.connectedModulesCount ?? params.connectedModulesCount,
          overallSynthesis: data.overallSynthesis,
          balanceVerdict: data.balanceVerdict || '',
          crossDomainPatterns: data.crossDomainPatterns || [],
          blindSpots: data.blindSpots || [],
          actionPlan7Days: data.actionPlan7Days || [],
        };
      }
    } catch {
      // fall through
    }
  }

  if (getGeminiApiKey()) {
    const { text: raw, model } = await callDirectGemini({
      systemInstruction:
        'أنت محلل أنظمة حياة لتطبيق مِيزَان. أعد كائن JSON فقط بالحقول: overallSynthesis (string), balanceVerdict (string), crossDomainPatterns ([{title,domains,insight}]), blindSpots ([string]), actionPlan7Days ([{domain,action,impact}]). اكتب بالعربية الواضحة.',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `اسم المستخدم: ${params.userName}\nنقاط البيانات: ${params.totalDataPoints}\n\n${params.fullAppContext}`,
            },
          ],
        },
      ],
      jsonMode: true,
    });
    const parsed = parseJsonClean<Partial<SmartAuditPayload>>(raw);
    if (parsed.overallSynthesis) {
      return {
        model: `${model} (مباشر)`,
        generatedAt: new Date().toISOString(),
        totalDataPoints: params.totalDataPoints,
        connectedModulesCount: params.connectedModulesCount,
        overallSynthesis: parsed.overallSynthesis,
        balanceVerdict: parsed.balanceVerdict || 'توازن جيد قابل للتحسين',
        crossDomainPatterns: parsed.crossDomainPatterns || [],
        blindSpots: parsed.blindSpots || [],
        actionPlan7Days: parsed.actionPlan7Days || [],
      };
    }
  }

  const daily = computeDailyClarityBreakdown(params.state);
  const eff = computeWeeklyFocusEfficiency(params.state);
  return {
    model: 'التحليل المحلي الذكي',
    generatedAt: new Date().toISOString(),
    totalDataPoints: params.totalDataPoints,
    connectedModulesCount: params.connectedModulesCount,
    overallSynthesis: `تقييم سريع لوضعك يا ${params.userName}: أنجزت ${daily.score}% من خطة اليوم (${daily.prayersDone}/${daily.prayersTarget} صلوات، ${daily.habitsDone}/${daily.habitsTotal} عادات، ${daily.focusDone}/${daily.focusTarget} جلسات تركيز)، ولديك ${params.state.points} نقطة.`,
    balanceVerdict:
      daily.score >= 70
        ? 'إيقاعك اليومي متوازن ومستقر.'
        : 'تحتاج للتركيز على أساسيات اليوم (الصلاة، عادة واحدة، وجلسة تركيز).',
    crossDomainPatterns: [
      {
        title: 'أثر التركيز على النقاط',
        domains: 'العمل والأهداف',
        insight: `أتممت ${eff.completedSessions} جلسة تركيز هذا الأسبوع بمجموع ${eff.totalMinutes} دقيقة.`,
      },
      {
        title: 'استقرار العادات والروح',
        domains: 'الصلاة والعادات',
        insight: `إنجاز ${daily.prayersDone} صلوات و${daily.habitsDone} عادات يرفع مؤشر يومك مباشرة.`,
      },
    ],
    blindSpots: [
      daily.focusDone === 0 ? 'لم تبدأ جلسة تركيز اليوم بعد.' : 'حافظ على فترات راحة قصيرة بين الجلسات.',
      params.state.body.sleepLogs.length === 0 ? 'تسجيل ساعات النوم سيساعد في تفسير تقلبات الطاقة.' : 'استمر في مراقبة جودة نومك.',
    ],
    actionPlan7Days: [
      { domain: 'الصلاة', action: 'تثبيت الصلاة القادمة في أول وقتها', impact: 'يرفع السكينة والانضباط اليومي' },
      { domain: 'التركيز', action: 'جلسة واحدة 25 دقيقة يومياً لهدف الأسبوع', impact: 'تراكم واضح دون إرهاق' },
      { domain: 'العافية', action: 'تسجيل النوم وعادة صحية واحدة قبل المساء', impact: 'يحسّن طاقة الغد' },
    ],
  };
}

export async function runSmartDecision(params: {
  input: string;
  questionType: 'noul' | 'choice' | 'score';
  instructions: string;
  choiceCriteria?: Record<string, string>;
  scoreCriteria?: string[];
}): Promise<
  | { type: 'noul'; noul: number; confidence: number }
  | { type: 'choice'; choice: string; confidence: number; probabilities: Record<string, number> }
  | {
      type: 'score';
      score: number;
      confidence: number;
      legend: Record<string, string>;
      probabilities: Record<string, number>;
    }
> {
  if (hasConfiguredRemoteBackend()) {
    try {
      const res = await authFetch('/api/ai/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await readJsonSafe<{
        answer?:
          | { type: 'noul'; noul: number; confidence: number }
          | { type: 'choice'; choice: string; confidence: number; probabilities: Record<string, number> }
          | {
              type: 'score';
              score: number;
              confidence: number;
              legend: Record<string, string>;
              probabilities: Record<string, number>;
            };
      }>(res);
      if (res.ok && data?.answer) return data.answer;
    } catch {
      // fall through
    }
  }

  if (getGeminiApiKey()) {
    const { text: raw } = await callDirectGemini({
      systemInstruction:
        'قيّم القرار وأعد JSON فقط. للنوع noul: {"type":"noul","noul":0..1,"confidence":0..1}. للنوع choice: {"type":"choice","choice":"...","confidence":0..1,"probabilities":{...}}. للنوع score: {"type":"score","score":1..5,"confidence":0..1,"legend":{"1":"..."},"probabilities":{"1":0.2}}.',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: JSON.stringify(params),
            },
          ],
        },
      ],
      jsonMode: true,
    });
    return parseJsonClean(raw);
  }

  // Local deterministic fallback
  const text = normalizeArabicText(`${params.input} ${params.instructions}`);
  if (params.questionType === 'choice') {
    const keys = Object.keys(params.choiceCriteria || {});
    const chosen = keys[0] || 'الخيار الأول';
    const probs: Record<string, number> = {};
    keys.forEach((k, idx) => {
      probs[k] = idx === 0 ? 0.65 : Number((0.35 / Math.max(1, keys.length - 1)).toFixed(2));
    });
    return { type: 'choice', choice: chosen, confidence: 0.65, probabilities: probs };
  }
  if (params.questionType === 'score') {
    const levels = params.scoreCriteria || ['ضعيف', 'متوسط', 'جيد'];
    const mid = Math.ceil(levels.length / 2);
    const legend: Record<string, string> = {};
    const probabilities: Record<string, number> = {};
    levels.forEach((lvl, i) => {
      const k = String(i + 1);
      legend[k] = lvl;
      probabilities[k] = i + 1 === mid ? 0.6 : Number((0.4 / Math.max(1, levels.length - 1)).toFixed(2));
    });
    return { type: 'score', score: mid, confidence: 0.6, legend, probabilities };
  }
  const positiveHints = ['نعم', 'مناسب', 'مهم', 'ضروري', 'اولويه', 'صحي', 'مفيد'];
  const score = positiveHints.some((w) => text.includes(w)) ? 0.72 : 0.48;
  return { type: 'noul', noul: score, confidence: 0.62 };
}

export async function runSmartSemanticSearch<
  T extends { id: string; title: string; domain: string; text: string },
>(params: { query: string; candidates: T[] }): Promise<Array<T & { score: number; percent: number }>> {
  if (hasConfiguredRemoteBackend()) {
    try {
      const res = await authFetch('/api/ai/embed-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await readJsonSafe<{ results?: Array<T & { score: number; percent: number }> }>(
        res
      );
      if (res.ok && data?.results) return data.results;
    } catch {
      // fall through
    }
  }

  const tokens = normalizeArabicText(params.query)
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  return params.candidates
    .map((c) => {
      const hay = normalizeArabicText(`${c.title} ${c.domain} ${c.text}`);
      let hits = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) hits += 1;
      }
      const ratio = tokens.length > 0 ? hits / tokens.length : 0;
      const percent = Math.min(99, Math.round(ratio * 95));
      return { ...c, score: ratio, percent };
    })
    .filter((item) => item.percent > 0)
    .sort((a, b) => b.percent - a.percent);
}

export async function runSmartDocAnalysis(params: {
  fileName: string;
  mimeType: string;
  base64Data: string;
  task: 'summary' | 'extract' | 'qa';
  question: string;
}): Promise<string> {
  if (hasConfiguredRemoteBackend()) {
    try {
      const res = await authFetch('/api/ai/analyze-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await readJsonSafe<{ analysis?: string; error?: string }>(res);
      if (res.ok && data?.analysis) return data.analysis;
      if (data?.error && !getGeminiApiKey()) {
        throw new Error(data.error);
      }
    } catch (err) {
      if (!getGeminiApiKey()) throw err;
    }
  }

  if (getGeminiApiKey()) {
    const taskPrompt =
      params.task === 'extract'
        ? 'استخرج أهم النقاط والمهام القابلة للتنفيذ من هذا الملف بالعربية.'
        : params.task === 'qa'
          ? `أجب بالعربية عن هذا السؤال اعتماداً على الملف فقط: ${params.question}`
          : 'لخّص هذا الملف بالعربية في نقاط واضحة ومرتبة.';

    const { text } = await callDirectGemini({
      systemInstruction: 'أنت محلل مستندات دقيق لتطبيق مِيزَان.',
      contents: [
        {
          role: 'user',
          parts: [
            { text: `اسم الملف: ${params.fileName}\n${taskPrompt}` },
            { inlineData: { mimeType: params.mimeType, data: params.base64Data } },
          ],
        },
      ],
    });
    return text;
  }

  throw new Error('لتحليل الملفات على الهاتف، أضف مفتاح Gemini API أو رابط خادم مِيزَان.');
}

export async function generateAiTrainingProgram(params: {
  req: UserProgramRequest;
  summary: AggregateTrainingSummary;
  allowAi: boolean;
  customExercises?: ExerciseV2[];
}): Promise<{
  program: TrainingProgramPlan;
  usedFallback: boolean;
  rejectionReasons: string[];
  modelLabel: string;
}> {
  const fallback = generateRuleBasedProgram(params.req);

  if (!params.allowAi) {
    return {
      program: fallback,
      usedFallback: true,
      rejectionReasons: [],
      modelLabel: 'المصمم العلمي المحلي (بدون إرسال بيانات)',
    };
  }

  if (hasConfiguredRemoteBackend()) {
    try {
      const res = await authFetch('/api/ai/training-program', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          request: params.req,
          summary: params.summary,
        }),
      });
      const data = await readJsonSafe<{
        program?: unknown;
        model?: string;
        usedFallback?: boolean;
        rejectionReasons?: string[];
      }>(res);
      if (res.ok && data?.program) {
        const check = validateTrainingProgram(
          data.program,
          params.req,
          fallback,
          params.customExercises
        );
        return {
          program: check.program,
          usedFallback: Boolean(data.usedFallback || check.usedFallback),
          rejectionReasons:
            check.reasons.length > 0 ? check.reasons : data.rejectionReasons || [],
          modelLabel: data.model || 'gemini-4-hydrogen',
        };
      }
    } catch {
      // Fall through cleanly to BYOK or rule-based engine
    }
  }

  if (getGeminiApiKey()) {
    try {
      const catalog = AZM_EXERCISE_LIBRARY_V2.filter((ex) =>
        params.req.availableEquipment.includes(ex.equipment)
      )
        .map((ex) => `${ex.id}: ${ex.nameAr}`)
        .join('\n');

      const { text: raw, model } = await callDirectGemini({
        systemInstruction:
          'أنت مصمم برامج تدريب رياضي علمي لتطبيق مِيزَان. أخرج JSON فقط بالحقول: titleAr, splitAr, rationaleAr, days:[{dayIndex,titleAr,focusAr,exercises:[{exerciseId,sets,repRange:[min,max],targetRpe,noteAr}]}]. استخدم حصراً exerciseId من القائمة المرسلة فقط.',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `ملخص رقمي فقط:\n${JSON.stringify(params.summary)}\n\nالتمارين المتاحة:\n${catalog}`,
              },
            ],
          },
        ],
        jsonMode: true,
      });

      const parsed = parseJsonClean<unknown>(raw);
      const check = validateTrainingProgram(
        parsed,
        params.req,
        fallback,
        params.customExercises
      );
      return {
        program: check.program,
        usedFallback: check.usedFallback,
        rejectionReasons: check.reasons,
        modelLabel: `${model} (مباشر)`,
      };
    } catch {
      // Fall through to validated rule-based engine
    }
  }

  return {
    program: fallback,
    usedFallback: true,
    rejectionReasons: [],
    modelLabel: 'المصمم العلمي المحلي (بدون نت)',
  };
}
