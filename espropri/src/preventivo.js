// Preventivo spese di una pratica espropriativa (slegato dalle pratiche): si scelgono la procedura e i passaggi chiesti
// dall'ente, il numero di ditte, intestatari e particelle; per ogni passaggio le ore del tecnico e le spese vive
// (comunicazioni, notifiche, pubblicazioni, visure, tributi), poi imposte di registro, ipotecaria e catastale.
// Valori unitari predefiniti indicativi, tutti modificabili: è una stima di massima, non un listino.
(function (ES) {
  'use strict';
  const P = ES.prev = {};

  P.PROCEDURE = {
    art20: { nome: 'Esproprio ordinario', art: 'artt. 20 e 23', desc: 'Indennità provvisoria notificata, 30 giorni per accettare, poi decreto di esproprio.' },
    art22: { nome: 'Esproprio d\'urgenza', art: 'artt. 22 e 23', desc: 'Decreto di esproprio con determinazione urgente dell\'indennità, senza la fase dell\'art. 20.' },
    bis22: { nome: 'Occupazione d\'urgenza preordinata', art: 'art. 22-bis', desc: 'Decreto di occupazione d\'urgenza, immissione in possesso, poi decreto definitivo entro 5 anni.' },
    serv: { nome: 'Asservimento (servitù)', art: 'artt. 20-23 e 44', desc: 'Come l\'esproprio, con decreto di asservimento per condotte, elettrodotti, accessi.' },
    cess: { nome: 'Cessione volontaria', art: 'art. 45', desc: 'Accordo con i proprietari e atto di cessione, senza decreto.' },
    occ49: { nome: 'Occupazione temporanea', art: 'artt. 49-50', desc: 'Aree di cantiere non soggette a esproprio: decreto, verbale, indennità e restituzione.' },
    bis42: { nome: 'Acquisizione sanante', art: 'art. 42-bis', desc: 'Beni già utilizzati senza titolo valido: provvedimento di acquisizione con indennizzo.' }
  };
  const TUTTE = Object.keys(P.PROCEDURE), TRASF = ['art20', 'art22', 'bis22', 'serv', 'cess', 'bis42'], DPU = ['art20', 'art22', 'bis22', 'serv', 'cess'];

  // base: pratica | ditta | intest | part — ore per unità; sp: spese per unità (com = comunicazione, not = notifica
  // formale, voce di costo unitario); proc: procedure in cui il passaggio è proposto; fac: facoltativo (non spuntato)
  P.VOCI = [
    { k: 'incarico', g: 'Avvio', nome: 'Esame del progetto, sopralluogo e programmazione del lavoro', art: '', base: 'pratica', ore: 6, proc: TUTTE },
    { k: 'visure', g: 'Avvio', nome: 'Visure catastali delle particelle', art: '', base: 'part', ore: 0.15, sp: ['visura'], proc: TUTTE, nota: 'Visure attuali e storiche per ricostruire la ditta catastale.' },
    { k: 'ispez', g: 'Avvio', nome: 'Ispezioni ipotecarie (proprietà effettiva, ipoteche, pignoramenti)', art: 'art. 3 c. 2', base: 'intest', ore: 0.2, sp: ['ispezione'], proc: TRASF, nota: 'Il proprietario è chi risulta dai registri catastali, salvo diversa conoscenza (art. 3 c. 2).' },
    { k: 'anagr', g: 'Avvio', nome: 'Ricerca di residenze, eredi e recapiti degli intestatari', art: '', base: 'intest', ore: 0.25, proc: TUTTE },
    { k: 'piano', g: 'Avvio', nome: 'Piano particellare grafico e descrittivo', art: 'art. 16 c. 1', base: 'part', ore: 0.4, proc: TUTTE },
    { k: 'avv11', g: 'Vincolo e pubblica utilità', nome: 'Avviso di avvio del procedimento per il vincolo preordinato all\'esproprio', art: 'art. 11', base: 'intest', ore: 0.15, sp: ['com'], proc: DPU, nota: 'Almeno 20 giorni prima della delibera; con più di 50 destinatari si fa con avviso pubblico (art. 11 c. 2).' },
    { k: 'avv16', g: 'Vincolo e pubblica utilità', nome: 'Avviso di avvio del procedimento per la dichiarazione di pubblica utilità', art: 'art. 16 c. 4', base: 'intest', ore: 0.15, sp: ['com'], proc: DPU, nota: 'I proprietari possono presentare osservazioni entro 30 giorni (art. 16 c. 10).' },
    { k: 'pubbl', g: 'Vincolo e pubblica utilità', nome: 'Avviso pubblico su quotidiano, albo e sito (più di 50 destinatari)', art: 'artt. 11 c. 2 e 16 c. 5', base: 'pratica', ore: 1.5, sp: ['quotidiano'], proc: [], auto: n => n.intest > 50, nota: 'Proposto da solo quando gli intestatari sono più di 50: sostituisce le comunicazioni personali.' },
    { k: 'oss', g: 'Vincolo e pubblica utilità', nome: 'Esame delle osservazioni e controdeduzioni', art: 'art. 16 c. 10', base: 'ditta', ore: 0.5, proc: DPU },
    { k: 'dpu17', g: 'Vincolo e pubblica utilità', nome: 'Comunicazione dell\'atto che dichiara la pubblica utilità', art: 'art. 17 c. 2', base: 'intest', ore: 0.1, sp: ['com'], proc: DPU, nota: 'Con l\'invito a fornire elementi utili alla stima (art. 17 c. 2).' },
    { k: 'fraz', g: 'Catasto', nome: 'Rilievo e frazionamenti catastali (tipo di frazionamento Pregeo)', art: '', base: 'part', ore: 1.5, sp: ['frazionamento'], proc: TRASF, nota: 'Le particelle interessate solo in parte vanno frazionate prima del decreto o dell\'atto.' },
    { k: 'stima', g: 'Indennità', nome: 'Stima delle indennità e relazione', art: 'artt. 32-40, 44, 50', base: 'part', ore: 0.5, proc: TUTTE },
    { k: 'ind20', g: 'Indennità', nome: 'Notifica dell\'indennità provvisoria e invito ad accettarla', art: 'art. 20 c. 1-4', base: 'intest', ore: 0.3, sp: ['not'], proc: ['art20', 'serv', 'cess'], nota: 'I proprietari hanno 30 giorni per accettare (art. 20 c. 5); chi accetta può avere l\'acconto dell\'80% (art. 20 c. 6).' },
    { k: 'acc', g: 'Indennità', nome: 'Accettazioni, dichiarazioni di libera proprietà e documenti per il pagamento', art: 'art. 20 c. 6-8', base: 'ditta', ore: 1.5, sp: ['com'], proc: ['art20', 'art22', 'bis22', 'serv', 'cess'] },
    { k: 'cession', g: 'Indennità', nome: 'Atto di cessione volontaria (redazione e stipula)', art: 'art. 45', base: 'ditta', ore: 2.5, proc: ['cess'], nota: 'Prezzo di cessione (art. 45 c. 2): area edificabile indennità + 10%; area non edificabile + 50%; triplicata se coltivata dal proprietario coltivatore diretto.' },
    { k: 'terna', g: 'Indennità', nome: 'Stima definitiva: commissione provinciale o terna di tecnici', art: 'art. 21', base: 'pratica', ore: 4, sp: ['terna'], proc: [], fac: true, nota: 'Solo se i proprietari non accettano e chiedono la terna (art. 21 c. 2).' },
    { k: 'dep', g: 'Indennità', nome: 'Deposito delle indennità non accettate presso il MEF', art: 'artt. 20 c. 14 e 26', base: 'ditta', ore: 1, proc: [], fac: true, nota: 'Mettere nel numero solo le ditte che si prevede non accettino.' },
    { k: 'urg22', g: 'Decreto e immissione', nome: 'Decreto di esproprio con determinazione urgente dell\'indennità', art: 'art. 22', base: 'pratica', ore: 5, proc: ['art22'], nota: 'Nei 30 giorni dall\'immissione i proprietari possono accettare o chiedere la terna (art. 22 c. 3).' },
    { k: 'occ22bis', g: 'Decreto e immissione', nome: 'Decreto di occupazione d\'urgenza e indennità provvisoria', art: 'art. 22-bis', base: 'pratica', ore: 5, proc: ['bis22'], nota: 'Efficacia: immissione entro 3 mesi; il decreto definitivo entro 5 anni (art. 22-bis c. 6).' },
    { k: 'dec23', g: 'Decreto e immissione', nome: 'Decreto di esproprio o di asservimento', art: 'art. 23', base: 'pratica', ore: 5, proc: ['art20', 'art22', 'bis22', 'serv'], nota: 'Da emanare entro il termine di efficacia della dichiarazione di pubblica utilità (5 anni, art. 13).' },
    { k: 'notdec', g: 'Decreto e immissione', nome: 'Notifica del decreto ai proprietari con l\'avviso dell\'immissione', art: 'art. 23 c. 1 lett. g', base: 'intest', ore: 0.3, sp: ['not'], proc: ['art20', 'art22', 'bis22', 'serv', 'occ49', 'bis42'], nota: 'Nelle forme degli atti processuali civili, almeno 7 giorni prima dell\'immissione.' },
    { k: 'imm', g: 'Decreto e immissione', nome: 'Immissione in possesso e verbale di stato di consistenza (con 2 testimoni)', art: 'art. 24', base: 'ditta', ore: 2.5, sp: ['testimoni'], proc: ['art20', 'art22', 'bis22', 'serv', 'occ49'], nota: 'Entro 2 anni dal decreto (art. 24 c. 1); in assenza del proprietario servono 2 testimoni non dipendenti del beneficiario.' },
    { k: 'bur', g: 'Decreto e immissione', nome: 'Pubblicazione dell\'estratto del decreto sul Bollettino Ufficiale', art: 'art. 23 c. 5', base: 'pratica', ore: 0.5, sp: ['bur'], proc: ['art20', 'art22', 'bis22', 'serv', 'bis42'], nota: 'I terzi possono proporre opposizione entro 30 giorni dalla pubblicazione.' },
    { k: 'regtr', g: 'Decreto e immissione', nome: 'Registrazione, trascrizione e voltura', art: 'art. 23 c. 2', base: 'ditta', ore: 0.6, proc: TRASF, nota: 'Imposte calcolate a parte, nella sezione «Imposte».' },
    { k: 'occ49', g: 'Occupazione temporanea', nome: 'Decreto di occupazione temporanea delle aree di cantiere', art: 'art. 49', base: 'pratica', ore: 3, proc: ['occ49'], nota: 'Notifica almeno 7 giorni prima dell\'immissione (art. 49 c. 4).' },
    { k: 'ind50', g: 'Occupazione temporanea', nome: 'Indennità di occupazione e liquidazione', art: 'art. 50', base: 'ditta', ore: 1, proc: ['occ49', 'bis22'], nota: 'Per ogni anno: 1/12 dell\'indennità di esproprio; per ogni mese o frazione: 1/12 di quella annua.' },
    { k: 'rest', g: 'Occupazione temporanea', nome: 'Verbale di restituzione delle aree', art: '', base: 'ditta', ore: 1.5, sp: ['com'], proc: ['occ49'] },
    { k: 'avv42', g: 'Acquisizione sanante', nome: 'Avvio del procedimento e istruttoria sull\'utilizzo senza titolo', art: 'artt. 7-8 L. 241/1990', base: 'intest', ore: 0.3, sp: ['com'], proc: ['bis42'] },
    { k: 'prov42', g: 'Acquisizione sanante', nome: 'Provvedimento di acquisizione motivato e calcolo dell\'indennizzo', art: 'art. 42-bis c. 1-4', base: 'pratica', ore: 8, proc: ['bis42'], nota: 'Indennizzo: valore venale + 10% per il pregiudizio non patrimoniale + 5% annuo per il periodo di occupazione senza titolo.' },
    { k: 'cdc42', g: 'Acquisizione sanante', nome: 'Comunicazione del provvedimento alla Corte dei conti', art: 'art. 42-bis c. 7', base: 'pratica', ore: 1, sp: ['com'], proc: ['bis42'], nota: 'Entro 30 giorni dall\'adozione.' },
    { k: 'pag', g: 'Chiusura', nome: 'Liquidazione e pagamento delle indennità', art: 'artt. 20 c. 8 e 26', base: 'ditta', ore: 1, proc: TUTTE },
    { k: 'arch', g: 'Chiusura', nome: 'Fascicolo, comunicazioni finali e archiviazione', art: '', base: 'pratica', ore: 3, proc: TUTTE }
  ];

  // Costi unitari predefiniti (euro), da adattare: tariffe postali, diritti di notifica e tributi cambiano nel tempo
  P.COSTI = {
    tariffa: { t: 'Tariffa oraria del tecnico', v: 55, u: '€/ora' },
    racc: { t: 'Raccomandata A/R', v: 8.5, u: '€' },
    pec: { t: 'PEC', v: 0, u: '€' },
    messo: { t: 'Notifica con messo comunale', v: 12, u: '€' },
    ag: { t: 'Notifica con ufficiale giudiziario / atti giudiziari', v: 20, u: '€' },
    visura: { t: 'Visura catastale (per particella)', v: 1, u: '€' },
    ispezione: { t: 'Ispezione ipotecaria (per nominativo)', v: 7, u: '€' },
    frazionamento: { t: 'Tributi catastali di frazionamento (per particella)', v: 40, u: '€' },
    quotidiano: { t: 'Avviso su quotidiano (per uscita)', v: 600, u: '€' },
    bur: { t: 'Inserzione sul Bollettino Ufficiale', v: 150, u: '€' },
    testimoni: { t: 'Rimborso testimoni (per immissione)', v: 50, u: '€' },
    terna: { t: 'Compenso della terna di tecnici', v: 1500, u: '€' },
    sg: { t: 'Spese generali', v: 10, u: '% onorario' },
    cassa: { t: 'Cassa di previdenza', v: 4, u: '%' },
    iva: { t: 'IVA', v: 22, u: '%' }
  };
  P.MEZZI = { racc: 'Raccomandata A/R', pec: 'PEC', messo: 'Messo comunale', ag: 'Ufficiale giudiziario / atti giudiziari' };
  P.REGIMI = {
    esente: 'Beneficiario Stato o ente pubblico: atti esenti da registro, ipotecaria e catastale (da verificare caso per caso)',
    ordinario: 'Imposta di registro 9% (minimo 1.000 €) + ipotecaria 50 € + catastale 50 € per ogni trasferimento',
    fisso: 'Imposte in misura fissa: registro, ipotecaria e catastale 200 € ciascuna per ogni atto'
  };

  P.nuovo = () => ({ proc: 'art20', ditte: 10, intest: 18, part: 15, mezzoCom: 'racc', mezzoNot: 'ag', regime: 'esente', valore: 0, costi: {}, sel: {}, qta: {}, ore: {}, extra: [] });

  // Passaggi proposti per la procedura (più quelli automatici, es. avviso pubblico oltre 50 destinatari)
  P.proposto = (s, v) => v.proc.includes(s.proc) || !!(v.auto && v.auto(s));
  P.attivo = (s, v) => (v.k in (s.sel || {}) ? !!s.sel[v.k] : P.proposto(s, v));
  P.costo = (s, k) => (s.costi && s.costi[k] != null && s.costi[k] !== '' ? +s.costi[k] : P.COSTI[k].v);
  P.qtaBase = (s, v) => ({ pratica: 1, ditta: +s.ditte || 0, intest: +s.intest || 0, part: +s.part || 0 }[v.base]);

  P.calcola = s => {
    const righe = [];
    let ore = 0, vive = 0;
    P.VOCI.forEach(v => {
      if (!P.attivo(s, v)) return;
      const q = s.qta && s.qta[v.k] != null && s.qta[v.k] !== '' ? +s.qta[v.k] : P.qtaBase(s, v);
      const oreU = s.ore && s.ore[v.k] != null && s.ore[v.k] !== '' ? +s.ore[v.k] : v.ore;
      let spU = 0; const det = [];
      (v.sp || []).forEach(x => {
        const k = x === 'com' ? s.mezzoCom : x === 'not' ? s.mezzoNot : x, c = P.costo(s, k);
        spU += c; if (c) det.push(P.COSTI[k].t);
      });
      const r = { k: v.k, g: v.g, nome: v.nome, art: v.art, nota: v.nota || '', base: v.base, q, oreU, ore: q * oreU, spU, spese: q * spU, det };
      ore += r.ore; vive += r.spese; righe.push(r);
    });
    (s.extra || []).forEach((x, i) => { const q = +x.q || 0, r = { k: 'x' + i, g: 'Altre voci', nome: x.nome || 'Altra voce', art: x.art || '', nota: '', base: 'pratica', q, oreU: +x.ore || 0, ore: q * (+x.ore || 0), spU: +x.sp || 0, spese: q * (+x.sp || 0), det: [] }; ore += r.ore; vive += r.spese; righe.push(r); });
    const onorario = ore * P.costo(s, 'tariffa'), sg = onorario * P.costo(s, 'sg') / 100;
    const cassa = (onorario + sg) * P.costo(s, 'cassa') / 100, iva = (onorario + sg + cassa) * P.costo(s, 'iva') / 100;
    // Imposte sui trasferimenti (una per ditta: ogni ditta è un trasferimento)
    const nTr = TRASF.includes(s.proc) ? (+s.ditte || 0) : 0, imp = [];
    if (nTr && s.regime === 'ordinario') {
      const val = +s.valore || 0, perDitta = nTr ? val / nTr : 0, reg = Math.max(perDitta * 0.09, 1000) * nTr;
      imp.push({ t: `Imposta di registro 9% (minimo 1.000 € per trasferimento) × ${nTr}`, v: reg }, { t: `Imposta ipotecaria 50 € × ${nTr}`, v: 50 * nTr }, { t: `Imposta catastale 50 € × ${nTr}`, v: 50 * nTr });
    } else if (nTr && s.regime === 'fisso') imp.push({ t: `Registro, ipotecaria e catastale in misura fissa (3 × 200 €) × ${nTr}`, v: 600 * nTr });
    const imposte = imp.reduce((a, x) => a + x.v, 0);
    const tot = onorario + sg + cassa + iva + vive + imposte;
    return { righe, ore, onorario, sg, cassa, iva, vive, imp, imposte, tot, min: tot * 0.8, max: tot * 1.25 };
  };
})(ES);
