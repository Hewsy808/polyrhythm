// Polyrhythm — Custom Luminous SVG Rotary Knob with Pigments-Style Mod Assignment!
// Supports:
//   - Vertical drag, Shift+drag fine-tune, scroll wheel, double-click reset, hover help
//   - Pigments Assign Mode: drag vertically on ANY target knob to set bipolar mod depth (-100%..+100%)
//   - Drag-and-Drop directly from any Mod Strip source pill onto a knob!
//   - Multi-source color badges + animated live modulation ring around the knob!

(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const START_DEG = -135;
  const END_DEG = 135;
  const SWEEP_DEG = END_DEG - START_DEG; // 270 deg

  function polarToCartesian(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function describeArc(cx, cy, r, startAngle, endAngle) {
    if (Math.abs(endAngle - startAngle) < 0.1) return '';
    const s = polarToCartesian(cx, cy, r, endAngle);
    const e = polarToCartesian(cx, cy, r, startAngle);
    const largeArc = Math.abs(endAngle - startAngle) <= 180 ? '0' : '1';
    const sweep = endAngle >= startAngle ? '0' : '1';
    return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweep} ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
  }

  // Global Pigments Mod Assign Handler (set by ui.js)
  let modAssignDelegate = null;

  class PolyKnob {
    constructor(container, opts) {
      this.opts = Object.assign({
        min: 0,
        max: 1,
        step: 0.01,
        value: 0.5,
        bipolar: false,
        accent: '#38bdf8',
        size: 46,
        modTargetId: null,
        format: (v) => String(v)
      }, opts);
      this.defaultValue = this.opts.defaultValue !== undefined ? this.opts.defaultValue : this.opts.value;
      this.value = this.opts.value;
      this.modTargetId = this.opts.modTargetId || null;
      this.container = container;

      this._build();
      this._render();
      this._bindEvents();
    }

    static setModAssignDelegate(fn) {
      modAssignDelegate = fn;
    }

    _build() {
      const wrap = document.createElement('div');
      wrap.className = 'knob-unit';
      if (this.opts.id) wrap.dataset.knobId = this.opts.id;
      if (this.modTargetId) {
        wrap.dataset.modTarget = this.modTargetId;
        wrap.classList.add('mod-capable');
      }
      if (this.opts.help) wrap.setAttribute('data-help', this.opts.help);

      const sz = this.opts.size;
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 60 60');
      svg.setAttribute('width', String(sz));
      svg.setAttribute('height', String(sz));
      svg.classList.add('knob-svg');

      // Outer subtle assign target halo (lights up in Assign Mode or drag-over!)
      this.assignRingEl = document.createElementNS(SVG_NS, 'circle');
      this.assignRingEl.setAttribute('cx', '30');
      this.assignRingEl.setAttribute('cy', '30');
      this.assignRingEl.setAttribute('r', '28.5');
      this.assignRingEl.setAttribute('class', 'knob-assign-ring');
      svg.appendChild(this.assignRingEl);

      // Recessed dark well underneath the 3D knob cap
      const wellCircle = document.createElementNS(SVG_NS, 'circle');
      wellCircle.setAttribute('cx', '30');
      wellCircle.setAttribute('cy', '30');
      wellCircle.setAttribute('r', '19.5');
      wellCircle.setAttribute('class', 'knob-well');
      svg.appendChild(wellCircle);

      // Background arc track
      const track = document.createElementNS(SVG_NS, 'path');
      track.setAttribute('d', describeArc(30, 30, 23.8, START_DEG, END_DEG));
      track.setAttribute('class', 'knob-track');
      svg.appendChild(track);

      // Active base value glowing arc (glow scales dynamically with knob push!)
      this.arcEl = document.createElementNS(SVG_NS, 'path');
      this.arcEl.setAttribute('class', 'knob-arc');
      this.arcEl.style.stroke = this.opts.accent;
      svg.appendChild(this.arcEl);

      // Assigned static depth span arc (shown in Assign Mode for armed source!)
      this.depthArcEl = document.createElementNS(SVG_NS, 'path');
      this.depthArcEl.setAttribute('class', 'knob-depth-arc');
      svg.appendChild(this.depthArcEl);

      // Live animated modulation arc (moves at 60fps showing real-time summed value!)
      this.modArcEl = document.createElementNS(SVG_NS, 'path');
      this.modArcEl.setAttribute('class', 'knob-mod-arc');
      svg.appendChild(this.modArcEl);

      // Machined 3D beveled outer bezel rim
      const bevelCircle = document.createElementNS(SVG_NS, 'circle');
      bevelCircle.setAttribute('cx', '30');
      bevelCircle.setAttribute('cy', '30');
      bevelCircle.setAttribute('r', '17.6');
      bevelCircle.setAttribute('class', 'knob-bevel');
      bevelCircle.setAttribute('filter', 'url(#polyKnobShadow)');
      svg.appendChild(bevelCircle);

      // 3D Satin Matte-Anodized Metallic Dome Cap
      const bgCircle = document.createElementNS(SVG_NS, 'circle');
      bgCircle.setAttribute('cx', '30');
      bgCircle.setAttribute('cy', '30');
      bgCircle.setAttribute('r', '16.0');
      bgCircle.setAttribute('class', 'knob-cap');
      svg.appendChild(bgCircle);

      // Subtle push-responsive luminous inner aura ring on the dome!
      this.coreGlowEl = document.createElementNS(SVG_NS, 'circle');
      this.coreGlowEl.setAttribute('cx', '30');
      this.coreGlowEl.setAttribute('cy', '30');
      this.coreGlowEl.setAttribute('r', '14.2');
      this.coreGlowEl.setAttribute('class', 'knob-core-glow');
      this.coreGlowEl.style.stroke = this.opts.accent;
      svg.appendChild(this.coreGlowEl);

      // Pointer indicator line inside cap
      this.ptrEl = document.createElementNS(SVG_NS, 'line');
      this.ptrEl.setAttribute('x1', '30');
      this.ptrEl.setAttribute('y1', '30');
      this.ptrEl.setAttribute('x2', '30');
      this.ptrEl.setAttribute('y2', '16');
      this.ptrEl.setAttribute('class', 'knob-pointer');
      this.ptrEl.style.stroke = this.opts.accent;
      svg.appendChild(this.ptrEl);

      // Glowing indicator jewel dot right at the pointer tip
      this.tipDotEl = document.createElementNS(SVG_NS, 'circle');
      this.tipDotEl.setAttribute('r', '1.8');
      this.tipDotEl.setAttribute('class', 'knob-tip-dot');
      this.tipDotEl.style.fill = '#ffffff';
      svg.appendChild(this.tipDotEl);

      const lbl = document.createElement('div');
      lbl.className = 'knob-label';
      lbl.textContent = this.opts.label;

      this.valEl = document.createElement('div');
      this.valEl.className = 'knob-val';
      this.valEl.style.color = this.opts.accent;

      // Tiny multi-source Pigments color dots directly below value!
      this.dotsEl = document.createElement('div');
      this.dotsEl.className = 'knob-mod-dots';

      wrap.appendChild(svg);
      wrap.appendChild(lbl);
      wrap.appendChild(this.valEl);
      wrap.appendChild(this.dotsEl);

      this.el = wrap;
      this.svg = svg;
      this.container.appendChild(wrap);
    }

    _norm(v) {
      return (v - this.opts.min) / Math.max(1e-9, this.opts.max - this.opts.min);
    }

    _quantize(v) {
      const clamped = Math.max(this.opts.min, Math.min(this.opts.max, v));
      if (!this.opts.step) return clamped;
      const stepped = Math.round((clamped - this.opts.min) / this.opts.step) * this.opts.step + this.opts.min;
      return Math.max(this.opts.min, Math.min(this.opts.max, parseFloat(stepped.toFixed(6))));
    }

    setValue(v, fireCallbacks) {
      const next = this._quantize(v);
      const changed = next !== this.value;
      this.value = next;
      this._render();
      if (fireCallbacks && changed) {
        if (this.opts.onInput) this.opts.onInput(this.value);
        if (this.opts.onChange) this.opts.onChange(this.value);
      }
    }

    /**
     * Renders live animated modulation arc from base value -> instantaneous modulated value.
     */
    setModDisplay(modValue, accentColor) {
      if (!this.modArcEl) return;
      const baseNorm = Math.max(0, Math.min(1, this._norm(this.value)));
      const modNorm = Math.max(0, Math.min(1, this._norm(modValue)));
      if (Math.abs(modNorm - baseNorm) < 0.004) {
        this.modArcEl.setAttribute('d', '');
        return;
      }
      const deg0 = START_DEG + baseNorm * SWEEP_DEG;
      const deg1 = START_DEG + modNorm * SWEEP_DEG;
      const dStr = deg1 >= deg0
        ? describeArc(30, 30, 27.2, deg0, deg1)
        : describeArc(30, 30, 27.2, deg1, deg0);
      this.modArcEl.setAttribute('d', dStr);
      if (accentColor) {
        this.modArcEl.style.stroke = accentColor;
        this.modArcEl.style.filter = `drop-shadow(0 0 4px ${accentColor})`;
      }
    }

    clearModDisplay() {
      if (this.modArcEl) this.modArcEl.setAttribute('d', '');
    }

    /**
     * Updates the knob's Pigments Assign Mode depth arc & multi-source color dots.
     */
    setModMeta(routes, armedSrcId, armedColor) {
      if (this.dotsEl) {
        this.dotsEl.innerHTML = '';
        for (const r of routes) {
          const dot = document.createElement('span');
          dot.className = 'knob-mod-dot';
          dot.style.background = r.color;
          dot.style.boxShadow = `0 0 5px ${r.color}`;
          dot.title = `${r.srcName}: ${r.depth >= 0 ? '+' : ''}${Math.round(r.depth * 100)}%`;
          this.dotsEl.appendChild(dot);
        }
      }
      if (!this.depthArcEl) return;
      if (armedSrcId) {
        this.el.classList.add('assign-target');
        this.assignRingEl.style.stroke = armedColor || '#c084fc';
        const match = routes.find(r => r.src === armedSrcId);
        if (match && Math.abs(match.depth) >= 0.005) {
          const baseNorm = Math.max(0, Math.min(1, this._norm(this.value)));
          const endNorm = Math.max(0, Math.min(1, baseNorm + match.depth * 0.65));
          const deg0 = START_DEG + baseNorm * SWEEP_DEG;
          const deg1 = START_DEG + endNorm * SWEEP_DEG;
          this.depthArcEl.setAttribute('d', deg1 >= deg0
            ? describeArc(30, 30, 27.2, deg0, deg1)
            : describeArc(30, 30, 27.2, deg1, deg0));
          this.depthArcEl.style.stroke = armedColor || '#c084fc';
          this.valEl.textContent = `${match.depth >= 0 ? '+' : ''}${Math.round(match.depth * 100)}%`;
          this.valEl.style.color = armedColor || '#c084fc';
        } else {
          this.depthArcEl.setAttribute('d', '');
          this.valEl.textContent = this.opts.format(this.value);
          this.valEl.style.color = this.opts.accent;
        }
      } else {
        this.el.classList.remove('assign-target');
        this.depthArcEl.setAttribute('d', '');
        this.valEl.textContent = this.opts.format(this.value);
        this.valEl.style.color = this.opts.accent;
      }
    }

    _render() {
      const n = Math.max(0, Math.min(1, this._norm(this.value)));
      const deg = START_DEG + n * SWEEP_DEG;
      // Push-responsive glow intensity: 0 at rest -> 1 at full push (or full +/- deflection on bipolar knobs!)
      const push = this.opts.bipolar ? Math.abs(n * 2 - 1) : n;

      if (this.opts.bipolar) {
        const mid = 0;
        const dStr = deg >= mid
          ? describeArc(30, 30, 23.8, mid, deg)
          : describeArc(30, 30, 23.8, deg, mid);
        this.arcEl.setAttribute('d', dStr);
      } else {
        this.arcEl.setAttribute('d', describeArc(30, 30, 23.8, START_DEG, deg));
      }

      // Dynamic luminous glow scaling cleanly as the knob is pushed higher!
      const glowR = (2.0 + push * 9.5).toFixed(1);
      const glowR2 = (0.8 + push * 4.5).toFixed(1);
      this.arcEl.style.strokeWidth = (3.3 + push * 1.15).toFixed(2);
      this.arcEl.style.filter = push > 0.04
        ? `drop-shadow(0 0 ${glowR2}px #ffffff) drop-shadow(0 0 ${glowR}px ${this.opts.accent})`
        : `drop-shadow(0 0 1.5px ${this.opts.accent})`;

      if (this.coreGlowEl) {
        this.coreGlowEl.style.opacity = (0.06 + push * 0.48).toFixed(2);
        this.coreGlowEl.style.filter = push > 0.15 ? `drop-shadow(0 0 ${(2 + push * 6).toFixed(1)}px ${this.opts.accent})` : 'none';
      }

      const tip = polarToCartesian(30, 30, 13.6, deg);
      const base = polarToCartesian(30, 30, 4.8, deg);
      this.ptrEl.setAttribute('x1', base.x.toFixed(2));
      this.ptrEl.setAttribute('y1', base.y.toFixed(2));
      this.ptrEl.setAttribute('x2', tip.x.toFixed(2));
      this.ptrEl.setAttribute('y2', tip.y.toFixed(2));
      this.ptrEl.style.filter = `drop-shadow(0 0 ${(1.5 + push * 5.5).toFixed(1)}px ${this.opts.accent})`;

      if (this.tipDotEl) {
        this.tipDotEl.setAttribute('cx', tip.x.toFixed(2));
        this.tipDotEl.setAttribute('cy', tip.y.toFixed(2));
        this.tipDotEl.setAttribute('r', (1.35 + push * 0.85).toFixed(2));
        this.tipDotEl.style.opacity = (0.45 + push * 0.55).toFixed(2);
      }

      this.valEl.textContent = this.opts.format(this.value);
      this.valEl.style.textShadow = push > 0.2 ? `0 0 ${(push * 10).toFixed(1)}px ${this.opts.accent}` : 'none';
    }

    _bindEvents() {
      let dragging = false;
      let assignDrag = false;
      let startY = 0;
      let startNorm = 0;
      let startDepth = 0;

      this.svg.addEventListener('pointerdown', (e) => {
        if (e.button === 2) return;
        if (e.button !== 0) return;

        // Pigments Assign Mode: dragging this knob dials bipolar mod depth for the armed source!
        if (this.modTargetId && modAssignDelegate && modAssignDelegate.isArmed()) {
          dragging = true;
          assignDrag = true;
          startY = e.clientY;
          startDepth = modAssignDelegate.getArmedDepth(this.modTargetId);
          this.el.classList.add('dragging');
          this.svg.setPointerCapture(e.pointerId);
          e.preventDefault();
          return;
        }

        dragging = true;
        assignDrag = false;
        startY = e.clientY;
        startNorm = this._norm(this.value);
        this.el.classList.add('dragging');
        this.svg.setPointerCapture(e.pointerId);
        e.preventDefault();
      });

      this.svg.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        if (assignDrag && this.modTargetId && modAssignDelegate) {
          const sens = e.shiftKey ? 320 : 120;
          const nextD = Math.max(-1, Math.min(1, startDepth + (startY - e.clientY) / sens));
          const snapped = Math.abs(nextD) < 0.025 ? 0 : parseFloat(nextD.toFixed(2));
          modAssignDelegate.setArmedDepth(this.modTargetId, snapped);
          return;
        }

        const sensitivity = e.shiftKey ? 480 : 140;
        const deltaNorm = (startY - e.clientY) / sensitivity;
        const nextNorm = Math.max(0, Math.min(1, startNorm + deltaNorm));
        const raw = this.opts.min + nextNorm * (this.opts.max - this.opts.min);
        const next = this._quantize(raw);
        if (next !== this.value) {
          this.value = next;
          this._render();
          if (this.opts.onInput) this.opts.onInput(this.value);
        }
      });

      const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        const wasAssign = assignDrag;
        assignDrag = false;
        this.el.classList.remove('dragging');
        if (!wasAssign && this.opts.onChange) this.opts.onChange(this.value);
      };
      this.svg.addEventListener('pointerup', endDrag);
      this.svg.addEventListener('pointercancel', endDrag);

      this.svg.addEventListener('contextmenu', (e) => {
        if (this.modTargetId && modAssignDelegate && modAssignDelegate.isArmed()) {
          e.preventDefault();
          modAssignDelegate.setArmedDepth(this.modTargetId, 0);
        }
      });

      this.svg.addEventListener('dblclick', (e) => {
        e.preventDefault();
        if (this.modTargetId && modAssignDelegate && modAssignDelegate.isArmed()) {
          modAssignDelegate.setArmedDepth(this.modTargetId, 0);
          return;
        }
        this.setValue(this.defaultValue, true);
      });

      this.svg.addEventListener('wheel', (e) => {
        e.preventDefault();
        const dir = -Math.sign(e.deltaY);
        if (this.modTargetId && modAssignDelegate && modAssignDelegate.isArmed()) {
          const cur = modAssignDelegate.getArmedDepth(this.modTargetId);
          const next = Math.max(-1, Math.min(1, parseFloat((cur + dir * 0.05).toFixed(2))));
          modAssignDelegate.setArmedDepth(this.modTargetId, Math.abs(next) < 0.02 ? 0 : next);
          return;
        }
        const step = this.opts.step || (this.opts.max - this.opts.min) / 50;
        const mult = e.shiftKey ? 1 : (step < 0.05 ? 2 : 1);
        this.setValue(this.value + dir * step * mult, true);
      }, { passive: false });

      // Drag-and-Drop directly from Pigments Mod Strip pills onto ANY knob!
      if (this.modTargetId) {
        this.el.addEventListener('dragover', (e) => {
          if (e.dataTransfer && e.dataTransfer.types.includes('text/x-poly-mod-src')) {
            e.preventDefault();
            this.el.classList.add('mod-drop-over');
          }
        });
        this.el.addEventListener('dragleave', () => {
          this.el.classList.remove('mod-drop-over');
        });
        this.el.addEventListener('drop', (e) => {
          this.el.classList.remove('mod-drop-over');
          const srcId = e.dataTransfer && e.dataTransfer.getData('text/x-poly-mod-src');
          if (srcId && modAssignDelegate) {
            e.preventDefault();
            e.stopPropagation();
            modAssignDelegate.onDropSource(srcId, this.modTargetId);
          }
        });
      }
    }
  }

  global.PolyKnob = PolyKnob;
})(window);
