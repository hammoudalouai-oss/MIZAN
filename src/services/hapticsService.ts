/**
 * Capacitor-ready haptics abstraction using navigator.vibrate with graceful fallback.
 */
function safeVibrate(pattern: number | number[]): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return;
  }

  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore on platforms that restrict vibration API
  }
}

export const hapticsService = {
  light(): void {
    safeVibrate(12);
  },

  selection(): void {
    safeVibrate(8);
  },

  medium(): void {
    safeVibrate(22);
  },

  success(): void {
    safeVibrate([14, 40, 22]);
  },
};
