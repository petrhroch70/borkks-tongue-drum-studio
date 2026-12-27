import {
  ArrowRight,
  FlipHorizontal2,
  GraduationCap,
  Keyboard,
  Mic,
  MicOff,
  Sparkles,
  Timer,
  Waves,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { handFor, TONGUE_BY_TOKEN } from '../../lib/drumConfig';
import type { LabelMode, ReverbPresetId, TimbreId } from '../../core/config/appSettings';
import { getDrumRuntime } from '../../core/runtime/DrumStudioRuntime';
import { HelpTooltip } from '../../components/HelpTooltip';
import { TongueDrumCanvas } from '../../components/TongueDrumCanvas';
import { ACCENT_THEMES, useProfileStore } from '../../store/useProfileStore';
import { useStudioStore } from '../../store/useStudioStore';

export function PlayView() {
  const { t } = useTranslation();
  const [metroOn, setMetroOn] = useState(false);
  const [metroBpm, setMetroBpm] = useState(88);
  const [metroBeat, setMetroBeat] = useState(0);
  const metroTimerRef = useRef<number | null>(null);

  const snap = useStudioStore((s) => s.snapshot);
  const settings = snap.settings;
  const lastHitToken = useStudioStore((s) => s.lastHitToken);
  const lastHitSeq = useStudioStore((s) => s.lastHitSeq);
  const strikeToken = useStudioStore((s) => s.strikeToken);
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
        <div className="bbs-panel flex flex-col items-center justify-center rounded-2xl p-4 lg:col-span-7">
          <TongueDrumCanvas
            accentHex={theme.hex}
            mirrored={settings.mirrored}
            labelMode={settings.labelMode}
            ornament={settings.ornament}
            heardToken={snap.micHeard?.token ?? null}
            flashToken={lastHitToken}
            flashSeq={lastHitSeq}
            onStrike={(tok, vel) => strikeToken(tok, vel, 'pointer')}
          />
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
