// Builds NeuroFocus_Prezentacija.pptx from content.json (narration = speaker notes) and real screenshots.
//   PPTXGENJS=<dir>/node_modules/pptxgenjs APPLY_THEME=<pptx skill>/scripts/apply_theme.js IMG_DIR=<resized jpgs> node build-deck.js
// Theme fonts are Arial (renders the same everywhere). For the app's own typefaces, install
// Bricolage Grotesque and Onest and change the theme fonts in PowerPoint (Design → Variants → Fonts).
const path = require("path");
const pptxgen = require(process.env.PPTXGENJS || "pptxgenjs");
const { applyTheme } = require(process.env.APPLY_THEME);
const content = require("./content.json");

const OUT = path.resolve(__dirname, "../NeuroFocus_Prezentacija.pptx");
const IMG = process.env.IMG_DIR;
const img = (n) => path.join(IMG, `${n}.jpg`);

// "Laboratorija" palette from src/app/globals.css
const THEME = {
  name: "NeuroFocus Laboratorija",
  headFontFace: "Arial",
  bodyFontFace: "Arial",
  colors: {
    dk1: "151A2D", lt1: "FFFFFF", dk2: "525B73", lt2: "F6F7FB",
    accent1: "2F5BEA", accent2: "F6B826", accent3: "7B4FE0", accent4: "E8503F", accent5: "14A37F", accent6: "8A93A8",
    hlink: "2F5BEA", folHlink: "2448C7",
  },
};
const HEX = { ink: "151A2D", muted: "525B73", line: "E2E6EF", accent: "2F5BEA", accentSoft: "E8EEFF", bg: "F6F7FB",
  att: "8A5F00", attSoft: "FFF5D9", mem: "6339C6", memSoft: "F0EAFF", ctl: "C23A2B", ctlSoft: "FFECE8", spd: "0B7A5E", spdSoft: "E1F6EF" };

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 × 7.5 in
pres.title = "NeuroFocus – Sistem za praćenje i analizu rezultata kognitivnih zadataka";
pres.author = content.team.join(", ");
pres.subject = "Savremene tehnologije – odbrana projekta";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;

pres.defineSlideMaster({
  title: "NF_CONTENT",
  background: { color: HEX.bg },
  objects: [
    { placeholder: { options: { name: "topic", type: "body", x: 0.6, y: 0.32, w: 8, h: 0.32, fontSize: 12, bold: true, color: C.accent1, margin: 0, valign: "middle" }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.66, w: 12.1, h: 0.72, fontSize: 32, bold: true, color: C.text1, margin: 0, valign: "middle", align: "left" }, text: "" } },
    { text: { text: "NeuroFocus · Savremene tehnologije · Šćepanović, Krivaćević", options: { x: 0.6, y: 7.05, w: 8, h: 0.28, fontSize: 9, color: C.text2, margin: 0 } } },
  ],
  slideNumber: { x: 12.23, y: 7.05, w: 0.5, h: 0.28, fontSize: 9, color: HEX.muted, align: "right", margin: 0 },
});

pres.defineSlideMaster({
  title: "NF_HERO",
  background: { color: HEX.bg },
  objects: [
    { placeholder: { options: { name: "topic", type: "body", x: 0.6, y: 0.32, w: 8, h: 0.32, fontSize: 12, bold: true, color: C.accent1, margin: 0, valign: "middle" }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.95, w: 6, h: 0.95, fontSize: 50, bold: true, color: C.text1, margin: 0, valign: "middle", align: "left" }, text: "" } },
    { text: { text: "NeuroFocus · Savremene tehnologije · Šćepanović, Krivaćević", options: { x: 0.6, y: 7.05, w: 8, h: 0.28, fontSize: 9, color: C.text2, margin: 0 } } },
  ],
  slideNumber: { x: 12.23, y: 7.05, w: 0.5, h: 0.28, fontSize: 9, color: HEX.muted, align: "right", margin: 0 },
});

const shadow = () => ({ type: "outer", color: "1E2A4A", opacity: 0.1, blur: 10, offset: 2, angle: 90 });
const card = (s, x, y, w, h, fill = "FFFFFF", name = "card") =>
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.14, fill: { color: fill }, line: { color: HEX.line, width: 0.75 }, shadow: shadow(), objectName: name });
const text = (s, t, o) => s.addText(t, { isTextBox: true, margin: 0, color: HEX.ink, fontSize: 14, valign: "top", ...o });
/** Screenshot in a white rounded frame (the deck's visual motif). */
function shot(s, name, x, y, w, caption) {
  const h = w / 1.6;
  card(s, x - 0.08, y - 0.08, w + 0.16, h + 0.16, "FFFFFF", `frame ${name}`);
  s.addImage({ path: img(name), x, y, w, h, altText: caption ?? name, objectName: name });
  if (caption) text(s, caption, { x, y: y + h + 0.14, w, h: 0.28, fontSize: 11, color: HEX.muted });
}
const pill = (s, t, x, y, w, fill, color) => {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 0.36, rectRadius: 0.18, fill: { color: fill }, line: { type: "none" }, objectName: `pill ${t}` });
  text(s, t, { x: x + 0.14, y, w: w - 0.28, h: 0.36, fontSize: 11, bold: true, color, valign: "middle" });
};
const dot = (s, n, x, y, fill) => {
  s.addShape(pres.shapes.OVAL, { x, y, w: 0.36, h: 0.36, fill: { color: fill }, line: { type: "none" }, objectName: `step ${n}` });
  text(s, String(n), { x, y, w: 0.36, h: 0.36, fontSize: 12, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
};
const notes = (s, n) => {
  const sl = content.slides.find((x) => x.n === n);
  s.addNotes(`${sl.speaker} (${sl.start}–${sl.end})\n\n${sl.text}\n\nNa ekranu: ${sl.visual}\nPrelaz: ${sl.transition}`);
};
let currentSection = "Odbrana";
const slide = (n, section, masterName = "NF_CONTENT") => {
  if (section) {
    pres.addSection({ title: section });
    currentSection = section;
  }
  const s = pres.addSlide({ masterName, sectionTitle: currentSection });
  const sl = content.slides.find((x) => x.n === n);
  s.addText(sl.topic, { placeholder: "topic" });
  return s;
};

// ---------- 1 · Načelna ideja ----------
{
  const s = slide(1, "Odbrana", "NF_HERO");
  s.addText("NeuroFocus", { placeholder: "title" });
  text(s, content.subtitle, { x: 0.6, y: 1.92, w: 5.7, h: 0.7, fontSize: 18, color: HEX.muted });
  text(s, [
    { text: "Kratke vježbe iz kognitivne psihologije bilježe svaki odgovor i vrijeme reakcije, a korisnik vidi kako se njegovi rezultati mijenjaju kroz vrijeme.", options: { breakLine: true } },
    { text: " ", options: { breakLine: true, fontSize: 6 } },
    { text: "Server nezavisno provjerava rezultate, a administrator prati agregiranu aktivnost. Nije medicinski alat i ne postavlja dijagnoze." },
  ], { x: 0.6, y: 2.85, w: 5.6, h: 1.75, fontSize: 15 });
  pill(s, "Pažnja i koncentracija", 0.6, 4.85, 2.7, HEX.attSoft, HEX.att);
  pill(s, "Memorija i radna memorija", 3.45, 4.85, 2.85, HEX.memSoft, HEX.mem);
  pill(s, "Kognitivna kontrola", 0.6, 5.33, 2.7, HEX.ctlSoft, HEX.ctl);
  pill(s, "Brzina obrade i fleksibilnost", 3.45, 5.33, 2.85, HEX.spdSoft, HEX.spd);
  text(s, content.team.join("  ·  "), { x: 0.6, y: 6.15, w: 5.8, h: 0.32, fontSize: 14, bold: true });
  text(s, "Savremene tehnologije · 2026", { x: 0.6, y: 6.48, w: 5.8, h: 0.28, fontSize: 12, color: HEX.muted });
  shot(s, "04-kontrolna-tabla", 6.75, 1.5, 5.95, "Stvarna aplikacija · sintetički demo nalog „Demo 01“");
  notes(s, 1);
}

// ---------- 2 · Izvori i tipovi podataka ----------
{
  const s = slide(2, "Podaci i obrada");
  s.addText("Podatke stvara korisnik dok vježba", { placeholder: "title" });
  const cols = [
    { h: "Generiše aplikacija", sub: "zadatak, ne podatak o korisniku", fill: HEX.accentSoft, ink: HEX.accent,
      items: ["Stimulus i parametri težine", "Očekivani (tačan) odgovor", "Varijanta, seed i oznaka postavke (configKey)"] },
    { h: "Bilježi korisnik", sub: "primarni podaci, po svakom pokušaju", fill: HEX.spdSoft, ink: HEX.spd,
      items: ["Odgovor: taster ili dodir", "Vrijeme reakcije (performance.now)", "Tačno, netačno ili bez odgovora", "Sesije fokusa, ometanja i porivi"] },
    { h: "Računa sistem", sub: "izvedeni i agregirani podaci", fill: HEX.memSoft, ink: HEX.mem,
      items: ["Tačnost i medijan vremena reakcije", "Metrika vježbe (npr. interferencija)", "Agregati po danu, vježbi i korisniku"] },
  ];
  cols.forEach((c, i) => {
    const x = 0.6 + i * 4.12;
    card(s, x, 1.62, 3.88, 2.38, "FFFFFF", c.h);
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x + 0.22, y: 1.84, w: 0.42, h: 0.42, rectRadius: 0.1, fill: { color: c.fill }, line: { type: "none" }, objectName: `icon ${c.h}` });
    text(s, String(i + 1), { x: x + 0.22, y: 1.84, w: 0.42, h: 0.42, fontSize: 14, bold: true, color: c.ink, align: "center", valign: "middle" });
    text(s, c.h, { x: x + 0.78, y: 1.8, w: 2.95, h: 0.3, fontSize: 16, bold: true });
    text(s, c.sub, { x: x + 0.78, y: 2.1, w: 2.95, h: 0.26, fontSize: 11, color: HEX.muted });
    text(s, c.items.map((t, k) => ({ text: t, options: { bullet: { indent: 14 }, breakLine: k < c.items.length - 1 } })),
      { x: x + 0.22, y: 2.55, w: 3.5, h: 1.6, fontSize: 13, paraSpaceAfter: 5 });
  });
  // Data flow
  const flow = [
    ["Korisnik", "tastatura · dodir"],
    ["Next.js u pregledaču", "zadatak · vrijeme reakcije · lokalni red"],
    ["REST API /api/v1", "JSON · sesijski kolačić + CSRF"],
    ["Django", "validacija · nezavisno bodovanje"],
    ["PostgreSQL", "rezultati · pokušaji · sesije"],
  ];
  const bw = 2.18, gap = 0.3;
  flow.forEach(([h, sub], i) => {
    const x = 0.6 + i * (bw + gap);
    card(s, x, 4.35, bw, 1.1, i === 0 ? HEX.accentSoft : "FFFFFF", `flow ${h}`);
    text(s, h, { x: x + 0.14, y: 4.47, w: bw - 0.28, h: 0.32, fontSize: 13, bold: true, align: "center" });
    text(s, sub, { x: x + 0.12, y: 4.82, w: bw - 0.24, h: 0.52, fontSize: 11, color: HEX.muted, align: "center" });
    if (i < flow.length - 1)
      s.addShape(pres.shapes.LINE, { x: x + bw + 0.04, y: 4.9, w: gap - 0.08, h: 0, line: { color: HEX.accent, width: 2, endArrowType: "triangle" }, objectName: `arrow ${i}` });
  });
  text(s, [
    { text: "Kada: ", options: { bold: true } },
    { text: "zapis nastaje kada se vježba ili sesija fokusa završi i odmah se šalje; bez interneta čeka u redu (IndexedDB) i šalje se automatski. ", options: {} },
    { text: "Bez spoljnog skupa podataka i bez AI modela.", options: { bold: true } },
  ], { x: 0.6, y: 5.75, w: 12.1, h: 0.66, fontSize: 14, color: HEX.ink });
  notes(s, 2);
}

// ---------- 3 · Metodologija obrade ----------
{
  const s = slide(3);
  s.addText("Od odgovora do provjerenog rezultata", { placeholder: "title" });
  const FE = HEX.accent, BE = "14A37F", UI = "7B4FE0";
  const steps = [
    ["Generisanje zadatka", "stimulus, težina, varijanta", FE],
    ["Odgovor i vrijeme reakcije", "svaki pokušaj posebno", FE],
    ["Početni rezultat u pregledaču", "korisnik ga vidi odmah", FE],
    ["Slanje kroz REST API", "sesija + svi pokušaji, JSON", FE],
    ["Validacija i nezavisno bodovanje", "Django ponovo računa metrike", BE],
    ["Čuvanje u PostgreSQL-u", "rezultat i pokušaji kao redovi", BE],
    ["Agregacija istorije", "Django (Python) na zahtjev", BE],
    ["Prikaz", "korisnička tabla i Django Unfold", UI],
  ];
  card(s, 0.6, 1.62, 7.45, 4.1, "FFFFFF", "pipeline");
  steps.forEach(([h, sub, color], i) => {
    const col = Math.floor(i / 4), row = i % 4;
    const x = 0.85 + col * 3.6, y = 1.85 + row * 0.95;
    dot(s, i + 1, x, y + 0.04, color);
    text(s, h, { x: x + 0.5, y, w: 3.0, h: 0.3, fontSize: 13, bold: true });
    text(s, sub, { x: x + 0.5, y: y + 0.32, w: 3.0, h: 0.28, fontSize: 11, color: HEX.muted });
  });
  // Metrics
  card(s, 8.3, 1.62, 4.43, 2.92, "FFFFFF", "metrics");
  text(s, "Ključne metrike", { x: 8.52, y: 1.8, w: 4, h: 0.32, fontSize: 16, bold: true });
  const m = [
    ["Tačnost", " = tačni ÷ bodovani pokušaji"],
    ["Medijan vremena reakcije", ": tačni odgovori, bez preuranjenih (< 150 ms)"],
    ["Greške i propušteni odgovori", ""],
    ["Metrika vježbe", ": npr. Stroop interferencija, raspon pamćenja"],
    ["Poređenje", " samo unutar iste vježbe, težine i verzije zadatka"],
  ];
  text(s, m.map(([b, r], k) => [{ text: b, options: { bold: true, bullet: { indent: 14 } } }, { text: r, options: { breakLine: k < m.length - 1 } }]).flat(),
    { x: 8.52, y: 2.22, w: 4.05, h: 2.25, fontSize: 12, paraSpaceAfter: 4 });
  card(s, 8.3, 4.72, 4.43, 1.0, HEX.spdSoft, "server scoring");
  text(s, "12 / 12", { x: 8.52, y: 4.8, w: 1.45, h: 0.8, fontSize: 30, bold: true, color: HEX.spd, valign: "middle" });
  text(s, "vježbi ima nezavisno bodovanje na serveru; neslaganje se označi, ne briše", { x: 9.95, y: 4.82, w: 2.65, h: 0.8, fontSize: 11.5, color: HEX.ink, valign: "middle" });
  // Architecture strip
  const arch = [["Next.js 16 · React 19 · TypeScript", FE], ["Django 6 · REST Framework", BE], ["PostgreSQL 18", BE], ["Django Unfold (administracija)", UI]];
  const aw = 2.85;
  arch.forEach(([t, color], i) => {
    const x = 0.6 + i * (aw + 0.233);
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 6.0, w: aw, h: 0.55, rectRadius: 0.12, fill: { color: "FFFFFF" }, line: { color, width: 1.5 }, objectName: `arch ${t}` });
    text(s, t, { x: x + 0.1, y: 6.0, w: aw - 0.2, h: 0.55, fontSize: 11.5, bold: true, align: "center", valign: "middle", color: HEX.ink });
    if (i < arch.length - 1)
      s.addShape(pres.shapes.LINE, { x: x + aw + 0.03, y: 6.275, w: 0.173, h: 0, line: { color: HEX.muted, width: 1.5, endArrowType: "triangle" }, objectName: `arch arrow ${i}` });
  });
  notes(s, 3);
}

// ---------- 4 · Korisnički zahtjevi ----------
{
  const s = slide(4, "Zahtjevi i demonstracija");
  s.addText("Funkcionalni i nefunkcionalni zahtjevi", { placeholder: "title" });
  const fn = ["Registracija, prijava i promjena lozinke", "12 kognitivnih vježbi u 4 oblasti", "Više težina i varijanti, probni krug", "Bilježenje svakog pokušaja", "Automatsko bodovanje i provjera na serveru",
    "Istorija rezultata i analitika napretka", "Duboki fokus i Digitalni balans", "Administratorska tabla (Django Unfold)"];
  const nf = [["Integritet podataka", "validacija svakog pokušaja"], ["Sigurna prijava", "HttpOnly sesija + CSRF"], ["Izolacija korisnika", "svaki upit filtriran po nalogu"],
    ["Pouzdanost", "rad bez interneta, slanje bez duplikata"], ["Prilagodljiv interfejs", "telefon i računar"], ["Pristupačnost", "tastatura, fokus, uzorci umjesto boja"],
    ["Trajno čuvanje", "PostgreSQL, rezervne kopije"], ["Performanse", "lagano učitavanje, agregacija u bazi"], ["Održivost", "odvojen frontend i backend, API šema"],
    ["Automatsko testiranje", "backend, frontend i pregledač"]];
  const check = (x, y, color) => {
    s.addShape(pres.shapes.OVAL, { x, y, w: 0.26, h: 0.26, fill: { color }, line: { type: "none" }, objectName: "check" });
    text(s, "✓", { x, y, w: 0.26, h: 0.26, fontSize: 10, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
  };
  card(s, 0.6, 1.62, 5.55, 4.55, "FFFFFF", "functional");
  text(s, "Funkcionalni", { x: 0.85, y: 1.8, w: 3, h: 0.34, fontSize: 18, bold: true });
  pill(s, "implementirano", 4.35, 1.8, 1.6, HEX.spdSoft, HEX.spd);
  fn.forEach((t, i) => { const y = 2.35 + i * 0.465; check(0.85, y + 0.03, "14A37F"); text(s, t, { x: 1.25, y, w: 4.75, h: 0.32, fontSize: 13, valign: "middle" }); });
  card(s, 6.38, 1.62, 6.35, 4.55, "FFFFFF", "nonfunctional");
  text(s, "Nefunkcionalni", { x: 6.63, y: 1.8, w: 3, h: 0.34, fontSize: 18, bold: true });
  pill(s, "implementirano", 10.93, 1.8, 1.6, HEX.spdSoft, HEX.spd);
  nf.forEach(([b, r], i) => {
    const col = Math.floor(i / 5), row = i % 5;
    const x = 6.63 + col * 3.05, y = 2.35 + row * 0.74;
    check(x, y + 0.03, HEX.accent);
    text(s, b, { x: x + 0.38, y, w: 2.6, h: 0.3, fontSize: 13, bold: true });
    text(s, r, { x: x + 0.38, y: y + 0.3, w: 2.6, h: 0.28, fontSize: 10.5, color: HEX.muted });
  });
  text(s, "Planirano:", { x: 0.6, y: 6.37, w: 1.2, h: 0.36, fontSize: 12, bold: true, valign: "middle" });
  pill(s, "Pilot sa stvarnim volonterima", 1.8, 6.37, 3.1, HEX.attSoft, HEX.att);
  pill(s, "Produkcioni server (HTTPS)", 5.05, 6.37, 2.85, HEX.attSoft, HEX.att);
  pill(s, "Nove verzije zadataka", 8.05, 6.37, 2.4, HEX.attSoft, HEX.att);
  notes(s, 4);
}

// ---------- 5 · Nacrt finalne ideje ----------
{
  const s = slide(5);
  s.addText("Aplikacija u radu", { placeholder: "title" });
  const grid = [
    ["04c-kontrolna-tabla-napredak", "Korisnik: kontrolna tabla i napredak"],
    ["09-vjezba-u-toku-stroop", "Vježba u toku: Stroop izazov"],
    ["11-rezultat-vjezbe", "Rezultat, provjeren na serveru"],
    ["13d-trend-iste-postavke", "Napredak: trend na istoj postavci"],
    ["16-admin-pregled", "Administrator: pregled aktivnosti"],
    ["19b-admin-probe-rezultata", "Administrator: svi pokušaji rezultata"],
  ];
  const w = 3.55;
  grid.forEach(([n, cap], i) => shot(s, n, 0.83 + (i % 3) * 4.06, 1.62 + Math.floor(i / 3) * 2.74, w, cap));
  text(s, "Snimci iz stvarne aplikacije · podaci su SINTETIČKI: 50 simuliranih naloga",
    { x: 6.2, y: 0.32, w: 6.53, h: 0.32, fontSize: 11, italic: true, color: HEX.muted, align: "right", valign: "middle" });
  notes(s, 5);
}

// ---------- 6 · Status ----------
{
  const s = slide(6, "Zaključak");
  s.addText("Gdje je projekat danas", { placeholder: "title" });
  const stats = [
    ["12", "vježbi sa nezavisnim bodovanjem na serveru", HEX.accent],
    ["699 / 699", "rezultata demo skupa provjereno na serveru", HEX.spd],
    [process.env.TEST_TOTAL ?? "1.266", "automatskih testova (backend, frontend, pregledač)", HEX.mem],
    ["50", "simuliranih naloga za demonstraciju", HEX.att],
  ];
  stats.forEach(([v, l, color], i) => {
    const x = 0.6 + i * 3.08;
    card(s, x, 1.62, 2.88, 1.95, "FFFFFF", `stat ${l}`);
    text(s, v, { x: x + 0.22, y: 1.8, w: 2.5, h: 0.85, fontSize: 36, bold: true, color, valign: "middle" });
    text(s, l, { x: x + 0.22, y: 2.68, w: 2.48, h: 0.75, fontSize: 12.5, color: HEX.muted });
  });
  card(s, 0.6, 3.85, 6.0, 2.6, "FFFFFF", "done");
  text(s, "Urađeno", { x: 0.85, y: 4.02, w: 5, h: 0.34, fontSize: 18, bold: true });
  const done = ["Full-stack aplikacija: Next.js, Django, PostgreSQL", "Bilježenje pokušaja i vremena reakcije", "Analitika za korisnika i administratora", "Rad bez interneta i sigurna sinhronizacija", "Verzionisani pristanak za istraživanje"];
  text(s, done.map((t, k) => ({ text: t, options: { bullet: { indent: 14 }, breakLine: k < done.length - 1 } })), { x: 0.85, y: 4.48, w: 5.6, h: 1.9, fontSize: 13, paraSpaceAfter: 4 });
  card(s, 6.83, 3.85, 5.9, 2.6, HEX.accentSoft, "next");
  text(s, "Sljedeći korak", { x: 7.08, y: 4.02, w: 5, h: 0.34, fontSize: 18, bold: true, color: HEX.accent });
  text(s, "Mali pilot sa stvarnim volonterima, uz njihov izričit pristanak.", { x: 7.08, y: 4.48, w: 5.4, h: 0.6, fontSize: 14 });
  text(s, "Ograničenja: rezultati na zadacima nisu mjera sposobnosti ni dokaz kognitivnog poboljšanja; sintetički podaci služe samo za demonstraciju.",
    { x: 7.08, y: 5.25, w: 5.4, h: 1.0, fontSize: 12, color: HEX.muted });
  notes(s, 6);
}

pres.writeFile({ fileName: OUT }).then(async () => {
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
});
