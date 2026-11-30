/* file: public/server-kit.js
 * what: the Server Kit pane inside /server-customize — channel icons, order,
 *   tags and welcome lines, category icons, server tags, the game card, named
 *   theme presets and the invite link.
 * invariants: the API enforces owner-only writes; this page only hides what it
 *   can. Every id it sends back came from the same server's kit read.
 */
(function () {
  var SID = new URLSearchParams(location.search).get('sid');
  var T = '', K = null, CH = [], FO = [], PR = [];
  function $(id) { return document.getElementById(id); }
  function tk(k, v) { try { return (window.CudicI18n && CudicI18n.t) ? CudicI18n.t('serverkit.' + k, v || {}) : k; } catch (e) { return k; } }
  function apiHost() { return (typeof WS_URL !== 'undefined' && WS_URL) ? WS_URL.replace(/^wss?:\/\//, 'https://') : ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  async function token() { try { if (window.getAuthToken) { var t = await window.getAuthToken(); if (t) return t; } var raw = localStorage.getItem('sb-qgcydphkaujomxyzwcht-auth-token'); var s = JSON.parse(raw); return (s && s.access_token) || raw; } catch (e) { return null; } }
  async function req(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ Authorization: 'Bearer ' + T }, opts.headers || {});
    var r = await fetch(apiHost() + path, opts);
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(d.text || d.error || tk('requestFailed'));
    return d;
  }
  function note(text, bad) { var el = $('kitMsg'); if (el) { el.textContent = text || ''; el.style.color = bad ? 'var(--danger)' : 'var(--text-tertiary)'; } }

  // The pane's own nav button: server-customize.js wires its original five, so
  // this one shows the kit pane and steps aside when another is chosen.
  function wireNav() {
    var btn = document.querySelector('.czx-item[data-pane="kit"]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      document.querySelectorAll('.czx-pane').forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== 'kit'; });
      document.querySelectorAll('.czx-item').forEach(function (b) { b.classList.toggle('active', b === btn); });
    });
    document.querySelectorAll('.czx-item:not([data-pane="kit"])').forEach(function (b) {
      b.addEventListener('click', function () { var p = document.querySelector('.czx-pane[data-pane="kit"]'); if (p) p.hidden = true; });
    });
  }

  function channelRow(c, i) {
    var dis = K.owner ? '' : ' disabled';
    return '<div class="kit-chan" data-i="' + i + '" style="display:grid;grid-template-columns:44px 1fr 1fr 1fr 1.2fr 1fr auto;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--line)">'
      + '<input data-f="icon" maxlength="4" value="' + esc(c.icon) + '" aria-label="' + esc(tk('iconAria', { name: c.name })) + '" placeholder="#" style="text-align:center"' + dis + '>'
      + '<b style="font-weight:500;font-size:.85rem;overflow:hidden;text-overflow:ellipsis">#' + esc(c.name) + '</b>'
      + '<select data-f="type" aria-label="' + esc(tk('typeAria', { name: c.name })) + '" style="font-size:.78rem"' + dis + '>'
      + [['chat', tk('typeChat')], ['announcement', tk('typeAnnouncement')], ['qa', tk('typeQa')]].map(function (pair) { return '<option value="' + pair[0] + '"' + ((c.type || 'chat') === pair[0] ? ' selected' : '') + '>' + esc(pair[1]) + '</option>'; }).join('')
      + '</select>'
      + '<input data-f="tags" value="' + esc((c.tags || []).join(', ')) + '" placeholder="' + esc(tk('tagsPh')) + '" maxlength="60" style="font-size:.8rem"' + dis + '>'
      + '<input data-f="welcome" value="' + esc(c.welcome) + '" placeholder="' + esc(tk('welcomePh')) + '" maxlength="300" style="font-size:.8rem"' + dis + '>'
      + '<input data-f="labels" value="' + esc((c.labels || []).join(', ')) + '" placeholder="' + esc(tk('labelsPh')) + '" maxlength="60" style="font-size:.8rem"' + dis + '>'
      + '<span style="display:flex;gap:4px">'
      + '<button type="button" data-move="-1" title="' + esc(tk('moveUp')) + '" aria-label="' + esc(tk('moveUp')) + '"' + (i === 0 || !K.owner ? ' disabled' : '') + '><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>'
      + '<button type="button" data-move="1" title="' + esc(tk('moveDown')) + '" aria-label="' + esc(tk('moveDown')) + '"' + (i === CH.length - 1 || !K.owner ? ' disabled' : '') + '><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>'
      + '</span></div>';
  }

  function paint() {
    var pane = $('kitPane');
    if (!pane || !K) return;
    var s = K.server || {};
    var game = (s.meta && s.meta.game) || {};
    var dis = K.owner ? '' : ' disabled';
    var invite = s.invite_code ? (location.origin + '/join/' + s.invite_code) : '';
    pane.innerHTML = '<div class="czx-cols">'
      + '<div><div class="cz-row"><label for="kitTags">' + esc(tk('serverTags')) + '</label><input id="kitTags" maxlength="120" placeholder="' + esc(tk('serverTagsPh')) + '" value="' + esc((s.tags || []).join(', ')) + '"' + dis + '></div>'
      + '<div class="cz-row"><label for="kitFont">' + esc(tk('font')) + '</label><select id="kitFont"' + dis + '>'
      + [['default', tk('fontDefault')], ['geist', 'geist'], ['mono', 'mono'], ['serif', 'serif'], ['rounded', 'rounded']].map(function (pair) { return '<option value="' + pair[0] + '"' + ((s.theme && s.theme.font) === pair[0] || (pair[0] === 'default' && !(s.theme && s.theme.font)) ? ' selected' : '') + '>' + esc(pair[1]) + '</option>'; }).join('')
      + '</select></div>'
      + '<div class="cz-row"><label for="kitGame">' + esc(tk('gameAddress')) + '</label><input id="kitGame" maxlength="120" placeholder="' + esc(tk('gameAddressPh')) + '" value="' + esc(game.address || '') + '"' + dis + '></div>'
      + '<div class="cz-row"><label for="kitGameNote">' + esc(tk('gameNote')) + '</label><input id="kitGameNote" maxlength="200" placeholder="' + esc(tk('gameNotePh')) + '" value="' + esc(game.note || '') + '"' + dis + '></div>'
      + '<div class="cz-row"><label for="kitFeatured">' + esc(tk('featured')) + '</label><input id="kitFeatured" maxlength="500" placeholder="' + esc(tk('featuredPh')) + '" value="' + esc((s.theme && s.theme.featured) || '') + '"' + dis + '></div>'
      + '<div class="cz-row"><label>' + esc(tk('joinQuestions')) + '</label><input class="kitJq" maxlength="120" placeholder="' + esc(tk('jq1')) + '" value="' + esc((s.join_questions || [])[0] || '') + '"' + dis + '><input class="kitJq" maxlength="120" placeholder="' + esc(tk('jq2')) + '" value="' + esc((s.join_questions || [])[1] || '') + '"' + dis + ' style="margin-top:5px"><input class="kitJq" maxlength="120" placeholder="' + esc(tk('jq3')) + '" value="' + esc((s.join_questions || [])[2] || '') + '"' + dis + ' style="margin-top:5px"></div>'
      + '<label style="display:flex;gap:7px;align-items:center;font-size:.82rem;margin:8px 0"><input type="checkbox" id="kitWeekly"' + (s.backup_weekly ? ' checked' : '') + dis + '> ' + esc(tk('weekly')) + '</label>'
      + '<div class="cz-line"><button class="primary" type="button" id="kitSaveIdentity"' + dis + '>' + esc(tk('saveDetails')) + '</button><button type="button" id="kitBackupNow"' + dis + '>' + esc(tk('backupNow')) + '</button></div>'
      + '<div id="kitBackups" style="font-size:.76rem;color:var(--text-tertiary);margin-top:6px"></div>'
      + '</div>'
      + '<div><div class="cz-row"><label>' + esc(tk('invitePage')) + '</label><input value="' + esc(invite) + '" readonly></div>'
      + '<div class="cz-line"><button type="button" id="kitCopyInvite">' + esc(tk('copyInvite')) + '</button><a class="cz-btn" href="' + esc(invite || '#') + '" target="_blank" rel="noopener">' + esc(tk('preview')) + '</a></div>'
      + '<p class="sub" style="font-size:.76rem">' + esc(tk('inviteNote')) + '</p>'
      + '</div></div>'
      + '<h3 style="margin:22px 0 4px;font:600 .8rem/1.4 var(--font-mono,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--text-tertiary)">' + esc(tk('channelsHeading')) + '</h3>'
      + '<p class="sub" style="font-size:.76rem">' + esc(tk('channelsHint')) + '</p>'
      + '<div id="kitChannels">' + (CH.length ? CH.map(channelRow).join('') : '<p class="sub">' + esc(tk('noChannels')) + '</p>') + '</div>'
      + '<div class="cz-line" style="margin-top:8px"><button class="primary" type="button" id="kitSaveChannels"' + dis + '>' + esc(tk('saveChannels')) + '</button></div>'
      + '<h3 style="margin:22px 0 4px;font:600 .8rem/1.4 var(--font-mono,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--text-tertiary)">' + esc(tk('categoriesHeading')) + '</h3>'
      + '<div id="kitFolders">' + (FO.length ? FO.map(function (f) {
        return '<div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line)"><input data-fid="' + esc(f.id) + '" maxlength="4" value="' + esc(f.icon) + '" aria-label="' + esc(tk('iconAria', { name: f.name })) + '" placeholder="—" style="width:44px;text-align:center"' + dis + '><span style="font-size:.85rem">' + esc(f.name) + '</span></div>';
      }).join('') : '<p class="sub">' + esc(tk('noCategories')) + '</p>') + '</div>'
      + '<div class="cz-line" style="margin-top:8px"><button type="button" id="kitSaveFolders"' + dis + '>' + esc(tk('saveIcons')) + '</button></div>'
      + '<h3 style="margin:22px 0 4px;font:600 .8rem/1.4 var(--font-mono,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--text-tertiary)">' + esc(tk('presetsHeading')) + '</h3>'
      + '<p class="sub" style="font-size:.76rem">' + esc(tk('presetsHint')) + '</p>'
      + '<div class="czx-cols"><div>'
      + '<div class="cz-row"><label for="preName">' + esc(tk('name')) + '</label><input id="preName" maxlength="32" placeholder="' + esc(tk('namePh')) + '"' + dis + '></div>'
      + '<div class="cz-row"><label for="preAccent">' + esc(tk('accent')) + '</label><input id="preAccent" type="color" value="#FF8C1A"' + dis + '></div>'
      + '<div class="cz-row"><label for="preBg">' + esc(tk('background')) + '</label><input id="preBg" maxlength="300" placeholder="' + esc(tk('bgPh')) + '"' + dis + '></div>'
      + '<div class="cz-row"><label for="preFont">' + esc(tk('fontLabel')) + '</label><select id="preFont"' + dis + '><option value="">' + esc(tk('fontDefault')) + '</option><option value="geist">geist</option><option value="mono">mono</option><option value="serif">serif</option><option value="rounded">rounded</option></select></div>'
      + '<div class="cz-line"><button type="button" id="preSave"' + dis + '>' + esc(tk('savePreset')) + '</button></div>'
      + '</div><div id="preList">' + (PR.length ? PR.map(function (p) {
        var th = p.theme || {};
        return '<div style="display:flex;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--line)"><span style="width:14px;height:14px;border-radius:3px;background:' + esc(th.accent || '#888') + '"></span><b style="flex:1;font-weight:500;font-size:.85rem">' + esc(p.name) + '</b><button type="button" data-apply="' + esc(p.id) + '"' + dis + '>' + esc(tk('apply')) + '</button><button type="button" data-del="' + esc(p.id) + '"' + dis + '>' + esc(tk('delete')) + '</button></div>';
      }).join('') : '<p class="sub">' + esc(tk('noPresets')) + '</p>') + '</div></div>'
      + '<p id="kitMsg" class="cz-msg" style="margin-top:10px;color:var(--text-tertiary)"></p>';
    bind();
  }

  function collectChannels() {
    var rows = [].slice.call(document.querySelectorAll('#kitChannels .kit-chan'));
    return rows.map(function (row) {
      var c = CH[+row.getAttribute('data-i')];
      return {
        id: c.id,
        icon: row.querySelector('[data-f="icon"]').value.trim(),
        tags: row.querySelector('[data-f="tags"]').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
        welcome: row.querySelector('[data-f="welcome"]').value.trim(),
        type: row.querySelector('[data-f="type"]').value,
        labels: row.querySelector('[data-f="labels"]').value.split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean),
      };
    });
  }

  function bind() {
    if (!K || !K.owner) return;
    var saveIdentity = $('kitSaveIdentity');
    if (saveIdentity) saveIdentity.onclick = async function () {
      try {
        await req('/api/servers/' + SID + '/kit', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
          tags: $('kitTags').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
          font: $('kitFont').value,
          game: { address: $('kitGame').value, note: $('kitGameNote').value },
          featured: $('kitFeatured') ? $('kitFeatured').value : '',
          joinQuestions: [].slice.call(document.querySelectorAll('.kitJq')).map(function (i) { return i.value.trim(); }).filter(Boolean),
          backupWeekly: $('kitWeekly') ? $('kitWeekly').checked : false,
        }) });
        note(tk('detailsSaved'));
        await load();
      } catch (e) { note(e.message, true); }
    };
    var backupNow = $('kitBackupNow');
    if (backupNow) backupNow.onclick = async function () {
      try {
        var b = await req('/api/servers/' + SID + '/backups', { method: 'POST' });
        var summary = (b.counts && b.counts.channels != null)
          ? tk('sumCounts', { channels: b.counts.channels, members: b.counts.members })
          : tk('sumDone');
        note(tk('backupSaved', { summary: summary }));
        loadBackups();
      } catch (e) { note(e.message, true); }
    };
    var copy = $('kitCopyInvite');
    if (copy) copy.onclick = function () {
      var v = (location.origin + '/join/' + ((K.server && K.server.invite_code) || ''));
      if (navigator.clipboard) navigator.clipboard.writeText(v).then(function () { note(tk('inviteCopied')); });
    };
    var saveCh = $('kitSaveChannels');
    if (saveCh) saveCh.onclick = async function () {
      try {
        await req('/api/servers/' + SID + '/kit/channels', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
          channels: collectChannels(), order: CH.map(function (c) { return c.id; }),
        }) });
        note(tk('channelsSaved'));
        await load();
      } catch (e) { note(e.message, true); }
    };
    var saveFo = $('kitSaveFolders');
    if (saveFo) saveFo.onclick = async function () {
      try {
        var folders = [].slice.call(document.querySelectorAll('#kitFolders [data-fid]')).map(function (el) {
          return { id: el.getAttribute('data-fid'), icon: el.value.trim() };
        });
        await req('/api/servers/' + SID + '/kit/channels', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folders: folders }) });
        note(tk('iconsSaved'));
        await load();
      } catch (e) { note(e.message, true); }
    };
    var preSave = $('preSave');
    if (preSave) preSave.onclick = async function () {
      try {
        await req('/api/servers/' + SID + '/kit/presets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
          name: $('preName').value, accent: $('preAccent').value,
          background: $('preBg').value, font: $('preFont').value,
        }) });
        note(tk('presetSaved'));
        await load();
      } catch (e) { note(e.message, true); }
    };
    document.querySelectorAll('#preList [data-apply]').forEach(function (b) {
      b.onclick = async function () {
        try {
          await req('/api/servers/' + SID + '/kit/presets/' + b.getAttribute('data-apply') + '/apply', { method: 'POST' });
          note(tk('presetApplied'));
          await load();
        } catch (e) { note(e.message, true); }
      };
    });
    document.querySelectorAll('#preList [data-del]').forEach(function (b) {
      b.onclick = async function () {
        try {
          await req('/api/servers/' + SID + '/kit/presets/' + b.getAttribute('data-del'), { method: 'DELETE' });
          note(tk('presetRemoved'));
          await load();
        } catch (e) { note(e.message, true); }
      };
    });
    document.querySelectorAll('#kitChannels [data-move]').forEach(function (b) {
      b.onclick = function () {
        var row = b.closest('.kit-chan');
        var i = +row.getAttribute('data-i');
        var j = i + +b.getAttribute('data-move');
        if (j < 0 || j >= CH.length) return;
        var tmp = CH[i]; CH[i] = CH[j]; CH[j] = tmp;
        paint();
      };
    });
  }

  async function loadBackups() {
    var box = $('kitBackups');
    if (!box || !K || !K.owner) return;
    try {
      var d = await req('/api/servers/' + SID + '/backups');
      var rows = d.backups || [];
      var locale = document.documentElement.lang || undefined;
      box.innerHTML = rows.length
        ? esc(tk('backups')) + ' ' + rows.map(function (b) { return '<a href="' + apiHost() + '/api/servers/' + SID + '/backups/' + b.id + '" download style="color:var(--signal);margin-right:8px">' + esc(new Date(b.created_at).toLocaleDateString(locale)) + '</a>'; }).join('')
        : (d.weekly ? esc(tk('weeklyPending')) : esc(tk('noBackups')));
    } catch (e) { box.textContent = ''; }
  }

  async function load() {
    if (window.CudicI18n && CudicI18n.ready) await CudicI18n.ready();
    try {
      T = (await token()) || '';
      if (!T) { note(tk('signIn'), true); return; }
      K = await req('/api/servers/' + SID + '/kit');
      CH = K.channels || []; FO = K.folders || []; PR = K.presets || [];
      paint();
      loadBackups();
    } catch (e) { note(e.message, true); }
  }

  document.addEventListener('cudic:lang', function () {
    if (!K) return;
    var m = $('kitMsg'); if (m) m.textContent = '';
    paint();
    loadBackups();
  });

  wireNav();
  if (SID) load();
})();
