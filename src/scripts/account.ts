/** Účet hráče: přihlášení, synchronizace postupu a záznam cvičení. Bez účtu aplikace funguje jako dřív. */
import { api, deriveKey, normalizeName, type User } from '../lib/account';
import { mergeProgress, type Progress } from '../lib/progressMerge.mjs';
import { KEYS, getBool, getItem, getJSON, getMastered, onStorageChange, removeItem, setBool, setItem, setJSON, setMastered } from '../lib/storage';
import { loadUserSongs, saveUserSongs } from '../lib/userSongs';
import type { Song } from '../lib/songs';

type P = Progress<Song>;
const SETTING_KEYS: string[] = [KEYS.skin, KEYS.timbre, KEYS.label, KEYS.mirror, KEYS.speed, KEYS.loop, KEYS.metronome];
const SYNC_KEYS: string[] = [...SETTING_KEYS, KEYS.mastered, KEYS.userSongs];
const PUSH_DELAY = 3000;
const PRACTICE_TICK = 5;
const PRACTICE_SEND = 60;

const oneOf = <T,>(v: T, allowed: readonly T[], d: T): T => (allowed.includes(v) ? v : d);

function readLocal(): P {
  return {
    v: 1,
    mastered: getMastered(),
    userSongs: loadUserSongs(),
    settings: {
      skin: oneOf(getItem(KEYS.skin, 'gaming'), ['gaming', 'minecraft', 'ozzy', 'astral'], 'gaming'),
      timbre: oneOf(getItem(KEYS.timbre, 'mallet'), ['mallet', 'finger'], 'mallet'),
      labelMode: oneOf(getItem(KEYS.label, 'numbers'), ['numbers', 'notes', 'both'], 'numbers'),
      mirrored: getBool(KEYS.mirror, false),
      speed: oneOf(Number(getItem(KEYS.speed, '1')), [0.5, 0.75, 1], 1),
      loop: getBool(KEYS.loop, true),
      metronome: getBool(KEYS.metronome, false)
    },
    settingsUpdatedAt: Number(getItem(KEYS.settingsAt, '0')) || 0
  };
}

const day = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export async function initAccount(opts: { isPractising: () => boolean }): Promise<void> {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const btn = el<HTMLButtonElement>('btn-account');
  const dialog = el<HTMLDialogElement>('account-dialog');
  if (!btn || !dialog || typeof dialog.showModal !== 'function' || !window.crypto?.subtle) return;

  let user: User | null = null;
  let applying = false;
  let timer = 0;
  let serverAt = 0;
  let running: Promise<void> | null = null;
  let again = false;
  let register = false;
  let practice = 0;

  const msg = (t = '') => { el('acc-msg').textContent = t; };
  const status = (t: string) => { el('acc-sync').textContent = t; };

  function render(): void {
    el('account-label').textContent = user ? user.username : 'Přihlásit';
    btn.setAttribute('aria-label', user ? `Účet hráče ${user.username}` : 'Přihlásit se k účtu');
    el('account-form').hidden = !!user;
    el('account-in').hidden = !user;
    el('acc-who').textContent = user?.username ?? '';
    el('acc-tab-login').setAttribute('aria-pressed', String(!register));
    el('acc-tab-register').setAttribute('aria-pressed', String(register));
    dialog.querySelectorAll<HTMLElement>('[data-register]').forEach((e) => { e.hidden = !register; });
    el('acc-submit').textContent = register ? 'Vytvořit účet' : 'Přihlásit';
    el<HTMLInputElement>('acc-pass').autocomplete = register ? 'new-password' : 'current-password';
  }

  function writeLocal(p: P): void {
    applying = true;
    setMastered(p.mastered);
    saveUserSongs(p.userSongs);
    setItem(KEYS.skin, p.settings.skin);
    setItem(KEYS.timbre, p.settings.timbre);
    setItem(KEYS.label, p.settings.labelMode);
    setBool(KEYS.mirror, p.settings.mirrored);
    setItem(KEYS.speed, String(p.settings.speed));
    setBool(KEYS.loop, p.settings.loop);
    setBool(KEYS.metronome, p.settings.metronome);
    setItem(KEYS.settingsAt, String(p.settingsUpdatedAt));
    applying = false;
  }

  /** Stáhne, sloučí a uloží. Vrací true, když se změnila místní data a stránku je třeba překreslit. */
  async function syncOnce(): Promise<boolean> {
    let changed = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const got = await api<{ data: P | null; updatedAt: number }>('progress');
      if (got.status === 401) { user = null; render(); throw new Error('Přihlášení vypršelo. Přihlas se znovu.'); }
      if (!got.ok) throw new Error(got.data.error || 'Uložení se nepovedlo.');
      serverAt = got.data.updatedAt;
      const local = readLocal();
      const merged = mergeProgress<Song>(getJSON<P | null>(KEYS.syncBase, null), local, got.data.data);
      if (JSON.stringify(merged) !== JSON.stringify(local)) {
        writeLocal(merged);
        changed = true;
      }
      if (JSON.stringify(merged) !== JSON.stringify(got.data.data)) {
        const put = await api<{ updatedAt: number; conflict?: boolean }>('progress', 'PUT', { data: merged, baseUpdatedAt: serverAt });
        if (put.status === 409) continue;
        if (!put.ok) throw new Error(put.data.error || 'Uložení se nepovedlo.');
        serverAt = put.data.updatedAt;
      }
      setJSON(KEYS.syncBase, merged);
      return changed;
    }
    throw new Error('Postup se právě mění i na jiném zařízení. Zkus to za chvíli.');
  }

  function sync(reload = false): Promise<void> {
    if (!user) return Promise.resolve();
    if (running) { again = true; return running; }
    status('Ukládám…');
    running = syncOnce()
      .then((changed) => {
        status(`Uloženo ${new Date().toLocaleTimeString('cs-CZ', { hour: 'numeric', minute: '2-digit' })}.`);
        if (changed && reload) location.reload();
      })
      .catch((e: Error) => { status(e.message); })
      .finally(() => {
        running = null;
        if (again) { again = false; schedule(); }
      });
    return running;
  }
  function schedule(): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void sync(), PUSH_DELAY);
  }

  async function sendPractice(): Promise<void> {
    if (!user || practice < 1) return;
    const seconds = Math.min(3600, practice);
    practice -= seconds;
    const r = await api('practice', 'POST', { seconds, day: day() });
    if (!r.ok) practice += seconds;
  }
  async function showPractice(): Promise<void> {
    const r = await api<{ days: { day: string; seconds: number }[] }>('practice?days=7');
    if (!r.ok) return;
    const from = day(new Date(Date.now() - 6 * 24 * 3600 * 1000));
    const total = r.data.days.filter((d) => d.day >= from).reduce((a, d) => a + d.seconds, 0) + practice;
    el('acc-practice').textContent = total < 60 ? 'Za posledních 7 dní zatím bez cvičení.' : `Za posledních 7 dní: ${Math.round(total / 60)} min hraní.`;
  }

  async function busy(form: HTMLFormElement, work: () => Promise<void>): Promise<void> {
    const b = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
    if (b.disabled) return;
    b.disabled = true;
    msg('Chvilku…');
    try { await work(); } finally { b.disabled = false; }
  }
  const val = (id: string) => el<HTMLInputElement>(id).value;
  const clear = (...ids: string[]) => ids.forEach((id) => { el<HTMLInputElement>(id).value = ''; });

  async function signedIn(u: User): Promise<void> {
    const previous = getItem(KEYS.syncUser, '');
    if (previous && previous !== u.username) {
      // V zařízení zůstal postup jiného hráče: ten je na serveru u jeho účtu, sem nepatří.
      applying = true;
      setMastered([]);
      saveUserSongs([]);
      setItem(KEYS.settingsAt, '0');
      applying = false;
      removeItem(KEYS.syncBase);
    }
    setItem(KEYS.syncUser, u.username);
    user = u;
    msg();
    render();
    await sync(true);
    void showPractice();
  }

  btn.addEventListener('click', () => {
    msg();
    render();
    dialog.showModal();
    if (user) void showPractice();
  });
  el('account-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  el('acc-tab-login').addEventListener('click', () => { register = false; msg(); render(); });
  el('acc-tab-register').addEventListener('click', () => { register = true; msg(); render(); });

  el<HTMLFormElement>('account-form').addEventListener('submit', (e) => {
    e.preventDefault();
    void busy(e.currentTarget as HTMLFormElement, async () => {
      const username = normalizeName(val('acc-name'));
      const password = val('acc-pass');
      if (!/^[a-z0-9_-]{3,20}$/.test(username)) return msg('Přezdívka má mít 3 až 20 znaků: písmena bez diakritiky, číslice, podtržítko nebo pomlčku.');
      if (password.length < 8) return msg('Heslo musí mít aspoň 8 znaků.');
      const body: Record<string, string> = { username, password: await deriveKey(username, password) };
      if (register) body.invite = val('acc-invite').trim();
      const r = await api<{ user: User }>(register ? 'register' : 'login', 'POST', body);
      if (!r.ok) return msg(r.data.error || 'Nepovedlo se to. Zkus to znovu.');
      clear('acc-pass', 'acc-invite');
      await signedIn(r.data.user);
    });
  });
  el('acc-sync-now').addEventListener('click', () => void sync(true));
  el('acc-logout').addEventListener('click', async () => {
    await sync();
    await sendPractice();
    const r = await api('logout', 'POST', {});
    if (!r.ok) return msg(r.data.error || 'Odhlášení se nepovedlo.');
    user = null;
    msg('Odhlášeno. Postup zůstává i v tomto zařízení.');
    render();
  });
  el<HTMLFormElement>('acc-pw-form').addEventListener('submit', (e) => {
    e.preventDefault();
    void busy(e.currentTarget as HTMLFormElement, async () => {
      if (!user) return;
      if (val('acc-pw-new').length < 8) return msg('Nové heslo musí mít aspoň 8 znaků.');
      const r = await api('change-password', 'POST', {
        currentPassword: await deriveKey(user.username, val('acc-pw-old')),
        newPassword: await deriveKey(user.username, val('acc-pw-new'))
      });
      clear('acc-pw-old', 'acc-pw-new');
      msg(r.ok ? 'Heslo je změněné. Ostatní zařízení se musí přihlásit znovu.' : r.data.error || 'Nepovedlo se to.');
    });
  });
  el<HTMLFormElement>('acc-del-form').addEventListener('submit', (e) => {
    e.preventDefault();
    void busy(e.currentTarget as HTMLFormElement, async () => {
      if (!user) return;
      const r = await api('account', 'DELETE', { password: await deriveKey(user.username, val('acc-del-pass')) });
      clear('acc-del-pass');
      if (!r.ok) return msg(r.data.error || 'Nepovedlo se to.');
      user = null;
      removeItem(KEYS.syncUser);
      removeItem(KEYS.syncBase);
      msg('Účet je smazaný.');
      render();
    });
  });

  onStorageChange((key) => {
    if (applying || !SYNC_KEYS.includes(key)) return;
    if (SETTING_KEYS.includes(key)) setItem(KEYS.settingsAt, String(Date.now()));
    if (user) schedule();
  });
  window.setInterval(() => {
    if (!user || !opts.isPractising()) return;
    practice += PRACTICE_TICK;
    if (practice >= PRACTICE_SEND) void sendPractice();
  }, PRACTICE_TICK * 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) void sendPractice(); });
  window.addEventListener('online', () => void sync());

  // Tlačítko se ukáže, jen když server účtů opravdu běží; jinak aplikace zůstává beze změny.
  const me = await api<{ user: User | null }>('me');
  if (!me.ok) return;
  btn.hidden = false;
  render();
  if (me.data.user) await signedIn(me.data.user);
}
