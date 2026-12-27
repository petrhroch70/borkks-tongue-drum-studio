import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronRight,
  Compass,
  Flame,
  FlipHorizontal2,
  Headphones,
  Lightbulb,
  Mic,
  MicOff,
  Music2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Star,
  Timer,
  Trophy,
  Turtle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { handFor, TONGUE_BY_TOKEN, type NoteToken } from '../../lib/drumConfig';
import type { Song } from '../../lib/songs';
import {
  CURRICULUM_CHAPTERS,
  DUOLINGO_CURRICULUM,
  scheduleCurriculumLesson,
  type CurriculumEvent,
  type CurriculumLesson,
} from '../../core/learn/curriculumLibrary';
import {
  computeAccuracyPercent,
  computeSessionXp,
  gradeTimingDelta,
  scoreForGrade,
  starsForAccuracy,
  summarizeTimingAndHands,
  type HitGrade,
  type LearnSessionResult,
  type TimingSample,
} from '../../core/learn/LearnEngine';
import type { AmbientBackingId } from '../../core/audio/AmbientBackingEngine';
import { getRankForXp } from '../../core/gamification/gamificationEngine';
import type { LabelMode } from '../../core/config/appSettings';
import { getDrumRuntime } from '../../core/runtime/DrumStudioRuntime';
import { downloadScoreCardPng } from '../../core/viral/scoreCard';
import {
  TongueDrumCanvas,
  type ActiveApproachRing,
} from '../../components/TongueDrumCanvas';
import { ACCENT_THEMES, useProfileStore } from '../../store/useProfileStore';
import { useStudioStore } from '../../store/useStudioStore';

type LearnSubTab = 'path' | 'library';
type LessonStep = 'listen' | 'practice' | 'challenge';

interface ActiveLessonData {
  id: string;
  lessonNumber?: number;
  title: string;
  subtitle: string;
  tip: string;
  bpm: number;
  events: CurriculumEvent[];
  isCurriculum: boolean;
}

const APPROACH_WINDOW_SEC = 1.35;
const CHORD_WINDOW_SEC = 0.55;

function songToActiveLesson(song: Song): ActiveLessonData {
  return {
    id: song.slug,
    title: song.title,
    subtitle: `${song.artist} • ${song.key} • ${song.bpm} BPM`,
    tip: song.tip,
    bpm: song.bpm,
    events: song.notes.map((n) => ({ tokens: [n.note], duration: n.duration })),
    isCurriculum: false,
  };
}

function curriculumToActiveLesson(
  lesson: CurriculumLesson,
  t: (k: string) => string
): ActiveLessonData {
  return {
    id: lesson.id,
    lessonNumber: lesson.lessonNumber,
    title: t(lesson.titleKey),
    subtitle: `${lesson.artist} • ${lesson.keyLabel} • ${lesson.bpm} BPM`,
    tip: t(lesson.tipKey),
    bpm: lesson.bpm,
    events: lesson.events,
    isCurriculum: true,
  };
}

function scheduleLessonEvents(events: CurriculumEvent[], bpm: number) {
  const beatSec = 60 / bpm;
  let curSec = 0;
  let curBeat = 0;
  const items = events.map((e, index) => {
    const startSec = curSec;
    const durationSec = e.duration * beatSec;
    curSec += durationSec;
    curBeat += e.duration;
    return { index, tokens: e.tokens, durationBeats: e.duration, startSec, durationSec };
  });
  return { items, totalSec: curSec, totalBeats: curBeat };
}

export function LearnView() {
  const { t } = useTranslation();

  const builtinSongs = useStudioStore((s) => s.builtinSongs);
  const warmups = useStudioStore((s) => s.warmups);
  const userSongs = useStudioStore((s) => s.userSongs);
  const selectedSongSlug = useStudioStore((s) => s.selectedSongSlug);
  const records = useStudioStore((s) => s.records);
  const gamification = useStudioStore((s) => s.gamification);
  const snap = useStudioStore((s) => s.snapshot);
  const settings = snap.settings;

  const strikeToken = useStudioStore((s) => s.strikeToken);
  const playShellSlap = useStudioStore((s) => s.playShellSlap);
  const setAmbientMode = useStudioStore((s) => s.setAmbientMode);
  const pendingGroove = useStudioStore((s) => s.pendingGroove);
  const clearPendingGroove = useStudioStore((s) => s.clearPendingGroove);
  const pendingSharedSongSlug = useStudioStore((s) => s.pendingSharedSongSlug);
  const clearPendingSharedSong = useStudioStore((s) => s.clearPendingSharedSong);
  const unlockAudio = useStudioStore((s) => s.unlockAudio);
  const updateSettings = useStudioStore((s) => s.updateSettings);
  const toggleMic = useStudioStore((s) => s.toggleMic);
  const recordLearnSession = useStudioStore((s) => s.recordLearnSession);

  const activeProfile = useProfileStore(
    (s) => s.profiles.find((p) => p.id === s.activeProfileId) ?? s.profiles[0]!
  );
  const theme = ACCENT_THEMES[activeProfile.accent];
  const rank = getRankForXp(gamification.xp);

  // Navigation: Duolingo Path vs More Songs Library vs Full-screen Stage
  const [subTab, setSubTab] = useState<LearnSubTab>('path');
  const [stageOpen, setStageOpen] = useState(false);
  const [activeLesson, setActiveLesson] = useState<ActiveLessonData>(() =>
    curriculumToActiveLesson(DUOLINGO_CURRICULUM[0]!, t)
  );
  const [lessonStep, setLessonStep] = useState<LessonStep>('practice');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [search, setSearch] = useState('');

  // Compact Options inside ⚙ Možnosti drawer
  const [speedPct, setSpeedPct] = useState(100);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [abSelecting, setAbSelecting] = useState(false);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);

  // Live playback & grading state
  const [running, setRunning] = useState(false);
  const [countdown, setCountdown] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingChordTokens, setRemainingChordTokens] = useState<NoteToken[]>([]);
  const [approachRings, setApproachRings] = useState<ActiveApproachRing[]>([]);
  const [flashState, setFlashState] = useState<{ tokens: NoteToken[]; seq: number }>({
    tokens: [],
    seq: 0,
  });
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [lastGrade, setLastGrade] = useState<{ grade: HitGrade; id: number } | null>(null);
  const [sessionResult, setSessionResult] = useState<LearnSessionResult | null>(null);
  const [listenFinished, setListenFinished] = useState(false);

  const noteStripRef = useRef<HTMLDivElement | null>(null);

  // Path progress stats
  const pathStats = useMemo(() => {
    let earnedStars = 0;
    let completed = 0;
    let nextLesson: CurriculumLesson = DUOLINGO_CURRICULUM[0]!;
    let foundNext = false;

    for (const l of DUOLINGO_CURRICULUM) {
      const rec = records[l.id];
      const st = rec?.stars ?? 0;
      earnedStars += st;
      if (st >= 1) {
        completed += 1;
      } else if (!foundNext) {
        nextLesson = l;
        foundNext = true;
      }
    }
    return {
      earnedStars,
      maxStars: DUOLINGO_CURRICULUM.length * 3,
      completed,
      total: DUOLINGO_CURRICULUM.length,
      nextLesson,
      allDone: !foundNext && completed === DUOLINGO_CURRICULUM.length,
    };
  }, [records]);

  // If navigated directly to a warmup/legacy song from Guide/Create
  const lastExternalSlugRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedSongSlug || selectedSongSlug === lastExternalSlugRef.current) return;
    lastExternalSlugRef.current = selectedSongSlug;
    const isWarmup = warmups.some((w) => w.slug === selectedSongSlug);
    if (isWarmup) {
      const found = warmups.find((w) => w.slug === selectedSongSlug);
      if (found) {
        setActiveLesson(songToActiveLesson(found));
        setLessonStep('practice');
        setStageOpen(true);
      }
    }
  }, [selectedSongSlug, warmups]);

  // Open generated groove or ?song= shared song directly in the 3-step stage
  useEffect(() => {
    if (!pendingGroove) return;
    setActiveLesson({
      id: pendingGroove.id,
      title: t(`v3.generator.lessonTitle.${pendingGroove.mood}`),
      subtitle: `${t('v3.generator.title')} • ${pendingGroove.keyLabel} • ${pendingGroove.bpm} BPM`,
      tip: t('v3.generator.lessonTip'),
      bpm: pendingGroove.bpm,
      events: pendingGroove.events,
      isCurriculum: false,
    });
    setLessonStep('practice');
    setStageOpen(true);
    clearPendingGroove();
  }, [pendingGroove, clearPendingGroove, t]);

  useEffect(() => {
    if (!pendingSharedSongSlug) return;
    const found = userSongs.find((s) => s.slug === pendingSharedSongSlug);
    if (found) {
      setActiveLesson(songToActiveLesson(found));
      setLessonStep('practice');
      setStageOpen(true);
    }
    clearPendingSharedSong();
  }, [pendingSharedSongSlug, userSongs, clearPendingSharedSong]);

  const schedule = useMemo(
    () => scheduleLessonEvents(activeLesson.events, activeLesson.bpm),
    [activeLesson]
  );

  const rangeStart = loopA !== null && loopB !== null ? Math.min(loopA, loopB) : 0;
  const rangeEnd =
    loopA !== null && loopB !== null
      ? Math.min(schedule.items.length - 1, Math.max(loopA, loopB))
      : Math.max(0, schedule.items.length - 1);

  // Refs for 60 FPS loop and event handlers
  const runningRef = useRef(false);
  const countdownRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const songClockRef = useRef(0);
  const lastFrameMsRef = useRef(0);
  const resolvedSetRef = useRef<Set<number>>(new Set());
  const triggeredListenSetRef = useRef<Set<number>>(new Set());
  const lastMetronomeBeatRef = useRef(-1);
  const chordPendingRef = useRef<{ idx: number; remaining: Set<NoteToken>; firstHitAt: number } | null>(null);

  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const maxComboRef = useRef(0);
  const countsRef = useRef({ perfect: 0, great: 0, good: 0, miss: 0 });
  const timingSamplesRef = useRef<TimingSample[]>([]);
  const currentIdxRef = useRef(0);
  const stepRef = useRef<LessonStep>(lessonStep);
  const speedRef = useRef(speedPct / 100);
  const metronomeRef = useRef(metronomeOn);
  const rangeRef = useRef({ start: rangeStart, end: rangeEnd });
  const micLatencyRef = useRef(settings.micLatencyOffsetMs / 1000);

  stepRef.current = lessonStep;
  speedRef.current = speedPct / 100;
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
      const item = schedule.items[startI];
      chordPendingRef.current = item
        ? { idx: startI, remaining: new Set(item.tokens), firstHitAt: 0 }
        : null;
      setRemainingChordTokens(item ? [...item.tokens] : []);
      songClockRef.current = item?.startSec ?? 0;
      resolvedSetRef.current.clear();
      triggeredListenSetRef.current.clear();
      lastMetronomeBeatRef.current = -1;
    }
  }, [schedule.items]);

  // Reset metrics when active lesson changes
  useEffect(() => {
    stopPlayback(true);
    setLoopA(null);
    setLoopB(null);
    setAbSelecting(false);
    setScore(0);
    setCombo(0);
    setLastGrade(null);
    setSessionResult(null);
    setListenFinished(false);
    scoreRef.current = 0;
    comboRef.current = 0;
    maxComboRef.current = 0;
    countsRef.current = { perfect: 0, great: 0, good: 0, miss: 0 };
    timingSamplesRef.current = [];
  }, [activeLesson.id, stopPlayback]);

  useEffect(() => {
    return () => {
      stopPlayback(false);
      getDrumRuntime().setExpectedMicTokenGetter(null);
    };
  }, [stopPlayback]);

  // Sync expected token for MicPitchEngine octave protection
  useEffect(() => {
    const runtime = getDrumRuntime();
    runtime.setExpectedMicTokenGetter(() => {
      const cur = schedule.items[currentIdxRef.current];
      return cur?.tokens[0];
    });
    return () => runtime.setExpectedMicTokenGetter(null);
  }, [schedule.items]);

  // Scroll note strip horizontally inside its own container only
  useEffect(() => {
    const strip = noteStripRef.current;
    if (!strip) return;
    const chip = strip.querySelector<HTMLElement>(`[data-step="${currentIdx}"]`);
    if (!chip) return;
    const targetLeft = chip.offsetLeft - strip.clientWidth / 2 + chip.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [currentIdx]);

  const registerGrade = useCallback((grade: HitGrade) => {
    const nextCounts = { ...countsRef.current };
    if (grade === 'perfect') nextCounts.perfect += 1;
    else if (grade === 'great') nextCounts.great += 1;
    else if (grade === 'good') nextCounts.good += 1;
    else nextCounts.miss += 1;
    countsRef.current = nextCounts;

    const nextCombo = grade === 'miss' ? 0 : comboRef.current + 1;
    comboRef.current = nextCombo;
    setCombo(nextCombo);
    if (nextCombo > maxComboRef.current) maxComboRef.current = nextCombo;

    scoreRef.current += scoreForGrade(grade, nextCombo);
    setScore(scoreRef.current);
    setLastGrade({ grade, id: Date.now() + Math.random() });
  }, []);

  const finishSession = useCallback(
    (playedStep: LessonStep) => {
      stopPlayback(false);
      if (playedStep === 'listen') {
        setListenFinished(true);
        return;
      }

      const totalNotes = Math.max(1, rangeRef.current.end - rangeRef.current.start + 1);
      const c = countsRef.current;
      const accuracyPercent = computeAccuracyPercent({
        perfectCount: c.perfect,
        greatCount: c.great,
        goodCount: c.good,
        totalNotes,
      });
      const stars = starsForAccuracy(accuracyPercent);
      const modeMap = playedStep === 'challenge' ? 'arcade' : 'practice';
      const xpEarned = computeSessionXp(accuracyPercent, totalNotes, modeMap);
      const timingSummary =
        playedStep === 'challenge' && timingSamplesRef.current.length > 0
          ? summarizeTimingAndHands(timingSamplesRef.current)
          : null;

      const res: LearnSessionResult = {
        songSlug: activeLesson.id,
        songTitle: activeLesson.title,
        mode: modeMap,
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
        avgDeltaMs: timingSummary?.avgDeltaMs,
        leftAccuracy: timingSummary?.leftAccuracy,
        rightAccuracy: timingSummary?.rightAccuracy,
      };

      const { isNewRecord } = recordLearnSession(res);
      setSessionResult({ ...res, isNewRecord });
      if (stars >= 1) getDrumRuntime().playUiCue('fanfare');
    },
    [activeLesson.id, activeLesson.title, recordLearnSession, stopPlayback]
  );

  // 60 FPS loop for Step 1 (Listen) & Step 3 (Challenge)
  const runClockLoop = useCallback(() => {
    const runtime = getDrumRuntime();
    const items = schedule.items;

    const frame = (nowMs: number) => {
      if (!runningRef.current) return;
      const dtReal = Math.min(0.1, (nowMs - lastFrameMsRef.current) / 1000);
      lastFrameMsRef.current = nowMs;
      songClockRef.current += dtReal * speedRef.current;

      const tSong = songClockRef.current;
      const { start, end } = rangeRef.current;
      const curStep = stepRef.current;

      if (metronomeRef.current && tSong >= 0) {
        const beatIdx = Math.floor((tSong * activeLesson.bpm) / 60);
        if (beatIdx !== lastMetronomeBeatRef.current) {
          lastMetronomeBeatRef.current = beatIdx;
          runtime.playMetronome(beatIdx % 4 === 0);
        }
      }

      if (curStep === 'challenge') {
        const rings: ActiveApproachRing[] = [];
        let firstUnresolved = end + 1;

        for (let i = start; i <= end; i += 1) {
          const item = items[i];
          if (!item || resolvedSetRef.current.has(i)) continue;
          if (firstUnresolved > end) firstUnresolved = i;

          const timeUntil = (item.startSec - tSong) / speedRef.current;
          if (timeUntil < -0.38) {
            resolvedSetRef.current.add(i);
            timingSamplesRef.current.push({
              deltaMs: 380,
              hand: handFor(item.tokens[0]!, settings.mirrored),
              hit: false,
            });
            registerGrade('miss');
          } else if (timeUntil <= APPROACH_WINDOW_SEC && timeUntil >= -0.25) {
            const prog = Math.max(0, Math.min(1, 1 - timeUntil / APPROACH_WINDOW_SEC));
            for (const tok of item.tokens) {
              rings.push({ token: tok, progress: prog });
            }
          }
        }

        setApproachRings(rings);
        if (firstUnresolved <= end && firstUnresolved !== currentIdxRef.current) {
          currentIdxRef.current = firstUnresolved;
          setCurrentIdx(firstUnresolved);
          setRemainingChordTokens([...(items[firstUnresolved]?.tokens ?? [])]);
        }

        const lastItem = items[end];
        const endSec = lastItem ? lastItem.startSec + Math.min(0.9, lastItem.durationSec) : 0;
        if (resolvedSetRef.current.size >= end - start + 1 && tSong >= endSec) {
          const hasAb = loopA !== null && loopB !== null;
          if (hasAb) {
            songClockRef.current = (items[start]?.startSec ?? 0) - 0.7 * speedRef.current;
            resolvedSetRef.current.clear();
            currentIdxRef.current = start;
            setCurrentIdx(start);
          } else {
            finishSession('challenge');
            return;
          }
        }
      } else if (curStep === 'listen') {
        for (let i = start; i <= end; i += 1) {
          const item = items[i];
          if (!item) continue;
          if (!triggeredListenSetRef.current.has(i) && tSong >= item.startSec) {
            triggeredListenSetRef.current.add(i);
            currentIdxRef.current = i;
            setCurrentIdx(i);
            setRemainingChordTokens([...item.tokens]);
            setFlashState((p) => ({ tokens: item.tokens, seq: p.seq + 1 }));
            item.tokens.forEach((tok) => runtime.audio.playToken(tok, 0.86));
          }
        }

        const lastItem = items[end];
        const endSec = lastItem ? lastItem.startSec + lastItem.durationSec : 0;
        if (tSong >= endSec) {
          const hasAb = loopA !== null && loopB !== null;
          if (hasAb) {
            songClockRef.current = items[start]?.startSec ?? 0;
            triggeredListenSetRef.current.clear();
            currentIdxRef.current = start;
            setCurrentIdx(start);
          } else {
            finishSession('listen');
            return;
          }
        }
      }

      rafRef.current = window.requestAnimationFrame(frame);
    };

    lastFrameMsRef.current = performance.now();
    rafRef.current = window.requestAnimationFrame(frame);
  }, [activeLesson.bpm, finishSession, loopA, loopB, registerGrade, schedule.items]);

  // Listen to player hits (mouse, touch, PC keyboard, OR physical drum via microphone!)
  useEffect(() => {
    const runtime = getDrumRuntime();
    const unsub = runtime.onHit((evt) => {
      if (!runningRef.current || evt.source === 'demo') return;
      const curStep = stepRef.current;
      const items = schedule.items;
      const { start, end } = rangeRef.current;

      if (curStep === 'practice') {
        const expected = items[currentIdxRef.current];
        if (!expected) return;

        if (
          !chordPendingRef.current ||
          chordPendingRef.current.idx !== currentIdxRef.current
        ) {
          chordPendingRef.current = {
            idx: currentIdxRef.current,
            remaining: new Set(expected.tokens),
            firstHitAt: 0,
          };
        }

        const pending = chordPendingRef.current;
        if (pending.remaining.has(evt.token)) {
          pending.remaining.delete(evt.token);
          if (pending.remaining.size === 0) {
            // Completed single note OR both tongues of a chord!
            registerGrade('perfect');
            const next = currentIdxRef.current + 1;
            if (next > end) {
              const hasAb = loopA !== null && loopB !== null;
              if (hasAb) {
                currentIdxRef.current = start;
                setCurrentIdx(start);
                const nextIt = items[start];
                chordPendingRef.current = nextIt
                  ? { idx: start, remaining: new Set(nextIt.tokens), firstHitAt: 0 }
                  : null;
                setRemainingChordTokens(nextIt ? [...nextIt.tokens] : []);
              } else {
                finishSession('practice');
              }
            } else {
              currentIdxRef.current = next;
              setCurrentIdx(next);
              const nextIt = items[next];
              chordPendingRef.current = nextIt
                ? { idx: next, remaining: new Set(nextIt.tokens), firstHitAt: 0 }
                : null;
              setRemainingChordTokens(nextIt ? [...nextIt.tokens] : []);
            }
          } else {
            // One of two chord tongues hit — keep waiting for the second tongue!
            setRemainingChordTokens(Array.from(pending.remaining));
          }
        }
      } else if (curStep === 'challenge') {
        const latencyCompSec = evt.source === 'mic' ? micLatencyRef.current : 0;
        const effectiveSongSec = songClockRef.current - latencyCompSec * speedRef.current;

        let bestIdx = -1;
        let bestAbsReal = Infinity;
        let bestSignedReal = 0;
        for (let i = start; i <= end; i += 1) {
          if (resolvedSetRef.current.has(i)) continue;
          const item = items[i];
          if (!item || !item.tokens.includes(evt.token)) continue;
          const signedReal = (effectiveSongSec - item.startSec) / speedRef.current;
          const deltaReal = Math.abs(signedReal);
          if (deltaReal <= CHORD_WINDOW_SEC && deltaReal < bestAbsReal) {
            bestAbsReal = deltaReal;
            bestSignedReal = signedReal;
            bestIdx = i;
          }
        }

        if (bestIdx >= 0) {
          resolvedSetRef.current.add(bestIdx);
          const grade = gradeTimingDelta(bestAbsReal);
          timingSamplesRef.current.push({
            deltaMs: Math.round(bestSignedReal * 1000),
            hand: handFor(evt.token, settings.mirrored),
            hit: grade !== 'miss',
          });
          registerGrade(grade);
          for (let j = start; j <= end; j += 1) {
            if (!resolvedSetRef.current.has(j)) {
              currentIdxRef.current = j;
              setCurrentIdx(j);
              setRemainingChordTokens([...(items[j]?.tokens ?? [])]);
              break;
            }
          }
        }
      }
    });
    return unsub;
  }, [finishSession, loopA, loopB, registerGrade, schedule.items]);

  const startStep = useCallback(
    async (stepToStart: LessonStep, restart = true) => {
      await unlockAudio();
      const runtime = getDrumRuntime();
      stopPlayback(restart);

      setLessonStep(stepToStart);
      stepRef.current = stepToStart;
      setSessionResult(null);
      setListenFinished(false);
      setLastGrade(null);

      if (restart) {
        setScore(0);
        setCombo(0);
        scoreRef.current = 0;
        comboRef.current = 0;
        maxComboRef.current = 0;
        countsRef.current = { perfect: 0, great: 0, good: 0, miss: 0 };
        timingSamplesRef.current = [];
      }

      if (stepToStart === 'practice') {
        const startI = Math.max(rangeRef.current.start, Math.min(rangeRef.current.end, currentIdxRef.current));
        currentIdxRef.current = startI;
        setCurrentIdx(startI);
        const curIt = schedule.items[startI];
        chordPendingRef.current = curIt
          ? { idx: startI, remaining: new Set(curIt.tokens), firstHitAt: 0 }
          : null;
        setRemainingChordTokens(curIt ? [...curIt.tokens] : []);
        runningRef.current = true;
        setRunning(true);
        return;
      }

      if (stepToStart === 'listen') {
        songClockRef.current = schedule.items[rangeRef.current.start]?.startSec ?? 0;
        triggeredListenSetRef.current.clear();
        runningRef.current = true;
        setRunning(true);
        runClockLoop();
        return;
      }

      // Step 3: Challenge -> snappy 3-2-1-HRAJ! countdown
      const beatMs = Math.min(680, Math.max(380, Math.round(60000 / (activeLesson.bpm * (speedPct / 100)))));
      const seqLabels = ['3', '2', '1', t('learn.hud.go')];
      let k = 0;
      const tick = () => {
        if (k < seqLabels.length) {
          setCountdown(seqLabels[k]!);
          runtime.playUiCue(k === seqLabels.length - 1 ? 'go' : 'count');
          k += 1;
          countdownRef.current = window.setTimeout(tick, k === seqLabels.length ? 340 : beatMs);
        } else {
          setCountdown(null);
          const base = schedule.items[rangeRef.current.start]?.startSec ?? 0;
          songClockRef.current = base - 0.65 * speedRef.current;
          resolvedSetRef.current.clear();
          lastMetronomeBeatRef.current = -1;
          runningRef.current = true;
          setRunning(true);
          runClockLoop();
        }
      };
      tick();
    },
    [activeLesson.bpm, runClockLoop, schedule.items, speedPct, stopPlayback, t, unlockAudio]
  );

  const openCurriculumLesson = (lesson: CurriculumLesson, step: LessonStep = 'practice') => {
    const data = curriculumToActiveLesson(lesson, t);
    setActiveLesson(data);
    setLessonStep(step);
    setOptionsOpen(false);
    setStageOpen(true);
    window.setTimeout(() => void startStep(step, true), 40);
  };

  const openLibrarySong = (song: Song, step: LessonStep = 'practice') => {
    setActiveLesson(songToActiveLesson(song));
    setLessonStep(step);
    setOptionsOpen(false);
    setStageOpen(true);
    window.setTimeout(() => void startStep(step, true), 40);
  };

  const handleNextCurriculumLesson = () => {
    if (activeLesson.isCurriculum && activeLesson.lessonNumber) {
      const next = DUOLINGO_CURRICULUM.find(
        (l) => l.lessonNumber === activeLesson.lessonNumber! + 1
      );
      if (next) {
        openCurriculumLesson(next, 'practice');
        return;
      }
    }
    setStageOpen(false);
  };

  const handleNoteChipClick = (idx: number) => {
    if (abSelecting) {
      if (loopA === null) setLoopA(idx);
      else if (loopB === null) {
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
    const item = schedule.items[idx];
    if (item) {
      setRemainingChordTokens([...item.tokens]);
      chordPendingRef.current = { idx, remaining: new Set(item.tokens), firstHitAt: 0 };
      songClockRef.current = item.startSec;
    }
  };

  const filteredLibrarySongs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [...userSongs, ...builtinSongs];
    if (!q) return list;
    return list.filter((s) => `${s.title} ${s.artist}`.toLowerCase().includes(q));
  }, [builtinSongs, userSongs, search]);

  const micActive = snap.micStatus === 'active';
  const currentItem = schedule.items[currentIdx];
  const nextItem = schedule.items[currentIdx + 1];
  const targetTokens =
    lessonStep === 'practice' && remainingChordTokens.length > 0
      ? remainingChordTokens
      : currentItem?.tokens ?? [];
  const isChordStep = (currentItem?.tokens.length ?? 0) > 1;

  // =========================================================================
  // FULL-SCREEN CLEAN 3-STEP LESSON STAGE (Duolingo Style)
  // =========================================================================
  if (stageOpen) {
    const isListen = lessonStep === 'listen';
    const isPractice = lessonStep === 'practice';
    const isChallenge = lessonStep === 'challenge';

    return (
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 p-3 sm:p-4">
        {/* Clean Top Bar: Back + Title + ONLY 3 Step Pills + Play + Mic + ⚙ Options */}
        <div className="bbs-panel flex flex-wrap items-center justify-between gap-2.5 rounded-2xl p-2.5">
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-zinc-300">
              <span className="font-bold text-zinc-400">{t('v3.ambient.shortLabel')}:</span>
              <select
                value={snap.ambientMode}
                onChange={(e) => void setAmbientMode(e.target.value as AmbientBackingId)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-100"
              >
                {(['off', 'rain-pad', 'cosmic', 'shaman', 'lofi'] as AmbientBackingId[]).map((m) => (
                  <option key={m} value={m}>
                    {t(`v3.ambient.modes.${m}`)}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => {
                stopPlayback(false);
                setStageOpen(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-bold text-zinc-200 hover:border-cyan-400 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t('duolingo.backToPath')}</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {activeLesson.lessonNumber && (
                  <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-black ${theme.badgeClass}`}>
                    #{activeLesson.lessonNumber}
                  </span>
                )}
                <h2 className="truncate text-sm font-black text-white">{activeLesson.title}</h2>
              </div>
              <div className="truncate text-[10px] text-zinc-400">{activeLesson.subtitle}</div>
            </div>
          </div>

          {/* 3 SIMPLE STEPS */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
            <button
              type="button"
              onClick={() => void startStep('listen', true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition ${
                isListen
                  ? 'bg-fuchsia-500 text-zinc-950 shadow'
                  : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
              }`}
            >
              <Headphones className="h-3.5 w-3.5" />
              <span>{t('duolingo.step1Listen')}</span>
            </button>
            <button
              type="button"
              onClick={() => void startStep('practice', true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition ${
                isPractice
                  ? 'bg-cyan-400 text-zinc-950 shadow'
                  : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
              }`}
            >
              <Turtle className="h-3.5 w-3.5" />
              <span>{t('duolingo.step2Practice')}</span>
            </button>
            <button
              type="button"
              onClick={() => void startStep('challenge', true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition ${
                isChallenge
                  ? 'bg-amber-400 text-zinc-950 shadow'
                  : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              <span>{t('duolingo.step3Challenge')}</span>
            </button>
          </div>

          {/* Right controls: Play/Pause, Restart, Mic, Options */}
          <div className="flex items-center gap-1.5">
            <label className="flex items-center gap-1.5 text-zinc-300">
              <span className="font-bold text-zinc-400">{t('v3.ambient.shortLabel')}:</span>
              <select
                value={snap.ambientMode}
                onChange={(e) => void setAmbientMode(e.target.value as AmbientBackingId)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-100"
              >
                {(['off', 'rain-pad', 'cosmic', 'shaman', 'lofi'] as AmbientBackingId[]).map((m) => (
                  <option key={m} value={m}>
                    {t(`v3.ambient.modes.${m}`)}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => {
                if (running || countdown !== null) stopPlayback(false);
                else void startStep(lessonStep, Boolean(sessionResult));
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black uppercase ${
                running || countdown !== null ? 'bg-rose-500 text-white hover:bg-rose-400' : theme.buttonClass
              }`}
            >
              {running || countdown !== null ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{running || countdown !== null ? t('learn.controls.pause') : t('learn.controls.start')}</span>
            </button>

            <button
              type="button"
              onClick={() => void startStep(lessonStep, true)}
              title={t('learn.controls.restart')}
              className="rounded-xl border border-zinc-700 bg-zinc-950 p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => void toggleMic()}
              title={t('learn.controls.micAssist')}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold ${
                micActive
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-white'
              }`}
            >
              {micActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setOptionsOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                optionsOpen ? theme.badgeClass : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('duolingo.optionsBtn')}</span>
            </button>
          </div>
        </div>

        {/* Collapsible ⚙ Možnosti Drawer */}
        {optionsOpen && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/95 px-4 py-2.5 text-xs">
            <label className="flex items-center gap-2 text-zinc-300">
              <span className="font-bold text-zinc-400">{t('learn.controls.speed')}:</span>
              <input
                type="range"
                min={50}
                max={120}
                step={5}
                value={speedPct}
                onChange={(e) => setSpeedPct(Number(e.target.value))}
                className="w-24 accent-cyan-400"
              />
              <span className="w-10 font-mono font-bold text-cyan-300">{speedPct}%</span>
            </label>

            <div className="flex overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950 text-[11px] font-bold">
              {(['numbers', 'notes', 'both', 'keys'] as LabelMode[]).map((lm) => (
                <button
                  key={lm}
                  type="button"
                  onClick={() => updateSettings({ labelMode: lm })}
                  className={`px-2 py-1 ${settings.labelMode === lm ? theme.buttonClass : 'text-zinc-400 hover:text-white'}`}
                >
                  {t(`drum.labels.${lm}`)}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => updateSettings({ mirrored: !settings.mirrored })}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-bold ${
                settings.mirrored ? theme.badgeClass : 'border-zinc-700 bg-zinc-950 text-zinc-400'
              }`}
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" />
              <span>{t('drum.mirrorBtn')}</span>
            </button>

            <button
              type="button"
              onClick={() => setMetronomeOn((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-bold ${
                metronomeOn ? theme.badgeClass : 'border-zinc-700 bg-zinc-950 text-zinc-400'
              }`}
            >
              <Timer className="h-3.5 w-3.5" />
              <span>{t('learn.controls.metronome')}</span>
            </button>

            <label className="flex items-center gap-1.5 text-zinc-300">
              <span className="font-bold text-zinc-400">{t('v3.ambient.shortLabel')}:</span>
              <select
                value={snap.ambientMode}
                onChange={(e) => void setAmbientMode(e.target.value as AmbientBackingId)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-100"
              >
                {(['off', 'rain-pad', 'cosmic', 'shaman', 'lofi'] as AmbientBackingId[]).map((m) => (
                  <option key={m} value={m}>
                    {t(`v3.ambient.modes.${m}`)}
                  </option>
                ))}
              </select>
            </label>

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
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-bold ${
                abSelecting || (loopA !== null && loopB !== null)
                  ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                  : 'border-zinc-700 bg-zinc-950 text-zinc-400'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
              <span>
                {loopA !== null && loopB !== null
                  ? `A–B: #${Math.min(loopA, loopB) + 1}–#${Math.max(loopA, loopB) + 1}`
                  : t('learn.controls.abLoop')}
              </span>
            </button>
          </div>
        )}

        {/* Friendly 1-sentence Teacher Tip + Quick Next-Step Button */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/75 px-3.5 py-2 text-xs text-zinc-200">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              {listenFinished
                ? t('duolingo.listenDoneHint')
                : isChordStep && isPractice
                  ? `${activeLesson.tip} • ${t('duolingo.chordHint')}`
                  : activeLesson.tip}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {(isListen || listenFinished) && (
              <button
                type="button"
                onClick={() => void startStep('practice', true)}
                className="rounded-lg bg-cyan-400 px-3 py-1 text-[11px] font-black text-zinc-950 hover:bg-cyan-300"
              >
                {t('duolingo.readyToPractice')} →
              </button>
            )}
            {isPractice && (
              <button
                type="button"
                onClick={() => void startStep('challenge', true)}
                className="rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-black text-zinc-950 hover:bg-amber-300"
              >
                {t('duolingo.readyForChallenge')} →
              </button>
            )}
            {isChallenge && running && (
              <span className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-0.5 font-mono text-[11px] font-black">
                <span className="text-white">{score}</span>
                <span className="text-amber-400">×{combo}</span>
              </span>
            )}
          </div>
        </div>

        {/* Main Center Stage: Big Interactive Drum with Golden Pointer Bubbles & Approach Rings */}
        <div className="bbs-panel relative flex flex-col items-center justify-center rounded-2xl p-4 sm:p-6">
          <TongueDrumCanvas
            accentHex={theme.hex}
            mirrored={settings.mirrored}
            labelMode={settings.labelMode}
            ornament={settings.ornament}
            targetTokens={targetTokens}
            nextTokens={nextItem?.tokens}
            showPointerBubble={isPractice && !sessionResult}
            heardToken={snap.micHeard?.token ?? null}
            approachRings={isChallenge && running ? approachRings : []}
            flashTokens={flashState.tokens}
            flashSeq={flashState.seq}
            comboCount={combo}
            onStrike={(tok, vel) => strikeToken(tok, vel, 'pointer')}
            onShellSlap={(vel) => playShellSlap(vel)}
          />

          {/* Step progress bar */}
          <div className="mt-3 w-full max-w-[490px]">
            <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-zinc-400">
              <span>
                {Math.min(currentIdx + 1, schedule.items.length)} / {schedule.items.length}
              </span>
              {currentItem && (
                <span className="font-mono text-amber-300">
                  {currentItem.tokens
                    .map((tok) => `${tok} (${TONGUE_BY_TOKEN[tok]?.czNote ?? tok})`)
                    .join(' + ')}
                </span>
              )}
            </div>
            <div className="h-2 overflow-hidden rounded-full border border-zinc-800 bg-zinc-950">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${Math.round(((currentIdx + 1) / Math.max(1, schedule.items.length)) * 100)}%`,
                  backgroundColor: isChallenge ? '#fbbf24' : isListen ? '#e879f9' : theme.hex,
                }}
              />
            </div>
          </div>

          {/* 3 - 2 - 1 - HRAJ! Countdown Overlay */}
          {countdown !== null && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-zinc-950/75 backdrop-blur-xs">
              <div className="text-xs font-black uppercase tracking-widest text-zinc-300">
                {t('learn.hud.getReady')}
              </div>
              <div className="mt-1 font-mono text-7xl font-black drop-shadow-2xl" style={{ color: '#fbbf24' }}>
                {countdown}
              </div>
            </div>
          )}

          {/* Floating Hit Grade Badge */}
          {lastGrade && running && isChallenge && (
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

          {/* DUOLINGO CELEBRATION OVERLAY */}
          {sessionResult && (
            <div className="absolute inset-0 z-30 flex items-center justify-center rounded-2xl bg-zinc-950/88 p-4 backdrop-blur-md">
              <div className="w-full max-w-md rounded-2xl border border-amber-400/45 bg-zinc-900 p-6 text-center shadow-2xl">
                <div className="mb-2 flex justify-center gap-2">
                  {[1, 2, 3].map((i) => (
                    <Star
                      key={i}
                      className={`h-10 w-10 transition ${
                        i <= sessionResult.stars
                          ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_16px_rgba(251,191,36,0.75)]'
                          : 'text-zinc-700'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center justify-center gap-2">
                  <Award className="h-5 w-5 text-amber-400" />
                  <h3 className="text-lg font-black text-white">
                    {isPractice ? t('duolingo.practiceDoneTitle') : t('duolingo.challengeDoneTitle')}
                  </h3>
                </div>
                {sessionResult.isNewRecord && (
                  <div className="mt-1 text-[11px] font-black uppercase tracking-wider text-amber-300">
                    {t('learn.result.newRecord')}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-zinc-950 p-2.5">
                    <div className="text-[10px] text-zinc-500">{t('learn.hud.accuracy')}</div>
                    <div className="font-mono text-lg font-black text-emerald-300">
                      {sessionResult.accuracyPercent}%
                    </div>
                  </div>
                  <div className="rounded-xl bg-zinc-950 p-2.5">
                    <div className="text-[10px] text-zinc-500">{t('learn.result.maxCombo')}</div>
                    <div className="font-mono text-lg font-black text-amber-300">
                      ×{sessionResult.maxCombo}
                    </div>
                  </div>
                  <div className="rounded-xl bg-zinc-950 p-2.5">
                    <div className="text-[10px] text-zinc-500">XP</div>
                    <div className="font-mono text-lg font-black text-cyan-300">
                      +{sessionResult.xpEarned}
                    </div>
                  </div>
                </div>

                {/* Melodics-style Timing Drift & L/P Hand Accuracy */}
                {typeof sessionResult.avgDeltaMs === 'number' && (
                  <div className="mt-3 space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/90 p-3 text-left text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-zinc-400">{t('v3.analytics.timing')}</span>
                      <span className="font-mono font-bold text-zinc-200">
                        {Math.abs(sessionResult.avgDeltaMs) <= 25
                          ? t('v3.analytics.onBeat')
                          : sessionResult.avgDeltaMs < 0
                            ? t('v3.analytics.early', { ms: Math.abs(sessionResult.avgDeltaMs) })
                            : t('v3.analytics.late', { ms: sessionResult.avgDeltaMs })}
                      </span>
                    </div>
                    <div className="relative h-2 rounded-full bg-zinc-800">
                      <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-emerald-400" />
                      <div
                        className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-cyan-400"
                        style={{
                          left: `${Math.max(8, Math.min(92, 50 + (sessionResult.avgDeltaMs / 250) * 42))}%`,
                        }}
                      />
                    </div>
                    {(sessionResult.leftAccuracy !== null || sessionResult.rightAccuracy !== null) && (
                      <div className="flex items-center justify-between pt-0.5 font-mono text-[10px] text-zinc-400">
                        <span>
                          {t('v3.analytics.leftHand')}:{' '}
                          <strong className="text-cyan-300">
                            {sessionResult.leftAccuracy ?? '—'}%
                          </strong>
                        </span>
                        <span>
                          {t('v3.analytics.rightHand')}:{' '}
                          <strong className="text-rose-300">
                            {sessionResult.rightAccuracy ?? '—'}%
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadScoreCardPng({
                        result: sessionResult,
                        playerName: activeProfile.name,
                        rankLabel: t(rank.nameKey),
                        accentHex: theme.hex,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>{t('v3.share.scoreCardBtn')}</span>
                  </button>

                  {isPractice ? (
                    <button
                      type="button"
                      onClick={() => void startStep('challenge', true)}
                      className="rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-black text-zinc-950 hover:bg-amber-300"
                    >
                      {t('duolingo.readyForChallenge')} 🔥
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startStep('challenge', true)}
                      className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-xs font-bold text-zinc-200 hover:bg-zinc-800"
                    >
                      {t('learn.result.playAgain')}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleNextCurriculumLesson}
                    className={`inline-flex items-center gap-1 rounded-xl px-5 py-2.5 text-xs font-black ${theme.buttonClass}`}
                  >
                    <span>{t('duolingo.nextLessonBtn')}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Compact Note Strip (Click to jump or set A-B loop) */}
        <div className="bbs-panel rounded-2xl p-3">
          {abSelecting && (
            <p className="mb-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
              {t('learn.controls.abHint')}
            </p>
          )}
          <div ref={noteStripRef} className="flex gap-1.5 overflow-x-auto pb-1">
            {schedule.items.map((it, idx) => {
              const isCur = idx === currentIdx;
              const inAb =
                loopA !== null &&
                loopB !== null &&
                idx >= Math.min(loopA, loopB) &&
                idx <= Math.max(loopA, loopB);
              const firstHand = handFor(it.tokens[0]!, settings.mirrored);
              const borderCol =
                it.tokens.length > 1
                  ? 'border-pink-500/50'
                  : firstHand === 'L'
                    ? 'border-cyan-500/40'
                    : firstHand === 'P'
                      ? 'border-rose-500/40'
                      : 'border-amber-500/40';
              return (
                <button
                  key={idx}
                  type="button"
                  data-step={idx}
                  onClick={() => handleNoteChipClick(idx)}
                  className={`flex min-w-[46px] shrink-0 flex-col items-center rounded-xl border px-2 py-1 font-mono transition ${
                    isCur
                      ? 'scale-105 border-amber-400 bg-amber-400/20 text-white shadow'
                      : inAb
                        ? 'border-amber-400/70 bg-amber-400/10 text-amber-100'
                        : `${borderCol} bg-zinc-950 text-zinc-300 hover:bg-zinc-900`
                  }`}
                >
                  <span className="text-xs font-black">{it.tokens.join('+')}</span>
                  <span className="text-[9px] text-zinc-400">
                    {it.tokens.length > 1 ? 'L+P' : firstHand === 'Střed' ? '●' : firstHand}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // DEFAULT VIEW: „MOJE CESTA“ (Duolingo Path) & „DALŠÍ SKLADBY“
  // =========================================================================
  return (
    <div className="mx-auto max-w-[1280px] space-y-5 p-3 sm:p-4">
      {/* Top Duolingo Motivation Bar */}
      <div className="bbs-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-black text-amber-300">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            <span className="font-mono">
              {pathStats.earnedStars} / {pathStats.maxStars}
            </span>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-orange-500/40 bg-orange-500/10 px-3 py-1.5 text-xs font-black text-orange-300">
            <Flame className="h-4 w-4" />
            <span className="font-mono">{gamification.streakDays}</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-black text-cyan-300">
            <Sparkles className="h-4 w-4" />
            <span className="font-mono">{gamification.xp} XP</span>
          </div>
          <span className="hidden rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-[11px] font-bold text-zinc-300 sm:inline">
            {t(rank.nameKey)}
          </span>
        </div>

        <button
          type="button"
          onClick={() => openCurriculumLesson(pathStats.nextLesson, 'practice')}
          className={`inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-black uppercase tracking-wide shadow-lg transition hover:scale-[1.02] ${theme.buttonClass}`}
        >
          <Play className="h-4 w-4 fill-current" />
          <span>
            {pathStats.allDone
              ? t('duolingo.allDoneBtn')
              : t('duolingo.continueBtn', { num: pathStats.nextLesson.lessonNumber })}
          </span>
        </button>
      </div>

      {/* Compact Sub-Tabs: Moje Cesta vs Další skladby */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('path')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-black uppercase tracking-wide transition ${
            subTab === 'path'
              ? `${theme.buttonClass} border-transparent`
              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          <span>{t('duolingo.tabs.path')} (20)</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('library')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-black uppercase tracking-wide transition ${
            subTab === 'library'
              ? `${theme.buttonClass} border-transparent`
              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
          }`}
        >
          <Music2 className="h-3.5 w-3.5" />
          <span>
            {t('duolingo.tabs.library')} ({builtinSongs.length + userSongs.length})
          </span>
        </button>
      </div>

      {/* VIEW A: 5-CHAPTER DUOLINGO PATH */}
      {subTab === 'path' && (
        <div className="space-y-6">
          {CURRICULUM_CHAPTERS.map((chapter) => {
            const lessons = DUOLINGO_CURRICULUM.filter((l) => l.chapter === chapter.id);
            const chStars = lessons.reduce((acc, l) => acc + (records[l.id]?.stars ?? 0), 0);
            return (
              <section
                key={chapter.id}
                className={`bbs-panel rounded-3xl border p-4 sm:p-5 ${chapter.borderClass}`}
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-black text-white">{t(chapter.titleKey)}</h3>
                    <p className="text-xs text-zinc-400">{t(chapter.subtitleKey)}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-mono text-xs font-black ${chapter.badgeClass}`}
                  >
                    <Star className="h-3.5 w-3.5 fill-current" />
                    {chStars} / {lessons.length * 3}
                  </span>
                </div>

                {/* Alternating stepping-stone nodes */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {lessons.map((lesson) => {
                    const rec = records[lesson.id];
                    const stars = rec?.stars ?? 0;
                    const isNext = pathStats.nextLesson.id === lesson.id && !pathStats.allDone;
                    const sched = scheduleCurriculumLesson(lesson);
                    const hasChords = lesson.events.some((e) => e.tokens.length > 1);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => openCurriculumLesson(lesson, 'practice')}
                        className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 ${
                          isNext
                            ? 'border-amber-400 bg-zinc-800/90 shadow-[0_0_24px_rgba(251,191,36,0.25)]'
                            : stars > 0
                              ? 'border-emerald-500/35 bg-zinc-900/90 hover:border-emerald-400/60'
                              : 'border-zinc-800 bg-zinc-950/80 hover:border-zinc-600'
                        }`}
                      >
                        <div>
                          <div className="mb-2 flex items-center justify-between">
                            <span
                              className="flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs font-black text-zinc-950 shadow"
                              style={{ backgroundColor: isNext ? '#fbbf24' : chapter.color }}
                            >
                              {lesson.lessonNumber}
                            </span>
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3].map((i) => (
                                <Star
                                  key={i}
                                  className={`h-4 w-4 ${
                                    i <= stars
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-zinc-700'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          <div className="text-sm font-black leading-snug text-zinc-100 group-hover:text-white">
                            {t(lesson.titleKey)}
                          </div>
                          <div className="mt-0.5 text-[11px] text-zinc-400">{lesson.artist}</div>
                        </div>

                        <div className="mt-3 flex items-center justify-between text-[10px] font-bold text-zinc-400">
                          <span className="font-mono">
                            {lesson.bpm} BPM • {Math.round(sched.totalSec)}s
                          </span>
                          {hasChords ? (
                            <span className="rounded bg-pink-500/15 px-1.5 py-0.5 text-pink-300">
                              L+P
                            </span>
                          ) : stars === 3 ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-white" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* VIEW B: ADDITIONAL & CUSTOM SONGS LIBRARY */}
      {subTab === 'library' && (
        <div className="bbs-panel space-y-4 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-white">{t('duolingo.libraryTitle')}</h3>
              <p className="text-xs text-zinc-400">{t('duolingo.libraryHint')}</p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('learn.searchPlaceholder')}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredLibrarySongs.map((s) => {
              const rec = records[s.slug];
              const stars = rec?.stars ?? 0;
              return (
                <button
                  key={s.slug}
                  type="button"
                  onClick={() => openLibrarySong(s, 'practice')}
                  className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 text-left transition hover:border-cyan-400/60 hover:bg-zinc-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-black text-zinc-100">{s.title}</div>
                      <div className="truncate text-[11px] text-zinc-400">{s.artist}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      {[1, 2, 3].map((i) => (
                        <Star
                          key={i}
                          className={`h-3.5 w-3.5 ${
                            i <= stars ? 'fill-amber-400 text-amber-400' : 'text-zinc-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-zinc-400">
                    <span className="font-mono">
                      {s.bpm} BPM • {t('common.notesCount', { count: s.notes.length })}
                    </span>
                    <Trophy className="h-3.5 w-3.5 text-zinc-600" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
