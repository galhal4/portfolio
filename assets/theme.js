/* Gal Halfon — Light / Dark mode.
   Loaded in the page head before anything is drawn, so a visitor who chose Dark mode never sees a white flash.
   settings.theme = {
     enabled,                 // false hides the Dark mode button and always shows Light
     start: 'light' | 'dark' | 'system',   // what a first-time visitor sees
     light: { heading, category, button, link, hover, active },   // Light extras (the rest is under Settings)
     dark:  { bg, text, heading, muted, category, button, link, hover, active, grid, gridOp, divider, veil, veilOp, logoColor, logo },
     toggle: { gap: { desktop, tablet, mobile } }   // extra space above the bottom edge, px
   }
   Light mode keeps the site's existing colours (Settings → Colours, Logo, Lines & covers); nothing is written
   for a value that is not set, so the light site stays exactly as it was. */
(function () {
  'use strict';
  var KEY = 'pf-theme';
  var DARK = {
    bg: '#080808', text: '#eeeae6', heading: '', muted: '#a39d98', category: '', button: '', link: '', hover: '', active: '',
    grid: '#51443e', gridOp: 1, divider: '', veil: '#080808', veilOp: null, logoColor: '#de7960'
  };
  var LIGHT_KEYS = ['heading', 'category', 'button', 'link', 'hover', 'active'];
  function hex(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : ''; }
  function num(v, d) { v = parseFloat(v); return isFinite(v) ? v : d; }
  function rgb(h) { h = hex(h) || '#000000'; return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(x[i] + (y[i] - x[i]) * t).toString(16)).slice(-2); }).join(''); }

  function conf(settings) {
    var t = (settings && settings.theme) || {};
    var d = {}, own = t.dark || {};
    for (var k in DARK) d[k] = DARK[k];
    for (var j in own) if (own[j] !== undefined && own[j] !== null && own[j] !== '') d[j] = own[j];
    return {
      enabled: t.enabled !== false,
      start: { dark: 'dark', system: 'system' }[t.start] || 'light',
      light: t.light || {}, dark: d, darkOwn: own,
      toggle: t.toggle || {}
    };
  }
  // Colour roles → the page. One rule set per mode; Dark wins over the site's inline colours.
  function roles(c, sel, imp) {
    var o = '', i = imp ? ' !important' : '';
    var v = function (name, val) { return val ? name + ':' + val + i + ';' : ''; };
    var vars = v('--c-head', hex(c.heading)) + v('--c-cat', hex(c.category)) + v('--c-btn', hex(c.button)) + v('--c-link', hex(c.link));
    if (vars) o += sel + '{' + vars + '}';
    if (hex(c.hover)) o += scope(sel, 'a:hover, .modes a:hover, .contact-toggle:hover, .theme-toggle:hover, .back:hover, .pnav a:hover, .card:hover .card__name') + '{color:' + hex(c.hover) + i + '}';
    if (hex(c.active)) o += scope(sel, '.modes a[aria-current="true"], a:active') + '{color:' + hex(c.active) + i + '}';
    if (hex(c.button)) o += scope(sel, '.contact-toggle, .theme-toggle') + '{mix-blend-mode:normal;color:' + hex(c.button) + i + '}';
    return o;
  }
  function scope(pre, list) { return list.split(',').map(function (s) { return pre + ' ' + s.trim(); }).join(', '); }
  function css(settings) {
    var c = conf(settings), out = '';
    out += roles(c.light, 'html:not([data-theme="dark"])', false);
    var d = c.dark, D = 'html[data-theme="dark"]', imp = ' !important';
    var bg = hex(d.bg) || DARK.bg, ink = hex(d.text) || DARK.text, muted = hex(d.muted) || DARK.muted;
    var veilOp = d.veilOp === null || d.veilOp === undefined || d.veilOp === '' ? null : Math.max(0, Math.min(0.5, num(d.veilOp, 0)));
    out += D + '{color-scheme:dark;--bg:' + bg + imp + ';--ink:' + ink + imp + ';--muted:' + muted + imp + ';--soft:' + muted + imp +
      ';--placeholder:' + mix(bg, ink, 0.06) + imp + ';--veil:' + rgba(bg, 0.94) + imp + ';--cell-veil:' + rgba(bg, 0.72) + imp +
      ';--line-color:' + (hex(d.grid) || DARK.grid) + imp + ';--line-op:' + Math.max(0, Math.min(1, num(d.gridOp, 1))) + imp +
      ';--veil-color:' + (hex(d.veil) || bg) + imp + (veilOp === null ? '' : ';--cover-veil:' + veilOp + imp) +
      (hex(d.divider) ? ';--div-color:' + hex(d.divider) + imp : '') + '}';
    out += roles(d, D, true);
    // The button's extra distance from the bottom edge, per screen.
    var g = (c.toggle && c.toggle.gap) || {};
    var gap = function (k) { return isFinite(parseFloat(g[k])) ? Math.max(0, Math.min(200, num(g[k], 0))) + 'px' : ''; };
    if (gap('desktop')) out += ':root{--theme-gap:' + gap('desktop') + '}';
    if (gap('tablet')) out += '@media (max-width: 1100px){:root{--theme-gap:' + gap('tablet') + '}}';
    if (gap('mobile')) out += '@media (max-width: 760px){:root{--theme-gap:' + gap('mobile') + '}}';
    return out;
  }
  function styleFor(doc) {
    var s = doc.getElementById('pf-theme-css');
    if (!s) { s = doc.createElement('style'); s.id = 'pf-theme-css'; (doc.head || doc.documentElement).appendChild(s); }
    return s;
  }
  function stored() { try { var v = localStorage.getItem(KEY); return v === 'dark' || v === 'light' ? v : ''; } catch (e) { return ''; } }
  function initial(settings) {
    var c = conf(settings);
    if (!c.enabled) return 'light';
    var s = stored();
    if (s) return s;
    if (c.start === 'system') return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    return c.start;
  }
  // mode: 'light' | 'dark'. remember: keep the choice for the next visit (only when the visitor chose it).
  function set(mode, remember, doc) {
    doc = doc || document;
    var root = doc.documentElement;
    if (mode === 'dark') root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    if (remember) { try { localStorage.setItem(KEY, mode); } catch (e) { /* private mode */ } }
    return mode;
  }
  function apply(settings, doc) {
    doc = doc || document;
    styleFor(doc).textContent = css(settings);
  }

  // On the website (not in the editor): set the mode before the page is drawn.
  var data = document.getElementById('site-data');
  if (data) {
    var settings = {};
    try { settings = (JSON.parse(data.textContent) || {}).settings || {}; } catch (e) { settings = {}; }
    apply(settings);
    set(initial(settings), false);
  }

  window.PFTheme = { DARK: DARK, LIGHT_KEYS: LIGHT_KEYS, conf: conf, css: css, apply: apply, set: set, initial: initial, stored: stored,
    current: function (doc) { return (doc || document).documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; } };
})();
