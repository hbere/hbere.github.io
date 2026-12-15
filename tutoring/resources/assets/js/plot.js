/* Minimal SVG graphing used by every explorer page. No dependencies. Exposes window.Explorer.Plot. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  let clipSeq = 0;

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function niceStep(range, target) {
    const raw = range / target;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
  }

  function tickLabel(v, step) {
    const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    let s = v.toFixed(d);
    if (/^-0(\.0+)?$/.test(s)) s = s.slice(1);
    return s.replace('-', '−');
  }

  function ticks(min, max, step) {
    const out = [];
    for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + 1e-9; v += step) {
      const r = Math.abs(v) < step * 1e-6 ? 0 : v;
      out.push({ v: r, label: tickLabel(r, step) });
    }
    return out;
  }

  class Plot {
    constructor(container, opts) {
      this.W = opts.width || 640;
      this.H = opts.height || 420;
      this.pad = Object.assign({ l: 40, r: 12, t: 12, b: 26 }, opts.pad || {});
      this.xTicks = opts.xTicks || null;
      this.yTicks = opts.yTicks || null;
      this.xStep = opts.xStep || null;
      this.yStep = opts.yStep || null;
      this.svg = el('svg', {
        viewBox: `0 0 ${this.W} ${this.H}`, class: 'plot', role: 'img', 'aria-label': opts.label || 'graph',
      }, container);
      const defs = el('defs', null, this.svg);
      const id = 'clip' + (++clipSeq);
      this.clipRect = el('rect', {}, el('clipPath', { id }, defs));
      this.gGrid = el('g', null, this.svg);
      this.gAxes = el('g', null, this.svg);
      this.g = el('g', { 'clip-path': `url(#${id})` }, this.svg);
      this.gTop = el('g', null, this.svg);
      this.setWindow(opts.xmin, opts.xmax, opts.ymin, opts.ymax);
      this.curves = [];
      if (Plot.autoHover && opts.hover !== false) hoverTip(this.svg, (x, y) => this.curvePick(x, y));
    }

    /* The automatic readout: at the pointer's x, the value of every curve drawn with fn(), each with its colour. */
    curvePick(px) {
      if (!this.curves.length || px < this.L || px > this.R) return null;
      const x = this.ix(px), rows = [], dots = [], seen = new Set();
      for (const c of this.curves) {
        if (x < c.a || x > c.b || !c.path.isConnected) continue;
        const y = c.f(x);
        if (!isFinite(y) || y < this.ymin || y > this.ymax) continue;
        const col = getComputedStyle(c.path).stroke, key = col + num(y);
        if (seen.has(key)) continue; // the same curve drawn twice (a trace over its own path) is listed once
        seen.add(key);
        rows.push(`<span style="color:${col && col !== 'none' ? col : 'inherit'}">●</span> y = ${num(y)}`);
        dots.push({ x: this.sx(x), y: this.sy(y) });
      }
      if (!rows.length) return null;
      return { html: `<b>x = ${num(x)}</b><br>` + rows.join('<br>'), guide: { x: this.sx(x), y1: this.T, y2: this.B }, dots };
    }

    setWindow(xmin, xmax, ymin, ymax) {
      Object.assign(this, { xmin, xmax, ymin, ymax });
      this.drawFrame();
    }

    get L() { return this.pad.l; }
    get R() { return this.W - this.pad.r; }
    get T() { return this.pad.t; }
    get B() { return this.H - this.pad.b; }
    sx(x) { return this.L + (x - this.xmin) / (this.xmax - this.xmin) * (this.R - this.L); }
    sy(y) { return this.B - (y - this.ymin) / (this.ymax - this.ymin) * (this.B - this.T); }
    ix(px) { return this.xmin + (px - this.L) / (this.R - this.L) * (this.xmax - this.xmin); }
    iy(py) { return this.ymin + (this.B - py) / (this.B - this.T) * (this.ymax - this.ymin); }

    drawFrame() {
      const g = this.gGrid, a = this.gAxes;
      g.replaceChildren(); a.replaceChildren();
      const { L, R, T, B } = this;
      for (const [k, v] of Object.entries({ x: L, y: T, width: R - L, height: B - T })) this.clipRect.setAttribute(k, v);
      el('rect', { x: L, y: T, width: R - L, height: B - T, class: 'frame' }, g);
      const xt = this.xTicks || ticks(this.xmin, this.xmax, this.xStep || niceStep(this.xmax - this.xmin, 10));
      const yt = this.yTicks || ticks(this.ymin, this.ymax, this.yStep || niceStep(this.ymax - this.ymin, 8));
      const xAxisPx = Math.min(Math.max(this.sy(0), T), B);
      const yAxisPx = Math.min(Math.max(this.sx(0), L), R);
      const bothAxes = this.xmin < 0 && this.xmax > 0 && this.ymin < 0 && this.ymax > 0;
      for (const t of xt) {
        const px = this.sx(t.v);
        if (px < L - 0.5 || px > R + 0.5) continue;
        el('line', { x1: px, x2: px, y1: T, y2: B, class: 'gridline' }, g);
        if (t.label !== '' && !(bothAxes && t.v === 0)) {
          const ly = Math.min(xAxisPx + 15, this.H - 6);
          el('text', { x: px, y: ly, 'text-anchor': 'middle', class: 'tick' }, a).textContent = t.label;
        }
      }
      for (const t of yt) {
        const py = this.sy(t.v);
        if (py < T - 0.5 || py > B + 0.5) continue;
        el('line', { x1: L, x2: R, y1: py, y2: py, class: 'gridline' }, g);
        if (t.label !== '' && !(bothAxes && t.v === 0)) {
          const lx = Math.max(yAxisPx - 5, 30);
          el('text', { x: lx, y: py + 4, 'text-anchor': 'end', class: 'tick' }, a).textContent = t.label;
        }
      }
      if (this.ymin <= 0 && this.ymax >= 0) el('line', { x1: L, x2: R, y1: this.sy(0), y2: this.sy(0), class: 'axis' }, a);
      if (this.xmin <= 0 && this.xmax >= 0) el('line', { x1: this.sx(0), x2: this.sx(0), y1: T, y2: B, class: 'axis' }, a);
    }

    clear() { this.g.replaceChildren(); this.gTop.replaceChildren(); this.curves = []; if (this.svg.__hideTip) this.svg.__hideTip(); }

    /* Plot y = f(x). Breaks the path at non-finite values and at asymptote jumps. */
    fn(f, cls, opts) {
      opts = opts || {};
      const n = opts.samples || 700;
      const a = opts.from !== undefined ? Math.max(opts.from, this.xmin) : this.xmin;
      const b = opts.to !== undefined ? Math.min(opts.to, this.xmax) : this.xmax;
      const span = this.ymax - this.ymin;
      const mid = (this.ymax + this.ymin) / 2;
      let d = '', pen = false, prev = null;
      if (b > a) {
        for (let i = 0; i <= n; i++) {
          const x = a + (b - a) * i / n;
          const y = f(x);
          if (!isFinite(y) || Math.abs(y - mid) > 6 * span) { pen = false; prev = null; continue; }
          if (pen && prev !== null && Math.abs(y - prev) > 1.5 * span) pen = false;
          d += (pen ? 'L' : 'M') + this.sx(x).toFixed(2) + ' ' + this.sy(y).toFixed(2);
          pen = true; prev = y;
        }
      }
      const path = el('path', { d, class: cls }, opts.layer || this.g);
      if (n > 2 && opts.hover !== false) this.curves.push({ f, a, b, path });
      return path;
    }

    line(x1, y1, x2, y2, cls, top) {
      return el('line', { x1: this.sx(x1), y1: this.sy(y1), x2: this.sx(x2), y2: this.sy(y2), class: cls }, top ? this.gTop : this.g);
    }

    /* A line through (x0, y0) with slope m across the whole window. */
    slopeLine(x0, y0, m, cls) {
      return this.fn((x) => y0 + m * (x - x0), cls, { samples: 2 });
    }

    dot(x, y, cls, r, top) {
      return el('circle', { cx: this.sx(x), cy: this.sy(y), r: r || 5, class: 'dot ' + (cls || '') }, top === false ? this.g : this.gTop);
    }

    text(x, y, str, cls, opts) {
      opts = opts || {};
      const t = el('text', {
        x: this.sx(x) + (opts.dx || 0), y: this.sy(y) + (opts.dy || 0),
        'text-anchor': opts.anchor || 'start', class: cls || 'label',
      }, this.gTop);
      t.textContent = str;
      return t;
    }

    rect(x1, y1, x2, y2, cls) {
      const px = Math.min(this.sx(x1), this.sx(x2)), py = Math.min(this.sy(y1), this.sy(y2));
      return el('rect', { x: px, y: py, width: Math.abs(this.sx(x2) - this.sx(x1)), height: Math.abs(this.sy(y2) - this.sy(y1)), class: cls }, this.g);
    }

    /* Filled region between y = f(x) and y = 0 for x in [a, b]. */
    area(f, a, b, cls) {
      a = Math.max(a, this.xmin); b = Math.min(b, this.xmax);
      if (!(b > a)) return null;
      const n = 200;
      let d = `M${this.sx(a)} ${this.sy(0)}`;
      for (let i = 0; i <= n; i++) {
        const x = a + (b - a) * i / n;
        d += `L${this.sx(x).toFixed(2)} ${this.sy(f(x)).toFixed(2)}`;
      }
      d += `L${this.sx(b)} ${this.sy(0)}Z`;
      return el('path', { d, class: cls }, this.g);
    }

    raw(tag, attrs, top) { return el(tag, attrs, top ? this.gTop : this.g); }

    /* Arrow from (x1, y1) to (x2, y2) in data units; the head is drawn in pixels so it never distorts. */
    arrow(x1, y1, x2, y2, cls, top) {
      const layer = top === false ? this.g : this.gTop;
      const X1 = this.sx(x1), Y1 = this.sy(y1), X2 = this.sx(x2), Y2 = this.sy(y2);
      const len = Math.hypot(X2 - X1, Y2 - Y1);
      const g = el('g', { class: 'arrow ' + (cls || '') }, layer);
      if (len < 1) return g;
      const ux = (X2 - X1) / len, uy = (Y2 - Y1) / len, hl = Math.min(11, len * 0.6), hw = hl * 0.5;
      el('line', { x1: X1, y1: Y1, x2: X2 - ux * hl * 0.8, y2: Y2 - uy * hl * 0.8 }, g);
      el('polygon', { points: `${X2},${Y2} ${X2 - ux * hl - uy * hw},${Y2 - uy * hl + ux * hw} ${X2 - ux * hl + uy * hw},${Y2 - uy * hl - ux * hw}` }, g);
      return g;
    }

    /* Parametric path (x(t), y(t)) for t in [a, b]. */
    param(fx, fy, a, b, cls, n) {
      n = n || 300;
      let d = '';
      for (let i = 0; i <= n; i++) {
        const t = a + (b - a) * i / n;
        d += (i ? 'L' : 'M') + this.sx(fx(t)).toFixed(2) + ' ' + this.sy(fy(t)).toFixed(2);
      }
      return el('path', { d, class: cls }, this.g);
    }

    toData(evt) {
      const pt = this.svg.createSVGPoint();
      pt.x = evt.clientX; pt.y = evt.clientY;
      const p = pt.matrixTransform(this.svg.getScreenCTM().inverse());
      return { x: this.ix(p.x), y: this.iy(p.y) };
    }

    /* Calls handler({x, y}) on press and while dragging anywhere on the plot. */
    onDrag(handler) {
      let down = false;
      const svg = this.svg;
      svg.classList.add('drag'); // a touch that starts here drags (explorer.css), so the page does not scroll
      svg.addEventListener('pointerdown', (e) => {
        down = true;
        try { svg.setPointerCapture(e.pointerId); } catch (_) { /* older browsers */ }
        handler(this.toData(e));
        e.preventDefault();
      });
      svg.addEventListener('pointermove', (e) => { if (down) handler(this.toData(e)); });
      const up = () => { down = false; };
      svg.addEventListener('pointerup', up);
      svg.addEventListener('pointercancel', up);
    }
  }

  function num(v) {
    const a = Math.abs(v);
    const s = a !== 0 && (a < 1e-3 || a >= 1e6) ? v.toExponential(2) : String(Number(v.toPrecision(4)));
    return s.replace('-', '−');
  }

  /* Hover readout shared by every graph. pick(x, y) gets the pointer in the svg's own units and returns null or
     { html, guide: { x, y1, y2 }, dots: [{ x, y }], box: { x, y, w, h } }, all in svg units. Calling it again on the
     same svg replaces the pick (a page's own readout replaces the automatic one). Point at a graph, or tap it. */
  let tipDiv = null;
  function hoverTip(svg, pick) {
    svg.__tipPick = pick;
    if (svg.__hideTip) return svg.__hideTip;
    let mark = null;
    const tip = () => {
      if (!tipDiv) { tipDiv = document.createElement('div'); tipDiv.className = 'hovertip'; tipDiv.hidden = true; document.body.appendChild(tipDiv); }
      return tipDiv;
    };
    const hide = () => { if (mark) { mark.remove(); mark = null; } if (tipDiv && tipDiv.__owner === svg) tipDiv.hidden = true; };
    const show = (e) => {
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const p = pt.matrixTransform(ctm.inverse());
      const r = svg.__tipPick(p.x, p.y);
      if (mark) { mark.remove(); mark = null; }
      const d = tip();
      if (!r) { if (d.__owner === svg) d.hidden = true; return; }
      mark = el('g', { class: 'hovermark', 'pointer-events': 'none' }, svg);
      if (r.guide) el('line', { x1: r.guide.x, x2: r.guide.x, y1: r.guide.y1, y2: r.guide.y2 }, mark);
      if (r.box) el('rect', { x: r.box.x, y: r.box.y, width: Math.max(1, r.box.w), height: Math.max(1, r.box.h) }, mark);
      for (const q of r.dots || []) el('circle', { cx: q.x, cy: q.y, r: 4.5 }, mark);
      d.innerHTML = r.html; d.__owner = svg; d.hidden = false;
      const w = d.offsetWidth, hh = d.offsetHeight, vw = document.documentElement.clientWidth;
      let x = e.clientX + 14, y = e.clientY - hh - 12;
      if (x + w > vw - 6) x = e.clientX - w - 14;
      if (x < 6) x = 6;
      if (y < 6) y = e.clientY + 20;
      d.style.left = x + 'px'; d.style.top = y + 'px';
    };
    svg.addEventListener('pointermove', show);
    svg.addEventListener('pointerdown', show);
    svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
    window.addEventListener('scroll', hide, { passive: true });
    document.addEventListener('pointerdown', (e) => { if (!svg.contains(e.target)) hide(); });
    svg.__hideTip = hide;
    return hide;
  }

  /* Every Plot shows its curves' values under the pointer. A copy can switch this off before any Plot is built. */
  Plot.autoHover = false;

  window.Explorer = window.Explorer || {};
  window.Explorer.hoverTip = hoverTip;
  window.Explorer.Plot = Plot;
  window.Explorer.svgEl = el;
  window.Explorer.niceStep = niceStep;
})();
