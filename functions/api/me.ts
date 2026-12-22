import { authenticate, json, methodNotAllowed } from '../_lib/http';
import type { Handler } from '../_lib/types';

/** Vždy 200 (nepřihlášený = user: null), aby konzole nehlásila chyby při každém načtení. */
export const onRequestGet: Handler = async (ctx) => {
  try {
    // Bez založených tabulek nemá smysl účty nabízet: klient podle 503 tlačítko vůbec neukáže.
    await ctx.env.DB.prepare('SELECT 1 AS x FROM users LIMIT 1').first();
  } catch {
    return json({ user: null, error: 'Účty zatím nejsou zapnuté.' }, 503);
  }
  const user = await authenticate(ctx);
  return json({ user: user ? { username: user.username, createdAt: user.createdAt } : null });
};

export const onRequest: Handler = methodNotAllowed('GET');
