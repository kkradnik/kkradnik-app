# KK Radnik – klupska aplikacija

Aplikacija za trenere i upravu Košarkaškog kluba Radnik Križevci: trening grupe, dolasci, probna djeca, statusi, zahtjevi za registraciju i školske ispričnice.

**U ovom repozitoriju nema osobnih podataka i ne smiju se dodavati.** Podaci o djeci stoje u Google tablici kluba, a do njih se dolazi samo kroz prijavu.

## Dijelovi

| Mapa | Što je |
| --- | --- |
| `index.html`, `js/`, `css/`, `img/`, `fonts/` | Sučelje. Objavljuje ga GitHub Pages iz grane `main`. |
| `js/config.js` | Adresa poslužitelja i Google Client ID. Dok su prazni, aplikacija radi kao pregled s izmišljenim podacima. |
| `posluzitelj/Kod.gs` | Poslužitelj (Google Apps Script) vezan uz Google tablicu. Provjerava prijavu i ulogu, čita i upisuje podatke, šalje obavijesti, izrađuje PDF ispričnice. |

## Kako radi prijava

1. Korisnik se prijavi na Googleu i vrati u aplikaciju s potvrdom identiteta (ID token).
2. Poslužitelj potvrdu provjeri kod Googlea i traži e-mail u listu Korisnici.
3. Aplikacija dobiva ključ koji vrijedi 30 dana. Uloga i grupe čitaju se iz tablice pri svakom zahtjevu, pa promjena vrijedi odmah.

## Ispričnice

1. Trener u aplikaciji pošalje zahtjev, administratori dobiju e-mail s gumbom koji otvara zahtjev.
2. Nakon odobrenja poslužitelj za svakog sportaša kopira Google dokument **Predložak ispričnice**, popuni polja, spremi PDF u mapu **Ispričnice** i obriše radnu kopiju. Oba stoje u istoj mapi kao baza.
3. Trener PDF preuzima kroz aplikaciju, bez pristupa Google Driveu.

Polja predloška: `{{datum}}`, `{{dan izostanka}}`, `{{vašem učeniku}}`, `{{komu}}`, `{{ime}}`, `{{izostao}}`, `{{razlog}}`. Ostali tekst i izgled mogu se mijenjati izravno u dokumentu. **Predložak sadrži pečat i potpis, zato ne smije u ovaj repozitorij.** `img/primjer-ispricnice.pdf` je uzorak bez njih, za pregled s izmišljenim podacima.

## RP obrazac i izvoz u Excel

- Stupac *RP …* u listu Članovi sadrži oznake trening grupa za koje je sportaš prijavljen, npr. `G01, G03`. `postavi` stare oznake DA pretvara u grupu u kojoj dijete trenira.
- Administrator i uprava izvoze jednu grupu, sve sportaše (aktivni, pauza, bez statusa i ispisani) ili probnu djecu iz svih grupa. Kod izvoza jedne grupe naziv grupe je u nazivu datoteke i lista. Datoteka nastaje na uređaju (`js/izvoz.js`, `js/xlsx.js`) i ne sprema se na poslužitelj.

## Članarina

Redoslijed djeteta u obitelji i razlog izuzeća administrator upisuje na kartici djeteta (*Uredi članarinu*) ili u listu Članarine i izuzeća. Iznos računa formula prema pravilima u listu Postavke. Dogovoreni iznos upisuje se umjesto formule.

## Obavijesti e-poštom

Svaka promjena statusa ide svim administratorima i na adresu iz `POSTAVKE.KLUB_MAIL`. Zahtjevi idu administratorima, a odgovor na zahtjev treneru. Google s običnog računa dopušta 100 primatelja dnevno.

## Postavljanje

1. **Google Cloud** (klupski račun): Google Auth Platform → Clients → Create client → Web application. Pod *Authorized redirect URIs* upisati `https://app.kkradnik.hr/`. Client ID je upisan u `js/config.js` i `posluzitelj/Kod.gs`. Client secret se ne koristi.
2. **Apps Script** (klupski račun): u tablici Proširenja → Apps Script, zalijepiti `Kod.gs`, spremiti i pokrenuti `postavi`. Funkcija provjeri listove i stupce, postavi vremensku zonu, zaključa strukturu, doda stupce koji nedostaju, napravi mapu za ispričnice, uključi tjednu kopiju baze i u zapisnik ispiše tko sve može otvoriti tablicu.
3. **Objava**: Deploy → New deployment → Web app, *Execute as: Me*, *Who has access: Anyone*. Adresa koja završava na `/exec` ide u `js/config.js`.
4. **GitHub Pages**: Settings → Pages → Deploy from a branch → `main`, `/ (root)`, zatim Custom domain `app.kkradnik.hr`. Tek nakon toga u DNS dodati CNAME `app` → `kkradnik.github.io` i na kraju uključiti *Enforce HTTPS*.

## Promjena poslužitelja

Nakon izmjene `Kod.gs`: zalijepiti novi kod, zatim Deploy → **Manage deployments** → Edit → Version: *New version*. Tako adresa ostaje ista. (*New deployment* napravio bi novu adresu.)

## Font

Barlow, SIL Open Font License 1.1 (`fonts/OFL-Barlow.txt`).
