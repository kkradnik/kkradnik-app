// Podaci koje je poslužitelj poslao za prijavljenog korisnika, uz indekse za brzi prikaz.
export let db = null, user = null;
let ix = null;
export const setDb = d => { db = d; ix = null; };
export const setUser = u => { user = u; };
export const touch = () => { ix = null; };
export function index() {
  if (ix) return ix;
  const clan = new Map(db.clanovi.map(c => [c.id, c])), grupa = new Map(db.grupe.map(g => [g.id, g]));
  const tren = new Map(db.treninzi.map(t => [t.id, t])), poGrupi = new Map(), poTreningu = new Map(), poClanu = new Map();
  for (const t of db.treninzi) { if (!poGrupi.has(t.grupa)) poGrupi.set(t.grupa, []); poGrupi.get(t.grupa).push(t); }
  for (const a of poGrupi.values()) a.sort((a, b) => b.datum.localeCompare(a.datum) || b.id.localeCompare(a.id));
  for (const d of db.dolasci) {
    const t = tren.get(d.t);
    if (!t) continue;
    if (!poTreningu.has(d.t)) poTreningu.set(d.t, []);
    poTreningu.get(d.t).push(d);
    if (!poClanu.has(d.c)) poClanu.set(d.c, []);
    poClanu.get(d.c).push({ t, p: d.p });
  }
  // Dolasci na treninge grupa koje korisnik ne vodi (npr. dijete iz U9 bilo je s M11)
  for (const d of db.drugdje || []) { if (!poClanu.has(d.c)) poClanu.set(d.c, []); poClanu.get(d.c).push({ t: { id: '', datum: d.datum, grupa: d.grupa }, p: true }); }
  const uGrupi = new Set(db.clanstva.map(m => m.clan + '|' + m.grupa));
  for (const a of poClanu.values()) a.sort((a, b) => b.t.datum.localeCompare(a.t.datum));
  return (ix = { clan, grupa, tren, poGrupi, poTreningu, poClanu, uGrupi });
}
