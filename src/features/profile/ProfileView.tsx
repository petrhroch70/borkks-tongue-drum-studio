import {
  CheckCircle2,
  Cloud,
  Flame,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/account';
import type { DrumOrnamentId } from '../../core/config/appSettings';
import { getRankForXp } from '../../core/gamification/gamificationEngine';
import {
  ACCENT_THEMES,
  DEFAULT_BORKK_PROFILE,
  useProfileStore,
  type AccentThemeId,
} from '../../store/useProfileStore';
import { useStudioStore } from '../../store/useStudioStore';

const ACCENTS: readonly AccentThemeId[] = [
  'neon-cyan',
  'crimson-metal',
  'pixel-violet',
  'toxic-acid',
];

const ORNAMENTS: readonly DrumOrnamentId[] = ['cyber', 'voxel', 'rock', 'astral'];

export function ProfileView() {
  const { t } = useTranslation();
  const [newName, setNewName] = useState('');
  const [cloudState, setCloudState] = useState<'checking' | 'disabled' | 'ready'>('checking');

  const profiles = useProfileStore((s) => s.profiles);
  const activeProfileId = useProfileStore((s) => s.activeProfileId);
  const setActiveProfile = useProfileStore((s) => s.setActiveProfile);
  const createProfile = useProfileStore((s) => s.createProfile);
  const deleteProfile = useProfileStore((s) => s.deleteProfile);
  const updateActiveAccent = useProfileStore((s) => s.updateActiveAccent);

  const gamification = useStudioStore((s) => s.gamification);
  const records = useStudioStore((s) => s.records);
  const ornament = useStudioStore((s) => s.snapshot.settings.ornament);
  const updateSettings = useStudioStore((s) => s.updateSettings);

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? DEFAULT_BORKK_PROFILE;
  const theme = ACCENT_THEMES[activeProfile.accent];
  const rank = getRankForXp(gamification.xp);

  const stats = useMemo(() => {
    const list = Object.values(records);
    const totalStars = list.reduce((acc, r) => acc + r.stars, 0);
    const mastered = list.filter((r) => r.mastered).length;
    return { totalStars, mastered };
  }, [records]);

  useEffect(() => {
    let alive = true;
    void api<{ user: unknown }>('me').then((res) => {
      if (!alive) return;
      if (res.status === 503 || res.status === 404 || res.status === 0) {
        setCloudState('disabled');
      } else {
        setCloudState('ready');
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const xpRatio =
    rank.nextXp === null
      ? 100
      : Math.min(
          100,
          Math.round(((gamification.xp - rank.minXp) / Math.max(1, rank.nextXp - rank.minXp)) * 100)
        );

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-3 sm:p-4">
      <div className="bbs-panel rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <User className={`h-5 w-5 ${theme.textClass}`} />
          <h2 className="text-lg font-black text-white">{t('profile.title')}</h2>
        </div>
        <p className="mt-1 text-xs text-zinc-400">{t('profile.subtitle')}</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="bbs-panel rounded-2xl p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-zinc-400">
            <Flame className="h-4 w-4 text-amber-400" />
            <span>{t('profile.streakDays')}</span>
          </div>
          <div className="mt-1 font-mono text-3xl font-black text-white">
            {gamification.streakDays}
          </div>
        </div>
        <div className="bbs-panel rounded-2xl p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-zinc-400">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            <span>{t('profile.totalStars')}</span>
          </div>
          <div className="mt-1 font-mono text-3xl font-black text-amber-300">
            {stats.totalStars}
          </div>
        </div>
        <div className="bbs-panel rounded-2xl p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-zinc-400">
            <Trophy className="h-4 w-4 text-emerald-400" />
            <span>{t('profile.songsMastered')}</span>
          </div>
          <div className="mt-1 font-mono text-3xl font-black text-emerald-300">
            {stats.mastered}
          </div>
        </div>
        <div className="bbs-panel rounded-2xl p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-zinc-400">
            <Sparkles className={`h-4 w-4 ${theme.textClass}`} />
            <span>{t('profile.totalHits')}</span>
          </div>
          <div className="mt-1 font-mono text-3xl font-black text-cyan-300">
            {gamification.totalHits}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Rank + Daily Spark */}
        <div className="space-y-4 lg:col-span-7">
          <div className="bbs-panel space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  {t('profile.rank')}
                </div>
                <div className="text-xl font-black text-white">{t(rank.nameKey)}</div>
              </div>
              <span className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1 font-mono text-sm font-black text-cyan-300">
                {gamification.xp} XP
              </span>
            </div>

            <div className="h-3 overflow-hidden rounded-full border border-zinc-800 bg-zinc-950">
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${xpRatio}%`, backgroundColor: theme.hex }}
              />
            </div>
            <div className="text-[11px] text-zinc-400">
              {rank.nextXp === null
                ? t('profile.maxRank')
                : t('profile.xpProgress', { current: gamification.xp, next: rank.nextXp })}
            </div>
          </div>

          {/* Daily Spark */}
          <div className="bbs-panel space-y-2.5 rounded-2xl p-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-zinc-200">
              {t('profile.dailySparkTitle')}
            </h3>
            <div className="space-y-2">
              {gamification.dailyTasks.map((task) => (
                <div
                  key={task.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                    task.completed
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-200'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <CheckCircle2
                      className={`h-4 w-4 ${
                        task.completed ? 'text-emerald-400' : 'text-zinc-600'
                      }`}
                    />
                    <span>{t(task.titleKey)}</span>
                  </div>
                  <span className="font-mono text-[11px] font-black text-amber-300">
                    +{task.xpReward} XP
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Profile Switcher + Appearance + Cloud Status */}
        <div className="space-y-4 lg:col-span-5">
          <div className="bbs-panel space-y-3 rounded-2xl p-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-zinc-200">
              {t('profile.switchProfile')}
            </h3>

            <div className="space-y-1.5">
              {profiles.map((p) => {
                const active = p.id === activeProfile.id;
                const pTheme = ACCENT_THEMES[p.accent];
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                      active
                        ? 'border-cyan-400/60 bg-zinc-800/80'
                        : 'border-zinc-800 bg-zinc-950/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveProfile(p.id)}
                      className="flex flex-1 items-center gap-2 text-left"
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: pTheme.hex }}
                      />
                      <div>
                        <div className="text-xs font-black text-white">{p.name}</div>
                        <div className="text-[10px] text-zinc-400">{p.studioTitle}</div>
                      </div>
                    </button>
                    {p.id !== DEFAULT_BORKK_PROFILE.id && (
                      <button
                        type="button"
                        onClick={() => deleteProfile(p.id)}
                        className="rounded-lg p-1 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newName.trim()) return;
                createProfile(newName.trim());
                setNewName('');
              }}
              className="flex gap-2 pt-1"
            >
              <input
                type="text"
                maxLength={24}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t('profile.newProfilePlaceholder')}
                className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
              />
              <button
                type="submit"
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black ${theme.buttonClass}`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('profile.createProfileBtn')}</span>
              </button>
            </form>
          </div>

          <div className="bbs-panel space-y-3 rounded-2xl p-4">
            <div>
              <div className="mb-1.5 text-xs font-bold text-zinc-200">
                {t('profile.accentColor')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ACCENTS.map((id) => {
                  const cfg = ACCENT_THEMES[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateActiveAccent(id)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-bold ${
                        activeProfile.accent === id
                          ? 'border-white/70 bg-zinc-800 text-white'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: cfg.hex }}
                      />
                      <span>{cfg.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-bold text-zinc-200">
                {t('profile.drumOrnament')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ORNAMENTS.map((orn) => (
                  <button
                    key={orn}
                    type="button"
                    onClick={() => updateSettings({ ornament: orn })}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-bold ${
                      ornament === orn
                        ? theme.badgeClass
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {t(`drum.ornaments.${orn}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Cloudflare D1 Sync Status */}
          <div className="bbs-panel space-y-1.5 rounded-2xl p-4">
            <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-zinc-300">
              <Cloud className="h-4 w-4 text-cyan-400" />
              <span>{t('profile.cloudTitle')}</span>
            </div>
            <p className="text-[11px] leading-relaxed text-zinc-400">
              {cloudState === 'checking'
                ? t('profile.cloudChecking')
                : cloudState === 'ready'
                  ? t('profile.cloudReady')
                  : t('profile.cloudDisabled')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
