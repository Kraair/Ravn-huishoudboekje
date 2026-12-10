// Fixed costs (calendar, pots, contracts), net worth and the annual report.

/* ---------- pots: unspent budget carries over to the next month ---------- */
function potBalance(it, uptoKey) {
  let bal = it.potStart || 0; const b = bud(it);
  for (const k of Object.keys(S.actuals).sort()) {
    if (k > uptoKey) break;
    const o = S.actuals[k]; if (!o || !Object.keys(o).length) continue;
    bal += b - (o[it.id] || 0);
  }
  return Math.round(bal * 100) / 100;
}

/* ---------- contracts ---------- */
// lvl 0 = fine, 1 = notice period passed, 2 = needs attention now.
function contractStatus(c) {
  if (!c.end) return { lvl: 0, code: c.notice ? 'ongoing_notice' : 'ongoing', notice: c.notice };
  const today = isoToday(), deadline = addMonthsISO(c.end, -(c.notice || 0));
  if (c.end < today) return { lvl: 2, code: 'expired', end: c.end };
  const days = daysBetween(today, deadline);
  if (days < 0) return { lvl: 1, code: 'notice_passed', end: c.end };
  if (days <= 60) return { lvl: 2, code: 'cancel_soon', deadline, days };
  return { lvl: 0, code: 'running', end: c.end, deadline };
}
const contractText = st => t('contract.' + st.code, { end: fmtDate(st.end), deadline: fmtDate(st.deadline), n: st.days ?? st.notice, days: st.days, months: st.notice });

function vFixed() {
  const now = new Date(), isCur = S.year === now.getFullYear() && month === now.getMonth(), isPast = S.year < now.getFullYear() || (S.year === now.getFullYear() && month < now.getMonth());
  const rows = allItems().filter(x => x.it.day && x.it.freq === 'month' && bud(x.it)).sort((a, b) => a.it.day - b.it.day);
  let toPay = 0, toReceive = 0, paid = 0;
  const lines = rows.map(({ it, g }) => {
    const av = act(it.id, month), due = isPast || (isCur && it.day <= now.getDate());
    let st;
    if (av != null) { st = `<span class="pos">✓ ${eur.format(av)}</span>`; if (g.type !== 'income') paid += av; }
    else if (due) st = `<span class="muted">${t('fixed.passed')}</span>`;
    else { st = `<span class="muted">${t('fixed.upcoming')}</span>`; if (g.type === 'income') toReceive += bud(it); else toPay += bud(it); }
    return `<tr style="${due && av == null ? 'opacity:.6' : ''}"><td class="num" style="width:44px"><b>${it.day}</b></td><td>${esc(it.name)} <span class="small muted">${esc(g.name)}</span></td><td class="num ${g.type === 'income' ? 'pos' : ''}">${g.type === 'income' ? '+ ' : '− '}${eur.format(bud(it))}</td><td class="small" style="white-space:nowrap">${st}</td></tr>`;
  }).join('');
  const noDay = allItems().filter(x => !x.it.day && x.it.freq === 'month' && bud(x.it)).length;
  const pots = allItems(['expense']).filter(x => x.it.pot);
  const attention = S.contracts.filter(c => contractStatus(c).lvl === 2).length;
  const contracts = S.contracts.map(c => {
    const st = contractStatus(c), linked = c.item ? allItems().find(x => x.it.id === c.item) : null;
    return `<tr><td><input type="text" value="${esc(c.name)}" data-act="contract" data-f="name" data-id="${c.id}" data-key="ct-n-${c.id}" style="font-weight:600"><div class="small ${st.lvl === 2 ? 'neg' : 'muted'}" style="padding-left:7px">${contractText(st)}</div></td>
      <td><input type="date" value="${c.end || ''}" data-act="contract" data-f="end" data-id="${c.id}" style="max-width:150px"></td>
      <td><select data-act="contract" data-f="notice" data-id="${c.id}">${[0, 1, 2, 3].map(v => `<option value="${v}" ${(c.notice || 0) === v ? 'selected' : ''}>${v ? t('fixed.notice_months', { n: v }) : t('fixed.notice_none')}</option>`).join('')}</select></td>
      <td>${itemSelect(c.item, `data-act="contract" data-f="item" data-id="${c.id}" style="max-width:190px"`, t('common.none_option'))}</td>
      <td class="num">${linked ? eur.format(bud(linked.it)) : ''}</td><td><button class="x" data-click="delContract" data-id="${c.id}" title="${t('common.delete')}">✕</button></td></tr>`;
  }).join('');
  const inMonth = t('fixed.in_month', { month: MONTHS_FULL[month] });
  return `<div class="toolbar">${monthChips()}</div>
  <div class="grid kpis" style="margin-bottom:16px">
    <div class="card kpi"><div class="lbl">${t('fixed.to_pay')}</div><div class="val">${eur0.format(toPay)}</div><div class="sub">${inMonth}</div></div>
    <div class="card kpi"><div class="lbl">${t('fixed.to_receive')}</div><div class="val pos">${eur0.format(toReceive)}</div><div class="sub">${inMonth}</div></div>
    <div class="card kpi"><div class="lbl">${t('fixed.paid')}</div><div class="val">${eur0.format(paid)}</div><div class="sub">${t('fixed.paid_sub')}</div></div>
    <div class="card kpi"><div class="lbl">${t('fixed.contracts')}</div><div class="val ${attention ? 'neg' : ''}">${attention}</div><div class="sub">${t('fixed.need_attention')}</div></div>
  </div>
  <div class="grid two">
    <div class="card"><h2>${t('fixed.calendar', { month: MONTHS_FULL[month] })}</h2>${lines ? `<table><tbody>${lines}</tbody></table>` : `<div class="empty">${t('fixed.no_days')}</div>`}
      ${noDay && lines ? `<p class="small muted">${t('fixed.items_without_day', { n: noDay })}</p>` : ''}</div>
    <div class="card"><h2>${t('fixed.pots')}</h2>${pots.length ? `<table><thead><tr><th>${t('fixed.pot')}</th><th class="num">${t('common.per_month')}</th><th class="num">${t('fixed.start_balance')}</th><th class="num">${t('fixed.balance_upto', { month: MONTHS[month] })}</th></tr></thead><tbody>
      ${pots.map(({ it }) => { const b = potBalance(it, mk(month)); return `<tr><td>${esc(it.name)}</td><td class="num muted">${eur.format(bud(it))}</td><td class="num"><input type="text" inputmode="decimal" class="num" style="max-width:100px" data-act="potstart" data-i="${it.id}" data-key="ps-${it.id}" value="${it.potStart ? fmtIn(it.potStart) : ''}" placeholder="${placeholder0()}"></td><td class="num ${b < 0 ? 'neg' : 'pos'}"><b>${eur.format(b)}</b></td></tr>`; }).join('')}</tbody></table>
      <p class="small muted">${t('fixed.pots_hint')}</p>` : `<div class="empty">${t('fixed.no_pots')}</div>`}</div>
  </div>
  <div class="card mt"><h2>${t('fixed.contracts_title')}</h2>
    ${S.contracts.length ? `<table><thead><tr><th>${t('fixed.contract')}</th><th>${t('fixed.end_date')}</th><th>${t('fixed.notice')}</th><th>${t('common.item')}</th><th class="num">${t('common.per_month')}</th><th></th></tr></thead><tbody>${contracts}</tbody></table>` : `<div class="empty">${t('fixed.no_contracts')}</div>`}
    <button class="btn primary mt noprint" data-click="addContract">${t('fixed.add_contract')}</button>
    <p class="small muted">${t('fixed.contracts_hint')}</p></div>`;
}

/* ---------- net worth ---------- */
// Asset kinds; liabilities count negatively.
const ASSET_KINDS = { checking: 1, savings: 1, investments: 1, pension: 1, home: 1, vehicle: 1, other: 1, mortgage: -1, loan: -1 };
let WM = null; // selected reference month (YYYY-MM)
function assetAt(a, key) { let v = null, k0 = ''; for (const k in a.values) if (k <= key && k >= k0) { k0 = k; v = a.values[k]; } return v; }
function wealthAt(key) {
  let pos = 0, neg = 0;
  for (const a of S.assets) { const v = assetAt(a, key); if (v == null) continue; if ((ASSET_KINDS[a.kind] || 1) < 0) neg += v; else pos += v; }
  for (const d of S.debts) { const v = debtAt(d, ymIdx(key)); if (v) neg += v; }
  return { pos, neg, net: pos - neg };
}
function wealthChart() {
  const keys = new Set(); for (const a of S.assets) for (const k in a.values) keys.add(k);
  if (!keys.size) return '';
  const sorted = [...keys].sort(), start = ymIdx(sorted[0]), end = Math.max(ymIdx(sorted[sorted.length - 1]), ymIdx(WM));
  const idxs = []; for (let i = Math.max(start, end - 35); i <= end; i++) idxs.push(i);
  const data = idxs.map(i => { const k = `${Math.floor(i / 12)}-${pad(i % 12 + 1)}`; return { k, i, ...wealthAt(k) }; });
  const W = 760, H = 200, pl = 70, pb = 24, pt = 10, cw = (W - pl) / data.length;
  const mx = Math.max(1, ...data.map(d => Math.abs(d.net))) * 1.1, hasNeg = data.some(d => d.net < 0);
  const y0 = hasNeg ? pt + (H - pt - pb) / 2 : H - pb, sc = (hasNeg ? (H - pt - pb) / 2 : (H - pt - pb)) / mx;
  let g = `<line x1="${pl}" x2="${W}" y1="${y0}" y2="${y0}" style="stroke:var(--line)"/><text x="${pl - 8}" y="${pt + 10}" text-anchor="end" font-size="11" style="fill:var(--muted)">${eur0.format(mx)}</text><text x="${pl - 8}" y="${y0 + 4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${eur0.format(0)}</text>`;
  data.forEach((d, j) => {
    const h = Math.abs(d.net) * sc, x = pl + j * cw + cw * 0.15;
    g += `<rect x="${x}" y="${d.net >= 0 ? y0 - h : y0}" width="${cw * 0.7}" height="${Math.max(1, h)}" rx="2" style="fill:${d.net >= 0 ? 'var(--pos)' : 'var(--red)'}" opacity="${d.k === WM ? 1 : 0.75}"><title>${MONTHS_FULL[d.i % 12]} ${Math.floor(d.i / 12)}: ${eur.format(d.net)}</title></rect>`;
    if (data.length <= 12 || d.i % 3 === 0) g += `<text x="${pl + j * cw + cw / 2}" y="${H - 6}" text-anchor="middle" font-size="11" style="fill:var(--muted)">${MONTHS[d.i % 12]}${d.i % 12 === 0 ? ' ' + String(Math.floor(d.i / 12)).slice(2) : ''}</text>`;
  });
  return `<div class="card mt"><h2>${t('wealth.net_worth')}</h2><svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${g}</svg></div>`;
}
function vWealth() {
  if (!WM) WM = ym(new Date());
  const prevKey = k => { const i = ymIdx(k) - 1; return `${Math.floor(i / 12)}-${pad(i % 12 + 1)}`; };
  const W0 = wealthAt(WM), Wp = wealthAt(prevKey(WM)), diff = W0.net - Wp.net;
  const rows = S.assets.map(a => {
    const v = a.values[WM], last = assetAt(a, prevKey(WM)), neg = (ASSET_KINDS[a.kind] || 1) < 0;
    return `<tr><td><input type="text" value="${esc(a.name)}" data-act="asset" data-f="name" data-id="${a.id}" data-key="as-n-${a.id}"></td>
      <td><select data-act="asset" data-f="kind" data-id="${a.id}">${Object.keys(ASSET_KINDS).map(k => `<option value="${k}" ${a.kind === k ? 'selected' : ''}>${t('asset.' + k)}</option>`).join('')}</select></td>
      <td class="num"><input type="text" inputmode="decimal" class="num ${v != null ? 'filled' : ''}" style="max-width:130px" data-act="asset" data-f="value" data-id="${a.id}" data-key="as-v-${a.id}" value="${v != null ? fmtIn(v) : ''}" placeholder="${last != null ? fmtIn(last) : placeholder0()}"></td>
      <td class="num muted">${last != null ? (neg ? '− ' : '') + eur0.format(last) : '–'}</td>
      <td><button class="x" data-click="delAsset" data-id="${a.id}" title="${t('common.delete')}">✕</button></td></tr>`;
  }).join('');
  const debtRows = S.debts.map(d => { const v = debtAt(d, ymIdx(WM)); return v == null ? '' : `<tr><td>${esc(d.name)}</td><td class="small muted">${t('wealth.from_goals')}</td><td class="num">− ${eur.format(v)}</td><td></td><td></td></tr>`; }).join('');
  return `<div class="toolbar"><label class="small muted" style="display:flex;gap:8px;align-items:center">${t('wealth.reference_month')} <input type="month" value="${WM}" data-act="wm" class="field" style="max-width:170px"></label>
    <span style="flex:1"></span><button class="btn" data-click="copyAssets">${t('wealth.copy_previous')}</button></div>
  <div class="grid kpis" style="margin-bottom:16px">
    <div class="card kpi"><div class="lbl">${t('wealth.assets')}</div><div class="val">${eur0.format(W0.pos)}</div></div>
    <div class="card kpi"><div class="lbl">${t('wealth.debts')}</div><div class="val">${eur0.format(W0.neg)}</div></div>
    <div class="card kpi balance"><div class="lbl">${t('wealth.net_worth')}</div><div class="val ${W0.net < 0 ? 'neg' : ''}">${eur0.format(W0.net)}</div></div>
    <div class="card kpi"><div class="lbl">${t('wealth.vs_last_month')}</div><div class="val ${diff < 0 ? 'neg' : 'pos'}">${diff >= 0 ? '+' : '−'}${eur0.format(Math.abs(diff))}</div></div>
  </div>
  <div class="card"><h2>${t('wealth.title_at', { month: MONTHS_FULL[ymIdx(WM) % 12], year: WM.slice(0, 4) })}</h2>
    ${S.assets.length || debtRows ? `<table><thead><tr><th>${t('common.name')}</th><th>${t('wealth.kind')}</th><th class="num">${t('wealth.value')}</th><th class="num">${t('wealth.previous_month')}</th><th></th></tr></thead><tbody>${rows}${debtRows}</tbody></table>` : `<div class="empty">${t('wealth.empty')}</div>`}
    <button class="btn primary mt noprint" data-click="addAsset">${t('wealth.add')}</button>
    <p class="small muted">${t('wealth.hint')}</p></div>
  ${wealthChart()}`;
}

/* ---------- annual report ---------- */
// Item names that are usually relevant for the Dutch tax return; keywords per language live in the locales.
const taxPattern = () => new RegExp(LANGUAGES.map(l => lookup(HB_LOCALES[l], 'report.tax_keywords')).filter(Boolean).join('|'), 'i');

function vReport() {
  const ms = range(12), dm = ms.filter(monthHas), n = dm.length;
  const A = totals(dm, 'a'), Bn = totals(dm, 'b'), left = A.income - A.expense - A.saving;
  const cats = S.groups.map(g => ({ g, a: groupSum(g, dm, 'a'), b: groupSum(g, dm, 'b'), y: groupSum(g, ms, 'b') }));
  const top = allItems(['expense']).map(({ it, g }) => ({ it, g, a: itemSum(it, dm, 'a') })).filter(x => x.a > 0).sort((x, y) => y.a - x.a).slice(0, 10);
  const re = taxPattern();
  const tax = allItems().filter(({ it }) => re.test(it.name)).map(({ it, g }) => ({ it, g, a: itemSum(it, dm, 'a') })).filter(x => x.a);
  const w0 = S.assets.length || S.debts.length ? wealthAt(`${S.year}-01`) : null, w1 = w0 ? wealthAt(`${S.year}-12`) : null;
  const signed = (x, lowerIsBetter) => `<span class="${(lowerIsBetter ? x <= 0 : x >= 0) ? 'pos' : 'neg'}">${x > 0 ? '+' : x < 0 ? '−' : ''}${eur0.format(Math.abs(x))}</span>`;
  return `<div class="toolbar noprint"><button class="btn" data-click="nav" data-v="year">${t('common.back')}</button><span style="flex:1"></span><button class="btn primary" data-click="print">${t('common.print')}</button></div>
  <div class="card" style="margin-bottom:16px"><h2 style="font-size:22px;margin-bottom:4px">${t('report.title', { year: S.year })}</h2><div class="muted">${t('report.subtitle', { book: esc(curBook().name), date: fmtDate(isoToday()), n })}</div></div>
  ${n ? '' : `<div class="notice">${t('report.no_data')}</div>`}
  <div class="grid kpis">
    <div class="card kpi"><div class="lbl">${t('common.income')}</div><div class="val">${eur0.format(A.income)}</div><div class="sub">${signed(A.income - Bn.income)} ${t('dashboard.vs_budget')}</div></div>
    <div class="card kpi"><div class="lbl">${t('common.expenses')}</div><div class="val">${eur0.format(A.expense)}</div><div class="sub">${signed(A.expense - Bn.expense, true)} ${t('dashboard.vs_budget')}</div></div>
    <div class="card kpi"><div class="lbl">${t('common.saved')}</div><div class="val">${eur0.format(A.saving)}</div><div class="sub">${t('dashboard.pct_of_income', { pct: A.income ? (A.saving / A.income * 100).toFixed(0) : 0 })}</div></div>
    <div class="card kpi balance"><div class="lbl">${t('common.left')}</div><div class="val ${left < 0 ? 'neg' : ''}">${eur0.format(left)}</div><div class="sub">${t('report.average', { amount: eur0.format(n ? left / n : 0) })}</div></div>
  </div>
  <div class="card mt"><h2>${t('report.per_category')}</h2><table><thead><tr><th>${t('common.category')}</th><th class="num">${t('common.actual')}</th><th class="num">${t('report.budget_n', { n })}</th><th class="num">${t('common.difference')}</th><th class="num">${t('report.budget_year')}</th></tr></thead><tbody>
    ${cats.map(c => `<tr><td><span class="dot" style="display:inline-block;background:${c.g.color};margin-right:8px"></span>${esc(c.g.name)} <span class="small muted">${t('type.' + c.g.type)}</span></td><td class="num">${eur0.format(c.a)}</td><td class="num muted">${eur0.format(c.b)}</td><td class="num">${signed(c.a - c.b, c.g.type === 'expense')}</td><td class="num muted">${eur0.format(c.y)}</td></tr>`).join('')}</tbody></table></div>
  <div class="card mt"><h2>${t('report.per_month')}</h2><table><thead><tr><th>${t('common.month')}</th><th class="num">${t('common.income')}</th><th class="num">${t('common.expenses')}</th><th class="num">${t('common.savings')}</th><th class="num">${t('common.left')}</th></tr></thead><tbody>
    ${dm.map(m => { const x = totals([m], 'a'), o = x.income - x.expense - x.saving; return `<tr><td>${cap(MONTHS_FULL[m])}</td><td class="num">${eur0.format(x.income)}</td><td class="num">${eur0.format(x.expense)}</td><td class="num">${eur0.format(x.saving)}</td><td class="num ${o < 0 ? 'neg' : ''}">${eur0.format(o)}</td></tr>`; }).join('') || `<tr><td colspan="5" class="muted">${t('common.no_data')}</td></tr>`}
    <tr class="tot"><td>${t('common.total')}</td><td class="num">${eur0.format(A.income)}</td><td class="num">${eur0.format(A.expense)}</td><td class="num">${eur0.format(A.saving)}</td><td class="num">${eur0.format(left)}</td></tr></tbody></table></div>
  <div class="grid two mt">
    <div class="card"><h2>${t('dashboard.biggest_expenses')}</h2><div class="list">${top.map(x => `<div><span>${esc(x.it.name)} <span class="small muted">${esc(x.g.name)}</span></span><span>${eur0.format(x.a)}</span></div>`).join('') || `<div class="empty">${t('common.no_data')}</div>`}</div></div>
    <div class="card"><h2>${t('report.goals_debts_wealth')}</h2><div class="list">
      ${S.goals.map(g => { const c = goalCalc(g); return `<div><span>${t('report.goal', { name: esc(g.name) })}</span><span>${eur0.format(c.saved)} / ${eur0.format(g.target || 0)}</span></div>`; }).join('')}
      ${S.debts.map(d => { const c = debtCalc(d); return `<div><span>${esc(d.name)} <span class="small muted">${c.months ? t('goals.debt_free_in', { date: ymFromIdx(c.end) }) : ''}</span></span><span>${eur0.format(c.now)}</span></div>`; }).join('')}
      ${w0 ? `<div><span>${t('report.net_worth_change')}</span><span>${eur0.format(w0.net)} → ${eur0.format(w1.net)}</span></div>` : ''}
      ${!S.goals.length && !S.debts.length && !w0 ? `<div class="empty">${t('report.nothing')}</div>` : ''}</div></div>
  </div>
  ${tax.length ? `<div class="card mt"><h2>${t('report.tax_title')}</h2><div class="list">${tax.map(x => `<div><span>${esc(x.it.name)} <span class="small muted">${esc(x.g.name)}</span></span><span>${eur.format(x.a)}</span></div>`).join('')}</div><p class="small muted">${t('report.tax_hint')}</p></div>` : ''}`;
}
