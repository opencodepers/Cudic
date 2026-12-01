/* file: public/next.js
 * what: The Next workspace shell — feature index, search/filter, stage renderer, deep links and delegated actions.
 * invariants: the stage is the only place a specimen renders; actions live on the feature object, never in this file.
 * see: public/next-core.js, public/next-chat.js, public/next-server.js.
 */
(function () {
  'use strict';

  var NX = window.CudicNext;
  var stage = NX.stage = document.getElementById('nxStage');
  var index = document.getElementById('nxIndex');
  var empty = document.getElementById('nxEmpty');
  var search = document.getElementById('nxSearch');
  var jump = document.getElementById('nxJump');
  var reset = document.getElementById('nxReset');
  var e = NX.esc;
  var tx = NX.tx;
  // Specimen copy lives in the data objects (next-chat.js, next-server.js), so a
  // missing dictionary entry falls back to the English the specimen shipped with.
  function specTx(feature, field, fallback) {
    var key = 'nc.' + feature.id + '.' + field;
    var hit = tx(key);
    return hit === key ? fallback : hit;
  }
  function groupTx(name) {
    var key = 'nc.group.' + String(name).toLowerCase();
    var hit = tx(key);
    return hit === key ? name : hit;
  }
  var chevronLeft = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m15 18-6-6 6-6"/></svg>';
  var chevronRight = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9 18 6-6-6-6"/></svg>';
  var features = NX.visibleFeatures();
  var filter = 'all';
  var query = '';
  var active = '';
  var commentsHost = document.getElementById('nxComments');
  var commentsCache = {};
  var commentsLoading = {};
  var commentsError = {};
  var commentRequests = {};
  var commentDrafts = {};
  var session = null;
  var sessionKnown = false;

  function apiHost() {
    return (typeof WS_URL !== 'undefined' && WS_URL) ? WS_URL.replace(/^wss?:\/\//, 'https://') : '';
  }

  function initials(name) {
    var parts = String(name || '?').trim().split(/\s+/);
    return parts.slice(0, 2).map(function (part) { return part.charAt(0); }).join('').toUpperCase() || '?';
  }

  function formatWhen(value) {
    var when = new Date(value);
    if (!value || isNaN(when.getTime())) return '';
    try {
      return when.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    } catch (err) {
      return when.toLocaleString();
    }
  }

  function commentListHtml(comments) {
    if (!comments.length) return '<p class="nx-comments-empty">' + e(tx('next.noComments')) + '</p>';
    return comments.map(function (comment) {
      var name = comment.display_name || tx('next.someone');
      var avatar = comment.avatar_url && /^https?:\/\//i.test(String(comment.avatar_url))
        ? '<img src="' + e(comment.avatar_url) + '" alt="" loading="lazy">'
        : e(initials(name));
      return '<article class="nx-comment">'
        + '<span class="nx-ava">' + avatar + '</span>'
        + '<div class="nx-comment-main"><div class="nx-comment-head"><b>' + e(name) + '</b>'
        + '<time datetime="' + e(comment.created_at) + '">' + e(formatWhen(comment.created_at)) + '</time></div>'
        + '<p class="nx-comment-body">' + e(comment.body) + '</p></div></article>';
    }).join('');
  }

  function commentFormHtml(feature) {
    if (!sessionKnown) return '<div class="nx-comments-signin" role="status">' + e(tx('next.checkingSignIn')) + '</div>';
    if (!session) {
      var back = '/next#' + feature.id;
      return '<div class="nx-comments-signin">' + e(tx('next.signInToComment')) + ' <a href="/login?next=' + encodeURIComponent(back) + '">' + e(tx('next.signIn')) + '</a></div>';
    }
    return '<div class="nx-comments-form">'
      + '<label class="nx-sr" for="nxCommentBody">' + e(tx('next.commentOn', { title: feature.title })) + '</label>'
      + '<textarea class="nx-textarea" id="nxCommentBody" maxlength="600" rows="3" placeholder="' + e(tx('next.commentPh')) + '">' + e(commentDrafts[feature.id] || '') + '</textarea>'
      + '<div class="nx-comments-actions"><span class="nx-comments-hint" id="nxCommentMsg" aria-live="polite">' + e(tx('next.signedIn')) + '</span>'
      + '<button class="nx-action primary" id="nxCommentSend" type="button">' + e(tx('next.postComment')) + '</button></div></div>';
  }

  function renderComments(featureId) {
    if (!commentsHost) return;
    var feature = NX.byId(featureId);
    if (!feature) { commentsHost.replaceChildren(); return; }
    var cached = commentsCache[featureId];
    var count = cached ? cached.length : 0;
    var list;
    if (cached) list = commentListHtml(cached);
    else if (commentsError[featureId]) {
      list = '<p class="nx-comments-empty is-error">' + e(commentsError[featureId])
        + ' <button type="button" class="nx-action quiet" data-comment-retry>' + e(tx('next.tryAgain')) + '</button></p>';
    } else list = '<p class="nx-comments-empty">' + e(tx('next.loadingComments')) + '</p>';
    commentsHost.innerHTML = '<div class="nx-comments-head"><div><h3 id="nxCommentsTitle">' + e(tx('next.comments')) + '</h3>'
      + '<p>' + e(tx('next.commentsSub')) + '</p></div>'
      + '<span class="nx-badge" id="nxCommentCount">' + (cached ? e(count === 1 ? tx('next.commentsOne') : tx('next.commentsOther', { n: count })) : '…') + '</span></div>'
      + commentFormHtml(feature)
      + '<div class="nx-comment-list" id="nxCommentList">' + list + '</div>';
  }

  function loadComments(featureId) {
    if (!featureId || commentsLoading[featureId]) return;
    var request = (commentRequests[featureId] || 0) + 1;
    commentRequests[featureId] = request;
    commentsLoading[featureId] = true;
    delete commentsError[featureId];
    if (active === featureId) renderComments(featureId);
    fetch(apiHost() + '/api/next/comments?feature=' + encodeURIComponent(featureId))
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          return { ok: response.ok, data: data || {} };
        });
      })
      .then(function (out) {
        if (commentRequests[featureId] !== request) return;
        delete commentsLoading[featureId];
        if (!out.ok) commentsError[featureId] = out.data.text || out.data.error || tx('next.commentsFailed');
        else commentsCache[featureId] = Array.isArray(out.data.comments) ? out.data.comments : [];
        if (active === featureId) renderComments(featureId);
      })
      .catch(function () {
        if (commentRequests[featureId] !== request) return;
        delete commentsLoading[featureId];
        commentsError[featureId] = tx('next.commentsFailedConn');
        if (active === featureId) renderComments(featureId);
      });
  }

  function ensureComments(featureId) {
    if (commentsCache[featureId] || commentsLoading[featureId] || commentsError[featureId]) return;
    loadComments(featureId);
  }

  function postComment(featureId) {
    var input = document.getElementById('nxCommentBody');
    var message = document.getElementById('nxCommentMsg');
    var button = document.getElementById('nxCommentSend');
    if (!input || !session || !session.access_token) return;
    var text = input.value.trim();
    if (!text) {
      if (message) { message.textContent = tx('next.writeFirst'); message.classList.add('is-error'); }
      input.focus();
      return;
    }
    if (button) { button.disabled = true; button.textContent = tx('next.posting'); }
    if (message) { message.textContent = tx('next.posting'); message.classList.remove('is-error'); }
    fetch(apiHost() + '/api/next/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + session.access_token },
      body: JSON.stringify({ feature_id: featureId, body: text }),
    })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          return { ok: response.ok, data: data || {} };
        });
      })
      .then(function (out) {
        if (!out.ok || out.data.error) throw new Error(out.data.text || out.data.error || tx('next.commentFailed'));
        if (out.data.comment) {
          commentsCache[featureId] = [out.data.comment].concat(commentsCache[featureId] || []);
          delete commentDrafts[featureId];
          if (active === featureId) renderComments(featureId);
          NX.toast(tx('next.commentPosted'));
        }
      })
      .catch(function (err) {
        if (active !== featureId) return;
        var msg = document.getElementById('nxCommentMsg');
        var btn = document.getElementById('nxCommentSend');
        if (msg) { msg.textContent = err.message || tx('next.commentFailed'); msg.classList.add('is-error'); }
        if (btn) { btn.disabled = false; btn.textContent = tx('next.postComment'); }
      });
  }

  function initSession() {
    var ready;
    try { ready = typeof getSession === 'function' ? getSession() : null; }
    catch (err) { ready = null; }
    Promise.resolve(ready).then(function (value) {
      session = value || null;
      sessionKnown = true;
      if (active) renderComments(active);
    }).catch(function () {
      session = null;
      sessionKnown = true;
      if (active) renderComments(active);
    });
  }

  function sideLabel(feature) { return feature.side === 'chat' ? tx('next.sideChat') : tx('next.sideServer'); }

  function isVisible(id) {
    return features.some(function (feature) { return feature.id === id; });
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  // The intro lines carry live counts, so they are painted here with their
  // spans intact: next-slate.js keeps updating the slate numbers inside them.
  function renderShellText() {
    var total = features.length;
    var chat = features.filter(function (feature) { return feature.side === 'chat'; }).length;
    var status = document.getElementById('nxStatusLine');
    if (status) status.innerHTML = NX.htmlTx('next.statusLine', { models: '<span id="nxModelCount">' + total + '</span>', slate: '<span id="nxSlateTop">61</span>' });
    var lede = document.getElementById('nxLede');
    if (lede) lede.innerHTML = NX.htmlTx('next.introLede', { total: '<span id="nxIntroTotal">' + total + '</span>', slate: '<span id="nxSlateIntro">61</span>', added: '<span id="nxSlateAdded">12</span>' });
    var slateLede = document.getElementById('nxSlateLedeP');
    if (slateLede) slateLede.innerHTML = NX.htmlTx('next.slateLede', { models: '<span id="nxSlateModels">' + (total - chat) + '</span>', slate: '<span id="nxSlateLede">61</span>' });
    var mono = document.getElementById('nxFootMono');
    if (mono) mono.innerHTML = NX.htmlTx('next.footMono', { moves: '<span id="nxFootTotal">' + total + '</span>', slate: '<span id="nxFootSlate">61</span>' });
  }

  function syncChrome() {
    var total = features.length;
    var chat = features.filter(function (feature) { return feature.side === 'chat'; }).length;
    setText('nxCountAll', total);
    setText('nxCountChat', chat);
    setText('nxCountServer', total - chat);
    setText('nxStatChat', chat);
    setText('nxStatServer', total - chat);
    renderShellText();
    var browser = document.querySelector('.nx-browser');
    if (browser) browser.setAttribute('aria-label', tx('next.browseAria', { n: total }));
    if (search) search.placeholder = tx('next.searchPh', { n: total });
    var slateSearch = document.getElementById('nxSlateSearch');
    if (slateSearch) slateSearch.placeholder = tx('next.slateSearchPh', { n: 61 });
  }

  function matches(feature) {
    if (filter !== 'all' && feature.side !== filter) return false;
    var q = query.trim().toLowerCase();
    if (!q) return true;
    return [feature.title, specTx(feature, 'title', feature.title), feature.blurb, specTx(feature, 'blurb', feature.blurb), feature.group, groupTx(feature.group), feature.why, specTx(feature, 'why', feature.why), 'plan ' + feature.plan, String(feature.plan), feature.added ? 'added shipped' : '']
      .join(' ').toLowerCase().indexOf(q) !== -1;
  }

  function renderIndex() {
    if (!index) return;
    var visible = features.filter(matches);
    var groups = [];
    var byName = {};
    visible.forEach(function (feature) {
      var group = byName[feature.group];
      if (!group) {
        group = byName[feature.group] = { name: groupTx(feature.group), items: [] };
        groups.push(group);
      }
      group.items.push(feature);
    });
    index.innerHTML = groups.map(function (group) {
      return '<div class="nx-group"><div class="nx-group-label">' + e(group.name) + '</div>'
        + group.items.map(function (feature) {
          var isActive = feature.id === active;
          return '<button type="button" class="nx-row" data-id="' + e(feature.id) + '" aria-current="' + isActive + '">'
            + '<span class="nx-row-no">' + String(features.indexOf(feature) + 1).padStart(2, '0') + '</span>'
            + '<span class="nx-row-copy"><span class="nx-row-line"><span class="nx-row-title">' + e(specTx(feature, 'title', feature.title)) + '</span>'
            + (feature.added ? '<span class="nx-row-tag" title="' + e(tx('next.shippedTitle')) + '">' + e(tx('next.shippedTag')) + '</span>' : '') + '</span>'
            + '<span class="nx-row-meta">' + e(tx('next.planMeta', { n: feature.plan, side: sideLabel(feature) })) + '</span></span>'
            + '<span class="nx-row-pip" aria-hidden="true"></span></button>';
        }).join('') + '</div>';
    }).join('');
    if (empty) empty.hidden = visible.length !== 0;
    NX.$$('[data-id]', index).forEach(function (button) {
      button.addEventListener('click', function () { selectFeature(button.getAttribute('data-id'), { scroll: true, focusIndex: true }); });
    });
  }

  function renderJump() {
    if (!jump) return;
    jump.innerHTML = features.map(function (feature) {
      return '<option value="' + e(feature.id) + '">' + String(features.indexOf(feature) + 1).padStart(2, '0') + ' · ' + e(feature.title) + '</option>';
    }).join('');
    jump.value = active;
  }

  function renderStage() {
    var feature = NX.byId(active) || features[0];
    if (!feature) {
      stage.innerHTML = '<p class="nx-muted">' + e(tx('next.noFeatures')) + '</p>';
      return;
    }
    var order = features.indexOf(feature);
    var body = '';
    try { body = feature.render(); }
    catch (err) {
      console.error('Next specimen failed:', err);
      body = '<p class="nx-muted">' + e(tx('next.specimenFailed')) + '</p>';
    }
    stage.innerHTML = '<header class="nx-stage-head">'
      + '<div class="nx-stage-tools">'
      + '<button type="button" class="nx-step" id="nxPrev" aria-label="' + e(tx('next.prevFeature')) + '"' + (order === 0 ? ' disabled' : '') + '>' + chevronLeft + '</button>'
      + '<button type="button" class="nx-step" id="nxNext" aria-label="' + e(tx('next.nextFeature')) + '"' + (order === features.length - 1 ? ' disabled' : '') + '>' + chevronRight + '</button>'
      + '</div>'
      + '<div class="nx-stage-kicker"><span class="nx-stage-no">' + String(order + 1).padStart(2, '0') + '</span>' + e(sideLabel(feature)) + ' · ' + e(groupTx(feature.group))
      + (feature.added ? ' <span class="nx-badge ok" title="' + e(tx('next.shippedTitle')) + '">' + e(tx('next.shippedTag')) + '</span>' : '') + '</div>'
      + '<h2 id="nxStageTitle">' + e(specTx(feature, 'title', feature.title)) + '</h2>'
      + '<p class="nx-stage-blurb">' + e(specTx(feature, 'blurb', feature.blurb)) + '</p></header>'
      + '<div class="nx-stage-grid"><div class="nx-demo"><div class="nx-demo-head"><div><div class="nx-demo-title">' + e(tx('next.liveSpecimen')) + '</div>'
      + '<p class="nx-demo-sub">' + e(groupTx(feature.group)) + ' · ' + e(tx('next.planMeta', { n: feature.plan, side: sideLabel(feature) })) + '</p></div><span class="nx-badge">' + e(tx('next.workingModel')) + '</span></div>'
      + '<div class="nx-demo-body">' + body + '</div></div>'
      + '<aside class="nx-notes"><h3>' + e(tx('next.whyNow')) + '</h3><p>' + e(specTx(feature, 'why', feature.why)) + '</p>'
      + '<h3>' + e(tx('next.definitionDone')) + '</h3><ul class="nx-proof">' + feature.proof.map(function (line, i) { return '<li>' + e(specTx(feature, 'proof' + (i + 1), line)) + '</li>'; }).join('') + '</ul>'
      + '<div class="nx-gate"><span>' + e(tx('next.shipGate')) + '</span><p>' + e(specTx(feature, 'gate', feature.gate)) + '</p></div></aside></div>';

    var prev = document.getElementById('nxPrev');
    var next = document.getElementById('nxNext');
    if (prev) prev.onclick = function () { selectFeature(features[order - 1].id, { scroll: true }); };
    if (next) next.onclick = function () { selectFeature(features[order + 1].id, { scroll: true }); };
    decorate();
  }

  function decorate() {
    var art = document.getElementById('nxBgArt');
    if (art && NX.state.bg && NX.state.bg.url) {
      art.style.backgroundImage = 'url("' + NX.state.bg.url.replace(/["\\\n]/g, '') + '")';
      art.style.backgroundSize = 'cover';
      art.style.backgroundPosition = 'center';
    }
  }

  NX.rerender = renderStage;

  function selectFeature(id, options) {
    if (!isVisible(id)) id = features[0] && features[0].id;
    if (!id) return;
    active = id;
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    renderIndex();
    renderJump();
    if (jump) jump.value = id;
    renderStage();
    renderComments(id);
    ensureComments(id);
    if (options && options.scroll && window.innerWidth <= 980) {
      stage.scrollIntoView({ block: 'start' });
    }
    if (options && options.focusIndex) {
      var row = index && index.querySelector('[data-id="' + id + '"]');
      if (row) row.focus({ preventScroll: true });
    }
  }

  NX.$$('[data-filter]').forEach(function (button) {
    button.addEventListener('click', function () {
      filter = button.getAttribute('data-filter') || 'all';
      NX.$$('[data-filter]').forEach(function (other) { other.setAttribute('aria-selected', String(other === button)); });
      renderIndex();
    });
  });

  if (search) {
    search.addEventListener('input', function () {
      query = search.value;
      renderIndex();
    });
  }

  if (jump) {
    jump.addEventListener('change', function () { selectFeature(jump.value, { scroll: true }); });
  }

  stage.addEventListener('click', function (event) {
    var button = event.target.closest('[data-act]');
    if (!button || button.disabled) return;
    var feature = NX.byId(active);
    var action = feature && feature.actions && feature.actions[button.getAttribute('data-act')];
    if (!action) return;
    event.preventDefault();
    try { action(button, event); }
    catch (err) {
      console.error('Next action failed:', err);
      NX.toast(tx('next.actionFailed'));
    }
  });

  stage.addEventListener('change', function (event) {
    var input = event.target.closest('[data-change]');
    if (input) {
      var path = input.getAttribute('data-change');
      var value = input.type === 'checkbox' ? input.checked : input.value;
      NX.setPath(path, value);
      var feature = NX.byId(active);
      if (feature && typeof feature.change === 'function') feature.change(input, path);
      NX.save();
      renderStage();
      var restored = stage.querySelector('[data-change="' + path + '"]');
      if (restored) restored.focus({ preventScroll: true });
      return;
    }
    if (event.target && event.target.id === 'nxGalFile') {
      var file = event.target.files && event.target.files[0];
      var gallery = NX.byId('galleries');
      if (file && gallery && typeof gallery.file === 'function') gallery.file(file, event.target);
      event.target.value = '';
    }
  });

  stage.addEventListener('input', function (event) {
    var input = event.target.closest('[data-live]');
    if (!input) return;
    var path = input.getAttribute('data-live');
    NX.setPath(path, input.value);
    NX.save();
    var feature = NX.byId(active);
    if (feature && typeof feature.input === 'function') feature.input(input, path);
  });

  if (commentsHost) {
    commentsHost.addEventListener('input', function (event) {
      if (event.target && event.target.id === 'nxCommentBody' && active) {
        commentDrafts[active] = event.target.value;
      }
    });
    commentsHost.addEventListener('click', function (event) {
      var retry = event.target.closest('[data-comment-retry]');
      if (retry && active) {
        delete commentsError[active];
        loadComments(active);
        return;
      }
      if (event.target.closest('#nxCommentSend')) postComment(active);
    });
  }

  var resetArmed = false;
  var resetTimer = 0;
  if (reset) {
    reset.addEventListener('click', function () {
      if (!resetArmed) {
        resetArmed = true;
        reset.textContent = tx('next.resetConfirm');
        NX.toast(tx('next.resetToast'));
        clearTimeout(resetTimer);
        resetTimer = setTimeout(function () {
          resetArmed = false;
          reset.textContent = tx('next.reset');
        }, 3200);
        return;
      }
      clearTimeout(resetTimer);
      resetArmed = false;
      reset.textContent = tx('next.reset');
      NX.state = NX.clone(NX.defaults);
      NX.save();
      filter = 'all';
      query = '';
      if (search) search.value = '';
      NX.$$('[data-filter]').forEach(function (button) { button.setAttribute('aria-selected', String(button.getAttribute('data-filter') === 'all')); });
      selectFeature(features[0].id);
      NX.toast(tx('next.resetDone'));
    });
  }

  document.addEventListener('cudic:lang', function () {
    resetArmed = false;
    if (reset) reset.textContent = tx('next.reset');
    syncChrome();
    renderIndex();
    renderStage();
    if (active) renderComments(active);
  });

  window.addEventListener('hashchange', function () {
    var id = location.hash.replace(/^#/, '');
    if (isVisible(id) && id !== active) selectFeature(id);
  });

  var initial = location.hash.replace(/^#/, '');
  if (!isVisible(initial)) initial = features[0] && features[0].id;
  active = initial;
  syncChrome();
  initSession();
  renderJump();
  if (search) search.value = '';
  selectFeature(initial);
})();
