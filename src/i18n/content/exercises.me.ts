import type { ExerciseId } from "@/domain/types";
import type { ExerciseCopy } from "./types";

/**
 * Montenegrin copy for every exercise. Plain language; the precise
 * specification is docs/research-framework.md.
 */

const ms = (n: number) => `${Math.round(n)} ms`;
const pc = (x: number) => `${Math.round(x * 100)}%`;

const SPEED_CHOICES = { slow: "Sporije", standard: "Standardno", fast: "Brže" };

export const exercisesMe: Record<ExerciseId, ExerciseCopy> = {
  stroop: {
    title: "Stroop izazov",
    summary: "Izaberite boju slova, ne riječ koju čitate.",
    constructs: "Kontrola interferencije, selektivna pažnja",
    purpose:
      "Čitanje je toliko automatsko da ga je teško zaustaviti. Kad riječ i boja ne odgovaraju jedna drugoj, morate potisnuti pročitano i odgovoriti na boju.",
    steps: [
      "Na ekranu se pojavljuje riječ ili niz slova XXXX, napisan nekom bojom.",
      "Izaberite boju kojom je napisano, a zanemarite značenje riječi.",
      "Odgovarajte brzo, ali tačno. Na tastaturi: 1 za prvu boju na dugmadima, 2 za drugu i tako redom.",
    ],
    levels: {
      beginner: "3 boje, 24 riječi. Manje mogućih odgovora, lakše biranje.",
      intermediate: "4 boje, 36 riječi. Klasična postavka.",
      advanced: "6 boja, 48 riječi. Više mogućih odgovora traži više kontrole pri izboru.",
      adaptive: "Počinje sa 4 boje. Nakon svakog bloka od 12 riječi broj boja raste ili pada prema tačnosti.",
    },
    adaptiveRule: "Tačnost u bloku ≥ 92% → jedna boja više (3 → 4 → 6). Tačnost < 75% → jedna manje.",
    options: {
      timed: { label: "Vremenski izazov", body: "Rok od 2 sekunde po riječi. Neodgovoreno se računa kao greška." },
    },
    responses: { red: "Crvena", blue: "Plava", green: "Zelena", yellow: "Žuta", orange: "Narandžasta", purple: "Ljubičasta" },
    metrics: {
      interference: { label: "Efekat ometanja", unit: "ms", better: "lower", help: "Nekongruentne minus neutralne riječi" },
      accuracy: { label: "Tačnost", unit: "pct", better: "higher" },
      rtCongruent: { label: "Riječ i boja se slažu", unit: "ms" },
      rtNeutral: { label: "Neutralno (XXXX)", unit: "ms" },
      rtIncongruent: { label: "Riječ i boja se ne slažu", unit: "ms" },
      facilitation: { label: "Olakšanje", unit: "ms", help: "Neutralne minus kongruentne riječi" },
      errorsIncongruent: { label: "Greške na nekongruentnim", unit: "count", better: "lower" },
      timeouts: { label: "Bez odgovora", unit: "count", better: "lower" },
      maxColors: { label: "Najveći broj boja", unit: "n" },
    },
    interpret: (m) => [
      m.interference > 0
        ? `Kad se riječ i boja nisu slagale, bili ste ${ms(m.interference)} sporiji nego na neutralnom nizu XXXX. To je očekivani Stroop efekat: pročitana riječ se takmiči sa bojom.`
        : "Na nekongruentnim riječima niste bili sporiji nego na neutralnim. To se dešava kod malog broja pokušaja; posmatrajte više sesija.",
      m.facilitation > 0
        ? `Kad su se slagale, bili ste ${ms(m.facilitation)} brži od neutralnog — riječ vam je pomogla.`
        : "Slaganje riječi i boje vam nije primjetno ubrzalo odgovor.",
      `Tačnost: ${pc(m.accuracy)}.${m.errorsIncongruent ? ` Većina grešaka (${m.errorsIncongruent}) je na nekongruentnim riječima.` : ""}`,
    ],
    science: {
      measures: "Koliko vas automatsko čitanje ometa dok birate drugu informaciju — boju.",
      paradigm:
        "Stroop (1935) je pokazao da je imenovanje boje sporije kad riječ označava drugu boju. MacLeod (1991) preporučuje neutralnu bazu (npr. XXXX), da bi se razdvojilo ometanje od olakšanja.",
      stimuli:
        "Tri vrste pokušaja u jednakom broju, boje ravnomjerno raspoređene, bez dva ista pokušaja zaredom. Udio slaganja je fiksan, jer i on sam mijenja veličinu efekta.",
      canTell: "Kako se vaš efekat ometanja mijenja kroz sesije iste postavke, na istom uređaju.",
      cannotTell: "Ništa o inteligenciji ili dijagnozi. Odgovor dugmetom nije isto što i glasno imenovanje iz originalnog zadatka.",
    },
    note: "Ova vježba se oslanja na razlikovanje boja i nema zamjenu uzorcima. Ako teško razlikujete boje, Flanker mjeri sličan proces bez boja.",
  },

  "visual-search": {
    title: "Vizuelna pretraga",
    summary: "Pronađite narandžasti krug među drugim oblicima.",
    constructs: "Selektivna vizuelna pažnja, efikasnost pretrage",
    purpose:
      "Neki ciljevi „iskoče“ odmah, a druge morate tražiti jedan po jedan. Razlika pokazuje kako pažnja obrađuje kombinacije osobina.",
    steps: [
      "Pojaviće se više oblika. Cilj je narandžasti krug.",
      "Odgovorite što brže: „Ima“ (taster J ili →) ako je cilj tu, „Nema“ (F ili ←) ako nije.",
      "Cilj je prisutan u polovini prikaza.",
    ],
    levels: {
      beginner: "Samo pretraga po jednoj osobini (boja), 4 ili 8 oblika.",
      intermediate: "Jedna osobina i kombinacija osobina, 4, 8 ili 16 oblika.",
      advanced: "Samo kombinacija osobina, 8, 16 ili 24 oblika.",
      adaptive: "Kombinacija osobina. Broj oblika raste ili pada za 4 nakon svakog bloka od 8 prikaza.",
    },
    adaptiveRule: "Tačnost u bloku ≥ 90% → 4 oblika više (do 24). Tačnost < 75% → 4 manje (najmanje 4).",
    responses: { present: "Ima", absent: "Nema" },
    metrics: {
      slopeConjunction: { label: "Nagib pretrage (kombinacija)", unit: "msPerItem", better: "lower", help: "Koliko vam svaki dodatni oblik produži traženje" },
      slopeFeature: { label: "Nagib pretrage (jedna osobina)", unit: "msPerItem", better: "lower" },
      rtPresent: { label: "Vrijeme kad je cilj tu", unit: "ms", better: "lower" },
      rtAbsent: { label: "Vrijeme kad cilja nema", unit: "ms" },
      accuracy: { label: "Tačnost", unit: "pct", better: "higher" },
      missRate: { label: "Propušteni ciljevi", unit: "pct", better: "lower" },
      timeouts: { label: "Bez odgovora", unit: "count", better: "lower" },
      maxSetSize: { label: "Najveći broj oblika", unit: "n" },
    },
    interpret: (m) => [
      m.slopeConjunction
        ? `Kod kombinacije osobina svaki dodatni oblik vam je produžio traženje za oko ${m.slopeConjunction} ms. Strmiji nagib znači da ste oblike provjeravali više jedan po jedan.`
        : "",
      m.slopeFeature !== 0 && m.slopeFeature !== undefined
        ? `Kad se cilj razlikovao samo po boji, nagib je bio ${m.slopeFeature} ms po obliku — blizu nule znači da je cilj „iskakao“.`
        : "",
      `Odgovor „Nema“ obično traje duže (${ms(m.rtAbsent)}) od „Ima“ (${ms(m.rtPresent)}), jer morate provjeriti cijeli prikaz.`,
      `Tačnost: ${pc(m.accuracy)}.`,
    ].filter(Boolean),
    science: {
      measures: "Koliko efikasno pažnja pronalazi cilj kad on iskače ili kad se mora tražiti.",
      paradigm:
        "Prema teoriji integracije osobina (Treisman i Gelade, 1980), cilj koji se razlikuje po jednoj osobini nalazi se gotovo jednako brzo bez obzira na broj ometača. Za kombinaciju osobina vrijeme raste sa brojem oblika. Wolfe (1994) je pokazao da pažnja tu ipak nije potpuno nasumična, već vođena.",
      stimuli:
        "Narandžasta i plava se dobro razlikuju i kod najčešćih poremećaja vida boja, a razlikuju se i po svjetlini. Uz opciju „Uzorci umjesto boja“ boja postaje pun ili prazan oblik.",
      canTell: "Kako vam se mijenja brzina i nagib pretrage na istoj postavci.",
      cannotTell: "Kako tražite stvari u stvarnom životu. Malo pokušaja po veličini prikaza čini nagib nepreciznim.",
    },
  },

  "sustained-attention": {
    title: "Održana pažnja",
    summary: "Reagujte na svaku cifru osim trojke.",
    constructs: "Održana pažnja, budnost, kontrola rutinskog odgovora",
    purpose:
      "Kad je zadatak jednoličan, odgovaranje postaje automatsko i pažnja odluta. Rijetka trojka provjerava da li ste još prisutni.",
    steps: [
      "Cifre od 1 do 9 se brzo smjenjuju, u različitim veličinama.",
      "Na svaku cifru pritisnite razmak ili dugme — osim kad vidite 3.",
      "Na 3 ne radite ništa. Tempo je stalan, ne čeka vaš odgovor.",
    ],
    levels: {
      beginner: "54 cifre (oko 70 s), svaka vidljiva 400 ms.",
      intermediate: "108 cifara (oko 2,5 min), svaka 300 ms.",
      advanced: "225 cifara (oko 4,5 min), 250 ms + maska 900 ms, kao u originalnom zadatku.",
    },
    noAdaptiveReason:
      "Nema prilagodljivog nivoa: ova vježba mjeri upravo jednoličnost kroz vrijeme. Mijenjanje zadatka usred sesije poništilo bi ono što se mjeri.",
    responses: { go: "Pritisni" },
    metrics: {
      commissionRate: { label: "Reakcije na trojku", unit: "pct", better: "lower", help: "Udio trojki na koje ste ipak reagovali" },
      commissions: { label: "Reakcije na trojku (broj)", unit: "count", better: "lower" },
      omissions: { label: "Propuštene cifre", unit: "count", better: "lower" },
      medianGoRt: { label: "Tipično vrijeme reakcije", unit: "ms" },
      rtCv: { label: "Varijabilnost brzine", unit: "ratio", better: "lower", help: "Standardna devijacija / prosjek" },
      vigilanceChange: { label: "Promjena brzine kroz sesiju", unit: "ms", help: "Posljednja minus prva četvrtina" },
      accuracy: { label: "Tačnost", unit: "pct", better: "higher" },
      rtQ1: { label: "1. četvrtina sesije", unit: "ms" },
      rtQ2: { label: "2. četvrtina", unit: "ms" },
      rtQ3: { label: "3. četvrtina", unit: "ms" },
      rtQ4: { label: "4. četvrtina", unit: "ms" },
      preErrorRt: { label: "Brzina prije greške", unit: "ms" },
      preCorrectRt: { label: "Brzina prije uspješnog zaustavljanja", unit: "ms" },
    },
    interpret: (m) => [
      `Reagovali ste na ${pc(m.commissionRate)} trojki (${m.commissions}).`,
      m.preErrorRt && m.preCorrectRt
        ? m.preErrorRt < m.preCorrectRt
          ? `Prije greške ste odgovarali brže (${ms(m.preErrorRt)}) nego prije uspješnog zaustavljanja (${ms(m.preCorrectRt)}). Ubrzavanje je čest znak da je odgovaranje postalo automatsko.`
          : "Brzina prije greške nije se razlikovala od brzine prije uspješnog zaustavljanja."
        : "",
      m.vigilanceChange > 20
        ? `Pred kraj ste bili ${ms(m.vigilanceChange)} sporiji nego na početku.`
        : m.vigilanceChange < -20
          ? `Pred kraj ste bili ${ms(-m.vigilanceChange)} brži nego na početku — moguće je da ste ubrzali na račun opreza.`
          : "Brzina je bila prilično stabilna kroz sesiju.",
    ].filter(Boolean),
    science: {
      measures: "Koliko dugo možete ostati prisutni u jednoličnom zadatku i zaustaviti rutinski odgovor.",
      paradigm:
        "Ovo je SART (Robertson i saradnici, 1997): odgovor na svaku cifru osim jedne rijetke. Istraživanje budnosti počinje radom Mackwortha (1948), a test kontinuiranog izvođenja potiče od Rosvolda i saradnika (1956).",
      stimuli:
        "Cifre idu u ciklusima od 1 do 9, pa je trojka rijetka (oko 11%). Pet veličina slova sprječava da reagujete samo na oblik. Maska poslije cifre ograničava koliko dugo je vidite.",
      canTell: "Kako se vaša pažnja i greške mijenjaju kroz duže, jednolične sesije.",
      cannotTell: "Da li imate problem sa pažnjom. Greške zavise i od strategije: brzina naspram opreza.",
    },
  },

  "memory-grid": {
    title: "Memorijska mreža",
    summary: "Zapamtite koja polja zasvijetle i ponovite ih.",
    constructs: "Prostorna kratkoročna i radna memorija",
    purpose:
      "Koliko prostornih lokacija možete zadržati i ponoviti? Kod ponavljanja unazad morate ih i preurediti u glavi.",
    steps: [
      "Polja u mreži svijetle jedno za drugim (ili sva odjednom u varijanti „Uzorak“).",
      "Kad prikaz završi, dodirnite polja onim redom koji varijanta traži.",
      "Za svaku dužinu imate dva pokušaja. Ako je bar jedan tačan, niz se produžava.",
    ],
    levels: {
      beginner: "Mreža 3 × 3, počinje sa 2 polja, svako polje 1000 ms.",
      intermediate: "Mreža 4 × 4, počinje sa 3 polja, 800 ms.",
      advanced: "Mreža 5 × 5, počinje sa 4 polja, 600 ms.",
      adaptive: "Mreža 4 × 4, 14 pokušaja. Nakon tačnog niz je duži za jedno polje, nakon greške kraći.",
    },
    adaptiveRule: "Tačan pokušaj → +1 polje, greška → −1 polje (najmanje 2). Rezultat je prosjek posljednjih 8 dužina.",
    variants: {
      forward: { label: "Redom", body: "Ponovite polja istim redom kojim su zasvijetlila (Corsi naprijed)." },
      reverse: { label: "Unazad", body: "Ponovite ih obrnutim redom. Morate preurediti niz u glavi." },
      pattern: { label: "Uzorak", body: "Sva polja zasvijetle odjednom. Ponovite ih bilo kojim redom." },
    },
    options: { speed: { label: "Brzina prikaza", choices: SPEED_CHOICES } },
    metrics: {
      span: { label: "Raspon", unit: "items", better: "higher", help: "Najduži tačno ponovljen niz" },
      threshold: { label: "Prag", unit: "items", better: "higher", help: "Prosječna dužina posljednjih 8 pokušaja" },
      totalScore: { label: "Ukupni skor", unit: "n", better: "higher", help: "Raspon × broj tačnih pokušaja (Kessels)" },
      correctTrials: { label: "Tačni pokušaji", unit: "count" },
      itemAccuracy: { label: "Tačnost po polju", unit: "pct", better: "higher" },
      orderErrors: { label: "Greške redosljeda", unit: "count", better: "lower" },
      itemErrors: { label: "Pogrešna polja", unit: "count", better: "lower" },
    },
    interpret: (m) => [
      m.threshold
        ? `Vaš prag je oko ${m.threshold} polja: na toj dužini ste tačni otprilike u pola pokušaja.`
        : `Najduži niz koji ste tačno ponovili ima ${m.span} polja.`,
      m.orderErrors !== undefined && m.orderErrors + m.itemErrors > 0
        ? m.orderErrors > m.itemErrors
          ? "Češće ste pamtili prava polja, ali u pogrešnom redu, nego što ste birali pogrešna polja."
          : "Češće ste birali polja kojih nije bilo nego što ste griješili redosljed."
        : "",
      `Tačnost po pojedinačnom polju: ${pc(m.itemAccuracy)}.`,
    ].filter(Boolean),
    science: {
      measures: "Koliko prostornih lokacija možete zadržati u kratkoročnom pamćenju i ponoviti.",
      paradigm:
        "Varijante „Redom“ i „Unazad“ slijede Corsijev zadatak tapkanja kockica, uz standardizovan postupak Kesselsa i saradnika (2000). Berch i saradnici (1998) opisuju razlike između ponavljanja naprijed i unazad.",
      stimuli:
        "Dva pokušaja po dužini i kraj kad oba budu netačna — kao u standardnom postupku. „Uzorak“ je naša varijanta i mjeri pamćenje prostornog rasporeda, ne redosljeda.",
      canTell: "Promjenu vašeg raspona kroz vrijeme na istoj mreži, varijanti i brzini.",
      cannotTell: "Normativni rezultat. Dodir na malom ekranu dodaje motoričku zahtjevnost koje u originalu nema.",
    },
  },

  "n-back": {
    title: "N-back",
    summary: "Da li je ovo isto kao prije N koraka?",
    constructs: "Radna memorija: ažuriranje i održavanje",
    purpose:
      "Morate stalno pamtiti posljednjih nekoliko stavki, porediti ih sa novom i odbaciti najstariju. To je stalno ažuriranje radne memorije.",
    steps: [
      "Stavke se pojavljuju jedna po jedna (polje u mreži ili simbol).",
      "Pritisnite „Isto“ (razmak ili J) kad je trenutna stavka ista kao ona od prije N koraka.",
      "Inače ne radite ništa. Oko trećine stavki su podudaranja.",
    ],
    levels: {
      beginner: "1-back: poredite sa prethodnom stavkom. 2 bloka.",
      intermediate: "2-back: sa stavkom od prije dva koraka. 2 bloka.",
      advanced: "3-back: sa stavkom od prije tri koraka. 2 bloka.",
      adaptive: "Počinje na 1-back, 4 bloka. N raste ili pada prema broju grešaka u bloku.",
    },
    adaptiveRule: "Najviše 2 greške u bloku → N + 1. Šest ili više → N − 1 (najmanje 1). Pravilo prema Jaeggi i sar. (2008).",
    variants: {
      position: { label: "Pozicija", body: "Pamtite polje u mreži 3 × 3." },
      symbol: { label: "Simbol", body: "Pamtite oblik simbola." },
    },
    responses: { match: "Isto" },
    metrics: {
      accuracy: { label: "Tačnost", unit: "pct", better: "higher" },
      meanN: { label: "Prosječan N", unit: "n", better: "higher" },
      hits: { label: "Pogoci", unit: "count", better: "higher" },
      misses: { label: "Propuštena podudaranja", unit: "count", better: "lower" },
      falseAlarms: { label: "Lažni alarmi", unit: "count", better: "lower" },
      correctRejections: { label: "Tačna odbijanja", unit: "count" },
      hitRate: { label: "Udio pogodaka", unit: "pct", better: "higher" },
      falseAlarmRate: { label: "Udio lažnih alarma", unit: "pct", better: "lower" },
      medianHitRt: { label: "Vrijeme kod pogotka", unit: "ms" },
      maxN: { label: "Najveći N", unit: "n" },
    },
    interpret: (m) => [
      `Od ${m.hits + m.misses} podudaranja prepoznali ste ${m.hits}, a ${m.falseAlarms} puta ste pritisnuli kad podudaranja nije bilo.`,
      m.falseAlarmRate > m.hitRate / 3
        ? "Lažni alarmi su relativno česti — moguće je da ste reagovali na osjećaj poznatosti umjesto na tačnu poziciju u nizu."
        : "Rijetko ste reagovali bez podudaranja, što znači da ste razlikovali stvarna podudaranja od sličnih stavki.",
      m.maxN > 1 && m.meanN ? `Najviši dostignuti nivo: ${m.maxN}-back.` : "",
    ].filter(Boolean),
    science: {
      measures: "Stalno ažuriranje radne memorije: zadržati posljednjih N stavki i porediti ih sa novom.",
      paradigm:
        "Zadatak je uveo Kirchner (1958), a postao je najčešći zadatak radne memorije u istraživanjima (meta-analiza Owen i sar., 2005). Kane i sar. (2007) upozoravaju da se n-back slabo slaže sa drugim mjerama radne memorije.",
      stimuli:
        "Svaki blok ima 20 + N stavki i tačno 6 podudaranja. Stavke koje nisu podudaranje nikad slučajno ne odgovaraju onoj od prije N koraka. Prikaz traje 500 ms, a nova stavka dolazi na 2,5 s, kao kod Jaeggi i sar. (2008).",
      canTell: "Koliko pouzdano razlikujete podudaranja na datom N i kako se to mijenja kroz sesije.",
      cannotTell:
        "Vježbanje n-backa ne povećava inteligenciju. Rad Jaeggi i sar. (2008) tvrdio je suprotno, ali kasnije meta-analize (Melby-Lervåg i sar., 2016; Simons i sar., 2016) to ne potvrđuju.",
    },
  },

  "sequence-recall": {
    title: "Pamćenje niza",
    summary: "Zapamtite redosljed simbola i ponovite ga.",
    constructs: "Pamćenje redosljeda, kratkoročna memorija",
    purpose:
      "Koliko dug niz simbola možete zapamtiti tačnim redom? Detaljni rezultati pokazuju gdje u nizu griješite.",
    steps: [
      "Simboli se pojavljuju jedan po jedan u sredini ekrana.",
      "Zatim ih dodirnite istim redom. Posljednji dodir možete poništiti.",
      "Dva pokušaja po dužini. Ako je bar jedan tačan, niz se produžava.",
    ],
    levels: {
      beginner: "4 različita simbola, počinje sa 3, svaki 900 ms.",
      intermediate: "6 simbola, počinje sa 4, 750 ms.",
      advanced: "9 simbola, počinje sa 5, 600 ms.",
      adaptive: "6 simbola, 14 pokušaja. Niz se produžava nakon tačnog, skraćuje nakon greške.",
    },
    adaptiveRule: "Tačan pokušaj → +1 simbol, greška → −1. Rezultat je prosjek posljednjih 8 dužina.",
    metrics: {
      span: { label: "Raspon", unit: "items", better: "higher" },
      threshold: { label: "Prag", unit: "items", better: "higher" },
      totalScore: { label: "Ukupni skor", unit: "n", better: "higher" },
      correctTrials: { label: "Tačni pokušaji", unit: "count" },
      itemAccuracy: { label: "Tačnost po poziciji", unit: "pct", better: "higher" },
      orderErrors: { label: "Pravi simbol, pogrešno mjesto", unit: "count", better: "lower" },
      itemErrors: { label: "Simbol kojeg nije bilo", unit: "count", better: "lower" },
    },
    interpret: (m) => [
      m.threshold ? `Vaš prag je oko ${m.threshold} simbola.` : `Najduži tačno ponovljen niz: ${m.span} simbola.`,
      m.orderErrors > m.itemErrors
        ? "Većina grešaka je u redosljedu: simbole ste zapamtili, ali ste im zamijenili mjesta. To je najčešći obrazac kod pamćenja nizova."
        : m.itemErrors > 0
          ? "Češće ste birali simbole kojih nije bilo u nizu nego što ste griješili redosljed."
          : "",
      m.pos1 !== undefined && m.pos3 !== undefined
        ? `Prvi simbol ste tačno ponovili u ${pc(m.pos1)} pokušaja, treći u ${pc(m.pos3)}.`
        : "",
    ].filter(Boolean),
    science: {
      measures: "Koliko elemenata možete zadržati tačnim redosljedom.",
      paradigm:
        "Postupak (dva pokušaja po dužini, kraj kad oba ne uspiju) preuzet je iz standardizovanog Corsijevog zadatka (Kessels i sar., 2000), ali sa simbolima umjesto lokacija. Zato je ova vježba označena kao inspirisana paradigmom.",
      stimuli:
        "Svaki simbol ima jedinstvenu kombinaciju oblika i boje (ili uzorka), pa se razlikuje i bez boje. Simboli se ponavljaju samo kad je niz duži od skupa simbola.",
      canTell: "Vaš raspon i tipične greške (redosljed ili sam simbol) kroz vrijeme.",
      cannotTell: "Standardizovani rezultat raspona pamćenja. Imenovanje simbola u sebi je dozvoljeno i dio je onoga što se mjeri.",
    },
  },

  "go-no-go": {
    title: "Go / No-Go",
    summary: "Reagujte na čest znak, uzdržite se na rijedak.",
    constructs: "Inhibicija odgovora, kontrola impulsa",
    purpose:
      "Kad stalno odgovarate, odgovor postaje navika. Rijetki „ne“ znak traži da tu naviku zaustavite u djeliću sekunde.",
    steps: [
      "Pojavljuju se znaci, jedan po jedan.",
      "Na „go“ znak pritisnite razmak ili dugme što brže možete.",
      "Na „no-go“ znak ne radite ništa.",
    ],
    levels: {
      beginner: "60% go znakova, 40 pokušaja. Zaustavljanje je češće, pa je lakše.",
      intermediate: "75% go znakova, 60 pokušaja.",
      advanced: "85% go znakova, 80 pokušaja. Rijetko zaustavljanje stvara jaču naviku odgovaranja.",
      adaptive: "Počinje sa 70% go. Nakon svakih 20 pokušaja udio se mijenja za 5% prema greškama.",
    },
    adaptiveRule: "Reakcije na no-go ≤ 10% → +5% go. Reakcije na no-go ≥ 30% → −5% go (raspon 60–90%).",
    variants: {
      shapes: { label: "Oblici", body: "Krug = go, kvadrat = no-go." },
      letters: { label: "Slova", body: "P = go, R = no-go. Slova su slična, pa treba pažljivije gledati." },
    },
    responses: { go: "Reaguj" },
    metrics: {
      commissionRate: { label: "Reakcije na no-go", unit: "pct", better: "lower" },
      commissions: { label: "Reakcije na no-go (broj)", unit: "count", better: "lower" },
      omissions: { label: "Propušteni go", unit: "count", better: "lower" },
      omissionRate: { label: "Udio propuštenih go", unit: "pct", better: "lower" },
      medianGoRt: { label: "Tipično vrijeme reakcije", unit: "ms" },
      sdGoRt: { label: "Rasipanje vremena", unit: "ms" },
      accuracy: { label: "Tačnost", unit: "pct", better: "higher" },
      goProbability: { label: "Udio go znakova", unit: "pct" },
    },
    interpret: (m) => [
      `Reagovali ste na ${pc(m.commissionRate)} no-go znakova i propustili ${m.omissions} go znakova.`,
      m.commissionRate > 0.25 && m.medianGoRt < 400
        ? "Brzi odgovori uz češće reakcije na no-go ukazuju na strategiju brzine. Malo sporije odgovaranje obično smanji greške."
        : m.omissionRate > 0.1
          ? "Propuštali ste dosta go znakova — moguće je da ste bili previše oprezni."
          : "Brzina i zaustavljanje su bili u dobroj ravnoteži.",
      `Tipično vrijeme reakcije: ${ms(m.medianGoRt)}.`,
    ],
    science: {
      measures: "Sposobnost da zaustavite odgovor koji je već postao navika.",
      paradigm:
        "Verbruggen i Logan (2008) su pokazali da zaustavljanje može postati dijelom automatsko kad se no-go znak nauči. Wessel (2018) pokazuje da udio go znakova i vremenski okvir određuju koliko je zaustavljanje zahtjevno.",
      stimuli:
        "Vrijeme je isto na svim nivoima: znak 600 ms, rok za odgovor 800 ms, pauza 700–1200 ms. Mijenja se samo udio go znakova, jer je to parametar koji istraživanja povezuju sa zahtjevnošću zaustavljanja.",
      canTell: "Kako se mijenja vaša ravnoteža brzine i zaustavljanja na istoj postavci.",
      cannotTell: "Opštu „kontrolu impulsa“ u svakodnevnom životu. Napredak je dijelom učenje baš ovog znaka.",
    },
  },

  "task-switching": {
    title: "Promjena zadatka",
    summary: "Smjenjujte dva pravila za istu cifru.",
    constructs: "Kognitivna fleksibilnost, prebacivanje između zadataka",
    purpose:
      "Prebacivanje između pravila ima cijenu: prvi odgovor poslije promjene je sporiji. Vrijeme za pripremu tu cijenu smanjuje.",
    steps: [
      "Prvo se pojavi okvir koji kaže pravilo, zatim cifra u njemu.",
      "Romb „PARNO / NEPARNO“: neparno → lijevo, parno → desno.",
      "Krug „MANJE / VEĆE OD 5“: manje → lijevo, veće → desno. Tasteri ← i →.",
    ],
    levels: {
      beginner: "Predvidljiv raspored (dva pa dva), 800 ms pripreme prije cifre.",
      intermediate: "Nasumične promjene, 400 ms pripreme.",
      advanced: "Nasumične promjene, samo 100 ms pripreme.",
      adaptive: "Nasumične promjene. Vrijeme pripreme se skraćuje ili produžava nakon svakih 16 pokušaja.",
    },
    adaptiveRule: "Tačnost u bloku ≥ 90% → kraća priprema (800 → 600 → 400 → 200 → 100 ms). Tačnost < 75% → duža.",
    responses: { left: "Lijevo", right: "Desno", parity: "PARNO / NEPARNO", magnitude: "MANJE / VEĆE OD 5", odd: "neparno", even: "parno", low: "manje od 5", high: "veće od 5" },
    metrics: {
      switchCost: { label: "Cijena promjene", unit: "ms", better: "lower", help: "Promjena minus ponavljanje" },
      rtRepeat: { label: "Isto pravilo kao prije", unit: "ms" },
      rtSwitch: { label: "Novo pravilo", unit: "ms" },
      errorSwitchCost: { label: "Više grešaka pri promjeni", unit: "pp", better: "lower" },
      accuracy: { label: "Tačnost", unit: "pct", better: "higher" },
      congruencyEffect: { label: "Efekat sukoba tastera", unit: "ms", help: "Kad dva pravila traže različit taster" },
    },
    interpret: (m) => [
      m.switchCost > 0
        ? `Kad se pravilo promijenilo, bili ste ${ms(m.switchCost)} sporiji nego kad je ostalo isto. To je cijena promjene zadatka.`
        : "Niste bili sporiji pri promjeni pravila — kod kratkih sesija to je moguće.",
      m.errorSwitchCost > 3 ? `Pri promjeni ste griješili za ${Math.round(m.errorSwitchCost)} procentnih poena češće.` : "",
      m.congruencyEffect > 20
        ? `Kad su dva pravila tražila različite tastere, bili ste ${ms(m.congruencyEffect)} sporiji — neaktivno pravilo se i dalje miješalo.`
        : "",
    ].filter(Boolean),
    science: {
      measures: "Koliko vas košta prebacivanje između dva jednostavna pravila i koliko pomaže priprema.",
      paradigm:
        "Rogers i Monsell (1995) su koristili predvidljive smjene (AABB). Meiran (1996) je uveo znak pravila i pokazao da duža priprema smanjuje cijenu promjene. Pregledi: Monsell (2003), Kiesel i sar. (2010).",
      stimuli:
        "Cifre 1–9 osim 5 (5 nije ni manje ni veće). Pravilo se vidi po obliku okvira, natpisu i boji. Iz računanja cijene izuzimaju se prvi pokušaj i pokušaji odmah poslije greške.",
      canTell: "Kako se vaša cijena promjene mijenja sa pripremom i kroz sesije.",
      cannotTell: "Koliko ste dobri u „multitaskingu“ u stvarnom životu. Ne mjerimo cijenu miješanja zadataka u odnosu na blokove sa jednim pravilom.",
    },
  },

  flanker: {
    title: "Flanker",
    summary: "Odgovorite na srednju strelicu, zanemarite susjedne.",
    constructs: "Kontrola interferencije, prostorna pažnja",
    purpose:
      "Susjedne strelice „vuku“ odgovor na svoju stranu. Kad pokazuju suprotno, morate suziti pažnju na sredinu.",
    steps: [
      "Pojavi se red strelica.",
      "Odgovorite na smjer srednje strelice: ← ili →, tasterima ili dugmadima.",
      "Susjedne strelice mogu pokazivati isto, suprotno ili biti crtice.",
    ],
    levels: {
      beginner: "5 znakova, širok razmak. Susjedi manje smetaju.",
      intermediate: "5 znakova, standardan razmak.",
      advanced: "7 znakova, gust razmak. Susjedi su vrlo blizu i jače ometaju.",
      adaptive: "5 znakova. Razmak se smanjuje ili povećava nakon svakih 15 pokušaja.",
    },
    adaptiveRule: "Tačnost ≥ 90% → susjedi bliže (5 koraka, od 1 do 0,1 em). Tačnost < 75% → dalje.",
    responses: { left: "Lijevo", right: "Desno" },
    metrics: {
      interference: { label: "Efekat susjeda", unit: "ms", better: "lower", help: "Suprotni minus isti susjedi" },
      rtCongruent: { label: "Susjedi pokazuju isto", unit: "ms" },
      rtNeutral: { label: "Neutralni susjedi", unit: "ms" },
      rtIncongruent: { label: "Susjedi pokazuju suprotno", unit: "ms" },
      accuracy: { label: "Tačnost", unit: "pct", better: "higher" },
      accCongruent: { label: "Tačnost, isti smjer", unit: "pct" },
      accIncongruent: { label: "Tačnost, suprotan smjer", unit: "pct", better: "higher" },
      finalStep: { label: "Završni korak razmaka", unit: "n" },
    },
    interpret: (m) => [
      m.interference > 0
        ? `Kad su susjedi pokazivali suprotno, bili ste ${ms(m.interference)} sporiji nego kad su pokazivali isto.`
        : "Suprotni susjedi vas nisu primjetno usporili.",
      m.accIncongruent < m.accCongruent - 0.05
        ? `Tačnost je pala sa ${pc(m.accCongruent)} na ${pc(m.accIncongruent)} kod suprotnih susjeda.`
        : "Tačnost je bila slična bez obzira na susjede.",
      "Efekat je obično reda nekoliko desetina milisekundi, pa ga kašnjenje uređaja može primjetno pomjeriti.",
    ],
    science: {
      measures: "Koliko uspijevate da suzite pažnju na cilj kad okolni znaci traže suprotan odgovor.",
      paradigm:
        "Eriksen i Eriksen (1974) su pokazali da nespojivi susjedni znaci usporavaju prepoznavanje srednjeg slova, i to više što su bliže. Koristimo čestu varijantu sa strelicama.",
      stimuli:
        "Tri vrste pokušaja u jednakom broju i oba smjera podjednako. Težina se mijenja razmakom i brojem susjeda — upravo onim što su Eriksen i Eriksen mijenjali.",
      canTell: "Kako se vaš efekat susjeda mijenja kroz sesije, na istom uređaju.",
      cannotTell: "Koliko vas ometaju stvari u okruženju u svakodnevnom životu.",
    },
  },

  "symbol-matching": {
    title: "Uparivanje simbola",
    summary: "Isto ili različito? Uporedite što više parova za 60 sekundi.",
    constructs: "Brzina obrade, perceptivno poređenje",
    purpose:
      "Koliko brzo i tačno možete uporediti dva niza simbola? Ovo je vježba brzine obrade, ne standardizovani klinički test simbola.",
    steps: [
      "Lijevo i desno se pojavi po niz simbola.",
      "Odgovorite „Isto“ (J ili →) ili „Različito“ (F ili ←).",
      "Imate 60 sekundi. Pokušajte biti brzi, ali bez nagađanja.",
    ],
    levels: {
      beginner: "Po 1 simbol. Razlika je u obliku.",
      intermediate: "Po 2 simbola. Razlika u obliku ili boji.",
      advanced: "Po 3 simbola. Razlika u obliku, boji ili zamijenjenom redosljedu.",
      adaptive: "Počinje sa 1 simbolom. Nakon svakih 10 parova niz se produžava ili skraćuje (1–4).",
    },
    adaptiveRule: "Tačnost u bloku od 10 ≥ 90% → jedan simbol više. Tačnost < 80% → jedan manje.",
    options: { shapeOnly: { label: "Samo razlike u obliku", body: "Bez razlika u boji, za lakše razlikovanje bez boja." } },
    responses: { same: "Isto", different: "Različito" },
    metrics: {
      correctPerMinute: { label: "Tačnih u minuti", unit: "perMin", better: "higher" },
      accuracy: { label: "Tačnost", unit: "pct", better: "higher" },
      correct: { label: "Tačnih", unit: "count" },
      medianRt: { label: "Tipično vrijeme po paru", unit: "ms" },
      errors: { label: "Greške", unit: "count", better: "lower" },
      errorsShape: { label: "Propuštena razlika u obliku", unit: "count" },
      errorsTone: { label: "Propuštena razlika u boji", unit: "count" },
      errorsOrder: { label: "Propuštena zamjena mjesta", unit: "count" },
      falseDifferent: { label: "„Različito“ za iste parove", unit: "count" },
      maxLength: { label: "Najduži niz", unit: "n" },
    },
    interpret: (m) => [
      `Tačno ste uporedili ${m.correct} parova, odnosno ${m.correctPerMinute} u minuti, uz tačnost ${pc(m.accuracy)}.`,
      m.errorsOrder > Math.max(m.errorsShape, m.errorsTone)
        ? "Zamjenu redosljeda ste najčešće previdjeli — pri brzom poređenju često se gleda šta je tu, a ne gdje je."
        : m.errors > 0 && m.falseDifferent > m.errors / 2
          ? "Često ste vidjeli razliku gdje je nije bilo — moguće je da ste žurili."
          : "",
    ].filter(Boolean),
    science: {
      measures: "Brzinu jednostavnog vizuelnog poređenja: koliko brzo uočite da su dvije stvari iste ili različite.",
      paradigm:
        "Zadaci perceptivnog poređenja koriste se kao mjera brzine obrade (Salthouse, 1996). Stimulusi i bodovanje su naši, pa vježba nije standardizovani klinički test simbola.",
      stimuli:
        "Pola parova je isto. Razlika je uvijek u tačno jednom elementu. Opcija „Samo razlike u obliku“ uklanja razlike u boji.",
      canTell: "Vašu brzinu poređenja kroz vrijeme, na istom uređaju i postavci.",
      cannotTell: "Opštu brzinu razmišljanja. Rezultat jako zavisi od uređaja (dodir ili tastatura).",
    },
  },

  "rule-shift": {
    title: "Promjena pravila",
    summary: "Otkrijte skriveno pravilo razvrstavanja — i kad se promijeni.",
    constructs: "Fleksibilnost, prebacivanje mentalnog seta, učenje iz povratne informacije",
    purpose:
      "Pravilo vam niko ne kaže. Otkrivate ga iz odgovora „tačno“ ili „netačno“. Kad se promijeni, morate napustiti ono što je do tada radilo.",
    steps: [
      "Gore su četiri referentne karte. Dolje je nova karta.",
      "Dodirnite referentnu kartu kojoj nova karta pripada — po boji, obliku ili broju. Pravilo nije rečeno.",
      "Poslije svakog izbora vidite da li je bio tačan. Nakon niza tačnih odgovora pravilo se tiho mijenja.",
    ],
    levels: {
      beginner: "Dva pravila (boja i oblik). Promjena poslije 6 tačnih, uz najavu.",
      intermediate: "Tri pravila. Promjena poslije 8 tačnih, bez najave.",
      advanced: "Tri pravila. Promjena već poslije 5 tačnih, bez najave — češće prebacivanje.",
    },
    noAdaptiveReason:
      "Nema prilagodljivog nivoa: pravilo se ovdje već mijenja prema vašem učinku. Drugi sloj prilagođavanja učinio bi greške nemogućim za tumačenje.",
    metrics: {
      categories: { label: "Otkrivena pravila", unit: "count", better: "higher" },
      perseverativeErrors: { label: "Zadržavanje starog pravila", unit: "count", better: "lower", help: "Greške po prethodnom pravilu" },
      otherErrors: { label: "Ostale greške", unit: "count", better: "lower" },
      trialsToFirstCategory: { label: "Karata do prvog pravila", unit: "count", better: "lower" },
      failureToMaintainSet: { label: "Gubitak pravila", unit: "count", better: "lower", help: "Greška poslije 5+ tačnih zaredom" },
      accuracy: { label: "Tačnost", unit: "pct", better: "higher" },
      trials: { label: "Karata", unit: "count" },
    },
    interpret: (m) => [
      `Otkrili ste ${m.categories} ${m.categories === 1 ? "pravilo" : m.categories < 5 ? "pravila" : "pravila"} u ${m.trials} karata.`,
      m.perseverativeErrors > m.otherErrors
        ? `Većina grešaka (${m.perseverativeErrors}) nastala je zadržavanjem prethodnog pravila poslije promjene. Napuštanje pravila koje je do maloprije radilo je suština ovog zadatka.`
        : m.perseverativeErrors > 0
          ? `Staro pravilo ste zadržali ${m.perseverativeErrors} puta. Ostale greške su uglavnom bile isprobavanje novih pravila.`
          : "Nijednom niste zadržali staro pravilo poslije promjene.",
      m.failureToMaintainSet ? `${m.failureToMaintainSet} puta ste napustili pravilo koje je radilo.` : "",
    ].filter(Boolean),
    science: {
      measures: "Koliko brzo otkrivate pravilo iz povratne informacije i napuštate ga kad prestane da važi.",
      paradigm:
        "Berg (1948) je uveo razvrstavanje karata sa skrivenim pravilom koje se mijenja. Zadržavanje starog pravila povezuje se sa teškoćom prebacivanja mentalnog seta (Miyake i sar., 2000; Diamond, 2013). Naša vježba je inspirisana tim zadatkom: stimulusi i bodovanje su naši i nije Wisconsin test.",
      stimuli:
        "Svaka karta po boji, obliku i broju upućuje na tri različite referentne karte. Zato je iz svakog izbora jasno koje ste pravilo koristili. Uz opciju „Uzorci umjesto boja“ boje postaju uzorci.",
      canTell: "Kako brzo se prilagođavate promjeni pravila kroz sesije.",
      cannotTell: "Klinički rezultat. Kad naučite da se pravila smjenjuju, zadatak postaje lakši — to je poznat efekat vježbanja.",
    },
  },

  "pattern-recognition": {
    title: "Prepoznavanje obrazaca",
    summary: "Pronađite polje koje nedostaje u matrici.",
    constructs: "Otkrivanje pravila, vizuelno rezonovanje (istraživačka zagonetka)",
    purpose:
      "Svaki red i kolona prate neko pravilo. Otkrijte ga i izaberite polje koje ga dovršava. Ovo je zagonetka za vježbu, ne test sposobnosti.",
    steps: [
      "Pogledajte matricu 3 × 3 kojoj nedostaje posljednje polje.",
      "Oblik, broj i boja (ili uzorak) mijenjaju se po pravilima kroz redove i kolone.",
      "Izaberite odgovor koji dovršava sva pravila. Po zagonetki imate do 60 sekundi.",
    ],
    levels: {
      beginner: "Jedno pravilo po zagonetki, 4 ponuđena odgovora, 8 zagonetki.",
      intermediate: "Dva pravila istovremeno, 6 odgovora, 10 zagonetki.",
      advanced: "Tri pravila istovremeno, 6 odgovora, 12 zagonetki.",
      adaptive: "Počinje sa jednim pravilom. Dva tačna zaredom → pravilo više, greška → pravilo manje.",
    },
    adaptiveRule: "Dva tačna odgovora zaredom → +1 pravilo (najviše 3). Greška → −1 (najmanje 1).",
    metrics: {
      accuracy: { label: "Tačnost", unit: "pct", better: "higher" },
      itemsCorrect: { label: "Riješene zagonetke", unit: "count" },
      medianSolveMs: { label: "Tipično vrijeme rješavanja", unit: "ms" },
      timeouts: { label: "Isteklo vrijeme", unit: "count" },
      acc1: { label: "Tačnost, 1 pravilo", unit: "pct" },
      acc2: { label: "Tačnost, 2 pravila", unit: "pct" },
      acc3: { label: "Tačnost, 3 pravila", unit: "pct" },
    },
    interpret: (m) => [
      `Riješili ste ${m.itemsCorrect} zagonetki (${pc(m.accuracy)}).`,
      m.acc1 !== undefined && m.acc3 !== undefined
        ? `Sa jednim pravilom tačnost je bila ${pc(m.acc1)}, sa tri ${pc(m.acc3)}.`
        : "",
      "Ovo je istraživačka zagonetka bez potvrđene veze sa bilo kojom sposobnošću. Rezultat poredite samo sa sobom.",
    ].filter(Boolean),
    science: {
      measures: "Ništa standardizovano. Ovo je zagonetka za vježbanje otkrivanja pravila.",
      paradigm:
        "Pravila (konstanta, napredovanje, raspodjela tri vrijednosti) potiču iz analize matričnih zadataka Carpentera, Justa i Shella (1990). Ne koristimo Ravenove matrice niti bilo koji test inteligencije.",
      stimuli:
        "Zagonetke se generišu automatski. Netačni odgovori se od tačnog razlikuju u jednoj osobini, pa se ponekad mogu odbaciti i bez rješavanja. To je poznato ograničenje.",
      canTell: "Kako vam ide rješavanje ove vrste zagonetki kroz vrijeme.",
      cannotTell: "Inteligenciju, sposobnost rezonovanja ili bilo šta dijagnostičko.",
    },
  },
};
