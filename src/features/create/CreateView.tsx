import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Mic,
  MicOff,
  Music2,
  Play,
  Plus,
  Redo2,
  Save,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { NoteToken } from '../../lib/drumConfig';
import { fitToDrum, parse as parseNotation, shiftLabel } from '../../lib/notationImport';
import { ALLOWED_DURATIONS, onsetsToNotes, type TimedHit } from '../../lib/quantize';
import { slugify, uniqueSlug } from '../../lib/slug';
import type { Song, SongCategory, SongNote } from '../../lib/songs';
import { validateSongData } from '../../lib/songSchema.mjs';
import { UndoStack } from '../../lib/undoStack';
import { getDrumRuntime } from '../../core/runtime/DrumStudioRuntime';
import { buildSongShareUrl } from '../../core/storage/songShareUrl';
import { TongueDrumCanvas } from '../../components/TongueDrumCanvas';
import { ACCENT_THEMES, useProfileStore } from '../../store/useProfileStore';
import { useStudioStore } from '../../store/useStudioStore';

const AI_SYSTEM_PROMPT = `Jsi hudební aranžér specializovaný na 15tónový ocelový tongue drum Shamann 14" C-Major (rozsah E3 až E5, 440 Hz).
Tvým úkolem je převést požadovanou melodii do přesného JSON souboru pro aplikaci BORKK'S TONGUE DRUM STUDIO.

Přísná pravidla nástroje:
1. Buben má pouze 15 diatonických tónů v C dur / A moll (žádné půltóny #/b):
   - Spodní oktáva: "3." (E3), "4." (F3), "5." (G3), "6." (A3), "7." (H3)
   - Střední oktáva: "1" (C4), "2" (D4), "3" (E4), "4" (F4), "5" (G4), "6" (A4), "7" (H4)
   - Horní oktáva: "1°" (C5), "2°" (D5), "3°" (E5)
2. Transponuj do C dur nebo A moll tak, aby melodie seděla přesně na těchto 15 tónů.
3. Délky duration v dobách: 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4.
4. Vrať výhradně čistý validní JSON bez markdown značek v této struktuře:
{
  "slug": "nazev-skladby",
  "title": "Název skladby",
  "artist": "Autor",
  "category": "hry",
  "difficulty": 1,
  "key": "C dur",
  "bpm": 90,
  "youtubeId": "",
  "youtubeSearch": "hledaný dotaz",
  "chapters": [{ "time": 0, "label": "Hlavní motiv" }],
  "tip": "Krátký praktický tip.",
  "notes": [{ "note": "1", "duration": 1 }, { "note": "3", "duration": 1 }]
}

Požadovaná skladba: `;

type CreateTab = 'editor' | 'text' | 'ai';

export function CreateView() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<CreateTab>('editor');

  const userSongs = useStudioStore((s) => s.userSongs);
  const builtinSongs = useStudioStore((s) => s.builtinSongs);
  const snap = useStudioStore((s) => s.snapshot);
  const settings = snap.settings;
  const saveUserSong = useStudioStore((s) => s.saveUserSong);
  const deleteUserSong = useStudioStore((s) => s.deleteUserSong);
  const selectSongForLearn = useStudioStore((s) => s.selectSongForLearn);
  const strikeToken = useStudioStore((s) => s.strikeToken);

  const activeProfile = useProfileStore(
    (s) => s.profiles.find((p) => p.id === s.activeProfileId) ?? s.profiles[0]!
  );
  const theme = ACCENT_THEMES[activeProfile.accent];

  // Editor state
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('Vlastní tvorba');
  const [category, setCategory] = useState<SongCategory>('hry');
  const [difficulty, setDifficulty] = useState<1 | 2 | 3>(1);
  const [songKey, setSongKey] = useState<'C dur' | 'A moll'>('C dur');
  const [bpm, setBpm] = useState(90);
  const [tip, setTip] = useState('Hraj uvolněně oběma paličkami.');
  const [notes, setNotes] = useState<SongNote[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [activeDur, setActiveDur] = useState<number>(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Mic recording
  const [recording, setRecording] = useState(false);
  const recordedHitsRef = useRef<TimedHit[]>([]);
  const undoRef = useRef(new UndoStack<SongNote[]>(60));

  // Preview playback
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const previewTimersRef = useRef<number[]>([]);
  const [flashState, setFlashState] = useState<{ token: NoteToken | null; seq: number }>({
    token: null,
    seq: 0,
  });

  // Text import
  const [textInput, setTextInput] = useState('');
  const [manualShift, setManualShift] = useState<number | null>(null);

  // AI JSON import
  const [aiJsonText, setAiJsonText] = useState('');
  const [promptCopied, setPromptCopied] = useState(false);

  const flashNotice = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 3200);
  };

  // Stop preview timers on unmount
  useEffect(() => {
    return () => {
      previewTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Capture mic hits when recording
  useEffect(() => {
    if (!recording) return;
    const runtime = getDrumRuntime();
    const unsub = runtime.onHit((evt) => {
      if (evt.source !== 'mic') return;
      recordedHitsRef.current.push({ token: evt.token, time: performance.now() });
      setFlashState((prev) => ({ token: evt.token, seq: prev.seq + 1 }));
    });
    return unsub;
  }, [recording]);

  const commitNotes = (next: SongNote[]) => {
    undoRef.current.record(notes);
    setNotes(next);
  };

  const handleDrumStrike = (tok: NoteToken, vel: number) => {
    strikeToken(tok, vel, 'pointer');
    if (selectedIdx !== null && selectedIdx >= 0 && selectedIdx < notes.length) {
      const next = notes.map((n, i) => (i === selectedIdx ? { ...n, note: tok } : n));
      commitNotes(next);
    } else {
      commitNotes([...notes, { note: tok, duration: activeDur }]);
    }
  };

  const handleToggleMicRecord = async () => {
    const runtime = getDrumRuntime();
    if (!recording) {
      recordedHitsRef.current = [];
      const st = await runtime.startMic();
      if (st === 'active') {
        setRecording(true);
      }
    } else {
      setRecording(false);
      runtime.stopMic();
      if (recordedHitsRef.current.length > 0) {
        const quantized = onsetsToNotes(recordedHitsRef.current, bpm) as SongNote[];
        commitNotes([...notes, ...quantized]);
      }
    }
  };

  const handlePreview = () => {
    if (previewPlaying) {
      previewTimersRef.current.forEach((id) => window.clearTimeout(id));
      previewTimersRef.current = [];
      setPreviewPlaying(false);
      return;
    }
    if (notes.length === 0) return;
    const runtime = getDrumRuntime();
    void runtime.unlockAudio();
    setPreviewPlaying(true);
    let offsetMs = 0;
    const beatMs = 60000 / bpm;
    previewTimersRef.current = [];
    notes.forEach((n) => {
      const id = window.setTimeout(() => {
        runtime.audio.playToken(n.note, 0.85);
        setFlashState((p) => ({ token: n.note, seq: p.seq + 1 }));
      }, offsetMs);
      previewTimersRef.current.push(id);
      offsetMs += n.duration * beatMs;
    });
    const endId = window.setTimeout(() => setPreviewPlaying(false), offsetMs + 250);
    previewTimersRef.current.push(endId);
  };

  const buildCurrentSong = (): Song | null => {
    const cleanTitle = title.trim();
    if (!cleanTitle || notes.length === 0) {
      setErrorMsg(t('create.validationError'));
      return null;
    }
    const existingSlugs = new Set([
      ...builtinSongs.map((s) => s.slug),
      ...userSongs.filter((s) => s.slug !== editingSlug).map((s) => s.slug),
    ]);
    const slug = editingSlug ?? uniqueSlug(slugify(cleanTitle), existingSlugs);
    return {
      slug,
      title: cleanTitle,
      artist: artist.trim() || 'Vlastní tvorba',
      category,
      difficulty,
      key: songKey,
      bpm: Math.max(40, Math.min(200, Math.round(bpm))),
      youtubeId: '',
      youtubeSearch: `${cleanTitle} tongue drum`,
      chapters: [{ time: 0, label: 'Hlavní motiv' }],
      tip: tip.trim() || 'Hraj plynule oběma paličkami.',
      notes,
    };
  };

  const handleSave = () => {
    const song = buildCurrentSong();
    if (!song) return;
    saveUserSong(song);
    setEditingSlug(song.slug);
    flashNotice(t('create.savedNotice'));
  };

  const handleDownloadJson = () => {
    const song = buildCurrentSong();
    if (!song) return;
    const blob = new Blob([JSON.stringify(song, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${song.slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadForEdit = (s: Song) => {
    setEditingSlug(s.slug);
    setTitle(s.title);
    setArtist(s.artist);
    setCategory(s.category);
    setDifficulty(s.difficulty);
    setSongKey(s.key === 'A moll' ? 'A moll' : 'C dur');
    setBpm(s.bpm);
    setTip(s.tip);
    setNotes([...s.notes]);
    setSelectedIdx(null);
    setTab('editor');
  };

  const handleNewSong = () => {
    setEditingSlug(null);
    setTitle('');
    setArtist('Vlastní tvorba');
    setNotes([]);
    setSelectedIdx(null);
    setErrorMsg(null);
  };

  // Text notation live preview
  const textParsed = useMemo(() => {
    if (!textInput.trim()) return null;
    const p = parseNotation(textInput);
    const fit = fitToDrum(p.notes, manualShift !== null ? { shift: manualShift } : undefined);
    return { parsed: p, fit };
  }, [textInput, manualShift]);

  // AI JSON live validation
  const aiValidation = useMemo(() => {
    const trimmed = aiJsonText.trim();
    if (!trimmed) return null;
    try {
      const clean = trimmed.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const obj = JSON.parse(clean) as unknown;
      const res = validateSongData(obj);
      return { ok: res.errors.length === 0, errors: res.errors, song: obj as Song, count: res.toneCount };
    } catch (e) {
      return {
        ok: false,
        errors: [e instanceof Error ? e.message : 'Neplatný JSON'],
        song: null,
        count: 0,
      };
    }
  }, [aiJsonText]);

  const handleSaveAiSong = () => {
    if (!aiValidation || !aiValidation.ok || !aiValidation.song) return;
    saveUserSong(aiValidation.song);
    setAiJsonText('');
    flashNotice(t('create.savedNotice'));
    selectSongForLearn(aiValidation.song.slug, 'practice');
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-3 sm:p-4">
      {/* Header */}
      <div className="bbs-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div>
          <div className="flex items-center gap-2">
            <Music2 className={`h-5 w-5 ${theme.textClass}`} />
            <h2 className="text-lg font-black text-white">{t('create.title')}</h2>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">{t('create.subtitle')}</p>
        </div>

        {/* Mode Subtabs */}
        <div className="flex flex-wrap gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
          {(
            [
              { id: 'editor', icon: Music2, label: 'create.tabs.editor' },
              { id: 'text', icon: FileText, label: 'create.tabs.textImport' },
              { id: 'ai', icon: Sparkles, label: 'create.tabs.aiImport' },
            ] as const
          ).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                tab === id
                  ? theme.buttonClass
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t(label)}</span>
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200">
          <Check className="h-4 w-4" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Saved Custom Songs */}
      <div className="bbs-panel space-y-2.5 rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-zinc-200">
            {t('create.savedTitle')} ({userSongs.length})
          </h3>
          <button
            type="button"
            onClick={handleNewSong}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-bold text-zinc-200 hover:border-cyan-400"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('create.newSong')}</span>
          </button>
        </div>

        {userSongs.length === 0 ? (
          <p className="text-xs text-zinc-500">{t('create.savedEmpty')}</p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {userSongs.map((s) => (
              <div
                key={s.slug}
                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-black text-zinc-100">{s.title}</div>
                  <div className="text-[10px] text-zinc-400">
                    {s.bpm} BPM • {t('common.notesCount', { count: s.notes.length })}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => selectSongForLearn(s.slug, 'practice')}
                    className={`rounded-lg px-2 py-1 text-[10px] font-black ${theme.buttonClass}`}
                  >
                    {t('create.playInLearn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLoadForEdit(s)}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] font-bold text-zinc-300 hover:text-white"
                  >
                    {t('create.edit')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const url = buildSongShareUrl(s);
                      void navigator.clipboard?.writeText(url);
                      flashNotice(t('v3.share.copied'));
                    }}
                    title={t('v3.share.copyLink')}
                    aria-label={t('v3.share.copyLink')}
                    className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 p-1 text-cyan-300 hover:bg-cyan-500/20"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteUserSong(s.slug)}
                    aria-label={t('create.delete')}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1: EDITOR & RECORDER */}
      {tab === 'editor' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="bbs-panel flex flex-col items-center justify-center rounded-2xl p-4 lg:col-span-5">
            <TongueDrumCanvas
              accentHex={theme.hex}
              mirrored={settings.mirrored}
              labelMode={settings.labelMode}
              ornament={settings.ornament}
              heardToken={snap.micHeard?.token ?? null}
              flashToken={flashState.token}
              flashSeq={flashState.seq}
              compact
              onStrike={handleDrumStrike}
            />
          </div>

          <div className="bbs-panel space-y-4 rounded-2xl p-4 lg:col-span-7">
            {/* Recording & Transport */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleToggleMicRecord()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black ${
                  recording
                    ? 'animate-pulse bg-rose-500 text-white'
                    : 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                }`}
              >
                {recording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                <span>{recording ? t('create.micStop') : t('create.micRecord')}</span>
              </button>

              <button
                type="button"
                onClick={handlePreview}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black ${theme.buttonClass}`}
              >
                {previewPlaying ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{previewPlaying ? t('create.previewStop') : t('create.previewPlay')}</span>
              </button>

              <button
                type="button"
                disabled={!undoRef.current.canUndo}
                onClick={() => {
                  const prev = undoRef.current.undo(notes);
                  if (prev) setNotes(prev);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs font-bold text-zinc-200 disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>{t('create.undo')}</span>
              </button>

              <button
                type="button"
                disabled={!undoRef.current.canRedo}
                onClick={() => {
                  const next = undoRef.current.redo(notes);
                  if (next) setNotes(next);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs font-bold text-zinc-200 disabled:opacity-40"
              >
                <Redo2 className="h-3.5 w-3.5" />
                <span>{t('create.redo')}</span>
              </button>

              <button
                type="button"
                disabled={notes.length === 0}
                onClick={() => {
                  commitNotes([]);
                  setSelectedIdx(null);
                }}
                className="ml-auto inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-xs font-bold text-rose-300 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t('create.clearNotes')}</span>
              </button>
            </div>

            {/* Duration selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-zinc-300">
                <span>{t('create.durationLabel')}</span>
                {selectedIdx !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      commitNotes(notes.filter((_, i) => i !== selectedIdx));
                      setSelectedIdx(null);
                    }}
                    className="text-rose-400 hover:underline"
                  >
                    {t('create.deleteSelectedNote')}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALLOWED_DURATIONS.map((d) => {
                  const isActive =
                    selectedIdx !== null ? notes[selectedIdx]?.duration === d : activeDur === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setActiveDur(d);
                        if (selectedIdx !== null && notes[selectedIdx]) {
                          commitNotes(
                            notes.map((n, i) => (i === selectedIdx ? { ...n, duration: d } : n))
                          );
                        }
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${
                        isActive
                          ? theme.buttonClass
                          : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Recorded Notes Strip */}
            <div className="flex min-h-[58px] flex-wrap gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/90 p-2.5">
              {notes.map((n, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedIdx(selectedIdx === idx ? null : idx)}
                  className={`flex flex-col items-center rounded-lg border px-2 py-1 font-mono text-xs ${
                    selectedIdx === idx
                      ? 'border-cyan-400 bg-cyan-500/20 text-white'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-zinc-600'
                  }`}
                >
                  <span className="font-black">{n.note}</span>
                  <span className="text-[9px] text-zinc-400">{n.duration}</span>
                </button>
              ))}
            </div>

            {/* Metadata Form */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1 text-xs">
                <span className="font-bold text-zinc-300">{t('create.metaTitle')} *</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-bold text-zinc-300">{t('create.metaArtist')}</span>
                <input
                  type="text"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-bold text-zinc-300">{t('create.metaBpm')}</span>
                <input
                  type="number"
                  min={40}
                  max={200}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-zinc-100"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-bold text-zinc-300">{t('create.metaCategory')}</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SongCategory)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                >
                  <option value="hry">{t('learn.categories.hry')}</option>
                  <option value="filmy">{t('learn.categories.filmy')}</option>
                  <option value="rock">{t('learn.categories.rock')}</option>
                  <option value="klasika">{t('learn.categories.klasika')}</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-bold text-zinc-300">{t('create.metaDifficulty')}</span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(Number(e.target.value) as 1 | 2 | 3)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                >
                  <option value={1}>{t('learn.difficulty1')}</option>
                  <option value={2}>{t('learn.difficulty2')}</option>
                  <option value={3}>{t('learn.difficulty3')}</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-bold text-zinc-300">{t('create.metaKey')}</span>
                <select
                  value={songKey}
                  onChange={(e) => setSongKey(e.target.value as 'C dur' | 'A moll')}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                >
                  <option value="C dur">C dur</option>
                  <option value="A moll">A moll</option>
                </select>
              </label>
              <label className="space-y-1 text-xs sm:col-span-2 lg:col-span-3">
                <span className="font-bold text-zinc-300">{t('create.metaTip')}</span>
                <input
                  type="text"
                  value={tip}
                  onChange={(e) => setTip(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSave}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black ${theme.buttonClass}`}
              >
                <Save className="h-3.5 w-3.5" />
                <span>{t('create.saveBtn')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t('create.downloadJson')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TEXT NOTATION IMPORT */}
      {tab === 'text' && (
        <div className="bbs-panel space-y-3 rounded-2xl p-4">
          <p className="text-xs text-zinc-300">{t('create.textImportDesc')}</p>
          <textarea
            rows={5}
            value={textInput}
            onChange={(e) => {
              setTextInput(e.target.value);
              setManualShift(null);
            }}
            placeholder={t('create.textImportPlaceholder')}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 font-mono text-xs text-zinc-100"
          />

          {textParsed && textParsed.fit.notes.length > 0 && (
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-cyan-300">
                  {t('create.textImportDetected', {
                    count: textParsed.fit.notes.length,
                    exact: textParsed.fit.exactCount,
                    shift: shiftLabel(textParsed.fit.shift),
                  })}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setManualShift((textParsed.fit.shift ?? 0) - 1)}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-xs font-bold"
                  >
                    −1
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualShift((textParsed.fit.shift ?? 0) + 1)}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-xs font-bold"
                  >
                    +1
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {textParsed.fit.notes.slice(0, 80).map((n, i) => (
                  <span
                    key={i}
                    className="rounded bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-200"
                  >
                    {n.note}
                  </span>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  commitNotes(textParsed.fit.notes as SongNote[]);
                  setTab('editor');
                }}
                className={`rounded-xl px-4 py-2 text-xs font-black ${theme.buttonClass}`}
              >
                {t('create.textImportApply')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AI SONG GENERATOR (JSON) */}
      {tab === 'ai' && (
        <div className="bbs-panel space-y-3 rounded-2xl p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-black text-white">
                <FileCode2 className={`h-4 w-4 ${theme.textClass}`} />
                <span>{t('create.aiPromptTitle')}</span>
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">{t('create.aiPromptDesc')}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(AI_SYSTEM_PROMPT);
                setPromptCopied(true);
                window.setTimeout(() => setPromptCopied(false), 2600);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black ${theme.buttonClass}`}
            >
              {promptCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{promptCopied ? t('create.aiPromptCopied') : t('create.copyAiPrompt')}</span>
            </button>
          </div>

          <textarea
            rows={10}
            value={aiJsonText}
            onChange={(e) => setAiJsonText(e.target.value)}
            placeholder={t('create.aiJsonPlaceholder')}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 font-mono text-xs text-zinc-100"
          />

          {aiValidation && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                aiValidation.ok
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
              }`}
            >
              {aiValidation.ok ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">
                    {t('create.aiValidOk', { count: aiValidation.count })}
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveAiSong}
                    className={`rounded-xl px-4 py-1.5 text-xs font-black ${theme.buttonClass}`}
                  >
                    {t('create.aiValidateAndSave')}
                  </button>
                </div>
              ) : (
                <div>
                  <div className="font-bold">{t('create.aiInvalid')}</div>
                  <ul className="mt-1 list-disc pl-4 text-[11px]">
                    {aiValidation.errors.slice(0, 6).map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
