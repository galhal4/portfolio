/* Shared rendering for the public site and the editor canvas. */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else if (k === 'style') n.setAttribute('style', v);
        else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
      }
    }
    (children || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }

  function safeSrc(s) { return typeof s === 'string' && /^\/media\/[0-9a-f]{24}\.[a-z0-9]{2,4}$/.test(s) ? s : null; }

  function num(v, d) { v = parseFloat(v); return isFinite(v) ? v : d; }

  function srcset(m) {
    var src = safeSrc(m.src), thumb = safeSrc(m.thumb);
    if (src && thumb && m.tw && m.w && m.tw < m.w) return thumb + ' ' + m.tw + 'w, ' + src + ' ' + m.w + 'w';
    return null;
  }

  function ratioOf(str) {
    var p = String(str || '4/3').split('/');
    var a = num(p[0], 4), b = num(p[1], 3);
    return a > 0 && b > 0 ? a + ' / ' + b : '4 / 3';
  }

  /* --- cover inside a SMALL grid cell ------------------------------- */
  function cover(project, opts) {
    opts = opts || {};
    var c = project && project.cover;
    var box = el('div', { class: 'cover' });
    if (!c || !safeSrc(c.src)) {
      box.appendChild(el('span', { class: 'cover__empty', text: 'Cover image' }));
      return box;
    }
    var fx = num(c.fx, 50), fy = num(c.fy, 50), s = num(c.scale, 1);
    var img = el('img', {
      src: safeSrc(c.thumb) || safeSrc(c.src),
      srcset: srcset(c),
      sizes: '(max-width: 760px) 50vw, (max-width: 1100px) 34vw, ' + Math.round(17 * Math.max(1, s)) + 'vw',
      alt: opts.alt || '',
      loading: opts.eager ? 'eager' : 'lazy',
      decoding: 'async',
      draggable: 'false',
      style: 'object-fit:' + (c.fit === 'contain' ? 'contain' : 'cover') + ';object-position:' + fx + '% ' + fy + '%;' +
        'transform:scale(' + s + ');transform-origin:' + fx + '% ' + fy + '%'
    });
    img.addEventListener('load', function () { box.classList.add('cover--loaded'); });
    if (img.complete && img.naturalWidth) box.classList.add('cover--loaded');
    var rot = coverRot(c);
    if (rot) {
      // Rotated: the image sits on a turned plane whose sides are swapped to fill the cell.
      var side = rot % 180 !== 0;
      box.appendChild(el('div', {
        class: 'cover__plane',
        style: (side ? 'width:calc(100% / (var(--cell-ratio)));height:calc(100% * (var(--cell-ratio)));' : 'width:100%;height:100%;') +
          'transform:translate(-50%,-50%) rotate(' + rot + 'deg)'
      }, [img]));
    } else box.appendChild(img);
    return box;
  }

  /* --- project information ---------------------------------------------
     settings.fields = { category: { small: 'hover' | 'under' | 'off', large, page }, year: { page, large },
                         tools: { page, large }, materials: { page }, credits: { page }, labels }
     Empty fields are never shown. */
  var FIELDS = [
    { key: 'category', label: 'Category', where: { small: 'hover', large: true, page: true } },
    { key: 'year', label: 'Year', where: { large: false, page: true } },
    { key: 'tools', label: 'Software & tools', where: { large: true, page: false } },
    { key: 'materials', label: 'Materials & techniques', where: { page: true } },
    { key: 'credits', label: 'Credits', where: { page: true } }
  ];
  function fieldOn(settings, key, where) {
    var f = ((settings && settings.fields) || {})[key] || {}, d = null;
    for (var i = 0; i < FIELDS.length; i++) if (FIELDS[i].key === key) d = FIELDS[i].where;
    var v = f[where];
    if (v === undefined || v === null || v === '') v = d ? d[where] : false;
    if (where === 'small') return ['hover', 'under', 'off'].indexOf(v) >= 0 ? v : 'off';
    return v === true;
  }
  function fieldText(p, key) { return String((p && p[key]) || '').trim(); }
  // The information lines under a project page's description (year, tools, materials, credits).
  function projectMeta(p, settings) {
    var lab = !!((settings && settings.fields) || {}).labels, rows = [];
    FIELDS.forEach(function (f) {
      if (f.key === 'category' || !fieldOn(settings, f.key, 'page')) return;
      var t = fieldText(p, f.key);
      if (!t) return;
      rows.push(el('p', { class: 'project__info project__info--' + f.key }, [lab ? el('span', { class: 'project__label', text: f.label }) : null, t]));
    });
    return rows.length ? el('div', { class: 'project__meta' }, rows) : null;
  }
  function projectHead(p, settings, editing) {
    var cat = fieldOn(settings, 'category', 'page') ? fieldText(p, 'category') : '';
    return el('header', { class: 'project__head' }, [
      el('h1', { class: 'project__title', text: p.title || 'Untitled project' }),
      cat ? el('p', { class: 'project__cat', text: cat }) : null,
      p.description ? el('p', { class: 'project__desc', text: p.description })
        : editing ? el('p', { class: 'project__desc ph', text: 'Description — write it in the panel on the left.' }) : null,
      projectMeta(p, settings)
    ]);
  }

  /* --- LARGE card media --------------------------------------------- */
  function largeMedia(project) {
    var c = project.cover;
    if (!c || !safeSrc(c.src)) return el('div', { class: 'card__media card__media--empty', text: 'Cover image' });
    var rot = coverRot(c), side = rot % 180 !== 0;
    var w = c.w || 4, h = c.h || 3;
    var box = el('div', { class: 'card__media' + (rot ? ' card__media--rot' : ''), style: 'aspect-ratio:' + (side ? h + ' / ' + w : w + ' / ' + h) });
    var img = el('img', {
      src: safeSrc(c.src), srcset: srcset(c), sizes: '(max-width: 760px) 100vw, 70vw',
      width: c.w || null, height: c.h || null, alt: '', loading: 'lazy', decoding: 'async'
    });
    img.addEventListener('load', function () { box.classList.add('card__media--loaded'); });
    if (rot) {
      var a = h / w; // the rotated box's width / height
      box.appendChild(el('div', {
        class: 'cover__plane',
        style: (side ? 'width:' + (100 / a).toFixed(4) + '%;height:' + (100 * a).toFixed(4) + '%;' : 'width:100%;height:100%;') +
          'transform:translate(-50%,-50%) rotate(' + rot + 'deg)'
      }, [img]));
    } else box.appendChild(img);
    return box;
  }
  function coverRot(c) { return ((Math.round(num(c && c.rot, 0) / 90) * 90) % 360 + 360) % 360; }

  /* --- project page media item -------------------------------------- */
  function mediaItem(item, opts) {
    var wrap = mediaCore(item, opts || {});
    // Caption under the image, "click to enlarge", background colour and opacity (all optional).
    if (item.caption && item.kind !== 'text' && item.kind !== 'line') {
      var cap = el('figcaption', { class: 'item__cap', 'data-t': 'caption' });
      cap.appendChild(rich(item.caption));
      wrap.appendChild(cap);
    }
    if (item.zoom && (item.kind === 'image' || item.kind === 'gif') && safeSrc(item.src)) wrap.setAttribute('data-zoom', '');
    var bg = hexOk(item.bg);
    if (bg) wrap.style.setProperty('--ebg', bg);
    var op = num(item.op, 100);
    if (op < 100) wrap.style.setProperty('--eop', clampN(op, 0, 100) / 100);
    return wrap;
  }
  function mediaCore(item, opts) {
    var wrap = el('figure', { class: 'item', 'data-id': item.id });
    if (item.kind === 'text') {
      // A text box (heading, paragraph, caption…). Line breaks are kept; texts written in the
      // canvas may use **bold**, *italic*, __underline__ and [links](https://…).
      wrap.classList.add('item--text');
      var tst = textStyle(item.ts) + devSize(item);
      var tx = el('div', { class: 'item__text', 'data-role': item.role || null, style: tst.replace(/^;/, '') || null });
      if (item.fmt) tx.appendChild(rich(item.text || '')); else tx.textContent = item.text || '';
      wrap.appendChild(tx);
      return wrap;
    }
    if (item.kind === 'line') {
      // A thin dividing line, as long as the element is wide.
      wrap.classList.add('item--line');
      var lc = hexOk(item.color);
      wrap.appendChild(el('div', { class: 'item__line', style: '--lw:' + clampN(num(item.weight, 1), 0.5, 20) + 'px' + (lc ? ';--lc:' + lc : '') }));
      return wrap;
    }
    var ratio = (item.w || 4) + ' / ' + (item.h || 3);
    var src = safeSrc(item.src);
    if (item.kind === 'placeholder' || !src) {
      wrap.appendChild(el('div', { class: 'item__ph', style: 'aspect-ratio:' + ratio, text: 'Image placeholder' }));
      return wrap;
    }
    if (item.kind === 'video') {
      var autoplay = item.autoplay !== false && !reduceMotion && !opts.editing;
      var v = el('video', {
        src: src, muted: true, loop: item.loop !== false, playsinline: true, preload: 'metadata',
        controls: item.controls ? true : null, style: 'aspect-ratio:' + ratio, 'aria-label': item.alt || null
      });
      v.muted = true;
      if (autoplay) v.setAttribute('data-autoplay', '');
      if (item.sound === true && !opts.editing) v.setAttribute('data-sound', '');
      wrap.appendChild(framed(item) ? frameAround(item, v) : v);
      applyAdjust(item, wrap, v);
      if (!item.controls && !opts.editing) {
        // Small text controls in the site's own type: Play / Pause, Sound on / off, Full screen.
        var bar = el('div', { class: 'vctl' });
        if (item.playBtn !== false) {
          var btn = el('button', { class: 'motion', type: 'button', text: autoplay ? 'Pause' : 'Play' });
          btn.addEventListener('click', function (e) {
            e.preventDefault();
            if (v.paused) { playVideo(v); v.removeAttribute('data-user-paused'); }
            else { v.pause(); v.setAttribute('data-user-paused', ''); }
          });
          var syncPlay = function () { btn.textContent = v.paused ? 'Play' : 'Pause'; wrap.classList.toggle('is-paused', v.paused); };
          v.addEventListener('play', syncPlay); v.addEventListener('pause', syncPlay);
          bar.appendChild(btn);
        }
        if (item.soundBtn !== false) {
          var snd = el('button', { class: 'motion motion--sound', type: 'button', 'aria-pressed': 'false', text: 'Sound on' });
          snd.addEventListener('click', function (e) {
            e.preventDefault();
            // The visitor's choice wins over everything else (autoplay, scrolling, replaying).
            if (v.muted) { v.setAttribute('data-user-sound', 'on'); unmute(v); if (v.paused) playVideo(v); }
            else { v.setAttribute('data-user-sound', 'off'); v.muted = true; }
          });
          var syncSound = function () {
            snd.textContent = v.muted ? 'Sound on' : 'Sound off';
            snd.setAttribute('aria-pressed', v.muted ? 'false' : 'true');
            snd.setAttribute('aria-label', v.muted ? 'Turn sound on' : 'Turn sound off');
            bar.classList.toggle('needs-sound', v.muted && wantsSound(v));
          };
          v.addEventListener('volumechange', syncSound); syncSound();
          bar.appendChild(snd);
        }
        if (item.fullscreen === true) {
          var fs = el('button', { class: 'motion', type: 'button', text: 'Full screen' });
          fs.addEventListener('click', function (e) {
            e.preventDefault();
            var f = v.requestFullscreen || v.webkitRequestFullscreen || v.webkitEnterFullscreen;
            if (f) { var r = f.call(v); if (r && r.catch) r.catch(function () {}); }
          });
          bar.appendChild(fs);
        }
        if (!autoplay) wrap.classList.add('is-paused');
        if (bar.children.length) wrap.appendChild(bar);
      }
      return wrap;
    }
    var img = el('img', {
      src: src, srcset: item.kind === 'gif' ? null : srcset(item),
      sizes: item.kind === 'gif' ? null : 'min(100vw, ' + Math.max(20, Math.round(num(item.width, 66) * 0.8)) + 'vw)',
      width: item.w || null, height: item.h || null, alt: item.alt || '',
      loading: opts.eager ? 'eager' : 'lazy', decoding: 'async', draggable: 'false'
    });
    wrap.appendChild(framed(item) ? frameAround(item, img) : img);
    applyAdjust(item, wrap, img);
    if (item.kind === 'gif' && !opts.editing) gifControls(wrap, img);
    return wrap;
  }

  /* --- rich text -------------------------------------------------------
     A tiny, safe markup: **bold**, *italic*, __underline__, [label](https://…). No HTML is ever
     read from the data, so nothing in a text can run code. */
  var RICH = /(\*\*[\s\S]+?\*\*|__[\s\S]+?__|\*[^*\n]+?\*|\[[^\]\n]+\]\([^)\s]+\))/;
  function safeHref(u) {
    u = String(u || '').trim();
    return /^(https?:\/\/|mailto:|\/(?!\/))/i.test(u) ? u : null;
  }
  function rich(text) {
    var frag = document.createDocumentFragment();
    String(text || '').split(RICH).forEach(function (part, i) {
      if (!part) return;
      if (i % 2 === 0) { frag.appendChild(document.createTextNode(part)); return; }
      var n, inner;
      if (part.slice(0, 2) === '**') { n = el('strong'); inner = part.slice(2, -2); }
      else if (part.slice(0, 2) === '__') { n = el('u'); inner = part.slice(2, -2); }
      else if (part[0] === '*') { n = el('em'); inner = part.slice(1, -1); }
      else {
        var m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part), href = m && safeHref(m[2]);
        if (!href) { frag.appendChild(document.createTextNode(part)); return; }
        n = el('a', { href: href });
        if (/^https?:/i.test(href)) { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener'); }
        inner = m[1];
      }
      n.appendChild(rich(inner));
      frag.appendChild(n);
    });
    return frag;
  }
  // Style of one text element (all optional): ts = { family, size, wght, mono, track, lh, color, align }.
  function devSize(item) {
    var o = '';
    ['t', 'm'].forEach(function (d) { if (item[d] && isFinite(parseFloat(item[d].size))) o += ';--tsz' + d + ':' + clampN(num(item[d].size, 11), 4, 200) + 'px'; });
    return o;
  }
  function textStyle(ts) {
    if (!ts) return '';
    var o = [];
    if (ts.family) o.push('font-family:' + famCss(ts.family));
    if (isFinite(parseFloat(ts.size))) o.push('font-size:' + clampN(num(ts.size, 11), 4, 200) + 'px');
    var w = isFinite(parseFloat(ts.wght)), m = isFinite(parseFloat(ts.mono));
    if (w) o.push('font-weight:' + clampN(num(ts.wght, 200), 100, 900));
    if (w || m) o.push('font-variation-settings:"MONO" ' + clampN(num(ts.mono, 100), 0, 100) + ', "wght" ' + clampN(num(ts.wght, 200), 100, 900));
    if (isFinite(parseFloat(ts.track))) o.push('letter-spacing:' + clampN(num(ts.track, 0), -0.2, 1) + 'em');
    if (isFinite(parseFloat(ts.lh))) o.push('line-height:' + clampN(num(ts.lh, 1.5), 0.6, 4));
    var c = hexOk(ts.color);
    if (c) o.push('color:' + c);
    if (/^(left|center|right|justify)$/.test(ts.align || '')) o.push('text-align:' + ts.align);
    return o.join(';');
  }

  /* --- groups: free layout ---------------------------------------------
     A group is one band of the page. Its elements are placed freely inside it: left (ex), top (ey)
     and width, in % of the group's frame, so the layout scales with the screen and never scrolls
     sideways. Groups made in the canvas use the whole column as their frame (fs 100, fg 0, fx 0);
     rows converted from the earlier editor keep their own frame (width fs % + fg px, placed at fx)
     and gaps (gk gaps of `gap` px before an element), so they look exactly as before.
     Elements of kind "set" hold other elements stacked under one another (a sub-group).
     Phones: the group becomes one column; each element is mw % wide, placed at mxf (0 left … 1 right). */
  function gW(b) { return Math.max(1, num(b.fs, 100)); }
  function gPct(b, p) {
    var S = gW(b), G = Math.max(0, num(b.fg, 0));
    return G ? 'calc((100% - ' + G + 'px) * ' + (p / S).toFixed(5) + ')' : (p * 100 / S).toFixed(4) + '%';
  }
  function gMobile(b, e) {
    var multi = groupMulti(b);
    var w = num(e.width, 50) * 100 / gW(b);
    var mw = isFinite(parseFloat(e.mw)) ? num(e.mw, 100) : Math.min(100, w * (multi ? 2 : 1.5));
    var mx = isFinite(parseFloat(e.mxf)) ? num(e.mxf, 0.5) : (100 - w > 0.5 ? clampN(num(e.ex, 0) * 100 / gW(b) / (100 - w), 0, 1) : 0.5);
    return ';--mw:' + clampN(mw, 1, 100).toFixed(3) + '%;--mxf:' + clampN(mx, 0, 1).toFixed(4);
  }
  function groupMulti(b) { return (b.items || []).length > 1 || (b.items || []).some(function (e) { return e.kind === 'set'; }); }
  function groupElVars(b, e) {
    var gap = Math.max(0, num(b.gap, 16)), gk = Math.max(0, num(e.gk, 0));
    var ex = num(e.ex, 0), ey = num(e.ey, 0);
    var x = gPct(b, ex);
    if (gk) x = 'calc(' + x + ' + ' + (gk * gap) + 'px)';
    return '--ew:' + gPct(b, Math.max(0.5, num(e.width, 50))) + (ex || gk ? ';--ex:' + x : '') + (ey ? ';--ey:' + gPct(b, ey) : '') +
      (/^(start|center|end)$/.test(e.align || '') ? ';align-self:' + e.align : '') + gMobile(b, e) + devPlace(b, e, 't') + devPlace(b, e, 'm');
  }
  // A band with its own Tablet or Mobile layout (b.t.custom / b.m.custom): each element's place on
  // that screen (e.t / e.m: width, ex, ey in % of the column). Missing values follow the desktop.
  function devPlace(b, e, d) {
    if (!(b[d] && b[d].custom)) return '';
    var p = e[d] || {}, k = d === 't' ? '--te' : '--me';
    var w = p.width != null ? num(p.width, 50).toFixed(4) + '%' : gPct(b, Math.max(0.5, num(e.width, 50)));
    var x = p.ex != null ? num(p.ex, 0).toFixed(4) + '%' : gPct(b, num(e.ex, 0));
    var y = p.ey != null ? num(p.ey, 0).toFixed(4) + '%' : gPct(b, num(e.ey, 0));
    return ';' + k + 'w:' + w + ';' + k + 'x:' + x + ';' + k + 'y:' + y;
  }
  function offClass(o) {
    return (o || []).filter(function (d) { return /^[dtm]$/.test(d); }).map(function (d) { return ' off-' + d; }).join('');
  }
  function devBand(b) {
    var o = '';
    ['t', 'm'].forEach(function (d) {
      var v = b[d] || {};
      if (isFinite(parseFloat(v.spaceTop))) o += ';--st' + d + ':' + Math.max(0, num(v.spaceTop, 0)) + 'px';
      if (isFinite(parseFloat(v.spaceBottom))) o += ';--sb' + d + ':' + Math.max(0, num(v.spaceBottom, 0)) + 'px';
      if (isFinite(parseFloat(v.gap))) o += ';--g' + d + ':' + Math.max(0, num(v.gap, 0)) + 'px';
    });
    return o;
  }
  function groupNode(b, opts) {
    var S = gW(b), G = Math.max(0, num(b.fg, 0)), gap = Math.max(0, num(b.gap, 16));
    var multi = groupMulti(b);
    var valign = { start: 'flex-start', center: 'center', end: 'flex-end' }[b.valign] || 'flex-start';
    var frame = el('div', { class: 'grp__f' });
    if (S !== 100 || G || num(b.fx, 0)) {
      var fw = 'calc(' + S + '% + ' + G + 'px)';
      frame.setAttribute('style', '--fw:' + fw + ';--fl:calc((100% - min(100%, ' + fw + ')) * ' + clampN(num(b.fx, 0), 0, 1) + ')');
    }
    var first = true;
    (b.items || []).forEach(function (e) {
      var n;
      if (e.kind === 'set') {
        // A sub-group: stacked (converted rows) or free (made in the canvas: parts placed inside it).
        n = el('div', { class: 'set' + (e.free ? ' set--free' : ''), 'data-id': e.id });
        var sw = Math.max(0.5, num(e.width, 50));
        (e.items || []).forEach(function (c, k) {
          var m = mediaItem(c, { editing: opts.editing, eager: opts.eagerFirst && first });
          first = false;
          var cy = num(c.ey, 0), cx = num(c.ex, 0);
          var pos = e.free ? (cx ? ';--sx:' + (cx / sw * 100).toFixed(4) + '%' : '') + (cy ? ';--smt:' + (cy / sw * 100).toFixed(4) + '%' : '') : (k && cy ? ';--smt:' + (cy / sw * 100).toFixed(4) + '%' : '');
          m.setAttribute('style', '--sw:' + (Math.max(0.5, num(c.width, 50)) / sw * 100).toFixed(4) + '%' + pos +
            gMobile(b, { width: sw, ex: e.ex, mw: c.mw != null ? c.mw : e.mw, mxf: c.mxf != null ? c.mxf : e.mxf }) + inlineDeco(m));
          n.appendChild(m);
        });
      } else {
        n = mediaItem(e, { editing: opts.editing, eager: opts.eagerFirst && first });
        first = false;
      }
      n.setAttribute('style', groupElVars(b, e) + inlineDeco(n));
      if (e.off && e.off.length) n.className += offClass(e.off);
      frame.appendChild(n);
    });
    return el('div', {
      class: 'grp' + (multi ? ' grp--multi' : '') + (b.bleed ? ' grp--bleed' : '') + (b.t && b.t.custom ? ' grp--tc' : '') + (b.m && b.m.custom ? ' grp--mc' : '') + offClass(b.off),
      style: '--st:' + num(b.spaceTop, 0) + 'px;--sb:' + num(b.spaceBottom, 0) + 'px;--g:' + gap + 'px;--sgap:' + gap + 'px;--valign:' + valign +
        ';--malign:' + (multi ? valign : 'flex-start') + devBand(b)
    }, [frame]);
  }
  // Keeps the background / opacity variables a media element set on itself when its style is replaced.
  function inlineDeco(n) {
    var o = '';
    ['--ebg', '--eop'].forEach(function (k) { var v = n.style.getPropertyValue(k); if (v) o += ';' + k + ':' + v; });
    return o;
  }

  /* Converts a row of the earlier editor into a group that looks exactly the same
     (same widths, gaps, positions and stacks, on every screen size). */
  function rowToGroup(b) {
    var units = rowUnits(b), n = Math.max(1, units.length), gap = Math.max(0, num(b.gap, 16));
    var multi = (b.items || []).length > 1;
    var S = units.reduce(function (a, u) { return a + u.width + (n > 1 ? u.mx : 0); }, 0) || 50;
    var x = num(b.x, 50) / 100;
    var g = {
      id: b.id, type: 'group', fs: +S.toFixed(4), fg: gap * (n - 1), fx: b.free && n > 1 ? 0 : x, gap: gap,
      valign: b.valign || 'start', spaceTop: num(b.spaceTop, 0), spaceBottom: num(b.spaceBottom, 0), items: []
    };
    var L = 0;
    units.forEach(function (u, j) {
      var mx = n > 1 ? u.mx : 0;
      L += mx;
      var strip = function (it) { var c = JSON.parse(JSON.stringify(it)); delete c.mx; delete c.my; delete c.under; return c; };
      var e;
      if (u.items.length > 1) {
        e = { id: 'set' + u.items[0].id, kind: 'set', width: u.width, items: u.items.map(function (it, k) {
          var c = strip(it);
          var my = Math.max(0, num(it.my, 0));
          if (k && my) c.ey = my;
          return c;
        }) };
      } else e = strip(u.items[0]);
      e.width = j === 0 && u.items.length === 1 ? Math.max(1, num(u.items[0].width, 50)) : e.width;
      e.ex = +L.toFixed(4);
      if (j) e.gk = j;
      var my0 = multi ? Math.max(0, num(u.items[0].my, 0)) : 0;
      if (my0) e.ey = my0;
      e.mw = +Math.min(100, (multi ? 2 : 1.5) * (multi ? u.width : S)).toFixed(4);
      e.mxf = x;
      if (!e.ex) delete e.ex;
      g.items.push(e);
      L += u.width;
    });
    return g;
  }

  /* --- crop & rotation ------------------------------------------------
     item.rot: 0 | 90 | 180 | 270 (clockwise)
     item.crop: { ar: frame width / height, fx, fy: focus 0–100, z: zoom ≥ 1 } */
  function framed(item) {
    return !!(item.crop || (num(item.rot, 0) % 360) || (item.t && item.t.crop) || (item.m && item.m.crop));
  }
  function frameInfo(item) {
    var rot = ((Math.round(num(item.rot, 0) / 90) * 90) % 360 + 360) % 360;
    var w = item.w || 4, h = item.h || 3;
    var na = rot % 180 ? h / w : w / h;
    var c = item.crop || null;
    var fa = c && num(c.ar, 0) > 0 ? num(c.ar, na) : na;
    return { rot: rot, na: na, fa: fa, fx: c ? num(c.fx, 50) : 50, fy: c ? num(c.fy, 50) : 50, z: c ? Math.max(1, num(c.z, 1)) : 1 };
  }
  // Tablet / mobile crops (item.t.crop, item.m.crop): variables the stylesheet switches to on those screens.
  function devCrop(item) {
    var o = '';
    ['t', 'm'].forEach(function (d) {
      var c = item[d] && item[d].crop;
      if (!c) return;
      var f = frameInfo({ w: item.w, h: item.h, rot: item.rot, crop: c });
      o += ';--fa' + d + ':' + f.fa.toFixed(5) + ';--fp' + d + ':' + f.fx + '% ' + f.fy + '%;--fz' + d + ':' + f.z;
    });
    return o;
  }
  function frameStyles(item) {
    var f = frameInfo(item);
    var side = f.rot % 180 !== 0;
    return {
      info: f,
      frame: 'aspect-ratio:' + f.fa.toFixed(5) + devCrop(item),
      plane: (side ? 'width:' + (100 / f.fa).toFixed(4) + '%;height:' + (f.fa * 100).toFixed(4) + '%;' : 'width:100%;height:100%;') +
        'transform:translate(-50%,-50%) rotate(' + f.rot + 'deg)',
      media: 'object-fit:cover;object-position:' + f.fx + '% ' + f.fy + '%;transform:scale(' + f.z + ');transform-origin:' + f.fx + '% ' + f.fy + '%' + adjustCss(item)
    };
  }
  /* --- light adjustments ----------------------------------------------
     item.adj: { brilliance, shadows, contrast }, each -100…100, 0 = unchanged.
     Applied as an SVG tone curve, so the original file is never changed. */
  function hasAdjust(item) {
    var a = item.adj;
    return !!(a && (num(a.brilliance, 0) || num(a.shadows, 0) || num(a.contrast, 0)));
  }
  function adjustId(item) { return 'adj-' + String(item.id || '').replace(/[^a-z0-9]/gi, ''); }
  function adjustCss(item) { return hasAdjust(item) ? ';filter:url(#' + adjustId(item) + ')' : ''; }
  function toneCurve(a) {
    var br = clampN(num(a.brilliance, 0), -100, 100) / 100;
    var sh = clampN(num(a.shadows, 0), -100, 100) / 100;
    var ct = clampN(num(a.contrast, 0), -100, 100) / 100;
    var out = [];
    for (var i = 0; i <= 32; i++) {
      var x = i / 32;
      var y = Math.pow(x, Math.pow(2, -br * 0.8));                 // brilliance: opens mid-tones, keeps black and white
      var t = Math.min(1, x / 0.6), lowW = 1 - t * t * (3 - 2 * t); // weight that fades out above the shadows
      y += sh * 0.22 * lowW * (sh > 0 ? 1 : y * 2);                   // shadows: lift or deepen the dark tones
      y = (y - 0.5) * (ct >= 0 ? 1 + ct : 1 + ct * 0.7) + 0.5;     // contrast around mid-grey
      out.push(clampN(y, 0, 1).toFixed(4));
    }
    return out.join(' ');
  }
  function clampN(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function adjustSvg(item) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'adj'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
    var f = document.createElementNS(ns, 'filter');
    f.setAttribute('id', adjustId(item)); f.setAttribute('color-interpolation-filters', 'sRGB');
    var ct = document.createElementNS(ns, 'feComponentTransfer');
    var table = toneCurve(item.adj);
    ['R', 'G', 'B'].forEach(function (c) {
      var fn = document.createElementNS(ns, 'feFunc' + c);
      fn.setAttribute('type', 'table'); fn.setAttribute('tableValues', table);
      ct.appendChild(fn);
    });
    f.appendChild(ct); svg.appendChild(f);
    return svg;
  }
  // Adds (or refreshes) the image's tone-curve filter.
  function applyAdjust(item, wrap, media) {
    var old = wrap.querySelector('svg.adj');
    if (old) old.parentNode.removeChild(old);
    if (!hasAdjust(item)) { if (!framed(item)) media.style.filter = ''; return; }
    wrap.insertBefore(adjustSvg(item), wrap.firstChild);
    if (!framed(item)) media.style.filter = 'url(#' + adjustId(item) + ')';
  }

  function frameAround(item, media) {
    var s = frameStyles(item);
    media.setAttribute('style', s.media);
    var plane = el('div', { class: 'frame__plane', style: s.plane, 'data-side': s.info.rot % 180 ? '' : null }, [media]);
    return el('div', { class: 'frame', style: s.frame }, [plane]);
  }

  // Animated GIFs can be paused by swapping in a still frame.
  function gifControls(wrap, img) {
    var still = null;
    var btn = el('button', { class: 'motion', type: 'button', text: 'Pause' });
    function freeze() {
      if (!img.naturalWidth) return;
      if (!still) {
        still = el('canvas', { width: img.naturalWidth, height: img.naturalHeight, 'aria-hidden': 'true', style: img.getAttribute('style') || null });
        still.getContext('2d').drawImage(img, 0, 0);
      }
      img.style.display = 'none';
      img.parentNode.insertBefore(still, img);
      wrap.classList.add('is-paused');
      btn.textContent = 'Play';
    }
    function play() {
      if (still && still.parentNode) still.parentNode.removeChild(still);
      img.style.display = '';
      wrap.classList.remove('is-paused');
      btn.textContent = 'Pause';
    }
    btn.addEventListener('click', function (e) { e.preventDefault(); if (wrap.classList.contains('is-paused')) play(); else freeze(); });
    wrap.appendChild(btn);
    if (reduceMotion) {
      if (img.complete) freeze(); else img.addEventListener('load', freeze, { once: true });
    }
  }

  // Images marked "under" stack below the image before them; a stack takes the room of its widest image.
  function rowUnits(b) {
    var units = [];
    (b.items || []).forEach(function (it, i) {
      var u = it.under && units.length ? units[units.length - 1] : null;
      if (!u) { u = { items: [], idx: [], width: 0, mx: Math.max(0, num(it.mx, 0)) }; units.push(u); }
      u.items.push(it); u.idx.push(i);
      u.width = Math.max(u.width, Math.max(1, num(it.width, 50)));
    });
    return units;
  }

  function rowVars(b) {
    var units = rowUnits(b);
    var n = Math.max(1, units.length);
    var gap = Math.max(0, num(b.gap, 16));
    // Total width in % of the column: widths plus each unit's own space before it (mx).
    var S = units.reduce(function (a, u) { return a + u.width + (n > 1 ? u.mx : 0); }, 0) || 50;
    var G = gap * (n - 1);
    return {
      S: S, G: G, gap: gap, units: units, n: n,
      // A "free" row positions each image itself (mx/my), measured from the column's left edge.
      group: '--gw:calc(' + S + '% + ' + G + 'px);--gw-m:' + Math.min(100, S * 1.5) + '%;--x:' + (b.free && n > 1 ? 0 : num(b.x, 50) / 100) +
        ';--xm:' + num(b.x, 50) / 100 +
        ';--gap:' + gap + 'px;--valign:' + ({ start: 'flex-start', center: 'center', end: 'flex-end' }[b.valign] || 'flex-start') +
        ';--st:' + num(b.spaceTop, 0) + 'px;--sb:' + num(b.spaceBottom, 0) + 'px'
    };
  }

  // Style for a single image in a row, or for a stack (pass the unit's width and mx).
  function unitVars(w, mx, my, v) {
    var pct = function (p) { return 'calc((100% - ' + v.G + 'px) * ' + (p / v.S).toFixed(5) + ')'; }; // p% of the column
    return '--iw:' + pct(w) + ';--iw-m:' + Math.min(100, w * 2) + '%' +
      (mx ? ';--mx:' + pct(mx) : '') + (my ? ';--my:' + pct(my) : '');
  }
  function itemVars(it, v) {
    var u = v.units && v.units.find(function (u) { return u.items.indexOf(it) >= 0; });
    if (u && u.items.length > 1) {
      // Inside a stack: width and vertical space are relative to the stack's width.
      var my = Math.max(0, num(it.my, 0));
      return '--sw:' + (Math.max(1, num(it.width, 50)) / u.width * 100).toFixed(4) + '%' +
        (my && u.items[0] !== it ? ';--smt:' + (my / u.width * 100).toFixed(4) + '%' : '');
    }
    return unitVars(Math.max(1, num(it.width, 50)), v.n > 1 ? Math.max(0, num(it.mx, 0)) : 0, Math.max(0, num(it.my, 0)), v);
  }
  function stackVars(u, v) {
    return unitVars(u.width, v.n > 1 ? u.mx : 0, Math.max(0, num(u.items[0].my, 0)), v);
  }

  function block(b, opts) {
    opts = opts || {};
    var node;
    if (b.type === 'group') {
      node = groupNode(b, opts);
    } else if (b.type === 'row') {
      var v = rowVars(b);
      var group = el('div', { class: 'row__group' });
      v.units.forEach(function (u) {
        var parent = group;
        if (u.items.length > 1) {
          parent = el('div', { class: 'stack', style: stackVars(u, v) });
          group.appendChild(parent);
        }
        u.items.forEach(function (it, k) {
          var m = mediaItem(it, { editing: opts.editing, eager: opts.eagerFirst && u.idx[k] === 0 });
          m.setAttribute('style', itemVars(it, v));
          parent.appendChild(m);
        });
      });
      node = el('div', { class: 'row' + ((b.items || []).length > 1 ? ' row--multi' : ''), style: v.group }, [group]);
    } else if (b.type === 'gallery') {
      var cols = Math.max(1, Math.min(8, Math.round(num(b.cols, 3))));
      node = el('div', {
        class: 'gallery',
        style: '--gcols:' + cols + ';--gcols-m:' + Math.min(cols, 2) + ';--gap:' + Math.max(0, num(b.gap, 16)) + 'px;--st:' +
          num(b.spaceTop, 0) + 'px;--sb:' + num(b.spaceBottom, 0) + 'px'
      });
      (b.items || []).forEach(function (it) { node.appendChild(mediaItem(it, { editing: opts.editing })); });
    } else if (b.type === 'text') {
      node = el('div', {
        class: 'text',
        style: '--tw:' + Math.max(5, num(b.width, 42)) + '%;--x:' + num(b.x, 50) / 100 + ';--st:' + num(b.spaceTop, 0) +
          'px;--sb:' + num(b.spaceBottom, 0) + 'px',
        text: b.text || ''
      });
    } else if (b.type === 'spacer') {
      node = el('div', { class: 'spacer', style: '--h:' + Math.max(0, num(b.height, 48)) + 'px', 'aria-hidden': 'true' });
    } else {
      node = el('div');
    }
    node.setAttribute('data-block', b.id || '');
    return node;
  }

  // Play videos only while they are on screen.
  /* Video sound. Browsers only allow sound after the visitor has interacted with the page, so a video
     set to play with sound starts muted when needed; it gets its sound at the first tap/click, and its
     "Sound on" button stays visible until then. Only one video plays sound at a time. */
  var interacted = false;
  // Should this video have sound? The visitor's own choice (Sound on / off) first, then the editor setting.
  function wantsSound(v) {
    var u = v.getAttribute('data-user-sound');
    return u === 'on' || (u !== 'off' && v.hasAttribute('data-sound'));
  }
  // One video plays sound at a time: turning one on turns the others off.
  function unmute(v) {
    document.querySelectorAll('video').forEach(function (o) {
      if (o !== v && !o.muted) { o.muted = true; if (o.getAttribute('data-user-sound') === 'on') o.setAttribute('data-user-sound', 'off'); }
    });
    v.muted = false;
  }
  function playVideo(v) {
    if (wantsSound(v)) unmute(v);
    var p = v.play();
    if (p && p.catch) p.catch(function (err) {
      // Only when the browser refuses sound before any tap/click (autoplay rules) does the video fall back to
      // playing muted — and never when the visitor turned the sound on. Other errors (e.g. playback interrupted
      // by scrolling away) change nothing.
      if (err && err.name === 'NotAllowedError' && !v.muted && v.getAttribute('data-user-sound') !== 'on') {
        v.muted = true;
        var q = v.play(); if (q && q.catch) q.catch(function () {});
      }
    });
  }
  function firstInteraction(e) {
    if (interacted) return;
    interacted = true;
    if (e && e.target && e.target.closest && e.target.closest('.motion--sound')) return;
    document.querySelectorAll('video[data-sound]').forEach(function (v) { if (!v.paused && v.muted && wantsSound(v)) unmute(v); });
  }
  ['pointerdown', 'keydown', 'touchend'].forEach(function (t) { document.addEventListener(t, firstInteraction, { capture: true, passive: true }); });
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting) { if (v.hasAttribute('data-autoplay') && !v.hasAttribute('data-user-paused')) playVideo(v); }
      else if (!v.paused) v.pause();
    });
  }, { rootMargin: '100px' }) : null;

  function activateMedia(root) {
    root.querySelectorAll('video[data-autoplay]').forEach(function (v) {
      if (io) io.observe(v); else playVideo(v);
    });
  }

  function logo(settings) {
    var s = settings || {};
    var src = safeSrc(s.logo && s.logo.src);
    if (!src) return { node: el('span', { class: 'brand__placeholder', text: 'Logo' }), height: 17 };
    var lw = num(s.logo.w, 0), lh = num(s.logo.h, 0);
    var aspect = lw && lh ? lw / lh : 6;
    var width = num(s.logoWidth, 0) || Math.round(Math.sqrt(1750 * aspect)); // ≈ the reference name's visual area
    var height = width / aspect;
    var color = hexOk((s.logoLayout || {}).color);
    if (color) {
      // A single-colour version of the logo: its shape (transparency) filled with the chosen colour.
      var m = el('span', { class: 'brand__mask', role: 'img', 'aria-label': s.siteTitle || 'Logo',
        style: 'width:' + width + 'px;aspect-ratio:' + lw + ' / ' + lh + ';background:' + color + ';-webkit-mask-image:url(' + src + ');mask-image:url(' + src + ')' });
      return { node: m, height: height, aspect: aspect };
    }
    var img = el('img', { src: src, alt: s.siteTitle || 'Logo', width: Math.round(width), height: Math.round(height), style: 'width:' + width + 'px' });
    return { node: img, height: height, aspect: aspect };
  }
  // Logo size and spacing per device (settings.logoLayout = { align, color, above, below, tablet: {w, above, below}, mobile: {…} }).
  var LOGO_LIMITS = { w: [20, 1200], above: [0, 400], below: [0, 400] };
  function logoCss(settings) {
    var s = settings || {}, L = s.logoLayout || {}, a = logo(s).aspect || 6, css = '';
    var align = { left: 'left', right: 'right' }[L.align] || 'center';
    var block = function (w, above, below) {
      var c = '';
      if (isFinite(parseFloat(w))) {
        w = clampN(num(w, 100), LOGO_LIMITS.w[0], LOGO_LIMITS.w[1]);
        c += '.brand img, .brand .brand__mask{width:' + w + 'px !important;height:auto}:root{--logo-h:' + Math.round(w / a) + 'px}';
      }
      if (isFinite(parseFloat(above))) c += '.masthead{padding-top:' + clampN(num(above, 0), 0, 400) + 'px}';
      if (isFinite(parseFloat(below))) c += '.modes{margin-top:' + clampN(num(below, 0), 0, 400) + 'px}';
      return c;
    };
    css += ':root{--logo-h:' + Math.round(logo(s).height) + 'px}';
    if (align !== 'center') css += '.masthead{text-align:' + align + '}';
    css += block(null, L.above, L.below);
    // Page side margins (settings.layout.edge = { desktop, tablet, mobile }); empty = automatic.
    var E = (s.layout && s.layout.edge) || {};
    var edge = function (v) { return isFinite(parseFloat(v)) ? ':root{--edge:' + clampN(num(v, 24), 0, 200) + 'px}' : ''; };
    css += edge(E.desktop);
    [['tablet', '(max-width: 1100px)'], ['mobile', '(max-width: 760px)']].forEach(function (d) {
      var o = L[d[0]] || {}, c = block(o.w, o.above, o.below) + edge(E[d[0]]);
      if (c) css += '@media ' + d[1] + '{' + c + '}';
    });
    // Phones (settings.mobile): which views exist, header layout and spacing.
    var M = mobile(s), m = '';
    if (!M.nav) m += '.modes{display:none}.back{display:none !important}';
    if (M.logoAlign !== 'center') m += '.masthead{text-align:' + M.logoAlign + '}';
    if (M.contactSide === 'left') m += '.contact-toggle, .theme-toggle{right:auto;left:var(--edge)}';
    if (M.logoAlign === M.contactSide && !M.nav) m += '.masthead{padding-top:calc(max(var(--edge), env(safe-area-inset-top)) + 2.2em)}';
    if (isFinite(parseFloat(M.headerTop))) m += '.masthead{padding-top:' + clampN(num(M.headerTop, 0), 0, 300) + 'px}.contact-toggle{top:' + clampN(num(M.headerTop, 0), 0, 300) + 'px}.theme-toggle{top:calc(' + clampN(num(M.headerTop, 0), 0, 300) + 'px + 1.5em + var(--theme-gap, 0px))}';
    // CONTACT sits level with the middle of the logo when the logo and CONTACT share the top line
    if (!M.nav && M.logoAlign !== M.contactSide) m += '.contact-toggle, .theme-toggle{margin-top:calc((var(--logo-h) - 1.5em) / 2)}';
    if (isFinite(parseFloat(M.contentTop))) m += '.small, .large, .project{padding-top:' + clampN(num(M.contentTop, 0), 0, 400) + 'px}';
    if (m) css += '@media (max-width: 760px){' + m + '}';
    return css;
  }
  // settings.mobile = { views: 'both' | 'large' | 'small', nav, logoAlign, contactSide, headerTop, contentTop }
  var MOBILE = { views: 'large', nav: false, logoAlign: 'left', contactSide: 'right', headerTop: null, contentTop: null };
  function mobile(settings) {
    var m = (settings && settings.mobile) || {}, o = {};
    for (var k in MOBILE) o[k] = m[k] === undefined || m[k] === null || m[k] === '' ? MOBILE[k] : m[k];
    if (['both', 'large', 'small'].indexOf(o.views) < 0) o.views = 'both';
    if (['left', 'center', 'right'].indexOf(o.logoAlign) < 0) o.logoAlign = 'center';
    if (['left', 'right'].indexOf(o.contactSide) < 0) o.contactSide = 'right';
    o.nav = o.nav === true;
    return o;
  }

  /* --- look: grid lines, cover overlay, LARGE scale and dividers ------ */
  var LOOK = {
    lineColor: '#5B483B', lineWidth: 0.1, lineOpacity: 1, lineGap: 6,
    coverVeil: 0.05,
    largeScale: 87, dividerWidth: 40, dividerAbove: 120, dividerBelow: 120
  };
  function look(settings) {
    var l = (settings && settings.look) || {}, o = {};
    for (var k in LOOK) o[k] = LOOK[k];
    if (/^#[0-9a-f]{6}$/i.test(l.lineColor || '')) o.lineColor = l.lineColor;
    o.lineWidth = clampN(num(l.lineWidth, o.lineWidth), 0.01, 4);
    o.lineOpacity = clampN(num(l.lineOpacity, o.lineOpacity), 0, 1);
    o.lineGap = clampN(num(l.lineGap, o.lineGap), 0, 60);
    o.coverVeil = clampN(num(l.coverVeil, o.coverVeil), 0, 0.5);
    o.largeScale = clampN(num(l.largeScale, o.largeScale), 40, 100);
    o.dividerWidth = clampN(num(l.dividerWidth, o.dividerWidth), 2, 100);
    o.dividerAbove = clampN(num(l.dividerAbove, o.dividerAbove), 0, 600);
    o.dividerBelow = clampN(num(l.dividerBelow, o.dividerBelow), 0, 600);
    return o;
  }
  function applyLook(node, settings) {
    var o = look(settings), st = node.style;
    st.setProperty('--line-color', o.lineColor);
    st.setProperty('--line-w', String(o.lineWidth));
    st.setProperty('--line-op', String(o.lineOpacity));
    st.setProperty('--cover-veil', String(o.coverVeil));
    st.setProperty('--large-scale', String(o.largeScale / 100));
    st.setProperty('--div-w', o.dividerWidth + '%');
    st.setProperty('--div-above', o.dividerAbove + 'px');
    st.setProperty('--div-below', o.dividerBelow + 'px');
    var bg = hexOk(((settings || {}).look || {}).bg);
    if (bg) st.setProperty('--bg', bg); else st.removeProperty('--bg');
    node._pfLook = o;
    redrawLines();
    return o;
  }

  /* --- SMALL grid placement ---------------------------------------------
     Desktop shows the grid exactly as composed. On tablets and phones each row
     splits into shorter rows so every project keeps its column order and the
     empty spaces keep their places; split rows left completely empty are dropped. */
  function gridModel(grid) {
    var C = Math.max(1, Math.round(num(grid && grid.cols, 6)));
    var cells = (grid && grid.cells) || [];
    var R = Math.max(1, Math.round(num(grid && grid.rows, 0)) || Math.ceil(cells.length / C));
    var widths = [C, C > 4 ? Math.ceil(C / 2) : C, Math.min(C, 2)];
    var cellVars = [], gridVars = '';
    widths.forEach(function (m, bp) {
      var sub = Math.ceil(C / m), used = {}, map = {}, next = 0;
      for (var i = 0; i < R * C; i++) if (cells[i]) used[Math.floor(i / C) * sub + Math.floor((i % C) / m)] = true;
      for (var r = 0; r < R; r++) {
        var any = false;
        for (var s = 0; s < sub; s++) if (used[r * sub + s] || bp === 0) { map[r * sub + s] = next++; any = true; }
        if (!any) map[r * sub] = next++; // a row left empty on purpose stays as one empty row
      }
      for (var j = 0; j < R * C; j++) {
        var sr = Math.floor(j / C) * sub + Math.floor((j % C) / m);
        var v = map[sr] === undefined ? '--d' + bp + ':none' : '--r' + bp + ':' + (map[sr] + 1) + ';--c' + bp + ':' + ((j % C) % m + 1);
        cellVars[j] = (cellVars[j] ? cellVars[j] + ';' : '') + v;
      }
      gridVars += '--cols' + bp + ':' + m + ';--rows' + bp + ':' + next + ';';
    });
    return { cols: C, rows: R, count: R * C, gridVars: gridVars, cellVars: cellVars };
  }

  /* --- hairlines (SVG, so a 0.1px stroke is drawn as 0.1px, not rounded up to 1px) */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svgNode(tag, attrs) {
    var n = document.createElementNS(SVGNS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }
  function lookFor(node) {
    for (var n = node; n; n = n.parentNode) if (n._pfLook) return n._pfLook;
    return look(null);
  }
  // Interrupted grid: the top line runs unbroken; every other line stops short of each crossing.
  function drawLines(g) {
    var o = lookFor(g);
    var svg = g.querySelector(':scope > svg.lines');
    if (!svg) { svg = svgNode('svg', { class: 'lines', 'aria-hidden': 'true', focusable: 'false' }); g.appendChild(svg); }
    var cs = getComputedStyle(g);
    var cols = Math.max(1, parseInt(cs.getPropertyValue('--cols-now'), 10) || 1);
    var rows = Math.max(0, parseInt(cs.getPropertyValue('--rows-now'), 10) || 0);
    var W = g.clientWidth, H = g.clientHeight;
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    if (!W || !rows) return;
    var cw = W / cols, ch = H / rows, gap = Math.min(o.lineGap, cw / 2 - 1, ch / 2 - 1), d = 'M0 0H' + W;
    var f = function (v) { return Math.round(v * 100) / 100; };
    for (var r = 1; r <= rows; r++) for (var c = 0; c < cols; c++) d += 'M' + f(c * cw + gap) + ' ' + f(r * ch) + 'H' + f((c + 1) * cw - gap);
    for (var x = 0; x <= cols; x++) for (var k = 0; k < rows; k++) d += 'M' + f(x * cw) + ' ' + f(k * ch + gap) + 'V' + f((k + 1) * ch - gap);
    svg.appendChild(svgNode('path', {
      d: d, fill: 'none', stroke: o.lineColor, 'stroke-width': o.lineWidth, 'stroke-opacity': o.lineOpacity,
      style: 'stroke:var(--line-color,' + o.lineColor + ');stroke-opacity:var(--line-op,' + o.lineOpacity + ')',
      'shape-rendering': 'geometricPrecision'
    }));
  }
  var lineGrids = [];
  var ro = 'ResizeObserver' in window ? new ResizeObserver(function (entries) { entries.forEach(function (e) { drawLines(e.target); }); }) : null;
  function gridLines(g) {
    lineGrids = lineGrids.filter(function (x) { return x.isConnected; });
    lineGrids.push(g);
    if (ro) ro.observe(g); else window.addEventListener('resize', function () { drawLines(g); });
    requestAnimationFrame(function () { drawLines(g); });
  }
  function redrawLines() { lineGrids.forEach(function (g) { if (g.isConnected) drawLines(g); }); }

  // A continuous horizontal hairline (LARGE dividers), drawn the same way as the grid.
  function hairline(settingsOrLook) {
    var o = settingsOrLook && settingsOrLook.lineColor ? settingsOrLook : look(settingsOrLook);
    var svg = svgNode('svg', { class: 'divider__line', width: '100%', height: '2', 'aria-hidden': 'true', focusable: 'false' });
    svg.appendChild(svgNode('line', {
      x1: '0', x2: '100%', y1: '1', y2: '1', stroke: o.lineColor, 'stroke-width': o.lineWidth, 'stroke-opacity': o.lineOpacity,
      style: 'stroke:var(--div-color,var(--line-color,' + o.lineColor + '));stroke-opacity:var(--line-op,' + o.lineOpacity + ')',
      'shape-rendering': 'geometricPrecision'
    }));
    return el('div', { class: 'divider', 'aria-hidden': 'true' }, [svg]);
  }

  /* --- typography ------------------------------------------------------
     settings.type = {
       global:   { wght, mono, size, track, lh, scale, family, color, muted },
       sections: { key: { wght, mono, size, track, lh, family, color, hover, active } },
       tablet:   { linked, global: {…}, sections: {…} },   // used when linked === false
       mobile:   { linked, global: {…}, sections: {…} },
       projectPage: { width, gap, space }
     }
     A section follows the global values (or its parent section) unless a value is set for it.
     Titles stay 200 heavier and running text a little larger, so the hierarchy is kept.
     "scale" multiplies every text size (also sizes set per section) — never images or layout.
     Colours are only written when set, so the site keeps its own greys until you change them. */
  var FONTS_URL = 'https://use.typekit.net/efv5vfl.css';
  var FAMILIES = [
    { key: 'narkiss', label: 'Narkiss Yair Variable', css: '"narkiss-yair-variable", sans-serif' },
    { key: 'halyard-display', label: 'Halyard Display', css: '"halyard-display", sans-serif' },
    { key: 'halyard-text', label: 'Halyard Text', css: '"halyard-text", sans-serif' },
    { key: 'halyard-micro', label: 'Halyard Micro', css: '"halyard-micro", sans-serif' }
  ];
  var DEVICES = [
    { key: 'desktop', label: 'Desktop' },
    { key: 'tablet', label: 'Tablet', media: '(max-width: 1100px)' },
    { key: 'mobile', label: 'Mobile', media: '(max-width: 760px)' }
  ];
  var TYPE_GLOBAL = { wght: 200, mono: 100, size: 11, track: 0.06, lh: 1.5, scale: 100 };
  var TYPE_LIMITS = { wght: [200, 700], mono: [0, 100], size: [4, 96], track: [-0.1, 0.5], lh: [0.8, 3], scale: [50, 200] };
  var TYPE_NUM = ['wght', 'mono', 'size', 'track', 'lh'];
  var TYPE_STR = ['family', 'color', 'hover', 'active'];
  var TYPE_SECTIONS = [
    { key: 'nav', label: 'All navigation (SMALL, LARGE, CONTACT, BACK, Next / Back to Work, Dark mode)', sel: '.modes a, .contact-toggle, .theme-toggle, .back, .pnav__link', group: true },
    { key: 'small', label: 'SMALL button', parent: 'nav', sel: '.modes a[data-mode="small"]',
      ui: { color: 'var(--muted)', hover: 'var(--ink)', active: 'var(--ink)', hoverSel: '.modes a[data-mode="small"]:hover', activeSel: '.modes a[data-mode="small"][aria-current="true"]' } },
    { key: 'large', label: 'LARGE button', parent: 'nav', sel: '.modes a[data-mode="large"]',
      ui: { color: 'var(--muted)', hover: 'var(--ink)', active: 'var(--ink)', hoverSel: '.modes a[data-mode="large"]:hover', activeSel: '.modes a[data-mode="large"][aria-current="true"]' } },
    { key: 'contactBtn', label: 'CONTACT button', parent: 'nav', sel: '.contact-toggle, .theme-toggle',
      ui: { color: 'var(--ink)', hover: null, active: 'var(--ink)', hoverSel: '.contact-toggle:hover', activeSel: '.contact-open .contact-toggle', extra: 'mix-blend-mode:normal;' } },
    { key: 'themeBtn', label: 'Dark mode / Light mode button', parent: 'contactBtn', sel: '.theme-toggle', own: true },
    { key: 'back', label: 'BACK button (project pages)', parent: 'nav', sel: '.back',
      ui: { color: 'var(--ink)', hover: null, active: null, hoverSel: '.back:hover' } },
    { key: 'nextWork', label: 'Next Work (end of project pages)', parent: 'nav', sel: '.pnav__next .pnav__label, .pnav__next .pnav__name', own: true },
    { key: 'backWork', label: 'Back to Work (end of project pages)', parent: 'nav', sel: '.pnav__back', own: true },
    { key: 'hover', label: 'Project titles in SMALL view (on hover)', title: true, sel: '.veil' },
    { key: 'largeTitle', label: 'Project titles in LARGE view', title: true, sel: '.card__name',
      ui: { color: 'var(--ink)', hover: null, active: null, hoverSel: '.card:hover .card__name' } },
    { key: 'largeTools', label: 'Software & tools in LARGE view', sel: '.card__tools' },
    { key: 'category', label: 'Project categories (SMALL, LARGE, project pages)', sel: '.card__cat, .cell__cat, .veil__cat, .project__cat', own: true },
    // Project pages: scaled to sit in balance with the images (20px title, 14px description at the default 11px).
    { key: 'projTitle', label: 'Project page titles', title: true, sel: '.project__title', mk: 0.9, k: { size: 20 / 11, track: 2 / 3, lh: 1.4 / 1.5 } },
    { key: 'projDesc', label: 'Project descriptions', body: true, sel: '.project__desc', mk: 0.93, k: { size: 14 / 11, lh: 1.65 / 1.5 } },
    { key: 'projMeta', label: 'Project information (year, tools, materials, credits)', sel: '.project__meta', own: true },
    { key: 'projText', label: 'Text blocks on project pages', body: true, sel: '.text, .item__text' },
    { key: 'innerHeading', label: 'Headings inside project pages', parent: 'projText', sel: '.item__text[data-role="heading"]', own: true },
    { key: 'innerSub', label: 'Subheadings inside project pages', parent: 'projText', sel: '.item__text[data-role="subheading"]', own: true },
    { key: 'innerCaption', label: 'Text set as Caption, and captions under images', parent: 'projText', sel: '.item__text[data-role="caption"], .item__cap', own: true },
    { key: 'innerMeta', label: 'Text set as Secondary info (credits, materials…)', parent: 'projText', sel: '.item__text[data-role="meta"]', own: true },
    { key: 'caption', label: 'Captions & secondary text (tools line, Play / Pause)', sel: '.project__tools, .motion' },
    { key: 'intro', label: 'Personal introduction (CONTACT)', body: true, sel: '.contact__intro' },
    { key: 'email', label: 'Email (CONTACT)', link: true, sel: '.contact__links .contact__email',
      ui: { color: 'var(--ink)', hover: null, active: null, hoverSel: '.contact__links .contact__email:hover' } },
    { key: 'instagram', label: 'Instagram (CONTACT)', link: true, sel: '.contact__links .contact__ig',
      ui: { color: 'var(--ink)', hover: null, active: null, hoverSel: '.contact__links .contact__ig:hover' } },
    { key: 'notice', label: 'Messages (empty pages, page not found)', sel: '.notice' }
  ];
  function hexOk(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : ''; }
  function famOk(v) { for (var i = 0; i < FAMILIES.length; i++) if (FAMILIES[i].key === v) return v; return ''; }
  function famCss(k) { for (var i = 0; i < FAMILIES.length; i++) if (FAMILIES[i].key === k) return FAMILIES[i].css; return FAMILIES[0].css; }
  function strOk(k, v) { return k === 'family' ? famOk(v) : hexOk(v); }
  function isSet(v) { return v !== undefined && v !== null && v !== ''; }
  function copy(o) { var r = {}; for (var k in (o || {})) r[k] = o[k]; return r; }
  function deviceOn(settings, dev) { var t = (settings && settings.type) || {}; return dev !== 'desktop' && t[dev] && t[dev].linked === false; }
  // The raw values for one device: desktop values with that device's own values on top (when unlinked).
  function layer(settings, dev) {
    var t = (settings && settings.type) || {}, g = copy(t.global), secs = {};
    for (var k in (t.sections || {})) secs[k] = copy(t.sections[k]);
    if (dev && dev !== 'desktop' && deviceOn(settings, dev)) {
      var d = t[dev] || {}, dg = d.global || {}, ds = d.sections || {};
      for (var a in dg) if (isSet(dg[a])) g[a] = dg[a];
      for (var s in ds) { secs[s] = secs[s] || {}; for (var b in ds[s]) if (isSet(ds[s][b])) secs[s][b] = ds[s][b]; }
    }
    return { global: g, sections: secs };
  }
  function typeGlobal(settings, dev) {
    var g = layer(settings, dev).global, o = {};
    for (var k in TYPE_GLOBAL) o[k] = clampN(num(g[k], TYPE_GLOBAL[k]), TYPE_LIMITS[k][0], TYPE_LIMITS[k][1]);
    o.family = famOk(g.family) || 'narkiss';
    o.color = hexOk(g.color); o.muted = hexOk(g.muted);
    return o;
  }
  // The value a section follows when nothing is set for it.
  function typeDefault(sec, g) {
    var k = sec.k || {};
    return {
      wght: sec.title ? Math.min(700, g.wght + 200) : g.wght,
      mono: g.mono,
      size: Math.round(g.size * (k.size || (sec.body ? 12 / 11 : 1)) * 100) / 100,
      track: Math.round(g.track * (k.track || (sec.body ? 1 / 6 : sec.link ? 0.5 : 1)) * 1000) / 1000,
      lh: Math.round(g.lh * (k.lh || (sec.body ? 1.1 : 1)) * 100) / 100,
      family: '', color: '', hover: '', active: ''
    };
  }
  function typeValues(settings, dev) {
    dev = dev || 'desktop';
    var L = layer(settings, dev), g = typeGlobal(settings, dev), out = { global: g, sections: {}, device: dev };
    var devOwn = deviceOn(settings, dev) ? ((settings.type[dev] || {}).sections || {}) : {};
    TYPE_SECTIONS.forEach(function (sec) {
      var d = sec.parent ? copy(out.sections[sec.parent].values) : typeDefault(sec, g), own = L.sections[sec.key] || {}, v = {};
      TYPE_NUM.forEach(function (k) { v[k] = isSet(own[k]) && isFinite(parseFloat(own[k])) ? clampN(num(own[k], d[k]), TYPE_LIMITS[k][0], TYPE_LIMITS[k][1]) : d[k]; });
      TYPE_STR.forEach(function (k) { v[k] = strOk(k, own[k]) || d[k]; });
      var mine = devOwn[sec.key] || {};
      out.sections[sec.key] = {
        values: v, defaults: d,
        custom: Object.keys(own).some(function (k) { return isSet(own[k]); }),
        own: own, deviceOwn: mine,
        sizeOnDevice: isSet(mine.size)
      };
    });
    return out;
  }
  function scoped(sel, pre) { return sel.split(',').map(function (s) { return pre + s.trim(); }).join(', '); }
  // CSS for one device. pre: '' for the site, or a scope such as '[data-pf-scope="1"] ' for an editor sample.
  function deviceCss(settings, dev, pre) {
    var t = typeValues(settings, dev), g = t.global, sc = g.scale / 100, css = '';
    var rootSel = pre ? pre.trim() : ':root';
    var vars = '--font:' + famCss(g.family) + ';';
    if (g.color) vars += '--ink:' + g.color + ';';
    if (g.muted) vars += '--muted:' + g.muted + ';--soft:' + g.muted + ';';
    var font = function (v, size) {
      return 'font-family:' + famCss(v.family || g.family) + ';font-weight:' + v.wght + ';font-variation-settings:"MONO" ' + v.mono + ', "wght" ' + v.wght +
        ';font-size:' + size + 'px;letter-spacing:' + v.track + 'em;line-height:' + v.lh + ';';
    };
    var r2 = function (x) { return Math.round(x * 100) / 100; };
    css += rootSel + '{' + vars + '}';
    css += (pre ? rootSel : 'body') + '{' + font(g, r2(g.size * sc)) + '}';
    var cpre = pre || 'html:not([data-theme="dark"]) '; // colours set here are the Light mode colours
    TYPE_SECTIONS.forEach(function (sec) {
      var s = t.sections[sec.key], v = s.values;
      var size = v.size * sc;
      if (dev === 'mobile' && sec.mk && !s.sizeOnDevice) size *= sec.mk; // project heading: a touch smaller on phones
      if (sec.own) {
        // Newer elements keep the site's own styles; only the values set in Typography are written.
        var o = layer(settings, dev).sections[sec.key] || {}, part = '';
        if (isSet(o.family) && famOk(o.family)) part += 'font-family:' + famCss(o.family) + ';';
        if (isSet(o.wght) || isSet(o.mono)) part += 'font-weight:' + v.wght + ';font-variation-settings:"MONO" ' + v.mono + ', "wght" ' + v.wght + ';';
        if (isSet(o.size)) part += 'font-size:' + r2(size) + 'px;';
        if (isSet(o.track)) part += 'letter-spacing:' + v.track + 'em;';
        if (isSet(o.lh)) part += 'line-height:' + v.lh + ';';
        css += scoped('[data-t="' + sec.key + '"]', pre) + '{' + font(v, r2(size)) + '}';
        if (part) css += scoped(sec.sel, pre) + '{' + part + '}';
        if (hexOk(o.color)) css += scoped(sec.sel, cpre) + ', ' + scoped('[data-t="' + sec.key + '"]', pre) + '{color:' + hexOk(o.color) + (sec.key === 'themeBtn' ? ';mix-blend-mode:normal' : '') + '}';
        if (hexOk(o.hover)) css += scoped(sec.sel.split(',').map(function (x) { return x.trim() + ':hover'; }).join(', '), cpre) + '{color:' + hexOk(o.hover) + '}';
        return;
      }
      css += scoped(sec.sel + ', [data-t="' + sec.key + '"]', pre) + '{' + font(v, r2(size)) + '}';
      if (!(v.color || v.hover || v.active)) return;
      var u = sec.ui;
      var sample = scoped('[data-t="' + sec.key + '"]', pre);
      if (u) {
        var base = v.color || u.color;
        if (!sec.group) css += scoped(sec.sel, cpre) + ', ' + sample + '{color:' + base + ';' + (u.extra || '') + '}';
        else css += sample + '{color:' + base + '}';
        if (!sec.group && u.hoverSel) css += scoped(u.hoverSel, cpre) + ', ' + scoped('[data-t="' + sec.key + '"]:hover', pre) + '{color:' + (v.hover || u.hover || base) + '}';
        if (!sec.group && u.activeSel) css += scoped(u.activeSel, cpre) + '{color:' + (v.active || u.active || base) + '}';
      } else if (sec.group) {
        if (v.color) css += sample + '{color:' + v.color + '}';
      } else if (v.color) {
        css += scoped(sec.sel, cpre) + ', ' + sample + '{color:' + v.color + '}';
      }
    });
    // compatibility: the --t-* variables some styles still read
    var put = function (p, v, size) { return '--' + p + '-wght:' + v.wght + ';--' + p + '-mono:' + v.mono + ';--' + p + '-size:' + size + 'px;--' + p + '-track:' + v.track + 'em;--' + p + '-lh:' + v.lh + ';'; };
    var all = put('t', g, r2(g.size * sc));
    TYPE_SECTIONS.forEach(function (sec) { var v = t.sections[sec.key].values; all += put('t-' + sec.key, v, r2(v.size * sc)); });
    css += rootSel + '{' + all + '}';
    return css;
  }
  function typeCss(settings) {
    return DEVICES.map(function (d) { var c = deviceCss(settings, d.key, ''); return d.media ? '@media ' + d.media + '{' + c + '}' : c; }).join('\n');
  }
  var scopeN = 0;
  function styleFor(node) {
    var doc = node.ownerDocument || document;
    if (!node._pfStyle) { node._pfStyle = doc.createElement('style'); doc.head.appendChild(node._pfStyle); }
    return node._pfStyle;
  }
  // The whole page (node = <html>): every device, by screen width.
  // An editor sample box: one device's values, so the editor can show Desktop, Tablet or Mobile side by side.
  function applyType(node, settings, dev) {
    var root = node === (node.ownerDocument || document).documentElement;
    var st = node.style;
    if (root) {
      styleFor(node).textContent = typeCss(settings);
    } else {
      if (!node.getAttribute('data-pf-scope')) node.setAttribute('data-pf-scope', String(++scopeN));
      styleFor(node).textContent = deviceCss(settings, dev || 'desktop', '[data-pf-scope="' + node.getAttribute('data-pf-scope') + '"] ')
        .replace('[data-pf-scope="' + node.getAttribute('data-pf-scope') + '"]{', '[data-pf-scope="' + node.getAttribute('data-pf-scope') + '"]{');
    }
    // Project page heading layout (same for every project)
    var pp = projPage(settings);
    st.setProperty('--proj-w', pp.width + 'px');
    st.setProperty('--proj-gap', pp.gap + 'px');
    st.setProperty('--proj-space', pp.space + 'px');
    // CONTACT layout
    var c = (settings && settings.contact) || {};
    st.setProperty('--contact-w', clampN(num(c.width, 520), 200, 1400) + 'px');
    st.setProperty('--contact-para', clampN(num(c.paraGap, 16), 0, 120) + 'px');
    st.setProperty('--contact-links', clampN(num(c.linksGap, 48), 0, 300) + 'px');
    return typeValues(settings, dev);
  }
  var PROJ_PAGE = { width: 620, gap: 24, space: 112 };
  var PROJ_LIMITS = { width: [240, 1200], gap: [0, 200], space: [0, 400] };
  function projPage(settings) {
    var p = (settings && settings.type && settings.type.projectPage) || {}, o = {};
    for (var k in PROJ_PAGE) o[k] = clampN(num(p[k], PROJ_PAGE[k]), PROJ_LIMITS[k][0], PROJ_LIMITS[k][1]);
    return o;
  }
  function fontsUrl(settings) {
    var u = String((settings && settings.fontsUrl) || '').trim();
    return /^https:\/\/use\.typekit\.net\/[a-z0-9]+\.css$/.test(u) ? u : FONTS_URL;
  }
  // CONTACT introduction: blank lines start a new paragraph; single line breaks are kept.
  function introNodes(text) {
    return String(text || '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map(function (s) { return s.replace(/^\n+|\n+$/g, ''); })
      .filter(function (s) { return s.trim(); }).map(function (s) { return el('p', { text: s }); });
  }

  window.PF = {
    logoCss: logoCss, mobile: mobile, LOGO_LIMITS: LOGO_LIMITS, TYPE_SECTIONS: TYPE_SECTIONS, TYPE_LIMITS: TYPE_LIMITS, FAMILIES: FAMILIES, DEVICES: DEVICES, typeCss: typeCss, deviceOn: deviceOn, hexOk: hexOk, projPage: projPage, PROJ_LIMITS: PROJ_LIMITS, typeValues: typeValues, applyType: applyType, fontsUrl: fontsUrl, introNodes: introNodes,
    FIELDS: FIELDS, fieldOn: fieldOn, fieldText: fieldText, projectHead: projectHead,
    look: look, applyLook: applyLook, gridModel: gridModel, gridLines: gridLines, drawLines: drawLines, redrawLines: redrawLines, hairline: hairline,
    el: el, safeSrc: safeSrc, num: num, ratioOf: ratioOf, cover: cover, largeMedia: largeMedia,
    mediaItem: mediaItem, block: block, rowToGroup: rowToGroup, devPlace: devPlace, offClass: offClass, groupMulti: groupMulti, groupElVars: groupElVars, rich: rich, safeHref: safeHref, textStyle: textStyle, frameInfo: frameInfo, frameStyles: frameStyles, rowVars: rowVars, itemVars: itemVars, stackVars: stackVars, rowUnits: rowUnits, applyAdjust: applyAdjust, activateMedia: activateMedia, logo: logo,
    reduceMotion: reduceMotion
  };
})();
