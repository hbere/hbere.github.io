/* Confidence-interval capture: repeated samples from a known population, each turned into a one-sample
   t interval for the mean, stacked against the true mean. Shows that the confidence level is the long-run
   capture rate of the method, not a probability about one computed interval. Nothing is sent anywhere. */
(function () {
  'use strict';
  const { Controls, h, fmt } = window.Explorer;
  const app = document.getElementById('app');
  const NS = 'http://www.w3.org/2000/svg';
  const MU = 50, SIGMA = 10, KEEP = 100;
  const Z = { 80: 1.2816, 90: 1.6449, 95: 1.96, 99: 2.5758 };

  // t critical value: the exact table below for df 4 to 9, then the Cornish–Fisher expansion from df 10 up (within 0.002 of the exact value, checked against scipy)
  const SMALL = { 80: [1.533, 1.476, 1.440, 1.415, 1.397, 1.383], 90: [2.132, 2.015, 1.943, 1.895, 1.860, 1.833], 95: [2.776, 2.571, 2.447, 2.365, 2.306, 2.262], 99: [4.604, 4.032, 3.707, 3.499, 3.355, 3.250] };  // exact, df 4 to 9
  const tcf = (z, v) => z + (z ** 3 + z) / (4 * v) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * v * v) + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * v ** 3);
  const normal = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
  const draws = { normal: () => MU + SIGMA * normal(), skewed: () => MU - SIGMA - SIGMA * Math.log(1 - Math.random()) };  // exponential shifted to mean 50, SD 10

  const ctl = new Controls({}, { pop: 'normal', n: 10, level: '95' }, () => { shown = []; total = 0; missed = 0; draw(); });
  const ws = h('div', { class: 'workspace' }, app);
  const fig = h('div', { class: 'figure' }, ws);
  const panel = h('aside', { class: 'panel', 'aria-label': 'Controls' }, ws);
  ctl.panel = panel;

  const W = 640, H = 460, L = 30, R = 20, T = 30, B = 34, XMIN = 30, XMAX = 70;
  const sx = (x) => L + ((x - XMIN) / (XMAX - XMIN)) * (W - L - R);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'plot'); svg.setAttribute('role', 'img');
  fig.appendChild(svg);
  let tipPick = null;
  window.Explorer.hoverTip(svg, (x, y) => tipPick && tipPick(x, y));
  const add = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); svg.appendChild(e); return e; };

  ctl.select('pop', { label: 'Population', options: [['normal', 'Normal, mean 50, SD 10'], ['skewed', 'Right-skewed (exponential), mean 50, SD 10']] });
  ctl.slider('n', { label: 'Sample size n', min: 5, max: 100, step: 1 });
  ctl.select('level', { label: 'Confidence level', options: [['80', '80%'], ['90', '90%'], ['95', '95%'], ['99', '99%']] });
  const bar = ctl.buttons();
  ctl.button('Draw 1 sample', () => more(1), bar, 'primary');
  ctl.button('Draw 20', () => more(20), bar);
  ctl.button('Draw 100', () => more(100), bar);
  ctl.button('Reset', () => { Object.assign(ctl.state, ctl.defaults); for (const k in ctl.inputs) ctl.inputs[k].sync(); ctl.changed(); }, bar);
  const ro = Explorer.readout(panel);
  const say = h('p', { class: 'small', 'aria-live': 'polite' }, panel);
  ctl.copyLink();

  let shown = [], total = 0, missed = 0;
  function one() {
    const n = ctl.state.n, xs = [];
    for (let i = 0; i < n; i++) xs.push(draws[ctl.state.pop]());
    const m = xs.reduce((a, b) => a + b, 0) / n;
    const s = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
    const lv = ctl.state.level, df = n - 1;
    const me = (df <= 9 ? SMALL[lv][df - 4] : tcf(Z[lv], df)) * s / Math.sqrt(n);
    return { m, lo: m - me, hi: m + me, hit: m - me <= MU && MU <= m + me };
  }
  function more(k) {
    for (let i = 0; i < k; i++) { const c = one(); shown.push(c); total++; if (!c.hit) missed++; }
    if (shown.length > KEEP) shown = shown.slice(-KEEP);
    draw();
  }

  function draw() {
    svg.replaceChildren();
    add('rect', { x: L, y: T, width: W - L - R, height: H - T - B, class: 'frame' });
    for (let x = XMIN; x <= XMAX; x += 5) {
      add('line', { x1: sx(x), x2: sx(x), y1: T, y2: H - B, class: 'gridline' });
      add('text', { x: sx(x), y: H - B + 18, 'text-anchor': 'middle', class: 'tick' }).textContent = String(x);
    }
    add('line', { x1: sx(MU), x2: sx(MU), y1: T - 6, y2: H - B, class: 'c3', 'stroke-width': 3 });
    add('text', { x: sx(MU), y: T - 10, 'text-anchor': 'middle', class: 'label' }).textContent = 'true mean 50';
    const rowH = (H - T - B - 8) / KEEP;
    shown.slice().reverse().forEach((c, i) => {
      const y = T + 4 + i * rowH + rowH / 2;
      const x1 = sx(Math.max(XMIN, c.lo)), x2 = sx(Math.min(XMAX, c.hi));
      add('line', { x1, x2, y1: y, y2: y, class: c.hit ? 'c1' : 'c2', 'stroke-width': c.hit ? Math.max(1.5, rowH * 0.5) : Math.max(2.5, rowH * 0.8), opacity: i === 0 ? '1' : c.hit ? '0.7' : '1' });
      add('circle', { cx: sx(Math.max(XMIN, Math.min(XMAX, c.m))), cy: y, r: Math.max(1.5, rowH * 0.45), class: c.hit ? 'f1' : 'f2' });
    });
    const rev = shown.slice().reverse();
    tipPick = (x, y) => {
      const i = Math.floor((y - T - 4) / rowH);
      if (i < 0 || i >= rev.length || x < L || x > W - R) return null;
      const c = rev[i];
      return { html: `<b>${c.hit ? 'Caught' : 'Missed'} the true mean</b><br>Sample mean: ${fmt(c.m, 1)}<br>Interval: ${fmt(c.lo, 1)} to ${fmt(c.hi, 1)}`, box: { x: L, y: T + 4 + i * rowH, w: W - L - R, h: rowH } };
    };
    svg.setAttribute('aria-label', `${shown.length} confidence intervals shown; ${shown.filter((c) => !c.hit).length} of them miss the true mean of 50.`);
    const lv = Number(ctl.state.level);
    const shownMiss = shown.filter((c) => !c.hit).length;
    const avgW = shown.length ? shown.reduce((a, c) => a + (c.hi - c.lo), 0) / shown.length : NaN;
    ro.set([
      ['Intervals drawn', String(total)],
      ['Missed the true mean', total ? `${missed} (${fmt(100 * missed / total, 1)}%)` : '—'],
      ['Captured it', total ? `${fmt(100 * (total - missed) / total, 1)}% (the method promises ${lv}%)` : '—'],
      ['Average width', shown.length ? fmt(avgW, 2) : '—'],
    ]);
    if (!total) say.textContent = 'Press Draw to take a random sample. Each new interval appears at the top.';
    else if (total < 40) say.textContent = `So far ${missed} of ${total} missed. Keep drawing: the capture rate only settles near ${lv}% over many samples.`;
    else say.textContent = `Over ${total} samples, ${fmt(100 * (total - missed) / total, 1)}% of the intervals caught the true mean. ${lv}% is a promise about the method in the long run. Any single interval either contains 50 or it does not. Orange ones are the misses (${shownMiss} on screen).`;
  }
  draw();
})();
