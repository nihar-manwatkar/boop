export type A2hsChoice = 'never' | 'later' | 'installed';

export interface A2hsState {
  choice: A2hsChoice;
  /** Epoch ms when "Remind me later" was chosen; next ask after +3 days */
  remindAt?: number;
}

/** v2 reset so earlier test dismissals do not permanently hide the prompt */
export const A2HS_STORAGE_KEY = 'boop-a2hs-v2';
export const REMIND_MS = 3 * 24 * 60 * 60 * 1000;

export function loadA2hsState(): A2hsState | null {
  try {
    const raw = localStorage.getItem(A2HS_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as A2hsState;
  } catch {
    return null;
  }
}

export function saveA2hsState(state: A2hsState) {
  localStorage.setItem(A2HS_STORAGE_KEY, JSON.stringify(state));
}

export function trackA2hs(event: string, detail?: Record<string, string>) {
  // Structured for a future analytics SDK; also logs in development
  const payload = { event, ...detail, ts: Date.now() };
  if (import.meta.env.DEV) {
    console.info('[a2hs]', payload);
  }
  window.dispatchEvent(new CustomEvent('boop:analytics', { detail: payload }));
}

export function isStandaloneDisplay(): boolean {
  if (window.matchMedia('(display-mode: standalone)').matches) return true;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true;
}

/** Phones and tablets — not desktop / large laptop layouts */
export function isMobileOrTablet(): boolean {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const noHover = window.matchMedia('(hover: none)').matches;
  const narrow = window.matchMedia('(max-width: 1024px)').matches;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk/i.test(ua);
  // iPadOS 13+ may report as Macintosh but is touch-first
  const iPadDesktopUa = /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
  return ((coarse || noHover) && narrow) || mobileUa || iPadDesktopUa;
}

export function isIosDevice(): boolean {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  return /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
}

export function shouldShowA2hsPrompt(now = Date.now()): boolean {
  if (isStandaloneDisplay()) return false;
  if (!isMobileOrTablet()) return false;

  const state = loadA2hsState();
  if (!state) return true;
  if (state.choice === 'never' || state.choice === 'installed') return false;
  if (state.choice === 'later') {
    return typeof state.remindAt === 'number' && now >= state.remindAt;
  }
  return true;
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}
