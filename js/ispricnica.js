// Tekst školske ispričnice: isti sadržaj koji poslužitelj upisuje u predložak na Google Driveu.
import { parse } from './util.js';

const MJESECI = ['siječnja', 'veljače', 'ožujka', 'travnja', 'svibnja', 'lipnja', 'srpnja', 'kolovoza', 'rujna', 'listopada', 'studenoga', 'prosinca'];
export const punDatum = s => { const d = parse(s); return `${d.getDate()}. ${MJESECI[d.getMonth()]} ${d.getFullYear()}.`; };

/* ---------- Dativ („komu”) ---------- */
// Prijedlog prema najčešćim pravilima. Iznimke administrator ispravlja prije odobrenja, a ispravak se pamti uz dijete.
const skup = s => new Set(s.split(' '));
const MUSKA_A = skup('luka nikola matija ilija andrija noa borna toma saša vanja jurica ivica balša joža stipa jona illia ilya nikita grga mata bepa jozica perica zvonka kuzma');
const ZENSKA = skup('doris elanor eleanor nives ines iris karmen carmen ingrid dolores rut nicole chloe zoe noemi naomi emili emily lili beti margaret elizabet helen karin katrin kim abigail rachel merlin miriam ester esther nel');
const IME_M = { petar: 'petru', aleksandar: 'aleksandru', pavao: 'pavlu', juraj: 'jurju', lovro: 'lovri', ivo: 'ivi', mijo: 'miji', niko: 'niki', hrvoje: 'hrvoju', pavle: 'pavlu', đorđe: 'đorđu', blagoje: 'blagoju', illia: 'illiji' };
const kao = (uzor, s) => uzor[0] === uzor[0].toUpperCase() ? s[0].toUpperCase() + s.slice(1) : s;
const naA = s => /ia$/i.test(s) ? s.slice(0, -1) + 'ji' : s.slice(0, -1) + 'i';
const naO = s => /io$/i.test(s) ? s.slice(0, -1) + 'ju' : s.slice(0, -1) + 'u';

function ime1(s, rod) {
  const m = s.toLowerCase();
  if (rod === 'Ž') return /a$/.test(m) ? naA(s) : s;
  if (IME_M[m]) return kao(s, IME_M[m]);
  if (/a$/.test(m)) return naA(s);
  if (/o$/.test(m)) return naO(s);
  if (/e$/.test(m)) return s.slice(0, -1) + 'i';
  if (/[iy]$/.test(m)) return s + 'ju';
  return s + 'u';
}
function prezime1(s, rod) {
  const m = s.toLowerCase();
  if (rod === 'Ž') return /a$/.test(m) ? naA(s) : s;
  if (/[sčšc]ki$/.test(m)) return s.slice(0, -1) + 'om';
  if (/a$/.test(m)) return naA(s);
  if (/o$/.test(m)) return naO(s);
  if (/e$/.test(m)) return s.slice(0, -1) + 'i';
  if (/[iy]$/.test(m)) return s + 'ju';
  if (/[aeiou].*[aeiou].*[bcčćdđfghjklmnprsštvzž]ac$/.test(m) || /[aeiou].*(v|nj|lj|n|l|j)ec$/.test(m)) return s.slice(0, -2) + 'cu';
  return s + 'u';
}
const dijelovi = (s, f) => String(s || '').split(/([\s-]+)/).map(x => /^[\s-]*$/.test(x) ? x : f(x)).join('');

export function rodOd(c) {
  if (c.spol === 'M' || c.spol === 'Ž') return c.spol;
  const i = String(c.ime || '').trim().split(/[\s-]+/)[0].toLowerCase();
  return ZENSKA.has(i) || (/a$/.test(i) && !MUSKA_A.has(i)) ? 'Ž' : 'M';
}
export const dativ = (c, rod = rodOd(c)) => `${dijelovi(c.ime, x => ime1(x, rod))} ${dijelovi(c.prezime, x => prezime1(x, rod))}`.trim();

/* ---------- Tekst ---------- */
// r: redak ispričnice (kad je odobrena, nosi točan tekst koji je odobren), c: dijete
export const podaci = (r, c) => { const rod = r.rod || rodOd(c); return { rod, komu: r.komu || c.komu || dativ(c, rod), ime: c.ime, datum: r.datum, razlog: r.razlog }; };
export const skolarac = rod => rod === 'Ž' ? 'vašoj učenici' : 'vašem učeniku';
export const tekst = p => `Molimo Vas da opravdate izostanak s nastave ${punDatum(p.datum)} ${skolarac(p.rod)} ${p.komu}.\n${p.ime} je ${p.rod === 'Ž' ? 'izostala' : 'izostao'} s nastave zbog ${p.razlog}.`;
