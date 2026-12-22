# Tongue Drum Studio (`tonguedrum.berthroch.cz`)

Interaktivní výuková webová aplikace pro ocelový tongue drum Shamann 14" (15 tónů, C dur, rozsah E3–E5, 440 Hz). Skladby se přehrávají v prohlížeči, mají kapitoly s časovými značkami a odkaz na video na YouTube.

## Lokální vývoj

Požadavky: Node.js 22 (verze je v souboru `.nvmrc`).

```bash
npm ci              # instalace závislostí podle package-lock.json
npm run dev         # vývojový server na http://localhost:4321
npm run validate    # kontrola všech skladeb v src/data/songs/
npm run build       # validace + produkční sestavení do dist/
```

Volitelně lze spustit `node scripts/check-youtube.mjs`, které ověří, zda jsou videa z `youtubeId` dostupná. Chyby sítě jen vypíšou varování, nezastaví běh (při `STRICT=1` skončí s chybovým kódem).

## Přidání skladby

Každá skladba je jeden soubor `NN-nazev-skladby.json` ve složce `src/data/songs/`. Slug musí odpovídat názvu souboru bez prefixu `NN-` a přípony `.json`.

```json
{
  "slug": "ukazka-skladby",
  "title": "Ukázková skladba",
  "artist": "Autor / zdroj",
  "category": "hry",
  "difficulty": 1,
  "key": "C dur",
  "bpm": 90,
  "youtubeId": "",
  "youtubeSearch": "hledaný dotaz na YouTube",
  "chapters": [
    { "time": 0, "label": "Úvod" },
    { "time": 30, "label": "Hlavní motiv" }
  ],
  "tip": "Krátký praktický tip, jak pasáž zahrát.",
  "notes": [
    { "note": "1", "duration": 1 },
    { "note": "3", "duration": 1 },
    { "note": "5", "duration": 2 },
    { "note": "3.", "duration": 0.5 }
  ]
}
```

Pravidla pro pole:

- `category`: `hry`, `filmy` nebo `rock`; `difficulty`: 1, 2 nebo 3.
- `bpm`: celé číslo 40–200.
- `youtubeId`: prázdný řetězec, nebo přesně 11 znaků `A–Z a–z 0–9 _ -`.
- `chapters`: časy v sekundách (číslo ≥ 0), vzestupně seřazené, každá kapitola s neprázdným `label`.
- `notes[].note`: pouze tokeny níže. `notes[].duration`: délka v dobách (beats), kladné číslo; obvyklé hodnoty jsou 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4. Jiné hodnoty validátor jen označí jako varování.

Povolené tokeny tónů (bez půltónů):

- spodní oktáva: `3.` `4.` `5.` `6.` `7.`
- střední oktáva: `1` `2` `3` `4` `5` `6` `7`
- horní oktáva: `1°` `2°` `3°`

Šablona pro generování skladeb pomocí AI je v souboru `AI_SONG_PROMPT.md`.

**Původ zápisů:** přepisy melodií používej jen z děl ve veřejné doméně nebo z vlastních přepisů hráče. Nekopíruj cizí notové zápisy ani aranžmá chráněná autorským právem.

## Vlastní skladba natrvalo

V záložce „Moje skladby“ můžeš skladbu nahrát z bubnu (mikrofon) nebo naklikat na displeji. Uložené skladby jsou jen v prohlížeči (`localStorage`, klíč `td_user_songs`). Aby se z nahrané skladby stala trvalá součást aplikace:

1. V editoru klikni na „Stáhnout JSON“ – stáhne se soubor `slug.json`.
2. Přejmenuj ho na `NN-slug.json`, kde `NN` je další volné pořadové číslo (např. `15-moje-pisen.json`).
3. Ulož ho do složky `src/data/songs/`.
4. Commitni a pushni. CI (`npm run validate` a build) skladbu ověří stejnými pravidly, jaká používá editor (`src/lib/songSchema.mjs`).

Soubor lze také načíst zpět do editoru tlačítkem „Načíst JSON“. Jádro editoru (kvantizace, vrácení změn, slug, validace) je v `src/lib` a testuje se příkazem `node scripts/test-recorder-core.mjs`.

## Účty hráčů

Nepovinné. Bez účtu aplikace funguje stejně, postup zůstává v zařízení. S účtem se zvládnuté skladby, vlastní skladby, nastavení a doba cvičení ukládají na server.

- **Server:** `functions/api/*` (Cloudflare Pages Functions), databáze D1 `tonguedrum`, vazba `DB` ve `wrangler.toml`, schéma `migrations/0001_ucty.sql`.
- **Klient:** `src/scripts/account.ts`, `src/lib/account.ts`, slučování postupu `src/lib/progressMerge.mjs`.
- **Soukromí:** jen přezdívka. Heslo prohlížeč neopustí, server dostane klíč odvozený z hesla (PBKDF2, 600 000 iterací) a uloží jeho osolený otisk. Zapomenuté heslo nejde obnovit.
- **Registrace** jen na pozvánku z tabulky `invites`.
- **Zapnutí:** dokud v databázi nejsou tabulky, tlačítko Přihlásit se neukáže.

  ```bash
  npx wrangler d1 migrations apply tonguedrum --remote
  npx wrangler d1 execute tonguedrum --remote --command "INSERT INTO invites (code, uses_left, note) VALUES ('VYMYSLI-KOD', 1, 'pro koho')"
  ```
- **Místně:** `npm run build`, potom `npx wrangler d1 migrations apply tonguedrum --local` a `npx wrangler pages dev`.
- **Testy:** `node scripts/test-account.mjs` (slučování), `npm run test:ucty` (server proti databázi v paměti).

## Nasazení (GitHub → Cloudflare)

1. Kód je v GitHub repozitáři (klidně soukromém). Workflow `.github/workflows/validate-songs.yml` při každém pushi a pull requestu do `main` ověří skladby a sestaví web.
2. V Cloudflare Dashboardu otevři **Workers & Pages → Create → Pages → Connect to Git** a vyber repozitář.
3. Nastav build:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment variable:** `NODE_VERSION` = `22`
4. V záložce **Custom domains** přidej `tonguedrum.berthroch.cz`. Doména `berthroch.cz` už je na Cloudflare, takže se DNS záznam vytvoří automaticky.
5. Volitelně: pro soukromí webu zapni **Cloudflare Zero Trust → Access** a vytvoř aplikaci pro `tonguedrum.berthroch.cz` s pravidlem povolujícím vybrané e-maily. Bezplatný tarif pokrývá až 50 uživatelů.

## Věrné skladby: stavy, tempo a převodník

- **Stav kvality** (`status` ve skladbě): `verified_original`, `verified_arrangement`, `adapted_diatonic`, `needs_review`, `source_needed`, `blocked_instrument`, `blocked_rights`. Bez ověřeného stavu se u karty zobrazuje „Neověřeno vůči originálu“. Všech 14 původních skladeb je `needs_review` (noty z prvního návrhu nejsou ověřené).
- **`reference`**: nahrávka, kandidát na tempo (`tempoCandidate`, jistota PROBABLE/UNKNOWN), původní tónina, transpozice. Kandidát na tempo se **nepřehrává**, dokud se tempo nezměří z nahrávky a neschválí.
- **Délka tónu** = čas od úderu do dalšího úderu v dobách; pomlka je proto delší čekání za předchozím tónem (import `0`, `0:2`, `0 - -` ji započítá). Mřížka je 1/480 doby: trioly (1/3), 1/16 i 1/32 jsou povolené.
- **`tempoMap`**: `[{ "beat": 0, "bpm": 75 }, { "beat": 8, "bpm": 194 }]` – přehrávač počítá délky tónů přes změny tempa. Bez ní platí konstantní `bpm`.
- **`deviations`**: `{ beat, type: density|pitch|range, reason, approved }` – každá vědomá odchylka od originálu, ke schválení.
- **Převodník** `tools/song_converter.py` (Python, `pip install mido`): z dodaného MIDI vytvoří JSON skladby. Nic nevymýšlí, bez podkladu skončí s výzvou. Tón mimo C dur nebo mimo rozsah E3–E5 zastaví převod; s `"adapt": true` / `"foldOctaves": true` se upraví a zapíše do `deviations`.

  ```bash
  python3 tools/song_converter.py podklad.mid --config nastaveni.json --out src/data/songs/ --prefix 18-
  ```
  Nastavení: `id`, `title`, `artist`, `category` (`hry|filmy|rock|klasika`), `difficulty`, `track`, `transpose`, `grid` (0.25 nebo 0.3333333), `foldOctaves`, `adapt`, `polyphony` (`highest|lowest`), `fromBeat`, `toBeat`, `recording`, `license`.
- Ověření: `npm test` (časování, tempová mapa, pomlky, převodník), `npm run validate`.
