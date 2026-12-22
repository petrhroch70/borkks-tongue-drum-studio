import { PASSWORD_LIMIT, clearSessionCookie, hitRateLimit, rateKey, verifyPassword } from '../_lib/core';
import { authenticate, csrfGuard, fail, json, methodNotAllowed, notLoggedIn, readJson } from '../_lib/http';
import type { Handler } from '../_lib/types';

/** DELETE { password } – smaže účet a všechna data uživatele. */
export const onRequestDelete: Handler = async (ctx) => {
  const bad = csrfGuard(ctx.request);
  if (bad) return bad;
  const user = await authenticate(ctx);
  if (!user) return notLoggedIn();
  const body = await readJson(ctx.request);
  if (!body.ok) return body.res;
  const { password } = body.body;
  if (typeof password !== 'string' || !password || password.length > 128) return fail(400, 'Zadej své heslo.');

  const limit = await hitRateLimit(ctx.env.DB, await rateKey('pw', user.id), PASSWORD_LIMIT.max, PASSWORD_LIMIT.windowMs, Date.now());
  if (!limit.allowed) {
    return fail(429, 'Moc pokusů za sebou. Chvíli počkej a zkus to znovu.', { 'Retry-After': String(limit.retryAfterSec) });
  }
  const row = await ctx.env.DB.prepare('SELECT pw_hash, pw_salt FROM users WHERE id = ?1')
    .bind(user.id)
    .first<{ pw_hash: string; pw_salt: string }>();
  if (!row || !(await verifyPassword(password, row.pw_hash, row.pw_salt))) return fail(401, 'Heslo nesedí, účet zůstává.');

  await ctx.env.DB.batch([
    ctx.env.DB.prepare('DELETE FROM progress WHERE user_id = ?1').bind(user.id),
    ctx.env.DB.prepare('DELETE FROM practice_log WHERE user_id = ?1').bind(user.id),
    ctx.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(user.id),
    ctx.env.DB.prepare('DELETE FROM rate_limits WHERE key = ?1').bind(await rateKey('pw', user.id)),
    ctx.env.DB.prepare('DELETE FROM users WHERE id = ?1').bind(user.id)
  ]);
  return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
};

export const onRequest: Handler = methodNotAllowed('DELETE');
