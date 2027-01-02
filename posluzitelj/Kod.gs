/**
 * KK Radnik – poslužitelj klupske aplikacije (Google Apps Script)
 *
 * Skripta je vezana uz Google tablicu s bazom (Proširenja → Apps Script).
 * Objavljuje se kao web aplikacija: "Izvrši kao: Ja", "Tko ima pristup: Bilo tko".
 * Adresa je time javna, ali svaki zahtjev mora imati valjanu prijavu, a podaci se
 * filtriraju ovdje, prema ulozi iz lista Korisnici.
 *
 * Nakon lijepljenja koda jednom pokrenuti funkciju postavi().
 */

var POSTAVKE = {
  CLIENT_ID: '236502472993-7u0m6bugoh0faptj8243q1penh5vsvmp.apps.googleusercontent.com', // javna oznaka, nije tajna
  APP_URL: 'https://app.kkradnik.hr/',    // adresa aplikacije, za poveznicu u obavijestima
  KLUB_MAIL: 'info@kkradnik.hr',          // uz administratore dobiva obavijest o svakoj promjeni statusa
  PREDLOZAK: 'Predložak ispričnice',      // Google dokument u istoj mapi kao baza
  MAPA_PDF: 'Ispričnice',                 // mapa za gotove PDF-ove, u istoj mapi kao baza
  ZONA: 'Europe/Zagreb',
  SESIJA_DANA: 30,
  KOPIJA_TJEDANA: 10
};

var STATUSI = ['Probni', 'Aktivan', 'Pauza', 'Ispisan', 'Nije nastavio'];
var PREMJESTEN = 'Premješten'; // staro članstvo nakon promjene grupe; ne bira se ručno, postavlja ga premjesti()
var ULOGE = ['Administrator', 'Trener'];
var FUNKCIJE = ['Zapisničar', 'Statističar', 'Zapisničar i statističar']; // što osoba obično radi; na utakmici se svatko može odabrati za oboje
// Natjecanja za upis utakmice. stat: uz zapisničare rade i statističari. vise: jedan zapis vrijedi kao više utakmica, za svakog zapisničara posebno.
var NATJECANJA = [{ naziv: 'Seniori - Prva muška liga', stat: true }, { naziv: 'Seniori - Druga liga', stat: false }, { naziv: 'MDK', stat: false }, { naziv: 'MDK turnir', stat: false, vise: true }];

// Obavijesti e-poštom. za: tko ih može primati ('Klub' je adresa KLUB_MAIL). Dok se ne isključe, šalju se svima navedenima.
// Zahtjev ne dobiva onaj tko ga je poslao, a odgovor na zahtjev dobiva samo on.
var OBAVIJESTI = [
  { id: 'status', naziv: 'Promjena statusa djeteta', opis: 'I kad se u grupu doda dijete na probi', za: ['Administrator', 'Klub'] },
  { id: 'grupa', naziv: 'Promjena trening grupe', opis: 'Treneru samo kad dijete dođe u njegovu grupu', za: ['Administrator', 'Trener', 'Klub'] },
  { id: 'registracija', naziv: 'Zahtjev za registraciju', opis: 'Trener je poslao podatke za Som Sport', za: ['Administrator'] },
  { id: 'ispricnica', naziv: 'Zahtjev za ispričnicu', opis: 'Trener traži ispričnicu i čeka odobrenje', za: ['Administrator'] },
  { id: 'upisano', naziv: 'Dijete upisano u Som Sport', opis: 'Odgovor na vlastiti zahtjev za registraciju', za: ['Administrator', 'Trener'] },
  { id: 'odgovor', naziv: 'Ispričnica odobrena ili odbijena', opis: 'Odgovor na vlastiti zahtjev za ispričnicu', za: ['Trener'] },
  { id: 'sezona', naziv: 'Početak nove sezone', opis: '', za: ['Administrator', 'Klub'] },
  { id: 'domaca', naziv: 'Domaća utakmica', opis: 'Upisana, promijenjena ili otkazana u kalendaru; treba organizirati zapisničare', za: ['Administrator'], nova: 2 }
];

// Kalendar: dvorane, ekipe koje nisu trening grupe u aplikaciji i redovni tjedni termini za prvo pokretanje.
// Termini se nakon toga uređuju u aplikaciji (Više → Promjena grupa i nova sezona). Trener se čita iz lista Korisnici, pa ovdje nema imena.
var DVORANE = [{ id: 'Modec', naziv: 'OŠ Ljudevita Modeca' }, { id: 'Gimnazija', naziv: 'Gimnazija' }];
var EKIPE = ['Seniori', 'Veterani'];
var DIJELOVI = ['1/3', '2/3'];
var DANI = ['Ponedjeljak', 'Utorak', 'Srijeda', 'Četvrtak', 'Petak', 'Subota', 'Nedjelja'];
// [dan, od, do, dvorana, ekipe (početak naziva grupe ili EKIPE) ili naziv, dio dvorane]
var RASPORED = [
  [1, '17:30', '19:00', 'Modec', ['U9'], '1/3'], [1, '17:30', '19:00', 'Modec', ['M11'], '1/3'], [1, '19:00', '20:30', 'Modec', ['Seniori']],
  [3, '17:30', '19:00', 'Modec', ['M11'], '2/3'], [3, '19:00', '20:30', 'Modec', ['Seniori']],
  [4, '17:30', '19:00', 'Modec', ['Seniori'], '1/3'], [4, '17:30', '19:00', 'Modec', ['U9'], '1/3'],
  [5, '17:30', '19:00', 'Modec', ['M11'], '2/3'], [5, '19:00', '20:00', 'Modec', ['Seniori']],
  [1, '18:00', '19:30', 'Gimnazija', ['M12', 'M13']], [1, '19:30', '20:30', 'Gimnazija', ['Z13']], [1, '20:30', '22:00', 'Gimnazija', ['M16']],
  [2, '19:00', '20:00', 'Gimnazija', ['U9']], [2, '20:00', '21:00', 'Gimnazija', ['Z13']],
  [3, '20:00', '22:00', 'Gimnazija', ['M12', 'M13']],
  [4, '19:00', '20:30', 'Gimnazija', ['Z13']], [4, '20:30', '22:00', 'Gimnazija', ['M16']],
  [5, '18:00', '19:00', 'Gimnazija', ['Veterani']], [5, '19:00', '20:30', 'Gimnazija', ['M12', 'M13']], [5, '20:30', '22:00', 'Gimnazija', ['M16']],
  [6, '09:00', '12:00', 'Gimnazija', 'Trening po potrebi'], [7, '09:00', '12:00', 'Gimnazija', 'Trening po potrebi']
];
// Pravila koja se uređuju u aplikaciji: polje → [dio naziva u listu Postavke, naziv ako retka nema, najmanje, najviše]
var PRAVILA = {
  prvo: ['prvo dijete', 'Članarina - prvo dijete (€)', 0, 500], drugo: ['drugo dijete', 'Članarina - drugo dijete (€)', 0, 500],
  trece: ['treće', 'Članarina - treće i svako sljedeće dijete (€)', 0, 500], km: ['udaljen', 'Besplatno ako je adresa udaljenija od (km)', 1, 500],
  probni: ['probno', 'Probno razdoblje (broj treninga)', 1, 50],
  zapisnik: ['zapisničar', 'Naknada po utakmici - zapisničar (€)', 0, 500], statistika: ['statističar', 'Naknada po utakmici - statističar (€)', 0, 500]
};

/* ---------- Opis baze ---------- */
// polje: [naslov stupca, vrsta]; vrsta: t = tekst, d = datum, n = broj. Zvjezdica = naslov počinje tako.
// Treća vrijednost 1: stupac dodan naknadno; ako ga u tablici nema, dodaje ga postavi(). novi: 1 isto vrijedi za cijeli list.
// Vrijednost 2: isto, ali aplikacija radi i dok stupca nema (čita se kao prazan).
// Četvrta vrijednost: stari naslov stupca. Vrijedi dok ga postavi() ne preimenuje.
var TABLICE = {
  korisnici: { list: 'Korisnici', polja: {
    email: ['Email', 't'], ime: ['Ime i prezime', 't'], uloga: ['Uloga', 't'],
    grupe: ['Grupe (GrupaID*', 't'], aktivan: ['Aktivan', 't'] } },
  grupe: { list: 'Grupe', polja: {
    id: ['GrupaID', 't'], naziv: ['Naziv*', 't'], termini: ['Termini treninga', 't'], aktivna: ['Aktivna', 't'] } },
  clanovi: { list: 'Članovi', polja: {
    id: ['ClanID', 't'], ime: ['Ime', 't'], prezime: ['Prezime', 't'], oib: ['OIB', 't'],
    adresa: ['Adresa prebivališta', 't'], mjesto: ['Mjesto', 't'], drzava: ['Država', 't'], gradRod: ['Grad rođenja', 't'],
    drzavaRod: ['Država rođenja', 't'], dob: ['Datum rođenja', 'd'], spol: ['Spol', 't'], skola: ['Škola', 't'],
    roditelj: ['Roditelj (ime)', 't'], tel: ['Roditelj (telefon)', 't'], email: ['Roditelj (email)', 't'],
    k2ime: ['Drugi kontakt (ime)', 't'], k2tel: ['Drugi kontakt (telefon)', 't'], k2email: ['Drugi kontakt (email)', 't'],
    lij: ['Liječnički vrijedi do', 'd'], vis: ['Visina (cm)', 'n'], tez: ['Težina (kg)', 'n'], vel: ['Veličina dresa', 't'],
    reg: ['Reg. iskaznica', 't'], rp: ['RP *', 't'], nap: ['Napomena', 't'],
    komu: ['Ime na ispričnici (komu)', 't', 1] } },
  clanstva: { list: 'Članstva', polja: {
    clan: ['ClanID', 't'], _ime: ['Ime i prezime*', 't'], grupa: ['GrupaID', 't'], _grupa: ['Grupa (za čitanje)', 't'],
    status: ['Status', 't'], od: ['Od', 'd'], 'do': ['Do', 'd'] } },
  treninzi: { list: 'Treninzi', polja: {
    id: ['TreningID', 't'], datum: ['Datum', 'd'], grupa: ['GrupaID', 't'], trener: ['Trener (email)', 't'] } },
  dolasci: { list: 'Dolasci', polja: {
    t: ['TreningID', 't'], c: ['ClanID', 't'], p: ['Prisutan*', 't'], tko: ['Upisao (email)', 't'], vrijeme: ['Vrijeme upisa', 't'] } },
  promjene: { list: 'Promjene statusa', polja: {
    vrijeme: ['Vrijeme', 't'], clan: ['ClanID', 't'], grupa: ['GrupaID', 't'], stari: ['Stari status', 't'], novi: ['Novi status', 't'],
    tko: ['Promijenio (email)', 't'], nap: ['Napomena', 't'] } },
  ispricnice: { list: 'Ispričnice', polja: {
    id: ['IspricnicaID', 't'], zahtjev: ['ZahtjevID', 't'], poslano: ['Poslano', 't'], trener: ['Trener (email)', 't'], clan: ['ClanID', 't'],
    grupa: ['GrupaID', 't'], datum: ['Datum izostanka', 'd'], razlog: ['Razlog', 't'], status: ['Status', 't'],
    obradio: ['Obradio (email)', 't'], obradjeno: ['Obrađeno', 't'],
    komu: ['Učenik (komu)', 't', 1], rod: ['Rod (M/Ž)', 't', 1], pdf: ['PDF (oznaka datoteke)', 't', 1] } },
  registracije: { list: 'Registracije', polja: {
    id: ['RegistracijaID', 't'], poslano: ['Poslano', 't'], trener: ['Trener (email)', 't'], clan: ['ClanID', 't'], grupa: ['GrupaID', 't'],
    status: ['Status', 't'], obradio: ['Upisao u Som Sport*', 't'], obradjeno: ['Upisano', 't'] } },
  clanarine: { list: 'Članarine i izuzeća', polja: {
    clan: ['ClanID', 't'], _ime: ['Ime i prezime', 't'], red: ['Redoslijed djeteta*', 'n'], izuzece: ['Izuzeće*', 't'],
    iznos: ['Mjesečna članarina*', 'n'], obitelj: ['Obitelj (ista oznaka = braća i sestre)', 't', 1] } },
  sluzbene: { list: 'Službene osobe', novi: 1, polja: {
    id: ['OsobaID', 't'], ime: ['Ime', 't'], prezime: ['Prezime', 't'], dob: ['Datum rođenja', 'd'], reg: ['Br. reg. iskaznice', 't'], vel: ['Veličina', 't'],
    oib: ['OIB', 't'], tel: ['Mobitel', 't'], email: ['E-mail', 't'], aktivan: ['Na popisu', 't'] } },
  pomocni: { list: 'Zapisnik i statistika', novi: 1, polja: {
    id: ['OsobaID', 't'], ime: ['Ime', 't'], prezime: ['Prezime', 't'], fun: ['Funkcija', 't'], dob: ['Datum rođenja', 'd'], vel: ['Veličina', 't'], oib: ['OIB', 't'],
    adresa: ['Adresa', 't'], iban: ['Banka/IBAN', 't'], aktivan: ['Na popisu', 't'] } },
  utakmice: { list: 'Utakmice', novi: 1, polja: {
    id: ['UtakmicaID', 't'], datum: ['Datum', 'd'], natjecanje: ['Natjecanje', 't'], protivnik: ['Detalji', 't', 0, 'Protivnik'],
    zap: ['Zapisničari (OsobaID)', 't'], _zap: ['Zapisničari (za čitanje)', 't'], stat: ['Statističari (OsobaID)', 't'], _stat: ['Statističari (za čitanje)', 't'],
    nakZ: ['Naknada zapisničara (€)', 'n'], nakS: ['Naknada statističara (€)', 'n'], tko: ['Upisao (email)', 't'], vrijeme: ['Vrijeme upisa', 't'],
    raspored: ['RasporedID (domaća utakmica u kalendaru)', 't', 2] } },
  // Kome: Administrator, Trener, Klub ili email korisnika. DA = prima, NE = ne prima, prazno = kao uloga.
  obavijesti: { list: 'Obavijesti', novi: 1, polja: OBAVIJESTI.reduce(function (o, v) { o[v.id] = [v.naziv, 't', v.nova]; return o; }, { kome: ['Kome', 't'] }) },
  // Redovni termini: svaka izmjena zatvara stari redak (Vrijedi do) i dodaje novi, pa prošli tjedni u kalendaru ostaju kakvi su bili.
  termini: { list: 'Termini treninga', novi: 1, polja: {
    id: ['TerminID', 't'], dan: ['Dan', 't'], od: ['Od', 't'], 'do': ['Do', 't'], dvorana: ['Dvorana', 't'], ekipe: ['Ekipe (GrupaID ili naziv)', 't'], _ekipe: ['Ekipe (za čitanje)', 't'],
    naziv: ['Naziv', 't'], dio: ['Dio dvorane', 't'], trener: ['Trener (prazno = iz lista Korisnici)', 't'], odKad: ['Vrijedi od', 'd'], doKad: ['Vrijedi do', 'd'] } },
  // Odstupanje jednog termina jednog dana: otkazan ili premješten.
  izmjene: { list: 'Izmjene termina', novi: 1, polja: {
    id: ['IzmjenaID', 't'], termin: ['TerminID', 't'], datum: ['Redovni datum', 'd'], otkazan: ['Otkazan', 't'], noviDatum: ['Novi datum', 'd'], od: ['Od', 't'], 'do': ['Do', 't'],
    dvorana: ['Dvorana', 't'], tko: ['Upisao (email)', 't'], vrijeme: ['Vrijeme upisa', 't'] } },
  raspored: { list: 'Raspored utakmica', novi: 1, polja: {
    id: ['RasporedID', 't'], ekipa: ['Ekipa (GrupaID ili naziv)', 't'], _ekipa: ['Ekipa (za čitanje)', 't'], vrsta: ['Domaća ili gostujuća', 't'], datum: ['Datum', 'd'], od: ['Od', 't'], 'do': ['Do', 't'],
    dvorana: ['Dvorana', 't'], protivnik: ['Protivnik', 't'], mjesto: ['Mjesto (gostujuća)', 't'], nap: ['Napomena', 't'], tko: ['Upisao (email)', 't'], vrijeme: ['Vrijeme upisa', 't'],
    turnir: ['Turnir', 't', 2], igre: ['Utakmice turnira', 't', 2] } } // igre: redak „10:00-11:00 | Radnik | Uzorak” za svaku utakmicu
};
var KALENDAR = ['termini', 'izmjene', 'raspored'];
var SLUZBENO = ['sluzbene', 'pomocni', 'utakmice'];
// Polja koja trener ili administrator smije mijenjati na kartici djeteta
var POLJA_CLANA = ['ime', 'prezime', 'oib', 'adresa', 'mjesto', 'drzava', 'gradRod', 'drzavaRod', 'dob', 'spol', 'skola',
  'roditelj', 'tel', 'email', 'k2ime', 'k2tel', 'k2email', 'lij', 'vis', 'tez', 'vel', 'reg', 'rp', 'nap'];
// Trener datum liječničkog samo vidi; upisuje ga administrator.
var POLJA_TRENERA = POLJA_CLANA.filter(function (p) { return p !== 'lij'; });
var POLJA_OSOBE = { sluzbene: ['ime', 'prezime', 'dob', 'reg', 'vel', 'oib', 'tel', 'email', 'aktivan'],
  pomocni: ['ime', 'prezime', 'fun', 'dob', 'vel', 'oib', 'adresa', 'iban', 'aktivan'] };

/* ---------- Ulaz ---------- */
function doGet() {
  return ContentService.createTextOutput('KK Radnik: poslužitelj aplikacije radi. Aplikacija je na ' + POSTAVKE.APP_URL);
}

function doPost(e) {
  var odg;
  try {
    var z = JSON.parse(e.postData.contents);
    odg = { ok: true, data: obradi(z) };
  } catch (err) {
    if (err && err.kod) odg = { ok: false, kod: err.kod, poruka: err.message };
    else {
      console.error(err && err.stack ? err.stack : String(err));
      odg = { ok: false, kod: 'greska', poruka: 'Poslužitelj je javio grešku. Pokušajte ponovno.' };
    }
  }
  return ContentService.createTextOutput(JSON.stringify(odg)).setMimeType(ContentService.MimeType.JSON);
}

function greska(kod, poruka) {
  var e = new Error(poruka);
  e.kod = kod;
  return e;
}

// Akcije koje mijenjaju podatke. Izvršavaju se jedna po jedna (LockService).
var AKCIJE = {
  spremiTrening: spremiTrening,
  promijeniStatus: promijeniStatus,
  dodajProbno: dodajProbno,
  urediClana: urediClana,
  urediClanarinu: urediClanarinu,
  poveziObitelj: poveziObitelj,
  premjesti: premjesti,
  novaSezona: novaSezona,
  upisiLijecnicki: upisiLijecnicki,
  posaljiRegistraciju: posaljiRegistraciju,
  registracijaUpisana: registracijaUpisana,
  traziIspricnicu: traziIspricnicu,
  napraviIspricnicu: napraviIspricnicu,
  obradiIspricnicu: obradiIspricnicu,
  ispraviIspricnicu: ispraviIspricnicu,
  spremiOsobu: spremiOsobu,
  spremiUtakmicu: spremiUtakmicu,
  obrisiUtakmicu: obrisiUtakmicu,
  dodajKorisnika: dodajKorisnika,
  urediKorisnika: urediKorisnika,
  odjaviKorisnika: odjaviKorisnika,
  spremiPravila: spremiPravila,
  spremiObavijesti: spremiObavijesti,
  spremiTermin: spremiTermin,
  obrisiTermin: obrisiTermin,
  spremiIzmjenu: spremiIzmjenu,
  spremiRaspored: spremiRaspored,
  obrisiRaspored: obrisiRaspored
};

function obradi(z) {
  MEM_ = {};
  if (z.akcija === 'prijava') return prijava(z.idToken);
  var k = provjeriSesiju(z.token);
  if (z.akcija === 'ucitaj') return ucitaj(k);
  if (z.akcija === 'odjava') { PropertiesService.getScriptProperties().deleteProperty('s_' + sazetak(z.token)); return {}; }
  if (z.akcija === 'pdfIspricnice') return pdfIspricnice(k, z.data || {}); // traje nekoliko sekundi, pa ne drži zaključavanje
  if (!Object.prototype.hasOwnProperty.call(AKCIJE, z.akcija)) throw greska('zahtjev', 'Nepoznat zahtjev.');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw greska('zauzeto', 'Netko upravo sprema podatke. Pokušajte ponovno za nekoliko sekundi.');
  try {
    // Isti zahtjev poslan dvaput (npr. slab signal) izvršava se samo jednom.
    var cache = CacheService.getScriptCache();
    var kljuc = z.rid ? 'r_' + sazetak(k.email + '|' + z.rid) : '';
    var prije = kljuc && cache.get(kljuc);
    if (prije) return JSON.parse(prije);
    MEM_ = {};
    var odg = AKCIJE[z.akcija](k, z.data || {});
    SpreadsheetApp.flush();
    if (kljuc) { try { cache.put(kljuc, JSON.stringify(odg), 21600); } catch (err) { console.warn('cache: ' + err); } }
    return odg;
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Prijava i sesije ---------- */
function prijava(idToken) {
  if (!POSTAVKE.CLIENT_ID) throw greska('baza', 'Poslužitelj još nije postavljen (nedostaje CLIENT_ID).');
  var p = provjeriGoogle(idToken);
  var k = nadjiKorisnika(p.email);
  if (!k) throw greska('pristup', 'Račun ' + p.email + ' nema pristup aplikaciji. Javite se administratoru kluba.');
  var props = PropertiesService.getScriptProperties();
  var sada = Date.now(), sve = props.getProperties();
  Object.keys(sve).forEach(function (n) {
    if (n.indexOf('s_') === 0 && JSON.parse(sve[n]).i < sada) props.deleteProperty(n);
  });
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  props.setProperty('s_' + sazetak(token), JSON.stringify({ e: kljucMaila(k.email), i: sada + POSTAVKE.SESIJA_DANA * 864e5 }));
  return { token: token, db: ucitaj(k) };
}

function provjeriGoogle(idToken) {
  var neispravno = greska('prijava', 'Google prijava nije uspjela. Prijavite se ponovno.');
  var d = String(idToken || '').split('.');
  if (d.length !== 3 || idToken.length > 4000) throw neispravno;
  // Isti Google token ne može se iskoristiti dvaput.
  var cache = CacheService.getScriptCache(), kljuc = 'g_' + sazetak(idToken);
  if (cache.get(kljuc)) throw neispravno;
  var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw neispravno;
  var p = JSON.parse(r.getContentText());
  var izdao = p.iss === 'accounts.google.com' || p.iss === 'https://accounts.google.com';
  if (p.aud !== POSTAVKE.CLIENT_ID || !izdao || Number(p.exp) * 1000 < Date.now() || String(p.email_verified) !== 'true' || !p.email) throw neispravno;
  cache.put(kljuc, '1', 3700);
  return p;
}

function provjeriSesiju(token) {
  var istekla = greska('prijava', 'Prijava je istekla. Prijavite se ponovno.');
  if (!/^[0-9a-f]{64}$/.test(String(token || ''))) throw istekla;
  var s = PropertiesService.getScriptProperties().getProperty('s_' + sazetak(token));
  if (!s) throw istekla;
  s = JSON.parse(s);
  if (s.i < Date.now()) throw istekla;
  var k = nadjiKorisnika(s.e); // uloga i pristup čitaju se iz tablice pri svakom zahtjevu
  if (!k) throw greska('prijava', 'Vaš račun više nema pristup aplikaciji. Javite se administratoru kluba.');
  return k;
}

function ponistiSesije(email) {
  var props = PropertiesService.getScriptProperties(), sve = props.getProperties(), n = 0;
  Object.keys(sve).forEach(function (kl) {
    if (kl.indexOf('s_') === 0 && JSON.parse(sve[kl]).e === kljucMaila(email)) { props.deleteProperty(kl); n++; }
  });
  return n;
}

function sazetak(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)
    .map(function (b) { return ((b + 256) % 256 + 256).toString(16).slice(1); }).join('');
}

// Gmail ne razlikuje točke ni velika slova u adresi, pa ih zanemarujemo pri usporedbi.
function kljucMaila(e) {
  var m = String(e || '').trim().toLowerCase().split('@');
  if (m.length !== 2) return m.join('@');
  if (m[1] === 'gmail.com' || m[1] === 'googlemail.com') return m[0].split('+')[0].replace(/\./g, '') + '@gmail.com';
  return m.join('@');
}

function korisnikIzRetka(r) {
  return { _r: r._r, email: r.email.toLowerCase(), ime: r.ime || r.email, uloga: r.uloga, aktivan: r.aktivan.toUpperCase() !== 'NE',
    grupe: r.uloga === 'Trener' ? r.grupe.split(/[,;\s]+/).map(function (g) { return g.toUpperCase(); }).filter(Boolean) : [] };
}
function sviKorisnici() { return citaj('korisnici').map(korisnikIzRetka); }
function nadjiKorisnika(email) {
  var kl = kljucMaila(email);
  return sviKorisnici().filter(function (k) { return k.aktivan && ULOGE.indexOf(k.uloga) >= 0 && kljucMaila(k.email) === kl; })[0] || null;
}

/* ---------- Uloge ---------- */
function jeAdmin(k) { return k.uloga === 'Administrator'; }
function vidiSve(k) { return jeAdmin(k); } // odvojeno od jeAdmin ako jednom zatreba uloga s manjim ovlastima
function vodi(k, gid) { return jeAdmin(k) || (k.uloga === 'Trener' && k.grupe.indexOf(gid) >= 0); }
function trazi(uvjet, poruka) { if (!uvjet) throw greska('ovlast', poruka || 'Za ovu radnju nemate ovlast.'); }
function provjeri(uvjet, poruka) { if (!uvjet) throw greska('zahtjev', poruka); }

/* ---------- Čitanje i pisanje tablice ---------- */
var MEM_ = {};

function baza() { return SpreadsheetApp.getActiveSpreadsheet(); }

function list(kljuc) {
  var kl = 'l_' + kljuc;
  if (MEM_[kl]) return MEM_[kl];
  var op = TABLICE[kljuc], sh = baza().getSheetByName(op.list);
  if (!sh) throw greska('baza', 'U tablici nedostaje list "' + op.list + '".');
  var naslovi = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  var st = {};
  Object.keys(op.polja).forEach(function (p) {
    var n = op.polja[p][0], i = -1;
    if (n.slice(-1) === '*') {
      var pocetak = n.slice(0, -1);
      naslovi.some(function (h, j) { if (h.indexOf(pocetak) === 0) { i = j; return true; } });
    } else i = naslovi.indexOf(n);
    if (i < 0 && op.polja[p][3]) i = naslovi.indexOf(op.polja[p][3]);
    if (i < 0 && op.polja[p][2] === 2) { st[p] = -1; return; }
    if (i < 0) throw greska('baza', 'U listu "' + op.list + '" nedostaje stupac "' + n.replace('*', '') + '".');
    st[p] = i;
  });
  return (MEM_[kl] = { sh: sh, st: st, polja: op.polja, sirina: naslovi.length });
}

function citaj(kljuc) {
  var kl = 'c_' + kljuc;
  if (MEM_[kl]) return MEM_[kl];
  var l = list(kljuc), zadnji = l.sh.getLastRow(), out = [];
  if (zadnji > 1) {
    var imena = Object.keys(l.polja), prvo = l.st[imena[0]];
    l.sh.getRange(2, 1, zadnji - 1, l.sirina).getValues().forEach(function (red, i) {
      if (red[prvo] === '' || red[prvo] === null) return;
      var o = { _r: i + 2 };
      imena.forEach(function (p) { o[p] = izCelije(red[l.st[p]], l.polja[p][1]); });
      out.push(o);
    });
  }
  return (MEM_[kl] = out);
}

function izCelije(v, vrsta) {
  if (v === '' || v === null || v === undefined) return '';
  if (vrsta === 'd') return uDatum(v);
  if (vrsta === 'n') { var n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); return isNaN(n) ? '' : n; }
  if (v instanceof Date) return Utilities.formatDate(v, baza().getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm');
  return String(v).trim();
}

function uDatum(v) {
  if (v instanceof Date) return Utilities.formatDate(v, baza().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  var s = String(v).trim(), m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = s.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})\.?$/);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
}

var FORMAT_ = { t: '@', d: 'dd.mm.yyyy', n: '0.##' };

function uCeliju(v, vrsta) {
  if (v === '' || v === null || v === undefined) return '';
  if (vrsta === 'd') return Utilities.parseDate(v, baza().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  if (vrsta === 'n') return Number(v);
  return String(v);
}

function dodaj(kljuc, zapisi) {
  if (!zapisi.length) return;
  var l = list(kljuc), od = l.sh.getLastRow() + 1, max = l.sh.getMaxRows();
  if (od + zapisi.length - 1 > max) l.sh.insertRowsAfter(max, Math.max(500, zapisi.length));
  var vr = [], fo = [];
  zapisi.forEach(function (o) {
    var r = [], f = [], i;
    for (i = 0; i < l.sirina; i++) { r.push(''); f.push('General'); }
    Object.keys(l.polja).forEach(function (p) {
      if (l.st[p] < 0) { provjeri(!o[p], 'U Apps Scriptu jednom pokrenite funkciju postavi.'); return; }
      f[l.st[p]] = FORMAT_[l.polja[p][1]];
      if (p in o) r[l.st[p]] = uCeliju(o[p], l.polja[p][1]);
    });
    vr.push(r); fo.push(f);
  });
  var raspon = l.sh.getRange(od, 1, zapisi.length, l.sirina);
  raspon.setNumberFormats(fo);
  raspon.setValues(vr);
  zapisi.forEach(function (o, i) { o._r = od + i; });
  if (MEM_['c_' + kljuc]) MEM_['c_' + kljuc] = MEM_['c_' + kljuc].concat(zapisi);
}

// Stupac dodan naknadno (vrijednost 2) napravi se kad prvi put zatreba, pa nakon novog koda ne treba pokretati postavi().
function osigurajStupac(kljuc, polje) { if (list(kljuc).st[polje] < 0) dopuniStupce(); }
function promijeni(kljuc, zapis, izmjene) {
  var l = list(kljuc);
  Object.keys(izmjene).forEach(function (p) {
    if (zapis[p] === izmjene[p]) return;
    provjeri(l.st[p] >= 0, 'U Apps Scriptu jednom pokrenite funkciju postavi.');
    l.sh.getRange(zapis._r, l.st[p] + 1).setNumberFormat(FORMAT_[l.polja[p][1]]).setValue(uCeliju(izmjene[p], l.polja[p][1]));
    zapis[p] = izmjene[p];
  });
}

function noviId(kljuc, polje, slovo) {
  var max = citaj(kljuc).reduce(function (m, o) { var n = parseInt(String(o[polje]).slice(1), 10); return n > m ? n : m; }, 0);
  return function () { max++; return slovo + ('000' + max).slice(-Math.max(4, String(max).length)); };
}

function danas() { return Utilities.formatDate(new Date(), POSTAVKE.ZONA, 'yyyy-MM-dd'); }
function sada() { return Utilities.formatDate(new Date(), POSTAVKE.ZONA, 'yyyy-MM-dd HH:mm'); }
function hrDatum(s) { var d = s.split('-'); return Number(d[2]) + '. ' + Number(d[1]) + '. ' + d[0] + '.'; }

// Tekst iz obrasca: bez formula (=...), bez viška razmaka, ograničene duljine.
function cist(v, max) {
  return String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().replace(/^[=\s]+/, '').slice(0, max || 200);
}
function jeDatum(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var d = s.split('-').map(Number), x = new Date(Date.UTC(d[0], d[1] - 1, d[2]));
  return d[0] > 1900 && d[0] < 2100 && x.getUTCMonth() === d[1] - 1 && x.getUTCDate() === d[2];
}
function jeMail(s) { return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s); }

/* ---------- Učitavanje podataka prema ulozi ---------- */
function bez(o) { var x = {}; Object.keys(o).forEach(function (p) { if (p.charAt(0) !== '_') x[p] = o[p]; }); return x; }

function kratkoIme(naziv) {
  var d = naziv.split(' - ');
  return d.length < 2 ? naziv : /^područna/i.test(d[0]) ? d.slice(1).join(' - ') : d[0];
}

function sveGrupe() {
  var kor = sviKorisnici();
  return citaj('grupe').filter(function (g) { return g.aktivna.toUpperCase() !== 'NE'; }).map(function (g) {
    return { id: g.id, naziv: g.naziv, kratko: kratkoIme(g.naziv), termini: g.termini,
      trener: kor.filter(function (k) { return k.aktivan && k.uloga === 'Trener' && k.grupe.indexOf(g.id) >= 0; }).map(function (k) { return k.ime; }).join(', ') };
  });
}

// Nazivi svih grupa (za RP obrazac i kalendar) i prezimena trenera; bez podataka o djeci, pa ih dobivaju svi korisnici.
function naziviGrupa() {
  return sveGrupe().map(function (g) {
    return { id: g.id, naziv: g.naziv, kratko: g.kratko, treneri: g.trener.split(', ').filter(Boolean).map(function (t) { var d = t.split(' '); return d.length > 1 ? d.slice(1).join(' ') : t; }) };
  });
}

function postavkeKluba() {
  var sh = baza().getSheetByName('Postavke'), p = { prvo: 25, drugo: 10, trece: 0, km: 25, probni: 5, sezona: '', pocetak: '', zapisnik: 7, statistika: 20 };
  if (!sh || sh.getLastRow() < 2) return p;
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
    var n = String(r[0]).toLowerCase(), v = r[1], f = pravilo(n), b = izCelije(v, 'n');
    if (f === 'probni') p.probni = b || 5;
    else if (f === 'zapisnik' || f === 'statistika') { if (b !== '') p[f] = b; }
    else if (f) p[f] = b || 0;
    else if (n.indexOf('početak sezone') >= 0) p.pocetak = uDatum(v);
    else if (n.indexOf('sezona') >= 0) p.sezona = String(v);
  });
  return p;
}
function pravilo(naziv) { var n = String(naziv).toLowerCase(); return Object.keys(PRAVILA).filter(function (f) { return n.indexOf(PRAVILA[f][0]) >= 0; })[0] || ''; }

// Članarina, probno razdoblje i naknade: isto što i ručna izmjena u listu Postavke. Formule članarina same uzimaju novi iznos.
function spremiPravila(k, d) {
  trazi(jeAdmin(k));
  var o = {}, sh = baza().getSheetByName('Postavke'), polja = d.polja || {}, redovi = {};
  provjeri(sh, 'U tablici nedostaje list "Postavke".');
  Object.keys(polja).forEach(function (f) {
    provjeri(Object.prototype.hasOwnProperty.call(PRAVILA, f), 'Neispravan zahtjev.');
    var v = polja[f], x = PRAVILA[f];
    provjeri(typeof v === 'number' && v === Math.floor(v) && v >= x[2] && v <= x[3], x[1] + ': upišite cijeli broj od ' + x[2] + ' do ' + x[3] + '.');
    o[f] = v;
  });
  sh.getRange(1, 1, sh.getLastRow(), 1).getValues().forEach(function (r, i) { var f = i && pravilo(r[0]); if (f && !redovi[f]) redovi[f] = i + 1; });
  Object.keys(o).forEach(function (f) {
    if (!redovi[f]) { redovi[f] = sh.getLastRow() + 1; sh.getRange(redovi[f], 1).setValue(PRAVILA[f][1]); }
    sh.getRange(redovi[f], 2).setNumberFormat(FORMAT_.n).setValue(o[f]);
  });
  SpreadsheetApp.flush();
  MEM_ = {};
  return { patch: { postavke: postavkeKluba(), clanarine: citaj('clanarine').map(bez) } };
}

function ucitaj(k) {
  var sve = vidiSve(k), grupe = sveGrupe().filter(function (g) { return sve || vodi(k, g.id); });
  var gid = {}, cid = {};
  grupe.forEach(function (g) { gid[g.id] = 1; });
  var moje = function (o) { return gid[o.grupa]; };
  // Premješteno dijete više nije u toj grupi, pa ga njezin trener ne vidi (stari dolasci ostaju u zbroju).
  var clanstva = citaj('clanstva').filter(function (m) { return moje(m) && (sve || m.status !== PREMJESTEN); });
  clanstva.forEach(function (m) { cid[m.clan] = 1; });
  // Trener vidi i sportaše iz drugih grupa koji su na RP obrascu njegove grupe, dok u svojoj grupi treniraju.
  if (!sve) {
    var gost = {};
    citaj('clanovi').forEach(function (c) { if (!cid[c.id] && rpGrupe(c).some(function (g) { return gid[g]; })) gost[c.id] = 1; });
    citaj('clanstva').forEach(function (m) { if (gost[m.clan] && aktivno(m)) { clanstva.push(m); cid[m.clan] = 1; } });
  }
  if (!sve) citaj('clanstva').forEach(function (m) { if (m.status === PREMJESTEN && moje(m) && cid[m.clan]) clanstva.push(m); });
  var svi = {}, postoji = {}, clanovi = citaj('clanovi').filter(function (c) { svi[c.id] = 1; return cid[c.id]; });
  clanovi.forEach(function (c) { postoji[c.id] = 1; });
  var valjan = function (o) { return gid[o.grupa] && postoji[o.clan]; };

  var p = postavkeKluba();
  var tren = {}, tudji = {}, treninzi = [], drugdje = [];
  citaj('treninzi').forEach(function (t) {
    if (p.pocetak && t.datum < p.pocetak) return; // prošle sezone ostaju u tablici, ali se ne učitavaju
    if (!moje(t)) { tudji[t.id] = t; return; }
    treninzi.push(tren[t.id] = { id: t.id, datum: t.datum, grupa: t.grupa, trener: t.trener, da: [], ne: [] });
  });
  citaj('dolasci').forEach(function (d) {
    var v = d.p.toUpperCase();
    if (tren[d.t] && svi[d.c] && (v === 'DA' || v === 'NE')) tren[d.t][v === 'DA' ? 'da' : 'ne'].push(d.c);
    else if (tudji[d.t] && postoji[d.c] && v === 'DA') drugdje.push({ c: d.c, datum: tudji[d.t].datum, grupa: tudji[d.t].grupa });
  });

  var out = {
    danas: danas(),
    korisnik: { email: k.email, ime: k.ime, uloga: k.uloga, grupe: k.grupe },
    test: jeTest(),
    korisnici: jeAdmin(k) ? sviKorisnici().map(bez) : [],
    grupe: grupe,
    rpGrupe: naziviGrupa(),
    clanovi: clanovi.map(bez),
    clanstva: clanstva.filter(function (m) { return postoji[m.clan]; }).map(bez),
    treninzi: treninzi,
    drugdje: drugdje, // dolasci djece na treninge grupa koje korisnik ne vodi
    promjene: citaj('promjene').filter(valjan).map(bez).reverse(),
    ispricnice: citaj('ispricnice').filter(valjan).map(bez),
    registracije: citaj('registracije').filter(valjan).map(bez),
    clanarine: sve ? citaj('clanarine').map(bez) : [],
    postavke: sve ? p : { probni: p.probni, sezona: p.sezona }
  };
  // Službene osobe, zapisnik i statistika: samo administratoru. Dok se ne pokrene postavi(), listova još nema i aplikacija to javlja.
  if (jeAdmin(k) && imaSluzbeno()) {
    out.sluzbene = citaj('sluzbene').map(bez);
    out.pomocni = citaj('pomocni').map(bez);
    out.utakmice = citaj('utakmice').filter(function (u) { return !p.pocetak || u.datum >= p.pocetak; }).map(utakmicaVan);
    out.natjecanja = NATJECANJA;
  }
  if (jeAdmin(k)) out.obavijesti = obavijestiVan();
  if (imaKalendar()) out.kalendar = kalendarVan();
  var mapa = jeAdmin(k) && PropertiesService.getScriptProperties().getProperty('MAPA_PDF');
  if (mapa) out.mapaPdf = 'https://drive.google.com/drive/folders/' + mapa;
  // Imena uz mailove: samo ona koja se u ovim podacima stvarno pojavljuju
  var treba = {}, imena = {};
  treba[kljucMaila(k.email)] = 1;
  out.promjene.forEach(function (x) { treba[kljucMaila(x.tko)] = 1; });
  out.ispricnice.concat(out.registracije).forEach(function (x) { treba[kljucMaila(x.trener)] = 1; });
  sviKorisnici().forEach(function (x) { if (treba[kljucMaila(x.email)]) imena[x.email] = x.ime; });
  out.imena = imena;
  return out;
}

/* ---------- Radnje ---------- */
function nadjiClana(id) {
  var c = citaj('clanovi').filter(function (x) { return x.id === id; })[0];
  provjeri(c, 'Dijete nije pronađeno u bazi.');
  return c;
}
function rpGrupe(c) { return c.rp.split(/[,;\s]+/).filter(Boolean); }
function aktivno(m) { return m.status === 'Aktivan' || m.status === ''; } // bez statusa: preneseno iz starog Excela, još neprovjereno
function nadjiClanstvo(cid, gid) {
  var m = citaj('clanstva').filter(function (x) { return x.clan === cid && x.grupa === gid && x.status !== PREMJESTEN; })[0];
  provjeri(m, 'Dijete nije u toj grupi.');
  return m;
}
function nazivGrupe(gid) {
  var g = citaj('grupe').filter(function (x) { return x.id === gid; })[0];
  return g ? g.naziv : gid;
}
function zabiljezi(cid, gid, stari, novi, tko, nap) {
  var z = { vrijeme: sada(), clan: cid, grupa: gid, stari: stari, novi: novi, tko: tko, nap: nap || '' };
  dodaj('promjene', [z]);
  return bez(z);
}
function imeKorisnika(k) { var o = {}; o[k.email] = k.ime; return o; }

function spremiTrening(k, d) {
  var gid = String(d.grupa || '');
  trazi(vodi(k, gid));
  provjeri(jeDatum(d.datum), 'Odaberite datum treninga.');
  provjeri(d.datum <= danas(), 'Datum treninga ne može biti u budućnosti.');
  var p = d.p || {}, ids = Object.keys(p), uGrupi = {}, naRp = {}, bilo = {};
  citaj('clanstva').forEach(function (m) { if (m.grupa === gid && m.status !== PREMJESTEN) uGrupi[m.clan] = 1; });
  citaj('clanovi').forEach(function (c) { if (rpGrupe(c).indexOf(gid) >= 0) naRp[c.id] = 1; });
  if (d.id) citaj('dolasci').forEach(function (x) { if (x.t === d.id) bilo[x.c] = 1; });
  provjeri(ids.length > 0, 'U grupi nema djece za ovaj trening.');
  provjeri(ids.every(function (c) { return uGrupi[c] || naRp[c] || bilo[c]; }), 'Popis djece se promijenio. Osvježite aplikaciju i pokušajte ponovno.');

  var svi = citaj('treninzi');
  var isti = svi.filter(function (t) { return t.grupa === gid && t.datum === d.datum && t.id !== d.id; })[0];
  if (isti) throw greska('postoji', 'Za ' + hrDatum(d.datum) + ' već postoji trening ove grupe. Otvorite ga u popisu treninga i ondje ispravite dolaske.');
  var t;
  if (d.id) {
    t = svi.filter(function (x) { return x.id === d.id && x.grupa === gid; })[0];
    provjeri(t, 'Trening nije pronađen. Osvježite aplikaciju.');
    promijeni('treninzi', t, { datum: d.datum });
  } else {
    t = { id: noviId('treninzi', 'id', 'T')(), datum: d.datum, grupa: gid, trener: k.email };
    dodaj('treninzi', [t]);
  }
  var post = {}, novi = [], vr = sada();
  citaj('dolasci').forEach(function (x) { if (x.t === t.id) post[x.c] = x; });
  ids.forEach(function (c) {
    var v = p[c] ? 'DA' : uGrupi[c] || (post[c] && !naRp[c]) ? 'NE' : ''; // gost po RP-u bilježi se samo kad je došao, nikad kao odsutan
    if (!post[c]) { if (!v) return; novi.push({ t: t.id, c: c, p: v, tko: k.email, vrijeme: vr }); }
    else if (post[c].p.toUpperCase() !== v) promijeni('dolasci', post[c], { p: v, tko: k.email, vrijeme: vr });
  });
  dodaj('dolasci', novi);
  var out = { id: t.id, datum: t.datum, grupa: gid, trener: t.trener, da: [], ne: [] };
  citaj('dolasci').forEach(function (x) { var v = x.p.toUpperCase(); if (x.t === t.id && v) out[v === 'DA' ? 'da' : 'ne'].push(x.c); });
  return { patch: { treninzi: [out], imena: imeKorisnika(k) } };
}

function promijeniStatus(k, d) {
  trazi(vodi(k, d.grupa));
  provjeri(STATUSI.indexOf(d.status) >= 0, 'Odaberite status.');
  var m = nadjiClanstvo(d.clan, d.grupa), c = nadjiClana(d.clan), stari = m.status, nap = cist(d.nap, 500);
  provjeri(stari !== d.status, 'Dijete već ima taj status. Osvježite aplikaciju.');
  promijeni('clanstva', m, { status: d.status, 'do': d.status === 'Ispisan' || d.status === 'Nije nastavio' ? danas() : '' });
  var z = zabiljezi(d.clan, d.grupa, stari, d.status, k.email, nap), cl = nakonStatusa([d.clan]);
  javiStatus(c, d.grupa, stari || 'bez statusa', d.status, k.ime, nap, cl.opis);
  return { patch: { clanstva: [bez(m)], promjene: [z], clanarine: vidiSve(k) ? cl.redci : [], imena: imeKorisnika(k) } };
}

function dodajProbno(k, d) {
  trazi(vodi(k, d.grupa));
  var ime = cist(d.ime, 60), prez = cist(d.prezime, 60), mail = cist(d.email, 120);
  provjeri(ime && prez, 'Ime i prezime su obavezni.');
  provjeri(!mail || jeMail(mail), 'E-mail roditelja nije ispravan.');
  var isto = {};
  citaj('clanovi').forEach(function (c) { if ((c.ime + ' ' + c.prezime).toLowerCase() === (ime + ' ' + prez).toLowerCase()) isto[c.id] = 1; });
  provjeri(!citaj('clanstva').some(function (m) { return isto[m.clan] && m.grupa === d.grupa; }),
    ime + ' ' + prez + ' već je upisan/a u ovoj grupi. Ako se dijete vratilo, promijenite mu status na kartici.');
  var c = { id: noviId('clanovi', 'id', 'C')() };
  POLJA_CLANA.concat('komu').forEach(function (p) { c[p] = ''; });
  c.ime = ime; c.prezime = prez; c.roditelj = cist(d.roditelj, 100); c.tel = cist(d.tel, 40); c.email = mail;
  dodaj('clanovi', [c]);
  var m = { clan: c.id, _ime: ime + ' ' + prez, grupa: d.grupa, _grupa: nazivGrupe(d.grupa), status: 'Probni', od: danas(), 'do': '' };
  dodaj('clanstva', [m]);
  var cl = { clan: c.id, _ime: ime + ' ' + prez, red: '', izuzece: '', obitelj: '' };
  dodaj('clanarine', [cl]);
  formulaClanarine(cl._r);
  var z = zabiljezi(c.id, d.grupa, '', 'Probni', k.email, d.trening ? 'Dodano na treningu' : 'Dodano u grupu');
  javiStatus(c, d.grupa, 'novo dijete', 'Probni', k.ime, d.trening ? 'Dodano na treningu' : '');
  return { id: c.id, patch: { clanovi: [bez(c)], clanstva: [bez(m)], promjene: [z], imena: imeKorisnika(k),
    clanarine: vidiSve(k) ? [{ clan: c.id, red: '', izuzece: '', iznos: '', obitelj: '' }] : [] } };
}

/* ---------- Članarina ---------- */
// Izuzeće znači 0 €, inače se iznos računa iz redoslijeda djeteta u obitelji i pravila u listu Postavke.
// Točka-zarez u formuli radi u svim jezicima tablice.
function formulaClanarine(r) { var l = list('clanarine'); l.sh.getRange(r, l.st.iznos + 1).setFormula(tekstFormule(r)); }
function tekstFormule(r) {
  var l = list('clanarine'), sl = function (p) { return stupac(l.st[p] + 1) + r; }, C = sl('red'), D = sl('izuzece');
  return '=IF(' + D + '<>"";0;IF(' + C + '="";"";IF(' + C + '=1;Postavke!$B$2;IF(' + C + '=2;Postavke!$B$3;Postavke!$B$4))))';
}

// Obitelj: djeca s istom oznakom (O001, O002…). Redoslijed određuje dob: najstarije aktivno dijete je prvo.
// Dijete koje se ispiše ili je na pauzi ne broji se, pa se iznosi ostale djece sami pomaknu.
function redakClanarine(cid) {
  var f = citaj('clanarine').filter(function (x) { return x.clan === cid; })[0];
  if (!f) {
    f = { clan: cid, _ime: puno(nadjiClana(cid)), red: '', izuzece: '', obitelj: '' };
    dodaj('clanarine', [f]);
    formulaClanarine(f._r);
  }
  return f;
}
function djecaObitelji(oznaka) { return oznaka ? citaj('clanarine').filter(function (f) { return f.obitelj === oznaka; }) : []; }
function placa(cid) { return citaj('clanstva').some(function (m) { return m.clan === cid && aktivno(m); }); }

function izracunajObitelj(oznaka) {
  var dob = {}, n = 0;
  citaj('clanovi').forEach(function (c) { dob[c.id] = c.dob || '9999'; });
  return djecaObitelji(oznaka).sort(function (a, b) { return dob[a.clan] < dob[b.clan] ? -1 : dob[a.clan] > dob[b.clan] ? 1 : a.clan < b.clan ? -1 : 1; })
    .map(function (f) { promijeni('clanarine', f, { red: placa(f.clan) ? Math.min(++n, 3) : '' }); return f; });
}

// Čita iznose koje je izračunala formula i vraća retke spremne za aplikaciju.
function saIznosima(redci) {
  if (!redci.length) return [];
  SpreadsheetApp.flush();
  var l = list('clanarine');
  return redci.map(function (f) { f.iznos = izCelije(l.sh.getRange(f._r, l.st.iznos + 1).getValue(), 'n'); return bez(f); });
}

function novaOznaka() {
  var n = citaj('clanarine').reduce(function (m, f) { return Math.max(m, parseInt(f.obitelj.slice(1), 10) || 0); }, 0) + 1;
  return 'O' + ('00' + n).slice(-Math.max(3, String(n).length));
}
// Postavlja da su upravo ova djeca jedna obitelj. Jedno dijete = nema braće ni sestara u klubu.
function postaviObitelj(ids) {
  var u = {}, stare = {}, dirnuto = {};
  ids.forEach(function (id) { u[id] = 1; });
  var redci = Object.keys(u).map(redakClanarine);
  redci.forEach(function (f) { if (f.obitelj) stare[f.obitelj] = 1; });
  var cijele = Object.keys(stare).filter(function (o) { return djecaObitelji(o).every(function (f) { return u[f.clan]; }); });
  var oznaka = redci.length < 2 ? '' : cijele[0] || novaOznaka();
  redci.forEach(function (f) { promijeni('clanarine', f, oznaka ? { obitelj: oznaka } : { obitelj: '', red: 1 }); dirnuto[f.clan] = f; });
  Object.keys(stare).concat(oznaka || []).forEach(function (o) {
    var ostali = djecaObitelji(o);
    if (ostali.length === 1) { promijeni('clanarine', ostali[0], { obitelj: '', red: 1 }); dirnuto[ostali[0].clan] = ostali[0]; }
    else izracunajObitelj(o).forEach(function (f) { dirnuto[f.clan] = f; });
  });
  return Object.keys(dirnuto).map(function (c) { return dirnuto[c]; });
}

// Skupno razvrstavanje s ekrana Članarine: označena djeca su obitelj ili nitko od njih nije u rodu.
function poveziObitelj(k, d) {
  trazi(jeAdmin(k));
  var ids = Array.isArray(d.clanovi) ? d.clanovi : [];
  provjeri(ids.length >= (d.obitelj ? 2 : 1) && ids.length <= (d.obitelj ? 10 : 100), d.obitelj ? 'Označite barem dvoje djece iste obitelji.' : 'Odaberite djecu.');
  ids.forEach(nadjiClana);
  var redci = d.obitelj ? postaviObitelj(ids) : ids.map(redakClanarine).filter(function (f) { return !f.obitelj; }).map(function (f) { promijeni('clanarine', f, { red: 1 }); return f; });
  return { patch: { clanarine: saIznosima(redci) } };
}

// Kartica djeteta: braća i sestre, razlog izuzeća i dogovoreni iznos (upisuje se umjesto formule).
function urediClanarinu(k, d) {
  trazi(jeAdmin(k));
  var c = nadjiClana(d.clan), braca = Array.isArray(d.braca) ? d.braca : [], izuzece = cist(d.izuzece, 100), iznos = d.iznos;
  provjeri(iznos === '' || (typeof iznos === 'number' && iznos >= 0 && iznos <= 500 && iznos === Math.floor(iznos)), 'Dogovoreni iznos mora biti cijeli broj eura.');
  provjeri(braca.length < 10, 'Previše djece u jednoj obitelji.');
  braca.forEach(nadjiClana);
  var f = redakClanarine(c.id);
  provjeri(izuzece === '' || izuzece === f.izuzece || ['Udaljenost > 25 km', 'Socijalni slučaj'].indexOf(izuzece) >= 0, 'Odaberite razlog izuzeća s popisa.');
  var redci = postaviObitelj([c.id].concat(braca));
  promijeni('clanarine', f, { izuzece: izuzece });
  if (iznos === '') formulaClanarine(f._r);
  else { var l = list('clanarine'); l.sh.getRange(f._r, l.st.iznos + 1).setValue(iznos); }
  return { patch: { clanarine: saIznosima(redci) } };
}

// Nakon promjene statusa ponovno računa obitelji te djece. Vraća promijenjene retke i rečenicu za obavijest.
function nakonStatusa(ids) {
  var obitelji = {}, redci = [], prije = {};
  ids.map(redakClanarine).forEach(function (f) {
    if (f.obitelj) { obitelji[f.obitelj] = 1; return; }
    if (f.red !== '' || !placa(f.clan)) return;
    // Novo aktivno dijete bez istog prezimena u klubu je prvo dijete; inače administrator odlučuje je li netko u rodu.
    var prez = nadjiClana(f.clan).prezime.toLowerCase();
    if (citaj('clanovi').some(function (c) { return c.id !== f.clan && c.prezime.toLowerCase() === prez && placa(c.id); })) return;
    promijeni('clanarine', f, { red: 1 });
    redci.push(f);
  });
  Object.keys(obitelji).forEach(function (o) {
    djecaObitelji(o).forEach(function (f) { prije[f.clan] = f.iznos; });
    redci = redci.concat(izracunajObitelj(o));
  });
  redci = saIznosima(redci);
  var opis = redci.filter(function (f) { return f.clan in prije && f.iznos !== prije[f.clan] && placa(f.clan); }).map(function (f) {
    return puno(nadjiClana(f.clan)) + ': ' + (f.iznos === '' ? 0 : f.iznos) + ' € mjesečno (prije ' + (prije[f.clan] === '' ? 'nije određeno' : prije[f.clan] + ' €') + ')';
  });
  return { redci: redci, opis: opis.length ? 'Promijenjena članarina u istoj obitelji (uskladiti u Som Sportu):\n' + opis.join('\n') : '' };
}

// Stare formule nisu davale 0 € kad je upisano samo izuzeće. Ručno upisani iznosi se ne diraju.
function osvjeziFormule() {
  var l = list('clanarine'), zadnji = l.sh.getLastRow();
  if (zadnji < 2) return;
  l.sh.getRange(2, l.st.iznos + 1, zadnji - 1, 1).getFormulas().forEach(function (f, i) { if (f[0].replace(/\s/g, '').indexOf('=IF(' + stupac(l.st.red + 1)) === 0) formulaClanarine(i + 2); });
}

function stupac(n) { var s = ''; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; }

function provjeriPolja(polja, dopusteno, tablica) {
  var o = {}, opis = TABLICE[tablica || 'clanovi'].polja;
  Object.keys(polja || {}).forEach(function (p) {
    trazi(dopusteno.indexOf(p) >= 0, 'To polje ne možete mijenjati.');
    var v = cist(polja[p], p === 'nap' ? 1000 : 200), vrsta = opis[p][1], naziv = opis[p][0].replace(' *', ' obrazac');
    if (v !== '') {
      if (vrsta === 'd') provjeri(jeDatum(v), naziv + ': datum nije ispravan.');
      if (p === 'dob') provjeri(v <= danas(), 'Datum rođenja ne može biti u budućnosti.');
      if (vrsta === 'n') { v = Number(v); provjeri(v > 0 && v < 300, naziv + ': upišite broj.'); }
      if (p === 'oib') provjeri(/^\d{11}$/.test(v), 'OIB mora imati točno 11 znamenki.');
      if (p === 'email' || p === 'k2email') provjeri(jeMail(v), naziv + ': adresa nije ispravna.');
      if (p === 'spol') provjeri(v === 'M' || v === 'Ž', 'Spol: odaberite M ili Ž.');
      if (p === 'rp') v = provjeriRp(v);
      if (p === 'iban') provjeriIban(v);
      if (p === 'fun') provjeri(FUNKCIJE.indexOf(v) >= 0, 'Odaberite funkciju.');
      if (p === 'aktivan') provjeri(v === 'DA' || v === 'NE', 'Neispravan zahtjev.');
    } else provjeri(p !== 'ime' && p !== 'prezime' && p !== 'fun' && p !== 'aktivan', p === 'fun' ? 'Odaberite funkciju.' : 'Ime i prezime su obavezni.');
    o[p] = v;
  });
  return o;
}

// RP obrazac: oznake trening grupa za koje je sportaš prijavljen, redom kao u listu Grupe, npr. "G01, G03"
function provjeriRp(v) {
  var trazene = v.split(/[,;\s]+/).filter(Boolean), sve = citaj('grupe').map(function (g) { return g.id; });
  provjeri(trazene.every(function (g) { return sve.indexOf(g) >= 0; }), 'RP obrazac: odaberite trening grupe s popisa.');
  return sve.filter(function (g) { return trazene.indexOf(g) >= 0; }).join(', ');
}

function spremiPolja(c, o) {
  if (('ime' in o && o.ime !== c.ime) || ('prezime' in o && o.prezime !== c.prezime)) o.komu = ''; // ispravljeni oblik imena više ne vrijedi
  promijeni('clanovi', c, o);
  if ('ime' in o || 'prezime' in o) {
    var puno = c.ime + ' ' + c.prezime;
    citaj('clanstva').concat(citaj('clanarine')).forEach(function (m) {
      if (m.clan === c.id) promijeni('od' in m ? 'clanstva' : 'clanarine', m, { _ime: puno });
    });
  }
}

function urediClana(k, d) {
  var c = nadjiClana(d.clan), grupe = citaj('clanstva').filter(function (m) { return m.clan === c.id && m.status !== PREMJESTEN; }), dob = c.dob;
  trazi(vidiSve(k) || grupe.some(function (m) { return vodi(k, m.grupa); }));
  spremiPolja(c, provjeriPolja(d.polja, jeAdmin(k) ? POLJA_CLANA : POLJA_TRENERA));
  var cl = c.dob !== dob && redakClanarine(c.id).obitelj ? nakonStatusa([c.id]).redci : [];
  return { patch: { clanovi: [bez(c)], clanarine: vidiSve(k) ? cl : [] } };
}

// Skupni liječnički: isti datum za sve sportaše koji su bili na organiziranom pregledu (samo administrator)
function upisiLijecnicki(k, d) {
  trazi(jeAdmin(k));
  var ids = Array.isArray(d.clanovi) ? d.clanovi : [];
  provjeri(jeDatum(d.datum) && d.datum >= danas() && Number(d.datum.slice(0, 4)) <= Number(danas().slice(0, 4)) + 3, 'Upišite datum do kojeg pregled vrijedi.');
  provjeri(ids.length > 0 && ids.length <= 300, 'Odaberite barem jednog sportaša.');
  return { patch: { clanovi: ids.map(nadjiClana).map(function (c) { promijeni('clanovi', c, { lij: d.datum }); return bez(c); }) } };
}

/* ---------- Službene osobe, zapisnik i statistika (samo administrator) ---------- */
function imaSluzbeno() { return SLUZBENO.every(function (kl) { return baza().getSheetByName(TABLICE[kl].list); }); }
function traziSluzbeno(k) {
  trazi(jeAdmin(k));
  provjeri(imaSluzbeno(), 'U bazi još nema listova za službene osobe. U Apps Scriptu jednom pokrenite funkciju postavi.');
}
// Ostatak IBAN-a pri dijeljenju s 97 (ISO 7064); ispravan IBAN daje 1.
function mod97(s) { return (s.slice(4) + s.slice(0, 4)).split('').reduce(function (r, z) { var n = parseInt(z, 36); return (r * (n > 9 ? 100 : 10) + n) % 97; }, 0); }
// Polje sadrži naziv banke i IBAN, npr. „PBZ - HR…”. Kontrolne znamenke hvataju tipfeler prije isplate.
function provjeriIban(v) {
  var m = v.toUpperCase().replace(/\s/g, '').match(/[A-Z]{2}\d{2}[A-Z0-9]{5,30}$/);
  provjeri(m, 'Banka/IBAN: upišite cijeli IBAN, npr. PBZ - HR12…');
  provjeri(mod97(m[0]) === 1 && (m[0].slice(0, 2) !== 'HR' || m[0].length === 21), 'IBAN nije ispravan. Provjerite znamenke.');
}
function nadji(kljuc, id, poruka) {
  var o = citaj(kljuc).filter(function (x) { return x.id === id; })[0];
  provjeri(o, poruka);
  return o;
}

// d.vrsta: 'sluzbene' ili 'pomocni' (zapisničari i statističari). Bez d.id dodaje se nova osoba.
// Osoba se ne briše nego miče s popisa (aktivan: NE), pa njezine utakmice i naknade ostaju.
function spremiOsobu(k, d) {
  traziSluzbeno(k);
  var kl = d.vrsta === 'pomocni' ? 'pomocni' : 'sluzbene', o = provjeriPolja(d.polja, POLJA_OSOBE[kl], kl), x;
  if (d.id) {
    x = nadji(kl, d.id, 'Osoba nije pronađena. Osvježite aplikaciju.');
    promijeni(kl, x, o);
    if (kl === 'pomocni' && ('ime' in o || 'prezime' in o)) citaj('utakmice').forEach(function (u) { promijeni('utakmice', u, { _zap: imenaOsoba(osobeIz(u.zap), brojevi(u.zap)), _stat: imenaOsoba(osobeIz(u.stat)) }); });
  } else {
    provjeri(o.ime && o.prezime, 'Ime i prezime su obavezni.');
    provjeri(kl === 'sluzbene' || o.fun, 'Odaberite funkciju.');
    var isti = citaj(kl).filter(function (y) { return puno(y).toLowerCase() === puno(o).toLowerCase(); })[0];
    provjeri(!isti, puno(o) + (isti && isti.aktivan === 'NE' ? ' već postoji, ali je maknut/a s popisa. Otvorite filtar Maknuti i vratite osobu na popis.' : ' već je na popisu.'));
    x = { id: noviId(kl, 'id', kl === 'pomocni' ? 'P' : 'S')() };
    POLJA_OSOBE[kl].forEach(function (p) { x[p] = p in o ? o[p] : ''; });
    x.aktivan = 'DA';
    dodaj(kl, [x]);
  }
  var patch = {};
  patch[kl] = [bez(x)];
  return { id: x.id, patch: patch };
}

function oznake(s) { return s.split(/[,;\s]+/).filter(Boolean); }
// Osobe uz utakmicu: „P0001, P0002:3”. Broj iza dvotočke znači da je osoba na turniru radila tri utakmice.
function osobeIz(s) { return oznake(s).map(function (x) { return x.split(':')[0]; }); }
function brojevi(s) { var o = {}; oznake(s).forEach(function (x) { var d = x.split(':'); if (Number(d[1]) > 1) o[d[0]] = Number(d[1]); }); return o; }
function imenaOsoba(ids, broj) { return ids.map(function (id) { var x = citaj('pomocni').filter(function (y) { return y.id === id; })[0]; return (x ? puno(x) : id) + (broj && broj[id] ? ' (' + broj[id] + ')' : ''); }).join(', '); }
function utakmicaVan(u) { return { id: u.id, datum: u.datum, natjecanje: u.natjecanje, protivnik: u.protivnik, zap: osobeIz(u.zap), stat: osobeIz(u.stat), broj: brojevi(u.zap), nakZ: u.nakZ || 0, nakS: u.nakS || 0, raspored: u.raspored }; }

// Utakmica i tko je radio zapisnik, a tko statistiku. Iznos naknade zapisuje se uz utakmicu, pa kasnija promjena u listu Postavke ne mijenja stare obračune.
function spremiUtakmicu(k, d) {
  traziSluzbeno(k);
  if (d.raspored) osigurajStupac('utakmice', 'raspored');
  var stara = d.id ? nadji('utakmice', d.id, 'Utakmica nije pronađena. Osvježite aplikaciju.') : null, p = postavkeKluba(), datum = d.datum;
  // Zapis domaće utakmice iz kalendara ima njezin datum i smije biti unaprijed: tada su to dogovoreni zapisničari.
  var veza = (stara && stara.raspored) || d.raspored || '', ras = veza && imaKalendar() ? citaj('raspored').filter(function (x) { return x.id === veza && x.vrsta === 'Domaća'; })[0] : null;
  if (ras) datum = ras.datum; else provjeri(!d.raspored, 'Utakmica se u kalendaru u međuvremenu promijenila. Osvježite aplikaciju.');
  if (ras && citaj('utakmice').some(function (u) { return u.raspored === ras.id && u.id !== d.id; })) throw greska('postoji', 'Za ovu utakmicu zapisnik je već upisan. Osvježite aplikaciju.');
  provjeri(jeDatum(datum), 'Odaberite datum utakmice.');
  provjeri(ras || datum <= danas(), 'Datum utakmice ne može biti u budućnosti.');
  provjeri(!p.pocetak || datum >= p.pocetak, 'Datum je prije početka sezone ' + p.sezona + '.');
  // Kod ispravka smije ostati i natjecanje kojeg više nema na popisu.
  var n = NATJECANJA.filter(function (x) { return x.naziv === d.natjecanje; })[0] || (stara && stara.natjecanje && stara.natjecanje === d.natjecanje ? { naziv: stara.natjecanje } : null);
  provjeri(n, 'Odaberite natjecanje.');
  var bili = stara ? osobeIz(stara.zap).concat(osobeIz(stara.stat)) : [];
  var odabrani = function (a) {
    return (Array.isArray(a) ? a : []).filter(function (id, i, sve) { return sve.indexOf(id) === i; }).map(function (id) {
      var x = nadji('pomocni', id, 'Popis osoba se promijenio. Osvježite aplikaciju.');
      provjeri(x.aktivan !== 'NE' || bili.indexOf(id) >= 0, puno(x) + ' više nije na popisu.');
      return id;
    });
  };
  var zap = odabrani(d.zap), stat = odabrani(d.stat);
  provjeri(n.stat || !stat.length, 'Na utakmicama natjecanja ' + n.naziv + ' ne radi se statistika.');
  provjeri(zap.length + stat.length, 'Odaberite tko je radio utakmicu.');
  var oboje = zap.filter(function (id) { return stat.indexOf(id) >= 0; });
  provjeri(!oboje.length, imenaOsoba(oboje) + ': na istoj utakmici odaberite ili zapisnik ili statistiku.');
  var broj = {};
  if (n.vise) zap.forEach(function (id) {
    var b = (d.broj || {})[id];
    if (b === undefined) return;
    provjeri(typeof b === 'number' && b === Math.floor(b) && b >= 1 && b <= 50, 'Broj utakmica upišite kao cijeli broj od 1 do 50.');
    if (b > 1) broj[id] = b;
  });
  var protivnik = cist(d.protivnik, 200); // u aplikaciji: Detalji
  if (citaj('utakmice').some(function (u) { return u.id !== d.id && u.datum === datum && u.natjecanje === n.naziv && u.protivnik.toLowerCase() === protivnik.toLowerCase(); }))
    throw greska('postoji', 'Utakmica ' + n.naziv + (protivnik ? ' (' + protivnik + ')' : '') + ' za ' + hrDatum(datum) + ' već je upisana. Ako je ovo druga utakmica istog dana, navedite to u Detaljima.');
  var o = { datum: datum, natjecanje: n.naziv, protivnik: protivnik, zap: zap.map(function (id) { return id + (broj[id] ? ':' + broj[id] : ''); }).join(', '), _zap: imenaOsoba(zap, broj), stat: stat.join(', '), _stat: imenaOsoba(stat), tko: k.email, vrijeme: sada(), raspored: ras ? ras.id : '' };
  if (stara) promijeni('utakmice', stara, o);
  else {
    o.id = noviId('utakmice', 'id', 'U')(); o.nakZ = p.zapisnik; o.nakS = p.statistika;
    dodaj('utakmice', [o]);
  }
  return { id: (stara || o).id, patch: { utakmice: [utakmicaVan(stara || o)] } };
}
function obrisiUtakmicu(k, d) {
  traziSluzbeno(k);
  var u = nadji('utakmice', d.id, 'Utakmica je već obrisana. Osvježite aplikaciju.');
  list('utakmice').sh.deleteRow(u._r);
  MEM_ = {};
  return { patch: { obrisaneUtakmice: [d.id] } };
}

/* ---------- Kalendar: termini treninga i raspored utakmica ---------- */
function imaKalendar() { return KALENDAR.every(function (kl) { return baza().getSheetByName(TABLICE[kl].list); }); }
function traziKalendar() { provjeri(imaKalendar(), 'U bazi još nema listova za kalendar. U Apps Scriptu jednom pokrenite funkciju postavi.'); }
// „17:30”, „17.30” ili „9:00” → „17:30”, „09:00”; '' ako nije vrijeme
function sat(s) { var m = String(s || '').match(/(\d{1,2})[:.](\d{2})$/); return m && m[1] < 24 && m[2] < 60 ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; }
function danUTjednu(datum) { var d = datum.split('-').map(Number); return (new Date(Date.UTC(d[0], d[1] - 1, d[2])).getUTCDay() + 6) % 7 + 1; }
function pomakni(datum, n) { var d = datum.split('-').map(Number); return new Date(Date.UTC(d[0], d[1] - 1, d[2] + n)).toISOString().slice(0, 10); }
function popisEkipa(s) { return s.split(/\s*[,;]\s*/).filter(Boolean); }
function imeEkipe(e) { var g = sveGrupe().filter(function (x) { return x.id === e; })[0]; return g ? g.kratko : e; }
function nazivDvorane(id) { var x = DVORANE.filter(function (y) { return y.id === id; })[0]; return x ? x.naziv : id; }

function terminVan(t) {
  return { id: t.id, dan: DANI.indexOf(t.dan) + 1, od: sat(t.od), 'do': sat(t['do']), dvorana: t.dvorana, ekipe: popisEkipa(t.ekipe), naziv: t.naziv, dio: t.dio, trener: t.trener, odKad: t.odKad, doKad: t.doKad };
}
function kalendarVan() {
  var od = postavkeKluba().pocetak || '';
  return {
    dvorane: DVORANE, ekipe: EKIPE, dijelovi: DIJELOVI, jednokratni: true, turniri: true, // što ovaj poslužitelj zna primiti: termin za samo jedan dan, turnir i zapisnik uz utakmicu
    termini: citaj('termini').map(terminVan).filter(function (t) { return t.dan && t.od && t['do'] && (!t.doKad || t.doKad >= od); }),
    izmjene: citaj('izmjene').filter(function (x) { return x.datum >= od || x.noviDatum >= od; }).map(function (x) {
      return { id: x.id, termin: x.termin, datum: x.datum, otkazan: x.otkazan.toUpperCase() === 'DA', noviDatum: x.noviDatum, od: sat(x.od), 'do': sat(x['do']), dvorana: x.dvorana }; }),
    raspored: citaj('raspored').filter(function (x) { return x.datum >= od && sat(x.od) && sat(x['do']); }).map(function (x) {
      return { id: x.id, ekipa: x.ekipa, domaca: x.vrsta === 'Domaća', datum: x.datum, od: sat(x.od), 'do': sat(x['do']), dvorana: x.dvorana, protivnik: x.protivnik, mjesto: x.mjesto, nap: x.nap, tko: imeUpisa(x.tko), turnir: x.turnir === 'DA', igre: igreIz(x.igre) }; })
  };
}
function imeUpisa(email) { var x = sviKorisnici().filter(function (y) { return kljucMaila(y.email) === kljucMaila(email); })[0]; return x ? x.ime : ''; }
function odgovorKalendar(id) { MEM_ = {}; return { id: id || '', patch: { kalendar: kalendarVan() } }; }

// Utakmice turnira u ćeliji: svaka u svom retku, „10:00-11:00 | Radnik | Uzorak”
function igreIz(s) {
  return s.split('\n').map(function (r) { var p = r.split('|'), t = p[0].split(/[-–]/); return { od: sat((t[0] || '').trim()), 'do': sat((t[1] || '').trim()), a: (p[1] || '').trim(), b: (p[2] || '').trim() }; })
    .filter(function (x) { return x.od && x['do'] && (x.a || x.b); });
}
function provjeriIgre(igre) {
  var ime = function (s) { return cist(s, 40).replace(/[|\n]/g, ' '); };
  return (Array.isArray(igre) ? igre : []).slice(0, 40).map(function (x, i) {
    var v = provjeriVrijeme(x || {}), g = { od: v.od, 'do': v['do'], a: ime(x.a), b: ime(x.b) };
    provjeri(g.a && g.b, (i + 1) + '. utakmica turnira: upišite obje ekipe.');
    return g;
  }).sort(function (a, b) { return a.od < b.od ? -1 : a.od > b.od ? 1 : a['do'] < b['do'] ? -1 : 1; });
}
function provjeriVrijeme(d) {
  var od = sat(d.od), do_ = sat(d['do']);
  provjeri(od && do_, 'Odaberite početak i kraj.');
  provjeri(od < do_, 'Kraj mora biti nakon početka.');
  return { od: od, 'do': do_ };
}
function provjeriDvoranu(id) { provjeri(DVORANE.some(function (x) { return x.id === id; }), 'Odaberite dvoranu.'); return id; }
function provjeriEkipu(e) { provjeri(typeof e === 'string' && (EKIPE.indexOf(e) >= 0 || sveGrupe().some(function (g) { return g.id === e; })), 'Odaberite ekipu.'); return e; }

// Dodatni trening za samo jedan dan: termin kojem su „Vrijedi od” i „Vrijedi do” isti dan.
function jednokratan(t) { return Boolean(t.doKad) && t.odKad === t.doKad && t.dan === DANI[danUTjednu(t.doKad) - 1]; }
// Redovni tjedni termin ili, uz d.datum, dodatni trening. Promjena redovnog vrijedi od danas; termin upisan danas samo se ispravlja.
function spremiTermin(k, d) {
  trazi(jeAdmin(k)); traziKalendar();
  var t = d.id ? nadji('termini', d.id, 'Termin se u međuvremenu promijenio. Osvježite aplikaciju.') : null, v = provjeriVrijeme(d);
  provjeri(!t || (d.datum ? jednokratan(t) : !t.doKad), 'Taj termin više ne vrijedi. Osvježite aplikaciju.');
  var dan = d.dan;
  if (d.datum) {
    var p = postavkeKluba();
    provjeri(jeDatum(d.datum), 'Odaberite datum.');
    provjeri(!p.pocetak || d.datum >= p.pocetak, 'Datum je prije početka sezone ' + p.sezona + '.');
    provjeri(d.datum <= pomakni(danas(), 400), 'Datum je predaleko u budućnosti.');
    dan = danUTjednu(d.datum);
  }
  provjeri(DANI[dan - 1], 'Odaberite dan.');
  var ekipe = (Array.isArray(d.ekipe) ? d.ekipe : []).map(provjeriEkipu).filter(function (e, i, sve) { return sve.indexOf(e) === i; }), naziv = cist(d.naziv, 60);
  provjeri(ekipe.length || naziv, 'Odaberite grupu ili upišite naziv termina.');
  provjeri(!d.dio || DIJELOVI.indexOf(d.dio) >= 0, 'Odaberite dio dvorane.');
  var o = { dan: DANI[dan - 1], od: v.od, 'do': v['do'], dvorana: provjeriDvoranu(d.dvorana), ekipe: ekipe.join(', '), _ekipe: ekipe.map(imeEkipe).join(', '), naziv: naziv, dio: d.dio || '', trener: cist(d.trener, 80) };
  if (d.datum) {
    o.odKad = o.doKad = d.datum;
    if (t) promijeni('termini', t, o); else { o.id = noviId('termini', 'id', 'T')(); dodaj('termini', [o]); }
    return odgovorKalendar((t || o).id);
  }
  if (t && Object.keys(o).every(function (p) { return o[p] === (p === 'od' || p === 'do' ? sat(t[p]) : t[p]); })) return odgovorKalendar(t.id);
  if (t && t.odKad === danas()) { promijeni('termini', t, o); return odgovorKalendar(t.id); }
  o.id = noviId('termini', 'id', 'T')(); o.odKad = danas(); o.doKad = '';
  if (t) {
    zatvoriTermin(t);
    // Već upisane izmjene za dane koji slijede prelaze na novi redak.
    citaj('izmjene').forEach(function (x) { if (x.termin === t.id && x.datum >= danas()) promijeni('izmjene', x, { termin: o.id }); });
  }
  dodaj('termini', [o]);
  return odgovorKalendar(o.id);
}
function zatvoriTermin(t) { promijeni('termini', t, { doKad: pomakni(danas(), -1) }); }
function obrisiTermin(k, d) {
  trazi(jeAdmin(k)); traziKalendar();
  var t = nadji('termini', d.id, 'Termin je već obrisan. Osvježite aplikaciju.');
  if (t.odKad === danas() || jednokratan(t)) list('termini').sh.deleteRow(t._r); else if (!t.doKad) zatvoriTermin(t);
  return odgovorKalendar();
}

// Jedan termin jednog dana: d.otkazan, novo vrijeme ili d.redovni (poništava izmjenu).
function spremiIzmjenu(k, d) {
  trazi(jeAdmin(k)); traziKalendar();
  var t = terminVan(nadji('termini', d.termin, 'Termin se u međuvremenu promijenio. Osvježite aplikaciju.')), stara = citaj('izmjene').filter(function (x) { return x.termin === d.termin && x.datum === d.datum; })[0], o;
  provjeri(jeDatum(d.datum) && danUTjednu(d.datum) === t.dan && vrijediNaDan(t, d.datum), 'Toga dana nema tog termina. Osvježite aplikaciju.');
  if (d.otkazan) o = { otkazan: 'DA', noviDatum: '', od: '', 'do': '', dvorana: '' };
  else if (!d.redovni) {
    var v = provjeriVrijeme(d);
    provjeri(jeDatum(d.noviDatum), 'Odaberite datum.');
    o = { otkazan: '', noviDatum: d.noviDatum, od: v.od, 'do': v['do'], dvorana: provjeriDvoranu(d.dvorana) };
    if (o.noviDatum === d.datum && o.od === t.od && o['do'] === t['do'] && o.dvorana === t.dvorana) o = null; // isto kao redovni termin
  }
  if (!o) { if (stara) list('izmjene').sh.deleteRow(stara._r); return odgovorKalendar(); }
  o.tko = k.email; o.vrijeme = sada();
  if (stara) promijeni('izmjene', stara, o);
  else { o.id = noviId('izmjene', 'id', 'I')(); o.termin = d.termin; o.datum = d.datum; dodaj('izmjene', [o]); }
  return odgovorKalendar();
}
function vrijediNaDan(t, datum) { return (!t.odKad || datum >= t.odKad) && (!t.doKad || datum <= t.doKad); }

// Treninzi u dvorani koje utakmica istiskuje. Isto računa js/kalendar.js.
function zauzetiTreninzi(datum, od, do_, dvorana) {
  var kal = kalendarVan(), dan = danUTjednu(datum), out = [];
  kal.termini.forEach(function (t) {
    kal.izmjene.filter(function (x) { return x.termin === t.id && !x.otkazan && x.noviDatum === datum && vrijediNaDan(t, x.datum) && danUTjednu(x.datum) === t.dan; }).forEach(function (x) { out.push({ t: t, od: x.od, 'do': x['do'], dvorana: x.dvorana }); });
    if (t.dan === dan && vrijediNaDan(t, datum) && !kal.izmjene.some(function (x) { return x.termin === t.id && x.datum === datum; })) out.push({ t: t, od: t.od, 'do': t['do'], dvorana: t.dvorana });
  });
  return out.filter(function (x) { return x.dvorana === dvorana && x.od < do_ && x['do'] > od; }).sort(function (a, b) { return a.od < b.od ? -1 : 1; })
    .map(function (x) { return (x.t.naziv || x.t.ekipe.map(imeEkipe).join(', ')) + ' (' + x.od + '–' + x['do'] + ')'; });
}

// Trener upisuje utakmice svojih grupa, administrator svih ekipa. Domaća zauzima dvoranu i javlja se administratorima.
function smijeEkipu(k, e) { return EKIPE.indexOf(e) >= 0 ? jeAdmin(k) : vodi(k, e); }
function spremiRaspored(k, d) {
  traziKalendar();
  if (d.turnir) osigurajStupac('raspored', 'turnir');
  var igre = d.turnir ? provjeriIgre(d.igre) : [], stara = d.id ? nadji('raspored', d.id, 'Utakmica je u međuvremenu obrisana. Osvježite aplikaciju.') : null, e = provjeriEkipu(d.ekipa), p = postavkeKluba();
  // Turnir traje od početka prve do kraja zadnje utakmice, zajedno sa stankama.
  var v = igre.length ? { od: igre[0].od, 'do': igre.map(function (x) { return x['do']; }).sort().pop() } : provjeriVrijeme(d);
  trazi(smijeEkipu(k, e) && (!stara || smijeEkipu(k, stara.ekipa)), 'Utakmice možete upisivati samo za svoje grupe.');
  provjeri(jeDatum(d.datum), 'Odaberite datum utakmice.');
  provjeri(!p.pocetak || d.datum >= p.pocetak, 'Datum je prije početka sezone ' + p.sezona + '.');
  provjeri(d.datum <= pomakni(danas(), 400), 'Datum je predaleko u budućnosti.');
  var o = { ekipa: e, _ekipa: imeEkipe(e), vrsta: d.domaca ? 'Domaća' : 'Gostujuća', datum: d.datum, od: v.od, 'do': v['do'], dvorana: d.domaca ? provjeriDvoranu(d.dvorana) : '',
    protivnik: cist(d.protivnik, 80), mjesto: d.domaca ? '' : cist(d.mjesto, 120), nap: cist(d.nap, 300),
    turnir: d.turnir ? 'DA' : '', igre: igre.map(function (x) { return x.od + '-' + x['do'] + ' | ' + x.a + ' | ' + x.b; }).join('\n') };
  if (d.domaca) {
    var druga = citaj('raspored').filter(function (x) { return x.id !== d.id && x.vrsta === 'Domaća' && x.datum === o.datum && x.dvorana === o.dvorana && sat(x.od) < o['do'] && sat(x['do']) > o.od; })[0];
    provjeri(!druga, druga && 'U to je vrijeme u dvorani već utakmica: ' + imeEkipe(druga.ekipa) + ', ' + sat(druga.od) + '–' + sat(druga['do']) + '. Odaberite drugo vrijeme ili dvoranu.');
  }
  var prije = stara ? { ekipa: stara.ekipa, vrsta: stara.vrsta, datum: stara.datum, od: sat(stara.od), 'do': sat(stara['do']), dvorana: stara.dvorana, protivnik: stara.protivnik, nap: stara.nap, turnir: stara.turnir, igre: stara.igre } : null;
  if (prije && Object.keys(o).every(function (x) { return o[x] === (x === 'od' || x === 'do' ? sat(stara[x]) : stara[x]); })) return odgovorKalendar(stara.id);
  o.tko = k.email; o.vrijeme = sada();
  if (stara) promijeni('raspored', stara, o); else { o.id = noviId('raspored', 'id', 'R')(); dodaj('raspored', [o]); }
  var zapis = uskladiZapis(k, (stara || o).id, o.vrsta === 'Domaća' ? o.datum : '');
  javiDomacu(k, prije, o, zapis.imena);
  return dodajZapis(odgovorKalendar((stara || o).id), zapis);
}
// Zapisnik vezan uz domaću utakmicu prati njezin datum. Kad se utakmica obriše ili više nije domaća, zapis za budući dan se briše
// (bio je samo dogovoren), a odigrani ostaje u popisu za naknade bez veze s kalendarom.
function uskladiZapis(k, rid, datum) {
  var u = imaSluzbeno() ? citaj('utakmice').filter(function (x) { return x.raspored === rid; })[0] : null, out = { imena: '', patch: {} };
  if (!u) return out;
  out.imena = [u._zap, u._stat].filter(Boolean).join(', ');
  if (!datum && u.datum > danas()) { list('utakmice').sh.deleteRow(u._r); MEM_ = {}; out.patch.obrisaneUtakmice = [u.id]; }
  else if (datum !== u.datum) { promijeni('utakmice', u, datum ? { datum: datum } : { raspored: '' }); out.patch.utakmice = [utakmicaVan(u)]; }
  if (!jeAdmin(k)) out.patch = {}; // trener zapisničare i naknade ne vidi
  return out;
}
function dodajZapis(odg, zapis) { Object.keys(zapis.patch).forEach(function (p) { odg.patch[p] = zapis.patch[p]; }); return odg; }
function obrisiRaspored(k, d) {
  traziKalendar();
  var x = nadji('raspored', d.id, 'Utakmica je već obrisana. Osvježite aplikaciju.');
  trazi(smijeEkipu(k, x.ekipa), 'Utakmice možete brisati samo za svoje grupe.');
  list('raspored').sh.deleteRow(x._r);
  MEM_ = {};
  var zapis = uskladiZapis(k, x.id, '');
  javiDomacu(k, { ekipa: x.ekipa, vrsta: x.vrsta, datum: x.datum, od: sat(x.od), 'do': sat(x['do']), dvorana: x.dvorana, protivnik: x.protivnik, nap: x.nap, turnir: x.turnir, igre: x.igre }, null, zapis.imena);
  return dodajZapis(odgovorKalendar(), zapis);
}
// prije/sada_: podaci utakmice; null = nije postojala odnosno obrisana je. Prošle utakmice se ne javljaju. imena: već upisani zapisničari i statističari.
function javiDomacu(k, prije, sada_, imena) {
  var bila = prije && prije.vrsta === 'Domaća', je = sada_ && sada_.vrsta === 'Domaća', u = je ? sada_ : prije;
  var zadnji = [bila && prije.datum, je && sada_.datum].filter(Boolean).sort().pop();
  if (!zadnji || zadnji < danas()) return;
  var kada = function (x) { return DANI[danUTjednu(x.datum) - 1].toLowerCase() + ', ' + hrDatum(x.datum) + ' ' + x.od + '–' + x['do']; };
  var opis = function (x) { return 'Ekipa: ' + imeEkipe(x.ekipa) + (x.protivnik ? '\n' + (x.turnir ? 'Turnir: ' : 'Protivnik: ') + x.protivnik : '') + '\nVrijeme: ' + kada(x) + '\nDvorana: ' + nazivDvorane(x.dvorana) + (x.nap ? '\nNapomena: ' + x.nap : '') +
    (x.igre ? '\n\nUtakmice turnira:\n' + igreIz(x.igre).map(function (g) { return g.od + '–' + g['do'] + '  ' + g.a + ' – ' + g.b; }).join('\n') : ''); };
  var treninzi = je ? zauzetiTreninzi(u.datum, u.od, u['do'], u.dvorana) : [];
  var t = u.turnir === 'DA', koga = t ? 'domaći turnir' : 'domaću utakmicu';
  var naslov = !je ? (sada_ ? (t ? 'Turnir više nije domaći: ' : 'Utakmica više nije domaća: ') : t ? 'Otkazan domaći turnir: ' : 'Otkazana domaća utakmica: ') : bila ? (t ? 'Promijenjen domaći turnir: ' : 'Promijenjena domaća utakmica: ') : t ? 'Domaći turnir: ' : 'Domaća utakmica: ';
  var tekst = k.ime + (!je ? (sada_ ? ' je promijenio/la upis: više se ne igra kod nas.' : ' je obrisao/la ' + koga + ' iz kalendara.') : bila ? ' je promijenio/la ' + koga + '.' : ' je upisao/la ' + koga + '.') + '\n\n' + opis(u) +
    (je && bila ? '\n\nPrije: ' + imeEkipe(prije.ekipa) + ', ' + kada(prije) + ', ' + nazivDvorane(prije.dvorana) : '') +
    (imena ? '\n\n' + (je ? 'Upisani su: ' : 'Bili su upisani: ') + imena + '. Treba im javiti promjenu.' : je ? '\n\nPotrebno je organizirati zapisničare.' : '') +
    (treninzi.length ? '\n\nU to vrijeme u dvorani su treninzi: ' + treninzi.join(', ') + '.' : '');
  javiAdminima(k, 'domaca', naslov + imeEkipe(u.ekipa) + ', ' + hrDatum(u.datum) + ' u ' + u.od, tekst, 'kalendar-' + u.datum, 'Otvori kalendar');
}
// Prvi upis redovnih termina; grupa se traži po početku naziva, npr. „M13” → „M13/14 - Pretkadeti”.
function pocetniTermini() {
  var g = sveGrupe();
  return RASPORED.map(function (r, i) {
    var ek = Array.isArray(r[4]) ? r[4].map(function (n) { var x = g.filter(function (y) { return y.naziv.indexOf(n) === 0; })[0]; return x ? x.id : n; }) : [], znane = ek.filter(function (e) { return EKIPE.indexOf(e) >= 0 || g.some(function (x) { return x.id === e; }); });
    return { id: 'T' + ('000' + (i + 1)).slice(-4), dan: DANI[r[0] - 1], od: r[1], 'do': r[2], dvorana: r[3], ekipe: znane.join(', '), _ekipe: znane.map(imeEkipe).join(', '), naziv: Array.isArray(r[4]) ? (znane.length ? '' : r[4].join(', ')) : r[4], dio: r[5] || '', trener: '', odKad: '', doKad: '' };
  });
}

/* ---------- Promjena grupe i nova sezona ---------- */
// Staro članstvo ostaje zapisano kao „Premješten”, pa dolasci i povijest ostaju uz staru grupu, a dijete je na popisu samo jednom.
// d.u je oznaka nove grupe ili 'ISPIS' za ispis iz kluba.
function premjesti(k, d) {
  trazi(jeAdmin(k));
  var ids = Array.isArray(d.clanovi) ? d.clanovi : [], ispis = d.u === 'ISPIS', grupe = {};
  sveGrupe().forEach(function (g) { grupe[g.id] = g; });
  provjeri(grupe[d.iz] && (ispis || grupe[d.u]) && d.iz !== d.u, 'Odaberite drugu trening grupu.');
  provjeri(ids.length > 0 && ids.length <= 100, 'Odaberite barem jednog sportaša.');
  var clanstva = [], nova = [], zapisi = [], regs = [], imena = [], vr = sada();
  ids.forEach(function (cid) {
    var c = nadjiClana(cid), m = nadjiClanstvo(cid, d.iz), stari = m.status;
    provjeri(ispis || (stari !== 'Ispisan' && stari !== 'Nije nastavio'), puno(c) + ' nije aktivan u toj grupi.');
    if (ispis && stari === 'Ispisan') return;
    imena.push(puno(c));
    if (!ispis) {
      var t = citaj('clanstva').filter(function (x) { return x.clan === cid && x.grupa === d.u; })[0];
      if (!t) { t = { clan: cid, _ime: puno(c), grupa: d.u, _grupa: grupe[d.u].naziv, status: stari, od: danas(), 'do': '' }; nova.push(t); }
      else if (['Aktivan', 'Probni', 'Pauza'].indexOf(t.status) < 0) promijeni('clanstva', t, { status: stari, od: danas(), 'do': '' });
      clanstva.push(t);
      citaj('registracije').forEach(function (r) { if (r.clan === cid && r.grupa === d.iz && r.status === 'Poslano') { promijeni('registracije', r, { grupa: d.u }); regs.push(bez(r)); } });
    }
    promijeni('clanstva', m, { status: ispis ? 'Ispisan' : PREMJESTEN, 'do': danas() });
    clanstva.push(m);
    zapisi.push({ vrijeme: vr, clan: cid, grupa: ispis ? d.iz : d.u, stari: ispis ? stari : grupe[d.iz].kratko, novi: ispis ? 'Ispisan' : grupe[d.u].kratko, tko: k.email, nap: ispis ? 'Skupni ispis' : 'Promjena grupe' });
  });
  dodaj('clanstva', nova);
  dodaj('promjene', zapisi);
  var cl = ispis && imena.length ? nakonStatusa(ids) : { redci: [], opis: '' };
  if (imena.length) {
    var naslov = ispis ? 'Ispis iz kluba: ' : 'Promjena grupe: ', kamo = ispis ? grupe[d.iz].kratko : grupe[d.iz].kratko + ' → ' + grupe[d.u].kratko;
    var treneri = ispis ? [] : sviKorisnici().filter(function (x) { return x.aktivan && x.uloga === 'Trener' && x.grupe.indexOf(d.u) >= 0 && prima(x, 'grupa'); }).map(function (x) { return x.email; });
    posalji(adminiZa('grupa').concat(klubZa('grupa'), treneri), naslov + (imena.length === 1 ? imena[0] + ', ' + kamo : kamo + ' (' + imena.length + ')'),
      naslov + kamo + '\nPromijenio/la: ' + k.ime + '\n\nSportaši (' + imena.length + '):\n' + imena.join('\n') + (cl.opis && !treneri.length ? '\n\n' + cl.opis : ''), ispis ? 'promjene' : 'grupa-' + d.u.toLowerCase());
  }
  return { patch: { clanstva: clanstva.map(bez), promjene: zapisi.map(bez).reverse(), registracije: regs, clanarine: cl.redci, imena: imeKorisnika(k) } };
}

function upisiPostavku(naziv, v) {
  var sh = baza().getSheetByName('Postavke'), n = sh.getLastRow(), red = 0;
  sh.getRange(1, 1, n, 1).getValues().forEach(function (r, i) { if (String(r[0]).trim().toLowerCase() === naziv.toLowerCase()) red = i + 1; });
  if (!red) { red = n + 1; sh.getRange(red, 1).setValue(naziv); }
  sh.getRange(red, 2).setNumberFormat(jeDatum(v) ? 'dd.mm.yyyy' : '@').setValue(jeDatum(v) ? uCeliju(v, 'd') : v);
}

// Nova sezona: arhivira bazu, prazni RP obrasce i od danas računa treninge, utakmice i naknade ispočetka. Članovi, statusi i članarine ostaju.
function novaSezona(k, d) {
  trazi(jeAdmin(k));
  var stara = postavkeKluba().sezona, g = String(d.sezona || '').match(/^(\d{4})\/(\d{2})$/);
  provjeri(g && Number(g[2]) === (Number(g[1]) + 1) % 100, 'Sezonu upišite u obliku 2027/28.');
  provjeri(d.sezona > stara, 'Nova sezona mora biti nakon sezone ' + stara + '.');
  DriveApp.getFileById(baza().getId()).makeCopy('KK Radnik baza - arhiva ' + stara.replace('/', '-') + ' (' + danas() + ')', mapaKopija());
  var l = list('clanovi');
  citaj('clanovi').forEach(function (c) { if (c.rp) promijeni('clanovi', c, { rp: '' }); });
  l.sh.getRange(1, l.st.rp + 1).setValue('RP ' + d.sezona);
  upisiPostavku('Sezona', d.sezona);
  upisiPostavku('Početak sezone', danas());
  posalji(adminiZa('sezona').concat(klubZa('sezona')), 'Započeta sezona ' + d.sezona, k.ime + ' je započeo/la sezonu ' + d.sezona + '. RP obrasci su ispražnjeni, a baza prošle sezone spremljena je kao arhiva na klupskom Driveu.', 'vise');
  return { osvjezi: true };
}

function posaljiRegistraciju(k, d) {
  trazi(vodi(k, d.grupa));
  var c = nadjiClana(d.clan), m = nadjiClanstvo(d.clan, d.grupa);
  provjeri(m.status === 'Probni', 'Zahtjev se šalje samo za dijete na probnim treninzima.');
  provjeri(!citaj('registracije').some(function (r) { return r.clan === c.id && r.status === 'Poslano'; }), 'Zahtjev za ovo dijete već je poslan.');
  var o = provjeriPolja(d.polja, jeAdmin(k) ? POLJA_CLANA : POLJA_TRENERA);
  ['ime', 'prezime', 'oib', 'adresa', 'mjesto', 'drzava', 'dob', 'spol', 'roditelj', 'tel'].forEach(function (p) {
    provjeri((p in o ? o[p] : c[p]) !== '', 'Nedostaje obavezno polje: ' + TABLICE.clanovi.polja[p][0] + '.');
  });
  spremiPolja(c, o);
  var r = { id: noviId('registracije', 'id', 'R')(), poslano: sada(), trener: k.email, clan: c.id, grupa: d.grupa, status: 'Poslano', obradio: '', obradjeno: '' };
  dodaj('registracije', [r]);
  javiAdminima(k, 'registracija', 'Zahtjev za registraciju: ' + c.ime + ' ' + c.prezime,
    k.ime + ' je ispunio/la zahtjev za registraciju. Podaci čekaju upis u Som Sport.\n\nDijete: ' + c.ime + ' ' + c.prezime + '\nGrupa: ' + nazivGrupe(d.grupa), 'registracije');
  return { patch: { clanovi: [bez(c)], registracije: [bez(r)], imena: imeKorisnika(k) } };
}

function registracijaUpisana(k, d) {
  trazi(jeAdmin(k));
  var r = citaj('registracije').filter(function (x) { return x.id === d.id; })[0];
  provjeri(r, 'Zahtjev nije pronađen.');
  provjeri(r.status === 'Poslano', 'Zahtjev je već označen kao upisan.');
  promijeni('registracije', r, { status: 'Upisano', obradio: k.email, obradjeno: sada() });
  var c = nadjiClana(r.clan), patch = { registracije: [bez(r)], imena: imeKorisnika(k) };
  var m = nadjiClanstvo(r.clan, r.grupa);
  if (m.status === 'Probni') {
    promijeni('clanstva', m, { status: 'Aktivan', od: danas(), 'do': '' });
    patch.clanstva = [bez(m)];
    patch.promjene = [zabiljezi(r.clan, r.grupa, 'Probni', 'Aktivan', k.email, 'Upisan u Som Sport')];
    var cl = nakonStatusa([r.clan]);
    patch.clanarine = cl.redci;
    javiStatus(c, r.grupa, 'Probni', 'Aktivan', k.ime, 'Upisan u Som Sport', cl.opis);
  }
  javi(r.trener, k, 'upisano', 'Upisano: ' + c.ime + ' ' + c.prezime,
    'Dijete ' + c.ime + ' ' + c.prezime + ' (' + nazivGrupe(r.grupa) + ') upisano je u Som Sport i sada je aktivni član.', 'clan-' + c.id.toLowerCase());
  return { patch: patch };
}

/* ---------- Ispričnice ---------- */
// Razlog je nastavak rečenice „… je izostao s nastave zbog”, pa se točka na kraju i znakovi posebnog značenja uklanjaju.
function cistRazlog(v) { return cist(v, 220).replace(/\s+/g, ' ').replace(/[$\\{}]/g, '').replace(/[.\s]+$/, ''); }
function puno(c) { return c.ime + ' ' + c.prezime; }

// Provjere i novi redci, još neupisani. Zajedničko zahtjevu trenera i ispričnici koju administrator izrađuje sam.
function noveIspricnice(k, d) {
  var razlog = cistRazlog(d.razlog), izbor = Array.isArray(d.izbor) ? d.izbor : [];
  provjeri(jeDatum(d.datum), 'Odaberite datum izostanka.');
  provjeri(razlog, 'Upišite razlog izostanka.');
  provjeri(izbor.length > 0 && izbor.length <= 100, 'Odaberite barem jednog sportaša.');
  var id = noviId('ispricnice', 'id', 'I'), zid = noviId('ispricnice', 'zahtjev', 'Z')(), vr = sada();
  var uzeto = {}, vec = {};
  citaj('ispricnice').forEach(function (r) { if (r.datum === d.datum && r.status !== 'Odbijeno') vec[r.clan] = 1; });
  izbor = izbor.filter(function (x) { return uzeto[x[0]] ? false : (uzeto[x[0]] = true); }); // jedan sportaš, jedna ispričnica
  var imaju = izbor.filter(function (x) { return vec[x[0]]; }).map(function (x) { return puno(nadjiClana(x[0])); });
  provjeri(!imaju.length, 'Za ' + hrDatum(d.datum) + ' već postoji zahtjev ili ispričnica: ' + imaju.join(', ') + '. Maknite ih iz odabira.');
  return izbor.map(function (x) {
    trazi(vodi(k, x[1]));
    if (rpGrupe(nadjiClana(x[0])).indexOf(x[1]) < 0) nadjiClanstvo(x[0], x[1]);
    return { id: id(), zahtjev: zid, poslano: vr, trener: k.email, clan: x[0], grupa: x[1], datum: d.datum, razlog: razlog, status: 'Zatraženo',
      obradio: '', obradjeno: '', komu: '', rod: '', pdf: '' };
  });
}

function traziIspricnicu(k, d) {
  var redci = noveIspricnice(k, d), prvi = redci[0];
  dodaj('ispricnice', redci);
  javiAdminima(k, 'ispricnica', 'Zahtjev za ispričnice za ' + hrDatum(d.datum) + ' (' + redci.length + ')',
    k.ime + ' traži ispričnice za školu i čeka vaše odobrenje.\n\nDatum izostanka: ' + hrDatum(d.datum) + '\nIzostanak zbog: ' + prvi.razlog + '\nSportaši: ' +
    redci.map(function (r) { return puno(nadjiClana(r.clan)); }).join(', '), 'ispricnica-' + prvi.zahtjev.toLowerCase(), 'Pregledaj i odobri');
  return { patch: { ispricnice: redci.map(bez), imena: imeKorisnika(k) } };
}

// Administrator izrađuje ispričnicu bez zahtjeva trenera: redci su odmah izdani, a PDF izrađuje pdfIspricnice.
// d.stavke: dijete → { komu, rod, ispravljeno }. Obavijest se ne šalje; trener grupe ispričnicu vidi u aplikaciji.
function napraviIspricnicu(k, d) {
  trazi(jeAdmin(k));
  var stavke = d.stavke || {}, redci = noveIspricnice(k, d);
  redci.forEach(function (r) {
    var x = provjeriStavku(stavke[r.clan]);
    r.status = 'Izdano'; r.obradio = k.email; r.obradjeno = r.poslano; r.komu = x.komu; r.rod = x.rod;
  });
  dodaj('ispricnice', redci);
  var clanovi = redci.filter(function (r) { return stavke[r.clan].ispravljeno; }).map(function (r) { return zapamtiOblik(r, r); });
  return { ids: redci.map(function (r) { return r.id; }), patch: { ispricnice: redci.map(bez), clanovi: clanovi, imena: imeKorisnika(k) } };
}

// Provjerava oblik imena koji ide u rečenicu „vašem učeniku …”
function provjeriStavku(x) {
  var komu = cist(x && x.komu, 120).replace(/[$\\{}]/g, ''), rod = x && x.rod;
  provjeri(komu, 'Upišite ime učenika za ispričnicu.');
  provjeri(rod === 'M' || rod === 'Ž', 'Odaberite učenik ili učenica.');
  return { komu: komu, rod: rod };
}
// Ispravak koji je administrator upisao pamti se uz dijete za sljedeći put.
function zapamtiOblik(r, x) {
  var c = nadjiClana(r.clan), o = { komu: x.komu };
  if (!c.spol) o.spol = x.rod;
  promijeni('clanovi', c, o);
  return bez(c);
}

function obradiIspricnicu(k, d) {
  trazi(jeAdmin(k));
  provjeri(d.status === 'Izdano' || d.status === 'Odbijeno', 'Odaberite odobri ili odbij.');
  var redci = citaj('ispricnice').filter(function (r) { return r.zahtjev === d.zahtjev && r.status === 'Zatraženo'; });
  provjeri(redci.length, 'Zahtjev je već obrađen. Osvježite aplikaciju.');
  var vr = sada(), da = d.status === 'Izdano', clanovi = [], izmjene = redci.map(function (r) {
    var o = { status: d.status, obradio: k.email, obradjeno: vr };
    if (da) {
      var x = provjeriStavku((d.stavke || {})[r.id]);
      o.komu = x.komu; o.rod = x.rod; o.razlog = cistRazlog(d.razlog || r.razlog);
      provjeri(o.razlog, 'Upišite razlog izostanka.');
    }
    return o;
  });
  redci.forEach(function (r, i) {
    promijeni('ispricnice', r, izmjene[i]);
    if (da && d.stavke[r.id].ispravljeno) clanovi.push(zapamtiOblik(r, izmjene[i]));
  });
  javi(redci[0].trener, k, 'odgovor', 'Ispričnice za ' + hrDatum(redci[0].datum) + (da ? ': odobrene' : ': odbijene'),
    da ? 'Vaš zahtjev za ispričnice je odobren. PDF za svakog sportaša preuzmite u aplikaciji i pošaljite roditelju.\n\nDatum izostanka: ' + hrDatum(redci[0].datum) +
      '\nIzostanak zbog: ' + redci[0].razlog + '\nBroj ispričnica: ' + redci.length
      : 'Vaš zahtjev za ispričnice je odbijen. Za razlog se javite administratoru.\n\nDatum izostanka: ' + hrDatum(redci[0].datum) + '\nIzostanak zbog: ' + redci[0].razlog,
    'ispricnica-' + d.zahtjev.toLowerCase(), da ? 'Preuzmi ispričnice' : 'Otvori zahtjev');
  return { patch: { ispricnice: redci.map(bez), clanovi: clanovi, imena: imeKorisnika(k) } };
}

function nadjiIspricnicu(id) {
  var r = citaj('ispricnice').filter(function (x) { return x.id === id; })[0];
  provjeri(r, 'Ispričnica nije pronađena.');
  return r;
}

// Ispravak već odobrene ispričnice: stari PDF ide u smeće, a novi se izrađuje pri sljedećem otvaranju.
function ispraviIspricnicu(k, d) {
  trazi(jeAdmin(k));
  var r = nadjiIspricnicu(d.id), x = provjeriStavku(d), razlog = cistRazlog(d.razlog);
  provjeri(r.status === 'Izdano', 'Ispričnica još nije odobrena.');
  provjeri(razlog, 'Upišite razlog izostanka.');
  if (r.pdf) { try { DriveApp.getFileById(r.pdf).setTrashed(true); } catch (err) { console.warn('Stari PDF: ' + err); } }
  promijeni('ispricnice', r, { komu: x.komu, rod: x.rod, razlog: razlog, pdf: '' });
  return { patch: { ispricnice: [bez(r)], clanovi: d.ispravljeno ? [zapamtiOblik(r, x)] : [] } };
}

// Vraća PDF (base64). Ako još ne postoji ili je obrisan s Drivea, prvo ga izradi i spremi u mapu.
function pdfIspricnice(k, d) {
  var r = nadjiIspricnicu(d.id);
  trazi(vidiSve(k) || vodi(k, r.grupa));
  provjeri(r.status === 'Izdano', 'Ispričnica još nije odobrena.');
  var f = postojeciPdf(r);
  if (!f) { f = izradiPdf(r); r = nadjiIspricnicu(d.id); }
  var odg = { patch: { ispricnice: [bez(r)] } };
  if (!d.samoIzrada) { odg.ime = f.getName(); odg.b64 = Utilities.base64Encode(f.getBlob().getBytes()); }
  return odg;
}

function postojeciPdf(r) {
  if (!r.pdf) return null;
  try { var f = DriveApp.getFileById(r.pdf); return f.isTrashed() ? null : f; } catch (err) { return null; }
}

var MJESECI = ['siječnja', 'veljače', 'ožujka', 'travnja', 'svibnja', 'lipnja', 'srpnja', 'kolovoza', 'rujna', 'listopada', 'studenoga', 'prosinca'];
// Polja predloška: u dokumentu stoje u dvostrukim vitičastim zagradama, npr. {{komu}}
function poljaIspricnice(r, c) {
  var i = r.obradjeno.slice(0, 10).split('-'), o = r.datum.split('-'), z = r.rod === 'Ž';
  return {
    'datum': i[2] + '.' + i[1] + '.' + i[0] + '.',
    'dan izostanka': Number(o[2]) + '. ' + MJESECI[Number(o[1]) - 1] + ' ' + o[0] + '.',
    'vašem učeniku': z ? 'vašoj učenici' : 'vašem učeniku',
    'komu': r.komu, 'ime': c.ime.replace(/[$\\{}]/g, ''), 'izostao': z ? 'izostala' : 'izostao', 'razlog': r.razlog
  };
}

function izradiPdf(r) {
  var c = nadjiClana(r.clan), mapa = mapaPdf(), kopija = predlozak().makeCopy('Ispričnica u izradi ' + r.id, mapa), f;
  try {
    var dok = DocumentApp.openById(kopija.getId()), polja = poljaIspricnice(r, c);
    Object.keys(polja).forEach(function (p) { dok.getBody().replaceText('\\{\\{' + p + '\\}\\}', polja[p]); });
    dok.saveAndClose();
    f = mapa.createFile(kopija.getAs('application/pdf').setName(r.datum + ' Ispričnica ' + puno(c) + '.pdf'));
  } finally {
    kopija.setTrashed(true);
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    MEM_ = {};
    var sad = nadjiIspricnicu(r.id), drugi = postojeciPdf(sad);
    if (drugi) { f.setTrashed(true); return drugi; } // netko je isti PDF izradio u međuvremenu
    promijeni('ispricnice', sad, { pdf: f.getId() });
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return f;
}

function mapaBaze() {
  var it = DriveApp.getFileById(baza().getId()).getParents();
  return it.hasNext() ? it.next() : DriveApp.getRootFolder();
}
function mapaPdf() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('MAPA_PDF'), m;
  if (id) { try { m = DriveApp.getFolderById(id); if (!m.isTrashed()) return m; } catch (err) { console.warn('Mapa: ' + err); } }
  var uz = mapaBaze(), it = uz.getFoldersByName(POSTAVKE.MAPA_PDF);
  m = it.hasNext() ? it.next() : uz.createFolder(POSTAVKE.MAPA_PDF);
  props.setProperty('MAPA_PDF', m.getId());
  return m;
}
function predlozak() {
  var it = mapaBaze().getFilesByName(POSTAVKE.PREDLOZAK);
  while (it.hasNext()) { var f = it.next(); if (f.getMimeType() === 'application/vnd.google-apps.document') return f; }
  throw greska('predlozak', 'U mapi s bazom nema Google dokumenta "' + POSTAVKE.PREDLOZAK + '".');
}

// Svake noći: PDF-ovi koji nedostaju i članarine obitelji, ako je netko u tablici ručno mijenjao oznaku obitelji ili datum rođenja.
function nocniPosao() {
  dovrsiPdfove();
  MEM_ = {};
  var o = {};
  citaj('clanarine').forEach(function (f) { if (f.obitelj) o[f.obitelj] = 1; });
  Object.keys(o).forEach(izracunajObitelj);
}
// PDF nedostaje npr. ako je administrator zatvorio aplikaciju odmah nakon odobrenja.
function dovrsiPdfove() {
  MEM_ = {};
  citaj('ispricnice').filter(function (r) { return r.status === 'Izdano' && !r.pdf; }).slice(0, 25).forEach(function (r) {
    try { MEM_ = {}; izradiPdf(nadjiIspricnicu(r.id)); } catch (err) { console.error('PDF ' + r.id + ': ' + err); }
  });
}

/* ---------- Korisnici ---------- */
function provjeriKorisnika(d) {
  var o = { ime: cist(d.ime, 80), uloga: d.uloga, grupe: '' }, sve = citaj('grupe').map(function (g) { return g.id; });
  provjeri(o.ime, 'Upišite ime i prezime.');
  provjeri(ULOGE.indexOf(o.uloga) >= 0, 'Odaberite ulogu.');
  if (o.uloga === 'Trener') {
    var g = (d.grupe || []).filter(function (x) { return sve.indexOf(x) >= 0; });
    provjeri(g.length, 'Trener mora imati barem jednu grupu.');
    o.grupe = g.join(', ');
  }
  return o;
}
function odgovorKorisnici() { MEM_ = {}; return { patch: { korisnici: sviKorisnici().map(bez), grupe: sveGrupe(), rpGrupe: naziviGrupa() } }; }

function dodajKorisnika(k, d) {
  trazi(jeAdmin(k));
  var email = cist(d.email, 120).toLowerCase(), o = provjeriKorisnika(d);
  provjeri(jeMail(email), 'E-mail nije ispravan.');
  provjeri(!sviKorisnici().some(function (x) { return kljucMaila(x.email) === kljucMaila(email); }), 'Taj e-mail već je na popisu korisnika.');
  o.email = email; o.aktivan = 'DA';
  dodaj('korisnici', [o]);
  return odgovorKorisnici();
}
function retakKorisnika(email) {
  var r = citaj('korisnici').filter(function (x) { return kljucMaila(x.email) === kljucMaila(email); })[0];
  provjeri(r, 'Korisnik nije pronađen.');
  return r;
}
function urediKorisnika(k, d) {
  trazi(jeAdmin(k));
  var r = retakKorisnika(d.email), o = provjeriKorisnika(d), ja = kljucMaila(d.email) === kljucMaila(k.email);
  o.aktivan = d.aktivan === false ? 'NE' : 'DA';
  provjeri(!ja || (o.uloga === 'Administrator' && o.aktivan === 'DA'), 'Sebi ne možete oduzeti administratorski pristup.');
  promijeni('korisnici', r, o);
  if (o.aktivan === 'NE') ponistiSesije(d.email);
  return odgovorKorisnici();
}
function odjaviKorisnika(k, d) {
  trazi(jeAdmin(k));
  retakKorisnika(d.email);
  return { broj: ponistiSesije(d.email), patch: {} };
}

/* ---------- Obavijesti ---------- */
// Obavijest nikad ne smije spriječiti spremanje podataka: greška se samo zabilježi.
function posalji(kome, naslov, tekst, stranica, gumb) {
  var vec = {};
  kome = kome.filter(function (m) { var kl = kljucMaila(m); if (!m || vec[kl]) return false; vec[kl] = 1; return true; });
  if (!kome.length) return;
  var veza = POSTAVKE.APP_URL + '#' + stranica;
  var html = function (t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  try {
    if (MailApp.getRemainingDailyQuota() < kome.length) { console.warn('Dnevna granica za email je potrošena: ' + naslov); return; }
    MailApp.sendEmail({ to: kome.join(','), subject: '[KK Radnik' + (jeTest() ? ' TEST' : '') + '] ' + naslov, name: 'KK Radnik aplikacija',
      body: tekst + '\n\n' + (gumb || 'Otvori u aplikaciji') + ': ' + veza,
      htmlBody: '<div style="font:16px/1.5 Arial,sans-serif;color:#1b1a18">' + html(tekst).replace(/\n/g, '<br>') +
        '<p style="margin:24px 0"><a href="' + html(veza) + '" style="display:inline-block;background:#d71920;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">' +
        html(gumb || 'Otvori u aplikaciji') + '</a></p></div>' });
  } catch (err) { console.error('Email nije poslan: ' + err); }
}
// Testna baza (vidi napraviTestnuBazu) javlja samo administratorima, ne i na adresu kluba.
function jeTest() { return PropertiesService.getScriptProperties().getProperty('TEST') === '1'; }
function klubZa(vrsta) { return !jeTest() && prima('Klub', vrsta) ? [POSTAVKE.KLUB_MAIL] : []; }
function adminiZa(vrsta) { return sviKorisnici().filter(function (x) { return x.aktivan && jeAdmin(x) && prima(x, vrsta); }).map(function (x) { return x.email; }); }

// List Obavijesti: kome (uloga, Klub ili ključ maila) → { vrsta: true/false }. Bez lista i kod greške u njemu vrijedi: svi primaju sve.
function pravilaObavijesti() {
  var out = {};
  if (!baza().getSheetByName(TABLICE.obavijesti.list)) return out;
  try {
    citaj('obavijesti').forEach(function (r) {
      var x = out[grupaObavijesti(r.kome) ? r.kome : kljucMaila(r.kome)] = {};
      OBAVIJESTI.forEach(function (v) { var s = r[v.id].toUpperCase(); if (s === 'DA' || s === 'NE') x[v.id] = s === 'DA'; });
    });
  } catch (err) { console.error('Obavijesti: ' + err); return {}; }
  return out;
}
function grupaObavijesti(kome) { return ULOGE.concat('Klub').indexOf(kome) >= 0; }
// x: korisnik ili 'Klub'. Postavka korisnika ima prednost pred postavkom njegove uloge.
function prima(x, vrsta) {
  var p = pravilaObavijesti(), svoje = (x.uloga && p[kljucMaila(x.email)]) || {}, uloga = p[x.uloga || 'Klub'] || {};
  return vrsta in svoje ? svoje[vrsta] : uloga[vrsta] !== false;
}
function obavijestiVan() {
  var p = pravilaObavijesti(), out = {};
  ULOGE.concat('Klub').forEach(function (u) { out[u] = p[u] || {}; });
  sviKorisnici().forEach(function (x) { var s = p[kljucMaila(x.email)]; if (s && Object.keys(s).length) out[x.email] = s; });
  return { vrste: OBAVIJESTI, klub: POSTAVKE.KLUB_MAIL, pravila: out };
}
// d.kome: uloga, 'Klub' ili email korisnika; d.polja: vrsta → true, false ili null (kao uloga)
function spremiObavijesti(k, d) {
  trazi(jeAdmin(k));
  var skupno = grupaObavijesti(d.kome), kor = skupno ? null : korisnikIzRetka(retakKorisnika(d.kome)), uloga = skupno ? d.kome : kor.uloga, o = {};
  Object.keys(d.polja || {}).forEach(function (v) {
    provjeri(OBAVIJESTI.some(function (x) { return x.id === v && x.za.indexOf(uloga) >= 0; }), 'Tu obavijest ne dobiva ta uloga.');
    o[v] = d.polja[v] === true ? 'DA' : d.polja[v] === false ? 'NE' : '';
  });
  if (!baza().getSheetByName(TABLICE.obavijesti.list)) napraviList('obavijesti');
  var r = citaj('obavijesti').filter(function (x) { return skupno ? x.kome === d.kome : kljucMaila(x.kome) === kljucMaila(kor.email); })[0];
  if (r) promijeni('obavijesti', r, o);
  else { o.kome = skupno ? d.kome : kor.email; dodaj('obavijesti', [o]); }
  MEM_ = {};
  return { patch: { obavijesti: obavijestiVan() } };
}
// Zahtjevi idu administratorima, osim onome tko je zahtjev poslao.
function javiAdminima(k, vrsta, naslov, tekst, stranica, gumb) {
  posalji(adminiZa(vrsta).filter(function (m) { return kljucMaila(m) !== kljucMaila(k.email); }), naslov, tekst, stranica, gumb);
}
// Promjena statusa ide administratorima i na adresu kluba, bez obzira na to tko ju je napravio.
function javiStatus(c, gid, stari, novi, tko, nap, dodatak) {
  posalji(adminiZa('status').concat(klubZa('status')), 'Status: ' + puno(c) + ' → ' + novi,
    'Promijenjen je status djeteta.\n\nDijete: ' + puno(c) + '\nGrupa: ' + nazivGrupe(gid) + '\nStatus: ' + stari + ' → ' + novi +
    '\nPromijenio/la: ' + tko + (nap ? '\nNapomena: ' + nap : '') + (dodatak ? '\n\n' + dodatak : ''), 'clan-' + c.id.toLowerCase());
}
function javi(email, k, vrsta, naslov, tekst, stranica, gumb) {
  var x = nadjiKorisnika(email);
  if (x && x.email !== k.email && prima(x, vrsta)) posalji([x.email], naslov, tekst, stranica, gumb);
}

/* ---------- Okidači ---------- */
// Ručna promjena statusa u listu Članstva upisuje se u dnevnik i javlja administratorima i klubu.
function naIzmjenu(e) {
  var sh = e.range.getSheet();
  if (sh.getName() !== TABLICE.clanstva.list) return;
  MEM_ = {};
  var st = list('clanstva').st.status + 1, r1 = Math.max(2, e.range.getRow()), r2 = e.range.getLastRow();
  if (e.range.getColumn() > st || e.range.getLastColumn() < st) return;
  LockService.getScriptLock().waitLock(20000); // otpušta se sam kad skripta završi
  var tko = '';
  try { tko = e.user ? e.user.getEmail() : ''; } catch (err) { tko = ''; }
  var jedna = r1 === r2 && e.range.getColumn() === e.range.getLastColumn(), opis = [], djeca = [];
  citaj('clanstva').forEach(function (m) {
    if (m._r < r1 || m._r > r2) return;
    var stari = jedna ? String(e.oldValue || '') : '';
    if (stari === m.status) return;
    zabiljezi(m.clan, m.grupa, stari, m.status, tko || 'izravno u tablici', 'Promijenjeno izravno u tablici');
    opis.push(m._ime + ' (' + nazivGrupe(m.grupa) + '): ' + (stari || '?') + ' → ' + (m.status || 'bez statusa'));
    djeca.push(m.clan);
  });
  if (djeca.length) { var cl = nakonStatusa(djeca); if (cl.opis) opis.push('', cl.opis); }
  if (opis.length) posalji(adminiZa('status').concat(klubZa('status')), djeca.length === 1 ? 'Status: ' + opis[0] : 'Statusi promijenjeni u tablici (' + djeca.length + ')',
    'Status je promijenjen izravno u Google tablici.\n\n' + opis.join('\n'), 'promjene');
}

function mapaKopija() {
  var ime = 'Aplikacija - kopije baze', it = DriveApp.getFoldersByName(ime), mapa = null;
  while (it.hasNext() && !mapa) { var f = it.next(); if (f.getOwner() && f.getOwner().getEmail() === Session.getEffectiveUser().getEmail()) mapa = f; }
  return mapa || DriveApp.createFolder(ime);
}
function tjednaKopija() {
  var mapa = mapaKopija();
  var pocetak = 'KK Radnik baza - kopija ';
  DriveApp.getFileById(baza().getId()).makeCopy(pocetak + danas(), mapa);
  var stare = [], fi = mapa.getFiles();
  while (fi.hasNext()) { var d = fi.next(); if (d.getName().indexOf(pocetak) === 0) stare.push(d); }
  stare.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
  stare.slice(POSTAVKE.KOPIJA_TJEDANA).forEach(function (d) { d.setTrashed(true); });
}

/* ---------- Jednokratno postavljanje ---------- */
// Pokrenuti jednom nakon lijepljenja koda. Smije se pokrenuti i ponovno.
function postavi() {
  MEM_ = {};
  var ss = baza();
  provjeri(ss, 'Skriptu treba otvoriti iz tablice: Proširenja → Apps Script.');
  ss.setSpreadsheetTimeZone(POSTAVKE.ZONA);
  dopuniListove();
  dopuniStupce();
  prilagodiRp();
  osvjeziFormule();
  var cs = list('clanstva');
  cs.sh.getRange(2, cs.st.status + 1, cs.sh.getMaxRows() - 1, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSI.concat(PREMJESTEN), true).setAllowInvalid(false).build());

  var ko = list('korisnici');
  ko.sh.getRange(2, ko.st.uloga + 1, ko.sh.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ULOGE, true).setAllowInvalid(false).build());

  Object.keys(TABLICE).forEach(function (kl) {
    var l = list(kl); // javlja ako nedostaje list ili stupac
    Object.keys(l.polja).forEach(function (p) {
      if (l.polja[p][1] === 't' || l.polja[p][1] === 'd') l.sh.getRange(2, l.st[p] + 1, l.sh.getMaxRows() - 1, 1).setNumberFormat(FORMAT_[l.polja[p][1]]);
    });
  });

  // Zaključavanje strukture: naslovi, oznake i dnevnik. Aplikacija i dalje može pisati.
  ss.getProtections(SpreadsheetApp.ProtectionType.RANGE).concat(ss.getProtections(SpreadsheetApp.ProtectionType.SHEET))
    .forEach(function (z) { if (String(z.getDescription()).indexOf('KKR:') === 0) z.remove(); });
  var zakljucaj = function (z, opis) { z.setDescription('KKR: ' + opis); z.removeEditors(z.getEditors()); };
  Object.keys(TABLICE).forEach(function (kl) {
    var l = list(kl);
    if (kl === 'promjene') { zakljucaj(l.sh.protect(), 'dnevnik promjena'); return; }
    zakljucaj(l.sh.getRange(1, 1, 1, l.sirina).protect(), 'naslovi, ' + TABLICE[kl].list);
    if (['clanovi', 'grupe', 'sluzbene', 'pomocni', 'termini'].indexOf(kl) >= 0) zakljucaj(l.sh.getRange(2, 1, l.sh.getMaxRows() - 1, 1).protect(), 'oznake, ' + TABLICE[kl].list);
  });

  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['naIzmjenu', 'tjednaKopija', 'dovrsiPdfove', 'nocniPosao'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('naIzmjenu').forSpreadsheet(ss).onEdit().create();
  if (!jeTest()) ScriptApp.newTrigger('tjednaKopija').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).inTimezone(POSTAVKE.ZONA).create();
  ScriptApp.newTrigger('nocniPosao').timeBased().everyDays(1).atHour(5).inTimezone(POSTAVKE.ZONA).create();
  mapaPdf();

  provjera();
}

function noviList(ime, naslovi) {
  var sh = baza().insertSheet(ime);
  if (naslovi.length > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), naslovi.length - sh.getMaxColumns());
  sh.getRange(1, 1, 1, naslovi.length).setValues([naslovi]).setFontWeight('bold').setBackground('#ffc928');
  sh.setFrozenRows(1);
  return sh;
}
function napraviList(kl) {
  var naslovi = Object.keys(TABLICE[kl].polja).map(function (p) { return TABLICE[kl].polja[p][0]; }), sh = noviList(TABLICE[kl].list, naslovi);
  // naslovi izgledaju kao u ostalim listovima te tablice
  baza().getSheetByName(TABLICE.registracije.list).getRange(1, 1).copyTo(sh.getRange(1, 1, 1, naslovi.length), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  console.log('Dodan list "' + TABLICE[kl].list + '"');
}
// Dodaje listove i postavke koji su u kod uvedeni nakon što je tablica napravljena. U testnoj bazi puni ih izmišljenim osobama.
function dopuniListove() {
  var novi = Object.keys(TABLICE).filter(function (kl) { return TABLICE[kl].novi && !baza().getSheetByName(TABLICE[kl].list); });
  novi.forEach(napraviList);
  MEM_ = {};
  if (jeTest() && SLUZBENO.every(function (kl) { return novi.indexOf(kl) >= 0; })) { var pod = testneOsobe(); Object.keys(pod).forEach(function (kl) { dodaj(kl, pod[kl]); }); }
  if (novi.indexOf('termini') >= 0) dodaj('termini', pocetniTermini());
  if (jeTest() && novi.indexOf('raspored') >= 0) {
    // dvije izmišljene utakmice za sljedeći vikend
    var g = sveGrupe(), sub = pomakni(danas(), 13 - danUTjednu(danas()));
    dodaj('raspored', [[g[1], 'Domaća', sub, '10:00', '12:00', 'Modec', 'KK Uzorak', ''], [g[2], 'Gostujuća', pomakni(sub, 1), '17:00', '19:00', '', 'KK Primjer', 'Primjerovo, gradska dvorana']].map(function (r, i) {
      return { id: 'R000' + (i + 1), ekipa: r[0].id, _ekipa: r[0].kratko, vrsta: r[1], datum: r[2], od: r[3], 'do': r[4], dvorana: r[5], protivnik: r[6], mjesto: r[7], nap: '', tko: 'test', vrijeme: sada() }; }));
  }
  var post = baza().getSheetByName('Postavke'), ima = post.getRange(1, 1, post.getLastRow(), 1).getValues().map(function (r) { return String(r[0]).toLowerCase(); });
  [['Naknada po utakmici - zapisničar (€)', 7], ['Naknada po utakmici - statističar (€)', 20]].forEach(function (r) {
    if (ima.indexOf(r[0].toLowerCase()) < 0) post.getRange(post.getLastRow() + 1, 1, 1, 2).setNumberFormats([['@', '0.##']]).setValues([r]);
  });
  MEM_ = {};
}

// Dodaje stupce koji su u kod uvedeni nakon što je tablica napravljena. Postojeće podatke ne dira.
function dopuniStupce() {
  Object.keys(TABLICE).forEach(function (kl) {
    var op = TABLICE[kl], sh = baza().getSheetByName(op.list);
    if (!sh) return;
    Object.keys(op.polja).forEach(function (p) {
      if (!op.polja[p][2] && !op.polja[p][3]) return;
      var n = sh.getLastColumn(), naslovi = sh.getRange(1, 1, 1, n).getValues()[0].map(function (h) { return String(h).trim(); });
      if (op.polja[p][3]) {
        var i = naslovi.indexOf(op.polja[p][3]);
        if (i >= 0 && naslovi.indexOf(op.polja[p][0]) < 0) sh.getRange(1, i + 1).setValue(op.polja[p][0]);
        return;
      }
      if (naslovi.indexOf(op.polja[p][0]) >= 0) return;
      if (n + 1 > sh.getMaxColumns()) sh.insertColumnsAfter(n, 1);
      var novi = sh.getRange(1, n + 1);
      sh.getRange(1, n).copyTo(novi, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      novi.setValue(op.polja[p][0]);
      console.log('Dodan stupac "' + op.polja[p][0] + '" u list ' + op.list);
    });
  });
  MEM_ = {};
}

// RP obrazac je prije bio DA/NE, a sada je popis grupa. "DA" postaje grupa u kojoj dijete trenira.
function prilagodiRp() {
  var l = list('clanovi'), n = 0;
  l.sh.getRange(2, l.st.rp + 1, l.sh.getMaxRows() - 1, 1).clearDataValidations();
  citaj('clanovi').forEach(function (c) {
    if (c.rp !== 'DA' && c.rp !== 'NE') return;
    var g = c.rp === 'NE' ? [] : citaj('clanstva').filter(function (m) { return m.clan === c.id && m.status !== 'Ispisan' && m.status !== 'Nije nastavio'; }).map(function (m) { return m.grupa; });
    promijeni('clanovi', c, { rp: g.length ? provjeriRp(g.join(',')) : '' });
    n++;
  });
  if (n) console.log('RP obrazac: ' + n + ' oznaka DA/NE pretvoreno je u trening grupe.');
  MEM_ = {};
}

// Ispisuje stanje u zapisnik (Execution log). Ništa ne mijenja.
function provjera() {
  MEM_ = {};
  var ss = baza(), kor = sviKorisnici(), ja = Session.getEffectiveUser().getEmail();
  console.log('Tablica: ' + ss.getName() + ' (vremenska zona ' + ss.getSpreadsheetTimeZone() + ')');
  console.log('Skripta radi pod računom: ' + ja);
  console.log('Djece: ' + citaj('clanovi').length + ', članstava: ' + citaj('clanstva').length + ', korisnika: ' + kor.length);
  if (imaSluzbeno()) console.log('Službenih osoba: ' + citaj('sluzbene').length + ', zapisničara i statističara: ' + citaj('pomocni').length + ', utakmica: ' + citaj('utakmice').length);
  if (imaKalendar()) console.log('Redovnih termina treninga: ' + kalendarVan().termini.filter(function (t) { return !t.doKad; }).length + ', utakmica u kalendaru: ' + citaj('raspored').length);
  console.log('CLIENT_ID: ' + (POSTAVKE.CLIENT_ID ? 'upisan' : 'NEDOSTAJE'));
  try {
    var tekst = DocumentApp.openById(predlozak().getId()).getBody().getText();
    var fali = Object.keys(poljaIspricnice({ obradjeno: '2026-01-01', datum: '2026-01-01', komu: '', razlog: '' }, { ime: '' }))
      .filter(function (p) { return tekst.indexOf('{{' + p + '}}') < 0; });
    console.log(fali.length ? 'PAŽNJA: u predlošku ispričnice nedostaje: ' + fali.map(function (p) { return '{{' + p + '}}'; }).join(', ') : 'Predložak ispričnice: u redu');
  } catch (err) { console.log('PAŽNJA: ' + err.message); }
  var bezReda = citaj('clanarine').filter(function (f) { return f.red === '' && f.izuzece === ''; }).length;
  if (bezReda) console.log('Članarina: ' + bezReda + ' djece još treba razvrstati po obiteljima (u aplikaciji: Više → Članarine i obitelji).');
  console.log('Obavijesti o promjeni statusa: ' + adminiZa('status').concat(klubZa('status')).join(', '));
  var admini = {};
  kor.forEach(function (k) { if (jeAdmin(k)) admini[kljucMaila(k.email)] = 1; });
  admini[kljucMaila(ja)] = 1;
  var drugi = ss.getEditors().concat(ss.getViewers()).map(function (u) { return u.getEmail(); })
    .filter(function (m, i, a) { return m && a.indexOf(m) === i && !admini[kljucMaila(m)]; });
  console.log(drugi.length ? 'PAŽNJA: tablicu mogu otvoriti i osobe koje nisu administratori: ' + drugi.join(', ')
    : 'Dijeljenje je u redu: tablicu mogu otvoriti samo administratori.');
}

/* ---------- Testna baza ---------- */
// Isprobavanje aplikacije bez stvarnih podataka: u NOVOJ, praznoj Google tablici zalijepiti ovaj kod i pokrenuti ovu funkciju
// (umjesto postavi). Napravi sve listove, izmišljenu djecu i treninge te mapu "KK Radnik - TEST". U klupskoj bazi ne radi ništa.
function napraviTestnuBazu() {
  MEM_ = {};
  var ss = baza();
  provjeri(ss, 'Skriptu treba otvoriti iz tablice: Proširenja → Apps Script.');
  provjeri(ss.getSheets().every(function (sh) { return sh.getLastRow() === 0; }), 'Ova tablica nije prazna. Testna baza radi se samo u novoj, praznoj tablici. Ništa nije promijenjeno.');
  var korisnici = korisniciZaTest(), mapa = DriveApp.createFolder('KK Radnik - TEST'), prvi = ss.getSheets()[0], sezona = sezonaZa(danas());
  PropertiesService.getScriptProperties().setProperty('TEST', '1');
  ss.rename('TEST - KK Radnik baza');
  ss.setSpreadsheetLocale('hr_HR');
  ss.setSpreadsheetTimeZone(POSTAVKE.ZONA);
  DriveApp.getFileById(ss.getId()).moveTo(mapa);

  var post = noviList('Postavke', ['Postavka', 'Vrijednost']);
  post.getRange(7, 2).setNumberFormat('@');
  post.getRange(2, 1, 6, 2).setValues([['Članarina - prvo dijete (€)', 25], ['Članarina - drugo dijete (€)', 10],
    ['Članarina - treće i svako sljedeće dijete (€)', 0], ['Besplatno ako je adresa udaljenija od (km)', 25], ['Probno razdoblje (broj treninga)', 5], ['Sezona', sezona]]);
  Object.keys(TABLICE).forEach(function (kl) {
    var polja = TABLICE[kl].polja;
    if (TABLICE[kl].novi) return; // dodaje ih postavi()
    noviList(TABLICE[kl].list, Object.keys(polja).map(function (p) {
      var n = polja[p][0];
      return p === 'rp' ? 'RP ' + sezona : n === 'Grupe (GrupaID*' ? 'Grupe (GrupaID, odvojeno zarezom)' : n.replace('*', '');
    }));
  });
  ss.deleteSheet(prvi);

  var pod = testniPodaci(korisnici);
  Object.keys(pod).forEach(function (kl) { dodaj(kl, pod[kl]); });
  var l = list('clanarine');
  l.sh.getRange(2, l.st.iznos + 1, pod.clanarine.length, 1).setFormulas(pod.clanarine.map(function (f) { return [tekstFormule(f._r)]; }));

  var dok = DocumentApp.create(POSTAVKE.PREDLOZAK);
  dok.getBody().setText('PRIMJER IZ TESTNE BAZE, NE VRIJEDI KAO ISPRIČNICA\n\nKriževci, {{datum}}\n\nMolimo Vas da opravdate izostanak s nastave {{dan izostanka}} {{vašem učeniku}} {{komu}}.\n\n{{ime}} je {{izostao}} s nastave zbog {{razlog}}.');
  dok.saveAndClose();
  DriveApp.getFileById(dok.getId()).moveTo(mapa);
  SpreadsheetApp.flush();
  postavi();
  console.log('TESTNA BAZA je spremna. Mogu se prijaviti: ' + korisnici.map(function (k) { return k.email + ' (' + k.uloga + ')'; }).join(', '));
}

function sezonaZa(d) { var g = Number(d.slice(0, 4)) - (d.slice(5, 7) < '07' ? 1 : 0); return g + '/' + String(g + 1).slice(2); }

// Isti ljudi kao u klupskoj bazi (iz nje se samo čita), da se svatko može prijaviti. Bez nje je administrator onaj tko je pokrenuo skriptu.
function korisniciZaTest() {
  var it = DriveApp.getFilesByName('KK Radnik baza za aplikaciju v4'), sh = it.hasNext() ? SpreadsheetApp.openById(it.next().getId()).getSheetByName('Korisnici') : null, out = [];
  if (sh && sh.getLastRow() > 1) out = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().filter(function (r) { return jeMail(String(r[0]).trim()); })
    .map(function (r) { return { email: String(r[0]).trim(), ime: String(r[1]).trim(), uloga: String(r[2]).trim(), grupe: String(r[3]).trim(), aktivan: String(r[4]).trim() || 'DA' }; });
  if (!out.some(function (k) { return k.uloga === 'Administrator' && k.aktivan !== 'NE'; })) out.push({ email: Session.getEffectiveUser().getEmail(), ime: 'Administrator (test)', uloga: 'Administrator', grupe: '', aktivan: 'DA' });
  return out;
}

// Izmišljene službene osobe, zapisničari, statističari i utakmice zadnjih tjedana. IBAN-i nemaju stvarnu banku.
function testneOsobe() {
  var dan = function (n) { return Utilities.formatDate(new Date(Date.now() + n * 864e5), POSTAVKE.ZONA, 'yyyy-MM-dd'); }, dva = function (n) { return ('0' + n).slice(-2); };
  var iban = function (n) { var b = '0000000' + ('00000000000' + n).slice(-10); return 'HR' + dva(98 - mod97('HR00' + b)) + b; };
  var ljudi = function (imena, f) { return imena.split(', ').map(function (x, i) { var d = x.split(' '), o = f(i + 1); o.ime = d[0]; o.prezime = d[1]; o.aktivan = 'DA'; return o; }); };
  var out = {
    sluzbene: ljudi('Darko Klupić, Sanja Zviždić, Mirko Ploča, Goran Obručić, Vesna Tablić, Damir Parketić', function (i) {
      return { id: 'S000' + i, dob: (1970 + i * 4) + '-0' + i + '-1' + i, reg: String(80000 + i), vel: ['L', 'M', 'XL'][i % 3], oib: '0000000090' + i, tel: '091 000 900' + i, email: 'sluzbena' + i + '@example.com' }; }),
    pomocni: ljudi('Ana Semaforić, Ivan Zapisnić, Lucija Štoperica, Petar Minutić, Mia Sekundić, Josip Bilježnić, Nika Brojčić, Luka Postotić, Ema Tablić', function (i) {
      return { id: 'P000' + i, fun: FUNKCIJE[i < 6 ? 0 : i === 6 ? 2 : 1], dob: (2004 + i % 6) + '-0' + i + '-0' + i, vel: ['S', 'M', 'L'][i % 3], oib: '0000000080' + i, adresa: 'Testna ulica ' + i, iban: 'TEST - ' + iban(i) }; }),
    utakmice: []
  };
  [[-27, 1, 'KK Uzorak', [1, 2, 3], []], [-26, 3, 'M12, turnir u dvorani', ['2:4', '4:3'], []], [-20, 0, 'KK Proba', [1, 3, 5], [7, 8]], [-13, 2, '', [4, 5], []], [-12, 1, 'KK Ogled', [1, 2, 7], []], [-6, 0, 'KK Vježba', [3, 4, 5], [6, 9]], [-5, 2, 'M14, KK Uzorak', [1, 2], []]].forEach(function (u, i) {
    var ids = function (a) { return a.map(function (n) { return 'P000' + n; }).join(', '); }, imena = function (a) { return a.map(function (n) { var b = String(n).split(':'); return puno(out.pomocni[b[0] - 1]) + (b[1] ? ' (' + b[1] + ')' : ''); }).join(', '); };
    out.utakmice.push({ id: 'U000' + (i + 1), datum: dan(u[0]), natjecanje: NATJECANJA[u[1]].naziv, protivnik: u[2], zap: ids(u[3]), _zap: imena(u[3]), stat: ids(u[4]), _stat: imena(u[4]), nakZ: 7, nakS: 20, tko: 'test', vrijeme: dan(u[0]) + ' 20:00' });
  });
  return out;
}

// Sva imena, telefoni, adrese i OIB-i su izmišljeni.
function testniPodaci(korisnici) {
  var sjeme = 1971, r = function () { sjeme = (sjeme * 16807) % 2147483647; return sjeme / 2147483647; }, iz = function (a) { return a[Math.floor(r() * a.length)]; };
  var dan = function (n) { return Utilities.formatDate(new Date(Date.now() + n * 864e5), POSTAVKE.ZONA, 'yyyy-MM-dd'); }, dva = function (n) { return ('0' + n).slice(-2); }, cetiri = function (n) { return ('000' + n).slice(-4); };
  var M = 'Luka Ivan Marko Petar Josip Filip Jakov Mateo Karlo Leon Toma Noa Roko Fran David Lovro Gabriel Niko Vito Borna'.split(' '), Z = 'Mia Lucija Ema Ana Petra Sara Lana Marta Nika Eva Klara Iva Lea Rita Dora'.split(' ');
  var P = 'Testić Probić Primjerić Ogledić Uzorić Vježbić Pokusić Zamišljić Koševan Loptić Dresić Trojkić Skokić Dribličić Parketić Tablić Obručić Zviždić Klupić Navijačić'.split(' ');
  var prvaGod = Number(danas().slice(0, 4)) - (danas().slice(5, 7) < '07' ? 1 : 0), pocetak = prvaGod + '-09-01';
  // oznaka, naziv, termini, dani, broj djece, od godina, do godina, spol
  var G = [['G01', 'U9 - Mini Basket', 'Pon, Sri 17:00', [1, 3], 14, 7, 8, 'x'], ['G02', 'M11 - Mini Basket', 'Pon, Sri, Pet 18:00', [1, 3, 5], 16, 9, 10, 'm'], ['G03', 'M12 - Dječaci', 'Uto, Čet 18:00', [2, 4], 10, 11, 11, 'm'],
    ['G04', 'M13/14 - Pretkadeti', 'Uto, Čet 19:00', [2, 4], 10, 12, 13, 'm'], ['G05', 'M16/M18 - Kadeti/Juniori', 'Pon, Sri, Pet 19:30', [1, 3, 5], 14, 15, 17, 'm'], ['G06', 'Z13/Z14 - Djevojčice', 'Uto, Čet 17:00', [2, 4], 12, 12, 13, 'z'],
    ['G07', 'Područna škola - Orehovec', 'Sri 16:00', [3], 8, 8, 13, 'x'], ['G08', 'Područna škola - Žabno', 'Pet 16:00', [5], 6, 8, 13, 'x'], ['G09', 'Područna škola - G. Rijeka', 'Čet 16:00', [4], 6, 8, 13, 'x']];
  var pod = { korisnici: korisnici, grupe: [], clanovi: [], clanstva: [], clanarine: [], treninzi: [], dolasci: [] }, ima = {}, poPrez = {}, n = 0;
  G.forEach(function (g) {
    pod.grupe.push({ id: g[0], naziv: g[1], termini: g[2], aktivna: 'DA' });
    var podrucna = g[0] >= 'G07', dalje = 'G0' + (Number(g[0].slice(2)) + 1);
    for (var i = 0; i < g[4]; i++) {
      var cura = g[7] === 'z' || (g[7] === 'x' && r() < 0.45), ime, prez;
      do { ime = iz(cura ? Z : M); prez = iz(P); } while (ima[ime + prez]);
      ima[ime + prez] = 1; n++;
      var status = i === g[4] - 1 ? 'Ispisan' : i >= g[4] - 3 && 'G01 G02 G06'.indexOf(g[0]) >= 0 ? 'Probni' : i === g[4] - 2 && g[0] === 'G05' ? 'Pauza' : 'Aktivan', pr = status === 'Probni';
      var dob = g[5] + Math.floor(r() * (g[6] - g[5] + 1)), x = r(), rod = iz(['Ivana', 'Marija', 'Tomislav', 'Mario', 'Sanja']);
      pod.clanovi.push({ id: 'C' + cetiri(n), ime: ime, prezime: prez, dob: (prvaGod - dob) + '-' + dva(1 + Math.floor(r() * 12)) + '-' + dva(1 + Math.floor(r() * 28)), spol: cura ? 'Ž' : 'M',
        oib: pr ? '' : '00000000' + ('00' + n).slice(-3), adresa: pr || podrucna ? '' : 'Testna ulica ' + n, mjesto: 'Križevci', drzava: 'Hrvatska', roditelj: rod + ' ' + prez, tel: '091 000 ' + cetiri(n), email: 'roditelj' + n + '@example.com',
        lij: pr || x > 0.93 ? '' : dan(x < 0.05 ? -10 : x < 0.25 ? 150 : 18), vis: pr ? '' : 100 + (dob - 4) * 6 + Math.floor(r() * 10), tez: pr ? '' : 14 + (dob - 4) * 4 + Math.floor(r() * 8), vel: pr ? '' : iz(['128-134', '140-146', 'S', 'M', 'L']),
        reg: pr || podrucna ? '' : String(90000 + n), rp: pr || podrucna ? '' : g[0] + (g[0] < 'G05' && r() < 0.2 ? ', ' + dalje : '') });
      pod.clanstva.push({ clan: 'C' + cetiri(n), _ime: ime + ' ' + prez, grupa: g[0], _grupa: g[1], status: status, od: pr ? dan(i % 2 ? -12 : -26) : pocetak, 'do': status === 'Ispisan' ? dan(-9) : '' });
      pod.clanarine.push({ clan: 'C' + cetiri(n), _ime: ime + ' ' + prez, red: 1, izuzece: podrucna && i === 0 ? 'Udaljenost > 25 km' : '', obitelj: '' });
      if (status === 'Aktivan') (poPrez[prez] = poPrez[prez] || []).push(n - 1);
    }
  });
  // Neke su obitelji već povezane, a ostala djeca istog prezimena čekaju razvrstavanje na ekranu Članarine i obitelji.
  Object.keys(poPrez).filter(function (p) { return poPrez[p].length > 1; }).forEach(function (p, i) {
    var a = poPrez[p].sort(function (x, y) { return pod.clanovi[x].dob < pod.clanovi[y].dob ? -1 : 1; });
    if (i % 2) a.forEach(function (j) { pod.clanarine[j].red = ''; });
    else a.slice(0, i % 4 ? 2 : 3).forEach(function (j, k) {
      pod.clanarine[j].obitelj = 'O' + ('00' + (i / 2 + 1)).slice(-3);
      pod.clanarine[j].red = k + 1;
      ['roditelj', 'tel', 'email', 'adresa'].forEach(function (q) { pod.clanovi[j][q] = pod.clanovi[a[0]][q]; });
    });
  });
  // Treninzi i dolasci u zadnjih 6 tjedana, bez današnjeg
  var voditelj = {}, t = 0, redovitost = pod.clanovi.map(function () { return 0.6 + r() * 0.35; });
  korisnici.forEach(function (k) { if (k.uloga === 'Trener') k.grupe.split(/[,;\s]+/).forEach(function (g) { if (g) voditelj[g] = k.email; }); });
  for (var d = -42; d < 0; d++) {
    var ds = dan(d), uTjednu = new Date(ds + 'T12:00:00Z').getUTCDay();
    if (ds >= pocetak) G.forEach(function (g) {
      if (g[3].indexOf(uTjednu) < 0) return;
      var tr = { id: 'T' + cetiri(++t), datum: ds, grupa: g[0], trener: voditelj[g[0]] || korisnici[0].email };
      pod.treninzi.push(tr);
      pod.clanstva.forEach(function (m, j) {
        var clan = m.grupa === g[0], gost = !clan && m.status === 'Aktivan' && pod.clanovi[j].rp.indexOf(g[0]) >= 0;
        if (clan ? m.status === 'Pauza' || ds < m.od || (m['do'] && ds > m['do']) : !gost) return;
        var dosao = r() < (clan ? redovitost[j] : 0.35) && !((j === 2 || j === 52) && d > -22); // dvoje djece dugo ne dolazi, zbog upozorenja
        if (clan || dosao) pod.dolasci.push({ t: tr.id, c: m.clan, p: dosao ? 'DA' : 'NE', tko: tr.trener, vrijeme: ds + ' 20:00' });
      });
    });
  }
  return pod;
}
