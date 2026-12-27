# Changelog

Všechny významné změny v **BORKK'S TONGUE DRUM STUDIO**.

## [3.0.0] - 2026-12-27

### Přidáno
- **Ambientní podklady (100 % offline procedurální syntéza, `AmbientBackingEngine`):** 4 hudební plochy (*Déšť + Pad*, *Vesmír*, *Šamanský*, *Lo-Fi*) s přepínáním tóniny `C dur` / `A moll`, regulací hlasitosti a True-Bypassem při vypnutí (v *HRÁT* i v šuplíku `⚙ Možnosti` ve *VÝUCE*).
- **3vrstvý Groove Looper + 1-klik export `.wav` (`GrooveLooper`):** vrstvy *1. Bas / 2. Melodie / 3. Ozdoby*, 4 nebo 8 taktů, 1/16 kvantizace, individuální Rec / Mute / Clear a offline renderování 16bitového stereo `.wav` souboru.
- **Perkusivní slap kovového okraje + neonové jiskry + mobilní haptika:** klepnutí na vnější okraj bubnu zní autentickým ocelovým slapem (`playShellSlap`), při kombu létají z jazýčků neonové jiskry a na mobilech funguje jemná vibrace (`hapticsEnabled`).
- **Zen celoobrazovkový režim** ve volné hře bez rušivých panelů.
- **🎲 Hudební generátor groovů (`patternGenerator.ts`):** 4 nálady (*Zen*, *Filmový*, *Cik-cak*, *Akordy*) vždy ze 100 % platných tónů Shamann 14″ → jedním klikem se otevřou v 3-krokovém pódiu Výuky.
- **Melodics analytika rytmu & rukou (`summarizeTimingAndHands`):** průměrná odchylka v ms (brzy / přesně / pozdě) + samostatná přesnost levé a pravé ruky na oslavné kartě Výzvy.
- **Virální sdílení bez serveru:** generátor **Score Card (PNG 1080×600)** jedním klikem (`scoreCard.ts`) a sdílení vlastních skladeb odkazem `?song=...` (`songShareUrl.ts`, Base64URL).
- **Retence & motivace:** **90denní kalendář cvičení (Heatmap)** v Profilu, **Streak Freeze** (chrání sérii při 1 vynechaném dni) a **Týdenní výzva (+250 XP)**.
- **Vizuální ručičková ladička (`DrumTunerPanel`):** měření přesné odchylky v centech (`−50c … 0 … +50c`) a odškrtávací kontrola všech 15 jazýčků reálného bubnu Shamann 14″.
- Nové unit testy `v3Features.test.ts` (celkem 7 souborů, 20 unit testů + 9 e2e testů účtů).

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
