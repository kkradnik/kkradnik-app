// Nova verzija aplikacije. GitHub Pages pregledniku dopušta da datoteke 10 minuta koristi bez provjere, pa bi se nakon objave
// i uz osvježavanje stranice vidjela stara verzija ili mješavina stare i nove. Ova skripta uspoređuje učitane datoteke s objavljenima
// i, ako se razlikuju, jednom ponovno učita stranicu. Nije modul: radi i kad se aplikacija zbog takve mješavine ne može pokrenuti.
(() => {
  const K = 'kkr_verzija', prijava = /id_token=/.test(location.hash); // povratak s Google prijave ne smije se prekinuti
  const procitaj = async (u, cache) => { const r = await fetch(u, { cache }); return r.ok ? r.text() : null; };
  const ucitano = new Map();
  let zadnja = 0, nova = false;

  function osvjezi() {
    if (!nova || window.kkrZauzeto?.()) return; // unos u tijeku: čeka se prvi sljedeći prijelaz na drugi ekran
    let prije = 0;
    try { prije = +sessionStorage.getItem(K) || 0; sessionStorage.setItem(K, Date.now()); } catch { /* bez spremnika */ }
    if (Date.now() - prije > 60000) location.reload();
  }
  async function provjeri() {
    if (nova) return osvjezi();
    if (Date.now() - zadnja < 60000) return;
    zadnja = Date.now();
    try {
      // no-cache: pita poslužitelj je li se datoteka promijenila; ako nije, ništa se ne preuzima. Usput se osvježi i spremljena kopija.
      const isto = await Promise.all([...ucitano].map(async ([u, tekst]) => { const t = await procitaj(u, 'no-cache'); return t === null || t === tekst; }));
      nova = isto.includes(false);
    } catch { return; } // bez mreže
    osvjezi();
  }
  addEventListener('load', async () => {
    const nase = performance.getEntriesByType('resource').map(x => x.name).filter(u => u.startsWith(location.origin) && /\.(js|css)$/.test(u));
    try { for (const u of new Set([location.origin + location.pathname, ...nase])) { const t = await procitaj(u, 'force-cache'); if (t !== null) ucitano.set(u, t); } } catch { return; }
    if (!prijava) provjeri();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) provjeri(); });
  addEventListener('hashchange', osvjezi);
})();
