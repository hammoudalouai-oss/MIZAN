import type {
  ExerciseSetEntry,
  LifeDomain,
  LifeEvent,
  MuscleGroupId,
  WorkoutLog,
  WorkoutRating,
  WorkoutSplitId,
} from '../types/mizan';
import { isoToLocalDateKey, localDateKey } from '../utils/dateKey';

export type MizanAppId = 'mizan' | 'azm' | 'bayan' | 'itqan';
export type HandoffSourceApp = 'azm' | 'bayan' | 'itqan';
export type HandoffTransport = 'link' | 'clipboard';

export const HANDOFF_LINK_MAX_BYTES = 8 * 1024; // 8 KB
export const HANDOFF_CLIPBOARD_MAX_BYTES = 64 * 1024; // 64 KB
export const HANDOFF_PAST_WINDOW_MS = 90 * 24 * 60 * 60 * 1000; // 90 days
export const HANDOFF_FUTURE_SKEW_MS = 5 * 60 * 1000; // 5 minutes
export const HANDOFF_MAX_SESSIONS = 20;
export const HANDOFF_MAX_EXERCISES_PER_SESSION = 30;
export const HANDOFF_MAX_SETS_PER_EXERCISE = 20;
export const HANDOFF_MAX_WEIGHT_KG = 1000;
export const HANDOFF_MAX_REPS = 200;
export const HANDOFF_INGESTED_ID_LIMIT = 200;

export const HANDOFF_POINTS_PER_SESSION = 30;
export const HANDOFF_DAILY_POINTS_CAP = 100;
export const HANDOFF_CLARITY_PER_SESSION = 3;
export const HANDOFF_DAILY_CLARITY_CAP = 8;

export interface MizanEcosystemAppMeta {
  id: MizanAppId;
  arabicName: string;
  latinName: string;
  tagline: string;
  packageId: string;
  scheme: string;
  accentHex: string;
  status: 'active' | 'coming_soon';
}

export const MIZAN_ECOSYSTEM_APPS: Record<MizanAppId, MizanEcosystemAppMeta> = {
  mizan: {
    id: 'mizan',
    arabicName: 'مِيزَان',
    latinName: 'MIZAN',
    tagline: 'نواة الحياة والصفاء اليومي',
    packageId: 'app.mizan.os',
    scheme: 'mizan://',
    accentHex: '#2DD4BF',
    status: 'active',
  },
  azm: {
    id: 'azm',
    arabicName: 'عَزْم',
    latinName: 'AZM',
    tagline: 'القوة والتمارين والأوزان بلا إنترنت',
    packageId: 'app.mizan.azm',
    scheme: 'mizanazm://',
    accentHex: '#E5B869',
    status: 'active',
  },
  bayan: {
    id: 'bayan',
    arabicName: 'بَيَان',
    latinName: 'BAYAN',
    tagline: 'القرآن والكتب والأذكار',
    packageId: 'app.mizan.bayan',
    scheme: 'mizanbayan://',
    accentHex: '#2DD4BF',
    status: 'coming_soon',
  },
  itqan: {
    id: 'itqan',
    arabicName: 'إِتْقَان',
    latinName: 'ITQAN',
    tagline: 'المهام اليومية والإنجاز المركز',
    packageId: 'app.mizan.itqan',
    scheme: 'mizanitqan://',
    accentHex: '#E5B869',
    status: 'coming_soon',
  },
};

export interface EcosystemEventV2 {
  v: 2;
  id: string;
  sourceApp: HandoffSourceApp;
  domain: LifeDomain;
  eventType: string;
  title: string;
  createdAt: string;
  workouts?: WorkoutLog[];
}

/** Legacy + V2 compatible outgoing type; MIZAN ignores sender-supplied points/clarity. */
export interface MizanEcosystemEvent {
  v?: 1 | 2;
  id: string;
  sourceApp: MizanAppId;
  domain: LifeDomain;
  eventType: string;
  title: string;
  pointsDelta?: number;
  clarityDelta?: number;
  createdAt: string;
  workouts?: WorkoutLog[];
}

export type HandoffRejectReason =
  | 'size_exceeded'
  | 'invalid_encoding'
  | 'prototype_pollution'
  | 'invalid_schema'
  | 'invalid_date'
  | 'replay';

export type HandoffParseResult =
  | { ok: true; event: EcosystemEventV2; rawBytes: number }
  | { ok: false; reason: HandoffRejectReason; message: string };

const VALID_DOMAINS = new Set<LifeDomain>([
  'system',
  'spirit',
  'shield',
  'finance',
  'body',
  'health',
  'focus',
  'wardrobe',
  'garage',
]);

const VALID_SOURCE_APPS = new Set<HandoffSourceApp>(['azm', 'bayan', 'itqan']);
const VALID_SPLITS = new Set<WorkoutSplitId>([
  'push',
  'pull',
  'legs',
  'full_body',
  'home_cardio',
  'custom',
]);
const VALID_MUSCLES = new Set<MuscleGroupId>([
  'chest',
  'back',
  'shoulders',
  'arms',
  'legs',
  'core',
]);
const VALID_RATINGS = new Set<WorkoutRating>(['full', 'light', 'active_rest']);
const EVENT_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const EVENT_TYPE_RE = /^[a-z_]{1,40}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function safeParseTimestamp(iso: unknown): number {
  if (typeof iso !== 'string' || !iso.trim()) return Number.NaN;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Number.NaN;
}

export function sortWorkoutsSafely(workouts: WorkoutLog[]): WorkoutLog[] {
  return [...workouts].sort((a, b) => {
    const tb = safeParseTimestamp(b?.createdAt);
    const ta = safeParseTimestamp(a?.createdAt);
    const safeB = Number.isFinite(tb) ? tb : 0;
    const safeA = Number.isFinite(ta) ? ta : 0;
    return safeB - safeA;
  });
}

export function hasForbiddenPrototypeKeys(value: unknown, depth = 0): boolean {
  if (depth > 16 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      if (hasForbiddenPrototypeKeys(value[i], depth + 1)) return true;
    }
    return false;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.getOwnPropertyNames(obj);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasForbiddenPrototypeKeys(obj[key], depth + 1)) return true;
  }
  return false;
}

function isWithinHandoffDateWindow(iso: unknown, nowMs: number): iso is string {
  const ms = safeParseTimestamp(iso);
  if (!Number.isFinite(ms)) return false;
  return ms >= nowMs - HANDOFF_PAST_WINDOW_MS && ms <= nowMs + HANDOFF_FUTURE_SKEW_MS;
}

export function validateEcosystemEvent(
  raw: unknown,
  nowMs: number = Date.now()
): HandoffParseResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      reason: 'invalid_schema',
      message: 'صيغة رمز المزامنة غير صالحة — لم يتم تعديل بياناتك.',
    };
  }

  if (hasForbiddenPrototypeKeys(raw)) {
    return {
      ok: false,
      reason: 'prototype_pollution',
      message: 'تم رفض الرمز لاحتوائه على حقول غير آمنة.',
    };
  }

  const obj = raw as Record<string, unknown>;

  if (obj.v !== undefined && obj.v !== 1 && obj.v !== 2) {
    return {
      ok: false,
      reason: 'invalid_schema',
      message: 'إصدار بروتوكول المزامنة غير مدعوم.',
    };
  }

  if (typeof obj.id !== 'string' || !EVENT_ID_RE.test(obj.id)) {
    return {
      ok: false,
      reason: 'invalid_schema',
      message: 'معرّف المزامنة غير صالح.',
    };
  }

  if (typeof obj.sourceApp !== 'string' || !VALID_SOURCE_APPS.has(obj.sourceApp as HandoffSourceApp)) {
    return {
      ok: false,
      reason: 'invalid_schema',
      message: 'مصدر المزامنة غير معروف.',
    };
  }

  if (typeof obj.domain !== 'string' || !VALID_DOMAINS.has(obj.domain as LifeDomain)) {
    return {
      ok: false,
      reason: 'invalid_schema',
      message: 'مجال الحياة غير صالح.',
    };
  }

  if (typeof obj.eventType !== 'string' || !EVENT_TYPE_RE.test(obj.eventType)) {
    return {
      ok: false,
      reason: 'invalid_schema',
      message: 'نوع الحدث غير صالح.',
    };
  }

  if (typeof obj.title !== 'string') {
    return {
      ok: false,
      reason: 'invalid_schema',
      message: 'عنوان المزامنة مفقود.',
    };
  }
  const title = obj.title.trim();
  if (title.length === 0 || title.length > 120) {
    return {
      ok: false,
      reason: 'invalid_schema',
      message: 'عنوان المزامنة يتجاوز الحد المسموح.',
    };
  }

  if (typeof obj.createdAt !== 'string' || !Number.isFinite(safeParseTimestamp(obj.createdAt))) {
    return {
      ok: false,
      reason: 'invalid_date',
      message: 'تاريخ الجلسة غير صالح.',
    };
  }

  if (!isWithinHandoffDateWindow(obj.createdAt, nowMs)) {
    return {
      ok: false,
      reason: 'invalid_date',
      message:
        'تاريخ الجلسة خارج نافذة النقل المباشر (90 يوماً). للسجل الأقدم استخدم استيراد CSV أو النسخة الاحتياطية.',
    };
  }

  let validatedWorkouts: WorkoutLog[] | undefined;

  if (obj.workouts !== undefined) {
    if (!Array.isArray(obj.workouts) || obj.workouts.length > HANDOFF_MAX_SESSIONS) {
      return {
        ok: false,
        reason: 'invalid_schema',
        message: 'تجاوز عدد الجلسات الحد المسموح للنقل المباشر (20 جلسة). استخدم ملف النسخ الاحتياطي.',
      };
    }

    validatedWorkouts = [];
    for (const item of obj.workouts) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return {
          ok: false,
          reason: 'invalid_schema',
          message: 'إحدى الجلسات غير صالحة.',
        };
      }
      const w = item as Record<string, unknown>;
      if (typeof w.id !== 'string' || w.id.trim().length === 0 || w.id.length > 80) {
        return {
          ok: false,
          reason: 'invalid_schema',
          message: 'معرّف الجلسة غير صالح.',
        };
      }
      if (!isWithinHandoffDateWindow(w.createdAt, nowMs)) {
        return {
          ok: false,
          reason: 'invalid_date',
          message:
            'إحدى الجلسات خارج نافذة 90 يوماً للنقل المباشر. استخدم CSV أو النسخة الاحتياطية.',
        };
      }

      const split: WorkoutSplitId =
        typeof w.split === 'string' && VALID_SPLITS.has(w.split as WorkoutSplitId)
          ? (w.split as WorkoutSplitId)
          : 'custom';

      const rating: WorkoutRating =
        typeof w.rating === 'string' && VALID_RATINGS.has(w.rating as WorkoutRating)
          ? (w.rating as WorkoutRating)
          : 'full';

      if (!Array.isArray(w.muscles) || w.muscles.length === 0 || w.muscles.length > 6) {
        return {
          ok: false,
          reason: 'invalid_schema',
          message: 'بيانات العضلات في الجلسة غير صالحة.',
        };
      }
      const muscles: MuscleGroupId[] = [];
      for (const m of w.muscles) {
        if (typeof m !== 'string' || !VALID_MUSCLES.has(m as MuscleGroupId)) {
          return {
            ok: false,
            reason: 'invalid_schema',
            message: 'اسم عضلة غير صالح.',
          };
        }
        if (!muscles.includes(m as MuscleGroupId)) {
          muscles.push(m as MuscleGroupId);
        }
      }

      let steps: number | undefined;
      if (w.steps !== undefined) {
        if (typeof w.steps !== 'number' || !Number.isFinite(w.steps) || w.steps < 0 || w.steps > 250_000) {
          return {
            ok: false,
            reason: 'invalid_schema',
            message: 'قيمة الخطوات غير صالحة.',
          };
        }
        steps = Math.round(w.steps);
      }

      let cardioMinutes: number | undefined;
      if (w.cardioMinutes !== undefined) {
        if (
          typeof w.cardioMinutes !== 'number' ||
          !Number.isFinite(w.cardioMinutes) ||
          w.cardioMinutes < 0 ||
          w.cardioMinutes > 1440
        ) {
          return {
            ok: false,
            reason: 'invalid_schema',
            message: 'مدة الكارديو غير صالحة.',
          };
        }
        cardioMinutes = Math.round(w.cardioMinutes);
      }

      let exercises: ExerciseSetEntry[] | undefined;
      if (w.exercises !== undefined) {
        if (!Array.isArray(w.exercises) || w.exercises.length > HANDOFF_MAX_EXERCISES_PER_SESSION) {
          return {
            ok: false,
            reason: 'invalid_schema',
            message: 'تجاوز عدد التمارين الحد المسموح في الجلسة.',
          };
        }
        exercises = [];
        for (const exRaw of w.exercises) {
          if (!exRaw || typeof exRaw !== 'object' || Array.isArray(exRaw)) {
            return {
              ok: false,
              reason: 'invalid_schema',
              message: 'بيانات أحد التمارين غير صالحة.',
            };
          }
          const ex = exRaw as Record<string, unknown>;
          if (typeof ex.name !== 'string' || ex.name.trim().length === 0 || ex.name.length > 120) {
            return {
              ok: false,
              reason: 'invalid_schema',
              message: 'اسم التمرين غير صالح.',
            };
          }
          if (
            typeof ex.sets !== 'number' ||
            !Number.isFinite(ex.sets) ||
            ex.sets < 0 ||
            ex.sets > HANDOFF_MAX_SETS_PER_EXERCISE
          ) {
            return {
              ok: false,
              reason: 'invalid_schema',
              message: 'عدد المجموعات يتجاوز الحد المسموح (20).',
            };
          }
          if (
            typeof ex.reps !== 'number' ||
            !Number.isFinite(ex.reps) ||
            ex.reps < 0 ||
            ex.reps > HANDOFF_MAX_REPS
          ) {
            return {
              ok: false,
              reason: 'invalid_schema',
              message: 'عدد التكرارات خارج النطاق المسموح (0–200).',
            };
          }
          if (
            typeof ex.weightKg !== 'number' ||
            !Number.isFinite(ex.weightKg) ||
            ex.weightKg < 0 ||
            ex.weightKg > HANDOFF_MAX_WEIGHT_KG
          ) {
            return {
              ok: false,
              reason: 'invalid_schema',
              message: 'الوزن خارج النطاق المسموح (0–1000 كجم).',
            };
          }
          exercises.push({
            name: ex.name.trim(),
            sets: Math.round(ex.sets),
            reps: Math.round(ex.reps),
            weightKg: Math.round(ex.weightKg * 100) / 100,
          });
        }
      }

      validatedWorkouts.push({
        id: w.id.trim(),
        split,
        muscles,
        rating,
        steps,
        cardioMinutes,
        exercises,
        source: 'csv',
        pointsAwarded: HANDOFF_POINTS_PER_SESSION,
        createdAt: w.createdAt,
      });
    }
  }

  return {
    ok: true,
    rawBytes: 0,
    event: {
      v: 2,
      id: obj.id,
      sourceApp: obj.sourceApp as HandoffSourceApp,
      domain: obj.domain as LifeDomain,
      eventType: obj.eventType,
      title,
      createdAt: obj.createdAt,
      workouts: validatedWorkouts,
    },
  };
}

export function encodeEcosystemEvent(event: EcosystemEventV2 | MizanEcosystemEvent): string {
  const payload: EcosystemEventV2 = {
    v: 2,
    id: event.id,
    sourceApp: (event.sourceApp === 'mizan' ? 'azm' : event.sourceApp) as HandoffSourceApp,
    domain: event.domain,
    eventType: event.eventType,
    title: event.title,
    createdAt: event.createdAt,
    ...(event.workouts ? { workouts: event.workouts } : {}),
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function getTokenByteLength(token: string): number {
  return new TextEncoder().encode(token).length;
}

export function decodeVerifiedHandoff(
  encoded: string,
  transport: HandoffTransport = 'clipboard',
  nowMs: number = Date.now()
): HandoffParseResult {
  const trimmed = encoded.trim();
  const maxBytes =
    transport === 'link' ? HANDOFF_LINK_MAX_BYTES : HANDOFF_CLIPBOARD_MAX_BYTES;
  const rawBytes = getTokenByteLength(trimmed);

  if (rawBytes === 0) {
    return {
      ok: false,
      reason: 'invalid_encoding',
      message: 'رمز المزامنة فارغ.',
    };
  }

  if (rawBytes > maxBytes) {
    return {
      ok: false,
      reason: 'size_exceeded',
      message:
        transport === 'link'
          ? 'تجاوز رابط المزامنة حد 8 كيلوبايت — استخدم نسخ الرمز أو تصدير الملف.'
          : 'تجاوز رمز الحافظة حد 64 كيلوبايت — استخدم استيراد CSV أو ملف النسخة الاحتياطية.',
    };
  }

  try {
    const padded = trimmed.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const parsed: unknown = JSON.parse(json);
    const validated = validateEcosystemEvent(parsed, nowMs);
    if (!validated.ok) return validated;
    return { ok: true, event: validated.event, rawBytes };
  } catch {
    return {
      ok: false,
      reason: 'invalid_encoding',
      message: 'تعذر قراءة رمز المزامنة — تأكد من نسخه كاملاً.',
    };
  }
}

/** Legacy helper preserved for compatibility; validates through strict v2 pipeline. */
export function decodeEcosystemEvent(encoded: string): EcosystemEventV2 | null {
  const res = decodeVerifiedHandoff(encoded, 'clipboard');
  return res.ok ? res.event : null;
}

/** Canonical primary handoff link: token in URL fragment (#), never query string. */
export function buildMizanIngestUrl(
  event: EcosystemEventV2 | MizanEcosystemEvent,
  origin: string = 'https://mizan.run.app'
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const token = encodeEcosystemEvent(event);
  return `${cleanOrigin}/ingest#${token}`;
}

/** Optional custom-scheme shortcut for local APK users. */
export function buildMizanIngestDeepLink(
  event: EcosystemEventV2 | MizanEcosystemEvent
): string {
  return `mizan://ingest?event=${encodeURIComponent(encodeEcosystemEvent(event))}`;
}

export function extractHandoffFromUrl(
  urlStr: string,
  nowMs: number = Date.now()
): HandoffParseResult | null {
  try {
    const parsed = new URL(urlStr, 'https://mizan.local');
    let rawToken = '';
    const pathname = parsed.pathname.replace(/\/+$/, '');

    // 1. Canonical /ingest#<token> (fragment transport, never sent to server)
    if (parsed.hash && parsed.hash.length > 1) {
      const frag = parsed.hash.slice(1);
      if (pathname === '/ingest' || pathname.endsWith('/ingest')) {
        rawToken = frag.startsWith('event=')
          ? frag.slice('event='.length)
          : frag.startsWith('mizan_ingest=')
            ? frag.slice('mizan_ingest='.length)
            : frag;
      } else if (frag.startsWith('mizan_ingest=')) {
        rawToken = frag.slice('mizan_ingest='.length);
      }
    }

    // 2. Optional mizan://ingest?event=<token> or fallback ?mizan_ingest=
    if (!rawToken) {
      const queryToken =
        parsed.searchParams.get('event') || parsed.searchParams.get('mizan_ingest');
      if (queryToken && (parsed.protocol === 'mizan:' || pathname === '/ingest' || parsed.searchParams.has('mizan_ingest'))) {
        rawToken = queryToken;
      }
    }

    if (!rawToken) return null;

    let decodedToken = rawToken;
    try {
      if (rawToken.includes('%')) {
        decodedToken = decodeURIComponent(rawToken);
      }
    } catch {
      decodedToken = rawToken;
    }

    return decodeVerifiedHandoff(decodedToken, 'link', nowMs);
  } catch {
    return null;
  }
}

export function extractIngestEventFromUrl(urlStr: string): EcosystemEventV2 | null {
  const res = extractHandoffFromLocationOrClipboard(urlStr, 'link');
  return res && res.ok ? res.event : null;
}

export function extractHandoffFromLocationOrClipboard(
  raw: string,
  transport: HandoffTransport = 'link',
  nowMs: number = Date.now()
): HandoffParseResult | null {
  if (transport === 'link') {
    return extractHandoffFromUrl(raw, nowMs);
  }
  return decodeVerifiedHandoff(raw, 'clipboard', nowMs);
}

export function isDuplicateHandoffEvent(
  eventId: string,
  ingestedEventIds: string[] = []
): boolean {
  return ingestedEventIds.includes(eventId);
}

export function appendIngestedEventId(
  ingestedEventIds: string[] = [],
  eventId: string
): string[] {
  const next = ingestedEventIds.filter((id) => id !== eventId);
  next.push(eventId);
  return next.slice(-HANDOFF_INGESTED_ID_LIMIT);
}

export function computeHandoffRewards(
  sessionCount: number,
  lifeEvents: LifeEvent[],
  now: Date = new Date()
): {
  pointsDelta: number;
  clarityDelta: number;
  alreadyAwardedTodayPoints: number;
  alreadyAwardedTodayClarity: number;
} {
  const todayKey = localDateKey(now);
  let todayPts = 0;
  let todayClarity = 0;

  for (const ev of lifeEvents) {
    if (
      ev.eventType === 'ecosystem_handoff_import' &&
      isoToLocalDateKey(ev.createdAt) === todayKey
    ) {
      todayPts += Math.max(0, ev.pointsDelta || 0);
      todayClarity += Math.max(0, ev.clarityDelta || 0);
    }
  }

  const effectiveSessions = Math.max(1, sessionCount);
  const rawPoints = effectiveSessions * HANDOFF_POINTS_PER_SESSION;
  const rawClarity = effectiveSessions * HANDOFF_CLARITY_PER_SESSION;

  const remainingPoints = Math.max(0, HANDOFF_DAILY_POINTS_CAP - todayPts);
  const remainingClarity = Math.max(0, HANDOFF_DAILY_CLARITY_CAP - todayClarity);

  return {
    pointsDelta: Math.min(rawPoints, remainingPoints),
    clarityDelta: Math.min(rawClarity, remainingClarity),
    alreadyAwardedTodayPoints: todayPts,
    alreadyAwardedTodayClarity: todayClarity,
  };
}

export function computeWorkoutTotalVolumeKg(workouts: WorkoutLog[] = []): number {
  let total = 0;
  for (const w of workouts) {
    for (const ex of w.exercises ?? []) {
      const sets = Math.max(0, ex.sets || 0);
      const reps = Math.max(0, ex.reps || 0);
      const weight = Math.max(0, ex.weightKg || 0);
      total += sets * reps * weight;
    }
  }
  return Math.round(total);
}
