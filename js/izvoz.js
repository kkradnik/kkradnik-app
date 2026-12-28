// Izvoz u Excel za administratora i upravu: jedna grupa, svi sportaši ili probna djeca iz svih grupa.
import { TODAY, fmt } from './util.js';
import { db } from './state.js';
import { xlsx } from './xlsx.js';

const RED = ['Aktivan', 'Pauza', '', 'Ispisan'];
const poImenu = (a, b) => (a.c.prezime + ' ' + a.c.ime).localeCompare(b.c.prezime + ' ' + b.c.ime, 'hr');
// Dijete u dvije grupe ima jedan redak: iste vrijednosti pišu se jednom, a različite uz naziv grupe.
const spoji = (ms, f, kratko, tekst = v => v) => { const v = ms.map(f); return v.every(y => y === v[0]) ? v[0] : ms.map((m, i) => `${kratko(m.grupa)}: ${tekst(v[i]) || '—'}`).join('; '); };

// r = { c: dijete, ms: članstva u ovom retku }; p = pomoćne funkcije iz app.js
const osnovno = p => [
  ['Prezime', 't', r => r.c.prezime], ['Ime', 't', r => r.c.ime], ['Trening grupa', 't', r => r.ms.map(m => p.kratko(m.grupa)).join(', ')]
];
const podaci = p => [
  ['Datum rođenja', 'd', r => r.c.dob], ['OIB', 't', r => r.c.oib], ['Spol', 't', r => r.c.spol], ['Rođeno prezime', 't', r => r.c.rodjeno],
  ['Adresa prebivališta', 't', r => r.c.adresa], ['Mjesto', 't', r => r.c.mjesto], ['Država', 't', r => r.c.drzava], ['Grad rođenja', 't', r => r.c.gradRod],
  ['Država rođenja', 't', r => r.c.drzavaRod], ['Škola', 't', r => r.c.skola], ['Roditelj', 't', r => r.c.roditelj], ['Telefon', 't', r => r.c.tel],
  ['E-mail', 't', r => r.c.email], ['Drugi kontakt', 't', r => r.c.k2ime], ['Drugi kontakt telefon', 't', r => r.c.k2tel], ['Drugi kontakt e-mail', 't', r => r.c.k2email]
];
const klupsko = p => [
  ['Liječnički vrijedi do', 'd', r => r.c.lij], ['Visina (cm)', 'n', r => r.c.vis], ['Težina (kg)', 'n', r => r.c.tez], ['Veličina dresa', 't', r => r.c.vel],
  ['Registracijska iskaznica', 't', r => r.c.reg], [`RP obrazac ${db.postavke.sezona}`.trim(), 't', r => p.rp(r.c)],
  ['U grupi od', 'd', r => spoji(r.ms, m => m.od, p.kratko, v => v && fmt(v))], ['Ispisan dana', 'd', r => spoji(r.ms, m => m.do, p.kratko, v => v && fmt(v))],
  ['Zadnji dolazak', 'd', r => p.zadnji(r.c.id)], ['Dolasci u 4 tjedna (%)', 'n', r => spoji(r.ms, m => p.postotak(m.clan, m.grupa), p.kratko, v => v === null ? '' : v + '%')],
  ['Članarina mjesečno (€)', 'n', r => p.clanarina(r.c.id).iznos], ['Dijete u obitelji', 'n', r => p.clanarina(r.c.id).red], ['Izuzeće od članarine', 't', r => p.clanarina(r.c.id).izuzece]
];
const napomena = ['Napomena', 't', r => r.c.nap];
const list = (ime, stupci, redci) => ({ ime, stupci: stupci.map(s => [s[0], s[1]]), redci: redci.map(r => stupci.map(s => s[2](r))) });
const datoteka = (ime, listovi) => new File([xlsx(listovi)], `${ime.replace(/[/\\]/g, '-').replace(/[^\p{L}\d ._-]/gu, '')} ${TODAY}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

// Svi osim probnih i onih koji nakon probnih treninga nisu nastavili. gid prazan = sve grupe.
export function izvozClanova(gid, p) {
  const red = new Map();
  for (const m of db.clanstva) {
    if ((gid && m.grupa !== gid) || !RED.includes(m.status) || !p.clan(m.clan)) continue;
    if (!red.has(m.clan)) red.set(m.clan, { c: p.clan(m.clan), ms: [] });
    red.get(m.clan).ms.push(m);
  }
  const mjesto = r => Math.min(...r.ms.map(m => RED.indexOf(m.status)));
  const redci = [...red.values()].sort((a, b) => mjesto(a) - mjesto(b) || poImenu(a, b));
  const stupci = [...osnovno(p), ['Status', 't', r => spoji(r.ms, m => m.status, p.kratko)], ...podaci(p), ...klupsko(p), napomena];
  const naziv = gid ? p.naziv(gid) : 'Svi sportaši';
  return { file: datoteka(`KK Radnik - ${naziv}`, [list(naziv, stupci, redci)]), broj: redci.length };
}

// Probna djeca iz svih grupa, na drugom listu djeca koja nisu nastavila.
export function izvozProbnih(p) {
  const redci = s => db.clanstva.filter(m => m.status === s && p.clan(m.clan)).map(m => ({ c: p.clan(m.clan), ms: [m] })).sort((a, b) => p.kratko(a.ms[0].grupa).localeCompare(p.kratko(b.ms[0].grupa), 'hr') || poImenu(a, b));
  const stupci = kraj => [...osnovno(p), ['Trener', 't', r => p.trener(r.ms[0].grupa)], ['Prvi put na popisu', 'd', r => r.ms[0].od], ...(kraj ? [['Prestao dana', 'd', r => r.ms[0].do]] : []),
    ['Broj probnih treninga', 'n', r => p.probni(r.c.id, r.ms[0].grupa)], ['Zadnji dolazak', 'd', r => p.zadnji(r.c.id)],
    ...(kraj ? [] : [['Zahtjev za registraciju', 't', r => p.zahtjev(r.c.id) ? 'Poslan, čeka upis' : 'Nije poslan']]), ...podaci(p), napomena];
  const probni = redci('Probni'), nisu = redci('Nije nastavio');
  return { file: datoteka('KK Radnik - Probna djeca', [list('Probna djeca', stupci(false), probni), ...(nisu.length ? [list('Nisu nastavili', stupci(true), nisu)] : [])]), broj: probni.length };
}
