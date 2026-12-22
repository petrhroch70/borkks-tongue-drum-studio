import { SESSION_COOKIE, clearSessionCookie, hashToken, parseCookies } from '../_lib/core';
import { csrfGuard, json, methodNotAllowed } from '../_lib/http';
import type { Handler } from '../_lib/types';

export const onRequestPost: Handler = async ({ request, env }) => {
  const bad = csrfGuard(request);
  if (bad) return bad;
  const token = parseCookies(request.headers.get('Cookie'))[SESSION_COOKIE];
  if (token && token.length <= 100) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await hashToken(token)).run();
  }
  return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
};

export const onRequest: Handler = methodNotAllowed('POST');
