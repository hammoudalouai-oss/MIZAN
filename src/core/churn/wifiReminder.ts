import { authFetch } from '../../services/apiClient';
import { selectBestRetentionPitch, recordPitchShown, RETENTION_PITCH_COPY } from './pitchRotation';
import type { ChurnPrediction } from './tomorrowProb';

export type RingerMode = 'normal' | 'vibrate' | 'silent' | 'unknown';

export interface WifiNetworkRecord {
  fingerprintHash: string; // SHA-256(gateway + dns + bssid)
  firstSeenEpochDay: number;
  lastSeenEpochDay: number;
  daysSeen: number;
  seenAtNight: boolean;
  isHome: boolean;
}

export interface RetentionPreferences {
  optIn: boolean;
  anonymousId: string;
}

const RETENTION_PREFS_KEY = 'mizan:v1:retention_prefs';
const WIFI_RECORDS_KEY = 'mizan:v1:wifi_records';
const RINGER_HISTORY_KEY = 'mizan:v1:ringer_history';
let inMemoryWifiRecords: WifiNetworkRecord[] = [];

function getOrCreateAnonId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `anon_${crypto.randomUUID()}`;
  }
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `anon_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export function getRetentionPreferences(): RetentionPreferences {
  if (typeof window === 'undefined') {
    return { optIn: false, anonymousId: 'ssr' };
  }
  try {
    const raw = window.localStorage.getItem(RETENTION_PREFS_KEY);
    if (raw) {
      return JSON.parse(raw) as RetentionPreferences;
    }
    const created: RetentionPreferences = { optIn: false, anonymousId: getOrCreateAnonId() };
    window.localStorage.setItem(RETENTION_PREFS_KEY, JSON.stringify(created));
    return created;
  } catch {
    return { optIn: false, anonymousId: getOrCreateAnonId() };
  }
}

export function setRetentionOptIn(optIn: boolean): RetentionPreferences {
  const current = getRetentionPreferences();
  const next: RetentionPreferences = { ...current, optIn };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RETENTION_PREFS_KEY, JSON.stringify(next));
      const bridge = (
        window as unknown as {
          MizanRetentionBridge?: { setOptIn?: (enabled: boolean) => void };
        }
      ).MizanRetentionBridge;
      bridge?.setOptIn?.(optIn);
    } catch {
      // ignore
    }
  }
  return next;
}

export async function hashNetworkFingerprint(
  gateway: string,
  dns: string,
  bssid: string
): Promise<string> {
  const raw = `${gateway.trim()}|${dns.trim()}|${bssid.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(raw);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return raw;
}

export function loadWifiRecords(): WifiNetworkRecord[] {
  if (typeof window === 'undefined') return [...inMemoryWifiRecords];
  try {
    const raw = window.localStorage.getItem(WIFI_RECORDS_KEY);
    return raw ? (JSON.parse(raw) as WifiNetworkRecord[]) : [];
  } catch {
    return [];
  }
}

export function observeWifiNetwork(
  fingerprintHash: string,
  epochDay: number = Math.floor(Date.now() / 86_400_000),
  hourOfDay: number = new Date().getHours()
): WifiNetworkRecord {
  const records = loadWifiRecords();
  const isNight = hourOfDay >= 21 || hourOfDay <= 5;
  const idx = records.findIndex((r) => r.fingerprintHash === fingerprintHash);

  let updated: WifiNetworkRecord;
  if (idx >= 0) {
    const prev = records[idx];
    const nextDaysSeen =
      prev.lastSeenEpochDay === epochDay ? prev.daysSeen : prev.daysSeen + 1;
    const seenAtNight = prev.seenAtNight || isNight;
    updated = {
      ...prev,
      lastSeenEpochDay: epochDay,
      daysSeen: nextDaysSeen,
      seenAtNight,
      isHome: nextDaysSeen > 3 && seenAtNight,
    };
    records[idx] = updated;
  } else {
    updated = {
      fingerprintHash,
      firstSeenEpochDay: epochDay,
      lastSeenEpochDay: epochDay,
      daysSeen: 1,
      seenAtNight: isNight,
      isHome: false,
    };
    records.push(updated);
  }

  inMemoryWifiRecords = records.slice(-15);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(WIFI_RECORDS_KEY, JSON.stringify(inMemoryWifiRecords));
    } catch {
      // ignore
    }
  }
  return updated;
}

export function recordRingerModeSample(mode: RingerMode, hour: number = new Date().getHours()): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(RINGER_HISTORY_KEY);
    const list = raw ? (JSON.parse(raw) as Array<{ mode: RingerMode; hour: number }>) : [];
    list.push({ mode, hour });
    window.localStorage.setItem(RINGER_HISTORY_KEY, JSON.stringify(list.slice(-30)));
  } catch {
    // ignore
  }
}

export function buildNextRetentionNudge(stats: ReturnType<typeof recordPitchShown>) {
  const key = selectBestRetentionPitch(stats);
  const copy = RETENTION_PITCH_COPY[key];
  return { key, ...copy };
}

/**
 * Syncs anonymized retention metrics to backend only when user has explicitly opted in.
 */
export async function syncAnonymizedRetention(prediction: ChurnPrediction): Promise<boolean> {
  const prefs = getRetentionPreferences();
  if (!prefs.optIn) return false;

  try {
    const res = await authFetch('/api/retention/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        anonymousId: prefs.anonymousId,
        latestTomorrowProb: prediction.latestTomorrowProb,
        riskBand: prediction.riskBand,
        daysSinceLastRecord: prediction.daysSinceLastRecord,
        openSource: prediction.openSource,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
