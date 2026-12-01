/* file: public/server-next.js
 * what: the inline Community dock on a server page — member cards, my server
 *   card, spotlight, daily/weekly prompts, suggestions, LFG, game nights,
 *   warnings, inactivity and channel labels.
 * invariants: every write goes through the existing server API; the dock only
 *   shows forms the API role allows, all member text is escaped, and the server
 *   id is read from the page object or the URL so a refreshed server page works.
 * see: public/server-community.js, lib/routes/pack.js, AGENTS.md.
 */
(function () {
  'use strict';

  var TABS = [
    ['members', 'community.tabMembers'],
    ['me', 'community.tabMe'],
    ['spotlight', 'community.spotlight'],
    ['prompts', 'server.tabPrompts'],
    ['suggestions', 'community.tabSuggestions'],
    ['lfg', 'community.tabLfg'],
    ['nights', 'community.tabNights'],
    ['warnings', 'server.warningsTitle'],
    ['inactive', 'server.tabInactive'],
    ['labels', 'server.tabLabels']
  ];
  var D = null;
  var tab = 'members';
  var dock = null;
  var backdrop = null;
  var body = null;
  var tabs = null;
  var warnBox = null;
  var statusBox = null;
  var launchBtn = null;
  var busy = false;
  var bootTries = 0;

  function page() { return window.cudicServerPage || null; }
  function sid() {
    var p = page();
    if (p && p.sid) return String(p.sid);
    var fromPath = /^\/server\/([A-Za-z0-9-]{6,50})\/?$/.exec(location.pathname);
    if (fromPath) return fromPath[1];
    try {
      var q = new URLSearchParams(location.search);
      return q.get('sid') || q.get('id') || q.get('server') || '';
    } catch (e) { return ''; }
  }
  function syncFull() {
    var full = document.getElementById('snFull');
    if (!full) return;
    full.href = sid() ? '/server-community?sid=' + encodeURIComponent(sid()) : '/server-community';
  }
  function host() {
    var p = page();
    if (!p) return '';
    return typeof p.apiHost === 'function' ? p.apiHost() : (p.apiHost || '');
  }
  function auth(extra) {
    var p = page();
    if (p && typeof p.headers === 'function') return p.headers(extra || {});
    return extra || {};
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // English stays here as the pre-dictionary fallback; every panel re-renders
  // on cudic:lang so nothing stays English behind translated tabs.
  var EN = {
    'community.requestFailed': 'Request failed.',
    'community.spotlight': 'Spotlight',
    'community.whyThem': 'Why them?',
    'community.clear': 'Clear',
    'community.post': 'Post',
    'community.postPin': 'Post & pin',
    'community.remove': 'Remove',
    'community.membersOnly': 'Members only',
    'community.publicEvent': 'Public event',
    'community.tabSuggestions': 'Suggestions',
    'community.tabLfg': 'LFG',
    'community.tabNights': 'Nights',
    'community.upcoming': 'Upcoming',
    'community.title': 'Community',
    'community.dailyPh': 'What should the server talk about today?',
    'community.weeklyPh': 'A topic for the whole week',
    'community.warningFromOwner': 'Warning from the owner',
    'time.anniversary': ' · anniversary today',
    'community.tabMembers': 'Members',
    'community.tabMe': 'My card',
    'server.tabPrompts': 'Prompts',
    'server.tabInactive': 'Inactive',
    'server.tabLabels': 'Labels',
    'server.ownerRole': 'Owner',
    'server.mod': 'Mod',
    'server.memberRole': 'Member',
    'server.memberWord': 'Member',
    'server.warningsTitle': 'Warnings',
    'server.tools': 'Server tools',
    'server.noMembersLoaded': 'No members loaded.',
    'server.joined': 'Joined {when}',
    'server.recently': 'recently',
    'server.yearOne': '1 year',
    'server.yearsN': '{n} years',
    'server.monthOne': '1 month',
    'server.monthsN': '{n} months',
    'server.memberTitlePh': 'Member title',
    'server.titleFor': 'Title for {name}',
    'server.set': 'Set',
    'server.yourCardIn': 'Your card in {name}',
    'server.cardPrivate': 'This name and card are only shown inside this server.',
    'server.nicknameLabel': 'Nickname',
    'server.nicknamePh': 'Leave blank to use your account name',
    'server.statusLabel': 'Status',
    'server.statusPh': 'What are you up to?',
    'server.introLabel': 'Intro',
    'server.introTextPh': 'A short introduction',
    'server.interestTags': 'Interest tags',
    'server.tagsPh': 'co-op, level design, pixel art',
    'server.saveMyCard': 'Save my card',
    'server.spotlightTitle': 'Member spotlight',
    'community.spotlightBlurb': 'A member worth knowing.',
    'community.noSpotlight': 'No spotlight right now.',
    'server.spotlightMember': 'Spotlight member',
    'server.chooseMember': 'Choose a member',
    'server.postToChannel': 'Post to #{channel}',
    'server.postToAChannel': 'Post to a channel',
    'server.promptDaily': 'Prompt of the day',
    'server.noPromptToday': 'No prompt today.',
    'server.weeklyTopic': 'Weekly topic',
    'server.weekOf': 'Week of {date}',
    'server.noTopicWeek': 'No topic this week.',
    'server.newSuggestion': 'New suggestion',
    'server.titlePh': 'A short title',
    'server.whyHelpPh': 'Why it would help (optional)',
    'community.suggestionOne': '1 suggestion',
    'community.suggestionOther': '{n} suggestions',
    'server.voteOne': '1 vote',
    'server.voteOther': '{n} votes',
    'server.suggestionStatus': 'Suggestion status',
    'server.statusOpen': 'open',
    'server.statusPlanned': 'planned',
    'server.statusDone': 'done',
    'server.statusDeclined': 'declined',
    'server.noSuggestionsYet': 'No suggestions yet.',
    'server.lfgTitle': 'Looking for group',
    'server.gameLabel': 'Game',
    'server.startTime': 'Start time',
    'community.slots': 'Slots',
    'server.lfgNotePh': 'Rank, region, what you need (optional)',
    'server.openCount': '{n} open',
    'server.anyTime': 'Any time',
    'server.slotsN': '{n} slots',
    'community.noOpenPosts': 'No open posts.',
    'server.scheduleNight': 'Schedule a night',
    'server.nightTitlePh': 'Friday Minecraft',
    'server.addShort': 'Add',
    'server.notePh': 'Note (optional)',
    'community.noNights': 'No nights scheduled.',
    'server.fromOwner': 'From the owner',
    'community.iUnderstand': 'I understand',
    'server.noUnreadWarnings': 'No unread warnings.',
    'server.onlyOwnerInactive': 'Only the owner can read inactivity.',
    'server.inactiveMembers': 'Inactive members',
    'server.inactiveNote': 'Members who have not posted in the last 30 days. Nothing is removed automatically.',
    'server.readInactivity': 'Read inactivity',
    'server.inactiveFor': 'Inactive for {n} days',
    'server.lastPosted': 'Last posted {when}',
    'server.noPostsYet': 'No posts yet',
    'server.everyoneRecent': 'Everyone has posted recently.',
    'server.openChannelFirst': 'Open a channel first.',
    'server.onlyOwnerLabels': 'Only the owner can label channels.',
    'server.labelsFor': 'Content labels for #{channel}',
    'server.labelsNote': 'Labels appear in the channel sidebar and warn before a spoiler channel opens.',
    'server.saveLabels': 'Save labels',
    'server.labelsSaved': 'Labels saved.',
    'server.membersRoleLine': '{n} members · {role}',
    'server.dockAria': 'Server community',
    'server.openFullPage': 'Open full page',
    'server.liveData': 'Live server data',
    'community.sectionsAria': 'Community sections',
    'server.closeLabel': 'Close',
    'server.couldNotReadServer': 'Could not read this server. Reload the page and try again.',
    'server.loadingCommunity': 'Loading community…',
    'server.sessionExpired': 'Session expired — reload the page and sign in again.',
    'server.saved': 'Saved.',
    'server.promptPosted': 'Prompt posted.',
    'server.promptPinned': 'Prompt posted and pinned.'
  };
  function tx(k, v) {
    var key = k.indexOf('pages.') === 0 ? k : 'pages.' + k;
    try { if (window.CudicI18n) { var t = CudicI18n.t(key, v); if (t && t !== key) return t; } } catch (e) {}
    var s = EN[k] || k;
    return v ? s.replace(/\{(\w+)\}/g, function (m, n) { return v[n] != null ? v[n] : m; }) : s;
  }
  function plural(n, one, other) { return n === 1 ? tx(one) : tx(other, { n: n }); }
  function val(id) {
    var el = document.getElementById(id);
    return el ? el.value : '';
  }
  function isoWhen(v) {
    if (!v) return null;
    var d = new Date(v);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  function when(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleString();
  }
  function joined(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    var months = Math.max(0, Math.floor((Date.now() - d.getTime()) / 2592000000));
    var years = Math.floor(months / 12);
    var label = years ? plural(years, 'server.yearOne', 'server.yearsN') : plural(months, 'server.monthOne', 'server.monthsN');
    var now = new Date();
    if (d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) label += tx('time.anniversary');
    return label;
  }
  function status(text, bad) {
    if (!statusBox) return;
    statusBox.textContent = text || '';
    statusBox.className = 'sn-status' + (bad ? ' bad' : '');
  }

  async function authReady() {
    var p = page();
    if (!p || !p.ready || typeof p.ready.then !== 'function') return true;
    try { return !!(await p.ready); } catch (e) { return false; }
  }

  async function req(path, opts) {
    opts = opts || {};
    opts.headers = auth(opts.headers || {});
    if (opts.body && !opts.headers['Content-Type'] && !opts.headers['content-type']) {
      opts.headers['Content-Type'] = 'application/json';
    }
    var r = await fetch(host() + path, opts);
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(d.text || d.error || tx('community.requestFailed'));
    return d;
  }

  function avatar(m) {
    if (m.avatar) return '<img src="' + esc(m.avatar) + '" alt="">';
    return esc((m.nickname || m.name || '?').slice(0, 1).toUpperCase());
  }

  function roleName(role) {
    return role === 'owner' ? tx('server.ownerRole') : role === 'mod' ? tx('server.mod') : tx('server.memberRole');
  }

  function renderWarnings() {
    if (!warnBox || !D) return;
    var rows = (D.warnings || []);
    warnBox.innerHTML = rows.length ? rows.map(function (w) {
      return '<div class="sn-warning"><b>' + esc(tx('community.warningFromOwner')) + '</b><p>' + esc(w.reason) + '</p>'
        + '<button type="button" data-sn="ack" data-id="' + esc(w.id) + '">' + esc(tx('community.iUnderstand')) + '</button></div>';
    }).join('') : '';
  }

  function renderMembers() {
    if (!D.roster.length) return '<p class="sn-empty">' + esc(tx('server.noMembersLoaded')) + '</p>';
    return '<div class="sn-grid">' + D.roster.map(function (m) {
      return '<article class="sn-member"><div class="sn-member-head"><span class="sn-ava">' + avatar(m) + '</span>'
        + '<div><b>' + esc(m.nickname || m.name) + '</b>'
        + (m.nickname ? '<small>' + esc(m.name) + '</small>' : '')
        + '<span class="sn-role">' + roleName(m.role) + '</span></div></div>'
        + (m.status ? '<p class="sn-note">' + esc(m.status) + '</p>' : '')
        + (m.title ? '<span class="sn-title-pill">' + esc(m.title) + '</span>' : '')
        + (m.intro ? '<p class="sn-intro">' + esc(m.intro) + '</p>' : '')
        + ((m.intro_tags || []).length ? '<div class="sn-tags">' + m.intro_tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' : '')
        + '<div class="sn-meta">' + esc(tx('server.joined', { when: joined(m.joined_at) || tx('server.recently') })) + '</div>'
        + (D.owner ? '<div class="sn-title-form"><input data-title-for="' + esc(m.user_id) + '" maxlength="32" value="' + esc(m.title || '') + '" placeholder="' + esc(tx('server.memberTitlePh')) + '" aria-label="' + esc(tx('server.titleFor', { name: m.nickname || m.name })) + '">'
          + '<button type="button" data-sn="title-save" data-id="' + esc(m.user_id) + '">' + esc(tx('server.set')) + '</button></div>' : '')
        + '</article>';
    }).join('') + '</div>';
  }

  function renderMe() {
    var me = D.me || {};
    return '<div class="sn-card"><h3>' + esc(tx('server.yourCardIn', { name: D.server.name })) + '</h3>'
      + '<p class="sn-note">' + esc(tx('server.cardPrivate')) + '</p>'
      + '<label class="sn-field">' + esc(tx('server.nicknameLabel')) + '<input id="snNick" maxlength="24" value="' + esc(me.nickname || '') + '" placeholder="' + esc(tx('server.nicknamePh')) + '"></label>'
      + '<label class="sn-field">' + esc(tx('server.statusLabel')) + '<input id="snStatus" maxlength="80" value="' + esc(me.status || '') + '" placeholder="' + esc(tx('server.statusPh')) + '"></label>'
      + '<label class="sn-field">' + esc(tx('server.introLabel')) + '<textarea id="snIntro" maxlength="400" rows="3" placeholder="' + esc(tx('server.introTextPh')) + '">' + esc(me.intro || '') + '</textarea></label>'
      + '<label class="sn-field">' + esc(tx('server.interestTags')) + '<input id="snTags" maxlength="80" value="' + esc((me.intro_tags || []).join(', ')) + '" placeholder="' + esc(tx('server.tagsPh')) + '"></label>'
      + '<button type="button" class="sn-primary" data-sn="me-save">' + esc(tx('server.saveMyCard')) + '</button></div>';
  }

  function renderSpotlight() {
    var s = D.spotlight;
    var html = '<div class="sn-card"><h3>' + esc(tx('server.spotlightTitle')) + '</h3>'
      + (s ? '<p class="sn-spot-name">' + esc(s.name || tx('server.memberWord')) + '</p><p class="sn-note">' + esc(s.blurb || tx('community.spotlightBlurb')) + '</p>'
        : '<p class="sn-empty">' + esc(tx('community.noSpotlight')) + '</p>');
    if (D.owner) {
      html += '<div class="sn-row"><select id="snSpotUser" aria-label="' + esc(tx('server.spotlightMember')) + '"><option value="">' + esc(tx('server.chooseMember')) + '</option>'
        + D.roster.map(function (m) { return '<option value="' + esc(m.user_id) + '">' + esc(m.nickname || m.name) + '</option>'; }).join('')
        + '</select><button type="button" data-sn="spot-set">' + esc(tx('community.spotlight')) + '</button>'
        + (s ? '<button type="button" data-sn="spot-clear">' + esc(tx('community.clear')) + '</button>' : '') + '</div>'
        + '<input id="snSpotBlurb" maxlength="240" placeholder="' + esc(tx('community.whyThem')) + '">';
    }
    return html + '</div>';
  }

  function promptPostRow(prompt) {
    if (!D.owner || !prompt) return '';
    var cur = page() && page().current;
    return '<div class="sn-row" style="margin-top:6px">'
      + '<button type="button" data-sn="prompt-post" data-id="' + esc(prompt.id) + '"' + (cur ? '' : ' disabled') + '>' + esc(cur ? tx('server.postToChannel', { channel: cur.display }) : tx('server.postToAChannel')) + '</button>'
      + '<button type="button" data-sn="prompt-pin" data-id="' + esc(prompt.id) + '"' + (cur ? '' : ' disabled') + '>' + esc(tx('community.postPin')) + '</button></div>';
  }

  function renderPrompts() {
    var p = D.prompts || {};
    var html = '<div class="sn-card"><h3>' + esc(tx('server.promptDaily')) + '</h3>'
      + (p.daily ? '<p class="sn-prompt">' + esc(p.daily.body) + '</p><p class="sn-meta">' + esc(p.daily.active_on) + '</p>' + promptPostRow(p.daily) : '<p class="sn-empty">' + esc(tx('server.noPromptToday')) + '</p>');
    if (D.owner) html += '<div class="sn-row"><input id="snDaily" maxlength="300" placeholder="' + esc(tx('community.dailyPh')) + '"><button type="button" data-sn="prompt-daily">' + esc(tx('server.set')) + '</button></div>';
    html += '</div><div class="sn-card"><h3>' + esc(tx('server.weeklyTopic')) + '</h3>'
      + (p.weekly ? '<p class="sn-prompt">' + esc(p.weekly.body) + '</p><p class="sn-meta">' + esc(tx('server.weekOf', { date: p.weekly.active_on })) + '</p>' + promptPostRow(p.weekly) : '<p class="sn-empty">' + esc(tx('server.noTopicWeek')) + '</p>');
    if (D.owner) html += '<div class="sn-row"><input id="snWeekly" maxlength="300" placeholder="' + esc(tx('community.weeklyPh')) + '"><button type="button" data-sn="prompt-weekly">' + esc(tx('server.set')) + '</button></div>';
    return html + '</div>';
  }

  function renderSuggestions() {
    var rows = D.suggestions.toSorted(function (a, b) { return (b.votes - a.votes) || String(b.created_at).localeCompare(String(a.created_at)); });
    var html = '<div class="sn-card"><h3>' + esc(tx('server.newSuggestion')) + '</h3><div class="sn-row"><input id="snSugTitle" maxlength="80" placeholder="' + esc(tx('server.titlePh')) + '"><button type="button" data-sn="sugg-post">' + esc(tx('community.post')) + '</button></div>'
      + '<textarea id="snSugBody" maxlength="600" rows="2" placeholder="' + esc(tx('server.whyHelpPh')) + '"></textarea></div>';
    html += '<div class="sn-card"><h3>' + esc(plural(rows.length, 'community.suggestionOne', 'community.suggestionOther')) + '</h3>';
    html += rows.length ? rows.map(function (s) {
      return '<div class="sn-item"><div class="sn-row"><button type="button" class="sn-vote' + (s.mine ? ' on' : '') + '" data-sn="vote" data-id="' + esc(s.id) + '">' + esc(plural(s.votes, 'server.voteOne', 'server.voteOther')) + '</button>'
        + '<div class="sn-grow"><b>' + esc(s.title) + '</b><p class="sn-note">' + esc(s.body || '') + '</p>'
        + '<div class="sn-meta">' + esc(s.name) + ' · ' + esc(tx('server.status' + s.status.charAt(0).toUpperCase() + s.status.slice(1))) + '</div></div>'
        + (D.mod ? '<select data-sn-change="sugg-status" data-id="' + esc(s.id) + '" aria-label="' + esc(tx('server.suggestionStatus')) + '">'
          + ['open', 'planned', 'done', 'declined'].map(function (v) { return '<option value="' + v + '"' + (s.status === v ? ' selected' : '') + '>' + esc(tx('server.status' + v.charAt(0).toUpperCase() + v.slice(1))) + '</option>'; }).join('')
          + '</select>' : '') + '</div></div>';
    }).join('') : '<p class="sn-empty">' + esc(tx('server.noSuggestionsYet')) + '</p>';
    return html + '</div>';
  }

  function renderLfg() {
    var html = '<div class="sn-card"><h3>' + esc(tx('server.lfgTitle')) + '</h3><div class="sn-row"><input id="snLfgGame" maxlength="60" placeholder="' + esc(tx('server.gameLabel')) + '"><input id="snLfgWhen" type="datetime-local" aria-label="' + esc(tx('server.startTime')) + '"><input id="snLfgSlots" type="number" min="2" max="20" value="4" aria-label="' + esc(tx('community.slots')) + '"><button type="button" data-sn="lfg-post">' + esc(tx('community.post')) + '</button></div>'
      + '<input id="snLfgNote" maxlength="200" placeholder="' + esc(tx('server.lfgNotePh')) + '"></div>';
    html += '<div class="sn-card"><h3>' + esc(tx('server.openCount', { n: D.lfg.length })) + '</h3>';
    html += D.lfg.length ? D.lfg.map(function (l) {
      return '<div class="sn-item"><div class="sn-row"><div class="sn-grow"><b>' + esc(l.game) + '</b>'
        + (l.note ? '<p class="sn-note">' + esc(l.note) + '</p>' : '')
        + '<div class="sn-meta">' + (l.starts_at ? esc(when(l.starts_at)) : esc(tx('server.anyTime'))) + ' · ' + esc(tx('server.slotsN', { n: l.slots })) + '</div></div>'
        + ((l.user_id === D.me_id || D.mod) ? '<button type="button" data-sn="lfg-del" data-id="' + esc(l.id) + '">' + esc(tx('community.remove')) + '</button>' : '') + '</div></div>';
    }).join('') : '<p class="sn-empty">' + esc(tx('community.noOpenPosts')) + '</p>';
    return html + '</div>';
  }

  function renderNights() {
    var html = '';
    if (D.mod) {
      html += '<div class="sn-card"><h3>' + esc(tx('server.scheduleNight')) + '</h3><div class="sn-row"><input id="snNightTitle" maxlength="80" placeholder="' + esc(tx('server.nightTitlePh')) + '"><input id="snNightGame" maxlength="60" placeholder="' + esc(tx('server.gameLabel')) + '"><input id="snNightWhen" type="datetime-local" aria-label="' + esc(tx('server.startTime')) + '"><button type="button" data-sn="night-post">' + esc(tx('server.addShort')) + '</button></div>'
        + '<input id="snNightNote" maxlength="240" placeholder="' + esc(tx('server.notePh')) + '"><label class="sn-check"><input id="snNightPublic" type="checkbox" checked> ' + esc(tx('community.publicEvent')) + '</label></div>';
    }
    html += '<div class="sn-card"><h3>' + esc(tx('community.upcoming')) + '</h3>';
    html += D.nights.length ? D.nights.map(function (n) {
      return '<div class="sn-item"><div class="sn-row"><div class="sn-grow"><b>' + esc(n.title) + '</b>'
        + '<div class="sn-meta">' + (n.game ? esc(n.game) + ' · ' : '') + esc(n.is_public ? tx('community.publicEvent') : tx('community.membersOnly')) + (n.note ? ' · ' + esc(n.note) : '') + '</div>'
        + '<time>' + esc(when(n.starts_at)) + '</time></div>'
        + (D.mod ? '<button type="button" data-sn="night-del" data-id="' + esc(n.id) + '">' + esc(tx('community.remove')) + '</button>' : '') + '</div></div>';
    }).join('') : '<p class="sn-empty">' + esc(tx('community.noNights')) + '</p>';
    return html + '</div>';
  }

  function renderWarningsTab() {
    var rows = D.warnings || [];
    return '<div class="sn-card"><h3>' + esc(tx('server.warningsTitle')) + '</h3>'
      + (rows.length ? rows.map(function (w) {
        return '<div class="sn-item"><b>' + esc(tx('server.fromOwner')) + '</b><p class="sn-note">' + esc(w.reason) + '</p>'
          + '<button type="button" data-sn="ack" data-id="' + esc(w.id) + '">' + esc(tx('community.iUnderstand')) + '</button></div>';
      }).join('') : '<p class="sn-empty">' + esc(tx('server.noUnreadWarnings')) + '</p>')
      + '</div>';
  }

  function renderInactive() {
    if (!D.owner) return '<div class="sn-card"><p class="sn-empty">' + esc(tx('server.onlyOwnerInactive')) + '</p></div>';
    if (!D._inactive) return '<div class="sn-card"><h3>' + esc(tx('server.inactiveMembers')) + '</h3><p class="sn-note">' + esc(tx('server.inactiveNote')) + '</p><button type="button" data-sn="inactive">' + esc(tx('server.readInactivity')) + '</button></div>';
    var rows = D._inactive.inactive || [];
    return '<div class="sn-card"><h3>' + esc(tx('server.inactiveFor', { n: D._inactive.days })) + '</h3>'
      + (rows.length ? rows.map(function (r) {
        return '<div class="sn-item"><b>' + esc(r.name) + '</b><div class="sn-meta">' + esc(roleName(r.role)) + ' · ' + (r.last_message_at ? esc(tx('server.lastPosted', { when: when(r.last_message_at) })) : esc(tx('server.noPostsYet'))) + '</div></div>';
      }).join('') : '<p class="sn-empty">' + esc(tx('server.everyoneRecent')) + '</p>')
      + '</div>';
  }

  function renderLabels() {
    var cur = page() && page().current;
    if (!cur) return '<div class="sn-card"><p class="sn-empty">' + esc(tx('server.openChannelFirst')) + '</p></div>';
    if (!D.owner) return '<div class="sn-card"><p class="sn-empty">' + esc(tx('server.onlyOwnerLabels')) + '</p></div>';
    var allowed = D.labels || [];
    var mine = cur.labels || [];
    return '<div class="sn-card"><h3>' + esc(tx('server.labelsFor', { channel: cur.display })) + '</h3>'
      + '<p class="sn-note">' + esc(tx('server.labelsNote')) + '</p>'
      + allowed.map(function (l) {
        return '<label class="sn-check"><input type="checkbox" data-label="' + esc(l) + '"' + (mine.indexOf(l) >= 0 ? ' checked' : '') + '> ' + esc(l) + '</label>';
      }).join('')
      + '<button type="button" class="sn-primary" data-sn="labels-save">' + esc(tx('server.saveLabels')) + '</button></div>';
  }

  function render() {
    if (!D) return;
    var title = document.getElementById('snTitle');
    var sub = document.getElementById('snSub');
    if (title) title.textContent = D.server.name || tx('community.title');
    if (sub) sub.textContent = tx('server.membersRoleLine', { n: D.roster.length, role: roleName(D.role) });
    syncFull();
    Array.prototype.forEach.call(tabs.querySelectorAll('[data-tab]'), function (b) {
      var on = b.getAttribute('data-tab') === tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    renderWarnings();
    if (tab === 'members') body.innerHTML = renderMembers();
    else if (tab === 'me') body.innerHTML = renderMe();
    else if (tab === 'spotlight') body.innerHTML = renderSpotlight();
    else if (tab === 'prompts') body.innerHTML = renderPrompts();
    else if (tab === 'suggestions') body.innerHTML = renderSuggestions();
    else if (tab === 'lfg') body.innerHTML = renderLfg();
    else if (tab === 'nights') body.innerHTML = renderNights();
    else if (tab === 'warnings') body.innerHTML = renderWarningsTab();
    else if (tab === 'inactive') body.innerHTML = renderInactive();
    else body.innerHTML = renderLabels();
  }

  async function load() {
    if (!sid()) { status(tx('server.couldNotReadServer'), true); return false; }
    status(tx('server.loadingCommunity'));
    if (!(await authReady())) {
      status(tx('server.sessionExpired'), true);
      return false;
    }
    try {
      D = await req('/api/servers/' + encodeURIComponent(sid()) + '/community');
      status('');
      render();
      return true;
    } catch (e) {
      status(e.message, true);
      if (body) body.innerHTML = '<div class="sn-card"><p class="sn-empty">' + esc(e.message) + '</p></div>';
      return false;
    }
  }

  function open() {
    if (!dock) return;
    syncFull();
    dock.hidden = false;
    backdrop.hidden = false;
    if (launchBtn) launchBtn.setAttribute('aria-expanded', 'true');
    load();
  }
  function close() {
    if (!dock) return;
    dock.hidden = true;
    backdrop.hidden = true;
    if (launchBtn) launchBtn.setAttribute('aria-expanded', 'false');
  }

  function action(act, el) {
    if (busy) return;
    busy = true;
    setBusy(true);
    var p = '/api/servers/' + encodeURIComponent(sid());
    var run = async function () {
      if (act === 'ack') {
        await req(p + '/warnings/' + encodeURIComponent(el.getAttribute('data-id')) + '/ack', { method: 'POST' });
      } else if (act === 'me-save') {
        var tags = String(val('snTags') || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 4);
        await req(p + '/me', { method: 'PUT', body: JSON.stringify({ nickname: val('snNick'), status: val('snStatus'), intro: val('snIntro'), intro_tags: tags }) });
      } else if (act === 'spot-set') {
        await req(p + '/spotlight', { method: 'POST', body: JSON.stringify({ user_id: val('snSpotUser'), blurb: val('snSpotBlurb') }) });
      } else if (act === 'spot-clear') {
        await req(p + '/spotlight', { method: 'DELETE' });
      } else if (act === 'prompt-daily' || act === 'prompt-weekly') {
        await req(p + '/prompts', { method: 'POST', body: JSON.stringify({ kind: act === 'prompt-weekly' ? 'weekly' : 'daily', body: val(act === 'prompt-weekly' ? 'snWeekly' : 'snDaily') }) });
      } else if (act === 'prompt-post' || act === 'prompt-pin') {
        var curCh = page() && page().current;
        if (!curCh) throw new Error(tx('server.openChannelFirst'));
        await req(p + '/prompts/' + encodeURIComponent(el.getAttribute('data-id')) + '/post', {
          method: 'POST', body: JSON.stringify({ channelId: curCh.id, pin: act === 'prompt-pin' }),
        });
      } else if (act === 'sugg-post') {
        await req(p + '/suggestions', { method: 'POST', body: JSON.stringify({ title: val('snSugTitle'), body: val('snSugBody') }) });
      } else if (act === 'vote') {
        await req(p + '/suggestions/' + encodeURIComponent(el.getAttribute('data-id')) + '/vote', { method: 'POST' });
      } else if (act === 'lfg-post') {
        await req(p + '/lfg', { method: 'POST', body: JSON.stringify({ game: val('snLfgGame'), note: val('snLfgNote'), slots: val('snLfgSlots'), starts_at: isoWhen(val('snLfgWhen')) }) });
      } else if (act === 'lfg-del') {
        await req(p + '/lfg/' + encodeURIComponent(el.getAttribute('data-id')), { method: 'DELETE' });
      } else if (act === 'night-post') {
        await req(p + '/nights', { method: 'POST', body: JSON.stringify({ title: val('snNightTitle'), game: val('snNightGame'), note: val('snNightNote'), starts_at: isoWhen(val('snNightWhen')), is_public: document.getElementById('snNightPublic').checked }) });
      } else if (act === 'night-del') {
        await req(p + '/nights/' + encodeURIComponent(el.getAttribute('data-id')), { method: 'DELETE' });
      } else if (act === 'title-save') {
        var input = document.querySelector('[data-title-for="' + el.getAttribute('data-id') + '"]');
        await req(p + '/community/members/' + encodeURIComponent(el.getAttribute('data-id')), { method: 'PUT', body: JSON.stringify({ title: input ? input.value : '' }) });
      } else if (act === 'inactive') {
        D._inactive = await req(p + '/inactive');
        render();
      } else if (act === 'labels-save') {
        var cur = page() && page().current;
        if (!cur) throw new Error(tx('server.openChannelFirst'));
        var labels = [].slice.call(body.querySelectorAll('[data-label]:checked')).map(function (b) { return b.getAttribute('data-label'); });
        await req('/api/channels/' + encodeURIComponent(cur.id) + '/labels', { method: 'PUT', body: JSON.stringify({ labels: labels }) });
        cur.labels = labels;
        if (page().reloadChannels) await page().reloadChannels();
        status(tx('server.labelsSaved'));
      } else if (act === 'close') {
        close();
      }
      if (act !== 'close' && act !== 'inactive' && act !== 'labels-save') {
        if (await load()) status(act === 'prompt-post' ? tx('server.promptPosted') : act === 'prompt-pin' ? tx('server.promptPinned') : tx('server.saved'));
      } else if (act === 'inactive') {
        status('');
      } else if (act === 'labels-save') {
        render();
      }
    };
    run().catch(function (e) { status(e.message, true); }).then(function () {
      busy = false;
      setBusy(false);
    });
  }

  function setBusy(on) {
    if (!dock) return;
    Array.prototype.forEach.call(dock.querySelectorAll('button'), function (b) { b.disabled = on; });
  }

  function boot() {
    // The page's inline script publishes `cudicServerPage` after it parses.
    // Wait for it so headers and the active channel are never half-built.
    if (!page()) {
      if (bootTries++ < 100) setTimeout(boot, 100);
      return;
    }
    launchBtn = document.getElementById('srvCommunityBtn');
    if (launchBtn) {
      launchBtn.hidden = false;
      launchBtn.addEventListener('click', function (e) { e.preventDefault(); if (dock && !dock.hidden) close(); else open(); });
    }

    dock = document.createElement('aside');
    dock.id = 'snDock';
    dock.className = 'sn-dock';
    dock.hidden = true;
    dock.setAttribute('aria-label', tx('server.dockAria'));
    dock.innerHTML = '<div class="sn-head"><div><h2 id="snTitle">' + esc(tx('community.title')) + '</h2><p id="snSub"></p></div>'
      + '<button type="button" data-sn="close">' + esc(tx('server.closeLabel')) + '</button></div>'
      + '<div class="sn-top"><a id="snFull" href="/server-community">' + esc(tx('server.openFullPage')) + '</a><span>' + esc(tx('server.liveData')) + '</span></div>'
      + '<nav class="sn-tabs" id="snTabs" role="tablist" aria-label="' + esc(tx('community.sectionsAria')) + '">'
      + TABS.map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-selected="false">' + esc(tx(t[1])) + '</button>'; }).join('')
      + '</nav><div id="snWarn"></div><div class="sn-body" id="snBody"></div><div class="sn-status" id="snStatus"></div>';
    document.body.appendChild(dock);

    backdrop = document.createElement('div');
    backdrop.className = 'sn-backdrop';
    backdrop.hidden = true;
    backdrop.addEventListener('click', close);
    document.body.appendChild(backdrop);

    body = document.getElementById('snBody');
    tabs = document.getElementById('snTabs');
    warnBox = document.getElementById('snWarn');
    statusBox = document.getElementById('snStatus');
    syncFull();

    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]');
      if (!b) return;
      tab = b.getAttribute('data-tab') || 'members';
      if (D) D._inactive = null;
      render();
    });
    dock.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sn]');
      if (b) action(b.getAttribute('data-sn'), b);
    });
    dock.addEventListener('change', function (e) {
      var s = e.target.closest('[data-sn-change]');
      if (!s || s.getAttribute('data-sn-change') !== 'sugg-status') return;
      req('/api/servers/' + encodeURIComponent(sid()) + '/suggestions/' + encodeURIComponent(s.getAttribute('data-id')), {
        method: 'PATCH', body: JSON.stringify({ status: s.value })
      }).then(load).catch(function (err) { status(err.message, true); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && dock && !dock.hidden) close();
    });
    document.addEventListener('cudic:lang', function () {
      if (!dock) return;
      dock.setAttribute('aria-label', tx('server.dockAria'));
      var closeBtn = dock.querySelector('[data-sn="close"]');
      if (closeBtn) closeBtn.textContent = tx('server.closeLabel');
      var full = document.getElementById('snFull');
      if (full) full.textContent = tx('server.openFullPage');
      var live = dock.querySelector('.sn-top span');
      if (live) live.textContent = tx('server.liveData');
      var nav = document.getElementById('snTabs');
      if (nav) {
        nav.setAttribute('aria-label', tx('community.sectionsAria'));
        Array.prototype.forEach.call(nav.querySelectorAll('[data-tab]'), function (b) {
          b.textContent = tx((TABS.find(function (t) { return t[0] === b.getAttribute('data-tab'); }) || [0, ''])[1]);
        });
      }
      if (D) render();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
