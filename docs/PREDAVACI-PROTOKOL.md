# Předávací protokol: Tongue Drum Studio

- **Repozitář:** `petrhroch70/tonguedrum-berthroch`
- **Datum předání:** 22. 12. 2026
- **Předává / přebírá:** Claude / tým agentů Google Gemini
- **Riziko:** nízké

## 1. Účel a stav

Tongue Drum Studio na https://tonguedrum.berthroch.cz: výuka na ocelový buben Shamann 14″, 15 tónů C dur, E3–E5. Používá ji Petrův syn, je to dárek. **V provozu, rozpracované.** Commit `cab4efc` (18. 12. 2026). Kostra vznikla v Gemini, potom ji přepracoval Claude.

## 2. Ověřeno při předání (22. 12. 2026, místní kopie)

| Kontrola | Výsledek |
|---|---|
| `npm run validate`, `npm run build` | v pořádku, 21 stránek |
| `npm test` | projde, pokud je nainstalovaný Python balíček `mido` |
| GitHub Actions | **padá**, poslední tři běhy: `ModuleNotFoundError: No module named 'mido'` |

Chyba je jen v kontrole na GitHubu. Cloudflare Pages staví web samostatně.

## 3. Architektura

- Astro 5, Node 22, TypeScript, bez serveru. Cloudflare Pages: `npm run build`, výstup `dist`, `NODE_VERSION=22`.
- `src/data/songs/NN-slug.json`: 20 skladeb. Schéma `src/lib/songSchema.mjs`.
- Zvuk `src/lib/audio.ts` (vlastní syntezátor), rozpoznání tónu z mikrofonu `pitch.ts`, přehrávač `player.ts` a `timeline.mjs`, import zápisu `notationImport.ts`, editor `src/scripts/recorder.ts`.
- `tools/song_converter.py`: MIDI → JSON. `AI_SONG_PROMPT.md`: šablona pro návrh skladeb.
- Postup hráče a vlastní skladby jsou jen v `localStorage`.

## 4. Pravidla obsahu

1. Všech 20 skladeb má stav `needs_review`: Noty nejsou ověřené proti originálu.
2. **Noty nepiš z paměti.** Podkladem je dodané MIDI nebo MusicXML. Bez něj stav `source_needed`.
3. Každá odchylka (půltón, rozsah, zjednodušení) se zapisuje do `deviations` a schvaluje ji Petr poslechem.
4. Aplikace neshromažďuje e-mail ani skutečné jméno.

## 5. Rozpracované a ztracené

- **Účty hráčů:** Petr chce registraci a ukládání postupu na server (jen přezdívka, zvací kód). Claude to měl rozpracované, kód ale **není v repozitáři** a je třeba ho napsat znovu. D1 `tonguedrum` je založená, kód v repozitáři ji nepoužívá. Její obsah jsem neověřovala.
- **Věrné skladby:** Petr má čtyři specifikace (SONG_SPEC, balíček k přehrávání MIDI, PROTOKOL_PREDANI_CLAUDE, katalogová specifikace). V repozitáři nejsou, vyžádej si je. Pilot: Sweden, po schválení poslechem další.
- Zkouška mikrofonu na skutečném bubnu odložená.
- Sesterský projekt pro MIDI klávesy je jen záměr.

## 6. Pasti

- `.wrangler/` je v gitu omylem (místní keš, 35 souborů). Odebrat a doplnit do `.gitignore`.
- Skladby jsou v manifestu pevně podle názvu souboru, slug musí sedět.
- Zeptej se Petra na právní stránku známých skladeb, web je veřejný.

## 7. První úkol pro Gemini

Opravit GitHub Actions (nainstalovat Python a `mido` před testy) a odebrat `.wrangler/` z gitu. Malé, bezpečné, hned ověřitelné.
