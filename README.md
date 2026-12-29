# Simulátor hloubky ostrosti

Čisté HTML, CSS a JavaScript, bez knihoven a bez sestavování. Stačí otevřít `index.html`.

## Nasazení na GitHub Pages

1. Na GitHubu vytvoř nový veřejný repozitář (např. `lens`).
2. Nahraj všechny soubory včetně složky `icons` do kořene repozitáře.
3. V **Settings → Pages** zvol *Deploy from a branch*, větev `main`, složku `/ (root)`.
4. Za chvíli poběží na `https://<tvuj-ucet>.github.io/lens/`.

## Instalace na plochu (PWA)

Po nasazení na GitHub Pages jde appku nainstalovat a funguje i bez signálu.

- **iPhone (Safari):** Sdílet → Přidat na plochu
- **Android (Chrome):** nabídka ⋮ → Instalovat aplikaci
- **Počítač (Chrome, Edge):** ikona instalace v adresním řádku

## Soubory

| Soubor | Obsah |
| --- | --- |
| `dof.js` | výpočty (hyperfokální vzdálenost, meze ostrosti, rozostření) |
| `scene.js` | kreslená scéna a rozostření vrstev |
| `app.js` | ovládání, porovnání A/B, uložení nastavení do adresy, motiv |
| `sw.js` | offline režim |
| `manifest.webmanifest`, `icons/` | instalace na plochu |
