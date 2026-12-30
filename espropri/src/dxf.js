// Lettura dei file DXF (testo ASCII, qualsiasi versione AutoCAD R12–2018).
// Entità lette: LWPOLYLINE, POLYLINE/VERTEX, LINE, ARC, CIRCLE, ELLIPSE, SPLINE, SOLID/TRACE/3DFACE, HATCH (contorni),
// TEXT, MTEXT, INSERT/MINSERT con ATTRIB; anche dentro blocchi inseriti in altri blocchi, specchiati o ruotati.
// Non si leggono: spazio carta, entità invisibili, layer spenti o congelati (segnati in layers[n].spento).
// Risultato: {layers:{nome:{poli, chiuse, testi, colore, spento}}, poli:[{layer, pts:[[x,y]…], chiusa, anelli?}],
//            testi:[{layer, x, y, cx, cy, t, h, rot}], unita}
// I tratteggi danno una polilinea chiusa con «anelli» (tutti i contorni: quelli interni sono buchi).
// cx, cy: centro stimato della scritta (serve a capire in quale particella cade, qualunque sia l'allineamento).
(function (ES) {
  'use strict';
  const D = ES.dxf = {};
  const RAD = Math.PI / 180;

  // Archi e curve: passo scelto perché la corda non si stacchi dall'arco più di 1 cm (tra 0,25° e 5°)
  const passoArco = r => Math.min(5 * RAD, Math.max(0.25 * RAD, 2 * Math.acos(Math.max(-1, 1 - 0.01 / Math.max(r, 1e-9)))));
  function arco(cx, cy, r, a0, a1, out) {
    let da = a1 - a0; while (da <= 1e-12) da += 2 * Math.PI;
    const n = Math.max(2, Math.ceil(da / passoArco(r)));
    for (let i = 1; i <= n; i++) { const a = a0 + da * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  }
  // Segmento con bulge (tangente di 1/4 dell'angolo al centro; positivo = antiorario)
  function bulgeTo(p0, p1, b, out) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], c = Math.hypot(dx, dy);
    if (!b || Math.abs(b) < 1e-9 || c < 1e-12) { out.push(p1); return; }
    const th = 4 * Math.atan(b), d = (c / 2) / Math.tan(th / 2);
    const cx = (p0[0] + p1[0]) / 2 - d * dy / c, cy = (p0[1] + p1[1]) / 2 + d * dx / c;
    const r = Math.hypot(p0[0] - cx, p0[1] - cy), a0 = Math.atan2(p0[1] - cy, p0[0] - cx);
    const n = Math.max(2, Math.ceil(Math.abs(th) / passoArco(r)));
    for (let i = 1; i < n; i++) { const a = a0 + th * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    out.push(p1);
  }
  // Vertici {x, y, b} con bulge → punti
  function conBulge(V, chiusa) {
    const pts = [];
    V.forEach((p, k) => { if (k === 0) pts.push([p.x, p.y]); else bulgeTo([V[k - 1].x, V[k - 1].y], [p.x, p.y], V[k - 1].b, pts); });
    if (chiusa && V.length >= 2 && V[V.length - 1].b) bulgeTo([V[V.length - 1].x, V[V.length - 1].y], [V[0].x, V[0].y], V[V.length - 1].b, pts);
    return pts;
  }
  // Ellisse (centro, semiasse maggiore come vettore, rapporto, parametri in radianti); nz < 0: verso opposto
  function ellisse(cx, cy, mx, my, k, t0, t1, nz, out, primo) {
    const r = Math.hypot(mx, my), nx = -my * k * (nz < 0 ? -1 : 1), ny = mx * k * (nz < 0 ? -1 : 1);
    let dt = t1 - t0; while (dt <= 1e-12) dt += 2 * Math.PI;
    const n = Math.max(4, Math.ceil(dt / passoArco(r)));
    for (let i = primo ? 0 : 1; i <= n; i++) { const t = t0 + dt * i / n; out.push([cx + mx * Math.cos(t) + nx * Math.sin(t), cy + my * Math.cos(t) + ny * Math.sin(t)]); }
  }
  // B-spline (anche razionale) campionata; senza punti di controllo si usano i punti di passaggio
  function spline(grado, nodi, ctrl, pesi, fit, chiusa) {
    const n = ctrl.length;
    if (n < 2 || nodi.length < n + grado + 1) return fit.length >= 2 ? fit.slice() : ctrl.slice();
    const p = Math.min(grado, n - 1), t0 = nodi[p], t1 = nodi[n];
    const w = i => (pesi.length === n ? pesi[i] : 1);
    const punto = t => {
      let k = p; while (k < n - 1 && t >= nodi[k + 1]) k++;
      const d = []; for (let j = 0; j <= p; j++) { const c = ctrl[k - p + j], ww = w(k - p + j); d.push([c[0] * ww, c[1] * ww, ww]); }
      for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) {
        const i = k - p + j, den = nodi[i + p - r + 1] - nodi[i], a = den ? (t - nodi[i]) / den : 0;
        d[j] = [(1 - a) * d[j - 1][0] + a * d[j][0], (1 - a) * d[j - 1][1] + a * d[j][1], (1 - a) * d[j - 1][2] + a * d[j][2]];
      }
      return [d[p][0] / d[p][2], d[p][1] / d[p][2]];
    };
    let L = 0; for (let i = 1; i < n; i++) L += Math.hypot(ctrl[i][0] - ctrl[i - 1][0], ctrl[i][1] - ctrl[i - 1][1]);
    const m = Math.min(2000, Math.max(n * 8, Math.ceil(L / 0.25), 16)), out = [];
    for (let i = 0; i <= m; i++) out.push(punto(i === m ? t1 - (t1 - t0) * 1e-9 : t0 + (t1 - t0) * i / m));
    out[out.length - 1] = chiusa ? out[0].slice() : (p >= 1 && nodi[n] === nodi[n + p] ? ctrl[n - 1].slice() : out[out.length - 1]);
    return out;
  }

  // Testo senza codici di formattazione: MTEXT ({\fArial;…}, \P a capo, \~ spazio) e TEXT (%%u sottolineato, %%d grado…)
  D.pulisciMtext = s => String(s)
    .replace(/\\U\+([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\P/g, ' ').replace(/\\~/g, ' ')
    .replace(/\\[ACFHQTWfhqtwacp][^;\\{}]*;/g, '').replace(/\\[LlOoKk]/g, '')
    .replace(/\\S([^;]*)[\^#\/]([^;]*);/g, '$1/$2')
    .replace(/[{}]/g, '').replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoOkK]/g, '')
    .replace(/%%(\d{3})/g, (m, c) => String.fromCharCode(+c)).replace(/%%%/g, '%').replace(/\s+/g, ' ').trim();

  D.decodifica = function (buf) {
    if (typeof buf === 'string') return buf;
    const b = new Uint8Array(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); }
  };

  // Trasformazioni affini [a, b, c, d, e, f]: x' = a·x + c·y + e, y' = b·x + d·y + f
  const ID = [1, 0, 0, 1, 0, 0];
  const per = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const app = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  const SPECCHIO = [-1, 0, 0, 1, 0, 0]; // sistema dell'oggetto con estrusione (0,0,-1): la X è rovesciata

  D.leggi = function (input) {
    const txt = D.decodifica(input);
    if (/^AutoCAD Binary DXF/.test(txt.slice(0, 22))) throw new Error('DXF binario non supportato: salvalo come DXF ASCII');
    const L = txt.split(/\r\n|\r|\n/);
    const cp = [];
    for (let i = 0; i + 1 < L.length; i += 2) cp.push([parseInt(L[i].trim(), 10), L[i + 1]]);
    const out = { layers: {}, poli: [], testi: [], unita: 0 };
    const tabLayer = {}, blocchi = {};
    let i = 0;
    const seg = () => cp[i] && cp[i][0] === 0 ? cp[i][1].trim() : null;

    // Legge le coppie di un'entità fino al prossimo codice 0; POLYLINE si porta dietro i suoi VERTEX
    function entita() {
      const tipo = cp[i][1].trim(), g = []; i++;
      while (i < cp.length && cp[i][0] !== 0) { g.push(cp[i]); i++; }
      const e = { tipo, g };
      if (tipo === 'POLYLINE') {
        e.vert = [];
        while (i < cp.length && seg() === 'VERTEX') e.vert.push(entita().g);
        if (seg() === 'SEQEND') entita();
      }
      return e;
    }
    const val = (g, c, d) => { const x = g.find(p => p[0] === c); return x ? x[1] : d; };
    const fl = (g, c, d = 0) => { const x = val(g, c); if (x == null) return d; const v = parseFloat(x); return isFinite(v) ? v : d; };

    // Contorni di un tratteggio: polilinee (con bulge) o lati (segmenti, archi, ellissi, spline)
    function contorniHatch(g) {
      let k = g.findIndex(p => p[0] === 91); if (k < 0) return [];
      const np = parseInt(g[k][1], 10) || 0, anelli = []; k++;
      const v = c => { while (k < g.length && g[k][0] !== c) k++; return k < g.length ? parseFloat(g[k++][1]) : 0; };
      const prossimo = c => (k < g.length && g[k][0] === c ? parseFloat(g[k++][1]) : null);
      for (let n = 0; n < np && k < g.length; n++) {
        const tipo = v(92), pts = [];
        if (tipo & 2) {
          const bulge = v(72), chiusa = v(73), nv = v(93), V = [];
          for (let j = 0; j < nv; j++) { const x = v(10), y = v(20); const b = bulge ? (prossimo(42) || 0) : 0; V.push({ x, y, b }); }
          pts.push(...conBulge(V, true)); void chiusa;
        } else {
          const ne = v(93);
          for (let j = 0; j < ne; j++) {
            const et = v(72), q = [];
            if (et === 1) { const x0 = v(10), y0 = v(20), x1 = v(11), y1 = v(21); q.push([x0, y0], [x1, y1]); }
            else if (et === 2) {
              const cx = v(10), cy = v(20), r = v(40), s = v(50) * RAD, e = v(51) * RAD, ccw = v(73);
              if (ccw) { q.push([cx + r * Math.cos(s), cy + r * Math.sin(s)]); arco(cx, cy, r, s, e, q); }
              else { const t = [[cx + r * Math.cos(-e), cy + r * Math.sin(-e)]]; arco(cx, cy, r, -e, -s, t); q.push(...t.reverse()); }
            } else if (et === 3) {
              const cx = v(10), cy = v(20), mx = v(11), my = v(21), rr = v(40), s = v(50) * RAD, e = v(51) * RAD, ccw = v(73);
              if (ccw) ellisse(cx, cy, mx, my, rr, s, e, 1, q, true);
              else { const t = []; ellisse(cx, cy, mx, my, rr, -e, -s, 1, t, true); q.push(...t.reverse()); }
            } else if (et === 4) {
              const gr = v(94); v(73); v(74); const nk = v(95), nc = v(96), nodi = [], ctrl = [], pesi = [], fit = [];
              for (let a = 0; a < nk; a++) nodi.push(v(40));
              for (let a = 0; a < nc; a++) { ctrl.push([v(10), v(20)]); const w = prossimo(42); if (w != null) pesi.push(w); }
              const nf = prossimo(97) || 0; for (let a = 0; a < nf; a++) fit.push([v(11), v(21)]);
              q.push(...spline(gr, nodi, ctrl, pesi, fit, false));
            }
            // i lati si accodano: si salta il primo punto se coincide con l'ultimo già messo
            q.forEach((p, a) => { const u = pts[pts.length - 1]; if (!(a === 0 && u && Math.abs(u[0] - p[0]) < 1e-9 && Math.abs(u[1] - p[1]) < 1e-9)) pts.push(p); });
          }
        }
        const nb = v(97); for (let a = 0; a < nb; a++) v(330);
        // i contorni «riquadro di testo» (bit 8) sono i buchi lasciati attorno alle scritte: non sono confini
        if (pts.length >= 3 && !(tipo & 8)) anelli.push(pts);
      }
      return anelli;
    }

    // Centro della scritta (dx, dy nel sistema della scritta) a partire dal punto d'inserimento
    const centro = (x, y, dx, dy, rot) => { const c = Math.cos(rot * RAD), s = Math.sin(rot * RAD); return [x + dx * c - dy * s, y + dx * s + dy * c]; };

    // Entità → poli/testi in coordinate del disegno. m: trasformazione dei blocchi in cui si trova; lp: layer del blocco
    function converti(e, m, lp, dest, prof) {
      const g = e.g;
      if (fl(g, 67) === 1 || fl(g, 60) === 1) return; // spazio carta, invisibile
      let layer = (val(g, 8, '0') || '0').trim(); if (layer === '0' && lp) layer = lp;
      const nz = fl(g, 230, 1), mo = nz < 0 ? per(m, SPECCHIO) : m; // oggetti con estrusione rovesciata
      const add = (pts, chiusa, M, extra) => { if (pts.length >= 2) dest.poli.push(Object.assign({ layer, pts: pts.map(p => app(M, p)), chiusa }, extra || {})); };
      const scritta = (x, y, cx, cy, t, h, rot, M) => {
        t = D.pulisciMtext(t); if (!t) return;
        const p = app(M, [x, y]), q = app(M, [cx, cy]);
        // rotazione e altezza trasformate (blocchi ruotati, scalati o specchiati)
        const ux = [Math.cos(rot * RAD), Math.sin(rot * RAD)], vx = [M[0] * ux[0] + M[2] * ux[1], M[1] * ux[0] + M[3] * ux[1]];
        const det = M[0] * M[3] - M[1] * M[2], sc = Math.sqrt(Math.abs(det)) || 1;
        let r = Math.atan2(vx[1], vx[0]) / RAD; if (det < 0) r += 180; r = ((r % 360) + 360) % 360;
        dest.testi.push({ layer, x: p[0], y: p[1], cx: q[0], cy: q[1], t, h: h * sc, rot: Math.round(r * 1e6) / 1e6 });
      };
      switch (e.tipo) {
        case 'LWPOLYLINE': {
          const chiusa = (fl(g, 70) & 1) === 1, V = [];
          let cur = null;
          for (const [c, v] of g) {
            if (c === 10) { cur = { x: parseFloat(v), y: 0, b: 0 }; V.push(cur); }
            else if (c === 20 && cur) cur.y = parseFloat(v);
            else if (c === 42 && cur) cur.b = parseFloat(v);
          }
          add(conBulge(V, chiusa), chiusa, mo); break;
        }
        case 'POLYLINE': {
          const flag = fl(g, 70);
          if (flag & (16 | 64)) break; // mesh e polyface: non sono confini
          const V = e.vert.filter(v => (fl(v, 70) & 16) === 0).map(v => ({ x: fl(v, 10), y: fl(v, 20), b: fl(v, 42) }));
          const chiusa = (flag & 1) === 1;
          add(conBulge(V, chiusa), chiusa, flag & 8 ? m : mo); break; // le 3D sono in coordinate del disegno
        }
        case 'LINE': add([[fl(g, 10), fl(g, 20)], [fl(g, 11), fl(g, 21)]], false, m); break;
        case 'CIRCLE': { const pts = []; arco(fl(g, 10), fl(g, 20), fl(g, 40), 0, 2 * Math.PI, pts); add(pts, true, mo); break; }
        case 'ARC': {
          const cx = fl(g, 10), cy = fl(g, 20), r = fl(g, 40), a0 = fl(g, 50) * RAD, a1 = fl(g, 51) * RAD;
          const pts = [[cx + r * Math.cos(a0), cy + r * Math.sin(a0)]]; arco(cx, cy, r, a0, a1, pts); add(pts, false, mo); break;
        }
        case 'ELLIPSE': {
          const t0 = fl(g, 41), t1 = fl(g, 42, 2 * Math.PI), pts = [];
          const intera = Math.abs(t1 - t0 - 2 * Math.PI) < 1e-6 || Math.abs(t1 - t0) < 1e-9;
          ellisse(fl(g, 10), fl(g, 20), fl(g, 11), fl(g, 21), fl(g, 40, 1), t0, intera ? t0 + 2 * Math.PI : t1, nz, pts, true);
          if (intera) pts.pop();
          add(pts, intera, m); break;
        }
        case 'SPLINE': {
          const nodi = [], ctrl = [], pesi = [], fit = []; let cur = null, fcur = null;
          for (const [c, v] of g) {
            if (c === 40) nodi.push(parseFloat(v)); else if (c === 41) pesi.push(parseFloat(v));
            else if (c === 10) { cur = [parseFloat(v), 0]; ctrl.push(cur); } else if (c === 20 && cur) cur[1] = parseFloat(v);
            else if (c === 11) { fcur = [parseFloat(v), 0]; fit.push(fcur); } else if (c === 21 && fcur) fcur[1] = parseFloat(v);
          }
          const chiusa = (fl(g, 70) & 1) === 1, pts = spline(fl(g, 71, 3), nodi, ctrl, pesi, fit, chiusa);
          if (chiusa && pts.length > 2) pts.pop();
          add(pts, chiusa, m); break;
        }
        case 'SOLID': case 'TRACE': case '3DFACE': {
          const P = [[fl(g, 10), fl(g, 20)], [fl(g, 11), fl(g, 21)], [fl(g, 12), fl(g, 22)], [fl(g, 13, fl(g, 12)), fl(g, 23, fl(g, 22))]];
          const pts = e.tipo === '3DFACE' ? P : [P[0], P[1], P[3], P[2]]; // SOLID: il quarto vertice viene prima del terzo
          const u = pts.filter((p, k) => !k || Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) > 1e-9);
          if (u.length >= 3) add(u, true, e.tipo === '3DFACE' ? m : mo);
          break;
        }
        case 'HATCH': {
          const A = contorniHatch(g); if (!A.length) break;
          const M = A.map(r => r.map(p => app(mo, p)));
          dest.poli.push({ layer, pts: M[0], chiusa: true, anelli: M, tratteggio: (val(g, 2, '') || '').trim() });
          break;
        }
        case 'TEXT': case 'ATTRIB': {
          if (e.tipo === 'ATTRIB' && (fl(g, 70) & 1)) break; // attributo invisibile
          const t = val(g, 1, ''), h = fl(g, 40, 1), rot = fl(g, 50), wf = fl(g, 41, 1) || 1;
          // Allineamento: 72 orizzontale (0 sinistra, 1 centro, 2 destra, 3 allineato, 4 medio, 5 adattato), 73/74 verticale
          const ah = fl(g, 72), av = e.tipo === 'ATTRIB' ? fl(g, 74) : fl(g, 73);
          const p10 = [fl(g, 10), fl(g, 20)], p11 = [fl(g, 11, p10[0]), fl(g, 21, p10[1])];
          const ins = ah || av ? p11 : p10;
          const w = D.pulisciMtext(t).length * h * 0.62 * wf;
          let c;
          if (ah === 3 || ah === 5) c = centro((p10[0] + p11[0]) / 2, (p10[1] + p11[1]) / 2, 0, h / 2, rot);
          else if (ah === 4) c = ins;
          else c = centro(ins[0], ins[1], ah === 1 ? 0 : ah === 2 ? -w / 2 : w / 2, av === 2 ? 0 : av === 3 ? -h / 2 : h / 2, rot);
          scritta(ins[0], ins[1], c[0], c[1], t, h, rot, mo);
          break;
        }
        case 'MTEXT': {
          let t = ''; for (const [c, v] of g) if (c === 3) t += v; t += val(g, 1, '');
          const h = fl(g, 40, 1), x = fl(g, 10), y = fl(g, 20);
          const dx = val(g, 11), rot = dx != null ? Math.atan2(fl(g, 21), fl(g, 11)) / RAD : fl(g, 50);
          // Punto di attacco 71: 1-3 in alto, 4-6 al centro, 7-9 in basso; sinistra, centro, destra
          const at = fl(g, 71, 1) || 1, righe = (t.match(/\\P/g) || []).length + 1, pulito = D.pulisciMtext(t);
          const w = Math.min(fl(g, 41) || Infinity, pulito.length / righe * h * 0.62), H = righe * h * 1.4;
          const col = (at - 1) % 3, rig = Math.floor((at - 1) / 3);
          const c = centro(x, y, col === 0 ? w / 2 : col === 2 ? -w / 2 : 0, rig === 0 ? -H / 2 : rig === 2 ? H / 2 : 0, rot);
          scritta(x, y, c[0], c[1], t, h, rot, m);
          break;
        }
        case 'INSERT': {
          const b = blocchi[(val(g, 2, '') || '').trim()];
          if (!b || prof > 12) break;
          const ix = fl(g, 10), iy = fl(g, 20), sx = fl(g, 41, 1) || 1, sy = fl(g, 42, 1) || 1, rot = fl(g, 50) * RAD;
          const nc = Math.max(1, fl(g, 70, 1)), nr = Math.max(1, fl(g, 71, 1)), dc = fl(g, 44), dr = fl(g, 45);
          const cs = Math.cos(rot), sn = Math.sin(rot);
          for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
            // MINSERT: righe e colonne nel sistema ruotato del blocco
            const ox = c * dc, oy = r * dr;
            const T = [cs * sx, sn * sx, -sn * sy, cs * sy, ix + ox * cs - oy * sn - (b.base[0] * sx * cs - b.base[1] * sy * sn), iy + ox * sn + oy * cs - (b.base[0] * sx * sn + b.base[1] * sy * cs)];
            const M = per(mo, T);
            b.ent.forEach(x => converti(x, M, layer, dest, prof + 1));
          }
          break;
        }
      }
    }

    const ent = [];
    while (i < cp.length) {
      if (!(cp[i][0] === 0 && cp[i][1].trim() === 'SECTION')) { i++; continue; }
      i++;
      const nome = cp[i] && cp[i][0] === 2 ? cp[i][1].trim() : ''; i++;
      while (i < cp.length && !(cp[i][0] === 0 && cp[i][1].trim() === 'ENDSEC')) {
        if (nome === 'HEADER' && cp[i][0] === 9 && cp[i][1].trim() === '$INSUNITS') { out.unita = parseInt(cp[i + 1][1], 10) || 0; i += 2; continue; }
        if (nome === 'TABLES' && seg() === 'LAYER') {
          const e = entita(), n = (val(e.g, 2, '') || '').trim(), col = fl(e.g, 62, 7);
          if (n) tabLayer[n] = { colore: Math.abs(col), spento: col < 0 || (fl(e.g, 70) & 1) === 1 };
          continue;
        }
        if (nome === 'BLOCKS' && seg() === 'BLOCK') {
          const b = entita(), bn = (val(b.g, 2, '') || '').trim(), blk = { base: [fl(b.g, 10), fl(b.g, 20)], ent: [] };
          while (i < cp.length && seg() !== 'ENDBLK') { if (seg() == null) { i++; continue; } blk.ent.push(entita()); }
          if (seg() === 'ENDBLK') entita();
          if (!/^\*(paper_space|model_space)/i.test(bn)) blocchi[bn] = blk;
          continue;
        }
        if (nome === 'ENTITIES' && seg() != null) { ent.push(entita()); continue; }
        i++;
      }
      i++;
    }
    // I blocchi si espandono alla fine: un blocco può essere usato in un altro definito dopo
    ent.forEach(e => converti(e, ID, '', out, 0));
    const lay = n => (out.layers[n] = out.layers[n] || Object.assign({ poli: 0, chiuse: 0, testi: 0, colore: 7, spento: false }, tabLayer[n] || {}));
    out.poli.forEach(p => { lay(p.layer).poli++; if (p.chiusa) out.layers[p.layer].chiuse++; });
    out.testi.forEach(t => { lay(t.layer).testi++; });
    return out;
  };

  // Fattore per portare il disegno in metri: dall'unità dichiarata ($INSUNITS) oppure, se manca, dalle dimensioni
  // (un piano particellare in metri va da qualche decina di metri a qualche decina di chilometri)
  D.fattoreMetri = dxf => {
    const k = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 14: 0.1 }[dxf.unita];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    dxf.poli.forEach(p => p.pts.forEach(q => { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }));
    const s = Math.max(x1 - x0, y1 - y0);
    // Unità dichiarata non credibile: molti modelli CAD nascono in millimetri ma si disegna in metri. Un piano
    // particellare largo meno di 5 m (o più di 2000 km) con l'unità dichiarata, ma tra 5 m e 200 km letto in metri,
    // è in metri.
    if (k && k !== 1 && isFinite(s) && (s * k < 5 || s * k > 2e6) && s >= 5 && s <= 2e5) { dxf.unitaCorretta = true; return 1; }
    if (k) return k;
    return isFinite(s) && s > 2e5 && s < 2e8 ? 0.001 : 1;
  };

  // Scrittura DXF R12 (per riportare in CAD le aree calcolate con le etichette). layers: {nome: colore ACI}
  D.scrivi = function (poli, testi, layers) {
    const f = n => (Math.round(n * 1000) / 1000).toString();
    const nomi = Object.assign({}, layers || {}); poli.concat(testi).forEach(x => { if (!(x.layer in nomi)) nomi[x.layer] = 7; });
    const o = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC',
      '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LTYPE', '70', '1', '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0.0', '0', 'ENDTAB',
      '0', 'TABLE', '2', 'LAYER', '70', String(Object.keys(nomi).length)];
    Object.entries(nomi).forEach(([n, c]) => o.push('0', 'LAYER', '2', n, '70', '0', '62', String(c), '6', 'CONTINUOUS'));
    o.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
    poli.forEach(p => {
      o.push('0', 'POLYLINE', '8', p.layer, '66', '1', '10', '0', '20', '0', '30', '0', '70', p.chiusa ? '1' : '0');
      p.pts.forEach(q => o.push('0', 'VERTEX', '8', p.layer, '10', f(q[0]), '20', f(q[1]), '30', '0'));
      o.push('0', 'SEQEND', '8', p.layer);
    });
    testi.forEach(t => { o.push('0', 'TEXT', '8', t.layer, '10', f(t.x), '20', f(t.y), '30', '0', '40', f(t.h || 1), '1', String(t.t)); if (t.rot) o.push('50', f(t.rot)); if (t.centro) o.push('72', '1', '73', '2', '11', f(t.x), '21', f(t.y), '31', '0'); });
    o.push('0', 'ENDSEC', '0', 'EOF');
    return o.join('\r\n') + '\r\n';
  };
})(ES);
