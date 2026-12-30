// Dal DXF alle superfici per particella.
// Due modi, anche insieme nello stesso disegno:
//  1) aree d'intervento già «tagliate» sui limiti di particella (polilinee chiuse sui layer esproprio/servitù/occupazione)
//     con dentro il numero della particella originaria (es. «100», «Fg.1 100», «100/a»);
//  2) layer delle particelle catastali + layer delle aree d'intervento: il programma interseca e divide da solo.
// Le sovrapposizioni tra tipi si tolgono per priorità: esproprio > servitù ingombro opere > servitù fascia > occupazione.
(function (ES) {
  'use strict';
  const A = ES.analisi = {}, G = ES.geo, U = ES.U;

  A.TIPI = ['espr', 'servop', 'serv', 'occ'];
  A.RUOLI = {
    part: 'Particelle catastali', espr: 'Esproprio', servop: 'Servitù – ingombro opere', serv: 'Servitù – fascia',
    occ: 'Occupazione temporanea', testi: 'Numeri di particella (solo testi)', sfondo: 'Sfondo (solo disegno)', ignora: 'Non usare'
  };
  // Ruolo proposto in base al nome del layer
  A.ruoloAuto = nome => {
    const n = U.norm(nome);
    // livelli di servizio della tavola (richiami delle ditte, cartiglio, legenda, quote, toponimi, note): non si leggono
    if (/richiam|cartigl|legend|^quot|toponim|^note?\b|annotaz|cornice/.test(n)) return 'ignora';
    if (/espr|esprop|acquisiz/.test(n)) return 'espr';
    if (/ingombr|sedime|manufatt|pozzett|ingombro/.test(n)) return 'servop';
    if (/serv|asserv/.test(n)) return 'serv';
    if (/occup|\bocc\b|tempor|cantier/.test(n)) return 'occ';
    if (/partic|catast|mappa|cxf|confin|fiduc|lotti/.test(n)) return 'part';
    if (/testi|text|numer|etich|label|codic/.test(n)) return 'testi';
    if (/^defpoints$/.test(n)) return 'ignora';
    return 'sfondo';
  };

  // Ruolo proposto per un layer del disegno: i layer spenti o congelati in CAD non si usano
  A.ruoloLayer = (dxf, nome) => (dxf && dxf.layers && dxf.layers[nome] && dxf.layers[nome].spento ? 'ignora' : A.ruoloAuto(nome));

  // Etichetta di particella → {fg, map, sub}. opt.fgMap: «1/100» si legge foglio 1 mappale 100.
  A.etichetta = (t, opt = {}) => {
    const s = String(t || '').trim().replace(/\s+/g, ' ');
    let m;
    if ((m = /^(?:f(?:g|oglio)?\.?)\s*(\d+)[\s,;\-–\/]*(?:(?:m(?:app(?:ale)?)?|p(?:\.?\s?lla|art(?:icella)?)?|n)\.?\s*)?(\.?\d+(?:\/\d+)?)\s*(?:[\/\-_]?\s*([a-z]{1,2}))?(?:\s*sub\.?\s*(\d+))?$/i.exec(s)))
      return { fg: m[1], map: m[2], sub: m[4] || '', fr: m[3] || '' };
    if (opt.fgMap && (m = /^(\d+)\s*[\/\-]\s*(\d+)$/.exec(s))) return { fg: m[1], map: m[2], sub: '', fr: '' };
    // Catasto di origine austriaca (es. Cortina d'Ampezzo): particelle con la barra «8611/16» o edificiali «.123»
    if (!opt.fgMap && (m = /^(?:(?:p\.?\s?(?:f|fond|ed|edif|lla)\.?|mapp?\.?|n\.?)\s*)?(\.?\d+\s*\/\s*\d+|\.\d+)$/i.exec(s))) return { fg: '', map: m[1].replace(/\s/g, ''), sub: '', fr: '' };
    if ((m = /^(?:(?:m(?:app(?:ale)?)?|p(?:\.?\s?lla|art(?:icella)?)?|n)\.?\s*)?(\d+)\s*(?:[\/\-_]?\s*([a-z]{1,2}))?(?:\s*sub\.?\s*(\d+))?$/i.exec(s)))
      return { fg: '', map: m[1], sub: m[3] || '', fr: m[2] || '' };
    return null;
  };
  const nk = v => String(v ?? '').trim().replace(/^0+(?=\d)/, '').toLowerCase();
  A.chiave = (fg, map, sub) => nk(fg) + '|' + nk(map) + (nk(sub) ? '|' + nk(sub) : '');

  // opt: {ruoli:{layer:ruolo}, fg (foglio predefinito), comune, fgMap, sottrai (true), scheggia (mq, 0.5), poligonizza (true)}
  // Scritte «FOGLIO 10» (anche «Fg. 10», «Foglio di mappa 10 sez. A») sparse nel disegno: {x, y, fg}
  A.scritteFoglio = testi => (testi || []).map(t => {
    if (/mapp|p\.?\s?lla|partic|\bsub\b/i.test(t.t)) return null;
    const m = /(?:^|[\s\-–(])(?:foglio(?:\s+di\s+mappa)?|f\.?\s?d\.?\s?m\.?|fg)\.?\s*(?:n\.?\s*|n°\s*)?(?:(?:[a-zà-ù'’]{2,}\s+){1,3})?(\d{1,4})\s*([a-z])?(?:\s*(?:sez(?:ione)?|all(?:egato|\.)?)\.?\s*([a-z]))?\s*(?:$|[\s\-–)])/i.exec(t.t);
    return m ? { x: t.x, y: t.y, fg: m[1] } : null;
  }).filter(Boolean);
  A.importaDxf = function (dxf, opt) {
    // il foglio delle particelle senza foglio nell'etichetta: dalla scritta «FOGLIO n» più vicina
    if (!opt.fgDa) { const F = A.scritteFoglio(dxf.testi); if (F.length) opt = { ...opt, fgDa: (x, y) => F.reduce((b, f) => (Math.hypot(f.x - x, f.y - y) < Math.hypot(b.x - x, b.y - y) ? f : b)).fg }; }
    opt = Object.assign({ sottrai: true, scheggia: 0.5, poligonizza: true, tol: 0.01, spazio: 0.2 }, opt || {});
    const ruolo = l => (opt.ruoli && opt.ruoli[l]) || A.ruoloLayer(dxf, l);
    const avvisi = [];
    const chiusi = { part: [], espr: [], servop: [], serv: [], occ: [] }, aperte = [], sfondo = [], chiusePart = [], aperteAree = { espr: [], servop: [], serv: [], occ: [] };
    // contorni chiusi e dei tratteggi di ogni tipo d'area: servono se nello stesso tipo ci sono anche linee aperte
    const anelliAree = { espr: [], servop: [], serv: [], occ: [] };
    dxf.poli.forEach(p => {
      const r = ruolo(p.layer);
      if (r === 'ignora' || r === 'testi') return;
      // Tratteggio: tutti i contorni insieme, quelli interni sono buchi (pari e dispari)
      if (p.anelli) {
        if (r === 'sfondo') { p.anelli.forEach(a => sfondo.push({ layer: p.layer, pts: a, chiusa: true })); return; }
        const R = p.anelli.map(a => G.pulisci(a)).filter(Boolean);
        const M = R.length === 1 ? [[R[0]]] : G.pariDispari(R);
        M.forEach(P => { if (r === 'part') chiusePart.push({ layer: p.layer, pts: P[0], chiusa: true, buchi: P.slice(1) }); else chiusi[r].push({ layer: p.layer, poly: P }); });
        if (anelliAree[r]) R.forEach(a => anelliAree[r].push({ layer: p.layer, pts: a, chiusa: true }));
        return;
      }
      if (r === 'sfondo') { sfondo.push({ layer: p.layer, pts: p.pts, chiusa: p.chiusa }); return; }
      if (r === 'part' && !p.chiusa) {
        // Polilinea aperta ma con estremi coincidenti: è chiusa di fatto
        const a = p.pts[0], b = p.pts[p.pts.length - 1];
        if (p.pts.length > 3 && Math.hypot(a[0] - b[0], a[1] - b[1]) <= opt.tol) { const q = G.pulisci(p.pts); if (q) chiusePart.push({ layer: p.layer, pts: q, chiusa: true }); }
        else aperte.push(p);
        return;
      }
      const q = p.chiusa || Math.hypot(p.pts[0][0] - p.pts[p.pts.length - 1][0], p.pts[0][1] - p.pts[p.pts.length - 1][1]) <= opt.tol ? G.pulisci(p.pts) : null;
      if (q && r === 'part') chiusePart.push({ layer: p.layer, pts: q, chiusa: true });
      else if (q) { chiusi[r].push({ layer: p.layer, poly: [q] }); anelliAree[r].push({ layer: p.layer, pts: q, chiusa: true }); }
      else if (r !== 'part') aperteAree[r].push(p);
    });
    // Aree d'intervento disegnate a tratti (LINE, polilinee aperte o con un piccolo spazio prima della chiusura):
    // si ricostruiscono i contorni; quello che resta aperto si disegna ma non si conta
    A.TIPI.forEach(r => {
      const L = aperteAree[r]; if (!L.length) return;
      // Le linee aperte spesso chiudono appoggiandosi ai contorni chiusi vicini (aree confinanti disegnate una dopo
      // l'altra, con il lato in comune tracciato una volta sola): si ricostruiscono tutte le aree del tipo insieme,
      // contorni chiusi e dei tratteggi compresi, e le facce trovate prendono il posto dei contorni originali
      const facce = G.poligonizza(L.concat(anelliAree[r]), opt.tol, opt.spazio);
      if (facce.length) chiusi[r] = facce.map(P => ({ layer: L[0].layer, poly: P }));
      const usate = new Set(); facce.forEach(P => P.forEach(a => a.forEach(v => usate.add(Math.round(v[0] * 100) + ',' + Math.round(v[1] * 100)))));
      const rimaste = L.filter(p => !p.pts.every(v => usate.has(Math.round(v[0] * 100) + ',' + Math.round(v[1] * 100))));
      rimaste.forEach(p => sfondo.push({ layer: p.layer, pts: p.pts, chiusa: false }));
      if (facce.length) avvisi.push(`Layer «${L[0].layer}»: aree ricostruite unendo linee aperte e contorni chiusi (${facce.length})`);
      if (rimaste.length) avvisi.push(`Layer «${L[0].layer}»: ${rimaste.length} ${rimaste.length === 1 ? 'linea non chiusa disegnata' : 'linee non chiuse disegnate'} ma non conteggiate`);
    });
    // Confini catastali disegnati a tratti: si ricostruiscono i poligoni
    // Se ci sono linee sciolte anche i contorni chiusi entrano nel grafo: le linee che vi si appoggiano chiudono le particelle vicine
    if (!(opt.poligonizza && aperte.length)) chiusePart.forEach(c => chiusi.part.push({ layer: c.layer, poly: [c.pts, ...(c.buchi || [])] }));
    if (opt.poligonizza && aperte.length) {
      const facce = G.poligonizza(aperte.concat(chiusePart), opt.tol, opt.spazio);
      facce.forEach(P => chiusi.part.push({ layer: aperte[0].layer, poly: P }));
      if (facce.length) avvisi.push(`${facce.length} particelle ricostruite da linee sciolte`);
    }

    // Testi: a ogni testo il poligono più piccolo che lo contiene, per ciascun gruppo
    // (le scritte «FOGLIO n» danno il foglio, non sono numeri di particella)
    // (si usa il centro della scritta, non il punto d'inserimento: un numero allineato a sinistra o in basso può avere il
    // punto d'inserimento fuori dalla sua particella)
    const testi = dxf.testi.filter(t => ruolo(t.layer) !== 'ignora' && !A.scritteFoglio([t]).length)
      .map(t => (t.cx != null ? { ...t, x: t.cx, y: t.cy, x0: t.x, y0: t.y } : t));
    // Legenda disegnata sugli stessi layer (riquadro con «LEGENDA» e campioni di tratteggio): non è un'area
    {
      const leg = dxf.testi.filter(t => /^\s*legenda\b/i.test(t.t)).map(t => (t.cx != null ? { x: t.cx, y: t.cy, h: t.h } : t));
      if (leg.length) {
        const cornici = [];
        Object.keys(chiusi).forEach(r => chiusi[r].forEach(p => { if (leg.some(t => G.inPoly(t.x, t.y, p.poly))) cornici.push(G.bboxPts(p.poly[0])); }));
        const dentroCornice = p => { const b = G.bboxPts(p.poly[0]); return cornici.some(c => b[0] >= c[0] - 1e-6 && b[1] >= c[1] - 1e-6 && b[2] <= c[2] + 1e-6 && b[3] <= c[3] + 1e-6); };
        const conNumero = p => testi.some(t => A.etichetta(t.t, opt) && G.inPoly(t.x, t.y, p.poly));
        let tolti = 0;
        Object.keys(chiusi).forEach(r => { const n = chiusi[r].length; chiusi[r] = chiusi[r].filter(p => !(dentroCornice(p) && !conNumero(p))); tolti += n - chiusi[r].length; });
        if (tolti) avvisi.push(`Legenda riconosciuta: ${tolti} ${tolti === 1 ? 'contorno escluso' : 'contorni esclusi'} dal conteggio`);
      }
    }
    const assegna = (polys, filtro) => {
      polys.forEach(p => { p.b = G.bboxPts(p.poly[0]); p.a = G.areaPoly(p.poly); p.testi = []; });
      testi.forEach(t => {
        if (!filtro(t)) return;
        let best = null;
        polys.forEach(p => { if (t.x >= p.b[0] && t.x <= p.b[2] && t.y >= p.b[1] && t.y <= p.b[3] && G.inPoly(t.x, t.y, p.poly) && (!best || p.a < best.a)) best = p; });
        if (best) best.testi.push(t);
      });
    };
    const leggi = (p, pref) => {
      // prima le scritte del layer stesso, poi quelle dei layer dei numeri e delle particelle, per ultime quelle dello
      // sfondo (quote altimetriche, numeri civici…); a parità, la più alta
      const rango = t => (t.layer === pref ? 0 : ['part', 'testi'].includes(ruolo(t.layer)) ? 1 : ruolo(t.layer) === 'sfondo' ? 3 : 2);
      const L = p.testi.slice().sort((a, b) => rango(a) - rango(b) || b.h - a.h);
      for (const t of L) { const e = A.etichetta(t.t, opt); if (e) return { ...e, fg: e.fg || (opt.fgDa && opt.fgDa(t.x, t.y)) || opt.fg || '', testo: t.t }; }
      return null;
    };

    // Particelle catastali
    assegna(chiusi.part, t => ['part', 'testi', 'sfondo'].includes(ruolo(t.layer)));
    // Numeri scritti appena fuori dal contorno (particelle strette, scritta a cavallo del confine): vanno alla particella
    // senza numero più vicina, se distano dal suo confine meno di due altezze della scritta
    {
      const dentro = new Set(); chiusi.part.forEach(p => p.testi.forEach(t => dentro.add(t)));
      const senza = chiusi.part.filter(p => p.poly.length <= 3 && !p.testi.some(t => A.etichetta(t.t, opt)));
      const coppie = [];
      testi.filter(t => !dentro.has(t) && ['part', 'testi'].includes(ruolo(t.layer)) && A.etichetta(t.t, opt)).forEach(t => {
        const lim = Math.max(2 * (t.h || 0), 0.5);
        senza.forEach(p => { if (t.x < p.b[0] - lim || t.x > p.b[2] + lim || t.y < p.b[1] - lim || t.y > p.b[3] + lim) return; const d = G.distAnello(t.x, t.y, p.poly[0]); if (d <= lim) coppie.push({ t, p, d }); });
      });
      const usatoT = new Set(), usatoP = new Set();
      coppie.sort((a, b) => a.d - b.d).forEach(c => { if (usatoT.has(c.t) || usatoP.has(c.p)) return; usatoT.add(c.t); usatoP.add(c.p); c.p.testi.push(c.t); });
      if (usatoP.size) avvisi.push(`${usatoP.size} ${usatoP.size === 1 ? 'numero scritto' : 'numeri scritti'} appena fuori dalla particella: ${usatoP.size === 1 ? 'assegnato' : 'assegnati'} alla particella vicina senza numero (verifica)`);
    }
    const part = chiusi.part.map(p => {
      // Un poligono con dentro tre o più buchi è lo «sfondo» tra le particelle (la zona fuori dai confini), non una particella
      const e = p.poly.length > 3 ? null : leggi(p, p.layer);
      return { k: e ? A.chiave(e.fg, e.map, e.sub) : null, fg: e ? e.fg : '', map: e ? e.map : '', sub: e ? e.sub : '', mp: G.arrotonda([p.poly]), a: p.a, b: p.b };
    });
    // Particelle doppie (polilinea chiusa e contorno ricostruito dalle linee): resta quella con il numero
    for (let i = part.length - 1; i >= 0; i--) {
      const p = part[i];
      const gemella = part.find((q, j) => j !== i && Math.abs(q.a - p.a) <= Math.max(0.5, p.a * 0.005) && Math.abs(q.b[0] - p.b[0]) + Math.abs(q.b[1] - p.b[1]) + Math.abs(q.b[2] - p.b[2]) + Math.abs(q.b[3] - p.b[3]) < Math.max(0.2, Math.sqrt(p.a) * 0.02) && (q.k || (!p.k && j < i)));
      if (gemella && !p.k) part.splice(i, 1);
    }
    const senzaNum = part.filter(p => !p.k).length;
    if (senzaNum) avvisi.push(`${senzaNum} poligoni di particella senza numero leggibile (strade, acque o testo mancante)`);
    const doppie = {}; part.forEach(p => { if (p.k) doppie[p.k] = (doppie[p.k] || 0) + 1; });
    const ripet = Object.keys(doppie).filter(k => doppie[k] > 1);
    if (ripet.length > 4) avvisi.push(`${ripet.length} particelle compaiono in più poligoni (le superfici si sommano): ${ripet.slice(0, 12).map(k => k.replace(/\|/g, ' / ')).join(', ')}${ripet.length > 12 ? '…' : ''}`);
    else ripet.forEach(k => avvisi.push(`La particella ${k.replace(/\|/g, ' / ')} compare in ${doppie[k]} poligoni: le superfici si sommano`));

    // Aree d'intervento: etichette lette prima di togliere le sovrapposizioni
    const interv = [];
    A.TIPI.forEach(tipo => {
      assegna(chiusi[tipo], t => ruolo(t.layer) !== 'part' || !chiusi.part.length);
      chiusi[tipo].forEach(p => interv.push({ tipo, layer: p.layer, poly: p.poly, lab: leggi(p, p.layer) }));
    });
    const unioni = {};
    A.TIPI.forEach(t => { unioni[t] = G.unione(interv.filter(x => x.tipo === t).map(x => [x.poly])); });
    const pezzi = [], giaContato = {};
    // Numero di particella scritto dentro un pezzo (per i pezzi che non cadono in una particella disegnata)
    const etichettaDentro = (M, pref) => {
      for (const t of testi) {
        if (ruolo(t.layer) === 'ignora' || !G.inMP(t.x, t.y, M)) continue;
        const e = A.etichetta(t.t, opt); if (e) return { ...e, fg: e.fg || (opt.fgDa && opt.fgDa(t.x, t.y)) || opt.fg || '' };
      }
      return pref || null;
    };
    interv.forEach(x => {
      let mp = [x.poly];
      if (opt.sottrai) { const sopra = A.TIPI.slice(0, A.TIPI.indexOf(x.tipo)).map(t => unioni[t]); mp = G.differenza(mp, ...sopra); }
      // Aree dello stesso tipo disegnate due volte (frequente nei PDF): si conta solo la parte non ancora contata
      if (giaContato[x.tipo] && giaContato[x.tipo].length) mp = G.differenza(mp, giaContato[x.tipo]);
      if (!mp.length || G.areaMP(mp) < 1e-4) return;
      giaContato[x.tipo] = G.unione([giaContato[x.tipo] || [], mp].filter(m => m.length));
      const bb = G.bboxMP(mp);
      const cand = part.filter(p => G.bboxOverlap(p.b, bb));
      if (cand.length) {
        let dentro = 0;
        cand.forEach(p => {
          const q = G.intersezione(mp, p.mp), a = G.areaMP(q);
          if (a < opt.scheggia) return;
          dentro += a;
          const lab = p.k ? { fg: p.fg, map: p.map, sub: p.sub } : etichettaDentro(q, null);
          pezzi.push({ tipo: x.tipo, layer: x.layer, mp: G.arrotonda(q), a, fg: lab ? lab.fg : '', map: lab ? lab.map : '', sub: lab ? lab.sub : '', da: p.k ? 'catasto' : (x.lab ? 'etichetta' : '') });
        });
        const resto = G.areaMP(mp) - dentro;
        if (resto >= opt.scheggia) {
          // Parti fuori dalle particelle disegnate: ogni pezzo prende il numero scritto dentro di sé
          // (o, se il poligono era già tagliato su una sola particella, la sua etichetta)
          const fuori = G.differenza(mp, ...cand.map(p => p.mp));
          fuori.forEach(P => {
            const a = G.areaPoly(P); if (a < opt.scheggia) return;
            const lab = etichettaDentro([P], cand.length ? null : x.lab);
            pezzi.push({ tipo: x.tipo, layer: x.layer, mp: G.arrotonda([P]), a, fg: lab ? lab.fg : '', map: lab ? lab.map : '', sub: lab ? lab.sub : '', da: lab ? 'etichetta' : '' });
          });
        }
      } else {
        pezzi.push({ tipo: x.tipo, layer: x.layer, mp: G.arrotonda(mp), a: G.areaMP(mp), fg: x.lab ? x.lab.fg : '', map: x.lab ? x.lab.map : '', sub: x.lab ? x.lab.sub : '', da: x.lab ? 'etichetta' : '' });
      }
    });
    pezzi.forEach(p => { p.id = U.id(); p.k = p.map ? A.chiave(p.fg, p.map, p.sub) : null; });
    const na = pezzi.filter(p => !p.k).length;
    if (na) avvisi.push(`${na} aree d'intervento senza particella: assegnale a mano nella scheda «Importa»`);

    // Testi da riportare nella tavola: i numeri di particella
    const etich = testi.filter(t => ['part', 'testi'].includes(ruolo(t.layer)) && A.etichetta(t.t, opt)).map(t => ({ x: t.x, y: t.y, t: t.t, h: t.h, rot: t.rot }));
    const bbox = [Infinity, Infinity, -Infinity, -Infinity];
    part.forEach(p => G.bboxMP(p.mp, bbox)); pezzi.forEach(p => G.bboxMP(p.mp, bbox)); sfondo.forEach(l => G.bboxPts(l.pts, bbox));
    part.forEach(p => { delete p.b; });
    return { comune: opt.comune || '', part, pezzi, sfondo, etich, bbox: isFinite(bbox[0]) ? bbox : [0, 0, 1, 1], avvisi };
  };

  // Planimetria ricostruita → DXF con i layer del programma: si modifica in CAD (numeri, confini, aree mancanti) e si
  // reimporta con «Importa DXF»: i nomi dei layer sono quelli che il programma riconosce da solo, coordinate in metri.
  A.LAYER_DXF = { part: ['PARTICELLE', 7], num: ['PARTICELLE_NUMERI', 3], espr: ['ESPROPRIO', 1], servop: ['SERVITU_INGOMBRO_OPERE', 6], serv: ['SERVITU_FASCIA', 5], occ: ['OCCUPAZIONE_TEMPORANEA', 30], sfondo: ['SFONDO_CARTOGRAFIA', 8] };
  A.esportaDxf = geo => {
    const L = A.LAYER_DXF, poli = [], testi = [];
    let buchi = 0;
    const anello = (r, layer) => { const pts = r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r; if (pts.length > 2) poli.push({ layer, pts, chiusa: true }); };
    const etichetta = (o, q) => (o.fg ? 'Fg.' + o.fg + ' mapp.' : 'mapp.') + o.map + (o.sub ? ' sub ' + o.sub : '');
    const hT = a => Math.max(0.4, Math.min(2.5, Math.sqrt(a) / 8));
    // Particelle: contorno esterno (le enclavi sono particelle a sé) e numero nel punto interno
    (geo.part || []).forEach(q => (q.mp || []).forEach((P, i) => {
      anello(P[0], L.part[0]);
      if (q.map && i === 0) { const [x, y] = G.puntoEtichetta(P); testi.push({ layer: L.num[0], x, y, t: etichetta(q), h: hT(q.a || G.areaMP(q.mp)), centro: true }); }
    }));
    // Aree d'intervento: per tipo, unite (strisce intere, comode da modificare); dove l'unione lascia fori si tengono i pezzi
    A.TIPI.forEach(t => {
      const Z = (geo.pezzi || []).filter(z => z.tipo === t); if (!Z.length) return;
      const sciolte = Z.filter(z => z.k && z.da !== 'catasto' || !z.k), cat = Z.filter(z => !sciolte.includes(z));
      // i fori interni si tolgono tagliando l'area in pezzi senza fori (il DXF ha solo contorni chiusi);
      // le schegge (meno di 0,05 m²) e i doppioni si scartano
      const visti = new Set(), metti = (P, testo, h) => G.senzaBuchi(P).forEach(r => {
        const a = Math.abs(G.areaAnello(r)); if (a < 0.05) return;
        const b = G.bboxPts(r), k = t + b.map(v => Math.round(v * 20)).join(',') + ':' + Math.round(a * 20); if (visti.has(k)) return; visti.add(k);
        anello(r, L[t][0]);
        if (testo) { const [x, y] = G.puntoEtichetta([r]); testi.push({ layer: L[t][0], x, y, t: testo, h, centro: true }); }
      });
      (cat.length ? G.unione(cat.map(z => z.mp)) : []).forEach(P => metti(P));
      // Aree fuori dalle particelle disegnate (o assegnate a mano): ognuna con il suo numero scritto dentro
      sciolte.forEach(z => z.mp.forEach(P => metti(P, z.map ? etichetta(z) : '', hT(z.a) * 0.8)));
    });
    (geo.sfondo || []).forEach(l => { if (l.pts && l.pts.length > 1) poli.push({ layer: L.sfondo[0], pts: l.pts, chiusa: !!l.chiusa }); });
    const layers = {}; Object.values(L).forEach(([n, c]) => { layers[n] = c; });
    return { dxf: ES.dxf.scrivi(poli, testi, layers), buchi, n: { part: (geo.part || []).length, aree: (geo.pezzi || []).length } };
  };

  // Unisce un nuovo import alla geometria della pratica (più fogli o più file)
  A.unisciGeo = (geo, nuovo, sostituisci) => {
    if (!geo || sostituisci) return nuovo;
    const bbox = geo.bbox.slice();
    G.bboxPts([[nuovo.bbox[0], nuovo.bbox[1]], [nuovo.bbox[2], nuovo.bbox[3]]], bbox);
    return { comune: geo.comune || nuovo.comune || '', origine: geo.origine || nuovo.origine, scala: geo.scala || nuovo.scala, part: geo.part.concat(nuovo.part), pezzi: geo.pezzi.concat(nuovo.pezzi), sfondo: geo.sfondo.concat(nuovo.sfondo), etich: geo.etich.concat(nuovo.etich), bbox, avvisi: nuovo.avvisi };
  };

  // Fogli dal piano particellare: un'area o particella del disegno con un mappale che nel piano c'è una sola volta,
  // ma su un altro foglio (foglio non scritto nel disegno, o dedotto dalla scritta più vicina), prende quel foglio.
  A.fogliDalPiano = (geo, particelle) => {
    if (!geo || !(particelle || []).length) return 0;
    const chiavi = new Set(particelle.map(x => A.chiave(x.fg, x.map, x.sub))), perMap = new Map();
    particelle.forEach(x => { const m = nk(x.map) + '|' + nk(x.sub); perMap.set(m, perMap.has(m) && perMap.get(m) !== x.fg ? null : x.fg); });
    let n = 0;
    (geo.part || []).concat(geo.pezzi || []).forEach(z => {
      if (!z.map || chiavi.has(z.k)) return;
      const fg = perMap.get(nk(z.map) + '|' + nk(z.sub));
      if (fg && fg !== z.fg) { z.fg = fg; z.k = A.chiave(fg, z.map, z.sub); n++; }
    });
    return n;
  };

  // Cambia la scala del disegno (scala del PDF sbagliata, DXF in millimetri o centimetri, taratura su una misura):
  // tutte le coordinate × f, le superfici × f². Le superfici inserite a mano nelle particelle non cambiano.
  A.scalaGeo = (geo, f) => {
    if (!geo || !(f > 0) || f === 1) return geo;
    const sc = M => M.map(P => P.map(r => r.map(q => [q[0] * f, q[1] * f])));
    (geo.part || []).forEach(p => { p.mp = sc(p.mp); p.a *= f * f; });
    (geo.pezzi || []).forEach(z => { z.mp = sc(z.mp); z.a *= f * f; });
    (geo.sfondo || []).forEach(l => { l.pts = l.pts.map(q => [q[0] * f, q[1] * f]); });
    (geo.etich || []).forEach(t => { t.x *= f; t.y *= f; if (t.h) t.h *= f; });
    if (geo.bbox) geo.bbox = geo.bbox.map(v => v * f);
    if (geo.scala) geo.scala = Math.round(geo.scala * f * 1000) / 1000;
    return geo;
  };

  // Superfici per particella dai pezzi: {chiave: {espr, servop, serv, occ, graf}}
  A.superfici = geo => {
    const S = {};
    if (!geo) return S;
    (geo.part || []).forEach(p => { if (p.k) (S[p.k] = S[p.k] || { espr: 0, servop: 0, serv: 0, occ: 0, graf: 0 }).graf += p.a; });
    (geo.pezzi || []).forEach(p => { if (p.k) (S[p.k] = S[p.k] || { espr: 0, servop: 0, serv: 0, occ: 0, graf: 0 })[p.tipo] += p.a; });
    return S;
  };

  // Superfici d'intervento effettive di una particella: valore manuale se c'è, altrimenti dal disegno
  // (ragguagliato alla superficie catastale se richiesto), arrotondato al metro quadrato come in catasto.
  A.aree = (p, S, impost) => {
    const s = S[A.chiave(p.fg, p.map, p.sub)] || S[A.chiave(p.fg, p.map, '')] || null;
    const f = impost && impost.ragguaglio && s && s.graf > 0 && p.sup > 0 ? p.sup / s.graf : 1;
    const o = {};
    A.TIPI.forEach(t => {
      const m = p.man && p.man[t];
      o[t] = m != null && m !== '' ? U.num(m) : s ? Math.round(s[t] * f) : 0;
    });
    o.graf = s ? s.graf : 0; o.fatt = f; o.disegno = !!s;
    // Aree d'intervento più grandi della superficie catastale (errori della mappa): decide l'operatore.
    // p.limite = 'catasto' → le superfici dal disegno si riducono in proporzione fino alla superficie catastale;
    // p.limite = 'disegno' → si tiene la misura (nessuna segnalazione); vuoto → segnalato tra i problemi.
    const tot = A.TIPI.reduce((x, t) => x + o[t], 0), sup = U.num(p.sup);
    o.eccede = sup > 0 && tot > sup + 0.5 ? tot - sup : 0;
    if (o.eccede && p.limite === 'catasto') {
      const auto = A.TIPI.filter(t => !(p.man && p.man[t] != null && p.man[t] !== '') && o[t] > 0), sa = auto.reduce((x, t) => x + o[t], 0);
      if (sa > 0) {
        const fisso = tot - sa, k = Math.max(0, sup - fisso) / sa;
        auto.forEach(t => { o[t] = Math.round(o[t] * k); });
        const diff = Math.max(0, sup - fisso) - auto.reduce((x, t) => x + o[t], 0), big = auto.slice().sort((a, b) => o[b] - o[a])[0];
        if (big) o[big] += Math.round(diff);
        o.ridotto = tot;
      }
    }
    return o;
  };

  // Confini (N-E-S-O) dai poligoni catastali: particelle che toccano il contorno, per direzione dal baricentro
  A.confini = (geo, k, tol = 0.05) => {
    if (!geo) return '';
    const me = geo.part.filter(p => p.k === k); if (!me.length) return '';
    const mb = G.bboxMP(me.flatMap(p => p.mp)), c = [(mb[0] + mb[2]) / 2, (mb[1] + mb[3]) / 2];
    const lati = { N: new Set(), E: new Set(), S: new Set(), O: new Set() };
    const seg = []; me.forEach(p => p.mp.forEach(P => P.forEach(r => r.forEach((q, i) => seg.push([q, r[(i + 1) % r.length]])))));
    const vicino = (x, y) => seg.some(([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)); return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y) <= tol; });
    geo.part.forEach(p => {
      if (p.k === k) return;
      const pb = G.bboxMP(p.mp); if (!G.bboxOverlap([mb[0] - tol, mb[1] - tol, mb[2] + tol, mb[3] + tol], pb)) return;
      const tocchi = []; p.mp.forEach(P => P.forEach(r => r.forEach(q => { if (vicino(q[0], q[1])) tocchi.push(q); })));
      if (tocchi.length < 2) return;
      const mx = tocchi.reduce((s, q) => s + q[0], 0) / tocchi.length, my = tocchi.reduce((s, q) => s + q[1], 0) / tocchi.length;
      const ang = Math.atan2(my - c[1], mx - c[0]) * 180 / Math.PI;
      const lato = ang > 45 && ang <= 135 ? 'N' : ang > -45 && ang <= 45 ? 'E' : ang > -135 && ang <= -45 ? 'S' : 'O';
      lati[lato].add(p.k ? (p.fg ? 'Fg.' + p.fg + ' ' : '') + 'Mapp.' + p.map : 'strada/acque');
    });
    return ['N', 'E', 'S', 'O'].filter(l => lati[l].size).map(l => l + ': ' + [...lati[l]].sort(U.cmp).join(', ')).join('; ');
  };
})(ES);
