// Savings goals and loans.

function itemAllTime(id) { let sum = 0; for (const k in S.actuals) { const v = S.actuals[k][id]; if (v) sum += v; } return sum; }

// Progress of a savings goal; when linked to a budget item, actual deposits count towards it.
function goalCalc(g) {
  const linked = g.item ? allItems().find(x => x.it.id === g.item) : null;
  const saved = (g.start || 0) + (linked ? itemAllTime(g.item) : 0);
  const target = g.target || 0, rest = Math.max(0, target - saved);
  const pct = target ? Math.min(100, saved / target * 100) : 0;
  const dl = ymIdx(g.deadline), left = dl != null ? dl - nowIdx() + 1 : null;
  const c = { saved, rest, pct, need: null, left, linked, status: 'open', short: false };
  if (rest <= 0 && target) c.status = 'reached';
  else if (left != null && left > 0) {
    c.need = rest / left; c.status = 'running';
    if (linked) { const b = bud(linked.it); c.short = b < c.need - 0.5; c.shortBy = c.need - b; }
  } else if (left != null) c.status = 'overdue';
  return c;
}
function goalText(c) {
  if (c.status === 'reached') return t('goals.reached');
  if (c.status === 'overdue') return t('goals.overdue', { rest: eur0.format(c.rest) });
  if (c.status === 'open') return t('goals.rest', { rest: eur0.format(c.rest) });
  let s = t('goals.need_per_month', { rest: eur0.format(c.rest), need: eur0.format(c.need), n: c.left, months: c.left });
  if (c.linked) s += '. ' + (c.short ? t('goals.budget_short', { amount: eur0.format(c.shortBy) }) : t('goals.on_track'));
  return s;
}

// Annuity loan: interest is charged monthly, the rest of the payment repays the loan.
function debtCalc(d) {
  const r = (d.rate || 0) / 100 / 12, pay = d.payment || 0;
  let bal = d.balance || 0;
  const start = ymIdx(d.since) ?? nowIdx(), elapsed = Math.max(0, nowIdx() - start);
  for (let i = 0; i < elapsed && bal > 0; i++) bal = Math.max(0, bal * (1 + r) - pay);
  const now = bal;
  if (bal > 0 && pay <= bal * r) return { now, months: null, interest: null, status: pay ? 'growing' : 'no_payment' };
  let months = 0, interest = 0;
  while (bal > 0.005 && months < 1200) { const i = bal * r; interest += i; bal = bal + i - pay; months++; }
  if (now <= 0) return { now: 0, months: 0, interest: 0, status: 'paid' };
  return { now, months, interest, end: nowIdx() + months - 1, status: 'ok' };
}
function debtText(c) {
  if (c.status !== 'ok') return t('goals.debt_' + c.status);
  let s = t('goals.debt_free_months', { date: ymFromIdx(c.end), n: c.months });
  if (c.interest > 0.5) s += '. ' + t('goals.interest_left', { amount: eur0.format(c.interest) });
  return s;
}
// Remaining balance of a loan at a given month index (used by the wealth overview).
function debtAt(d, idx) {
  const r = (d.rate || 0) / 100 / 12, s0 = ymIdx(d.since);
  let bal = d.balance || 0;
  if (s0 == null || idx < s0) return null;
  for (let i = 0; i < idx - s0 && bal > 0; i++) bal = Math.max(0, bal * (1 + r) - (d.payment || 0));
  return bal;
}

function vGoals() {
  const itemOpts = sel => `<option value="">${t('goals.not_linked')}</option>` + S.groups.filter(g => g.type !== 'income').map(g => `<optgroup label="${esc(g.name)}">${g.items.map(it => `<option value="${it.id}" ${it.id === sel ? 'selected' : ''}>${esc(it.name)}</option>`).join('')}</optgroup>`).join('');
  const inp = (act, id, v, extra = '') => `<input type="text" inputmode="decimal" class="num" style="max-width:120px" data-act="${act}" data-id="${id}" data-key="${act}-${id}" value="${v ? fmtIn(v) : ''}" placeholder="${placeholder0()}" ${extra}>`;
  const goals = S.goals.map(g => {
    const c = goalCalc(g);
    return `<div class="card"><div class="ghead"><input type="color" value="${g.color || '#2B7A57'}" data-act="goal" data-f="color" data-id="${g.id}" aria-label="${t('common.colour')}"><input type="text" class="gname" value="${esc(g.name)}" data-act="goal" data-f="name" data-id="${g.id}" data-key="gl-n-${g.id}"><button class="x" data-click="delGoal" data-id="${g.id}" title="${t('common.delete')}">✕</button></div>
    <div class="bar" style="height:12px"><i style="width:${c.pct}%;background:${g.color || 'var(--accent)'}"></i></div>
    <div class="row small" style="display:flex;justify-content:space-between;margin:6px 0 12px"><span>${t('goals.saved_of', { saved: `<b>${eur.format(c.saved)}</b>`, target: eur.format(g.target || 0) })}</span><span class="muted">${c.pct.toFixed(0)}%</span></div>
    <p class="small" style="margin:0 0 12px">${goalText(c)}</p>
    <table><tbody>
      <tr><td class="small muted">${t('goals.target')}</td><td class="num">${inp('goal', g.id, g.target, 'data-f="target"')}</td></tr>
      <tr><td class="small muted">${t('goals.start')}</td><td class="num">${inp('goal', g.id, g.start, 'data-f="start"')}</td></tr>
      <tr><td class="small muted">${t('goals.deadline')}</td><td class="num"><input type="month" value="${g.deadline || ''}" data-act="goal" data-f="deadline" data-id="${g.id}" style="max-width:170px"></td></tr>
      <tr><td class="small muted">${t('goals.linked_item')}<br><span class="small">${t('goals.linked_hint')}</span></td><td class="num"><select data-act="goal" data-f="item" data-id="${g.id}" style="max-width:220px">${itemOpts(g.item)}</select></td></tr>
    </tbody></table></div>`;
  }).join('');
  const debts = S.debts.map(d => {
    const c = debtCalc(d);
    return `<div class="card"><div class="ghead"><input type="text" class="gname" value="${esc(d.name)}" data-act="debt" data-f="name" data-id="${d.id}" data-key="db-n-${d.id}"><button class="x" data-click="delDebt" data-id="${d.id}" title="${t('common.delete')}">✕</button></div>
    <div class="summary" style="margin:4px 0 12px"><div>${t('goals.balance_now')}<b>${eur.format(c.now)}</b></div>${c.months ? `<div>${t('goals.debt_free')}<b>${ymFromIdx(c.end)}</b></div><div>${t('goals.interest_to_pay')}<b>${eur0.format(c.interest)}</b></div>` : ''}</div>
    <p class="small ${c.months == null ? 'neg' : ''}" style="margin:0 0 12px">${debtText(c)}</p>
    <table><tbody>
      <tr><td class="small muted">${t('goals.balance_at')}</td><td class="num">${inp('debt', d.id, d.balance, 'data-f="balance"')}</td></tr>
      <tr><td class="small muted">${t('goals.reference_date')}</td><td class="num"><input type="month" value="${d.since || ''}" data-act="debt" data-f="since" data-id="${d.id}" style="max-width:170px"></td></tr>
      <tr><td class="small muted">${t('goals.rate')}</td><td class="num">${inp('debt', d.id, d.rate, 'data-f="rate"')}</td></tr>
      <tr><td class="small muted">${t('goals.payment')}</td><td class="num">${inp('debt', d.id, d.payment, 'data-f="payment"')}</td></tr>
    </tbody></table></div>`;
  }).join('');
  return `<h2>${t('goals.savings_goals')}</h2><div class="groups">${goals || `<div class="card empty">${t('goals.none')}</div>`}</div>
  <button class="btn primary mt noprint" data-click="addGoal">${t('goals.add_goal')}</button>
  <h2 style="margin-top:32px">${t('goals.debts_title')}</h2><div class="groups">${debts || `<div class="card empty">${t('goals.no_debts')}</div>`}</div>
  <button class="btn primary mt noprint" data-click="addDebt">${t('goals.add_debt')}</button>
  <p class="small muted mt">${t('goals.annuity_note')}</p>`;
}
