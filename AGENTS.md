# Tongue Drum Studio: Pokyny pro agenty

**Stav:** v provozu, rozpracované. **Kde běží:** https://tonguedrum.berthroch.cz. **Ostrá větev:** `main`.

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
2. Popiš návrh a dopad, počkej na schválení od Petra Hrocha. Potom pracuj samostatně v jeho rozsahu.
3. Větev `gemini/<ukol>` z `main`, nikdy přímý push do `main`.
4. Spusť testy a sestavení. Uváděj jen výsledky, které jsi viděl.
5. Pull request: co, proč, jak ověřeno, co zbývá, jak vrátit. Slučuje Petr, nebo ty na jeho výslovný pokyn.
6. Když změna mění stav projektu, uprav i `docs/PREDAVACI-PROTOKOL.md`.

**Jen s výslovným souhlasem:** nasazení, ostré migrace, mazání, `push --force`, DNS, ceny, právní texty, e-maily lidem.
**Nikdy:** hesla a klíče v repozitáři nebo chatu, osobní údaje z ostré databáze.

Komunikuj česky, tykej, stručně, bez lichocení. Nejistotu přiznej. Čeština podle ČSN 01 6910.
