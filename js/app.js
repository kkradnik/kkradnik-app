// Sučelje aplikacije KK Radnik: prikazi, obrasci i događaji.
import { LIVE } from './config.js';
import { $, STATUSI, TODAY, addDays, age, diff, esc, fmt, fmtDay, initials, iso, mem, nextWeekday, oibOk, today } from './util.js';
import { db, user, setUser, index } from './state.js';
import * as server from './server.js';
import * as demo from './demo.js';
import { podaci, tekst } from './ispricnica.js';
import { izvozClanova, izvozProbnih, izvozDolazaka } from './izvoz.js';
import { datumPolje, postaviDatum } from './datum.js';
import { DANI, danU, dvorana, ekipaTxt, jednokratan, minute, nazivTermina, pomak, ponedjeljak, redovni, sati, tjedan, trake, trenerTxt, uDvorani, uSat } from './kalendar.js';
import { PREMJESTEN, aktivno, izuzeceTxt, placa, poPravilu, redoslijed, rodbina } from './obitelj.js';

const api = LIVE ? server.api : demo.api;
const PREGLED = LIVE ? '' : ' (u pregledu se ništa ne šalje)';
const KLUB_MAIL = 'info@kkradnik.hr';
const stClass = s => 'st-' + (s || 'bez').split(' ')[0];

/* ---------- Uloge ---------- */
const ULOGE = ['Trener', 'Administrator'];
const isAdmin = () => user.uloga === 'Administrator';
const seesAll = () => isAdmin(); // pregled svih grupa; odvojeno od isAdmin() ako jednom zatreba uloga s manjim ovlastima
const myGroups = () => seesAll() ? db.grupe : db.grupe.filter(g => user.grupe.includes(g.id));
const canSeeFees = () => seesAll();
const visibleRegs = () => seesAll() ? db.registracije : db.registracije.filter(r => r.trener === user.email || user.grupe.includes(r.grupa));
const canEdit = gid => seesAll() || user.grupe.includes(gid);
const canCoach = gid => isAdmin() || (user.uloga === 'Trener' && user.grupe.includes(gid)); // treninzi, status, probna djeca
const visibleExcuses = () => seesAll() ? db.ispricnice : db.ispricnice.filter(r => r.trener === user.email || user.grupe.includes(r.grupa));

/* ---------- Izračuni ---------- */
const clan = id => index().clan.get(id);
const grupa = id => index().grupa.get(id);
const userName = email => db.imena[email] || email || 'nepoznato';
const coachOf = g => g.trener || 'Trener nije upisan';
// RP obrazac: oznake grupa za koje je sportaš prijavljen, npr. „G01, G03”
const rpIds = c => String(c.rp || '').split(/[,;\s]+/).filter(Boolean);
const rpTxt = c => rpIds(c).map(id => db.rpGrupe.find(g => g.id === id)?.kratko || id).join(', ');
const kratkoG = id => grupa(id)?.kratko || db.rpGrupe.find(g => g.id === id)?.kratko || id;
const poPrezimenu = (a, b) => (a.c.prezime + ' ' + a.c.ime).localeCompare(b.c.prezime + ' ' + b.c.ime, 'hr');
const punoIme = c => `${c.ime} ${c.prezime}`;
// Sportaši iz drugih grupa koji su na RP obrascu ove grupe. Tko je već član grupe, ovdje se ne ponavlja.
const poRpu = gid => db.clanovi.filter(c => rpIds(c).includes(gid) && !db.clanstva.some(m => m.clan === c.id && m.grupa === gid && !['Ispisan', 'Nije nastavio', PREMJESTEN].includes(m.status)))
  .map(c => ({ c, m: db.clanstva.find(m => m.clan === c.id && aktivno(m)) })).filter(x => x.m).sort(poPrezimenu);
const membersOf = gid => db.clanstva.filter(m => m.grupa === gid && m.status !== PREMJESTEN).map(m => ({ ...m, c: clan(m.clan) })).filter(m => m.c).sort((a, b) => (a.c.prezime + ' ' + a.c.ime).localeCompare(b.c.prezime + ' ' + b.c.ime, 'hr'));
const trainingsOf = gid => index().poGrupi.get(gid) || [];
const attendance = tid => index().poTreningu.get(tid) || [];
const historyOf = cid => index().poClanu.get(cid) || []; // [{ t: trening, p: prisutan }], najnoviji prvi
const presentIn = tid => attendance(tid).filter(d => d.p).length;
// Gost: bio je na treningu, a nije član te grupe. Gosti se zbrajaju zasebno i ne ulaze u postotak grupe.
const jeGost = d => Boolean(clan(d.c)) && !index().uGrupi.has(d.c + '|' + index().tren.get(d.t).grupa);
const zbrojTxt = tid => { const a = attendance(tid), cl = a.filter(d => !jeGost(d)), g = a.filter(d => d.p && jeGost(d)).length; return `${cl.filter(d => d.p).length} od ${cl.length} prisutno${g ? ` · +${g} po RP-u` : ''}`; };
const istiDan = (cid, datum, gid) => historyOf(cid).filter(d => d.p && d.t.datum === datum && d.t.grupa !== gid).map(d => kratkoG(d.t.grupa)).join(', ');
const lastPresent = cid => historyOf(cid).find(d => d.p)?.t.datum || '';
const trialTxt = n => n <= db.postavke.probni ? `${n ? n + '.' : '0'} od ${db.postavke.probni} probnih treninga` : `${n} probnih treninga (probno razdoblje: ${db.postavke.probni})`;
const trialCount = (cid, gid) => historyOf(cid).filter(d => d.p && d.t.grupa === gid).length;
const pctOf = ds => ds.length ? Math.round(100 * ds.filter(d => d.p).length / ds.length) : null;
// Postotak dolazaka gleda zadnjih mjesec dana: od istog dana prošlog mjeseca (31. 3. → 28. 2.) do danas.
const OD_MJESEC = iso(new Date(today.getFullYear(), today.getMonth() - 1, Math.min(today.getDate(), new Date(today.getFullYear(), today.getMonth(), 0).getDate())));
const rate = gid => pctOf(trainingsOf(gid).filter(t => t.datum >= OD_MJESEC).flatMap(t => attendance(t.id).filter(d => !jeGost(d))));
const memberRate = (cid, ...gids) => pctOf(historyOf(cid).filter(d => gids.includes(d.t.grupa) && d.t.datum >= OD_MJESEC));
// Izostanak se javlja tek kad grupa u aplikaciji ima treninge starije od dva tjedna.
const missing = m => {
  if (m.status !== 'Aktivan') return false;
  const ts = trainingsOf(m.grupa), lp = lastPresent(m.clan);
  return ts.length > 0 && diff(ts.at(-1).datum, TODAY) > 14 && ts.filter(t => diff(t.datum, TODAY) <= 14).length >= 2 && (!lp || diff(lp, TODAY) > 14);
};
const dogovoreno = f => f.iznos !== '' && f.iznos !== poPravilu(f.red, f.izuzece) ? f.iznos : '';
const fee = cid => db.clanarine.find(x => x.clan === cid) || { red: '', izuzece: '', iznos: '', obitelj: '' };
const braca = cid => { const o = fee(cid).obitelj; return o ? db.clanarine.filter(f => f.obitelj === o && f.clan !== cid).map(f => clan(f.clan)).filter(Boolean) : []; };
// Dok dijete nije razvrstano po obiteljima, računa se kao prvo dijete.
const iznosF = f => !placa(f.clan) ? '' : f.iznos === '' ? poPravilu(f.red || 1, f.izuzece) : f.iznos;
const iznosTxt = f => placa(f.clan) ? `${iznosF(f)} €` : 'ne obračunava se';
/* Liječnički: većina ide na zajednički pregled, pa datumi istječu zajedno. Tada se javlja jednom rečenicom, a ne po djetetu;
   crvene oznake pojavljuju se tek kad većina ima važeći pregled, za one koji su preostali. Ne ulaze u broj uz Upozorenja. */
const lijVrsta = c => !c.lij ? 'nema' : diff(TODAY, c.lij) < 0 ? 'istekao' : diff(TODAY, c.lij) <= 30 ? 'istice' : 'vazi';
function lijStanje() {
  const out = { istekao: [], istice: [], nema: [], vazi: [] }, gids = new Set(myGroups().map(g => g.id)), seen = new Set();
  for (const m of db.clanstva) {
    if (!gids.has(m.grupa) || !['Aktivan', 'Pauza'].includes(m.status) || seen.has(m.clan)) continue;
    const c = clan(m.clan);
    seen.add(m.clan); out[lijVrsta(c)].push({ m, c });
  }
  for (const k of ['istekao', 'istice', 'nema', 'vazi']) out[k].sort((a, b) => (a.c.lij || '').localeCompare(b.c.lij || '') || poPrezimenu(a, b));
  const uskoro = out.istekao.length + out.istice.length;
  return { ...out, skupno: uskoro >= 5 && uskoro > 0.25 * (uskoro + out.vazi.length), rok: out.istice.at(-1)?.c.lij || '' };
}
const djece = n => `${n} ${plural(n, 'sportašu', 'sportaša', 'sportaša')}`;
function lijTekst(s) {
  const dogovor = seesAll() ? ' Vrijeme je za dogovor s poliklinikom.' : '';
  if (s.skupno) return (s.rok ? `Većini ističe do ${fmt(s.rok)}` : 'Većini je pregled istekao.') + dogovor;
  return s.istekao.length ? `Istekao: ${djece(s.istekao.length)}` : s.istice.length ? `Uskoro ističe: ${djece(s.istice.length)}` : '';
}
// Trener samo vidi do kada pregledi vrijede; dogovor i upis radi administrator.
const lijRed = () => { const t = lijTekst(lijStanje()); return t ? row('lijecnicki', 'Liječnički pregledi', esc(t)) : ''; };
function alerts() {
  const out = { izostanci: [], probni: [] };
  const gids = new Set(myGroups().map(g => g.id));
  for (const m of db.clanstva.filter(m => gids.has(m.grupa))) {
    const c = clan(m.clan);
    if (missing(m)) {
      const lp = lastPresent(c.id);
      out.izostanci.push({ m, c, txt: lp ? `Zadnji dolazak ${fmt(lp)}` : 'Nema zabilježenog dolaska', sort: lp ? -diff(lp, TODAY) : -999 });
    }
    if (m.status === 'Probni' && !pendingReg(c.id)) { const n = trialCount(c.id, m.grupa); if (n >= db.postavke.probni) out.probni.push({ m, c, txt: `${n}. probni trening: ispuniti zahtjev za registraciju`, sort: -n }); }
  }
  for (const k in out) out[k].sort((a, b) => a.sort - b.sort);
  return out;
}
const alertCount = () => { const a = alerts(); return a.izostanci.length + a.probni.length; };
// Ispričnice grupirane po zahtjevu, najnoviji prvi
function requests(list = visibleExcuses()) {
  const m = new Map();
  for (const r of list) { if (!m.has(r.zahtjev)) m.set(r.zahtjev, []); m.get(r.zahtjev).push(r); }
  return [...m.values()].sort((a, b) => b[0].poslano.localeCompare(a[0].poslano));
}
// Administrator ju je izradio sam, bez zahtjeva trenera (napraviIspricnicu na poslužitelju)
const izravna = r => r.status === 'Izdano' && r.trener === r.obradio && r.poslano === r.obradjeno;
// Grupa u naslovu zahtjeva je trening grupa sportaša. Kad su sportaši iz različitih grupa (npr. jedan je iz mlađe grupe, a na RP-u starije), stoji grupa iz koje je zahtjev poslan.
const svojaGrupa = r => db.clanstva.some(m => m.clan === r.clan && m.grupa === r.grupa) ? r.grupa : db.clanstva.find(m => m.clan === r.clan && aktivno(m))?.grupa || r.grupa;
const naslovIsp = rs => {
  const svoje = new Set(rs.map(svojaGrupa)), gs = svoje.size === 1 ? svoje : new Set(rs.map(r => r.grupa));
  return `Ispričnica · ${fmt(rs[0].datum)} · ${[...gs].map(kratkoG).join(', ')}`;
};
const brojSp = n => `${n} ${plural(n, 'sportaš', 'sportaša', 'sportaša')}`;
const openRequests = () => requests().filter(rs => rs[0].status === 'Zatraženo');
const pendingReg = cid => db.registracije.find(r => r.clan === cid && r.status === 'Poslano');
const trials = () => { const g = new Set(myGroups().map(x => x.id)); return db.clanstva.filter(m => m.status === 'Probni' && g.has(m.grupa) && clan(m.clan)); };
// Dijete koje je aktivno u dvije grupe broji se i navodi jednom.
function aktivniClanovi() {
  const g = new Set(myGroups().map(x => x.id)), out = new Map();
  for (const m of db.clanstva) if (m.status === 'Aktivan' && g.has(m.grupa) && clan(m.clan)) { if (!out.has(m.clan)) out.set(m.clan, { c: clan(m.clan), ms: [] }); out.get(m.clan).ms.push(m); }
  return [...out.values()].sort(poPrezimenu);
}
const openRegs = () => visibleRegs().filter(r => r.status === 'Poslano');
const regRow = r => { const c = clan(r.clan); return row('registracije', esc(`Registracija: ${c.ime} ${c.prezime}`), esc(`${grupa(r.grupa).kratko} · ${userName(r.trener)} · ${fmt(r.poslano.slice(0, 10))}`), badge(r.status)); };
const letter = r => tekst(podaci(r, clan(r.clan)));
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c; // 1 dijete, 2 djeteta, 5 djece

/* ---------- Prikazi ---------- */
const view = $('#view');
const badge = s => `<span class="badge ${stClass(s)}">${esc(s || 'Bez statusa')}</span>`;
const row = (go, title, sub, right = '') => `<li><a class="row" href="#${go}"><span class="t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${right}<span class="chev" aria-hidden="true">›</span></a></li>`;
// Ista ikona kao na tabu Zahtjevi (index.html)
const IK_ISPR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/></svg>';
const back = (to, label) => `<button class="back" data-go="${to}">‹ ${esc(label)}</button>`;

function vHome() {
  const gs = myGroups();
  const ms = db.clanstva.filter(m => gs.some(g => g.id === m.grupa));
  const a = alerts(), nAl = a.izostanci.length + a.probni.length, lr = lijRed();
  const kpis = `<div class="kpis">
        <button class="kpi" data-go="aktivni"><div class="num">${aktivniClanovi().length}</div><span>aktivnih članova</span></button>
        <button class="kpi" data-go="probni"><div class="num">${trials().length}</div><span>na probnim treninzima</span></button>
        <button class="kpi${nAl ? ' alert' : ''}" data-go="upozorenja"><div class="num">${nAl}</div><span>${plural(nAl, 'upozorenje', 'upozorenja', 'upozorenja')}</span></button>
      </div>`;
  const max = Math.max(1, ...gs.map(g => ms.filter(m => m.grupa === g.id && ['Aktivan', 'Probni', 'Pauza'].includes(m.status)).length));
  const bars = gs.map(g => {
    const c = s => ms.filter(m => m.grupa === g.id && m.status === s).length;
    const A = c('Aktivan'), P = c('Probni'), Z = c('Pauza');
    return `<button class="gbar" data-go="grupa-${g.id.toLowerCase()}" aria-label="${esc(g.naziv)}: ${A} aktivnih, ${P} probnih, ${Z} na pauzi"><b>${esc(g.kratko)}</b><span class="track"><i class="s-a" style="width:${100 * A / max}%"></i><i class="s-p" style="width:${100 * P / max}%"></i><i class="s-z" style="width:${100 * Z / max}%"></i></span><em>${A + P + Z}</em></button>`;
  }).join('');
  const top = [...a.probni, ...a.izostanci].slice(0, 4);
  const open = openRequests();
  const reqRow = rs => row('ispricnica-' + rs[0].zahtjev.toLowerCase(), esc(naslovIsp(rs)), esc((seesAll() ? userName(rs[0].trener) + ' · ' : '') + brojSp(rs.length)), badge(rs[0].status));
  if (seesAll()) {
    const ch = db.promjene.slice(0, 4);
    view.innerHTML = `
      <p class="hi">Dobar dan, ${esc(user.ime.split(' ')[0])}</p>
      <h1>Pregled kluba</h1>
      ${kpis}
      ${open.length || openRegs().length ? `<h2>Zahtjevi na čekanju</h2><ul class="list">${openRegs().map(regRow).join('')}${open.map(reqRow).join('')}</ul>` : ''}
      ${kalendarHtml()}
      <h2>Treba pažnju</h2>
      ${top.length || lr ? `<ul class="list">${top.map(x => row('clan-' + x.c.id.toLowerCase(), esc(x.c.ime + ' ' + x.c.prezime), esc(grupa(x.m.grupa).kratko + ' · ' + x.txt))).join('')}${lr}</ul>` : '<p class="empty">Nema otvorenih upozorenja.</p>'}
      <h2>Grupe</h2>
      <div class="gbars">${bars}</div>
      <div class="legend"><span style="--c:var(--ink)">Aktivni</span><span style="--c:var(--or)">Probni</span><span style="--c:var(--pauza)">Pauza</span></div>
      <h2>Zadnje promjene statusa</h2>
      ${ch.length ? `<ul class="list">${ch.map(p => { const c = clan(p.clan); return row('clan-' + c.id.toLowerCase(), esc(c.ime + ' ' + c.prezime), esc(`${fmt(p.vrijeme.slice(0, 10))} · ${p.stari || 'novo'} → ${p.novi} · ${grupa(p.grupa).kratko}`)); }).join('')}</ul>` : '<p class="empty">Još nema promjena.</p>'}`;
  } else {
    const mine = requests().slice(0, 3), myRegs = visibleRegs().slice(-2).reverse();
    view.innerHTML = `
      <p class="hi">Dobar dan, ${esc(user.ime.split(' ')[0])}</p>
      <h1>Moje grupe</h1>
      ${kpis}
      <h2>Danas</h2>
      <div class="quick">${gs.map(g => { const t = trainingsOf(g.id).find(t => t.datum === TODAY); return `<button class="btn ${t ? 'ghost' : 'red'}" data-go="trening-${g.id.toLowerCase()}">${t ? `Današnji trening ${esc(g.kratko)} (${presentIn(t.id)})` : `Trening ${esc(g.kratko)}`}</button>`; }).join('')}<button class="btn ghost" data-act="newexcuse">${IK_ISPR}Zatraži ispričnicu</button></div>
      ${kalendarHtml()}
      <h2>Grupe</h2>
      <div class="gbars">${bars}</div>
      <div class="legend"><span style="--c:var(--ink)">Aktivni</span><span style="--c:var(--or)">Probni</span><span style="--c:var(--pauza)">Pauza</span></div>
      <h2>Treba pažnju</h2>
      ${top.length || lr ? `<ul class="list">${top.map(x => row('clan-' + x.c.id.toLowerCase(), esc(x.c.ime + ' ' + x.c.prezime), esc(grupa(x.m.grupa).kratko + ' · ' + x.txt))).join('')}${lr}</ul>` : '<p class="empty">Nema otvorenih upozorenja.</p>'}
      <h2>Moji zahtjevi</h2>
      ${mine.length || myRegs.length ? `<ul class="list">${myRegs.map(regRow).join('')}${mine.map(reqRow).join('')}</ul>` : '<p class="empty">Još nema zahtjeva.</p>'}`;
  }
}

/* ---------- Popisi s početne ---------- */
// Aktivni članovi i djeca na probi iz svih grupa koje korisnik vidi: trener svoje, administrator sve.
const POPISI = { aktivni: 'Aktivni članovi', probni: 'Na probnim treninzima' };
let pGrupa = 'sve';
function vPopis(v) {
  const sve = v === 'aktivni' ? aktivniClanovi() : trials().map(m => ({ c: clan(m.clan), ms: [m] }));
  const uGrupi = gid => gid === 'sve' ? sve : sve.filter(x => x.ms.some(m => m.grupa === gid));
  const gs = myGroups().filter(g => uGrupi(g.id).length);
  if (!gs.some(g => g.id === pGrupa)) pGrupa = 'sve';
  const shown = uGrupi(pGrupa), ls = lijStanje();
  const pill = (id, naziv) => `<button class="pill" data-act="pfilter" data-f="${id}" aria-pressed="${id === pGrupa}">${esc(naziv)} (${uGrupi(id).length})</button>`;
  const tablica = v === 'aktivni' && seesAll() && gMode === 'tablica';
  view.innerHTML = `<div class="vrh">${back('pocetna', 'Početna')}${v === 'aktivni' && seesAll() ? nacinPrikaza() : ''}</div><h1>${POPISI[v]}</h1>
    ${gs.length > 1 ? `<div class="chips" role="group" aria-label="Filtar po trening grupi">${pill('sve', 'Sve')}${gs.map(g => pill(g.id, g.kratko)).join('')}</div>` : ''}
    <div style="margin-top:12px">${!shown.length ? `<p class="empty">${v === 'aktivni' ? 'Nema aktivnih članova.' : 'Trenutačno nema djece na probnim treninzima.'}</p>`
      : v === 'probni' ? probniUl(shown.map(x => x.ms[0]))
      : tablica ? tableOf(shown.map(({ c, ms }) => ({ c, status: 'Aktivan', grupe: ms.map(m => m.grupa) })), COLS_AKTIVNI)
      : `<ul class="list">${shown.map(({ c, ms }) => clanRow({ ...(ms.find(missing) || ms[0]), c }, ls, ms.map(m => grupa(m.grupa).kratko).join(', '), '')).join('')}</ul>`}</div>`;
}

let gFilter = 'aktivni', search = '';
let gMode = innerWidth >= 720 ? 'tablica' : 'popis', tSort = { k: 'prezime', d: 1 };
// Stupci tablice za administratora: [ključ, naslov, vrijednost, vrsta za sortiranje]
const COLS = [
  ['prezime', 'Prezime', m => m.c.prezime], ['ime', 'Ime', m => m.c.ime], ['status', 'Status', m => m.status],
  ['dob', 'Datum rođenja', m => m.c.dob, 'd'], ['oib', 'OIB', m => m.c.oib], ['spol', 'Spol', m => m.c.spol],
  ['lij', 'Liječnički do', m => m.c.lij, 'd'], ['reg', 'Reg. iskaznica', m => m.c.reg], ['rp', 'RP za grupe', m => rpTxt(m.c)],
  ['vel', 'Veličina', m => m.c.vel], ['vis', 'Visina (cm)', m => m.c.vis, 'n'], ['tez', 'Težina (kg)', m => m.c.tez, 'n'],
  ['skola', 'Škola', m => m.c.skola], ['roditelj', 'Roditelj', m => m.c.roditelj],
  ['tel', 'Telefon', m => m.c.tel], ['email', 'E-mail roditelja', m => m.c.email], ['adresa', 'Adresa', m => m.c.adresa],
  ['mjesto', 'Mjesto', m => m.c.mjesto], ['zadnji', 'Zadnji dolazak', m => lastPresent(m.c.id), 'd'], ['pct', 'Dolasci 1 mj. (%)', m => memberRate(m.c.id, m.grupa), 'n']
];
// Popis aktivnih iz svih grupa: umjesto statusa (svi su aktivni) stoji trening grupa.
const COLS_AKTIVNI = COLS.map(c => c[0] === 'status' ? ['grupa', 'Trening grupa', m => m.grupe.map(kratkoG).join(', ')] : c[0] === 'pct' ? [c[0], c[1], m => memberRate(m.c.id, ...m.grupe), 'n'] : c);
const nacinPrikaza = () => `<div class="seg" role="group" aria-label="Način prikaza"><button data-act="mode" data-m="popis" aria-pressed="${gMode === 'popis'}">Popis</button><button data-act="mode" data-m="tablica" aria-pressed="${gMode === 'tablica'}">Tablica</button></div>`;
function tableOf(ms, cols = COLS, veza = 'clan-') {
  if (!ms.length) return '<p class="empty">Nema djece s ovim statusom.</p>';
  const ci = Math.max(0, cols.findIndex(c => c[0] === tSort.k)), col = cols[ci];
  const rows = ms.map(m => ({ m, v: cols.map(c => c[2](m) ?? '') }));
  rows.sort((a, b) => {
    const x = a.v[ci], y = b.v[ci];
    if (x === '' || x === null) return y === '' || y === null ? 0 : 1;
    if (y === '' || y === null) return -1;
    return (col[3] === 'n' ? x - y : String(x).localeCompare(String(y), 'hr')) * tSort.d;
  });
  const show = (c, v) => v === '' || v === null ? '' : c[3] === 'd' ? fmt(v) : v;
  return `<div class="tablica"><div class="scroll"><table class="data"><thead><tr>${cols.map(c => `<th${c === col ? ` aria-sort="${tSort.d > 0 ? 'ascending' : 'descending'}"` : ''}><button data-act="sort" data-k="${c[0]}">${c[1]}</button></th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr>${cols.map((c, i) => c[0] === 'prezime' || c[0] === 'ime' ? `<td class="ide"><a href="#${veza}${r.m.c.id.toLowerCase()}"${c[0] === 'ime' ? ' tabindex="-1"' : ''}>${esc(r.v[i])}</a></td>` : c[0] === 'status' ? `<td>${badge(r.v[i])}</td>` : `<td>${esc(show(c, r.v[i]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
    <p class="muted" style="font-size:14px">${ms.length} u prikazu</p>`;
}
/* Zaglavlje tablice ostaje na vrhu dok se popis pomiče prema dolje. Tablica se vodoravno pomiče u svom okviru, pa position:sticky na pravom
   zaglavlju ne vrijedi za pomicanje stranice. Zato iznad nje stoji kopija koja se pokaže čim pravo zaglavlje ode s ekrana. */
let pratiSirinu = null, zalijepi = () => {};
function pripremiTablicu() {
  pratiSirinu?.disconnect(); zalijepi = () => {};
  const okvir = $('.tablica');
  if (!okvir) return;
  const sc = okvir.querySelector('.scroll'), t = sc.querySelector('table'), glava = document.createElement('div'), kopija = t.cloneNode(false);
  kopija.append(t.tHead.cloneNode(true));
  kopija.querySelectorAll('button').forEach(b => { b.tabIndex = -1; }); // tipkovnicom i čitačem ekrana koristi se pravo zaglavlje
  glava.className = 'tablica-glava'; glava.setAttribute('aria-hidden', 'true'); glava.append(kopija); okvir.prepend(glava);
  const poravnaj = () => { glava.scrollLeft = sc.scrollLeft; };
  const sirine = () => {
    const c = kopija.tHead.rows[0].cells;
    kopija.style.width = `${t.getBoundingClientRect().width}px`;
    [...t.tHead.rows[0].cells].map(x => x.getBoundingClientRect().width).forEach((w, i) => { c[i].style.width = `${w}px`; });
    poravnaj();
  };
  zalijepi = () => { glava.classList.toggle('stoji', okvir.getBoundingClientRect().top < $('#main').getBoundingClientRect().top); };
  sc.addEventListener('scroll', poravnaj, { passive: true });
  pratiSirinu = new ResizeObserver(sirine); pratiSirinu.observe(t);
  sirine(); zalijepi();
}
function vGroups() {
  if (isAdmin() && gTip === 'sluzbene') return vOsobe();
  const gs = myGroups();
  const q = search.trim().toLowerCase();
  const hits = q ? db.clanstva.filter(m => m.status !== PREMJESTEN && gs.some(g => g.id === m.grupa)).map(m => ({ m, c: clan(m.clan) })).filter(x => (x.c.ime + ' ' + x.c.prezime).toLowerCase().includes(q)) : [];
  view.innerHTML = `
    ${isAdmin() ? naslovGrupa() : '<h1>Moje grupe</h1>'}
    <div class="search"><label for="trazi">Traži dijete</label><input id="trazi" type="search" placeholder="Ime ili prezime" value="${esc(search)}" autocomplete="off"></div>
    <div id="hits">${q ? (hits.length ? `<ul class="list">${hits.map(x => row('clan-' + x.c.id.toLowerCase(), esc(x.c.ime + ' ' + x.c.prezime), esc(grupa(x.m.grupa).naziv), badge(x.m.status))).join('')}</ul>` : '<p class="empty">Nema rezultata.</p>') : ''}</div>
    <ul class="list" style="margin-top:14px">${gs.map(g => {
      const br = s => db.clanstva.filter(m => m.grupa === g.id && m.status === s).length, n = br('Aktivan'), np = br('Probni');
      const r = rate(g.id);
      return row('grupa-' + g.id.toLowerCase(), esc(g.naziv), esc([coachOf(g), np ? `${np} ${plural(np, 'probno', 'probna', 'probnih')}` : ''].filter(Boolean).join(' · ')), `<span class="muted" style="text-align:right;font-size:14px"><b class="num" style="font-size:24px;color:var(--ink)">${n}</b><br>${r === null ? '' : r + '% dolazaka'}</span>`);
    }).join('')}</ul>
    <p class="muted" style="font-size:14px">Broj uz grupu su aktivni članovi. Postotak dolazaka gleda zadnjih mjesec dana.</p>
    ${seesAll() ? `<h2>Izvoz</h2><div class="btns"><button class="btn ghost" data-act="izvoz" data-v="svi">Svi sportaši u Excel</button><button class="btn ghost" data-act="izvoz" data-v="probni">Probna djeca u Excel</button></div>
    <p class="muted" style="font-size:14px;margin:8px 0 0">Datoteke sadrže OIB-e i kontakte. Ne dijelite ih izvan kluba i obrišite ih kad više ne trebaju.</p>` : ''}`;
}

// Redak djeteta. Ispod imena stoje samo obavijesti (broj probnih treninga, liječnički, izostajanje); bez njih ostaje prazan red.
// ispred: npr. „M11” u popisu iz više grupa
function clanRow(m, ls, ispred = '', desno = badge(m.status)) {
  const c = m.c, warn = [], lv = ['Aktivan', 'Pauza'].includes(m.status) ? lijVrsta(c) : '';
  if (lv === 'istekao' && !ls.skupno) warn.push('liječnički istekao');
  if (missing(m)) warn.push('2+ tjedna bez dolaska');
  const tiho = lv === 'istekao' && ls.skupno ? 'liječnički istekao' : lv === 'istice' && !ls.skupno ? `liječnički do ${fmtDay(c.lij).slice(4)}` : '';
  const sub = [ispred, m.status === 'Probni' && trialTxt(trialCount(c.id, m.grupa)), tiho].filter(Boolean).map(esc);
  if (warn.length) sub.push(`<span class="flag">${esc(warn.join(', '))}</span>`);
  return row('clan-' + c.id.toLowerCase(), esc(c.ime + ' ' + c.prezime), sub.join(' · ') || '&nbsp;', desno);
}
function vGroup(gid) {
  const g = grupa(gid);
  if (!g || !myGroups().includes(g)) return vNotFound();
  const ms = membersOf(gid);
  const F = { aktivni: m => m.status === 'Aktivan', probni: m => m.status === 'Probni', pauza: m => m.status === 'Pauza', ispisani: m => ['Ispisan', 'Nije nastavio'].includes(m.status), bez: m => !m.status, svi: () => true };
  const L = { aktivni: 'Aktivni', probni: 'Probni', pauza: 'Pauza', ispisani: 'Ispisani', bez: 'Bez statusa', svi: 'Svi' };
  if (!ms.some(F.bez)) { delete F.bez; if (gFilter === 'bez') gFilter = 'aktivni'; }
  const gosti = poRpu(gid), rp = gFilter === 'rp' && gosti.length > 0, f = F[gFilter] ? gFilter : 'aktivni';
  const shown = ms.filter(F[f]), ls = lijStanje();
  const ts = trainingsOf(gid);
  const r = rate(gid);
  view.innerHTML = `
    ${back(seesAll() ? 'grupe' : 'pocetna', seesAll() ? 'Grupe' : 'Početna')}
    <h1>${esc(g.naziv)}</h1>
    <p class="meta">${esc(coachOf(g))}${r === null ? '' : ` · ${r}% dolazaka u zadnjih mjesec dana`}</p>
    ${ms.some(m => !m.status) ? `<div class="banner"><span><b>${ms.filter(m => !m.status).length} djece bez statusa</b><br><span class="muted" style="font-size:14px">U starom Excelu bili su ispod popisa. Otvorite karticu i odaberite status.</span></span><button class="btn sm" data-act="filter" data-f="bez">Prikaži</button></div>` : ''}
    <div class="btns">${canCoach(gid) ? `<button class="btn red" data-go="trening-${gid.toLowerCase()}">${ts[0]?.datum === TODAY ? 'Današnji trening' : 'Novi trening'}</button><button class="btn ghost" data-act="trial" data-g="${gid}">Upiši dijete na probi</button>` : ''}<button class="btn zuti" data-go="treninzi-${gid.toLowerCase()}">Popis treninga${ts.length ? ` (${ts.length})` : ''}</button></div>
    ${seesAll() ? `<div class="seg-red">${nacinPrikaza()}<button class="btn ghost" data-act="izvoz" data-v="${gid}">Izvezi u Excel</button></div>` : ''}
    <div class="chips" role="group" aria-label="Filtar statusa">${Object.keys(F).map(k => `<button class="pill" data-act="filter" data-f="${k}" aria-pressed="${!rp && k === f}">${L[k]} (${ms.filter(F[k]).length})</button>${k === 'probni' && gosti.length ? `<button class="pill" data-act="filter" data-f="rp" aria-pressed="${rp}">Po RP-u (${gosti.length})</button>` : ''}`).join('')}</div>
    ${rp ? `<p class="muted" style="font-size:14px;margin:8px 0 0">Sportaši iz drugih grupa koji su na RP obrascu ove grupe. Mogu na trening i ispričnicu, a broje se u svojoj grupi.</p>
    <ul class="list">${gosti.map(({ c, m }) => row('clan-' + c.id.toLowerCase(), esc(punoIme(c)), esc(`član grupe ${kratkoG(m.grupa)}`), '<span class="badge st-RP">RP</span>')).join('')}</ul>`
    : seesAll() && gMode === 'tablica' ? tableOf(shown) : shown.length ? `<ul class="list">${shown.map(m => clanRow(m, ls)).join('')}</ul>` : '<p class="empty">Nema djece s ovim statusom.</p>'}`;
}
const MJ = ['Siječanj', 'Veljača', 'Ožujak', 'Travanj', 'Svibanj', 'Lipanj', 'Srpanj', 'Kolovoz', 'Rujan', 'Listopad', 'Studeni', 'Prosinac'];
const mjNaziv = k => `${MJ[+k.slice(5) - 1]} ${k.slice(0, 4)}.`;
const poMjesecima = list => { const m = new Map(); for (const x of list) { const k = x.datum.slice(0, 7); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
function vTrainings(gid) {
  const g = grupa(gid);
  if (!g || !myGroups().includes(g)) return vNotFound();
  const mj = poMjesecima(trainingsOf(gid));
  view.innerHTML = `${back('grupa-' + gid.toLowerCase(), g.kratko)}<h1>Popis treninga</h1><p class="meta">${esc(g.naziv)}</p>
    ${seesAll() && mj.size ? `<div class="btns"><button class="btn ghost" data-act="izvoztr" data-g="${gid}">Izvezi dolaske u Excel</button></div>` : ''}
    ${mj.size ? [...mj].map(([k, ts]) => `<h2>${mjNaziv(k)} <span class="muted" style="font-size:20px">${ts.length}</span></h2><ul class="list">${ts.map(t => row('trening-' + t.id.toLowerCase(), esc(fmtDay(t.datum)), esc(zbrojTxt(t.id)))).join('')}</ul>`).join('') : '<p class="empty">Još nema treninga.</p>'}`;
}

const fl = (k, v, raw) => `<div><dt>${k}</dt><dd>${raw ? v : esc(v || '—')}</dd></div>`;
const telVeza = t => t ? `<a href="tel:${esc(t.replace(/\s/g, ''))}">${esc(t)}</a>` : '—';
function vMember(cid) {
  const c = clan(cid);
  const ms = c ? db.clanstva.filter(m => m.clan === cid && m.status !== PREMJESTEN && myGroups().some(g => g.id === m.grupa)) : [];
  const rpMoje = c && !ms.length ? myGroups().filter(g => poRpu(g.id).some(x => x.c === c)) : []; // sportaš iz tuđe grupe, vidljiv zbog RP-a
  if (!c || (!ms.length && !rpMoje.length)) return vNotFound();
  const clGrupa = rpMoje.length ? db.clanstva.find(m => m.clan === cid && aktivno(m)) : null, f = { ...fee(cid), clan: cid }, br = canSeeFees() ? braca(cid) : [], ls = lijStanje();
  // Postotak vrijedi samo za vlastitu grupu; treninzi s drugim grupama navode se zasebno.
  const sve = historyOf(cid), uSvojoj = d => ms.some(m => m.grupa === d.t.grupa), mine = sve.filter(uSvojoj), drugi = sve.filter(d => d.p && !uSvojoj(d) && !index().uGrupi.has(cid + '|' + d.t.grupa)), last = mine.slice(0, 12).reverse();
  const pct = pctOf(mine.filter(d => d.t.datum >= OD_MJESEC));
  const lijTxt = { nema: 'Nije upisan', istekao: `<span class="${ls.skupno ? '' : 'flag'}">${fmt(c.lij)} (istekao)</span>`, istice: `${fmt(c.lij)} (uskoro ističe)`, vazi: fmt(c.lij) }[lijVrsta(c)];
  const hist = db.promjene.filter(p => p.clan === cid);
  const exc = visibleExcuses().filter(r => r.clan === cid).sort((a, b) => b.datum.localeCompare(a.datum)), zaIsp = isAdmin() && ms.find(m => !['Ispisan', 'Nije nastavio'].includes(m.status));
  view.innerHTML = `
    ${clanOd ? back(clanOd, POPISI[clanOd]) : back('grupa-' + (ms[0]?.grupa || rpMoje[0].id).toLowerCase(), kratkoG(ms[0]?.grupa || rpMoje[0].id))}
    <h1>${esc(c.ime)} ${esc(c.prezime)}</h1>
    ${rpMoje.length ? `<div class="banner"><span><b>Član grupe ${esc(kratkoG(clGrupa.grupa))}, na RP obrascu za ${esc(rpMoje.map(g => g.kratko).join(', '))}</b><br><span class="muted" style="font-size:14px">Možete ga označiti na treningu i zatražiti ispričnicu. Podatke i status mijenja trener njegove grupe.</span></span></div>` : ''}
    ${ms.length && canEdit(ms[0].grupa) ? `<div class="btns" style="margin-top:10px"><button class="btn ghost sm" data-go="uredi-${cid.toLowerCase()}">Uredi podatke</button></div>` : ''}
    ${ms.filter(m => m.status === 'Probni').map(m => { const r = pendingReg(cid); return r
      ? `<div class="banner"><span><b>Zahtjev za registraciju poslan</b><br><span class="muted" style="font-size:14px">${esc(fmt(r.poslano.slice(0, 10)))} · čeka upis u Som Sport</span></span></div>`
      : !canCoach(m.grupa) ? '' : `<div class="banner"><span><b>${trialTxt(trialCount(cid, m.grupa))}</b><br><span class="muted" style="font-size:14px">Kad dijete nastavlja trenirati, ispunite zahtjev za registraciju.</span></span><button class="btn red sm" data-go="registracija-${cid.toLowerCase()}">Ispuni registraciju</button></div>`; }).join('')}
    <div class="sec" style="margin-top:14px">${ms.map(m => `<div class="memb"><span><b>${esc(grupa(m.grupa).naziv)}</b><br><span class="muted" style="font-size:14px">${m.od ? `od ${esc(fmt(m.od))}` : 'datum početka nije upisan'}${m.status === 'Probni' ? ` · ${trialTxt(trialCount(cid, m.grupa))}` : ''}</span></span><span style="display:flex;gap:10px;align-items:center">${badge(m.status)}${canCoach(m.grupa) ? `<button class="btn ghost sm" data-act="status" data-c="${cid}" data-g="${m.grupa}">Promijeni</button>` : ''}</span></div>${isAdmin() && !['Ispisan', 'Nije nastavio'].includes(m.status) ? `<div class="btns" style="margin:12px 0"><button class="btn ghost sm" data-act="move" data-c="${cid}" data-g="${m.grupa}">Promijeni trening grupu</button></div>` : ''}`).join('')}</div>
    <div class="sec"><h2>Dolasci</h2>
      ${rpMoje.length ? '' : `<p class="muted" style="margin:0">${pct === null ? 'Nema treninga u zadnjih mjesec dana.' : `${pct}% u zadnjih mjesec dana · zadnjih ${last.length} treninga:`}</p>
      <div class="dots"${last.length ? ` role="img" aria-label="Prisutan na ${last.filter(d => d.p).length} od zadnjih ${last.length} treninga"` : ''}>${last.map(d => `<i class="${d.p ? 'y' : ''}" title="${esc(fmtDay(d.t.datum))}: ${d.p ? 'prisutan' : 'odsutan'}"></i>`).join('')}</div>`}
      ${drugi.length ? `<p style="margin:10px 0 0">S drugim grupama: ${drugi.length} ${plural(drugi.length, 'trening', 'treninga', 'treninga')}<br><span class="muted" style="font-size:14px">${esc(drugi.slice(0, 6).map(d => `${fmtDay(d.t.datum)} ${kratkoG(d.t.grupa)}`).join(' · '))}</span></p>` : rpMoje.length ? '<p class="muted" style="margin:0">Još nije bio na treningu ove grupe.</p>' : ''}</div>
    <div class="sec"><h2>Roditelj</h2><dl class="fields">${fl('Ime', c.roditelj)}${fl('Telefon', telVeza(c.tel), true)}${fl('Email', c.email)}${c.k2ime || c.k2tel ? fl('Drugi kontakt', [c.k2ime, c.k2tel, c.k2email].filter(Boolean).join(' · ')) : ''}</dl></div>
    <div class="sec"><h2>Zdravlje</h2><dl class="fields">${fl('Liječnički vrijedi do', lijTxt, true)}${fl('Visina', c.vis ? c.vis + ' cm' : '')}${fl('Težina', c.tez ? c.tez + ' kg' : '')}${fl('Veličina dresa', c.vel)}</dl></div>
    <div class="sec"><h2>Osobni podaci</h2><dl class="fields">${fl('Datum rođenja', c.dob && fmt(c.dob))}${fl('OIB', c.oib)}${fl('Spol', c.spol)}${fl('Mjesto rođenja', [c.gradRod, c.drzavaRod].filter(Boolean).join(', '))}${fl('Adresa prebivališta', [c.adresa, c.mjesto].filter(Boolean).join(', '))}</dl></div>
    <div class="sec"><h2>Škola i klub</h2><dl class="fields">${fl('Škola', c.skola)}${fl('Registracijska iskaznica', c.reg)}${fl(`RP obrazac ${db.postavke.sezona}`, rpTxt(c))}${c.nap ? fl('Napomena', c.nap) : ''}</dl></div>
    ${exc.length || zaIsp ? `<div class="sec"><h2>Ispričnice</h2>${exc.length ? `<ul class="list">${exc.map(r => row('ispricnica-' + r.zahtjev.toLowerCase(), esc(`${fmt(r.datum)} · ${r.razlog}`), esc(izravna(r) ? `izradio administrator ${userName(r.obradio)}` : `zatražio ${userName(r.trener)}`), badge(r.status))).join('')}</ul>` : '<p class="muted" style="margin:0">Još nema ispričnica.</p>'}
      ${zaIsp ? `<div class="btns"><button class="btn ghost sm" data-act="makeexcuse" data-c="${cid}" data-g="${zaIsp.grupa}">${IK_ISPR}Napravi ispričnicu</button></div>` : ''}</div>` : ''}
    ${canSeeFees() ? `<div class="sec"><h2>Članarina</h2><dl class="fields">${fl('Mjesečno', iznosTxt(f)[0].toUpperCase() + iznosTxt(f).slice(1))}${fl('Dijete u obitelji', br.length ? (f.red ? `${f.red}. od ${br.filter(x => placa(x.id)).length + 1} aktivnih` : 'Ne računa se dok nije aktivno') : f.red ? 'Nema braće ni sestara u klubu' : 'Nije razvrstano')}${fl('Razlog izuzeća', izuzeceTxt(f.izuzece))}${dogovoreno(f) === '' ? '' : fl('Način obračuna', 'Dogovoreni iznos')}</dl>
      ${br.length ? `<ul class="ili crte">${br.map(x => `<li><span class="t"><a href="#clan-${x.id.toLowerCase()}">${esc(punoIme(x))}</a><small>${esc([db.clanstva.filter(m => m.clan === x.id && m.status !== PREMJESTEN).map(m => kratkoG(m.grupa)).join(', '), x.dob && x.dob.slice(0, 4) + '.', iznosTxt({ ...fee(x.id), clan: x.id })].filter(Boolean).join(' · '))}</small></span></li>`).join('')}</ul>` : ''}
      ${isAdmin() ? `<div class="btns"><button class="btn ghost sm" data-act="fee" data-c="${cid}">Uredi članarinu i obitelj</button></div>` : ''}<p class="muted" style="font-size:14px">Vide samo administratori.</p></div>` : ''}
    <div class="sec"><h2>Povijest statusa</h2>${hist.length ? `<ul class="list">${hist.map(p => `<li class="row" style="min-height:0"><span class="t"><b>${esc(p.stari || 'novo')} → ${esc(p.novi)}</b><small>${esc(fmt(p.vrijeme.slice(0, 10)))} · ${esc(userName(p.tko))}${p.nap ? ' · ' + esc(p.nap) : ''}</small></span></li>`).join('')}</ul>` : '<p class="empty">Bez promjena od uvoza podataka.</p>'}</div>`;
}

const attOpis = (id, small, gid) => { const jos = tmp.datum && istiDan(id, tmp.datum, gid); return [small, jos && `isti dan i na treningu ${jos}`].filter(Boolean).join(' · '); };
let izKal = ''; // dan termina iz kalendara s kojeg je otvoren upis dolazaka; natrag i spremanje vode na isti tjedan
let tmp = null; // stanje otvorenog treninga: p = članovi grupe, g = gosti po RP-u
const brojac = () => { const n = Object.values(tmp.p).filter(Boolean).length, g = Object.values(tmp.g).filter(Boolean).length; return `${n} / ${Object.keys(tmp.p).length}${g ? ` +${g}` : ''}`; };
const K_SKICA = 'kkr_trening';
const skica = () => { if (tmp) { tmp.dirty = true; mem.set(K_SKICA, { key: tmp.key, datum: tmp.datum, p: tmp.p, g: tmp.g, dan: TODAY, tko: user.email }); } };
function vTraining(key) {
  let t, g;
  if (key.startsWith('g')) { // g02 = danas, g02-2027-01-04 = termin iz kalendara
    const [, gid, dan] = key.match(/^([^-]+)-?(\d{4}-\d\d-\d\d)?$/) || [], datum = dan && dan < TODAY ? dan : TODAY;
    g = grupa(gid?.toUpperCase());
    t = trainingsOf(g?.id).find(x => x.datum === datum) || { id: '', datum, grupa: g?.id, trener: user.email };
  } else { t = index().tren.get(key.toUpperCase()); g = t && grupa(t.grupa); }
  if (!g || !myGroups().includes(g)) return vNotFound();
  const mogu = canCoach(g.id);
  const ms = membersOf(g.id).filter(m => ['Aktivan', 'Probni'].includes(m.status) || (t.id && attendance(t.id).some(d => d.c === m.clan)));
  const pres = new Map(t.id ? attendance(t.id).map(d => [d.c, d.p]) : []), clanSet = new Set(ms.map(m => m.clan));
  // Gosti: na RP-u ove grupe ili već zabilježeni na ovom treningu
  const gosti = poRpu(g.id).filter(x => !clanSet.has(x.c.id)).concat([...pres.keys()].filter(id => pres.get(id) && clan(id) && !clanSet.has(id) && !index().uGrupi.has(id + '|' + g.id) && !poRpu(g.id).some(x => x.c.id === id)).map(id => ({ c: clan(id), m: db.clanstva.find(m => m.clan === id) })));
  const bivsi = [...pres.keys()].filter(id => !clanSet.has(id) && !gosti.some(x => x.c.id === id)).length;
  if (!tmp || tmp.key !== key) {
    tmp = { key, datum: t.datum, p: Object.fromEntries(ms.map(m => [m.clan, pres.get(m.clan) ?? false])), g: Object.fromEntries(gosti.map(x => [x.c.id, pres.get(x.c.id) ?? false])) };
    const sk = mem.get(K_SKICA); // nespremljeno označavanje, npr. ako je mobitel zatvorio aplikaciju
    if (mogu && sk?.key === key && sk.dan === TODAY && sk.tko === user.email) { tmp.datum = sk.datum; tmp.p = { ...tmp.p, ...Object.fromEntries(Object.entries(sk.p).filter(([c]) => c in tmp.p)) }; tmp.g = { ...tmp.g, ...Object.fromEntries(Object.entries(sk.g || {}).filter(([c]) => c in tmp.g)) }; tmp.vraceno = true; }
  }
  const osoba = (id, c, small) => { const t2 = attOpis(id, small, g.id);
    return `<button class="att" data-act="toggle" data-c="${id}" aria-pressed="${!!(tmp.p[id] ?? tmp.g[id])}"${mogu ? '' : ' disabled'}><span class="tick" aria-hidden="true"></span><span class="t"><b>${esc(punoIme(c))}</b><small data-s="${esc(small)}"${t2 ? '' : ' hidden'}>${esc(t2)}</small></span></button>`; };
  view.innerHTML = `
    ${izKal ? back('kalendar-' + izKal, 'Raspored') : t.id && key.startsWith('t') ? back('treninzi-' + g.id.toLowerCase(), 'Popis treninga') : back('grupa-' + g.id.toLowerCase(), g.naziv)}
    <h1>${t.id ? 'Trening' : 'Novi trening'}</h1>
    ${izKal || (t.id && key.startsWith('t')) ? `<p class="meta">${esc(g.naziv)}</p>` : ''}
    ${tmp.vraceno ? '<div class="banner"><span>Vraćeno je vaše zadnje označavanje koje nije bilo spremljeno.</span></div>' : ''}
    <label for="trening-datum-t">Datum</label>${datumPolje('trening-datum', tmp.datum, { max: TODAY, dis: !mogu })}
    ${mogu ? `<div class="btns" style="margin-top:12px"><button class="btn da" data-act="allin">Označi sve</button><button class="btn ne" data-act="allout">Odznači sve</button><button class="btn ghost" data-act="trial" data-g="${g.id}" data-from="trening">Upiši dijete na probi</button></div>` : ''}
    <div style="margin-top:8px">${ms.map(m => osoba(m.clan, m.c, m.status === 'Probni' ? `Probni · ${trialCount(m.clan, g.id)}. od ${db.postavke.probni}` : '')).join('')}</div>
    ${gosti.length ? `<details class="gosti" open><summary>Po RP-u iz drugih grupa (${gosti.length})</summary><p class="muted" style="font-size:14px;margin:4px 0">Označite samo tko je došao. Tko nije označen, ne vodi se kao odsutan.</p>${gosti.map(x => osoba(x.c.id, x.c, x.m ? `član grupe ${kratkoG(x.m.grupa)}` : '')).join('')}</details>` : ''}
    ${bivsi ? `<p class="muted" style="font-size:14px">Na ovom treningu upisano je još ${bivsi} djece koja više nisu u grupi.</p>` : ''}
    <div class="bar-save"><span class="num" id="cnt">${brojac()}</span>${mogu ? `<button class="btn red" data-act="savetr" data-t="${esc(t.id)}" data-g="${g.id}">Spremi dolaske</button>` : ''}</div>`;
}

let eFilter = '', eGrupa = '', eTrazi = '';
const pdfBtn = (r, cls = 'ghost') => `<button class="btn ${cls} sm" data-act="pdf" data-i="${r.id}" aria-label="PDF ispričnice: ${esc(clan(r.clan).ime + ' ' + clan(r.clan).prezime)}">PDF</button>`;
function excuseCard(rs, sam) {
  const r0 = rs[0], ceka = r0.status === 'Zatraženo', izdano = r0.status === 'Izdano';
  const li = rs.map(r => { const c = clan(r.clan), p = podaci(r, c);
    return `<li><span class="t"><a href="#clan-${c.id.toLowerCase()}">${esc(c.ime)} ${esc(c.prezime)}</a>${isAdmin() && ceka ? `<small>${p.rod === 'Ž' ? 'učenici' : 'učeniku'} ${esc(p.komu)}</small>` : ''}</span>${izdano ? pdfBtn(r) + (isAdmin() ? `<button class="btn ghost sm" data-act="fixexcuse" data-z="${r.zahtjev}" data-i="${r.id}">Ispravi</button>` : '') : ''}</li>`; }).join('');
  const naslov = `Sportaši (${rs.length})`;
  return `<div class="req">
      <div class="req-h"><b>${esc(naslovIsp(rs))}</b>${badge(r0.status)}</div>
      <p class="muted" style="margin:4px 0 0">${esc(izravna(r0) ? `Izradio administrator ${userName(r0.obradio)} · ${brojSp(rs.length)} · ${fmt(r0.obradjeno.slice(0, 10))}` : `${userName(r0.trener)} · ${brojSp(rs.length)} · poslano ${fmt(r0.poslano.slice(0, 10))}${r0.obradio ? ` · ${r0.status.toLowerCase()} ${fmt(r0.obradjeno.slice(0, 10))}` : ''}`)}</p>
      <p style="margin:6px 0 0">Izostanak zbog: ${esc(r0.razlog)}</p>
      ${rs.length > 6 && !sam ? `<details><summary>${naslov}</summary><ul class="ili">${li}</ul></details>` : `<ul class="ili">${li}</ul>`}
      ${isAdmin() && ceka ? `<details${sam ? ' open' : ''}><summary>Tekst na ispričnici</summary>${rs.map(r => `<div class="letter">${esc(letter(r))}</div>`).join('')}</details>
      <div class="btns"><button class="btn red" data-act="approve" data-z="${r0.zahtjev}">Odobri i izradi PDF</button><button class="btn ghost" data-act="fixexcuse" data-z="${r0.zahtjev}">Ispravi tekst</button><button class="btn ghost" data-act="reject" data-z="${r0.zahtjev}">Odbij</button></div>` : ''}
    </div>`;
}
// Popis svih izdanih ispričnica, jedan redak po sportašu (administrator)
function issuedHtml() {
  const sve = visibleExcuses().filter(r => r.status === 'Izdano').sort((a, b) => b.datum.localeCompare(a.datum) || b.id.localeCompare(a.id));
  const q = eTrazi.trim().toLowerCase();
  const rs = sve.filter(r => (!eGrupa || r.grupa === eGrupa) && (!q || (clan(r.clan).ime + ' ' + clan(r.clan).prezime).toLowerCase().includes(q)));
  const ime = r => { const c = clan(r.clan); return `<a href="#clan-${c.id.toLowerCase()}">${esc(c.ime)} ${esc(c.prezime)}</a>`; };
  const gumbi = r => pdfBtn(r) + (isAdmin() ? ` <button class="btn ghost sm" data-act="fixexcuse" data-z="${r.zahtjev}" data-i="${r.id}">Ispravi</button>` : '');
  return `<div class="form" style="margin-top:6px"><div><label for="isp-grupa">Trening grupa</label><select id="isp-grupa"><option value="">Sve grupe</option>${db.grupe.map(g => `<option value="${g.id}"${g.id === eGrupa ? ' selected' : ''}>${esc(g.naziv)}</option>`).join('')}</select></div>
      <div><label for="isp-trazi">Traži sportaša</label><input id="isp-trazi" type="search" placeholder="Ime ili prezime" value="${esc(eTrazi)}" autocomplete="off"></div></div>
    <p class="muted" style="font-size:14px">${rs.length} ${plural(rs.length, 'ispričnica', 'ispričnice', 'ispričnica')} u prikazu.${db.mapaPdf ? ` <a href="${esc(db.mapaPdf)}" target="_blank" rel="noopener" style="color:var(--ink);font-weight:600">Otvori mapu na Google Driveu</a>` : ' Svi PDF-ovi spremaju se i u mapu Ispričnice na Google Driveu.'}</p>
    ${!rs.length ? '<p class="empty">Nema izdanih ispričnica za ovaj odabir.</p>' : innerWidth >= 720
      ? `<div class="scroll"><table class="data isp"><thead><tr>${['Sportaš', 'Datum izostanka', 'Grupa', 'Izostanak zbog', 'Zatražio', 'Izdano', 'Ispričnica'].map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rs.map(r => `<tr><td>${ime(r)}</td><td>${fmt(r.datum)}</td><td>${esc(grupa(r.grupa).kratko)}</td><td class="dugo">${esc(r.razlog)}</td><td>${izravna(r) ? 'bez zahtjeva' : esc(userName(r.trener))}</td><td>${fmt(r.obradjeno.slice(0, 10))}</td><td>${gumbi(r)}</td></tr>`).join('')}</tbody></table></div>`
      : `<ul class="ili crte">${rs.map(r => `<li><span class="t">${ime(r)}<small>${esc(`${fmt(r.datum)} · ${grupa(r.grupa).kratko} · zbog ${r.razlog}`)}</small></span>${gumbi(r)}</li>`).join('')}</ul>`}`;
}
function excusesHtml() {
  const all = requests();
  const F = { otvoreno: rs => rs[0].status === 'Zatraženo', izdano: rs => rs[0].status === 'Izdano', odbijeno: rs => rs[0].status === 'Odbijeno' };
  const L = { otvoreno: 'Na čekanju', izdano: seesAll() ? 'Popis izdanih' : 'Odobrene', odbijeno: 'Odbijene' };
  const f = eFilter || (all.some(F.otvoreno) ? 'otvoreno' : 'izdano');
  const broj = k => k === 'izdano' && seesAll() ? visibleExcuses().filter(r => r.status === 'Izdano').length : all.filter(F[k]).length;
  const shown = all.filter(F[f]);
  return `${seesAll() ? '' : '<p class="meta">Zatražite ispričnicu za školu. Kad je administrator odobri, ovdje preuzimate PDF i šaljete ga roditelju.</p>'}
    <div class="btns">${isAdmin() ? `<button class="btn red" data-act="makeexcuse">${IK_ISPR}Napravi ispričnicu</button>` : `<button class="btn red" data-act="newexcuse">${IK_ISPR}Zatraži ispričnicu</button>`}</div>
    <div class="chips" role="group" aria-label="Filtar ispričnica">${Object.keys(F).map(k => `<button class="pill" data-act="efilter" data-f="${k}" aria-pressed="${k === f}">${L[k]} (${broj(k)})</button>`).join('')}</div>
    ${f === 'izdano' && seesAll() ? issuedHtml() : shown.length ? shown.map(rs => excuseCard(rs)).join('') : '<p class="empty">Nema zahtjeva.</p>'}`;
}
function vExcuse(zid) {
  const rs = requests().find(x => x[0].zahtjev === zid);
  if (!rs) return vNotFound();
  view.innerHTML = `${back('ispricnice', 'Ispričnice')}<h1>${izravna(rs[0]) ? 'Ispričnica' : 'Zahtjev za ispričnicu'}</h1>${excuseCard(rs, true)}`;
}

/* ---------- Službene osobe, zapisnik i statistika (samo administrator) ---------- */
// db.sluzbene, db.pomocni (zapisničari i statističari) i db.utakmice šalje poslužitelj od 1. 1. 2027.; na starijem ih nema.
let gTip = 'sportasi', oFilter = 'svi', ut = null; // ut: utakmica otvorena za upis
const FUNKCIJE = ['Zapisničar', 'Statističar', 'Zapisničar i statističar'];
const imaSluzbeno = () => Array.isArray(db.pomocni);
const osoba = id => [...db.pomocni, ...db.sluzbene].find(o => o.id === id);
const naPopisu = o => o.aktivan !== 'NE', jeZap = o => /zapisničar/i.test(o.fun), jeStat = o => /statističar/i.test(o.fun);
const poImenu = (a, b) => poPrezimenu({ c: a }, { c: b });
const najnovije = (a, b) => b.datum.localeCompare(a.datum) || b.id.localeCompare(a.id);
const eur = n => `${n.toLocaleString('hr-HR')}\u00a0€`;
const brojUt = n => `${n} ${plural(n, 'utakmica', 'utakmice', 'utakmica')}`;
const imaStat = naziv => Boolean(db.natjecanja.find(n => n.naziv === naziv)?.stat);
// u.broj: kod MDK turnira broj utakmica po zapisničaru; gdje ga nema, osoba je radila jednu.
const imaVise = naziv => Boolean(db.natjecanja.find(n => n.naziv === naziv)?.vise);
const kom = (u, id) => u.broj?.[id] || u.zadano || 1; // zadano: samo u obrascu, broj utakmica turnira iz kalendara
const zbrojKom = (u, ids = u.zap) => ids.reduce((n, id) => n + kom(u, id), 0);
const cijena = u => zbrojKom(u) * u.nakZ + u.stat.length * u.nakS;
// Zapis uz domaću utakmicu iz kalendara može biti i unaprijed; u naknade i broj utakmica ulazi tek na dan utakmice.
const odigrana = u => u.datum <= TODAY;
const izKalendara = rid => db.kalendar?.turniri && db.kalendar.raspored.find(x => x.id === rid && x.domaca);
const zapisZa = rid => rid && imaSluzbeno() && db.utakmice.find(z => z.raspored === rid);
const turnirIme = u => !u.turnir || /turnir/i.test(u.protivnik) ? u.protivnik : ['Turnir', u.protivnik].filter(Boolean).join(' ');
// Zbroj sezone
function obracun(o) {
  const sve = db.utakmice.filter(odigrana), z = sve.filter(u => u.zap.includes(o.id)), s = sve.filter(u => u.stat.includes(o.id)), brZ = z.reduce((n, u) => n + kom(u, o.id), 0);
  return { z: brZ, s: s.length, broj: brZ + s.length, iznos: z.reduce((n, u) => n + kom(u, o.id) * u.nakZ, 0) + s.reduce((n, u) => n + u.nakS, 0) };
}
const podjela = r => [r.z && `${r.z} zapisnik`, r.s && `${r.s} statistika`].filter(Boolean).join(', ');
const iznosDesno = n => `<b class="num" style="font-size:22px;white-space:nowrap">${eur(n)}</b>`;
const iznosUt = (u, n) => odigrana(u) ? iznosDesno(n) : '<span class="muted">planirano</span>';
const naslovGrupa = () => `<div class="naslov"><h1>Grupe</h1><div class="seg" role="group" aria-label="Prikaz"><button data-act="tip" data-m="sportasi" aria-pressed="${gTip === 'sportasi'}">Sportaši</button><button data-act="tip" data-m="sluzbene" aria-pressed="${gTip === 'sluzbene'}">Službene osobe</button></div></div>`;
const ceka = sto => `<div class="banner"><span><b>${sto} čeka novi poslužitelj</b><br><span class="muted" style="font-size:14px">U Apps Scriptu zalijepite novi Kod.gs, jednom pokrenite funkciju postavi i objavite novu verziju.</span></span></div>`, CEKA = ceka('Ovaj dio');
function vOsobe() {
  const q = search.trim().toLowerCase(), popis = kl => db[kl].filter(naPopisu);
  if (!imaSluzbeno()) { view.innerHTML = naslovGrupa() + CEKA; return; }
  const hits = q ? [...popis('sluzbene').map(o => [o, 'Službena osoba']), ...popis('pomocni').map(o => [o, o.fun])].filter(([o]) => punoIme(o).toLowerCase().includes(q)) : [];
  const red = (go, naziv, n) => row(go, naziv, '', `<b class="num" style="font-size:24px">${n}</b>`);
  view.innerHTML = `${naslovGrupa()}
    <div class="search"><label for="trazi">Traži</label><input id="trazi" type="search" placeholder="Ime ili prezime" value="${esc(search)}" autocomplete="off"></div>
    <div id="hits">${!q ? '' : hits.length ? `<ul class="list">${hits.map(([o, opis]) => row('osoba-' + o.id.toLowerCase(), esc(punoIme(o)), esc(opis))).join('')}</ul>` : '<p class="empty">Nema rezultata.</p>'}</div>
    <ul class="list" style="margin-top:14px">${red('sluzbene', 'Službene osobe', popis('sluzbene').length)}${red('zapisnik', 'Zapisnik/Statistika', popis('pomocni').length)}</ul>`;
}

const COLS_SLUZBENE = [['prezime', 'Prezime', m => m.c.prezime], ['ime', 'Ime', m => m.c.ime], ['dob', 'Datum rođenja', m => m.c.dob, 'd'], ['reg', 'Br. reg. iskaznice', m => m.c.reg],
  ['vel', 'Veličina', m => m.c.vel], ['oib', 'OIB', m => m.c.oib], ['tel', 'Mobitel', m => m.c.tel], ['email', 'E-mail', m => m.c.email]];
const COLS_POMOCNI = [['prezime', 'Prezime', m => m.c.prezime], ['ime', 'Ime', m => m.c.ime], ['dob', 'Datum rođenja', m => m.c.dob, 'd'], ['vel', 'Veličina', m => m.c.vel], ['oib', 'OIB', m => m.c.oib],
  ['adresa', 'Adresa', m => m.c.adresa], ['iban', 'Banka/IBAN', m => m.c.iban], ['utakmica', 'Br. utakmica', m => m.r.broj, 'n'], ['naknada', 'Naknada (€)', m => m.r.iznos, 'n']];
function vPopisOsoba(kl) {
  const pom = kl === 'pomocni', naslov = pom ? 'Zapisnik/Statistika' : 'Službene osobe';
  if (!isAdmin()) return vNotFound();
  if (!imaSluzbeno()) { view.innerHTML = `${back('grupe', 'Grupe')}<h1>${naslov}</h1>${CEKA}`; return; }
  const svi = db[kl].map(c => ({ c, r: pom ? obracun(c) : null })).sort(poPrezimenu);
  const F = { svi: naPopisu, ...(pom ? { zapisnicari: c => naPopisu(c) && jeZap(c), statisticari: c => naPopisu(c) && jeStat(c) } : {}), maknuti: c => !naPopisu(c) };
  const L = { svi: 'Svi', zapisnicari: 'Zapisničari', statisticari: 'Statističari', maknuti: 'Maknuti' };
  if (!svi.some(x => F.maknuti(x.c))) delete F.maknuti;
  const f = F[oFilter] ? oFilter : 'svi', shown = svi.filter(x => F[f](x.c));
  view.innerHTML = `${back('grupe', 'Grupe')}<h1>${naslov}</h1>
    ${pom ? `<p class="meta">Po utakmici: zapisnik ${eur(db.postavke.zapisnik)}, statistika ${eur(db.postavke.statistika)} · ukupno naknade ${eur(shown.reduce((n, x) => n + x.r.iznos, 0))}</p>` : ''}
    <div class="btns">${pom ? '<button class="btn red" data-go="utakmica-nova">Upiši utakmicu</button>' : ''}<button class="btn ${pom ? 'ghost' : 'red'}" data-act="osoba" data-k="${kl}">Dodaj osobu</button>${pom ? `<button class="btn zuti" data-go="utakmice">Popis utakmica${db.utakmice.length ? ` (${db.utakmice.length})` : ''}</button>` : ''}</div>
    <div class="seg-red">${nacinPrikaza()}</div>
    ${Object.keys(F).length > 1 ? `<div class="chips" role="group" aria-label="Filtar popisa">${Object.keys(F).map(k => `<button class="pill" data-act="ofilter" data-f="${k}" aria-pressed="${k === f}">${L[k]} (${svi.filter(x => F[k](x.c)).length})</button>`).join('')}</div>` : ''}
    ${!shown.length ? '<p class="empty">Popis je prazan. Dodajte prvu osobu.</p>' : gMode === 'tablica' ? tableOf(shown, pom ? COLS_POMOCNI : COLS_SLUZBENE, 'osoba-')
      : `<ul class="list" style="margin-top:12px">${shown.map(({ c, r }) => row('osoba-' + c.id.toLowerCase(), esc(punoIme(c)), esc(pom ? `${c.fun} · ${brojUt(r.broj)}` : [c.tel, c.email].filter(Boolean).join(' · ')), pom ? iznosDesno(r.iznos) : '')).join('')}</ul>`}`;
}
function vOsoba(id) {
  const o = isAdmin() && imaSluzbeno() && osoba(id);
  if (!o) return vNotFound();
  const pom = db.pomocni.includes(o), kl = pom ? 'pomocni' : 'sluzbene', r = pom && obracun(o), us = pom ? db.utakmice.filter(u => u.zap.includes(id) || u.stat.includes(id)).sort(najnovije) : [];
  view.innerHTML = `${pom ? back('zapisnik', 'Zapisnik/Statistika') : back('sluzbene', 'Službene osobe')}
    <h1>${esc(punoIme(o))}</h1><p class="meta">${esc(pom ? o.fun : 'Službena osoba')}${o.dob ? ` · ${age(o.dob)} god.` : ''}</p>
    ${naPopisu(o) ? '' : '<div class="banner"><span>Osoba je maknuta s popisa.</span></div>'}
    <div class="btns" style="margin-top:10px"><button class="btn ghost sm" data-act="osoba" data-k="${kl}" data-c="${id}">Uredi podatke</button><button class="btn ghost sm" data-act="popis" data-k="${kl}" data-c="${id}">${naPopisu(o) ? 'Makni s popisa' : 'Vrati na popis'}</button></div>
    ${pom ? `<div class="sec"><h2>Naknada</h2><dl class="fields">${fl('Ukupno', eur(r.iznos))}${fl('Broj utakmica', r.broj ? `${r.broj} (${podjela(r)})` : '0')}</dl></div>` : ''}
    <div class="sec"><h2>Podaci</h2><dl class="fields">${fl('Datum rođenja', o.dob && fmt(o.dob))}${fl('OIB', o.oib)}${fl('Veličina', o.vel)}${pom ? fl('Adresa', o.adresa) + fl('Banka/IBAN', o.iban)
      : fl('Br. reg. iskaznice', o.reg) + fl('Mobitel', telVeza(o.tel), true) + fl('E-mail', o.email ? `<a href="mailto:${esc(o.email)}">${esc(o.email)}</a>` : '—', true)}</dl></div>
    ${pom ? `<div class="sec"><h2>Utakmice</h2>${us.length ? `<ul class="list">${us.map(u => { const z = u.zap.includes(id); return row('utakmica-' + u.id.toLowerCase(), esc(`${fmtDay(u.datum)} · ${u.natjecanje}`), esc([u.protivnik, z ? 'zapisnik' : 'statistika', kom(u, id) > 1 && brojUt(kom(u, id))].filter(Boolean).join(' · ')), iznosUt(u, z ? kom(u, id) * u.nakZ : u.nakS)); }).join('')}</ul>` : '<p class="muted" style="margin:0">Još nema upisanih utakmica.</p>'}</div>` : ''}`;
}
const F_OSOBE = {
  sluzbene: [['ime', 'Ime', 1], ['prezime', 'Prezime', 1], ['dob', 'Datum rođenja', 0, 'date'], ['reg', 'Br. reg. iskaznice'], ['vel', 'Veličina'], ['oib', 'OIB', 0, 'oib'], ['tel', 'Mobitel', 0, 'tel'], ['email', 'E-mail', 0, 'email']],
  pomocni: [['ime', 'Ime', 1], ['prezime', 'Prezime', 1], ['fun', 'Funkcija', 1, 'fun'], ['dob', 'Datum rođenja', 0, 'date'], ['vel', 'Veličina'], ['oib', 'OIB', 0, 'oib'], ['adresa', 'Adresa'], ['iban', 'Banka/IBAN']]
};
function sheetOsoba(kl, id) {
  const o = id ? osoba(id) : {}, fs = F_OSOBE[kl], pom = kl === 'pomocni';
  openSheet(`<h3>${id ? 'Uredi podatke' : 'Dodaj osobu'}</h3><p class="meta" style="margin-top:-6px">${id ? esc(punoIme(o)) : pom ? 'Zapisnik/Statistika' : 'Službene osobe'}</p>
    <form id="f-osoba"><div class="form">${fs.map(f => input(f, o)).join('')}</div>
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Spremi</button></div></form>`);
  onSubmit('#f-osoba', async () => {
    const f = readForm(fs);
    const p = changed(f, o);
    if (!oibCheck(p.oib)) return;
    if (Object.keys(p).length) await api.savePerson(kl, id || '', p);
    closeSheet(); render(); toast(id ? 'Podaci spremljeni.' : `${f.ime} ${f.prezime}: dodano na popis.`);
  });
}
function sheetMakni(kl, id) {
  const o = osoba(id), r = kl === 'pomocni' ? obracun(o) : null;
  openSheet(`<h3>Makni s popisa</h3><p>${esc(punoIme(o))} više se neće nuditi ni brojiti na popisu.${r?.broj ? ` Ove sezone ima ${brojUt(r.broj)} i naknadu ${eur(r.iznos)}; to ostaje spremljeno.` : ''} Osoba ostaje pod filtrom „Maknuti” i može se vratiti.</p>
    <form id="f-makni"><div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Makni</button></div></form>`);
  onSubmit('#f-makni', async () => { await api.savePerson(kl, id, { aktivan: 'NE' }); closeSheet(); go(kl === 'pomocni' ? 'zapisnik' : 'sluzbene'); toast(`${punoIme(o)}: maknuto s popisa.`); });
}

const kratko = id => { const o = osoba(id); return o ? `${o.ime} ${o.prezime[0]}.` : id; };
function vUtakmice() {
  if (!isAdmin()) return vNotFound();
  if (!imaSluzbeno()) return vPopisOsoba('pomocni');
  const mj = poMjesecima([...db.utakmice].sort(najnovije));
  view.innerHTML = `${back('zapisnik', 'Zapisnik/Statistika')}<h1>Popis utakmica</h1>
    <div class="btns"><button class="btn red" data-go="utakmica-nova">Upiši utakmicu</button></div>
    ${mj.size ? [...mj].map(([k, us]) => `<h2>${mjNaziv(k)} <span class="muted" style="font-size:20px">${us.length} ${plural(us.length, 'zapis', 'zapisa', 'zapisa')} · ${eur(us.filter(odigrana).reduce((n, u) => n + cijena(u), 0))}</span></h2><ul class="list">${us.map(u => row('utakmica-' + u.id.toLowerCase(), esc(`${fmtDay(u.datum)} · ${u.natjecanje}`),
      esc([u.protivnik, u.zap.length && `zapisnik: ${u.zap.map(id => kratko(id) + (kom(u, id) > 1 ? ` (${kom(u, id)})` : '')).join(', ')}`, u.stat.length && `statistika: ${u.stat.map(kratko).join(', ')}`].filter(Boolean).join(' · ')), iznosUt(u, cijena(u)))).join('')}</ul>`).join('') : '<p class="empty">Još nema upisanih utakmica.</p>'}`;
}
// key: 'nova', ID zapisa (u0001) ili ID domaće utakmice iz kalendara (r0001), čiji se zapis tada stvara ili otvara.
function vUtakmica(key) {
  const K = key.toUpperCase(), kal = K[0] === 'R', u = imaSluzbeno() && (kal ? zapisZa(K) : db.utakmice.find(x => x.id === K)), r = izKalendara(kal ? K : u?.raspored) || null;
  if (!isAdmin() || !imaSluzbeno() || (key !== 'nova' && !(kal ? r : u))) return vNotFound();
  if (ut?.key !== key) ut = { key, id: u?.id || '', rid: r?.id || '', put: kal ? 'kalendar-' + r.datum : 'utakmice', datum: r?.datum || u?.datum || TODAY, natjecanje: u ? u.natjecanje : r ? predlozi(r) : '', protivnik: u ? u.protivnik : r ? [!db.kalendar.ekipe.includes(r.ekipa) && ekipaTxt(r.ekipa), turnirIme(r)].filter(Boolean).join(', ') : '',
    zap: new Set(u?.zap), stat: new Set(u?.stat), broj: Object.fromEntries((u?.zap || []).map(id => [id, kom(u, id)])), zadano: r?.igre.length || 1, nakZ: u ? u.nakZ : db.postavke.zapisnik, nakS: u ? u.nakS : db.postavke.statistika };
  const ljudi = db.pomocni.filter(o => naPopisu(o) || ut.zap.has(o.id) || ut.stat.has(o.id)).sort(poImenu);
  // Prvo oni kojima je to funkcija, a ostali ispod: zapisničari mogu raditi statistiku i obrnuto.
  const izbor = (f, svoji) => {
    const red = o => `<div class="utred"><button type="button" class="att" data-act="utosoba" data-f="${f}" data-c="${o.id}" aria-pressed="false"><span class="tick" aria-hidden="true"></span><span class="t"><b>${esc(punoIme(o))}</b><small hidden>${f === 'zap' ? 'radi statistiku' : 'radi zapisnik'} na ovoj utakmici</small></span></button>${f === 'zap' ? `<span class="kom" data-c="${o.id}" role="group" aria-label="Broj utakmica: ${esc(punoIme(o))}" hidden><button type="button" data-act="utkom" data-d="-1" aria-label="Jedna manje">−</button><input type="number" inputmode="numeric" min="1" max="50" data-kom="${o.id}" aria-label="Broj utakmica"><button type="button" data-act="utkom" data-d="1" aria-label="Jedna više">+</button></span>` : ''}</div>`;
    const prvi = ljudi.filter(svoji), ostali = ljudi.filter(o => !svoji(o));
    return `<h2>${f === 'zap' ? 'Zapisničari' : 'Statističari'} <span class="muted" style="font-size:20px" data-broj="${f}"></span></h2>${prvi.map(red).join('') || '<p class="empty">Nema nikoga s tom funkcijom.</p>'}
      ${ostali.length ? `<details class="gosti"${ostali.some(o => ut[f].has(o.id)) ? ' open' : ''}><summary>${f === 'zap' ? 'Statističari koji rade zapisnik' : 'Zapisničari koji rade statistiku'}</summary>${ostali.map(red).join('')}</details>` : ''}`;
  };
  view.innerHTML = `${kal ? back(ut.put, 'Raspored') : u ? back('utakmice', 'Popis utakmica') : back('zapisnik', 'Zapisnik/Statistika')}<h1>${r ? 'Zapisnik/Statistika' : u ? 'Utakmica' : 'Nova utakmica'}</h1>
    ${r ? `<p class="meta">${esc([`${r.turnir ? 'Domaći turnir' : 'Domaća utakmica'} ${ekipaTxt(r.ekipa)}`, fmtDay(r.datum), `${r.od}–${r.do}`, dvorana(r.dvorana), r.igre.length && brojUt(r.igre.length)].filter(Boolean).join(' · '))}</p>` : ''}
    <div class="form">${r ? '' : `<div><label for="ut-datum-t">Datum</label>${datumPolje('ut-datum', ut.datum, { max: TODAY, req: true })}</div>`}
      <div><label for="ut-natj">Natjecanje</label><select id="ut-natj"><option value="">Odaberite</option>${[...new Set([...db.natjecanja.map(n => n.naziv), u?.natjecanje])].filter(Boolean).map(n => `<option${n === ut.natjecanje ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
      <div class="full"><label for="ut-prot">Detalji</label><input id="ut-prot" maxlength="200" autocomplete="off" placeholder="npr. kategorija, protivnik, mjesto" value="${esc(ut.protivnik)}"></div></div>
    ${izbor('zap', jeZap)}
    ${imaStat(ut.natjecanje) ? izbor('stat', jeStat) : ut.natjecanje ? '<p class="muted" style="font-size:14px">Na ovim utakmicama radi se samo zapisnik.</p>' : ''}
    ${u ? `<div class="btns" style="margin-top:24px"><button class="btn ghost" data-act="utbrisi" data-c="${u.id}">${r ? 'Obriši upis' : 'Obriši utakmicu'}</button></div>` : ''}
    <div class="bar-save"><span class="muted" style="flex:1;font-size:14px" id="ut-zbroj"></span><button class="btn red" data-act="utspremi">${r ? 'Spremi' : 'Spremi utakmicu'}</button></div>`;
  uskladiUt();
}
// Natjecanje za utakmicu iz kalendara: mlađe kategorije igraju MDK, a za seniore se bira liga.
const predlozi = r => db.kalendar.ekipe.includes(r.ekipa) ? '' : db.natjecanja.find(n => r.turnir ? n.vise : !n.vise && !n.stat && !/senior/i.test(n.naziv))?.naziv || '';
// Odabir osoba mijenja se bez ponovnog iscrtavanja. Tko radi jednu funkciju, na istoj utakmici ne može i drugu.
function uskladiUt() {
  const st = imaStat(ut.natjecanje), vise = imaVise(ut.natjecanje), n = { zap: ut.zap.size, stat: st ? ut.stat.size : 0 }, utakmica = vise ? zbrojKom(ut, [...ut.zap]) : n.zap;
  view.querySelectorAll('[data-act=utosoba]').forEach(b => {
    const { f, c } = b.dataset, drugdje = f === 'zap' ? st && ut.stat.has(c) : ut.zap.has(c);
    b.setAttribute('aria-pressed', ut[f].has(c)); b.disabled = drugdje; b.classList.toggle('zauzet', drugdje); b.querySelector('small').hidden = !drugdje;
  });
  view.querySelectorAll('.kom').forEach(k => {
    const i = k.querySelector('input'), br = kom(ut, k.dataset.c);
    k.hidden = !vise || !ut.zap.has(k.dataset.c);
    if (i !== document.activeElement) i.value = br;
    k.firstElementChild.disabled = br <= 1; k.lastElementChild.disabled = br >= 50;
  });
  view.querySelectorAll('[data-broj]').forEach(b => { b.textContent = n[b.dataset.broj] || ''; });
  $('#ut-zbroj').textContent = n.zap + n.stat ? [n.zap && `${n.zap} ${plural(n.zap, 'zapisničar', 'zapisničara', 'zapisničara')}`, vise && n.zap && brojUt(utakmica), n.stat && `${n.stat} ${plural(n.stat, 'statističar', 'statističara', 'statističara')}`, eur(utakmica * ut.nakZ + n.stat * ut.nakS), !odigrana(ut) && 'planirano'].filter(Boolean).join(' · ') : odigrana(ut) ? 'Odaberite tko je radio utakmicu.' : 'Odaberite tko radi utakmicu.';
}
function spremiUt(btn) {
  const datum = ut.rid ? ut.datum : $('#ut-datum').value, st = imaStat(ut.natjecanje), zap = [...ut.zap], stat = st ? [...ut.stat] : [];
  if (!ut.rid && (!datum || datum > TODAY)) return toast('Upišite datum utakmice, npr. ' + fmt(TODAY) + ' Datum ne može biti u budućnosti.');
  if (!ut.natjecanje) return toast('Odaberite natjecanje.');
  if (!zap.length && !stat.length) return toast(`Odaberite tko ${odigrana(ut) ? 'je radio' : 'radi'} utakmicu.`);
  busy(btn, async () => {
    await api.saveMatch({ id: ut.id, ...(ut.rid ? { raspored: ut.rid } : {}), datum, natjecanje: ut.natjecanje, protivnik: $('#ut-prot').value.trim(), zap, stat, broj: imaVise(ut.natjecanje) ? Object.fromEntries(zap.map(id => [id, kom(ut, id)])) : {} });
    const { put, rid } = ut;
    ut = null; toast(!rid ? 'Utakmica je spremljena.' : datum > TODAY ? 'Spremljeno. Naknada ulazi u obračun na dan utakmice.' : 'Zapisnik/statistika je spremljena.'); go(put);
  });
}
function sheetBrisiUt(id) {
  const u = db.utakmice.find(x => x.id === id);
  const put = ut?.put || 'utakmice', kal = izKalendara(u.raspored);
  openSheet(`<h3>${kal ? 'Obriši zapisnik/statistiku' : 'Obriši utakmicu'}</h3><p>${esc([fmt(u.datum), u.natjecanje, u.protivnik].filter(Boolean).join(' · '))}</p><p>${[odigrana(u) && `Naknade za ovu utakmicu (${eur(cijena(u))}) brišu se iz zbroja.`, kal && 'Utakmica ostaje u kalendaru.', 'Ovo se ne može poništiti u aplikaciji.'].filter(Boolean).join(' ')}</p>
    <form id="f-brisi"><div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Obriši</button></div></form>`);
  onSubmit('#f-brisi', async () => { await api.deleteMatch(id); ut = null; closeSheet(); go(put); toast(kal ? 'Upis je obrisan.' : 'Utakmica je obrisana.'); });
}

// Polja redom kao u Som Sport obrascu za registraciju (bez rođenog prezimena; država prebivališta je uvijek Hrvatska): [ključ, naziv, obavezno, vrsta]
const F_REG = [
  ['ime', 'Ime', 1], ['prezime', 'Prezime', 1], ['oib', 'OIB', 1, 'oib'],
  ['adresa', 'Adresa prebivališta', 1], ['mjesto', 'Mjesto', 1], ['gradRod', 'Grad rođenja'],
  ['drzavaRod', 'Država rođenja'], ['dob', 'Datum rođenja', 1, 'date'], ['spol', 'Spol', 1, 'spol'], ['skola', 'Škola'],
  ['roditelj', 'Roditelj (ime i prezime)', 1], ['tel', 'Telefon roditelja', 1, 'tel'], ['email', 'E-mail roditelja', 0, 'email'],
  ['k2', '', 0, 'kontakt2']
];
const F_K2 = [['k2ime', 'Drugi kontakt (ime)'], ['k2tel', 'Drugi kontakt (telefon)', 0, 'tel'], ['k2email', 'Drugi kontakt (e-mail)', 0, 'email']];
const F_EXTRA = [['lij', 'Liječnički vrijedi do', 0, 'date'], ['vis', 'Visina (cm)', 0, 'num'], ['tez', 'Težina (kg)', 0, 'num'], ['vel', 'Veličina dresa'],
  ['reg', 'Registracijska iskaznica'], ['rp', 'RP obrazac: prijavljen za grupe', 0, 'grupe'], ['nap', 'Napomena', 0, 'area']];
function input([k, l, req, t], c, useReq = true) {
  const v = c[k] ?? '', id = 'f-' + k, rq = req && useReq;
  const lab = `<label for="${t === 'date' ? id + '-t' : id}">${l}${rq ? ' <span class="req-mark">*</span>' : ''}</label>`;
  const sel = opts => `<div>${lab}<select id="${id}"${rq ? ' required' : ''}><option value=""></option>${opts.map(([o, n]) => `<option value="${o}"${o === v ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`;
  if (t === 'spol') return sel([['M', 'Muško'], ['Ž', 'Žensko']]);
  if (t === 'fun') return sel(FUNKCIJE.map(f => [f, f]));
  if (t === 'grupe') { // padajući izbornik s više odabira
    const ids = rpIds(c);
    return `<div><span class="lbl" id="l-${id}">${l}</span><details class="multi" id="${id}" aria-labelledby="l-${id}"><summary>${esc(rpTxt(c)) || 'Nije prijavljen'}</summary><div class="multi-l">${db.rpGrupe.map(g => `<label><input type="checkbox" value="${g.id}"${ids.includes(g.id) ? ' checked' : ''}> ${esc(g.naziv)}</label>`).join('')}</div></details></div>`;
  }
  if (t === 'kontakt2') { // tri polja otvaraju se kvačicom; dok su zatvorena, ne provjeravaju se i spremaju se kao prazna
    const ima = F_K2.some(([p]) => c[p]);
    return `<div class="full"><label class="chk"><input type="checkbox" id="k2-da" aria-controls="k2-polja"${ima ? ' checked' : ''}> Dodati drugi kontakt</label></div>
      <fieldset class="form full" id="k2-polja" aria-label="Drugi kontakt"${ima ? '' : ' hidden disabled'}>${F_K2.map(f => input(f, c)).join('')}</fieldset>`;
  }
  if (t === 'area') return `<div class="full">${lab}<textarea id="${id}">${esc(v)}</textarea></div>`;
  if (t === 'date') return `<div>${lab}${datumPolje(id, v, { req: rq, max: k === 'dob' ? TODAY : '' })}</div>`;
  const type = { tel: 'tel', email: 'email', num: 'number' }[t] || 'text';
  return `<div>${lab}<input id="${id}" type="${type}" value="${esc(v)}"${rq ? ' required' : ''}${t === 'oib' ? ' inputmode="numeric" maxlength="11" pattern="\\d{11}" title="11 znamenki"' : ''} autocomplete="off"></div>`;
}
const readNum = f => { for (const k of ['vis', 'tez']) if (k in f) f[k] = f[k] === '' ? '' : +f[k]; return f; };
const changed = (f, c) => Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== (c[k] ?? ''))); // šalje se samo ono što je promijenjeno
const picked = el => [...el.querySelectorAll('input:checked')].map(i => i.value).join(', ');
const readForm = fs => Object.fromEntries(fs.flatMap(f => f[3] === 'kontakt2' ? F_K2 : [f]).map(([k, , , t]) => [k, t === 'grupe' ? picked($('#f-' + k)) : $('#f-' + k).matches(':disabled') ? '' : $('#f-' + k).value.trim()]));
let oibWarned = '';
const oibCheck = o => { if (!o || oibOk(o) || oibWarned === o) return true; oibWarned = o; toast('OIB ne prolazi provjeru kontrolne znamenke. Provjerite ga ili pritisnite spremanje još jednom.'); return false; };

let regOd = ''; // 'registracije' ili 'probni' kad je obrazac otvoren s ekrana Zahtjevi ili s popisa djece na probi
function vRegForm(cid) {
  const c = clan(cid), m = c && trials().find(x => x.clan === cid), natrag = regOd || 'clan-' + cid.toLowerCase();
  if (!c || !m || !canCoach(m.grupa) || pendingReg(cid)) return vNotFound();
  view.innerHTML = `${back(natrag, regOd ? POPISI[regOd] || 'Zahtjevi' : c.ime + ' ' + c.prezime)}
    <h1>Zahtjev za registraciju</h1>
    <p class="meta">Administratori dobivaju obavijest i dijete upisuju u Som Sport.</p>
    <form id="f-reg"><div class="form">${F_REG.map(f => input(f, c)).join('')}
      <div class="full"><span class="lbl">Trening grupa</span><p style="margin:0;font-weight:600">${esc(grupa(m.grupa).naziv)}</p></div></div>
      <p class="muted" style="font-size:14px"><span class="req-mark">*</span> obavezna polja</p>
      <div class="bar-save"><span class="muted" style="flex:1;font-size:14px">${esc(grupa(m.grupa).kratko)} · ${trialTxt(trialCount(cid, m.grupa))}</span><button class="btn red" type="submit">Pošalji zahtjev</button></div></form>`;
  onSubmit('#f-reg', async () => {
    const f = { ...readForm(F_REG), drzava: c.drzava || 'Hrvatska' }; // Som Sport traži državu, a svi članovi žive u Hrvatskoj
    if (!oibCheck(f.oib)) return;
    await api.register(cid, m.grupa, changed(f, c));
    toast('Zahtjev poslan. Administratori dobivaju email' + PREGLED + '.'); go(natrag);
  });
}

function vEdit(cid) {
  const c = clan(cid), m = c && db.clanstva.find(x => x.clan === cid && myGroups().some(g => g.id === x.grupa));
  if (!c || !m || !canEdit(m.grupa)) return vNotFound();
  const fs = [...F_REG, ...F_EXTRA].filter(f => isAdmin() || f[0] !== 'lij'); // liječnički upisuje administrator
  view.innerHTML = `${back('clan-' + cid.toLowerCase(), c.ime + ' ' + c.prezime)}
    <h1>Uredi podatke</h1>
    <p class="meta">Promjene vide svi koji imaju pristup ovom djetetu. Status se mijenja na kartici djeteta.</p>
    <form id="f-edit"><div class="form">${fs.map(f => input(f, c, ['ime', 'prezime'].includes(f[0]))).join('')}</div>
      <div class="bar-save"><span class="muted" style="flex:1;font-size:14px"><span class="req-mark">*</span> obavezna polja</span><button type="button" class="btn ghost" data-go="clan-${cid.toLowerCase()}">Odustani</button><button class="btn red" type="submit">Spremi</button></div></form>`;
  onSubmit('#f-edit', async () => {
    const f = changed(readNum(readForm(fs)), c);
    if (!oibCheck(f.oib)) return;
    if (Object.keys(f).length) await api.updateMember(cid, f);
    toast('Podaci spremljeni.'); go('clan-' + cid.toLowerCase());
  });
}

const somFields = (c, g) => [['Ime', c.ime], ['Prezime', c.prezime], ['OIB', c.oib], ['Adresa prebivališta', c.adresa],
  ['Mjesto', c.mjesto], ['Država', c.drzava], ['Grad rođenja', c.gradRod], ['Država rođenja', c.drzavaRod], ['Datum rođenja', c.dob ? fmt(c.dob) : ''],
  ['Spol', c.spol === 'M' ? 'Muško' : c.spol === 'Ž' ? 'Žensko' : ''], ['Škola', c.skola], ['Broj telefona', c.tel], ['E-mail', c.email], ['Trening grupa', g.naziv],
  ['Kontakt 1', [c.roditelj, c.email, c.tel].filter(Boolean).join(' · ')], ['Kontakt 2', [c.k2ime, c.k2email, c.k2tel].filter(Boolean).join(' · ')]];
let rKind = 'registracije', rFilter = 'otvoreno';
const somOtvoren = new Set(); // zahtjevi s otvorenim podacima za Som Sport; ostaju otvoreni i kad se podaci osvježe
// Probna djeca u Zahtjevima stoje ispod poslanih zahtjeva, neovisno o filtru: prvo ona s najviše treninga, a ona s poslanim zahtjevom na kraju.
const probniUl = list => {
  const ps = list.map(m => ({ m, c: clan(m.clan), n: trialCount(m.clan, m.grupa), z: pendingReg(m.clan) })).sort((a, b) => Boolean(a.z) - Boolean(b.z) || b.n - a.n || a.c.prezime.localeCompare(b.c.prezime, 'hr'));
  return `<ul class="ili crte">${ps.map(({ m, c, n, z }) => `<li><span class="t"><a href="#clan-${c.id.toLowerCase()}">${esc(c.ime)} ${esc(c.prezime)}</a><small>${esc(grupa(m.grupa).kratko)} · ${n >= db.postavke.probni && !z ? `<span class="flag">${trialTxt(n)}</span>` : trialTxt(n)}</small></span>${z ? badge('Poslano') : canCoach(m.grupa) ? `<button class="btn ${n >= db.postavke.probni ? 'red' : 'ghost'} sm" data-go="registracija-${c.id.toLowerCase()}">Ispuni registraciju</button>` : ''}</li>`).join('')}</ul>`;
};
function trialsHtml() {
  const ps = trials();
  return `<h2>Probna djeca <span class="muted" style="font-size:20px">${ps.length}</span></h2>
    ${ps.length ? probniUl(ps) : '<p class="empty">Trenutačno nema djece na probnim treninzima.</p>'}`;
}
function regsHtml() {
  const all = visibleRegs().slice().sort((a, b) => b.poslano.localeCompare(a.poslano));
  const F = { otvoreno: r => r.status === 'Poslano', obradjeno: r => r.status !== 'Poslano', sve: () => true };
  const L = { otvoreno: 'Čeka upis', obradjeno: 'Upisano', sve: 'Sve' };
  const shown = all.filter(F[rFilter]);
  const card = r => {
    const c = clan(r.clan), g = grupa(r.grupa);
    return `<div class="req">
      <div class="req-h"><span><b>${esc(c.ime)} ${esc(c.prezime)}</b><span class="muted">${esc(g.naziv)}</span></span>${badge(r.status)}</div>
      <p class="muted" style="margin:6px 0 0;font-size:14px">${esc(`${userName(r.trener)} · poslano ${fmt(r.poslano.slice(0, 10))}`)}${r.obradio ? esc(` · upisano u Som Sport ${fmt(r.obradjeno.slice(0, 10))}`) : ''}</p>
      ${isAdmin() ? `<details data-som="${r.id}"${somOtvoren.has(r.id) ? ' open' : ''}><summary>Podaci za Som Sport</summary>${somFields(c, g).map(([l, v], i) => `<div class="kv"><span>${l}</span><b>${esc(v || '—')}</b>${v ? `<button data-act="copyv" data-r="${r.id}" data-i="${i}">Kopiraj</button>` : '<i></i>'}</div>`).join('')}</details>
      ${r.status === 'Poslano' ? `<div class="btns"><button class="btn red" data-act="regdone" data-r="${r.id}">Označi kao upisano u Som Sport</button></div>` : ''}`
      : `<p style="margin:8px 0 0"><a href="#clan-${c.id.toLowerCase()}" style="color:var(--ink);font-weight:600">Otvori karticu djeteta</a></p>`}
    </div>`;
  };
  return `${seesAll() ? '' : '<p class="meta">Kad probno dijete nastavlja trenirati, ispunite zahtjev. Administrator ga upisuje u Som Sport i dobivate obavijest.</p>'}
    <h2>Poslani zahtjevi</h2>
    <div class="chips" role="group" aria-label="Filtar registracija">${Object.keys(F).map(k => `<button class="pill" data-act="rfilter" data-f="${k}" aria-pressed="${k === rFilter}">${L[k]} (${all.filter(F[k]).length})</button>`).join('')}</div>
    ${shown.length ? shown.map(card).join('') : '<p class="empty">Nema zahtjeva.</p>'}
    ${trialsHtml()}`;
}
function vRequests() {
  const nR = openRegs().length, nE = openRequests().length;
  view.innerHTML = `<h1>Zahtjevi</h1>
    <div class="seg" role="group" aria-label="Vrsta zahtjeva"><button data-go="registracije" aria-pressed="${rKind === 'registracije'}">Registracije${nR ? ` (${nR})` : ''}</button><button data-go="ispricnice" aria-pressed="${rKind === 'ispricnice'}">Ispričnice${nE ? ` (${nE})` : ''}</button></div>
    ${rKind === 'registracije' ? regsHtml() : excusesHtml()}`;
}

function vAlerts() {
  const a = alerts(), ls = lijStanje();
  const sec = (title, arr, hint) => `<h2>${title} <span class="muted" style="font-size:20px">${arr.length}</span></h2>${hint ? `<p class="muted" style="margin:-4px 0 8px;font-size:14px">${hint}</p>` : ''}${arr.length ? `<ul class="list">${arr.map(x => row('clan-' + x.c.id.toLowerCase(), esc(x.c.ime + ' ' + x.c.prezime), esc(grupa(x.m.grupa).kratko + ' · ' + x.txt))).join('')}</ul>` : '<p class="empty">Ništa za sada.</p>'}`;
  view.innerHTML = `<h1>Upozorenja</h1>
    ${sec('Probni treninzi gotovi', a.probni, `Dijete je bilo na ${db.postavke.probni} ili više probnih treninga.`)}
    ${sec('Dva tjedna bez dolaska', a.izostanci, 'Aktivni članovi koji nisu bili na treningu više od 14 dana. Provjeriti s roditeljem prije slanja članarine.')}
    <h2>Liječnički pregledi</h2><ul class="list">${row('lijecnicki', lijTekst(ls) ? esc(lijTekst(ls)) : 'Nema isteklih pregleda', esc(`Važeći pregled ima ${ls.vazi.length + ls.istice.length} od ${ls.vazi.length + ls.istice.length + ls.istekao.length + ls.nema.length} sportaša`))}</ul>`;
}

let lFilter = '';
function vMedical() {
  const s = lijStanje(), L = { istekao: 'Istekao', istice: 'Ističe u 30 dana', nema: 'Nije upisan', vazi: 'Važeći' }, sve = s.istekao.length + s.istice.length + s.nema.length + s.vazi.length;
  const f = lFilter || (s.skupno && s.istice.length ? 'istice' : ['istekao', 'istice', 'nema'].find(k => s[k].length) || 'vazi');
  const dio = (k, kl) => `<i class="${kl}" style="width:${100 * s[k].length / Math.max(1, sve)}%"></i>`;
  view.innerHTML = `${back('upozorenja', 'Upozorenja')}<h1>Liječnički pregledi</h1>
    <p class="meta">Važeći pregled danas ima ${s.vazi.length + s.istice.length} od ${sve} sportaša.</p>
    <div class="lij-traka" aria-hidden="true">${dio('vazi', 'l-v')}${dio('istice', 'l-u')}${dio('istekao', s.skupno ? 'l-t' : 'l-i')}</div>
    <div class="note">${s.skupno ? `<b>${esc(lijTekst(s))}</b><br>Dok većina ne obavi pregled, uz pojedinu djecu nema crvenih oznaka. Kad ga većina obavi, crveno su označeni samo oni koji još trebaju otići samostalno.${seesAll() ? '' : ' Datume upisuje administrator.'}`
      : s.istekao.length ? '<b>Većina ima važeći pregled.</b><br>Sportaši pod „Istekao” trebaju otići na pregled samostalno.' : '<b>Nema isteklih pregleda.</b>'}
      ${seesAll() ? '<div class="btns"><button class="btn red" data-act="medical">Upiši skupni pregled</button></div>' : ''}</div>
    <div class="chips" role="group" aria-label="Filtar pregleda">${Object.keys(L).map(k => `<button class="pill" data-act="lfilter" data-f="${k}" aria-pressed="${k === f}">${L[k]} (${s[k].length})</button>`).join('')}</div>
    ${s[f].length ? `<ul class="list">${s[f].map(({ c, m }) => row('clan-' + c.id.toLowerCase(), esc(punoIme(c)), esc(`${kratkoG(m.grupa)}${c.lij ? ` · vrijedi do ${fmt(c.lij)}` : ''}`))).join('')}</ul>` : '<p class="empty">Nema sportaša u ovoj skupini.</p>'}`;
}
function sheetMedical() {
  if (!seesAll()) return;
  ePick = new Map();
  openSheet(`<h3>Skupni liječnički pregled</h3><p class="meta" style="margin-top:-6px">Označite sve koji su bili na pregledu. Isti datum upisuje se svima.</p><form id="f-med">
    <label for="md-datum-t">Pregled vrijedi do</label>${datumPolje('md-datum', iso(addDays(today, 365)), { min: TODAY, req: true })}
    ${birac(myGroups(), g => membersOf(g.id).filter(m => aktivno(m) || m.status === 'Pauza').map(m => ({ c: m.c, opis: m.c.lij ? `sada vrijedi do ${fmt(m.c.lij)}` : 'nije upisan' })))}
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Upiši svima</button></div></form>`);
  syncPick();
  onSubmit('#f-med', async () => {
    const ids = [...ePick.keys()], datum = $('#md-datum').value;
    if (!ids.length) return toast('Odaberite barem jednog sportaša.');
    await api.saveMedical(datum, ids);
    closeSheet(); lFilter = ''; render(); toast(`Upisano za ${ids.length} ${plural(ids.length, 'sportaša', 'sportaša', 'sportaša')}: vrijedi do ${fmt(datum)}`);
  });
}

/* ---------- Članarine i obitelji ---------- */
function vFees() {
  if (!seesAll()) return vNotFound();
  const treba = db.clanarine.filter(f => f.red === '' && !f.obitelj && f.izuzece === '' && placa(f.clan)).map(f => clan(f.clan)).filter(Boolean);
  // Djeca istog prezimena ili kontakta roditelja stoje zajedno, i ona koja su već razvrstana
  const skupine = [], uSkupini = new Set();
  for (const c of treba.sort((a, b) => a.prezime.localeCompare(b.prezime, 'hr'))) {
    if (uSkupini.has(c.id)) continue;
    const s = new Map([[c.id, c]]);
    for (const id of s.keys()) for (const x of rodbina(s.get(id))) if (!s.has(x.c.id)) s.set(x.c.id, x.c);
    s.forEach((_, id) => uSkupini.add(id));
    skupine.push([...s.values()].sort((a, b) => (a.dob || '').localeCompare(b.dob || '')));
  }
  const ob = new Map();
  for (const f of db.clanarine) if (f.obitelj && clan(f.clan)) { if (!ob.has(f.obitelj)) ob.set(f.obitelj, []); ob.get(f.obitelj).push(f.clan); }
  const opis = c => [db.clanstva.filter(m => m.clan === c.id && aktivno(m)).map(m => kratkoG(m.grupa)).join(', '), c.dob ? c.dob.slice(0, 4) + '.' : 'bez datuma rođenja', c.roditelj].filter(Boolean).join(' · ');
  view.innerHTML = `${back('vise', 'Više')}<h1>Članarine i obitelji</h1>
    <p class="meta">Najstarije aktivno dijete u obitelji plaća ${db.postavke.prvo} €, sljedeće ${db.postavke.drugo} €, a treće i svako iduće ${db.postavke.trece} €. Kad se netko ispiše, iznosi se sami pomaknu.</p>
    <h2>Treba razvrstati <span class="muted" style="font-size:20px">${treba.length}</span></h2>
    ${skupine.length ? skupine.map(s => {
      // Unaprijed se označava samo jedna obitelj s istim kontaktom; druga iz iste skupine dolazi na red nakon spajanja.
      const prvi = s.find(c => !fee(c.id).red && rodbina(c).some(x => x.jako && s.includes(x.c))), ista = new Set(prvi ? [prvi] : []);
      for (const c of ista) for (const x of rodbina(c)) if (x.jako) ista.add(x.c);
      const jako = c => ista.has(c);
      return `<div class="req" data-skupina><b>${esc([...new Set(s.map(c => c.prezime))].join(', '))}</b>
        ${s.map(c => { const f = fee(c.id); return `<button type="button" class="pick" data-act="ob" data-c="${c.id}" aria-pressed="${jako(c)}"${isAdmin() ? '' : ' disabled'}><span class="tick" aria-hidden="true"></span><span class="t"><b>${esc(punoIme(c))}</b><small>${esc(opis(c))}${f.obitelj ? ' · već u obitelji' : f.red ? ' · već razvrstano' : ''}</small></span></button>`; }).join('')}
        ${s.some(jako) ? '<p class="muted" style="font-size:14px;margin:8px 0 0">Unaprijed su označena djeca s istim telefonom ili e-mailom roditelja.</p>' : ''}
        ${isAdmin() ? `<div class="btns">${s.length > 1 ? '<button class="btn red" data-act="obspoji">Označeni su obitelj</button>' : ''}<button class="btn ghost" data-act="obnitko">${s.length > 1 ? 'Nisu u rodu' : 'Nema braće ni sestara u klubu'}</button></div>` : ''}</div>`; }).join('') : '<p class="empty">Sva aktivna djeca su razvrstana.</p>'}
    <h2>Obitelji <span class="muted" style="font-size:20px">${ob.size}</span></h2>
    ${ob.size ? `<ul class="list">${[...ob.values()].map(ids => redoslijed(ids).map(x => x.c)).sort((a, b) => a[0].prezime.localeCompare(b[0].prezime, 'hr')).map(cs => row('clan-' + cs[0].id.toLowerCase(), esc([...new Set(cs.map(c => c.prezime))].join(', ')), esc(cs.map(c => `${c.ime} (${iznosTxt({ ...fee(c.id), clan: c.id })})`).join(', ')))).join('')}</ul>` : '<p class="empty">Još nema povezanih obitelji.</p>'}`;
}

/* ---------- Promjena grupa i nova sezona ---------- */
let sIz = '', sU = '', sPick = new Set();
const sDjeca = () => membersOf(sIz).filter(m => !['Ispisan', 'Nije nastavio'].includes(m.status));
const novaSez = () => { const g = +db.postavke.sezona.slice(0, 4) + 1; return g > 2000 ? `${g}/${String(g + 1).slice(2)}` : ''; };
function vSeason() {
  if (!isAdmin()) return vNotFound();
  if (!grupa(sIz)) sIz = db.grupe[0].id;
  const ms = sDjeca().sort((a, b) => a.c.dob.localeCompare(b.c.dob) || poPrezimenu(a, b)), god = [...new Set(ms.map(m => m.c.dob.slice(0, 4)))];
  sPick = new Set([...sPick].filter(id => ms.some(m => m.clan === id)));
  if (sU === sIz) sU = '';
  view.innerHTML = `${back('vise', 'Više')}<h1>Promjena grupa i nova sezona</h1>
    ${kalendarHtml(true)}
    <h2>Premjesti sportaše</h2>
    <div class="form"><div><label for="s-iz">Iz grupe</label><select id="s-iz">${db.grupe.map(g => `<option value="${g.id}"${g.id === sIz ? ' selected' : ''}>${esc(g.naziv)}</option>`).join('')}</select></div>
      <div><label for="s-u">U grupu</label><select id="s-u"><option value="">Odaberite</option>${db.grupe.filter(g => g.id !== sIz).map(g => `<option value="${g.id}"${g.id === sU ? ' selected' : ''}>${esc(g.naziv)}</option>`).join('')}<option value="ISPIS"${sU === 'ISPIS' ? ' selected' : ''}>Ispis iz kluba</option></select></div></div>
    <span class="lbl">Odaberi po godištu</span><div class="pills">${god.map(g => { const ids = ms.filter(m => m.c.dob.slice(0, 4) === g).map(m => m.clan); return `<button class="pill" data-act="sgod" data-v="${g}" aria-pressed="${ids.every(id => sPick.has(id))}">${g ? g + '.' : 'Bez datuma'} (${ids.length})</button>`; }).join('')}</div>
    <div style="margin-top:10px;border-top:1px solid var(--line)">${ms.map(m => `<button class="pick" data-act="spick" data-c="${m.clan}" aria-pressed="${sPick.has(m.clan)}"><span class="tick" aria-hidden="true"></span><span class="t"><b>${esc(punoIme(m.c))}</b><small>${esc([m.c.dob ? fmt(m.c.dob) : 'bez datuma rođenja', m.status !== 'Aktivan' && (m.status || 'Bez statusa')].filter(Boolean).join(' · '))}</small></span></button>`).join('') || '<p class="empty">Grupa je prazna.</p>'}</div>
    <div class="btns"><button class="btn red" data-act="spremjesti" id="s-gumb">${sGumb()}</button></div>
    <div class="note" style="margin-top:28px"><b>Kad sezona završi</b>
      <ol class="koraci"><li>Započnite novu sezonu gumbom ispod. Baza se sprema kao arhiva, RP obrasci se prazne, a popis treninga, postotci, utakmice i naknade kreću ispočetka. Članovi, statusi, članarine i liječnički ostaju.</li>
      <li>Premjestite sportaše u nove grupe, redom od najstarije prema najmlađoj grupi. Najbrže je odabirom godišta. Tko ne nastavlja, ide na „Ispis iz kluba”.</li>
      <li>Ako se mijenja naziv grupe, ispravite ga u listu Grupe Google tablice, a trenere u Korisnici i uloge.</li>
      <li>Kad su poznati novi termini u dvoranama, ispravite ih u kalendaru „Termini treninga” na vrhu ovog ekrana.</li>
      <li>Upišite RP obrasce za novu sezonu na karticama sportaša.</li></ol>
      <div class="btns"><button class="btn ghost" data-act="snova">Započni novu sezonu</button></div>
      <span class="muted" style="font-size:14px">Trenutačna sezona: ${esc(db.postavke.sezona || 'nije upisana')}</span></div>`;
}
const sGumb = () => sU === 'ISPIS' ? `Ispiši iz kluba (${sPick.size})` : `Premjesti (${sPick.size})`;
const poruciPremjestaj = `Obavijest ide administratoru, treneru nove grupe i na ${KLUB_MAIL}${PREGLED}.`;
function sheetMoveMany() {
  if (!sU || !sPick.size) return toast(sPick.size ? 'Odaberite grupu u koju premještate.' : 'Odaberite barem jednog sportaša.');
  const ids = [...sPick], ispis = sU === 'ISPIS';
  openSheet(`<h3>${ispis ? 'Ispis iz kluba' : `${esc(kratkoG(sIz))} → ${esc(kratkoG(sU))}`}</h3><p>${ids.length} ${plural(ids.length, 'sportaš', 'sportaša', 'sportaša')}: ${esc(ids.map(id => punoIme(clan(id))).join(', '))}</p>
    <p class="muted" style="font-size:14px">${ispis ? 'Dobit će status Ispisan. Članarine braće i sestara same se pomaknu.' : 'Dolasci iz stare grupe ostaju zabilježeni.'}</p>
    <form id="f-move"><div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">${ispis ? 'Ispiši' : 'Premjesti'}</button></div></form>`);
  onSubmit('#f-move', async () => { await api.moveMembers(ids, sIz, sU); sPick = new Set(); closeSheet(); render(); toast(ispis ? `Ispisano. Obavijest ide administratoru i na ${KLUB_MAIL}${PREGLED}.` : `Premješteno. ${poruciPremjestaj}`); });
}
function sheetMove(cid, gid) {
  const c = clan(cid);
  openSheet(`<h3>Promjena trening grupe</h3><p class="meta" style="margin-top:-6px">${esc(punoIme(c))} · sada ${esc(kratkoG(gid))}</p>
    <form id="f-move"><label for="mv-u">Nova trening grupa</label><select id="mv-u" required><option value="">Odaberite</option>${db.grupe.filter(g => g.id !== gid && !db.clanstva.some(m => m.clan === cid && m.grupa === g.id && !['Ispisan', 'Nije nastavio', PREMJESTEN].includes(m.status))).map(g => `<option value="${g.id}">${esc(g.naziv)}</option>`).join('')}</select>
    <p class="muted" style="font-size:14px">Status ostaje isti, a dolasci iz stare grupe ostaju zabilježeni. Ako sportaš samo povremeno igra za stariju grupu, dovoljno je dodati tu grupu u njegov RP obrazac.</p>
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Premjesti</button></div></form>`);
  onSubmit('#f-move', async () => { await api.moveMembers([cid], gid, $('#mv-u').value); closeSheet(); render(); toast(`Premješteno. ${poruciPremjestaj}`); });
}
function sheetSeason() {
  openSheet(`<h3>Nova sezona</h3><form id="f-sez"><label for="sz">Sezona</label><input id="sz" required pattern="\\d{4}/\\d{2}" placeholder="2027/28" value="${esc(novaSez())}">
    <p style="margin:14px 0 0">Baza se sprema kao arhiva na klupskom Driveu, RP obrasci se prazne, a treninzi, utakmice i naknade do danas više se ne prikazuju u aplikaciji. Ovo se ne može vratiti jednim klikom, pa pokrenite tek kad je sezona gotova.</p>
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Započni sezonu</button></div></form>`);
  onSubmit('#f-sez', async () => { const v = $('#sz').value.trim(); await api.newSeason(v); closeSheet(); render(); toast(`Započeta je sezona ${v}. Sada premjestite sportaše u nove grupe.`); });
}

function vMore() {
  view.innerHTML = `<h1>Više</h1>
    <ul class="list" style="margin-top:16px">
      ${isAdmin() ? row('korisnici', 'Korisnici i uloge', `${db.korisnici.length} ${db.korisnici.length === 1 ? 'korisnik' : 'korisnika'}`) : ''}
      ${seesAll() ? row('clanarine', 'Članarine i obitelji', (n => n ? `${n} djece treba razvrstati` : 'Sva djeca su razvrstana')(db.clanarine.filter(f => f.red === '' && !f.obitelj && f.izuzece === '' && placa(f.clan)).length)) : ''}
      ${isAdmin() ? row('sezona', 'Promjena grupa i nova sezona', 'Termini treninga, premještaj sportaša, završetak sezone') : ''}
      ${row('lijecnicki', 'Liječnički pregledi', seesAll() ? 'Pregled stanja i skupni upis' : 'Do kada vrijede pregledi vaših sportaša')}
      ${seesAll() ? row('promjene', 'Dnevnik promjena statusa', `${db.promjene.length} zapisa`) : ''}
      ${seesAll() ? row('postavke', 'Pravila kluba', 'Članarina, probno razdoblje i naknade') : ''}
    </ul>
    <div class="note"><b>${esc(user.ime)}</b><br>${esc(user.uloga)} · ${esc(user.email)}${LIVE ? '<div class="btns"><button class="btn ghost" data-act="refresh">Osvježi podatke</button><button class="btn ghost" data-act="logout">Odjavi se</button></div>' : ''}</div>
    ${isAdmin() ? `<div class="note"><b>Datoteka za Som Sport</b><br>Izvoz aktivnih članova u Som Sportov predložak za uvoz stiže u petoj fazi.<div class="btns"><button class="btn ghost" disabled>Pripremi datoteku</button></div></div>` : ''}
    ${LIVE ? '' : `<div class="note"><b>Prikaži kao drugi korisnik</b><br>Samo u pregledu: u pravoj aplikaciji korisnika određuje Google prijava.<div class="btns"><button class="btn" data-act="switch">Promijeni korisnika</button></div></div>
    <div class="note">Ovo je pregled s izmišljenim podacima. Promjene vrijede samo dok je stranica otvorena i nigdje se ne šalju.</div>`}`;
}

function vUsers() {
  if (!isAdmin()) return vNotFound();
  const gs = new Map(db.grupe.map(g => [g.id, g.kratko]));
  view.innerHTML = `${back('vise', 'Više')}<h1>Korisnici i uloge</h1>
    <div class="btns"><button class="btn red" data-act="adduser">Dodaj korisnika</button><button class="btn ghost" data-go="obavijesti">Upravljaj e-mail obavijestima</button></div>
    <ul class="list" style="margin-top:16px">${db.korisnici.map(u => `<li><button class="row" data-act="edituser" data-e="${esc(u.email)}"><span class="av" aria-hidden="true">${esc(initials(u.ime))}</span><span class="t"><b>${esc(u.ime)}</b><small>${esc(u.email)}${u.grupe.length ? ' · ' + esc(u.grupe.map(x => gs.get(x) || x).join(', ')) : ''}</small></span><span class="badge ${!u.aktivan ? 'st-Ispisan' : u.uloga === 'Administrator' ? 'st-Aktivan' : 'st-Zatraženo'}">${esc(u.aktivan ? u.uloga : 'Bez pristupa')}</span><span class="chev" aria-hidden="true">›</span></button></li>`).join('')}</ul>
    <p class="muted" style="font-size:14px">Korisnik se prijavljuje Google računom s ovog popisa. Promjena vrijedi odmah.</p>`;
}

function vLog() {
  if (!seesAll()) return vNotFound();
  view.innerHTML = `${back('vise', 'Više')}<h1>Dnevnik promjena</h1>
    <ul class="list" style="margin-top:16px">${db.promjene.map(p => { const c = clan(p.clan); return row('clan-' + c.id.toLowerCase(), esc(`${c.ime} ${c.prezime}: ${p.stari || 'novo'} → ${p.novi}`), esc(`${fmt(p.vrijeme.slice(0, 10))} ${p.vrijeme.slice(11)} · ${grupa(p.grupa).kratko} · ${userName(p.tko)}${p.nap ? ' · ' + p.nap : ''}`)); }).join('')}</ul>`;
}

/* ---------- Obavijesti e-mailom (samo administrator) ---------- */
// db.obavijesti: { klub, vrste: [{ id, naziv, opis, za }], pravila: { uloga | 'Klub' | email: { vrsta: true/false } } }. Što nije upisano, šalje se.
const SKUPINE = [['Administrator', 'Administratori', 'administratori'], ['Trener', 'Treneri', 'treneri'], ['Klub', 'Adresa kluba']];
const vrsteZa = uloga => db.obavijesti.vrste.filter(v => v.za.includes(uloga));
const primaUloga = (uloga, v) => db.obavijesti.pravila[uloga]?.[v] !== false;
const svojaPravila = u => vrsteZa(u.uloga).filter(v => v.id in (db.obavijesti.pravila[u.email] || {}));
const prima = (u, v) => db.obavijesti.pravila[u.email]?.[v] ?? primaUloga(u.uloga, v);
function vObavijesti() {
  if (!isAdmin()) return vNotFound();
  const glava = `${back('korisnici', 'Korisnici i uloge')}<h1>Obavijesti e-mailom</h1>`;
  if (!db.obavijesti) { view.innerHTML = glava + CEKA; return; }
  const red = (kome, ikona, naziv, opis) => `<li><button class="row" data-act="obavijesti" data-k="${esc(kome)}">${ikona}<span class="t"><b>${esc(naziv)}</b><small>${esc(opis)}</small></span><span class="chev" aria-hidden="true">›</span></button></li>`;
  const broj = (uloga, f, glagol) => { const vs = vrsteZa(uloga), n = vs.filter(f).length; return n === vs.length ? glagol + ' sve obavijesti' : n ? `${glagol} ${n} od ${vs.length}` : `ne ${glagol} obavijesti`; };
  const ljudi = db.korisnici.filter(u => u.aktivan), bezPrimatelja = ['registracija', 'ispricnica'].filter(v => !ljudi.some(u => u.uloga === 'Administrator' && prima(u, v)));
  view.innerHTML = `${glava}
    ${bezPrimatelja.map(v => `<div class="banner"><span><b>${esc(db.obavijesti.vrste.find(x => x.id === v).naziv)}: nitko ne prima e-mail</b><br><span class="muted" style="font-size:14px">Zahtjevi se i dalje vide u aplikaciji, u tabu Zahtjevi.</span></span></div>`).join('')}
    <h2>Po ulogama</h2><ul class="list">${SKUPINE.map(([k, naziv]) => red(k, '', naziv, [k === 'Klub' && db.obavijesti.klub, k === 'Klub' && db.test ? 'u testnoj bazi se ne šalje' : broj(k, v => primaUloga(k, v.id), k === 'Klub' ? 'prima' : 'primaju')].filter(Boolean).join(' · ').replace(/^(ne )?prima/, x => x[0].toUpperCase() + x.slice(1)))).join('')}</ul>
    <h2>Pojedinačno</h2><ul class="list">${ljudi.map(u => red(u.email, `<span class="av" aria-hidden="true">${esc(initials(u.ime))}</span>`, u.ime, `${u.uloga} · ${svojaPravila(u).length ? broj(u.uloga, v => prima(u, v.id), 'prima') + ', vlastite postavke' : 'kao i ostali ' + SKUPINE.find(s => s[0] === u.uloga)[2]}`)).join('')}</ul>`;
}
function sheetObavijesti(kome) {
  const s = SKUPINE.find(x => x[0] === kome), u = s ? null : db.korisnici.find(x => x.email === kome), vs = vrsteZa(u ? u.uloga : kome);
  const mala = t => t ? `<small class="muted">${esc(t)}</small>` : '';
  const ostali = u && SKUPINE.find(x => x[0] === u.uloga)[1];
  openSheet(`<h3>${esc(s ? s[1] : u.ime)}</h3><p class="meta" style="margin-top:-6px">${esc(s ? (kome === 'Klub' ? db.obavijesti.klub : 'Obavijesti e-mailom') : u.email)}</p>
    <form id="f-obav">${s ? vs.map(v => `<label class="chk obav"><input type="checkbox" data-v="${v.id}"${primaUloga(kome, v.id) ? ' checked' : ''}> <span>${esc(v.naziv)}${mala(v.opis)}</span></label>`).join('')
      : vs.map(v => { const x = db.obavijesti.pravila[u.email]?.[v.id]; return `<fieldset class="tri"><legend>${esc(v.naziv)}${mala(`${ostali} ${primaUloga(u.uloga, v.id) ? 'primaju' : 'ne primaju'}`)}</legend>${[['', 'Po ulozi'], ['da', 'Prima'], ['ne', 'Ne prima']].map(([k, t]) => `<label class="chk"><input type="radio" name="ob-${v.id}" data-v="${v.id}" value="${k}"${k === (x === undefined ? '' : x ? 'da' : 'ne') ? ' checked' : ''}> ${t}</label>`).join('')}</fieldset>`; }).join('')}
    ${s && kome !== 'Klub' ? '<p class="muted" style="font-size:14px">Ne mijenja korisnike koji imaju vlastite postavke.</p>' : ''}
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Spremi</button></div></form>`);
  onSubmit('#f-obav', async () => {
    const polja = {};
    sheet.querySelectorAll(s ? '[data-v]' : '[data-v]:checked').forEach(e => {
      const v = e.dataset.v, novo = s ? e.checked : e.value === '' ? null : e.value === 'da';
      if (novo !== (s ? primaUloga(kome, v) : db.obavijesti.pravila[kome]?.[v] ?? null)) polja[v] = novo;
    });
    if (Object.keys(polja).length) await api.saveNotifications(kome, polja);
    closeSheet(); render(); toast('Obavijesti su spremljene.');
  });
}

const F_PRAVILA = [['prvo', 'Članarina, prvo dijete (€)'], ['drugo', 'Članarina, drugo dijete (€)'], ['trece', 'Članarina, treće i svako sljedeće (€)'], ['km', 'Besplatno iznad udaljenosti (km)', 1], ['probni', 'Probno razdoblje (broj treninga)', 1],
  ['zapisnik', 'Zapisničar, po utakmici (€)'], ['statistika', 'Statističar, po utakmici (€)']];
function sheetPravila() {
  const fs = F_PRAVILA.filter(([k]) => imaSluzbeno() || (k !== 'zapisnik' && k !== 'statistika'));
  openSheet(`<h3>Uredi pravila</h3><form id="f-pravila"><div class="form">${fs.map(([k, l, min = 0]) => `<div><label for="p-${k}">${l}</label><input id="p-${k}" type="number" inputmode="numeric" required min="${min}" max="${k === 'probni' ? 50 : 500}" step="1" value="${db.postavke[k]}"></div>`).join('')}</div>
    <p class="muted" style="font-size:14px">Nova članarina odmah vrijedi za svu djecu osim one s dogovorenim iznosom; uskladite je i u Som Sportu. Nova naknada ne mijenja već upisane utakmice.</p>
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Spremi</button></div></form>`);
  onSubmit('#f-pravila', async () => {
    const polja = Object.fromEntries(fs.map(([k]) => [k, +$('#p-' + k).value]).filter(([k, v]) => v !== db.postavke[k]));
    if (Object.keys(polja).length) await api.saveRules(polja);
    closeSheet(); render(); toast('Pravila su spremljena.');
  });
}
function vRules() {
  if (!seesAll()) return vNotFound();
  const p = db.postavke;
  view.innerHTML = `${back('vise', 'Više')}<h1>Pravila kluba</h1>
    <dl class="fields" style="margin-top:16px">
      <div><dt>Prvo dijete</dt><dd>${p.prvo} € mjesečno</dd></div><div><dt>Drugo dijete</dt><dd>${p.drugo} € mjesečno</dd></div>
      <div><dt>Treće i svako sljedeće</dt><dd>${p.trece} €</dd></div><div><dt>Besplatno iznad udaljenosti</dt><dd>${p.km} km</dd></div>
      <div><dt>Probno razdoblje</dt><dd>${p.probni} treninga</dd></div><div><dt>Socijalni slučajevi</dt><dd>Po dogovoru s klubom</dd></div>
      ${imaSluzbeno() ? `<div><dt>Zapisničar</dt><dd>${eur(p.zapisnik)} po utakmici</dd></div><div><dt>Statističar</dt><dd>${eur(p.statistika)} po utakmici</dd></div>` : ''}
    </dl>
    ${db.obavijesti ? '<div class="btns" style="margin-top:18px"><button class="btn red" data-act="pravila">Uredi pravila</button></div>' : ceka('Uređivanje pravila')}`;
}

function vNotFound() { view.innerHTML = `<h1>Nema pristupa</h1><p class="meta">Ovaj prikaz ne postoji ili ga vaša uloga ne vidi.</p><div class="btns"><button class="btn" data-go="pocetna">Na početnu</button></div>`; }

/* ---------- Tjedni kalendar ---------- */
// db.kalendar šalje poslužitelj od 2. 1. 2027.; na starijem ga nema. Isti prikaz služi početnoj (tjedan s datumima)
// i uređivanju redovnih termina (uredi = true, samo dani). Na računalu je mreža po satima, na mobitelu dan po dan.
let tjPon = ponedjeljak(TODAY), tjDan = TODAY, tjRed = 1, tjDv = ''; // prvi dan tjedna, odabrani dan na mobitelu (početna, uređivanje), dvorana
// Ekipe za koje se upisuje utakmica. Područne škole ne treniraju u Križevcima i nemaju utakmica, a veterani imaju samo termine.
const mojeEkipe = () => [...myGroups().filter(g => canCoach(g.id) && !/^područna/i.test(g.naziv)).map(g => [g.id, g.kratko]), ...(isAdmin() ? db.kalendar.ekipe.filter(e => e !== 'Veterani').map(e => [e, e]) : [])];
const smijeEkipu = e => db.kalendar.ekipe.includes(e) ? isAdmin() : canCoach(e);
const dvBoja = id => 'dv' + Math.max(0, db.kalendar.dvorane.findIndex(d => d.id === id));
const tjBoja = e => (e.u ? (e.u.domaca ? 'u-dom' : 'u-gost') : dvBoja(e.dvorana)) + (e.otkazan || e.utakmica ? ' otp' : '');
const tjStanje = e => e.otkazan ? 'otkazano' : e.utakmica ? `zauzeto: ${e.utakmica.u.turnir ? 'turnir' : 'utakmica'} ${e.utakmica.ime}` : e.izmjena ? (e.datum !== e.redovni ? `premješteno s ${fmtDay(e.redovni).toLowerCase()}` : 'promijenjen termin') : '';
const tjVrsta = u => u.turnir ? `${u.domaca ? 'Domaći' : 'Gostujući'} turnir` : `${u.domaca ? 'Domaća' : 'Gostujuća'} utakmica`;
const tjOpis = e => e.u ? [tjVrsta(e.u), e.u.protivnik, e.u.domaca ? e.dvorana : e.u.mjesto, e.u.igre?.length && brojUt(e.u.igre.length)] : [e.dvorana, e.t.dio && `${e.t.dio} dvorane`, trenerTxt(e.t)];
// Dolasci uz termin: trening grupe upisan za taj dan. Grupa ima najviše jedan trening na dan, pa su dan i grupa dovoljni.
const tjGrupe = e => e.t ? e.t.ekipe.filter(id => myGroups().some(g => g.id === id)) : [];
const tjDolasci = (gid, datum) => trainingsOf(gid).find(t => t.datum === datum);
const tjUpisano = e => e.datum && e.datum <= TODAY && tjGrupe(e).length > 0 && tjGrupe(e).every(g => tjDolasci(g, e.datum));
const tjZapis = e => Boolean(e.u?.domaca && isAdmin() && zapisZa(e.u.id)); // kvačica na domaćoj utakmici kojoj su upisani zapisničari
const tjAtr = e => e.u ? `data-act="tjut" data-c="${e.u.id}"` : `data-act="tjtr" data-c="${e.t.id}" data-d="${e.redovni}"`;
function kalendarHtml(uredi) {
  const naslov = uredi ? 'Termini treninga' : 'Raspored';
  if (!db.kalendar) return isAdmin() ? `<h2>${naslov}</h2>${ceka('Kalendar')}` : '';
  const svi = uredi ? redovni(tjDv) : tjedan(tjPon, tjDv), s = sati(svi), dodaje = uredi || mojeEkipe().length > 0, sad = uredi ? tjRed : danU(tjDan);
  const dani = DANI.map((naziv, i) => { const datum = uredi ? '' : pomak(tjPon, i), evs = svi.filter(e => uredi ? e.dan === i + 1 : e.datum === datum); return { n: i + 1, naziv, datum, evs, traka: trake(evs), danas: datum === TODAY }; });
  const dodaj = uredi || isAdmin() ? 'Dodaj termin' : 'Dodaj utakmicu';
  const cijeli = e => [e.ime, `${e.od}–${e.do}`, ...tjOpis(e), tjStanje(e), tjUpisano(e) && 'dolasci upisani', tjZapis(e) && 'zapisnik upisan'].filter(Boolean).join(', ');
  const ime = e => esc(e.ime) + (tjUpisano(e) ? ' <i class="tj-da" title="Dolasci su upisani">✓</i>' : tjZapis(e) ? ' <i class="tj-da" title="Zapisničari su upisani">✓</i>' : '');
  const plocica = e => { const v = s.y(e.do) - s.y(e.od); return `<button class="tj-e ${tjBoja(e)}" ${tjAtr(e)} style="top:${s.y(e.od)}px;height:${v - 2}px;left:${100 * e.i / e.n}%;width:${100 / e.n}%" title="${esc(cijeli(e))}" aria-label="${esc(cijeli(e))}"><b>${ime(e)}</b>${v > 30 ? `<span>${e.od}–${e.do}</span>` : ''}${v > 44 ? `<span>${esc(tjStanje(e) || (e.u ? [turnirIme(e.u), e.dvorana || e.u.mjesto] : [e.t.dio, trenerTxt(e.t)]).filter(Boolean).join(' · '))}</span>` : ''}${e.u?.igre?.length && v > 60 + 16 * e.u.igre.length ? e.u.igre.map(g => `<span>${g.od} ${esc(`${g.a} – ${g.b}`)}</span>`).join('') : ''}</button>`; };
  const zaglavlje = d => { const t = uredi ? `<b>${d.naziv}</b>` : `<b>${+d.datum.slice(8)}</b> ${d.naziv.slice(0, 3).toLowerCase()}`, c = `class="tj-dan${d.danas ? ' danas' : ''}"`; return dodaje ? `<button ${c} data-act="tjdodaj" data-n="${d.n}" data-d="${d.datum}" aria-label="${dodaj}: ${d.naziv}${d.datum ? ' ' + fmt(d.datum) : ''}">${t}</button>` : `<div ${c}>${t}</div>`; };
  const odabran = dani[sad - 1];
  return `<section class="tj"${uredi ? ' data-uredi' : ''} aria-label="${naslov}">
    <div class="naslov"><h2>${naslov}</h2>${dodaje ? `<button class="btn red sm" data-act="tjdodaj" data-n="${odabran.n}" data-d="${odabran.datum}">${dodaj}</button>` : ''}</div>
    ${uredi ? '<p class="meta">Ovim se terminima sam popunjava svaki tjedan u kalendaru na početnoj. Promjena vrijedi od danas.</p>' : ''}
    <div class="tj-alat">${uredi ? '' : `<div class="tj-nav"><button class="btn ghost sm" data-act="tjnav" data-n="0">Danas</button><button class="btn ghost sm" data-act="tjnav" data-n="-7" aria-label="Prethodni tjedan">‹</button><button class="btn ghost sm" data-act="tjnav" data-n="7" aria-label="Sljedeći tjedan">›</button><b aria-live="polite">${fmt(tjPon).replace(/ \d{4}\.$/, '')} – ${fmt(pomak(tjPon, 6))}</b></div>`}
    <div class="chips" role="group" aria-label="Dvorana">${[['', 'Sve dvorane'], ...db.kalendar.dvorane.map(d => [d.id, d.naziv])].map(([id, n]) => `<button class="pill" data-act="tjdv" data-f="${id}" aria-pressed="${id === tjDv}">${id ? `<i class="tj-b ${dvBoja(id)}"></i><span class="tj-dug">${esc(n)}</span><span class="tj-kr" aria-hidden="true">${esc(id)}</span>` : n}</button>`).join('')}</div></div>
    <div class="tj-mreza" style="grid-template-columns:44px ${dani.map(d => `minmax(0,${Math.max(1.4, d.traka)}fr)`).join(' ')}"><span class="tj-dan"></span>${dani.map(zaglavlje).join('')}
      <div class="tj-sati" style="height:${s.visina}px">${s.red.map(r => `<span style="top:${r.y}px">${r.h}</span>`).join('')}</div>
      ${dani.map(d => `<div class="tj-stup${d.danas ? ' danas' : ''}" data-n="${d.n}" data-d="${d.datum}"${dodaje ? ' data-act="tjprazno"' : ''}>${s.red.slice(1).map(r => `<i style="top:${r.y}px"></i>`).join('')}${d.evs.map(plocica).join('')}</div>`).join('')}</div>
    <div class="tj-tel"><div class="tj-dani" role="group" aria-label="Dan">${dani.map(d => `<button class="tj-t${d.danas ? ' danas' : ''}" data-act="tjdan" data-n="${d.n}" data-d="${d.datum}" aria-pressed="${d.n === sad}" aria-label="${d.naziv}${d.datum ? ' ' + fmt(d.datum) : ''}, ${d.evs.length} ${plural(d.evs.length, 'termin', 'termina', 'termina')}"><small>${d.naziv.slice(0, 3).toLowerCase()}</small>${d.datum ? `<b>${+d.datum.slice(8)}</b>` : ''}<span>${d.evs.slice(0, 5).map(e => `<i class="tj-b ${tjBoja(e)}"></i>`).join('')}</span></button>`).join('')}</div>
      ${odabran.evs.length ? `<ul class="list">${odabran.evs.map(e => `<li><button class="row tj-red" ${tjAtr(e)}><span class="tj-v">${e.od}<br>${e.do}</span><i class="tj-p ${tjBoja(e)}"></i><span class="t"><b>${ime(e)}</b><small>${esc(tjOpis(e).filter(Boolean).join(' · '))}${tjStanje(e) ? ` · <span class="flag">${esc(tjStanje(e))}</span>` : ''}</small></span><span class="chev" aria-hidden="true">›</span></button></li>`).join('')}</ul>` : `<p class="empty">${odabran.naziv}: nema termina.</p>`}</div>
    ${uredi ? '' : '<div class="legend tj-leg"><span><i class="tj-b u-dom"></i>Domaća utakmica</span><span><i class="tj-b u-gost"></i>Gostujuća utakmica</span></div>'}
  </section>`;
}
// Klik na prazno mjesto u mreži otvara upis s tim danom i vremenom (y je udaljenost od vrha stupca).
// Trener upisuje samo utakmice, a administratora se pita dodaje li trening ili utakmicu.
function dodajUKalendar(el, y) {
  const uredi = Boolean(el.closest('[data-uredi]')), m = y === undefined ? null : sati(uredi ? redovni(tjDv) : tjedan(tjPon, tjDv)).vrijeme(y), { d, n } = el.dataset;
  const novo = traje => ({ dan: +n, datum: d, od: m === null ? '' : uSat(m), do: m === null ? '' : uSat(Math.min(1380, m + traje)), dvorana: tjDv });
  if (uredi) return sheetTermin('', { ...novo(90), datum: '' });
  if (!isAdmin()) return sheetRaspored('', novo(120));
  openSheet(`<h3>Što želite dodati?</h3><p class="meta" style="margin-top:-6px">${esc(fmtDay(d) + (m === null ? '' : ` · ${uSat(m)}`))}</p>
    <div class="btns tj-pita"><button class="btn red" id="tj-trening">Termin treninga</button><button class="btn red" id="tj-utakmica">Utakmicu</button></div>
    <div class="btns"><button class="btn ghost" data-act="close">Odustani</button></div>`);
  $('#tj-trening').onclick = () => sheetTermin('', novo(90));
  $('#tj-utakmica').onclick = () => sheetRaspored('', novo(120));
}
// Izbornik s korakom od 15 minuta: polje za vrijeme ugrađeno u preglednik na engleskom uređaju prikazuje AM/PM.
const niz = (od, do_) => Array.from({ length: (do_ - od) / 15 + 1 }, (_, i) => uSat(od + 15 * i));
const SATI_OD = niz(480, 1320), SATI_DO = niz(495, 1380); // početak 08:00–22:00, kraj do 23:00; ranije upisano vrijeme izvan toga ostaje na popisu
const vrOpcije = (sati, v, prazno = 'Odaberite') => `<option value="">${prazno}</option>${[...new Set([...sati, v])].filter(Boolean).sort().map(x => `<option${x === v ? ' selected' : ''}>${x}</option>`).join('')}`;
const vrijemePolje = (id, l, sati, v) => `<div><label for="${id}">${l}</label><select id="${id}" required>${vrOpcije(sati, v)}</select></div>`;
const odDo = x => `<div class="full tj-par">${vrijemePolje('tj-od', 'Od', SATI_OD, x.od)}${vrijemePolje('tj-do', 'Do', SATI_DO, x.do)}</div>`;
const izbor = (id, l, opcije, v) => `<div><label for="${id}">${l}</label><select id="${id}">${opcije.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
const dvorane = () => db.kalendar.dvorane.map(d => [d.id, d.naziv]);
const tjGumbi = (lijevo = '') => `<p class="tj-napomena" id="tj-nap" role="status" hidden></p><div class="btns">${lijevo}<button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Spremi</button></div>`;
let tjTraje = 0, tjTko = null; // trajanje u minutama (pomicanjem početka pomiče se i kraj); provjera preklapanja otvorenog obrasca
function otvoriTj(html, provjera, fn) {
  openSheet(html); tjTko = provjera;
  const od = $('#tj-od').value, do_ = $('#tj-do').value;
  tjTraje = od && do_ ? minute(do_) - minute(od) : 0;
  uskladiTj();
  onSubmit('#f-tj', fn);
}
function uskladiTj(polje) {
  const od = $('#tj-od'), do_ = $('#tj-do'), dom = sheet.querySelector('[name=tj-dom]:checked');
  if (polje === od && od.value) { const kraj = uSat(Math.min(1380, minute(od.value) + (tjTraje || (dom ? 120 : 90)))); do_.value = kraj > od.value ? kraj : ''; }
  uskladiIgre(polje);
  if (od.value && do_.value) tjTraje = Math.max(0, minute(do_.value) - minute(od.value));
  do_.setCustomValidity(od.value && do_.value && do_.value <= od.value ? 'Kraj mora biti nakon početka.' : '');
  if (dom) { $('#tj-dv').parentElement.hidden = dom.value !== '1'; $('#tj-mj').parentElement.hidden = dom.value === '1'; }
  const samo = sheet.querySelector('[name=tj-pon]'); // termin treninga: samo jedan dan ili svaki tjedan
  if (samo) { const j = samo.checked; $('#tj-dan').parentElement.hidden = j; $('#tj-datum').closest('.datum').parentElement.hidden = !j; $('#tj-datum-t').disabled = !j; }
  const n = $('#tj-nap'), t = od.value && do_.value > od.value ? tjTko({ od: od.value, do: do_.value, dvorana: $('#tj-dv').value, domaca: dom?.value === '1', datum: $('#tj-datum')?.value }) : '';
  n.textContent = t; n.hidden = !t;
}
// Turnir: više utakmica zaredom. Dok je koja upisana, početak i kraj turnira računaju se iz njih, pa se polja Od i Do skrivaju.
const igraRed = (g, i) => `<div class="tj-igra"><select data-g="od" required aria-label="${i + 1}. utakmica, od">${vrOpcije(SATI_OD, g.od, 'Od')}</select><span>–</span><select data-g="do" required aria-label="${i + 1}. utakmica, do">${vrOpcije(SATI_DO, g.do, 'Do')}</select><button type="button" class="tj-x" data-act="tjigrabrisi" data-i="${i}" aria-label="Ukloni ${i + 1}. utakmicu">×</button>
  <input data-g="a" required maxlength="40" list="tj-imena" autocomplete="off" placeholder="Ekipa 1" aria-label="${i + 1}. utakmica, prva ekipa" value="${esc(g.a)}"><span>–</span><input data-g="b" required maxlength="40" list="tj-imena" autocomplete="off" placeholder="Ekipa 2" aria-label="${i + 1}. utakmica, druga ekipa" value="${esc(g.b)}"></div>`;
const citajIgre = () => $('#tj-turnir')?.disabled === false ? [...sheet.querySelectorAll('.tj-igra')].map(r => Object.fromEntries(['od', 'do', 'a', 'b'].map(k => [k, r.querySelector(`[data-g=${k}]`).value.trim()]))) : [];
const raspon = igre => ({ od: igre.map(g => g.od).sort()[0], do: igre.map(g => g.do).sort().at(-1) });
function crtajIgre(igre) { $('#tj-igre').innerHTML = igre.map(igraRed).join(''); uskladiTj(); }
function dodajIgru() {
  const igre = citajIgre(), z = igre.at(-1), od = z ? z.do : $('#tj-od').value, traje = z?.od && z.do > z.od ? minute(z.do) - minute(z.od) : 60, kraj = od && uSat(Math.min(1380, minute(od) + traje));
  crtajIgre([...igre, { od: od > '22:00' ? '' : od, do: od > '22:00' ? '' : kraj, a: z ? '' : 'Radnik', b: '' }]);
}
function uskladiIgre(polje) {
  const f = $('#tj-turnir');
  if (!f) return;
  const tur = sheet.querySelector('[name=tj-tur]:checked').value === '1';
  f.hidden = f.disabled = !tur;
  sheet.querySelector('label[for=tj-prot]').textContent = tur ? 'Naziv turnira' : 'Protivnik';
  sheet.querySelectorAll('.tj-igra').forEach(r => {
    const od = r.querySelector('[data-g=od]'), do_ = r.querySelector('[data-g=do]');
    if (polje === od && od.value) { const kraj = uSat(Math.min(1380, minute(od.value) + (+r.dataset.t || 60))); do_.value = kraj > od.value ? kraj : ''; }
    if (od.value && do_.value) r.dataset.t = Math.max(0, minute(do_.value) - minute(od.value));
    do_.setCustomValidity(od.value && do_.value && do_.value <= od.value ? 'Kraj mora biti nakon početka.' : '');
  });
  const igre = citajIgre(), ima = igre.length > 0, v = ima && igre.every(g => g.od && g.do) ? raspon(igre) : null, par = sheet.querySelector('.tj-par');
  par.hidden = ima;
  for (const k of ['od', 'do']) { const p = $('#tj-' + k); p.disabled = ima; if (v) { if (![...p.options].some(o => o.value === v[k])) p.add(new Option(v[k])); p.value = v[k]; } }
  $('#tj-raspon').textContent = v ? `Turnir traje ${v.od}–${v.do}.` : '';
  $('#tj-imena').innerHTML = [...new Set(['Radnik', ...igre.flatMap(g => [g.a, g.b])])].filter(Boolean).map(x => `<option value="${esc(x)}">`).join('');
}
const popisDvorane = es => es.map(e => `${e.ime} ${e.od}–${e.do}${e.t?.dio ? ` (${e.t.dio})` : ''}`).join(', ');

// Utakmica u kalendaru: trener za svoje grupe, administrator za sve ekipe.
function sheetRaspored(id, novo) {
  const ek = mojeEkipe(), u = id ? db.kalendar.raspored.find(x => x.id === id) : { ekipa: ek.length === 1 ? ek[0][0] : '', domaca: true, ...novo };
  if (id && !smijeEkipu(u.ekipa)) return openSheet(`<h3>${esc(ekipaTxt(u.ekipa))}</h3><p class="meta" style="margin-top:-6px">${tjVrsta(u)}</p><dl class="fields">${fl('Datum', `${fmtDay(u.datum)} ${u.datum.slice(0, 4)}.`)}${fl('Vrijeme', `${u.od}–${u.do}`)}${u.domaca ? fl('Dvorana', dvorana(u.dvorana)) : fl('Mjesto', u.mjesto)}${fl(u.turnir ? 'Naziv turnira' : 'Protivnik', u.protivnik)}${u.nap ? fl('Napomena', u.nap) : ''}</dl>${u.igre?.length ? `<h4>Utakmice</h4><ul class="tj-igre">${u.igre.map(g => `<li><b>${g.od}–${g.do}</b> ${esc(`${g.a} – ${g.b}`)}</li>`).join('')}</ul>` : ''}<div class="btns"><button class="btn ghost" data-act="close">Zatvori</button></div>`);
  if (id && !ek.some(([k]) => k === u.ekipa)) ek.push([u.ekipa, ekipaTxt(u.ekipa)]);
  const r = (ime, v, t, sad) => `<label><input type="radio" name="${ime}" value="${v}"${Boolean(v) === Boolean(sad) ? ' checked' : ''}><span>${t}</span></label>`, turniri = Boolean(db.kalendar.turniri);
  const z = id && u.domaca && turniri && isAdmin() && zapisZa(id), imena = f => z[f].map(o => kratko(o) + (f === 'zap' && kom(z, o) > 1 ? ` (${kom(z, o)})` : '')).join(', ');
  const zapisnik = id && u.domaca && turniri && isAdmin() && imaSluzbeno() ? `<div class="tj-zap">${z ? `<p>${esc([z.zap.length && `Zapisnik: ${imena('zap')}`, z.stat.length && `Statistika: ${imena('stat')}`].filter(Boolean).join(' · '))}</p>` : ''}<button type="button" class="btn zuti" data-act="tjzap" data-c="${id}">${z ? 'Uredi' : 'Upiši'} zapisnik/statistiku</button></div>` : '';
  otvoriTj(`<h3>${id ? (u.turnir ? 'Turnir' : 'Utakmica') : 'Nova utakmica'}</h3>${zapisnik}<form id="f-tj"><div class="tj-izbori"><div class="seg izb" role="radiogroup" aria-label="Domaća ili gostujuća">${r('tj-dom', 1, 'Domaća', u.domaca)}${r('tj-dom', 0, 'Gostujuća', u.domaca)}</div>
    ${turniri ? `<div class="seg izb" role="radiogroup" aria-label="Jedna utakmica ili turnir">${r('tj-tur', 0, 'Jedna utakmica', u.turnir)}${r('tj-tur', 1, 'Turnir', u.turnir)}</div>` : ''}</div>
    <div class="form">${izbor('tj-ek', 'Ekipa', [['', 'Odaberite'], ...ek], u.ekipa).replace('<select', '<select required')}
      <div><label for="tj-datum-t">Datum</label>${datumPolje('tj-datum', u.datum, { req: true })}</div>
      ${odDo(u)}
      ${turniri ? `<fieldset class="full" id="tj-turnir" aria-label="Utakmice turnira" hidden disabled><span class="lbl">Utakmice turnira</span><div id="tj-igre">${(u.igre || []).map(igraRed).join('')}</div><button type="button" class="btn ghost sm" data-act="tjigra">Dodaj utakmicu</button><span class="muted" id="tj-raspon" role="status"></span><datalist id="tj-imena"></datalist></fieldset>` : ''}
      ${izbor('tj-dv', 'Dvorana', dvorane(), u.dvorana)}<div><label for="tj-mj">Mjesto</label><input id="tj-mj" maxlength="120" autocomplete="off" value="${esc(u.mjesto)}"></div>
      <div><label for="tj-prot">Protivnik</label><input id="tj-prot" maxlength="80" autocomplete="off" value="${esc(u.protivnik)}"></div>
      <div class="full"><label for="tj-n">Napomena</label><input id="tj-n" maxlength="300" autocomplete="off" value="${esc(u.nap)}"></div></div>
    ${tjGumbi(id ? `<button type="button" class="btn ghost" data-act="tjutbrisi" data-c="${id}">Obriši</button>` : '')}</form>`,
  x => {
    if (z && !x.domaca && z.datum > TODAY) return 'Upisani zapisničari brišu se jer utakmica više nije domaća.';
    if (!x.domaca || !x.datum) return '';
    const es = uDvorani(x.datum, x).filter(e => e.u?.id !== id), ut = es.filter(e => e.u), tr = es.filter(e => e.t);
    return ut.length ? `Dvorana je zauzeta: ${ut[0].u.turnir ? 'turnir' : 'utakmica'} ${popisDvorane(ut)}.` : tr.length ? `Zauzimaju se termini treninga: ${popisDvorane(tr)}.` : '';
  }, async () => {
    const domaca = sheet.querySelector('[name=tj-dom]:checked').value === '1', datum = $('#tj-datum').value, turnir = sheet.querySelector('[name=tj-tur]:checked')?.value === '1', sto = turnir ? 'Turnir je spremljen.' : 'Utakmica je spremljena.';
    await api.saveFixture({ id, ekipa: $('#tj-ek').value, domaca, datum, turnir, igre: citajIgre(), od: $('#tj-od').value, do: $('#tj-do').value, dvorana: domaca ? $('#tj-dv').value : '', mjesto: domaca ? '' : $('#tj-mj').value.trim(), protivnik: $('#tj-prot').value.trim(), nap: $('#tj-n').value.trim() });
    tjDan = datum; tjPon = ponedjeljak(datum);
    closeSheet(); render(); toast(domaca && datum >= TODAY && !isAdmin() ? `${sto} Administrator dobiva e-mail${PREGLED}.` : sto);
  });
}
function sheetBrisiRaspored(id) {
  const u = db.kalendar.raspored.find(x => x.id === id), sto = u.turnir ? 'turnir' : 'utakmicu', z = isAdmin() && zapisZa(id);
  openSheet(`<h3>Obriši ${sto}</h3><p>${esc([ekipaTxt(u.ekipa), fmt(u.datum), `${u.od}–${u.do}`, u.protivnik].filter(Boolean).join(' · '))}</p>${u.domaca ? '<p>Termin u dvorani se oslobađa, a zauzeti treninzi vraćaju se u kalendar.</p>' : ''}${z ? `<p>${z.datum > TODAY ? `Brišu se i upisani zapisničari: ${esc([...z.zap, ...z.stat].map(kratko).join(', '))}` : 'Upisani zapisnik i naknade ostaju u Popisu utakmica.'}</p>` : ''}
    <form id="f-brisi"><div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Obriši</button></div></form>`);
  onSubmit('#f-brisi', async () => { await api.deleteFixture(id); closeSheet(); render(); toast(u.turnir ? 'Turnir je obrisan.' : 'Utakmica je obrisana.'); });
}
const tjTermin = (id, redovniDatum) => tjedan(ponedjeljak(redovniDatum)).concat(tjedan(tjPon)).find(x => x.t?.id === id && x.redovni === redovniDatum);
// Tko je bio na treningu, ili gumb za upis dolazaka. Kad je termin zajednički (npr. M12 i M13/14), svaka grupa ima svoje dolaske.
function dolasciHtml(e) {
  const gs = tjGrupe(e);
  return gs.map(gid => {
    const tr = tjDolasci(gid, e.datum), naslov = `<h4>${gs.length > 1 ? `Dolasci ${esc(kratkoG(gid))}` : 'Dolasci'}</h4>`;
    const gumb = (l, boja) => canCoach(gid) ? `<div class="btns"><button type="button" class="btn ${boja}" data-act="tjupis" data-k="${(tr ? tr.id : `${gid}-${e.datum}`).toLowerCase()}" data-d="${e.datum}">${l}${gs.length > 1 ? ' ' + esc(kratkoG(gid)) : ''}</button></div>` : '';
    if (!tr) return naslov + (e.datum > TODAY ? '<p class="muted" style="margin:0">Dolasci se upisuju na dan treninga.</p>' : e.otkazan ? '<p class="muted" style="margin:0">Termin je otkazan, dolasci nisu upisani.</p>' : `<p class="muted" style="margin:0">Dolasci još nisu upisani.</p>${gumb('Upiši dolaske', 'red')}`);
    const a = attendance(tr.id).filter(d => clan(d.c)).map(d => ({ c: clan(d.c), p: d.p, gost: jeGost(d) })).sort(poPrezimenu);
    const popis = (l, xs) => xs.length ? `<p class="lbl">${l} (${xs.length})</p><ul class="tj-imena">${xs.map(x => `<li>${esc(punoIme(x.c))}${x.gost ? ' <small class="muted">po RP-u</small>' : ''}</li>`).join('')}</ul>` : '';
    return `${naslov}<p class="muted" style="margin:0">${zbrojTxt(tr.id)}</p>${popis('Bili su', a.filter(x => x.p))}${popis('Nisu bili', a.filter(x => !x.p))}${gumb('Uredi dolaske', 'ghost')}`;
  }).join('');
}
function sheetDolasci(id, redovniDatum) {
  const e = tjTermin(id, redovniDatum);
  openSheet(`<h3>${esc(e.ime)}</h3><p class="meta" style="margin-top:-6px">${esc(`${fmtDay(e.datum)} · ${e.od}–${e.do} · ${dvorana(e.dvorana)}`)}</p>${dolasciHtml(e)}
    <div class="btns"><button class="btn ghost" data-act="tjtr" data-c="${id}" data-d="${redovniDatum}">Natrag na termin</button><button class="btn ghost" data-act="close">Zatvori</button></div>`);
}
// Trening u jednom tjednu: trener vidi ili upisuje dolaske svoje grupe, administrator može otkazati ili premjestiti samo taj termin.
function sheetTrening(id, redovniDatum) {
  const e = tjTermin(id, redovniDatum), t = e.t, x = e.izmjena, stanje = tjStanje(e);
  if (isAdmin() && jednokratan(t) && !x) return sheetTermin(id);
  const glava = `<h3>${esc(e.ime)}</h3><p class="meta" style="margin-top:-6px">${esc([`${fmtDay(e.datum)} · ${e.od}–${e.do}`, dvorana(e.dvorana), t.dio && `${t.dio} dvorane`, trenerTxt(t)].filter(Boolean).join(' · '))}</p>${stanje ? `<p class="flag" style="margin:6px 0 0">${esc(stanje[0].toUpperCase() + stanje.slice(1))}</p>` : ''}`;
  if (!isAdmin()) return openSheet(`${glava}${dolasciHtml(e)}<div class="btns"><button class="btn ghost" data-act="close">Zatvori</button></div>`);
  const gumb = (v, l) => `<button type="button" class="btn ghost" data-act="tjizmjena" data-v="${v}" data-c="${id}" data-d="${redovniDatum}">${l}</button>`;
  otvoriTj(`${glava}${tjGrupe(e).length ? `<div class="btns"><button type="button" class="btn ghost" data-act="tjdolasci" data-c="${id}" data-d="${redovniDatum}">Prikaži dolaznost</button></div>` : ''}<form id="f-tj"><p class="lbl">Promijeni samo ovaj termin</p><div class="form"><div><label for="tj-datum-t">Datum</label>${datumPolje('tj-datum', e.datum, { req: true })}</div>${izbor('tj-dv', 'Dvorana', dvorane(), e.dvorana)}${odDo(e)}</div>
    ${tjGumbi(x?.otkazan ? '' : gumb('otkazan', 'Otkaži termin'))}
    <div class="btns">${x ? gumb('redovni', 'Vrati na redovni termin') : ''}<button type="button" class="btn ghost" data-go="sezona">Uredi redovne termine</button></div></form>`,
  v => { const es = v.datum ? uDvorani(v.datum, v).filter(y => !(y.t?.id === id && y.redovni === redovniDatum)) : []; return es.length ? `U isto vrijeme u dvorani: ${popisDvorane(es)}.` : ''; },
  async () => {
    await api.saveSlotChange({ termin: id, datum: redovniDatum, noviDatum: $('#tj-datum').value, od: $('#tj-od').value, do: $('#tj-do').value, dvorana: $('#tj-dv').value });
    tjDan = $('#tj-datum').value; tjPon = ponedjeljak(tjDan);
    closeSheet(); render(); toast('Termin je promijenjen samo za taj dan.');
  });
}
// Redovni termin (vrijedi za sve tjedne od danas) ili dodatni trening za samo jedan dan. novo.datum: otvoreno iz kalendara s datumima,
// pa se bira jedno od toga; poslužitelj stariji od 2. 1. 2027. navečer zna samo za redovne.
function sheetTermin(id, novo) {
  const t = id ? db.kalendar.termini.find(x => x.id === id)  : { dan: 1, ekipe: [], ...novo }, jedan = id ? jednokratan(t) : Boolean(novo.datum && db.kalendar.jednokratni), datum = id ? t.odKad : novo.datum, ek = [...db.rpGrupe.filter(g => !/^područna/i.test(g.naziv) || t.ekipe.includes(g.id)).map(g => [g.id, g.kratko]), ...db.kalendar.ekipe.map(e => [e, e])];
  const naslov = id ? (jedan ? 'Dodatni trening' : 'Redovni termin') : novo.datum ? 'Termin treninga' : 'Novi termin', jeSamo = () => jedan && sheet.querySelector('[name=tj-pon]').checked;
  const ponavljanje = !jedan ? (!id && novo.datum ? '<p class="tj-napomena" style="margin-top:0">Termin će vrijediti svaki tjedan od danas. Trening za samo jedan dan moći će se upisati kad se u Apps Script zalijepi novi Kod.gs.</p>' : '') : `<div class="seg izb"${id ? ' hidden' : ''} role="radiogroup" aria-label="Ponavljanje"><label><input type="radio" name="tj-pon" value="1" checked><span>Samo taj dan</span></label><label><input type="radio" name="tj-pon" value="0"><span>Svaki tjedan</span></label></div>`;
  otvoriTj(`<h3>${naslov}</h3>${id && jedan && t.ekipe.some(e => grupa(e)) ? `<div class="btns"><button type="button" class="btn ghost" data-act="tjdolasci" data-c="${id}" data-d="${datum}">Prikaži dolaznost</button></div>` : ''}<form id="f-tj">${ponavljanje}<div class="form">${izbor('tj-dan', 'Dan', DANI.map((d, i) => [i + 1, d]), t.dan)}${jedan ? `<div><label for="tj-datum-t">Datum</label>${datumPolje('tj-datum', datum, { req: true })}</div>` : ''}${izbor('tj-dv', 'Dvorana', dvorane(), t.dvorana)}${odDo(t)}</div>
    <span class="lbl">Ekipe</span><div class="tj-ek">${ek.map(([k, l]) => `<label class="chk"><input type="checkbox" value="${esc(k)}"${t.ekipe.includes(k) ? ' checked' : ''}> ${esc(l)}</label>`).join('')}</div>
    <div class="form">${izbor('tj-dio', 'Dio dvorane', [['', 'Cijela'], ...db.kalendar.dijelovi.filter(d => d !== '1/2').map(d => [d, d])], t.dio)}<div><label for="tj-tr">Trener</label><input id="tj-tr" maxlength="80" autocomplete="off" placeholder="${esc(trenerTxt({ ...t, trener: '' }) || 'neobavezno')}" value="${esc(t.trener)}"></div>
      <div class="full"><label for="tj-naz">Naziv umjesto ekipa</label><input id="tj-naz" maxlength="60" autocomplete="off" placeholder="neobavezno, npr. Trening po potrebi" value="${esc(t.naziv)}"></div></div>
    ${tjGumbi(id ? `<button type="button" class="btn ghost" data-act="tjtbrisi" data-c="${id}">Obriši</button>` : '')}</form>`,
  v => { const dan = +$('#tj-dan').value, es = jeSamo() ? (v.datum ? uDvorani(v.datum, v).filter(e => e.t?.id !== id || !id) : []) : redovni(v.dvorana).filter(e => e.t.id !== id && e.dan === dan && e.od < v.do && e.do > v.od); return es.length ? `U isto vrijeme u dvorani: ${popisDvorane(es)}.` : ''; },
  async () => {
    const ekipe = [...sheet.querySelectorAll('.tj-ek input:checked')].map(i => i.value), naziv = $('#tj-naz').value.trim(), samo = jeSamo(), dan = +$('#tj-dan').value, d = samo ? $('#tj-datum').value : '';
    if (!ekipe.length && !naziv) return toast('Odaberite ekipu ili upišite naziv termina.');
    await api.saveSlot({ id, ...(samo ? { datum: d } : { dan }), od: $('#tj-od').value, do: $('#tj-do').value, dvorana: $('#tj-dv').value, ekipe, naziv, dio: $('#tj-dio').value, trener: $('#tj-tr').value.trim() });
    if (samo) { tjDan = d; tjPon = ponedjeljak(d); } else tjRed = dan;
    closeSheet(); render(); toast(samo ? `Trening je spremljen samo za ${fmtDay(d).toLowerCase()}` : 'Termin je spremljen i vrijedi za sve tjedne od danas.');
  });
}
function sheetBrisiTermin(id) {
  const t = db.kalendar.termini.find(x => x.id === id);
  const j = jednokratan(t);
  openSheet(`<h3>Obriši ${j ? 'dodatni trening' : 'redovni termin'}</h3><p>${esc(`${nazivTermina(t)} · ${j ? fmtDay(t.odKad) : DANI[t.dan - 1].toLowerCase()} ${t.od}–${t.do} · ${dvorana(t.dvorana)}`)}</p><p>${j ? 'Briše se samo iz kalendara. Upisani dolasci ostaju u Popisu treninga.' : 'Od danas ga više nema u kalendaru. Prošli tjedni ostaju kakvi su bili.'}</p>
    <form id="f-brisi"><div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Obriši</button></div></form>`);
  onSubmit('#f-brisi', async () => { await api.deleteSlot(id); closeSheet(); render(); toast(j ? 'Dodatni trening je obrisan.' : 'Redovni termin je obrisan.'); });
}

/* ---------- Usmjeravanje ---------- */
function render() {
  if (!db) return;
  let h = (location.hash.slice(1) || 'pocetna').toLowerCase();
  const kal = h.match(/^kalendar-(\d{4}-\d\d-\d\d)$/); // poveznica iz e-maila otvara taj tjedan na početnoj
  if (kal) { tjDan = kal[1]; tjPon = ponedjeljak(tjDan); if (!izKal) tjDv = ''; h = 'pocetna'; history.replaceState(null, '', '#pocetna'); requestAnimationFrame(() => $('.tj')?.scrollIntoView()); }
  const sluzbeno = /^(sluzbene|zapisnik|utakmice)$|^(utakmica|osoba)-/.test(h);
  const tab = sluzbeno || h.startsWith('grup') || h.startsWith('clan-') || h.startsWith('tren') || h.startsWith('registracija-') || h.startsWith('uredi-') ? 'grupe' : ['zahtjevi', 'ispricnice', 'registracije'].includes(h) || h.startsWith('ispricnica-') ? 'zahtjevi' : ['upozorenja', 'lijecnicki'].includes(h) ? 'upozorenja' : ['vise', 'clanarine', 'sezona', 'korisnici', 'obavijesti', 'promjene', 'postavke'].includes(h) ? 'vise' : 'pocetna';
  document.querySelectorAll('.tab').forEach(b => b.removeAttribute('aria-current'));
  $(`#tab-${tab}`).setAttribute('aria-current', 'page');
  if (!h.startsWith('trening-')) { tmp = null; izKal = ''; }
  if (!h.startsWith('utakmica-')) ut = null;
  if (sluzbeno) gTip = 'sluzbene'; else if (/^(grupa|clan|treninzi|trening)-/.test(h)) gTip = 'sportasi';
  if (h === 'pocetna') vHome();
  else if (Object.hasOwn(POPISI, h)) vPopis(h);
  else if (h === 'grupe') vGroups();
  else if (h === 'sluzbene') vPopisOsoba('sluzbene');
  else if (h === 'zapisnik') vPopisOsoba('pomocni');
  else if (h === 'utakmice') vUtakmice();
  else if (h.startsWith('utakmica-')) vUtakmica(h.slice(9));
  else if (h.startsWith('osoba-')) vOsoba(h.slice(6).toUpperCase());
  else if (h.startsWith('grupa-')) vGroup(h.slice(6).toUpperCase());
  else if (h.startsWith('clan-')) vMember(h.slice(5).toUpperCase());
  else if (h.startsWith('treninzi-')) vTrainings(h.slice(9).toUpperCase());
  else if (h.startsWith('trening-')) vTraining(h.slice(8));
  else if (h === 'lijecnicki') vMedical();
  else if (h === 'clanarine') vFees();
  else if (h === 'sezona') vSeason();
  else if (['zahtjevi', 'ispricnice', 'registracije'].includes(h)) { if (h !== 'zahtjevi') rKind = h; vRequests(); }
  else if (h.startsWith('ispricnica-')) { rKind = 'ispricnice'; vExcuse(h.slice(11).toUpperCase()); }
  else if (h.startsWith('registracija-')) vRegForm(h.slice(13).toUpperCase());
  else if (h.startsWith('uredi-')) vEdit(h.slice(6).toUpperCase());
  else if (h === 'upozorenja') vAlerts();
  else if (h === 'vise') vMore();
  else if (h === 'korisnici') vUsers();
  else if (h === 'obavijesti') vObavijesti();
  else if (h === 'promjene') vLog();
  else if (h === 'postavke') vRules();
  else vNotFound();
  const n = alertCount(), dot = $('#alert-dot');
  dot.hidden = !n; dot.textContent = n;
  view.classList.toggle('wide', seesAll() && ((/^(grupa-|(aktivni|sluzbene|zapisnik)$)/.test(h) && gMode === 'tablica') || Boolean($('table.isp'))));
  pripremiTablicu();
  const o = seesAll() ? openRequests().length + openRegs().length : 0, idot = $('#isp-dot');
  idot.hidden = !o; idot.textContent = o;
}
const go = to => { if (to.startsWith('registracija-')) { const h = location.hash.slice(1); regOd = /^(registracije|zahtjevi)$/.test(h) ? 'registracije' : h === 'probni' ? h : ''; } if (tmp && !to.startsWith('trening-')) tmp = null; if (location.hash.slice(1) === to) render(); else location.hash = to; $('#main').scrollTop = 0; };

/* ---------- Dijalozi ---------- */
const bg = $('#sheet-bg'), sheet = $('#sheet');
let odakle = null; // element koji je otvorio dijalog; nakon zatvaranja fokus se vraća na njega
const openSheet = html => { $('#toast').hidden = true; if (bg.hidden) odakle = document.activeElement; sheet.innerHTML = html; sheet.setAttribute('aria-label', sheet.querySelector('h3')?.textContent || 'Dijalog'); bg.hidden = false; $('#app').inert = true; const f = sheet.querySelector('input,button'); (f?.closest('.datum') ? sheet : f)?.focus(); };
const closeSheet = () => { if (bg.hidden) return; bg.hidden = true; sheet.innerHTML = ''; $('#app').inert = false; if (odakle?.isConnected) odakle.focus({ preventScroll: true }); odakle = null; };
let toastT;
const toast = (msg, ms) => { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || Math.max(4200, msg.length * 65)); };

/* ---------- Spremanje ---------- */
// Dok se podaci šalju, gumb je zaključan. Ako ne uspije, unos ostaje na ekranu i može se ponoviti.
let sending = 0;
async function busy(btn, fn, label = 'Spremam…') {
  if (btn?.disabled) return;
  const txt = btn?.innerHTML;
  sending++;
  if (btn && LIVE) { btn.disabled = true; btn.textContent = label; }
  try { await fn(); }
  catch (e) {
    if (e.kod === 'prijava') { server.forget(); closeSheet(); vLogin(e.message); }
    else { if (!e.kod && LIVE) console.error(e); toast(e.message || 'Spremanje nije uspjelo. Pokušajte ponovno.'); }
  } finally {
    sending--;
    if (btn?.isConnected && LIVE) { btn.disabled = false; btn.innerHTML = txt; }
  }
}
const onSubmit = (sel, fn, label) => $(sel).addEventListener('submit', e => { e.preventDefault(); busy(e.submitter || $(sel).querySelector('[type=submit]'), fn, label); });

function sheetStatus(cid, gid) {
  const c = clan(cid), m = db.clanstva.find(x => x.clan === cid && x.grupa === gid);
  openSheet(`<h3>Promjena statusa</h3><p class="meta" style="margin-top:-6px">${esc(c.ime)} ${esc(c.prezime)} · ${esc(grupa(gid).kratko)}</p>
    <div class="pills" role="group" aria-label="Novi status" style="margin-top:14px">${STATUSI.map(s => `<button class="pill" data-act="pick" data-s="${s}" aria-pressed="${s === m.status}">${s}</button>`).join('')}</div>
    <label for="st-nap">Napomena (vidi administrator)</label><textarea id="st-nap" placeholder="npr. roditelj javio da dijete prestaje trenirati"></textarea>
    <div class="btns"><button class="btn ghost" data-act="close">Odustani</button><button class="btn red" data-act="savest" data-c="${cid}" data-g="${gid}">Spremi</button></div>`);
}
const IZUZECA = ['Udaljenost > 25 km', 'Socijalni slučaj'];
let obIzbor = null; // moguća braća i sestre u otvorenom obrascu: dijete → označeno
function sheetFee(cid) {
  const c = clan(cid), f = fee(cid), jako = new Set(rodbina(c).filter(x => x.jako).map(x => x.c.id));
  obIzbor = new Map(braca(cid).map(x => [x.id, true]));
  for (const x of rodbina(c)) if (!obIzbor.has(x.c.id)) obIzbor.set(x.c.id, false);
  const grupeOd = x => db.clanstva.filter(m => m.clan === x.id && m.status !== PREMJESTEN).map(m => kratkoG(m.grupa)).join(', ');
  const ostali = new Map(db.clanovi.filter(x => x.id !== cid && placa(x.id)).map(x => [`${punoIme(x)} (${grupeOd(x)})`, x.id]));
  const izuzeca = (f.izuzece && !IZUZECA.includes(f.izuzece) ? [...IZUZECA, f.izuzece] : IZUZECA).map(v => [v, izuzeceTxt(v)]);
  const opt = (v, n) => `<option value="${esc(v)}"${v === f.izuzece ? ' selected' : ''}>${esc(n)}</option>`;
  openSheet(`<h3>Članarina i obitelj</h3><p class="meta" style="margin-top:-6px">${esc(punoIme(c))}</p>
    <form id="f-fee"><span class="lbl">Braća i sestre u klubu</span><div id="fo-lista"></div>
      <label for="fo-dodaj">Dodaj dijete drugog prezimena</label><input id="fo-dodaj" list="fo-svi" placeholder="Počnite pisati ime" autocomplete="off"><datalist id="fo-svi">${[...ostali.keys()].map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <label for="cl-izu">Razlog izuzeća</label><select id="cl-izu">${opt('', 'Nema izuzeća')}${izuzeca.map(([v, n]) => opt(v, n)).join('')}</select>
      <label for="cl-iznos">Dogovoreni iznos u eurima (samo ako odstupa od pravila)</label><input id="cl-iznos" type="number" inputmode="numeric" min="0" max="500" step="1" placeholder="Prazno: računa se po pravilu" value="${dogovoreno(f)}">
      <div class="letter" id="cl-ukupno"></div>
      <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Spremi</button></div></form>`);
  const izabrani = () => [...obIzbor].filter(([, da]) => da).map(([id]) => id);
  const prikazi = () => {
    $('#fo-lista').innerHTML = obIzbor.size ? [...obIzbor].map(([id, da]) => { const x = clan(id); return `<button type="button" class="pick" data-act="brat" data-c="${id}" aria-pressed="${da}"><span class="tick" aria-hidden="true"></span><span class="t"><b>${esc(punoIme(x))}</b><small>${esc([grupeOd(x), x.dob ? x.dob.slice(0, 4) + '.' : 'bez datuma rođenja', jako.has(id) && 'isti kontakt roditelja'].filter(Boolean).join(' · '))}</small></span></button>`; }).join('') : '<p class="empty">Nema djece s istim prezimenom ili kontaktom roditelja.</p>';
    const izu = $('#cl-izu').value, dog = $('#cl-iznos').value;
    const redci = redoslijed([cid, ...izabrani()]).map(({ c: x, red }) => { const o = fee(x.id), ja = x.id === cid, d = ja ? (dog === '' ? '' : +dog) : dogovoreno(o); const i = d !== '' ? d : poPravilu(red, ja ? izu : o.izuzece); return `${x.ime}${x.dob ? ` (${x.dob.slice(0, 4)}.)` : ''}: ${!placa(x.id) ? 'ne obračunava se' : i + ' €' + (d !== '' ? ' (dogovoreno)' : (ja ? izu : o.izuzece) ? ' (izuzeće)' : '')}`; });
    $('#cl-ukupno').textContent = redci.join('\n');
  };
  $('#f-fee').addEventListener('input', e => { if (e.target.id === 'fo-dodaj') { const id = ostali.get(e.target.value); if (!id) return; obIzbor.set(id, true); e.target.value = ''; } prikazi(); });
  $('#fo-lista').addEventListener('click', e => { const b = e.target.closest('[data-act=brat]'); if (b) { obIzbor.set(b.dataset.c, !obIzbor.get(b.dataset.c)); prikazi(); } });
  prikazi();
  onSubmit('#f-fee', async () => {
    const n = izabrani();
    await api.updateFee({ clan: cid, braca: n, izuzece: $('#cl-izu').value, iznos: $('#cl-iznos').value === '' ? '' : +$('#cl-iznos').value });
    closeSheet(); render(); toast(n.length ? 'Obitelj i članarina su spremljene.' : 'Članarina je spremljena.');
  });
}
function sheetTrial(gid, fromTraining) {
  openSheet(`<h3>Upiši dijete na probi</h3><p class="meta" style="margin-top:-6px">${esc(grupa(gid).naziv)}</p>
    <form id="f-trial"><div class="form">
      <div><label for="tr-ime">Ime <span class="req-mark">*</span></label><input id="tr-ime" required autocomplete="off"></div>
      <div><label for="tr-prez">Prezime <span class="req-mark">*</span></label><input id="tr-prez" required autocomplete="off"></div>
      <div class="full"><label for="tr-rod">Roditelj</label><input id="tr-rod" autocomplete="off"></div>
      <div><label for="tr-tel">Telefon roditelja</label><input id="tr-tel" type="tel" inputmode="tel" autocomplete="off"></div>
      <div><label for="tr-mail">E-mail roditelja</label><input id="tr-mail" type="email" autocomplete="off"></div></div>
    <p class="muted" style="font-size:14px"><span class="req-mark">*</span> obavezna polja</p>
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Upiši</button></div></form>`);
  onSubmit('#f-trial', async () => {
    const id = await api.addTrial(gid, { ime: $('#tr-ime').value.trim(), prezime: $('#tr-prez').value.trim(), roditelj: $('#tr-rod').value.trim(), tel: $('#tr-tel').value.trim(), email: $('#tr-mail').value.trim() }, Boolean(fromTraining));
    closeSheet();
    if (fromTraining && tmp) { tmp.p[id] = true; skica(); toast('Dijete dodano na probni trening i označeno kao prisutno.'); render(); }
    else { gFilter = 'probni'; toast(`Probno dijete dodano. Obavijest ide administratoru i na ${KLUB_MAIL}${PREGLED}.`); go('clan-' + id.toLowerCase()); }
  });
}
function sheetUser(email) {
  const u = db.korisnici.find(x => x.email === email), ja = u && u.email === user.email;
  openSheet(`<h3>${u ? 'Korisnik' : 'Novi korisnik'}</h3><form id="f-user">
    <label for="u-email">Google račun (email)</label><input id="u-email" type="email" required autocomplete="off" placeholder="ime.prezime@gmail.com" value="${esc(u?.email)}"${u ? ' disabled' : ''}>
    <label for="u-ime">Ime i prezime</label><input id="u-ime" required autocomplete="off" value="${esc(u?.ime)}">
    <label for="u-uloga">Uloga</label><select id="u-uloga"${ja ? ' disabled' : ''}>${ULOGE.map(x => `<option${x === (u?.uloga || 'Trener') ? ' selected' : ''}>${x}</option>`).join('')}</select>
    <div id="u-gr"${(u?.uloga || 'Trener') === 'Trener' ? '' : ' hidden'}><span class="lbl">Grupe koje vodi</span><div class="pills">${db.grupe.map(g => `<button type="button" class="pill" data-act="pickg" data-g="${g.id}" aria-pressed="${Boolean(u?.grupe.includes(g.id))}">${esc(g.kratko)}</button>`).join('')}</div></div>
    ${u && !ja ? `<label class="chk"><input type="checkbox" id="u-akt"${u.aktivan ? ' checked' : ''}> Ima pristup aplikaciji</label>` : ''}
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">${u ? 'Spremi' : 'Dodaj'}</button></div>
    ${u ? `<div class="btns"><button type="button" class="btn ghost" data-act="signout" data-e="${esc(u.email)}">Odjavi sa svih uređaja</button></div><p class="muted" style="font-size:14px">Odjavu koristite ako netko izgubi mobitel.</p>` : ''}</form>`);
  $('#u-uloga').addEventListener('change', e => { $('#u-gr').hidden = e.target.value !== 'Trener'; });
  onSubmit('#f-user', async () => {
    const uloga = $('#u-uloga').value;
    const grupe = uloga === 'Trener' ? [...sheet.querySelectorAll('[data-act=pickg][aria-pressed=true]')].map(b => b.dataset.g) : [];
    if (uloga === 'Trener' && !grupe.length) return toast('Odaberite barem jednu grupu koju trener vodi.');
    const x = { email: $('#u-email').value.trim().toLowerCase(), ime: $('#u-ime').value.trim(), uloga, grupe, aktivan: $('#u-akt')?.checked ?? true };
    await (u ? api.updateUser(x) : api.addUser(x));
    closeSheet(); toast(u ? 'Korisnik spremljen.' : 'Korisnik dodan. Pošaljite mu adresu aplikacije.'); render();
  });
}
// Birač sportaša po grupama (ispričnice, skupni liječnički). ePick: dijete → grupa, pa je svaki sportaš odabran najviše jednom.
let ePick = null;
function birac(gs, clanovi, gosti = () => []) {
  const vise = gs.length > 1;
  const osoba = (g, x, gost) => `<button type="button" class="pick" data-act="pickc" data-c="${x.c.id}" data-g="${g.id}"${gost ? ' data-gost' : ''} aria-pressed="false"><span class="tick" aria-hidden="true"></span><span class="t"><b>${esc(punoIme(x.c))}</b>${x.opis ? `<small>${esc(x.opis)}</small>` : ''}</span></button>`;
  const popis = g => { const a = clanovi(g), b = gosti(g);
    return `${a.length ? `<button type="button" class="btn ghost sm" data-act="pickgrp" data-g="${g.id}" style="margin:8px 0">Odaberi cijelu grupu</button>` : '<p class="empty">Nema aktivnih članova.</p>'}${a.map(x => osoba(g, x)).join('')}
      ${b.length ? `<span class="lbl">Po RP-u iz drugih grupa</span>${b.map(x => osoba(g, x, true)).join('')}` : ''}`; };
  // S više grupa otvara se grupa po grupa; s jednom se odmah vidi popis.
  return `<span class="lbl">${vise ? 'Trening grupe i sportaši' : 'Sportaši'} <span class="muted" id="e-cnt">(0 odabrano)</span></span>
    <div class="pickl">${gs.map(g => !vise ? popis(g) : `<button type="button" class="grp" data-act="opengrp" data-g="${g.id}" aria-expanded="false" aria-controls="gl-${g.id}"><span class="strelica" aria-hidden="true"></span><b>${esc(g.naziv)}</b><small data-broj="${g.id}"></small></button><div class="grp-l" id="gl-${g.id}" hidden>${popis(g)}</div>`).join('')}</div>`;
}
const RAZLOG_PRIMJER = 'odlaska u Varaždin i odigravanja utakmice Prve regionalne lige kadeta M16 protiv KK Varteks';
// Zajednički dio zahtjeva trenera i ispričnice koju administrator izrađuje sam: datum i razlog
const poljaIspr = () => `<label for="e-datum-t">Datum izostanka s nastave</label>${datumPolje('e-datum', iso(nextWeekday(today, 1)), { req: true })}
    <label for="e-razlog">Izostanak s nastave zbog…</label><textarea id="e-razlog" required maxlength="220" placeholder="npr. ${RAZLOG_PRIMJER}"></textarea>`;
const biracIspr = () => birac(myGroups(), g => membersOf(g.id).filter(m => ['Aktivan', 'Probni'].includes(m.status)).map(m => ({ c: m.c })), g => poRpu(g.id).map(x => ({ c: x.c, opis: `član grupe ${kratkoG(x.m.grupa)}` })));
function sheetExcuse() {
  ePick = new Map();
  openSheet(`<h3>Zahtjev za ispričnicu</h3><form id="f-exc">${poljaIspr()}
    ${biracIspr()}
    <div class="letter" id="e-tekst" hidden></div>
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Pošalji zahtjev</button></div></form>`);
  syncPick();
  onSubmit('#f-exc', async () => {
    if (!ePick.size) return toast('Odaberite barem jednog sportaša.');
    await api.requestExcuse($('#e-datum').value, razlogIz('#e-razlog'), [...ePick]);
    closeSheet(); eFilter = ''; toast('Zahtjev poslan. Administrator dobiva e-mail i odobrava ga u aplikaciji' + PREGLED + '.'); go('ispricnice');
  });
}
// Administrator izrađuje ispričnicu sam, bez zahtjeva trenera. cid i gid: s kartice djeteta; bez njih se sportaši biraju iz grupa.
function sheetMakeExcuse(cid, gid) {
  if (!isAdmin()) return;
  ePick = new Map(cid ? [[cid, gid]] : []);
  openSheet(`<h3>Nova ispričnica</h3>${cid ? `<p class="meta" style="margin-top:-6px">${esc(punoIme(clan(cid)))} · ${esc(kratkoG(gid))}</p>` : ''}<form id="f-exc">${poljaIspr()}
    ${cid ? '' : biracIspr()}
    <div id="e-stavke"></div>
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Izradi ispričnicu</button></div></form>`);
  syncPick();
  $('#e-stavke').addEventListener('input', syncStavke);
  onSubmit('#f-exc', async () => {
    if (!ePick.size) return toast('Odaberite barem jednog sportaša.');
    const stavke = Object.fromEntries([...ePick.keys()].map(id => { const { komu, rod, ispravljeno } = citajFix(id, clan(id), podaci({}, clan(id))); return [id, { komu, rod, ispravljeno }]; }));
    const ids = await api.createExcuse($('#e-datum').value, razlogIz('#e-razlog'), [...ePick], stavke);
    if (cid) render(); else { eFilter = 'izdano'; go('ispricnice'); }
    if (ids.length > 1) { closeSheet(); makePdfs(ids, 'Ispričnice su spremne.', 'Spremljeno'); return; }
    // Jedna ispričnica odmah se otvara, spremna za slanje ili preuzimanje.
    try { await openPdf(ids[0]); }
    catch (e) { closeSheet(); if (e.kod !== 'prijava') e.message = `Ispričnica je spremljena, ali PDF još nije izrađen. ${e.message}`; throw e; }
  }, 'Izrađujem PDF…');
}
// Uz svakog odabranog sportaša stoji oblik imena i rečenica s ispričnice. Upisani ispravci ostaju kad se odabir promijeni.
function syncStavke() {
  const el = $('#e-stavke'), razlog = razlogIz('#e-razlog'), datum = $('#e-datum').value;
  el.querySelectorAll('.fix').forEach(b => { if (!ePick.has(b.dataset.i)) b.remove(); });
  for (const id of ePick.keys()) {
    const c = clan(id), p = podaci({}, c);
    if (!el.querySelector(`.fix[data-i="${id}"]`)) el.insertAdjacentHTML('beforeend', fixBlok(id, c, p));
    const v = citajFix(id, c, p), t = v.el.querySelector('[data-tekst]');
    t.hidden = !razlog || !datum;
    if (!t.hidden) t.textContent = tekst({ ...v, datum, razlog });
  }
}
const razlogIz = sel => $(sel).value.trim().replace(/\s+/g, ' ').replace(/^zbog\s+/i, '').replace(/[.\s]+$/, '');
function syncPick() {
  sheet.querySelectorAll('[data-act=pickc]').forEach(b => b.setAttribute('aria-pressed', ePick.has(b.dataset.c)));
  if ($('#e-cnt')) $('#e-cnt').textContent = `(${ePick.size} odabrano)`;
  sheet.querySelectorAll('[data-broj]').forEach(x => { const n = [...ePick.values()].filter(g => g === x.dataset.broj).length; x.textContent = n ? `${n} odabrano` : ''; });
  if ($('#e-tekst') || $('#e-stavke')) excusePreview();
}
// Rečenica kakva će stajati na ispričnici, za prvog odabranog sportaša
function excusePreview() {
  if ($('#e-stavke')) return syncStavke();
  const el = $('#e-tekst'), prvi = [...ePick.keys()][0], razlog = razlogIz('#e-razlog'), datum = $('#e-datum').value;
  el.hidden = !prvi || !razlog || !datum;
  if (!el.hidden) el.textContent = tekst(podaci({ datum, razlog }, clan(prvi)));
}
// Oblik imena („vašem učeniku …”) koji se može ispraviti i rečenica ispod njega
const fixBlok = (id, c, p) => `<div class="fix" data-i="${id}"><label for="x-${id}">${esc(c.ime)} ${esc(c.prezime)}</label>
      <div class="fix-r"><select aria-label="Učenik ili učenica" data-rod><option value="M"${p.rod === 'M' ? ' selected' : ''}>vašem učeniku</option><option value="Ž"${p.rod === 'Ž' ? ' selected' : ''}>vašoj učenici</option></select><input id="x-${id}" data-komu required maxlength="120" autocomplete="off" value="${esc(p.komu)}"></div>
      <div class="letter" data-tekst></div></div>`;
const citajFix = (id, c, p) => { const el = sheet.querySelector(`.fix[data-i="${id}"]`), rod = el.querySelector('[data-rod]').value, komu = el.querySelector('[data-komu]').value.trim();
  return { el, ime: c.ime, rod, komu, ispravljeno: rod !== p.rod || komu !== p.komu }; };
// Administrator prije odobrenja (ili naknadno, za jednu ispričnicu) ispravlja razlog i oblik imena.
function sheetFix(zid, id) {
  const rs = db.ispricnice.filter(r => id ? r.id === id : r.zahtjev === zid && r.status === 'Zatraženo');
  if (!rs.length) return;
  const st = rs.map(r => { const c = clan(r.clan); return { r, c, p: podaci(r, c) }; });
  openSheet(`<h3>${id ? 'Ispravi ispričnicu' : 'Ispravi tekst i odobri'}</h3><form id="f-fix">
    <label for="x-razlog">Izostanak s nastave zbog…</label><textarea id="x-razlog" required maxlength="220">${esc(rs[0].razlog)}</textarea>
    ${st.map(({ r, c, p }) => fixBlok(r.id, c, p)).join('')}
    <p class="muted" style="font-size:14px">Ispravljeni oblik imena pamti se za sljedeću ispričnicu.</p>
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">${id ? 'Spremi i izradi novi PDF' : 'Odobri i izradi PDF'}</button></div></form>`);
  const citaj = ({ r, c, p }) => ({ ...citajFix(r.id, c, p), datum: r.datum, razlog: razlogIz('#x-razlog') });
  const osvjezi = () => st.forEach(x => { const v = citaj(x); v.el.querySelector('[data-tekst]').textContent = tekst(v); });
  $('#f-fix').addEventListener('input', osvjezi); osvjezi();
  onSubmit('#f-fix', async () => {
    const v = st.map(citaj), stavke = Object.fromEntries(v.map((x, i) => [rs[i].id, { komu: x.komu, rod: x.rod, ispravljeno: x.ispravljeno }]));
    if (id) { await api.fixExcuse({ id, razlog: v[0].razlog, ...stavke[id] }); closeSheet(); render(); return makePdfs([id], 'Ispričnica je ispravljena, a novi PDF je spreman.'); }
    await approve(zid, v[0].razlog, stavke);
  });
}
async function approve(zid, razlog, stavke) {
  const rs = db.ispricnice.filter(r => r.zahtjev === zid && r.status === 'Zatraženo');
  await api.approveExcuse(zid, razlog, stavke || Object.fromEntries(rs.map(r => { const { komu, rod } = podaci(r, clan(r.clan)); return [r.id, { komu, rod }]; })));
  closeSheet(); render();
  makePdfs(rs.map(r => r.id), `Odobreno. ${rs.length === 1 ? 'PDF je spreman' : 'PDF-ovi su spremni'}, a trener dobiva obavijest${PREGLED}.`);
}
// PDF-ovi se izrađuju jedan po jedan. Što ne uspije, poslužitelj izradi pri prvom otvaranju ili preko noći.
async function makePdfs(ids, gotovo, sto = 'Odobreno') {
  let lose = 0, zadnja = '';
  for (const [i, id] of ids.entries()) {
    if (LIVE) toast(ids.length > 1 ? `Izrađujem PDF ${i + 1} od ${ids.length}…` : 'Izrađujem PDF…', 60000);
    try { await api.excusePdf(id, true); } catch (e) { lose++; zadnja = e.message; }
  }
  toast(lose ? `${sto}, ali PDF još nije izrađen za ${lose} od ${ids.length}. ${zadnja}` : gotovo);
}
/* ---------- Datoteke ---------- */
// Na računalu se datoteka preuzima; na mobitelu se, gdje preglednik to dopušta, otvara izbor aplikacija.
function saveFile(file) {
  const a = document.createElement('a'), u = URL.createObjectURL(file);
  a.href = u; a.download = file.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
const canShare = file => Boolean(navigator.canShare?.({ files: [file] }));
const shareFile = file => navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') { saveFile(file); toast('Dijeljenje nije uspjelo, pa je datoteka preuzeta na uređaj.'); } });
const POMOC = { clan, rp: rpTxt, clanarina: cid => ({ ...fee(cid), iznos: iznosF({ ...fee(cid), clan: cid }) }), zadnji: lastPresent, postotak: memberRate, probni: trialCount, zahtjev: pendingReg, kratko: id => grupa(id)?.kratko || id, naziv: id => grupa(id).naziv, trener: id => grupa(id)?.trener || '' };
function izvezi(v) {
  if (!seesAll()) return;
  const { file, broj } = v === 'probni' ? izvozProbnih(POMOC) : izvozClanova(v === 'svi' ? '' : v, POMOC);
  predajExcel(file, `${broj} ${plural(broj, 'dijete', 'djece', 'djece')}`);
}
function predajExcel(file, sto) {
  if (matchMedia('(pointer: coarse)').matches && canShare(file)) return shareFile(file);
  saveFile(file);
  toast(`Izvezeno: ${sto}. Datoteka je u preuzimanjima.`);
}
// Dolasci jedne grupe u odabranom razdoblju
const RAZDOBLJA = { ovaj: 'Ovaj mjesec', prosli: 'Prošli mjesec', sezona: 'Cijela sezona' };
const prviDan = pomak => iso(new Date(today.getFullYear(), today.getMonth() + pomak, 1));
const razdoblje = (v, prvi) => v === 'ovaj' ? [prviDan(0), TODAY] : v === 'prosli' ? [prviDan(-1), iso(new Date(today.getFullYear(), today.getMonth(), 0))] : [prvi, TODAY];
const uRazdoblju = gid => trainingsOf(gid).filter(t => t.datum >= $('#tr-od').value && t.datum <= $('#tr-do').value);
function sheetTreninzi(gid) {
  if (!seesAll()) return;
  const ts = trainingsOf(gid), prvi = ts.at(-1).datum, v = ts[0].datum >= prviDan(0) ? 'ovaj' : ts[0].datum >= prviDan(-1) ? 'prosli' : 'sezona', [od, do_] = razdoblje(v, prvi);
  openSheet(`<h3>Dolasci u Excel</h3><p class="meta" style="margin-top:-6px">${esc(grupa(gid).naziv)}</p><form id="f-tr" data-g="${gid}">
    <div class="pills" role="group" aria-label="Razdoblje" style="margin-top:14px">${Object.entries(RAZDOBLJA).map(([k, n]) => `<button type="button" class="pill" data-act="razdoblje" data-v="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>
    <div class="form"><div><label for="tr-od-t">Od</label>${datumPolje('tr-od', od, { max: TODAY, req: true })}</div><div><label for="tr-do-t">Do</label>${datumPolje('tr-do', do_, { max: TODAY, req: true })}</div></div>
    <p class="muted" id="tr-broj" role="status" style="margin:12px 0 0"></p>
    <div class="btns"><button type="button" class="btn ghost" data-act="close">Odustani</button><button class="btn red" type="submit">Izvezi</button></div></form>`);
  brojTreninga();
  onSubmit('#f-tr', async () => {
    const n = uRazdoblju(gid).length, a = $('#tr-od').value, b = $('#tr-do').value;
    if (!n) return toast('U tom razdoblju nema treninga.');
    const izvoz = izvozDolazaka(gid, a, b, { ...POMOC, plural, ime: userName, gost: jeGost, treninzi: trainingsOf, dolasci: attendance });
    if (!izvoz) return toast('U tom razdoblju nema zabilježenih dolazaka.');
    closeSheet(); predajExcel(izvoz.file, `${n} ${plural(n, 'trening', 'treninga', 'treninga')}`);
  });
}
function brojTreninga() {
  const gid = $('#f-tr').dataset.g, od = $('#tr-od').value, do_ = $('#tr-do').value, prvi = trainingsOf(gid).at(-1).datum, n = uRazdoblju(gid).length;
  $('#tr-broj').textContent = !od || !do_ ? 'Upišite oba datuma.' : od > do_ ? 'Datum „Od” mora biti prije datuma „Do”.' : `${n} ${plural(n, 'trening', 'treninga', 'treninga')} u razdoblju`;
  sheet.querySelectorAll('[data-act=razdoblje]').forEach(b => { const [x, y] = razdoblje(b.dataset.v, prvi); b.setAttribute('aria-pressed', x === od && y === do_); });
}

let pdfFile = null;
async function openPdf(id) {
  const r = db.ispricnice.find(x => x.id === id), c = clan(r.clan), { ime, blob } = await api.excusePdf(id);
  pdfFile = new File([blob], ime, { type: 'application/pdf' });
  const dijeli = canShare(pdfFile);
  const kontakt = [c.roditelj, c.tel].filter(Boolean).join(' · ');
  openSheet(`<h3>Ispričnica je spremna</h3><p class="meta" style="margin-top:-6px">${esc(c.ime)} ${esc(c.prezime)} · ${esc(fmt(r.datum))}</p>
    <p style="margin:12px 0 0">${kontakt ? `Roditelj: <b>${esc(kontakt)}</b>` : 'Kontakt roditelja nije upisan.'}</p>
    <div class="btns">${dijeli ? '<button class="btn red" data-act="sharepdf">Pošalji roditelju</button>' : ''}<button class="btn ${dijeli ? 'ghost' : 'red'}" data-act="savepdf">Preuzmi PDF</button><button class="btn ghost" data-act="close">Zatvori</button></div>
    ${dijeli ? '<p class="muted" style="font-size:14px">Slanje otvara izbor aplikacija na uređaju, npr. WhatsApp, Viber ili e-mail.</p>' : ''}${LIVE ? '' : '<p class="muted" style="font-size:14px">U pregledu je ovo uzorak bez pečata i potpisa.</p>'}`);
}
function sheetSwitch() {
  openSheet(`<h3>Prikaži kao</h3><p class="meta" style="margin-top:-6px">Samo u pregledu. U pravoj aplikaciji korisnika određuje Google prijava.</p>
    <div class="pickl" style="margin-top:12px">${db.korisnici.map(u => `<button class="pick" data-act="asuser" data-e="${esc(u.email)}" aria-pressed="${u.email === user.email}"><span class="tick" aria-hidden="true"></span><span class="t"><b>${esc(u.ime)}</b><small>${esc(u.uloga)} · ${esc(u.email)}</small></span></button>`).join('')}</div>
    <div class="btns"><button class="btn ghost" data-act="close">Zatvori</button></div>`);
}
function showUser() {
  $('#me').innerHTML = `<i>${esc(initials(user.ime))}</i><span><span class="full">${esc(user.ime)} · </span>${esc(user.uloga)}</span>`;
  $('#me').title = `${user.ime} (${user.email})`;
  $('#me').dataset.act = LIVE ? 'me' : 'switch';
  if (LIVE) { $('#podnaslov').textContent = db.test ? 'TESTNA BAZA' : 'Križevci'; document.body.classList.toggle('testna', Boolean(db.test)); }
}

/* ---------- Događaji ---------- */
// Filtri ponovno iscrtaju cijeli prikaz, pa se nakon toga vraćaju pomak trake i fokus na odabrani filtar.
const FILTRI = ['filter', 'efilter', 'rfilter', 'lfilter', 'pfilter', 'ofilter', 'mode', 'tip', 'tjdv'];
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || !FILTRI.includes(el.dataset.act) || !el.closest('.chips,.seg')) return;
  const x = el.closest('.chips')?.scrollLeft || 0, k = el.dataset.f || el.dataset.m, a = el.dataset.act;
  requestAnimationFrame(() => {
    const t = $('.chips'), n = $(`[data-act="${a}"][data-${el.dataset.f ? 'f' : 'm'}="${k}"]`);
    if (t) t.scrollLeft = x;
    n?.focus({ preventScroll: true });
  });
}, true);
document.addEventListener('click', e => {
  document.querySelectorAll('details.multi[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; });
  const el = e.target.closest('[data-go],[data-act]');
  if (!el) { if (e.target === bg) closeSheet(); return; }
  if (el.dataset.go) { e.preventDefault(); closeSheet(); return go(el.dataset.go); }
  const a = el.dataset.act;
  if (a === 'filter') { gFilter = el.dataset.f; render(); }
  else if (a === 'tip') { gTip = el.dataset.m; search = ''; render(); }
  else if (a === 'ofilter') { oFilter = el.dataset.f; render(); }
  else if (a === 'osoba') sheetOsoba(el.dataset.k, el.dataset.c);
  else if (a === 'popis') naPopisu(osoba(el.dataset.c)) ? sheetMakni(el.dataset.k, el.dataset.c) : busy(el, async () => { await api.savePerson(el.dataset.k, el.dataset.c, { aktivan: 'DA' }); render(); toast('Osoba je vraćena na popis.'); });
  else if (a === 'utosoba') { const s = ut[el.dataset.f], id = el.dataset.c; if (s.has(id)) { s.delete(id); delete ut.broj[id]; } else s.add(id); uskladiUt(); }
  else if (a === 'utkom') { const c = el.parentElement.dataset.c; ut.broj[c] = Math.min(50, Math.max(1, kom(ut, c) + +el.dataset.d)); uskladiUt(); }
  else if (a === 'tjdv') { tjDv = el.dataset.f; render(); }
  else if (a === 'tjnav') { const n = +el.dataset.n; tjPon = n ? pomak(tjPon, n) : ponedjeljak(TODAY); tjDan = tjPon === ponedjeljak(TODAY) ? TODAY : tjPon; render(); view.querySelector(`[data-act=tjnav][data-n="${n}"]`).focus({ preventScroll: true }); }
  else if (a === 'tjdan') { const d = el.dataset.d; if (d) tjDan = d; else tjRed = +el.dataset.n; render(); view.querySelector('.tj-t[aria-pressed=true]').focus({ preventScroll: true }); }
  else if (a === 'tjdodaj') dodajUKalendar(el);
  else if (a === 'tjprazno') dodajUKalendar(el, e.clientY - el.getBoundingClientRect().top);
  else if (a === 'tjut') sheetRaspored(el.dataset.c);
  else if (a === 'tjtr') el.closest('[data-uredi]') ? sheetTermin(el.dataset.c) : sheetTrening(el.dataset.c, el.dataset.d);
  else if (a === 'tjdolasci') sheetDolasci(el.dataset.c, el.dataset.d);
  else if (a === 'tjupis') { const { k, d } = el.dataset; closeSheet(); izKal = d; go('trening-' + k); }
  else if (a === 'tjutbrisi') sheetBrisiRaspored(el.dataset.c);
  else if (a === 'tjzap') { closeSheet(); go('utakmica-' + el.dataset.c.toLowerCase()); }
  else if (a === 'tjigra') dodajIgru();
  else if (a === 'tjigrabrisi') { crtajIgre(citajIgre().filter((_, i) => i !== +el.dataset.i)); sheet.querySelector('[data-act=tjigra]').focus(); }
  else if (a === 'tjtbrisi') sheetBrisiTermin(el.dataset.c);
  else if (a === 'tjizmjena') busy(el, async () => { await api.saveSlotChange({ termin: el.dataset.c, datum: el.dataset.d, [el.dataset.v]: true }); closeSheet(); render(); toast(el.dataset.v === 'otkazan' ? 'Termin je otkazan.' : 'Vraćen je redovni termin.'); });
  else if (a === 'utspremi') spremiUt(el);
  else if (a === 'utbrisi') sheetBrisiUt(el.dataset.c);
  else if (a === 'pfilter') { pGrupa = el.dataset.f; render(); }
  else if (a === 'efilter') { eFilter = el.dataset.f; render(); }
  else if (a === 'trial') sheetTrial(el.dataset.g, el.dataset.from === 'trening');
  else if (a === 'mode') { gMode = el.dataset.m; render(); }
  else if (a === 'sort') { const k = el.dataset.k, sl = $('.scroll')?.scrollLeft || 0; tSort = { k, d: tSort.k === k ? -tSort.d : 1 }; render(); const sc = $('.scroll'); if (sc) sc.scrollLeft = sl; }
  else if (a === 'rfilter') { rFilter = el.dataset.f; render(); }
  else if (a === 'regdone') busy(el, async () => { await api.registered(el.dataset.r); toast(`Označeno kao upisano u Som Sport. Dijete je sada aktivni član. Obavijest ide treneru i na ${KLUB_MAIL}${PREGLED}.`); render(); });
  else if (a === 'copyv') {
    const r = db.registracije.find(x => x.id === el.dataset.r), v = somFields(clan(r.clan), grupa(r.grupa))[+el.dataset.i][1];
    navigator.clipboard.writeText(v).then(() => { el.textContent = 'Kopirano'; setTimeout(() => { el.textContent = 'Kopiraj'; }, 1500); },
      () => toast('Preglednik nije dopustio kopiranje; označite tekst i kopirajte ga ručno.'));
  }
  else if (a === 'status') sheetStatus(el.dataset.c, el.dataset.g);
  else if (a === 'pick') sheet.querySelectorAll('[data-act=pick]').forEach(b => b.setAttribute('aria-pressed', b === el));
  else if (a === 'pickg') el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true');
  else if (a === 'close') closeSheet();
  else if (a === 'obavijesti') sheetObavijesti(el.dataset.k);
  else if (a === 'pravila') sheetPravila();
  else if (a === 'adduser') sheetUser();
  else if (a === 'edituser') sheetUser(el.dataset.e);
  else if (a === 'signout') busy(el, async () => { const n = await api.signOutUser(el.dataset.e); closeSheet(); toast(n ? 'Korisnik je odjavljen sa svih uređaja.' : 'Korisnik nije bio prijavljen ni na jednom uređaju.'); });
  else if (a === 'me') go('vise');
  else if (a === 'login') { el.disabled = true; server.login(); }
  else if (a === 'retry') boot();
  else if (a === 'refresh') reload(true);
  else if (a === 'logout') { server.logout(); vLogin('Odjavljeni ste.'); }
  else if (a === 'newexcuse') sheetExcuse();
  else if (a === 'makeexcuse') sheetMakeExcuse(el.dataset.c, el.dataset.g);
  else if (a === 'switch') sheetSwitch();
  else if (a === 'asuser') { setUser(db.korisnici.find(u => u.email === el.dataset.e)); showUser(); closeSheet(); gFilter = 'aktivni'; search = ''; eFilter = eGrupa = eTrazi = lFilter = ''; toast(`Prikaz za: ${user.ime} (${user.uloga})`); go('pocetna'); }
  else if (a === 'opengrp') { const open = el.getAttribute('aria-expanded') !== 'true'; el.setAttribute('aria-expanded', open); $('#gl-' + el.dataset.g).hidden = !open; }
  else if (a === 'pickc') { ePick.has(el.dataset.c) ? ePick.delete(el.dataset.c) : ePick.set(el.dataset.c, el.dataset.g); syncPick(); }
  else if (a === 'pickgrp') {
    const ks = [...sheet.querySelectorAll(`[data-act=pickc][data-g="${el.dataset.g}"]:not([data-gost])`)].map(b => b.dataset.c);
    const all = ks.every(k => ePick.has(k));
    ks.forEach(k => all ? ePick.delete(k) : ePick.has(k) || ePick.set(k, el.dataset.g)); syncPick();
  }
  else if (a === 'savest') {
    const s = sheet.querySelector('[data-act=pick][aria-pressed=true]')?.dataset.s;
    const m = db.clanstva.find(x => x.clan === el.dataset.c && x.grupa === el.dataset.g);
    if (!s || s === m.status) return closeSheet();
    busy(el, async () => {
      await api.changeStatus(el.dataset.c, el.dataset.g, s, $('#st-nap').value.trim());
      closeSheet(); toast(`Status spremljen. Obavijest ide administratoru i na ${KLUB_MAIL}${PREGLED}.`); render();
    });
  }
  else if (a === 'toggle') { const id = el.dataset.c, o = id in tmp.p ? tmp.p : tmp.g; o[id] = !o[id]; skica(); el.setAttribute('aria-pressed', o[id]); $('#cnt').textContent = brojac(); }
  else if (a === 'allin' || a === 'allout') { for (const k in tmp.p) tmp.p[k] = a === 'allin'; if (a === 'allout') for (const k in tmp.g) tmp.g[k] = false; skica(); render(); }
  else if (a === 'savetr') {
    const datum = $('#trening-datum').value;
    if (!datum || datum > TODAY) return toast('Upišite datum treninga, npr. ' + fmt(TODAY) + ' Datum ne može biti u budućnosti.');
    busy(el, async () => {
      const bilo = new Set(el.dataset.t ? attendance(el.dataset.t).map(d => d.c) : []);
      await api.saveTraining({ id: el.dataset.t, datum, grupa: el.dataset.g }, [...Object.entries(tmp.p), ...Object.entries(tmp.g).filter(([c, p]) => p || bilo.has(c))]);
      mem.del(K_SKICA); tmp = null; toast('Dolasci spremljeni.'); go(izKal ? 'kalendar-' + izKal : 'grupa-' + el.dataset.g.toLowerCase());
    });
  }
  else if (a === 'approve') busy(el, () => approve(el.dataset.z));
  else if (a === 'fixexcuse') sheetFix(el.dataset.z, el.dataset.i);
  else if (a === 'reject') busy(el, async () => { await api.rejectExcuse(el.dataset.z); toast('Zahtjev odbijen. Trener dobiva obavijest' + PREGLED + '.'); render(); });
  else if (a === 'pdf') busy(el, () => openPdf(el.dataset.i), 'Otvaram…');
  else if (a === 'savepdf') saveFile(pdfFile);
  else if (a === 'sharepdf') shareFile(pdfFile);
  else if (a === 'izvoz') izvezi(el.dataset.v);
  else if (a === 'izvoztr') sheetTreninzi(el.dataset.g);
  else if (a === 'razdoblje') { const [od, do_] = razdoblje(el.dataset.v, trainingsOf($('#f-tr').dataset.g).at(-1).datum); postaviDatum('tr-od', od); postaviDatum('tr-do', do_); }
  else if (a === 'fee') sheetFee(el.dataset.c);
  else if (a === 'move') sheetMove(el.dataset.c, el.dataset.g);
  else if (a === 'medical') sheetMedical();
  else if (a === 'lfilter') { lFilter = el.dataset.f; render(); }
  else if (a === 'ob') el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true');
  else if (a === 'obspoji' || a === 'obnitko') {
    const djeca = [...el.closest('[data-skupina]').querySelectorAll('[data-act=ob]')], spoji = a === 'obspoji';
    const ids = djeca.filter(b => spoji ? b.getAttribute('aria-pressed') === 'true' : fee(b.dataset.c).red === '').map(b => b.dataset.c);
    if (spoji && ids.length < 2) return toast('Označite barem dvoje djece iste obitelji.');
    busy(el, async () => { await api.linkFamily(ids, spoji); render(); toast(spoji ? 'Obitelj je povezana.' : 'Spremljeno: nisu u rodu.'); });
  }
  else if (a === 'spick') { const id = el.dataset.c; sPick.has(id) ? sPick.delete(id) : sPick.add(id); el.setAttribute('aria-pressed', sPick.has(id)); $('#s-gumb').textContent = sGumb(); }
  else if (a === 'sgod') { const ids = sDjeca().filter(m => m.c.dob.slice(0, 4) === el.dataset.v).map(m => m.clan), svi = ids.every(id => sPick.has(id)); ids.forEach(id => svi ? sPick.delete(id) : sPick.add(id)); render(); }
  else if (a === 'spremjesti') sheetMoveMany();
  else if (a === 'snova') sheetSeason();
});
document.addEventListener('input', e => {
  if (e.target.id === 'trazi') { search = e.target.value; const pos = e.target.selectionStart; vGroups(); const i = $('#trazi'); i.focus(); i.setSelectionRange(pos, pos); }
  if (e.target.id === 'isp-trazi') { eTrazi = e.target.value; const pos = e.target.selectionStart; render(); const i = $('#isp-trazi'); i.focus(); i.setSelectionRange(pos, pos); }
  if (e.target.id === 'isp-grupa') { eGrupa = e.target.value; render(); $('#isp-grupa').focus(); }
  if (e.target.id === 's-iz') { sIz = e.target.value; sPick = new Set(); render(); }
  if (e.target.id === 's-u') { sU = e.target.value; $('#s-gumb').textContent = sGumb(); }
  if (e.target.id === 'e-razlog') excusePreview();
  if (e.target.id === 'ut-prot' && ut) ut.protivnik = e.target.value;
  if (e.target.dataset.kom && ut) { ut.broj[e.target.dataset.kom] = Math.min(50, Math.max(1, Math.floor(+e.target.value) || 1)); uskladiUt(); }
  if (e.target.id === 'ut-natj' && ut) { ut.natjecanje = e.target.value; render(); $('#ut-natj').focus(); }
  if (e.target.id === 'k2-da') { const p = $('#k2-polja'); p.hidden = p.disabled = !e.target.checked; if (e.target.checked) $('#f-k2ime').focus(); }
  const multi = e.target.closest?.('details.multi');
  if (multi) multi.querySelector('summary').textContent = [...multi.querySelectorAll('input:checked')].map(i => db.rpGrupe.find(g => g.id === i.value).kratko).join(', ') || 'Nije prijavljen';
});
document.addEventListener('change', e => {
  if (e.target.id === 'e-datum') excusePreview();
  if (e.target.closest?.('#f-tj')) uskladiTj(e.target);
  if (e.target.id === 'ut-datum' && ut) ut.datum = e.target.value;
  if (e.target.dataset.kom && ut) e.target.value = kom(ut, e.target.dataset.kom);
  if (e.target.id === 'tr-od' || e.target.id === 'tr-do') brojTreninga();
  if (e.target.id === 'trening-datum' && tmp) {
    tmp.datum = e.target.value; skica();
    const gid = view.querySelector('[data-act=savetr]').dataset.g;
    view.querySelectorAll('.att').forEach(b => { const s = b.querySelector('small'); s.textContent = attOpis(b.dataset.c, s.dataset.s, gid); s.hidden = !s.textContent; });
  }
});
document.addEventListener('toggle', e => { const id = e.target.dataset?.som; if (id) somOtvoren[e.target.open ? 'add' : 'delete'](id); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !bg.hidden) closeSheet(); });
// S kartice ili obrasca otvorenog s popisa na početnoj tipka natrag vodi na isti popis, na isto mjesto i s istim filtrom.
let clanOd = '', popisY = 0;
const PODSTRANICA = /^(clan|uredi|registracija|ispricnica)-/, hashOd = url => new URL(url).hash.slice(1).toLowerCase();
$('#main').addEventListener('scroll', () => { zalijepi(); if (Object.hasOwn(POPISI, location.hash.slice(1))) popisY = $('#main').scrollTop; }, { passive: true });
addEventListener('hashchange', e => {
  const od = hashOd(e.oldURL), natrag = Object.hasOwn(POPISI, hashOd(e.newURL)) && PODSTRANICA.test(od), y = natrag ? popisY : 0;
  if (Object.hasOwn(POPISI, od)) clanOd = od; else if (!PODSTRANICA.test(od)) clanOd = '';
  if (!natrag && Object.hasOwn(POPISI, hashOd(e.newURL))) { pGrupa = 'sve'; popisY = 0; }
  render(); $('#main').scrollTop = y;
});

/* ---------- Pokretanje ---------- */
const shell = on => document.body.classList.toggle('bez-izbornika', !on);
function vLogin(msg) {
  shell(false);
  view.classList.remove('wide');
  view.innerHTML = `<div class="ulaz"><img src="img/logo.webp" width="144" height="144" alt="">
    <h1>Prijava</h1><p class="meta">Za trenere i administratore kluba. Prijavite se Google računom koji ste dali administratoru.</p>
    ${msg ? `<div class="banner"><span>${esc(msg)}</span></div>` : ''}
    <button class="btn red" data-act="login">Prijava s Googleom</button>
    <p class="muted" style="font-size:14px">Prijava na ovom uređaju vrijedi 30 dana.</p></div>`;
}
function vWait(msg, err) {
  shell(false);
  view.innerHTML = `<div class="ulaz"><img src="img/logo.webp" width="144" height="144" alt="">
    <p class="meta" role="status">${esc(msg)}</p>${err ? '<button class="btn red" data-act="retry">Pokušaj ponovno</button>' : '<div class="kruzi" aria-hidden="true"></div>'}</div>`;
}
let loadedAt = 0;
function open() { loadedAt = Date.now(); shell(true); showUser(); render(); }
async function boot() {
  if (!LIVE) { demo.loadDemo(); setUser(db.korisnici[0]); $('#podnaslov').textContent = 'Pregled s izmišljenim podacima'; return open(); }
  vWait('Učitavam podatke…');
  try {
    if (await server.finishLogin()) return open();
    if (!server.loggedIn()) return vLogin();
    await server.refresh();
    open();
  } catch (e) {
    if (e.kod === 'prijava' || e.kod === 'pristup') { server.forget(); vLogin(e.message); }
    else { if (!e.kod) console.error(e); vWait(e.kod ? e.message : 'Učitavanje nije uspjelo.', true); }
  }
}
// Osvježavanje u pozadini nikad ne prekida unos koji je u tijeku.
const editing = () => sending > 0 || !bg.hidden || Boolean(tmp) || Boolean(ut) || /^(uredi|registracija)-/.test(location.hash.slice(1)) || (location.hash === '#sezona' && sPick.size > 0) || ['trazi', 'isp-trazi'].includes(document.activeElement?.id);
window.kkrZauzeto = editing; // verzija.js ne učitava novu verziju usred unosa
async function reload(manual) {
  if (manual) toast('Osvježavam podatke…');
  try { await server.refresh(); loadedAt = Date.now(); showUser(); if (!editing()) render(); if (manual) toast('Podaci su osvježeni.'); }
  catch (e) { if (e.kod === 'prijava') { server.forget(); closeSheet(); vLogin(e.message); } else if (manual) toast(e.message); }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !db) return;
  if (iso(new Date()) !== TODAY && !editing()) return location.reload(); // novi dan: izračuni ovise o datumu
  if (LIVE && server.loggedIn() && Date.now() - loadedAt > 3e5 && !editing()) reload();
});
boot();
