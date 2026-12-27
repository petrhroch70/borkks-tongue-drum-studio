import {
  Award,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Play,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACADEMY_MISSIONS } from '../../core/gamification/gamificationEngine';
import { ACCENT_THEMES, useProfileStore } from '../../store/useProfileStore';
import { useStudioStore } from '../../store/useStudioStore';

export function GuideView() {
  const { t } = useTranslation();
  const warmups = useStudioStore((s) => s.warmups);
  const completedMissionIds = useStudioStore((s) => s.gamification.completedMissionIds);
  const selectSongForLearn = useStudioStore((s) => s.selectSongForLearn);
  const setActiveSection = useStudioStore((s) => s.setActiveSection);

  const activeProfile = useProfileStore(
    (s) => s.profiles.find((p) => p.id === s.activeProfileId) ?? s.profiles[0]!
  );
  const theme = ACCENT_THEMES[activeProfile.accent];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-3 sm:p-4">
      <div className="bbs-panel rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <BookOpen className={`h-5 w-5 ${theme.textClass}`} />
          <h2 className="text-lg font-black text-white">{t('guide.title')}</h2>
        </div>
        <p className="mt-1 text-xs text-zinc-400">{t('guide.subtitle')}</p>
      </div>

      {/* 4 Core Lessons */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(['l1', 'l2', 'l3', 'l4'] as const).map((k) => (
          <article key={k} className="bbs-panel space-y-2 rounded-2xl p-4">
            <h3 className="text-sm font-black text-zinc-100">{t(`guide.lessons.${k}Title`)}</h3>
            <p className="text-xs leading-relaxed text-zinc-300">
              {t(`guide.lessons.${k}Body`)}
            </p>
          </article>
        ))}
      </div>

      {/* 1-Click Warmups & Academy Missions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="bbs-panel space-y-3 rounded-2xl p-4">
          <div className="flex items-center gap-2">
            <Sparkles className={`h-4 w-4 ${theme.textClass}`} />
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-100">
              {t('guide.warmupsTitle')}
            </h3>
          </div>
          <div className="space-y-2">
            {warmups.map((w) => (
              <div
                key={w.slug}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-black text-zinc-100">{w.title}</div>
                  <div className="mt-0.5 text-[11px] text-zinc-400">{w.tip}</div>
                </div>
                <button
                  type="button"
                  onClick={() => selectSongForLearn(w.slug, 'practice')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black ${theme.buttonClass}`}
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{t('guide.launchWarmup')}</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Academy Missions */}
        <div className="bbs-panel space-y-3 rounded-2xl p-4">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-100">
              {t('guide.missionsTitle')}
            </h3>
          </div>
          <div className="space-y-2">
            {ACADEMY_MISSIONS.map((m) => {
              const done = completedMissionIds.includes(m.id);
              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                    done
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-zinc-800 bg-zinc-950/80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-black text-zinc-100">
                      {done && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                      <span>{t(m.titleKey)}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">{t(m.descKey)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-black text-amber-300">
                      +{m.xpReward} XP
                    </span>
                    {!done && (
                      <button
                        type="button"
                        onClick={() => {
                          if (m.warmupSlug) {
                            selectSongForLearn(m.warmupSlug, 'practice');
                          } else if (m.id === 'mission-create-song') {
                            setActiveSection('create');
                          } else if (m.id === 'mission-mic-check') {
                            setActiveSection('play');
                          } else {
                            setActiveSection('learn');
                          }
                        }}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:border-cyan-400 hover:text-white"
                      >
                        {t('guide.missionClaim')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Curated YouTube Links */}
      <div className="bbs-panel space-y-3 rounded-2xl p-4">
        <h3 className="text-sm font-black uppercase tracking-wider text-zinc-100">
          {t('guide.youtubeTitle')}
        </h3>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {[
            {
              key: 'guide.yt1',
              url: 'https://www.youtube.com/results?search_query=15+note+steel+tongue+drum+beginner+tutorial+mallets',
            },
            {
              key: 'guide.yt2',
              url: 'https://www.youtube.com/results?search_query=how+to+play+steel+tongue+drum+with+fingers+tutorial',
            },
            {
              key: 'guide.yt3',
              url: 'https://www.youtube.com/results?search_query=15+note+c+major+tongue+drum+songs+cover',
            },
          ].map((item) => (
            <a
              key={item.key}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 text-xs font-bold text-zinc-200 transition hover:border-cyan-400 hover:text-white"
            >
              <span>{t(item.key)}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
