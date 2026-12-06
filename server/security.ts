import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import { fileURLToPath } from 'url';
import type { IncomingMessage } from 'http';
import type { NextFunction, Request, Response } from 'express';

interface VerifiedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

const TOKEN_CACHE_TTL_MS = 5 * 60 * 1000;
const TOKEN_CACHE_MAX = 2000;
const tokenCache = new Map<string, { user: VerifiedUser; expiresAt: number }>();

function readFirebaseApiKey(): string | null {
  try {
    const file = fileURLToPath(new URL('../firebase-applet-config.json', import.meta.url));
    const cfg = JSON.parse(fs.readFileSync(file, 'utf8')) as { apiKey?: string };
    return cfg.apiKey?.trim() || null;
  } catch {
    return null;
  }
}

const firebaseApiKey = readFirebaseApiKey();

/** Verifies a Firebase ID token via Identity Toolkit accounts:lookup (no extra dependencies). */
export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedUser | null> {
  if (!firebaseApiKey || !idToken || idToken.length > 4096) return null;

  const cacheKey = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.user;
  tokenCache.delete(cacheKey);

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!response.ok) return null;

    const data = (await response.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; disabled?: boolean }>;
    };
    const record = data.users?.[0];
    if (!record?.localId || record.disabled) return null;

    const user: VerifiedUser = {
      uid: record.localId,
      email: record.email ?? null,
      emailVerified: record.emailVerified === true,
    };

    if (tokenCache.size >= TOKEN_CACHE_MAX) {
      const oldest = tokenCache.keys().next().value;
      if (oldest !== undefined) tokenCache.delete(oldest);
    }
    tokenCache.set(cacheKey, { user, expiresAt: Date.now() + TOKEN_CACHE_TTL_MS });
    return user;
  } catch {
    return null;
  }
}

function extractBearer(header: string | undefined): string {
  if (!header) return '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : '';
}

const AUTH_REQUIRED_MESSAGE = 'سجّل الدخول بحساب Google لاستخدام ميزات الذكاء الاصطناعي.';

/** Requires a valid Firebase ID token with a verified email. Sets res.locals.uid. */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearer(req.headers.authorization);
  const user = await verifyFirebaseIdToken(token);
  if (!user) {
    res.status(401).json({ error: AUTH_REQUIRED_MESSAGE });
    return;
  }
  if (!user.emailVerified) {
    res.status(403).json({ error: 'يجب أن يكون بريدك الإلكتروني موثقاً لاستخدام هذه الميزة.' });
    return;
  }
  res.locals.uid = user.uid;
  next();
}

function safeEqual(a: string, b: string): boolean {
  const left = crypto.createHash('sha256').update(a).digest();
  const right = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(left, right);
}

/** For /mcp: accepts a Firebase ID token (in-app console) OR the shared MCP_SECRET (external clients). */
export async function requireAuthOrMcpSecret(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearer(req.headers.authorization);
  const secret = process.env.MCP_SECRET?.trim();

  if (secret && token && safeEqual(token, secret)) {
    res.locals.uid = 'mcp-secret';
    next();
    return;
  }
  await requireAuth(req, res, next);
}

/** In-memory fixed-window rate limiter keyed by uid (falls back to IP). */
export function createRateLimiter(options: { windowMs: number; max: number; name: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, options.windowMs);
  sweep.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${options.name}:${(res.locals.uid as string | undefined) ?? req.ip ?? 'anon'}`;
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    entry.count += 1;
    if (entry.count > options.max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429).json({ error: 'تجاوزت الحد المسموح من الطلبات. حاول مجدداً بعد قليل.' });
      return;
    }
    next();
  };
}

function allowedOrigins(): Set<string> {
  const origins = new Set<string>(['https://mizan.local', 'capacitor://localhost']);
  for (const raw of [process.env.APP_URL, ...(process.env.ALLOWED_ORIGINS ?? '').split(',')]) {
    const value = raw?.trim();
    if (!value || value === 'MY_APP_URL') continue;
    try {
      origins.add(new URL(value).origin);
    } catch {
      // ignore malformed entry
    }
  }
  return origins;
}

function isAllowedRequestOrigin(
  origin: string | undefined,
  host: string | undefined,
  proto: string = 'https'
): boolean {
  if (!origin) return false;
  const sameHttp = host ? `http://${host}` : '';
  const sameHttps = host ? `https://${host}` : '';
  const sameProto = host ? `${proto}://${host}` : '';
  const isLocalDevOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);

  return (
    origin === sameProto ||
    origin === sameHttp ||
    origin === sameHttps ||
    isLocalDevOrigin ||
    allowedOrigins().has(origin)
  );
}

/** Sets CORS headers only for same-origin, local dev, APK origin, or explicitly allowed origins (replaces `*`). */
export function applyCors(req: Request, res: Response): void {
  const origin = req.headers.origin;
  if (!origin) return;

  if (isAllowedRequestOrigin(origin, req.get('host'), req.protocol)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, Mcp-Session-Id');
  }
}

const UNSAFE_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function containsUnsafeJsonKey(value: unknown, depth: number = 0): boolean {
  if (depth > 20 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => containsUnsafeJsonKey(item, depth + 1));
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (UNSAFE_JSON_KEYS.has(key)) return true;
    if (containsUnsafeJsonKey(obj[key], depth + 1)) return true;
  }
  return false;
}

/** Blocks prototype-pollution keys (__proto__, constructor, prototype) in parsed JSON request bodies. */
export function rejectUnsafeJsonKeys(req: Request, res: Response, next: NextFunction): void {
  if (req.body && containsUnsafeJsonKey(req.body)) {
    res.status(400).json({ error: 'Invalid request payload keys.' });
    return;
  }
  next();
}

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function inCidr4(ip: string, base: string, bits: number): boolean {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const BLOCKED_V4: Array<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

export function isPrivateAddress(address: string): boolean {
  if (net.isIPv4(address)) {
    return BLOCKED_V4.some(([base, bits]) => inCidr4(address, base, bits));
  }
  if (net.isIPv6(address)) {
    const lower = address.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true;
    }
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('ff')) return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
    if (mapped) return isPrivateAddress(mapped[1]);
    return false;
  }
  return true;
}

export type RemoteUrlCheck = { ok: true; url: URL } | { ok: false; reason: string };

/** Accepts only public https URLs on port 443; resolves the host and rejects private addresses. */
export async function checkPublicHttpsUrl(raw: string): Promise<RemoteUrlCheck> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: 'رابط خادم MCP غير صالح.' };
  }

  if (url.protocol !== 'https:') {
    return { ok: false, reason: 'يجب أن يبدأ رابط خادم MCP بـ https://.' };
  }
  if (url.username || url.password) {
    return { ok: false, reason: 'لا يُسمح بتضمين بيانات اعتماد داخل الرابط.' };
  }
  if (url.port && url.port !== '443') {
    return { ok: false, reason: 'يُسمح فقط بالمنفذ الافتراضي 443.' };
  }

  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return { ok: false, reason: 'لا يُسمح بالعناوين الداخلية أو المحلية.' };
  }

  if (net.isIP(host)) {
    return isPrivateAddress(host)
      ? { ok: false, reason: 'لا يُسمح بعناوين الشبكات الخاصة.' }
      : { ok: true, url };
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (records.length === 0 || records.some((r) => isPrivateAddress(r.address))) {
      return { ok: false, reason: 'لا يُسمح بعناوين الشبكات الخاصة.' };
    }
  } catch {
    return { ok: false, reason: 'تعذر التحقق من عنوان خادم MCP.' };
  }

  return { ok: true, url };
}

/* WebSocket auth: the token travels in Sec-WebSocket-Protocol as `bearer.<idToken>` (never in the URL). */
export const WS_PROTOCOL = 'mizan.v1';
const MAX_LIVE_SESSIONS_PER_USER = 2;
const liveSessions = new Map<string, number>();

export function pickWsProtocol(protocols: Set<string>): string | false {
  return protocols.has(WS_PROTOCOL) ? WS_PROTOCOL : false;
}

function extractWsToken(req: IncomingMessage): string {
  const header = req.headers['sec-websocket-protocol'];
  const raw = Array.isArray(header) ? header.join(',') : header ?? '';
  for (const part of raw.split(',')) {
    const value = part.trim();
    if (value.startsWith('bearer.')) return value.slice('bearer.'.length);
  }
  return '';
}

export function verifyWsClient(
  info: { req: IncomingMessage },
  callback: (accepted: boolean, code?: number, message?: string) => void
): void {
  const originHeader = info.req.headers.origin;
  const hostHeader = Array.isArray(info.req.headers.host)
    ? info.req.headers.host[0]
    : info.req.headers.host;
  if (originHeader && !isAllowedRequestOrigin(originHeader, hostHeader)) {
    callback(false, 403, 'Forbidden origin');
    return;
  }

  void (async () => {
    const user = await verifyFirebaseIdToken(extractWsToken(info.req));
    if (!user || !user.emailVerified) {
      callback(false, 401, 'Unauthorized');
      return;
    }
    if ((liveSessions.get(user.uid) ?? 0) >= MAX_LIVE_SESSIONS_PER_USER) {
      callback(false, 429, 'Too many live sessions');
      return;
    }
    (info.req as IncomingMessage & { mizanUid?: string }).mizanUid = user.uid;
    callback(true);
  })();
}

/** Call on connection; returns a release function to call on close. */
export function trackLiveSession(req: IncomingMessage): () => void {
  const uid = (req as IncomingMessage & { mizanUid?: string }).mizanUid;
  if (!uid) return () => undefined;
  liveSessions.set(uid, (liveSessions.get(uid) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const next = (liveSessions.get(uid) ?? 1) - 1;
    if (next <= 0) liveSessions.delete(uid);
    else liveSessions.set(uid, next);
  };
}
