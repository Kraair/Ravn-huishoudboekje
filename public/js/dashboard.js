// Dashboard: summary cards, income line, spending bars, transactions and the accounts panel.

const AV_COLORS = ['#FFE3D3', '#E4E0FF', '#D9F3E4', '#FDE0E3', '#DDEEFF', '#F6F0C8', '#E9E9EE'];
function avColor(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AV_COLORS[h % AV_COLORS.length]; }
const initials = n => String(n || '?').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';

// Smooth curve through points (Catmull-Rom converted to cubic Béziers).
function smoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return d;
}

function vDashboard() {
  const months = period === 'month' ? [month] : range(12);
  const filledMonths = months.filter(monthHas);
  const useActual = filledMonths.length > 0, mode = useActual ? 'a' : 'b', calcMonths = useActual ? filledMonths : months;
  const T = totals(calcMonths, mode), B = totals(calcMonths, 'b');
  const balance = T.income - T.expense - T.saving, budgetBalance = B.income - B.expense - B.saving;
  const periodLabel = period === 'month' ? MONTHS_FULL[month] : t('dashboard.whole_year_lc', { year: S.year });
  const vsBudget = (a, b, lowerIsBetter) => {
    if (!useActual) return `<span class="tag">${t('dashboard.budget_tag')}</span>`;
    const d = a - b;
    if (Math.abs(d) < 1) return `<span class="tag">${t('dashboard.as_budgeted')}</span>`;
    const good = lowerIsBetter ? d < 0 : d > 0;
    return `<span class="tag ${good ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${eur0.format(Math.abs(d))}</span> ${t('dashboard.vs_budget')}`;
  };
  const series = range(12).map(m => { const has = monthHas(m), x = totals([m], has ? 'a' : 'b'); return { m, has, inc: x.income, out: x.expense + x.saving }; });
  const filled = range(12).filter(monthHas);
  const cur = period === 'month' ? month : (filled.length ? filled[filled.length - 1] : new Date().getMonth());

  // Income: smooth line over the year with a label at the selected month.
  const W = 320, H = 96, maxI = Math.max(1, ...series.map(x => x.inc)), minI = Math.min(...series.map(x => x.inc)), spanI = Math.max(maxI - minI, maxI * 0.25);
  const pts = series.map((x, i) => [8 + i * (W - 16) / 11, H - 14 - ((x.inc - (maxI - spanI)) / spanI) * (H - 50)]);
  const cp = pts[cur];
  const incomeSvg = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none" style="overflow:visible"><defs><linearGradient id="lg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="0"><stop offset="0" stop-color="var(--violet)" stop-opacity=".15"/><stop offset="1" stop-color="var(--violet)"/></linearGradient></defs>
    <path d="${smoothPath(pts)}" fill="none" stroke="url(#lg)" stroke-width="3" stroke-linecap="round"/>
    <g transform="translate(${Math.min(Math.max(cp[0], 40), W - 40)},${cp[1] - 14})"><rect x="-38" y="-26" width="76" height="26" rx="13" fill="var(--ink)"/><text x="0" y="-8.5" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--card)">${eur0.format(series[cur].inc)}</text></g>
    <circle cx="${cp[0]}" cy="${cp[1]}" r="6" fill="var(--card)" stroke="var(--ink)" stroke-width="3"/></svg>`;
  const prevInc = cur > 0 ? series[cur - 1].inc : 0, growth = prevInc ? (series[cur].inc - prevInc) / prevInc * 100 : null;

  // Spending: six hatched bars, the selected month highlighted.
  const start = Math.max(0, Math.min(cur - 5, 6)), six = range(6).map(i => start + i);
  const maxOut = Math.max(1, ...six.map(m => series[m].out));
  const bw = 34, gap = (300 - 6 * bw) / 5, BH = 150;
  const bars = six.map((m, j) => {
    const x = j * (bw + gap), h = Math.max(bw, (series[m].out / maxOut) * (BH - 46)), y = BH - h, on = m === cur;
    return `<rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="${bw / 2}" fill="${on ? 'var(--violet)' : 'url(#hatch)'}" ${on ? '' : 'stroke="var(--line)"'}><title>${MONTHS_FULL[m]}: ${eur.format(series[m].out)}</title></rect>
      ${on ? `<g transform="translate(${x + bw / 2},${y - 12})"><rect x="-36" y="-26" width="72" height="26" rx="13" fill="var(--ink)"/><text x="0" y="-8.5" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--card)">${eur0.format(series[m].out)}</text><circle cy="6" r="5" fill="var(--card)" stroke="var(--ink)" stroke-width="2.5"/></g>` : ''}
      <text x="${x + bw / 2}" y="${BH + 20}" text-anchor="middle" font-size="12.5" font-weight="${on ? 700 : 500}" fill="${on ? 'var(--ink)' : 'var(--muted)'}">${cap(MONTHS[m])}</text>`;
  }).join('');
  const spendSvg = `<svg viewBox="0 -40 300 ${BH + 66}" width="100%" style="overflow:visible"><defs><pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="var(--card)"/><line x1="0" y1="0" x2="0" y2="7" stroke="var(--muted)" stroke-width="2.2"/></pattern></defs>
    ${[0, 1, 2, 3].map(k => `<line x1="0" x2="300" y1="${BH - k * (BH - 46) / 3}" y2="${BH - k * (BH - 46) / 3}" stroke="var(--line)"/>`).join('')}${bars}</svg>`;

  // Transactions for the period, or the biggest budget items when nothing was imported.
  const txs = S.tx.filter(x => (period === 'year' ? x.d.startsWith(S.year + '-') : x.d.startsWith(mk(month)))).sort((a, b) => (a.d < b.d ? 1 : -1)).slice(0, 5);
  let txHtml;
  if (txs.length) {
    txHtml = txs.map(x => `<div class="tx"><span class="av" style="background:${avColor(x.n)}">${esc(initials(x.n))}</span><div style="min-width:0"><div class="nm">${esc(x.n)}</div><div class="dt">${fmtDateShort(x.d)}</div></div><span class="amt ${x.a > 0 ? 'pos' : ''}">${x.a > 0 ? '+' : '−'}${eur.format(Math.abs(x.a))}</span></div>`).join('');
  } else {
    const items = allItems(['expense']).map(({ it, g }) => ({ it, g, v: itemSum(it, calcMonths, mode) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 5);
    txHtml = items.length
      ? items.map(x => `<div class="tx"><span class="av" style="background:${avColor(x.it.name)}">${esc(initials(x.it.name))}</span><div style="min-width:0"><div class="nm">${esc(x.it.name)}</div><div class="dt">${esc(x.g.name)}</div></div><span class="amt">${eur.format(x.v)}</span></div>`).join('')
      : `<p class="empty">${t('common.nothing_yet')}</p>`;
  }

  // Spending per category.
  const cats = S.groups.filter(g => g.type !== 'income').map(g => ({ g, a: groupSum(g, calcMonths, mode), b: groupSum(g, calcMonths, 'b') })).filter(x => x.a || x.b).sort((x, y) => y.a - x.a);
  const maxCat = Math.max(1, ...cats.map(x => Math.max(x.a, x.b)));
  const catHtml = cats.map(x => {
    const over = useActual && x.g.type === 'expense' && x.a > x.b * 1.02 + 1;
    return `<div class="catrow"><span style="font-weight:600;font-size:14px"><span class="swatch" style="background:${x.g.color}"></span>${esc(x.g.name)}</span><div class="bar"><i style="width:${x.a / maxCat * 100}%;background:${over ? 'var(--neg)' : 'var(--violet)'}"></i></div><span class="amt ${over ? 'neg' : ''}">${eur0.format(x.a)}${useActual ? ` <span class="muted" style="font-weight:500">/ ${eur0.format(x.b)}</span>` : ''}</span></div>`;
  }).join('');

  // Things that need attention.
  const alerts = [];
  for (const c of S.contracts) { const st = contractStatus(c); if (st.lvl === 2) alerts.push(`<b>${esc(c.name)}</b>: ${contractText(st)}`); }
  for (const { it } of allItems(['expense'])) { if (!it.pot) continue; const pb = potBalance(it, mk(period === 'month' ? month : 11)); if (pb < -0.5) alerts.push(t('dashboard.alert_pot', { name: esc(it.name), amount: eur0.format(Math.abs(pb)) })); }
  for (const g of S.goals) { const c = goalCalc(g); if (c.short) alerts.push(`<b>${esc(g.name)}</b>: ${t('dashboard.alert_goal', { amount: eur0.format(c.need || 0) })}`); }

  // Dark side panel: accounts as cards, people, alerts.
  const others = BOOKS.filter(b => b.id !== CUR);
  const cb = curBook();
  const panel = `<aside class="panel">
    <div class="panel-head"><div><h2>${t('nav.accounts')}</h2><div class="muted small">${t('dashboard.n_accounts', { n: BOOKS.length })}</div></div><button class="round" data-click="nav" data-v="accounts" aria-label="${t('dashboard.add_account')}" title="${t('dashboard.add_account')}">${icon('plus', 22, 2.2)}</button></div>
    <div class="bstack">${others.length ? '<div class="ghostcard"></div>' : ''}<div class="bcard"><div class="who">${esc(ownerName(cb.owner || 'joint'))}</div><div class="amt">${eur.format(balance)}</div><div class="nm">${esc(cb.name)}</div><div class="foot"><span>${t(balance >= 0 ? 'dashboard.left_in' : 'dashboard.short_in', { period: periodLabel })}</span><span>${t(useActual ? 'dashboard.actual' : 'dashboard.budget_tag')}</span></div></div></div>
    <div class="pair"><button class="pill" data-click="nav" data-v="import">${icon('in', 18, 2)}${t('dashboard.import')}</button><button class="pill" data-click="nav" data-v="month">${icon('edit', 18, 2)}${t('dashboard.enter')}</button></div>
    ${others.length ? `<div class="minibooks">${others.map(b => `<button class="minibook" data-click="openBook" data-b="${b.id}">${esc(b.name)}<span>${esc(ownerName(b.owner))}</span></button>`).join('')}</div>` : ''}
    <div class="panel-head"><div><h2>${t('dashboard.people')}</h2><div class="muted small">${t('dashboard.n_people', { n: PEOPLE.length })}</div></div><button class="round" data-click="nav" data-v="accounts" aria-label="${t('dashboard.add_person')}" title="${t('dashboard.add_person')}">${icon('plus', 22, 2.2)}</button></div>
    ${PEOPLE.length ? `<div class="people">${PEOPLE.map(p => `<div class="person"><span class="av" style="background:${avColor(p.name)}">${esc(initials(p.name))}</span>${esc(p.name)}</div>`).join('')}</div>` : `<p class="muted small" style="margin:0">${t('dashboard.no_people')}</p>`}
    ${alerts.length ? `<div><h2 style="margin-bottom:12px">${t('dashboard.attention')}</h2><div class="alerts">${alerts.map(x => `<div><span class="dotl"></span>${x}</div>`).join('')}</div></div>` : ''}
  </aside>`;

  return `${useActual ? '' : `<div class="notice">${t('dashboard.no_actuals', { period: periodLabel })}</div>`}
  <div class="dash"><div class="dash-main">
    <div class="stats">
      <div class="stat dark"><div class="ico">${icon('wallet', 24, 2)}</div><div class="lbl">${t(balance >= 0 ? 'dashboard.left_in' : 'dashboard.short_in', { period: periodLabel })}</div><div class="val">${eur.format(balance)}</div><div class="meta">${useActual ? t('dashboard.budgeted', { amount: eur0.format(budgetBalance) }) : t('dashboard.per_budget')}</div></div>
      <div class="stat"><div class="ico">${icon('out', 24, 2)}</div><div class="lbl">${t('common.expenses')}</div><div class="val">${eur.format(T.expense)}</div><div class="meta">${vsBudget(T.expense, B.expense, true)}</div></div>
      <div class="stat"><div class="ico">${icon('piggy', 24, 1.8)}</div><div class="lbl">${t('common.saved')}</div><div class="val">${eur.format(T.saving)}</div><div class="meta">${t('dashboard.pct_of_income', { pct: T.income ? Math.round(T.saving / T.income * 100) : 0 })}</div></div>
    </div>
    <div class="dash-row">
      <div class="dash-col">
        <div class="card"><div class="cardhead"><h2>${t('common.income')}</h2><span class="hint">${S.year}</span></div>
          <div style="display:flex;align-items:flex-end;gap:12px"><div style="flex:none"><div class="bigamt">${eur.format(T.income)}</div>${growth != null && period === 'month' ? `<div class="growth ${growth < 0 ? 'down' : ''}"><i>${growth < 0 ? '↘' : '↗'}</i>${t('dashboard.vs_last_month', { pct: (growth >= 0 ? '+' : '') + growth.toFixed(0) })}</div>` : `<div class="growth"><span class="muted">${periodLabel}</span></div>`}</div><div style="flex:1;min-width:120px">${incomeSvg}</div></div></div>
        <div class="card"><div class="cardhead"><h2>${t('common.expenses')}</h2><span class="hint">${t('dashboard.month_range', { from: MONTHS[six[0]], to: MONTHS[six[5]] })}</span></div>${spendSvg}</div>
      </div>
      <div class="card"><div class="cardhead"><h2>${t(txs.length ? 'dashboard.transactions' : 'dashboard.biggest_expenses')}</h2><a href="#" class="hint" data-click="nav" data-v="${txs.length ? 'import' : 'budget'}">${t('common.view_all')}</a></div><div class="txlist">${txHtml}</div></div>
    </div>
    <div class="card"><div class="cardhead"><h2>${t('dashboard.where_money_goes')}</h2><span class="hint">${t(useActual ? 'dashboard.actual_vs_budget' : 'dashboard.budget_tag')}</span></div>${catHtml || `<p class="empty">${t('dashboard.no_expenses')}</p>`}</div>
    ${S.goals.length || S.debts.length ? `<div class="dash-row">
      <div class="card"><div class="cardhead"><h2>${t('goals.savings_goals')}</h2><a href="#" class="hint" data-click="nav" data-v="goals">${t('common.view')}</a></div>${S.goals.length ? S.goals.map(g => { const c = goalCalc(g); return `<div class="goal"><div class="goal-row"><b>${esc(g.name)}</b><span><b>${eur0.format(c.saved)}</b> <span class="muted">${t('common.of_amount', { amount: eur0.format(g.target || 0) })}</span></span></div><div class="bar"><i style="width:${c.pct}%;background:var(--violet)"></i></div></div>`; }).join('') : `<p class="empty">${t('goals.none_short')}</p>`}</div>
      <div class="card"><div class="cardhead"><h2>${t('goals.loans')}</h2><a href="#" class="hint" data-click="nav" data-v="goals">${t('common.view')}</a></div>${S.debts.length ? S.debts.map(d => { const c = debtCalc(d); return `<div class="goal"><div class="goal-row"><b>${esc(d.name)}</b><b>${eur0.format(c.now)}</b></div><p class="small muted">${c.months ? t('goals.debt_free_in', { date: ymFromIdx(c.end) }) : debtText(c)}</p></div>`; }).join('') : `<p class="empty">${t('goals.no_loans')}</p>`}</div>
    </div>` : ''}
  </div>${panel}</div>`;
}
