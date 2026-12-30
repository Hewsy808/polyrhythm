// Polyrhythm — Subtle Animated Greyscale Fine-Line Etching Backdrops for Bottom HUD Dock
// Renders delicate, slightly quirky antique-engraving / woodcut-style monochrome animations
// transparently behind the frosted-glass dock panels, crossfading smoothly per active tab!

(function (global) {
  'use strict';

  class DockEtchingArt {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.activeTab = 'apparatus';
      this.prevTab = 'apparatus';
      this.fade = 1.0; // 0..1 crossfade progress
      this.time = 0;
      this.w = 900;
      this.h = 160;

      // Seeded quirky clouds for Clouds tab (mix of big & little, staggered fade lifecycles)
      this.clouds = [
        { x: 0.08, y: 0.42, scale: 1.25, speed: 0.011, phase: 0.2,  fadeRate: 0.24, bumps: 5 },
        { x: 0.28, y: 0.68, scale: 0.62, speed: 0.018, phase: 1.7,  fadeRate: 0.31, bumps: 4 },
        { x: 0.46, y: 0.34, scale: 1.45, speed: 0.009, phase: 3.1,  fadeRate: 0.20, bumps: 6 },
        { x: 0.66, y: 0.64, scale: 0.78, speed: 0.015, phase: 4.4,  fadeRate: 0.27, bumps: 4 },
        { x: 0.82, y: 0.38, scale: 1.12, speed: 0.012, phase: 5.5,  fadeRate: 0.22, bumps: 5 },
        { x: 0.95, y: 0.72, scale: 0.54, speed: 0.021, phase: 0.9,  fadeRate: 0.35, bumps: 3 },
        { x: 0.18, y: 0.24, scale: 0.50, speed: 0.016, phase: 2.5,  fadeRate: 0.29, bumps: 3 },
        { x: 0.58, y: 0.26, scale: 0.88, speed: 0.013, phase: 3.9,  fadeRate: 0.25, bumps: 5 }
      ];

      // Seeded etched rings for Rings tab (different speeds, tilts, vertical bobs!)
      this.rings = [
        { x: 0.14, y: 0.52, rx: 64, ry: 22, rotSpeed:  0.22, bobAmp: 11, bobSpeed: 0.75, phase: 0.0, ticks: 24 },
        { x: 0.32, y: 0.48, rx: 42, ry: 34, rotSpeed: -0.36, bobAmp: 14, bobSpeed: 0.58, phase: 1.3, ticks: 18 },
        { x: 0.52, y: 0.50, rx: 86, ry: 28, rotSpeed:  0.15, bobAmp:  9, bobSpeed: 0.46, phase: 2.4, ticks: 32 },
        { x: 0.52, y: 0.50, rx: 52, ry: 18, rotSpeed: -0.44, bobAmp: 13, bobSpeed: 0.82, phase: 3.7, ticks: 20 },
        { x: 0.74, y: 0.52, rx: 58, ry: 24, rotSpeed:  0.29, bobAmp: 12, bobSpeed: 0.64, phase: 4.9, ticks: 24 },
        { x: 0.89, y: 0.46, rx: 38, ry: 20, rotSpeed: -0.48, bobAmp: 15, bobSpeed: 0.90, phase: 5.8, ticks: 16 }
      ];

      // Seeded constellation notes for MIDI tab
      this.notes = Array.from({ length: 14 }, (_, i) => ({
        x: (i + 0.5) / 14,
        lane: (i * 3) % 5,
        speed: 0.008 + (i % 3) * 0.003,
        phase: i * 0.9,
        hollow: i % 3 === 0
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

      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.w, this.h);

      // Subtle paper-grain engraving horizontal micro-lines across the whole dock
      ctx.save();
      ctx.strokeStyle = 'rgba(220, 228, 240, 0.022)';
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

    // 1. RINGS TAB: Greyscale etched concentric & tilted rings rotating at different speeds, bobbing up & down!
    _drawRingsEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;

      for (const r of this.rings) {
        const cx = r.x * w;
        const cy = r.y * h + Math.sin(t * r.bobSpeed + r.phase) * r.bobAmp;
        const tilt = Math.sin(t * r.rotSpeed * 0.65 + r.phase) * 0.45 + (r.phase * 0.25);
        const spin = t * r.rotSpeed;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);

        // Outer fine-line double-engraved ring
        ctx.strokeStyle = 'rgba(218, 226, 238, 0.145)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.ellipse(0, 0, r.rx, r.ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(218, 226, 238, 0.08)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.ellipse(0, 0, r.rx * 0.88, r.ry * 0.88, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Rotating engraved hatching cross-ticks around the circumference
        ctx.strokeStyle = 'rgba(225, 232, 242, 0.13)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        for (let k = 0; k < r.ticks; k++) {
          const a = spin + (k / r.ticks) * Math.PI * 2;
          const c = Math.cos(a), s = Math.sin(a);
          const inner = (k % 3 === 0) ? 0.80 : 0.90;
          ctx.moveTo(c * r.rx * inner, s * r.ry * inner);
          ctx.lineTo(c * r.rx * 1.05, s * r.ry * 1.05);
        }
        ctx.stroke();

        // Quirky tiny orbiting engraving bead on the rim
        const bx = Math.cos(spin * 1.7) * r.rx;
        const by = Math.sin(spin * 1.7) * r.ry;
        ctx.fillStyle = 'rgba(235, 240, 248, 0.22)';
        ctx.beginPath();
        ctx.arc(bx, by, 2.0, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    // 2. CLOUDS TAB: Quirky fine-line etched big & little clouds drifting and fading in & out!
    _drawCloudsEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;

      for (const cl of this.clouds) {
        // Gentle wrap drift + smooth fade-in / fade-out breath!
        const xNorm = ((cl.x + t * cl.speed) % 1.24) - 0.12;
        const fade = 0.5 - 0.5 * Math.cos(t * cl.fadeRate + cl.phase);
        if (fade < 0.04) continue;

        const cx = xNorm * w;
        const cy = cl.y * h + Math.sin(t * 0.45 + cl.phase) * 5.0;
        const s = cl.scale * 34;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.globalAlpha *= (0.14 + fade * 0.86);

        // Build quirky scalloped storybook-etching cloud silhouette
        const lobes = cl.bumps;
        ctx.beginPath();
        ctx.moveTo(-s * 1.15, s * 0.28);
        for (let i = 0; i < lobes; i++) {
          const u0 = i / lobes;
          const u1 = (i + 1) / lobes;
          const xm = (-1.1 + (u0 + u1) * 1.1) * s;
          const archH = (0.35 + Math.sin(((i + 0.5) / lobes) * Math.PI) * 0.62 + (i % 2 === 0 ? 0.10 : -0.05)) * s;
          const xEnd = (-1.1 + u1 * 2.2) * s;
          const yEnd = (i === lobes - 1) ? s * 0.28 : -archH * 0.22;
          ctx.quadraticCurveTo(xm, -archH, xEnd, yEnd);
        }
        // Subtle wavy etched underside
        ctx.quadraticCurveTo(s * 0.35, s * 0.44, 0, s * 0.32);
        ctx.quadraticCurveTo(-s * 0.55, s * 0.42, -s * 1.15, s * 0.28);

        // Clip inside cloud to draw antique woodcut horizontal hatching lines!
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(215, 224, 236, 0.085)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (let hy = -s; hy <= s * 0.5; hy += 4.2) {
          ctx.moveTo(-s * 1.3, hy);
          ctx.lineTo(s * 1.3, hy);
        }
        // Quirky diagonal cross-hatch shadow on the lower belly of the cloud
        for (let hx = -s * 1.2; hx <= s * 1.2; hx += 6.5) {
          ctx.moveTo(hx, s * 0.05);
          ctx.lineTo(hx - 10, s * 0.48);
        }
        ctx.stroke();
        ctx.restore();

        // Crisp delicate etched outer ink contour
        ctx.strokeStyle = 'rgba(225, 233, 245, 0.17)';
        ctx.lineWidth = 1.05;
        ctx.stroke();

        // Tiny quirky etched wind-curl beside larger clouds
        if (cl.scale > 0.85) {
          ctx.strokeStyle = 'rgba(215, 224, 236, 0.11)';
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(-s * 1.35, s * 0.14);
          ctx.bezierCurveTo(-s * 1.65, s * 0.14, -s * 1.65, -s * 0.14, -s * 1.42, -s * 0.10);
          ctx.stroke();
        }

        ctx.restore();
      }
    }

    // 3. REVERB TAB: Fine-line cathedral arches + expanding acoustic ripples
    _drawReverbEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const arches = 5;
      const spacing = w / arches;

      ctx.strokeStyle = 'rgba(215, 224, 238, 0.105)';
      ctx.lineWidth = 0.85;
      for (let i = 0; i <= arches; i++) {
        const ax = i * spacing;
        ctx.beginPath();
        ctx.moveTo(ax, h);
        ctx.lineTo(ax, h * 0.38);
        ctx.quadraticCurveTo(ax + spacing * 0.5, -h * 0.08, ax + spacing, h * 0.38);
        ctx.stroke();
      }

      // Gently expanding fine-line reflection ripples from 2 acoustic foci
      for (const fx of [w * 0.28, w * 0.72]) {
        for (let k = 0; k < 5; k++) {
          const p = ((t * 0.18 + k / 5) % 1);
          const rad = 14 + p * 145;
          const a = Math.sin(p * Math.PI) * 0.14;
          ctx.strokeStyle = `rgba(220, 228, 242, ${a.toFixed(3)})`;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.arc(fx, h * 0.55, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }

    // 4. DELAY TAB: Quirky etched vintage tape reels + bouncing dotted echo waves
    _drawDelayEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const r1x = w * 0.16, r2x = w * 0.84, ry = h * 0.54;

      for (const [rx, dir] of [[r1x, 1], [r2x, -0.82]]) {
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(t * 0.45 * dir);
        ctx.strokeStyle = 'rgba(218, 226, 238, 0.13)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.arc(0, 0, 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
        // 3 quirky vintage reel spokes
        for (let s = 0; s < 3; s++) {
          const a = (s * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 28, Math.sin(a) * 28, 7.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Bouncing ping-pong etched echo arcs between reels
      for (let k = 0; k < 6; k++) {
        const p = (t * 0.30 + k / 6) % 1;
        const x = r1x + (r2x - r1x) * p;
        const env = Math.sin(p * Math.PI);
        const y = ry + Math.sin(p * Math.PI * 4) * 22 * (1 - p * 0.5);
        ctx.strokeStyle = `rgba(220, 228, 240, ${(env * 0.15).toFixed(3)})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(x, y, 8 + (1 - p) * 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 5. APPARATUS TAB: Antique celestial astrolabe arcs & etched pendulum ticks
    _drawApparatusEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const cx = w * 0.5, pivY = -h * 0.35;

      ctx.strokeStyle = 'rgba(218, 226, 238, 0.11)';
      ctx.lineWidth = 0.85;
      for (let i = 0; i < 6; i++) {
        const rad = h * (0.58 + i * 0.14);
        ctx.beginPath();
        ctx.arc(cx, pivY, rad, Math.PI * 0.30, Math.PI * 0.70);
        ctx.stroke();
      }

      // Two slowly turning celestial compass medallions on left & right wings
      for (const [mx, spd] of [[w * 0.12, 0.12], [w * 0.88, -0.15]]) {
        ctx.save();
        ctx.translate(mx, h * 0.54);
        ctx.rotate(t * spd);
        ctx.strokeStyle = 'rgba(218, 226, 238, 0.12)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(0, 0, 48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const r0 = k % 4 === 0 ? 18 : 38;
          ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
          ctx.lineTo(Math.cos(a) * 52, Math.sin(a) * 52);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. NODE TAB: Quirky Keplerian sacred geometry prisms & gravity contour rings
    _drawNodeEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const shapes = [
        { x: w * 0.22, y: h * 0.52, r: 38, sides: 3, spd:  0.22 },
        { x: w * 0.50, y: h * 0.48, r: 46, sides: 6, spd: -0.16 },
        { x: w * 0.78, y: h * 0.54, r: 34, sides: 5, spd:  0.26 }
      ];
      ctx.strokeStyle = 'rgba(218, 226, 238, 0.13)';
      ctx.lineWidth = 0.9;
      for (const sh of shapes) {
        ctx.save();
        ctx.translate(sh.x, sh.y + Math.sin(t * 0.7 + sh.r) * 7);
        ctx.rotate(t * sh.spd);
        ctx.beginPath();
        for (let k = 0; k <= sh.sides; k++) {
          const a = (k / sh.sides) * Math.PI * 2;
          const px = Math.cos(a) * sh.r;
          const py = Math.sin(a) * sh.r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        // Inscribed quirky inner star diagonals
        ctx.strokeStyle = 'rgba(218, 226, 238, 0.075)';
        ctx.beginPath();
        for (let k = 0; k < sh.sides; k++) {
          const a0 = (k / sh.sides) * Math.PI * 2;
          const a1 = ((k + 2) / sh.sides) * Math.PI * 2;
          ctx.moveTo(Math.cos(a0) * sh.r, Math.sin(a0) * sh.r);
          ctx.lineTo(Math.cos(a1) * sh.r, Math.sin(a1) * sh.r);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7. MIDI TAB: Gossamer engraved musical staff + drifting constellation notes
    _drawMidiEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const topY = h * 0.28;
      const gap = 14;

      ctx.strokeStyle = 'rgba(218, 226, 238, 0.095)';
      ctx.lineWidth = 0.75;
      for (let line = 0; line < 5; line++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 36) {
          const y = topY + line * gap + Math.sin(x * 0.008 + t * 0.6 + line * 0.3) * 3.5;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      for (const n of this.notes) {
        const nx = ((n.x + t * n.speed) % 1.06 - 0.03) * w;
        const ny = topY + n.lane * gap + Math.sin(nx * 0.008 + t * 0.6 + n.lane * 0.3) * 3.5;
        ctx.save();
        ctx.translate(nx, ny);
        ctx.strokeStyle = 'rgba(225, 233, 244, 0.16)';
        ctx.fillStyle = 'rgba(225, 233, 244, 0.12)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.5, 4.0, -0.35, 0, Math.PI * 2);
        if (n.hollow) ctx.stroke();
        else { ctx.fill(); ctx.stroke(); }
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.lineTo(5, -20);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 8. MOD TAB: Victorian Harmonograph / Lissajous etched ink curves
    _drawModEtching(ctx) {
      const t = this.time;
      const w = this.w, h = this.h;
      const cy = h * 0.54;

      ctx.strokeStyle = 'rgba(220, 228, 242, 0.12)';
      ctx.lineWidth = 0.85;
      for (let layer = 0; layer < 3; layer++) {
        ctx.beginPath();
        const freq = 0.012 + layer * 0.004;
        const amp = 24 + layer * 10;
        for (let x = 0; x <= w; x += 6) {
          const y = cy + Math.sin(x * freq + t * (0.55 + layer * 0.2)) * amp
                       * Math.cos(x * 0.004 - t * 0.22 + layer);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  }

  global.PolyDockArt = DockEtchingArt;
})(window);
