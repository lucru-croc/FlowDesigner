'use strict';
/* =====================================================================
   CREAZIONE GUIDATA: da un elenco di attività a processo, roadmap o Kanban
   ===================================================================== */

const WZ_KEYS = ['name', 'owner', 'duration', 'deps', 'status', 'progress', 'cost'];
const WZ_STATUS_WORDS = {
  'da fare': 'todo', todo: 'todo', 'non iniziato': 'todo', 'in corso': 'doing', doing: 'doing', 'in lavorazione': 'doing',
  'in revisione': 'review', revisione: 'review', review: 'review', completato: 'done', completata: 'done', fatto: 'done', done: 'done', concluso: 'done',
  bloccato: 'blocked', bloccata: 'blocked', blocked: 'blocked', sospeso: 'blocked'
};
const WZ_EXAMPLES = {
  software: { label: 'Sviluppo software', name: 'Sviluppo app gestionale', rows: [
    ['Raccolta requisiti', 'Anna Rossi', 5, '', 'done', 100, 2000],
    ['Analisi e progettazione', 'Marco Bianchi', 8, '1', 'done', 100, 3200],
    ['Sviluppo backend', 'Luca Verdi', 15, '2', 'doing', 40, 6000],
    ['Sviluppo frontend', 'Sara Neri', 10, '2', 'doing', 20, 4000],
    ['Test e QA', 'Giulia Gallo', 6, '3, 4', 'todo', '', 2400],
    ['Formazione utenti', 'Sara Neri', 3, '5', 'todo', '', 900],
    ['Rilascio', 'Luca Verdi', 0, '5, 6', 'todo', '', '']] },
  evento: { label: 'Evento', name: 'Organizzazione evento aziendale', rows: [
    ['Definizione budget', 'Paola', 2, '', 'done', 100, ''],
    ['Scelta location', 'Paola', 5, '1', 'doing', 50, 2000],
    ['Lista invitati', 'Marco', 3, '1', 'doing', 30, ''],
    ['Catering', 'Giulia', 4, '2', 'todo', '', 3500],
    ['Invio inviti', 'Marco', 2, '2, 3', 'todo', '', 200],
    ['Allestimento', 'Luca', 2, '4, 5', 'todo', '', 1200],
    ['Giornata dell\'evento', 'Paola', 1, '6', 'todo', '', '']] },
  studio: { label: 'Progetto di studio', name: 'Tesi / progetto di ricerca', rows: [
    ['Scelta dell\'argomento', '', 5, '', 'done', 100, ''],
    ['Ricerca bibliografica', '', 15, '1', 'doing', 60, ''],
    ['Raccolta dati', '', 20, '1', 'todo', '', ''],
    ['Analisi dei dati', '', 10, '3', 'todo', '', ''],
    ['Stesura capitoli', '', 25, '2, 4', 'todo', '', ''],
    ['Revisione con il relatore', '', 7, '5', 'todo', '', ''],
    ['Consegna', '', 0, '6', 'todo', '', '']] }
};
const wz = { rows: [], view: 'process', fromDoc: false, meta: {} };
const wzBack = $('#wzBack');
const blankRow = (deps = '') => ({ name: '', owner: '', duration: '', deps, status: '', progress: '', cost: '', data: null });

function withDoc(d, fn) {
  const keep = doc; doc = d; connectedCache = null;
  try { return fn(); } finally { doc = keep; connectedCache = null; }
}

/* ---------- Apertura ---------- */
function openWizard(fromDoc) {
  if (editing) commitEdit();
  closeTemplates();
  wz.fromDoc = !!fromDoc && doc.nodes.some(isStep);
  const m = doc.meta || {};
  wz.meta = wz.fromDoc
    ? { projectName: m.projectName || docTitle(), startDate: m.startDate || todayISO(), unit: m.unit || 'giorni', workdays: m.workdays ?? true }
    : { projectName: '', startDate: todayISO(), unit: 'giorni', workdays: true };
  if (wz.fromDoc) {
    wz.rows = rowsFromDoc();
    wz.view = doc.nodes.some(n => n.type === 'ganttBar') ? 'roadmap' : doc.nodes.some(n => n.type === 'kanbanColumn') ? 'kanban' : 'process';
  } else {
    wz.rows = [blankRow(), blankRow('1'), blankRow('2')];
    wz.view = 'process';
  }
  renderWizard();
  wzBack.classList.add('show');
  setTimeout(() => { const i = wzBack.querySelector(wz.fromDoc ? '[data-k=name]' : '[data-wm=projectName]'); if (i) i.focus(); }, 50);
}
function closeWizard() { wzBack.classList.remove('show'); }
function rowsFromDoc() {
  const c = computeCPM();
  const skip = new Set(['bpmnStart', 'bpmnEnd', 'terminal', 'umlInitial', 'umlFinal']);
  const steps = orderedSteps(c).filter(n => !skip.has(n.type));
  const idx = new Map(steps.map((n, i) => [n.id, i]));
  return steps.map(n => ({
    name: stepLabel(n), owner: n.data.owner || '', duration: n.data.duration ?? '',
    deps: visiblePreds(c, n.id).filter(id => idx.has(id)).map(id => idx.get(id) + 1).sort((a, b) => a - b).join(', '),
    status: n.data.status || '', progress: n.data.progress ?? '', cost: n.data.cost ?? '',
    data: JSON.parse(JSON.stringify(n.data || {}))
  }));
}

/* ---------- Disegno della finestra ---------- */
function renderWizard() {
  const m = wz.meta;
  $('#wzTitle').textContent = wz.fromDoc ? 'Modifica come elenco' : 'Crea progetto guidato';
  $('#wzGo').textContent = wz.fromDoc ? 'Aggiorna diagramma' : 'Crea diagramma';
  const views = [
    ['process', 'edgeOrtho', 'Processo', 'Attività collegate da frecce, disposte in automatico. Il Gantt è nel riepilogo.'],
    ['roadmap', 'gantt', 'Roadmap Gantt', 'Linea temporale con barre proporzionali alla durata, avanzamento e milestone.'],
    ['kanban', 'kanban', 'Kanban', 'Colonne per stato con una scheda per attività (senza frecce di dipendenza).']
  ];
  let h = `<div class="wz-top">
    <label class="grow">Nome progetto<input type="text" data-wm="projectName" value="${esc(m.projectName)}" placeholder="es. Nuovo sito web"></label>
    <label>Inizio<input type="date" data-wm="startDate" value="${esc(m.startDate)}"></label>
    <label>Unità<select data-wm="unit">${Object.entries(UNITS).map(([k, o]) => `<option value="${k}"${m.unit === k ? ' selected' : ''}>${o.label}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" data-wm="workdays"${m.workdays ? ' checked' : ''}> Solo giorni lavorativi</label>
  </div>
  <div class="wz-views">${views.map(([k, ic, t, dsc]) => `<button class="wz-view${wz.view === k ? ' on' : ''}" data-wv="${k}"><span class="wv-ic">${icon(ic, 20)}</span><span><b>${t}</b><small>${dsc}</small></span></button>`).join('')}</div>
  <div class="wz-bar"><span class="wz-label">Attività</span><span class="dr-spacer"></span><span class="wz-ex-l">Esempi:</span>${Object.entries(WZ_EXAMPLES).map(([k, e]) => `<button class="wz-chip" data-wex="${k}">${e.label}</button>`).join('')}<button class="wz-chip" data-wz="clear">Svuota</button></div>
  <div class="wz-grid-wrap"><table class="wz-grid"><thead><tr><th>#</th><th>Attività</th><th>Responsabile</th><th>Durata (${UNITS[m.unit] ? UNITS[m.unit].short : 'g'})</th><th title="Numeri delle attività che devono finire prima">Dipende da</th><th>Stato</th><th>Avanz. %</th><th>Costo €</th><th></th></tr></thead><tbody>`;
  wz.rows.forEach((r, i) => {
    h += `<tr data-r="${i}"><td class="n">${i + 1}</td>
      <td><input data-k="name" value="${esc(r.name)}" placeholder="Nome attività"></td>
      <td><input data-k="owner" value="${esc(r.owner)}" placeholder="—" list="wzOwners"></td>
      <td><input data-k="duration" type="number" min="0" step="0.5" value="${esc(r.duration)}" placeholder="0"></td>
      <td><input data-k="deps" value="${esc(r.deps)}" placeholder="es. 1, 2"></td>
      <td><select data-k="status">${opt(STATUS, r.status)}</select></td>
      <td><input data-k="progress" type="number" min="0" max="100" step="5" value="${esc(r.progress)}" placeholder="0"></td>
      <td><input data-k="cost" type="number" min="0" step="10" value="${esc(r.cost)}" placeholder="0"></td>
      <td><button class="icon-btn" data-wdel="${i}" title="Elimina riga">${icon('x', 14)}</button></td></tr>`;
  });
  h += `</tbody></table></div>
  <datalist id="wzOwners">${[...new Set([...owners(), ...wz.rows.map(r => r.owner).filter(Boolean)])].map(o => `<option value="${esc(o)}">`).join('')}</datalist>
  <button class="add-field" data-wz="add">${icon('plus', 14)}Aggiungi attività</button>`;
  $('#wzBody').innerHTML = h;
}

/* ---------- Eventi ---------- */
const wzBody = $('#wzBody');
wzBody.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.wm) { wz.meta[t.dataset.wm] = t.type === 'checkbox' ? t.checked : t.value; if (t.dataset.wm === 'unit') renderWizard(); return; }
  const k = t.dataset.k, tr = t.closest('[data-r]');
  if (k && tr) wz.rows[+tr.dataset.r][k] = t.value;
});
wzBody.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.wm) wz.meta[t.dataset.wm] = t.type === 'checkbox' ? t.checked : t.value;
});
wzBody.addEventListener('click', e => {
  const v = e.target.closest('[data-wv]');
  if (v) { wz.view = v.dataset.wv; wzBody.querySelectorAll('.wz-view').forEach(b => b.classList.toggle('on', b === v)); return; }
  const ex = e.target.closest('[data-wex]');
  if (ex) {
    const X = WZ_EXAMPLES[ex.dataset.wex];
    wz.rows = X.rows.map(([name, owner, duration, deps, status, progress, cost]) => ({ name, owner, duration: String(duration), deps, status, progress: String(progress), cost: String(cost), data: null }));
    if (!wz.meta.projectName) wz.meta.projectName = X.name;
    renderWizard(); return;
  }
  const del = e.target.closest('[data-wdel]');
  if (del) { deleteRow(+del.dataset.wdel); return; }
  const b = e.target.closest('[data-wz]');
  if (!b) return;
  if (b.dataset.wz === 'add') addRow(true);
  if (b.dataset.wz === 'clear') { wz.rows = [blankRow(), blankRow('1'), blankRow('2')]; renderWizard(); }
});
wzBody.addEventListener('keydown', e => {
  e.stopPropagation();
  const t = e.target, tr = t.closest('[data-r]');
  if (e.key === 'Enter' && tr) {
    e.preventDefault();
    const r = +tr.dataset.r, k = t.dataset.k;
    if (r === wz.rows.length - 1) addRow(false);
    const next = wzBody.querySelector(`[data-r="${r + 1}"] [data-k="${k}"]`);
    if (next) { next.focus(); if (next.select) next.select(); }
  }
});
wzBody.addEventListener('paste', e => {
  const t = e.target, tr = t.closest('[data-r]');
  if (!tr || !t.dataset.k) return;
  const text = (e.clipboardData || window.clipboardData).getData('text');
  if (!/[\t\n]/.test(text.trim())) return;
  e.preventDefault();
  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim());
  const sep = lines.some(l => l.includes('\t')) ? '\t' : ';';
  let r = +tr.dataset.r, n = 0;
  const c0 = WZ_KEYS.indexOf(t.dataset.k);
  for (const line of lines) {
    const cells = line.split(sep);
    if (n === 0 && /^(attivit|task|nome|fase)/i.test(cells[0].trim())) continue;
    while (wz.rows.length <= r) wz.rows.push(blankRow());
    cells.forEach((v, j) => {
      const k = WZ_KEYS[c0 + j]; if (!k) return;
      v = v.trim();
      if (k === 'status') v = WZ_STATUS_WORDS[v.toLowerCase()] || (STATUS[v] ? v : '');
      if (['duration', 'progress', 'cost'].includes(k)) v = v.replace(/[^\d.,]/g, '').replace(',', '.');
      wz.rows[r][k] = v;
    });
    r++; n++;
  }
  renderWizard();
  toast(`Incollate ${n} righe`);
});
function addRow(focus) {
  const last = wz.rows.length;
  const prev = wz.rows[last - 1];
  wz.rows.push(blankRow(prev && prev.name.trim() ? String(last) : ''));
  renderWizard();
  if (focus) { const i = wzBody.querySelector(`[data-r="${last}"] [data-k=name]`); if (i) i.focus(); }
  const wrapEl = wzBody.querySelector('.wz-grid-wrap'); if (wrapEl) wrapEl.scrollTop = wrapEl.scrollHeight;
}
function deleteRow(i) {
  wz.rows.splice(i, 1);
  // rinumera le dipendenze
  for (const r of wz.rows) {
    r.deps = parseNums(r.deps).filter(x => x !== i + 1).map(x => (x > i + 1 ? x - 1 : x)).join(', ');
  }
  if (!wz.rows.length) wz.rows.push(blankRow());
  renderWizard();
}
const parseNums = s => [...new Set(String(s || '').split(/[^\d]+/).filter(Boolean).map(Number))];
wzBack.addEventListener('pointerdown', e => { if (e.target === wzBack) closeWizard(); });
wzBack.addEventListener('keydown', e => { if (e.key === 'Escape') closeWizard(); });
document.querySelectorAll('[data-wzclose]').forEach(b => b.addEventListener('click', closeWizard));
$('#wzGo').addEventListener('click', () => wzGenerate());

/* ---------- Generazione ---------- */
function rowData(r) {
  const d = { ...(r.data || {}) };
  const set = (k, v) => { if (v === '' || v === null || v === undefined) delete d[k]; else d[k] = String(v); };
  set('owner', r.owner.trim()); set('status', r.status); set('duration', r.duration === '' ? '' : num(r.duration));
  set('progress', r.progress === '' ? '' : clamp(num(r.progress), 0, 100)); set('cost', r.cost === '' ? '' : num(r.cost));
  return d;
}
function cleanRows() {
  const keep = [], map = new Map();
  wz.rows.forEach((r, i) => { if (r.name.trim()) { map.set(i + 1, keep.length); keep.push(r); } });
  return keep.map((r, i) => ({ ...r, name: r.name.trim(), depIdx: parseNums(r.deps).map(x => map.get(x)).filter(j => j !== undefined && j !== i) }));
}
async function wzGenerate() {
  const rows = cleanRows();
  if (!rows.length) { toast('Scrivi almeno un\'attività.'); return; }
  if (!wz.fromDoc && !(await confirmDiscard())) return;
  const m = { ...(wz.fromDoc ? doc.meta || {} : {}), projectName: wz.meta.projectName.trim(), startDate: wz.meta.startDate, unit: wz.meta.unit, workdays: !!wz.meta.workdays };
  const d = wz.view === 'roadmap' ? buildRoadmap(rows, m) : wz.view === 'kanban' ? buildKanban(rows, m) : buildProcess(rows, m);
  if (wz.fromDoc) pushUndo();
  else { currentPath = null; undoStack.length = 0; redoStack.length = 0; clearAutosave(); }
  doc = d; sel = new Set(); connectedCache = null;
  closeWizard();
  setDirty(true);
  if (!settings.processMode) toggleProcessMode(true);
  render(); renderPanel(); renderDrawer();
  requestAnimationFrame(fitView);
  toast(wz.view === 'kanban' ? 'Bacheca creata. Nota: il Kanban non mostra le dipendenze tra attività.' : 'Diagramma creato: modifica i dati nel riepilogo in basso o nel pannello a destra.', [], 5000);
}
function addTitle(d, N, text, x, y) {
  if (!text) return;
  N('text', x, y, text, { w: 600, h: 36, fontSize: 20, bold: true, align: 'left', fontColor: '#0f172a' });
}
function buildProcess(rows, m) {
  const { d, N, E } = builder();
  d.meta = m;
  const start = N('bpmnStart', 0, 0, 'Inizio');
  // larghezza adatta al nome, così resta su una riga (fino a 320 px)
  const fitW = t => clamp(Math.ceil((textWidth(t, fontStr(14, false, false)) + 34) / 10) * 10, 150, 380);
  const nodes = rows.map(r => {
    const task = num(r.duration) > 0 || r.duration === '';
    return N(task ? 'bpmnTask' : 'milestone', 0, 0, r.name, task ? { data: rowData(r), w: fitW(r.name) } : { data: rowData(r) });
  });
  const hasSucc = new Set();
  rows.forEach((r, i) => {
    if (!r.depIdx.length) E(start, nodes[i]);
    for (const j of r.depIdx) { E(nodes[j], nodes[i]); hasSucc.add(j); }
  });
  const end = N('bpmnEnd', 0, 0, 'Fine');
  nodes.forEach((n, i) => { if (!hasSucc.has(i)) E(n, end); });
  layoutLayered(d, d.nodes);
  const b = withDoc(d, () => bounds(d.nodes, []));
  addTitle(d, N, m.projectName, b.x, b.y - 90);
  return d;
}
function buildRoadmap(rows, m) {
  const { d, N, E } = builder();
  d.meta = m;
  const bars = rows.map(r => N(num(r.duration) > 0 || r.duration === '' ? 'ganttBar' : 'milestone', 0, 0, r.name, { data: rowData(r), h: 34 }));
  rows.forEach((r, i) => { for (const j of r.depIdx) E(bars[j], bars[i], '', { stroke: '#64748b' }); });
  return withDoc(d, () => {
    const c = computeCPM(), u = UNITS[unitKey()];
    const total = Math.max(c.total, 1), px = Math.min(clamp(900 / total, 6, 60), 20000 / total), W = Math.max(total * px, 320);
    const order = bars.map((b, i) => i).sort((a, b) => (c.es[bars[a].id] ?? 0) - (c.es[bars[b].id] ?? 0) || a - b);
    const palette = [C.blue, C.green, C.purple, C.amber, C.cyan, C.red];
    order.forEach((i, row) => {
      const n = bars[i], es = c.es[n.id] ?? 0, y = 130 + row * 56;
      if (n.type === 'ganttBar') { n.x = r2(es * px); n.y = y; n.w = r2(Math.max(dur(n) * px, 28)); Object.assign(n, palette[row % palette.length]); }
      else { n.x = r2(es * px - 15); n.y = y + 2; }
    });
    // collegamenti "fine-inizio" (un'attività parte quando finisce la precedente)
    for (const e of d.edges) {
      const a = getNode(e.from), b = getNode(e.to);
      if (a && b && b.x > a.x + a.w / 2 + 6) { e.fromPort = 's'; e.toPort = 'w'; }
    }
    const k = clamp(Math.round(W / 120), 3, 10);
    const labels = [];
    for (let i = 0; i < k; i++) {
      const t = total * i / k;
      labels.push(m.startDate && u.days >= 1 ? fmtShort(dateAt(Math.floor(t * u.days))) : `${fmtNum(Math.round(t * 10) / 10)} ${u.short}`);
    }
    N('timeline', 0, 0, labels.join(', '), { w: r2(W) });
    N('ganttSummary', 0, 92, 'Intero progetto', { w: r2(W) });
    if (m.startDate) {
      const st = new Date(m.startDate + 'T00:00:00'), today = new Date(); today.setHours(0, 0, 0, 0);
      const t = (today - st) / 86400000 / u.days;
      if (t >= 0 && t <= total) N('timeMarker', r2(t * px - 10), 60, 'Oggi', { h: 110 + rows.length * 56 });
    }
    addTitle(d, N, m.projectName, 0, -70);
    return d;
  });
}
function buildKanban(rows, m) {
  const { d, N } = builder();
  d.meta = m;
  const cols = [['todo', 'Da fare', '#64748b'], ['doing', 'In corso', '#2563eb'], ['review', 'In revisione', '#9333ea'], ['done', 'Completato', '#16a34a']];
  if (rows.some(r => r.status === 'blocked')) cols.push(['blocked', 'Bloccato', '#dc2626']);
  const colNodes = {}, fill = {};
  cols.forEach(([k, t, col], i) => { colNodes[k] = N('kanbanColumn', i * 250, 0, t, { stroke: col }); fill[k] = 50; });
  rows.forEach(r => {
    const k = colNodes[r.status] ? r.status : 'todo';
    const data = rowData(r); if (!data.status) data.status = 'todo';
    const notes = (r.data && r.data.notes) ? '\n--\n' + r.data.notes : '';
    const card = N('card', colNodes[k].x + 15, fill[k], r.name + notes, { w: 200, h: notes ? 90 : 56, stroke: cols.find(c => c[0] === k)[2], data });
    if (!notes) Object.assign(card, { bold: true, align: 'left' });
    fitCompartments(card);
    fill[k] += card.h + 26;
  });
  const hMax = Math.max(420, ...Object.values(fill).map(v => v + 10));
  for (const c of Object.values(colNodes)) c.h = hMax;
  addTitle(d, N, m.projectName, 0, -70);
  return d;
}

/* ---------- Disposizione automatica a livelli ---------- */
function layoutLayered(d, movable) {
  withDoc(d, () => {
    const c = computeCPM();
    const ids = new Set(movable.filter(n => c.byId.has(n.id)).map(n => n.id));
    const lvl = {};
    for (const id of c.order) lvl[id] = Math.max(0, ...(c.pred.get(id) || []).map(p => lvl[p] + 1));
    const levels = [];
    for (const id of c.order) { if (!ids.has(id)) continue; (levels[lvl[id]] = levels[lvl[id]] || []).push(getNode(id)); }
    const pos = new Map(d.nodes.map((n, i) => [n.id, i]));
    const extra = n => (SHAPES[n.type].labelBelow ? 30 : 0) + 24;
    const rowStep = Math.max(...movable.map(n => n.h + extra(n)), 80) + 30;
    let x = 0;
    for (const col of levels.filter(Boolean)) {
      col.sort((a, b) => (a.y - b.y) || (pos.get(a.id) - pos.get(b.id)));
      const cw = Math.max(...col.map(n => n.w));
      col.forEach((n, k) => {
        n.x = snapV(x + (cw - n.w) / 2);
        n.y = snapV((k - (col.length - 1) / 2) * rowStep - n.h / 2);
      });
      x += cw + 80;
    }
    for (const e of d.edges) if (ids.has(e.from) && ids.has(e.to)) { e.fromPort = null; e.toPort = null; }
  });
}
function autoArrange() {
  const steps = doc.nodes.filter(isStep);
  if (steps.length < 2) { toast('Servono almeno due attività collegate da riordinare.'); return; }
  pushUndo();
  const b0 = bounds(steps, []);
  layoutLayered(doc, steps);
  const b1 = bounds(steps, []);
  for (const n of steps) { n.x = snapV(n.x + b0.x - b1.x); n.y = snapV(n.y + b0.y - b1.y); }
  changed(); renderPanel();
  requestAnimationFrame(fitView);
  toast('Attività riordinate in sequenza (Ctrl+Z per annullare)');
}

hydrateIcons($('#wzModal'));
