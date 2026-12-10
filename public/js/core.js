// Core: constants, templates, state, storage, calculations and the page shell.

/* ---------- constants ---------- */
const FREQ = { week: 52 / 12, month: 1, quarter: 1 / 3, halfyear: 1 / 6, year: 1 / 12 };
const GROUP_TYPES = ['income', 'expense', 'saving'];
const VIEWS = ['dashboard', 'month', 'budget', 'fixed', 'year', 'goals', 'wealth', 'import', 'accounts', 'settings'];
const ICONS = {
  dashboard: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  month: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  budget: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10.5h18M7 15h4"/>',
  fixed: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  year: '<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>',
  goals: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  wealth: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  import: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
  accounts: '<circle cx="9" cy="8" r="3.3"/><path d="M3 20c0-3.3 2.7-5.6 6-5.6s6 2.3 6 5.6"/><path d="M16 4.6a3.2 3.2 0 0 1 0 6.3M18 14.6c1.9.7 3 2.4 3 5"/>',
  settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v2.6M12 18.9v2.6M4.6 4.6l1.9 1.9M17.5 17.5l1.9 1.9M2.5 12h2.6M18.9 12h2.6M4.6 19.4l1.9-1.9M17.5 6.5l1.9-1.9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16" height="11" rx="2.5"/><path d="M16 13.5h1.5"/>',
  out: '<path d="M7 17 17 7M9 7h8v8"/>',
  in: '<path d="M17 7 7 17M15 17H7V9"/>',
  piggy: '<path d="M5 11a7 6 0 0 1 12.5-3.5L20 7v4l-1.5 1A7 6 0 0 1 15 16.5V19h-2.5v-1.6a8 8 0 0 1-3 0V19H7v-2.6A6 6 0 0 1 5 11z"/><circle cx="15" cy="10.5" r=".6" fill="currentColor"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
};
const icon = (n, sz = 22, sw = 1.8) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

/* ---------- app state ---------- */
let S, view = 'dashboard', month = new Date().getMonth(), period = 'month';
let BOOKS = [], PEOPLE = [], CUR = null, ALL = null, SETTINGS = null;
const DESKTOP = !!window.desktop;

/* ---------- small helpers ---------- */
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = n => String(n).padStart(2, '0');
const mk = m => `${S.year}-${pad(m + 1)}`;
const ym = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const ymIdx = s => { const [y, m] = String(s || '').split('-').map(Number); return y && m ? y * 12 + m - 1 : null; };
const ymFromIdx = i => `${MONTHS_FULL[i % 12]} ${Math.floor(i / 12)}`;
const nowIdx = () => ymIdx(ym(new Date()));
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
function addMonthsISO(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1 + n, 1);
  const last = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(Math.min(d || 1, last))}`;
}
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// Accepts "1.234,56", "1,234.56", "1234.5", "€ 12" etc.
function parseNum(s) {
  if (s == null) return NaN;
  s = String(s).trim().replace(/[€\s]/g, '');
  if (s === '') return NaN;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc > -1 && ld > -1) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc > -1) s = s.replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? NaN : Math.round(n * 100) / 100;
}
const fmtIn = n => (n == null || isNaN(n) ? '' : n.toFixed(2).replace('.', DEC_SEP));
const placeholder0 = () => fmtIn(0);

/* ---------- templates ---------- */
// [groupKey, type, colour, [[itemKey, sampleAmount, frequency?]]] – names come from the locale (tpl.group.*, tpl.item.*).
const HOUSING = ['housing', 'expense', '#3E6A9E', [['housing_cost', 1150], ['gas', 95], ['electricity', 85], ['water', 22], ['municipal_tax', 780, 'year'], ['water_board_tax', 290, 'year'], ['home_maintenance', 600, 'year']]];
const TEMPLATES = {
  household: [
    ['income', 'income', '#2B7A57', [['salary', 3450], ['partner_salary', 0], ['benefits', 0], ['other_income', 150]]],
    HOUSING,
    ['insurance', 'expense', '#7B5C93', [['health_insurance', 155], ['home_insurance', 32], ['liability_insurance', 6], ['internet', 55], ['phone', 25], ['streaming', 28], ['gym', 35]]],
    ['transport', 'expense', '#C2902F', [['fuel', 160], ['car_insurance', 65], ['road_tax', 210, 'quarter'], ['car_maintenance', 700, 'year'], ['public_transport', 20]]],
    ['daily', 'expense', '#8E6B4C', [['groceries', 520], ['personal_care', 40], ['clothing', 75], ['pets', 60]]],
    ['leisure', 'expense', '#2F8A8F', [['eating_out', 90], ['outings_hobbies', 70], ['gifts', 600, 'year'], ['holiday', 2400, 'year']]],
    ['savings', 'saving', '#6E8B3D', [['buffer', 150], ['savings_account', 100], ['pension', 50]]],
  ],
  joint: [
    ['income', 'income', '#2B7A57', [['contribution_1', 1700], ['contribution_2', 1500], ['benefits', 0], ['other_income', 0]]],
    HOUSING,
    ['insurance', 'expense', '#7B5C93', [['home_insurance', 32], ['liability_insurance', 6], ['internet', 55], ['streaming', 28]]],
    ['transport', 'expense', '#C2902F', [['fuel', 160], ['car_insurance', 65], ['road_tax', 210, 'quarter'], ['car_maintenance', 700, 'year']]],
    ['daily', 'expense', '#8E6B4C', [['groceries', 520], ['pets', 60], ['household_goods', 40]]],
    ['together', 'expense', '#2F8A8F', [['eating_out', 90], ['outings', 50], ['holiday', 2400, 'year']]],
    ['savings', 'saving', '#6E8B3D', [['buffer', 150], ['holiday_fund', 0]]],
  ],
  personal: [
    ['income', 'income', '#2B7A57', [['salary', 2600], ['other_income', 0]]],
    ['to_joint', 'expense', '#3E6A9E', [['joint_contribution', 1700]]],
    ['fixed_costs', 'expense', '#7B5C93', [['health_insurance', 155], ['phone', 25], ['gym', 35], ['subscriptions', 15]]],
    ['personal', 'expense', '#8E6B4C', [['clothing', 60], ['personal_care', 30], ['hobbies', 50], ['going_out', 60], ['gifts', 300, 'year']]],
    ['savings', 'saving', '#6E8B3D', [['own_savings', 150], ['pension', 50]]],
  ],
  empty: [
    ['income', 'income', '#2B7A57', [['income_generic', 0]]],
    ['expenses', 'expense', '#3E6A9E', [['expenses_generic', 0]]],
    ['savings', 'saving', '#6E8B3D', [['savings_generic', 0]]],
  ],
};
const VARIABLE_GROUPS = ['transport', 'daily', 'leisure', 'together', 'personal'];

function makeState(tpl, sample) {
  if (!TEMPLATES[tpl]) tpl = 'household';
  const st = {
    v: 2, year: new Date().getFullYear(), template: tpl, actuals: {},
    groups: TEMPLATES[tpl].map(([gk, type, color, items]) => ({
      id: uid(), key: gk, name: t('tpl.group.' + gk), type, color,
      items: items.map(([ik, amount, freq]) => ({ id: uid(), key: ik, name: t('tpl.item.' + ik), amount: sample ? amount : 0, freq: freq || 'month' })),
    })),
  };
  if (sample) addSampleData(st);
  return normalize(st);
}

// Deterministic sample data so screenshots and demos look the same every time.
function addSampleData(st) {
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const now = new Date(), last = st.year === now.getFullYear() ? now.getMonth() : 11, y = st.year;
  for (let m = 0; m <= last; m++) {
    const o = {};
    for (const g of st.groups) for (const it of g.items) {
      const b = it.amount * FREQ[it.freq]; if (!b) continue;
      const v = VARIABLE_GROUPS.includes(g.key) ? b * (0.75 + rnd() * 0.5) : (['gas', 'electricity'].includes(it.key) ? b * (m < 3 || m > 9 ? 1.25 : 0.8) : b);
      o[it.id] = Math.round(v * 100) / 100;
    }
    st.actuals[`${y}-${pad(m + 1)}`] = o;
  }
  const byKey = k => st.groups.flatMap(g => g.items).find(i => i.key === k);
  const idOf = k => (byKey(k) || {}).id || '';
  const days = { salary: 24, housing_cost: 1, gas: 28, electricity: 28, water: 15, health_insurance: 27, internet: 20, phone: 22, streaming: 5, gym: 3, car_insurance: 1, home_insurance: 1, contribution_1: 25, contribution_2: 25, joint_contribution: 25, buffer: 25, savings_account: 25, own_savings: 25 };
  for (const [k, d] of Object.entries(days)) { const i = byKey(k); if (i) i.day = d; }
  for (const k of ['clothing', 'gifts', 'car_maintenance', 'holiday', 'home_maintenance']) { const i = byKey(k); if (i) i.pot = true; }
  const sav = st.groups.filter(g => g.type === 'saving').flatMap(g => g.items)[0];
  st.goals = [
    { id: uid(), name: t('sample.goal_buffer'), target: 9000, start: 2500, deadline: `${y + 1}-12`, item: sav ? sav.id : '', color: '#6E8B3D' },
    { id: uid(), name: t('sample.goal_sofa'), target: 1800, start: 400, deadline: `${y + 1}-06`, item: '', color: '#2F8A8F' },
  ];
  st.debts = [{ id: uid(), name: t('sample.car_loan'), balance: 8500, rate: 6.9, payment: 250, since: `${y}-01` }];
  st.contracts = [
    { id: uid(), name: t('sample.contract_energy'), item: idOf('electricity'), end: addMonthsISO(isoToday(), 2), notice: 1 },
    { id: uid(), name: t('tpl.item.health_insurance'), item: idOf('health_insurance'), end: `${y}-12-31`, notice: 0 },
    { id: uid(), name: t('tpl.item.internet'), item: idOf('internet'), end: `${y + 1}-08-31`, notice: 1 },
  ];
  st.assets = [
    { id: uid(), name: t('asset.checking'), kind: 'checking', values: {} },
    { id: uid(), name: t('asset.savings'), kind: 'savings', values: {} },
    { id: uid(), name: t('asset.home'), kind: 'home', values: {} },
    { id: uid(), name: t('asset.mortgage'), kind: 'mortgage', values: {} },
  ];
  for (let m = 0; m <= last; m++) {
    const k = `${y}-${pad(m + 1)}`;
    st.assets[0].values[k] = 1800 + m * 35; st.assets[1].values[k] = 6500 + m * 250;
    st.assets[2].values[k] = 385000 + m * 1200; st.assets[3].values[k] = 262000 - m * 650;
  }
}

function copyBudget(src) {
  const st = JSON.parse(JSON.stringify(src));
  Object.assign(st, { actuals: {}, tx: [], goals: [], debts: [], contracts: [], assets: [] });
  delete st.split;
  return st;
}

// Brings a stored book up to the current data model (fills missing lists, migrates values stored by version 1).
const V1_VALUES = { // Version 1 stored these values in Dutch.
  freq: { maand: 'month', kwartaal: 'quarter', halfjaar: 'halfyear', jaar: 'year' },
  kind: { rekening: 'checking', sparen: 'savings', beleggen: 'investments', pensioen: 'pension', woning: 'home', auto: 'vehicle', overig: 'other', hypotheek: 'mortgage', lening: 'loan' },
  template: { huishouden: 'household', gezamenlijk: 'joint', persoonlijk: 'personal', leeg: 'empty' },
  split: { rato: 'income', gelijk: 'equal', vast: 'fixed' },
};
function normalize(st) {
  for (const k of ['goals', 'debts', 'rules', 'tx', 'contracts', 'assets', 'recurIgnore']) if (!Array.isArray(st[k])) st[k] = [];
  if (st.v !== 2) {
    // Recognise template items and groups by their name in any language so they get a stable key.
    const names = { item: {}, group: {} };
    for (const L of Object.values(HB_LOCALES)) for (const kind of ['item', 'group']) for (const [k, n] of Object.entries((L.tpl && L.tpl[kind]) || {})) names[kind][n.toLowerCase()] = k;
    st.template = V1_VALUES.template[st.template] || st.template;
    for (const g of st.groups || []) {
      if (!g.key) g.key = names.group[String(g.name).toLowerCase()];
      for (const it of g.items) { it.freq = V1_VALUES.freq[it.freq] || it.freq; if (!it.key) it.key = names.item[String(it.name).toLowerCase()]; }
    }
    for (const a of st.assets) a.kind = V1_VALUES.kind[a.kind] || a.kind;
    if (st.split) st.split.method = V1_VALUES.split[st.split.method] || st.split.method;
    st.v = 2;
  }
  return st;
}

/* ---------- storage ---------- */
const HAS_TOKEN = !((document.querySelector('meta[name=hb-token]') || {}).content || '__HB').startsWith('__HB');
const API = location.protocol.startsWith('http') && HAS_TOKEN;   // served by our own server (desktop app or Docker)
const DEMO = location.protocol.startsWith('http') && !HAS_TOKEN; // hosted as a static preview without a server
const LOCAL_KEY = 'huishoudboekje-v2';
let saveWarned = false;

function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.className = 'show';
  clearTimeout(toast.h); toast.h = setTimeout(() => { el.className = ''; }, 4200);
}
if (DEMO) { window.confirm = () => true; window.alert = m => toast(String(m)); window.print = () => toast(t('demo.no_print')); }

// Browser storage (used when the page is opened as a plain file).
const Local = {
  _d: null,
  _get() {
    if (this._d) return this._d;
    let d = null; try { d = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'); } catch (e) {}
    return (this._d = d || { people: [], books: [] });
  },
  _put() { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(this._d)); } catch (e) { if (!saveWarned) { saveWarned = true; alert(t('status.no_local_storage')); } } },
  async people() { return this._get().people; },
  async setPeople(p) { this._get().people = p; this._put(); },
  async books() { return this._get().books.map(({ id, name, owner }) => ({ id, name, owner })); },
  async book(id) { const b = this._get().books.find(x => x.id === id); return b ? b.data : null; },
  async saveBook(id, data) { const b = this._get().books.find(x => x.id === id); if (b) { b.data = data; this._put(); } },
  async create(name, owner, data) { const id = uid(); this._get().books.push({ id, name, owner, data }); this._put(); return id; },
  async update(id, patch) { const b = this._get().books.find(x => x.id === id); if (b) Object.assign(b, patch); this._put(); },
  async remove(id) { const d = this._get(); d.books = d.books.filter(b => b.id !== id); this._put(); },
  async exportAll() { return JSON.parse(JSON.stringify(this._get())); },
  async importAll(d) { this._d = { people: d.people || [], books: d.books || [], settings: this._get().settings }; this._put(); },
  async settings() { return this._get().settings || {}; },
  async setSettings(x) { this._get().settings = x; this._put(); },
};

// Local server (desktop app / Docker). Errors carry a code that maps to error.<code> in the locale.
const TOKEN = (document.querySelector('meta[name=hb-token]') || {}).content || '';
async function req(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), 'X-HB-Token': TOKEN } });
  const j = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) {
    const code = (j && j.error) || 'http';
    const detail = (j && j.detail) || r.status;
    const e = new Error(lookup(HB_LOCALES.en, 'error.' + code) ? t('error.' + code, { detail }) : t('error.unknown', { detail: code }));
    e.status = r.status; e.data = j; e.code = code; throw e;
  }
  return j;
}
const body = (method, b) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
const Remote = {
  people: () => req('api/people'),
  setPeople: p => req('api/people', body('PUT', p)),
  books: () => req('api/books'),
  book: id => req(`api/books/${id}/state`),
  saveBook: (id, d) => req(`api/books/${id}/state`, body('PUT', d)),
  create: async (name, owner, data) => (await req('api/books', body('POST', { name, owner, data }))).id,
  update: (id, p) => req(`api/books/${id}`, body('PATCH', p)),
  remove: id => req(`api/books/${id}`, { method: 'DELETE' }),
  exportAll: () => req('api/export'),
  importAll: d => req('api/import', body('POST', d)),
};
let Store = API ? Remote : Local, ONLINE = API;

const ownerName = o => (o === 'joint' ? t('common.joint') : (PEOPLE.find(p => p.id === o) || {}).name || t('common.other'));
const curBook = () => BOOKS.find(b => b.id === CUR) || { name: '' };
async function refreshMeta() { BOOKS = await Store.books(); PEOPLE = await Store.people(); }
function setStatus(key, bad) { const el = document.getElementById('status'); if (el) { el.textContent = key ? t(key) : ''; el.dataset.key = key || ''; el.className = 'noprint ' + (bad ? 'neg' : 'muted'); } }

let saveTimer = null, pending = null;
async function flush() {
  if (!pending) return;
  const { id, data } = pending; pending = null; clearTimeout(saveTimer);
  try { await Store.saveBook(id, data); setStatus(ONLINE ? 'status.saved_db' : 'status.saved_browser'); }
  catch (e) { setStatus('status.save_failed', true); }
}
function save() { pending = { id: CUR, data: S }; clearTimeout(saveTimer); setStatus('status.saving'); saveTimer = setTimeout(flush, 400); if (ALL) ALL[CUR] = S; }

async function openBook(id) {
  await flush();
  CUR = id; IMP = null; REC = {}; TXF = { q: '', item: '', month: '' };
  S = await Store.book(id);
  if (!S || !S.groups) { S = makeState('household'); await Store.saveBook(id, S); }
  normalize(S);
  try { localStorage.setItem('hb-current', id); } catch (e) {}
  render();
}

async function init() {
  try { await refreshMeta(); }
  catch (e) { Store = Local; ONLINE = false; await refreshMeta(); setStatus('status.db_unreachable', true); }
  if (DEMO && !BOOKS.length) await createDemoBooks();
  if (!BOOKS.length) { await Store.create(t('book.household'), 'joint', makeState('household')); await refreshMeta(); }
  let want = null; try { want = localStorage.getItem('hb-current'); } catch (e) {}
  await openBook(BOOKS.some(b => b.id === want) ? want : BOOKS[0].id);
  if (DEMO) setStatus('status.demo');
  else if (ONLINE || !API) setStatus(ONLINE ? (DESKTOP ? 'status.private_desktop' : 'status.connected') : 'status.local_file');
  if (ONLINE) {
    try { SETTINGS = await req('api/settings'); } catch (e) {}
    if (SETTINGS && !SETTINGS.onboarded) startOnboarding();
  } else if (!DEMO) {
    let st = {}; try { st = await Local.settings(); } catch (e) {}
    if (!st.onboarded) startOnboarding();
  }
}

async function createDemoBooks() {
  const a = { id: uid(), name: 'Sanne' }, b = { id: uid(), name: 'Mark' };
  await Store.setPeople([a, b]);
  const j = makeState('joint', true);
  const contributions = j.groups.find(g => g.type === 'income').items;
  contributions[0].name = t('book.contribution_of', { name: a.name }); contributions[0].person = a.id;
  contributions[1].name = t('book.contribution_of', { name: b.name }); contributions[1].person = b.id;
  await Store.create(t('book.joint_account'), 'joint', j);
  await Store.create(t('book.account_of', { name: a.name }), a.id, makeState('personal', true));
  await Store.create(t('book.account_of', { name: b.name }), b.id, makeState('personal', true));
  await refreshMeta();
}

/* ---------- theme ---------- */
function applyTheme(mode) {
  if (!mode) { try { mode = localStorage.getItem('hb-theme') || 'auto'; } catch (e) { mode = 'auto'; } }
  if (mode === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = mode;
  const b = document.getElementById('themebtn');
  if (b) { b.innerHTML = icon({ auto: 'auto', light: 'sun', dark: 'moon' }[mode]); b.dataset.label = t('theme.' + mode); b.setAttribute('aria-label', b.dataset.label); }
}

/* ---------- calculations ---------- */
const bud = it => (it.amount || 0) * (FREQ[it.freq] ?? 1);                 // budgeted amount per month
const act = (id, m) => { const o = S.actuals[mk(m)]; return o ? o[id] : undefined; };
const monthHas = m => { const o = S.actuals[mk(m)]; return !!o && Object.keys(o).length > 0; };
const val = (it, m, mode) => (mode === 'b' ? bud(it) : act(it.id, m) || 0);  // mode 'b' = budget, 'a' = actual
const itemSum = (it, months, mode) => months.reduce((sum, m) => sum + val(it, m, mode), 0);
const groupSum = (g, months, mode) => g.items.reduce((sum, it) => sum + itemSum(it, months, mode), 0);
function totals(months, mode) { const r = { income: 0, expense: 0, saving: 0 }; for (const g of S.groups) r[g.type] += groupSum(g, months, mode); return r; }
const findGroup = id => S.groups.find(g => g.id === id);
function allItems(types) { const r = []; for (const g of S.groups) if (!types || types.includes(g.type)) for (const it of g.items) r.push({ it, g }); return r; }
const findByKey = (st, key) => { for (const g of st.groups) for (const it of g.items) if (it.key === key) return { g, it }; return null; };
const itemName = id => { const x = allItems().find(y => y.it.id === id); return x ? x.it.name : t('common.deleted_item'); };

/* ---------- page shell ---------- */
function render() {
  const k = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
  document.getElementById('booksw').innerHTML = bookSelect();
  document.getElementById('nav').innerHTML = VIEWS.map(v => `<button class="${v === view ? 'on' : ''}" data-click="nav" data-v="${v}" data-label="${t('nav.' + v)}" aria-label="${t('nav.' + v)}" ${v === view ? 'aria-current="page"' : ''}>${icon(v)}</button>`).join('');
  document.getElementById('nav').setAttribute('aria-label', t('nav.main'));
  document.getElementById('ptitle').textContent = view === 'dashboard' ? t('dashboard.welcome') : t('nav.' + view);
  document.getElementById('psub').textContent = view === 'dashboard' ? t('nav.dashboard') : `${curBook().name}, ${S.year}`;
  document.getElementById('hdrx').innerHTML = view === 'dashboard'
    ? `<select class="booksel" data-act="dashper" aria-label="${t('dashboard.period')}"><option value="year" ${period === 'year' ? 'selected' : ''}>${t('dashboard.whole_year', { year: S.year })}</option>${MONTHS_FULL.map((m, i) => `<option value="${i}" ${period === 'month' && month === i ? 'selected' : ''}>${cap(m)} ${S.year}</option>`).join('')}</select>`
    : '';
  const printBtn = document.getElementById('printbtn');
  printBtn.title = printBtn.ariaLabel = t('common.print');
  const statusEl = document.getElementById('status'); if (statusEl && statusEl.dataset.key) statusEl.textContent = t(statusEl.dataset.key);
  applyTheme();
  const app = document.getElementById('app');
  if (view === 'settings' && ONLINE) setTimeout(loadHistory, 0);
  app.innerHTML = ({ dashboard: vDashboard, month: vMonth, budget: vBudget, year: vYear, goals: vGoals, fixed: vFixed, wealth: vWealth, report: vReport, import: vImport, accounts: vAccounts, settings: vSettings }[view])();
  if (k) {
    const el = app.querySelector(`[data-key="${CSS.escape(k)}"]`);
    if (el) { el.focus(); if (el.dataset.keepcaret && el.setSelectionRange) { const n = el.value.length; el.setSelectionRange(n, n); } else if (el.select) el.select(); }
  }
}

function monthChips() {
  return `<div class="chips">${MONTHS.map((n, i) => `<button class="chip ${i === month ? 'on' : ''} ${monthHas(i) ? 'has' : ''}" data-click="setMonth" data-m="${i}">${n}</button>`).join('')}</div>`;
}

// Item picker used in import, filters, contracts and goals.
function itemSelect(sel, attrs, emptyLabel) {
  return `<select ${attrs}><option value="">${emptyLabel || t('common.skip_option')}</option>${S.groups.map(g => `<optgroup label="${esc(g.name)}">${g.items.map(it => `<option value="${it.id}" ${it.id === sel ? 'selected' : ''}>${esc(it.name)}</option>`).join('')}</optgroup>`).join('')}</select>`;
}
function addActual(key, itemId, v) {
  const o = S.actuals[key] || (S.actuals[key] = {});
  o[itemId] = Math.round(((o[itemId] || 0) + v) * 100) / 100;
  if (Math.abs(o[itemId]) < 0.005) delete o[itemId];
  if (!Object.keys(o).length) delete S.actuals[key];
}
