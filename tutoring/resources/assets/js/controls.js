/* Controls panel + URL state shared by the explorer pages. Every setting lives in the URL hash, so
   "Copy link" reproduces the exact view (a tutor can send a student a specific starting point). */
(function () {
  'use strict';

  function fmt(x, d) {
    if (d === undefined) d = 2;
    if (!isFinite(x)) return '—';
    let s = (Math.round(x * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    if (s === '-0') s = '0';
    return s.replace('-', '−');
  }

  function readHash() {
    const out = {};
    new URLSearchParams(location.hash.slice(1)).forEach((v, k) => { out[k] = v; });
    return out;
  }

  function h(tag, attrs, parent, text) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  let seq = 0;

  class Controls {
    constructor(panel, defaults, onChange) {
      this.panel = panel;
      this.defaults = defaults;
      this.state = Object.assign({}, defaults);
      this.onChange = onChange;
      this.inputs = {};
      const hash = readHash();
      for (const k in defaults) {
        if (!(k in hash)) continue;
        const d = defaults[k];
        if (typeof d === 'number') { const n = parseFloat(hash[k]); if (isFinite(n)) this.state[k] = n; }
        else if (typeof d === 'boolean') this.state[k] = hash[k] === '1';
        else this.state[k] = hash[k];
      }
    }

    save() {
      const p = new URLSearchParams();
      for (const k in this.state) {
        const v = this.state[k];
        p.set(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
      }
      history.replaceState(null, '', '#' + p.toString());
    }

    changed() { this.save(); this.onChange(this.state); }

    set(key, value, silent) {
      this.state[key] = value;
      if (this.inputs[key]) this.inputs[key].sync();
      if (silent) this.save(); else this.changed();
    }

    slider(key, o, parent) {
      const id = 'c' + (++seq);
      const wrap = h('div', { class: 'ctl' }, parent || this.panel);
      const row = h('div', { class: 'row' }, wrap);
      h('label', { for: id }, row).innerHTML = o.label;
      // A slider that shows its raw value gets a box you can type into. One that formats its value (units, a hidden
      // readout) keeps the formatted text (Hal, 2026-12-13: every slider gets a box to type a number into).
      const typed = !o.fmt;
      const out = typed
        ? h('input', { type: 'number', class: 'numbox', min: o.min, max: o.max, step: 'any', 'aria-label': o.label.replace(/<[^>]*>/g, '') }, row)
        : h('output', { for: id }, row);
      const input = h('input', { type: 'range', id, min: o.min, max: o.max, step: o.step }, wrap);
      // A typed number the slider cannot take (between its steps, or past an end) is moved to the nearest one it
      // can, and this line says so, so the box never shows a value the graph is not using.
      const note = typed ? h('p', { class: 'small snapnote', 'aria-live': 'polite', hidden: '' }, wrap) : null;
      const show = o.fmt || ((v) => fmt(v));
      const self = this;
      const api = {
        input,
        sync() {
          input.value = self.state[key];
          self.state[key] = parseFloat(input.value); // browser clamps and snaps to step
          if (!typed) out.textContent = show(self.state[key]);
          else if (document.activeElement !== out) out.value = self.state[key];
        },
        setRange(min, max, step) {
          input.min = min; input.max = max; if (typed) { out.min = min; out.max = max; } if (step !== undefined) input.step = step;
          api.sync();
        },
      };
      input.addEventListener('input', () => {
        if (note) note.hidden = true;
        this.state[key] = parseFloat(input.value);
        if (typed) out.value = this.state[key]; else out.textContent = show(this.state[key]);
        this.changed();
      });
      if (typed) out.addEventListener('change', () => {
        const x = parseFloat(out.value);
        if (isFinite(x)) { input.value = Math.min(parseFloat(input.max), Math.max(parseFloat(input.min), x)); this.state[key] = parseFloat(input.value); this.changed(); }
        api.sync();
        out.value = this.state[key];
        const v = this.state[key], lo = parseFloat(input.min), hi = parseFloat(input.max);
        if (!isFinite(x) || Math.abs(v - x) < 1e-9) { note.hidden = true; return; }
        note.textContent = x < lo ? `You typed ${fmt(x, 6)}. The smallest value here is ${fmt(lo, 6)}, so it is set to ${fmt(v, 6)}.`
          : x > hi ? `You typed ${fmt(x, 6)}. The largest value here is ${fmt(hi, 6)}, so it is set to ${fmt(v, 6)}.`
          : `You typed ${fmt(x, 6)}. This slider moves in steps of ${fmt(parseFloat(input.step), 6)}, so it is set to the nearest step, ${fmt(v, 6)}.`;
        note.hidden = false;
      });
      this.inputs[key] = api;
      api.sync();
      return api;
    }

    select(key, o, parent) {
      const id = 'c' + (++seq);
      const wrap = h('div', { class: 'ctl' }, parent || this.panel);
      h('label', { for: id }, wrap).innerHTML = o.label;
      const sel = h('select', { id }, wrap);
      for (const [v, t] of o.options) h('option', { value: v }, sel).innerHTML = t;
      if (!o.options.some(([v]) => v === this.state[key])) this.state[key] = this.defaults[key];
      const api = { input: sel, sync: () => { sel.value = this.state[key]; } };
      sel.addEventListener('change', () => { this.state[key] = sel.value; this.changed(); });
      this.inputs[key] = api;
      api.sync();
      return api;
    }

    checkbox(key, o, parent) {
      const lab = h('label', { class: 'check' }, parent || this.panel);
      const input = h('input', { type: 'checkbox' }, lab);
      h('span', null, lab).innerHTML = o.label;
      const api = { input, sync: () => { input.checked = !!this.state[key]; } };
      input.addEventListener('change', () => { this.state[key] = input.checked; this.changed(); });
      this.inputs[key] = api;
      api.sync();
      return api;
    }

    buttons(parent) { return h('div', { class: 'buttons' }, parent || this.panel); }

    button(label, onClick, parent, cls) {
      const b = h('button', { type: 'button', class: cls || '' }, parent || this.panel, label);
      b.addEventListener('click', onClick);
      return b;
    }

    block(cls, parent) { return h('div', { class: cls }, parent || this.panel); }

    /* Put every setting back to its starting value. A page with state of its own sets onReset to clear it. */
    reset() {
      Object.assign(this.state, this.defaults);
      if (this.onReset) this.onReset();
      for (const k in this.inputs) this.inputs[k].sync();
      this.changed();
    }

    /* Copy the current view's URL. Falls back to selecting a text field where the clipboard is blocked. A Reset
       button goes in front of it unless the page already has one (Hal, 2026-12-13: a Reset on every page). */
    copyLink(parent) {
      const hasReset = [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Reset');
      if (Controls.autoReset && !hasReset) this.button('Reset', () => this.reset(), parent);
      const status = h('span', { class: 'small', 'aria-live': 'polite' });
      const b = this.button('Copy link to this view', async () => {
        this.save();
        try {
          await navigator.clipboard.writeText(location.href);
          status.textContent = 'Link copied';
        } catch (_) {
          window.prompt('Copy this link:', location.href);
        }
        setTimeout(() => { status.textContent = ''; }, 2500);
      }, parent);
      b.after(status);
      return b;
    }
  }

  Controls.autoReset = false;

  function readout(parent) {
    const dl = h('dl', { class: 'readout' }, parent);
    return {
      el: dl,
      set(rows) {
        dl.replaceChildren();
        for (const [k, v] of rows) {
          h('dt', null, dl).innerHTML = k;
          h('dd', null, dl).innerHTML = v;
        }
      },
    };
  }

  /* ---------- Shared by every page with the site header (header.top), whatever else the page does ---------- */

  /* The way back. The goal, subject and progress pages record themselves in this tab's history (sessionStorage)
     with nav.here(label), and every page with the site header shows a link back to the page you came from. With
     no history (a link opened in a new tab) it falls back to the goal or subject the URL names (g=, s=), and then
     to the start page. The start page clears the history. */
  const TRAIL = 'nav.trail';
  const bare = (u) => String(u).split('#')[0];
  const trail = () => { try { const t = JSON.parse(sessionStorage.getItem(TRAIL)); return Array.isArray(t) ? t : []; } catch (_) { return []; } };
  const keep = (t) => { try { sessionStorage.setItem(TRAIL, JSON.stringify(t.slice(-6))); } catch (_) { /* storage blocked */ } };
  const nav = {
    here(label) {
      const t = trail(), i = t.findIndex((e) => bare(e.href) === bare(location.href));
      if (i >= 0) t.length = i; // came back to a page already on the trail: drop what came after it
      t.push({ href: bare(location.href), label });
      keep(t);
    },
  };
  function backLink() {
    const top = document.querySelector('header.top'), brand = top && top.querySelector('a.brand');
    if (!brand) return;
    const home = new URL(brand.getAttribute('href'), location.href);
    if (location.pathname === home.pathname || location.pathname === home.pathname + 'index.html') { keep([]); return; }
    const t = trail(), i = t.findIndex((e) => bare(e.href) === bare(location.href));
    const from = i >= 0 ? t[i - 1] : t[t.length - 1];
    const q = new URLSearchParams(location.search), ID = /^[a-z0-9-]+$/;
    let href = home.href, text = 'the start page';
    if (from) { href = from.href; text = from.label; }
    else if (ID.test(q.get('g') || '') && !/goal\.html$/.test(location.pathname)) { href = new URL('goal.html?g=' + q.get('g'), home).href; text = 'the goal page'; }
    else if (ID.test(q.get('s') || '') && !/subject\.html$/.test(location.pathname)) { href = new URL('subject.html?s=' + q.get('s'), home).href; text = 'the subject page'; }
    const bar = h('nav', { class: 'crumb', 'aria-label': 'Back' });
    h('a', { href }, bar, '← Back to ' + text);
    top.after(bar);
  }

  /* Graph text stays readable on a phone. A graph drawn in a wide viewBox shrinks with the screen, and its text with
     it (a 12-unit tick in a 640-wide graph is 6.4 px on a 343 px screen), so each SVG text is drawn at least
     MIN_PX on screen. Runs whenever a page adds or redraws SVG text, and when a graph changes size or is shown.
     An svg with data-fit="off" sizes its own text (numbers drawn inside shapes that shrink with them). */
  const MIN_PX = 11;
  let fitQueued = false;
  const watched = new WeakSet();
  const sized = typeof ResizeObserver === 'function' ? new ResizeObserver((entries) => {
    for (const e of entries) for (const t of e.target.querySelectorAll('text')) t.__fitK = undefined;
    queueFit();
  }) : null;
  function fitText() {
    fitQueued = false;
    const todo = [];
    for (const svg of document.querySelectorAll('svg[viewBox]')) {
      if (svg.dataset.fit === 'off') continue;
      if (sized && !watched.has(svg)) { watched.add(svg); sized.observe(svg); }
      const m = svg.getScreenCTM && svg.getScreenCTM();
      const k = m ? Math.hypot(m.a, m.b) : 0;
      if (!k) continue;
      const tag = k.toFixed(3);
      for (const t of svg.querySelectorAll('text')) {
        if (t.__fitK === tag) continue;
        if (t.__fs0 === undefined) { if (t.style.fontSize) continue; t.__fs0 = parseFloat(getComputedStyle(t).fontSize) || 16; }
        todo.push([t, t.__fs0 * k < MIN_PX ? (MIN_PX / k).toFixed(2) + 'px' : '', tag]);
      }
    }
    for (const [t, size, tag] of todo) { t.style.fontSize = size; t.__fitK = tag; }
  }
  const queueFit = () => { if (!fitQueued) { fitQueued = true; requestAnimationFrame(fitText); } };

  /* A docked panel (aside.panel.dock, explorer.css) stays at the bottom of a narrow screen. Its first child is a
     Controls bar that folds the panel to one line and opens it again. The bar is hidden on a wide screen. */
  for (const p of document.querySelectorAll('aside.panel.dock')) {
    if (p.querySelector(':scope > .dockbtn')) continue;
    const b = h('button', { type: 'button', class: 'dockbtn', 'aria-expanded': 'true' }, null, 'Controls');
    p.prepend(b);
    if (!p.id) p.id = 'dock-' + document.querySelectorAll('aside.panel.dock').length;
    b.id = p.id + '-bar'; b.setAttribute('aria-controls', p.id);
    p.removeAttribute('aria-label'); p.setAttribute('aria-labelledby', b.id);
    b.addEventListener('click', () => { b.setAttribute('aria-expanded', String(!p.classList.toggle('folded'))); });
  }

  if (document.querySelector('header.top')) {
    backLink();
    new MutationObserver(queueFit).observe(document.body, { childList: true, subtree: true, characterData: true });
    queueFit();
  }

  window.Explorer = window.Explorer || {};
  Object.assign(window.Explorer, { Controls, fmt, readout, h, nav });
})();
