// Bank statement import (CSV/TXT), automatic categorisation, splitting and recurring-payment detection.

let IMP = null;                              // import in progress
let TXF = { q: '', item: '', month: '' };    // filters for the imported-transactions list
let REC = {};                                // user choices per recurring-payment suggestion

// Well-known Dutch merchants and organisations → template item keys (first matching item wins).
const MERCHANT_HINTS = [
  [/albert heijn|\bah to go|jumbo|lidl|aldi|\bplus\b|\bdirk\b|\bcoop\b|\bspar\b|hoogvliet|vomar|picnic|ekoplaza|\bdeen\b|poiesz|nettorama|crisp/, ['groceries']],
  [/\bshell\b|\bbp\b|esso|tango|tinq|totalenergies|texaco|\bgulf\b|argos|fastned|allego|shell recharge|ionity/, ['fuel']],
  [/vattenfall|eneco|essent|greenchoice|budget energie|vandebron|energiedirect|oxxio|engie|frank energie|tibber|pure energie|energiek/, ['energy', 'electricity', 'gas']],
  [/waterschap|hoogheemraadschap|noorderzijlvest|wetterskip|\bbsgw\b|\bgbln\b|\bsvhw\b|zuiveringsheffing/, ['water_board_tax']],
  [/vitens|evides|brabant water|\bpwn\b|waternet|dunea|oasen|\bwml\b|waterbedrijf|\bwmd\b|drinkwater/, ['water']],
  [/gemeente|gemeentelijke|\bbghu\b|\bbwb\b|sabewa|belastingsamenwerking|\bozb\b|afvalstoffenheffing/, ['municipal_tax']],
  [/zilveren kruis|\bcz\b|\bvgz\b|menzis|\bdsw\b|zorg en zekerheid|ditzo|anderzorg|zorgverzeker|stad holland|\bonvz\b/, ['health_insurance']],
  [/ziggo|\bkpn\b|delta fiber|caiway|glasvezel|\bodido\b/, ['internet']],
  [/vodafone|t-mobile|simyo|lebara|youfone|hollandsnieuwe|lycamobile|\bben\b|tele2|budget mobiel/, ['phone']],
  [/netflix|spotify|disney|videoland|\bhbo\b|youtube|amazon prime|viaplay|npo plus|apple\.com\/bill|storytel|audible/, ['streaming', 'subscriptions']],
  [/basic.?fit|sportcity|anytime fitness|fit for free|trainmore|sportschool|healthcity/, ['gym']],
  [/hypothe|obvion|florius|\bnn hypo|munt hypotheken|hypotrust/, ['housing_cost']],
  [/woningstichting|woonstichting|wooncorporatie|vesteda|woonbron|ymere|eigen haard|huurpenningen/, ['housing_cost']],
  [/motorrijtuigenbelasting|\bmrb\b/, ['road_tax']],
  [/centraal beheer|inshared|nationale.nederlanden|interpolis|\bfbto\b|\bohra\b|allianz|a\.s\.r|\bunive\b|anwb verzeker|aegon/, ['home_insurance', 'liability_insurance', 'car_insurance']],
  [/\bns\b|ns groep|ov-chip|translink|arriva|qbuzz|connexxion|\bhtm\b|\bret\b|\bgvb\b|ebs\b|keolis/, ['public_transport']],
  [/dierenarts|pets place|jumper|zooplus|discus|tom&co|dierenspeciaal|petsplace|medpets/, ['pets']],
  [/\bh&m\b|\bzara\b|primark|\bc&a\b|wehkamp|zalando|we fashion|uniqlo|bristol|scapino|van haren|ziengs|vinted|about you/, ['clothing']],
  [/kruidvat|\betos\b|trekpleister|douglas|rituals|kapper|barbier/, ['personal_care']],
  [/thuisbezorgd|uber.?eats|deliveroo|mcdonald|burger king|\bkfc\b|domino|new york pizza|starbucks|restaurant|brasserie|eetcafe|febo/, ['eating_out', 'going_out']],
  [/ikea|action\b|hema|blokker|praxis|gamma|karwei|hornbach|bol\.com|coolblue/, ['household_goods', 'home_maintenance']],
  [/salaris|\bloon\b|salary|\buwv\b|\bsvb\b|pensioenuitkering/, ['salary', 'partner_salary']],
  [/toeslag/, ['benefits']],
  [/spaarrekening|oranje spaar|spaarrek|naar sparen|doelspaar|savings/, ['buffer', 'savings_account', 'own_savings', 'holiday_fund']],
];

/* ---------- reading and parsing ---------- */
function readFileText(file) {
  return file.arrayBuffer().then(buf => {
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('windows-1252').decode(buf); }
    return text.replace(/^﻿/, '');
  });
}
function detectDelimiter(text) {
  const line = text.split(/\r?\n/).find(l => l.trim()) || '';
  const count = { ';': 0, ',': 0, '\t': 0 }; let quoted = false;
  for (const ch of line) { if (ch === '"') quoted = !quoted; else if (!quoted && ch in count) count[ch]++; }
  return Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
}
function parseCSV(text, delim) {
  const rows = []; let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(field); field = ''; if (row.some(c => c.trim() !== '')) rows.push(row); row = []; }
    else field += ch;
  }
  row.push(field); if (row.some(c => c.trim() !== '')) rows.push(row);
  return rows;
}
function parseAmount(s) {
  s = String(s || '').trim().replace(/[€\s]|EUR/g, ''); if (!s) return NaN;
  let neg = false; if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc > -1 && ld > -1) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc > -1) s = s.replace(',', '.');
  else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s); return isNaN(n) ? NaN : (neg ? -n : n);
}
function parseDate(s) {
  s = String(s || '').trim(); let m;
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/))) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/))) return `20${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

// Column headers as exported by Dutch banks (Dutch) and by English-language exports.
const COLUMN_PATTERNS = {
  date: [/^datum$/, /^date$/, /transactiedatum|boekdatum|boekingsdatum|^datum\b/, /date/],
  amount: [/^bedrag( \(eur\))?$/, /^amount$/, /bedrag|amount/],
  sign: [/af ?\/? ?bij|debet ?\/? ?credit|credit ?\/? ?debet|^d\/c$/],
  name: [/naam tegenpartij|counterparty name|tegenpartij naam/, /naam ?\/ ?omschrijving/, /^naam$|^name$|counterparty|tegenpartij|begunstigde/],
  desc: [/mededeling/, /omschrijving-?1|^omschrijving$|^description$/, /omschrijving|description|memo|kenmerk/],
  iban: [/tegenrekening|counterparty iban|iban tegenpartij|^counterparty$/],
};
const EXCLUDE = { date: /rente|interest|valuta/, amount: /saldo|balance/ };
function guessColumns(head) {
  const h = head.map(x => String(x).toLowerCase().trim()), used = new Set(), map = {};
  for (const k of Object.keys(COLUMN_PATTERNS)) {
    for (const re of COLUMN_PATTERNS[k]) {
      const i = h.findIndex((x, j) => !used.has(j) && re.test(x) && !(EXCLUDE[k] && EXCLUDE[k].test(x)));
      if (i > -1) { map[k] = i; used.add(i); break; }
    }
    if (map[k] == null) map[k] = -1;
  }
  return map;
}
// ABN AMRO TAB exports have no counterparty column: take the name from the description.
function nameFromDescription(desc) {
  let m = desc.match(/\/NAME\/([^/]+)/i); if (m) return m[1].trim();
  m = desc.match(/^(?:BEA|GEA)(?:, (?:Apple|Google|Garmin) Pay)?[, ]+\s*(.+?)(?:,PAS|\s{2,}|$)/i); if (m) return m[1].trim();
  m = desc.match(/Naam:\s*(.+?)(?:\s{2,}|Omschrijving:|$)/i);
  return m ? m[1].trim() : desc.slice(0, 40);
}
function detectBank(head) {
  const hl = head.join('|').toLowerCase();
  if (/naam tegenpartij/.test(hl) && /volgnr/.test(hl)) return 'Rabobank';
  if (/af bij/.test(hl) && /mededelingen/.test(hl)) return 'ING';
  if (/counterparty/.test(hl)) return t('import.bank_english');
  if (/tegenrekening/.test(hl)) return t('import.bank_dutch');
  return t('import.bank_by_columns');
}

async function startImport(file) {
  const text = await readFileText(file);
  const rows = parseCSV(text, detectDelimiter(text));
  if (rows.length < 1) return alert(t('import.empty_file'));
  const first = rows[0];
  const hasHeader = first.filter(c => /[a-z]/i.test(c) && isNaN(parseAmount(c)) && !parseDate(c)).length >= Math.ceil(first.length / 2);
  let head, data, map, bank = t('import.bank_unknown');
  if (hasHeader) { head = first; data = rows.slice(1); map = guessColumns(head); bank = detectBank(head); }
  else {
    head = first.map((_, i) => t('import.column_n', { n: i + 1 })); data = rows;
    if (first.length >= 8 && /^\d{8}$/.test(first[2].trim())) { map = { date: 2, amount: 6, sign: -1, name: -1, desc: 7, iban: -1 }; bank = 'ABN AMRO (TAB)'; }
    else {
      map = { date: -1, amount: -1, sign: -1, name: -1, desc: -1, iban: -1 };
      first.forEach((c, i) => {
        if (map.date < 0 && parseDate(c)) map.date = i;
        else if (map.amount < 0 && !isNaN(parseAmount(c)) && /[.,]\d{2}$/.test(c.trim())) map.amount = i;
        else if (map.desc < 0 && /[a-z]{3}/i.test(c)) map.desc = i;
      });
    }
  }
  IMP = { file: file.name, head, data, map, bank }; REC = {};
  buildRows(); view = 'import'; render();
}
function buildRows() {
  const { data, map } = IMP, seen = new Set(S.tx.map(x => x.h)), out = [];
  for (const r of data) {
    const d = parseDate(r[map.date]); let a = parseAmount(r[map.amount]);
    if (!d || isNaN(a)) continue;
    if (map.sign > -1 && /^(af|d|debet|debit)$/i.test(String(r[map.sign]).trim())) a = -Math.abs(a);
    const ds = map.desc > -1 ? String(r[map.desc]).replace(/\s+/g, ' ').trim() : '';
    let n = map.name > -1 ? String(r[map.name]).trim() : ''; if (!n) n = nameFromDescription(ds);
    const ib = map.iban > -1 ? String(r[map.iban]).trim() : '';
    const h = `${d}|${a.toFixed(2)}|${n.toLowerCase().slice(0, 40)}|${ds.toLowerCase().slice(0, 60)}`;
    const dup = seen.has(h);
    out.push({ d, a, n, ds, ib, h, dup, inc: !dup, item: suggest(n + ' ' + ds + ' ' + ib, a), manual: false });
  }
  IMP.rows = out.sort((x, y) => (x.d < y.d ? 1 : -1));
}
// Suggest a budget item: the user's own rules first (longest match wins), then well-known merchants.
function suggest(text, amount) {
  const lc = text.toLowerCase();
  for (const r of [...S.rules].sort((a, b) => b.m.length - a.m.length)) if (r.m && lc.includes(r.m) && allItems().some(x => x.it.id === r.item)) return r.item;
  const candidates = allItems(amount > 0 ? ['income'] : ['expense', 'saving']);
  for (const [re, keys] of MERCHANT_HINTS) if (re.test(lc)) for (const k of keys) { const c = candidates.find(x => x.it.key === k); if (c) return c.it.id; }
  return '';
}
const signedFor = (itemId, a) => { const x = allItems().find(y => y.it.id === itemId); return x && x.g.type === 'income' ? a : -a; };
// Add (sign 1) or remove (sign -1) a transaction's amounts from the actuals.
function allocTx(tx, sign) {
  if (tx.splits && tx.splits.length) { for (const x of tx.splits) if (x.item) addActual(tx.d.slice(0, 7), x.item, sign * signedFor(x.item, x.a)); }
  else if (tx.item) addActual(tx.d.slice(0, 7), tx.item, sign * signedFor(tx.item, tx.a));
}
function applyImport() {
  let n = 0; const remember = document.getElementById('impremember')?.checked !== false;
  for (const r of IMP.rows) {
    if (!r.inc || !r.item) continue;
    const tx = { id: uid(), h: r.h, d: r.d, a: r.a, n: r.n, ds: r.ds.slice(0, 140), item: r.item };
    if (r.splits) tx.splits = r.splits;
    allocTx(tx, 1); S.tx.push(tx); n++;
    if (remember && r.manual && !r.splits) {
      const m = r.n.toLowerCase().replace(/\s+\d[\d\s]*$/, '').trim();
      if (m.length >= 3) { const ex = S.rules.find(x => x.m === m); if (ex) ex.item = r.item; else S.rules.push({ id: uid(), m, item: r.item }); }
    }
  }
  const skipped = IMP.rows.filter(r => r.inc && !r.item).length;
  IMP = null; commit();
  alert(t('import.done', { n }) + (skipped ? ' ' + t('import.skipped', { n: skipped }) : ''));
}
const txMatch = x => (!TXF.q || (x.n + ' ' + (x.ds || '')).toLowerCase().includes(TXF.q.toLowerCase()))
  && (!TXF.item || (TXF.item === '__none' ? !x.item && !x.splits : (x.item === TXF.item || (x.splits || []).some(s => s.item === TXF.item))))
  && (!TXF.month || x.d.startsWith(TXF.month));

/* ---------- import view ---------- */
function vImport() {
  if (IMP) {
    const cols = ['date', 'amount', 'sign', 'name', 'desc', 'iban'];
    const R = IMP.rows, included = R.filter(r => r.inc), withItem = included.filter(r => r.item), dup = R.filter(r => r.dup).length;
    const shown = R.slice(0, 600);
    return `<div class="card"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:baseline"><h2>${esc(IMP.file)}</h2><span class="small muted">${esc(IMP.bank)}</span></div>
      <div style="display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">${cols.map(k => `<label class="small muted">${t('import.col_' + k)}<select data-act="impmap" data-f="${k}" style="border-color:var(--line)"><option value="-1">–</option>${IMP.head.map((h, i) => `<option value="${i}" ${IMP.map[k] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('')}</div>
      <p class="small muted" style="margin:10px 0 0">${t('import.columns_hint')} ${t('import.found', { n: R.length })}${dup ? t('import.found_dups', { n: dup }) : ''}.</p></div>
    ${recurCard(currentRecur(), true)}
    ${R.length ? `<div class="card mt"><div class="toolbar" style="margin-bottom:8px"><b>${t('import.categorised', { done: withItem.length, total: included.length })}</b><span class="small muted">${t('import.rows_without_item')}</span><span style="flex:1"></span>
      <label class="small"><input type="checkbox" id="impremember" checked> ${t('import.remember')}</label>
      <button class="btn" data-click="impCancel">${t('common.cancel')}</button><button class="btn primary" data-click="impApply">${t('import.process', { n: withItem.length })}</button></div>
      <table><thead><tr><th></th><th>${t('common.date')}</th><th>${t('import.counterparty')}</th><th class="num">${t('common.amount')}</th><th>${t('common.item')}</th></tr></thead><tbody>
      ${shown.map((r, i) => `<tr style="${r.inc ? '' : 'opacity:.45'}"><td><input type="checkbox" data-act="impinc" data-r="${i}" ${r.inc ? 'checked' : ''}></td><td class="small" style="white-space:nowrap">${fmtDate(r.d)}</td>
        <td><b>${esc(r.n)}</b>${r.dup ? ` <span class="badge">${t('import.already_imported')}</span>` : ''}<div class="small muted" style="max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.ds)}</div></td>
        <td class="num ${r.a < 0 ? '' : 'pos'}">${eur.format(r.a)}</td><td style="white-space:nowrap">${r.splits ? `<button class="btn sm" data-click="impSplit" data-r="${i}">${t('import.split_over', { n: r.splits.length })}</button>` : `${itemSelect(r.item, `data-act="improw" data-r="${i}" style="min-width:170px;max-width:220px;display:inline-block;${r.item ? '' : 'border-color:var(--line)'}"`)}<button class="linkbtn" data-click="impSplit" data-r="${i}" title="${t('import.split_title')}">${t('import.split')}</button>`}</td></tr>`).join('')}
      </tbody></table>${R.length > shown.length ? `<p class="small muted">${t('import.first_shown', { shown: shown.length, total: R.length, included: included.length })}</p>` : ''}</div>` : `<div class="card mt empty">${t('import.no_rows')}</div>`}`;
  }
  const F = S.tx.filter(txMatch).sort((a, b) => (a.d < b.d ? 1 : -1)), recent = F.slice(0, 300);
  const txMonths = [...new Set(S.tx.map(x => x.d.slice(0, 7)))].sort().reverse();
  const itemFilter = itemSelect(TXF.item, 'data-txf="item" class="field" style="max-width:220px"', t('import.all_items'))
    .replace('<optgroup', `<option value="__none" ${TXF.item === '__none' ? 'selected' : ''}>${t('import.without_item')}</option><optgroup`);
  return `<div class="grid two">
    <div class="card"><h2>${t('import.title')}</h2>
      <p class="small muted">${t('import.intro', { book: `<b>${esc(curBook().name)}</b>` })}</p>
      <label class="btn primary">${t('import.choose_file')}<input type="file" accept=".csv,.txt,.tab,text/csv,text/plain" data-act="impfile" hidden></label>
      <p class="small muted" style="margin-bottom:0">${t('import.privacy')}</p></div>
    <div class="card"><h2>${t('import.rules')}</h2><p class="small muted">${t('import.rules_intro')}</p>
      <div class="list">${S.rules.length ? S.rules.map(r => `<div><span>“${esc(r.m)}” → ${esc(itemName(r.item))}</span><button class="x" data-click="delRule" data-id="${r.id}" title="${t('common.delete')}">✕</button></div>`).join('') : `<div class="empty">${t('import.no_rules')}</div>`}</div>
      <div class="noprint" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><input type="text" id="rulem" placeholder="${t('import.rule_placeholder')}" style="max-width:200px;border-color:var(--line)">${itemSelect('', 'id="rulei" style="max-width:200px;border-color:var(--line)"')}<button class="btn" data-click="addRule">${t('import.add_rule')}</button></div></div>
  </div>
  ${recurCard(currentRecur(), false)}
  <div class="card mt"><h2>${t('import.imported')}</h2>${S.tx.length ? `
    <div class="toolbar noprint" style="margin-bottom:8px"><input type="text" data-txf="q" data-key="txf-q" data-keepcaret="1" value="${esc(TXF.q)}" placeholder="${t('import.search')}" class="field" style="max-width:280px">
      ${itemFilter}
      <select data-txf="month" class="field" style="max-width:160px"><option value="">${t('import.all_months')}</option>${txMonths.map(m => `<option value="${m}" ${TXF.month === m ? 'selected' : ''}>${MONTHS_FULL[+m.slice(5) - 1]} ${m.slice(0, 4)}</option>`).join('')}</select>
      ${TXF.q || TXF.item || TXF.month ? `<button class="btn sm" data-click="txfClear">${t('import.clear_filters')}</button>` : ''}
      <span style="flex:1"></span><span class="small muted">${t('import.n_transactions', { n: F.length })}, ${eur.format(F.reduce((sum, x) => sum + x.a, 0))}</span></div>
    <table><thead><tr><th>${t('common.date')}</th><th>${t('import.counterparty')}</th><th class="num">${t('common.amount')}</th><th>${t('common.item')}</th><th></th></tr></thead><tbody>
    ${recent.map(x => `<tr><td class="small" style="white-space:nowrap">${fmtDate(x.d)}</td><td>${esc(x.n)}<div class="small muted" style="max-width:380px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.ds || '')}</div></td><td class="num ${x.a < 0 ? '' : 'pos'}">${eur.format(x.a)}</td>
      <td style="white-space:nowrap">${x.splits ? `<button class="btn sm" data-click="txSplit" data-id="${x.id}" title="${t('import.edit_split')}">${x.splits.map(s => esc(itemName(s.item)) + ' ' + eur0.format(Math.abs(s.a))).join(', ')}</button>` : `${itemSelect(x.item, `data-act="txitem" data-id="${x.id}" style="min-width:150px;max-width:220px;display:inline-block"`)}<button class="linkbtn" data-click="txSplit" data-id="${x.id}" title="${t('import.split_title')}">${t('import.split')}</button>`}</td>
      <td><button class="x" data-click="delTx" data-id="${x.id}" title="${t('import.undo')}">✕</button></td></tr>`).join('')}</tbody></table>
    ${F.length > recent.length ? `<p class="small muted">${t('import.first_shown_filter', { shown: recent.length, total: F.length })}</p>` : ''}
    <p class="small muted">${t('import.list_hint')}</p>` : `<div class="empty">${t('import.nothing_imported')}</div>`}</div>`;
}

/* ---------- splitting a transaction over several items ---------- */
function splitModal(amount, splits, title) {
  return new Promise(resolve => {
    const rows = splits && splits.length ? splits.map(x => ({ ...x })) : [{ item: '', a: amount }];
    const restOf = () => Math.round((amount - rows.reduce((sum, r) => sum + (r.a || 0), 0)) * 100) / 100;
    const restHtml = () => { const r = restOf(); return Math.abs(r) > 0.004 ? `<span class="neg">${t('split.remaining', { amount: eur.format(Math.abs(r)) })}</span>` : `<span class="pos">${t('split.complete')}</span>`; };
    const draw = () => {
      const el = modal(`<h2>${t('split.title')}</h2><p class="small muted">${esc(title)}, ${eur.format(amount)}</p>
        <table><tbody>${rows.map((r, i) => `<tr><td>${itemSelect(r.item, `data-sp="item" data-i="${i}" class="field"`, t('split.choose_item'))}</td><td class="num"><input type="text" inputmode="decimal" class="num field" data-sp="a" data-i="${i}" value="${fmtIn(Math.abs(r.a || 0))}"></td><td><button class="x" data-sp="del" data-i="${i}" title="${t('common.delete')}">✕</button></td></tr>`).join('')}</tbody></table>
        <button class="btn sm mt" data-sp="add">${t('split.add_line')}</button>
        <p class="small" id="sprest">${restHtml()}</p>
        <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-sp="cancel">${t('common.cancel')}</button><button class="btn primary" data-sp="ok">${t('common.save')}</button></div>`);
      el.onclick = e => {
        const b = e.target.closest('button[data-sp]'); if (!b) return;
        const a = b.dataset.sp;
        if (a === 'add') { rows.push({ item: '', a: restOf() }); draw(); }
        if (a === 'del') { rows.splice(+b.dataset.i, 1); if (!rows.length) rows.push({ item: '', a: amount }); draw(); }
        if (a === 'cancel') { closeModal(); resolve(null); }
        if (a === 'ok') {
          if (Math.abs(restOf()) > 0.004) return alert(t('split.not_complete'));
          const ok = rows.filter(r => Math.abs(r.a || 0) > 0.004);
          if (ok.some(r => !r.item)) return alert(t('split.item_missing'));
          closeModal(); resolve(ok);
        }
      };
      el.onchange = e => { const x = e.target; if (x.dataset.sp === 'item') rows[+x.dataset.i].item = x.value; };
      el.oninput = e => {
        const x = e.target; if (x.dataset.sp !== 'a') return;
        const n = parseNum(x.value); rows[+x.dataset.i].a = isNaN(n) ? 0 : (amount < 0 ? -1 : 1) * Math.abs(n);
        el.querySelector('#sprest').innerHTML = restHtml();
      };
    };
    draw();
  });
}

/* ---------- recurring-payment detection ---------- */
const LEGAL_SUFFIX = /\s*(b\.?\s?v\.?|n\.?\s?v\.?|gmbh|ltd\.?|inc\.?|s\.a\.?|ab)\s*$/i;
// Normalised counterparty: lower case, without trailing numbers, card/reference fragments and legal forms.
function payeeKey(n) {
  let k = String(n || '').toLowerCase().replace(/\s+/g, ' ').trim();
  k = k.replace(/\s+[\d#*][\d\s\-\/#*.]*$/, '').replace(/\s+(pas|nr|ref)\b.*$/, '');
  for (let i = 0; i < 2; i++) k = k.replace(LEGAL_SUFFIX, '').trim();
  k = k.replace(/[.,;:]+$/, '').trim();
  return k.length >= 3 ? k : '';
}
const median = a => { const x = [...a].sort((p, q) => p - q), m = x.length >> 1; return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2; };

// Finds payees that are paid at a regular interval with a similar amount.
function detectRecurring(extra) {
  const all = [...S.tx.map(x => ({ d: x.d, a: x.a, n: x.n, item: x.splits ? '' : x.item })), ...(extra || [])];
  const byPayee = {}; for (const x of all) { const k = payeeKey(x.n); if (k) (byPayee[k] = byPayee[k] || []).push(x); }
  const payeesPerItem = {}; for (const x of all) { if (!x.item) continue; const k = payeeKey(x.n); if (k) (payeesPerItem[x.item] = payeesPerItem[x.item] || new Set()).add(k); }
  const ignored = new Set(S.recurIgnore), out = [];
  for (const [k, list] of Object.entries(byPayee)) {
    if (ignored.has(k) || list.length < 2) continue;
    const neg = list.filter(x => x.a < 0).length, sign = neg >= list.length - neg ? -1 : 1;
    const L = list.filter(x => Math.sign(x.a) === sign).sort((a, b) => (a.d < b.d ? -1 : 1));
    if (L.length < 2) continue;
    const gaps = []; for (let i = 1; i < L.length; i++) gaps.push(daysBetween(L[i - 1].d, L[i].d));
    const g = median(gaps);
    const freq = g >= 6 && g <= 8 ? 'week' : g >= 26 && g <= 35 ? 'month' : g >= 84 && g <= 98 ? 'quarter' : g >= 175 && g <= 190 ? 'halfyear' : g >= 355 && g <= 375 ? 'year' : null;
    if (!freq) continue;
    if (freq !== 'week' && new Set(L.map(x => x.d.slice(0, 7))).size < L.length * 0.8) continue;
    const amounts = L.map(x => Math.abs(x.a)), m = median(amounts);
    if (amounts.some(a => Math.abs(a - m) > Math.max(5, m * 0.2))) continue;
    const exact = amounts.every(a => Math.abs(a - m) <= Math.max(0.5, m * 0.02));
    if (freq === 'month' && L.length < 3 && !exact) continue;
    if (freq === 'week' && L.length < 4) continue;
    const day = freq === 'month' ? Math.round(median(L.map(x => +x.d.slice(8, 10)))) : null;
    const amount = Math.round(m * 100) / 100;
    const counts = {}; for (const x of L) if (x.item) counts[x.item] = (counts[x.item] || 0) + 1;
    const itemId = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || '';
    const found = itemId ? allItems().find(y => y.it.id === itemId) : null;
    const names = {}; for (const x of L) names[x.n] = (names[x.n] || 0) + 1;
    const name = Object.keys(names).sort((a, b) => names[b] - names[a])[0].replace(/\s+\d[\d\s]*$/, '').trim();
    const sug = { key: k, name, sign, freq, day, amount, count: L.length, itemId: found ? itemId : '' };
    if (found) {
      const it = found.it, changes = [];
      if (day && it.day !== day) changes.push('day');
      const shared = payeesPerItem[itemId] && payeesPerItem[itemId].size > 1;   // e.g. several streaming services on one item
      if (!shared && (it.freq !== freq || Math.abs((it.amount || 0) - amount) > Math.max(0.5, amount * 0.01))) changes.push('amount');
      if (shared && it.day) continue;
      if (!changes.length) continue;
      sug.changes = changes; sug.item = it;
    }
    out.push(sug);
  }
  return out.sort((a, b) => (a.itemId ? 1 : 0) - (b.itemId ? 1 : 0) || b.amount - a.amount);
}
function currentRecur() { return IMP ? detectRecurring(IMP.rows.filter(r => !r.dup).map(r => ({ d: r.d, a: r.a, n: r.n, item: r.splits ? '' : r.item }))) : detectRecurring(); }
function defaultGroupFor(s) {
  if (s.sign > 0) return (S.groups.find(g => g.type === 'income') || {}).id || '';
  const id = suggest(s.name, -1), x = id && allItems().find(y => y.it.id === id);
  if (x && x.g.type !== 'income') return x.g.id;
  return (S.groups.find(g => g.type === 'expense' && ['insurance', 'fixed_costs'].includes(g.key)) || S.groups.find(g => g.type === 'expense') || {}).id || '';
}
function recurCard(list, inImport) {
  if (!list.length) return '';
  const rows = list.map(x => {
    const u = REC[x.key] || (REC[x.key] = { on: true, name: x.name, group: defaultGroupFor(x), contract: false });
    const when = [t('freq_every.' + x.freq) + (x.day ? ' ' + t('recur.around_day', { day: x.day }) : ''), eur.format(x.amount), t('recur.seen', { n: x.count })].join(', ');
    let action;
    if (x.itemId) {
      const it = x.item, parts = [];
      if (x.changes.includes('day')) parts.push(t('recur.change_day', { from: it.day || '–', to: `<b>${x.day}</b>` }));
      if (x.changes.includes('amount')) parts.push(t('recur.change_amount', { from: `${eur.format(it.amount || 0)} ${t('freq_per.' + it.freq)}`, to: `<b>${eur.format(x.amount)} ${t('freq_per.' + x.freq)}</b>` }));
      action = t('recur.update_item', { item: `<b>${esc(it.name)}</b>`, changes: parts.join(', ') });
    } else {
      action = `<span style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${t('recur.new_item')} <input type="text" class="field" data-rec="name" data-k="${esc(x.key)}" value="${esc(u.name)}" style="max-width:190px">
      ${t('recur.in_group')} <select class="field" data-rec="group" data-k="${esc(x.key)}" style="max-width:200px;width:auto">${S.groups.filter(g => (x.sign > 0 ? g.type === 'income' : g.type !== 'income')).map(g => `<option value="${g.id}" ${g.id === u.group ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
      ${x.sign < 0 ? `<label class="small"><input type="checkbox" data-rec="contract" data-k="${esc(x.key)}" ${u.contract ? 'checked' : ''}> ${t('recur.also_contract')}</label>` : ''}</span>`;
    }
    return `<tr style="${u.on ? '' : 'opacity:.5'}"><td style="width:28px"><input type="checkbox" data-rec="on" data-k="${esc(x.key)}" ${u.on ? 'checked' : ''}></td><td><b>${esc(x.name)}</b><div class="small muted">${when}</div></td><td class="small">${action}</td><td><button class="x" data-click="recIgnore" data-k="${esc(x.key)}" title="${t('recur.ignore')}">✕</button></td></tr>`;
  }).join('');
  const n = list.filter(x => REC[x.key] && REC[x.key].on).length;
  return `<div class="card mt"><h2>${t('recur.title')}</h2><p class="small muted" style="margin-top:0">${t(inImport ? 'recur.intro_import' : 'recur.intro_list')}</p>
    <table><tbody>${rows}</tbody></table><div style="margin-top:10px"><button class="btn primary" data-click="recApply" ${n ? '' : 'disabled'}>${t('recur.apply', { n })}</button></div></div>`;
}
function applyRecurring() {
  let n = 0;
  for (const x of currentRecur()) {
    const u = REC[x.key]; if (!u || !u.on) continue;
    if (x.itemId) {
      const it = x.item; if (x.day) it.day = x.day;
      if (x.changes.includes('amount')) { it.amount = x.amount; it.freq = x.freq; }
    } else {
      const g = findGroup(u.group) || S.groups.find(gg => (x.sign > 0 ? gg.type === 'income' : gg.type === 'expense'));
      if (!g) continue;
      const it = { id: uid(), name: (u.name || '').trim() || x.name, amount: x.amount, freq: x.freq };
      if (x.day) it.day = x.day;
      g.items.push(it);
      if (!S.rules.some(r => r.m === x.key)) S.rules.push({ id: uid(), m: x.key, item: it.id });
      if (IMP) for (const r of IMP.rows) if (!r.item && !r.splits && payeeKey(r.n) === x.key) { r.item = it.id; r.inc = !r.dup; }
      if (u.contract) S.contracts.push({ id: uid(), name: it.name, item: it.id, end: '', notice: 1 });
    }
    delete REC[x.key]; n++;
  }
  return n;
}
