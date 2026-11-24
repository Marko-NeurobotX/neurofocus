// Builds NeuroFocus_Tekst_Izlaganja.docx from content.json (the same narration as the slides' speaker notes).
//   NODE_PATH=<dir>/node_modules node build-script-docx.js
const fs = require("fs");
const path = require("path");
const {
  AlignmentType, BorderStyle, Document, HeadingLevel, LevelFormat, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType, Footer, PageNumber,
} = require("docx");
const content = require("./content.json");

const OUT = path.resolve(__dirname, "../NeuroFocus_Tekst_Izlaganja.docx");
const WPM = content.wordsPerMinute;
const words = (t) => t.split(/\s+/).filter(Boolean).length;
const secs = (t) => { const [m, s] = t.split(":").map(Number); return m * 60 + s; };
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const total = content.slides.reduce((a, s) => a + words(s.text), 0);

const BLUE = "2F5BEA", MUTED = "525B73", SOFT = "E8EEFF", LINE = "D5DAE6";
const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const borders = { top: border, bottom: border, left: border, right: border };
const W = 9026; // A4 width minus 1" margins, in DXA

const p = (text, opts = {}) => new Paragraph({ children: [new TextRun({ text, ...opts.run })], spacing: { after: 120, ...opts.spacing }, ...opts.para });
const cell = (children, width, shade) => new TableCell({
  width: { size: width, type: WidthType.DXA }, borders,
  margins: { top: 80, bottom: 80, left: 120, right: 120 },
  ...(shade ? { shading: { fill: shade, type: ShadingType.CLEAR, color: "auto" } } : {}),
  children: (Array.isArray(children) ? children : [children]).map((c) => (typeof c === "string" ? new Paragraph({ children: [new TextRun(c)] }) : c)),
});
const bold = (t) => new Paragraph({ children: [new TextRun({ text: t, bold: true })] });
function table(widths, rows, headerShade = SOFT) {
  return new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: widths,
    rows: rows.map((r, i) => new TableRow({ tableHeader: i === 0, children: r.map((c, k) => cell(i === 0 ? bold(c) : c, widths[k], i === 0 ? headerShade : undefined)) })),
  });
}

const children = [
  new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun("NeuroFocus – tekst izlaganja")] }),
  p(`${content.subtitle}`, { run: { color: MUTED, size: 24 } }),
  p(`Predmet: ${content.course} · Tim: ${content.team.join(", ")} · Video do 4 minuta`, { run: { color: MUTED } }),
  table([2600, 6426], [
    ["Stavka", "Vrijednost"],
    ["Ukupan tekst", `${total} riječi`],
    ["Procijenjeno trajanje", `${fmt((total / WPM) * 60)} pri ${WPM} riječi u minuti (mirno, razgovijetno); oko ${fmt((total / 115) * 60)} ako se govori sporije (115 riječi u minuti)`],
    ["Plan snimka", `0:00 – ${content.slides.at(-1).end}, uz rezervu do 4:00 za prelaz u pregledač i pauze`],
    ["Podaci na snimcima", "Sintetički demo skup: 50 simuliranih naloga (domen demo.neurofocus.test). To se izgovara na slajdu 5."],
  ]),
  new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Raspored i obavezne teme")] }),
  table([900, 2300, 1300, 4526], [
    ["Slajd", "Govornik", "Vrijeme", "Obavezna tema"],
    ...content.slides.map((s) => [String(s.n), s.speaker, `${s.start}–${s.end}`, s.topic.replace(/^\d · /, "")]),
  ]),
  p(" "),
  p("Svih pet obaveznih tema ima svoj slajd: 1 načelna ideja, 2 izvori i tipovi podataka, 3 metodologija obrade, 4 korisnički zahtjevi, 5 nacrt finalne ideje (demonstracija). Slajd 6 je kratak zaključak i može se izostaviti ako snimak prelazi 3:50.", { run: { italics: true, color: MUTED } }),
];

for (const s of content.slides) {
  const w = words(s.text);
  children.push(
    new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun(`Slajd ${s.n} – ${s.topic.replace(/^\d · /, "")}`)] }),
    table([2400, 6626], [
      ["Polje", "Sadržaj"],
      ["Govornik", s.speaker],
      ["Ciljno vrijeme", `${s.start} – ${s.end} (${secs(s.end) - secs(s.start)} s; tekst ${w} riječi ≈ ${Math.round((w / WPM) * 60)} s)`],
      ["Na ekranu", s.onScreen],
      ["Snimak ili demonstracija", s.visual],
      ["Prelaz", s.transition],
    ]),
    new Paragraph({ spacing: { before: 200, after: 80 }, keepNext: true, children: [new TextRun({ text: "Tekst za izgovor", bold: true, color: BLUE })] }),
    new Paragraph({
      spacing: { after: 240, line: 360 },
      keepLines: true,
      border: { left: { style: BorderStyle.SINGLE, size: 18, color: BLUE, space: 10 } },
      indent: { left: 200 },
      children: [new TextRun({ text: s.text, size: 28 })],
    }),
  );
}

children.push(
  new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Savjeti za snimanje")] }),
  ...[
    "Govoriti mirno, oko dvije riječi u sekundi; tekst je pisan za 3:25 do 3:45, pa ima mjesta za pauze.",
    "„performance.now“ se izgovara kao naziv funkcije (performans nau); nije potrebno objašnjavati dalje.",
    "Na slajdu 5 obavezno reći da su podaci sintetički (pedeset simuliranih naloga).",
    "Ne govoriti da aplikacija poboljšava kogniciju ili mjeri inteligenciju; govorimo o rezultatima na zadacima.",
    "Prije snimanja proći scenario jednom naglas sa štopericom (NeuroFocus_Scenario_Snimanja.md).",
  ].map((t) => new Paragraph({ numbering: { reference: "bullets", level: 0 }, spacing: { after: 80 }, children: [new TextRun(t)] })),
);

const doc = new Document({
  creator: content.team.join(", "),
  title: "NeuroFocus – tekst izlaganja",
  styles: {
    default: { document: { run: { font: "Arial", size: 22 } } },
    paragraphStyles: [
      { id: "Title", name: "Title", basedOn: "Normal", next: "Normal", run: { font: "Arial", size: 44, bold: true, color: "151A2D" }, paragraph: { spacing: { before: 0, after: 120 }, keepNext: true } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 30, bold: true, color: "151A2D" }, paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, outlineLevel: 0 } },
    ],
  },
  numbering: { config: [{ reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "NeuroFocus · tekst izlaganja · strana ", color: MUTED, size: 18 }), new TextRun({ children: [PageNumber.CURRENT], color: MUTED, size: 18 })] })] }) },
    children,
  }],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  console.log("wrote", OUT, `(${total} words, ≈ ${fmt((total / WPM) * 60)})`);
});
