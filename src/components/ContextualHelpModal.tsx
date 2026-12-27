import { HelpCircle, Keyboard, Mic, Sparkles, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ACCENT_THEMES, useProfileStore } from '../store/useProfileStore';
import { useStudioStore, type AppSectionId } from '../store/useStudioStore';

interface ContextualHelpModalProps {
  open: boolean;
  onClose: () => void;
}

const ALL_SECTIONS: readonly AppSectionId[] = ['play', 'learn', 'guide', 'create', 'profile'];

export function ContextualHelpModal({ open, onClose }: ContextualHelpModalProps) {
  const { t } = useTranslation();
  const activeSection = useStudioStore((s) => s.activeSection);
  const setActiveSection = useStudioStore((s) => s.setActiveSection);
  const activeProfile = useProfileStore(
    (s) => s.profiles.find((p) => p.id === s.activeProfileId) ?? s.profiles[0]!
  );
  const theme = ACCENT_THEMES[activeProfile.accent];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="my-auto max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <HelpCircle className={`h-5 w-5 ${theme.textClass}`} />
            <div>
              <h2 className="text-base font-black text-white">{t('help.title')}</h2>
              <p className="text-[11px] text-zinc-400">{t('help.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Active Section Guide */}
        <div className="rounded-xl border border-cyan-500/35 bg-zinc-950/90 p-4">
          <div className="flex items-center gap-2">
            <Sparkles className={`h-4 w-4 ${theme.textClass}`} />
            <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
              {t('help.currentSection')}: {t(`nav.${activeSection}`)}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">
            {t(`help.sections.${activeSection}.summary`)}
          </p>
          <ul className="mt-2.5 space-y-1 text-xs text-zinc-300">
            <li>• {t(`help.sections.${activeSection}.step1`)}</li>
            <li>• {t(`help.sections.${activeSection}.step2`)}</li>
            <li>• {t(`help.sections.${activeSection}.step3`)}</li>
          </ul>
        </div>

        {/* All 5 Modules */}
        <div>
          <h3 className="mb-2 text-[11px] font-black uppercase tracking-wider text-zinc-400">
            {t('help.allModules')}
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ALL_SECTIONS.map((sec) => {
              const isCurrent = sec === activeSection;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setActiveSection(sec);
                    onClose();
                  }}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    isCurrent
                      ? 'border-cyan-400/70 bg-zinc-800/90'
                      : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-600'
                  }`}
                >
                  <div className="text-xs font-black text-zinc-100">{t(`nav.${sec}`)}</div>
                  <div className="mt-0.5 text-[11px] text-zinc-400">
                    {t(`help.sections.${sec}.short`)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Keyboard & Mic Cheat Sheet */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs">
            <div className="mb-1.5 flex items-center gap-1.5 font-black text-zinc-200">
              <Keyboard className="h-3.5 w-3.5 text-purple-400" />
              <span>{t('help.shortcutsTitle')}</span>
            </div>
            <p className="text-[11px] leading-relaxed text-zinc-400">{t('help.shortcutsText')}</p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs">
            <div className="mb-1.5 flex items-center gap-1.5 font-black text-zinc-200">
              <Mic className="h-3.5 w-3.5 text-emerald-400" />
              <span>{t('help.micGuideTitle')}</span>
            </div>
            <p className="text-[11px] leading-relaxed text-zinc-400">{t('help.micGuideText')}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
