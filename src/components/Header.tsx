import {
  BookOpen,
  Download,
  Globe,
  GraduationCap,
  HelpCircle,
  Mic,
  MicOff,
  MonitorDown,
  Music2,
  Play,
  Settings,
  ShieldCheck,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { WEB_APP_URL, WINDOWS_EXE_DOWNLOAD_URL } from '../core/config/distribution';
import { isTauriEnv, openExternalUrl } from '../core/storage/desktopBridge';
import { ACCENT_THEMES, useProfileStore } from '../store/useProfileStore';
import { useStudioStore, type AppSectionId } from '../store/useStudioStore';
import { ContextualHelpModal } from './ContextualHelpModal';
import { HelpTooltip } from './HelpTooltip';
import { SettingsModal } from './SettingsModal';
import { SpectrumVisualizer } from './SpectrumVisualizer';

const NAV_ITEMS: ReadonlyArray<{
  id: AppSectionId;
  labelKey: string;
  icon: typeof Play;
}> = [
  { id: 'play', labelKey: 'nav.play', icon: Play },
  { id: 'learn', labelKey: 'nav.learn', icon: GraduationCap },
  { id: 'guide', labelKey: 'nav.guide', icon: BookOpen },
  { id: 'create', labelKey: 'nav.create', icon: Music2 },
  { id: 'profile', labelKey: 'nav.profile', icon: User },
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function Header() {
  const { t, i18n } = useTranslation();
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const activeSection = useStudioStore((s) => s.activeSection);
  const setActiveSection = useStudioStore((s) => s.setActiveSection);
  const audioUnlocked = useStudioStore((s) => s.snapshot.audioUnlocked);
  const micStatus = useStudioStore((s) => s.snapshot.micStatus);
  const unlockAudio = useStudioStore((s) => s.unlockAudio);
  const toggleMic = useStudioStore((s) => s.toggleMic);

  const profiles = useProfileStore((s) => s.profiles);
  const activeProfileId = useProfileStore((s) => s.activeProfileId);
  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0]!;
  const theme = ACCENT_THEMES[activeProfile.accent];
  const currentLang = i18n.language.startsWith('en') ? 'en' : 'cs';

  useEffect(() => {
    const onInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((v) => !v);
      }
    };
    window.addEventListener('beforeinstallprompt', onInstall);
    window.addEventListener('keydown', onShortcut);
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstall);
      window.removeEventListener('keydown', onShortcut);
    };
  }, []);

  const micActive = micStatus === 'active';

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-zinc-950/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-2 px-3 py-2">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700/80 bg-zinc-900 text-xs font-black tracking-tighter shadow-lg"
              style={{ color: theme.hex, boxShadow: `0 0 18px ${theme.hex}25` }}
            >
              TDS
            </div>
            <div>
              <h1 className="text-sm font-black tracking-wider text-zinc-100">
                {activeProfile.studioTitle}
              </h1>
              <div className="flex items-center gap-2 text-[10px] text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3 text-emerald-400" />
                  {t('header.limiterActive')}
                </span>
                <span className="text-zinc-600">•</span>
                <span>{t('header.drumModel')}</span>
              </div>
            </div>
          </div>

          {/* Main Navigation */}
          <nav className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900/80 p-1">
            {NAV_ITEMS.map(({ id, labelKey, icon: Icon }) => {
              const active = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveSection(id)}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold tracking-wide transition ${
                    active
                      ? `${theme.buttonClass} shadow-sm`
                      : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t(labelKey)}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5">
            <SpectrumVisualizer color={theme.hex} barCount={12} />

            {installPrompt && !isTauriEnv() && (
              <button
                type="button"
                onClick={() => {
                  void installPrompt.prompt().then(() => setInstallPrompt(null));
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{t('header.installPwa')}</span>
              </button>
            )}

            <HelpTooltip
              text={t(isTauriEnv() ? 'tooltips.openWebApp' : 'tooltips.downloadDesktopExe')}
              align="right"
            >
              <button
                type="button"
                onClick={() =>
                  void openExternalUrl(isTauriEnv() ? WEB_APP_URL : WINDOWS_EXE_DOWNLOAD_URL)
                }
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                {isTauriEnv() ? (
                  <Globe className="h-3.5 w-3.5" />
                ) : (
                  <MonitorDown className="h-3.5 w-3.5" />
                )}
                <span className="hidden lg:inline">
                  {isTauriEnv() ? t('header.openWebVersion') : t('header.downloadExe')}
                </span>
              </button>
            </HelpTooltip>

            <HelpTooltip text={t('tooltips.micButton')} align="right">
              <button
                type="button"
                onClick={() => void toggleMic()}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                  micActive
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {micActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">
                  {micActive ? t('header.micOn') : t('header.micOff')}
                </span>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    micActive ? 'animate-pulse bg-emerald-400' : 'bg-zinc-600'
                  }`}
                />
              </button>
            </HelpTooltip>

            <HelpTooltip text={t('tooltips.helpButton')} align="right">
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                aria-label={t('help.title')}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-bold text-zinc-300 transition hover:border-cyan-400 hover:text-white"
              >
                <HelpCircle className="h-3.5 w-3.5 text-cyan-400" />
                <span className="hidden 2xl:inline">{t('help.shortBtn')}</span>
              </button>
            </HelpTooltip>

            <HelpTooltip text={t('tooltips.settingsButton')} align="right">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label={t('settings.title')}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-bold text-zinc-200 transition hover:border-cyan-400 hover:text-white"
              >
                <Settings className="h-3.5 w-3.5 text-cyan-400" />
                <span className="hidden xl:inline">{t('settings.shortBtn')}</span>
              </button>
            </HelpTooltip>

            <div className="flex overflow-hidden rounded-lg border border-zinc-700 bg-zinc-900 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => void i18n.changeLanguage('cs')}
                className={`px-2 py-1 transition ${
                  currentLang === 'cs' ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                CZ
              </button>
              <button
                type="button"
                onClick={() => void i18n.changeLanguage('en')}
                className={`px-2 py-1 transition ${
                  currentLang === 'en' ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={() => void unlockAudio()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                audioUnlocked
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'animate-pulse border-amber-400/60 bg-amber-400 text-zinc-950 hover:bg-amber-300'
              }`}
            >
              {audioUnlocked ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {audioUnlocked ? t('header.audioReady') : t('header.enableAudio')}
              </span>
            </button>
          </div>
        </div>
      </header>

      <ContextualHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
