/* Shared docs/cookbook/legal shell JS: section router, icons, subtoc, crumb,
   back button, custom scrollbar. Runs on any page with the .docgrid shell. */
(function () {
    var ICONS = {
        // docs sections
        start:'navigation/home.svg', studio:'studio/rocket.svg', files:'files/folder.svg',
        python:'studio/terminal.svg', npm:'studio/code.svg', scratch:'game/cube.svg',
        publish:'files/share.svg', remix:'studio/remix.svg', saves:'studio/cloud.svg',
        chat:'social/chat.svg', multi:'game/gamepad.svg', themes:'studio/theme.svg',
        shop:'social/cart.svg', coins:'game/coin.svg', reports:'status/warning.svg', ai:'studio/sparkle.svg',
        clip:'media/film.svg',
        account:'status/user.svg', faq:'status/help.svg', limits:'status/battery.svg',
        credits:'social/star.svg',
        // privacy
        'account-data':'status/user.svg', published:'files/share.svg', local:'files/save.svg',
        advertising:'social/cart.svg', 'third-party':'files/database.svg', children:'social/heart.svg',
        choices:'status/settings.svg', changes:'navigation/arrow.svg',
        // terms (generic fallback handles most)
        // cookbook guides
        platformer:'game/gamepad.svg', clicker:'game/coin.svg', 'cloud-saves':'studio/cloud.svg',
        multiplayer:'social/globe.svg', 'canvas-art':'studio/chart.svg',
        // guide sections
        whole:'game/cube.svg', why:'status/info.svg', next:'navigation/arrow.svg',
        rules:'status/info.svg', code:'studio/code.svg', curve:'studio/chart.svg',
        integers:'game/dice.svg', hook:'game/bolt.svg',
        how:'status/info.svg', pattern:'studio/code.svg', methods:'files/list.svg', budget:'game/coin.svg',
        api:'studio/code.svg', names:'status/user.svg', chase:'game/gamepad.svg',
        crisp:'status/info.svg', gradients:'media/camera.svg', glow:'media/sun.svg',
        particles:'game/bolt.svg', motion:'media/music.svg',
        // api reference + the newer Play/Ship pages
        'api-save':'studio/cloud.svg', 'api-scores':'game/coin.svg', 'api-ach':'social/star.svg',
        'api-multi':'game/gamepad.svg', 'api-music':'media/music.svg',
        embed:'files/share.svg', keys:'studio/terminal.svg', commands:'studio/code.svg'
    };
    function iconFor(id) { return ICONS[id] || 'status/info.svg'; }

    function makeIcon(id) {
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'si');
        svg.setAttribute('viewBox', '0 0 8 8');
        svg.setAttribute('fill', 'currentColor');
        svg.setAttribute('shape-rendering', 'crispEdges');
        svg.setAttribute('aria-hidden', 'true');
        var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        use.setAttributeNS('http://www.w3.org/1999/xlink', 'href', '/cudic-assets/icons/svg/' + iconFor(id));
        svg.appendChild(use);
        return svg;
    }

    var secs = Array.prototype.slice.call(document.querySelectorAll('article section'));
    var nav = document.getElementById('docNav');
    var sub = document.getElementById('subTocLinks');
    var crumb = document.getElementById('crumbSec');
    var titles = {};

    if (secs.length && nav) {
        var lastGroup = '';
        secs.forEach(function (s, i) {
            var h = s.querySelector('h2');
            // Sections carry data-group so 30+ links read as six clusters
            // instead of one flat scroll. Order comes from the document.
            var group = s.getAttribute('data-group') || '';
            if (group && group !== lastGroup) {
                var gl = document.createElement('div');
                gl.className = 'toc-group';
                // A group heading is English in the markup; the page can point
                // it at a dictionary key so the nav reads in the page language.
                var gkey = s.getAttribute('data-group-i18n');
                if (gkey) {
                    gl.setAttribute('data-i18n', gkey);
                    gl.textContent = (window.CudicI18n && CudicI18n.t) ? CudicI18n.t(gkey) : group;
                } else {
                    gl.textContent = group;
                }
                nav.appendChild(gl);
                lastGroup = group;
            }
            titles[s.id] = h ? h.textContent : s.id;
            if (h) h.dataset.n = String(i + 1).padStart(2, '0');
            var a = document.createElement('a');
            a.href = '#' + s.id;
            a.dataset.sec = s.id;
            a.appendChild(makeIcon(s.id));
            var n = document.createElement('span');
            n.className = 'n';
            n.textContent = String(i + 1).padStart(2, '0');
            var t = document.createElement('span');
            t.textContent = titles[s.id];
            a.appendChild(n);
            a.appendChild(t);
            nav.appendChild(a);
        });
        secs.forEach(function (s) {
            Array.prototype.forEach.call(s.querySelectorAll('h3'), function (h, i) {
                if (h.closest('.card')) return;
                if (!h.id) h.id = s.id + '-' + (i + 1);
            });
        });
        function paintSub(sec) {
            if (sub) {
                sub.replaceChildren();
                var count = 0;
                Array.prototype.forEach.call(sec.querySelectorAll('h3'), function (h) {
                    if (h.closest('.card')) return;
                    var l = document.createElement('a');
                    l.href = '#' + h.id;
                    l.textContent = h.textContent;
                    l.className = 'lvl3';
                    sub.appendChild(l);
                    count++;
                });
                var aside = document.getElementById('subToc');
                if (aside) aside.style.display = count ? '' : 'none';
                // Nothing to put in the third column: drop it instead of
                // leaving an empty panel beside a short legal section.
                var grid = document.querySelector('.docgrid');
                if (grid) grid.classList.toggle('no-subtoc', !count);
            }
        }
        // A language switch rewrites the headings after this script ran, so the
        // section nav, the breadcrumb and the sub-list have to read them again.
        document.addEventListener('cudic:lang', function () {
            secs.forEach(function (s, i) {
                var h = s.querySelector('h2');
                if (!h) return;
                // The dictionary rewrites the whole section, h2 included, so
                // the 01/02 badge has to be stamped back on the new heading.
                titles[s.id] = h.textContent;
                h.dataset.n = String(i + 1).padStart(2, '0');
            });
            Array.prototype.forEach.call(nav.querySelectorAll('a'), function (a) {
                var label = a.lastElementChild;
                if (label && titles[a.dataset.sec]) label.textContent = titles[a.dataset.sec];
            });
            var on = nav.querySelector('a.on');
            if (!on) return;
            if (crumb) crumb.textContent = titles[on.dataset.sec] || crumb.textContent;
            var cur = document.getElementById(on.dataset.sec);
            if (cur) paintSub(cur);
        });
        function show(id) {
            var sec = document.getElementById(id);
            if (!sec || sec.tagName !== 'SECTION') return false;
            secs.forEach(function (s) { s.classList.toggle('on', s === sec); });
            Array.prototype.forEach.call(nav.querySelectorAll('a'), function (a) { var on = a.dataset.sec === id; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
            if (crumb) crumb.textContent = titles[id];
            paintSub(sec);
            // html has smooth scrolling; an instant reset keeps a section
            // switch from animating the whole page back to the top. The docs
            // sheet scrolls inside .docmain instead of the page.
            window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
            var pane = document.querySelector('.docmain');
            if (pane) pane.scrollTop = 0;
            // Keep the highlighted row in view when a deep link lands on a
            // section far down the list.
            var on = nav.querySelector('a.on');
            if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
            return true;
        }
        function route() {
            var h = (location.hash || '').slice(1);
            if (!h) { show(secs[0].id); return; }
            var el = document.getElementById(h);
            if (!el) { show(secs[0].id); return; }
            if (el.tagName === 'SECTION') { show(h); return; }
            var parent = el.closest ? el.closest('section') : null;
            if (parent && parent.id) {
                show(parent.id);
                setTimeout(function () { try { el.scrollIntoView(); } catch (e) {} }, 60);
                return;
            }
            show(secs[0].id);
        }
        window.addEventListener('hashchange', route);
        route();
    } else {
        // no sections: hide empty subtoc
        var aside0 = document.getElementById('subToc');
        if (aside0) aside0.style.display = 'none';
    }

    // back button
    var back = document.getElementById('backBtn');
    if (back) back.addEventListener('click', function () {
        if (window.history.length > 1) window.history.back();
        else window.location.href = '/';
    });
    // These pages carry no rail, so the rail's Language row is not here to
    // open the picker. One row of their own keeps the language reachable.
    if (back) {
        var langBtn = document.createElement('button');
        langBtn.type = 'button';
        langBtn.id = 'docLangBtn';
        langBtn.innerHTML = '<span data-i18n="common.language">Language</span>';
        langBtn.addEventListener('click', function () {
            if (window.CudicI18n && CudicI18n.picker) CudicI18n.picker();
        });
        back.parentNode.insertBefore(langBtn, back);
    }

    // custom scrollbar
    if (window.matchMedia('(pointer:fine)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.documentElement.classList.add('cuscroll');
        var track = document.createElement('div');
        track.id = 'cudicScroll';
        var thumb = document.createElement('div');
        thumb.id = 'cudicThumb';
        track.appendChild(thumb);
        document.body.appendChild(track);
        function dims() {
            var doc = document.documentElement;
            var max = doc.scrollHeight - window.innerHeight;
            var th = max > 0 ? Math.max(48, window.innerHeight * window.innerHeight / doc.scrollHeight) : 0;
            th = Math.min(th, window.innerHeight - 8);
            return { max: max, th: th, avail: window.innerHeight - th };
        }
        function sync() {
            var d = dims();
            if (d.max <= 0) { track.style.display = 'none'; return; }
            track.style.display = '';
            thumb.style.height = d.th + 'px';
            thumb.style.top = (window.scrollY / d.max) * d.avail + 'px';
        }
        var drag = null;
        thumb.addEventListener('pointerdown', function (e) {
            if (dims().max <= 0) return;
            drag = { y0: e.clientY, t0: thumb.getBoundingClientRect().top };
            thumb.setPointerCapture(e.pointerId);
            track.classList.add('drag');
            e.preventDefault();
        });
        thumb.addEventListener('pointermove', function (e) {
            if (!drag) return;
            var d = dims(), top = Math.max(0, Math.min(d.avail, drag.t0 + e.clientY - drag.y0));
            window.scrollTo({ top: (top / d.avail) * d.max, behavior: 'instant' });
        });
        ['pointerup', 'pointercancel'].forEach(function (t) {
            thumb.addEventListener(t, function () { drag = null; track.classList.remove('drag'); });
        });
        track.addEventListener('pointerdown', function (e) {
            if (e.target !== track) return;
            var d = dims();
            window.scrollTo({ top: Math.max(0, Math.min(e.clientY, d.avail)) / d.avail * d.max });
        });
        addEventListener('scroll', sync, { passive: true });
        addEventListener('resize', sync);
        sync();
    }
})();

/* Mobile hamburger drawer for the docs sidebar */
(function () {
    var side = document.querySelector('.docside');
    var nav = document.getElementById('docNav');
    if (!side || !nav) return;
    if (window.matchMedia('(min-width:961px)').matches) return;
    // close button lives INSIDE the drawer so it slides with it
    var closeBtn = document.createElement('button');
    closeBtn.className = 'docclose';
    closeBtn.setAttribute('aria-label', 'Close navigation');
    closeBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" style="display:block"><path d="m6 6 12 12M18 6 6 18"/></svg>';
    side.insertBefore(closeBtn, side.firstChild);
    // fixed burger shown only when drawer is closed
    var burger = document.createElement('button');
    burger.className = 'docburger';
    burger.setAttribute('aria-label', 'Open navigation');
    burger.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" style="display:block"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    var backdrop = document.createElement('div');
    backdrop.className = 'docbackdrop';
    document.body.appendChild(burger);
    document.body.appendChild(backdrop);
    function open() { side.classList.add('open'); backdrop.classList.add('open'); burger.style.display = 'none'; }
    function close() { side.classList.remove('open'); backdrop.classList.remove('open'); burger.style.display = ''; }
    burger.addEventListener('click', function (e) { e.stopPropagation(); open(); });
    closeBtn.addEventListener('click', function (e) { e.stopPropagation(); close(); });
    backdrop.addEventListener('click', close);
    nav.addEventListener('click', function (e) { if (e.target && e.target.tagName === 'A') close(); });
})();
