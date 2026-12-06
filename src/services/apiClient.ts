import { firebaseService } from './firebaseService';

const API_BASE_STORAGE_KEY = 'mizan:v1:api_base_url';
const GEMINI_KEY_STORAGE_KEY = 'mizan:v1:gemini_api_key';

export function normalizeApiBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeApiBaseUrl(window.localStorage.getItem(API_BASE_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function setApiBaseUrl(rawUrl: string): string {
  const normalized = normalizeApiBaseUrl(rawUrl);
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        window.localStorage.setItem(API_BASE_STORAGE_KEY, normalized);
      } else {
        window.localStorage.removeItem(API_BASE_STORAGE_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }
  return normalized;
}

export function isLocalApkHost(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname === 'mizan.local';
}

export function isLocalApkRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  if (isLocalApkHost()) return true;
  if (window.location.protocol === 'capacitor:' || window.location.protocol === 'file:') {
    return true;
  }
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function getGeminiApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(GEMINI_KEY_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setGeminiApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (typeof window !== 'undefined') {
    try {
      if (trimmed) {
        window.localStorage.setItem(GEMINI_KEY_STORAGE_KEY, trimmed);
      } else {
        window.localStorage.removeItem(GEMINI_KEY_STORAGE_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }
  return trimmed;
}

export function hasConfiguredRemoteBackend(): boolean {
  return Boolean(getApiBaseUrl()) || !isLocalApkHost();
}

export async function readJsonSafe<T>(res: Response): Promise<T | null> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function resolveApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  if (base) {
    return `${base}${cleanPath}`;
  }
  return cleanPath;
}

export function resolveWsUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  if (base) {
    try {
      const parsed = new URL(base);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}${parsed.pathname.replace(/\/+$/, '')}${cleanPath}`;
    } catch {
      // fallback below
    }
  }
  if (typeof window !== 'undefined') {
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${window.location.host}${cleanPath}`;
  }
  return cleanPath;
}

export async function getIdToken(): Promise<string | null> {
  try {
    const user = firebaseService.getCurrentUser();
    return user ? await user.getIdToken() : null;
  } catch {
    return null;
  }
}

/** fetch() that resolves the configured API base URL and attaches the Firebase ID token as a Bearer header. */
export async function authFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  const url = typeof input === 'string' ? resolveApiUrl(input) : input;
  const headers = new Headers(init.headers);
  const token = await getIdToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(url, { ...init, headers });
}

/** Opens the live voice socket; the token travels in Sec-WebSocket-Protocol, never the URL. */
export async function openLiveSocket(voiceName: string): Promise<WebSocket> {
  const token = await getIdToken();
  if (!token) {
    throw new Error('سجّل الدخول بحساب Google لاستخدام المحادثة الصوتية.');
  }
  const url = resolveWsUrl(`/ws/live?voice=${encodeURIComponent(voiceName)}`);
  return new WebSocket(url, ['mizan.v1', `bearer.${token}`]);
}
