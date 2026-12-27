import type { Song } from '../../lib/songs';
import { validateSongData } from '../../lib/songSchema.mjs';

const PREFIX = 'btds:';

export interface StorageAdapter {
  get<T>(namespace: string, key: string): T | null;
  set<T>(namespace: string, key: string, value: T): void;
  remove(namespace: string, key: string): void;
  exportAll(): Record<string, unknown>;
  importAll(data: Record<string, unknown>): boolean;
}

class LocalStorageAdapter implements StorageAdapter {
  private fullKey(ns: string, key: string): string {
    return `${PREFIX}${ns}:${key}`;
  }

  get<T>(namespace: string, key: string): T | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(this.fullKey(namespace, key));
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  set<T>(namespace: string, key: string, value: T): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(this.fullKey(namespace, key), JSON.stringify(value));
    } catch {
      // Quota nebo privátní režim
    }
  }

  remove(namespace: string, key: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(this.fullKey(namespace, key));
    } catch {
      // ignore
    }
  }

  exportAll(): Record<string, unknown> {
    if (typeof window === 'undefined') return {};
    const out: Record<string, unknown> = {};
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(PREFIX)) continue;
      try {
        out[k.slice(PREFIX.length)] = JSON.parse(window.localStorage.getItem(k) ?? 'null');
      } catch {
        // skip corrupted key
      }
    }
    return out;
  }

  importAll(data: Record<string, unknown>): boolean {
    if (typeof window === 'undefined' || !data || typeof data !== 'object') return false;
    try {
      for (const [subKey, val] of Object.entries(data)) {
        if (typeof subKey !== 'string' || !subKey.includes(':')) continue;
        window.localStorage.setItem(`${PREFIX}${subKey}`, JSON.stringify(val));
      }
      return true;
    } catch {
      return false;
    }
  }
}

export const storageAdapter: StorageAdapter = new LocalStorageAdapter();

/**
 * Bezbolestně přečte data ze starší v1 verze aplikace (td_mastered, td_user_songs),
 * aby uživatel po aktualizaci nepřišel o žádnou vlastní ani zvládnutou skladbu.
 */
export function readLegacyMigrationData(): {
  masteredSlugs: string[];
  userSongs: Song[];
} {
  if (typeof window === 'undefined') return { masteredSlugs: [], userSongs: [] };

  let masteredSlugs: string[] = [];
  try {
    const rawM = window.localStorage.getItem('td_mastered');
    if (rawM) {
      const parsed = JSON.parse(rawM) as unknown;
      if (Array.isArray(parsed)) {
        masteredSlugs = parsed.filter((x): x is string => typeof x === 'string');
      }
    }
  } catch {
    masteredSlugs = [];
  }

  const userSongs: Song[] = [];
  try {
    const rawU = window.localStorage.getItem('td_user_songs');
    if (rawU) {
      const parsed = JSON.parse(rawU) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const check = validateSongData(item);
          if (check.errors.length === 0) {
            userSongs.push(item as Song);
          }
        }
      }
    }
  } catch {
    // ignore
  }

  return { masteredSlugs, userSongs };
}
