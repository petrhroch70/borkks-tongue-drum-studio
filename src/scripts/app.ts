/**
 * Zapojení DOM na znovupoužitelné moduly v src/lib (audio, pitch, player, storage).
 * Žádná herní logika tu není – jen vykreslení a události.
 */
import { SHAMANN_15_TONGUES, TONGUE_BY_TOKEN, handFor, type Hand } from '../lib/drumConfig';
import { ensureAudio, getAudioContext, playDrumNote, playMetronomeClick, type Timbre } from '../lib/audio';
import { MicPitchListener } from '../lib/pitch';
import { Player, type StepInfo } from '../lib/player';
import { KEYS, getBool, getItem, getMastered, setBool, setItem, setMastered } from '../lib/storage';
import { SKIN_IDS, type SkinId } from '../lib/config';
import { CATEGORY_LABELS } from '../lib/categories';
import { formatTime, typo } from '../lib/typo';
import type { Song } from '../lib/songs';
import { bpmLabel, statusNote } from '../lib/songMeta';
import { flashTongue as flashIn, findNode as findIn } from './drumDom';
import { initRecorder, type RecorderApi } from './recorder';
import { initAccount } from './account';

type Mode = 'conductor' | 'mic' | 'unison' | 'travel';
type Tab = 'trainer' | 'catalog' | 'textbook' | 'recorder';
type LabelMode = 'numbers' | 'notes' | 'both';

interface AppData {
  songs: Song[];
  warmups: Record<string, Song>;
  initialSlug: string | null;
  base: string;
}

const MODE_INFO: Record<Mode, string> = {
  conductor: 'Vizuální dirigent (výchozí): po 4dobém odpočtu ukazuje tóny a L/P paličku pro reálný buben bez syntezátoru.',
  mic: 'Naslouchá mikrofonem skutečnému bubnu (E3–E5, 440 Hz) a posouvá skladbu po zahrání správného jazyku.',
  unison: 'Přehrává realistický kovový syntezátor pro poslech melodie nebo společné hraní v unisonu.',
  travel: 'Záložní režim na cesty bez bubnu: klepáním přímo na jazyky na displeji hraješ krok za krokem.'
};

const TAB_HASH: Record<Tab, string> = { trainer: '', catalog: '#katalog', textbook: '#ucebnice', recorder: '#moje' };

function tabFromHash(h: string): Tab {
  return h === '#katalog' ? 'catalog' : h === '#ucebnice' ? 'textbook' : h === '#moje' ? 'recorder' : 'trainer';
}

function init(): void {
  const dataEl = document.getElementById('app-data');
  if (!dataEl || !dataEl.textContent) return;
  let data: AppData;
  try {
    data = JSON.parse(dataEl.textContent) as AppData;
  } catch {
    return;
  }

  // ---------- pomocníci ----------
  const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
    const e = document.getElementById(id);
    if (!e) throw new Error(`Chybí prvek #${id}`);
    return e as T;
  };
  const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T[] =>
    Array.from(root.querySelectorAll<T>(sel));

  const builtinSongs = data.songs;
  const builtinSlugs = new Set<string>(builtinSongs.map((s) => s.slug));
  /** Vestavěné + uživatelské skladby (uživatelské jsou na konci). */
  let songs: Song[] = [...builtinSongs];
  let songsBySlug = new Map<string, Song>(songs.map((s) => [s.slug, s]));
  const isWarmup = (s: Song) => s.slug.startsWith('warmup-');
  const isUser = (s: Song) => !builtinSlugs.has(s.slug) && !isWarmup(s);
  const base = data.base || '/';
  // Uživatelské skladby nemají statickou stránku, proto zůstávají na adrese aplikace.
  const songPath = (slug: string) => (builtinSlugs.has(slug) ? `${base}skladba/${slug}/` : base);
  let recorder: RecorderApi | null = null;

  // ---------- stav ----------
  const storedSkin = getItem(KEYS.skin, 'gaming');
  const storedTimbre = getItem(KEYS.timbre, 'mallet');
  const storedLabel = getItem(KEYS.label, 'numbers');
  const storedMode = getItem(KEYS.mode, 'conductor');
  const storedSpeed = Number(getItem(KEYS.speed, '1'));

  const state = {
    tab: 'trainer' as Tab,
    skin: ((SKIN_IDS as readonly string[]).includes(storedSkin) ? storedSkin : 'gaming') as SkinId,
    timbre: (storedTimbre === 'finger' ? 'finger' : 'mallet') as Timbre,
    labelMode: (['numbers', 'notes', 'both'].includes(storedLabel) ? storedLabel : 'numbers') as LabelMode,
    mirrored: getBool(KEYS.mirror, false),
    loop: getBool(KEYS.loop, true),
    metronome: getBool(KEYS.metronome, false),
    cat: 'all',
    diff: 'all',
    mode: (['conductor', 'mic', 'unison', 'travel'].includes(storedMode) ? storedMode : 'conductor') as Mode,
    speed: [0.5, 0.75, 1].includes(storedSpeed) ? storedSpeed : 1,
    song: builtinSongs[0],
    shownIdx: -1,
    urlPath: location.pathname,
    beatRaf: null as number | null
  };

  const isStepMode = () => state.mode === 'mic' || state.mode === 'travel';
  const hand = (token: string): Hand => handFor(token, state.mirrored);

  // ---------- přehrávač ----------
  const player = new Player({
    onCountIn(n) {
      const mask = $('countin-mask');
      if (n === null) {
        mask.classList.add('hidden');
        setCue(null);
        return;
      }
      if (n === 4) {
        const first = player.notes[player.idx];
        if (first) {
          updateSequenceUI(player.idx);
          setCue(first.note);
        }
      }
      mask.classList.remove('hidden');
      $('countin-digit').textContent = String(n);
      playMetronomeClick(n === 4);
    },
    onStep: handleStep,
    onFinish() {
      stopBeatBar();
      setCue(null);
      state.shownIdx = -1;
      updateSequenceUI(-1);
      setStage('Hotovo! Klepni na Spustit pro další opakování.');
      announce('Hotovo! Klepni na Spustit pro další opakování.');
    },
    onStateChange: updatePlayButton
  });
  player.loop = state.loop;
  player.speed = state.speed;

  // Čtečka hlásí jen začátek, konec a pauzu automatického přehrávání; hlášky z kroků
  // (každý tón) jdou jen do vizuálního pole, ne do živé oblasti.
  const isAutoPlaying = (): boolean => player.busy && !isStepMode();
  const announce = (text: string): void => {
    $('stage-live').textContent = typo(text);
  };
  const setStage = (text: string): void => {
    $('stage-msg').textContent = typo(text);
    if (!isAutoPlaying()) announce(text);
  };

  // ---------- zámek obrazovky (Screen Wake Lock) ----------
  // Displej stojí vedle bubnu a nikdo na něj nesahá – bez zámku by za chvíli zhasl.
  let wakeLock: WakeLockSentinel | null = null;
  let wakePending = false;
  function syncWakeLock(): void {
    const want = (player.busy || mic.active) && !document.hidden;
    if (!want) {
      if (wakeLock) {
        void wakeLock.release().catch(() => {});
        wakeLock = null;
      }
      return;
    }
    if (wakeLock || wakePending || !('wakeLock' in navigator)) return;
    wakePending = true;
    navigator.wakeLock
      .request('screen')
      .then((l) => {
        wakePending = false;
        if (!((player.busy || mic.active) && !document.hidden)) {
          void l.release().catch(() => {});
          return;
        }
        wakeLock = l;
        l.addEventListener('release', () => {
          if (wakeLock === l) wakeLock = null;
        });
      })
      .catch(() => {
        wakePending = false; // nepodporováno nebo zamítnuto (např. šetření baterie) – nevadí
      });
  }

  // ---------- mikrofon ----------
  const tongueList = SHAMANN_15_TONGUES.map((t) => ({ token: t.token, czNote: t.czNote, freq: t.freq }));
  let lastHitAt = 0;
  const mic = new MicPitchListener({
    getContext: getAudioContext,
    tongues: tongueList,
    getExpected: () => (state.mode === 'mic' ? player.expected?.note : undefined),
    onLevel(level) {
      const pct = Math.round(Math.min(1, level) * 100);
      $('mic-bar-fill').style.width = `${pct}%`;
      $('mic-meter').setAttribute('aria-valuenow', String(pct));
    },
    onHeard(match) {
      const status = $('mic-status');
      status.textContent = 'Slyším tón: ';
      const b = document.createElement('b');
      b.textContent = `${match.tongue.token} (${match.tongue.czNote})`;
      status.appendChild(b);
    },
    onHit(match) {
      flashTongue(match.tongue.token, 260);
      if (state.mode !== 'mic' || state.tab !== 'trainer') return;
      const expected = player.expected;
      const now = performance.now();
      if (expected && match.tongue.token === expected.note && now - lastHitAt > 320) {
        lastHitAt = now;
        advanceStepMode();
      }
    }
  });

  function updateMicButton(): void {
    $('btn-mic-toggle').textContent = mic.active ? 'Vypnout mikrofon' : 'Zapnout mikrofon';
    syncWakeLock();
  }

  function stopMic(message?: string): void {
    const was = mic.active;
    mic.stop();
    updateMicButton();
    $('mic-bar-fill').style.width = '0%';
    if (message) $('mic-status').textContent = message;
    else if (was) $('mic-status').textContent = 'Mikrofon vypnut';
  }

  async function startMic(): Promise<void> {
    if (mic.active) return;
    const status = $('mic-status');
    status.textContent = 'Čekám na povolení mikrofonu…';
    ensureAudio();
    const result = await mic.start();
    updateMicButton();
    switch (result) {
      case 'ok':
        status.textContent = 'Naslouchám bubnu – udeř paličkou na zvýrazněný jazýček…';
        break;
      case 'unsupported':
        status.textContent =
          'Mikrofon není v tomto prohlížeči dostupný (potřebuje https) – použij tlačítko „Další tón“ nebo mezerník.';
        break;
      case 'denied':
        status.textContent = 'Přístup k mikrofonu nebyl povolen – postupuj tlačítkem „Další tón“ nebo mezerníkem.';
        break;
      default:
        status.textContent = 'Zvukový engine prohlížeče se nepodařilo spustit – použij tlačítko „Další tón“.';
    }
    // uživatel mezitím mohl opustit režim
    if (mic.active && (state.mode !== 'mic' || state.tab !== 'trainer')) stopMic();
  }

  // ---------- skiny ----------
  function applySkin(id: SkinId): void {
    state.skin = id;
    setItem(KEYS.skin, id);
    document.documentElement.setAttribute('data-skin', id);
    $$('.skin-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.skinBtn === id)));
  }

  // ---------- bubnu ----------
  // Trenažérový buben; druhý buben (editor skladeb) obsluhuje recorder.ts.
  const trainerSvg = $('shamann-svg');
  const flashTongue = (token: string, ms = 420): void => flashIn(trainerSvg, token, ms);

  function setCue(token: string | null): void {
    $$('.tongue-node.is-cue').forEach((n) => n.classList.remove('is-cue'));
    if (token) findIn(trainerSvg, token)?.classList.add('is-cue');
  }

  function hitTongueSynth(token: string, ms = 420): void {
    const spec = (TONGUE_BY_TOKEN as Record<string, (typeof SHAMANN_15_TONGUES)[number] | undefined>)[token];
    if (!spec) return;
    playDrumNote(spec.freq, state.timbre);
    flashTongue(token, ms);
  }

  function renderLabels(): void {
    $$<SVGGElement>('.tongue-node').forEach((node) => {
      const spec = (TONGUE_BY_TOKEN as Record<string, (typeof SHAMANN_15_TONGUES)[number] | undefined>)[
        node.getAttribute('data-token') || ''
      ];
      if (!spec) return;
      const main = node.querySelector('.t-main');
      const sub = node.querySelector('.t-sub');
      if (!main || !sub) return;
      if (state.labelMode === 'numbers') {
        main.textContent = spec.token;
        sub.textContent = '';
      } else if (state.labelMode === 'notes') {
        main.textContent = spec.czNote;
        sub.textContent = '';
      } else {
        main.textContent = spec.token;
        sub.textContent = spec.czNote;
      }
    });
    $$('.label-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.label === state.labelMode)));
  }

  function renderTimbre(): void {
    $$('.timbre-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.timbre === state.timbre)));
  }

  function renderMirror(): void {
    const btn = $('btn-mirror');
    btn.classList.toggle('is-on', state.mirrored);
    btn.setAttribute('aria-pressed', String(state.mirrored));

    $$<SVGGElement>('.tongue-node[data-angle]').forEach((node) => {
      const orig = Number(node.getAttribute('data-angle') || '0');
      const ang = state.mirrored ? -orig : orig;
      const rad = ((ang - 90) * Math.PI) / 180;
      const r = 152;
      const cx = (250 + r * Math.cos(rad)).toFixed(1);
      const cy = (250 + r * Math.sin(rad)).toFixed(1);
      node.setAttribute('data-cx', cx);
      node.setAttribute('data-cy', cy);
      node.setAttribute('transform', `translate(${cx}, ${cy})`);
      node.querySelector('.tongue-rotator')?.setAttribute('transform', `rotate(${ang})`);
    });

    rebuildNoteStrip();
    updateSequenceUI(player.busy || isStepMode() ? state.shownIdx : -1);
    recorder?.refresh();
  }

  // ---------- HUD a notový pás ----------
  function renderHandPill(el: HTMLElement, h: Hand): void {
    el.classList.remove('hp-l', 'hp-p', 'hp-s');
    if (h === 'L') {
      el.classList.add('hp-l');
      el.textContent = 'L palička';
    } else if (h === 'P') {
      el.classList.add('hp-p');
      el.textContent = 'P palička';
    } else {
      el.classList.add('hp-s');
      el.textContent = 'Střed';
    }
  }

  function czOf(token: string): string {
    const spec = (TONGUE_BY_TOKEN as Record<string, (typeof SHAMANN_15_TONGUES)[number] | undefined>)[token];
    return spec ? spec.czNote : '';
  }

  function scrollStrip(strip: HTMLElement, chip: HTMLElement): void {
    // Posouvá výhradně pás (scrollLeft) – nikdy ne celou stránku.
    if (strip.scrollWidth <= strip.clientWidth) return;
    const s = strip.getBoundingClientRect();
    const c = chip.getBoundingClientRect();
    const target = strip.scrollLeft + (c.left - s.left) - strip.clientWidth / 2 + c.width / 2;
    strip.scrollLeft = Math.max(0, target);
  }

  function updateSequenceUI(activeIdx: number): void {
    const notes = state.song.notes;
    const total = notes.length;
    state.shownIdx = activeIdx;

    $('step-counter').textContent = `${activeIdx >= 0 ? Math.min(activeIdx + 1, total) : 0} / ${total}`;

    const cur = activeIdx >= 0 && activeIdx < total ? notes[activeIdx] : notes[0];
    const nxt =
      activeIdx >= 0 && activeIdx + 1 < total ? notes[activeIdx + 1] : activeIdx < 0 && notes[1] ? notes[1] : null;

    if (cur) {
      $('hud-now').textContent = cur.note;
      $('hud-now-sub').textContent = czOf(cur.note);
      renderHandPill($('hud-hand'), hand(cur.note));
    }
    if (nxt) {
      $('hud-next').textContent = nxt.note;
      $('hud-next-sub').textContent = czOf(nxt.note);
      renderHandPill($('hud-next-hand'), hand(nxt.note));
    } else {
      $('hud-next').textContent = state.loop ? notes[0].note : 'Konec';
      $('hud-next-sub').textContent = state.loop ? 'Smyčka' : '';
      if (state.loop) renderHandPill($('hud-next-hand'), hand(notes[0].note));
    }

    const strip = $('note-strip');
    strip.querySelectorAll<HTMLElement>('.note-chip').forEach((chip, i) => {
      const isCur = i === activeIdx;
      chip.classList.toggle('is-current', isCur);
      chip.classList.toggle('is-done', activeIdx >= 0 && i < activeIdx);
      if (isCur) {
        chip.setAttribute('aria-current', 'true');
        scrollStrip(strip, chip);
      } else {
        chip.removeAttribute('aria-current');
      }
    });
  }

  function rebuildNoteStrip(): void {
    const strip = $('note-strip');
    strip.replaceChildren();
    state.song.notes.forEach((n, idx) => {
      const h = hand(n.note);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'note-chip';
      chip.setAttribute('aria-label', `Tón ${n.note}, ${h === 'Střed' ? 'střed' : `${h} palička`}`);

      const hs = document.createElement('span');
      hs.className = `chip-h ${h === 'L' ? 'h-l' : h === 'P' ? 'h-p' : 'h-s'}`;
      hs.textContent = h;
      const ns = document.createElement('span');
      ns.className = 'chip-n';
      ns.textContent = n.note;
      const ds = document.createElement('span');
      ds.className = 'chip-d';
      ds.textContent = `${String(n.duration).replace('.', ',')} d`;
      chip.append(hs, ns, ds);

      chip.addEventListener('click', () => {
        hitTongueSynth(n.note, 420);
        if (isStepMode()) {
          enterStepMode(idx);
        } else {
          player.idx = idx;
          updateSequenceUI(idx);
        }
      });
      strip.appendChild(chip);
    });
  }

  // ---------- přehrávání ----------
  function stopBeatBar(): void {
    if (state.beatRaf !== null) {
      cancelAnimationFrame(state.beatRaf);
      state.beatRaf = null;
    }
    $('beat-fill').style.width = '0%';
  }

  function animateBeatBar(durationMs: number): void {
    if (state.beatRaf !== null) cancelAnimationFrame(state.beatRaf);
    const fill = $('beat-fill');
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / Math.max(1, durationMs));
      fill.style.width = `${Math.round((1 - p) * 100)}%`;
      state.beatRaf = p < 1 && player.playing ? requestAnimationFrame(step) : null;
    };
    fill.style.width = '100%';
    state.beatRaf = requestAnimationFrame(step);
  }

  function handleStep(info: StepInfo): void {
    updateSequenceUI(info.idx);
    animateBeatBar(info.durationMs);
    const h = hand(info.note);
    setStage(`Udeř ${info.note} (${h === 'Střed' ? 'střed bubnu' : `${h} palička`})`);
    if (state.mode === 'unison') {
      hitTongueSynth(info.note, Math.min(650, info.durationMs * 0.85));
    } else {
      if (state.metronome) playMetronomeClick(info.accent);
      flashTongue(info.note, Math.min(720, info.durationMs * 0.88));
    }
  }

  function updatePlayButton(): void {
    $('btn-play').textContent = player.busy ? '❚❚ Pauza' : '▶ Spustit';
    syncWakeLock();
  }

  function stopPlayback(): void {
    player.stop();
    stopBeatBar();
    $('countin-mask').classList.add('hidden');
    setCue(null);
    updatePlayButton();
  }

  const READY_MSG = 'Postav displej vedle bubnu, vezmi paličky a stiskni Spustit.';

  function stepMessage(prefix: string, token: string): string {
    const h = hand(token);
    return `${prefix} ${token} (${h === 'Střed' ? 'střed' : `${h} palička`})`;
  }

  function enterStepMode(start: number): void {
    stopPlayback();
    player.enterStep(start);
    const item = player.expected;
    if (!item) return;
    updateSequenceUI(player.idx);
    setCue(item.note);
    setStage(state.mode === 'mic'
        ? stepMessage('Zahraj na reálném bubnu tón', item.note)
        : `Klepni na jazyk ${item.note} na displeji (cvičení na cesty)`);
  }

  function advanceStepMode(): void {
    if (!isStepMode()) return;
    const res = player.advanceStep();
    if (res.status === 'done') {
      setCue(null);
      updateSequenceUI(state.song.notes.length);
      setStage('Skvělá práce! Celá skladba je odehraná.');
      return;
    }
    const next = player.expected;
    if (!next) return;
    updateSequenceUI(player.idx);
    setCue(next.note);
    setStage(state.mode === 'mic'
        ? stepMessage('Další tón na bubnu:', next.note)
        : `Další jazyk na displeji: ${next.note}`);
  }

  // ---------- režimy ----------
  function updateModeUI(): void {
    $$('.mode-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
    $('mode-info').textContent = typo(MODE_INFO[state.mode]);
    $('mic-box').classList.toggle('hidden', state.mode !== 'mic');
    if (state.mode !== 'mic' && mic.active) stopMic();
  }

  function setMode(mode: Mode, persist = true): void {
    stopPlayback();
    state.mode = mode;
    if (persist) setItem(KEYS.mode, mode);
    updateModeUI();
    if (isStepMode()) {
      enterStepMode(player.idx < state.song.notes.length ? player.idx : 0);
    } else {
      setCue(null);
      setStage(READY_MSG);
    }
  }

  function updateLoopUI(): void {
    const btn = $('btn-loop');
    btn.classList.toggle('is-on', state.loop);
    btn.setAttribute('aria-pressed', String(state.loop));
    btn.textContent = state.loop ? 'Smyčka: ZAP' : 'Smyčka: VYP';
  }

  function updateMetroUI(): void {
    const btn = $('btn-metro');
    btn.classList.toggle('is-on', state.metronome);
    btn.setAttribute('aria-pressed', String(state.metronome));
  }

  function updateSpeedUI(): void {
    $$('.speed-btn').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === state.speed)));
  }

  // ---------- zvládnuto + katalog ----------
  function masteredSet(): Set<string> {
    const valid = new Set(songs.map((s) => s.slug));
    return new Set(getMastered().filter((s) => valid.has(s)));
  }

  function renderMasteredBtn(): void {
    const btn = $('btn-mastered');
    const warm = isWarmup(state.song);
    btn.classList.toggle('hidden', warm);
    if (warm) return;
    const done = masteredSet().has(state.song.slug);
    btn.textContent = done ? '★ Zvládnuto!' : '☆ Zvládnuto';
    btn.classList.toggle('is-done', done);
    btn.setAttribute('aria-pressed', String(done));
  }

  function renderCatalog(): void {
    const done = masteredSet();
    $$('.cat-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === state.cat)));
    let visible = 0;
    $$<HTMLAnchorElement>('#songs-grid .song-card').forEach((card) => {
      const okCat =
        state.cat === 'all' ||
        (state.cat === 'mine' ? card.dataset.mine === '1' : card.dataset.category === state.cat);
      const okDiff = state.diff === 'all' || card.dataset.difficulty === state.diff;
      const show = okCat && okDiff;
      card.hidden = !show;
      if (show) visible++;
      const isDone = done.has(card.dataset.slug || '');
      card.classList.toggle('is-done', isDone);
      const stamp = card.querySelector<HTMLElement>('[data-done-stamp]');
      if (stamp) stamp.hidden = !isDone;
    });
    $('catalog-empty').hidden = visible > 0;
    // Pokrok se počítá jen z vestavěných skladeb; vlastní jsou bonus.
    const doneBuiltin = [...done].filter((s) => builtinSlugs.has(s)).length;
    const pct = Math.round((doneBuiltin / builtinSongs.length) * 100);
    $('xp-text').textContent = `Pokrok: ${doneBuiltin}\u00a0/\u00a0${builtinSongs.length} (${pct}\u00a0%)`;
    $('xp-fill').style.width = `${pct}%`;
  }

  // ---------- YouTube ----------
  const YT_ID = /^[A-Za-z0-9_-]{11}$/;

  function chapterSeconds(t: unknown): number {
    if (typeof t === 'number' && isFinite(t)) return Math.max(0, Math.floor(t));
    if (typeof t === 'string') {
      const parts = t.split(':').map((x) => Number(x));
      if (parts.every((x) => isFinite(x))) return parts.reduce((acc, x) => acc * 60 + x, 0);
    }
    return 0;
  }

  function loadEmbed(id: string, start?: number): void {
    const box = $('yt-embed');
    const q = new URLSearchParams({ autoplay: '1', rel: '0' });
    if (start !== undefined && start > 0) q.set('start', String(start));
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/${id}?${q.toString()}`;
    iframe.title = `Video ke skladbě ${state.song.title}`;
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    box.replaceChildren(iframe);
  }

  function renderVideo(song: Song): void {
    const box = $('yt-embed');
    const wrap = $('chapters-wrap');
    box.replaceChildren();
    wrap.replaceChildren();

    const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(song.youtubeSearch)}`;
    ($('yt-search-link') as HTMLAnchorElement).href = ytUrl;

    const id = YT_ID.test(song.youtubeId || '') ? song.youtubeId : '';
    box.hidden = !id;
    if (id) {
      const load = document.createElement('button');
      load.type = 'button';
      load.className = 'yt-load';
      const play = document.createElement('span');
      play.className = 'yt-play';
      play.textContent = '▶';
      play.setAttribute('aria-hidden', 'true');
      const t1 = document.createElement('span');
      t1.textContent = 'Načíst video z YouTube';
      const t2 = document.createElement('small');
      t2.textContent = 'Video se stáhne až po kliknutí (šetří data, bez cookies).';
      load.append(play, t1, t2);
      load.addEventListener('click', () => loadEmbed(id));
      box.appendChild(load);
    }

    if (song.chapters && song.chapters.length > 0) {
      const lbl = document.createElement('span');
      lbl.className = 'chapters-label';
      lbl.textContent = 'Klíčové pasáže skladby:';
      wrap.appendChild(lbl);

      song.chapters.forEach((ch) => {
        const secs = chapterSeconds(ch.time);
        const inner = (arrow: string) => {
          const t = document.createElement('span');
          t.className = 'mono';
          t.textContent = formatTime(secs);
          const l = document.createElement('span');
          l.textContent = `${typo(ch.label)}${arrow}`;
          return [t, l];
        };
        if (id) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn chapter-btn';
          b.dataset.seek = String(secs);
          b.append(...inner(''));
          b.addEventListener('click', () => loadEmbed(id, secs));
          wrap.appendChild(b);
        } else {
          const a = document.createElement('a');
          a.href = ytUrl;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.className = 'btn chapter-btn';
          a.append(...inner(' ↗'));
          wrap.appendChild(a);
        }
      });
    }
  }

  // ---------- URL a záložky ----------
  function syncUrl(push: boolean): void {
    try {
      const url = state.urlPath + TAB_HASH[state.tab];
      if (url === location.pathname + location.hash) return;
      if (push) history.pushState(null, '', url);
      else history.replaceState(null, '', url);
    } catch {
      /* file://, sandbox … */
    }
  }

  function showTab(tab: Tab): void {
    state.tab = tab;
    document.documentElement.setAttribute('data-tab', tab);
    $$('.nav-btn').forEach((b) => {
      if (b.dataset.tabLink === tab) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    if (tab !== 'trainer') {
      stopPlayback();
      if (mic.active) stopMic();
    }
    if (tab !== 'recorder') recorder?.leave();
    if (tab === 'catalog') renderCatalog();
  }

  function switchTab(tab: Tab, push = true): void {
    const changed = tab !== state.tab;
    showTab(tab);
    if (push && changed) syncUrl(true);
    if (changed) window.scrollTo(0, 0); // jen při výslovné navigaci uživatele, nikdy při přehrávání
  }

  // ---------- skladba ----------
  function loadSong(song: Song): void {
    stopPlayback();
    state.song = song;
    player.setSong(song.notes, song.bpm, song.tempoMap);

    if (!isWarmup(song)) {
      setItem(KEYS.song, song.slug);
      document.title = `${song.title} – Tongue Drum Studio`;
      const sel = $<HTMLSelectElement>('quick-song-select');
      if (sel.value !== song.slug) sel.value = song.slug;
    }

    const cat = CATEGORY_LABELS[song.category] || CATEGORY_LABELS.hry;
    const badge = isUser(song) ? `Moje skladby • ${cat.name}` : cat.badge;
    const stars = '★'.repeat(song.difficulty) + '☆'.repeat(3 - song.difficulty);
    $('trainer-meta').textContent = typo(
      `${badge} • ${song.artist} • ${song.key} • ${bpmLabel(song)} • ${stars}${statusNote(song) ? ` • ${statusNote(song)}` : ''}`
    );
    $('trainer-title').textContent = typo(song.title);
    $('trainer-tip').textContent = typo(song.tip);

    $('note-strip').scrollLeft = 0;
    rebuildNoteStrip();
    updateSequenceUI(-1);
    renderMasteredBtn();
    renderVideo(song);

    if (isStepMode()) enterStepMode(0);
    else {
      setCue(null);
      setStage(READY_MSG);
    }
  }

  /** urlMode: 'push' přidá záznam do historie, 'none' adresu nechá volajícímu. */
  function selectSong(slug: string, urlMode: 'push' | 'none'): void {
    const song = songsBySlug.get(slug);
    if (!song) return;
    state.urlPath = songPath(slug);
    loadSong(song);
    if (urlMode === 'push') syncUrl(true);
  }

  function applyLocation(): void {
    const m = location.pathname.match(/\/skladba\/([^/]+)\/?$/);
    state.urlPath = location.pathname;
    if (m) {
      const song = songsBySlug.get(decodeURIComponent(m[1]));
      if (song && song.slug !== state.song.slug) loadSong(song);
    }
    showTab(tabFromHash(location.hash));
  }

  // ---------- uživatelské skladby ----------
  function makeUserCard(song: Song): HTMLAnchorElement {
    const a = document.createElement('a');
    a.href = base;
    a.className = 'card song-card';
    a.dataset.category = song.category;
    a.dataset.difficulty = String(song.difficulty);
    a.dataset.slug = song.slug;
    a.dataset.mine = '1';

    const top = document.createElement('div');
    top.className = 'song-top';
    const badge = document.createElement('span');
    badge.className = 'badge badge-mine';
    badge.textContent = 'Moje skladby';
    const stars = document.createElement('span');
    stars.className = 'stars';
    stars.title = `Obtížnost ${song.difficulty}/3`;
    stars.textContent = '★'.repeat(song.difficulty) + '☆'.repeat(3 - song.difficulty);
    top.append(badge, stars);

    const name = document.createElement('h3');
    name.className = 'song-name';
    name.textContent = typo(song.title);
    const author = document.createElement('p');
    author.className = 'song-author';
    author.textContent = typo(song.artist);

    const info = document.createElement('div');
    info.className = 'song-info';
    [song.key.replace(' ', '\u00a0'), `${song.bpm}\u00a0BPM`, `${song.notes.length}\u00a0tónů`].forEach((t, i) => {
      if (i > 0) {
        const dot = document.createElement('span');
        dot.textContent = '•';
        info.appendChild(dot);
      }
      const sp = document.createElement('span');
      sp.textContent = t;
      info.appendChild(sp);
    });

    const stamp = document.createElement('div');
    stamp.className = 'done-stamp';
    stamp.setAttribute('data-done-stamp', '');
    stamp.hidden = true;
    stamp.textContent = '✓ Zvládnuto';

    a.append(top, name, author, info, stamp);
    return a;
  }

  /** Po změně uživatelských skladeb přebuduje seznamy, katalog i rychlý výběr. */
  function applyUserSongs(userSongs: Song[]): void {
    const prevSlug = state.song.slug;
    const prevSong = state.song;
    songs = [...builtinSongs, ...userSongs.filter((s) => !builtinSlugs.has(s.slug))];
    songsBySlug = new Map(songs.map((s) => [s.slug, s]));

    // katalog
    $$('#songs-grid .song-card[data-mine="1"]').forEach((c) => c.remove());
    const grid = $('songs-grid');
    userSongs.forEach((s) => grid.appendChild(makeUserCard(s)));
    $('mine-count').textContent = String(userSongs.length);
    $('all-count').textContent = String(builtinSongs.length + userSongs.length);

    // rychlý výběr v trenažéru
    const sel = $<HTMLSelectElement>('quick-song-select');
    sel.querySelector('optgroup[data-mine]')?.remove();
    if (userSongs.length > 0) {
      const group = document.createElement('optgroup');
      group.label = 'Moje skladby';
      group.dataset.mine = '1';
      userSongs.forEach((s) => {
        const o = document.createElement('option');
        o.value = s.slug;
        o.textContent = typo(`${s.title} (${s.artist})`);
        group.appendChild(o);
      });
      sel.appendChild(group);
    }

    // právě otevřená skladba mohla být smazána nebo upravena
    if (!isWarmup(prevSong)) {
      const current = songsBySlug.get(prevSlug);
      if (!current) loadSong(builtinSongs[0]);
      else if (current !== prevSong) loadSong(current);
      else sel.value = prevSlug;
    }
    renderCatalog();
  }

  // ---------- události ----------
  function bind(): void {
    // navigace bez plného načtení stránky
    $$<HTMLAnchorElement>('[data-tab-link]').forEach((a) => {
      a.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        switchTab((a.dataset.tabLink as Tab) || 'trainer');
      });
    });

    $$('.skin-btn').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.skinBtn;
        if (id && (SKIN_IDS as readonly string[]).includes(id)) applySkin(id as SkinId);
      })
    );

    // banner
    $('btn-close-banner').addEventListener('click', () => {
      setItem(KEYS.hideBanner, '1');
      document.documentElement.setAttribute('data-banner', 'hidden');
    });

    // výběr skladby
    $<HTMLSelectElement>('quick-song-select').addEventListener('change', (e) => {
      selectSong((e.target as HTMLSelectElement).value, 'push');
    });

    // katalog
    $('songs-grid').addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLAnchorElement>('a.song-card');
      if (!card || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const slug = card.dataset.slug;
      if (!slug) return;
      e.preventDefault();
      selectSong(slug, 'none');
      switchTab('trainer', false);
      syncUrl(true);
    });
    $$('.cat-btn').forEach((b) =>
      b.addEventListener('click', () => {
        state.cat = b.dataset.cat || 'all';
        renderCatalog();
      })
    );
    $<HTMLSelectElement>('diff-filter').addEventListener('change', (e) => {
      state.diff = (e.target as HTMLSelectElement).value;
      renderCatalog();
    });

    // bubnu
    $$('.label-btn').forEach((b) =>
      b.addEventListener('click', () => {
        state.labelMode = (b.dataset.label as LabelMode) || 'numbers';
        setItem(KEYS.label, state.labelMode);
        renderLabels();
      })
    );
    $$('.timbre-btn').forEach((b) =>
      b.addEventListener('click', () => {
        state.timbre = b.dataset.timbre === 'finger' ? 'finger' : 'mallet';
        setItem(KEYS.timbre, state.timbre);
        renderTimbre();
        hitTongueSynth('3.', 420);
      })
    );
    $('btn-mirror').addEventListener('click', () => {
      state.mirrored = !state.mirrored;
      setBool(KEYS.mirror, state.mirrored);
      renderMirror();
    });
    $('btn-mastered').addEventListener('click', () => {
      const set = masteredSet();
      if (set.has(state.song.slug)) set.delete(state.song.slug);
      else set.add(state.song.slug);
      setMastered([...set]);
      renderMasteredBtn();
      renderCatalog();
    });

    const svg = $('shamann-svg');
    const tapTongue = (node: Element) => {
      const token = node.getAttribute('data-token');
      if (!token) return;
      hitTongueSynth(token, 420);
      if (state.mode === 'travel') {
        const expected = player.expected;
        if (expected && token === expected.note) advanceStepMode();
      }
    };
    svg.addEventListener('click', (e) => {
      const node = (e.target as Element).closest('.tongue-node');
      if (node) tapTongue(node);
    });
    svg.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const node = (e.target as Element).closest('.tongue-node');
      if (!node) return;
      e.preventDefault();
      e.stopPropagation();
      tapTongue(node);
    });

    // režimy
    $$('.mode-btn').forEach((b) =>
      b.addEventListener('click', () => setMode((b.dataset.mode as Mode) || 'conductor'))
    );

    // mikrofon
    $('btn-mic-toggle').addEventListener('click', () => {
      if (mic.active) stopMic();
      else void startMic();
    });
    $('btn-mic-next').addEventListener('click', () => advanceStepMode());

    // transport
    $('btn-play').addEventListener('click', () => {
      ensureAudio();
      if (isStepMode()) {
        enterStepMode(player.idx < state.song.notes.length ? player.idx : 0);
        if (state.mode === 'mic' && !mic.active) void startMic();
        return;
      }
      if (player.busy) {
        stopPlayback();
        announce('Pozastaveno.');
      } else {
        player.start();
        if (player.busy) announce('Přehrávání začíná.');
      }
    });
    $('btn-stop').addEventListener('click', () => {
      stopPlayback();
      player.reset();
      state.shownIdx = -1;
      if (isStepMode()) enterStepMode(0);
      else updateSequenceUI(-1);
    });
    $('btn-loop').addEventListener('click', () => {
      state.loop = !state.loop;
      player.loop = state.loop;
      setBool(KEYS.loop, state.loop);
      updateLoopUI();
      updateSequenceUI(state.shownIdx);
    });
    $('btn-metro').addEventListener('click', () => {
      ensureAudio();
      state.metronome = !state.metronome;
      setBool(KEYS.metronome, state.metronome);
      updateMetroUI();
    });
    $$('.speed-btn').forEach((b) =>
      b.addEventListener('click', () => {
        state.speed = Number(b.dataset.speed || '1');
        player.speed = state.speed;
        setItem(KEYS.speed, String(state.speed));
        updateSpeedUI();
      })
    );

    // klávesa Mezerník
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || state.tab !== 'trainer') return;
      const t = e.target as HTMLElement | null;
      if (t && t.closest('input, select, textarea, button, a, [role="button"], iframe')) return;
      e.preventDefault();
      if (isStepMode()) advanceStepMode();
      else if (player.busy) stopPlayback();
      else {
        ensureAudio();
        player.start();
      }
    });

    // rozcvičky a první skladba z učebnice
    $$('[data-warmup]').forEach((b) =>
      b.addEventListener('click', () => {
        const w = data.warmups[b.dataset.warmup || ''];
        if (!w) return;
        setMode('conductor');
        state.loop = true;
        player.loop = true;
        updateLoopUI();
        loadSong(w);
        switchTab('trainer');
      })
    );
    $('btn-first-song').addEventListener('click', () => {
      const slug = $('btn-first-song').dataset.firstSlug || builtinSongs[0].slug;
      setMode('conductor');
      selectSong(slug, 'none');
      switchTab('trainer', false);
      syncUrl(true);
    });

    // úklid: mikrofon se vždy vypne a hra se pozastaví
    window.addEventListener('pagehide', () => {
      stopPlayback();
      stopMic();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        syncWakeLock();
        stopPlayback();
        if (mic.active) stopMic('Mikrofon se vypnul, protože stránka je na pozadí.');
      }
    });
    window.addEventListener('popstate', applyLocation);
  }

  // ---------- start ----------
  recorder = initRecorder({
    getTimbre: () => state.timbre,
    hand,
    builtinSlugs: () => builtinSlugs,
    onUserSongsChanged: applyUserSongs,
    openInTrainer(slug) {
      setMode('conductor');
      selectSong(slug, 'none');
      switchTab('trainer', false);
      syncUrl(true);
    }
  });
  songs = [...builtinSongs, ...recorder.getSongs()];
  songsBySlug = new Map(songs.map((s) => [s.slug, s]));

  const pathMatch = location.pathname.match(/\/skladba\/([^/]+)\/?$/);
  const wantedSlug = data.initialSlug || (pathMatch ? decodeURIComponent(pathMatch[1]) : null) || getItem(KEYS.song, '');
  state.song = (wantedSlug && songsBySlug.get(wantedSlug)) || builtinSongs[0];
  applyUserSongs(recorder.getSongs());

  applySkin(state.skin);
  renderLabels();
  renderTimbre();
  updateModeUI();
  updateLoopUI();
  updateMetroUI();
  updateSpeedUI();
  loadSong(state.song);
  renderMirror();
  renderCatalog();
  bind();

  showTab(tabFromHash(location.hash));
  void initAccount({ isPractising: () => (player.busy || mic.active) && !document.hidden });
}

try {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
} catch (err) {
  console.error('Tongue Drum Studio: inicializace selhala', err);
}
