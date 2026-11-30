/* file: public/i18n.js
 * what: Cudic's translation layer. One JSON dictionary per language in
 *   /locales/<code>/<namespace>.json, a t() lookup with English fallback, and
 *   the stored preference: localStorage['cudic.lang'] is the answer and every
 *   change overwrites it.
 * invariants: no dependency, no framework, no per-language pages. setLang()
 *   rewrites the current document in place. English is the fallback for any
 *   missing key, then the key itself so a gap is visible instead of blank.
 *   Bump i18n.js?v= and LOCALE_V together when the dictionaries change shape.
 * see: plans/i18n.md
 */
(function () {
  if (window.CudicI18n) return;

  var KEY = 'cudic.lang';
  // Bump with i18n.js?v= whenever a dictionary gains or changes keys: the
  // per-language files are cached in localStorage under this version, so a
  // stale cache is how a page ends up showing raw keys like "gallery.title".
  var LOCALE_V = 'v3';
  var BASE = '/locales/';

  // Discord's model: one document, the language is a setting. Order matters —
  // the picker lists them in this order and waves 1–2 come first.
  var LANGS = [
    { code: 'en', name: 'English', dir: 'ltr' },
    { code: 'es', name: 'Español', dir: 'ltr' },
    { code: 'pt', name: 'Português', dir: 'ltr' },
    { code: 'fr', name: 'Français', dir: 'ltr' },
    { code: 'de', name: 'Deutsch', dir: 'ltr' },
    { code: 'pl', name: 'Polski', dir: 'ltr' },
    { code: 'nl', name: 'Nederlands', dir: 'ltr' },
    { code: 'it', name: 'Italiano', dir: 'ltr' },
    { code: 'ja', name: '日本語', dir: 'ltr' },
    { code: 'ko', name: '한국어', dir: 'ltr' },
    { code: 'zh-CN', name: '简体中文', dir: 'ltr' }
  ];

  var byCode = {};
  LANGS.forEach(function (l) { byCode[l.code.toLowerCase()] = l; });

  function baseOf(code) { return String(code || '').toLowerCase().split('-')[0]; }

  // 'pt-BR' -> 'pt', 'zh-cn' -> 'zh-CN', 'de-AT' -> 'de', 'xx' -> ''
  function normalize(code) {
    var c = String(code || '').trim().toLowerCase();
    if (!c) return '';
    if (byCode[c]) return byCode[c].code;
    var b = baseOf(c);
    for (var i = 0; i < LANGS.length; i++) {
      if (baseOf(LANGS[i].code) === b) return LANGS[i].code;
    }
    return '';
  }

  var dicts = {};   // dicts[lang][ns] = { 'nav.home': 'Home' }
  var fetchQ = {};  // dedupe identical requests
  var current = 'en';

  function readStore() {
    try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; }
  }
  function writeStore(code) {
    // A plain overwrite, never an append: the last choice is the choice.
    try { localStorage.setItem(KEY, code); } catch (e) {}
  }

  function cacheGet(lang, ns) {
    try {
      var raw = localStorage.getItem('cudic.i18n.' + LOCALE_V + '.' + lang + '.' + ns);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function cachePut(lang, ns, obj) {
    try { localStorage.setItem('cudic.i18n.' + LOCALE_V + '.' + lang + '.' + ns, JSON.stringify(obj)); } catch (e) {}
  }

  function namespaces() {
    var attr = document.documentElement.getAttribute('data-i18n-ns') || '';
    var list = ['common'];
    attr.split(',').forEach(function (ns) {
      ns = ns.trim();
      if (ns && ns !== 'common' && list.indexOf(ns) === -1) list.push(ns);
    });
    return list;
  }

  function loadNs(lang, ns) {
    if (dicts[lang] && dicts[lang][ns]) return Promise.resolve(dicts[lang][ns]);
    var cached = cacheGet(lang, ns);
    if (cached) {
      (dicts[lang] = dicts[lang] || {})[ns] = cached;
      return Promise.resolve(cached);
    }
    var id = lang + '/' + ns;
    if (fetchQ[id]) return fetchQ[id];
    // The version is part of the URL: force-cache would otherwise keep serving
    // the dictionary from before new keys were added, which shows raw keys.
    fetchQ[id] = fetch(BASE + lang + '/' + ns + '.json?v=' + LOCALE_V, { cache: 'force-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (obj) {
        delete fetchQ[id];
        if (!obj) return {};
        (dicts[lang] = dicts[lang] || {})[ns] = obj;
        cachePut(lang, ns, obj);
        return obj;
      });
    return fetchQ[id];
  }

  function loadAll(lang) {
    var list = namespaces();
    // English is always loaded as the fallback chain's second link.
    var jobs = [loadNs('en', 'common')];
    if (lang !== 'en') jobs.push(loadNs(lang, 'common'));
    list.forEach(function (ns) {
      if (ns === 'common') return;
      jobs.push(loadNs('en', ns));
      if (lang !== 'en') jobs.push(loadNs(lang, ns));
    });
    return Promise.all(jobs).then(function () { return lang; });
  }

  function lookup(lang, ns, key) {
    var d = dicts[lang] && dicts[lang][ns];
    return d && Object.prototype.hasOwnProperty.call(d, key) ? d[key] : undefined;
  }

  function pluralCat(n) {
    try { return new Intl.PluralRules(current).select(n); } catch (e) { return n === 1 ? 'one' : 'other'; }
  }

  function format(v, vars) {
    if (typeof v !== 'string') return null;
    return vars
      ? v.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? String(vars[k]) : m; })
      : v;
  }

  // t('nav.games'), t('score.count', { n: 3 }), plurals as { one, other }.
  // Searches every namespace the page declared, then English, then the key.
  function t(key, vars) {
    if (!key) return '';
    var list = namespaces();
    var val;
    for (var i = 0; i < list.length && val === undefined; i++) val = lookup(current, list[i], key);
    for (i = 0; i < list.length && val === undefined; i++) val = lookup('en', list[i], key);
    if (val === undefined) val = lookup('en', 'common', key);
    if (val === undefined) return key;
    if (val && typeof val === 'object') {
      var n = vars && (vars.n != null ? Number(vars.n) : vars.count != null ? Number(vars.count) : 0);
      var cat = pluralCat(n);
      val = val[cat] || val.other || val.one || '';
    }
    var out = format(val, vars);
    return out == null ? key : out;
  }

  // A page that only ships English prose still gets a translated rail and
  // account row. Those fragments then carry lang="<chosen>" so a screen reader
  // pronounces them correctly while the rest of the document stays English.
  function stampLang(el) {
    if (current === 'en') { if (el.hasAttribute('lang')) el.removeAttribute('lang'); return; }
    if (document.documentElement.lang !== current) el.setAttribute('lang', current);
  }

  function applyText(el) {
    // Prose pages carry a whole block (a paragraph with its links, a list item
    // with its code sample) in one dictionary value. The dictionaries are
    // same-origin files shipped with the site, not user input.
    var htmlKey = el.getAttribute('data-i18n-html');
    if (htmlKey) {
      var html = t(htmlKey);
      if (html && html !== htmlKey) { el.innerHTML = html; stampLang(el); }
    }
    var key = el.getAttribute('data-i18n');
    if (key) { el.textContent = t(key); stampLang(el); }
    var title = el.getAttribute('data-i18n-title');
    if (title) { var s = t(title); el.setAttribute('title', s); if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', s); stampLang(el); }
    var aria = el.getAttribute('data-i18n-aria');
    if (aria) { el.setAttribute('aria-label', t(aria)); stampLang(el); }
    var ph = el.getAttribute('data-i18n-ph');
    if (ph) { el.setAttribute('placeholder', t(ph)); stampLang(el); }
  }

  function apply(root) {
    var scope = root || document;
    // The tab title keeps its English text in <title>; the page points at a
    // key instead so the markup stays readable and the title still follows.
    var pageTitleKey = document.documentElement.getAttribute('data-i18n-page-title');
    if (pageTitleKey) {
      var pageTitle = t(pageTitleKey);
      if (pageTitle && pageTitle !== pageTitleKey) document.title = pageTitle;
    }
    if (scope.nodeType === 1 && scope.hasAttribute && scope.hasAttribute('data-i18n')) applyText(scope);
    var els = scope.querySelectorAll ? scope.querySelectorAll('[data-i18n],[data-i18n-html],[data-i18n-title],[data-i18n-aria],[data-i18n-ph]') : [];
    for (var i = 0; i < els.length; i++) applyText(els[i]);
    // Custom dropdowns copy their <option> text once, at build time.
    if (scope.querySelectorAll) {
      var sels = scope.querySelectorAll('select[data-csel]');
      for (var j = 0; j < sels.length; j++) {
        if (sels[j]._cselPaint) try { sels[j]._cselPaint(); } catch (e) {}
      }
    }
    return scope;
  }

  // The account mirrors the device preference when its endpoint is live. The
  // key stays the source of truth either way.
  function syncAccount(lang) {
    if (!window.CUDIC_I18N_SYNC) return;
    try {
      var tok = window.currentToken || '';
      if (!tok) return;
      var host = (typeof WS_URL !== 'undefined' && WS_URL) ? WS_URL.replace(/^wss?:\/\//, 'https://')
        : (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? '' : 'https://glox-o7rr.onrender.com';
      fetch(host + '/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok },
        body: JSON.stringify({ language: lang })
      }).catch(function () {});
    } catch (e) {}
  }

  // True when this document has a dictionary for its own body. A page that is
  // still English must not claim the chosen language: <html lang="de"> around
  // English prose makes screen readers mispronounce the page and spoils
  // hyphenation and spellcheck. Its translated chrome is stamped instead.
  function pageTranslated() {
    var de = document.documentElement;
    return !!(de.getAttribute('data-i18n-ns') || de.getAttribute('data-i18n-page-title'));
  }

  function paintChrome(lang) {
    document.documentElement.lang = (lang === 'en' || pageTranslated()) ? lang : 'en';
    var l = byCode[lang.toLowerCase()];
    document.documentElement.dir = (l && l.dir) || 'ltr';
  }

  // Public: change the language on the page that is already open.
  function setLang(code, opts) {
    opts = opts || {};
    var want = normalize(code) || 'en';
    if (want === current && !opts.force) { if (!opts.quiet) writeStore(want); return Promise.resolve(want); }
    if (!opts.quiet) writeStore(want);
    current = want;
    paintChrome(want);
    // ?lang= wins on load, so a link that still says the old code would send
    // the next reload (or a copied URL) back to the previous language. Keep
    // the address bar in step with the choice; no reload, no new URL.
    if (!opts.quiet) {
      try {
        var u = new URL(location.href);
        if (u.searchParams.has('lang')) {
          u.searchParams.set('lang', want);
          history.replaceState(null, '', u.pathname + u.search + u.hash);
        }
      } catch (e) {}
    }
    return loadAll(want).then(function () {
      apply(document);
      try {
        document.dispatchEvent(new CustomEvent('cudic:lang', { detail: { lang: want } }));
      } catch (e) {}
      if (!opts.quiet) syncAccount(want);
      return want;
    });
  }

  // Number and date helpers, so pages never hand-roll a format.
  function n(value, opts) {
    try { return new Intl.NumberFormat(current, opts).format(Number(value) || 0); } catch (e) { return String(value); }
  }
  function d(value, opts) {
    try { return new Intl.DateTimeFormat(current, opts || { dateStyle: 'medium' }).format(value instanceof Date ? value : new Date(value)); } catch (e) { return ''; }
  }

  function picker() {
    var old = document.getElementById('cudicLangPicker');
    if (old) { old.remove(); return; }
    var wrap = document.createElement('div');
    wrap.id = 'cudicLangPicker';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', t('common.language'));
    if (current !== 'en') wrap.setAttribute('lang', current);
    wrap.style.cssText = 'position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:20px';
    var list = LANGS.map(function (l) {
      var on = l.code === current;
      return '<button type="button" data-lang="' + l.code + '" style="display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;text-align:left;background:' +
        (on ? 'var(--signal-tint,rgba(255,140,26,.14))' : 'transparent') + ';border:1px solid ' + (on ? 'var(--signal,#ff8c1a)' : 'var(--line,#2a2d35)') +
        ';border-radius:8px;padding:10px 12px;color:var(--text-primary,#f2f2f2);font:inherit;cursor:pointer">' +
        '<span lang="' + l.code + '">' + (on ? '✓ ' : '') + l.name + '</span><code style="opacity:.55;font-size:12px">' + l.code + '</code></button>';
    }).join('');
    wrap.innerHTML = '<div style="width:min(440px,100%);max-height:80vh;overflow:auto;background:var(--panel,#16181d);border:1px solid var(--line,#2a2d35);border-radius:12px;padding:16px">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">' +
      '<strong style="font-size:15px">' + t('common.language') + '</strong>' +
      '<button type="button" data-close style="background:none;border:0;color:var(--text-tertiary,#8b8f98);font-size:20px;cursor:pointer" aria-label="Close">×</button></div>' +
      '<div style="display:flex;flex-direction:column;gap:6px">' + list + '</div>' +
      '<div style="margin-top:12px;font-size:12px;color:var(--text-tertiary,#8b8f98)">' + t('common.preview') + '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap || e.target.closest('[data-close]')) { wrap.remove(); return; }
      var b = e.target.closest('[data-lang]');
      if (!b) return;
      setLang(b.getAttribute('data-lang')).then(function () { wrap.remove(); });
    });
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { wrap.remove(); document.removeEventListener('keydown', esc); }
    });
  }

  // Resolve once at load: ?lang= wins (and is persisted), then the stored key,
  // then the browser, then English.
  var qsLang = '';
  try { qsLang = new URLSearchParams(location.search).get('lang') || ''; } catch (e) {}
  var start = normalize(qsLang) || normalize(readStore()) || normalize((navigator.languages && navigator.languages[0]) || navigator.language) || 'en';
  if (qsLang && normalize(qsLang)) writeStore(start);
  current = start;
  paintChrome(start);

  var ready = loadAll(start).then(function () {
    apply(document);
    try { document.dispatchEvent(new CustomEvent('cudic:lang', { detail: { lang: start } })); } catch (e) {}
    return start;
  });

  // Another tab changed the language: follow it here, without writing back.
  window.addEventListener('storage', function (e) {
    if (e.key === KEY && e.newValue) setLang(e.newValue, { quiet: true });
  });

  window.CudicI18n = {
    ready: function () { return ready; },
    t: t,
    n: n,
    d: d,
    apply: apply,
    setLang: setLang,
    picker: picker,
    normalize: normalize,
    get lang() { return current; },
    languages: LANGS,
    langName: function (code) { return (byCode[String(code || '').toLowerCase()] || {}).name || code; }
  };
})();
