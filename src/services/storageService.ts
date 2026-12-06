import {
  createDefaultBodyState,
  createDefaultEnabledModules,
  createDefaultFinanceState,
  createDefaultFocusState,
  createDefaultGarageState,
  createDefaultHealthState,
  createDefaultQuranState,
  createDefaultSeasonState,
  createDefaultShieldState,
  createDefaultSpiritState,
  createDefaultWardrobeState,
  createDefaultWidgetsConfig,
} from '../engine/onboardingClassifier';
import type { MizanState, SyncState, WishlistItem } from '../types/mizan';

const STORAGE_KEY = 'mizan_personal_os_v0';

type SyncListener = (state: SyncState) => void;

let currentSyncState: SyncState = {
  status:
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline_saved' : 'synced',
  lastSyncedAt: null,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  errorMessage: null,
};

const listeners = new Set<SyncListener>();
let syncResetTimer: ReturnType<typeof setTimeout> | null = null;
let networkBound = false;

function emitSyncState(next: SyncState): void {
  currentSyncState = next;
  listeners.forEach((listener) => listener(currentSyncState));
}

function bindNetworkEvents(): void {
  if (networkBound || typeof window === 'undefined') return;
  networkBound = true;

  window.addEventListener('online', () => {
    emitSyncState({
      ...currentSyncState,
      isOnline: true,
      status: currentSyncState.status === 'error' ? 'error' : 'synced',
    });
  });

  window.addEventListener('offline', () => {
    emitSyncState({
      ...currentSyncState,
      isOnline: false,
      status: currentSyncState.status === 'error' ? 'error' : 'offline_saved',
    });
  });
}

/**
 * Seamlessly migrates V0/V1/V2 saved state to V3 without losing any user data.
 */
function normalizeMizanState(raw: MizanState): MizanState {
  const mode = raw.profile?.mode ?? 'balanced';
  const nowFallback = raw.updatedAt || new Date().toISOString();
  const defaultSpirit = createDefaultSpiritState(mode);
  const defaultShield = createDefaultShieldState(nowFallback);
  const defaultFinance = createDefaultFinanceState();
  const defaultBody = createDefaultBodyState();
  const defaultFocus = createDefaultFocusState();
  const defaultHealth = createDefaultHealthState();
  const defaultEnabled = createDefaultEnabledModules();
  const defaultWardrobe = createDefaultWardrobeState(nowFallback);
  const defaultGarage = createDefaultGarageState();
  const defaultQuran = createDefaultQuranState(mode, nowFallback);
  const defaultSeason = createDefaultSeasonState(nowFallback);
  const defaultWidgets = createDefaultWidgetsConfig();

  const migratedWishlist: WishlistItem[] = (raw.wishlist || []).map((item) => ({
    ...item,
    tier: item.tier === 1 || item.tier === 2 || item.tier === 3 ? item.tier : 2,
    currency: item.currency || 'ر.س',
  }));

  return {
    ...raw,
    version: 6,
    wishlist: migratedWishlist,
    spirit: raw.spirit
      ? {
          ...defaultSpirit,
          ...raw.spirit,
          location: raw.spirit.location || defaultSpirit.location,
          dailyLogs: raw.spirit.dailyLogs || {},
        }
      : defaultSpirit,
    shield: raw.shield
      ? {
          covenant: { ...defaultShield.covenant, ...raw.shield.covenant },
          swapSession: { ...defaultShield.swapSession, ...raw.shield.swapSession },
          vault: {
            ...defaultShield.vault,
            ...raw.shield.vault,
            habits: raw.shield.vault?.habits || defaultShield.vault.habits,
          },
        }
      : defaultShield,
    finance: raw.finance
      ? {
          ...defaultFinance,
          ...raw.finance,
          transactions: raw.finance.transactions || [],
          coolingVault: raw.finance.coolingVault || [],
          acquiredItems: raw.finance.acquiredItems || [],
        }
      : defaultFinance,
    body: raw.body
      ? {
          ...defaultBody,
          ...raw.body,
          workouts: Array.isArray(raw.body.workouts)
            ? raw.body.workouts.filter(
                (w) =>
                  Boolean(w) &&
                  typeof w.id === 'string' &&
                  typeof w.createdAt === 'string' &&
                  Number.isFinite(Date.parse(w.createdAt)) &&
                  Array.isArray(w.muscles)
              )
            : [],
          sleepLogs: raw.body.sleepLogs || [],
          hydrationLogs: raw.body.hydrationLogs || [],
          unlockedGearIds: raw.body.unlockedGearIds || [],
          deloadHistory: Array.isArray(raw.body.deloadHistory) ? raw.body.deloadHistory : [],
          deloadDismissedUntil:
            typeof raw.body.deloadDismissedUntil === 'string'
              ? raw.body.deloadDismissedUntil
              : null,
          customExercises: Array.isArray(raw.body.customExercises)
            ? raw.body.customExercises
            : [],
          aiProgramConsent: Boolean(raw.body.aiProgramConsent),
          activeProgram: raw.body.activeProgram ?? null,
          lastFullSyncMeta: raw.body.lastFullSyncMeta ?? null,
        }
      : defaultBody,
    focus: raw.focus
      ? {
          ...defaultFocus,
          ...raw.focus,
          pyramid: { ...defaultFocus.pyramid, ...raw.focus.pyramid },
          activeSession: { ...defaultFocus.activeSession, ...raw.focus.activeSession },
          completedBlocks: raw.focus.completedBlocks || [],
        }
      : defaultFocus,
    health: raw.health
      ? {
          ...defaultHealth,
          ...raw.health,
          photos: raw.health.photos || [],
          symptoms: raw.health.symptoms || [],
          dailyContextFlags: raw.health.dailyContextFlags || [],
          habits:
            raw.health.habits && raw.health.habits.length > 0
              ? raw.health.habits
              : defaultHealth.habits,
        }
      : defaultHealth,
    enabledModules: raw.enabledModules
      ? { ...defaultEnabled, ...raw.enabledModules }
      : defaultEnabled,
    wardrobe: raw.wardrobe
      ? {
          ...defaultWardrobe,
          ...raw.wardrobe,
          items: raw.wardrobe.items || [],
          scents: raw.wardrobe.scents || [],
          weather: raw.wardrobe.weather || defaultWardrobe.weather,
        }
      : defaultWardrobe,
    garage: raw.garage
      ? {
          ...defaultGarage,
          ...raw.garage,
          vehicle: raw.garage.vehicle || defaultGarage.vehicle,
          logs: raw.garage.logs || [],
        }
      : defaultGarage,
    quran: raw.quran
      ? {
          ...defaultQuran,
          ...raw.quran,
          memorizedUnits: raw.quran.memorizedUnits || defaultQuran.memorizedUnits,
        }
      : defaultQuran,
    season: raw.season
      ? {
          ...defaultSeason,
          ...raw.season,
        }
      : defaultSeason,
    weeklyDiagnosis: raw.weeklyDiagnosis || null,
    widgets: (() => {
      const rawWidgets = raw.widgets as
        | { enabledIds?: MizanState['widgets']['enabledIds']; pinnedIds?: MizanState['widgets']['pinnedIds'] }
        | undefined;
      if (!rawWidgets) return defaultWidgets;
      const pinnedIds = Array.isArray(rawWidgets.pinnedIds)
        ? Array.from(new Set(rawWidgets.pinnedIds))
        : defaultWidgets.pinnedIds;
      const enabledIds = Array.isArray(rawWidgets.enabledIds)
        ? Array.from(new Set([...pinnedIds, ...rawWidgets.enabledIds]))
        : Array.from(new Set(pinnedIds));
      return { enabledIds, pinnedIds };
    })(),
    radarDismissedIds: raw.radarDismissedIds || [],
    ingestedEventIds: Array.isArray(raw.ingestedEventIds)
      ? raw.ingestedEventIds.filter((id): id is string => typeof id === 'string').slice(-200)
      : [],
  };
}

export const storageService = {
  /** Reads only the locally stored Ghost Camera photos (no state change, no sync events). */
  peekLocalPhotos(): MizanState['health']['photos'] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as Partial<MizanState>;
      return Array.isArray(parsed.health?.photos) ? parsed.health.photos : [];
    } catch {
      return [];
    }
  },

  loadState(): MizanState | null {
    bindNetworkEvents();
    if (typeof window === 'undefined') return null;

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as MizanState;
      if (!parsed || typeof parsed !== 'object' || !parsed.onboarded || !parsed.profile) {
        return null;
      }

      const normalized = normalizeMizanState(parsed);

      emitSyncState({
        status: navigator.onLine ? 'synced' : 'offline_saved',
        lastSyncedAt: normalized.updatedAt || new Date().toISOString(),
        isOnline: navigator.onLine,
        errorMessage: null,
      });

      return normalized;
    } catch {
      emitSyncState({
        status: 'error',
        lastSyncedAt: currentSyncState.lastSyncedAt,
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
        errorMessage: 'تعذر قراءة البيانات المحلية',
      });
      return null;
    }
  },

  saveState(state: MizanState): boolean {
    bindNetworkEvents();
    if (typeof window === 'undefined') return false;

    const now = new Date().toISOString();
    const stateToPersist: MizanState = {
      ...state,
      version: 6,
      updatedAt: now,
    };

    emitSyncState({
      status: 'syncing',
      lastSyncedAt: currentSyncState.lastSyncedAt,
      isOnline: navigator.onLine,
      errorMessage: null,
    });

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToPersist));

      if (syncResetTimer) {
        clearTimeout(syncResetTimer);
      }

      syncResetTimer = setTimeout(() => {
        emitSyncState({
          status: navigator.onLine ? 'synced' : 'offline_saved',
          lastSyncedAt: now,
          isOnline: navigator.onLine,
          errorMessage: null,
        });
      }, 360);

      return true;
    } catch {
      emitSyncState({
        status: 'error',
        lastSyncedAt: currentSyncState.lastSyncedAt,
        isOnline: navigator.onLine,
        errorMessage: 'مساحة التخزين المحلي ممتلئة',
      });
      return false;
    }
  },

  clearState(): void {
    bindNetworkEvents();
    if (typeof window === 'undefined') return;

    try {
      window.localStorage.removeItem(STORAGE_KEY);
      emitSyncState({
        status: navigator.onLine ? 'synced' : 'offline_saved',
        lastSyncedAt: null,
        isOnline: navigator.onLine,
        errorMessage: null,
      });
    } catch {
      // ignore
    }
  },

  getSyncState(): SyncState {
    bindNetworkEvents();
    return currentSyncState;
  },

  subscribeSyncStatus(listener: SyncListener): () => void {
    bindNetworkEvents();
    listeners.add(listener);
    listener(currentSyncState);
    return () => {
      listeners.delete(listener);
    };
  },

  importBackupState(rawJson: string): MizanState | null {
    try {
      const parsed = JSON.parse(rawJson) as MizanState;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !parsed.profile ||
        typeof parsed.clarity !== 'number'
      ) {
        return null;
      }
      const normalized = normalizeMizanState({
        ...parsed,
        onboarded: true,
      });
      this.saveState(normalized);
      return normalized;
    } catch {
      return null;
    }
  },
};

