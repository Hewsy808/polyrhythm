// Polyrhythm — Subtle Animated Greyscale Fine-Line Etching Backdrops for Bottom HUD Dock
// Renders delicate, lively, slightly quirky antique-engraving / woodcut-style monochrome animations
// transparently behind the frosted-glass dock panels, crossfading smoothly per active tab!

(function (global) {
  'use strict';

  class DockEtchingArt {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.activeTab = 'apparatus';
      this.prevTab = 'apparatus';
      this.fade = 1.0;
      this.time = 0;
      this.w = 900;
      this.h = 160;

      // 1. RINGS: Rotating etched rings that drift freely in X/Y, breathe in size, and fade in & out!
      this.rings = [
        { bx: 0.13, by: 0.50, rx: 62, ry: 22, rotSpd:  0.34, driftX: 46, driftY: 22, driftSpd: 0.42, fadeSpd: 0.36, ph: 0.0, ticks: 24 },
        { bx: 0.29, by: 0.46, rx: 44, ry: 30, rotSpd: -0.48, driftX: 54, driftY: 26, driftSpd: 0.35, fadeSpd: 0.44, ph: 1.4, ticks: 18 },
        { bx: 0.48, by: 0.52, rx: 84, ry: 28, rotSpd:  0.22, driftX: 60, driftY: 20, driftSpd: 0.28, fadeSpd: 0.30, ph: 2.6, ticks: 32 },
        { bx: 0.56, by: 0.44, rx: 48, ry: 18, rotSpd: -0.58, driftX: 52, driftY: 28, driftSpd: 0.46, fadeSpd: 0.40, ph: 3.9, ticks: 20 },
        { bx: 0.74, by: 0.54, rx: 60, ry: 25, rotSpd:  0.38, driftX: 50, driftY: 24, driftSpd: 0.33, fadeSpd: 0.35, ph: 5.0, ticks: 24 },
        { bx: 0.88, by: 0.46, rx: 40, ry: 20, rotSpd: -0.52, driftX: 44, driftY: 26, driftSpd: 0.41, fadeSpd: 0.47, ph: 6.1, ticks: 16 },
        { bx: 0.38, by: 0.60, rx: 32, ry: 14, rotSpd:  0.66, driftX: 64, driftY: 22, driftSpd: 0.50, fadeSpd: 0.52, ph: 2.1, ticks: 14 }
      ];

      // 2. CLOUDS: Quirky swirling woodblock / celestial cloud clusters (stippled puffs + curling wisps!)
      this.clouds = [
        { x: 0.06, y: 0.42, scale: 1.25, speed: 0.014, ph: 0.2, fadeSpd: 0.28, puffs: [[-26, 4, 18], [-8, -8, 24], [14, -4, 21], [30, 6, 15], [4, 10, 17]] },
        { x: 0.24, y: 0.68, scale: 0.68, speed: 0.022, ph: 1.7, fadeSpd: 0.36, puffs: [[-16, 4, 13], [0, -6, 18], [16, 4, 14]] },
        { x: 0.44, y: 0.35, scale: 1.38, speed: 0.011, ph: 3.1, fadeSpd: 0.24, puffs: [[-32, 6, 19], [-12, -10, 26], [10, -8, 25], [32, 4, 18], [0, 10, 20]] },
        { x: 0.64, y: 0.64, scale: 0.82, speed: 0.018, ph: 4.5, fadeSpd: 0.32, puffs: [[-20, 4, 15], [-2, -7, 20], [18, 3, 16]] },
        { x: 0.82, y: 0.38, scale: 1.12, speed: 0.013, ph: 5.4, fadeSpd: 0.27, puffs: [[-24, 5, 17], [-4, -8, 22], [16, -2, 19], [28, 7, 13]] },
        { x: 0.94, y: 0.72, scale: 0.58, speed: 0.025, ph: 1.0, fadeSpd: 0.41, puffs: [[-14, 3, 12], [2, -5, 16], [14, 4, 11]] },
        { x: 0.35, y: 0.74, scale: 0.54, speed: 0.020, ph: 2.6, fadeSpd: 0.38, puffs: [[-12, 3, 11], [2, -4, 15], [13, 3, 11]] }
      ];

      // 3. NODE: Diverse etched geometric shapes pulsing in & out while gliding across the field!
      this.geoShapes = [
        { x: 0.08, y: 0.36, r: 28, kind: 'tri',     vx:  0.016, vy:  0.010, rotSpd:  0.42, pulseSpd: 0.85, ph: 0.3 },
        { x: 0.22, y: 0.66, r: 34, kind: 'hex',     vx:  0.012, vy: -0.008, rotSpd: -0.28, pulseSpd: 0.62, ph: 1.6 },
        { x: 0.38, y: 0.40, r: 24, kind: 'diamond', vx: -0.014, vy:  0.012, rotSpd:  0.55, pulseSpd: 0.95, ph: 2.9 },
        { x: 0.54, y: 0.58, r: 38, kind: 'star',    vx:  0.011, vy: -0.011, rotSpd: -0.22, pulseSpd: 0.70, ph: 4.1 },
        { x: 0.70, y: 0.36, r: 30, kind: 'square',  vx: -0.015, vy:  0.009, rotSpd:  0.36, pulseSpd: 0.78, ph: 5.2 },
        { x: 0.84, y: 0.62, r: 26, kind: 'pent',    vx:  0.013, vy: -0.012, rotSpd: -0.45, pulseSpd: 0.88, ph: 0.9 },
        { x: 0.94, y: 0.44, r: 22, kind: 'circle',  vx: -0.017, vy:  0.008, rotSpd:  0.50, pulseSpd: 1.05, ph: 3.4 },
        { x: 0.46, y: 0.72, r: 20, kind: 'tri',     vx:  0.019, vy: -0.007, rotSpd: -0.60, pulseSpd: 0.92, ph: 2.1 }
      ];

      // 4. REVERB: Gliding acoustic ripple emitters fading in & out across the cathedral space!
      this.reverbFoci = [
        { bx: 0.18, by: 0.50, dx: 0.10, dy: 0.22, spdX: 0.24, spdY: 0.31, fadeSpd: 0.33, ph: 0.0 },
        { bx: 0.42, by: 0.54, dx: 0.12, dy: 0.20, spdX: 0.19, spdY: 0.27, fadeSpd: 0.29, ph: 1.8 },
        { bx: 0.65, by: 0.48, dx: 0.11, dy: 0.24, spdX: 0.22, spdY: 0.25, fadeSpd: 0.36, ph: 3.5 },
        { bx: 0.84, by: 0.56, dx: 0.09, dy: 0.18, spdX: 0.28, spdY: 0.33, fadeSpd: 0.41, ph: 5.1 }
      ];

      // 5. DELAY: Delayed exploding particle bursts that echo sideways & pitter out into fine sparks!
      this.delayBursts = [];
      this.delaySpawnTimer = 0.2;

      // 6. MIDI: Engraved musical staff notes + mini orbs
      this.notes = Array.from({ length: 14 }, (_, i) => ({
        x: (i + 0.5) / 14,
        lane: (i * 3) % 5,
        speed: 0.009 + (i % 3) * 0.003,
        phase: i * 0.9,
        hollow: i % 3 === 0,
        isOrb: i % 4 === 1
      }));
    }

    setTab(tabName) {
      if (tabName === this.activeTab) return;
      this.prevTab = this.activeTab;
      this.activeTab = tabName;
      this.fade = 0.0;
    }

    resize() {
      if (!this.canvas || !this.ctx) return;
      const rect = this.canvas.parentElement
        ? this.canvas.parentElement.getBoundingClientRect()
        : { width: 900, height: 160 };
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.w = Math.max(100, rect.width);
      this.h = Math.max(60, rect.height);
      const cw = Math.floor(this.w * dpr);
      const ch = Math.floor(this.h * dpr);
      if (this.canvas.width !== cw || this.canvas.height !== ch) {
        this.canvas.width = cw;
        this.canvas.height = ch;
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    render(dt) {
      if (!this.ctx) return;
      this.time += dt;
      if (this.fade < 1.0) {
        this.fade = Math.min(1.0, this.fade + dt * 3.2);
      }

      // Advance Delay particle bursts whenever Delay tab is visible or fading
      if (this.activeTab === 'delay' || (this.fade < 1 && this.prevTab === 'delay')) {
        this._stepDelayParticles(dt);
      }

      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.w, this.h);

      // Subtle antique copperplate horizontal grain across the dock
      ctx.save();
      ctx.strokeStyle = 'rgba(220, 228, 240, 0.024)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let y = 6; y < this.h; y += 6) {
        ctx.moveTo(0, y);
        ctx.lineTo(this.w, y);
      }
      ctx.stroke();
      ctx.restore();

      if (this.fade < 0.99 && this.prevTab !== this.activeTab) {
        this._drawScene(this.prevTab, 1.0 - this.fade);
      }
      this._drawScene(this.activeTab, this.fade);
    }

    _drawScene(tab, alphaMul) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alphaMul));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      switch (tab) {
        case 'rings':     this._drawRingsEtching(ctx); break;
        case 'clouds':    this._drawCloudsEtching(ctx); break;
        case 'reverb':    this._drawReverbEtching(ctx); break;
        case 'delay':     this._drawDelayEtching(ctx); break;
        case 'node':      this._drawNodeEtching(ctx); break;
        case 'midi':      this._drawMidiEtching(ctx); break;
        case 'mod':       this._drawModEtching(ctx); break;
        case 'apparatus':
        default:          this._drawApparatusEtching(ctx); break;
      }
      ctx.restore();
    }

    // 1. APPARATUS: Central section radiating & pulsing downward top-to-bottom + two outer wheels growing/shrinking & drifting!
    _drawApparatusEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const cx = w * 0.5;
      const pivY = -h * 0.18;

      // Central top-to-bottom radiating ripple arcs (pulsing continuously outward!)
      const rippleCount = 9;
      const maxRad = h * 1.45;
      for (let i = 0; i < rippleCount; i++) {
        const p = (t * 0.22 + i / rippleCount) % 1;
        const rad = h * 0.20 + p * maxRad;
        const env = Math.sin(p * Math.PI); // Smoothly fades in at top, strongest across middle, melts at bottom
        const pulse = 0.72 + 0.28 * Math.sin(t * 2.4 - i * 0.7);
        const alpha = env * pulse * 0.18;
        ctx.strokeStyle = `rgba(222, 232, 246, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.8 + env * 0.75;
        ctx.beginPath();
        ctx.arc(cx, pivY, rad, Math.PI * 0.24, Math.PI * 0.76);
        ctx.stroke();

        // Fine etched tick beads riding along alternating ripples
        if (i % 2 === 0 && env > 0.2) {
          ctx.fillStyle = `rgba(232, 240, 250, ${(alpha * 1.15).toFixed(3)})`;
          for (let k = -2; k <= 2; k++) {
            const a = Math.PI * 0.5 + k * 0.16 + Math.sin(t * 0.8 + i) * 0.04;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(a) * rad, pivY + Math.sin(a) * rad, 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Two outside spinning celestial wheels growing/shrinking AND drifting gently in space!
      const wheels = [
        { bx: w * 0.12, by: h * 0.52, spd:  0.34, ph: 0.0 },
        { bx: w * 0.88, by: h * 0.52, spd: -0.38, ph: 2.3 }
      ];
      for (const wh of wheels) {
        const mx = wh.bx + Math.sin(t * 0.42 + wh.ph) * 26;
        const my = wh.by + Math.cos(t * 0.55 + wh.ph) * 16;
        const scalePulse = 0.70 + 0.36 * (0.5 + 0.5 * Math.sin(t * 0.78 + wh.ph));
        const rOuter = 48 * scalePulse;

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(t * wh.spd);

        ctx.strokeStyle = 'rgba(220, 230, 244, 0.16)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(220, 230, 244, 0.10)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.arc(0, 0, rOuter * 0.62, 0, Math.PI * 2);
        ctx.stroke();

        // Rotating engraved compass ticks & spokes
        ctx.beginPath();
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const r0 = k % 4 === 0 ? rOuter * 0.24 : rOuter * 0.76;
          ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
          ctx.lineTo(Math.cos(a) * rOuter * 1.08, Math.sin(a) * rOuter * 1.08);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. SOUND / NODE: Diverse etched geometric shapes pulsing in & out and gliding across the field!
    _drawNodeEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;

      for (const sh of this.geoShapes) {
        // Wrap seamlessly across field with gentle wandering wave
        const nx = (((sh.x + t * sh.vx) % 1.16) + 1.16) % 1.16 - 0.08;
        const ny = (((sh.y + t * sh.vy) % 1.20) + 1.20) % 1.20 - 0.10;
        const x = nx * w;
        const y = ny * h + Math.sin(t * 0.9 + sh.ph) * 8;

        const pulse = 0.5 + 0.5 * Math.sin(t * sh.pulseSpd + sh.ph); // 0..1 smooth breath
        const rad = sh.r * (0.62 + pulse * 0.56);
        const alpha = 0.06 + pulse * 0.15;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * sh.rotSpd + sh.ph);
        ctx.strokeStyle = `rgba(222, 232, 246, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.95;

        if (sh.kind === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, rad * 0.62, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (sh.kind === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(0, -rad * 1.25);
          ctx.lineTo(rad * 0.85, 0);
          ctx.lineTo(0, rad * 1.25);
          ctx.lineTo(-rad * 0.85, 0);
          ctx.closePath();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, -rad * 1.25); ctx.lineTo(0, rad * 1.25);
          ctx.moveTo(-rad * 0.85, 0); ctx.lineTo(rad * 0.85, 0);
          ctx.stroke();
        } else if (sh.kind === 'star') {
          const pts = 5;
          ctx.beginPath();
          for (let k = 0; k <= pts * 2; k++) {
            const a = (k / (pts * 2)) * Math.PI * 2;
            const rCur = k % 2 === 0 ? rad : rad * 0.44;
            if (k === 0) ctx.moveTo(Math.cos(a) * rCur, Math.sin(a) * rCur);
            else ctx.lineTo(Math.cos(a) * rCur, Math.sin(a) * rCur);
          }
          ctx.stroke();
        } else {
          const sides = sh.kind === 'tri' ? 3 : (sh.kind === 'square' ? 4 : (sh.kind === 'pent' ? 5 : 6));
          ctx.beginPath();
          for (let k = 0; k <= sides; k++) {
            const a = (k / sides) * Math.PI * 2;
            if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.stroke();
          // Quirky inner inscribed echo polygon
          ctx.strokeStyle = `rgba(222, 232, 246, ${(alpha * 0.55).toFixed(3)})`;
          ctx.beginPath();
          for (let k = 0; k <= sides; k++) {
            const a = (k / sides) * Math.PI * 2 + Math.PI / sides;
            if (k === 0) ctx.moveTo(Math.cos(a) * rad * 0.56, Math.sin(a) * rad * 0.56);
            else ctx.lineTo(Math.cos(a) * rad * 0.56, Math.sin(a) * rad * 0.56);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 3. MIDI / ORBS: Waving gossamer staff + drifting engraved notes & mini orbs
    _drawMidiEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const topY = h * 0.26;
      const gap = 14;

      ctx.strokeStyle = 'rgba(218, 226, 238, 0.11)';
      ctx.lineWidth = 0.8;
      for (let line = 0; line < 5; line++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 32) {
          const y = topY + line * gap + Math.sin(x * 0.008 + t * 0.7 + line * 0.3) * 4.0;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      for (const n of this.notes) {
        const nx = ((n.x + t * n.speed) % 1.06 - 0.03) * w;
        const ny = topY + n.lane * gap + Math.sin(nx * 0.008 + t * 0.7 + n.lane * 0.3) * 4.0;
        const pulse = 0.65 + 0.35 * Math.sin(t * 1.4 + n.phase);
        ctx.save();
        ctx.translate(nx, ny);
        ctx.strokeStyle = `rgba(226, 235, 248, ${(0.18 * pulse).toFixed(3)})`;
        ctx.fillStyle = `rgba(226, 235, 248, ${(0.14 * pulse).toFixed(3)})`;
        ctx.lineWidth = 0.95;
        if (n.isOrb) {
          // Mini glowing etched orb with tiny halo ring!
          ctx.beginPath();
          ctx.arc(0, 0, 4.2 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, 8.5 * pulse, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.ellipse(0, 0, 5.5, 4.0, -0.35, 0, Math.PI * 2);
          if (n.hollow) ctx.stroke();
          else { ctx.fill(); ctx.stroke(); }
          ctx.beginPath();
          ctx.moveTo(5, 0);
          ctx.lineTo(5, -20);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 4. MOD TAB: Bold, gleaming silver-ink Victorian Harmonograph / Lissajous curves clearly visible through the glass panes!
    _drawModEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const cy = h * 0.52;

      // 4 rich sweeping harmonic ribbons clearly visible behind & through the frosted Mod boxes
      for (let layer = 0; layer < 4; layer++) {
        const freq = 0.010 + layer * 0.0045;
        const amp = 26 + layer * 13;
        const alpha = 0.24 - layer * 0.032;
        ctx.strokeStyle = `rgba(232, 238, 250, ${alpha.toFixed(3)})`;
        ctx.lineWidth = layer === 0 ? 1.45 : 1.05;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 5) {
          const env = Math.cos(x * 0.0038 - t * (0.28 + layer * 0.08) + layer * 1.1);
          const y = cy + Math.sin(x * freq + t * (0.72 + layer * 0.24)) * amp * env;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Drifting etched Lissajous harmonograph loops weaving left-to-right across the panel!
      for (let k = 0; k < 2; k++) {
        const lx = w * (0.25 + k * 0.5) + Math.sin(t * 0.35 + k * 2.1) * (w * 0.14);
        const ly = h * 0.52 + Math.cos(t * 0.42 + k) * 14;
        ctx.strokeStyle = 'rgba(235, 242, 252, 0.20)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        for (let s = 0; s <= 72; s++) {
          const a = (s / 72) * Math.PI * 2;
          const px = lx + Math.sin(a * 2 + t * 0.5) * 66;
          const py = ly + Math.sin(a * 3 + t * 0.38 + k) * 34;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }

    // 5. RINGS TAB: Engraved rings rotating at different speeds, gliding smoothly around space & fading in and out!
    _drawRingsEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;

      for (const r of this.rings) {
        const fade = 0.5 - 0.5 * Math.cos(t * r.fadeSpd + r.ph); // Smooth fade in & out!
        if (fade < 0.04) continue;

        // Lively Lissajous-like drifting movement around the dock space
        const cx = r.bx * w + Math.sin(t * r.driftSpd + r.ph) * r.driftX;
        const cy = r.by * h + Math.cos(t * r.driftSpd * 1.35 + r.ph * 1.4) * r.driftY;
        const breathe = 0.84 + 0.28 * Math.sin(t * 0.55 + r.ph);
        const rx = r.rx * breathe;
        const ry = r.ry * breathe;
        const tilt = Math.sin(t * r.rotSpd * 0.72 + r.ph) * 0.65 + (r.ph * 0.3);
        const spin = t * r.rotSpd;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);
        ctx.globalAlpha *= (0.14 + fade * 0.86);

        // Outer fine-line double-engraved ring
        ctx.strokeStyle = 'rgba(224, 232, 245, 0.19)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(220, 228, 242, 0.10)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.86, ry * 0.86, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Rotating engraved hatching cross-ticks
        ctx.strokeStyle = 'rgba(230, 238, 248, 0.16)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let k = 0; k < r.ticks; k++) {
          const a = spin + (k / r.ticks) * Math.PI * 2;
          const c = Math.cos(a), s = Math.sin(a);
          const inner = (k % 3 === 0) ? 0.78 : 0.89;
          ctx.moveTo(c * rx * inner, s * ry * inner);
          ctx.lineTo(c * rx * 1.06, s * ry * 1.06);
        }
        ctx.stroke();

        // Orbiting tiny engraving bead
        const bx = Math.cos(spin * 1.8) * rx;
        const by = Math.sin(spin * 1.8) * ry;
        ctx.fillStyle = 'rgba(240, 245, 255, 0.28)';
        ctx.beginPath();
        ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    // 6. CLOUDS TAB: Dreamy woodblock / astronomical-plate swirling cloud puffs + stipple mist fading in & out!
    _drawCloudsEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;

      for (const cl of this.clouds) {
        const xNorm = ((cl.x + t * cl.speed) % 1.24) - 0.12;
        const fade = 0.5 - 0.5 * Math.cos(t * cl.fadeSpd + cl.ph);
        if (fade < 0.04) continue;

        const cx = xNorm * w;
        const cy = cl.y * h + Math.sin(t * 0.55 + cl.ph) * 8.0;
        const sc = cl.scale * (0.90 + 0.16 * Math.sin(t * 0.4 + cl.ph));

        ctx.save();
        ctx.translate(cx, cy);
        ctx.globalAlpha *= (0.12 + fade * 0.88);

        // Layered airy etched cumulus puffs (overlapping soft stippled circles + delicate interior curls!)
        for (let i = 0; i < cl.puffs.length; i++) {
          const [px, py, pr] = cl.puffs[i];
          const rx = px * sc;
          const ry = py * sc;
          const rad = pr * sc;

          // Whisper-soft greyscale cloud body wash
          const grad = ctx.createRadialGradient(rx, ry - rad * 0.2, 1, rx, ry, rad * 1.15);
          grad.addColorStop(0, 'rgba(224, 232, 246, 0.075)');
          grad.addColorStop(0.7, 'rgba(216, 226, 242, 0.03)');
          grad.addColorStop(1, 'rgba(216, 226, 242, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(rx, ry, rad * 1.15, 0, Math.PI * 2);
          ctx.fill();

          // Quirky broken fine-line ink arc on the upper crown (gives authentic airy cloud-sketch feel!)
          ctx.strokeStyle = 'rgba(228, 236, 248, 0.16)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(rx, ry, rad, Math.PI * 1.08, Math.PI * 1.92);
          ctx.stroke();

          // Delicate woodblock inner curl spiral on hero puffs
          if (i === 1 || i === 2) {
            ctx.strokeStyle = 'rgba(220, 230, 244, 0.11)';
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.arc(rx + rad * 0.1, ry + rad * 0.05, rad * 0.45, Math.PI * 0.2, Math.PI * 1.55);
            ctx.stroke();
          }
        }

        // Quirky horizontal etched mist streaks & floating wind-swirl trailing beneath the cloud
        ctx.strokeStyle = 'rgba(220, 230, 244, 0.13)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-36 * sc, 15 * sc);
        ctx.quadraticCurveTo(0, 19 * sc, 34 * sc, 14 * sc);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(220, 230, 244, 0.10)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-46 * sc, 9 * sc);
        ctx.bezierCurveTo(-58 * sc, 9 * sc, -58 * sc, -4 * sc, -48 * sc, -2 * sc);
        ctx.stroke();

        ctx.restore();
      }
    }

    // 7. REVERB TAB: Soft breathing arches + gliding acoustic pulse emitters fading in & out!
    _drawReverbEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const arches = 5;
      const spacing = w / arches;

      const archBreath = 0.07 + 0.04 * Math.sin(t * 0.45);
      ctx.strokeStyle = `rgba(215, 224, 238, ${archBreath.toFixed(3)})`;
      ctx.lineWidth = 0.8;
      for (let i = 0; i <= arches; i++) {
        const ax = i * spacing + Math.sin(t * 0.22 + i) * 6;
        ctx.beginPath();
        ctx.moveTo(ax, h);
        ctx.lineTo(ax, h * 0.38);
        ctx.quadraticCurveTo(ax + spacing * 0.5, -h * 0.06, ax + spacing, h * 0.38);
        ctx.stroke();
      }

      // 4 gliding pulsing acoustic reflection centers smoothly fading in & out as they drift!
      for (const f of this.reverbFoci) {
        const fade = 0.5 - 0.5 * Math.cos(t * f.fadeSpd + f.ph);
        if (fade < 0.05) continue;
        const fx = (f.bx + Math.sin(t * f.spdX + f.ph) * f.dx) * w;
        const fy = (f.by + Math.cos(t * f.spdY + f.ph * 1.3) * f.dy) * h;

        for (let k = 0; k < 5; k++) {
          const p = (t * 0.26 + k / 5 + f.ph * 0.1) % 1;
          const rad = 10 + p * 135;
          const a = Math.sin(p * Math.PI) * fade * 0.18;
          ctx.strokeStyle = `rgba(226, 234, 248, ${a.toFixed(3)})`;
          ctx.lineWidth = 0.85 + (1 - p) * 0.55;
          ctx.setLineDash(k % 2 === 0 ? [4, 4] : []);
          ctx.beginPath();
          ctx.arc(fx, fy, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }

    // 8. DELAY TAB: Etched particles exploding in bursts & echo-repeating sideways as they pitter out!
    _stepDelayParticles(dt) {
      this.delaySpawnTimer -= dt;
      if (this.delaySpawnTimer <= 0 && this.delayBursts.length < 22) {
        this.delaySpawnTimer = 1.15 + Math.random() * 0.65;
        const startX = 0.12 + Math.random() * 0.28;
        const baseY = 0.26 + Math.random() * 0.48;
        const dir = Math.random() < 0.5 ? 1 : -1;
        const originX = dir > 0 ? startX : (1.0 - startX);

        // Spawn 1 primary explosion + 4 delayed smaller echo bursts shifting across the dock & pittering out!
        for (let tap = 0; tap < 5; tap++) {
          const decay = Math.pow(0.68, tap);
          const count = Math.max(4, Math.round(14 * decay));
          const sparks = [];
          for (let k = 0; k < count; k++) {
            const ang = (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
            const spd = (26 + Math.random() * 52) * decay;
            sparks.push({
              ang,
              spd,
              size: (1.2 + Math.random() * 1.4) * (0.65 + 0.35 * decay),
              rayLen: (5 + Math.random() * 9) * decay
            });
          }
          this.delayBursts.push({
            xNorm: originX + dir * tap * 0.145,
            yNorm: baseY + Math.sin(tap * 1.4) * 0.10,
            delay: tap * 0.34,
            age: 0,
            maxAge: 0.95 + decay * 0.65,
            decay,
            sparks
          });
        }
      }

      for (let i = this.delayBursts.length - 1; i >= 0; i--) {
        const b = this.delayBursts[i];
        if (b.delay > 0) {
          b.delay -= dt;
        } else {
          b.age += dt;
          if (b.age >= b.maxAge) this.delayBursts.splice(i, 1);
        }
      }
    }

    _drawDelayEtching(ctx) {
      const w = this.w, h = this.h;

      for (const b of this.delayBursts) {
        if (b.delay > 0) continue;
        const p = Math.min(1, b.age / b.maxAge);
        const ease = 1 - Math.pow(1 - p, 2.4);
        const fade = Math.pow(1 - p, 1.5) * b.decay;
        if (fade < 0.015) continue;

        const cx = b.xNorm * w;
        const cy = b.yNorm * h;

        // Delicate engraved expanding shock-ring
        ctx.strokeStyle = `rgba(226, 235, 248, ${(fade * 0.18).toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, 4 + ease * 36 * b.decay, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Exploding etched particle rays & pittering-out specks
        for (const sp of b.sparks) {
          const dist = ease * sp.spd;
          const px = cx + Math.cos(sp.ang) * dist;
          const py = cy + Math.sin(sp.ang) * dist + p * p * 12; // subtle gravity pitter-out!
          const tx = cx + Math.cos(sp.ang) * Math.max(0, dist - sp.rayLen * (1 - p));
          const ty = cy + Math.sin(sp.ang) * Math.max(0, dist - sp.rayLen * (1 - p)) + p * p * 9;

          ctx.strokeStyle = `rgba(224, 234, 248, ${(fade * 0.22).toFixed(3)})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(px, py);
          ctx.stroke();

          ctx.fillStyle = `rgba(238, 244, 255, ${(fade * 0.28).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, sp.size * (1 - p * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  global.PolyDockArt = DockEtchingArt;
})(window);
