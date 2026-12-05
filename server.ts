import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
} from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function getConfiguredApiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return apiKey;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getDecisionsClient(): GoogleGenAI | null {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getLiveGeminiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    magA += va * va;
    magB += vb * vb;
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? dot / denom : 0;
}

const ALLOWED_CHAT_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
const ALLOWED_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

function parseGeminiErrorPayload(err: unknown, fallbackMsg: string): { statusCode: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : fallbackMsg;
  let statusCode =
    typeof (err as { status?: number })?.status === 'number'
      ? (err as { status: number }).status
      : typeof (err as { statusCode?: number })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
  let cleanMessage = rawMessage;
  try {
    const parsed = JSON.parse(rawMessage) as {
      error?: { code?: number; message?: string };
    };
    if (parsed?.error?.code) statusCode = parsed.error.code;
    if (parsed?.error?.message) cleanMessage = parsed.error.message;
  } catch {
    // plain text
  }
  return {
    statusCode: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: cleanMessage,
  };
}

async function runWithTransientFallback<T>(
  primaryModel: string,
  runner: (modelId: string) => Promise<T>
): Promise<{ result: T; usedModel: string }> {
  const attempts: Array<{ model: string; delayMs: number }> =
    primaryModel === 'gemini-3.1-flash-lite'
      ? [
          { model: 'gemini-3.1-flash-lite', delayMs: 0 },
          { model: 'gemini-3.1-flash-lite', delayMs: 500 },
        ]
      : [
          { model: 'gemini-4-hydrogen', delayMs: 0 },
          { model: 'gemini-4-hydrogen', delayMs: 550 },
          { model: 'gemini-3.1-flash-lite', delayMs: 300 },
        ];

  let lastErr: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayMs));
    }
    try {
      const result = await runner(attempt.model);
      return { result, usedModel: attempt.model };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand') ||
        msg.includes('429');
      if (!isTransient) {
        throw err;
      }
    }
  }
  throw lastErr ?? new Error('تعذر إتمام الطلب عبر Gemini.');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Existing V4 endpoint (keeps deterministic local fallback)
  app.post('/api/weekly-diagnosis', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.json({ enhancedNarrative: null, fallback: true });
      return;
    }

    const body = (req.body ?? {}) as {
      userName?: string;
      activeSeasonTitle?: string;
      totalEvents?: number;
      totalPointsEarned?: number;
      netClarityDelta?: number;
      strongestDomain?: string | null;
      topFrictionTag?: string | null;
      keepAction?: string;
      dropAction?: string;
      changeAction?: string;
    };

    try {
      const prompt = [
        `اسم المستخدم: ${body.userName || 'صديقي'}`,
        `الموسم النشط: ${body.activeSeasonTitle || 'الموسم العادي'}`,
        `إجمالي أحداث آخر 7 أيام: ${Number(body.totalEvents) || 0}`,
        `النقاط المكتسبة: ${Number(body.totalPointsEarned) || 0}`,
        `صافي تغير الصفاء: ${Number(body.netClarityDelta) || 0}%`,
        `أقوى مجال: ${body.strongestDomain || 'متوازن'}`,
        `أبرز مسبب احتكاك: ${body.topFrictionTag || 'لا يوجد'}`,
        `توصية الاستمرار: ${body.keepAction || ''}`,
        `توصية التوقف: ${body.dropAction || ''}`,
        `توصية التعديل: ${body.changeAction || ''}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'أنت موجّه شخصي هادئ وحكيم داخل تطبيق مِيزَان (Obsidian Calm). اكتب خلاصة أسبوعية قصيرة جداً باللغة العربية الفصحى المعاصرة (جملتان إلى ثلاث جمل فقط، أقل من 65 كلمة) بدون لوم أو قسوة أو مبالغة، تربط بين أقوى ركيزة وأبرز نقطة احتكاك بخطوة عملية للأسبوع القادم.',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const narrative = response.text?.trim() || null;
      if (!narrative) {
        res.json({ enhancedNarrative: null, fallback: true });
        return;
      }

      res.json({ enhancedNarrative: narrative, fallback: false });
    } catch {
      res.json({ enhancedNarrative: null, fallback: true });
    }
  });

  // Weekly Reflection: 3-sentence soul-centered insight from weekly lifeEvents (gemini-4-hydrogen)
  app.post('/api/ai/weekly-reflection', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      userName?: string;
      activeSeasonTitle?: string;
      clarityScore?: number;
      focusEfficiencySummary?: string;
      events?: Array<{
        domain?: string;
        eventType?: string;
        clarityDelta?: number;
        pointsDelta?: number;
        causalTag?: string;
        createdAt?: string;
      }>;
    };

    const events = Array.isArray(body.events) ? body.events.slice(-45) : [];
    const totalPoints = events.reduce((acc, e) => acc + Math.max(0, Number(e.pointsDelta) || 0), 0);
    const netClarity = events.reduce((acc, e) => acc + (Number(e.clarityDelta) || 0), 0);

    const eventsSummary =
      events.length > 0
        ? events
            .map(
              (e) =>
                `- [${e.domain || 'system'}] ${e.causalTag || e.eventType || 'نشاط'} (صفاء ${
                  Number(e.clarityDelta) >= 0 ? `+${Number(e.clarityDelta) || 0}` : Number(e.clarityDelta) || 0
                }%, نقاط ${Number(e.pointsDelta) || 0})`
            )
            .join('\n')
        : 'لا توجد أحداث مسجلة بعد في هذا الأسبوع.';

    const prompt = [
      `اسم المستخدم: ${body.userName || 'صديقي'}`,
      `الموسم الحالي: ${body.activeSeasonTitle || 'الموسم العادي'}`,
      `مؤشر الصفاء اليومي الحالي: ${Number(body.clarityScore) || 0}%`,
      body.focusEfficiencySummary
        ? `كفاءة كتل التركيز مقابل هرم الأهداف:\n${body.focusEfficiencySummary}`
        : '',
      `عدد أحداث الأسبوع: ${events.length} | النقاط: ${totalPoints} | صافي الصفاء: ${netClarity}%`,
      `سجل أحداث الأسبوع:\n${eventsSummary}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const systemInstruction =
      'أنت رفيق روحي وحياتي هادئ داخل تطبيق مِيزَان (Obsidian Calm). قدّم تأملاً أسبوعياً عميقاً يلامس الروح والسكينة بناءً على تقدم المستخدم في سجل أحداثه. التزم الصرامة بأن تكون الإجابة **3 جمل قصيرة ومترابطة فقط** باللغة العربية الفصحى المعاصرة الدافئة، بدون قوائم نقطية وبدون عناوين وبدون لوم أو تقريع.';

    const tryGenerateReflection = async (modelId: string) => {
      return ai.models.generateContent({
        model: modelId,
        contents: prompt,
        config: {
          systemInstruction,
          ...(modelId === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
    };

    try {
      let usedModel = 'gemini-4-hydrogen';
      let response;
      const attempts: Array<{ model: string; delayMs: number }> = [
        { model: 'gemini-4-hydrogen', delayMs: 0 },
        { model: 'gemini-4-hydrogen', delayMs: 600 },
        { model: 'gemini-3.1-flash-lite', delayMs: 300 },
      ];

      let lastErr: unknown;
      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await new Promise((r) => setTimeout(r, attempt.delayMs));
        }
        try {
          usedModel = attempt.model;
          response = await tryGenerateReflection(attempt.model);
          break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isTransient =
            msg.includes('503') ||
            msg.includes('UNAVAILABLE') ||
            msg.includes('high demand') ||
            msg.includes('429');
          if (!isTransient) {
            throw err;
          }
        }
      }

      if (!response) {
        throw lastErr ?? new Error('تعذر توليد التأمل الأسبوعي عبر Gemini.');
      }

      const reflection = response.text?.trim();
      if (!reflection) {
        res.status(502).json({ error: 'لم يرجع النموذج نص التأمل الأسبوعي.' });
        return;
      }

      res.json({
        reflection,
        model: usedModel,
        eventsAnalyzed: events.length,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const rawMessage =
        err instanceof Error ? err.message : 'تعذر توليد التأمل الأسبوعي عبر Gemini.';
      let statusCode =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      let cleanMessage = rawMessage;
      try {
        const parsed = JSON.parse(rawMessage) as {
          error?: { code?: number; message?: string };
        };
        if (parsed?.error?.code) statusCode = parsed.error.code;
        if (parsed?.error?.message) cleanMessage = parsed.error.message;
      } catch {
        // rawMessage is already plain text
      }
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
        error: cleanMessage,
      });
    }
  });

  // Focus Time Recommendations: analyzes completed focus blocks and suggests optimal deep work windows
  app.post('/api/ai/focus-time-suggestions', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      userName?: string;
      activeSeasonTitle?: string;
      weeklyGoal?: string;
      prayerTimesSummary?: string;
      averageSleepHours?: number;
      completedBlocks?: Array<{
        completedAt?: string;
        localHour?: number;
        localClock?: string;
        deliverable?: string;
        linkedWeeklyGoal?: string;
        pointsAwarded?: number;
      }>;
    };

    const blocks = Array.isArray(body.completedBlocks)
      ? body.completedBlocks.slice(0, 60)
      : [];

    // Aggregate hour-of-day distribution for crisp pattern grounding
    const hourBuckets = new Map<number, number>();
    for (const blk of blocks) {
      const hr =
        typeof blk.localHour === 'number' && Number.isFinite(blk.localHour)
          ? Math.max(0, Math.min(23, Math.floor(blk.localHour)))
          : blk.completedAt
            ? new Date(blk.completedAt).getHours()
            : -1;
      if (hr >= 0 && hr <= 23) {
        hourBuckets.set(hr, (hourBuckets.get(hr) ?? 0) + 1);
      }
    }

    const hourHistogramText =
      hourBuckets.size > 0
        ? Array.from(hourBuckets.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([hr, count]) => `- الساعة ${String(hr).padStart(2, '0')}:00 — ${count} جلسة`)
            .join('\n')
        : 'لا توجد جلسات تركيز مكتملة مسجلة بعد.';

    const blocksDetail =
      blocks.length > 0
        ? blocks
            .slice(0, 25)
            .map(
              (b) =>
                `- [${b.localClock || b.completedAt || 'وقت غير محدد'}] هدف: ${
                  b.linkedWeeklyGoal || 'عام'
                } | المنجز: ${b.deliverable || 'جلسة 50د'}`
            )
            .join('\n')
        : 'سجل الجلسات المكتملة فارغ حالياً — قدّم توصيات استكشافية متوافقة مع أوقات الصلاة والموسم.';

    const prompt = [
      `اسم المستخدم: ${body.userName || 'صديقي'}`,
      `الموسم النشط: ${body.activeSeasonTitle || 'الموسم العادي'}`,
      `الهدف الأسبوعي الحالي: ${body.weeklyGoal || 'غير محدد'}`,
      `متوسط النوم الأخير: ${Number(body.averageSleepHours) || 7} ساعات`,
      body.prayerTimesSummary ? `مواقيت اليوم التقريبية:\n${body.prayerTimesSummary}` : '',
      `إجمالي جلسات العمل العميق المكتملة المحللة: ${blocks.length}`,
      `توزيع ساعات الإنجاز:\n${hourHistogramText}`,
      `تفاصيل أحدث الجلسات:\n${blocksDetail}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const systemInstruction =
      'أنت محلل إنتاجية هادئ داخل تطبيق مِيزَان (Obsidian Calm). حلّل أوقات الجلسات المكتملة للمستخدم واقترح ٢ إلى ٣ فترات زمنية محددة من اليوم (بتوقيت واضح مثل 06:15 – 07:05 صباحاً مع ربط لطيف بأوقات الصلاة والنشاط الذهني) للعمل العميق (50 دقيقة). استخدم اللغة العربية الفصحى المعاصرة الواضحة وبأرقام لاتينية (0-9). إذا كان عدد الجلسات قليلاً، وضّح أن التوصية استكشافية دون لوم.';

    const trySuggest = async (modelId: string) => {
      return ai.models.generateContent({
        model: modelId,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              patternSummary: {
                type: Type.STRING,
                description: 'جملة إلى جملتين بالعربية تلخص نمط إنتاجية المستخدم.',
              },
              recommendedWindows: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    timeWindow: {
                      type: Type.STRING,
                      description: 'نطاق زمني محدد مثل 06:15 - 07:05 صباحاً',
                    },
                    periodLabel: {
                      type: Type.STRING,
                      description: 'اسم الفترة مثل الصباح الباكر أو بعد العصر',
                    },
                    reason: {
                      type: Type.STRING,
                      description: 'سبب وجيز يربط التوقيت بنمط الجلسات أو الصفاء الذهني',
                    },
                    confidence: {
                      type: Type.STRING,
                      description: 'مرتفع أو متوسط أو استكشافي',
                    },
                  },
                  required: ['timeWindow', 'periodLabel', 'reason', 'confidence'],
                },
              },
              idealBlockNote: {
                type: Type.STRING,
                description: 'نصيحة عملية قصيرة لحماية جلسة الـ 50 دقيقة.',
              },
            },
            required: ['patternSummary', 'recommendedWindows', 'idealBlockNote'],
          },
          ...(modelId === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
    };

    try {
      let usedModel = 'gemini-4-hydrogen';
      let response;
      const attempts: Array<{ model: string; delayMs: number }> = [
        { model: 'gemini-4-hydrogen', delayMs: 0 },
        { model: 'gemini-4-hydrogen', delayMs: 500 },
        { model: 'gemini-3.1-flash-lite', delayMs: 300 },
      ];

      let lastErr: unknown;
      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await new Promise((r) => setTimeout(r, attempt.delayMs));
        }
        try {
          usedModel = attempt.model;
          response = await trySuggest(attempt.model);
          break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isTransient =
            msg.includes('503') ||
            msg.includes('UNAVAILABLE') ||
            msg.includes('high demand') ||
            msg.includes('429');
          if (!isTransient) {
            throw err;
          }
        }
      }

      if (!response) {
        throw lastErr ?? new Error('تعذر تحليل أنماط التركيز عبر Gemini.');
      }

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'لم يرجع النموذج توصيات أوقات العمل العميق.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        patternSummary?: string;
        recommendedWindows?: Array<{
          timeWindow: string;
          periodLabel: string;
          reason: string;
          confidence: string;
        }>;
        idealBlockNote?: string;
      };

      res.json({
        model: usedModel,
        blocksAnalyzed: blocks.length,
        generatedAt: new Date().toISOString(),
        patternSummary: parsed.patternSummary || '',
        recommendedWindows: Array.isArray(parsed.recommendedWindows)
          ? parsed.recommendedWindows.slice(0, 3)
          : [],
        idealBlockNote: parsed.idealBlockNote || '',
      });
    } catch (err: unknown) {
      const rawMessage =
        err instanceof Error ? err.message : 'تعذر تحليل أنماط التركيز عبر Gemini.';
      let statusCode =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      let cleanMessage = rawMessage;
      try {
        const parsed = JSON.parse(rawMessage) as {
          error?: { code?: number; message?: string };
        };
        if (parsed?.error?.code) statusCode = parsed.error.code;
        if (parsed?.error?.message) cleanMessage = parsed.error.message;
      } catch {
        // rawMessage is already plain text
      }
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
        error: cleanMessage,
      });
    }
  });

  // 1. Sort, score & decide (gemini-decision-1 via ai.decisions.create)
  app.post('/api/ai/decide', async (req, res) => {
    const decisionsAi = getDecisionsClient();
    if (!decisionsAi) {
      res.status(503).json({
        error: 'مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      input?: string;
      questionType?: 'noul' | 'choice' | 'score';
      instructions?: string;
      trueDescription?: string;
      falseDescription?: string;
      choiceCriteria?: Record<string, string>;
      scoreCriteria?: string[];
    };

    const inputText = typeof body.input === 'string' ? body.input.trim() : '';
    const instructions =
      typeof body.instructions === 'string' ? body.instructions.trim() : '';
    const questionType = body.questionType;

    if (!inputText || !instructions || !questionType) {
      res.status(400).json({
        error: 'يرجى تزويد النص والسؤال ونوع التقييم (noul / choice / score).',
      });
      return;
    }

    try {
      let result;
      if (questionType === 'noul') {
        result = await decisionsAi.decisions.create({
          model: 'gemini-decision-1',
          input: inputText,
          questions: {
            primary_decision: {
              type: 'noul',
              instructions,
              ...(body.trueDescription || body.falseDescription
                ? {
                    criteria: {
                      true_description: body.trueDescription || 'Yes / True.',
                      false_description: body.falseDescription || 'No / False.',
                    },
                  }
                : {}),
            },
          },
        });
      } else if (questionType === 'choice') {
        const criteria = body.choiceCriteria ?? {};
        const entries = Object.entries(criteria).filter(
          ([k]) => k.trim().length > 0
        );
        if (entries.length < 2) {
          res.status(400).json({
            error: 'يتطلب سؤال الاختيار (choice) خيارين على الأقل.',
          });
          return;
        }
        const cleanCriteria = Object.fromEntries(
          entries.map(([k, v]) => [k.trim(), String(v || '')])
        );
        result = await decisionsAi.decisions.create({
          model: 'gemini-decision-1',
          input: inputText,
          questions: {
            primary_decision: {
              type: 'choice',
              instructions,
              criteria: cleanCriteria,
            },
          },
        });
      } else if (questionType === 'score') {
        const levels = (body.scoreCriteria ?? [])
          .map((s) => s.trim())
          .filter(Boolean);
        if (levels.length < 2) {
          res.status(400).json({
            error: 'يتطلب سؤال التقييم (score) مستويين غير فارغين على الأقل.',
          });
          return;
        }
        result = await decisionsAi.decisions.create({
          model: 'gemini-decision-1',
          input: inputText,
          questions: {
            primary_decision: {
              type: 'score',
              instructions,
              criteria: levels,
            },
          },
        });
      } else {
        res.status(400).json({ error: 'نوع السؤال غير مدعوم.' });
        return;
      }

      const answer = result.answers?.primary_decision;
      if (!answer) {
        res.status(400).json({
          error: 'تعذر استخراج قرار من النموذج أو تم حظر المحتوى.',
          promptFeedback: result.prompt_feedback ?? null,
        });
        return;
      }

      res.json({
        model: 'gemini-decision-1',
        answer,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'فشل الاتصال بمحرك القرارات.';
      const statusCode =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
        error: message,
      });
    }
  });

  // 2. Multi-turn Gemini Chatbot (gemini-4-hydrogen & gemini-3.1-flash-lite) with Full-App Context
  app.post('/api/ai/chat', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      model?: string;
      thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
      contextSummary?: string;
      fullAppContext?: string;
      messages?: Array<{ role: 'user' | 'model'; text: string }>;
    };

    const selectedModel =
      body.model && ALLOWED_CHAT_MODELS.has(body.model)
        ? body.model
        : 'gemini-4-hydrogen';

    const messages = (body.messages ?? [])
      .filter((m) => typeof m.text === 'string' && m.text.trim().length > 0)
      .slice(-24);

    if (messages.length === 0) {
      res.status(400).json({ error: 'يرجى كتابة رسالة أولاً.' });
      return;
    }

    const thinkingLevelMap: Record<string, ThinkingLevel> = {
      LOW: ThinkingLevel.LOW,
      MEDIUM: ThinkingLevel.MEDIUM,
      HIGH: ThinkingLevel.HIGH,
    };
    const chosenThinking =
      thinkingLevelMap[body.thinkingLevel || 'LOW'] ?? ThinkingLevel.LOW;

    const contextBlock =
      typeof body.fullAppContext === 'string' && body.fullAppContext.trim()
        ? body.fullAppContext.trim().slice(0, 28000)
        : typeof body.contextSummary === 'string' && body.contextSummary.trim()
          ? body.contextSummary.trim()
          : '';

    const systemInstruction = [
      'أنت المستشار الذكي الشامل داخل تطبيق مِيزَان (MIZAN Personal Life OS) بروح Obsidian Calm.',
      'تحدث باللغة العربية الفصحى المعاصرة الواضحة والهادئة، بأرقام لاتينية (0-9)، دون لوم أو تقريع.',
      'لديك وصول إلى الصورة الكاملة لحياة المستخدم داخل التطبيق: الصفاء، الصلوات، القرآن والحفظ، هرم الأهداف وجلسات التركيز، الجسد والنوم، الصحة والأعراض، الدرع والانضباط، المال والأمنيات وصندوق التبريد، الخزانة، الكراج، الأدوات اليومية، وسجل الأحداث.',
      'استند إلى الأرقام والحقائق الفعلية الموجودة في السياق أدناه عند الإجابة واربط بين المجالات بذكاء وهدوء (مثل أثر النوم على التركيز أو المصاريف على الأمنيات).',
      contextBlock ? `البيانات الشاملة للتطبيق:\n${contextBlock}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const contents = messages.map((m) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: m.text }],
      }));

      const { result: response, usedModel } = await runWithTransientFallback(
        selectedModel,
        (modelId) =>
          ai.models.generateContent({
            model: modelId,
            contents,
            config: {
              systemInstruction,
              ...(modelId === 'gemini-4-hydrogen'
                ? {
                    thinkingConfig: {
                      thinkingLevel: chosenThinking,
                    },
                  }
                : {}),
            },
          })
      );

      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'لم يرجع النموذج نصاً.' });
        return;
      }

      res.json({
        reply,
        model: usedModel,
        thinkingLevel: usedModel === 'gemini-4-hydrogen' ? body.thinkingLevel || 'LOW' : null,
      });
    } catch (err: unknown) {
      const parsed = parseGeminiErrorPayload(err, 'تعذر إتمام المحادثة.');
      res.status(parsed.statusCode).json({ error: parsed.message });
    }
  });

  // 2B. Holistic All-Data AI Audit across EVERY MIZAN domain
  app.post('/api/ai/full-audit', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      fullAppContext?: string;
      userName?: string;
      totalDataPoints?: number;
      connectedModulesCount?: number;
    };

    const fullAppContext =
      typeof body.fullAppContext === 'string' ? body.fullAppContext.trim().slice(0, 32000) : '';

    if (!fullAppContext) {
      res.status(400).json({ error: 'لا توجد بيانات كافية لإجراء التحليل الشامل.' });
      return;
    }

    const systemInstruction =
      'أنت محلل نظم حياة شامل وحكيم داخل تطبيق مِيزَان (Obsidian Calm). اقرأ جميع أقسام بيانات المستخدم (الروح والصلاة والقرآن، هرم الأهداف والتركيز، الجسد والنوم، الصحة والأعراض، الدرع، المال والأمنيات، الخزانة والكراج، الأدوات الـ 20، وسجل الأحداث) واستخرج أنماطاً عميقة مترابطة بين المجالات. استخدم اللغة العربية الواضحة وأرقاماً لاتينية (0-9) ونبرة مطمئنة عملية دون قسوة.';

    try {
      const { result: response, usedModel } = await runWithTransientFallback(
        'gemini-4-hydrogen',
        (modelId) =>
          ai.models.generateContent({
            model: modelId,
            contents: `اسم المستخدم: ${body.userName || 'صديقي'}\nنقاط البيانات المحللة: ${Number(body.totalDataPoints) || 0}\n\n${fullAppContext}`,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  overallSynthesis: {
                    type: Type.STRING,
                    description: 'خلاصة تنفيذية شاملة من 3 إلى 4 جمل تربط وضع الروح والتركيز والجسد والمال.',
                  },
                  balanceVerdict: {
                    type: Type.STRING,
                    description: 'تقييم موجز في جملة واحدة لحالة التوازن العام الآن.',
                  },
                  crossDomainPatterns: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING, description: 'عنوان قصير للنمط المكتشف.' },
                        domains: { type: Type.STRING, description: 'المجالان أو أكثر المرتبطان، مثل: النوم ← التركيز' },
                        insight: { type: Type.STRING, description: 'تفسير عملي مبني على أرقام المستخدم الفعلية.' },
                      },
                      required: ['title', 'domains', 'insight'],
                    },
                  },
                  blindSpots: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: '2 إلى 3 فجوات خفية أو نقاط احتكاك صامتة تم رصدها بلطف.',
                  },
                  actionPlan7Days: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        domain: { type: Type.STRING, description: 'اسم المجال باللغة العربية' },
                        action: { type: Type.STRING, description: 'خطوة عملية محددة وقابلة للتنفيذ خلال 7 أيام' },
                        impact: { type: Type.STRING, description: 'الأثر المتوقع على الصفاء أو النقاط أو الاستقرار' },
                      },
                      required: ['domain', 'action', 'impact'],
                    },
                  },
                },
                required: [
                  'overallSynthesis',
                  'balanceVerdict',
                  'crossDomainPatterns',
                  'blindSpots',
                  'actionPlan7Days',
                ],
              },
              ...(modelId === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }
                : {}),
            },
          })
      );

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'لم يرجع النموذج نتائج التحليل الشامل.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        overallSynthesis?: string;
        balanceVerdict?: string;
        crossDomainPatterns?: Array<{ title: string; domains: string; insight: string }>;
        blindSpots?: string[];
        actionPlan7Days?: Array<{ domain: string; action: string; impact: string }>;
      };

      res.json({
        model: usedModel,
        generatedAt: new Date().toISOString(),
        totalDataPoints: Number(body.totalDataPoints) || 0,
        connectedModulesCount: Number(body.connectedModulesCount) || 0,
        overallSynthesis: parsed.overallSynthesis || '',
        balanceVerdict: parsed.balanceVerdict || '',
        crossDomainPatterns: Array.isArray(parsed.crossDomainPatterns)
          ? parsed.crossDomainPatterns.slice(0, 5)
          : [],
        blindSpots: Array.isArray(parsed.blindSpots) ? parsed.blindSpots.slice(0, 4) : [],
        actionPlan7Days: Array.isArray(parsed.actionPlan7Days)
          ? parsed.actionPlan7Days.slice(0, 5)
          : [],
      });
    } catch (err: unknown) {
      const parsedErr = parseGeminiErrorPayload(err, 'تعذر إجراء التحليل الشامل.');
      res.status(parsedErr.statusCode).json({ error: parsedErr.message });
    }
  });

  // 3. Smart Search & Match (gemini-embedding-2) supporting up to 120 items via batched embedding calls
  app.post('/api/ai/embed-match', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      query?: string;
      candidates?: Array<{
        id: string;
        title: string;
        domain: string;
        text: string;
      }>;
    };

    const queryText = typeof body.query === 'string' ? body.query.trim() : '';
    const candidates = (body.candidates ?? []).filter(
      (c) => c && typeof c.text === 'string' && c.text.trim().length > 0
    );

    if (!queryText || candidates.length === 0) {
      res.status(400).json({
        error: 'يرجى إدخال عبارة البحث ووجود عناصر للمطابقة.',
      });
      return;
    }

    const cappedCandidates = candidates.slice(0, 120);

    try {
      const queryEmbedRes = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: [{ parts: [{ text: queryText }] }],
      });
      const queryVec = queryEmbedRes.embeddings?.[0]?.values;
      if (!queryVec || queryVec.length === 0) {
        res.status(502).json({ error: 'تعذر توليد متجهات التضمين للبحث.' });
        return;
      }

      const candidateVectors: number[][] = [];
      const BATCH_SIZE = 80;
      for (let start = 0; start < cappedCandidates.length; start += BATCH_SIZE) {
        const chunk = cappedCandidates.slice(start, start + BATCH_SIZE);
        const batchRes = await ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: chunk.map((c) => ({
            parts: [{ text: `${c.title}\n${c.text}`.slice(0, 2000) }],
          })),
        });
        for (let idx = 0; idx < chunk.length; idx++) {
          candidateVectors.push(batchRes.embeddings?.[idx]?.values ?? []);
        }
      }

      const ranked = cappedCandidates
        .map((candidate, idx) => {
          const vec = candidateVectors[idx] ?? [];
          const score = cosineSimilarity(queryVec, vec);
          const percent = Math.max(0, Math.min(100, Math.round(score * 100)));
          return {
            ...candidate,
            score,
            percent,
          };
        })
        .sort((a, b) => b.score - a.score);

      res.json({
        model: 'gemini-embedding-2',
        results: ranked,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'فشل البحث الدلالي.';
      res.status(500).json({ error: message });
    }
  });

  // 4. Analyze Docs & Files (gemini-4-hydrogen)
  app.post('/api/ai/analyze-doc', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
      question?: string;
      task?: 'summary' | 'extract' | 'qa';
    };

    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
    const base64Data =
      typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
    const fileName = body.fileName || 'document';
    const task = body.task || 'summary';
    const question = typeof body.question === 'string' ? body.question.trim() : '';

    if (!mimeType || !base64Data) {
      res.status(400).json({ error: 'يرجى إرفاق ملف صالح للتحليل.' });
      return;
    }

    const taskInstruction =
      task === 'extract'
        ? 'استخرج من الملف البيانات المنظمة والأرقام والتواريخ والمهام القابلة للتنفيذ في نقاط واضحة باللغة العربية، مع التزام تام بما ورد في الملف فقط.'
        : task === 'qa' && question
          ? `أجب عن السؤال التالي باللغة العربية استناداً حصراً إلى محتوى الملف المرفق (${fileName}):\n"${question}"`
          : `لخّص أهم النقاط والاستنتاجات والخطوات العملية في الملف المرفق (${fileName}) باللغة العربية الواضحة والمركّزة.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
              { text: taskInstruction },
            ],
          },
        ],
        config: {
          systemInstruction:
            'أنت محلل مستندات دقيق داخل تطبيق مِيزَان. التزم بالمحتوى الموجود في الملف فقط ولا تخترع أي معلومات غير واردة فيه.',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });

      const analysis = response.text?.trim();
      if (!analysis) {
        res.status(502).json({ error: 'لم يتمكن النموذج من استخراج نتيجة من الملف.' });
        return;
      }

      res.json({
        model: 'gemini-4-hydrogen',
        fileName,
        analysis,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'فشل تحليل المستند.';
      res.status(500).json({ error: message });
    }
  });

  // 5. Built-in Model Context Protocol (MCP) Server for Gemini + Remote MCP Runner
  const MCP_TOOLS = [
    {
      name: 'gemini_ask',
      description:
        'Ask Gemini (gemini-4-hydrogen or gemini-3.1-flash-lite) a question with optional Arabic or general system instruction.',
      inputSchema: {
        type: 'object',
        properties: {
          prompt: { type: 'string', description: 'The question or task for Gemini.' },
          model: {
            type: 'string',
            enum: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
            description: 'Optional Gemini model ID.',
          },
          systemInstruction: {
            type: 'string',
            description: 'Optional instruction shaping tone and role.',
          },
        },
        required: ['prompt'],
      },
    },
    {
      name: 'gemini_decide',
      description:
        'Evaluate a statement or choice using Gemini Decisions API (gemini-decision-1) and return calibrated probability.',
      inputSchema: {
        type: 'object',
        properties: {
          input: { type: 'string', description: 'The scenario or option to evaluate.' },
          instructions: { type: 'string', description: 'Yes/no decision criteria question.' },
        },
        required: ['input', 'instructions'],
      },
    },
    {
      name: 'gemini_semantic_rank',
      description:
        'Rank candidate text items by semantic similarity to a query using gemini-embedding-2.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query.' },
          items: {
            type: 'array',
            items: { type: 'string' },
            description: 'List of candidate texts to rank.',
          },
        },
        required: ['query', 'items'],
      },
    },
    {
      name: 'mizan_daily_brief',
      description:
        'Create a concise, calm Arabic focus plan based on today goal and energy level using Gemini.',
      inputSchema: {
        type: 'object',
        properties: {
          focusGoal: { type: 'string', description: 'Primary focus goal for today.' },
          energyLevel: {
            type: 'string',
            enum: ['high', 'medium', 'low'],
            description: 'Current energy level.',
          },
        },
        required: ['focusGoal'],
      },
    },
    {
      name: 'mizan_full_analysis',
      description:
        'Cross-analyze full MIZAN app context across spirit, focus, body, health, finance, shield, and tools.',
      inputSchema: {
        type: 'object',
        properties: {
          fullAppContext: { type: 'string', description: 'Structured snapshot of MIZAN domains.' },
          question: { type: 'string', description: 'Optional specific focus question.' },
        },
        required: ['fullAppContext'],
      },
    },
  ];

  function resolveMcpEndpointUrl(req: express.Request): string {
    const envAppUrl = process.env.APP_URL?.trim();
    if (envAppUrl && envAppUrl !== 'MY_APP_URL') {
      return `${envAppUrl.replace(/\/+$/, '')}/mcp`;
    }
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = Array.isArray(protoHeader)
      ? protoHeader[0]
      : protoHeader || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
    return `${proto}://${host}/mcp`;
  }

  app.get('/api/mcp/info', (req, res) => {
    const endpointUrl = resolveMcpEndpointUrl(req);
    res.json({
      serverName: 'mizan-gemini-mcp',
      version: '1.0.0',
      protocolVersion: '2025-03-26',
      transport: 'streamable-http',
      endpointUrl,
      tools: MCP_TOOLS,
    });
  });

  app.options('/mcp', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, Mcp-Session-Id');
    res.status(204).end();
  });

  app.get('/mcp', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json({
      name: 'mizan-gemini-mcp',
      version: '1.0.0',
      protocolVersion: '2025-03-26',
      transport: 'streamable-http',
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    });
  });

  app.post('/mcp', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, Mcp-Session-Id');

    const rpc = (req.body ?? {}) as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };

    const id = rpc.id ?? null;
    const method = rpc.method;

    if (!method) {
      res.status(400).json({
        jsonrpc: '2.0',
        id,
        error: { code: -32600, message: 'Invalid JSON-RPC request: missing method.' },
      });
      return;
    }

    if (method === 'initialize') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: {
            name: 'mizan-gemini-mcp',
            version: '1.0.0',
          },
        },
      });
      return;
    }

    if (method === 'notifications/initialized') {
      res.status(204).end();
      return;
    }

    if (method === 'ping') {
      res.json({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          tools: MCP_TOOLS,
        },
      });
      return;
    }

    if (method === 'tools/call') {
      const params = (rpc.params ?? {}) as {
        name?: string;
        arguments?: Record<string, unknown>;
      };
      const toolName = params.name || '';
      const args = (params.arguments ?? {}) as Record<string, unknown>;

      try {
        if (toolName === 'gemini_ask') {
          const ai = getGeminiClient();
          if (!ai) {
            throw new Error('مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).');
          }
          const prompt = typeof args.prompt === 'string' ? args.prompt.trim() : '';
          if (!prompt) {
            throw new Error('Missing required argument: prompt.');
          }
          const chosenModel =
            typeof args.model === 'string' && ALLOWED_CHAT_MODELS.has(args.model)
              ? args.model
              : 'gemini-4-hydrogen';
          const sys =
            typeof args.systemInstruction === 'string' && args.systemInstruction.trim()
              ? args.systemInstruction.trim()
              : 'You are a concise, helpful Gemini assistant connected via MCP.';

          const response = await ai.models.generateContent({
            model: chosenModel,
            contents: prompt,
            config: {
              systemInstruction: sys,
              ...(chosenModel === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          });

          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: response.text?.trim() || '' }],
              isError: false,
            },
          });
          return;
        }

        if (toolName === 'gemini_decide') {
          const decisionsAi = getDecisionsClient();
          if (!decisionsAi) {
            throw new Error('مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).');
          }
          const input = typeof args.input === 'string' ? args.input.trim() : '';
          const instructions =
            typeof args.instructions === 'string' ? args.instructions.trim() : '';
          if (!input || !instructions) {
            throw new Error('Missing required arguments: input and instructions.');
          }

          const decisionRes = await decisionsAi.decisions.create({
            model: 'gemini-decision-1',
            input,
            questions: {
              primary_decision: {
                type: 'noul',
                instructions,
              },
            },
          });

          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(decisionRes.answers?.primary_decision ?? {}, null, 2),
                },
              ],
              isError: false,
            },
          });
          return;
        }

        if (toolName === 'gemini_semantic_rank') {
          const ai = getGeminiClient();
          if (!ai) {
            throw new Error('مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).');
          }
          const query = typeof args.query === 'string' ? args.query.trim() : '';
          const rawItems = Array.isArray(args.items) ? args.items : [];
          const items = rawItems
            .map((v) => (typeof v === 'string' ? v.trim() : ''))
            .filter(Boolean)
            .slice(0, 30);

          if (!query || items.length === 0) {
            throw new Error('Missing required arguments: query and non-empty items array.');
          }

          const embedRes = await ai.models.embedContent({
            model: 'gemini-embedding-2',
            contents: [query, ...items].map((text) => ({ parts: [{ text }] })),
          });
          const embeddings = embedRes.embeddings ?? [];
          const qVec = embeddings[0]?.values ?? [];
          const ranked = items
            .map((item, idx) => {
              const score = cosineSimilarity(qVec, embeddings[idx + 1]?.values ?? []);
              return { item, score: Math.round(score * 1000) / 1000, percent: Math.round(score * 100) };
            })
            .sort((a, b) => b.score - a.score);

          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(ranked, null, 2) }],
              isError: false,
            },
          });
          return;
        }

        if (toolName === 'mizan_daily_brief') {
          const ai = getGeminiClient();
          if (!ai) {
            throw new Error('مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).');
          }
          const focusGoal =
            typeof args.focusGoal === 'string' ? args.focusGoal.trim() : '';
          if (!focusGoal) {
            throw new Error('Missing required argument: focusGoal.');
          }
          const energyLevel =
            args.energyLevel === 'high' || args.energyLevel === 'low'
              ? args.energyLevel
              : 'medium';

          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `الهدف الرئيسي اليوم: ${focusGoal}\nمستوى الطاقة: ${energyLevel}`,
            config: {
              systemInstruction:
                'أنت موجّه تطبيق مِيزَان الهادئ. قدّم خطة عملية من 3 خطوات قصيرة جداً بالعربية تتناسب مع مستوى الطاقة المذكور.',
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });

          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: response.text?.trim() || '' }],
              isError: false,
            },
          });
          return;
        }

        if (toolName === 'mizan_full_analysis') {
          const ai = getGeminiClient();
          if (!ai) {
            throw new Error('مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).');
          }
          const fullAppContext =
            typeof args.fullAppContext === 'string' ? args.fullAppContext.trim().slice(0, 24000) : '';
          const question =
            typeof args.question === 'string' && args.question.trim()
              ? args.question.trim()
              : 'حلل الترابط بين جميع مجالات حياتي وقدم 3 توصيات عملية.';
          if (!fullAppContext) {
            throw new Error('Missing required argument: fullAppContext.');
          }

          const { result: response } = await runWithTransientFallback('gemini-4-hydrogen', (modelId) =>
            ai.models.generateContent({
              model: modelId,
              contents: `${question}\n\n${fullAppContext}`,
              config: {
                systemInstruction:
                  'أنت محلل شامل لتطبيق مِيزَان. اربط بين الصلاة والنوم والتركيز والمال والعادات في نقاط عملية موجزة بالعربية.',
                ...(modelId === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
              },
            })
          );

          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: response.text?.trim() || '' }],
              isError: false,
            },
          });
          return;
        }

        res.status(404).json({
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` },
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'MCP tool execution failed.';
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: msg }],
            isError: true,
          },
        });
      }
      return;
    }

    res.status(404).json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unsupported MCP method: ${method}` },
    });
  });

  // Connect Gemini Interactions API to any remote MCP server
  app.post('/api/ai/mcp-run', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'مفتاح Gemini API غير متاح على الخادم (GEMINI_API_KEY).',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      model?: string;
      prompt?: string;
      serverName?: string;
      serverUrl?: string;
      authToken?: string;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const serverName =
      typeof body.serverName === 'string' && body.serverName.trim()
        ? body.serverName.trim()
        : 'mizan-mcp';
    const serverUrl = typeof body.serverUrl === 'string' ? body.serverUrl.trim() : '';
    const authToken = typeof body.authToken === 'string' ? body.authToken.trim() : '';
    const selectedModel =
      body.model && ALLOWED_CHAT_MODELS.has(body.model)
        ? body.model
        : 'gemini-3.1-flash-lite';

    if (!prompt || !serverUrl) {
      res.status(400).json({
        error: 'يرجى إدخال رابط خادم MCP والأمر المطلوب من Gemini.',
      });
      return;
    }

    if (!/^https?:\/\//i.test(serverUrl)) {
      res.status(400).json({
        error: 'يجب أن يبدأ رابط خادم MCP بـ https:// أو http://.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: selectedModel,
        input: prompt,
        tools: [
          {
            type: 'mcp_server',
            name: serverName,
            url: serverUrl,
            ...(authToken
              ? { headers: { Authorization: `Bearer ${authToken}` } }
              : {}),
          },
        ],
      });

      const stepsSummary: Array<{ type: string; detail: string }> = [];
      let fullOutput = '';

      for (const step of interaction.steps ?? []) {
        const s = step as {
          type?: string;
          name?: string;
          arguments?: unknown;
          result?: unknown;
          summary?: Array<{ text?: string }>;
          content?: Array<{ type?: string; text?: string }>;
        };
        if (s.type === 'thought') {
          const thoughtText = (s.summary ?? []).map((c) => c.text || '').join('').trim();
          if (thoughtText) {
            stepsSummary.push({ type: 'thought', detail: thoughtText });
          }
        } else if (s.type === 'mcp_server_tool_call') {
          stepsSummary.push({
            type: 'mcp_call',
            detail: `${s.name || 'tool'}(${JSON.stringify(s.arguments ?? {})})`,
          });
        } else if (s.type === 'mcp_server_tool_result') {
          stepsSummary.push({
            type: 'mcp_result',
            detail:
              typeof s.result === 'string'
                ? s.result
                : JSON.stringify(s.result ?? {}).slice(0, 600),
          });
        } else if (s.type === 'model_output') {
          for (const item of s.content ?? []) {
            if (item.type === 'text' && item.text) {
              fullOutput += item.text;
            }
          }
        }
      }

      const finalText = (fullOutput || interaction.output_text || '').trim();
      res.json({
        interactionId: interaction.id,
        model: selectedModel,
        output: finalText,
        steps: stepsSummary,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'تعذر ربط Gemini بخادم MCP البعيد.';
      const statusCode =
        typeof (err as { statusCode?: number })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : typeof (err as { status?: number })?.status === 'number'
            ? (err as { status: number }).status
            : 500;
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
        error: message,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = http.createServer(app);

  // 5. Real-Time Voice Conversations via WebSocket (gemini-4-live on v1beta)
  const wss = new WebSocketServer({ server, path: '/ws/live' });
  wss.on('connection', async (clientWs: WebSocket, req) => {
    const liveAi = getLiveGeminiClient();
    if (!liveAi) {
      clientWs.send(
        JSON.stringify({
          error: 'مفتاح Gemini API غير متاح على الخادم للمحادثة الصوتية.',
        })
      );
      clientWs.close();
      return;
    }

    let voiceName = 'Zephyr';
    try {
      const url = new URL(req.url || '/ws/live', `http://${req.headers.host || 'localhost'}`);
      const requestedVoice = url.searchParams.get('voice') || 'Zephyr';
      if (ALLOWED_VOICES.has(requestedVoice)) {
        voiceName = requestedVoice;
      }
    } catch {
      // keep default Zephyr
    }

    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosed = false;

    try {
      liveSession = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction:
            'أنت الرفيق الصوتي الهادئ داخل تطبيق مِيزَان. تحدث بالعربية الطبيعية وبنبرة مطمئنة ومختصرة لمساعدة المستخدم على التركيز وتصفية ذهنه وترتيب يومه بدون توتر.',
        },
        callbacks: {
          onopen: () => {
            if (!isClosed && clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ ready: true, voiceName }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (isClosed || clientWs.readyState !== clientWs.OPEN) return;
            const content = message.serverContent;

            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ inputTranscript: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ outputTranscript: content.outputTranscription.text })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          },
          onerror: (err: unknown) => {
            if (!isClosed && clientWs.readyState === clientWs.OPEN) {
              clientWs.send(
                JSON.stringify({
                  error: err instanceof Error ? err.message : 'خطأ في الجلسة الصوتية المباشرة.',
                })
              );
            }
          },
          onclose: () => {
            if (!isClosed && clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ closed: true }));
            }
          },
        },
      });
    } catch (err: unknown) {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(
          JSON.stringify({
            error:
              err instanceof Error
                ? err.message
                : 'تعذر بدء الاتصال مع نموذج الصوت المباشر.',
          })
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (rawData) => {
      if (!liveSession || isClosed) return;
      try {
        const msg = JSON.parse(rawData.toString()) as {
          audio?: string;
          text?: string;
        };
        if (msg.audio) {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (msg.text) {
          liveSession.sendRealtimeInput({
            text: msg.text,
          });
        }
      } catch {
        // ignore malformed chunk
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      try {
        liveSession?.close();
      } catch {
        // ignore close errors
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`MIZAN server listening on port ${PORT}`);
  });
}

void startServer();
