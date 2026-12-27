# Předávací protokol: BORKK'S TONGUE DRUM STUDIO (v2)

- **Repozitář:** `petrhroch70/borkks-tongue-drum-studio` (původní základ: `petrhroch70/tonguedrum-berthroch`)
- **Větev redesignu:** `borkks-tongue-drum-studio` (ostrá větev: `main`)
- **Datum aktualizace:** 27. 12. 2026
- **Riziko:** nízké

## 1. Účel a stav

**BORKK'S TONGUE DRUM STUDIO** (`https://tonguedrum.berthroch.cz`): nová generace výukového a herního studia pro ocelový tongue drum **Shamann 14″ 15 Notes C-Major Silver** (15 tónů C dur, E3–E5, 440 Hz; volitelně 432 Hz). Vizuálně i architektonicky sjednoceno se sesterským projektem **BORKK'S BANGER STUDIO**.

## 2. Architektura (v2)

- **Frontend & nasazení:** Vite 6 + React 19 + TypeScript (strict) + Tailwind CSS v4 + Zustand + i18next (**100 % CZ / EN** s automatickým testem parity `localesParity.test.ts`) + Lucide ikony. Nasazeno na **`https://tonguedrum.berthroch.cz/`** přes Cloudflare (`cloudflare.config.ts`, `cf deploy ./dist`, `notFoundHandling: 'single-page-application'`).
- **Desktop Windows (`.exe` / `.msi`):** Tauri v2 (`src-tauri/`) s automatickým buildem a publikací do GitHub Releases přes `.github/workflows/build-windows.yml` (spouští se ručně nebo tagem `v*`). Původní záloha v1 zůstává na `https://tonguedrum-berthroch.pages.dev`.
- **Čisté jádro `src/core/` (bez Reactu):**
  - `src/core/audio/TongueDrumEngine.ts` + `CustomSampleBank.ts`: 8-složkový fyzikální modální model ocelového jazyka Shamann 14″ (Euler-Bernoulli 2,756×, oktávový swell, Helmholtzova dutina kotle, ráz paličky, sympatická rezonance ostatních jazýčků, body EQ, 3 profily *Paličky / Prsty / Handpan*), volitelný import vlastních reálných 15tónových nahrávek (`.wav`/`.ogg`/`.mp3`) v IndexedDB, **True-Bypass Space Reverb** (časné odrazy + pokoj/sál/chrám) a **povinný tvrdý limiter `−1 dB`**.
  - `src/core/pitch/MicPitchEngine.ts`: NSDF (McLeod) mikrofonní pitch-detekce v rozsahu `140–720 Hz` s výběrem vstupního mikrofonu, šumovou bránou, tolerancí v centech, oktávovou ochranou a kompenzací latence pro hru paličkami na reálný buben.
  - `src/core/learn/LearnEngine.ts` + `curriculumLibrary.ts`: výukový režim ve stylu „Hudebního Duolinga“ — výchozí obrazovka **Moje Cesta** (5 kapitol × 4 lekce = 20 melodií přesně pro 15 tónů Shamann 14″, včetně souzvuků oběma paličkami v Kapitole 4), celoobrazovkové pódium se 3 jasnými kroky (**1. Poslechni**, **2. Krok za krokem** se zlatou bublinou nad cílovým jazýčkem, **3. Výzva v tempu 3 ★**) a skrytým panelem `⚙ Možnosti` (rychlost 50–120 %, A–B smyčka, popisky, zrcadlení, metronom). Záložka *Další skladby* zachovává původní katalog i vlastní tvorbu.
  - `src/core/gamification/gamificationEngine.ts`: XP, 6 hodností, Streak, Daily Spark (3 denní úkoly), 6 akademických misí.
  - `src/core/runtime/DrumStudioRuntime.ts` a `src/core/storage/StorageAdapter.ts`: centrální fasáda a lokální úložiště s automatickou migrací dat z v1 (`td_mastered`, `td_user_songs`).
- **Zachovaný obsah a backend:**
  - 20 skladeb v `src/data/songs/01-*.json` až `20-*.json` beze změny not (validátor `scripts/validate-songs.mjs`, převodník `tools/song_converter.py`, sdílené moduly v `src/lib/`).
  - Volitelné Cloudflare Pages Functions (`functions/api/*`), D1 `tonguedrum` (`wrangler.toml`, `migrations/0001_ucty.sql`), 9 e2e testů (`npm run test:ucty`). Offline SW (`public/sw.js`) nikdy necachuje `/api/*`.
- **Soukromí:** Aplikaci používá dítě — žádný e-mail ani skutečné jméno; výchozí profil **Borkk** a veškerý postup zůstávají bezpečně v zařízení.

## 3. Otevřené body

- **Zapnutí účtů na ostrém webu:** založit tabulky v D1 a vytvořit pozvánku (jen se souhlasem Petra).
- **Věrné skladby:** stávajících 20 skladeb má nadále stav `needs_review`; doplnění ověřených MIDI/MusicXML podkladů (pilot *Sweden*) podle nahrané specifikace `SONG_SPEC.md` probíhá výhradně z dodaných podkladů a po poslechu Petra.
- **Vlastní 15tónové samply fyzického kusu:** v `⚙ Nastavení → Zvuk & Buben` lze kdykoliv nahrát skutečné `.wav`/`.ogg` údery konkrétního kusu Shamann 14″.
- Zkouška mikrofonu na skutečném bubnu a právní posouzení veřejného katalogu známých skladeb.
