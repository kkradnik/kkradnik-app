# KK Radnik – klupska aplikacija

Aplikacija za trenere i upravu Košarkaškog kluba Radnik Križevci: trening grupe, dolasci, probna djeca, statusi, zahtjevi za registraciju i školske ispričnice.

**U ovom repozitoriju nema osobnih podataka i ne smiju se dodavati.** Podaci o djeci stoje u Google tablici kluba, a do njih se dolazi samo kroz prijavu.

## Dijelovi

| Mapa | Što je |
| --- | --- |
| `index.html`, `js/`, `css/`, `img/`, `fonts/` | Sučelje. Objavljuje ga GitHub Pages iz grane `main`. |
| `js/config.js` | Adresa poslužitelja i Google Client ID. Dok su prazni, aplikacija radi kao pregled s izmišljenim podacima. |
| `posluzitelj/Kod.gs` | Poslužitelj (Google Apps Script) vezan uz Google tablicu. Provjerava prijavu i ulogu, čita i upisuje podatke, šalje obavijesti. |

## Kako radi prijava

1. Korisnik se prijavi na Googleu i vrati u aplikaciju s potvrdom identiteta (ID token).
2. Poslužitelj potvrdu provjeri kod Googlea i traži e-mail u listu Korisnici.
3. Aplikacija dobiva ključ koji vrijedi 30 dana. Uloga i grupe čitaju se iz tablice pri svakom zahtjevu, pa promjena vrijedi odmah.

## Postavljanje

1. **Google Cloud** (klupski račun): Google Auth Platform → Clients → Create client → Web application. Pod *Authorized redirect URIs* upisati `https://app.kkradnik.hr/`. Client ID ide u `js/config.js` i `posluzitelj/Kod.gs`. Client secret se ne koristi.
2. **Apps Script** (klupski račun): u tablici Proširenja → Apps Script, zalijepiti `Kod.gs`, spremiti i pokrenuti `postavi`. Funkcija provjeri listove i stupce, postavi vremensku zonu, zaključa strukturu, uključi tjednu kopiju baze i u zapisnik ispiše tko sve može otvoriti tablicu.
3. **Objava**: Deploy → New deployment → Web app, *Execute as: Me*, *Who has access: Anyone*. Adresa koja završava na `/exec` ide u `js/config.js`.
4. **GitHub Pages**: Settings → Pages → Deploy from a branch → `main`, `/ (root)`. Kad DNS zapis `app` pokazuje na GitHub, upisati domenu `app.kkradnik.hr`.

## Promjena poslužitelja

Nakon izmjene `Kod.gs`: zalijepiti novi kod, zatim Deploy → **Manage deployments** → Edit → Version: *New version*. Tako adresa ostaje ista. (*New deployment* napravio bi novu adresu.)

## Font

Barlow, SIL Open Font License 1.1 (`fonts/OFL-Barlow.txt`).
