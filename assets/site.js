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
  brand.appendChild(lg.node);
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
    var g = el('div', { class: 'grid', role: 'list', style: m.gridVars });
    for (var i = 0; i < m.count; i++) {
      var p = byId[(grid.cells || [])[i]];
      var cell = el('div', { class: 'cell', role: 'listitem', style: m.cellVars[i] });
      if (p) {
        var link = el('a', { class: 'cell__link', href: href('project', p.slug), 'aria-label': p.title || 'Untitled project' }, [
          PF.cover(p, { eager: i < 12 }),
          el('span', { class: 'veil', 'aria-hidden': 'true', text: p.title || 'Untitled project' })
        ]);
        cell.appendChild(link);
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

  function renderLarge() {
    document.title = siteTitle;
    var list = orderedProjects();
    var sec = el('section', { class: 'large', 'aria-label': 'Work' });
    if (!list.length) sec.appendChild(el('p', { class: 'notice', text: 'No projects yet' }));
    list.forEach(function (p, i) {
      var cap = el('span', { class: 'card__caption' }, [
        el('span', { class: 'card__name', text: p.title || 'Untitled project' }),
        p.tools ? el('span', { class: 'card__tools', text: p.tools }) : null
      ]);
      if (i) sec.appendChild(PF.hairline(look));
      sec.appendChild(el('a', { class: 'card', href: href('project', p.slug) }, [PF.largeMedia(p), cap]));
    });
    main.appendChild(sec);
  }

  function renderProject(p) {
    document.title = (p.title || 'Project') + ' — ' + siteTitle;
    var head = el('header', { class: 'project__head' }, [
      el('h1', { class: 'project__title', text: p.title || 'Untitled project' }),
      p.description ? el('p', { class: 'project__desc', text: p.description }) : null
    ]);
    var blocks = el('div', { class: 'blocks' });
    (p.blocks || []).forEach(function (b, i) { blocks.appendChild(PF.block(b, { eagerFirst: i === 0 })); });
    var art = el('article', { class: 'project' }, [head, blocks]);
    main.appendChild(art);
    PF.activateMedia(art);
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

  if (!history.state) history.replaceState({}, '');
  render();
  var y0 = history.state && history.state.scroll;
  if (y0) window.scrollTo(0, y0);
})();
