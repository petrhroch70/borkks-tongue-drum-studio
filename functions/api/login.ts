import {
  LOGIN_LIMIT,
  SESSION_DAYS,
  clearRateLimit,
  hashPassword,
  hashToken,
  hitRateLimit,
  newToken,
  rateKey,
  sessionCookie,
  verifyPassword
} from '../_lib/core';
import { clientIp, csrfGuard, fail, json, methodNotAllowed, readJson } from '../_lib/http';
import type { Handler } from '../_lib/types';

const GENERIC = 'Přezdívka nebo heslo nesedí. Zkus to znovu.';

// Falešný hash, aby trvalo stejně dlouho, ať přezdívka existuje, nebo ne.
let dummy: Promise<{ hash: string; salt: string }> | null = null;

export const onRequestPost: Handler = async ({ request, env }) => {
  const bad = csrfGuard(request);
  if (bad) return bad;
  const now = Date.now();
  const body = await readJson(request);
  if (!body.ok) return body.res;
  const { username, password } = body.body;
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password || password.length > 128) {
    return fail(400, 'Zadej přezdívku i heslo.');
  }
  const name = username.trim().toLowerCase().slice(0, 40);

  const key = await rateKey('login', clientIp(request), name);
  const limit = await hitRateLimit(env.DB, key, LOGIN_LIMIT.max, LOGIN_LIMIT.windowMs, now);
  if (!limit.allowed) {
    return fail(429, `Moc pokusů za sebou. Počkej asi ${Math.ceil(limit.retryAfterSec / 60)} min a zkus to znovu.`, {
      'Retry-After': String(limit.retryAfterSec)
    });
  }

  const row = await env.DB.prepare('SELECT id, username, pw_hash, pw_salt, created_at FROM users WHERE username = ?1')
    .bind(name)
    .first<{ id: string; username: string; pw_hash: string; pw_salt: string; created_at: number }>();
  let ok = false;
  if (row) {
    ok = await verifyPassword(password, row.pw_hash, row.pw_salt);
  } else {
    dummy ??= hashPassword('dummy-password');
    const d = await dummy;
    await verifyPassword(password, d.hash, d.salt);
  }
  if (!row || !ok) return fail(401, GENERIC);

  await clearRateLimit(env.DB, key);
  const token = newToken();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?1').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)').bind(
      await hashToken(token),
      row.id,
      now + SESSION_DAYS * 24 * 3600 * 1000,
      now
    ),
    env.DB.prepare('UPDATE users SET last_login = ?1 WHERE id = ?2').bind(now, row.id)
  ]);
  return json({ user: { username: row.username, createdAt: row.created_at } }, 200, { 'Set-Cookie': sessionCookie(token) });
};

export const onRequest: Handler = methodNotAllowed('POST');
