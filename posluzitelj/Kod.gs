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
var ULOGE = ['Administrator', 'Uprava', 'Trener'];

/* ---------- Opis baze ---------- */
// polje: [naslov stupca, vrsta]; vrsta: t = tekst, d = datum, n = broj. Zvjezdica = naslov počinje tako.
// Treća vrijednost 1: stupac dodan naknadno; ako ga u tablici nema, dodaje ga postavi().
var TABLICE = {
  korisnici: { list: 'Korisnici', polja: {
    email: ['Email', 't'], ime: ['Ime i prezime', 't'], uloga: ['Uloga', 't'],
    grupe: ['Grupe (GrupaID*', 't'], aktivan: ['Aktivan', 't'] } },
  grupe: { list: 'Grupe', polja: {
    id: ['GrupaID', 't'], naziv: ['Naziv*', 't'], termini: ['Termini treninga', 't'], aktivna: ['Aktivna', 't'] } },
  clanovi: { list: 'Članovi', polja: {
    id: ['ClanID', 't'], ime: ['Ime', 't'], prezime: ['Prezime', 't'], rodjeno: ['Rođeno prezime', 't'], oib: ['OIB', 't'],
    adresa: ['Adresa prebivališta', 't'], mjesto: ['Mjesto', 't'], drzava: ['Država', 't'], gradRod: ['Grad rođenja', 't'],
    drzavaRod: ['Država rođenja', 't'], dob: ['Datum rođenja', 'd'], spol: ['Spol', 't'], skola: ['Škola', 't'],
    roditelj: ['Roditelj (ime)', 't'], tel: ['Roditelj (telefon)', 't'], email: ['Roditelj (email)', 't'],
    k2ime: ['Drugi kontakt (ime)', 't'], k2tel: ['Drugi kontakt (telefon)', 't'], k2email: ['Drugi kontakt (email)', 't'],
    lij: ['Liječnički vrijedi do', 'd'], vis: ['Visina (cm)', 'n'], tez: ['Težina (kg)', 'n'], vel: ['Veličina dresa', 't'],
    reg: ['Reg. iskaznica', 't'], rp: ['RP *', 't'], privola: ['Privola roditelja', 't'], nap: ['Napomena', 't'],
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
    iznos: ['Mjesečna članarina*', 'n'] } }
};
// Polja koja trener ili administrator smije mijenjati na kartici djeteta
var POLJA_CLANA = ['ime', 'prezime', 'rodjeno', 'oib', 'adresa', 'mjesto', 'drzava', 'gradRod', 'drzavaRod', 'dob', 'spol', 'skola',
  'roditelj', 'tel', 'email', 'k2ime', 'k2tel', 'k2email', 'lij', 'vis', 'tez', 'vel', 'reg', 'rp', 'nap'];
var POLJA_UPRAVE = ['lij', 'vis', 'tez', 'vel', 'reg', 'rp', 'nap'];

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
  posaljiRegistraciju: posaljiRegistraciju,
  registracijaUpisana: registracijaUpisana,
  traziIspricnicu: traziIspricnicu,
  obradiIspricnicu: obradiIspricnicu,
  ispraviIspricnicu: ispraviIspricnicu,
  dodajKorisnika: dodajKorisnika,
  urediKorisnika: urediKorisnika,
  odjaviKorisnika: odjaviKorisnika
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
function vidiSve(k) { return jeAdmin(k) || k.uloga === 'Uprava'; }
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

function promijeni(kljuc, zapis, izmjene) {
  var l = list(kljuc);
  Object.keys(izmjene).forEach(function (p) {
    if (zapis[p] === izmjene[p]) return;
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

function postavkeKluba() {
  var sh = baza().getSheetByName('Postavke'), p = { prvo: 25, drugo: 10, trece: 0, km: 25, probni: 5, sezona: '' };
  if (!sh || sh.getLastRow() < 2) return p;
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
    var n = String(r[0]).toLowerCase(), v = r[1];
    if (n.indexOf('prvo dijete') >= 0) p.prvo = Number(v);
    else if (n.indexOf('drugo dijete') >= 0) p.drugo = Number(v);
    else if (n.indexOf('treće') >= 0) p.trece = Number(v);
    else if (n.indexOf('udaljen') >= 0) p.km = Number(v);
    else if (n.indexOf('probno') >= 0) p.probni = Number(v) || 5;
    else if (n.indexOf('sezona') >= 0) p.sezona = String(v);
  });
  return p;
}

function ucitaj(k) {
  var sve = vidiSve(k), grupe = sveGrupe().filter(function (g) { return sve || vodi(k, g.id); });
  var gid = {}, cid = {};
  grupe.forEach(function (g) { gid[g.id] = 1; });
  var moje = function (o) { return gid[o.grupa]; };
  var clanstva = citaj('clanstva').filter(moje);
  clanstva.forEach(function (m) { cid[m.clan] = 1; });
  var clanovi = citaj('clanovi').filter(function (c) { return cid[c.id]; });
  var postoji = {};
  clanovi.forEach(function (c) { postoji[c.id] = 1; });
  var valjan = function (o) { return gid[o.grupa] && postoji[o.clan]; };

  var tren = {}, treninzi = citaj('treninzi').filter(moje).map(function (t) {
    return (tren[t.id] = { id: t.id, datum: t.datum, grupa: t.grupa, trener: t.trener, da: [], ne: [] });
  });
  citaj('dolasci').forEach(function (d) {
    if (tren[d.t] && postoji[d.c]) tren[d.t][d.p.toUpperCase() === 'DA' ? 'da' : 'ne'].push(d.c);
  });

  var p = postavkeKluba();
  var out = {
    danas: danas(),
    korisnik: { email: k.email, ime: k.ime, uloga: k.uloga, grupe: k.grupe },
    korisnici: jeAdmin(k) ? sviKorisnici().map(bez) : [],
    grupe: grupe,
    rpGrupe: sveGrupe().map(function (g) { return { id: g.id, naziv: g.naziv, kratko: g.kratko }; }), // samo nazivi, za odabir u RP obrascu
    clanovi: clanovi.map(bez),
    clanstva: clanstva.filter(valjan).map(bez),
    treninzi: treninzi,
    promjene: citaj('promjene').filter(valjan).map(bez).reverse(),
    ispricnice: citaj('ispricnice').filter(valjan).map(bez),
    registracije: citaj('registracije').filter(valjan).map(bez),
    clanarine: sve ? citaj('clanarine').map(bez) : [],
    postavke: sve ? p : { probni: p.probni, sezona: p.sezona }
  };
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
function nadjiClanstvo(cid, gid) {
  var m = citaj('clanstva').filter(function (x) { return x.clan === cid && x.grupa === gid; })[0];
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
  var p = d.p || {}, ids = Object.keys(p), uGrupi = {};
  citaj('clanstva').forEach(function (m) { if (m.grupa === gid) uGrupi[m.clan] = 1; });
  provjeri(ids.length > 0, 'U grupi nema djece za ovaj trening.');
  provjeri(ids.every(function (c) { return uGrupi[c]; }), 'Popis djece se promijenio. Osvježite aplikaciju i pokušajte ponovno.');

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
    var v = p[c] ? 'DA' : 'NE';
    if (!post[c]) novi.push({ t: t.id, c: c, p: v, tko: k.email, vrijeme: vr });
    else if (post[c].p.toUpperCase() !== v) promijeni('dolasci', post[c], { p: v, tko: k.email, vrijeme: vr });
  });
  dodaj('dolasci', novi);
  var out = { id: t.id, datum: t.datum, grupa: gid, trener: t.trener, da: [], ne: [] };
  citaj('dolasci').forEach(function (x) { if (x.t === t.id) out[x.p.toUpperCase() === 'DA' ? 'da' : 'ne'].push(x.c); });
  return { patch: { treninzi: [out], imena: imeKorisnika(k) } };
}

function promijeniStatus(k, d) {
  trazi(vodi(k, d.grupa));
  provjeri(STATUSI.indexOf(d.status) >= 0, 'Odaberite status.');
  var m = nadjiClanstvo(d.clan, d.grupa), c = nadjiClana(d.clan), stari = m.status, nap = cist(d.nap, 500);
  provjeri(stari !== d.status, 'Dijete već ima taj status. Osvježite aplikaciju.');
  promijeni('clanstva', m, { status: d.status, 'do': d.status === 'Ispisan' || d.status === 'Nije nastavio' ? danas() : '' });
  var z = zabiljezi(d.clan, d.grupa, stari, d.status, k.email, nap);
  javiStatus(c, d.grupa, stari || 'bez statusa', d.status, k.ime, nap);
  return { patch: { clanstva: [bez(m)], promjene: [z], imena: imeKorisnika(k) } };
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
  var cl = { clan: c.id, _ime: ime + ' ' + prez, red: '', izuzece: '' };
  dodaj('clanarine', [cl]);
  formulaClanarine(cl._r);
  var z = zabiljezi(c.id, d.grupa, '', 'Probni', k.email, d.trening ? 'Dodano na treningu' : 'Dodano u grupu');
  javiStatus(c, d.grupa, 'novo dijete', 'Probni', k.ime, d.trening ? 'Dodano na treningu' : '');
  return { id: c.id, patch: { clanovi: [bez(c)], clanstva: [bez(m)], promjene: [z], imena: imeKorisnika(k),
    clanarine: vidiSve(k) ? [{ clan: c.id, red: '', izuzece: '', iznos: '' }] : [] } };
}

/* ---------- Članarina ---------- */
// Izuzeće znači 0 €, inače se iznos računa iz redoslijeda djeteta u obitelji i pravila u listu Postavke.
// Točka-zarez u formuli radi u svim jezicima tablice.
function formulaClanarine(r) {
  var l = list('clanarine'), sl = function (p) { return stupac(l.st[p] + 1) + r; }, C = sl('red'), D = sl('izuzece');
  l.sh.getRange(r, l.st.iznos + 1).setFormula('=IF(' + D + '<>"";0;IF(' + C + '="";"";IF(' + C + '=1;Postavke!$B$2;IF(' + C + '=2;Postavke!$B$3;Postavke!$B$4))))');
}

// Dogovoreni iznos upisuje se umjesto formule; kad se obriše, vraća se formula.
function urediClanarinu(k, d) {
  trazi(jeAdmin(k));
  var c = nadjiClana(d.clan), red = d.red, izuzece = cist(d.izuzece, 100), iznos = d.iznos;
  provjeri(red === '' || red === 1 || red === 2 || red === 3, 'Odaberite redoslijed djeteta u obitelji.');
  provjeri(iznos === '' || (typeof iznos === 'number' && iznos >= 0 && iznos <= 500 && iznos === Math.floor(iznos)), 'Dogovoreni iznos mora biti cijeli broj eura.');
  var f = citaj('clanarine').filter(function (x) { return x.clan === c.id; })[0];
  provjeri(izuzece === '' || (f && izuzece === f.izuzece) || ['Udaljenost > 25 km', 'Socijalni slučaj'].indexOf(izuzece) >= 0, 'Odaberite razlog izuzeća s popisa.');
  if (!f) { f = { clan: c.id, _ime: puno(c), red: '', izuzece: '' }; dodaj('clanarine', [f]); }
  promijeni('clanarine', f, { red: red, izuzece: izuzece });
  var l = list('clanarine'), celija = l.sh.getRange(f._r, l.st.iznos + 1);
  if (iznos === '') formulaClanarine(f._r); else celija.setValue(iznos);
  SpreadsheetApp.flush();
  f.iznos = izCelije(celija.getValue(), 'n');
  return { patch: { clanarine: [bez(f)] } };
}

// Stare formule nisu davale 0 € kad je upisano samo izuzeće. Ručno upisani iznosi se ne diraju.
function osvjeziFormule() {
  var l = list('clanarine'), zadnji = l.sh.getLastRow();
  if (zadnji < 2) return;
  l.sh.getRange(2, l.st.iznos + 1, zadnji - 1, 1).getFormulas().forEach(function (f, i) { if (f[0].replace(/\s/g, '').indexOf('=IF(' + stupac(l.st.red + 1)) === 0) formulaClanarine(i + 2); });
}

function stupac(n) { var s = ''; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; }

function provjeriPolja(polja, dopusteno) {
  var o = {};
  Object.keys(polja || {}).forEach(function (p) {
    trazi(dopusteno.indexOf(p) >= 0, 'To polje ne možete mijenjati.');
    var v = cist(polja[p], p === 'nap' ? 1000 : 200), vrsta = TABLICE.clanovi.polja[p][1], naziv = TABLICE.clanovi.polja[p][0].replace(' *', ' obrazac');
    if (v !== '') {
      if (vrsta === 'd') provjeri(jeDatum(v), naziv + ': datum nije ispravan.');
      if (p === 'dob') provjeri(v <= danas(), 'Datum rođenja ne može biti u budućnosti.');
      if (vrsta === 'n') { v = Number(v); provjeri(v > 0 && v < 300, naziv + ': upišite broj.'); }
      if (p === 'oib') provjeri(/^\d{11}$/.test(v), 'OIB mora imati točno 11 znamenki.');
      if (p === 'email' || p === 'k2email') provjeri(jeMail(v), naziv + ': adresa nije ispravna.');
      if (p === 'spol') provjeri(v === 'M' || v === 'Ž', 'Spol: odaberite M ili Ž.');
      if (p === 'rp') v = provjeriRp(v);
    } else provjeri(p !== 'ime' && p !== 'prezime', 'Ime i prezime su obavezni.');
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
  var c = nadjiClana(d.clan), grupe = citaj('clanstva').filter(function (m) { return m.clan === c.id; });
  trazi(vidiSve(k) || grupe.some(function (m) { return vodi(k, m.grupa); }));
  spremiPolja(c, provjeriPolja(d.polja, k.uloga === 'Uprava' ? POLJA_UPRAVE : POLJA_CLANA));
  return { patch: { clanovi: [bez(c)] } };
}

function posaljiRegistraciju(k, d) {
  trazi(vodi(k, d.grupa));
  var c = nadjiClana(d.clan), m = nadjiClanstvo(d.clan, d.grupa);
  provjeri(m.status === 'Probni', 'Zahtjev se šalje samo za dijete na probnim treninzima.');
  provjeri(!citaj('registracije').some(function (r) { return r.clan === c.id && r.status === 'Poslano'; }), 'Zahtjev za ovo dijete već je poslan.');
  var o = provjeriPolja(d.polja, POLJA_CLANA);
  o.privola = 'DA'; // trener potvrđuje privolu u obrascu
  ['ime', 'prezime', 'oib', 'adresa', 'mjesto', 'drzava', 'dob', 'spol', 'roditelj', 'tel'].forEach(function (p) {
    provjeri((p in o ? o[p] : c[p]) !== '', 'Nedostaje obavezno polje: ' + TABLICE.clanovi.polja[p][0] + '.');
  });
  provjeri(d.privola === true, 'Potvrdite da je roditelj dao privolu.');
  spremiPolja(c, o);
  var r = { id: noviId('registracije', 'id', 'R')(), poslano: sada(), trener: k.email, clan: c.id, grupa: d.grupa, status: 'Poslano', obradio: '', obradjeno: '' };
  dodaj('registracije', [r]);
  javiAdminima(k, 'Zahtjev za registraciju: ' + c.ime + ' ' + c.prezime,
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
    javiStatus(c, r.grupa, 'Probni', 'Aktivan', k.ime, 'Upisan u Som Sport');
  }
  javi(r.trener, k, 'Upisano: ' + c.ime + ' ' + c.prezime,
    'Dijete ' + c.ime + ' ' + c.prezime + ' (' + nazivGrupe(r.grupa) + ') upisano je u Som Sport i sada je aktivni član.', 'clan-' + c.id.toLowerCase());
  return { patch: patch };
}

/* ---------- Ispričnice ---------- */
// Razlog je nastavak rečenice „… je izostao s nastave zbog”, pa se točka na kraju i znakovi posebnog značenja uklanjaju.
function cistRazlog(v) { return cist(v, 220).replace(/\s+/g, ' ').replace(/[$\\{}]/g, '').replace(/[.\s]+$/, ''); }
function puno(c) { return c.ime + ' ' + c.prezime; }

function traziIspricnicu(k, d) {
  var razlog = cistRazlog(d.razlog), izbor = Array.isArray(d.izbor) ? d.izbor : [];
  provjeri(jeDatum(d.datum), 'Odaberite datum izostanka.');
  provjeri(razlog, 'Upišite razlog izostanka.');
  provjeri(izbor.length > 0 && izbor.length <= 100, 'Odaberite barem jednog sportaša.');
  var id = noviId('ispricnice', 'id', 'I'), zid = noviId('ispricnice', 'zahtjev', 'Z')(), vr = sada();
  var redci = izbor.map(function (x) {
    trazi(vodi(k, x[1]));
    nadjiClanstvo(x[0], x[1]);
    return { id: id(), zahtjev: zid, poslano: vr, trener: k.email, clan: x[0], grupa: x[1], datum: d.datum, razlog: razlog, status: 'Zatraženo',
      obradio: '', obradjeno: '', komu: '', rod: '', pdf: '' };
  });
  dodaj('ispricnice', redci);
  javiAdminima(k, 'Zahtjev za ispričnice za ' + hrDatum(d.datum) + ' (' + redci.length + ')',
    k.ime + ' traži ispričnice za školu i čeka vaše odobrenje.\n\nDatum izostanka: ' + hrDatum(d.datum) + '\nIzostanak zbog: ' + razlog + '\nSportaši: ' +
    redci.map(function (r) { return puno(nadjiClana(r.clan)); }).join(', '), 'ispricnica-' + zid.toLowerCase(), 'Pregledaj i odobri');
  return { patch: { ispricnice: redci.map(bez), imena: imeKorisnika(k) } };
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
  javi(redci[0].trener, k, 'Ispričnice za ' + hrDatum(redci[0].datum) + (da ? ': odobrene' : ': odbijene'),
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

// Jednom dnevno izrađuje PDF-ove koji nedostaju, npr. ako je administrator zatvorio aplikaciju odmah nakon odobrenja.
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
function odgovorKorisnici() { MEM_ = {}; return { patch: { korisnici: sviKorisnici().map(bez), grupe: sveGrupe() } }; }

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
    MailApp.sendEmail({ to: kome.join(','), subject: '[KK Radnik] ' + naslov, name: 'KK Radnik aplikacija',
      body: tekst + '\n\n' + (gumb || 'Otvori u aplikaciji') + ': ' + veza,
      htmlBody: '<div style="font:16px/1.5 Arial,sans-serif;color:#1b1a18">' + html(tekst).replace(/\n/g, '<br>') +
        '<p style="margin:24px 0"><a href="' + html(veza) + '" style="display:inline-block;background:#d71920;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">' +
        html(gumb || 'Otvori u aplikaciji') + '</a></p></div>' });
  } catch (err) { console.error('Email nije poslan: ' + err); }
}
function mailoviAdmina() { return sviKorisnici().filter(function (x) { return x.aktivan && jeAdmin(x); }).map(function (x) { return x.email; }); }
// Zahtjevi idu administratorima, osim onome tko je zahtjev poslao.
function javiAdminima(k, naslov, tekst, stranica, gumb) {
  posalji(mailoviAdmina().filter(function (m) { return kljucMaila(m) !== kljucMaila(k.email); }), naslov, tekst, stranica, gumb);
}
// Svaka promjena statusa ide svim administratorima i na adresu kluba, bez obzira na to tko ju je napravio.
function javiStatus(c, gid, stari, novi, tko, nap) {
  posalji(mailoviAdmina().concat(POSTAVKE.KLUB_MAIL), 'Status: ' + puno(c) + ' → ' + novi,
    'Promijenjen je status djeteta.\n\nDijete: ' + puno(c) + '\nGrupa: ' + nazivGrupe(gid) + '\nStatus: ' + stari + ' → ' + novi +
    '\nPromijenio/la: ' + tko + (nap ? '\nNapomena: ' + nap : ''), 'clan-' + c.id.toLowerCase());
}
function javi(email, k, naslov, tekst, stranica, gumb) {
  var x = nadjiKorisnika(email);
  if (x && x.email !== k.email) posalji([x.email], naslov, tekst, stranica, gumb);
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
  var jedna = r1 === r2 && e.range.getColumn() === e.range.getLastColumn(), opis = [];
  citaj('clanstva').forEach(function (m) {
    if (m._r < r1 || m._r > r2) return;
    var stari = jedna ? String(e.oldValue || '') : '';
    if (stari === m.status) return;
    zabiljezi(m.clan, m.grupa, stari, m.status, tko || 'izravno u tablici', 'Promijenjeno izravno u tablici');
    opis.push(m._ime + ' (' + nazivGrupe(m.grupa) + '): ' + (stari || '?') + ' → ' + (m.status || 'bez statusa'));
  });
  if (opis.length) posalji(mailoviAdmina().concat(POSTAVKE.KLUB_MAIL), opis.length === 1 ? 'Status: ' + opis[0] : 'Statusi promijenjeni u tablici (' + opis.length + ')',
    'Status je promijenjen izravno u Google tablici.\n\n' + opis.join('\n'), 'promjene');
}

function tjednaKopija() {
  var ime = 'Aplikacija - kopije baze', it = DriveApp.getFoldersByName(ime), mapa = null;
  while (it.hasNext() && !mapa) { var f = it.next(); if (f.getOwner() && f.getOwner().getEmail() === Session.getEffectiveUser().getEmail()) mapa = f; }
  if (!mapa) mapa = DriveApp.createFolder(ime);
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
  dopuniStupce();
  prilagodiRp();
  osvjeziFormule();

  Object.keys(TABLICE).forEach(function (kl) {
    var l = list(kl); // javlja ako nedostaje list ili stupac
    Object.keys(l.polja).forEach(function (p) {
      if (l.polja[p][1] === 't') l.sh.getRange(2, l.st[p] + 1, l.sh.getMaxRows() - 1, 1).setNumberFormat('@');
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
    if (kl === 'clanovi' || kl === 'grupe') zakljucaj(l.sh.getRange(2, 1, l.sh.getMaxRows() - 1, 1).protect(), 'oznake, ' + TABLICE[kl].list);
  });

  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['naIzmjenu', 'tjednaKopija', 'dovrsiPdfove'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('naIzmjenu').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('tjednaKopija').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).inTimezone(POSTAVKE.ZONA).create();
  ScriptApp.newTrigger('dovrsiPdfove').timeBased().everyDays(1).atHour(5).inTimezone(POSTAVKE.ZONA).create();
  mapaPdf();

  provjera();
}

// Dodaje stupce koji su u kod uvedeni nakon što je tablica napravljena. Postojeće podatke ne dira.
function dopuniStupce() {
  Object.keys(TABLICE).forEach(function (kl) {
    var op = TABLICE[kl], sh = baza().getSheetByName(op.list);
    if (!sh) return;
    Object.keys(op.polja).forEach(function (p) {
      if (!op.polja[p][2]) return;
      var n = sh.getLastColumn(), naslovi = sh.getRange(1, 1, 1, n).getValues()[0].map(function (h) { return String(h).trim(); });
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
  console.log('CLIENT_ID: ' + (POSTAVKE.CLIENT_ID ? 'upisan' : 'NEDOSTAJE'));
  try {
    var tekst = DocumentApp.openById(predlozak().getId()).getBody().getText();
    var fali = Object.keys(poljaIspricnice({ obradjeno: '2026-01-01', datum: '2026-01-01', komu: '', razlog: '' }, { ime: '' }))
      .filter(function (p) { return tekst.indexOf('{{' + p + '}}') < 0; });
    console.log(fali.length ? 'PAŽNJA: u predlošku ispričnice nedostaje: ' + fali.map(function (p) { return '{{' + p + '}}'; }).join(', ') : 'Predložak ispričnice: u redu');
  } catch (err) { console.log('PAŽNJA: ' + err.message); }
  var bezReda = citaj('clanarine').filter(function (f) { return f.red === '' && f.izuzece === ''; }).length;
  if (bezReda) console.log('Članarina: ' + bezReda + ' djece još nema upisan redoslijed u obitelji (list ' + TABLICE.clanarine.list + ').');
  console.log('Obavijesti o promjeni statusa: ' + mailoviAdmina().concat(POSTAVKE.KLUB_MAIL).join(', '));
  var admini = {};
  kor.forEach(function (k) { if (jeAdmin(k)) admini[kljucMaila(k.email)] = 1; });
  admini[kljucMaila(ja)] = 1;
  var drugi = ss.getEditors().concat(ss.getViewers()).map(function (u) { return u.getEmail(); })
    .filter(function (m, i, a) { return m && a.indexOf(m) === i && !admini[kljucMaila(m)]; });
  console.log(drugi.length ? 'PAŽNJA: tablicu mogu otvoriti i osobe koje nisu administratori: ' + drugi.join(', ')
    : 'Dijeljenje je u redu: tablicu mogu otvoriti samo administratori.');
}
