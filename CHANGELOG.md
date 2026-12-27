# Changelog

Všechny významné změny v **BORKK'S TONGUE DRUM STUDIO**.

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
