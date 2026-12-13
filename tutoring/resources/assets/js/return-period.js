/* Return period and design life: a strip of n years (each with a 1/T sliver), one simulated history, and the
   curve 1 − (1 − 1/T)ⁿ against n with the n/T shortcut dashed. Second mode, the Poisson process: 1,000 seeded
   timelines at rate ν over a window t (30 drawn), the share with no event against e^(−νt), the counts against the
   Poisson probabilities, and the memoryless remaining-life curve. Numbers from window.EngMath. Nothing is sent anywhere. */
(function () {
  'use strict';
  const { Controls, Plot, fmt, readout, h, niceStep, svgEl: E } = window.Explorer;
  const M = window.EngMath;
  const sig = M.sig;
  const fig = document.getElementById('fig');
  const panel = document.getElementById('panel');
  const NSIM = 1000, NDRAW = 30;

  const C = new Controls(panel, { mode: 'ret', T: 100, n: 30, hseed: 1, nu: 0.04, t: 50, s: 0, seed: 1 }, render);

  /* ---------- figure: return period ---------- */
  const retFig = h('div', { class: 'figure' }, fig);
  const stripCap = h('p', { class: 'cap' }, retFig);
  const strip = E('svg', { viewBox: '0 0 560 120', class: 'plot', role: 'img', 'aria-label': 'One box per year' }, retFig);
  h('div', { class: 'legend' }, retFig).innerHTML = '<span><span class="swatch bg3"></span>no flood that year</span><span><span class="swatch bg2"></span>a flood that year</span>';
  retFig.insertBefore(stripCap, retFig.querySelector('.legend').nextSibling);
  h('p', { class: 'cap gtitle' }, retFig, 'The chance of at least one flood by number of years');
  const pC = new Plot(retFig, { width: 560, height: 260, xmin: 0, xmax: 200, ymin: 0, ymax: 1.15, yStep: 0.2, pad: { l: 40, r: 14, t: 12, b: 26 }, label: 'Chance of at least one flood against the number of years' });
  h('div', { class: 'legend' }, retFig).innerHTML = '<span><span class="swatch bg1"></span>1 − (1 − 1/T)ⁿ</span><span><span class="swatch bgm"></span>quick guess n/T (dashed)</span>';

  /* ---------- figure: Poisson process ---------- */
  const poisFig = h('div', { class: 'figure' }, fig);
  const tl = E('svg', { viewBox: '0 0 560 400', class: 'plot', role: 'img', 'aria-label': 'Thirty random timelines with floods marked' }, poisFig);
  h('div', { class: 'legend' }, poisFig).innerHTML = '<span><span class="swatch bg2"></span>a flood</span><span><span class="swatch bg3"></span>a timeline with no flood</span>';
  const tlCap = h('p', { class: 'cap' }, poisFig);
  h('p', { class: 'cap gtitle' }, poisFig, 'Simulated versus expected share of timelines by number of floods');
  const pH = new Plot(poisFig, { width: 560, height: 220, xmin: -0.6, xmax: 8.6, ymin: 0, ymax: 1, xStep: 1, pad: { l: 40, r: 12, t: 12, b: 26 }, label: 'Counts per window against the Poisson probabilities' });
  h('div', { class: 'legend' }, poisFig).innerHTML = '<span>bars: simulated, 1,000 timelines</span><span>dots: expected, e<sup>−νt</sup>(νt)<sup>k</sup>/k!, where k is the number of floods</span>';
  h('p', { class: 'cap gtitle' }, poisFig, 'Chance of no flood yet over the years ahead');
  const pW = new Plot(poisFig, { width: 560, height: 236, xmin: 0, xmax: 100, ymin: 0, ymax: 1.1, yStep: 0.2, pad: { l: 40, r: 12, t: 12, b: 42 }, label: 'Exponential survival curve and the same curve after surviving s' });
  const wLeg = h('div', { class: 'legend' }, poisFig);

  /* ---------- controls ---------- */
  const retBox = C.block('retbox');
  const eqR = C.block('eq small-eq', retFig);
  C.slider('T', { label: 'Yearly chance: 1 in T', min: 2, max: 500, step: 1 }, retBox);
  C.slider('n', { label: 'Number of years, n', min: 1, max: 200, step: 1 }, retBox);
  const bR = C.buttons(retBox);
  C.button('Simulate one random timeline', () => C.set('hseed', C.state.hseed + 1), bR, 'primary');
  C.button('Reset', () => { const m = C.state.mode; Object.assign(C.state, C.defaults, { mode: m }); for (const k in C.inputs) C.inputs[k].sync(); C.changed(); }, bR);
  const outR = readout(retBox);

  const poisBox = C.block('poisbox');
  const eqP = C.block('eq small-eq', poisFig);
  C.slider('nu', { label: 'Average floods per year, ν', min: 0.005, max: 0.5, step: 0.005 }, poisBox);
  C.slider('t', { label: 'Number of years, t', min: 1, max: 100, step: 1 }, poisBox);
  const sS = C.slider('s', { label: 'Years already passed with no flood, s', min: 0, max: 100, step: 1 }, poisBox);
  const bP = C.buttons(poisBox);
  C.button('New random timelines', () => C.set('seed', C.state.seed + 1), bP, 'primary');
  C.button('Reset', () => { const m = C.state.mode; Object.assign(C.state, C.defaults, { mode: m }); for (const k in C.inputs) C.inputs[k].sync(); C.changed(); }, bP);
  const outP = readout(poisBox);
  C.copyLink(C.buttons());

  const mRet = document.getElementById('m-ret'), mPois = document.getElementById('m-pois');
  mRet.addEventListener('click', () => C.set('mode', 'ret'));
  mPois.addEventListener('click', () => C.set('mode', 'pois'));

  function txt(svg, x, y, s, cls, anchor) {
    const t = E('text', { x, y, class: 'label ' + (cls || ''), 'text-anchor': anchor || 'start' }, svg);
    t.textContent = s;
    return t;
  }

  /* ---------- return period ---------- */
  let pickStrip = null, pickC = null, pickTl = null, pickH = null, pickW = null;
  const tipOn = (svg, f) => Explorer.hoverTip(svg, (x, y) => f() && f()(x, y));
  tipOn(strip, () => pickStrip); tipOn(pC.svg, () => pickC); tipOn(tl, () => pickTl); tipOn(pH.svg, () => pickH); tipOn(pW.svg, () => pickW);

  function renderRet(s) {
    const T = s.T, n = s.n, r = M.retper(T, n), p = r.p;
    // one simulated history (seeded, so the link reproduces it)
    const rand = M.mulberry32(9001 + 7919 * s.hseed);
    const hit = [];
    for (let y = 0; y < n; y++) hit.push(rand() < p);
    const k = hit.filter(Boolean).length;

    const perRow = Math.min(n, 50), rows = Math.ceil(n / perRow);
    const bw = Math.min(40, 540 / perRow), bh = Math.min(34, Math.max(14, 80 / rows)), gap = bw > 6 ? 1.5 : 0.8;
    const H = 10 + rows * (bh + 4) + 24;
    strip.setAttribute('viewBox', `0 0 560 ${H}`);
    strip.replaceChildren();
    E('rect', { x: 0, y: 0, width: 560, height: H, class: 'frame' }, strip);
    for (let y = 0; y < n; y++) {
      const row = Math.floor(y / perRow), col = y % perRow;
      const x0 = 10 + col * bw, y0 = 8 + row * (bh + 4);
      if (hit[y]) { E('rect', { x: x0, y: y0, width: bw - gap, height: bh, class: 'f2' }, strip); continue; }
      const sl = Math.max(p * bh, 0.6);
      E('rect', { x: x0, y: y0 + sl, width: bw - gap, height: bh - sl, class: 'f3', 'fill-opacity': 0.45 }, strip);
      E('rect', { x: x0, y: y0, width: bw - gap, height: sl, class: 'f2' }, strip);
    }
    pickStrip = (x, y) => {
      const col = Math.floor((x - 10) / bw), row = Math.floor((y - 8) / (bh + 4)), yr = row * perRow + col;
      if (col < 0 || col >= perRow || row < 0 || row >= rows || yr >= n || y - 8 - row * (bh + 4) > bh) return null;
      return { html: `<b>Year ${yr + 1}</b><br>${hit[yr] ? 'A flood' : 'No flood'}`, box: { x: 10 + col * bw - 1, y: 8 + row * (bh + 4) - 1, w: bw - gap + 2, h: bh + 2 } };
    };
    txt(strip, 10, H - 8, `This timeline: ${n} year${n > 1 ? 's' : ''} and ${k} flood${k === 1 ? '' : 's'}.`, 'labf');
    stripCap.textContent = `Each box is one year of a simulated timeline, and a filled box is a year with a flood. The chance of a flood is 1/T = ${sig(p)} every year, no matter what happened in earlier years.`;

    // the curve against n
    const nmax = Math.min(Math.max(2.2 * T, 1.3 * n, 10), 1100);
    pC.xStep = niceStep(nmax, 6); pC.setWindow(0, nmax, 0, 1.15); pC.clear();
    pC.line(0, 1, nmax, 1, 'map');
    pC.fn((x) => x / T, 'thin cm dash', { to: Math.min(nmax, 1.15 * T) });
    pC.fn((x) => 1 - Math.pow(1 - p, x), 'curve c1', { from: 0 });
    // n = T marker (about 63%)
    if (T <= nmax) {
      const yT = 1 - Math.pow(1 - p, T);
      pC.line(T, 0, T, yT, 'map');
      pC.dot(T, yT, 'f4', 5);
      if (Math.abs(pC.sx(T) - pC.sx(n)) > 70) pC.text(T, yT, `n = T: ${fmt(100 * yT, 1)}%`, 'label lab4', { anchor: 'start', dx: 8, dy: 18 });
    }
    pC.line(n, 0, n, r.atLeast, 'thin c2');
    pC.dot(n, r.atLeast, 'f2', 6);
    const right = pC.sx(n) > pC.R - 110;
    pC.text(n, r.atLeast, sig(r.atLeast), 'label lab2', { anchor: right ? 'end' : 'start', dx: right ? -8 : 10, dy: right || r.atLeast < 0.2 ? -10 : 20 });
    const xl = Math.min(1.1 * T, nmax * 0.92);
    if (pC.sx(xl) - pC.sx(n) > 60 || pC.sx(n) - pC.sx(xl) > 60) pC.text(xl, Math.min(xl / T, 1.12), 'n/T', 'label labm', { anchor: 'end', dx: -6, dy: -4 });

    pickC = (x) => {
      const yrs = Math.round(pC.ix(x));
      if (yrs < 1 || yrs > nmax) return null;
      const v = 1 - Math.pow(1 - p, yrs);
      return { html: `<b>${fmt(yrs)} year${yrs === 1 ? '' : 's'}</b><br>Chance of at least one flood: ${sig(v)}`, guide: { x: pC.sx(yrs), y1: pC.T, y2: pC.B }, dots: [{ x: pC.sx(yrs), y: pC.sy(v) }] };
    };
    eqR.innerHTML = `P(none) = (1 − 1/T)ⁿ = (1 − 1/${fmt(T)})<sup>${fmt(n)}</sup> = ${sig(r.none)}<br>P(at least one) = 1 − ${sig(r.none)} = ${sig(r.atLeast)}`;
    outR.set([
      ['Chance of a flood in any one year', sig(p)],
      [`Chance of no flood in ${fmt(n)} years`, sig(r.none)],
      [`Chance of at least one flood in ${fmt(n)} years`, sig(r.atLeast)],
      [`Rough estimate, ${fmt(n)} ÷ ${fmt(T)}`, sig(r.shortcut)],
      [`Closer estimate, 1 − e<sup>−${fmt(n)}/${fmt(T)}</sup>`, sig(r.expApprox)],
      ['Years until a flood is more likely than not', fmt(r.n50, 1)],
      [`Flood to plan for, to keep the ${fmt(n)}-year chance at 10%`, `${fmt(r.T10, 0)}‑year`],
    ]);
  }

  /* ---------- Poisson process ---------- */
  function simulate(nu, t, seed) {
    const rand = M.mulberry32(12345 + 104729 * seed);
    const lines = [];
    for (let i = 0; i < NSIM; i++) {
      const ev = [];
      let x = 0;
      for (;;) { x += -Math.log(1 - rand()) / nu; if (x > t) break; ev.push(x); }
      lines.push(ev);
    }
    return lines;
  }

  function renderPois(s) {
    const nu = s.nu, t = s.t, mu = nu * t, pNone = Math.exp(-mu);
    sS.setRange(0, t, 1);
    const lines = simulate(nu, t, s.seed);
    const none = lines.filter((l) => l.length === 0).length;

    // timelines
    const L = 12, R = 548, rowH = 11, top = 8, H = top + NDRAW * rowH + 58;
    tl.setAttribute('viewBox', `0 0 560 ${H}`);
    tl.replaceChildren();
    E('rect', { x: 0, y: 0, width: 560, height: H, class: 'frame' }, tl);
    const X = (v) => L + (v / t) * (R - L);
    for (let i = 0; i < NDRAW; i++) {
      const y = top + i * rowH + rowH / 2, ev = lines[i];
      if (!ev.length) E('rect', { x: L, y: y - rowH / 2 + 1, width: R - L, height: rowH - 2, class: 'f3', 'fill-opacity': 0.18 }, tl);
      E('line', { x1: L, x2: R, y1: y, y2: y, class: 'gridline' }, tl);
      for (const e of ev) E('line', { x1: X(e), x2: X(e), y1: y - 4.5, y2: y + 4.5, class: 'c2', 'stroke-width': 2.2 }, tl);
    }
    pickTl = (x, y) => {
      const i = Math.floor((y - top) / rowH);
      if (i < 0 || i >= NDRAW || x < L - 4 || x > R + 4) return null;
      const ev = lines[i], k = ev.length;
      return { html: `<b>Timeline ${i + 1}</b><br>${k ? `${k} flood${k === 1 ? '' : 's'}, in year${k === 1 ? '' : 's'} ${ev.map((e) => fmt(Math.ceil(e))).join(', ')}` : 'No flood'}`, box: { x: L - 2, y: top + i * rowH, w: R - L + 4, h: rowH } };
    };
    const yAx = top + NDRAW * rowH + 4, st = niceStep(t, 5);
    E('line', { x1: L, x2: R, y1: yAx, y2: yAx, class: 'axis' }, tl);
    for (let v = 0; v <= t + 1e-9; v += st) {
      E('line', { x1: X(v), x2: X(v), y1: yAx, y2: yAx + 4, class: 'axis' }, tl);
      txt(tl, X(v), yAx + 18, fmt(v), 'tick', v === 0 ? 'start' : 'middle').setAttribute('class', 'tick');
    }
    const shownNone = lines.slice(0, NDRAW).filter((l) => l.length === 0).length;
    txt(tl, 10, H - 8, `These ${NDRAW} timelines: ${NDRAW - shownNone} with at least one flood and ${shownNone} with none.`, 'labf');
    tlCap.textContent = `The first ${NDRAW} of ${NSIM.toLocaleString('en-US')} random timelines, each ${fmt(t)} years long. Expected floods per timeline: νt = ${fmt(mu, 3)}.`;

    // counts against the Poisson pmf
    const kmax = Math.max(4, Math.ceil(mu + 4 * Math.sqrt(mu)));
    const counts = new Array(kmax + 2).fill(0);
    for (const l of lines) counts[Math.min(l.length, kmax + 1)]++;
    const pmf = (k) => Math.exp(-mu + k * Math.log(mu) - M.lgamma(k + 1));
    let ym = 0;
    for (let k = 0; k <= kmax; k++) ym = Math.max(ym, counts[k] / NSIM, pmf(k));
    pH.xStep = kmax > 16 ? 5 : kmax > 9 ? 2 : 1;
    pH.yStep = niceStep(ym * 1.15, 4);
    pH.setWindow(-0.6, kmax + 0.6, 0, ym * 1.18); pH.clear();
    for (let k = 0; k <= kmax; k++) {
      pH.rect(k - 0.36, 0, k + 0.36, counts[k] / NSIM, k === 0 ? 'hist' : 'bar');
      pH.dot(k, pmf(k), 'f2', 4.5);
    }

    pickH = (x) => {
      const k = Math.round(pH.ix(x));
      if (k < 0 || k > kmax) return null;
      const yt = Math.max(counts[k] / NSIM, pmf(k));
      return { html: `<b>${k} flood${k === 1 ? '' : 's'}</b><br>Simulated: ${sig(counts[k] / NSIM)}<br>Expected: ${sig(pmf(k))}`, box: { x: pH.sx(k - 0.44), y: pH.sy(yt) - 7, w: pH.sx(k + 0.44) - pH.sx(k - 0.44), h: pH.sy(0) - pH.sy(yt) + 7 } };
    };
    // memoryless survival
    const umax = Math.max(t, Math.min(3 / nu, 4 * t), s.s + t);
    pW.xStep = niceStep(umax, 6); pW.setWindow(0, umax, 0, 1.1); pW.clear();
    pW.fn((u) => Math.exp(-nu * u), 'curve c1', { from: 0 });
    if (s.s > 0) pW.fn((u) => Math.exp(-nu * (u - s.s)), 'thick c2 dash', { from: s.s });
    pW.text(umax, 0, 'years from now', 'tick', { anchor: 'end', dy: 36 });
    wLeg.innerHTML = s.s > 0
      ? `<span><span class="swatch bg1"></span>starting now</span><span><span class="swatch bg2"></span>starting after ${fmt(s.s)} quiet years (dashed)</span>`
      : '<span><span class="swatch bg1"></span>chance of no flood yet, starting now</span>';
    pW.line(t, 0, t, Math.exp(-nu * t), 'map');
    pW.dot(t, Math.exp(-nu * t), 'f1', 5);
    if (s.s > 0) {
      pW.line(s.s, 0, s.s, 1, 'thin c2');
      pW.dot(s.s + t, Math.exp(-nu * t), 'f2', 5);
      pW.text(s.s, 1.04, `after ${fmt(s.s)} quiet years`, 'label lab2', { anchor: pW.sx(s.s) > pW.R - 160 ? 'end' : 'start', dx: pW.sx(s.s) > pW.R - 160 ? -4 : 4 });
    }

    pickW = (x) => {
      const u = Math.round(pW.ix(x));
      if (u < 0 || u > umax) return null;
      const a = Math.exp(-nu * u), dots = [{ x: pW.sx(u), y: pW.sy(a) }];
      let html = `<b>${fmt(u)} year${u === 1 ? '' : 's'} from now</b><br>Chance of no flood yet${s.s > 0 ? ', starting now' : ''}: ${sig(a)}`;
      if (s.s > 0 && u >= s.s) { const b = Math.exp(-nu * (u - s.s)); dots.push({ x: pW.sx(u), y: pW.sy(b) }); html += `<br>Starting after ${fmt(s.s)} quiet years: ${sig(b)}`; }
      return { html, guide: { x: pW.sx(u), y1: pW.T, y2: pW.B }, dots };
    };
    eqP.innerHTML = `Chance of no flood in the next ${fmt(t)} years: e<sup>−νt</sup> = e<sup>−${fmt(nu, 3)}·${fmt(t)}</sup> = e<sup>−${fmt(mu, 3)}</sup> = ${sig(pNone)}`
      + (s.s > 0 ? `<br>After ${fmt(s.s)} quiet years, the chance of no flood in the next ${fmt(t)} years is still ${sig(pNone)}. A flood is never &ldquo;due&rdquo;.` : '');
    outP.set([
      ['Expected number of floods, νt', fmt(mu, 3)],
      ['Chance of none, e<sup>−νt</sup>', sig(pNone)],
      [`Share of the ${NSIM.toLocaleString('en-US')} timelines with no flood`, sig(none / NSIM)],
      ['Chance of at least one', sig(1 - pNone)],
      ['Chance of two or more', sig(1 - pNone * (1 + mu))],
      ['Average years between floods, 1/ν', fmt(1 / nu, 1)],
      ['Chance of none in the next t years, after s quiet years', sig(Math.exp(-nu * (s.s + t)) / Math.exp(-nu * s.s))],
    ]);
  }

  function render(s) {
    const ret = s.mode !== 'pois';
    retFig.style.display = ret ? '' : 'none'; poisFig.style.display = ret ? 'none' : '';
    retBox.style.display = ret ? 'grid' : 'none'; poisBox.style.display = ret ? 'none' : 'grid';
    retBox.style.gap = poisBox.style.gap = '12px';
    mRet.classList.toggle('primary', ret); mRet.setAttribute('aria-pressed', String(ret));
    mPois.classList.toggle('primary', !ret); mPois.setAttribute('aria-pressed', String(!ret));
    document.getElementById('notes-ret').hidden = !ret;
    document.getElementById('notes-pois').hidden = ret;
    if (ret) renderRet(s); else renderPois(s);
  }

  render(C.state);
})();
