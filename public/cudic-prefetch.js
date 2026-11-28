/* file: public/cudic-prefetch.js
 * what: warms the API for a game the pointer rests on in the gallery, so /view paints from cache instead of re-downloading the build.
 * invariants: public games only (no Authorization header), one request per id per page, never blocks or changes navigation.
 * see: lib/routes/games.js (ETag + Cache-Control on GET /api/games/:id), AGENTS.md 12b
 */
(function () {
  if (window.CudicPrefetch) return;

  var done = Object.create(null);
  var timer = 0;
  var pending = null;

  function apiBase() {
    try {
      if (typeof WS_URL !== 'undefined' && WS_URL) return WS_URL.replace(/^wss?:\/\//, 'https://');
    } catch (e) {}
    return '';
  }

  function warm(id) {
    if (!id || done[id]) return;
    done[id] = 1;
    var url = apiBase() + '/api/games/' + encodeURIComponent(id);
    try {
      // low priority: this must never compete with the page's own requests.
      fetch(url, { credentials: 'omit', priority: 'low' }).catch(function () {});
    } catch (e) {}
  }

  function idOf(el) {
    while (el && el !== document.body) {
      if (el.getAttribute) {
        var dataId = el.getAttribute('data-game-id') || el.getAttribute('data-id');
        if (dataId && /^[0-9a-f-]{20,}$/i.test(dataId)) return dataId;
        var href = el.getAttribute('href') || '';
        var m = /[?&]id=([0-9a-f-]{20,})/i.exec(href) || /\/g\/([0-9a-f-]{20,})/i.exec(href);
        if (m) return m[1];
      }
      el = el.parentNode;
    }
    return null;
  }

  document.addEventListener('pointerover', function (e) {
    var id = idOf(e.target);
    if (!id) return;
    pending = id;
    if (timer) clearTimeout(timer);
    // 120 ms: a pointer crossing the grid does not warm six games.
    timer = setTimeout(function () { if (pending) warm(pending); }, 120);
  }, true);

  document.addEventListener('pointercancel', function () {
    if (timer) { clearTimeout(timer); timer = 0; }
  }, true);

  window.CudicPrefetch = { warm: warm };
})();
