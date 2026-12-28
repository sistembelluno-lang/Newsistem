// Estratto di mappa (CXF, DXF, PDF) sovrapposto alla planimetria di progetto
const test = require('node:test');
const assert = require('node:assert');
const ES = require('./carica');
const E = ES.estratto, G = ES.geo;

// Piccolo foglio di mappa: griglia di particelle 40×30 m numerate, in coordinate «catastali»
const foglio = (x0, y0) => {
  const part = []; let n = 100;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
    const x = x0 + c * 40 + (r % 2) * 7, y = y0 + r * 30;
    part.push({ map: String(n++), fg: '12', mp: [[[[x, y], [x + 40, y], [x + 40, y + 30], [x, y + 30]]]] });
  }
  return part;
};
const cxf = part => {
  const L = ['MAPPA', 'G224_001200', 'SCALA ORIGINARIA', '2000'];
  part.forEach(p => { const r = p.mp[0][0]; L.push('BORDO', p.map, '1.0', '0', String(r[0][0] + 20), String(r[0][1] + 15), String(r[0][0] + 20), String(r[0][1] + 15), '0', String(r.length)); r.forEach(q => L.push(String(q[0]), String(q[1]))); });
  L.push('BORDO', 'STRADA', '1', '0', '0', '0', '0', '0', '0', '4', '0', '0', '1', '0', '1', '1', '0', '1');
  L.push('TESTO', 'Fontana', '2', '0', '10', '10', 'FIDUCIALE', '12', 'PF12/0010/G224', '5', '5', '6', '6', 'EOF');
  return L.join('\r\n');
};

test('CXF: foglio, particelle con numero, strade a parte, record sconosciuti saltati', () => {
  const r = E.leggiCxf(cxf(foglio(1000, 5000)));
  assert.equal(r.fogli[0].fg, '12'); assert.equal(r.fogli[0].comune, 'G224'); assert.equal(r.fogli[0].scala, 2000);
  assert.equal(r.part.length, 20); assert.equal(r.altri.length, 1); assert.equal(r.testi[0].t, 'Fontana');
  assert.ok(Math.abs(G.areaMP(r.part[0].mp) - 1200) < 1e-6);
});

test('CXF: bordo con isola (buco)', () => {
  const t = ['MAPPA', 'A001_000300', 'SCALA ORIGINARIA', '1000', 'BORDO', '7', '1', '0', '0', '0', '1', '1', '1', '8', '4',
    '0', '0', '10', '0', '10', '10', '0', '10', '4', '4', '6', '4', '6', '6', '4', '6', 'EOF'].join('\n');
  const r = E.leggiCxf(t);
  assert.equal(r.fogli[0].fg, '3');
  assert.ok(Math.abs(G.areaMP(r.part[0].mp) - 96) < 1e-6);
});

test('allineamento: ritrova spostamento, rotazione e scala anche con numeri letti male e particelle tagliate', () => {
  const estr = foglio(1000, 5000);
  // progetto: stesso foglio ruotato di 23°, scala 0,5 (scala della tavola sbagliata), spostato; tre numeri sbagliati,
  // due particelle tagliate dalla cornice, una mancante
  const Tv = [0.5 * Math.cos(0.4), 0.5 * Math.sin(0.4), -300, 120];
  const proj = estr.map(p => ({ map: p.map, mp: E.trasformaMP(Tv, p.mp) }));
  proj[3].map = '8103'; proj[7].map = '777'; proj[11].map = '1';
  proj[0].mp = G.intersezione(proj[0].mp, [[[[-1e4, -1e4], [1e4, -1e4], [1e4, E.baricentro(proj[0].mp)[1]], [-1e4, E.baricentro(proj[0].mp)[1]]]]]);
  proj.splice(15, 1);
  const r = E.allinea(proj, estr);
  assert.ok(r, 'allineato');
  assert.ok(r.n >= 14, 'particelle in comune: ' + r.n);
  assert.ok(Math.abs(E.scala(r.T) - 0.5) < 0.005, 'scala ' + E.scala(r.T));
  assert.ok(Math.abs(E.rotazione(r.T) - 0.4 * 180 / Math.PI) < 0.3, 'rotazione ' + E.rotazione(r.T));
  const q = E.applicaPunto(r.T, [1000, 5000]), v = E.applicaPunto(Tv, [1000, 5000]);
  assert.ok(Math.hypot(q[0] - v[0], q[1] - v[1]) < 0.3, 'posizione');
});

test('applica: le aree d\'intervento prendono foglio e mappale dall\'estratto, e i numeri sbagliati sono segnalati', () => {
  const estr = foglio(0, 0), T = [1, 0, 50, 50];
  const proj = estr.map(p => ({ map: p.map, fg: '', k: ES.analisi.chiave('', p.map), mp: E.trasformaMP(T, p.mp) }));
  proj[6].map = '9106'; // letto male
  // fascia di esproprio orizzontale alta 10 m attraverso la seconda fila
  const fascia = [[[[40, 85], [300, 85], [300, 95], [40, 95]]]];
  const g = { part: proj, pezzi: [{ id: 'x', tipo: 'espr', mp: fascia, a: G.areaMP(fascia), fg: '', map: '?', k: null }], etich: [], sfondo: [], bbox: [0, 0, 300, 200] };
  const r = E.applica(g, { part: estr, altri: [] }, T);
  const per = {}; r.geo.pezzi.forEach(z => { per[z.map] = (per[z.map] || 0) + z.a; });
  assert.ok(per['106'] > 0 && per['107'] > 0, JSON.stringify(per));
  assert.ok(r.geo.pezzi.filter(z => z.da === 'estratto').every(z => z.fg === '12'));
  assert.ok(Math.abs(Object.values(per).reduce((s, v) => s + v, 0) - 2600) < 0.5, 'superficie totale conservata');
  assert.ok(r.differenze.some(d => d.letto === '9106' && d.estratto === '106'));
});
