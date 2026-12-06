import type { LifeDomain, LifeEvent } from '../types/mizan';

export const ENDOWED_START_CLARITY = 15;
export const ENDOWED_START_POINTS = 50;
export const ACTION_CLARITY_REWARD = 8;
export const ACTION_POINTS_REWARD = 30;
export const FIRST_WISHLIST_TARGET_POINTS = 500;

export interface WishlistProgressSummary {
  currentPoints: number;
  targetPoints: number;
  remainingPoints: number;
  progressPercent: number;
  isUnlocked: boolean;
}

export function calculateWishlistProgress(
  currentPoints: number,
  targetPoints: number = FIRST_WISHLIST_TARGET_POINTS
): WishlistProgressSummary {
  const safePoints = Math.max(0, Math.round(currentPoints));
  const safeTarget = Math.max(1, Math.round(targetPoints));
  const remainingPoints = Math.max(0, safeTarget - safePoints);
  const progressPercent = Math.min(100, Math.round((safePoints / safeTarget) * 100));

  return {
    currentPoints: safePoints,
    targetPoints: safeTarget,
    remainingPoints,
    progressPercent,
    isUnlocked: safePoints >= safeTarget,
  };
}

export function createEventId(prefix: string = 'evt'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const randomPart = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now()}_${randomPart}`;
}

export function createLifeEvent(params: {
  domain: LifeDomain;
  eventType: string;
  clarityDelta: number;
  pointsDelta: number;
  causalTag: string;
  createdAt?: string;
}): LifeEvent {
  return {
    id: createEventId('le'),
    domain: params.domain,
    eventType: params.eventType,
    clarityDelta: params.clarityDelta,
    pointsDelta: params.pointsDelta,
    causalTag: params.causalTag,
    createdAt: params.createdAt ?? new Date().toISOString(),
  };
}

export function formatCurrencySAR(price: number, currency: string = 'ر.س'): string {
  const safe = Number.isFinite(price) ? Math.max(0, price) : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(safe);
  return `${formatted} ${currency}`;
}

export function getPreferredCurrency(state?: {
  profile?: { preferredCurrency?: string } | null;
  wishlist?: Array<{ currency?: string }>;
} | null): string {
  return state?.profile?.preferredCurrency || state?.wishlist?.[0]?.currency || 'ر.س';
}
