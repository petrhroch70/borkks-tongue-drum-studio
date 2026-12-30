# Tongue Drum Studio: Pokyny pro agenty

**Stav:** v provozu, rozpracované. **Kde běží:** https://btds.berthroch.cz (alias: https://tonguedrum.berthroch.cz). **Ostrá větev:** `main`.

## Čti v tomto pořadí

1. `docs/PREDAVACI-PROTOKOL.md` (stav, architektura, pasti, otevřené body)
2. `README.md`
3. `AI_SONG_PROMPT.md`

## Příkazy

```bash
npm ci
pip install mido     # pro testy převodníku
npm run dev          # http://localhost:4321
npm run validate
npm test
npm run test:ucty
npm run build
```

## Nepřekročitelná pravidla

- Sloučení do `main` nasazuje.
- Noty nepiš z paměti, podkladem je dodané MIDI nebo MusicXML.
- Buben má jen 15 tónů C dur, E3–E5. Odchylky zapisuj do `deviations`.
- Aplikaci používá dítě: žádný e-mail ani skutečné jméno.
- Ostrou databázi účtů měň jen se souhlasem Petra.

## Postup práce

1. Stáhni aktuální stav, zkontroluj otevřené větve a pull requesty.
2. Popiš návrh a dopad, počkej na schválení od Petra Hrocha u zásadních změn rozsahu. Potom pracuj samostatně v jeho rozsahu.
3. Větev `gemini/<ukol>` z `main`, nikdy přímý push do `main` bez ověření.
4. Spusť testy a sestavení (`npm run validate`, `npm run typecheck`, `npm run test:unit`, `npm run build`). Uváděj jen výsledky, které jsi viděl.
5. **Autonomní nasazení se zálohou:** Pokud je změna bezpečná, ověřená testy, typovou kontrolou i buildem a nezasahuje do destruktivních operací, můžeš **autonomně sloučit do `main` a nasadit** (`cf deploy ./dist`). **Před každým nasazením povinně vytvoř zálohu** předchozího produkčního stavu (git tag `backup/pre-deploy-YYYYMMDD-HHMM` na předchozí commit `main` a push tagu na `origin`).
6. **Lokální kopie `.exe` při každém vydání:** Po každém vydání desktopové verze (`v*`) vždy stáhni hotový Windows instalátor (`.exe` i `.msi`) z GitHub Releases také lokálně do složky `release/` v tomto PC (`gh release download <tag> --dir release --clobber`, složka je v `.gitignore`).
7. Když změna mění stav projektu, uprav i `docs/PREDAVACI-PROTOKOL.md`.

**Jen s výslovným souhlasem:** ostré migrace databáze D1, mazání dat/repozitářů, `push --force`, změny DNS mimo existující doménu, ceny, právní texty, e-maily lidem.
**Nikdy:** hesla a klíče v repozitáři nebo chatu, osobní údaje z ostré databáze.

Komunikuj česky, tykej, stručně, bez lichocení. Nejistotu přiznej. Čeština podle ČSN 01 6910.
