import {
  REGISTER_LIMIT,
  SESSION_DAYS,
  hashPassword,
  hashToken,
  hitRateLimit,
  newToken,
  rateKey,
  sessionCookie,
  validateInviteCode,
  validatePassword,
  validateUsername
} from '../_lib/core';
import { clientIp, csrfGuard, fail, json, methodNotAllowed, readJson } from '../_lib/http';
import type { Handler } from '../_lib/types';

export const onRequestPost: Handler = async ({ request, env }) => {
  const bad = csrfGuard(request);
  if (bad) return bad;
  const now = Date.now();

  const limit = await hitRateLimit(env.DB, await rateKey('reg', clientIp(request)), REGISTER_LIMIT.max, REGISTER_LIMIT.windowMs, now);
  if (!limit.allowed) {
    return fail(429, 'Z tohohle zařízení bylo dnes moc registrací. Zkus to za chvíli znovu.', {
      'Retry-After': String(limit.retryAfterSec)
    });
  }

  const body = await readJson(request);
  if (!body.ok) return body.res;
  const u = validateUsername(body.body.username);
  if (!u.ok) return fail(400, u.error);
  const p = validatePassword(body.body.password);
  if (!p.ok) return fail(400, p.error);
  const inv = validateInviteCode(body.body.invite);
  if (!inv.ok) return fail(400, inv.error);

  const taken = await env.DB.prepare('SELECT 1 AS x FROM users WHERE username = ?1').bind(u.value).first();
  if (taken) return fail(409, 'Tuhle přezdívku už někdo má. Vymysli jinou.');

  // Pozvánka se spotřebuje atomicky: UPDATE uspěje jen tehdy, když ještě zbývá použití.
  const used = await env.DB.prepare('UPDATE invites SET uses_left = uses_left - 1 WHERE code = ?1 AND uses_left > 0')
    .bind(inv.value)
    .run();
  if (!used.meta || used.meta.changes !== 1) {
    return fail(400, 'Pozvánka není platná, nebo už byla použitá. Zeptej se, kdo ti ji dal.');
  }

  const id = crypto.randomUUID();
  const { hash, salt } = await hashPassword(p.value);
  try {
    await env.DB.prepare('INSERT INTO users (id, username, pw_hash, pw_salt, created_at, last_login) VALUES (?1, ?2, ?3, ?4, ?5, ?5)')
      .bind(id, u.value, hash, salt, now)
      .run();
  } catch (err) {
    // pozvánku vrátíme, ať se kvůli souběhu nebo chybě neztratí
    await env.DB.prepare('UPDATE invites SET uses_left = uses_left + 1 WHERE code = ?1').bind(inv.value).run();
    if (String(err).includes('UNIQUE')) return fail(409, 'Tuhle přezdívku už někdo má. Vymysli jinou.');
    return fail(500, 'Účet se nepodařilo vytvořit. Zkus to prosím za chvíli.');
  }

  const token = newToken();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(await hashToken(token), id, now + SESSION_DAYS * 24 * 3600 * 1000, now)
    .run();
  return json({ user: { username: u.value, createdAt: now } }, 201, { 'Set-Cookie': sessionCookie(token) });
};

export const onRequest: Handler = methodNotAllowed('POST');
