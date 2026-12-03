'use strict';
// Foto -> zugeschnittenes, entzerrtes, kontrastreiches Bild. Alles lokal im Browser.
const Scan = (() => {
  const MAX_SRC = 2000;   // längste Seite des Arbeitsbildes
  const MAX_OUT = 2000;   // längste Seite im PDF (ca. 170 dpi bei A4)

  function newCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  const ctx2d = (c) => c.getContext('2d', { willReadFrequently: true });

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Das Bild konnte nicht geöffnet werden.')); };
      img.src = url;
    });
  }

  async function fileToCanvas(file, rot = 0) {
    const img = await loadImage(file);
    const w = img.naturalWidth, h = img.naturalHeight;
    const s = Math.min(1, MAX_SRC / Math.max(w, h));
    let c = newCanvas(w * s, h * s);
    const x = ctx2d(c);
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, c.width, c.height);
    for (let i = 0; i < rot; i++) c = rotateCW(c).canvas;
    return c;
  }

  const fullCorners = (c) => [[0, 0], [c.width, 0], [c.width, c.height], [0, c.height]];

  function isFull(q, c) {
    const f = fullCorners(c);
    return q.every((p, i) => Math.abs(p[0] - f[i][0]) < 2 && Math.abs(p[1] - f[i][1]) < 2);
  }

  // Dreht das Bild 90° im Uhrzeigersinn und rechnet die Ecken mit um.
  function rotateCW(c, q) {
    const r = newCanvas(c.height, c.width);
    const x = ctx2d(r);
    x.translate(r.width, 0);
    x.rotate(Math.PI / 2);
    x.drawImage(c, 0, 0);
    let corners = null;
    if (q) {
      const H = c.height;
      const rot = ([px, py]) => [H - py, px];
      corners = [q[3], q[0], q[1], q[2]].map(rot);
    }
    return { canvas: r, corners };
  }

  // Einheitsquadrat -> beliebiges Viereck (Heckbert)
  function squareToQuad(q) {
    const [x0, y0] = q[0], [x1, y1] = q[1], [x2, y2] = q[2], [x3, y3] = q[3];
    const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
    let g = 0, h = 0;
    if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) {
      const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
      const den = dx1 * dy2 - dx2 * dy1;
      g = (sx * dy2 - dx2 * sy) / den;
      h = (dx1 * sy - sx * dy1) / den;
    }
    return {
      a: x1 - x0 + g * x1, b: x3 - x0 + h * x3, c: x0,
      d: y1 - y0 + g * y1, e: y3 - y0 + h * y3, f: y0, g, h,
    };
  }

  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  function warp(src, q) {
    let W = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
    let H = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
    const s = Math.min(1, MAX_OUT / Math.max(W, H));
    W = Math.max(1, Math.round(W * s));
    H = Math.max(1, Math.round(H * s));
    const sw = src.width, sh = src.height;
    const sd = ctx2d(src).getImageData(0, 0, sw, sh).data;
    const out = newCanvas(W, H);
    const octx = ctx2d(out);
    const od = octx.createImageData(W, H);
    const d = od.data;
    const m = squareToQuad(q);
    const maxX = sw - 1.001, maxY = sh - 1.001, row = sw * 4;
    for (let j = 0; j < H; j++) {
      const v = (j + 0.5) / H;
      for (let i = 0; i < W; i++) {
        const u = (i + 0.5) / W;
        const den = m.g * u + m.h * v + 1;
        let x = (m.a * u + m.b * v + m.c) / den - 0.5;
        let y = (m.d * u + m.e * v + m.f) / den - 0.5;
        if (x < 0) x = 0; else if (x > maxX) x = maxX;
        if (y < 0) y = 0; else if (y > maxY) y = maxY;
        const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
        const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + row, i11 = i01 + 4;
        const o = (j * W + i) * 4;
        for (let k = 0; k < 3; k++) {
          const a = sd[i00 + k] + (sd[i10 + k] - sd[i00 + k]) * fx;
          const b = sd[i01 + k] + (sd[i11 + k] - sd[i01 + k]) * fx;
          d[o + k] = a + (b - a) * fy;
        }
        d[o + 3] = 255;
      }
    }
    octx.putImageData(od, 0, 0);
    return out;
  }

  function scaleCopy(src) {
    const s = Math.min(1, MAX_OUT / Math.max(src.width, src.height));
    const c = newCanvas(src.width * s, src.height * s);
    const x = ctx2d(c);
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }

  function percentile(hist, total, p) {
    const target = total * p;
    let acc = 0;
    for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= target) return i; }
    return 255;
  }

  // Dokument-Modus: Schatten/ungleiches Licht ausgleichen, Papier weiß, Schrift kräftig.
  // farbig = true: Farben (Stempel, Unterschrift, Logos) bleiben erhalten; sonst Graustufen.
  function enhanceDoc(c, farbig) {
    const W = c.width, H = c.height, n = W * H;
    const ctx = ctx2d(c);
    const id = ctx.getImageData(0, 0, W, H);
    const d = id.data;
    const g = new Uint8ClampedArray(n);
    for (let p = 0, i = 0; p < n; p++, i += 4) g[p] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;

    // Papierhelligkeit pro Block schätzen (Maximum), Text dadurch "wegfiltern"
    const B = 16;
    const bw = Math.ceil(W / B), bh = Math.ceil(H / B);
    let bg = new Float32Array(bw * bh);
    for (let by = 0; by < bh; by++) {
      for (let bx = 0; bx < bw; bx++) {
        let mx = 0;
        const yEnd = Math.min(H, (by + 1) * B), xEnd = Math.min(W, (bx + 1) * B);
        for (let y = by * B; y < yEnd; y += 2) {
          const rowp = y * W;
          for (let x = bx * B; x < xEnd; x += 2) { const v = g[rowp + x]; if (v > mx) mx = v; }
        }
        bg[by * bw + bx] = mx;
      }
    }
    const filt = (arr, fn, r) => {
      const out = new Float32Array(arr.length);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        let acc = fn === 'max' ? 0 : 0, cnt = 0;
        for (let dy = -r; dy <= r; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= bh) continue;
          for (let dx = -r; dx <= r; dx++) {
            const xx = x + dx; if (xx < 0 || xx >= bw) continue;
            const v = arr[yy * bw + xx];
            if (fn === 'max') { if (v > acc) acc = v; } else { acc += v; cnt++; }
          }
        }
        out[y * bw + x] = fn === 'max' ? acc : acc / cnt;
      }
      return out;
    };
    bg = filt(bg, 'max', 2);
    bg = filt(bg, 'mean', 2);
    bg = filt(bg, 'mean', 2);

    const hist = new Uint32Array(256);
    const norm = new Uint8ClampedArray(n);
    const fak = farbig ? new Float32Array(n) : null;
    for (let y = 0; y < H; y++) {
      let fy = (y + 0.5) / B - 0.5; if (fy < 0) fy = 0;
      let y0 = Math.floor(fy); if (y0 > bh - 1) y0 = bh - 1;
      const y1 = Math.min(bh - 1, y0 + 1), ty = Math.min(1, fy - y0);
      for (let x = 0; x < W; x++) {
        let fx = (x + 0.5) / B - 0.5; if (fx < 0) fx = 0;
        let x0 = Math.floor(fx); if (x0 > bw - 1) x0 = bw - 1;
        const x1 = Math.min(bw - 1, x0 + 1), tx = Math.min(1, fx - x0);
        const a = bg[y0 * bw + x0] + (bg[y0 * bw + x1] - bg[y0 * bw + x0]) * tx;
        const b = bg[y1 * bw + x0] + (bg[y1 * bw + x1] - bg[y1 * bw + x0]) * tx;
        const back = Math.max(40, a + (b - a) * ty);
        const v = Math.min(255, (g[y * W + x] * 255) / back);
        norm[y * W + x] = v;
        if (fak) fak[y * W + x] = 255 / back;
        hist[v | 0]++;
      }
    }
    const lo = Math.min(120, percentile(hist, n, 0.01));
    const hi = 235;
    const lut = new Uint8ClampedArray(256);
    const gamma = farbig ? 1.35 : 1.6;
    for (let i = 0; i < 256; i++) {
      let t = (i - lo) / (hi - lo);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      lut[i] = Math.round(Math.pow(t, gamma) * 255);
    }
    if (!farbig) {
      for (let p = 0, i = 0; p < n; p++, i += 4) {
        const v = lut[norm[p]];
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
    } else {
      // Weißabgleich: Papierfarbe (helle Stellen) auf neutrales Weiß ziehen
      let sr = 0, sg = 0, sb = 0, sl = 0, cnt = 0;
      for (let p = 0, i = 0; p < n; p += 7, i += 28) {
        if (norm[p] < 215) continue;
        const k = fak[p];
        sr += d[i] * k; sg += d[i + 1] * k; sb += d[i + 2] * k; sl += norm[p]; cnt++;
      }
      let gr = 1, gg = 1, gb = 1;
      if (cnt > 100) { gr = sl / Math.max(1, sr); gg = sl / Math.max(1, sg); gb = sl / Math.max(1, sb); }
      for (let p = 0, i = 0; p < n; p++, i += 4) {
        const k = fak[p];
        d[i] = lut[Math.min(255, d[i] * k * gr) | 0];
        d[i + 1] = lut[Math.min(255, d[i + 1] * k * gg) | 0];
        d[i + 2] = lut[Math.min(255, d[i + 2] * k * gb) | 0];
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(id, 0, 0);
  }

  function render(src, corners, mode) {
    const c = isFull(corners, src) ? scaleCopy(src) : warp(src, corners);
    if (mode === 'dok') enhanceDoc(c, false);        // Schwarz-Weiß
    else if (mode === 'farbe') enhanceDoc(c, true);  // Dokument in Farbe (Standard)
    return c;
  }

  function thumb(c, w = 300) {
    const s = w / c.width;
    const t = newCanvas(w, c.height * s);
    const x = t.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(c, 0, 0, t.width, t.height);
    return t.toDataURL('image/jpeg', 0.7);
  }

  function toJpeg(c, q = 0.72) {
    return new Promise((resolve, reject) => {
      c.toBlob(async (b) => {
        if (!b) return reject(new Error('Bild konnte nicht gespeichert werden.'));
        resolve(new Uint8Array(await b.arrayBuffer()));
      }, 'image/jpeg', q);
    });
  }

  // Für die Texterkennung: verkleinerte Graustufen-Kopie
  function forOcr(c, maxSide = 1800) {
    const s = Math.min(1, maxSide / Math.max(c.width, c.height));
    const o = newCanvas(c.width * s, c.height * s);
    const x = o.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(c, 0, 0, o.width, o.height);
    return o;
  }

  function free(c) { if (c) { c.width = 1; c.height = 1; } }

  // Sucht das helle Blatt auf dem Foto und liefert seine vier Ecken (oder das ganze Bild).
  function detectCorners(src) {
    const S = 320;
    const s = S / Math.max(src.width, src.height);
    const w = Math.max(8, Math.round(src.width * s)), h = Math.max(8, Math.round(src.height * s));
    const c = newCanvas(w, h);
    const x = ctx2d(c);
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    const n = w * h;
    // "Papierwert": hell und wenig farbig
    const v = new Uint8ClampedArray(n);
    const hist = new Uint32Array(256);
    for (let p = 0, i = 0; p < n; p++, i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const val = mx - (mx - mn) * 1.5;
      v[p] = val; hist[v[p]]++;
    }
    // Otsu-Schwelle
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, best = 0, thr = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue;
      const wF = n - wB; if (!wF) break;
      sumB += t * hist[t];
      const mB = sumB / wB, mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; thr = t; }
    }
    const m = new Uint8Array(n);
    for (let p = 0; p < n; p++) m[p] = v[p] > thr ? 1 : 0;
    // Lücken durch Schrift schließen (Dilatation, dann Erosion)
    const morph = (a, grow) => {
      const o = new Uint8Array(n);
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
        let r = grow ? 0 : 1;
        for (let dy = -2; dy <= 2 && (grow ? !r : r); dy++) {
          const y2 = yy + dy; if (y2 < 0 || y2 >= h) { if (!grow) r = 0; continue; }
          for (let dx = -2; dx <= 2; dx++) {
            const x2 = xx + dx;
            if (x2 < 0 || x2 >= w) { if (!grow) { r = 0; break; } continue; }
            const val = a[y2 * w + x2];
            if (grow && val) { r = 1; break; }
            if (!grow && !val) { r = 0; break; }
          }
        }
        o[yy * w + xx] = r;
      }
      return o;
    };
    const mm = morph(morph(m, true), false);
    // größte zusammenhängende helle Fläche
    const lab = new Int32Array(n);
    let bestLab = 0, bestSize = 0, cur = 0;
    const stack = new Int32Array(n);
    for (let p = 0; p < n; p++) {
      if (!mm[p] || lab[p]) continue;
      cur++; let sp = 0, size = 0; stack[sp++] = p; lab[p] = cur;
      while (sp) {
        const q = stack[--sp]; size++;
        const qx = q % w, qy = (q / w) | 0;
        if (qx > 0 && mm[q - 1] && !lab[q - 1]) { lab[q - 1] = cur; stack[sp++] = q - 1; }
        if (qx < w - 1 && mm[q + 1] && !lab[q + 1]) { lab[q + 1] = cur; stack[sp++] = q + 1; }
        if (qy > 0 && mm[q - w] && !lab[q - w]) { lab[q - w] = cur; stack[sp++] = q - w; }
        if (qy < h - 1 && mm[q + w] && !lab[q + w]) { lab[q + w] = cur; stack[sp++] = q + w; }
      }
      if (size > bestSize) { bestSize = size; bestLab = cur; }
    }
    free(c);
    if (bestSize < n * 0.15 || bestSize > n * 0.97) return fullCorners(src);
    let tl = [0, 0], tr = [0, 0], br = [0, 0], bl = [0, 0];
    let mTL = Infinity, mBR = -Infinity, mTR = -Infinity, mBL = Infinity;
    let touches = 0;
    for (let p = 0; p < n; p++) {
      if (lab[p] !== bestLab) continue;
      const px = p % w, py = (p / w) | 0;
      if (px === 0 || py === 0 || px === w - 1 || py === h - 1) touches++;
      const a = px + py, b = px - py;
      if (a < mTL) { mTL = a; tl = [px, py]; }
      if (a > mBR) { mBR = a; br = [px, py]; }
      if (b > mTR) { mTR = b; tr = [px, py]; }
      if (b < mBL) { mBL = b; bl = [px, py]; }
    }
    // Blatt füllt das Foto fast ganz aus -> ganzes Bild nehmen
    if (touches > (w + h) * 1.2) return fullCorners(src);
    const k = 1 / s;
    const clampP = ([px, py]) => [Math.max(0, Math.min(src.width, (px + 0.5) * k)), Math.max(0, Math.min(src.height, (py + 0.5) * k))];
    const q = [tl, tr, br, bl].map(clampP);
    // Plausibilität: Fläche des Vierecks
    const area = Math.abs(q.reduce((acc, p, i) => { const o = q[(i + 1) % 4]; return acc + p[0] * o[1] - o[0] * p[1]; }, 0)) / 2;
    if (area < src.width * src.height * 0.15) return fullCorners(src);
    return q;
  }

  return { fileToCanvas, fullCorners, isFull, rotateCW, render, thumb, toJpeg, forOcr, free, detectCorners };
})();
