/* Numerical routines shared by the engineering probability explorers (reliability, lognormal, return period,
   Monte Carlo, goodness of fit). Φ, Φ⁻¹, the incomplete gamma, the K–S distribution and the seeded generator are
   copied from the public calculator page (samples/tutoring/dist/site/index.html), where each is checked against
   scipy. window.__engSelfTest() re-checks them here against values computed with scipy 1.17. No DOM, no network. */
(function () {
  'use strict';

  // Φ(x): W. J. Cody / Hart double-precision algorithm as given by West (2005), about 1e-15 absolute.
  function Phi(x) {
    const ax = Math.abs(x);
    let c;
    if (ax > 37) c = 0;
    else {
      const e = Math.exp(-ax * ax / 2);
      if (ax < 7.07106781186547) {
        let b = 3.52624965998911e-02 * ax + 0.700383064443688;
        b = b * ax + 6.37396220353165; b = b * ax + 33.912866078383; b = b * ax + 112.079291497871;
        b = b * ax + 221.213596169931; b = b * ax + 220.206867912376;
        c = e * b;
        b = 8.83883476483184e-02 * ax + 1.75566716318264;
        b = b * ax + 16.064177579207; b = b * ax + 86.7807322029461; b = b * ax + 296.564248779674;
        b = b * ax + 637.333633378831; b = b * ax + 793.826512519948; b = b * ax + 440.413735824752;
        c = c / b;
      } else {
        let b = ax + 0.65; b = ax + 4 / b; b = ax + 3 / b; b = ax + 2 / b; b = ax + 1 / b;
        c = e / b / 2.506628274631;
      }
    }
    return x > 0 ? 1 - c : c;
  }
  const phi = (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  const npdf = (x, m, s) => phi((x - m) / s) / s;

  // Φ⁻¹(p): Acklam's rational approximation, then one Halley step for full double precision.
  function PhiInv(p) {
    if (!(p > 0 && p < 1)) return NaN;
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    const pl = 0.02425;
    let x;
    if (p < pl) {
      const q = Math.sqrt(-2 * Math.log(p));
      x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    } else if (p <= 1 - pl) {
      const q = p - 0.5, r = q * q;
      x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    } else {
      const q = Math.sqrt(-2 * Math.log(1 - p));
      x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    const e = Phi(x) - p, u = e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2);
    return x - u / (1 + x * u / 2);
  }

  function lgamma(x) {
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
      12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
    x -= 1; let a = c[0]; const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += c[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  function invert(cdf, p, lo, hi) {   // a monotone CDF, bracket widened, then bisected
    while (cdf(lo) > p) lo = lo * 2 - 1;
    while (cdf(hi) < p) hi = hi * 2 + 1;
    for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (cdf(m) < p) lo = m; else hi = m; if (hi - lo < 1e-14 * (1 + Math.abs(m))) break; }
    return (lo + hi) / 2;
  }
  function gammaQcf(a, x, gln) {
    const TINY = 1e-300; let b = x + 1 - a, c = 1 / TINY, d = 1 / b, h = d;
    for (let i = 1; i < 1000; i++) {
      const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < TINY) d = TINY; c = b + an / c; if (Math.abs(c) < TINY) c = TINY;
      d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-16) break;
    }
    return Math.exp(-x + a * Math.log(x) - gln) * h;
  }
  function gammaP(a, x) {     // regularized lower incomplete gamma P(a, x)
    if (x <= 0) return 0;
    const gln = lgamma(a);
    if (x < a + 1) {
      let ap = a, sum = 1 / a, del = sum;
      for (let n = 0; n < 1000; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-16) break; }
      return sum * Math.exp(-x + a * Math.log(x) - gln);
    }
    return 1 - gammaQcf(a, x, gln);
  }
  const chi2Cdf = (x, k) => gammaP(k / 2, x / 2);
  const chi2Sf = (x, k) => (x <= 0 ? 1 : x / 2 < k / 2 + 1 ? 1 - gammaP(k / 2, x / 2) : gammaQcf(k / 2, x / 2, lgamma(k / 2)));
  const chi2Ppf = (p, k) => invert((x) => chi2Cdf(x, k), p, 0, k + 10);

  // P(D_n < d) for the one-sample Kolmogorov–Smirnov statistic: Marsaglia, Tsang and Wang (2003), exact
  function ksCdf(n, d) {
    if (d <= 0) return 0; if (d >= 1) return 1;
    const k = Math.floor(n * d) + 1, m = 2 * k - 1, h = k - n * d;
    const H = Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => (i - j + 1 >= 0 ? 1 : 0)));
    for (let i = 0; i < m; i++) { H[i][0] -= Math.pow(h, i + 1); H[m - 1][i] -= Math.pow(h, m - i); }
    H[m - 1][0] += 2 * h - 1 > 0 ? Math.pow(2 * h - 1, m) : 0;
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (i - j + 1 > 0) for (let g = 1; g <= i - j + 1; g++) H[i][j] /= g;
    const mul = (A, B) => A.map((r) => B[0].map((_, j) => { let s = 0; for (let t = 0; t < m; t++) s += r[t] * B[t][j]; return s; }));
    function pow(A, e) {   // returns [matrix, base-10 exponent]
      if (e === 1) return [A, 0];
      const [B, eb] = pow(A, Math.floor(e / 2)); let C = mul(B, B), ec = 2 * eb;
      if (e % 2) C = mul(A, C);
      if (C[k - 1][k - 1] > 1e140) { C = C.map((r) => r.map((v) => v * 1e-140)); ec += 140; }
      return [C, ec];
    }
    let [Q, eQ] = pow(H, n), s = Q[k - 1][k - 1];
    for (let i = 1; i <= n; i++) { s = s * i / n; if (s < 1e-140) { s *= 1e140; eQ -= 140; } }
    return s * Math.pow(10, eQ);
  }
  const ksSf = (n, d) => Math.max(0, 1 - ksCdf(n, d));
  const ksCrit = (n, alpha) => invert((d) => ksCdf(n, d), 1 - alpha, 0, 1);

  // Seeded uniform generator (mulberry32) and a standard normal from it (Box–Muller, both values used).
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function normalGen(rand) {
    let spare = null;
    return function () {
      if (spare !== null) { const s = spare; spare = null; return s; }
      let u = 0; while (u === 0) u = rand();
      const v = rand(), r = Math.sqrt(-2 * Math.log(u));
      spare = r * Math.sin(2 * Math.PI * v);
      return r * Math.cos(2 * Math.PI * v);
    };
  }

  /* ---------- engineering formulas (each displayed number on the pages comes from one of these) ---------- */

  // Lognormal parameters from the mean and COV of X: ζ² = ln(1 + δ²), λ = ln μ − ζ²/2.
  function lnParams(mu, cov) {
    const z2 = Math.log(1 + cov * cov);
    return { zeta: Math.sqrt(z2), lam: Math.log(mu) - z2 / 2 };
  }
  const lnpdf = (x, lam, zeta) => (x > 0 ? npdf(Math.log(x), lam, zeta) / x : 0);
  const lnCdf = (x, lam, zeta) => (x > 0 ? Phi((Math.log(x) - lam) / zeta) : 0);

  // Load S and capacity R, both normal or both lognormal (independent). Failure is R < S.
  function reliab(muR, sdR, muS, sdS, kind) {
    if (kind === 'lognormal') {
      const r = lnParams(muR, sdR / muR), s = lnParams(muS, sdS / muS);
      const mM = r.lam - s.lam, sM = Math.hypot(r.zeta, s.zeta), beta = mM / sM;
      return { kind, mM, sM, beta, pf: Phi(-beta), r, s, sf: muR / muS };
    }
    const mM = muR - muS, sM = Math.hypot(sdR, sdS), beta = mM / sM;
    return { kind: 'normal', mM, sM, beta, pf: Phi(-beta), sf: muR / muS };
  }

  // Return period T, design life n: P(at least one exceedance) = 1 − (1 − 1/T)ⁿ.
  function retper(T, n) {
    const p = 1 / T, none = Math.pow(1 - p, n);
    return {
      p, none, atLeast: 1 - none, shortcut: n / T, expApprox: 1 - Math.exp(-n / T),
      n50: Math.log(0.5) / Math.log(1 - p),                      // years until the chance of at least one reaches 50%
      T10: 1 / (1 - Math.pow(0.9, 1 / n)),                         // return period that keeps the risk over n years at 10%
    };
  }

  /* Numbers for display. sig(): 3 significant figures in plain decimals down to 1e-4, then a × 10ⁿ form. */
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function sig(x, n) {
    if (n === undefined) n = 3;
    if (!isFinite(x)) return '—';
    if (x === 0) return '0';
    const ax = Math.abs(x);
    let s;
    if (ax >= 1e-4) {
      const d = Math.max(0, n - 1 - Math.floor(Math.log10(ax)));
      s = x.toFixed(Math.min(d, 12));
    } else {
      const [m, e] = x.toExponential(n - 1).split('e');
      s = m + ' × 10' + String(parseInt(e, 10)).split('').map((ch) => SUP[ch]).join('');
    }
    return s.replace('-', '−');
  }
  // "1 in N" for a probability, N rounded to 3 significant figures and grouped.
  function oneIn(p) {
    if (!(p > 0)) return '—';
    const N = 1 / p;
    if (N < 10) return '1 in ' + (Math.round(N * 10) / 10);
    if (N >= 1e9) return '1 in ' + sig(N / 1e9) + ' billion';
    if (N >= 1e6) return '1 in ' + sig(N / 1e6) + ' million';
    const k = Math.pow(10, Math.max(0, Math.floor(Math.log10(N)) - 2));
    return '1 in ' + (Math.round(N / k) * k).toLocaleString('en-US');
  }

  /* Self-test: every routine against scipy 1.17 values (computed in Python; see the commit for the script). */
  const REF = {
    Phi: [[-8, 6.22096057427174e-16], [-5, 2.8665157187919344e-07], [-3, 0.001349898031630093], [-2, 0.022750131948179198],
      [-1.2816, 0.09999150009767521], [0, 0.5], [1, 0.8413447460685429], [2.5, 0.9937903346742238]],
    PhiInv: [[0.001, -3.090232306167813], [0.025, -1.9599639845400545], [0.5, 0], [0.9, 1.2815515655446004], [0.999999, 4.753424308817087]],
    chi2Sf: [[[5.33, 3], 0.14916753903663962], [[11.07, 5], 0.05000961862240546], [[14.067140449340169, 7], 0.05]],
    chi2Ppf: [[[0.95, 1], 3.8414588206941205], [[0.95, 7], 14.067140449340167], [[0.95, 5], 11.070497693516351]],
    ksCrit: [[[10, 0.05], 0.409246084777504], [[40, 0.05], 0.21011517372298713]],
  };
  function selfTest() {
    const out = [];
    // relative tolerance, so a tail probability of 1e-16 is checked to its own precision
    const near = (name, got, want, rel) => {
      const ok = isFinite(got) && Math.abs(got - want) <= rel * Math.max(Math.abs(want), 1e-300) + (want === 0 ? 1e-12 : 0);
      out.push({ name, got, want, ok });
    };
    // beyond |x| = 7.07 Cody's continued fraction is good to about 1e-8 relative; elsewhere to 1e-15 absolute
    for (const [x, v] of REF.Phi) near(`Phi(${x})`, Phi(x), v, Math.abs(x) > 7 ? 1e-7 : 1e-9);
    for (const [p, v] of REF.PhiInv) near(`PhiInv(${p})`, PhiInv(p), v, 1e-9);
    for (const [[x, k], v] of REF.chi2Sf) near(`chi2Sf(${x}, ${k})`, chi2Sf(x, k), v, 1e-8);
    for (const [[p, k], v] of REF.chi2Ppf) near(`chi2Ppf(${p}, ${k})`, chi2Ppf(p, k), v, 1e-8);
    for (const [[n, a], v] of REF.ksCrit) near(`ksCrit(${n}, ${a})`, ksCrit(n, a), v, 1e-8);
    const ln = lnParams(400, 0.5);
    near('lnParams(400, 0.5).lam', ln.lam, 5.879892771450876, 1e-12);
    near('lnParams(400, 0.5).zeta', ln.zeta, 0.47238072707743883, 1e-12);
    const r = reliab(300, 30, 200, 40, 'normal');
    near('reliab(300, 30, 200, 40).beta', r.beta, 2, 1e-12);
    near('reliab(300, 30, 200, 40).pf', r.pf, 0.022750131948179198, 1e-9);
    near('retper(100, 100).atLeast', retper(100, 100).atLeast, 0.6339676587267709, 1e-12);
    return out;
  }

  window.EngMath = {
    Phi, PhiInv, phi, npdf, lgamma, invert, gammaP, chi2Cdf, chi2Sf, chi2Ppf, ksCdf, ksSf, ksCrit,
    mulberry32, normalGen, lnParams, lnpdf, lnCdf, reliab, retper, sig, oneIn, selfTest,
  };
  window.__engSelfTest = selfTest;
})();
