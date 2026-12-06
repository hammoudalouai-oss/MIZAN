import {
  buildNextRetentionNudge,
  loadPitchStats,
  recordPitchOpened,
  recordPitchShown,
  type PitchKey,
} from '../core/churn';

export type BrowserNotificationPermission =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

function playCalmCompletionChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99]; // C5 - E5 - G5 calm triad
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.12 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.6);
    });
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // ignore WebAudio restrictions
  }
}

export const notificationService = {
  isSupported(): boolean {
    return typeof window !== 'undefined' && 'Notification' in window;
  },

  getPermission(): BrowserNotificationPermission {
    if (!this.isSupported()) return 'unsupported';
    try {
      return Notification.permission;
    } catch {
      return 'unsupported';
    }
  },

  async requestPermission(): Promise<BrowserNotificationPermission> {
    if (!this.isSupported()) return 'unsupported';
    try {
      if (Notification.permission === 'granted') return 'granted';
      if (Notification.permission === 'denied') return 'denied';
      const result = await Notification.requestPermission();
      return result;
    } catch {
      return 'unsupported';
    }
  },

  showFocusCompleteNotification(options: {
    goalTitle?: string;
    durationMinutes?: number;
    onClick?: () => void;
  }): boolean {
    playCalmCompletionChime();

    if (!this.isSupported()) return false;
    if (Notification.permission !== 'granted') return false;

    const mins = options.durationMinutes || 50;
    const goal = options.goalTitle?.trim() || 'جلسة العمل العميق';

    try {
      const notif = new Notification(`اكتملت جلسة التركيز (${mins} دقيقة) — مِيزَان`, {
        body: `أحسنت! حان وقت تأكيد إنجازك لهدف: ${goal}`,
        tag: 'mizan-focus-session-ended',
        requireInteraction: true,
      });

      notif.onclick = () => {
        try {
          window.focus();
        } catch {
          // ignore window focus restrictions
        }
        options.onClick?.();
        notif.close();
      };
      return true;
    } catch {
      return false;
    }
  },

  showSmartRetentionNotification(options?: {
    lastPitch?: PitchKey | null;
    onOpen?: (pitch: PitchKey) => void;
  }): { shown: boolean; pitch: PitchKey } {
    const stats = loadPitchStats();
    const nudge = buildNextRetentionNudge(stats);
    recordPitchShown(nudge.key);

    if (!this.isSupported() || Notification.permission !== 'granted') {
      return { shown: false, pitch: nudge.key };
    }

    try {
      const notif = new Notification(`${nudge.title} — مِيزَان`, {
        body: nudge.body,
        tag: `mizan-retention-${nudge.key}`,
      });
      notif.onclick = () => {
        recordPitchOpened(nudge.key);
        try {
          window.focus();
        } catch {
          // ignore
        }
        options?.onOpen?.(nudge.key);
        notif.close();
      };
      return { shown: true, pitch: nudge.key };
    } catch {
      return { shown: false, pitch: nudge.key };
    }
  },
};
