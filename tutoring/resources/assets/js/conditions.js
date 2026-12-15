/* The three conditions (explore/conditions.html): three figures, all drawn from exact formulas, no simulation.
   (A) p̂: the binomial distribution of k/n as bars, the normal model on top, and the Large Counts check.
   (B) x̄: the exact distribution of the mean of n values from a right-skewed gamma population (shape 2, scale 5),
       which is gamma(2n, 5/n), against the normal model with mean μ and SD σ/√n.
   (C) 10%: the factor √((N − n)/(N − 1)) for N = 300 against n/N.
   One Controls object serves all three panels, so the URL hash holds every figure's settings at once (each
   Controls object writes the whole hash, and a second one would wipe the first one's keys). Each panel has its own
   Reset, which puts back only that figure's settings. Nothing is sent anywhere. */
(function () {
  'use strict';
  const { Controls, Plot, fmt, readout, h, niceStep, hoverTip } = window.Explorer;

  /* ---------- maths ---------- */
  // log Γ(x) for x > 0 (Lanczos, g = 7, 9 terms, about 15 significant digits)
  const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lgamma(x) {
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
    x -= 1;
    let a = LG[0];
    const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += LG[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  const binomPmf = (n, p, k) => Math.exp(lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p));
  const gammaPdf = (a, s) => (x) => (x <= 0 ? 0 : Math.exp((a - 1) * Math.log(x) - x / s - lgamma(a) - a * Math.log(s)));
  const normPdf = (m, sd) => (x) => Math.exp(-0.5 * ((x - m) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
  // upper normal tail P(Z > z) (complementary error function, Numerical Recipes erfcc, relative error under 1.2e-7)
  function normSf(z) {
    const x = z / Math.SQRT2, ax = Math.abs(x), t = 1 / (1 + 0.5 * ax);
    const r = t * Math.exp(-ax * ax - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806
      + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return 0.5 * (x >= 0 ? r : 2 - r);
  }
  // Simpson's rule on [a, b] with m (even) steps
  function simpson(f, a, b, m) {
    const dx = (b - a) / m;
    let s = f(a) + f(b);
    for (let i = 1; i < m; i++) s += (i % 2 ? 4 : 2) * f(a + i * dx);
    return s * dx / 3;
  }
  const minus = (s) => String(s).replace(/-/g, '−');
  const sig = (x, d) => minus(Number(x.toPrecision(d || 3)).toString());

  /* ---------- the population for figure B ---------- */
  const K = 2, THETA = 5, MU = K * THETA, SIGMA = Math.sqrt(K) * THETA; // μ = 10, σ = √50 ≈ 7.07
  const xbarPdf = (n) => gammaPdf(n * K, THETA / n);
  // P(x̄ > t), exact: 1 − the integral of the density from 0 to t
  const xbarSf = (n, t) => Math.max(0, 1 - simpson(xbarPdf(n), 0, t, 4000));

  /* ---------- figure C ---------- */
  const NPOP = 300;
  const fpc = (n, N) => Math.sqrt((N - n) / (N - 1));
  const f3 = (x) => x.toFixed(3); // always 3 decimals, so 0.950 keeps its last 0

  /* ---------- controls: one object, three panels ---------- */
  const DEF = { pn: 50, pp: 0.3, pz: false, xn: 5, xpop: true, xz: false, fn: 50 };
  const KEYS = { A: ['pn', 'pp', 'pz'], B: ['xn', 'xpop', 'xz'], C: ['fn'] };
  const panelA = document.getElementById('panel-phat');
  const panelB = document.getElementById('panel-xbar');
  const panelC = document.getElementById('panel-fpc');
  const C = new Controls(panelA, DEF, render);

  function resetKeys(keys) {
    for (const k of keys) { C.state[k] = DEF[k]; if (C.inputs[k]) C.inputs[k].sync(); }
    C.changed();
  }
  function tools(panel, keys) {
    const b = C.buttons(panel);
    C.button('Reset', () => resetKeys(keys), b);
    C.copyLink(b);
  }

  C.slider('pn', { label: 'Sample size n', min: 5, max: 200, step: 1 }, panelA);
  C.slider('pp', { label: 'Population proportion p', min: 0.01, max: 0.99, step: 0.01 }, panelA);
  C.checkbox('pz', { label: 'Zoom in on the bars' }, panelA);
  const outA = readout(panelA);
  tools(panelA, KEYS.A);

  C.slider('xn', { label: 'Sample size n', min: 1, max: 60, step: 1 }, panelB);
  C.checkbox('xpop', { label: 'Show the population' }, panelB);
  C.checkbox('xz', { label: 'Zoom in on <span class="mv">x̄</span>' }, panelB);
  const outB = readout(panelB);
  tools(panelB, KEYS.B);

  C.slider('fn', { label: 'Sample size n (out of N = 300)', min: 1, max: 150, step: 1 }, panelC);
  const outC = readout(panelC);
  tools(panelC, KEYS.C);

  const slot = (id) => document.querySelector(`#${id} .plotslot`);
  const pA = new Plot(slot('fig-phat'), { width: 640, height: 400, xmin: 0, xmax: 1, ymin: 0, ymax: 10, pad: { l: 44, r: 14, t: 14, b: 30 }, label: 'Sampling distribution of p-hat' });
  const pB = new Plot(slot('fig-xbar'), { width: 640, height: 400, xmin: -12, xmax: 40, ymin: 0, ymax: 0.1, pad: { l: 52, r: 14, t: 14, b: 30 }, label: 'Sampling distribution of x-bar' });
  const pC = new Plot(slot('fig-fpc'), { width: 640, height: 400, xmin: 0, xmax: 0.5, ymin: 0.6, ymax: 1.06, xStep: 0.05, yStep: 0.05,
    pad: { l: 44, r: 14, t: 14, b: 30 }, label: 'The 10% factor against n over N' });
  /* A graph narrower than 480 px on screen gets fewer ticks, so its labels do not run together on a phone. */
  const narrow = (pl) => pl.svg.getBoundingClientRect().width < 480;
  /* Each y label goes at the left edge of the frame (Plot puts it on the line x = 0, inside the graph when the
     window starts below 0), and the y label 0 is dropped, so it does not sit on the x label in the corner. */
  function tidyAxes(pl) {
    for (const t of [...pl.gAxes.querySelectorAll('text[text-anchor="end"]')]) {
      if (Math.abs(parseFloat(t.getAttribute('y')) - 4 - pl.B) < 0.5) { t.remove(); continue; }
      t.setAttribute('x', pl.L - 5);
    }
  }
  const stA = document.getElementById('st-phat'), stB = document.getElementById('st-xbar'), stC = document.getElementById('st-fpc');

  /* ---------- (A) p̂ and Large Counts ---------- */
  let pickA = () => null;
  hoverTip(pA.svg, (x, y) => pickA(x, y));
  function renderA(s) {
    const n = s.pn, p = s.pp, q = 1 - p, sd = Math.sqrt(p * q / n);
    const pmf = [];
    for (let k = 0; k <= n; k++) pmf.push(binomPmf(n, p, k));
    const norm = normPdf(p, sd);
    const half = 0.5 / n;
    let x0 = -half, x1 = 1 + half;
    if (s.pz) { x0 = Math.max(x0, p - 5 * sd - 1 / n); x1 = Math.min(x1, p + 5 * sd + 1 / n); }
    const ytop = 1.15 * Math.max(n * Math.max(...pmf), norm(p));
    const nw = narrow(pA);
    pA.xStep = niceStep(x1 - x0, nw ? 5 : 8); pA.yStep = niceStep(ytop, nw ? 4 : 6);
    pA.setWindow(x0, x1, 0, ytop);
    tidyAxes(pA);
    pA.clear();
    const slim = (pA.sx(1 / n) - pA.sx(0)) < 5;
    for (let k = 0; k <= n; k++) {
      if ((k + 0.5) / n < x0 || (k - 0.5) / n > x1) continue;
      pA.rect((k - 0.5) / n, 0, (k + 0.5) / n, n * pmf[k], slim ? 'pbar slim' : 'pbar');
    }
    pA.fn(norm, 'thick c2', { hover: false });
    pA.line(p, 0, p, ytop, 'map');
    pA.text(p, ytop, 'p', 'label labm halo', { dx: 6, dy: 16 });
    pA.text(x1, 0, 'p̂', 'label halo mvt', { anchor: 'end', dx: -6, dy: -8 });

    pickA = (px) => {
      if (px < pA.L || px > pA.R) return null;
      const k = Math.round(pA.ix(px) * n);
      if (k < 0 || k > n) return null;
      const v = k / n;
      return {
        html: `<b><span class="mv">p̂</span> = ${k}/${n} = ${fmt(v, 4)}</b><br>Exact P(<span class="mv">p̂</span> = ${fmt(v, 4)}) = ${sig(pmf[k], 3)}<br>Bar height (probability times n) = ${sig(n * pmf[k], 3)}<br><span class="c2t">Normal curve height</span> = ${sig(norm(v), 3)}`,
        box: { x: pA.sx((k - 0.5) / n), y: pA.sy(n * pmf[k]), w: pA.sx(1 / n) - pA.sx(0), h: pA.sy(0) - pA.sy(n * pmf[k]) },
      };
    };

    // np and n(1 − p) to 2 decimals, compared as shown (60 × 0.4 is 24, never 23.999…)
    const r2 = (x) => Math.round(x * 100) / 100;
    const np = r2(n * p), nq = r2(n * q), ok1 = np >= 10, ok2 = nq >= 10;
    const npS = `np = ${fmt(np, 2)}`, nqS = `n(1 − p) = ${fmt(nq, 2)}`;
    let msg;
    if (ok1 && ok2) msg = `Large Counts passes: ${npS} and ${nqS} are both at least 10.`;
    else if (!ok1 && !ok2) msg = `Large Counts fails: ${npS} and ${nqS} are both less than 10, so both counts are short.`;
    else if (!ok1) msg = `Large Counts fails: ${npS} is less than 10, so the count of successes is short.`;
    else msg = `Large Counts fails: ${nqS} is less than 10, so the count of failures is short.`;
    stA.textContent = msg;
    stA.className = 'status ' + (ok1 && ok2 ? 'good' : 'bad');
    outA.set([
      ['np', fmt(np, 2)],
      ['n(1 − p)', fmt(nq, 2)],
      ['Mean of <span class="mv">p̂</span> = p', fmt(p, 2)],
      ['SD of <span class="mv">p̂</span> = √(p(1 − p)/n)', fmt(sd, 4)],
    ]);
    pA.svg.setAttribute('aria-label', `Bars: the exact sampling distribution of p-hat for n = ${n} and p = ${fmt(p, 2)}. Orange curve: the normal model with mean ${fmt(p, 2)} and SD ${fmt(sd, 4)}. ${msg}`);
  }

  /* ---------- (B) x̄ and the CLT ---------- */
  let pickB = () => null;
  hoverTip(pB.svg, (x, y) => pickB(x, y));
  const popPdf = xbarPdf(1);
  function renderB(s) {
    const n = s.xn, sd = SIGMA / Math.sqrt(n);
    const ex = xbarPdf(n), norm = normPdf(MU, sd);
    // the exact density peaks at its mode, (shape − 1) × scale
    const mode = (n * K - 1) * THETA / n;
    const ytop = 1.15 * Math.max(ex(mode), norm(MU), s.xpop ? popPdf(THETA) : 0);
    let x0 = -12, x1 = 40;
    if (s.xz) { x0 = MU - 4.5 * sd; x1 = MU + 5.5 * sd; }
    const nw = narrow(pB);
    pB.xStep = niceStep(x1 - x0, nw ? 5 : 8); pB.yStep = niceStep(ytop, nw ? 4 : 6);
    pB.setWindow(x0, x1, 0, ytop);
    tidyAxes(pB);
    pB.clear();
    if (s.xpop) pB.area(popPdf, 0, x1, 'popfill');
    pB.line(MU, 0, MU, ytop, 'map');
    pB.text(MU, ytop, 'μ', 'label labm halo', { dx: 6, dy: 16 });
    pB.fn(ex, 'thick c1', { from: Math.max(0, x0), hover: false });
    pB.fn(norm, 'thick c2 dash', { hover: false });
    pB.text(x1, 0, 'x̄', 'label halo mvt', { anchor: 'end', dx: -6, dy: -8 });

    pickB = (px) => {
      if (px < pB.L || px > pB.R) return null;
      const x = pB.ix(px), dots = [{ x: pB.sx(x), y: pB.sy(ex(x)) }, { x: pB.sx(x), y: pB.sy(norm(x)) }];
      let html = `<b><span class="mv">x̄</span> = ${fmt(x, 2)}</b><br><span class="c1t">Exact curve height</span> = ${sig(ex(x), 3)}<br><span class="c2t">Normal curve height</span> = ${sig(norm(x), 3)}`;
      if (s.xpop) html += `<br><span class="c4t">Population curve height</span> = ${sig(popPdf(x), 3)}`;
      return { html, guide: { x: pB.sx(x), y1: pB.T, y2: pB.B }, dots: dots.filter((d) => d.y >= pB.T && d.y <= pB.B) };
    };

    const ok = n >= 30;
    stB.textContent = ok ? `n = ${n} is at least 30, so the CLT rule of thumb is met.`
      : `n = ${n} is less than 30, so the CLT rule of thumb is not met for this skewed population.`;
    stB.className = 'status ' + (ok ? 'good' : 'bad');
    const cut = MU + 2 * sd;
    outB.set([
      ['Mean of <span class="mv">x̄</span> = μ', fmt(MU, 2)],
      ['SD of <span class="mv">x̄</span> = σ/√n', fmt(sd, 3)],
      ['Skewness of <span class="mv">x̄</span>, 2/√(2n) (0 for a normal curve)', fmt(2 / Math.sqrt(n * K), 3)],
      [`Exact P(<span class="mv">x̄</span> &gt; μ + 2 SD) = P(<span class="mv">x̄</span> &gt; ${fmt(cut, 2)})`, fmt(xbarSf(n, cut), 4)],
      ['The same chance from the normal model', fmt(normSf(2), 4)],
    ]);
    pB.svg.setAttribute('aria-label', `Blue curve: the exact sampling distribution of x-bar for samples of n = ${n} from a right-skewed population with mean 10 and SD 7.07. Orange dashed curve: the normal model with mean 10 and SD ${fmt(sd, 3)}.`);
  }

  /* ---------- (C) the 10% factor ---------- */
  let pickC = () => null;
  hoverTip(pC.svg, (x, y) => pickC(x, y));
  function renderC(s) {
    const n = s.fn, N = NPOP, f = fpc(n, N), big = (r) => Math.sqrt(1 - r);
    const nw = narrow(pC);
    pC.xStep = nw ? 0.1 : 0.05; pC.yStep = nw ? 0.1 : 0.05;
    pC.drawFrame();
    tidyAxes(pC);
    pC.clear();
    pC.rect(0.1, pC.ymin, pC.xmax, pC.ymax, 'shade10');
    pC.text(pC.xmax, pC.ymax, 'more than 10%', 'label lab2 halo', { anchor: 'end', dx: -8, dy: 18 });
    pC.fn((r) => fpc(r * N, N), 'thick c1', { from: 1 / N, hover: false });
    pC.line(0.1, pC.ymin, 0.1, pC.ymax, 'map');
    const ring = (n0, cls) => pC.raw('circle', { cx: pC.sx(n0 / N), cy: pC.sy(fpc(n0, N)), r: 9, class: cls }, true);
    ring(30, 'ring3');
    ring(50, 'ring4');
    pC.dot(n / N, f, 'f2', 6);
    // the label for your n sits in the lower left corner, which the curve never reaches (it stays above 0.7)
    pC.text(0, pC.ymin, `your n = ${n}: factor ${f3(f)}`, 'label lab2 halo', { dx: 10, dy: -34 });
    pC.text(pC.xmax, pC.ymin, 'n/N', 'label halo', { anchor: 'end', dx: -8, dy: -8 });
    pC.text(0, pC.ymax, 'factor', 'label halo', { dx: 8, dy: 18 });

    pickC = (px) => {
      if (px < pC.L || px > pC.R) return null;
      const m = Math.max(1, Math.min(150, Math.round(pC.ix(px) * N))), r = m / N;
      return {
        html: `<b>n = ${m}, n/N = ${fmt(r, 3)}</b><br><span class="c1t">Factor for N = 300</span> = ${fmt(fpc(m, N), 4)}<br>Factor for a very large N = ${fmt(big(r), 4)}`,
        guide: { x: pC.sx(r), y1: pC.T, y2: pC.B }, dots: [{ x: pC.sx(r), y: pC.sy(fpc(m, N)) }],
      };
    };

    const ok = n <= 0.1 * N;
    stC.textContent = ok ? `n = ${n} is at most 10% of 300, which is 30, so the 10% condition holds.`
      : `n = ${n} is more than 10% of 300, which is 30, so the 10% condition fails.`;
    stC.className = 'status ' + (ok ? 'good' : 'bad');
    outC.set([
      ['n/N', fmt(n / N, 3)],
      ['Factor √((N − n)/(N − 1))', f3(f)],
      ['Factor for a very large N, √(1 − n/N)', f3(big(n / N))],
      ['The formula’s SD is too high by', `${fmt(100 * (1 / f - 1), 1)}%`],
    ]);
    pC.svg.setAttribute('aria-label', `The factor for N = 300 falls from 1 at n = 1 to ${fmt(fpc(150, N), 3)} at n = 150. At n = ${n} it is ${fmt(f, 3)}.`);
  }

  /* Redraw only the figures whose settings changed. */
  const last = {};
  function render(s) {
    for (const [fig, draw] of [['A', renderA], ['B', renderB], ['C', renderC]]) {
      const sigKey = KEYS[fig].map((k) => s[k]).join('|');
      if (last[fig] === sigKey) continue;
      last[fig] = sigKey;
      draw(s);
    }
  }
  render(C.state);
  let queued = false, lastW = 0;
  window.addEventListener('resize', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const w = pA.svg.getBoundingClientRect().width;
      if (Math.abs(w - lastW) < 1) return;
      lastW = w;
      for (const k in last) delete last[k];
      render(C.state);
    });
  });

  /* The checks behind the figures. window.__conditionsSelfTest() returns every check with its value and a pass flag. */
  window.__conditionsSelfTest = () => {
    const out = [];
    const add = (name, v, want, tol) => out.push({ name, v, want, ok: Math.abs(v - want) <= tol });
    add('lgamma(0.5) = ln √π', lgamma(0.5), 0.5 * Math.log(Math.PI), 1e-12);
    add('lgamma(121) = ln 120!', lgamma(121), 457.8123879812782, 1e-8);
    for (const [n, p] of [[5, 0.01], [50, 0.3], [60, 0.4], [200, 0.5], [200, 0.99]]) {
      let t = 0; for (let k = 0; k <= n; k++) t += binomPmf(n, p, k);
      add(`pmf sums to 1, n = ${n}, p = ${p}`, t, 1, 1e-9);
    }
    let tail = 0; for (let k = 31; k <= 60; k++) tail += binomPmf(60, 0.4, k);
    add('Practice 1 exact, P(X ≥ 31)', tail, 0.0445, 0.00005);
    add('Practice 1 normal', normSf(0.1 / Math.sqrt(0.24 / 60)), 0.0569, 0.00005);
    for (const n of [1, 10, 60]) {
      const sd = SIGMA / Math.sqrt(n);
      add(`gamma density integrates to 1, n = ${n}`, simpson(xbarPdf(n), 0, MU + 30 * sd, 20000), 1, 1e-6);
    }
    let gap = 0;
    const ex = xbarPdf(60), nm = normPdf(MU, SIGMA / Math.sqrt(60));
    for (let x = 5; x <= 15; x += 0.01) gap = Math.max(gap, Math.abs(ex(x) - nm(x)));
    add('n = 60: largest gap between the curves, as a share of the normal peak', gap / nm(MU), 0, 0.08);
    add('P(x̄ > μ + 2 SD), n = 30, exact', xbarSf(30, MU + 2 * SIGMA / Math.sqrt(30)), 0.0292, 0.00005);
    add('factor at n = 30 of 300', fpc(30, 300), 0.9503, 0.00005);
    add('factor at n = 50 of 300', fpc(50, 300), 0.9144, 0.00005);
    add('factor for a very large N at 10%', Math.sqrt(0.9), 0.9487, 0.00005);
    return out;
  };
})();
