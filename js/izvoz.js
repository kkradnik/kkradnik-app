// Izvoz u Excel za administratora: jedna grupa, svi sportaši ili probna djeca iz svih grupa te dolasci grupe u razdoblju.
import { TODAY, fmt, fmtDay } from './util.js';
import { tocke } from './datum.js';
import { db } from './state.js';
import { izuzeceTxt } from './obitelj.js';
import { xlsx, slovo, S } from './xlsx.js';

const RED = ['Aktivan', 'Pauza', '', 'Ispisan'];
const poImenu = (a, b) => (a.c.prezime + ' ' + a.c.ime).localeCompare(b.c.prezime + ' ' + b.c.ime, 'hr');
// Dijete u dvije grupe ima jedan redak: iste vrijednosti pišu se jednom, a različite uz naziv grupe.
const spoji = (ms, f, kratko, tekst = v => v) => { const v = ms.map(f); return v.every(y => y === v[0]) ? v[0] : ms.map((m, i) => `${kratko(m.grupa)}: ${tekst(v[i]) || '—'}`).join('; '); };

// r = { c: dijete, ms: članstva u ovom retku }; p = pomoćne funkcije iz app.js
const ime = [['Prezime', 't', r => r.c.prezime], ['Ime', 't', r => r.c.ime]];
const grupa = p => ['Trening grupa', 't', r => r.ms.map(m => p.kratko(m.grupa)).join(', ')];
const osobno = [['Datum rođenja', 'd', r => r.c.dob], ['OIB', 't', r => r.c.oib]];
const klupsko = p => [
  ['Liječnički vrijedi do', 'd', r => r.c.lij], ['Visina (cm)', 'n', r => r.c.vis], ['Težina (kg)', 'n', r => r.c.tez], ['Veličina dresa', 't', r => r.c.vel],
  ['Registracijska iskaznica', 't', r => r.c.reg], [`RP obrazac ${db.postavke.sezona}`.trim(), 't', r => p.rp(r.c)]
];
const kontakt = [
  ['Adresa prebivališta', 't', r => r.c.adresa], ['Mjesto', 't', r => r.c.mjesto], ['Škola', 't', r => r.c.skola], ['Roditelj', 't', r => r.c.roditelj], ['Telefon', 't', r => r.c.tel],
  ['E-mail', 't', r => r.c.email], ['Drugi kontakt', 't', r => r.c.k2ime], ['Drugi kontakt telefon', 't', r => r.c.k2tel], ['Drugi kontakt e-mail', 't', r => r.c.k2email]
];
const pracenje = p => [
  ['U grupi od', 'd', r => spoji(r.ms, m => m.od, p.kratko, v => v && fmt(v))], ['Ispisan dana', 'd', r => spoji(r.ms, m => m.do, p.kratko, v => v && fmt(v))],
  ['Zadnji dolazak', 'd', r => p.zadnji(r.c.id)], ['Dolasci zadnjih mjesec dana (%)', 'n', r => spoji(r.ms, m => p.postotak(m.clan, m.grupa), p.kratko, v => v === null ? '' : v + '%')],
  ['Članarina mjesečno (€)', 'n', r => p.clanarina(r.c.id).iznos], ['Dijete u obitelji', 'n', r => p.clanarina(r.c.id).red], ['Izuzeće od članarine', 't', r => izuzeceTxt(p.clanarina(r.c.id).izuzece)]
];
const napomena = ['Napomena', 't', r => r.c.nap];
const list = (ime, stupci, redci) => ({ ime, stupci: stupci.map(s => [s[0], s[1]]), redci: redci.map(r => stupci.map(s => s[2](r))) });
const datoteka = (ime, listovi, kraj = tocke(TODAY).slice(0, -1)) => new File([xlsx(listovi)], `${ime.replace(/[/\\]/g, '-').replace(/[^\p{L}\d ._-]/gu, '')} ${kraj}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

// Svi osim probnih i onih koji nakon probnih treninga nisu nastavili. gid prazan = sve grupe, uz stupac s grupom.
export function izvozClanova(gid, p) {
  const red = new Map();
  for (const m of db.clanstva) {
    if ((gid && m.grupa !== gid) || !RED.includes(m.status) || !p.clan(m.clan)) continue;
    if (!red.has(m.clan)) red.set(m.clan, { c: p.clan(m.clan), ms: [] });
    red.get(m.clan).ms.push(m);
  }
  const mjesto = r => Math.min(...r.ms.map(m => RED.indexOf(m.status)));
  const redci = [...red.values()].sort((a, b) => mjesto(a) - mjesto(b) || poImenu(a, b));
  const stupci = [...ime, ...(gid ? [] : [grupa(p)]), ['Status', 't', r => spoji(r.ms, m => m.status, p.kratko)], ...osobno, ...klupsko(p), ...kontakt, ...pracenje(p), napomena];
  const naziv = gid ? p.naziv(gid) : 'Svi sportaši';
  return { file: datoteka(`KK Radnik - ${naziv}`, [list(naziv, stupci, redci)]), broj: redci.length };
}

// Probna djeca iz svih grupa, na drugom listu djeca koja nisu nastavila.
export function izvozProbnih(p) {
  const redci = s => db.clanstva.filter(m => m.status === s && p.clan(m.clan)).map(m => ({ c: p.clan(m.clan), ms: [m] })).sort((a, b) => p.kratko(a.ms[0].grupa).localeCompare(p.kratko(b.ms[0].grupa), 'hr') || poImenu(a, b));
  const stupci = kraj => [...ime, grupa(p), ['Trener', 't', r => p.trener(r.ms[0].grupa)], ['Prvi put na popisu', 'd', r => r.ms[0].od], ...(kraj ? [['Prestao dana', 'd', r => r.ms[0].do]] : []),
    ['Broj probnih treninga', 'n', r => p.probni(r.c.id, r.ms[0].grupa)], ['Zadnji dolazak', 'd', r => p.zadnji(r.c.id)],
    ...(kraj ? [] : [['Zahtjev za registraciju', 't', r => p.zahtjev(r.c.id) ? 'Poslan, čeka upis' : 'Nije poslan']]), ...osobno, ...kontakt, napomena];
  const probni = redci('Probni'), nisu = redci('Nije nastavio');
  return { file: datoteka('KK Radnik - Probna djeca', [list('Probna djeca', stupci(false), probni), ...(nisu.length ? [list('Nisu nastavili', stupci(true), nisu)] : [])]), broj: probni.length };
}

/* Dolasci jedne grupe od–do. Prvi list je tablica sportaš × trening (1 = prisutan, 0 = odsutan, prikazano kao ✓ i –), pa zbrojevi i
   postotci ostaju formule i mijenjaju se ako se ćelija ispravi. Siva prazna ćelija: sportaš tog dana nije bio na popisu grupe. Drugi list je popis treninga, treći postotak po mjesecima. */
const MJ = ['Sij', 'Velj', 'Ožu', 'Tra', 'Svi', 'Lip', 'Srp', 'Kol', 'Ruj', 'Lis', 'Stu', 'Pro'];
export function izvozDolazaka(gid, od, do_, p) {
  const ts = p.treninzi(gid).filter(t => t.datum >= od && t.datum <= do_).reverse(), kratko = p.kratko(gid), clanovi = new Map(), gosti = new Map();
  for (const m of db.clanstva) if (m.grupa === gid && ['Aktivan', 'Probni'].includes(m.status) && p.clan(m.clan)) clanovi.set(m.clan, { c: p.clan(m.clan), status: m.status, d: {} });
  for (const t of ts) for (const d of p.dolasci(t.id)) {
    const c = p.clan(d.c), gost = p.gost(d);
    if (!c || (gost && !d.p)) continue;
    const red = gost ? gosti : clanovi;
    if (!red.has(d.c)) red.set(d.c, { c, status: db.clanstva.find(m => m.clan === d.c && m.grupa === gid)?.status || '', d: {} });
    red.get(d.c).d[t.id] = d.p ? 1 : 0;
  }
  const cl = [...clanovi.values()].sort(poImenu), go = [...gosti.values()].sort(poImenu), nt = ts.length;
  if (!cl.length) return null;
  const vr = r => ts.map(t => r.d[t.id]), zbroj = a => a.reduce((x, v) => x + (v || 0), 0), upisano = a => a.filter(v => v !== undefined).length, posto = (a, b) => b ? a / b : '';
  const razd = `${fmt(od)} – ${fmt(do_)}`, naziv = p.naziv(gid), sveD = zbroj(cl.map(r => zbroj(vr(r)))), sveU = zbroj(cl.map(r => upisano(vr(r))));

  // 1. Dolasci
  const P = 6, zag = 3, prvi = zag + 1, zad = prvi + cl.length - 1, A = slovo(P), Z = slovo(P + nt - 1), red = r => prvi + r;
  const znak = v => v === undefined ? ['', S.dolazak] : [v, S.dolazak];
  const dol = [
    [[`${naziv}: dolasci na treninge`, S.naslov]],
    [[`${razd} · ${nt} ${p.plural(nt, 'trening', 'treninga', 'treninga')} · dolaznost grupe ${sveU ? Math.round(100 * sveD / sveU) + '%' : 'nije poznata'}`, S.opis]],
    [...['Prezime', 'Ime', 'Status', 'Dolazaka', 'Treninga', 'Dolaznost'].map((n, i) => [n, i < 3 ? S.zagLijevo : S.zagSred]), ...ts.map(t => [fmtDay(t.datum).replace(' ', '\n').replace(' ', ''), S.zagSred])],
    ...cl.map((r, i) => { const v = vr(r), n = red(i); return [[r.c.prezime, S.prelom], [r.c.ime, S.prelom], [r.status || 'Bez statusa', S.prelom], [zbroj(v), S.broj, `SUM(${A}${n}:${Z}${n})`], [upisano(v), S.broj, `COUNT(${A}${n}:${Z}${n})`],
      [posto(zbroj(v), upisano(v)), S.posto, `IF(E${n}=0,"",D${n}/E${n})`], ...v.map(znak)]; }),
    []
  ];
  const stup = i => cl.map(r => r.d[ts[i].id]), D = dol.length + 1;
  dol.push([['Prisutno', S.zbrojT], ['', S.zbrojT], ['', S.zbrojT], [sveD, S.zbroj, `SUM(D${prvi}:D${zad})`], [sveU, S.zbroj, `SUM(E${prvi}:E${zad})`], [posto(sveD, sveU), S.zbrojP, `IF(E${D}=0,"",D${D}/E${D})`],
    ...ts.map((_, i) => [zbroj(stup(i)), S.zbroj, `SUM(${slovo(P + i)}${prvi}:${slovo(P + i)}${zad})`])]);
  dol.push([['Dolaznost', S.zbrojT], ...Array(5).fill(['', S.zbrojT]), ...ts.map((_, i) => { const k = slovo(P + i), u = upisano(stup(i)); return [posto(zbroj(stup(i)), u), S.zbrojP, `IF(COUNT(${k}${prvi}:${k}${zad})=0,"",${k}${D}/COUNT(${k}${prvi}:${k}${zad}))`]; })]);
  const uvjeti = [[`${A}${prvi}:${Z}${zad}`, 'prisutan'], [`${A}${prvi}:${Z}${zad}`, 'prazno'], [`F${prvi}:F${zad}`, 'traka']];
  if (go.length) {
    dol.push([], Array.from({ length: P + nt }, (_, i) => [i ? '' : 'Po RP-u iz drugih grupa (ne ulaze u dolaznost grupe)', S.odjeljak]));
    const g1 = dol.length + 1;
    go.forEach((r, i) => { const v = vr(r), n = g1 + i, mat = db.clanstva.find(m => m.clan === r.c.id && ['Aktivan', 'Probni', 'Pauza'].includes(m.status)); dol.push([[r.c.prezime, S.prelom], [r.c.ime, S.prelom], [mat ? p.kratko(mat.grupa) : '', S.prelom], [zbroj(v), S.broj, `SUM(${A}${n}:${Z}${n})`], ['', S.broj], ['', S.broj], ...v.map(znak)]); });
    uvjeti.push([`${A}${g1}:${Z}${g1 + go.length - 1}`, 'prisutan']);
  }
  const sir = (min, a) => Math.min(30, Math.max(min, ...a.map(v => String(v).length + 3))), svi = [...cl, ...go];
  const dolasci = { ime: 'Dolasci', mreza: dol, visine: { 1: 22, [zag]: 32 }, zamrzni: [2, zag], filtar: `A${zag}:${Z}${zad}`, bezStrelica: [P, P + nt - 1], uvjeti, ponovi: zag,
    sirine: [sir(12, svi.map(r => r.c.prezime)), sir(10, svi.map(r => r.c.ime)), 13, 12, 12, 13, ...ts.map(() => 7)] };

  // 2. Treninzi
  const ime = c => `${c.prezime} ${c.ime}`, pr = 2, tz = pr + nt - 1;
  const tre = [['Datum', 'Dan', 'Trener', 'Prisutno', 'Na popisu', 'Dolaznost', 'Po RP-u iz drugih grupa', 'Odsutni'].map((n, i) => [n, i > 2 && i < 6 ? S.zagSred : S.zagLijevo]),
    ...ts.map((t, i) => { const v = stup(i), n = pr + i; return [[t.datum, S.dan], [['Nedjelja', 'Ponedjeljak', 'Utorak', 'Srijeda', 'Četvrtak', 'Petak', 'Subota'][new Date(t.datum + 'T12:00').getDay()], S.prelom], [p.ime(t.trener), S.prelom], [zbroj(v), S.broj], [upisano(v), S.broj], [posto(zbroj(v), upisano(v)), S.posto, `IF(E${n}=0,"",D${n}/E${n})`],
      [go.filter(r => r.d[t.id]).map(r => ime(r.c)).join(', '), S.prelom], [cl.filter(r => r.d[t.id] === 0).map(r => ime(r.c)).join(', '), S.prelom]]; }),
    [],
    [['Prosjek', S.zbrojT], ['', S.zbrojT], ['', S.zbrojT], [Math.round(10 * sveD / nt) / 10, S.zbroj, `ROUND(AVERAGE(D${pr}:D${tz}),1)`], [Math.round(10 * sveU / nt) / 10, S.zbroj, `ROUND(AVERAGE(E${pr}:E${tz}),1)`], [posto(sveD, sveU), S.zbrojP, `IF(SUM(E${pr}:E${tz})=0,"",SUM(D${pr}:D${tz})/SUM(E${pr}:E${tz}))`], ['', S.zbrojT], ['', S.zbrojT]]];
  const treninzi = { ime: 'Treninzi', mreza: tre, sirine: [13, 14, sir(14, ts.map(t => p.ime(t.trener))), 11, 13, 13, 34, 70], zamrzni: [2, 1], filtar: `A1:H${tz}`, uvjeti: [[`F${pr}:F${tz}`, 'traka']], ponovi: 1 };

  // 3. Po mjesecima, kad ih je više
  const mj = [...new Set(ts.map(t => t.datum.slice(0, 7)))], listovi = [dolasci, treninzi];
  if (mj.length > 1) {
    const po = (rs, k) => { const v = rs.flatMap(r => ts.filter(t => !k || t.datum.startsWith(k)).map(t => r.d[t.id])); return posto(zbroj(v), upisano(v)); }, K = slovo(3 + mj.length), kz = 1 + cl.length;
    listovi.push({ ime: 'Po mjesecima', zamrzni: [2, 1], filtar: `A1:${K}${kz}`, ponovi: 1, uvjeti: [[`D2:${K}${kz}`, 'nijansa']], visine: { 1: 32 }, sirine: [...dolasci.sirine.slice(0, 3), ...mj.map(() => 12), 12],
      mreza: [[...['Prezime', 'Ime', 'Status'].map(n => [n, S.zagLijevo]), ...mj.map(k => [`${MJ[+k.slice(5) - 1]} ${k.slice(0, 4)}.`, S.zagSred]), ['Ukupno', S.zagSred]],
        ...cl.map(r => [[r.c.prezime, S.prelom], [r.c.ime, S.prelom], [r.status || 'Bez statusa', S.prelom], ...mj.map(k => [po([r], k), S.posto]), [po([r]), S.posto]]),
        [], [['Grupa', S.zbrojT], ['', S.zbrojT], ['', S.zbrojT], ...mj.map(k => [po(cl, k), S.zbrojP]), [po(cl), S.zbrojP]]] });
  }
  return { file: datoteka(`KK Radnik - Dolasci ${kratko}`, listovi, `${tocke(od).slice(0, -1)}-${tocke(do_).slice(0, -1)}`), broj: nt };
}
