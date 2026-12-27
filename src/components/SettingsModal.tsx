import {
  AlertOctagon,
  Check,
  Database,
  Download,
  Mic,
  Palette,
  RefreshCw,
  RotateCcw,
  Settings,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { SHAMANN_15_TONGUES, type NoteToken } from '../lib/drumConfig';
import type {
  AudioInputDeviceOption,
  ConcertPitchHz,
  DrumOrnamentId,
  LabelMode,
  ReverbPresetId,
  TimbreId,
} from '../core/config/appSettings';
import {
  ACCENT_THEMES,
  useProfileStore,
  type AccentThemeId,
} from '../store/useProfileStore';
import { useStudioStore } from '../store/useStudioStore';

type SettingsTabId = 'audio' | 'mic' | 'ui' | 'data';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const TAB_ITEMS: ReadonlyArray<{ id: SettingsTabId; labelKey: string; icon: typeof Volume2 }> = [
  { id: 'audio', labelKey: 'settings.tabs.audio', icon: Volume2 },
  { id: 'mic', labelKey: 'settings.tabs.mic', icon: Mic },
  { id: 'ui', labelKey: 'settings.tabs.ui', icon: Palette },
  { id: 'data', labelKey: 'settings.tabs.data', icon: Database },
];

const ACCENT_ORDER: readonly AccentThemeId[] = [
  'neon-cyan',
  'crimson-metal',
  'pixel-violet',
  'toxic-acid',
];

const ORNAMENT_ORDER: readonly DrumOrnamentId[] = ['cyber', 'voxel', 'rock', 'astral'];

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const { t, i18n } = useTranslation();
  const [activeTab, setActiveTab] = useState<SettingsTabId>('audio');
  const [micDevices, setMicDevices] = useState<AudioInputDeviceOption[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [sampleTargetToken, setSampleTargetToken] = useState<NoteToken>('3.');
  const importRef = useRef<HTMLInputElement | null>(null);
  const sampleFileRef = useRef<HTMLInputElement | null>(null);

  const snap = useStudioStore((s) => s.snapshot);
  const settings = snap.settings;
  const updateSettings = useStudioStore((s) => s.updateSettings);
  const resetSettings = useStudioStore((s) => s.resetSettings);
  const toggleMic = useStudioStore((s) => s.toggleMic);
  const enumerateMicrophones = useStudioStore((s) => s.enumerateMicrophones);
  const playTestArpeggio = useStudioStore((s) => s.playTestArpeggio);
  const panic = useStudioStore((s) => s.panic);
  const importCustomSample = useStudioStore((s) => s.importCustomSample);
  const clearCustomSamples = useStudioStore((s) => s.clearCustomSamples);
  const exportFullBackupJson = useStudioStore((s) => s.exportFullBackupJson);
  const importFullBackupJson = useStudioStore((s) => s.importFullBackupJson);

  const profiles = useProfileStore((s) => s.profiles);
  const activeProfileId = useProfileStore((s) => s.activeProfileId);
  const updateActiveAccent = useProfileStore((s) => s.updateActiveAccent);
  const rehydrateProfiles = useProfileStore((s) => s.rehydrate);
  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0]!;
  const theme = ACCENT_THEMES[activeProfile.accent];
  const currentLang = i18n.language.startsWith('en') ? 'en' : 'cs';

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const refreshMics = useCallback(async () => {
    const list = await enumerateMicrophones();
    setMicDevices(list);
  }, [enumerateMicrophones]);

  useEffect(() => {
    if (!open) return;
    void refreshMics();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, refreshMics]);

  if (!open || typeof document === 'undefined') return null;

  const handleExport = () => {
    const json = exportFullBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `borkks-tongue-drum-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashNotice(t('settings.data.exported'));
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const ok = importFullBackupJson(text);
    if (ok) {
      rehydrateProfiles();
      flashNotice(t('settings.data.imported'));
    } else {
      flashNotice(t('settings.data.importInvalid'));
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-700/90 bg-zinc-950 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950"
              style={{ color: theme.hex }}
            >
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-zinc-100">
                {t('settings.title')}
              </h2>
              <p className="text-[11px] text-zinc-400">{t('settings.subtitle')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline">
              Ctrl + ,
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {notice && (
          <div className="flex items-center gap-2 border-b border-emerald-500/30 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Sidebar */}
          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-zinc-800 bg-zinc-900/50 p-2 md:w-52 md:flex-col md:border-b-0 md:border-r">
            {TAB_ITEMS.map(({ id, labelKey, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                    active
                      ? `${theme.buttonClass} shadow-sm`
                      : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t(labelKey)}</span>
                </button>
              );
            })}
          </nav>

          {/* Content */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            {/* TAB 1: AUDIO & DRUM */}
            {activeTab === 'audio' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs font-bold text-zinc-200">
                        <span>{t('settings.audio.volume')}</span>
                        <span className="font-mono text-cyan-300">
                          {Math.round(settings.masterVolume * 100)} %
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={settings.masterVolume}
                        onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })}
                        className="w-full accent-cyan-400"
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 text-xs font-bold text-zinc-200">
                        {t('settings.audio.timbre')}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['mallet', 'finger', 'ethereal'] as TimbreId[]).map((tb) => (
                          <button
                            key={tb}
                            type="button"
                            onClick={() => updateSettings({ timbre: tb })}
                            className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                              settings.timbre === tb
                                ? theme.badgeClass
                                : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {t(`drum.timbres.${tb}`)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-bold text-zinc-200">
                        {t('settings.audio.concertPitch')}
                      </span>
                      <div className="flex gap-1">
                        {([440, 432] as ConcertPitchHz[]).map((hz) => (
                          <button
                            key={hz}
                            type="button"
                            onClick={() => updateSettings({ concertPitchHz: hz })}
                            className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold ${
                              settings.concertPitchHz === hz
                                ? theme.badgeClass
                                : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {hz} Hz
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Space Reverb */}
                  <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                    <div className="text-xs font-black uppercase tracking-wider text-zinc-200">
                      {t('settings.audio.reverbTitle')}
                    </div>

                    <label className="flex cursor-pointer items-center justify-between text-xs text-zinc-200">
                      <span>{t('settings.audio.reverbEnable')}</span>
                      <input
                        type="checkbox"
                        checked={settings.reverbEnabled}
                        onChange={(e) => updateSettings({ reverbEnabled: e.target.checked })}
                        className="h-4 w-4 accent-cyan-400"
                      />
                    </label>

                    <div className={settings.reverbEnabled ? '' : 'pointer-events-none opacity-40'}>
                      <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-300">
                        <span>{t('settings.audio.reverbMix')}</span>
                        <span className="font-mono text-cyan-300">
                          {Math.round((settings.reverbMix / 0.75) * 100)} %
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={0.75}
                        step={0.01}
                        value={settings.reverbMix}
                        onChange={(e) => updateSettings({ reverbMix: Number(e.target.value) })}
                        className="w-full accent-cyan-400"
                      />
                      <div className="mt-2 grid grid-cols-3 gap-1.5">
                        {(['room', 'hall', 'cathedral'] as ReverbPresetId[]).map((pr) => (
                          <button
                            key={pr}
                            type="button"
                            onClick={() => updateSettings({ reverbPreset: pr })}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                              settings.reverbPreset === pr
                                ? theme.badgeClass
                                : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {t(`drum.reverb.${pr}`)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Shamann 14" Layout */}
                <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-zinc-200">
                      {t('settings.audio.drumLayoutTitle')}
                    </h3>
                    <button
                      type="button"
                      onClick={() => playTestArpeggio()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>{t('settings.audio.testSound')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200">
                      <span>{t('settings.audio.mirror')}</span>
                      <input
                        type="checkbox"
                        checked={settings.mirrored}
                        onChange={(e) => updateSettings({ mirrored: e.target.checked })}
                        className="h-4 w-4 accent-cyan-400"
                      />
                    </label>
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs">
                      <span className="text-zinc-300">{t('settings.audio.labelMode')}</span>
                      <select
                        value={settings.labelMode}
                        onChange={(e) =>
                          updateSettings({ labelMode: e.target.value as LabelMode })
                        }
                        className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-100"
                      >
                        <option value="numbers">{t('drum.labels.numbers')}</option>
                        <option value="notes">{t('drum.labels.notes')}</option>
                        <option value="both">{t('drum.labels.both')}</option>
                        <option value="keys">{t('drum.labels.keys')}</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Custom Real-Drum Samples (Optional 15-tongue acoustic capture) */}
                <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-black uppercase tracking-wider text-zinc-200">
                        {t('settings.audio.customSamplesTitle')} ({snap.customSampleTokens.length}/15)
                      </h3>
                      <p className="text-[11px] text-zinc-400">
                        {t('settings.audio.customSamplesDesc')}
                      </p>
                    </div>
                    {snap.customSampleTokens.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          void clearCustomSamples().then(() =>
                            flashNotice(t('settings.audio.customSamplesCleared'))
                          );
                        }}
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] font-bold text-zinc-300 hover:border-rose-400 hover:text-rose-200"
                      >
                        {t('settings.audio.customSamplesClear')}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={sampleTargetToken}
                      onChange={(e) => setSampleTargetToken(e.target.value as NoteToken)}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                    >
                      {SHAMANN_15_TONGUES.map((tg) => (
                        <option key={tg.token} value={tg.token}>
                          {tg.token} ({tg.czNote}){snap.customSampleTokens.includes(tg.token) ? ' ✓' : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => sampleFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{t('settings.audio.customSamplesUpload')}</span>
                    </button>
                    <input
                      ref={sampleFileRef}
                      type="file"
                      accept="audio/wav,audio/ogg,audio/mpeg,audio/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const buf = await f.arrayBuffer();
                        const ok = await importCustomSample(sampleTargetToken, buf);
                        flashNotice(
                          ok
                            ? t('settings.audio.customSamplesSaved', { token: sampleTargetToken })
                            : t('settings.audio.customSamplesFailed')
                        );
                      }}
                    />
                  </div>
                </div>

                {/* PANIC */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3">
                  <div>
                    <div className="text-xs font-black text-rose-200">
                      {t('settings.audio.panicTitle')}
                    </div>
                    <div className="text-[11px] text-rose-200/75">
                      {t('settings.audio.panicDesc')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      panic();
                      flashNotice(t('settings.audio.panicDone'));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-black uppercase text-white shadow hover:bg-rose-400"
                  >
                    <AlertOctagon className="h-4 w-4" />
                    <span>{t('settings.audio.panicBtn')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: MICROPHONE */}
            {activeTab === 'mic' && (
              <div className="space-y-4">
                <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-zinc-200">
                        {t('settings.mic.status')}:{' '}
                        <span
                          className={
                            snap.micStatus === 'active'
                              ? 'text-emerald-400'
                              : snap.micStatus === 'denied' || snap.micStatus === 'error'
                                ? 'text-rose-400'
                                : 'text-zinc-400'
                          }
                        >
                          {t(`settings.mic.statusValues.${snap.micStatus}`)}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void refreshMics()}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-bold text-zinc-300 hover:bg-zinc-800"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{t('settings.mic.refresh')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleMic()}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                          snap.micStatus === 'active'
                            ? 'bg-rose-500 text-white hover:bg-rose-400'
                            : theme.buttonClass
                        }`}
                      >
                        <Mic className="h-3.5 w-3.5" />
                        <span>
                          {snap.micStatus === 'active'
                            ? t('settings.mic.toggleOff')
                            : t('settings.mic.toggleOn')}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Input selector */}
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-zinc-300">
                      {t('settings.mic.deviceLabel')}
                    </label>
                    <select
                      value={settings.micDeviceId}
                      onChange={(e) => updateSettings({ micDeviceId: e.target.value })}
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                    >
                      <option value="">{t('settings.mic.systemDefault')}</option>
                      {micDevices.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Live Level Meter */}
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-400">
                      <span>{t('settings.mic.level')}</span>
                      <span className="font-mono text-emerald-300">
                        {snap.micHeard
                          ? `${snap.micHeard.token} (${snap.micHeard.czNote}) • ${snap.micHeard.cents >= 0 ? '+' : ''}${Math.round(snap.micHeard.cents)}c`
                          : `${Math.round(snap.micLevel * 100)} %`}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full border border-zinc-800 bg-zinc-950">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-amber-400 transition-all duration-75"
                        style={{ width: `${Math.round(snap.micLevel * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Calibration Sliders */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                    <div className="flex justify-between text-xs font-bold text-zinc-200">
                      <span>{t('settings.mic.noiseGate')}</span>
                      <span className="font-mono text-cyan-300">
                        {Math.round(settings.micNoiseGate * 1000)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.006}
                      max={0.055}
                      step={0.002}
                      value={settings.micNoiseGate}
                      onChange={(e) => updateSettings({ micNoiseGate: Number(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                    <p className="text-[11px] text-zinc-400">{t('settings.mic.noiseGateHint')}</p>
                  </div>

                  <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                    <div>
                      <div className="mb-1 flex justify-between text-xs font-bold text-zinc-200">
                        <span>{t('settings.mic.tolerance')}</span>
                        <span className="font-mono text-cyan-300">±{settings.micToleranceCents} c</span>
                      </div>
                      <input
                        type="range"
                        min={30}
                        max={65}
                        step={1}
                        value={settings.micToleranceCents}
                        onChange={(e) =>
                          updateSettings({ micToleranceCents: Number(e.target.value) })
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-xs font-bold text-zinc-200">
                        <span>{t('settings.mic.latency')}</span>
                        <span className="font-mono text-cyan-300">
                          {settings.micLatencyOffsetMs} ms
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={160}
                        step={5}
                        value={settings.micLatencyOffsetMs}
                        onChange={(e) =>
                          updateSettings({ micLatencyOffsetMs: Number(e.target.value) })
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: UI & LANGUAGE */}
            {activeTab === 'ui' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-200">
                      {t('settings.ui.language')}
                    </span>
                    <div className="flex overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => void i18n.changeLanguage('cs')}
                        className={`px-3 py-1 ${
                          currentLang === 'cs' ? theme.buttonClass : 'text-zinc-400'
                        }`}
                      >
                        Čeština
                      </button>
                      <button
                        type="button"
                        onClick={() => void i18n.changeLanguage('en')}
                        className={`px-3 py-1 ${
                          currentLang === 'en' ? theme.buttonClass : 'text-zinc-400'
                        }`}
                      >
                        English
                      </button>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between text-xs text-zinc-300">
                    <span>{t('settings.ui.showTooltips')}</span>
                    <input
                      type="checkbox"
                      checked={settings.showTooltips}
                      onChange={(e) => updateSettings({ showTooltips: e.target.checked })}
                      className="h-4 w-4 accent-cyan-400"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between text-xs text-zinc-300">
                    <span>{t('settings.ui.showKeyHints')}</span>
                    <input
                      type="checkbox"
                      checked={settings.showKeyboardHints}
                      onChange={(e) => updateSettings({ showKeyboardHints: e.target.checked })}
                      className="h-4 w-4 accent-cyan-400"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between text-xs text-zinc-300">
                    <span>{t('v3.settings.haptics')}</span>
                    <input
                      type="checkbox"
                      checked={settings.hapticsEnabled}
                      onChange={(e) => updateSettings({ hapticsEnabled: e.target.checked })}
                      className="h-4 w-4 accent-cyan-400"
                    />
                  </label>
                </div>

                <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                  <div>
                    <div className="mb-1.5 text-xs font-bold text-zinc-200">
                      {t('settings.ui.accent')}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ACCENT_ORDER.map((accentId) => {
                        const cfg = ACCENT_THEMES[accentId];
                        const active = activeProfile.accent === accentId;
                        return (
                          <button
                            key={accentId}
                            type="button"
                            onClick={() => updateActiveAccent(accentId)}
                            className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                              active
                                ? 'border-white/70 bg-zinc-800 text-white'
                                : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            <span
                              className="h-3 w-3 rounded-full"
                              style={{ backgroundColor: cfg.hex }}
                            />
                            <span className="truncate">{cfg.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 text-xs font-bold text-zinc-200">
                      {t('settings.ui.ornament')}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ORNAMENT_ORDER.map((orn) => (
                        <button
                          key={orn}
                          type="button"
                          onClick={() => updateSettings({ ornament: orn })}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                            settings.ornament === orn
                              ? theme.badgeClass
                              : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {t(`drum.ornaments.${orn}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: DATA & BACKUP */}
            {activeTab === 'data' && (
              <div className="space-y-4">
                <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-zinc-200">
                      {t('settings.data.backupTitle')}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {t('settings.data.backupDesc')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleExport}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${theme.buttonClass}`}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{t('settings.data.exportBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => importRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{t('settings.data.importBtn')}</span>
                    </button>
                    <input
                      ref={importRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => {
                        void handleImport(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                  <div className="text-xs font-bold text-zinc-200">
                    {t('settings.data.resetTitle')}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetSettings();
                      flashNotice(t('settings.data.resetDone'));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-bold text-zinc-300 hover:border-amber-400 hover:text-amber-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t('settings.data.resetBtn')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
