/**
 * localStorage s in-memory zálohou (soukromý režim, sandbox, zaplněná kvóta).
 * Každé volání je v try/catch – nikdy nevyhazuje výjimku.
 */
const mem = new Map<string, string>();

export const KEYS = {
  skin: 'td_skin',
  timbre: 'td_timbre',
  label: 'td_label',
  mirror: 'td_mirror',
  loop: 'td_loop',
  metronome: 'td_metro',
  speed: 'td_speed',
  mode: 'td_mode',
  song: 'td_song',
  mastered: 'td_mastered',
  hideBanner: 'td_hide_banner',
  userSongs: 'td_user_songs',
  recDraft: 'td_rec_draft',
  syncUser: 'td_sync_user',
  syncBase: 'td_sync_base',
  settingsAt: 'td_settings_at'
} as const;

export function getItem(key: string, fallback: string): string {
  try {
    const v = window.localStorage.getItem(key);
    if (v !== null) return v;
  } catch {
    /* úložiště nedostupné */
  }
  const m = mem.get(key);
  return m !== undefined ? m : fallback;
}

/** Posluchači změn uloženého postupu (synchronizace s účtem). */
const listeners = new Set<(key: string) => void>();
export function onStorageChange(fn: (key: string) => void): void {
  listeners.add(fn);
}

export function setItem(key: string, value: string): void {
  mem.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* zůstává jen v paměti */
  }
  listeners.forEach((fn) => fn(key));
}

export function removeItem(key: string): void {
  mem.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* úložiště nedostupné */
  }
}

export function getBool(key: string, fallback: boolean): boolean {
  return getItem(key, String(fallback)) === 'true';
}

export function setBool(key: string, value: boolean): void {
  setItem(key, String(value));
}

export function getJSON<T>(key: string, fallback: T): T {
  try {
    const raw = getItem(key, '');
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function setJSON(key: string, value: unknown): void {
  try {
    setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export function getMastered(): string[] {
  const v = getJSON<unknown>(KEYS.mastered, []);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

export function setMastered(slugs: string[]): void {
  setJSON(KEYS.mastered, slugs);
}
