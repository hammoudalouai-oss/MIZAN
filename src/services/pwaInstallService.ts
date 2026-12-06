export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export interface PwaInstallSnapshot {
  canPrompt: boolean;
  isStandalone: boolean;
  platform: 'android' | 'ios' | 'desktop';
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let initialized = false;
const subscribers = new Set<(snap: PwaInstallSnapshot) => void>();

function detectPlatform(): 'android' | 'ios' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/android/.test(ua)) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  return 'desktop';
}

function checkStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
  );
}

function getSnapshot(): PwaInstallSnapshot {
  return {
    canPrompt: deferredPrompt !== null,
    isStandalone: checkStandalone(),
    platform: detectPlatform(),
  };
}

function notifyAll(): void {
  const snap = getSnapshot();
  subscribers.forEach((cb) => cb(snap));
}

export function initPwaInstallListener(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notifyAll();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notifyAll();
  });

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    });
  }
}

export function subscribePwaInstall(
  listener: (snap: PwaInstallSnapshot) => void
): () => void {
  initPwaInstallListener();
  subscribers.add(listener);
  listener(getSnapshot());
  return () => {
    subscribers.delete(listener);
  };
}

export async function triggerPwaInstallPrompt(): Promise<
  'accepted' | 'dismissed' | 'unavailable'
> {
  if (!deferredPrompt) return 'unavailable';
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  notifyAll();
  await promptEvent.prompt();
  const choice = await promptEvent.userChoice;
  return choice.outcome;
}
