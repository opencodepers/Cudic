/* file: public/server-community.js
 * what: one page for the community pack — prompts, spotlight, suggestions and
 *   votes, LFG, game nights/public events, member cards with nicknames, titles,
 *   status and intro tags, warnings, and the owner's inactivity read.
 * invariants: the API decides who may write; this page only renders the forms
 *   the role allows. Everything user-written is escaped before it reaches HTML.
 *   With no explicit sid, the page picks one of the signed-in user's servers and
 *   rewrites the URL, so /server-community is a usable direct link.
 */
(function () {
  function urlSid() {
    try {
      var q = new URLSearchParams(location.search);
      var direct = q.get('sid') || q.get('id') || q.get('server');
      if (direct) return direct;
      var fromPath = /^\/server\/([A-Za-z0-9-]{6,50})\/?$/.exec(location.pathname);
      if (fromPath) return fromPath[1];
      var fromRef = /\/server\/([A-Za-z0-9-]{6,50})(?:[/?#]|$)/.exec(document.referrer || '');
      if (fromRef) return fromRef[1];
      return '';
    } catch (e) { return ''; }
  }
  var SID = urlSid();
  var T = '', D = null;
  function $(id) { return document.getElementById(id); }
  function apiHost() { return (typeof WS_URL !== 'undefined' && WS_URL) ? WS_URL.replace(/^wss?:\/\//, 'https://') : ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // English literals stay here as the pre-dictionary fallback; every render
  // function runs again on cudic:lang, so a list never stays English.
  // (T is already the auth token in this file, hence tx.)
  var EN = {
    'community.requestFailed': 'Request failed.',
    'time.never': 'never', 'time.justNow': 'just now',
    'time.mAgo': '{n}m ago', 'time.hAgo': '{n}h ago', 'time.dAgo': '{n}d ago',
    'time.moAgo': '{n}mo ago', 'time.yAgo': '{n}y ago',
    'time.years': '{n}y', 'time.months': '{n}mo', 'time.anniversary': ' · anniversary today',
    'community.warningFromOwner': 'Warning from the owner',
    'community.iUnderstand': 'I understand',
    'community.promptDaily': 'Prompt of the day',
    'community.setFor': 'Set for {date}',
    'community.noPromptToday': 'No prompt yet today.',
    'community.dailyPh': 'What should the server talk about today?',
    'community.setPrompt': 'Set prompt',
    'community.channelDailyAria': 'Channel for the daily prompt',
    'community.channelWeeklyAria': 'Channel for the weekly topic',
    'community.post': 'Post', 'community.postPin': 'Post & pin',
    'community.weeklyTopic': 'Weekly topic',
    'community.weekOf': 'Week of {date}',
    'community.noTopicWeek': 'No topic for this week.',
    'community.weeklyPh': 'A topic for the whole week',
    'community.setTopic': 'Set topic',
    'community.spotlight': 'Spotlight',
    'community.spotlightBlurb': 'A member worth knowing.',
    'community.noSpotlight': 'No spotlight right now.',
    'community.chooseMember': 'Choose a member…',
    'community.whyThem': 'Why them?',
    'community.clear': 'Clear',
    'community.nextUp': 'Next up',
    'community.public': 'Public', 'community.membersOnly': 'Members only',
    'community.nothingScheduled': 'Nothing scheduled yet. Owners and mods can add a game night.',
    'community.jumpSuggestions': 'Suggestions ({n})',
    'community.jumpLfg': 'LFG ({n})',
    'community.jumpMembers': 'Members ({n})',
    'community.pickChannel': 'Pick a channel first.',
    'community.postedPinned': 'Posted and pinned.',
    'community.posted': 'Posted.',
    'community.newSuggestion': 'New suggestion',
    'community.sugTitlePh': 'A short title',
    'community.sugBodyPh': 'Why it would help (optional)',
    'community.sugCountOne': '1 suggestion',
    'community.sugCountOther': '{n} suggestions',
    'community.noSuggestions': 'No suggestions yet — be the first.',
    'community.lfgTitle': 'Looking for group',
    'community.game': 'Game', 'community.slots': 'Slots',
    'community.lfgNotePh': 'Rank, region, what you need (optional)',
    'community.lfgOpen': '{n} open',
    'community.anyTime': 'any time',
    'community.slotsCount': '{n} slots',
    'community.remove': 'Remove',
    'community.noOpenPosts': 'No open posts.',
    'community.scheduleNight': 'Schedule a night',
    'community.nightTitlePh': 'Friday Minecraft',
    'community.add': 'Add',
    'community.notePh': 'Note (optional)',
    'community.upcoming': 'Upcoming',
    'community.publicEvent': 'Public event',
    'community.deleteEvent': 'Delete event',
    'community.noNights': 'No nights scheduled.',
    'community.membersTitle': 'Members',
    'community.searchMembersPh': 'Search name, nickname, title or tag',
    'community.inactivity': 'Inactivity',
    'community.inactivityNote': 'Members with no message in the window. Nobody is removed automatically.',
    'community.days30': '30 days', 'community.days60': '60 days',
    'community.days90': '90 days', 'community.days180': '180 days',
    'community.check': 'Check', 'community.checking': 'Checking…',
    'community.everyonePosted': 'Everyone has posted inside {n} days.',
    'community.neverPosted': 'never posted',
    'community.titleField': 'Title', 'community.warn': 'Warn',
    'community.warnPrompt': 'Reason for the warning:',
    'community.warnIssued': 'Warning issued.',
    'community.spotBlurbPrompt': 'Spotlight blurb for this member:',
    'community.yourCardIn': 'Your card in {server}',
    'community.cardNote': 'Only members of this server see the card. Your account name and avatar stay as they are.',
    'community.nicknamePh': 'Nickname',
    'community.statusPh': 'Status — what are you working on?',
    'community.introPh': 'Intro card: who you are, what you build, what you want to play',
    'community.tagsPh': 'Tags, comma separated',
    'community.saveCard': 'Save card',
    'community.titleFromOwner': 'Title from the owner: {title}',
    'community.memberOne': '1 member', 'community.memberOther': '{n} members',
    'community.suggestionOne': '1 suggestion', 'community.suggestionOther': '{n} suggestions',
    'community.upcomingOne': '1 upcoming', 'community.upcomingOther': '{n} upcoming',
    'community.roleView': '{role} view',
    'community.noServer': 'No server yet — join or create one first.',
    'community.signIn': 'Sign in to open a server community.',
    'community.choosing': 'Choosing one of your servers…',
    'community.title': 'Community'
  };
  function tx(k, v) {
    var key = k.indexOf('pages.') === 0 ? k : 'pages.' + k;
    try { if (window.CudicI18n) { var t = CudicI18n.t(key, v); if (t && t !== key) return t; } } catch (e) {}
    var s = EN[k] || k;
    return v ? s.replace(/\{(\w+)\}/g, function (m, key2) { return v[key2] != null ? v[key2] : m; }) : s;
  }
  function plural(n, one, other) { return n === 1 ? tx(one) : tx(other, { n: n }); }
  async function token() {
    try {
      if (window.getAuthToken) { var t = await window.getAuthToken(); if (t) return t; }
      // This page no longer loads sidebar.js, which owns getAuthToken. auth.js
      // still exposes getSession, so use that before the localStorage fallback.
      if (typeof window.getSession === 'function') {
        var session = await window.getSession();
        if (session && session.access_token) return session.access_token;
      }
      var raw = localStorage.getItem('sb-qgcydphkaujomxyzwcht-auth-token');
      var s = JSON.parse(raw);
      return (s && s.access_token) || raw;
    } catch (e) { return null; }
  }
  function isoWhen(v) {
    if (!v) return null;
    var d = new Date(v);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  async function req(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ Authorization: 'Bearer ' + T }, opts.headers || {});
    var r = await fetch(apiHost() + path, opts);
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(d.text || d.error || tx('community.requestFailed'));
    return d;
  }
  function msg(id, text, bad) { var el = $(id); if (el) { el.textContent = text || ''; el.className = 'cm-msg' + (bad ? ' bad' : ''); } }
  function ago(iso) {
    if (!iso) return tx('time.never');
    var s = Math.floor((Date.now() - Date.parse(iso)) / 1000);
    if (s < 60) return tx('time.justNow');
    if (s < 3600) return tx('time.mAgo', { n: Math.floor(s / 60) });
    if (s < 86400) return tx('time.hAgo', { n: Math.floor(s / 3600) });
    if (s < 2592000) return tx('time.dAgo', { n: Math.floor(s / 86400) });
    if (s < 31536000) return tx('time.moAgo', { n: Math.floor(s / 2592000) });
    return tx('time.yAgo', { n: Math.floor(s / 31536000) });
  }
  function joined(iso) {
    if (!iso) return '';
    var d = new Date(iso), now = new Date();
    var years = now.getFullYear() - d.getFullYear();
    var today = now.getMonth() === d.getMonth() && now.getDate() === d.getDate();
    var span = years > 0 ? tx('time.years', { n: years }) : tx('time.months', { n: Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 2592000000)) });
    return span + (today && years > 0 ? tx('time.anniversary') : '');
  }

  function renderWarnings() {
    var box = $('cmWarnings');
    var rows = (D && D.warnings) || [];
    if (!rows.length) { box.replaceChildren(); return; }
    box.innerHTML = rows.map(function (w) {
      return '<div class="cm-warn"><b>' + esc(tx('community.warningFromOwner')) + '</b><p class="cm-muted" style="margin:4px 0 8px;color:var(--text-primary)">' + esc(w.reason) + '</p>'
        + '<button type="button" class="small" data-ack="' + esc(w.id) + '">' + esc(tx('community.iUnderstand')) + '</button></div>';
    }).join('');
    box.querySelectorAll('[data-ack]').forEach(function (b) {
      b.onclick = async function () {
        try { await req('/api/servers/' + SID + '/warnings/' + b.getAttribute('data-ack') + '/ack', { method: 'POST' }); await load(); }
        catch (e) { alert(e.message); }
      };
    });
  }

  function channelOptions(selected) {
    return (D.channels || []).map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (selected === c.id ? ' selected' : '') + '>#' + esc(c.name) + '</option>';
    }).join('');
  }

  function renderOverview() {
    var p = D.prompts || {};
    var html = '';
    var chans = channelOptions((D.channels || [])[0] && D.channels[0].id);
    html += '<div class="cm-card"><h2>' + esc(tx('community.promptDaily')) + '</h2>'
      + (p.daily ? '<div class="cm-prompt">' + esc(p.daily.body) + '</div><div class="cm-muted">' + esc(tx('community.setFor', { date: p.daily.active_on })) + '</div>'
        : '<div class="cm-empty">' + esc(tx('community.noPromptToday')) + '</div>')
      + (D.owner ? '<div class="cm-row" style="margin-top:10px"><input id="dailyPrompt" maxlength="300" placeholder="' + esc(tx('community.dailyPh')) + '"><button type="button" class="primary" id="saveDaily">' + esc(tx('community.setPrompt')) + '</button></div><div class="cm-msg" id="dailyMsg"></div>' : '')
      + (D.owner && p.daily && chans ? '<div class="cm-row" style="margin-top:6px"><select id="dailyChannel" aria-label="' + esc(tx('community.channelDailyAria')) + '">' + chans + '</select><button type="button" id="postDaily">' + esc(tx('community.post')) + '</button><button type="button" id="pinDaily">' + esc(tx('community.postPin')) + '</button></div>' : '')
      + '</div>';
    html += '<div class="cm-card"><h2>' + esc(tx('community.weeklyTopic')) + '</h2>'
      + (p.weekly ? '<div class="cm-prompt">' + esc(p.weekly.body) + '</div><div class="cm-muted">' + esc(tx('community.weekOf', { date: p.weekly.active_on })) + '</div>'
        : '<div class="cm-empty">' + esc(tx('community.noTopicWeek')) + '</div>')
      + (D.owner ? '<div class="cm-row" style="margin-top:10px"><input id="weeklyPrompt" maxlength="300" placeholder="' + esc(tx('community.weeklyPh')) + '"><button type="button" class="primary" id="saveWeekly">' + esc(tx('community.setTopic')) + '</button></div><div class="cm-msg" id="weeklyMsg"></div>' : '')
      + (D.owner && p.weekly && chans ? '<div class="cm-row" style="margin-top:6px"><select id="weeklyChannel" aria-label="' + esc(tx('community.channelWeeklyAria')) + '">' + chans + '</select><button type="button" id="postWeekly">' + esc(tx('community.post')) + '</button><button type="button" id="pinWeekly">' + esc(tx('community.postPin')) + '</button></div>' : '')
      + '</div>';
    var spot = D.spotlight;
    html += '<div class="cm-card"><h2>' + esc(tx('community.spotlight')) + '</h2>'
      + (spot ? '<h3>' + esc(spot.name) + '</h3><p class="cm-muted" style="color:var(--text-secondary);font-size:.88rem">' + esc(spot.blurb || tx('community.spotlightBlurb')) + '</p>'
        : '<div class="cm-empty">' + esc(tx('community.noSpotlight')) + '</div>')
      + (D.owner ? '<div class="cm-row" style="margin-top:10px"><select id="spotUser"><option value="">' + esc(tx('community.chooseMember')) + '</option>'
        + D.roster.map(function (m) { return '<option value="' + esc(m.user_id) + '">' + esc(m.nickname || m.name) + '</option>'; }).join('')
        + '</select><input id="spotBlurb" maxlength="240" placeholder="' + esc(tx('community.whyThem')) + '"><button type="button" class="primary" id="saveSpot">' + esc(tx('community.spotlight')) + '</button>'
        + (spot ? '<button type="button" id="clearSpot">' + esc(tx('community.clear')) + '</button>' : '') + '</div><div class="cm-msg" id="spotMsg"></div>' : '')
      + '</div>';
    var next = (D.nights || [])[0];
    html += '<div class="cm-card"><h2>' + esc(tx('community.nextUp')) + '</h2>'
      + (next ? '<div class="cm-night"><div><h3>' + esc(next.title) + '</h3><div class="cm-muted">' + (next.game ? esc(next.game) + ' · ' : '') + (next.is_public ? esc(tx('community.public')) : esc(tx('community.membersOnly'))) + (next.note ? ' · ' + esc(next.note) : '') + '</div></div><time>' + esc(new Date(next.starts_at).toLocaleString()) + '</time></div>'
        : '<div class="cm-empty">' + esc(tx('community.nothingScheduled')) + '</div>')
      + '<div class="cm-row" style="margin-top:10px"><button type="button" data-tabjump="suggestions">' + esc(tx('community.jumpSuggestions', { n: D.suggestions.length })) + '</button><button type="button" data-tabjump="lfg">' + esc(tx('community.jumpLfg', { n: D.lfg.length })) + '</button><button type="button" data-tabjump="members">' + esc(tx('community.jumpMembers', { n: D.roster.length })) + '</button></div>'
      + '</div>';
    $('cmOverview').innerHTML = html;
    $('cmOverview').querySelectorAll('[data-tabjump]').forEach(function (b) {
      b.onclick = function () { showTab(b.getAttribute('data-tabjump')); };
    });
    if (D.owner) {
      $('saveDaily').onclick = function () { savePrompt('daily', $('dailyPrompt').value, 'dailyMsg'); };
      $('saveWeekly').onclick = function () { savePrompt('weekly', $('weeklyPrompt').value, 'weeklyMsg'); };
      if ($('postDaily')) $('postDaily').onclick = function () { postPrompt(p.daily.id, $('dailyChannel').value, false, 'dailyMsg'); };
      if ($('pinDaily')) $('pinDaily').onclick = function () { postPrompt(p.daily.id, $('dailyChannel').value, true, 'dailyMsg'); };
      if ($('postWeekly')) $('postWeekly').onclick = function () { postPrompt(p.weekly.id, $('weeklyChannel').value, false, 'weeklyMsg'); };
      if ($('pinWeekly')) $('pinWeekly').onclick = function () { postPrompt(p.weekly.id, $('weeklyChannel').value, true, 'weeklyMsg'); };
      $('saveSpot').onclick = async function () {
        try {
          await req('/api/servers/' + SID + '/spotlight', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: $('spotUser').value, blurb: $('spotBlurb').value }) });
          await load();
        } catch (e) { msg('spotMsg', e.message, true); }
      };
      if ($('clearSpot')) $('clearSpot').onclick = async function () {
        try { await req('/api/servers/' + SID + '/spotlight', { method: 'DELETE' }); await load(); } catch (e) { msg('spotMsg', e.message, true); }
      };
    }
  }

  async function savePrompt(kind, body, id) {
    try {
      await req('/api/servers/' + SID + '/prompts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: kind, body: body }) });
      await load();
    } catch (e) { msg(id, e.message, true); }
  }

  async function postPrompt(id, channelId, pin, boxId) {
    if (!channelId) { msg(boxId, tx('community.pickChannel'), true); return; }
    try {
      await req('/api/servers/' + SID + '/prompts/' + id + '/post', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelId: channelId, pin: pin === true }),
      });
      msg(boxId, pin ? tx('community.postedPinned') : tx('community.posted'));
    } catch (e) { msg(boxId, e.message, true); }
  }

  function renderSuggestions() {
    var rows = D.suggestions.toSorted(function (a, b) { return (b.votes - a.votes) || String(b.created_at).localeCompare(String(a.created_at)); });
    var html = '<div class="cm-card"><h2>' + esc(tx('community.newSuggestion')) + '</h2><div class="cm-row"><input id="sugTitle" maxlength="80" placeholder="' + esc(tx('community.sugTitlePh')) + '"><button type="button" class="primary" id="sugPost">' + esc(tx('community.post')) + '</button></div>'
      + '<textarea id="sugBody" rows="2" maxlength="600" placeholder="' + esc(tx('community.sugBodyPh')) + '" style="width:100%;margin-top:8px"></textarea><div class="cm-msg" id="sugMsg"></div></div>';
    html += '<div class="cm-card"><h2>' + esc(plural(rows.length, 'community.sugCountOne', 'community.sugCountOther')) + '</h2><div class="cm-list">'
      + (rows.length ? rows.map(function (s) {
        return '<div class="cm-item"><div class="cm-row" style="align-items:flex-start"><button type="button" class="small' + (s.mine ? ' primary' : '') + '" data-vote="' + esc(s.id) + '"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-1px"><path d="m6 15 6-6 6 6"/></svg> ' + s.votes + '</button>'
          + '<div style="flex:1"><b>' + esc(s.title) + '</b><div class="cm-muted">' + esc(s.body || '') + '</div>'
          + '<div class="cm-muted" style="font-size:.72rem;margin-top:4px">' + esc(s.name) + ' · ' + ago(s.created_at) + ' · ' + esc(s.status) + '</div></div>'
          + (D.mod ? '<select data-status="' + esc(s.id) + '">' + ['open', 'planned', 'done', 'declined'].map(function (v) { return '<option value="' + v + '"' + (s.status === v ? ' selected' : '') + '>' + esc(tx('community.status' + v.charAt(0).toUpperCase() + v.slice(1))) + '</option>'; }).join('') + '</select>' : '')
          + '</div></div>';
      }).join('') : '<div class="cm-empty">' + esc(tx('community.noSuggestions')) + '</div>') + '</div></div>';
    $('cmSuggestions').innerHTML = html;
    $('sugPost').onclick = async function () {
      try {
        await req('/api/servers/' + SID + '/suggestions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: $('sugTitle').value, body: $('sugBody').value }) });
        await load();
      } catch (e) { msg('sugMsg', e.message, true); }
    };
    $('cmSuggestions').querySelectorAll('[data-vote]').forEach(function (b) {
      b.onclick = async function () {
        try { await req('/api/servers/' + SID + '/suggestions/' + b.getAttribute('data-vote') + '/vote', { method: 'POST' }); await load(); } catch (e) { msg('sugMsg', e.message, true); }
      };
    });
    $('cmSuggestions').querySelectorAll('[data-status]').forEach(function (s) {
      s.onchange = async function () {
        try { await req('/api/servers/' + SID + '/suggestions/' + s.getAttribute('data-status'), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: s.value }) }); await load(); } catch (e) { msg('sugMsg', e.message, true); }
      };
    });
  }

  function renderLfg() {
    var html = '<div class="cm-card"><h2>' + esc(tx('community.lfgTitle')) + '</h2><div class="cm-row"><input id="lfgGame" maxlength="60" placeholder="' + esc(tx('community.game')) + '"><input id="lfgWhen" type="datetime-local"><input id="lfgSlots" type="number" min="2" max="20" value="4" style="max-width:80px" title="' + esc(tx('community.slots')) + '"><button type="button" class="primary" id="lfgPost">' + esc(tx('community.post')) + '</button></div>'
      + '<input id="lfgNote" maxlength="200" placeholder="' + esc(tx('community.lfgNotePh')) + '" style="width:100%;margin-top:8px"><div class="cm-msg" id="lfgMsg"></div></div>';
    html += '<div class="cm-card"><h2>' + esc(tx('community.lfgOpen', { n: D.lfg.length })) + '</h2><div class="cm-list">'
      + (D.lfg.length ? D.lfg.map(function (l) {
        var owner = l.user_id === D.me_id || D.mod;
        return '<div class="cm-item"><div class="cm-night"><div><b>' + esc(l.game) + '</b>' + (l.note ? ' <span class="cm-muted">· ' + esc(l.note) + '</span>' : '')
          + '<div class="cm-muted" style="font-size:.72rem">' + (l.starts_at ? new Date(l.starts_at).toLocaleString() : esc(tx('community.anyTime'))) + ' · ' + esc(tx('community.slotsCount', { n: l.slots })) + '</div></div>'
          + (owner ? '<button type="button" class="small danger" data-lfgdel="' + esc(l.id) + '">' + esc(tx('community.remove')) + '</button>' : '') + '</div></div>';
      }).join('') : '<div class="cm-empty">' + esc(tx('community.noOpenPosts')) + '</div>') + '</div></div>';
    $('cmLfg').innerHTML = html;
    $('lfgPost').onclick = async function () {
      try {
        await req('/api/servers/' + SID + '/lfg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: $('lfgGame').value, note: $('lfgNote').value, slots: $('lfgSlots').value, starts_at: isoWhen($('lfgWhen').value) }) });
        await load();
      } catch (e) { msg('lfgMsg', e.message, true); }
    };
    $('cmLfg').querySelectorAll('[data-lfgdel]').forEach(function (b) {
      b.onclick = async function () {
        try { await req('/api/servers/' + SID + '/lfg/' + b.getAttribute('data-lfgdel'), { method: 'DELETE' }); await load(); } catch (e) { msg('lfgMsg', e.message, true); }
      };
    });
  }

  function renderNights() {
    var html = '';
    if (D.mod) {
      html += '<div class="cm-card"><h2>' + esc(tx('community.scheduleNight')) + '</h2><div class="cm-row"><input id="nightTitle" maxlength="80" placeholder="' + esc(tx('community.nightTitlePh')) + '"><input id="nightGame" maxlength="60" placeholder="' + esc(tx('community.game')) + '"><input id="nightWhen" type="datetime-local"><button type="button" class="primary" id="nightPost">' + esc(tx('community.add')) + '</button></div>'
        + '<div class="cm-row" style="margin-top:8px"><input id="nightNote" maxlength="240" placeholder="' + esc(tx('community.notePh')) + '" style="flex:1"><label class="cm-muted" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="nightPublic" checked style="min-width:0"> ' + esc(tx('community.public')) + '</label></div><div class="cm-msg" id="nightMsg"></div></div>';
    }
    html += '<div class="cm-card"><h2>' + esc(tx('community.upcoming')) + '</h2><div class="cm-list">'
      + (D.nights.length ? D.nights.map(function (n) {
        return '<div class="cm-item"><div class="cm-night"><div><b>' + esc(n.title) + '</b><div class="cm-muted">' + (n.game ? esc(n.game) + ' · ' : '') + (n.is_public ? esc(tx('community.publicEvent')) : esc(tx('community.membersOnly'))) + (n.note ? ' · ' + esc(n.note) : '') + '</div></div>'
          + '<span class="cm-row"><time>' + esc(new Date(n.starts_at).toLocaleString()) + '</time>' + (D.mod ? '<button type="button" class="small danger" data-nightdel="' + esc(n.id) + '" aria-label="' + esc(tx('community.deleteEvent')) + '"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>' : '') + '</span></div></div>';
      }).join('') : '<div class="cm-empty">' + esc(tx('community.noNights')) + '</div>') + '</div></div>';
    $('cmNights').innerHTML = html;
    if (D.mod) {
      $('nightPost').onclick = async function () {
        try {
          await req('/api/servers/' + SID + '/nights', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: $('nightTitle').value, game: $('nightGame').value, note: $('nightNote').value, starts_at: isoWhen($('nightWhen').value), is_public: $('nightPublic').checked }) });
          await load();
        } catch (e) { msg('nightMsg', e.message, true); }
      };
      $('cmNights').querySelectorAll('[data-nightdel]').forEach(function (b) {
        b.onclick = async function () {
          try { await req('/api/servers/' + SID + '/nights/' + b.getAttribute('data-nightdel'), { method: 'DELETE' }); await load(); } catch (e) { msg('nightMsg', e.message, true); }
        };
      });
    }
  }

  function renderMembers() {
    var html = '<div class="cm-card"><h2>' + esc(tx('community.membersTitle')) + '</h2><div class="cm-row"><input id="memberSearch" placeholder="' + esc(tx('community.searchMembersPh')) + '"><span class="cm-muted" id="memberCount">' + D.roster.length + '</span></div></div>'
      + '<div class="cm-grid" id="memberGrid">' + D.roster.map(memberCard).join('') + '</div>';
    if (D.owner) html += '<div class="cm-card" style="margin-top:14px"><h2>' + esc(tx('community.inactivity')) + '</h2><p class="cm-muted">' + esc(tx('community.inactivityNote')) + '</p><div class="cm-row" style="margin-top:8px"><select id="inactiveDays"><option value="30">' + esc(tx('community.days30')) + '</option><option value="60">' + esc(tx('community.days60')) + '</option><option value="90">' + esc(tx('community.days90')) + '</option><option value="180">' + esc(tx('community.days180')) + '</option></select><button type="button" id="loadInactive">' + esc(tx('community.check')) + '</button></div><div id="inactiveList" style="margin-top:10px"></div></div>';
    $('cmMembers').innerHTML = html;
    var search = $('memberSearch');
    search.oninput = function () {
      var q = search.value.toLowerCase();
      $('memberGrid').querySelectorAll('.cm-member').forEach(function (el) {
        el.hidden = q && el.textContent.toLowerCase().indexOf(q) < 0;
      });
    };
    $('cmMembers').querySelectorAll('[data-title]').forEach(function (b) {
      b.onclick = async function () {
        var uid = b.getAttribute('data-title');
        var val = $('title-' + uid).value;
        try { await req('/api/servers/' + SID + '/community/members/' + uid, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: val }) }); await load(); } catch (e) { alert(e.message); }
      };
    });
    $('cmMembers').querySelectorAll('[data-warn]').forEach(function (b) {
      b.onclick = async function () {
        var reason = prompt(tx('community.warnPrompt'));
        if (!reason) return;
        try { await req('/api/servers/' + SID + '/warnings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: b.getAttribute('data-warn'), reason: reason }) }); alert(tx('community.warnIssued')); } catch (e) { alert(e.message); }
      };
    });
    $('cmMembers').querySelectorAll('[data-spot]').forEach(function (b) {
      b.onclick = async function () {
        var blurb = prompt(tx('community.spotBlurbPrompt'));
        if (blurb === null) return;
        try { await req('/api/servers/' + SID + '/spotlight', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: b.getAttribute('data-spot'), blurb: blurb }) }); await load(); } catch (e) { alert(e.message); }
      };
    });
    if (D.owner) {
      $('loadInactive').onclick = async function () {
        var box = $('inactiveList');
        box.innerHTML = '<div class="cm-empty">' + esc(tx('community.checking')) + '</div>';
        try {
          var d = await req('/api/servers/' + SID + '/inactive?days=' + $('inactiveDays').value);
          box.innerHTML = d.inactive.length ? '<div class="cm-list">' + d.inactive.map(function (m) {
            return '<div class="cm-item cm-row"><span style="flex:1"><b>' + esc(m.name) + '</b> <span class="cm-muted">· ' + esc(m.role) + '</span></span><span class="cm-muted">' + (m.last_message_at ? ago(m.last_message_at) : esc(tx('community.neverPosted'))) + '</span></div>';
          }).join('') + '</div>' : '<div class="cm-empty">' + esc(tx('community.everyonePosted', { n: d.days })) + '</div>';
        } catch (e) { box.innerHTML = '<div class="cm-empty">' + esc(e.message) + '</div>'; }
      };
    }
  }

  function memberCard(m) {
    var name = m.nickname || m.name;
    var ava = m.avatar ? '<img src="' + esc(m.avatar) + '" alt="" loading="lazy" onerror="this.remove()">' : esc(String(name).slice(0, 2).toUpperCase());
    return '<div class="cm-member"><div class="cm-member-head"><span class="cm-ava">' + ava + '</span><div style="min-width:0"><div class="cm-member-name">' + esc(name) + (m.title ? ' <span class="cm-member-role" style="border:1px solid var(--line);border-radius:999px;padding:2px 6px">' + esc(m.title) + '</span>' : '') + '</div>'
      + '<div class="cm-member-role">' + esc(m.role) + (m.joined_at ? ' · ' + esc(joined(m.joined_at)) : '') + '</div></div></div>'
      + (m.status ? '<p class="cm-muted" style="margin:7px 0 0">' + esc(m.status) + '</p>' : '')
      + (m.intro ? '<p class="cm-muted" style="margin:6px 0 0;color:var(--text-secondary)">' + esc(m.intro) + '</p>' : '')
      + ((m.intro_tags || []).length ? '<div class="cm-tags">' + m.intro_tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' : '')
      + (D.owner && m.role !== 'owner' ? '<div class="cm-row" style="margin-top:8px"><input id="title-' + esc(m.user_id) + '" maxlength="32" value="' + esc(m.title) + '" placeholder="' + esc(tx('community.titleField')) + '"><button type="button" class="small" data-title="' + esc(m.user_id) + '">' + esc(tx('community.titleField')) + '</button><button type="button" class="small" data-warn="' + esc(m.user_id) + '">' + esc(tx('community.warn')) + '</button><button type="button" class="small" data-spot="' + esc(m.user_id) + '">' + esc(tx('community.spotlight')) + '</button></div>' : '')
      + '</div>';
  }

  function renderMe() {
    var me = D.me || {};
    $('cmMe').innerHTML = '<div class="cm-card"><h2>' + esc(tx('community.yourCardIn', { server: D.server.name })) + '</h2>'
      + '<p class="cm-muted">' + esc(tx('community.cardNote')) + '</p>'
      + '<div class="cm-row" style="margin-top:10px"><input id="meNick" maxlength="24" placeholder="' + esc(tx('community.nicknamePh')) + '" value="' + esc(me.nickname) + '"><input id="meStatus" maxlength="80" placeholder="' + esc(tx('community.statusPh')) + '" value="' + esc(me.status) + '"></div>'
      + '<textarea id="meIntro" rows="4" maxlength="400" placeholder="' + esc(tx('community.introPh')) + '" style="width:100%;margin-top:8px">' + esc(me.intro) + '</textarea>'
      + '<div class="cm-row" style="margin-top:8px"><input id="meTags" maxlength="120" placeholder="' + esc(tx('community.tagsPh')) + '" value="' + esc((me.intro_tags || []).join(', ')) + '"><button type="button" class="primary" id="meSave">' + esc(tx('community.saveCard')) + '</button></div>'
      + (me.title ? '<p class="cm-muted" style="margin-top:8px">' + esc(tx('community.titleFromOwner', { title: me.title })) + '</p>' : '')
      + '<div class="cm-msg" id="meMsg"></div></div>';
    $('meSave').onclick = async function () {
      try {
        await req('/api/servers/' + SID + '/me', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: $('meNick').value, status: $('meStatus').value, intro: $('meIntro').value, intro_tags: $('meTags').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean) }) });
        await load();
      } catch (e) { msg('meMsg', e.message, true); }
    };
  }

  function showTab(name) {
    document.querySelectorAll('.cm-tab').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === name); });
    document.querySelectorAll('.cm-pane').forEach(function (s) { s.hidden = s.getAttribute('data-pane') !== name; });
  }

  function syncLinks() {
    if (!SID) return;
    var back = $('cmBack');
    if (back) back.href = '/server/' + encodeURIComponent(SID);
    var open = $('cmServerLink');
    if (open) open.href = '/server/' + encodeURIComponent(SID);
  }

  function renderAll() {
    syncLinks();
    $('cmName').textContent = D.server.name || tx('community.title');
    $('cmSub').textContent = plural(D.roster.length, 'community.memberOne', 'community.memberOther') + ' · ' + plural(D.suggestions.length, 'community.suggestionOne', 'community.suggestionOther') + ' · ' + plural(D.nights.length, 'community.upcomingOne', 'community.upcomingOther');
    $('cmRole').hidden = false;
    $('cmRole').textContent = tx('community.roleView', { role: D.role });
    renderWarnings(); renderOverview(); renderSuggestions(); renderLfg(); renderNights(); renderMembers(); renderMe();
  }

  async function load() {
    try {
      if (!SID) { $('cmSub').textContent = tx('community.noServer'); return; }
      syncLinks();
      D = await req('/api/servers/' + SID + '/community');
      renderAll();
    } catch (e) { $('cmSub').textContent = e.message; }
  }

  async function start() {
    T = (await token()) || '';
    if (!T) { $('cmSub').textContent = tx('community.signIn'); return; }
    if (!SID) {
      $('cmSub').textContent = tx('community.choosing');
      try {
        var home = await req('/api/home');
        var list = (home && home.servers) || [];
        var preferred = '';
        try { preferred = localStorage.getItem('cudic_last_server') || ''; } catch (e) {}
        var chosen = list.find(function (s) { return s.id === preferred; }) || list[0];
        if (chosen) {
          SID = chosen.id;
          syncLinks();
          var here = new URL(location.href);
          here.searchParams.set('sid', SID);
          history.replaceState(null, '', here.pathname + '?' + here.searchParams.toString());
        }
      } catch (e) {}
    }
    await load();
  }

  document.querySelectorAll('.cm-tab').forEach(function (b) { b.onclick = function () { showTab(b.getAttribute('data-tab')); }; });
  document.addEventListener('cudic:lang', function () { if (D) renderAll(); });
  start();
})();
