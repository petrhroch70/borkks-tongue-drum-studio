# Tongue Drum Studio (`tonguedrum.berthroch.cz`)

Interaktivní výuková webová aplikace (PWA) pro **Shamann 14" 15 Notes C-Major Silver** (`E3–E5`, 440 Hz).

## Rychlé nasazení na GitHub a Cloudflare Pages

1. Rozbal tento ZIP archiv do prázdné složky.
2. Na GitHubu vytvoř nový repozitář (klidně **Private**), např. `tonguedrum-berthroch`.
3. Nahraj všechny rozbalené soubory a složky (včetně `.github`) do repozitáře.
4. V Cloudflare Dashboardu otevři **Workers & Pages → Create → Pages → Connect to Git** a vyber tento repozitář.
5. Nastav build:
   - **Framework preset:** `Astro`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
6. V záložce **Custom domains** přidej **`tonguedrum.berthroch.cz`** (případně i `tonguedtum.berthroch.cz`).

## Přidávání dalších skladeb

Použij šablonu v souboru `AI_SONG_PROMPT.md` a výsledný `.json` vlož do složky `src/data/songs/`. GitHub Action automaticky ověří rozsah tónů `E3–E5` a Cloudflare Pages nasadí aktualizovaný web.
