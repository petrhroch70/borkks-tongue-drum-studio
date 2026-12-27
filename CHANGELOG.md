# Changelog

Všechny významné změny v **BORKK'S TONGUE DRUM STUDIO**.

## [2.1.0] - 2026-12-27

### Přidáno
- Výukový režim ve stylu **„Hudebního Duolinga“** (`LearnView`): výchozí obrazovka **Moje Cesta** s motivační lištou (zlaté hvězdy, Streak, XP, hodnost, tlačítko *Pokračovat v lekci #N*) a 5 tematickými kapitolami.
- **20 ručně aranžovaných lekcí** v 5 kapitolách přesně pro 15 tónů Shamann 14″ C dur (`curriculumLibrary.ts`), včetně 1-větných tipů učitele s L/P střídáním paliček a **souzvuků oběma paličkami (2 jazýčky najednou)** v Kapitole 4 (*Tetris*, *Labutí jezero*, *Carol of the Bells*, *Drunken Sailor*).
- Celoobrazovkové 3-krokové pódium (*1. Poslechni* → *2. Krok za krokem* se zlatými pulzujícími bublinami nad cílovými jazýčky → *3. Výzva v tempu 3 ★* s odpočtem `3-2-1-TEĎ!`, prstenci, komby a oslavnou kartou) a kompaktní šuplík `⚙ Možnosti`.
- Automatický Vitest test integrity všech 20 lekcí (`curriculum.test.ts`) + 100 % CZ/EN parita.

### Opraveno a vylepšeno
- Audio engine (`TongueDrumEngine`): přepnutí `AudioContext` na `latencyHint: 'balanced'` a důsledná inicializace `gain.value = 0` před všemi obálkami proti praskání zvuku na noteboocích a mobilech.

## [2.0.0] - 2026-12-27

### Přidáno
- Nová generace frontendu (**Vite 6 + React 19 + TypeScript strict + Tailwind CSS v4 + Zustand + i18next**) ve vizuálním stylu sesterského *BORKK'S BANGER STUDIO*.
- **8-složkový fyzikální modální audio engine** (`TongueDrumEngine`) pro Shamann 14″ C dur (`E3–E5`, 440/432 Hz) se 3 profily (*Paličky / Prsty / Handpan*), True-Bypass Space Reverbem (*Pokoj / Sál / Chrám*) a tvrdým limiterem `−1 dB`.
- Volitelný import vlastních reálných 15tónových nahrávek (`.wav`/`.ogg`/`.mp3`) do IndexedDB (`CustomSampleBank`).
- Vylepšená mikrofonní pitch-detekce (`MicPitchEngine`, NSDF `140–720 Hz`) s výběrem vstupního mikrofonu, šumovou bránou, tolerancí v centech a kompenzací latence.
- 5 obrazovek: **HRÁT**, **VÝUKA** (*Arkáda* s approach prstenci, `3-2-1-GO`, komby a 3 hvězdami; *Trénink* s Wait Mode, tempem `40–120 %` a A–B smyčkou; *Ukázka*; *Dirigent*), **UČEBNICE**, **MOJE SKLADBY** (nahrávač, textový import, AI JSON generátor) a **PROFIL** (XP, 6 hodností, Streak, Daily Spark).
- **100 % CZ / EN lokalizace** s automatickým testem parity klíčů (`localesParity.test.ts`).
- Nasazení webové PWA na **`https://tonguedrum.berthroch.cz/`** přes Cloudflare (`cloudflare.config.ts`).
- **Tauri v2 Windows desktop obal** (`src-tauri/`) s automatickým CI buildem `.exe` (NSIS) a `.msi` instalátorů do GitHub Releases.
