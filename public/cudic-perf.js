/* file: public/cudic-perf.js
 * what: frame-budget helper for games — CudicPerf picks a quality preset, hands the game the pixel ratio to draw at, and steps the preset down when the measured frame rate collapses.
 * invariants: injected into the sandboxed player frame before the game's own scripts; reads only navigator/performance and never posts to the parent, so nothing about the run leaves the frame. It never resizes a canvas by itself — the game calls fit() — and it only ever downgrades, because an automatic upgrade oscillates.
 * see: public/docs.html#perf-api, public/run.html, public/cudic-stats.js, public/cudic.d.ts
 */
(function () {
  if (window.CudicPerf) return;

  // A preset is a pixel budget, not a look. `scale` is the fraction of the
  // device's own pixels a game should draw and `max` caps it, so a 3× phone
  // never asks for three times the pixels of a desktop. Which effects the
  // preset turns off is the game's call — it reads `quality` for that.
  var PRESETS = {
    high: { scale: 1, max: 2 },
    balanced: { scale: 0.85, max: 1.25 },
    low: { scale: 0.65, max: 1 }
  };
  var ORDER = ['low', 'balanced', 'high'];
  // Slow enough to matter, for long enough not to be a single stutter.
  var SLOW_FPS = 45;
  var SLOW_WINDOWS = 3;
  var WARMUP_MS = 3000;

  var listeners = { quality: [], sample: [] };
  var quality = 'high';
  var pinned = false;      // a game chose the preset; stop second-guessing it
  var fps = 0;
  var low = 0;
  var samples = [];        // frame times in ms, newest last
  var slow = 0;
  var startedAt = now();
  var lastT = 0;
  var windowStart = 0;
  var frames = 0;

  function now() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }

  function clamp(n, lo, hi) {
    return n < lo ? lo : (n > hi ? hi : n);
  }

  function ratioFor(name) {
    var preset = PRESETS[name] || PRESETS.high;
    var dpr = Number(window.devicePixelRatio) || 1;
    return clamp(Math.round(dpr * preset.scale * 100) / 100, 0.5, preset.max);
  }

  // What this device can plausibly do, before a single frame is drawn. Held
  // conservative where the signal is missing: an unknown core count is a
  // mid-range machine, not a fast one.
  function guessDevice() {
    var nav = window.navigator || {};
    var conn = nav.connection || nav.mozConnection || nav.webkitConnection || {};
    if (conn.saveData) return 'low';
    var cores = Number(nav.hardwareConcurrency) || 4;
    var mem = Number(nav.deviceMemory) || 4;
    var dpr = Number(window.devicePixelRatio) || 1;
    if (cores <= 2 || mem <= 2) return 'low';
    if (dpr >= 2.5 && cores <= 4) return 'balanced';
    if (cores <= 4 && mem <= 4) return 'balanced';
    return 'high';
  }

  function emit(type, payload) {
    (listeners[type] || []).slice().forEach(function (fn) {
      try { fn(payload); }
      catch (e) { setTimeout(function () { throw e; }, 0); }
    });
  }

  function setQuality(name, from) {
    if (!PRESETS[name] || name === quality) return quality;
    quality = name;
    pinned = from === 'game';
    slow = 0;
    emit('quality', { quality: quality, ratio: ratioFor(quality), source: pinned ? 'game' : 'auto' });
    return quality;
  }

  function stepDown() {
    var i = ORDER.indexOf(quality);
    if (i <= 0) return false;
    setQuality(ORDER[i - 1], 'auto');
    return true;
  }

  // One callback per frame, and no DOM work: a game already owns a rAF loop
  // and this must not be the reason it stutters.
  function loop(t) {
    requestAnimationFrame(loop);
    if (document.hidden) {
      // A backgrounded tab is not a slow game; drop the window entirely.
      windowStart = 0;
      slow = 0;
      return;
    }
    if (!windowStart) { windowStart = t; lastT = t; frames = 0; return; }
    var dt = t - lastT;
    lastT = t;
    frames++;
    if (dt > 0 && dt < 1000) samples.push(dt);
    if (samples.length > 120) samples.shift();
    if (t - windowStart < 1000) return;

    fps = Math.round((frames * 1000) / (t - windowStart));
    frames = 0;
    windowStart = t;
    var total = 0;
    for (var i = 0; i < samples.length; i++) total += samples[i];
    var sorted = samples.slice().sort(function (a, b) { return b - a; });
    var worst = sorted[Math.max(0, Math.ceil(sorted.length * 0.01) - 1)] || 0;
    low = worst > 0 ? Math.round(1000 / worst) : 0;
    emit('sample', { fps: fps, low: low, quality: quality, ratio: ratioFor(quality) });

    if (pinned) return;
    if (now() - startedAt < WARMUP_MS) return;
    // Three slow seconds in a row drop one preset. No way back up: a preset
    // that flaps between high and low every few seconds is worse than low.
    if (fps && fps < SLOW_FPS) {
      slow++;
      if (slow >= SLOW_WINDOWS) {
        slow = 0;
        stepDown();
      }
    } else {
      slow = 0;
    }
  }

  function fit(canvas, opts) {
    if (!canvas || !canvas.getContext) return null;
    opts = opts || {};
    var ratio = Number(opts.ratio) > 0 ? Number(opts.ratio) : ratioFor(quality);
    var w = Number(opts.width) > 0 ? Number(opts.width) : (canvas.clientWidth || canvas.width || 300);
    var h = Number(opts.height) > 0 ? Number(opts.height) : (canvas.clientHeight || canvas.height || 150);
    var cw = Math.max(1, Math.round(w * ratio));
    var ch = Math.max(1, Math.round(h * ratio));
    // Assigning either dimension clears the canvas, so only write when it
    // actually changed — a game calling fit() every frame stays cheap.
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    return { width: cw, height: ch, ratio: ratio };
  }

  function on(type, fn) {
    if (!listeners[type]) listeners[type] = [];
    listeners[type].push(fn);
    return function () { off(type, fn); };
  }

  function off(type, fn) {
    var arr = listeners[type] || [];
    var i = arr.indexOf(fn);
    if (i !== -1) arr.splice(i, 1);
  }

  var api = {
    version: 1,
    /** 'high' | 'balanced' | 'low' | 'auto' — auto returns control to the tuner. */
    setQuality: function (name) {
      if (name === 'auto') {
        pinned = false;
        slow = 0;
        emit('quality', { quality: quality, ratio: ratioFor(quality), source: 'auto' });
        return quality;
      }
      return setQuality(name, 'game');
    },
    /** Sizes a canvas backing store to its CSS box × the chosen ratio. */
    fit: fit,
    on: on,
    off: off,
    /** The ratio a game should render at right now, for its own canvas math. */
    get ratio() { return ratioFor(quality); },
    get presets() { return { high: ratioFor('high'), balanced: ratioFor('balanced'), low: ratioFor('low') }; }
  };

  // fps/low/quality/auto are read every frame by games, so they are getters
  // over the sampler's own numbers rather than copies taken at boot — a copy
  // would freeze at boot and report a preset that never changes.
  Object.defineProperty(api, 'fps', { enumerable: true, get: function () { return fps; } });
  Object.defineProperty(api, 'low', { enumerable: true, get: function () { return low; } });
  Object.defineProperty(api, 'quality', { enumerable: true, get: function () { return quality; } });
  Object.defineProperty(api, 'auto', { enumerable: true, get: function () { return !pinned; } });

  quality = guessDevice();
  window.CudicPerf = api;
  requestAnimationFrame(loop);
})();
