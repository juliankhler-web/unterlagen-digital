'use strict';
// Baut ein PDF aus JPEG-Bildern – komplett im Browser, ohne fremde Bibliothek.
const PDF = (() => {
  const A4W = 595.28, A4H = 841.89;
  const enc = new TextEncoder();

  function build(images) {
    const chunks = [];
    let len = 0;
    const offsets = [];
    const push = (d) => {
      if (typeof d === 'string') d = enc.encode(d);
      chunks.push(d);
      len += d.length;
    };
    const f = (n) => (Math.round(n * 100) / 100).toFixed(2);

    push('%PDF-1.4\n');
    push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    const n = images.length;
    const objCount = 2 + n * 3;
    const begin = (id) => { offsets[id] = len; push(`${id} 0 obj\n`); };
    const end = () => push('\nendobj\n');

    begin(1);
    push('<< /Type /Catalog /Pages 2 0 R >>');
    end();

    const kids = [];
    for (let i = 0; i < n; i++) kids.push(`${3 + i * 3} 0 R`);
    begin(2);
    push(`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${n} >>`);
    end();

    images.forEach((img, i) => {
      const pageId = 3 + i * 3, contId = pageId + 1, imgId = pageId + 2;
      const landscape = img.w > img.h;
      const PW = landscape ? A4H : A4W, PH = landscape ? A4W : A4H;
      const s = Math.min(PW / img.w, PH / img.h);
      const dw = img.w * s, dh = img.h * s;
      const x = (PW - dw) / 2, y = (PH - dh) / 2;

      begin(pageId);
      push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(PW)} ${f(PH)}] ` +
        `/Resources << /XObject << /Im0 ${imgId} 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ${contId} 0 R >>`);
      end();

      const content = `q ${f(dw)} 0 0 ${f(dh)} ${f(x)} ${f(y)} cm /Im0 Do Q`;
      begin(contId);
      push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
      end();

      begin(imgId);
      push(`<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`);
      push(img.bytes);
      push('\nendstream');
      end();
    });

    const xref = len;
    let x = `xref\n0 ${objCount + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objCount; i++) x += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    push(x);
    push(`trailer\n<< /Size ${objCount + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

    const out = new Uint8Array(len);
    let p = 0;
    for (const c of chunks) { out.set(c, p); p += c.length; }
    return out;
  }

  return { build };
})();
