'use strict';
/* =====================================================================
   SALVATAGGIO DEI FILE E PDF NEL BROWSER
   ===================================================================== */
/* Salvataggio di un file sul computer (scaricamento del browser) */
async function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('File scaricato: ' + name);
  return true;
}

/* ---------- PDF generato nella pagina ----------
   Ogni pagina contiene un'immagine JPEG ad alta risoluzione del diagramma. */
const PDF_SIZES = { A4: [595.28, 841.89], A3: [841.89, 1190.55], A5: [419.53, 595.28], Letter: [612, 792] };
async function svgToCanvas(svg, w, h, scale) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('immagine non valida')); img.src = url; });
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
function cropCanvas(src, y, h) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, 0, Math.round(y), src.width, c.height, 0, 0, src.width, c.height);
  return c;
}
const jpegBytes = c => new Promise(res => c.toBlob(async b => res(new Uint8Array(await b.arrayBuffer())), 'image/jpeg', 0.92));
async function webPdf(r, { page, landscape, marginMm, appendix, name }) {
  const m = Math.max(0, marginMm || 0) * 72 / 25.4;
  if (appendix && page === 'auto') { page = 'A4'; landscape = true; }
  let pw, ph;
  if (page === 'auto') { pw = r.width * 0.75 + 2 * m; ph = r.height * 0.75 + 2 * m; }
  else { [pw, ph] = PDF_SIZES[page] || PDF_SIZES.A4; if (landscape) [pw, ph] = [ph, pw]; }
  const cw = pw - 2 * m, ch = ph - 2 * m;
  toast('Creazione del PDF…', [], 2500);
  const pages = [];
  // pagina del diagramma
  const scale = clamp(6000 / Math.max(r.width, r.height), 1, 3);
  const cv = await svgToCanvas(r.svg, r.width, r.height, scale);
  const k = Math.min(cw / r.width, ch / r.height), dw = r.width * k, dh = r.height * k;
  pages.push({ pw, ph, img: cv, x: (pw - dw) / 2, y: (ph - dh) / 2, w: dw, h: dh });
  // riepilogo allegato: tabella, Gantt, risorse (su più pagine se servono)
  if (appendix && typeof viewSVG === 'function') {
    for (const tab of ['table', 'gantt', 'res']) {
      const v = viewSVG(tab);
      if (!v) continue;
      const s = 2, c = await svgToCanvas(v.svg, v.w, v.h, s);
      const kk = Math.min(cw / v.w, 1.2);
      const slice = ch / kk;
      for (let y0 = 0; y0 < v.h - 1; y0 += slice) {
        const hh = Math.min(slice, v.h - y0);
        pages.push({ pw, ph, img: cropCanvas(c, y0 * s, hh * s), x: m, y: m, w: v.w * kk, h: hh * kk });
      }
    }
  }
  const blob = await buildPdf(pages);
  return (await download(blob, (name || 'Diagramma') + '.pdf')) ? name : null;
}
async function buildPdf(pages) {
  const enc = new TextEncoder(), parts = [], offsets = [];
  let pos = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); pos += b.length; };
  put('%PDF-1.4\n'); put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const n = pages.length, total = 2 + n * 3;
  const obj = (id, body) => { offsets[id] = pos; put(`${id} 0 obj\n`); if (typeof body === 'string') put(body); else body(); put('\nendobj\n'); };
  const f = v => (Math.round(v * 100) / 100).toString();
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${n} /Kids [${pages.map((p, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  for (let i = 0; i < n; i++) {
    const p = pages[i], pid = 3 + i * 3, cid = pid + 1, iid = pid + 2;
    const bytes = await jpegBytes(p.img);
    const content = `q ${f(p.w)} 0 0 ${f(p.h)} ${f(p.x)} ${f(p.ph - p.y - p.h)} cm /Im0 Do Q`;
    obj(pid, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(p.pw)} ${f(p.ph)}] /Resources << /XObject << /Im0 ${iid} 0 R >> >> /Contents ${cid} 0 R >>`);
    obj(cid, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    obj(iid, () => { put(`<< /Type /XObject /Subtype /Image /Width ${p.img.width} /Height ${p.img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`); put(bytes); put('\nendstream'); });
  }
  const xref = pos;
  let x = `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= total; id++) x += String(offsets[id]).padStart(10, '0') + ' 00000 n \n';
  put(x + `trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
