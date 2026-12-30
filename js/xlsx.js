// Mali zapisivač .xlsx datoteka: bez tuđih biblioteka, datoteka nastaje na uređaju korisnika.
const x = v => String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const slovo = n => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
const serija = s => { const [y, m, d] = s.split('-').map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5; };
const enc = new TextEncoder();
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = b => { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

function zip(files) {
  const dijelovi = [], sredisnji = [];
  let pomak = 0;
  for (const [ime, tekst] of files) {
    const n = enc.encode(ime), d = enc.encode(tekst), crc = crc32(d);
    const glava = (potpis, extra) => { // zajednička polja lokalnog i središnjeg zapisa
      const g = new DataView(new ArrayBuffer(extra ? 46 : 30));
      let p = extra ? 6 : 4;
      g.setUint32(0, potpis, true); if (extra) g.setUint16(4, 20, true);
      g.setUint16(p, 20, true); g.setUint16(p + 8, 33, true); // datum 1. 1. 1980.
      g.setUint32(p + 10, crc, true); g.setUint32(p + 14, d.length, true); g.setUint32(p + 18, d.length, true); g.setUint16(p + 22, n.length, true);
      if (extra) g.setUint32(42, pomak, true);
      return new Uint8Array(g.buffer);
    };
    sredisnji.push(glava(0x02014b50, true), n);
    dijelovi.push(glava(0x04034b50, false), n, d);
    pomak += 30 + n.length + d.length;
  }
  const kraj = new DataView(new ArrayBuffer(22)), velicina = sredisnji.reduce((s, a) => s + a.length, 0);
  kraj.setUint32(0, 0x06054b50, true); kraj.setUint16(8, files.length, true); kraj.setUint16(10, files.length, true);
  kraj.setUint32(12, velicina, true); kraj.setUint32(16, pomak, true);
  return [...dijelovi, ...sredisnji, new Uint8Array(kraj.buffer)];
}

// Izgled ćelija u slobodno složenim listovima (redni broj u cellXfs)
export const S = { zaglavlje: 1, datum: 2, tekst: 3, naslov: 4, opis: 5, zagSred: 6, broj: 7, posto: 8, dolazak: 9, zbrojT: 10, zbroj: 11, zbrojP: 12, odjeljak: 13, prelom: 14, dan: 15, zagLijevo: 16 };
// Uvjetno oblikovanje: prisutan (1) žuto, prazna ćelija sivo, postotak kao traka u ćeliji, postotak kao nijansa
export const UVJET = {
  prisutan: (a, p) => `<cfRule type="expression" dxfId="0" priority="${p}"><formula>${a.split(':')[0]}=1</formula></cfRule>`,
  prazno: (a, p) => `<cfRule type="expression" dxfId="1" priority="${p}"><formula>LEN(${a.split(':')[0]})=0</formula></cfRule>`,
  traka: (a, p) => `<cfRule type="dataBar" priority="${p}"><dataBar><cfvo type="num" val="0"/><cfvo type="num" val="1"/><color rgb="FFFFC928"/></dataBar></cfRule>`,
  nijansa: (a, p) => `<cfRule type="colorScale" priority="${p}"><colorScale><cfvo type="num" val="0.3"/><cfvo type="num" val="1"/><color rgb="FFFFFFFF"/><color rgb="FFFFC928"/></colorScale></cfRule>`
};

// Dvije vrste listova. Popis: { ime, stupci: [[naslov, vrsta]], redci: [[…]] }; vrsta: t = tekst, d = datum (2026-12-28), n = broj.
// Slobodan list: { ime, sirine, mreza: [[ćelija]], visine: { red: visina }, zamrzni: [stupaca, redaka], filtar, bezStrelica: [od, do], uvjeti: [[raspon, vrsta]], ponovi: red }; ćelija = [vrijednost, izgled, formula] ili null.
export function xlsx(listovi) {
  const tekstovi = new Map(), tekst = s => { if (!tekstovi.has(s)) tekstovi.set(s, tekstovi.size); return tekstovi.get(s); };
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const imena = listovi.map(l => l.ime.replace(/[[\]:*?/\\']/g, '-').slice(0, 31));
  const slobodan = (l, li) => {
    const sir = l.sirine.length, zadnji = slovo(sir - 1) + l.mreza.length, [zs, zr] = l.zamrzni;
    const celija = (c, a) => { if (!c) return '';
      const [v, s, f] = c, fx = f ? `<f>${x(f)}</f>` : '';
      return v === '' && !f ? `<c r="${a}" s="${s}"/>` : typeof v === 'number' ? `<c r="${a}" s="${s}">${fx}<v>${v}</v></c>` : s === S.dan && /^\d{4}-\d\d-\d\d$/.test(v) ? `<c r="${a}" s="${s}"><v>${serija(v)}</v></c>`
        : f ? `<c r="${a}" s="${s}" t="str">${fx}<v>${x(v)}</v></c>` : `<c r="${a}" s="${s}" t="s"><v>${tekst(String(v))}</v></c>`; };
    return `${XML}<worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${zadnji}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"${li ? '' : ' tabSelected="1"'}><pane xSplit="${zs}" ySplit="${zr}" topLeftCell="${slovo(zs)}${zr + 1}" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
      + `<cols>${l.sirine.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      + `<sheetData>${l.mreza.map((red, ri) => `<row r="${ri + 1}"${l.visine?.[ri + 1] ? ` ht="${l.visine[ri + 1]}" customHeight="1"` : ''}>${red.map((c, i) => celija(c, slovo(i) + (ri + 1))).join('')}</row>`).join('')}</sheetData>`
      + (l.filtar ? `<autoFilter ref="${l.filtar}">${l.bezStrelica ? Array.from({ length: l.bezStrelica[1] - l.bezStrelica[0] + 1 }, (_, i) => `<filterColumn colId="${l.bezStrelica[0] + i}" hiddenButton="1"/>`).join('') : ''}</autoFilter>` : '')
      + (l.uvjeti || []).map(([a, u], i) => `<conditionalFormatting sqref="${a}">${UVJET[u](a, i + 1)}</conditionalFormatting>`).join('')
      + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  };
  const stranice = listovi.map((l, li) => {
    if (l.mreza) return slobodan(l, li);
    const zadnji = slovo(l.stupci.length - 1) + (l.redci.length + 1);
    const celija = (v, vrsta, a) => v === '' || v === null || v === undefined ? ''
      : vrsta === 'n' && typeof v === 'number' ? `<c r="${a}" s="3"><v>${v}</v></c>`
      : vrsta === 'd' && /^\d{4}-\d\d-\d\d$/.test(v) ? `<c r="${a}" s="2"><v>${serija(v)}</v></c>`
      : `<c r="${a}" s="3" t="s"><v>${tekst(String(v))}</v></c>`;
    const sirina = (i, [n, vrsta]) => Math.min(44, Math.max(vrsta === 'd' ? 12 : 7, n.length + 4, ...l.redci.map(r => String(r[i] ?? '').length + 2)));
    return `${XML}<worksheet xmlns="${NS}"><dimension ref="A1:${zadnji}"/><sheetViews><sheetView workbookViewId="0"${li ? '' : ' tabSelected="1"'}><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
      + `<cols>${l.stupci.map((s, i) => `<col min="${i + 1}" max="${i + 1}" width="${sirina(i, s)}" customWidth="1"/>`).join('')}</cols>`
      + `<sheetData><row r="1">${l.stupci.map(([n], i) => `<c r="${slovo(i)}1" s="1" t="s"><v>${tekst(n)}</v></c>`).join('')}</row>${l.redci.map((r, ri) => `<row r="${ri + 2}">${r.map((v, i) => celija(v, l.stupci[i][1], slovo(i) + (ri + 2))).join('')}</row>`).join('')}</sheetData>`
      + `<autoFilter ref="A1:${zadnji}"/><ignoredErrors><ignoredError sqref="A1:${zadnji}" numberStoredAsText="1"/></ignoredErrors></worksheet>`;
  });
  const T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const stil = `${XML}<styleSheet xmlns="${NS}"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy\\."/><numFmt numFmtId="165" formatCode="[=1]&quot;✓&quot;;[=0]&quot;–&quot;;General"/></numFmts>`
    + '<fonts count="4"><font><sz val="10"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="10"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="14"/><name val="Arial"/><family val="2"/></font><font><sz val="10"/><color rgb="FF64605A"/><name val="Arial"/><family val="2"/></font></fonts>'
    + '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFC928"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFAF6EE"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + '<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="hair"><color rgb="FFC9C3B8"/></bottom><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF1B1A18"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="17"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left"/></xf>'
    + [[0, 2, 0, 0], [0, 3, 0, 0], [0, 1, 2, 0, 'horizontal="center" vertical="center" wrapText="1"'], [0, 0, 0, 1, 'horizontal="center" vertical="center"'], [9, 0, 0, 1, 'horizontal="center" vertical="center"'], [165, 3, 0, 1, 'horizontal="center" vertical="center"'],
      [0, 1, 0, 2], [0, 1, 0, 2, 'horizontal="center"'], [9, 1, 0, 2, 'horizontal="center"'], [0, 1, 3, 0], [0, 0, 0, 1, 'horizontal="left" vertical="center" wrapText="1"'],
      [164, 0, 0, 1, 'horizontal="left" vertical="center"'], [0, 1, 2, 0, 'horizontal="left" vertical="center"']]
      .map(([n, f, i, b, a]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${i}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${a ? ` applyAlignment="1"><alignment ${a}/></xf>` : '/>'}`).join('') + '</cellXfs>'
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="2"><dxf><font><b/><color rgb="FF1B1A18"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFFFE9A8"/><bgColor rgb="FFFFE9A8"/></patternFill></fill></dxf><dxf><fill><patternFill patternType="solid"><fgColor rgb="FFD0D0D0"/><bgColor rgb="FFD0D0D0"/></patternFill></fill></dxf></dxfs></styleSheet>';
  const files = [
    ['[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/>${stranice.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${T}sharedStrings+xml"/></Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${imena.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${listovi.map((l, i) => { const raspon = l.mreza ? l.filtar : `A1:${slovo(l.stupci.length - 1)}${l.redci.length + 1}`; return raspon ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${x(imena[i])}'!${raspon.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : ''; }).join('')}${listovi.map((l, i) => l.ponovi ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${x(imena[i])}'!$A:$B,'${x(imena[i])}'!$${l.ponovi}:$${l.ponovi}</definedName>` : '').join('')}</definedNames></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${stranice.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${stranice.length + 1}" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId${stranice.length + 2}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ['xl/styles.xml', stil],
    ['xl/sharedStrings.xml', `${XML}<sst xmlns="${NS}" uniqueCount="${tekstovi.size}">${[...tekstovi.keys()].map(s => `<si><t xml:space="preserve">${x(s)}</t></si>`).join('')}</sst>`],
    ...stranice.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, s])
  ];
  return new Blob(zip(files), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
