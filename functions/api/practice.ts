import { validatePractice } from '../_lib/core';
import { authenticate, csrfGuard, fail, json, methodNotAllowed, notLoggedIn, readJson } from '../_lib/http';
import type { Handler } from '../_lib/types';

const DAY_SECONDS_CAP = 24 * 3600;

export const onRequestPost: Handler = async (ctx) => {
  const bad = csrfGuard(ctx.request);
  if (bad) return bad;
  const user = await authenticate(ctx);
  if (!user) return notLoggedIn();
  const body = await readJson(ctx.request);
  if (!body.ok) return body.res;
  const checked = validatePractice(body.body, Date.now());
  if (!checked.ok) return fail(400, checked.error);
  const { seconds, day } = checked.value;
  await ctx.env.DB.prepare(
    `INSERT INTO practice_log (user_id, day, seconds) VALUES (?1, ?2, ?3)
     ON CONFLICT(user_id, day) DO UPDATE SET seconds = MIN(?4, seconds + excluded.seconds)`
  )
    .bind(user.id, day, seconds, DAY_SECONDS_CAP)
    .run();
  return json({ ok: true });
};

/** GET ?days=14 – posledních N dní (nejvýš 60). */
export const onRequestGet: Handler = async (ctx) => {
  const user = await authenticate(ctx);
  if (!user) return notLoggedIn();
  const n = Math.min(60, Math.max(1, Math.floor(Number(new URL(ctx.request.url).searchParams.get('days')) || 14)));
  const since = new Date(Date.now() - (n + 1) * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const rows = await ctx.env.DB.prepare('SELECT day, seconds FROM practice_log WHERE user_id = ?1 AND day >= ?2 ORDER BY day')
    .bind(user.id, since)
    .all<{ day: string; seconds: number }>();
  return json({ days: rows.results ?? [] });
};

export const onRequest: Handler = methodNotAllowed('GET, POST');
