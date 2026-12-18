/**
 * Záložka „Moje skladby“ – DOM zapojení nahrávače a editoru skladeb.
 * Veškerá logika (kvantizace, vrácení změn, slug, validace) je v src/lib; tady jen události a vykreslení.
 */
import { SHAMANN_15_TONGUES, TONGUE_BY_TOKEN, type Hand, type NoteToken } from '../lib/drumConfig';
import { ensureAudio, getAudioContext, playDrumNote, playMetronomeClick, type Timbre } from '../lib/audio';
import { MicPitchListener } from '../lib/pitch';
import { Player } from '../lib/player';
import { ALLOWED_DURATIONS, beatMs, onsetsToNotes, type TimedHit } from '../lib/quantize';
import { fitToDrum, parse as parseNotation, shiftLabel } from '../lib/notationImport';
import { UndoStack } from '../lib/undoStack';
import { slugify, uniqueSlug } from '../lib/slug';
import { VALID_NOTES, validateSongData } from '../lib/songSchema.mjs';
import {
  DEFAULT_BPM,
  MAX_BPM,
  MIN_BPM,
  appendNote,
  buildSong,
  deleteNote,
  emptyMeta,
  exportFileName,
  insertNote,
  parseSongJson,
  replaceNote,
  setNoteDuration,
  songToJson,
  songToMeta,
  validateMeta,
  type DraftNote,
  type SongMeta
} from '../lib/songDraft';
import { KEYS, getJSON, setJSON } from '../lib/storage';
import { loadUserSongs, saveUserSongs } from '../lib/userSongs';
import type { Song, SongChapter, SongCategory } from '../lib/songs';
import { typo } from '../lib/typo';
import { flashTongue } from './drumDom';

export interface RecorderHost {
  getTimbre(): Timbre;
  hand(token: string): Hand;
  /** Slugy vestavěných skladeb (uživatelská skladba je nesmí přepsat). */
  builtinSlugs(): Set<string>;
  onUserSongsChanged(songs: Song[]): void;
  openInTrainer(slug: string): void;
}

export interface RecorderApi {
  /** Znovu vykreslí věci závislé na nastavení (zrcadlení rukou). */
  refresh(): void;
  /** Zastaví nahrávání (zapíše, co je) i přehrávání – při odchodu ze záložky. */
  leave(): void;
  getSongs(): Song[];
}

type RecState = 'idle' | 'countin' | 'recording';

interface DraftStore {
  meta: SongMeta;
  notes: DraftNote[];
  editingSlug: string | null;
  chapters: SongChapter[];
  /** Neuložené změny (po obnovení stránky se zeptáme před zahozením). */
  dirty?: boolean;
}

const TONE_FREQ = (token: string): number | null => {
  const spec = (TONGUE_BY_TOKEN as Record<string, (typeof SHAMANN_15_TONGUES)[number] | undefined>)[token];
  return spec ? spec.freq : null;
};

const fmtDur = (d: number): string => String(d).replace('.', ',');

function plural(n: number): string {
  if (n === 1) return '1 tón';
  if (n >= 2 && n <= 4) return `${n} tóny`;
  return `${n} tónů`;
}

export function initRecorder(host: RecorderHost): RecorderApi {
  const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
    const e = document.getElementById(id);
    if (!e) throw new Error(`Chybí prvek #${id}`);
    return e as T;
  };
  const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T[] =>
    Array.from(root.querySelectorAll<T>(sel));

  const svg = $('rec-svg');
  const strip = $('rec-strip');
  const say = (el: HTMLElement, text: string) => {
    el.textContent = typo(text);
  };

  // ---------- stav ----------
  let userSongs: Song[] = loadUserSongs().filter((s) => !host.builtinSlugs().has(s.slug));
  let notes: DraftNote[] = [];
  let sel = -1;
  let defaultDur = 1;
  let tapMode: 'replace' | 'insert' = 'replace';
  let editingSlug: string | null = null;
  let chapters: SongChapter[] = [];
  let dirty = false;
  let recState: RecState = 'idle';
  let hits: TimedHit[] = [];
  let playIdx = -1;
  const undo = new UndoStack<DraftNote[]>(100);
  let timers: number[] = [];
  /** Vložení not z textu: null = posun se vybírá automaticky. */
  let pasteShift: number | null = null;
  let pasteCount = 0;

  // ---------- přehrávání vlastního náhledu ----------
  const player = new Player({
    onCountIn(n) {
      const mask = $('rec-countin');
      if (n === null) {
        mask.classList.add('hidden');
        return;
      }
      $('rec-countin-title').textContent = 'Připrav se';
      $('rec-countin-digit').textContent = String(n);
      mask.classList.remove('hidden');
      playMetronomeClick(n === 4);
    },
    onStep(info) {
      playIdx = info.idx;
      const f = TONE_FREQ(info.note);
      if (f) playDrumNote(f, host.getTimbre());
      flashTongue(svg, info.note, Math.min(650, info.durationMs * 0.85));
      highlightPlay();
    },
    onFinish() {
      playIdx = -1;
      highlightPlay();
      say($('rec-stage'), 'Přehrávání skončilo.');
    },
    onStateChange() {
      if (!player.busy) {
        playIdx = -1;
        highlightPlay();
      }
      updateUI();
    }
  });
  player.loop = false;
  player.speed = 1;

  // ---------- mikrofon ----------
  const mic = new MicPitchListener({
    getContext: getAudioContext,
    tongues: SHAMANN_15_TONGUES.map((t) => ({ token: t.token, czNote: t.czNote, freq: t.freq })),
    onLevel(level) {
      const pct = Math.round(Math.min(1, level) * 100);
      $('rec-meter-fill').style.width = `${pct}%`;
      $('rec-meter').setAttribute('aria-valuenow', String(pct));
    },
    onHit(match) {
      if (recState !== 'recording') return;
      hits.push({ token: match.tongue.token, time: performance.now() });
      flashTongue(svg, match.tongue.token, 260);
      renderStrip();
      strip.scrollLeft = strip.scrollWidth;
      say($('rec-mic-status'), `🎙️ Nahrávám – zapsáno ${plural(hits.length)}`);
    }
  });

  // ---------- pomocníci formuláře ----------
  const el = {
    title: $<HTMLInputElement>('rec-title'),
    artist: $<HTMLInputElement>('rec-artist'),
    category: $<HTMLSelectElement>('rec-category'),
    difficulty: $<HTMLSelectElement>('rec-difficulty'),
    key: $<HTMLSelectElement>('rec-key'),
    bpm: $<HTMLInputElement>('rec-bpm'),
    yt: $<HTMLInputElement>('rec-yt'),
    tip: $<HTMLTextAreaElement>('rec-tip')
  };

  function readMeta(): SongMeta {
    return {
      title: el.title.value,
      artist: el.artist.value,
      category: el.category.value as SongCategory,
      difficulty: Number(el.difficulty.value) as 1 | 2 | 3,
      key: el.key.value,
      bpm: el.bpm.value.trim() === '' ? NaN : Number(el.bpm.value),
      tip: el.tip.value,
      youtubeId: el.yt.value.trim()
    };
  }

  function writeMeta(m: SongMeta): void {
    el.title.value = m.title;
    el.artist.value = m.artist;
    el.category.value = m.category;
    el.difficulty.value = String(m.difficulty);
    el.key.value = m.key;
    el.bpm.value = String(m.bpm);
    el.yt.value = m.youtubeId;
    el.tip.value = m.tip;
  }

  /** Tempo pro nahrávání a přehrávání; při neplatné hodnotě výchozí. */
  function currentBpm(): number {
    const v = Number(el.bpm.value);
    return Number.isInteger(v) && v >= MIN_BPM && v <= MAX_BPM ? v : DEFAULT_BPM;
  }

  function takenSlugs(excludeSlug: string | null): Set<string> {
    const taken = new Set<string>(host.builtinSlugs());
    userSongs.forEach((s) => {
      if (s.slug !== excludeSlug) taken.add(s.slug);
    });
    return taken;
  }

  function computeSlug(): string {
    return uniqueSlug(slugify(el.title.value), takenSlugs(editingSlug));
  }

  function updateSlugPreview(): void {
    $('rec-slug').textContent = computeSlug();
  }

  // ---------- uložení rozpracovaného návrhu (přežije obnovení stránky) ----------
  function persistDraft(): void {
    const store: DraftStore = { meta: readMeta(), notes, editingSlug, chapters, dirty };
    // NaN by se do JSON zapsalo jako null
    if (!Number.isFinite(store.meta.bpm)) store.meta.bpm = currentBpm();
    setJSON(KEYS.recDraft, store);
  }

  function clearDraft(): void {
    setJSON(KEYS.recDraft, null);
  }

  function restoreDraft(): void {
    const raw = getJSON<unknown>(KEYS.recDraft, null);
    if (!raw || typeof raw !== 'object') return;
    const d = raw as Partial<DraftStore>;
    if (!d.meta || !Array.isArray(d.notes)) return;
    const okNotes = d.notes.filter(
      (n): n is DraftNote =>
        !!n && VALID_NOTES.has((n as DraftNote).note) && ALLOWED_DURATIONS.includes((n as DraftNote).duration)
    );
    const base = emptyMeta();
    const m = d.meta;
    const meta: SongMeta = {
      title: typeof m.title === 'string' ? m.title : '',
      artist: typeof m.artist === 'string' ? m.artist : '',
      category: (['hry', 'filmy', 'rock', 'klasika'] as const).includes(m.category as SongCategory) ? m.category : base.category,
      difficulty: ([1, 2, 3] as const).includes(m.difficulty as 1 | 2 | 3) ? m.difficulty : base.difficulty,
      key: m.key === 'A moll' ? 'A moll' : 'C dur',
      bpm: Number.isInteger(m.bpm) && (m.bpm as number) >= MIN_BPM && (m.bpm as number) <= MAX_BPM ? (m.bpm as number) : base.bpm,
      tip: typeof m.tip === 'string' ? m.tip : '',
      youtubeId: typeof m.youtubeId === 'string' ? m.youtubeId : ''
    };
    if (okNotes.length === 0 && !meta.title) return;
    writeMeta(meta);
    notes = okNotes;
    editingSlug = typeof d.editingSlug === 'string' && userSongs.some((s) => s.slug === d.editingSlug) ? d.editingSlug : null;
    chapters = Array.isArray(d.chapters) ? d.chapters : [];
    dirty = d.dirty !== false && (okNotes.length > 0 || !!meta.title);
  }

  // ---------- vykreslení ----------
  function renderStrip(): void {
    const live = recState === 'recording';
    const items: DraftNote[] = live ? onsetsToNotes(hits, currentBpm()).map((n) => ({ note: n.note as NoteToken, duration: n.duration })) : notes;
    strip.replaceChildren();
    items.forEach((n, i) => {
      const h = host.hand(n.note);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'note-chip';
      chip.dataset.idx = String(i);
      chip.setAttribute(
        'aria-label',
        `Tón ${i + 1} z ${items.length}: ${n.note}, ${h === 'Střed' ? 'střed' : `${h} palička`}, délka ${fmtDur(n.duration)} doby`
      );
      const hs = document.createElement('span');
      hs.className = `chip-h ${h === 'L' ? 'h-l' : h === 'P' ? 'h-p' : 'h-s'}`;
      hs.textContent = h;
      const ns = document.createElement('span');
      ns.className = 'chip-n';
      ns.textContent = n.note;
      const ds = document.createElement('span');
      ds.className = 'chip-d';
      ds.textContent = live && i === items.length - 1 ? '…' : `${fmtDur(n.duration)} d`;
      chip.append(hs, ns, ds);
      if (!live) {
        chip.classList.toggle('is-selected', i === sel);
        chip.setAttribute('aria-pressed', String(i === sel));
        chip.addEventListener('click', () => selectChip(i));
      } else {
        chip.disabled = true;
      }
      strip.appendChild(chip);
    });
    $('rec-counter').textContent = typo(plural(items.length));
    highlightPlay(false);
  }

  function highlightPlay(scroll = true): void {
    $$<HTMLElement>('.note-chip', strip).forEach((c, i) => {
      const cur = i === playIdx;
      c.classList.toggle('is-current', cur);
      if (cur && scroll && strip.scrollWidth > strip.clientWidth) {
        const s = strip.getBoundingClientRect();
        const r = c.getBoundingClientRect();
        // posouvá jen pás, nikdy celou stránku
        strip.scrollLeft = Math.max(0, strip.scrollLeft + (r.left - s.left) - strip.clientWidth / 2 + r.width / 2);
      }
    });
  }

  function updateUI(): void {
    const busy = recState !== 'idle';
    const playing = player.busy;
    $('rec-start').toggleAttribute('disabled', busy);
    $('rec-stop').toggleAttribute('disabled', !busy);
    $('rec-undo').toggleAttribute('disabled', busy || !undo.canUndo);
    $('rec-redo').toggleAttribute('disabled', busy || !undo.canRedo);
    $('rec-play').toggleAttribute('disabled', busy || (notes.length === 0 && !playing));
    $('rec-play').textContent = playing ? '■ Zastavit' : '▶ Přehrát';
    $('rec-clear').toggleAttribute('disabled', busy || notes.length === 0);
    $$<HTMLButtonElement>('.rec-dur-btn').forEach((b) => {
      b.disabled = busy;
      const v = Number(b.dataset.dur);
      const active = sel >= 0 && notes[sel] ? notes[sel].duration === v : defaultDur === v;
      b.setAttribute('aria-pressed', String(active));
    });
    $('rec-sel-tools').hidden = sel < 0 || busy;
    $$('.rec-tap-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tap === tapMode)));
    el.bpm.disabled = busy;
    $('rec-paste-open').toggleAttribute('disabled', busy);
    $('rec-paste-apply').toggleAttribute('disabled', busy || pasteCount === 0);
    $<HTMLInputElement>('rec-countin-on').disabled = busy;

    const target = $('rec-dur-target');
    target.textContent = typo(sel >= 0 ? `(pro vybraný tón č. ${sel + 1})` : '(pro další přidaný tón)');

    const hint = $('rec-strip-hint');
    if (recState === 'recording') say(hint, 'Hraj na buben, zapisuju…');
    else if (notes.length === 0) say(hint, 'Zatím žádné tóny – nahraj je z bubnu, nebo klepej na jazyky na displeji.');
    else if (sel >= 0) {
      say(
        hint,
        tapMode === 'replace'
          ? `Vybraný je tón č. ${sel + 1}. Klepnutím na jazýček ho nahradíš jiným tónem.`
          : `Vybraný je tón č. ${sel + 1}. Klepnutím na jazýček vložíš nový tón před něj.`
      );
    } else say(hint, 'Klepnutím na jazýček přidáš tón na konec. Klepnutím na tón v pásu ho vybereš k úpravě.');
    updateSlugPreview();
  }

  function renderList(): void {
    const list = $('rec-list');
    list.replaceChildren();
    $('rec-count').textContent = String(userSongs.length);
    $('rec-list-empty').hidden = userSongs.length > 0;
    userSongs.forEach((s) => {
      const li = document.createElement('li');
      li.className = 'rec-item';
      if (s.slug === editingSlug) li.classList.add('is-editing');
      const info = document.createElement('div');
      info.className = 'rec-item-info';
      const t = document.createElement('strong');
      t.textContent = typo(s.title);
      const sub = document.createElement('span');
      sub.className = 'rec-hint';
      sub.textContent = typo(`${s.artist} • ${s.key} • ${s.bpm} BPM • ${plural(s.notes.length)}`);
      info.append(t, sub);

      const actions = document.createElement('div');
      actions.className = 'rec-row-actions';
      const mk = (label: string, cls: string, fn: () => void, aria: string) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn ${cls}`.trim();
        b.textContent = label;
        b.setAttribute('aria-label', `${aria}: ${s.title}`);
        b.addEventListener('click', fn);
        return b;
      };
      actions.append(
        mk('▶ Hrát', '', () => host.openInTrainer(s.slug), 'Hrát v trenažéru'),
        mk('✏️ Upravit', '', () => void editSong(s.slug), 'Upravit skladbu'),
        mk('🗑 Smazat', 'rec-danger', () => void deleteSong(s.slug), 'Smazat skladbu')
      );
      li.append(info, actions);
      list.appendChild(li);
    });
  }

  // ---------- zprávy ----------
  const msgEl = $('rec-msg');
  const errList = $('rec-errors');
  function message(text: string, kind: 'ok' | 'err' | '' = ''): void {
    say(msgEl, text);
    msgEl.className = `rec-msg ${kind ? `is-${kind}` : ''}`.trim();
  }
  function showErrors(items: string[]): void {
    errList.replaceChildren();
    items.forEach((e) => {
      const li = document.createElement('li');
      li.textContent = typo(e);
      errList.appendChild(li);
    });
    errList.hidden = items.length === 0;
  }
  function clearFeedback(): void {
    message('');
    showErrors([]);
    $('rec-fallback').hidden = true;
    ['title', 'bpm', 'yt'].forEach((k) => ($(`rec-err-${k}`).textContent = ''));
  }

  // ---------- potvrzení přímo ve stránce ----------
  const confirmBox = $('rec-confirm');
  let confirmResolve: ((v: boolean) => void) | null = null;
  function askConfirm(text: string, okLabel: string): Promise<boolean> {
    if (confirmResolve) confirmResolve(false);
    say($('rec-confirm-text'), text);
    $('rec-confirm-ok').textContent = typo(okLabel);
    confirmBox.hidden = false;
    $('rec-confirm-cancel').focus({ preventScroll: true });
    return new Promise((resolve) => {
      confirmResolve = resolve;
    });
  }
  function closeConfirm(result: boolean): void {
    confirmBox.hidden = true;
    const r = confirmResolve;
    confirmResolve = null;
    if (r) r(result);
  }
  $('rec-confirm-ok').addEventListener('click', () => closeConfirm(true));
  $('rec-confirm-cancel').addEventListener('click', () => closeConfirm(false));
  confirmBox.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeConfirm(false);
  });

  // ---------- úpravy tónů ----------
  function stopPlayback(): void {
    if (player.busy) player.stop();
    $('rec-countin').classList.add('hidden');
  }

  function commit(next: DraftNote[], nextSel: number): void {
    stopPlayback();
    undo.record(notes);
    notes = next;
    sel = nextSel < next.length ? nextSel : next.length - 1;
    dirty = true;
    renderStrip();
    updateUI();
    persistDraft();
  }

  function selectChip(i: number): void {
    if (recState !== 'idle') return;
    stopPlayback();
    sel = sel === i ? -1 : i;
    if (sel >= 0 && notes[sel]) {
      defaultDur = notes[sel].duration;
      const f = TONE_FREQ(notes[sel].note);
      if (f) playDrumNote(f, host.getTimbre());
      flashTongue(svg, notes[sel].note, 420);
    }
    renderStrip();
    updateUI();
  }

  function tapTongue(node: Element): void {
    const token = node.getAttribute('data-token');
    if (!token) return;
    const f = TONE_FREQ(token);
    if (f) playDrumNote(f, host.getTimbre());
    flashTongue(svg, token, 420);
    if (recState !== 'idle') return; // při nahrávání buben jen svítí
    const t = token as NoteToken;
    if (sel < 0) {
      commit(appendNote(notes, t, defaultDur), -1);
      strip.scrollLeft = strip.scrollWidth;
    } else if (tapMode === 'replace') {
      commit(replaceNote(notes, sel, t), sel);
    } else {
      // výběr zůstane na původním tónu, takže další klepnutí se řadí za právě vložený
      commit(insertNote(notes, sel, t, defaultDur), sel + 1);
    }
  }

  function setDuration(d: number): void {
    if (recState !== 'idle') return;
    defaultDur = d;
    if (sel >= 0) commit(setNoteDuration(notes, sel, d), sel);
    else updateUI();
  }

  function undoStep(): void {
    stopPlayback();
    const prev = undo.undo(notes);
    if (prev === undefined) return;
    notes = prev;
    if (sel >= notes.length) sel = notes.length - 1;
    dirty = true;
    renderStrip();
    updateUI();
    persistDraft();
  }

  function redoStep(): void {
    stopPlayback();
    const next = undo.redo(notes);
    if (next === undefined) return;
    notes = next;
    if (sel >= notes.length) sel = notes.length - 1;
    dirty = true;
    renderStrip();
    updateUI();
    persistDraft();
  }

  // ---------- nahrávání z mikrofonu ----------
  function clearTimers(): void {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
  }

  async function startRecording(): Promise<void> {
    if (recState !== 'idle') return;
    const bpmNum = Number(el.bpm.value);
    if (!Number.isInteger(bpmNum) || bpmNum < MIN_BPM || bpmNum > MAX_BPM) {
      say($('rec-mic-status'), `⚠️ Tempo musí být celé číslo ${MIN_BPM}–${MAX_BPM}.`);
      el.bpm.focus();
      return;
    }
    stopPlayback();
    if (notes.length > 0) {
      const ok = await askConfirm(`Nahrávka nahradí aktuálních ${plural(notes.length)}. Vrátit ji půjde tlačítkem Zpět.`, 'Ano, nahrát znovu');
      if (!ok) return;
    }
    const status = $('rec-mic-status');
    say(status, '🎙️ Čekám na povolení mikrofonu…');
    ensureAudio();
    recState = 'countin'; // zablokuje dvojí spuštění během čekání na povolení
    updateUI();
    const result = await mic.start();
    if (recState !== 'countin') {
      mic.stop();
      return; // mezitím někdo kliknul na Zastavit
    }
    if (result !== 'ok') {
      recState = 'idle';
      mic.stop();
      updateUI();
      say(
        status,
        result === 'denied'
          ? '⚠️ Přístup k mikrofonu nebyl povolen. Tóny můžeš zadávat klepáním na jazyky na displeji.'
          : result === 'unsupported'
            ? '⚠️ Mikrofon není v tomto prohlížeči dostupný (potřebuje https). Tóny můžeš zadávat klepáním na jazyky na displeji.'
            : '⚠️ Zvukový engine prohlížeče se nepodařilo spustit. Tóny můžeš zadávat klepáním na jazyky na displeji.'
      );
      say($('rec-stage'), 'Mikrofon nejde použít – klepej na jazyky a přidávej tóny ručně.');
      return;
    }

    hits = [];
    sel = -1;
    renderStrip();
    const bpm = currentBpm();
    const ms = beatMs(bpm);
    const begin = () => {
      recState = 'recording';
      hits = [];
      $('rec-countin').classList.add('hidden');
      say($('rec-stage'), 'Nahrávám – hraj na buben!');
      say(status, '🎙️ Nahrávám – udeř do bubnu, zapíšu každý tón.');
      renderStrip();
      updateUI();
    };
    if ($<HTMLInputElement>('rec-countin-on').checked) {
      say(status, '🎙️ Odpočet…');
      for (let i = 0; i < 4; i++) {
        timers.push(
          window.setTimeout(() => {
            $('rec-countin-title').textContent = 'Odpočet';
            $('rec-countin-digit').textContent = String(4 - i);
            $('rec-countin').classList.remove('hidden');
            playMetronomeClick(i === 0);
          }, i * ms)
        );
      }
      timers.push(window.setTimeout(begin, 4 * ms));
      updateUI();
    } else {
      begin();
    }
  }

  function stopRecording(): void {
    if (recState === 'idle') return;
    const wasRecording = recState === 'recording';
    clearTimers();
    mic.stop();
    $('rec-countin').classList.add('hidden');
    const bpm = currentBpm();
    const got = hits;
    hits = [];
    recState = 'idle';
    if (wasRecording && got.length > 0) {
      const converted = onsetsToNotes(got, bpm).map((n) => ({ note: n.note as NoteToken, duration: n.duration }));
      commit(converted, -1);
      say($('rec-mic-status'), `🎙️ Hotovo – zapsáno ${plural(converted.length)}. Délky jsem zaokrouhlil na doby; uprav je níže.`);
      say($('rec-stage'), 'Nahrávka je v pásu. Zkontroluj ji přehráním.');
    } else {
      say($('rec-mic-status'), wasRecording ? '🎙️ Nic jsem neslyšel – zkus hrát blíž k mikrofonu a hlasitěji.' : '🎙️ Mikrofon je vypnutý.');
      renderStrip();
      updateUI();
    }
  }

  // ---------- skladby: načtení, uložení, mazání ----------
  const hasWork = (): boolean => dirty && (notes.length > 0 || el.title.value.trim() !== '');

  function resetEditor(meta: SongMeta, newNotes: DraftNote[], slug: string | null, ch: SongChapter[]): void {
    stopPlayback();
    writeMeta(meta);
    notes = newNotes;
    editingSlug = slug;
    chapters = ch;
    sel = -1;
    defaultDur = 1;
    undo.clear();
    dirty = false;
    clearFeedback();
    renderStrip();
    renderList();
    updateUI();
    persistDraft();
  }

  async function newSong(): Promise<void> {
    if (recState !== 'idle') stopRecording();
    if (hasWork() && !(await askConfirm('Rozpracovaná skladba má neuložené změny. Opravdu začít novou?', 'Ano, zahodit změny'))) return;
    resetEditor(emptyMeta(), [], null, []);
    clearDraft();
    say($('rec-stage'), 'Nová skladba – klepej na jazyky a přidávej tóny.');
  }

  async function editSong(slug: string): Promise<void> {
    const s = userSongs.find((x) => x.slug === slug);
    if (!s) return;
    if (recState !== 'idle') stopRecording();
    if (hasWork() && editingSlug !== slug && !(await askConfirm('Rozpracovaná skladba má neuložené změny. Opravdu načíst jinou?', 'Ano, zahodit změny'))) return;
    resetEditor(songToMeta(s), s.notes.map((n) => ({ note: n.note, duration: n.duration })), s.slug, s.chapters ?? []);
    say($('rec-stage'), `Upravuješ skladbu „${s.title}“.`);
    $('rec-title').scrollIntoView({ block: 'nearest' });
  }

  async function deleteSong(slug: string): Promise<void> {
    const s = userSongs.find((x) => x.slug === slug);
    if (!s) return;
    const ok = await askConfirm(`Opravdu smazat skladbu „${s.title}“? Nejde to vrátit zpět.`, 'Ano, smazat');
    if (!ok) return;
    userSongs = userSongs.filter((x) => x.slug !== slug);
    saveUserSongs(userSongs);
    if (editingSlug === slug) {
      editingSlug = null;
      dirty = true;
      persistDraft();
    }
    renderList();
    host.onUserSongsChanged(userSongs);
    message(`Skladba „${s.title}“ je smazaná.`, 'ok');
  }

  /** Zvaliduje formulář + tóny a sestaví skladbu; při chybě ukáže důvody a vrátí null. */
  function collectSong(): Song | null {
    clearFeedback();
    const meta = readMeta();
    const errs = validateMeta(meta);
    const problems: string[] = [];
    if (errs.title) $('rec-err-title').textContent = typo(errs.title);
    if (errs.bpm) $('rec-err-bpm').textContent = typo(errs.bpm);
    if (errs.youtubeId) $('rec-err-yt').textContent = typo(errs.youtubeId);
    Object.values(errs).forEach((e) => e && problems.push(e));
    if (notes.length === 0) problems.push('Skladba musí mít aspoň jeden tón.');
    if (problems.length === 0) {
      const slug = computeSlug();
      const song = buildSong(meta, notes, slug);
      song.chapters = chapters;
      const check = validateSongData(song, { expectedSlug: slug });
      if (check.errors.length === 0) return song;
      problems.push(...check.errors);
    }
    showErrors(problems);
    message('Skladbu nelze uložit, oprav prosím označené údaje.', 'err');
    if (errs.title) el.title.focus();
    else if (errs.bpm) el.bpm.focus();
    else if (errs.youtubeId) el.yt.focus();
    return null;
  }

  function saveSong(): void {
    const song = collectSong();
    if (!song) return;
    const i = editingSlug ? userSongs.findIndex((s) => s.slug === editingSlug) : -1;
    userSongs = i >= 0 ? userSongs.map((s, k) => (k === i ? song : s)) : [...userSongs, song];
    saveUserSongs(userSongs);
    editingSlug = song.slug;
    dirty = false;
    persistDraft();
    renderList();
    updateUI();
    host.onUserSongsChanged(userSongs);
    message(`Uloženo: „${song.title}“. Najdeš ji v katalogu pod štítkem „Moje skladby“ i v trenažéru.`, 'ok');
  }

  // ---------- export / import ----------
  function downloadJson(): void {
    const song = collectSong();
    if (!song) return;
    const blob = new Blob([songToJson(song)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFileName(song);
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    message(`Stažen soubor ${exportFileName(song)}. Pro trvalé přidání ho přejmenuj na NN-${exportFileName(song)} a ukaž ho tátovi.`, 'ok');
  }

  async function copyJson(): Promise<void> {
    const song = collectSong();
    if (!song) return;
    const text = songToJson(song);
    const box = $('rec-fallback');
    const ta = $<HTMLTextAreaElement>('rec-fallback-text');
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      box.hidden = true;
      message('JSON je ve schránce.', 'ok');
      return;
    } catch {
      /* záloha níže */
    }
    ta.value = text;
    box.hidden = false;
    ta.focus({ preventScroll: true });
    ta.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    if (copied) {
      box.hidden = true;
      message('JSON je ve schránce.', 'ok');
    } else {
      message('Schránka není dostupná. Text je označený v poli níže – zkopíruj ho ručně (Ctrl+C).', 'err');
    }
  }

  async function importFile(file: File): Promise<void> {
    clearFeedback();
    let text: string;
    try {
      text = await file.text();
    } catch {
      message('Soubor se nepodařilo přečíst.', 'err');
      return;
    }
    const res = parseSongJson(text);
    if (!res.ok) {
      showErrors(res.errors);
      message(`Soubor „${file.name}“ není platná skladba:`, 'err');
      return;
    }
    if (recState !== 'idle') stopRecording();
    if (hasWork() && !(await askConfirm('Rozpracovaná skladba má neuložené změny. Opravdu ji nahradit načteným souborem?', 'Ano, nahradit'))) return;
    const s = res.song;
    resetEditor(songToMeta(s), s.notes.map((n) => ({ note: n.note, duration: n.duration })), null, s.chapters ?? []);
    dirty = true;
    persistDraft();
    const warn = res.warnings.length ? ` Upozornění: ${res.warnings.join(' ')}` : '';
    message(`Načteno „${s.title}“ (${plural(s.notes.length)}). Zatím je to jen v editoru – stiskni Uložit.${warn}`, 'ok');
    say($('rec-stage'), `Načteno ze souboru „${file.name}“.`);
  }

  // ---------- události ----------
  const tapHandler = (e: Event) => {
    const node = (e.target as Element).closest('.tongue-node');
    if (node) tapTongue(node);
  };
  svg.addEventListener('click', tapHandler);
  svg.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const node = (e.target as Element).closest('.tongue-node');
    if (!node) return;
    e.preventDefault();
    e.stopPropagation();
    tapTongue(node);
  });

  $$<HTMLButtonElement>('.rec-dur-btn').forEach((b) => b.addEventListener('click', () => setDuration(Number(b.dataset.dur))));
  $$('.rec-tap-btn').forEach((b) =>
    b.addEventListener('click', () => {
      tapMode = b.dataset.tap === 'insert' ? 'insert' : 'replace';
      updateUI();
    })
  );
  $('rec-del').addEventListener('click', () => {
    if (sel >= 0) commit(deleteNote(notes, sel), Math.min(sel, notes.length - 2));
  });
  $('rec-desel').addEventListener('click', () => {
    sel = -1;
    renderStrip();
    updateUI();
  });
  $('rec-undo').addEventListener('click', undoStep);
  $('rec-redo').addEventListener('click', redoStep);
  $('rec-clear').addEventListener('click', async () => {
    if (notes.length === 0) return;
    if (await askConfirm(`Opravdu smazat všech ${plural(notes.length)}? Vrátit je půjde tlačítkem Zpět.`, 'Ano, vymazat')) commit([], -1);
  });
  $('rec-play').addEventListener('click', () => {
    if (player.busy) {
      stopPlayback();
      return;
    }
    if (notes.length === 0) return;
    ensureAudio();
    player.setSong(notes, currentBpm());
    say($('rec-stage'), 'Přehrávám tvou skladbu…');
    player.start();
  });
  $('rec-start').addEventListener('click', () => void startRecording());
  $('rec-stop').addEventListener('click', stopRecording);

  $('rec-new').addEventListener('click', () => void newSong());
  const fileInput = $<HTMLInputElement>('rec-file');
  $('rec-import').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const f = fileInput.files && fileInput.files[0];
    if (f) void importFile(f);
    fileInput.value = '';
  });

  // formulář
  const onMetaInput = () => {
    dirty = true;
    updateSlugPreview();
    persistDraft();
  };
  [el.title, el.artist, el.category, el.difficulty, el.key, el.yt, el.tip].forEach((i) => i.addEventListener('input', onMetaInput));
  el.bpm.addEventListener('input', onMetaInput);
  $('rec-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveSong();
  });
  $('rec-download').addEventListener('click', downloadJson);
  $('rec-copy').addEventListener('click', () => void copyJson());

  // ---------- vložení not z textu ----------
  const pasteBox = $('rec-paste');
  const pasteText = $<HTMLTextAreaElement>('rec-paste-text');
  const FORMAT_LABEL = { jianpu: 'číslovaný zápis', letters: 'písmenný zápis', mixed: 'smíšený zápis (číslice i písmena)', none: '' };
  const PASTE_UI_SHIFT = 36;
  let pasteFit: ReturnType<typeof fitToDrum> | null = null;

  function fillChips(list: HTMLElement, items: { text: string; adj: boolean; label?: string }[], more: number): void {
    list.replaceChildren();
    for (const it of items) {
      const li = document.createElement('li');
      li.className = `rec-chip${it.adj ? ' is-adj' : ''}`;
      li.textContent = it.text;
      if (it.label) li.setAttribute('aria-label', it.label);
      list.appendChild(li);
    }
    if (more > 0) {
      const li = document.createElement('li');
      li.className = 'rec-chip rec-chip-more';
      li.textContent = typo(`… a dalších ${more}`);
      list.appendChild(li);
    }
  }

  function renderPaste(): void {
    const info = $('rec-paste-info');
    const warn = $('rec-paste-warn');
    const adj = $('rec-paste-adj');
    const pvWrap = $('rec-paste-pv-wrap');
    const raw = pasteText.value;
    warn.replaceChildren();
    warn.hidden = true;
    adj.hidden = true;
    pvWrap.hidden = true;
    pasteFit = null;
    pasteCount = 0;
    if (!raw.trim()) {
      say(info, 'Vlož text s notami a hned uvidíš, jak ho buben zahraje.');
      $('rec-paste-shift').textContent = '';
    } else {
      const parsed = parseNotation(raw);
      if (parsed.warnings.length > 0) {
        for (const w of parsed.warnings) {
          const li = document.createElement('li');
          li.textContent = typo(w);
          warn.appendChild(li);
        }
        warn.hidden = false;
      }
      if (parsed.notes.length === 0) {
        say(info, 'Nenašel jsem žádné noty. Zkus třeba „1 2 3 4 5“ nebo „C4 D4 E4“.');
        $('rec-paste-shift').textContent = '';
      } else {
        const fit = fitToDrum(parsed.notes, pasteShift === null ? {} : { shift: pasteShift });
        pasteFit = fit;
        pasteCount = fit.notes.length;
        say(
          info,
          `Rozpoznáno: ${FORMAT_LABEL[parsed.format]}, ${plural(fit.notes.length)}; na bubnu přesně sedí ${fit.exactCount}` +
            (fit.adjusted.length > 0 ? `, ${fit.adjusted.length} jsem upravil na nejbližší tón.` : '.')
        );
        $('rec-paste-shift').textContent = typo(`${shiftLabel(fit.shift)}${pasteShift === null ? ' (automaticky)' : ''}`);
        if (fit.adjusted.length > 0) {
          $('rec-paste-adj-lbl').textContent = typo('Upravené tóny (pořadí: původní → na bubnu):');
          fillChips(
            $('rec-paste-adj-list'),
            fit.adjusted.slice(0, 30).map((a) => ({
              text: `${a.index + 1}: ${a.original} → ${a.token}`,
              adj: true,
              label: `Tón ${a.index + 1}: ${a.original} upraven na ${a.token}`
            })),
            fit.adjusted.length - 30
          );
          adj.hidden = false;
        }
        const adjIdx = new Set(fit.adjusted.map((a) => a.index));
        const PV = 80;
        fillChips(
          $('rec-paste-pv'),
          fit.notes.slice(0, PV).map((n, i) => ({ text: adjIdx.has(i) ? `≈${n.note}` : n.note, adj: adjIdx.has(i) })),
          fit.notes.length - PV
        );
        pvWrap.hidden = false;
      }
    }
    $<HTMLButtonElement>('rec-paste-down').disabled = pasteFit === null || pasteFit.shift <= -PASTE_UI_SHIFT;
    $<HTMLButtonElement>('rec-paste-up').disabled = pasteFit === null || pasteFit.shift >= PASTE_UI_SHIFT;
    $<HTMLButtonElement>('rec-paste-auto').disabled = pasteShift === null;
    $('rec-paste-append-row').hidden = notes.length === 0;
    updateUI();
  }

  function openPaste(): void {
    if (recState !== 'idle') return;
    stopPlayback();
    pasteBox.hidden = false;
    $('rec-paste-open').setAttribute('aria-expanded', 'true');
    renderPaste();
    pasteBox.scrollIntoView({ block: 'nearest' });
    pasteText.focus({ preventScroll: true });
  }

  function closePaste(): void {
    pasteBox.hidden = true;
    $('rec-paste-open').setAttribute('aria-expanded', 'false');
    $('rec-paste-open').focus({ preventScroll: true });
  }

  function nudgeShift(delta: number): void {
    if (!pasteFit) return;
    pasteShift = Math.max(-PASTE_UI_SHIFT, Math.min(PASTE_UI_SHIFT, pasteFit.shift + delta));
    renderPaste();
  }

  function applyPaste(): void {
    if (!pasteFit || pasteFit.notes.length === 0 || recState !== 'idle') return;
    const add: DraftNote[] = pasteFit.notes.map((n) => ({ note: n.note, duration: n.duration }));
    const append = $<HTMLInputElement>('rec-paste-append').checked && notes.length > 0;
    commit(append ? [...notes, ...add] : add, -1);
    const n = add.length;
    pasteText.value = '';
    pasteShift = null;
    renderPaste();
    pasteBox.hidden = true;
    $('rec-paste-open').setAttribute('aria-expanded', 'false');
    say($('rec-stage'), `Vloženo ${plural(n)}. Poslechni si je a dolaď rytmus – Zpět to vrátí.`);
    message(`Vloženo ${plural(n)} z textu. Dolaď délky tónů a ulož skladbu.`, 'ok');
    strip.scrollIntoView({ block: 'nearest' });
  }

  $('rec-paste-open').addEventListener('click', openPaste);
  $('rec-paste-close').addEventListener('click', closePaste);
  $('rec-paste-cancel').addEventListener('click', closePaste);
  $('rec-paste-apply').addEventListener('click', applyPaste);
  $('rec-paste-down').addEventListener('click', () => nudgeShift(-1));
  $('rec-paste-up').addEventListener('click', () => nudgeShift(1));
  $('rec-paste-auto').addEventListener('click', () => {
    pasteShift = null;
    renderPaste();
  });
  pasteText.addEventListener('input', () => {
    pasteShift = null;
    renderPaste();
  });
  pasteBox.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePaste();
  });

  // ---------- start ----------
  restoreDraft();
  renderStrip();
  renderList();
  updateUI();
  say($('rec-stage'), editingSlug ? 'Pokračuješ v rozpracované skladbě.' : 'Klepej na jazyky a přidávej tóny.');

  return {
    refresh() {
      renderStrip();
      renderList();
      updateUI();
    },
    leave() {
      if (recState !== 'idle') stopRecording();
      stopPlayback();
    },
    getSongs: () => userSongs
  };
}
