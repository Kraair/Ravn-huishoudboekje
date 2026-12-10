// First-run setup wizard: people, income, housing, fixed costs, savings and backups.

let OB = null; // wizard state
const obNum = k => { const n = parseNum(OB.v[k]); return isNaN(n) ? null : n; };
const obDay = k => { const n = parseInt(OB.v[k], 10); return n >= 1 && n <= 31 ? n : null; };

async function startOnboarding(rerun) {
  const hasData = !rerun && (BOOKS.length > 1 || PEOPLE.length > 0 || (S && (Object.keys(S.actuals).length || S.groups.some(g => g.items.some(i => i.amount)))));
  const backup = ONLINE ? ['backup'] : [];
  const steps = rerun ? ['income', 'home', 'fixed', 'saving', ...backup, 'done']
    : hasData ? ['welcome', 'hasdata', ...backup, 'done']
    : ['welcome', 'who', 'income', 'home', 'fixed', 'saving', ...backup, 'done'];
  OB = { steps, i: 0, rerun: !!rerun, hasData, names: ['', ''], setup: 'split', v: { 'housing.type': 'own' }, dir: '', choice: 'none', encrypt: true, pw: '', pw2: '', sugg: [], err: '', result: null, applied: false };
  if (ONLINE) {
    try { OB.sugg = await req('api/backup/suggest'); } catch (e) {}
    OB.choice = OB.sugg.length ? 's0' : 'none';
    if (SETTINGS && SETTINGS.backup && SETTINGS.backup.dir) OB.choice = 'keep';
  }
  renderOB();
}
function obPeople() {
  if (OB.rerun) return PEOPLE.length ? PEOPLE.map(p => p.name) : [t('setup.me')];
  const names = OB.names.map(x => x.trim()).filter(Boolean);
  return OB.setup === 'single' ? names.slice(0, 1) : names;
}
const obInput = (k, ph) => `<input type="text" inputmode="decimal" class="field" style="width:120px;text-align:right" data-obv="${k}" value="${esc(OB.v[k] || '')}" placeholder="${ph || eur0.format(0)}">`;
const obRow = (label, keys, hint, ph) => `<div class="obrow" style="grid-template-columns:minmax(0,1fr) ${keys.map(() => '120px').join(' ')} 78px"><span>${label}</span>${keys.map(k => obInput(k, ph)).join('')}<span class="small muted">${hint || ''}</span></div>`;

function renderOB() {
  const o = OB, id = o.steps[o.i];
  const bar = `<div class="steps">${o.steps.map((_, i) => `<i class="${i <= o.i ? 'on' : ''}"></i>`).join('')}</div><div class="small muted" style="margin:-12px 0 14px">${t('setup.step_of', { n: o.i + 1, total: o.steps.length })}</div>`;
  const nav = (next = t('common.next')) => `<p class="neg small">${esc(o.err)}</p><div style="display:flex;gap:8px;justify-content:space-between;margin-top:18px;flex-wrap:wrap"><span>${o.i === 0 ? `<button class="btn" data-ob="skipall">${t(o.rerun ? 'common.cancel' : 'setup.skip_all')}</button>` : `<button class="btn" data-ob="back">${t('common.back_plain')}</button>`}</span><button class="btn primary" data-ob="next">${next}</button></div>`;
  const people = obPeople();
  const head = people.length > 1 ? `<div class="obrow obhead" style="grid-template-columns:minmax(0,1fr) ${people.map(() => '120px').join(' ')} 78px"><span></span>${people.map(n => `<b class="small" style="text-align:right">${esc(n)}</b>`).join('')}<span></span></div>` : '';
  const perPerson = k => people.map((_, i) => `${k}.${i}`);
  const pm = t('freq_per.month'), py = t('freq_per.year'), pq = t('freq_per.quarter');
  let h = bar;
  if (id === 'welcome') h += `<div class="langpick">${LANGUAGES.map(l => `<button class="chip ${I18N.lang === l ? 'on' : ''}" data-ob="lang" data-l="${l}">${HB_LOCALES[l].language}</button>`).join('')}</div>
    <h2>${t('setup.welcome_title')}</h2><p>${t('setup.welcome_text')}</p>
    <div class="card" style="background:var(--soft)"><b>${t('setup.private_title')}</b><p class="small" style="margin:6px 0 0">${t('setup.private_text')}</p></div>
    <p class="small muted">${t('setup.estimate_hint')}</p>` + nav(t('setup.start'));
  if (id === 'hasdata') h += `<h2>${t('setup.hasdata_title')}</h2><p>${t('setup.hasdata_text')}</p><p>${t('setup.hasdata_question')}</p><button class="btn" data-ob="rerun">${t('setup.hasdata_button')}</button>` + nav();
  if (id === 'who') h += `<h2>${t('setup.who_title')}</h2>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px"><label class="small muted">${t('setup.your_name')}<input type="text" class="field" data-obf="n0" value="${esc(o.names[0])}"></label><label class="small muted">${t('setup.partner_name')}<input type="text" class="field" data-obf="n1" value="${esc(o.names[1])}"></label></div>
    <p class="small muted" style="margin:0 0 6px">${t('setup.how_question')}</p>
    ${['split', 'household', 'single'].map(v => `<label class="opt"><input type="radio" name="obs" value="${v}" data-obf="setup" ${o.setup === v ? 'checked' : ''}><span><b>${t('setup.structure_' + v)}</b><br><span class="small muted">${t('setup.structure_' + v + '_hint')}</span></span></label>`).join('')}` + nav();
  if (id === 'income') h += `<h2>${t('setup.income_title')}</h2><p class="small muted">${t('setup.income_hint')}</p>
    <div class="obgrid">${head}${obRow(t('setup.salary'), perPerson('salary'), pm)}${obRow(t('setup.payday'), perPerson('payday'), t('setup.of_month'), t('setup.payday_ph'))}${obRow(t('setup.benefits'), ['benefits'], pm)}</div>` + nav();
  if (id === 'home') {
    const type = o.v['housing.type'] || 'own';
    h += `<h2>${t('setup.home_title')}</h2>
    <div style="display:flex;gap:8px;margin-bottom:12px">${['own', 'rent'].map(v => `<label class="opt" style="flex:1;margin:0"><input type="radio" name="obh" value="${v}" data-obv="housing.type" ${type === v ? 'checked' : ''}><span><b>${t('setup.home_' + v)}</b></span></label>`).join('')}</div>
    <div class="obgrid">${obRow(t(type === 'rent' ? 'setup.rent' : 'setup.mortgage'), ['housing.amount'], pm)}${obRow(t('setup.debit_day'), ['housing.day'], t('setup.of_month'), t('setup.debit_day_ph'))}
    ${obRow(t('setup.energy'), ['energy'], pm)}${obRow(t('tpl.item.water'), ['water'], pm)}
    ${obRow(t('tpl.item.municipal_tax'), ['municipal_tax'], py)}${obRow(t('tpl.item.water_board_tax'), ['water_board_tax'], py)}${obRow(t('setup.home_insurance'), ['home_insurance'], pm)}</div>
    <p class="small muted">${t('setup.yearly_hint')}</p>` + nav();
  }
  if (id === 'fixed') h += `<h2>${t('setup.fixed_title')}</h2><p class="small muted">${t('setup.fixed_hint')}</p>
    <div class="obgrid">${head}${obRow(t('tpl.item.health_insurance'), perPerson('health'), pm)}${obRow(t('tpl.item.phone'), perPerson('phone'), pm)}${obRow(t('setup.gym'), perPerson('gym'), pm)}</div>
    <div class="obgrid" style="margin-top:14px">${people.length > 1 ? `<div class="small muted" style="font-weight:600">${t('setup.shared')}</div>` : ''}
    ${obRow(t('tpl.item.groceries'), ['groceries'], pm)}${obRow(t('setup.internet'), ['internet'], pm)}${obRow(t('tpl.item.streaming'), ['streaming'], pm)}
    ${obRow(t('tpl.item.car_insurance'), ['car_insurance'], pm)}${obRow(t('tpl.item.road_tax'), ['road_tax'], pq)}${obRow(t('setup.fuel'), ['fuel'], pm)}
    ${obRow(t('tpl.item.pets'), ['pets'], pm)}${obRow(t('tpl.item.childcare'), ['childcare'], pm)}</div>` + nav();
  if (id === 'saving') h += `<h2>${t('setup.saving_title')}</h2><p class="small muted">${t('setup.saving_hint')}</p>
    <div class="obgrid">${obRow(t('setup.buffer'), ['buffer'], pm)}</div>
    <p style="margin:18px 0 6px"><b>${t('setup.goal')}</b> <span class="small muted">${t('setup.optional')}</span></p>
    <div style="display:grid;grid-template-columns:minmax(0,1.4fr) 1fr 1fr;gap:8px"><label class="small muted">${t('setup.goal_what')}<input type="text" class="field" data-obv="goal.name" value="${esc(o.v['goal.name'] || '')}" placeholder="${t('setup.goal_ph')}"></label>
    <label class="small muted">${t('common.amount')}<input type="text" inputmode="decimal" class="field" data-obv="goal.amount" value="${esc(o.v['goal.amount'] || '')}" placeholder="${eur0.format(0)}"></label>
    <label class="small muted">${t('setup.goal_when')}<input type="month" class="field" data-obv="goal.date" value="${esc(o.v['goal.date'] || '')}"></label></div>` + nav(t(ONLINE ? 'common.next' : 'setup.create_budget'));
  if (id === 'backup') {
    if (o.choice === 'keep') h += `<h2>${t('setup.backup_title_short')}</h2><p>${t('setup.backup_already', { dir: `<b style="word-break:break-all">${esc(SETTINGS.backup.dir)}</b>` })}</p>` + nav(t('setup.create_budget'));
    else h += `<h2>${t('setup.backup_title')}</h2><p class="small muted">${t('setup.backup_text')}</p>
      ${o.sugg.map((x, i) => `<label class="opt"><input type="radio" name="obb" value="s${i}" data-obf="choice" ${o.choice === 's' + i ? 'checked' : ''}><span><b>${esc(x.label)}</b><br><span class="small muted">${esc(x.suggested)}</span></span></label>`).join('')}
      <label class="opt"><input type="radio" name="obb" value="custom" data-obf="choice" ${o.choice === 'custom' ? 'checked' : ''}><span><b>${t('backup.other_folder')}</b><br><span class="small muted">${o.dir ? esc(o.dir) : t('backup.other_folder_hint')}</span></span></label>
      <label class="opt"><input type="radio" name="obb" value="none" data-obf="choice" ${o.choice === 'none' ? 'checked' : ''}><span><b>${t('setup.not_now')}</b><br><span class="small muted">${t('setup.not_now_hint')}</span></span></label>
      ${o.choice !== 'none' ? `<label class="opt" style="margin-top:12px"><input type="checkbox" data-obf="encrypt" ${o.encrypt ? 'checked' : ''}><span><b>${t('setup.encrypt')}</b><br><span class="small muted">${t('setup.encrypt_hint')}</span></span></label>
      ${o.encrypt ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><label class="small muted">${t('setup.password')}<input type="password" class="field" data-obf="pw" value="${esc(o.pw)}" autocomplete="new-password"></label><label class="small muted">${t('setup.repeat')}<input type="password" class="field" data-obf="pw2" value="${esc(o.pw2)}" autocomplete="new-password"></label></div>` : ''}` : ''}` + nav(t('setup.create_budget'));
  }
  if (id === 'done') {
    const r = o.result || [];
    h += `<h2>${t(o.applied ? 'setup.done_title' : 'setup.done_short')}</h2>
    ${r.length ? `<table style="margin:6px 0 12px"><thead><tr><th>${t('accounts.account')}</th><th class="num">${t('setup.in')}</th><th class="num">${t('setup.out')}</th><th class="num">${t('common.left')}</th></tr></thead><tbody>${r.map(x => `<tr><td><b>${esc(x.name)}</b></td><td class="num">${eur0.format(x.inc)}</td><td class="num">${eur0.format(x.out)}</td><td class="num ${x.left < 0 ? 'neg' : 'pos'}"><b>${eur0.format(x.left)}</b></td></tr>`).join('')}</tbody></table>
      ${r.some(x => x.left < 0) ? `<p class="small neg">${t('setup.deficit')}</p>` : ''}
      ${o.splitNote ? `<p class="small muted">${o.splitNote}</p>` : ''}` : ''}
    <p class="small">${t('setup.next_step')}</p>
    ${!ONLINE ? `<p class="small muted">${t('setup.browser_backup')}</p>` : ''}
    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:18px"><button class="btn" data-ob="finish" data-v="dashboard">${t('setup.to_dashboard')}</button><button class="btn primary" data-ob="finish" data-v="import">${t('setup.import_statement')}</button></div>`;
  }
  modal(h);
  const first = document.querySelector('#modal input[type=text]'); if (first && !first.value) first.focus();
}

async function obNext() {
  const o = OB, id = o.steps[o.i]; o.err = '';
  if (id === 'who') {
    const n0 = o.names[0].trim(), n1 = o.names[1].trim();
    if (!n0) { o.err = t('setup.err_name'); return renderOB(); }
    if (o.setup === 'split' && !n1) { o.err = t('setup.err_partner'); return renderOB(); }
  }
  if (id === 'backup' && o.choice !== 'none' && o.choice !== 'keep') {
    const dir = o.choice === 'custom' ? o.dir : (o.sugg[+o.choice.slice(1)] || {}).suggested;
    if (!dir) { o.err = t('setup.err_folder'); return renderOB(); }
    if (o.encrypt && o.pw.length < 8) { o.err = t('error.password_short'); return renderOB(); }
    if (o.encrypt && o.pw !== o.pw2) { o.err = t('backup.passwords_differ'); return renderOB(); }
    try { SETTINGS = await req('api/settings', body('PUT', { backup: { dir, encrypt: o.encrypt, password: o.encrypt ? o.pw : undefined } })); }
    catch (e) { o.err = e.message; return renderOB(); }
  }
  if (o.steps[o.i + 1] === 'done' && !o.applied && o.steps.includes('income')) {
    try { await applySetup(); } catch (e) { console.error(e); o.err = t('setup.err_save', { detail: e.message }); return renderOB(); }
  }
  o.i++; renderOB();
}
async function markOnboarded() {
  if (ONLINE) { try { SETTINGS = await req('api/settings', body('PUT', { onboarded: true })); } catch (e) {} }
  else { try { const st = await Local.settings(); await Local.setSettings({ ...st, onboarded: true }); } catch (e) {} }
}
async function finishOnboarding(goto) {
  await markOnboarded();
  if (ONLINE && SETTINGS && SETTINGS.backup && SETTINGS.backup.dir) req('api/backup/run', { method: 'POST' }).then(() => req('api/settings')).then(x => { SETTINGS = x; }).catch(() => {});
  closeModal(); OB = null; ALL = null;
  view = goto || 'dashboard'; render();
}

/* ---------- writing the answers into the books ---------- */
// Sets amount/frequency/day on the item with this key, creating it in a fitting group when needed.
function setItem(st, key, val, { name, freq = 'month', day, groups = [], type = 'expense' } = {}) {
  if (val == null && day == null) return null;
  let f = findByKey(st, key);
  if (!f) {
    if (val == null) return null;
    let g = st.groups.find(x => groups.includes(x.key)) || st.groups.find(x => x.type === type);
    if (!g) { g = { id: uid(), key: type, name: t('type.' + type), type, color: '#8B8B96', items: [] }; st.groups.push(g); }
    f = { g, it: { id: uid(), key, name: name || t('tpl.item.' + key), amount: 0, freq } };
    g.items.push(f.it);
  }
  if (val != null) { f.it.amount = val; f.it.freq = freq; }
  if (name) f.it.name = name;
  if (day != null) f.it.day = day;
  return f.it;
}

async function applySetup() {
  const o = OB, v = k => obNum(k);
  if (!o.rerun) {
    const n0 = o.names[0].trim(), n1 = o.names[1].trim(), old = BOOKS.map(b => b.id);
    const people = [{ id: uid(), name: n0 }];
    if (n1 && o.setup !== 'single') people.push({ id: uid(), name: n1 });
    await Store.setPeople(people);
    if (o.setup === 'split') {
      const j = makeState('joint');
      j.groups.find(g => g.type === 'income').items.filter(i => /^contribution_/.test(i.key)).forEach((it, i) => {
        const p = people[i]; if (p) { it.name = t('book.contribution_of', { name: p.name }); it.person = p.id; }
      });
      await Store.create(t('book.joint_account'), 'joint', j);
      for (const p of people) await Store.create(t('book.account_of', { name: p.name }), p.id, makeState('personal'));
    } else if (o.setup === 'household') await Store.create(t('book.household'), 'joint', makeState('household'));
    else await Store.create(t('book.my_book'), people[0].id, makeState('household'));
    for (const id of old) await Store.remove(id);
    await refreshMeta();
  } else await flush();

  const persons = o.rerun ? (PEOPLE.length ? PEOPLE : [{ id: 'joint', name: t('setup.me') }]) : PEOPLE;
  const data = {}; for (const b of BOOKS) data[b.id] = normalize(await Store.book(b.id));
  const jointBook = BOOKS.find(b => b.owner === 'joint') || BOOKS[0], J = data[jointBook.id];
  const own = p => { const b = BOOKS.find(x => x.owner === p.id); return b ? data[b.id] : null; };
  const split = BOOKS.some(b => b.owner === 'joint') && persons.some(p => own(p));

  // Income
  persons.forEach((p, i) => {
    const salary = v('salary.' + i), day = obDay('payday.' + i);
    if (split && own(p)) setItem(own(p), 'salary', salary, { day, type: 'income' });
    else setItem(J, i === 0 ? 'salary' : 'partner_salary', salary, { name: i === 0 ? undefined : t('book.salary_of', { name: p.name }), day, type: 'income' });
  });
  setItem(J, 'benefits', v('benefits'), { type: 'income' });
  // Housing
  setItem(J, 'housing_cost', v('housing.amount'), { name: t(o.v['housing.type'] === 'rent' ? 'tpl.item.rent' : 'tpl.item.mortgage'), day: obDay('housing.day'), groups: ['housing'] });
  if (v('energy') != null) {
    const e = setItem(J, 'electricity', v('energy'), { name: t('tpl.item.energy'), groups: ['housing'] });
    if (e) e.key = 'energy';
    const gas = findByKey(J, 'gas'); if (gas) gas.g.items = gas.g.items.filter(x => x !== gas.it);
  }
  setItem(J, 'water', v('water'), { groups: ['housing'] });
  setItem(J, 'municipal_tax', v('municipal_tax'), { freq: 'year', groups: ['housing'] });
  setItem(J, 'water_board_tax', v('water_board_tax'), { freq: 'year', groups: ['housing'] });
  setItem(J, 'home_insurance', v('home_insurance'), { groups: ['insurance'] });
  // Per person: on the personal account when there is one, otherwise summed on the shared book.
  for (const [field, key, groups] of [['health', 'health_insurance', ['insurance', 'fixed_costs']], ['phone', 'phone', ['insurance', 'fixed_costs']], ['gym', 'gym', ['insurance', 'fixed_costs', 'leisure', 'personal']]]) {
    if (split) persons.forEach((p, i) => setItem(own(p) || J, key, v(field + '.' + i), { groups }));
    else { const vals = persons.map((p, i) => v(field + '.' + i)).filter(x => x != null); if (vals.length) setItem(J, key, vals.reduce((a, b) => a + b, 0), { groups }); }
  }
  // Shared costs
  setItem(J, 'groceries', v('groceries'), { groups: ['daily'] });
  setItem(J, 'internet', v('internet'), { groups: ['insurance'] });
  setItem(J, 'streaming', v('streaming'), { groups: ['insurance'] });
  setItem(J, 'car_insurance', v('car_insurance'), { groups: ['transport'] });
  setItem(J, 'road_tax', v('road_tax'), { freq: 'quarter', groups: ['transport'] });
  setItem(J, 'fuel', v('fuel'), { groups: ['transport'] });
  setItem(J, 'pets', v('pets'), { groups: ['daily'] });
  setItem(J, 'childcare', v('childcare'), { groups: ['daily', 'housing'] });
  // Savings
  setItem(J, 'buffer', v('buffer'), { type: 'saving', groups: ['savings'] });
  const goalName = (o.v['goal.name'] || '').trim(), goalAmount = v('goal.amount');
  if (goalName && goalAmount) J.goals.push({ id: uid(), name: goalName, target: goalAmount, start: 0, deadline: o.v['goal.date'] || '', item: '', color: '#6B5CFF' });

  // Contributions to the joint account, in proportion to income.
  o.splitNote = '';
  if (split) {
    const costs = J.groups.filter(g => g.type !== 'income').reduce((sum, g) => sum + g.items.reduce((x, i) => x + bud(i), 0), 0);
    const { map, used, incItems } = contributionItems(J, persons);
    const other = incItems.filter(i => !used.has(i.id)).reduce((sum, i) => sum + bud(i), 0);
    const need = Math.max(0, costs - other);
    const incomes = persons.map(p => { const st = own(p); return st ? st.groups.filter(g => g.type === 'income').reduce((sum, g) => sum + g.items.reduce((x, i) => x + bud(i), 0), 0) : 0; });
    const total = incomes.reduce((a, b) => a + b, 0);
    const shares = persons.map((p, i) => Math.round(need * (total ? incomes[i] / total : 1 / persons.length) * 100) / 100);
    persons.forEach((p, i) => {
      let ji = map[p.id];
      if (!ji) { ji = { id: uid(), amount: 0, freq: 'month' }; J.groups.find(g => g.type === 'income').items.unshift(ji); }
      Object.assign(ji, { name: t('book.contribution_of', { name: p.name }), person: p.id, amount: shares[i], freq: 'month' });
      const st = own(p); if (st) setItem(st, 'joint_contribution', shares[i], { groups: ['to_joint'] });
    });
    J.split = { method: 'income', income: {}, pct: {}, items: {} };
    if (need) o.splitNote = t('setup.split_note', { list: persons.map((p, i) => `${esc(p.name)} ${eur0.format(shares[i])}`).join(', ') });
  }
  for (const id in data) await Store.saveBook(id, data[id]);
  await refreshMeta();
  o.result = BOOKS.map(b => {
    const st = data[b.id], x = { income: 0, expense: 0, saving: 0 };
    for (const g of st.groups) for (const it of g.items) x[g.type] += bud(it);
    return { name: b.name, inc: x.income, out: x.expense + x.saving, left: x.income - x.expense - x.saving };
  });
  o.applied = true;
  CUR = null; await openBook(jointBook.id);
}

/* ---------- wizard events ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-ob]'); if (!b || !OB) return;
  const a = b.dataset.ob;
  if (a === 'next') obNext();
  if (a === 'back') { OB.err = ''; OB.i--; renderOB(); }
  if (a === 'skipall') { if (OB.rerun) { closeModal(); OB = null; return; } await finishOnboarding('budget'); }
  if (a === 'finish') finishOnboarding(b.dataset.v);
  if (a === 'lang') { switchLanguage(b.dataset.l).then(renderOB); }
  if (a === 'rerun') { const keepBackup = OB.steps.includes('backup'); OB.rerun = true; OB.steps = ['welcome', 'income', 'home', 'fixed', 'saving', ...(keepBackup ? ['backup'] : []), 'done']; OB.i = 1; renderOB(); }
});
document.addEventListener('change', async e => {
  const el = e.target; if (!OB) return;
  if (el.dataset.obv) { OB.v[el.dataset.obv] = el.value; if (el.type === 'radio') renderOB(); return; }
  const f = el.dataset.obf; if (!f) return;
  if (f === 'n0') OB.names[0] = el.value; else if (f === 'n1') OB.names[1] = el.value;
  else if (f === 'setup') OB.setup = el.value;
  else if (f === 'encrypt') { OB.encrypt = el.checked; renderOB(); }
  else if (f === 'pw') OB.pw = el.value; else if (f === 'pw2') OB.pw2 = el.value;
  else if (f === 'choice') { OB.choice = el.value; if (el.value === 'custom') { const d = await pickFolder(); if (d) OB.dir = d; else if (!OB.dir) OB.choice = 'none'; } renderOB(); }
});
document.addEventListener('input', e => {
  if (!OB) return;
  const x = e.target;
  if (x.dataset.obv && x.type !== 'radio') { OB.v[x.dataset.obv] = x.value; return; }
  const f = x.dataset.obf;
  if (f === 'n0') OB.names[0] = x.value; if (f === 'n1') OB.names[1] = x.value; if (f === 'pw') OB.pw = x.value; if (f === 'pw2') OB.pw2 = x.value;
});
document.addEventListener('keydown', e => { if (OB && e.key === 'Enter' && e.target.closest && e.target.closest('#modal') && e.target.matches('input[type=text],input[type=password]')) { e.preventDefault(); obNext(); } });
