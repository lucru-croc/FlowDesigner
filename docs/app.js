'use strict';
/* =====================================================================
   FlowDesigner — editor di diagrammi di flusso
   ===================================================================== */

const FONT = 'Segoe UI, Segoe UI Variable Text, system-ui, Arial, sans-serif';
const GRID = 10;
const MIN_SIZE = 20;
const bridge = window.api || null;

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const r2 = v => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- Misurazione testo ---------- */
const measureCtx = document.createElement('canvas').getContext('2d');
function fontStr(size, bold, italic) { return `${italic ? 'italic ' : ''}${bold ? 600 : 400} ${size}px ${FONT}`; }
function textWidth(t, f) { measureCtx.font = f; return measureCtx.measureText(t).width; }
function wrapText(text, maxW, f) {
  const out = [];
  if (!text) return out;
  maxW = Math.max(10, maxW);
  for (const para of String(text).split('\n')) {
    if (para === '') { out.push(''); continue; }
    const words = para.split(/ +/);
    let line = '';
    for (let w of words) {
      const test = line ? line + ' ' + w : w;
      if (textWidth(test, f) <= maxW) { line = test; continue; }
      if (line) out.push(line);
      // parola più lunga della riga: spezza per caratteri
      while (textWidth(w, f) > maxW && w.length > 1) {
        let i = w.length - 1;
        while (i > 1 && textWidth(w.slice(0, i), f) > maxW) i--;
        out.push(w.slice(0, i));
        w = w.slice(i);
      }
      line = w;
    }
    out.push(line);
  }
  return out;
}

/* Le forme sono definite in shapes.js */

const PORTS = ['n', 'e', 's', 'w'];
const DIR = { n: { x: 0, y: -1 }, s: { x: 0, y: 1 }, e: { x: 1, y: 0 }, w: { x: -1, y: 0 } };
const OPP = { n: 's', s: 'n', e: 'w', w: 'e' };
const isH = s => s === 'e' || s === 'w';

const QUICK_STYLES = [C.white, C.blue, C.green, C.amber, C.red, C.purple,
  { fill: '#2563eb', stroke: '#1d4ed8', fontColor: '#ffffff' }, { fill: '#1e293b', stroke: '#0f172a', fontColor: '#ffffff' }];
const FILL_SW = ['none', '#ffffff', '#f1f5f9', '#dbeafe', '#dcfce7', '#fef3c7', '#ffedd5', '#fee2e2', '#f3e8ff', '#cffafe', '#fce7f3', '#e2e8f0', '#93c5fd', '#86efac', '#fcd34d', '#fca5a5'];
const STROKE_SW = ['none', '#0f172a', '#334155', '#94a3b8', '#2563eb', '#16a34a', '#d97706', '#ea580c', '#dc2626', '#9333ea', '#0891b2', '#db2777', '#ffffff', '#64748b', '#4f46e5', '#059669'];
const TEXT_SW = ['#0f172a', '#334155', '#64748b', '#ffffff', '#2563eb', '#16a34a', '#dc2626', '#9333ea'];
const ARROWS = [
  ['Generali', [['none', 'Nessuna'], ['arrow', 'Freccia piena'], ['open', 'Freccia aperta'], ['circle', 'Pallino'], ['circleOpen', 'Pallino vuoto']]],
  ['UML', [['triangleOpen', 'Triangolo vuoto (ereditarietà)'], ['diamondOpen', 'Rombo vuoto (aggregazione)'], ['diamond', 'Rombo pieno (composizione)']]],
  ['ER – cardinalità', [['one', 'Uno'], ['oneOnly', 'Uno e uno solo'], ['zeroOne', 'Zero o uno'], ['many', 'Molti'], ['oneMany', 'Uno o molti'], ['zeroMany', 'Zero o molti']]]
];
const arrowOptions = v => ARROWS.map(([g, list]) => `<optgroup label="${g}">${list.map(([k, l]) => `<option value="${k}"${v === k ? ' selected' : ''}>${l}</option>`).join('')}</optgroup>`).join('');
const EDGE_PRESETS = [
  ['Flusso', { arrowStart: 'none', arrowEnd: 'arrow', dashed: false }],
  ['Linea semplice', { arrowStart: 'none', arrowEnd: 'none', dashed: false }],
  ['Messaggio BPMN', { arrowStart: 'circleOpen', arrowEnd: 'triangleOpen', dashed: true }],
  ['Associazione', { arrowStart: 'none', arrowEnd: 'none', dashed: true }],
  ['Ereditarietà', { arrowStart: 'none', arrowEnd: 'triangleOpen', dashed: false }],
  ['Realizzazione', { arrowStart: 'none', arrowEnd: 'triangleOpen', dashed: true }],
  ['Dipendenza', { arrowStart: 'none', arrowEnd: 'open', dashed: true }],
  ['Aggregazione', { arrowStart: 'diamondOpen', arrowEnd: 'none', dashed: false }],
  ['Composizione', { arrowStart: 'diamond', arrowEnd: 'none', dashed: false }],
  ['ER 1 : N', { arrowStart: 'oneOnly', arrowEnd: 'zeroMany', dashed: false }]
];

/* =====================================================================
   STATO
   ===================================================================== */
let doc = { nodes: [], edges: [] };
let sel = new Set();
let view = { x: 0, y: 0, k: 1 };
let hoverId = null;
let drag = null;
let editing = null;
let spaceDown = false;
let clipboard = null;
let pasteCount = 0;
const settings = { grid: true, snap: true, processMode: false, showCritical: true };
let edgeDefaults = { style: 'orthogonal', stroke: '#475569', strokeWidth: 1.5, dashed: false, arrowStart: 'none', arrowEnd: 'arrow', fontSize: 12, fontColor: '#334155' };
let currentPath = null;
let dirty = false;
const undoStack = [], redoStack = [];
let lastUndoKey = null, lastUndoTime = 0;

const wrap = $('#canvasWrap');
const svgEl = $('#canvas');
const vpEl = $('#viewport');
const nodesLayer = $('#nodesLayer');
const edgesLayer = $('#edgesLayer');
const overlayLayer = $('#overlayLayer');
const textEditor = $('#textEditor');

const getNode = id => doc.nodes.find(n => n.id === id);
const getEdge = id => doc.edges.find(e => e.id === id);
const selNodes = () => doc.nodes.filter(n => sel.has(n.id));
const selEdges = () => doc.edges.filter(e => sel.has(e.id));
const snapV = v => settings.snap ? Math.round(v / GRID) * GRID : Math.round(v);

function makeNode(type, x, y) {
  const s = SHAPES[type] || SHAPES.rect;
  return normalizeNode({ id: uid(), type, x, y, w: s.w, h: s.h, text: s.text });
}
function normalizeNode(n) {
  const s = SHAPES[n.type] || SHAPES.rect;
  const d = {
    fill: s.fill ?? '#ffffff', stroke: s.stroke ?? '#334155', strokeWidth: s.strokeWidth ?? 1.5, dashed: !!s.dashed, shadow: false,
    fontColor: s.fontColor ?? '#1e293b', fontSize: s.fontSize ?? 14, bold: !!s.bold, italic: false, underline: false,
    align: s.align || 'center', vAlign: s.vAlign || 'middle', text: ''
  };
  const r = Object.assign(d, n);
  if (!r.data || typeof r.data !== 'object') r.data = {};
  return r;
}
function normalizeEdge(e) { return Object.assign({ text: '' }, edgeDefaults, e); }

/* =====================================================================
   GEOMETRIA
   ===================================================================== */
function portPoint(n, side) {
  switch (side) {
    case 'n': return { x: n.x + n.w / 2, y: n.y };
    case 's': return { x: n.x + n.w / 2, y: n.y + n.h };
    case 'e': return { x: n.x + n.w, y: n.y + n.h / 2 };
    default: return { x: n.x, y: n.y + n.h / 2 };
  }
}
function center(n) { return { x: n.x + n.w / 2, y: n.y + n.h / 2 }; }
function autoSides(a, b) {
  const ac = center(a), bc = center(b);
  const dx = (bc.x - ac.x) / ((a.w + b.w) / 2 || 1), dy = (bc.y - ac.y) / ((a.h + b.h) / 2 || 1);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ['e', 'w'] : ['w', 'e'];
  return dy >= 0 ? ['s', 'n'] : ['n', 's'];
}
function resolveSides(e, a, b) {
  let s1 = e.fromPort, s2 = e.toPort;
  if (!s1 || !s2) {
    const [as, bs] = autoSides(a, b);
    if (!s1) s1 = as;
    if (!s2) s2 = bs;
  }
  return [s1, s2];
}
function simplify(pts) {
  const a = [];
  for (const p of pts) {
    const l = a[a.length - 1];
    if (!l || Math.abs(l.x - p.x) > 0.5 || Math.abs(l.y - p.y) > 0.5) a.push({ x: p.x, y: p.y });
  }
  for (let i = a.length - 2; i > 0; i--) {
    const p = a[i - 1], c = a[i], n = a[i + 1];
    if ((Math.abs(p.x - c.x) < 0.5 && Math.abs(c.x - n.x) < 0.5) || (Math.abs(p.y - c.y) < 0.5 && Math.abs(c.y - n.y) < 0.5)) a.splice(i, 1);
  }
  return a;
}
function orthoRoute(p1, s1, p2, s2) {
  const G = 20, d1 = DIR[s1], d2 = DIR[s2], h1 = isH(s1), h2 = isH(s2);
  const sx = Math.sign(p2.x - p1.x), sy = Math.sign(p2.y - p1.y);
  if (h1 && h2 && s1 !== s2 && sx === d1.x && s2 === OPP[s1]) {
    const mx = (p1.x + p2.x) / 2;
    return simplify([p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2]);
  }
  if (!h1 && !h2 && s1 !== s2 && sy === d1.y && s2 === OPP[s1]) {
    const my = (p1.y + p2.y) / 2;
    return simplify([p1, { x: p1.x, y: my }, { x: p2.x, y: my }, p2]);
  }
  if (h1 && !h2) {
    const c = { x: p2.x, y: p1.y };
    if (Math.sign(c.x - p1.x) === d1.x && Math.sign(p2.y - c.y) === -d2.y) return [p1, c, p2];
  }
  if (!h1 && h2) {
    const c = { x: p1.x, y: p2.y };
    if (Math.sign(c.y - p1.y) === d1.y && Math.sign(p2.x - c.x) === -d2.x) return [p1, c, p2];
  }
  const a = { x: p1.x + d1.x * G, y: p1.y + d1.y * G }, b = { x: p2.x + d2.x * G, y: p2.y + d2.y * G };
  let mid;
  if (h1 && h2) {
    if (s1 === s2) { const X = s1 === 'e' ? Math.max(a.x, b.x) : Math.min(a.x, b.x); mid = [{ x: X, y: a.y }, { x: X, y: b.y }]; }
    else { const my = (a.y + b.y) / 2; mid = [{ x: a.x, y: my }, { x: b.x, y: my }]; }
  } else if (!h1 && !h2) {
    if (s1 === s2) { const Y = s1 === 's' ? Math.max(a.y, b.y) : Math.min(a.y, b.y); mid = [{ x: a.x, y: Y }, { x: b.x, y: Y }]; }
    else { const mx = (a.x + b.x) / 2; mid = [{ x: mx, y: a.y }, { x: mx, y: b.y }]; }
  } else if (h1) mid = [{ x: b.x, y: a.y }];
  else mid = [{ x: a.x, y: b.y }];
  return simplify([p1, a, ...mid, b, p2]);
}
const unit = (dx, dy) => { const l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l }; };
const arrowLen = sw => 8 + sw * 2.4;
function arrowCut(type, sw) {
  const L = arrowLen(sw);
  switch (type) {
    case 'arrow': return L * 0.8;
    case 'triangleOpen': return L;
    case 'diamond': case 'diamondOpen': return L * 1.3;
    case 'circle': case 'circleOpen': return (3 + sw) * 2;
    case 'open': return sw * 0.6;
    default: return 0;
  }
}
function polyMid(pts) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let half = total / 2;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (half <= l) { const t = l ? half / l : 0; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t }; }
    half -= l;
  }
  return pts[0];
}
function computeEdge(e) {
  const a = getNode(e.from), b = getNode(e.to);
  if (!a || !b) return null;
  const [s1, s2] = resolveSides(e, a, b);
  const p1 = portPoint(a, s1), p2 = portPoint(b, s2);
  const sw = +e.strokeWidth || 1.5;
  const cutS = arrowCut(e.arrowStart, sw), cutE = arrowCut(e.arrowEnd, sw);
  let d, pts, endDir, startDir, mid;
  if (e.style === 'curve') {
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y), c = Math.max(30, dist * 0.4);
    const c1 = { x: p1.x + DIR[s1].x * c, y: p1.y + DIR[s1].y * c }, c2 = { x: p2.x + DIR[s2].x * c, y: p2.y + DIR[s2].y * c };
    endDir = unit(p2.x - c2.x, p2.y - c2.y);
    startDir = unit(p1.x - c1.x, p1.y - c1.y);
    const q1 = { x: p1.x - startDir.x * cutS, y: p1.y - startDir.y * cutS }, q2 = { x: p2.x - endDir.x * cutE, y: p2.y - endDir.y * cutE };
    d = `M${r2(q1.x)} ${r2(q1.y)} C${r2(c1.x)} ${r2(c1.y)} ${r2(c2.x)} ${r2(c2.y)} ${r2(q2.x)} ${r2(q2.y)}`;
    const t = 0.5, mt = 1 - t;
    mid = { x: mt ** 3 * p1.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t ** 3 * p2.x, y: mt ** 3 * p1.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t ** 3 * p2.y };
    pts = [p1, mid, p2];
  } else {
    pts = e.style === 'straight' ? [p1, p2] : orthoRoute(p1, s1, p2, s2);
    const n = pts.length;
    endDir = unit(pts[n - 1].x - pts[n - 2].x, pts[n - 1].y - pts[n - 2].y);
    startDir = unit(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    const q = pts.map(p => ({ ...p }));
    q[0] = { x: p1.x - startDir.x * cutS, y: p1.y - startDir.y * cutS };
    q[n - 1] = { x: p2.x - endDir.x * cutE, y: p2.y - endDir.y * cutE };
    d = 'M' + q.map(p => `${r2(p.x)} ${r2(p.y)}`).join(' L');
    mid = polyMid(pts);
  }
  return { d, pts, p1, p2, endDir, startDir, mid, s1, s2 };
}
function nodeBox(n) {
  const s = SHAPES[n.type];
  let x1 = n.x, y1 = n.y, x2 = n.x + n.w, y2 = n.y + n.h;
  if (s && s.labelAbove && n.text) { x1 = Math.min(x1, n.x + n.w / 2 - 70); x2 = Math.max(x2, n.x + n.w / 2 + 70); y1 -= 24; }
  if (s && s.noText && !s.labelRight && n.type !== 'ganttSummary') y2 += 30;
  if (s && s.labelRight && typeof barLabelLayout === 'function') x2 += barLabelLayout(n.w, n.h, n, true).outW + (settings.processMode && n.data && n.data.owner ? 150 : 0);
  if (s && s.labelBelow && n.text) { x1 = Math.min(x1, n.x + n.w / 2 - 70); x2 = Math.max(x2, n.x + n.w / 2 + 70); y2 += 24; }
  if (settings.processMode && n.data && Object.keys(n.data).length) { y1 -= 10; y2 += 10; }
  return { x1, y1, x2, y2, s };
}
function bounds(nodes, edges) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const n of nodes) { const b = nodeBox(n); x1 = Math.min(x1, b.x1); y1 = Math.min(y1, b.y1); x2 = Math.max(x2, b.x2); y2 = Math.max(y2, b.y2); }
  for (const e of edges) {
    const g = computeEdge(e); if (!g) continue;
    for (const p of g.pts) { x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y); x2 = Math.max(x2, p.x); y2 = Math.max(y2, p.y); }
    if (e.text) { x1 = Math.min(x1, g.mid.x - 110); x2 = Math.max(x2, g.mid.x + 110); y1 = Math.min(y1, g.mid.y - 20); y2 = Math.max(y2, g.mid.y + 20); }
  }
  if (x1 === Infinity) return null;
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/* =====================================================================
   RENDER SVG
   ===================================================================== */
function shapeAttrs(n) {
  const noStroke = n.stroke === 'none' || !(+n.strokeWidth > 0);
  return `fill="${n.fill === 'none' ? 'none' : esc(n.fill)}" stroke="${noStroke ? 'none' : esc(n.stroke)}" stroke-width="${noStroke ? 0 : +n.strokeWidth}"${n.dashed && !noStroke ? ` stroke-dasharray="${6 + n.strokeWidth} ${4 + n.strokeWidth}"` : ''} stroke-linejoin="round"`;
}
function textBlock(text, box, o) {
  const f = fontStr(o.fontSize, o.bold, o.italic);
  const lines = wrapText(text, box.w, f);
  if (!lines.length) return '';
  const lh = o.fontSize * 1.25, total = lines.length * lh;
  let top = box.y + (box.h - total) / 2;
  if (o.vAlign === 'top') top = box.y;
  else if (o.vAlign === 'bottom') top = box.y + box.h - total;
  const anchor = o.align === 'left' ? 'start' : o.align === 'right' ? 'end' : 'middle';
  const x = o.align === 'left' ? box.x : o.align === 'right' ? box.x + box.w : box.x + box.w / 2;
  let s = `<text font-family="${FONT}" font-size="${o.fontSize}" fill="${esc(o.fontColor)}" font-weight="${o.bold ? 600 : 400}"${o.italic ? ' font-style="italic"' : ''}${o.underline ? ' text-decoration="underline"' : ''} text-anchor="${anchor}" dominant-baseline="central" xml:space="preserve">`;
  lines.forEach((l, i) => { s += `<tspan x="${r2(x)}" y="${r2(top + lh * (i + 0.5))}">${esc(l)}</tspan>`; });
  return s + '</text>';
}
function nodeTextBox(n) {
  const s = SHAPES[n.type] || SHAPES.rect;
  return s.tb ? s.tb(n.w, n.h) : { x: 8, y: 4, w: n.w - 16, h: n.h - 8 };
}
/* Gli attributi ripetuti in un tag (es. fill sovrascritto) non sono XML valido: vince l'ultimo */
function fixAttrs(str) {
  return str.replace(/<([a-zA-Z]+)((?:\s+[\w:-]+="[^"]*")+)\s*(\/?)>/g, (m, tag, attrs, sl) => {
    const map = new Map();
    for (const a of attrs.matchAll(/([\w:-]+)="([^"]*)"/g)) { map.delete(a[1]); map.set(a[1], a[2]); }
    return `<${tag} ${[...map].map(([k, v]) => `${k}="${v}"`).join(' ')}${sl ? '/' : ''}>`;
  });
}
function nodeSVG(n, live) {
  const s = SHAPES[n.type] || SHAPES.rect;
  let out = `<g class="node" data-id="${n.id}" transform="translate(${r2(n.x)} ${r2(n.y)})">`;
  if (live) out += `<rect class="hit" width="${n.w}" height="${n.h}" fill="transparent"/>`;
  const body = fixAttrs(s.draw(n.w, n.h, shapeAttrs(n), n));
  out += n.shadow ? `<g filter="url(#shadow)">${body}</g>` : body;
  if (s.compartments) {
    if (!(editing && editing.id === n.id)) out += compartmentSVG(n);
  } else if (!(editing && editing.id === n.id) && !s.noText) {
    const tb = nodeTextBox(n);
    if (s.vertical && n.text) {
      // testo ruotato (corsia)
      out += `<g transform="rotate(-90 ${tb.x + tb.w / 2} ${tb.y + tb.h / 2})">${textBlock(n.text, { x: tb.x + tb.w / 2 - tb.h / 2 + 6, y: tb.y + tb.h / 2 - tb.w / 2, w: tb.h - 12, h: tb.w }, n)}</g>`;
    } else out += textBlock(n.text, tb, n);
  }
  if (settings.processMode && typeof processBadges === 'function') out += processBadges(n);
  return out + '</g>';
}
/* Forme a compartimenti (classi UML, entità ER, requisiti): sezioni separate da una riga "--" */
function compartmentLayout(n) {
  const lh = n.fontSize * 1.25;
  const secs = []; let cur = [];
  for (const line of String(n.text || '').split('\n')) {
    if (/^\s*-{2,}\s*$/.test(line)) { secs.push(cur); cur = []; } else cur.push(line);
  }
  secs.push(cur);
  const out = []; let y = 0;
  secs.forEach((lines, i) => {
    const txt = lines.join('\n');
    const wrapped = wrapText(txt, n.w - 16, fontStr(n.fontSize, i === 0 || n.bold, n.italic));
    const h = Math.max(1, wrapped.length) * lh + (i === 0 ? 14 : 10);
    out.push({ text: txt, y, h });
    y += h;
  });
  return { secs: out, needed: y };
}
function fitCompartments(n) {
  if (!n || !SHAPES[n.type] || !SHAPES[n.type].compartments) return;
  const need = compartmentLayout(n).needed;
  if (n.h < need) n.h = Math.ceil(need / GRID) * GRID;
}
function compartmentSVG(n) {
  const L = compartmentLayout(n);
  const st = n.stroke === 'none' ? '#334155' : n.stroke;
  let s = '';
  if (L.secs.length === 1) return textBlock(L.secs[0].text, { x: 8, y: 4, w: n.w - 16, h: n.h - 8 }, { ...n, bold: true });
  const hh = Math.min(L.secs[0].h, n.h);
  s += `<path d="M1 ${r2(hh)} V4 Q1 1 4 1 H${r2(n.w - 4)} Q${r2(n.w - 1)} 1 ${r2(n.w - 1)} 4 V${r2(hh)} Z" fill="${esc(st)}" fill-opacity="0.1"/>`;
  s += textBlock(L.secs[0].text, { x: 8, y: 5, w: n.w - 16, h: hh - 10 }, { ...n, bold: true, align: 'center', vAlign: 'middle' });
  for (let i = 1; i < L.secs.length; i++) {
    const sec = L.secs[i];
    if (sec.y >= n.h) break;
    s += `<path d="M0 ${r2(sec.y)} H${n.w}" stroke="${esc(st)}" stroke-width="${Math.max(1, +n.strokeWidth || 1)}" fill="none"/>`;
    s += textBlock(sec.text, { x: 8, y: sec.y + 5, w: n.w - 16, h: sec.h - 10 }, { ...n, vAlign: 'top' });
  }
  return s;
}
function arrowSVG(tip, dir, type, color, sw) {
  if (!type || type === 'none') return '';
  const L = arrowLen(sw), W = L * 0.42, px = -dir.y, py = dir.x;
  const bx = tip.x - dir.x * L, by = tip.y - dir.y * L;
  const pt = (x, y) => `${r2(x)},${r2(y)}`;
  if (type === 'arrow') return `<polygon points="${pt(tip.x, tip.y)} ${pt(bx + px * W, by + py * W)} ${pt(bx - px * W, by - py * W)}" fill="${color}" stroke="${color}" stroke-width="1" stroke-linejoin="round"/>`;
  if (type === 'open') return `<polyline points="${pt(bx + px * W, by + py * W)} ${pt(tip.x, tip.y)} ${pt(bx - px * W, by - py * W)}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (type === 'diamond') {
    const mx = tip.x - dir.x * L * 0.65, my = tip.y - dir.y * L * 0.65;
    return `<polygon points="${pt(tip.x, tip.y)} ${pt(mx + px * W, my + py * W)} ${pt(tip.x - dir.x * L * 1.3, tip.y - dir.y * L * 1.3)} ${pt(mx - px * W, my - py * W)}" fill="${color}" stroke="${color}" stroke-width="1" stroke-linejoin="round"/>`;
  }
  if (type === 'circle') { const r = 3 + sw; return `<circle cx="${r2(tip.x - dir.x * r)}" cy="${r2(tip.y - dir.y * r)}" r="${r}" fill="${color}"/>`; }
  if (type === 'circleOpen') { const r = 3 + sw; return `<circle cx="${r2(tip.x - dir.x * r)}" cy="${r2(tip.y - dir.y * r)}" r="${r2(r - sw / 2)}" fill="#ffffff" stroke="${color}" stroke-width="${sw}"/>`; }
  if (type === 'triangleOpen') {
    const W2 = L * 0.55;
    return `<polygon points="${pt(tip.x, tip.y)} ${pt(bx + px * W2, by + py * W2)} ${pt(bx - px * W2, by - py * W2)}" fill="#ffffff" stroke="${color}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }
  if (type === 'diamondOpen') {
    const mx = tip.x - dir.x * L * 0.65, my = tip.y - dir.y * L * 0.65;
    return `<polygon points="${pt(tip.x, tip.y)} ${pt(mx + px * W, my + py * W)} ${pt(tip.x - dir.x * L * 1.3, tip.y - dir.y * L * 1.3)} ${pt(mx - px * W, my - py * W)}" fill="#ffffff" stroke="${color}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }
  // notazione "zampa di gallina" (ER)
  const L2 = 12 + sw * 1.5, W2 = 7 + sw;
  const at = f => ({ x: tip.x - dir.x * L2 * f, y: tip.y - dir.y * L2 * f });
  const bar = f => { const c = at(f); return `M${r2(c.x + px * W2)} ${r2(c.y + py * W2)} L${r2(c.x - px * W2)} ${r2(c.y - py * W2)} `; };
  const crow = () => { const c = at(1); return `M${r2(c.x)} ${r2(c.y)} L${r2(tip.x + px * W2)} ${r2(tip.y + py * W2)} M${r2(c.x)} ${r2(c.y)} L${r2(tip.x - px * W2)} ${r2(tip.y - py * W2)} `; };
  const ring = f => { const c = at(f), r = 4 + sw * 0.6; return `<circle cx="${r2(c.x)}" cy="${r2(c.y)}" r="${r2(r)}" fill="#ffffff" stroke="${color}" stroke-width="${sw}"/>`; };
  const path = d => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"/>`;
  switch (type) {
    case 'one': return path(bar(0.6));
    case 'oneOnly': return path(bar(0.45) + bar(0.85));
    case 'zeroOne': return path(bar(0.55)) + ring(1.35);
    case 'many': return path(crow());
    case 'oneMany': return path(crow() + bar(1.3));
    case 'zeroMany': return path(crow()) + ring(1.55);
  }
  return '';
}
function edgeLabelBox(e, g) {
  const f = fontStr(e.fontSize, false, false);
  const lines = wrapText(e.text, 200, f);
  const w = Math.max(...lines.map(l => textWidth(l, f)), 4) + 12, h = lines.length * e.fontSize * 1.25 + 6;
  return { x: g.mid.x - w / 2, y: g.mid.y - h / 2, w, h };
}
function edgeSVG(e, live, labelBg) {
  const g = computeEdge(e);
  if (!g) return '';
  const sw = +e.strokeWidth || 1.5, col = esc(e.stroke);
  let s = `<g class="edge" data-id="${e.id}">`;
  if (live) s += `<path class="edge-hit" d="${g.d}" fill="none" stroke="transparent" stroke-width="${Math.max(14, sw + 10)}"/>`;
  s += `<path d="${g.d}" fill="none" stroke="${col}" stroke-width="${sw}"${e.dashed ? ` stroke-dasharray="${5 + sw * 1.5} ${4 + sw}"` : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
  s += arrowSVG(g.p2, g.endDir, e.arrowEnd, col, sw);
  s += arrowSVG(g.p1, g.startDir, e.arrowStart, col, sw);
  if (e.text && !(editing && editing.id === e.id)) {
    const b = edgeLabelBox(e, g);
    s += `<rect x="${r2(b.x)}" y="${r2(b.y)}" width="${r2(b.w)}" height="${r2(b.h)}" rx="4" fill="${labelBg || '#ffffff'}"/>`;
    s += textBlock(e.text, { x: b.x + 6, y: b.y + 3, w: b.w - 12, h: b.h - 6 }, { fontSize: e.fontSize, fontColor: e.fontColor, align: 'center', vAlign: 'middle' });
  }
  return s + '</g>';
}

/* =====================================================================
   VISTA E RENDER
   ===================================================================== */
function toWorld(cx, cy) {
  const r = wrap.getBoundingClientRect();
  return { x: (cx - r.left - view.x) / view.k, y: (cy - r.top - view.y) / view.k };
}
function applyView() {
  vpEl.setAttribute('transform', `translate(${r2(view.x)} ${r2(view.y)}) scale(${view.k})`);
  const step = (view.k < 0.5 ? 100 : 20) * view.k;
  wrap.style.backgroundSize = `${step}px ${step}px`;
  wrap.style.backgroundPosition = `${view.x}px ${view.y}px`;
  $('#zoomLabel').textContent = Math.round(view.k * 100) + '%';
  if (editing) positionEditor();
}
function renderContent() {
  nodesLayer.innerHTML = doc.nodes.map(n => nodeSVG(n, true)).join('');
  edgesLayer.innerHTML = doc.edges.map(e => edgeSVG(e, true)).join('');
  $('#emptyHint').classList.toggle('hidden', doc.nodes.length > 0);
}
function nearestPort(n, pt, maxDist) {
  let best = null, bd = maxDist;
  for (const s of PORTS) {
    const p = portPoint(n, s), d = Math.hypot(p.x - pt.x, p.y - pt.y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
function portsSVG(n, hl) {
  const k = view.k;
  const off = 14 / k;
  return PORTS.map(s => { const b = portPoint(n, s), p = { x: b.x + DIR[s].x * off, y: b.y + DIR[s].y * off }; return `<circle class="port${hl === s ? ' port-target' : ''}" data-port="${s}" data-node="${n.id}" cx="${r2(p.x)}" cy="${r2(p.y)}" r="${r2((hl === s ? 6 : 5) / k)}" stroke-width="${r2(1.5 / k)}"/>`; }).join('');
}
function renderOverlay() {
  const k = view.k, sw = r2(1.5 / k);
  let s = '';
  const edgesSel = selEdges(), nodesSel = selNodes();
  for (const e of edgesSel) {
    const g = computeEdge(e); if (!g) continue;
    s += `<path d="${g.d}" fill="none" stroke="#3b82f6" stroke-opacity=".35" stroke-width="${(+e.strokeWidth || 1.5) + 6 / k}" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
  }
  for (const n of nodesSel) {
    const p = 3 / k;
    s += `<rect x="${n.x - p}" y="${n.y - p}" width="${n.w + 2 * p}" height="${n.h + 2 * p}" fill="none" stroke="#2563eb" stroke-width="${sw}" ${nodesSel.length > 1 ? `stroke-dasharray="${4 / k} ${3 / k}"` : ''} pointer-events="none" rx="${2 / k}"/>`;
  }
  const busy = drag && ['move', 'resize', 'rubber', 'pan'].includes(drag.mode);
  if (nodesSel.length === 1 && !busy && !(drag && drag.mode === 'connect')) {
    const n = nodesSel[0], hs = 8 / k;
    const H = { nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5] };
    const cursors = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' };
    for (const [dir, [fx, fy]] of Object.entries(H)) {
      const cx = n.x + n.w * fx, cy = n.y + n.h * fy;
      s += `<rect class="handle" data-handle="${dir}" x="${cx - hs / 2}" y="${cy - hs / 2}" width="${hs}" height="${hs}" rx="${2 / k}" stroke-width="${sw}" style="cursor:${cursors[dir]}"/>`;
    }
  }
  if (!busy && !drag) {
    const ids = new Set();
    if (hoverId && getNode(hoverId)) ids.add(hoverId);
    if (nodesSel.length === 1) ids.add(nodesSel[0].id);
    for (const id of ids) s += portsSVG(getNode(id));
  }
  if (edgesSel.length === 1 && !nodesSel.length && !drag) {
    const g = computeEdge(edgesSel[0]);
    if (g) for (const [end, p] of [['from', g.p1], ['to', g.p2]]) s += `<circle class="handle" data-end="${end}" cx="${p.x}" cy="${p.y}" r="${5 / k}" stroke-width="${sw}" style="cursor:move"/>`;
  }
  if (drag && (drag.mode === 'connect' || drag.mode === 'edgeEnd')) {
    const t = drag.target ? getNode(drag.target) : null;
    if (t) {
      s += `<rect x="${t.x - 4 / k}" y="${t.y - 4 / k}" width="${t.w + 8 / k}" height="${t.h + 8 / k}" fill="#2563eb" fill-opacity=".06" stroke="#2563eb" stroke-width="${2 / k}" rx="${4 / k}" pointer-events="none"/>`;
      s += portsSVG(t, drag.targetPort);
    }
    const a = drag.anchor, b = t ? (drag.targetPort ? portPoint(t, drag.targetPort) : center(t)) : drag.cur;
    s += `<path d="M${a.x} ${a.y} L${b.x} ${b.y}" stroke="#2563eb" stroke-width="${2 / k}" stroke-dasharray="${6 / k} ${4 / k}" fill="none" pointer-events="none"/>`;
    s += `<circle cx="${b.x}" cy="${b.y}" r="${4 / k}" fill="#2563eb" pointer-events="none"/>`;
  }
  if (drag && drag.mode === 'rubber') {
    const r = rectFrom(drag.start, drag.cur);
    s += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#2563eb" fill-opacity=".08" stroke="#2563eb" stroke-width="${1 / k}" pointer-events="none"/>`;
  }
  if (settings.processMode && settings.showCritical && typeof computeCPM === 'function') {
    const c = computeCPM();
    let cs = '';
    for (const e of doc.edges) if (c.criticalEdges.has(e.id)) { const g = computeEdge(e); if (g) cs += `<path d="${g.d}" fill="none" stroke="#ef4444" stroke-opacity=".45" stroke-width="${(+e.strokeWidth || 1.5) + 5}" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`; }
    for (const n of doc.nodes) if (c.critical.has(n.id)) cs += `<rect x="${n.x - 5}" y="${n.y - 5}" width="${n.w + 10}" height="${n.h + 10}" rx="6" fill="none" stroke="#ef4444" stroke-width="${2 / k}" stroke-dasharray="${5 / k} ${3 / k}" pointer-events="none"/>`;
    s = cs + s;
  }
  overlayLayer.innerHTML = s;
}
function rectFrom(a, b) { return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }; }
function render() { renderContent(); renderOverlay(); updateStatus(); }
function updateStatus() {
  const nN = selNodes().length, nE = selEdges().length;
  const parts = [];
  if (nN) parts.push(nN === 1 ? '1 forma' : `${nN} forme`);
  if (nE) parts.push(nE === 1 ? '1 collegamento' : `${nE} collegamenti`);
  $('#statusSel').textContent = parts.length ? 'Selezione: ' + parts.join(', ') : `${doc.nodes.length} forme · ${doc.edges.length} collegamenti`;
  $('[data-cmd=undo]').disabled = !undoStack.length;
  $('[data-cmd=redo]').disabled = !redoStack.length;
}

/* =====================================================================
   MODIFICHE, UNDO, SALVATAGGIO AUTOMATICO
   ===================================================================== */
function pushUndo(key) {
  const now = Date.now();
  if (key && key === lastUndoKey && now - lastUndoTime < 1200) { lastUndoTime = now; return; }
  undoStack.push(JSON.stringify(doc));
  if (undoStack.length > 200) undoStack.shift();
  redoStack.length = 0;
  lastUndoKey = key || null; lastUndoTime = now;
}
function undo() {
  if (!undoStack.length) return;
  redoStack.push(JSON.stringify(doc));
  doc = JSON.parse(undoStack.pop());
  lastUndoKey = null;
  afterHistory();
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(JSON.stringify(doc));
  doc = JSON.parse(redoStack.pop());
  lastUndoKey = null;
  afterHistory();
}
function afterHistory() {
  for (const id of [...sel]) if (!getNode(id) && !getEdge(id)) sel.delete(id);
  changed(); renderPanel();
}
let autosaveTimer = null;
let drawerTimer = null;
function changed() {
  setDirty(true);
  render();
  if (settings.processMode && typeof renderDrawer === 'function') { clearTimeout(drawerTimer); drawerTimer = setTimeout(renderDrawer, 80); }
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    try { localStorage.setItem('flowdesigner.autosave', JSON.stringify({ doc, path: currentPath })); } catch (_) { /* quota */ }
  }, 600);
}
function clearAutosave() { clearTimeout(autosaveTimer); try { localStorage.removeItem('flowdesigner.autosave'); } catch (_) {} }
function setDirty(v) {
  if (dirty !== v) { dirty = v; if (bridge) bridge.setDirty(v); }
  updateTitle();
}
function docTitle() { return currentPath ? currentPath.split(/[\\/]/).pop().replace(/\.(flow|json)$/i, '') : 'Senza titolo'; }
function updateTitle() {
  const t = docTitle();
  $('#docName').textContent = t + (dirty ? ' • non salvato' : '');
  const full = `${t}${dirty ? ' *' : ''} – FlowDesigner`;
  if (bridge) bridge.setTitle(full);
}

/* =====================================================================
   SELEZIONE E COMANDI
   ===================================================================== */
function setSelection(ids) {
  sel = new Set(ids);
  renderOverlay(); updateStatus(); renderPanel();
}
function addNodeAt(type, cx, cy, opts = {}) {
  const n = makeNode(type, 0, 0);
  n.x = snapV(cx - n.w / 2); n.y = snapV(cy - n.h / 2);
  if (!opts.noUndo) pushUndo();
  if (isContainerType(type)) doc.nodes.unshift(n); else doc.nodes.push(n);
  if (!opts.keepSel) setSelection([n.id]);
  changed();
  return n;
}
function viewCenter() {
  const r = wrap.getBoundingClientRect();
  return toWorld(r.left + r.width / 2, r.top + r.height / 2);
}
function addNodeCentered(type) {
  let c = viewCenter();
  const s = SHAPES[type];
  for (let i = 0; i < 30; i++) {
    const x = snapV(c.x - s.w / 2), y = snapV(c.y - s.h / 2);
    if (!doc.nodes.some(n => Math.abs(n.x - x) < 10 && Math.abs(n.y - y) < 10)) break;
    c = { x: c.x + 20, y: c.y + 20 };
  }
  addNodeAt(type, c.x, c.y);
}
function deleteSelection() {
  if (!sel.size) return;
  pushUndo();
  const ids = new Set(sel);
  doc.nodes = doc.nodes.filter(n => !ids.has(n.id));
  doc.edges = doc.edges.filter(e => !ids.has(e.id) && !ids.has(e.from) && !ids.has(e.to));
  setSelection([]);
  changed();
}
function copySelection() {
  const nodes = selNodes();
  if (!nodes.length) return false;
  const ids = new Set(nodes.map(n => n.id));
  clipboard = { nodes: JSON.parse(JSON.stringify(nodes)), edges: JSON.parse(JSON.stringify(doc.edges.filter(e => ids.has(e.from) && ids.has(e.to)))) };
  pasteCount = 0;
  return true;
}
function pasteClipboard(offset) {
  if (!clipboard) return;
  pasteCount++;
  const off = offset ?? 20 * pasteCount;
  pushUndo();
  const map = {};
  const newIds = [];
  for (const n of clipboard.nodes) {
    const c = { ...JSON.parse(JSON.stringify(n)), id: uid(), x: n.x + off, y: n.y + off };
    map[n.id] = c.id; newIds.push(c.id);
    if (isContainerType(c.type)) doc.nodes.unshift(c); else doc.nodes.push(c);
  }
  for (const e of clipboard.edges) doc.edges.push({ ...e, id: uid(), from: map[e.from], to: map[e.to] });
  setSelection(newIds);
  changed();
}
function duplicate() {
  const keep = clipboard, kc = pasteCount;
  if (copySelection()) { pasteClipboard(20); clipboard = keep; pasteCount = kc; }
}
function arrange(front) {
  const ids = sel;
  if (!ids.size) return;
  pushUndo();
  const a = doc.nodes.filter(n => ids.has(n.id)), b = doc.nodes.filter(n => !ids.has(n.id));
  doc.nodes = front ? [...b, ...a] : [...a, ...b];
  const ea = doc.edges.filter(e => ids.has(e.id)), eb = doc.edges.filter(e => !ids.has(e.id));
  doc.edges = front ? [...eb, ...ea] : [...ea, ...eb];
  changed();
}
function alignNodes(mode) {
  const ns = selNodes();
  if (ns.length < 2) return;
  pushUndo();
  const b = bounds(ns, []);
  for (const n of ns) {
    if (mode === 'left') n.x = b.x;
    if (mode === 'right') n.x = b.x + b.w - n.w;
    if (mode === 'centerH') n.x = r2(b.x + b.w / 2 - n.w / 2);
    if (mode === 'top') n.y = b.y;
    if (mode === 'bottom') n.y = b.y + b.h - n.h;
    if (mode === 'middle') n.y = r2(b.y + b.h / 2 - n.h / 2);
  }
  changed(); renderPanel();
}
function distribute(axis) {
  const ns = selNodes();
  if (ns.length < 3) return;
  pushUndo();
  const X = axis === 'h' ? 'x' : 'y', W = axis === 'h' ? 'w' : 'h';
  ns.sort((a, b) => a[X] - b[X]);
  const start = ns[0][X], end = Math.max(...ns.map(n => n[X] + n[W]));
  const sum = ns.reduce((s, n) => s + n[W], 0);
  const gap = (end - start - sum) / (ns.length - 1);
  let cur = start;
  for (const n of ns) { n[X] = r2(cur); cur += n[W] + gap; }
  changed(); renderPanel();
}
function zoomAt(k, sx, sy) {
  k = clamp(k, 0.1, 4);
  const r = wrap.getBoundingClientRect();
  if (sx === undefined) { sx = r.width / 2; sy = r.height / 2; }
  const wx = (sx - view.x) / view.k, wy = (sy - view.y) / view.k;
  view.k = k; view.x = sx - wx * k; view.y = sy - wy * k;
  applyView(); renderOverlay();
}
function fitView() {
  const b = bounds(doc.nodes, doc.edges);
  const r = wrap.getBoundingClientRect();
  if (!b) { view = { x: r.width / 2, y: r.height / 2, k: 1 }; applyView(); return; }
  const k = clamp(Math.min((r.width - 100) / b.w, (r.height - 100) / b.h), 0.1, 1.5);
  view.k = k; view.x = r.width / 2 - (b.x + b.w / 2) * k; view.y = r.height / 2 - (b.y + b.h / 2) * k;
  applyView(); renderOverlay();
}
function nodeAt(pt, exclude) {
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    const n = doc.nodes[i];
    if (n.id === exclude) continue;
    if (pt.x >= n.x && pt.x <= n.x + n.w && pt.y >= n.y && pt.y <= n.y + n.h) return n;
  }
  return null;
}
function inside(c, n) { return n.id !== c.id && n.x >= c.x && n.y >= c.y && n.x + n.w <= c.x + c.w && n.y + n.h <= c.y + c.h; }

/* =====================================================================
   INTERAZIONE CON IL MOUSE
   ===================================================================== */
wrap.addEventListener('pointerdown', e => {
  hideMenu();
  if (editing) commitEdit();
  wrap.focus({ preventScroll: true });
  const w = toWorld(e.clientX, e.clientY);
  if (e.button === 1 || (e.button === 0 && spaceDown)) {
    e.preventDefault();
    drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
    wrap.classList.add('panning');
    return;
  }
  if (e.button !== 0) return;
  const t = e.target;
  const handle = t.closest('[data-handle]');
  const port = t.closest('[data-port]');
  const end = t.closest('[data-end]');
  const edgeEl = t.closest('.edge');
  const nodeEl = t.closest('.node');
  const additive = e.shiftKey || e.ctrlKey;

  if (handle) {
    const n = selNodes()[0];
    drag = { mode: 'resize', dir: handle.dataset.handle, id: n.id, orig: { x: n.x, y: n.y, w: n.w, h: n.h }, start: w, moved: false };
    return;
  }
  if (port) {
    const n = getNode(port.dataset.node);
    drag = { mode: 'connect', from: n.id, port: port.dataset.port, anchor: portPoint(n, port.dataset.port), cur: w, target: null, targetPort: null };
    renderOverlay();
    return;
  }
  if (end) {
    const ed = selEdges()[0];
    const g = computeEdge(ed);
    drag = { mode: 'edgeEnd', id: ed.id, end: end.dataset.end, anchor: end.dataset.end === 'to' ? g.p1 : g.p2, cur: w, target: null, targetPort: null };
    renderOverlay();
    return;
  }
  if (edgeEl) {
    const id = edgeEl.dataset.id;
    if (additive) { const s = new Set(sel); s.has(id) ? s.delete(id) : s.add(id); setSelection(s); }
    else setSelection([id]);
    return;
  }
  if (nodeEl) {
    const id = nodeEl.dataset.id;
    const wasSel = sel.has(id);
    if (additive) { const s = new Set(sel); s.has(id) ? s.delete(id) : s.add(id); setSelection(s); if (!sel.has(id)) return; }
    else if (!wasSel) setSelection([id]);
    // forme da spostare: selezione + contenuto dei contenitori
    const moving = new Set(selNodes().map(n => n.id));
    for (const c of selNodes()) if (isContainerType(c.type)) for (const n of doc.nodes) if (inside(c, n)) moving.add(n.id);
    const orig = {};
    for (const id2 of moving) { const n = getNode(id2); orig[id2] = { x: n.x, y: n.y }; }
    drag = { mode: 'move', primary: id, orig, start: w, sx: e.clientX, sy: e.clientY, moved: false, wasSel, additive };
    return;
  }
  if (!additive && sel.size) setSelection([]);
  drag = { mode: 'rubber', start: w, cur: w, base: new Set(sel) };
});

window.addEventListener('pointermove', e => {
  const w = toWorld(e.clientX, e.clientY);
  if (e.target.closest && e.target.closest('#canvasWrap')) $('#statusPos').textContent = `x ${Math.round(w.x)} · y ${Math.round(w.y)}`;
  if (!drag) {
    if (pd) return paletteMove(e);
    const t = e.target;
    let h = null;
    if (t.closest) {
      const p = t.closest('[data-port]');
      const n = t.closest('.node');
      h = p ? p.dataset.node : n ? n.dataset.id : null;
    }
    if (!h && hoverId) {
      // tolleranza: mantiene i punti di collegamento visibili vicino al bordo
      const n = getNode(hoverId), m = 26 / view.k;
      if (n && w.x > n.x - m && w.x < n.x + n.w + m && w.y > n.y - m && w.y < n.y + n.h + m && !(e.target.closest && e.target.closest('#palette,#props,#toolbar'))) h = hoverId;
    }
    if (h !== hoverId) { hoverId = h; renderOverlay(); }
    return;
  }
  switch (drag.mode) {
    case 'pan':
      view.x = drag.vx + e.clientX - drag.sx; view.y = drag.vy + e.clientY - drag.sy;
      applyView();
      break;
    case 'move': {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 3) return;
      if (!drag.moved) { pushUndo(); drag.moved = true; }
      const po = drag.orig[drag.primary];
      const nx = snapV(po.x + w.x - drag.start.x), ny = snapV(po.y + w.y - drag.start.y);
      const dx = nx - po.x, dy = ny - po.y;
      for (const [id, o] of Object.entries(drag.orig)) { const n = getNode(id); n.x = o.x + dx; n.y = o.y + dy; }
      renderContent(); renderOverlay();
      break;
    }
    case 'resize': {
      const n = getNode(drag.id), o = drag.orig, dir = drag.dir;
      if (!drag.moved) { pushUndo(); drag.moved = true; }
      const dx = w.x - drag.start.x, dy = w.y - drag.start.y;
      let x = o.x, y = o.y, W = o.w, H = o.h;
      if (dir.includes('e')) W = snapV(o.x + o.w + dx) - x;
      if (dir.includes('s')) H = snapV(o.y + o.h + dy) - y;
      if (dir.includes('w')) { const nx = snapV(o.x + dx); W = o.x + o.w - nx; x = nx; }
      if (dir.includes('n')) { const ny = snapV(o.y + dy); H = o.y + o.h - ny; y = ny; }
      if (e.shiftKey && dir.length === 2) { const ratio = o.w / o.h; if (W / H > ratio) H = W / ratio; else W = H * ratio; if (dir.includes('w')) x = o.x + o.w - W; if (dir.includes('n')) y = o.y + o.h - H; }
      const mw = SHAPES[n.type].minW || MIN_SIZE, mh = SHAPES[n.type].minH || MIN_SIZE;
      if (W < mw) { if (dir.includes('w')) x = o.x + o.w - mw; W = mw; }
      if (H < mh) { if (dir.includes('n')) y = o.y + o.h - mh; H = mh; }
      Object.assign(n, { x: r2(x), y: r2(y), w: r2(W), h: r2(H) });
      renderContent(); renderOverlay();
      break;
    }
    case 'connect':
    case 'edgeEnd': {
      drag.cur = w;
      let excl = drag.mode === 'connect' ? drag.from : null;
      if (drag.mode === 'edgeEnd') { const ed = getEdge(drag.id); excl = drag.end === 'to' ? ed.from : ed.to; }
      const t = nodeAt(w, excl);
      drag.target = t ? t.id : null;
      drag.targetPort = t ? nearestPort(t, w, 18 / view.k) : null;
      renderOverlay();
      break;
    }
    case 'rubber': {
      drag.cur = w;
      const r = rectFrom(drag.start, w);
      const s = new Set(drag.base);
      for (const n of doc.nodes) if (n.x >= r.x && n.y >= r.y && n.x + n.w <= r.x + r.w && n.y + n.h <= r.y + r.h) s.add(n.id);
      for (const ed of doc.edges) if (s.has(ed.from) && s.has(ed.to)) s.add(ed.id);
      sel = s;
      renderOverlay(); updateStatus();
      break;
    }
  }
});

window.addEventListener('pointerup', e => {
  if (pd) return paletteUp(e);
  if (!drag) return;
  const d = drag;
  drag = null;
  wrap.classList.remove('panning');
  switch (d.mode) {
    case 'move':
      if (d.moved) { changed(); renderPanel(); }
      else if (d.wasSel && !d.additive && sel.size > 1) setSelection([d.primary]);
      break;
    case 'resize':
      if (d.moved) { changed(); renderPanel(); }
      break;
    case 'connect': {
      const src = getNode(d.from);
      if (d.target) {
        pushUndo();
        const ed = normalizeEdge({ id: uid(), from: d.from, to: d.target, fromPort: d.port, toPort: d.targetPort });
        doc.edges.push(ed);
        setSelection([ed.id]);
        changed();
      } else if (Math.hypot(d.cur.x - d.anchor.x, d.cur.y - d.anchor.y) > 30 / view.k) {
        // trascinato nel vuoto: crea una nuova forma collegata
        pushUndo();
        let type = src.type;
        if (isContainerType(type) || SHAPES[type].labelBelow || SHAPES[type].noText || ['text', 'note', 'callout', 'terminal', 'decision', 'connector', 'offpage', 'phaseSep'].includes(type)) type = 'process';
        const n = makeNode(type, 0, 0);
        if (type === src.type) { n.fill = src.fill; n.stroke = src.stroke; n.fontColor = src.fontColor; }
        const side = OPP[d.port];
        const pp = portPoint({ x: 0, y: 0, w: n.w, h: n.h }, side);
        n.x = snapV(d.cur.x - pp.x); n.y = snapV(d.cur.y - pp.y);
        doc.nodes.push(n);
        doc.edges.push(normalizeEdge({ id: uid(), from: src.id, to: n.id, fromPort: d.port, toPort: side }));
        setSelection([n.id]);
        changed();
        startEdit(n.id, true);
      } else renderOverlay();
      break;
    }
    case 'edgeEnd': {
      const ed = getEdge(d.id);
      if (d.target) {
        pushUndo();
        if (d.end === 'to') { ed.to = d.target; ed.toPort = d.targetPort; }
        else { ed.from = d.target; ed.fromPort = d.targetPort; }
        changed();
      } else renderOverlay();
      break;
    }
    case 'rubber':
      renderOverlay(); renderPanel();
      break;
  }
});

wrap.addEventListener('wheel', e => {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    const r = wrap.getBoundingClientRect();
    zoomAt(view.k * Math.exp(-e.deltaY * 0.0018), e.clientX - r.left, e.clientY - r.top);
  } else {
    const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX, dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
    view.x -= dx; view.y -= dy;
    applyView();
  }
}, { passive: false });

wrap.addEventListener('dblclick', e => {
  const t = e.target;
  const nodeEl = t.closest('.node'), edgeEl = t.closest('.edge');
  if (edgeEl) { setSelection([edgeEl.dataset.id]); startEdit(edgeEl.dataset.id); return; }
  if (nodeEl) { setSelection([nodeEl.dataset.id]); startEdit(nodeEl.dataset.id); return; }
  if (t.closest('[data-handle],[data-port]')) return;
  const w = toWorld(e.clientX, e.clientY);
  const n = addNodeAt('text', w.x, w.y);
  n.text = '';
  render();
  startEdit(n.id);
});

/* =====================================================================
   MODIFICA DEL TESTO
   ===================================================================== */
function startEdit(id, selectAll, initial) {
  const n = getNode(id), ed = n ? null : getEdge(id);
  if (!n && !ed) return;
  editing = { id, kind: n ? 'node' : 'edge', orig: n ? n.text : ed.text };
  const o = n || ed;
  textEditor.style.font = fontStr(o.fontSize * view.k, n ? o.bold : false, n ? o.italic : false);
  textEditor.style.color = o.fontColor === '#ffffff' ? '#1e293b' : o.fontColor;
  textEditor.style.textAlign = n ? o.align : 'center';
  textEditor.value = initial !== undefined ? initial : o.text;
  textEditor.style.display = 'block';
  positionEditor();
  render();
  textEditor.focus();
  if (initial !== undefined) textEditor.setSelectionRange(textEditor.value.length, textEditor.value.length);
  else textEditor.select();
}
function positionEditor() {
  if (!editing) return;
  const k = view.k;
  let x, y, w, h;
  if (editing.kind === 'node') {
    const n = getNode(editing.id); if (!n) return;
    let tb = nodeTextBox(n);
    if (SHAPES[n.type].vertical || SHAPES[n.type].compartments) tb = { x: 4, y: 4, w: n.w - 8, h: n.h - 8 };
    w = Math.max(80, tb.w * k); h = Math.max(n.fontSize * 1.6 * k, tb.h * k);
    x = (n.x + tb.x + tb.w / 2) * k + view.x - w / 2;
    y = (n.y + tb.y + tb.h / 2) * k + view.y - h / 2;
  } else {
    const ed = getEdge(editing.id), g = computeEdge(ed); if (!g) return;
    w = 180 * k; h = Math.max(ed.fontSize * 1.6 * k, 44 * k);
    x = g.mid.x * k + view.x - w / 2; y = g.mid.y * k + view.y - h / 2;
  }
  Object.assign(textEditor.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
}
function commitEdit(cancel) {
  if (!editing) return;
  const ed = editing;
  editing = null;
  textEditor.style.display = 'none';
  const o = ed.kind === 'node' ? getNode(ed.id) : getEdge(ed.id);
  const val = textEditor.value.replace(/\s+$/, '');
  if (o && ed.kind === 'node' && o.type === 'text' && (cancel ? ed.orig : val) === '') {
    doc.nodes = doc.nodes.filter(n => n.id !== o.id);
    sel.delete(o.id);
    changed();
  } else if (o && !cancel && val !== ed.orig) {
    pushUndo();
    o.text = val;
    if (ed.kind === 'node') fitCompartments(o);
    changed();
  } else render();
  renderPanel();
  wrap.focus({ preventScroll: true });
}
textEditor.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') { e.preventDefault(); commitEdit(true); }
  else if (e.key === 'Enter' && (e.ctrlKey || (!e.shiftKey && editing && editing.kind === 'edge'))) { e.preventDefault(); commitEdit(); }
  else if (e.key === 'Tab') { e.preventDefault(); commitEdit(); }
});
textEditor.addEventListener('blur', () => { if (editing) commitEdit(); });

/* =====================================================================
   PANNELLO PROPRIETÀ
   ===================================================================== */
const propsEl = $('#props');
function swatchRow(prop, list, value) {
  return `<div class="swatches">${list.map(c => `<div class="sw${c === 'none' ? ' none' : ''}${c === value ? ' on' : ''}" data-set="${prop}" data-val="${c}" style="${c === 'none' ? '' : 'background:' + c}" title="${c === 'none' ? 'Nessuno' : c}"></div>`).join('')}</div>`;
}
function colorRow(prop, value, label) {
  const v = /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff';
  return `<div class="row"><label>${label}</label><div class="grow color-row"><label class="color-pick" title="Colore personalizzato"><span class="chip" style="background:${value === 'none' ? 'transparent' : value}"></span><input type="color" data-prop="${prop}" value="${v}"></label><span class="color-hex">${value === 'none' ? 'nessuno' : value}</span></div></div>`;
}
function segBtns(prop, opts, value) {
  return `<div class="btn-row grow">${opts.map(([v, ic, tip]) => `<button data-set="${prop}" data-val="${v}" class="${String(value) === String(v) ? 'on' : ''}" title="${tip}">${icon(ic, 16)}</button>`).join('')}</div>`;
}
function sw(prop, on) { return `<button class="switch${on ? ' on' : ''}" data-set="${prop}" data-val="${!on}"></button>`; }
function same(arr, key) { const v = arr[0][key]; return arr.every(o => o[key] === v) ? v : undefined; }

function renderPanel() {
  const ns = selNodes(), es = selEdges();
  let h = '';
  if (!ns.length && !es.length) {
    h += `<div class="p-head"><div class="ph-ic">${icon('shapes', 20)}</div><div><div class="ph-t">Diagramma</div><div class="ph-s">${doc.nodes.length} forme · ${doc.edges.length} collegamenti</div></div></div>`;
    h += `<div class="p-section"><div class="p-title">Foglio</div>
      <div class="toggle-line"><span>Mostra griglia</span>${sw('app.grid', settings.grid)}</div>
      <div class="toggle-line"><span>Aggancia alla griglia</span>${sw('app.snap', settings.snap)}</div></div>`;
    h += `<div class="p-section"><div class="p-title">Come si usa</div><div class="tips">
      <div>Trascina una forma dalla barra a sinistra, oppure cliccala.</div>
      <div>Passa sopra una forma e trascina un <b>punto blu</b> su un'altra forma per collegarle. Rilascia nel vuoto per creare una nuova forma già collegata.</div>
      <div>Doppio clic su forma o freccia per scrivere. Doppio clic sul foglio per un testo libero.</div>
      <div><kbd>Ctrl</kbd>+<kbd>D</kbd> duplica · <kbd>Canc</kbd> elimina · <kbd>Ctrl</kbd>+<kbd>Z</kbd> annulla</div>
      <div><kbd>Maiusc</kbd>+clic per selezioni multiple, oppure trascina un riquadro nel vuoto.</div>
      <div><kbd>Ctrl</kbd>+<kbd>P</kbd> esporta in PDF.</div></div></div>`;
  } else if (ns.length) {
    const n = ns[0], single = ns.length === 1;
    const sname = single ? SHAPES[n.type].name : `${ns.length} forme`;
    h += `<div class="p-head"><div class="ph-ic">${icon('shapes', 20)}</div><div><div class="ph-t">${esc(sname)}</div><div class="ph-s">${single ? 'Forma selezionata' : 'Selezione multipla'}${es.length ? ` + ${es.length} collegamenti` : ''}</div></div></div>`;
    if (settings.processMode && typeof dataPanelHTML === 'function') h += dataPanelHTML(ns);
    h += `<div class="p-section"><div class="p-title">Testo</div>`;
    if (single) h += `<div class="row"><textarea class="ta" data-prop="n.text" placeholder="Scrivi il testo…">${esc(n.text)}</textarea></div>`;
    h += `<div class="row"><label>Dimensione</label><div class="grow"><input class="num" type="number" min="6" max="96" data-prop="n.fontSize" value="${same(ns, 'fontSize') ?? ''}"></div></div>`;
    h += `<div class="row"><label>Stile</label><div class="btn-row grow">
        <button data-set="n.bold" data-val="${!n.bold}" class="${n.bold ? 'on' : ''}" title="Grassetto (Ctrl+B)">${icon('bold', 16)}</button>
        <button data-set="n.italic" data-val="${!n.italic}" class="${n.italic ? 'on' : ''}" title="Corsivo (Ctrl+I)">${icon('italic', 16)}</button>
        <button data-set="n.underline" data-val="${!n.underline}" class="${n.underline ? 'on' : ''}" title="Sottolineato (Ctrl+U)">${icon('underline', 16)}</button></div></div>`;
    h += `<div class="row"><label>Allinea</label>${segBtns('n.align', [['left', 'alignLeft', 'Sinistra'], ['center', 'alignCenter', 'Centro'], ['right', 'alignRight', 'Destra']], n.align)}</div>`;
    h += `<div class="row"><label>Verticale</label>${segBtns('n.vAlign', [['top', 'vTop', 'In alto'], ['middle', 'vMiddle', 'Al centro'], ['bottom', 'vBottom', 'In basso']], n.vAlign)}</div>`;
    h += colorRow('n.fontColor', n.fontColor, 'Colore') + swatchRow('n.fontColor', TEXT_SW, n.fontColor);
    h += `</div>`;

    h += `<div class="p-section"><div class="p-title">Stili rapidi</div><div class="styles">${QUICK_STYLES.map((q, i) => `<div class="style-tile" data-style="${i}" style="background:${q.fill};border-color:${q.stroke};color:${q.fontColor}">Aa</div>`).join('')}</div></div>`;

    h += `<div class="p-section"><div class="p-title">Riempimento</div>${colorRow('n.fill', n.fill, 'Colore')}${swatchRow('n.fill', FILL_SW, n.fill)}</div>`;
    h += `<div class="p-section"><div class="p-title">Bordo</div>${colorRow('n.stroke', n.stroke, 'Colore')}${swatchRow('n.stroke', STROKE_SW, n.stroke)}
      <div class="row" style="margin-top:10px"><label>Spessore</label><div class="grow"><input type="range" min="0" max="8" step="0.5" data-prop="n.strokeWidth" value="${n.strokeWidth}"></div></div>
      <div class="toggle-line"><span>Tratteggiato</span>${sw('n.dashed', n.dashed)}</div>
      <div class="toggle-line"><span>Ombra</span>${sw('n.shadow', n.shadow)}</div></div>`;
    if (single) {
      h += `<div class="p-section"><div class="p-title">Posizione e dimensioni</div><div class="grid2">
        <div class="mini"><span>X</span><input class="num" type="number" data-prop="n.x" value="${Math.round(n.x)}"></div>
        <div class="mini"><span>Y</span><input class="num" type="number" data-prop="n.y" value="${Math.round(n.y)}"></div>
        <div class="mini"><span>L</span><input class="num" type="number" min="${MIN_SIZE}" data-prop="n.w" value="${Math.round(n.w)}"></div>
        <div class="mini"><span>A</span><input class="num" type="number" min="${MIN_SIZE}" data-prop="n.h" value="${Math.round(n.h)}"></div></div></div>`;
    }
    if (ns.length > 1) {
      h += `<div class="p-section"><div class="p-title">Allinea e distribuisci</div>
        <div class="btn-row" style="margin-bottom:6px">
          <button data-action="align:left" title="Allinea a sinistra">${icon('aLeft', 16)}</button>
          <button data-action="align:centerH" title="Centra orizzontalmente">${icon('aCenterH', 16)}</button>
          <button data-action="align:right" title="Allinea a destra">${icon('aRight', 16)}</button>
          <button data-action="align:top" title="Allinea in alto">${icon('aTop', 16)}</button>
          <button data-action="align:middle" title="Centra verticalmente">${icon('aMiddle', 16)}</button>
          <button data-action="align:bottom" title="Allinea in basso">${icon('aBottom', 16)}</button></div>
        <div class="btn-row"><button data-action="dist:h" title="Distribuisci orizzontalmente" ${ns.length < 3 ? 'disabled' : ''}>${icon('distH', 16)}</button><button data-action="dist:v" title="Distribuisci verticalmente" ${ns.length < 3 ? 'disabled' : ''}>${icon('distV', 16)}</button></div></div>`;
    }
    if (!settings.processMode && typeof dataPanelHTML === 'function') h += dataPanelHTML(ns);
    h += actionsSection(single);
  } else {
    const e = es[0], single = es.length === 1;
    h += `<div class="p-head"><div class="ph-ic">${icon('edgeOrtho', 20)}</div><div><div class="ph-t">${single ? 'Collegamento' : es.length + ' collegamenti'}</div><div class="ph-s">${single ? esc((getNode(e.from)?.text || '…').slice(0, 14) + ' → ' + (getNode(e.to)?.text || '…').slice(0, 14)) : 'Selezione multipla'}</div></div></div>`;
    if (single) h += `<div class="p-section"><div class="p-title">Etichetta</div><div class="row"><textarea class="ta" data-prop="e.text" placeholder="es. Sì / No">${esc(e.text)}</textarea></div>
      <div class="row"><label>Dimensione</label><div class="grow"><input class="num" type="number" min="6" max="72" data-prop="e.fontSize" value="${e.fontSize}"></div></div></div>`;
    h += `<div class="p-section"><div class="p-title">Linea</div>
      <div class="row"><label>Tracciato</label>${segBtns('e.style', [['orthogonal', 'edgeOrtho', 'Ad angolo'], ['straight', 'edgeStraight', 'Diritto'], ['curve', 'edgeCurve', 'Curvo']], e.style)}</div>
      ${colorRow('e.stroke', e.stroke, 'Colore')}${swatchRow('e.stroke', STROKE_SW.filter(c => c !== 'none' && c !== '#ffffff'), e.stroke)}
      <div class="row" style="margin-top:10px"><label>Spessore</label><div class="grow"><input type="range" min="0.5" max="8" step="0.5" data-prop="e.strokeWidth" value="${e.strokeWidth}"></div></div>
      <div class="toggle-line"><span>Tratteggiato</span>${sw('e.dashed', e.dashed)}</div></div>`;
    h += `<div class="p-section"><div class="p-title">Estremità</div>
      <div class="row"><label>Inizio</label><div class="grow"><select class="sel" data-prop="e.arrowStart">${arrowOptions(e.arrowStart)}</select></div></div>
      <div class="row"><label>Fine</label><div class="grow"><select class="sel" data-prop="e.arrowEnd">${arrowOptions(e.arrowEnd)}</select></div></div></div>`;
    h += `<div class="p-section"><div class="p-title">Tipo di collegamento</div><div class="presets">${EDGE_PRESETS.map(([l], i) => `<button class="preset" data-preset="${i}">${l}</button>`).join('')}</div></div>`;
    h += `<div class="p-section"><div class="p-title">Azioni</div><div class="action-list">
      <button class="act" data-action="reverse">${icon('redo', 15)}Inverti</button>
      <button class="act" data-action="autoPorts">${icon('fit', 15)}Punti auto</button>
      <button class="act" data-action="front">${icon('front', 15)}Primo piano</button>
      <button class="act danger" data-action="delete">${icon('trash', 15)}Elimina</button></div></div>`;
  }
  propsEl.innerHTML = h;
}
function actionsSection(single) {
  return `<div class="p-section"><div class="p-title">Azioni</div><div class="action-list">
    ${single ? `<button class="act" data-action="edit">${icon('edit', 15)}Modifica testo</button>` : ''}
    <button class="act" data-action="duplicate">${icon('copy', 15)}Duplica</button>
    <button class="act" data-action="front">${icon('front', 15)}Primo piano</button>
    <button class="act" data-action="back">${icon('back', 15)}In fondo</button>
    <button class="act danger" data-action="delete">${icon('trash', 15)}Elimina</button></div></div>`;
}
function applyProp(prop, raw, undoKey) {
  const [scope, key] = prop.split('.');
  if (scope === 'd') {
    const ns = selNodes();
    if (!ns.length) return;
    pushUndo(undoKey || 'data:' + key + ':' + [...sel].join());
    for (const n of ns) {
      if (!n.data) n.data = {};
      const m = key.match(/^(fk|fv):(\d+)$/);
      if (m) { const f = (n.data.fields = n.data.fields || []); if (f[+m[2]]) f[+m[2]][m[1] === 'fk' ? 'k' : 'v'] = raw; }
      else if (raw === '' || raw === null) delete n.data[key];
      else n.data[key] = raw;
    }
    changed();
    return;
  }
  if (scope === 'app') {
    settings[key] = raw === true || raw === 'true';
    syncToggles(); renderPanel();
    return;
  }
  const targets = scope === 'n' ? selNodes() : selEdges();
  if (!targets.length) return;
  let v = raw;
  if (v === 'true') v = true; else if (v === 'false') v = false;
  if (['fontSize', 'strokeWidth', 'x', 'y', 'w', 'h'].includes(key)) {
    v = parseFloat(v);
    if (isNaN(v)) return;
    if (key === 'w' || key === 'h') v = Math.max(MIN_SIZE, v);
    if (key === 'fontSize') v = clamp(v, 4, 200);
  }
  pushUndo(undoKey || 'prop:' + prop + ':' + [...sel].join());
  for (const t of targets) { t[key] = v; if (scope === 'n' && (key === 'text' || key === 'fontSize' || key === 'w')) fitCompartments(t); }
  if (scope === 'e' && key !== 'text') edgeDefaults[key] = v;
  changed();
}
propsEl.addEventListener('input', e => {
  const el = e.target.closest('[data-prop]');
  if (!el) return;
  applyProp(el.dataset.prop, el.value);
  if (el.type === 'color') { const row = el.closest('.color-row'); row.querySelector('.chip').style.background = el.value; row.querySelector('.color-hex').textContent = el.value; }
});
propsEl.addEventListener('change', e => {
  const el = e.target.closest('[data-prop]');
  if (el && (el.type === 'color' || el.tagName === 'SELECT')) renderPanel();
});
propsEl.addEventListener('click', e => {
  const s = e.target.closest('[data-set]');
  if (s) { applyProp(s.dataset.set, s.dataset.val, 'click' + Math.random()); renderPanel(); return; }
  const pr = e.target.closest('[data-preset]');
  if (pr) { pushUndo(); for (const ed of selEdges()) Object.assign(ed, EDGE_PRESETS[+pr.dataset.preset][1]); changed(); renderPanel(); return; }
  const st = e.target.closest('[data-style]');
  if (st) {
    const q = QUICK_STYLES[+st.dataset.style];
    pushUndo();
    for (const n of selNodes()) Object.assign(n, q);
    changed(); renderPanel(); return;
  }
  const a = e.target.closest('[data-action]');
  if (a) runAction(a.dataset.action);
});
propsEl.addEventListener('keydown', e => e.stopPropagation());

function runAction(a) {
  if (a.startsWith('align:')) return alignNodes(a.slice(6));
  if (a.startsWith('dist:')) return distribute(a.slice(5));
  switch (a) {
    case 'edit': { const n = selNodes()[0] || selEdges()[0]; if (n) startEdit(n.id); break; }
    case 'duplicate': duplicate(); break;
    case 'front': arrange(true); break;
    case 'back': arrange(false); break;
    case 'delete': deleteSelection(); break;
    case 'reverse': pushUndo(); for (const ed of selEdges()) { [ed.from, ed.to] = [ed.to, ed.from]; [ed.fromPort, ed.toPort] = [ed.toPort, ed.fromPort]; } changed(); break;
    case 'autoPorts': pushUndo(); for (const ed of selEdges()) { ed.fromPort = null; ed.toPort = null; } changed(); break;
    case 'addField': pushUndo(); for (const n of selNodes()) { n.data.fields = n.data.fields || []; n.data.fields.push({ k: '', v: '' }); } changed(); renderPanel(); break;
    default:
      if (a.startsWith('delField:')) { const i = +a.slice(9); pushUndo(); for (const n of selNodes()) if (n.data.fields) n.data.fields.splice(i, 1); changed(); renderPanel(); }
  }
}

/* =====================================================================
   PALETTE
   ===================================================================== */
function shapePreview(type) {
  const s = SHAPES[type];
  const maxW = 44, maxH = 32;
  const sc = Math.min(maxW / s.w, maxH / s.h);
  let w = s.w * sc, h = s.h * sc;
  if (type === 'actor') { w = 16; h = 30; }
  const n = normalizeNode({ type, w, h, strokeWidth: 1.4, text: '' });
  if (type === 'text') return `<svg viewBox="0 0 46 34"><text x="23" y="22" text-anchor="middle" font-family="${FONT}" font-size="15" font-weight="600" fill="#334155">Aa</text></svg>`;
  let extra = '';
  if (s.compartments) extra = `<path d="M0 ${r2(h * 0.32)} H${r2(w)} M0 ${r2(h * 0.66)} H${r2(w)}" stroke="${n.stroke}" stroke-width="1" fill="none"/><rect x="0.5" y="0.5" width="${r2(w - 1)}" height="${r2(h * 0.32 - 0.5)}" fill="${n.stroke}" fill-opacity=".12"/>`;
  return `<svg viewBox="-1 -1 46 34"><g transform="translate(${r2((44 - w) / 2)} ${r2((32 - h) / 2)})">${fixAttrs(s.draw(w, h, shapeAttrs(n), n))}${extra}</g></svg>`;
}
let collapsed;
try { collapsed = new Set(JSON.parse(localStorage.getItem('flowdesigner.collapsed') || 'null') || ['it', 'uml', 'bpmn', 'swe', 'other']); } catch (_) { collapsed = new Set(['it', 'uml', 'bpmn', 'swe', 'other']); }
function renderPalette(filter) {
  const f = (filter || '').trim().toLowerCase();
  let h = '';
  for (const c of CATS) {
    const items = Object.entries(SHAPES).filter(([, s]) => s.cat === c.id && (!f || s.name.toLowerCase().includes(f)));
    if (!items.length) continue;
    h += `<div class="cat${collapsed.has(c.id) && !f ? ' collapsed' : ''}" data-cat="${c.id}"><div class="cat-head"><span>${c.name}</span>${icon('chevron', 14)}</div><div class="cat-grid">`;
    h += items.map(([k, s]) => `<div class="shape-tile" data-type="${k}" title="${s.name}">${shapePreview(k)}<span>${s.name}</span></div>`).join('');
    h += `</div></div>`;
  }
  $('#paletteList').innerHTML = h || '<div style="padding:12px;color:var(--muted)">Nessuna forma trovata</div>';
}
$('#shapeSearch').addEventListener('input', e => renderPalette(e.target.value));
$('#shapeSearch').addEventListener('keydown', e => e.stopPropagation());
let pd = null;
$('#paletteList').addEventListener('pointerdown', e => {
  const head = e.target.closest('.cat-head');
  if (head) { const id = head.parentElement.dataset.cat; collapsed.has(id) ? collapsed.delete(id) : collapsed.add(id); head.parentElement.classList.toggle('collapsed'); try { localStorage.setItem('flowdesigner.collapsed', JSON.stringify([...collapsed])); } catch (_) {} return; }
  const t = e.target.closest('.shape-tile');
  if (!t || e.button !== 0) return;
  e.preventDefault();
  pd = { type: t.dataset.type, sx: e.clientX, sy: e.clientY, ghost: null };
});
function paletteMove(e) {
  if (!pd.ghost && Math.hypot(e.clientX - pd.sx, e.clientY - pd.sy) > 4) {
    const s = SHAPES[pd.type];
    const n = makeNode(pd.type, 0, 0);
    const g = document.createElement('div');
    g.className = 'drag-ghost';
    const k = view.k;
    g.innerHTML = `<svg width="${s.w * k + 4}" height="${s.h * k + 4}" viewBox="-2 -2 ${s.w + 4} ${s.h + 4}" style="overflow:visible">${nodeSVG(n, false)}</svg>`;
    document.body.appendChild(g);
    pd.ghost = g; pd.w = s.w * k; pd.h = s.h * k;
  }
  if (pd.ghost) { pd.ghost.style.left = (e.clientX - pd.w / 2) + 'px'; pd.ghost.style.top = (e.clientY - pd.h / 2) + 'px'; }
}
function paletteUp(e) {
  const p = pd; pd = null;
  if (p.ghost) {
    p.ghost.remove();
    const r = wrap.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      const w = toWorld(e.clientX, e.clientY);
      addNodeAt(p.type, w.x, w.y);
    }
  } else if (e.target.closest && e.target.closest('.shape-tile')) addNodeCentered(p.type);
}

/* =====================================================================
   FILE
   ===================================================================== */
function serialize() { return JSON.stringify({ app: 'FlowDesigner', version: 2, meta: doc.meta || {}, nodes: doc.nodes, edges: doc.edges }, null, 1); }
function loadDocument(text, path) {
  let data;
  try { data = JSON.parse(text); } catch (_) { toast('Il file non è un diagramma valido.'); return false; }
  if (!data || !Array.isArray(data.nodes)) { toast('Il file non è un diagramma valido.'); return false; }
  doc = { meta: data.meta || {}, nodes: data.nodes.filter(n => SHAPES[n.type]).map(normalizeNode), edges: (data.edges || []).map(normalizeEdge) };
  doc.edges = doc.edges.filter(e => getNode(e.from) && getNode(e.to));
  currentPath = path || null;
  undoStack.length = 0; redoStack.length = 0;
  sel = new Set();
  dirty = true; setDirty(false);
  render(); renderPanel(); fitView();
  if (settings.processMode) renderDrawer();
  return true;
}
/* Finestra di conferma dentro la pagina */
function askDialog({ title, text, ok = 'OK', cancel = 'Annulla', danger = false }) {
  return new Promise(resolve => {
    const back = document.createElement('div');
    back.className = 'modal-back show';
    back.innerHTML = `<div class="modal" style="width:420px"><div class="modal-head"><h2>${esc(title)}</h2></div><div class="modal-body" style="color:#475467;line-height:1.5">${esc(text)}</div><div class="modal-foot"><button class="btn ghost" data-a="0">${esc(cancel)}</button><button class="btn primary${danger ? ' danger' : ''}" data-a="1">${esc(ok)}</button></div></div>`;
    const done = v => { back.remove(); document.removeEventListener('keydown', key, true); resolve(v); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } else if (e.key === 'Enter') { e.stopPropagation(); e.preventDefault(); done(true); } };
    back.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) done(b.dataset.a === '1'); else if (e.target === back) done(false); });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(back);
    back.querySelector('[data-a="1"]').focus();
  });
}
async function confirmDiscard() {
  if (!dirty) return true;
  return askDialog({ title: 'Modifiche non salvate', text: 'Le modifiche non salvate al diagramma andranno perse. Vuoi continuare?', ok: 'Continua senza salvare', danger: true });
}
async function newDocument() {
  if (!(await confirmDiscard())) return;
  doc = { meta: {}, nodes: [], edges: [] };
  currentPath = null;
  undoStack.length = 0; redoStack.length = 0;
  sel = new Set();
  clearAutosave();
  dirty = true; setDirty(false);
  const r = wrap.getBoundingClientRect();
  view = { x: r.width / 2, y: r.height / 3, k: 1 };
  applyView(); render(); renderPanel();
  if (settings.processMode) renderDrawer();
}
async function openDocument() {
  if (!(await confirmDiscard())) return;
  if (bridge) {
    const r = await bridge.openFile();
    if (r && loadDocument(r.content, r.path)) clearAutosave();
  } else {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.flow,.json';
    inp.onchange = async () => { const f = inp.files[0]; if (f) loadDocument(await f.text(), null); };
    inp.click();
  }
}
async function saveDocument(asNew) {
  if (editing) commitEdit();
  if (bridge) {
    const p = await bridge.saveFile({ path: asNew ? null : currentPath, content: serialize(), defaultName: docTitle() });
    if (!p) return false;
    currentPath = p;
  } else if (!(await download(new Blob([serialize()], { type: 'application/json' }), docTitle() + '.json'))) return false;
  clearAutosave();
  setDirty(false);
  toast('Diagramma salvato');
  return true;
}
async function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}
function dataUrlToBlob(url) {
  const [head, b64] = url.split(',');
  const bin = atob(b64), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: (head.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream' });
}

/* =====================================================================
   ESPORTAZIONE
   ===================================================================== */
function buildExport({ selection, transparent }) {
  let nodes = doc.nodes, edges = doc.edges;
  if (selection && sel.size) {
    const ids = new Set(selNodes().map(n => n.id));
    nodes = doc.nodes.filter(n => ids.has(n.id));
    edges = doc.edges.filter(e => ids.has(e.from) && ids.has(e.to));
  }
  const b = bounds(nodes, edges);
  if (!b) return null;
  const pad = 20;
  const x = Math.floor(b.x - pad), y = Math.floor(b.y - pad), w = Math.ceil(b.w + 2 * pad), h = Math.ceil(b.h + 2 * pad);
  const prevEdit = editing; editing = null;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">`;
  s += `<defs><filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0f172a" flood-opacity="0.18"/></filter></defs>`;
  if (!transparent) s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff"/>`;
  s += nodes.map(n => nodeSVG(n, false)).join('');
  s += edges.map(e => edgeSVG(e, false)).join('');
  s += '</svg>';
  editing = prevEdit;
  return { svg: s, width: w, height: h };
}
async function svgToPng(svg, w, h, scale) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}
const exp = { format: 'pdf', landscape: true };
let previewUrl = null;
function openExport(format) {
  if (editing) commitEdit();
  if (!doc.nodes.length) { toast('Il diagramma è vuoto: aggiungi almeno una forma.'); return; }
  if (format) exp.format = format;
  $('#expSelection').checked = false;
  $('#expSelection').disabled = !selNodes().length;
  $('#expSelection').parentElement.style.opacity = selNodes().length ? 1 : 0.5;
  syncExportUI();
  $('#modalBack').classList.add('show');
}
function closeExport() { $('#modalBack').classList.remove('show'); }
function syncExportUI() {
  document.querySelectorAll('#expFormat button').forEach(b => b.classList.toggle('on', b.dataset.v === exp.format));
  document.querySelectorAll('#expOrient button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'landscape') === exp.landscape));
  document.querySelectorAll('.pdf-only').forEach(el => el.style.display = exp.format === 'pdf' ? '' : 'none');
  document.querySelectorAll('.png-only').forEach(el => el.style.display = exp.format === 'png' || (el.classList.contains('svg-only') && exp.format === 'svg') ? '' : 'none');
  if (exp.format === 'pdf') document.querySelectorAll('.page-only').forEach(el => el.style.display = $('#expPage').value === 'auto' ? 'none' : '');
  $('#expGo').textContent = 'Esporta ' + exp.format.toUpperCase();
  const hasProc = typeof hasData === 'function' && doc.nodes.some(hasData);
  $('#expAppendixRow').style.display = exp.format === 'pdf' && hasProc ? '' : 'none';
  if (!hasProc) $('#expAppendix').checked = false;
  updatePreview();
}
function updatePreview() {
  const transparent = exp.format !== 'pdf' && $('#expTransparent').checked;
  const r = buildExport({ selection: $('#expSelection').checked, transparent });
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = r ? URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' })) : null;
  const img = $('#expPreview');
  img.src = previewUrl || '';
  img.classList.toggle('transparent', transparent);
}
$('#expFormat').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { exp.format = b.dataset.v; syncExportUI(); } });
$('#expOrient').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { exp.landscape = b.dataset.v === 'landscape'; syncExportUI(); } });
['#expPage', '#expSelection', '#expTransparent'].forEach(s => $(s).addEventListener('change', syncExportUI));
$('#modalBack').addEventListener('pointerdown', e => { if (e.target.id === 'modalBack') closeExport(); });
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeExport));
$('#exportModal').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeExport(); if (e.key === 'Enter' && e.target.tagName !== 'SELECT') doExport(); });
$('#expGo').addEventListener('click', doExport);

async function doExport() {
  const transparent = exp.format !== 'pdf' && $('#expTransparent').checked;
  const r = buildExport({ selection: $('#expSelection').checked, transparent });
  if (!r) return;
  const name = docTitle();
  let out = null;
  try {
    $('#expGo').disabled = true;
    if (exp.format === 'pdf') {
      if (!bridge) {
        if (typeof webPdf !== 'function') { toast('L\'esportazione PDF non è disponibile qui.'); return; }
        out = await webPdf(r, { page: $('#expPage').value, landscape: exp.landscape, marginMm: +$('#expMargin').value, appendix: $('#expAppendix').checked, name });
        if (out) { closeExport(); }
        return;
      }
      const appendix = $('#expAppendix').checked && typeof appendixHTML === 'function' ? appendixHTML() : null;
      out = await bridge.exportPdf({ svg: r.svg, width: r.width, height: r.height, page: $('#expPage').value, landscape: exp.landscape, marginMm: +$('#expMargin').value, defaultName: name, appendix });
    } else if (exp.format === 'png') {
      const data = await svgToPng(r.svg, r.width, r.height, +$('#expScale').value);
      if (bridge) out = await bridge.exportPng({ dataUrl: data, defaultName: name });
      else { if (await download(dataUrlToBlob(data), name + '.png')) closeExport(); return; }
    } else {
      const content = '<?xml version="1.0" encoding="UTF-8"?>\n' + r.svg;
      if (bridge) out = await bridge.exportText({ content, ext: 'svg', defaultName: name, filterName: 'Immagine SVG' });
      else { if (await download(new Blob([content], { type: 'image/svg+xml' }), name + '.svg')) closeExport(); return; }
    }
  } catch (err) {
    toast('Errore durante l\'esportazione: ' + err.message);
  } finally { $('#expGo').disabled = false; }
  if (out) {
    closeExport();
    const acts = bridge ? [['Apri', () => bridge.openPath(out)], ['Mostra nella cartella', () => bridge.showInFolder(out)]] : [];
    toast(`${exp.format.toUpperCase()} esportato`, acts, 6000);
  }
}

/* =====================================================================
   TOAST, MENU CONTESTUALE
   ===================================================================== */
function toast(msg, actions = [], ms = 3000) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<span>${esc(msg)}</span>`;
  for (const [label, fn] of actions) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => { fn(); t.remove(); };
    t.appendChild(b);
  }
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), ms);
}
const menuEl = $('#ctxMenu');
function hideMenu() { menuEl.style.display = 'none'; }
wrap.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (editing) commitEdit();
  const el = e.target.closest('.node, .edge');
  if (el && !sel.has(el.dataset.id)) setSelection([el.dataset.id]);
  if (!el && sel.size && !e.target.closest('[data-handle]')) setSelection([]);
  const w = toWorld(e.clientX, e.clientY);
  const items = [];
  if (sel.size) {
    if (sel.size === 1) items.push(['edit', 'Modifica testo', 'F2', 'edit']);
    if (selNodes().length) items.push(['copy', 'Copia', 'Ctrl+C', 'copy'], ['duplicate', 'Duplica', 'Ctrl+D', 'copy']);
    items.push('-', ['front', 'Porta in primo piano', '', 'front'], ['back', 'Porta in fondo', '', 'back'], '-', ['delete', 'Elimina', 'Canc', 'trash']);
  } else {
    if (clipboard) items.push(['paste', 'Incolla qui', 'Ctrl+V', 'copy']);
    items.push(['addText', 'Aggiungi testo qui', '', 'edit'], ['selectAll', 'Seleziona tutto', 'Ctrl+A', 'check'], ['fit', 'Adatta alla finestra', '', 'fit'], '-', ['exportPdf', 'Esporta PDF…', 'Ctrl+P', 'pdf']);
  }
  menuEl.innerHTML = items.map(i => i === '-' ? '<hr>' : `<button data-m="${i[0]}">${icon(i[3], 16)}${i[1]}<span class="k">${i[2]}</span></button>`).join('');
  menuEl.style.display = 'block';
  const mw = menuEl.offsetWidth, mh = menuEl.offsetHeight;
  menuEl.style.left = Math.min(e.clientX, innerWidth - mw - 8) + 'px';
  menuEl.style.top = Math.min(e.clientY, innerHeight - mh - 8) + 'px';
  menuEl.onclick = ev => {
    const b = ev.target.closest('[data-m]'); if (!b) return;
    hideMenu();
    const m = b.dataset.m;
    if (m === 'copy') copySelection();
    else if (m === 'paste') {
      const minX = Math.min(...clipboard.nodes.map(n => n.x)), minY = Math.min(...clipboard.nodes.map(n => n.y));
      const off = { x: snapV(w.x - minX), y: snapV(w.y - minY) };
      const c = clipboard;
      clipboard = { nodes: c.nodes.map(n => ({ ...n, x: n.x + off.x, y: n.y + off.y })), edges: c.edges };
      pasteClipboard(0); clipboard = c;
    } else if (m === 'addText') { const n = addNodeAt('text', w.x, w.y); n.text = ''; render(); startEdit(n.id); }
    else if (m === 'selectAll') cmd('selectAll');
    else if (m === 'fit') fitView();
    else if (m === 'exportPdf') openExport('pdf');
    else runAction(m);
  };
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#ctxMenu')) hideMenu(); });

/* =====================================================================
   COMANDI E TASTIERA
   ===================================================================== */
function syncToggles() {
  $('#btnProcess').classList.toggle('on', settings.processMode);
  $('#drawer').classList.toggle('hidden', !settings.processMode);
  $('#btnGrid').classList.toggle('on', settings.grid);
  $('#btnSnap').classList.toggle('on', settings.snap);
  wrap.classList.toggle('grid', settings.grid);
  try { localStorage.setItem('flowdesigner.settings', JSON.stringify(settings)); } catch (_) {}
}
function cmd(c) {
  switch (c) {
    case 'new': newDocument(); break;
    case 'open': openDocument(); break;
    case 'save': saveDocument(false); break;
    case 'saveAs': saveDocument(true); break;
    case 'undo': undo(); break;
    case 'redo': redo(); break;
    case 'duplicate': duplicate(); break;
    case 'delete': deleteSelection(); break;
    case 'front': arrange(true); break;
    case 'back': arrange(false); break;
    case 'zoomIn': zoomAt(view.k * 1.2); break;
    case 'zoomOut': zoomAt(view.k / 1.2); break;
    case 'zoomReset': zoomAt(1); break;
    case 'fit': fitView(); break;
    case 'grid': settings.grid = !settings.grid; syncToggles(); renderPanel(); break;
    case 'snap': settings.snap = !settings.snap; syncToggles(); renderPanel(); break;
    case 'export': openExport(exp.format === 'pdf' ? 'png' : exp.format); break;
    case 'exportPdf': openExport('pdf'); break;
    case 'selectAll': setSelection([...doc.nodes.map(n => n.id), ...doc.edges.map(e => e.id)]); break;
    case 'templates': openTemplates(); break;
    case 'wizard': openWizard(false); break;
    case 'process': toggleProcessMode(); break;
  }
}
$('#toolbar').addEventListener('click', e => { const b = e.target.closest('[data-cmd]'); if (b && !b.disabled) cmd(b.dataset.cmd); });

window.addEventListener('keydown', e => {
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if ($('#modalBack').classList.contains('show')) { if (e.key === 'Escape') closeExport(); return; }
  if (document.querySelector('.modal-back.show:not(#modalBack)')) return;
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (ctrl) {
    const map = { z: e.shiftKey ? 'redo' : 'undo', y: 'redo', s: e.shiftKey ? 'saveAs' : 'save', o: 'open', n: 'new', p: 'exportPdf', e: 'export', d: 'duplicate', a: 'selectAll', '=': 'zoomIn', '+': 'zoomIn', '-': 'zoomOut', '0': 'zoomReset' };
    if (k === 'h' && e.shiftKey) { e.preventDefault(); return fitView(); }
    if (k === 'c') { copySelection(); return; }
    if (k === 'x') { if (copySelection()) deleteSelection(); return; }
    if (k === 'v') { e.preventDefault(); pasteClipboard(); return; }
    if (['b', 'i', 'u'].includes(k) && selNodes().length) {
      e.preventDefault();
      const key = { b: 'bold', i: 'italic', u: 'underline' }[k];
      applyProp('n.' + key, !selNodes()[0][key], 'kb' + Math.random()); renderPanel();
      return;
    }
    if (map[k]) { e.preventDefault(); cmd(map[k]); }
    return;
  }
  if (e.key === ' ') { if (!spaceDown) { spaceDown = true; wrap.classList.add('space'); } e.preventDefault(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelection(); return; }
  if (e.key === 'Escape') { if (drag) { drag = null; render(); } setSelection([]); return; }
  if (e.key === 'F2' || e.key === 'Enter') { if (sel.size === 1) { e.preventDefault(); startEdit([...sel][0]); } return; }
  if (e.key.startsWith('Arrow') && selNodes().length) {
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
    const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    pushUndo('nudge');
    for (const n of selNodes()) { n.x += dx; n.y += dy; }
    changed();
    return;
  }
  // inizia a scrivere direttamente sulla forma selezionata
  if (e.key.length === 1 && !e.altKey && sel.size === 1 && selNodes().length === 1) {
    e.preventDefault();
    startEdit([...sel][0], false, e.key);
  }
});
window.addEventListener('keyup', e => { if (e.key === ' ') { spaceDown = false; wrap.classList.remove('space'); } });
window.addEventListener('blur', () => { spaceDown = false; wrap.classList.remove('space'); });
window.addEventListener('resize', () => { if (editing) positionEditor(); });

/* =====================================================================
   AVVIO
   ===================================================================== */
function init() {
  hydrateIcons();
  try { Object.assign(settings, JSON.parse(localStorage.getItem('flowdesigner.settings') || '{}')); } catch (_) {}
  syncToggles();
  renderPalette();
  const r = wrap.getBoundingClientRect();
  view = { x: r.width / 2, y: r.height / 3, k: 1 };
  applyView();
  let restored = false;
  const safe = new URLSearchParams(location.search).has('safe');
  if (safe) setTimeout(() => toast('Avvio in modalità sicura: l\'ultimo lavoro non salvato non è stato riaperto automaticamente.', [['Riaprilo', () => { try { const s = JSON.parse(localStorage.getItem('flowdesigner.autosave')); if (s && s.doc) loadDocument(JSON.stringify(s.doc), s.path || null); } catch (_) {} }]], 12000), 300);
  if (!safe) try {
    const saved = JSON.parse(localStorage.getItem('flowdesigner.autosave') || 'null');
    if (saved && saved.doc && saved.doc.nodes && saved.doc.nodes.length) {
      doc = { meta: saved.doc.meta || {}, nodes: saved.doc.nodes.map(normalizeNode), edges: (saved.doc.edges || []).map(normalizeEdge) };
      currentPath = saved.path || null;
      restored = true;
    }
  } catch (_) {}
  render(); renderPanel();
  if (restored) { setDirty(true); fitView(); toast('Ripristinato il lavoro non salvato della sessione precedente'); }
  else updateTitle();

  if (bridge) {
    bridge.on('file:opened', async ({ path, content }) => {
      if (!(await confirmDiscard())) return;
      if (loadDocument(content, path)) clearAutosave();
    });
    bridge.on('app:save-and-close', async () => { if (await saveDocument(false)) bridge.forceClose(); });
    bridge.on('app:discard-and-close', () => { clearAutosave(); bridge.forceClose(); });
  } else {
    window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  }
}
init();
