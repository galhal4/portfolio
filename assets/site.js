/* Gal Halfon — public website */
(function () {
  'use strict';
  // The public address always uses the secure https:// version.
  if (location.protocol === 'http:' && /(^|\.)galhalfondesign\.com$/.test(location.hostname)) { location.replace('https://' + location.host + location.pathname + location.search + location.hash); return; }
  var PF = window.PF;
  var el = PF.el;
  var data = {};
  try { data = JSON.parse(document.getElementById('site-data').textContent); } catch (e) { data = {}; }
  var S = data.settings || {};
  var projects = data.projects || [];
  var grid = data.grid || { cols: 6, rows: 0, cells: [] };
  var byId = {}, bySlug = {};
  projects.forEach(function (p) { byId[p.id] = p; bySlug[p.slug] = p; });
  var base = data.preview ? '/preview' : '';
  var main = document.getElementById('main');
  var root = document.documentElement;
  var touch = window.matchMedia('(hover: none)').matches;
  var siteTitle = S.siteTitle || 'Portfolio';

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  root.style.setProperty('--cell-ratio', PF.ratioOf(S.gridAspect));
  var look = PF.applyLook(root, S);
  PF.applyType(root, S);

  /* ---------------------------------------------------------- chrome */
  var brand = document.querySelector('.brand');
  var lg = PF.logo(S);
  var TH = window.PFTheme ? PFTheme.conf(S) : { enabled: false, dark: {}, darkOwn: {} };
  // Dark mode logo: its own file (Appearance), or the same file in the Dark mode colour when the logo is
  // transparent (a colour is already used for it in Light mode). Otherwise the logo stays exactly as it is.
  var darkLogo = null;
  if (TH.enabled) {
    var dOwnFile = PF.safeSrc(TH.dark.logo && TH.dark.logo.src);
    var dColor = PF.hexOk(TH.dark.logoColor);
    if (dOwnFile || (dColor && PF.hexOk((S.logoLayout || {}).color))) {
      var dS = {}; for (var k in S) dS[k] = S[k];
      if (dOwnFile) { dS.logo = TH.dark.logo; dS.logoWidth = S.logoWidth; }
      dS.logoLayout = {}; for (var k2 in (S.logoLayout || {})) dS.logoLayout[k2] = S.logoLayout[k2];
      dS.logoLayout.color = dColor || null;
      darkLogo = PF.logo(dS).node;
    }
  }
  if (darkLogo) {
    brand.appendChild(el('span', { class: 'brand__v brand__light' }, [lg.node]));
    brand.appendChild(el('span', { class: 'brand__v brand__dark' }, [darkLogo]));
  } else brand.appendChild(lg.node);
  brand.setAttribute('aria-label', siteTitle + ' — Work');
  var logoStyle = document.createElement('style');
  logoStyle.textContent = PF.logoCss(S);
  document.head.appendChild(logoStyle);

  document.querySelectorAll('[data-link]').forEach(function (a) { a.setAttribute('href', href(a.getAttribute('data-mode') || 'small')); });
  document.querySelector('.back').setAttribute('href', href('small'));
  if (base) document.body.appendChild(el('div', { class: 'preview-flag', text: 'Preview — not published' }));

  /* ---------------------------------------------------------- routing */
  function route() {
    var p = location.pathname;
    if (base && p.indexOf(base) === 0) p = p.slice(base.length);
    p = p.replace(/\/+$/, '');
    if (p === '' || p === '/') return { view: 'small' };
    if (p === '/large') return { view: 'large' };
    var m = p.match(/^\/project\/([a-z0-9-]+)$/);
    if (m) return { view: 'project', slug: m[1] };
    return { view: 'missing' };
  }

  function href(view, slug) {
    if (view === 'project') return base + '/project/' + slug;
    if (view === 'large') return base + '/large';
    return base || '/';
  }

  function saveScroll() {
    var st = history.state || {};
    st.scroll = window.scrollY;
    history.replaceState(st, '');
  }

  function go(url, extra) {
    if (url === location.pathname) return;
    saveScroll();
    var r = route();
    var st = extra || {};
    if (r.view === 'small' || r.view === 'large') st.fromWork = r.view;
    history.pushState(st, '', url);
    render();
    window.scrollTo(0, 0);
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest('a');
    if (!a || a.target || a.hasAttribute('download')) return;
    if (a.hasAttribute('data-back')) {
      e.preventDefault();
      var st = history.state || {};
      if (st.fromWork) history.back();
      else go(href(sessionStorage.getItem('pf-mode') || 'small'));
      return;
    }
    var url = a.getAttribute('href');
    if (!url || url.charAt(0) !== '/' || url.indexOf('/media/') === 0) return;
    e.preventDefault();
    closeContact(true);
    go(url);
  });

  window.addEventListener('popstate', function () {
    render();
    var y = (history.state && history.state.scroll) || 0;
    window.scrollTo(0, y);
    requestAnimationFrame(function () { window.scrollTo(0, y); });
  });

  /* ---------------------------------------------------------- views */
  function setModes(view) {
    document.querySelectorAll('.modes a').forEach(function (a) {
      var on = a.getAttribute('data-mode') === (view === 'project' ? sessionStorage.getItem('pf-mode') || 'small' : view);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }

  // Phones: only the views chosen in the editor (Settings → Mobile). The address stays the same.
  var phone = window.matchMedia('(max-width: 760px)');
  var MOB = PF.mobile(S);
  function onPhone(view) {
    if (!phone.matches) return view;
    if (MOB.views === 'large' && view === 'small') return 'large';
    if (MOB.views === 'small' && view === 'large') return 'small';
    return view;
  }
  var lastPhone = phone.matches;
  window.addEventListener('resize', function () { if (phone.matches !== lastPhone) { lastPhone = phone.matches; if (MOB.views !== 'both') render(); } });

  function render() {
    var r = route();
    if (r.view === 'small' || r.view === 'large') r.view = onPhone(r.view);
    main.innerHTML = '';
    document.body.className = r.view + '-view' + (contactOpen ? ' contact-open' : '');
    document.querySelector('.back').hidden = r.view !== 'project';
    if (r.view === 'small' || r.view === 'large') sessionStorage.setItem('pf-mode', r.view);
    setModes(r.view);
    if (r.view === 'small') renderSmall();
    else if (r.view === 'large') renderLarge();
    else if (r.view === 'project' && bySlug[r.slug]) renderProject(bySlug[r.slug]);
    else renderMissing();
  }

  function renderSmall() {
    document.title = siteTitle;
    var m = PF.gridModel(grid);
    var g = el('div', { class: 'grid' + (fieldOn('category', 'small') === 'under' ? ' grid--cap' : ''), role: 'list', style: m.gridVars });
    for (var i = 0; i < m.count; i++) {
      var p = byId[(grid.cells || [])[i]];
      var cell = el('div', { class: 'cell', role: 'listitem', style: m.cellVars[i] });
      if (p) {
        var cat = field(p, 'category'), how = cat ? fieldOn('category', 'small') : 'off';
        var veil = el('span', { class: 'veil', 'aria-hidden': 'true' }, how === 'hover'
          ? [el('span', { class: 'veil__in' }, [el('span', { class: 'veil__name', text: p.title || 'Untitled project' }), el('span', { class: 'veil__cat', text: cat })])]
          : [p.title || 'Untitled project']);
        var link = el('a', { class: 'cell__link', href: href('project', p.slug), 'aria-label': (p.title || 'Untitled project') + (cat && how !== 'off' ? ' — ' + cat : '') }, [
          PF.cover(p, { eager: i < 12 }),
          veil
        ]);
        cell.appendChild(link);
        if (how === 'under') cell.appendChild(el('span', { class: 'cell__cat', 'aria-hidden': 'true', text: cat }));
      } else {
        cell.setAttribute('aria-hidden', 'true');
      }
      g.appendChild(cell);
    }
    main.appendChild(el('section', { class: 'small', 'aria-label': 'Work' }, [g]));
    PF.gridLines(g);
  }

  // Touch screens: first tap reveals the project name, second tap opens it.
  if (touch) {
    document.addEventListener('click', function (e) {
      var a = e.target.closest('.cell__link');
      document.querySelectorAll('.cell__link.is-revealed').forEach(function (x) { if (x !== a) x.classList.remove('is-revealed'); });
      if (a && !a.classList.contains('is-revealed')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        a.classList.add('is-revealed');
      }
    }, true);
  }

  function orderedProjects() {
    return projects.slice();
  }
  // A project's category (and the other information fields), as chosen in Settings → Project information.
  function fieldOn(key, where) { return PF.fieldOn(S, key, where); }
  function field(p, key) { return PF.fieldText(p, key); }

  function renderLarge() {
    document.title = siteTitle;
    var list = orderedProjects();
    var sec = el('section', { class: 'large', 'aria-label': 'Work' });
    if (!list.length) sec.appendChild(el('p', { class: 'notice', text: 'No projects yet' }));
    list.forEach(function (p, i) {
      var cat = fieldOn('category', 'large') ? field(p, 'category') : '';
      var year = fieldOn('year', 'large') ? field(p, 'year') : '';
      var cap = el('span', { class: 'card__caption' }, [
        el('span', { class: 'card__name', text: p.title || 'Untitled project' }),
        cat ? el('span', { class: 'card__cat', text: cat }) : null,
        p.tools && fieldOn('tools', 'large') ? el('span', { class: 'card__tools', text: p.tools }) : null,
        year ? el('span', { class: 'card__tools card__year', text: year }) : null
      ]);
      if (i) sec.appendChild(PF.hairline(look));
      sec.appendChild(el('a', { class: 'card', href: href('project', p.slug) }, [PF.largeMedia(p), cap]));
    });
    main.appendChild(sec);
  }

  function renderProject(p) {
    document.title = (p.title || 'Project') + ' — ' + siteTitle;
    var head = PF.projectHead(p, S, false);
    var blocks = el('div', { class: 'blocks' });
    (p.blocks || []).forEach(function (b, i) { blocks.appendChild(PF.block(b, { eagerFirst: i === 0 })); });
    var art = el('article', { class: 'project' }, [head, blocks, projectNav(p)]);
    main.appendChild(art);
    PF.activateMedia(art);
  }

  // End of a project page: Next Work (in the order of Large order; published projects only) and Back to Work.
  // settings.pnav = { show, back, next, cover, coverW, align: 'split' | 'center' | 'right', above }
  function projectNav(p) {
    var N = S.pnav || {};
    if (N.show === false) return null;
    var list = orderedProjects(), i = list.indexOf(p), next = i >= 0 && i < list.length - 1 ? list[i + 1] : null;
    var kids = [];
    if (N.back !== false || !next) kids.push(el('a', { class: 'pnav__link pnav__back', href: href(sessionStorage.getItem('pf-mode') || 'small'), 'data-back': '' }, ['Back to Work']));
    if (next && N.next !== false) {
      var c = next.cover, src = c && (PF.safeSrc(c.thumb) || PF.safeSrc(c.src));
      kids.push(el('a', { class: 'pnav__link pnav__next', href: href('project', next.slug) }, [
        N.cover && src ? el('img', { class: 'pnav__img', src: src, alt: '', loading: 'lazy', decoding: 'async', style: 'width:' + Math.max(24, Math.min(600, PF.num(N.coverW, 120))) + 'px' }) : null,
        el('span', { class: 'pnav__label', text: 'Next Work' }),
        el('span', { class: 'pnav__name', text: next.title || 'Untitled project' })
      ]));
    }
    var align = { center: 'center', right: 'right' }[N.align] || 'split';
    return el('nav', { class: 'pnav pnav--' + align, 'aria-label': 'More work', style: isFinite(parseFloat(N.above)) ? '--pnav-above:' + Math.max(0, Math.min(800, PF.num(N.above, 160))) + 'px' : null }, kids);
  }

  // Light / Dark mode button, under CONTACT.
  var themeBtn = document.querySelector('.theme-toggle');
  if (themeBtn && window.PFTheme && TH.enabled) {
    var label = function () {
      var dark = PFTheme.current() === 'dark';
      themeBtn.textContent = dark ? 'Light mode' : 'Dark mode';
      themeBtn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    };
    themeBtn.hidden = false;
    label();
    themeBtn.addEventListener('click', function () {
      root.classList.add('theme-anim');
      PFTheme.set(PFTheme.current() === 'dark' ? 'light' : 'dark', true);
      label();
      clearTimeout(themeBtn._t);
      themeBtn._t = setTimeout(function () { root.classList.remove('theme-anim'); }, 450);
    });
  }

  function renderMissing() {
    document.title = siteTitle;
    main.appendChild(el('p', { class: 'notice' }, ['Page not found. ', el('a', { href: base || '/', text: 'Return to work' })]));
  }

  /* ---------------------------------------------------------- contact */
  var contact = document.getElementById('contact');
  var toggle = document.querySelector('.contact-toggle');
  var links = contact.querySelector('.contact__links');
  // CONTACT: introduction (if written) above the links, in one centred column.
  (function () {
    var inner = el('div', { class: 'contact__inner' });
    var intro = PF.introNodes((S.contact || {}).intro);
    if (intro.length) inner.appendChild(el('div', { class: 'contact__intro' }, intro));
    links.parentNode.insertBefore(inner, links);
    inner.appendChild(links);
  })();
  var contactOpen = false;

  (function fillContact() {
    var email = String(S.email || '').trim();
    var ig = String(S.instagram || '').trim();
    if (/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) links.appendChild(el('a', { class: 'contact__email', href: 'mailto:' + email, text: email }));
    else links.appendChild(el('span', { class: 'contact__empty contact__email', text: 'Email' }));
    var igUrl = null, igLabel = 'Instagram';
    if (ig) {
      var handle = ig.replace(/^@/, '');
      if (/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]+\/?$/.test(ig)) { igUrl = ig; igLabel = '@' + ig.replace(/\/$/, '').split('/').pop(); }
      else if (/^[A-Za-z0-9._]{1,30}$/.test(handle)) { igUrl = 'https://www.instagram.com/' + handle + '/'; igLabel = '@' + handle; }
    }
    if (igUrl) links.appendChild(el('a', { class: 'contact__ig', href: igUrl, text: igLabel, target: '_blank', rel: 'noopener noreferrer' }));
    else links.appendChild(el('span', { class: 'contact__empty contact__ig', text: 'Instagram' }));
  })();

  function openContact() {
    contactOpen = true;
    contact.hidden = false;
    document.body.classList.add('contact-open');
    toggle.textContent = 'Close';
    toggle.setAttribute('aria-expanded', 'true');
    var first = contact.querySelector('a');
    setTimeout(function () { (first || toggle).focus(); }, 30);
  }
  function closeContact(silent) {
    if (!contactOpen) return;
    contactOpen = false;
    contact.hidden = true;
    document.body.classList.remove('contact-open');
    toggle.textContent = 'Contact';
    toggle.setAttribute('aria-expanded', 'false');
    if (!silent) toggle.focus();
  }
  toggle.addEventListener('click', function () { if (contactOpen) closeContact(); else openContact(); });
  contact.addEventListener('click', function (e) { if (!e.target.closest('a')) closeContact(); });
  document.addEventListener('keydown', function (e) {
    if (!contactOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); closeContact(); }
    if (e.key === 'Tab') {
      var f = [toggle].concat([].slice.call(contact.querySelectorAll('a')));
      var i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });

  // Click to enlarge: images marked "Click to enlarge" in the editor open full screen.
  var zoomBox = null, zoomFrom = null;
  function closeZoom() {
    if (!zoomBox) return;
    var z = zoomBox; zoomBox = null;
    z.classList.remove('is-on');
    setTimeout(function () { z.remove(); }, 200);
    document.removeEventListener('keydown', zoomKey, true);
    if (zoomFrom) zoomFrom.focus && zoomFrom.focus({ preventScroll: true });
  }
  function zoomKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeZoom(); } }
  document.addEventListener('click', function (e) {
    var fig = e.target.closest && e.target.closest('[data-zoom]');
    if (!fig || zoomBox || e.target.closest('.vctl')) return;
    var img = fig.querySelector('img');
    if (!img) return;
    zoomFrom = fig;
    var big = document.createElement('img');
    big.src = img.currentSrc || img.src;
    big.alt = img.alt || '';
    var close = document.createElement('button');
    close.type = 'button'; close.className = 'zoom__close'; close.textContent = 'Close';
    zoomBox = document.createElement('div');
    zoomBox.className = 'zoom';
    zoomBox.setAttribute('role', 'dialog');
    zoomBox.setAttribute('aria-modal', 'true');
    zoomBox.appendChild(big); zoomBox.appendChild(close);
    zoomBox.addEventListener('click', closeZoom);
    document.body.appendChild(zoomBox);
    document.addEventListener('keydown', zoomKey, true);
    requestAnimationFrame(function () { zoomBox && zoomBox.classList.add('is-on'); close.focus({ preventScroll: true }); });
  });

  if (!history.state) history.replaceState({}, '');
  render();
  var y0 = history.state && history.state.scroll;
  if (y0) window.scrollTo(0, y0);
})();
