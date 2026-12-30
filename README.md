# BORKK'S TONGUE DRUM STUDIO

[![Live Web PWA](https://img.shields.io/badge/web-btds.berthroch.cz-22d3ee?style=flat-square)](https://btds.berthroch.cz/)
[![CI](https://img.shields.io/github/actions/workflow/status/petrhroch70/borkks-tongue-drum-studio/validate-songs.yml?branch=main&label=CI&style=flat-square)](https://github.com/petrhroch70/borkks-tongue-drum-studio/actions/workflows/validate-songs.yml)
[![Release](https://img.shields.io/github/v/release/petrhroch70/borkks-tongue-drum-studio?label=Windows%20.exe&color=10b981&style=flat-square)](https://github.com/petrhroch70/borkks-tongue-drum-studio/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-a855f7?style=flat-square)](LICENSE)

Interaktivní výukové a herní studio pro **15tónový ocelový tongue drum Shamann 14″ C dur** (`E3–E5`, ladění `440 Hz` / `432 Hz`). Běží jako blesková **webová PWA** i jako nativní **Windows aplikace (`.exe` / `.msi`)** postavená na Tauri v2.

> **English summary:** Interactive learning studio and arcade trainer for the **15-note Shamann 14″ C-Major steel tongue drum** (`E3–E5`). Includes a physics-based modal steel audio engine (`−1 dB` hard limiter + True-Bypass spatial reverb), optional custom real-drum sample import, real-time NSDF microphone pitch detection for playing your physical drum with mallets, 100% CZ/EN localization, offline PWA support, and native Windows `.exe`/`.msi` installers.

---

## Rychlý start / Ke stažení

- **Web (PWA, funguje i offline):** [https://btds.berthroch.cz/](https://btds.berthroch.cz/) *(záložní alias: [tonguedrum.berthroch.cz](https://tonguedrum.berthroch.cz/))*
- **Windows desktop instalátor (`.exe` / `.msi`):** [GitHub Releases (Latest)](https://github.com/petrhroch70/borkks-tongue-drum-studio/releases/latest)

---

## Hlavní funkce

- **Realistický zvuk ocelového bubnu (`TongueDrumEngine`):**
  - 8-složkový fyzikální modální model ocelového jazyka (dvojitý rezonanční základ s přirozeným *beatingem*, oktávový podtón se *swellem*, Euler-Bernoulli mód `2,756×`, Helmholtzova dutinová rezonance kotle, ráz gumové paličky, sympatická rezonance ostatních jazýčků a body EQ).
  - 3 akustické profily: **Paličky** (*Mallet*), **Prsty** (*Finger*), **Handpan** (*Ethereal*).
  - **True-Bypass Space Reverb** (časné odrazy + *Pokoj / Sál / Chrám*) a **povinný tvrdý limiter `−1 dB`**.
  - Možnost nahrát **vlastní reálné `.wav`/`.ogg`/`.mp3` údery** pro jednotlivé jazýčky konkrétního fyzického kusu (uloženo offline v IndexedDB).
- **Živý poslech fyzického bubnu (`MicPitchEngine`):**
  - NSDF (McLeod) detekce výšky tónu `140–720 Hz` s výběrem mikrofonu, šumovou bránou, tolerancí v centech, oktávovou ochranou a kompenzací latence.
- **5 obrazovek:**
  1. **HRÁT:** Interaktivní mapa Shamann 14″ (myš, multidotyk i 15 kláves PC klávesnice), zrcadlení L/P strany, 4 režimy popisků, 4 ornamenty, metronom a živá ladička.
  2. **VÝUKA:** Katalog 20 skladeb + rozcvičky + vlastní skladby. Režimy **Arkáda** (`3-2-1-GO`, approach prstence na jazýčcích, `PERFECT/GREAT/GOOD/MISS`, komba, 0–3 zlaté hvězdy, XP), **Trénink** (Wait Mode, tempo `40–120 %`, A–B smyčka), **Ukázka** a **Dirigent**.
  3. **UČEBNICE:** Prvních 5 minut se Shamann 14″, 3 rozcvičky na 1 klik, 6 XP misí a ověřené odkazy na video tutoriály.
  4. **MOJE SKLADBY:** Nahrávač z mikrofonu/displeje, Undo/Redo, textový import not s auto-transpozicí do C dur a **AI Generátor (JSON)** s živou validací (`AI_SONG_PROMPT.md`).
  5. **PROFIL:** Lokální profily bez e-mailu a skutečného jména (výchozí **Borkk**), neonové akcenty, 6 hodností, Streak, Daily Spark a JSON záloha.
- **100 % CZ / EN lokalizace** s automatickým testem parity klíčů (`localesParity.test.ts`).

---

## Tónová mapa nástroje (Shamann 14″, 15 tónů C dur)

| Oktáva | Tokeny (tón / frekvence při 440 Hz) |
|---|---|
| **Spodní (střed + basy)** | `3.` (E3 · 164,81 Hz — *střed*), `4.` (F3), `5.` (G3), `6.` (A3), `7.` (H3) |
| **Střední** | `1` (C4), `2` (D4), `3` (E4), `4` (F4), `5` (G4), `6` (A4), `7` (H4) |
| **Horní** | `1°` (C5), `2°` (D5), `3°` (E5 · 659,25 Hz) |

Ovládání na PC klávesnici:
- **Levá ruka:** `Z` (`4.`), `A` (`6.`), `S` (`1`), `D` (`3`), `F` (`5`), `W` (`7`), `E` (`2°`)
- **Střed (`3.`):** `Mezerník`
- **Pravá ruka:** `M` (`5.`), `L` (`7.`), `K` (`2`), `J` (`4`), `H` (`6`), `O` (`1°`), `I` (`3°`)

---

## Architektura

```text
src/
├── core/                  # Čisté doménové jádro bez závislosti na Reactu
│   ├── audio/             # TongueDrumEngine (modal + limiter -1 dB) + CustomSampleBank
│   ├── config/            # Nastavení, klávesová mapa a distribuční odkazy
│   ├── gamification/      # XP, 6 hodností, Streak, Daily Spark, akademické mise
│   ├── learn/             # Časování (tempoMap), hodnocení přesnosti, hvězdy
│   ├── pitch/             # MicPitchEngine (NSDF 140–720 Hz)
│   ├── runtime/           # DrumStudioRuntime (fasáda mezi jádrem a UI)
│   ├── storage/           # StorageAdapter (localStorage + migrace v1) + desktopBridge
│   └── __tests__/         # Vitest testy (CZ/EN parita, audio, pitch, learn, gamification)
├── components/            # Sdílené UI (Header, TongueDrumCanvas, SettingsModal, HelpTooltip…)
├── features/              # 5 obrazovek: play, learn, guide, create, profile
├── data/songs/            # 20 skladeb v JSON schématu (validováno v CI)
├── lib/                   # Sdílené moduly (drumConfig, songSchema, timeline, notationImport…)
├── locales/               # cs.json, en.json (100 % parita klíčů)
└── store/                 # Zustand stavy (useStudioStore, useProfileStore)
src-tauri/                 # Tauri v2 obal pro Windows (.exe / .msi)
functions/                 # Volitelné Cloudflare Pages Functions (D1 účty, ve výchozím stavu vypnuté)
tools/song_converter.py    # Převodník MIDI → JSON
```

---

## Lokální vývoj a testy

Požadavky: **Node.js 22** (viz `.nvmrc`). Pro Python test převodníku navíc `pip install mido`.

```bash
npm ci                # instalace závislostí
npm run dev           # vývojový server na http://localhost:4321
npm run typecheck     # TypeScript (strict) kontrola
npm run validate      # validace všech skladeb v src/data/songs/
npm run test:unit     # Vitest testy (včetně CZ/EN parity)
npm test              # kompletní sada testů (Vitest + jádro + převodník)
npm run test:ucty     # e2e testy serveru účtů proti SQLite v paměti
npm run build         # validace + produkční build do dist/
```

### Sestavení Windows aplikace (Tauri v2)

```bash
npm run tauri:build
```

Automatický build a publikace instalátorů (`.exe` a `.msi`) do GitHub Releases probíhá přes workflow `.github/workflows/build-windows.yml` při vytvoření tagu `v*` (nebo ručním spuštěním v záložce Actions).

### Přidávání skladeb

1. Každá skladba je soubor `NN-nazev-skladby.json` ve složce `src/data/songs/`.
2. Pravidla formátu vynucuje `src/lib/songSchema.mjs` a kontroluje `npm run validate`.
3. Šablona pro návrh skladeb pomocí AI je v [AI_SONG_PROMPT.md](AI_SONG_PROMPT.md), převodník MIDI → JSON v `tools/song_converter.py`.

---

## Soukromí

Aplikace **neshromažďuje e-maily, skutečná jména ani analytiku**. Veškerý postup, hvězdy, vlastní skladby i nahrané samply zůstávají lokálně v prohlížeči nebo v desktopové aplikaci.

## Licence

Tento projekt je licencován pod [MIT License](LICENSE). Poznámka k repertoáru: hudební zápisy v `src/data/songs/` mají informativní/výukový charakter (viz stav `status: "needs_review"` v jednotlivých souborech).
