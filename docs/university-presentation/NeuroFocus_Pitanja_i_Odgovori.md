# NeuroFocus – moguća pitanja profesora i odgovori

Kratki, tehnički tačni odgovori za odbranu. Detalji i putanje do koda su u `NeuroFocus_Tehnicko_Objasnjenje.md`.

Pravilo za sve odgovore: **NeuroFocus nije medicinski ni dijagnostički alat.** Govorimo o rezultatima na zadacima, ne o „kognitivnim sposobnostima“ ni o „poboljšanju mozga“.

---

### 1. Zašto baš Next.js, Django i PostgreSQL?

- **Next.js i React** su za interaktivni, brz interfejs u pregledaču. Vježbe se izvršavaju lokalno, pa vrijeme reakcije ne zavisi od mreže.
- **TypeScript** hvata greške u ugovorima podataka.
- **Django sa Django REST Framework-om** daje gotovu autentikaciju, ORM, migracije, admin i zaštitu od CSRF-a, a Python je pogodan za statistiku.
- **PostgreSQL** daje transakcije, ograničenja jedinstvenosti, JSON polja za metrike i dobre agregacije.
- **Django Unfold** daje moderan admin bez pisanja posebnog panela.

### 2. Koje podatke prikupljate?

**Po svakom pokušaju:**
- šta je prikazano (stimulus) i tačan odgovor;
- šta je korisnik odgovorio i vrijeme reakcije;
- ishod (tačno, netačno, bez odgovora, preuranjeno);
- uređaj za unos (tastatura, miš, dodir).

**Po sesiji:**
- vježba, nivo, varijanta, verzija zadatka, seed;
- početak, kraj i prekidi;
- izračunate metrike.

**Ostalo:**
- sesije fokusa (cilj, trajanje, ocjena);
- zabilježena ometanja i porivi;
- profil (ime, ciljevi, vremenska zona);
- odluke o pristanku za istraživanje.

Ne prikupljamo lokaciju ni podatke o zdravlju, i ne koristimo trackere.

### 3. Da li koristite spoljni skup podataka ili AI model?

Ne. Svi podaci nastaju dok korisnik radi vježbe.
- Stimulusi se generišu u aplikaciji, iz seeda, pa se svaka sesija može reprodukovati.
- Rezultati se računaju determinističkim formulama.

Na snimcima smo koristili sintetički skup od 50 simuliranih naloga, jasno označen. Generisali smo ga istim kodom zadataka, a simulirani su samo odgovori.

### 4. Kako mjerite vrijeme reakcije?

U pregledaču, funkcijom `performance.now()`:
- Početak se bilježi tek u sljedećem `requestAnimationFrame` posle iscrtavanja stimulusa, dakle kad je stimulus zaista na ekranu.
- Kraj se bilježi na `pointerdown` ili pritisak tastera.
- Odgovori brži od 150 ms označavaju se kao preuranjeni i ne ulaze u medijan.
- Ako se tab sakrije, započeti pokušaj se odbacuje.

Preciznost je ograničena osvježavanjem ekrana i ulaznim uređajem (red veličine milisekundi do jednog frejma). Zato poredimo samo rezultate iste osobe na istoj postavci.

### 5. Kako se računa tačnost?

Tačnost = broj tačnih ÷ broj bodovanih pokušaja.
- „Zagrijavanje“ u N-backu nije bodovano.
- Server odbija rezultat kod kojeg se tačnost ne slaže sa pokušajima.

Pored tačnosti koristimo:
- **medijan vremena reakcije:** samo tačni odgovori, bez preuranjenih; otporniji je na ekstremne vrijednosti od prosjeka;
- **metriku same vježbe**, npr.:
  - Stroop interferencija = medijan RT za nekongruentne minus neutralne riječi;
  - raspon pamćenja kod Memorijske mreže;
  - stopa grešaka „na no-go“ kod Go/No-Go.

### 6. Kako radi provjera na serveru?

Klijent šalje sesiju sa svim pokušajima. Django tada:
1. **Provjerava oblik i smisao** (`check_params`, `check_trials`):
   - parametri odgovaraju nivou;
   - očekivani odgovor odgovara stimulusu;
   - adaptivni koraci slijede pravilo;
   - sesija je potpuna.
2. **Ponovo računa sve metrike** sopstvenim Python portom TypeScript bodovanja (isto zaokruživanje kao JavaScript) i poredi ih sa klijentom.
3. **Postavlja status:**
   - `verified`: sve se poklapa;
   - `mismatch`: brojevi se razlikuju; čuvaju se obje verzije i razlike;
   - `unverified`: nema porta za tu verziju zadatka.

Kontradiktoran zapis se odbija sa 400. Svih 12 vježbi ima port. Tačnost portova provjeravamo „golden“ testovima: frontend izvozi stotine sesija, a backend ih mora reprodukovati do 1e-9.

### 7. Kako se podaci čuvaju?

U PostgreSQL-u, kroz Django modele:
- `ExerciseResult` (jedna sesija) i `ExerciseTrial` (jedan red po pokušaju) upisuju se u jednoj transakciji;
- `FocusSession` i `DistractionEvent`;
- profil i pristanak.

Svaki rezultat ima klijentski UUID i otisak sadržaja (SHA-256), pa ponovljeno slanje ne pravi duplikat.

### 8. Šta se dešava bez interneta?

Zapis ide u lokalni red (IndexedDB) vezan za taj nalog, sa oznakom „Čeka slanje“.
- Kada se veza vrati, šalje se automatski: najstariji prvo, sa razmakom od 2 s koji raste do 5 min.
- Ako sesija istekne, zapisi čekaju dok se isti korisnik ponovo ne prijavi.
- Duplikate sprečavaju UUID-ovi; da dva taba ne šalju istovremeno, sprečava zaključavanje (Web Locks).

### 9. Kako štitite privatnost korisnika?

- **Prijava:** sesijski kolačić je HttpOnly, sa CSRF zaštitom i ograničenjem broja pokušaja prijave; nijedan token nije u `localStorage`.
- **Izolacija:** svaki API upit je filtriran po prijavljenom korisniku; tuđi podaci daju 404.
- **Pristanak za istraživanje:**
  - poseban, izričit, verzionisan, sa istorijom odluka;
  - može se povući;
  - aplikacija radi i bez njega.
- **Istraživački izvoz:**
  - samo korisnici sa važećim pristankom;
  - pod pseudonimom (`p-…`), bez emaila i imena;
  - dostupan samo ulozi „Istraživač“.
- **Kontrola korisnika:** može izvesti sve svoje podatke ili obrisati nalog sa svim podacima.
- **Produkcija** (pripremljeno): HTTPS, `Secure` kolačići, HSTS, tajne u varijablama okruženja.

### 10. Kako radi analitika?

Django računa analitiku na zahtjev:
- agregacije idu upitima nad PostgreSQL-om (brojanje po danu, vježbi, korisniku), a medijani i serije u Pythonu;
- korisnik vidi aktivnost, istoriju, trend na jednoj postavci i obrasce ometanja;
- administrator vidi aktivne korisnike, rezultate po vježbi, statuse provjere i statistiku fokusa.

Namjerno nemamo zbirnu „ocjenu“ ni procente poboljšanja. Rezultate poredimo samo unutar iste vježbe, težine i verzije zadatka, a trend prikazujemo tek od dva uporediva rezultata.

### 11. Zašto se rezultati porede samo „unutar iste postavke“?

Različite težine i varijante nisu isti zadatak; npr. memorijska mreža unazad je teža od mreže unaprijed. Kad bismo ih miješali, pad ili rast bi mogao biti posljedica promjene težine, a ne promjene učinka. Zato svaki rezultat nosi:
- `configKey`, npr. `stroop|default|intermediate|-`;
- `taskVersion` (verziju koda zadatka).

### 12. Koja su naučna ograničenja?

- Zadaci su inspirisani poznatim paradigmama (Stroop, Flanker, Corsi, N-back, SART), ali nisu standardizovani klinički testovi i nemaju norme.
- Ne mjerimo inteligenciju i ne postavljamo dijagnoze.
- Bolji rezultat na vježbi ne dokazuje bolju pažnju u svakodnevnom životu: transfer treninga je u literaturi sporan.
- Vrijeme reakcije zavisi od uređaja.
- Prikazani podaci su sintetički i ne govore ništa o stvarnim ljudima.

### 13. Kako ste testirali aplikaciju?

Automatski, na tri nivoa:
- **Backend (pytest):** API, validacija, golden testovi bodovanja za svih 12 vježbi, analitika, admin, pristanak, reset lozinke, produkciona podešavanja.
- **Frontend (Vitest):** generatori, bodovanje, sinhronizacija sa lažnim serverom, migracije.
- **Playwright u pravom pregledaču:**
  - svih 12 vježbi do baze i admina;
  - rad bez interneta, istekla sesija, dva taba;
  - mobilni prikaz.

Tačni brojevi testova su na slajdu 6.

### 14. Kako bi se aplikacija mogla proširiti?

- Pilot sa stvarnim volonterima, uz pristanak; tek tada imaju smisla stvarni statistički zaključci.
- Postavljanje na server: konfiguracija za nginx, gunicorn, HTTPS i rezervne kopije je već pripremljena.
- Nove vježbe ili nove verzije postojećih: svaka dobija svoj `taskVersion`, svoj port bodovanja i golden testove.
- Izvoz u formatu za statističke alate (R, SPSS) za istraživače.
- Mobilna aplikacija koja koristi isti REST API.

### 15. Šta bi se desilo kada bi neko poslao lažne rezultate preko API-ja?

Server ne vjeruje klijentu:
- Pokušaji moraju biti međusobno dosljedni i odgovarati pravilima zadatka; inače 400.
- Metrike se ponovo računaju, pa se izmišljen broj označava kao `mismatch`.
- Svaki korisnik može pisati samo u svoj nalog.
- Slanje rezultata je ograničeno na 120 po satu.

Ne možemo dokazati da je čovjek, a ne skripta, pritiskao tastere: dosljedno izmišljene pokušaje sistem ne može razlikovati od stvarnih. Zato je provjera tehnička (da li su brojevi tačno izračunati), a ne dokaz poštenja.
