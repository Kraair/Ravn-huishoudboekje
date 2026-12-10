// Monthly actuals, the budget editor and the year overview.

function vMonth() {
  const months = [month], T = totals(months, 'a'), B = totals(months, 'b');
  const left = T.income - T.expense - T.saving;
  let h = `<div class="toolbar">${monthChips()}<span style="flex:1"></span><button class="btn" data-click="fillMonth">${t('month.fill')}</button><button class="btn danger" data-click="clearMonth">${t('month.clear')}</button></div>`;
  h += `<div class="card" style="margin-bottom:16px"><div class="summary">
    <div>${t('common.income')}<b>${eur.format(T.income)}</b></div><div>${t('common.expenses')}<b>${eur.format(T.expense)}</b></div><div>${t('common.saved')}<b>${eur.format(T.saving)}</b></div>
    <div>${t('common.left')}<b class="${left < 0 ? 'neg' : 'pos'}">${eur.format(left)}</b></div>
    <div class="muted">${t('month.budget_left')}<b class="muted">${eur.format(B.income - B.expense - B.saving)}</b></div></div></div>`;
  h += `<div class="groups">` + S.groups.map(g => {
    const a = groupSum(g, months, 'a'), b = groupSum(g, months, 'b'), lowerIsBetter = g.type === 'expense';
    return `<div class="card"><div class="ghead"><span class="dot" style="background:${g.color}"></span><h3>${esc(g.name)}</h3><span class="badge">${t('type.' + g.type)}</span></div>
    <table><thead><tr><th>${t('common.item')}</th><th class="num">${t('common.budgeted')}</th><th class="num">${t('common.actual')}</th><th class="num">${t('common.difference')}</th></tr></thead><tbody>
    ${g.items.map(it => {
      const av = act(it.id, month), bv = bud(it), d = (av ?? 0) - bv, good = lowerIsBetter ? d <= 0 : d >= 0;
      const pot = it.pot && g.type === 'expense' ? potBalance(it, mk(month)) : null;
      return `<tr><td>${esc(it.name)}${pot != null ? `<div class="small ${pot < 0 ? 'neg' : 'muted'}">${t('month.pot', { amount: eur.format(pot) })}</div>` : ''}</td><td class="num muted">${eur.format(bv)}</td><td class="num"><input type="text" inputmode="decimal" class="num ${av != null ? 'filled' : ''}" data-act="actual" data-i="${it.id}" data-key="a-${it.id}" value="${av != null ? fmtIn(av) : ''}" placeholder="${fmtIn(bv)}"></td><td class="num ${av == null ? 'muted' : good ? 'pos' : 'neg'}">${av == null ? '–' : (d > 0 ? '+' : '') + eur.format(d)}</td></tr>`;
    }).join('')}
    <tr class="tot"><td>${t('common.total')}</td><td class="num">${eur.format(b)}</td><td class="num">${eur.format(a)}</td><td class="num ${(lowerIsBetter ? a - b <= 0 : a - b >= 0) ? 'pos' : 'neg'}">${(a - b > 0 ? '+' : '') + eur.format(a - b)}</td></tr></tbody></table></div>`;
  }).join('') + `</div>`;
  return h;
}

function vBudget() {
  const B = totals([0], 'b'), free = B.income - B.expense - B.saving;
  let h = `<div class="card" style="margin-bottom:16px"><div class="summary">
    <div>${t('budget.income_pm')}<b>${eur.format(B.income)}</b></div><div>${t('budget.expenses_pm')}<b>${eur.format(B.expense)}</b></div><div>${t('budget.savings_pm')}<b>${eur.format(B.saving)}</b></div>
    <div>${t('budget.free_pm')}<b class="${free < 0 ? 'neg' : 'pos'}">${eur.format(free)}</b></div></div>
    <p class="small muted" style="margin:10px 0 0">${t('budget.intro')}</p></div>`;
  h += `<div class="groups wide">` + S.groups.map(g => {
    const total = groupSum(g, [0], 'b');
    return `<div class="card"><div class="ghead"><input type="color" value="${g.color}" data-act="gcolor" data-g="${g.id}" title="${t('common.colour')}" aria-label="${t('common.colour')}"><input type="text" class="gname" value="${esc(g.name)}" data-act="gname" data-g="${g.id}" data-key="gn-${g.id}"><span class="badge">${t('type.' + g.type)}</span><button class="x" data-click="delGroup" data-g="${g.id}" title="${t('budget.delete_category')}">✕</button></div>
    <table><thead><tr><th>${t('common.item')}</th><th class="num">${t('common.amount')}</th><th>${t('budget.per')}</th><th class="num" title="${t('budget.day_title')}">${t('budget.day')}</th>${g.type === 'expense' ? `<th title="${t('budget.pot_title')}">${t('budget.pot')}</th>` : ''}<th class="num">${t('common.per_month')}</th><th class="num">${t('common.per_year')}</th><th></th></tr></thead><tbody>
    ${g.items.map(it => `<tr><td><input type="text" value="${esc(it.name)}" data-act="iname" data-g="${g.id}" data-i="${it.id}" data-key="in-${it.id}"></td>
      <td class="num"><input type="text" inputmode="decimal" class="num" style="max-width:100px" value="${it.amount ? fmtIn(it.amount) : ''}" placeholder="${placeholder0()}" data-act="iamt" data-g="${g.id}" data-i="${it.id}" data-key="ia-${it.id}"></td>
      <td><select data-act="ifreq" data-g="${g.id}" data-i="${it.id}" data-key="if-${it.id}">${Object.keys(FREQ).map(f => `<option value="${f}" ${f === it.freq ? 'selected' : ''}>${t('freq.' + f)}</option>`).join('')}</select></td>
      <td class="num"><input type="text" inputmode="numeric" class="num" style="max-width:46px" value="${it.day || ''}" placeholder="–" data-act="iday" data-g="${g.id}" data-i="${it.id}" data-key="id-${it.id}"></td>
      ${g.type === 'expense' ? `<td style="text-align:center"><input type="checkbox" data-act="ipot" data-g="${g.id}" data-i="${it.id}" ${it.pot ? 'checked' : ''} title="${t('budget.pot')}"></td>` : ''}
      <td class="num">${eur.format(bud(it))}</td><td class="num muted">${eur0.format(bud(it) * 12)}</td>
      <td><button class="x" data-click="delItem" data-g="${g.id}" data-i="${it.id}" title="${t('common.delete')}">✕</button></td></tr>`).join('')}
    <tr class="tot"><td>${t('common.total')}</td><td></td><td></td><td></td>${g.type === 'expense' ? '<td></td>' : ''}<td class="num">${eur.format(total)}</td><td class="num">${eur0.format(total * 12)}</td><td></td></tr></tbody></table>
    <button class="btn sm mt noprint" data-click="addItem" data-g="${g.id}">${t('budget.add_item')}</button></div>`;
  }).join('') + `</div>`;
  h += `<div class="card mt noprint" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>${t('budget.new_category')}</b><input type="text" id="ng" placeholder="${t('budget.new_category_placeholder')}" style="max-width:240px;border-color:var(--line)"><select id="nt" style="max-width:150px;border-color:var(--line)">${['expense', 'income', 'saving'].map(x => `<option value="${x}">${t('type.' + x)}</option>`).join('')}</select><button class="btn primary" data-click="addGroup">${t('common.add')}</button></div>`;
  return h;
}

function vYear() {
  const ms = range(12);
  let rows = '';
  for (const g of S.groups) {
    rows += `<tr class="grp"><td>${esc(g.name)}</td>${ms.map(m => `<td class="num">${monthHas(m) ? eur0.format(groupSum(g, [m], 'a')) : ''}</td>`).join('')}<td class="num">${eur0.format(groupSum(g, ms, 'a'))}</td><td class="num">${eur0.format(groupSum(g, ms, 'b'))}</td></tr>`;
    for (const it of g.items) {
      const a = itemSum(it, ms, 'a'), b = bud(it) * 12;
      rows += `<tr><td>${esc(it.name)}</td>${ms.map(m => { const v = act(it.id, m); return `<td class="num">${v != null ? eur0.format(v) : '<span class="muted">·</span>'}</td>`; }).join('')}<td class="num"><b>${eur0.format(a)}</b></td><td class="num muted">${eur0.format(b)}</td></tr>`;
    }
  }
  const totalRow = (label, fn) => `<tr class="tot"><td>${label}</td>${ms.map(m => `<td class="num">${monthHas(m) ? eur0.format(fn([m], 'a')) : ''}</td>`).join('')}<td class="num">${eur0.format(fn(ms, 'a'))}</td><td class="num">${eur0.format(fn(ms, 'b'))}</td></tr>`;
  const leftOf = (m, mode) => { const x = totals(m, mode); return x.income - x.expense - x.saving; };
  return `<div class="toolbar"><span class="muted small">${t('year.intro')}</span><span style="flex:1"></span><button class="btn primary" data-click="nav" data-v="report">${t('year.report')}</button><button class="btn" data-click="exportCsv">${t('year.export_csv')}</button></div>
  <div class="card scroll"><table class="yt"><thead><tr><th>${t('common.item')}</th>${MONTHS.map(m => `<th class="num">${m}</th>`).join('')}<th class="num">${t('common.total')}</th><th class="num">${t('common.budgeted')}</th></tr></thead><tbody>${rows}
  ${totalRow(t('common.income'), (m, mo) => totals(m, mo).income)}${totalRow(t('common.expenses'), (m, mo) => totals(m, mo).expense)}${totalRow(t('common.savings'), (m, mo) => totals(m, mo).saving)}${totalRow(t('common.left'), leftOf)}</tbody></table></div>`;
}

// Year overview as CSV (semicolon-separated, as Excel expects in Dutch locales).
function exportYearCsv() {
  const ms = range(12);
  const lines = [[t('common.category'), t('common.item'), ...MONTHS, t('common.total'), t('year.budget_year')]];
  for (const g of S.groups) for (const it of g.items) lines.push([g.name, it.name, ...ms.map(m => { const v = act(it.id, m); return v != null ? fmtIn(v) : ''; }), fmtIn(itemSum(it, ms, 'a')), fmtIn(bud(it) * 12)]);
  download(`${t('year.csv_name')}-${S.year}.csv`, '﻿' + lines.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n'), 'text/csv');
}
