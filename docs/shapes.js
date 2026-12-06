"use strict";
/* =====================================================================
   FORME
   ===================================================================== */
const P = (pts) => 'M' + pts.map(p => `${r2(p[0])} ${r2(p[1])}`).join(' L') + ' Z';
const inset = (w, h, fx, fy) => ({ x: w * fx, y: h * fy, w: w * (1 - 2 * fx), h: h * (1 - 2 * fy) });

const CATS = [
  { id: 'flow', name: 'Diagramma di flusso' },
  { id: 'base', name: 'Forme base' },
  { id: 'it', name: 'Rete e IT' },
  { id: 'uml', name: 'UML' },
  { id: 'bpmn', name: 'BPMN – Processi' },
  { id: 'swe', name: 'Ingegneria del software' },
  { id: 'plan', name: 'Pianificazione e Gantt' },
  { id: 'biz', name: 'Processi aziendali' },
  { id: 'other', name: 'Altro' }
];

const C = {
  white: { fill: '#ffffff', stroke: '#334155', fontColor: '#1e293b' },
  blue: { fill: '#dbeafe', stroke: '#2563eb', fontColor: '#1e3a8a' },
  green: { fill: '#dcfce7', stroke: '#16a34a', fontColor: '#14532d' },
  amber: { fill: '#fef3c7', stroke: '#d97706', fontColor: '#78350f' },
  purple: { fill: '#f3e8ff', stroke: '#9333ea', fontColor: '#581c87' },
  cyan: { fill: '#cffafe', stroke: '#0891b2', fontColor: '#164e63' },
  sky: { fill: '#e0f2fe', stroke: '#0284c7', fontColor: '#0c4a6e' },
  red: { fill: '#fee2e2', stroke: '#dc2626', fontColor: '#7f1d1d' }
};

const SHAPES = {
  /* ---- Diagramma di flusso ---- */
  terminal: { cat: 'flow', name: 'Inizio / Fine', w: 140, h: 56, text: 'Inizio', ...C.green,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="${h / 2}" ${a}/>` },
  process: { cat: 'flow', name: 'Processo', w: 150, h: 70, text: 'Processo', ...C.blue,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="4" ${a}/>` },
  decision: { cat: 'flow', name: 'Decisione', w: 150, h: 100, text: 'Condizione?', ...C.amber,
    draw: (w, h, a) => `<path d="${P([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]])}" ${a}/>`,
    tb: (w, h) => inset(w, h, 0.2, 0.22) },
  io: { cat: 'flow', name: 'Input / Output', w: 160, h: 70, text: 'Dati', ...C.purple,
    draw: (w, h, a) => { const s = Math.min(w * 0.25, h * 0.35); return `<path d="${P([[s, 0], [w, 0], [w - s, h], [0, h]])}" ${a}/>`; },
    tb: (w, h) => { const s = Math.min(w * 0.25, h * 0.35); return { x: s, y: 4, w: w - 2 * s, h: h - 8 }; } },
  document: { cat: 'flow', name: 'Documento', w: 150, h: 80, text: 'Documento', ...C.sky,
    draw: (w, h, a) => `<path d="M0 0 H${w} V${r2(h * 0.82)} Q${r2(w * 0.75)} ${r2(h * 0.62)} ${r2(w / 2)} ${r2(h * 0.82)} T0 ${r2(h * 0.82)} Z" ${a}/>`,
    tb: (w, h) => ({ x: 8, y: 4, w: w - 16, h: h * 0.74 - 4 }) },
  multidoc: { cat: 'flow', name: 'Più documenti', w: 150, h: 86, text: 'Documenti', ...C.sky,
    draw: (w, h, a) => {
      const o = 8, W = w - 2 * o, H = h - 2 * o;
      const doc = (dx, dy) => `<path d="M${dx} ${dy} H${dx + W} V${r2(dy + H * 0.82)} Q${r2(dx + W * 0.75)} ${r2(dy + H * 0.62)} ${r2(dx + W / 2)} ${r2(dy + H * 0.82)} T${dx} ${r2(dy + H * 0.82)} Z" ${a}/>`;
      return doc(2 * o, 0) + doc(o, o) + doc(0, 2 * o);
    },
    tb: (w, h) => ({ x: 8, y: 20, w: w - 32, h: (h - 16) * 0.74 - 4 }) },
  database: { cat: 'flow', name: 'Database', w: 110, h: 90, text: 'Database', ...C.cyan,
    draw: (w, h, a) => {
      const e = Math.min(h * 0.14, 16);
      return `<path d="M0 ${e} V${r2(h - e)} A${w / 2} ${e} 0 0 0 ${w} ${r2(h - e)} V${e}" ${a}/><ellipse cx="${w / 2}" cy="${e}" rx="${w / 2}" ry="${e}" ${a}/>`;
    },
    tb: (w, h) => { const e = Math.min(h * 0.14, 16); return { x: 6, y: 2 * e, w: w - 12, h: h - 3 * e }; } },
  predefined: { cat: 'flow', name: 'Sottoprocesso', w: 160, h: 70, text: 'Sottoprocesso', ...C.blue,
    draw: (w, h, a) => { const s = Math.min(14, w * 0.1); return `<rect width="${w}" height="${h}" ${a}/><path d="M${s} 0 V${h} M${w - s} 0 V${h}" ${a} fill="none"/>`; },
    tb: (w, h) => { const s = Math.min(14, w * 0.1); return { x: s + 4, y: 4, w: w - 2 * s - 8, h: h - 8 }; } },
  preparation: { cat: 'flow', name: 'Preparazione', w: 160, h: 70, text: 'Preparazione', ...C.white,
    draw: (w, h, a) => { const k = Math.min(w * 0.2, h * 0.5); return `<path d="${P([[k, 0], [w - k, 0], [w, h / 2], [w - k, h], [k, h], [0, h / 2]])}" ${a}/>`; },
    tb: (w, h) => { const k = Math.min(w * 0.2, h * 0.5); return { x: k * 0.7, y: 4, w: w - 1.4 * k, h: h - 8 }; } },
  manual: { cat: 'flow', name: 'Operazione manuale', w: 160, h: 70, text: 'Manuale', ...C.white,
    draw: (w, h, a) => { const s = Math.min(w * 0.18, h * 0.5); return `<path d="${P([[0, 0], [w, 0], [w - s, h], [s, h]])}" ${a}/>`; },
    tb: (w, h) => { const s = Math.min(w * 0.18, h * 0.5); return { x: s, y: 4, w: w - 2 * s, h: h - 8 }; } },
  manualInput: { cat: 'flow', name: 'Input manuale', w: 150, h: 70, text: 'Input', ...C.purple,
    draw: (w, h, a) => `<path d="${P([[0, h * 0.3], [w, 0], [w, h], [0, h]])}" ${a}/>`,
    tb: (w, h) => ({ x: 8, y: h * 0.25, w: w - 16, h: h * 0.72 }) },
  delay: { cat: 'flow', name: 'Attesa', w: 130, h: 70, text: 'Attesa', ...C.white,
    draw: (w, h, a) => { const r = Math.min(w / 2, h / 2); return `<path d="M0 0 H${w - r} A${r} ${h / 2} 0 0 1 ${w - r} ${h} H0 Z" ${a}/>`; },
    tb: (w, h) => ({ x: 6, y: 4, w: w * 0.82 - 6, h: h - 8 }) },
  connector: { cat: 'flow', name: 'Connettore', w: 50, h: 50, text: 'A', ...C.white,
    draw: (w, h, a) => `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" ${a}/>`,
    tb: (w, h) => inset(w, h, 0.12, 0.12) },
  offpage: { cat: 'flow', name: 'Rimando pagina', w: 80, h: 80, text: 'P.2', ...C.white,
    draw: (w, h, a) => `<path d="${P([[0, 0], [w, 0], [w, h * 0.65], [w / 2, h], [0, h * 0.65]])}" ${a}/>`,
    tb: (w, h) => ({ x: 4, y: 4, w: w - 8, h: h * 0.62 }) },

  /* ---- Forme base ---- */
  text: { cat: 'base', name: 'Testo', w: 160, h: 40, text: 'Testo', fill: 'none', stroke: 'none', fontColor: '#1e293b',
    draw: (w, h, a) => `<rect width="${w}" height="${h}" ${a}/>`, tb: (w, h) => ({ x: 4, y: 2, w: w - 8, h: h - 4 }) },
  rect: { cat: 'base', name: 'Rettangolo', w: 140, h: 80, text: '', ...C.white,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" ${a}/>` },
  rounded: { cat: 'base', name: 'Arrotondato', w: 140, h: 80, text: '', ...C.white,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="${Math.min(14, h / 4, w / 4)}" ${a}/>` },
  ellipse: { cat: 'base', name: 'Ellisse', w: 140, h: 80, text: '', ...C.white,
    draw: (w, h, a) => `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" ${a}/>`,
    tb: (w, h) => inset(w, h, 0.15, 0.15) },
  circle: { cat: 'base', name: 'Cerchio', w: 90, h: 90, text: '', ...C.white,
    draw: (w, h, a) => `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" ${a}/>`,
    tb: (w, h) => inset(w, h, 0.15, 0.15) },
  triangle: { cat: 'base', name: 'Triangolo', w: 110, h: 90, text: '', ...C.white,
    draw: (w, h, a) => `<path d="${P([[w / 2, 0], [w, h], [0, h]])}" ${a}/>`,
    tb: (w, h) => ({ x: w * 0.22, y: h * 0.42, w: w * 0.56, h: h * 0.54 }) },
  hexagon: { cat: 'base', name: 'Esagono', w: 120, h: 100, text: '', ...C.white,
    draw: (w, h, a) => { const k = w * 0.25; return `<path d="${P([[k, 0], [w - k, 0], [w, h / 2], [w - k, h], [k, h], [0, h / 2]])}" ${a}/>`; },
    tb: (w, h) => inset(w, h, 0.18, 0.1) },
  star: { cat: 'base', name: 'Stella', w: 100, h: 95, text: '', ...C.amber,
    draw: (w, h, a) => {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.4 : 1;
        pts.push([w / 2 + Math.cos(ang) * w / 2 * rr, h * 0.53 + Math.sin(ang) * h * 0.53 * rr]);
      }
      return `<path d="${P(pts)}" ${a}/>`;
    },
    tb: (w, h) => inset(w, h, 0.3, 0.32) },
  arrowShape: { cat: 'base', name: 'Freccia', w: 140, h: 70, text: '', ...C.blue,
    draw: (w, h, a) => { const t = Math.min(w * 0.35, h * 0.8); return `<path d="${P([[0, h * 0.25], [w - t, h * 0.25], [w - t, 0], [w, h / 2], [w - t, h], [w - t, h * 0.75], [0, h * 0.75]])}" ${a}/>`; },
    tb: (w, h) => ({ x: 6, y: h * 0.25, w: w * 0.7, h: h * 0.5 }) },

  /* ---- Altro ---- */
  note: { cat: 'other', name: 'Nota', w: 150, h: 100, text: 'Nota', fill: '#fff4b8', stroke: '#d4b02c', fontColor: '#5b4a0b',
    draw: (w, h, a) => { const f = Math.min(18, w * 0.2, h * 0.2); return `<path d="${P([[0, 0], [w - f, 0], [w, f], [w, h], [0, h]])}" ${a}/><path d="M${w - f} 0 V${f} H${w}" ${a} fill="none"/>`; },
    tb: (w, h) => ({ x: 10, y: 8, w: w - 24, h: h - 16 }) },
  container: { cat: 'other', name: 'Contenitore', container: true, w: 320, h: 220, text: 'Gruppo', fill: '#f8fafc', stroke: '#94a3b8', fontColor: '#334155', dashed: true, bold: true, vAlign: 'top', align: 'left',
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="8" ${a}/>`,
    tb: (w, h) => ({ x: 12, y: 8, w: w - 24, h: Math.min(28, h - 16) }) },
  lane: { cat: 'bpmn', name: 'Pool / Corsia', container: true, w: 480, h: 160, text: 'Corsia', fill: '#ffffff', stroke: '#94a3b8', fontColor: '#334155', bold: true,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" ${a}/><path d="M36 0 V${h}" ${a} fill="none"/>`,
    tb: (w, h) => ({ x: 0, y: 0, w: 36, h: h }), vertical: true },
  actor: { cat: 'uml', name: 'Attore', labelBelow: true, w: 40, h: 72, text: 'Attore', fill: '#ffffff', stroke: '#334155', fontColor: '#1e293b',
    draw: (w, h, a) => {
      const r = Math.min(w, h) * 0.22, cx = w / 2;
      return `<circle cx="${cx}" cy="${r2(r + 1)}" r="${r2(r)}" ${a}/><path d="M${cx} ${r2(2 * r + 1)} V${r2(h * 0.66)} M0 ${r2(h * 0.4)} H${w} M${cx} ${r2(h * 0.66)} L0 ${h} M${cx} ${r2(h * 0.66)} L${w} ${h}" ${a} fill="none"/>`;
    },
    tb: (w, h) => ({ x: -50, y: h + 4, w: w + 100, h: 18 }), vAlign: 'top' },
  cloud: { cat: 'other', name: 'Nuvola', w: 160, h: 100, text: '', ...C.sky,
    draw: (w, h, a) => {
      const X = v => r2(v * w), Y = v => r2(v * h);
      return `<path d="M${X(0.25)} ${Y(0.85)} C${X(0.04)} ${Y(0.85)} ${X(0)} ${Y(0.52)} ${X(0.2)} ${Y(0.47)} C${X(0.14)} ${Y(0.18)} ${X(0.45)} ${Y(0.06)} ${X(0.53)} ${Y(0.27)} C${X(0.62)} ${Y(0.02)} ${X(0.92)} ${Y(0.1)} ${X(0.84)} ${Y(0.4)} C${X(1.02)} ${Y(0.44)} ${X(1.01)} ${Y(0.85)} ${X(0.78)} ${Y(0.85)} Z" ${a}/>`;
    },
    tb: (w, h) => inset(w, h, 0.18, 0.3) },
  callout: { cat: 'other', name: 'Fumetto', w: 160, h: 100, text: 'Commento', ...C.white,
    draw: (w, h, a) => { const b = h * 0.75; return `<path d="${P([[0, 0], [w, 0], [w, b], [w * 0.42, b], [w * 0.22, h], [w * 0.26, b], [0, b]])}" ${a}/>`; },
    tb: (w, h) => ({ x: 8, y: 4, w: w - 16, h: h * 0.75 - 8 }) }
};

/* =====================================================================
   NUOVE LIBRERIE
   ===================================================================== */
const U = (w, h) => [v => r2(v * w), v => r2(v * h)];
const nf = a => a.replace(/fill="[^"]*"/, 'fill="none"');
const wf = a => a.replace(/fill="[^"]*"/, 'fill="#ffffff"');
const thin = a => a.replace(/stroke-width="[^"]*"/, 'stroke-width="1"');
const sc = n => (n && n.stroke && n.stroke !== 'none') ? n.stroke : '#334155';
const solid = (a, n) => a.replace(/fill="[^"]*"/, `fill="${sc(n)}"`);
const LB = (w, h) => ({ x: -60, y: h + 4, w: w + 120, h: 18 });
const IT = { fill: '#e8f0fe', stroke: '#1e3a8a', fontColor: '#1e293b', labelBelow: true, vAlign: 'top', tb: LB };
const diamondPath = (w, h) => P([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]);
const circ = (w, h, a, k = 0) => `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${r2(w / 2 - k)}" ry="${r2(h / 2 - k)}" ${a}/>`;
const userGlyph = (x, y, s, a) => `<circle cx="${r2(x + s / 2)}" cy="${r2(y + s * 0.3)}" r="${r2(s * 0.22)}" ${a}/><path d="M${r2(x + s * 0.12)} ${r2(y + s)} C${r2(x + s * 0.12)} ${r2(y + s * 0.6)} ${r2(x + s * 0.88)} ${r2(y + s * 0.6)} ${r2(x + s * 0.88)} ${r2(y + s)} Z" ${a}/>`;
const COMP = { compartments: true, align: 'left', vAlign: 'top' };

Object.assign(SHAPES, {
  /* ---------- Rete e IT ---------- */
  computer: { cat: 'it', name: 'Computer', w: 64, h: 56, text: 'PC', ...IT,
    draw: (w, h, a) => { const [X, Y] = U(w, h); return `<rect width="${w}" height="${Y(0.7)}" rx="${X(0.06)}" ${a}/><rect x="${X(0.08)}" y="${Y(0.08)}" width="${X(0.84)}" height="${Y(0.52)}" rx="2" ${wf(thin(a))}/><path d="M${X(0.42)} ${Y(0.7)} L${X(0.38)} ${Y(0.88)} H${X(0.62)} L${X(0.58)} ${Y(0.7)} Z" ${a}/><rect x="${X(0.24)}" y="${Y(0.88)}" width="${X(0.52)}" height="${Y(0.12)}" rx="2" ${a}/>`; } },
  laptop: { cat: 'it', name: 'Portatile', w: 70, h: 50, text: 'Portatile', ...IT,
    draw: (w, h, a) => { const [X, Y] = U(w, h); return `<rect x="${X(0.1)}" width="${X(0.8)}" height="${Y(0.76)}" rx="${X(0.05)}" ${a}/><rect x="${X(0.16)}" y="${Y(0.1)}" width="${X(0.68)}" height="${Y(0.56)}" rx="2" ${wf(thin(a))}/><path d="M0 ${Y(0.8)} H${w} L${X(0.94)} ${h} H${X(0.06)} Z" ${a}/>`; } },
  server: { cat: 'it', name: 'Server', w: 60, h: 70, text: 'Server', ...IT,
    draw: (w, h, a, n) => { const [X] = U(w, h); let s = ''; const u = h / 3; for (let i = 0; i < 3; i++) { const y = r2(i * u + 1); s += `<rect y="${y}" width="${w}" height="${r2(u - 3)}" rx="3" ${a}/><circle cx="${X(0.14)}" cy="${r2(y + (u - 3) / 2)}" r="2.6" fill="#22c55e"/><path d="M${X(0.32)} ${r2(y + (u - 3) / 2)} H${X(0.86)}" ${nf(a)} stroke-linecap="round"/>`; } return s; } },
  printer: { cat: 'it', name: 'Stampante', w: 66, h: 58, text: 'Stampante', ...IT,
    draw: (w, h, a) => { const [X, Y] = U(w, h); return `<rect x="${X(0.22)}" width="${X(0.56)}" height="${Y(0.34)}" ${wf(thin(a))}/><rect y="${Y(0.24)}" width="${w}" height="${Y(0.46)}" rx="${X(0.08)}" ${a}/><path d="M${X(0.14)} ${Y(0.58)} H${X(0.86)}" ${nf(a)}/><path d="M${X(0.22)} ${Y(0.6)} V${h} H${X(0.78)} V${Y(0.6)}" ${wf(thin(a))}/><path d="M${X(0.32)} ${Y(0.76)} H${X(0.68)} M${X(0.32)} ${Y(0.87)} H${X(0.6)}" ${nf(thin(a))}/><circle cx="${X(0.86)}" cy="${Y(0.38)}" r="2.6" fill="#22c55e"/>`; } },
  router: { cat: 'it', name: 'Router', w: 70, h: 50, text: 'Router', ...IT,
    draw: (w, h, a) => { const [X, Y] = U(w, h); let leds = ''; for (let i = 0; i < 4; i++) leds += `<circle cx="${X(0.2 + i * 0.12)}" cy="${Y(0.72)}" r="2.2" fill="#22c55e"/>`; return `<path d="M${X(0.22)} ${Y(0.45)} L${X(0.14)} ${Y(0.02)} M${X(0.78)} ${Y(0.45)} L${X(0.86)} ${Y(0.02)}" ${nf(a)} stroke-linecap="round" stroke-width="2.5"/><rect y="${Y(0.45)}" width="${w}" height="${Y(0.55)}" rx="${X(0.08)}" ${a}/>${leds}`; } },
  switch: { cat: 'it', name: 'Switch', w: 80, h: 40, text: 'Switch', ...IT,
    draw: (w, h, a) => { const [X, Y] = U(w, h); let p = ''; for (let i = 0; i < 6; i++) p += `<rect x="${X(0.1 + i * 0.135)}" y="${Y(0.5)}" width="${X(0.09)}" height="${Y(0.24)}" rx="1" ${wf(thin(a))}/><circle cx="${X(0.145 + i * 0.135)}" cy="${Y(0.32)}" r="1.8" fill="#22c55e"/>`; return `<rect y="${Y(0.1)}" width="${w}" height="${Y(0.8)}" rx="4" ${a}/>${p}`; } },
  firewall: { cat: 'it', name: 'Firewall', w: 64, h: 54, text: 'Firewall', ...IT, fill: '#fee2e2', stroke: '#b91c1c',
    draw: (w, h, a) => { const r = h / 4; let s = `<rect width="${w}" height="${h}" rx="3" ${a}/><path d="`; for (let i = 1; i < 4; i++) s += `M0 ${r2(i * r)} H${w} `; for (let i = 0; i < 4; i++) { const off = i % 2 ? w / 4 : w / 2; for (let x = off; x < w; x += w / 2) s += `M${r2(x)} ${r2(i * r)} V${r2((i + 1) * r)} `; } return s + `" ${nf(thin(a))}/>`; } },
  smartphone: { cat: 'it', name: 'Smartphone', w: 36, h: 60, text: 'Smartphone', ...IT,
    draw: (w, h, a) => { const [X, Y] = U(w, h); return `<rect width="${w}" height="${h}" rx="${X(0.18)}" ${a}/><rect x="${X(0.12)}" y="${Y(0.1)}" width="${X(0.76)}" height="${Y(0.74)}" rx="2" ${wf(thin(a))}/><circle cx="${X(0.5)}" cy="${Y(0.92)}" r="2.5" ${wf(thin(a))}/>`; } },
  tablet: { cat: 'it', name: 'Tablet', w: 56, h: 66, text: 'Tablet', ...IT,
    draw: (w, h, a) => { const [X, Y] = U(w, h); return `<rect width="${w}" height="${h}" rx="${X(0.12)}" ${a}/><rect x="${X(0.1)}" y="${Y(0.08)}" width="${X(0.8)}" height="${Y(0.8)}" rx="2" ${wf(thin(a))}/><circle cx="${X(0.5)}" cy="${Y(0.94)}" r="2" ${wf(thin(a))}/>`; } },
  user: { cat: 'it', name: 'Utente', w: 50, h: 54, text: 'Utente', ...IT,
    draw: (w, h, a) => { const [X, Y] = U(w, h); return `<circle cx="${X(0.5)}" cy="${Y(0.27)}" r="${r2(Math.min(w, h) * 0.24)}" ${a}/><path d="M${X(0.06)} ${h} C${X(0.06)} ${Y(0.6)} ${X(0.28)} ${Y(0.56)} ${X(0.5)} ${Y(0.56)} C${X(0.72)} ${Y(0.56)} ${X(0.94)} ${Y(0.6)} ${X(0.94)} ${h} Z" ${a}/>`; } },
  users: { cat: 'it', name: 'Gruppo utenti', w: 70, h: 54, text: 'Utenti', ...IT,
    draw: (w, h, a) => { const s1 = h * 0.85; return userGlyph(w - s1 - 2, 0, s1 * 0.9, a) + userGlyph(0, h - s1, s1, a); } },
  wifi: { cat: 'it', name: 'Access point Wi-Fi', w: 60, h: 50, text: 'Wi-Fi', ...IT,
    draw: (w, h, a, n) => { const cx = w / 2, cy = h * 0.86; let s = `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(Math.min(w, h) * 0.07)}" ${solid(a, n)}/>`; for (const f of [0.28, 0.52, 0.76]) { const R = Math.min(w * 0.5, h * 0.9) * f / 0.76 * 0.95; const c = Math.cos(Math.PI / 4) * R; s += `<path d="M${r2(cx - c)} ${r2(cy - c)} A${r2(R)} ${r2(R)} 0 0 1 ${r2(cx + c)} ${r2(cy - c)}" ${nf(a)} stroke-width="3" stroke-linecap="round"/>`; } return s; } },
  nas: { cat: 'it', name: 'Archiviazione / NAS', w: 60, h: 64, text: 'NAS', ...IT,
    draw: (w, h, a) => { const [X, Y] = U(w, h); let s = `<rect width="${w}" height="${h}" rx="5" ${a}/>`; for (let i = 0; i < 3; i++) { const y = Y(0.12 + i * 0.27); s += `<rect x="${X(0.12)}" y="${y}" width="${X(0.76)}" height="${Y(0.18)}" rx="2" ${wf(thin(a))}/><circle cx="${X(0.78)}" cy="${r2(y + h * 0.09)}" r="2" fill="#22c55e"/>`; } return s; } },
  internet: { cat: 'it', name: 'Internet', w: 60, h: 60, text: 'Internet', ...IT,
    draw: (w, h, a) => { const R = Math.min(w, h) / 2, cx = w / 2, cy = h / 2, c = R * 0.94; return `<circle cx="${cx}" cy="${cy}" r="${R}" ${a}/><ellipse cx="${cx}" cy="${cy}" rx="${r2(R * 0.42)}" ry="${R}" ${nf(thin(a))}/><path d="M${cx} ${cy - R} V${cy + R} M${cx - R} ${cy} H${cx + R} M${r2(cx - c)} ${r2(cy - R / 3)} H${r2(cx + c)} M${r2(cx - c)} ${r2(cy + R / 3)} H${r2(cx + c)}" ${nf(thin(a))}/>`; } },
  appWindow: { cat: 'it', name: 'Applicazione', w: 150, h: 100, text: 'Applicazione', fill: '#ffffff', stroke: '#1e3a8a', fontColor: '#1e293b',
    draw: (w, h, a, n) => `<rect width="${w}" height="${h}" rx="6" ${a}/><path d="M0 22 H${w}" ${nf(a)}/>` + [0, 1, 2].map(i => `<circle cx="${12 + i * 11}" cy="11" r="3.5" fill="${['#ef4444', '#f59e0b', '#22c55e'][i]}"/>`).join(''),
    tb: (w, h) => ({ x: 8, y: 26, w: w - 16, h: h - 30 }) },
  webBrowser: { cat: 'it', name: 'Browser / Sito web', w: 160, h: 110, text: 'Sito web', fill: '#ffffff', stroke: '#1e3a8a', fontColor: '#1e293b',
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="6" ${a}/><path d="M0 26 H${w}" ${nf(a)}/><rect x="30" y="7" width="${w - 40}" height="12" rx="6" ${wf(thin(a))}/><circle cx="14" cy="13" r="5" ${nf(thin(a))}/>`,
    tb: (w, h) => ({ x: 8, y: 30, w: w - 16, h: h - 34 }) },

  /* ---------- UML ---------- */
  umlClass: { cat: 'uml', name: 'Classe', w: 190, h: 120, text: 'NomeClasse\n--\n- id: int\n- nome: String\n--\n+ salva(): void', fill: '#ffffff', stroke: '#334155', fontColor: '#1e293b', ...COMP,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="3" ${a}/>` },
  umlInterface: { cat: 'uml', name: 'Interfaccia', w: 190, h: 90, text: '«interface»\nNomeInterfaccia\n--\n+ metodo(): void', fill: '#f8fafc', stroke: '#334155', fontColor: '#1e293b', ...COMP,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="3" ${a}/>` },
  useCase: { cat: 'uml', name: "Caso d'uso", w: 160, h: 70, text: "Caso d'uso", ...C.white,
    draw: (w, h, a) => circ(w, h, a), tb: (w, h) => inset(w, h, 0.14, 0.14) },
  umlPackage: { cat: 'uml', name: 'Package', w: 200, h: 130, text: 'package', fill: '#ffffff', stroke: '#334155', fontColor: '#1e293b', bold: true,
    draw: (w, h, a) => { const tw = Math.min(w * 0.45, 120); return `<rect y="22" width="${w}" height="${h - 22}" ${a}/><path d="M0 22 V0 H${tw} V22" ${a}/>`; },
    tb: (w) => ({ x: 6, y: 1, w: Math.min(w * 0.45, 120) - 12, h: 20 }) },
  umlComponent: { cat: 'uml', name: 'Componente', w: 170, h: 70, text: '«component»\nComponente', fill: '#ffffff', stroke: '#334155', fontColor: '#1e293b',
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="2" ${a}/><rect x="${w - 26}" y="8" width="16" height="20" ${wf(thin(a))}/><rect x="${w - 30}" y="11" width="8" height="5" ${wf(thin(a))}/><rect x="${w - 30}" y="20" width="8" height="5" ${wf(thin(a))}/>`,
    tb: (w, h) => ({ x: 8, y: 4, w: w - 44, h: h - 8 }) },
  umlNode: { cat: 'uml', name: 'Nodo (deployment)', w: 170, h: 100, text: '«device»\nNodo', fill: '#f1f5f9', stroke: '#334155', fontColor: '#1e293b',
    draw: (w, h, a) => { const d = 14; return `<path d="M0 ${d} L${d} 0 H${w} L${w - d} ${d} Z" ${a}/><path d="M${w - d} ${d} L${w} 0 V${h - d} L${w - d} ${h} Z" ${a}/><rect y="${d}" width="${w - d}" height="${h - d}" ${a}/>`; },
    tb: (w, h) => ({ x: 8, y: 18, w: w - 30, h: h - 22 }) },
  umlState: { cat: 'uml', name: 'Stato / Attività', w: 150, h: 60, text: 'Stato', ...C.white,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="${Math.min(18, h / 2)}" ${a}/>` },
  umlInitial: { cat: 'uml', name: 'Stato iniziale', w: 30, h: 30, text: '', fill: '#1e293b', stroke: '#1e293b', minW: 10, minH: 10,
    draw: (w, h, a, n) => circ(w, h, solid(a, n)), tb: LB, labelBelow: true, vAlign: 'top' },
  umlFinal: { cat: 'uml', name: 'Stato finale', w: 32, h: 32, text: '', fill: '#ffffff', stroke: '#1e293b', minW: 12, minH: 12,
    draw: (w, h, a, n) => circ(w, h, a) + circ(w, h, solid(thin(a), n), Math.min(w, h) * 0.2), tb: LB, labelBelow: true, vAlign: 'top' },
  umlBar: { cat: 'uml', name: 'Fork / Join', w: 160, h: 8, text: '', fill: '#1e293b', stroke: '#1e293b', minW: 4, minH: 4,
    draw: (w, h, a, n) => `<rect width="${w}" height="${h}" rx="2" ${solid(a, n)}/>`, tb: (w, h) => ({ x: 0, y: h + 4, w, h: 18 }), labelBelow: true, vAlign: 'top' },
  umlLifeline: { cat: 'uml', name: 'Linea di vita', w: 130, h: 320, text: ':Oggetto', fill: '#ffffff', stroke: '#334155', fontColor: '#1e293b',
    draw: (w, h, a) => `<rect width="${w}" height="40" rx="3" ${a}/><path d="M${w / 2} 40 V${h}" ${nf(a)} stroke-dasharray="6 5"/>`,
    tb: (w) => ({ x: 6, y: 2, w: w - 12, h: 36 }) },
  umlActivation: { cat: 'uml', name: 'Attivazione', w: 14, h: 90, text: '', fill: '#ffffff', stroke: '#334155', minW: 6,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" ${a}/>`, tb: (w, h) => ({ x: w + 4, y: 0, w: 100, h: 18 }), align: 'left', vAlign: 'top' },

  /* ---------- BPMN ---------- */
  bpmnStart: { cat: 'bpmn', name: 'Evento di inizio', w: 40, h: 40, text: 'Inizio', fill: '#dcfce7', stroke: '#16a34a', strokeWidth: 2, labelBelow: true, vAlign: 'top', tb: LB,
    draw: (w, h, a) => circ(w, h, a) },
  bpmnIntermediate: { cat: 'bpmn', name: 'Evento intermedio', w: 40, h: 40, text: '', fill: '#fef3c7', stroke: '#d97706', labelBelow: true, vAlign: 'top', tb: LB,
    draw: (w, h, a) => circ(w, h, a) + circ(w, h, nf(a), 4) },
  bpmnTimer: { cat: 'bpmn', name: 'Evento timer', w: 40, h: 40, text: 'Attesa', fill: '#fef3c7', stroke: '#d97706', labelBelow: true, vAlign: 'top', tb: LB,
    draw: (w, h, a) => { const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 8; return circ(w, h, a) + circ(w, h, nf(a), 3) + `<circle cx="${cx}" cy="${cy}" r="${r2(r)}" ${wf(thin(a))}/><path d="M${cx} ${cy} V${r2(cy - r * 0.75)} M${cx} ${cy} L${r2(cx + r * 0.55)} ${r2(cy + r * 0.2)}" ${nf(thin(a))} stroke-linecap="round"/>`; } },
  bpmnMessage: { cat: 'bpmn', name: 'Evento messaggio', w: 40, h: 40, text: 'Messaggio', fill: '#e0f2fe', stroke: '#0284c7', labelBelow: true, vAlign: 'top', tb: LB,
    draw: (w, h, a) => { const ew = w * 0.5, eh = h * 0.34, x = (w - ew) / 2, y = (h - eh) / 2; return circ(w, h, a) + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(ew)}" height="${r2(eh)}" ${wf(thin(a))}/><path d="M${r2(x)} ${r2(y)} L${r2(w / 2)} ${r2(y + eh * 0.55)} L${r2(x + ew)} ${r2(y)}" ${nf(thin(a))}/>`; } },
  bpmnEnd: { cat: 'bpmn', name: 'Evento di fine', w: 40, h: 40, text: 'Fine', fill: '#fee2e2', stroke: '#dc2626', strokeWidth: 4, labelBelow: true, vAlign: 'top', tb: LB,
    draw: (w, h, a) => circ(w, h, a, 1) },
  bpmnTask: { cat: 'bpmn', name: 'Attività', w: 150, h: 76, text: 'Attività', fill: '#ffffff', stroke: '#2563eb', fontColor: '#1e293b',
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="10" ${a}/>` },
  bpmnUserTask: { cat: 'bpmn', name: 'Attività utente', w: 150, h: 76, text: 'Attività utente', fill: '#ffffff', stroke: '#2563eb', fontColor: '#1e293b',
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="10" ${a}/>` + userGlyph(8, 6, 16, wf(thin(a))),
    tb: (w, h) => ({ x: 8, y: 18, w: w - 16, h: h - 22 }) },
  bpmnServiceTask: { cat: 'bpmn', name: 'Attività automatica', w: 150, h: 76, text: 'Attività automatica', fill: '#ffffff', stroke: '#2563eb', fontColor: '#1e293b',
    draw: (w, h, a) => { let t = ''; for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4; t += `M${r2(16 + Math.cos(an) * 5)} ${r2(14 + Math.sin(an) * 5)} L${r2(16 + Math.cos(an) * 9)} ${r2(14 + Math.sin(an) * 9)} `; } return `<rect width="${w}" height="${h}" rx="10" ${a}/><path d="${t}" ${nf(a)} stroke-width="2.5" stroke-linecap="round"/><circle cx="16" cy="14" r="5.5" ${wf(thin(a))}/>`; },
    tb: (w, h) => ({ x: 8, y: 18, w: w - 16, h: h - 22 }) },
  bpmnSubprocess: { cat: 'bpmn', name: 'Sottoprocesso', w: 160, h: 80, text: 'Sottoprocesso', fill: '#ffffff', stroke: '#2563eb', fontColor: '#1e293b',
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="10" ${a}/><rect x="${w / 2 - 7}" y="${h - 17}" width="14" height="14" ${wf(thin(a))}/><path d="M${w / 2 - 4} ${h - 10} H${w / 2 + 4} M${w / 2} ${h - 14} V${h - 6}" ${nf(thin(a))}/>`,
    tb: (w, h) => ({ x: 8, y: 4, w: w - 16, h: h - 22 }) },
  bpmnGatewayX: { cat: 'bpmn', name: 'Gateway esclusivo', w: 50, h: 50, text: '', fill: '#fef9c3', stroke: '#ca8a04', labelBelow: true, vAlign: 'top', tb: LB,
    draw: (w, h, a) => `<path d="${diamondPath(w, h)}" ${a}/><path d="M${r2(w * 0.35)} ${r2(h * 0.35)} L${r2(w * 0.65)} ${r2(h * 0.65)} M${r2(w * 0.65)} ${r2(h * 0.35)} L${r2(w * 0.35)} ${r2(h * 0.65)}" ${nf(a)} stroke-width="3" stroke-linecap="round"/>` },
  bpmnGatewayP: { cat: 'bpmn', name: 'Gateway parallelo', w: 50, h: 50, text: '', fill: '#fef9c3', stroke: '#ca8a04', labelBelow: true, vAlign: 'top', tb: LB,
    draw: (w, h, a) => `<path d="${diamondPath(w, h)}" ${a}/><path d="M${w / 2} ${r2(h * 0.28)} V${r2(h * 0.72)} M${r2(w * 0.28)} ${h / 2} H${r2(w * 0.72)}" ${nf(a)} stroke-width="3" stroke-linecap="round"/>` },
  bpmnGatewayO: { cat: 'bpmn', name: 'Gateway inclusivo', w: 50, h: 50, text: '', fill: '#fef9c3', stroke: '#ca8a04', labelBelow: true, vAlign: 'top', tb: LB,
    draw: (w, h, a) => `<path d="${diamondPath(w, h)}" ${a}/>` + circ(w, h, nf(a).replace(/stroke-width="[^"]*"/, 'stroke-width="2.5"'), Math.min(w, h) * 0.28) },
  bpmnData: { cat: 'bpmn', name: 'Oggetto dati', w: 38, h: 48, text: 'Dati', fill: '#ffffff', stroke: '#334155', labelBelow: true, vAlign: 'top', tb: LB,
    draw: (w, h, a) => { const f = Math.min(12, w * 0.3); return `<path d="${P([[0, 0], [w - f, 0], [w, f], [w, h], [0, h]])}" ${a}/><path d="M${w - f} 0 V${f} H${w}" ${nf(a)}/>`; } },
  bpmnDataStore: { cat: 'bpmn', name: 'Archivio dati', w: 54, h: 50, text: 'Archivio', fill: '#ffffff', stroke: '#334155', labelBelow: true, vAlign: 'top', tb: LB,
    draw: (w, h, a) => { const e = Math.min(h * 0.16, 9); return `<path d="M0 ${e} V${r2(h - e)} A${w / 2} ${e} 0 0 0 ${w} ${r2(h - e)} V${e}" ${a}/><ellipse cx="${w / 2}" cy="${e}" rx="${w / 2}" ry="${e}" ${a}/><path d="M0 ${r2(e * 2)} A${w / 2} ${e} 0 0 0 ${w} ${r2(e * 2)} M0 ${r2(e * 3)} A${w / 2} ${e} 0 0 0 ${w} ${r2(e * 3)}" ${nf(a)}/>`; } },

  /* ---------- Ingegneria del software ---------- */
  erEntity: { cat: 'swe', name: 'Entità (ER)', w: 180, h: 110, text: 'Cliente\n--\nPK id_cliente\nnome\nemail', fill: '#ffffff', stroke: '#2563eb', fontColor: '#1e293b', ...COMP,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="4" ${a}/>` },
  erRelation: { cat: 'swe', name: 'Relazione (ER)', w: 130, h: 70, text: 'Relazione', fill: '#ffffff', stroke: '#2563eb', fontColor: '#1e293b',
    draw: (w, h, a) => `<path d="${diamondPath(w, h)}" ${a}/>`, tb: (w, h) => inset(w, h, 0.2, 0.22) },
  erAttribute: { cat: 'swe', name: 'Attributo (ER)', w: 120, h: 46, text: 'attributo', fill: '#ffffff', stroke: '#64748b', fontColor: '#1e293b', fontSize: 13,
    draw: (w, h, a) => circ(w, h, a), tb: (w, h) => inset(w, h, 0.12, 0.12) },
  dfdProcess: { cat: 'swe', name: 'Processo (DFD)', w: 120, h: 120, text: '1.0\nProcesso', ...C.green,
    draw: (w, h, a) => circ(w, h, a), tb: (w, h) => inset(w, h, 0.15, 0.15) },
  dfdExternal: { cat: 'swe', name: 'Entità esterna (DFD)', w: 140, h: 70, text: 'Entità esterna', fill: '#f1f5f9', stroke: '#334155', fontColor: '#1e293b', strokeWidth: 2,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" ${a}/>` },
  dfdStore: { cat: 'swe', name: 'Archivio (DFD)', w: 180, h: 46, text: 'Archivio dati', fill: '#f8fafc', stroke: '#334155', fontColor: '#1e293b', align: 'left',
    draw: (w, h, a) => `<rect width="${w}" height="${h}" ${a.replace(/stroke="[^"]*"/, 'stroke="none"')}/><path d="M${w} 0 H0 V${h} H${w} M36 0 V${h}" ${nf(a)}/>`,
    tb: (w, h) => ({ x: 44, y: 2, w: w - 50, h: h - 4 }) },
  phase: { cat: 'swe', name: 'Fase', w: 170, h: 60, text: 'Analisi', ...C.blue,
    draw: (w, h, a) => { const k = Math.min(h * 0.4, w * 0.2); return `<path d="${P([[0, 0], [w - k, 0], [w, h / 2], [w - k, h], [0, h], [k, h / 2]])}" ${a}/>`; },
    tb: (w, h) => { const k = Math.min(h * 0.4, w * 0.2); return { x: k + 2, y: 4, w: w - 2 * k - 4, h: h - 8 }; } },
  milestone: { cat: 'swe', name: 'Milestone', w: 30, h: 30, text: 'Milestone', fill: '#f59e0b', stroke: '#b45309', labelBelow: true, vAlign: 'top', tb: LB, minW: 10, minH: 10,
    draw: (w, h, a) => `<path d="${diamondPath(w, h)}" ${a}/>` },
  requirement: { cat: 'swe', name: 'Requisito', w: 190, h: 90, text: 'REQ-001\n--\nIl sistema deve permettere…', fill: '#f5f3ff', stroke: '#7c3aed', fontColor: '#1e293b', ...COMP,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="6" ${a}/>` },
  userStory: { cat: 'swe', name: 'User story', w: 200, h: 100, text: 'US-01 · Login\n--\nCome utente voglio accedere\ncosì da vedere i miei ordini', fill: '#fffbeb', stroke: '#d97706', fontColor: '#1e293b', ...COMP,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="6" ${a}/>` },
  card: { cat: 'swe', name: 'Scheda attività', w: 190, h: 90, text: 'Titolo attività\n--\nDescrizione', fill: '#ffffff', stroke: '#0f766e', fontColor: '#1e293b', ...COMP,
    draw: (w, h, a, n) => `<rect width="${w}" height="${h}" rx="6" ${a}/><rect width="5" height="${h}" rx="2" fill="${sc(n)}"/>` },
  testCase: { cat: 'swe', name: 'Caso di test', w: 170, h: 70, text: 'TC-01 Verifica login', fill: '#ecfdf5', stroke: '#059669', fontColor: '#064e3b',
    draw: (w, h, a, n) => `<rect width="${w}" height="${h}" rx="6" ${a}/><circle cx="18" cy="${h / 2}" r="9" ${wf(thin(a))}/><path d="M13.5 ${h / 2} l3 3 l5.5 -6" fill="none" stroke="${sc(n)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
    tb: (w, h) => ({ x: 34, y: 4, w: w - 40, h: h - 8 }) }
});

/* Ordine di visualizzazione: le forme base restano dopo il flusso */

/* =====================================================================
   PIANIFICAZIONE E GANTT  ·  PROCESSI AZIENDALI
   ===================================================================== */
const isContainerType = t => !!(SHAPES[t] && SHAPES[t].container);
const progOf = n => {
  const d = (n && n.data) || {};
  let v = parseFloat(String(d.progress ?? '').replace(',', '.'));
  if (!isFinite(v)) v = d.status === 'done' ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round(v)));
};
const hasProg = n => n && n.data && n.data.progress !== undefined && n.data.progress !== '';
const txt = (x, y, t, size, color, anchor = 'middle', weight = 600) => `<text x="${r2(x)}" y="${r2(y)}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}" dominant-baseline="central">${esc(t)}</text>`;
const LA = (w) => ({ x: -60, y: -22, w: w + 120, h: 18 });
const ICON = { fill: '#ffffff', stroke: '#334155', fontColor: '#1e293b', labelBelow: true, vAlign: 'top', tb: LB };
const docIcon = (w, h, a) => { const f = Math.min(12, w * 0.3); return `<path d="${P([[0, 0], [w * 0.78 - f, 0], [w * 0.78, f], [w * 0.78, h], [0, h]])}" ${a}/><path d="M${r2(w * 0.12)} ${r2(h * 0.35)} H${r2(w * 0.6)} M${r2(w * 0.12)} ${r2(h * 0.5)} H${r2(w * 0.6)} M${r2(w * 0.12)} ${r2(h * 0.65)} H${r2(w * 0.45)}" ${nf(thin(a))}/>`; };

/* Testo su una sola riga (le barre non vanno mai a capo) */
const oneLineText = t => String(t || '').replace(/\s*\n\s*/g, ' ').trim();
function oneLine(x, y, t, n, anchor) {
  const fs = n.fontSize || 13;
  return `<text x="${r2(x)}" y="${r2(y)}" font-family="${FONT}" font-size="${fs}" font-weight="${n.bold ? 600 : 500}"${n.italic ? ' font-style="italic"' : ''}${n.underline ? ' text-decoration="underline"' : ''} fill="${esc(n.fontColor || '#1e293b')}" text-anchor="${anchor || 'start'}" dominant-baseline="central" xml:space="preserve">${esc(oneLineText(t))}</text>`;
}
/* Posizione dell'etichetta di una barra: dentro se ci sta, altrimenti a destra */
function barLabelLayout(w, h, n, withPct) {
  const fs = n.fontSize || 13, label = oneLineText(n.text);
  const tw = label ? textWidth(label, fontStr(fs, n.bold, n.italic)) : 0;
  const pct = withPct ? progOf(n) + '%' : '';
  const pw = pct ? textWidth(pct, fontStr(11, true, false)) + 10 : 0;
  const inside = !label || tw + 16 + pw <= w;
  const pctInside = pct && (inside ? true : pw + 6 <= w);
  const outW = inside ? 0 : tw + (pct && !pctInside ? pw + 6 : 0) + 10;
  return { label, tw, pct, pw, inside, pctInside, outW };
}
function barLabelSVG(w, h, n, withPct) {
  const L = barLabelLayout(w, h, n, withPct);
  let s = '';
  if (L.pct && L.pctInside) s += txt(w - 6, h / 2, L.pct, 11, sc(n), 'end');
  if (!L.label) return s;
  if (L.inside) return s + oneLine(8, h / 2, L.label, n, 'start');
  s += oneLine(w + 8, h / 2, L.label + (L.pct && !L.pctInside ? '  ' + L.pct : ''), { ...n, fontColor: n.fontColor === '#ffffff' ? '#1e293b' : n.fontColor }, 'start');
  return s;
}

Object.assign(SHAPES, {
  /* ---------- Pianificazione e Gantt ---------- */
  ganttBar: { cat: 'plan', name: 'Barra attività', w: 220, h: 30, text: 'Attività', fill: '#dbeafe', stroke: '#2563eb', fontColor: '#1e3a8a', align: 'left', fontSize: 13, minH: 12, minW: 6, noText: true, labelRight: true,
    draw: (w, h, a, n) => {
      const p = progOf(n), r = Math.min(6, h / 2, w / 2);
      let s = `<rect width="${w}" height="${h}" rx="${r2(r)}" ${a}/>`;
      if (p > 0) s += `<rect width="${r2(Math.max(Math.min(r * 2, w), w * p / 100))}" height="${h}" rx="${r2(r)}" fill="${sc(n)}" fill-opacity=".35"/>`;
      return s + barLabelSVG(w, h, n, hasProg(n) || p > 0);
    },
    tb: (w, h) => ({ x: 8, y: 1, w: Math.max(w - 16, 160), h: h - 2 }) },
  ganttSummary: { cat: 'plan', name: 'Attività di riepilogo', w: 360, h: 16, text: 'Fase di progetto', fill: '#1e293b', stroke: '#1e293b', fontColor: '#0f172a', bold: true, align: 'left', minH: 8, labelAbove: true, vAlign: 'bottom', noText: true,
    draw: (w, h, a, n) => `<path d="M0 0 H${w} V${h} L${r2(w - Math.min(10, w / 4))} ${r2(h * 0.55)} H${r2(Math.min(10, w / 4))} L0 ${h} Z" ${solid(a, n)}/>` + oneLine(0, -11, n.text, n, 'start'),
    tb: (w) => ({ x: 0, y: -22, w: Math.max(w, 200), h: 18 }) },
  timeline: { cat: 'plan', name: 'Linea temporale', w: 720, h: 44, text: 'Gen, Feb, Mar, Apr, Mag, Giu', fill: '#1e40af', stroke: '#1e40af', fontColor: '#334155', fontSize: 12, noText: true, minH: 20,
    draw: (w, h, a, n) => {
      const labels = String(n.text || '').split(/[,;|\n]/).map(t => t.trim()).filter(Boolean);
      const k = Math.max(1, labels.length), bh = Math.min(16, h * 0.4);
      let s = `<rect width="${w}" height="${bh}" rx="${r2(bh / 2)}" ${a}/>`;
      for (let i = 1; i < k; i++) s += `<path d="M${r2(i * w / k)} 2 V${r2(bh - 2)}" stroke="#ffffff" stroke-opacity=".7" stroke-width="1.5"/>`;
      for (let i = 0; i <= k; i++) s += `<path d="M${r2(i * w / k)} ${bh} V${r2(bh + 6)}" stroke="${sc(n)}" stroke-width="1.5"/>`;
      labels.forEach((t, i) => { s += txt((i + 0.5) * w / k, bh + 17, t, n.fontSize || 12, n.fontColor || '#334155', 'middle', 500); });
      return s;
    } },
  interval: { cat: 'plan', name: 'Intervallo / periodo', w: 240, h: 30, text: 'Periodo', fill: '#e0e7ff', stroke: '#4f46e5', fontColor: '#312e81', fontSize: 13, minH: 12, minW: 6, noText: true, labelRight: true,
    draw: (w, h, a, n) => `<rect width="${w}" height="${h}" rx="4" ${a}/><rect width="${Math.min(5, w / 2)}" height="${h}" rx="2" fill="${sc(n)}"/><rect x="${r2(w - Math.min(5, w / 2))}" width="${Math.min(5, w / 2)}" height="${h}" rx="2" fill="${sc(n)}"/>` + barLabelSVG(w, h, n, false),
    tb: (w, h) => ({ x: 8, y: 1, w: Math.max(w - 16, 160), h: h - 2 }) },
  timeMarker: { cat: 'plan', name: 'Marcatore data', w: 20, h: 220, text: 'Oggi', fill: '#dc2626', stroke: '#dc2626', fontColor: '#b91c1c', bold: true, minW: 10, labelAbove: true, vAlign: 'bottom',
    draw: (w, h, a, n) => `<path d="M${w / 2} 12 V${h}" stroke="${sc(n)}" stroke-width="2" stroke-dasharray="6 4"/><path d="${P([[0, 0], [w, 0], [w / 2, 12]])}" ${solid(a, n)}/>`,
    tb: LA },
  calendar: { cat: 'plan', name: 'Calendario', w: 54, h: 54, text: 'Scadenza', ...ICON, stroke: '#dc2626',
    draw: (w, h, a, n) => { let s = `<rect y="4" width="${w}" height="${h - 4}" rx="5" ${wf(a)}/><path d="M1 ${r2(h * 0.32)} V9 Q1 5 5 5 H${w - 5} Q${w - 1} 5 ${w - 1} 9 V${r2(h * 0.32)} Z" fill="${sc(n)}"/><path d="M${r2(w * 0.28)} 0 V10 M${r2(w * 0.72)} 0 V10" stroke="#334155" stroke-width="2.5" stroke-linecap="round"/>`; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) s += `<rect x="${r2(w * (0.12 + c * 0.2))}" y="${r2(h * (0.44 + r * 0.17))}" width="${r2(w * 0.12)}" height="${r2(h * 0.1)}" rx="1" fill="#cbd5e1"/>`; return s; } },
  clock: { cat: 'plan', name: 'Tempo / attesa', w: 50, h: 50, text: 'Tempo', ...ICON,
    draw: (w, h, a, n) => { const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 1; let s = `<circle cx="${cx}" cy="${cy}" r="${r}" ${a}/>`; for (let i = 0; i < 12; i++) { const an = i * Math.PI / 6; s += `<path d="M${r2(cx + Math.cos(an) * r * 0.78)} ${r2(cy + Math.sin(an) * r * 0.78)} L${r2(cx + Math.cos(an) * r * 0.9)} ${r2(cy + Math.sin(an) * r * 0.9)}" stroke="${sc(n)}" stroke-width="1.2"/>`; } return s + `<path d="M${cx} ${cy} V${r2(cy - r * 0.6)} M${cx} ${cy} L${r2(cx + r * 0.42)} ${r2(cy + r * 0.2)}" stroke="${sc(n)}" stroke-width="2.2" stroke-linecap="round"/>`; } },
  progressRing: { cat: 'plan', name: 'Indicatore avanzamento', w: 64, h: 64, text: 'Avanzamento', ...ICON, stroke: '#16a34a',
    draw: (w, h, a, n) => {
      const p = progOf(n), cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 5;
      let s = `<circle cx="${cx}" cy="${cy}" r="${r2(r)}" fill="${n.fill === 'none' ? 'none' : n.fill}" stroke="#e2e8f0" stroke-width="7"/>`;
      if (p >= 100) s += `<circle cx="${cx}" cy="${cy}" r="${r2(r)}" fill="none" stroke="${sc(n)}" stroke-width="7"/>`;
      else if (p > 0) { const an = -Math.PI / 2 + p / 100 * Math.PI * 2; s += `<path d="M${cx} ${r2(cy - r)} A${r2(r)} ${r2(r)} 0 ${p > 50 ? 1 : 0} 1 ${r2(cx + Math.cos(an) * r)} ${r2(cy + Math.sin(an) * r)}" fill="none" stroke="${sc(n)}" stroke-width="7" stroke-linecap="round"/>`; }
      return s + txt(cx, cy, p + '%', Math.max(9, Math.min(w, h) * 0.24), '#0f172a');
    } },
  trafficLight: { cat: 'plan', name: 'Semaforo stato', w: 30, h: 72, text: 'Stato', ...ICON,
    draw: (w, h, a, n) => {
      const st = n && n.data ? n.data.status : '';
      const on = { blocked: 0, doing: 1, review: 1, done: 2 }[st];
      const cols = ['#ef4444', '#facc15', '#22c55e'], r = Math.min(w * 0.32, h * 0.12);
      let s = `<rect width="${w}" height="${h}" rx="${r2(w * 0.3)}" fill="#1e293b" stroke="#0f172a" stroke-width="1"/>`;
      cols.forEach((c, i) => { s += `<circle cx="${w / 2}" cy="${r2(h * (0.2 + i * 0.3))}" r="${r2(r)}" fill="${on === i ? c : '#475569'}"${on === i ? ' stroke="#ffffff" stroke-width="1"' : ''}/>`; });
      return s;
    } },
  risk: { cat: 'plan', name: 'Rischio', w: 56, h: 50, text: 'Rischio', ...ICON, fill: '#fef3c7', stroke: '#d97706',
    draw: (w, h, a, n) => `<path d="${P([[w / 2, 0], [w, h], [0, h]])}" ${a}/>` + txt(w / 2, h * 0.66, '!', h * 0.45, sc(n), 'middle', 800) },
  kanbanColumn: { cat: 'plan', name: 'Colonna Kanban', container: true, w: 230, h: 420, text: 'Da fare', fill: '#f8fafc', stroke: '#64748b', fontColor: '#ffffff', bold: true, align: 'left',
    draw: (w, h, a, n) => `<rect width="${w}" height="${h}" rx="8" ${a}/><path d="M1 36 V8 Q1 1 8 1 H${w - 8} Q${w - 1} 1 ${w - 1} 8 V36 Z" fill="${sc(n)}"/>`,
    tb: (w) => ({ x: 12, y: 0, w: w - 24, h: 36 }) },
  phaseBand: { cat: 'plan', name: 'Fase (periodo)', container: true, w: 320, h: 260, text: 'Fase 1 – Analisi', fill: '#f5f7ff', stroke: '#6366f1', fontColor: '#312e81', bold: true, dashed: true, align: 'left', vAlign: 'top',
    draw: (w, h, a, n) => `<rect width="${w}" height="${h}" rx="6" ${a}/><path d="M1 30 V7 Q1 1 7 1 H${w - 7} Q${w - 1} 1 ${w - 1} 7 V30 Z" fill="${sc(n)}" fill-opacity=".14"/>`,
    tb: (w) => ({ x: 10, y: 6, w: w - 20, h: 20 }) },

  /* ---------- Processi aziendali (VSM, EPC, flusso di lavoro) ---------- */
  laneV: { cat: 'biz', name: 'Corsia verticale', container: true, w: 220, h: 480, text: 'Reparto', fill: '#ffffff', stroke: '#94a3b8', fontColor: '#1e293b', bold: true,
    draw: (w, h, a, n) => `<rect width="${w}" height="${h}" ${a}/><rect x="0.5" y="0.5" width="${w - 1}" height="36" fill="${sc(n)}" fill-opacity=".14"/><path d="M0 36 H${w}" ${nf(a)}/>`,
    tb: (w) => ({ x: 8, y: 0, w: w - 16, h: 36 }) },
  phaseSep: { cat: 'biz', name: 'Separatore di fase', w: 700, h: 24, text: 'Fase 2', fill: 'none', stroke: '#64748b', fontColor: '#475467', bold: true, align: 'left', vAlign: 'top', minH: 10,
    draw: (w, h, a, n) => `<rect width="${w}" height="${h}" fill="transparent" stroke="none"/><path d="M0 ${h - 2} H${w}" stroke="${sc(n)}" stroke-width="1.5" stroke-dasharray="8 5"/>`,
    tb: (w, h) => ({ x: 4, y: 0, w: Math.min(w - 8, 300), h: h - 4 }) },
  vsmFactory: { cat: 'biz', name: 'Fornitore / Cliente (VSM)', w: 120, h: 76, text: 'Fornitore', fill: '#f1f5f9', stroke: '#334155', fontColor: '#1e293b',
    draw: (w, h, a) => { const [X, Y] = U(w, h); return `<path d="${P([[0, h], [0, h * 0.42], [w * 0.2, h * 0.22], [w * 0.2, h * 0.42], [w * 0.4, h * 0.22], [w * 0.4, h * 0.42], [w * 0.6, h * 0.22], [w * 0.6, h * 0.42], [w * 0.76, h * 0.42], [w * 0.76, 0], [w * 0.92, 0], [w * 0.92, h * 0.42], [w, h * 0.42], [w, h]])}" ${a}/>`; },
    tb: (w, h) => ({ x: 6, y: h * 0.46, w: w - 12, h: h * 0.54 - 4 }) },
  vsmProcess: { cat: 'biz', name: 'Processo (VSM)', w: 150, h: 120, text: 'Assemblaggio\n--\nT/C = 45 s\nC/O = 10 min\nUptime = 95%', fill: '#ffffff', stroke: '#334155', fontColor: '#1e293b', ...COMP,
    draw: (w, h, a) => `<rect width="${w}" height="${h}" ${a}/>` },
  vsmInventory: { cat: 'biz', name: 'Scorte / magazzino', w: 50, h: 44, text: '300 pz', fill: '#fef3c7', stroke: '#b45309', fontColor: '#1e293b', labelBelow: true, vAlign: 'top', tb: LB,
    draw: (w, h, a, n) => `<path d="${P([[w / 2, 0], [w, h], [0, h]])}" ${a}/>` + txt(w / 2, h * 0.66, 'I', h * 0.38, sc(n), 'middle', 700) },
  vsmTruck: { cat: 'biz', name: 'Spedizione', w: 84, h: 50, text: 'Spedizione', ...ICON,
    draw: (w, h, a) => { const [X, Y] = U(w, h); return `<rect y="${Y(0.08)}" width="${X(0.64)}" height="${Y(0.64)}" rx="2" ${a}/><path d="${P([[w * 0.66, h * 0.28], [w * 0.84, h * 0.28], [w, h * 0.5], [w, h * 0.72], [w * 0.66, h * 0.72]])}" ${a}/>` + [0.18, 0.46, 0.84].map(f => `<circle cx="${X(f)}" cy="${Y(0.82)}" r="${r2(h * 0.13)}" ${wf(a)}/>`).join(''); } },
  vsmOperator: { cat: 'biz', name: 'Operatore', w: 40, h: 46, text: 'Operatore', ...ICON,
    draw: (w, h, a) => `<circle cx="${w / 2}" cy="${r2(h * 0.28)}" r="${r2(Math.min(w, h) * 0.22)}" ${a}/><path d="M${r2(w * 0.04)} ${h} A${r2(w * 0.46)} ${r2(h * 0.42)} 0 0 1 ${r2(w * 0.96)} ${h} Z" ${a}/>` },
  vsmKaizen: { cat: 'biz', name: 'Kaizen (miglioramento)', w: 140, h: 86, text: 'Ridurre il setup', fill: '#fef08a', stroke: '#ca8a04', fontColor: '#713f12', fontSize: 12, bold: true,
    draw: (w, h, a) => { const pts = []; const k = 14; for (let i = 0; i < k * 2; i++) { const an = i * Math.PI / k, rr = i % 2 ? 0.72 : 1; pts.push([w / 2 + Math.cos(an) * w / 2 * rr, h / 2 + Math.sin(an) * h / 2 * rr]); } return `<path d="${P(pts)}" ${a}/>`; },
    tb: (w, h) => inset(w, h, 0.22, 0.24) },
  vsmPush: { cat: 'biz', name: 'Freccia push', w: 120, h: 34, text: '', fill: '#ffffff', stroke: '#334155', noText: true, minH: 12,
    draw: (w, h, a, n) => { const t = Math.min(w * 0.3, h); let s = `<path d="${P([[0, h * 0.25], [w - t, h * 0.25], [w - t, 0], [w, h / 2], [w - t, h], [w - t, h * 0.75], [0, h * 0.75]])}" ${a}/>`; for (let x = 6; x < w - t - 4; x += 14) s += `<rect x="${x}" y="${r2(h * 0.25)}" width="7" height="${r2(h * 0.5)}" fill="${sc(n)}"/>`; return s; } },
  epcEvent: { cat: 'biz', name: 'Evento (EPC)', w: 150, h: 64, text: 'Ordine ricevuto', fill: '#fce7f3', stroke: '#db2777', fontColor: '#831843',
    draw: (w, h, a) => { const k = Math.min(w * 0.15, h * 0.5); return `<path d="${P([[k, 0], [w - k, 0], [w, h / 2], [w - k, h], [k, h], [0, h / 2]])}" ${a}/>`; },
    tb: (w, h) => { const k = Math.min(w * 0.15, h * 0.5); return { x: k * 0.7, y: 4, w: w - 1.4 * k, h: h - 8 }; } },
  epcFunction: { cat: 'biz', name: 'Funzione (EPC)', w: 150, h: 64, text: 'Verifica ordine', fill: '#dcfce7', stroke: '#16a34a', fontColor: '#14532d',
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="14" ${a}/>` },
  epcXor: { cat: 'biz', name: 'Connettore XOR', w: 44, h: 44, text: 'XOR', fill: '#ffffff', stroke: '#334155', fontColor: '#0f172a', fontSize: 11, bold: true,
    draw: (w, h, a) => circ(w, h, a), tb: (w, h) => inset(w, h, 0.05, 0.1) },
  epcAnd: { cat: 'biz', name: 'Connettore AND', w: 44, h: 44, text: 'AND', fill: '#ffffff', stroke: '#334155', fontColor: '#0f172a', fontSize: 11, bold: true,
    draw: (w, h, a) => circ(w, h, a), tb: (w, h) => inset(w, h, 0.05, 0.1) },
  epcOr: { cat: 'biz', name: 'Connettore OR', w: 44, h: 44, text: 'OR', fill: '#ffffff', stroke: '#334155', fontColor: '#0f172a', fontSize: 11, bold: true,
    draw: (w, h, a) => circ(w, h, a), tb: (w, h) => inset(w, h, 0.05, 0.1) },
  email: { cat: 'biz', name: 'E-mail', w: 56, h: 40, text: 'E-mail', ...ICON, fill: '#e0f2fe', stroke: '#0369a1',
    draw: (w, h, a) => `<rect width="${w}" height="${h}" rx="4" ${a}/><path d="M2 3 L${w / 2} ${r2(h * 0.58)} L${w - 2} 3" ${nf(a)}/>` },
  approved: { cat: 'biz', name: 'Documento approvato', w: 46, h: 56, text: 'Approvato', ...ICON,
    draw: (w, h, a) => docIcon(w, h, a) + `<circle cx="${r2(w * 0.78)}" cy="${r2(h * 0.8)}" r="${r2(w * 0.22)}" fill="#16a34a"/><path d="M${r2(w * 0.68)} ${r2(h * 0.8)} l${r2(w * 0.07)} ${r2(w * 0.07)} l${r2(w * 0.13)} ${r2(-w * 0.14)}" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` },
  rejected: { cat: 'biz', name: 'Documento respinto', w: 46, h: 56, text: 'Respinto', ...ICON,
    draw: (w, h, a) => docIcon(w, h, a) + `<circle cx="${r2(w * 0.78)}" cy="${r2(h * 0.8)}" r="${r2(w * 0.22)}" fill="#dc2626"/><path d="M${r2(w * 0.7)} ${r2(h * 0.8 - w * 0.08)} l${r2(w * 0.16)} ${r2(w * 0.16)} M${r2(w * 0.86)} ${r2(h * 0.8 - w * 0.08)} l${r2(-w * 0.16)} ${r2(w * 0.16)}" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>` },
  money: { cat: 'biz', name: 'Costo / pagamento', w: 48, h: 48, text: 'Pagamento', ...ICON, fill: '#fef3c7', stroke: '#b45309',
    draw: (w, h, a, n) => circ(w, h, a) + circ(w, h, nf(thin(a)), 5) + txt(w / 2, h / 2 + 1, '€', Math.min(w, h) * 0.45, sc(n), 'middle', 700) },
  inspection: { cat: 'biz', name: 'Controllo qualità', w: 50, h: 50, text: 'Controllo', ...ICON,
    draw: (w, h, a) => { const r = Math.min(w, h) * 0.32; return `<path d="M${r2(w * 0.6)} ${r2(h * 0.6)} L${r2(w - 3)} ${r2(h - 3)}" ${nf(a)} stroke-width="5" stroke-linecap="round"/><circle cx="${r2(w * 0.4)}" cy="${r2(h * 0.4)}" r="${r2(r)}" ${wf(a)} stroke-width="3"/>`; } },
  meeting: { cat: 'biz', name: 'Riunione', w: 70, h: 54, text: 'Riunione', ...ICON,
    draw: (w, h, a) => userGlyph(w * 0.05, 0, h * 0.62, a) + userGlyph(w * 0.55, 0, h * 0.62, a) + `<rect x="0" y="${r2(h * 0.62)}" width="${w}" height="${r2(h * 0.38)}" rx="4" ${a}/>` }
});
