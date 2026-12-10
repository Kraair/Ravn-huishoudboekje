// Internationalisation: translation lookup, language selection and locale-aware formatting.
// Translations live in /locales/<lang>.js (loaded as plain scripts so the app also works from file://).

const LOCALE_TAGS = { nl: 'nl-NL', en: 'en-IE' };
const LANGUAGES = Object.keys(LOCALE_TAGS);
const I18N = { lang: 'en' };
const range = n => [...Array(n).keys()];

// Formatters and month names, rebuilt whenever the language changes.
let eur, eur0, MONTHS, MONTHS_FULL, DEC_SEP;

function detectLang() {
  try { const saved = localStorage.getItem('hb-lang'); if (saved && HB_LOCALES[saved]) return saved; } catch (e) {}
  const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
  return nav.toLowerCase().startsWith('nl') ? 'nl' : 'en';
}

function setLang(lang, persist) {
  I18N.lang = HB_LOCALES[lang] ? lang : 'en';
  if (persist) { try { localStorage.setItem('hb-lang', I18N.lang); } catch (e) {} }
  const tag = LOCALE_TAGS[I18N.lang];
  document.documentElement.lang = I18N.lang;
  eur = new Intl.NumberFormat(tag, { style: 'currency', currency: 'EUR' });
  eur0 = new Intl.NumberFormat(tag, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const monthNames = opts => range(12).map(i => new Intl.DateTimeFormat(tag, opts).format(new Date(2026, i, 15)).replace(/\.$/, ''));
  MONTHS = monthNames({ month: 'short' });
  MONTHS_FULL = monthNames({ month: 'long' });
  DEC_SEP = (1.5).toLocaleString(tag).charAt(1);
  if (window.desktop && window.desktop.setLanguage) window.desktop.setLanguage(I18N.lang);
}

const lookup = (dict, key) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), dict);

// t('key.path', { name: 'x', n: 2 }) – {placeholders} are replaced; objects with one/other are plurals chosen by n.
function t(key, params) {
  let s = lookup(HB_LOCALES[I18N.lang], key);
  if (s == null) s = lookup(HB_LOCALES.en, key);
  if (s == null) return key;
  if (typeof s === 'object' && params && 'n' in params) s = params.n === 1 ? s.one : s.other;
  if (typeof s !== 'string') return key;
  return params ? s.replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? params[k] : m)) : s;
}

const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
const fmtDate = iso => (iso ? new Intl.DateTimeFormat(LOCALE_TAGS[I18N.lang], { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso + 'T12:00:00')) : '');
const fmtDateShort = iso => new Intl.DateTimeFormat(LOCALE_TAGS[I18N.lang], { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso + 'T12:00:00'));

setLang(detectLang());
