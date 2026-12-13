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
        this.state[key] = parseFloat(input.value);
        if (typed) out.value = this.state[key]; else out.textContent = show(this.state[key]);
        this.changed();
      });
      if (typed) out.addEventListener('change', () => {
        const x = parseFloat(out.value);
        if (isFinite(x)) { input.value = Math.min(parseFloat(input.max), Math.max(parseFloat(input.min), x)); this.state[key] = parseFloat(input.value); this.changed(); }
        api.sync();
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

  window.Explorer = window.Explorer || {};
  Object.assign(window.Explorer, { Controls, fmt, readout, h });
})();
