import { PASSWORD_LIMIT, hashPassword, hitRateLimit, rateKey, validatePassword, verifyPassword } from '../_lib/core';
import { authenticate, csrfGuard, fail, json, methodNotAllowed, notLoggedIn, readJson } from '../_lib/http';
import type { Handler } from '../_lib/types';

export const onRequestPost: Handler = async (ctx) => {
  const bad = csrfGuard(ctx.request);
  if (bad) return bad;
  const user = await authenticate(ctx);
  if (!user) return notLoggedIn();
  const body = await readJson(ctx.request);
  if (!body.ok) return body.res;
  const { currentPassword } = body.body;
  const next = validatePassword(body.body.newPassword);
  if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 128) {
    return fail(400, 'Zadej své současné heslo.');
  }
  if (!next.ok) return fail(400, next.error);

  const limit = await hitRateLimit(ctx.env.DB, await rateKey('pw', user.id), PASSWORD_LIMIT.max, PASSWORD_LIMIT.windowMs, Date.now());
  if (!limit.allowed) {
    return fail(429, 'Moc pokusů za sebou. Chvíli počkej a zkus to znovu.', { 'Retry-After': String(limit.retryAfterSec) });
  }
  const row = await ctx.env.DB.prepare('SELECT pw_hash, pw_salt FROM users WHERE id = ?1')
    .bind(user.id)
    .first<{ pw_hash: string; pw_salt: string }>();
  if (!row || !(await verifyPassword(currentPassword, row.pw_hash, row.pw_salt))) {
    return fail(401, 'Současné heslo nesedí.');
  }
  const { hash, salt } = await hashPassword(next.value);
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('UPDATE users SET pw_hash = ?1, pw_salt = ?2 WHERE id = ?3').bind(hash, salt, user.id),
    // ostatní zařízení se musí přihlásit znovu
    ctx.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1 AND token_hash != ?2').bind(user.id, user.tokenHash)
  ]);
  return json({ ok: true });
};

export const onRequest: Handler = methodNotAllowed('POST');
