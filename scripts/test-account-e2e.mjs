/**
 * Testy serveru účtů (functions/) proti databázi SQLite v paměti. Nic se nikam nepřipojuje.
 * Spuštění: npm run test:ucty (Node 22.5+, esbuild je součástí Astra)
 */
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';

const names = ['register', 'login', 'logout', 'me', 'progress', 'practice', 'change-password', 'account'];
const dir = mkdtempSync(join(tmpdir(), 'td-ucty-'));
await build({ entryPoints: names.map((n) => `functions/api/${n}.ts`), bundle: true, format: 'esm', platform: 'neutral', outdir: dir, outExtension: { '.js': '.mjs' } });
const routes = {};
for (const n of names) routes[n] = await import(pathToFileURL(join(dir, `${n}.mjs`)).href);
rmSync(dir, { recursive: true });

const sql = new DatabaseSync(':memory:');
sql.exec(readFileSync('migrations/0001_ucty.sql', 'utf8'));
sql.exec("INSERT INTO invites (code, uses_left) VALUES ('buben-1', 1), ('buben-2', 1)");
const prepare = (text, args = []) => {
  const params = Object.fromEntries(args.map((v, i) => [`?${i + 1}`, v]));
  const st = sql.prepare(text);
  return {
    bind: (...a) => prepare(text, a),
    first: async () => st.get(params) ?? null,
    all: async () => ({ success: true, results: st.all(params) }),
    run: async () => ({ success: true, meta: { changes: Number(st.run(params).changes) } })
  };
};
const env = { DB: { prepare, batch: async (l) => { const out = []; for (const s of l) out.push(await s.run()); return out; } } };

async function call(name, method = 'GET', body, cookie = '', headers = {}) {
  const [route, query = ''] = name.split('?');
  const request = new Request(`https://tonguedrum.test/api/${route}?${query}`, {
    method,
    headers: { 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json', Cookie: cookie, 'CF-Connecting-IP': '10.0.0.1', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const fn = `onRequest${method[0]}${method.slice(1).toLowerCase()}`;
  const res = await (routes[route][fn] || routes[route].onRequest)({ request, env });
  return { status: res.status, data: await res.json(), cookie: (res.headers.get('Set-Cookie') || '').split(';')[0], raw: res.headers.get('Set-Cookie') || '' };
}
const key = (c) => c.repeat(43);
const progress = (mastered) => ({ v: 1, mastered, userSongs: [], settings: { skin: 'gaming', timbre: 'mallet', labelMode: 'numbers', mirrored: false, speed: 1, loop: true, metronome: false }, settingsUpdatedAt: 0 });
let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log(`  ok  ${name}`); };
let a = '';

await t('registrace chce platnou pozvánku a odvozený klíč, ne heslo', async () => {
  assert.equal((await call('register', 'POST', { username: 'berta', password: key('a'), invite: 'neni' })).status, 400);
  assert.equal((await call('register', 'POST', { username: 'berta', password: 'tajneheslo', invite: 'buben-1' })).status, 400);
  const r = await call('register', 'POST', { username: 'Berta', password: key('a'), invite: 'buben-1' });
  assert.equal(r.status, 201);
  assert.match(r.raw, /HttpOnly; Secure; SameSite=Lax/);
  a = r.cookie;
  assert.equal((await call('me', 'GET', undefined, a)).data.user.username, 'berta');
});
await t('pozvánka platí jednou a obsazené jméno ji nespotřebuje', async () => {
  assert.equal((await call('register', 'POST', { username: 'jiny', password: key('b'), invite: 'buben-1' })).status, 400);
  assert.equal((await call('register', 'POST', { username: 'berta', password: key('b'), invite: 'buben-2' })).status, 409);
  assert.equal(sql.prepare("SELECT uses_left AS u FROM invites WHERE code = 'buben-2'").get().u, 1);
});
await t('v databázi není heslo ani token v čitelné podobě', () => {
  const u = sql.prepare('SELECT * FROM users').get();
  assert.ok(!JSON.stringify(u).includes(key('a')));
  assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM sessions').all()).includes(a.split('=')[1]));
});
await t('postup: uložení, konflikt verzí, odmítnutí neplatných dat a cizího původu', async () => {
  const one = await call('progress', 'PUT', { data: progress(['oda-na-radost']), baseUpdatedAt: 0 }, a);
  assert.equal(one.status, 200);
  assert.deepEqual((await call('progress', 'GET', undefined, a)).data.data.mastered, ['oda-na-radost']);
  const old = await call('progress', 'PUT', { data: progress([]), baseUpdatedAt: 0 }, a);
  assert.equal(old.status, 409);
  assert.deepEqual(old.data.data.mastered, ['oda-na-radost']);
  assert.equal((await call('progress', 'PUT', { data: { v: 1 } }, a)).status, 400);
  assert.equal((await call('progress', 'PUT', { data: progress([]) }, a, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await call('progress')).status, 401);
});
await t('cvičení se sčítá po dnech', async () => {
  const day = new Date().toISOString().slice(0, 10);
  await call('practice', 'POST', { seconds: 60, day }, a);
  await call('practice', 'POST', { seconds: 30, day }, a);
  assert.deepEqual((await call('practice?days=7', 'GET', undefined, a)).data.days, [{ day, seconds: 90 }]);
  assert.equal((await call('practice', 'POST', { seconds: 60, day: '2020-01-01' }, a)).status, 400);
});
await t('změna hesla odhlásí ostatní zařízení', async () => {
  const b = await call('login', 'POST', { username: 'berta', password: key('a') });
  assert.equal(b.status, 200);
  assert.equal((await call('change-password', 'POST', { currentPassword: key('x'), newPassword: key('c') }, a)).status, 401);
  assert.equal((await call('change-password', 'POST', { currentPassword: key('a'), newPassword: key('c') }, a)).status, 200);
  assert.equal((await call('me', 'GET', undefined, b.cookie)).data.user, null);
  assert.equal((await call('me', 'GET', undefined, a)).data.user.username, 'berta');
});
await t('hádání hesla se po deseti pokusech zastaví', async () => {
  let last;
  for (let i = 0; i < 11; i++) last = await call('login', 'POST', { username: 'berta', password: key('z') });
  assert.equal(last.status, 429);
});
await t('bez databázových tabulek se účty nenabízejí (503)', async () => {
  const request = new Request('https://tonguedrum.test/api/me');
  const env0 = { DB: { prepare: () => ({ first: async () => { throw new Error('no such table'); } }) } };
  assert.equal((await routes.me.onRequestGet({ request, env: env0 })).status, 503);
});
await t('smazání účtu odstraní všechna data', async () => {
  assert.equal((await call('account', 'DELETE', { password: key('c') }, a)).status, 200);
  for (const table of ['users', 'sessions', 'progress', 'practice_log']) assert.equal(sql.prepare(`SELECT count(*) AS c FROM ${table}`).get().c, 0, table);
});
console.log(`Server účtů: ${n} testů prošlo.`);
