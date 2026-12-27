# Bezpečnost a soukromí

## Soukromí

**BORKK'S TONGUE DRUM STUDIO** je navrženo jako privacy-first aplikace vhodná i pro děti:
- nevyžaduje registraci, e-mail ani skutečné jméno,
- veškerý postup, profily, vlastní skladby i volitelně nahrané samply se ukládají lokálně v zařízení,
- offline Service Worker (`public/sw.js`) nikdy neukládá odpovědi `/api/` do cache,
- audio výstup je vždy chráněn tvrdým limiterem na `−1 dBFS`.

## Nahlášení bezpečnostní chyby

Pokud najdeš bezpečnostní zranitelnost, prosím **neotevírej veřejný issue**. Použij soukromé nahlášení přes GitHub Security Advisories v tomto repozitáři. Odpovíme co nejdříve a opravu vydáme prioritně.
