// Veza s Apps Script poslužiteljem i prijava s Google računom.
import { CONFIG } from './config.js';
import { mem } from './util.js';
import { db, setDb, setUser, touch } from './state.js';

const K_TOKEN = 'kkr_prijava', K_LOGIN = 'kkr_login';
const APP_URL = location.origin + location.pathname.replace(/index\.html$/, '');
let token = mem.get(K_TOKEN);

export class ServerError extends Error { constructor(kod, poruka) { super(poruka); this.kod = kod; } }
export const loggedIn = () => Boolean(token);
export const forget = () => { token = null; mem.del(K_TOKEN); };
const rand = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

async function post(body, ms = 60000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try {
    // text/plain: Apps Script ne odgovara na CORS pretprovjeru koju bi tražio application/json
    const r = await fetch(CONFIG.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    const j = await r.json();
    if (j.ok) return j.data;
    throw new ServerError(j.kod, j.poruka);
  } catch (e) {
    if (e instanceof ServerError) throw e;
    throw new ServerError('mreza', navigator.onLine === false ? 'Nema internetske veze. Podaci nisu spremljeni.' : 'Poslužitelj ne odgovara. Provjerite vezu i pokušajte ponovno.');
  } finally { clearTimeout(t); }
}

// Isti sadržaj poslan ponovno nosi istu oznaku, pa ga poslužitelj ne upisuje dvaput.
const pending = new Map();
async function call(akcija, data) {
  const key = JSON.stringify([akcija, data]);
  if (!pending.has(key)) pending.set(key, rand());
  const body = { akcija, data, token, rid: pending.get(key) };
  let out;
  try { out = await post(body); }
  catch (e) {
    if (e.kod !== 'mreza' || navigator.onLine === false) { if (e.kod !== 'mreza') pending.delete(key); throw e; }
    out = await post(body);
  }
  pending.delete(key);
  if (out.patch) apply(out.patch);
  return out;
}

/* ---------- Podaci ---------- */
const expand = t => [...t.da.map(c => ({ t: t.id, c, p: true })), ...t.ne.map(c => ({ t: t.id, c, p: false }))];
const bare = ({ id, datum, grupa, trener }) => ({ id, datum, grupa, trener });
function load(d) {
  setDb({ ...d, dolasci: d.treninzi.flatMap(expand), treninzi: d.treninzi.map(bare) });
  setUser(d.korisnik);
}
function apply(p) {
  const upsert = (list, items, same) => { for (const x of items || []) { const i = list.findIndex(y => same(x, y)); if (i < 0) list.push(x); else list[i] = x; } };
  const byId = (a, b) => a.id === b.id;
  upsert(db.clanovi, p.clanovi, byId);
  upsert(db.clanstva, p.clanstva, (a, b) => a.clan === b.clan && a.grupa === b.grupa);
  upsert(db.ispricnice, p.ispricnice, byId);
  upsert(db.registracije, p.registracije, byId);
  upsert(db.clanarine, p.clanarine, (a, b) => a.clan === b.clan);
  if (p.promjene) db.promjene.unshift(...p.promjene);
  if (p.treninzi) {
    upsert(db.treninzi, p.treninzi.map(bare), byId);
    for (const t of p.treninzi) db.dolasci = db.dolasci.filter(d => d.t !== t.id).concat(expand(t));
  }
  for (const kl of ['sluzbene', 'pomocni', 'utakmice']) if (p[kl]) upsert(db[kl], p[kl], byId);
  if (p.obrisaneUtakmice) db.utakmice = db.utakmice.filter(u => !p.obrisaneUtakmice.includes(u.id));
  if (p.korisnici) db.korisnici = p.korisnici;
  if (p.obavijesti) db.obavijesti = p.obavijesti;
  if (p.kalendar) db.kalendar = p.kalendar;
  if (p.rpGrupe) db.rpGrupe = p.rpGrupe;
  Object.assign(db.postavke, p.postavke);
  if (p.grupe) db.grupe = p.grupe;
  Object.assign(db.imena, p.imena);
  touch();
}
export async function refresh() { load(await post({ akcija: 'ucitaj', token })); }

export const api = {
  saveTraining: (t, list) => call('spremiTrening', { id: t.id || '', datum: t.datum, grupa: t.grupa, p: Object.fromEntries(list) }),
  changeStatus: (clan, grupa, status, nap) => call('promijeniStatus', { clan, grupa, status, nap }),
  addTrial: async (grupa, c, trening) => (await call('dodajProbno', { grupa, ...c, trening })).id,
  updateMember: (clan, polja) => call('urediClana', { clan, polja }),
  updateFee: d => call('urediClanarinu', d),
  linkFamily: (clanovi, obitelj) => call('poveziObitelj', { clanovi, obitelj }),
  moveMembers: (clanovi, iz, u) => call('premjesti', { clanovi, iz, u }),
  newSeason: async sezona => { await call('novaSezona', { sezona }); await refresh(); },
  saveMedical: (datum, clanovi) => call('upisiLijecnicki', { datum, clanovi }),
  // privola: traži je samo poslužitelj stariji od 30. 12. 2026.; privolu roditelj potpisuje na papiru
  register: (clan, grupa, polja) => call('posaljiRegistraciju', { clan, grupa, polja, privola: true }),
  registered: id => call('registracijaUpisana', { id }),
  requestExcuse: (datum, razlog, izbor) => call('traziIspricnicu', { datum, razlog, izbor }),
  createExcuse: async (datum, razlog, izbor, stavke) => (await call('napraviIspricnicu', { datum, razlog, izbor, stavke })).ids,
  approveExcuse: (zahtjev, razlog, stavke) => call('obradiIspricnicu', { zahtjev, status: 'Izdano', razlog, stavke }),
  rejectExcuse: zahtjev => call('obradiIspricnicu', { zahtjev, status: 'Odbijeno' }),
  fixExcuse: d => call('ispraviIspricnicu', d),
  excusePdf: async (id, samoIzrada) => {
    const o = await post({ akcija: 'pdfIspricnice', token, data: { id, samoIzrada } }, 90000);
    apply(o.patch);
    return samoIzrada ? null : { ime: o.ime, blob: new Blob([Uint8Array.from(atob(o.b64), c => c.charCodeAt(0))], { type: 'application/pdf' }) };
  },
  savePerson: (vrsta, id, polja) => call('spremiOsobu', { vrsta, id, polja }),
  saveMatch: d => call('spremiUtakmicu', d),
  deleteMatch: id => call('obrisiUtakmicu', { id }),
  saveRules: polja => call('spremiPravila', { polja }),
  saveNotifications: (kome, polja) => call('spremiObavijesti', { kome, polja }),
  saveSlot: d => call('spremiTermin', d),
  deleteSlot: id => call('obrisiTermin', { id }),
  saveSlotChange: d => call('spremiIzmjenu', d),
  saveFixture: d => call('spremiRaspored', d),
  deleteFixture: id => call('obrisiRaspored', { id }),
  addUser: u => call('dodajKorisnika', u),
  updateUser: u => call('urediKorisnika', u),
  signOutUser: async email => (await call('odjaviKorisnika', { email, t: Date.now() })).broj
};

/* ---------- Prijava ---------- */
// Cijela stranica ode na Google i vrati se s potvrdom identiteta. Bez skočnih prozora i bez tuđih
// skripti, pa jednako radi u pregledniku i s ikone na početnom zaslonu (Android i iPhone).
export function login() {
  const s = { nonce: rand(), state: rand(), hash: location.hash.slice(1), t: Date.now() };
  mem.set(K_LOGIN, s);
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: CONFIG.clientId, redirect_uri: APP_URL, response_type: 'id_token', scope: 'openid email profile',
    nonce: s.nonce, state: s.state, prompt: 'select_account', hl: 'hr'
  }));
}
// Vraća true ako je stranica otvorena povratkom s Google prijave i prijava je uspjela.
export async function finishLogin() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has('id_token') && !h.has('error')) return false;
  const s = mem.get(K_LOGIN);
  mem.del(K_LOGIN);
  history.replaceState(null, '', APP_URL + (s?.hash ? '#' + s.hash : ''));
  if (h.has('error')) throw new ServerError('prijava', h.get('error') === 'access_denied' ? 'Prijava je prekinuta.' : 'Google prijava nije uspjela. Pokušajte ponovno.');
  const idToken = h.get('id_token');
  let nonce = '';
  try { nonce = JSON.parse(atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).nonce; } catch { /* neispravan odgovor */ }
  if (!s || h.get('state') !== s.state || nonce !== s.nonce || Date.now() - s.t > 36e5) throw new ServerError('prijava', 'Prijava nije dovršena. Pokušajte ponovno.');
  const r = await post({ akcija: 'prijava', idToken });
  token = r.token;
  mem.set(K_TOKEN, token);
  load(r.db);
  return true;
}
export async function logout() {
  const t = token;
  forget();
  try { await post({ akcija: 'odjava', token: t }, 10000); } catch { /* na ovom uređaju je već odjavljen */ }
}
