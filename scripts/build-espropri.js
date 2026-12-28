// Costruisce Espropri.html (file unico e autonomo, funziona anche senza rete) da espropri/index.html ed espropri/src/.
// Uso: node scripts/build-espropri.js            → Espropri.html
//      node scripts/build-espropri.js --demo F   → F con una pratica d'esempio già caricata (dati fittizi di espropri/esempi)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), src = path.join(root, 'espropri', 'src');
const leggi = p => fs.readFileSync(p, 'utf8');
// Nel testo degli script: niente «</script», niente «<!--», e il carattere U+FFFD della libreria PDF scritto come escape
const script = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--').replace(/\uFFFD/g, '\\ufffd');
let html = leggi(path.join(root, 'espropri', 'index.html'));
const put = (a, b, body) => {
  const i = html.indexOf(a), j = b ? html.indexOf(b, i) : i + a.length;
  if (i < 0 || j < i) throw new Error('marcatore ' + a + ' non trovato');
  html = html.slice(0, i + a.length) + '\n' + body + '\n' + html.slice(j);
};
put('/*STILE*/', null, leggi(path.join(src, 'stile.css')));
put('/*REPORT-CSS-INIZIO (da src/report.css)*/', '/*REPORT-CSS-FINE*/', leggi(path.join(root, 'src', 'report.css')).trim());
put('/*TEMA-INIZIO (da src/tema.css)*/', '/*TEMA-FINE*/', leggi(path.join(root, 'src', 'tema.css')).trim());
// Il tema rende la barra alta 62 px: la colonna di sinistra resta sotto la barra
put('/*STILE-DOPO*/', null, '.nav{top:62px}\n' + leggi(path.join(src, 'aspetto.css')) + '\n' + leggi(path.join(src, 'cad.css')));
const lib = f => leggi(path.join(root, 'node_modules', f));
// SDK Anthropic impacchettato per la pagina (window.AnthropicSDK)
function sdkAnthropic() {
  const r = require('esbuild').buildSync({ stdin: { contents: "import Anthropic from '@anthropic-ai/sdk'; window.AnthropicSDK = Anthropic;", resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'chrome108', write: false, legalComments: 'none' });
  return r.outputFiles[0].text;
}
const librerie = ['/* polygon-clipping 0.15.7 – MIT – Mike Fogel */', lib('polygon-clipping/dist/polygon-clipping.umd.min.js'),
  '/* pdf-lib 1.17.1 – MIT – Andrew Dillon */', lib('pdf-lib/dist/pdf-lib.min.js'),
  '/* pdf.js 3.11.174 (legacy) – Apache-2.0 – Mozilla */', lib('pdfjs-dist/legacy/build/pdf.min.js'),
  '/* tesseract.js 6.0.1 – Apache-2.0 – riconoscimento dei caratteri (numeri delle mappe a immagine) */', lib('tesseract.js/dist/tesseract.min.js'),
  '/* @anthropic-ai/sdk – MIT – SDK ufficiale Anthropic (pagina «Ricerca sul web») */', sdkAnthropic()].join('\n');
// Motore OCR: worker, nucleo WebAssembly (versione LSTM, già con il .wasm dentro) e dati della lingua (numeri)
const ocrWorker = lib('tesseract.js/dist/worker.min.js'), ocrCore = lib('tesseract.js-core/tesseract-core-lstm.wasm.js');
const ocrEng = fs.readFileSync(path.join(root, 'node_modules', '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')).toString('base64');
// Il «worker» di pdf.js resta come testo nella pagina e parte da un Blob (niente file esterni)
const worker = lib('pdfjs-dist/legacy/build/pdf.worker.min.js');
const ordine = JSON.parse(leggi(path.join(src, 'ordine.json')));
let moduli = ordine.concat(['normativa.js', 'infoutili.js', 'app.js', 'app2.js', 'ricerca.js', 'carta.js', 'galleria.js', 'prevui.js']).map(f => '/* ---- ' + f + ' ---- */\n' + leggi(path.join(src, f))).join('\n')
  .replace(/^if \(typeof module !== 'undefined'\) module\.exports = ES;$/m, '');
const demo = process.argv.indexOf('--demo');
if (demo > 0) {
  const es = path.join(root, 'espropri', 'esempi');
  moduli += '\nwindow.__DEMO=' + JSON.stringify({ dxf: leggi(path.join(es, 'esempio.dxf')), csv: leggi(path.join(es, 'ditte.csv')) }) + ';';
}
moduli += '\nAPP.VERSIONE=' + JSON.stringify(require(path.join(root, 'package.json')).version) + ';\nAPP.avvia();';
html = html.replace('<script>/*LIBRERIE*/</script>', () => '<script>\n' + script(librerie) + '\n</script>')
  .replace('/*PDFWORKER*/', () => script(worker)).replace('/*OCRWORKER*/', () => script(ocrWorker)).replace('/*OCRCORE*/', () => script(ocrCore)).replace('/*OCRENG*/', () => ocrEng).replace('<script>/*MODULI*/</script>', () => '<script>\n' + script(moduli) + '\n</script>');
const out = demo > 0 ? path.resolve(process.argv[demo + 1]) : path.join(root, 'Espropri.html');
if (demo > 0) html = html.replace('<title>ESPROPRI_SISTEM</title>', '<title>ESPROPRI_SISTEM prova</title>');
fs.writeFileSync(out, html);
console.log('scritto', out, Math.round(html.length / 1024), 'KB');
// Guida dei processi (pubblicata con ogni release): sempre allineata a questa versione
if (demo < 0) require('./guida-processi.js');
