// Accounts (books), people and splitting joint costs between partners.

function bookSelect() {
  const owners = [['joint', t('common.joint')], ...PEOPLE.map(p => [p.id, p.name])];
  const opt = b => `<option value="${b.id}" ${b.id === CUR ? 'selected' : ''}>${esc(b.name)}</option>`;
  let h = `<select class="booksel" data-act="book" title="${t('accounts.choose')}" aria-label="${t('accounts.choose')}">`;
  for (const [o, label] of owners) { const bs = BOOKS.filter(b => b.owner === o); if (bs.length) h += `<optgroup label="${esc(label)}">${bs.map(opt).join('')}</optgroup>`; }
  const orphans = BOOKS.filter(b => b.owner !== 'joint' && !PEOPLE.some(p => p.id === b.owner));
  if (orphans.length) h += `<optgroup label="${t('common.other')}">${orphans.map(opt).join('')}</optgroup>`;
  return h + `</select>`;
}
// Month totals for any book: actuals when the month has data, otherwise the budget.
function summaryFor(st, m) {
  const o = st.actuals[mk(m)], has = !!o && Object.keys(o).length > 0, r = { income: 0, expense: 0, saving: 0, has };
  for (const g of st.groups) for (const it of g.items) r[g.type] += has ? (o[it.id] || 0) : bud(it);
  return r;
}
async function loadAll() {
  await flush();
  const o = {};
  for (const b of BOOKS) { try { o[b.id] = b.id === CUR ? S : normalize(await Store.book(b.id)); } catch (e) {} }
  ALL = o; if (view === 'accounts') render();
}
async function saveBookData(id) { if (id === CUR) { S = ALL[id]; save(); } else await Store.saveBook(id, ALL[id]); }
const ownerOptions = sel => [['joint', t('common.joint')], ...PEOPLE.map(p => [p.id, p.name])].map(([v, l]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${esc(l)}</option>`).join('');

function vAccounts() {
  if (!ALL) { loadAll(); return `<div class="card empty">${t('accounts.loading')}</div>`; }
  let totalSaved = 0, totalLeft = 0, anyBudget = false;
  const order = [...BOOKS].sort((a, b) => (a.owner === 'joint' ? '' : ownerName(a.owner)).localeCompare(b.owner === 'joint' ? '' : ownerName(b.owner)));
  const rows = order.map(b => {
    const st = ALL[b.id]; if (!st || !st.groups) return '';
    const r = summaryFor(st, month), left = r.income - r.expense - r.saving;
    totalSaved += r.saving; totalLeft += left; if (!r.has) anyBudget = true;
    return `<tr><td><input type="text" value="${esc(b.name)}" data-act="bname" data-b="${b.id}" data-key="bn-${b.id}" style="font-weight:600"></td>
      <td><select data-act="bowner" data-b="${b.id}">${ownerOptions(b.owner)}</select></td>
      <td class="num">${eur0.format(r.income)}</td><td class="num">${eur0.format(r.expense)}</td><td class="num">${eur0.format(r.saving)}</td>
      <td class="num ${left < 0 ? 'neg' : ''}"><b>${eur0.format(left)}</b>${r.has ? '' : ` <span class="badge" title="${t('accounts.budget_badge_title')}">${t('accounts.budget_badge')}</span>`}</td>
      <td class="num" style="white-space:nowrap"><button class="btn sm" data-click="openBook" data-b="${b.id}">${t('common.open')}</button> <button class="x" data-click="delBook" data-b="${b.id}" title="${t('accounts.delete')}">✕</button></td></tr>`;
  }).join('');
  const copyOpts = BOOKS.map(b => `<option value="copy:${b.id}">${t('accounts.copy_budget_of', { name: esc(b.name) })}</option>`).join('');
  return `<div class="toolbar">${monthChips()}</div>
  <div class="card scroll"><h2>${t('accounts.all_title', { month: MONTHS_FULL[month], year: S.year })}</h2>
    <table><thead><tr><th>${t('accounts.account')}</th><th>${t('accounts.owner')}</th><th class="num">${t('common.income')}</th><th class="num">${t('common.expenses')}</th><th class="num">${t('common.saved')}</th><th class="num">${t('common.left')}</th><th></th></tr></thead>
    <tbody>${rows}<tr class="tot"><td>${t('accounts.together')}</td><td></td><td class="num muted">–</td><td class="num muted">–</td><td class="num">${eur0.format(totalSaved)}</td><td class="num ${totalLeft < 0 ? 'neg' : ''}">${eur0.format(totalLeft)}</td><td></td></tr></tbody></table>
    <p class="small muted" style="margin:10px 0 0">${t('accounts.totals_hint')}${anyBudget ? ' ' + t('accounts.budget_badge_hint') : ''}</p></div>
  <div class="grid two mt">
    <div class="card"><h2>${t('dashboard.people')}</h2>
      <div class="list">${PEOPLE.length ? PEOPLE.map(p => `<div><input type="text" value="${esc(p.name)}" data-act="pname" data-p="${p.id}" data-key="pn-${p.id}" style="max-width:240px"><span class="small muted">${t('accounts.n_accounts', { n: BOOKS.filter(b => b.owner === p.id).length })} <button class="x" data-click="delPerson" data-p="${p.id}" title="${t('accounts.delete_person')}">✕</button></span></div>`).join('') : `<div class="empty">${t('accounts.no_people')}</div>`}</div>
      <div class="noprint" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px"><input type="text" id="np" placeholder="${t('common.name')}" style="max-width:180px;border-color:var(--line)"><label class="small"><input type="checkbox" id="npacc" checked> ${t('accounts.with_account')}</label><button class="btn primary" data-click="addPerson">${t('accounts.add_person')}</button></div></div>
    <div class="card noprint"><h2>${t('accounts.new_account')}</h2>
      <div style="display:grid;gap:8px;grid-template-columns:auto 1fr;align-items:center">
        <span class="small muted">${t('common.name')}</span><input type="text" id="nb" placeholder="${t('accounts.name_placeholder')}" style="border-color:var(--line)">
        <span class="small muted">${t('accounts.owner')}</span><select id="no" style="border-color:var(--line)">${ownerOptions('joint')}</select>
        <span class="small muted">${t('accounts.start_with')}</span><select id="ntpl" style="border-color:var(--line)">${Object.keys(TEMPLATES).map(k => `<option value="${k}">${t('tpl.name.' + k)}</option>`).join('')}${copyOpts}</select>
      </div><button class="btn primary mt" data-click="addBook">${t('accounts.create')}</button></div>
  </div>${splitCard()}`;
}

/* ---------- splitting joint costs ---------- */
let SPLITBOOK = null;
const SPLIT_METHODS = ['income', 'equal', 'fixed'];
// Contribution items on the joint account: linked to a person, or the template's contribution items in order.
function contributionItems(J, people) {
  const incItems = J.groups.filter(g => g.type === 'income').flatMap(g => g.items);
  const cfg = J.split || {}, used = new Set(), map = {};
  for (const p of people) {
    const it = incItems.find(i => i.person === p.id) || incItems.find(i => i.id === (cfg.items || {})[p.id]) || incItems.find(i => !used.has(i.id) && i.name.toLowerCase().includes(p.name.toLowerCase()));
    if (it) { map[p.id] = it; used.add(it.id); }
  }
  for (const p of people) {
    if (map[p.id]) continue;
    const it = incItems.find(i => !used.has(i.id) && /^contribution_/.test(i.key || ''));
    if (it) { map[p.id] = it; used.add(it.id); }
  }
  return { map, used, incItems };
}
const ownContribution = items => items.find(i => i.key === 'joint_contribution');

function splitCalc(jid) {
  const J = ALL && ALL[jid]; if (!J) return null;
  const cfg = J.split || (J.split = { method: 'income', income: {}, pct: {}, items: {} });
  cfg.income = cfg.income || {}; cfg.pct = cfg.pct || {}; cfg.items = cfg.items || {};
  const { map, used, incItems } = contributionItems(J, PEOPLE);
  const costs = J.groups.filter(g => g.type !== 'income').reduce((sum, g) => sum + g.items.reduce((x, i) => x + bud(i), 0), 0);
  const other = incItems.filter(i => !used.has(i.id)).reduce((sum, i) => sum + bud(i), 0);
  const need = Math.max(0, costs - other);
  const persons = PEOPLE.map(p => {
    const ids = BOOKS.filter(b => b.owner === p.id && ALL[b.id]).map(b => b.id), books = ids.map(id => ALL[id]);
    const autoInc = books.reduce((sum, st) => sum + st.groups.filter(g => g.type === 'income').reduce((x, g) => x + g.items.reduce((y, i) => y + bud(i), 0), 0), 0);
    const inc = cfg.income[p.id] != null ? cfg.income[p.id] : autoInc;
    const own = books.flatMap(st => st.groups.filter(g => g.type !== 'income').flatMap(g => g.items));
    const pContribution = ownContribution(own);
    const ownCosts = own.filter(i => i !== pContribution).reduce((sum, i) => sum + bud(i), 0);
    return { p, ids, inc, autoInc, jointItem: map[p.id], pContribution, ownCosts };
  });
  const totalInc = persons.reduce((sum, x) => sum + x.inc, 0);
  for (const x of persons) {
    x.share = cfg.method === 'equal' ? 1 / persons.length : cfg.method === 'fixed' ? (cfg.pct[x.p.id] || 0) / 100 : (totalInc ? x.inc / totalInc : 1 / persons.length);
    x.amount = Math.round(need * x.share * 100) / 100;
    x.cur = x.jointItem ? bud(x.jointItem) : 0;
    x.left = x.inc - x.amount - x.ownCosts;
  }
  return { J, cfg, costs, other, need, persons, shareSum: persons.reduce((sum, x) => sum + x.share, 0) };
}

function splitCard() {
  const joints = BOOKS.filter(b => b.owner === 'joint' && ALL[b.id]);
  if (PEOPLE.length < 2 || !joints.length) return `<div class="card mt"><h2>${t('split_costs.title')}</h2><div class="empty">${t('split_costs.need_two')}</div></div>`;
  if (!joints.some(b => b.id === SPLITBOOK)) SPLITBOOK = joints[0].id;
  const c = splitCalc(SPLITBOOK), m = c.cfg.method;
  const pct = v => (v * 100).toFixed(1).replace('.', DEC_SEP) + '%';
  return `<div class="card mt"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center"><h2 style="margin:0">${t('split_costs.title')}</h2>
    <div style="display:flex;gap:8px;flex-wrap:wrap">${joints.length > 1 ? `<select data-act="splitbook" class="field" style="width:auto">${joints.map(b => `<option value="${b.id}" ${b.id === SPLITBOOK ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>` : ''}
    <select data-act="splitmethod" class="field" style="width:auto">${SPLIT_METHODS.map(x => `<option value="${x}" ${m === x ? 'selected' : ''}>${t('split_costs.method_' + x)}</option>`).join('')}</select></div></div>
    <p class="small muted">${t('split_costs.summary', { book: `<b>${esc(BOOKS.find(b => b.id === SPLITBOOK).name)}</b>`, costs: eur.format(c.costs) })}${c.other ? t('split_costs.minus_other', { amount: eur.format(c.other) }) : ''}. ${t('split_costs.need', { amount: `<b>${eur.format(c.need)}</b>` })}</p>
    <table><thead><tr><th>${t('split_costs.person')}</th><th class="num">${t('split_costs.net_income')}</th><th class="num">${t('split_costs.share')}</th><th class="num">${t('split_costs.contribution')}</th><th class="num">${t('split_costs.current')}</th><th class="num">${t('split_costs.keeps')}</th></tr></thead><tbody>
    ${c.persons.map(x => `<tr><td><b>${esc(x.p.name)}</b></td>
      <td class="num"><input type="text" inputmode="decimal" class="num" style="max-width:120px" data-act="splitinc" data-p="${x.p.id}" data-key="si-${x.p.id}" value="${c.cfg.income[x.p.id] != null ? fmtIn(c.cfg.income[x.p.id]) : ''}" placeholder="${fmtIn(x.autoInc)}" title="${t('split_costs.income_title')}"></td>
      <td class="num">${m === 'fixed' ? `<input type="text" inputmode="decimal" class="num" style="max-width:70px" data-act="splitpct" data-p="${x.p.id}" data-key="sp-${x.p.id}" value="${c.cfg.pct[x.p.id] != null ? String(c.cfg.pct[x.p.id]).replace('.', DEC_SEP) : ''}" placeholder="%">` : pct(x.share)}</td>
      <td class="num"><b>${eur.format(x.amount)}</b></td>
      <td class="num ${Math.abs(x.cur - x.amount) > 1 ? 'neg' : 'muted'}">${x.jointItem ? eur.format(x.cur) : `<span class="small">${t('split_costs.no_item')}</span>`}</td>
      <td class="num ${x.left < 0 ? 'neg' : ''}">${x.ids.length ? eur.format(x.left) : `<span class="small muted">${t('split_costs.no_own_account')}</span>`}</td></tr>`).join('')}</tbody></table>
    ${m === 'fixed' && Math.abs(c.shareSum - 1) > 0.001 ? `<p class="small neg">${t('split_costs.pct_sum', { pct: (c.shareSum * 100).toFixed(0) })}</p>` : ''}
    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:12px"><button class="btn primary" data-click="splitApply">${t('split_costs.apply')}</button>
    <span class="small muted">${t('split_costs.apply_hint')}</span></div>
    <p class="small muted">${t('split_costs.explain')}</p></div>`;
}

// Writes the calculated contributions into the joint account (income) and each personal account (expense).
async function applySplit(c) {
  const J = c.J, touched = new Set([SPLITBOOK]);
  for (const x of c.persons) {
    if (!x.jointItem) {
      let g = J.groups.find(gr => gr.type === 'income');
      if (!g) { g = { id: uid(), key: 'income', name: t('tpl.group.income'), type: 'income', color: '#2B7A57', items: [] }; J.groups.unshift(g); }
      x.jointItem = { id: uid(), name: t('book.contribution_of', { name: x.p.name }), amount: 0, freq: 'month' };
      g.items.unshift(x.jointItem);
    }
    x.jointItem.person = x.p.id; c.cfg.items[x.p.id] = x.jointItem.id;
    x.jointItem.amount = x.amount; x.jointItem.freq = 'month';
    if (x.ids.length) {
      let it = x.pContribution;
      if (!it) {
        const st = ALL[x.ids[0]];
        let g = st.groups.find(gr => gr.key === 'to_joint') || st.groups.find(gr => gr.type === 'expense');
        if (!g) { g = { id: uid(), key: 'to_joint', name: t('tpl.group.to_joint'), type: 'expense', color: '#3E6A9E', items: [] }; st.groups.push(g); }
        it = { id: uid(), key: 'joint_contribution', name: t('tpl.item.joint_contribution'), amount: 0, freq: 'month' };
        g.items.unshift(it);
      }
      it.amount = x.amount; it.freq = 'month';
      x.ids.forEach(id => touched.add(id));
    }
  }
  for (const id of touched) await saveBookData(id);
  await flush();
}
