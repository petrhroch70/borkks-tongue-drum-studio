import {
  Award,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Flame,
  FlipHorizontal2,
  Gamepad2,
  GraduationCap,
  Headphones,
  Mic,
  MicOff,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Search,
  Star,
  Timer,
  Trophy,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { handFor, TONGUE_BY_TOKEN, type NoteToken } from '../../lib/drumConfig';
import type { Song } from '../../lib/songs';
import {
  buildScheduledNotes,
  computeAccuracyPercent,
  computeSessionXp,
  gradeTimingDelta,
  scoreForGrade,
  starsForAccuracy,
  type HitGrade,
  type LearnMode,
  type LearnSessionResult,
} from '../../core/learn/LearnEngine';
import { getDrumRuntime } from '../../core/runtime/DrumStudioRuntime';
import { HelpTooltip } from '../../components/HelpTooltip';
import {
  TongueDrumCanvas,
  type ActiveApproachRing,
} from '../../components/TongueDrumCanvas';
import { ACCENT_THEMES, useProfileStore } from '../../store/useProfileStore';
import { useStudioStore } from '../../store/useStudioStore';

type CatFilter = 'all' | 'hry' | 'filmy' | 'rock' | 'klasika' | 'user';

const APPROACH_WINDOW_SEC = 1.35;

export function LearnView() {
  const { t } = useTranslation();

  const builtinSongs = useStudioStore((s) => s.builtinSongs);
  const warmups = useStudioStore((s) => s.warmups);
  const userSongs = useStudioStore((s) => s.userSongs);
  const selectedSongSlug = useStudioStore((s) => s.selectedSongSlug);
  const preferredLearnMode = useStudioStore((s) => s.preferredLearnMode);
  const records = useStudioStore((s) => s.records);
  const snap = useStudioStore((s) => s.snapshot);
  const settings = snap.settings;

  const selectSongForLearn = useStudioStore((s) => s.selectSongForLearn);
  const strikeToken = useStudioStore((s) => s.strikeToken);
  const unlockAudio = useStudioStore((s) => s.unlockAudio);
  const updateSettings = useStudioStore((s) => s.updateSettings);
  const toggleMic = useStudioStore((s) => s.toggleMic);
  const recordLearnSession = useStudioStore((s) => s.recordLearnSession);
  const toggleMastered = useStudioStore((s) => s.toggleMastered);

  const activeProfile = useProfileStore(
    (s) => s.profiles.find((p) => p.id === s.activeProfileId) ?? s.profiles[0]!
  );
  const theme = ACCENT_THEMES[activeProfile.accent];

  // Catalog filters
  const [catFilter, setCatFilter] = useState<CatFilter>('all');
  const [diffFilter, setDiffFilter] = useState<0 | 1 | 2 | 3>(0);
  const [search, setSearch] = useState('');

  // Playback / Learn state
  const [mode, setMode] = useState<LearnMode>(preferredLearnMode);
  const [speedPct, setSpeedPct] = useState(100);
  const [loopAll, setLoopAll] = useState(false);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [abSelecting, setAbSelecting] = useState(false);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);

  const [running, setRunning] = useState(false);
  const [countdown, setCountdown] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [approachRings, setApproachRings] = useState<ActiveApproachRing[]>([]);
  const [flashState, setFlashState] = useState<{ token: NoteToken | null; seq: number }>({
    token: null,
    seq: 0,
  });

  // Arcade & Practice live score
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [counts, setCounts] = useState({ perfect: 0, great: 0, good: 0, miss: 0 });
  const [lastGrade, setLastGrade] = useState<{ grade: HitGrade; id: number } | null>(null);
  const [sessionResult, setSessionResult] = useState<LearnSessionResult | null>(null);

  const noteStripRef = useRef<HTMLDivElement | null>(null);

  // Sync preferred mode when navigated from Guide warmups
  useEffect(() => {
    setMode(preferredLearnMode);
  }, [preferredLearnMode]);

  const allSelectableSongs = useMemo<Song[]>(
    () => [...userSongs, ...builtinSongs, ...warmups],
    [userSongs, builtinSongs, warmups]
  );

  const catalogSongs = useMemo<Song[]>(() => {
    const q = search.trim().toLowerCase();
    const list: Song[] = catFilter === 'user' ? userSongs : [...userSongs, ...builtinSongs];
    return list.filter((s) => {
      if (catFilter !== 'all' && catFilter !== 'user' && s.category !== catFilter) return false;
      if (diffFilter > 0 && s.difficulty !== diffFilter) return false;
      if (q && !`${s.title} ${s.artist}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [builtinSongs, userSongs, catFilter, diffFilter, search]);

  const activeSong = useMemo<Song>(() => {
    return (
      allSelectableSongs.find((s) => s.slug === selectedSongSlug) ??
      builtinSongs[0]!
    );
  }, [allSelectableSongs, selectedSongSlug, builtinSongs]);

  const schedule = useMemo(() => buildScheduledNotes(activeSong), [activeSong]);

  const rangeStart = loopA !== null && loopB !== null ? Math.min(loopA, loopB) : 0;
  const rangeEnd =
    loopA !== null && loopB !== null
      ? Math.min(schedule.notes.length - 1, Math.max(loopA, loopB))
      : Math.max(0, schedule.notes.length - 1);

  // Refs for real-time 60 FPS loop & mic/pointer event handlers
  const runningRef = useRef(false);
  const countdownRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const songClockRef = useRef(0); // song seconds at 100% speed
  const lastFrameMsRef = useRef(0);
  const resolvedSetRef = useRef<Set<number>>(new Set());
  const triggeredDemoSetRef = useRef<Set<number>>(new Set());
  const lastMetronomeBeatRef = useRef(-1);

  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const maxComboRef = useRef(0);
  const countsRef = useRef({ perfect: 0, great: 0, good: 0, miss: 0 });
  const currentIdxRef = useRef(0);
  const modeRef = useRef(mode);
  const speedRef = useRef(speedPct / 100);
  const loopAllRef = useRef(loopAll);
  const metronomeRef = useRef(metronomeOn);
  const rangeRef = useRef({ start: rangeStart, end: rangeEnd });
  const micLatencyRef = useRef(settings.micLatencyOffsetMs / 1000);

  modeRef.current = mode;
  speedRef.current = speedPct / 100;
  loopAllRef.current = loopAll;
  metronomeRef.current = metronomeOn;
  rangeRef.current = { start: rangeStart, end: rangeEnd };
  micLatencyRef.current = settings.micLatencyOffsetMs / 1000;

  const stopPlayback = useCallback((resetPosition = false) => {
    runningRef.current = false;
    setRunning(false);
    setCountdown(null);
    setApproachRings([]);
    if (countdownRef.current !== null) {
      window.clearTimeout(countdownRef.current);
      countdownRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (resetPosition) {
      const startI = rangeRef.current.start;
      currentIdxRef.current = startI;
      setCurrentIdx(startI);
      songClockRef.current = schedule.notes[startI]?.startSec ?? 0;
      resolvedSetRef.current.clear();
      triggeredDemoSetRef.current.clear();
      lastMetronomeBeatRef.current = -1;
    }
  }, [schedule.notes]);

  // Reset when changing song
  useEffect(() => {
    stopPlayback(true);
    setLoopA(null);
    setLoopB(null);
    setAbSelecting(false);
    setScore(0);
    setCombo(0);
    setCounts({ perfect: 0, great: 0, good: 0, miss: 0 });
    setLastGrade(null);
    setSessionResult(null);
    scoreRef.current = 0;
    comboRef.current = 0;
    maxComboRef.current = 0;
    countsRef.current = { perfect: 0, great: 0, good: 0, miss: 0 };
    currentIdxRef.current = 0;
    setCurrentIdx(0);
  }, [activeSong.slug, stopPlayback]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopPlayback(false);
      getDrumRuntime().setExpectedMicTokenGetter(null);
    };
  }, [stopPlayback]);

  // Keep expected token synced for MicPitchEngine octave-error protection
  useEffect(() => {
    const runtime = getDrumRuntime();
    runtime.setExpectedMicTokenGetter(() => {
      const note = schedule.notes[currentIdxRef.current];
      return note?.note;
    });
    return () => runtime.setExpectedMicTokenGetter(null);
  }, [schedule.notes]);

  // Scroll note strip horizontally inside its own container only (never scrolls window!)
  useEffect(() => {
    const strip = noteStripRef.current;
    if (!strip) return;
    const chip = strip.querySelector<HTMLElement>(`[data-step="${currentIdx}"]`);
    if (!chip) return;
    const targetLeft = chip.offsetLeft - strip.clientWidth / 2 + chip.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [currentIdx]);

  const finishSession = useCallback(
    (playedMode: LearnMode) => {
      stopPlayback(false);
      if (playedMode === 'demo') return;

      const totalNotes = Math.max(1, rangeRef.current.end - rangeRef.current.start + 1);
      const c = countsRef.current;
      const accuracyPercent =
        playedMode === 'conductor'
          ? 100
          : computeAccuracyPercent({
              perfectCount: c.perfect,
              greatCount: c.great,
              goodCount: c.good,
              totalNotes,
            });
      const stars = starsForAccuracy(accuracyPercent);
      const xpEarned = computeSessionXp(accuracyPercent, totalNotes, playedMode);

      const res: LearnSessionResult = {
        songSlug: activeSong.slug,
        songTitle: activeSong.title,
        mode: playedMode,
        score: scoreRef.current,
        accuracyPercent,
        stars,
        maxCombo: maxComboRef.current,
        perfectCount: c.perfect,
        greatCount: c.great,
        goodCount: c.good,
        missCount: c.miss,
        totalNotes,
        xpEarned,
        isNewRecord: false,
        completedAt: Date.now(),
      };

      const { isNewRecord } = recordLearnSession(res);
      setSessionResult({ ...res, isNewRecord });
      if (stars >= 2) {
        getDrumRuntime().playUiCue('fanfare');
      }
    },
    [activeSong.slug, activeSong.title, recordLearnSession, stopPlayback]
  );

  const registerGrade = useCallback((grade: HitGrade) => {
    const nextCounts = { ...countsRef.current };
    if (grade === 'perfect') nextCounts.perfect += 1;
    else if (grade === 'great') nextCounts.great += 1;
    else if (grade === 'good') nextCounts.good += 1;
    else nextCounts.miss += 1;
    countsRef.current = nextCounts;
    setCounts(nextCounts);

    const nextCombo = grade === 'miss' ? 0 : comboRef.current + 1;
    comboRef.current = nextCombo;
    setCombo(nextCombo);

    if (nextCombo > maxComboRef.current) {
      maxComboRef.current = nextCombo;
    }

    const pts = scoreForGrade(grade, nextCombo);
    scoreRef.current += pts;
    setScore(scoreRef.current);
    setLastGrade({ grade, id: Date.now() + Math.random() });
  }, []);

  // Main 60 FPS loop for Arcade, Demo, and Conductor
  const runClockLoop = useCallback(() => {
    const runtime = getDrumRuntime();
    const notes = schedule.notes;

    const frame = (nowMs: number) => {
      if (!runningRef.current) return;
      const dtReal = Math.min(0.1, (nowMs - lastFrameMsRef.current) / 1000);
      lastFrameMsRef.current = nowMs;
      songClockRef.current += dtReal * speedRef.current;

      const tSong = songClockRef.current;
      const { start, end } = rangeRef.current;
      const curMode = modeRef.current;

      // Metronome pulse
      if (metronomeRef.current && tSong >= 0) {
        const beatIdx = Math.floor((tSong * activeSong.bpm) / 60);
        if (beatIdx !== lastMetronomeBeatRef.current) {
          lastMetronomeBeatRef.current = beatIdx;
          runtime.playMetronome(beatIdx % 4 === 0);
        }
      }

      if (curMode === 'arcade') {
        const rings: ActiveApproachRing[] = [];
        let firstUnresolved = end + 1;

        for (let i = start; i <= end; i += 1) {
          const item = notes[i];
          if (!item) continue;
          if (resolvedSetRef.current.has(i)) continue;
          if (firstUnresolved > end) firstUnresolved = i;

          const timeUntil = (item.startSec - tSong) / speedRef.current;
          if (timeUntil < -0.35) {
            // Missed note
            resolvedSetRef.current.add(i);
            registerGrade('miss');
          } else if (timeUntil <= APPROACH_WINDOW_SEC && timeUntil >= -0.25) {
            const prog = Math.max(0, Math.min(1, 1 - timeUntil / APPROACH_WINDOW_SEC));
            rings.push({ token: item.note, progress: prog });
          }
        }

        setApproachRings(rings);

        if (firstUnresolved <= end && firstUnresolved !== currentIdxRef.current) {
          currentIdxRef.current = firstUnresolved;
          setCurrentIdx(firstUnresolved);
        }

        const lastNote = notes[end];
        const endSec = lastNote ? lastNote.startSec + Math.min(1.0, lastNote.durationSec) : 0;
        if (resolvedSetRef.current.size >= end - start + 1 && tSong >= endSec) {
          const isAb = loopA !== null && loopB !== null;
          if (loopAllRef.current || isAb) {
            songClockRef.current = (notes[start]?.startSec ?? 0) - 0.8 * speedRef.current;
            resolvedSetRef.current.clear();
            currentIdxRef.current = start;
            setCurrentIdx(start);
          } else {
            finishSession('arcade');
            return;
          }
        }
      } else if (curMode === 'demo' || curMode === 'conductor') {
        for (let i = start; i <= end; i += 1) {
          const item = notes[i];
          if (!item) continue;
          if (!triggeredDemoSetRef.current.has(i) && tSong >= item.startSec) {
            triggeredDemoSetRef.current.add(i);
            currentIdxRef.current = i;
            setCurrentIdx(i);
            setFlashState((prev) => ({ token: item.note, seq: prev.seq + 1 }));
            if (curMode === 'demo') {
              runtime.audio.playToken(item.note, 0.85);
            }
          }
        }

        const lastNote = notes[end];
        const endSec = lastNote ? lastNote.startSec + lastNote.durationSec : 0;
        if (tSong >= endSec) {
          const isAb = loopA !== null && loopB !== null;
          if (loopAllRef.current || isAb) {
            songClockRef.current = notes[start]?.startSec ?? 0;
            triggeredDemoSetRef.current.clear();
            currentIdxRef.current = start;
            setCurrentIdx(start);
          } else {
            finishSession(curMode);
            return;
          }
        }
      }

      rafRef.current = window.requestAnimationFrame(frame);
    };

    lastFrameMsRef.current = performance.now();
    rafRef.current = window.requestAnimationFrame(frame);
  }, [activeSong.bpm, finishSession, loopA, loopB, registerGrade, schedule.notes]);

  // Listen to player hits (pointer, keyboard, OR real physical drum via microphone!)
  useEffect(() => {
    const runtime = getDrumRuntime();
    const unsub = runtime.onHit((evt) => {
      if (!runningRef.current) return;
      if (evt.source === 'demo') return;
      const curMode = modeRef.current;
      const notes = schedule.notes;
      const { start, end } = rangeRef.current;

      if (curMode === 'practice') {
        const expected = notes[currentIdxRef.current];
        if (!expected) return;
        if (evt.token === expected.note) {
          registerGrade('perfect');
          const next = currentIdxRef.current + 1;
          if (next > end) {
            const isAb = loopA !== null && loopB !== null;
            if (loopAllRef.current || isAb) {
              currentIdxRef.current = start;
              setCurrentIdx(start);
            } else {
              finishSession('practice');
            }
          } else {
            currentIdxRef.current = next;
            setCurrentIdx(next);
          }
        }
      } else if (curMode === 'arcade') {
        // Compensate for microphone acoustic/analysis latency if hit came from real drum
        const latencyCompSec = evt.source === 'mic' ? micLatencyRef.current : 0;
        const effectiveSongSec = songClockRef.current - latencyCompSec * speedRef.current;

        // Find closest unresolved matching note within ±0.35s real time
        let bestIdx = -1;
        let bestAbsReal = Infinity;
        for (let i = start; i <= end; i += 1) {
          if (resolvedSetRef.current.has(i)) continue;
          const item = notes[i];
          if (!item || item.note !== evt.token) continue;
          const deltaReal = Math.abs((item.startSec - effectiveSongSec) / speedRef.current);
          if (deltaReal <= 0.36 && deltaReal < bestAbsReal) {
            bestAbsReal = deltaReal;
            bestIdx = i;
          }
        }

        if (bestIdx >= 0) {
          resolvedSetRef.current.add(bestIdx);
          const grade = gradeTimingDelta(bestAbsReal);
          registerGrade(grade);
          // Advance visual pointer to next unresolved note
          for (let j = start; j <= end; j += 1) {
            if (!resolvedSetRef.current.has(j)) {
              currentIdxRef.current = j;
              setCurrentIdx(j);
              break;
            }
          }
        }
      }
    });
    return unsub;
  }, [finishSession, loopA, loopB, registerGrade, schedule.notes]);

  const startSession = async (restart = false) => {
    await unlockAudio();
    const runtime = getDrumRuntime();

    if (restart || sessionResult) {
      stopPlayback(true);
      setScore(0);
      setCombo(0);
      setCounts({ perfect: 0, great: 0, good: 0, miss: 0 });
      setLastGrade(null);
      setSessionResult(null);
      scoreRef.current = 0;
      comboRef.current = 0;
      maxComboRef.current = 0;
      countsRef.current = { perfect: 0, great: 0, good: 0, miss: 0 };
    }

    if (mode === 'practice') {
      const startI = Math.max(rangeStart, Math.min(rangeEnd, currentIdxRef.current));
      currentIdxRef.current = startI;
      setCurrentIdx(startI);
      runningRef.current = true;
      setRunning(true);
      return;
    }

    // 3 - 2 - 1 - GO countdown for Arcade, Demo, Conductor
    const beatMs = Math.min(700, Math.max(380, Math.round(60000 / (activeSong.bpm * (speedPct / 100)))));
    const steps = ['3', '2', '1', t('learn.hud.go')];
    let stepIdx = 0;

    const runStep = () => {
      if (stepIdx < steps.length) {
        const label = steps[stepIdx]!;
        setCountdown(label);
        runtime.playUiCue(stepIdx === steps.length - 1 ? 'go' : 'count');
        stepIdx += 1;
        countdownRef.current = window.setTimeout(runStep, stepIdx === steps.length ? 360 : beatMs);
      } else {
        setCountdown(null);
        const startNote = schedule.notes[rangeRef.current.start];
        const baseStart = startNote?.startSec ?? 0;
        songClockRef.current =
          modeRef.current === 'arcade' ? baseStart - 0.65 * speedRef.current : baseStart;
        resolvedSetRef.current.clear();
        triggeredDemoSetRef.current.clear();
        lastMetronomeBeatRef.current = -1;
        runningRef.current = true;
        setRunning(true);
        runClockLoop();
      }
    };

    runStep();
  };

  const handleTogglePlay = () => {
    if (running || countdown !== null) {
      stopPlayback(false);
    } else {
      void startSession(false);
    }
  };

  const handleManualNextPractice = () => {
    if (mode !== 'practice') return;
    const expected = schedule.notes[currentIdxRef.current];
    if (expected) {
      strikeToken(expected.note, 0.82, 'pointer', false);
    }
  };

  const handleNoteChipClick = (idx: number) => {
    if (abSelecting) {
      if (loopA === null) {
        setLoopA(idx);
      } else if (loopB === null) {
        setLoopB(idx);
        setAbSelecting(false);
      } else {
        setLoopA(idx);
        setLoopB(null);
      }
      return;
    }
    stopPlayback(false);
    currentIdxRef.current = idx;
    setCurrentIdx(idx);
    songClockRef.current = schedule.notes[idx]?.startSec ?? 0;
  };

  const handlePlayNextSong = () => {
    const idx = catalogSongs.findIndex((s) => s.slug === activeSong.slug);
    const next = catalogSongs[(idx + 1) % Math.max(1, catalogSongs.length)];
    if (next) {
      selectSongForLearn(next.slug, mode);
    }
  };

  const currentNote = schedule.notes[currentIdx];
  const nextNote = schedule.notes[currentIdx + 1];
  const currentSpec = currentNote ? TONGUE_BY_TOKEN[currentNote.note] : null;
  const nextSpec = nextNote ? TONGUE_BY_TOKEN[nextNote.note] : null;
  const currentHand = currentNote ? handFor(currentNote.note, settings.mirrored) : null;
  const nextHand = nextNote ? handFor(nextNote.note, settings.mirrored) : null;

  const activeRecord = records[activeSong.slug];
  const totalNotesInRange = Math.max(1, rangeEnd - rangeStart + 1);
  const liveAccuracy = computeAccuracyPercent({
    perfectCount: counts.perfect,
    greatCount: counts.great,
    goodCount: counts.good,
    totalNotes: Math.max(1, counts.perfect + counts.great + counts.good + counts.miss),
  });
  const micActive = snap.micStatus === 'active';

  const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    activeSong.youtubeSearch || `${activeSong.title} ${activeSong.artist} tongue drum`
  )}`;

  return (
    <div className="mx-auto max-w-[1760px] space-y-4 p-3 sm:p-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* LEFT COLUMN: Song Catalog */}
        <aside className="bbs-panel flex flex-col rounded-2xl p-3.5 xl:col-span-4 xl:max-h-[calc(100vh-92px)]">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-black uppercase tracking-wider text-zinc-100">
              <GraduationCap className={`h-4 w-4 ${theme.textClass}`} />
              <span>
                {t('learn.catalogTitle')} ({catalogSongs.length})
              </span>
            </h2>
          </div>

          {/* Search */}
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('learn.searchPlaceholder')}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          {/* Category pills */}
          <div className="mb-2 flex flex-wrap gap-1">
            {(['all', 'hry', 'filmy', 'rock', 'klasika', 'user'] as CatFilter[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                  catFilter === cat
                    ? theme.buttonClass
                    : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {cat === 'all' ? t('learn.allCategories') : t(`learn.categories.${cat}`)}
              </button>
            ))}
          </div>

          {/* Difficulty pills */}
          <div className="mb-2.5 flex gap-1">
            {([0, 1, 2, 3] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDiffFilter(d)}
                className={`flex-1 rounded-lg border py-1 text-[10px] font-bold transition ${
                  diffFilter === d
                    ? theme.badgeClass
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {d === 0 ? t('learn.difficultyAll') : t(`learn.difficulty${d}`)}
              </button>
            ))}
          </div>

          {/* Song List */}
          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1 xl:max-h-none xl:flex-1">
            {catalogSongs.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
                {t('learn.noSongsMatch')}
              </p>
            ) : (
              catalogSongs.map((s) => {
                const selected = s.slug === activeSong.slug;
                const rec = records[s.slug];
                const stars = rec?.stars ?? 0;
                return (
                  <button
                    key={s.slug}
                    type="button"
                    onClick={() => selectSongForLearn(s.slug)}
                    className={`w-full rounded-xl border p-2.5 text-left transition ${
                      selected
                        ? 'border-cyan-400/70 bg-zinc-800/90 shadow-md'
                        : 'border-zinc-800/90 bg-zinc-950/70 hover:border-zinc-700 hover:bg-zinc-900/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black text-zinc-100">{s.title}</div>
                        <div className="truncate text-[11px] text-zinc-400">{s.artist}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {[1, 2, 3].map((idx) => (
                          <Star
                            key={idx}
                            className={`h-3.5 w-3.5 ${
                              idx <= stars
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-zinc-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-zinc-400">
                      <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-300">
                        {t(`learn.categories.${s.category}`)}
                      </span>
                      <span>{'★'.repeat(s.difficulty)}</span>
                      <span className="font-mono">{s.bpm} BPM</span>
                      <span className="font-mono">{t('common.notesCount', { count: s.notes.length })}</span>
                      {rec?.mastered && (
                        <span className="inline-flex items-center gap-0.5 text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN: Interactive Stage + Controls */}
        <div className="space-y-4 xl:col-span-8">
          {/* Song Header & 4 Learn Modes */}
          <div className="bbs-panel space-y-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-black text-white">{activeSong.title}</h2>
                  {activeSong.status === 'needs_review' && (
                    <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      {t('learn.hud.unverifiedBadge')}
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-400">
                  {activeSong.artist} • {activeSong.key} • {activeSong.bpm} BPM •{' '}
                  {t('common.notesCount', { count: activeSong.notes.length })}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <HelpTooltip text={t('tooltips.mirror')}>
                  <button
                    type="button"
                    onClick={() => updateSettings({ mirrored: !settings.mirrored })}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                      settings.mirrored
                        ? theme.badgeClass
                        : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                    }`}
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                    <span>{t('drum.mirrorBtn')}</span>
                  </button>
                </HelpTooltip>

                <button
                  type="button"
                  onClick={() => toggleMastered(activeSong.slug)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                    activeRecord?.mastered
                      ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white'
                  }`}
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      activeRecord?.mastered ? 'fill-amber-400 text-amber-400' : ''
                    }`}
                  />
                  <span>{t('learn.controls.mastered')}</span>
                </button>
              </div>
            </div>

            {/* 4 Modes Selector */}
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {(
                [
                  { id: 'arcade', icon: Gamepad2, tip: 'tooltips.arcadeMode' },
                  { id: 'practice', icon: Award, tip: 'tooltips.practiceMode' },
                  { id: 'demo', icon: Headphones, tip: 'tooltips.demoMode' },
                  { id: 'conductor', icon: Wand2, tip: 'tooltips.conductorMode' },
                ] as const
              ).map(({ id, icon: Icon, tip }) => (
                <HelpTooltip key={id} text={t(tip)}>
                  <button
                    type="button"
                    onClick={() => {
                      stopPlayback(false);
                      setMode(id);
                    }}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-black uppercase tracking-wide transition ${
                      mode === id
                        ? `${theme.buttonClass} border-transparent shadow-sm`
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-600 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t(`learn.modes.${id}`)}</span>
                  </button>
                </HelpTooltip>
              ))}
            </div>
          </div>

          {/* Stage Grid: Drum + Live HUD & Controls */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Drum with Approach Rings & Countdown Overlay */}
            <div className="bbs-panel relative flex flex-col items-center justify-center rounded-2xl p-4 lg:col-span-7">
              <TongueDrumCanvas
                accentHex={theme.hex}
                mirrored={settings.mirrored}
                labelMode={settings.labelMode}
                ornament={settings.ornament}
                targetToken={currentNote?.note ?? null}
                nextToken={nextNote?.note ?? null}
                heardToken={snap.micHeard?.token ?? null}
                approachRings={mode === 'arcade' && running ? approachRings : []}
                flashToken={flashState.token}
                flashSeq={flashState.seq}
                onStrike={(tok, vel) => strikeToken(tok, vel, 'pointer')}
              />

              {/* 3 - 2 - 1 - GO Countdown Overlay */}
              {countdown !== null && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-zinc-950/75 backdrop-blur-xs">
                  <div className="text-xs font-black uppercase tracking-widest text-zinc-300">
                    {t('learn.hud.getReady')}
                  </div>
                  <div
                    className="mt-1 font-mono text-7xl font-black drop-shadow-2xl"
                    style={{ color: theme.hex }}
                  >
                    {countdown}
                  </div>
                </div>
              )}

              {/* Floating Hit Grade Badge */}
              {lastGrade && running && mode === 'arcade' && (
                <div
                  key={lastGrade.id}
                  className={`pointer-events-none absolute top-4 right-4 rounded-xl border px-3 py-1 font-mono text-sm font-black shadow-lg ${
                    lastGrade.grade === 'perfect'
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                      : lastGrade.grade === 'great'
                        ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                        : lastGrade.grade === 'good'
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                          : 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                  }`}
                >
                  {t(`learn.grades.${lastGrade.grade}`)}
                </div>
              )}
            </div>

            {/* Right HUD & Transport */}
            <div className="space-y-3.5 lg:col-span-5">
              {/* Now / Next Cards */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bbs-panel rounded-2xl p-3.5">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-zinc-400">
                    <span>{t('learn.hud.nowHit')}</span>
                    {currentHand && (
                      <span
                        className={
                          currentHand === 'L'
                            ? 'text-cyan-400'
                            : currentHand === 'P'
                              ? 'text-rose-400'
                              : 'text-amber-400'
                        }
                      >
                        {currentHand === 'L'
                          ? t('drum.leftShort')
                          : currentHand === 'P'
                            ? t('drum.rightShort')
                            : t('drum.centerShort')}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-mono text-3xl font-black text-white">
                      {currentSpec ? currentSpec.token : '—'}
                    </span>
                    <span className="font-mono text-sm font-bold text-zinc-400">
                      {currentSpec ? currentSpec.czNote : ''}
                    </span>
                  </div>
                </div>

                <div className="bbs-panel rounded-2xl p-3.5">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-zinc-400">
                    <span>{t('learn.hud.nextHit')}</span>
                    {nextHand && (
                      <span
                        className={
                          nextHand === 'L'
                            ? 'text-cyan-400'
                            : nextHand === 'P'
                              ? 'text-rose-400'
                              : 'text-amber-400'
                        }
                      >
                        {nextHand === 'L'
                          ? t('drum.leftShort')
                          : nextHand === 'P'
                            ? t('drum.rightShort')
                            : t('drum.centerShort')}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-mono text-3xl font-black text-zinc-300">
                      {nextSpec ? nextSpec.token : '—'}
                    </span>
                    <span className="font-mono text-sm font-bold text-zinc-500">
                      {nextSpec ? nextSpec.czNote : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* Arcade Score / Combo / Accuracy Bar */}
              <div className="bbs-panel grid grid-cols-3 gap-2 rounded-2xl p-3 text-center">
                <div>
                  <div className="text-[10px] font-bold uppercase text-zinc-500">
                    {t('learn.hud.score')}
                  </div>
                  <div className="font-mono text-lg font-black text-white">{score}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-zinc-500">
                    {t('learn.hud.combo')}
                  </div>
                  <div className="inline-flex items-center gap-1 font-mono text-lg font-black text-amber-400">
                    {combo >= 5 && <Flame className="h-4 w-4" />}
                    <span>×{combo}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-zinc-500">
                    {t('learn.hud.accuracy')}
                  </div>
                  <div className="font-mono text-lg font-black text-emerald-400">
                    {counts.perfect + counts.great + counts.good + counts.miss > 0
                      ? `${liveAccuracy} %`
                      : '—'}
                  </div>
                </div>
              </div>

              {/* Transport Controls */}
              <div className="bbs-panel space-y-3 rounded-2xl p-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wide shadow transition ${theme.buttonClass}`}
                  >
                    {running || countdown !== null ? (
                      <>
                        <Pause className="h-4 w-4" />
                        <span>{t('learn.controls.pause')}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" />
                        <span>{t('learn.controls.start')}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void startSession(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t('learn.controls.restart')}</span>
                  </button>

                  {mode === 'practice' && running && (
                    <button
                      type="button"
                      onClick={handleManualNextPractice}
                      className="inline-flex items-center gap-1 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
                    >
                      <span>{t('learn.controls.nextStep')}</span>
                    </button>
                  )}
                </div>

                {/* Speed Slider (40–120%) */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-zinc-300">
                    <span>
                      {t('learn.controls.speed')}:{' '}
                      <span className="font-mono text-cyan-300">{speedPct} %</span> (
                      {Math.round((activeSong.bpm * speedPct) / 100)} BPM)
                    </span>
                    <div className="flex gap-1">
                      {[60, 80, 100].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setSpeedPct(v)}
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                            speedPct === v
                              ? theme.buttonClass
                              : 'bg-zinc-900 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {v}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={120}
                    step={5}
                    value={speedPct}
                    onChange={(e) => setSpeedPct(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>

                {/* Loop, A-B Loop, Metronome, Mic */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLoopAll((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                      loopAll
                        ? theme.badgeClass
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Repeat className="h-3.5 w-3.5" />
                    <span>{t('learn.controls.loopAll')}</span>
                  </button>

                  <HelpTooltip text={t('tooltips.abLoop')}>
                    <button
                      type="button"
                      onClick={() => {
                        if (loopA !== null && loopB !== null && !abSelecting) {
                          setLoopA(null);
                          setLoopB(null);
                        } else {
                          setAbSelecting((v) => !v);
                          setLoopA(null);
                          setLoopB(null);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                        abSelecting || (loopA !== null && loopB !== null)
                          ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <span>
                        {loopA !== null && loopB !== null
                          ? `A–B: #${Math.min(loopA, loopB) + 1}–#${Math.max(loopA, loopB) + 1}`
                          : t('learn.controls.abLoop')}
                      </span>
                    </button>
                  </HelpTooltip>

                  <button
                    type="button"
                    onClick={() => setMetronomeOn((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                      metronomeOn
                        ? theme.badgeClass
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Timer className="h-3.5 w-3.5" />
                    <span>{t('learn.controls.metronome')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleMic()}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                      micActive
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {micActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                    <span>{t('learn.controls.micAssist')}</span>
                  </button>
                </div>

                {abSelecting && (
                  <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                    {t('learn.controls.abHint')}
                  </p>
                )}

                {mode === 'practice' && running && (
                  <p className="text-[11px] font-semibold text-cyan-300">
                    {t('learn.hud.waitHint')}
                  </p>
                )}
              </div>

              {/* Session Result Card */}
              {sessionResult && (
                <div className="bbs-panel space-y-3 rounded-2xl border border-amber-400/40 bg-zinc-900/90 p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-5 w-5 text-amber-400" />
                      <div>
                        <div className="text-sm font-black text-white">
                          {t('learn.result.title')}
                        </div>
                        {sessionResult.isNewRecord && (
                          <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                            {t('learn.result.newRecord')}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-black text-emerald-300">
                      {t('learn.result.xpEarned', { xp: sessionResult.xpEarned })}
                    </span>
                  </div>

                  {/* 3 Gold Stars */}
                  <div className="flex items-center justify-center gap-2 py-1">
                    {[1, 2, 3].map((i) => (
                      <Star
                        key={i}
                        className={`h-8 w-8 transition ${
                          i <= sessionResult.stars
                            ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.65)]'
                            : 'text-zinc-700'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
                    <div className="rounded-lg bg-zinc-950 p-1.5">
                      <div className="text-zinc-500">{t('learn.result.perfect')}</div>
                      <div className="font-mono font-black text-emerald-300">
                        {sessionResult.perfectCount}
                      </div>
                    </div>
                    <div className="rounded-lg bg-zinc-950 p-1.5">
                      <div className="text-zinc-500">{t('learn.result.great')}</div>
                      <div className="font-mono font-black text-cyan-300">
                        {sessionResult.greatCount}
                      </div>
                    </div>
                    <div className="rounded-lg bg-zinc-950 p-1.5">
                      <div className="text-zinc-500">{t('learn.result.miss')}</div>
                      <div className="font-mono font-black text-rose-300">
                        {sessionResult.missCount}
                      </div>
                    </div>
                    <div className="rounded-lg bg-zinc-950 p-1.5">
                      <div className="text-zinc-500">{t('learn.result.maxCombo')}</div>
                      <div className="font-mono font-black text-amber-300">
                        ×{sessionResult.maxCombo}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void startSession(true)}
                      className={`flex-1 rounded-xl py-2 text-xs font-black ${theme.buttonClass}`}
                    >
                      {t('learn.result.playAgain')}
                    </button>
                    <button
                      type="button"
                      onClick={handlePlayNextSong}
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800"
                    >
                      <span>{t('learn.result.nextSong')}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Note Strip + Tip + YouTube Chapters */}
          <div className="bbs-panel space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs font-bold text-zinc-300">
              <span>{t('learn.noteStripTitle')}</span>
              <span className="font-mono text-zinc-400">
                {Math.min(currentIdx + 1, schedule.notes.length)} / {totalNotesInRange}
              </span>
            </div>

            <div
              ref={noteStripRef}
              className="flex gap-1.5 overflow-x-auto pb-2"
            >
              {schedule.notes.map((st, idx) => {
                const isCur = idx === currentIdx;
                const inAb =
                  loopA !== null &&
                  loopB !== null &&
                  idx >= Math.min(loopA, loopB) &&
                  idx <= Math.max(loopA, loopB);
                const isMarkA = idx === loopA;
                const h = handFor(st.note, settings.mirrored);
                const borderHand =
                  h === 'L'
                    ? 'border-cyan-500/40'
                    : h === 'P'
                      ? 'border-rose-500/40'
                      : 'border-amber-500/40';
                return (
                  <button
                    key={idx}
                    type="button"
                    data-step={idx}
                    onClick={() => handleNoteChipClick(idx)}
                    className={`flex min-w-[44px] shrink-0 flex-col items-center rounded-xl border px-2 py-1.5 font-mono transition ${
                      isCur
                        ? 'scale-105 border-white bg-cyan-500/25 text-white shadow-lg'
                        : inAb || isMarkA
                          ? 'border-amber-400/70 bg-amber-400/15 text-amber-100'
                          : `${borderHand} bg-zinc-950 text-zinc-300 hover:bg-zinc-900`
                    }`}
                  >
                    <span className="text-sm font-black">{st.note}</span>
                    <span className="text-[9px] text-zinc-400">
                      {h === 'Střed' ? '●' : h} • {st.durationBeats}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-zinc-800 pt-3 md:grid-cols-2">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
                <div className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
                  {t('learn.tipTitle')}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-300">{activeSong.tip}</p>
              </div>

              <div className="flex flex-col justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-300">
                    {t('learn.videoTitle')}
                  </span>
                  <a
                    href={
                      activeSong.youtubeId
                        ? `https://www.youtube.com/watch?v=${activeSong.youtubeId}`
                        : ytSearchUrl
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:border-cyan-400 hover:text-white"
                  >
                    <span>{t('learn.openYoutube')}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                {activeSong.chapters.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeSong.chapters.map((ch, i) => (
                      <a
                        key={i}
                        href={
                          activeSong.youtubeId
                            ? `https://www.youtube.com/watch?v=${activeSong.youtubeId}&t=${Math.floor(ch.time)}s`
                            : ytSearchUrl
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-zinc-300 hover:border-cyan-500"
                      >
                        {Math.floor(ch.time / 60)}:
                        {String(Math.floor(ch.time % 60)).padStart(2, '0')} • {ch.label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
