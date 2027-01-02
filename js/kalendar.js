// Tjedni kalendar: iz redovnih termina, jednokratnih izmjena i utakmica slaže jedan tjedan. Bez crtanja; prikaz je u app.js.
import { addDays, iso, parse } from './util.js';
import { db } from './state.js';

export const DANI = ['Ponedjeljak', 'Utorak', 'Srijeda', 'Četvrtak', 'Petak', 'Subota', 'Nedjelja'];
export const ponedjeljak = datum => { const d = parse(datum); return iso(addDays(d, -((d.getDay() + 6) % 7))); };
export const danU = datum => (parse(datum).getDay() + 6) % 7 + 1; // 1 = ponedjeljak
export const pomak = (datum, n) => iso(addDays(parse(datum), n));
export const minute = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export const uSat = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const dvorana = id => db.kalendar.dvorane.find(d => d.id === id)?.naziv || id;
export const ekipaTxt = e => db.rpGrupe.find(g => g.id === e)?.kratko || e;
export const nazivTermina = t => t.naziv || t.ekipe.map(ekipaTxt).join(', ');
// Ručno upisan trener ima prednost; inače treneri grupa iz Korisnici i uloge.
export const trenerTxt = t => t.trener || [...new Set(t.ekipe.flatMap(e => db.rpGrupe.find(g => g.id === e)?.treneri || []))].join(' i ');

// Dodatni trening: termin koji vrijedi samo jedan dan.
export const jednokratan = t => Boolean(t.doKad) && t.odKad === t.doKad && danU(t.doKad) === t.dan;
const vrijedi = (t, datum) => (!t.odKad || datum >= t.odKad) && (!t.doKad || datum <= t.doKad);
const sijeku = (a, b) => a.dvorana === b.dvorana && a.od < b.do && a.do > b.od;
const redom = (a, b) => a.od.localeCompare(b.od) || a.do.localeCompare(b.do) || a.ime.localeCompare(b.ime, 'hr');
const trening = (t, datum, x) => ({ vrsta: 'trening', t, redovni: datum, datum: x && !x.otkazan ? x.noviDatum : datum, od: x?.od || t.od, do: x?.do || t.do, dvorana: x?.dvorana || t.dvorana, izmjena: x, otkazan: Boolean(x?.otkazan), ime: nazivTermina(t), aktivno: t.ekipe.length > 0 });

// Svi događaji tjedna koji počinje danom pon; filtar po dvorani dolazi na kraju, da se vidi i što je utakmica istisnula.
export function tjedan(pon, dv) {
  const { termini, izmjene, raspored } = db.kalendar, kraj = pomak(pon, 6), out = [];
  for (const t of termini) {
    const datum = pomak(pon, t.dan - 1), x = izmjene.find(i => i.termin === t.id && i.datum === datum);
    if (vrijedi(t, datum) && (!x || x.otkazan)) out.push(trening(t, datum, x));
    for (const i of izmjene) if (i.termin === t.id && !i.otkazan && i.noviDatum >= pon && i.noviDatum <= kraj && danU(i.datum) === t.dan && vrijedi(t, i.datum)) out.push(trening(t, i.datum, i));
  }
  for (const u of raspored) if (u.datum >= pon && u.datum <= kraj) out.push({ vrsta: 'utakmica', u, datum: u.datum, od: u.od, do: u.do, dvorana: u.dvorana, ime: ekipaTxt(u.ekipa), aktivno: true });
  for (const e of out) if (e.vrsta === 'trening' && !e.otkazan) e.utakmica = out.find(u => u.u?.domaca && u.datum === e.datum && sijeku(u, e));
  return out.filter(e => !dv || e.dvorana === dv).sort((a, b) => a.datum.localeCompare(b.datum) || redom(a, b));
}
// Redovni raspored koji trenutačno vrijedi, isti oblik kao tjedan; umjesto datuma nosi dan 1–7.
export const redovni = dv => db.kalendar.termini.filter(t => !t.doKad && (!dv || t.dvorana === dv)).map(t => ({ ...trening(t, ''), dan: t.dan })).sort((a, b) => a.dan - b.dan || redom(a, b));

// Događaji koji se preklapaju stoje jedan uz drugi: svakom se dodaje traka (i) i broj traka u skupini (n). Vraća najveći broj traka u danu.
export function trake(dan) {
  let skupina = [], kraj = '', max = 1;
  const zatvori = () => { const n = Math.max(0, ...skupina.map(e => e.i + 1)); skupina.forEach(e => { e.n = n; }); max = Math.max(max, n); skupina = []; };
  for (const e of dan) {
    if (e.od >= kraj) { zatvori(); kraj = ''; }
    e.i = 0;
    while (skupina.some(s => s.i === e.i && s.do > e.od)) e.i++;
    skupina.push(e);
    if (e.do > kraj) kraj = e.do;
  }
  zatvori();
  return max;
}

// Visina sata: sati u kojima nema treninga grupa ni utakmica su niži, da se večernji termini vide bez pomicanja.
export function sati(dogadjaji, visok = 50, nizak = 20) {
  const od = Math.min(9, ...dogadjaji.map(e => Math.floor(minute(e.od) / 60))), do_ = Math.max(22, ...dogadjaji.map(e => Math.ceil(minute(e.do) / 60)));
  const red = [];
  let y = 0;
  for (let h = od; h < do_; h++) { const v = dogadjaji.some(e => e.aktivno && minute(e.od) < (h + 1) * 60 && minute(e.do) > h * 60) ? visok : nizak; red.push({ h, y, v }); y += v; }
  return {
    red, visina: y,
    y: s => { const m = minute(s), r = red.find(x => m < (x.h + 1) * 60) || red.at(-1); return r.y + r.v * (m - r.h * 60) / 60; },
    // klik → najbliže pola sata na koje je kliknuto
    vrijeme: py => { const r = red.find(x => py < x.y + x.v) || red.at(-1); return r.h * 60 + (r.v === visok && py - r.y >= r.v / 2 ? 30 : 0); }
  };
}
// Što je u dvorani u to vrijeme (bez samog termina koji se uređuje)
export const uDvorani = (datum, x) => tjedan(ponedjeljak(datum)).filter(e => e.datum === datum && !e.otkazan && sijeku(e, x));
