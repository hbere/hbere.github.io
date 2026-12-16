/* The LINE conditions for regression inference, by simulation. Each run draws many samples from a known model,
   fits the least-squares line ŷ = a + bx to each, builds 95% t intervals with df = n − 2, and counts how often each
   interval catches its true value. One condition at a time can be broken, with a strength from 0 (met) to 1:
     Linear       the true mean is a curve, μ_y = 2 + 3x + 0.4·k·(x − 5.5)². With a curve there is no single true
                  slope (and over these symmetric x values b still averages 3), so this case scores the interval for
                  the mean of y at x = 10, whose true value is the curve's value there.
     Independent  errors follow an AR(1) process in collection order (x is the order): e_i = ρ·e_{i−1} + √(1 − ρ²)·σ·z_i
                  with ρ = 0.9·k and a stationary start e_1 = σ·z_1.
     Normal       errors are a blend √(1 − k²)·z + k·(E − 1) of a standard normal z and a centered exponential E − 1
                  (mean 0, SD 1, right-skewed), times σ, so the SD stays σ for every k.
     Equal var.   the error SD at x is proportional to 1 + k·(x − 1), scaled so the mean variance over the n x values
                  is σ² (at k = 1 and n = 20 the SD runs from 0.49 at x = 1 to 4.9 at x = 10).
   σ = 3 everywhere (with slope 3 over x = 1 to 10 the cloud looks like real data, r about 0.94). Random numbers come
   from a seeded mulberry32 with Box–Muller normals, so the seed in the URL reproduces every number on the page.
   Coverage carries a 95% Monte Carlo margin ±1.96·√(p(1 − p)/N). window.__regressionConditionsSelfTest() returns
   the failures (an empty array is a pass). Reference numbers: a numpy run of the same design (see the page notes). */
(function () {
  'use strict';
  const { Controls, Plot, h, fmt, hoverTip, niceStep } = window.Explorer;

  const SIGMA = 3, A0 = 2, BETA = 3, X0 = 10;
  const K_CURVE = 0.4, RHO_MAX = 0.9, FAN = 1;
  const BATCH = 1000, KEEP = 100, MAX_RUNS = 20;

  /* ---------- random numbers ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeRng(seed) {
    const u = mulberry32(seed);
    let spare = null;
    return {
      u,
      normal() {
        if (spare !== null) { const s = spare; spare = null; return s; }
        let a = 0;
        while (!a) a = u();
        const r = Math.sqrt(-2 * Math.log(a)), th = 2 * Math.PI * u();
        spare = r * Math.sin(th);
        return r * Math.cos(th);
      },
      exp() { return -Math.log(1 - u()); },
    };
  }

  /* ---------- the t distribution ---------- */
  function lgamma(x) {  // Lanczos, g = 7
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
      12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
    x -= 1;
    let s = c[0];
    for (let i = 1; i < 9; i++) s += c[i] / (x + i);
    const t = x + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(s);
  }
  function betacf(a, b, x) {  // continued fraction for the incomplete beta (modified Lentz)
    const TINY = 1e-300;
    let c = 1, d = 1 - (a + b) * x / (a + 1);
    if (Math.abs(d) < TINY) d = TINY;
    d = 1 / d;
    let f = d;
    for (let m = 1; m <= 300; m++) {
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((a + m2 - 1) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY;
      c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY;
      d = 1 / d; f *= d * c;
      aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + m2 + 1));
      d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY;
      c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY;
      d = 1 / d;
      const del = d * c;
      f *= del;
      if (Math.abs(del - 1) < 1e-15) break;
    }
    return f;
  }
  function ibeta(a, b, x) {  // regularized incomplete beta I_x(a, b)
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  const tcdf = (t, df) => { const p = 0.5 * ibeta(df / 2, 0.5, df / (df + t * t)); return t >= 0 ? 1 - p : p; };
  const tCache = {};
  /* The t value with area p to its left, by bisection on the CDF (p above 0.5). */
  function tq(p, df) {
    const key = p + '|' + df;
    if (tCache[key] !== undefined) return tCache[key];
    let lo = 0, hi = 1000;
    for (let i = 0; i < 200 && hi - lo > 1e-12; i++) { const mid = (lo + hi) / 2; if (tcdf(mid, df) < p) lo = mid; else hi = mid; }
    return (tCache[key] = (lo + hi) / 2);
  }

  /* ---------- the model and one fit ---------- */
  const xs = (n) => Array.from({ length: n }, (_, i) => 1 + 9 * i / (n - 1));
  const KINDS = {
    slope: { name: 'Slope b', what: 'Slope interval' },
    mean: { name: 'Mean of y at x = 10', what: 'Interval for the mean of y at x = 10' },
    pred: { name: 'New y at x = 10', what: 'Prediction interval for a new y at x = 10' },
  };
  /* Which intervals each case scores, the first is the one drawn when you pick the case. */
  const SCORED = {
    none: ['slope', 'mean', 'pred'],
    linear: ['mean', 'pred'],
    independent: ['slope', 'mean'],
    normal: ['slope', 'mean', 'pred'],
    equal: ['pred', 'slope', 'mean'],
  };

  function model(cond, k, n) {
    const x = xs(n), xbar = x.reduce((p, q) => p + q, 0) / n;
    const Sxx = x.reduce((p, q) => p + (q - xbar) ** 2, 0);
    const curve = cond === 'linear' ? K_CURVE * k : 0;
    const muAt = (v) => A0 + BETA * v + curve * (v - 5.5) ** 2;
    const mu = x.map(muAt);
    let sd = x.map(() => SIGMA), sd0 = SIGMA;
    if (cond === 'equal') {
      const w = x.map((v) => 1 + FAN * k * (v - 1));
      const norm = Math.sqrt(w.reduce((p, q) => p + q * q, 0) / n);
      sd = w.map((v) => SIGMA * v / norm);
      sd0 = SIGMA * (1 + FAN * k * (X0 - 1)) / norm;
    }
    return {
      cond, k, n, x, xbar, Sxx, sx: Math.sqrt(Sxx / (n - 1)), mu, muAt, mu0: muAt(X0), sd, sd0,
      rho: cond === 'independent' ? RHO_MAX * k : 0,
      skew: cond === 'normal' ? k : 0,
      tstar: tq(0.975, n - 2),
      kinds: SCORED[cond],
    };
  }

  /* One error with SD sd: normal, or the normal and centered-exponential blend under Not Normal. */
  function err(M, rng, sd) {
    const z = rng.normal();
    if (!M.skew) return sd * z;
    return sd * (Math.sqrt(1 - M.skew * M.skew) * z + M.skew * (rng.exp() - 1));
  }

  /* Draws one sample into y (and returns the new y at x = 10 when a prediction interval is scored). */
  function draw(M, rng, y) {
    if (M.rho) {
      const c = Math.sqrt(1 - M.rho * M.rho);
      let e = SIGMA * rng.normal();
      y[0] = M.mu[0] + e;
      for (let i = 1; i < M.n; i++) { e = M.rho * e + c * SIGMA * rng.normal(); y[i] = M.mu[i] + e; }
    } else {
      for (let i = 0; i < M.n; i++) y[i] = M.mu[i] + err(M, rng, M.sd[i]);
    }
    return M.kinds.includes('pred') ? M.mu0 + err(M, rng, M.sd0) : NaN;
  }

  /* Least squares on fixed x: a, b, the residual SD s and SE_b = s / (s_x·√(n − 1)). */
  function ols(x, y, n) {
    let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
    mx /= n; my /= n;
    let sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { const dx = x[i] - mx; sxx += dx * dx; sxy += dx * (y[i] - my); }
    const b = sxy / sxx, a = my - b * mx;
    let sse = 0;
    for (let i = 0; i < n; i++) { const r = y[i] - a - b * x[i]; sse += r * r; }
    const s = Math.sqrt(sse / (n - 2)), sx = Math.sqrt(sxx / (n - 1));
    return { a, b, s, mx, sxx, sx, seb: s / (sx * Math.sqrt(n - 1)) };
  }

  /* The intervals of one sample, each { est, lo, hi, target }. */
  function intervals(M, f, ynew) {
    const out = {}, t = M.tstar, yh = f.a + f.b * X0, lev = 1 / M.n + (X0 - f.mx) ** 2 / f.sxx;
    if (M.kinds.includes('slope')) out.slope = { est: f.b, me: t * f.seb, target: BETA };
    if (M.kinds.includes('mean')) out.mean = { est: yh, me: t * f.s * Math.sqrt(lev), target: M.mu0 };
    if (M.kinds.includes('pred')) out.pred = { est: yh, me: t * f.s * Math.sqrt(1 + lev), target: ynew };
    for (const v of Object.values(out)) { v.lo = v.est - v.me; v.hi = v.est + v.me; }
    return out;
  }

  /* A run: N samples from one seed. "Add 1,000 more" carries on from where the generator stopped. */
  function newRun(M, seed) {
    const tally = {};
    for (const k of M.kinds) tally[k] = { hit: 0, above: 0, below: 0 };
    return { M, rng: makeRng(seed), N: 0, tally, kept: [] };
  }
  function extend(run, count) {
    const M = run.M, y = new Float64Array(M.n);
    for (let j = 0; j < count; j++) {
      const ynew = draw(M, run.rng, y);
      const f = ols(M.x, y, M.n);
      const iv = intervals(M, f, ynew);
      for (const k of M.kinds) {
        const v = iv[k], T = run.tally[k];
        if (v.target < v.lo) T.below++; else if (v.target > v.hi) T.above++; else T.hit++;
      }
      if (run.kept.length < KEEP) run.kept.push({ y: Array.from(y), f, iv, ynew });
      run.N++;
    }
    return run;
  }
  const margin = (p, N) => 1.96 * Math.sqrt(p * (1 - p) / N);

  /* ---------- the page ---------- */
  const fig = document.getElementById('fig');
  const panel = document.getElementById('panel');

  const fx = (v, d) => (!isFinite(v) ? '—' : (Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : v).toFixed(d).replace('-', '−'));
  const num = (v) => v.toLocaleString('en-US');
  const pct = (p) => fx(100 * p, 1) + '%';
  const X_TICKS = Array.from({ length: 10 }, (_, i) => ({ v: i + 1, label: String(i + 1) }));
  /* x labels along the bottom edge, not on the y = 0 line inside the graph */
  const xLabelsDown = (p) => { for (const t of p.gAxes.querySelectorAll('text[text-anchor="middle"]')) t.setAttribute('y', p.B + 17); };

  // 1. one sample
  const w1 = h('div', null, fig);
  const t1 = h('p', { class: 'rctitle' }, w1);
  const plot = new Plot(w1, { width: 560, height: 340, xmin: 0, xmax: 11, ymin: 0, ymax: 40, pad: { l: 34, r: 12, t: 12, b: 26 }, xTicks: X_TICKS, yStep: 10, label: 'Scatter plot of one sample with the true mean and the fitted line' });
  const sum1 = h('p', { class: 'rcsum' }, w1);
  h('div', { class: 'legend' }, w1).innerHTML = '<span><span class="swatch bg3"></span>true mean μ<sub>y</sub> (dashed)</span><span><span class="swatch bg1"></span>fitted line <span class="mv">ŷ</span> = a + bx</span><span><span class="swatch bgfgrc"></span>data</span>';
  const nextBar = h('div', { class: 'buttons rcnext' }, w1);

  // 2. its residual plot
  const w2 = h('div', null, fig);
  h('p', { class: 'rctitle' }, w2, 'Its residual plot, which is also a time plot');
  const rplot = new Plot(w2, { width: 560, height: 200, xmin: 0, xmax: 11, ymin: -10, ymax: 10, pad: { l: 34, r: 12, t: 12, b: 26 }, xTicks: X_TICKS, yStep: 5, label: 'Residual plot of the same sample' });
  const sum2 = h('p', { class: 'rcsum' }, w2);
  h('p', { class: 'small' }, w2, 'Each dot is a residual, y − ŷ, at its x. The points were collected in order of x, so the faint line joins them in time order. A long run on one side of 0 means each error leans on the one before it.');

  // 3. the first 100 intervals
  const w3 = h('div', null, fig);
  const t3 = h('p', { class: 'rctitle' }, w3);
  const bplot = new Plot(w3, { width: 560, height: 430, xmin: 0, xmax: 6, ymin: 0, ymax: KEEP + 1, pad: { l: 12, r: 12, t: 12, b: 26 }, yTicks: [], hover: false, label: 'The first 100 intervals' });
  const sum3 = h('p', { class: 'rcsum' }, w3);
  const leg3 = h('div', { class: 'legend' }, w3);
  h('p', { class: 'small' }, w3, 'Sample 1 is at the top. Point at a bar to read it, or tap it to show that sample in the two graphs above.');
  const box = h('div', { class: 'rcbox' }, w3);

  // controls
  const C = new Controls(panel, { cond: 'none', k: 1, n: 20, show: 'slope', seed: 1, runs: 1 }, render);
  C.select('cond', { label: 'Condition to break', options: [['none', 'None (all four met)'], ['linear', 'Linear'], ['independent', 'Independent'], ['normal', 'Normal'], ['equal', 'Equal variance']] });
  const sK = C.slider('k', { label: 'Strength (0 means the condition is met)', min: 0, max: 1, step: 0.05 });
  const mech = C.block('small rcmech');
  C.slider('n', { label: 'Points per sample n', min: 5, max: 100, step: 1 });
  const sShow = C.select('show', { label: 'Intervals in the picture', options: Object.entries(KINDS).map(([k, v]) => [k, v.name]) });
  const bar = C.buttons();
  C.button('Run 1,000 new samples', () => { C.state.runs = 1; C.set('seed', 1 + Math.floor(Math.random() * 999999)); }, bar, 'primary');
  const addBtn = C.button('Add 1,000 more', () => { if (C.state.runs < MAX_RUNS) C.set('runs', C.state.runs + 1); }, bar);
  const cov = C.block('rccov');
  cov.setAttribute('aria-live', 'polite');
  const bar2 = C.buttons();
  C.button('Reset', () => C.reset(), bar2);
  C.copyLink(bar2);

  let run = null, runKey = '', pick = 0, lastCond = C.state.cond;
  C.onReset = () => { pick = 0; lastCond = C.defaults.cond; };
  C.button('Show the next sample', () => { pick = (pick + 1) % Math.min(KEEP, run ? run.kept.length : 1); drawPictures(); }, nextBar);

  function mechText(M) {
    const k = M.k;
    if (M.cond === 'none') return `All four conditions hold. The true mean is the line μ<sub>y</sub> = 2 + 3x, and the errors are Normal and independent with the same SD σ = 3 at every x.`;
    if (k === 0) return 'At strength 0 the condition is met, so this is the same model as None.';
    if (M.cond === 'linear') return `The true mean is a curve, μ<sub>y</sub> = 2 + 3x + ${fx(K_CURVE * k, 2)}(x − 5.5)², which bends up at both ends. A curve has no single true slope, so this case scores the intervals at x = 10, where the curve's mean is μ<sub>y</sub> = ${fx(M.mu0, 2)}.`;
    if (M.cond === 'independent') return `Each error keeps ${fx(M.rho, 2)} of the one before it (ρ = ${fx(M.rho, 2)}, the correlation between neighbours in time order), plus fresh noise, so errors come in runs. Each error still has SD σ = 3.`;
    if (M.cond === 'normal') return `The errors are right-skewed with SD σ = 3. Each error mixes a Normal part with an exponential part that carries ${fmt(100 * k * k, 0)}% of its variance, so most errors sit a little below the line and a few land far above it.`;
    return `The error SD grows with x, from ${fx(M.sd[0], 2)} at x = 1 to ${fx(M.sd0, 2)} at x = 10, a fan. The average variance is still σ² = 9.`;
  }

  function targetText(M, kind) {
    if (kind === 'slope') return 'β = 3';
    if (kind === 'mean') return `μ<sub>y</sub> = ${fx(M.mu0, 2)}`;
    return 'a new y';
  }

  function render(s) {
    if (s.cond !== lastCond) {
      lastCond = s.cond;
      C.set('show', SCORED[s.cond][0], true);
    }
    if (!SCORED[s.cond].includes(s.show)) C.set('show', SCORED[s.cond][0], true);
    for (const o of sShow.input.options) o.disabled = !SCORED[s.cond].includes(o.value);
    sK.input.parentNode.hidden = s.cond === 'none';
    s.runs = Math.max(1, Math.min(MAX_RUNS, Math.round(s.runs) || 1));
    const key = [s.cond, s.k, s.n, s.seed].join('|');
    if (key !== runKey || !run || run.N > s.runs * BATCH) {
      run = newRun(model(s.cond, s.cond === 'none' ? 0 : s.k, s.n), s.seed);
      runKey = key;
      if (pick >= KEEP) pick = 0;
    }
    if (run.N < s.runs * BATCH) extend(run, s.runs * BATCH - run.N);
    addBtn.disabled = s.runs >= MAX_RUNS;
    mech.innerHTML = mechText(run.M);
    drawCoverage();
    drawPictures();
  }

  function drawCoverage() {
    const M = run.M, N = run.N;
    let html = `<p class="rchead">Coverage in ${num(N)} samples</p>`;
    for (const kind of M.kinds) {
      const T = run.tally[kind], p = T.hit / N, me = margin(p, N);
      const ok = Math.abs(p - 0.95) <= me;
      const side = kind === 'pred'
        ? `The new y landed above the interval in ${pct(T.above / N)} of samples and below it in ${pct(T.below / N)}, where the method promises 2.5% each.`
        : `The interval sat below the target in ${pct(T.above / N)} of samples and above it in ${pct(T.below / N)}.`;
      html += `<div class="cov${ok ? '' : ' bad'}${kind === C.state.show ? ' shown' : ''}">`
        + `<p class="covname">${KINDS[kind].what}</p>`
        + `<p class="covpct">${pct(p)} <span class="small">± ${fx(100 * me, 1)}</span></p>`
        + `<p>It caught ${targetText(M, kind)} in ${num(T.hit)} of ${num(N)} samples. The method promises 95%.</p>`
        + `<p class="small">${side}</p></div>`;
    }
    if (M.cond === 'linear') html += '<p class="small">No slope interval here: with a curved mean there is no single true slope to catch.</p>';
    if (M.cond === 'independent') html += '<p class="small">No prediction interval here: with errors in runs, a new y depends on when it is measured.</p>';
    html += `<p class="small">The ± is the 95% margin for the coverage itself, ±1.96·√(p(1 − p)/N) with N = ${num(N)} samples, so a coverage within it of 95% is consistent with the promise.</p>`;
    cov.innerHTML = html;
  }

  function drawPictures() {
    const M = run.M, n = M.n, S = run.kept[Math.min(pick, run.kept.length - 1)], f = S.f;
    const i1 = Math.min(pick, run.kept.length - 1) + 1;

    // 1. the sample: a fixed window per case, so stepping through samples does not move the axes
    const spread = Math.max(...M.sd) * (M.skew ? 4.5 : 3.2);
    const lo = Math.min(...M.mu) - spread, hi = Math.max(...M.mu, M.mu0) + spread;
    plot.setWindow(0, 11, Math.floor(lo / 10) * 10, Math.ceil(hi / 10) * 10);
    xLabelsDown(plot);
    plot.clear();
    plot.fn(M.muAt, 'truth', { from: 1, to: 10 });
    plot.fn((v) => f.a + f.b * v, 'c1 fitline', { from: 0.5, to: 10.5 });
    for (let i = 0; i < n; i++) plot.dot(M.x[i], S.y[i], 'ptrc', n > 50 ? 3.5 : 5);
    t1.textContent = `Sample ${i1} of ${num(run.N)}: the data, the true mean, and the fitted line`;
    sum1.innerHTML = `Fitted line <span class="mv">ŷ</span> = ${fx(f.a, 2)} ${f.b < 0 ? '−' : '+'} ${fx(Math.abs(f.b), 2)}x, with slope b = ${fx(f.b, 3)}. ${M.cond === 'linear' && M.k > 0 ? 'The curve has no single slope.' : 'The true slope is β = 3.'}`;

    // 2. residuals in time order
    const res = M.x.map((v, i) => S.y[i] - f.a - f.b * v);
    const big = Math.max(...res.map(Math.abs));
    const lim = Math.max(5, Math.ceil(big * 1.1 / 5) * 5);
    rplot.yStep = niceStep(2 * lim, 4);
    rplot.setWindow(0, 11, -lim, lim);
    xLabelsDown(rplot);
    rplot.clear();
    rplot.raw('polyline', { points: M.x.map((v, i) => `${rplot.sx(v)},${rplot.sy(res[i])}`).join(' '), class: 'timeline' });
    for (let i = 0; i < n; i++) rplot.dot(M.x[i], res[i], 'f2', n > 50 ? 3 : 4.5);
    let runs = 1;
    for (let i = 1; i < n; i++) if ((res[i] > 0) !== (res[i - 1] > 0)) runs++;
    sum2.textContent = `The residuals change sign ${runs - 1} times in ${n - 1} steps. With independent errors expect about half the steps, ${fmt((n - 1) / 2, 1)}.`;
    if (M.cond === 'linear' && M.k > 0) sum2.textContent += ' Here the curve makes the runs: the residuals tend to sit above 0 at both ends and below 0 in the middle, a U.';

    // 3. the first 100 intervals of the chosen kind
    const kind = C.state.show, list = run.kept.map((r) => r.iv[kind]);
    const centre = kind === 'slope' ? BETA : M.mu0;
    let half = 0;
    for (const v of list) half = Math.max(half, Math.abs(v.lo - centre), Math.abs(v.hi - centre), isFinite(v.target) ? Math.abs(v.target - centre) : 0);
    const step = niceStep(2 * half * 1.08, 6);
    half = Math.ceil(half * 1.04 / step) * step;
    bplot.xStep = step;
    bplot.setWindow(centre - half, centre + half, 0, KEEP + 1);
    bplot.clear();
    const row = (i) => KEEP - i;  // sample 1 at the top
    const rowPx = Math.abs(bplot.sy(0) - bplot.sy(1));
    bplot.raw('rect', { x: bplot.L, y: bplot.sy(row(i1 - 1) + 0.5), width: bplot.R - bplot.L, height: rowPx, class: 'pickrow' });
    if (kind !== 'pred') bplot.line(centre, 0, centre, KEEP + 1, 'truthv');
    else bplot.line(centre, 0, centre, KEEP + 1, 'refv');
    let miss = 0;
    list.forEach((v, i) => {
      const hit = v.target >= v.lo && v.target <= v.hi;
      if (!hit) miss++;
      const y = row(i);
      bplot.line(v.lo, y, v.hi, y, (hit ? 'c1' : 'c2') + ' ivbar' + (hit ? '' : ' miss'));
      if (kind === 'pred') bplot.raw('circle', { cx: bplot.sx(v.target), cy: bplot.sy(y), r: Math.max(1.6, rowPx * 0.45), class: 'newy' }, true);
      else bplot.raw('circle', { cx: bplot.sx(v.est), cy: bplot.sy(y), r: Math.max(1.4, rowPx * 0.4), class: hit ? 'f1' : 'f2' });
    });
    t3.textContent = `The first ${list.length} ${kind === 'slope' ? 'slope intervals' : kind === 'mean' ? 'intervals for the mean of y at x = 10' : 'prediction intervals for a new y at x = 10'}`;
    sum3.textContent = `${miss} of these ${list.length} missed${kind === 'pred' ? ' their own new y' : ''}. At 95% you would expect about 5.`;
    leg3.innerHTML = '<span><span class="swatch bg1"></span>caught it</span><span><span class="swatch bg2"></span>missed</span>'
      + (kind === 'pred'
        ? `<span><span class="ring"></span>the new y for that sample</span><span><span class="swatch bgm"></span>the mean of y at x = 10, μ<sub>y</sub> = ${fx(M.mu0, 2)}</span>`
        : `<span><span class="swatch bg3"></span>the true value, ${targetText(M, kind)}</span><span><span class="dotk"></span>the estimate</span>`);
    bplot.svg.setAttribute('aria-label', `${list.length} intervals drawn, ${miss} of them miss.`);

    // the formulas, with sample i's numbers
    const yh = f.a + f.b * X0, t = M.tstar;
    const iv = S.iv[kind];
    box.innerHTML = '<p class="rchead">How each interval is built</p>'
      + '<div>Slope interval: <span class="nw">b ± t*·SE<sub>b</sub>,</span> with <span class="nw">SE<sub>b</sub> = s / (s<sub>x</sub>·√(n − 1))</span></div>'
      + '<div>Mean of y at x = 10: <span class="nw"><span class="mv">ŷ</span> ± t*·s·√(1/n</span> <span class="nw">+ (10 − <span class="mv">x̄</span>)² / ((n − 1)·s<sub>x</sub>²))</span></div>'
      + '<div>New y at x = 10: <span class="nw"><span class="mv">ŷ</span> ± t*·s·√(1 + 1/n</span> <span class="nw">+ (10 − <span class="mv">x̄</span>)² / ((n − 1)·s<sub>x</sub>²))</span></div>'
      + `<div class="small">s is the SD of the residuals, √(SSE / (n − 2)), where SSE is the sum of the squared residuals. s<sub>x</sub> and <span class="mv">x̄</span> are the SD and mean of the x values. <span class="mv">ŷ</span> is the fitted line at x = 10. t* is the t critical value for 95% with df = n − 2 degrees of freedom.</div>`
      + `<p class="rchead">Sample ${i1}</p>`
      + `<div>n = ${n}, df = ${n - 2}, t* = ${fx(t, 3)}, s = ${fx(f.s, 3)}, s<sub>x</sub> = ${fx(f.sx, 3)}, <span class="mv">x̄</span> = ${fx(f.mx, 2)}</div>`
      + `<div>b = ${fx(f.b, 3)}, SE<sub>b</sub> = ${fx(f.seb, 3)}, <span class="mv">ŷ</span> at x = 10 is ${fx(yh, 2)}</div>`
      + `<div>${KINDS[kind].what}: ${fx(iv.est, 3)} ± ${fx(iv.me, 3)}, from ${fx(iv.lo, 3)} to ${fx(iv.hi, 3)}. ${iv.target >= iv.lo && iv.target <= iv.hi ? 'It caught' : 'It missed'} ${kind === 'pred' ? `the new y, ${fx(iv.target, 2)}` : targetText(M, kind)}.</div>`;
  }

  // Point at a bar to read it, tap it to show that sample above.
  const barAt = (py) => {
    const i = Math.round(KEEP - bplot.iy(py));
    return run && i >= 0 && i < run.kept.length ? i : -1;
  };
  hoverTip(bplot.svg, (px, py) => {
    const i = barAt(py);
    if (i < 0 || px < bplot.L || px > bplot.R) return null;
    const kind = C.state.show, v = run.kept[i].iv[kind], hit = v.target >= v.lo && v.target <= v.hi;
    const y = bplot.sy(KEEP - i);
    return {
      html: `<b>Sample ${i + 1}</b><br>${fx(v.lo, 3)} to ${fx(v.hi, 3)}<br>${kind === 'pred' ? `new y ${fx(v.target, 2)}, ` : ''}${hit ? 'caught' : 'missed'}`,
      box: { x: bplot.L, y: y - 3, w: bplot.R - bplot.L, h: 6 },
    };
  });
  bplot.svg.addEventListener('click', (e) => {
    const ctm = bplot.svg.getScreenCTM();
    if (!ctm) return;
    const pt = bplot.svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const i = barAt(pt.matrixTransform(ctm.inverse()).y);
    if (i >= 0) { pick = i; drawPictures(); }
  });

  /* ---------- checks ---------- */
  window.__regressionConditionsSelfTest = () => {
    const fails = [];
    // t quantiles against scipy.stats.t.ppf(0.975, df)
    for (const [df, want] of [[3, 3.182446], [8, 2.306004], [18, 2.100922], [98, 1.984467]]) {
      const got = tq(0.975, df);
      if (Math.abs(got - want) > 2e-6) fails.push(`t* df ${df}: ${got}, scipy says ${want}`);
    }
    if (Math.abs(tcdf(0, 7) - 0.5) > 1e-12) fails.push('t CDF at 0 is not 0.5');
    // least squares on a tiny data set against numpy.polyfit and the SE_b formula
    const x = [1, 2, 3, 4, 5], y = [2.1, 3.9, 6.2, 7.8, 10.1], f = ols(x, y, 5);
    const want = { a: 0.049999999999997845, b: 1.9899999999999998, s: 0.18885620632287056, seb: 0.05972157622389638 };
    for (const k of Object.keys(want)) if (Math.abs(f[k] - want[k]) > 1e-9) fails.push(`ols ${k} = ${f[k]}, numpy says ${want[k]}`);
    if (Math.abs(f.seb - f.s / Math.sqrt(f.sxx)) > 1e-12) fails.push('SE_b is not s / √Sxx');
    // the generator: the same seed gives the same stream, and it matches an independent Python mulberry32
    const g1 = mulberry32(42), g2 = mulberry32(42), ref = [0.6011037519201636, 0.44829055899754167, 0.8524657934904099];
    for (let i = 0; i < 3; i++) { const v = g1(); if (Math.abs(v - ref[i]) > 1e-15) fails.push(`mulberry32(42) value ${i} = ${v}, Python says ${ref[i]}`); g2(); }
    const r1 = extend(newRun(model('independent', 1, 12), 7), 50), r2 = extend(newRun(model('independent', 1, 12), 7), 50);
    if (r1.kept[49].f.b !== r2.kept[49].f.b) fails.push('the same seed did not reproduce the same samples');
    // every error generator has SD σ = 3 (40,000 draws, so the SD of the SD estimate is under 0.02)
    for (const [c, kk] of [['none', 0], ['normal', 1], ['normal', 0.5]]) {
      const M = model(c, kk, 20), rng = makeRng(11), N = 40000;
      let s1 = 0, s2 = 0;
      for (let i = 0; i < N; i++) { const e = err(M, rng, SIGMA); s1 += e; s2 += e * e; }
      const sd = Math.sqrt(s2 / N - (s1 / N) ** 2);
      if (Math.abs(sd - SIGMA) > 0.08 || Math.abs(s1 / N) > 0.08) fails.push(`${c} k = ${kk}: error mean ${s1 / N}, SD ${sd}`);
    }
    // with every condition met, the slope interval catches β = 3 about 95% of the time
    const r = extend(newRun(model('none', 0, 20), 2024), 2000), p = r.tally.slope.hit / 2000;
    if (p < 0.93 || p > 0.97) fails.push(`None, N = 2000: slope coverage ${p}`);
    return fails;
  };
  window.__regressionConditionsRun = (cond, k, n, N, seed) => {  // used by the reference check in the notes
    const r = extend(newRun(model(cond, k, n), seed || 1), N);
    const out = { N };
    for (const kind of r.M.kinds) { const T = r.tally[kind]; out[kind] = 100 * T.hit / N; if (kind === 'pred') { out.pred_high = 100 * T.above / N; out.pred_low = 100 * T.below / N; } }
    return out;
  };

  render(C.state);
})();
