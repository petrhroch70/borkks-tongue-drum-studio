/**
 * Čistá logika účtů (bez D1 a bez HTTP): validace, hašování hesel, tokeny, cookie, limity.
 * Používá jen Web Crypto, takže běží v Cloudflare Workers i v Node 22 (testy).
 */
import type { D1Database } from './types';

// ---------- konstanty ----------
/**
 * Pomalé odvození (600 000 iterací) dělá prohlížeč v src/lib/account.ts a posílá jen 256bitový klíč.
 * Bezplatný plán Workers má limit 10 ms CPU na požadavek, na serveru proto stačí krátké osolené hašování
 * klíče, který už se hádat nedá. Heslo samotné server nikdy nedostane.
 */
export const PBKDF2_ITERATIONS = 1_000;
export const SESSION_COOKIE = 'td_session';
export const SESSION_DAYS = 90;
export const MAX_PROGRESS_BYTES = 200 * 1024;
export const MAX_AUTH_BODY_BYTES = 4 * 1024;
export const LOGIN_LIMIT = { max: 10, windowMs: 15 * 60 * 1000 };
export const REGISTER_LIMIT = { max: 5, windowMs: 60 * 60 * 1000 };
export const PASSWORD_LIMIT = { max: 10, windowMs: 15 * 60 * 1000 };

const enc = new TextEncoder();

// ---------- kódování ----------
export function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(text: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text))));
}

// ---------- validace vstupů ----------
export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

const USERNAME_RE = /^[a-z0-9_-]{3,20}$/;

export function validateUsername(raw: unknown): Checked<string> {
  if (typeof raw !== 'string') return { ok: false, error: 'Zadej přezdívku.' };
  const value = raw.trim().toLowerCase();
  if (!USERNAME_RE.test(value)) {
    return {
      ok: false,
      error: 'Přezdívka má mít 3 až 20 znaků: písmena bez diakritiky, číslice, podtržítko nebo pomlčku.'
    };
  }
  return { ok: true, value };
}

/** Klíč odvozený z hesla v prohlížeči: 32 bajtů v base64url. Délku hesla kontroluje klient. */
export function validatePassword(raw: unknown): Checked<string> {
  if (typeof raw !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(raw)) {
    return { ok: false, error: 'Heslo nedorazilo ve správném tvaru. Obnov stránku a zkus to znovu.' };
  }
  return { ok: true, value: raw };
}

export function validateInviteCode(raw: unknown): Checked<string> {
  if (typeof raw !== 'string') return { ok: false, error: 'Zadej pozvánku.' };
  const value = raw.trim();
  if (value.length < 3 || value.length > 64 || !/^[A-Za-z0-9_-]+$/.test(value)) {
    return { ok: false, error: 'Pozvánka není platná. Zkontroluj, že jsi ji opsal(a) správně.' };
  }
  return { ok: true, value };
}

// ---------- hesla (PBKDF2-SHA-256) ----------
async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    256
  );
  return new Uint8Array(bits);
}

/** Porovnání v konstantním čase (délka se ověřuje bez předčasného návratu na obsahu). */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export async function hashPassword(
  password: string,
  iterations = PBKDF2_ITERATIONS
): Promise<{ hash: string; salt: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { hash: toBase64Url(await derive(password, salt, iterations)), salt: toBase64Url(salt) };
}

export async function verifyPassword(
  password: string,
  hash: string,
  salt: string,
  iterations = PBKDF2_ITERATIONS
): Promise<boolean> {
  const got = await derive(password, fromBase64Url(salt), iterations);
  return timingSafeEqual(got, fromBase64Url(hash));
}

// ---------- session tokeny ----------
export function newToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export const hashToken = sha256Hex;

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k && !(k in out)) out[k] = part.slice(i + 1).trim();
  }
  return out;
}

export function sessionCookie(token: string): string {
  const maxAge = SESSION_DAYS * 24 * 3600;
  return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

// ---------- ochrana proti CSRF ----------
/** Pro POST/PUT/DELETE: požadavek musí pocházet ze stejného původu. Bez hlaviček se zamítá. */
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get('Sec-Fetch-Site');
  if (site !== null) return site === 'same-origin';
  const origin = request.headers.get('Origin');
  if (origin === null) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

// ---------- postup ----------
const SKINS = ['gaming', 'minecraft', 'ozzy', 'astral'];
const TIMBRES = ['mallet', 'finger'];
const LABELS = ['numbers', 'notes', 'both'];
const SPEEDS = [0.5, 0.75, 1];
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface ProgressSettings {
  skin: string;
  timbre: string;
  labelMode: string;
  mirrored: boolean;
  speed: number;
  loop: boolean;
  metronome: boolean;
}

export interface ProgressData {
  v: 1;
  mastered: string[];
  userSongs: Record<string, unknown>[];
  settings: ProgressSettings;
  settingsUpdatedAt: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Zkontroluje a očistí postup; neznámé klíče zahodí. */
export function validateProgress(raw: unknown): Checked<ProgressData> {
  const bad = (why: string): Checked<ProgressData> => ({ ok: false, error: `Neplatná data postupu (${why}).` });
  if (!isObj(raw)) return bad('není objekt');
  if (raw.v !== 1) return bad('verze');
  if (!Array.isArray(raw.mastered) || raw.mastered.length > 1000) return bad('zvládnuté skladby');
  for (const s of raw.mastered) if (typeof s !== 'string' || !SLUG_RE.test(s) || s.length > 80) return bad('slug');
  if (!Array.isArray(raw.userSongs) || raw.userSongs.length > 200) return bad('vlastní skladby');
  const userSongs: Record<string, unknown>[] = [];
  for (const s of raw.userSongs) {
    if (!isObj(s) || typeof s.slug !== 'string' || !SLUG_RE.test(s.slug) || s.slug.length > 80) return bad('vlastní skladba');
    if (s.updatedAt !== undefined && (typeof s.updatedAt !== 'number' || !isFinite(s.updatedAt))) return bad('čas skladby');
    userSongs.push(s);
  }
  const st = raw.settings;
  if (!isObj(st)) return bad('nastavení');
  if (!SKINS.includes(st.skin as string)) return bad('skin');
  if (!TIMBRES.includes(st.timbre as string)) return bad('zvuk');
  if (!LABELS.includes(st.labelMode as string)) return bad('popisky');
  if (!SPEEDS.includes(st.speed as number)) return bad('tempo');
  for (const k of ['mirrored', 'loop', 'metronome'] as const) if (typeof st[k] !== 'boolean') return bad(k);
  const sua = raw.settingsUpdatedAt === undefined ? 0 : raw.settingsUpdatedAt;
  if (typeof sua !== 'number' || !isFinite(sua)) return bad('čas nastavení');
  return {
    ok: true,
    value: {
      v: 1,
      mastered: [...new Set(raw.mastered as string[])],
      userSongs,
      settings: {
        skin: st.skin as string,
        timbre: st.timbre as string,
        labelMode: st.labelMode as string,
        mirrored: st.mirrored as boolean,
        speed: st.speed as number,
        loop: st.loop as boolean,
        metronome: st.metronome as boolean
      },
      settingsUpdatedAt: sua
    }
  };
}

// ---------- cvičení ----------
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validatePractice(raw: unknown, now: number): Checked<{ seconds: number; day: string }> {
  if (!isObj(raw)) return { ok: false, error: 'Neplatná data cvičení.' };
  const { seconds, day } = raw;
  if (typeof seconds !== 'number' || !Number.isInteger(seconds) || seconds < 1 || seconds > 3600) {
    return { ok: false, error: 'Neplatný počet sekund.' };
  }
  if (typeof day !== 'string' || !DAY_RE.test(day)) return { ok: false, error: 'Neplatné datum.' };
  const t = Date.parse(`${day}T00:00:00Z`);
  if (!isFinite(t) || new Date(t).toISOString().slice(0, 10) !== day) return { ok: false, error: 'Neplatné datum.' };
  // časová pásma: den smí být nejvýš o dva dny od serverového času
  if (Math.abs(t - now) > 2 * 24 * 3600 * 1000 + 24 * 3600 * 1000) return { ok: false, error: 'Datum je příliš daleko od dneška.' };
  return { ok: true, value: { seconds, day } };
}

// ---------- limity (D1) ----------
export interface RateResult {
  allowed: boolean;
  count: number;
  retryAfterSec: number;
}

/** Atomicky započítá pokus. Okno se po vypršení začíná znovu. */
export async function hitRateLimit(
  db: D1Database,
  key: string,
  max: number,
  windowMs: number,
  now: number
): Promise<RateResult> {
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?1, 1, ?2)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN window_start <= ?3 THEN 1 ELSE count + 1 END,
         window_start = CASE WHEN window_start <= ?3 THEN ?2 ELSE window_start END
       RETURNING count, window_start`
    )
    .bind(key, now, now - windowMs)
    .first<{ count: number; window_start: number }>();
  const count = row?.count ?? 1;
  const start = row?.window_start ?? now;
  return {
    allowed: count <= max,
    count,
    retryAfterSec: Math.max(1, Math.ceil((start + windowMs - now) / 1000))
  };
}

export async function clearRateLimit(db: D1Database, key: string): Promise<void> {
  await db.prepare('DELETE FROM rate_limits WHERE key = ?1').bind(key).run();
}

/** Klíč limitu: IP se do databáze neukládá v čitelné podobě. */
export async function rateKey(kind: string, ...parts: string[]): Promise<string> {
  return `${kind}:${(await sha256Hex(parts.join('|'))).slice(0, 32)}`;
}
