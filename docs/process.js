'use strict';
/* =====================================================================
   MODALITÀ PROCESSO: dati, riepilogo, Gantt, risorse, percorso critico
   ===================================================================== */

const STATUS = {
  todo: { label: 'Da fare', color: '#64748b' },
  doing: { label: 'In corso', color: '#2563eb' },
  review: { label: 'In revisione', color: '#9333ea' },
  done: { label: 'Completato', color: '#16a34a' },
  blocked: { label: 'Bloccato', color: '#dc2626' }
};
const PRIORITY = {
  bassa: { label: 'Bassa', color: '#64748b', w: 1 },
  media: { label: 'Media', color: '#0284c7', w: 2 },
  alta: { label: 'Alta', color: '#ea580c', w: 3 },
  critica: { label: 'Critica', color: '#dc2626', w: 4 }
};
const UNITS = {
  ore: { label: 'ore', short: 'h', days: 1 / 8 },
  giorni: { label: 'giorni', short: 'g', days: 1 },
  settimane: { label: 'settimane', short: 'sett', days: 7 }
};
const DATA_KEYS = ['owner', 'status', 'priority', 'duration', 'cost', 'due', 'progress'];
const DECOR = new Set(['text', 'note', 'callout', 'umlPackage', 'umlLifeline', 'umlActivation', 'phaseSep', 'timeline']);

const isStepType = n => !DECOR.has(n.type) && !isContainerType(n.type);
let connectedCache = null;
function connectedIds() {
  if (connectedCache && connectedCache.edges === doc.edges && connectedCache.len === doc.edges.length) return connectedCache.set;
  const set = new Set();
  for (const e of doc.edges) { set.add(e.from); set.add(e.to); }
  connectedCache = { edges: doc.edges, len: doc.edges.length, set };
  return set;
}
const meta = () => { if (!doc.meta) doc.meta = {}; return doc.meta; };
const unitKey = () => (UNITS[meta().unit] ? meta().unit : 'giorni');
const num = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : 0; };
const dur = n => clamp(num(n.data && n.data.duration), 0, 100000);
const costOf = n => num(n.data && n.data.cost);
const hasData = n => !!(n.data && (DATA_KEYS.some(k => n.data[k] !== undefined && n.data[k] !== '') || (n.data.fields && n.data.fields.length)));
/* Un "passo" è una forma di processo collegata ad altre oppure con dati compilati */
const isStep = n => isStepType(n) && (connectedIds().has(n.id) || hasData(n));
const fmtNum = v => (Math.round(v * 100) / 100).toLocaleString('it-IT');
const fmtEur = v => v.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
function stepLabel(n) {
  const line = String(n.text || '').split('\n').find(l => l.trim() && !/^\s*-{2,}\s*$/.test(l) && !/^«.*»$/.test(l.trim()));
  return (line || SHAPES[n.type].name).trim();
}

/* ---------- Metodo del percorso critico ---------- */
function computeCPM() {
  const steps = doc.nodes.filter(isStep);
  const byId = new Map(steps.map(n => [n.id, n]));
  const edges = doc.edges.filter(e => byId.has(e.from) && byId.has(e.to) && e.from !== e.to);
  const adj = new Map(steps.map(n => [n.id, []]));
  const indeg = new Map(steps.map(n => [n.id, 0]));
  for (const e of edges) { adj.get(e.from).push(e); indeg.set(e.to, indeg.get(e.to) + 1); }
  // I cicli (es. "torna al passo precedente") vengono esclusi dal calcolo
  const state = new Map(), back = new Set();
  const dfs = u => {
    state.set(u, 1);
    for (const e of adj.get(u)) {
      const s = state.get(e.to);
      if (s === 1) back.add(e.id);
      else if (!s) dfs(e.to);
    }
    state.set(u, 2);
  };
  for (const n of steps) if (indeg.get(n.id) === 0 && !state.get(n.id)) dfs(n.id);
  for (const n of steps) if (!state.get(n.id)) dfs(n.id);
  const dag = edges.filter(e => !back.has(e.id));
  const succ = new Map(steps.map(n => [n.id, []])), pred = new Map(steps.map(n => [n.id, []]));
  const deg = new Map(steps.map(n => [n.id, 0]));
  for (const e of dag) { succ.get(e.from).push(e.to); pred.get(e.to).push(e.from); deg.set(e.to, deg.get(e.to) + 1); }
  const order = [], queue = steps.filter(n => deg.get(n.id) === 0).map(n => n.id);
  while (queue.length) {
    const u = queue.shift(); order.push(u);
    for (const v of succ.get(u)) { deg.set(v, deg.get(v) - 1); if (deg.get(v) === 0) queue.push(v); }
  }
  const es = {}, ef = {}, ls = {}, lf = {}, slack = {};
  for (const id of order) { es[id] = Math.max(0, ...pred.get(id).map(p => ef[p])); ef[id] = es[id] + dur(byId.get(id)); }
  const total = Math.max(0, ...order.map(id => ef[id]));
  for (const id of [...order].reverse()) {
    const s = succ.get(id);
    lf[id] = s.length ? Math.min(...s.map(x => ls[x])) : total;
    ls[id] = lf[id] - dur(byId.get(id));
    slack[id] = Math.max(0, ls[id] - es[id]);
  }
  const critical = new Set(), criticalEdges = new Set();
  if (total > 0) {
    for (const id of order) if (slack[id] < 1e-6) critical.add(id);
    for (const e of dag) if (critical.has(e.from) && critical.has(e.to) && Math.abs(ef[e.from] - es[e.to]) < 1e-6) criticalEdges.add(e.id);
    // senza collegamenti non esiste una "catena": evidenzia solo i passi lungo archi critici
    for (const id of [...critical]) if (!dag.some(e => criticalEdges.has(e.id) && (e.from === id || e.to === id))) critical.delete(id);
  }
  return { es, ef, ls, lf, slack, total, order, critical, criticalEdges, back, byId, pred };
}
const CONNECTOR_TYPES = new Set(['bpmnGatewayX', 'bpmnGatewayP', 'bpmnGatewayO', 'epcXor', 'epcAnd', 'epcOr', 'umlBar', 'connector']);
const isVisibleStep = n => !CONNECTOR_TYPES.has(n.type) || hasData(n);
/* predecessori "visibili": se un predecessore è un gateway nascosto si risale ai suoi */
function visiblePreds(c, id, seen = new Set()) {
  const out = [];
  for (const p of c.pred.get(id) || []) {
    if (seen.has(p)) continue; seen.add(p);
    const n = c.byId.get(p);
    if (n && isVisibleStep(n)) out.push(p); else out.push(...visiblePreds(c, p, seen));
  }
  return [...new Set(out)];
}
function orderedSteps(c) {
  const pos = new Map(doc.nodes.map((n, i) => [n.id, i]));
  return c.order.map(id => c.byId.get(id)).filter(isVisibleStep).sort((a, b) => (c.es[a.id] - c.es[b.id]) || (pos.get(a.id) - pos.get(b.id)));
}

/* ---------- Date ---------- */
function dateAt(offsetDays) {
  const st = meta().startDate;
  if (!st) return null;
  const d = new Date(st + 'T00:00:00');
  if (isNaN(d)) return null;
  offsetDays = clamp(Math.floor(offsetDays) || 0, 0, 200000);
  if (!meta().workdays) { d.setDate(d.getDate() + offsetDays); return d; }
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  // giorni lavorativi: settimane intere in un passo solo, poi i giorni rimanenti
  d.setDate(d.getDate() + Math.floor(offsetDays / 5) * 7);
  let k = offsetDays % 5;
  while (k > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) k--; }
  return d;
}
const fmtDate = d => (d ? d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
const fmtShort = d => (d ? d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }) : '');
const fmtMonth = d => (d ? d.toLocaleDateString('it-IT', { month: 'short', year: '2-digit' }) : '');
function plannedStart(id, c) { return dateAt(Math.floor(c.es[id] * UNITS[unitKey()].days + 1e-9)); }
function plannedEnd(id, c) {
  const u = UNITS[unitKey()].days, s = Math.floor(c.es[id] * u + 1e-9);
  return dateAt(Math.max(s, Math.ceil(c.ef[id] * u - 1e-9) - 1));
}
function isLate(n, c) {
  if (!n.data.due || n.data.status === 'done') return false;
  const due = new Date(n.data.due + 'T00:00:00');
  if (isNaN(due)) return false;
  const end = plannedEnd(n.id, c);
  if (end) return end > due;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return due < today;
}
function projectProgress(steps) {
  const w = steps.reduce((a, n) => a + dur(n), 0);
  if (w > 0) return Math.round(steps.reduce((a, n) => a + dur(n) * progOf(n), 0) / w);
  const st = steps.filter(n => n.data.status || hasProg(n));
  return st.length ? Math.round(st.reduce((a, n) => a + progOf(n), 0) / st.length) : 0;
}

/* ---------- Badge sulle forme ---------- */
function pillW(text) { return textWidth(text, fontStr(10.5, true, false)) + 14; }
function pill(x, y, text, bg, fg, border) {
  const w = pillW(text);
  return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="18" rx="9" fill="${bg}"${border ? ` stroke="${border}" stroke-width="1"` : ''}/><text x="${r2(x + w / 2)}" y="${r2(y + 9.5)}" font-family="${FONT}" font-size="10.5" font-weight="600" fill="${fg}" text-anchor="middle" dominant-baseline="central">${esc(text)}</text>`;
}
function processBadges(n) {
  if (!isStepType(n) || !hasData(n)) return '';
  const d = n.data, s = SHAPES[n.type];
  let out = '', x = 4;
  if (d.status && STATUS[d.status] && n.type !== 'trafficLight') { out += pill(x, -9, STATUS[d.status].label, STATUS[d.status].color, '#ffffff'); x += pillW(STATUS[d.status].label) + 4; }
  if (d.priority === 'alta' || d.priority === 'critica') { const t = '! ' + PRIORITY[d.priority].label; out += pill(x, -9, t, '#ffffff', PRIORITY[d.priority].color, PRIORITY[d.priority].color); x += pillW(t) + 4; }
  let right = '';
  if (dur(n)) right = `${fmtNum(dur(n))} ${UNITS[unitKey()].short}`;
  if (hasProg(n) && !['ganttBar', 'progressRing'].includes(n.type)) right = (right ? right + ' · ' : '') + progOf(n) + '%';
  if (right) out += pill(Math.max(x, n.w - pillW(right) - 4), -9, right, '#ffffff', '#0f172a', '#cbd5e1');
  if (d.owner) {
    const t = d.owner.length > 20 ? d.owner.slice(0, 19) + '…' : d.owner;
    if (s.labelRight) out += pill(n.w + 8 + barLabelLayout(n.w, n.h, n, n.type === 'ganttBar' && (hasProg(n) || progOf(n) > 0)).outW, n.h / 2 - 9, t, '#0f172a', '#ffffff');
    else if (n.type === 'ganttSummary') out += pill(n.w + 6, n.h / 2 - 9, t, '#0f172a', '#ffffff');
    else out += pill(s.labelBelow ? n.w / 2 - pillW(t) / 2 : 4, s.labelBelow ? n.h + 24 : n.h - 9, t, '#0f172a', '#ffffff');
  }
  return `<g class="badges" pointer-events="none">${out}</g>`;
}

/* ---------- Pannello proprietà: dati ---------- */
function opt(list, v, empty) {
  return `<option value="">${empty || '—'}</option>` + Object.entries(list).map(([k, o]) => `<option value="${k}"${v === k ? ' selected' : ''}>${o.label}</option>`).join('');
}
function dataPanelHTML(ns) {
  if (!ns.every(isStepType)) return '';
  const single = ns.length === 1, d = ns[0].data || {};
  const val = k => (ns.every(n => (n.data[k] ?? '') === (d[k] ?? '')) ? (d[k] ?? '') : '');
  const u = UNITS[unitKey()];
  let h = `<div class="p-section"><div class="p-title">Dati del processo</div>
    <div class="row"><label>Responsabile</label><div class="grow"><input class="num" type="text" data-prop="d.owner" value="${esc(val('owner'))}" placeholder="Nome" list="ownerList"></div></div>
    <div class="row"><label>Stato</label><div class="grow"><select class="sel" data-prop="d.status">${opt(STATUS, val('status'))}</select></div></div>
    <div class="row"><label>Priorità</label><div class="grow"><select class="sel" data-prop="d.priority">${opt(PRIORITY, val('priority'))}</select></div></div>
    <div class="row"><label>Durata (${u.short})</label><div class="grow"><input class="num" type="number" min="0" step="0.5" data-prop="d.duration" value="${esc(val('duration'))}"></div></div>
    <div class="row"><label>Avanzam. %</label><div class="grow"><input class="num" type="number" min="0" max="100" step="5" data-prop="d.progress" value="${esc(val('progress'))}" placeholder="${val('status') === 'done' ? '100' : '0'}"></div></div>
    <div class="row"><label>Costo (€)</label><div class="grow"><input class="num" type="number" min="0" step="10" data-prop="d.cost" value="${esc(val('cost'))}"></div></div>
    <div class="row"><label>Scadenza</label><div class="grow"><input class="num" type="date" data-prop="d.due" value="${esc(val('due'))}"></div></div>
    <datalist id="ownerList">${owners().map(o => `<option value="${esc(o)}">`).join('')}</datalist>`;
  if (single) {
    h += `<div class="row"><textarea class="ta" data-prop="d.notes" placeholder="Note, criteri di accettazione, link…">${esc(d.notes || '')}</textarea></div>`;
    (d.fields || []).forEach((f, i) => {
      h += `<div class="field-row"><input class="num" type="text" placeholder="Campo" data-prop="d.fk:${i}" value="${esc(f.k)}"><input class="num" type="text" placeholder="Valore" data-prop="d.fv:${i}" value="${esc(f.v)}"><button class="icon-btn" data-action="delField:${i}" title="Rimuovi">${icon('x', 15)}</button></div>`;
    });
    h += `<button class="add-field" data-action="addField">${icon('plus', 14)}Aggiungi campo</button>`;
  }
  if (!settings.processMode) h += `<div class="tips" style="margin-top:10px;font-size:12px">Attiva <b>Processo</b> per vedere i dati sulle forme, il riepilogo, il Gantt e le risorse.</div>`;
  return h + '</div>';
}
function owners() { return [...new Set(doc.nodes.map(n => n.data && n.data.owner).filter(Boolean))].sort((a, b) => a.localeCompare(b)); }

/* =====================================================================
   RIEPILOGO (cassetto in basso)
   ===================================================================== */
const dr = { tab: 'table', sortKey: null, sortDir: 1, q: '', status: '', owner: '', zoom: 'auto', pending: false };
const ZOOMS = { auto: { label: 'Adatta', px: 0 }, giorno: { label: 'Giorni', px: 30 }, settimana: { label: 'Settimane', px: 10 }, mese: { label: 'Mesi', px: 3 } };
function toggleProcessMode(on) {
  settings.processMode = on === undefined ? !settings.processMode : on;
  syncToggles();
  render(); renderPanel(); renderDrawer();
}
function filterSteps(steps) {
  const q = dr.q.trim().toLowerCase();
  return steps.filter(n => (!q || stepLabel(n).toLowerCase().includes(q) || (n.data.owner || '').toLowerCase().includes(q))
    && (!dr.status || (dr.status === 'none' ? !n.data.status : n.data.status === dr.status))
    && (!dr.owner || (dr.owner === '—' ? !n.data.owner : n.data.owner === dr.owner)));
}
function drawerFocused() {
  const ae = document.activeElement;
  return ae && drawerEl.contains(ae) && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName);
}
function renderDrawer() {
  const el = drawerEl;
  if (!settings.processMode) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  // mentre si scrive in un campo del riepilogo (es. una data) non lo si ridisegna: verrà aggiornato all'uscita dal campo
  if (drawerFocused()) { dr.pending = true; renderStats(); return; }
  dr.pending = false;
  const inner = $('#drawerInner');
  const body0 = inner.querySelector('.dr-body');
  const scroll = body0 ? [body0.scrollTop, body0.scrollLeft] : [0, 0];
  const m = meta();
  const ownerOpts = owners();
  let h = `<div class="dr-head">
    <div class="dr-title">${icon('kanban', 17)}Riepilogo</div>
    <div class="dr-tabs">
      <button data-tab="table" class="${dr.tab === 'table' ? 'on' : ''}">${icon('table', 15)}Tabella</button>
      <button data-tab="gantt" class="${dr.tab === 'gantt' ? 'on' : ''}">${icon('gantt', 15)}Gantt</button>
      <button data-tab="res" class="${dr.tab === 'res' ? 'on' : ''}">${icon('users2', 15)}Risorse</button>
    </div>
    <div class="dr-spacer"></div>
    <button class="dr-btn primary" data-dr="add" title="Aggiunge un'attività collegata dopo quella selezionata">${icon('plus', 14)}Attività</button>
    <button class="dr-btn" data-dr="list" title="Modifica tutte le attività come elenco e rigenera il diagramma (processo, roadmap o Kanban)">${icon('table', 14)}Elenco</button>
    <button class="dr-btn" data-dr="arrange" title="Dispone automaticamente le attività in sequenza, da sinistra a destra">${icon('sort', 14)}Riordina</button>
    <button class="dr-btn${settings.showCritical ? ' on' : ''}" data-dr="crit" title="Evidenzia la catena di attività che determina la durata totale">${icon('flag', 14)}Percorso critico</button>
    <button class="dr-btn" data-dr="img" title="Esporta questa vista come immagine">${icon('image', 14)}Immagine</button>
    <button class="dr-btn" data-dr="csv" title="Esporta la tabella per Excel">${icon('download', 14)}CSV</button>
    <button class="icon-btn" data-dr="max" title="${el.classList.contains('max') ? 'Riduci' : 'Ingrandisci'}">${icon(el.classList.contains('max') ? 'minimize' : 'maximize', 16)}</button>
    <button class="icon-btn" data-dr="collapse" title="Comprimi / espandi">${icon(el.classList.contains('collapsed') ? 'chevronUp' : 'chevronDown', 16)}</button>
  </div>
  <div class="dr-tools">
    <label>Inizio <input type="date" data-meta="startDate" value="${esc(m.startDate || '')}"></label>
    <label>Unità <select data-meta="unit">${Object.entries(UNITS).map(([k, o]) => `<option value="${k}"${unitKey() === k ? ' selected' : ''}>${o.label}</option>`).join('')}</select></label>
    <label title="Esclude sabato e domenica dal calcolo delle date"><input type="checkbox" data-meta="workdays"${m.workdays ? ' checked' : ''}> Solo giorni lavorativi</label>
    <span class="dr-sep"></span>
    <div class="dr-search">${icon('search', 14)}<input type="search" data-q placeholder="Cerca attività o persona…" value="${esc(dr.q)}"></div>
    <select data-filter="status"><option value="">Tutti gli stati</option>${Object.entries(STATUS).map(([k, o]) => `<option value="${k}"${dr.status === k ? ' selected' : ''}>${o.label}</option>`).join('')}<option value="none"${dr.status === 'none' ? ' selected' : ''}>Senza stato</option></select>
    <select data-filter="owner"><option value="">Tutte le persone</option>${ownerOpts.map(o => `<option${dr.owner === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}<option value="—"${dr.owner === '—' ? ' selected' : ''}>Non assegnate</option></select>
    ${dr.tab === 'gantt' ? `<label>Scala <select data-zoom>${Object.entries(ZOOMS).map(([k, z]) => `<option value="${k}"${dr.zoom === k ? ' selected' : ''}>${z.label}</option>`).join('')}</select></label>` : ''}
  </div>
  <div class="dr-stats" id="drStats"></div>
  <div class="dr-body" id="drBody"></div>`;
  inner.innerHTML = h;
  renderStats();
  renderDrawerBody();
  const b = inner.querySelector('.dr-body');
  b.scrollTop = scroll[0]; b.scrollLeft = scroll[1];
}
function renderStats() {
  const box = $('#drStats');
  if (!box) return;
  const c = computeCPM(), steps = orderedSteps(c), u = UNITS[unitKey()];
  const done = steps.filter(n => n.data.status === 'done').length;
  const doing = steps.filter(n => n.data.status === 'doing').length;
  const blocked = steps.filter(n => n.data.status === 'blocked').length;
  const late = steps.filter(n => isLate(n, c)).length;
  const totalCost = steps.reduce((a, n) => a + costOf(n), 0);
  const work = steps.reduce((a, n) => a + dur(n), 0);
  const pct = projectProgress(steps);
  const endDate = c.total ? dateAt(Math.max(0, Math.ceil(c.total * u.days - 1e-9) - 1)) : null;
  box.innerHTML = `
    <div class="stat"><div class="v">${steps.length}</div><div class="l">Attività</div></div>
    <div class="stat"><div class="v">${pct}%</div><div class="l">Avanzamento</div><div class="bar"><span style="width:${pct}%"></span></div></div>
    <div class="stat"><div class="v">${done}</div><div class="l">Completate</div></div>
    <div class="stat"><div class="v">${doing}</div><div class="l">In corso</div></div>
    <div class="stat${blocked ? ' bad' : ''}"><div class="v">${blocked}</div><div class="l">Bloccate</div></div>
    <div class="stat${late ? ' bad' : ''}"><div class="v">${late}</div><div class="l">In ritardo</div></div>
    <div class="stat"><div class="v">${fmtNum(c.total)} ${u.short}</div><div class="l">Durata progetto</div></div>
    <div class="stat"><div class="v">${fmtNum(work)} ${u.short}</div><div class="l">Lavoro totale</div></div>
    <div class="stat"><div class="v">${endDate ? fmtDate(endDate) : '—'}</div><div class="l">Fine prevista</div></div>
    <div class="stat"><div class="v">${fmtEur(totalCost)}</div><div class="l">Costo totale</div></div>`;
}
function renderDrawerBody() {
  const body = $('#drBody');
  if (!body) return;
  const c = computeCPM(), all = orderedSteps(c), steps = filterSteps(all);
  if (!all.length) {
    body.innerHTML = `<div class="dr-empty">Ogni forma collegata ad altre (o con dati compilati) diventa un'attività del processo.<br>Usa <b>+ Attività</b> qui sopra, oppure seleziona una forma e compila <b>Dati del processo</b> nel pannello a destra.</div>`;
    return;
  }
  if (!steps.length) { body.innerHTML = `<div class="dr-empty">Nessuna attività corrisponde ai filtri.</div>`; return; }
  if (dr.tab === 'table') body.innerHTML = tableHTML(c, steps, all);
  else if (dr.tab === 'gantt') body.innerHTML = `<div class="gantt-wrap">${ganttSVG(c, steps, { width: Math.max(600, body.clientWidth - 26), interactive: true })}</div>`;
  else body.innerHTML = resourcesHTML(c, steps);
}

/* ---------- Tabella ---------- */
const COLS = [
  ['seq', '#'], ['name', 'Attività'], ['owner', 'Responsabile'], ['status', 'Stato'], ['priority', 'Priorità'], ['duration', 'Durata'],
  ['progress', 'Avanzamento'], ['start', 'Inizio prev.'], ['end', 'Fine prev.'], ['due', 'Scadenza'], ['cost', 'Costo (€)'], ['pred', 'Predecessori'], ['slack', 'Margine']
];
function sortSteps(c, steps, seq) {
  if (!dr.sortKey || dr.sortKey === 'seq') return dr.sortDir < 0 ? [...steps].reverse() : steps;
  const k = dr.sortKey, statusOrder = Object.keys(STATUS);
  const val = n => {
    switch (k) {
      case 'name': return stepLabel(n).toLowerCase();
      case 'owner': return (n.data.owner || '￿').toLowerCase();
      case 'status': return n.data.status ? statusOrder.indexOf(n.data.status) : 99;
      case 'priority': return n.data.priority ? -PRIORITY[n.data.priority].w : 99;
      case 'duration': return dur(n);
      case 'progress': return progOf(n);
      case 'start': return c.es[n.id];
      case 'end': return c.ef[n.id];
      case 'due': return n.data.due || '9999';
      case 'cost': return costOf(n);
      case 'slack': return c.slack[n.id] || 0;
      case 'pred': return seq.get(n.id);
    }
    return 0;
  };
  return [...steps].sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : seq.get(a.id) - seq.get(b.id)) * dr.sortDir; });
}
function tableHTML(c, steps, all) {
  const u = UNITS[unitKey()];
  const seq = new Map(all.map((n, i) => [n.id, i + 1]));
  const rows = sortSteps(c, steps, seq);
  let h = `<table class="ptable"><thead><tr>${COLS.map(([k, l]) => `<th data-sort="${k}" class="${dr.sortKey === k ? 'sorted' : ''}">${k === 'duration' ? `Durata (${u.short})` : l}${dr.sortKey === k ? (dr.sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>`;
  for (const n of rows) {
    const d = n.data, crit = c.critical.has(n.id) && settings.showCritical, p = progOf(n);
    const col = d.status && STATUS[d.status] ? STATUS[d.status].color : '#cbd5e1';
    const preds = visiblePreds(c, n.id).map(id => seq.get(id)).filter(Boolean).sort((a, b) => a - b).join(', ');
    h += `<tr data-row="${n.id}" class="${crit ? 'crit' : ''}${sel.has(n.id) ? ' sel' : ''}">
      <td class="seq">${seq.get(n.id)}</td>
      <td class="name" title="${esc(stepLabel(n))}"><span class="dot" style="background:${col}"></span>${esc(stepLabel(n))}<span class="t">${esc(SHAPES[n.type].name)}</span></td>
      <td class="w-owner"><input data-f="owner" value="${esc(d.owner || '')}" placeholder="—" list="drOwners"></td>
      <td class="w-sel"><select data-f="status">${opt(STATUS, d.status || '')}</select></td>
      <td class="w-sel"><select data-f="priority">${opt(PRIORITY, d.priority || '')}</select></td>
      <td class="w-num"><input type="number" min="0" step="0.5" data-f="duration" value="${esc(d.duration ?? '')}" placeholder="0"></td>
      <td class="w-prog"><div class="prog"><input type="number" min="0" max="100" step="5" data-f="progress" value="${hasProg(n) ? p : ''}" placeholder="${p}"><span class="pbar"><span style="width:${p}%;background:${p >= 100 ? '#16a34a' : '#3b82f6'}"></span></span></div></td>
      <td>${fmtDate(plannedStart(n.id, c)) || `+${fmtNum(c.es[n.id])} ${u.short}`}</td>
      <td>${fmtDate(plannedEnd(n.id, c)) || `+${fmtNum(c.ef[n.id])} ${u.short}`}</td>
      <td class="w-date"><input type="date" data-f="due" value="${esc(d.due || '')}">${isLate(n, c) ? '<span class="late">in ritardo</span>' : ''}</td>
      <td class="w-num"><input type="number" min="0" step="10" data-f="cost" value="${esc(d.cost ?? '')}" placeholder="0"></td>
      <td class="muted">${preds || '—'}</td>
      <td>${c.critical.has(n.id) ? '<span class="crit-tag">critica</span>' : `${fmtNum(c.slack[n.id] || 0)} ${u.short}`}</td></tr>`;
  }
  const totalCost = steps.reduce((a, n) => a + costOf(n), 0), work = steps.reduce((a, n) => a + dur(n), 0);
  h += `</tbody><tfoot><tr><td></td><td>Totale (${steps.length})</td><td></td><td></td><td></td><td>${fmtNum(work)}</td><td>${projectProgress(steps)}%</td><td></td><td></td><td></td><td>${fmtEur(totalCost)}</td><td></td><td></td></tr></tfoot></table>`;
  h += `<datalist id="drOwners">${owners().map(o => `<option value="${esc(o)}">`).join('')}</datalist>`;
  if (c.back.size) h += `<div class="dr-note">${c.back.size} collegament${c.back.size === 1 ? 'o' : 'i'} di ritorno (cicli) esclus${c.back.size === 1 ? 'o' : 'i'} dal calcolo dei tempi.</div>`;
  return h;
}

/* ---------- Gantt ---------- */
function ganttScale(c, opts, labelW) {
  const u = UNITS[unitKey()], total = Math.max(c.total, 1);
  const z = ZOOMS[opts.zoom || dr.zoom] || ZOOMS.auto;
  // limite di sicurezza: un grafico troppo largo bloccherebbe la scheda grafica
  const cap = 30000 / total;
  if (!z.px || opts.forPrint) return Math.min(cap, Math.max(0.02, (Math.max(600, opts.width || 1000) - labelW - 110) / total));
  return Math.min(cap, z.px * u.days);
}
function ganttSVG(c, steps, opts = {}) {
  const u = UNITS[unitKey()];
  const rowH = 28, labelW = 230, top = 34, total = Math.max(c.total, 1);
  const scale = ganttScale(c, opts, labelW);
  const W = Math.round(labelW + total * scale + 110), H = top + steps.length * rowH + 14;
  const steps2 = [0.5, 1, 2, 5, 7, 10, 14, 20, 30, 50, 100, 200, 500, 1000];
  const tick = steps2.find(t => t * scale >= 58) || Math.ceil(total / 20);
  const row = new Map(steps.map((n, i) => [n.id, i]));
  const F = `font-family="${FONT}"`;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" ${opts.forPrint ? 'width="100%"' : `width="${W}" height="${H}"`} viewBox="0 0 ${W} ${H}" data-scale="${scale}" class="gantt" style="display:block">`;
  s += `<rect width="${W}" height="${H}" fill="#ffffff"/>`;
  for (let i = 0; i < steps.length; i++) if (i % 2) s += `<rect x="0" y="${top + i * rowH}" width="${W}" height="${rowH}" fill="#f8fafc"/>`;
  for (let t = 0; t <= total + 1e-9; t += tick) {
    const x = labelW + t * scale;
    const lab = meta().startDate && u.days >= 1 ? fmtShort(dateAt(Math.floor(t * u.days))) : `${fmtNum(t)} ${u.short}`;
    s += `<line x1="${r2(x)}" y1="${top - 6}" x2="${r2(x)}" y2="${H - 10}" stroke="#e2e8f0"/><text x="${r2(x)}" y="${top - 16}" ${F} font-size="10.5" fill="#64748b" text-anchor="middle">${esc(lab)}</text>`;
  }
  const links = [];
  for (const n of steps) for (const p of visiblePreds(c, n.id)) if (row.has(p)) links.push([p, n.id]);
  for (const [from, to] of links) {
    const x1 = labelW + c.ef[from] * scale, y1 = top + row.get(from) * rowH + rowH / 2;
    const x2 = labelW + c.es[to] * scale, y2 = top + row.get(to) * rowH + rowH / 2;
    const crit = settings.showCritical && c.critical.has(from) && c.critical.has(to) && Math.abs(c.ef[from] - c.es[to]) < 1e-6;
    const mx = Math.max(x1 + 6, x2 - 6);
    const col = crit ? '#ef4444' : '#94a3b8';
    s += `<path d="M${r2(x1)} ${r2(y1)} H${r2(mx)} V${r2(y2)} H${r2(x2 - 1)}" fill="none" stroke="${col}" stroke-width="1.2"/>`;
    if (x2 - mx >= 4 || mx === x2 - 6) s += `<path d="M${r2(x2 - 1)} ${r2(y2)} l-5 -3 v6 z" fill="${col}"/>`;
  }
  steps.forEach((n, i) => {
    const y = top + i * rowH, d = n.data, dd = dur(n), p = progOf(n);
    const crit = settings.showCritical && c.critical.has(n.id);
    const col = d.status && STATUS[d.status] ? STATUS[d.status].color : '#3b82f6';
    let name = stepLabel(n); const full = name, f = fontStr(12, crit, false);
    while (name.length > 3 && textWidth(name, f) > labelW - 18) name = name.slice(0, -2);
    if (name !== full) name += '…';
    s += `<g class="g-row" data-gid="${n.id}"><title>${esc(full)}${d.owner ? ' · ' + esc(d.owner) : ''} · ${fmtNum(dd)} ${u.short}${p ? ' · ' + p + '%' : ''}</title>`;
    s += `<text x="10" y="${y + rowH / 2}" ${F} font-size="12" fill="#1e293b" dominant-baseline="central"${crit ? ' font-weight="600"' : ''}>${esc(name)}</text>`;
    const x = labelW + c.es[n.id] * scale;
    if (dd > 0) {
      const w = Math.max(4, dd * scale);
      s += `<rect class="g-bar" x="${r2(x)}" y="${y + 6}" width="${r2(w)}" height="${rowH - 12}" rx="4" fill="${col}" fill-opacity="0.28"${crit ? ' stroke="#dc2626" stroke-width="2"' : ` stroke="${col}" stroke-width="1"`}/>`;
      if (p > 0) s += `<rect x="${r2(x)}" y="${y + 6}" width="${r2(Math.max(3, w * p / 100))}" height="${rowH - 12}" rx="4" fill="${col}" fill-opacity="0.9" pointer-events="none"/>`;
      if (crit && p > 0) s += `<rect x="${r2(x)}" y="${y + 6}" width="${r2(w)}" height="${rowH - 12}" rx="4" fill="none" stroke="#dc2626" stroke-width="2" pointer-events="none"/>`;
      const lab = (d.owner ? d.owner : '') + (p ? (d.owner ? ' · ' : '') + p + '%' : '');
      if (lab) {
        if (textWidth(lab, fontStr(10.5, true, false)) + 12 < w) s += `<text x="${r2(x + 6)}" y="${y + rowH / 2}" ${F} font-size="10.5" font-weight="600" fill="${p > 30 ? '#ffffff' : '#0f172a'}" dominant-baseline="central" pointer-events="none">${esc(lab)}</text>`;
        else s += `<text x="${r2(x + w + 6)}" y="${y + rowH / 2}" ${F} font-size="10.5" fill="#475467" dominant-baseline="central" pointer-events="none">${esc(lab)}</text>`;
      }
      if (opts.interactive) s += `<rect class="g-handle" data-gh="${n.id}" x="${r2(x + w - 4)}" y="${y + 4}" width="8" height="${rowH - 8}" fill="transparent"/>`;
    } else {
      const cy = y + rowH / 2;
      s += `<path class="g-bar" d="M${r2(x)} ${cy - 8} L${r2(x + 8)} ${cy} L${r2(x)} ${cy + 8} L${r2(x - 8)} ${cy} Z" fill="${crit ? '#dc2626' : '#f59e0b'}"/>`;
      s += `<text x="${r2(x + 12)}" y="${cy}" ${F} font-size="10.5" fill="#475467" dominant-baseline="central" pointer-events="none">${esc(fmtDate(plannedStart(n.id, c)))}</text>`;
    }
    s += `</g>`;
  });
  s += `<line x1="${labelW}" y1="${top - 6}" x2="${labelW}" y2="${H - 10}" stroke="#cbd5e1"/>`;
  if (meta().startDate) {
    const st = new Date(meta().startDate + 'T00:00:00'), today = new Date(); today.setHours(0, 0, 0, 0);
    const t = (today - st) / 86400000 / u.days;
    if (t >= 0 && t <= total) { const x = labelW + t * scale; s += `<line x1="${r2(x)}" y1="${top - 6}" x2="${r2(x)}" y2="${H - 10}" stroke="#dc2626" stroke-dasharray="4 3"/><text x="${r2(x + 3)}" y="${H - 2}" ${F} font-size="9.5" fill="#dc2626">oggi</text>`; }
  }
  return s + '</svg>';
}

/* ---------- Risorse ---------- */
function resourceGroups(steps) {
  const map = new Map();
  for (const n of steps) { const k = n.data.owner || '—'; if (!map.has(k)) map.set(k, []); map.get(k).push(n); }
  return [...map.entries()].sort((a, b) => (a[0] === '—') - (b[0] === '—') || a[0].localeCompare(b[0]));
}
function overloads(c, list) {
  const iv = list.filter(n => dur(n) > 0).map(n => [c.es[n.id], c.ef[n.id], n.id]).sort((a, b) => a[0] - b[0]);
  const over = [];
  for (let i = 0; i < iv.length; i++) for (let j = i + 1; j < iv.length; j++) {
    if (iv[j][0] >= iv[i][1] - 1e-9) break;
    over.push([Math.max(iv[i][0], iv[j][0]), Math.min(iv[i][1], iv[j][1])]);
  }
  return over;
}
function resourcesSVG(c, steps, opts = {}) {
  const u = UNITS[unitKey()], groups = resourceGroups(steps);
  const rowH = 34, labelW = 230, top = 34, total = Math.max(c.total, 1);
  const scale = ganttScale(c, opts, labelW);
  const W = Math.round(labelW + total * scale + 40), H = top + groups.length * rowH + 14;
  const tick = [0.5, 1, 2, 5, 7, 10, 14, 20, 30, 50, 100, 200, 500, 1000].find(t => t * scale >= 58) || Math.ceil(total / 20);
  const F = `font-family="${FONT}"`;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" ${opts.forPrint ? 'width="100%"' : `width="${W}" height="${H}"`} viewBox="0 0 ${W} ${H}" style="display:block"><rect width="${W}" height="${H}" fill="#ffffff"/>`;
  groups.forEach((g, i) => { if (i % 2) s += `<rect y="${top + i * rowH}" width="${W}" height="${rowH}" fill="#f8fafc"/>`; });
  for (let t = 0; t <= total + 1e-9; t += tick) {
    const x = labelW + t * scale;
    const lab = meta().startDate && u.days >= 1 ? fmtShort(dateAt(Math.floor(t * u.days))) : `${fmtNum(t)} ${u.short}`;
    s += `<line x1="${r2(x)}" y1="${top - 6}" x2="${r2(x)}" y2="${H - 10}" stroke="#e2e8f0"/><text x="${r2(x)}" y="${top - 16}" ${F} font-size="10.5" fill="#64748b" text-anchor="middle">${esc(lab)}</text>`;
  }
  groups.forEach(([owner, list], i) => {
    const y = top + i * rowH, work = list.reduce((a, n) => a + dur(n), 0);
    s += `<text x="10" y="${y + 12}" ${F} font-size="12" font-weight="600" fill="#1e293b" dominant-baseline="central">${esc(owner === '—' ? 'Non assegnate' : owner)}</text>`;
    s += `<text x="10" y="${y + 25}" ${F} font-size="10.5" fill="#64748b" dominant-baseline="central">${list.length} attività · ${fmtNum(work)} ${u.short}</text>`;
    for (const n of list) {
      if (!dur(n)) continue;
      const col = n.data.status && STATUS[n.data.status] ? STATUS[n.data.status].color : '#3b82f6';
      const x = labelW + c.es[n.id] * scale, w = Math.max(3, dur(n) * scale);
      s += `<rect x="${r2(x)}" y="${y + 7}" width="${r2(w)}" height="${rowH - 14}" rx="4" fill="${col}" fill-opacity=".75" stroke="#ffffff" stroke-width="1"><title>${esc(stepLabel(n))}</title></rect>`;
      const nm = stepLabel(n);
      if (textWidth(nm, fontStr(10, true, false)) + 10 < w) s += `<text x="${r2(x + 5)}" y="${y + rowH / 2}" ${F} font-size="10" font-weight="600" fill="#ffffff" dominant-baseline="central">${esc(nm)}</text>`;
    }
    if (owner !== '—') for (const [a, b] of overloads(c, list)) s += `<rect x="${r2(labelW + a * scale)}" y="${y + 3}" width="${r2(Math.max(2, (b - a) * scale))}" height="4" rx="2" fill="#dc2626"><title>Sovrapposizione: più attività in parallelo</title></rect>`;
  });
  s += `<line x1="${labelW}" y1="${top - 6}" x2="${labelW}" y2="${H - 10}" stroke="#cbd5e1"/>`;
  return s + '</svg>';
}
function resourcesHTML(c, steps) {
  const u = UNITS[unitKey()];
  let h = `<table class="ptable rtable"><thead><tr><th>Responsabile</th><th>Attività</th><th>Lavoro (${u.short})</th><th>Completate</th><th>Avanzamento</th><th>Costo</th><th>Periodo</th><th>Sovrapposizioni</th></tr></thead><tbody>`;
  for (const [owner, list] of resourceGroups(steps)) {
    const work = list.reduce((a, n) => a + dur(n), 0), p = projectProgress(list);
    const first = Math.min(...list.map(n => c.es[n.id])), last = Math.max(...list.map(n => c.ef[n.id]));
    const ov = owner === '—' ? [] : overloads(c, list);
    const period = meta().startDate ? `${fmtDate(dateAt(Math.floor(first * u.days)))} → ${fmtDate(dateAt(Math.max(0, Math.ceil(last * u.days) - 1)))}` : `${fmtNum(first)} → ${fmtNum(last)} ${u.short}`;
    h += `<tr data-owner="${esc(owner)}"><td class="name">${esc(owner === '—' ? 'Non assegnate' : owner)}</td><td>${list.length}</td><td>${fmtNum(work)}</td><td>${list.filter(n => n.data.status === 'done').length}</td>
      <td class="w-prog"><div class="prog"><b>${p}%</b><span class="pbar"><span style="width:${p}%"></span></span></div></td><td>${fmtEur(list.reduce((a, n) => a + costOf(n), 0))}</td><td>${period}</td>
      <td>${ov.length ? `<span class="late">${ov.length} in parallelo</span>` : '—'}</td></tr>`;
  }
  h += `</tbody></table><div class="gantt-wrap">${resourcesSVG(c, steps, { width: Math.max(600, ($('#drBody')?.clientWidth || 900) - 26) })}</div>`;
  return h;
}

/* ---------- Eventi del cassetto ---------- */
const drawerEl = $('#drawer');
drawerEl.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter' && e.target.matches('input')) e.target.blur();
});
drawerEl.addEventListener('focusout', e => {
  if (dr.pending && !(e.relatedTarget && drawerEl.contains(e.relatedTarget) && /^(INPUT|SELECT)$/.test(e.relatedTarget.tagName))) setTimeout(() => { if (!drawerFocused()) renderDrawer(); }, 0);
});
drawerEl.addEventListener('input', e => {
  if (e.target.matches('[data-q]')) { dr.q = e.target.value; renderDrawerBody(); }
});
drawerEl.addEventListener('change', e => {
  const f = e.target.closest('[data-f]');
  if (f) {
    const id = f.closest('[data-row]').dataset.row, n = getNode(id);
    if (!n) return;
    pushUndo('drawer:' + id + ':' + f.dataset.f);
    let v = f.value;
    if (f.dataset.f === 'progress' && v !== '') v = String(clamp(num(v), 0, 100));
    if (v === '') delete n.data[f.dataset.f]; else n.data[f.dataset.f] = v;
    if (f.dataset.f === 'progress' && num(v) >= 100 && n.data.status !== 'done') n.data.status = 'done';
    changed(); renderPanel();
    return;
  }
  const m = e.target.closest('[data-meta]');
  if (m) {
    pushUndo('meta:' + m.dataset.meta);
    meta()[m.dataset.meta] = m.type === 'checkbox' ? m.checked : m.value;
    changed(); renderPanel();
    return;
  }
  const flt = e.target.closest('[data-filter]');
  if (flt) { dr[flt.dataset.filter] = flt.value; renderDrawerBody(); return; }
  if (e.target.matches('[data-zoom]')) { dr.zoom = e.target.value; renderDrawerBody(); }
});
drawerEl.addEventListener('click', e => {
  const t = e.target.closest('[data-tab]');
  if (t) { dr.tab = t.dataset.tab; const b = $('#drBody'); if (b) { b.scrollTop = 0; b.scrollLeft = 0; } renderDrawer(); return; }
  const th = e.target.closest('th[data-sort]');
  if (th) {
    const k = th.dataset.sort;
    if (dr.sortKey === k) { if (dr.sortDir > 0) dr.sortDir = -1; else { dr.sortKey = null; dr.sortDir = 1; } } else { dr.sortKey = k; dr.sortDir = 1; }
    renderDrawerBody(); return;
  }
  const b = e.target.closest('[data-dr]');
  if (b) {
    const a = b.dataset.dr;
    if (a === 'crit') { settings.showCritical = !settings.showCritical; syncToggles(); renderOverlay(); renderDrawer(); }
    else if (a === 'csv') exportCSV();
    else if (a === 'img') imageMenu(b);
    else if (a === 'add') addStep();
    else if (a === 'list') openWizard(true);
    else if (a === 'arrange') autoArrange();
    else if (a === 'max') { drawerEl.classList.toggle('max'); drawerEl.classList.remove('collapsed'); renderDrawer(); }
    else if (a === 'collapse') { drawerEl.classList.toggle('collapsed'); drawerEl.classList.remove('max'); renderDrawer(); }
    return;
  }
  const r = e.target.closest('[data-row]');
  if (r && !e.target.closest('input,select')) { focusNode(r.dataset.row); drawerEl.querySelectorAll('tr.sel').forEach(x => x.classList.remove('sel')); r.classList.add('sel'); return; }
  const ow = e.target.closest('[data-owner]');
  if (ow) { dr.owner = ow.dataset.owner; dr.tab = 'table'; renderDrawer(); }
});
function focusNode(id) {
  const n = getNode(id);
  if (!n) return;
  setSelection([n.id]);
  const rc = wrap.getBoundingClientRect();
  view.x = rc.width / 2 - (n.x + n.w / 2) * view.k;
  view.y = rc.height / 2 - (n.y + n.h / 2) * view.k;
  applyView(); renderOverlay();
}
/* Gantt: clic su una barra = seleziona; trascinare il bordo destro = cambia la durata */
drawerEl.addEventListener('pointerdown', e => {
  const hnd = e.target.closest('[data-gh]');
  const svg = e.target.closest('svg.gantt');
  if (hnd && svg) {
    e.preventDefault();
    const n = getNode(hnd.dataset.gh), bar = hnd.parentNode.querySelector('.g-bar');
    const scale = +svg.dataset.scale, ratio = svg.viewBox.baseVal.width / svg.getBoundingClientRect().width;
    const x0 = e.clientX, d0 = dur(n), w0 = +bar.getAttribute('width');
    const tip = document.createElement('div'); tip.className = 'g-tip'; document.body.appendChild(tip);
    let nd = d0;
    const mv = ev => {
      const dx = (ev.clientX - x0) * ratio;
      nd = Math.max(0.5, Math.round((d0 + dx / scale) * 2) / 2);
      bar.setAttribute('width', Math.max(4, nd * scale));
      tip.textContent = `${fmtNum(nd)} ${UNITS[unitKey()].label}`;
      tip.style.left = ev.clientX + 12 + 'px'; tip.style.top = ev.clientY - 28 + 'px';
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); tip.remove();
      if (nd !== d0) { pushUndo(); n.data.duration = String(nd); changed(); renderPanel(); } else renderDrawerBody();
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    return;
  }
  const g = e.target.closest('[data-gid]');
  if (g) focusNode(g.dataset.gid);
});
drawerEl.querySelector('.dr-grip').addEventListener('pointerdown', e => {
  e.preventDefault();
  drawerEl.classList.remove('max', 'collapsed');
  const startY = e.clientY, startH = drawerEl.offsetHeight;
  const mv = ev => { drawerEl.style.height = clamp(startH + startY - ev.clientY, 140, window.innerHeight * 0.8) + 'px'; };
  const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); renderDrawerBody(); };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', up);
});

/* ---------- Aggiungi attività dal riepilogo ---------- */
function addStep() {
  const src = selNodes().find(isStepType);
  const c = computeCPM(), steps = orderedSteps(c);
  const prev = src || steps.filter(n => !(c.pred && [...doc.edges].some(e => e.from === n.id))).pop() || steps[steps.length - 1];
  pushUndo();
  const n = makeNode('bpmnTask', 0, 0);
  n.text = 'Nuova attività';
  n.data = { status: 'todo', duration: '1' };
  if (prev) {
    n.x = snapV(prev.x + prev.w + 70);
    n.y = snapV(prev.y + prev.h / 2 - n.h / 2);
    while (doc.nodes.some(o => o !== prev && Math.abs(o.x - n.x) < 40 && Math.abs(o.y - n.y) < 40)) n.y += n.h + 30;
    doc.nodes.push(n);
    doc.edges.push(normalizeEdge({ id: uid(), from: prev.id, to: n.id }));
  } else {
    const v = viewCenter(); n.x = snapV(v.x - n.w / 2); n.y = snapV(v.y - n.h / 2);
    doc.nodes.push(n);
  }
  setSelection([n.id]);
  changed();
  focusNode(n.id);
  startEdit(n.id);
}

/* ---------- Esportazioni ---------- */
function imageMenu(btn) {
  const r = btn.getBoundingClientRect();
  const names = { table: 'tabella', gantt: 'Gantt', res: 'risorse' };
  menuEl.innerHTML = `<button data-im="png">${icon('image', 16)}Immagine PNG (${names[dr.tab]})</button><button data-im="svg">${icon('image', 16)}Immagine SVG (${names[dr.tab]})</button><hr><button data-im="png-all">${icon('download', 16)}Tutte le viste in PNG</button>`;
  menuEl.style.display = 'block';
  menuEl.style.left = Math.min(r.left, innerWidth - menuEl.offsetWidth - 8) + 'px';
  menuEl.style.top = Math.max(8, r.top - menuEl.offsetHeight - 6) + 'px';
  menuEl.onclick = ev => {
    const b = ev.target.closest('[data-im]'); if (!b) return;
    hideMenu();
    if (b.dataset.im === 'png-all') exportViewsAll();
    else exportView(dr.tab, b.dataset.im);
  };
}
function viewSVG(tab) {
  const c = computeCPM(), steps = filterSteps(orderedSteps(c));
  if (!steps.length) return null;
  const width = dr.zoom === 'auto' ? 1500 : 0;
  let svg;
  if (tab === 'gantt') svg = ganttSVG(c, steps, { width });
  else if (tab === 'res') svg = resourcesSVG(c, steps, { width });
  else svg = tableSVG(c, steps, orderedSteps(c));
  const m = svg.match(/width="([\d.]+)" height="([\d.]+)"/);
  return { svg: viewHeader(svg, tab, +m[1], +m[2]), w: +m[1], h: +m[2] + 56 };
}
/* Aggiunge titolo e data sopra la vista esportata */
function viewHeader(svg, tab, w, h) {
  const titles = { table: 'Attività', gantt: 'Diagramma di Gantt', res: 'Risorse e carico di lavoro' };
  const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h + 56}" viewBox="0 0 ${w} ${h + 56}"><rect width="${w}" height="${h + 56}" fill="#ffffff"/>` +
    `<text x="10" y="24" font-family="${FONT}" font-size="17" font-weight="700" fill="#0f172a">${esc(titles[tab])} – ${esc(docTitle())}</text>` +
    `<text x="10" y="44" font-family="${FONT}" font-size="11" fill="#64748b">Generato il ${esc(fmtDate(new Date()))}${meta().startDate ? ' · inizio progetto ' + esc(fmtDate(new Date(meta().startDate + 'T00:00:00'))) : ''} · unità: ${UNITS[unitKey()].label}</text>` +
    `<g transform="translate(0 56)">${inner}</g></svg>`;
}
function tableSVG(c, steps, all) {
  const u = UNITS[unitKey()], seq = new Map(all.map((n, i) => [n.id, i + 1]));
  const rows = sortSteps(c, steps, seq);
  const cols = [['#', 36], ['Attività', 240], ['Responsabile', 140], ['Stato', 110], ['Priorità', 80], [`Durata (${u.short})`, 80], ['Avanzamento', 120], ['Inizio', 90], ['Fine', 90], ['Scadenza', 90], ['Costo', 90], ['Pred.', 70], ['Margine', 80]];
  const W = cols.reduce((a, x) => a + x[1], 0) + 20, rowH = 28, H = 34 + rows.length * rowH + 34;
  const F = `font-family="${FONT}"`;
  const clip = (t, w) => { let s = String(t); const f = fontStr(11.5, false, false); if (textWidth(s, f) <= w - 14) return s; while (s.length > 2 && textWidth(s + '…', f) > w - 14) s = s.slice(0, -1); return s + '…'; };
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#ffffff"/>`;
  s += `<rect x="10" y="0" width="${W - 20}" height="34" fill="#f1f5f9"/>`;
  let x = 10;
  for (const [l, w] of cols) { s += `<text x="${x + 7}" y="17" ${F} font-size="11.5" font-weight="700" fill="#475467" dominant-baseline="central">${esc(l)}</text>`; x += w; }
  rows.forEach((n, i) => {
    const y = 34 + i * rowH, d = n.data, p = progOf(n), cy = y + rowH / 2;
    if (i % 2) s += `<rect x="10" y="${y}" width="${W - 20}" height="${rowH}" fill="#f8fafc"/>`;
    if (c.critical.has(n.id) && settings.showCritical) s += `<rect x="10" y="${y}" width="3" height="${rowH}" fill="#ef4444"/>`;
    const preds = visiblePreds(c, n.id).map(id => seq.get(id)).filter(Boolean).sort((a, b) => a - b).join(', ');
    const vals = [seq.get(n.id), stepLabel(n), d.owner || '—', null, d.priority ? PRIORITY[d.priority].label : '—', fmtNum(dur(n)), null,
      fmtDate(plannedStart(n.id, c)) || '+' + fmtNum(c.es[n.id]), fmtDate(plannedEnd(n.id, c)) || '+' + fmtNum(c.ef[n.id]), d.due ? fmtDate(new Date(d.due + 'T00:00:00')) : '—',
      costOf(n) ? fmtEur(costOf(n)) : '—', preds || '—', c.critical.has(n.id) ? 'critica' : fmtNum(c.slack[n.id] || 0) + ' ' + u.short];
    let cx = 10;
    vals.forEach((v, j) => {
      const w = cols[j][1];
      if (j === 3) {
        if (d.status && STATUS[d.status]) { const t = STATUS[d.status].label, pw = pillW(t); s += pill(cx + 6, cy - 9, t, STATUS[d.status].color, '#ffffff'); void pw; }
        else s += `<text x="${cx + 7}" y="${cy}" ${F} font-size="11.5" fill="#94a3b8" dominant-baseline="central">—</text>`;
      } else if (j === 6) {
        s += `<rect x="${cx + 7}" y="${cy - 3}" width="70" height="6" rx="3" fill="#e2e8f0"/><rect x="${cx + 7}" y="${cy - 3}" width="${r2(70 * p / 100)}" height="6" rx="3" fill="${p >= 100 ? '#16a34a' : '#3b82f6'}"/><text x="${cx + 84}" y="${cy}" ${F} font-size="11" fill="#334155" dominant-baseline="central">${p}%</text>`;
      } else {
        const red = (j === 12 && c.critical.has(n.id)) || (j === 9 && isLate(n, c));
        s += `<text x="${cx + 7}" y="${cy}" ${F} font-size="11.5"${j === 1 ? ' font-weight="600"' : ''} fill="${red ? '#dc2626' : '#1e293b'}" dominant-baseline="central">${esc(clip(v, w))}</text>`;
      }
      cx += w;
    });
    s += `<line x1="10" y1="${y + rowH}" x2="${W - 10}" y2="${y + rowH}" stroke="#e2e8f0"/>`;
  });
  const fy = 34 + rows.length * rowH;
  s += `<rect x="10" y="${fy}" width="${W - 20}" height="34" fill="#f1f5f9"/>`;
  s += `<text x="${10 + 36 + 7}" y="${fy + 17}" ${F} font-size="11.5" font-weight="700" fill="#0f172a" dominant-baseline="central">Totale: ${rows.length} attività · durata progetto ${fmtNum(c.total)} ${u.short} · lavoro ${fmtNum(rows.reduce((a, n) => a + dur(n), 0))} ${u.short} · avanzamento ${projectProgress(rows)}% · costo ${esc(fmtEur(rows.reduce((a, n) => a + costOf(n), 0)))}</text>`;
  return s + '</svg>';
}
async function exportView(tab, fmt) {
  const v = viewSVG(tab);
  if (!v) { toast('Non ci sono attività da esportare.'); return; }
  const name = `${docTitle()} - ${{ table: 'Attività', gantt: 'Gantt', res: 'Risorse' }[tab]}`;
  let out = null;
  try {
    if (fmt === 'svg') {
      const content = '<?xml version="1.0" encoding="UTF-8"?>\n' + v.svg;
      if (bridge) out = await bridge.exportText({ content, ext: 'svg', defaultName: name, filterName: 'Immagine SVG' });
      else { download(new Blob([content], { type: 'image/svg+xml' }), name + '.svg'); out = name; }
    } else {
      const data = await svgToPng(v.svg, v.w, v.h, 2);
      if (bridge) out = await bridge.exportPng({ dataUrl: data, defaultName: name });
      else { await download(dataUrlToBlob(data), name + '.png'); return; }
    }
  } catch (err) { toast('Errore durante l\'esportazione: ' + err.message); return; }
  if (out && bridge) toast('Immagine esportata', [['Apri', () => bridge.openPath(out)], ['Mostra nella cartella', () => bridge.showInFolder(out)]], 6000);
}
async function exportViewsAll() { for (const t of ['table', 'gantt', 'res']) await exportView(t, 'png'); }

function rowsForExport() {
  const c = computeCPM(), steps = orderedSteps(c), u = UNITS[unitKey()];
  const seq = new Map(steps.map((n, i) => [n.id, i + 1]));
  const extra = [...new Set(steps.flatMap(n => (n.data.fields || []).map(f => f.k).filter(Boolean)))];
  const head = ['#', 'Attività', 'Tipo', 'Responsabile', 'Stato', 'Priorità', `Durata (${u.label})`, 'Avanzamento %', 'Inizio previsto', 'Fine prevista', 'Scadenza', 'Costo (€)', 'Predecessori', `Margine (${u.label})`, 'Critica', 'Note', ...extra];
  const rows = steps.map(n => {
    const d = n.data;
    return [seq.get(n.id), stepLabel(n), SHAPES[n.type].name, d.owner || '', d.status ? STATUS[d.status].label : '', d.priority ? PRIORITY[d.priority].label : '',
      dur(n) ? fmtNum(dur(n)) : '', progOf(n), fmtDate(plannedStart(n.id, c)), fmtDate(plannedEnd(n.id, c)), d.due ? fmtDate(new Date(d.due + 'T00:00:00')) : '',
      costOf(n) ? fmtNum(costOf(n)) : '', visiblePreds(c, n.id).map(id => seq.get(id)).sort((a, b) => a - b).join(' '), fmtNum(c.slack[n.id] || 0), c.critical.has(n.id) ? 'Sì' : '',
      (d.notes || '').replace(/\n/g, ' '), ...extra.map(k => ((d.fields || []).find(f => f.k === k) || {}).v || '')];
  });
  return { c, steps, head, rows };
}
async function exportCSV() {
  const { head, rows } = rowsForExport();
  if (!rows.length) { toast('Non ci sono attività da esportare.'); return; }
  const q = v => /[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
  const content = '﻿' + [head, ...rows].map(r => r.map(q).join(';')).join('\r\n');
  const name = docTitle() + ' - attività';
  if (bridge) {
    const out = await bridge.exportText({ content, ext: 'csv', defaultName: name, filterName: 'CSV (Excel)' });
    if (out) toast('CSV esportato', [['Apri', () => bridge.openPath(out)], ['Mostra nella cartella', () => bridge.showInFolder(out)]], 6000);
  } else download(new Blob([content], { type: 'text/csv' }), name + '.csv');
}
function appendixHTML() {
  const { c, steps } = rowsForExport();
  const u = UNITS[unitKey()];
  const totalCost = steps.reduce((a, n) => a + costOf(n), 0);
  const endDate = c.total ? dateAt(Math.max(0, Math.ceil(c.total * u.days - 1e-9) - 1)) : null;
  const stat = (v, l) => `<div class="st"><b>${v}</b>${l}</div>`;
  const svgOf = s => s.replace(/^<svg([^>]*?) width="[\d.]+" height="[\d.]+"/, '<svg$1 width="100%"');
  return `<style>
    .ax { font-family: ${FONT}; color: #1e293b; font-size: 9.5pt; }
    .ax h1 { font-size: 15pt; margin: 0 0 2px; }
    .ax .sub { color: #64748b; margin-bottom: 10px; }
    .ax .stats { display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
    .ax .st { border: 1px solid #e2e8f0; border-radius: 6px; padding: 5px 9px; color: #64748b; font-size: 8pt; }
    .ax .st b { display: block; font-size: 12pt; color: #0f172a; }
    .ax .pb { page-break-before: always; break-before: page; }
    .ax svg { max-width: 100%; height: auto; }
  </style><div class="ax">
    <h1>Riepilogo processo – ${esc(docTitle())}</h1>
    <div class="sub">Generato il ${fmtDate(new Date())}${meta().startDate ? ` · inizio progetto ${fmtDate(new Date(meta().startDate + 'T00:00:00'))}` : ''} · unità: ${u.label}</div>
    <div class="stats">${stat(steps.length, 'Attività')}${stat(projectProgress(steps) + '%', 'Avanzamento')}${stat(fmtNum(c.total) + ' ' + u.short, 'Durata progetto')}${stat(endDate ? fmtDate(endDate) : '—', 'Fine prevista')}${stat(fmtEur(totalCost), 'Costo totale')}</div>
    ${svgOf(tableSVG(c, steps, steps))}
    <div class="pb"><h1>Diagramma di Gantt</h1><div class="sub">Le barre bordate di rosso formano il percorso critico; la parte piena indica l'avanzamento.</div>${ganttSVG(c, steps, { width: 1100, forPrint: true })}</div>
    <div class="pb"><h1>Risorse e carico di lavoro</h1><div class="sub">Le linee rosse indicano attività sovrapposte per la stessa persona.</div>${resourcesSVG(c, steps, { width: 1100, forPrint: true })}</div>
  </div>`;
}

/* =====================================================================
   MODELLI
   ===================================================================== */
const BASE_EDGE = { style: 'orthogonal', stroke: '#475569', strokeWidth: 1.5, dashed: false, arrowStart: 'none', arrowEnd: 'arrow', fontSize: 12, fontColor: '#334155', fromPort: null, toPort: null };
function builder() {
  const d = { meta: {}, nodes: [], edges: [] };
  const N = (t, x, y, text, extra) => {
    const n = makeNode(t, x, y);
    if (text !== undefined) n.text = text;
    if (extra) { const { data, ...rest } = extra; Object.assign(n, rest); if (data) n.data = data; }
    fitCompartments(n);
    if (isContainerType(t)) d.nodes.unshift(n); else d.nodes.push(n);
    return n;
  };
  const E = (a, b, text, extra) => { const e = { ...BASE_EDGE, id: uid(), from: a.id, to: b.id, text: text || '', ...(extra || {}) }; d.edges.push(e); return e; };
  return { d, N, E };
}
const todayISO = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };

const TEMPLATES = [
  { id: 'blank', name: 'Foglio vuoto', desc: 'Parti da zero.', build: () => ({ meta: {}, nodes: [], edges: [] }) },
  { id: 'flow', name: 'Diagramma di flusso', desc: 'Accesso con verifica credenziali e blocco dopo 3 tentativi.', build: () => {
    const { d, N, E } = builder();
    const a = N('terminal', 200, 0, 'Inizio');
    const b = N('io', 190, 100, 'Inserisci credenziali');
    const c = N('decision', 190, 220, 'Credenziali valide?');
    const ok = N('process', 195, 380, 'Accedi al sistema');
    const end = N('terminal', 200, 500, 'Fine', { ...C.red });
    const f = N('decision', 450, 220, 'Tentativi < 3?');
    const g = N('process', 455, 380, 'Blocca account', { ...C.red });
    E(a, b); E(b, c); E(c, ok, 'Sì'); E(c, f, 'No'); E(f, b, 'Sì', { fromPort: 'n', toPort: 'e' }); E(f, g, 'No'); E(ok, end); E(g, end, '', { fromPort: 's', toPort: 'e' });
    return d;
  } },
  { id: 'dev', name: 'Ciclo di sviluppo software', desc: 'Fasi con responsabili, stati, durate e costi. Apre la modalità processo.', tag: 'Modalità processo', process: true, build: () => {
    const { d, N, E } = builder();
    d.meta = { startDate: todayISO(), unit: 'giorni', workdays: true };
    const s = N('bpmnStart', 0, 98, 'Avvio progetto');
    const t1 = N('bpmnTask', 90, 80, 'Raccolta requisiti', { data: { owner: 'Anna Rossi', status: 'done', priority: 'alta', duration: '5', cost: '2000' } });
    const t2 = N('bpmnTask', 300, 80, 'Analisi e progettazione', { data: { owner: 'Marco Bianchi', status: 'done', priority: 'alta', duration: '8', cost: '3200' } });
    const g1 = N('bpmnGatewayP', 510, 93, '');
    const t3 = N('bpmnTask', 620, -10, 'Sviluppo backend', { data: { owner: 'Luca Verdi', status: 'doing', priority: 'critica', duration: '15', cost: '6000' } });
    const t4 = N('bpmnTask', 620, 170, 'Sviluppo frontend', { data: { owner: 'Sara Neri', status: 'doing', priority: 'media', duration: '10', cost: '4000' } });
    const g2 = N('bpmnGatewayP', 830, 93, '');
    const t5 = N('bpmnTask', 940, 80, 'Test e QA', { data: { owner: 'Giulia Gallo', status: 'todo', priority: 'alta', duration: '6', cost: '2400' } });
    const t6 = N('bpmnTask', 1150, 80, 'Deploy in produzione', { data: { owner: 'Luca Verdi', status: 'todo', priority: 'alta', duration: '1', cost: '400' } });
    const ms = N('milestone', 1365, 103, 'Rilascio v1.0', { data: { status: 'todo' } });
    const e = N('bpmnEnd', 1450, 98, 'Fine');
    N('note', 300, 250, 'Sprint di 2 settimane.\nRevisione con il cliente a fine sprint.');
    N('requirement', 900, 240, 'REQ-01\n--\nTempo di risposta delle pagine sotto i 2 secondi', { w: 220 });
    E(s, t1); E(t1, t2); E(t2, g1); E(g1, t3); E(g1, t4); E(t3, g2); E(t4, g2); E(g2, t5); E(t5, t6); E(t6, ms); E(ms, e);
    return d;
  } },
  { id: 'bpmn', name: 'Processo BPMN', desc: 'Gestione di un ordine tra cliente e azienda, con gateway e flussi di messaggi.', build: () => {
    const { d, N, E } = builder();
    N('lane', 0, 0, 'Cliente', { w: 960, h: 150 });
    N('lane', 0, 150, 'Azienda', { w: 960, h: 260 });
    const s = N('bpmnStart', 70, 55, 'Ordine necessario');
    const t1 = N('bpmnUserTask', 150, 37, 'Invia ordine');
    const t2 = N('bpmnServiceTask', 150, 227, 'Verifica disponibilità');
    const gw = N('bpmnGatewayX', 360, 240, 'Disponibile?');
    const t3 = N('bpmnUserTask', 470, 170, 'Prepara e spedisci');
    const end = N('bpmnEnd', 690, 188, 'Ordine evaso');
    const t4 = N('bpmnTask', 470, 300, 'Notifica ritardo');
    const msg = N('bpmnMessage', 790, 55, 'Avviso ricevuto');
    const end2 = N('bpmnEnd', 890, 55, 'Fine');
    const ds = N('bpmnDataStore', 198, 330, 'Magazzino');
    E(s, t1); E(t1, t2, '', { fromPort: 's', toPort: 'n' }); E(t2, gw); E(gw, t3, 'Sì'); E(gw, t4, 'No'); E(t3, end);
    E(t4, msg, '', { arrowStart: 'circleOpen', arrowEnd: 'triangleOpen', dashed: true, fromPort: 'e', toPort: 's' }); E(msg, end2);
    E(t2, ds, '', { arrowEnd: 'none', dashed: true, style: 'straight' });
    return d;
  } },
  { id: 'usecase', name: "Casi d'uso UML", desc: 'Attori e funzionalità di un e-commerce.', build: () => {
    const { d, N, E } = builder();
    N('container', 220, 0, 'Sistema e-commerce', { w: 380, h: 420 });
    const u1 = N('useCase', 310, 50, 'Registrati', { w: 200, h: 64 });
    const u2 = N('useCase', 310, 140, 'Effettua ordine', { w: 200, h: 64 });
    const u3 = N('useCase', 310, 230, 'Paga online', { w: 200, h: 64 });
    const u4 = N('useCase', 310, 320, 'Gestisci catalogo', { w: 200, h: 64 });
    const a1 = N('actor', 60, 130, 'Cliente');
    const a2 = N('actor', 720, 300, 'Amministratore');
    const st = { style: 'straight', arrowEnd: 'none' };
    E(a1, u1, '', st); E(a1, u2, '', st); E(a2, u4, '', st);
    E(u2, u3, '«include»', { arrowEnd: 'open', dashed: true, fromPort: 's', toPort: 'n' });
    return d;
  } },
  { id: 'class', name: 'Diagramma delle classi', desc: 'Ereditarietà, aggregazione e associazioni.', build: () => {
    const { d, N, E } = builder();
    const ut = N('umlClass', 230, 0, '«abstract»\nUtente\n--\n- id: int\n- email: String\n--\n+ login(): boolean', { w: 200 });
    const cl = N('umlClass', 0, 230, 'Cliente\n--\n- indirizzo: String\n--\n+ ordina(): Ordine', { w: 200 });
    const ad = N('umlClass', 460, 230, 'Amministratore\n--\n- ruolo: String\n--\n+ gestisciCatalogo(): void', { w: 220 });
    const or = N('umlClass', 0, 450, 'Ordine\n--\n- data: Date\n- totale: double\n--\n+ calcolaTotale(): double', { w: 200 });
    const pr = N('umlClass', 460, 450, 'Prodotto\n--\n- nome: String\n- prezzo: double', { w: 220 });
    E(cl, ut, '', { arrowEnd: 'triangleOpen', fromPort: 'n', toPort: 's' });
    E(ad, ut, '', { arrowEnd: 'triangleOpen', fromPort: 'n', toPort: 's' });
    E(cl, or, '1 … *', { arrowStart: 'diamondOpen', arrowEnd: 'none' });
    E(or, pr, 'contiene  *', { arrowEnd: 'open' });
    return d;
  } },
  { id: 'er', name: 'Modello ER', desc: 'Entità, chiavi e cardinalità in notazione a zampa di gallina.', build: () => {
    const { d, N, E } = builder();
    const cl = N('erEntity', 0, 0, 'Cliente\n--\nPK id_cliente\nnome\ncognome\nemail');
    const or = N('erEntity', 340, 0, 'Ordine\n--\nPK id_ordine\nFK id_cliente\ndata\ntotale');
    const pr = N('erEntity', 680, 0, 'Prodotto\n--\nPK id_prodotto\nnome\nprezzo');
    const dt = N('erEntity', 340, 260, 'Dettaglio_ordine\n--\nPK,FK id_ordine\nPK,FK id_prodotto\nquantità');
    E(cl, or, 'effettua', { arrowStart: 'oneOnly', arrowEnd: 'zeroMany' });
    E(or, dt, 'contiene', { arrowStart: 'oneOnly', arrowEnd: 'oneMany', fromPort: 's', toPort: 'n' });
    E(pr, dt, 'compare in', { arrowStart: 'oneOnly', arrowEnd: 'zeroMany', fromPort: 's', toPort: 'e' });
    return d;
  } },
  { id: 'network', name: 'Rete aziendale', desc: 'Internet, firewall, router, switch, PC, stampante, server e Wi-Fi.', build: () => {
    const { d, N, E } = builder();
    N('container', 360, -60, 'Rete LAN ufficio', { w: 640, h: 500 });
    const net = N('internet', 0, 175, 'Internet');
    const fw = N('firewall', 120, 178, 'Firewall');
    const rt = N('router', 250, 180, 'Router');
    const sw = N('switch', 400, 185, 'Switch');
    const pc1 = N('computer', 600, -10, 'PC Amministrazione');
    const pc2 = N('computer', 600, 110, 'PC Ufficio tecnico');
    const prn = N('printer', 600, 230, 'Stampante di rete');
    const srv = N('server', 780, -20, 'Server gestionale');
    const nas = N('nas', 780, 110, 'NAS backup');
    const ap = N('wifi', 600, 340, 'Access point');
    const lap = N('laptop', 780, 300, 'Portatile');
    const ph = N('smartphone', 900, 290, 'Smartphone');
    const st = { style: 'straight', arrowEnd: 'none', stroke: '#64748b' };
    E(net, fw, '', st); E(fw, rt, '', st); E(rt, sw, '', st);
    for (const t of [pc1, pc2, prn, srv, nas, ap]) E(sw, t, '', st);
    E(ap, lap, '', { ...st, dashed: true }); E(ap, ph, '', { ...st, dashed: true });
    return d;
  } },
  { id: 'dfd', name: 'Diagramma di flusso dei dati (DFD)', desc: 'Processi, entità esterne e archivi con i flussi di dati.', build: () => {
    const { d, N, E } = builder();
    const cl = N('dfdExternal', 0, 100, 'Cliente');
    const p1 = N('dfdProcess', 260, 75, '1.0\nGestione ordini');
    const st = N('dfdStore', 220, 300, 'D1  Ordini', { w: 200 });
    const p2 = N('dfdProcess', 540, 75, '2.0\nFatturazione');
    const am = N('dfdExternal', 800, 100, 'Amministrazione');
    E(cl, p1, 'dati ordine'); E(p1, st, 'ordine registrato', { fromPort: 's', toPort: 'n' }); E(p1, p2, 'ordine confermato');
    E(p2, am, 'fattura'); E(p1, cl, 'conferma', { fromPort: 'n', toPort: 'n', style: 'curve' });
    return d;
  } }
  ,{ id: 'roadmap', name: 'Piano di progetto (roadmap)', desc: 'Linea temporale, barre con avanzamento, attività di riepilogo e milestone.', tag: 'Modalità processo', process: true, build: () => {
    const { d, N, E } = builder();
    d.meta = { startDate: todayISO(), unit: 'giorni', workdays: false };
    N('timeline', 0, 0, 'Mese 1, Mese 2, Mese 3, Mese 4, Mese 5, Mese 6', { w: 720 });
    N('ganttSummary', 0, 92, 'Progetto gestionale', { w: 720 });
    const st = { fill: '#dbeafe', stroke: '#2563eb', fontColor: '#1e3a8a' };
    const b1 = N('ganttBar', 0, 135, 'Analisi', { w: 120, h: 34, ...C.green, data: { owner: 'Anna Rossi', status: 'done', duration: '30', progress: '100', cost: '4000' } });
    const b2 = N('ganttBar', 120, 190, 'Progettazione', { w: 120, h: 34, ...st, data: { owner: 'Marco Bianchi', status: 'doing', duration: '30', progress: '60', cost: '5000' } });
    const b3 = N('ganttBar', 240, 245, 'Sviluppo', { w: 240, h: 34, ...st, data: { owner: 'Luca Verdi', status: 'doing', duration: '60', progress: '15', cost: '12000', priority: 'alta' } });
    const b4 = N('ganttBar', 480, 300, 'Collaudo', { w: 120, h: 34, fill: '#f3e8ff', stroke: '#9333ea', fontColor: '#581c87', data: { owner: 'Giulia Gallo', status: 'todo', duration: '30', cost: '3000' } });
    const b5 = N('ganttBar', 480, 355, 'Formazione', { w: 120, h: 34, fill: '#f3e8ff', stroke: '#9333ea', fontColor: '#581c87', data: { owner: 'Sara Neri', status: 'todo', duration: '20', cost: '1500' } });
    const ms = N('milestone', 615, 405, 'Go-live', { data: { status: 'todo' } });
    N('timeMarker', 150, 70, 'Oggi', { h: 380 });
    N('progressRing', 790, 140, 'Avanzamento analisi', { data: { progress: '100' } });
    N('trafficLight', 807, 260, 'Stato sviluppo', { data: { status: 'doing' } });
    N('risk', 794, 390, 'Ritardo fornitore');
    const ed = { fromPort: 's', toPort: 'w', stroke: '#64748b' };
    E(b1, b2, '', ed); E(b2, b3, '', ed); E(b3, b4, '', ed); E(b3, b5, '', ed); E(b4, ms, '', ed); E(b5, ms, '', ed);
    return d;
  } }
  ,{ id: 'kanban', name: 'Bacheca Kanban', desc: 'Colonne Da fare / In corso / Fatto con schede attività.', tag: 'Modalità processo', process: true, build: () => {
    const { d, N } = builder();
    d.meta = { startDate: todayISO(), unit: 'giorni', workdays: true };
    N('kanbanColumn', 0, 0, 'Da fare', { stroke: '#64748b' });
    N('kanbanColumn', 250, 0, 'In corso', { stroke: '#2563eb' });
    N('kanbanColumn', 500, 0, 'In revisione', { stroke: '#9333ea' });
    N('kanbanColumn', 750, 0, 'Fatto', { stroke: '#16a34a' });
    const card = (x, y, t, data) => N('card', x, y, t, { w: 200, data });
    card(15, 50, 'Pagina di login\n--\nForm con validazione', { status: 'todo', owner: 'Sara Neri', duration: '2', priority: 'alta' });
    card(15, 160, 'Report mensile\n--\nEsportazione PDF dei dati', { status: 'todo', owner: 'Luca Verdi', duration: '3' });
    card(265, 50, 'API ordini\n--\nEndpoint REST e test', { status: 'doing', owner: 'Luca Verdi', duration: '5', progress: '40', priority: 'critica' });
    card(265, 160, 'Grafica dashboard\n--\nNuovi componenti', { status: 'doing', owner: 'Sara Neri', duration: '4', progress: '70' });
    card(515, 50, 'Gestione utenti\n--\nRuoli e permessi', { status: 'review', owner: 'Marco Bianchi', duration: '3', progress: '90' });
    card(765, 50, 'Database\n--\nSchema e migrazioni', { status: 'done', owner: 'Anna Rossi', duration: '4' });
    card(765, 160, 'Analisi requisiti\n--\nIncontri con il cliente', { status: 'done', owner: 'Anna Rossi', duration: '5' });
    return d;
  } }
  ,{ id: 'vsm', name: 'Mappa del flusso di valore (VSM)', desc: 'Fornitore, processi con tempi ciclo, scorte, spedizioni e kaizen.', build: () => {
    const { d, N, E } = builder();
    const sup = N('vsmFactory', 0, 0, 'Fornitore acciaio');
    const cus = N('vsmFactory', 860, 0, 'Cliente');
    const tr1 = N('vsmTruck', 18, 130, 'Ogni lunedì');
    const tr2 = N('vsmTruck', 878, 130, '2 volte/sett.');
    const i0 = N('vsmInventory', 150, 260, '5 giorni');
    const p1 = N('vsmProcess', 230, 220, 'Taglio\n--\nT/C = 30 s\nC/O = 1 h\nUptime = 85%');
    const i1 = N('vsmInventory', 410, 260, '2 giorni');
    const p2 = N('vsmProcess', 490, 220, 'Saldatura\n--\nT/C = 46 s\nC/O = 10 min\nUptime = 100%');
    const i2 = N('vsmInventory', 670, 260, '1,5 giorni');
    const p3 = N('vsmProcess', 750, 220, 'Assemblaggio\n--\nT/C = 62 s\nC/O = 0\nUptime = 100%');
    N('vsmOperator', 285, 372, '1 operatore'); N('vsmOperator', 545, 372, '2 operatori'); N('vsmOperator', 805, 372, '1 operatore');
    N('vsmKaizen', 470, 120, 'Ridurre il setup');
    N('text', 230, 470, 'Lead time: 8,5 giorni · Tempo a valore aggiunto: 138 s', { w: 640, bold: true });
    const ln = { stroke: '#334155' };
    E(sup, tr1, '', { ...ln, fromPort: 's', toPort: 'n' }); E(tr1, i0, '', { ...ln, fromPort: 's', toPort: 'w' });
    E(i0, p1, '', ln); E(p1, i1, '', { ...ln, dashed: true }); E(i1, p2, '', ln); E(p2, i2, '', { ...ln, dashed: true }); E(i2, p3, '', ln);
    E(p3, tr2, '', { ...ln, fromPort: 'e', toPort: 's' }); E(tr2, cus, '', { ...ln, fromPort: 'n', toPort: 's' });
    return d;
  } }
  ,{ id: 'cross', name: 'Diagramma interfunzionale', desc: 'Processo diviso per reparti con corsie verticali, documenti e approvazioni.', build: () => {
    const { d, N, E } = builder();
    N('laneV', 0, 0, 'Cliente', { w: 220, h: 560 });
    N('laneV', 220, 0, 'Ufficio vendite', { w: 240, h: 560 });
    N('laneV', 460, 0, 'Amministrazione', { w: 240, h: 560 });
    N('laneV', 700, 0, 'Magazzino', { w: 220, h: 560 });
    const a = N('terminal', 40, 60, 'Richiesta preventivo');
    const b = N('process', 265, 52, 'Prepara offerta');
    const c = N('email', 307, 170, 'Invia offerta');
    const dd = N('decision', 35, 230, 'Accetta?');
    const e = N('approved', 117, 380, 'Ordine firmato');
    const f = N('process', 505, 370, 'Verifica pagamento');
    const g = N('money', 556, 250, 'Acconto');
    const h = N('process', 735, 370, 'Spedisci merce');
    const end = N('terminal', 740, 480, 'Fine');
    const no = N('rejected', 117, 470, 'Offerta respinta');
    E(a, b); E(b, c, '', { fromPort: 's', toPort: 'n' }); E(c, dd, '', { fromPort: 's', toPort: 'e' }); E(dd, e, 'Sì', { fromPort: 's', toPort: 'n' });
    E(e, f, '', { fromPort: 'e', toPort: 'w' }); E(g, f, '', { fromPort: 's', toPort: 'n', dashed: true }); E(f, h); E(h, end);
    E(dd, no, 'No', { fromPort: 'w', toPort: 'w' });
    return d;
  } }
];
function docSVG(d) {
  const keep = doc, keepSel = sel;
  doc = d; sel = new Set();
  try { return buildExport({}); } finally { doc = keep; sel = keepSel; }
}
const tplThumbs = {};
function openTemplates() {
  if (editing) commitEdit();
  const grid = $('#tplGrid');
  grid.innerHTML = `<div class="tpl tpl-wizard" data-tplwz><div class="thumb">${icon('wand', 40)}</div><div class="info"><div class="name">Creazione guidata</div><div class="desc">Scrivi o incolla l'elenco delle attività: l'app crea processo, roadmap Gantt o Kanban già impaginati.</div><span class="tag">Consigliato</span></div></div>` + TEMPLATES.map(t => {
    if (!(t.id in tplThumbs)) {
      const r = t.id === 'blank' ? null : docSVG(t.build());
      tplThumbs[t.id] = r ? URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' })) : '';
    }
    return `<div class="tpl" data-tpl="${t.id}"><div class="thumb">${tplThumbs[t.id] ? `<img src="${tplThumbs[t.id]}" alt="">` : `<span style="color:var(--muted)">${icon('filePlus', 34)}</span>`}</div><div class="info"><div class="name">${esc(t.name)}</div><div class="desc">${esc(t.desc)}</div>${t.tag ? `<span class="tag">${esc(t.tag)}</span>` : ''}</div></div>`;
  }).join('');
  $('#tplBack').classList.add('show');
}
function closeTemplates() { $('#tplBack').classList.remove('show'); }
async function loadTemplate(id) {
  const t = TEMPLATES.find(x => x.id === id);
  if (!t || !(await confirmDiscard())) return;
  closeTemplates();
  doc = t.build();
  currentPath = null;
  undoStack.length = 0; redoStack.length = 0;
  sel = new Set();
  clearAutosave();
  dirty = true; setDirty(false);
  if (t.process) toggleProcessMode(true);
  render(); renderPanel(); renderDrawer();
  requestAnimationFrame(fitView);
}
$('#tplGrid').addEventListener('click', e => { if (e.target.closest('[data-tplwz]')) { openWizard(false); return; } const t = e.target.closest('[data-tpl]'); if (t) loadTemplate(t.dataset.tpl); });
$('#tplBack').addEventListener('pointerdown', e => { if (e.target.id === 'tplBack') closeTemplates(); });
document.querySelectorAll('[data-tclose]').forEach(b => b.addEventListener('click', closeTemplates));
window.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#tplBack').classList.contains('show')) closeTemplates(); }, true);

hydrateIcons($('#tplModal'));
if (settings.processMode) renderDrawer();
