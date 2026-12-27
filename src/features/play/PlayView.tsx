import {
  ArrowRight,
  Circle,
  CloudRain,
  Dices,
  Download,
  FlipHorizontal2,
  Gauge,
  GraduationCap,
  Keyboard,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Play,
  Repeat,
  Sparkles,
  Square,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { handFor, TONGUE_BY_TOKEN } from '../../lib/drumConfig';
import type { AmbientBackingId } from '../../core/audio/AmbientBackingEngine';
import type { LabelMode, ReverbPresetId, TimbreId } from '../../core/config/appSettings';
import { generateMusicalGroove, type PatternMood } from '../../core/learn/patternGenerator';
import { getDrumRuntime } from '../../core/runtime/DrumStudioRuntime';
import { DrumTunerPanel } from '../../components/DrumTunerPanel';
import { HelpTooltip } from '../../components/HelpTooltip';
import { TongueDrumCanvas } from '../../components/TongueDrumCanvas';
import { ACCENT_THEMES, useProfileStore } from '../../store/useProfileStore';
import { useStudioStore } from '../../store/useStudioStore';

const AMBIENT_MODES: readonly AmbientBackingId[] = ['off', 'rain-pad', 'cosmic', 'shaman', 'lofi'];
const GROOVE_MOODS: readonly PatternMood[] = ['zen', 'cinematic', 'zigzag', 'chords'];

export function PlayView() {
  const { t } = useTranslation();
  const [metroOn, setMetroOn] = useState(false);
  const [metroBpm, setMetroBpm] = useState(88);
  const [metroBeat, setMetroBeat] = useState(0);
  const [zenMode, setZenMode] = useState(false);
  const [tunerOpen, setTunerOpen] = useState(false);
  const metroTimerRef = useRef<number | null>(null);

  const snap = useStudioStore((s) => s.snapshot);
  const settings = snap.settings;
  const lastHitToken = useStudioStore((s) => s.lastHitToken);
  const lastHitSeq = useStudioStore((s) => s.lastHitSeq);
  const strikeToken = useStudioStore((s) => s.strikeToken);
  const playShellSlap = useStudioStore((s) => s.playShellSlap);
  const setAmbientMode = useStudioStore((s) => s.setAmbientMode);
  const setAmbientKey = useStudioStore((s) => s.setAmbientKey);
  const setAmbientVolume = useStudioStore((s) => s.setAmbientVolume);
  const looperTogglePlay = useStudioStore((s) => s.looperTogglePlay);
  const looperToggleRecord = useStudioStore((s) => s.looperToggleRecord);
  const looperToggleMute = useStudioStore((s) => s.looperToggleMute);
  const looperClearLayer = useStudioStore((s) => s.looperClearLayer);
  const looperClearAll = useStudioStore((s) => s.looperClearAll);
  const looperSetBpm = useStudioStore((s) => s.looperSetBpm);
  const looperSetBars = useStudioStore((s) => s.looperSetBars);
  const exportLooperWav = useStudioStore((s) => s.exportLooperWav);
  const launchGeneratedGroove = useStudioStore((s) => s.launchGeneratedGroove);
  const updateSettings = useStudioStore((s) => s.updateSettings);
  const toggleMic = useStudioStore((s) => s.toggleMic);
  const playTestArpeggio = useStudioStore((s) => s.playTestArpeggio);
  const setActiveSection = useStudioStore((s) => s.setActiveSection);

  const activeProfile = useProfileStore(
    (s) => s.profiles.find((p) => p.id === s.activeProfileId) ?? s.profiles[0]!
  );
  const theme = ACCENT_THEMES[activeProfile.accent];

  useEffect(() => {
    if (!metroOn) {
      if (metroTimerRef.current !== null) {
        window.clearInterval(metroTimerRef.current);
        metroTimerRef.current = null;
      }
      setMetroBeat(0);
      return;
    }
    const runtime = getDrumRuntime();
    let beat = 0;
    const tick = () => {
      runtime.playMetronome(beat % 4 === 0);
      setMetroBeat((beat % 4) + 1);
      beat += 1;
    };
    tick();
    const intervalMs = Math.max(250, Math.round(60000 / metroBpm));
    metroTimerRef.current = window.setInterval(tick, intervalMs);
    return () => {
      if (metroTimerRef.current !== null) {
        window.clearInterval(metroTimerRef.current);
        metroTimerRef.current = null;
      }
    };
  }, [metroOn, metroBpm]);

  const lastSpec = lastHitToken ? TONGUE_BY_TOKEN[lastHitToken] : null;
  const lastHand = lastHitToken ? handFor(lastHitToken, settings.mirrored) : null;
  const micActive = snap.micStatus === 'active';
  const looperHasEvents = snap.looper.layers.some((l) => l.events.length > 0);

  const handleExportWav = () => {
    const blob = exportLooperWav();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tongue-drum-loop-${snap.looper.bpm}bpm.wav`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (zenMode) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-84px)] max-w-[1100px] flex-col items-center justify-center gap-4 p-4">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-xl border border-zinc-800 bg-zinc-950/90 p-1">
            {AMBIENT_MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => void setAmbientMode(m)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  snap.ambientMode === m ? theme.buttonClass : 'text-zinc-400 hover:text-white'
                }`}
              >
                {t(`v3.ambient.modes.${m}`)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setZenMode(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-cyan-400 hover:text-white"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>{t('v3.zen.exit')}</span>
          </button>
        </div>

        <div className="w-full max-w-[640px]">
          <TongueDrumCanvas
            accentHex={theme.hex}
            mirrored={settings.mirrored}
            labelMode={settings.labelMode}
            ornament={settings.ornament}
            heardToken={snap.micHeard?.token ?? null}
            flashToken={lastHitToken}
            flashSeq={lastHitSeq}
            onStrike={(tok, vel) => strikeToken(tok, vel, 'pointer')}
            onShellSlap={(vel) => playShellSlap(vel)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-3 sm:p-4">
      {/* Top Toolbar */}
      <div className="bbs-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
        <div>
          <h2 className="text-base font-black tracking-wide text-white">{t('play.title')}</h2>
          <p className="text-xs text-zinc-400">{t('play.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Labels selector */}
          <div className="flex overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 p-0.5 text-[11px] font-bold">
            {(['numbers', 'notes', 'both', 'keys'] as LabelMode[]).map((lm) => (
              <button
                key={lm}
                type="button"
                onClick={() => updateSettings({ labelMode: lm })}
                className={`rounded-lg px-2.5 py-1 transition ${
                  settings.labelMode === lm
                    ? theme.buttonClass
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {t(`drum.labels.${lm}`)}
              </button>
            ))}
          </div>

          <HelpTooltip text={t('tooltips.mirror')}>
            <button
              type="button"
              onClick={() => updateSettings({ mirrored: !settings.mirrored })}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                settings.mirrored
                  ? theme.badgeClass
                  : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white'
              }`}
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" />
              <span>{t('drum.mirrorBtn')}</span>
            </button>
          </HelpTooltip>

          <button
            type="button"
            onClick={() => setZenMode(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-300 hover:border-cyan-400 hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>{t('v3.zen.enter')}</span>
          </button>

          <button
            type="button"
            onClick={() => setTunerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              tunerOpen
                ? theme.badgeClass
                : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white'
            }`}
          >
            <Gauge className="h-3.5 w-3.5" />
            <span>{t('v3.tuner.btn')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('learn')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-black transition ${theme.buttonClass}`}
          >
            <GraduationCap className="h-4 w-4" />
            <span>{t('play.openLearn')}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Split: Drum + Studio Controls */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Interactive Shamann 14" Drum */}
        <div className="space-y-4 lg:col-span-7">
          <div className="bbs-panel flex flex-col items-center justify-center rounded-2xl p-4">
            <TongueDrumCanvas
              accentHex={theme.hex}
              mirrored={settings.mirrored}
              labelMode={settings.labelMode}
              ornament={settings.ornament}
              heardToken={snap.micHeard?.token ?? null}
              flashToken={lastHitToken}
              flashSeq={lastHitSeq}
              onStrike={(tok, vel) => strikeToken(tok, vel, 'pointer')}
              onShellSlap={(vel) => playShellSlap(vel)}
            />
            <p className="mt-2 text-[11px] text-zinc-500">{t('v3.shellSlapHint')}</p>
          </div>

          {tunerOpen && <DrumTunerPanel />}

          {/* 3-Layer Groove Looper + WAV Export */}
          <div className="bbs-panel space-y-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Repeat className="h-4 w-4 text-cyan-400" />
                <span className="text-xs font-black uppercase tracking-wider text-zinc-100">
                  {t('v3.looper.title')}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={looperTogglePlay}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-black ${
                    snap.looper.playing ? 'bg-rose-500 text-white' : theme.buttonClass
                  }`}
                >
                  {snap.looper.playing ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  <span>{snap.looper.playing ? t('v3.looper.stop') : t('v3.looper.play')}</span>
                </button>
                <div className="flex overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 text-[10px] font-bold">
                  {([4, 8] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => looperSetBars(b)}
                      className={`px-2 py-1 ${
                        snap.looper.bars === b ? theme.buttonClass : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {b} {t('v3.looper.bars')}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={55}
                  max={150}
                  value={snap.looper.bpm}
                  onChange={(e) => looperSetBpm(Number(e.target.value))}
                  aria-label="Looper BPM"
                  className="w-16 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-[11px] text-zinc-100"
                />
                <button
                  type="button"
                  disabled={!looperHasEvents}
                  onClick={handleExportWav}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
                >
                  <Download className="h-3 w-3" />
                  <span>.WAV</span>
                </button>
                {looperHasEvents && (
                  <button
                    type="button"
                    onClick={looperClearAll}
                    title={t('v3.looper.clearAll')}
                    className="rounded-lg border border-zinc-800 bg-zinc-950 p-1 text-zinc-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Loop Progress Bar */}
            <div className="h-1.5 overflow-hidden rounded-full bg-zinc-950">
              <div
                className="h-full transition-none"
                style={{
                  width: `${Math.round(snap.looper.progress01 * 100)}%`,
                  backgroundColor: snap.looper.recordingLayer !== null ? '#f43f5e' : theme.hex,
                }}
              />
            </div>

            {/* 3 Layers: Bass / Melody / Ornaments */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {snap.looper.layers.map((layer) => {
                const isRec = snap.looper.recordingLayer === layer.id;
                return (
                  <div
                    key={layer.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
                      isRec
                        ? 'border-rose-500/60 bg-rose-500/10'
                        : 'border-zinc-800 bg-zinc-950/80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-black text-zinc-100">
                        {t(`v3.looper.layer${layer.id}`)}
                      </div>
                      <div className="font-mono text-[10px] text-zinc-500">
                        {layer.events.length}×
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => looperToggleRecord(layer.id)}
                        title={t('v3.looper.rec')}
                        className={`rounded-lg p-1.5 transition ${
                          isRec
                            ? 'animate-pulse bg-rose-500 text-white'
                            : 'border border-zinc-700 bg-zinc-900 text-rose-400 hover:bg-rose-500/20'
                        }`}
                      >
                        <Circle className="h-3 w-3 fill-current" />
                      </button>
                      <button
                        type="button"
                        onClick={() => looperToggleMute(layer.id)}
                        title={t('v3.looper.mute')}
                        className={`rounded-lg border p-1.5 ${
                          layer.muted
                            ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                            : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white'
                        }`}
                      >
                        {layer.muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        disabled={layer.events.length === 0}
                        onClick={() => looperClearLayer(layer.id)}
                        title={t('v3.looper.clear')}
                        className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-500 hover:text-rose-400 disabled:opacity-30"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Acoustic & Mic Studio Rack */}
        <div className="space-y-3.5 lg:col-span-5">
          {/* Last Hit Readout */}
          <div className="bbs-panel rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-zinc-400">
                {t('play.lastTone')}
              </span>
              {lastHand && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${
                    lastHand === 'L'
                      ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                      : lastHand === 'P'
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {lastHand === 'L'
                    ? t('drum.leftShort')
                    : lastHand === 'P'
                      ? t('drum.rightShort')
                      : t('drum.centerShort')}
                </span>
              )}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-4xl font-black text-white">
                  {lastSpec ? lastSpec.token : '—'}
                </span>
                <span className="font-mono text-lg font-bold text-zinc-300">
                  {lastSpec ? `${lastSpec.czNote} (${lastSpec.freq} Hz)` : t('play.noneYet')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => playTestArpeggio()}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:border-cyan-400 hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                <span>{t('play.quickArpeggio')}</span>
              </button>
            </div>
          </div>

          {/* Acoustic Profile + True-Bypass Space Reverb */}
          <div className="bbs-panel space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-zinc-200">
                <Waves className="h-4 w-4 text-cyan-400" />
                {t('settings.audio.timbre')}
              </span>
              <span className="font-mono text-[11px] text-zinc-400">
                {settings.concertPitchHz} Hz
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['mallet', 'finger', 'ethereal'] as TimbreId[]).map((tb) => (
                <button
                  key={tb}
                  type="button"
                  onClick={() => updateSettings({ timbre: tb })}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    settings.timbre === tb
                      ? theme.badgeClass
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {t(`drum.timbres.${tb}`)}
                </button>
              ))}
            </div>

            {/* True-Bypass Space Reverb Controls */}
            <div className="space-y-2 border-t border-zinc-800 pt-3">
              <div className="flex items-center justify-between gap-2">
                <HelpTooltip text={t('tooltips.reverb')}>
                  <span className="text-xs font-bold text-zinc-200">{t('drum.reverb.label')}</span>
                </HelpTooltip>
                <button
                  type="button"
                  onClick={() => updateSettings({ reverbEnabled: !settings.reverbEnabled })}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                    settings.reverbEnabled
                      ? theme.badgeClass
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  }`}
                >
                  {settings.reverbEnabled
                    ? `${t(`drum.reverb.${settings.reverbPreset}`)} • ${Math.round((settings.reverbMix / 0.75) * 100)} %`
                    : t('drum.reverb.bypass')}
                </button>
              </div>

              {settings.reverbEnabled && (
                <div className="space-y-2">
                  <input
                    type="range"
                    min={0.05}
                    max={0.75}
                    step={0.01}
                    value={settings.reverbMix}
                    onChange={(e) => updateSettings({ reverbMix: Number(e.target.value) })}
                    className="w-full accent-cyan-400"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['room', 'hall', 'cathedral'] as ReverbPresetId[]).map((pr) => (
                      <button
                        key={pr}
                        type="button"
                        onClick={() => updateSettings({ reverbPreset: pr })}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                          settings.reverbPreset === pr
                            ? theme.badgeClass
                            : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {t(`drum.reverb.${pr}`)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Ambient Soundscapes (Offline Procedural Backing) */}
          <div className="bbs-panel space-y-2.5 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-zinc-200">
                <CloudRain className="h-4 w-4 text-cyan-400" />
                {t('v3.ambient.title')}
              </span>
              <div className="flex overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 text-[10px] font-bold">
                {(['C', 'Am'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setAmbientKey(k)}
                    className={`px-2 py-0.5 ${
                      snap.ambientKey === k ? theme.buttonClass : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {k === 'C' ? 'C dur' : 'A moll'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {AMBIENT_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => void setAmbientMode(m)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                    snap.ambientMode === m
                      ? theme.badgeClass
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
                  }`}
                >
                  {t(`v3.ambient.modes.${m}`)}
                </button>
              ))}
            </div>

            {snap.ambientMode !== 'off' && (
              <div className="flex items-center gap-2 pt-1">
                <span className="text-[11px] text-zinc-400">{t('v3.ambient.volume')}</span>
                <input
                  type="range"
                  min={0.05}
                  max={0.65}
                  step={0.01}
                  value={snap.ambientVolume}
                  onChange={(e) => setAmbientVolume(Number(e.target.value))}
                  className="flex-1 accent-cyan-400"
                />
                <span className="w-9 text-right font-mono text-[11px] text-cyan-300">
                  {Math.round((snap.ambientVolume / 0.65) * 100)}%
                </span>
              </div>
            )}
          </div>

          {/* 🎲 Musical Groove Generator */}
          <div className="bbs-panel space-y-2 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-zinc-200">
                <Dices className="h-4 w-4 text-amber-400" />
                {t('v3.generator.title')}
              </span>
              <span className="text-[10px] text-zinc-500">{t('v3.generator.hint')}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {GROOVE_MOODS.map((mood) => (
                <button
                  key={mood}
                  type="button"
                  onClick={() => launchGeneratedGroove(generateMusicalGroove(mood))}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-[11px] font-bold text-zinc-200 transition hover:border-amber-400/60 hover:bg-zinc-900 hover:text-white"
                >
                  {t(`v3.generator.moods.${mood}`)}
                </button>
              ))}
            </div>
          </div>

          {/* Live Microphone Physical Drum Listener */}
          <div className="bbs-panel space-y-2.5 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-zinc-200">
                {micActive ? (
                  <Mic className="h-4 w-4 text-emerald-400" />
                ) : (
                  <MicOff className="h-4 w-4 text-zinc-500" />
                )}
                {t('play.micLive')}
              </span>
              <button
                type="button"
                onClick={() => void toggleMic()}
                className={`rounded-lg px-3 py-1 text-[11px] font-bold transition ${
                  micActive
                    ? 'bg-rose-500 text-white hover:bg-rose-400'
                    : 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                }`}
              >
                {micActive ? t('settings.mic.toggleOff') : t('settings.mic.toggleOn')}
              </button>
            </div>

            {micActive ? (
              <div className="space-y-2">
                <div className="h-2 overflow-hidden rounded-full border border-zinc-800 bg-zinc-950">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-amber-400 transition-all duration-75"
                    style={{ width: `${Math.round(snap.micLevel * 100)}%` }}
                  />
                </div>
                {snap.micHeard ? (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs">
                    <span className="font-bold text-emerald-200">
                      {t('play.micDetected')}:{' '}
                      <span className="font-mono text-base font-black text-white">
                        {snap.micHeard.token}
                      </span>{' '}
                      ({snap.micHeard.czNote})
                    </span>
                    <span className="font-mono text-[11px] text-emerald-300">
                      {Math.abs(snap.micHeard.cents) <= 10
                        ? t('play.micInTune')
                        : `${snap.micHeard.cents > 0 ? '+' : ''}${Math.round(snap.micHeard.cents)} c`}
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-400">{t('play.micListening')}</p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-zinc-400">{t('play.micOffHint')}</p>
            )}
          </div>

          {/* Metronome & Keyboard Legend */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="bbs-panel space-y-2 rounded-2xl p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-zinc-200">
                  <Timer className="h-3.5 w-3.5 text-amber-400" />
                  {t('play.metronome')}
                </span>
                <button
                  type="button"
                  onClick={() => setMetroOn((v) => !v)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    metroOn
                      ? theme.buttonClass
                      : 'border border-zinc-700 bg-zinc-900 text-zinc-300'
                  }`}
                >
                  {metroOn ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={50}
                  max={160}
                  step={1}
                  value={metroBpm}
                  onChange={(e) => setMetroBpm(Number(e.target.value))}
                  className="flex-1 accent-amber-400"
                />
                <span className="w-16 text-right font-mono text-xs font-bold text-amber-300">
                  {metroBpm} {t('play.bpm')}
                </span>
              </div>
              <div className="flex justify-center gap-2 pt-0.5">
                {[1, 2, 3, 4].map((b) => (
                  <span
                    key={b}
                    className={`h-2 w-2 rounded-full transition ${
                      metroBeat === b
                        ? b === 1
                          ? 'scale-125 bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                          : 'scale-110 bg-cyan-400'
                        : 'bg-zinc-800'
                    }`}
                  />
                ))}
              </div>
            </div>

            {settings.showKeyboardHints && (
              <div className="bbs-panel space-y-1.5 rounded-2xl p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-zinc-200">
                  <Keyboard className="h-3.5 w-3.5 text-purple-400" />
                  <span>{t('play.keyboardLegendTitle')}</span>
                </div>
                <p className="font-mono text-[11px] leading-relaxed text-zinc-400">
                  {t('play.keyboardLegendDesc')}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
