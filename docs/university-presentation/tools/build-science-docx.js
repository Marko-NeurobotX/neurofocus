// Builds NeuroFocus_Naucna_Osnova_Zadataka.docx: the scientific basis, measurement accuracy, reliability,
// medical status and level of analysis of the 12 tasks. Content follows docs/research-framework.md
// (DOIs checked against Crossref) plus sources verified for this document (marked in the reference list).
//   NODE_PATH=<dir>/node_modules node build-science-docx.js
const fs = require("fs");
const path = require("path");
const {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, Footer, HeadingLevel, LevelFormat, Packer, PageNumber, Paragraph,
  ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} = require("docx");

const OUT = path.resolve(__dirname, "../NeuroFocus_Naucna_Osnova_Zadataka.docx");
const BLUE = "2F5BEA", MUTED = "525B73", SOFT = "E8EEFF", LINE = "D5DAE6", WARN = "FFF5D9";
const W = 9638; // A4, 2 cm margins
const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const borders = { top: border, bottom: border, left: border, right: border };

/** Inline **bold** and `code` support in plain strings. */
function runs(text, base = {}) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((t) =>
    t.startsWith("**") ? new TextRun({ ...base, text: t.slice(2, -2), bold: true })
    : t.startsWith("`") ? new TextRun({ ...base, text: t.slice(1, -1), font: "Courier New", size: (base.size ?? 21) - 2 })
    : new TextRun({ text: t, ...base }));
}
const P = (text, o = {}) => new Paragraph({ spacing: { after: 120, line: 300 }, ...o, children: runs(text, o.run) });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const H3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });
const B = (text, level = 0) => new Paragraph({ numbering: { reference: "bullets", level }, spacing: { after: 60, line: 288 }, children: runs(text) });
const N = (text) => new Paragraph({ numbering: { reference: "numbers", level: 0 }, spacing: { after: 60, line: 288 }, children: runs(text) });
const cell = (text, width, opts = {}) => new TableCell({
  width: { size: width, type: WidthType.DXA }, borders,
  margins: { top: 70, bottom: 70, left: 100, right: 100 },
  ...(opts.fill ? { shading: { fill: opts.fill, type: ShadingType.CLEAR, color: "auto" } } : {}),
  children: String(text).split("\n").map((line) => new Paragraph({ spacing: { after: 0, line: 264 }, children: runs(line, { size: opts.size ?? 19, bold: opts.bold }) })),
});
function table(widths, rows, { header = true, size } = {}) {
  return new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: widths,
    rows: rows.map((r, i) => new TableRow({ tableHeader: header && i === 0, cantSplit: true,
      children: r.map((c, k) => cell(c, widths[k], header && i === 0 ? { fill: SOFT, bold: true, size } : { size })) })),
  });
}
/** Highlighted note box (single-cell table). */
const note = (text, fill = WARN) => new Table({
  width: { size: W, type: WidthType.DXA }, columnWidths: [W],
  rows: [new TableRow({ children: [cell(text, W, { fill, size: 20 })] })],
});
const gap = () => new Paragraph({ spacing: { after: 80 }, children: [] });

// ---------------------------------------------------------------- content
const children = [];
const add = (...xs) => children.push(...xs);

add(
  new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun("NeuroFocus – naučna osnova zadataka")] }),
  P("Na čemu se zasniva 12 kognitivnih vježbi, šta mjere i na kojem nivou, koliko su rezultati tačni i vjerodostojni, i kakav im je status u odnosu na medicinu.", { run: { color: MUTED, size: 24 } }),
  P("Projekat iz predmeta Savremene tehnologije · Marko Šćepanović, Kristan Krivaćević · novembar 2026.", { run: { color: MUTED } }),
  P("Izvor u kodu: `docs/research-framework.md` (naučna specifikacija; DOI svake reference provjeren u Crossref-u) i implementacija u `src/lib/exercises/` i `neurofocus-backend/apps/exercises/scoring/`. Dodatni izvori o pouzdanosti, mjerenju vremena i regulativi provjereni su za ovaj dokument i označeni su u spisku literature.", { run: { color: MUTED, size: 20 } }),
);

// ---- 1. Kratak odgovor
add(H1("1. Kratak odgovor"));
add(note(
  "**NeuroFocus mjeri učinak na kratkim zadacima iz eksperimentalne kognitivne psihologije. Nije medicinski ni dijagnostički alat.**\n" +
  "• Zadaci su preuzeti ili izvedeni iz objavljenih istraživačkih paradigmi (Stroop 1935, Eriksen 1974, Corsi/Kessels 2000, Kirchner 1958, Berg 1948 …).\n" +
  "• „Tačnost“ ima tri značenja: računanje rezultata je provjereno (server ponovo računa svih 12 vježbi, slaganje do 1e-9); mjerenje vremena je precizno na nivou milisekundi do jednog frejma ekrana; psihometrijska pouzdanost i valjanost naše verzije zadataka **nisu utvrđene**.\n" +
  "• Za originalne paradigme literatura pokazuje da su efekti robusni na nivou grupe, ali da je pouzdanost razlika među pojedincima često samo umjerena (npr. Stroop efekat, test–retest ICC ≈ 0,60–0,66).\n" +
  "• Analiza je na nivou ponašanja (vrijeme reakcije, tačnost, greške), za jednu osobu, i poredi se samo sa njenim ranijim rezultatima na potpuno istoj postavci. Nema normi, nema poređenja sa populacijom, nema zbirne „ocjene mozga“.\n" +
  "• Vježbanje poboljšava učinak na vježbanom zadatku; dokaz za prenos na svakodnevni život ili inteligenciju je slab (Simons i sar. 2016; Melby-Lervåg i sar. 2016).",
  SOFT,
));

// ---- 2. Tri značenja tačnosti
add(H1("2. Koliko su rezultati tačni: tri različita pitanja"));
add(P("Kada se pita „koliko je tačno“, misli se na tri različite stvari. NeuroFocus je za prvu dokazao, za drugu je ograničen tehnikom, a za treću nema sopstvene dokaze i oslanja se na literaturu o originalnim paradigmama."));
add(table([2300, 3700, 3638], [
  ["Pitanje", "Stanje u NeuroFocus-u", "Kako se to zna"],
  ["**A. Računska tačnost**\nDa li je rezultat ispravno izračunat iz zabilježenih odgovora?", "**Provjereno.** Server (Django, Python) nezavisno ponovo računa sve metrike za svih 12 vježbi i poredi ih sa klijentom; neslaganje se označava, ne briše.", "Golden testovi: stotine sesija koje izvozi frontend backend mora reprodukovati do 1e-9; u demo skupu 699 od 699 rezultata „provjereno na serveru“; 943 backend testa."],
  ["**B. Preciznost mjerenja**\nKoliko je tačno izmjereno vrijeme reakcije?", "**Dobra, ali zavisi od uređaja.** Mjerenje počinje u prvom frejmu u kojem je stimulus iscrtan (requestAnimationFrame + performance.now) i završava se na pritisak tastera ili dodir.", "Istraživanja web platformi: savremeni pregledači daju razumnu tačnost i preciznost prikaza i vremena odgovora, uz kašnjenja koja zavise od pregledača, OS-a i tastature (Anwyl-Irvine i sar. 2021; Bridges i sar. 2020)."],
  ["**C. Psihometrijska vjerodostojnost**\nDa li rezultat pouzdano i valjano odražava osobinu osobe?", "**Nije utvrđena za našu implementaciju.** Nismo radili test–retest studiju, poređenje sa standardizovanim testovima niti normiranje.", "Za originalne paradigme postoje podaci (odjeljak 3). Naši parametri su u rasponima iz literature (klasa A) ili su naša adaptacija (klase B i C)."],
]));
add(gap());

add(H2("2.1 Mjerenje vremena reakcije u pregledaču"));
add(
  B("**Početak:** vrijeme se bilježi u prvom `requestAnimationFrame` posle iscrtavanja stimulusa, tj. kad je stimulus stvarno na ekranu, a ne kad je kod odlučio da ga prikaže (`trial-runner.tsx`, `markOnset`)."),
  B("**Kraj:** događaj `pointerdown` (dodir, miš) ili pritisak tastera; RT se čuva zaokružen na milisekundu."),
  B("**Preuranjeni odgovori:** brži od 150 ms smatraju se anticipacijom i ne ulaze u statistiku vremena."),
  B("**Medijan umjesto prosjeka:** raspodjela RT-a ima dug desni rep; medijan tačnih odgovora je otporan na ekstremne vrijednosti (Ratcliff 1993)."),
  B("**Pauza i sakriven tab:** započeti pokušaj se odbacuje i ponavlja, pa prekidi ne kvare vrijeme."),
  B("**Ograničenja:** osvježavanje ekrana (npr. 16,7 ms na 60 Hz), kašnjenje tastature i ekrana i razlike među uređajima. Zato su apsolutni RT-ovi između različitih uređaja neuporedivi, a **razlike unutar iste osobe na istom uređaju** (npr. efekat interferencije, nekongruentno minus neutralno) pouzdanije su, jer se zajedničko kašnjenje poništava."),
  B("Web istraživanja generalno daju podatke uporedive sa laboratorijskim za kognitivne i perceptivne zadatke (Germine i sar. 2012), ali uz bolju kontrolu uslova u laboratoriji."),
);

// ---- 3. Pouzdanost i valjanost
add(H1("3. Koliko su vjerodostojni: pouzdanost i valjanost"));
add(P("**Pouzdanost** (reliability) pita da li isti test kod iste osobe daje sličan rezultat kada se ponovi. **Valjanost** (validity) pita da li test mjeri ono što tvrdi da mjeri. Obje se utvrđuju posebnim studijama na ljudima; same po sebi ne slijede iz dobrog koda."));
add(H2("3.1 Paradoks pouzdanosti"));
add(P("Hedge, Powell i Sumner (2018) mjerili su test–retest pouzdanost sedam klasičnih zadataka, među njima Flanker, Stroop i Go/No-Go. Glavni nalaz: zadaci koji daju **jake i stabilne efekte na nivou grupe** često imaju **slabu pouzdanost za razlikovanje pojedinaca**, jer efekat koji se mjeri kao razlika dva uslova (npr. nekongruentno − neutralno) poništava veliki dio razlika među ljudima."));
add(table([3200, 2400, 4038], [
  ["Mjera", "Test–retest (ICC)", "Tumačenje"],
  ["Stroop, efekat vremena reakcije", "≈ 0,60 i 0,66 (dvije studije)", "dobra pouzdanost po kriterijumu autora (≥ 0,60), ali daleko od kliničkog nivoa (obično ≥ 0,80–0,90)"],
  ["Flanker, efekat vremena reakcije", "umjerena (oko 0,5)", "efekat je mali (desetine ms) i osjetljiv na šum mjerenja"],
  ["Kriterijum autora", "≥ 0,80 odlična · ≥ 0,60 dobra · ≥ 0,40 umjerena", ""],
]));
add(P("Posljedica za NeuroFocus: razlike ličnog rezultata od sesije do sesije od nekoliko desetina milisekundi često su u granicama šuma. Zato aplikacija prikazuje trend tek od dva uporediva rezultata, ne računa „procenat poboljšanja“ i ne poredi korisnike međusobno.", { run: { color: MUTED } }));
add(H2("3.2 Valjanost: šta zadatak stvarno mjeri"));
add(
  B("**N-back** je najčešći zadatak radne memorije u neuroimidžingu (Owen i sar. 2005), ali slabo korelira sa „složenim raspon“ zadacima radne memorije (Kane i sar. 2007), a kao mjera razlika među pojedincima ima nedovoljnu pouzdanost (Jaeggi i sar. 2010). Koristan je za proučavanje procesa radne memorije, ne kao „test radne memorije“."),
  B("**SART** greške ne odražavaju samo pažnju nego i strategiju brzine i tačnosti; dio grešaka nastaje zato što osoba odgovara brzo."),
  B("**Kartično razvrstavanje** (Rule Shift): kada korisnik nauči da se pravila smjenjuju, zadatak postaje lakši; efekat vježbanja je poznat i kod kliničkog WCST-a."),
  B("**Matrice** (Pattern Recognition): naši zadaci pripadaju porodici pravila koju opisuju Carpenter, Just i Shell (1990), ali nisu Ravenove matrice niti test inteligencije."),
  B("Opšte: zadaci mjere **ponašanje** (brzinu i tačnost odgovora), a konstrukti kao „inhibicija“ ili „radna memorija“ su teorijska tumačenja tog ponašanja (Miyake i sar. 2000; Diamond 2013)."),
);

// ---- 4. Medicinski status
add(H1("4. Medicinski i regulatorni status"));
add(note(
  "**NeuroFocus nije medicinsko sredstvo i ne postavlja dijagnozu.** Ne mjeri pažnju „u odnosu na normu“, ne otkriva ADHD, demenciju, depresiju niti bilo koje stanje, i ne preporučuje liječenje. To je navedeno i u samoj aplikaciji (uvodni koraci, ekran prijave, stranica Nauka).",
));
add(gap());
add(
  B("**Šta određuje da li je softver medicinsko sredstvo?** Prema evropskoj Uredbi o medicinskim sredstvima (EU MDR 2017/745) i smjernici MDCG 2019-11, odlučujuća je **namjena** (intended purpose) koju proizvođač navodi: softver namijenjen dijagnozi, praćenju ili liječenju bolesti jeste medicinsko sredstvo i mora imati kliničke dokaze i ocjenu usaglašenosti. NeuroFocus je namjerno definisan kao alat za praćenje učinka na zadacima i navike fokusa, bez medicinske namjene."),
  B("**Klinički testovi srodni našim zadacima postoje**, ali su drugačiji: standardizovana procedura, kontrolisani uslovi, normativni podaci po uzrastu i obrazovanju, i tumačenje od strane stručnjaka. Primjeri: Stroop test boja i riječi, NIH Toolbox Flanker test, Corsi zadatak sa normama (Kessels i sar. 2000), Wisconsin test razvrstavanja karata (WCST), testovi brzine obrade iz Wechslerovih skala, testovi kontinuirane izvedbe (CPT), Ravenove matrice. Naše vježbe **nisu** ti testovi i njihovi rezultati se ne smiju tumačiti njihovim normama."),
  B("**„Brain training“ i dokazi:** u velikoj online studiji sa 11.430 učesnika šest sedmica treninga poboljšalo je samo vježbane zadatke, bez opšteg poboljšanja kognicije (Owen i sar. 2010). Pregledi literature dolaze do istog zaključka o slabom „dalekom transferu“ (Simons i sar. 2016; Melby-Lervåg, Redick i Hulme 2016). Američka FTC je 2016. kaznila proizvođača aplikacije Lumosity sa 2 miliona dolara zbog nepotkrijepljenih tvrdnji o poboljšanju svakodnevnog funkcionisanja i usporavanju kognitivnog pada."),
  B("**Zato NeuroFocus ne tvrdi** da vježbe poboljšavaju inteligenciju, pamćenje u svakodnevnom životu ili zdravlje mozga. Programi vježbanja su opisani kao struktura za kratku pauzu, a ne kao terapija."),
);

// ---- 5. Šta se analizira i na kojem nivou
add(H1("5. Šta se analizira i na kojem nivou"));
add(H2("5.1 Konstrukti (šta se mjeri)"));
add(P("Biblioteka je organizovana prema modelu izvršnih funkcija (Diamond 2013; Miyake i sar. 2000): **inhibitorna kontrola** (uključujući kontrolu interferencije), **radna memorija** i **kognitivna fleksibilnost**, uz pažnju i brzinu obrade kao pomoćne kategorije."));
add(table([2600, 3600, 3438], [
  ["Oblast u aplikaciji", "Konstrukti", "Vježbe"],
  ["Pažnja i koncentracija", "selektivna pažnja, kontrola interferencije, održana pažnja", "Stroop, Vizuelna pretraga, Održana pažnja (SART)"],
  ["Memorija i radna memorija", "prostorna kratkoročna memorija, ažuriranje radne memorije, pamćenje redosljeda", "Memorijska mreža, N-back, Pamćenje niza"],
  ["Kognitivna kontrola", "inhibicija odgovora, promjena zadatka, interferencija susjeda", "Go/No-Go, Promjena zadatka, Flanker"],
  ["Brzina obrade i fleksibilnost", "brzina perceptivnog poređenja, promjena pravila, indukcija pravila", "Uparivanje simbola, Promjena pravila, Prepoznavanje obrazaca"],
]));
add(H2("5.2 Nivoi analize"));
add(table([2200, 3800, 3638], [
  ["Nivo", "Šta se računa", "Primjer"],
  ["1. Pokušaj (sirovi podatak)", "stimulus, očekivani odgovor, odgovor, tačnost, vrijeme reakcije, ishod, uređaj", "„ŽUTA“ plavom bojom; odgovor plava; tačno; 612 ms"],
  ["2. Sesija (izvedene metrike)", "tačnost, medijan RT, greške po vrsti, metrika vježbe (razlika uslova, raspon, prag, nagib pretrage …)", "Stroop: interferencija 72 ms, tačnost 92 %"],
  ["3. Ista osoba kroz vrijeme", "istorija i trend **samo unutar iste postavke** (vježba + varijanta + težina + opcije + verzija zadatka)", "trend Stroop interferencije na srednjem nivou"],
  ["4. Agregat (administrator)", "brojanje aktivnosti: korisnici, rezultati po danu i vježbi, statusi provjere, fokus sesije; bez normi i bez poređenja ljudi", "699 rezultata u 30 dana, najčešća vježba Stroop"],
]));
add(P("Analiza je na **ponašajnom nivou** (behavioral): mjere se odgovori i vremena. Nema neuralnih mjerenja (EEG, fMRI), nema fizioloških podataka i nema zaključivanja o uzrocima (npr. umor ili pažnja). Statistika je deskriptivna (brojanje, proporcije, medijani, razlike, nagibi), bez inferencijalnih testova, jer za njih treba planirana studija sa stvarnim učesnicima.", { run: { color: MUTED } }));
add(H2("5.3 Zašto se poredi samo „ista postavka“"));
add(P("Svaki rezultat nosi ključ postavke (`configKey`, npr. `stroop|default|intermediate|-`) i verziju zadatka (`taskVersion`). Različite težine i varijante su različiti zadaci; npr. memorijska mreža unazad zahtijeva dodatnu manipulaciju u odnosu na mrežu unaprijed. Miješanjem bi promjena rezultata mogla biti posljedica promjene težine, a ne promjene učinka. Kada se kod zadatka promijeni tako da bi isti seed dao drugačije pokušaje ili rezultat, verzija se povećava, a stari i novi rezultati se ne porede."));

// ---- 6. Klase dokaza i pregled 12 vježbi
add(H1("6. Pregled svih 12 vježbi"));
add(P("Klase dokaza u aplikaciji: **A, utemeljena paradigma** (prati objavljenu proceduru, parametri u rasponima iz literature) · **B, inspirisano paradigmom** (isti konstrukt i logika, sopstveni stimulusi i parametri) · **C, istraživačka zagonetka** (bez direktno validirane paradigme). Nijedna vježba nema klasu „dokazana korist u stvarnom životu“."));
add(table([1650, 2100, 1900, 600, 3388], [
  ["Vježba", "Paradigma i izvor", "Primarna metrika", "Klasa", "Srodni standardizovani test (nije isto)"],
  ["Stroop izazov", "Stroop 1935; MacLeod 1991", "interferencija (ms)", "A", "Stroop test boja i riječi"],
  ["Vizuelna pretraga", "Treisman i Gelade 1980; Wolfe 1994", "nagib RT po broju elemenata", "A", "testovi precrtavanja (cancellation)"],
  ["Održana pažnja", "SART, Robertson i sar. 1997; Mackworth 1948; Rosvold 1956", "stopa grešaka na „3“", "A", "testovi kontinuirane izvedbe (CPT)"],
  ["Memorijska mreža", "Corsi; Kessels i sar. 2000; Berch i sar. 1998", "raspon ili prag", "A (uzorak: B)", "Corsi sa normama; prostorni raspon"],
  ["N-back", "Kirchner 1958; Owen 2005; Kane 2007", "tačnost ili prosječni n", "A", "nema široko normiranu kliničku verziju"],
  ["Pamćenje niza", "analogija sa Corsi rasponom (Kessels 2000)", "raspon ili prag", "B", "raspon cifara (verbalno)"],
  ["Go/No-Go", "Verbruggen i Logan 2008; Wessel 2018", "stopa grešaka na no-go", "A", "dio pojedinih CPT testova"],
  ["Promjena zadatka", "Rogers i Monsell 1995; Meiran 1996", "trošak promjene (ms)", "A", "istraživačka paradigma"],
  ["Flanker", "Eriksen i Eriksen 1974", "efekat susjeda (ms)", "A", "NIH Toolbox Flanker"],
  ["Uparivanje simbola", "brzina obrade, Salthouse 1996", "tačnih u minuti", "B", "testovi brzine obrade (Wechsler)"],
  ["Promjena pravila", "Berg 1948; Miyake 2000", "otkrivena pravila", "B", "Wisconsin test razvrstavanja karata (WCST)"],
  ["Prepoznavanje obrazaca", "porodica pravila, Carpenter i sar. 1990", "tačnost", "C", "Ravenove matrice (nisu implementirane)"],
], { size: 17 }));
add(gap());

// ---- 7. Po vježbama
add(H1("7. Vježbe pojedinačno"));
const ex = [
  ["7.1 Stroop izazov (klasa A)",
    "Imenovanje boje mastila riječi sporije je kada riječ označava drugu boju (Stroop 1935). MacLeod (1991) definiše **interferenciju** (nekongruentno − neutralno) i **olakšanje** (neutralno − kongruentno).",
    "kontrolu interferencije i selektivnu pažnju: koliko čitanje riječi, kao automatizovan proces, ometa traženi odgovor.",
    "medijan tačnih RT po uslovu; interferencija = RT(nekongruentno) − RT(neutralno); tačnost; greške na nekongruentnim; isteklo vrijeme.",
    "efekat je među najrobusnijima u psihologiji na nivou grupe; pouzdanost razlika među pojedincima je dobra, ali ne klinička (ICC ≈ 0,60–0,66; Hedge 2018).",
    "odgovor tasterom umjesto glasa; zavisi od tečnosti čitanja na crnogorskom; ne može fer da se radi kod nekih oblika daltonizma (aplikacija na to upozorava)."],
  ["7.2 Vizuelna pretraga (klasa A)",
    "Teorija integracije svojstava (Treisman i Gelade 1980): meta definisana jednim svojstvom „iskače“, a meta definisana kombinacijom svojstava traži se postepeno, pa RT raste sa brojem elemenata. Guided Search (Wolfe 1994) dopunjuje model.",
    "efikasnost selektivne vizuelne pažnje.",
    "nagib pretrage (ms po elementu) iz linearne regresije tačnih RT na veličinu prikaza; RT za prisutno i odsutno; stopa promašaja.",
    "efekat veličine prikaza je pouzdan na nivou grupe; nagib iz malog broja pokušaja po veličini je bučan.",
    "veličina ekrana mijenja gustinu elemenata; mobilni i računar nisu uporedivi."],
  ["7.3 Održana pažnja – SART (klasa A)",
    "Sustained Attention to Response Task (Robertson i sar. 1997): odgovara se na svaku cifru osim rijetke (3); greške komisije ukazuju na propuste pažnje. Istraživanje budnosti potiče od Mackwortha (1948), a test kontinuirane izvedbe od Rosvolda i sar. (1956).",
    "održanu pažnju i kontrolu odgovora u monotonom zadatku.",
    "stopa grešaka komisije, propusti, medijan i varijabilnost RT, promjena RT kroz četvrtine sesije.",
    "napredni nivo koristi parametre originala (225 cifara, 250 ms + maska 900 ms); kraći nivoi pokazuju manje opadanja.",
    "greške zavise i od strategije brzine i tačnosti, ne samo od pažnje; namjerno nema adaptivnog nivoa, jer bi promjena zadatka uklonila monotoniju koja se mjeri."],
  ["7.4 Memorijska mreža – Corsi (klasa A; varijanta „uzorak“ B)",
    "Corsijev zadatak tapkanja kockica: polja se pale jedno po jedno i ponavljaju istim redom. Kessels i sar. (2000) daju standardizovanu proceduru (dva pokušaja po dužini, prekid kada oba nisu tačna) i ukupni skor; Berch i sar. (1998) razmatraju ponavljanje unaprijed i unazad.",
    "prostornu kratkoročnu memoriju; unazad uz to i manipulaciju sadržajem.",
    "raspon (najduži tačan niz), Kesselsov ukupni skor (raspon × broj tačnih), tačnost po poziciji u nizu; adaptivno: prag = prosječna dužina posljednjih 8 pokušaja (stepenice 1-gore/1-dolje).",
    "procedura prati standard, ali naše vrijednosti nisu normirane i nisu uporedive sa normama Kesselsa i sar.",
    "dodir na malom ekranu dodaje motorni zahtjev; dokazi da je „unazad teže“ su mješoviti."],
  ["7.5 N-back (klasa A)",
    "Kirchner (1958): da li je trenutna stavka ista kao ona n koraka ranije. Najčešći zadatak radne memorije u neuroimidžingu (Owen i sar. 2005).",
    "ažuriranje radne memorije uz održavanje redosljeda.",
    "pogoci, promašaji, lažne uzbune, ispravna odbijanja, tačnost; adaptivno: najveći i prosječni n (pravilo po bloku prema Jaeggi i sar. 2008, citirano samo zbog procedure).",
    "slaba korelacija sa složenim raspon zadacima (Kane 2007) i nedovoljna pouzdanost za razlike među pojedincima (Jaeggi 2010).",
    "nema „mamac“ pokušaja; trening n-backa ne poboljšava inteligenciju (Melby-Lervåg 2016)."],
  ["7.6 Pamćenje niza (klasa B)",
    "Raspon pamćenja redosljeda, po analogiji sa procedurom raspona unaprijed (Kessels 2000), primijenjen na neverbalne simbole.",
    "kratkoročno pamćenje redosljeda.",
    "raspon, ukupni skor, tačnost po poziciji (efekti primarnosti i recentnosti), greške redosljeda nasuprot greškama stavke.",
    "naša adaptacija, bez validacije.",
    "simboli se mogu verbalizovati, što je dio onoga što se mjeri; nije standardizovan test raspona."],
  ["7.7 Go/No-Go (klasa A)",
    "Odgovara se na česte „go“ stimuluse, a uzdržava od rijetkih „no-go“. Verbruggen i Logan (2008) pokazuju da inhibicija dijelom postaje automatska kroz asocijativno učenje; Wessel (2018) pokazuje da odnos go/no-go i vremenski prozor određuju koliko je inhibicija zahtjevna.",
    "inhibiciju odgovora (zaustavljanje spremnog motornog odgovora).",
    "greške komisije i propusti, medijan i standardna devijacija go RT; adaptivno: vjerovatnoća „go“ po bloku od 20 pokušaja (60–90 %).",
    "parametri prema literaturi; poboljšanje dijelom znači učenje baš tog no-go stimulusa, a ne opštu inhibiciju.",
    "varijanta „slova“ (P/R) dodaje zahtjev za razlikovanje stimulusa."],
  ["7.8 Promjena zadatka (klasa A)",
    "Prebacivanje između dva jednostavna zadatka (parnost i veličina cifre) daje **trošak promjene**. Rogers i Monsell (1995) koriste predvidljiv redosljed AABB; Meiran (1996) pokazuje da duže vrijeme pripreme smanjuje trošak. Pregledi: Monsell 2003; Kiesel i sar. 2010.",
    "kognitivnu fleksibilnost i rekonfiguraciju zadatka.",
    "trošak promjene RT (promjena − ponavljanje), trošak u greškama, efekat kongruencije odgovora; prvi pokušaj bloka i pokušaji posle greške isključeni.",
    "trošak promjene je robustan na nivou grupe; kao razlika uslova podložan je istom problemu pouzdanosti kao Stroop i Flanker.",
    "troškovi miješanja (čisti nasuprot miješanim blokovima) se ne mjere."],
  ["7.9 Flanker (klasa A)",
    "Eriksen i Eriksen (1974): identifikacija centralne mete usporena je nekompatibilnim susjedima, i to više što su susjedi bliže. Koristi se verzija sa strelicama.",
    "kontrolu interferencije i fokus prostorne pažnje.",
    "tačnost i medijan RT po uslovu, efekat susjeda = RT(nekongruentno) − RT(kongruentno); adaptivno: razmak susjeda po bloku od 15.",
    "umjerena test–retest pouzdanost efekta (Hedge 2018); efekat je mali (desetine ms), pa je osjetljiv na kašnjenje uređaja.",
    "strelice umjesto slova originala."],
  ["7.10 Uparivanje simbola (klasa B)",
    "Brzina perceptivnog poređenja: da li su dva niza simbola ista. Salthouse (1996) takve zadatke koristi kao indeks brzine obrade.",
    "brzinu obrade informacija.",
    "tačnih odgovora u minuti (60 s), tačnost, medijan RT, greške po vrsti razlike (oblik, boja, redosljed).",
    "naša adaptacija; nije klinički test simbola i ne nosi to ime.",
    "jako zavisi od uređaja za unos (dodir ili tastatura); brzinu i tačnost korisnik sam balansira."],
  ["7.11 Promjena pravila (klasa B, inspirisano WCST-om)",
    "Berg (1948): razvrstavanje karata po pravilu koje se mijenja bez najave posle niza tačnih odgovora; pravilo se otkriva iz povratne informacije. Zadržavanje starog pravila (perseveracija) ukazuje na teškoću promjene seta (Miyake i sar. 2000; Diamond 2013).",
    "promjenu seta i učenje iz povratne informacije.",
    "otkrivena pravila, perseverativne greške, ostale greške, pokušaji do prvog pravila, neuspjeh održavanja seta.",
    "sopstveni stimulusi i bodovanje; nije komercijalni Wisconsin test i ne daje kliničke skorove.",
    "efekat vježbanja je velik kada se nauči da se pravila smjenjuju; u verziji 1 na naprednom nivou metrika „neuspjeh održavanja seta“ je uvijek 0 (kriterijum 5), što je dokumentovano."],
  ["7.12 Prepoznavanje obrazaca (klasa C)",
    "Matrice u kojima redovi i kolone slijede pravila, iz porodice koju Carpenter, Just i Shell (1990) analiziraju u radu o Ravenovim matricama. Zadaci se generišu proceduralno.",
    "indukciju pravila u vizuelnim zadacima (istraživački).",
    "tačnost, broj tačnih, medijan vremena rješavanja, tačnost po broju pravila; adaptivno: dva tačna zaredom → više pravila.",
    "**nema dokaza o valjanosti**; nije test inteligencije i rezultat se nikad ne opisuje kao sposobnost rezonovanja.",
    "distraktori se od odgovora razlikuju u jednom svojstvu, pa strategija „najčešće vrijednosti“ ponekad nađe odgovor bez rezonovanja."],
];
for (const [title, basis, measures, outcomes, evidence, limits] of ex) {
  add(H2(title), table([2100, 7538], [
    ["Osnova", basis],
    ["Šta mjeri", measures],
    ["Kako se računa", outcomes],
    ["Vjerodostojnost", evidence],
    ["Ograničenja", limits],
  ], { header: false, size: 18 }), gap());
}

// ---- 8. Šta bi trebalo za validaciju
add(H1("8. Šta bi bilo potrebno za naučnu validaciju"));
add(P("Sljedeći koraci nisu urađeni; oni bi bili predmet posebne studije sa etičkim odobrenjem i informisanim pristankom učesnika:"));
add(
  N("**Test–retest studija:** isti učesnici rade iste postavke dva puta u razmaku od nekoliko dana; računa se ICC za svaku primarnu metriku."),
  N("**Konvergentna valjanost:** poređenje sa standardizovanim testovima istog konstrukta (npr. Corsi sa normama, NIH Toolbox Flanker), koje primjenjuje stručno lice."),
  N("**Kontrola uređaja:** isti učesnici na računaru i telefonu, da bi se procijenio uticaj uređaja na RT."),
  N("**Opis uzorka** (uzrast, obrazovanje, uređaj) prije bilo kakvog poređenja sa populacijom; normiranje tek uz dovoljno velik i reprezentativan uzorak."),
  N("**Preregistracija** hipoteza i načina analize, da se izbjegne naknadno traženje efekata."),
);
add(P("Aplikacija je za to već tehnički spremna: verzionisan pristanak za istraživanje, izvoz samo uz važeći pristanak i pod pseudonimom, podaci na nivou pokušaja i verzije zadataka."));

// ---- 9. Formulacije za izvještaj
add(H1("9. Predložene formulacije za izvještaj i odbranu"));
add(
  B("„Zadaci su preuzeti ili izvedeni iz objavljenih paradigmi eksperimentalne kognitivne psihologije; svaka vježba ima navedenu literaturu i klasu dokaza.“"),
  B("„Aplikacija mjeri učinak na zadacima na nivou ponašanja i poredi ga samo sa ranijim rezultatima iste osobe na istoj postavci.“"),
  B("„Server nezavisno ponovo računa rezultate svih 12 vježbi; računska tačnost je provjerena automatskim testovima.“"),
  B("„Psihometrijska pouzdanost i valjanost naše implementacije nisu utvrđene; za originalne paradigme literatura pokazuje robusne grupne efekte, ali umjerenu pouzdanost individualnih razlika.“"),
  B("„NeuroFocus nije medicinsko sredstvo i ne postavlja dijagnozu; ne tvrdimo da vježbe poboljšavaju kognitivne sposobnosti van vježbanih zadataka.“"),
);
add(P("Izbjegavati: „mjeri inteligenciju“, „poboljšava mozak“, „dijagnostikuje“, „ocjena pažnje“, „klinički validiran“, „naučno dokazano poboljšanje“.", { run: { color: MUTED } }));

// ---- 10. Literatura
add(H1("10. Literatura"));
add(P("Reference iz `docs/research-framework.md` (DOI provjeren u Crossref-u 1. 11. 2026) i, označene zvjezdicom (*), izvori provjereni za ovaj dokument (novembar 2026).", { run: { color: MUTED, size: 20 } }));
const refs = [
  "Anwyl-Irvine, A., Dalmaijer, E. S., Hodges, N., & Evershed, J. K. (2021). Realistic precision and accuracy of online experiment platforms, web browsers, and devices. Behavior Research Methods, 53, 1407–1425. https://doi.org/10.3758/s13428-020-01501-5",
  "Berch, D. B., Krikorian, R., & Huha, E. M. (1998). The Corsi block-tapping task: Methodological and theoretical considerations. Brain and Cognition, 38(3), 317–338. https://doi.org/10.1006/brcg.1998.1039",
  "Berg, E. A. (1948). A simple objective technique for measuring flexibility in thinking. Journal of General Psychology, 39(1), 15–22. https://doi.org/10.1080/00221309.1948.9918159",
  "Bridges, D., et al. (2020). The timing mega-study: Comparing a range of experiment generators, both lab-based and online. PeerJ, 8, e9414. https://doi.org/10.7717/peerj.9414",
  "Carpenter, P. A., Just, M. A., & Shell, P. (1990). What one intelligence test measures. Psychological Review, 97(3), 404–431. https://doi.org/10.1037/0033-295X.97.3.404",
  "Diamond, A. (2013). Executive functions. Annual Review of Psychology, 64, 135–168. https://doi.org/10.1146/annurev-psych-113011-143750",
  "Eriksen, B. A., & Eriksen, C. W. (1974). Effects of noise letters upon the identification of a target letter in a nonsearch task. Perception & Psychophysics, 16(1), 143–149. https://doi.org/10.3758/BF03203267",
  "* Evropska komisija, MDCG 2019-11: Guidance on qualification and classification of software in Regulation (EU) 2017/745 – MDR and Regulation (EU) 2017/746 – IVDR (rev. 1, jun 2025). https://health.ec.europa.eu",
  "* Federal Trade Commission (2016, januar). Lumosity to pay $2 million to settle FTC deceptive advertising charges for its “brain training” program [saopštenje za javnost]. https://www.ftc.gov/news-events/press-releases/2016/01/lumosity-pay-2-million-settle-ftc-deceptive-advertising-charges",
  "* Germine, L., Nakayama, K., Duchaine, B. C., Chabris, C. F., Chatterjee, G., & Wilmer, J. B. (2012). Is the Web as good as the lab? Comparable performance from Web and lab in cognitive/perceptual experiments. Psychonomic Bulletin & Review, 19(5), 847–857. https://doi.org/10.3758/s13423-012-0296-9",
  "* Hedge, C., Powell, G., & Sumner, P. (2018). The reliability paradox: Why robust cognitive tasks do not produce reliable individual differences. Behavior Research Methods, 50(3), 1166–1186. https://doi.org/10.3758/s13428-017-0935-1",
  "Jaeggi, S. M., Buschkuehl, M., Jonides, J., & Perrig, W. J. (2008). Improving fluid intelligence with training on working memory. PNAS, 105(19), 6829–6833. https://doi.org/10.1073/pnas.0801268105 (citirano samo zbog procedure)",
  "* Jaeggi, S. M., Buschkuehl, M., Perrig, W. J., & Meier, B. (2010). The concurrent validity of the N-back task as a working memory measure. Memory, 18(4), 394–412. https://doi.org/10.1080/09658211003702171",
  "Kane, M. J., Conway, A. R. A., Miura, T. K., & Colflesh, G. J. H. (2007). Working memory, attention control, and the n-back task: A question of construct validity. JEP: Learning, Memory, and Cognition, 33(3), 615–622. https://doi.org/10.1037/0278-7393.33.3.615",
  "Kessels, R. P. C., van Zandvoort, M. J. E., Postma, A., Kappelle, L. J., & de Haan, E. H. F. (2000). The Corsi block-tapping task: Standardization and normative data. Applied Neuropsychology, 7(4), 252–258. https://doi.org/10.1207/S15324826AN0704_8",
  "Kiesel, A., et al. (2010). Control and interference in task switching – A review. Psychological Bulletin, 136(5), 849–874. https://doi.org/10.1037/a0019842",
  "Kirchner, W. K. (1958). Age differences in short-term retention of rapidly changing information. Journal of Experimental Psychology, 55(4), 352–358. https://doi.org/10.1037/h0043688",
  "MacLeod, C. M. (1991). Half a century of research on the Stroop effect. Psychological Bulletin, 109(2), 163–203. https://doi.org/10.1037/0033-2909.109.2.163",
  "Mackworth, N. H. (1948). The breakdown of vigilance during prolonged visual search. Quarterly Journal of Experimental Psychology, 1(1), 6–21. https://doi.org/10.1080/17470214808416738",
  "Meiran, N. (1996). Reconfiguration of processing mode prior to task performance. JEP: Learning, Memory, and Cognition, 22(6), 1423–1442. https://doi.org/10.1037/0278-7393.22.6.1423",
  "Melby-Lervåg, M., Redick, T. S., & Hulme, C. (2016). Working memory training does not improve performance on measures of intelligence or other measures of “far transfer”. Perspectives on Psychological Science, 11(4), 512–534. https://doi.org/10.1177/1745691616635612",
  "Miyake, A., et al. (2000). The unity and diversity of executive functions and their contributions to complex “frontal lobe” tasks. Cognitive Psychology, 41(1), 49–100. https://doi.org/10.1006/cogp.1999.0734",
  "Monsell, S. (2003). Task switching. Trends in Cognitive Sciences, 7(3), 134–140. https://doi.org/10.1016/S1364-6613(03)00028-7",
  "* Owen, A. M., Hampshire, A., Grahn, J. A., et al. (2010). Putting brain training to the test. Nature, 465, 775–778. https://doi.org/10.1038/nature09042",
  "Owen, A. M., McMillan, K. M., Laird, A. R., & Bullmore, E. (2005). N-back working memory paradigm: A meta-analysis of normative functional neuroimaging studies. Human Brain Mapping, 25(1), 46–59. https://doi.org/10.1002/hbm.20131",
  "Ratcliff, R. (1993). Methods for dealing with reaction time outliers. Psychological Bulletin, 114(3), 510–532. https://doi.org/10.1037/0033-2909.114.3.510",
  "* Regulation (EU) 2017/745 of the European Parliament and of the Council of 5 April 2017 on medical devices (MDR). Official Journal of the EU, L 117. https://eur-lex.europa.eu/eli/reg/2017/745/oj",
  "Robertson, I. H., Manly, T., Andrade, J., Baddeley, B. T., & Yiend, J. (1997). ‘Oops!’: Performance correlates of everyday attentional failures in traumatic brain injured and normal subjects. Neuropsychologia, 35(6), 747–758. https://doi.org/10.1016/S0028-3932(97)00015-8",
  "Rogers, R. D., & Monsell, S. (1995). Costs of a predictable switch between simple cognitive tasks. JEP: General, 124(2), 207–231. https://doi.org/10.1037/0096-3445.124.2.207",
  "Rosvold, H. E., Mirsky, A. F., Sarason, I., Bransome, E. D., & Beck, L. H. (1956). A continuous performance test of brain damage. Journal of Consulting Psychology, 20(5), 343–350. https://doi.org/10.1037/h0043220",
  "Salthouse, T. A. (1996). The processing-speed theory of adult age differences in cognition. Psychological Review, 103(3), 403–428. https://doi.org/10.1037/0033-295X.103.3.403",
  "Simons, D. J., Boot, W. R., Charness, N., et al. (2016). Do “brain-training” programs work? Psychological Science in the Public Interest, 17(3), 103–186. https://doi.org/10.1177/1529100616661983",
  "Stroop, J. R. (1935). Studies of interference in serial verbal reactions. Journal of Experimental Psychology, 18(6), 643–662. https://doi.org/10.1037/h0054651",
  "Treisman, A. M., & Gelade, G. (1980). A feature-integration theory of attention. Cognitive Psychology, 12(1), 97–136. https://doi.org/10.1016/0010-0285(80)90005-5",
  "Verbruggen, F., & Logan, G. D. (2008). Automatic and controlled response inhibition: Associative learning in the go/no-go and stop-signal paradigms. JEP: General, 137(4), 649–672. https://doi.org/10.1037/a0013170",
  "Wessel, J. R. (2018). Prepotent motor activity and inhibitory control demands in different variants of the go/no-go paradigm. Psychophysiology, 55(3), e12871. https://doi.org/10.1111/psyp.12871",
  "Wolfe, J. M. (1994). Guided Search 2.0: A revised model of visual search. Psychonomic Bulletin & Review, 1(2), 202–238. https://doi.org/10.3758/BF03200774",
];
for (const r of refs) {
  const m = r.match(/(https?:\/\/\S+)$/);
  const text = m ? r.slice(0, m.index) : r;
  add(new Paragraph({
    spacing: { after: 80, line: 264 }, indent: { left: 360, hanging: 360 },
    children: [new TextRun({ text, size: 19 }), ...(m ? [new ExternalHyperlink({ link: m[1], children: [new TextRun({ text: m[1], style: "Hyperlink", size: 19 })] })] : [])],
  }));
}

const heading = (id, name, size, before, after, color = "151A2D") => ({
  id, name, basedOn: "Normal", next: "Normal", quickFormat: true,
  run: { font: "Arial", size, bold: true, color },
  paragraph: { spacing: { before, after }, keepNext: true, outlineLevel: id === "Heading1" ? 0 : id === "Heading2" ? 1 : 2 },
});
const doc = new Document({
  creator: "Marko Šćepanović, Kristan Krivaćević",
  title: "NeuroFocus – naučna osnova zadataka",
  styles: {
    default: { document: { run: { font: "Arial", size: 21 } } },
    paragraphStyles: [
      { id: "Title", name: "Title", basedOn: "Normal", next: "Normal", run: { font: "Arial", size: 40, bold: true, color: "151A2D" }, paragraph: { spacing: { before: 0, after: 120 }, keepNext: true } },
      heading("Heading1", "Heading 1", 30, 360, 140, "151A2D"),
      heading("Heading2", "Heading 2", 24, 240, 100, BLUE),
      heading("Heading3", "Heading 3", 22, 200, 80),
    ],
  },
  numbering: {
    config: [
      { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] },
      { reference: "numbers", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] },
    ],
  },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "NeuroFocus · naučna osnova zadataka · ", color: MUTED, size: 17 }), new TextRun({ children: [PageNumber.CURRENT], color: MUTED, size: 17 })] })] }) },
    children,
  }],
});
Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(OUT, buf); console.log("wrote", OUT); });
