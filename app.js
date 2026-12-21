'use strict';

/* ---------- Storage ---------- */
const KEY = 'kharch-data-v1';

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.entries) && Array.isArray(d.categories)) return d;
  } catch (e) { /* fall through */ }
  return { entries: [], categories: [] };
}

let data = load();

function save() {
  localStorage.setItem(KEY, JSON.stringify(data));
}

// Ask the browser not to evict our data.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

/* ---------- Helpers ---------- */
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

const fmt = (n) => 'PKR ' + Math.round(n).toLocaleString('en-US');
const fmtSigned = (n) => (n < 0 ? '-' : '') + fmt(Math.abs(n));

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function today() {
  const d = new Date();
  return ymd(d);
}
function ymd(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function monthKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
function monthName(key, short) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-US', short ? { month: 'short' } : { month: 'long', year: 'numeric' });
}
function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
}
function dayLabel(dateStr) {
  const t = today();
  const y = ymd(new Date(Date.now() - 86400000));
  if (dateStr === t) return 'Today';
  if (dateStr === y) return 'Yesterday';
  const [yy, mm, dd] = dateStr.split('-').map(Number);
  return new Date(yy, mm - 1, dd).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

function sorted(entries) {
  return entries.slice().sort((a, b) => (b.date.localeCompare(a.date)) || (b.created - a.created));
}
function inMonth(key) { return data.entries.filter((e) => e.date.startsWith(key)); }

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 1800);
}

function entryHTML(e, showDate) {
  const isOut = e.type === 'out';
  const title = isOut ? e.category : 'Added money';
  const subParts = [];
  if (showDate) subParts.push(dayLabel(e.date));
  if (e.note) subParts.push(e.note);
  const initial = isOut ? esc((e.category || '?').charAt(0).toUpperCase()) : '+';
  return `<li class="entry ${e.type}" data-id="${e.id}">
    <div class="dot">${initial}</div>
    <div class="info"><div class="title">${esc(title)}</div>${subParts.length ? `<div class="sub">${esc(subParts.join(' · '))}</div>` : ''}</div>
    <div class="amt">${isOut ? '-' : '+'}${fmt(e.amount)}</div>
  </li>`;
}

/* ---------- Navigation ---------- */
let currentView = 'home';
function showView(name) {
  currentView = name;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === name));
  render();
  window.scrollTo(0, 0);
}
$$('.tab').forEach((t) => t.addEventListener('click', () => showView(t.dataset.view)));

/* ---------- Render ---------- */
let histMonth = monthKey(new Date());
let repMonth = monthKey(new Date());

function render() {
  renderHome();
  if (currentView === 'history') renderHistory();
  if (currentView === 'reports') renderReports();
  if (currentView === 'settings') renderSettings();
}

function renderHome() {
  let bal = 0;
  for (const e of data.entries) bal += e.type === 'in' ? e.amount : -e.amount;
  const b = $('#balance');
  b.textContent = fmtSigned(bal);
  b.classList.toggle('negative', bal < 0);

  const m = inMonth(monthKey(new Date()));
  $('#month-in').textContent = fmt(m.filter((e) => e.type === 'in').reduce((s, e) => s + e.amount, 0));
  $('#month-out').textContent = fmt(m.filter((e) => e.type === 'out').reduce((s, e) => s + e.amount, 0));

  const recent = sorted(data.entries).slice(0, 15);
  $('#recent').innerHTML = recent.length
    ? recent.map((e) => entryHTML(e, true)).join('')
    : '<li class="empty">No entries yet.<br>Tap + to add money, or Kharch to log spending.</li>';
}

function renderHistory() {
  $('#hist-month').textContent = monthName(histMonth);
  const list = sorted(inMonth(histMonth));
  const tin = list.filter((e) => e.type === 'in').reduce((s, e) => s + e.amount, 0);
  const tout = list.filter((e) => e.type === 'out').reduce((s, e) => s + e.amount, 0);
  $('#hist-summary').innerHTML = `<span class="pos">In ${fmt(tin)}</span><span class="neg">Kharch ${fmt(tout)}</span>`;

  if (!list.length) { $('#history').innerHTML = '<div class="empty">Nothing this month.</div>'; return; }

  let html = '';
  let day = null;
  for (const e of list) {
    if (e.date !== day) {
      if (day !== null) html += '</ul>';
      day = e.date;
      const dayOut = list.filter((x) => x.date === day && x.type === 'out').reduce((s, x) => s + x.amount, 0);
      html += `<div class="day-head"><span>${dayLabel(day)}</span><span>${dayOut ? '-' + fmt(dayOut) : ''}</span></div><ul class="entry-list">`;
    }
    html += entryHTML(e, false);
  }
  html += '</ul>';
  $('#history').innerHTML = html;
}

function renderReports() {
  $('#rep-month').textContent = monthName(repMonth);
  const outs = inMonth(repMonth).filter((e) => e.type === 'out');
  const total = outs.reduce((s, e) => s + e.amount, 0);
  $('#rep-total').textContent = fmt(total);

  const prevTotal = inMonth(shiftMonth(repMonth, -1)).filter((e) => e.type === 'out').reduce((s, e) => s + e.amount, 0);
  let cmp = '';
  if (prevTotal > 0) {
    const diff = total - prevTotal;
    const pct = Math.round((Math.abs(diff) / prevTotal) * 100);
    cmp = diff === 0 ? 'Same as last month' : `${pct}% ${diff > 0 ? 'more' : 'less'} than last month (${fmt(prevTotal)})`;
  }
  $('#rep-compare').textContent = cmp;

  const byCat = {};
  for (const e of outs) {
    (byCat[e.category] = byCat[e.category] || { total: 0, items: [] });
    byCat[e.category].total += e.amount;
    byCat[e.category].items.push(e);
  }
  const cats = Object.entries(byCat).sort((a, b) => b[1].total - a[1].total);
  const max = cats.length ? cats[0][1].total : 1;

  $('#rep-cats').innerHTML = cats.length
    ? cats.map(([name, c]) => {
        const pct = total ? Math.round((c.total / total) * 100) : 0;
        const items = sorted(c.items).map((e) =>
          `<div><span>${esc(dayLabel(e.date))}${e.note ? ' · ' + esc(e.note) : ''}</span><span>${fmt(e.amount)}</span></div>`).join('');
        return `<li class="cat-bar">
          <div class="cat-bar-top"><span>${esc(name)}</span><span class="amt">${fmt(c.total)}</span></div>
          <div class="cat-bar-meta"><span>${c.items.length} ${c.items.length === 1 ? 'entry' : 'entries'}</span><span>${pct}%</span></div>
          <div class="bar"><div style="width:${(c.total / max) * 100}%"></div></div>
          <div class="cat-bar-entries">${items}</div>
        </li>`;
      }).join('')
    : '<li class="empty">No kharch this month.</li>';

  // 6-month trend ending at selected month
  const months = [];
  for (let i = 5; i >= 0; i--) months.push(shiftMonth(repMonth, -i));
  const totals = months.map((k) => inMonth(k).filter((e) => e.type === 'out').reduce((s, e) => s + e.amount, 0));
  const tmax = Math.max(1, ...totals);
  $('#rep-trend').innerHTML = months.map((k, i) => `
    <div class="trend-col ${k === repMonth ? 'current' : ''}" data-month="${k}">
      <div class="tval">${totals[i] ? shortNum(totals[i]) : ''}</div>
      <div class="tbar" style="height:${(totals[i] / tmax) * 100}%"></div>
      <div class="tlab">${monthName(k, true)}</div>
    </div>`).join('');
}

function shortNum(n) {
  if (n >= 1e7) return (n / 1e7).toFixed(1).replace(/\.0$/, '') + 'Cr';
  if (n >= 1e5) return (n / 1e5).toFixed(1).replace(/\.0$/, '') + 'L';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(n);
}

function renderSettings() {
  $('#cat-list').innerHTML = data.categories.length
    ? data.categories.map((c, i) => `<li data-i="${i}">
        <span>${esc(c)}</span>
        <button data-act="up" aria-label="Move up">▲</button>
        <button data-act="rename">Rename</button>
        <button data-act="delete" class="danger">Delete</button>
      </li>`).join('')
    : '<li class="empty" style="background:none">No categories yet. Add your first one above.</li>';
}

/* ---------- Month nav ---------- */
$$('[data-hist-month]').forEach((b) => b.addEventListener('click', () => {
  histMonth = shiftMonth(histMonth, Number(b.dataset.histMonth)); renderHistory();
}));
$$('[data-rep-month]').forEach((b) => b.addEventListener('click', () => {
  repMonth = shiftMonth(repMonth, Number(b.dataset.repMonth)); renderReports();
}));
$('#rep-trend').addEventListener('click', (ev) => {
  const col = ev.target.closest('.trend-col');
  if (col) { repMonth = col.dataset.month; renderReports(); }
});
$('#rep-cats').addEventListener('click', (ev) => {
  const li = ev.target.closest('.cat-bar');
  if (li) li.classList.toggle('open');
});

/* ---------- Entry sheet ---------- */
const sheet = $('#sheet');
let mode = 'out';
let amountStr = '';
let selectedCat = null;
let editingId = null;

function openSheet(m, entry) {
  mode = m;
  editingId = entry ? entry.id : null;
  amountStr = entry ? String(entry.amount) : '';
  selectedCat = entry && entry.type === 'out' ? entry.category : null;
  $('#entry-note').value = entry ? (entry.note || '') : '';
  $('#entry-date').value = entry ? entry.date : today();
  $('#sheet-title').textContent = (entry ? 'Edit ' : '') + (m === 'out' ? 'Kharch' : 'Add money');
  $('#sheet-delete').classList.toggle('show', !!entry);
  sheet.classList.toggle('mode-in', m === 'in');
  renderPicker();
  updateAmount();
  sheet.classList.add('show');
  $('#sheet-backdrop').classList.add('show');
}

function closeSheet() {
  sheet.classList.remove('show');
  $('#sheet-backdrop').classList.remove('show');
  document.activeElement && document.activeElement.blur();
}

function renderPicker() {
  const cats = data.categories.slice();
  // When editing an entry whose category was deleted, still show it.
  if (selectedCat && !cats.includes(selectedCat)) cats.push(selectedCat);
  $('#cat-picker').innerHTML =
    cats.map((c) => `<button class="chip ${c === selectedCat ? 'selected' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('') +
    '<button class="chip new" data-new="1">+ New</button>';
}

function updateAmount() {
  $('#amount').textContent = amountStr ? Number(amountStr).toLocaleString('en-US') : '0';
  const ok = Number(amountStr) > 0 && (mode === 'in' || selectedCat);
  $('#sheet-save').disabled = !ok;
}

$('#btn-add').addEventListener('click', () => openSheet('in'));
$('#btn-kharch').addEventListener('click', () => openSheet('out'));
$('#sheet-cancel').addEventListener('click', closeSheet);
$('#sheet-backdrop').addEventListener('click', closeSheet);

$('.keypad').addEventListener('click', (ev) => {
  const k = ev.target.closest('button');
  if (!k) return;
  const v = k.dataset.k;
  if (v === 'del') amountStr = amountStr.slice(0, -1);
  else if (amountStr.length < 10) amountStr = (amountStr + v).replace(/^0+/, '');
  updateAmount();
});

$('#cat-picker').addEventListener('click', (ev) => {
  const chip = ev.target.closest('.chip');
  if (!chip) return;
  if (chip.dataset.new) {
    const name = (prompt('New category name') || '').trim().slice(0, 30);
    if (!name) return;
    const existing = data.categories.find((c) => c.toLowerCase() === name.toLowerCase());
    if (!existing) { data.categories.push(name); save(); }
    selectedCat = existing || name;
  } else {
    selectedCat = chip.dataset.cat === selectedCat ? null : chip.dataset.cat;
  }
  renderPicker();
  updateAmount();
});

$('#sheet-save').addEventListener('click', () => {
  const amount = Number(amountStr);
  if (!(amount > 0)) return;
  if (mode === 'out' && !selectedCat) return;
  const fields = {
    type: mode,
    amount,
    category: mode === 'out' ? selectedCat : '',
    note: $('#entry-note').value.trim(),
    date: $('#entry-date').value || today(),
  };
  if (editingId) {
    const e = data.entries.find((x) => x.id === editingId);
    if (e) Object.assign(e, fields);
  } else {
    data.entries.push({ id: uid(), created: Date.now(), ...fields });
  }
  save();
  closeSheet();
  render();
  toast(editingId ? 'Updated' : mode === 'out' ? 'Kharch saved' : 'Money added');
});

$('#sheet-delete').addEventListener('click', () => {
  if (!editingId || !confirm('Delete this entry?')) return;
  data.entries = data.entries.filter((e) => e.id !== editingId);
  save();
  closeSheet();
  render();
  toast('Deleted');
});

// Tap an entry anywhere to edit it
document.addEventListener('click', (ev) => {
  const li = ev.target.closest('.entry[data-id]');
  if (!li) return;
  const e = data.entries.find((x) => x.id === li.dataset.id);
  if (e) openSheet(e.type, e);
});

/* ---------- Categories (settings) ---------- */
$('#cat-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const name = $('#cat-input').value.trim().slice(0, 30);
  if (!name) return;
  if (data.categories.some((c) => c.toLowerCase() === name.toLowerCase())) { toast('Already exists'); return; }
  data.categories.push(name);
  save();
  $('#cat-input').value = '';
  renderSettings();
});

$('#cat-list').addEventListener('click', (ev) => {
  const btn = ev.target.closest('button');
  if (!btn) return;
  const i = Number(btn.closest('li').dataset.i);
  const old = data.categories[i];
  if (btn.dataset.act === 'up' && i > 0) {
    [data.categories[i - 1], data.categories[i]] = [data.categories[i], data.categories[i - 1]];
  } else if (btn.dataset.act === 'rename') {
    const name = (prompt('Rename category', old) || '').trim().slice(0, 30);
    if (!name || name === old) return;
    if (data.categories.some((c, j) => j !== i && c.toLowerCase() === name.toLowerCase())) { toast('Already exists'); return; }
    data.categories[i] = name;
    data.entries.forEach((e) => { if (e.category === old) e.category = name; });
  } else if (btn.dataset.act === 'delete') {
    if (!confirm(`Delete "${old}"? Past entries keep this name.`)) return;
    data.categories.splice(i, 1);
  } else return;
  save();
  render();
});

/* ---------- CSV export / import ---------- */
function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

$('#btn-export').addEventListener('click', async () => {
  const rows = [['date', 'type', 'amount', 'category', 'note']];
  for (const e of sorted(data.entries).reverse()) {
    rows.push([e.date, e.type === 'in' ? 'income' : 'kharch', e.amount, e.category, e.note]);
  }
  // Keep categories that have no entries yet
  const used = new Set(data.entries.map((e) => e.category));
  for (const c of data.categories) if (!used.has(c)) rows.push(['', 'category', '', c, '']);

  const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  const name = `kharch-backup-${today()}.csv`;
  const file = new File([csv], name, { type: 'text/csv' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; }
    catch (err) { if (err.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
});

function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

$('#import-file').addEventListener('change', async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  const rows = parseCSV((await f.text()).replace(/^\uFEFF/, ''));
  const head = (rows.shift() || []).map((h) => h.trim().toLowerCase());
  const idx = (n) => head.indexOf(n);
  if (idx('date') < 0 || idx('type') < 0 || idx('amount') < 0) { alert('This does not look like a Kharch backup file.'); return; }

  const entries = [];
  const cats = [];
  for (const r of rows) {
    const type = (r[idx('type')] || '').trim().toLowerCase();
    const cat = (r[idx('category')] || '').trim();
    if (type === 'category') { if (cat && !cats.includes(cat)) cats.push(cat); continue; }
    const amount = Number(r[idx('amount')]);
    const date = (r[idx('date')] || '').trim();
    if (!(amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const isOut = type !== 'income';
    entries.push({
      id: uid(), created: Date.now() + entries.length, type: isOut ? 'out' : 'in',
      amount, date, category: isOut ? (cat || 'Other') : '', note: (r[idx('note')] || '').trim(),
    });
    if (isOut && !cats.includes(cat || 'Other')) cats.push(cat || 'Other');
  }
  if (!entries.length && !cats.length) { alert('No entries found in this file.'); return; }
  if (!confirm(`Replace all current data with ${entries.length} entries from this file?`)) return;
  data = { entries, categories: cats };
  save();
  render();
  toast('Imported');
});

/* ---------- Boot ---------- */
render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
