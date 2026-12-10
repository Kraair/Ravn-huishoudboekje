// User actions: clicks (data-click) and field changes (data-act). Loaded last; starts the app.

function commit() { save(); setTimeout(render, 0); }
const fileStamp = () => new Date().toISOString().slice(0, 10);
const slug = s => s.replace(/[^\p{L}\p{N}-]+/gu, '-').toLowerCase();

// Async actions; errors are shown to the user.
const ACTIONS = {
  async openBook(d) { await openBook(d.b); view = 'dashboard'; render(); },
  async delBook(d) {
    if (BOOKS.length < 2) return alert(t('accounts.need_one'));
    const b = BOOKS.find(x => x.id === d.b);
    if (!confirm(t('accounts.confirm_delete', { name: b.name }))) return;
    if (pending && pending.id === d.b) { pending = null; clearTimeout(saveTimer); }
    await Store.remove(d.b); await refreshMeta(); if (ALL) delete ALL[d.b];
    if (CUR === d.b) await openBook(BOOKS[0].id); else render();
  },
  async addPerson() {
    const n = document.getElementById('np').value.trim(); if (!n) return;
    const p = { id: uid(), name: n };
    PEOPLE.push(p); await Store.setPeople(PEOPLE);
    if (document.getElementById('npacc').checked) await Store.create(t('book.account_of', { name: n }), p.id, makeState('personal'));
    await refreshMeta(); ALL = null; render();
  },
  async delPerson(d) {
    const p = PEOPLE.find(x => x.id === d.p), own = BOOKS.filter(b => b.owner === p.id);
    if (!confirm(t('accounts.confirm_delete_person', { name: p.name }) + (own.length ? ' ' + t('accounts.person_books_move', { n: own.length }) : ''))) return;
    for (const b of own) await Store.update(b.id, { owner: 'joint' });
    PEOPLE = PEOPLE.filter(x => x.id !== p.id); await Store.setPeople(PEOPLE); await refreshMeta(); render();
  },
  async addBook() {
    const n = document.getElementById('nb').value.trim(); if (!n) { document.getElementById('nb').focus(); return; }
    const owner = document.getElementById('no').value, tpl = document.getElementById('ntpl').value;
    let data;
    if (tpl.startsWith('copy:')) { await flush(); const src = tpl.slice(5) === CUR ? S : normalize(await Store.book(tpl.slice(5))); data = copyBudget(src); }
    else data = makeState(tpl);
    const id = await Store.create(n, owner, data); await refreshMeta(); ALL = null;
    if (confirm(t('accounts.created_open', { name: n }))) { await openBook(id); view = 'budget'; }
    render();
  },
  async bkDir() {
    const dir = await chooseBackupDir(); if (!dir) return;
    try { SETTINGS = await req('api/settings', body('PUT', { backup: { dir } })); await ACTIONS.bkRun(true); } catch (e) { alert(e.message); }
    render();
  },
  async bkRun(quiet) {
    try { const r = await req('api/backup/run', { method: 'POST' }); SETTINGS = await req('api/settings'); if (quiet !== true) alert(t('backup.made', { name: r.name })); }
    catch (e) { SETTINGS = await req('api/settings').catch(() => SETTINGS); alert(t('backup.failed', { detail: e.message })); }
    render();
  },
  async bkPw() {
    const p1 = await askPassword(t('backup.password_title'), t('backup.password_text')); if (p1 == null) return;
    const p2 = await askPassword(t('backup.repeat_title'), t('backup.repeat_text')); if (p2 == null) return;
    if (p1 !== p2) return alert(t('backup.passwords_differ'));
    try { SETTINGS = await req('api/settings', body('PUT', { backup: { encrypt: true, password: p1 } })); await ACTIONS.bkRun(true); } catch (e) { alert(e.message); }
    render();
  },
  async bkPlain() {
    if (!confirm(t('backup.confirm_plain'))) return;
    SETTINGS = await req('api/settings', body('PUT', { backup: { encrypt: false } })); render();
  },
  async bkList() {
    const list = await req('api/backup/list');
    const label = f => fmtDateTime(f.created || 0);
    modal(`<h2>${t('backup.list_title')}</h2><p class="small muted">${t('backup.list_hint')}</p><div class="list">${list.length ? list.map(f => `<div><span>${label(f)} ${f.encrypted ? `<span class="muted">(${t('backup.encrypted')})</span>` : ''}<span class="small muted">, ${(f.size / 1024).toFixed(0)} kB</span></span><button class="btn sm" data-click="bkRestore" data-name="${esc(f.name)}">${t('settings.restore_version')}</button></div>`).join('') : `<div class="empty">${t('backup.none_found')}</div>`}</div><div style="text-align:right;margin-top:14px"><button class="btn" data-click="closeModal">${t('common.close')}</button></div>`);
  },
  async bkRestore(d) {
    if (!confirm(t('backup.confirm_restore'))) return;
    closeModal();
    const ok = await withPassword(password => req('api/backup/restore', body('POST', { name: d.name, password })), t('backup.encrypted_backup'));
    if (ok == null) return;
    pending = null; ALL = null; await init(); alert(t('backup.restored'));
  },
  async closeModal() { closeModal(); },
  async setup() { await startOnboarding(true); },
  async lang(d) { await switchLanguage(d.l); },
  async impSplit(d) {
    const r = IMP.rows[+d.r];
    const sp = await splitModal(r.a, r.splits || (r.item ? [{ item: r.item, a: r.a }] : null), r.n); if (!sp) return;
    if (sp.length > 1) { r.splits = sp; r.item = sp[0].item; } else { r.splits = null; r.item = sp[0].item; }
    r.inc = true; render();
  },
  async txSplit(d) {
    const tx = S.tx.find(x => x.id === d.id); if (!tx) return;
    const sp = await splitModal(tx.a, tx.splits || (tx.item ? [{ item: tx.item, a: tx.a }] : null), tx.n); if (!sp) return;
    allocTx(tx, -1);
    if (sp.length > 1) { tx.splits = sp; tx.item = sp[0].item; } else { delete tx.splits; tx.item = sp[0].item; }
    allocTx(tx, 1); commit();
  },
  async splitApply() {
    const c = splitCalc(SPLITBOOK); if (!c) return;
    if (c.cfg.method === 'fixed' && Math.abs(c.shareSum - 1) > 0.001) return alert(t('split_costs.fix_pct'));
    if (!confirm(t('split_costs.confirm'))) return;
    await applySplit(c); render(); alert(t('split_costs.applied'));
  },
  async openData() { if (window.desktop) window.desktop.openDataFolder(); },
  async exportAll() { await flush(); download(`${t('settings.file_all')}-${fileStamp()}.json`, JSON.stringify(await Store.exportAll(), null, 1), 'application/json'); },
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-click]'); if (!b) return;
  const d = b.dataset;
  if (ACTIONS[d.click]) { e.preventDefault(); ACTIONS[d.click](d).catch(err => { console.error(err); alert(t('common.error', { detail: err.message })); }); return; }
  const g = d.g ? findGroup(d.g) : null;
  switch (d.click) {
    case 'nav': e.preventDefault(); view = d.v; if (view === 'accounts') ALL = null; render(); window.scrollTo(0, 0); return;
    case 'setMonth': month = +d.m; render(); return;
    case 'period': period = d.p; render(); return;
    case 'print': window.print(); return;
    case 'theme': {
      const order = ['auto', 'light', 'dark'];
      let mode = 'auto'; try { mode = localStorage.getItem('hb-theme') || 'auto'; } catch (err) {}
      mode = order[(order.indexOf(mode) + 1) % 3];
      try { localStorage.setItem('hb-theme', mode); } catch (err) {}
      applyTheme(mode); return;
    }
    case 'addItem': {
      const it = { id: uid(), name: t('budget.new_item'), amount: 0, freq: 'month' };
      g.items.push(it); save(); render();
      const el = document.querySelector(`[data-key="in-${it.id}"]`); if (el) { el.focus(); el.select(); }
      return;
    }
    case 'impApply': applyImport(); return;
    case 'impCancel': IMP = null; render(); return;
    case 'recIgnore': S.recurIgnore.push(d.k); delete REC[d.k]; break;
    case 'recApply': { const n = applyRecurring(); if (!n) return; setTimeout(() => alert(t('recur.applied', { n })), 50); break; }
    case 'txfClear': TXF = { q: '', item: '', month: '' }; render(); return;
    case 'addContract': S.contracts.push({ id: uid(), name: t('fixed.new_contract'), item: '', end: '', notice: 1 }); break;
    case 'delContract': if (!confirm(t('fixed.confirm_delete'))) return; S.contracts = S.contracts.filter(c => c.id !== d.id); break;
    case 'addAsset': S.assets.push({ id: uid(), name: t('wealth.new_asset'), kind: 'checking', values: {} }); break;
    case 'delAsset': if (!confirm(t('wealth.confirm_delete'))) return; S.assets = S.assets.filter(a => a.id !== d.id); break;
    case 'copyAssets': {
      let n = 0;
      for (const a of S.assets) if (a.values[WM] == null) { const v = assetAt(a, WM); if (v != null) { a.values[WM] = v; n++; } }
      if (!n) return alert(t('wealth.nothing_to_copy'));
      break;
    }
    case 'delRule': S.rules = S.rules.filter(r => r.id !== d.id); break;
    case 'addRule': {
      const m = document.getElementById('rulem').value.trim().toLowerCase(), item = document.getElementById('rulei').value;
      if (!m || !item) return; S.rules.push({ id: uid(), m, item }); break;
    }
    case 'delTx': { const tx = S.tx.find(x => x.id === d.id); if (!tx) return; allocTx(tx, -1); S.tx = S.tx.filter(x => x !== tx); break; }
    case 'addGoal': S.goals.push({ id: uid(), name: t('goals.new_goal'), target: 0, start: 0, deadline: '', item: '', color: '#2F8A8F' }); break;
    case 'delGoal': if (!confirm(t('goals.confirm_delete_goal'))) return; S.goals = S.goals.filter(x => x.id !== d.id); break;
    case 'addDebt': S.debts.push({ id: uid(), name: t('goals.new_loan'), balance: 0, rate: 0, payment: 0, since: ym(new Date()) }); break;
    case 'delDebt': if (!confirm(t('goals.confirm_delete_debt'))) return; S.debts = S.debts.filter(x => x.id !== d.id); break;
    case 'delItem': g.items = g.items.filter(i => i.id !== d.i); break;
    case 'delGroup': if (!confirm(t('budget.confirm_delete_category', { name: g.name }))) return; S.groups = S.groups.filter(x => x !== g); break;
    case 'addGroup': {
      const n = document.getElementById('ng').value.trim(); if (!n) return;
      const type = document.getElementById('nt').value;
      S.groups.push({ id: uid(), name: n, type, color: ['#5b7fa6', '#a6655b', '#8a7a3a', '#4f8f7a', '#8f5b8a'][S.groups.length % 5], items: [{ id: uid(), name: t('budget.new_item'), amount: 0, freq: 'month' }] });
      break;
    }
    case 'fillMonth': {
      const o = S.actuals[mk(month)] || (S.actuals[mk(month)] = {});
      for (const gr of S.groups) for (const it of gr.items) if (o[it.id] == null && bud(it)) o[it.id] = Math.round(bud(it) * 100) / 100;
      break;
    }
    case 'clearMonth': if (!confirm(t('month.confirm_clear', { month: MONTHS_FULL[month] }))) return; delete S.actuals[mk(month)]; break;
    case 'yearStep': S.year += +d.d; break;
    case 'export': download(`${slug(curBook().name)}-${fileStamp()}.json`, JSON.stringify(S, null, 1), 'application/json'); return;
    case 'exportCsv': exportYearCsv(); return;
    case 'restore':
      if (!confirm(t('settings.confirm_restore_version'))) return;
      req(`api/books/${CUR}/history/${d.id}`).then(p => { if (p && p.groups) { S = normalize(p); commit(); } });
      return;
    case 'sample': if (!confirm(t('settings.confirm_sample'))) return; S = makeState(S.template, true); view = 'dashboard'; break;
    case 'reset': if (!confirm(t('settings.confirm_reset'))) return; S = makeState(S.template); break;
    default: return;
  }
  commit();
});

document.addEventListener('change', e => {
  const el = e.target, d = el.dataset; if (!d.act) return;
  // Changes that touch other books or app state rather than the open book.
  const meta = {
    book: () => openBook(el.value),
    dashper: async () => { if (el.value === 'year') period = 'year'; else { period = 'month'; month = +el.value; } render(); },
    bname: async () => { const v = el.value.trim(); if (v) await Store.update(d.b, { name: v }); await refreshMeta(); setTimeout(render, 0); },
    bowner: async () => { await Store.update(d.b, { owner: el.value }); await refreshMeta(); render(); },
    splitbook: async () => { SPLITBOOK = el.value; render(); },
    splitmethod: async () => { const c = splitCalc(SPLITBOOK); c.cfg.method = el.value; await saveBookData(SPLITBOOK); render(); },
    splitinc: async () => { const c = splitCalc(SPLITBOOK), n = parseNum(el.value); if (isNaN(n)) delete c.cfg.income[d.p]; else c.cfg.income[d.p] = n; await saveBookData(SPLITBOOK); setTimeout(render, 0); },
    splitpct: async () => { const c = splitCalc(SPLITBOOK), n = parseNum(el.value); if (isNaN(n)) delete c.cfg.pct[d.p]; else c.cfg.pct[d.p] = n; await saveBookData(SPLITBOOK); setTimeout(render, 0); },
    wm: async () => { if (el.value) WM = el.value; render(); },
    pname: async () => { const p = PEOPLE.find(x => x.id === d.p), v = el.value.trim(); if (p && v) { p.name = v; await Store.setPeople(PEOPLE); } await refreshMeta(); setTimeout(render, 0); },
  };
  if (meta[d.act]) { meta[d.act]().catch(err => alert(t('common.error', { detail: err.message }))); return; }
  const g = d.g ? findGroup(d.g) : null, it = g && d.i ? g.items.find(x => x.id === d.i) : null;
  switch (d.act) {
    case 'impfile': { const f = el.files[0]; if (f) startImport(f).catch(err => alert(t('import.read_failed', { detail: err.message }))); return; }
    case 'impmap': IMP.map[d.f] = +el.value; buildRows(); setTimeout(render, 0); return;
    case 'improw': {
      const r = IMP.rows[+d.r]; r.item = el.value; r.manual = true; r.inc = true;
      const name = r.n.toLowerCase();   // apply the same choice to other rows of this counterparty
      if (name.length >= 3) for (const o of IMP.rows) if (o !== r && !o.manual && o.n.toLowerCase() === name && !o.dup) o.item = el.value;
      setTimeout(render, 0); return;
    }
    case 'impinc': IMP.rows[+d.r].inc = el.checked; setTimeout(render, 0); return;
    case 'txitem': { const tx = S.tx.find(x => x.id === d.id); if (!tx) return; allocTx(tx, -1); tx.item = el.value; delete tx.splits; allocTx(tx, 1); break; }
    case 'iday': { const n = parseInt(el.value, 10); if (n >= 1 && n <= 31) it.day = n; else delete it.day; break; }
    case 'ipot': it.pot = el.checked; break;
    case 'potstart': { const x = allItems().find(y => y.it.id === d.i); if (!x) return; const n = parseNum(el.value); if (isNaN(n)) delete x.it.potStart; else x.it.potStart = n; break; }
    case 'contract': {
      const c = S.contracts.find(x => x.id === d.id); if (!c) return;
      if (d.f === 'notice') c.notice = +el.value; else if (d.f === 'name') c.name = el.value.trim() || c.name; else c[d.f] = el.value;
      break;
    }
    case 'asset': {
      const a = S.assets.find(x => x.id === d.id); if (!a) return;
      if (d.f === 'value') { const n = parseNum(el.value); if (isNaN(n)) delete a.values[WM]; else a.values[WM] = Math.abs(n); }
      else if (d.f === 'name') a.name = el.value.trim() || a.name; else a[d.f] = el.value;
      break;
    }
    case 'goal': case 'debt': {
      const o = (d.act === 'goal' ? S.goals : S.debts).find(x => x.id === d.id); if (!o) return;
      if (['target', 'start', 'balance', 'rate', 'payment'].includes(d.f)) { const n = parseNum(el.value); o[d.f] = isNaN(n) ? 0 : n; }
      else o[d.f] = d.f === 'name' ? (el.value.trim() || o.name) : el.value;
      break;
    }
    case 'gname': g.name = el.value.trim() || g.name; break;
    case 'gcolor': g.color = el.value; break;
    case 'iname': it.name = el.value.trim() || it.name; break;
    case 'iamt': { const n = parseNum(el.value); it.amount = isNaN(n) ? 0 : n; break; }
    case 'ifreq': it.freq = el.value; break;
    case 'actual': {
      const n = parseNum(el.value), key = mk(month), o = S.actuals[key] || (S.actuals[key] = {});
      if (isNaN(n)) delete o[d.i]; else o[d.i] = n;
      if (!Object.keys(o).length) delete S.actuals[key];
      break;
    }
    case 'import': { const f = el.files[0]; if (f) importBackupFile(f); return; }
    default: return;
  }
  commit();
});

// A full backup (all people and accounts, possibly encrypted) or a single exported account.
function importBackupFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let p; try { p = JSON.parse(reader.result); } catch (e) { return alert(t('backup.invalid_file')); }
    if (p && (Array.isArray(p.books) || p.encrypted)) {
      if (!confirm(t('backup.confirm_full'))) return;
      pending = null;
      if (p.encrypted) {
        if (!ONLINE) return alert(t('backup.encrypted_app_only'));
        restoreFile(p).then(ok => ok && alert(t('backup.restored'))).catch(err => alert(err.message));
        return;
      }
      Store.importAll(p).then(() => { ALL = null; return init(); }).then(() => alert(t('backup.restored')));
      return;
    }
    if (!p || !p.groups) return alert(t('backup.invalid_file'));
    if (!confirm(t('backup.confirm_book', { name: curBook().name }))) return;
    S = normalize(p); commit(); alert(t('backup.book_imported'));
  };
  reader.readAsText(file);
}

// Recurring-payment suggestions, transaction filters and Enter-to-confirm.
document.addEventListener('change', e => {
  const f = e.target.dataset.rec; if (!f) return;
  const u = REC[e.target.dataset.k]; if (!u) return;
  if (f === 'on' || f === 'contract') { u[f] = e.target.checked; if (f === 'on') render(); } else u[f] = e.target.value;
});
document.addEventListener('input', e => { if (e.target.dataset.rec === 'name') { const u = REC[e.target.dataset.k]; if (u) u.name = e.target.value; } });
let txfTimer = null;
document.addEventListener('input', e => { if (e.target.dataset.txf !== 'q') return; TXF.q = e.target.value; clearTimeout(txfTimer); txfTimer = setTimeout(render, 250); });
document.addEventListener('change', e => { const f = e.target.dataset.txf; if (!f || f === 'q') return; TXF[f] = e.target.value; render(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input[type=text]') && !e.target.dataset.txf && !e.target.dataset.sp && !e.target.dataset.rec && !OB) e.target.blur();
});

init();
