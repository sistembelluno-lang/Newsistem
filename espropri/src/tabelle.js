// Lettura di tabelle: CSV (separatore ; , o tabulazione) ed Excel .xlsx, senza librerie esterne.
// Il risultato è sempre {fogli:[{nome, righe:[[...celle]]}]}.
(function (ES) {
  'use strict';
  const T = ES.tab = {};

  T.csv = function (testo) {
    const s = String(testo).replace(/^﻿/, '');
    const prima = s.split(/\r?\n/).find(l => l.trim()) || '';
    const cont = c => (prima.match(new RegExp('\\' + c, 'g')) || []).length;
    const sep = ['\t', ';', ','].sort((a, b) => cont(b) - cont(a))[0];
    const righe = []; let riga = [], cella = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) {
        if (c === '"') { if (s[i + 1] === '"') { cella += '"'; i++; } else q = false; }
        else cella += c;
      } else if (c === '"' && cella === '') q = true;
      else if (c === sep) { riga.push(cella); cella = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; riga.push(cella); righe.push(riga); riga = []; cella = ''; }
      else cella += c;
    }
    if (cella !== '' || riga.length) { riga.push(cella); righe.push(riga); }
    return { fogli: [{ nome: 'CSV', righe: righe.filter(r => r.some(x => String(x).trim())) }] };
  };

  // ---- XLSX: è un archivio ZIP di file XML ----
  async function inflate(bytes) {
    const ds = new DecompressionStream('deflate-raw');
    const out = new Response(new Blob([bytes]).stream().pipeThrough(ds));
    return new Uint8Array(await out.arrayBuffer());
  }
  async function unzip(buf) {
    const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength), files = {};
    let e = b.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Il file non è un archivio .xlsx valido');
    const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true);
    const dec = new TextDecoder('utf-8');
    for (let i = 0; i < n; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const metodo = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true);
      const ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
      const nome = dec.decode(b.subarray(p + 46, p + 46 + ln));
      const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
      files[nome] = { metodo, dati: b.subarray(start, start + csize) };
      p += 46 + ln + lx + lc;
    }
    return {
      nomi: () => Object.keys(files),
      async byte(nome) { const f = files[nome]; return f.metodo === 8 ? await inflate(f.dati) : f.dati.slice(); },
      async testo(nome) {
        const f = files[nome] || files[Object.keys(files).find(k => k.toLowerCase() === nome.toLowerCase())];
        if (!f) return null;
        const raw = f.metodo === 8 ? await inflate(f.dati) : f.dati;
        return dec.decode(raw);
      }
    };
  }
  const ent = s => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, x) => ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[x.toLowerCase()] ??
    String.fromCodePoint(x[1] === 'x' || x[1] === 'X' ? parseInt(x.slice(2), 16) : parseInt(x.slice(1), 10))));
  // Excel scrive i caratteri di controllo come «_x000D_» (es. un a capo nell'intestazione «Superficie_x000d_(mq)»)
  const ctrl = s => s.replace(/_x([0-9a-fA-F]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
  const testoNodi = xml => { let s = ''; xml.replace(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, (m, t) => { s += ctrl(ent(t)); }); return s; };
  const colIdx = ref => { const m = /^([A-Z]+)/.exec(ref); let n = 0; for (const c of m[1]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };

  // Tutti i file di un archivio: {nome: Uint8Array} (per compilare i modelli Word)
  T.unzipTutto = async function (buf) {
    const z = await unzip(buf), out = {};
    for (const n of z.nomi()) out[n] = await z.byte(n);
    return out;
  };

  T.xlsx = async function (buf) {
    const z = await unzip(buf);
    const ss = [];
    const sst = await z.testo('xl/sharedStrings.xml');
    if (sst) sst.replace(/<si>([\s\S]*?)<\/si>/g, (m, x) => { ss.push(testoNodi(x)); });
    const wb = await z.testo('xl/workbook.xml') || '';
    const rels = await z.testo('xl/_rels/workbook.xml.rels') || '';
    const target = {};
    rels.replace(/<Relationship\b[^>]*>/g, r => { const id = /Id="([^"]+)"/.exec(r), t = /Target="([^"]+)"/.exec(r); if (id && t) target[id[1]] = t[1]; });
    const fogli = [];
    const sheets = []; wb.replace(/<sheet\b[^>]*>/g, s => { const nm = /name="([^"]*)"/.exec(s), rid = /r:id="([^"]+)"/.exec(s); sheets.push({ nome: nm ? ent(nm[1]) : 'Foglio', rid: rid && rid[1] }); });
    if (!sheets.length) sheets.push({ nome: 'Foglio1', path: 'xl/worksheets/sheet1.xml' });
    for (const sh of sheets) {
      let p = sh.path || target[sh.rid] || '';
      p = p.replace(/^\//, ''); if (!p.startsWith('xl/')) p = 'xl/' + p;
      const xml = await z.testo(p); if (!xml) continue;
      const righe = [];
      xml.replace(/<row\b[^>]*>([\s\S]*?)<\/row>/g, (m, rx) => {
        const r = [];
        rx.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (mm, at, inner) => {
          const ref = /r="([A-Z]+\d+)"/.exec(at), t = (/t="(\w+)"/.exec(at) || [])[1];
          const vv = inner && /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner);
          let val = '';
          if (t === 's') val = vv ? ss[+vv[1]] ?? '' : '';
          else if (t === 'inlineStr') val = inner ? testoNodi(inner) : '';
          else if (t === 'str' || t === 'e') val = vv ? ent(vv[1]) : '';
          else if (t === 'b') val = vv ? (vv[1] === '1' ? 'VERO' : 'FALSO') : '';
          else val = vv ? +vv[1] : '';
          const i = ref ? colIdx(ref[1]) : r.length;
          while (r.length < i) r.push('');
          r[i] = val;
        });
        const nr = /<row\b[^>]*\br="(\d+)"/.exec(m); if (nr) { while (righe.length < +nr[1] - 1) righe.push([]); }
        righe.push(r);
      });
      // Celle unite (es. numero di ditta o foglio scritto una volta per più righe): il valore vale per tutta l'unione
      xml.replace(/<mergeCell\b[^>]*ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g, (m, c0, r0, c1, r1) => riempiUnione(righe, +r0 - 1, colIdx(c0), +r1 - 1, colIdx(c1)));
      fogli.push({ nome: sh.nome, righe: righe.filter(r => r.some(x => String(x).trim())) });
    }
    return { fogli };
  };

  // Le unioni verticali ripetono il valore nelle righe sotto; quelle solo orizzontali (titoli) restano nella prima cella
  function riempiUnione(righe, r0, c0, r1, c1) {
    if (r1 <= r0) return;
    const v = (righe[r0] || [])[c0]; if (v == null || v === '') return;
    for (let r = r0; r <= r1; r++) { const R = righe[r] = righe[r] || []; while (R.length <= c0) R.push(''); if (R[c0] === '' || R[c0] == null) R[c0] = v; }
    void c1;
  }

  // ---- ODS (LibreOffice Calc) ----
  T.ods = async function (buf) {
    const z = await unzip(buf), xml = await z.testo('content.xml');
    if (!xml) throw new Error('Il file non è un foglio .ods valido');
    const fogli = [];
    xml.replace(/<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g, (m, at, corpo) => {
      const nome = ent((/table:name="([^"]*)"/.exec(at) || [])[1] || 'Foglio'), righe = [], unioni = [];
      corpo.replace(/<table:table-row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g, (mr, ra, rx) => {
        const r = [];
        (rx || '').replace(/<table:(?:covered-)?table-cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g, (mc, ca, cx) => {
          const tipo = (/office:value-type="(\w+)"/.exec(ca) || [])[1], vv = /office:value="([^"]*)"/.exec(ca), dv = /office:date-value="([^"]*)"/.exec(ca);
          let val = tipo === 'float' || tipo === 'percentage' || tipo === 'currency' ? (vv ? +vv[1] : '') : dv ? dv[1].slice(0, 10).split('-').reverse().join('/') : '';
          if (val === '' && cx) { const P = []; cx.replace(/<text:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/text:p>)/g, (mp, t) => { P.push(ent((t || '').replace(/<text:s\b[^>]*\/>/g, ' ').replace(/<text:line-break\/>/g, '\n').replace(/<[^>]+>/g, ''))); }); val = P.join('\n'); }
          const ns = +((/table:number-rows-spanned="(\d+)"/.exec(ca) || [])[1] || 1); if (ns > 1) unioni.push([righe.length, r.length, ns]);
          const n = Math.min(+((/table:number-columns-repeated="(\d+)"/.exec(ca) || [])[1] || 1), val === '' ? 64 : 1024);
          for (let k = 0; k < n; k++) r.push(val);
        });
        while (r.length && r[r.length - 1] === '') r.pop();
        const n = Math.min(+((/table:number-rows-repeated="(\d+)"/.exec(ra) || [])[1] || 1), r.length ? 1000 : 1);
        for (let k = 0; k < n; k++) righe.push(r.slice());
      });
      unioni.forEach(([r0, c0, n]) => riempiUnione(righe, r0, c0, r0 + n - 1, c0));
      fogli.push({ nome, righe: righe.filter(r => r.some(x => String(x).trim())) });
    });
    return { fogli };
  };

  // ---- Tabelle dentro un documento Word (.docx): ogni tabella è un foglio ----
  T.docx = async function (buf) {
    const z = await unzip(buf), xml = await z.testo('word/document.xml');
    if (!xml) throw new Error('Il file non è un documento Word .docx valido');
    const fogli = [];
    // le tabelle annidate si leggono come testo della cella che le contiene
    const tabelle = []; let liv = 0, ini = -1; const re = /<w:tbl>|<w:tbl\s[^>]*>|<\/w:tbl>/g; let mm;
    while ((mm = re.exec(xml))) { if (mm[0][1] !== '/') { if (liv++ === 0) ini = mm.index; } else if (--liv === 0) tabelle.push(xml.slice(ini, re.lastIndex)); }
    tabelle.forEach((tb, nt) => {
      const righe = [];
      tb.replace(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g, (m, rx) => {
        const r = [];
        rx.replace(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g, (mc, cx) => {
          const P = []; cx.replace(/<w:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:p>)/g, (mp, px) => { let t = ''; (px || '').replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g, (x, tt) => { t += tt != null ? ent(tt) : x === '<w:tab/>' ? ' ' : '\n'; }); P.push(t); });
          let v = P.join('\n').replace(/\n+$/, '').trim();
          // unione verticale: la cella continua quella sopra
          if (/<w:vMerge\s*\/>|<w:vMerge\s+w:val="continue"/.test(cx) && !v) v = righe.length ? (righe[righe.length - 1][r.length] ?? '') : '';
          const span = +((/<w:gridSpan\s+w:val="(\d+)"/.exec(cx) || [])[1] || 1);
          r.push(v); for (let k = 1; k < span; k++) r.push('');
        });
        righe.push(r);
      });
      if (righe.length) fogli.push({ nome: 'Tabella ' + (nt + 1), righe: righe.filter(r => r.some(x => String(x).trim())) });
    });
    if (!fogli.length) throw new Error('Nel documento Word non ci sono tabelle');
    return { fogli };
  };

  // ---- Tabelle da un PDF con testo (elenchi ditte, piani particellari esportati da Excel o Word) ----
  // pagine: [[{x, y, w, h, t}…]…] in coordinate della pagina (y verso l'alto, come pdf.js). Le righe si formano per y,
  // le colonne si prendono dalla riga d'intestazione; le righe senza foglio/mappale/ditta sotto a una riga di dati
  // sono la continuazione delle sue celle (intestatari su più righe) e vi si aggiungono a capo.
  T.pdfTabella = function (pagine, campi) {
    const tutte = [];
    pagine.forEach(items => {
      const I = items.filter(o => String(o.t).trim()).map(o => ({ ...o, t: String(o.t).replace(/\s+/g, ' ') })).sort((a, b) => b.y - a.y || a.x - b.x);
      const righe = [];
      I.forEach(o => { const r = righe.find(q => Math.abs(q.y - o.y) <= Math.max(1.5, Math.min(q.h, o.h || q.h) * 0.45)); if (r) r.it.push(o); else righe.push({ y: o.y, h: o.h || 8, it: [o] }); });
      righe.forEach(r => {
        r.it.sort((a, b) => a.x - b.x);
        // celle: pezzi di testo separati da più di uno spazio largo
        const celle = [];
        r.it.forEach(o => { const c = celle[celle.length - 1], gap = c ? o.x - (c.x1) : Infinity; if (c && gap < Math.max(2.5, (o.h || 8) * 0.9)) { c.t += (gap > (o.h || 8) * 0.15 ? ' ' : '') + o.t; c.x1 = o.x + (o.w || 0); } else celle.push({ x0: o.x, x1: o.x + (o.w || 0), t: o.t }); });
        tutte.push({ celle, h: r.h });
      });
    });
    if (!tutte.length) return { fogli: [{ nome: 'PDF', righe: [] }] };
    // intestazione: la riga con più celle riconosciute
    const grezze = tutte.map(r => r.celle.map(c => c.t));
    const mp = T.mappa(grezze, campi || {});
    const testa = tutte[mp.riga], col = testa.celle.map(c => (c.x0 + c.x1) / 2);
    const limiti = col.map((x, k) => (k ? (testa.celle[k - 1].x1 + testa.celle[k].x0) / 2 : -Infinity));
    const indice = c => { let k = 0; for (let j = 0; j < limiti.length; j++) if (c.x0 >= limiti[j] - 2 || (c.x0 + c.x1) / 2 >= limiti[j]) k = j; return k; };
    const chiavi = ['map', 'fg', 'nditta'].map(k => mp.map[k]).filter(k => k != null);
    const righe = tutte.map((r, i) => { if (i === mp.riga) return testa.celle.map(c => c.t); const R = col.map(() => ''); r.celle.forEach(c => { const k = indice(c); R[k] = R[k] ? R[k] + ' ' + c.t : c.t; }); return R; });
    const out = [];
    righe.forEach((R, i) => {
      if (i < mp.riga) { out.push(R); return; }
      const prec = out[out.length - 1];
      // ripetizione dell'intestazione a ogni pagina
      if (i > mp.riga && R.join('|') === righe[mp.riga].join('|')) return;
      if (i > mp.riga + 1 && chiavi.length && chiavi.every(k => !R[k]) && prec && R.some(Boolean)) { R.forEach((v, k) => { if (v) prec[k] = prec[k] ? prec[k] + '\n' + v : v; }); return; }
      out.push(R);
    });
    return { fogli: [{ nome: 'PDF', righe: out }] };
  };

  T.leggi = async function (nome, buf) {
    if (/\.xlsx$/i.test(nome)) return T.xlsx(buf);
    if (/\.ods$/i.test(nome)) return T.ods(buf);
    if (/\.docx$/i.test(nome)) return T.docx(buf);
    if (/\.xls$/i.test(nome)) throw new Error('Il vecchio formato .xls non è supportato: in Excel usa «Salva con nome» → .xlsx oppure CSV');
    let txt;
    try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { txt = new TextDecoder('windows-1252').decode(buf); }
    return T.csv(txt);
  };

  // Trova la riga di intestazione (la prima con almeno 2 celle riconosciute) e associa le colonne ai campi.
  // campi: {chiave: [sinonimi normalizzati]} — un sinonimo vale se l'intestazione è uguale o inizia con esso;
  // con «~» davanti basta che l'intestazione lo contenga. Vince la prima chiave che corrisponde (mettere prima le più specifiche).
  T.mappa = function (righe, campi) {
    let best = { riga: 0, map: {}, n: 0 };
    for (let i = 0; i < Math.min(righe.length, 15); i++) {
      const map = {}; let n = 0;
      righe[i].forEach((h, j) => {
        const nh = ES.U.norm(h); if (!nh) return;
        for (const k in campi) {
          if (map[k] != null) continue;
          if (campi[k].some(s => s[0] === '~' ? nh.includes(s.slice(1)) : nh === s || nh.startsWith(s + ' ') || (s.length > 3 && nh.startsWith(s)))) { map[k] = j; n++; break; }
        }
      });
      if (n > best.n) best = { riga: i, map, n };
    }
    return best;
  };
})(ES);
