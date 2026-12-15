/* Unit circle linked to the sin and cos graphs, with exact values at the special angles. */
(function () {
  'use strict';
  const { Controls, Plot, fmt, readout, h } = window.Explorer;
  const PI = Math.PI;
  const rad = (d) => d * PI / 180;

  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function radStr(deg) {
    if (deg === 0) return '0';
    if (deg % 15 !== 0) return fmt(rad(deg), 3);
    const g = gcd(deg, 180), num = deg / g, den = 180 / g;
    return (num === 1 ? 'π' : num + 'π') + (den === 1 ? '' : '/' + den);
  }

  /* Exact values for multiples of 30° and 45°; null elsewhere. */
  function exact(deg) {
    const d = ((deg % 360) + 360) % 360;
    const base = { 0: ['1', '0', '0'], 30: ['√3/2', '1/2', '√3/3'], 45: ['√2/2', '√2/2', '1'], 60: ['1/2', '√3/2', '√3'], 90: ['0', '1', null] };
    let ref, cx, cy;
    if (d <= 90) { ref = d; cx = 1; cy = 1; } else if (d <= 180) { ref = 180 - d; cx = -1; cy = 1; } else if (d <= 270) { ref = d - 180; cx = -1; cy = -1; } else { ref = 360 - d; cx = 1; cy = -1; }
    if (!(ref in base)) return null;
    const sg = (v, s) => (v === null ? 'undefined' : v === '0' ? '0' : (s < 0 ? '−' : '') + v);
    const [c, s, t] = base[ref];
    return { cos: sg(c, cx), sin: sg(s, cy), tan: sg(t, cx * cy) };
  }

  function refAngle(deg) {
    const d = ((deg % 360) + 360) % 360;
    if (d <= 90) return { ref: d, from: 0 };
    if (d <= 180) return { ref: 180 - d, from: 180 };
    if (d <= 270) return { ref: d - 180, from: 180 };
    return { ref: 360 - d, from: 360 };
  }

  const fig = document.getElementById('fig');
  const panel = document.getElementById('panel');
  const left = h('div', null, fig), right = h('div', null, fig);
  const R = 1.45;
  const circ = new Plot(left, { width: 420, height: 420, xmin: -R, xmax: R, ymin: -R, ymax: R, pad: { l: 14, r: 14, t: 14, b: 14 },
    xTicks: [{ v: -1, label: '' }, { v: 1, label: '' }], yTicks: [{ v: -1, label: '' }, { v: 1, label: '' }], label: 'Unit circle. Drag the point P, or tap the circle, to change the angle.' });
  /* The graphs share the circle's height (420) and y range (±R with 14 px pads), so with the two side by side
     (explorer.css, .figure.uc) a height on the circle is the same height on the graphs. */
  const wave = new Plot(right, { width: 672, height: 420, xmin: -0.15, xmax: 2 * PI + 0.15, ymin: -R, ymax: R, pad: { l: 40, r: 14, t: 14, b: 14 },
    yTicks: [1, 0.5, -0.5, -1].map((v) => ({ v, label: String(v).replace('-', '−') })),
    label: 'Graphs of sin and cos. Click or drag along them to change the angle.' });
  const legend = h('div', { class: 'legend' }, right);
  function setLegend(s) {
    legend.innerHTML = '<span><span class="swatch bg1"></span>cos θ (x)</span><span><span class="swatch bg2"></span>sin θ (y)</span>'
      + '<span><span class="swatch bgm"></span>radius OP and the angle θ</span>'
      + (s.ref ? '<span><span class="swatch bg3"></span>reference angle</span>' : '')
      + (s.tan ? '<span><span class="swatch bg4"></span>tan θ</span>' : '');
  }
  /* P to a fixed 2 decimals, with a true minus sign and no −0.00. */
  const f2 = (v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2).replace('-', '−');

  const C = new Controls(panel, { deg: 30, snap: true, units: 'deg', ref: false, tan: false }, render);
  const eq = C.block('eq');
  const slider = C.slider('deg', { label: 'Angle θ', min: 0, max: 360, step: C.state.snap ? 15 : 1, fmt: (v) => `${v}°` });
  C.checkbox('snap', { label: 'Snap to multiples of 15°' });
  C.select('units', { label: 'Graph axis in', options: [['deg', 'degrees'], ['rad', 'radians']] });
  C.checkbox('ref', { label: 'Show the reference angle' });
  C.checkbox('tan', { label: 'Show tan θ' });
  const out = readout(panel);
  C.copyLink(C.buttons());

  let lastSnap = C.state.snap, lastUnits = null;

  function setFromCircle(p) {
    let d = Math.atan2(p.y, p.x) * 180 / PI;
    if (d < 0) d += 360;
    const step = C.state.snap ? 15 : 1;
    d = Math.round(d / step) * step;
    if (d === 360 && C.state.deg < 180) d = 0;
    if (d !== C.state.deg) C.set('deg', d);
  }

  /* The circle. A mouse or pen sets θ on press and drags anywhere. A touch drags only when it starts within
     GRAB_PX screen pixels of P, so a swipe anywhere else on the circle scrolls the page, and a tap (a touch that
     ends without scrolling) jumps θ to where you tapped. The circle is touch-action: manipulation (explorer.css),
     and a touch that starts on P cancels the scroll in touchstart, which works in every browser. */
  (function () {
    const svg = circ.svg, GRAB_PX = 26;
    let down = false, tap = false;
    function nearP(pt) {
      const t = rad(C.state.deg), r = svg.getBoundingClientRect();
      const k = r.width / circ.W;
      const dx = (circ.sx(Math.cos(t)) - circ.sx(pt.x)) * k, dy = (circ.sy(Math.sin(t)) - circ.sy(pt.y)) * k;
      return Math.hypot(dx, dy) <= GRAB_PX;
    }
    svg.classList.add('circlepick');
    svg.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      if (e.touches.length === 1 && nearP(circ.toData(t))) e.preventDefault();
    }, { passive: false });
    svg.addEventListener('pointerdown', (e) => {
      const p = circ.toData(e);
      if (e.pointerType === 'touch' && !nearP(p)) { tap = true; return; }
      down = true;
      try { svg.setPointerCapture(e.pointerId); } catch (_) { /* older browsers */ }
      setFromCircle(p);
    });
    svg.addEventListener('pointermove', (e) => { if (down) setFromCircle(circ.toData(e)); });
    svg.addEventListener('pointerup', (e) => { if (tap) setFromCircle(circ.toData(e)); down = false; tap = false; });
    svg.addEventListener('pointercancel', () => { down = false; tap = false; });
  })();

  /* Click or drag along the graphs to set θ. A touch that moves up or down still scrolls the page
     (touch-action: pan-y in explorer.css), so a phone can scroll past the graphs and scrub them sideways. */
  (function () {
    const svg = wave.svg;
    let down = false;
    svg.classList.add('wavepick');
    const pick = (e) => {
      const step = C.state.snap ? 15 : 1;
      let d = Math.round((wave.toData(e).x * 180 / PI) / step) * step;
      d = Math.min(360, Math.max(0, d));
      if (d !== C.state.deg) C.set('deg', d);
    };
    svg.addEventListener('pointerdown', (e) => { down = true; try { svg.setPointerCapture(e.pointerId); } catch (_) { /* older browsers */ } pick(e); });
    svg.addEventListener('pointermove', (e) => { if (down) pick(e); });
    const up = () => { down = false; };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
  })();

  function waveTicks(units) {
    const labs = units === 'deg' ? ['0°', '90°', '180°', '270°', '360°'] : ['0', 'π/2', 'π', '3π/2', '2π'];
    return labs.map((label, i) => ({ v: i * PI / 2, label }));
  }

  function arc(plot, r, d0, d1, cls) {
    if (Math.abs(d1 - d0) < 0.01) return;
    const a0 = rad(d0), a1 = rad(d1);
    const x0 = plot.sx(r * Math.cos(a0)), y0 = plot.sy(r * Math.sin(a0));
    const x1 = plot.sx(r * Math.cos(a1)), y1 = plot.sy(r * Math.sin(a1));
    const rp = plot.sx(r) - plot.sx(0);
    const large = Math.abs(d1 - d0) > 180 ? 1 : 0;
    const sweep = d1 > d0 ? 0 : 1;
    if (Math.abs(d1 - d0) >= 359.99) {
      plot.raw('circle', { cx: plot.sx(0), cy: plot.sy(0), r: rp, class: cls });
      return;
    }
    plot.raw('path', { d: `M${x0} ${y0}A${rp} ${rp} 0 ${large} ${sweep} ${x1} ${y1}`, class: cls });
  }

  function render(s) {
    if (s.snap !== lastSnap) {
      lastSnap = s.snap;
      slider.setRange(0, 360, s.snap ? 15 : 1);
      if (s.snap) C.set('deg', Math.round(s.deg / 15) * 15, true);
    }
    if (s.units !== lastUnits) { lastUnits = s.units; wave.xTicks = waveTicks(s.units); wave.drawFrame(); }
    const d = s.deg, t = rad(d), c = Math.cos(t), sn = Math.sin(t);

    circ.clear();
    circ.raw('circle', { cx: circ.sx(0), cy: circ.sy(0), r: circ.sx(1) - circ.sx(0), class: 'ring' });
    arc(circ, 0.22, 0, d, 'radius thin');
    if (s.ref && d % 90 !== 0) {
      const ra = refAngle(d);
      arc(circ, 0.36, ra.from, d, 'c3 thick');
    }
    if (s.tan && Math.abs(c) > 1e-9) {
      const tv = sn / c;
      circ.line(1, 0, 1, tv, 'c4 thick');
      circ.line(0, 0, 1, tv, 'map');
    }
    circ.line(0, 0, c, sn, 'radius');
    circ.line(0, 0, c, 0, 'c1 thick');
    circ.line(c, 0, c, sn, 'c2 thick');
    circ.line(c, sn, R, sn, 'map across');
    const hdl = circ.dot(c, sn, 'f1 handle', 9);
    hdl.setAttribute('aria-hidden', 'true');
    circ.text(-R, R, `P = (${f2(c)}, ${f2(sn)})`, 'label', { dx: 8, dy: 18 });
    /* The ±1 labels sit just outside the circle, off the circle and the axes. */
    circ.text(1, 0, '1', 'tick', { dx: 5, dy: 15 });
    circ.text(-1, 0, '−1', 'tick', { dx: -5, dy: 15, anchor: 'end' });
    circ.text(0, 1, '1', 'tick', { dx: 6, dy: -6 });
    circ.text(0, -1, '−1', 'tick', { dx: 6, dy: 15 });
    setLegend(s);

    wave.clear();
    const T = t;
    wave.fn(Math.cos, 'c1 thin faint', { from: 0, to: 2 * PI });
    wave.fn(Math.sin, 'c2 thin faint', { from: 0, to: 2 * PI });
    wave.fn(Math.cos, 'c1 thick', { from: 0, to: T });
    wave.fn(Math.sin, 'c2 thick', { from: 0, to: T });
    wave.line(-0.15, sn, T, sn, 'map across');
    wave.line(T, -R, T, R, 'map');
    wave.dot(T, c, 'f1', 6);
    wave.dot(T, sn, 'f2', 6);

    const ex = exact(d);
    const ra = refAngle(d);
    eq.innerHTML = `θ = ${d}° = ${radStr(d)}${d % 15 === 0 && d !== 0 ? '' : d === 0 ? '' : ' rad'}`;
    const tanVal = Math.abs(c) < 1e-9 ? 'undefined' : fmt(sn / c, 3);
    const rows = [
      ['<span class="c1t">cos θ</span>', ex ? `${ex.cos}${ex.cos.includes('√') || ex.cos.includes('/') ? ` ≈ ${fmt(c, 3)}` : ''}` : fmt(c, 3)],
      ['<span class="c2t">sin θ</span>', ex ? `${ex.sin}${ex.sin.includes('√') || ex.sin.includes('/') ? ` ≈ ${fmt(sn, 3)}` : ''}` : fmt(sn, 3)],
      ['<span class="c4t">tan θ</span>', ex && ex.tan !== 'undefined' && (ex.tan.includes('√')) ? `${ex.tan} ≈ ${tanVal}` : ex ? ex.tan : tanVal],
      ['Quadrant', d % 90 === 0 ? 'on an axis' : ['I', 'II', 'III', 'IV'][Math.floor((d % 360) / 90)]],
    ];
    if (s.ref) rows.push(['<span class="c3t">Reference angle</span>', `${ra.ref}°`]);
    out.set(rows);
  }

  /* The exact-values table. The page ships it as static HTML, and this rebuilds every cell from exact() and
     radStr(), the same functions the readout uses, so the table and the readout cannot disagree.
     window.__unitCircleSelfTest() returns the cells that differed from the shipped HTML (0 when they agree). */
  const SPECIAL = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
  function tableRows() {
    return SPECIAL.map((d) => { const e = exact(d); return [`${d}°`, radStr(d), e.cos, e.sin, e.tan]; });
  }
  let tableMismatches = [];
  const body = document.getElementById('exact-body');
  if (body) {
    const want = tableRows();
    const have = [...body.rows].map((r) => [...r.cells].map((c) => c.textContent.trim()));
    want.forEach((row, i) => row.forEach((v, j) => { if (!have[i] || have[i][j] !== v) tableMismatches.push([SPECIAL[i], j, have[i] && have[i][j], v]); }));
    if (tableMismatches.length) {
      console.error('Unit circle table differs from exact():', tableMismatches);
      body.innerHTML = want.map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('');
    }
  }
  window.__unitCircleSelfTest = () => tableMismatches;

  render(C.state);
})();
