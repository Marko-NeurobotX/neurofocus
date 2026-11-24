# NeuroFocus – tehničko objašnjenje

Interni dokument za tim (Marko Šćepanović, Kristan Krivaćević): kako je projekat stvarno implementiran, sa putanjama do koda, radi pripreme za pitanja na odbrani. Ništa iz ovog dokumenta ne mora ući u video od četiri minuta.

Repozitorijumi:
- frontend: `~/Projects/neurofocus` (Next.js)
- backend: `~/Projects/neurofocus-backend` (Django)

Putanje ispod počinju od korijena odgovarajućeg repozitorijuma.

NeuroFocus **nije medicinski alat**. Ne postavlja dijagnoze, nema zbirnu „ocjenu mozga“ i ne tvrdi da vježbe poboljšavaju kognitivne sposobnosti. Mjeri učinak na zadacima i poredi ga samo sa ranijim pokušajima iste osobe na istoj postavci.

---

## 1. Arhitektura u jednoj slici

```
Pregledač (korisnik)                                    Server
┌──────────────────────────────────┐   HTTPS, JSON   ┌───────────────────────────────┐
│ Next.js 16 · React 19 · TS       │ ──────────────▶ │ Django 6 · Django REST        │
│ • generatori zadataka (TS)       │  /api/v1/…      │   Framework                   │
│ • mjerenje vremena reakcije      │  sesijski       │ • validacija                  │
│ • početno bodovanje              │  kolačić + CSRF │ • nezavisno bodovanje (Python)│
│ • lokalni red (IndexedDB)        │ ◀────────────── │ • analitika                   │
└──────────────────────────────────┘                 │ • Django Unfold (admin)       │
                                                     └──────────────┬────────────────┘
                                                                    │ ORM
                                                     ┌──────────────▼────────────────┐
                                                     │ PostgreSQL 18                 │
                                                     └───────────────────────────────┘
```

- **Isto porijeklo (same origin).** Pregledač razgovara samo sa jednim domenom.
  - U razvoju Next.js prosljeđuje `/api/*` Djangu (`next.config.ts`, `rewrites`).
  - U produkciji to radi nginx (`neurofocus-backend/deploy/nginx.conf.example`).
  - Zato su kolačići „first-party“ i ne treba CORS.
- **Bez naloga aplikacija radi lokalno.** Gost čuva sve u `localStorage`, a uz prijavu ista prodavnica podataka čita i piše preko HTTP repozitorijuma (`src/data/store.ts`, `src/data/adapters/http.ts`).

---

## 2. Vrste podataka (najčešće pitanje)

| Vrsta | Šta je to | Ko je proizvodi | Primjer | Gdje se čuva |
|---|---|---|---|---|
| **Sirovi (primarni) podaci** | Ono što je korisnik uradio, po pokušaju | korisnik | pritisnuti taster `green`, vrijeme 554 ms | `ExerciseTrial` (`response`, `rt_ms`, `input`) |
| **Generisani stimulusi** | Šta je prikazano i šta se očekuje | generator zadatka u pregledaču | riječ „ZELENA“ ispisana zelenom bojom; očekivani odgovor `green` | `ExerciseTrial` (`stimulus`, `stimulus_data`, `expected`, `condition`) |
| **Prikupljeni odgovori sa ishodom** | Odgovor uparen sa očekivanim | `recordTrial()` u pregledaču | `correct: true`, `outcome: "correct"`, `anticipation` | `ExerciseTrial` (`correct`, `outcome`, `anticipation`) |
| **Izvedene statističke metrike** | Računaju se iz pokušaja jedne sesije | frontend, a zatim nezavisno server | tačnost 0,917; medijan RT 675 ms; interferencija 72 ms | `ExerciseResult.metrics` (klijent) i `server_metrics` (server) |
| **Agregirane analitičke informacije** | Zbirovi preko više sesija, dana ili korisnika | Django na zahtjev | broj vježbi po danu, trend na jednoj postavci, aktivni korisnici | ne čuvaju se; računaju se upitima nad PostgreSQL-om |

Stvaran zapis jednog pokušaja iz baze (demo nalog `demo-01`, Stroop, srednji nivo):

```json
{
  "index": 3, "block": 0, "condition": "congruent",
  "stimulus": "word=green;ink=green",
  "stimulusData": { "ink": "green", "word": "green", "colors": 4 },
  "responseMode": "choice", "scored": true,
  "expected": "green", "response": "green", "correct": true,
  "rtMs": 554, "outcome": "correct", "input": "keyboard"
}
```

Rezultat te sesije:
- `configKey = "stroop|default|intermediate|-"`, `taskVersion = 1`
- 36 pokušaja, tačnost 0,9167, medijan RT 675 ms
- metrike: `rtCongruent` 582, `rtNeutral` 663, `rtIncongruent` 735, `interference` 72 (nekongruentne minus neutralne), `facilitation` 81
- `validation.status = "verified"`

**Nema spoljnog skupa podataka i nema AI modela.** Svi podaci nastaju u aplikaciji. Demo podaci (odjeljak 15) su sintetički i jasno označeni.

---

## 3. Frontend (Next.js)

- **Stack:** Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, Recharts.
- **Rute** (`src/app/`): `/` (dobrodošlica), `/onboarding`, `/dashboard`, `/training`, `/training/[exercise]`, `/training/programs/[program]`, `/focus`, `/balance`, `/insights`, `/settings`, `/science`, `/account`, `/account/reset`.
- **Ugovori podataka** su u `src/domain/types.ts`:
  - `ExerciseResult` (šema 3), `TrialRecord`, `FocusSession`, `DistractionEvent`, `Profile`, `Preferences`;
  - Django koristi ista imena polja (camelCase u JSON-u).
- **Katalog vježbi** je u `src/domain/exercises.ts`:
  - oblasti, nivoi, varijante i opcije;
  - `TASK_VERSIONS`: verzija koda zadatka; mijenja se kad god bi isti seed dao drugačije pokušaje ili rezultate;
  - `configKey(...)`, npr. `memory-grid|reverse|advanced|speed=fast`.
- **Prodavnica podataka** (`src/data/store.ts`) bira repozitorijum:
  - `LocalStorageRepository` za gosta;
  - HTTP repozitorijum (`src/data/adapters/http.ts`) za prijavljenog korisnika.
- **API klijent** (`src/data/api.ts`) prevodi HTTP greške u kategorije (`network`, `server-unavailable`, `auth-expired`, `invalid`, `conflict` …), da korisnik nikad ne vidi pogrešnu poruku (`src/data/errors.ts`).

## 4. Generatori vježbi

Svi su u `src/lib/exercises/`. Zajednički okvir je `engine.ts`:

- **`Trial`** opisuje jedan prikaz:
  - `stimulus`, `expected` (tačan odgovor ili `null` za uzdržavanje), `condition`;
  - prozor za odgovor `windowMs`, trajanje stimulusa, interval između pokušaja;
  - za adaptivne nivoe `level`.
- **`TrialSession.next(ctx)`** je čista funkcija istorije: za istu istoriju vraća isti sljedeći pokušaj. Zato pauza može odbaciti započeti pokušaj i ponoviti ga bez promjene niza.
- **`DiscreteLogic`**: `params(level, variant, options)`, `session(params, seed)`, `practice(...)`, `score(records, params)`.
- **Nasumičnost sa seedom** (`rng.ts`): `mulberry32(seed)` i `substream(seed, ...)`. Svaka sesija se može reprodukovati iz svog seeda.
- Raspon i niz (`recall.ts`) imaju poseban runner, jer je odgovor cijeli niz dodira.

| Vježba | Oblast | Primarna metrika | Adaptivno |
|---|---|---|---|
| Stroop izazov | pažnja | `interference` (nekongruentne − neutralne, ms) | broj boja po bloku |
| Vizuelna pretraga | pažnja | nagib RT po broju elemenata ili `rtPresent` | veličina prikaza po bloku od 8 |
| Održana pažnja (SART) | pažnja | `commissionRate` | – (samo fiksni nivoi) |
| Memorijska mreža (Corsi) | memorija | `span` (Kessels) ili `threshold` (stepenice) | 1-gore/1-dolje, 14 pokušaja |
| N-back | memorija | `accuracy` ili `meanN` | n po bloku |
| Pamćenje niza | memorija | `span` ili `threshold` | 1-gore/1-dolje |
| Go/No-Go | kontrola | `commissionRate` | vjerovatnoća „go“ po bloku od 20 |
| Promjena zadatka | kontrola | `switchCost` (ms) | interval znaka po bloku od 16 |
| Flanker | kontrola | `interference` (ms) | razmak susjeda po bloku od 15 |
| Uparivanje simbola | brzina | `correctPerMinute` (60 s) | dužina niza po bloku od 10 |
| Promjena pravila | brzina/fleksibilnost | `categories` | – (samo fiksni nivoi) |
| Prepoznavanje obrazaca | brzina/rezonovanje | `accuracy` | broj pravila (2 tačna → +1, greška → −1) |

## 5. Bilježenje pokušaja

`recordTrial()` (`src/lib/exercises/engine.ts`) od prikazanog pokušaja i odgovora pravi `TrialRecord`:

- **Ishodi po vrsti odgovora:**
  - izbor (`choice`): `correct` / `incorrect` / `timeout`;
  - detekcija (`detection`, odgovori ili se uzdrži): `hit` / `miss` / `false-alarm` / `correct-rejection`;
  - raspon (`recall`): `correct` / `incorrect`.
- **Preuranjen odgovor:** `anticipation: true` ako je odgovor brži od 150 ms. Takav odgovor se ne broji u statistiku vremena.
- **Ulaz:** tastatura, miš, dodir ili olovka; bilježi se u `input`.
- **Bodovani pokušaji:** `scored: false` imaju samo „zagrijavanje“ u N-backu.
- **Tačnost** je uvijek tačni ÷ bodovani pokušaji (`trialAccuracy`).

## 6. Mjerenje vremena reakcije

U `src/components/training/engine/trial-runner.tsx`:

1. Stimulus se iscrta.
2. Tek u sljedećem `requestAnimationFrame` poziva se `markOnset()`, koji zapiše `performance.now()`. Mjerenje počinje kada je stimulus zaista na ekranu, a ne kada je React odlučio da ga prikaže.
3. Na odgovor (`pointerdown` ili taster) RT = `performance.now() − onset`; čuva se zaokružen na milisekundu.
4. Ako se tab sakrije ili korisnik pauzira, započeti pokušaj se odbacuje i broji kao prekid. Aktivno vrijeme isključuje pauze.

Ograničenja mjerenja: osvježavanje ekrana (npr. 16,7 ms pri 60 Hz), kašnjenje tastature i ekrana. Zato poređenje ima smisla unutar istog uređaja i iste postavke, a ne između različitih ljudi.

## 7. Komunikacija preko REST API-ja

Svi endpointi su pod `/api/v1/`. Šema je dostupna na `/api/schema/` i `/api/docs/` (Swagger), a generiše je drf-spectacular.

| Endpoint | Svrha |
|---|---|
| `auth/csrf/`, `auth/register/`, `auth/login/`, `auth/logout/` | sesija |
| `auth/password-reset/` i `…/confirm/` | zaboravljena lozinka |
| `me/`, `me/profile/`, `me/preferences/`, `me/state/`, `me/export/`, `me/consent/` | nalog, lagani početni podaci, izvoz, pristanak |
| `exercise-results/` | slanje rezultata (POST) i istorija (paginirano, filteri) |
| `focus-sessions/`, `distractions/`, `program-runs/` | fokus, ometanja, programi |
| `analytics/overview/`, `activity/`, `trend/`, `distractions/` … | analitika naloga |

**Kada nastaje zapis:**
- Ništa se ne preuzima periodično.
- Zapis se pravi kada korisnik završi vježbu ili sesiju fokusa, ili kada zabilježi poriv, i odmah se šalje.
- Analitika se računa svaki put kada se otvori stranica.

## 8. PostgreSQL model podataka

| Aplikacija | Model | Najvažnija polja |
|---|---|---|
| accounts | `User` | UUID ključ, prijava emailom |
| accounts | `Profile` | ime, ciljevi, vremenska zona, ogledalo pristanka, `staff_note` (nikad kroz API) |
| accounts | `ConsentDocument`, `ConsentEvent` | verzionisan tekst pristanka; istorija odluka (samo dodavanje) |
| exercises | `ExerciseDefinition`, `ExerciseTaskVersion`, `ExerciseConfiguration` | katalog, verzije koda (`server_scoring`), jedinstveni `config_key` |
| exercises | `ExerciseResult` | klijentski UUID kao ključ, `metrics`, `server_metrics`, `validation_status`, `payload_sha256`, indeksi korisnik/vježba/vrijeme |
| exercises | `ExerciseTrial` | jedan red po pokušaju, jedinstveno (rezultat, indeks) |
| analytics | `FocusSession`, `DistractionEvent` | sesije fokusa; prekidi i porivi |
| exercises | `ProgramRun` | napredak kroz program vježbanja |

Rezultat i svi njegovi pokušaji upisuju se u **jednoj transakciji**; pokušaji se ubacuju zajedno (`bulk_create`). Kod je u `apps/exercises/submission.py`.

## 9. Validacija i nezavisno bodovanje na serveru

Tok obrade jednog `POST /api/v1/exercise-results/`:

1. **Oblik** (`apps/exercises/serializers.py`):
   - polja i tipovi;
   - ishod mora odgovarati vrsti odgovora;
   - indeksi su jedinstveni;
   - `accuracy` mora biti tačni ÷ bodovani;
   - `source` mora biti `"user"` (demo primjeri iz aplikacije se ne primaju).
2. **Smisao** (`semantic_problems` u `apps/exercises/submission.py`):
   - `check_params`: parametri moraju odgovarati nivou, varijanti i opcijama;
   - `check_trials`: svaki pokušaj mora biti dosljedan, npr.:
     - Stroop: `expected` je boja mastila;
     - N-back: meta zaista ponavlja stavku od prije n;
     - Rule Shift: pravilo se ponovo izvodi iz ranijih odgovora;
     - span zadaci: dužina niza slijedi postupak;
     - na adaptivnim nivoima korak se mora poklopiti sa pravilom.
   - Kontradikcija daje **400** sa opisom. Neispravni parametri nikad ne daju 500 (testirano i nasumično).
3. **Ponovno računanje** (`apps/exercises/scoring/`, po modul za svaku vježbu):
   - `score()` je Python port TypeScript bodovanja: JavaScriptovo zaokruživanje (`js_round`) i sabiranje slijeva nadesno (`js_sum`);
   - `verify()` poredi svaku metriku sa klijentovom, uz toleranciju 1e-9.
   - Status:
     - `verified`: sve se poklapa;
     - `mismatch`: pokušaji su dosljedni, ali brojevi nisu; čuvaju se obje verzije i razlike;
     - `unverified`: za tu verziju zadatka još nema porta.
   - Danas svih **12 vježbi (verzija 1)** ima port.
4. **Idempotentnost:**
   - isti UUID sa istim sadržajem (SHA-256 kanonskog JSON-a) vraća postojeći zapis (200), bez duplikata;
   - isti UUID sa drugim sadržajem, ili tuđi UUID, daje 409.

Kako znamo da su portovi tačni:
- **Golden fixture-i:** frontend svojim kodom izvozi stotine sesija (`tests/export-golden-fixtures.test.ts` → `neurofocus-backend/tests/fixtures/*_golden.json`), a backend ih mora reprodukovati tačno.
- **Rezultati migrirani iz šeme 2** (`*_from_v2.json`).
- **Ugovor konfiguracija:** svih 117 konfiguracija koje ekran može poslati (`configurations.json`).

## 10. Analitika

**Korisnička analitika** (`apps/analytics/services.py`, endpointi u `apps/analytics/urls.py`):
- pregled: broj vježbi, minuti fokusa, aktivni dani, niz dana, status provjere;
- aktivnost po danu ili sedmici, u vremenskoj zoni korisnika;
- trend jedne postavke;
- obrasci ometanja po okidaču i dobu dana;
- programi.

Pravila:
- **Poređenje samo unutar istog `configKey` i `taskVersion`.** Nema zbirne ocjene i nema procenta poboljšanja.
- Trend postoji tek od 2 uporediva rezultata.
- Agregacija ide upitima u bazi (Django ORM: `Count`, `Min`, `Max`, `TruncDate`), a medijani i serije u Pythonu.

**Administratorska tabla** (`apps/analytics/dashboard.py`, funkcija `admin_stats(days)`) za 7, 14 ili 30 dana pokazuje:
- registrovane, aktivne i nove korisnike;
- rezultate po danu i po vježbi;
- statuse provjere;
- statistiku fokus sesija i programa;
- broj korisnika sa važećim pristankom.

## 11. Autentikacija i dozvole

- **Sesija:**
  - Django sesijski kolačić je HttpOnly, `SameSite=Lax`, a u produkciji `Secure`;
  - nijedan token nije u `localStorage`;
  - svaki POST, PUT, PATCH ili DELETE traži zaglavlje `X-CSRFToken`.
- **Ograničenja zahtjeva (throttle):**
  - prijava i registracija 10/min po IP adresi;
  - zahtjev za reset lozinke 5/h po IP adresi i najviše 3/h po adresi;
  - slanje rezultata 120/h po korisniku.
- **Reset lozinke** (`apps/accounts/password_reset.py`):
  - jednokratan i vremenski ograničen token (Django `default_token_generator`, 1 h);
  - isti odgovor bez obzira na to da li nalog postoji.
- **Izolacija korisnika:** svaki API upit je filtriran po `request.user`. Tuđi rezultat daje 404 ili 409 i nikad se ne vidi.
- **Uloge u adminu** (`apps/accounts/roles.py`):
  - „Istraživač“: rezultati, pokušaji i istraživački izvoz, bez bilješki i profila;
  - „Podrška“: nalozi i profili, bez podataka o vježbanju;
  - osjetljive bilješke traže posebnu dozvolu `view_sensitive_notes`.

## 12. Rad bez interneta (sinhronizacija)

Kod je u `src/data/outbox.ts` i `src/data/sync.ts`, a opis u `docs/SYNC.md`.

- **Lokalni red:** ako server nije dostupan, zapis ide u IndexedDB red tog naloga (polje vlasnika). Korisnik vidi oznaku „Čeka slanje“.
- **Ponovni pokušaji:** šalje se najstarije prvo, sa razmakom od 2 s koji se udvostručava do 5 min.
- **Bez duplikata:** klijentski UUID-ovi i idempotentni endpointi sprečavaju duplikate i pri ponovnom slanju posle zatvorenog taba.
- **Jedan pošiljalac:** Web Locks zaključavanje znači da šalje samo jedan tab.
- **Istekla sesija:** zapisi čekaju dok se isti korisnik ponovo ne prijavi. Mrežna greška nikad ne pretvara korisnika u gosta.

## 13. Django Unfold administracija

- **Kontrolna tabla:** brojevi, grafikoni (aktivnost po danima, rezultati po vježbi), provjera rezultata, istraživanje (važeći pristanak), programi, nedavne registracije.
- **Liste rezultata, pokušaja, fokus sesija i ometanja** su samo za čitanje, sa filterima (vježba, težina, verzija, status, važeći pristanak, datum) i pretragom.
- **Detalji rezultata:** svi parametri, klijentske i serverske metrike, i svi pokušaji kao tabela (`TrialInline`).
- **Istraživački CSV izvoz** uključuje samo korisnike sa važećim pristankom, pod pseudonimom `p-…` (HMAC), nikad email ili ime. Baner pokazuje koliko je zapisa izostavljeno. Detalji su u `neurofocus-backend/docs/RESEARCH_EXPORTS.md`.

## 14. Pristanak za istraživanje i privatnost

- **Pristanak je odvojen od korišćenja aplikacije i nikad se ne daje automatski.**
  - Tekst je verzionisan (`ConsentDocument`, trenutno `2026-11-v1`).
  - Svaka odluka se trajno bilježi (`ConsentEvent`).
  - Pristanak važi samo za trenutnu verziju teksta.
  - Kod je u `apps/accounts/consent.py`.
- **Povlačenje:** korisnik ga može povući u svakom trenutku; tada se njegovi zapisi isključuju iz budućih izvoza. Već preuzet CSV se ne može povući; to je dokumentovano ograničenje.
- **Pseudonimizacija nije anonimizacija:** kombinacija vremena i rezultata teoretski može otkriti osobu. Zato izvoz ide samo osobama sa ulogom istraživača.
- **Izvoz i brisanje:** korisnik može izvesti sve svoje podatke (`me/export/`) i obrisati nalog sa svim podacima (`DELETE me/`).

## 15. Sintetički demo skup podataka

Za snimke i demonstraciju napravljen je **sintetički** skup od 50 simuliranih naloga. To nisu stvarne osobe ni stvarni podaci.

**Kako je napravljen:**
1. Frontend generator `tests/export-demo-dataset.test.ts` koristi iste generatore zadataka i isto bodovanje kao aplikacija; samo su odgovori simulirani (`tests/helpers/simulate.ts`).
2. Simulirani učesnici se razlikuju po stopi grešaka (oko 76–95 % tačnih) i brzini.
3. Postoji blagi parametar vježbanja: greške opadaju do 20 % kroz period. To je osobina simulacije, a ne nalaz.
4. Komanda `manage.py seed_demo --file … [--reset | --remove]` (`apps/accounts/management/commands/seed_demo.py`) šalje svaki rezultat kroz istu validaciju i nezavisno bodovanje kao API.

**Kako je označen:**
- domen `@demo.neurofocus.test`;
- ime „Demo NN“;
- interna bilješka „SINTETIČKI DEMO NALOG“;
- lozinka postoji samo ako se zada `DEMO_PASSWORD`.

**Stanje baze u trenutku snimanja ekrana (24. 11. 2026):**

| Stavka | Vrijednost |
|---|---|
| Demo naloga | 50 (5–26 rezultata po nalogu) |
| Rezultata vježbi | 699 = 698 generisanih + 1 Flanker sesija odrađena u pregledaču za snimak rezultata |
| Status provjere | 699 `verified`, 0 `mismatch`, 0 `unverified` |
| Pokušaja (redova u `ExerciseTrial`) | 28.676 |
| Fokus sesija / ometanja i poriva | 185 / 422 |
| Period | 28. 10. – 24. 11. 2026. |
| Važeći pristanak (sintetički) | 31 od 50 |
| Medijan tačnosti / medijan RT po rezultatu | 82,5 % / 653 ms |

Admin tabla pokazuje **51** registrovanog korisnika: 50 demo naloga i jedan raniji testni nalog (`@example.test`), koji nije dio demo skupa. Na snimcima za slajdove taj red je izostavljen isijecanjem slike, a ne izmjenom podataka.

## 16. Testovi

| Skup | Broj | Šta pokriva |
|---|---|---|
| Backend `pytest` | 943 | API, validacija, bodovanje svih 12 vježbi (golden), analitika, admin, pristanak, reset lozinke, produkciona podešavanja |
| Frontend `vitest` | 267 (+19 preskočenih izvoza fixture-a) | generatori, bodovanje (snapshot), skladištenje, sinhronizacija sa lažnim serverom, migracije |
| Playwright (pregledač) | 56 | svih 12 vježbi kroz pregledač → Django → PostgreSQL → admin, rad bez interneta, istekla sesija, dva taba, mobilni prikaz |

Ukupno 1.266 automatskih testova (stanje 25. 11. 2026, isti broj je na slajdu 6). Uz to se provjeravaju TypeScript, ESLint, Django `check`, migracije i OpenAPI šema.

## 17. Ograničenja (naučna i tehnička)

**Naučna:**
- Rezultati na zadacima nisu mjera inteligencije ni dijagnoza.
- Poboljšanje na vježbi ne dokazuje poboljšanje u svakodnevnom životu (transfer je u literaturi sporan).
- Zadaci su inspirisani poznatim paradigmama (Stroop, Flanker, Corsi, N-back, SART …), ali nisu standardizovani klinički testovi i nemaju norme.
- Sintetički podaci služe samo demonstraciji i ništa ne govore o stvarnim korisnicima.

**Tehnička:**
- Vrijeme reakcije zavisi od uređaja (ekran, tastatura); zato se poredi samo unutar iste postavke.
- Kod Pattern Recognition ćelije matrice se ne čuvaju, pa server provjerava strukturu, ali ne i crtež.
- Kod Rule Shift (verzija 1) na naprednom nivou `failureToMaintainSet` je uvijek 0, zbog kriterijuma 5; ispravka bi tražila novu verziju zadatka.
- Nema verifikacije email adrese.
- Ograničenja zahtjeva su po IP adresi; u učionici iza jednog NAT-a podesiti `THROTTLE_AUTH`.
- Aplikacija još nije postavljena na javni server; priprema je opisana u `neurofocus-backend/docs/DEPLOYMENT.md`.
