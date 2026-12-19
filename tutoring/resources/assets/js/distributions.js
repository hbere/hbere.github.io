/* Distribution cards. Each card's art is its own chart, drawn from the sliders under it, and one helper, card(),
   builds every card's sliders, Reset button, flip, and self-test checks. Nothing is sent anywhere. */
(function () {
  'use strict';
  const { Controls, Plot, fmt, h } = window.Explorer;
  const $ = (id) => document.getElementById(id);

  /* ---------- Formulas ---------- */

  /* Binomial bars: each from the one before it, P(k + 1) = P(k) × (n − k)/(k + 1) × p/(1 − p). */
  function binom(n, p) {
    const P = [Math.pow(1 - p, n)];
    for (let k = 0; k < n; k++) P.push(P[k] * (n - k) / (k + 1) * p / (1 - p));
    return P;
  }
  /* One binomial bar by logs, so a large n cannot underflow the first bar to 0. */
  const binomPmf = (n, p, k) => Math.exp(lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p));
  const geom = (k, p) => Math.pow(1 - p, k - 1) * p;
  const unifP = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));

  /* ln Γ(x) for x ≥ 0.5, Lanczos (g = 7, nine terms), good to about 1e-15. */
  const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lgamma(x) {
    x -= 1;
    let a = LANCZOS[0];
    const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }

  const normPdf = (x, m, s) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
  /* Φ(z) from erfc by the Chebyshev fit in Numerical Recipes (erfcc), relative error under 1.2e-7. */
  function Phi(z) {
    const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + x / 2);
    const r = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return z >= 0 ? 1 - r / 2 : r / 2;
  }
  const tPdf = (t, df) => Math.exp(lgamma((df + 1) / 2) - lgamma(df / 2) - ((df + 1) / 2) * Math.log(1 + t * t / df)) / Math.sqrt(df * Math.PI);
  /* P(|T| < t) for whole-number df, the exact sums in Abramowitz and Stegun 26.7.3 and 26.7.4. */
  function tCentral(t, df) {
    const th = Math.atan(Math.abs(t) / Math.sqrt(df)), c2 = Math.cos(th) ** 2, odd = df % 2;
    let term = 1, sum = 1;
    for (let j = odd ? 3 : 2; j < df; j += 2) { term *= c2 * (j - 1) / j; sum += term; }
    return odd ? 2 / Math.PI * (th + (df > 1 ? Math.sin(th) * Math.cos(th) * sum : 0)) : Math.sin(th) * sum;
  }
  const chiPdf = (x, df) => x <= 0 ? 0 : Math.exp((df / 2 - 1) * Math.log(x) - x / 2 - (df / 2) * Math.LN2 - lgamma(df / 2));
  /* P(χ² ≤ x): the series for the lower incomplete gamma function, summed until a term is too small to matter. */
  function chiCdf(x, df) {
    if (x <= 0) return 0;
    const a = df / 2, y = x / 2;
    let term = 1 / a, sum = term;
    for (let n = 1; n < 1000 && term > sum * 1e-16; n++) { term *= y / (a + n); sum += term; }
    return Math.min(1, sum * Math.exp(-y + a * Math.log(y) - lgamma(a)));
  }
  /* x with f(x) = y for an increasing f, by halving [lo, hi]. */
  function solve(f, y, lo, hi) {
    for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (f(m) < y) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  const tStar = (df, C) => solve((t) => tCentral(t, df), C, 0, 1000);
  const zStar = (C) => solve((z) => 2 * Phi(z) - 1, C, 0, 10);
  const chiStar = (df) => solve((x) => chiCdf(x, df), 0.95, 0, 200);

  /* Events at a steady rate ν: the Poisson count, the exponential wait, and the gamma wait to the k-th event */
  const poisPmf = (m, k) => Math.exp(-m + (k ? k * Math.log(m) : 0) - lgamma(k + 1));
  const poisCdf = (m, k) => { let s = 0; for (let j = 0; j <= k; j++) s += poisPmf(m, j); return s; };
  const expSf = (t, nu) => Math.exp(-nu * Math.max(0, t));
  const expPdf = (t, nu) => t < 0 ? 0 : nu * Math.exp(-nu * t);
  /* The gamma curve for any shape k ≥ 0.5 and rate ν. Its area up to t uses the Poisson count, for a whole k. */
  const gammaPdf = (t, k, nu) => t < 0 ? 0 : t === 0 ? (k === 1 ? nu : 0) : Math.exp(k * Math.log(nu) + (k - 1) * Math.log(t) - nu * t - lgamma(k));
  const gammaSd = (k, nu) => Math.sqrt(k) / nu;
  const gammaCdf = (t, k, nu) => t <= 0 ? 0 : 1 - poisCdf(nu * t, k - 1);
  /* The lognormal from its mean μ and coefficient of variation δ: ln X is normal with mean λ and standard deviation ζ. */
  const lognZeta = (d) => Math.sqrt(Math.log(1 + d * d));
  const lognLam = (m, d) => Math.log(m) - Math.log(1 + d * d) / 2;
  const lognPdf = (x, lam, z) => x <= 0 ? 0 : normPdf(Math.log(x), lam, z) / x;
  const lognCdf = (x, lam, z) => x <= 0 ? 0 : Phi((Math.log(x) - lam) / z);
  const yrs = (t) => `${fmt(t, 1)} ${t === 1 ? 'year' : 'years'}`;
  const SUB = (k) => String(k).replace(/\d/g, (c) => '₀₁₂₃₄₅₆₇₈₉'[c]);
  const gammaLine = (k, nu, t) => `Now P(T${SUB(k)} ≤ ${fmt(t, 1)}) = P(at least ${k} ${k === 1 ? 'event' : 'events'} within ${yrs(t)}) = 1 − poissoncdf(${fmt(nu * t, 2)}, ${k - 1}) = ${fmt(gammaCdf(t, k, nu), 4)}.` + (k === 1 ? ' With k = 1 this is the exponential, 1 − e^(−νt).' : ' Set k = 1 to get the exponential.');

  /* The F distribution: its curve, and its area up to x from the regularized incomplete beta function, by the
     continued fraction in Numerical Recipes (betacf), summed until a step changes it by under 1e-15. */
  function betacf(a, b, x) {
    const tiny = 1e-300, fix = (v) => (Math.abs(v) < tiny ? tiny : v);
    let c = 1, d = 1 / fix(1 - (a + b) * x / (a + 1)), f = d;
    for (let m = 1; m <= 300; m++) {
      let aa = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m));
      d = 1 / fix(1 + aa * d); c = fix(1 + aa / c); f *= d * c;
      aa = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1));
      d = 1 / fix(1 + aa * d); c = fix(1 + aa / c); f *= d * c;
      if (Math.abs(d * c - 1) < 1e-15) break;
    }
    return f;
  }
  function ibeta(x, a, b) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  const fPdf = (x, d1, d2) => x <= 0 ? 0 : Math.exp((d1 / 2) * Math.log(d1) + (d2 / 2) * Math.log(d2) + (d1 / 2 - 1) * Math.log(x) - ((d1 + d2) / 2) * Math.log(d1 * x + d2) + lgamma((d1 + d2) / 2) - lgamma(d1 / 2) - lgamma(d2 / 2));
  const fCdf = (x, d1, d2) => x <= 0 ? 0 : ibeta(d1 * x / (d1 * x + d2), d1 / 2, d2 / 2);
  const fStar = (d1, d2, p = 0.95) => solve((x) => fCdf(x, d1, d2), p, 0, 1e5);
  const fLine = (d1, d2, x) => {
    const P = 1 - fCdf(x, d1, d2), Fs = fStar(d1, d2);   // the root is taken before rounding, so it matches the t card
    return `Now P(F ≥ ${fmt(x, 2)}) = ${fmt(P, 4)} with df₁ = ${d1} and df₂ = ${d2}, and the upper 5% point is ${Fs.toFixed(3)}.` + (d1 === 1 ? ` With df₁ = 1, F is t² for a t with ${d2} ${d2 === 1 ? 'degree' : 'degrees'} of freedom, so t* = √F* = ${Math.sqrt(Fs).toFixed(3)} for 95% confidence.` : ' Set df₁ = 1 to see t².');
  };

  /* The central limit theorem: three populations on 0 to 10 (weights in %), and the exact distribution of x̄ for a
     sample of n, from combining the population with itself n times. q[i] is P(sum = i), so x̄ = i/n. */
  const CLT_POPS = { skewed: [30, 22, 16, 11, 8, 5, 3, 2, 1, 1, 1], flat: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], two: [5, 15, 20, 8, 2, 0, 2, 8, 20, 15, 5] };
  const CLT_NAMES = { skewed: 'skewed right', flat: 'flat', two: 'two-peaked' };
  const popPmf = (shape) => { const w = CLT_POPS[shape], t = w.reduce((a, b) => a + b, 0); return w.map((v) => v / t); };
  function sumPmf(p, n) {
    let q = [1];
    for (let i = 0; i < n; i++) {
      const r = new Array(q.length + p.length - 1).fill(0);
      q.forEach((a, j) => p.forEach((b, k) => { r[j + k] += a * b; }));
      q = r;
    }
    return q;
  }
  /* Mean, standard deviation, and skewness of the values i/n with chances q[i]. */
  function moments(q, n = 1) {
    let m = 0, v = 0, t = 0;
    q.forEach((c, i) => { m += c * i / n; });
    q.forEach((c, i) => { const d = i / n - m; v += c * d * d; t += c * d * d * d; });
    const sd = Math.sqrt(v), g = t / (v * sd);
    return { mu: m, sd, skew: Math.abs(g) < 1e-9 ? 0 : g };
  }
  const xbarAtLeast = (q, n, c) => q.reduce((a, v, i) => a + (i / n >= c - 1e-9 ? v : 0), 0);
  const cltLine2 = (shape, n) => {
    const g = moments(popPmf(shape)).skew;
    if (g === 0) return `Now n = ${n}. This population is symmetric, so x̄ has skewness 0 at every n, and its bars come close to the normal curve once n is large.`;
    return `Now n = ${n}, so the skewness of x̄ is ${fmt(g, 2)}/√${n} = ${fmt(g / Math.sqrt(n), 2)}.` + (n < 30 ? ` At n = 30 it would be ${fmt(g / Math.sqrt(30), 2)}.` : ' It shrinks as n grows but never reaches 0.') + ' The course uses n ≥ 30, and an extremely skewed population may need a sample much larger than 30.';
  };

  /* Standard deviations of the sampling distributions */
  const sdPhat = (p, n) => Math.sqrt(p * (1 - p) / n);
  const sdXbar = (s, n) => s / Math.sqrt(n);
  const sdPdiff = (p1, p2, n1, n2) => Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
  const sdXdiff = (s1, s2, n1, n2) => Math.sqrt(s1 * s1 / n1 + s2 * s2 / n2);
  const sdSlope = (sigma, sx, n) => sigma / (sx * Math.sqrt(n - 1));
  /* The other readouts */
  const geomSd = (p) => Math.sqrt(1 - p) / p;
  const chiSd = (df) => Math.sqrt(2 * df);
  const unifSd = (a, b) => (b - a) / Math.sqrt(12);
  const largeCounts = (...counts) => counts.every((c) => c >= 10 - 1e-9);  // n·p can land a hair under 10 in floating point

  /* The status lines whose wording turns on a boundary */
  function normalLine(x, z) {
    const a = Math.abs(z), sds = fmt(a, 2) === '1' ? 'standard deviation' : 'standard deviations';
    const band = a <= 1 ? 'inside μ ± σ, where about 68% of values fall' : a <= 2 ? 'inside μ ± 2σ, where about 95% of values fall' : a <= 3 ? 'inside μ ± 3σ, where about 99.7% of values fall' : 'outside μ ± 3σ, where only about 0.3% of values fall';
    return a < 0.005 ? `Now x = ${fmt(x, 1)} is at the mean, ${band}.` : `Now x = ${fmt(x, 1)} is ${fmt(a, 2)} ${sds} ${z > 0 ? 'above' : 'below'} the mean, ${band}.`;
  }
  const chiShape = (df) => df === 1 ? 'the curve rises without bound near 0 and only falls after that' : df === 2 ? 'the curve is highest at 0 and only falls' : `the peak is at df − 2 = ${df - 2}`;
  const cltLine = (n, what, pop) => n >= 30 ? `${what} is approximately normal unless ${pop} is extremely skewed, which can need a much larger n.` : `${what} is approximately normal only if ${pop} is approximately normal.`;

  /* ---------- Drawing ---------- */

  /* A label beside a mark at x, turned to the left within room of the right edge so it stays inside the chart. */
  const mark = (plot, x, y, str, room = 90) => { const end = plot.sx(x) > plot.R - room; plot.text(x, y, str, 'label', { anchor: end ? 'end' : 'start', dx: end ? -4 : 4 }); };
  /* Ticks counted from a center that is a parameter, labeled by name, such as μ − 12, μ, μ + 12 as −12, μ, +12. */
  const around = (name, step) => [-2, -1, 0, 1, 2].map((i) => ({ v: i * step, label: i ? (i > 0 ? '+' : '−') + Math.abs(i * step) : name }));
  /* A status line that says whether a check holds, green when it does. */
  function status(id, text, ok) { const el = $(id); el.textContent = text; if (ok !== undefined) el.classList.toggle('good', ok); }

  /* ---------- One card: sliders, Reset, the flip, and its self-test checks ---------- */

  const checks = [];   // [what, value here, value from scipy (or exact), tolerance]
  let built = 0;   // cards built, so a card whose article is missing fails the self-test instead of being skipped
  function card(id, o) {
    if (!$(id)) return null;   // a card is built only on a page that has its article
    built++;
    const plot = new Plot($(id + '-art'), { width: 480, height: o.height || 200, xmin: 0, xmax: 1, ymin: 0, ymax: 1, pad: { l: 12, r: 12, t: 14, b: 28 }, xTicks: o.xTicks, yTicks: [], label: o.label });
    const C = new Controls($(id + '-ctl'), o.defaults, (s) => o.render(s, plot));
    C.save = () => {};   // the page's #anchor stays in the address bar
    for (const [key, label, options] of o.selects || []) C.select(key, { label, options });
    for (const [key, label, min, max, step] of o.sliders) C.slider(key, { label, min, max, step });
    const flipBtn = $(id + '-flip');
    flipBtn.before(C.button('Reset', () => C.reset(), $(id + '-buttons')));

    /* The flip: one face shows at a time, the other is hidden (so a screen reader reads one face, and the card is the
       height of the face you see). Both faces are in the HTML, and print shows both. The turn is two quarter turns
       with the face swapped at the edge, skipped when you ask for reduced motion. Focus goes to the new face's
       heading. The footer's rarity chip shows on the front only, since the back has its own Rarity section. */
    const el = $(id), front = $(id + '-front'), back = $(id + '-back'), chip = el.querySelector('.chip.rare');
    const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !el.animate;
    // A quarter turn ends within 400 ms even if the animation stalls or is paused, so the flip can never stay busy.
    const turn = (from, to) => {
      const a = el.animate([{ transform: `perspective(1200px) rotateY(${from}deg)` }, { transform: `perspective(1200px) rotateY(${to}deg)` }], { duration: 170, easing: from === 0 ? 'ease-in' : 'ease-out' });
      return Promise.race([a.finished, new Promise((r) => setTimeout(r, 400))]).catch(() => {}).finally(() => a.cancel());
    };
    let busy = false;
    flipBtn.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      try {
        const toBack = back.hidden;
        if (!still()) await turn(0, 90);
        front.hidden = toBack; back.hidden = !toBack; chip.hidden = toBack;
        flipBtn.textContent = toBack ? 'Flip back' : 'Flip for more';
        if (!still()) await turn(-90, 0);
        $(toBack ? id + '-back-name' : id + '-name').focus({ preventScroll: true });
        if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' });
      } finally {
        busy = false;
      }
    });

    o.render(C.state, plot);
    checks.push(...o.checks);
    return C;
  }

  /* ---------- The cards. Every check value is from scipy.stats 1.17 unless it says exact. ---------- */

  const B = binom(10, 0.7);
  card('binomial', {
    label: 'Binomial bar chart',
    defaults: { n: 10, p: 0.7 },
    sliders: [['n', 'Number of trials <i>n</i>', 1, 50, 1], ['p', 'Chance of success <i>p</i>', 0.01, 0.99, 0.01]],
    render(s, plot) {
      const n = s.n, p = s.p, P = binom(n, p), mean = n * p, sd = Math.sqrt(n * p * (1 - p)), q = n * (1 - p);
      const top = P.indexOf(Math.max(...P));
      plot.xStep = Math.max(1, Math.ceil(n / 10)); plot.setWindow(-0.5, n + 0.5, 0, P[top] * 1.18); plot.clear();
      const w = n > 30 ? 0.42 : 0.36;
      P.forEach((v, k) => plot.rect(k - w, 0, k + w, v, k === top ? 'bar hit' : 'bar'));
      plot.line(mean, 0, mean, P[top] * 1.1, 'map');
      mark(plot, mean, P[top] * 1.12, `mean ${fmt(mean, 2)}`);
      plot.svg.setAttribute('aria-label', `Bar chart of the binomial with n = ${n} and p = ${fmt(p, 2)}: one bar for each number of successes from 0 to ${n}. The tallest bar is ${top} successes, with probability ${fmt(P[top], 4)}. The mean is ${fmt(mean, 2)}.`);
      $('binomial-mean').textContent = fmt(mean, 2);
      $('binomial-sd').textContent = fmt(sd, 3);
      const ok = largeCounts(mean, q);
      status('binomial-large', `Now np = ${fmt(mean, 2)} and n(1 − p) = ${fmt(q, 2)}. ` + (ok ? 'Both are at least 10, so a normal curve is a close fit.' : 'They are not both at least 10, so a normal curve is not a close fit yet.'), ok);
    },
    checks: [
      ['binomial P(X = 8), n = 10, p = 0.7', B[8], 0.2334744405, 1e-9],
      ['binomial P(X ≥ 8), n = 10, p = 0.7', B[8] + B[9] + B[10], 0.3827827864, 1e-9],
      ['binomial bars for n = 50, p = 0.01 sum (exact)', binom(50, 0.01).reduce((a, b) => a + b, 0), 1, 1e-12],
      ['binomial P(X = 50), n = 50, p = 0.99 (exact)', binom(50, 0.99)[50], Math.pow(0.99, 50), 1e-12],
      ['binomial tallest bar, n = 10, p = 0.7', B.indexOf(Math.max(...B)), 7, 0],
    ],
  });

  card('geometric', {
    label: 'Geometric bar chart',
    defaults: { p: 0.2, k: 4 },
    sliders: [['p', 'Chance of success <i>p</i>', 0.1, 0.9, 0.01], ['k', 'Trial you ask about <i>k</i>', 1, 20, 1]],
    render(s, plot) {
      const p = s.p, k = s.k, K = Math.max(k, Math.min(50, Math.ceil(Math.log(0.005) / Math.log(1 - p))));  // bars until the tail is under 0.005
      plot.xStep = Math.max(1, Math.ceil(K / 10)); plot.setWindow(0.5, K + 0.5, 0, p * 1.2); plot.clear();
      const w = K > 30 ? 0.42 : 0.36;
      for (let j = 1; j <= K; j++) plot.rect(j - w, 0, j + w, geom(j, p), j === k ? 'bar hit' : 'bar');
      mark(plot, k, geom(k, p) + p * 0.04, `P(X = ${k}) = ${fmt(geom(k, p), 4)}`);
      plot.svg.setAttribute('aria-label', `Bar chart of the geometric with p = ${fmt(p, 2)}: one bar for each trial from 1 to ${K}, each shorter than the one before. Trial ${k} is marked, with probability ${fmt(geom(k, p), 4)}.`);
      $('geometric-mean').textContent = fmt(1 / p, 2);
      $('geometric-sd').textContent = fmt(geomSd(p), 3);
      const none = Math.pow(1 - p, k);
      status('geometric-family', `Now P(X > ${k}) = (1 − ${fmt(p, 2)})^${k} = ${fmt(none, 4)}. In about ${fmt(100 * none, 1)}% of runs the first ${k} trials all fail.`);
    },
    checks: [
      ['geometric P(X = 4), p = 0.2', geom(4, 0.2), 0.1024, 1e-12],
      ['geometric P(X = 1), p = 0.5', geom(1, 0.5), 0.5, 1e-12],
      ['geometric P(X = 10), p = 0.1', geom(10, 0.1), 0.0387420489, 1e-10],
      ['geometric P(X ≤ 4), p = 0.2', [1, 2, 3, 4].reduce((a, j) => a + geom(j, 0.2), 0), 0.5904, 1e-12],
      ['geometric SD, p = 0.2', geomSd(0.2), 4.4721359550, 1e-9],
      ['geometric SD, p = 0.5', geomSd(0.5), 1.4142135624, 1e-9],
    ],
  });

  card('poisson', {
    label: 'Poisson bar chart',
    defaults: { nu: 0.2, t: 10 },
    sliders: [['nu', 'Rate ν, events a year', 0.1, 2, 0.05], ['t', 'Time <i>t</i>, in years', 1, 30, 1]],
    render(s, plot) {
      const nu = s.nu, t = s.t, m = nu * t;
      let K = Math.max(5, Math.ceil(m));
      while (1 - poisCdf(m, K) > 0.005) K++;   // bars until the tail is under 0.005
      const P = Array.from({ length: K + 1 }, (_, k) => poisPmf(m, k)), top = Math.max(...P);
      plot.xStep = Math.max(1, Math.ceil(K / 10)); plot.setWindow(-0.5, K + 0.5, 0, top * 1.2); plot.clear();
      const w = K > 30 ? 0.42 : 0.36;
      P.forEach((v, k) => plot.rect(k - w, 0, k + w, v, k === 0 ? 'bar hit' : 'bar'));
      plot.line(m, 0, m, top * 1.1, 'map');
      mark(plot, m, top * 1.12, `mean ${fmt(m, 2)}`);
      plot.svg.setAttribute('aria-label', `Bar chart of the Poisson with mean νt = ${fmt(m, 2)}: one bar for each count from 0 to ${K}, far enough that the chance of a count above ${K} is at most 0.005. The bar at 0, no events, is marked, with probability ${fmt(P[0], 4)}.`);
      $('poisson-mean').textContent = fmt(m, 2);
      $('poisson-sd').textContent = fmt(Math.sqrt(m), 3);
      status('poisson-family', `Now P(at least one event in ${yrs(t)}) = 1 − e^(−${fmt(m, 2)}) = ${fmt(1 - P[0], 4)}.`);
    },
    checks: [
      ['Poisson P(X = 0), mean 2', poisPmf(2, 0), 0.1353352832, 1e-9],
      ['Poisson P(X = 3), mean 2', poisPmf(2, 3), 0.1804470443, 1e-9],
      ['Poisson P(X = 5), mean 4.5', poisPmf(4.5, 5), 0.1708268585, 1e-9],
      ['Poisson P(X = 60), mean 50', poisPmf(50, 60), 0.0201048721, 1e-9],
      ['Poisson P(X ≤ 3), mean 2', poisCdf(2, 3), 0.8571234605, 1e-9],
      ['Poisson P(X ≥ 1), mean 2, the worked example', 1 - poisPmf(2, 0), 0.8646647168, 1e-9],
      ['Poisson bars for mean 60 up to 120 sum (exact)', poisCdf(60, 120), 1, 1e-9],
    ],
  });

  card('normal', {
    label: 'Normal curve',
    height: 170,
    defaults: { mu: 72, sigma: 8, x: 84 },
    sliders: [['mu', 'Mean μ', 20, 80, 1], ['sigma', 'Standard deviation σ', 2, 20, 0.5], ['x', 'Value <i>x</i>', 0, 100, 0.5]],
    render(s, plot) {
      const m = s.mu, sd = s.sigma, x = s.x, z = (x - m) / sd, top = normPdf(m, m, sd), f = (t) => normPdf(t, m, sd);
      plot.xStep = 10; plot.setWindow(-3, 103, 0, top * 1.2); plot.clear();
      plot.area(f, 0, x, 'shade');
      plot.fn(f, 'curve');
      plot.line(x, 0, x, top * 1.08, 'map');
      mark(plot, x, top * 1.1, `x = ${fmt(x, 1)}`);
      plot.svg.setAttribute('aria-label', `Normal curve with mean ${fmt(m, 1)} and standard deviation ${fmt(sd, 1)}. The area to the left of x = ${fmt(x, 1)} is shaded, ${fmt(Phi(z), 4)} of the total.`);
      $('normal-z').textContent = fmt(z, 3);
      $('normal-p').textContent = fmt(Phi(z), 4);
      status('normal-family', normalLine(x, z));
    },
    checks: [
      ['Φ(−1)', Phi(-1), 0.1586552539, 2e-7],
      ['Φ(0.5)', Phi(0.5), 0.6914624613, 2e-7],
      ['Φ(1.5), the normal worked example', Phi(1.5), 0.9331927987, 2e-7],
      ['Φ(2.5)', Phi(2.5), 0.9937903347, 2e-7],
      ['P(X > 84) for μ = 72, σ = 8', 1 - Phi((84 - 72) / 8), 0.0668072013, 2e-7],
      ['normal line at z = 0 says at the mean', +normalLine(72, 0).includes('is at the mean'), 1, 0],
      ['normal line at z = 1 is singular', +normalLine(80, 1).includes('1 standard deviation above'), 1, 0],
      ['normal line at z = −1.5 is plural', +normalLine(60, -1.5).includes('1.5 standard deviations below'), 1, 0],
    ],
  });

  card('t', {
    label: 't-curve',
    height: 170,
    defaults: { df: 5, C: 95 },
    sliders: [['df', 'Degrees of freedom <i>df</i>', 1, 60, 1], ['C', 'Confidence level <i>C</i>, in %', 80, 99, 1]],
    render(s, plot) {
      const df = s.df, ts = tStar(df, s.C / 100), zs = zStar(s.C / 100);
      plot.xStep = 1; plot.setWindow(-5.3, 5.3, 0, 0.46); plot.clear();
      plot.area((t) => tPdf(t, df), -ts, ts, 'shade');
      plot.fn((t) => normPdf(t, 0, 1), 'parent');
      plot.fn((t) => tPdf(t, df), 'curve');
      if (ts < plot.xmax) { plot.line(ts, 0, ts, 0.42, 'map'); mark(plot, ts, 0.43, `t* = ${ts.toFixed(3)}`); }
      plot.svg.setAttribute('aria-label', `t-curve with df = ${df}, solid, over the standard normal, dashed. The middle ${s.C}% is shaded, from −${ts.toFixed(3)} to ${ts.toFixed(3)}` + (ts < plot.xmax ? '.' : ', past both edges of the picture.'));
      $('t-tstar').textContent = ts.toFixed(3);
      $('t-zstar').textContent = zs.toFixed(3);
      const t3 = +ts.toFixed(3), z3 = +zs.toFixed(3);  // the reader's subtraction uses the numbers shown
      status('t-family', `Now t* = ${t3.toFixed(3)} is ${(t3 - z3).toFixed(3)} more than z* = ${z3.toFixed(3)}, so a t interval is ${fmt(100 * (t3 / z3 - 1), 1)}% wider than a z interval with the same standard deviation.`);
    },
    checks: [
      ['t* for 95%, df = 1', tStar(1, 0.95), 12.7062047362, 1e-6],
      ['t* for 95%, df = 5', tStar(5, 0.95), 2.5705818356, 1e-6],
      ['t* for 95%, df = 15, the t worked example', tStar(15, 0.95), 2.1314495456, 1e-6],
      ['t* for 95%, df = 30', tStar(30, 0.95), 2.0422724563, 1e-6],
      ['t* for 99%, df = 1', tStar(1, 0.99), 63.6567411629, 1e-5],
      ['t* for 90%, df = 10', tStar(10, 0.90), 1.8124611228, 1e-6],
      ['z* for 95%', zStar(0.95), 1.9599639845, 1e-6],
      ['t pdf at 0, df = 1', tPdf(0, 1), 0.3183098862, 1e-9],
      ['t pdf at 1, df = 5', tPdf(1, 5), 0.2196797974, 1e-9],
      ['t pdf at 2, df = 30', tPdf(2, 30), 0.0568522750, 1e-9],
      ['P(T ≤ 2), df = 5', 0.5 + tCentral(2, 5) / 2, 0.9490302606, 1e-9],
      ['t worked example margin', tStar(15, 0.95) * 0.8 / 4, 0.4262899091, 1e-6],
    ],
  });

  card('chisquare', {
    label: 'Chi-square curve',
    defaults: { df: 6, x: 14.2 },
    sliders: [['df', 'Degrees of freedom <i>df</i>', 1, 20, 1], ['x', 'Statistic χ² = <i>x</i>', 0, 50, 0.1]],
    render(s, plot) {
      const df = s.df, x = s.x, f = (t) => chiPdf(t, df), xmax = Math.max(10, df + 5 * Math.sqrt(2 * df), x + 2);
      const top = df === 1 ? 0.6 : f(df - 2) || 0.5, P = 1 - chiCdf(x, df);
      plot.xStep = null; plot.setWindow(-0.03 * xmax, 1.03 * xmax, 0, top * 1.2); plot.clear();
      plot.area(f, x, xmax, 'shade');
      plot.fn(f, 'curve');
      plot.line(x, 0, x, top * 1.08, 'map');
      mark(plot, x, top * 1.1, `χ² = ${fmt(x, 1)}`);
      plot.svg.setAttribute('aria-label', `Chi-square curve with ${df} degrees of freedom, skewed right. The area to the right of ${fmt(x, 1)} is shaded, ${fmt(P, 4)} of the total.`);
      $('chisquare-mean').textContent = df;
      $('chisquare-sd').textContent = fmt(chiSd(df), 3);
      $('chisquare-p').textContent = fmt(P, 4);
      status('chisquare-family', `Now df = ${df}, so ${chiShape(df)}, and the 5% critical value is ${chiStar(df).toFixed(3)}. A statistic past it gives a P-value below 0.05.`);
    },
    checks: [
      ['χ² pdf at 0.5, df = 1', chiPdf(0.5, 1), 0.4393912895, 1e-9],
      ['χ² pdf at 2, df = 4', chiPdf(2, 4), 0.1839397206, 1e-9],
      ['χ² pdf at 12, df = 10', chiPdf(12, 10), 0.0669263088, 1e-9],
      ['χ² P-value for 14.2, df = 6, the worked example', 1 - chiCdf(14.2, 6), 0.0274801195, 1e-9],
      ['χ² P-value for 3, df = 1', 1 - chiCdf(3, 1), 0.0832645167, 1e-9],
      ['χ² P-value for 30, df = 20', 1 - chiCdf(30, 20), 0.0698536607, 1e-9],
      ['χ² 5% critical value, df = 4', chiStar(4), 9.4877290368, 1e-6],
      ['χ² 5% critical value, df = 6', chiStar(6), 12.5915872437, 1e-6],
      ['χ² SD for df = 6', chiSd(6), 3.4641016151, 1e-9],
      ['χ² line at df = 1 says it rises without bound', +chiShape(1).includes('without bound'), 1, 0],
      ['χ² line at df = 2 says highest at 0', +chiShape(2).includes('highest at 0'), 1, 0],
      ['χ² line at df = 3 puts the peak at 1', +chiShape(3).includes('= 1'), 1, 0],
    ],
  });

  card('f', {
    label: 'F curve',
    height: 170,
    defaults: { d1: 15, d2: 20, x: 2.25 },
    sliders: [['d1', 'Numerator <i>df</i>₁', 1, 30, 1], ['d2', 'Denominator <i>df</i>₂', 1, 60, 1], ['x', 'Value <i>x</i>', 0, 8, 0.05]],
    render(s, plot) {
      const d1 = s.d1, d2 = s.d2, x = s.x, f = (t) => fPdf(t, d1, d2), P = 1 - fCdf(x, d1, d2);
      const q995 = fStar(d1, d2, 0.995), xmax = Math.max(5, x + 1, Math.min(30, q995)), past = xmax < q995 ? 1 - fCdf(xmax, d1, d2) : 0;   // out to the 99.5% point, at most 30
      const top = d1 > 2 ? f((d1 - 2) / d1 * d2 / (d2 + 2)) : 1;   // df₁ = 2 starts at 1, df₁ = 1 rises without bound near 0
      plot.xStep = null; plot.setWindow(-0.03 * xmax, 1.03 * xmax, 0, top * 1.25); plot.clear();
      plot.area(f, x, xmax, 'shade');
      plot.fn(f, 'curve');
      plot.line(x, 0, x, top * 1.1, 'map');
      mark(plot, x, top * 1.13, `P(F ≥ ${fmt(x, 2)}) = ${fmt(P, 4)}`, 170);
      if (past) plot.text(xmax, top * 0.3, 'tail goes on →', 'label', { anchor: 'end', dx: -4 });
      plot.svg.setAttribute('aria-label', `F curve with ${d1} and ${d2} degrees of freedom, skewed right. The area to the right of ${fmt(x, 2)} is shaded, ${fmt(P, 4)} of the total` + (past ? `, and ${fmt(past, 4)} of it lies past the right edge of the picture.` : '.'));
      $('f-mean').textContent = d2 > 2 ? fmt(d2 / (d2 - 2), 4) : 'none, df₂ ≤ 2';
      $('f-star').textContent = fStar(d1, d2).toFixed(3);
      status('f-family', fLine(d1, d2, x));
    },
    checks: [
      ['F curve at 2.25, df 15 and 20', fPdf(2.25, 15, 20), 0.0869566688, 1e-9],
      ['F curve at 1, df 1 and 1', fPdf(1, 1, 1), 0.1591549431, 1e-9],
      ['F curve at 0.5, df 2 and 10', fPdf(0.5, 2, 10), 0.5644739301, 1e-9],
      ['F P(F ≤ 1), df 1 and 1', fCdf(1, 1, 1), 0.5, 1e-9],
      ['F P(F ≤ 0.5), df 2 and 10', fCdf(0.5, 2, 10), 0.3790786769, 1e-9],
      ['F P(F ≤ 3), df 5 and 30', fCdf(3, 5, 30), 0.9740630079, 1e-9],
      ['F P(F ≥ 2.25), df 15 and 20, the worked example', 1 - fCdf(2.25, 15, 20), 0.0457413855, 1e-9],
      ['F 5% critical value, df 15 and 20', fStar(15, 20), 2.2032742896, 1e-6],
      ['F 5% critical value, df 1 and 1', fStar(1, 1), 161.4476387976, 1e-5],
      ['F 5% critical value, df 30 and 60', fStar(30, 60), 1.6491410090, 1e-6],
      ['F(1, 5) critical value is t*² for df 5', fStar(1, 5), 6.6078909737, 1e-6],
      ['F(1, 10) P(F ≤ 4) is P(|T| ≤ 2) for df 10', fCdf(4, 1, 10), 0.9266119652, 1e-9],
      ['F(1, 10) P(F ≤ 4) equals the t card (exact)', fCdf(4, 1, 10), tCentral(2, 10), 1e-12],
      ['F line at df₁ = 1 names t²', +fLine(1, 5, 2).includes('F is t² for a t with 5 degrees'), 1, 0],
      ['F line at df₁ = 1 gives t* = 2.571', +fLine(1, 5, 2).includes('t* = √F* = 2.571 for'), 1, 0],
      ['F line at df₁ = 1, df₂ = 4 gives t* = 2.776', +fLine(1, 4, 2).includes('t* = √F* = 2.776 for'), 1, 0],
      ['F upper 2.5% point, df 15 and 20, the two-sided cutoff', fStar(15, 20, 0.975), 2.5730961412, 1e-6],
      ['F upper 0.5% point, df 1 and 5', fStar(1, 5, 0.995), 22.7847805300, 1e-5],
      ['F P(F ≥ 4), df 1 and 5', 1 - fCdf(4, 1, 5), 0.1019394788, 1e-9],
    ],
  });

  card('uniform', {
    label: 'Uniform density',
    height: 160,
    defaults: { a: 0, b: 12, x: 5 },
    sliders: [['a', 'Lowest value <i>a</i>', 0, 9, 0.5], ['b', 'Highest value <i>b</i>', 10, 20, 0.5], ['x', 'Value <i>x</i>', 0, 20, 0.1]],
    render(s, plot) {
      const a = s.a, b = s.b, x = s.x, h = 1 / (b - a), P = unifP(x, a, b);
      plot.xStep = 2; plot.setWindow(-1, 21, 0, h * 1.4); plot.clear();
      if (x > a) plot.rect(a, 0, Math.min(x, b), h, 'shade');
      plot.fn((t) => (t >= a && t <= b ? h : 0), 'curve');
      plot.line(x, 0, x, h * 1.22, 'map');
      mark(plot, x, h * 1.25, `x = ${fmt(x, 1)}`);
      plot.svg.setAttribute('aria-label', `Uniform density from ${fmt(a, 1)} to ${fmt(b, 1)}, a flat line at height ${fmt(h, 4)}. The area to the left of x = ${fmt(x, 1)} is shaded, ${fmt(P, 4)} of the total.`);
      $('uniform-mean').textContent = fmt((a + b) / 2, 2);
      $('uniform-sd').textContent = fmt(unifSd(a, b), 3);
      $('uniform-p').textContent = fmt(P, 4);
      status('uniform-family', `Now X = ${fmt(a, 1)} + ${fmt(b - a, 1)}U, and the curve's height is 1/${fmt(b - a, 1)} = ${fmt(h, 4)} from ${fmt(a, 1)} to ${fmt(b, 1)}.`);
    },
    checks: [
      ['uniform P(3 ≤ X ≤ 7) on 0 to 12, the worked example', unifP(7, 0, 12) - unifP(3, 0, 12), 0.3333333333, 1e-9],
      ['uniform P(X ≤ 5) on 0 to 12', unifP(5, 0, 12), 0.4166666667, 1e-9],
      ['uniform P(X ≤ 6) on 2 to 10', unifP(6, 2, 10), 0.5, 1e-12],
      ['uniform SD on 0 to 12', unifSd(0, 12), 3.4641016151, 1e-9],
      ['uniform SD on 2 to 10', unifSd(2, 10), 2.3094010768, 1e-9],
    ],
  });

  card('exponential', {
    label: 'Exponential curve',
    defaults: { nu: 0.2, t: 10 },
    sliders: [['nu', 'Rate ν, events a year', 0.1, 2, 0.05], ['t', 'Wait <i>t</i>, in years', 0, 60, 0.5]],
    render(s, plot) {
      const nu = s.nu, t = s.t, f = (x) => expPdf(x, nu), xmax = Math.max(5 / nu, t + 2), P = expSf(t, nu);
      plot.xStep = null; plot.setWindow(-0.03 * xmax, 1.03 * xmax, 0, nu * 1.25); plot.clear();
      plot.area(f, t, xmax, 'shade');
      plot.fn(f, 'curve');
      plot.line(t, 0, t, nu * 1.1, 'map');
      mark(plot, t, nu * 1.13, `P(T > ${fmt(t, 1)}) = ${fmt(P, 4)}`, 170);
      plot.svg.setAttribute('aria-label', `Exponential curve with rate ${fmt(nu, 2)} a year, highest at 0 and falling. The area to the right of t = ${fmt(t, 1)} is shaded, ${fmt(P, 4)} of the total.`);
      $('exponential-mean').textContent = fmt(1 / nu, 3);
      $('exponential-sd').textContent = fmt(1 / nu, 3);
      status('exponential-family', `Now P(T > ${fmt(t, 1)}) = e^(−${fmt(nu, 2)} × ${fmt(t, 1)}) = ${fmt(P, 4)}. With no memory, if you have already waited any time with no event, the chance that you wait more than ${yrs(t)} more is still ${fmt(P, 4)}.`);
    },
    checks: [
      ['exponential P(T > 10), ν = 0.2, the worked example', expSf(10, 0.2), 0.1353352832, 1e-9],
      ['exponential P(T ≤ 1), ν = 0.2, the worked example', 1 - expSf(1, 0.2), 0.1812692469, 1e-9],
      ['exponential curve at 3, ν = 0.2', expPdf(3, 0.2), 0.1097623272, 1e-9],
      ['exponential no memory, P(T > 15 given T > 5) (exact)', expSf(15, 0.2) / expSf(5, 0.2), expSf(10, 0.2), 1e-12],
    ],
  });

  card('gamma', {
    label: 'Gamma curve',
    defaults: { k: 2, nu: 0.2, t: 10 },
    sliders: [['k', 'Event number <i>k</i>', 1, 10, 1], ['nu', 'Rate ν, events a year', 0.1, 2, 0.05], ['t', 'Wait <i>t</i>, in years', 0, 150, 0.5]],
    render(s, plot) {
      const k = s.k, nu = s.nu, t = s.t, f = (x) => gammaPdf(x, k, nu), xmax = Math.max((k + 4 * Math.sqrt(k)) / nu, t + 2);
      const top = f((k - 1) / nu), P = gammaCdf(t, k, nu);
      plot.xStep = null; plot.setWindow(-0.03 * xmax, 1.03 * xmax, 0, top * 1.25); plot.clear();
      if (t > 0) plot.area(f, 0, t, 'shade');
      plot.fn(f, 'curve');
      plot.line(t, 0, t, top * 1.1, 'map');
      mark(plot, t, top * 1.13, `P(T${SUB(k)} ≤ ${fmt(t, 1)}) = ${fmt(P, 4)}`, 170);
      plot.svg.setAttribute('aria-label', `Gamma curve for the wait to event ${k} at rate ${fmt(nu, 2)} a year. The area to the left of t = ${fmt(t, 1)} is shaded, ${fmt(P, 4)} of the total.`);
      $('gamma-mean').textContent = fmt(k / nu, 3);
      $('gamma-sd').textContent = fmt(gammaSd(k, nu), 3);
      status('gamma-family', gammaLine(k, nu, t));
    },
    checks: [
      ['gamma P(T₂ ≤ 10), ν = 0.2, the worked example', gammaCdf(10, 2, 0.2), 0.5939941503, 1e-9],
      ['gamma P(T₅ ≤ 30), ν = 0.25', gammaCdf(30, 5, 0.25), 0.8679381437, 1e-9],
      ['gamma with k = 1 is the exponential, P(T ≤ 4), ν = 0.5', gammaCdf(4, 1, 0.5), 0.8646647168, 1e-9],
      ['gamma curve at 10, k = 2, ν = 0.2', gammaPdf(10, 2, 0.2), 0.0541341133, 1e-9],
      ['gamma curve at 7, k = 3, ν = 0.5', gammaPdf(7, 3, 0.5), 0.0924794867, 1e-9],
      ['gamma shape 2, ν = 1/2 is χ² df 4, curve at 2', gammaPdf(2, 2, 0.5), 0.1839397206, 1e-9],
      ['gamma shape 1/2, ν = 1/2 is χ² df 1, curve at 0.5', gammaPdf(0.5, 0.5, 0.5), 0.4393912895, 1e-9],
      ['gamma SD, k = 2, ν = 0.2', gammaSd(2, 0.2), 7.0710678119, 1e-9],
      ['gamma SD, k = 9, ν = 0.5', gammaSd(9, 0.5), 6, 1e-9],
      ['gamma line at k = 1 names the exponential', +gammaLine(1, 0.2, 10).includes('this is the exponential'), 1, 0],
      ['gamma line at k = 1 says 1 event', +gammaLine(1, 0.2, 1).includes('at least 1 event within 1 year)'), 1, 0],
    ],
  });

  card('lognormal', {
    label: 'Lognormal curve',
    height: 150,
    defaults: { mu: 4, d: 0.3, x: 6 },
    sliders: [['mu', 'Mean μ', 1, 20, 0.5], ['d', 'Coefficient of variation δ', 0.1, 1.5, 0.05], ['x', 'Value <i>x</i>', 0, 60, 0.1]],
    render(s, plot) {
      const m = s.mu, d = s.d, x = s.x, z = lognZeta(d), lam = lognLam(m, d), f = (v) => lognPdf(v, lam, z);
      const xmax = Math.max(Math.exp(lam + 2.33 * z), x + 2), top = f(Math.exp(lam - z * z)), P = lognCdf(x, lam, z);
      plot.xStep = null; plot.setWindow(-0.03 * xmax, 1.03 * xmax, 0, top * 1.25); plot.clear();
      if (x > 0) plot.area(f, 0, x, 'shade');
      plot.fn(f, 'curve');
      plot.line(x, 0, x, top * 1.1, 'map');
      mark(plot, x, top * 1.13, `P(X ≤ ${fmt(x, 1)}) = ${fmt(P, 4)}`, 170);
      plot.svg.setAttribute('aria-label', `Lognormal curve with mean ${fmt(m, 1)} and coefficient of variation ${fmt(d, 2)}, skewed right. The area to the left of x = ${fmt(x, 1)} is shaded, ${fmt(P, 4)} of the total.`);
      $('lognormal-lam').textContent = fmt(lam, 4);
      $('lognormal-zeta').textContent = fmt(z, 4);
      $('lognormal-median').textContent = fmt(Math.exp(lam), 3);
      status('lognormal-family', `Now ln X is normal with mean λ = ${fmt(lam, 4)} and standard deviation ζ = ${fmt(z, 4)}. The median e^λ = ${fmt(Math.exp(lam), 3)} is below the mean μ = ${fmt(m, 1)}.`);
    },
    checks: [
      ['lognormal ζ for δ = 0.3', lognZeta(0.3), 0.2935603792, 1e-9],
      ['lognormal λ for μ = 4, δ = 0.3', lognLam(4, 0.3), 1.3432055130, 1e-9],
      ['lognormal z for 6, the worked example', (Math.log(6) - lognLam(4, 0.3)) / lognZeta(0.3), 1.5279785284, 1e-9],
      ['lognormal P(X > 6), μ = 4, δ = 0.3, the worked example', 1 - lognCdf(6, lognLam(4, 0.3), lognZeta(0.3)), 0.0632589345, 2e-7],
      ['lognormal median, μ = 4, δ = 0.3', Math.exp(lognLam(4, 0.3)), 3.8313051409, 1e-9],
      ['lognormal P(X ≤ 5), μ = 10, δ = 1', lognCdf(5, lognLam(10, 1), lognZeta(1)), 0.3386035486, 2e-7],
      ['lognormal curve at 5, μ = 10, δ = 1', lognPdf(5, lognLam(10, 1), lognZeta(1)), 0.0878817267, 1e-9],
    ],
  });

  card('clt', {
    label: 'Exact distribution of x-bar',
    defaults: { shape: 'skewed', n: 5 },
    selects: [['shape', 'Population shape', [['skewed', 'Skewed right'], ['flat', 'Flat'], ['two', 'Two peaks']]]],
    sliders: [['n', 'Sample size <i>n</i>', 1, 40, 1]],
    render(s, plot) {
      const n = s.n, p = popPmf(s.shape), pop = moments(p), q = sumPmf(p, n), se = pop.sd / Math.sqrt(n), g = moments(q, n).skew;
      const top = Math.max(normPdf(pop.mu, pop.mu, se), ...q.map((v) => v * n));   // bar height is chance per unit of x̄
      plot.xStep = 1; plot.setWindow(-0.5, 10.5, 0, top * 1.2); plot.clear();
      q.forEach((v, i) => { if (v * n > top * 1e-3) plot.rect(i / n - 0.4 / n, 0, i / n + 0.4 / n, v * n, 'bar'); });
      plot.fn((x) => normPdf(x, pop.mu, se), 'parent');
      plot.line(pop.mu, 0, pop.mu, top * 1.1, 'map');
      mark(plot, pop.mu, top * 1.12, `μ = ${fmt(pop.mu, 2)}`);
      plot.text(10.5, top * 1.12, `${CLT_NAMES[s.shape][0].toUpperCase() + CLT_NAMES[s.shape].slice(1)}, n = ${n}`, 'label', { anchor: 'end', dx: -4 });
      plot.svg.setAttribute('aria-label', `Exact distribution of x-bar for samples of n = ${n} from the ${CLT_NAMES[s.shape]} population on 0 to 10, as bars, with the normal curve of mean ${fmt(pop.mu, 2)} and standard deviation ${fmt(se, 3)} dashed over them. The skewness of x-bar is ${fmt(g, 2)}.`);
      $('clt-mean').textContent = fmt(pop.mu, 2);
      $('clt-sd').textContent = fmt(se, 3);
      $('clt-skew').textContent = fmt(g, 2);
      status('clt-family', cltLine2(s.shape, n));
    },
    checks: (() => {
      const sk = popPmf('skewed'), q5 = sumPmf(sk, 5), q40 = sumPmf(sk, 40), m5 = moments(q5, 5);
      return [
        ['CLT skewed population mean', moments(sk).mu, 2.03, 1e-12],
        ['CLT skewed population SD', moments(sk).sd, 2.1838269162, 1e-9],
        ['CLT skewed population skewness', moments(sk).skew, 1.3615847536, 1e-9],
        ['CLT x̄ SD at n = 5, from the bars', m5.sd, 0.9766370872, 1e-9],
        ['CLT x̄ skewness at n = 5, from the bars', m5.skew, 0.6089192133, 1e-9],
        ['CLT P(x̄ ≥ 3) at n = 5, skewed', xbarAtLeast(q5, 5, 3), 0.1822460932, 1e-9],
        ['CLT P(x̄ ≥ 2.5) at n = 40, skewed, the worked example exact', xbarAtLeast(q40, 40, 2.5), 0.0967151727, 1e-9],
        ['CLT bars at n = 40 sum to 1 (exact)', q40.reduce((a, b) => a + b, 0), 1, 1e-12],
        ['CLT x̄ SD at n = 5, two peaks', moments(sumPmf(popPmf('two'), 5), 5).sd, 1.5218409904, 1e-9],
        ['CLT P(x̄ ≤ 4) at n = 2, flat', 1 - xbarAtLeast(sumPmf(popPmf('flat'), 2), 2, 4.5), 0.3719008264, 1e-9],
        ['CLT worked example, normal P(x̄ ≥ 2.5)', 1 - Phi((2.5 - moments(sk).mu) / (moments(sk).sd / Math.sqrt(40))), 0.0867313377, 2e-7],
        ['CLT worked example, σ/√40', moments(sk).sd / Math.sqrt(40), 0.3452933535, 1e-9],
        ['CLT worked example, the bar at exactly 2.5', xbarAtLeast(q40, 40, 2.5) - xbarAtLeast(q40, 40, 2.525), 0.0108616083, 1e-9],
        ['CLT worked example, exact P(x̄ > 2.5)', xbarAtLeast(q40, 40, 2.525), 0.0858535644, 1e-9],
        ['CLT line for a flat population says symmetric', +cltLine2('flat', 5).includes('symmetric'), 1, 0],
        ['CLT line for two peaks says once n is large', +cltLine2('two', 2).includes('once n is large'), 1, 0],
        ['CLT line at n = 5, skewed, gives 0.61 and 0.25', +(cltLine2('skewed', 5).includes('= 0.61') && cltLine2('skewed', 5).includes('it would be 0.25')), 1, 0],
      ];
    })(),
  });

  card('phat', {
    label: 'Sampling distribution of p-hat',
    defaults: { n: 50, p: 0.4 },
    sliders: [['n', 'Sample size <i>n</i>', 5, 200, 1], ['p', 'Population proportion <i>p</i>', 0.01, 0.99, 0.01]],
    render(s, plot) {
      const n = s.n, p = s.p, sd = sdPhat(p, n), bars = [];
      for (let k = 0; k <= n; k++) { const d = binomPmf(n, p, k) * n; if (d > 1e-4) bars.push([k / n, d]); }  // height per unit of p̂, so the area is 1
      const top = Math.max(normPdf(p, p, sd), ...bars.map((b) => b[1]));
      plot.xStep = 0.1; plot.setWindow(-0.04, 1.04, 0, top * 1.2); plot.clear();
      for (const [x, d] of bars) plot.rect(x - 0.4 / n, 0, x + 0.4 / n, d, 'bar');
      plot.fn((x) => normPdf(x, p, sd), 'curve');
      plot.line(p, 0, p, top * 1.1, 'map');
      mark(plot, p, top * 1.12, `mean ${fmt(p, 2)}`);
      plot.svg.setAttribute('aria-label', `Sampling distribution of p-hat for n = ${n} and p = ${fmt(p, 2)}: exact bars at each share k/n, with the normal curve over them, centered on ${fmt(p, 2)} with standard deviation ${fmt(sd, 4)}.`);
      $('phat-mean').textContent = fmt(p, 2);
      $('phat-sd').textContent = fmt(sd, 4);
      const a = n * p, b = n * (1 - p), ok = largeCounts(a, b);
      status('phat-family', `Now np = ${fmt(a, 2)} and n(1 − p) = ${fmt(b, 2)}. ` + (ok ? 'Both are at least 10, so Large Counts holds and the normal curve is a close fit.' : 'They are not both at least 10, so Large Counts fails and the normal curve is not a close fit.'), ok);
    },
    checks: [
      ['SD of p̂, p = 0.4, n = 50', sdPhat(0.4, 50), 0.0692820323, 1e-9],
      ['SD of p̂, p = 0.5, n = 100', sdPhat(0.5, 100), 0.05, 1e-12],
      ['SD of p̂, p = 0.1, n = 200', sdPhat(0.1, 200), 0.0212132034, 1e-9],
      ['p̂ worked example, P(p̂ ≥ 0.5)', 1 - Phi((0.5 - 0.4) / sdPhat(0.4, 50)), 0.0744573366, 1e-6],
      ['p̂ worked example on the calculator, σ = 0.0693', 1 - Phi((0.5 - 0.4) / 0.0693), 0.0745100324, 1e-6],
      ['p̂ exact chance, P(X ≥ 25), n = 50, p = 0.4', 1 - [...Array(25).keys()].reduce((a, k) => a + binomPmf(50, 0.4, k), 0), 0.0978073642, 1e-9],
      ['Large Counts holds at n = 100, p = 0.9, where n(1 − p) is 10', +largeCounts(100 * 0.9, 100 * (1 - 0.9)), 1, 0],
      ['Large Counts holds at n = 20, p = 0.5, where np is 10', +largeCounts(20 * 0.5, 20 * 0.5), 1, 0],
      ['Large Counts fails at a count of 9.9', +largeCounts(9.9, 40), 0, 0],
      ['p̂ bars for n = 200, p = 0.01 sum (exact)', [...Array(201).keys()].reduce((a, k) => a + binomPmf(200, 0.01, k), 0), 1, 1e-9],
    ],
  });

  card('xbar', {
    label: 'Sampling distribution of x-bar',
    xTicks: around('μ', 12),
    defaults: { sigma: 10, n: 40 },
    sliders: [['sigma', 'Population standard deviation σ', 1, 12, 0.5], ['n', 'Sample size <i>n</i>', 1, 100, 1]],
    render(s, plot) {
      const sig = s.sigma, n = s.n, sd = sdXbar(sig, n), top = normPdf(0, 0, sd);
      plot.setWindow(-36, 36, 0, top * 1.2); plot.clear();
      plot.fn((x) => normPdf(x, 0, sig), 'parent');
      plot.fn((x) => normPdf(x, 0, sd), 'curve');
      mark(plot, 0, top * 1.08, 'x̄');
      plot.svg.setAttribute('aria-label', `Sampling distribution of x-bar, solid, centered on μ with standard deviation ${fmt(sd, 3)}, over a normal population with standard deviation ${fmt(sig, 1)}, dashed.`);
      $('xbar-sd').textContent = fmt(sd, 3);
      status('xbar-family', `Now n = ${n} is ${n >= 30 ? 'at least' : 'under'} 30, so ` + cltLine(n, 'x̄', 'the population'), n >= 30);
    },
    checks: [
      ['SD of x̄, σ = 10, n = 40', sdXbar(10, 40), 1.5811388301, 1e-9],
      ['SD of x̄, σ = 15, n = 9', sdXbar(15, 9), 5, 1e-12],
      ['SD of x̄, σ = 3, n = 100', sdXbar(3, 100), 0.3, 1e-12],
      ['x̄ worked example, P(x̄ ≤ 25)', Phi((25 - 28) / sdXbar(10, 40)), 0.0288897856, 1e-6],
      ['x̄ line at n = 30 uses the large-sample wording', +cltLine(30, 'x̄', 'the population').includes('unless'), 1, 0],
      ['x̄ line at n = 29 needs a normal population', +cltLine(29, 'x̄', 'the population').includes('only if'), 1, 0],
    ],
  });

  card('phat-diff', {
    label: 'Sampling distribution of the difference of two p-hats',
    height: 130,
    defaults: { p1: 0.6, p2: 0.45, n: 100 },
    sliders: [['p1', 'Proportion <i>p</i><sub>1</sub>', 0.01, 0.99, 0.01], ['p2', 'Proportion <i>p</i><sub>2</sub>', 0.01, 0.99, 0.01], ['n', 'Each sample size <i>n</i>', 5, 300, 1]],
    render(s, plot) {
      const p1 = s.p1, p2 = s.p2, n = s.n, m = p1 - p2, sd = sdPdiff(p1, p2, n, n), top = normPdf(m, m, sd);
      plot.xStep = 0.5; plot.setWindow(-1.08, 1.08, 0, top * 1.2); plot.clear();
      plot.fn((x) => normPdf(x, m, sd), 'curve');
      plot.line(m, 0, m, top * 1.08, 'map');
      mark(plot, m, top * 1.1, `mean ${fmt(m, 2)}`);
      plot.svg.setAttribute('aria-label', `Sampling distribution of p-hat 1 minus p-hat 2 for p1 = ${fmt(p1, 2)}, p2 = ${fmt(p2, 2)}, and samples of ${n}: a normal curve centered on ${fmt(m, 2)} with standard deviation ${fmt(sd, 4)}.`);
      $('phat-diff-mean').textContent = fmt(m, 2);
      $('phat-diff-sd').textContent = fmt(sd, 4);
      const counts = [n * p1, n * (1 - p1), n * p2, n * (1 - p2)], ok = largeCounts(...counts);
      status('phat-diff-family', `Now n₁p₁ = ${fmt(counts[0], 1)}, n₁(1 − p₁) = ${fmt(counts[1], 1)}, n₂p₂ = ${fmt(counts[2], 1)}, and n₂(1 − p₂) = ${fmt(counts[3], 1)}. ` + (ok ? 'All four are at least 10, so Large Counts holds in each sample.' : 'Not all four are at least 10, so Large Counts fails.'), ok);
    },
    checks: [
      ['SD of p̂₁ − p̂₂, 0.6 and 0.45, n = 100', sdPdiff(0.6, 0.45, 100, 100), 0.0698212002, 1e-9],
      ['SD of p̂₁ − p̂₂, 0.5 and 0.2, n = 30', sdPdiff(0.5, 0.2, 30, 30), 0.1169045194, 1e-9],
      ['p̂₁ − p̂₂ worked example, P(diff ≥ 0.2)', 1 - Phi((0.2 - 0.15) / sdPdiff(0.6, 0.45, 100, 100)), 0.2369602101, 1e-6],
    ],
  });

  card('xbar-diff', {
    label: 'Sampling distribution of the difference of two x-bars',
    height: 130,
    xTicks: around('μ₁ − μ₂', 5),
    defaults: { s1: 8, s2: 12, n: 40 },
    sliders: [['s1', 'Standard deviation σ<sub>1</sub>', 1, 15, 0.5], ['s2', 'Standard deviation σ<sub>2</sub>', 1, 15, 0.5], ['n', 'Each sample size <i>n</i>', 2, 100, 1]],
    render(s, plot) {
      const n = s.n, sd = sdXdiff(s.s1, s.s2, n, n), top = normPdf(0, 0, sd);
      plot.setWindow(-15, 15, 0, top * 1.2); plot.clear();
      plot.fn((x) => normPdf(x, 0, sd), 'curve');
      plot.svg.setAttribute('aria-label', `Sampling distribution of x-bar 1 minus x-bar 2 for samples of ${n}: a normal curve centered on mu 1 minus mu 2 with standard deviation ${fmt(sd, 3)}.`);
      $('xbar-diff-sd').textContent = fmt(sd, 3);
      status('xbar-diff-family', `Now both samples have n = ${n}, ${n >= 30 ? 'at least' : 'under'} 30, so ` + cltLine(n, 'x̄₁ − x̄₂', n >= 30 ? 'a population' : 'each population'), n >= 30);
    },
    checks: [
      ['SD of x̄₁ − x̄₂, 8 and 12, n = 40', sdXdiff(8, 12, 40, 40), 2.2803508502, 1e-9],
      ['SD of x̄₁ − x̄₂, 5 and 5, n = 10', sdXdiff(5, 5, 10, 10), 2.2360679775, 1e-9],
      ['x̄₁ − x̄₂ worked example, P(diff ≤ 0)', Phi((0 - 4) / sdXdiff(8, 12, 40, 40)), 0.0397053130, 1e-6],
    ],
  });

  card('slope', {
    label: 'Sampling distribution of the sample slope',
    height: 180,
    xTicks: around('β', 1),
    defaults: { sx: 2.5, n: 20 },
    sliders: [['sx', 'Spread of <i>x</i>, <i>s<sub>x</sub></i>', 0.5, 10, 0.5], ['n', 'Sample size <i>n</i>', 3, 100, 1]],
    render(s, plot) {
      const n = s.n, sd = sdSlope(6, s.sx, n), top = Math.max(normPdf(0, 0, sd), 0.16);  // a wide curve sits low instead of filling the chart
      plot.setWindow(-2.5, 2.5, 0, top * 1.2); plot.clear();
      plot.fn((x) => normPdf(x, 0, sd), 'curve');
      plot.text(-2.4, top * 1.08, 'σ = 6', 'label');
      plot.svg.setAttribute('aria-label', `Sampling distribution of the sample slope b for s_x = ${fmt(s.sx, 1)}, n = ${n}, and sigma = 6: a normal curve centered on beta with standard deviation ${fmt(sd, 4)}.`);
      $('slope-sd').textContent = fmt(sd, 4);
      status('slope-family', `Now df = n − 2 = ${n - 2}, so a 95% interval for β uses t* = ${tStar(n - 2, 0.95).toFixed(3)}.`);
    },
    checks: [
      ['SD of b, σ = 6, s_x = 2.5, n = 20', sdSlope(6, 2.5, 20), 0.5505977613, 1e-9],
      ['SD of b, σ = 1, s_x = 1, n = 10', sdSlope(1, 1, 10), 0.3333333333, 1e-9],
      ['t* for 95%, df = 18, the slope worked example', tStar(18, 0.95), 2.1009220402, 1e-6],
      ['slope worked example, lower end', 2.8 - tStar(18, 0.95) * 0.55, 1.6444928779, 1e-6],
      ['slope worked example, upper end', 2.8 + tStar(18, 0.95) * 0.55, 3.9555071221, 1e-6],
    ],
  });

  /* The printable sheet. The Print the cards button lays the deck out as cut-out cards, 2.5 by 3.5 in, nine to a
     US Letter page, each page of fronts followed by its page of backs (the short .print-back of each card). A back
     sits in the mirrored column of its row, so a two-sided print flipped on the long edge puts it behind its own front.
     The sheet prints in light colors and is removed after printing. An ordinary print still shows both faces stacked. */
  const copy = (el) => {
    const c = el.cloneNode(true);
    c.hidden = false;
    for (const e of [c, ...c.querySelectorAll('[id]')]) if (e.id) e.id += '-print';   // the copies' ids stay unique
    for (const e of c.querySelectorAll('[clip-path]')) e.setAttribute('clip-path', e.getAttribute('clip-path').replace(')', '-print)'));
    return c;
  };
  $('print-cards').addEventListener('click', () => {
    const cards = [...document.querySelectorAll('.dcard')], sheet = h('div', { class: 'sheet' }, document.body), root = document.documentElement, theme = root.dataset.theme;
    const page = () => { const pg = h('div', { class: 'sheet-page' }, sheet); return Array.from({ length: 9 }, () => h('div', { class: 'cell' }, pg)); };
    for (let s = 0; s < cards.length; s += 9) {
      const fronts = page(), backs = page();
      cards.slice(s, s + 9).forEach((card, i) => {
        const front = copy($(card.id + '-front')), chip = card.querySelector('.chip.rare');
        front.querySelector('.dcard-ctl').remove();
        fronts[i].classList.add('dcard'); fronts[i].append(front, copy(chip));
        const back = backs[i - 2 * (i % 3) + 2];   // row i/3, column 2 − i%3
        back.classList.add('dcard'); back.append(copy(card.querySelector('.dcard-top')), copy(card.querySelector('.print-back')), copy(chip));
      });
    }
    root.dataset.theme = 'light';
    document.body.classList.add('print-sheet');
    addEventListener('afterprint', () => {
      sheet.remove();
      document.body.classList.remove('print-sheet');
      if (theme === undefined) delete root.dataset.theme; else root.dataset.theme = theme;
    }, { once: true });
    window.print();
  });

  /* Self-test: [] when every check passes. */
  if (built) checks.push(['distribution cards built on this page', built, 17, 0]);   // 0 on a page with none of them (inference.html)
  const selfTest = () => checks.filter(([, got, want, tol]) => !(Math.abs(got - want) <= tol)).map(([what, got, want]) => `${what} is ${got}, want ${want}`);
  window.__distributionsSelfTest = selfTest;
  /* What the inference cards (inference.js) share with this deck: the card builder, its self-test, and the numerics. */
  window.Cards = { card, mark, status, selfTest, Phi, normPdf, zStar, tPdf, tStar, chiPdf, chiCdf, fPdf, fCdf, ibeta, solve };
})();
