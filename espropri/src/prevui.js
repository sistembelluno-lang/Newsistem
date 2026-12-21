// ESPROPRI_SISTEM · finestra «Preventivo spese pratica»: slegata dalle pratiche, si apre dal menu in alto e dalla
// pagina iniziale. Si scelgono procedura e passaggi chiesti dall'ente, si vedono ore, spese vive, imposte e il costo
// di massima; si stampa o si esporta in Excel. I dati restano nel programma (ultima stima fatta).
(function () {
  'use strict';
  const U = ES.U, E = U.esc, P = ES.prev, APP = window.APP;
  const CH = 'espropri-preventivo';
  const carica = () => { try { const o = JSON.parse(localStorage.getItem(CH) || 'null'); if (o && o.proc) return Object.assign(P.nuovo(), o); } catch (e) { /* niente */ } return P.nuovo(); };
  const salva = s => { try { localStorage.setItem(CH, JSON.stringify(s)); } catch (e) { /* niente */ } };
  const eur = v => U.fmt(v, 2) + ' €';
  const BASE = { pratica: 'a pratica', ditta: 'per ditta', intest: 'per intestatario', part: 'per particella' };

  function corpo(s) {
    const R = P.calcola(s), gruppi = [...new Set(P.VOCI.map(v => v.g))];
    const riga = v => {
      const on = P.attivo(s, v), r = R.righe.find(x => x.k === v.k);
      const q = s.qta[v.k] != null && s.qta[v.k] !== '' ? s.qta[v.k] : P.qtaBase(s, v), o = s.ore[v.k] != null && s.ore[v.k] !== '' ? s.ore[v.k] : v.ore;
      const spU = (v.sp || []).reduce((a, x) => a + P.costo(s, x === 'com' ? s.mezzoCom : x === 'not' ? s.mezzoNot : x), 0);
      return `<tr class="${on ? '' : 'pv-off'}"><td><input type="checkbox" data-ps="${v.k}" ${on ? 'checked' : ''}></td>
<td><b>${E(v.nome)}</b>${v.art ? ` <span class="tag">${E(v.art)}</span>` : ''}${P.proposto(s, v) ? '' : ' <span class="mu" style="font-size:11px">facoltativo</span>'}${v.nota ? `<div class="mu" style="font-size:11.5px">${E(v.nota)}</div>` : ''}</td>
<td class="mu" style="font-size:12px;white-space:nowrap">${BASE[v.base]}</td>
<td class="n"><input data-pq="${v.k}" value="${E(q)}" style="width:58px" ${on ? '' : 'disabled'}></td>
<td class="n"><input data-po="${v.k}" value="${E(o)}" style="width:52px" ${on ? '' : 'disabled'}></td>
<td class="n">${spU ? eur(spU) : '–'}</td><td class="n"><b>${r ? eur(r.ore * P.costo(s, 'tariffa') + r.spese) : ''}</b></td></tr>`;
    };
    return `<div class="pv dlg-ampio">
<p class="mu" style="margin-top:0">Per capire il lavoro e dare all'ente un costo di massima: scegli la procedura, spunta i passaggi che l'ente chiede e indica quante ditte, intestatari e particelle ci sono. I valori unitari sono <b>indicativi</b> e modificabili (tariffe postali, diritti e tributi vanno verificati).</p>
<h3>1 · Procedura</h3>
<div class="pv-proc">${Object.entries(P.PROCEDURE).map(([k, x]) => `<label class="pv-p ${s.proc === k ? 'on' : ''}"><input type="radio" name="pvp" value="${k}" ${s.proc === k ? 'checked' : ''}><b>${E(x.nome)}</b><span class="tag">${E(x.art)}</span><small>${E(x.desc)}</small></label>`).join('')}</div>
<div class="g" style="margin-top:10px">
<label>Ditte<input data-pn="ditte" type="number" min="0" value="${E(s.ditte)}"></label>
<label>Intestatari (destinatari delle comunicazioni)<input data-pn="intest" type="number" min="0" value="${E(s.intest)}"></label>
<label>Particelle<input data-pn="part" type="number" min="0" value="${E(s.part)}"></label>
<label>Comunicazioni (artt. 11, 16, 17) con<select data-pn="mezzoCom">${Object.entries(P.MEZZI).map(([k, t]) => `<option value="${k}" ${s.mezzoCom === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
<label>Notifiche formali (indennità, decreto) con<select data-pn="mezzoNot">${Object.entries(P.MEZZI).map(([k, t]) => `<option value="${k}" ${s.mezzoNot === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
</div>
${s.intest > 50 ? '<div class="ban">Più di 50 destinatari: gli avvisi degli artt. 11 e 16 si possono fare con avviso pubblico (quotidiano, albo, sito), proposto tra i passaggi.</div>' : ''}
<h3>2 · Passaggi e articoli</h3>
<div class="tw" style="max-height:none"><table class="t pv-t"><thead><tr><th></th><th>Passaggio</th><th>Quantità</th><th class="n">N.</th><th class="n">Ore/unità</th><th class="n">Spese/unità</th><th class="n">Totale</th></tr></thead><tbody>
${gruppi.map(g => `<tr class="pv-g"><td colspan="7">${E(g)}</td></tr>` + P.VOCI.filter(v => v.g === g).map(riga).join('')).join('')}
<tr class="pv-g"><td colspan="7">Altre voci</td></tr>
${(s.extra || []).map((x, i) => `<tr><td><button type="button" class="s d" data-pxd="${i}" title="Togli">✕</button></td><td><input data-px="${i}" data-c="nome" value="${E(x.nome || '')}" placeholder="es. Relazione di stima per la commissione" style="width:100%"></td><td class="mu" style="font-size:12px">a pratica</td><td class="n"><input data-px="${i}" data-c="q" value="${E(x.q ?? 1)}" style="width:58px"></td><td class="n"><input data-px="${i}" data-c="ore" value="${E(x.ore ?? 0)}" style="width:52px"></td><td class="n"><input data-px="${i}" data-c="sp" value="${E(x.sp ?? 0)}" style="width:70px"></td><td class="n"><b>${eur((+x.q || 0) * ((+x.ore || 0) * P.costo(s, 'tariffa') + (+x.sp || 0)))}</b></td></tr>`).join('')}
<tr><td></td><td colspan="6"><button type="button" class="s" data-pxa>＋ Aggiungi una voce</button></td></tr>
</tbody></table></div>
<h3>3 · Imposte sui trasferimenti</h3>
<div class="g"><label class="f">Regime<select data-pn="regime">${Object.entries(P.REGIMI).map(([k, t]) => `<option value="${k}" ${s.regime === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
${s.regime === 'ordinario' ? `<label>Indennità complessive stimate (€)<input data-pn="valore" type="number" min="0" value="${E(s.valore || 0)}"></label>` : ''}</div>
${['occ49'].includes(s.proc) ? '<p class="mu">L\'occupazione temporanea non trasferisce la proprietà: niente imposte di trasferimento.</p>' : ''}
<details style="margin-top:12px"><summary><b>Costi unitari</b> <span class="mu">(tariffa oraria, poste, notifiche, tributi, percentuali)</span></summary>
<div class="g" style="margin-top:8px">${Object.entries(P.COSTI).map(([k, c]) => `<label>${E(c.t)} (${E(c.u)})<input data-pc="${k}" type="number" step="any" value="${E(P.costo(s, k))}"></label>`).join('')}</div>
<div class="row"><button type="button" class="s" data-pcr>Rimetti i valori predefiniti</button></div></details>
<h3>4 · Riepilogo</h3>
<div class="kpi"><div><small>Ore di lavoro</small><b>${U.fmt(R.ore, 1)} h</b></div><div><small>Onorario tecnico</small><b>${eur(R.onorario)}</b></div><div><small>Spese vive</small><b>${eur(R.vive)}</b></div><div><small>Imposte</small><b>${eur(R.imposte)}</b></div><div style="border-color:var(--ac)"><small>Totale di massima</small><b>${eur(R.tot)}</b></div></div>
<table class="t pv-r"><tbody>
<tr><td>Onorario: ${U.fmt(R.ore, 1)} ore × ${eur(P.costo(s, 'tariffa'))}</td><td class="n">${eur(R.onorario)}</td></tr>
<tr><td>Spese generali ${U.fmt(P.costo(s, 'sg'), 0)}%</td><td class="n">${eur(R.sg)}</td></tr>
<tr><td>Cassa di previdenza ${U.fmt(P.costo(s, 'cassa'), 0)}%</td><td class="n">${eur(R.cassa)}</td></tr>
<tr><td>IVA ${U.fmt(P.costo(s, 'iva'), 0)}%</td><td class="n">${eur(R.iva)}</td></tr>
<tr><td>Spese vive (comunicazioni, notifiche, pubblicazioni, visure, tributi, testimoni)</td><td class="n">${eur(R.vive)}</td></tr>
${R.imp.map(x => `<tr><td>${E(x.t)}</td><td class="n">${eur(x.v)}</td></tr>`).join('')}
<tr class="pv-tot"><td>Totale</td><td class="n">${eur(R.tot)}</td></tr>
<tr><td class="mu">Forbice prudente (−20% / +25%)</td><td class="n mu">${eur(R.min)} – ${eur(R.max)}</td></tr>
</tbody></table>
<p class="mu" style="font-size:12px">Esclusi: le indennità da pagare ai proprietari, eventuali contenziosi (opposizione alla stima, art. 54), compensi notarili se l'ente non roga in proprio.</p>
</div>`;
  }

  // Elenco ordinato di cosa fare, con articoli e termini (per la stampa)
  const stampa = s => {
    const R = P.calcola(s), pr = P.PROCEDURE[s.proc];
    return `<div style="font-family:Arial,sans-serif;font-size:10.5pt;color:#111;padding:8mm">
<h2 style="margin:0 0 4px">Preventivo spese della pratica espropriativa</h2>
<p style="margin:0 0 10px;color:#555">${E(pr.nome)} (${E(pr.art)}) · ${s.ditte} ditte · ${s.intest} intestatari · ${s.part} particelle · ${U.dataIt(U.oggi())}</p>
<table style="width:100%;border-collapse:collapse" border="1" cellpadding="4"><thead style="background:#eef"><tr><th align="left">Passaggio</th><th>Articolo</th><th>N.</th><th>Ore</th><th>Spese vive</th><th>Totale</th></tr></thead><tbody>
${R.righe.map(r => `<tr><td>${E(r.nome)}${r.nota ? `<br><small style="color:#555">${E(r.nota)}</small>` : ''}</td><td align="center">${E(r.art)}</td><td align="right">${U.fmt(r.q, 0)}</td><td align="right">${U.fmt(r.ore, 1)}</td><td align="right">${eur(r.spese)}</td><td align="right">${eur(r.ore * P.costo(s, 'tariffa') + r.spese)}</td></tr>`).join('')}
</tbody></table>
<table style="width:60%;margin:12px 0 0 auto;border-collapse:collapse" cellpadding="3">
<tr><td>Onorario (${U.fmt(R.ore, 1)} h × ${eur(P.costo(s, 'tariffa'))})</td><td align="right">${eur(R.onorario)}</td></tr><tr><td>Spese generali</td><td align="right">${eur(R.sg)}</td></tr><tr><td>Cassa</td><td align="right">${eur(R.cassa)}</td></tr><tr><td>IVA</td><td align="right">${eur(R.iva)}</td></tr><tr><td>Spese vive</td><td align="right">${eur(R.vive)}</td></tr>
${R.imp.map(x => `<tr><td>${E(x.t)}</td><td align="right">${eur(x.v)}</td></tr>`).join('')}
<tr style="font-weight:bold;border-top:2px solid #111"><td>Totale di massima</td><td align="right">${eur(R.tot)}</td></tr><tr><td style="color:#555">Forbice prudente</td><td align="right" style="color:#555">${eur(R.min)} – ${eur(R.max)}</td></tr></table>
<p style="color:#555;font-size:9pt;margin-top:14px">Stima di massima con valori unitari indicativi; esclusi indennità ai proprietari, contenzioso e compensi notarili.</p></div>`;
  };

  APP.preventivo = async () => {
    const s = carica();
    let occupato = false;
    // ridisegno rimandato: il «change» può arrivare mentre la casella perde il fuoco durante un altro ridisegno
    const ridisegna = b => { if (occupato) return; occupato = true; setTimeout(() => { const y = b.scrollTop; b.innerHTML = corpo(s); b.scrollTop = y; collega(b); salva(s); occupato = false; }, 0); };
    const collega = b => {
      b.querySelectorAll('[name=pvp]').forEach(r => r.onchange = () => { s.proc = r.value; s.sel = {}; ridisegna(b); });
      b.querySelectorAll('[data-pn]').forEach(i => i.onchange = () => { const k = i.dataset.pn; s[k] = i.type === 'number' ? Math.max(0, +i.value || 0) : i.value; ridisegna(b); });
      b.querySelectorAll('[data-ps]').forEach(c => c.onchange = () => { s.sel[c.dataset.ps] = c.checked; ridisegna(b); });
      b.querySelectorAll('[data-pq]').forEach(i => i.onchange = () => { s.qta[i.dataset.pq] = i.value.trim() === '' ? '' : U.num(i.value); ridisegna(b); });
      b.querySelectorAll('[data-po]').forEach(i => i.onchange = () => { s.ore[i.dataset.po] = i.value.trim() === '' ? '' : U.num(i.value); ridisegna(b); });
      b.querySelectorAll('[data-pc]').forEach(i => i.onchange = () => { s.costi[i.dataset.pc] = i.value === '' ? '' : U.num(i.value); ridisegna(b); });
      b.querySelectorAll('[data-px]').forEach(i => i.onchange = () => { const x = s.extra[+i.dataset.px]; x[i.dataset.c] = i.dataset.c === 'nome' ? i.value : U.num(i.value); ridisegna(b); });
      b.querySelectorAll('[data-pxd]').forEach(x => x.onclick = () => { s.extra.splice(+x.dataset.pxd, 1); ridisegna(b); });
      const add = b.querySelector('[data-pxa]'); if (add) add.onclick = () => { s.extra.push({ nome: '', q: 1, ore: 1, sp: 0 }); ridisegna(b); };
      const cr = b.querySelector('[data-pcr]'); if (cr) cr.onclick = () => { s.costi = {}; ridisegna(b); };
      // Invio in una casella: conferma il valore senza chiudere la finestra
      b.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); } };
    };
    const r = await APP.dlg('💶 Preventivo spese pratica', corpo(s), [{ t: 'Azzera', v: 'zero' }, { t: 'Excel', v: 'xlsx' }, { t: 'Stampa / PDF', v: 'stampa' }, { t: 'Chiudi', v: '', p: true }], collega);
    if (r === 'zero') { if (await APP.conferma('Ricominciare il preventivo con i valori predefiniti?', 'Azzera')) salva(P.nuovo()); return APP.preventivo(); }
    if (r === 'stampa') { document.getElementById('print').innerHTML = stampa(s); window.print(); return; }
    if (r === 'xlsx') {
      const R = P.calcola(s), t = P.costo(s, 'tariffa');
      const righe = [['Passaggio', 'Articolo', 'Quantità', 'Ore per unità', 'Ore', 'Spese vive', 'Totale (€)']]
        .concat(R.righe.map(x => [x.nome, x.art, x.q, x.oreU, x.ore, x.spese, Math.round((x.ore * t + x.spese) * 100) / 100]))
        .concat([[], ['Onorario', '', '', '', R.ore, '', R.onorario], ['Spese generali', '', '', '', '', '', R.sg], ['Cassa', '', '', '', '', '', R.cassa], ['IVA', '', '', '', '', '', R.iva], ['Spese vive', '', '', '', '', '', R.vive]])
        .concat(R.imp.map(x => [x.t, '', '', '', '', '', x.v])).concat([['TOTALE DI MASSIMA', '', '', '', '', '', R.tot], ['Forbice prudente', '', '', '', '', '', U.fmt(R.min, 2) + ' – ' + U.fmt(R.max, 2)]]);
      APP.scarica('Preventivo spese pratica (' + U.oggi() + ').xlsx', ES.office.xlsx([{ nome: 'Preventivo', righe, larghezze: [62, 22, 10, 12, 10, 14, 14] }]));
    }
  };
})();
