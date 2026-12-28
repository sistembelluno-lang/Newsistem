// Estratti di mappa catastale (Sister – Agenzia delle Entrate) sovrapposti alla planimetria di progetto.
// La planimetria di progetto dice DOVE sono le aree d'intervento; l'estratto dice con certezza QUALI sono le particelle
// (confini e numeri esatti, foglio). Il programma riconosce le particelle in comune (stesso numero, stessa posizione
// relativa), calcola lo spostamento, la rotazione e la scala che portano l'estratto sul progetto e rifà l'attribuzione
// delle aree alle particelle dell'estratto.
// Formati: CXF (estratto per l'aggiornamento, Pregeo), DXF, PDF vettoriale. Coordinate in metri.
(function (ES) {
  'use strict';
  const E = ES.estratto = {}, G = ES.geo;
  const nk = v => String(v ?? '').trim().replace(/^0+(?=\d)/, '').toLowerCase();

  // ---- CXF ----
  // MAPPA / <nome foglio, es. G224_001200> / SCALA ORIGINARIA / <scala>, poi i record BORDO, TESTO, SIMBOLO,
  // FIDUCIALE, LINEA, fino a EOF. BORDO: codice, dimensione, angolo, posizione x, y, punto interno x, y,
  // numero isole, numero vertici (totale), vertici di ogni isola, poi le coppie x, y (una per riga).
  const PAROLE = new Set(['BORDO', 'TESTO', 'SIMBOLO', 'FIDUCIALE', 'LINEA', 'EOF', 'MAPPA']);
  // nome del foglio: codice comune (4) _ foglio (4) allegato (1) sviluppo (1), es. G224_00120A → foglio 12 allegato A
  E.nomeFoglio = s => {
    const m = /^([A-Z]\d{3})_?(\d{4})([0-9A-Z])?([0-9A-Z])?/i.exec(String(s || '').trim());
    if (!m) return { comune: '', fg: '', all: '' };
    return { comune: m[1].toUpperCase(), fg: String(parseInt(m[2], 10)), all: m[3] && m[3] !== '0' ? m[3].toUpperCase() : '' };
  };
  E.leggiCxf = (testo, nomeFile) => {
    const L = String(testo || '').replace(/^\uFEFF/, '').split(/\r?\n/).map(s => s.trim());
    let i = 0; const ln = () => (i < L.length ? L[i++] : null), num = () => { const v = parseFloat(String(ln()).replace(',', '.')); return v; };
    const out = { fogli: [], part: [], altri: [], testi: [], linee: [], avvisi: [] };
    let foglio = E.nomeFoglio(nomeFile || ''), scala = 0;
    while (i < L.length) {
      const t = ln();
      if (t === 'MAPPA') { const nome = ln(); foglio = E.nomeFoglio(nome); if (L[i] === 'SCALA ORIGINARIA') { i++; scala = num(); } out.fogli.push({ nome, ...foglio, scala }); continue; }
      if (t === 'EOF') break;
      if (t === 'BORDO') {
        const cod = ln(); num(); num(); const px = num(), py = num(), ix = num(), iy = num();
        const ni = parseInt(ln(), 10), nv = parseInt(ln(), 10);
        if (!(ni >= 0) || !(nv > 0) || nv > 1e6) { out.avvisi.push('Bordo «' + cod + '» non leggibile'); continue; }
        const isole = []; for (let k = 0; k < ni; k++) isole.push(parseInt(ln(), 10));
        const pts = []; for (let k = 0; k < nv; k++) { const x = num(), y = num(); pts.push([x, y]); }
        if (pts.some(q => !isFinite(q[0]) || !isFinite(q[1]))) { out.avvisi.push('Bordo «' + cod + '» con coordinate non valide'); continue; }
        const nEst = nv - isole.reduce((s, v) => s + v, 0), anelli = [pts.slice(0, nEst)]; let o = nEst;
        isole.forEach(n => { anelli.push(pts.slice(o, o + n)); o += n; });
        const P = anelli.map(r => G.pulisci(r)).filter(r => r.length >= 3);
        if (!P.length) continue;
        const z = { cod, mp: [P], pi: isFinite(ix) && isFinite(iy) ? [ix, iy] : null, pt: isFinite(px) ? [px, py] : null, fg: foglio.fg, all: foglio.all };
        // particella: numero (anche con lettera, es. 123A); strade, acque e il bordo del foglio restano disegno
        if (/^\d+[a-z]?$/i.test(cod)) out.part.push({ ...z, map: cod.replace(/^0+(?=\d)/, '') });
        else out.altri.push(z);
        continue;
      }
      if (t === 'LINEA') {
        const cod = ln(), nv = parseInt(ln(), 10); if (!(nv > 0) || nv > 1e6) continue;
        const pts = []; for (let k = 0; k < nv; k++) pts.push([num(), num()]);
        out.linee.push({ cod, pts }); continue;
      }
      if (t === 'TESTO') { const s = ln(); num(); num(); const x = num(), y = num(); out.testi.push({ t: s, x, y }); }
      // SIMBOLO, FIDUCIALE e campi non previsti: si salta fino al record successivo
      while (i < L.length && !PAROLE.has(L[i])) i++;
    }
    if (!out.fogli.length) out.fogli.push({ nome: nomeFile || '', ...foglio, scala });
    return out;
  };

  // Estratto da una planimetria già letta (DXF o PDF, con A.importaDxf): solo le particelle con il numero
  E.daGeo = (g, fgDefault) => ({
    fogli: [], avvisi: [], testi: [], linee: [],
    part: (g.part || []).filter(p => p.map).map(p => ({ map: String(p.map), fg: p.fg || fgDefault || '', sub: p.sub || '', mp: p.mp })),
    altri: (g.part || []).filter(p => !p.map).map(p => ({ cod: '', mp: p.mp }))
  });

  // ---- geometria ----
  // baricentro della superficie (buchi tolti), indipendente dal verso degli anelli
  const baricentro = M => {
    let W = 0, X = 0, Y = 0;
    // coordinate riferite al primo vertice: con le coordinate catastali (milioni di metri) i prodotti perdono precisione
    const r0 = M && M[0] && M[0][0] && M[0][0][0]; if (!r0) return [0, 0];
    const ox = r0[0], oy = r0[1];
    (M || []).forEach(P => P.forEach((r, h) => {
      let a = 0, cx = 0, cy = 0;
      for (let i = 0, n = r.length; i < n; i++) { const p0 = r[i], q0 = r[(i + 1) % n], px = p0[0] - ox, py = p0[1] - oy, qx = q0[0] - ox, qy = q0[1] - oy, c = px * qy - qx * py; a += c; cx += (px + qx) * c; cy += (py + qy) * c; }
      if (Math.abs(a) < 1e-12) return;
      const w = Math.abs(a / 2) * (h ? -1 : 1); W += w; X += w * cx / (3 * a); Y += w * cy / (3 * a);
    }));
    if (Math.abs(W) < 1e-9) { const b = G.bboxMP(M); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
    return [ox + X / W, oy + Y / W];
  };
  E.baricentro = baricentro;
  // similitudine: x' = a·x − b·y + c, y' = b·x + a·y + d (a = s·cos, b = s·sin)
  const app = (T, q) => [T[0] * q[0] - T[1] * q[1] + T[2], T[1] * q[0] + T[0] * q[1] + T[3]];
  E.applicaPunto = app;
  E.trasformaMP = (T, M) => M.map(P => P.map(r => r.map(q => app(T, q))));
  E.inversa = T => { const s2 = T[0] * T[0] + T[1] * T[1], a = T[0] / s2, b = -T[1] / s2; return [a, b, -(a * T[2] - b * T[3]), -(b * T[2] + a * T[3])]; };
  E.scala = T => Math.hypot(T[0], T[1]);
  E.rotazione = T => Math.atan2(T[1], T[0]) * 180 / Math.PI;
  // minimi quadrati (Procuste): porta i punti A sui punti B
  const minimi = (A, B) => {
    const n = A.length; if (n < 2) return null;
    let ax = 0, ay = 0, bx = 0, by = 0; for (let i = 0; i < n; i++) { ax += A[i][0]; ay += A[i][1]; bx += B[i][0]; by += B[i][1]; }
    ax /= n; ay /= n; bx /= n; by /= n;
    let sxx = 0, sxy = 0, ss = 0;
    for (let i = 0; i < n; i++) { const x = A[i][0] - ax, y = A[i][1] - ay, u = B[i][0] - bx, v = B[i][1] - by; sxx += x * u + y * v; sxy += x * v - y * u; ss += x * x + y * y; }
    if (ss < 1e-12) return null;
    const a = sxx / ss, b = sxy / ss;
    return [a, b, bx - (a * ax - b * ay), by - (b * ax + a * ay)];
  };
  E.minimi = minimi;

  // Allineamento: estr (particelle dell'estratto, coordinate dell'estratto) → proj (particelle del progetto, metri del
  // progetto). Coppie possibili: stesso numero di mappale. Si prova ogni coppia di coppie (RANSAC) e vince la
  // trasformazione con più particelle che cadono al posto giusto; poi si affina con i minimi quadrati e con i vertici.
  // opt.scalaMin/scalaMax: scala ammessa (progetto/estratto). Restituisce {T, n, rms, coppie, scarti} o null.
  E.allinea = (proj, estr, opt = {}) => {
    const sMin = opt.scalaMin || 0.2, sMax = opt.scalaMax || 5;
    const Pp = proj.filter(p => p.map).map(p => ({ map: nk(p.map), c: baricentro(p.mp), a: G.areaMP(p.mp), p }));
    const Qq = estr.filter(p => p.map).map(p => ({ map: nk(p.map), c: baricentro(p.mp), a: G.areaMP(p.mp), p }));
    const perMap = new Map(); Qq.forEach((q, j) => { (perMap.get(q.map) || perMap.set(q.map, []).get(q.map)).push(j); });
    const C = []; Pp.forEach((p, i) => (perMap.get(p.map) || []).forEach(j => C.push([i, j])));
    if (C.length < 2) return null;
    // tolleranza per particella: il baricentro di una particella ricostruita (tagliata dalla cornice, numero letto
    // male) può spostarsi; più larga per le particelle grandi
    const tol = i => Math.max(opt.tolMin || 3, 0.35 * Math.sqrt(Pp[i].a));
    const valuta = T => {
      const s = E.scala(T), usati = new Set(), inl = []; let err = 0;
      C.forEach(([i, j]) => {
        if (usati.has(i)) return;
        const q = app(T, Qq[j].c), d = Math.hypot(q[0] - Pp[i].c[0], q[1] - Pp[i].c[1]);
        if (d > tol(i)) return;
        // superficie coerente (le particelle del progetto possono essere tagliate: solo un limite largo)
        const ae = Qq[j].a * s * s; if (Pp[i].a > ae * 2.5 || Pp[i].a < ae * 0.15) return;
        usati.add(i); inl.push([i, j, d]); err += d;
      });
      return { inl, err };
    };
    let best = null;
    const prova = (c1, c2) => {
      const [i1, j1] = c1, [i2, j2] = c2; if (i1 === i2 || j1 === j2) return;
      const A1 = Qq[j1].c, A2 = Qq[j2].c, B1 = Pp[i1].c, B2 = Pp[i2].c;
      const da = Math.hypot(A2[0] - A1[0], A2[1] - A1[1]), db = Math.hypot(B2[0] - B1[0], B2[1] - B1[1]);
      if (da < 1e-6 || db < Math.max(tol(i1), tol(i2))) return;
      const T = minimi([A1, A2], [B1, B2]); if (!T) return;
      const s = E.scala(T); if (s < sMin || s > sMax) return;
      const v = valuta(T);
      if (!best || v.inl.length > best.inl.length || (v.inl.length === best.inl.length && v.err < best.err)) best = { T, ...v };
    };
    if (C.length <= 400) { for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) prova(C[a], C[b]); }
    else { let seme = 12345; const rnd = n => { seme = (seme * 1103515245 + 12345) & 0x7fffffff; return seme % n; }; for (let k = 0; k < 40000; k++) prova(C[rnd(C.length)], C[rnd(C.length)]); }
    if (!best || best.inl.length < 2) return null;
    // affinamento: minimi quadrati sulle particelle che tornano, ripetuto (le coppie possono cambiare)
    let T = best.T, inl = best.inl;
    for (let it = 0; it < 4; it++) {
      const T2 = minimi(inl.map(x => Qq[x[1]].c), inl.map(x => Pp[x[0]].c)); if (!T2) break;
      const v = valuta(T2); if (v.inl.length < inl.length) break;
      T = T2; inl = v.inl;
    }
    // affinamento sui vertici dei confini (le particelle tagliate non spostano più il risultato)
    if (opt.vertici !== false) T = E.affinaVertici(T, proj, estr, inl.map(x => [Pp[x[0]].p, Qq[x[1]].p])) || T;
    const v = valuta(T); inl = v.inl.length >= inl.length ? v.inl : inl;
    const scarti = inl.map(([i, j]) => { const q = app(T, Qq[j].c); return { map: Pp[i].p.map, d: Math.hypot(q[0] - Pp[i].c[0], q[1] - Pp[i].c[1]) }; });
    const rms = Math.sqrt(scarti.reduce((s, x) => s + x.d * x.d, 0) / Math.max(1, scarti.length));
    return { T, n: inl.length, rms, coppie: inl.map(([i, j]) => [Pp[i].p, Qq[j].p]), scarti, candidati: C.length };
  };

  // ICP sui vertici: ogni vertice dell'estratto (delle particelle in comune) si avvicina al vertice del progetto più
  // vicino entro una distanza che si stringe; minimi quadrati, finché lo scarto non migliora più
  E.affinaVertici = (T, proj, estr, coppie) => {
    if (!coppie.length) return null;
    const vp = [], ve = [];
    coppie.forEach(([p, q]) => { p.mp.forEach(P => P.forEach(r => r.forEach(x => vp.push(x)))); q.mp.forEach(P => P.forEach(r => r.forEach(x => ve.push(x)))); });
    if (vp.length < 6 || ve.length < 6) return null;
    const CEL = 2, gr = new Map(); vp.forEach((q, i) => { const k = Math.floor(q[0] / CEL) + ',' + Math.floor(q[1] / CEL); (gr.get(k) || gr.set(k, []).get(k)).push(i); });
    const vicino = (q, r) => { let b = -1, bd = r; const cx = Math.floor(q[0] / CEL), cy = Math.floor(q[1] / CEL), R = Math.ceil(r / CEL); for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) (gr.get((cx + dx) + ',' + (cy + dy)) || []).forEach(i => { const d = Math.hypot(vp[i][0] - q[0], vp[i][1] - q[1]); if (d < bd) { bd = d; b = i; } }); return b; };
    let cur = T, prec = Infinity;
    for (const r of [3, 2, 1.5, 1, 0.75, 0.5, 0.5]) {
      const A = [], B = []; let e = 0;
      ve.forEach(q => { const t = app(cur, q), i = vicino(t, r); if (i >= 0) { A.push(q); B.push(vp[i]); e += (vp[i][0] - t[0]) ** 2 + (vp[i][1] - t[1]) ** 2; } });
      if (A.length < Math.max(6, ve.length * 0.15)) break;
      const T2 = minimi(A, B); if (!T2) break;
      const s0 = E.scala(T), s2 = E.scala(T2); if (Math.abs(s2 / s0 - 1) > 0.05) break; // l'ICP non deve cambiare la scala
      cur = T2; const m = e / A.length; if (m > prec * 0.999 && r <= 1) break; prec = m;
    }
    return cur;
  };

  // Applica l'estratto alla lettura del progetto: le aree d'intervento si tagliano sulle particelle dell'estratto
  // (portate sul progetto con T) e prendono foglio e mappale da lì. Fuori dall'estratto resta la lettura di prima.
  // Restituisce una nuova lettura (g non cambia) e le differenze trovate tra i numeri letti e quelli dell'estratto.
  E.applica = (g, estr, T, opt = {}) => {
    const A = ES.analisi, U = ES.U, sch = opt.scheggia ?? 0.5;
    const part = estr.part.map(p => {
      const mp = G.arrotonda(E.trasformaMP(T, p.mp));
      return { k: A.chiave(p.fg, p.map, p.sub), fg: p.fg || '', map: p.map, sub: p.sub || '', mp, a: G.areaMP(mp), da: 'estratto' };
    });
    const bb = part.map(p => G.bboxMP(p.mp));
    // zona coperta dall'estratto (tutte le particelle e le strade/acque)
    const altri = (estr.altri || []).map(z => G.arrotonda(E.trasformaMP(T, z.mp))).filter(m => G.areaMP(m) < 1e7);
    const copre = G.unione(part.map(p => p.mp).concat(altri));
    const pezzi = [], differenze = [];
    (g.pezzi || []).forEach(z => {
      const b = G.bboxMP(z.mp);
      part.forEach((p, i) => {
        if (!G.bboxOverlap(b, bb[i])) return;
        const q = G.intersezione(z.mp, p.mp), a = G.areaMP(q); if (a < sch) return;
        pezzi.push({ ...z, id: U.id(), mp: G.arrotonda(q), a, fg: p.fg, map: p.map, sub: p.sub, k: p.k, da: 'estratto' });
      });
      // la parte fuori dall'estratto tiene la particella di prima
      G.differenza(z.mp, copre).forEach(P => { const a = G.areaPoly(P); if (a >= sch) pezzi.push({ ...z, id: U.id(), mp: G.arrotonda([P]), a }); });
    });
    // numeri letti nel progetto che l'estratto smentisce (stesso posto, numero diverso)
    (g.part || []).forEach(p => {
      if (!p.map) return; const lp = G.puntoEtichettaMP(p.mp); if (!lp) return;
      const q = part.find(x => G.inMP(lp[0], lp[1], x.mp));
      if (q && nk(q.map) !== nk(p.map)) differenze.push({ letto: p.map, estratto: q.map, fg: q.fg });
    });
    // particelle del progetto fuori dall'estratto: restano
    const fuori = (g.part || []).filter(p => { const lp = G.puntoEtichettaMP(p.mp); return lp && !G.inMP(lp[0], lp[1], copre); });
    const etich = (g.etich || []).filter(t => !G.inMP(t.x, t.y, copre)).concat(part.map(p => { const lp = G.puntoEtichettaMP(p.mp); return lp && { x: lp[0], y: lp[1], t: p.map, h: 1.6 * E.scala(T), rot: 0 }; }).filter(Boolean));
    const sfondo = (g.sfondo || []).concat(altri.flatMap(m => m.flatMap(P => P.map(r => ({ pts: r.concat([r[0]]), layer: 'ESTRATTO' })))));
    const bbox = [Infinity, Infinity, -Infinity, -Infinity];
    part.concat(fuori).forEach(p => G.bboxMP(p.mp, bbox)); pezzi.forEach(p => G.bboxMP(p.mp, bbox));
    const nuovo = { ...g, part: part.concat(fuori), pezzi, etich, sfondo, bbox: isFinite(bbox[0]) ? bbox : g.bbox, avvisi: (g.avvisi || []).slice() };
    const senza = pezzi.filter(z => !z.k).length;
    return { geo: nuovo, differenze, senza };
  };
})(ES);
