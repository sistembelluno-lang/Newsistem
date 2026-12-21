// Lettura «intuitiva» di una tavola PDF: PDF sintetico (pdf-lib) con legenda, particelle, aree e scala
const test = require('node:test');
const assert = require('node:assert');
const ES = require('./carica');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

let pdfjs = null;
try { pdfjs = require('pdfjs-dist/legacy/build/pdf.js'); } catch (e) { /* senza pdf.js il test si salta */ }

// 1 pt = 0,3528 mm; a scala 1:1000 1 pt² = 0,12446 m²
const PT2 = (25.4 / 72) ** 2;

async function tavola(opt = {}) {
  const doc = await PDFDocument.create(), pg = doc.addPage([600, 400]), font = await doc.embedFont(StandardFonts.Helvetica);
  const nero = rgb(0, 0, 0), rosso = rgb(1, 0, 0), verde = rgb(0, 0.8, 0), arancio = rgb(1, 0.5, 0);
  // Particelle 10 e 11: un rettangolo con una linea divisoria (linee sciolte, come nei PDF dei CAD)
  pg.drawRectangle({ x: 20, y: 20, width: 200, height: 100, borderColor: nero, borderWidth: 0.5 });
  pg.drawLine({ start: { x: 120, y: 20 }, end: { x: 120, y: 120 }, thickness: 0.5, color: nero });
  pg.drawText('10', { x: 30, y: 28, size: 8, font }); pg.drawText('11', { x: 200, y: 28, size: 8, font });
  // Esproprio a cavallo delle due particelle, occupazione sopra
  pg.drawRectangle({ x: 70, y: 45, width: 100, height: 50, color: rosso });
  pg.drawRectangle({ x: 70, y: 95, width: 100, height: 15, color: verde });
  // Servitù tratteggiata sotto l'esproprio (linee parallele a passo 10, la prima a mezzo passo dal bordo come nei CAD)
  for (let i = 0; i < 10; i++) pg.drawLine({ start: { x: 75 + i * 10, y: 30 }, end: { x: 75 + i * 10, y: 45 }, thickness: 0.3, color: arancio });
  // Numero di ditta cerchiato dentro la particella 10: non deve diventare un mappale
  pg.drawCircle({ x: 40, y: 100, size: 9, borderColor: rosso, borderWidth: 0.5 }); pg.drawText('7', { x: 37.5, y: 97, size: 8, font });
  // Legenda: simbolo a sinistra, descrizione a destra
  pg.drawText('LEGENDA', { x: 380, y: 360, size: 10, font });
  pg.drawRectangle({ x: 350, y: 330, width: 24, height: 10, color: rosso }); pg.drawText('Aree da espropriare', { x: 380, y: 332, size: 8, font });
  pg.drawRectangle({ x: 350, y: 310, width: 24, height: 10, color: verde }); pg.drawText('Occupazione temporanea', { x: 380, y: 312, size: 8, font });
  for (let i = 0; i <= 6; i++) pg.drawLine({ start: { x: 350 + i * 4, y: 290 }, end: { x: 350 + i * 4, y: 300 }, thickness: 0.3, color: arancio });
  pg.drawText('Fascia di asservimento', { x: 380, y: 292, size: 8, font });
  pg.drawRectangle({ x: 350, y: 270, width: 24, height: 10, color: rgb(0.6, 0.6, 0.6) }); pg.drawText('Aree non piu\' interessate', { x: 380, y: 272, size: 8, font });
  if (opt.scala !== false) pg.drawText('Scala 1:1000', { x: 380, y: 200, size: 8, font });
  pg.drawText('Foglio 12', { x: 230, y: 130, size: 8, font });
  return new Uint8Array(await doc.save());
}

test('PDF: legenda letta da simboli e parole (anche «non più interessate» e tratteggi)', { skip: !pdfjs }, async () => {
  const r = await ES.pdfv.leggi(pdfjs, await tavola());
  assert.strictEqual(r.scala, 1000);
  const L = ES.pdfv.legenda(r.pagine[0]);
  const per = Object.fromEntries(L.voci.map(v => [v.testo, v]));
  assert.strictEqual(per['Aree da espropriare'].ruolo, 'espr');
  assert.strictEqual(per['Aree da espropriare'].simbolo.colore, '#ff0000');
  assert.strictEqual(per['Occupazione temporanea'].ruolo, 'occ');
  assert.strictEqual(per['Fascia di asservimento'].ruolo, 'serv');
  assert.strictEqual(per['Fascia di asservimento'].simbolo.tipo, 'tratteggio');
  assert.strictEqual(per["Aree non piu' interessate"].ruolo, null);
});

test('PDF: superfici per particella alla scala del cartiglio, foglio dalla scritta, richiami cerchiati ignorati', { skip: !pdfjs }, async () => {
  const r = await ES.pdfv.leggi(pdfjs, await tavola());
  const I = ES.pdfv.interpreta(r.pagine[0], r.scala);
  const geo = ES.analisi.importaDxf(I.dxf, { ruoli: I.ruoli, fgDa: I.fgDa });
  const S = ES.analisi.superfici(geo);
  assert.deepStrictEqual(Object.keys(S).filter(k => S[k].espr + S[k].occ + S[k].serv > 0).sort(), ['12|10', '12|11']);
  const vicino = (a, b) => assert.ok(Math.abs(a - b) < b * 0.02 + 0.5, a + ' ≠ ' + b);
  vicino(S['12|10'].espr, 50 * 50 * PT2); vicino(S['12|11'].espr, 50 * 50 * PT2);
  vicino(S['12|10'].occ, 50 * 15 * PT2); vicino(S['12|11'].occ, 50 * 15 * PT2);
  vicino(S['12|10'].serv + S['12|11'].serv, 100 * 15 * PT2);
  assert.ok(!Object.keys(S).some(k => /\|7$/.test(k)), 'il richiamo cerchiato non è una particella');
});

test('PDF: scala stimata dalle superfici catastali; correzione dei tipi dalla legenda', { skip: !pdfjs }, async () => {
  const r = await ES.pdfv.leggi(pdfjs, await tavola({ scala: false }));
  assert.strictEqual(r.scala, 0);
  const pg = r.pagine[0];
  const I = ES.pdfv.interpreta(pg, r.scala);
  assert.ok(I.avvisi.some(a => /Scala non trovata/.test(a)));
  // superfici catastali vere a 1:500 → la stima deve tornare 500
  const g = ES.analisi.importaDxf(I.dxf, { ruoli: I.ruoli, fgDa: I.fgDa });
  const vera = 100 * 100 * PT2 / 4;
  assert.strictEqual(ES.pdfv.scalaDaSuperfici(g.part.filter(p => p.k).map(p => [p.a, vera])), 500);
  // l'utente dice che il verde è servitù: l'occupazione sparisce e diventa servitù
  const voci = ES.pdfv.legenda(pg).voci.map(v => ({ ...v, ruolo: v.testo === 'Occupazione temporanea' ? 'serv' : v.ruolo }));
  const I2 = ES.pdfv.interpreta(pg, 500, { voci });
  const S = ES.analisi.superfici(ES.analisi.importaDxf(I2.dxf, { ruoli: I2.ruoli, fgDa: I2.fgDa }));
  assert.strictEqual(Math.round(S['12|10'].occ), 0);
  assert.ok(S['12|10'].serv > 0);
});

test('PDF con mappa a pixel: le particelle si ricostruiscono dai numeri seguendo le linee', () => {
  // mappa 1000×200 punti in righe di pixel da 0,24 pt: cornice e due divisorie verticali (x = 100 e x = 150)
  const px = 0.24, poli = [], run = (x0, x1, y) => poli.push({ area: true, colore: '#2d2d2d', pts: [[x0, y], [x1, y], [x1, y + px], [x0, y + px]] });
  for (let y = 0; y < 200; y += px) { for (const x of [0, 100, 150, 999.76]) run(x, x + px, y); }
  run(0, 1000, 0); run(0, 1000, 199.76);
  const pagina = { w: 1010, h: 210, poli, testi: [], clip: [] };
  const mr = ES.pdfv.mappaRaster(pagina);
  assert.ok(mr, 'mappa a pixel riconosciuta');
  const P = ES.pdfv.particelleRaster(mr, [{ t: '10', x: 50, y: 100, w: 6, h: 3 }, { t: '11', x: 125, y: 100, w: 6, h: 3 }, { t: '10', x: 60, y: 150, w: 6, h: 3 }]);
  assert.strictEqual(P.length, 2);
  const a = Object.fromEntries(P.map(p => [p.t, p.a]));
  assert.ok(Math.abs(a['10'] - 100 * 200) < 100 * 200 * 0.03, 'particella 10: ' + a['10']);
  assert.ok(Math.abs(a['11'] - 50 * 200) < 50 * 200 * 0.03, 'particella 11: ' + a['11']);
});

test('mappa a pixel: tutte le zone chiuse, anche tagliate dal bordo, e piccole interruzioni chiuse', () => {
  // griglia 200×200 pixel con linee a 0, 100, 199 (bordo) e una croce interna con un buco di un pixel
  const W = 200, H = 200, mask = new Uint8Array(W * H);
  for (let i = 0; i < W; i++) { mask[100 * W + i] = 1; mask[i * W + 100] = 1; }
  mask[100 * W + 50] = 0; // interruzione di un pixel nel confine tra le due zone in basso
  const mr = { px: 0.24, x0: 0, y0: 0, W, H, mask };
  const R = ES.pdfv.regioniRaster(mr, { minMm2: 1, maxFraz: 0.5 });
  assert.strictEqual(R.length, 4, 'quattro zone: ' + R.length);
  R.forEach(z => assert.ok(z.bordo));
});

test('scritte disegnate a linee: riconosciute e tolte dai confini, le particelle piccole restano', () => {
  const L = (pts, colore = '#000000') => ({ pts, colore, area: false, chiusa: false, oc: 'PARTICELLE' });
  const poli = [
    // due particelle grandi 100×100 pt
    L([[0, 0], [200, 0]]), L([[200, 0], [200, 100]]), L([[200, 100], [0, 100]]), L([[0, 100], [0, 0]]), L([[100, 0], [100, 100]]),
    // particella piccolissima (4×4 pt) attaccata a «T» al confine di destra
    L([[200, 50], [204, 50], [204, 54], [200, 54]]),
    // numero «18» disegnato a tratti dentro la prima particella
    L([[40, 50], [40, 56]]), L([[43, 50], [46, 50], [46, 56], [43, 56], [43, 50]]), L([[43, 53], [46, 53]])
  ];
  const gl = ES.pdfv.glifi({ poli, testi: [] });
  assert.ok(gl.set.has(poli[6]) && gl.set.has(poli[7]) && gl.set.has(poli[8]), 'cifre riconosciute');
  assert.ok(!gl.set.has(poli[5]), 'la particella piccola non è una scritta');
  assert.ok(!poli.slice(0, 5).some(p => gl.set.has(p)));
  const pv = ES.pdfv.paroleVettoriali(gl);
  assert.strictEqual(pv.parole.filter(w => w.n === 2).length >= 1, true, 'una parola di due caratteri');
});

test('numeri disegnati sotto tratteggi, zigrinature e puntini: restano scritte', () => {
  const L = (pts, colore = '#000000') => ({ pts, colore, area: false, chiusa: false, oc: 'PARTICELLE' });
  const poli = [L([[0, 0], [200, 0]]), L([[200, 0], [200, 100]]), L([[200, 100], [0, 100]]), L([[0, 100], [0, 0]])];
  const uno = L([[40, 50], [40, 56]]), otto = L([[43, 50], [46, 50], [46, 56], [43, 56], [43, 50]]), mezzo = L([[43, 53], [46, 53]]);
  poli.push(uno, otto, mezzo);
  // tratteggio rosso obliquo che passa per i capi delle cifre
  for (let k = -40; k <= 40; k++) poli.push(L([[20 + k * 2, 30], [40 + k * 2, 50]], '#ff0000'));
  // zigrinatura nera che passa proprio sul capo del «1»
  const zz = []; for (let x = 0; x <= 120; x += 2) zz.push([x, 56 + (x / 2 % 2 ? 1 : 0)]); zz[20] = [40, 56]; poli.push(L(zz));
  // puntini
  for (let k = 0; k < 30; k++) poli.push(L([[38 + k * 0.3, 55], [38.2 + k * 0.3, 55]]));
  const gl = ES.pdfv.glifi({ poli, testi: [] });
  assert.ok(gl.set.has(uno) && gl.set.has(otto), 'le cifre sotto lo sfondo sono riconosciute come scritte');
});

// Numeri ruotati di 90° lungo la particella, con cifre a contorno sottile e tratti spezzati di 1 pixel
test('paroleRaster: cifre ruotate e spezzate formano una parola raddrizzata', () => {
  const P = ES.pdfv, W = 200, H = 200, mask = new Uint8Array(W * H), px = 0.24;
  const set = (c, r) => { mask[r * W + c] = 1; };
  // tre «cifre» coricate (26 px lungo x, 16 px lungo y), una sopra l'altra con 6 px di spazio
  [60, 82, 104].forEach((r0, k) => {
    for (let c = 80; c < 106; c++) { set(c, r0); set(c, r0 + 15); }
    for (let r = r0; r < r0 + 16; r++) { if (!(k === 1 && r === r0 + 7)) set(80, r); set(105, r); set(92, r); }
    if (k === 2) for (let c = 80; c < 106; c++) if (c !== 93) set(c, r0 + 8); // tratto spezzato di 1 pixel
  });
  const parole = P.paroleRaster({ px, x0: 0, y0: 0, W, H, mask });
  const tre = parole.filter(w => w.n === 3);
  assert.ok(tre.length >= 1, 'una parola di tre cifre');
  assert.ok(tre.every(w => Math.abs(Math.abs(w.rot) - 90) <= 2 || Math.abs(w.rot - 270) <= 2), 'ruotata di 90°: ' + tre.map(w => w.rot));
  // raddrizzata: le cifre sono più alte che larghe e la posizione sulla tavola è il centro del gruppo
  tre[0].segni.forEach(g => assert.ok(g.h > g.w, `cifra ${g.w}x${g.h}`));
  assert.ok(Math.abs(tre[0].cx - 93 * px) < 1 && Math.abs(tre[0].cy - 90 * px) < 2, `centro ${tre[0].cx},${tre[0].cy}`);
});
