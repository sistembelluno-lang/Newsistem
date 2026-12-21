// Allegati con l'elenco delle ditte: Excel con celle unite, LibreOffice, tabelle Word, PDF con testo
const test = require('node:test');
const assert = require('node:assert');
const ES = require('./carica');
const T = ES.tab, C = ES.cat, O = ES.office;
const te = s => s;
const zip = o => O.zip(Object.entries(o).map(([name, data]) => ({ name, data })));

test('Excel: celle unite in verticale ripetono il valore (numero di ditta, foglio)', async () => {
  const x = zip({
    '[Content_Types].xml': te('<?xml version="1.0"?><Types/>'),
    'xl/workbook.xml': te('<workbook><sheets><sheet name="Ditte" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': te('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': te('<worksheet><sheetData>' +
      '<row r="1"><c r="A1" t="inlineStr"><is><t>N. ditta</t></is></c><c r="B1" t="inlineStr"><is><t>Foglio</t></is></c><c r="C1" t="inlineStr"><is><t>Mappale</t></is></c><c r="D1" t="inlineStr"><is><t>Intestatari</t></is></c></row>' +
      '<row r="2"><c r="A2"><v>1</v></c><c r="B2"><v>12</v></c><c r="C2"><v>100</v></c><c r="D2" t="inlineStr"><is><t>ROSSI MARIO RSSMRA50B01A757X Proprieta\' 1/1</t></is></c></row>' +
      '<row r="3"><c r="C3"><v>101</v></c></row>' +
      '</sheetData><mergeCells count="3"><mergeCell ref="A2:A3"/><mergeCell ref="B2:B3"/><mergeCell ref="D2:D3"/></mergeCells></worksheet>')
  });
  const r = await T.xlsx(x.buffer);
  assert.deepEqual(r.fogli[0].righe[2].slice(0, 3), [1, 12, 101]);
  const imp = C.importaTabella(r.fogli[0].righe);
  assert.equal(imp.particelle.length, 2); assert.ok(imp.particelle.every(p => p.fg === '12'));
  assert.equal(imp.ditte.length, 1);
});

test('LibreOffice .ods: celle ripetute e unite', async () => {
  const c = (v, extra = '') => `<table:table-cell office:value-type="string"${extra}><text:p>${v}</text:p></table:table-cell>`;
  const n = (v, extra = '') => `<table:table-cell office:value-type="float" office:value="${v}"${extra}><text:p>${v}</text:p></table:table-cell>`;
  const x = zip({ 'content.xml': te('<office:document-content><office:body><office:spreadsheet><table:table table:name="Piano">' +
    `<table:table-row>${c('Foglio')}${c('Mappale')}${c('Sup')}</table:table-row>` +
    `<table:table-row>${n(5, ' table:number-rows-spanned="2"')}${n(7)}${n(250)}<table:table-cell table:number-columns-repeated="1000"/></table:table-row>` +
    `<table:table-row><table:covered-table-cell/>${n(8)}${n(90)}</table:table-row>` +
    '<table:table-row table:number-rows-repeated="1048000"><table:table-cell table:number-columns-repeated="1024"/></table:table-row>' +
    '</table:table></office:spreadsheet></office:body></office:document-content>') });
  const r = await T.ods(x.buffer);
  assert.deepEqual(r.fogli[0].righe, [['Foglio', 'Mappale', 'Sup'], [5, 7, 250], [5, 8, 90]]);
});

test('Word: tabella dell\'elenco ditte con unione verticale e più righe nella cella', async () => {
  const tc = (t, extra = '') => `<w:tc><w:tcPr>${extra}</w:tcPr>${String(t).split('\n').map(p => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join('')}</w:tc>`;
  const x = zip({ 'word/document.xml': te('<w:document><w:body><w:p><w:r><w:t>Elenco ditte</w:t></w:r></w:p><w:tbl>' +
    `<w:tr>${tc('Ditta')}${tc('Foglio')}${tc('Mappale')}${tc('Intestatari')}</w:tr>` +
    `<w:tr>${tc('1', '<w:vMerge w:val="restart"/>')}${tc('3')}${tc('45')}${tc('BIANCHI ANNA\nnata a FELTRE il 02/03/1960\nBNCNNA60C42D530X Proprieta\' 1/1', '<w:vMerge w:val="restart"/>')}</w:tr>` +
    `<w:tr>${tc('', '<w:vMerge/>')}${tc('3')}${tc('46')}${tc('', '<w:vMerge/>')}</w:tr>` +
    '</w:tbl></w:body></w:document>') });
  const r = await T.docx(x.buffer);
  const imp = C.importaTabella(r.fogli[0].righe);
  assert.equal(imp.particelle.length, 2); assert.equal(imp.ditte.length, 1);
  const o = imp.ditte[0].intest[0]; assert.equal(o.cf, 'BNCNNA60C42D530X'); assert.equal(o.natoA, 'FELTRE');
});

test('PDF con testo: colonne dalla riga d\'intestazione, intestatari su più righe uniti', () => {
  const it = (x, y, t) => ({ x, y, w: t.length * 5, h: 9, t });
  const pag = [it(40, 800, 'N. ditta'), it(100, 800, 'Foglio'), it(150, 800, 'Mappale'), it(210, 800, 'Intestatari'), it(420, 800, 'Sup. mq'),
    it(45, 780, '1'), it(105, 780, '7'), it(155, 780, '210'), it(210, 780, 'VERDI LUCA'), it(420, 780, '1250'),
    it(210, 769, 'nato a BELLUNO il 05/06/1970'), it(210, 758, 'VRDLCU70H05A757Z Proprieta\' 1/2'),
    it(210, 747, 'VERDI ELENA'), it(210, 736, 'VRDLNE72A41A757C Proprieta\' 1/2'),
    it(45, 715, '2'), it(105, 715, '7'), it(155, 715, '211'), it(210, 715, 'NERI SRL con sede in FELTRE'), it(420, 715, '300'),
    it(210, 704, '01234567890 Proprieta\' 1/1')];
  const r = T.pdfTabella([pag], C.CAMPI), righe = r.fogli[0].righe;
  assert.equal(righe.length, 3);
  const imp = C.importaTabella(righe);
  assert.equal(imp.particelle.length, 2); assert.equal(imp.ditte.length, 2);
  const d1 = imp.ditte.find(d => d.intest.length === 2); assert.ok(d1, 'la ditta 1 ha due intestatari');
  assert.equal(imp.particelle.find(p => p.map === '210').sup, 1250);
});
