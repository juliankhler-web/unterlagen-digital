'use strict';
// Wertet den gelesenen Text einer Bescheinigung aus: Datum, Jahr, Name der Bescheinigung, Bereich.
// Die eigentliche Texterkennung (OCR) läuft lokal auf dem Handy, siehe Erkennung.ocr().
const Erkennung = (() => {
  const norm = (s) => String(s || '')
    .toLowerCase()
    .replace(/[*\/]/g, ' ')
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ');

  function findDate(text) {
    const re = /(\d{1,2})\s?[.,]\s?(\d{1,2})\s?[.,]\s?(\d{4}|\d{2})(?!\d)/g;
    const found = [];
    let m;
    while ((m = re.exec(text))) {
      const day = +m[1], mon = +m[2];
      let year = +m[3];
      if (m[3].length === 2) year += 2000;
      if (day < 1 || day > 31 || mon < 1 || mon > 12 || year < 2000 || year > 2100) continue;
      const before = norm(text.slice(Math.max(0, m.index - 45), m.index));
      if (/(geboren|\bgeb\.?)\s*(am)?\s*$/.test(before)) continue;
      if (/(nachuntersuchung|naechste|gueltig bis)[^\d]{0,25}$/.test(before)) continue;
      let prio = 1;
      if (/(hat am|stattgefunden am|teilgenommen am|vom|am)\s*$/.test(before)) prio = 3;
      else if (/(muenchen|den)\s*,?\s*$/.test(before)) prio = 2;
      found.push({ prio, idx: m.index, iso: `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}` });
    }
    found.sort((a, b) => b.prio - a.prio || a.idx - b.idx);
    return found.length ? found[0].iso : '';
  }

  function gNumbers(text) {
    const set = new Set();
    const re = /\bG\s?(\d{1,2}(?:[.,]\d)?)(?!\d)/g;
    let m;
    while ((m = re.exec(text))) set.add('G' + m[1].replace(',', '.'));
    return [...set].sort((a, b) => parseFloat(a.slice(1)) - parseFloat(b.slice(1)));
  }

  // Titel zwischen "an der Schulung" und "mit Erfolg"
  function schulungsTitel(text) {
    const flat = text.replace(/\s+/g, ' ');
    const m = flat.match(/an de[rm] (?:Schulung|Fortbildung|Veranstaltung|Lehrgang)\s+(.{4,90}?)\s+(?:mit Erfolg|erfolgreich|teilgenommen)/i);
    return m ? m[1].replace(/[„“"]/g, '').trim() : '';
  }

  function matchRule(text, regeln) {
    const n = norm(text);
    for (const r of regeln || []) {
      const words = String(r.stichwort || '').split('+').map((w) => norm(w).trim()).filter(Boolean);
      if (words.length && words.every((w) => n.includes(w))) return r;
    }
    return null;
  }

  function analyze(text, cfg) {
    const res = { datum: '', jahr: '', bez: '', bereichId: '', regel: null, nameOk: null, roh: text };
    if (!text || text.trim().length < 10) return res;
    res.datum = findDate(text);
    if (res.datum) res.jahr = res.datum.slice(0, 4);
    const r = matchRule(text, cfg.regeln);
    if (r) {
      res.regel = r;
      res.bez = String(r.bez || '').replace('{G}', gNumbers(text).join(' ')).replace(/\s+/g, ' ').trim();
      res.bereichId = r.bereich || '';
    } else {
      res.bez = schulungsTitel(text);
    }
    const nn = norm(cfg.profile && cfg.profile.nachname).trim();
    if (nn.length >= 2) res.nameOk = norm(text).includes(nn);
    return res;
  }

  // ---- Lokale Texterkennung (Tesseract) – Bausteine liegen in vendor/, nichts aus dem Internet ----
  // Startlogik übernommen aus der Holzrechner-App.
  const skripte = {};
  function ladeSkript(src) {
    return skripte[src] || (skripte[src] = new Promise((ok, err) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = () => { delete skripte[src]; err(new Error('Baustein fehlt: ' + src)); };
      document.head.appendChild(s);
    }));
  }

  let worker = null, workerP = null, fortschritt = null;
  async function getWorker() {
    if (worker) return worker;
    if (workerP) return workerP;
    workerP = (async () => {
      await ladeSkript('vendor/tesseract/tesseract.min.js');
      const basis = new URL('vendor/tesseract/', document.baseURI).href;
      let fehler = null, fertig = false;
      const w = await Promise.race([
        window.Tesseract.createWorker('deu', 1, {
          workerPath: basis + 'worker.min.js', corePath: basis + 'core', langPath: basis + 'lang', gzip: false,
          workerBlobURL: false, cacheMethod: 'none',
          logger: (m) => { if (m && m.status === 'recognizing text' && fortschritt) fortschritt(m.progress); },
          errorHandler: (e) => { fehler = e; },
        }),
        new Promise((_, nein) => {
          const t0 = Date.now();
          const iv = setInterval(() => {
            if (fertig) return clearInterval(iv);
            if (fehler || Date.now() - t0 > 60000) {
              clearInterval(iv);
              nein(new Error('Die Texterkennung konnte nicht starten' + (fehler ? ': ' + (fehler.message || fehler) : ' (Zeitüberschreitung).')));
            }
          }, 300);
        }),
      ]);
      fertig = true;
      await w.setParameters({ preserve_interword_spaces: '1' });
      worker = w;
      return w;
    })();
    try { return await workerP; } catch (e) { workerP = null; throw e; }
  }

  async function ocr(canvas, onProgress) {
    fortschritt = onProgress || null;
    const w = await getWorker();
    const { data } = await w.recognize(canvas);
    fortschritt = null;
    return data.text || '';
  }

  // ---- Digitale PDFs (pdf.js, ebenfalls lokal) ----
  let pdfjsP = null;
  function pdfjs() {
    return pdfjsP || (pdfjsP = import(new URL('vendor/pdfjs/pdf.min.mjs', document.baseURI).href).then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      return m;
    }));
  }

  // Liefert Seitenzahl, eingebetteten Text und ein Bild der ersten Seite.
  async function pdfLesen(bytes) {
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    let text = '';
    const n = Math.min(doc.numPages, 5);
    for (let i = 1; i <= n; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      let line = '';
      for (const it of tc.items) { line += it.str + (it.hasEOL ? '\n' : ' '); }
      text += line + '\n';
    }
    const p1 = await doc.getPage(1);
    const vp0 = p1.getViewport({ scale: 1 });
    const scale = Math.min(3, 1600 / Math.max(vp0.width, vp0.height));
    const vp = p1.getViewport({ scale });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await p1.render({ canvasContext: ctx, viewport: vp }).promise;
    const seiten = doc.numPages;
    doc.destroy();
    return { seiten, text, bild: c };
  }

  return { analyze, ocr, pdfLesen, _findDate: findDate, _gNumbers: gNumbers, _titel: schulungsTitel };
})();
