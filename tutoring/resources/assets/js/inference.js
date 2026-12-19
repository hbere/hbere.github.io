/* Inference cards. Each card is one procedure for one parameter, an interval and a test, built with the distribution
   deck's card() and numerics (distributions.js, window.Cards). You type summary statistics into number boxes, and the
   chart shows the sampling distribution under H₀ with the P-value shaded, or the estimate with its interval. */
(function () {
  'use strict';
  const { fmt, h } = window.Explorer;
  const { card, mark, status, selfTest, Phi, normPdf, zStar, tPdf, chiPdf, chiCdf, fPdf, fCdf, ibeta, solve } = window.Cards;
  const $ = (id) => document.getElementById(id);

  /* ---------- Numbers ---------- */

  const tTail2 = (t, df) => ibeta(df / (df + t * t), df / 2, 0.5);   // P(|T| ≥ |t|), for any df > 0, Welch's included
  const tStarAny = (df, C) => solve((t) => 1 - tTail2(t, df), C, 0, 1000);
  /* A P-value from the two-tailed area and the sign of the statistic, for Hₐ ≠ (ne), > (gt), or < (lt) */
  const pFrom = (two, stat, ha) => (ha === 'ne' ? two : (stat >= 0) === (ha === 'gt') ? two / 2 : 1 - two / 2);
  const zP = (z, ha) => pFrom(2 * Phi(-Math.abs(z)), z, ha);
  const tP = (t, df, ha) => pFrom(tTail2(t, df), t, ha);
  /* The standard errors and the statistic, as render() uses them, so the self-test checks the page's own formulas */
  const seProp = (p, n) => Math.sqrt(p * (1 - p) / n);   // the test uses p₀, the interval p̂
  const seTwoProps = (p1, n1, p2, n2) => Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);   // unpooled, for the interval
  const pooled = (x1, n1, x2, n2) => (x1 + x2) / (n1 + n2);
  const sePooled = (pc, n1, n2) => Math.sqrt(pc * (1 - pc) * (1 / n1 + 1 / n2));   // pooled, for the test
  const seMean = (s, n) => s / Math.sqrt(n);
  const seWelch = (s1, n1, s2, n2) => Math.sqrt(s1 * s1 / n1 + s2 * s2 / n2);
  const statistic = (est, h0, se) => (est - h0) / se;
  const welchDf = (s1, n1, s2, n2) => { const a = s1 * s1 / n1, b = s2 * s2 / n2; return (a + b) ** 2 / (a * a / (n1 - 1) + b * b / (n2 - 1)); };
  const dfWords = (df) => `${fmt(df, 2)} degree${df === 1 ? '' : 's'} of freedom`;
  const edgeNote = (past) => (past > 0 ? `, and ${fmt(past, 4)} of the curve's area lies past the edges of the picture` : '');
  const pfmt = (P) => (!isFinite(P) ? 'none' : P >= 0.001 ? fmt(P, 4) : P >= 1e-6 ? P.toPrecision(2) : 'less than 0.000001');
  /* Two-way table: expected counts, χ², df. A row or column with no counts makes an expected count 0, and χ² NaN. */
  function chiTable(T) {
    const R = T.map((r) => r.reduce((a, b) => a + b, 0)), K = T[0].map((_, j) => T.reduce((a, r) => a + r[j], 0)), N = R.reduce((a, b) => a + b, 0);
    const E = T.map((r, i) => r.map((_, j) => (N ? R[i] * K[j] / N : 0))), minE = Math.min(...E.flat());
    let x = 0;
    T.forEach((r, i) => r.forEach((o, j) => { x += (o - E[i][j]) ** 2 / E[i][j]; }));
    return { E, minE, x: minE > 0 ? x : NaN, df: (T.length - 1) * (T[0].length - 1) };
  }
  function gofStat(O, p) {
    const n = O.reduce((a, b) => a + b, 0), E = p.map((q) => q * n), minE = Math.min(...E);
    return { E, minE, x: minE > 0 ? O.reduce((a, o, i) => a + (o - E[i]) ** 2 / E[i], 0) : NaN, df: O.length - 1 };
  }
  function anovaStat(G) {   // G: [n, mean, sd] for each group
    const N = G.reduce((a, g) => a + g[0], 0), k = G.length, m = G.reduce((a, g) => a + g[0] * g[1], 0) / N;
    const msg = G.reduce((a, g) => a + g[0] * (g[1] - m) ** 2, 0) / (k - 1), mse = G.reduce((a, g) => a + (g[0] - 1) * g[2] ** 2, 0) / (N - k);
    return { m, msg, mse, F: msg / mse, d1: k - 1, d2: N - k };
  }

  /* ---------- Drawing ---------- */

  const EDGE = 4.2;
  /* The z or t curve under H₀, with the P-value's tail or tails shaded and the statistic marked. A t-curve with few df
     has heavy tails, so its window goes out to the 99.5% point, at most 12. Returns the area past both edges. */
  function drawTest(plot, kind, stat, df, ha) {
    const f = kind === 'z' ? (x) => normPdf(x, 0, 1) : (x) => tPdf(x, df), top = f(0);
    const q995 = kind === 'z' ? 0 : tStarAny(df, 0.99), E = Math.max(EDGE, Math.min(12, q995)), past = q995 > E ? tTail2(E, df) : 0;
    const step = E > 8 ? 4 : E > 5 ? 2 : 1, m = Math.floor((E - 0.15) / step);   // tick numbers stay inside the edges
    plot.xTicks = Array.from({ length: 2 * m + 1 }, (_, i) => ({ v: (i - m) * step, label: fmt((i - m) * step) })); plot.setWindow(-E, E, 0, top * 1.3); plot.clear();
    if (isFinite(stat)) {
      const a = Math.abs(stat);
      if (ha === 'ne') { plot.area(f, -E, -a, 'shade'); plot.area(f, a, E, 'shade'); }
      else if (ha === 'gt') plot.area(f, stat, E, 'shade');
      else plot.area(f, -E, stat, 'shade');
    }
    plot.fn(f, 'curve');
    if (isFinite(stat)) {
      const x = Math.max(-E + 0.05, Math.min(E - 0.05, stat));
      plot.line(x, 0, x, top * 1.12, 'map');
      mark(plot, x, top * 1.16, `${kind} = ${fmt(stat, 3)}${Math.abs(stat) > E ? ', off the edge' : ''}`, 170);
    }
    if (past) plot.text(E, top * 0.3, 'tails go on →', 'label', { anchor: 'end', dx: -4 });
    return past;
  }
  /* The estimate's sampling distribution, centered on the estimate, with the middle C% shaded between the interval's ends. */
  const zeroSE = (est, d) => `SE = 0, so the interval is just ${fmt(est, d)}`;
  /* The chart's description in interval mode. what names the curve and its center. */
  const intervalLabel = (what, est, se, crit, C, d) => (se > 0 ? `${what} = ${fmt(est, d)}, with the middle ${fmt(C, 1)}% shaded from ${fmt(est - crit * se, d)} to ${fmt(est + crit * se, d)}.` : `Interval chart. ${zeroSE(est, d)}, and no curve is drawn.`);
  function drawInterval(plot, est, se, crit, kind, df, d) {
    plot.xTicks = [];   // no axis numbers: the two ends carry the numbers, and they stay clear of the edges
    if (!(se > 0)) {
      plot.setWindow(est - 1, est + 1, 0, 1); plot.clear();
      plot.line(est, 0, est, 0.8, 'map'); mark(plot, est, 0.86, zeroSE(est, d), 240);
      return;
    }
    const f = kind === 'z' ? (x) => normPdf((x - est) / se, 0, 1) / se : (x) => tPdf((x - est) / se, df) / se;
    const top = f(est), half = Math.max(EDGE, 2 * crit) * se, lo = est - crit * se, hi = est + crit * se;
    plot.setWindow(est - half, est + half, 0, top * 1.35); plot.clear();
    plot.area(f, lo, hi, 'shade');
    plot.fn(f, 'curve');
    plot.line(lo, 0, lo, top * 1.12, 'map'); plot.line(hi, 0, hi, top * 1.12, 'map');
    plot.text(lo, top * 1.2, fmt(lo, d), 'label', { anchor: 'end', dx: -3 });
    plot.text(hi, top * 1.2, fmt(hi, d), 'label', { dx: 3 });
  }
  /* A right-skewed curve (chi-square or F) with the upper tail past the statistic shaded. The window goes out to the
     99.5% point q995, at most 30, as on the F card. upper(x) is the area to the right of x. Returns the area past the
     right edge. */
  function drawUpper(plot, f, upper, stat, q995, top, name) {
    const xmax = Math.max(5, Math.min(30, q995), isFinite(stat) ? Math.min(30, stat * 1.1) : 0), past = xmax < q995 ? upper(xmax) : 0;
    plot.xTicks = null; plot.xStep = null; plot.setWindow(-0.03 * xmax, 1.03 * xmax, 0, top * 1.3); plot.clear();
    const x = Math.min(stat, xmax);
    if (isFinite(stat)) plot.area(f, x, xmax, 'shade');
    plot.fn(f, 'curve');
    if (isFinite(stat)) { plot.line(x, 0, x, top * 1.12, 'map'); mark(plot, x, top * 1.16, `${name} = ${fmt(stat, 3)}${stat > xmax ? ', off the edge' : ''}`, 170); }
    if (past) plot.text(xmax, top * 0.3, 'tail goes on →', 'label', { anchor: 'end', dx: -4 });
    return past;
  }
  /* The upper-tail area. Far out in the tail the series in chiCdf stops converging, and the area there is 0 to many places. */
  const chiP = (x, df) => { const c = chiCdf(x, df); return isFinite(c) ? Math.max(0, 1 - c) : x > df ? 0 : NaN; };
  const chiTop = (df) => (df === 1 ? 0.6 : df === 2 ? 0.5 : chiPdf(df - 2, df));
  const chiQ = (df) => solve((x) => chiCdf(x, df), 0.995, 0, 1000);
  const fP = (x, d1, d2) => 1 - fCdf(x, d1, d2), fQ = (d1, d2) => solve((x) => fCdf(x, d1, d2), 0.995, 0, 1e5);
  /* The test's condition on expected counts: greater than 5 (Course and Exam Description), with exactly 5 borderline,
     since the exam notes say at least 5. Returns the live line and whether it holds. */
  function expLine(minE) {
    if (!(minE > 0)) return ['Now an expected count is 0, so χ² cannot be found.', false];
    const head = `Now the smallest expected count is ${fmt(minE, 2)}. `;
    if (Math.abs(minE - 5) < 1e-9) return [head + 'That is exactly 5, a borderline case: the Course and Exam Description asks for greater than 5, and the exam notes for at least 5. Say so in your answer.', false];
    return minE > 5 ? [head + 'All are greater than 5, so the expected counts condition holds.', true] : [head + 'Not all are greater than 5, so the expected counts condition fails.', false];
  }

  /* ---------- Inputs: number boxes, a choice, and a two-way switch, all kept in the card's Controls state ---------- */

  /* The card's note line, under its boxes, says when a typed value was changed, as the slider note in controls.js does */
  const note = (C, text) => { const el = $(`${C.panel.id.slice(0, -4)}-note`); if (!el) return; el.textContent = text || ''; el.hidden = !text; };
  function numberInput(C, key, inp, min, max, step) {
    const sync = () => { inp.value = C.state[key]; };
    inp.addEventListener('change', () => {
      const x = parseFloat(inp.value);   // a typed value outside the range or between steps goes to the nearest one the card can use
      if (isFinite(x)) {
        const v = C.state[key] = +Math.min(max, Math.max(min, min + Math.round((x - min) / step) * step)).toFixed(6);
        note(C, Math.abs(v - x) < 1e-9 ? '' : x < min ? `You typed ${fmt(x, 6)}. The smallest value here is ${fmt(min, 6)}, so it is set to ${fmt(v, 6)}.`
          : x > max ? `You typed ${fmt(x, 6)}. The largest value here is ${fmt(max, 6)}, so it is set to ${fmt(v, 6)}.`
          : `You typed ${fmt(x, 6)}. This box moves in steps of ${fmt(step, 6)}, so it is set to the nearest step, ${fmt(v, 6)}.`);
      } else note(C, '');
      sync(); C.changed();
    });
    inp.id = `${C.panel.id.slice(0, -4)}-${key}`;   // the card's id, then the state key, so a test can find the box
    C.inputs[key] = { input: inp, sync };
    sync();
  }
  function field(C, parent, key, label, min, max, step, mode, cls = 'nb') {
    const wrap = h('label', { class: cls }, parent);
    if (mode) wrap.dataset.mode = mode;
    h('span', null, wrap).innerHTML = label;
    numberInput(C, key, h('input', { type: 'number', class: 'numbox', min, max, step: 'any', inputmode: 'decimal' }, wrap), min, max, step);
  }
  function choice(C, parent, key, label, options, mode) {
    const wrap = h('label', { class: 'nb' }, parent);
    if (mode) wrap.dataset.mode = mode;
    h('span', null, wrap).innerHTML = label;
    const sel = h('select', { id: `${C.panel.id.slice(0, -4)}-${key}` }, wrap);
    for (const [v, t] of options) h('option', { value: v }, sel, t);
    const sync = () => { sel.value = C.state[key]; };
    sel.addEventListener('change', () => { C.state[key] = sel.value; C.changed(); });
    C.inputs[key] = { input: sel, sync };
    sync();
  }
  function seg(C, parent, key, label, options) {
    const g = h('div', { class: 'seg', role: 'group', 'aria-label': label }, parent), bs = [];
    const sync = () => bs.forEach(([v, b]) => b.setAttribute('aria-pressed', String(v === C.state[key])));
    for (const [v, t] of options) {
      const b = h('button', { type: 'button' }, g, t);
      b.addEventListener('click', () => { C.state[key] = v; sync(); C.changed(); });
      bs.push([v, b]);
    }
    C.inputs[key] = { sync };
    sync();
  }
  const grid = (C) => h('div', { class: 'nbgrid' }, C.panel);
  const MODE = [['test', 'Test'], ['interval', 'Interval']];
  const conf = (C, g) => field(C, g, 'C', 'Level <i>C</i>, %', 50, 99.9, 0.1, 'interval');
  /* A table of number boxes, each with a line under it for its expected count. cells[i][j] is a state key. */
  function table(C, rowNames, colNames, cells, opts) {
    const t = h('table', { class: 'nbtable' }, C.panel), hr = h('tr', null, h('thead', null, t));
    if (opts.corner) h('th', { scope: 'col' }, hr, opts.corner); else h('td', null, hr);
    colNames.forEach((c, j) => h('th', { scope: 'col', 'data-col': j + 1 }, hr).innerHTML = c);
    const tb = h('tbody', null, t);
    rowNames.forEach((r, i) => {
      const tr = h('tr', null, tb);
      h('th', { scope: 'row' }, tr).innerHTML = r;
      colNames.forEach((c, j) => {
        const td = h('td', { 'data-col': j + 1 }, tr), key = cells[i][j], o = opts.box(i, j);
        numberInput(C, key, h('input', { type: 'number', class: 'numbox', min: o[0], max: o[1], step: 'any', inputmode: 'decimal', 'aria-label': `${r.replace(/<[^>]*>/g, '')}, ${c.replace(/<[^>]*>/g, '')}` }, td), o[0], o[1], o[2]);
        if (opts.exp) h('span', { class: 'exp', id: `${opts.id}-e${i + 1}${j + 1}` }, td);
      });
    });
  }
  function rows(id, list) { list.forEach(([l, v], i) => { $(`${id}-l${i + 1}`).innerHTML = l; $(`${id}-v${i + 1}`).textContent = v; }); }
  const showCols = (id, k) => { for (const el of document.querySelectorAll(`#${id}-ctl [data-col]`)) el.hidden = +el.dataset.col > k; };

  /* One card: card() from distributions.js, then its number boxes, then a first drawing. Boxes marked data-mode show
     only in that mode. */
  function infCard(id, o) {
    let C = null;
    C = card(id, { label: o.label, height: o.height || 130, defaults: o.defaults, sliders: [], checks: o.checks,
      render(s, plot) {
        for (const el of document.querySelectorAll(`#${id}-ctl [data-mode]`)) el.hidden = el.dataset.mode !== s.mode;
        o.render(s, plot, C);
      } });
    if (!C) return;
    o.build(C);
    h('p', { class: 'small snapnote', id: `${id}-note`, 'aria-live': 'polite', hidden: '' }, C.panel);
    C.changed();
  }
  const HA = (p, p0) => [['ne', `${p} ≠ ${p0}`], ['gt', `${p} > ${p0}`], ['lt', `${p} < ${p0}`]];
  const tenLine = (vals, names, what) => {
    const ok = vals.every((v) => v >= 10 - 1e-9);
    return [`Now ${names.map((n, i) => `${n} = ${fmt(vals[i], 2)}`).join(', ')}. ` + (ok ? `All are at least 10, so the ${what} condition holds.` : `Not all are at least 10, so the ${what} condition fails and the normal model does not fit.`), ok];
  };

  /* ---------- The cards. Every check value is from scipy.stats 1.17 unless it says exact. ---------- */

  infCard('prop1', {
    label: 'One-proportion z procedure',
    defaults: { mode: 'test', n: 500, x: 290, C: 95, p0: 0.5, ha: 'gt' },
    build(C) {
      const g = grid(C);
      seg(C, g, 'mode', 'Interval or test', MODE);
      conf(C, g);
      field(C, g, 'p0', 'H₀ <i>p</i>₀', 0.01, 0.99, 0.01, 'test');
      choice(C, g, 'ha', 'Hₐ', HA('p', 'p₀'), 'test');
      field(C, g, 'x', 'Successes <i>x</i>', 0, 1e6, 1, undefined, 'nb wide');
      field(C, g, 'n', 'Sample size <i>n</i>', 1, 1e6, 1, undefined, 'nb wide');
    },
    render(s, plot, C) {
      if (s.x > s.n) { s.x = s.n; if (C && C.inputs.x) { C.inputs.x.sync(); note(C, `The successes x cannot be more than n, so x is set to ${s.n}.`); } }
      const n = s.n, x = s.x, ph = x / n;
      if (s.mode === 'test') {
        const se = seProp(s.p0, n), z = statistic(ph, s.p0, se), P = zP(z, s.ha);
        drawTest(plot, 'z', z, 0, s.ha);
        rows('prop1', [['<span class="mv">p̂</span> = <i>x</i>/<i>n</i>', fmt(ph, 4)], ['SE, from <i>p</i>₀', fmt(se, 4)], ['<i>z</i>', fmt(z, 3)], ['P-value', pfmt(P)]]);
        plot.svg.setAttribute('aria-label', `Standard normal curve under H₀ with z = ${fmt(z, 3)} marked and the P-value area shaded, ${pfmt(P)}.`);
        status('prop1-check', ...tenLine([n * s.p0, n * (1 - s.p0)], ['np₀', 'n(1 − p₀)'], 'normality'));
      } else {
        const se = seProp(ph, n), zs = zStar(s.C / 100);
        drawInterval(plot, ph, se, zs, 'z', 0, 4);
        rows('prop1', [['<span class="mv">p̂</span> = <i>x</i>/<i>n</i>', fmt(ph, 4)], ['SE, from <span class="mv">p̂</span>', fmt(se, 4)], ['<i>z</i>*', zs.toFixed(3)], [`${fmt(s.C, 1)}% interval`, `${fmt(ph - zs * se, 4)} to ${fmt(ph + zs * se, 4)}`]]);
        plot.svg.setAttribute('aria-label', intervalLabel('Normal curve centered on p-hat', ph, se, zs, s.C, 4));
        status('prop1-check', ...tenLine([x, n - x], ['the observed successes', 'failures'], 'normality'));
      }
    },
    checks: [
      ['one proportion: SE for the interval, from p̂ = 290/500', seProp(290 / 500, 500), 0.0220726075, 1e-9],
      ['one proportion: SE for the test, from p₀ = 0.5', seProp(0.5, 500), 0.0223606798, 1e-9],
      ['one proportion: interval low end', 290 / 500 - zStar(0.95) * seProp(290 / 500, 500), 0.5367384843, 1e-6],
      ['one proportion: z', statistic(290 / 500, 0.5, seProp(0.5, 500)), 3.5777087640, 1e-9],
      ['one proportion: z for 29 of 50', statistic(29 / 50, 0.5, seProp(0.5, 50)), 1.1313708499, 1e-9],
      ['one proportion: P-value for 29 of 50, Hₐ >', zP(statistic(29 / 50, 0.5, seProp(0.5, 50)), 'gt'), 0.1289495176, 2e-7],
      ['one proportion: P-value, Hₐ >', zP(3.5777087640, 'gt'), 0.0001733097, 1e-9],
      ['one proportion: P-value, Hₐ ≠', zP(3.5777087640, 'ne'), 0.0003466194, 1e-9],
      ['z P-value, Hₐ <, z = −1', zP(-1, 'lt'), 0.1586552539, 2e-7],
      ['z P-value, Hₐ >, z = −1', zP(-1, 'gt'), 0.8413447461, 2e-7],
      ['P-value text for 0.000173', +(pfmt(0.0001733097) === '0.00017'), 1, 0],
    ],
  });

  infCard('prop2', {
    label: 'Two-proportion z procedure',
    defaults: { mode: 'test', x1: 72, n1: 150, x2: 54, n2: 150, C: 95, ha: 'ne' },
    build(C) {
      const g = grid(C);
      seg(C, g, 'mode', 'Interval or test', MODE);
      conf(C, g);
      choice(C, g, 'ha', 'Hₐ', HA('p₁', 'p₂'), 'test');
      h('span', { class: 'nb', 'aria-hidden': 'true' }, g);
      field(C, g, 'x1', 'Successes <i>x</i>₁', 0, 1e6, 1);
      field(C, g, 'n1', 'Size <i>n</i>₁', 1, 1e6, 1);
      field(C, g, 'x2', 'Successes <i>x</i>₂', 0, 1e6, 1);
      field(C, g, 'n2', 'Size <i>n</i>₂', 1, 1e6, 1);
    },
    render(s, plot, C) {
      for (const [x, n, i] of [['x1', 'n1', '₁'], ['x2', 'n2', '₂']]) if (s[x] > s[n]) { s[x] = s[n]; if (C && C.inputs[x]) { C.inputs[x].sync(); note(C, `The successes x${i} cannot be more than n${i}, so x${i} is set to ${s[n]}.`); } }
      const p1 = s.x1 / s.n1, p2 = s.x2 / s.n2, d = p1 - p2, D = '<span class="mv">p̂</span>₁ − <span class="mv">p̂</span>₂';
      if (s.mode === 'test') {
        const pc = pooled(s.x1, s.n1, s.x2, s.n2), se = sePooled(pc, s.n1, s.n2), z = statistic(d, 0, se), P = zP(z, s.ha);
        drawTest(plot, 'z', z, 0, s.ha);
        rows('prop2', [[D, fmt(d, 4)], ['SE, pooled', isFinite(z) ? fmt(se, 4) : '0'], ['<i>z</i>', isFinite(z) ? fmt(z, 3) : 'none'], ['P-value', pfmt(P)]]);
        plot.svg.setAttribute('aria-label', isFinite(z) ? `Standard normal curve under H₀ with z = ${fmt(z, 3)} marked and the P-value area shaded, ${pfmt(P)}.` : 'Standard normal curve under H₀. With no successes, or no failures, in both samples together, the pooled SE is 0 and z cannot be found.');
        const [t, ok] = tenLine([s.n1 * pc, s.n1 * (1 - pc), s.n2 * pc, s.n2 * (1 - pc)], ['n₁p̂c', 'n₁(1 − p̂c)', 'n₂p̂c', 'n₂(1 − p̂c)'], 'normality');
        status('prop2-check', `The pooled p̂c = ${fmt(pc, 4)}. ` + t, ok);
      } else {
        const se = seTwoProps(p1, s.n1, p2, s.n2), zs = zStar(s.C / 100);
        drawInterval(plot, d, se, zs, 'z', 0, 4);
        rows('prop2', [[D, fmt(d, 4)], ['SE, unpooled', fmt(se, 4)], ['<i>z</i>*', zs.toFixed(3)], [`${fmt(s.C, 1)}% interval`, `${fmt(d - zs * se, 4)} to ${fmt(d + zs * se, 4)}`]]);
        plot.svg.setAttribute('aria-label', intervalLabel('Normal curve centered on the difference', d, se, zs, s.C, 4));
        status('prop2-check', ...tenLine([s.x1, s.n1 - s.x1, s.x2, s.n2 - s.x2], ['the observed successes x₁', 'failures', 'successes x₂', 'failures'], 'normality'));
      }
    },
    checks: [
      ['two proportions: unpooled SE, for the interval', seTwoProps(72 / 150, 150, 54 / 150, 150), 0.0565685425, 1e-9],
      ['two proportions: interval high end', 0.12 + zStar(0.95) * seTwoProps(72 / 150, 150, 54 / 150, 150), 0.2308723059, 1e-6],
      ['two proportions: pooled p̂c', pooled(72, 150, 54, 150), 0.42, 1e-12],
      ['two proportions: pooled SE, for the test', sePooled(pooled(72, 150, 54, 150), 150, 150), 0.0569912274, 1e-9],
      ['two proportions: z', statistic(72 / 150 - 54 / 150, 0, sePooled(pooled(72, 150, 54, 150), 150, 150)), 2.1055872190, 1e-9],
      ['two proportions: P-value, Hₐ ≠', zP(2.1055872190, 'ne'), 0.0352402238, 2e-7],
      ['two proportions: P-value, Hₐ ≠, groups swapped (z < 0)', zP(statistic(54 / 150 - 72 / 150, 0, sePooled(pooled(54, 150, 72, 150), 150, 150)), 'ne'), 0.0352402238, 2e-7],
    ],
  });

  infCard('mean1', {
    label: 'One-sample t procedure',
    defaults: { mode: 'test', xbar: 3.2, s: 4.1, n: 12, C: 95, mu0: 0, ha: 'gt' },
    build(C) {
      const g = grid(C);
      seg(C, g, 'mode', 'Interval or test', MODE);
      field(C, g, 'xbar', 'Mean <span class="mv">x̄</span>', -1e6, 1e6, 0.01);
      field(C, g, 's', 'SD <i>s</i>', 0.01, 1e6, 0.01);
      field(C, g, 'n', 'Size <i>n</i>', 2, 1e6, 1);
      conf(C, g);
      field(C, g, 'mu0', 'H₀ μ₀', -1e6, 1e6, 0.01, 'test');
      choice(C, g, 'ha', 'Hₐ', HA('μ', 'μ₀'), 'test');
    },
    render(s, plot) {
      const se = seMean(s.s, s.n), df = s.n - 1;
      if (s.mode === 'test') {
        const t = statistic(s.xbar, s.mu0, se), P = tP(t, df, s.ha);
        const past = drawTest(plot, 't', t, df, s.ha);
        rows('mean1', [['SE = <i>s</i>/√<i>n</i>', fmt(se, 4)], [`<i>t</i>, <i>df</i> = ${df}`, fmt(t, 3)], ['P-value', pfmt(P)]]);
        plot.svg.setAttribute('aria-label', `t-curve with ${dfWords(df)} under H₀, with t = ${fmt(t, 3)} marked and the P-value area shaded, ${pfmt(P)}${edgeNote(past)}.`);
      } else {
        const ts = tStarAny(df, s.C / 100);
        drawInterval(plot, s.xbar, se, ts, 't', df, 3);
        rows('mean1', [['SE = <i>s</i>/√<i>n</i>', fmt(se, 4)], [`<i>t</i>*, <i>df</i> = ${df}`, ts.toFixed(3)], [`${fmt(s.C, 1)}% interval`, `${fmt(s.xbar - ts * se, 3)} to ${fmt(s.xbar + ts * se, 3)}`]]);
        plot.svg.setAttribute('aria-label', intervalLabel('t-curve centered on x-bar', s.xbar, se, ts, s.C, 3));
      }
      status('mean1-check', s.n >= 30 ? `Now n = ${s.n} is at least 30, so the sample data condition holds.` : `Now n = ${s.n} is under 30, so the data, or the differences for matched pairs, must show no strong skew or outliers. The card cannot see the data, so check a dotplot.`, s.n >= 30);
    },
    checks: [
      ['one mean: SE = s/√n', seMean(4.1, 12), 1.1835680518, 1e-9],
      ['one mean: t', statistic(3.2, 0, seMean(4.1, 12)), 2.7036890655, 1e-9],
      ['one mean: P-value, Hₐ <, t = −2.704, df 11', tP(statistic(-3.2, 0, seMean(4.1, 12)), 11, 'lt'), 0.0102605108, 1e-9],
      ['one mean: P-value, Hₐ >, df 11', tP(2.7036890655, 11, 'gt'), 0.0102605108, 1e-9],
      ['one mean: t* for 95%, df 11', tStarAny(11, 0.95), 2.2009851601, 1e-6],
      ['one mean: interval low end', 3.2 - tStarAny(11, 0.95) * seMean(4.1, 12), 0.5949842819, 1e-6],
      ['t two-tailed area at 2, df 10', tTail2(2, 10), 0.0733880348, 1e-9],
      ['t P-value, Hₐ >, t = −2, df 5', tP(-2, 5, 'gt'), 0.9490302606, 1e-9],
    ],
  });

  infCard('mean2', {
    label: 'Two-sample t procedure',
    height: 110,
    defaults: { mode: 'test', x1: 84.2, s1: 6.1, n1: 22, x2: 79.5, s2: 8.3, n2: 25, C: 95, ha: 'ne' },
    build(C) {
      const g = grid(C);
      seg(C, g, 'mode', 'Interval or test', MODE);
      conf(C, g);
      choice(C, g, 'ha', 'Hₐ', HA('μ₁', 'μ₂'), 'test');
      table(C, ['Sample 1', 'Sample 2'], ['Mean <span class="mv">x̄</span>', 'SD <i>s</i>', 'Size <i>n</i>'], [['x1', 's1', 'n1'], ['x2', 's2', 'n2']], { id: 'mean2', box: (i, j) => (j === 0 ? [-1e6, 1e6, 0.01] : j === 1 ? [0.01, 1e6, 0.01] : [2, 1e6, 1]) });
    },
    render(s, plot) {
      const se = seWelch(s.s1, s.n1, s.s2, s.n2), df = welchDf(s.s1, s.n1, s.s2, s.n2), d = s.x1 - s.x2, dc = Math.min(s.n1, s.n2) - 1;
      if (s.mode === 'test') {
        const t = statistic(d, 0, se), P = tP(t, df, s.ha);
        const past = drawTest(plot, 't', t, df, s.ha);
        rows('mean2', [['SE', fmt(se, 4)], [`<i>t</i>, <i>df</i> = ${fmt(df, 2)}`, fmt(t, 3)], ['P-value', pfmt(P)]]);
        plot.svg.setAttribute('aria-label', `t-curve with ${dfWords(df)} under H₀, with t = ${fmt(t, 3)} marked and the P-value area shaded, ${pfmt(P)}${edgeNote(past)}.`);
        status('mean2-check', `Now the Welch df is ${fmt(df, 2)}. The conservative df, the smaller of n₁ − 1 and n₂ − 1, is ${dc}, and gives a P-value of ${pfmt(tP(t, dc, s.ha))}, larger, and by a lot when one sample is small.`);
      } else {
        const ts = tStarAny(df, s.C / 100);
        drawInterval(plot, d, se, ts, 't', df, 3);
        rows('mean2', [['SE', fmt(se, 4)], [`<i>t</i>*, <i>df</i> = ${fmt(df, 2)}`, ts.toFixed(3)], [`${fmt(s.C, 1)}% interval`, `${fmt(d - ts * se, 3)} to ${fmt(d + ts * se, 3)}`]]);
        plot.svg.setAttribute('aria-label', intervalLabel('t-curve centered on the difference', d, se, ts, s.C, 3));
        status('mean2-check', `Now the Welch df is ${fmt(df, 2)}. The conservative df, the smaller of n₁ − 1 and n₂ − 1, is ${dc}, and gives t* = ${tStarAny(dc, s.C / 100).toFixed(3)}, a wider interval, by a lot when one sample is small.`);
      }
    },
    checks: [
      ['two means: Welch df', welchDf(6.1, 22, 8.3, 25), 43.6918063985, 1e-8],
      ['two means: Welch SE', seWelch(6.1, 22, 8.3, 25), 2.1087825010, 1e-9],
      ['two means: t', statistic(84.2 - 79.5, 0, seWelch(6.1, 22, 8.3, 25)), 2.2287741850, 1e-9],
      ['two means: P-value, Hₐ <, t = −2.229, Welch df', tP(statistic(79.5 - 84.2, 0, seWelch(8.3, 25, 6.1, 22)), welchDf(8.3, 25, 6.1, 22), 'lt'), 0.0155110643, 1e-9],
      ['two means: t* for 95%, df 2 (n₁ = 3, conservative)', tStarAny(2, 0.95), 4.3026527297, 1e-6],
      ['two means: P-value, Hₐ ≠, Welch df', tP(2.2287741850, 43.6918063985, 'ne'), 0.0310221287, 1e-9],
      ['two means: P-value, Hₐ >, Welch df', tP(2.2287741850, 43.6918063985, 'gt'), 0.0155110643, 1e-9],
      ['two means: t* for 95%, Welch df', tStarAny(43.6918063985, 0.95), 2.0157691740, 1e-6],
      ['two means: interval low end', 4.7 - tStarAny(43.6918063985, 0.95) * seWelch(6.1, 22, 8.3, 25), 0.4491812398, 1e-6],
      ['two means: P-value, conservative df 21', tP(2.2287741850, 21, 'ne'), 0.0368843515, 1e-9],
      ['two means: t*, conservative df 21', tStarAny(21, 0.95), 2.0796138447, 1e-6],
    ],
  });

  const CELLS = [['a11', 'a12', 'a13'], ['a21', 'a22', 'a23']];
  infCard('chi2way', {
    label: 'Chi-square test for a two-way table',
    defaults: { cols: 3, a11: 30, a12: 45, a13: 25, a21: 40, a22: 30, a23: 30 },
    build(C) {
      seg(C, C.panel, 'cols', 'Number of columns', [[2, '2 columns'], [3, '3 columns']]);
      table(C, ['Row 1', 'Row 2'], ['A', 'B', 'C'], CELLS, { id: 'chi2way', exp: true, corner: 'Counts', box: () => [0, 1e6, 1] });
    },
    render(s, plot) {
      showCols('chi2way', s.cols);
      const T = CELLS.map((r) => r.slice(0, s.cols).map((k) => s[k])), c = chiTable(T), P = chiP(c.x, c.df);
      c.E.forEach((r, i) => r.forEach((e, j) => {
        const el = $(`chi2way-e${i + 1}${j + 1}`);
        if (!el) return;
        el.textContent = `expected ${fmt(e, 1)}`; el.classList.toggle('low', !(e > 5 - 1e-9));   // exactly 5 is borderline, not flagged
      }));
      const past = drawUpper(plot, (x) => chiPdf(x, c.df), (x) => chiP(x, c.df), c.x, chiQ(c.df), chiTop(c.df), 'χ²');
      rows('chi2way', [[`χ², <i>df</i> = ${c.df}`, isFinite(c.x) ? fmt(c.x, 3) : 'none'], ['P-value', pfmt(isFinite(c.x) ? P : NaN)]]);
      plot.svg.setAttribute('aria-label', isFinite(c.x) ? `Chi-square curve with ${dfWords(c.df)}, with χ² = ${fmt(c.x, 3)} marked and the area to its right shaded, ${pfmt(P)}${edgeNote(past)}.` : `Chi-square curve with ${dfWords(c.df)}. A row or column with no counts gives an expected count of 0, so χ² cannot be found.`);
      status('chi2way-check', ...(c.minE > 0 ? expLine(c.minE) : ['Now a row or column has no counts, so an expected count is 0 and χ² cannot be found.', false]));
    },
    checks: [
      ['two-way: χ², the worked example', chiTable([[30, 45, 25], [40, 30, 30]]).x, 4.8831168831, 1e-9],
      ['two-way: P-value, df 2', chiP(4.8831168831, 2), 0.0870251222, 1e-9],
      ['two-way: 99.5% point, df 2', chiQ(2), 10.5966347331, 1e-6],
      ['two-way: an expected count of exactly 5 is borderline, not a pass (exact)', +!expLine(chiTable([[5, 5], [5, 5]]).minE)[1], 1, 0],
      ['two-way: expected count, row 1, column 3', chiTable([[30, 45, 25], [40, 30, 30]]).E[0][2], 27.5, 1e-9],
      ['two-way: 2 by 2 χ², no correction', chiTable([[30, 45], [40, 30]]).x, 4.2612244898, 1e-9],
      ['two-way: 2 by 2 P-value, df 1', chiP(4.2612244898, 1), 0.0389918057, 1e-9],
      ['two-way: an empty row gives no χ² (exact)', +isNaN(chiTable([[0, 0], [3, 4]]).x), 1, 0],
      ['two-way: a huge χ² has a P-value of 0 (exact to many places)', chiP(1999745.469, 2), 0, 1e-12],
    ],
  });

  const OBS = ['o1', 'o2', 'o3', 'o4'], SHARE = ['q1', 'q2', 'q3', 'q4'];
  infCard('gof', {
    label: 'Chi-square goodness-of-fit test',
    defaults: { k: 4, o1: 36, o2: 44, o3: 22, o4: 18, q1: 0.4, q2: 0.3, q3: 0.2, q4: 0.1 },
    build(C) {
      seg(C, C.panel, 'k', 'Number of categories', [[3, '3 categories'], [4, '4 categories']]);
      table(C, ['Observed', 'H₀ share'], ['1', '2', '3', '4'], [OBS, SHARE], { id: 'gof', exp: false, corner: 'Category', box: (i) => (i === 0 ? [0, 1e6, 1] : [0, 1, 0.001]) });
      h('p', { class: 'small', id: 'gof-exp' }, C.panel);
    },
    render(s, plot) {
      showCols('gof', s.k);
      const O = OBS.slice(0, s.k).map((k) => s[k]), q = SHARE.slice(0, s.k).map((k) => s[k]), sum = q.reduce((a, b) => a + b, 0), ok = Math.abs(sum - 1) < 0.0005;
      const g = gofStat(O, q), x = ok ? g.x : NaN, P = chiP(x, g.df);
      const ex = $('gof-exp');
      if (ex) ex.textContent = ok ? `Expected counts: ${g.E.map((e) => fmt(e, 2)).join(', ')}` : `The H₀ shares add to ${fmt(sum, 3)}, not 1.`;
      const past = drawUpper(plot, (t) => chiPdf(t, g.df), (t) => chiP(t, g.df), x, chiQ(g.df), chiTop(g.df), 'χ²');
      rows('gof', [[`χ², <i>df</i> = ${g.df}`, isFinite(x) ? fmt(x, 3) : 'none'], ['P-value', pfmt(isFinite(x) ? P : NaN)]]);
      plot.svg.setAttribute('aria-label', isFinite(x) ? `Chi-square curve with ${dfWords(g.df)}, with χ² = ${fmt(x, 3)} marked and the area to its right shaded, ${pfmt(P)}${edgeNote(past)}.` : `Chi-square curve with ${dfWords(g.df)}. χ² cannot be found until the shares add to 1 and every expected count is above 0.`);
      status('gof-check', ...(ok ? expLine(g.minE) : [`Now the H₀ shares add to ${fmt(sum, 3)}, not 1, so there is no test yet.`, false]));
    },
    checks: [
      ['goodness of fit: χ², the worked example', gofStat([36, 44, 22, 18], [0.4, 0.3, 0.2, 0.1]).x, 7.9444444444, 1e-9],
      ['goodness of fit: P-value, df 3', chiP(7.9444444444, 3), 0.0471739340, 1e-9],
      ['goodness of fit: 3 categories, shares 0.5, 0.3, 0.2', gofStat([36, 44, 22], [0.5, 0.3, 0.2]).x, 10.4052287582, 1e-9],
      ['goodness of fit: 3 categories, P-value, df 2', chiP(10.4052287582, 2), 0.0055021609, 1e-9],
    ],
  });

  infCard('slope-t', {
    label: 't procedure for the slope of a regression line',
    defaults: { mode: 'test', b: 2.8, seb: 0.55, n: 20, C: 95, b0: 0, ha: 'ne' },
    build(C) {
      const g = grid(C);
      seg(C, g, 'mode', 'Interval or test', MODE);
      field(C, g, 'b', 'Slope <i>b</i>', -1e6, 1e6, 0.001);
      field(C, g, 'seb', 'SE<sub><i>b</i></sub>', 0.001, 1e6, 0.001);
      field(C, g, 'n', 'Points <i>n</i>', 3, 1e6, 1);
      conf(C, g);
      field(C, g, 'b0', 'H₀ β₀', -1e6, 1e6, 0.001, 'test');
      choice(C, g, 'ha', 'Hₐ', HA('β', 'β₀'), 'test');
    },
    render(s, plot) {
      const df = s.n - 2;
      if (s.mode === 'test') {
        const t = statistic(s.b, s.b0, s.seb), P = tP(t, df, s.ha);
        const past = drawTest(plot, 't', t, df, s.ha);
        rows('slope-t', [['SE<sub><i>b</i></sub>', fmt(s.seb, 4)], [`<i>t</i>, <i>df</i> = ${df}`, fmt(t, 3)], ['P-value', pfmt(P)]]);
        plot.svg.setAttribute('aria-label', `t-curve with ${dfWords(df)} under H₀, with t = ${fmt(t, 3)} marked and the P-value area shaded, ${pfmt(P)}${edgeNote(past)}.`);
      } else {
        const ts = tStarAny(df, s.C / 100);
        drawInterval(plot, s.b, s.seb, ts, 't', df, 3);
        rows('slope-t', [['SE<sub><i>b</i></sub>', fmt(s.seb, 4)], [`<i>t</i>*, <i>df</i> = ${df}`, ts.toFixed(3)], [`${fmt(s.C, 1)}% interval`, `${fmt(s.b - ts * s.seb, 3)} to ${fmt(s.b + ts * s.seb, 3)}`]]);
        plot.svg.setAttribute('aria-label', intervalLabel('t-curve centered on b', s.b, s.seb, ts, s.C, 3));
      }
      status('slope-t-check', `Now df = n − 2 = ${df}. The card cannot see the scatterplot or the residual plot, so check LINER from them.`);
    },
    checks: [
      ['slope: t', statistic(2.8, 0, 0.55), 5.0909090909, 1e-9],
      ['slope: P-value, Hₐ ≠, df 18', tP(statistic(2.8, 0, 0.55), 18, 'ne'), 0.0000762908, 1e-9],
      ['t window: the 99.5% point, df 2', tStarAny(2, 0.99), 9.9248432009, 1e-6],
      ['t window: area past ±12, df 1', tTail2(12, 1), 0.0529293521, 1e-9],
      ['slope: interval low end, df 18', 2.8 - tStarAny(18, 0.95) * 0.55, 1.6444928779, 1e-6],
    ],
  });

  const GROUPS = [['g1n', 'g1m', 'g1s'], ['g2n', 'g2m', 'g2s'], ['g3n', 'g3m', 'g3s']];
  infCard('anova', {
    label: 'One-way ANOVA F test',
    defaults: { g1n: 10, g1m: 20.1, g1s: 3.2, g2n: 10, g2m: 22.4, g2s: 2.9, g3n: 10, g3m: 24.0, g3s: 3.5 },
    build(C) {
      table(C, ['Group 1', 'Group 2', 'Group 3'], ['<i>n</i>', 'Mean <span class="mv">x̄</span>', 'SD <i>s</i>'], GROUPS, { id: 'anova', exp: false, box: (i, j) => (j === 0 ? [2, 1e6, 1] : j === 1 ? [-1e6, 1e6, 0.01] : [0.01, 1e6, 0.01]) });
    },
    render(s, plot) {
      const A = anovaStat(GROUPS.map((g) => g.map((k) => s[k]))), P = fP(A.F, A.d1, A.d2);
      const top = A.d1 > 2 ? fPdf((A.d1 - 2) / A.d1 * A.d2 / (A.d2 + 2), A.d1, A.d2) : 1;
      const past = drawUpper(plot, (x) => fPdf(x, A.d1, A.d2), (x) => fP(x, A.d1, A.d2), A.F, fQ(A.d1, A.d2), top, 'F');
      rows('anova', [[`<i>F</i>, <i>df</i> = ${A.d1} and ${A.d2}`, fmt(A.F, 3)], ['P-value', pfmt(P)]]);
      plot.svg.setAttribute('aria-label', `F curve with ${A.d1} and ${A.d2} degrees of freedom, with F = ${fmt(A.F, 3)} marked and the area to its right shaded, ${pfmt(P)}${edgeNote(past)}.`);
      const sd = GROUPS.map((g) => s[g[2]]);
      status('anova-check', `Now MSG = ${fmt(A.msg, 3)} and MSE = ${fmt(A.mse, 3)}. The standard deviations run from ${fmt(Math.min(...sd), 2)} to ${fmt(Math.max(...sd), 2)}, so check that they are about equal.`);
    },
    checks: [
      ['ANOVA: F, the worked example', anovaStat([[10, 20.1, 3.2], [10, 22.4, 2.9], [10, 24.0, 3.5]]).F, 3.7313915858, 1e-9],
      ['ANOVA: MSE (exact)', anovaStat([[10, 20.1, 3.2], [10, 22.4, 2.9], [10, 24.0, 3.5]]).mse, 10.3, 1e-9],
      ['ANOVA: P-value, df 2 and 27', fP(3.7313915858, 2, 27), 0.0370835347, 1e-9],
      ['ANOVA: the window edge, the 99.5% point for df 2 and 27', fQ(2, 27), 6.4885106008, 1e-6],
    ],
  });

  window.__inferenceSelfTest = selfTest;
})();
