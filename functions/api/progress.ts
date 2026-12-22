import { MAX_PROGRESS_BYTES, validateProgress } from '../_lib/core';
import { authenticate, csrfGuard, fail, json, methodNotAllowed, notLoggedIn, readJson } from '../_lib/http';
import type { Ctx, Handler } from '../_lib/types';

async function current(ctx: Ctx, userId: string): Promise<{ data: unknown; updatedAt: number }> {
  const row = await ctx.env.DB.prepare('SELECT data, updated_at FROM progress WHERE user_id = ?1')
    .bind(userId)
    .first<{ data: string; updated_at: number }>();
  if (!row) return { data: null, updatedAt: 0 };
  try {
    return { data: JSON.parse(row.data), updatedAt: row.updated_at };
  } catch {
    return { data: null, updatedAt: row.updated_at };
  }
}

export const onRequestGet: Handler = async (ctx) => {
  const user = await authenticate(ctx);
  if (!user) return notLoggedIn();
  return json(await current(ctx, user.id));
};

/**
 * PUT { data, baseUpdatedAt? }. Poslední zápis vyhrává podle času serveru; když je na serveru
 * novější verze, než ze které klient vychází (baseUpdatedAt), vrátí se 409 se serverovou
 * verzí a klient ji sloučí a pošle znovu.
 */
export const onRequestPut: Handler = async (ctx) => {
  const bad = csrfGuard(ctx.request);
  if (bad) return bad;
  const user = await authenticate(ctx);
  if (!user) return notLoggedIn();
  const body = await readJson(ctx.request, MAX_PROGRESS_BYTES);
  if (!body.ok) return body.res;
  const checked = validateProgress(body.body.data);
  if (!checked.ok) return fail(400, checked.error);
  const base = body.body.baseUpdatedAt;
  if (base !== undefined && (typeof base !== 'number' || !isFinite(base))) return fail(400, 'Neplatný základ verze.');
  const text = JSON.stringify(checked.value);
  if (new TextEncoder().encode(text).length > MAX_PROGRESS_BYTES) return fail(413, 'Postup je příliš velký.');

  const prev = await ctx.env.DB.prepare('SELECT updated_at FROM progress WHERE user_id = ?1')
    .bind(user.id)
    .first<{ updated_at: number }>();
  const prevAt = prev?.updated_at ?? 0;
  const updatedAt = Math.max(Date.now(), prevAt + 1);
  const res = await ctx.env.DB.prepare(
    `INSERT INTO progress (user_id, data, updated_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
     WHERE progress.updated_at <= ?4`
  )
    .bind(user.id, text, updatedAt, base === undefined ? Number.MAX_SAFE_INTEGER : base)
    .run();
  if (!res.meta || res.meta.changes !== 1) {
    return json({ error: 'Na serveru je novější postup.', conflict: true, ...(await current(ctx, user.id)) }, 409);
  }
  return json({ ok: true, updatedAt });
};

export const onRequest: Handler = methodNotAllowed('GET, PUT');
