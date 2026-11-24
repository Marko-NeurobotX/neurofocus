# Snimci ekrana – NeuroFocus

Svi snimci su iz **stvarne aplikacije**: produkcioni build frontenda (`next build` + `next start`) na `localhost:3000` i Django na `:8000`. Napravljeni su 24. 11. 2026. skriptom `../tools/capture-screenshots.mjs` (rezolucija 1440 × 900, 2×).

**Prikazani podaci su SINTETIČKI**: 50 simuliranih naloga `demo-NN@demo.neurofocus.test` („Demo NN“), generisanih kodom zadataka same aplikacije uz simulirane odgovore (vidi `NeuroFocus_Tehnicko_Objasnjenje.md`, odjeljak 15). Korisnički snimci su sa naloga `demo-01`. Na snimcima nema lozinki ni stvarnih osoba.

| Fajl | Šta prikazuje |
|---|---|
| `01-dobrodoslica.png` | Početna strana za gosta |
| `02-uvodni-koraci.png` | Uvodni koraci (onboarding): šta aplikacija jeste i nije |
| `03-prijava-i-registracija.png` | Prijava i registracija, link za zaboravljenu lozinku |
| `04-kontrolna-tabla.png`, `04b-…-cijela.png`, `04c-…-napredak.png` | Korisnička kontrolna tabla, cijela strana, i dio „Vaš napredak“ |
| `05-biblioteka-12-vjezbi.png`, `05b-biblioteka-vjezbi.png` | Biblioteka svih 12 vježbi (cijela strana i prvi ekran) |
| `06-vjezba-stroop.png` | Stroop izazov: uputstvo, težina, opcije |
| `07-vjezba-memorijska-mreza.png` | Memorijska mreža: varijante, težina, brzina |
| `08-vjezba-podudaranje-simbola.png` | Uparivanje simbola |
| `09-vjezba-u-toku-stroop.png` | Stroop u toku, nekongruentan pokušaj („ŽUTA“ plavom bojom) |
| `10-vjezba-u-toku-memorijska-mreza.png` | Memorijska mreža u toku (polje svijetli) |
| `11-rezultat-vjezbe.png`, `12-rezultat-detalji-proba.png` | Rezultat Flankera sa oznakom „Provjereno na serveru“, ishodi pokušaja i detalji |
| `13-licna-analitika.png` … `13e-obrasci-ometanja.png` | Napredak i uvidi: učestalost (30 dana), istorija, trend na istoj postavci, obrasci ometanja |
| `14-fokus.png` | Duboki fokus (tajmer sesije) |
| `15-digitalni-balans.png` | Digitalni balans (bilježenje poriva) |
| `16-admin-pregled.png`, `16c-admin-pregled-grafikoni.png` | Django Unfold: kontrolna tabla (30 dana), brojevi, aktivnost po danima, rezultati po vježbi |
| `17-admin-korisnici.png` | Upravljanje korisnicima (filtrirano na demo domen) |
| `18-admin-rezultati-vjezbi.png` | Lista rezultata sa statusom provjere i banerom istraživačkog izvoza |
| `19-admin-rezultat-detalji.png`, `19b-admin-probe-rezultata.png` | Jedan rezultat: parametri i svi pokušaji |
| `20-admin-fokus-sesije.png` | Fokus sesije u adminu |
| `21-api-dokumentacija.png` | REST API dokumentacija (Swagger, drf-spectacular) |
| `22-api-odgovor-analitika.png` | Odgovor endpointa `GET /api/v1/analytics/overview/` (DRF prikaz) |

Napomene:
- Admin tabla broji 51 korisnika: 50 demo naloga i jedan raniji testni nalog koji nije dio demo skupa. Snimak `16c` je namjerno isječen iznad kartice „Nedavne registracije“, da se ne prikazuju adrese van demo skupa.
- Rezultat na `11` je jedna stvarna Flanker sesija odrađena u pregledaču na nalogu `demo-01`; zato admin prikazuje 699 rezultata (698 generisanih + 1).
