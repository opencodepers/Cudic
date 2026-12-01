/* file: public/next-chat.js
 * what: Fifteen chat and community specimens for the Next workspace, each with its own render and action map.
 * invariants: reads NX.state at render time; writes through NX.commit; no user text reaches innerHTML without NX.esc.
 * see: public/next-core.js, public/next.js.
 */
(function () {
  'use strict';

  var NX = window.CudicNext;
  var e = NX.esc;
  var tx = NX.tx;

  NX.add({
    id: 'threads', plan: 15, side: 'chat', group: 'Talk', title: 'Threads everywhere',
    blurb: 'Keep a side conversation attached to the message that started it. The room stays readable; the detail stays findable.',
    why: 'This is the largest missing chat primitive. A thread is a second view of one message, not another channel, so it does not split the room or multiply the sidebar.',
    proof: ['A reply opens in place and never creates a channel.', 'The reply count survives a reload and a deep link.'],
    gate: 'F5 pane + F1 parent ID. One thread primitive powers game comments, forums and channels.',
    render: function () {
      var s = NX.state.threads;
      var replies = s.replies.map(function (r) { return NX.msg(r.by, r.initials, r.when, e(r.text)); }).join('');
      return '<div class="nx-chat">'
        + '<div class="nx-chat-bar"><span class="nx-dot"></span>#build-log<span style="margin-left:auto">' + e(tx('nc.threads.online')) + '</span></div>'
        + '<div class="nx-chat-log">'
        + NX.msg('Maya Chen', 'MC', '2m', 'The jump feels floaty — try <b>620</b> instead of 540.',
          NX.action(s.open ? tx('nc.threads.hide') : tx('nc.threads.open', { n: s.replies.length }), 'thread-toggle', '', 'quiet'))
        + (s.open ? '<div class="nx-thread"><div class="nx-thread-head"><b>' + e(tx('nc.threads.head')) + '</b><span class="nx-badge">' + e(tx('nc.repliesN', { n: s.replies.length })) + '</span></div>'
          + replies
          + '<div class="nx-thread-compose"><input class="nx-input" id="nxThreadInput" maxlength="240" placeholder="' + e(tx('nc.threads.replyPh')) + '" aria-label="' + e(tx('nc.threads.replyPh')) + '">'
          + NX.action(tx('nc.threads.reply'), 'thread-add', '', 'primary') + '</div></div>' : '')
        + '</div></div>';
    },
    actions: {
      'thread-toggle': function () { NX.state.threads.open = !NX.state.threads.open; NX.commit(); },
      'thread-add': function () {
        var input = document.getElementById('nxThreadInput');
        var text = (input && input.value || '').trim();
        if (!text) { NX.toast(tx('nc.threads.emptyReply')); if (input) input.focus(); return; }
        NX.state.threads.replies.push({ by: 'You', initials: 'Y', when: 'now', text: text });
        NX.commit(tx('nc.threads.added'), 'thread-toggle');
      }
    }
  });

  NX.add({
    id: 'link', plan: 17, side: 'chat', group: 'Talk', title: 'Link previews',
    blurb: 'A link becomes a card with a domain, title and one useful line — never a surprise embed that runs code.',
    why: 'Chat is where people trade builds. A preview turns a bare URL into a decision: open it, trust it, or ignore it. The server fetches once and caches the result.',
    proof: ['A preview can be removed without losing the URL.', 'Fetching is server-side, timed out and never executes page scripts.'],
    gate: 'Safe fetch, 2s timeout, cached metadata, and a report control on the card.',
    render: function () {
      var s = NX.state.link;
      return '<label class="nx-label" for="nxLinkUrl">' + e(tx('nc.link.paste')) + '</label><div class="nx-row-fields">'
        + '<input class="nx-input" id="nxLinkUrl" value="' + e(s.url) + '" placeholder="https://…" inputmode="url">'
        + NX.action(tx('nc.link.preview'), 'link-preview', '', 'primary') + '</div>'
        + (s.removed
          ? '<p class="nx-preview-note">' + e(tx('nc.link.removedNote')) + '</p>' + NX.action(tx('nc.link.undo'), 'link-undo', '', 'quiet')
          : '<div class="nx-link-card"><span class="nx-link-thumb" aria-hidden="true">CD</span><div><div class="nx-link-domain">' + e(NX.domainOf(s.url) || tx('nc.link.linkWord')) + '</div>'
            + '<p class="nx-link-title">Neon Drift — a tiny night drive</p><p class="nx-link-desc">Steer with two keys. Finish the loop before the sun comes up.</p></div>'
            + NX.action(tx('nc.link.remove'), 'link-remove', '', 'quiet') + '</div>')
        + '<p class="nx-preview-note">' + e(tx('nc.link.note')) + '</p>';
    },
    actions: {
      'link-preview': function () {
        var input = document.getElementById('nxLinkUrl');
        var value = (input && input.value || '').trim();
        try {
          var url = new URL(value);
          if (!/^https?:$/.test(url.protocol)) throw new Error('http');
          NX.state.link.url = url.href;
          NX.state.link.removed = false;
          NX.commit(tx('nc.link.attached'));
        } catch (err) { NX.toast(tx('nc.link.badUrl')); if (input) input.focus(); }
      },
      'link-remove': function () { NX.state.link.removed = true; NX.commit(tx('nc.link.removed')); },
      'link-undo': function () { NX.state.link.removed = false; NX.commit(tx('nc.link.restored')); }
    }
  });

  NX.add({
    id: 'interactive', plan: 92, side: 'chat', group: 'Talk', title: 'Interactive messages',
    blurb: 'Polls already ship. Finish the pattern with declared buttons and a tiny form that writes one answer back to the message.',
    why: 'A room should be able to commit to a plan without a second app. The message owns the state, so the answer is visible where the question was asked.',
    proof: ['A choice updates the card in place and can be changed.', 'The payload is validated server-side; a button is not a permission bypass.'],
    gate: 'F1 message metadata + F2 resolver. Actions are allow-listed, never raw URLs.',
    render: function () {
      var s = NX.state.interactive;
      var c = s.counts;
      var choices = [['in', tx('nc.interactive.choiceIn')], ['maybe', tx('nc.interactive.choiceMaybe')], ['out', tx('nc.interactive.choiceOut')]];
      return NX.msg('Jules Avery', 'JA', '4m', 'Movie night Friday? I made a tiny RSVP card so we stop losing the count.',
        choices.map(function (pair) {
          return '<button type="button" class="nx-choice' + (s.vote === pair[0] ? ' on' : '') + '" data-act="interactive-choice" data-choice="' + pair[0] + '">'
            + e(pair[1]) + '<small>' + e(tx('nc.interactive.nowN', { n: c[pair[0]] })) + '</small></button>';
        }).join(''))
        + (s.form ? '<div class="nx-divider"></div><label class="nx-label" for="nxRsvpTime">' + e(tx('nc.interactive.start')) + '</label><div class="nx-row-fields"><select class="nx-select" id="nxRsvpTime"><option>7:00 PM</option><option>8:00 PM</option><option>9:00 PM</option></select>'
          + NX.action(tx('nc.interactive.sendRsvp'), 'rsvp-send', '', 'primary') + '</div>' : '')
        + '<p class="nx-preview-note">' + e(tx('nc.interactive.note')) + '</p>';
    },
    actions: {
      'interactive-choice': function (el) {
        var s = NX.state.interactive;
        var next = el.getAttribute('data-choice');
        if (!next || !s.counts[next] && s.counts[next] !== 0) return;
        if (s.vote === next) {
          s.counts[next] = Math.max(0, s.counts[next] - 1);
          s.vote = '';
        } else {
          if (s.vote) s.counts[s.vote] = Math.max(0, s.counts[s.vote] - 1);
          s.counts[next] += 1;
          s.vote = next;
        }
        NX.commit(tx('nc.interactive.answered'));
      },
      'rsvp-send': function () {
        var s = NX.state.interactive;
        if (s.vote !== 'in') {
          if (s.vote) s.counts[s.vote] = Math.max(0, s.counts[s.vote] - 1);
          s.counts.in += 1;
          s.vote = 'in';
        }
        s.form = false;
        NX.commit(tx('nc.interactive.saved'));
      }
    }
  });

  NX.add({
    id: 'reactions', plan: 12, side: 'chat', group: 'Talk', title: 'Advanced reactions',
    blurb: 'The fixed six are a start. Add custom emoji, combined chips and a picker that remembers the room’s favourites.',
    why: 'Reactions are the lowest-effort way to make a room feel inhabited. Custom emoji turn an inside joke into a shared vocabulary — but only if upload, approval and reporting share one path.',
    proof: ['One person can react once per emoji; counts never double.', 'A custom emoji can be reported from the picker without opening a menu.'],
    gate: 'F6 storage + a per-server approval path. The payload is one row per person, per emoji.',
    render: function () {
      var s = NX.state.reactions;
      var chips = Object.keys(s.counts).filter(function (k) { return s.counts[k] > 0; }).map(function (emoji) {
        return '<button type="button" class="nx-react' + (s.mine.indexOf(emoji) !== -1 ? ' on' : '') + '" data-act="react-toggle" data-emoji="' + e(emoji) + '" aria-pressed="' + (s.mine.indexOf(emoji) !== -1) + '">'
          + '<span aria-hidden="true">' + e(NX.face(emoji)) + '</span><b>' + s.counts[emoji] + '</b></button>';
      }).join('');
      var picker = s.picker ? '<div class="nx-divider"></div><div class="nx-inline">'
        + ['👍', '🔥', '🎮', '😂', ':pixelheart:', ':partyblob:'].map(function (emoji) {
          return '<button type="button" class="nx-react" data-act="react-toggle" data-emoji="' + e(emoji) + '" aria-label="' + e(tx('nc.reactions.with', { emoji: NX.face(emoji) })) + '">' + e(NX.face(emoji)) + '</button>';
        }).join('') + '</div>' : '';
      return '<div class="nx-chat"><div class="nx-chat-bar"><span class="nx-dot"></span>#showcase</div><div class="nx-chat-log">'
        + NX.msg('Priya Shah', 'PS', '6m', 'The little crown on the win screen is doing a lot of work.',
          chips + NX.action(NX.icon('plus'), 'react-open', 'aria-label="' + e(tx('nc.reactions.openPicker')) + '"', 'quiet')) + picker + '</div></div>'
        + '<p class="nx-preview-note">' + e(tx('nc.reactions.note')) + '</p>';
    },
    actions: {
      'react-open': function () { NX.state.reactions.picker = !NX.state.reactions.picker; NX.commit(); },
      'react-toggle': function (el) {
        var s = NX.state.reactions;
        var emoji = el.getAttribute('data-emoji');
        if (!emoji) return;
        var i = s.mine.indexOf(emoji);
        if (i === -1) {
          s.mine.push(emoji);
          s.counts[emoji] = (s.counts[emoji] || 0) + 1;
        } else {
          s.mine.splice(i, 1);
          s.counts[emoji] = Math.max(0, (s.counts[emoji] || 0) - 1);
        }
        s.picker = false;
        NX.commit();
      }
    }
  });

  NX.add({
    id: 'typing', plan: 11, side: 'chat', group: 'Talk', title: 'Live typing previews in DMs',
    blurb: 'Channels already show the first few words. DMs deliberately do not. Finish it with a switch that belongs to the person typing.',
    why: 'A typing preview is presence with a sentence attached. In a DM it is intimate, so the default is off, the switch is visible, and the preview never survives the keystroke.',
    proof: ['Turning the switch off removes the preview immediately for both people.', 'The preview is never stored in message history.'],
    gate: 'Privacy preference on the sender, not the room. No transcript, no replay.',
    render: function () {
      var s = NX.state.typing;
      return '<div class="nx-setting"><div><b>' + e(tx('nc.typing.toggle')) + '</b><small>' + e(tx('nc.typing.toggleSmall')) + '</small></div>'
        + NX.toggle('typing.enabled', s.enabled, tx('nc.typing.toggle')) + '</div>'
        + '<div class="nx-divider"></div><label class="nx-label" for="nxTypingInput">' + e(tx('nc.typing.what')) + '</label>'
        + '<input class="nx-input" id="nxTypingInput" data-live="typing.text" maxlength="40" value="' + e(s.text) + '">'
        + '<div class="nx-inline" style="margin-top:8px">' + NX.action(tx('nc.typing.simulate'), 'typing-simulate', '', 'primary') + '</div>'
        + (s.enabled && s.visible
          ? '<div class="nx-typing" role="status" style="margin-top:10px"><span>' + e(tx('nc.typing.typingLine')) + '</span><span id="nxTypingText">' + e(s.text) + '</span><span aria-hidden="true"><i></i><i></i><i></i></span></div>'
          : '<p class="nx-preview-note">' + e(s.enabled ? tx('nc.typing.hidden') : tx('nc.typing.off')) + '</p>')
        + '<p class="nx-preview-note">' + e(tx('nc.typing.ephemeral')) + '</p>';
    },
    actions: {
      'typing-simulate': function () {
        var s = NX.state.typing;
        if (!s.enabled) { NX.toast(tx('nc.typing.needOn')); return; }
        s.visible = true;
        NX.commit();
      }
    },
    input: function (el, path) {
      if (path === 'typing.text') {
        var target = document.getElementById('nxTypingText');
        if (target) target.textContent = el.value;
      }
    }
  });

  NX.add({
    id: 'polls', plan: 14, side: 'chat', group: 'Talk', title: 'DM polls and multi-select',
    blurb: 'Server polls ship. Take the same card into DMs, allow 2–10 options, and let the author close it without deleting the result.',
    why: 'A poll is a decision surface, not a message with bars. DMs need the same trust: one vote per person, a visible close, and no result hidden behind a reload.',
    proof: ['A closed poll keeps its final counts.', 'Multi-select is explicit and cannot be changed after voting.'],
    gate: 'Existing poll card plus DM visibility. No new table if the message metadata already carries the poll.',
    render: function () {
      var s = NX.state.polls;
      var total = s.options.reduce(function (n, o) { return n + o.votes; }, 0);
      var show = s.voted || s.closed;
      return '<div class="nx-poll"><div class="nx-comp-head"><div><p class="nx-poll-q">' + e(tx('nc.polls.q')) + '</p><p class="nx-poll-meta">' + e(tx('nc.polls.meta')) + '</p></div>'
        + (s.closed ? '<span class="nx-badge warn">' + e(tx('nc.polls.closed')) + '</span>' : '<span class="nx-badge">' + e(tx('nc.polls.votesN', { n: total })) + '</span>') + '</div>'
        + s.options.map(function (o, i) {
          var pct = total ? Math.round((o.votes / total) * 100) : 0;
          var on = s.selected.indexOf(o.label) !== -1;
          return '<button type="button" class="nx-poll-option' + (on ? ' on' : '') + '" data-act="poll-toggle" data-i="' + i + '"'
            + (show ? ' disabled' : '') + ' aria-pressed="' + on + '">'
            + (show ? '<span class="nx-bar" style="width:' + pct + '%"></span>' : '')
            + '<span>' + e(o.label) + '</span>' + (show ? '<b>' + o.votes + ' · ' + pct + '%</b>' : '') + '</button>';
        }).join('')
        + '<div class="nx-poll-foot"><span class="nx-muted">' + e(s.voted ? tx('nc.polls.locked') : s.closed ? tx('nc.polls.closedNote') : tx('nc.polls.selectAll')) + '</span>'
        + (s.voted || s.closed ? '' : NX.action(tx('nc.polls.vote'), 'poll-vote', s.selected.length ? '' : 'disabled', 'primary') + NX.action(tx('nc.polls.close'), 'poll-close', '', 'quiet')) + '</div></div>';
    },
    actions: {
      'poll-toggle': function (el) {
        var s = NX.state.polls;
        if (s.voted || s.closed) return;
        var i = Number(el.getAttribute('data-i'));
        var label = s.options[i] && s.options[i].label;
        if (!label) return;
        var at = s.selected.indexOf(label);
        if (at === -1) {
          if (s.selected.length >= 2) { NX.toast(tx('nc.polls.twoChoices')); return; }
          s.selected.push(label);
        } else s.selected.splice(at, 1);
        NX.commit();
      },
      'poll-vote': function () {
        var s = NX.state.polls;
        if (!s.selected.length) { NX.toast(tx('nc.polls.pickOne')); return; }
        if (s.voted) return;
        s.options.forEach(function (o) { if (s.selected.indexOf(o.label) !== -1) o.votes += 1; });
        s.voted = true;
        NX.commit(tx('nc.polls.counted'));
      },
      'poll-close': function () { NX.state.polls.closed = true; NX.commit(tx('nc.polls.closedToast')); }
    }
  });

  NX.add({
    id: 'syntax', plan: 16, side: 'chat', group: 'Talk', title: 'Code-block syntax colouring',
    blurb: 'Labels and copy already ship. Colour the code by language without turning the message into a syntax-highlighting dependency.',
    why: 'The room is full of snippets. A consistent, token-only colour pass makes the block scannable and keeps the language label honest.',
    proof: ['Copy copies plain text, never the highlighted HTML.', 'Unknown languages fall back to a readable monochrome block.'],
    gate: 'A small allow-list of languages and one highlighter. No HTML injection from message content.',
    render: function () {
      var s = NX.state.syntax;
      return '<div class="nx-code"><div class="nx-code-bar"><select class="nx-select" data-change="syntax.lang" aria-label="' + e(tx('nc.syntax.langAria')) + '" style="max-width:112px;min-height:28px;padding:3px 6px;font-size:.72rem">'
        + '<option value="js"' + (s.lang === 'js' ? ' selected' : '') + '>JavaScript</option><option value="py"' + (s.lang === 'py' ? ' selected' : '') + '>Python</option></select>'
        + NX.action(tx('nc.syntax.copy'), 'code-copy', '', 'quiet') + '</div>'
        + '<pre><code>' + (NX.codeHtml[s.lang] || NX.codeHtml.js) + '</code></pre></div>'
        + '<p class="nx-preview-note">' + e(tx('nc.syntax.note')) + '</p>';
    },
    actions: {
      'code-copy': function () {
        var lang = NX.state.syntax.lang || 'js';
        var text = NX.codeText[lang] || NX.codeText.js;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { NX.toast(tx('nc.syntax.copied')); }).catch(function () { NX.toast(tx('nc.syntax.blocked')); });
        } else NX.toast(tx('nc.syntax.unavailable'));
      }
    }
  });

  NX.add({
    id: 'summary', plan: 87, side: 'chat', group: 'Talk', title: 'AI conversation summaries',
    blurb: '“Catch me up” turns a missed channel into three decisions, two open questions and a link back to the source.',
    why: 'A busy room is a reading queue. A summary is only trustworthy if every line points at a message and the feature is opt-in for the account.',
    proof: ['Every bullet links back to a message.', 'The summary is never generated for a room the viewer cannot read.'],
    gate: 'AI consent per account, a server-side model call, and message citations. This specimen is the interaction shape.',
    render: function () {
      var s = NX.state.summary;
      return '<div class="nx-chat"><div class="nx-chat-bar"><span class="nx-dot"></span>#build-log<span style="margin-left:auto">' + NX.action(s.shown ? tx('nc.summary.hide') : tx('nc.summary.catchUp'), 'summary-toggle', '', 'quiet') + '</span></div>'
        + '<div class="nx-chat-log">'
        + NX.msg('Jon Bell', 'JB', '18m', 'The respawn timer is the thing making it feel unfair, not the jump height.')
        + NX.msg('Maya Chen', 'MC', '12m', 'Agreed. I’ll cut it to 1.2s and keep the camera snap.')
        + NX.msg('Theo Park', 'TP', '6m', 'Can we test the new timer before Friday? I have a build with three levels.')
        + (s.shown ? '<div class="nx-summary"><div class="nx-summary-head"><b>' + e(tx('nc.summary.head')) + '</b><span class="nx-badge signal">' + e(tx('nc.summary.badge')) + '</span></div><ul>'
          + '<li>' + tx('nc.summary.b1') + '</li>'
          + '<li>' + tx('nc.summary.b2') + '</li>'
          + '<li>' + tx('nc.summary.b3') + '</li>'
          + '</ul><p class="nx-preview-note">' + e(tx('nc.summary.note')) + '</p></div>' : '')
        + '</div></div>';
    },
    actions: { 'summary-toggle': function () { NX.state.summary.shown = !NX.state.summary.shown; NX.commit(); } }
  });

  NX.add({
    id: 'notifications', plan: 97, side: 'chat', group: 'Talk', title: 'Notification intelligence',
    blurb: 'Quiet hours exist. Add priority, a digest and mentions-only that actually holds across channels and DMs.',
    why: 'Notification fatigue is a design failure, not a user failure. The product should make the quiet choice easy and show exactly what still gets through.',
    proof: ['The preview names what will interrupt you.', 'Quiet hours hold push but never lose the inbox row.'],
    gate: 'Existing quiet-hours preference plus a per-account digest window. No new notification type.',
    render: function () {
      var s = NX.state.notify;
      var interruptions = s.mentions ? 1 : 0;
      return '<div class="nx-setting"><div><b>' + e(tx('nc.notifications.mentions')) + '</b><small>' + e(tx('nc.notifications.mentionsSmall')) + '</small></div>' + NX.toggle('notify.mentions', s.mentions, tx('nc.notifications.mentions')) + '</div>'
        + '<div class="nx-setting"><div><b>' + e(tx('nc.notifications.digest')) + '</b><small>' + e(tx('nc.notifications.digestSmall')) + '</small></div>' + NX.toggle('notify.digest', s.digest, tx('nc.notifications.digest')) + '</div>'
        + '<div class="nx-setting"><div><b>' + e(tx('nc.notifications.quiet')) + '</b><small>' + e(tx('nc.notifications.quietSmall')) + '</small></div>' + NX.toggle('notify.quiet', s.quiet, tx('nc.notifications.quiet')) + '</div>'
        + '<div class="nx-result"><span class="nx-result-mark">' + interruptions + '</span><div><b>' + e(tx('nc.notifications.interrupts', { n: interruptions })) + '</b>'
        + '<small>' + e((s.quiet ? tx('nc.notifications.quietOn') : tx('nc.notifications.quietOff')) + ' ' + (s.digest ? tx('nc.notifications.digestOn') : tx('nc.notifications.digestOff'))) + '</small></div></div>';
    },
    actions: {}
  });

  NX.add({
    id: 'smartreplies', plan: 19, side: 'chat', group: 'Talk', title: 'Smart replies',
    blurb: 'Optional suggestions above the composer. Pick one, edit it, or send nothing. The model never sends on your behalf.',
    why: 'A reply suggestion should remove the blank box, not the voice. Three short options with the same meaning are more useful than one clever paragraph.',
    proof: ['A suggestion never auto-sends.', 'Editing the suggestion changes the sent text.'],
    gate: 'AI consent and a strict “draft only” contract. No suggested reply is written to history until Send.',
    render: function () {
      var s = NX.state.smartreplies;
      var variants = [
        [tx('nc.smartreplies.blockA'), tx('nc.smartreplies.blockB'), tx('nc.smartreplies.blockC')],
        [tx('nc.smartreplies.blockD'), tx('nc.smartreplies.blockE'), tx('nc.smartreplies.blockF')]
      ];
      var picks = variants[s.variant % variants.length];
      return NX.msg('Theo Park', 'TP', 'just now', 'Anyone up for testing the new build? It is three levels and one very suspicious lift.',
        s.sent ? '<span class="nx-badge ok">' + e(tx('nc.smartreplies.sentBadge')) + '</span>' : picks.map(function (text) {
          return '<button type="button" class="nx-chip" data-act="reply-pick" data-text="' + e(text) + '">' + e(text) + '</button>';
        }).join(''))
        + (s.sent ? '<div class="nx-result"><span class="nx-result-mark">' + NX.icon('check') + '</span><div><b>' + e(tx('nc.smartreplies.sent')) + '</b><small>' + e(s.chosen) + '</small></div></div>' : '')
        + '<div class="nx-divider"></div><div class="nx-row-fields"><input class="nx-input" id="nxReplyInput" data-live="smartreplies.chosen" value="' + e(s.chosen) + '" placeholder="' + e(tx('nc.smartreplies.ownPh')) + '">'
        + NX.action(tx('nc.smartreplies.send'), 'reply-send', s.chosen.trim() ? '' : 'disabled', 'primary') + '</div>'
        + '<div class="nx-inline" style="margin-top:7px">' + NX.action(tx('nc.smartreplies.shuffle'), 'reply-shuffle', '', 'quiet') + '</div>'
        + '<p class="nx-preview-note">' + e(tx('nc.smartreplies.note')) + '</p>';
    },
    actions: {
      'reply-pick': function (el) {
        NX.state.smartreplies.chosen = el.getAttribute('data-text') || '';
        NX.state.smartreplies.sent = false;
        NX.commit();
      },
      'reply-shuffle': function () {
        NX.state.smartreplies.variant += 1;
        NX.state.smartreplies.chosen = '';
        NX.state.smartreplies.sent = false;
        NX.commit();
      },
      'reply-send': function () {
        var text = String(NX.state.smartreplies.chosen || '').trim();
        if (!text) { NX.toast(tx('nc.smartreplies.pickFirst')); return; }
        NX.state.smartreplies.chosen = text;
        NX.state.smartreplies.sent = true;
        NX.commit(tx('nc.smartreplies.sentToast'));
      }
    }
  });

  NX.add({
    id: 'translation', plan: 13, side: 'chat', group: 'Talk', title: 'Message translation',
    blurb: 'Translate one message or a whole conversation without leaving the room. The original stays one tap away.',
    why: 'A global community needs a local reading experience. Translation belongs to the reader, not the sender, and the original must never be overwritten.',
    proof: ['The original text is always available.', 'Translation is opt-in per message, not a silent rewrite.'],
    gate: 'AI consent and language detection. No translated text is stored as the message body.',
    render: function () {
      var s = NX.state.translation;
      return NX.msg('Lena Ortiz', 'LO', '3m', '¿Alguien quiere probar mi juego esta noche?',
        '<span class="nx-badge">' + e(tx('nc.translation.spanish')) + '</span>' + NX.action(tx('nc.translation.translate'), 'translate', '', 'quiet'))
        + '<div class="nx-row-fields" style="margin-top:8px"><select class="nx-select" data-change="translation.lang" aria-label="' + e(tx('nc.translation.into')) + '">'
        + [['en', tx('nc.translation.english')], ['fr', tx('nc.translation.french')], ['es', tx('nc.translation.spanish')]].map(function (pair) {
          return '<option value="' + pair[0] + '"' + (s.lang === pair[0] ? ' selected' : '') + '>' + e(pair[1]) + '</option>';
        }).join('') + '</select><span class="nx-muted">' + e(tx('nc.translation.forYou')) + '</span></div>'
        + (s.shown ? '<div class="nx-summary" style="margin-top:9px"><div class="nx-summary-head"><b>' + e(s.lang === 'es' ? tx('nc.translation.original') : tx('nc.translation.translation')) + '</b><span class="nx-badge">' + e(tx('nc.translation.auto')) + '</span></div><p class="nx-msg-text">' + e(NX.translations[s.lang] || NX.translations.en) + '</p><p class="nx-preview-note">' + e(tx('nc.translation.originalLabel')) + ' “¿Alguien quiere probar mi juego esta noche?”</p></div>' : '')
        + '<p class="nx-preview-note">' + e(tx('nc.translation.note')) + '</p>';
    },
    actions: { translate: function () { NX.state.translation.shown = true; NX.commit(); } },
    change: function (el, path) { if (path === 'translation.lang') NX.state.translation.shown = false; }
  });

  NX.add({
    id: 'permissions', plan: 28, side: 'chat', group: 'Trust', title: 'Advanced channel permissions',
    blurb: 'Per-channel, per-role allow, inherit and deny — one matrix that the API and the UI both read.',
    why: 'Permissions are where friendly communities become unpredictable. A visible matrix with an explicit inherited state is the difference between a policy and a guess.',
    proof: ['Deny wins over allow at the same level.', 'The UI reads the same resolver the API enforces.'],
    gate: 'F2 first. One resolver used by REST and WebSocket; this table is a view of it, not a second policy.',
    render: function () {
      var s = NX.state.perms;
      var roles = ['Member', 'Mod', 'Guest'];
      var roleLabel = { Member: tx('nc.permissions.member'), Mod: tx('nc.permissions.mod'), Guest: tx('nc.permissions.guest') };
      var perms = [['view', tx('nc.permissions.view')], ['post', tx('nc.permissions.post')], ['attach', tx('nc.permissions.attach')], ['pin', tx('nc.permissions.pin')]];
      return '<div class="nx-matrix-wrap"><table class="nx-matrix"><thead><tr><th>' + e(tx('nc.permissions.role')) + '</th>'
        + perms.map(function (p) { return '<th>' + e(p[1]) + '</th>'; }).join('') + '</tr></thead><tbody>'
        + roles.map(function (role) {
          return '<tr><th scope="row">' + e(roleLabel[role]) + '</th>' + perms.map(function (p) {
            var v = s[role][p[0]];
            var label = v === 'allow' ? 'A' : v === 'inherit' ? 'I' : 'D';
            var word = v === 'allow' ? tx('nc.permissions.allow') : v === 'inherit' ? tx('nc.permissions.inherit') : tx('nc.permissions.deny');
            return '<td><button type="button" class="nx-perm" data-v="' + v + '" data-act="perm-cycle" data-role="' + role + '" data-perm="' + p[0] + '" aria-label="' + e(roleLabel[role] + ' ' + p[1] + ': ' + word) + '">' + label + '</button></td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>'
        + '<div class="nx-legend"><span><b>A</b> ' + e(tx('nc.permissions.allow')) + '</span><span><b>I</b> ' + e(tx('nc.permissions.inherit')) + '</span><span><b>D</b> ' + e(tx('nc.permissions.deny')) + '</span><span>' + e(tx('nc.permissions.legend')) + '</span></div>'
        + '<div class="nx-inline" style="margin-top:9px">' + NX.action(tx('nc.permissions.reset'), 'perm-reset', '', 'quiet') + '</div>';
    },
    actions: {
      'perm-cycle': function (el) {
        var s = NX.state.perms;
        var role = el.getAttribute('data-role');
        var perm = el.getAttribute('data-perm');
        var order = { allow: 'inherit', inherit: 'deny', deny: 'allow' };
        if (!s[role] || !s[role][perm]) return;
        s[role][perm] = order[s[role][perm]] || 'inherit';
        NX.commit();
      },
      'perm-reset': function () {
        NX.state.perms = NX.clone(NX.defaults.perms);
        NX.commit(tx('nc.permissions.resetToast'));
      }
    }
  });

  NX.add({
    id: 'simulator', plan: 52, side: 'chat', group: 'Trust', title: 'Permission simulator',
    blurb: 'Ask “what can this member do here?” before changing a role. Show the answer and the inheritance path that produced it.',
    why: 'A permission editor without a simulator asks people to reason about a graph. The simulator is the fastest way to catch the one deny that makes a channel unusable.',
    proof: ['The result names the winning rule.', 'Changing a role never silently changes another role’s answer.'],
    gate: 'F2. The simulator calls the real resolver with a synthetic subject, not a client-side copy.',
    render: function () {
      var s = NX.state.sim;
      var result = simulate(s);
      var roleLabel = { Owner: tx('nc.simulator.owner'), Mod: tx('nc.simulator.mod'), Member: tx('nc.simulator.member'), Guest: tx('nc.simulator.guest') };
      var actionLabel = { view: tx('nc.simulator.view'), post: tx('nc.simulator.post'), attach: tx('nc.simulator.attach'), pin: tx('nc.simulator.pin') };
      return '<div class="nx-row-fields" style="grid-template-columns:1fr 1fr 1fr"><div><label class="nx-label" for="nxSimRole">' + e(tx('nc.simulator.role')) + '</label><select class="nx-select" id="nxSimRole" data-change="sim.role">'
        + ['Owner', 'Mod', 'Member', 'Guest'].map(function (r) { return '<option value="' + r + '"' + (s.role === r ? ' selected' : '') + '>' + e(roleLabel[r]) + '</option>'; }).join('') + '</select></div>'
        + '<div><label class="nx-label" for="nxSimChannel">' + e(tx('nc.simulator.channel')) + '</label><select class="nx-select" id="nxSimChannel" data-change="sim.channel">'
        + ['#general', '#staff', '#art'].map(function (c) { return '<option' + (s.channel === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>'
        + '<div><label class="nx-label" for="nxSimAction">' + e(tx('nc.simulator.action')) + '</label><select class="nx-select" id="nxSimAction" data-change="sim.action">'
        + ['view', 'post', 'attach', 'pin'].map(function (a) { return '<option value="' + a + '"' + (s.action === a ? ' selected' : '') + '>' + e(actionLabel[a]) + '</option>'; }).join('') + '</select></div></div>'
        + '<div class="nx-result' + (result.ok ? '' : ' deny') + '"><span class="nx-result-mark">' + NX.icon(result.ok ? 'check' : 'x') + '</span><div><b>' + e((result.ok ? tx('nc.simulator.allowed') : tx('nc.simulator.denied')) + ' · ' + tx('nc.simulator.canDo', { role: roleLabel[s.role], action: actionLabel[s.action], channel: s.channel })) + '</b><small>' + e(tx(result.why, result.vars || {})) + '</small></div></div>'
        + '<pre class="nx-trace">' + e(tx(result.trace, result.vars || {})) + '</pre>';
    },
    actions: {}
  });

  function simulate(s) {
    var actionWord = { view: tx('nc.simulator.view'), post: tx('nc.simulator.post'), attach: tx('nc.simulator.attach'), pin: tx('nc.simulator.pin') }[s.action] || s.action;
    var roleWord = { Owner: tx('nc.simulator.owner'), Mod: tx('nc.simulator.mod'), Member: tx('nc.simulator.member'), Guest: tx('nc.simulator.guest') }[s.role] || s.role;
    if (s.role === 'Owner') return { ok: true, why: 'nc.simulator.whyOwner', trace: 'nc.simulator.traceOwner' };
    if (s.role === 'Guest') {
      if (s.channel === '#staff') return { ok: false, why: 'nc.simulator.whyGuestStaff', trace: 'nc.simulator.traceGuestStaff' };
      if (s.action === 'view') return { ok: true, why: 'nc.simulator.whyGuestView', trace: 'nc.simulator.traceGuestView', vars: { channel: s.channel } };
      return { ok: false, why: 'nc.simulator.whyGuestReadOnly', trace: 'nc.simulator.traceGuestReadOnly', vars: { channel: s.channel, action: actionWord } };
    }
    if (s.action === 'pin' && s.role !== 'Mod') return { ok: false, why: 'nc.simulator.whyPin', trace: 'nc.simulator.tracePin', vars: { channel: s.channel } };
    if (s.action === 'attach' && s.role === 'Member' && s.channel === '#staff') return { ok: false, why: 'nc.simulator.whyAttachStaff', trace: 'nc.simulator.traceAttachStaff' };
    return { ok: true, why: 'nc.simulator.whyInherit', trace: 'nc.simulator.traceInherit', vars: { role: roleWord, channel: s.channel, action: actionWord } };
  }

  NX.add({
    id: 'roles', plan: 58, side: 'chat', group: 'Trust', title: 'Role inheritance',
    blurb: 'Roles can build on one parent instead of duplicating every permission. Show what is inherited, and let an explicit deny stop the chain.',
    why: 'Most role bugs come from copies that drift. Inheritance makes the intent legible: a Mod is a Member plus three extras, not a second universe.',
    proof: ['Inherited permissions are visibly distinct from granted ones.', 'Removing a parent removes only inherited access.'],
    gate: 'F2 and the role model. Cycles must be rejected in the resolver, not only the UI.',
    render: function () {
      var s = NX.state.roles;
      var parentLabel = { Member: tx('nc.permissions.member'), Guest: tx('nc.permissions.guest') };
      return '<div class="nx-role-row"><span class="nx-role-swatch" style="background:var(--signal)"></span><span class="nx-role-name">' + e(tx('nc.roles.ownerName')) + '<small>' + e(tx('nc.roles.ownerSub')) + '</small></span><span class="nx-badge">' + e(tx('nc.roles.root')) + '</span></div>'
        + '<div class="nx-role-row"><span class="nx-role-swatch" style="background:#6EA8FF"></span><span class="nx-role-name">' + e(tx('nc.roles.modName')) + '<small>' + e(tx('nc.roles.modSub')) + '</small></span>'
        + '<select class="nx-select" data-change="roles.parent" aria-label="' + e(tx('nc.roles.inheritToggle')) + '"><option value="Member"' + (s.parent === 'Member' ? ' selected' : '') + '>' + e(parentLabel.Member) + '</option><option value="Guest"' + (s.parent === 'Guest' ? ' selected' : '') + '>' + e(parentLabel.Guest) + '</option></select></div>'
        + '<div class="nx-role-row"><span class="nx-role-swatch" style="background:#3ECF8E"></span><span class="nx-role-name">' + e(tx('nc.roles.memberName')) + '<small>' + e(tx('nc.roles.memberSub')) + '</small></span><span class="nx-badge">' + e(tx('nc.roles.base')) + '</span></div>'
        + '<div class="nx-setting" style="margin-top:8px"><div><b>' + e(tx('nc.roles.inheritToggle')) + '</b><small>' + e(tx('nc.roles.inheritSmall')) + '</small></div>' + NX.toggle('roles.inherit', s.inherit, tx('nc.roles.inheritLabel')) + '</div>'
        + '<div class="nx-inline" style="margin-top:8px"><span class="nx-chip on">' + e(tx('nc.permissions.view')) + '</span><span class="nx-chip on">' + e(tx('nc.permissions.post')) + '</span>'
        + (s.inherit ? '<span class="nx-chip on">' + e(tx('nc.roles.moderate')) + '</span><span class="nx-chip on">' + e(tx('nc.permissions.pin')) + '</span>' : '<span class="nx-chip">' + e(tx('nc.roles.moderate')) + '</span><span class="nx-chip">' + e(tx('nc.permissions.pin')) + '</span>') + '</div>'
        + '<p class="nx-preview-note">' + e((s.inherit ? tx('nc.roles.inheritedNote', { parent: parentLabel[s.parent] || s.parent }) : tx('nc.roles.directNote')) + ' ' + tx('nc.roles.denyNote')) + '</p>';
    },
    actions: {}
  });

  NX.add({
    id: 'moderation', plan: 53, side: 'chat', group: 'Trust', title: 'Automated moderation builder',
    blurb: 'Build “when this, then that” rules for links, mentions and spam — then test a message before the rule goes live.',
    why: 'Moderation should be a readable sentence, not a regex buried in a settings page. A test box turns a policy into something the whole mod team can agree on.',
    proof: ['A rule can be tested against a sample without saving it.', 'Every rule is written to the server audit log.'],
    gate: 'F2 and the audit log. Rules are server-scoped and owner-only; mods can test but not publish.',
    render: function () {
      var s = NX.state.mod;
      return '<div class="nx-inline" style="align-items:flex-end"><div style="flex:1;min-width:150px"><label class="nx-label" for="nxRuleWhen">' + e(tx('nc.moderation.when')) + '</label><select class="nx-select" id="nxRuleWhen"><option value="link">' + e(tx('nc.moderation.ruleLink')) + '</option><option value="mentions">' + e(tx('nc.moderation.ruleMentions')) + '</option><option value="repeat">' + e(tx('nc.moderation.ruleRepeat')) + '</option></select></div>'
        + '<div style="flex:1;min-width:140px"><label class="nx-label" for="nxRuleThen">' + e(tx('nc.moderation.then')) + '</label><select class="nx-select" id="nxRuleThen"><option value="flag">' + e(tx('nc.moderation.actFlag')) + '</option><option value="hold">' + e(tx('nc.moderation.actHold')) + '</option><option value="delete">' + e(tx('nc.moderation.actDelete')) + '</option></select></div>'
        + NX.action(tx('nc.moderation.addRule'), 'rule-add', '', 'primary') + '</div>'
        + '<div class="nx-divider"></div>'
        + (s.rules.length ? s.rules.map(function (r) {
          return '<div class="nx-rule"><span class="nx-rule-when">' + e(tx('nc.moderation.when').toUpperCase()) + '</span><span>' + e(tx(r.when)) + '</span><span class="nx-rule-when">' + e(tx('nc.moderation.then').toUpperCase()) + '</span><b>' + e(tx(r.then)) + '</b>'
            + NX.action(NX.icon('x'), 'rule-remove', 'data-id="' + e(r.id) + '" aria-label="' + e(tx('nc.moderation.removeRule')) + '"', 'quiet danger') + '</div>';
        }).join('') : '<p class="nx-muted">' + e(tx('nc.moderation.noRules')) + '</p>')
        + '<div class="nx-divider"></div><label class="nx-label" for="nxRuleTest">' + e(tx('nc.moderation.testLabel')) + '</label><div class="nx-row-fields"><input class="nx-input" id="nxRuleTest" data-live="mod.test" value="' + e(s.test) + '" placeholder="' + e(tx('nc.moderation.testPh')) + '">'
        + NX.action(tx('nc.moderation.runTest'), 'rule-test', '', 'primary') + '</div>'
        + (s.result ? '<div class="nx-result' + (s.result === 'nc.moderation.resAllow' ? '' : ' deny') + '"><span class="nx-result-mark">' + NX.icon(s.result === 'nc.moderation.resAllow' ? 'check' : 'alert') + '</span><div><b>' + e(tx(s.result)) + '</b><small>' + e(tx('nc.moderation.testOnly')) + '</small></div></div>' : '');
    },
    actions: {
      'rule-add': function () {
        var when = (document.getElementById('nxRuleWhen') || {}).value;
        var then = (document.getElementById('nxRuleThen') || {}).value;
        if (!when || !then) return;
        NX.state.mod.rules.push({ id: 'r' + NX.uid(), when: 'nc.moderation.rule' + when.charAt(0).toUpperCase() + when.slice(1), then: 'nc.moderation.act' + then.charAt(0).toUpperCase() + then.slice(1) });
        NX.commit(tx('nc.moderation.added'));
      },
      'rule-remove': function (el) {
        var id = el.getAttribute('data-id');
        NX.state.mod.rules = NX.state.mod.rules.filter(function (r) { return r.id !== id; });
        NX.commit(tx('nc.moderation.removed'));
      },
      'rule-test': function () {
        var input = document.getElementById('nxRuleTest');
        var text = (input && input.value || '').trim();
        if (!text) { NX.toast(tx('nc.moderation.needText')); return; }
        var link = /https?:\/\//i.test(text);
        var mentions = (text.match(/@\w+/g) || []).length;
        NX.state.mod.test = text;
        NX.state.mod.result = link ? 'nc.moderation.resFlag' : mentions >= 3 ? 'nc.moderation.resHold' : 'nc.moderation.resAllow';
        NX.commit();
      }
    }
  });
})();
