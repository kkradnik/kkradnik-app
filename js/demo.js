// Pregled s izmišljenim podacima: radi bez poslužitelja, promjene vrijede samo dok je stranica otvorena.
// Sva imena, brojevi telefona i OIB-i su izmišljeni (OIB-i namjerno ne prolaze kontrolnu znamenku).
import { TODAY, addDays, diff, iso, nextWeekday, oibOk, pad, parse, stamp, today } from './util.js';
import { db, setDb, touch, user } from './state.js';
import { dativ, rodOd } from './ispricnica.js';
import { primjer } from './primjer.js';
import { danU } from './kalendar.js';
import { PREMJESTEN, placa, poPravilu, redoslijed } from './obitelj.js';

export function demoData() {
  let seed = 1971;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const BOYS = ['Luka', 'Ivan', 'Marko', 'Petar', 'Josip', 'Filip', 'Jakov', 'Mateo', 'Karlo', 'Leon', 'Toma', 'Noa', 'Roko', 'Fran', 'David', 'Lovro', 'Gabriel', 'Niko', 'Vito', 'Borna', 'Mihael', 'Teo', 'Bruno', 'Patrik', 'Antonio', 'Dominik', 'Lukas', 'Marin', 'Šimun', 'Tin'];
  const GIRLS = ['Mia', 'Lucija', 'Ema', 'Ana', 'Petra', 'Sara', 'Lana', 'Marta', 'Nika', 'Eva', 'Klara', 'Iva', 'Lea', 'Rita', 'Dora', 'Laura', 'Hana', 'Tena', 'Maja', 'Zara'];
  const SUR = ['Horvat', 'Novak', 'Babić', 'Marić', 'Jurić', 'Knežević', 'Perić', 'Matić', 'Tomić', 'Božić', 'Blažević', 'Grgić', 'Šarić', 'Lovrić', 'Radić', 'Petrović', 'Kralj', 'Mlinarić', 'Filipović', 'Barišić', 'Vidović', 'Rukavina', 'Pavić', 'Golub', 'Bilić', 'Klarić', 'Bakić', 'Jelić', 'Mikulić', 'Kos', 'Lukić', 'Brkić', 'Pranjić', 'Vrbanić', 'Šimić', 'Grubišić', 'Galić', 'Kovač', 'Herceg', 'Bošnjak'];
  const COACH = [['Ivan Horvat', 'ivan.horvat'], ['Ana Kovač', 'ana.kovac'], ['Marko Bilić', 'marko.bilic'], ['Tomislav Golub', 'tomislav.golub'], ['Petra Jelić', 'petra.jelic'], ['Dario Herceg', 'dario.herceg']]
    .map(([ime, e]) => ({ ime, email: e + '@example.com' }));
  const G = [
    ['G01', 'U9 - Mini Basket', 'U9', 0, 'Pon, Sri 17:00', [1, 3], 22, 2018, 2019, 'm'],
    ['G02', 'M11 - Mini Basket', 'M11', 1, 'Pon, Sri, Pet 18:00', [1, 3, 5], 24, 2016, 2016, 'b'],
    ['G03', 'M12 - Dječaci', 'M12', 2, 'Uto, Čet 18:00', [2, 4], 13, 2015, 2015, 'b'],
    ['G04', 'M13/14 - Pretkadeti', 'M13/14', 2, 'Uto, Čet 19:00', [2, 4], 12, 2013, 2014, 'b'],
    ['G05', 'M16/M18 - Kadeti/Juniori', 'M16/18', 3, 'Pon, Sri, Pet 19:30', [1, 3, 5], 19, 2009, 2011, 'b'],
    ['G06', 'Z13/Z14 - Djevojčice', 'Ž13/14', 4, 'Uto, Čet 17:00', [2, 4], 20, 2013, 2014, 'g'],
    ['G07', 'Područna škola - Orehovec', 'Orehovec', 5, 'Sri 16:00', [3], 20, 2013, 2018, 'm'],
    ['G08', 'Područna škola - Žabno', 'Žabno', 5, 'Pet 16:00', [5], 6, 2011, 2015, 'm'],
    ['G09', 'Područna škola - G. Rijeka', 'G. Rijeka', 0, 'Čet 16:00', [4], 12, 2013, 2018, 'm']
  ];
  const db = {
    korisnici: [
      { email: 'administrator@example.com', ime: 'Ana Administrator', uloga: 'Administrator', grupe: [], aktivan: true },
      { email: 'trener@example.com', ime: 'Toni Trener', uloga: 'Trener', grupe: ['G01', 'G05'], aktivan: true }
    ],
    grupe: [], clanovi: [], clanstva: [], treninzi: [], dolasci: [], promjene: [], clanarine: [], ispricnice: [], registracije: [],
    postavke: { prvo: 25, drugo: 10, trece: 0, km: 25, probni: 5, sezona: '2026/27', zapisnik: 7, statistika: 20 },
    obavijesti: { klub: 'klub@example.com', pravila: { Administrator: {}, Trener: {}, Klub: {} }, vrste: [
      ['status', 'Promjena statusa djeteta', 'I kad se u grupu doda dijete na probi', ['Administrator', 'Klub']],
      ['grupa', 'Promjena trening grupe', 'Treneru samo kad dijete dođe u njegovu grupu', ['Administrator', 'Trener', 'Klub']],
      ['registracija', 'Zahtjev za registraciju', 'Trener je poslao podatke za Som Sport', ['Administrator']],
      ['ispricnica', 'Zahtjev za ispričnicu', 'Trener traži ispričnicu i čeka odobrenje', ['Administrator']],
      ['upisano', 'Dijete upisano u Som Sport', 'Odgovor na vlastiti zahtjev za registraciju', ['Administrator', 'Trener']],
      ['odgovor', 'Ispričnica odobrena ili odbijena', 'Odgovor na vlastiti zahtjev za ispričnicu', ['Trener']],
      ['sezona', 'Početak nove sezone', '', ['Administrator', 'Klub']]].map(([id, naziv, opis, za]) => ({ id, naziv, opis, za })) },
    natjecanja: ['Seniori - Prva muška liga', 'Seniori - Druga liga', 'MDK', 'MDK turnir'].map((naziv, i) => ({ naziv, stat: i === 0, vise: i === 3 })),
    sluzbene: ['Darko Klupić', 'Sanja Zviždić', 'Mirko Ploča', 'Vesna Tablić'].map((n, i) => ({ id: `S000${i + 1}`, ime: n.split(' ')[0], prezime: n.split(' ')[1], dob: `${1974 + i * 4}-0${i + 3}-1${i}`, reg: String(80001 + i), vel: ['L', 'M', 'XL'][i % 3], oib: `0000000090${i + 1}`, tel: `091 000 900${i + 1}`, email: `sluzbena${i + 1}@example.com`, aktivan: 'DA' })),
    pomocni: ['Ana Semaforić', 'Ivan Zapisnić', 'Lucija Štoperica', 'Mia Sekundić', 'Nika Brojčić', 'Luka Postotić'].map((n, i) => ({ id: `P000${i + 1}`, ime: n.split(' ')[0], prezime: n.split(' ')[1], fun: i < 3 ? 'Zapisničar' : i === 3 ? 'Zapisničar i statističar' : 'Statističar', dob: `${2004 + i}-0${i + 1}-1${i}`, vel: ['S', 'M', 'L'][i % 3], oib: `0000000080${i + 1}`, adresa: `Primjer ulica ${i + 1}`, iban: '', aktivan: 'DA' })),
    utakmice: [[-20, 1, 'KK Uzorak', [1, 2, 3], []], [-13, 0, 'KK Proba', [1, 3], [5]], [-6, 3, 'M12, KK Primjer', [2, 4], [], { P0002: 3, P0004: 2 }], [-5, 0, 'KK Vježba', [1, 2], [4, 6]]].map(([d, n, protivnik, z, s, broj = {}], i) => ({ id: `U000${i + 1}`, datum: iso(addDays(today, d)), natjecanje: ['Seniori - Prva muška liga', 'Seniori - Druga liga', 'MDK', 'MDK turnir'][n], protivnik, broj, zap: z.map(x => `P000${x}`), stat: s.map(x => `P000${x}`), nakZ: 7, nakS: 20 }))
  };
  const used = new Set();
  const fakeOib = () => { // namjerno ne prolazi kontrolnu znamenku, pa ne može biti nečiji stvarni OIB
    for (;;) { let s = ''; for (let i = 0; i < 11; i++) s += Math.floor(rnd() * 10); if (!oibOk(s)) return s; }
  };
  let cid = 0, tid = 0;
  for (const [id, naziv, kratko, ti, termini, dani, n, y1, y2, sex] of G) {
    db.grupe.push({ id, naziv, kratko, trener: COACH[ti].ime, trenerEmail: COACH[ti].email, termini, dani });
    for (let i = 0; i < n + 1; i++) {
      const girl = sex === 'g' || (sex === 'm' && rnd() < 0.45);
      let ime, prez;
      do { ime = pick(girl ? GIRLS : BOYS); prez = pick(SUR); } while (used.has(ime + prez));
      used.add(ime + prez);
      const y = y1 + Math.floor(rnd() * (y2 - y1 + 1));
      const dob = iso(new Date(y, Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28)));
      const c = 'C' + String(++cid).padStart(4, '0');
      let status = 'Aktivan', od = '2026-09-01';
      if (i === n) status = 'Ispisan';
      else if (i >= n - 2 && ['G01', 'G02', 'G06', 'G07'].includes(id)) { status = 'Probni'; od = iso(addDays(today, -(6 + Math.floor(rnd() * 16)))); }
      else if (i === n - 3 && ['G02', 'G05', 'G06'].includes(id)) status = 'Pauza';
      const r = rnd();
        // Većina je bila na istom organiziranom pregledu, pa im i vrijedi do istog dana
      const lij = status === 'Probni' || r > 0.93 ? '' : r < 0.04 ? iso(addDays(today, -3 - Math.floor(rnd() * 15))) : r < 0.22 ? iso(addDays(today, 120 + Math.floor(rnd() * 90))) : iso(addDays(today, 18));
      const rodIme = pick(girl ? ['Ivana', 'Marija', 'Kristina', 'Martina', 'Sanja'] : ['Tomislav', 'Mario', 'Ivana', 'Dražen', 'Maja']);
      const kat = id >= 'G07', pr = status === 'Probni';
      db.clanovi.push({
        id: c, ime, prezime: prez, dob, oib: fakeOib(),
        adresa: kat ? '' : `${pick(['Ulica Ivana Zakmardija Dijankovečkog', 'Trg Josipa Jurja Strossmayera', 'Ulica Antuna Nemčića', 'Zagrebačka ulica', 'Ulica Petra Zrinskog'])} ${1 + Math.floor(rnd() * 60)}`,
        roditelj: `${rodIme} ${prez}`, tel: `091 555 ${String(1000 + Math.floor(rnd() * 8999))}`,
        email: `${rodIme}.${prez}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd') + '@example.com',
        skola: '', spol: girl ? 'Ž' : 'M', mjesto: { G07: 'Sveti Petar Orehovec', G08: 'Sveti Ivan Žabno', G09: 'Gornja Rijeka' }[id] || 'Križevci', drzava: 'Hrvatska',
        gradRod: pick(['Križevci', 'Koprivnica', 'Bjelovar', 'Zagreb']), drzavaRod: 'Hrvatska', k2ime: '', k2tel: '', k2email: '',
        lij, vis: pr ? '' : 100 + (2026 - y - 4) * 6 + Math.floor(rnd() * 10), tez: pr ? '' : Math.round(14 + (2026 - y - 4) * 3.5 + rnd() * 8),
        vel: pr ? '' : pick(['128-134', '134-140', '140-146', '146-152', 'S', 'M', 'L']), reg: pr || kat ? '' : String(44000 + Math.floor(rnd() * 10000)),
        rp: pr || kat || rnd() > 0.85 ? '' : id + (id < 'G05' && rnd() < 0.15 ? ', G0' + (+id[2] + 1) : ''), nap: '', komu: ''
      });
      if (pr) Object.assign(db.clanovi.at(-1), { oib: '', adresa: '', gradRod: '', drzavaRod: '' });
      db.clanstva.push({ clan: c, grupa: id, status, od, do: status === 'Ispisan' ? iso(addDays(today, -12)) : '' });
      db.clanarine.push({ clan: c, red: 1, izuzece: '', iznos: 25, obitelj: '' });
    }
  }
  // Obitelji: neke su povezane, a neka djeca istog prezimena čekaju razvrstavanje
  const poPrez = new Map();
  for (const m of db.clanstva.filter(m => m.status === 'Aktivan')) { const c = db.clanovi.find(x => x.id === m.clan); if (!poPrez.has(c.prezime)) poPrez.set(c.prezime, []); poPrez.get(c.prezime).push(c); }
  let ob = 0;
  [...poPrez.values()].filter(a => a.length > 1).forEach((a, i) => {
    a.sort((x, y) => x.dob.localeCompare(y.dob));
    const clan = c => db.clanarine.find(f => f.clan === c.id), skupa = (i % 5 === 0 && a.length > 2 ? a.slice(0, 3) : a.slice(0, 2));
    if (i % 3 !== 2) skupa.forEach(c => { c.tel = skupa[0].tel; c.email = skupa[0].email; c.roditelj = skupa[0].roditelj; c.adresa = skupa[0].adresa; c.mjesto = skupa[0].mjesto; });
    if (i % 3 === 0) { const o = 'O' + String(++ob).padStart(3, '0'); skupa.forEach((c, n) => Object.assign(clan(c), { obitelj: o, red: n + 1, iznos: [25, 10, 0][n] })); }
    else if (i % 3 === 1 || i < 9) a.forEach(c => Object.assign(clan(c), { red: '', iznos: '' }));
  });
  db.clanstva.filter(m => m.status === 'Aktivan' && m.grupa === 'G07').slice(0, 2).forEach(m => Object.assign(db.clanarine.find(f => f.clan === m.clan), { izuzece: 'Udaljenost > 25 km', iznos: 0 }));
  // Treninzi i dolasci u zadnjih 6 tjedana
  const absent = new Set(db.clanstva.filter(m => m.status === 'Aktivan').filter(() => rnd() < 0.04).map(m => m.clan));
  const base = new Map(db.clanovi.map(c => [c.id, 0.62 + rnd() * 0.33]));
  for (let k = 42; k >= 1; k--) {
    const d = addDays(today, -k), ds = iso(d);
    for (const g of db.grupe) {
      if (!g.dani.includes(d.getDay())) continue;
      const t = 'T' + String(++tid).padStart(4, '0');
      db.treninzi.push({ id: t, datum: ds, grupa: g.id, trener: g.trenerEmail });
      for (const m of db.clanstva.filter(m => m.grupa === g.id)) {
        if (m.status === 'Probni' && ds < m.od) continue;
        if (m.status === 'Ispisan' && ds > m.do) continue;
        let p = rnd() < base.get(m.clan);
        if (m.status === 'Probni') p = true;
        if (m.status === 'Pauza' && k < 24) p = false;
        if (absent.has(m.clan) && k <= 16) p = false;
        db.dolasci.push({ t, c: m.clan, p });
      }
      // Gosti po RP-u: bilježe se samo kad dođu
      for (const c of db.clanovi) if (c.rp.split(', ').slice(1).includes(g.id) && rnd() < 0.35) db.dolasci.push({ t, c: c.id, p: true });
    }
  }
  // Dnevnik promjena
  const log = (dAgo, m, stari, novi, tko, nap) => db.promjene.push({ vrijeme: `${iso(addDays(today, -dAgo))} 19:${pad(10 + dAgo)}`, clan: m.clan, grupa: m.grupa, stari, novi, tko, nap });
  db.clanstva.filter(m => m.status === 'Ispisan').slice(0, 3).forEach((m, i) => log(12 + i, m, 'Aktivan', 'Ispisan', db.grupe.find(g => g.id === m.grupa).trenerEmail, 'Roditelj javio da dijete više ne trenira'));
  db.clanstva.filter(m => m.status === 'Pauza').forEach((m, i) => log(20 + i, m, 'Aktivan', 'Pauza', db.grupe.find(g => g.id === m.grupa).trenerEmail, 'Ozljeda gležnja'));
  db.clanstva.filter(m => m.status === 'Probni').slice(0, 4).forEach(m => log(diff(m.od, TODAY), m, '', 'Probni', db.grupe.find(g => g.id === m.grupa).trenerEmail, 'Prvi trening'));
  db.promjene.sort((a, b) => b.vrijeme.localeCompare(a.vrijeme));
  // Ispričnice
  const active = gid => db.clanstva.filter(m => m.grupa === gid && m.status === 'Aktivan').map(m => m.clan);
  let iid = 0;
  const req = (zid, dAgo, tko, gid, clanovi, datum, razlog, status, obradio) => clanovi.forEach(c => db.ispricnice.push({
    id: 'I' + String(++iid).padStart(4, '0'), zahtjev: zid, poslano: `${iso(addDays(today, -dAgo))} 20:15`, trener: tko, clan: c, grupa: gid,
    datum, razlog, status, obradio: obradio || '', obradjeno: status === 'Zatraženo' ? '' : `${iso(addDays(today, -dAgo + 1))} 09:40`,
    ...(status === 'Izdano' ? (x => ({ komu: dativ(x), rod: rodOd(x), pdf: 'uzorak' }))(db.clanovi.find(x => x.id === c)) : { komu: '', rod: '', pdf: '' })
  }));
  req('Z0001', 9, 'petra.jelic@example.com', 'G06', active('G06').slice(2, 3), iso(nextWeekday(today, -5)), 'okupljanja selekcije regije Sjever u Koprivnici', 'Izdano', 'administrator@example.com');
  req('Z0002', 6, 'ana.kovac@example.com', 'G02', active('G02').slice(0, 2), iso(nextWeekday(today, -2)), 'nastupa na turniru mini basketa u Bjelovaru', 'Izdano', 'administrator@example.com');
  req('Z0003', 5, 'trener@example.com', 'G05', active('G05').slice(4, 7), iso(nextWeekday(today, -4)), 'odlaska u Varaždin i odigravanja utakmice Prve regionalne lige kadeta M16', 'Izdano', 'administrator@example.com');
  req('Z0004', 1, 'trener@example.com', 'G05', active('G05').slice(1, 5), iso(nextWeekday(today, 3)), 'odlaska u Čakovec i odigravanja utakmice Prve regionalne lige kadeta M16', 'Zatraženo');
  // Jedan poslani zahtjev za registraciju (čeka upis u Som Sport)
  const pz = db.clanstva.find(m => m.grupa === 'G06' && m.status === 'Probni');
  if (pz) {
    Object.assign(db.clanovi.find(x => x.id === pz.clan), { oib: fakeOib(), adresa: 'Ulica Antuna Nemčića 14', gradRod: 'Koprivnica', drzavaRod: 'Hrvatska' });
    db.registracije.push({ id: 'R0001', poslano: `${iso(addDays(today, -1))} 18:40`, trener: 'petra.jelic@example.com', clan: pz.clan, grupa: 'G06', status: 'Poslano', obradio: '', obradjeno: '' });
  }
  const prezimena = gid => COACH.filter((_, i) => G.find(g => g[0] === gid)[3] === i).map(c => c.ime.split(' ')[1]);
  db.rpGrupe = db.grupe.map(({ id, naziv, kratko }) => ({ id, naziv, kratko, treneri: prezimena(id) }));
  const M = 'Modec', GI = 'Gimnazija', sub = iso(addDays(today, 7 + 6 - ((today.getDay() + 6) % 7 + 1)));
  db.kalendar = {
    dvorane: [{ id: M, naziv: 'OŠ Ljudevita Modeca' }, { id: GI, naziv: GI }], ekipe: ['Seniori', 'Veterani'], dijelovi: ['1/3', '2/3'], izmjene: [], jednokratni: true, turniri: true,
    termini: [[1, '17:30', '19:00', M, 'G01', '1/3'], [1, '17:30', '19:00', M, 'G02', '1/3'], [1, '19:00', '20:30', M, 'Seniori'], [3, '17:30', '19:00', M, 'G02', '2/3'], [3, '19:00', '20:30', M, 'Seniori'], [4, '17:30', '19:00', M, 'G01', '1/3'], [5, '17:30', '19:00', M, 'G02', '2/3'],
      [1, '18:00', '19:30', GI, 'G03,G04'], [1, '19:30', '20:30', GI, 'G06'], [1, '20:30', '22:00', GI, 'G05'], [2, '19:00', '20:00', GI, 'G01'], [2, '20:00', '21:00', GI, 'G06'], [3, '20:00', '22:00', GI, 'G03,G04'], [4, '19:00', '20:30', GI, 'G06'], [4, '20:30', '22:00', GI, 'G05'], [5, '19:00', '20:30', GI, 'G03,G04'], [6, '09:00', '12:00', GI, '']]
      .map(([dan, od, do_, dvorana, e, dio = ''], i) => ({ id: 'T' + pad(i + 1).padStart(4, '0'), dan, od, do: do_, dvorana, ekipe: e.split(',').filter(Boolean), naziv: e ? '' : 'Trening po potrebi', dio, trener: '', odKad: '', doKad: '' })),
    raspored: [{ id: 'R0001', ekipa: 'G02', domaca: true, datum: sub, od: '10:00', do: '12:00', dvorana: M, protivnik: 'KK Uzorak', mjesto: '', nap: '', tko: '', turnir: false, igre: [] }, { id: 'R0002', ekipa: 'G03', domaca: false, datum: iso(addDays(today, 2)), od: '18:00', do: '20:00', dvorana: '', protivnik: 'KK Primjer', mjesto: 'Primjerovo', nap: '', tko: '', turnir: false, igre: [] },
      { id: 'R0003', ekipa: 'G01', domaca: true, datum: iso(addDays(parse(sub), 1)), od: '10:00', do: '14:30', dvorana: M, protivnik: 'Zimski turnir', mjesto: '', nap: '', tko: '', turnir: true, igre: [['10:00', '11:00', 'Radnik', 'Uzorak'], ['11:00', '12:00', 'Primjer', 'Ogled'], ['12:30', '13:30', 'Ogled', 'Radnik'], ['13:30', '14:30', 'Uzorak', 'Primjer']].map(([od, do_, a, b]) => ({ od, do: do_, a, b })) }]
  };
  db.imena = Object.fromEntries([...COACH, ...db.korisnici].map(k => [k.email, k.ime]));
  db.grupe.forEach(g => { const k = db.korisnici.filter(u => u.uloga === 'Trener' && u.grupe.includes(g.id)); if (k.length) g.trener = k.map(u => u.ime).join(', '); });
  return db;
}

const next = (list, key, slovo) => slovo + pad4(Math.max(0, ...list.map(x => +x[key].slice(1))) + 1);
const pad4 = n => String(n).padStart(4, '0');
const log = (clan, grupa, stari, novi, nap) => db.promjene.unshift({ vrijeme: stamp(), clan, grupa, stari, novi, tko: user.email, nap });
const clanstvo = (c, g) => db.clanstva.find(x => x.clan === c && x.grupa === g);
const cl = id => db.clanarine.find(f => f.clan === id);
const postaviRed = (f, red) => { const dog = f.iznos !== '' && f.iznos !== poPravilu(f.red, f.izuzece); f.red = red; if (!dog) f.iznos = poPravilu(red, f.izuzece); };
const izracunaj = o => redoslijed(db.clanarine.filter(f => o && f.obitelj === o).map(f => f.clan)).forEach(x => postaviRed(cl(x.c.id), x.red));
function postaviObitelj(ids) {
  const u = new Set(ids), redci = [...u].map(cl), stare = [...new Set(redci.map(f => f.obitelj).filter(Boolean))], svi = o => db.clanarine.filter(f => f.obitelj === o);
  const o = u.size < 2 ? '' : stare.find(x => svi(x).every(f => u.has(f.clan))) || 'O' + String(Math.max(0, ...db.clanarine.map(f => +f.obitelj.slice(1) || 0)) + 1).padStart(3, '0');
  redci.forEach(f => { f.obitelj = o; if (!o) postaviRed(f, 1); });
  for (const x of stare.concat(o || [])) { const a = svi(x); if (a.length === 1) { a[0].obitelj = ''; postaviRed(a[0], 1); } else izracunaj(x); }
}
const nakonStatusa = id => {
  const f = cl(id), prez = db.clanovi.find(c => c.id === id).prezime;
  if (f.obitelj) izracunaj(f.obitelj);
  else if (f.red === '' && placa(id) && !db.clanovi.some(c => c.id !== id && c.prezime === prez && placa(c.id))) postaviRed(f, 1);
};

const raw = {
  saveTraining(t, list) {
    if (db.treninzi.some(x => x.grupa === t.grupa && x.datum === t.datum && x.id !== t.id)) throw new Error('Za taj datum već postoji trening ove grupe. Otvorite ga u popisu treninga i ondje ispravite dolaske.');
    const id = t.id || next(db.treninzi, 'id', 'T'), ex = db.treninzi.find(x => x.id === id);
    if (ex) ex.datum = t.datum; else db.treninzi.push({ id, datum: t.datum, grupa: t.grupa, trener: user.email });
    const ids = new Set(list.map(([c]) => c));
    db.dolasci = db.dolasci.filter(d => d.t !== id || !ids.has(d.c)).concat(list.filter(([c, p]) => p || clanstvo(c, t.grupa)).map(([c, p]) => ({ t: id, c, p })));
  },
  changeStatus(clan, grupa, novi, nap) {
    const m = clanstvo(clan, grupa), stari = m.status;
    m.status = novi;
    m.do = novi === 'Ispisan' || novi === 'Nije nastavio' ? TODAY : '';
    log(clan, grupa, stari, novi, nap);
    nakonStatusa(clan);
  },
  addTrial(grupa, c, trening) {
    const id = next(db.clanovi, 'id', 'C');
    const prazno = Object.fromEntries(Object.keys(db.clanovi[0]).map(k => [k, '']));
    db.clanovi.push({ ...prazno, id, ...c });
    db.clanstva.push({ clan: id, grupa, status: 'Probni', od: TODAY, do: '' });
    db.clanarine.push({ clan: id, red: '', izuzece: '', iznos: '', obitelj: '' });
    log(id, grupa, '', 'Probni', trening ? 'Dodano na treningu' : 'Dodano u grupu');
    return id;
  },
  updateFee({ clan, braca, izuzece, iznos }) {
    postaviObitelj([clan, ...braca]);
    const f = cl(clan);
    Object.assign(f, { izuzece, iznos: iznos !== '' ? iznos : poPravilu(f.red, izuzece) });
  },
  linkFamily(ids, obitelj) { if (obitelj) postaviObitelj(ids); else ids.map(cl).filter(f => !f.obitelj).forEach(f => postaviRed(f, 1)); },
  moveMembers(ids, iz, u) {
    const kratko = id => db.grupe.find(g => g.id === id).kratko;
    for (const id of ids) {
      const m = clanstvo(id, iz), stari = m.status;
      if (u === 'ISPIS') { Object.assign(m, { status: 'Ispisan', do: TODAY }); log(id, iz, stari, 'Ispisan', 'Skupni ispis'); nakonStatusa(id); continue; }
      const t = clanstvo(id, u);
      if (!t) db.clanstva.push({ clan: id, grupa: u, status: stari, od: TODAY, do: '' });
      else if (!['Aktivan', 'Probni', 'Pauza'].includes(t.status)) Object.assign(t, { status: stari, od: TODAY, do: '' });
      db.registracije.filter(x => x.clan === id && x.grupa === iz && x.status === 'Poslano').forEach(x => { x.grupa = u; });
      Object.assign(m, { status: PREMJESTEN, do: TODAY });
      log(id, u, kratko(iz), kratko(u), 'Promjena grupe');
    }
  },
  newSeason(sezona) {
    db.postavke.sezona = sezona;
    db.clanovi.forEach(c => { c.rp = ''; });
    db.treninzi = db.treninzi.filter(t => t.datum >= TODAY);
    db.utakmice = db.utakmice.filter(u => u.datum >= TODAY);
  },
  saveMedical(datum, ids) { ids.forEach(id => { db.clanovi.find(c => c.id === id).lij = datum; }); },
  updateMember(id, polja) {
    Object.assign(db.clanovi.find(c => c.id === id), polja, 'ime' in polja || 'prezime' in polja ? { komu: '' } : {});
    if ('dob' in polja) nakonStatusa(id);
  },
  register(clan, grupa, polja) {
    raw.updateMember(clan, polja);
    db.registracije.push({ id: next(db.registracije, 'id', 'R'), poslano: stamp(), trener: user.email, clan, grupa, status: 'Poslano', obradio: '', obradjeno: '' });
  },
  registered(id) {
    const r = db.registracije.find(x => x.id === id), m = clanstvo(r.clan, r.grupa);
    Object.assign(r, { status: 'Upisano', obradio: user.email, obradjeno: stamp() });
    if (m.status === 'Probni') { Object.assign(m, { status: 'Aktivan', od: TODAY }); log(r.clan, r.grupa, 'Probni', 'Aktivan', 'Upisan u Som Sport'); nakonStatusa(r.clan); }
  },
  createExcuse(datum, razlog, izbor, stavke) {
    const id0 = db.ispricnice.length;
    raw.requestExcuse(datum, razlog, izbor);
    const nove = db.ispricnice.slice(id0);
    raw.approveExcuse(nove[0].zahtjev, razlog, Object.fromEntries(nove.map(r => [r.id, stavke[r.clan]])));
    nove.forEach(r => { r.poslano = r.obradjeno; });
    return nove.map(r => r.id);
  },
  requestExcuse(datum, razlog, izbor) {
    const ima = izbor.filter(([c]) => db.ispricnice.some(r => r.clan === c && r.datum === datum && r.status !== 'Odbijeno')).map(([c]) => { const x = db.clanovi.find(y => y.id === c); return x.ime + ' ' + x.prezime; });
    if (ima.length) throw new Error(`Za taj datum već postoji zahtjev ili ispričnica: ${ima.join(', ')}. Maknite ih iz odabira.`);
    const zahtjev = next(db.ispricnice, 'zahtjev', 'Z');
    for (const [clan, grupa] of izbor) db.ispricnice.push({ id: next(db.ispricnice, 'id', 'I'), zahtjev, poslano: stamp(), trener: user.email, clan, grupa, datum, razlog, status: 'Zatraženo', obradio: '', obradjeno: '', komu: '', rod: '', pdf: '' });
  },
  approveExcuse(zahtjev, razlog, stavke) {
    for (const r of db.ispricnice.filter(x => x.zahtjev === zahtjev)) {
      const { komu, rod, ispravljeno } = stavke[r.id];
      Object.assign(r, { status: 'Izdano', obradio: user.email, obradjeno: stamp(), razlog: razlog || r.razlog, komu, rod });
      if (ispravljeno) db.clanovi.find(c => c.id === r.clan).komu = komu;
    }
  },
  rejectExcuse(zahtjev) { for (const r of db.ispricnice.filter(x => x.zahtjev === zahtjev)) Object.assign(r, { status: 'Odbijeno', obradio: user.email, obradjeno: stamp() }); },
  fixExcuse({ id, razlog, komu, rod, ispravljeno }) {
    const r = db.ispricnice.find(x => x.id === id);
    Object.assign(r, { razlog, komu, rod, pdf: '' });
    if (ispravljeno) db.clanovi.find(c => c.id === r.clan).komu = komu;
  },
  async excusePdf(id, samoIzrada) {
    const r = db.ispricnice.find(x => x.id === id), c = db.clanovi.find(x => x.id === r.clan);
    r.pdf = 'uzorak';
    return samoIzrada ? null : { ime: `${r.datum} Ispričnica ${c.ime} ${c.prezime} UZORAK.pdf`, blob: await primjer() };
  },
  savePerson(kl, id, polja) {
    const prazno = Object.fromEntries(Object.keys(db[kl][0]).map(k => [k, '']));
    if (id) Object.assign(db[kl].find(o => o.id === id), polja); else db[kl].push({ ...prazno, ...polja, aktivan: 'DA', id: next(db[kl], 'id', kl === 'pomocni' ? 'P' : 'S') });
  },
  saveMatch({ id, ...d }) {
    if (d.raspored) d.datum = db.kalendar.raspored.find(u => u.id === d.raspored).datum;
    if (id) Object.assign(db.utakmice.find(u => u.id === id), d); else db.utakmice.push({ id: next(db.utakmice, 'id', 'U'), ...d, nakZ: db.postavke.zapisnik, nakS: db.postavke.statistika });
  },
  deleteMatch(id) { db.utakmice = db.utakmice.filter(u => u.id !== id); },
  saveRules(polja) {
    const dog = db.clanarine.map(f => f.iznos !== '' && f.iznos !== poPravilu(f.red, f.izuzece));
    Object.assign(db.postavke, polja);
    db.clanarine.forEach((f, i) => { if (!dog[i] && f.iznos !== '') f.iznos = poPravilu(f.red, f.izuzece); });
  },
  saveNotifications(kome, polja) {
    const p = db.obavijesti.pravila[kome] ||= {};
    for (const [v, x] of Object.entries(polja)) if (x === null) delete p[v]; else p[v] = x;
  },
  saveSlot({ id, datum, ...d }) { const k = db.kalendar; if (datum) { const t = id && k.termini.find(x => x.id === id), o = { ...d, dan: danU(datum), odKad: datum, doKad: datum }; if (t) Object.assign(t, o); else k.termini.push({ id: next(k.termini, 'id', 'T'), ...o }); return; } if (id) Object.assign(k.termini.find(t => t.id === id), d); else k.termini.push({ id: next(k.termini, 'id', 'T'), ...d, odKad: '', doKad: '' }); },
  deleteSlot(id) { db.kalendar.termini = db.kalendar.termini.filter(t => t.id !== id); },
  saveSlotChange({ termin, datum, redovni, ...d }) {
    const k = db.kalendar; k.izmjene = k.izmjene.filter(x => x.termin !== termin || x.datum !== datum);
    if (!redovni) k.izmjene.push({ id: next(k.izmjene, 'id', 'I'), termin, datum, otkazan: false, ...d });
  },
  saveFixture({ id, ...d }) {
    const k = db.kalendar, igre = d.igre = [...d.igre].sort((a, b) => a.od.localeCompare(b.od));
    if (igre.length) Object.assign(d, { od: igre[0].od, do: igre.map(g => g.do).sort().at(-1) });
    uskladi(id, d.domaca ? d.datum : '');
    if (id) Object.assign(k.raspored.find(u => u.id === id), d); else k.raspored.push({ id: next(k.raspored, 'id', 'R'), ...d, tko: user.ime });
  },
  deleteFixture(id) { uskladi(id, ''); db.kalendar.raspored = db.kalendar.raspored.filter(u => u.id !== id); },
  addUser(u) {
    if (db.korisnici.some(x => x.email === u.email)) throw new Error('Taj e-mail već je na popisu korisnika.');
    db.korisnici.push({ ...u, aktivan: true }); db.imena[u.email] = u.ime;
  },
  updateUser(u) { Object.assign(db.korisnici.find(x => x.email === u.email), u); db.imena[u.email] = u.ime; },
  signOutUser: () => 1
};
// Zapisnik vezan uz domaću utakmicu, kao uskladiZapis u Kod.gs
function uskladi(rid, datum) {
  const z = rid && db.utakmice?.find(u => u.raspored === rid);
  if (!z) return;
  if (datum) z.datum = datum; else if (z.datum > TODAY) db.utakmice = db.utakmice.filter(u => u !== z); else z.raspored = '';
}
export const api = Object.fromEntries(Object.entries(raw).map(([k, f]) => [k, async (...a) => { const r = f(...a); touch(); return r; }]));
export const loadDemo = () => setDb(demoData());
