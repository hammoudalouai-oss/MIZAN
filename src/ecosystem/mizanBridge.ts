import type { LifeDomain, WorkoutLog } from '../types/mizan';

export type MizanAppId = 'mizan' | 'azm' | 'bayan' | 'itqan';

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

export interface MizanEcosystemEvent {
  id: string;
  sourceApp: MizanAppId;
  domain: LifeDomain;
  eventType: string;
  title: string;
  pointsDelta: number;
  clarityDelta: number;
  createdAt: string;
  workouts?: WorkoutLog[];
}

export function encodeEcosystemEvent(event: MizanEcosystemEvent): string {
  const json = JSON.stringify(event);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeEcosystemEvent(encoded: string): MizanEcosystemEvent | null {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as MizanEcosystemEvent;
    if (!parsed || typeof parsed.sourceApp !== 'string' || typeof parsed.domain !== 'string') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function buildMizanIngestDeepLink(event: MizanEcosystemEvent): string {
  return `mizan://ingest?event=${encodeURIComponent(encodeEcosystemEvent(event))}`;
}

export function extractIngestEventFromUrl(urlStr: string): MizanEcosystemEvent | null {
  try {
    const parsed = new URL(urlStr, 'https://mizan.local');
    const raw = parsed.searchParams.get('mizan_ingest') || parsed.searchParams.get('event');
    if (!raw) return null;
    return decodeEcosystemEvent(raw);
  } catch {
    return null;
  }
}
