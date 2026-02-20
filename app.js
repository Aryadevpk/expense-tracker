/**
 * app.js — Expense Tracker Application Logic
 * Clean, modular structure with separate concerns:
 *   1. Constants & State
 *   2. Storage helpers
 *   3. Utility helpers
 *   4. Render functions
 *   5. Chart functions
 *   6. Event handlers
 *   7. Modal controllers
 *   8. Init
 */

'use strict';

/* =============================================================
   1. CONSTANTS & STATE
============================================================= */

const STORAGE_KEY_EXPENSES   = 'et_expenses_v1';
const STORAGE_KEY_CATEGORIES = 'et_categories_v1';

const DEFAULT_CATEGORIES = [
  'Food', 'Travel', 'Fuel', 'Groceries',
  'Shopping', 'Bills', 'Health', 'Entertainment', 'Other'
];

const PERIOD_OPTIONS = [
  { value: 'this-month', label: 'This month'  },
  { value: 'last-month', label: 'Last month'  },
  { value: 'this-week',  label: 'This week'   },
  { value: 'last-30',    label: 'Last 30 days'},
  { value: 'all',        label: 'All time'    },
];

// Application state
let state = {
  expenses:   [],
  categories: [...DEFAULT_CATEGORIES],
  charts:     { week: null, month: null, category: null },
  editingId:  null,
};

/* =============================================================
   2. STORAGE
============================================================= */

function storageLoad() {
  try {
    const expenses   = JSON.parse(localStorage.getItem(STORAGE_KEY_EXPENSES)   || '[]');
    const categories = JSON.parse(localStorage.getItem(STORAGE_KEY_CATEGORIES) || '[]');
    if (Array.isArray(expenses))             state.expenses   = expenses;
    if (Array.isArray(categories) && categories.length) state.categories = categories;
  } catch (err) {
    console.error('Storage read error:', err);
  }
}

function storageSave() {
  localStorage.setItem(STORAGE_KEY_EXPENSES,   JSON.stringify(state.expenses));
  localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(state.categories));
}

/* =============================================================
   3. UTILITY HELPERS
============================================================= */

/** Format number as Indian Rupee string */
function fmtCurrency(amount) {
  return '₹' + Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Today as YYYY-MM-DD */
function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

/** Safe HTML escape */
function escapeHtml(str) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return (str || '').replace(/[&<>"']/g, ch => map[ch]);
}

/** Generate a color palette for charts */
function colorPalette(count) {
  const base = [
    '#4f9dff','#f59e0b','#22d46e','#ff5c6a',
    '#a06aff','#14b8a6','#f97316','#ec4899',
    '#38bdf8','#facc15',
  ];
  return Array.from({ length: count }, (_, i) => base[i % base.length]);
}

/** Check if a date string falls within the selected period */
function isWithinPeriod(dateStr, period) {
  const d     = new Date(dateStr + 'T00:00:00');
  const today = new Date();

  switch (period) {
    case 'this-week': {
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() - today.getDay());
      startOfWeek.setHours(0, 0, 0, 0);
      return d >= startOfWeek && d <= today;
    }
    case 'last-30': {
      const back30 = new Date(today);
      back30.setDate(today.getDate() - 29);
      back30.setHours(0, 0, 0, 0);
      return d >= back30 && d <= today;
    }
    case 'this-month':
      return d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
    case 'last-month': {
      const month = today.getMonth() === 0 ? 11 : today.getMonth() - 1;
      const year  = today.getMonth() === 0 ? today.getFullYear() - 1 : today.getFullYear();
      return d.getMonth() === month && d.getFullYear() === year;
    }
    default:
      return true;
  }
}

/** Get the number of days in last month */
function daysInLastMonth() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 0).getDate();
}

/** Count unique date strings in a list */
function uniqueDateCount(list) {
  return new Set(list.map(e => e.date)).size;
}

/** Range of days between earliest and latest expense */
function daySpan(list) {
  if (!list.length) return 0;
  const timestamps = list.map(e => new Date(e.date).getTime());
  return Math.max(1, Math.round((Math.max(...timestamps) - Math.min(...timestamps)) / 86400000) + 1);
}

/* =============================================================
   4. DOM ELEMENT CACHE
============================================================= */

const DOM = {
  // Form
  form:           () => document.getElementById('expense-form'),
  dateInput:      () => document.getElementById('date'),
  amountInput:    () => document.getElementById('amount'),
  categorySelect: () => document.getElementById('category'),
  noteInput:      () => document.getElementById('note'),
  submitIcon:     () => document.getElementById('submit-icon'),
  submitLabel:    () => document.getElementById('submit-label'),

  // Filters
  periodSelect:      () => document.getElementById('filter-period'),
  filterCatSelect:   () => document.getElementById('filter-category'),
  searchInput:       () => document.getElementById('search'),

  // KPIs
  kpiTotal:      () => document.getElementById('kpi-total'),
  kpiPeriod:     () => document.getElementById('kpi-period'),
  kpiDaily:      () => document.getElementById('kpi-daily'),
  kpiDays:       () => document.getElementById('kpi-days'),
  kpiTopCat:     () => document.getElementById('kpi-topcat'),
  kpiTopCatAmt:  () => document.getElementById('kpi-topcat-amt'),

  // Table
  tbody:         () => document.getElementById('tbody'),
  countLabel:    () => document.getElementById('count-label'),
  emptyState:    () => document.getElementById('empty-state'),

  // Buttons
  btnManageCats: () => document.getElementById('btn-manage-categories'),
  btnClearAll:   () => document.getElementById('btn-clear-all'),

  // Edit Modal
  modalEdit:      () => document.getElementById('modal-edit'),
  editForm:       () => document.getElementById('edit-form'),
  editId:         () => document.getElementById('edit-id'),
  editDate:       () => document.getElementById('edit-date'),
  editAmount:     () => document.getElementById('edit-amount'),
  editCategory:   () => document.getElementById('edit-category'),
  editNote:       () => document.getElementById('edit-note'),
  modalEditClose: () => document.getElementById('modal-edit-close'),
  modalEditCancel:() => document.getElementById('modal-edit-cancel'),

  // Categories Modal
  modalCats:      () => document.getElementById('modal-cats'),
  catsList:       () => document.getElementById('cats-list'),
  catsNewInput:   () => document.getElementById('cats-new-input'),
  catsAddBtn:     () => document.getElementById('cats-add-btn'),
  modalCatsClose: () => document.getElementById('modal-cats-close'),
  modalCatsCancel:() => document.getElementById('modal-cats-cancel'),

  // Toast
  toast:          () => document.getElementById('toast'),
};

/* =============================================================
   5. TOAST NOTIFICATION
============================================================= */

let _toastTimer = null;

function showToast(message, type = 'success') {
  const el = DOM.toast();
  el.textContent = message;
  el.className = 'toast' + (type === 'error' ? ' toast--error' : '');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 2800);
}

/* =============================================================
   6. FILTER LOGIC
============================================================= */

function getFilteredExpenses() {
  const period = DOM.periodSelect().value;
  const cat    = DOM.filterCatSelect().value;
  const query  = (DOM.searchInput().value || '').toLowerCase().trim();

  return state.expenses.filter(exp => {
    if (period !== 'all' && !isWithinPeriod(exp.date, period)) return false;
    if (cat && exp.category !== cat)                           return false;
    if (query && !(exp.note || '').toLowerCase().includes(query)) return false;
    return true;
  });
}

/* =============================================================
   7. RENDER — DROPDOWNS
============================================================= */

function renderCategoryOptions() {
  const catSel      = DOM.categorySelect();
  const filterCat   = DOM.filterCatSelect();
  const editCat     = DOM.editCategory();

  const savedCat   = catSel.value;
  const savedFilter = filterCat.value;
  const savedEdit   = editCat.value;

  catSel.innerHTML    = '';
  filterCat.innerHTML = '<option value="">All categories</option>';
  editCat.innerHTML   = '';

  state.categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;

    catSel.appendChild(opt.cloneNode(true));
    filterCat.appendChild(opt.cloneNode(true));
    editCat.appendChild(opt.cloneNode(true));
  });

  // Restore saved values
  if (savedCat)    catSel.value    = savedCat;
  if (savedFilter) filterCat.value = savedFilter;
  if (savedEdit)   editCat.value   = savedEdit;
}

function renderPeriodOptions() {
  const el = DOM.periodSelect();
  el.innerHTML = '';
  PERIOD_OPTIONS.forEach(({ value, label }) => {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    el.appendChild(opt);
  });
}

/* =============================================================
   8. RENDER — KPI CARDS
============================================================= */

function renderKPIs(filtered) {
  const periodEl  = DOM.periodSelect();
  const periodLabel = periodEl.options[periodEl.selectedIndex]?.textContent || '—';

  // Total
  const total = filtered.reduce((sum, e) => sum + e.amount, 0);
  DOM.kpiTotal().textContent  = fmtCurrency(total);
  DOM.kpiPeriod().textContent = periodLabel;

  // Days & avg
  let days = uniqueDateCount(filtered);
  if (!days) {
    const period = periodEl.value;
    const fallback = {
      'this-week':  7,
      'last-30':    30,
      'this-month': new Date().getDate(),
      'last-month': daysInLastMonth(),
      'all':        Math.max(1, daySpan(state.expenses)),
    };
    days = fallback[period] || Math.max(1, daySpan(filtered));
  }
  DOM.kpiDays().textContent  = days + ' days';
  DOM.kpiDaily().textContent = fmtCurrency(days ? total / days : 0);

  // Top category
  const byCat = filtered.reduce((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + e.amount;
    return acc;
  }, {});
  const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
  DOM.kpiTopCat().textContent    = top ? top[0] : '—';
  DOM.kpiTopCatAmt().textContent = fmtCurrency(top ? top[1] : 0);
}

/* =============================================================
   9. RENDER — TABLE
============================================================= */

function renderTable(filtered) {
  const tbody      = DOM.tbody();
  const emptyState = DOM.emptyState();
  const countLabel = DOM.countLabel();

  // Sort newest first
  const sorted = [...filtered].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
  );

  if (!sorted.length) {
    tbody.innerHTML = '';
    emptyState.classList.remove('hidden');
    countLabel.textContent = '0 items';
    return;
  }

  emptyState.classList.add('hidden');
  countLabel.textContent = sorted.length + ' item' + (sorted.length !== 1 ? 's' : '');

  tbody.innerHTML = sorted.map(exp => `
    <tr data-id="${exp.id}">
      <td class="td-date">${escapeHtml(exp.date)}</td>
      <td class="td-amount">${fmtCurrency(exp.amount)}</td>
      <td><span class="tag">${escapeHtml(exp.category)}</span></td>
      <td class="td-note" title="${escapeHtml(exp.note || '')}">${escapeHtml(exp.note || '—')}</td>
      <td>
        <div class="row-actions">
          <button class="btn btn--ghost btn--icon" data-action="edit" data-id="${exp.id}" title="Edit">✏️</button>
          <button class="btn btn--danger-ghost btn--icon" data-action="delete" data-id="${exp.id}" title="Delete">🗑️</button>
        </div>
      </td>
    </tr>
  `).join('');
}

/* =============================================================
   10. CHARTS
============================================================= */

const CHART_DEFAULTS = {
  tickColor: '#9aadcc',
  gridColor: 'rgba(255,255,255,0.05)',
  fontFamily: "'Inter', sans-serif",
};

function destroyChart(key) {
  if (state.charts[key]) {
    state.charts[key].destroy();
    state.charts[key] = null;
  }
}

function buildWeekData() {
  const today = new Date();
  const labels = [];
  const data   = [];
  for (let i = 6; i >= 0; i--) {
    const d   = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    labels.push(d.toLocaleDateString(undefined, { weekday: 'short' }));
    data.push(
      Number(
        state.expenses
          .filter(e => e.date === key)
          .reduce((s, e) => s + e.amount, 0)
          .toFixed(2)
      )
    );
  }
  return { labels, data };
}

function buildMonthData() {
  const today = new Date();
  const labels = [];
  const data   = [];
  for (let i = 5; i >= 0; i--) {
    const d   = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const key = d.toISOString().slice(0, 7);
    labels.push(d.toLocaleDateString(undefined, { month: 'short' }));
    data.push(
      Number(
        state.expenses
          .filter(e => e.date.slice(0, 7) === key)
          .reduce((s, e) => s + e.amount, 0)
          .toFixed(2)
      )
    );
  }
  return { labels, data };
}

function renderCharts(filtered) {
  const { tickColor, gridColor } = CHART_DEFAULTS;

  const sharedScales = {
    x: { ticks: { color: tickColor, font: { size: 11 } }, grid: { color: gridColor } },
    y: { ticks: { color: tickColor, font: { size: 11 }, callback: v => '₹' + v }, grid: { color: gridColor } },
  };

  // WEEK CHART
  destroyChart('week');
  const weekData = buildWeekData();
  state.charts.week = new Chart(document.getElementById('weekChart'), {
    type: 'bar',
    data: {
      labels: weekData.labels,
      datasets: [{
        label: '₹',
        data: weekData.data,
        backgroundColor: 'rgba(79,157,255,0.7)',
        borderColor: '#4f9dff',
        borderWidth: 1,
        borderRadius: 6,
      }],
    },
    options: {
      responsive: true,
      animation: { duration: 500 },
      scales: sharedScales,
      plugins: { legend: { display: false } },
    },
  });

  // MONTH CHART
  destroyChart('month');
  const monthData = buildMonthData();
  state.charts.month = new Chart(document.getElementById('monthChart'), {
    type: 'line',
    data: {
      labels: monthData.labels,
      datasets: [{
        label: 'Monthly total',
        data: monthData.data,
        borderColor: '#22d46e',
        backgroundColor: 'rgba(34,212,110,0.1)',
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointBackgroundColor: '#22d46e',
      }],
    },
    options: {
      responsive: true,
      animation: { duration: 500 },
      scales: sharedScales,
      plugins: { legend: { display: false } },
    },
  });

  // CATEGORY DOUGHNUT
  destroyChart('category');
  const catTotals = filtered.reduce((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + e.amount;
    return acc;
  }, {});
  let catLabels = Object.keys(catTotals);
  let catData   = catLabels.map(k => Number(catTotals[k].toFixed(2)));
  if (!catLabels.length) { catLabels = ['No data']; catData = [1]; }

  state.charts.category = new Chart(document.getElementById('categoryChart'), {
    type: 'doughnut',
    data: {
      labels: catLabels,
      datasets: [{
        data: catData,
        backgroundColor: colorPalette(catLabels.length),
        borderWidth: 0,
        hoverOffset: 6,
      }],
    },
    options: {
      responsive: true,
      animation: { duration: 500 },
      plugins: {
        legend: {
          labels: { color: tickColor, font: { size: 11 }, boxWidth: 12 },
        },
      },
    },
  });
}

/* =============================================================
   11. MASTER RENDER
============================================================= */

function renderAll() {
  renderCategoryOptions();
  const filtered = getFilteredExpenses();
  renderTable(filtered);
  renderKPIs(filtered);
  renderCharts(filtered);
}

/* =============================================================
   12. EXPENSE ACTIONS (Add / Edit / Delete)
============================================================= */

function handleAddExpense(e) {
  e.preventDefault();

  const amount = parseFloat(DOM.amountInput().value);
  if (!(amount > 0)) {
    showToast('Please enter a valid amount.', 'error');
    return;
  }

  const newExpense = {
    id:        crypto.randomUUID(),
    date:      DOM.dateInput().value || todayISO(),
    amount:    Math.round(amount * 100) / 100,
    category:  DOM.categorySelect().value || 'Other',
    note:      DOM.noteInput().value.trim(),
    createdAt: new Date().toISOString(),
  };

  state.expenses.unshift(newExpense);
  storageSave();
  renderAll();
  DOM.form().reset();
  DOM.dateInput().value = todayISO();
  showToast('Expense added ✓');
}

function handleDeleteExpense(id) {
  if (!confirm('Delete this expense entry?')) return;
  state.expenses = state.expenses.filter(e => e.id !== id);
  storageSave();
  renderAll();
  showToast('Expense deleted.');
}

function handleClearAll() {
  if (!confirm('This will permanently remove ALL expense data. Continue?')) return;
  state.expenses = [];
  storageSave();
  renderAll();
  showToast('All data cleared.');
}

/* =============================================================
   13. EDIT MODAL
============================================================= */

function openEditModal(id) {
  const exp = state.expenses.find(e => e.id === id);
  if (!exp) return;

  state.editingId = id;

  // Populate form
  DOM.editId().value       = exp.id;
  DOM.editDate().value     = exp.date;
  DOM.editAmount().value   = exp.amount;
  DOM.editNote().value     = exp.note || '';

  renderCategoryOptions();
  DOM.editCategory().value = exp.category;

  DOM.modalEdit().classList.remove('hidden');
  DOM.editAmount().focus();
}

function closeEditModal() {
  DOM.modalEdit().classList.add('hidden');
  state.editingId = null;
}

function handleSaveEdit(e) {
  e.preventDefault();

  const id     = DOM.editId().value;
  const exp    = state.expenses.find(e => e.id === id);
  if (!exp) return;

  const amount = parseFloat(DOM.editAmount().value);
  if (!(amount > 0)) {
    showToast('Invalid amount.', 'error');
    return;
  }

  Object.assign(exp, {
    date:     DOM.editDate().value || exp.date,
    amount:   Math.round(amount * 100) / 100,
    category: DOM.editCategory().value || exp.category,
    note:     DOM.editNote().value.trim(),
  });

  storageSave();
  renderAll();
  closeEditModal();
  showToast('Expense updated ✓');
}

/* =============================================================
   14. CATEGORIES MODAL
============================================================= */

function renderCatsModal() {
  const list = DOM.catsList();
  list.innerHTML = '';

  state.categories.forEach(cat => {
    const chip = document.createElement('span');
    chip.className = 'cat-chip';
    chip.innerHTML = `
      ${escapeHtml(cat)}
      <button class="cat-chip__del" data-cat="${escapeHtml(cat)}" title="Remove ${escapeHtml(cat)}">✕</button>
    `;
    list.appendChild(chip);
  });
}

function openCatsModal() {
  renderCatsModal();
  DOM.catsNewInput().value = '';
  DOM.modalCats().classList.remove('hidden');
  DOM.catsNewInput().focus();
}

function closeCatsModal() {
  DOM.modalCats().classList.add('hidden');
  renderAll();
}

function handleAddCategory() {
  const name = DOM.catsNewInput().value.trim();
  if (!name) return;

  if (state.categories.map(c => c.toLowerCase()).includes(name.toLowerCase())) {
    showToast('Category already exists.', 'error');
    return;
  }

  state.categories.push(name);
  storageSave();
  renderCatsModal();
  DOM.catsNewInput().value = '';
  showToast(`"${name}" added.`);
}

function handleDeleteCategory(catName) {
  if (state.categories.length <= 1) {
    showToast('Need at least one category.', 'error');
    return;
  }

  state.categories = state.categories.filter(c => c !== catName);
  storageSave();
  renderCatsModal();
}

/* =============================================================
   15. EVENT LISTENERS
============================================================= */

function attachEventListeners() {
  // Add expense form
  DOM.form().addEventListener('submit', handleAddExpense);

  // Filter controls
  DOM.periodSelect().addEventListener('change', renderAll);
  DOM.filterCatSelect().addEventListener('change', renderAll);
  DOM.searchInput().addEventListener('input', () => {
    const filtered = getFilteredExpenses();
    renderTable(filtered);
    renderKPIs(filtered);
  });

  // Header buttons
  DOM.btnManageCats().addEventListener('click', openCatsModal);
  DOM.btnClearAll().addEventListener('click', handleClearAll);

  // Table row actions (event delegation)
  DOM.tbody().addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === 'edit')   openEditModal(id);
    if (action === 'delete') handleDeleteExpense(id);
  });

  // Edit modal
  DOM.editForm().addEventListener('submit', handleSaveEdit);
  DOM.modalEditClose().addEventListener('click', closeEditModal);
  DOM.modalEditCancel().addEventListener('click', closeEditModal);
  DOM.modalEdit().addEventListener('click', e => {
    if (e.target === DOM.modalEdit()) closeEditModal();
  });

  // Categories modal
  DOM.catsAddBtn().addEventListener('click', handleAddCategory);
  DOM.catsNewInput().addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); handleAddCategory(); }
  });
  DOM.catsList().addEventListener('click', e => {
    const btn = e.target.closest('.cat-chip__del');
    if (btn) handleDeleteCategory(btn.dataset.cat);
  });
  DOM.modalCatsClose().addEventListener('click', closeCatsModal);
  DOM.modalCatsCancel().addEventListener('click', closeCatsModal);
  DOM.modalCats().addEventListener('click', e => {
    if (e.target === DOM.modalCats()) closeCatsModal();
  });

  // Close modals on Escape key
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!DOM.modalEdit().classList.contains('hidden'))  closeEditModal();
    if (!DOM.modalCats().classList.contains('hidden'))  closeCatsModal();
  });
}

/* =============================================================
   16. INIT
============================================================= */

function init() {
  storageLoad();
  renderPeriodOptions();

  // Set today as default date
  DOM.dateInput().value = todayISO();

  renderAll();
  attachEventListeners();
}

document.addEventListener('DOMContentLoaded', init);
