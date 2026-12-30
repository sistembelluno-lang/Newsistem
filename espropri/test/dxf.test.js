// Lettura DXF: tratteggi, curve, oggetti specchiati, blocchi annidati, layer spenti, spazio carta, linee quasi chiuse
const test = require('node:test');
const assert = require('node:assert');
const ES = require('./carica');
const D = ES.dxf, A = ES.analisi, G = ES.geo;

// Piccolo scrittore di DXF per le prove: ogni entità è una lista di coppie [codice, valore]
const dxf = ({ layers = [], blocchi = [], ent = [] }) => {
  const o = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER'];
  layers.forEach(([n, c, f]) => o.push('0', 'LAYER', '2', n, '70', String(f || 0), '62', String(c)));
  o.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'BLOCKS');
  blocchi.forEach(b => { o.push('0', 'BLOCK', '2', b.nome, '10', String(b.base[0]), '20', String(b.base[1])); b.ent.forEach(e => e.forEach(([c, v]) => o.push(String(c), String(v)))); o.push('0', 'ENDBLK'); });
  o.push('0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  ent.forEach(e => e.forEach(([c, v]) => o.push(String(c), String(v))));
  o.push('0', 'ENDSEC', '0', 'EOF');
  return o.join('\n');
};
const lw = (layer, pts, chiusa = true, extra = []) => [[0, 'LWPOLYLINE'], [8, layer], ...extra, [90, pts.length], [70, chiusa ? 1 : 0], ...pts.flatMap(p => [[10, p[0]], [20, p[1]], ...(p[2] ? [[42, p[2]]] : [])])];
const txt = (layer, x, y, t, extra = []) => [[0, 'TEXT'], [8, layer], [10, x], [20, y], [40, 1], [1, t], ...extra];
const rett = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const area = p => Math.abs(G.areaAnello(p.pts));

test('tratteggio con buco: area esterna meno quella interna', () => {
  const h = [[0, 'HATCH'], [8, 'ESPROPRIO'], [10, 0], [20, 0], [2, 'SOLID'], [70, 1], [71, 0], [91, 2],
    [92, 3], [72, 0], [73, 1], [93, 4], ...rett(0, 0, 20, 10).flatMap(p => [[10, p[0]], [20, p[1]]]), [97, 0],
    // buco fatto di lati: due segmenti e un semicerchio
    [92, 16], [93, 3], [72, 1], [10, 5], [20, 3], [11, 9], [21, 3], [72, 2], [10, 9], [20, 5], [40, 2], [50, 270], [51, 90], [73, 1], [72, 1], [10, 9], [20, 7], [11, 5], [21, 7], [97, 0],
    [75, 0], [76, 1], [98, 1], [10, 1], [20, 1]];
  const d = D.leggi(dxf({ ent: [h, lw('PARTICELLE', rett(0, 0, 20, 10)), txt('PARTICELLE', 1, 1, '12')] }));
  assert.equal(d.poli.filter(p => p.anelli).length, 1);
  const g = A.importaDxf(d, { fg: '3' });
  const tot = g.pezzi.reduce((s, z) => s + z.a, 0);
  assert.ok(Math.abs(tot - (200 - (16 + Math.PI * 2))) < 0.05, 'area ' + tot);
  assert.equal(g.pezzi[0].k, '3|12');
});

test('cerchio con estrusione rovesciata (specchiato in CAD) e grandi archi precisi', () => {
  const d = D.leggi(dxf({ ent: [[[0, 'CIRCLE'], [8, 'X'], [10, 50], [20, 10], [40, 5], [210, 0], [220, 0], [230, -1]],
    [[0, 'ARC'], [8, 'X'], [10, 0], [20, 0], [40, 500], [50, 0], [51, 10]]] }));
  const c = d.poli[0], cx = c.pts.reduce((s, p) => s + p[0], 0) / c.pts.length;
  assert.ok(Math.abs(cx + 50) < 0.01, 'centro specchiato in x = -50, non ' + cx);
  // corda massima: l'errore dall'arco vero resta sotto 1 cm
  const a = d.poli[1].pts; for (let i = 1; i < a.length; i++) { const m = [(a[i][0] + a[i - 1][0]) / 2, (a[i][1] + a[i - 1][1]) / 2]; assert.ok(500 - Math.hypot(m[0], m[1]) < 0.011); }
});

test('spline ed ellisse diventano linee', () => {
  const sp = [[0, 'SPLINE'], [8, 'S'], [70, 8], [71, 2], [72, 6], [73, 3], [40, 0], [40, 0], [40, 0], [40, 1], [40, 1], [40, 1], [10, 0], [20, 0], [10, 5], [20, 10], [10, 10], [20, 0]];
  const el = [[0, 'ELLIPSE'], [8, 'S'], [10, 0], [20, 0], [11, 10], [21, 0], [40, 0.5], [41, 0], [42, 2 * Math.PI]];
  const d = D.leggi(dxf({ ent: [sp, el] }));
  const s = d.poli[0].pts; assert.deepEqual(s[0], [0, 0]); assert.deepEqual(s[s.length - 1], [10, 0]);
  const mid = s[Math.floor(s.length / 2)]; assert.ok(Math.abs(mid[0] - 5) < 0.2 && Math.abs(mid[1] - 5) < 0.2, 'metà curva quadratica in (5,5)');
  assert.ok(d.poli[1].chiusa); assert.ok(Math.abs(area(d.poli[1]) - Math.PI * 10 * 5) < 0.5);
});

test('blocchi annidati, ruotati e definiti dopo l\'uso; layer 0 prende il layer dell\'inserimento', () => {
  const d = D.leggi(dxf({ blocchi: [
    { nome: 'ESTERNO', base: [0, 0], ent: [[[0, 'INSERT'], [8, '0'], [2, 'QUADRO'], [10, 10], [20, 0]]] },
    { nome: 'QUADRO', base: [0, 0], ent: [lw('0', rett(0, 0, 2, 1)), txt('0', 0.5, 0.2, '7')] }
  ], ent: [[[0, 'INSERT'], [8, 'PARTICELLE'], [2, 'ESTERNO'], [10, 100], [20, 100], [50, 90]]] }));
  assert.equal(d.poli.length, 1); assert.equal(d.poli[0].layer, 'PARTICELLE');
  const b = G.bboxPts(d.poli[0].pts);
  assert.deepEqual(b.map(v => Math.round(v * 1000) / 1000), [99, 110, 100, 112]);
  assert.equal(d.testi[0].layer, 'PARTICELLE'); assert.equal(Math.round(d.testi[0].rot), 90);
});

test('spazio carta, entità invisibili e layer spenti non si usano', () => {
  const d = D.leggi(dxf({ layers: [['VECCHIO', -3], ['GELATO', 2, 1], ['PARTICELLE', 7]], ent: [
    lw('PARTICELLE', rett(0, 0, 10, 10)), lw('PARTICELLE', rett(0, 0, 400, 300), true, [[67, 1]]),
    lw('VECCHIO', rett(0, 0, 5, 5)), lw('GELATO', rett(0, 0, 5, 5)), txt('PARTICELLE', 4, 4, '5', [[60, 1]]), txt('PARTICELLE', 4, 4, '6')] }));
  assert.equal(d.poli.filter(p => p.layer === 'PARTICELLE').length, 1);
  assert.ok(d.layers.VECCHIO.spento && d.layers.GELATO.spento && !d.layers.PARTICELLE.spento);
  assert.equal(A.ruoloLayer(d, 'VECCHIO'), 'ignora');
  assert.deepEqual(d.testi.map(t => t.t), ['6']);
});

test('testi: centro della scritta qualunque sia l\'allineamento, codici %%u tolti', () => {
  const d = D.leggi(dxf({ ent: [txt('T', 0, 0, '%%u123'), txt('T', 0, 0, '45', [[72, 2], [73, 3], [11, 10], [21, 10]]),
    [[0, 'MTEXT'], [8, 'T'], [10, 0], [20, 0], [40, 2], [71, 1], [1, '9']]] }));
  assert.equal(d.testi[0].t, '123'); assert.ok(d.testi[0].cx > 0.5 && Math.abs(d.testi[0].cy - 0.5) < 1e-9);
  assert.ok(d.testi[1].cx < 10 && d.testi[1].cy < 10);
  assert.ok(d.testi[2].cx > 0 && d.testi[2].cy < 0, 'MTEXT in alto a sinistra: il centro è in basso a destra');
});

test('particelle con linee che non arrivano al confine e numero appena fuori', () => {
  // due particelle affiancate: la linea di mezzo si ferma 10 cm prima del bordo; il numero della seconda è fuori, sotto
  const d = D.leggi(dxf({ ent: [lw('CONFINI', rett(0, 0, 20, 10)), lw('CONFINI', [[10, 0.1], [10, 10]], false),
    txt('CONFINI', 4, 5, '1'), [[0, 'TEXT'], [8, 'CONFINI'], [10, 14], [20, -1.3], [40, 1], [1, '2']]] }));
  const g = A.importaDxf(d, { fg: '1' });
  const k = g.part.map(p => p.k).sort();
  assert.deepEqual(k, ['1|1', '1|2']);
  assert.ok(g.avvisi.some(a => /appena fuori/.test(a)));
});

test('area d\'intervento disegnata con LINE: ricostruita e contata', () => {
  const L = (a, b) => [[0, 'LINE'], [8, 'ESPROPRIO'], [10, a[0]], [20, a[1]], [11, b[0]], [21, b[1]]];
  const r = rett(2, 2, 8, 6);
  const d = D.leggi(dxf({ ent: [lw('PARTICELLE', rett(0, 0, 10, 10)), txt('PARTICELLE', 1, 8, '33'), L(r[0], r[1]), L(r[1], r[2]), L(r[2], r[3]), L(r[3], [2, 2.05])] }));
  const g = A.importaDxf(d, { fg: '9' });
  assert.equal(g.pezzi.length, 1); assert.ok(Math.abs(g.pezzi[0].a - 24) < 0.2); assert.equal(g.pezzi[0].k, '9|33');
});

test('unità: millimetri dichiarati o dedotti dalle dimensioni', () => {
  assert.equal(D.fattoreMetri({ unita: 4, poli: [] }), 0.001);
  assert.equal(D.fattoreMetri({ unita: 0, poli: [{ pts: [[0, 0], [600000, 300000]] }] }), 0.001);
  assert.equal(D.fattoreMetri({ unita: 0, poli: [{ pts: [[1700000, 5100000], [1700600, 5100300]] }] }), 1);
});

test('aree confinanti con linee aperte che chiudono sulle vicine, riquadri dei testi nel tratteggio, legenda, unità in mm non credibile', () => {
  // area A chiusa 0..10 x 0..10; area B disegnata aperta sopra A (chiude sul lato superiore di A)
  const A1 = lw('Esproprio', rett(0, 0, 10, 10));
  const B1 = lw('Esproprio', [[0, 10], [0, 20], [10, 20], [10, 10]], false);
  // tratteggio su A con un riquadro di testo (bit 8) attorno al numero
  const h = [[0, 'HATCH'], [8, 'Esproprio'], [10, 0], [20, 0], [2, 'ANSI31'], [70, 0], [71, 1], [91, 2],
    [92, 7], [72, 0], [73, 1], [93, 4], ...rett(0, 0, 10, 10).flatMap(p => [[10, p[0]], [20, p[1]]]), [97, 0],
    [92, 9], [72, 0], [73, 1], [93, 4], ...rett(4, 4, 6, 6).flatMap(p => [[10, p[0]], [20, p[1]]]), [97, 0],
    [75, 1], [76, 1], [98, 1], [10, 1], [20, 1]];
  // legenda: cornice, campione e scritte
  const cor = lw('Esproprio', rett(30, 0, 50, 10)), camp = lw('Esproprio', rett(32, 2, 36, 4));
  const src = dxf({ ent: [A1, B1, h, cor, camp, txt('Mappale', 5, 5, '241'), txt('Mappale', 5, 15, '239'), txt('Mappale', 32, 8, 'LEGENDA'), txt('Mappale', 37, 3, 'ESPROPRIO')] })
    .replace("'$INSUNITS', '70', '6'", '').replace('$INSUNITS\n70\n6', '$INSUNITS\n70\n4');
  const d = D.leggi(src);
  assert.equal(D.fattoreMetri(d), 1);
  const r = A.importaDxf(d, {});
  const m = {}; r.pezzi.forEach(p => { m[p.map] = (m[p.map] || 0) + p.a; });
  assert.deepEqual(Object.keys(m).sort(), ['239', '241']);
  assert.ok(Math.abs(m['241'] - 100) < 0.01, 'il riquadro del testo non è un buco: ' + m['241']);
  assert.ok(Math.abs(m['239'] - 100) < 0.01);
});

test('esempio base e tipologico dello standard: si leggono senza avvisi', () => {
  const d = D.leggi(ES.standard.dxf({ base: true }));
  const r = A.importaDxf(d, {});
  assert.deepEqual(r.avvisi, []);
  assert.equal(r.part.length, 5);
  const m = {}; r.pezzi.forEach(p => { m[p.tipo + ' ' + p.map] = Math.round((m[p.tipo + ' ' + p.map] || 0) + p.a); });
  assert.deepEqual(m, { 'espr 103': 840, 'espr 104': 840, 'espr 101': 1120, 'espr 102': 560, 'servop 100': 9, 'serv 100': 591, 'serv 101': 108, 'occ 103': 1200, 'occ 104': 1200 });
  const t = A.importaDxf(D.leggi(ES.standard.dxf({ esempio: false })), {});
  assert.equal(t.part.length + t.pezzi.length, 0);
});
