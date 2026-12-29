# Simulátor hloubky ostrosti

Čisté HTML, CSS a JavaScript, bez knihoven a bez sestavování. Stačí otevřít `index.html`.

## Nasazení na GitHub Pages

1. Na GitHubu vytvoř nový veřejný repozitář (např. `lens`).
2. Nahraj `index.html`, `style.css`, `dof.js`, `scene.js`, `app.js` a `README.md` do kořene repozitáře.
3. V **Settings → Pages** zvol *Deploy from a branch*, větev `main`, složku `/ (root)`.
4. Za chvíli poběží na `https://<tvuj-ucet>.github.io/lens/`.

## Soubory

| Soubor | Obsah |
| --- | --- |
| `dof.js` | výpočty (hyperfokální vzdálenost, meze ostrosti, rozostření) |
| `scene.js` | kreslená scéna a rozostření vrstev |
| `app.js` | ovládání, porovnání A/B, motiv |
