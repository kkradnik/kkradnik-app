export const $ = s => document.querySelector(s);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const fmt = s => { if (!s) return '—'; const d = parse(s); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}.`; };
const DANI = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];
export const fmtDay = s => { const d = parse(s); return `${DANI[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}.`; };
const now = new Date();
export const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
export const TODAY = iso(today); // stranica se ponovno učita kad se datum promijeni (app.js)
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const nextWeekday = (d, n) => { let x = addDays(d, n); while ([0, 6].includes(x.getDay())) x = addDays(x, 1); return x; };
export const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const age = s => { const d = parse(s); let a = today.getFullYear() - d.getFullYear(); if (today < new Date(today.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };
export const initials = n => n.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase();
export const stamp = () => { const n = new Date(); return `${iso(n)} ${pad(n.getHours())}:${pad(n.getMinutes())}`; };
export const STATUSI = ['Probni', 'Aktivan', 'Pauza', 'Ispisan', 'Nije nastavio'];
export function oibOk(s) {
  if (!/^\d{11}$/.test(s)) return false;
  let a = 10;
  for (let i = 0; i < 10; i++) { a = (a + +s[i]) % 10; if (a === 0) a = 10; a = (a * 2) % 11; }
  let k = 11 - a; if (k === 10) k = 0;
  return k === +s[10];
}
// Spremnik preglednika može biti nedostupan (privatni način rada), pa se nikad ne oslanjamo na njega.
export const mem = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* bez spremnika */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* bez spremnika */ } }
};
