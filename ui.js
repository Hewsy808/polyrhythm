// Polyrhythm — Stage-First Boutique HUD, WebGL2 Fractal Backdrop, Rotary Knobs & Interaction

(function () {
  'use strict';

  const audio = new window.PolyAudio.PolyAudioEngine();
  const engine = new window.PolyEngine.PolyrhythmEngine();
  const modEngine = new window.PolyMod.PolyModEngine();
  const presets = window.PolyPresets || [];
  audio.setMusicalKey(engine.rootMidi, engine.scaleName);

  const stageRoot = document.getElementById('stageRoot');
  const fractalCanvas = document.getElementById('fractalCanvas');
  const canvas = document.getElementById('polyCanvas');
  const ctx = canvas.getContext('2d');

  // GPU WebGL2/WebGL1 Full-Res Fractal Backdrop + Animated Greyscale Dock Etching Art
  const fractal = new window.PolyFractal(fractalCanvas);
  const dockArt = window.PolyDockArt ? new window.PolyDockArt(document.getElementById('dockEtchingCanvas')) : null;
  const gpuBadge = document.getElementById('gpuBadge');
  if (gpuBadge) {
    gpuBadge.textContent = fractal.isWebGL ? 'GPU WEBGL FRACTAL' : '2D BACKDROP';
  }

  // Toast helper
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  // =========================================================================
  // Full-Bleed Canvas Sizing (accounts smoothly for Zen Mode vs Dock height)
  // =========================================================================
  let width = window.innerWidth;
  let height = window.innerHeight;
  let cx = width * 0.5;
  let cy = height * 0.46;
  let scale = 300;

  function updateStageCenter() {
    const isZen = stageRoot.classList.contains('zen-mode');
    const isMobile = width <= 900;
    const topSafe = isMobile ? (isZen ? 58 : 98) : 66;
    const bottomSafe = isZen ? 20 : (isMobile ? Math.min(270, height * 0.38) : 216);
    const usableH = Math.max(180, height - topSafe - bottomSafe);
    cx = width * 0.5;
    cy = topSafe + usableH * 0.5;
    scale = Math.min(width * (isMobile ? 0.46 : 0.44), usableH * 0.47);
  }

  function resize() {
    const rect = stageRoot.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fractal.resize(width, height);
    if (dockArt) dockArt.resize();
    updateStageCenter();
  }

  function toScreen(nx, ny) {
    return { x: cx + nx * scale, y: cy + ny * scale };
  }

  function toNorm(sx, sy) {
    return { x: (sx - cx) / scale, y: (sy - cy) / scale };
  }

  window.addEventListener('resize', resize);
  resize();

  // =========================================================================
  // Canvas Shape / Gravity Node Dragging & Wheel Resize/Rotate
  // =========================================================================
  let dragShape = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const n = toNorm(e.clientX - rect.left, e.clientY - rect.top);
    const hit = engine.hitTestShape(n.x, n.y);
    if (hit) {
      engine.selectedShapeId = hit.id;
      dragShape = hit;
      dragOffsetX = hit.x - n.x;
      dragOffsetY = hit.y - n.y;
      canvas.setPointerCapture(e.pointerId);
      syncNodeInspector();
      // If user clicked a secondary shape or gravity node, smoothly switch to Sound / Node tab
      if (hit.label !== 'Center Axis') {
        activateTab('node');
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragShape) return;
    const rect = canvas.getBoundingClientRect();
    const n = toNorm(e.clientX - rect.left, e.clientY - rect.top);
    dragShape.x = Math.max(-1.25, Math.min(1.25, n.x + dragOffsetX));
    dragShape.y = Math.max(-1.05, Math.min(1.05, n.y + dragOffsetY));
  });

  canvas.addEventListener('pointerup', () => { dragShape = null; });
  canvas.addEventListener('pointercancel', () => { dragShape = null; });

  canvas.addEventListener('wheel', (e) => {
    const sel = engine.getSelectedShape();
    if (!sel) return;
    e.preventDefault();
    const delta = Math.sign(e.deltaY);
    if (e.shiftKey) {
      sel.angle += delta * 0.1;
    } else {
      sel.radius = Math.max(0.06, Math.min(0.90, sel.radius - delta * 0.018));
    }
    syncNodeInspector();
  }, { passive: false });

  // =========================================================================
  // Drag-and-Drop WAV Sample onto Canvas / Selected Shape!
  // =========================================================================
  const dropOverlay = document.getElementById('dropOverlay');
  let dragDepth = 0;

  window.addEventListener('dragenter', (e) => {
    if (e.dataTransfer && e.dataTransfer.types.includes('Files')) {
      dragDepth++;
      dropOverlay.classList.add('visible');
    }
  });
  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer && e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
    }
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropOverlay.classList.remove('visible');
  });
  window.addEventListener('drop', async (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.classList.remove('visible');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file) return;

    // Hit-test drop location first; fall back to selected shape
    const rect = canvas.getBoundingClientRect();
    const n = toNorm(e.clientX - rect.left, e.clientY - rect.top);
    let target = engine.hitTestShape(n.x, n.y);
    if (!target || target.isField) {
      target = engine.getSelectedShape();
    }
    if (!target || target.isField) {
      target = engine.shapes.find(s => !s.isField);
    }
    if (!target) return;

    try {
      await audio.loadSampleForShape(target.id, file);
      target.soundMode = 'sample';
      engine.selectedShapeId = target.id;
      syncNodeInspector();
      activateTab('node');
      showToast(`Loaded "${file.name}" onto ${target.label}`);
    } catch (err) {
      showToast(`Could not decode audio: ${err.message}`);
    }
  });

  // =========================================================================
  // Glowing 2D Kinetic Overlay Render Loop (drawn transparently over WebGL2!)
  // =========================================================================
  function render(dt) {
    // 1. Render full-res GPU WebGL2 flowing fractal backdrop
    fractal.render(dt);

    // 2. Clear 2D overlay transparently (or dark obsidian fallback if no WebGL)
    ctx.globalCompositeOperation = 'source-over';
    if (fractal.isWebGL) {
      ctx.clearRect(0, 0, width, height);
    } else {
      ctx.fillStyle = '#04060d';
      ctx.fillRect(0, 0, width, height);
    }

    drawApparatusGuides();

    for (const shape of engine.shapes) {
      drawTriggerShape(shape, shape.id === engine.selectedShapeId);
    }

    drawCrossingEffects();
    drawOrbs();
  }

  function drawCrossingEffects() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Faint, lush directional light-burst exploding strictly out the EXIT side of the bar!
    for (const r of engine.ripples) {
      const t = r.age / r.maxAge;
      const env = Math.min(1, t * 9) * Math.exp(-t * 2.9);
      const ease = 1 - Math.pow(1 - t, 2.6);
      const dirX = r.dirX || 1;
      const hue = r.hue !== undefined ? r.hue : 200;
      const p = toScreen(r.x, r.y);

      // Softly clip the exit explosion to the half-plane the orb emerged into (plus a tiny 6px feather onto the bar)
      ctx.save();
      ctx.beginPath();
      if (dirX > 0) {
        ctx.rect(p.x - 6, 0, width - (p.x - 6), height);
      } else {
        ctx.rect(0, 0, p.x + 6, height);
      }
      ctx.clip();

      // Primary faint volumetric glow cloud surging out the exit side
      const driftPx = ease * (34 + r.vel * 38) * dirX;
      const bloomR = Math.max(4, 18 + ease * (62 + r.vel * 44));
      const bx = p.x + driftPx * 0.72;
      const bloomGrad = ctx.createRadialGradient(bx, p.y, 0, bx, p.y, bloomR);
      bloomGrad.addColorStop(0, `hsla(${hue.toFixed(0)}, 100%, 82%, ${(env * 0.34).toFixed(3)})`);
      bloomGrad.addColorStop(0.35, `hsla(${hue.toFixed(0)}, 100%, 66%, ${(env * 0.18).toFixed(3)})`);
      bloomGrad.addColorStop(0.72, `hsla(${hue.toFixed(0)}, 100%, 56%, ${(env * 0.06).toFixed(3)})`);
      bloomGrad.addColorStop(1, `hsla(${hue.toFixed(0)}, 100%, 50%, 0)`);
      ctx.fillStyle = bloomGrad;
      ctx.beginPath();
      ctx.arc(bx, p.y, bloomR, 0, Math.PI * 2);
      ctx.fill();

      // Secondary wispy forward light-tail drifting further out the exit side
      const puffR = Math.max(4, 14 + ease * (48 + r.vel * 32));
      const puffX = p.x + driftPx * 1.55;
      const puffGrad = ctx.createRadialGradient(puffX, p.y, 0, puffX, p.y, puffR);
      puffGrad.addColorStop(0, `hsla(${hue.toFixed(0)}, 100%, 74%, ${(env * 0.24).toFixed(3)})`);
      puffGrad.addColorStop(0.55, `hsla(${hue.toFixed(0)}, 100%, 58%, ${(env * 0.09).toFixed(3)})`);
      puffGrad.addColorStop(1, `hsla(${hue.toFixed(0)}, 100%, 50%, 0)`);
      ctx.fillStyle = puffGrad;
      ctx.beginPath();
      ctx.arc(puffX, p.y, puffR, 0, Math.PI * 2);
      ctx.fill();

      // Delicate forward-facing exit wave arc (only on the exit side!)
      const ringR = Math.max(2, (0.014 + ease * 0.13) * scale);
      const startAng = dirX > 0 ? -1.12 : Math.PI - 1.12;
      const endAng = dirX > 0 ? 1.12 : Math.PI + 1.12;
      ctx.beginPath();
      ctx.arc(p.x + dirX * 4, p.y, ringR, startAng, endAng);
      ctx.strokeStyle = `hsla(${hue.toFixed(0)}, 100%, 78%, ${(env * 0.28).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.5, 2.0 * (1 - t * 0.7));
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.restore();
    }

    // 2. Organic orb-colored mist puffs & luminous embers bursting off the bar
    for (const sp of engine.sparks) {
      const t = sp.age / sp.maxAge;
      const fade = Math.exp(-t * 2.8) * (1 - t);
      const p = toScreen(sp.x, sp.y);
      const hue = sp.hue !== undefined ? sp.hue : 200;

      if (sp.isMist) {
        // Soft glowing mist cloudlet (r0=0, r1>=1.5 prevents IndexSizeError)
        const rad = Math.max(1.5, sp.size * (0.8 + t * 1.4));
        const mg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
        mg.addColorStop(0, `hsla(${hue.toFixed(0)}, 100%, 74%, ${(fade * sp.alpha).toFixed(3)})`);
        mg.addColorStop(1, `hsla(${hue.toFixed(0)}, 100%, 58%, 0)`);
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Fine glowing ember speck in the exact orb color
        ctx.globalAlpha = Math.max(0, fade * (sp.alpha || 0.9));
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, sp.size * (1 - t * 0.55)), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    ctx.restore();
  }

  /**
   * Draws a single ultra-smooth, ZERO-banding Gaussian outer bloom right around the current path
   * that pulses softly outward just a hair and fades away quickly (~0.45s) when an orb crosses!
   */
  function strokeZeroBandRingBloom(hue, bloom) {
    if (bloom <= 0.015) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = `hsla(${hue.toFixed(0)}, 100%, 70%, ${(bloom * 0.85).toFixed(3)})`;
    ctx.shadowBlur = 14 + bloom * 22;
    ctx.strokeStyle = `hsla(${hue.toFixed(0)}, 100%, 78%, ${(bloom * 0.34).toFixed(3)})`;
    ctx.lineWidth = 2.0 + bloom * 3.4;
    ctx.stroke();
    ctx.restore();
  }

  function drawApparatusGuides() {
    ctx.save();
    if (engine.apparatus === 'pendulum') {
      const piv = toScreen(0, -0.84);
      for (const orb of engine.orbs) {
        const hue = orb.hue !== undefined ? orb.hue : 200;
        const glow = orb.orbitGlow || 0; // Holds bright 0.75s then lingers ~2.5s!
        const bloom = orb.ringBloom || 0;
        const lenPx = (orb.baseRadius || 0.5) * scale;

        // Orb-tinted swing arc that illuminates and softly blooms on crossing!
        ctx.beginPath();
        ctx.arc(piv.x, piv.y, lenPx + bloom * 1.5, Math.PI / 2 - 0.82, Math.PI / 2 + 0.82);
        strokeZeroBandRingBloom(hue, bloom);
        ctx.strokeStyle = `hsla(${hue.toFixed(0)}, 98%, ${(64 + glow * 14).toFixed(0)}%, ${(0.075 + glow * 0.36).toFixed(3)})`;
        ctx.lineWidth = 1.0 + glow * 1.4;
        ctx.stroke();

        const p = toScreen(orb.x, orb.y);
        const strGrad = ctx.createLinearGradient(piv.x, piv.y, p.x, p.y);
        strGrad.addColorStop(0, `hsla(${hue.toFixed(0)}, 95%, 72%, ${(0.08 + glow * 0.24).toFixed(3)})`);
        strGrad.addColorStop(1, `hsla(${hue.toFixed(0)}, 100%, ${(70 + glow * 12).toFixed(0)}%, ${(0.28 + glow * 0.58).toFixed(3)})`);
        ctx.beginPath();
        ctx.moveTo(piv.x, piv.y);
        ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = strGrad;
        ctx.lineWidth = 1.15 + glow * 1.6;
        ctx.stroke();
      }
      ctx.save();
      ctx.shadowColor = '#7dd3fc';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(piv.x, piv.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#e0f2fe';
      ctx.fill();
      ctx.restore();
    } else if (engine.apparatus === 'orbit') {
      for (const orb of engine.orbs) {
        const hue = orb.hue !== undefined ? orb.hue : 200;
        const glow = orb.orbitGlow || 0;
        const bloom = orb.ringBloom || 0;
        const rPx = (orb.baseRadius || 0.3) * scale;
        ctx.beginPath();
        ctx.arc(cx, cy, rPx + bloom * 1.8, 0, Math.PI * 2);
        strokeZeroBandRingBloom(hue, bloom);
        ctx.strokeStyle = `hsla(${hue.toFixed(0)}, 98%, ${(66 + glow * 14).toFixed(0)}%, ${(0.12 + glow * 0.48).toFixed(3)})`;
        ctx.lineWidth = 1.0 + glow * 1.6;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
      ctx.fill();
    } else if (engine.apparatus === 'wave') {
      for (const orb of engine.orbs) {
        const hue = orb.hue !== undefined ? orb.hue : 200;
        const glow = orb.orbitGlow || 0;
        const bloom = orb.ringBloom || 0;
        const amp = orb.baseRadius || 0.5;
        const left = toScreen(-amp, orb.y);
        const right = toScreen(amp, orb.y);
        ctx.beginPath();
        ctx.moveTo(left.x, left.y);
        ctx.lineTo(right.x, right.y);
        strokeZeroBandRingBloom(hue, bloom);
        ctx.strokeStyle = `hsla(${hue.toFixed(0)}, 98%, ${(66 + glow * 14).toFixed(0)}%, ${(0.14 + glow * 0.52).toFixed(3)})`;
        ctx.lineWidth = 1.1 + glow * 1.6;
        ctx.stroke();

        ctx.fillStyle = `hsla(${hue.toFixed(0)}, 100%, 74%, ${(0.28 + glow * 0.55).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(left.x, left.y, 2.2 + glow * 1.3, 0, Math.PI * 2);
        ctx.arc(right.x, right.y, 2.2 + glow * 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (engine.apparatus === 'infinity') {
      for (const orb of engine.orbs) {
        const hue = orb.hue !== undefined ? orb.hue : 200;
        const glow = orb.orbitGlow || 0;
        const bloom = orb.ringBloom || 0;
        const ampX = orb.baseRadius || 0.45;
        const ampY = orb.ampY || 0.13;
        const cyOrb = orb.anchorY !== undefined ? orb.anchorY : orb.y;
        ctx.beginPath();
        const segs = 48;
        for (let k = 0; k <= segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          const pt = toScreen(Math.sin(a) * ampX, cyOrb + Math.sin(a * 2) * ampY);
          if (k === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        strokeZeroBandRingBloom(hue, bloom);
        ctx.strokeStyle = `hsla(${hue.toFixed(0)}, 98%, ${(66 + glow * 14).toFixed(0)}%, ${(0.11 + glow * 0.48).toFixed(3)})`;
        ctx.lineWidth = 1.0 + glow * 1.6;
        ctx.stroke();
      }
    } else if (engine.apparatus === 'gravity' || engine.apparatus === 'binary' || engine.apparatus === 'comet') {
      const tNow = performance.now() * 0.0005;
      const wellDist = engine.apparatus === 'binary' ? 0.36 : (engine.apparatus === 'comet' ? 0.56 : 0.46);
      const wellAng = engine.apparatus === 'binary' ? tNow : 0;
      const wellL = toScreen(-Math.cos(wellAng) * wellDist, -Math.sin(wellAng) * wellDist);
      const wellR = toScreen(Math.cos(wellAng) * wellDist, Math.sin(wellAng) * wellDist);
      for (const w of [wellL, wellR]) {
        const g = ctx.createRadialGradient(w.x, w.y, 1, w.x, w.y, 32);
        g.addColorStop(0, engine.apparatus === 'binary' ? 'rgba(251, 191, 36, 0.36)' : 'rgba(125, 211, 252, 0.26)');
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(w.x, w.y, 32, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const orb of engine.orbs) {
        const hue = orb.hue !== undefined ? orb.hue : 200;
        const glow = orb.orbitGlow || 0;
        const bloom = orb.ringBloom || 0;
        const rx = (orb.baseRadius || 0.5) * scale + bloom * 1.8;
        const ry = (orb.ry || 0.16) * scale + bloom * 1.2;
        const tilt = orb.tilt || 0;
        const cPt = toScreen(0, orb.anchorY !== undefined ? orb.anchorY : orb.y);
        ctx.save();
        ctx.translate(cPt.x, cPt.y);
        ctx.rotate(tilt);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        strokeZeroBandRingBloom(hue, bloom);
        ctx.strokeStyle = `hsla(${hue.toFixed(0)}, 98%, ${(66 + glow * 14).toFixed(0)}%, ${(0.11 + glow * 0.48).toFixed(3)})`;
        ctx.lineWidth = 1.0 + glow * 1.6;
        ctx.stroke();
        ctx.restore();
      }
    } else {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, scale * 0.42);
      g.addColorStop(0, 'rgba(56, 189, 248, 0.18)');
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, scale * 0.42, 0, Math.PI * 2);
      ctx.fill();
      for (const orb of engine.orbs) {
        const hue = orb.hue !== undefined ? orb.hue : 200;
        const glow = orb.orbitGlow || 0;
        const bloom = orb.ringBloom || 0;
        const amp = orb.baseRadius || 0.5;
        const y0 = orb.anchorY !== undefined ? orb.anchorY : orb.y;
        const left = toScreen(-amp, y0);
        const right = toScreen(amp, y0);
        ctx.beginPath();
        ctx.moveTo(left.x, left.y);
        ctx.lineTo(right.x, right.y);
        strokeZeroBandRingBloom(hue, bloom);
        ctx.strokeStyle = `hsla(${hue.toFixed(0)}, 98%, ${(66 + glow * 14).toFixed(0)}%, ${(0.09 + glow * 0.46).toFixed(3)})`;
        ctx.lineWidth = 1.0 + glow * 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawTriggerShape(shape, isSelected) {
    ctx.save();
    if (shape.muted) {
      ctx.globalAlpha = 0.26;
    }
    const glowBoost = (shape.muted ? 4 : 10) + shape.flash * 26;
    ctx.shadowColor = shape.color;
    ctx.shadowBlur = glowBoost;
    ctx.strokeStyle = shape.color;
    ctx.lineWidth = (isSelected ? 2.8 : 2.0) + shape.flash * 2.2;
    const fillAlpha = 0.05 + shape.flash * 0.20;

    if (shape.type === 'attractor' || shape.type === 'repeller') {
      const c = toScreen(shape.x, shape.y);
      const r = shape.radius * scale;
      const isAtt = shape.type === 'attractor';
      const phase = (performance.now() * 0.0012) % 1;

      const grad = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, r * 1.45);
      grad.addColorStop(0, hexToRgba(shape.color, 0.34 + shape.flash * 0.28));
      grad.addColorStop(0.55, hexToRgba(shape.color, 0.11 + shape.flash * 0.12));
      grad.addColorStop(1, hexToRgba(shape.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      for (let k = 0; k < 3; k++) {
        const p = (phase + k / 3) % 1;
        const ringR = isAtt ? r * (1.25 - p * 1.05) : r * (0.20 + p * 1.10);
        const alpha = Math.sin(p * Math.PI) * (0.45 + shape.flash * 0.35);
        ctx.beginPath();
        ctx.arc(c.x, c.y, Math.max(3, ringR), 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(shape.color, alpha);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(c.x, c.y, 6 + shape.flash * 3, 0, Math.PI * 2);
      ctx.fillStyle = isAtt ? '#fef3c7' : '#ffe4e6';
      ctx.fill();
      ctx.stroke();
    } else if (shape.type === 'circle') {
      const c = toScreen(shape.x, shape.y);
      const r = shape.radius * scale;
      // Quick, zero-banding silky Gaussian halo pulse right around the trigger ring on crossing!
      if (shape.flash > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.shadowColor = shape.color;
        ctx.shadowBlur = 16 + shape.flash * 26;
        ctx.strokeStyle = hexToRgba(shape.color, shape.flash * 0.42);
        ctx.lineWidth = 2.2 + shape.flash * 3.8;
        ctx.beginPath();
        ctx.arc(c.x, c.y, r + (1 - shape.flash) * 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(shape.color, fillAlpha);
      ctx.fill();
      ctx.stroke();
    } else if (shape.type === 'triangle') {
      const verts = window.PolyEngine.triangleVertices(shape).map(v => toScreen(v.x, v.y));
      ctx.beginPath();
      ctx.moveTo(verts[0].x, verts[0].y);
      ctx.lineTo(verts[1].x, verts[1].y);
      ctx.lineTo(verts[2].x, verts[2].y);
      ctx.closePath();
      ctx.fillStyle = hexToRgba(shape.color, fillAlpha);
      ctx.fill();
      ctx.stroke();
    } else if (shape.type === 'line') {
      const ep = window.PolyEngine.lineEndpoints(shape);
      const p1 = toScreen(ep.x1, ep.y1);
      const p2 = toScreen(ep.x2, ep.y2);
      const beamE = shape.beamEnergy || 0;

      // 1. Subdued, ZERO-banding Gaussian-blurred capsule glow (smoothly wraps both endcaps!)
      const shim = 0.90 + 0.10 * Math.sin(performance.now() * 0.018);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      // Single smooth Gaussian-blurred glow pass (no stepped/banded rings!)
      ctx.shadowColor = 'rgba(56, 189, 248, 0.9)';
      ctx.shadowBlur = (12 + beamE * 16) * shim;
      ctx.strokeStyle = `rgba(96, 195, 250, ${(0.24 + Math.min(0.42, beamE * 0.16)).toFixed(3)})`;
      ctx.lineWidth = 2.6 + Math.min(2.6, beamE * 1.1);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      // Gentle radial halo around top & bottom circular nodes (no harsh edges, no banding)
      const capR = (12 + Math.min(14, beamE * 7)) * shim;
      ctx.shadowBlur = 0;
      for (const cap of [p1, p2]) {
        const capGrad = ctx.createRadialGradient(cap.x, cap.y, 1, cap.x, cap.y, capR);
        capGrad.addColorStop(0, `rgba(186, 230, 253, ${(0.24 + Math.min(0.32, beamE * 0.14)).toFixed(3)})`);
        capGrad.addColorStop(0.5, `rgba(56, 189, 248, ${(0.10 + Math.min(0.18, beamE * 0.08)).toFixed(3)})`);
        capGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = capGrad;
        ctx.beginPath();
        ctx.arc(cap.x, cap.y, capR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 2. Refined luminous beam core
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineCap = 'round';
      ctx.shadowColor = shape.color;
      ctx.shadowBlur = 8 + Math.min(14, beamE * 7);
      ctx.lineWidth = 1.7 + Math.min(1.6, beamE * 0.7);
      ctx.stroke();

      if (beamE > 0.08) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = `rgba(224, 242, 254, ${Math.min(0.65, 0.14 + beamE * 0.22).toFixed(2)})`;
        ctx.lineWidth = 0.9 + Math.min(0.9, beamE * 0.35);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Natural, silky orb-colored light diffusion pushing along & blooming around the bar!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const hs of engine.axisHotspots) {
        if (hs.shapeId !== shape.id) continue;
        const t = hs.age / hs.maxAge;
        // Soft quick rise -> long natural exponential decay
        const fade = Math.min(1, t * 9) * Math.exp(-t * 2.8);
        const expand = 1 - Math.exp(-t * 5.0); // Color naturally diffuses outward along the bar!
        const hp = toScreen(hs.x, hs.y);
        const hue = hs.hue !== undefined ? hs.hue : 200;

        // Lush radial ambient bloom centered on the bar crossing
        ctx.shadowBlur = 0;
        const bleedR = (30 + expand * (42 + hs.vel * 38));
        const bleed = ctx.createRadialGradient(hp.x, hp.y, 1, hp.x, hp.y, bleedR);
        bleed.addColorStop(0, `hsla(${hue.toFixed(0)}, 100%, 82%, ${(fade * 0.65).toFixed(3)})`);
        bleed.addColorStop(0.35, `hsla(${hue.toFixed(0)}, 100%, 64%, ${(fade * 0.30).toFixed(3)})`);
        bleed.addColorStop(0.72, `hsla(${hue.toFixed(0)}, 100%, 54%, ${(fade * 0.08).toFixed(3)})`);
        bleed.addColorStop(1, `hsla(${hue.toFixed(0)}, 100%, 50%, 0)`);
        ctx.fillStyle = bleed;
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, bleedR, 0, Math.PI * 2);
        ctx.fill();

        // Seamless cosine-tapered color dye flowing up & down the bar with zero hard edges!
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const segHalf = 36 + expand * (62 + hs.vel * 56);
        const sx1 = hp.x - ux * segHalf;
        const sy1 = hp.y - uy * segHalf;
        const sx2 = hp.x + ux * segHalf;
        const sy2 = hp.y + uy * segHalf;
        const segGrad = ctx.createLinearGradient(sx1, sy1, sx2, sy2);
        segGrad.addColorStop(0.00, `hsla(${hue.toFixed(0)}, 100%, 62%, 0)`);
        segGrad.addColorStop(0.22, `hsla(${hue.toFixed(0)}, 100%, 68%, ${(fade * 0.38).toFixed(3)})`);
        segGrad.addColorStop(0.50, `hsla(${hue.toFixed(0)}, 100%, 82%, ${(fade * 0.92).toFixed(3)})`);
        segGrad.addColorStop(0.78, `hsla(${hue.toFixed(0)}, 100%, 68%, ${(fade * 0.38).toFixed(3)})`);
        segGrad.addColorStop(1.00, `hsla(${hue.toFixed(0)}, 100%, 62%, 0)`);

        ctx.shadowBlur = 0;
        ctx.strokeStyle = segGrad;
        ctx.lineWidth = 3.2 + fade * 4.2;
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();
      }
      ctx.restore();

      // Subdued glowing endcap terminals
      ctx.save();
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 7 + Math.min(8, beamE * 4);
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(p1.x, p1.y, 3.8 + Math.min(1.2, beamE * 0.4), 0, Math.PI * 2);
      ctx.arc(p2.x, p2.y, 3.8 + Math.min(1.2, beamE * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(p1.x, p1.y, 1.6, 0, Math.PI * 2);
      ctx.arc(p2.x, p2.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Holographic scale tick marks along Center Axis (toggleable with Log Scale & True Scale!)
      if (shape.label === 'Center Axis' && (engine.pitchMode === 'bar' || (engine.useLogScale && engine.apparatus !== 'orbit'))) {
        ctx.save();
        ctx.shadowBlur = 0;
        const energyLift = Math.min(0.22, beamE * 0.08);
        const nx = -(p2.y - p1.y);
        const ny = (p2.x - p1.x);
        const nlen = Math.hypot(nx, ny) || 1;
        const topPt = p1.y <= p2.y ? p1 : p2;
        const botPt = p1.y <= p2.y ? p2 : p1;

        if (engine.pitchMode === 'bar') {
          // True Scale holographic keyboard ruler: uses the EXACT same activeDegrees & inverse curve as engine.js!
          const intervals = window.PolyAudio.SCALES[engine.scaleName] || window.PolyAudio.SCALES['Natural Minor'];
          const sLen = intervals.length;
          const activeDegrees = engine.getTrueScaleDegrees();
          const maxIdx = Math.max(1, activeDegrees.length - 1);
          ctx.font = '600 9.5px Consolas, monospace';
          ctx.textAlign = 'left';

          for (let idx = 0; idx < activeDegrees.length; idx++) {
            const deg = activeDegrees[idx];
            const noteNorm = idx / maxIdx;
            const barFrac = engine.noteNormToBarFrac(noteNorm);
            const tx = botPt.x + (topPt.x - botPt.x) * barFrac;
            const ty = botPt.y + (topPt.y - botPt.y) * barFrac;
            const isRoot = (deg % sLen === 0);
            const tickHalf = isRoot ? 13 : 6;

            ctx.beginPath();
            ctx.moveTo(tx - (nx / nlen) * tickHalf, ty - (ny / nlen) * tickHalf);
            ctx.lineTo(tx + (nx / nlen) * tickHalf, ty + (ny / nlen) * tickHalf);
            ctx.strokeStyle = isRoot
              ? `rgba(224, 242, 254, ${(0.52 + energyLift).toFixed(2)})`
              : `rgba(125, 211, 252, ${(0.24 + energyLift * 0.6).toFixed(2)})`;
            ctx.lineWidth = isRoot ? 1.5 : 0.9;
            ctx.stroke();

            if (isRoot) {
              const m = window.PolyAudio.scaleDegreeToMidi(engine.rootMidi, engine.scaleName, deg);
              ctx.fillStyle = `rgba(186, 230, 253, ${(0.48 + energyLift).toFixed(2)})`;
              ctx.fillText(window.PolyAudio.midiToName(m), tx + 16, ty + 3);
            }
          }
        } else if (engine.useLogScale) {
          const tickCount = 16;
          for (let k = 0; k <= tickCount; k++) {
            const u = k / tickCount;
            const logU = engine.noteNormToBarFrac(u);
            const tx = botPt.x + (topPt.x - botPt.x) * logU;
            const ty = botPt.y + (topPt.y - botPt.y) * logU;
            const isMajor = (k % 4 === 0);
            const tickHalf = isMajor ? 10.5 : 5.5;
            ctx.beginPath();
            ctx.moveTo(tx - (nx / nlen) * tickHalf, ty - (ny / nlen) * tickHalf);
            ctx.lineTo(tx + (nx / nlen) * tickHalf, ty + (ny / nlen) * tickHalf);
            ctx.strokeStyle = isMajor
              ? `rgba(186, 230, 253, ${(0.34 + energyLift).toFixed(2)})`
              : `rgba(125, 211, 252, ${(0.24 + energyLift * 0.7).toFixed(2)})`;
            ctx.lineWidth = isMajor ? 1.3 : 1.0;
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // Labels only on extra user shapes & gravity nodes (hidden on Center Axis!)
    ctx.shadowBlur = 0;
    if (shape.label !== 'Center Axis') {
      const center = toScreen(shape.x, shape.y);
      ctx.fillStyle = isSelected ? '#ffffff' : 'rgba(226, 232, 240, 0.78)';
      ctx.font = '600 11px Inter, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      const tag = shape.soundMode === 'sample' && audio.hasSample(shape.id)
        ? `${shape.label} [WAV]`
        : shape.label;
      ctx.fillText(tag, center.x, center.y + (shape.isField ? -14 : 4));

      if (isSelected) {
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(center.x, center.y, shape.radius * scale + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Soft glowing locator pulse ring when selecting a node from the Nested Node Rail!
    if (shape.locatePulse > 0.01) {
      const center = toScreen(shape.x, shape.y);
      const t = 1 - shape.locatePulse;
      const baseR = shape.type === 'line' ? 28 : Math.max(22, shape.radius * scale);
      const ringR = baseR + t * 58;
      ctx.save();
      ctx.globalAlpha = shape.locatePulse * 0.9;
      ctx.strokeStyle = shape.color;
      ctx.shadowColor = shape.color;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.4 * shape.locatePulse;
      ctx.beginPath();
      ctx.arc(center.x, center.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawOrbs() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Shimmering stardust motes
    for (const d of engine.dust) {
      const t = d.age / d.maxAge;
      const p = toScreen(d.x, d.y);
      const twinkle = 0.65 + 0.35 * Math.sin(d.age * 24 + d.size * 10);
      ctx.globalAlpha = (1 - t) * (1 - t) * d.alpha * twinkle;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, d.size * (1 - t * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }

    for (const orb of engine.orbs) {
      const energy = orb.energy !== undefined ? orb.energy : 0.6;

      if (orb.trail.length > 1) {
        for (let i = 1; i < orb.trail.length; i++) {
          const seg = orb.trail[i];
          const p0 = toScreen(orb.trail[i - 1].x, orb.trail[i - 1].y);
          const p1 = toScreen(seg.x, seg.y);
          const frac = i / orb.trail.length;
          const segEnergy = seg.energy !== undefined ? seg.energy : energy;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = orb.color;
          ctx.globalAlpha = frac * frac * (0.14 + segEnergy * 0.76);
          ctx.lineWidth = (1.2 + frac * 3.0) * (0.65 + segEnergy * 0.55);
          ctx.stroke();
        }
      }

      const p = toScreen(orb.x, orb.y);
      const r = 4.8 + energy * 3.0 + orb.flash * 3.6;

      const auraR = r * (1.9 + energy * 1.8);
      const aura = ctx.createRadialGradient(p.x, p.y, r * 0.25, p.x, p.y, auraR);
      aura.addColorStop(0, orb.color);
      aura.addColorStop(0.45, orb.glowColor || orb.color);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.22 + energy * 0.65 + orb.flash * 0.25;
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(p.x, p.y, auraR, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.44 + energy * 0.56;
      ctx.shadowColor = orb.color;
      ctx.shadowBlur = 6 + energy * 20 + orb.flash * 18;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = orb.color;
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.38 + energy * 0.62;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * (0.40 + energy * 0.22), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      if (orb.harmonicOffsetDeg) {
        ctx.globalAlpha = 0.45 + energy * 0.45;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 4.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function hexToRgba(hex, alpha) {
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // =========================================================================
  // Main 60fps Animation & Sample-Accurate AudioContext-Locked Scheduler Loop
  // =========================================================================
  let lastFrameMs = performance.now();
  const clockAnchor = {
    valid: false,
    audioOrigin: 0,
    beatOrigin: 0,
    lastAudioNow: 0,
    stalledSec: 0,
    stallNotified: false
  };

  function reanchorAudioClock() {
    if (audio.ctx && audio.ctx.state === 'running') {
      clockAnchor.audioOrigin = audio.ctx.currentTime;
      clockAnchor.beatOrigin = engine.beatPos;
      clockAnchor.lastAudioNow = audio.ctx.currentTime;
      clockAnchor.stalledSec = 0;
      clockAnchor.valid = true;
    } else {
      clockAnchor.valid = false;
      clockAnchor.stalledSec = 0;
    }
  }

  const beatReadout = document.getElementById('beatReadout');
  const midiLogEl = document.getElementById('midiLog');
  const midiLed = document.getElementById('midiLed');
  const vuBar = document.getElementById('vuBar');
  const audioStateDot = document.getElementById('audioStateDot');
  let midiLedTimer = null;

  const unlockAudioOnce = () => {
    audio.unlockForTouch();
    audio.setBpm(engine.bpm);
  };
  window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
  window.addEventListener('touchstart', unlockAudioOnce, { passive: true });

  function renderMidiLog() {
    if (!midiLogEl) return;
    midiLogEl.innerHTML = engine.midiLog.slice(0, 6).map(m => `
      <div class="midi-row">
        <span style="color:#94a3b8">c${m.ch}</span>
        <span style="color:#f8fafc;font-weight:700">${m.note}</span>
        <span style="color:#7dd3fc">v${m.vel}</span>
        <span style="color:${m.color};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${m.source}</span>
      </div>
    `).join('');

    if (midiLed) {
      midiLed.classList.add('lit');
      clearTimeout(midiLedTimer);
      midiLedTimer = setTimeout(() => midiLed.classList.remove('lit'), 90);
    }
  }

  function tick(nowMs) {
    try {
      const rafDt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      const audioRunning = !!(audio.ctx && audio.ctx.state === 'running');
      const audioNow = audioRunning ? audio.ctx.currentTime : 0;

      // Drive engine step delta directly from AudioContext.currentTime when running & advancing
      // so beatPos and WebAudio scheduled times NEVER drift apart (0ms quantization flam!).
      // On PCs with no active audio output device (e.g. work PCs / RDP / muted audio driver),
      // AudioContext.state can report 'running' while currentTime stays stuck at 0 — detect
      // that stall after 120ms and fall back cleanly to rafDt so playback never freezes!
      let stepDt = rafDt;
      if (engine.playing && audioRunning) {
        if (!clockAnchor.valid) {
          if (audioNow > clockAnchor.lastAudioNow || clockAnchor.stalledSec === 0) {
            reanchorAudioClock();
            stepDt = 0.001;
          } else {
            // Audio hardware clock is still stalled — keep driving playback smoothly with rafDt
            stepDt = rafDt;
          }
        } else {
          const audioDt = audioNow - clockAnchor.lastAudioNow;
          if (audioDt > 0 && audioDt <= 0.12) {
            clockAnchor.stalledSec = 0;
            clockAnchor.stallNotified = false;
            stepDt = audioDt;
            clockAnchor.lastAudioNow = audioNow;
          } else if (audioDt === 0) {
            clockAnchor.stalledSec += rafDt;
            if (clockAnchor.stalledSec >= 0.12) {
              clockAnchor.valid = false;
              stepDt = rafDt;
              if (!clockAnchor.stallNotified) {
                clockAnchor.stallNotified = true;
                showToast('No active PC audio output detected — check speakers/headphones (running visual clock)');
              }
            } else {
              // High-refresh monitor sub-quantum frame: wait briefly for next audio quantum
              stepDt = 0;
            }
          } else {
            // Tab was backgrounded or resumed: re-anchor cleanly without a giant jump
            clockAnchor.stalledSec = 0;
            stepDt = Math.min(0.04, rafDt);
            clockAnchor.audioOrigin = audioNow - stepDt;
            clockAnchor.beatOrigin = engine.beatPos;
            clockAnchor.lastAudioNow = audioNow;
          }
        }
      } else {
        clockAnchor.valid = false;
        clockAnchor.stalledSec = 0;
      }

      // Step Pigments Multi-Source Modulators & apply stacked live modulation cleanly over base knob values
      const modFrame = modEngine.step(rafDt, engine.bpm, engine.playing);
      applyModulation(modFrame, rafDt);

      let triggeredAny = false;

      engine.step(stepDt, audioNow, (evt) => {
        audio.trigger(evt);
        fractal.registerHit(nowMs);
        modEngine.registerOrbHit();
        triggeredAny = true;
      }, clockAnchor);

      if (triggeredAny) renderMidiLog();
      updateModLiveVisuals();
      updateHarmonyLiveVisuals();
      updateCloudsAutoFreeze(rafDt);
      if (dockArt) dockArt.render(rafDt);

      const bar = Math.floor(engine.beatPos / 4) + 1;
      const beatInBar = Math.floor(engine.beatPos % 4) + 1;
      const sub = Math.floor(((engine.beatPos % 1) * 4)) + 1;
      beatReadout.textContent = `BAR ${String(bar).padStart(2, '0')}.${beatInBar}.${sub}`;

      if (audioStateDot) audioStateDot.classList.toggle('running', audioRunning);
      if (vuBar) {
        vuBar.style.width = `${Math.round(audio.getPeakLevel() * 100)}%`;
      }

      render(rafDt);
    } catch (err) {
      console.error('Polyrhythm frame error:', err);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // =========================================================================
  // 4-Tab Dock Switching & Hover-Help Ticker
  // =========================================================================
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');
  function activateTab(tabName) {
    tabBtns.forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
    tabPanels.forEach(p => p.classList.toggle('active', p.dataset.panel === tabName));
    if (dockArt) {
      dockArt.setTab(tabName);
      dockArt.resize();
    }
  }
  tabBtns.forEach(b => b.addEventListener('click', () => activateTab(b.dataset.tab)));

  const helpTicker = document.getElementById('helpTicker');
  const helpText = document.getElementById('helpText');
  const defaultHelp = 'Hover over any knob, mode, or tool for a quick explanation. Drag shapes directly on the stage!';

  function bindHoverHelp(root) {
    root.querySelectorAll('[data-help]').forEach(el => {
      if (el._helpBound) return;
      el._helpBound = true;
      el.addEventListener('mouseenter', () => {
        if (helpText) helpText.textContent = el.getAttribute('data-help');
        if (helpTicker) helpTicker.classList.add('active');
      });
      el.addEventListener('mouseleave', () => {
        if (helpText) helpText.textContent = defaultHelp;
        if (helpTicker) helpTicker.classList.remove('active');
      });
    });
  }

  // =========================================================================
  // Luminous Rotary Knobs Construction (All 4 Tabs!)
  // =========================================================================
  const K = {};
  const knobsApp = document.getElementById('knobsApparatus');
  const knobsNode = document.getElementById('knobsNode');
  const knobsHarmony = document.getElementById('knobsHarmony');
  const knobsRings = document.getElementById('knobsRings');
  const knobsClouds = document.getElementById('knobsClouds');
  const knobsRev = document.getElementById('knobsReverb');
  const knobsDel = document.getElementById('knobsDelay');

  // --- TAB 1: APPARATUS KNOBS ---
  K.orbs = new window.PolyKnob(knobsApp, {
    label: 'Orbs', min: 3, max: 18, step: 1, value: engine.orbCount, accent: '#38bdf8',
    format: v => String(Math.round(v)),
    help: 'Orbs / Pendulums: Number of moving voices (3–18). Fewer orbs stay sparse and spacious; more weave lush dense polyrhythms.',
    onInput: v => { engine.orbCount = Math.round(v); engine.rebuildOrbs(); renderOrbMidiGrid(); }
  });
  K.macroBars = new window.PolyKnob(knobsApp, {
    label: 'Macro Cycle', min: 8, max: 128, step: 8, value: engine.macroBars, accent: '#38bdf8',
    format: v => `${Math.round(v)} bars`,
    help: 'Macro Cycle: Total bars before all orbs mathematically realign in unison. Shorter evolves fast; longer unfolds slowly for hours.',
    onInput: v => { engine.macroBars = Math.round(v); }
  });
  K.phaseSpread = new window.PolyKnob(knobsApp, {
    label: 'Spread', min: 0.25, max: 2.0, step: 0.05, value: engine.phaseSpread, accent: '#38bdf8', modTargetId: 'phaseSpread',
    format: v => `${v.toFixed(2)}×`,
    help: 'Phase Spread: Controls how far apart orb speeds are. Lower values create lush rolling chords; higher values fan out into cascading polyrhythms.',
    onInput: v => { engine.phaseSpread = v; }
  });
  K.motionWarp = new window.PolyKnob(knobsApp, {
    label: 'Curve', min: -1, max: 1, step: 0.05, value: engine.motionWarp, bipolar: true, accent: '#38bdf8', modTargetId: 'motionWarp',
    format: v => {
      const p = Math.round(v * 100);
      return p === 0 ? 'Smooth' : (p > 0 ? `+${p}% Whip` : `${p}% Hover`);
    },
    help: 'Motion Curve: Reshapes swing acceleration — positive (+Whip) snaps faster across Center Axis; negative (-Hover) drifts softly across center.',
    onInput: v => { engine.motionWarp = v; }
  });
  K.harmony = new window.PolyKnob(knobsApp, {
    label: 'Harmony', min: 0, max: 1, step: 0.05, value: engine.consonanceWeight, accent: '#7dd3fc',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Harmony Focus: Weights orb pitches toward pleasant chord pillars (Root, 3rd, 5th, 7th) and reduces muddy 2nds/6ths when using 10–16 orbs.',
    onInput: v => { engine.consonanceWeight = v; engine.rebuildOrbVoicing(); renderOrbMidiGrid(); }
  });
  K.harmDrift = new window.PolyKnob(knobsApp, {
    label: 'Harm Drift', min: 0, max: 1, step: 0.05, value: engine.harmonicDrift, accent: '#a78bfa',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Harmonic Drift: 0% locks every orb strictly to its home note. Turning it up lets orbs drift onto consonant 3rds, 5ths, 7ths & 11ths (white halo ring).',
    onInput: v => {
      engine.harmonicDrift = v;
      if (v <= 0.005) engine.clearHarmonicDrift();
    }
  });
  K.slowDrift = new window.PolyKnob(knobsApp, {
    label: 'Slow Drift', min: 0, max: 1, step: 0.05, value: engine.evolutionDrift, accent: '#a78bfa', modTargetId: 'evolutionDrift',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Slow Drift: Organic multi-bar breathing on swing arc, staggered phase sway, note dynamics, and synth timbre warmth (0% = rigid precision).',
    onInput: v => { engine.evolutionDrift = v; }
  });
  K.tonalTilt = new window.PolyKnob(knobsApp, {
    label: 'Tonal Tilt', min: -1, max: 1, step: 0.05, value: engine.tonalTilt, bipolar: true, accent: '#38bdf8', modTargetId: 'tonalTilt',
    format: v => {
      const p = Math.round(v * 100);
      return p === 0 ? 'Balanced' : (p > 0 ? `+${p}% High` : `${p}% Bass`);
    },
    help: 'Tonal Tilt: Balances volume & MIDI velocity across the pitch register — tilt down (-Bass) to give lower bass notes more weight and tame rushing high notes; tilt up (+High) for sparkling top-note prominence!',
    onInput: v => { engine.tonalTilt = v; }
  });
  K.warmth = new window.PolyKnob(knobsApp, {
    label: 'Warmth', min: 0, max: 1, step: 0.02, value: audio.warmth, accent: '#fbbf24', modTargetId: 'warmth',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Analog Warmth: Parallel velvety tube/tape saturation and cozy low-mid body that glues everything together while keeping your highs crisp and sparkling.',
    onInput: v => audio.setWarmth(v)
  });

  // --- TAB 2: SELECTED NODE / HUMANIZE KNOBS ---
  K.nodeSize = new window.PolyKnob(knobsNode, {
    label: 'Size', min: 0.06, max: 0.90, step: 0.01, value: 0.74, accent: '#fbbf24',
    format: v => String(Math.round(v * 100)),
    help: 'Node Size / Field Radius: Scales the selected shape or gravity field (also scroll wheel over canvas).',
    onInput: v => { const s = engine.getSelectedShape(); if (s) s.radius = v; }
  });
  K.fieldStrength = new window.PolyKnob(knobsNode, {
    label: 'Strength', min: 0.1, max: 1.5, step: 0.05, value: 0.75, accent: '#fb7185', modTargetId: 'fieldStrength',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Gravity Strength: Controls how strongly this Attractor pulls/hovers orbs or how hard this Repeller pushes/whips them.',
    onInput: v => { const s = engine.getSelectedShape(); if (s) s.fieldStrength = v; }
  });
  K.nodeAngle = new window.PolyKnob(knobsNode, {
    label: 'Rotation', min: -3.1416, max: 3.1416, step: 0.05, value: Math.PI / 2, bipolar: true, accent: '#fbbf24',
    format: v => `${Math.round((v * 180) / Math.PI)}°`,
    help: 'Node Rotation: Rotates a trigger Line or Triangle (also Shift+Scroll over canvas).',
    onInput: v => { const s = engine.getSelectedShape(); if (s) s.angle = v; }
  });
  K.nodePitch = new window.PolyKnob(knobsNode, {
    label: 'Pitch Off', min: -24, max: 24, step: 1, value: 0, bipolar: true, accent: '#fbbf24',
    format: v => `${v >= 0 ? '+' : ''}${Math.round(v)} st`,
    help: 'Pitch Offset: Transposes notes generated by this specific trigger shape in semitones (-24 to +24).',
    onInput: v => { const s = engine.getSelectedShape(); if (s) s.pitchOffset = Math.round(v); }
  });
  K.randVol = new window.PolyKnob(knobsNode, {
    label: 'Vel Rand', min: 0, max: 1.0, step: 0.02, value: 0.14, accent: '#c084fc', modTargetId: 'randVol',
    format: v => `±${Math.round(v * 100)}%`,
    help: 'Velocity Randomize: Expressive dynamic humanization (0% = steady, 100% = whisper-soft ghost notes to crisp accents on both Audio and MIDI Out).',
    onInput: v => { const s = engine.getSelectedShape(); if (s) s.randVol = v; }
  });
  K.randPitch = new window.PolyKnob(knobsNode, {
    label: 'Pitch Rand', min: 0, max: 100, step: 1, value: 4, accent: '#c084fc', modTargetId: 'randPitch',
    format: v => `±${Math.round(v)} ct`,
    help: 'Pitch Randomize: Subtle analog micro-detuning in cents on each hit.',
    onInput: v => { const s = engine.getSelectedShape(); if (s) s.randPitch = Math.round(v); }
  });
  K.randTimbre = new window.PolyKnob(knobsNode, {
    label: 'Timbre Rand', min: 0, max: 1, step: 0.02, value: 0.22, accent: '#c084fc', modTargetId: 'randTimbre',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Timbre Randomize: Clearly varies tonal color per hit from dark velvety warmth to bright crystalline overtones/filter bloom across all 10 synth voices & samples.',
    onInput: v => { const s = engine.getSelectedShape(); if (s) s.randTimbre = v; }
  });

  // --- TAB 3: EVOLVING HARMONY, BREATH & ARTICULATION KNOBS ---
  K.harmEvolve = new window.PolyKnob(knobsHarmony, {
    label: 'Evolve', min: 0, max: 1, step: 0.02, value: engine.harmony ? engine.harmony.evolve : 0.35, accent: '#34d399', modTargetId: 'harmonyEvolve',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Progression Evolve: Gently re-voices and substitutes chords across cycles (0% = steady 4-chord loop; 35% = subtle lush voicings; 65%+ = endless hours-long harmonic journeys with Circle-of-Fifths key drift!).',
    onInput: v => { if (engine.harmony) engine.harmony.evolve = v; }
  });
  K.voiceLead = new window.PolyKnob(knobsHarmony, {
    label: 'Voice Lead', min: 0, max: 1, step: 0.02, value: engine.harmony ? engine.harmony.voiceLead : 0.65, accent: '#38bdf8',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Smooth Voice Leading: Locks bass to each new chord root while guiding mid & upper voices smoothly onto shared common tones (zero awkward pitch jumps between chords!).',
    onInput: v => { if (engine.harmony) engine.harmony.voiceLead = v; }
  });
  K.breath = new window.PolyKnob(knobsHarmony, {
    label: 'Breath', min: 0, max: 0.85, step: 0.02, value: engine.breath, accent: '#c084fc', modTargetId: 'breath',
    format: v => v <= 0.01 ? 'Full' : `${Math.round(v * 100)}% Rest`,
    help: 'Musical Breath (Sparsity): Adds poetic silent rests to dense crossings so phrases breathe naturally — keeps lower bass notes grounded while gently thinning busy high flurries!',
    onInput: v => { engine.breath = v; }
  });
  K.sustain = new window.PolyKnob(knobsHarmony, {
    label: 'Sustain', min: -1, max: 1, step: 0.05, value: engine.sustain, bipolar: true, accent: '#fbbf24', modTargetId: 'sustain',
    format: v => {
      const p = Math.round(v * 100);
      return p === 0 ? 'Natural' : (p > 0 ? `+${p}% Pedal` : `${p}% Pluck`);
    },
    help: 'Register Sustain / Articulation: Push up (+Pedal) so lower bass & mid notes ring into lush lingering pedals while highs stay crisp; pull down (-Pluck) for delicate, nimble droplets!',
    onInput: v => { engine.sustain = v; }
  });

  // --- TAB 5: RINGS SYMPATHETIC RESONATOR KNOBS (Mutable Instruments Rings MIT Map) ---
  K.rgSend = new window.PolyKnob(knobsRings, {
    label: 'Send', min: 0, max: 1, step: 0.02, value: audio.ringsParams.send, accent: '#f59e0b', modTargetId: 'ringsSend',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Rings Send: Feeds Polyrhythm notes into the Mutable Instruments Rings sympathetic string/modal resonator.',
    onInput: v => audio.setRingsParam('send', v)
  });
  K.rgStructure = new window.PolyKnob(knobsRings, {
    label: 'Structure', min: 0, max: 1, step: 0.02, value: audio.ringsParams.structure, accent: '#f59e0b', modTargetId: 'ringsStructure',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Rings Structure: Morphs sympathetic chord intervals from open 5ths/octaves (0%) -> lush 9th harp (50%) -> wide shimmering 11th/13th strings (100%).',
    onInput: v => audio.setRingsParam('structure', v)
  });
  K.rgBrightness = new window.PolyKnob(knobsRings, {
    label: 'Brightness', min: 0, max: 1, step: 0.02, value: audio.ringsParams.brightness, accent: '#fbbf24', modTargetId: 'ringsBrightness',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Rings Brightness: Shapes upper string harmonics and crystalline sheen from warm nylon to sparkling harp.',
    onInput: v => audio.setRingsParam('brightness', v)
  });
  K.rgDamping = new window.PolyKnob(knobsRings, {
    label: 'Damping', min: 0, max: 1, step: 0.02, value: audio.ringsParams.damping, accent: '#f59e0b', modTargetId: 'ringsDamping',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Rings Damping: Controls how long the sympathetic strings ring out after each note excites them.',
    onInput: v => audio.setRingsParam('damping', v)
  });
  K.rgPosition = new window.PolyKnob(knobsRings, {
    label: 'Position', min: 0, max: 1, step: 0.02, value: audio.ringsParams.position, accent: '#fbbf24', modTargetId: 'ringsPosition',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Rings Position: Moves the virtual strike/bow point along the sympathetic string, comb-shaping which overtones bloom.',
    onInput: v => audio.setRingsParam('position', v)
  });
  K.rgFeedback = new window.PolyKnob(knobsRings, {
    label: 'Feedback', min: 0, max: 0.85, step: 0.02, value: audio.ringsParams.feedback, accent: '#f59e0b', modTargetId: 'ringsFeedback',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Rings Feedback: Feeds the shimmering string resonance back through a stereo sympathetic cavity for lush sustained halos.',
    onInput: v => audio.setRingsParam('feedback', v)
  });

  // --- TAB 6: CLOUDS GRANULARIZER KNOBS (Mutable Instruments Clouds MIT Parameter Map) ---
  K.clSend = new window.PolyKnob(knobsClouds, {
    label: 'Send', min: 0, max: 1, step: 0.02, value: 0.28, accent: '#38bdf8', modTargetId: 'cloudsSend',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Clouds Send: Amount of Polyrhythm audio fed into the Mutable Instruments Clouds granularizer (dry_wet).',
    onInput: v => audio.setCloudsParam('send', v)
  });
  K.clPos = new window.PolyKnob(knobsClouds, {
    label: 'Position', min: 0, max: 1, step: 0.02, value: 0.35, accent: '#38bdf8', modTargetId: 'cloudsPosition',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Clouds Position: Scrubs where grains are sampled inside the 4-second live circular recording buffer.',
    onInput: v => audio.setCloudsParam('position', v)
  });
  K.clSize = new window.PolyKnob(knobsClouds, {
    label: 'Size', min: 0, max: 1, step: 0.02, value: 0.55, accent: '#38bdf8', modTargetId: 'cloudsSize',
    format: v => `${Math.round(55 + v * 420)} ms`,
    help: 'Clouds Size: Grain duration from crisp micro-particles (55 ms) up to lush overlapping ambient clouds (475 ms).',
    onInput: v => audio.setCloudsParam('size', v)
  });
  K.clPitch = new window.PolyKnob(knobsClouds, {
    label: 'Pitch', min: -24, max: 24, step: 1, value: 0, bipolar: true, accent: '#7dd3fc', modTargetId: 'cloudsPitch',
    format: v => `${v >= 0 ? '+' : ''}${Math.round(v)} st`,
    help: 'Clouds Pitch: Transposes grains from -24 to +24 semitones (+12 st gives classic celestial Clouds octave shimmer!).',
    onInput: v => {
      audio.setCloudsParam('pitch', Math.round(v));
      syncCloudsPitchPills(Math.round(v));
    }
  });
  K.clDensity = new window.PolyKnob(knobsClouds, {
    label: 'Density', min: 0, max: 1, step: 0.02, value: 0.55, accent: '#38bdf8', modTargetId: 'cloudsDensity',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Clouds Density: Controls grain spawn rate and cloud overlap thickness.',
    onInput: v => audio.setCloudsParam('density', v)
  });
  K.clTexture = new window.PolyKnob(knobsClouds, {
    label: 'Texture', min: 0, max: 1, step: 0.02, value: 0.62, accent: '#38bdf8', modTargetId: 'cloudsTexture',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Clouds Texture: Morphs grain envelope softness and diffuser brightness from warm velvet to crystalline air.',
    onInput: v => audio.setCloudsParam('texture', v)
  });
  K.clSpread = new window.PolyKnob(knobsClouds, {
    label: 'Spread', min: 0, max: 1, step: 0.02, value: 0.78, accent: '#7dd3fc', modTargetId: 'cloudsSpread',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Clouds Stereo Spread: Randomizes stereo panning width of each individual grain.',
    onInput: v => audio.setCloudsParam('spread', v)
  });
  K.clFeedback = new window.PolyKnob(knobsClouds, {
    label: 'Feedback', min: 0, max: 0.82, step: 0.02, value: 0.28, accent: '#38bdf8', modTargetId: 'cloudsFeedback',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Clouds Feedback: Feeds granularized output back into the live buffer for cascading shimmer tails.',
    onInput: v => audio.setCloudsParam('feedback', v)
  });

  // --- TAB 7: REVERB KNOBS (CloudSeedCore Map) ---
  K.revSend = new window.PolyKnob(knobsRev, {
    label: 'Send', min: 0, max: 1, step: 0.02, value: 0.45, accent: '#818cf8', modTargetId: 'reverbSend',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Reverb Send: Amount of signal sent from Polyrhythm into the CloudSeed-mapped algorithmic space reverb.',
    onInput: v => audio.setReverbParam('send', v)
  });
  K.revDecay = new window.PolyKnob(knobsRev, {
    label: 'Size / Decay', min: 0.6, max: 8.0, step: 0.2, value: 3.6, accent: '#818cf8',
    format: v => `${v.toFixed(1)} s`,
    help: 'Reverb Size / Decay: Tail length in seconds (0.6 s intimate room up to 8.0 s infinite cathedral).',
    onChange: v => audio.setReverbParam('decay', v)
  });
  K.revPreDelay = new window.PolyKnob(knobsRev, {
    label: 'Pre-Delay', min: 0, max: 140, step: 2, value: 18, accent: '#818cf8', modTargetId: 'reverbPreDelay',
    format: v => `${Math.round(v)} ms`,
    help: 'Pre-Delay: Brief gap before the reverb blooms so crisp note attacks stay clear and distinct.',
    onInput: v => audio.setReverbParam('preDelayMs', v)
  });
  K.revDamp = new window.PolyKnob(knobsRev, {
    label: 'Damping', min: 1000, max: 16000, step: 100, value: 5800, accent: '#818cf8', modTargetId: 'reverbDamp',
    format: v => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`,
    help: 'Hi-Cut Damping: Rolls off bright highs in the reverb tail for a warm, dark ambient wash.',
    onInput: v => audio.setReverbParam('dampingHz', v)
  });
  K.revLowCut = new window.PolyKnob(knobsRev, {
    label: 'Low-Cut', min: 20, max: 600, step: 10, value: 110, accent: '#818cf8', modTargetId: 'reverbLowCut',
    format: v => `${Math.round(v)} Hz`,
    help: 'Low-Cut Filter: Cleans sub-bass buildup out of the reverb tank so the C2 anchor stays tight.',
    onInput: v => audio.setReverbParam('lowCutHz', v)
  });
  K.revShimmer = new window.PolyKnob(knobsRev, {
    label: 'Air / Shim', min: 0, max: 1, step: 0.05, value: 0.25, accent: '#818cf8',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Air / Shimmer: Adds shimmering upper harmonic sheen into the diffuse space tail.',
    onChange: v => audio.setReverbParam('shimmer', v)
  });

  // --- TAB 8: DELAY KNOBS (signalsmith-dsp Dual-Period Morphing Map) ---
  K.delSend = new window.PolyKnob(knobsDel, {
    label: 'Send', min: 0, max: 0.9, step: 0.02, value: 0.26, accent: '#34d399', modTargetId: 'delaySend',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Delay Send: Amount of signal routed into the Signalsmith-mapped stereo/ping-pong delay.',
    onInput: v => audio.setDelayParam('send', v)
  });
  K.delMorph = new window.PolyKnob(knobsDel, {
    label: 'A↔B Morph', min: 0, max: 1, step: 0.02, value: 0.0, accent: '#38bdf8', modTargetId: 'delayMorph',
    format: v => v <= 0.02 ? 'Time A' : (v >= 0.98 ? 'Time B' : `${Math.round(v * 100)}% B`),
    help: 'Delay Period Morph (Modulatable!): Smoothly transitions between Time A (0%) and Time B (100%) using zero-warble X-Fade or analog Tape Glide! Route RND 3 or LFO 1 here!',
    onInput: v => audio.setDelayParam('morph', v)
  });
  K.delFeedback = new window.PolyKnob(knobsDel, {
    label: 'Feedback', min: 0, max: 0.88, step: 0.02, value: 0.38, accent: '#34d399', modTargetId: 'delayFeedback',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Delay Feedback: Number of repeating echoes (soft-capped safely at 88%).',
    onInput: v => audio.setDelayParam('feedback', v)
  });
  K.delDiffuse = new window.PolyKnob(knobsDel, {
    label: 'Diffuse', min: 0, max: 1, step: 0.02, value: 0.22, accent: '#38bdf8', modTargetId: 'delayDiffuse',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Signalsmith Allpass Diffuser: 4-stage cascaded allpass network that smears sharp echoes into velvety ambient clouds!',
    onInput: v => audio.setDelayParam('diffuse', v)
  });
  K.delTone = new window.PolyKnob(knobsDel, {
    label: 'Tone', min: 600, max: 14000, step: 100, value: 3600, accent: '#34d399', modTargetId: 'delayTone',
    format: v => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`,
    help: 'Delay Tone Filter: Analog lowpass filter inside the feedback loop so each echo melts darker.',
    onInput: v => audio.setDelayParam('toneHz', v)
  });
  K.delMod = new window.PolyKnob(knobsDel, {
    label: 'Tape Drift', min: 0, max: 1, step: 0.05, value: 0.20, accent: '#34d399', modTargetId: 'delayMod',
    format: v => `${Math.round(v * 100)}%`,
    help: 'Mod / Tape Drift: Subtle stereo LFO chorus wobble on the delay lines for lush analog width.',
    onInput: v => audio.setDelayParam('mod', v)
  });

  bindHoverHelp(document);

  // =========================================================================
  // Topbar, Modes, Presets, Zen Mode & Node Inspector Wiring
  // =========================================================================
  const btnPlay = document.getElementById('btnPlay');
  const btnReset = document.getElementById('btnReset');
  const btnTestAudio = document.getElementById('btnTestAudio');
  const btnZen = document.getElementById('btnZen');
  const bpmInput = document.getElementById('bpmInput');
  const quantizeSelect = document.getElementById('quantizeSelect');
  const quantStrength = document.getElementById('quantStrength');
  const quantStrengthVal = document.getElementById('quantStrengthVal');
  const scaleSelect = document.getElementById('scaleSelect');
  const rootSelect = document.getElementById('rootSelect');
  const presetSelect = document.getElementById('presetSelect');
  const modePills = document.querySelectorAll('#modePills .mode-pill');

  // Populate Scales & Roots
  Object.keys(window.PolyAudio.SCALES).forEach(name => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    if (name === engine.scaleName) opt.selected = true;
    scaleSelect.appendChild(opt);
  });

  window.PolyAudio.NOTE_NAMES.forEach((n, idx) => {
    const opt = document.createElement('option');
    opt.value = String(36 + idx);
    opt.textContent = n;
    if (36 + idx === engine.rootMidi) opt.selected = true;
    rootSelect.appendChild(opt);
  });

  // =========================================================================
  // Factory + Persistent User Presets (Save / Load / Delete / Export / Import)
  // =========================================================================
  const USER_PRESETS_KEY = 'polyrhythm_user_presets_v1';
  const btnSavePreset = document.getElementById('btnSavePreset');
  const btnDeletePreset = document.getElementById('btnDeletePreset');
  const presetModal = document.getElementById('presetModal');
  const presetNameInput = document.getElementById('presetNameInput');
  const btnConfirmSavePreset = document.getElementById('btnConfirmSavePreset');
  const btnCancelSavePreset = document.getElementById('btnCancelSavePreset');
  const btnExportPresetJson = document.getElementById('btnExportPresetJson');
  const btnImportPresetJson = document.getElementById('btnImportPresetJson');
  const presetImportInput = document.getElementById('presetImportInput');

  function loadUserPresets() {
    try {
      const raw = localStorage.getItem(USER_PRESETS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  let userPresets = loadUserPresets();

  function persistUserPresets() {
    try {
      localStorage.setItem(USER_PRESETS_KEY, JSON.stringify(userPresets));
    } catch (err) {
      showToast('Could not save to browser storage');
    }
  }

  function getAllPresets() {
    return [
      ...presets.map((p, i) => ({ ...p, _isUser: false, _key: `f:${i}` })),
      ...userPresets.map((p, i) => ({ ...p, _isUser: true, _userIdx: i, _key: `u:${i}` }))
    ];
  }

  function populatePresetSelect(selectKey) {
    presetSelect.innerHTML = '';
    const fGroup = document.createElement('optgroup');
    fGroup.label = 'Factory Presets';
    presets.forEach((p, idx) => {
      const opt = document.createElement('option');
      opt.value = `f:${idx}`;
      opt.textContent = p.name;
      fGroup.appendChild(opt);
    });
    presetSelect.appendChild(fGroup);

    if (userPresets.length) {
      const uGroup = document.createElement('optgroup');
      uGroup.label = 'Saved User Presets';
      userPresets.forEach((p, idx) => {
        const opt = document.createElement('option');
        opt.value = `u:${idx}`;
        opt.textContent = p.name;
        uGroup.appendChild(opt);
      });
      presetSelect.appendChild(uGroup);
    }

    if (selectKey) presetSelect.value = selectKey;
    if (btnDeletePreset) {
      btnDeletePreset.style.display = presetSelect.value.startsWith('u:') ? 'inline-block' : 'none';
    }
  }

  function captureCurrentPreset(name) {
    return {
      name: (name || 'Untitled Preset').trim(),
      apparatus: engine.apparatus,
      bpm: engine.bpm,
      quantizeGrid: engine.quantizeGrid,
      quantizeStrength: engine.quantizeStrength,
      rootMidi: engine.rootMidi,
      lowOctave: engine.lowOctave,
      highOctave: engine.highOctave,
      scaleName: engine.scaleName,
      pitchMode: engine.pitchMode,
      useLogScale: engine.useLogScale,
      orbCount: engine.orbCount,
      macroBars: engine.macroBars,
      phaseSpread: K.phaseSpread.value,
      motionWarp: K.motionWarp.value,
      consonanceWeight: engine.consonanceWeight,
      harmonicDrift: engine.harmonicDrift,
      evolutionDrift: K.slowDrift.value,
      tonalTilt: K.tonalTilt.value,
      breath: K.breath.value,
      sustain: K.sustain.value,
      warmth: K.warmth.value,
      harmony: engine.harmony ? engine.harmony.serialize() : null,
      orbChannels: engine.orbs.map(o => o.midiChannel || 1),
      orbNoteShifts: engine.orbs.map(o => o.noteShiftDeg || 0),
      shapes: engine.shapes.map(s => ({
        type: s.type,
        label: s.label,
        x: s.x,
        y: s.y,
        radius: s.radius,
        angle: s.angle,
        color: s.color,
        fieldStrength: s.fieldStrength,
        soundMode: s.soundMode === 'sample' ? 'synth' : s.soundMode,
        synthType: s.synthType,
        pitchOffset: s.pitchOffset,
        pitchTrackSample: s.pitchTrackSample,
        randVol: s.randVol,
        randPitch: s.randPitch,
        randTimbre: s.randTimbre,
        midiChannel: s.midiChannel,
        midiChannelOverride: !!s.midiChannelOverride,
        muted: !!s.muted
      })),
      pigmentsMod: modEngine.serialize(),
      rings: { ...audio.ringsParams, send: K.rgSend.value, structure: K.rgStructure.value, brightness: K.rgBrightness.value, damping: K.rgDamping.value, position: K.rgPosition.value, feedback: K.rgFeedback.value },
      clouds: { ...audio.cloudsParams, send: K.clSend.value, position: K.clPos.value, size: K.clSize.value, pitch: K.clPitch.value, density: K.clDensity.value, texture: K.clTexture.value, spread: K.clSpread.value, feedback: K.clFeedback.value },
      cloudsAutoFreeze: { enabled: cloudsAutoFreeze.enabled, waitPreset: cloudsAutoFreeze.waitPreset, holdPreset: cloudsAutoFreeze.holdPreset },
      reverb: { send: K.revSend.value, decay: K.revDecay.value, preDelayMs: K.revPreDelay.value, dampingHz: K.revDamp.value, lowCutHz: K.revLowCut.value, shimmer: K.revShimmer.value },
      delay:  {
        send: K.delSend.value,
        mode: audio.delayParams.mode,
        transition: audio.delayParams.transition || 'xfade',
        divL: audio.delayParams.divL,
        divR: audio.delayParams.divR,
        divBL: audio.delayParams.divBL || 1.5,
        divBR: audio.delayParams.divBR || 2.0,
        morph: K.delMorph.value,
        diffuse: K.delDiffuse.value,
        feedback: K.delFeedback.value,
        toneHz: K.delTone.value,
        mod: K.delMod.value
      }
    };
  }

  populatePresetSelect('f:0');

  function setApparatusMode(mode) {
    engine.apparatus = mode;
    modePills.forEach(p => p.classList.toggle('active', p.dataset.mode === mode));
    engine.loadDefaultLayoutForApparatus(mode);
    engine.rebuildOrbs();
    engine.resetPhase();
    reanchorAudioClock();
    syncNodeInspector();
    renderOrbMidiGrid();
  }

  modePills.forEach(pill => {
    pill.addEventListener('click', () => setApparatusMode(pill.dataset.mode));
  });

  function applyPresetObject(p, selectKey) {
    if (!p) return;
    if (selectKey) presetSelect.value = selectKey;
    if (btnDeletePreset) {
      btnDeletePreset.style.display = presetSelect.value.startsWith('u:') ? 'inline-block' : 'none';
    }

    engine.bpm = p.bpm || 112;
    bpmInput.value = String(engine.bpm);
    audio.setBpm(engine.bpm);

    engine.quantizeGrid = p.quantizeGrid || '1/128';
    quantizeSelect.value = engine.quantizeGrid;
    engine.quantizeStrength = p.quantizeStrength !== undefined ? p.quantizeStrength : 1.0;
    quantStrength.value = String(engine.quantizeStrength);
    quantStrengthVal.textContent = `${Math.round(engine.quantizeStrength * 100)}%`;

    engine.rootMidi = p.rootMidi || 36;
    rootSelect.value = String(engine.rootMidi);
    engine.setPitchRange(
      p.lowOctave !== undefined ? p.lowOctave : 2,
      p.highOctave !== undefined ? p.highOctave : 5.5
    );
    syncPitchRangeSelects();
    engine.scaleName = p.scaleName || 'Natural Minor';
    scaleSelect.value = engine.scaleName;
    audio.setMusicalKey(engine.getBottomMidi(), engine.scaleName);

    if (p.pitchMode !== undefined) {
      engine.pitchMode = p.pitchMode;
      const isBar = engine.pitchMode === 'bar';
      const bts = document.getElementById('btnTrueScale');
      if (bts) {
        bts.classList.toggle('active', isBar);
        bts.textContent = isBar ? 'True Scale: ON' : 'True Scale';
      }
    }
    if (p.useLogScale !== undefined) {
      engine.useLogScale = !!p.useLogScale;
      const bls = document.getElementById('btnLogScale');
      if (bls) {
        bls.classList.toggle('active', engine.useLogScale);
        bls.textContent = engine.useLogScale ? 'Log Scale' : 'Linear';
      }
    }

    engine.orbCount = p.orbCount || 12;
    engine.macroBars = p.macroBars || 32;
    engine.phaseSpread = p.phaseSpread !== undefined ? p.phaseSpread : 1.0;
    engine.motionWarp = p.motionWarp !== undefined ? p.motionWarp : 0.0;
    engine.consonanceWeight = p.consonanceWeight !== undefined ? p.consonanceWeight : 0.75;
    engine.harmonicDrift = p.harmonicDrift !== undefined ? p.harmonicDrift : 0.30;
    engine.evolutionDrift = p.evolutionDrift !== undefined ? p.evolutionDrift : 0.25;
    engine.tonalTilt = p.tonalTilt !== undefined ? p.tonalTilt : 0.0;
    engine.breath = p.breath !== undefined ? p.breath : 0.0;
    engine.sustain = p.sustain !== undefined ? p.sustain : 0.0;
    if (engine.harmony) {
      if (p.harmony) {
        engine.harmony.deserialize(p.harmony, engine.scaleName);
      } else {
        engine.harmony.enabled = false;
        engine.harmony.setScaleContext(engine.scaleName);
        engine.harmony.lastEventMsg = '';
      }
    }

    setApparatusMode(p.apparatus || 'pendulum');

    // Restore custom saved shapes/gravity fields OR factory Center Axis voice
    if (Array.isArray(p.shapes) && p.shapes.length) {
      engine.shapes = [];
      engine.nextShapeId = 1;
      for (const sd of p.shapes) {
        const added = engine.addShape(sd);
        added.muted = !!sd.muted;
        added.midiChannelOverride = !!sd.midiChannelOverride;
      }
      engine.selectedShapeId = engine.shapes[0].id;
    } else {
      const axis = engine.shapes[0];
      if (axis && p.synthType) axis.synthType = p.synthType;
    }

    if (Array.isArray(p.orbChannels)) {
      p.orbChannels.forEach((ch, i) => engine.setOrbChannel(i, ch));
    }
    if (Array.isArray(p.orbNoteShifts)) {
      p.orbNoteShifts.forEach((sh, i) => engine.setOrbNoteShift(i, sh));
    }

    // Update rotary knobs visually
    K.orbs.setValue(engine.orbCount, false);
    K.macroBars.setValue(engine.macroBars, false);
    K.phaseSpread.setValue(engine.phaseSpread, false);
    K.motionWarp.setValue(engine.motionWarp, false);
    K.harmony.setValue(engine.consonanceWeight, false);
    K.harmDrift.setValue(engine.harmonicDrift, false);
    K.slowDrift.setValue(engine.evolutionDrift, false);
    K.tonalTilt.setValue(engine.tonalTilt, false);
    K.breath.setValue(engine.breath, false);
    K.sustain.setValue(engine.sustain, false);
    if (engine.harmony) {
      K.harmEvolve.setValue(engine.harmony.evolve, false);
      K.voiceLead.setValue(engine.harmony.voiceLead, false);
    }
    if (p.warmth !== undefined) K.warmth.setValue(p.warmth, true);
    syncHarmonyControls();

    if (p.pigmentsMod) {
      modEngine.deserialize(p.pigmentsMod);
      refreshAllModUI();
    }

    if (p.rings) {
      if (ringsModeSelect && p.rings.mode) {
        ringsModeSelect.value = p.rings.mode;
        audio.setRingsParam('mode', p.rings.mode);
      }
      if (p.rings.keyLock !== undefined) {
        audio.setRingsParam('keyLock', !!p.rings.keyLock);
        if (btnRingsKeyLock) {
          btnRingsKeyLock.classList.toggle('active', !!p.rings.keyLock);
          btnRingsKeyLock.textContent = p.rings.keyLock ? 'Follow' : 'Drone';
        }
      }
      if (p.rings.polyphony !== undefined) {
        audio.setRingsParam('polyphony', p.rings.polyphony);
        if (btnRingsPoly) btnRingsPoly.textContent = `Poly: ${p.rings.polyphony}`;
      }
      if (p.rings.transpose !== undefined) {
        audio.setRingsParam('transpose', p.rings.transpose);
        ringsOctBtns.forEach(b => b.classList.toggle('active', parseInt(b.dataset.ringsOct, 10) === p.rings.transpose));
      }
      if (p.rings.send !== undefined) K.rgSend.setValue(p.rings.send, true);
      if (p.rings.structure !== undefined) K.rgStructure.setValue(p.rings.structure, true);
      if (p.rings.brightness !== undefined) K.rgBrightness.setValue(p.rings.brightness, true);
      if (p.rings.damping !== undefined) K.rgDamping.setValue(p.rings.damping, true);
      if (p.rings.position !== undefined) K.rgPosition.setValue(p.rings.position, true);
      if (p.rings.feedback !== undefined) K.rgFeedback.setValue(p.rings.feedback, true);
    }

    if (p.clouds) {
      if (p.clouds.send !== undefined) K.clSend.setValue(p.clouds.send, true);
      if (p.clouds.position !== undefined) K.clPos.setValue(p.clouds.position, true);
      if (p.clouds.size !== undefined) K.clSize.setValue(p.clouds.size, true);
      if (p.clouds.pitch !== undefined) { K.clPitch.setValue(p.clouds.pitch, true); syncCloudsPitchPills(p.clouds.pitch); }
      if (p.clouds.density !== undefined) K.clDensity.setValue(p.clouds.density, true);
      if (p.clouds.texture !== undefined) K.clTexture.setValue(p.clouds.texture, true);
      if (p.clouds.spread !== undefined) K.clSpread.setValue(p.clouds.spread, true);
      if (p.clouds.feedback !== undefined) K.clFeedback.setValue(p.clouds.feedback, true);
      if (p.clouds.freeze !== undefined) {
        setCloudsFreezeUI(!!p.clouds.freeze);
      }
    }
    if (p.cloudsAutoFreeze) {
      cloudsAutoFreeze.enabled = !!p.cloudsAutoFreeze.enabled;
      cloudsAutoFreeze.waitPreset = p.cloudsAutoFreeze.waitPreset || 'med';
      cloudsAutoFreeze.holdPreset = p.cloudsAutoFreeze.holdPreset || 'med';
      cloudsAutoFreeze.isHolding = false;
      cloudsAutoFreeze.timerSec = cloudsAutoFreeze.enabled ? pickAutoFreezeSec('wait') : 0;
      syncCloudsAutoFreezeUI();
    } else {
      cloudsAutoFreeze.enabled = false;
      cloudsAutoFreeze.isHolding = false;
      syncCloudsAutoFreezeUI();
    }

    // Reverb & Delay params
    if (p.reverb) {
      K.revSend.setValue(p.reverb.send, true);
      K.revDecay.setValue(p.reverb.decay, true);
      K.revPreDelay.setValue(p.reverb.preDelayMs, true);
      K.revDamp.setValue(p.reverb.dampingHz, true);
      K.revLowCut.setValue(p.reverb.lowCutHz, true);
      K.revShimmer.setValue(p.reverb.shimmer, true);
    }
    if (p.delay) {
      document.getElementById('delModeSelect').value = p.delay.mode;
      document.getElementById('delDivL').value = String(p.delay.divL);
      document.getElementById('delDivR').value = String(p.delay.divR);
      const trans = p.delay.transition || 'xfade';
      const divBL = p.delay.divBL !== undefined ? p.delay.divBL : 1.5;
      const divBR = p.delay.divBR !== undefined ? p.delay.divBR : 2.0;
      const elBL = document.getElementById('delDivBL');
      const elBR = document.getElementById('delDivBR');
      const elTr = document.getElementById('btnDelayTransition');
      if (elBL) elBL.value = String(divBL);
      if (elBR) elBR.value = String(divBR);
      if (elTr) {
        elTr.textContent = trans === 'glide' ? 'Glide' : 'X-Fade';
        elTr.classList.toggle('active', trans === 'xfade');
      }
      audio.setDelayParam('mode', p.delay.mode);
      audio.setDelayParam('transition', trans);
      audio.setDelayParam('divL', p.delay.divL);
      audio.setDelayParam('divR', p.delay.divR);
      audio.setDelayParam('divBL', divBL);
      audio.setDelayParam('divBR', divBR);
      K.delSend.setValue(p.delay.send, true);
      K.delMorph.setValue(p.delay.morph !== undefined ? p.delay.morph : 0.0, true);
      K.delDiffuse.setValue(p.delay.diffuse !== undefined ? p.delay.diffuse : 0.22, true);
      K.delFeedback.setValue(p.delay.feedback, true);
      K.delTone.setValue(p.delay.toneHz, true);
      K.delMod.setValue(p.delay.mod, true);
    }

    reanchorAudioClock();
    syncNodeInspector();
    renderOrbMidiGrid();
    showToast(`Preset: ${p.name}`);
  }

  function applyPresetByKey(key) {
    const all = getAllPresets();
    const found = all.find(x => x._key === key);
    if (found) applyPresetObject(found, key);
  }

  presetSelect.addEventListener('change', () => applyPresetByKey(presetSelect.value));
  document.getElementById('btnPrevPreset').addEventListener('click', () => {
    const all = getAllPresets();
    const idx = all.findIndex(x => x._key === presetSelect.value);
    const next = all[(idx - 1 + all.length) % all.length];
    if (next) applyPresetObject(next, next._key);
  });
  document.getElementById('btnNextPreset').addEventListener('click', () => {
    const all = getAllPresets();
    const idx = all.findIndex(x => x._key === presetSelect.value);
    const next = all[(idx + 1) % all.length];
    if (next) applyPresetObject(next, next._key);
  });

  function openSavePresetModal() {
    if (!presetModal) return;
    const all = getAllPresets();
    const cur = all.find(x => x._key === presetSelect.value);
    presetNameInput.value = cur && cur._isUser ? cur.name : `${engine.apparatus.charAt(0).toUpperCase() + engine.apparatus.slice(1)} Drift ${userPresets.length + 1}`;
    presetModal.classList.add('open');
    setTimeout(() => { presetNameInput.focus(); presetNameInput.select(); }, 30);
  }
  function closeSavePresetModal() {
    if (presetModal) presetModal.classList.remove('open');
  }

  if (btnSavePreset) btnSavePreset.addEventListener('click', openSavePresetModal);
  if (btnCancelSavePreset) btnCancelSavePreset.addEventListener('click', closeSavePresetModal);
  if (presetModal) {
    presetModal.addEventListener('click', (e) => { if (e.target === presetModal) closeSavePresetModal(); });
  }
  if (btnConfirmSavePreset) {
    btnConfirmSavePreset.addEventListener('click', () => {
      const name = presetNameInput.value.trim() || `Custom ${userPresets.length + 1}`;
      const snap = captureCurrentPreset(name);
      const existingIdx = userPresets.findIndex(u => u.name.toLowerCase() === name.toLowerCase());
      let savedIdx;
      if (existingIdx >= 0) {
        userPresets[existingIdx] = snap;
        savedIdx = existingIdx;
      } else {
        userPresets.push(snap);
        savedIdx = userPresets.length - 1;
      }
      persistUserPresets();
      populatePresetSelect(`u:${savedIdx}`);
      closeSavePresetModal();
      showToast(`Saved preset "${name}"`);
    });
  }
  if (presetNameInput) {
    presetNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && btnConfirmSavePreset) btnConfirmSavePreset.click();
      if (e.key === 'Escape') closeSavePresetModal();
    });
  }
  if (btnDeletePreset) {
    btnDeletePreset.addEventListener('click', () => {
      if (!presetSelect.value.startsWith('u:')) return;
      const idx = parseInt(presetSelect.value.slice(2), 10);
      if (isNaN(idx) || !userPresets[idx]) return;
      const removed = userPresets.splice(idx, 1)[0];
      persistUserPresets();
      populatePresetSelect('f:0');
      showToast(`Deleted preset "${removed.name}"`);
    });
  }
  if (btnExportPresetJson) {
    btnExportPresetJson.addEventListener('click', () => {
      const name = presetNameInput.value.trim() || 'Polyrhythm_Preset';
      const snap = captureCurrentPreset(name);
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${name.replace(/[^a-z0-9_-]/gi, '_')}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      showToast(`Exported "${a.download}"`);
    });
  }
  if (btnImportPresetJson && presetImportInput) {
    btnImportPresetJson.addEventListener('click', () => {
      presetImportInput.value = '';
      presetImportInput.click();
    });
    presetImportInput.addEventListener('change', async () => {
      const file = presetImportInput.files && presetImportInput.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON');
        parsed.name = parsed.name || file.name.replace(/\.json$/i, '');
        userPresets.push(parsed);
        persistUserPresets();
        const key = `u:${userPresets.length - 1}`;
        populatePresetSelect(key);
        applyPresetObject(parsed, key);
        closeSavePresetModal();
      } catch (err) {
        showToast(`Import failed: ${err.message}`);
      }
    });
  }

  // =========================================================================
  // Smart Musical Randomizer (Curated Relaxing Ranges + Section Rolls + Locks)
  // =========================================================================
  const btnRandomize = document.getElementById('btnRandomize');
  const btnRandMenu = document.getElementById('btnRandMenu');
  const randPopover = document.getElementById('randPopover');
  const chkRandLockBpm = document.getElementById('chkRandLockBpm');
  const chkRandLockKey = document.getElementById('chkRandLockKey');

  const randPick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const randRange = (a, b) => a + Math.random() * (b - a);

  function smartRandomize(scope) {
    const lockBpm = !!(chkRandLockBpm && chkRandLockBpm.checked);
    const lockKey = !!(chkRandLockKey && chkRandLockKey.checked);

    const LUSH_SCALES = [
      'Major 9 (Lush)', 'Major 9 (Lush)',
      'Minor 9 (Lush)', 'Minor 9 (Lush)',
      'Minor 11 (Dream)', 'Minor 11 (Dream)',
      'Lydian 9 (Lush)', 'Lydian 9 (Lush)',
      'Dorian 9 (Velvet)', 'Dorian 9 (Velvet)',
      'Major 6/9 (Warm)', 'Sus2 / 9 (Open)', 'Sus4 / 11 (Float)',
      'Major Add9 (Pure)', 'Minor Add9 (Deep)',
      'Natural Minor', 'Dorian', 'Lydian', 'Major',
      'Pentatonic Maj', 'Pentatonic Min', 'Kumoi', 'Hirajoshi'
    ];
    const LUSH_VOICES = [
      'warmfm', 'feltpiano', 'lush', 'prophet', 'bowedcello',
      'airflute', 'glassbow', 'koto', 'nylon', 'kalimba',
      'handpan', 'starbell', 'celesta'
    ];
    const MODES = ['pendulum', 'gravity', 'binary', 'vortex', 'comet', 'infinity', 'orbit', 'wave'];

    if (scope === 'full' || scope === 'motion') {
      if (!lockBpm) {
        const bpm = Math.round(randRange(76, 126));
        engine.bpm = bpm;
        bpmInput.value = String(bpm);
        audio.setBpm(bpm);
      }
      if (!lockKey) {
        const root = 36 + Math.floor(Math.random() * 12);
        const sc = randPick(LUSH_SCALES);
        engine.rootMidi = root;
        engine.scaleName = sc;
        rootSelect.value = String(root);
        scaleSelect.value = sc;
        audio.setMusicalKey(root, sc);
      }

      const mode = randPick(MODES);
      const prevVoice = engine.shapes[0] ? engine.shapes[0].synthType : 'warmfm';
      engine.orbCount = Math.round(randRange(7, 14));
      engine.macroBars = randPick([16, 24, 32, 48, 64]);
      engine.phaseSpread = parseFloat(randRange(0.70, 1.45).toFixed(2));
      engine.motionWarp = parseFloat(randRange(-0.45, 0.55).toFixed(2));
      engine.consonanceWeight = parseFloat(randRange(0.55, 0.90).toFixed(2));
      engine.harmonicDrift = parseFloat(randRange(0.0, 0.40).toFixed(2));
      engine.evolutionDrift = parseFloat(randRange(0.10, 0.55).toFixed(2));
      engine.tonalTilt = parseFloat(randRange(-0.35, 0.20).toFixed(2));
      engine.breath = parseFloat((Math.random() < 0.72 ? randRange(0.08, 0.34) : 0.0).toFixed(2));
      engine.sustain = parseFloat(randRange(-0.20, 0.55).toFixed(2));

      if (engine.harmony) {
        const useProg = Math.random() < 0.68;
        engine.harmony.enabled = useProg;
        if (useProg) {
          const lanes = Object.keys(window.PolyHarmony.PROGRESSION_LANES);
          engine.harmony.setLane(randPick(lanes), engine.scaleName);
          engine.harmony.stepBars = randPick([4, 8, 8, 16]);
          engine.harmony.evolve = parseFloat(randRange(0.24, 0.72).toFixed(2));
          engine.harmony.voiceLead = parseFloat(randRange(0.55, 0.85).toFixed(2));
        } else {
          engine.harmony.setScaleContext(engine.scaleName);
        }
      }

      setApparatusMode(mode);
      if (engine.shapes[0]) engine.shapes[0].synthType = prevVoice;

      // 35% chance to drop a tasteful off-axis Attractor or Repeller for extra kinetic magic!
      if (Math.random() < 0.35) {
        const side = Math.random() < 0.5 ? -1 : 1;
        engine.addShape({
          type: Math.random() < 0.6 ? 'attractor' : 'repeller',
          x: side * randRange(0.24, 0.52),
          y: randRange(-0.35, 0.35),
          radius: parseFloat(randRange(0.20, 0.32).toFixed(2)),
          fieldStrength: parseFloat(randRange(0.55, 1.05).toFixed(2))
        });
        engine.selectedShapeId = engine.shapes[0].id;
      }

      K.orbs.setValue(engine.orbCount, false);
      K.macroBars.setValue(engine.macroBars, false);
      K.phaseSpread.setValue(engine.phaseSpread, false);
      K.motionWarp.setValue(engine.motionWarp, false);
      K.harmony.setValue(engine.consonanceWeight, false);
      K.harmDrift.setValue(engine.harmonicDrift, false);
      K.slowDrift.setValue(engine.evolutionDrift, false);
      K.tonalTilt.setValue(engine.tonalTilt, false);
      K.breath.setValue(engine.breath, false);
      K.sustain.setValue(engine.sustain, false);
      if (engine.harmony) {
        K.harmEvolve.setValue(engine.harmony.evolve, false);
        K.voiceLead.setValue(engine.harmony.voiceLead, false);
      }
      syncHarmonyControls();
    }

    if (scope === 'full' || scope === 'sound') {
      const voice = randPick(LUSH_VOICES);
      const axis = engine.shapes[0];
      if (axis) {
        axis.soundMode = 'synth';
        axis.synthType = voice;
        axis.randVol = parseFloat(randRange(0.14, 0.48).toFixed(2));
        axis.randPitch = Math.round(randRange(2, 10));
        axis.randTimbre = parseFloat(randRange(0.18, 0.55).toFixed(2));
      }

      K.warmth.setValue(parseFloat(randRange(0.16, 0.48).toFixed(2)), true);

      // Tasteful Rings (35% chance of pure clean NO Rings patch!)
      const rMode = randPick(['sympathetic', 'modal', 'inharmonic', 'shimmer', 'fmvoice', 'quantized']);
      if (ringsModeSelect) ringsModeSelect.value = rMode;
      audio.setRingsParam('mode', rMode);
      const useRings = Math.random() > 0.35;
      K.rgSend.setValue(useRings ? parseFloat(randRange(0.18, 0.54).toFixed(2)) : 0.0, true);
      K.rgStructure.setValue(parseFloat(randRange(0.20, 0.80).toFixed(2)), true);
      K.rgBrightness.setValue(parseFloat(randRange(0.42, 0.82).toFixed(2)), true);
      K.rgDamping.setValue(parseFloat(randRange(0.48, 0.82).toFixed(2)), true);
      K.rgPosition.setValue(parseFloat(randRange(0.18, 0.78).toFixed(2)), true);
      K.rgFeedback.setValue(parseFloat(randRange(0.12, 0.46).toFixed(2)), true);

      // Tasteful Clouds
      const clPitch = randPick([0, 0, 0, 12, 7, -12]);
      K.clSend.setValue(parseFloat(randRange(0.14, 0.42).toFixed(2)), true);
      K.clPos.setValue(parseFloat(randRange(0.15, 0.75).toFixed(2)), true);
      K.clSize.setValue(parseFloat(randRange(0.35, 0.80).toFixed(2)), true);
      K.clPitch.setValue(clPitch, true);
      syncCloudsPitchPills(clPitch);
      K.clDensity.setValue(parseFloat(randRange(0.35, 0.75).toFixed(2)), true);
      K.clTexture.setValue(parseFloat(randRange(0.45, 0.85).toFixed(2)), true);
      K.clFeedback.setValue(parseFloat(randRange(0.12, 0.44).toFixed(2)), true);

      // Tasteful Reverb & Delay
      K.revSend.setValue(parseFloat(randRange(0.34, 0.68).toFixed(2)), true);
      K.revDecay.setValue(parseFloat(randRange(2.6, 6.4).toFixed(1)), true);
      K.revDamp.setValue(Math.round(randRange(3400, 9200) / 100) * 100, true);
      K.revShimmer.setValue(parseFloat(randRange(0.15, 0.55).toFixed(2)), true);

      const dMode = randPick(['pingpong', 'stereo']);
      const dL = randPick([0.5, 0.75, 1.0]);
      const dR = randPick([0.5, 0.75, 1.0, 1.5]);
      document.getElementById('delModeSelect').value = dMode;
      document.getElementById('delDivL').value = String(dL);
      document.getElementById('delDivR').value = String(dR);
      audio.setDelayParam('mode', dMode);
      audio.setDelayParam('divL', dL);
      audio.setDelayParam('divR', dR);
      K.delSend.setValue(parseFloat(randRange(0.14, 0.36).toFixed(2)), true);
      K.delFeedback.setValue(parseFloat(randRange(0.24, 0.52).toFixed(2)), true);
      K.delTone.setValue(Math.round(randRange(2200, 6200) / 100) * 100, true);
    }

    if (scope === 'full' || scope === 'mod') {
      modEngine.clearAllRoutes();
      const SAFE_MOD_TARGETS = [
        'ringsBrightness', 'ringsStructure', 'ringsSend', 'ringsFeedback',
        'cloudsPosition', 'cloudsTexture', 'cloudsSize', 'cloudsSend',
        'reverbDamp', 'reverbSend', 'delayTone', 'delayFeedback', 'delayMorph', 'delayDiffuse',
        'motionWarp', 'evolutionDrift', 'tonalTilt', 'warmth', 'randTimbre',
        'breath', 'sustain', 'harmonyEvolve'
      ];
      const used = new Set();
      const pickUniqueTgt = () => {
        for (let tries = 0; tries < 12; tries++) {
          const t = randPick(SAFE_MOD_TARGETS);
          if (!used.has(t)) { used.add(t); return t; }
        }
        return 'ringsBrightness';
      };

      // Assign 3 tasteful slow ambient Pigments routes across LFO 1, LFO 2, RND 1-3, and DENSITY
      const srcPool = ['lfo1', 'lfo2', 'rnd1', 'rnd2', 'rnd3', 'density'];
      for (let i = 0; i < 3; i++) {
        const sId = randPick(srcPool);
        const src = modEngine.getSource(sId);
        if (src) {
          src.enabled = true;
          if (src.kind === 'lfo') {
            src.divIndex = randPick([0, 1, 2, 3, 4]); // slow musical 4 Bar .. 1/2
            src.wave = randPick(['sine', 'tri']);
          } else if (src.kind === 'rnd') {
            src.rateHz = parseFloat((0.008 * Math.pow(80, Math.random())).toFixed(3));
            src.slew = parseFloat(randRange(0.35, 0.85).toFixed(2));
          }
        }
        const depth = (Math.random() < 0.7 ? 1 : -1) * parseFloat(randRange(0.18, 0.44).toFixed(2));
        modEngine.setRouteDepth(sId, pickUniqueTgt(), depth);
      }
      if (engine.shapes.some(s => s.isField)) {
        modEngine.setRouteDepth('lfo2', 'orbitFields', 0.35);
      }
      refreshAllModUI();
    }

    syncPitchRangeSelects();
    syncNodeInspector();
    renderOrbMidiGrid();
    const labelMap = { full: 'Cosmic Roll', motion: 'Motion Rolled', sound: 'Sound & FX Rolled', mod: 'Mod Routes Rolled' };
    showToast(`🎲 ${labelMap[scope] || 'Randomized'}!`);
  }

  if (btnRandomize) {
    btnRandomize.addEventListener('click', () => {
      if (randPopover) randPopover.classList.remove('open');
      smartRandomize('full');
    });
  }
  if (btnRandMenu && randPopover) {
    btnRandMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      randPopover.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
      if (!randPopover.contains(e.target) && e.target !== btnRandMenu) {
        randPopover.classList.remove('open');
      }
    });
    randPopover.querySelectorAll('[data-rand]').forEach(btn => {
      btn.addEventListener('click', () => {
        randPopover.classList.remove('open');
        smartRandomize(btn.getAttribute('data-rand'));
      });
    });
  }

  btnPlay.addEventListener('click', () => {
    audio.unlockForTouch();
    audio.setBpm(engine.bpm);
    engine.playing = !engine.playing;
    if (engine.playing) {
      reanchorAudioClock();
    } else {
      clockAnchor.valid = false;
    }
    btnPlay.textContent = engine.playing ? 'Pause' : 'Play';
    btnPlay.classList.toggle('playing', engine.playing);
  });

  btnReset.addEventListener('click', () => {
    engine.resetPhase();
    reanchorAudioClock();
  });
  btnTestAudio.addEventListener('click', () => audio.playTestChime());

  function toggleZenMode() {
    stageRoot.classList.toggle('zen-mode');
    const isZen = stageRoot.classList.contains('zen-mode');
    btnZen.classList.toggle('active', isZen);
    btnZen.textContent = isZen ? 'HUD' : 'Zen';
    updateStageCenter();
  }
  btnZen.addEventListener('click', toggleZenMode);

  // Separate Toggle: Orb Notes (Default) vs. True Scale (Bar Keyboard Mode!)
  const btnTrueScale = document.getElementById('btnTrueScale');
  if (btnTrueScale) {
    btnTrueScale.addEventListener('click', () => {
      engine.pitchMode = engine.pitchMode === 'orb' ? 'bar' : 'orb';
      const isBar = engine.pitchMode === 'bar';
      btnTrueScale.classList.toggle('active', isBar);
      btnTrueScale.textContent = isBar ? 'True Scale: ON' : 'True Scale';
      showToast(isBar
        ? 'True Scale ON — Center Axis is now a full quantized keyboard!'
        : 'Orb Notes Mode — Each orb plays its assigned harmonic voice');
    });
  }

  // Toggleable Faint Log Scale (both logarithmic pitch weighting AND axis ticks!)
  const btnLogScale = document.getElementById('btnLogScale');
  if (btnLogScale) {
    btnLogScale.addEventListener('click', () => {
      engine.useLogScale = !engine.useLogScale;
      btnLogScale.classList.toggle('active', engine.useLogScale);
      btnLogScale.textContent = engine.useLogScale ? 'Log Scale' : 'Linear';
      engine.rebuildOrbVoicing();
      renderOrbMidiGrid();
      showToast(engine.useLogScale
        ? 'Logarithmic Scale ON — wide bass spacing & faint axis ticks'
        : 'Logarithmic Scale OFF — clean bar & linear pitch spacing');
    });
  }

  bpmInput.addEventListener('input', () => {
    const v = Math.max(30, Math.min(240, parseFloat(bpmInput.value) || 112));
    engine.bpm = v;
    audio.setBpm(v);
    reanchorAudioClock();
  });

  quantizeSelect.addEventListener('change', () => { engine.quantizeGrid = quantizeSelect.value; });
  quantStrength.addEventListener('input', () => {
    engine.quantizeStrength = parseFloat(quantStrength.value);
    quantStrengthVal.textContent = `${Math.round(engine.quantizeStrength * 100)}%`;
  });

  scaleSelect.addEventListener('change', () => {
    engine.scaleName = scaleSelect.value;
    engine.rebuildOrbVoicing();
    if (engine.harmony) {
      engine.harmony.setScaleContext(engine.scaleName);
    }
    syncAudioKeyToHarmony();
    renderOrbMidiGrid();
    renderHarmonyLane();
  });
  rootSelect.addEventListener('change', () => {
    engine.rootMidi = parseInt(rootSelect.value, 10);
    engine.rebuildOrbVoicing();
    syncPitchRangeSelects();
    syncAudioKeyToHarmony();
    renderOrbMidiGrid();
    renderHarmonyLane();
  });

  // Axis Pitch Range Selectors (Bottom Octave 1..6 -> Top Octave 2..8, showing live key-matched note names!)
  const rangeLowOct = document.getElementById('rangeLowOct');
  const rangeHighOct = document.getElementById('rangeHighOct');

  function syncPitchRangeSelects() {
    const noteName = window.PolyAudio.NOTE_NAMES[((engine.rootMidi % 12) + 12) % 12] || 'C';
    if (rangeLowOct) {
      rangeLowOct.innerHTML = [1, 2, 3, 4, 5, 6].map(oct =>
        `<option value="${oct}" ${engine.lowOctave === oct ? 'selected' : ''}>${noteName}${oct}</option>`
      ).join('');
    }
    if (rangeHighOct) {
      const highChoices = [2, 3, 4, 5, 5.5, 6, 7, 8];
      rangeHighOct.innerHTML = highChoices.map(oct => {
        let lbl;
        if (oct === 5.5) {
          const mid = Math.min(114, (2 + 1) * 12 + (((engine.rootMidi % 12) + 12) % 12) + 42);
          lbl = `${window.PolyAudio.midiToName(mid)} (Def)`;
        } else {
          lbl = `${noteName}${oct}`;
        }
        return `<option value="${oct}" ${Math.abs(engine.highOctave - oct) < 0.01 ? 'selected' : ''}>${lbl}</option>`;
      }).join('');
    }
  }

  if (rangeLowOct) {
    rangeLowOct.addEventListener('change', () => {
      const lo = parseFloat(rangeLowOct.value) || 2;
      let hi = engine.highOctave;
      if (hi - lo < 1.0) hi = Math.min(8, Math.ceil(lo + 1));
      engine.setPitchRange(lo, hi);
      syncPitchRangeSelects();
      syncAudioKeyToHarmony();
      renderOrbMidiGrid();
      renderHarmonyLane();
      const topLbl = rangeHighOct ? rangeHighOct.options[rangeHighOct.selectedIndex]?.textContent : '';
      const botLbl = rangeLowOct.options[rangeLowOct.selectedIndex]?.textContent || '';
      showToast(`Axis Range: ${botLbl} → ${topLbl}`);
    });
  }
  if (rangeHighOct) {
    rangeHighOct.addEventListener('change', () => {
      const hi = parseFloat(rangeHighOct.value) || 5.5;
      let lo = engine.lowOctave;
      if (hi - lo < 1.0) lo = Math.max(1, Math.floor(hi - 1));
      engine.setPitchRange(lo, hi);
      syncPitchRangeSelects();
      syncAudioKeyToHarmony();
      renderOrbMidiGrid();
      renderHarmonyLane();
      const topLbl = rangeHighOct.options[rangeHighOct.selectedIndex]?.textContent || '';
      const botLbl = rangeLowOct ? rangeLowOct.options[rangeLowOct.selectedIndex]?.textContent : '';
      showToast(`Axis Range: ${botLbl} → ${topLbl}`);
    });
  }

  // =========================================================================
  // Evolving Harmonic Progression Lane Controls & Live Sync (Tab 3: HARMONY)
  // =========================================================================
  const btnHarmonyToggle = document.getElementById('btnHarmonyToggle');
  const harmonyStepBars = document.getElementById('harmonyStepBars');
  const harmonyLaneSelect = document.getElementById('harmonyLaneSelect');
  const btnHarmonyNext = document.getElementById('btnHarmonyNext');
  const harmonyChordCards = document.getElementById('harmonyChordCards');
  const harmonyEventBadge = document.getElementById('harmonyEventBadge');
  const harmonyTabTag = document.getElementById('harmonyTabTag');
  let lastHarmonyToken = -1;
  let harmonyProgBarEls = [];

  function syncAudioKeyToHarmony() {
    if (!engine.harmony) return;
    const bottomMidi = engine.getBottomMidi();
    if (engine.harmony.enabled) {
      const c = engine.harmony.getActiveChord(bottomMidi, engine.scaleName);
      audio.setMusicalKey(c.chordRootMidi, c.scaleName);
    } else {
      audio.setMusicalKey(bottomMidi, engine.scaleName);
    }
  }

  function renderHarmonyLane() {
    if (!engine.harmony || !harmonyChordCards) return;
    const h = engine.harmony;
    const bottomMidi = engine.getBottomMidi();
    h.setScaleContext(engine.scaleName);
    const active = h.getActiveChord(bottomMidi, engine.scaleName);

    if (harmonyTabTag) {
      harmonyTabTag.textContent = h.enabled ? active.label.toUpperCase() : 'FIXED';
      harmonyTabTag.style.color = h.enabled ? '#6ee7b7' : '';
    }
    if (harmonyEventBadge) {
      harmonyEventBadge.textContent = h.enabled && h.lastEventMsg ? `✦ ${h.lastEventMsg}` : '';
    }

    harmonyChordCards.innerHTML = '';
    harmonyProgBarEls = [];

    for (let i = 0; i < h.steps.length; i++) {
      const info = h.getStepChordInfo(i, bottomMidi);
      const isAct = h.enabled && i === h.currentStepIdx;
      const card = document.createElement('div');
      card.className = `chord-card ${isAct ? 'active' : ''} ${h.enabled ? '' : 'disabled-lane'} ${info.evolved ? 'evolved' : ''}`;
      card.innerHTML = `
        <span class="chord-card-step">CHORD ${i + 1}</span>
        <span class="chord-card-name">${info.label}</span>
        <span class="chord-card-scale">${info.scaleName.replace(/\s*\(.*?\)/, '')}</span>
        <div class="chord-card-prog" style="width:${isAct ? Math.round(h.stepProgress * 100) : 0}%"></div>
      `;
      const progBar = card.querySelector('.chord-card-prog');
      harmonyProgBarEls.push(progBar);

      card.addEventListener('click', () => {
        if (!h.enabled) {
          h.enabled = true;
          syncHarmonyControls();
        }
        h.jumpToStep(i);
        syncAudioKeyToHarmony();
        renderHarmonyLane();
        showToast(`Chord ${i + 1}: ${info.label}`);
      });

      card.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        h.cycleStepVoicing(i);
        const updated = h.getStepChordInfo(i, engine.rootMidi);
        syncAudioKeyToHarmony();
        renderHarmonyLane();
        showToast(`Re-voiced Chord ${i + 1} → ${updated.label}`);
      });

      harmonyChordCards.appendChild(card);
    }
    lastHarmonyToken = h.lastChangeToken;
  }

  function syncHarmonyControls() {
    if (!engine.harmony) return;
    const h = engine.harmony;
    if (btnHarmonyToggle) {
      btnHarmonyToggle.classList.toggle('active', h.enabled);
      btnHarmonyToggle.textContent = h.enabled ? 'Prog: ON' : 'Prog: OFF';
    }
    if (harmonyStepBars) harmonyStepBars.value = String(h.stepBars);
    if (harmonyLaneSelect) harmonyLaneSelect.value = h.laneId;
    syncAudioKeyToHarmony();
    renderHarmonyLane();
  }

  function updateHarmonyLiveVisuals() {
    if (!engine.harmony || !engine.harmony.enabled) return;
    const h = engine.harmony;
    if (h.lastChangeToken !== lastHarmonyToken) {
      syncAudioKeyToHarmony();
      renderHarmonyLane();
      return;
    }
    const bar = harmonyProgBarEls[h.currentStepIdx];
    if (bar) {
      bar.style.width = `${Math.round(h.stepProgress * 100)}%`;
    }
  }

  if (btnHarmonyToggle) {
    btnHarmonyToggle.addEventListener('click', () => {
      if (!engine.harmony) return;
      engine.harmony.enabled = !engine.harmony.enabled;
      if (engine.harmony.enabled) {
        engine.harmony.resetCycle(engine.beatPos);
      }
      syncHarmonyControls();
      showToast(engine.harmony.enabled
        ? `Harmonic Progression ON (${window.PolyHarmony.PROGRESSION_LANES[engine.harmony.laneId].name})`
        : 'Harmonic Progression OFF (Fixed Key & Scale)');
    });
  }
  if (harmonyLaneSelect) {
    harmonyLaneSelect.addEventListener('change', () => {
      if (!engine.harmony) return;
      engine.harmony.setLane(harmonyLaneSelect.value, engine.scaleName);
      engine.harmony.enabled = true;
      engine.harmony.resetCycle(engine.beatPos);
      syncHarmonyControls();
      showToast(`Progression: ${window.PolyHarmony.PROGRESSION_LANES[engine.harmony.laneId].name}`);
    });
  }
  if (harmonyStepBars) {
    harmonyStepBars.addEventListener('change', () => {
      if (!engine.harmony) return;
      engine.harmony.stepBars = parseInt(harmonyStepBars.value, 10) || 8;
      engine.harmony.resetCycle(engine.beatPos);
      renderHarmonyLane();
    });
  }
  if (btnHarmonyNext) {
    btnHarmonyNext.addEventListener('click', () => {
      if (!engine.harmony) return;
      if (!engine.harmony.enabled) engine.harmony.enabled = true;
      const next = (engine.harmony.currentStepIdx + 1) % engine.harmony.steps.length;
      engine.harmony.jumpToStep(next);
      syncHarmonyControls();
    });
  }

  // =========================================================================
  // Per-Orb MIDI Channel & Note Shift Routing Grid (Tab 3: MIDI / ORBS)
  // =========================================================================
  const orbMidiGrid = document.getElementById('orbMidiGrid');
  function renderOrbMidiGrid() {
    if (!orbMidiGrid) return;
    orbMidiGrid.innerHTML = '';
    engine.orbs.forEach((orb) => {
      const chip = document.createElement('div');
      chip.className = 'orb-ch-chip';
      const shift = orb.noteShiftDeg || 0;
      const shiftedDeg = Math.max(0, (orb.baseScaleDegree || 0) + shift);
      const effMidi = window.PolyAudio.scaleDegreeToMidi(engine.getBottomMidi(), engine.scaleName, shiftedDeg);
      const noteName = window.PolyAudio.midiToName(effMidi);
      const shiftStr = shift === 0 ? '±0' : (shift > 0 ? `+${shift}` : `${shift}`);

      chip.setAttribute('data-help', `Orb ${orb.index + 1} (${noteName}): Top button sets MIDI Channel (Ch 1–16); bottom button shifts this orb's note in-scale (-7..+7 degrees). Both will be DAW-automatable in Bitwig/REAPER!`);

      chip.innerHTML = `
        <div class="orb-ch-top">
          <span class="orb-ch-dot" style="background:${orb.color};box-shadow:0 0 8px ${orb.color}"></span>
          <span class="orb-ch-note">${noteName}</span>
        </div>
        <button class="orb-ch-btn" title="Left/Right click or scroll: MIDI Channel">Ch ${orb.midiChannel || 1}</button>
        <button class="orb-shift-btn ${shift !== 0 ? 'shifted' : ''}" title="Left/Right click or scroll: Scale Note Shift (DAW-automatable)">${shiftStr}</button>
      `;

      const chBtn = chip.querySelector('.orb-ch-btn');
      chBtn.addEventListener('click', (e) => {
        const next = ((orb.midiChannel || 1) % 16) + 1;
        engine.setOrbChannel(orb.index, next);
        chBtn.textContent = `Ch ${next}`;
        e.stopPropagation();
      });
      chBtn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const prev = ((orb.midiChannel || 1) - 2 + 16) % 16 + 1;
        engine.setOrbChannel(orb.index, prev);
        chBtn.textContent = `Ch ${prev}`;
      });
      chBtn.addEventListener('wheel', (e) => {
        e.preventDefault();
        const dir = -Math.sign(e.deltaY);
        const next = Math.max(1, Math.min(16, (orb.midiChannel || 1) + dir));
        engine.setOrbChannel(orb.index, next);
        chBtn.textContent = `Ch ${next}`;
      }, { passive: false });

      const shiftBtn = chip.querySelector('.orb-shift-btn');
      const updateShift = (val) => {
        engine.setOrbNoteShift(orb.index, val);
        renderOrbMidiGrid();
      };
      shiftBtn.addEventListener('click', (e) => {
        const next = (orb.noteShiftDeg || 0) >= 7 ? -7 : (orb.noteShiftDeg || 0) + 1;
        updateShift(next);
        e.stopPropagation();
      });
      shiftBtn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const prev = (orb.noteShiftDeg || 0) <= -7 ? 7 : (orb.noteShiftDeg || 0) - 1;
        updateShift(prev);
      });
      shiftBtn.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        updateShift(0);
      });
      shiftBtn.addEventListener('wheel', (e) => {
        e.preventDefault();
        const dir = -Math.sign(e.deltaY);
        updateShift(Math.max(-7, Math.min(7, (orb.noteShiftDeg || 0) + dir)));
      }, { passive: false });

      orbMidiGrid.appendChild(chip);
    });
    bindHoverHelp(orbMidiGrid);
  }

  document.querySelectorAll('[data-ch-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      engine.applyOrbChannelPreset(btn.getAttribute('data-ch-preset'));
      renderOrbMidiGrid();
      showToast(`MIDI Routing: ${btn.textContent}`);
    });
  });

  // =========================================================================
  // Arturia Pigments-Style Modulation Strip, Assign Mode, Editor & Live Matrix!
  // =========================================================================
  const modSrcPillsEl = document.getElementById('modSrcPills');
  const assignBannerEl = document.getElementById('assignBanner');
  const assignBannerTextEl = document.getElementById('assignBannerText');
  const btnExitAssign = document.getElementById('btnExitAssign');
  const modTabCountEl = document.getElementById('modTabCount');
  const macroStripSlider = document.getElementById('macroStripSlider');
  const macroStripVal = document.getElementById('macroStripVal');
  const modEditorPane = document.getElementById('modEditorPane');
  const modMatrixTitle = document.getElementById('modMatrixTitle');
  const modMatrixRows = document.getElementById('modMatrixRows');
  const modQuickAddTgt = document.getElementById('modQuickAddTgt');
  const btnModQuickAdd = document.getElementById('btnModQuickAdd');
  const btnModClearAll = document.getElementById('btnModClearAll');

  let armedModSrcId = null;     // When non-null, dragging ANY knob sets bipolar depth for this source!
  let selectedModSrcId = 'lfo1'; // Which source is open in the Mod tab editor
  let editorScopeCanvas = null;
  let editorScopeCtx = null;
  const stripMeterEls = new Map();
  const matrixLiveDotEls = [];

  const MOD_TARGET_KNOB_MAP = {
    phaseSpread:     { knob: () => K.phaseSpread,   min: 0.25, max: 2.0,   apply: v => { engine.phaseSpread = v; } },
    motionWarp:      { knob: () => K.motionWarp,    min: -1,   max: 1,     apply: v => { engine.motionWarp = v; } },
    evolutionDrift:  { knob: () => K.slowDrift,     min: 0,    max: 1,     apply: v => { engine.evolutionDrift = v; } },
    tonalTilt:       { knob: () => K.tonalTilt,     min: -1,   max: 1,     apply: v => { engine.tonalTilt = v; } },
    warmth:          { knob: () => K.warmth,        min: 0,    max: 1,     apply: v => audio.setWarmth(v) },
    harmonyEvolve:   { knob: () => K.harmEvolve,    min: 0,    max: 1,     apply: v => { if (engine.harmony) engine.harmony.evolve = v; } },
    breath:          { knob: () => K.breath,        min: 0,    max: 0.85,  apply: v => { engine.breath = v; } },
    sustain:         { knob: () => K.sustain,       min: -1,   max: 1,     apply: v => { engine.sustain = v; } },
    randVol:         { knob: () => K.randVol,       min: 0,    max: 1.0,   apply: v => { const s = engine.getSelectedShape(); if (s && !s.isField) s.randVol = v; } },
    randPitch:       { knob: () => K.randPitch,     min: 0,    max: 100,   apply: v => { const s = engine.getSelectedShape(); if (s && !s.isField) s.randPitch = Math.round(v); } },
    randTimbre:      { knob: () => K.randTimbre,    min: 0,    max: 1.0,   apply: v => { const s = engine.getSelectedShape(); if (s && !s.isField) s.randTimbre = v; } },
    fieldStrength:   { knob: () => K.fieldStrength, min: 0.1,  max: 1.5,   apply: v => { engine.shapes.forEach(s => { if (s.isField) s.fieldStrength = v; }); } },
    ringsSend:       { knob: () => K.rgSend,        min: 0,    max: 1,     apply: v => audio.setRingsParam('send', v) },
    ringsStructure:  { knob: () => K.rgStructure,   min: 0,    max: 1,     apply: v => audio.setRingsParam('structure', v) },
    ringsBrightness: { knob: () => K.rgBrightness,  min: 0,    max: 1,     apply: v => audio.setRingsParam('brightness', v) },
    ringsDamping:    { knob: () => K.rgDamping,     min: 0,    max: 1,     apply: v => audio.setRingsParam('damping', v) },
    ringsPosition:   { knob: () => K.rgPosition,    min: 0,    max: 1,     apply: v => audio.setRingsParam('position', v) },
    ringsFeedback:   { knob: () => K.rgFeedback,    min: 0,    max: 0.85,  apply: v => audio.setRingsParam('feedback', v) },
    cloudsSend:      { knob: () => K.clSend,        min: 0,    max: 1,     apply: v => audio.setCloudsParam('send', v) },
    cloudsPosition:  { knob: () => K.clPos,         min: 0,    max: 1,     apply: v => audio.setCloudsParam('position', v) },
    cloudsSize:      { knob: () => K.clSize,        min: 0,    max: 1,     apply: v => audio.setCloudsParam('size', v) },
    cloudsPitch:     { knob: () => K.clPitch,       min: -24,  max: 24,    apply: v => audio.setCloudsParam('pitch', Math.round(v)) },
    cloudsDensity:   { knob: () => K.clDensity,     min: 0,    max: 1,     apply: v => audio.setCloudsParam('density', v) },
    cloudsTexture:   { knob: () => K.clTexture,     min: 0,    max: 1,     apply: v => audio.setCloudsParam('texture', v) },
    cloudsSpread:    { knob: () => K.clSpread,      min: 0,    max: 1,     apply: v => audio.setCloudsParam('spread', v) },
    cloudsFeedback:  { knob: () => K.clFeedback,    min: 0,    max: 0.82,  apply: v => audio.setCloudsParam('feedback', v) },
    reverbSend:      { knob: () => K.revSend,       min: 0,    max: 1,     apply: v => audio.setReverbParam('send', v) },
    reverbPreDelay:  { knob: () => K.revPreDelay,   min: 0,    max: 140,   apply: v => audio.setReverbParam('preDelayMs', v) },
    reverbDamp:      { knob: () => K.revDamp,       min: 1000, max: 16000, apply: v => audio.setReverbParam('dampingHz', v) },
    reverbLowCut:    { knob: () => K.revLowCut,     min: 20,   max: 600,   apply: v => audio.setReverbParam('lowCutHz', v) },
    delaySend:       { knob: () => K.delSend,       min: 0,    max: 0.9,   apply: v => audio.setDelayParam('send', v) },
    delayMorph:      { knob: () => K.delMorph,      min: 0,    max: 1,     apply: v => audio.setDelayParam('morph', v) },
    delayFeedback:   { knob: () => K.delFeedback,   min: 0,    max: 0.88,  apply: v => audio.setDelayParam('feedback', v) },
    delayDiffuse:    { knob: () => K.delDiffuse,    min: 0,    max: 1,     apply: v => audio.setDelayParam('diffuse', v) },
    delayTone:       { knob: () => K.delTone,       min: 600,  max: 14000, apply: v => audio.setDelayParam('toneHz', v) },
    delayMod:        { knob: () => K.delMod,        min: 0,    max: 1,     apply: v => audio.setDelayParam('mod', v) }
  };
  let prevActiveModTargets = new Set();

  function setArmedModSource(srcId) {
    armedModSrcId = (armedModSrcId === srcId) ? null : srcId;
    if (armedModSrcId) selectedModSrcId = armedModSrcId;
    syncModStripAndKnobs();
    renderModEditor();
  }

  window.PolyKnob.setModAssignDelegate({
    isArmed: () => !!armedModSrcId,
    getArmedDepth: (tgtId) => armedModSrcId ? modEngine.getRouteDepth(armedModSrcId, tgtId) : 0,
    setArmedDepth: (tgtId, depth) => {
      if (!armedModSrcId) return;
      modEngine.setRouteDepth(armedModSrcId, tgtId, depth);
      syncModStripAndKnobs();
      renderModMatrix();
    },
    onDropSource: (srcId, tgtId) => {
      const cur = modEngine.getRouteDepth(srcId, tgtId);
      const next = Math.abs(cur) < 0.01 ? 0.35 : cur;
      modEngine.setRouteDepth(srcId, tgtId, next);
      selectedModSrcId = srcId;
      const src = modEngine.getSource(srcId);
      const tgt = window.PolyMod.MOD_TARGET_BY_ID[tgtId];
      syncModStripAndKnobs();
      renderModEditor();
      renderModMatrix();
      showToast(`Routed ${src ? src.name : srcId} -> ${tgt ? tgt.label : tgtId} (${next >= 0 ? '+' : ''}${Math.round(next * 100)}%)`);
    }
  });

  if (btnExitAssign) {
    btnExitAssign.addEventListener('click', () => {
      armedModSrcId = null;
      syncModStripAndKnobs();
    });
  }

  if (macroStripSlider) {
    macroStripSlider.addEventListener('input', () => {
      const v = parseFloat(macroStripSlider.value) || 0;
      const m = modEngine.getSource('macro1');
      if (m) m.macroVal = v;
      if (macroStripVal) macroStripVal.textContent = `${Math.round(v * 100)}%`;
      const edSlider = document.getElementById('modEditorMacroSlider');
      if (edSlider) edSlider.value = String(v);
    });
  }

  // Populate Quick-Add Target Dropdown
  if (modQuickAddTgt) {
    modQuickAddTgt.innerHTML = window.PolyMod.MOD_TARGETS.map(t =>
      `<option value="${t.id}">${t.group} · ${t.label}</option>`
    ).join('');
  }
  if (btnModQuickAdd) {
    btnModQuickAdd.addEventListener('click', () => {
      const tgtId = modQuickAddTgt ? modQuickAddTgt.value : null;
      if (!tgtId) return;
      const cur = modEngine.getRouteDepth(selectedModSrcId, tgtId);
      modEngine.setRouteDepth(selectedModSrcId, tgtId, Math.abs(cur) < 0.01 ? 0.35 : cur);
      syncModStripAndKnobs();
      renderModMatrix();
    });
  }
  if (btnModClearAll) {
    btnModClearAll.addEventListener('click', () => {
      modEngine.clearAllRoutes();
      syncModStripAndKnobs();
      renderModMatrix();
      showToast('Cleared all modulation routes');
    });
  }

  function applyModulation(modFrame, dtSec) {
    const { offsets, colors } = modFrame;
    const activeNow = new Set();

    for (const [targetId, rawOffset] of Object.entries(offsets)) {
      if (targetId === 'orbitFields') {
        const angVel = rawOffset * 0.65 * dtSec;
        for (const s of engine.shapes) {
          if (!s.isField || s.muted || s === dragShape) continue;
          const r = Math.hypot(s.x, s.y);
          if (r < 0.04) continue;
          const a = Math.atan2(s.y, s.x) + angVel;
          s.x = Math.cos(a) * r;
          s.y = Math.sin(a) * r;
        }
        continue;
      }
      const spec = MOD_TARGET_KNOB_MAP[targetId];
      if (!spec) continue;
      const knob = spec.knob();
      if (!knob) continue;
      activeNow.add(targetId);
      const span = spec.max - spec.min;
      const eff = Math.max(spec.min, Math.min(spec.max, knob.value + rawOffset * span * 0.65));
      spec.apply(eff);
      knob.setModDisplay(eff, colors[targetId] || '#c084fc');
    }

    for (const oldId of prevActiveModTargets) {
      if (!activeNow.has(oldId)) {
        const spec = MOD_TARGET_KNOB_MAP[oldId];
        if (spec) {
          const knob = spec.knob();
          if (knob) {
            spec.apply(knob.value);
            knob.clearModDisplay();
          }
        }
      }
    }
    prevActiveModTargets = activeNow;
  }

  function syncModStripAndKnobs() {
    if (modSrcPillsEl) {
      modSrcPillsEl.innerHTML = '';
      stripMeterEls.clear();
      for (const s of modEngine.sources) {
        const cnt = modEngine.getRoutesForSource(s.id).length;
        const pill = document.createElement('div');
        pill.className = `mod-src-pill ${armedModSrcId === s.id ? 'armed' : ''} ${s.enabled ? '' : 'bypassed'}`;
        pill.style.setProperty('--src-color', s.color);
        pill.draggable = true;
        pill.innerHTML = `
          <span class="mod-src-dot"></span>
          <span>${s.short}</span>
          ${cnt > 0 ? `<span class="mod-src-cnt">${cnt}</span>` : ''}
          <span class="mod-src-meter"></span>
        `;
        stripMeterEls.set(s.id, pill.querySelector('.mod-src-meter'));

        pill.addEventListener('click', () => {
          setArmedModSource(s.id);
        });
        pill.addEventListener('dblclick', () => {
          selectedModSrcId = s.id;
          armedModSrcId = null;
          activateTab('mod');
          syncModStripAndKnobs();
          renderModEditor();
        });
        pill.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/x-poly-mod-src', s.id);
          e.dataTransfer.effectAllowed = 'copy';
        });
        modSrcPillsEl.appendChild(pill);
      }
    }

    const armedSrc = armedModSrcId ? modEngine.getSource(armedModSrcId) : null;
    if (assignBannerEl && assignBannerTextEl) {
      assignBannerEl.classList.toggle('active', !!armedSrc);
      if (armedSrc) {
        assignBannerEl.style.borderColor = armedSrc.color;
        assignBannerEl.style.background = `color-mix(in srgb, ${armedSrc.color} 18%, rgba(15,23,42,0.92))`;
        assignBannerTextEl.textContent = `ASSIGN ${armedSrc.name} · Drag any knob (R-Click clears)`;
      }
    }

    if (modTabCountEl) {
      const n = modEngine.routes.length;
      modTabCountEl.textContent = n > 0 ? `${n} ROUTES` : 'MATRIX';
    }

    // Update every modulatable knob's multi-source color dots & Assign Mode ring!
    for (const [tgtId, spec] of Object.entries(MOD_TARGET_KNOB_MAP)) {
      const knob = spec.knob();
      if (!knob) continue;
      const tgtRoutes = modEngine.getRoutesForTarget(tgtId).map(r => {
        const src = modEngine.getSource(r.src);
        return { src: r.src, srcName: src ? src.name : r.src, color: src ? src.color : '#c084fc', depth: r.depth };
      });
      knob.setModMeta(tgtRoutes, armedModSrcId, armedSrc ? armedSrc.color : null);
    }

    // Sync Macro 1 strip slider
    const m = modEngine.getSource('macro1');
    if (m && macroStripSlider) {
      macroStripSlider.value = String(m.macroVal || 0);
      if (macroStripVal) macroStripVal.textContent = `${Math.round((m.macroVal || 0) * 100)}%`;
    }
  }

  function renderModEditor() {
    if (!modEditorPane) return;
    const s = modEngine.getSource(selectedModSrcId) || modEngine.sources[0];
    if (!s) return;

    modEditorPane.style.setProperty('--ed-accent', s.color);

    const divOpts = window.PolyMod.SYNC_DIVISIONS.map((d, idx) =>
      `<option value="${idx}" ${idx === s.divIndex ? 'selected' : ''}>${d.label}</option>`
    ).join('');

    const srcTabsHtml = modEngine.sources.map(src =>
      `<button class="mod-mini-tab ${src.id === s.id ? 'active' : ''}" data-ed-src="${src.id}" style="--tab-c:${src.color}" title="Edit ${src.name}">${src.short}</button>`
    ).join('');

    let controlsHtml = '';
    if (s.kind === 'lfo') {
      const waves = [['sine','Sine'],['tri','Triangle'],['saw','Saw Down'],['ramp','Ramp Up'],['pulse','Pulse'],['sh','Step S&H']];
      const waveOpts = waves.map(([v, l]) => `<option value="${v}" ${s.wave === v ? 'selected' : ''}>${l}</option>`).join('');
      const rateLabel = s.syncMode === 'FREE' ? `${(s.rateHz || 0.15).toFixed(2)} Hz` : (window.PolyMod.SYNC_DIVISIONS[s.divIndex]?.label || '1 Bar');
      controlsHtml = `
        <div class="mod-ctrl-cell" data-help="LFO Clock & Rate: Toggle HOST (BPM-locked while playing), INT (BPM-locked free-running), or FREE (Hz).">
          <div class="mod-ctrl-lbl"><span>Rate</span><span id="edRateVal" class="mod-ctrl-val">${rateLabel}</span></div>
          <div class="mod-ctrl-row">
            <button id="edSyncBtn" class="mod-sync-btn active">${s.syncMode}</button>
            <select id="edDivSel" style="display:${s.syncMode === 'FREE' ? 'none' : 'inline-block'};width:66px">${divOpts}</select>
            <input id="edRateHz" type="range" min="0.02" max="10" step="0.02" value="${s.rateHz}" style="display:${s.syncMode === 'FREE' ? 'inline-block' : 'none'};width:78px;accent-color:${s.color}" />
          </div>
        </div>
        <div class="mod-ctrl-cell" data-help="Waveform Shape & Polarity: BI sweeps both sides (-100%..+100%); UNI sweeps one direction (0..+100%).">
          <div class="mod-ctrl-lbl"><span>Shape</span><span class="mod-ctrl-val">${s.bipolar ? 'Bipolar' : 'Unipolar'}</span></div>
          <div class="mod-ctrl-row">
            <select id="edWaveSel" style="width:74px">${waveOpts}</select>
            <button id="edBipolarBtn" class="mod-sync-btn ${s.bipolar ? 'active' : ''}">${s.bipolar ? 'BI' : 'UNI'}</button>
          </div>
        </div>
        <div class="mod-ctrl-cell" style="flex:1;min-width:94px" data-help="Smooth (Slew): Softens sharp corners of Pulse/Saw/S&H waveforms into gentle organic curves.">
          <div class="mod-ctrl-lbl"><span>Smooth</span><span id="edSlewVal" class="mod-ctrl-val">${Math.round((s.slew || 0) * 100)}%</span></div>
          <div class="mod-ctrl-row">
            <input id="edSlew" type="range" min="0" max="1" step="0.02" value="${s.slew}" style="width:100%;accent-color:${s.color}" />
          </div>
        </div>
      `;
    } else if (s.kind === 'rnd') {
      const dists = [
        ['brownian', 'Walk (Brownian)'],
        ['gaussian', 'Center (Gauss)'],
        ['uniform',  'Wide (Uniform)'],
        ['binary',   'Flip (Hi / Lo)']
      ];
      const distOpts = dists.map(([v, l]) => `<option value="${v}" ${s.dist === v ? 'selected' : ''}>${l}</option>`).join('');
      // Logarithmic ultra-slow FREE rate slider: 0.005 Hz (200s = 3.3 min!) .. 6.0 Hz!
      const RND_MIN_HZ = 0.005;
      const RND_MAX_HZ = 6.0;
      const curHz = Math.max(RND_MIN_HZ, Math.min(RND_MAX_HZ, s.rateHz || 0.15));
      const logPos = Math.log(curHz / RND_MIN_HZ) / Math.log(RND_MAX_HZ / RND_MIN_HZ);
      const formatRndRate = (hz) => {
        if (hz < 0.10) return `${Math.round(1 / hz)}s`;
        if (hz < 1.0)  return `${hz.toFixed(2)} Hz`;
        return `${hz.toFixed(1)} Hz`;
      };
      const slewPct = Math.round((s.slew || 0) * 100);
      const swingPct = Math.round((s.swing || 0.5) * 100);
      controlsHtml = `
        <div class="mod-ctrl-cell" style="min-width:108px" data-help="Free Randomizer Rate (Ultra-Slow 200s -> Fast 6 Hz): Pure continuous free-running clock for organic, non-repeating ambient evolution!">
          <div class="mod-ctrl-lbl"><span>Free Rate</span><span id="edRateVal" class="mod-ctrl-val">${formatRndRate(curHz)}</span></div>
          <div class="mod-ctrl-row">
            <input id="edRndLogRate" type="range" min="0" max="1" step="0.005" value="${logPos.toFixed(3)}" style="width:100%;accent-color:${s.color}" />
          </div>
        </div>
        <div class="mod-ctrl-cell" data-help="Randomizer Swing: Toggle Swing ON to groove odd/even random steps (50% = jazzy swing, 67% = triplet swing) instead of straight intervals!">
          <div class="mod-ctrl-lbl"><span>Swing</span><span id="edSwingVal" class="mod-ctrl-val">${s.swingOn ? swingPct + '%' : 'Off'}</span></div>
          <div class="mod-ctrl-row">
            <button id="edSwingBtn" class="mod-sync-btn ${s.swingOn ? 'active' : ''}" title="Toggle Randomizer Swing ON/OFF">${s.swingOn ? 'ON' : 'OFF'}</button>
            <input id="edSwingAmt" type="range" min="0.10" max="0.75" step="0.05" value="${s.swing !== undefined ? s.swing : 0.50}" style="width:46px;accent-color:${s.color};opacity:${s.swingOn ? 1 : 0.4}" />
          </div>
        </div>
        <div class="mod-ctrl-cell" data-help="Random Pattern: Walk (gentle connected wandering), Center (stays near middle), Wide (full-range jumps), or Flip (high/low coin flip). Click Trig to step manually!">
          <div class="mod-ctrl-lbl"><span>Type</span><span class="mod-ctrl-val">${s.bipolar ? 'BI' : 'UNI'}</span></div>
          <div class="mod-ctrl-row">
            <select id="edDistSel" style="width:86px">${distOpts}</select>
            <button id="edBipolarBtn" class="mod-sync-btn ${s.bipolar ? 'active' : ''}" title="Toggle Bipolar (-1..+1) vs Unipolar (0..+1)">${s.bipolar ? 'BI' : 'UNI'}</button>
            <button id="edTrigRnd" class="mod-sync-btn" title="Trigger a fresh random value right now">Trig</button>
          </div>
        </div>
        <div class="mod-ctrl-cell" style="flex:1;min-width:86px" data-help="Smooth (Slew): Glide time between random values — 0% (Step) snaps instantly like classic modular Sample & Hold; 30-50% rounds gently; 100% glides like slow ambient ocean drift!">
          <div class="mod-ctrl-lbl"><span>Smooth</span><span id="edSlewVal" class="mod-ctrl-val">${slewPct <= 1 ? 'Step' : slewPct + '%'}</span></div>
          <div class="mod-ctrl-row">
            <input id="edSlew" type="range" min="0" max="1" step="0.02" value="${s.slew}" style="width:100%;accent-color:${s.color}" />
          </div>
        </div>
      `;
    } else if (s.kind === 'density') {
      controlsHtml = `
        <div class="mod-ctrl-cell" style="flex:1" data-help="Density Attack: How quickly the envelope rises when multiple orbs hit the Center Axis.">
          <div class="mod-ctrl-lbl"><span>Attack</span><span id="edSlewVal" class="mod-ctrl-val">${Math.round((s.slew || 0.5) * 100)}%</span></div>
          <div class="mod-ctrl-row"><input id="edSlew" type="range" min="0.05" max="1" step="0.02" value="${s.slew}" style="width:100%;accent-color:${s.color}" /></div>
        </div>
        <div class="mod-ctrl-cell" style="flex:1" data-help="Density Decay: How quickly the envelope relaxes back down during quiet passages.">
          <div class="mod-ctrl-lbl"><span>Decay</span><span id="edRateVal" class="mod-ctrl-val">${(s.rateHz || 0.55).toFixed(2)}</span></div>
          <div class="mod-ctrl-row"><input id="edRateHz" type="range" min="0.1" max="3.5" step="0.05" value="${s.rateHz}" style="width:100%;accent-color:${s.color}" /></div>
        </div>
        <div class="mod-ctrl-cell">
          <div class="mod-ctrl-lbl"><span>Mode</span></div>
          <div class="mod-ctrl-row"><button id="edBipolarBtn" class="mod-sync-btn ${s.bipolar ? 'active' : ''}">${s.bipolar ? 'BI' : 'UNI'}</button></div>
        </div>
      `;
    } else {
      controlsHtml = `
        <div class="mod-ctrl-cell" style="flex:1" data-help="Macro 1 Performance Slider: Sweep all knobs routed to MAC 1 together in real time!">
          <div class="mod-ctrl-lbl"><span style="color:${s.color}">Macro 1 Level</span><span id="edMacroPct" class="mod-ctrl-val" style="color:${s.color}">${Math.round(s.macroVal * 100)}%</span></div>
          <div class="mod-ctrl-row"><input id="modEditorMacroSlider" type="range" min="0" max="1" step="0.01" value="${s.macroVal}" style="width:100%;accent-color:${s.color}" /></div>
        </div>
        <div class="mod-ctrl-cell">
          <div class="mod-ctrl-lbl"><span>Mode</span></div>
          <div class="mod-ctrl-row"><button id="edBipolarBtn" class="mod-sync-btn ${s.bipolar ? 'active' : ''}">${s.bipolar ? 'BI' : 'UNI'}</button></div>
        </div>
      `;
    }

    modEditorPane.innerHTML = `
      <div class="mod-editor-top">
        <div class="mod-src-switcher">${srcTabsHtml}</div>
        <button id="edPwrBtn" class="mod-sync-btn ${s.enabled ? 'active' : ''}" title="Enable / Bypass ${s.name}">${s.enabled ? 'ON' : 'OFF'}</button>
        <button id="edAssignBtn" class="mod-sync-btn ${armedModSrcId === s.id ? 'active' : ''}" title="Enter Pigments Assign Mode, then drag ANY knob across ANY tab!">${armedModSrcId === s.id ? '● Assigning' : '+ Assign'}</button>
        <canvas id="edBigScope" class="mod-big-scope" width="114" height="28"></canvas>
      </div>
      <div class="mod-editor-controls">${controlsHtml}</div>
    `;

    editorScopeCanvas = modEditorPane.querySelector('#edBigScope');
    editorScopeCtx = editorScopeCanvas ? editorScopeCanvas.getContext('2d') : null;

    modEditorPane.querySelectorAll('[data-ed-src]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedModSrcId = btn.getAttribute('data-ed-src');
        renderModEditor();
      });
    });

    modEditorPane.querySelector('#edPwrBtn').addEventListener('click', () => {
      s.enabled = !s.enabled;
      syncModStripAndKnobs();
      renderModEditor();
    });
    modEditorPane.querySelector('#edAssignBtn').addEventListener('click', () => {
      setArmedModSource(s.id);
    });

    const edSyncBtn = modEditorPane.querySelector('#edSyncBtn');
    const edDivSel = modEditorPane.querySelector('#edDivSel');
    const edRateHz = modEditorPane.querySelector('#edRateHz');
    const edRndLogRate = modEditorPane.querySelector('#edRndLogRate');
    const edRateVal = modEditorPane.querySelector('#edRateVal');
    const edWaveSel = modEditorPane.querySelector('#edWaveSel');
    const edDistSel = modEditorPane.querySelector('#edDistSel');
    const edSwingBtn = modEditorPane.querySelector('#edSwingBtn');
    const edSwingAmt = modEditorPane.querySelector('#edSwingAmt');
    const edSwingVal = modEditorPane.querySelector('#edSwingVal');
    const edSlew = modEditorPane.querySelector('#edSlew');
    const edSlewVal = modEditorPane.querySelector('#edSlewVal');
    const edBipolarBtn = modEditorPane.querySelector('#edBipolarBtn');
    const edTrigRnd = modEditorPane.querySelector('#edTrigRnd');
    const edMacroSlider = modEditorPane.querySelector('#modEditorMacroSlider');

    if (edSyncBtn) {
      edSyncBtn.addEventListener('click', () => {
        const order = ['HOST', 'INT', 'FREE'];
        s.syncMode = order[(order.indexOf(s.syncMode) + 1) % order.length];
        renderModEditor();
      });
    }
    if (edDivSel) {
      edDivSel.addEventListener('change', () => {
        s.divIndex = parseInt(edDivSel.value, 10) || 0;
        if (edRateVal) edRateVal.textContent = window.PolyMod.SYNC_DIVISIONS[s.divIndex]?.label || '';
      });
    }
    if (edRateHz) {
      edRateHz.addEventListener('input', () => {
        s.rateHz = parseFloat(edRateHz.value) || 0.1;
        if (edRateVal) edRateVal.textContent = s.kind === 'density' ? s.rateHz.toFixed(2) : `${s.rateHz.toFixed(2)} Hz`;
      });
    }
    if (edRndLogRate) {
      edRndLogRate.addEventListener('input', () => {
        const u = parseFloat(edRndLogRate.value) || 0;
        const hz = 0.005 * Math.pow(6.0 / 0.005, u);
        s.rateHz = hz;
        if (edRateVal) {
          edRateVal.textContent = hz < 0.10 ? `${Math.round(1 / hz)}s` : (hz < 1.0 ? `${hz.toFixed(2)} Hz` : `${hz.toFixed(1)} Hz`);
        }
      });
    }
    if (edWaveSel) edWaveSel.addEventListener('change', () => { s.wave = edWaveSel.value; });
    if (edDistSel) {
      edDistSel.addEventListener('change', () => {
        s.dist = edDistSel.value;
        modEngine.triggerRandom(s.id); // Immediately step so user hears/sees the new random pattern!
      });
    }
    if (edSwingBtn) {
      edSwingBtn.addEventListener('click', () => {
        s.swingOn = !s.swingOn;
        renderModEditor();
      });
    }
    if (edSwingAmt) {
      edSwingAmt.addEventListener('input', () => {
        s.swing = parseFloat(edSwingAmt.value) || 0.5;
        if (!s.swingOn) s.swingOn = true;
        if (edSwingVal) edSwingVal.textContent = `${Math.round(s.swing * 100)}%`;
        if (edSwingBtn) { edSwingBtn.classList.add('active'); edSwingBtn.textContent = 'ON'; }
        edSwingAmt.style.opacity = '1';
      });
    }
    if (edSlew) {
      edSlew.addEventListener('input', () => {
        s.slew = parseFloat(edSlew.value) || 0;
        const pct = Math.round(s.slew * 100);
        if (edSlewVal) edSlewVal.textContent = (s.kind === 'rnd' && pct <= 1) ? 'Step' : `${pct}%`;
      });
    }
    if (edBipolarBtn) edBipolarBtn.addEventListener('click', () => { s.bipolar = !s.bipolar; renderModEditor(); });
    if (edTrigRnd) edTrigRnd.addEventListener('click', () => modEngine.triggerRandom(s.id));
    if (edMacroSlider) {
      edMacroSlider.addEventListener('input', () => {
        s.macroVal = parseFloat(edMacroSlider.value) || 0;
        const pct = modEditorPane.querySelector('#edMacroPct');
        if (pct) pct.textContent = `${Math.round(s.macroVal * 100)}%`;
        if (macroStripSlider) macroStripSlider.value = String(s.macroVal);
        if (macroStripVal) macroStripVal.textContent = `${Math.round(s.macroVal * 100)}%`;
      });
    }
    bindHoverHelp(modEditorPane);
  }

  function renderModMatrix() {
    if (!modMatrixRows) return;
    matrixLiveDotEls.length = 0;
    const routes = modEngine.routes;
    if (modMatrixTitle) {
      modMatrixTitle.textContent = `ACTIVE ROUTES (${routes.length}) — DRAG BAR FOR DEPTH`;
    }
    modMatrixRows.innerHTML = '';

    if (!routes.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'grid-column:1/-1;text-align:center;padding:18px 8px;color:#64748b;font-size:11px';
      empty.textContent = 'No active routes yet. Click any colored MOD source pill above and drag any knob across any tab, or drag-and-drop a pill onto a knob!';
      modMatrixRows.appendChild(empty);
      return;
    }

    for (const r of routes) {
      const src = modEngine.getSource(r.src);
      const tgt = window.PolyMod.MOD_TARGET_BY_ID[r.tgt];
      if (!src || !tgt) continue;

      const row = document.createElement('div');
      row.className = 'mod-route-row';
      row.style.setProperty('--row-c', src.color);
      const pct = Math.round(r.depth * 100);
      const leftPct = r.depth >= 0 ? 50 : (50 + r.depth * 50);
      const widthPct = Math.abs(r.depth) * 50;

      row.innerHTML = `
        <span class="mod-route-src" style="color:${src.color};background:color-mix(in srgb, ${src.color} 18%, transparent)">${src.short}</span>
        <span class="mod-route-tgt" title="${tgt.group} · ${tgt.label}">${tgt.label}</span>
        <div class="mod-route-bar" title="Drag left/right to set bipolar depth (-100%..+100%)">
          <div class="mod-route-fill" style="left:${leftPct}%;width:${widthPct}%;background:${src.color}"></div>
          <div class="mod-route-live-dot" style="left:50%"></div>
        </div>
        <span class="mod-route-pct" style="color:${src.color}">${pct >= 0 ? '+' : ''}${pct}%</span>
        <button class="mod-route-del" title="Remove route">×</button>
      `;

      const bar = row.querySelector('.mod-route-bar');
      const fill = row.querySelector('.mod-route-fill');
      const liveDot = row.querySelector('.mod-route-live-dot');
      const pctEl = row.querySelector('.mod-route-pct');
      const delBtn = row.querySelector('.mod-route-del');

      matrixLiveDotEls.push({ route: r, dot: liveDot });

      const updateBarFromClientX = (clientX) => {
        const rect = bar.getBoundingClientRect();
        const u = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
        let d = u * 2 - 1;
        if (Math.abs(d) < 0.03) d = 0;
        r.depth = parseFloat(d.toFixed(2));
        const lp = r.depth >= 0 ? 50 : (50 + r.depth * 50);
        const wp = Math.abs(r.depth) * 50;
        fill.style.left = `${lp}%`;
        fill.style.width = `${wp}%`;
        const pInt = Math.round(r.depth * 100);
        pctEl.textContent = `${pInt >= 0 ? '+' : ''}${pInt}%`;
        syncModStripAndKnobs();
      };

      let barDragging = false;
      bar.addEventListener('pointerdown', (e) => {
        barDragging = true;
        bar.setPointerCapture(e.pointerId);
        updateBarFromClientX(e.clientX);
      });
      bar.addEventListener('pointermove', (e) => {
        if (barDragging) updateBarFromClientX(e.clientX);
      });
      bar.addEventListener('pointerup', () => {
        if (!barDragging) return;
        barDragging = false;
        if (Math.abs(r.depth) < 0.008) {
          modEngine.removeRoute(r.src, r.tgt);
          syncModStripAndKnobs();
          renderModMatrix();
        }
      });

      delBtn.addEventListener('click', () => {
        modEngine.removeRoute(r.src, r.tgt);
        syncModStripAndKnobs();
        renderModMatrix();
      });

      modMatrixRows.appendChild(row);
    }
  }

  function updateModLiveVisuals() {
    // 1. Update tiny live level bars on the persistent Pigments Mod Strip
    for (const s of modEngine.sources) {
      const mEl = stripMeterEls.get(s.id);
      if (!mEl) continue;
      const norm = s.bipolar ? (s.value * 0.5 + 0.5) : s.value;
      mEl.style.width = `${Math.max(4, Math.min(100, norm * 100)).toFixed(0)}%`;
    }

    // 2. Update live activity dots inside the Mod Matrix route bars
    for (const item of matrixLiveDotEls) {
      const src = modEngine.getSource(item.route.src);
      if (!src) continue;
      const lv = src.enabled ? Math.max(-1, Math.min(1, src.value * item.route.depth)) : 0;
      item.dot.style.left = `${(50 + lv * 50).toFixed(1)}%`;
    }

    // 3. Draw luminous glowing oscilloscope with graticule & gradient fill for the selected Mod source!
    if (editorScopeCanvas && editorScopeCtx) {
      const s = modEngine.getSource(selectedModSrcId);
      if (!s) return;
      const w = editorScopeCanvas.width;
      const h = editorScopeCanvas.height;
      const gCtx = editorScopeCtx;
      gCtx.clearRect(0, 0, w, h);

      // Subtle vertical & horizontal oscilloscope graticule
      const midY = s.bipolar ? (h * 0.5) : (h - 3);
      gCtx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      gCtx.lineWidth = 0.8;
      gCtx.beginPath();
      gCtx.moveTo(0, midY);
      gCtx.lineTo(w, midY);
      for (let gx = 1; gx <= 3; gx++) {
        gCtx.moveTo((w * gx) / 4, 0);
        gCtx.lineTo((w * gx) / 4, h);
      }
      gCtx.stroke();

      const hist = s.history;
      const col = s.enabled ? s.color : '#475569';
      let lastX = w - 2, lastY = midY;

      // Translucent luminous area fill under the trace
      gCtx.beginPath();
      gCtx.moveTo(0, midY);
      for (let i = 0; i < hist.length; i++) {
        const x = (i / (hist.length - 1)) * (w - 3);
        const v = hist[i];
        const y = s.bipolar
          ? (h * 0.5 - v * (h * 0.42))
          : (h - 3 - Math.max(0, Math.min(1, v)) * (h - 6));
        gCtx.lineTo(x, y);
        lastX = x;
        lastY = y;
      }
      gCtx.lineTo(lastX, midY);
      gCtx.closePath();
      gCtx.fillStyle = s.enabled ? hexToRgba(col, 0.18) : 'rgba(71, 85, 105, 0.10)';
      gCtx.fill();

      // Crisp glowing trace line
      gCtx.strokeStyle = col;
      gCtx.lineWidth = 1.65;
      gCtx.beginPath();
      for (let i = 0; i < hist.length; i++) {
        const x = (i / (hist.length - 1)) * (w - 3);
        const v = hist[i];
        const y = s.bipolar
          ? (h * 0.5 - v * (h * 0.42))
          : (h - 3 - Math.max(0, Math.min(1, v)) * (h - 6));
        if (i === 0) gCtx.moveTo(x, y);
        else gCtx.lineTo(x, y);
      }
      gCtx.stroke();

      // Live glowing cursor bead at current value
      if (s.enabled) {
        gCtx.fillStyle = '#ffffff';
        gCtx.beginPath();
        gCtx.arc(lastX, lastY, 2.2, 0, Math.PI * 2);
        gCtx.fill();
      }
    }
  }

  function refreshAllModUI() {
    syncModStripAndKnobs();
    renderModEditor();
    renderModMatrix();
  }

  // Rings Hardware Controls (Mode, Polyphony 1/2/4, Follow vs Drone, Octave Transpose)
  const ringsModeSelect = document.getElementById('ringsModeSelect');
  const btnRingsPoly = document.getElementById('btnRingsPoly');
  const btnRingsKeyLock = document.getElementById('btnRingsKeyLock');
  const ringsOctBtns = document.querySelectorAll('[data-rings-oct]');
  if (ringsModeSelect) {
    ringsModeSelect.addEventListener('change', (e) => audio.setRingsParam('mode', e.target.value));
  }
  if (btnRingsPoly) {
    btnRingsPoly.addEventListener('click', () => {
      const order = [1, 2, 4];
      const next = order[(order.indexOf(audio.ringsParams.polyphony || 4) + 1) % order.length];
      audio.setRingsParam('polyphony', next);
      btnRingsPoly.textContent = `Poly: ${next}`;
      showToast(`Rings Polyphony: ${next} voice${next > 1 ? 's' : ''}`);
    });
  }
  if (btnRingsKeyLock) {
    btnRingsKeyLock.addEventListener('click', () => {
      const next = !audio.ringsParams.keyLock;
      audio.setRingsParam('keyLock', next);
      btnRingsKeyLock.classList.toggle('active', next);
      btnRingsKeyLock.textContent = next ? 'Follow' : 'Drone';
      showToast(next ? 'Rings Follow: Tracks every incoming note pitch' : 'Rings Drone: Fixed sympathetic harp chord in active Key');
    });
  }
  ringsOctBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const st = parseInt(btn.dataset.ringsOct, 10);
      audio.setRingsParam('transpose', st);
      ringsOctBtns.forEach(b => b.classList.toggle('active', parseInt(b.dataset.ringsOct, 10) === st));
    });
  });

  // Clouds Freeze, Auto-Freeze Randomizer & Quick Pitch buttons
  const btnCloudsFreeze = document.getElementById('btnCloudsFreeze');
  const btnCloudsAutoFreeze = document.getElementById('btnCloudsAutoFreeze');
  const cloudsAutoStatus = document.getElementById('cloudsAutoStatus');
  const cloudsAutoWait = document.getElementById('cloudsAutoWait');
  const cloudsAutoHold = document.getElementById('cloudsAutoHold');
  const cloudsPitchBtns = document.querySelectorAll('[data-clouds-pitch]');

  const AUTO_FREEZE_WAIT_RANGES = { short: [2, 6], med: [5, 14], long: [10, 26], rare: [18, 45] };
  const AUTO_FREEZE_HOLD_RANGES = { brief: [1.0, 3.0], med: [2.0, 6.0], lush: [4.0, 10.0], drift: [6.0, 16.0] };
  const cloudsAutoFreeze = {
    enabled: false,
    waitPreset: 'med',
    holdPreset: 'med',
    isHolding: false,
    timerSec: 0
  };

  function pickAutoFreezeSec(phase) {
    const map = phase === 'hold' ? AUTO_FREEZE_HOLD_RANGES : AUTO_FREEZE_WAIT_RANGES;
    const key = phase === 'hold' ? cloudsAutoFreeze.holdPreset : cloudsAutoFreeze.waitPreset;
    const [lo, hi] = map[key] || [3, 8];
    return lo + Math.random() * (hi - lo);
  }

  function setCloudsFreezeUI(isFrozen) {
    audio.setCloudsParam('freeze', !!isFrozen);
    if (btnCloudsFreeze) {
      btnCloudsFreeze.classList.toggle('active', !!isFrozen);
      btnCloudsFreeze.textContent = isFrozen ? 'Frozen ❄' : 'Freeze Buffer';
    }
  }

  function syncCloudsAutoFreezeUI() {
    if (btnCloudsAutoFreeze) {
      btnCloudsAutoFreeze.classList.toggle('active', cloudsAutoFreeze.enabled);
      btnCloudsAutoFreeze.textContent = cloudsAutoFreeze.enabled ? 'Auto: ON' : 'Auto ❄';
    }
    if (cloudsAutoWait) cloudsAutoWait.value = cloudsAutoFreeze.waitPreset;
    if (cloudsAutoHold) cloudsAutoHold.value = cloudsAutoFreeze.holdPreset;
    if (cloudsAutoStatus) {
      cloudsAutoStatus.classList.toggle('active', cloudsAutoFreeze.enabled && !cloudsAutoFreeze.isHolding);
      cloudsAutoStatus.classList.toggle('frozen', cloudsAutoFreeze.enabled && cloudsAutoFreeze.isHolding);
      if (!cloudsAutoFreeze.enabled) {
        cloudsAutoStatus.textContent = 'Manual';
      } else if (!engine.playing) {
        cloudsAutoStatus.textContent = 'Armed';
      } else {
        cloudsAutoStatus.textContent = cloudsAutoFreeze.isHolding
          ? `❄ ${cloudsAutoFreeze.timerSec.toFixed(1)}s`
          : `Wait ${cloudsAutoFreeze.timerSec.toFixed(1)}s`;
      }
    }
  }

  function updateCloudsAutoFreeze(dtSec) {
    if (!cloudsAutoFreeze.enabled) return;
    if (!engine.playing) {
      if (cloudsAutoStatus && cloudsAutoStatus.textContent !== 'Armed') {
        cloudsAutoStatus.textContent = 'Armed';
      }
      return;
    }
    cloudsAutoFreeze.timerSec -= dtSec;
    if (cloudsAutoFreeze.timerSec <= 0) {
      cloudsAutoFreeze.isHolding = !cloudsAutoFreeze.isHolding;
      if (cloudsAutoFreeze.isHolding) {
        cloudsAutoFreeze.timerSec = pickAutoFreezeSec('hold');
        setCloudsFreezeUI(true);
      } else {
        cloudsAutoFreeze.timerSec = pickAutoFreezeSec('wait');
        setCloudsFreezeUI(false);
      }
    }
    if (cloudsAutoStatus) {
      cloudsAutoStatus.classList.toggle('active', !cloudsAutoFreeze.isHolding);
      cloudsAutoStatus.classList.toggle('frozen', cloudsAutoFreeze.isHolding);
      cloudsAutoStatus.textContent = cloudsAutoFreeze.isHolding
        ? `❄ ${Math.max(0, cloudsAutoFreeze.timerSec).toFixed(1)}s`
        : `Wait ${Math.max(0, cloudsAutoFreeze.timerSec).toFixed(1)}s`;
    }
  }

  function syncCloudsPitchPills(st) {
    cloudsPitchBtns.forEach(b => b.classList.toggle('active', parseInt(b.dataset.cloudsPitch, 10) === st));
  }
  if (btnCloudsAutoFreeze) {
    btnCloudsAutoFreeze.addEventListener('click', () => {
      cloudsAutoFreeze.enabled = !cloudsAutoFreeze.enabled;
      if (cloudsAutoFreeze.enabled) {
        cloudsAutoFreeze.isHolding = false;
        cloudsAutoFreeze.timerSec = Math.min(3.5, pickAutoFreezeSec('wait'));
        showToast('Clouds Auto-Freeze ON — catching random shimmering moments!');
      } else {
        cloudsAutoFreeze.isHolding = false;
        setCloudsFreezeUI(false);
        showToast('Clouds Auto-Freeze OFF (Manual Freeze)');
      }
      syncCloudsAutoFreezeUI();
    });
  }
  if (cloudsAutoWait) {
    cloudsAutoWait.addEventListener('change', () => {
      cloudsAutoFreeze.waitPreset = cloudsAutoWait.value;
      if (cloudsAutoFreeze.enabled && !cloudsAutoFreeze.isHolding) {
        cloudsAutoFreeze.timerSec = pickAutoFreezeSec('wait');
      }
    });
  }
  if (cloudsAutoHold) {
    cloudsAutoHold.addEventListener('change', () => {
      cloudsAutoFreeze.holdPreset = cloudsAutoHold.value;
      if (cloudsAutoFreeze.enabled && cloudsAutoFreeze.isHolding) {
        cloudsAutoFreeze.timerSec = pickAutoFreezeSec('hold');
      }
    });
  }
  if (btnCloudsFreeze) {
    btnCloudsFreeze.addEventListener('click', () => {
      const next = !audio.cloudsParams.freeze;
      setCloudsFreezeUI(next);
      if (cloudsAutoFreeze.enabled) {
        cloudsAutoFreeze.isHolding = next;
        cloudsAutoFreeze.timerSec = pickAutoFreezeSec(next ? 'hold' : 'wait');
        syncCloudsAutoFreezeUI();
      }
      showToast(next ? 'Clouds Buffer FROZEN — playing in shimmering stasis' : 'Clouds Buffer unfrozen (live capture)');
    });
  }
  cloudsPitchBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const st = parseInt(btn.dataset.cloudsPitch, 10);
      K.clPitch.setValue(st, true);
      syncCloudsPitchPills(st);
    });
  });

  // Delay selects (Period A + Period B), X-Fade/Glide Transition & Delay Etching Style Toggle
  document.getElementById('delModeSelect').addEventListener('change', (e) => audio.setDelayParam('mode', e.target.value));
  document.getElementById('delDivL').addEventListener('change', (e) => audio.setDelayParam('divL', parseFloat(e.target.value)));
  document.getElementById('delDivR').addEventListener('change', (e) => audio.setDelayParam('divR', parseFloat(e.target.value)));
  const delDivBL = document.getElementById('delDivBL');
  const delDivBR = document.getElementById('delDivBR');
  const btnDelayTransition = document.getElementById('btnDelayTransition');
  if (delDivBL) delDivBL.addEventListener('change', (e) => audio.setDelayParam('divBL', parseFloat(e.target.value)));
  if (delDivBR) delDivBR.addEventListener('change', (e) => audio.setDelayParam('divBR', parseFloat(e.target.value)));
  if (btnDelayTransition) {
    btnDelayTransition.addEventListener('click', () => {
      const next = audio.delayParams.transition === 'glide' ? 'xfade' : 'glide';
      audio.setDelayParam('transition', next);
      btnDelayTransition.textContent = next === 'glide' ? 'Glide' : 'X-Fade';
      btnDelayTransition.classList.toggle('active', next === 'xfade');
      showToast(next === 'xfade'
        ? 'Delay Morph: Clean X-Fade (zero pitch wobble between Time A ↔ B)'
        : 'Delay Morph: Analog Tape Glide (silky pitch-bending time sweeps!)');
    });
  }
  const btnDelayArtStyle = document.getElementById('btnDelayArtStyle');
  if (btnDelayArtStyle && dockArt) {
    btnDelayArtStyle.addEventListener('click', () => {
      const next = dockArt.delayStyle === 'trails' ? 'corridor' : 'trails';
      dockArt.setDelayStyle(next);
      btnDelayArtStyle.textContent = next === 'trails' ? 'Art: A' : 'Art: B';
      showToast(next === 'trails' ? 'Delay Art A: Ping-Pong Ghost Echo Orbs' : 'Delay Art B: Bouncing Acoustic Wave Corridor');
    });
  }

  // Left Tool Dock Spawn Buttons
  document.getElementById('btnAddCircle').addEventListener('click', () => {
    engine.addShape({ type: 'circle', synthType: 'feltpiano' });
    syncNodeInspector();
    activateTab('node');
  });
  document.getElementById('btnAddTriangle').addEventListener('click', () => {
    engine.addShape({ type: 'triangle', synthType: 'kalimba' });
    syncNodeInspector();
    activateTab('node');
  });
  document.getElementById('btnAddLine').addEventListener('click', () => {
    engine.addShape({ type: 'line', synthType: 'handpan' });
    syncNodeInspector();
    activateTab('node');
  });
  document.getElementById('btnAddAttractor').addEventListener('click', () => {
    engine.addShape({ type: 'attractor' });
    syncNodeInspector();
    activateTab('node');
    showToast('Drag the gold Attractor near orbs to pull & hover them');
  });
  document.getElementById('btnAddRepeller').addEventListener('click', () => {
    engine.addShape({ type: 'repeller' });
    syncNodeInspector();
    activateTab('node');
    showToast('Drag the coral Repeller near orbs to push & whip them');
  });

  // Node Inspector & Nested Node Tree Rail Controls
  const nodeTreeRail = document.getElementById('nodeTreeRail');
  const nodeTreeState = { triggersOpen: true, gravityOpen: true };
  const nodeBadge = document.getElementById('nodeBadge');
  const nodeTabTag = document.getElementById('nodeTabTag');
  const nodeVoiceRow = document.getElementById('nodeVoiceRow');
  const nodeSampleRow = document.getElementById('nodeSampleRow');
  const nodeMidiGroup = document.getElementById('nodeMidiGroup');
  const shapeSoundMode = document.getElementById('shapeSoundMode');
  const shapeSynthType = document.getElementById('shapeSynthType');
  const shapeMidiCh = document.getElementById('shapeMidiCh');
  const sampleFileInput = document.getElementById('sampleFileInput');
  const btnLoadSample = document.getElementById('btnLoadSample');
  const sampleStatus = document.getElementById('sampleStatus');
  const chkPitchTrack = document.getElementById('chkPitchTrack');
  const btnDeleteShape = document.getElementById('btnDeleteShape');

  function renderNodeTree() {
    if (!nodeTreeRail) return;
    const triggers = engine.shapes.filter(s => !s.isField);
    const fields = engine.shapes.filter(s => s.isField);

    nodeTreeRail.innerHTML = '';

    const buildGroup = (title, items, stateKey) => {
      const hdr = document.createElement('div');
      hdr.className = 'node-group-hdr';
      hdr.innerHTML = `<span>${nodeTreeState[stateKey] ? '▾' : '▸'}</span><span>${title}</span><span class="node-group-count">${items.length}</span>`;
      hdr.addEventListener('click', () => {
        nodeTreeState[stateKey] = !nodeTreeState[stateKey];
        renderNodeTree();
      });
      nodeTreeRail.appendChild(hdr);

      const list = document.createElement('div');
      list.className = `node-group-items ${nodeTreeState[stateKey] ? '' : 'collapsed'}`;

      if (!items.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:9.5px;color:#475569;padding:2px 6px;font-style:italic';
        empty.textContent = 'None added';
        list.appendChild(empty);
      } else {
        for (const s of items) {
          const row = document.createElement('div');
          row.className = `node-rail-item ${s.id === engine.selectedShapeId ? 'selected' : ''} ${s.muted ? 'muted' : ''}`;
          const isAxis = s.label === 'Center Axis';
          row.innerHTML = `
            <span class="node-rail-dot" style="background:${s.color};box-shadow:0 0 6px ${s.color}"></span>
            <span class="node-rail-name">${s.label}</span>
            <button class="node-mini-btn ${s.muted ? 'active-mute' : ''}" title="${s.muted ? 'Unmute / Enable' : 'Mute / Bypass'}">${s.muted ? '○' : '●'}</button>
            ${isAxis ? '' : '<button class="node-mini-btn del-btn" title="Remove node">×</button>'}
          `;

          row.addEventListener('click', () => {
            engine.selectedShapeId = s.id;
            s.locatePulse = 1.0; // Flash glowing locator ring around this node on the stage!
            syncNodeInspector();
          });

          const muteBtn = row.querySelector('.node-mini-btn');
          muteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            s.muted = !s.muted;
            renderNodeTree();
            showToast(`${s.label} ${s.muted ? 'muted' : 'active'}`);
          });

          const delBtn = row.querySelector('.del-btn');
          if (delBtn) {
            delBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              audio.clearSampleForShape(s.id);
              engine.removeShape(s.id);
              syncNodeInspector();
            });
          }

          list.appendChild(row);
        }
      }
      nodeTreeRail.appendChild(list);
    };

    buildGroup('Triggers', triggers, 'triggersOpen');
    buildGroup('Gravity', fields, 'gravityOpen');
  }

  function syncNodeInspector() {
    renderNodeTree();
    const s = engine.getSelectedShape();
    if (!s) {
      nodeBadge.textContent = 'No Node Selected';
      if (nodeTabTag) nodeTabTag.textContent = 'NONE';
      return;
    }
    nodeBadge.innerHTML = `<span style="width:9px;height:9px;border-radius:50%;background:${s.color};box-shadow:0 0 8px ${s.color};display:inline-block"></span>${s.label}`;
    if (nodeTabTag) nodeTabTag.textContent = s.label.toUpperCase();

    const isField = !!s.isField;
    nodeVoiceRow.style.display = isField ? 'none' : 'flex';
    nodeSampleRow.style.display = isField ? 'none' : 'flex';
    nodeMidiGroup.style.display = isField ? 'none' : 'flex';
    btnDeleteShape.style.visibility = (s.label === 'Center Axis') ? 'hidden' : 'visible';

    K.nodeSize.setValue(s.radius, false);
    K.fieldStrength.setValue(s.fieldStrength !== undefined ? s.fieldStrength : 0.75, false);
    K.nodeAngle.setValue(s.angle, false);
    K.nodePitch.setValue(s.pitchOffset, false);
    K.randVol.setValue(s.randVol, false);
    K.randPitch.setValue(s.randPitch, false);
    K.randTimbre.setValue(s.randTimbre, false);

    // Show contextual knobs: Attractors/Repellers show Size + Strength; Trigger Shapes show Audio/Humanize
    K.fieldStrength.el.style.display = isField ? 'flex' : 'none';
    K.nodeAngle.el.style.display = (s.type === 'line' || s.type === 'triangle') ? 'flex' : 'none';
    K.nodePitch.el.style.display = isField ? 'none' : 'flex';
    K.randVol.el.style.display = isField ? 'none' : 'flex';
    K.randPitch.el.style.display = isField ? 'none' : 'flex';
    K.randTimbre.el.style.display = isField ? 'none' : 'flex';

    shapeSoundMode.value = s.soundMode;
    shapeSynthType.value = s.synthType;
    shapeMidiCh.value = s.midiChannel;
    chkPitchTrack.checked = !!s.pitchTrackSample;

    const sName = audio.getSampleName(s.id);
    sampleStatus.textContent = sName ? sName : 'No sample';
  }

  shapeSoundMode.addEventListener('change', () => {
    const s = engine.getSelectedShape();
    if (s) s.soundMode = shapeSoundMode.value;
  });
  shapeSynthType.addEventListener('change', () => {
    const s = engine.getSelectedShape();
    if (s) s.synthType = shapeSynthType.value;
  });
  shapeMidiCh.addEventListener('change', () => {
    const s = engine.getSelectedShape();
    if (s) {
      s.midiChannel = Math.max(1, Math.min(16, parseInt(shapeMidiCh.value, 10) || 1));
      s.midiChannelOverride = true;
    }
  });
  chkPitchTrack.addEventListener('change', () => {
    const s = engine.getSelectedShape();
    if (s) s.pitchTrackSample = chkPitchTrack.checked;
  });

  btnLoadSample.addEventListener('click', () => {
    if (!engine.getSelectedShape()) return;
    sampleFileInput.value = '';
    sampleFileInput.click();
  });
  sampleFileInput.addEventListener('change', async () => {
    const s = engine.getSelectedShape();
    const file = sampleFileInput.files && sampleFileInput.files[0];
    if (!s || !file) return;
    try {
      sampleStatus.textContent = 'Loading...';
      await audio.loadSampleForShape(s.id, file);
      s.soundMode = 'sample';
      syncNodeInspector();
      showToast(`Loaded "${file.name}"`);
    } catch (err) {
      sampleStatus.textContent = 'Error';
      showToast(`Load failed: ${err.message}`);
    }
  });

  btnDeleteShape.addEventListener('click', () => {
    const s = engine.getSelectedShape();
    if (!s || s.label === 'Center Axis') return;
    audio.clearSampleForShape(s.id);
    engine.removeShape(s.id);
    syncNodeInspector();
  });

  // Keyboard shortcuts: Space = Play/Pause, H = Zen Mode, Esc = Exit Assign Mode
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && armedModSrcId) {
      armedModSrcId = null;
      syncModStripAndKnobs();
      renderModEditor();
      return;
    }
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      btnPlay.click();
    } else if (e.key === 'h' || e.key === 'H') {
      toggleZenMode();
    }
  });

  refreshAllModUI();
  syncPitchRangeSelects();
  syncNodeInspector();
  syncHarmonyControls();
  renderOrbMidiGrid();
})();
