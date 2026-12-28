// Polje za datum uvijek ide redom dan, mjesec, godina. Ugrađeno polje preglednika ispisuje datum po jeziku uređaja
// (npr. mjesec/dan/godina), pa ono ovdje samo čuva vrijednost (2026-12-28) i otvara kalendar, a korisnik vidi i tipka 28.12.2026.
import { esc, iso, fmt } from './util.js';

export const tocke = s => s ? s.split('-').reverse().join('.') + '.' : '';

// Tekst → 2026-12-28 ili '' ako datum nije potpun ili ne postoji. kraj = unos je gotov, pa se prihvaća i godina s dvije znamenke.
export function citajDatum(t, kraj) {
  t = t.trim();
  const i = t.match(/^(\d{4})-(\d\d)-(\d\d)$/), m = i ? [0, i[3], i[2], i[1]] : t.match(/^(\d\d)(\d\d)(\d{4})$/) || t.match(/^(\d{1,2})[\s./,-]+(\d{1,2})[\s./,-]+(\d{4}|\d\d)\.?$/);
  if (!m || (m[3].length === 2 && !kraj)) return '';
  const g = +m[3] + (m[3].length === 2 ? 2000 : 0), d = new Date(g, m[2] - 1, +m[1]);
  return g >= 1900 && g <= 2100 && d.getMonth() === m[2] - 1 && d.getDate() === +m[1] ? iso(d) : '';
}
// Točke se dodaju same dok se tipka: 28 → 28. → 28.12.
function maska(t) {
  t = t.replace(/\s+/g, '').replace(/[,/-]/g, '.').replace(/\.{2,}/g, '.').replace(/^\./, '');
  return t.replace(/^(\d\d)(\d)/, '$1.$2').replace(/^(\d{1,2}\.\d\d)(\d)/, '$1.$2').replace(/^(\d\d|\d{1,2}\.\d\d)$/, '$1.');
}

// Vrijednost se čita kao i prije: document.querySelector('#' + id).value → 2026-12-28 ili ''. Promjena se javlja događajem change na tom polju.
export function datumPolje(id, v, { min = '', max = '', req = false, dis = false } = {}) {
  const d = dis ? ' disabled' : '';
  return `<span class="datum"><input id="${id}-t" data-dat="${id}" type="text" inputmode="decimal" autocomplete="off" maxlength="14" placeholder="dd.mm.gggg." value="${esc(tocke(v))}"${req ? ' required' : ''}${d}><span class="kal"${dis ? ' hidden' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 2.8v4M16 2.8v4"/></svg><input id="${id}" type="date" form="" tabindex="-1" title="Odaberi u kalendaru" aria-label="Odaberi u kalendaru" value="${esc(v)}"${min ? ` min="${min}"` : ''}${max ? ` max="${max}"` : ''}${d}></span></span>`;
}
const kal = t => document.getElementById(t.dataset.dat), polje = k => document.getElementById(k.id + '-t');
function provjeri(t, d) {
  const k = kal(t);
  t.setCustomValidity(!t.value.trim() ? '' : !d ? 'Upišite datum redom dan, mjesec, godina, npr. 28.12.2026.'
    : k.min && d < k.min ? `Datum ne može biti prije ${fmt(k.min)}` : k.max && d > k.max ? `Datum ne može biti poslije ${fmt(k.max)}` : '');
  return t.validity.customError ? '' : d;
}
let sam = false; // promjenu je pokrenulo tekstno polje, pa se tekst ne dira
function uskladi(t, d) { const k = kal(t); if (k.value === d) return; k.value = d; sam = true; k.dispatchEvent(new Event('change', { bubbles: true })); sam = false; }

export function postaviDatum(id, v) { const t = document.getElementById(id + '-t'); t.value = tocke(v); uskladi(t, provjeri(t, v)); }

document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset?.dat) {
    if (!String(e.inputType).startsWith('delete') && t.selectionStart === t.value.length) { const d = citajDatum(t.value); t.value = d ? tocke(d) : maska(t.value); }
    uskladi(t, provjeri(t, citajDatum(t.value)));
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset?.dat) { const d = citajDatum(t.value, true); if (d) t.value = tocke(d); uskladi(t, provjeri(t, d)); }
  else if (t.type === 'date' && polje(t)) { const p = polje(t); if (!sam) { p.value = tocke(t.value); provjeri(p, t.value); } }
}, true);
// Klik bilo gdje na ikonu otvara kalendar (Firefox ga sam otvara samo na svojoj ikoni).
document.addEventListener('click', e => { if (e.target.type === 'date') try { e.target.showPicker(); } catch { /* preglednik ga otvara sam */ } });
