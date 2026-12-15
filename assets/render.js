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
    opts = opts || {};
    var wrap = el('figure', { class: 'item', 'data-id': item.id });
    if (item.kind === 'text') {
      // A text box that sits in a row beside images (plain text, line breaks kept).
      wrap.classList.add('item--text');
      wrap.appendChild(el('div', { class: 'item__text', text: item.text || '' }));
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
      wrap.appendChild(framed(item) ? frameAround(item, v) : v);
      applyAdjust(item, wrap, v);
      if (!item.controls && !opts.editing) {
        var btn = el('button', { class: 'motion', type: 'button', text: autoplay ? 'Pause' : 'Play' });
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          if (v.paused) { v.play(); btn.textContent = 'Pause'; wrap.classList.remove('is-paused'); v.removeAttribute('data-user-paused'); }
          else { v.pause(); btn.textContent = 'Play'; wrap.classList.add('is-paused'); v.setAttribute('data-user-paused', ''); }
        });
        if (!autoplay) wrap.classList.add('is-paused');
        wrap.appendChild(btn);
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

  /* --- crop & rotation ------------------------------------------------
     item.rot: 0 | 90 | 180 | 270 (clockwise)
     item.crop: { ar: frame width / height, fx, fy: focus 0–100, z: zoom ≥ 1 } */
  function framed(item) {
    return !!(item.crop || (num(item.rot, 0) % 360));
  }
  function frameInfo(item) {
    var rot = ((Math.round(num(item.rot, 0) / 90) * 90) % 360 + 360) % 360;
    var w = item.w || 4, h = item.h || 3;
    var na = rot % 180 ? h / w : w / h;
    var c = item.crop || null;
    var fa = c && num(c.ar, 0) > 0 ? num(c.ar, na) : na;
    return { rot: rot, na: na, fa: fa, fx: c ? num(c.fx, 50) : 50, fy: c ? num(c.fy, 50) : 50, z: c ? Math.max(1, num(c.z, 1)) : 1 };
  }
  function frameStyles(item) {
    var f = frameInfo(item);
    var side = f.rot % 180 !== 0;
    return {
      info: f,
      frame: 'aspect-ratio:' + f.fa.toFixed(5),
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
    var plane = el('div', { class: 'frame__plane', style: s.plane }, [media]);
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
    if (b.type === 'row') {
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
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting) { if (v.hasAttribute('data-autoplay') && !v.hasAttribute('data-user-paused')) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } }
      else if (!v.paused) v.pause();
    });
  }, { rootMargin: '100px' }) : null;

  function activateMedia(root) {
    root.querySelectorAll('video[data-autoplay]').forEach(function (v) {
      if (io) io.observe(v); else v.play();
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
    var img = el('img', { src: src, alt: s.siteTitle || 'Logo', width: Math.round(width), height: Math.round(height), style: 'width:' + width + 'px' });
    return { node: img, height: height };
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
      'shape-rendering': 'geometricPrecision'
    }));
    return el('div', { class: 'divider', 'aria-hidden': 'true' }, [svg]);
  }

  /* --- typography ------------------------------------------------------
     One typeface (Narkiss Yair Variable) with two axes: wght 200–700 and MONO 0–100.
     settings.type = { global: {wght, mono, size, track, lh}, sections: { key: {…overrides} } }
     A section follows the global values unless a value is set for it. Sections keep the
     site's hierarchy: titles 200 heavier, running text a little larger and more open. */
  var FONTS_URL = 'https://use.typekit.net/efv5vfl.css';
  var TYPE_GLOBAL = { wght: 200, mono: 100, size: 11, track: 0.06, lh: 1.5 };
  var TYPE_LIMITS = { wght: [200, 700], mono: [0, 100], size: [6, 48], track: [-0.1, 0.5], lh: [0.8, 3] };
  var TYPE_SECTIONS = [
    { key: 'nav', label: 'Main navigation' },
    { key: 'hover', label: 'SMALL hover text', title: true },
    { key: 'largeTitle', label: 'LARGE project titles', title: true },
    { key: 'largeTools', label: 'LARGE software & tools' },
    // Project pages: scaled to sit in balance with the images (20px title, 14px description at the default 11px).
    { key: 'projTitle', label: 'Project page titles', title: true, k: { size: 20 / 11, track: 2 / 3, lh: 1.4 / 1.5 } },
    { key: 'projDesc', label: 'Project page descriptions', body: true, k: { size: 14 / 11, lh: 1.65 / 1.5 } },
    { key: 'projText', label: 'Project page text blocks', body: true },
    { key: 'caption', label: 'Captions (tools line on project pages, Play / Pause)' },
    { key: 'intro', label: 'CONTACT introduction', body: true },
    { key: 'email', label: 'CONTACT email', link: true },
    { key: 'instagram', label: 'CONTACT Instagram', link: true }
  ];
  function typeGlobal(settings) {
    var g = (settings && settings.type && settings.type.global) || {}, o = {};
    for (var k in TYPE_GLOBAL) o[k] = clampN(num(g[k], TYPE_GLOBAL[k]), TYPE_LIMITS[k][0], TYPE_LIMITS[k][1]);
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
      lh: Math.round(g.lh * (k.lh || (sec.body ? 1.1 : 1)) * 100) / 100
    };
  }
  function typeValues(settings) {
    var g = typeGlobal(settings), all = (settings && settings.type && settings.type.sections) || {}, out = { global: g, sections: {} };
    TYPE_SECTIONS.forEach(function (sec) {
      var d = typeDefault(sec, g), own = all[sec.key] || {}, v = {};
      for (var k in d) v[k] = own[k] !== undefined && own[k] !== null && isFinite(parseFloat(own[k])) ? clampN(num(own[k], d[k]), TYPE_LIMITS[k][0], TYPE_LIMITS[k][1]) : d[k];
      out.sections[sec.key] = { values: v, defaults: d, custom: Object.keys(own).some(function (k) { return own[k] !== undefined && own[k] !== null; }) };
    });
    return out;
  }
  function applyType(node, settings) {
    var t = typeValues(settings), st = node.style;
    var put = function (p, v) {
      st.setProperty('--' + p + '-wght', String(v.wght));
      st.setProperty('--' + p + '-mono', String(v.mono));
      st.setProperty('--' + p + '-size', v.size + 'px');
      st.setProperty('--' + p + '-track', v.track + 'em');
      st.setProperty('--' + p + '-lh', String(v.lh));
    };
    put('t', t.global);
    TYPE_SECTIONS.forEach(function (sec) { put('t-' + sec.key, t.sections[sec.key].values); });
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
    return t;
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
    TYPE_SECTIONS: TYPE_SECTIONS, TYPE_LIMITS: TYPE_LIMITS, projPage: projPage, PROJ_LIMITS: PROJ_LIMITS, typeValues: typeValues, applyType: applyType, fontsUrl: fontsUrl, introNodes: introNodes,
    look: look, applyLook: applyLook, gridModel: gridModel, gridLines: gridLines, drawLines: drawLines, redrawLines: redrawLines, hairline: hairline,
    el: el, safeSrc: safeSrc, num: num, ratioOf: ratioOf, cover: cover, largeMedia: largeMedia,
    mediaItem: mediaItem, block: block, frameInfo: frameInfo, frameStyles: frameStyles, rowVars: rowVars, itemVars: itemVars, stackVars: stackVars, rowUnits: rowUnits, applyAdjust: applyAdjust, activateMedia: activateMedia, logo: logo,
    reduceMotion: reduceMotion
  };
})();
