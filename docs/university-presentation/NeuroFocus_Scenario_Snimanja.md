# NeuroFocus – scenario snimanja (video do 4:00)

Predmet: Savremene tehnologije · Tim: Marko Šćepanović, Kristan Krivaćević

Snimak kombinuje PowerPoint (slajdovi 1–4 i 6) i kratku demonstraciju stvarne aplikacije (slajd 5, 45 s). Tekst koji se izgovara je u `NeuroFocus_Tekst_Izlaganja.docx` i u bilješkama govornika u prezentaciji; oba su generisana iz istog izvora (`tools/content.json`), pa se poklapaju od riječi do riječi.

**Ciljno trajanje: 3:45**, uz rezervu do 4:00. Tekst ima 446 riječi (oko 3:26 pri mirnom tempu od 130 riječi u minuti), pa ostaje vremena za prelaz u pregledač i kratke pauze.

---

## 1. Priprema (dan prije ili sat prije snimanja)

### Aplikacija i podaci

1. Pokrenuti backend (u folderu `neurofocus-backend`):
   ```bash
   .venv/bin/python manage.py runserver 8000
   ```
2. Pokrenuti frontend kao produkcioni build, da se ne vidi razvojni indikator Next.js-a u uglu (u folderu `neurofocus`):
   ```bash
   npm run build
   ```
   ```bash
   npx next start -p 3000
   ```
3. Sintetički demo skup već je učitan (50 naloga `demo-NN@demo.neurofocus.test`). Ako ga treba vratiti u početno stanje (u folderu `neurofocus-backend`):
   ```bash
   DEMO_PASSWORD="<lozinka iz var/demo/demo-credentials.txt>" .venv/bin/python manage.py seed_demo --file var/demo/demo_dataset.json --reset
   ```

### Nalozi

| Uloga | Nalog | Gdje je lozinka |
|---|---|---|
| Demo korisnik (sintetički) | `demo-01@demo.neurofocus.test` | `neurofocus-backend/var/demo/demo-credentials.txt` (lokalno, nije u gitu) |
| Administrator | `admin@neurofocus.local` | `DEV_ADMIN_PASSWORD` u `neurofocus-backend/.env` (lokalno, nije u gitu) |

Lozinke se ne kucaju dok traje snimanje: prijaviti se unaprijed, prije nego što se pokrene snimanje ekrana.

> **Važno: admin otvarati na `http://127.0.0.1:8000/admin/`, ne na `localhost:8000`.**
> Pregledač dijeli kolačiće po imenu hosta, a ne po portu. Prijava u admin na `localhost:8000` zamijenila bi sesiju demo korisnika na `localhost:3000`, pa bi aplikacija odjednom prikazivala admin nalog. Sa `127.0.0.1` obje sesije rade istovremeno (provjereno).

### Kartice u pregledaču (Chrome ili Safari, ovim redom)

| # | Adresa | Stanje prije snimanja |
|---|---|---|
| 1 | `http://localhost:3000/dashboard` | prijavljen `demo-01`; skrolovano na vrh |
| 2 | `http://localhost:3000/training` | biblioteka sa 12 vježbi |
| 3 | `http://localhost:3000/training/stroop` | izabran nivo **Srednji**, vježba nije pokrenuta |
| 4 | `http://localhost:3000/training/flanker` | **unaprijed odrađena** vježba Flanker, Početni (oko 40 s); ostaviti otvoren ekran rezultata sa oznakom „Provjereno na serveru“ |
| 5 | `http://localhost:3000/insights` | u „Istoriji vježbi“ izabrana vježba **Stroop izazov**, skrolovano do „Trend na jednoj postavci“ |
| 6 | `http://127.0.0.1:8000/admin/?range=30` | prijavljen admin; kontrolna tabla, 30 dana |
| 7 | `http://127.0.0.1:8000/admin/exercises/exerciseresult/?q=demo.neurofocus.test` | lista rezultata; otvoriti prvi rezultat i skrolovati do „Pokušaji“ |

Kartica 4 dodaje jedan pravi rezultat demo nalogu `demo-01`; to je u redu i odgovara onome što se priča.

### Ekran i snimanje

- Rezolucija snimka 1920 × 1080; zum pregledača 100 %; sakriti traku sa obilježivačima.
- Uključiti „Ne uznemiravaj“ (bez obavještenja tokom snimanja).
- PowerPoint u režimu prikaza slajdova (Slide Show); bilješke govornika mogu biti na drugom ekranu (Presenter View).
- Snimanje: QuickTime (Datoteka → Novi snimak ekrana) ili OBS, uz mikrofon. Ako govorite sa dva računara, snimite zajedno u istoj prostoriji ili preko poziva, pa jedan od vas dijeli ekran.
- Jednom proći cijeli scenario naglas sa štopericom prije pravog snimka.

---

## 2. Scenario po segmentima

| Vrijeme | Ko govori | Šta je na ekranu | Radnja |
|---|---|---|---|
| 0:00–0:30 | **Marko** | PowerPoint, slajd 1 (ideja, snimak kontrolne table) | Bez klikova; pokazivač na snimak kad se pominju vježbe. |
| 0:30–1:15 | **Marko** | Slajd 2 (tri vrste podataka, dijagram toka) | Kod „Aplikacija generiše…“ pokazati karticu 1, kod „Korisnik daje…“ karticu 2, kod „izvedene metrike“ karticu 3. Kod „šalje se Django REST API-ju“ pratiti strelice dijagrama slijeva nadesno. |
| 1:15–2:05 | **Kristan** | Slajd 3 (osam koraka, metrike, arhitektura) | Pokazivačem pratiti korake 1–8; kod „Glavne metrike“ preći na desnu karticu; kod „svih dvanaest vježbi“ pokazati okvir „12 / 12“. |
| 2:05–2:40 | **Kristan** | Slajd 4 (zahtjevi) | Lijeva kolona pa desna; na kraju pokazati red „Planirano“. Rečenica „Marko će pokazati aplikaciju.“ |
| 2:40–2:45 | – | Prelaz | Marko izlazi iz prikaza slajdova (Esc) i prebacuje se na pregledač, kartica 1. |
| 2:45–2:52 | **Marko** | Kartica 1: kontrolna tabla | „Ovo je stvarna aplikacija… pedeset simuliranih naloga. Na početnoj strani…“ – lagano skrolovati do „Vaš napredak“. |
| 2:52–2:57 | **Marko** | Kartica 2: biblioteka | „U biblioteci je dvanaest vježbi u četiri oblasti.“ |
| 2:57–3:07 | **Marko** | Kartica 3: Stroop | Kliknuti „Počni vježbu“, odgovoriti na 3–4 riječi tasterima 1–4 („bira se boja slova…“), pa kliknuti „Prekini“ (ništa se ne čuva). |
| 3:07–3:13 | **Marko** | Kartica 4: rezultat Flankera | „Posle vježbe korisnik dobija rezultat koji je server nezavisno provjerio…“ – pokazati oznaku „Provjereno na serveru“. |
| 3:13–3:18 | **Marko** | Kartica 5: Napredak i uvidi | „…a u Napretku vidi istoriju i trend na istoj postavci.“ |
| 3:18–3:25 | **Marko** | Kartice 6 i 7: Unfold | Kartica 6 (kontrolna tabla, grafikoni), pa kartica 7 (pokušaji jednog rezultata). |
| 3:25–3:28 | – | Prelaz | Marko se vraća u PowerPoint, slajd 6. |
| 3:28–3:45 | **Kristan** | Slajd 6 (status) | Bez klikova. „Hvala na pažnji.“ Zaustaviti snimanje 1–2 s kasnije. |

Ako demonstracija zapne (npr. stranica se sporo učita), Marko se odmah vraća na **slajd 5**, koji sadrži iste prikaze kao stvarne snimke ekrana, i izgovara isti tekst.

---

## 3. Provjera pet obaveznih tema

| Obavezna tema | Gdje se pokriva | Ko |
|---|---|---|
| 1. Načelna ideja projekta | Slajd 1, 0:00–0:30 | Marko |
| 2. Izvori i tipovi podataka (izvor, učestalost, mehanizmi) | Slajd 2, 0:30–1:15 | Marko |
| 3. Metodologija obrade podataka | Slajd 3, 1:15–2:05 | Kristan |
| 4. Korisnički zahtjevi (funkcionalni i nefunkcionalni) | Slajd 4, 2:05–2:40 | Kristan |
| 5. Nacrt finalne ideje (demonstracija) | Aplikacija uživo, rezerva slajd 5, 2:40–3:25 | Marko |
| Tehnički aspekti | Slajdovi 2 i 3 (REST API, Django, PostgreSQL, bodovanje na serveru), demonstracija admina | oba |

---

## 4. Poslije snimanja

1. Pogledati cijeli snimak: da li se čuju oba govornika, da li je trajanje ispod 4:00 i da li se na ekranu ne vidi nijedna lozinka, `.env` fajl ni nepovezani nalozi.
2. Izvesti video (MP4, 1080p).
3. Postaviti ga na javno dostupnu adresu i upisati je u `NeuroFocus_Predaja.txt` (uputstvo je u tom fajlu).
