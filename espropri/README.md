# ESPROPRI_SISTEM

Programma per la gestione delle procedure di **esproprio, asservimento e occupazione temporanea** per pubblica utilità
(D.P.R. 8 giugno 2001 n. 327 – Testo unico espropriazioni, «TUES»). Terzo programma della suite SISTEM, accanto a
CONTROLLO_SISTEM e INSERT_SISTEM: stessa struttura (pagina unica `Espropri.html` impacchettata con Electron).

Versione **1.11.0 – prima base**: il flusso completo c'è (disegno → piano particellare → ditte → indennità → documenti →
fascicolo), i modelli e le funzioni si allargheranno nelle prossime versioni.

## Il flusso di lavoro
1. **Pratica**: opera, CUP, ente, firmatari, beneficiario, percorso procedurale (art. 20, 22, 22-bis, cessione art. 45,
   acquisizione sanante art. 42-bis, sola occupazione art. 49) e date/estremi degli atti (vincolo, DPU, comunicazioni…).
2. **Importa DXF/DWG**: si assegna a ogni layer un uso (particelle catastali, esproprio, servitù ingombro opere,
   servitù fascia, occupazione temporanea, numeri di particella, sfondo). Funzionano entrambi i modi di disegnare:
   - aree d'intervento **già tagliate** sui limiti di particella con dentro il numero della particella originaria
     (es. particella 100 di 230 mq tagliata dall'opera: il poligono di 100 mq con il testo «100» sul layer ESPROPRIO);
   - layer delle **particelle catastali** (polilinee chiuse o anche linee sciolte, che vengono ricomposte) con i numeri,
     più le aree d'intervento intere: il programma interseca e divide per particella.
   Le sovrapposizioni si tolgono per priorità (esproprio > servitù opere > servitù fascia > occupazione), le schegge
   sotto la soglia si scartano, le aree senza numero si assegnano a mano. Il DWG si legge nel programma installato
   tramite **ODA File Converter** (gratuito, da installare); altrimenti si salva il disegno come DXF.
   **Tavole in PDF** (novità 1.13): se il piano grafico c'è solo in PDF esportato dal CAD (non scansionato) lo si
   sceglie allo stesso modo e il programma lo legge «come una persona»: trova la **legenda** (scritta «Legenda», righe
   con il simbolo a sinistra) e capisce da ogni descrizione il tipo d'area (esproprio, servitù, occupazione; le voci
   «non più interessate», strade, acque e ferrovie no; «… variata in esproprio» vale come esproprio), legge ogni simbolo
   come colore di riempimento, tratteggio o riempimento con tratteggio sopra, e cerca nel disegno le aree con lo stesso
   aspetto (anche quando lo stesso colore distingue due voci solo per il tratteggio). Riconosce la **cornice della
   mappa** (esclusi cartiglio e tabelle), i confini delle particelle (dai livelli CAD se ci sono, altrimenti dalle
   linee del disegno; se la mappa è un'immagine, ogni area prende il numero «p.lla 62» scritto dentro o sul suo bordo),
   i numeri di particella (non i numeri di ditta cerchiati), la **scala** dal cartiglio («1:2000») e il **foglio**
   dalle scritte «FOGLIO 912 sez. C» più vicine. La scala si può correggere o **stimare dalle superfici catastali**
   delle ditte già importate; i colori che la legenda non spiega (es. un colore per ditta) si assegnano a mano.
   Le superfici sono una proposta segnata «dal PDF – da verificare»: si correggono nel piano particellare con quelle
   misurate.
   **Novità 1.14**: mappe catastali a immagine (numeri disegnati) lette con il riconoscimento dei caratteri (OCR,
   tesseract.js incluso) e particelle ricostruite seguendo le linee della mappa; confronto a video tra PDF originale e
   aree riconosciute; legende con i nomi delle ditte; avviso per la particella campita con la fascia dentro; scala
   correggibile anche dopo l'importazione (scala giusta, unità del DXF, taratura su una superficie nota).
   **Tavola grafica** in scala vera con cerchietti delle ditte e richiami alle particelle, quote e superfici, elenco
   ditte; **tagli mappale per mappale** allegati a convocazioni e stati di consistenza ([[tagli]]); «🗺️ Mostra aree»
   nella scheda della ditta.
   **Novità 1.15**: schermata **⚠️ Problemi da risolvere** con il collegamento alla schermata dove si corregge (ed
   export Excel); scelta per particella tra superficie catastale e misura quando le aree la superano (es. 210 su 200);
   pagina **🔎 Ricerca sul web** (norme e sentenze con risposta di sintesi e fonti, tramite l'API di Claude con chiave
   dell'ufficio); OCR dei numeri anche ruotati e solo delle scritte nere; colori e tratteggi senza legenda proposti dal
   nome del livello CAD; foglio corretto dall'elenco ditte; aree della tavola PDF assegnabili con un clic.
   **Novità 1.16**: **carta intestata** scritta nel programma (taglio alto e taglio basso con loghi, tabelle e dati
   dell'ente; importabile da un .docx) su tutti i documenti; **estratti di mappa per ditta** (immagini che sostituiscono
   l'estratto automatico); **Inserisci nuovo documento** in ogni passo e **Inserisci file** nel fascicolo; PDF con
   numerazione per documento e foglio bianco per il fronte/retro; foglio e mappale modificabili su ogni particella
   ricostruita; **esportazione DXF** della planimetria ricostruita da correggere in CAD e reimportare; mappe a
   immagine: tutte le zone chiuse diventano particelle e i numeri si leggono cifra per cifra; nato a / nato il
   dall'Excel nelle anteprime e nella stampa unione.
   **Novità 1.17**: **Mother File System** (in alto a destra, Export / Import): Excel con tutti i dati della pratica
   (ente, atti, ditte, intestatari, particelle con superfici di progetto, iter), celle gialle modificabili e fogli
   protetti; all'importazione controlli rigorosi (file rifiutato se la struttura è stata alterata), anteprima delle
   modifiche e annullamento dell'ultima importazione. Grafica rinnovata: menu a sezioni e **percorso guidato** nella
   scheda Pratica con lo stato di ogni passo.
   **Novità 1.18**: tavole PDF complesse lette meglio: numeri delle particelle disegnati a tratti (testi CAD
   esplosi) riconosciuti come scritte e letti con l'OCR a qualsiasi inclinazione invece di diventare quadratini;
   tratteggi solo dalle linee parallele a passo regolare (niente aree «a stella» dai cerchietti dei numeri di piano);
   tratteggi su livelli diversi da quello della legenda; strade esistenti e linee di limite non scambiate per aree o
   confini; bordi delle campiture non presi come aree; particelle minuscole (cabine, pozzetti) conservate. Foto ed
   estratti con trascina e rilascia, foglio/mappale e didascalia per ogni immagine.
   **Novità 1.18.1**: curve del PDF fedeli (suddivise con scarto di 0,05 punti, prima 4 segmenti); aree dal
   tratteggio costruite dai capi delle linee (bordi obliqui e curvi senza scalini), con i tratteggi a trattini
   ricomposti e i vertici agganciati alle linee di contorno; foglio riconosciuto anche da «FDM … 45A», «Foglio di
   mappa 7», «… – Foglio 12»; nelle mappe a immagine il contorno passa per il centro della linea di confine.
   **Novità 1.18.2**: numeri sotto tratteggi, zigrinature e puntini: nelle tavole vettoriali lo sfondo a motivo
   non «attacca» più le cifre ai confini (le cifre restano scritte e si leggono); nelle mappe a immagine prima
   di cercare i numeri si tolgono le linee lunghe e sottili del tratteggio e i puntini.
   **Novità 1.18.3**: correzione di foglio e mappale sulla mappa (tavola grafica e confronto con il PDF
   all'importazione, dove ora anche le particelle sono cliccabili e numerate): mentre si scrive si vede la ditta
   dell'elenco che ha quella particella (o l'avviso se manca, con il foglio giusto se il mappale è altrove); il
   numero sostituisce quello letto, le superfici passano alla ditta, i confini si calcolano e la mappa riporta il
   numero corretto.
   **Novità 1.19**: **Standard DXF del piano particellare** (in ogni release e da Importa › «Standard DXF»): modello
   R12 in metri con layer, colori, tipi di linea, stile dei testi, cornice A3 1:1000, cartiglio, legenda e un esempio
   di svincolo a rotatoria (strada esistente in curva, rami in curva, particelle su due fogli, case, esproprio,
   occupazione, condotta in servitù con pozzetti, richiami delle ditte), con la sua guida in PDF e HTML. Il programma
   legge anche le scritte «FOGLIO n» dei DXF e ignora i layer di servizio (richiami, cartiglio, legenda, quote).
   **Novità 1.22.1**: lettura DXF migliorata per i disegni semplici con layer propri: aree disegnate con polilinee
   aperte che chiudono sui lati delle aree vicine, tratteggi con i riquadri attorno ai testi, legenda sullo stesso
   layer (esclusa dal conteggio), file dichiarati in millimetri ma disegnati in metri. In Importa, accanto alla guida
   dello standard, l'**Esempio DXF** (un elemento per tipo, da copiare nel proprio disegno) e il **Tipologico DXF**
   (layer, cornice, cartiglio e legenda pronti): nel programma installato si aprono direttamente nel CAD.
   **Novità 1.22**: nuova sezione **Informazioni utili** dentro «Normativa e info utili»: oltre 70 schede pratiche
   (soggetti, beni, accordi e partecipazione, vincolo, pubblica utilità, procedura ordinaria e accelerata, accesso e
   occupazione, acquisizione sanante, indennità: valore venale, edificabilità, aree agricole, art. 33, art. 44,
   asservimento, occupazione, aggiuntive, coltivatore diretto e IAP, soprassuoli, cave). Tutto si cerca con lo
   stesso motore: una parola o una domanda («fittavolo», «quanto dura il vincolo», «proprietario morto eredi»).
   **Novità 1.21**: **estratto di mappa catastale** (Sister) insieme alla planimetria di progetto: CXF (Pregeo), DXF o
   PDF vettoriale; il programma trova da solo le particelle in comune, sovrappone l'estratto (spostamento, rotazione,
   scala, anche con numeri letti male nel progetto) e prende dall'estratto confini, numeri e foglio, riportando la
   planimetria alla scala vera. **Esporta / Importa pratica** in un unico file .espropri (dati, disegno, foto, modelli,
   carta intestata, documenti del fascicolo) da passare a un collega, come nuova pratica o in sostituzione. Nuovo
   **tema CAD** scuro e compatto con barra di stato (🎨 per tornare al chiaro). **Ricerca** nella Normativa: parole o
   domande, risultati più pertinenti per primi e parole evidenziate.
   **Novità 1.20.2**: importazione della tavola PDF più guidata: i passi sono scritti in testa alla pagina, la scala
   mancante è evidenziata, se manca il tipo d'area il programma porta al menu da scegliere, dopo «Leggi la tavola» si
   va al risultato e il pulsante «Usa questo disegno nella pratica» è anche in alto; poi si apre la Tavola grafica.
   **Novità 1.20.1**: mappe catastali PDF fatte di immagini con legenda e titoli trasformati in disegno: la fascia
   grigia senza legenda è proposta come esproprio, il riquadro della legenda non è più preso per un'area, le particelle
   si ricostruiscono dall'immagine sola (la fascia sopra non nasconde più i confini) e i numeri ruotati o inclinati
   lungo la particella si leggono uno per uno, anche con le cifre a contorno sottile, nel verso prevalente della mappa.
   **Novità 1.20**: lettura DXF più fedele: tratteggi (HATCH, con i buchi), spline ed ellissi, archi grandi precisi
   al centimetro, oggetti specchiati in CAD, blocchi dentro blocchi e MINSERT, layer spenti o congelati e spazio carta
   esclusi, unità del disegno proposte da sole (mm/cm/m), linee di confine che non arrivano al bordo collegate (fino a
   20 cm), aree d'intervento disegnate con LINE ricostruite, numeri appena fuori dalla particella assegnati, quote
   altimetriche dello sfondo non scambiate per mappali. Elenco ditte anche da **LibreOffice (.ods)**, **tabelle Word
   (.docx)** e **PDF con testo**; celle unite di Excel lette. Nuovo **Preventivo spese pratica** (menu in alto e
   pagina iniziale): procedura, passaggi con gli articoli del D.P.R. 327/2001, comunicazioni e notifiche, pubblicazioni,
   imposte, ore e costo di massima, stampa ed Excel; slegato dalle pratiche.
3. **Importa Excel/CSV/ODS/Word/PDF delle ditte** (visure): una riga per particella con foglio, mappale («1706 ex 1367» = mappale
   derivato da frazionamento), qualità («PRATO», «BOSCO ARB»…), classe, superficie (mq o ha/are/ca), redditi,
   intestatari in colonne separate o tutti in una cella come nelle visure. **La ditta è formata dalle particelle con gli
   stessi intestatari e le stesse quote** (ROSSI 500/1000 + VERDI 500/1000 è una ditta; ROSSI 100/1000 + VERDI
   900/1000 è un'altra); il numero di ditta del file diventa il numero di piano. È letto anche il **formato a blocchi
   del riepilogo visure** usato dallo studio (colonne «N.», «Ditta Catastale», «Comune», «Catasto», «Foglio», «Mappale»,
   «Qualità/Classe», «Superficie (mq)», «Rd», «Ra»: numero solo sulla prima riga, intestatari su più righe) e i mappali
   con la barra del catasto di origine austriaca («8611/16»).
4. **Piano particellare**: tabella per ditta con superfici per tipo (dal disegno, eventualmente ragguagliate alla
   superficie catastale, o inserite a mano), categoria di stima e indennità; esportazione Excel, Excel per stampa
   unione (campi «Nome_e_Cognome1», «Foglio1», «Particella1»…), stampa/PDF.
5. **Ditte e iter**: nell'elenco ogni ditta ha le sue **note** (📝) e il pulsante «✏️ Modifica dati»; cliccando una ditta si vedono in alto **i documenti prodotti per quella ditta** (apri, anteprima,
   rigenera); ogni intestatario ha il riquadro dell'**indirizzo di residenza per le comunicazioni** (via, CAP, comune,
   provincia, PEC, mezzo di invio) con l'anteprima dell'intestazione della lettera; la scheda **Indirizzi** raccoglie
   tutti gli intestatari della pratica (una riga per persona, anche se è in più ditte) con import/export Excel.
   Per ogni ditta intestatari (saluto e «nato/nata» ricavati dal codice fiscale; società «Spett.le»),
   conduttore, percorso, e i **passi dell'iter** con date di invio e notifica, protocollo, mezzo e termini calcolati.
6. **Indennità**: valori unitari per categoria e criteri (art. 37, 40, 42, 44, 50, 22-bis, 42-bis, 35), quadro
   riepilogativo e per ditta.
7. **Documenti**, organizzati per passi del percorso: per ogni modello «Genera per tutte le ditte» crea il **file
   generale** con tutte le lettere unite (in `00 GENERALE`) e il **documento di ogni ditta** nella sua cartella (nel
   browser: un unico ZIP con le stesse cartelle), e può segnare il passo come inviato. Il testo di ogni modello si
   modifica in una finestra con due livelli: **testo base** (vale per tutte le pratiche) o **solo questa pratica**, con
   l'elenco dei campi da inserire e l'anteprima; si creano anche modelli nuovi e si esporta/importa la libreria dei
   modelli. I **dati specifici della pratica** (progetto approvato, premesse, visti, finanziamento, consultazione degli
   atti, testo aggiuntivo nelle lettere e campi liberi) si scrivono una volta nella scheda Pratica ed entrano in tutti i
   documenti. Modelli integrati (lettere art. 11+16, art. 16, art. 17 c.2, avvio art. 49, offerta art. 20,
   condivisione, decreto di esproprio art. 22-23 con unità negoziali, decreto 22-bis, avviso di immissione, stato di
   consistenza e verbale, decreto art. 49, restituzione, deposito, pagamento, invito art. 21, estratto BUR, art. 42-bis,
   cessione volontaria, pubblico avviso, elenco ditte) in **Word (.docx)** e PDF, una lettera per ogni intestatario dove
   serve, con l'**estratto di mappa** della ditta. Si possono caricare **i vostri modelli Word**: segnaposto
   `{{campo}}`, righe ripetute `{{#ditta.particelle}}…{{/ditta.particelle}}`, estratto `{{%planimetria}}`; i campi di
   stampa unione già presenti nei vostri documenti vengono riconosciuti.
8. **Fascicolo**: per ogni pratica l'operatore sceglie la **cartella di lavoro** sul server (es.
   `L:\260514-esproprio roma\05-Espropri`): dentro il programma crea `ESPROPRI_SISTEM` con `00 GENERALE` (file per
   tutte le ditte, decreti, tavole) e una cartella per ogni ditta (`DITTA 1 COGNOME NOME`), dove si salvano Word, PDF,
   foto e scansioni. Senza cartella di lavoro si usa `Documenti\ESPROPRI_SISTEM\Pratiche\<pratica>`.
9. **Stato di consistenza**: si genera il verbale, si stampa e si fa firmare in sito; poi si caricano le foto (con
   didascalia e particella) e la scansione PDF firmata: il programma crea il **PDF finale** con verbale firmato e pagine
   di documentazione fotografica («Figura 1_Fg. 9 Mapp.859»).
10. **Tavola grafica**: vista interattiva e stampa A4–A0 a scala (retini per tipo, numero di piano, legenda, scala
    grafica, nord, quadro d'unione, cartiglio), estratti per ditta, esportazione SVG e DXF delle aree calcolate.
11. **Scadenze**: tutti i termini della pratica e delle ditte (vincolo 5 anni, DPU 5 anni, osservazioni 30 giorni,
    condivisione, 22-bis 3 mesi, immissione 2 anni, estratto 5 giorni, opposizione terzi 30 giorni…).

## Sviluppo
```
npm install
npm test                  # prove automatiche dei moduli (Node)
npm run build:espropri    # ricompila Espropri.html da espropri/index.html ed espropri/src/
npm run start:espropri    # apre il programma desktop
node scripts/build-espropri.js --demo prova.html   # versione di prova con dati d'esempio già caricati
```
`Espropri.html` si genera: **non modificarlo a mano**. Sorgenti in `espropri/src/`:

| File | Contenuto |
|---|---|
| `core.js` | numeri, date, superfici ha.are.ca, importi in lettere |
| `tabelle.js` | lettura CSV ed Excel .xlsx (senza librerie) |
| `dxf.js` | lettura DXF (polilinee con archi, linee, cerchi, testi, blocchi) e scrittura DXF |
| `geo.js` | aree, punto nel poligono, ricostruzione particelle da linee, intersezioni (polygon-clipping) |
| `analisi.js` | dal disegno alle superfici per particella e tipo; confini N-E-S-O |
| `catasto.js` | importazione ditte, lettura intestatari da testo di visura, codice fiscale, ditte |
| `stima.js` | indennità secondo il TUES |
| `iter.js` | fasi, percorsi procedurali, passi per ditta, scadenze |
| `office.js` | ZIP, Word .docx, compilazione modelli Word dell'utente, Excel .xlsx |
| `modelli.js`, `testi.js` | dati per i documenti, linguaggio dei modelli, modelli integrati |
| `tavola.js` | tavola grafica ed estratti in SVG |
| `pdfvett.js` | lettura delle tavole PDF: legenda, simboli, aree, confini, scala, fogli |
| `normativa.js` | scheda di sintesi della normativa |
| `app.js`, `app2.js` | interfaccia |
| `ricerca.js` | pagina «Ricerca sul web» (API di Claude con ricerca web) |

Guida dei processi (percorsi, passi, termini, documenti) in `guida/Guida_Processi_Espropri.md` e `.html`: si genera dai
dati del programma con `npm run build:espropri` (che produce anche `Normativa_Espropri.html`). A ogni release le due
guide sono allegate in **PDF** e **HTML** (il PDF si stampa dalla pagina HTML durante la pubblicazione).

Librerie incluse nella pagina: polygon-clipping 0.15.7 e pdf-lib 1.17.1 (licenza MIT), pdf.js 3.11.174 (Mozilla,
licenza Apache-2.0) per leggere le tavole PDF, tesseract.js 6.0.1 (Apache-2.0) per l'OCR dei numeri delle mappe, SDK Anthropic (MIT) per la ricerca sul web. Dati d'esempio fittizi in
`espropri/esempi/` (`genera_esempio.py`).

## Libreria dei modelli (da convertire nelle prossime versioni)
La libreria fornita (circa 135 modelli RTF/DOC) è organizzata per fase. I modelli integrati coprono già i passaggi
principali; gli altri si possono usare subito come **modelli Word** inserendo i segnaposto, e verranno integrati man
mano. Elenco per fase:

- **art 11**: pubblico avviso avvio procedimento impersonale 12comma2 tues; richiesta albo pretorio 11comma2 tues; richiesta giornali 11comma2 tues; avviso avvio procedimento personale 11comma1a tues; avviso avvio procedimento personale 11comma1b tues; pubblico avviso avvio procedimento impersonale 12comma2 tues massivo; avviso avvio procedimento personale 11comma1a 19 tues; pubblico avviso avvio procedimento impersonale 12comma2 19comma2 tues; richiesta sito regionale 11comma2 tues
- **art 11 + 16**: avviso avvio procedimento personale 11comma1a 16 tues VINCOLO+DPU; avviso avvio procedimento personale 11comma1b 16 tues VINCOLO+DPU; pubblico avviso avvio procedimento impersonale 11comma2 16comma5 tues VINCOLO+DPU; richiesta albo pretorio 11comma2 16comma5 tues; richiesta giornali 11comma2 16comma5 tues; richiesta sito regionale 11comma2 16comma5 tues; deposito atti richiesta avvio procedimento 11+16commi1 2; pronuncia motivata sulle osservazioni 16comma12 tues; pubblico avviso MASSIVO avvio procedimento impersonale 12comma2 16comma5 tues VINCOLO+DPU; avviso avvio procedimento personale 11comma1a 16 19 tues VINCOLO+DPU; pubblico avviso avvio procedimento impersonale 11comma2 16comma5 19comma2 tues VINCOLO+DPU; Comuni avviso ART11 16 AIPO ROVIGO
- **art 14**: Comunicazione esecuzione decreto esproprio 14 3 24 6; Comunicazione impugnazione dpu 14 3 c; Comunicazione impugnazione prg 14 3 c; Comunicazione impugnazione decreto esproprio 14 3 c; Trasmissione dpu 14 1; Trasmissione decreto esproprio 14 1; Comunicazione esecuzione trasmissione decreto esproprio 14 1 14 3 24 6
- **art 15**: Comunicazione avvenuta autorizzazione; Decreto accesso; Richiesta autorizzazione; Verbale delle operazioni; Comunicazione avvenuta richiesta autorizzazione; Invio esito comunicazioni; ART 15
- **art 15 › bim**: decreo art 15 bim; istanza attivazione art 15
- **art 16**: avviso avvio procedimento personale 16comma4 tues; avviso avvio procedimento personale con riunioni 16comma4 tues; deposito atti richiesta avvio procedimento 16commi1 2; pubblico avviso avvio procedimento impersonale 16comma5 tues; richiesta albo pretorio 16comma5 tues; richiesta sito regionale 16comma5 tues; pronuncia motivata sulle osservazioni 16comma12 tues; richiesta giornali 16comma5 tues; pubblico avviso avvio procedimento impersonale MASSIVO 16comma5 tues
- **art 17.2**: avviso avvio procedimento personale 17comma2 SOLO DPU; avviso avvio procedimento personale 17comma2 DPU+VINCOLO
- **art 19**: approvazione progetto definitivo in variante 19comma2; approvazione progetto tecnico economico in variante 19comma2; disposizione efficacia progetto tecnico economico 19comma4; disposizione efficacia progetto definitivo 19comma4
- **art 20 › 1_art 20.1**: elenco beni da espropriare promotore diverso autorita 20co1; richiesta notifica ufficiali giudiziari 20.1; elenco beni da espropriare promotore uguale autorita 20co1; notifica offerta promotore uguale autorita uguale beneficiario 20 1; notifica offerta promotore diverso autorita 20 1
- **art 20 › 2_art 20.1 + 17.2**: notifica offerta promotore diverso autorita 20 1+17co2; elenco beni da espropriare promotore diverso autorita 20co1+17co2; elenco beni da espropriare promotore uguale autorita 20co1+17co2; notifica offerta promotore uguale autorita uguale beneficiario 20 1+17co2; richiesta notifica ufficiali giudiziari 20.1+17co2
- **art 20 › 3_art 20.12-14**: ordinanza deposito indennita condivisa non esclusi diritti alieni 20comma12; richiesta pubblicazione ordinanza deposito indennità condivisa per estratto 26 7; richiesta pubblicazione ordinanza deposito indennità non condivisa per estratto 26 7 Copia; ordinanza deposito indennita non condivisa 20comma14; ordinanza deposito indennita condivisa non incassanti 20comma12
- **art 20 › 4_art 20.2**: invito al proprietario precisazione valore bene 20comma2; invito al beneficiario esproprio precisazione valore bene 20comma2
- **art 20 › 5_art 20.3-4-5**: decreto determinazione indennita provvisoria 20comma3; consultazione uffici 20comma3; richiesta notifica ufficiali giudiziari indennita provvisoria 20comma4; istanza accettazione 20comma5
- **art 20 › 6_art 20.6**: avviso di immissione in possesso 20comma6; ordinanza pagamento acconto 80percento 20comma6; verbale immissione in possesso 20comma6; istanza acconto 80percento 20comma6; richiesta pubblicazione ordinanza pagamento acconto per estratto 26 7
- **art 20 › 7_art 20.7**: designazione tecnico fiducia 20comma7
- **art 20 › 8_art 20.8**: richiesta pubblicazione ordinanza pagamento SALDO intera indennita per estratto 26 7; deposito documentazione richiesta saldo 20comma8; ordinanza pagamento saldo intera somma 20comma8
- **art 20 › 9_Trasferimento del diritto › Atto di cessione**: atto di cessione volontaria 45tues; provvedimento approvazione atto di cessione volontaria 45tues
- **art 20 › 9_Trasferimento del diritto › Decreto di esproprio**: avviso di immissione in possesso 23 1 G; decreto esproprio procedura ordinaria indennita condivisa non incassanti 20comma12; decreto esproprio procedura ordinaria indennita non condivisa 20comma14; decreto esproprio procedura ordinaria indennita condivisa esclusi diritti alieni 20comma11; richiesta pubblicazione per estratto 20 5; verbale immissione in possesso stato consistenza 23 1 h 24; decreto esproprio procedura ordinaria indennita condivisa non esclusi diritti alieni 20comma12
- **art 21 › 1_Adempimenti preliminari**: Elenco non concordatari (Art. 21.1 TU); Invito non concordatari (Art 21.2 TU); Richiesta a U.G. notifica invito (Art. 21.2 TU)
- **art 21 › 2_Collegio tecnici**: Avviso deposito stima definitiva (Art. 21.10 27.1TU); Collegio dei tecnici nomina (Art. 21.3 TU); Deposito stima (Art. 21.10 27.1 TU); Individuazione tecnico di fiducia del proprietario (Art. 21.3 TU); Liquidazione e pagamento competenze (Art. 21.6 27.2 TU); Richiesta nomina terzo tecnico (21.4 TU)
- **art 21 › 3_Commissione provinciale**: Avviso deposito stima (21.16 27.1 TU); Deposito stima (Art. 21.16 27.1); Richiesta stima (Art. 21.15 TU)
- **art 21 › 4_Pagamento-Deposito-Svincolo**: Attestato mancata opposizione di terzi (Art. 28.3.b TU); Autorizzazione pagamento (Art. 28.1 TU); Istanza di svincolo (28.2 TU); Pagamento deposito quota integrativa (Art. 21.12 27.2 TU)
- **art 22 › 1_Decreto**: avviso di immissione in possesso 22 23 1 G; decreto esproprio procedura accelerata 22c1; richiesta pubblicazione decreto esproprio per estratto 22 23 5; verbale immissione in possesso stato consistenza 22 23 1 h 24
- **art 22 › 2_Deposito indennit#U00e0**: Ordine di deposito indennità condivisa (Artt. 22 20.12 26.4 9 TU); Ordine di deposito indennità non condivisa (Artt. 22 26 TU); Richiesta pubblicazione ed estratto indennità non condivisa(Art. 26.7 TU)
- **art 22 › 3_Pagamento indennit#U00e0**: Condivisione indennità (Art. 22.1 22.3 TU); Ordine di pagamento dell'indenità condivisa (Art. 22.3 TU); Richiesta pubblicazione ed estratto (Art. 26.7 TU)
- **art 22bis › 1_Decreto**: Decreto di occupazione; Rideterminazione della indennità di espropriazione; Verbale di immissione nel possesso e stato di consistenza (Artt. 22 bis.4 e 24 TU); Avviso di esecuzione decreto di occupazione (Artt. 22 bis.4 e art. 24 TU)
- **art 22bis › 2_Deposito indennit#U00e0**: Deposito saldo indennità condivisa; Deposito indennità non condivisa
- **art 22bis › 3_Pagamento indennit#U00e0**: Condivisione della indennità ed autocertificazione; Ordine di pagamento 80 per cento Art. 22 bis.3 TU); Pagamento saldo indennità di espropriazione (Artt. 22 bis 20.8 TU)
- **art 22bis › 4_Trasferimento del diritto**: Decreto di esproprio a seguito di corresponsione deposito indennità condivisa; Decreto di esproprio a seguito di deposito indennità non condivisa
- **art 49**: avviso avvio procedimento comunicazione personale 49; avviso esecuzione decreto occupazione 49; decreto occupazione temporanea 49; verbale immissione in possesso occupazione temporanea 49; pronuncia motivata sulle osservazioni 49+7 241; avviso di restituzione 49; verbale restituzione aree occupate temporaneamente 49

## Prossimi passi previsti
- conversione dei modelli della libreria in modelli integrati (art. 14, 15, 19, 20 completo, 21, 26, depositi e svincoli);
- firma a schermo (tablet) nello stato di consistenza;
- lettura dei formati catastali CXF e GML (cartografia dell'Agenzia delle Entrate) e delle visure PDF;
- reliquati, aree demaniali e interferenze come ulteriori tipi d'area; più fogli e comuni con quadro d'unione;
- protocollo e registro delle notifiche con ricevute PEC/raccomandate.
