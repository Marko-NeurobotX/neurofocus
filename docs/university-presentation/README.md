# NeuroFocus – materijali za odbranu (Savremene tehnologije)

Video do 4 minuta; rok za predaju 27. 11. 2026. do 23:59.

| Fajl | Namjena |
|---|---|
| `NeuroFocus_Prezentacija.pptx` | Prezentacija od 6 slajdova; bilješke govornika sadrže tačan tekst |
| `NeuroFocus_Tekst_Izlaganja.docx` | Tekst izlaganja po slajdovima: govornik, vrijeme, šta je na ekranu, prelaz |
| `NeuroFocus_Scenario_Snimanja.md` | Scenario snimanja: priprema, kartice pregledača, tačni segmenti |
| `NeuroFocus_Tehnicko_Objasnjenje.md` | Detaljno tehničko objašnjenje sa putanjama do koda (za pripremu, ne za video) |
| `NeuroFocus_Pitanja_i_Odgovori.md` | 15 mogućih pitanja profesora sa odgovorima |
| `NeuroFocus_Naucna_Osnova_Zadataka.docx` | Naučna osnova 12 vježbi: paradigme, šta mjere i na kojem nivou, tačnost, pouzdanost, medicinski status, literatura |
| `NeuroFocus_Predaja.txt` | Obrazac za predaju: mjesto za javni link i potpise |
| `screenshots/` | Snimci ekrana stvarne aplikacije sa sintetičkim demo podacima (vidi `screenshots/README.md`) |
| `tools/` | Skripte koje su napravile gornje fajlove |

Tekst izlaganja postoji na jednom mjestu, u `tools/content.json`. Iz njega se generišu i bilješke govornika u prezentaciji i Word dokument, pa se poklapaju od riječi do riječi.

## Ponovno pravljenje

Potrebni su `pptxgenjs` i `docx` (npm) u nekom privremenom folderu `<tmp>` (`npm install pptxgenjs docx`). Za PowerPoint je potreban i `apply_theme.js` iz pptx alata (putanja `<pptx-skill>`).

```bash
NODE_PATH=<tmp>/node_modules PPTXGENJS=<tmp>/node_modules/pptxgenjs APPLY_THEME=<pptx-skill>/scripts/apply_theme.js IMG_DIR=<jpg folder> node tools/build-deck.js
```

```bash
NODE_PATH=<tmp>/node_modules node tools/build-script-docx.js
```

`IMG_DIR` sadrži JPG verzije snimaka (širina 1920 px), napravljene iz `screenshots/`.

Novi snimci ekrana (aplikacija mora raditi, a sintetički skup mora biti učitan komandom `manage.py seed_demo`):

```bash
node docs/university-presentation/tools/capture-screenshots.mjs
```

Prezentacija koristi font Arial, da izgleda isto na svakom računaru. Za tipografiju same aplikacije instalirajte besplatne fontove Bricolage Grotesque i Onest (Google Fonts), pa u PowerPointu promijenite fontove teme (Design → Variants → Fonts).
