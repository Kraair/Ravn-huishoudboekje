// Huishoudboekje – local server with a SQLite database. No external dependencies and
// no internet connections: it only listens on 127.0.0.1 (or HOST in Docker).
// Errors are returned as codes ({ error: 'not_found' }); the app translates them (error.* in public/locales).
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const KEEP_VERSIONS = 200;
const PUBLIC = path.join(__dirname, 'public');
const INDEX = path.join(PUBLIC, 'index.html');
const STATIC_TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };

// An error the client can translate: code maps to error.<code> in the locale files.
class AppError extends Error {
  constructor(code, detail, status = 400) { super(code); this.code = code; this.detail = detail; this.status = status; }
}

function createApp({ dataDir, port = 0, host = '127.0.0.1', log = console.log } = {}) {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'huishoudboekje.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, owner TEXT NOT NULL DEFAULT 'joint', data TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS book_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT, book_id TEXT NOT NULL, data TEXT NOT NULL,
      saved_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS book_history_book ON book_history(book_id, id);
  `);
  const newId = () => crypto.randomBytes(6).toString('hex');

  // Migrate from the first version (a single book in table "state").
  (() => {
    const hasOld = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='state'").get();
    if (!hasOld || db.prepare('SELECT COUNT(*) AS c FROM books').get().c) return;
    const row = db.prepare('SELECT data FROM state WHERE id = 1').get();
    if (!row) return;
    const id = newId();
    db.prepare('INSERT INTO books (id, name, owner, data) VALUES (?, ?, ?, ?)').run(id, 'Household', 'joint', row.data);
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='history'").get())
      db.prepare('INSERT INTO book_history (book_id, data, saved_at) SELECT ?, data, saved_at FROM history ORDER BY id').run(id);
    log('Existing data moved to account "Household".');
  })();

  const q = {
    getMeta: db.prepare('SELECT value FROM meta WHERE key = ?'),
    setMeta: db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'),
    listBooks: db.prepare('SELECT id, name, owner, updated_at FROM books ORDER BY created_at, rowid'),
    getBook: db.prepare('SELECT data FROM books WHERE id = ?'),
    addBook: db.prepare('INSERT INTO books (id, name, owner, data) VALUES (?, ?, ?, ?)'),
    saveBook: db.prepare("UPDATE books SET data = ?, updated_at = datetime('now') WHERE id = ?"),
    renameBook: db.prepare('UPDATE books SET name = COALESCE(?, name), owner = COALESCE(?, owner) WHERE id = ?'),
    delBook: db.prepare('DELETE FROM books WHERE id = ?'),
    delHist: db.prepare('DELETE FROM book_history WHERE book_id = ?'),
    lastHist: db.prepare('SELECT saved_at FROM book_history WHERE book_id = ? ORDER BY id DESC LIMIT 1'),
    addHist: db.prepare('INSERT INTO book_history (book_id, data) VALUES (?, ?)'),
    pruneHist: db.prepare('DELETE FROM book_history WHERE book_id = ? AND id NOT IN (SELECT id FROM book_history WHERE book_id = ? ORDER BY id DESC LIMIT ?)'),
    listHist: db.prepare('SELECT id, saved_at FROM book_history WHERE book_id = ? ORDER BY id DESC LIMIT 50'),
    oneHist: db.prepare('SELECT data FROM book_history WHERE book_id = ? AND id = ?'),
  };
  const meta = (k, def) => { const r = q.getMeta.get(k); return r ? JSON.parse(r.value) : def; };
  const setMeta = (k, v) => q.setMeta.run(k, JSON.stringify(v));
  const tx = fn => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };

  function snapshot(bookId) {
    const cur = q.getBook.get(bookId);
    if (!cur) return;
    const last = q.lastHist.get(bookId);
    if (last && Date.now() - Date.parse(last.saved_at + 'Z') < 10 * 60 * 1000) return;
    q.addHist.run(bookId, cur.data);
    q.pruneHist.run(bookId, bookId, KEEP_VERSIONS);
  }

  /* ---------- export / backup ---------- */
  const exportAll = () => ({
    app: 'huishoudboekje', version: 2, exported_at: new Date().toISOString(), people: meta('people', []),
    books: q.listBooks.all().map(b => ({ id: b.id, name: b.name, owner: b.owner, data: JSON.parse(q.getBook.get(b.id).data) })),
  });
  const validState = d => d && typeof d === 'object' && Array.isArray(d.groups);
  function importAll(d) {
    if (!d || !Array.isArray(d.books) || !d.books.every(b => b.name && validState(b.data))) throw new AppError('invalid_backup');
    tx(() => {
      for (const b of q.listBooks.all()) snapshot(b.id);
      db.exec('DELETE FROM books');
      for (const b of d.books) q.addBook.run(/^[\w-]+$/.test(b.id || '') ? b.id : newId(), String(b.name), String(b.owner || 'joint'), JSON.stringify(b.data));
      setMeta('people', Array.isArray(d.people) ? d.people : []);
    });
    dirty = true;
  }

  const defaultSettings = { onboarded: false, backup: { dir: '', keep: 30, encrypt: false, salt: '', key: '', last: '', lastError: '' } };
  const getSettings = () => { const s = meta('settings', {}); return { ...defaultSettings, ...s, backup: { ...defaultSettings.backup, ...(s.backup || {}) } }; };
  const publicSettings = () => { const s = getSettings(); const { key, salt, ...b } = s.backup; return { ...s, backup: { ...b, hasPassword: !!key } }; };
  const deriveKey = (password, salt) => crypto.scryptSync(String(password), Buffer.from(salt, 'hex'), 32);

  function encrypt(obj, keyHex, salt) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
    const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
    return { app: 'huishoudboekje', encrypted: 'aes-256-gcm+scrypt', salt, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
  }
  function decrypt(file, keyBuf) {
    const d = crypto.createDecipheriv('aes-256-gcm', keyBuf, Buffer.from(file.iv, 'base64'));
    d.setAuthTag(Buffer.from(file.tag, 'base64'));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(file.data, 'base64')), d.final()]).toString('utf8'));
  }

  let dirty = false;
  function runBackup(reason = 'manual') {
    const s = getSettings();
    const b = s.backup;
    if (!b.dir) throw new AppError('no_backup_dir');
    try {
      fs.mkdirSync(b.dir, { recursive: true });
      const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '');
      const payload = b.encrypt && b.key ? encrypt(exportAll(), b.key, b.salt) : exportAll();
      const name = `huishoudboekje_${stamp}${b.encrypt && b.key ? '.encrypted' : ''}.json`;
      const tmp = path.join(b.dir, '.' + name + '.tmp');
      fs.writeFileSync(tmp, JSON.stringify(payload));
      fs.renameSync(tmp, path.join(b.dir, name));
      const files = listBackupFiles(b.dir);
      for (const f of files.slice(Math.max(1, b.keep || 30))) { try { fs.unlinkSync(path.join(b.dir, f.name)); } catch (e) {} }
      b.last = new Date().toISOString(); b.lastError = '';
      setMeta('settings', { ...s, backup: b });
      dirty = false;
      log(`Backup created (${reason}): ${name}`);
      return { ok: true, name };
    } catch (e) {
      b.lastError = `${new Date().toISOString().slice(0, 16).replace('T', ' ')}: ${e.message}`;
      setMeta('settings', { ...s, backup: b });
      throw e;
    }
  }
  function listBackupFiles(dir) {
    try {
      return fs.readdirSync(dir).filter(f => /^huishoudboekje_.*\.json$/.test(f))
        .map(f => { const st = fs.statSync(path.join(dir, f)); return { name: f, size: st.size, created: st.mtime.toISOString(), encrypted: /\.(encrypted|versleuteld)\./.test(f) }; }) // 'versleuteld': name used by version 1
        .sort((a, b) => b.name.localeCompare(a.name));
    } catch (e) { return []; }
  }
  function maybeAutoBackup(reason) {
    const b = getSettings().backup;
    if (!b.dir) return;
    const age = b.last ? Date.now() - Date.parse(b.last) : Infinity;
    if ((reason === 'exit' && dirty) || (dirty && age > 6 * 3600e3) || age > 24 * 3600e3) {
      try { runBackup(reason); } catch (e) { log('Backup failed: ' + e.message); }
    }
  }
  const timer = setInterval(() => maybeAutoBackup('automatic'), 30 * 60e3);
  timer.unref();
  setTimeout(() => maybeAutoBackup('startup'), 5000).unref();

  // Find cloud and sync folders on this computer (local file system only, no network).
  // 'Mijn Drive' is the folder name Google Drive uses on Dutch systems.
  function suggestFolders() {
    const home = os.homedir();
    const out = [];
    const add = (label, p) => { try { if (p && fs.statSync(p).isDirectory() && !out.some(o => o.path === p)) out.push({ label, path: p }); } catch (e) {} };
    const cs = path.join(home, 'Library', 'CloudStorage');
    let csDirs = []; try { csDirs = fs.readdirSync(cs); } catch (e) {}
    for (const d of csDirs) {
      const full = path.join(cs, d);
      if (d.startsWith('GoogleDrive')) { add('Google Drive', path.join(full, 'My Drive')); add('Google Drive', path.join(full, 'Mijn Drive')); }
      else if (d.startsWith('OneDrive')) add('OneDrive' + (d.includes('-') && !/Persoonlijk|Personal/.test(d) ? ' (' + d.split('-').slice(1).join('-') + ')' : ''), full);
      else if (d.startsWith('Dropbox')) add('Dropbox', full);
    }
    add('iCloud Drive', path.join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs'));
    for (const v of ['OneDrive', 'OneDriveConsumer', 'OneDriveCommercial']) add('OneDrive', process.env[v]);
    for (const d of ['OneDrive', 'Dropbox', 'Google Drive', 'My Drive', 'Mijn Drive', 'Nextcloud', 'pCloudDrive', 'Stack']) add(d.replace(/My Drive|Mijn Drive/, 'Google Drive'), path.join(home, d));
    try { for (const d of fs.readdirSync(home)) if (/^OneDrive - /.test(d)) add(d, path.join(home, d)); } catch (e) {}
    if (process.platform === 'win32') for (const L of 'DEFGHIJ') { add('Google Drive', `${L}:\\My Drive`); add('Google Drive', `${L}:\\Mijn Drive`); }
    if (process.platform === 'darwin') { try { for (const v of fs.readdirSync('/Volumes')) if (v !== 'Macintosh HD') add(v, path.join('/Volumes', v)); } catch (e) {} }
    return out.map(o => ({ ...o, suggested: path.join(o.path, 'Huishoudboekje backups') }));
  }

  /* ---------- http ---------- */
  const token = crypto.randomBytes(24).toString('hex');
  let actualPort = port;
  const send = (res, code, body, type = 'application/json; charset=utf-8') => {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  const readJson = req => new Promise((resolve, reject) => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 50e6) { reject(new AppError('too_large', null, 413)); req.destroy(); } });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : null); } catch (e) { reject(new AppError('invalid_json')); } });
  });

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname, M = req.method;
    let m;
    // Only accept requests addressed to this local server (protection against DNS rebinding).
    const host = String(req.headers.host || '').toLowerCase();
    if (!/^(127\.0\.0\.1|localhost|penguin\.linux\.test)(:\d+)?$/.test(host)) return send(res, 403, { error: 'forbidden' });

    if (p === '/' || p === '/index.html') {
      const html = fs.readFileSync(INDEX, 'utf8').replace('__HB_TOKEN__', token);
      return send(res, 200, html, 'text/html; charset=utf-8');
    }
    if (p === '/health') return send(res, 200, 'ok', 'text/plain');
    // Static files: scripts, translations, styles and fonts. Only plain file names in known folders.
    if ((m = p.match(/^\/((?:js|locales|fonts)\/[\w-]+\.(?:js|woff2)|styles\.css)$/))) {
      const f = path.join(PUBLIC, m[1]);
      if (!fs.existsSync(f)) return send(res, 404, 'not found', 'text/plain');
      res.writeHead(200, { 'Content-Type': STATIC_TYPES[path.extname(f)], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      return res.end(fs.readFileSync(f));
    }
    if (!p.startsWith('/api/')) return send(res, 404, { error: 'not_found' });
    // Other websites in your browser cannot read this token, so they cannot use the API either.
    if (req.headers['x-hb-token'] !== token) return send(res, 403, { error: 'no_access' });

    if (p === '/api/people') {
      if (M === 'GET') return send(res, 200, meta('people', []));
      if (M === 'PUT') {
        const list = await readJson(req);
        if (!Array.isArray(list)) return send(res, 400, { error: 'invalid_list' });
        setMeta('people', list.map(x => ({ id: String(x.id), name: String(x.name) }))); dirty = true;
        return send(res, 200, { ok: true });
      }
    }
    if (p === '/api/books') {
      if (M === 'GET') return send(res, 200, q.listBooks.all());
      if (M === 'POST') {
        const b = await readJson(req);
        if (!b || !b.name || !validState(b.data)) return send(res, 400, { error: 'name_and_data_required' });
        const id = newId();
        q.addBook.run(id, String(b.name), String(b.owner || 'joint'), JSON.stringify(b.data)); dirty = true;
        return send(res, 201, { id });
      }
    }
    if ((m = p.match(/^\/api\/books\/([\w-]+)$/))) {
      if (M === 'PATCH') {
        const b = await readJson(req) || {};
        q.renameBook.run(b.name != null ? String(b.name) : null, b.owner != null ? String(b.owner) : null, m[1]); dirty = true;
        return send(res, 200, { ok: true });
      }
      if (M === 'DELETE') { tx(() => { q.delBook.run(m[1]); q.delHist.run(m[1]); }); dirty = true; return send(res, 200, { ok: true }); }
    }
    if ((m = p.match(/^\/api\/books\/([\w-]+)\/state$/))) {
      if (M === 'GET') { const row = q.getBook.get(m[1]); return row ? send(res, 200, row.data) : send(res, 404, { error: 'not_found' }); }
      if (M === 'PUT') {
        const d = await readJson(req);
        if (!validState(d)) return send(res, 400, { error: 'invalid_data' });
        if (!q.getBook.get(m[1])) return send(res, 404, { error: 'not_found' });
        snapshot(m[1]); q.saveBook.run(JSON.stringify(d), m[1]); dirty = true;
        return send(res, 200, { ok: true });
      }
    }
    if ((m = p.match(/^\/api\/books\/([\w-]+)\/history$/)) && M === 'GET') return send(res, 200, q.listHist.all(m[1]));
    if ((m = p.match(/^\/api\/books\/([\w-]+)\/history\/(\d+)$/)) && M === 'GET') {
      const row = q.oneHist.get(m[1], Number(m[2]));
      if (!row) return send(res, 404, { error: 'not_found' });
      snapshot(m[1]);
      return send(res, 200, row.data);
    }
    if (p === '/api/export' && M === 'GET') return send(res, 200, exportAll());
    if (p === '/api/import' && M === 'POST') {
      importAll(await readJson(req));
      return send(res, 200, { ok: true });
    }

    if (p === '/api/settings') {
      if (M === 'GET') return send(res, 200, { ...publicSettings(), dataDir, platform: process.platform });
      if (M === 'PUT') {
        const inp = await readJson(req) || {};
        const s = getSettings();
        if (typeof inp.onboarded === 'boolean') s.onboarded = inp.onboarded;
        if (inp.backup) {
          const b = inp.backup;
          if (typeof b.dir === 'string') s.backup.dir = b.dir.trim();
          if (Number.isFinite(b.keep)) s.backup.keep = Math.max(1, Math.min(365, Math.round(b.keep)));
          if (b.encrypt === false) { s.backup.encrypt = false; s.backup.key = ''; s.backup.salt = ''; }
          if (b.encrypt === true && b.password) {
            if (String(b.password).length < 8) return send(res, 400, { error: 'password_short' });
            s.backup.salt = crypto.randomBytes(16).toString('hex');
            s.backup.key = deriveKey(b.password, s.backup.salt).toString('hex');
            s.backup.encrypt = true;
          }
          if (s.backup.dir) { try { fs.mkdirSync(s.backup.dir, { recursive: true }); fs.accessSync(s.backup.dir, fs.constants.W_OK); } catch (e) { return send(res, 400, { error: 'dir_not_writable', detail: e.message }); } }
        }
        setMeta('settings', s);
        return send(res, 200, publicSettings());
      }
    }
    if (p === '/api/backup/suggest' && M === 'GET') return send(res, 200, suggestFolders());
    if (p === '/api/backup/run' && M === 'POST') {
      return send(res, 200, runBackup('manual'));
    }
    if (p === '/api/backup/list' && M === 'GET') return send(res, 200, listBackupFiles(getSettings().backup.dir));
    if (p === '/api/backup/restore' && M === 'POST') {
      const inp = await readJson(req) || {};
      const s = getSettings();
      let file;
      if (inp.name) {
        if (!/^huishoudboekje_[\w.\-]+\.json$/.test(inp.name)) throw new AppError('invalid_backup');
        try { file = JSON.parse(fs.readFileSync(path.join(s.backup.dir, inp.name), 'utf8')); } catch (e) { throw new AppError('backup_not_found', inp.name, 404); }
      } else file = inp.content;
      let data = file;
      if (file && file.encrypted) {
        const keyBuf = inp.password ? deriveKey(inp.password, file.salt) : (file.salt === s.backup.salt && s.backup.key ? Buffer.from(s.backup.key, 'hex') : null);
        if (!keyBuf) return send(res, 401, { error: 'password_needed', needPassword: true });
        try { data = decrypt(file, keyBuf); } catch (e) { return send(res, 401, { error: 'wrong_password', needPassword: true }); }
      }
      if (inp.peek) return send(res, 200, data);
      importAll(data);
      return send(res, 200, { ok: true });
    }
    send(res, 404, { error: 'not_found' });
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch(e => {
      if (!(e instanceof AppError)) log(e);
      if (res.headersSent) return;
      if (e instanceof AppError) send(res, e.status, { error: e.code, detail: e.detail });
      else send(res, e.code === 'ENOENT' || e.code === 'EACCES' || e.code === 'EPERM' ? 400 : 500, { error: 'server', detail: String(e.message || e) });
    });
  });

  return {
    listen: () => new Promise(resolve => server.listen(port, host, () => { actualPort = server.address().port; resolve(actualPort); })),
    get port() { return actualPort; },
    backupOnExit: () => maybeAutoBackup('exit'),
    close: () => { clearInterval(timer); try { maybeAutoBackup('exit'); } catch (e) {} server.close(); try { db.close(); } catch (e) {} },
  };
}

module.exports = { createApp };

// Run on its own: node server.js  (useful for development or on a home server)
if (require.main === module) {
  const app = createApp({ dataDir: process.env.DATA_DIR || path.join(__dirname, 'data'), port: Number(process.env.PORT || 8765), host: process.env.HOST || '127.0.0.1' });
  app.listen().then(p => console.log(`Huishoudboekje is running at http://127.0.0.1:${p}`));
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { app.close(); process.exit(0); });
}
