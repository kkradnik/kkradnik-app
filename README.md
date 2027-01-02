# KK Radnik – klupska aplikacija

Aplikacija za trenere i administratore Košarkaškog kluba Radnik Križevci: trening grupe, dolasci, probna djeca, statusi, zahtjevi za registraciju i školske ispričnice.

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
3. Aplikacija dobiva ključ koji vrijedi 30 dana. Uloga i grupe čitaju se iz tablice pri svakom zahtjevu, pa promjena vrijedi odmah. Uloge su dvije: *Administrator* i *Trener*.

## Ispričnice

1. Trener u aplikaciji pošalje zahtjev, administratori dobiju e-mail s gumbom koji otvara zahtjev.
2. Nakon odobrenja poslužitelj za svakog sportaša kopira Google dokument **Predložak ispričnice**, popuni polja, spremi PDF u mapu **Ispričnice** i obriše radnu kopiju. Oba stoje u istoj mapi kao baza.
3. Trener PDF preuzima kroz aplikaciju, bez pristupa Google Driveu.

Administrator ispričnicu može izraditi i sam, bez zahtjeva trenera: *Zahtjevi → Ispričnice → Napravi ispričnicu* ili gumb na kartici djeteta. Odmah je izdana, obavijest se ne šalje, a trener te grupe vidi je u aplikaciji.

Polja predloška: `{{datum}}`, `{{dan izostanka}}`, `{{vašem učeniku}}`, `{{komu}}`, `{{ime}}`, `{{izostao}}`, `{{razlog}}`. Ostali tekst i izgled mogu se mijenjati izravno u dokumentu. **Predložak sadrži pečat i potpis, zato ne smije u ovaj repozitorij.** `img/primjer-ispricnice.pdf` je uzorak bez njih, za pregled s izmišljenim podacima.

## RP obrazac i izvoz u Excel

- Stupac *RP …* u listu Članovi sadrži oznake trening grupa za koje je sportaš prijavljen, npr. `G01, G03`. `postavi` stare oznake DA pretvara u grupu u kojoj dijete trenira.
- Administrator izvozi jednu grupu, sve sportaše (aktivni, pauza, bez statusa i ispisani) ili probnu djecu iz svih grupa. Kod izvoza jedne grupe naziv grupe je u nazivu datoteke i lista. Datoteka nastaje na uređaju (`js/izvoz.js`, `js/xlsx.js`) i ne sprema se na poslužitelj.

## Članarina

Djeca iste obitelji imaju istu oznaku u stupcu *Obitelj* lista Članarine i izuzeća (O001, O002…). Najstarije aktivno dijete je prvo, a djeca koja su ispisana ili na pauzi ne broje se. Redoslijed se ponovno računa kod svake promjene statusa, datuma rođenja ili obitelji i svake noći. Iznos računa formula prema listu Postavke; izuzeće znači 0 €, a dogovoreni iznos upisuje se umjesto formule. Obitelji se slažu na ekranu *Više → Članarine i obitelji* ili na kartici djeteta.

## Sportaši po RP-u

Trener vidi i sportaše iz drugih grupa koji su na RP obrascu njegove grupe (tab *Po RP-u*). Na treningu se bilježe kao gosti: samo kad dođu, nikad kao odsutni, i ne ulaze u postotak grupe. Dva treninga istog dana u dvije grupe su dva zapisa. Za isti datum sportaš može imati samo jednu ispričnicu.

## Promjena grupe i nova sezona

Kod promjene grupe staro članstvo dobiva status *Premješten*, a novo se otvara u drugoj grupi, pa dolasci ostaju uz grupu u kojoj su zabilježeni. *Započni novu sezonu* sprema arhivu baze, prazni RP obrasce, mijenja sezonu i od tog dana učitava samo nove treninge.

## Službene osobe, zapisnik i statistika

Vidi ih samo administrator: Grupe → *Službene osobe*.

- Listovi *Službene osobe*, *Zapisnik i statistika* i *Utakmice* nalaze se u bazi. Napravi ih `postavi`; dok ih nema, aplikacija na tom mjestu prikazuje napomenu.
- Uz utakmicu se biraju zapisničari i statističari. Natjecanja su u `Kod.gs` (`NATJECANJA`): `stat: true` znači da rade i statističari (Prva muška liga), a `vise: true` da se uz svakog zapisničara upisuje broj utakmica (MDK turnir). U listu *Utakmice* to piše kao `P0001:3`.
- Tko je zapisničar može raditi i statistiku i obrnuto, ali na istoj utakmici samo jednu funkciju.
- Naknade su u listu Postavke (*Naknada po utakmici - zapisničar / statističar*). Iznos se pamti uz svaku utakmicu, pa promjena naknade ne mijenja već upisane utakmice.
- Broj utakmica i naknada zbrajaju se iz upisanih utakmica tekuće sezone. Stupci „prije aplikacije” u starijim tablicama više se ne čitaju.

## Nova verzija u pregledniku

GitHub Pages dopušta pregledniku da datoteke 10 minuta koristi bez provjere. Zato `js/verzija.js` nakon učitavanja i pri povratku u aplikaciju uspoređuje datoteke s objavljenima i po potrebi jednom ponovno učita stranicu. Unos u tijeku ne prekida.

## Kalendar

Na početnoj je tjedni kalendar s terminima treninga i utakmicama u obje dvorane. Slaže ga `js/kalendar.js` iz tri lista baze, koje napravi `postavi`:

- *Termini treninga*: redovni tjedni raspored. Početni je u `RASPORED` u `Kod.gs`, a dalje ga administrator uređuje u aplikaciji (Više → *Promjena grupa i nova sezona*). Izmjena vrijedi od dana kad je upisana: stari redak dobije *Vrijedi do*, a novi *Vrijedi od*, pa prošli tjedni ostaju kakvi su bili.
- Dodatni trening za samo jedan dan je redak u istom listu kojem su *Vrijedi od* i *Vrijedi do* isti datum.
- *Izmjene termina*: otkazani ili premješteni pojedinačni termini.
- *Raspored utakmica*: trener upisuje utakmice svojih grupa, administrator svih ekipa. Domaća utakmica zauzima dvoranu, pa se treninzi u to vrijeme prikazuju kao zauzeti, a administratori dobivaju e-mail radi zapisničara.

Turnir je jedan redak u *Rasporedu utakmica*: stupac *Turnir* je `DA`, a *Utakmice turnira* sadrži po jedan redak za svaku utakmicu, npr. `10:00-11:00 | Radnik | Uzorak`. Početak i kraj turnira tada se računaju iz utakmica. Te stupce i vezu sa zapisnikom poslužitelj sam doda kad prvi put zatrebaju.

Klik na domaću utakmicu administratoru nudi upis zapisnika i statistike. Zapis u listu *Utakmice* vezan je stupcem *RasporedID* i preuzima datum iz kalendara. Smije se upisati i unaprijed: do dana utakmice je planiran i ne ulazi u naknade. Kad se utakmica premjesti, pomiče se i zapis; kad se obriše ili više nije domaća, planirani zapis se briše, a odigrani ostaje.

Klik na termin svoje grupe treneru otvara upis ili pregled dolazaka za taj dan, a administratoru to daje tipka *Prikaži dolaznost*. Termin i trening povezani su danom i grupom.

Trener uz termin čita se iz lista *Korisnici* (tko vodi grupu). Za ekipe koje nisu grupe u aplikaciji (`EKIPE`) upisuje se uz termin.

## Pravila kluba

Članarina, probno razdoblje i naknade nalaze se u listu *Postavke*. Administrator ih mijenja u aplikaciji (Više → *Pravila kluba*) ili izravno u stupcu Vrijednost. Nazivi u prvom stupcu i redoslijed prva tri retka moraju ostati isti, jer se na njih oslanjaju formule članarina.

## Dolasci u Excel

*Popis treninga → Izvezi dolaske u Excel* (administrator) izvozi jednu trening grupu za odabrano razdoblje od–do. List *Dolasci* je tablica sportaš × trening: ćelija sadrži 1 ili 0, a prikazuje se kao ✓ ili –, pa su zbrojevi i postotci formule. Siva prazna ćelija znači da sportaš tog dana nije bio na popisu grupe, npr. upisan je kasnije ili je već ispisan. Gosti po RP-u stoje ispod i ne ulaze u postotak. List *Treninzi* ima jedan redak po treningu s popisom odsutnih, a list *Po mjesecima* pojavljuje se kad razdoblje obuhvaća više mjeseci.

## Liječnički pregledi i datumi

Datum liječničkog upisuje samo administrator, skupno ili pojedinačno; trener ga vidi. Sva polja za datum idu redom dan, mjesec, godina (`js/datum.js`), neovisno o jeziku uređaja. U tablici je format `dd.mm.yyyy`.

## Obavijesti e-poštom

Zadano svaka promjena statusa ide svim administratorima i na adresu iz `POSTAVKE.KLUB_MAIL`, zahtjevi idu administratorima, a odgovor na zahtjev treneru. Administrator to mijenja u aplikaciji (Više → Korisnici i uloge → *Upravljaj e-mail obavijestima*), po ulozi ili za pojedinog korisnika. Postavke su u listu *Obavijesti* (DA, NE ili prazno = kao uloga); aplikacija ga napravi pri prvom spremanju. Popis obavijesti je `OBAVIJESTI` u `Kod.gs`. Google s običnog računa dopušta 100 primatelja dnevno.

## Postavljanje

1. **Google Cloud** (klupski račun): Google Auth Platform → Clients → Create client → Web application. Pod *Authorized redirect URIs* upisati `https://app.kkradnik.hr/`. Client ID je upisan u `js/config.js` i `posluzitelj/Kod.gs`. Client secret se ne koristi.
2. **Apps Script** (klupski račun): u tablici Proširenja → Apps Script, zalijepiti `Kod.gs`, spremiti i pokrenuti `postavi`. Funkcija provjeri listove i stupce, postavi vremensku zonu, zaključa strukturu, doda stupce koji nedostaju, napravi mapu za ispričnice, uključi tjednu kopiju baze i u zapisnik ispiše tko sve može otvoriti tablicu.
3. **Objava**: Deploy → New deployment → Web app, *Execute as: Me*, *Who has access: Anyone*. Adresa koja završava na `/exec` upisana je u `js/config.js`. Sve se radi pod klupskim računom: pokretanje `postavi` ili objava pod drugim računom slala bi obavijesti i spremala kopije s tog računa.
4. **GitHub Pages**: Settings → Pages → Deploy from a branch → `main`, `/ (root)`, zatim Custom domain `app.kkradnik.hr`. Tek nakon toga u DNS dodati CNAME `app` → `kkradnik.github.io` i na kraju uključiti *Enforce HTTPS*.

## Testna baza

Za isprobavanje bez stvarnih podataka aplikacija se privremeno usmjeri na drugu tablicu. Klupska baza i njezin poslužitelj ostaju netaknuti.

1. Pod klupskim računom napraviti novu, praznu Google tablicu, otvoriti Proširenja → Apps Script i zalijepiti `Kod.gs`.
2. Umjesto `postavi` pokrenuti **`napraviTestnuBazu`**. Napravi listove, izmišljenu djecu i treninge, primjer predloška i mapu *KK Radnik - TEST*, a korisnike prepiše iz klupske baze. U tablici koja nije prazna javlja grešku i ne mijenja ništa.
3. Objaviti kao Web app i novu adresu `/exec` upisati u `js/config.js`. Adresa klupske baze ostaje u komentaru pokraj nje.

U testnoj bazi piše *TESTNA BAZA* u zaglavlju, obavijesti imaju oznaku *TEST* i ne idu na adresu kluba, a tjedne kopije se ne rade. Povratak: vratiti adresu klupske baze u `js/config.js` i obrisati mapu *KK Radnik - TEST*. Ništa iz testne baze ne prenosi se u klupsku.

## Promjena poslužitelja

Nakon izmjene `Kod.gs`: zalijepiti novi kod, zatim Deploy → **Manage deployments** → Edit → Version: *New version*. Tako adresa ostaje ista. (*New deployment* napravio bi novu adresu.) Ako izmjena dodaje listove ili stupce, prije objave jednom pokrenuti `postavi`. Može se pokrenuti više puta: postojeće podatke ne dira.

## Font

Barlow, SIL Open Font License 1.1 (`fonts/OFL-Barlow.txt`).
