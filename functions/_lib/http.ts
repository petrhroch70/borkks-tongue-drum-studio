import {
  MAX_AUTH_BODY_BYTES,
  SESSION_COOKIE,
  hashToken,
  isSameOrigin,
  parseCookies
} from './core';
import type { Ctx, Handler } from './types';

const BASE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

export function json(body: unknown, status = 200, extra: Record<string, string | string[]> = {}): Response {
  const headers = new Headers(BASE_HEADERS);
  for (const [k, v] of Object.entries(extra)) {
    if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
    else headers.set(k, v);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

export function fail(status: number, error: string, extra: Record<string, string> = {}): Response {
  return json({ error }, status, extra);
}

export const methodNotAllowed = (allow: string): Handler => () =>
  fail(405, 'Tahle metoda tu není povolená.', { Allow: allow });

export function clientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || 'unknown';
}

/** Zkontroluje původ požadavku; vrací chybovou odpověď, nebo null, když je vše v pořádku. */
export function csrfGuard(request: Request): Response | null {
  return isSameOrigin(request) ? null : fail(403, 'Požadavek byl zamítnut (neznámý původ).');
}

type BodyResult = { ok: true; body: Record<string, unknown> } | { ok: false; res: Response };

/** Přečte JSON objekt s limitem velikosti. */
export async function readJson(request: Request, maxBytes = MAX_AUTH_BODY_BYTES): Promise<BodyResult> {
  const ct = request.headers.get('Content-Type') || '';
  if (!/^application\/json\b/i.test(ct)) return { ok: false, res: fail(415, 'Očekávám data ve formátu JSON.') };
  const len = Number(request.headers.get('Content-Length') || '0');
  if (len > maxBytes) return { ok: false, res: fail(413, 'Data jsou příliš velká.') };
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, res: fail(400, 'Požadavek se nepodařilo přečíst.') };
  }
  if (new TextEncoder().encode(text).length > maxBytes) return { ok: false, res: fail(413, 'Data jsou příliš velká.') };
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not object');
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, res: fail(400, 'Neplatný JSON.') };
  }
}

export interface AuthUser {
  id: string;
  username: string;
  createdAt: number;
  tokenHash: string;
}

export async function authenticate(ctx: Ctx, now = Date.now()): Promise<AuthUser | null> {
  const token = parseCookies(ctx.request.headers.get('Cookie'))[SESSION_COOKIE];
  if (!token || token.length > 100) return null;
  const tokenHash = await hashToken(token);
  const row = await ctx.env.DB.prepare(
    `SELECT u.id AS id, u.username AS username, u.created_at AS created_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?1 AND s.expires_at > ?2`
  )
    .bind(tokenHash, now)
    .first<{ id: string; username: string; created_at: number }>();
  return row ? { id: row.id, username: row.username, createdAt: row.created_at, tokenHash } : null;
}

export const notLoggedIn = (): Response => fail(401, 'Nejsi přihlášený(á). Přihlas se prosím znovu.');
