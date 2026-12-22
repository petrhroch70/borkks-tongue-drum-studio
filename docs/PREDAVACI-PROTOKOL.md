# Předávací protokol: Tongue Drum Studio

- **Repozitář:** `petrhroch70/tonguedrum-berthroch`
- **Datum předání:** 22. 12. 2026
- **Předává / přebírá:** Claude / tým agentů Google Gemini
- **Riziko:** nízké

## 1. Účel a stav

Tongue Drum Studio na https://tonguedrum.berthroch.cz: výuka na ocelový buben Shamann 14″, 15 tónů C dur, E3–E5. Používá ji Petrův syn, je to dárek. **V provozu, rozpracované.** Commit `cab4efc` (18. 12. 2026). Kostra vznikla v Gemini, potom ji přepracoval Claude.

## 2. Ověřeno při předání (22. 12. 2026, místní kopie, stav po opravách)

| Kontrola | Výsledek |
|---|---|
| `npm run validate`, `npm run build`, `npm run typecheck` | v pořádku, 20 skladeb, 21 stránek |
| `npm test` | prošlo (potřebuje Python balíček `mido`) |
| `npm run test:ucty` | 9 testů serveru účtů prošlo |
| Prohlížeč, dvě zařízení proti místní databázi | registrace, chybné heslo, přihlášení, sloučení postupu, odebrání skladby, odhlášení v pořádku |

## 3. Architektura

- Astro 5, Node 22, TypeScript. Cloudflare Pages: `npm run build`, výstup `dist`. Vazby nastavuje `wrangler.toml`.
- Účty: `functions/api/*`, D1 `tonguedrum`, `migrations/0001_ucty.sql`, klient `src/scripts/account.ts`. Popis v `README.md`, část Účty hráčů.
- `src/data/songs/NN-slug.json`: 20 skladeb. Schéma `src/lib/songSchema.mjs`.
- Zvuk `src/lib/audio.ts` (vlastní syntezátor), rozpoznání tónu z mikrofonu `pitch.ts`, přehrávač `player.ts` a `timeline.mjs`, import zápisu `notationImport.ts`, editor `src/scripts/recorder.ts`.
- `tools/song_converter.py`: MIDI → JSON. `AI_SONG_PROMPT.md`: šablona pro návrh skladeb.
- Postup hráče a vlastní skladby jsou v `localStorage`, s účtem i na serveru. Slučuje je `src/lib/progressMerge.mjs`.

## 4. Pravidla obsahu

1. Všech 20 skladeb má stav `needs_review`: Noty nejsou ověřené proti originálu.
2. **Noty nepiš z paměti.** Podkladem je dodané MIDI nebo MusicXML. Bez něj stav `source_needed`.
3. Každá odchylka (půltón, rozsah, zjednodušení) se zapisuje do `deviations` a schvaluje ji Petr poslechem.
4. Aplikace neshromažďuje e-mail ani skutečné jméno.

## 5. Opraveno při předání

1. Kontrola na GitHubu padala, protože chyběl Python balíček `mido`.
2. `.wrangler/` odebráno z gitu. Přitom se z něj podařilo obnovit ztracený server účtů; klient, schéma a testy jsou dopsané znovu.
3. Pomalé hašování hesla přesunuto do prohlížeče kvůli limitu 10 ms CPU na bezplatném plánu.
4. Offline režim nikdy neukládá odpovědi `/api/`.
5. Kontrola typů prochází (chyběl `src/env.d.ts`).

## 6. Otevřené body

- **Zapnutí účtů na ostrém webu:** založit tabulky a vytvořit pozvánku (postup v `README.md`). Do té doby se tlačítko Přihlásit neukazuje. Jen se souhlasem Petra.
- **Věrné skladby:** Petr má čtyři specifikace (SONG_SPEC, přehrávání MIDI, PROTOKOL_PREDANI_CLAUDE, katalogová specifikace). V repozitáři nejsou, vyžádej si je. Pilot: Sweden, potom další po schválení poslechem.
- Zkouška mikrofonu na skutečném bubnu.
- Web je veřejný a uvádí známé skladby: Zeptej se Petra na právní stránku.
- Sesterský projekt pro MIDI klávesy je jen záměr.

## 7. První úkol pro Gemini

Spustit všechny testy a místně vyzkoušet registraci. Potom připravit zapnutí účtů ke schválení.
