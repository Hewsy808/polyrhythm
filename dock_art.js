// Polyrhythm — Subtle Animated Greyscale Fine-Line Etching Backdrops for Bottom HUD Dock
// Renders delicate, lively, mathematically inspired antique-engraving monochrome animations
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
      this.delayStyle = 'trails'; // 'trails' (Style A: Ghost Echo Orbs) | 'corridor' (Style B: Bouncing Wave Corridor)

      // 1. RINGS: 10 rotating etched double-rings drifting smoothly & fading in/out
      this.rings = [
        { bx: 0.09, by: 0.48, rx: 58, ry: 21, rotSpd:  0.34, driftX: 42, driftY: 22, driftSpd: 0.42, fadeSpd: 0.36, ph: 0.0, ticks: 24 },
        { bx: 0.21, by: 0.56, rx: 38, ry: 24, rotSpd: -0.52, driftX: 48, driftY: 24, driftSpd: 0.38, fadeSpd: 0.48, ph: 0.8, ticks: 16 },
        { bx: 0.31, by: 0.44, rx: 52, ry: 30, rotSpd: -0.44, driftX: 54, driftY: 24, driftSpd: 0.35, fadeSpd: 0.42, ph: 1.6, ticks: 20 },
        { bx: 0.45, by: 0.52, rx: 84, ry: 28, rotSpd:  0.22, driftX: 60, driftY: 20, driftSpd: 0.28, fadeSpd: 0.30, ph: 2.5, ticks: 32 },
        { bx: 0.54, by: 0.42, rx: 48, ry: 18, rotSpd: -0.58, driftX: 52, driftY: 28, driftSpd: 0.46, fadeSpd: 0.40, ph: 3.4, ticks: 20 },
        { bx: 0.64, by: 0.60, rx: 36, ry: 16, rotSpd:  0.62, driftX: 56, driftY: 22, driftSpd: 0.48, fadeSpd: 0.50, ph: 4.2, ticks: 16 },
        { bx: 0.74, by: 0.50, rx: 64, ry: 25, rotSpd:  0.36, driftX: 50, driftY: 24, driftSpd: 0.33, fadeSpd: 0.35, ph: 5.0, ticks: 24 },
        { bx: 0.84, by: 0.44, rx: 42, ry: 20, rotSpd: -0.50, driftX: 44, driftY: 26, driftSpd: 0.41, fadeSpd: 0.45, ph: 5.8, ticks: 18 },
        { bx: 0.93, by: 0.56, rx: 46, ry: 19, rotSpd:  0.40, driftX: 38, driftY: 22, driftSpd: 0.37, fadeSpd: 0.39, ph: 6.5, ticks: 18 },
        { bx: 0.38, by: 0.62, rx: 32, ry: 14, rotSpd:  0.66, driftX: 64, driftY: 22, driftSpd: 0.50, fadeSpd: 0.52, ph: 2.1, ticks: 14 }
      ];

      // 2. CLOUDS: 16 dreamy woodblock cumulus formations blooming smoothly in & out across the whole dock!
      const puffTemplates = [
        [[-26, 4, 18], [-8, -8, 24], [14, -4, 21], [30, 6, 15], [4, 10, 17]],
        [[-16, 4, 13], [0, -6, 18], [16, 4, 14]],
        [[-32, 6, 19], [-12, -10, 26], [10, -8, 25], [32, 4, 18], [0, 10, 20]],
        [[-20, 4, 15], [-2, -7, 20], [18, 3, 16]],
        [[-24, 5, 17], [-4, -8, 22], [16, -2, 19], [28, 7, 13]],
        [[-13, 3, 11], [2, -5, 15], [14, 4, 11]]
      ];
      this.clouds = [
        { x: 0.04, y: 0.36, scale: 1.25, speed: 0.013, ph: 0.2, fadeSpd: 0.28, puffs: puffTemplates[0] },
        { x: 0.12, y: 0.72, scale: 0.72, speed: 0.021, ph: 1.1, fadeSpd: 0.38, puffs: puffTemplates[1] },
        { x: 0.20, y: 0.28, scale: 0.88, speed: 0.016, ph: 2.4, fadeSpd: 0.32, puffs: puffTemplates[3] },
        { x: 0.27, y: 0.62, scale: 1.10, speed: 0.012, ph: 3.7, fadeSpd: 0.26, puffs: puffTemplates[4] },
        { x: 0.34, y: 0.42, scale: 0.62, speed: 0.024, ph: 4.9, fadeSpd: 0.42, puffs: puffTemplates[5] },
        { x: 0.42, y: 0.26, scale: 1.42, speed: 0.010, ph: 0.9, fadeSpd: 0.23, puffs: puffTemplates[2] },
        { x: 0.49, y: 0.74, scale: 0.78, speed: 0.019, ph: 2.1, fadeSpd: 0.35, puffs: puffTemplates[3] },
        { x: 0.56, y: 0.46, scale: 0.96, speed: 0.015, ph: 3.3, fadeSpd: 0.30, puffs: puffTemplates[0] },
        { x: 0.62, y: 0.24, scale: 0.64, speed: 0.022, ph: 4.5, fadeSpd: 0.40, puffs: puffTemplates[1] },
        { x: 0.69, y: 0.66, scale: 1.18, speed: 0.012, ph: 5.6, fadeSpd: 0.27, puffs: puffTemplates[4] },
        { x: 0.76, y: 0.34, scale: 0.82, speed: 0.017, ph: 1.5, fadeSpd: 0.34, puffs: puffTemplates[3] },
        { x: 0.83, y: 0.70, scale: 0.58, speed: 0.025, ph: 2.8, fadeSpd: 0.44, puffs: puffTemplates[5] },
        { x: 0.89, y: 0.40, scale: 1.28, speed: 0.011, ph: 4.0, fadeSpd: 0.25, puffs: puffTemplates[2] },
        { x: 0.96, y: 0.62, scale: 0.74, speed: 0.020, ph: 5.2, fadeSpd: 0.37, puffs: puffTemplates[1] },
        { x: 0.16, y: 0.50, scale: 0.56, speed: 0.023, ph: 6.1, fadeSpd: 0.43, puffs: puffTemplates[5] },
        { x: 0.53, y: 0.58, scale: 0.66, speed: 0.018, ph: 0.5, fadeSpd: 0.36, puffs: puffTemplates[1] }
      ];

      // 3. NODE: 18 lush diverse etched geometric shapes pulsing & gliding across the field!
      const kinds = ['tri', 'hex', 'diamond', 'star', 'square', 'pent', 'circle', 'oct', 'hexstar'];
      this.geoShapes = Array.from({ length: 18 }, (_, i) => ({
        x: ((i * 0.173 + 0.05) % 1.0),
        y: ((i * 0.317 + 0.12) % 0.82) + 0.09,
        r: 14 + (i % 5) * 6,
        kind: kinds[i % kinds.length],
        vx: ((i % 2 === 0 ? 1 : -1) * (0.009 + (i % 4) * 0.0035)),
        vy: ((i % 3 === 0 ? 1 : -1) * (0.006 + (i % 3) * 0.003)),
        rotSpd: (i % 2 === 0 ? 1 : -1) * (0.22 + (i % 5) * 0.11),
        pulseSpd: 0.58 + (i % 6) * 0.13,
        ph: i * 0.95
      }));

      // 4. REVERB: 4 gliding acoustic ripple emitters fading in & out
      this.reverbFoci = [
        { bx: 0.18, by: 0.50, dx: 0.10, dy: 0.22, spdX: 0.24, spdY: 0.31, fadeSpd: 0.33, ph: 0.0 },
        { bx: 0.42, by: 0.54, dx: 0.12, dy: 0.20, spdX: 0.19, spdY: 0.27, fadeSpd: 0.29, ph: 1.8 },
        { bx: 0.65, by: 0.48, dx: 0.11, dy: 0.24, spdX: 0.22, spdY: 0.25, fadeSpd: 0.36, ph: 3.5 },
        { bx: 0.84, by: 0.56, dx: 0.09, dy: 0.18, spdX: 0.28, spdY: 0.33, fadeSpd: 0.41, ph: 5.1 }
      ];

      // 5. DELAY Style A (Ghost Echo Orbs) — 5 ping-pong comet trails with rhythmic decaying echoes!
      this.delayComets = [
        { yBase: 0.28, yAmp: 0.14, speed: 0.42, ph: 0.0,  r: 7.5 },
        { yBase: 0.52, yAmp: 0.20, speed: 0.31, ph: 1.6,  r: 9.0 },
        { yBase: 0.72, yAmp: 0.15, speed: 0.49, ph: 3.1,  r: 6.5 },
        { yBase: 0.40, yAmp: 0.22, speed: 0.26, ph: 4.5,  r: 8.0 },
        { yBase: 0.62, yAmp: 0.12, speed: 0.38, ph: 5.7,  r: 7.0 }
      ];

      // 6. MIDI: Full-height grand staff (8 lines top-to-bottom) + 22 drifting notes & mini orbs!
      this.notes = Array.from({ length: 22 }, (_, i) => ({
        x: (i + 0.35) / 22,
        lane: (i * 5) % 8,
        speed: 0.008 + (i % 4) * 0.0028,
        phase: i * 0.75,
        hollow: i % 3 === 0,
        isOrb: i % 3 === 1
      }));
    }

    setTab(tabName) {
      if (tabName === this.activeTab) return;
      this.prevTab = this.activeTab;
      this.activeTab = tabName;
      this.fade = 0.0;
    }

    setDelayStyle(style) {
      this.delayStyle = style === 'corridor' ? 'corridor' : 'trails';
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

      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.w, this.h);

      // Subtle antique copperplate horizontal micro-grain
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
        case 'harmony':   this._drawHarmonyEtching(ctx); break;
        case 'midi':      this._drawMidiEtching(ctx); break;
        case 'mod':       this._drawModEtching(ctx); break;
        case 'apparatus':
        default:          this._drawApparatusEtching(ctx); break;
      }
      ctx.restore();
    }

    // 1. APPARATUS: Unified Mathematical Blueprint!
    //    - Central radiating top-to-bottom harmonic ripples
    //    - Connected by subtle geometric polar/tangent guide lines to
    //    - Parametric Rose Curves (r = cos(k*theta)), Hypotrochoid Spirographs & Golden-Angle Phyllotaxis spirals!
    _drawApparatusEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const cx = w * 0.5;
      const pivY = -h * 0.16;

      // A. Subtle unifying polar coordinate & golden-ratio baseline grid across the whole dock
      ctx.strokeStyle = 'rgba(218, 228, 244, 0.055)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.52);
      ctx.lineTo(w, h * 0.52);
      // Radial rays fanning from the top center pivot outward into both wings
      for (let k = -4; k <= 4; k++) {
        const ang = Math.PI * 0.5 + k * 0.24;
        ctx.moveTo(cx, pivY);
        ctx.lineTo(cx + Math.cos(ang) * w * 0.75, pivY + Math.sin(ang) * w * 0.75);
      }
      ctx.stroke();

      // B. Central top-to-bottom radiating ripple arcs (pulsing endlessly downward!)
      const rippleCount = 9;
      const maxRad = h * 1.48;
      for (let i = 0; i < rippleCount; i++) {
        const p = (t * 0.22 + i / rippleCount) % 1;
        const rad = h * 0.18 + p * maxRad;
        const env = Math.sin(p * Math.PI);
        const pulse = 0.72 + 0.28 * Math.sin(t * 2.4 - i * 0.7);
        const alpha = env * pulse * 0.18;
        ctx.strokeStyle = `rgba(222, 232, 246, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.8 + env * 0.75;
        ctx.beginPath();
        ctx.arc(cx, pivY, rad, Math.PI * 0.14, Math.PI * 0.86);
        ctx.stroke();

        if (i % 2 === 0 && env > 0.2) {
          ctx.fillStyle = `rgba(232, 240, 250, ${(alpha * 1.15).toFixed(3)})`;
          for (let k = -3; k <= 3; k++) {
            const a = Math.PI * 0.5 + k * 0.18 + Math.sin(t * 0.7 + i) * 0.04;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(a) * rad, pivY + Math.sin(a) * rad, 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // C. Mid-wing Fibonacci / Golden-Angle Phyllotaxis spirals (137.508° mathematical botanical geometry!)
      const goldenAng = 2.399963229728653;
      for (const [fx, dir, ph] of [[w * 0.30, 1, 0.0], [w * 0.70, -1, 1.9]]) {
        const px = fx + Math.sin(t * 0.32 + ph) * 18;
        const py = h * 0.52 + Math.cos(t * 0.40 + ph) * 12;
        const breath = 0.78 + 0.28 * Math.sin(t * 0.62 + ph);
        ctx.fillStyle = 'rgba(224, 234, 248, 0.16)';
        for (let n = 1; n <= 38; n++) {
          const r = Math.sqrt(n) * 7.2 * breath;
          const a = n * goldenAng + t * 0.28 * dir;
          const x = px + Math.cos(a) * r;
          const y = py + Math.sin(a) * r;
          ctx.beginPath();
          ctx.arc(x, y, 0.9 + (1 - n / 42) * 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // D. Outer Wings: Parametric Mathematical Rose Curves (r = R·cos(k·θ)) + Hypotrochoid Spirographs!
      const mathNodes = [
        { bx: w * 0.11, by: h * 0.52, spd:  0.26, kPetals: 5, ph: 0.0 },
        { bx: w * 0.89, by: h * 0.52, spd: -0.29, kPetals: 6, ph: 2.2 }
      ];
      for (const mn of mathNodes) {
        const mx = mn.bx + Math.sin(t * 0.38 + mn.ph) * 22;
        const my = mn.by + Math.cos(t * 0.48 + mn.ph) * 14;
        const scalePulse = 0.72 + 0.34 * (0.5 + 0.5 * Math.sin(t * 0.70 + mn.ph));
        const R = 52 * scalePulse;

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(t * mn.spd);

        // Parametric Rose Curve: r(θ) = R * cos(k * θ)
        ctx.strokeStyle = 'rgba(224, 234, 248, 0.17)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        const steps = 110;
        for (let s = 0; s <= steps; s++) {
          const th = (s / steps) * Math.PI * 2;
          const r = R * Math.cos(mn.kPetals * th);
          const x = Math.cos(th) * r;
          const y = Math.sin(th) * r;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Outer circumscribed epicycloid/spirograph ring with harmonic ticks
        ctx.strokeStyle = 'rgba(218, 228, 244, 0.11)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(0, 0, R * 1.04, 0, Math.PI * 2);
        ctx.stroke();

        // Inner morphing Hypotrochoid curve
        ctx.strokeStyle = 'rgba(224, 234, 248, 0.12)';
        ctx.beginPath();
        const R1 = R * 0.58, r1 = R * 0.18, d1 = R * (0.28 + 0.12 * Math.sin(t * 0.5 + mn.ph));
        for (let s = 0; s <= 90; s++) {
          const th = (s / 90) * Math.PI * 6;
          const x = (R1 - r1) * Math.cos(th) + d1 * Math.cos(((R1 - r1) / r1) * th);
          const y = (R1 - r1) * Math.sin(th) - d1 * Math.sin(((R1 - r1) / r1) * th);
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. SOUND / NODE: 18 lush diverse etched geometric shapes pulsing in & out while gliding across the field!
    _drawNodeEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;

      for (const sh of this.geoShapes) {
        const nx = (((sh.x + t * sh.vx) % 1.14) + 1.14) % 1.14 - 0.07;
        const ny = (((sh.y + t * sh.vy) % 1.18) + 1.18) % 1.18 - 0.09;
        const x = nx * w;
        const y = ny * h + Math.sin(t * 0.85 + sh.ph) * 7;

        const pulse = 0.5 + 0.5 * Math.sin(t * sh.pulseSpd + sh.ph);
        const rad = sh.r * (0.58 + pulse * 0.58);
        const alpha = 0.055 + pulse * 0.16;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * sh.rotSpd + sh.ph);
        ctx.strokeStyle = `rgba(222, 232, 246, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.92;

        if (sh.kind === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, rad * 0.58, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (sh.kind === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(0, -rad * 1.25);
          ctx.lineTo(rad * 0.82, 0);
          ctx.lineTo(0, rad * 1.25);
          ctx.lineTo(-rad * 0.82, 0);
          ctx.closePath();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, -rad * 1.25); ctx.lineTo(0, rad * 1.25);
          ctx.moveTo(-rad * 0.82, 0); ctx.lineTo(rad * 0.82, 0);
          ctx.stroke();
        } else if (sh.kind === 'star' || sh.kind === 'hexstar') {
          const pts = sh.kind === 'star' ? 5 : 6;
          ctx.beginPath();
          for (let k = 0; k <= pts * 2; k++) {
            const a = (k / (pts * 2)) * Math.PI * 2;
            const rCur = k % 2 === 0 ? rad : rad * 0.44;
            if (k === 0) ctx.moveTo(Math.cos(a) * rCur, Math.sin(a) * rCur);
            else ctx.lineTo(Math.cos(a) * rCur, Math.sin(a) * rCur);
          }
          ctx.stroke();
        } else {
          const sides = sh.kind === 'tri' ? 3 : (sh.kind === 'square' ? 4 : (sh.kind === 'pent' ? 5 : (sh.kind === 'oct' ? 8 : 6)));
          ctx.beginPath();
          for (let k = 0; k <= sides; k++) {
            const a = (k / sides) * Math.PI * 2;
            if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.stroke();
          ctx.strokeStyle = `rgba(222, 232, 246, ${(alpha * 0.55).toFixed(3)})`;
          ctx.beginPath();
          for (let k = 0; k <= sides; k++) {
            const a = (k / sides) * Math.PI * 2 + Math.PI / sides;
            if (k === 0) ctx.moveTo(Math.cos(a) * rad * 0.55, Math.sin(a) * rad * 0.55);
            else ctx.lineTo(Math.cos(a) * rad * 0.55, Math.sin(a) * rad * 0.55);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 3. MIDI / ORBS: Full top-to-bottom stretching musical grand staff + drifting notes & glowing mini orbs!
    _drawMidiEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const lineCount = 8;
      const topPad = h * 0.08;
      const botPad = h * 0.08;
      const span = Math.max(40, h - topPad - botPad);
      const gap = span / (lineCount - 1);

      ctx.strokeStyle = 'rgba(218, 226, 238, 0.11)';
      ctx.lineWidth = 0.8;
      for (let line = 0; line < lineCount; line++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 28) {
          const y = topPad + line * gap + Math.sin(x * 0.0075 + t * 0.65 + line * 0.35) * 4.5;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      for (const n of this.notes) {
        const nx = ((n.x + t * n.speed) % 1.06 - 0.03) * w;
        const ny = topPad + n.lane * gap + Math.sin(nx * 0.0075 + t * 0.65 + n.lane * 0.35) * 4.5;
        const pulse = 0.60 + 0.40 * Math.sin(t * 1.45 + n.phase);
        ctx.save();
        ctx.translate(nx, ny);
        ctx.strokeStyle = `rgba(226, 235, 248, ${(0.19 * pulse).toFixed(3)})`;
        ctx.fillStyle = `rgba(226, 235, 248, ${(0.14 * pulse).toFixed(3)})`;
        ctx.lineWidth = 0.95;
        if (n.isOrb) {
          ctx.beginPath();
          ctx.arc(0, 0, 4.4 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, 9.2 * pulse, 0, Math.PI * 2);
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

    // 4. MOD TAB: Bold, gleaming silver-ink Victorian Harmonograph / Lissajous curves
    _drawModEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const cy = h * 0.52;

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

    // 5. RINGS TAB: 10 engraved rings rotating, gliding & fading smoothly in/out
    _drawRingsEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;

      for (const r of this.rings) {
        const fade = 0.5 - 0.5 * Math.cos(t * r.fadeSpd + r.ph);
        if (fade < 0.04) continue;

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

        const bx = Math.cos(spin * 1.8) * rx;
        const by = Math.sin(spin * 1.8) * ry;
        ctx.fillStyle = 'rgba(240, 245, 255, 0.28)';
        ctx.beginPath();
        ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    // 6. CLOUDS TAB: 16 dreamy woodblock clouds blooming smoothly in & out across the whole dock!
    _drawCloudsEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;

      for (const cl of this.clouds) {
        const xNorm = ((cl.x + t * cl.speed) % 1.24) - 0.12;
        const bloom = 0.5 - 0.5 * Math.cos(t * cl.fadeSpd + cl.ph); // 0 -> 1 -> 0 bloom lifecycle
        if (bloom < 0.04) continue;

        const cx = xNorm * w;
        const cy = cl.y * h + Math.sin(t * 0.52 + cl.ph) * 8.0;
        // Gently expands as it blooms in, softens as it fades out!
        const sc = cl.scale * (0.76 + bloom * 0.34);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.globalAlpha *= (0.10 + bloom * 0.90);

        for (let i = 0; i < cl.puffs.length; i++) {
          const [px, py, pr] = cl.puffs[i];
          const rx = px * sc;
          const ry = py * sc;
          const rad = pr * sc;

          const grad = ctx.createRadialGradient(rx, ry - rad * 0.2, 1, rx, ry, rad * 1.15);
          grad.addColorStop(0, 'rgba(224, 232, 246, 0.075)');
          grad.addColorStop(0.7, 'rgba(216, 226, 242, 0.03)');
          grad.addColorStop(1, 'rgba(216, 226, 242, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(rx, ry, rad * 1.15, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(228, 236, 248, 0.16)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(rx, ry, rad, Math.PI * 1.08, Math.PI * 1.92);
          ctx.stroke();

          if (i === 1 || i === 2) {
            ctx.strokeStyle = 'rgba(220, 230, 244, 0.11)';
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.arc(rx + rad * 0.1, ry + rad * 0.05, rad * 0.45, Math.PI * 0.2, Math.PI * 1.55);
            ctx.stroke();
          }
        }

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

    // 7. REVERB TAB: Breathing cathedral arches + 4 gliding acoustic ripple emitters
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

    // 8. DELAY TAB: Two selectable etching concepts to audition live!
    //    - Style A ('trails'): Ping-pong gliding comet orbs leaving 7 rhythmically decaying ghost-ring echoes!
    //    - Style B ('corridor'): Engraved acoustic wave pulses bouncing left <-> right off walls in decaying echo trains!
    _drawDelayEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;

      if (this.delayStyle === 'corridor') {
        // STYLE B: Acoustic Wave Corridor — engraved curved wave-fronts sweeping L->R & bouncing back R->L with fading echoes!
        const trains = [
          { spd: 0.26, ph: 0.0,  yMid: 0.50 },
          { spd: 0.19, ph: 1.7,  yMid: 0.44 },
          { spd: 0.33, ph: 3.4,  yMid: 0.56 }
        ];
        for (const tr of trains) {
          for (let echo = 0; echo < 6; echo++) {
            const decay = Math.pow(0.72, echo);
            const rawP = ((t * tr.spd - echo * 0.065 + tr.ph) % 2 + 2) % 2;
            const dir = rawP <= 1 ? 1 : -1;
            const u = rawP <= 1 ? rawP : (2 - rawP); // Triangle bounce 0 -> 1 -> 0!
            const x = w * (0.04 + u * 0.92);
            const curve = dir * (18 + echo * 6);
            const alpha = decay * 0.21;

            ctx.strokeStyle = `rgba(226, 236, 250, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1.25 * decay + 0.35;
            ctx.setLineDash(echo >= 3 ? [4, 5] : []);
            ctx.beginPath();
            ctx.moveTo(x - curve * 0.35, h * 0.08);
            ctx.quadraticCurveTo(x + curve, h * tr.yMid, x - curve * 0.35, h * 0.92);
            ctx.stroke();
          }
        }
        ctx.setLineDash([]);
        return;
      }

      // STYLE A (Default): Ping-Pong Ghost Echo Orbs — smooth etched orbs bouncing across the dock leaving 7 fading echo rings!
      for (const c of this.delayComets) {
        const taps = 8;
        const tapGapSec = 0.22;
        const pts = [];
        for (let k = 0; k < taps; k++) {
          const tk = t - k * tapGapSec;
          const xNorm = 0.5 + 0.44 * Math.sin(tk * c.speed + c.ph);
          const yNorm = c.yBase + c.yAmp * Math.sin(tk * c.speed * 2.0 + c.ph * 1.3);
          pts.push({ x: xNorm * w, y: yNorm * h, decay: Math.pow(0.74, k), k });
        }

        // Gossamer engraved path ribbon linking the head orb to its trailing echoes
        ctx.strokeStyle = 'rgba(220, 230, 244, 0.095)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        pts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();

        // Draw each decaying echo ring (lead orb crispest, each delayed tap smaller & fainter!)
        for (const p of pts) {
          const r = c.r * (0.45 + 0.65 * p.decay);
          ctx.strokeStyle = `rgba(230, 238, 250, ${(p.decay * 0.24).toFixed(3)})`;
          ctx.lineWidth = p.k === 0 ? 1.2 : 0.85;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();

          if (p.k === 0) {
            // Crisp engraved cross-reticle & bright core on lead orb
            ctx.fillStyle = 'rgba(238, 245, 255, 0.24)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 0.42, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 1.65, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(226, 236, 248, 0.11)';
            ctx.stroke();
          } else {
            // Tiny echo dot in the center of each trailing ghost ring
            ctx.fillStyle = `rgba(230, 238, 250, ${(p.decay * 0.20).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // 9. HARMONY: Antique Circle-of-Fifths Astrolabe & Morphing Sacred-Geometry Chord Polygons
    _drawHarmonyEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const cy = h * 0.52;

      // Subtle horizontal harmonic staff horizon & drift wave across the dock
      ctx.strokeStyle = 'rgba(218, 230, 246, 0.08)';
      ctx.lineWidth = 0.85;
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        const amp = 10 + s * 6;
        const freq = 0.008 + s * 0.003;
        for (let x = 0; x <= w; x += 14) {
          const y = cy + Math.sin(x * freq + t * (0.28 + s * 0.12) + s * 1.9) * amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Three slowly rotating engraved Circle-of-Fifths astrolabes across the dock!
      const astrolabes = [
        { cx: w * 0.18, r: Math.min(h * 0.44, 62), spd:  0.09, ph: 0.0 },
        { cx: w * 0.50, r: Math.min(h * 0.50, 74), spd: -0.07, ph: 1.6 },
        { cx: w * 0.82, r: Math.min(h * 0.42, 58), spd:  0.11, ph: 3.1 }
      ];
      // Rotating lush chord shapes (maj9 / min9 / sus2 polygons on 12-tone circle!)
      const shapes = [
        [0, 2, 4, 7, 11],
        [0, 2, 3, 7, 10],
        [0, 2, 5, 7, 9],
        [0, 4, 7, 11]
      ];

      astrolabes.forEach((a, idx) => {
        const pulse = 0.82 + 0.18 * Math.sin(t * 0.45 + a.ph);
        const r = a.r * pulse;
        const rot = t * a.spd + a.ph;

        // Concentric engraved astrolabe rings
        ctx.strokeStyle = 'rgba(226, 236, 250, 0.14)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(a.cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(220, 232, 248, 0.08)';
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.arc(a.cx, cy, r * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // 12 Circle-of-Fifths degree ticks & tiny orbital beads
        const pts = [];
        for (let k = 0; k < 12; k++) {
          const ang = rot + (k / 12) * Math.PI * 2;
          const px = a.cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          pts.push({ x: px, y: py });
          ctx.fillStyle = 'rgba(232, 240, 252, 0.22)';
          ctx.beginPath();
          ctx.arc(px, py, k % 3 === 0 ? 2.1 : 1.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Sacred-geometry chord polygon connecting lush intervals inside the astrolabe
        const chord = shapes[(idx + Math.floor(t * 0.18)) % shapes.length];
        ctx.strokeStyle = 'rgba(234, 244, 255, 0.20)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        chord.forEach((deg, ci) => {
          const p = pts[(deg * 7) % 12]; // Circle-of-Fifths vertex mapping!
          if (ci === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.stroke();
      });
    }
  }

  global.PolyDockArt = DockEtchingArt;
})(window);
