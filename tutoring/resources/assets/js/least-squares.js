/* Least squares made literal: residuals drawn as squares, total area vs the minimum, with an
   outlier-resistant comparison line (least absolute deviations) and a residual plot.
   AP notation throughout: ŷ = a + bx, a the intercept, b the slope, residual = y − ŷ.
   Pivot mode forces your line through (x̄, ȳ) and draws SSE against b, a parabola with its lowest point at the
   least-squares slope. The influence comparison refits the line without one point: the point you touched last,
   or, until you touch one, the point farthest from x̄ (the one with the most pull). One Controls object holds
   every setting, so Copy link reproduces the whole view. window.__leastSquaresSelfTest() returns the failures
   (an empty array is a pass). */
(function () {
  'use strict';
  const { Controls, Plot, fmt, readout, h, niceStep } = window.Explorer;

  const XA = 1, XB = 9;          // the two handles of your line sit at these x values
  const LO = 0, HI = 10;
  const BMIN = -4, BMAX = 4;     // the slope slider in pivot mode
  const PRESETS = {
    linear: [[1, 2.1], [2, 2.9], [3, 4.4], [4, 4.1], [5, 5.6], [6, 5.7], [7, 7.4], [8, 7.5], [9, 8.8]],
    outlier: [[1, 2.1], [2, 2.9], [3, 4.4], [4, 4.1], [5, 5.6], [6, 5.7], [7, 7.4], [8, 1.2], [9, 8.8]],
    far: [[1.2, 2.3], [1.7, 3.0], [2.3, 3.1], [2.8, 4.0], [3.4, 4.2], [3.9, 5.1], [4.5, 5.0], [5.0, 6.0], [9.5, 2.5]],
    none: [[1, 6.5], [2, 3.1], [3, 7.9], [4, 4.6], [5, 2.4], [6, 6.2], [7, 3.8], [8, 7.1], [9, 5.0]],
    curve: [[1, 8.2], [2, 5.4], [3, 3.6], [4, 2.5], [5, 2.1], [6, 2.4], [7, 3.3], [8, 5.0], [9, 7.6]],
    few: [[2, 3], [5, 7], [8, 6]],
  };

  const enc = (pts) => pts.map(([x, y]) => `${x.toFixed(1)}_${y.toFixed(1)}`).join('~');
  function dec(s) {
    const out = [];
    for (const part of String(s || '').split('~')) {
      const [x, y] = part.split('_').map(Number);
      if (isFinite(x) && isFinite(y)) out.push([clamp(x), clamp(y)]);
    }
    return out;
  }
  function clamp(v) { return Math.min(HI - 0.2, Math.max(LO + 0.2, v)); }
  const round2 = (v) => Math.round(v * 100) / 100;
  const clampB = (v) => Math.min(BMAX, Math.max(BMIN, v));

  /* The least-squares line ŷ = c + m·x (m is b, c is a) with every number the page shows. */
  function ols(pts) {
    const n = pts.length;
    if (n < 2) return null;
    let sx = 0, sy = 0;
    for (const [x, y] of pts) { sx += x; sy += y; }
    const mx = sx / n, my = sy / n;
    let sxx = 0, sxy = 0, syy = 0;
    for (const [x, y] of pts) { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); syy += (y - my) ** 2; }
    if (sxx < 1e-12) return null;
    const m = sxy / sxx, c = my - m * mx;
    const r = syy > 1e-12 ? sxy / Math.sqrt(sxx * syy) : NaN;
    const sdx = Math.sqrt(sxx / (n - 1)), sdy = Math.sqrt(syy / (n - 1));
    // s from the closed form SSE = Syy − b·Sxy, a different route from summing the squared residuals
    const s = n > 2 ? Math.sqrt(Math.max(0, syy - m * sxy) / (n - 2)) : NaN;
    return { n, m, c, mx, my, r, sxx, sxy, syy, sdx, sdy, s };
  }
  /* What Snap aims for: a is the intercept, b the slope. */
  const bestLine = (pts) => { const f = ols(pts); return f ? { a: f.c, b: f.m } : null; };

  /* Least absolute deviations by iteratively reweighted least squares. */
  function lad(pts) {
    let fit = ols(pts);
    if (!fit) return null;
    for (let it = 0; it < 80; it++) {
      let sw = 0, swx = 0, swy = 0;
      const w = pts.map(([x, y]) => 1 / Math.max(Math.abs(y - (fit.c + fit.m * x)), 1e-4));
      pts.forEach(([x, y], i) => { sw += w[i]; swx += w[i] * x; swy += w[i] * y; });
      const mx = swx / sw, my = swy / sw;
      let sxx = 0, sxy = 0;
      pts.forEach(([x, y], i) => { sxx += w[i] * (x - mx) ** 2; sxy += w[i] * (x - mx) * (y - my); });
      if (sxx < 1e-12) break;
      const m = sxy / sxx;
      fit = { m, c: my - m * mx };
    }
    return fit;
  }

  const sse = (pts, m, c) => pts.reduce((s, [x, y]) => s + (y - (c + m * x)) ** 2, 0);
  const residSum = (pts, m, c) => pts.reduce((s, [x, y]) => s + (y - (c + m * x)), 0);
  /* SSE of the line through (x̄, ȳ) with slope b: Syy − 2b·Sxy + b²·Sxx, a parabola in b. */
  const sseB = (fit, b) => fit.syy - 2 * b * fit.sxy + b * b * fit.sxx;
  /* A fixed number of decimals, a true minus sign, and no −0.00. */
  const fx = (v, d) => (!isFinite(v) ? '—' : (Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : v).toFixed(d).replace('-', '−'));
  const lineTxt = (m, c) => `ŷ = ${fx(c, 2)} ${m < 0 ? '−' : '+'} ${fx(Math.abs(m), 2)}x`;
  /* The point with the most pull: the one farthest from x̄. */
  function farthest(pts, mx) {
    let best = 0;
    pts.forEach(([x], i) => { if (Math.abs(x - mx) > Math.abs(pts[best][0] - mx)) best = i; });
    return best;
  }

  const fig = document.getElementById('fig');
  const panel = document.getElementById('panel');
  const plot = new Plot(fig, { width: 560, height: 560, xmin: LO, xmax: HI, ymin: LO, ymax: HI, pad: { l: 30, r: 12, t: 12, b: 26 }, xStep: 1, yStep: 1, label: 'Scatter plot with your line and its residual squares' });
  const legend = h('div', { class: 'legend' }, fig);
  const said = h('p', { class: 'vh', 'aria-live': 'polite' }, fig); // what a key press did, for a screen reader
  h('p', { class: 'vh', id: 'ls-keys' }, fig, 'Press N or P to pick the next or previous point, and the arrow keys to move it, with Shift for bigger steps. The sliders move your line.');

  /* SSE against the slope b, for lines through (x̄, ȳ). Shown in pivot mode. */
  const sseWrap = h('div', { class: 'ssewrap' }, fig);
  h('p', { class: 'lsqtitle' }, sseWrap).innerHTML = 'SSE for each slope b of a line through (<span class="mv">x̄</span>, <span class="mv">ȳ</span>)';
  const ssePlot = new Plot(sseWrap, { width: 560, height: 260, xmin: -1, xmax: 1, ymin: 0, ymax: 1, pad: { l: 46, r: 12, t: 14, b: 26 }, label: 'Graph of SSE against the slope b of your line' });
  h('div', { class: 'legend' }, sseWrap).innerHTML = '<span><span class="swatch bg2"></span>SSE</span><span><span class="swatch bg1"></span>your slope b</span><span><span class="swatch bg3"></span>least-squares slope</span>';
  h('p', { class: 'small' }, sseWrap, 'SSE is a parabola in b, so it has exactly one lowest point, at the least-squares slope.');

  const rplotWrap = h('div', null, fig);
  const rplot = new Plot(rplotWrap, { width: 560, height: 190, xmin: LO, xmax: HI, ymin: -4, ymax: 4, pad: { l: 30, r: 12, t: 12, b: 26 }, xStep: 1, yStep: 2, label: 'Residual plot for your line' });
  h('p', { class: 'small' }, rplotWrap, 'Residual plot for your line: each point\'s residual (actual − predicted) against x.');

  const C = new Controls(panel, { data: 'linear', pts: enc(PRESETS.linear), y1: 3, y2: 6, piv: false, b: 0.38, sq: true, best: false, wo: false, sel: -1, lad: false, means: false, resid: true, remove: false, add: !(window.matchMedia && matchMedia('(pointer: coarse)').matches) }, render);
  const eq = C.block('eq');
  eq.setAttribute('aria-live', 'polite');
  const meter = C.block('meter');
  const status = C.block('status');
  C.select('data', { label: 'Data set', options: [['linear', 'Roughly linear'], ['outlier', 'One outlier'], ['far', 'One far point in x'], ['none', 'No relationship'], ['curve', 'Curved'], ['few', 'Three points'], ['custom', 'Your own points']] });
  const sY1 = C.slider('y1', { label: `Your line at x = ${XA}`, min: LO, max: HI, step: 0.01 });
  const sY2 = C.slider('y2', { label: `Your line at x = ${XB}`, min: LO, max: HI, step: 0.01 });
  const sB = C.slider('b', { label: 'Slope b of your line', min: BMIN, max: BMAX, step: 0.01 });
  C.checkbox('piv', { label: 'Rotate my line about (x̄, ȳ)' });
  C.checkbox('sq', { label: 'Draw residuals as squares' });
  C.checkbox('best', { label: 'Show the least-squares line' });
  C.checkbox('wo', { label: 'Compare: the least-squares line without the circled point' });
  C.checkbox('lad', { label: 'Compare: least absolute deviations' });
  C.checkbox('means', { label: 'Show the point of means (x̄, ȳ)' });
  C.checkbox('resid', { label: 'Show the residual plot' });
  C.checkbox('add', { label: 'Tap empty space to add a point' });
  C.checkbox('remove', { label: 'Tap a point to remove it' });
  const table = C.block('lsqtable');
  const out = readout(panel);
  const formulas = C.block('lsqbox');
  const infl = C.block('lsqbox');
  const bar = C.buttons();
  C.button('Snap my line to best fit', () => {
    const f = ols(points);
    if (!f) return;
    if (C.state.piv) { C.set('b', clampB(round2(f.m))); return; }
    C.set('y1', round2(f.c + f.m * XA), true);
    C.set('y2', round2(f.c + f.m * XB));
  }, bar, 'primary');
  const bar2 = C.buttons();
  C.button('Reset', () => C.reset(), bar2);
  C.copyLink(bar2);

  let points = dec(C.state.pts);
  if (points.length === 0) points = PRESETS.linear.slice();
  let lastData = C.state.data;
  let lastPiv = C.state.piv;
  let hSide = 1; // which side of (x̄, ȳ) the pivot handle sits on
  C.onReset = () => { lastData = null; lastPiv = C.defaults.piv; hSide = 1; };

  /* The rotating handle: 3 units from (x̄, ȳ) along your line, moved closer or to the other side if that is off the graph. */
  function pivotHandle(fit, b) {
    const u = 1 / Math.sqrt(1 + b * b);
    for (const d of [3, 2, 1.2]) {
      for (const side of [hSide, -hSide]) {
        const x = fit.mx + side * d * u, y = fit.my + side * d * b * u;
        if (x > LO + 0.3 && x < HI - 0.3 && y > LO + 0.3 && y < HI - 0.3) return { x, y };
      }
    }
    return { x: fit.mx + hSide * u, y: fit.my + hSide * b * u };
  }

  /* Dragging: handles first, then the nearest point, else add a point where you tapped. A mouse or pen acts on press.
     A touch grabs a handle or a point only when it starts within TOUCH_PX screen pixels of one, so a swipe anywhere
     else scrolls the page (the graph keeps touch-action: manipulation, explorer.css, and touchstart cancels the scroll
     only on a handle or a point), and a tap on empty space (a touch that ends where it started, without scrolling)
     adds a point when adding is on. */
  let drag = null, tap = null;
  const svg = plot.svg, TOUCH_PX = 26;
  const px = (p) => ({ X: plot.sx(p[0]), Y: plot.sy(p[1]) });
  /* What a press at d (data units) would take: a handle, else the nearest point when it is close enough. The grab
     radius is 18 graph units, and at least 22 screen pixels (TOUCH_PX for a finger) on a small screen. */
  function hitTest(d, touch) {
    const inside = !(d.x < LO || d.x > HI || d.y < LO || d.y > HI);
    const P = { X: plot.sx(d.x), Y: plot.sy(d.y) };
    const dist = (q) => Math.hypot(q.X - P.X, q.Y - P.Y);
    const k = svg.getBoundingClientRect().width / plot.W;
    const grab = Math.max(18, k > 0 ? (touch ? TOUCH_PX : 22) / k : 18);
    const fit = ols(points);
    let handles;
    if (C.state.piv && fit) {
      const hp = pivotHandle(fit, C.state.b);
      handles = [{ kind: 'P', dd: dist(px([hp.x, hp.y])) }];
    } else handles = [{ kind: 'A', dd: dist(px([XA, C.state.y1])) }, { kind: 'B', dd: dist(px([XB, C.state.y2])) }];
    let best = -1, bd = 1e9;
    points.forEach((p, i) => { const dd = dist(px(p)); if (dd < bd) { bd = dd; best = i; } });
    const hit = C.state.remove ? null : handles.filter((q) => q.dd < grab && q.dd <= bd).sort((p, q) => p.dd - q.dd)[0];
    return { inside, handle: hit ? hit.kind : null, best, near: bd < grab };
  }
  svg.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    const t = hitTest(plot.toData(e.touches[0]), true);
    if (t.inside && (t.handle || t.near)) e.preventDefault();
  }, { passive: false });
  /* Chrome sends pointerdown before touchstart. A redraw in pointerdown would remove the shape under the finger, and
     the touchstart that follows would never reach the svg to cancel the scroll, so a touch redraws a moment later. */
  const soon = (touch, f) => (touch ? setTimeout(f, 0) : f());
  svg.addEventListener('pointerdown', (e) => {
    const d = plot.toData(e), touch = e.pointerType === 'touch', t = hitTest(d, touch);
    if (!t.inside) return;
    if (C.state.remove) {
      if (t.near && points.length > 2) soon(touch, () => { points.splice(t.best, 1); C.state.sel = -1; commit(); });
      return;
    }
    if (t.handle) drag = { kind: t.handle };
    else if (t.near) { drag = { kind: 'pt', i: t.best }; if (C.state.sel !== t.best) soon(touch, () => C.set('sel', t.best)); }
    else if (C.state.add) {
      if (touch) { tap = { x: e.clientX, y: e.clientY, d }; return; } // added on release, if the finger did not move
      points.push([clamp(d.x), clamp(d.y)]); C.state.sel = points.length - 1; drag = { kind: 'pt', i: points.length - 1 }; commit();
    } else return;
    try { svg.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    e.preventDefault();
  });
  svg.addEventListener('pointermove', (e) => {
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) tap = null;
    if (!drag) return;
    const d = plot.toData(e);
    if (drag.kind === 'A') C.set('y1', Math.round(Math.min(HI, Math.max(LO, d.y)) * 20) / 20);
    else if (drag.kind === 'B') C.set('y2', Math.round(Math.min(HI, Math.max(LO, d.y)) * 20) / 20);
    else if (drag.kind === 'P') {
      const fit = ols(points);
      if (!fit) return;
      const dx = d.x - fit.mx, dy = d.y - fit.my;
      if (Math.abs(dx) < 0.15) return; // straight above or below (x̄, ȳ): the slope is too steep to read
      hSide = dx > 0 ? 1 : -1;
      C.set('b', clampB(round2(dy / dx)));
    } else { points[drag.i] = [Math.round(clamp(d.x) * 10) / 10, Math.round(clamp(d.y) * 10) / 10]; commit(); }
  });
  svg.addEventListener('pointerup', () => {
    if (tap && C.state.add) { points.push([Math.round(clamp(tap.d.x) * 10) / 10, Math.round(clamp(tap.d.y) * 10) / 10]); C.state.sel = points.length - 1; commit(); }
    drag = null; tap = null;
  });
  svg.addEventListener('pointercancel', () => { drag = null; tap = null; });

  /* The keyboard. Tab reaches the graph, N and P pick the next or previous point, and the arrow keys move the picked
     point by 0.1 (with Shift, by 1). The picked point is the one touched last, or the first. Your line moves with its
     sliders. Tab leaves the graph as usual. */
  svg.setAttribute('tabindex', '0');
  svg.setAttribute('role', 'application');
  svg.setAttribute('aria-describedby', 'ls-keys');
  const keyPick = () => (C.state.sel >= 0 && C.state.sel < points.length ? C.state.sel : 0);
  const pointWords = (i) => `Point ${i + 1} of ${points.length}, at (${fmt(points[i][0], 1)}, ${fmt(points[i][1], 1)})`;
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
    const i = keyPick(), st = e.shiftKey ? 1 : 0.1;
    points[i] = [Math.round(clamp(points[i][0] + dir[0] * st) * 10) / 10, Math.round(clamp(points[i][1] + dir[1] * st) * 10) / 10];
    C.state.sel = i;
    commit();
    said.textContent = `${pointWords(i)}. SSE of your line ${fx(lastSse.mine, 2)}, smallest possible ${fx(lastSse.min, 2)}.`;
  });
  svg.addEventListener('focus', () => render(C.state));
  svg.addEventListener('blur', () => render(C.state));
  let lastSse = { mine: NaN, min: NaN };

  function commit() {
    C.state.data = 'custom';
    if (C.inputs.data) C.inputs.data.sync();
    lastData = 'custom';
    C.set('pts', enc(points));
  }

  function setLegend(s) {
    let t = '<span><span class="swatch bg1"></span>your line</span>'
      + `<span><span class="swatch bg2"></span>${s.sq ? 'residual squares' : 'residuals'}</span>`;
    if (s.best || s.wo) t += '<span><span class="swatch bg3"></span>least-squares line</span>';
    if (s.wo) t += '<span><span class="swatch bgfg"></span>least-squares line without the circled point</span>';
    if (s.lad) t += '<span><span class="swatch bg4"></span>least absolute deviations</span>';
    legend.innerHTML = t;
  }

  function drawSse(s, fit, b) {
    const w = Math.max(1, Math.ceil((Math.abs(b - fit.m) + 0.3) * 2) / 2);
    const lo = fit.m - w, hi = fit.m + w;
    const ymax = Math.max(sseB(fit, lo), sseB(fit, hi), 1e-6) * 1.08;
    ssePlot.xStep = niceStep(hi - lo, 6);
    ssePlot.yStep = niceStep(ymax, 4);
    ssePlot.setWindow(lo, hi, 0, ymax);
    // the y labels sit at the left edge, even when b = 0 is inside the window
    for (const t of ssePlot.gAxes.querySelectorAll('text[text-anchor="end"]')) t.setAttribute('x', ssePlot.L - 5);
    ssePlot.clear();
    const min = sseB(fit, fit.m);
    ssePlot.fn((v) => sseB(fit, v), 'c2 thin');
    ssePlot.line(fit.m, 0, fit.m, min, 'c3 thin dash', true);
    ssePlot.dot(fit.m, min, 'f3', 6);
    ssePlot.text(fit.m, min, `b = ${fx(fit.m, 3)}`, 'label lab3 halo', { dy: -12, anchor: 'middle' });
    ssePlot.line(b, 0, b, sseB(fit, b), 'c1 thin', true);
    ssePlot.dot(b, sseB(fit, b), 'f1', 7);
  }

  function render(s) {
    if (s.data !== lastData) {
      lastData = s.data;
      if (PRESETS[s.data]) {
        points = PRESETS[s.data].map((p) => p.slice());
        s.sel = -1;
        C.set('pts', enc(points), true);
      }
    }
    if (s.sel >= points.length) s.sel = -1;
    const fit = ols(points);
    const free = { m: (s.y2 - s.y1) / (XB - XA) };
    free.c = s.y1 - free.m * XA;
    if (s.piv !== lastPiv) {
      // turning pivot on keeps your slope, turning it off leaves the handles on the line you had
      if (s.piv && fit) C.set('b', clampB(round2(free.m)), true);
      else if (!s.piv && lastPiv && fit) {
        const c0 = fit.my - s.b * fit.mx;
        C.set('y1', round2(c0 + s.b * XA), true);
        C.set('y2', round2(c0 + s.b * XB), true);
        free.m = (s.y2 - s.y1) / (XB - XA); free.c = s.y1 - free.m * XA;
      }
      lastPiv = s.piv;
    }
    const piv = s.piv && fit;
    const m = piv ? s.b : free.m, c = piv ? fit.my - s.b * fit.mx : free.c;
    sY1.input.parentNode.hidden = !!piv;
    sY2.input.parentNode.hidden = !!piv;
    sB.input.parentNode.hidden = !piv;
    const mine = sse(points, m, c);
    const min = fit ? sse(points, fit.m, fit.c) : NaN;
    lastSse = { mine, min };

    plot.clear();
    // squares first so the points sit on top
    for (const [x, y] of points) {
      const yh = c + m * x;
      if (s.sq) {
        const side = Math.abs(plot.sy(y) - plot.sy(yh));
        const X = plot.sx(x);
        const left = X + side > plot.R ? X - side : X;
        plot.raw('rect', { x: left, y: Math.min(plot.sy(y), plot.sy(yh)), width: side, height: side, class: 'sq' });
      }
      plot.line(x, y, x, yh, 'resid');
    }
    if ((s.best || s.wo) && fit) plot.slopeLine(fit.mx, fit.my, fit.m, 'c3 thick');
    let sel = -1, woFit = null;
    if (s.wo && fit) {
      sel = s.sel >= 0 ? s.sel : farthest(points, fit.mx);
      woFit = ols(points.filter((_, i) => i !== sel));
      if (woFit) plot.slopeLine(woFit.mx, woFit.my, woFit.m, 'without');
    }
    let ladFit = null;
    if (s.lad) { ladFit = lad(points); if (ladFit) plot.slopeLine(0, ladFit.c, ladFit.m, 'c4 thin dash'); }
    plot.slopeLine(0, c, m, 'curve');
    if (s.means && fit) {
      plot.line(fit.mx, LO, fit.mx, HI, 'map');
      plot.line(LO, fit.my, HI, fit.my, 'map');
      plot.dot(fit.mx, fit.my, 'f3', 6);
      plot.text(fit.mx, fit.my, '(x̄, ȳ)', 'label', { dx: 8, dy: -8 });
    }
    for (const p of points) plot.raw('circle', { cx: plot.sx(p[0]), cy: plot.sy(p[1]), r: 6, class: 'pt' }, true);
    if (sel >= 0) plot.raw('circle', { cx: plot.sx(points[sel][0]), cy: plot.sy(points[sel][1]), r: 12, class: 'selring' }, true);
    // the point the arrow keys move, ringed while the graph has keyboard focus
    const kp = s.sel >= 0 && s.sel < points.length ? s.sel : 0;
    if (points.length && svg.matches(':focus-visible')) plot.raw('circle', { cx: plot.sx(points[kp][0]), cy: plot.sy(points[kp][1]), r: 16, class: 'selring' }, true);
    svg.setAttribute('aria-label', 'Scatter plot with your line and its residual squares');
    if (piv) {
      const hp = pivotHandle(fit, s.b);
      plot.raw('circle', { cx: plot.sx(fit.mx), cy: plot.sy(fit.my), r: 6, class: 'pivot' }, true);
      plot.dot(hp.x, hp.y, 'f1 handle', 9);
    } else {
      plot.dot(XA, s.y1, 'f1 handle', 9);
      plot.dot(XB, s.y2, 'f1 handle', 9);
    }
    setLegend(s);

    sseWrap.hidden = !piv;
    if (piv) drawSse(s, fit, s.b);

    rplotWrap.hidden = !s.resid;
    if (s.resid) {
      const res = points.map(([x, y]) => [x, y - (c + m * x)]);
      const lim = Math.max(2, ...res.map(([, r]) => Math.abs(r))) * 1.15;
      rplot.yStep = lim > 6 ? 2 : 1;
      rplot.setWindow(LO, HI, -lim, lim);
      rplot.clear();
      for (const [x, r] of res) { rplot.line(x, 0, x, r, 'resid'); rplot.dot(x, r, 'f2', 5); }
    }

    eq.innerHTML = `<span class="c1t">Your line:</span> ${lineTxt(m, c)}`
      + (fit ? `<div class="eqsub"><span class="c3t">Least-squares line:</span> ${lineTxt(fit.m, fit.c)}</div>` : '');
    const top = Math.max(mine, min || 0, 1e-9);
    meter.innerHTML = `<div class="mrow">Your squares<div class="mbar" style="width:${(mine / top) * 100}%"></div></div>` +
      `<div class="mrow">Smallest possible<div class="mbar best" style="width:${((min || 0) / top) * 100}%"></div></div>`;
    const gap = fit ? (mine - min) / Math.max(min, 1e-9) : NaN;
    if (!fit) { status.textContent = 'Add points spread out in x to fit a line.'; status.className = 'status'; }
    else if (gap < 0.01) { status.textContent = 'That is the least-squares line: no other line has a smaller total.'; status.className = 'status good'; }
    else { status.textContent = `Your total is ${fmt(gap * 100, 0)}% above the minimum.`; status.className = 'status'; }

    /* Your line beside the least-squares line, row by row. */
    const cell = (v) => `<td>${v}</td>`;
    const trs = [
      ['a (intercept)', fx(c, 3), fit ? fx(fit.c, 3) : '—'],
      ['b (slope)', fx(m, 3), fit ? fx(fit.m, 3) : '—'],
      ['SSE', fx(mine, 2), fit ? fx(min, 2) : '—'],
      ['Sum of residuals', fx(residSum(points, m, c), 2), fit ? fx(residSum(points, fit.m, fit.c), 2) : '—'],
    ];
    table.innerHTML = '<table><thead><tr><th></th><th class="c1t">Your line</th><th class="c3t">Least squares</th></tr></thead><tbody>'
      + trs.map(([k, a, b]) => `<tr><th>${k}</th>${cell(a)}${cell(b)}</tr>`).join('') + '</tbody></table>';

    const rows = [['Points n', String(points.length)]];
    if (fit) {
      rows.push(['Correlation r', fx(fit.r, 3)]);
      rows.push(['r²', fx(fit.r * fit.r, 3)]);
      rows.push(['s, the SD of the residuals', fx(fit.s, 3)]);
    }
    if (ladFit) rows.push(['<span class="c4t">LAD line</span>', lineTxt(ladFit.m, ladFit.c)]);
    out.set(rows);

    formulas.hidden = !fit;
    if (fit) {
      const n3 = (v) => fx(v, 3);
      const yAtMean = fit.c + fit.m * fit.mx;
      formulas.innerHTML = '<p class="lsqhead">The AP formulas give the same line</p>'
        + `<div><span class="mv">x̄</span> = ${n3(fit.mx)}, <span class="mv">ȳ</span> = ${n3(fit.my)}</div>`
        + `<div>s<sub>x</sub> = ${n3(fit.sdx)}, s<sub>y</sub> = ${n3(fit.sdy)}</div>`
        + (isFinite(fit.r)
          ? `<div>b = r · s<sub>y</sub> / s<sub>x</sub> = ${n3(fit.r)} · ${n3(fit.sdy)} / ${n3(fit.sdx)} ≈ ${n3(fit.m)}</div>`
          : '<div>b = 0, because every y is the same, so r is not defined</div>')
        + `<div>a = <span class="mv">ȳ</span> − b<span class="mv">x̄</span> = ${n3(fit.my)} − ${n3(fit.m)} · ${n3(fit.mx)} ≈ ${n3(fit.c)}</div>`
        + `<div>At x = <span class="mv">x̄</span>, <span class="mv">ŷ</span> = ${n3(yAtMean)}, the same as <span class="mv">ȳ</span>, so the line passes through (<span class="mv">x̄</span>, <span class="mv">ȳ</span>).</div>`;
    }

    infl.hidden = !(s.wo && fit);
    if (s.wo && fit) {
      const p = points[sel];
      infl.innerHTML = `<p class="lsqhead">The circled point (${fmt(p[0], 1)}, ${fmt(p[1], 1)})</p>`
        + `<div class="c3t">With it: a = ${fx(fit.c, 3)}, b = ${fx(fit.m, 3)}</div>`
        + (woFit ? `<div>Without it: a = ${fx(woFit.c, 3)}, b = ${fx(woFit.m, 3)}</div>` : '<div>Without it: too few points spread out in x to fit a line</div>')
        + `<div class="small">${s.sel >= 0 ? 'This is the point you touched last.' : 'This is the point farthest from x̄. Touch any point to circle it instead.'}</div>`;
    }
  }

  /* The checks behind the numbers. Expected a and b come from numpy.polyfit(x, y, 1) on the same presets. */
  window.__leastSquaresSelfTest = () => {
    const fails = [];
    const want = { linear: { b: 0.803333, a: 1.372222, s: 0.415455 }, far: { b: 0.050172, a: 3.719899, s: 1.363060 } };
    for (const key of Object.keys(want)) {
      const pts = PRESETS[key], f = ols(pts), L = bestLine(pts), w = want[key];
      if (!f || !L) { fails.push(`${key}: no fit`); continue; }
      if (Math.abs(L.b - w.b) > 5e-5) fails.push(`${key}: b = ${L.b}, numpy says ${w.b}`);
      if (Math.abs(L.a - w.a) > 5e-5) fails.push(`${key}: a = ${L.a}, numpy says ${w.a}`);
      const rs = residSum(pts, f.m, f.c);
      if (Math.abs(rs) > 1e-9) fails.push(`${key}: sum of residuals ${rs}`);
      const yAtMean = f.c + f.m * f.mx;
      if (Math.abs(yAtMean - f.my) > 1e-9) fails.push(`${key}: ŷ(x̄) = ${yAtMean} but ȳ = ${f.my}`);
      const viaR = f.r * f.sdy / f.sdx;
      if (Math.abs(viaR - f.m) > 1e-9) fails.push(`${key}: r·s_y/s_x = ${viaR} but b = ${f.m}`);
      const sDirect = Math.sqrt(sse(pts, f.m, f.c) / (pts.length - 2));
      if (Math.abs(sDirect - f.s) > 1e-9) fails.push(`${key}: s = ${f.s} but √(SSE/(n − 2)) = ${sDirect}`);
      if (Math.abs(f.s - w.s) > 5e-5) fails.push(`${key}: s = ${f.s}, numpy says ${w.s}`);
      const m0 = sseB(f, f.m);
      if (!(sseB(f, f.m - 0.01) > m0 && sseB(f, f.m + 0.01) > m0)) fails.push(`${key}: the SSE parabola is not lowest at the least-squares slope`);
      for (const b of [f.m - 0.7, f.m + 0.3]) {
        const direct = sse(pts, b, f.my - b * f.mx);
        if (Math.abs(direct - sseB(f, b)) > 1e-9) fails.push(`${key}: parabola SSE ${sseB(f, b)} but the squares add to ${direct} at b = ${b}`);
      }
    }
    // the far point is the one the comparison circles first, and dropping it moves b the most
    const far = PRESETS.far, ff = ols(far), i = farthest(far, ff.mx);
    if (i !== far.length - 1) fails.push(`far: the first circled point is ${i}, expected the point at x = 9.5`);
    const wo = ols(far.filter((_, j) => j !== i));
    if (!(wo && Math.abs(wo.m - 0.911905) < 5e-5)) fails.push(`far: b without the far point is ${wo && wo.m}, numpy says 0.911905`);
    return fails;
  };

  render(C.state);
})();
