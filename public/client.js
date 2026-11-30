// ── Chat shell: conversations, DMs, friends ───────────────────────
// Sign-in is required. Identity comes from the session; the server
// derives display names (no client-supplied usernames).

// Stale-page guard: if this script loads against older HTML or CSS
// (missing elements, or layout rules not applied), force one fresh reload
// instead of running broken.
(function () {
  try {
    var need = ['convList', 'chatMain', 'searchView', 'chatEmpty', 'chatForm', 'msgInput'];
    var missing = need.filter(function (id) { return !document.getElementById(id); });
    var cssOk = false;
    try {
      var probe = document.querySelector('.chat-layout');
      var sv = document.getElementById('searchView');
      cssOk = !!probe && getComputedStyle(probe).display === 'flex' &&
              !!sv && getComputedStyle(sv).display === 'none';
    } catch (e) { cssOk = false; }
    if ((missing.length || !cssOk) && !sessionStorage.getItem('cudic_reloaded')) {
      sessionStorage.setItem('cudic_reloaded', '1');
      location.reload();
    }
  } catch (e) {}
})();

var TOKEN = null;
var ME = null;
var convs = [];
var current = null;
var ws = null;
var wsReady = false;
var pendingJoin = null;
var readTimer = null;
var onlineUsers = [];

// ── DOM refs ─────────────────────────────────────────────────────
var chatTitle = document.getElementById('chatTitle');
var chatTopic = document.getElementById('chatTopic');
var onlineCountEl = document.getElementById('onlineCount');
var chatTopbar = document.getElementById('chatTopbar');
var messagesEl = document.getElementById('messages');
var chatEmpty = document.getElementById('chatEmpty');
var chatForm = document.getElementById('chatForm');
var msgInput = document.getElementById('msgInput');
var typingEl = document.getElementById('typingIndicator');
var convListEl = document.getElementById('convList');
var msgSearchBtn = document.getElementById('msgSearchBtn');
var msgSearchPanel = document.getElementById('msgSearchPanel');
var msgSearchInput = document.getElementById('msgSearchInput');
var msgSearchResults = document.getElementById('msgSearchResults');
var sidebar = document.querySelector('.chat-sidebar');
var searchView = document.getElementById('searchView');
var peopleSearch = document.getElementById('peopleSearch');
var peopleResults = document.getElementById('peopleResults');
var friendsListEl = document.getElementById('friendsList');
var reqBadge = document.getElementById('reqBadge');
var reqIncoming = document.getElementById('reqIncoming');
var reqOutgoing = document.getElementById('reqOutgoing');
var panelStatus = document.getElementById('panelStatus');
var emptyTitle = document.getElementById('emptyTitle');
var emptyText = document.getElementById('emptyText');
var emptyFind = document.getElementById('emptyFind');
var rulesOverlay = document.getElementById('rulesOverlay');
var pendingRulesServer = null;
var convLoadFailed = false;
var modOpener = document.getElementById('modOpener');
var modPanel = document.getElementById('modPanel');
var pinnedShelf = document.getElementById('pinnedShelf');
var slowNote = document.getElementById('slowNote');
var myRole = null;           // null | 'member' | 'mod' | 'owner' (server channel)
var myReacts = Object.create(null);  // midSet -> Set(emoji) I myself reacted with
var slowUntil = 0;           // epoch ms while the slow-mode throttle is active
var REACTIONS = ['👍', '❤️', '😂', '🎉', '🔥', '😮'];
var convFilter = '';
var peerReadAt = null;
var oldestTs = null;
var origTitle = document.title;
var flashCount = 0;
function tt(k, vars) { try { return window.CudicI18n ? CudicI18n.t(k, vars) : k; } catch (e) { return k; } }
function flashTitle() {
  if (flashCount > 0) document.title = '(' + flashCount + ') ' + origTitle;
  else document.title = origTitle;
}
var convSearch = document.getElementById('convSearch');
convSearch.addEventListener('input', () => { convFilter = convSearch.value; renderConvs(); });

// ── Message search inside the open conversation ────────────────────
// Server-side (ilike per channel, same access gate as reading it), because
// the client only ever holds the last 100 messages.
function closeMsgSearch() {
  if (!msgSearchPanel) return;
  msgSearchPanel.hidden = true;
  if (msgSearchInput) msgSearchInput.value = '';
  if (msgSearchResults) msgSearchResults.replaceChildren();
}
if (msgSearchBtn && msgSearchPanel) {
  msgSearchBtn.addEventListener('click', function () {
    msgSearchPanel.hidden = !msgSearchPanel.hidden;
    if (!msgSearchPanel.hidden && msgSearchInput) msgSearchInput.focus();
  });
  document.getElementById('msgSearchClose').addEventListener('click', closeMsgSearch);
  var msgSearchTimer = null;
  msgSearchInput.addEventListener('input', function () {
    clearTimeout(msgSearchTimer);
    msgSearchTimer = setTimeout(runMsgSearch, 260);
  });
  msgSearchInput.addEventListener('keydown', function (e) { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { clearTimeout(msgSearchTimer); runMsgSearch(); } });
}
async function runMsgSearch() {
  if (!msgSearchPanel || msgSearchPanel.hidden) return;
  if (!current) { msgSearchResults.innerHTML = '<div class="dim" style="font-size:0.82rem">' + escapeHtml(tt('chat.openConvFirst')) + '</div>'; return; }
  const q = msgSearchInput.value.trim();
  if (q.length < 3) { msgSearchResults.innerHTML = '<div class="dim" style="font-size:0.82rem">' + escapeHtml(tt('chat.typeThree')) + '</div>'; return; }
  msgSearchResults.innerHTML = '<div class="dim" style="font-size:0.82rem">' + escapeHtml(tt('chat.searching')) + '</div>';
  try {
    const params = new URLSearchParams({ lobby: current.name, q: q });
    var sf = document.getElementById('msgSearchFrom');
    var sa = document.getElementById('msgSearchAfter');
    var sb = document.getElementById('msgSearchBefore');
    var sl = document.getElementById('msgSearchLinks');
    if (sf && sf.value.trim()) params.set('from', sf.value.trim());
    if (sa && sa.value) params.set('after', sa.value);
    if (sb && sb.value) params.set('before', sb.value);
    if (sl && sl.checked) params.set('has', 'link');
    const d = await api('/api/messages/search?' + params.toString());
    const hits = d.results || [];
    if (!hits.length) { msgSearchResults.innerHTML = '<div class="dim" style="font-size:0.82rem">' + escapeHtml(tt('chat.noMatch')) + '</div>'; return; }
    msgSearchResults.innerHTML = hits.map(function (m) {
      const when = new Date(m.created_at);
      const txt = escapeHtml(String(m.text || ''));
      const idx = txt.toLowerCase().indexOf(escapeHtml(q).toLowerCase());
      // Server matched the raw text; highlight the first hit in the escaped copy.
      const raw = String(m.text || '');
      const at = raw.toLowerCase().indexOf(q.toLowerCase());
      const body = at >= 0
        ? escapeHtml(raw.slice(Math.max(0, at - 40), at + q.length + 60)) + (at > 40 ? '…' : '') + (at + q.length + 60 < raw.length ? '…' : '')
        : txt;
      void idx;
      return '<div class="msgsearch-hit" style="padding:7px 0;border-bottom:1px solid var(--line)">' +
        '<div style="font-size:0.8rem;color:var(--text-tertiary)"><b style="color:var(--text-primary)">' + escapeHtml(m.display_name || '') + '</b> · ' + fmtAgo(when) + '</div>' +
        '<div style="font-size:0.88rem;color:var(--text-secondary);margin-top:2px">' + body + '</div></div>';
    }).join('');
  } catch (e) {
    msgSearchResults.innerHTML = '<div style="font-size:0.82rem;color:var(--danger)">' + escapeHtml(tt('chat.searchFailed')) + '</div>';
  }
}

function apiHost() { return (typeof WS_URL !== 'undefined' && WS_URL) ? WS_URL.replace(/^wss?:\/\//, 'https://') : ''; }
async function api(path, opts) {
  opts = opts || {};
  opts.headers = Object.assign({ 'Authorization': 'Bearer ' + TOKEN }, opts.headers || {});
  const r = await fetch(apiHost() + path, opts);
  if (r.status === 401) { window.location.href = '/login'; throw new Error('auth'); }
  if (r.status === 403) {
    try {
      const d = await r.clone().json();
      if (d && d.error === 'session_superseded') {
        if (typeof pauseSeat === 'function') pauseSeat('device');
        throw new Error('seat');
      }
    } catch (e) { if (e && e.message === 'seat') throw e; }
  }
  return r.json();
}

// ── Boot ─────────────────────────────────────────────────────────
boot().catch(function (e) {
  console.error('chat boot failed', e);
  convLoadFailed = true;
  try { showEmpty(); } catch (e2) {
    console.error('chat empty-state failed', e2);
    try {
      var f = document.createElement('div');
      f.style.cssText = 'margin:auto;max-width:420px;text-align:center;padding:32px;color:var(--text-primary);font-size:0.9rem;';
      f.textContent = tt('chat.chatFailed');
      document.getElementById('chatMain').appendChild(f);
    } catch (e3) {}
  }
});
async function boot() {
  try {
    TOKEN = (typeof getAuthToken === 'function') ? await getAuthToken() : null;
  } catch (e) { TOKEN = null; }
  if (!TOKEN) { window.location.href = '/login'; return; }
  // Every API call is a full round trip to one small instance (~0.8s each),
  // so the three that need nothing but the token go out together. Nothing
  // renders until the gates below pass.
  const convPromise = refreshConvs();
  const sessionPromise = api('/api/session').then(s => ({ s }), e => ({ e }));
  const verifyPromise = api('/auth/verification-required').then(v => ({ v }), e => ({ e }));
  const { s: session, e: sessionErr } = await sessionPromise;
  if (sessionErr) return;
  if (!session || !session.user) { window.location.href = '/login'; return; }
  ME = session.user.id;
  // Onboarding gate: users without setup_done get sent to the welcome wizard.
  try {
    const p = await api('/api/profile');
    // Onboarding gate removed (welcome wizard thinned); no redirect.
    // if (p && p.profile && p.profile.setup_done === false) { window.location.href = '/welcome'; return; }
  } catch (e) {}
  renderConvs();   // the list may have painted before ME was known ("you:")
  // Hard email gate: unconfirmed accounts can't enter chat even by
  // typing the URL — login holds the code screen instead. Fail open on
  // network flakes (WS join re-checks and blocks sending regardless).
  const { v, e: verifyErr } = await verifyPromise;
  if (verifyErr) { if (verifyErr.message === 'seat' || verifyErr.message === 'auth') return; }
  else if (v && v.required) { window.location.href = '/login'; return; }
  connectWs();
  await convPromise;
  const params = new URLSearchParams(window.location.search);
  const cid = params.get('c'), lname = params.get('lobby'), sid = params.get('server');
  var target = null;
  if (cid) target = convs.find(c => c.id === cid);
  if (!target && lname) target = convs.find(c => c.name === lname);
  if (!target && sid) {
    const chans = convs.filter(c => c.server_id === sid);
    target = chans.find(c => c.name.split(':').pop() === 'general') || chans[0];
  }
  openConv(target || convs[0] || null);
  refreshPanel();
  try { sessionStorage.removeItem('cudic_reloaded'); } catch (e) {}
}

// ── WebSocket ────────────────────────────────────────────────────
var wsReconnectTries = 0, wsReconnectTimer = null;
function connectWs() {
  const wsHost = (typeof WS_URL !== 'undefined' && WS_URL) ? WS_URL.replace(/^wss?:\/\//, '') : location.host;
  const proto = (typeof WS_URL !== 'undefined' && WS_URL && WS_URL.startsWith('wss')) ? 'wss' : location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(proto + '://' + wsHost);
  ws.onopen = () => {
    wsReady = true;
    wsReconnectTries = 0;
    msgInput.disabled = false;
    if (pendingJoin) { ws.send(pendingJoin); pendingJoin = null; }
    else if (current && current.name) sendJoin(current.name);
  };
  ws.onmessage = onWs;
  ws.onclose = () => {
    wsReady = false;
    msgInput.disabled = true;
    if (current) addSystemMessage(tt('chat.disconnected'));
    // Back off, capped at 5 tries; after that the manual-refresh banner returns.
    if (wsReconnectTries < 5) {
      var wait = Math.min(30000, 1000 * Math.pow(2, wsReconnectTries));
      wsReconnectTries++;
      if (wsReconnectTimer) clearTimeout(wsReconnectTimer);
      wsReconnectTimer = setTimeout(connectWs, wait);
    } else {
      if (current) addSystemMessage(tt('chat.stillOffline'));
    }
  };
}
function sendJoin(name) {
  var seat = '';
  try { if (typeof seatId === 'function') seat = seatId(); } catch (e) {}
  const payload = JSON.stringify({ type: 'join', lobby: name, token: TOKEN, seat: seat });
  if (wsReady) ws.send(payload); else pendingJoin = payload;
}
// Seat lost (another device took over, or tab election): pause + banner.
// Take over reloads the page for a clean resume.
window.addEventListener('focus', function () {
  try { if (current && wsReady && typeof sendJoin === 'function') sendJoin(current.name); } catch (e) {}
});
// Ensure server knows we left when navigating away
window.addEventListener('pagehide', function () { try { ws.close(); } catch (e) {} });
window.addEventListener('beforeunload', function () { try { ws.close(); } catch (e) {} });

function onWs(e) {
  var msg;
  try { msg = JSON.parse(e.data); } catch (err) { return; }
  switch (msg.type) {
    case 'joined':
      break;
    case 'superseded':
      try { if (typeof pauseSeat === 'function') pauseSeat('device'); } catch (e) {}
      break;
    case 'message':
      if (current && msg.lobby === current.name) {
        // dedupe optimistic message
        var existing = msg.cid ? messagesEl.querySelector('[data-cid="' + msg.cid + '"]') : null;
        if (existing) {
          existing.classList.remove('pending');
          // update ticks timestamp
          var t = existing.querySelector('.ticks');
          if (t && msg.ts) t.dataset.ts = msg.ts;
        } else {
          addChatMessage(msg.username, msg.text, msg.time, msg.avatar_url, msg.user_id, msg.ts, msg.id, msg.cid);
        }
        markReadSoon();
        if (document.hidden) { flashCount++; flashTitle(); }
      } else {
        flashCount++; flashTitle();
      }
      break;
    case 'message_saved':
      // Live message now has a row id: arm its Flag button (plan.md 2.1).
      armFlagForCid(msg.cid, msg.id);
      break;
    case 'edit':
      // The author changed the body; repaint in place, keep the row id.
      if (current && msg.lobby === current.name) {
        var edEl = messagesEl.querySelector('.msg[data-mid="' + msg.id + '"] .msg-text');
        if (edEl) { edEl.innerHTML = renderMsgText(msg.text); edEl.title = tt('chat.edited'); }
      }
      break;
    case 'react':
      // Another device reacted in this room — repaint the chips.
      if (current && msg.lobby === current.name) paintReactions(msg.id, msg.counts);
      break;
    case 'pin':
      // Someone pinned/unpinned in this room: repaint the row and shelf.
      if (current && msg.lobby === current.name) {
        var pinDiv = messagesEl.querySelector('.msg[data-mid="' + msg.id + '"]');
        if (pinDiv) {
          pinDiv.classList.toggle('pinned', !!msg.pinned);
          var pinBtn = pinDiv.querySelector('.msg-pin');
          if (pinBtn) setPinLabel(pinBtn, !!msg.pinned);
        }
        loadPinned();
      }
      break;
    case 'conversation_dirty':
      refreshConvs();
      if (current && current.kind === 'dm') fetchPeer();
      break;
    case 'user_join':
      addSystemMessage(tt('chat.joined', { name: msg.username }), 'join');
      break;
    case 'user_list':
      onlineUsers = msg.users || [];
      renderOnline();
      break;
    case 'typing':
      if (current && msg.lobby === current.name) showTyping(msg.username, msg.preview);
      break;
    case 'lobby_list':
      break;
    case 'error':
      if (msg.text === 'Sign in required.') { window.location.href = '/login'; return; }
      if (msg.code === 'rules_required' && msg.serverId) { openRulesGate(msg.serverId); return; }
      addSystemMessage(msg.text);
      break;
  }
}

// ── Conversations ────────────────────────────────────────────────
async function refreshConvs() {
  try {
    const d = await api('/api/conversations');
    console.info('[chat] loaded conversations:', (d.conversations || []).length);
    convLoadFailed = false;
    convs = d.conversations || [];
    if (current && !convs.some(c => c.id === current.id)) {
      current = convs[0] || null;
      if (current) openConv(current); else showEmpty();
    }
    renderConvs();
  } catch (e) {
    if (e && e.message === 'seat') return;   // paused banner owns this case
    if (!convs.length) { convLoadFailed = true; showEmpty(); }
  }
}

function renderConvs() {
  if (!convs.length) { convListEl.replaceChildren(); return; }
  const q = convFilter.trim().toLowerCase();
  const match = c => !q || (c.display || '').toLowerCase().includes(q);
  var html = '';
  var dms = convs.filter(c => c.kind === 'dm').filter(match);
  // A folder is a private view over the list, never a second copy.
  if (window.cudicFolderFilter && window.cudicFolderItems) {
    dms = dms.filter(c => window.cudicFolderItems.has(c.id));
  }
  var chans = convs.filter(c => c.kind !== 'dm').filter(match);
  if (q && !dms.length && !chans.length) {
    convListEl.innerHTML = '<div style="font-size:0.82rem;color:var(--text-tertiary);padding:14px 8px">' + escapeHtml(tt('chat.noConvMatch')) + '</div>';
    return;
  }
  if (dms.length) {
    html += '<div class="conv-section"><span>' + escapeHtml(tt('chat.directMessages')) + '</span><span>' + dms.length + '</span></div>';
    dms.forEach(c => { html += convRow(c); });
  }
  if (chans.length) {
    html += '<div class="conv-section"><span>' + escapeHtml(tt('chat.servers')) + '</span><span>' + chans.length + '</span></div>';
    var lastServer = null;
    chans.forEach(c => {
      if (c.server_name !== lastServer) {
        lastServer = c.server_name;
        html += '<div class="conv-server">' + escapeHtml(lastServer || tt('chat.serverFallback')) + '</div>';
      }
      html += convRow(c);
    });
  }
  convListEl.innerHTML = html;
  convListEl.querySelectorAll('.conv-row').forEach(el => {
    el.addEventListener('click', () => {
      const c = convs.find(x => x.id === el.getAttribute('data-id'));
      if (c) { openConv(c); sidebar.classList.remove('open'); }
    });
  });
}

function convRow(c) {
  const active = (current && current.id === c.id) ? ' active' : '';
  const avatar = c.kind === 'dm'
    ? '<div class="conv-ava">' + (c.peer && c.peer.avatar_url ? '<img src="' + escapeHtml(c.peer.avatar_url) + '" alt="">' : escapeHtml((c.display || '?').substring(0, 1).toUpperCase())) + '</div>'
    : '<div class="conv-hash">#</div>';
  const prev = c.last
    ? escapeHtml((c.last.user_id === ME ? tt('chat.you') + ' ' : c.last.display_name + ': ') + c.last.text).substring(0, 60)
    : '<span style="color:var(--text-tertiary)">' + escapeHtml(tt('chat.noMessagesYet')) + '</span>';
  const unread = c.unread ? '<span class="conv-unread">' + (c.unread > 99 ? '99+' : c.unread) + '</span>' : '';
  return '<button class="conv-row' + active + '" data-id="' + c.id + '">' + avatar
    + '<div class="conv-main"><div class="conv-top"><span class="conv-name">' + escapeHtml(c.display) + '</span>'
    + '<span class="conv-time">' + fmtAgo(c.last && c.last.created_at) + '</span></div>'
    + '<div class="conv-bottom"><span class="conv-prev">' + prev + '</span>' + unread + '</div></div></button>';
}

async function openConv(conv) {
  messagesEl.replaceChildren();
  current = conv;
  searchView.hidden = true;
  closeMsgSearch();
  rulesOverlay.hidden = true;
  pendingRulesServer = null;
  onlineUsers = [];
  myRole = null;
  myReacts = Object.create(null);
  slowUntil = 0;
  if (pinnedShelf) { pinnedShelf.hidden = true; pinnedShelf.replaceChildren(); }
  if (modPanel) { modPanel.hidden = true; modPanel.replaceChildren(); }
  if (modOpener) { modOpener.hidden = true; modOpener.textContent = tt('chat.mod'); }
  if (slowNote) { slowNote.hidden = true; slowNote.textContent = ''; }
  if (!conv) { showEmpty(); return; }
  chatTopbar.hidden = false;
  messagesEl.hidden = false;
  chatEmpty.style.display = 'none';
  chatForm.hidden = false;
  chatTitle.textContent = conv.display;
  chatTopic.textContent = conv.topic || '';
  if (window.CudicCustomize) CudicCustomize.applyConversation(conv.name);
  // Slow mode hint: the conversations list carries the channel's seconds.
  if (slowNote && conv.kind !== 'dm' && conv.slow_seconds > 0) {
    slowNote.hidden = false;
    slowNote.textContent = tt('chat.slowMode', { n: conv.slow_seconds });
  }
  renderOnline();
  renderConvs();
  try { history.replaceState(null, '', chatUrl('/chat?c=' + conv.id)); } catch (e) {}
  sendJoin(conv.name);
  try {
    const d = await api('/api/messages?lobby=' + encodeURIComponent(conv.name));
    if (current !== conv) return;
    if (d.messages && d.messages.length) {
      d.messages.forEach(m => addChatMessage(m.display_name, m.text, fmtTime(m.created_at), m.users && m.users.avatar_url, m.user_id, m.created_at, m.id, null, !!m.pinned));
      oldestTs = d.messages[0].created_at;
      if (d.messages.length >= 100) showLoadOlder(); else hideLoadOlder();
    } else {
      addSystemMessage(tt('chat.noMessages'));
    }
  } catch (e) {}
  // Existing reactions for the room, so a reopened chat paints the emoji
  // that already happened instead of waiting for a new broadcast.
  if (current === conv && conv.kind !== 'dm') {
    api('/api/messages/reactions?lobby=' + encodeURIComponent(conv.name)).then(function (dr) {
      if (current !== conv || !dr || !dr.reactions) return;
      Object.keys(dr.reactions).forEach(function (mid) { paintReactions(mid, dr.reactions[mid]); });
    }).catch(function () {});
  }
  // The pinned shelf boots with the room: one extra fetch, hidden for DMs.
  loadPinned();
  // My role in a server channel gates the mod panel + pin buttons.
  if (current === conv && conv.server_id && current.kind !== 'dm') {
    api('/api/servers/' + conv.server_id + '/membership').then(function (m) {
      if (current !== conv) return;
      myRole = (m && m.role) || null;
      if (myRole === 'owner' || myRole === 'mod') { if (modOpener) modOpener.hidden = false; }
    }).catch(function () {});
  }
  markRead();
  flashCount = 0; flashTitle();
  fetchPeer();
  if (window.cudicExtras) window.cudicExtras.onConv(conv);
  if (window.cudicChatPolls) window.cudicChatPolls.onConv(conv);
  if (window.cudicChatCommunity) window.cudicChatCommunity.onConv(conv);
}

function chatUrl(path) {
  var l = '';
  try { l = new URLSearchParams(location.search).get('lang') || ''; } catch (e) {}
  return path + (l ? (path.indexOf('?') >= 0 ? '&' : '?') + 'lang=' + encodeURIComponent(l) : '');
}
function showEmpty() {
  chatTopbar.hidden = true;
  messagesEl.hidden = true;
  searchView.hidden = true;
  chatEmpty.style.display = 'flex';
  chatForm.hidden = true;
  if (convLoadFailed) {
    emptyTitle.textContent = tt('chat.convFailedTitle');
    emptyText.textContent = tt('chat.convFailedText');
    emptyFind.textContent = tt('chat.tryAgain');
    emptyFind.onclick = () => window.location.reload();
  } else {
    emptyTitle.textContent = tt('chat.emptyTitle');
    emptyText.textContent = tt('chat.emptyStartText');
    emptyFind.textContent = tt('chat.findFriends');
    emptyFind.onclick = () => showSearch();
  }
  try { history.replaceState(null, '', chatUrl('/chat')); } catch (e) {}
}

// ── Read receipts ────────────────────────────────────────────────
function markReadSoon() { clearTimeout(readTimer); readTimer = setTimeout(markRead, 1500); }
async function markRead() {
  if (!current || document.hidden) return;
  const id = current.id;
  try { await api('/api/conversations/' + id + '/read', { method: 'POST' }); } catch (e) { return; }
  const c = convs.find(x => x.id === id);
  if (c) { c.unread = 0; renderConvs(); }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    flashCount = 0; flashTitle();
    if (current) markReadSoon();
  }
});

// ── Read receipts (DMs): peer's last_read_at turns the ticks lime ──
async function fetchPeer() {
  peerReadAt = null;
  if (!current || current.kind !== 'dm') return;
  try {
    const d = await api('/api/conversations/' + current.id + '/peer');
    peerReadAt = (d && d.last_read_at) || null;
  } catch (e) {}
  paintTicks();
}
function paintTicks() {
  const pr = peerReadAt ? Date.parse(peerReadAt) : 0;
  messagesEl.querySelectorAll('.ticks[data-ts]').forEach(function (el) {
    const t = Date.parse(el.getAttribute('data-ts'));
    const seen = !!(pr && t && t <= pr);
    el.innerHTML = seen ? TICK_SVG_SEEN : TICK_SVG;
    el.classList.toggle('seen', seen);
    el.title = tt(seen ? 'chat.read' : 'chat.sent');
  });
}

// ── Presence in the header ───────────────────────────────────────
function renderOnline() {
  if (!current) { onlineCountEl.textContent = ''; return; }
  if (current.kind === 'dm' && current.peer) {
    const here = onlineUsers.some(u => u === current.peer.display_name);
    onlineCountEl.innerHTML = here ? '<span class="dot">●</span> ' + escapeHtml(tt('chat.online')) : '<span>○</span> ' + escapeHtml(tt('chat.offline'));
  } else {
    onlineCountEl.textContent = onlineUsers.length ? tt('chat.online') + ' ' + onlineUsers.length : '';
  }
}

// ── Search view: find people in the main panel ───────────────────
function showSearch() {
  searchView.hidden = false;
  chatTopbar.hidden = true;
  messagesEl.hidden = true;
  chatEmpty.style.display = 'none';
  chatForm.hidden = true;
  panelStatus.textContent = '';
  refreshPanel();
  setTimeout(() => peopleSearch.focus(), 0);
}
function hideSearch() {
  searchView.hidden = true;
  if (current) {
    chatTopbar.hidden = false;
    messagesEl.hidden = false;
    chatEmpty.style.display = 'none';
    chatForm.hidden = false;
  } else showEmpty();
}
document.getElementById('newMsgBtn').addEventListener('click', showSearch);
document.getElementById('searchClose').addEventListener('click', hideSearch);

async function refreshPanel() {
  try {
    const d = await api('/api/friends');
    panelStatus.textContent = '';
    renderFriends(d.friends || []);
    renderRequests(d.incoming || [], d.outgoing || []);
  } catch (e) { panelStatus.textContent = tt('chat.friendsFailed'); }
}

function avatarHtml(u, size) {
  const s = size || 30;
  const inner = u.avatar_url
    ? '<img src="' + escapeHtml(u.avatar_url) + '" alt="">'
    : escapeHtml((u.display_name || '?').substring(0, 1).toUpperCase());
  return '<div class="conv-ava" style="width:' + s + 'px;height:' + s + 'px">' + inner + '</div>';
}

function renderFriends(list) {
  if (!list.length) {
    friendsListEl.innerHTML = '<div style="font-size:0.8rem;color:var(--text-tertiary)">' + escapeHtml(tt('chat.noFriends')) + '</div>';
    return;
  }
  friendsListEl.replaceChildren();
  list.forEach(u => {
    const row = document.createElement('div');
    row.className = 'person-row';
    row.innerHTML = avatarHtml(u) + '<span>' + escapeHtml(u.display_name) + '</span>';
    const btn = document.createElement('button');
    btn.className = 'go';
    btn.textContent = tt('chat.message');
    btn.addEventListener('click', () => openDm(u.id, btn));
    row.appendChild(btn);
    friendsListEl.appendChild(row);
  });
}

function renderRequests(incoming, outgoing) {
  if (incoming.length) {
    reqBadge.hidden = false;
    reqBadge.textContent = incoming.length > 99 ? '99+' : incoming.length;
  } else {
    reqBadge.hidden = true;
  }
  reqIncoming.innerHTML = incoming.length ? '' : '<div style="font-size:0.8rem;color:var(--text-tertiary)">' + escapeHtml(tt('chat.nothingWaiting')) + '</div>';
  incoming.forEach(u => {
    const row = document.createElement('div');
    row.className = 'person-row';
    row.innerHTML = avatarHtml(u) + '<span>' + escapeHtml(u.display_name) + '</span>';
    const ok = document.createElement('button');
    ok.className = 'go';
    ok.textContent = tt('chat.accept');
    ok.addEventListener('click', async () => {
      ok.disabled = true;
      await api('/api/friends/' + u.id + '/accept', { method: 'POST' }).catch(() => null);
      refreshPanel();
      refreshConvs();
    });
    const no = document.createElement('button');
    no.textContent = tt('chat.decline');
    no.addEventListener('click', async () => {
      no.disabled = true;
      await api('/api/friends/' + u.id + '/decline', { method: 'POST' }).catch(() => null);
      refreshPanel();
    });
    row.appendChild(ok);
    row.appendChild(no);
    reqIncoming.appendChild(row);
  });
  reqOutgoing.innerHTML = outgoing.length ? '' : '<div style="font-size:0.8rem;color:var(--text-tertiary)">' + escapeHtml(tt('chat.nothingSent')) + '</div>';
  outgoing.forEach(u => {
    const row = document.createElement('div');
    row.className = 'person-row';
    row.innerHTML = avatarHtml(u) + '<span>' + escapeHtml(u.display_name) + '</span><span class="dim">' + escapeHtml(tt('chat.waiting')) + '</span>';
    reqOutgoing.appendChild(row);
  });
}

var searchTimer = null;
peopleSearch.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(runSearch, 300);
});
async function runSearch() {
  const q = peopleSearch.value.trim();
  if (q.length < 2) { peopleResults.replaceChildren(); return; }
  var d;
  try { d = await api('/api/people?q=' + encodeURIComponent(q)); panelStatus.textContent = ''; }
  catch (e) { panelStatus.textContent = tt('chat.searchFailed'); return; }
  peopleResults.replaceChildren();
  (d.people || []).forEach(u => {
    const row = document.createElement('div');
    row.className = 'person-row';
    row.innerHTML = avatarHtml(u) + '<span>' + escapeHtml(u.display_name) + '</span>';
    const msgBtn = document.createElement('button');
    msgBtn.className = 'go';
    msgBtn.textContent = tt('chat.message');
    msgBtn.addEventListener('click', () => openDm(u.id, msgBtn));
    row.appendChild(msgBtn);
    if (u.friendship === 'pending_out') {
      const st = document.createElement('button');
      st.textContent = tt('chat.requested');
      st.disabled = true;
      row.appendChild(st);
    } else if (u.friendship === 'pending_in') {
      const acc = document.createElement('button');
      acc.textContent = tt('chat.accept');
      acc.addEventListener('click', async () => {
        acc.disabled = true;
        await api('/api/friends/' + u.id + '/accept', { method: 'POST' }).catch(() => null);
        refreshPanel();
        runSearch();
      });
      row.appendChild(acc);
    } else if (u.friendship !== 'accepted') {
      const add = document.createElement('button');
      add.textContent = tt('chat.add');
      add.addEventListener('click', async () => {
        add.disabled = true;
        const r = await api('/api/friends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: u.id }) }).catch(() => null);
        if (r && r.status === 'accepted') { refreshPanel(); runSearch(); }
        else { add.textContent = tt('chat.requested'); }
      });
      row.appendChild(add);
    }
    peopleResults.appendChild(row);
  });
  if (!(d.people || []).length) {
    peopleResults.innerHTML = '<div style="font-size:0.8rem;color:var(--text-tertiary)">' + escapeHtml(tt('chat.noPeople')) + '</div>';
  }
}

async function openDm(userId, btn) {
  if (btn) { btn.disabled = true; }
  var d;
  try { d = await api('/api/dm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId }) }); }
  catch (e) { panelStatus.textContent = tt('chat.dmFailed'); if (btn) btn.disabled = false; return; }
  await refreshConvs();
  const c = convs.find(x => x.id === d.id);
  if (c) openConv(c);
}

// ── Send messages ────────────────────────────────────────────────
chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = msgInput.value.trim();
  if (!text || !ws || ws.readyState !== 1) return;
  const cid = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  // optimistic render
  addChatMessage(ME ? (window.userProfile && window.userProfile.display_name) || 'You' : 'You', text, fmtTime(new Date().toISOString()), window.userProfile && window.userProfile.avatar_url, ME, new Date().toISOString(), null, cid);
  var last = messagesEl.lastElementChild;
  if (last) last.classList.add('pending');
  ws.send(JSON.stringify({ type: 'message', text, cid }));
  msgInput.value = '';
  msgInput.focus();
  markReadSoon();
});

// ── Report modal (message or sender) ─────────────────────────────
var repMid = null, repUid = null, repName = '';
function openReport(btn) {
  repMid = btn.dataset.mid;
  repUid = btn.dataset.uid;
  const main = btn.closest('.msg-main');
  repName = main ? (main.querySelector('.author') || {}).textContent || '' : '';
  document.getElementById('reportUserLabel').textContent = repName ? tt('chat.itsSenderNamed', { name: repName }) : tt('chat.itsSender');
  document.querySelector('input[name="repTarget"][value="message"]').checked = true;
  document.getElementById('reportReason').value = 'inappropriate';
  document.getElementById('reportDetails').value = '';
  const m = document.getElementById('reportMsg');
  m.textContent = ''; m.className = 'status-msg';
  document.getElementById('reportTitle').textContent = tt('chat.reportTitle');
  document.getElementById('reportSend').disabled = false;
  document.getElementById('reportSend').textContent = tt('chat.sendReport');
  document.getElementById('reportOverlay').hidden = false;
}
messagesEl.addEventListener('click', (e) => {
  const b = e.target && e.target.closest ? e.target.closest('.msg-flag') : null;
  if (b) openReport(b);
});
document.getElementById('reportCancel').addEventListener('click', () => {
  document.getElementById('reportOverlay').hidden = true;
});
document.getElementById('reportOverlay').addEventListener('click', (e) => {
  if (e.target === document.getElementById('reportOverlay')) document.getElementById('reportOverlay').hidden = true;
});
document.getElementById('reportSend').addEventListener('click', async () => {
  const btn = document.getElementById('reportSend');
  const m = document.getElementById('reportMsg');
  const target = (document.querySelector('input[name="repTarget"]:checked') || {}).value || 'message';
  btn.disabled = true;
  btn.textContent = tt('chat.sending');
  try {
    const d = await api('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content_type: target === 'user' ? 'user' : 'message',
        content_id: target === 'user' ? repUid : repMid,
        reason: document.getElementById('reportReason').value,
        details: document.getElementById('reportDetails').value.trim().substring(0, 1000),
      }),
    });
    if (d && d.error) throw new Error(d.error);
    m.className = 'status-msg ok';
    m.textContent = tt('chat.reportSent');
    btn.textContent = tt('chat.sent');
    setTimeout(() => { document.getElementById('reportOverlay').hidden = true; }, 1400);
  } catch (err) {
    m.className = 'status-msg err';
    m.textContent = (err && err.message) || tt('chat.reportFailed');
    btn.disabled = false;
    btn.textContent = tt('chat.sendReport');
  }
});

// ── Typing indicator ─────────────────────────────────────────────
var typingTimeout = null;
var isTyping = false;
msgInput.addEventListener('input', () => {
  if (!ws || ws.readyState !== 1) return;
  if (!isTyping) {
    isTyping = true;
    var typingPreview = (current && current.kind !== 'dm' && window.cudicTypingPreviews !== false)
      ? String(msgInput.value || '').replace(/\s+/g, ' ').trim().slice(0, 80) : '';
    ws.send(JSON.stringify({ type: 'typing', preview: typingPreview }));
  }
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => { isTyping = false; }, 2000);
});

// ── Tapping the chat area dismisses the sidebar (narrow screens) ──
document.getElementById('chatMain').addEventListener('click', () => {
  sidebar.classList.remove('open');
});

// ── Rules gate: accept before talking ────────────────────────────
async function openRulesGate(serverId) {
  pendingRulesServer = serverId;
  document.getElementById('rulesOverlayText').textContent = tt('chat.loadingRules');
  rulesOverlay.hidden = false;
  try {
    const d = await api('/api/servers');
    const s = (d.servers || []).find(x => x.id === serverId);
    document.getElementById('rulesOverlayText').textContent = (s && s.rules) || tt('chat.rulesRequired');
  } catch (e) {
    document.getElementById('rulesOverlayText').textContent = tt('chat.rulesFailed');
  }
}
document.getElementById('rulesOverlayLater').addEventListener('click', () => {
  rulesOverlay.hidden = true;
  pendingRulesServer = null;
});
document.getElementById('rulesOverlayAccept').addEventListener('click', async () => {
  if (!pendingRulesServer) return;
  const id = pendingRulesServer;
  try {
    await api('/api/servers/' + id + '/rules/accept', { method: 'POST' });
    rulesOverlay.hidden = true;
    pendingRulesServer = null;
    if (current) sendJoin(current.name);
    refreshConvs();
  } catch (e) {}
});

// ── Render functions ─────────────────────────────────────────────
// Crisp double-tick and pin as inline SVG. The old check was a font glyph, so
// it rendered differently in every font stack and looked blurry when small.
// One check = sent. Two checks = the peer's read receipt has passed it.
var TICK_SVG = '<svg viewBox="0 0 13 12" aria-hidden="true" focusable="false"><path d="M1.4 6.4 5.2 10.2 12.1 1.7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var TICK_SVG_SEEN = '<svg viewBox="0 0 20 12" aria-hidden="true" focusable="false"><path d="M1.4 6.4 5.2 10.2 12.1 1.7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 6.4 10.8 10.2 18.6 1.7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function pinIcon(active) {
  return '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M9.6 1.6 14.4 6.4 12.5 7.1 9.8 9.8 9.2 12.8 3.2 6.8 6.2 6.2 8.9 3.5z" fill="' + (active ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/></svg>';
}
function setPinLabel(btn, active) {
  btn.innerHTML = pinIcon(active) + '<span>' + escapeHtml(tt(active ? 'chat.unpin' : 'chat.pin')) + '</span>';
  btn.title = tt(active ? 'chat.unpinTitle' : 'chat.pinTitle');
  btn.setAttribute('aria-label', btn.title);
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
}

function addChatMessage(author, text, time, avatar, userId, ts, mid, cid, pinned) {
  const div = document.createElement('div');
  const mine = !!(userId && ME && userId === ME);
  div.className = 'msg' + (mine ? ' mine' : '') + (pinned ? ' pinned' : '');
  if (cid && /^[A-Za-z0-9-]{1,32}$/.test(cid)) div.dataset.cid = cid;
  if (mid && /^[0-9a-f-]{36}$/i.test(mid)) div.dataset.mid = mid;
  if (!mine && typeof userId === 'string' && /^[0-9a-f-]{36}$/i.test(userId)) div.dataset.uid = userId;
  const av = avatar
    ? '<img src="' + escapeHtml(avatar) + '" alt="">'
    : escapeHtml(String(author || '?').substring(0, 1).toUpperCase());
  div.innerHTML = '<div class="msg-ava"><a href="#" onclick="window.showProfileModal && window.showProfileModal(event, \'' + (userId || '') + '\'); return false;" style="display:block;width:100%;height:100%;text-decoration:none;color:inherit">' + av + '</a></div>'
    + '<div class="msg-main"><span class="author" style="color:' + nameColor(author) + '">' + escapeHtml(author) + '</span>'
    + (mine ? '' : '<span class="time">' + time + '</span>')
    + '<div class="msg-text">' + renderMsgText(text) + '</div>'
            + (mine ? '<div class="msg-meta"><span class="time">' + time + '</span><span class="ticks" data-ts="' + escapeHtml(ts || '') + '" title="' + escapeHtml(tt('chat.sent')) + '">' + TICK_SVG + '</span></div>' : '')
    + '</div><div class="msg-actions"></div>';
  messagesEl.appendChild(div);
  if (!mine && mid) armFlag(div, mid, userId);  if (mid) { div.dataset.mid = mid; armActions(div, mid, userId); }
  if (mine) paintTicks();
  scrollToBottom();
}

// ── Message/user reporting (plan.md 2.1) ─────────────────────────
// Flag buttons arm once a message has a row id: history rows carry it,
// live rows get it via the message_saved patch (cid correlation keeps
// broadcast instant — no insert await on the hot path).
function armFlag(div, mid, uid) {
  if (!div || div.querySelector('.msg-flag')) return;
  if (typeof mid !== 'string' || !/^[0-9a-f-]{36}$/i.test(mid)) return;
  if (typeof uid !== 'string' || !/^[0-9a-f-]{36}$/i.test(uid)) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'msg-flag';
  b.textContent = tt('chat.flag');
  b.setAttribute('aria-label', tt('chat.reportTitle'));
  b.dataset.mid = mid;
  b.dataset.uid = uid;
  const main = div.querySelector('.msg-main');
  if (main) main.appendChild(b);
}
function armFlagForCid(cid, mid) {
  if (typeof cid !== 'string' || !/^[A-Za-z0-9-]{1,32}$/.test(cid)) return;
  const div = messagesEl.querySelector('.msg[data-cid="' + cid + '"]');
  if (!div || div.querySelector('.msg-flag')) return;
  // Sender id rides on the div (stashed at render); the patch carries
  // only cid + row id. Skip rather than guess.
  const uid = div.dataset.uid || null;
  if (uid) armFlag(div, mid, uid);
  div.dataset.mid = mid;
  armActions(div, mid, uid);
  paintReactions(mid, null);
}

// ── Reactions + pin actions on a message ─────────────────────────
// The actions row is server-gated on the server side (who may pin is
// checked against the channel's server role), so the buttons only fake
// nothing; wrong clicks return the server error as a system message.
function armActions(div, mid, uid) {
  if (!div || div.querySelector('.msg-react')) return;
  const row = div.querySelector('.msg-actions');
  if (!row) return;
  const react = document.createElement('button');
  react.type = 'button';
  react.className = 'msg-react';
  react.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  react.title = tt('chat.addReaction');
  react.dataset.mid = mid;
  react.setAttribute('aria-label', tt('chat.reactAria'));
  row.appendChild(react);
  // Personal tools: remind me about this message, or pin it for me. Both
  // are handled by chat-extras.js; the server decides what is allowed.
  const remind = document.createElement('button');
  remind.type = 'button';
  remind.className = 'msg-react msg-remind';
  remind.textContent = tt('chat.remind');
  remind.title = tt('chat.remindTitle');
  remind.dataset.mid = mid;
  row.appendChild(remind);
  if (current && current.kind === 'dm') {
    const keep = document.createElement('button');
    keep.type = 'button';
    keep.className = 'msg-react msg-keep';
    keep.textContent = tt('chat.keep');
    keep.title = tt('chat.keepTitle');
    keep.dataset.mid = mid;
    row.appendChild(keep);
  }
  const collect = document.createElement('button');
  collect.type = 'button';
  collect.className = 'msg-react msg-collect';
  collect.textContent = tt('chat.collect');
  collect.title = tt('chat.collectTitle');
  collect.dataset.mid = mid;
  row.appendChild(collect);
  if (div.classList.contains('mine')) {
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'msg-react msg-edit';
    edit.textContent = tt('chat.edit');
    edit.title = tt('chat.editTitle');
    edit.dataset.mid = mid;
    row.appendChild(edit);
    const hist = document.createElement('button');
    hist.type = 'button';
    hist.className = 'msg-react msg-history';
    hist.textContent = tt('chat.history');
    hist.title = tt('chat.historyTitle');
    hist.dataset.mid = mid;
    row.appendChild(hist);
  }
  if ((myRole === 'owner' || myRole === 'mod') && current && current.kind !== 'dm') {
    addPinBtn(div, mid);
  } else if (div.classList.contains('mine')) {
    // Authors may pin their own messages (DMs included) — server enforces it.
    addPinBtn(div, mid);
  }
}

function addPinBtn(div, mid) {
  if (div.querySelector('.msg-pin')) return;
  const row = div.querySelector('.msg-actions');
  if (!row) return;
  const pin = document.createElement('button');
  pin.type = 'button';
  pin.className = 'msg-react msg-pin';
  setPinLabel(pin, div.classList.contains('pinned'));
  pin.dataset.mid = mid;
  row.appendChild(pin);
}

function paintReactions(mid, counts) {
  if (!mid || !/^[0-9a-f-]{36}$/i.test(mid)) return;
  const div = messagesEl.querySelector('.msg[data-mid="' + mid + '"]');
  if (!div) return;
  const row = div.querySelector('.msg-actions');
  if (!row) return;
  // Drop only the counter chips; the ＋ button and (for mods) pin stay.
  row.querySelectorAll('.msg-chip').forEach(el => el.remove());
  counts = counts || {};
  var mineSet = myReacts[mid];
  Object.keys(counts).forEach(function (emoji) {
    if (!emoji || emoji.length > 8 || /[<>"'`\\]/.test(emoji)) return;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'msg-react msg-chip' + ((mineSet && mineSet.has && mineSet.has(emoji)) ? ' on' : '');
    chip.textContent = emoji + ' ' + counts[emoji];
    chip.dataset.mid = mid;
    chip.dataset.emoji = emoji;
    chip.title = tt('chat.reactWith', { emoji: emoji });
    row.appendChild(chip);
  });
}

function toggleReact(mid, emoji) {
  if (!ME) return;
  var mineSet = myReacts[mid] || (myReacts[mid] = new Set());
  var on = mineSet.has(emoji);
  if (on) mineSet.delete(emoji); else mineSet.add(emoji);
  api('/api/messages/' + mid + '/react', { method: on ? 'DELETE' : 'POST', body: JSON.stringify({ emoji: emoji }) })
    .then(function (d) {
      if (!me_visibleRow(mid)) return;
      if (d && d.error) { addSystemMessage(d.error); return; }
      if (d && d.counts) paintReactions(mid, d.counts);
    })
    .catch(function () { addSystemMessage(tt('chat.reactFailed')); });
}
function me_visibleRow(mid) { return current && messagesEl.querySelector('.msg[data-mid="' + mid + '"]'); }

function togglePin(mid) {
  // Explicit target: always sending true could only ever pin, never unpin.
  var row = messagesEl.querySelector('.msg[data-mid="' + mid + '"]');
  var on = !!(row && row.classList.contains('pinned'));
  api('/api/messages/' + mid + '/pin', { method: 'POST', body: JSON.stringify({ pin: !on }) })
    .then(function (d) {
      if (!me_visibleRow(mid)) return;
      if (d && d.error) { addSystemMessage(d.error); return; }
      var div = messagesEl.querySelector('.msg[data-mid="' + mid + '"]');
      if (div) {
        div.classList.toggle('pinned', !!(d && d.pinned));
        var pb = div.querySelector('.msg-pin');
        if (pb) setPinLabel(pb, !!(d && d.pinned));
      }
      loadPinned();
    })
    .catch(function () { addSystemMessage(tt('chat.pinFailed')); });
}

// Only owner/mods see the pin button; a fresh member's rows won't have
// the pin affordance. Message-saved arms these after WS render.
(function () { /* role can change mid-session; nothing to bind */ })();

function addSystemMessage(text, cls) {
  const div = document.createElement('div');
  div.className = 'system ' + (cls || '');
  div.textContent = text;
  messagesEl.appendChild(div);
  scrollToBottom();
}

function showTyping(name, preview) {
  var p = String(preview || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  typingEl.textContent = p ? tt('chat.typingPreview', { name: name, text: p }) + (p.length >= 80 ? '…' : '') : tt('chat.isTyping', { name: name });
  typingEl.style.display = 'block';
  clearTimeout(showTyping._t);
  showTyping._t = setTimeout(() => { typingEl.style.display = 'none'; }, 3000);
}

function scrollToBottom() {
  requestAnimationFrame(() => { messagesEl.scrollTop = messagesEl.scrollHeight; });
}

// ── Helpers ──────────────────────────────────────────────────────
// Escapes quotes too: chat interpolates fields into attributes
// (img src="…"), where a textContent round-trip would leave them live.
function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function nameColor(name) {
  name = String(name || '?');
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 70%, 65%)`;
}

function fmtTime(iso) {
  try { return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return ''; }
}

function fmtAgo(iso) {
  if (!iso) return '';
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return tt('chat.now');
  if (s < 3600) return tt('chat.minutesShort', { n: Math.floor(s / 60) });
  if (s < 86400) return tt('chat.hoursShort', { n: Math.floor(s / 3600) });
  if (s < 604800) return tt('chat.daysShort', { n: Math.floor(s / 86400) });
  try { return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }); }
  catch (e) { return ''; }
}

// ── Keyboard shortcut ────────────────────────────────────────────
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const rep = document.getElementById('reportOverlay');
    if (rep && !rep.hidden) { rep.hidden = true; return; }
    if (!searchView.hidden) hideSearch();
    else { msgInput.blur(); sidebar.classList.remove('open'); }
  }
});
function showProfileModal(e, uid) {
  if (!uid) return;
  e.preventDefault();
  var overlay = document.getElementById('userModal');
  if (overlay) { overlay.remove(); return; }
  overlay = document.createElement('div');
  overlay.id = 'userModal';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:20px;';
  overlay.innerHTML = '<div style="background:var(--panel,#14161b);border:1px solid var(--line,#262a33);border-radius:12px;padding:24px;max-width:320px;width:92vw;color:var(--ink,#f7f5ec);"><h3 style="font-family:var(--font-head);font-size:1rem;margin-bottom:4px">' + escapeHtml(tt('chat.loadingProfile')) + '</h3></div>';
  document.body.appendChild(overlay);
  fetch('/api/user?id=' + encodeURIComponent(uid)).then(function(r){ return r.json(); }).then(function(d){
    var p = d.profile || {};
    overlay.innerHTML = '<div style="background:var(--panel,#14161b);border:1px solid var(--line,#262a33);border-radius:12px;padding:24px;max-width:320px;width:92vw;color:var(--ink,#f7f5ec);">' +
      '<div style="display:flex;gap:12px;align-items:center;margin-bottom:14px;"><div style="width:48px;height:48px;border-radius:50%;background:var(--signal-tint);color:var(--signal);display:flex;align-items:center;justify-content:center;font-family:var(--font-head);font-weight:700;font-size:1.2rem;flex-shrink:0;overflow:hidden;">' + (p.display_name ? String(p.display_name).split(' ').map(function(w){return w[0];}).join('').substring(0,2).toUpperCase() : '?') + '</div><div><div style="font-family:var(--font-head);font-weight:600;font-size:1.05rem;">' + (p.display_name || '?') + '</div><div style="font-size:0.78rem;color:var(--text-secondary);font-family:Geist Mono,monospace;">' + escapeHtml(tt('chat.profileJoined', { id: p.user_id || '?', date: p.created_at ? new Date(p.created_at).toLocaleDateString() : '?' })) + '</div></div></div>' +
      (p.bio ? '<p style="font-size:0.85rem;color:var(--text-secondary);line-height:1.55;margin-bottom:12px;">' + p.bio + '</p>' : '') +
      (p.interests && p.interests.length ? '<div style="font-size:0.78rem;color:var(--text-secondary);margin-top:6px;">' + p.interests.join(', ') + '</div>' : '') +
      (p.games && p.games.length ? '<div style="margin-top:12px;"><div style="font-size:0.75rem;color:var(--text-tertiary);margin-bottom:4px;">' + escapeHtml(tt('chat.publishedGames')) + '</div>' + p.games.map(function(g){ return '<a href="/view.html?id=' + encodeURIComponent(g.id) + '" style="display:block;padding:3px 0;color:var(--signal);text-decoration:none;font-size:0.85rem;font-weight:600;">' + escapeHtml(g.title) + '</a>'; }).join('') + '</div>' : '') +
      (p.packs && p.packs.length ? '<div style="margin-top:12px;"><div style="font-size:0.75rem;color:var(--text-tertiary);margin-bottom:4px;">' + escapeHtml(tt('chat.publishedPacks')) + '</div>' + p.packs.map(function(pk){ return '<a href="/themes" style="display:block;padding:3px 0;color:var(--signal);text-decoration:none;font-size:0.85rem;font-weight:600;">' + escapeHtml(pk.name || pk.slug) + '</a>'; }).join('') + '</div>' : '') +
      (p.pack_slug ? '<div style="font-size:0.78rem;color:var(--signal);margin-top:10px;">' + escapeHtml(tt('chat.themePack', { slug: p.pack_slug })) + ' <a href="/themes" style="color:inherit">' + escapeHtml(p.pack_slug) + '</a></div>' : '') +
      '</div>';
  }).catch(function() { overlay.innerHTML = '<div style="background:var(--panel,#14161b);border:1px solid var(--line);border-radius:12px;padding:24px;max-width:320px;color:var(--ink);">' + escapeHtml(tt('chat.profileNotFound')) + '</div>'; });
  overlay.addEventListener('click', function(ev) { if (ev.target === overlay) overlay.remove(); });
}
// ── Rich text + emoji rendering ──────────────────────────────────
// Lightweight markdown-lite: **bold**, *italic*, `code`, [text](url), and
// a handful of :shortcode: emojis. Everything is HTML-escaped first, so
// user input can never inject markup.
var EMOJI_MAP = {
  ':smile:':'😀',':grin:':'😁',':laugh:':'😂',':wink:':'😉',':heart:':'❤️',
  ':thumbsup:':'👍',':thumbsdown:':'👎',':fire:':'🔥',':star:':'⭐',':rocket:':'🚀',
  ':check:':'✅',':cross:':'❌',':party:':'🎉',':eyes:':'👀',':wave:':'👋',
  ':clap:':'👏',':think:':'🤔',':cool:':'😎',':cry:':'😢',':angry:':'😡',
  ':ok:':'👌',':100:':'💯',':sparkles:':'✨',':zap:':'⚡',':sun:':'☀️',
  ':moon:':'🌙',':cloud:':'☁️',':rain:':'🌧️',':snow:':'❄️',':music:':'🎵'
};
document.addEventListener('cudic:lang', function () {
  try { renderConvs(); } catch (e) {}
  if (searchView && !searchView.hidden) { try { refreshPanel(); } catch (e) {} return; }
  if (current) { try { openConv(current); } catch (e) {} }
  else { try { showEmpty(); } catch (e) {} }
});

// Shop emoji packs: every pack's glyphs render for everyone (so a sent
// :cozy_cat: reads the same in every client), but the picker only lists the
// packs you own — that's what buying one buys.
var EMOJI_RENDER = {};
(function () {
  for (var k in EMOJI_MAP) if (Object.prototype.hasOwnProperty.call(EMOJI_MAP, k)) EMOJI_RENDER[k] = EMOJI_MAP[k];
  var packsAll = (window.CudicCosmetics && CudicCosmetics.packs) || {};
  for (var p in packsAll) {
    if (!Object.prototype.hasOwnProperty.call(packsAll, p)) continue;
    for (var code in packsAll[p]) if (Object.prototype.hasOwnProperty.call(packsAll[p], code)) EMOJI_RENDER[code] = packsAll[p][code];
  }
})();
var EMOJI_OWNED_PACKS = [];
try { EMOJI_OWNED_PACKS = JSON.parse(localStorage.getItem('cudic_emoji_packs') || '[]'); } catch (e) {}
var EMOJI_LIST = Object.keys(EMOJI_MAP).map(function (k) { return EMOJI_MAP[k]; })
  .concat(Object.keys((window.CudicCosmetics ? CudicCosmetics.emojiMap(EMOJI_OWNED_PACKS) : {})).map(function (k) {
    return CudicCosmetics.emojiMap(EMOJI_OWNED_PACKS)[k];
  }));

function inlineFmt(s) {
  s = s.replace(/:[a-z0-9_+-]+:/gi, function (m) { return EMOJI_RENDER[m.toLowerCase()] || m; });
  s = escapeHtml(s);
  s = s.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>');
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return s;
}
function codeBlock(lang, code) {
  var label = String(lang || 'code').replace(/[^a-z0-9+#._-]/gi, '').slice(0, 18) || 'code';
  return '<div class="msg-code"><div class="msg-code-head"><span>' + escapeHtml(label) + '</span>' +
    '<button type="button" class="msg-code-copy" aria-label="' + escapeHtml(tt('chat.copyCode')) + '">' + escapeHtml(tt('chat.copy')) + '</button></div>' +
    '<pre><code>' + escapeHtml(code) + '</code></pre></div>';
}
function renderMsgText(raw) {
  var lines = String(raw || '').split('\n');
  var out = [];
  var i = 0;
  while (i < lines.length) {
    var line = lines[i];
    var t = line.trim();
    if (t === '') { out.push('<br>'); i++; continue; }
    if (/^```/.test(t)) {
      var lang = t.slice(3).trim();
      var code = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        code.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      out.push(codeBlock(lang, code.join('\n')));
      continue;
    }
    if (/^---+$/.test(t)) { out.push('<hr class="msg-hr">'); i++; continue; }
    if (/^#{1,3}\s+/.test(t)) {
      var txt = t.replace(/^#+\s*/, '');
      out.push('<div class="msg-h">' + inlineFmt(txt) + '</div>');
      i++; continue;
    }
    if (/^>\s?/.test(t)) {
      out.push('<blockquote class="msg-quote">' + inlineFmt(t.replace(/^>\s?/, '')) + '</blockquote>');
      i++; continue;
    }
    if (/^[-*]\s+/.test(t)) {
      var items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push('<li>' + inlineFmt(lines[i].trim().replace(/^[-*]\s+/, '')) + '</li>');
        i++;
      }
      out.push('<ul class="msg-list">' + items.join('') + '</ul>');
      continue;
    }
    if (/^\d+\.\s+/.test(t)) {
      var items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push('<li>' + inlineFmt(lines[i].trim().replace(/^\d+\.\s+/, '')) + '</li>');
        i++;
      }
      out.push('<ol class="msg-list">' + items.join('') + '</ol>');
      continue;
    }
    out.push('<p class="msg-p">' + inlineFmt(line) + '</p>');
    i++;
  }
  return out.join('');
}

// Code blocks are HTML-escaped before they reach the DOM; the copy button
// reads the rendered code, so no raw code is stored in an attribute.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest ? e.target.closest('.msg-code-copy') : null;
  if (!b) return;
  var box = b.closest('.msg-code');
  var code = box && box.querySelector('code');
  if (!code) return;
  var text = code.textContent || '';
  var done = function () { b.textContent = tt('chat.copied'); setTimeout(function () { b.textContent = tt('chat.copy'); }, 1400); };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done).catch(function () {});
  } else {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (err) {}
    ta.remove();
  }
});

// Emoji picker
(function () {
  var btn = document.getElementById('emojiBtn');
  var picker = document.getElementById('emojiPicker');
  var input = document.getElementById('msgInput');
  if (!btn || !picker || !input) return;
  picker.innerHTML = EMOJI_LIST.map(function (e) {
    return '<button type="button" data-e="' + e + '">' + e + '</button>';
  }).join('');
  btn.addEventListener('click', function (ev) {
    ev.stopPropagation();
    picker.hidden = !picker.hidden;
  });
  picker.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.dataset || !t.dataset.e) return;
    var pos = input.selectionStart || input.value.length;
    var v = input.value;
    input.value = v.slice(0, pos) + t.dataset.e + v.slice(pos);
    input.focus();
    input.selectionStart = input.selectionEnd = pos + t.dataset.e.length;
    picker.hidden = true;
  });
  document.addEventListener('click', function (ev) {
    if (picker.hidden) return;
    if (ev.target === btn || picker.contains(ev.target)) return;
    picker.hidden = true;
  });
})();
// ── Pretext experiment: shrink-wrap chat bubbles to their tightest width ──
// Uses @chenglou/pretext (loaded on demand) to measure the widest line and
// size the bubble to it, avoiding the default 75%-of-column stretch. Falls
// back silently if the library or canvas is unavailable.
var _pretext = null;
async function loadPretext() {
  if (_pretext) return _pretext;
  try {
    _pretext = await import('https://esm.sh/@chenglou/pretext');
    return _pretext;
  } catch (e) { _pretext = null; return null; }
}
// Bubbles size themselves in CSS (width: fit-content; max-width: 75%). There used
// to be a JS shrink-wrap helper here that measured the text with a hardcoded
// '15px Geist' and wrote an inline px width onto the bubble. The guess overrode
// the stylesheet: the bubble wrapped mid-word ("hellos" -> "hello" + "s") and
// never re-flowed when the panel or window resized. Do not bring it back.
// ── Older-message pagination ──────────────────────────────────────
var loadOlderBtn = document.getElementById('loadOlderBtn');
function showLoadOlder() { if (loadOlderBtn) loadOlderBtn.hidden = false; }
function hideLoadOlder() { if (loadOlderBtn) loadOlderBtn.hidden = true; }
async function loadOlderMessages() {
  if (!current || !oldestTs) return;
  if (loadOlderBtn) { loadOlderBtn.disabled = true; loadOlderBtn.textContent = tt('chat.loadingDots'); }
  try {
    const d = await api('/api/messages?lobby=' + encodeURIComponent(current.name) + '&before=' + encodeURIComponent(oldestTs));
    const msgs = d.messages || [];
    if (!msgs.length) { hideLoadOlder(); return; }
    const beforeCount = messagesEl.childElementCount;
    const savedScroll = scrollToBottom;
    scrollToBottom = function () {};
    try {
      msgs.forEach(m => addChatMessage(m.display_name, m.text, fmtTime(m.created_at), m.users && m.users.avatar_url, m.user_id, m.created_at, m.id, null));
    } finally {
      // A throw mid-insert must not leave auto-scroll off for the session.
      scrollToBottom = savedScroll;
    }
    // move newly added nodes to the top, in order
    const all = Array.from(messagesEl.children);
    const newCount = all.length - beforeCount;
    const newNodes = all.slice(-newCount);
    newNodes.forEach(n => messagesEl.insertBefore(n, messagesEl.firstChild));
    messagesEl.scrollTop = messagesEl.scrollHeight - messagesEl.clientHeight; // best-effort; adjust below
    // restore scroll to top-ish
    messagesEl.scrollTop = 0;
    oldestTs = msgs[0].created_at;
    if (msgs.length < 100) hideLoadOlder();
  } catch (e) {
    addSystemMessage(tt('chat.olderFailed'));
  } finally {
    if (loadOlderBtn) { loadOlderBtn.disabled = false; loadOlderBtn.textContent = tt('chat.loadOlder'); }
  }
}
if (loadOlderBtn) loadOlderBtn.addEventListener('click', loadOlderMessages);

// ── Reactions: click wiring + quick picker ─────────────────────
// One delegated listener covers chips (toggle), the ＋ button (picker)
// and pin buttons, so live and history rows behave identically.
var QUICK_REACTIONS = ['👍', '👎', '❤️', '😂', '🎉', '🔥', '👀', '✨'];

function openReactPicker(btn, mid) {
  closeReactPicker();
  var p = document.createElement('div');
  p.className = 'react-picker';
  QUICK_REACTIONS.forEach(function (e) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = e;
    b.addEventListener('click', function (ev) {
      ev.stopPropagation();
      closeReactPicker();
      toggleReact(mid, e);
    });
    p.appendChild(b);
  });
  var rect = btn.getBoundingClientRect();
  p.style.position = 'fixed';
  p.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 260)) + 'px';
  p.style.top = Math.max(8, rect.top - 44) + 'px';
  document.body.appendChild(p);
}
function closeReactPicker() {
  var p = document.querySelector('.react-picker');
  if (p) p.remove();
}
messagesEl.addEventListener('click', function (ev) {
  var t = ev.target;
  if (!t || !t.closest) return;
  var chip = t.closest('.msg-chip');
  if (chip && chip.dataset.mid && chip.dataset.emoji) {
    ev.stopPropagation();
    toggleReact(chip.dataset.mid, chip.dataset.emoji);
    return;
  }
  var pinBtn = t.closest('.msg-pin');
  if (pinBtn && pinBtn.dataset.mid) {
    ev.stopPropagation();
    togglePin(pinBtn.dataset.mid);
    return;
  }
  var plus = t.closest('.msg-react');
  if (plus && plus.dataset.mid && !plus.classList.contains('msg-chip') && !plus.classList.contains('msg-pin')) {
    ev.stopPropagation();
    openReactPicker(plus, plus.dataset.mid);
    return;
  }
  closeReactPicker();
});
document.addEventListener('click', function (ev) {
  if (ev.target.closest && ev.target.closest('.react-picker')) return;
  closeReactPicker();
});

// ── Pinned shelf ─────────────────────────────────────────────
// Rendered per room from ?pinned=1; WS 'pin' events keep it live
// (the pinned-row list mutates shoulder-to-shoulder with the badges).
var pinnedRows = [];

async function loadPinned() {
  pinnedRows = [];
  if (!current || current.kind === 'dm') { renderPinnedShelf(); return; }
  var here = current;
  try {
    var d = await api('/api/messages?lobby=' + encodeURIComponent(here.name) + '&pinned=1');
    if (current !== here) return;
    pinnedRows = (d.messages || []).slice();
  } catch (e) {}
  renderPinnedShelf();
}

function renderPinnedShelf() {
  if (!pinnedShelf) return;
  if (!pinnedRows.length) { pinnedShelf.hidden = true; pinnedShelf.replaceChildren(); return; }
  var html = '<div class="ps-head">' + escapeHtml(tt('chat.pinnedHead')) + '</div>';
  pinnedRows.forEach(function (m) {
    html += '<div class="ps-row" data-pin-mid="' + escapeHtml(m.id || '') + '"><b>' + escapeHtml(m.display_name || '?') + '</b> '
      + escapeHtml(String(m.text || '').replace(/\s+/g, ' ').substring(0, 120)) + '</div>';
  });
  pinnedShelf.innerHTML = html;
  pinnedShelf.hidden = false;
  pinnedShelf.querySelectorAll('.ps-row').forEach(function (el) {
    el.addEventListener('click', function () {
      var mid = el.getAttribute('data-pin-mid');
      var div = mid && messagesEl.querySelector('.msg[data-mid="' + mid + '"]');
      if (div) {
        div.scrollIntoView({ block: 'center', behavior: 'smooth' });
        div.classList.add('pin-flash');
        setTimeout(function () { div.classList.remove('pin-flash'); }, 1200);
      } else {
        addSystemMessage(tt('chat.olderThanHistory'));
      }
    });
  });
}

// ── Mod panel (owner/mod roster) ─────────────────────────────
// Fetches GET /api/servers/:sid/members and renders per-member actions:
// kick, ban (mods too; owner-only role changes) — server enforces the
// same rules, so a stale role hides buttons but can't do anything.
modOpener.addEventListener('click', async function () {
  if (!current || !current.server_id) return;
  if (!modPanel.hidden) { modPanel.hidden = true; modPanel.replaceChildren(); modOpener.textContent = tt('chat.mod'); return; }
  modPanel.hidden = false;
  modPanel.innerHTML = '<div class="mp-head"><b>' + escapeHtml(tt('chat.members')) + '</b></div><div class="mp-empty">' + escapeHtml(tt('chat.loading')) + '</div>';
  try {
    var d = await api('/api/servers/' + current.server_id + '/members');
    renderModPanel(d);
  } catch (e) {
    modPanel.innerHTML = '<div class="mp-empty">' + escapeHtml(tt('chat.membersFailed')) + '</div>';
  }
});

function renderModPanel(d) {
  var members = (d && d.members) || [];
  var bans = (d && d.bans) || [];
  var html = '<div class="mp-head"><b>' + escapeHtml(tt('chat.members')) + '</b><span class="mp-tag">' + members.length + '</span></div>';
  if (!members.length) html += '<div class="mp-empty">' + escapeHtml(tt('chat.nobodyHere')) + '</div>';
  members.forEach(function (m) {
    if (m.role === 'owner' || m.user_id === ME) return;   // owner + self: not actionable
    var acts = '';
    if (myRole === 'owner') {
      acts += '<button class="mp-btn" data-mact="role" data-uid="' + m.user_id + '">' + (m.role === 'mod' ? tt('chat.demote') : tt('chat.makeMod')) + '</button>';
    }
    acts += '<button class="mp-btn" data-mact="kick" data-uid="' + m.user_id + '">' + escapeHtml(tt('chat.kick')) + '</button>';
    acts += '<button class="mp-btn danger" data-mact="ban" data-uid="' + m.user_id + '">' + escapeHtml(tt('chat.ban')) + '</button>';
    html += '<div class="mp-row"><span class="mp-name">' + escapeHtml(m.display_name || tt('chat.unknown')) + '</span>'
      + '<span class="mp-tag">' + escapeHtml(m.role === 'owner' ? tt('chat.roleOwner') : m.role === 'mod' ? tt('chat.roleMod') : tt('chat.roleMember')) + '</span>' + acts + '</div>';
  });
  if (bans.length) {
    html += '<div class="mp-head" style="margin-top:10px"><b>' + escapeHtml(tt('chat.banned')) + '</b></div>';
    bans.forEach(function (b) {
      var act = (myRole === 'owner' || myRole === 'mod')
        ? '<button class="mp-btn" data-mact="unban" data-uid="' + b.user_id + '">' + escapeHtml(tt('chat.unban')) + '</button>' : '';
      html += '<div class="mp-row"><span class="mp-name">' + escapeHtml(b.name || tt('chat.unknown')) + '</span>'
        + (b.reason ? '<span class="mp-tag">' + escapeHtml(String(b.reason).substring(0, 40)) + '</span>' : '') + act + '</div>';
    });
  }
  modPanel.innerHTML = html;
}

modPanel.addEventListener('click', async function (ev) {
  var btn = ev.target.closest && ev.target.closest('.mp-btn[data-mact]');
  if (!btn || !current || !current.server_id) return;
  var act = btn.getAttribute('data-mact');
  var uid = btn.getAttribute('data-uid');
  var sid = current.server_id;
  if (!/^[0-9a-f-]{36}$/i.test(uid || '')) return;
  btn.disabled = true;
  try {
    if (act === 'role') {
      // Toggle: a member becomes a mod, a mod goes back to member.
      var cur = (btn.textContent === 'Demote') ? 'member' : 'mod';
      await api('/api/servers/' + sid + '/members/' + uid, { method: 'PUT', body: JSON.stringify({ role: cur }) });
    } else if (act === 'kick') {
      await api('/api/servers/' + sid + '/members/' + uid, { method: 'DELETE' });
    } else if (act === 'ban') {
      await api('/api/servers/' + sid + '/bans/' + uid, { method: 'POST', body: JSON.stringify({}) });
    } else if (act === 'unban') {
      await api('/api/servers/' + sid + '/bans/' + uid, { method: 'DELETE' });
    }
    var d = await api('/api/servers/' + sid + '/members');
    renderModPanel(d);
  } catch (e) {
    btn.disabled = false;
    addSystemMessage(tt('chat.modActionFailed'));
  }
});

