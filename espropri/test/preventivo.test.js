// Preventivo spese della pratica: passaggi proposti per procedura, quantità, spese vive, imposte
const test = require('node:test');
const assert = require('node:assert');
const ES = require('./carica');
const P = ES.prev;

test('preventivo: esproprio ordinario con 10 ditte', () => {
  const s = P.nuovo(), R = P.calcola(s);
  const k = R.righe.map(r => r.k);
  ['avv11', 'avv16', 'dpu17', 'ind20', 'dec23', 'notdec', 'imm', 'bur', 'regtr'].forEach(x => assert.ok(k.includes(x), x));
  assert.ok(!k.includes('urg22') && !k.includes('pubbl') && !k.includes('terna'));
  // notifica del decreto: una per intestatario con ufficiale giudiziario
  const nd = R.righe.find(r => r.k === 'notdec'); assert.equal(nd.q, 18); assert.equal(nd.spese, 18 * 20);
  assert.equal(R.imposte, 0);
  assert.ok(Math.abs(R.tot - (R.onorario + R.sg + R.cassa + R.iva + R.vive)) < 1e-6);
});

test('preventivo: urgenza, avviso pubblico oltre 50 destinatari, imposte ordinarie, voci modificate', () => {
  const s = Object.assign(P.nuovo(), { proc: 'art22', intest: 60, ditte: 4, regime: 'ordinario', valore: 80000 });
  s.sel.terna = true; s.qta.imm = 2; s.ore.imm = 4; s.extra.push({ nome: 'Relazione', q: 1, ore: 2, sp: 30 });
  const R = P.calcola(s), k = R.righe.map(r => r.k);
  assert.ok(k.includes('urg22') && k.includes('pubbl') && k.includes('terna') && !k.includes('ind20'));
  const imm = R.righe.find(r => r.k === 'imm'); assert.equal(imm.ore, 8); assert.equal(imm.spese, 100);
  // registro: 80.000 / 4 = 20.000 per ditta → 9% = 1.800 > minimo
  assert.equal(R.imp[0].v, 7200); assert.equal(R.imposte, 7200 + 200 + 200);
  assert.ok(R.righe.some(r => r.nome === 'Relazione' && r.spese === 30));
});

test('preventivo: occupazione temporanea senza imposte di trasferimento', () => {
  const R = P.calcola(Object.assign(P.nuovo(), { proc: 'occ49', regime: 'ordinario', valore: 1e6 }));
  assert.equal(R.imposte, 0);
  assert.ok(R.righe.some(r => r.k === 'occ49') && R.righe.some(r => r.k === 'rest') && !R.righe.some(r => r.k === 'dec23'));
});
