import { useEffect } from 'react';
import { KEY_CODE_TO_TOKEN } from './core/config/appSettings';
import { Header } from './components/Header';
import { CreateView } from './features/create/CreateView';
import { GuideView } from './features/guide/GuideView';
import { LearnView } from './features/learn/LearnView';
import { PlayView } from './features/play/PlayView';
import { ProfileView } from './features/profile/ProfileView';
import { ACCENT_THEMES, useProfileStore } from './store/useProfileStore';
import { useStudioStore } from './store/useStudioStore';

export function App() {
  const activeSection = useStudioStore((s) => s.activeSection);
  const strikeToken = useStudioStore((s) => s.strikeToken);

  const profiles = useProfileStore((s) => s.profiles);
  const activeProfileId = useProfileStore((s) => s.activeProfileId);
  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0]!;
  const theme = ACCENT_THEMES[activeProfile.accent];

  // Sync neon accent CSS variable + document title
  useEffect(() => {
    document.documentElement.style.setProperty('--bbs-accent', theme.hex);
    document.title = activeProfile.studioTitle;
  }, [theme.hex, activeProfile.studioTitle]);

  // Global PC keyboard play for all 15 Shamann 14" tongues (ignored when typing in inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const token = KEY_CODE_TO_TOKEN[e.code];
      if (!token) return;
      if (activeSection === 'play' || activeSection === 'learn') {
        e.preventDefault();
        strikeToken(token, 0.9, 'keyboard');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSection, strikeToken]);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 pb-8">
        {activeSection === 'play' && <PlayView />}
        {activeSection === 'learn' && <LearnView />}
        {activeSection === 'guide' && <GuideView />}
        {activeSection === 'create' && <CreateView />}
        {activeSection === 'profile' && <ProfileView />}
      </main>
    </div>
  );
}

export default App;
