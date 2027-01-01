// Obitelj i članarina: ista pravila koja primjenjuje poslužitelj (izracunajObitelj, postaviObitelj).
import { db } from './state.js';

export const PREMJESTEN = 'Premješten';
export const aktivno = m => m.status === 'Aktivan' || !m.status;
export const placa = cid => db.clanstva.some(m => m.clan === cid && aktivno(m));
// U bazi uvijek piše „Udaljenost > 25 km”; granica se može promijeniti u pravilima kluba, pa se prikazuje trenutačna.
export const izuzeceTxt = s => s.replace(/^Udaljenost > \d+ km$/, `Udaljenost veća od ${db.postavke.km} km`);
// Iznos po pravilu kluba; isto računa formula u listu Članarine i izuzeća
export const poPravilu = (red, izuzece) => izuzece ? 0 : red ? [db.postavke.prvo, db.postavke.drugo, db.postavke.trece][Math.min(red, 3) - 1] : '';
// Najstarije aktivno dijete je prvo; ispisani i djeca na pauzi ne broje se.
export function redoslijed(ids) {
  let n = 0;
  return ids.map(id => db.clanovi.find(c => c.id === id)).filter(Boolean)
    .sort((a, b) => (a.dob || '9999').localeCompare(b.dob || '9999') || a.id.localeCompare(b.id))
    .map(c => ({ c, red: placa(c.id) ? Math.min(++n, 3) : '' }));
}
const tel = s => String(s || '').replace(/\D/g, '').replace(/^(00)?385/, '0');
// Moguća braća i sestre: isto prezime, telefon ili e-mail roditelja. `jako` = isti kontakt, vjerojatno ista obitelj.
export function rodbina(c) {
  const prez = c.prezime.toLowerCase(), t = tel(c.tel), e = String(c.email || '').toLowerCase();
  return db.clanovi.filter(x => x.id !== c.id && placa(x.id)).map(x => ({ c: x, jako: Boolean((t.length > 6 && tel(x.tel) === t) || (e && String(x.email || '').toLowerCase() === e)), prez: x.prezime.toLowerCase() === prez }))
    .filter(x => x.jako || x.prez).sort((a, b) => b.jako - a.jako || (a.c.dob || '').localeCompare(b.c.dob || ''));
}
