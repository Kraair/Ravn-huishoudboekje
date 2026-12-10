// Settings: language, year, backups, version history, sample data, privacy. Also the shared dialogs.

/* ---------- dialogs ---------- */
function modal(html) {
  let el = document.getElementById('modal');
  if (!el) { el = document.createElement('div'); el.id = 'modal'; el.className = 'modal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
  el.innerHTML = `<div class="box">${html}</div>`;
  return el;
}
function closeModal() { const el = document.getElementById('modal'); if (el) el.remove(); }
function askPassword(title, text) {
  return new Promise(resolve => {
    const el = modal(`<h2>${esc(title)}</h2><p class="small muted">${esc(text)}</p><input type="password" id="pwq" class="field" style="width:100%;margin:8px 0 16px" autocomplete="off"><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" id="pwc">${t('common.cancel')}</button><button class="btn primary" id="pwo">${t('common.ok')}</button></div>`);
    const input = el.querySelector('#pwq'); input.focus();
    const done = v => { closeModal(); resolve(v); };
    el.querySelector('#pwo').onclick = () => done(input.value);
    el.querySelector('#pwc').onclick = () => done(null);
    input.onkeydown = e => { if (e.key === 'Enter') done(input.value); if (e.key === 'Escape') done(null); };
  });
}
function askText(title, text) {
  return new Promise(resolve => {
    const el = modal(`<h2>${esc(title)}</h2><p class="small muted">${esc(text)}</p><input type="text" id="txq" class="field" style="width:100%;margin:8px 0 16px"><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" id="txc">${t('common.cancel')}</button><button class="btn primary" id="txo">${t('common.ok')}</button></div>`);
    const input = el.querySelector('#txq'); input.focus();
    const done = v => { closeModal(); resolve(v); };
    el.querySelector('#txo').onclick = () => done(input.value.trim() || null);
    el.querySelector('#txc').onclick = () => done(null);
  });
}
async function pickFolder() {
  if (window.desktop && window.desktop.pickFolder) return await window.desktop.pickFolder();
  return await askText(t('backup.pick_folder'), t('backup.pick_folder_text'));
}
function download(name, data, type) {
  if (DEMO) { toast(t('demo.no_download')); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const fmtDateTime = d => new Date(d).toLocaleString(LOCALE_TAGS[I18N.lang], { dateStyle: 'medium', timeStyle: 'short' });

/* ---------- language ---------- */
// Switches the interface language. Names the app filled in itself (template categories and items, default
// asset and account names) follow along; anything the user renamed stays exactly as it is.
async function switchLanguage(lang) {
  const from = I18N.lang;
  if (lang === from || !HB_LOCALES[lang]) return;
  const tr = (l, key, params) => { const s = lookup(HB_LOCALES[l], key); return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (m, k) => params[k]) : null; };
  const swap = (obj, key, params = {}) => { const a = tr(from, key, params), b = tr(lang, key, params); if (a && b && obj.name === a) { obj.name = b; return true; } return false; };
  try {
    await loadAll();
    for (const [id, st] of Object.entries(ALL || {})) {
      let changed = false;
      for (const g of st.groups) {
        if (g.key) changed = swap(g, 'tpl.group.' + g.key) || changed;
        for (const it of g.items) if (it.key) changed = swap(it, 'tpl.item.' + it.key) || changed;
      }
      for (const a of st.assets || []) changed = swap(a, 'asset.' + a.kind) || changed;
      if (changed) await saveBookData(id);
    }
    for (const b of BOOKS) {
      const owner = PEOPLE.find(p => p.id === b.owner);
      const keys = [['book.joint_account'], ['book.household'], ['book.my_book'], ...(owner ? [['book.account_of', { name: owner.name }]] : [])];
      for (const [key, params] of keys) {
        const o = { name: b.name };
        if (swap(o, key, params)) { await Store.update(b.id, { name: o.name }); break; }
      }
    }
    await refreshMeta();
  } catch (e) { console.error(e); }
  setLang(lang, true);
  ALL = null;
  render();
}

/* ---------- backups ---------- */
// Asks for the password again as long as the server says it is needed or wrong.
async function withPassword(call, title) {
  let password;
  for (;;) {
    try { return await call(password); }
    catch (e) {
      if (!(e.data && e.data.needPassword)) throw e;
      password = await askPassword(title, t(password ? 'backup.wrong_password' : 'backup.enter_password'));
      if (password == null) return null;
    }
  }
}
async function restoreFile(content) {
  const ok = await withPassword(password => req('api/backup/restore', body('POST', { content, password })), t('backup.encrypted_backup'));
  if (ok == null) return false;
  pending = null; ALL = null; await init(); return true;
}
function backupCard() {
  if (!ONLINE || !SETTINGS) return '';
  const b = SETTINGS.backup;
  const last = b.last ? fmtDateTime(b.last) : t('backup.never');
  return `<div class="card" style="margin-bottom:16px"><h2>${t('backup.auto_title')}</h2>
    ${b.dir ? `<p class="small" style="margin-top:0">${t('backup.folder')}: <b style="word-break:break-all">${esc(b.dir)}</b><br>${t('backup.status', { last, enc: t(b.encrypt ? 'backup.encrypted' : 'backup.not_encrypted'), keep: b.keep })}</p>` : `<p class="small neg" style="margin-top:0">${t('backup.no_folder')}</p>`}
    ${b.lastError ? `<p class="small neg">${t('backup.last_error', { error: esc(b.lastError) })}</p>` : ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn primary" data-click="bkDir">${t(b.dir ? 'backup.other_folder_button' : 'backup.choose_folder')}</button>
      ${b.dir ? `<button class="btn" data-click="bkRun">${t('backup.run_now')}</button><button class="btn" data-click="bkList">${t('backup.view')}</button>` : ''}
      ${b.dir ? (b.encrypt ? `<button class="btn" data-click="bkPw">${t('backup.change_password')}</button><button class="btn danger" data-click="bkPlain">${t('backup.disable_encryption')}</button>` : `<button class="btn" data-click="bkPw">${t('backup.enable_encryption')}</button>`) : ''}
      ${DESKTOP ? `<button class="btn" data-click="openData">${t('settings.open_data_folder')}</button>` : ''}
    </div>
    <p class="small muted" style="margin-bottom:0">${t('backup.auto_hint')}</p></div>`;
}
async function chooseBackupDir() {
  let sugg = []; try { sugg = await req('api/backup/suggest'); } catch (e) {}
  const el = modal(`<h2>${t('backup.choose_title')}</h2>${sugg.map((x, i) => `<label class="opt"><input type="radio" name="bkd" value="${i}"><span><b>${esc(x.label)}</b><br><span class="small muted">${esc(x.suggested)}</span></span></label>`).join('') || `<p class="small muted">${t('backup.no_cloud_found')}</p>`}
    <label class="opt"><input type="radio" name="bkd" value="custom"><span><b>${t('backup.other_folder')}</b></span></label>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" id="bkc">${t('common.cancel')}</button><button class="btn primary" id="bko">${t('common.save')}</button></div>`);
  return new Promise(resolve => {
    el.querySelector('#bkc').onclick = () => { closeModal(); resolve(null); };
    el.querySelector('#bko').onclick = async () => {
      const v = (el.querySelector('input[name=bkd]:checked') || {}).value; if (v == null) return;
      closeModal(); resolve(v === 'custom' ? await pickFolder() : sugg[+v].suggested);
    };
  });
}

/* ---------- settings view ---------- */
function vSettings() {
  return `${backupCard()}<div class="grid two">
  <div class="card"><h2>${t('settings.language')}</h2><p class="small muted">${t('settings.language_hint')}</p>
    <div class="chips">${LANGUAGES.map(l => `<button class="chip ${I18N.lang === l ? 'on' : ''}" data-click="lang" data-l="${l}">${HB_LOCALES[l].language}</button>`).join('')}</div></div>
  <div class="card"><h2>${t('settings.year')}</h2><p class="small muted">${t('settings.year_hint')}</p>
    <div style="display:flex;gap:8px;align-items:center"><button class="btn" data-click="yearStep" data-d="-1" aria-label="${t('settings.prev_year')}">←</button><b style="font-size:20px">${S.year}</b><button class="btn" data-click="yearStep" data-d="1" aria-label="${t('settings.next_year')}">→</button></div></div>
  <div class="card"><h2>${t('settings.backup')}</h2><p class="small muted">${t(ONLINE ? 'settings.backup_db' : 'settings.backup_browser')} ${t('settings.backup_hint')}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-click="exportAll">${t('settings.export_all')}</button><button class="btn" data-click="export">${t('settings.export_book')}</button><label class="btn">${t('settings.restore')}<input type="file" accept=".json,application/json" data-act="import" hidden></label></div></div>
  ${ONLINE ? `<div class="card"><h2>${t('settings.history')}</h2><p class="small muted">${t('settings.history_hint', { book: `<b>${esc(curBook().name)}</b>` })}</p><div id="hist" class="list"><div class="empty">${t('common.loading')}</div></div></div>` : ''}
  <div class="card"><h2>${t('settings.setup')}</h2><p class="small muted">${t('settings.setup_hint')}</p><button class="btn primary" data-click="setup">${t('settings.setup_start')}</button></div>
  <div class="card"><h2>${t('settings.try')}</h2><p class="small muted">${t('settings.try_hint', { book: `<b>${esc(curBook().name)}</b>` })}</p><button class="btn" data-click="sample">${t('settings.load_sample')}</button></div>
  <div class="card"><h2>${t('settings.reset')}</h2><p class="small muted">${t('settings.reset_hint', { book: `<b>${esc(curBook().name)}</b>` })}</p><button class="btn danger" data-click="reset">${t('settings.reset_button')}</button></div>
  </div>
  <div class="card mt"><h2>${t('settings.privacy')}</h2><p class="small muted" style="margin:0">${DESKTOP || ONLINE ? t('settings.privacy_db', { dir: SETTINGS && SETTINGS.dataDir ? ` (<span style="word-break:break-all">${esc(SETTINGS.dataDir)}</span>)` : '' }) : t('settings.privacy_browser')} ${t('settings.privacy_text')}</p></div>
  <div class="card mt"><h2>${t('settings.pdf')}</h2><p class="small muted" style="margin:0">${t('settings.pdf_hint')}</p></div>`;
}
async function loadHistory() {
  const el = document.getElementById('hist'); if (!el) return;
  try {
    const h = await req(`api/books/${CUR}/history`);
    el.innerHTML = h.length ? h.slice(0, 12).map(x => `<div><span>${fmtDateTime(x.saved_at + 'Z')}</span><button class="btn sm" data-click="restore" data-id="${x.id}">${t('settings.restore_version')}</button></div>`).join('') : `<div class="empty">${t('settings.no_history')}</div>`;
  } catch (e) { el.innerHTML = `<div class="empty">${t('settings.history_failed')}</div>`; }
}
