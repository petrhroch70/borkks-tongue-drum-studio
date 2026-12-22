/**
 * Třícestné sloučení postupu: základ (poslední společná verze), místní a serverová verze.
 * Co na jedné straně přibylo, zůstane; co jedna strana od základu odebrala, zmizí.
 * U téže vlastní skladby vyhrává strana, která ji změnila (při změně na obou místní).
 */
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function mergeProgress(base, local, server) {
  if (!server) return local;
  const b = base || { mastered: [], userSongs: [] };
  const had = new Set(b.mastered);
  const L = new Set(local.mastered);
  const S = new Set(server.mastered);
  const mastered = [...new Set([...server.mastered, ...local.mastered])].filter((s) => (had.has(s) ? L.has(s) && S.has(s) : true));

  const by = (list) => new Map(list.map((s) => [s.slug, s]));
  const B = by(b.userSongs);
  const LS = by(local.userSongs);
  const SS = by(server.userSongs);
  const userSongs = [];
  for (const slug of new Set([...SS.keys(), ...LS.keys()])) {
    const o = B.get(slug);
    const l = LS.get(slug);
    const s = SS.get(slug);
    if (l && s) userSongs.push(o && eq(l, o) ? s : l);
    else if (l && (!o || !eq(l, o))) userSongs.push(l); // nová nebo místně upravená
    else if (s && (!o || !eq(s, o))) userSongs.push(s);
  }
  const localNewer = local.settingsUpdatedAt >= server.settingsUpdatedAt;
  return {
    v: 1,
    mastered,
    userSongs,
    settings: localNewer ? local.settings : server.settings,
    settingsUpdatedAt: Math.max(local.settingsUpdatedAt, server.settingsUpdatedAt)
  };
}
