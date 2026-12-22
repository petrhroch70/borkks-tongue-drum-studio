/** Volání účtů (/api/*) a odvození klíče z hesla. Heslo prohlížeč nikdy neopustí. */
const ITERATIONS = 600_000;

export interface User { username: string; createdAt: number }
export interface ApiResult<T> { ok: boolean; status: number; data: T & { error?: string } }

export const normalizeName = (raw: string): string => raw.trim().toLowerCase();

export async function deriveKey(username: string, password: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const salt = enc.encode(`tonguedrum.berthroch.cz:${normalizeName(username)}`);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function api<T = Record<string, unknown>>(path: string, method = 'GET', body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`/api/${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const isJson = /json/.test(res.headers.get('Content-Type') || '');
    const data = (isJson ? await res.json() : { error: 'Server teď neodpovídá správně. Zkus to za chvíli.' }) as T & { error?: string };
    return { ok: res.ok && isJson, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: 'Nejsi připojený k internetu. Postup zůstává uložený v zařízení.' } as T & { error?: string } };
  }
}
