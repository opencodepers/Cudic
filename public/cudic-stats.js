/* file: public/cudic-stats.js
 * what: the player's stats overlay — FPS, frame time, 1% low, canvas resolution, GPU, heap and the game's own load timings, toggled with Alt+Shift+S.
 * invariants: runs inside the sandboxed game document; its UI lives in a shadow root so game CSS cannot restyle it, and pointer-events stay off so it never eats a click. Never touches the account token.
 * see: public/run.html (boots it and fills __CUDIC_PERF), public/view.html (forwards the shortcut), public/docs.html#perf
 */
(function () {
  if (window.CudicStats) return;

  var perf = window.__CUDIC_PERF || {};
  var samples = [];       // frame times in ms, newest last (120 max)
  var frames = 0;
  var windowStart = 0;
  var fps = 0;
  var lowFps = 0;
  var firstFrameAt = 0;
  var raf = 0;
  var timer = 0;
  var visible = false;
  var host = null;
  var root = null;
  var rowEls = {};
  var rows = [];

  function now() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }

  function bytes(n) {
    n = Number(n) || 0;
    if (!n) return '—';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function ms(n) {
    if (!n && n !== 0) return '—';
    return n < 10 ? n.toFixed(1) + ' ms' : Math.round(n) + ' ms';
  }

  // ── Frame sampling ───────────────────────────────────────────────────
  // One callback per frame, no work beyond an increment: cheap enough to
  // leave running beside a game that owns the same rAF queue.
  var lastT = 0;
  var avgMs = 0;
  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (!firstFrameAt) firstFrameAt = Date.now();
    if (!windowStart) { windowStart = t; lastT = t; frames = 0; return; }
    var dt = t - lastT;
    lastT = t;
    frames++;
    samples.push(dt);
    if (samples.length > 120) samples.shift();
    if (t - windowStart >= 500) {
      fps = Math.round((frames * 1000) / (t - windowStart));
      frames = 0;
      windowStart = t;
      var total = 0;
      for (var i = 0; i < samples.length; i++) total += samples[i];
      avgMs = samples.length ? total / samples.length : 0;
      var sorted = samples.slice().sort(function (a, b) { return b - a; });
      // 1% low: the worst frame in the last ~2 s of samples, expressed as fps.
      var worst = sorted[Math.max(0, Math.ceil(sorted.length * 0.01) - 1)] || 16.7;
      lowFps = worst > 0 ? Math.round(1000 / worst) : 0;
      if (visible) paint();
    }
  }

  // ── Readings ─────────────────────────────────────────────────────────
  function gameCanvas() {
    return document.querySelector('canvas') || null;
  }

  function canvasText() {
    var c = gameCanvas();
    if (!c) return 'none';
    var w = c.width || 0, h = c.height || 0;
    var n = document.querySelectorAll('canvas').length;
    return w + '×' + h + (n > 1 ? ' (+' + (n - 1) + ')' : '');
  }

  function gpuText() {
    var c = gameCanvas();
    if (!c) return 'no canvas';
    var gl = null;
    try { gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'); } catch (e) {}
    if (!gl) return 'no WebGL';
    try {
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        var name = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        if (name) {
          var clean = String(name).replace(/^ANGLE \((.*)\)$/, '$1');
          // A line that simply stops mid-word reads like a bug; say so.
          return clean.length > 46 ? clean.slice(0, 45) + '…' : clean;
        }
      }
    } catch (e) {}
    return 'unavailable';
  }

  // CudicPerf's preset is the number that explains the others: a game that
  // stepped down to 'low' and still reports 20 fps is not going to recover.
  function presetText() {
    var p = window.CudicPerf;
    if (!p || !p.quality) return '—';
    var ratio = Number(p.ratio) || 0;
    return p.quality + (p.auto ? '' : ' · pinned') + (ratio ? ' · ' + ratio.toFixed(2) + '×' : '');
  }

  function heapText() {
    var m = window.performance && performance.memory;
    if (!m || !m.usedJSHeapSize) return '—';
    return (m.usedJSHeapSize / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function bootRows() {
    var t = perf;
    return [
      ['payload', (t.payloadBytes ? bytes(t.payloadBytes) : '—') + (t.wireBytes ? ' · ' + bytes(t.wireBytes) + ' wire' : '')],
      ['parse', ms(t.jsonMs)],
      ['decode', ms(t.encodeMs)],
      ['rewrite', ms(t.rewriteMs)],
      ['first frame', firstFrameAt && t.recvAt ? ms(firstFrameAt - t.recvAt) : '—'],
    ];
  }

  // ── UI ───────────────────────────────────────────────────────────────
  var ROWS = [
    ['fps', 'fps'],
    ['low', '1% low'],
    ['frame', 'frame'],
    ['quality', 'quality'],
    ['canvas', 'canvas'],
    ['dpr', 'pixel ratio'],
    ['gpu', 'gpu'],
    ['heap', 'js heap'],
    ['payload', 'payload'],
    ['parse', 'json parse'],
    ['decode', 'asset decode'],
    ['rewrite', 'html rewrite'],
    ['first', 'first frame'],
  ];

  function labelFor(key) {
    for (var i = 0; i < ROWS.length; i++) if (ROWS[i][0] === key) return ROWS[i][1];
    return key;
  }

  function build() {
    if (host) return;
    host = document.createElement('div');
    host.setAttribute('data-cudic-stats', '');
    host.style.cssText = 'all:initial;position:fixed;top:10px;left:10px;z-index:2147483647;pointer-events:none';
    root = host.attachShadow({ mode: 'open' });
    var style = document.createElement('style');
    style.textContent = [
      '.card{font:11px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#e8e4d8;background:rgba(8,9,12,.94);border:1px solid rgba(255,255,255,.16);border-radius:6px;padding:9px 11px 7px;min-width:252px;max-width:320px;box-shadow:0 8px 28px rgba(0,0,0,.45);backdrop-filter:blur(6px)}',
      '.hd{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:6px;letter-spacing:.14em;text-transform:uppercase;color:#b8f23a;font-size:10px}',
      '.hd b{font-weight:700}',
      '.hd i{font-style:normal;color:#8d8a80;letter-spacing:.04em;text-transform:none;font-size:10px}',
      '.r{display:flex;justify-content:space-between;gap:14px;white-space:nowrap}',
      '.r span:first-child{color:#8d8a80}',
      '.r span:last-child{color:#f2efe6;font-variant-numeric:tabular-nums;max-width:178px;overflow:hidden;text-overflow:ellipsis}',
      '.ft{margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,.1);color:#6f6d66;font-size:10px}',
      '.game{color:#c9c5b8;margin-bottom:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}'
    ].join('');
    var card = document.createElement('div');
    card.className = 'card';
    var hd = document.createElement('div');
    hd.className = 'hd';
    var title = document.createElement('b');
    title.textContent = 'Stats';
    var close = document.createElement('i');
    close.textContent = 'Alt+Shift+S';
    hd.appendChild(title);
    hd.appendChild(close);
    card.appendChild(hd);
    if (perf.title) {
      var g = document.createElement('span');
      g.className = 'game';
      g.textContent = String(perf.title);
      card.appendChild(g);
    }
    ROWS.forEach(function (row) {
      var line = document.createElement('div');
      line.className = 'r';
      var k = document.createElement('span');
      k.textContent = labelFor(row[0]);
      var v = document.createElement('span');
      v.textContent = '—';
      line.appendChild(k);
      line.appendChild(v);
      card.appendChild(line);
      rowEls[row[0]] = v;
    });
    var ft = document.createElement('div');
    ft.className = 'ft';
    ft.textContent = 'Cudic · Alt+Shift+S hides this';
    card.appendChild(ft);
    root.appendChild(style);
    root.appendChild(card);
    (document.body || document.documentElement).appendChild(host);
  }

  function set(key, value) {
    if (rowEls[key]) rowEls[key].textContent = value;
  }

  function paint() {
    if (!host) return;
    set('fps', fps ? fps + ' fps' : '—');
    set('low', lowFps ? lowFps + ' fps' : '—');
    set('frame', avgMs ? avgMs.toFixed(1) + ' ms' : '—');
    set('quality', presetText());
    set('canvas', canvasText());
    set('dpr', (window.devicePixelRatio || 1).toFixed(2) + '×');
    set('gpu', gpuText());
    set('heap', heapText());
    var boot = bootRows();
    set('payload', boot[0][1]);
    set('parse', boot[1][1]);
    set('decode', boot[2][1]);
    set('rewrite', boot[3][1]);
    set('first', boot[4][1]);
  }

  function show() {
    if (!document.body && !document.documentElement) return;
    build();
    visible = true;
    host.style.display = '';
    // Sampling starts when the overlay opens: a closed overlay has no reason
    // to take a callback every frame of the game's own budget. CudicPerf is
    // already measuring, so the first paint is real rather than empty.
    if (window.CudicPerf) { fps = CudicPerf.fps || 0; lowFps = CudicPerf.low || 0; }
    if (!raf) { samples = []; windowStart = 0; lastT = 0; raf = requestAnimationFrame(loop); }
    paint();
    if (!timer) timer = setInterval(function () { if (visible) paint(); }, 500);
  }

  function hide() {
    visible = false;
    if (host) host.style.display = 'none';
    if (timer) { clearInterval(timer); timer = 0; }
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function toggle() {
    if (visible) hide(); else show();
  }

  // One frame is sampled at boot so the "first frame" row has its moment;
  // after that the loop only runs while the overlay is open.
  requestAnimationFrame(function () { if (!firstFrameAt) firstFrameAt = Date.now(); });

  window.addEventListener('keydown', function (e) {
    if (!e.altKey || !e.shiftKey) return;
    if (e.code !== 'KeyS' && String(e.key).toLowerCase() !== 's') return;
    e.preventDefault();
    e.stopPropagation();
    toggle();
  }, true);

  // The parent page forwards the same shortcut, because when the game has
  // focus the page itself never sees the keydown.
  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.type === 'cudic-stats-toggle') toggle();
  });

  window.CudicStats = { show: show, hide: hide, toggle: toggle, isOpen: function () { return visible; } };
})();
