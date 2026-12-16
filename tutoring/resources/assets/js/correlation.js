/* Correlation from z-scores (explore/correlation.html). r = Σ z_x·z_y / (n − 1), drawn: each point gets the
   rectangle from (x̄, ȳ) to itself, coloured by the sign of z_x·z_y. In z units that rectangle's area is exactly
   z_x·z_y, so r is the total signed area over n − 1. The same numbers give the least-squares line, b = r·s_y/s_x and
   a = ȳ − b·x̄, and in z units the line ẑ_y = r·z_x (regression to the mean).
   Points are stored in the units of their context (x always a time in hours) and shown through a view: x in minutes
   (times 60), and x and y swapped. One Controls object holds every setting, the practice problem included, so Copy
   link reproduces the whole page.
   The practice block draws its givens first from a seeded mulberry32 (the seed is in the URL), keeps only draws whose
   answers come out exact to the stated decimals, and accepts a typed answer within max(0.01, 0.1% of the answer).
   window.__correlationSelfTest() returns the failures (an empty array is a pass). Reference numbers: numpy
   (np.std(ddof=1), np.corrcoef, np.polyfit) on the same presets. */
(function () {
  'use strict';
  const { Controls, Plot, fmt, readout, h, svgEl } = window.Explorer;

  /* ---------- data: our own invented numbers ---------- */
  const PRESETS = {
    strong: [[0.5, 20], [1, 19], [1.5, 27], [2, 24], [2.5, 31], [3, 26], [3.5, 35], [4, 30], [4.5, 39], [5, 33], [5.5, 41], [6, 44]],
    weak: [[5, 31], [5.5, 24], [6, 36], [6.5, 27], [7, 33], [7, 22], [7.5, 38], [8, 29], [8, 40], [8.5, 33], [9, 26], [9.5, 37]],
    none: [[0.5, 30], [1, 41], [1.5, 24], [2, 35], [2.5, 28], [3, 44], [3.5, 22], [4, 33], [4.5, 39], [5, 26], [5.5, 36]],
    neg: [[4.5, 338], [5, 345], [5.5, 316], [6, 331], [6.5, 298], [7, 318], [7, 292], [7.5, 305], [8, 276], [8.5, 292], [9, 262], [9.5, 281]],
    flip: [[5.5, 300], [6, 282], [6, 305], [6.5, 287], [7, 290], [7, 272], [7.5, 278], [8, 262], [8, 281], [11.5, 365]],
    curve: [[0, 51], [1.5, 57], [3, 65], [4.5, 69], [6, 75], [7.5, 77], [9, 79], [10.5, 76], [12, 75], [13.5, 69], [15, 65], [16.5, 57], [18, 53]],
  };
  /* Each preset's context. x is always a time in hours, so "Measure the time in minutes" applies to every one.
     win is [x min, x max, y min, y max] in the context's own units, step the tick spacing. */
  const CTX = {
    strong: { x: 'Hours of study', y: 'Quiz score', yu: 'points', yu1: 'point', win: [0, 7, 10, 50], step: [1, 5],
      about: 'Each point is one student: hours of study before a quiz, and the score out of 50 points.' },
    weak: { x: 'Hours of sleep', y: 'Quiz score', yu: 'points', yu1: 'point', win: [4, 10.5, 15, 45], step: [1, 5],
      about: 'Each point is one student: hours of sleep the night before a quiz, and the score out of 50 points.' },
    none: { x: 'Hours of music', y: 'Quiz score', yu: 'points', yu1: 'point', win: [0, 6.5, 15, 50], step: [1, 5],
      about: 'Each point is one student: hours spent listening to music the day before a quiz, and the score out of 50 points.' },
    neg: { x: 'Hours of sleep', y: 'Reaction time', yu: 'ms', yu1: 'ms', win: [4, 10.5, 240, 370], step: [1, 20],
      about: 'Each point is one student: hours of sleep the night before, and reaction time on a tap test in milliseconds (ms).' },
    flip: { x: 'Hours of sleep', y: 'Reaction time', yu: 'ms', yu1: 'ms', win: [4, 12.5, 240, 380], step: [1, 20],
      about: 'Each point is one student: hours of sleep the night before, and reaction time on a tap test in milliseconds (ms). The student at 11.5 hours took the test just after waking up.' },
    curve: { x: 'Hours after 6 a.m.', y: 'Temperature', yu: '°F', yu1: '°F', win: [-1, 19, 45, 85], step: [3, 5],
      about: 'Each point is one reading on a spring day: hours after 6 a.m., and the outdoor temperature in degrees Fahrenheit (°F).' },
  };
  const H_ROUND = 0.1, V_ROUND = 1;  // a dragged point snaps to 0.1 hour and to a whole y unit

  const num2 = (v) => String(Math.round(v * 100) / 100);
  const enc = (pts) => pts.map(([a, b]) => `${num2(a)}_${num2(b)}`).join('~');
  function dec(s) {
    const out = [];
    for (const part of String(s || '').split('~')) {
      const [a, b] = part.split('_').map(Number);
      if (part && isFinite(a) && isFinite(b)) out.push([a, b]);
    }
    return out;
  }
  /* A fixed number of decimals, a true minus sign, and no −0.00. */
  const fx = (v, d) => (!isFinite(v) ? '—' : (Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : v).toFixed(d).replace('-', '−'));
  const par = (s, v) => (v < 0 ? `(${s})` : s);  // a negative number in a product goes in brackets

  /* ---------- the statistics ---------- */
  /* Every number the page shows, from points [x, y] in the units on screen. r is the sum of the products of
     z-scores over n − 1, the definition this page teaches. */
  function stats(pts) {
    const n = pts.length;
    if (n < 2) return { n, ok: false };
    let mx = 0, my = 0;
    for (const [x, y] of pts) { mx += x; my += y; }
    mx /= n; my /= n;
    let sxx = 0, syy = 0, sxy = 0;
    for (const [x, y] of pts) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
    const sx = Math.sqrt(sxx / (n - 1)), sy = Math.sqrt(syy / (n - 1));
    if (!(sx > 1e-12) || !(sy > 1e-12)) return { n, mx, my, sx, sy, ok: false };
    const zx = pts.map((p) => (p[0] - mx) / sx), zy = pts.map((p) => (p[1] - my) / sy);
    const prod = zx.map((z, i) => z * zy[i]);
    const sum = prod.reduce((p, q) => p + q, 0);
    const r = sum / (n - 1), b = r * sy / sx, a = my - b * mx;
    return { n, mx, my, sx, sy, zx, zy, prod, sum, r, b, a, sxx, syy, sxy, ok: true };
  }

  /* The view: stored points are [hours, other]. Minutes multiplies the hours by 60, swap puts hours on the y axis. */
  const factor = (s) => (s.min ? 60 : 1);
  const view = (pts, s) => pts.map(([hh, v]) => (s.swap ? [v, hh * factor(s)] : [hh * factor(s), v]));
  const unview = (X, Y, s) => (s.swap ? [Y / factor(s), X] : [X / factor(s), Y]);
  function names(ctx, s) {
    const hrs = { name: ctx.x, u: s.min ? 'minutes' : 'hours', u1: s.min ? 'minute' : 'hour' };
    const oth = { name: ctx.y, u: ctx.yu, u1: ctx.yu1 };
    return s.swap ? { x: oth, y: hrs } : { x: hrs, y: oth };
  }
  function windowFor(ctx, s) {
    const u = factor(s), [h0, h1, v0, v1] = ctx.win, [hs, vs] = ctx.step;
    return s.swap ? { x: [v0, v1], y: [h0 * u, h1 * u], xs: vs, ys: hs * u } : { x: [h0 * u, h1 * u], y: [v0, v1], xs: hs * u, ys: vs };
  }

  /* ---------- the page ---------- */
  const fig = document.getElementById('fig');
  const panel = document.getElementById('panel');
  const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);

  const gtitle = h('p', { class: 'crtitle' }, fig);
  const plot = new Plot(fig, { width: 560, height: 544, xmin: 0, xmax: 1, ymin: 0, ymax: 1, pad: { l: 64, r: 12, t: 12, b: 46 }, label: 'Scatterplot split into four quadrants at the means' });
  const sum1 = h('p', { class: 'crsum' }, fig);
  sum1.setAttribute('aria-live', 'polite');
  const said = h('p', { class: 'vh', 'aria-live': 'polite' }, fig); // what a key press did, for a screen reader
  const legend = h('div', { class: 'legend' }, fig);
  const echo = h('p', { class: 'small crecho' }, fig);
  echo.innerHTML = 'Like the squares on the least-squares page, each rectangle is a real area: in z-scores its area is exactly z<sub>x</sub>·z<sub>y</sub>, so r is the total signed area divided by n − 1.';
  const znote = h('p', { class: 'crznote' }, fig);
  const tableWrap = h('div', { class: 'crtable' }, fig);
  const tableNote = h('p', { class: 'small crtnote' }, fig);

  const defaults = {
    data: 'strong', ctx: 'strong', pts: enc(PRESETS.strong), z: false, rect: true, line: true, min: false, swap: false,
    sel: -1, add: !coarse, remove: false, pseed: 1, ptype: 'any',
  };
  const C = new Controls(panel, defaults, render);
  const eq = C.block('eq');
  eq.setAttribute('aria-live', 'polite');
  const about = C.block('small crabout');
  C.select('data', { label: 'Data set', options: [['strong', 'Strong positive'], ['weak', 'Weak positive'], ['none', 'No relationship'], ['neg', 'Strong negative'], ['flip', 'One point flips the sign'], ['curve', 'Curved'], ['custom', 'Your own points']] });
  C.checkbox('z', { label: 'Show in z-scores' });
  C.checkbox('rect', { label: 'Draw each point’s rectangle from (<span class="mv">x̄</span>, <span class="mv">ȳ</span>)' });
  C.checkbox('line', { label: 'Show the least-squares line' });
  C.checkbox('add', { label: 'Tap empty space to add a point' });
  C.checkbox('remove', { label: 'Tap a point to remove it' });
  const out = readout(panel);
  const formulas = C.block('crbox');
  const bar = C.buttons();
  C.button('Reset', () => C.reset(), bar);
  C.copyLink(bar);

  // the facts, each with its own small demo
  const factMin = document.getElementById('fact-min');
  const factSwap = document.getElementById('fact-swap');
  const factCurve = document.getElementById('fact-curve');
  const factFlip = document.getElementById('fact-flip');
  C.checkbox('min', { label: 'Measure the time in minutes instead of hours' }, factMin);
  const minLive = h('p', { class: 'small crlive' }, factMin);
  C.checkbox('swap', { label: 'Swap x and y' }, factSwap);
  const swapLive = h('p', { class: 'small crlive' }, factSwap);
  C.button('Show the Curved data', () => { C.set('data', 'curve'); fig.scrollIntoView({ block: 'start' }); }, h('div', { class: 'buttons' }, factCurve));
  C.button('Show the one-point flip', () => { C.set('data', 'flip'); fig.scrollIntoView({ block: 'start' }); }, h('div', { class: 'buttons' }, factFlip));
  const curveR = stats(PRESETS.curve).r;
  h('p', { class: 'small crlive' }, factCurve, `The temperatures rise and fall in a clear arch, yet r = ${fx(curveR, 3)}.`);
  const flipWith = stats(PRESETS.flip).r, flipWithout = stats(PRESETS.flip.slice(0, -1)).r;
  h('p', { class: 'small crlive' }, factFlip, `In One point flips the sign, r = ${fx(flipWithout, 3)} for the first nine students and r = ${fx(flipWith, 3)} once the student at 11.5 hours joins them.`);

  // a preset name means its points untouched (any drag switches to custom), so a link that names a preset loads it
  let points = PRESETS[C.state.data] ? PRESETS[C.state.data].map((p) => p.slice()) : dec(C.state.pts);
  if (PRESETS[C.state.data]) { C.state.ctx = C.state.data; C.state.pts = enc(points); }
  if (points.length < 2) points = PRESETS.strong.map((p) => p.slice());
  let lastData = C.state.data;
  let disp = [];   // the points as drawn, in svg units, for picking
  let frame = null; // the z transform of the last render: means and SDs on screen
  C.onReset = () => { lastData = null; lastPKey = ''; };

  /* ---------- dragging, adding, removing ---------- */
  /* A mouse or pen acts on press: it grabs the nearest point, or adds one on empty space. A touch grabs a point only
     when it starts within TOUCH_PX screen pixels of one, so a swipe anywhere else scrolls the page (the graph keeps
     touch-action: manipulation, explorer.css, and touchstart cancels the scroll only on a point), and a tap on empty
     space (a touch that ends where it started, without scrolling) adds a point when adding is on. */
  let drag = null, tap = null;
  const svg = plot.svg, TOUCH_PX = 26;
  function toScreenData(d) {
    // d is in the plot's data units. In z view it goes back through the z transform fixed when the drag started.
    const f = drag && drag.frame ? drag.frame : frame;
    if (C.state.z && f) return [f.mx + d.x * f.sx, f.my + d.y * f.sy];
    return [d.x, d.y];
  }
  /* Point i moves to (X, Y) in the units on screen, snapped to 0.1 hour and a whole y unit, inside the window. */
  function placeXY(i, X, Y) {
    const ctx = CTX[C.state.ctx];
    let [hh, v] = unview(X, Y, C.state);
    const [h0, h1, v0, v1] = ctx.win, mh = (h1 - h0) * 0.01, mv = (v1 - v0) * 0.01;
    hh = Math.round(Math.min(h1 - mh, Math.max(h0 + mh, hh)) / H_ROUND) * H_ROUND;
    v = Math.round(Math.min(v1 - mv, Math.max(v0 + mv, v)) / V_ROUND) * V_ROUND;
    hh = Math.round(hh * 100) / 100;
    if (i === points.length) points.push([hh, v]); else points[i] = [hh, v];
  }
  const place = (i, d) => placeXY(i, ...toScreenData(d));
  /* The point nearest d (data units) and whether it is close enough to grab: 22 svg units, and at least 22 screen
     pixels for a mouse or TOUCH_PX for a finger when the graph is drawn smaller than its viewBox. */
  function nearest(d, touch) {
    const P = { X: plot.sx(d.x), Y: plot.sy(d.y) };
    const k = svg.getBoundingClientRect().width / plot.W;
    const grab = Math.max(22, k > 0 ? (touch ? TOUCH_PX : 22) / k : 22);
    let best = -1, bd = 1e9;
    disp.forEach((q, i) => { const dd = Math.hypot(q.X - P.X, q.Y - P.Y); if (dd < bd) { bd = dd; best = i; } });
    const inside = d.x >= plot.xmin && d.x <= plot.xmax && d.y >= plot.ymin && d.y <= plot.ymax;
    return { best, near: inside && bd < grab, inside };
  }
  svg.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1 && nearest(plot.toData(e.touches[0]), true).near) e.preventDefault();
  }, { passive: false });
  /* Chrome sends pointerdown before touchstart. A redraw in pointerdown would remove the shape under the finger, and
     the touchstart that follows would never reach the svg to cancel the scroll, so a touch redraws a moment later. */
  const soon = (touch, f) => (touch ? setTimeout(f, 0) : f());
  svg.addEventListener('pointerdown', (e) => {
    const d = plot.toData(e), touch = e.pointerType === 'touch', t = nearest(d, touch);
    if (!t.inside) return;
    if (C.state.remove) {
      if (t.near && points.length > 3) soon(touch, () => { points.splice(t.best, 1); C.state.sel = -1; commit(); });
      return;
    }
    if (t.near) {
      drag = { i: t.best, frame: frame && Object.assign({}, frame) };
      soon(touch, () => C.set('sel', t.best));
    } else if (C.state.add) {
      if (touch) { tap = { x: e.clientX, y: e.clientY, d }; return; } // added on release, if the finger did not move
      drag = { i: points.length, frame: frame && Object.assign({}, frame) };
      place(points.length, d);
      C.state.sel = points.length - 1;
      commit();
    } else return;
    try { svg.setPointerCapture(e.pointerId); } catch (_) { /* older browsers */ }
    e.preventDefault();
  });
  svg.addEventListener('pointermove', (e) => {
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) tap = null;
    if (!drag) return;
    place(drag.i, plot.toData(e));
    commit();
  });
  svg.addEventListener('pointerup', () => {
    if (tap && C.state.add) { place(points.length, tap.d); C.state.sel = points.length - 1; commit(); }
    drag = null; tap = null;
  });
  svg.addEventListener('pointercancel', () => { drag = null; tap = null; });

  /* The keyboard. Tab reaches the graph, N and P pick the next or previous point, and the arrow keys move the picked
     point by 0.1 hour or one y unit (with Shift, by one grid step). The picked point is the one touched last, or the
     first. Tab leaves the graph as usual. */
  svg.setAttribute('tabindex', '0');
  svg.setAttribute('role', 'application');
  const keyPick = () => (C.state.sel >= 0 && C.state.sel < points.length ? C.state.sel : 0);
  function pointWords(i) {
    const nm = names(CTX[C.state.ctx], C.state), [X, Y] = view([points[i]], C.state)[0];
    const unit = (v, a) => (Math.abs(v) === 1 && a.u1 ? a.u1 : a.u);
    return `Point ${i + 1} of ${points.length}, at x = ${fmt(X, 2)} ${unit(X, nm.x)} and y = ${fmt(Y, 2)} ${unit(Y, nm.y)}`;
  }
  svg.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !points.length) return;
    const key = e.key.toLowerCase();
    if (key === 'n' || key === 'p') {
      e.preventDefault();
      C.set('sel', (keyPick() + (key === 'n' ? 1 : points.length - 1)) % points.length);
      said.textContent = pointWords(C.state.sel) + '.';
      return;
    }
    const dir = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] }[key];
    if (!dir) return;
    e.preventDefault();
    const i = keyPick(), ctx = CTX[C.state.ctx], u = factor(C.state);
    const hStep = (e.shiftKey ? ctx.step[0] : H_ROUND) * u, vStep = e.shiftKey ? ctx.step[1] : V_ROUND;
    const [X, Y] = view([points[i]], C.state)[0];
    placeXY(i, X + dir[0] * (C.state.swap ? vStep : hStep), Y + dir[1] * (C.state.swap ? hStep : vStep));
    C.state.sel = i;
    commit();
    said.textContent = pointWords(i) + '.';
  });
  svg.addEventListener('focus', () => render(C.state));
  svg.addEventListener('blur', () => render(C.state));

  function commit() {
    C.state.data = 'custom';
    if (C.inputs.data) C.inputs.data.sync();
    lastData = 'custom';
    C.set('pts', enc(points));
  }

  /* ---------- drawing ---------- */
  function axisTitles(xt, yt) {
    const a = plot.gAxes;
    for (const t of a.querySelectorAll('text[text-anchor="middle"]')) t.setAttribute('y', plot.B + 17);
    for (const t of a.querySelectorAll('text[text-anchor="end"]')) t.setAttribute('x', plot.L - 6);
    svgEl('text', { x: (plot.L + plot.R) / 2, y: plot.H - 6, 'text-anchor': 'middle', class: 'axtitle' }, a).textContent = xt;
    const cy = (plot.T + plot.B) / 2;
    svgEl('text', { x: 15, y: cy, 'text-anchor': 'middle', class: 'axtitle', transform: `rotate(-90 15 ${cy})` }, a).textContent = yt;
  }

  function render(s) {
    if (s.data !== lastData) {
      lastData = s.data;
      if (PRESETS[s.data]) {
        points = PRESETS[s.data].map((p) => p.slice());
        s.sel = -1;
        C.set('ctx', s.data, true);
        C.set('pts', enc(points), true);
      }
    }
    if (!CTX[s.ctx]) C.set('ctx', 'strong', true);
    if (s.sel >= points.length) s.sel = -1;
    const ctx = CTX[s.ctx], nm = names(ctx, s);
    const pts = view(points, s), st = stats(pts), n = pts.length;
    frame = st.ok ? { mx: st.mx, my: st.my, sx: st.sx, sy: st.sy } : null;
    const zv = s.z && st.ok;

    // the window
    if (zv) {
      const big = Math.max(...st.zx.map(Math.abs), ...st.zy.map(Math.abs));
      const L = Math.max(2.8, Math.ceil((big + 0.35) * 2) / 2);
      const t = [];
      for (let v = -Math.floor(L); v <= Math.floor(L); v++) t.push({ v, label: String(v).replace('-', '−') });
      plot.xTicks = t; plot.yTicks = t;
      plot.setWindow(-L, L, -L, L);
      axisTitles(`z-score of ${nm.x.name.toLowerCase()}`, `z-score of ${nm.y.name.toLowerCase()}`);
    } else {
      const W = windowFor(ctx, s);
      plot.xTicks = null; plot.yTicks = null; plot.xStep = W.xs; plot.yStep = W.ys;
      plot.setWindow(W.x[0], W.x[1], W.y[0], W.y[1]);
      axisTitles(`x: ${nm.x.name} (${nm.x.u})`, `y: ${nm.y.name} (${nm.y.u})`);
    }
    plot.clear();
    const at = (i) => (zv ? [st.zx[i], st.zy[i]] : pts[i]);
    const cx = zv ? 0 : st.mx, cy = zv ? 0 : st.my;

    // rectangles first, then the lines, then the points on top
    if (s.rect && st.ok) {
      for (let i = 0; i < n; i++) {
        const [x, y] = at(i), cls = 'crrect ' + (st.prod[i] >= 0 ? 'pos' : 'neg') + (i === s.sel ? ' sel' : '');
        plot.rect(cx, cy, x, y, cls);
      }
    }
    if (st.ok) {
      plot.line(cx, plot.ymin, cx, plot.ymax, 'qline');
      plot.line(plot.xmin, cy, plot.xmax, cy, 'qline');
      if (!zv) {
        plot.text(cx, plot.ymax, 'x̄', 'label halo mvl', { dx: 6, dy: 18 });
        plot.text(plot.xmax, cy, 'ȳ', 'label halo mvl', { dx: -16, dy: -7 });
      }
      // the four quadrant signs: in the corners, or in z-scores (where the line z_y = z_x runs into the corners)
      // beside the vertical axis at the top and the bottom
      const X0 = plot.sx(cx);
      const corner = (left, top, sign) => {
        const x = zv ? Math.min(plot.R - 14, Math.max(plot.L + 14, X0 + (left ? -22 : 22))) : left ? plot.L + 16 : plot.R - 16;
        const t = svgEl('text', { x, y: top ? plot.T + 26 : plot.B - 12, 'text-anchor': 'middle', class: 'qsign ' + (sign > 0 ? 'pos' : 'neg') }, plot.gTop);
        t.textContent = sign > 0 ? '+' : '−';
      };
      corner(false, true, 1); corner(true, false, 1); corner(true, true, -1); corner(false, false, -1);
      if (zv) {
        plot.slopeLine(0, 0, 1, 'sdline');
        plot.slopeLine(0, 0, st.r, 'c3 thick');
      } else if (s.line) plot.slopeLine(st.mx, st.my, st.b, 'c3 thick');
    }
    disp = [];
    for (let i = 0; i < n; i++) {
      const [x, y] = st.ok ? at(i) : pts[i];
      const X = plot.sx(x), Y = plot.sy(y);
      disp.push({ X, Y });
      const sign = st.ok ? (st.prod[i] > 1e-12 ? 'pos' : st.prod[i] < -1e-12 ? 'neg' : 'zero') : 'zero';
      plot.raw('circle', { cx: X, cy: Y, r: 6.5, class: 'crpt ' + sign }, true);
    }
    if (s.sel >= 0 && disp[s.sel]) plot.raw('circle', { cx: disp[s.sel].X, cy: disp[s.sel].Y, r: 12, class: 'selring' }, true);
    else if (disp[0] && svg.matches(':focus-visible')) plot.raw('circle', { cx: disp[0].X, cy: disp[0].Y, r: 12, class: 'selring' }, true);
    plot.svg.setAttribute('aria-label', (st.ok ? `Scatterplot of ${n} points split at the means. r = ${fx(st.r, 3)}. ` : `Scatterplot of ${n} points. `)
      + `${pointWords(s.sel >= 0 && s.sel < n ? s.sel : 0)} is picked. Press N or P to pick the next or previous point, and the arrow keys to move it, with Shift for bigger steps.`);

    gtitle.textContent = zv ? `${nm.y.name} against ${nm.x.name.toLowerCase()}, in z-scores` : `${nm.y.name} against ${nm.x.name.toLowerCase()}`;
    about.textContent = ctx.about;

    // the one-line summary
    if (!st.ok) {
      sum1.textContent = 'Spread the points out in x and in y to compute r.';
    } else {
      let np = 0, sp = 0, sn = 0;
      st.prod.forEach((p) => { if (p > 0) { np++; sp += p; } else sn += p; });
      sum1.innerHTML = `${np} of ${n} points sit in the two + quadrants, and their products add to ${fx(sp, 2)}. The other ${n - np} add to ${fx(sn, 2)}. So r = ${fx(st.sum, 2)} / ${n - 1} = <b>${fx(st.r, 3)}</b>.`;
    }

    // the legend
    let lg = '<span><span class="dotkey pos"></span>z<sub>x</sub>·z<sub>y</sub> > 0 (upper right, lower left)</span>'
      + '<span><span class="dotkey neg"></span>z<sub>x</sub>·z<sub>y</sub> < 0 (upper left, lower right)</span>';
    lg += zv ? '<span><span class="swatch dashkey"></span>the axes, at <span class="mv">x̄</span> and <span class="mv">ȳ</span></span>'
      : '<span><span class="swatch dashkey"></span>the means <span class="mv">x̄</span> and <span class="mv">ȳ</span></span>';
    if (zv) lg += '<span><span class="swatch bg3"></span>least-squares line ẑ<sub>y</sub> = r·z<sub>x</sub></span><span><span class="swatch sdkey"></span>the line z<sub>y</sub> = z<sub>x</sub></span>';
    else if (s.line) lg += '<span><span class="swatch bg3"></span>least-squares line <span class="mv">ŷ</span> = a + bx</span>';
    if (st.ok && st.prod.some((p) => Math.abs(p) <= 1e-12)) lg += '<span><span class="dotkey zero"></span>z<sub>x</sub>·z<sub>y</sub> = 0 (on a dashed line)</span>';
    legend.innerHTML = lg;
    echo.hidden = !s.rect;

    znote.hidden = !zv;
    if (zv) {
      znote.innerHTML = `In z-scores the least-squares line has slope r, so a point 1 SD above <span class="mv">x̄</span> is predicted only r = ${fx(st.r, 2)} SDs above <span class="mv">ȳ</span>. This is regression to the mean. ẑ<sub>y</sub> is the predicted z<sub>y</sub>, and the dashed line z<sub>y</sub> = z<sub>x</sub> shows where the predictions would sit if they did not regress.`;
    }

    drawTable(s, st, pts, nm);
    drawPanel(s, st, nm);
    drawFacts(s, ctx);
    drawPractice(s);
  }

  function drawTable(s, st, pts, nm) {
    const cell = (v, d) => `<td>${fx(v, d)}</td>`;
    const xd = (v) => fmt(v, 2);
    let t = '<table><thead><tr><th>#</th>'
      + `<th>x<br><span class="small">${nm.x.u}</span></th><th>y<br><span class="small">${nm.y.u}</span></th>`
      + '<th>z<sub>x</sub></th><th>z<sub>y</sub></th><th>z<sub>x</sub>·z<sub>y</sub></th></tr></thead><tbody>';
    pts.forEach(([x, y], i) => {
      const cls = [i === s.sel ? 'sel' : '', st.ok ? (st.prod[i] >= 0 ? 'pos' : 'neg') : ''].join(' ').trim();
      t += `<tr data-i="${i}"${cls ? ` class="${cls}"` : ''}><th>${i + 1}</th><td>${xd(x)}</td><td>${xd(y)}</td>`
        + (st.ok ? cell(st.zx[i], 2) + cell(st.zy[i], 2) + `<td class="prod">${fx(st.prod[i], 2)}</td>` : '<td>—</td><td>—</td><td>—</td>')
        + '</tr>';
    });
    t += '</tbody>';
    if (st.ok) {
      const szx = st.zx.reduce((p, q) => p + q, 0), szy = st.zy.reduce((p, q) => p + q, 0);
      t += `<tfoot><tr><th colspan="3">Sum</th>${cell(szx, 2)}${cell(szy, 2)}<td class="prod">${fx(st.sum, 2)}</td></tr></tfoot>`;
    }
    tableWrap.innerHTML = t + '</table>';
    tableNote.innerHTML = st.ok
      ? `r = Σ z<sub>x</sub>·z<sub>y</sub> / (n − 1) = ${fx(st.sum, 3)} / ${st.n - 1} = ${fx(st.r, 3)}. The z-scores in each column add to 0. Sums use the unrounded values, so the rounded rows can be off by 0.01. Tap a row to circle its point.`
      : 'With every x the same, or every y the same, an SD is 0 and the z-scores are not defined.';
  }
  tableWrap.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-i]');
    if (tr) C.set('sel', Number(tr.dataset.i));
  });

  function drawPanel(s, st, nm) {
    if (!st.ok) {
      eq.innerHTML = 'r is not defined';
      out.set([['Points n', String(st.n)]]);
      formulas.innerHTML = '';
      return;
    }
    eq.innerHTML = `r = ${fx(st.r, 3)}`;
    const d3 = (v) => fx(v, 3);
    out.set([
      ['Points n', String(st.n)],
      ['<span class="mv">x̄</span>, mean of x', d3(st.mx)],
      ['s<sub>x</sub>, SD of x', d3(st.sx)],
      ['<span class="mv">ȳ</span>, mean of y', d3(st.my)],
      ['s<sub>y</sub>, SD of y', d3(st.sy)],
      ['Correlation r', d3(st.r)],
    ]);
    const lineTxt = `<span class="mv">ŷ</span> = ${d3(st.a)} ${st.b < 0 ? '−' : '+'} ${d3(Math.abs(st.b))}x`;
    formulas.innerHTML = '<p class="crhead">The least-squares line from r</p>'
      + `<div>b = r · s<sub>y</sub> / s<sub>x</sub> = ${par(d3(st.r), st.r)} · ${d3(st.sy)} / ${d3(st.sx)} ≈ ${d3(st.b)} ${nm.y.u} per ${nm.x.u1}</div>`
      + `<div>a = <span class="mv">ȳ</span> − b · <span class="mv">x̄</span> = ${d3(st.my)} − ${par(d3(st.b), st.b)} · ${d3(st.mx)} ≈ ${d3(st.a)}</div>`
      + `<div>${lineTxt}</div>`;
  }

  function drawFacts(s, ctx) {
    const base = { min: false, swap: s.swap }, inMin = { min: true, swap: s.swap };
    const A = stats(view(points, base)), B = stats(view(points, inMin));
    const hName = ctx.x.toLowerCase(), yName = ctx.y.toLowerCase();
    if (!A.ok) { minLive.textContent = ''; swapLive.textContent = ''; return; }
    const unitsB = (sw, m) => (sw ? `${m ? 'minutes' : 'hours'} per ${ctx.yu1}` : `${ctx.yu} per ${m ? 'minute' : 'hour'}`);
    minLive.innerHTML = `In hours: r = ${fx(A.r, 3)} and b = ${fx(A.b, 3)} ${unitsB(s.swap, false)}. `
      + `In minutes: r = ${fx(B.r, 3)} and b = ${fx(B.b, s.swap ? 3 : 4)} ${unitsB(s.swap, true)}, which is ${fx(A.b, 3)} ${s.swap ? '· 60' : '/ 60'}.`;
    const u = { min: s.min, swap: false }, w = { min: s.min, swap: true };
    const P = stats(view(points, u)), Q = stats(view(points, w));
    const hu = s.min ? 'minute' : 'hour', hus = s.min ? 'minutes' : 'hours';
    swapLive.innerHTML = `Predicting ${yName} from ${hName}: r = ${fx(P.r, 3)} and the slope is ${fx(P.b, 3)} ${ctx.yu} per ${hu}. `
      + `Predicting ${hName} from ${yName}: r = ${fx(Q.r, 3)} and the slope is ${fx(Q.b, 4)} ${hus} per ${ctx.yu1}. `
      + `The second slope is not 1 / ${fx(P.b, 3)} = ${fx(1 / P.b, 4)}. The two slopes multiply to r² = ${fx(P.r * P.r, 3)}.`;
  }

  /* ---------- practice: fill in the missing value ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* Our own everyday contexts. sign is the direction of the relationship. Ranges are [low, high, step] for the
     givens, and xr, yr bound a new x and a prediction so every number stays believable. */
  const PCTX = [
    { id: 'sleep', xs: 'hours of sleep', xu: 'hours', xu1: 'hour', ys: 'reaction time', yu: 'ms', yu1: 'ms', sign: -1,
      intro: 'For a group of students, x is hours of sleep the night before and y is reaction time on a tap test, in milliseconds (ms).',
      xbar: [6, 8, 0.1], sx: [0.8, 1.6, 0.1], ybar: [250, 320, 1], sy: [15, 40, 1], xr: [3, 11], yr: [150, 450] },
    { id: 'study', xs: 'hours of study', xu: 'hours', xu1: 'hour', ys: 'quiz score', yu: 'points', yu1: 'point', sign: 1,
      intro: 'For a class, x is hours of study before a quiz and y is the quiz score, out of 50 points.',
      xbar: [2, 4.5, 0.1], sx: [0.8, 2, 0.1], ybar: [26, 38, 1], sy: [4, 9, 1], xr: [0, 9], yr: [0, 50] },
    { id: 'cocoa', xs: 'high temperature', xu: '°F', xu1: '°F', ys: 'cups sold', yu: 'cups', yu1: 'cup', sign: -1,
      intro: 'On school days in winter, x is the day’s high temperature in degrees Fahrenheit (°F) and y is the number of cups of cocoa sold at the school stand.',
      xbar: [35, 55, 1], sx: [5, 12, 1], ybar: [40, 90, 1], sy: [8, 20, 1], xr: [10, 80], yr: [0, 200] },
    { id: 'commute', xs: 'distance', xu: 'miles', xu1: 'mile', ys: 'trip time', yu: 'minutes', yu1: 'minute', sign: 1,
      intro: 'For students who ride to school, x is the distance from home to school in miles and y is the time of the morning trip in minutes.',
      xbar: [2, 8, 0.1], sx: [1, 3, 0.1], ybar: [12, 30, 1], sy: [3, 9, 1], xr: [0.2, 16], yr: [1, 70] },
    { id: 'phone', xs: 'phone use', xu: 'hours', xu1: 'hour', ys: 'battery left', yu: 'percent', yu1: 'percent', sign: -1,
      intro: 'For a group of phone owners, x is hours of phone use in a day and y is the battery left at 9 p.m., in percent.',
      xbar: [3, 6, 0.1], sx: [0.8, 2, 0.1], ybar: [30, 60, 1], sy: [8, 18, 1], xr: [0.2, 12], yr: [0, 100] },
    { id: 'span', xs: 'height', xu: 'cm', xu1: 'cm', ys: 'arm span', yu: 'cm', yu1: 'cm', sign: 1,
      intro: 'For a group of students, x is height and y is arm span, both in centimetres (cm).',
      xbar: [150, 175, 1], sx: [6, 12, 1], ybar: [150, 175, 1], sy: [6, 12, 1], xr: [120, 210], yr: [120, 210], rmin: 0.7 },
  ];
  const TYPES = {
    1: 'Find b and a from the summary',
    2: 'Predict ŷ with z-scores',
    3: 'Find r from the line',
    4: 'Find the SD of y from the line',
    5: 'Find a from b and the means',
    6: 'Find b from r²',
  };
  const clean = (v) => Math.round(v * 1e6) / 1e6;
  const cents = (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
  const pick = (rng, [lo, hi, step]) => clean(lo + step * Math.floor(rng() * (Math.round((hi - lo) / step) + 1)));
  /* The answer rule the page states: within 0.01, or within 0.1% of the answer when that is larger. */
  const tol = (key) => Math.max(0.01, 0.001 * Math.abs(key));
  function parseAnswer(str) {
    const t = String(str).trim().replace(/[−–]/g, '-').replace(/[,\s]/g, '');
    return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? parseFloat(t) : NaN;
  }
  const accepts = (typed, key) => { const v = parseAnswer(typed); return isFinite(v) && Math.abs(v - key) <= tol(key) + 1e-9; };

  /* One problem from a seed: givens drawn first, answers computed, a draw kept only when every answer is exact to
     the decimals the page asks for and at least 0.25 in size (so an answer 5% off always fails). */
  function makeProblem(seed, want) {
    const rng = mulberry32((seed >>> 0) || 1);
    const type = want >= 1 && want <= 6 ? want : 1 + Math.floor(rng() * 6);
    const ctx = PCTX[Math.floor(rng() * PCTX.length)];
    for (let tries = 0; tries < 20000; tries++) {
      const xbar = pick(rng, ctx.xbar), ybar = pick(rng, ctx.ybar), sy = pick(rng, ctx.sy);
      let sx = pick(rng, ctx.sx);
      if (sx === 1 && tries < 19999) continue; // an SD of exactly 1 makes the division too easy
      if (tries === 19999) sx = 1; // never reached in practice (the self-test counts draws), but it always ends
      // |r| from 0.30 to 0.95 (from 0.3 to 0.9 in tenths when r² is given), or from the context's own floor
      const lo = Math.round((ctx.rmin || 0.3) * 100);
      const r = type === 6 ? ctx.sign * (lo / 10 + Math.floor(rng() * (10 - lo / 10))) / 10 : ctx.sign * (lo + Math.floor(rng() * (96 - lo))) / 100;
      const raw = r * sy / sx;
      if (!cents(raw)) continue;
      const b = Math.round(raw * 100) / 100;
      if (Math.abs(b) < 0.25) continue;
      const a = clean(ybar - b * xbar);
      const G = { xbar, sx, ybar, sy, r, b, a }, P = { seed, type, ctx: ctx.id, tries: tries + 1 };
      if (type === 1) {
        if (Math.abs(a) < 0.25) continue;
        return Object.assign(P, { givens: { xbar, sx, ybar, sy, r }, answers: { b, a }, all: G });
      }
      if (type === 2) {
        const zs = [-2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2], k = zs[Math.floor(rng() * zs.length)];
        const x0 = clean(xbar + k * sx), yhat = clean(ybar + r * k * sy);
        if (x0 < ctx.xr[0] || x0 > ctx.xr[1] || yhat < ctx.yr[0] || yhat > ctx.yr[1] || Math.abs(yhat) < 0.25) continue;
        return Object.assign(P, { givens: { xbar, sx, ybar, sy, r, x0 }, answers: { zx: k, yhat }, all: Object.assign(G, { x0 }) });
      }
      if (type === 3) return Object.assign(P, { givens: { a: Math.round(a * 100) / 100, b, sx, sy }, answers: { r }, all: G });
      if (type === 4) return Object.assign(P, { givens: { a: Math.round(a * 100) / 100, b, r, sx }, answers: { sy }, all: G });
      if (type === 5) {
        if (Math.abs(a) < 0.25) continue;
        return Object.assign(P, { givens: { b, xbar, ybar }, answers: { a }, all: G });
      }
      const r2 = clean(r * r);
      return Object.assign(P, { givens: { r2, sign: ctx.sign, sx, sy }, answers: { r, b }, all: Object.assign(G, { r2 }) });
    }
    return null;
  }

  const MV = (t) => `<span class="mv">${t}</span>`;
  const XBAR = MV('x̄'), YBAR = MV('ȳ'), YHAT = MV('ŷ');
  const n4 = (v) => fmt(v, 4);
  const withU = (v, u, u1) => `${n4(v)} ${Math.abs(v) === 1 && u1 ? u1 : u}`;
  const sds = (v) => `${n4(v)} ${Math.abs(v) === 1 ? 'SD' : 'SDs'}`;
  const lineOf = (a, b) => `${YHAT} = ${n4(a)} ${b < 0 ? '−' : '+'} ${n4(Math.abs(b))}x`;
  const approx = (v) => (cents(v) ? n4(v) : `${n4(v)} ≈ ${fx(v, 2)}`);

  /* Everything shown for a problem: the intro, the givens table, the questions, and the worked steps. */
  function describe(p) {
    const ctx = PCTX.find((c) => c.id === p.ctx), g = p.givens, A = p.all, bu = `${ctx.yu} per ${ctx.xu1}`;
    const rows = [];
    const row = (sym, what, val) => rows.push([sym, what, val]);
    if ('xbar' in g) row(XBAR, `mean ${ctx.xs}`, withU(g.xbar, ctx.xu, ctx.xu1));
    if ('sx' in g) row('s<sub>x</sub>', `SD of ${ctx.xs}`, withU(g.sx, ctx.xu, ctx.xu1));
    if ('ybar' in g) row(YBAR, `mean ${ctx.ys}`, withU(g.ybar, ctx.yu, ctx.yu1));
    if ('sy' in g) row('s<sub>y</sub>', `SD of ${ctx.ys}`, withU(g.sy, ctx.yu, ctx.yu1));
    if ('r' in g) row('r', 'correlation', n4(g.r));
    if ('r2' in g) row('r²', 'share of the spread in y the line explains', n4(g.r2));
    if (p.type === 3 || p.type === 4) row('line', 'least-squares line', lineOf(g.a, g.b));
    else if ('b' in g) row('b', 'slope of the least-squares line', withU(g.b, bu));
    if ('x0' in g) row('x<sub>0</sub>', `a new ${ctx.xs} value`, withU(g.x0, ctx.xu, ctx.xu1));
    let intro = ctx.intro;
    if (p.type === 6) intro += ` In the scatterplot, ${ctx.ys} tends to go ${ctx.sign < 0 ? 'down' : 'up'} as ${ctx.xs} goes up.`;
    if (p.type === 5) intro += ` The least-squares line is ${YHAT} = a + bx.`;
    const qs = [], steps = [];
    const q = (key, label, unit) => qs.push({ key, label, unit });
    let ask;
    if (p.type === 1) {
      ask = `Find the slope b and the intercept a of the least-squares line ${YHAT} = a + bx.`;
      q('b', 'b =', bu); q('a', 'a =', ctx.yu);
      steps.push(`b = r · s<sub>y</sub> / s<sub>x</sub> = ${par(n4(A.r), A.r)} · ${n4(A.sy)} / ${n4(A.sx)} = ${n4(A.b)} ${bu}`);
      steps.push(`a = ${YBAR} − b · ${XBAR} = ${n4(A.ybar)} − ${par(n4(A.b), A.b)} · ${n4(A.xbar)} = ${approx(A.a)} ${ctx.yu}`);
      steps.push(`So the line is ${lineOf(Math.round(A.a * 100) / 100, A.b)}.`);
    } else if (p.type === 2) {
      const k = p.answers.zx, rk = clean(A.r * k);
      ask = `Find the z-score of x<sub>0</sub> and the predicted ${ctx.ys} ${YHAT} at x<sub>0</sub>.`;
      q('zx', 'z-score of x<sub>0</sub> =', ''); q('yhat', `${YHAT} at x<sub>0</sub> =`, ctx.yu);
      steps.push(`z<sub>x</sub> = (x<sub>0</sub> − ${XBAR}) / s<sub>x</sub> = (${n4(A.x0)} − ${n4(A.xbar)}) / ${n4(A.sx)} = ${n4(k)}`);
      steps.push(`ẑ<sub>y</sub> = r · z<sub>x</sub> = ${par(n4(A.r), A.r)} · ${par(n4(k), k)} = ${n4(rk)}`);
      steps.push(`${YHAT} = ${YBAR} + ẑ<sub>y</sub> · s<sub>y</sub> = ${n4(A.ybar)} + ${par(n4(rk), rk)} · ${n4(A.sy)} = ${approx(p.answers.yhat)} ${ctx.yu}`);
      steps.push(`In words: x<sub>0</sub> is ${sds(Math.abs(k))} ${k > 0 ? 'above' : 'below'} ${XBAR}, and ${YHAT} is only ${sds(Math.abs(rk))} ${rk > 0 ? 'above' : 'below'} ${YBAR}. In SDs the prediction sits closer to its mean than x<sub>0</sub> does. That is the regression to the mean.`);
    } else if (p.type === 3) {
      ask = 'Find the correlation r.';
      q('r', 'r =', '');
      steps.push(`b = r · s<sub>y</sub> / s<sub>x</sub>, so r = b · s<sub>x</sub> / s<sub>y</sub>.`);
      steps.push(`r = ${par(n4(A.b), A.b)} · ${n4(A.sx)} / ${n4(A.sy)} = ${n4(A.r)}`);
      steps.push(`r has the same sign as the slope b, and the intercept a is not needed.`);
    } else if (p.type === 4) {
      ask = `Find s<sub>y</sub>, the SD of ${ctx.ys}.`;
      q('sy', 's<sub>y</sub> =', ctx.yu);
      steps.push(`b = r · s<sub>y</sub> / s<sub>x</sub>, so s<sub>y</sub> = b · s<sub>x</sub> / r.`);
      steps.push(`s<sub>y</sub> = ${par(n4(A.b), A.b)} · ${n4(A.sx)} / ${par(n4(A.r), A.r)} = ${n4(A.sy)} ${ctx.yu}`);
      steps.push('An SD is never negative. b and r always share a sign, so the quotient is positive.');
    } else if (p.type === 5) {
      ask = 'Find the intercept a.';
      q('a', 'a =', ctx.yu);
      steps.push(`The least-squares line passes through (${XBAR}, ${YBAR}), so ${YBAR} = a + b · ${XBAR}.`);
      steps.push(`a = ${YBAR} − b · ${XBAR} = ${n4(A.ybar)} − ${par(n4(A.b), A.b)} · ${n4(A.xbar)} = ${approx(A.a)} ${ctx.yu}`);
    } else {
      ask = 'Find the correlation r and the slope b.';
      q('r', 'r =', ''); q('b', 'b =', bu);
      steps.push(`r = ±√(r²) = ±√${n4(A.r2)} = ±${n4(Math.abs(A.r))}`);
      steps.push(`${ctx.ys[0].toUpperCase() + ctx.ys.slice(1)} goes ${ctx.sign < 0 ? 'down' : 'up'} as ${ctx.xs} goes up, so the slope is ${ctx.sign < 0 ? 'negative' : 'positive'}. r always has the sign of b, so r = ${n4(A.r)}.`);
      steps.push(`b = r · s<sub>y</sub> / s<sub>x</sub> = ${par(n4(A.r), A.r)} · ${n4(A.sy)} / ${n4(A.sx)} = ${n4(A.b)} ${bu}`);
    }
    return { intro, rows, ask, qs, steps };
  }

  // the practice block
  const pbox = document.getElementById('practice');
  const pbar = h('div', { class: 'crpbar' }, pbox);
  C.select('ptype', { label: 'Problem type', options: [['any', 'Any type']].concat(Object.entries(TYPES)) }, pbar);
  C.button('New problem', () => C.set('pseed', 1 + Math.floor(Math.random() * 999999)), h('div', { class: 'buttons' }, pbar), 'primary');
  const pcard = h('div', { class: 'crprob' }, pbox);
  let lastPKey = '', current = null;

  function drawPractice(s) {
    const key = `${s.pseed}|${s.ptype}`;
    if (key === lastPKey) return;
    lastPKey = key;
    const seed = Math.max(1, Math.round(s.pseed) || 1);
    current = makeProblem(seed, s.ptype === 'any' ? 0 : Number(s.ptype));
    const D = describe(current);
    pcard.replaceChildren();
    h('p', { class: 'crptype small' }, pcard, `Problem ${seed}: ${TYPES[current.type]}`);
    h('p', null, pcard).innerHTML = D.intro;
    const tw = h('div', { class: 'crgivens' }, pcard);
    tw.innerHTML = '<table><thead><tr><th>Given</th><th>Meaning</th><th>Value</th></tr></thead><tbody>'
      + D.rows.map(([a, b, c]) => `<tr><th>${a}</th><td>${b}</td><td>${c}</td></tr>`).join('') + '</tbody></table>';
    h('p', { class: 'crask' }, pcard).innerHTML = D.ask;
    const form = h('form', { class: 'cranswers' }, pcard);
    form.setAttribute('novalidate', '');
    const fields = D.qs.map((qq, i) => {
      const id = `pa${i}`;
      const row = h('div', { class: 'crarow' }, form);
      h('label', { for: id }, row).innerHTML = qq.label;
      const inp = h('input', { id, class: 'tin', type: 'text', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false' }, row);
      h('span', { class: 'cru' }, row, qq.unit);
      const mark = h('span', { class: 'crmark', 'aria-live': 'polite' }, row);
      return { qq, inp, mark };
    });
    const fb = h('p', { class: 'crfb', 'aria-live': 'polite' }, pcard);
    const btns = h('div', { class: 'buttons' }, form);
    h('button', { type: 'submit', class: 'primary' }, btns, 'Check');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let right = 0, blank = 0;
      for (const f of fields) {
        const key = current.answers[f.qq.key], v = parseAnswer(f.inp.value);
        if (f.inp.value.trim() === '') { blank++; f.mark.textContent = ''; f.mark.className = 'crmark'; continue; }
        if (!isFinite(v)) { f.mark.textContent = 'Type a number'; f.mark.className = 'crmark no'; continue; }
        const ok = accepts(f.inp.value, key);
        if (ok) right++;
        f.mark.textContent = ok ? '✓ Correct' : '✗ Not yet';
        f.mark.className = 'crmark ' + (ok ? 'yes' : 'no');
      }
      fb.textContent = right === fields.length ? 'All correct. Press New problem for another.'
        : blank === fields.length ? 'Type your answers first.'
        : 'Check the formula and the arithmetic, or open the worked solution.';
    });
    const det = h('details', { class: 'crsol' }, pcard);
    h('summary', null, det, 'Show the worked solution');
    const ol = h('ol', null, det);
    for (const st of D.steps) h('li', null, ol).innerHTML = st;
  }

  /* ---------- checks ---------- */
  const textOf = (html) => html.replace(/<[^>]*>/g, '');
  window.__correlationSelfTest = () => {
    const fails = [];
    const near = (got, want, tolr, what) => { if (!(Math.abs(got - want) <= tolr)) fails.push(`${what}: ${got}, expected ${want}`); };
    // numpy on the same presets: np.mean, np.std(ddof=1), np.corrcoef, np.polyfit(x, y, 1)
    const want = {
      strong: { mx: 3.25, sx: 1.8027756377319946, my: 30.75, sy: 8.02411139232025, r: 0.9191037966304577, b: 4.090909090909088, a: 17.45454545454545 },
      flip: { mx: 7.3, sx: 1.7029386365926402, my: 292.2, sy: 28.49483383976042, r: 0.612285205339492, b: 10.245210727969338, a: 217.40996168582365 },
    };
    for (const key of Object.keys(want)) {
      const st = stats(PRESETS[key]);
      for (const k of Object.keys(want[key])) near(st[k], want[key][k], 1e-6, `${key} ${k}`);
    }
    for (const key of Object.keys(PRESETS)) {
      const st = stats(PRESETS[key]);
      // Σ z_x·z_y / (n − 1) against the textbook route Sxy / √(Sxx·Syy)
      near(st.r, st.sxy / Math.sqrt(st.sxx * st.syy), 1e-12, `${key} r from z-scores vs Sxy/√(SxxSyy)`);
      near(st.zx.reduce((p, q) => p + q, 0), 0, 1e-9, `${key} Σz_x`);
      near(st.zy.reduce((p, q) => p + q, 0), 0, 1e-9, `${key} Σz_y`);
      near(st.my - st.b * st.mx, st.a, 1e-9, `${key} the line misses (x̄, ȳ)`);
      // the unit demo: minutes keep r and divide b by 60, and a stays put
      const hrs = stats(view(PRESETS[key], { min: false, swap: false })), mins = stats(view(PRESETS[key], { min: true, swap: false }));
      near(mins.r, hrs.r, 1e-12, `${key} r in minutes`);
      near(mins.b, hrs.b / 60, 1e-12, `${key} b in minutes`);
      near(mins.a, hrs.a, 1e-9, `${key} a in minutes`);
      // swapping x and y keeps r and gives the slope r·s_x/s_y in the original names
      const sw = stats(view(PRESETS[key], { min: false, swap: true }));
      near(sw.r, hrs.r, 1e-12, `${key} r swapped`);
      near(sw.b, hrs.r * hrs.sx / hrs.sy, 1e-12, `${key} slope swapped`);
      near(sw.b * hrs.b, hrs.r * hrs.r, 1e-12, `${key} the two slopes multiply to r²`);
    }
    if (!(stats(PRESETS.flip).r > 0 && stats(PRESETS.flip.slice(0, -1)).r < 0)) fails.push('flip: the last point does not flip the sign of r');
    if (!(Math.abs(stats(PRESETS.curve).r) < 0.1)) fails.push('curve: r is not near 0');
    // the practice problems: 100 seeds of every type
    let count = 0, maxTries = 0;
    for (let type = 1; type <= 6; type++) {
      for (let seed = 1; seed <= 100; seed++) {
        const p = makeProblem(seed * 7919 + type, type), tag = `type ${type} seed ${seed * 7919 + type}`;
        if (!p) { fails.push(`${tag}: no problem`); continue; }
        count++;
        maxTries = Math.max(maxTries, p.tries);
        const g = p.givens, A = p.answers, all = p.all, E = 1e-9;
        if (type === 1) {
          near(A.b, g.r * g.sy / g.sx, E, `${tag} b`);
          near(A.a, g.ybar - A.b * g.xbar, E, `${tag} a`);
          near(A.a + A.b * g.xbar, g.ybar, E, `${tag} ŷ(x̄)`);
        } else if (type === 2) {
          near(A.zx, (g.x0 - g.xbar) / g.sx, E, `${tag} z_x`);
          near(A.yhat, g.ybar + g.r * A.zx * g.sy, E, `${tag} ŷ by z-scores`);
          const b = g.r * g.sy / g.sx, a = g.ybar - b * g.xbar;
          near(A.yhat, a + b * g.x0, E, `${tag} ŷ by the line`);
        } else if (type === 3) {
          near(A.r, g.b * g.sx / g.sy, E, `${tag} r`);
          if (Math.abs(A.r) > 1) fails.push(`${tag}: |r| > 1`);
        } else if (type === 4) {
          near(A.sy, g.b * g.sx / g.r, E, `${tag} s_y`);
          if (!(A.sy > 0)) fails.push(`${tag}: s_y not positive`);
        } else if (type === 5) {
          near(A.a, g.ybar - g.b * g.xbar, E, `${tag} a`);
        } else {
          near(Math.abs(A.r), Math.sqrt(g.r2), E, `${tag} |r|`);
          if (Math.sign(A.r) !== g.sign) fails.push(`${tag}: r has the wrong sign`);
          near(A.b, A.r * g.sy / g.sx, E, `${tag} b`);
        }
        if (!(Math.abs(all.r) >= 0.3 && Math.abs(all.r) <= 0.95)) fails.push(`${tag}: r = ${all.r} outside ±[0.3, 0.95]`);
        for (const [k, key] of Object.entries(A)) {
          if (Math.abs(key) < 0.25) fails.push(`${tag}: answer ${k} = ${key} is under 0.25`);
          const r2 = Math.round(key * 100) / 100;
          if (!accepts(String(key), key)) fails.push(`${tag}: the key ${k} = ${key} is refused`);
          if (!accepts(r2.toFixed(2), key)) fails.push(`${tag}: the rounded key ${r2.toFixed(2)} is refused`);
          if (!accepts(r2.toFixed(2).replace('-', '−'), key)) fails.push(`${tag}: the rounded key with a true minus sign is refused`);
          if (accepts(String(key * 1.05), key)) fails.push(`${tag}: ${k} 5% high is accepted`);
          if (accepts(String(key * 0.95), key)) fails.push(`${tag}: ${k} 5% low is accepted`);
        }
        if (JSON.stringify(makeProblem(seed * 7919 + type, type)) !== JSON.stringify(p)) fails.push(`${tag}: the seed does not reproduce the problem`);
        const D = describe(p), words = [D.intro, D.ask, ...D.steps, ...D.rows.flat(), ...D.qs.map((x) => x.label + x.unit)].map(textOf).join(' ');
        if (words.includes(';')) fails.push(`${tag}: a semicolon in the text`);
        if (/NaN|undefined|Infinity/.test(words)) fails.push(`${tag}: a broken number in the text`);
      }
    }
    if (count < 500) fails.push(`only ${count} problems checked`);
    if (maxTries > 5000) fails.push(`a problem took ${maxTries} draws`);
    if (accepts('', 1) || accepts('abc', 1) || accepts('1.2.3', 1)) fails.push('the checker accepts text that is not a number');
    const pageText = document.querySelector('main').textContent;
    if (pageText.includes(';')) fails.push(`a semicolon on the page: ${pageText.slice(Math.max(0, pageText.indexOf(';') - 60), pageText.indexOf(';') + 20)}`);
    return fails;
  };
  /* n problems cycling through the six types, for the Python cross-check. */
  window.__correlationProblems = (n) => Array.from({ length: n }, (_, i) => {
    const p = makeProblem(1000 + 37 * i, 1 + (i % 6));
    return { seed: p.seed, type: p.type, ctx: p.ctx, givens: p.givens, answers: p.answers };
  });
  window.__correlationStats = (key) => { const st = stats(PRESETS[key]); return { mx: st.mx, sx: st.sx, my: st.my, sy: st.sy, r: st.r, b: st.b, a: st.a }; };

  render(C.state);
})();
