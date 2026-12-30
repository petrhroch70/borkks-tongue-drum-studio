# Předávací protokol: BORKK'S TONGUE DRUM STUDIO (v3)

- **Repozitář:** `petrhroch70/borkks-tongue-drum-studio` (původní základ: `petrhroch70/tonguedrum-berthroch`)
- **Ostrá větev:** `main` (vydáno jako `v3.0.0`)
- **Datum aktualizace:** 27. 12. 2026
- **Riziko:** nízké

## 1. Účel a stav

**BORKK'S TONGUE DRUM STUDIO** (`https://btds.berthroch.cz`, záložní alias `https://tonguedrum.berthroch.cz`): nová generace výukového a herního studia pro ocelový tongue drum **Shamann 14″ 15 Notes C-Major Silver** (15 tónů C dur, E3–E5, 440 Hz; volitelně 432 Hz). Vizuálně i architektonicky sjednoceno se sesterským projektem **BORKK'S BANGER STUDIO**.

## 2. Architektura (v3)

- **Frontend & nasazení:** Vite 6 + React 19 + TypeScript (strict) + Tailwind CSS v4 + Zustand + i18next (**100 % CZ / EN** s automatickým testem parity `localesParity.test.ts`) + Lucide ikony. Nasazeno na **`https://btds.berthroch.cz/`** (a alias `https://tonguedrum.berthroch.cz/`) přes Cloudflare (`cloudflare.config.ts`, `cf deploy ./dist`, `notFoundHandling: 'single-page-application'`).
- **Desktop Windows (`.exe` / `.msi`):** Tauri v2 (`src-tauri/`) s automatickým buildem a publikací do GitHub Releases přes `.github/workflows/build-windows.yml` (spouští se ručně nebo tagem `v*`). Původní záloha v1 zůstává na `https://tonguedrum-berthroch.pages.dev`.
- **Čisté jádro `src/core/` (bez Reactu):**
  - `src/core/audio/TongueDrumEngine.ts`, `CustomSampleBank.ts`, `AmbientBackingEngine.ts`, `GrooveLooper.ts`: 8-složkový fyzikální modální model ocelového jazyka Shamann 14″ + perkusivní slap okraje (`playShellSlap`), volitelné 15tónové vlastní samply v IndexedDB, **True-Bypass Space Reverb**, **4 offline ambientní podklady** (*Déšť + Pad*, *Vesmír*, *Šamanský*, *Lo-Fi*), **3vrstvý Groove Looper s 1-klik exportem `.wav`** a **povinný tvrdý limiter `−1 dB`**.
  - `src/core/pitch/MicPitchEngine.ts` + `src/components/DrumTunerPanel.tsx`: NSDF (McLeod) mikrofonní pitch-detekce v rozsahu `140–720 Hz` + ručičková 15tónová ladička pro reálný buben.
  - `src/core/learn/LearnEngine.ts`, `curriculumLibrary.ts`, `patternGenerator.ts`: výukový režim ve stylu „Hudebního Duolinga“ — **Moje Cesta** (20 melodií v 5 kapitolách včetně souzvuků L+P), celoobrazovkové 3-krokové pódium, **🎲 Generátor groovů** (*Zen / Filmový / Cik-cak / Akordy*), Melodics analytika časování (ms) a přesnosti L/P ruky.
  - `src/core/gamification/gamificationEngine.ts`, `src/core/viral/scoreCard.ts`, `src/core/storage/songShareUrl.ts`: XP, 6 hodností, Streak + **Streak Freeze**, **Týdenní výzva (+250 XP)**, **90denní Heatmap**, **PNG Score Card (1080×600)** a sdílení vlastních skladeb odkazem `?song=...`.
  - `src/core/runtime/DrumStudioRuntime.ts` a `src/core/storage/StorageAdapter.ts`: centrální fasáda (včetně mobilní haptiky) a lokální úložiště s automatickou migrací dat z v1.
- **Zachovaný obsah a backend:**
  - 20 skladeb v `src/data/songs/01-*.json` až `20-*.json` beze změny not (validátor `scripts/validate-songs.mjs`, převodník `tools/song_converter.py`, sdílené moduly v `src/lib/`).
  - Volitelné Cloudflare Pages Functions (`functions/api/*`), D1 `tonguedrum` (`wrangler.toml`, `migrations/0001_ucty.sql`), 9 e2e testů (`npm run test:ucty`). Offline SW (`public/sw.js`) nikdy necachuje `/api/*`.
- **Soukromí:** Aplikaci používá dítě — žádný e-mail ani skutečné jméno; výchozí profil **Borkk** a veškerý postup zůstávají bezpečně v zařízení.

## 3. Otevřené body

- **Zapnutí účtů na ostrém webu:** založit tabulky v D1 a vytvořit pozvánku (jen se souhlasem Petra).
- **Věrné skladby:** stávajících 20 skladeb má nadále stav `needs_review`; doplnění ověřených MIDI/MusicXML podkladů (pilot *Sweden*) podle nahrané specifikace `SONG_SPEC.md` probíhá výhradně z dodaných podkladů a po poslechu Petra.
- **Vlastní 15tónové samply fyzického kusu:** v `⚙ Nastavení → Zvuk & Buben` lze kdykoliv nahrát skutečné `.wav`/`.ogg` údery konkrétního kusu Shamann 14″.
- Zkouška mikrofonu na skutečném bubnu a právní posouzení veřejného katalogu známých skladeb.
