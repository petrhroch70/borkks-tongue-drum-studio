# Přispívání do BORKK'S TONGUE DRUM STUDIO

Díky, že chceš pomoci aplikaci vylepšit! Níže najdeš základní pravidla pro úpravy kódu, překladů i katalogu skladeb.

## Postup

1. Vytvoř si fork repozitáře a novou větev z `main`.
2. Udržuj čisté oddělení vrstev: doménová logika v `src/core/` nesmí importovat React ani UI komponenty.
3. Pokud přidáváš nebo měníš texty v rozhraní, uprav **oba** soubory `src/locales/cs.json` i `src/locales/en.json` — test `localesParity.test.ts` hlídá 100 % shodu klíčů.
4. Skladby v `src/data/songs/` smí používat pouze 15 tónů bubnu Shamann 14″ C dur (`3.` až `3°`). Neověřené zápisy označuj `status: "needs_review"`; případné odchylky od podkladu zapisuj do `deviations`.
5. Před otevřením Pull Requestu spusť kontroly:

```bash
npm run validate
npm run typecheck
npm run test:unit
npm run build
```

## Pull Request

V popisu PR stručně uveď:
- co a proč se mění,
- jak jsi změnu ověřil(a),
- případné dopady na zvuk, mikrofonní detekci nebo lokalizaci.
