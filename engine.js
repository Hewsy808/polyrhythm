// Polyrhythm Prototype — BPM-Locked Kinetic Apparatus, Trigger Geometry & Quantizer
// Modes:
//   1. "pendulum"   — Harmonic Space Pendulum Wave (Default — Lucid Rhythms style)
//   2. "epicycle"   — Epicycle Loom (concentric harmonic rings + counter-rotating sub-orbits)
//   3. "lissajous"  — Resonant Lissajous Field (phase-drifting harmonic knots)

(function (global) {
  'use strict';

  const QUANTIZE_GRIDS = {
    'OFF':   0,
    '1/128': 1 / 32,
    '1/64':  1 / 16,
    '1/32':  1 / 8,
    '1/16':  1 / 4,
    '1/16T': 1 / 6,
    '1/8':   1 / 2,
    '1/8T':  1 / 3,
    '1/4':   1.0,
    '1/4T':  2 / 3,
    '1/2':   2.0
  };

  const SHAPE_PALETTE = [
    '#38bdf8', // cyan
    '#fbbf24', // amber
    '#a78bfa', // violet
    '#34d399', // emerald
    '#f472b6', // pink
    '#fb7185'  // coral
  ];

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-9) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const ccw = (p1x, p1y, p2x, p2y, p3x, p3y) =>
      (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
    return (
      ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
      ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
    );
  }

  /**
   * Exact geometric intersection point between segments A->B and C->D, or null if they don't cross.
   */
  function segmentIntersectionPoint(ax, ay, bx, by, cx, cy, dx, dy) {
    const rX = bx - ax;
    const rY = by - ay;
    const sX = dx - cx;
    const sY = dy - cy;
    const denom = rX * sY - rY * sX;
    if (Math.abs(denom) < 1e-10) return null;
    const t = ((cx - ax) * sY - (cy - ay) * sX) / denom;
    const u = ((cx - ax) * rY - (cy - ay) * rX) / denom;
    const EPS = 1e-7;
    if (t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS) {
      const tc = Math.max(0, Math.min(1, t));
      return { x: ax + tc * rX, y: ay + tc * rY, t: tc, u };
    }
    return null;
  }

  function triangleVertices(shape) {
    const verts = [];
    for (let i = 0; i < 3; i++) {
      const a = shape.angle + (i * 2 * Math.PI) / 3 - Math.PI / 2;
      verts.push({
        x: shape.x + Math.cos(a) * shape.radius,
        y: shape.y + Math.sin(a) * shape.radius
      });
    }
    return verts;
  }

  function pointInTriangle(px, py, v0, v1, v2) {
    const sign = (ax, ay, bx, by, cx, cy) =>
      (ax - cx) * (by - cy) - (bx - cx) * (ay - cy);
    const d1 = sign(px, py, v0.x, v0.y, v1.x, v1.y);
    const d2 = sign(px, py, v1.x, v1.y, v2.x, v2.y);
    const d3 = sign(px, py, v2.x, v2.y, v0.x, v0.y);
    const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
    const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
    return !(hasNeg && hasPos);
  }

  function lineEndpoints(shape) {
    const half = shape.radius;
    const dx = Math.cos(shape.angle) * half;
    const dy = Math.sin(shape.angle) * half;
    return {
      x1: shape.x - dx, y1: shape.y - dy,
      x2: shape.x + dx, y2: shape.y + dy
    };
  }

  class PolyrhythmEngine {
    constructor() {
      // Musical & Clock State (always BPM-locked)
      this.bpm = 112;
      this.macroBars = 32;
      this.quantizeGrid = '1/128';
      this.quantizeStrength = 1.0;
      this.rootMidi = 36; // C2 — pitch class anchor (36..47)
      this.lowOctave = 2;    // Bottom note octave (1..6 -> e.g. D1..D6)
      this.highOctave = 5.5; // Top note octave (2..8 -> default 5.5 = 3.5-oct span C2..F#5)
      this.scaleName = 'Natural Minor';
      this.octaveSpan = 3.5; // Kept synced with (highOctave - lowOctave)
      this.pitchMode = 'bar'; // Default ON: 'bar' (True Scale bar keyboard) | 'orb' (each orb owns its note)
      this.useLogScale = false; // Default unselected (Linear); toggle ON for faint logarithmic scale weighting!
      this.tonalTilt = 0.0; // Bipolar register tilt: -1 (Bass Weight / tame highs) .. 0 (Balanced) .. +1 (Top Note Prominence)
      this.breath = 0.0;    // Musical Sparsity / Rest Probability (0..0.85, bass stays grounded while highs breathe!)
      this.sustain = 0.0;   // Register-Aware Articulation (-1 = Crisp Pluck, 0 = Natural, +1 = Lush Bass/Mid Pedal)
      this.harmony = global.PolyHarmony ? new global.PolyHarmony.PolyHarmonyEngine() : null;

      // Apparatus State — Default to Space Pendulum Wave!
      this.apparatus = 'pendulum';
      this.orbCount = 12;
      this.epicycleDepth = 0.28;
      this.phaseSpread = 1.0;       // Harmonic speed spread between orbs (0.25..2.0)
      this.motionWarp = 0.0;        // -1 (hover across center) .. 0 (pure sine) .. +1 (gravity whip)
      this.evolutionDrift = 0.20;
      this.harmonicDrift = 0.30;    // Probability/rate of 1–2 orbs drifting to 3rd/5th/7th/11th harmonies
      this.consonanceWeight = 0.75; // 0 = raw scale, 1 = pure consonant chordal voicing (avoids 2nds/6ths)

      // Transport State
      this.playing = false;
      this.beatPos = 0;

      this.orbs = [];
      this.orbChannels = [];   // Persistent per-orb MIDI channel assignments (1..16)
      this.orbNoteShifts = []; // Persistent per-orb in-scale note shifts (-7..+7, DAW-automatable!)
      this.ripples = [];
      this.sparks = [];
      this.dust = [];
      this.axisHotspots = [];
      this.midiLog = [];

      this.nextShapeId = 1;
      this.shapes = [];
      this.selectedShapeId = null;

      this.loadDefaultLayoutForApparatus(this.apparatus);
      this.rebuildOrbs();
    }

    loadDefaultLayoutForApparatus(mode) {
      this.shapes = [];
      this.nextShapeId = 1;

      // Tailored Center Axis span per apparatus so bottom-most orb hits C2 cleanly
      // and top-most orbs never fly past the bar endpoints!
      let axisY = 0.0;
      let axisRad = 0.74;
      if (mode === 'pendulum') {
        axisY = 0.05;
        axisRad = 0.65; // spans -0.60 .. +0.70 (orbs cross at -0.54 .. +0.64!)
      } else if (mode === 'wave') {
        axisY = 0.0;
        axisRad = 0.68; // spans -0.68 .. +0.68 (orbs cross at -0.62 .. +0.62!)
      } else if (mode === 'orbit' || mode === 'binary' || mode === 'gravity' || mode === 'comet') {
        axisY = 0.0;
        axisRad = 0.86; // spans -0.86 .. +0.86 (catches full outer comets & orbitals even at 100% Slow Drift!)
      } else {
        axisY = 0.0;
        axisRad = 0.72; // infinity & vortex
      }

      this.addShape({
        type: 'line',
        label: 'Center Axis',
        x: 0.0, y: axisY,
        radius: axisRad,
        angle: Math.PI / 2,
        color: '#38bdf8',
        soundMode: 'synth',
        synthType: 'warmfm',
        pitchOffset: 0,
        pitchTrackSample: true,
        randVol: 0.14,
        randPitch: 4,
        randTimbre: 0.22,
        midiChannel: 1
      });

      this.selectedShapeId = this.shapes[0].id;
    }

    addShape(opts) {
      const id = this.nextShapeId++;
      const type = opts.type || 'circle';
      const isField = (type === 'attractor' || type === 'repeller');
      const defaultColor = type === 'attractor'
        ? '#fbbf24' // warm golden singularity
        : (type === 'repeller' ? '#fb7185' : SHAPE_PALETTE[(id - 1) % SHAPE_PALETTE.length]);
      const color = opts.color || defaultColor;
      const defaultLabels = {
        circle: 'Ring',
        triangle: 'Prism',
        line: 'Beam',
        attractor: 'Attractor',
        repeller: 'Repeller'
      };
      const shape = {
        id,
        type,
        isField, // Attractors & Repellers bend orb trajectories/speed instead of triggering notes
        fieldStrength: opts.fieldStrength !== undefined ? opts.fieldStrength : 0.75,
        label: opts.label || `${defaultLabels[type] || 'Zone'} ${id}`,
        x: opts.x !== undefined ? opts.x : (Math.random() * 0.55 - 0.275),
        y: opts.y !== undefined ? opts.y : (Math.random() * 0.55 - 0.275),
        radius: opts.radius !== undefined ? opts.radius : (type === 'line' ? 0.32 : (isField ? 0.26 : 0.20)),
        angle: opts.angle || 0,
        color,
        soundMode: opts.soundMode || 'synth',
        synthType: opts.synthType || 'lush',
        pitchOffset: opts.pitchOffset !== undefined ? opts.pitchOffset : 0,
        pitchTrackSample: opts.pitchTrackSample !== undefined ? opts.pitchTrackSample : true,
        sampleCutoff: opts.sampleCutoff || 9500,
        randVol: opts.randVol !== undefined ? opts.randVol : 0.12,
        randPitch: opts.randPitch !== undefined ? opts.randPitch : 5,
        randTimbre: opts.randTimbre !== undefined ? opts.randTimbre : 0.18,
        midiChannel: opts.midiChannel || ((id - 1) % 16) + 1,
        muted: false,
        locatePulse: 0,
        flash: 0,
        beamEnergy: 0
      };
      this.shapes.push(shape);
      this.selectedShapeId = id;
      return shape;
    }

    removeShape(id) {
      this.shapes = this.shapes.filter(s => s.id !== id);
      if (this.selectedShapeId === id) {
        this.selectedShapeId = this.shapes.length ? this.shapes[0].id : null;
      }
    }

    getSelectedShape() {
      return this.shapes.find(s => s.id === this.selectedShapeId) || null;
    }

    rebuildOrbs() {
      this.orbs = [];
      for (let i = 0; i < this.orbCount; i++) {
        const frac = this.orbCount > 1 ? i / (this.orbCount - 1) : 0.5;
        // Apparent smooth prism gradient: Highest note (frac=0) = vivid Neon Blue (196°),
        // stepping clearly through Cobalt -> Indigo -> Violet -> Mauve/Pink -> Crimson -> Deep Rich Red (358°)!
        const hue = (196 + Math.pow(frac, 0.92) * 162) % 360;
        const sat = 95 + (1 - frac) * 5;
        const light = 70 - frac * 22;      // 70% blazing neon blue at top -> 48% deep rich ruby red at bottom
        const glowLight = 60 - frac * 20;  // 60% neon blue aura -> 40% deep crimson aura
        if (!this.orbChannels[i]) this.orbChannels[i] = 1;
        if (this.orbNoteShifts[i] === undefined) this.orbNoteShifts[i] = 0;
        this.orbs.push({
          index: i,
          hue,
          color: `hsl(${hue.toFixed(0)}, ${sat.toFixed(0)}%, ${light.toFixed(0)}%)`,
          glowColor: `hsl(${hue.toFixed(0)}, 100%, ${glowLight.toFixed(0)}%)`,
          midiChannel: this.orbChannels[i],
          noteShiftDeg: this.orbNoteShifts[i],
          x: 0,
          y: 0,
          prevX: 0,
          prevY: 0,
          trail: [],
          flash: 0,
          ringBloom: 0,      // Quick silky Gaussian bloom pulse right around the ring/orbit on crossing!
          orbitGlow: 0,      // Lingering orbit/string glow (holds ~0.75s bright, then fades naturally over ~2.5s!)
          orbitHoldSec: 0,
          energy: 0.35, // 0..1 post-crossing glow that fades proportionally to each orb's swing arc
          halfPeriodSec: 1.5,
          // Harmonic Drift state (occasional 3rd, 5th, 7th, or 11th scale-degree shift)
          harmonicOffsetDeg: 0,
          harmonicHitsLeft: 0,
          harmonicVisualShift: 0,
          // Continuous integrated phase (radians) — prevents phase jumps/teleports when modulating Spread or Macro Cycle!
          phase: 0,
          // Live Attractor/Repeller gravity perturbation (smooth spatial pull/push + hover/whip time warp!)
          fieldDx: 0,
          fieldDy: 0,
          phaseOffsetBeats: 0,
          lastHitBeat: new Map(),
          lastScheduledBeat: new Map()
        });
      }
      // Compute initial positions at current beatPos
      for (const orb of this.orbs) {
        orb.phase = (this.beatPos / (this.macroBars * 4)) * Math.PI * 2 * this._orbOscCount(orb.index);
        const p = this.computeOrbPosition(orb.index, this.beatPos, orb.phase);
        orb.x = orb.prevX = p.x;
        orb.y = orb.prevY = p.y;
        orb.anchorX = p.anchorX;
        orb.anchorY = p.anchorY;
        orb.baseRadius = p.baseRadius;
      }
      this.rebuildOrbVoicing();
    }

    /**
     * Musical consonance score for a semitone interval (0..11) relative to root.
     * Strongly favors Root (0), 5th (7), 3rd (3/4), 7th (10/11) and de-weights
     * rubbing 2nds (1/2), 6ths (8/9), and tritones (6) — especially in lower octaves
     * or when many orbs (10–16) are playing simultaneously.
     */
    _intervalConsonance(semi, octave) {
      const baseScores = {
        0:  1.00, // Root (pillar)
        7:  0.96, // Perfect 5th (pillar)
        3:  0.88, // Minor 3rd (warm pillar)
        4:  0.88, // Major 3rd (warm pillar)
        10: 0.74, // Minor 7th (lush extension)
        11: 0.70, // Major 7th (dreamy extension)
        5:  0.66, // Perfect 4th (open sus)
        2:  octave >= 2 ? 0.50 : 0.24, // 2nd / 9th (nice high, muddy low)
        9:  octave >= 2 ? 0.42 : 0.20, // Major 6th (avoid clustering low)
        8:  octave >= 2 ? 0.32 : 0.14, // Minor 6th (rubs against 5th!)
        6:  0.16, // Tritone
        1:  0.10  // Minor 2nd (strong clash)
      };
      return baseScores[((semi % 12) + 12) % 12] ?? 0.5;
    }

    /**
     * Immediately snaps all harmonically drifted orbs back to their home scale degree.
     * Called whenever Harm Drift is turned down to 0% or phase is reset.
     */
    clearHarmonicDrift() {
      for (const orb of this.orbs) {
        orb.harmonicOffsetDeg = 0;
        orb.harmonicHitsLeft = 0;
        orb.harmonicVisualShift = 0;
      }
    }

    /**
     * Single source of truth for the True Scale bar keyboard!
     * Returns the strictly ascending array of active scale degrees along the Center Axis,
     * filtered cleanly by Harmony Focus (`consonanceWeight`) with ZERO collapsed dead zones:
     *   - Harmony  0–20%: Full raw scale (every note of the scale gets its own fret)
     *   - Harmony 20–55%: Drops rubbing minor 2nds / tritones / low minor 6ths
     *   - Harmony 55–85%: Lush 5-note pentatonic / 7th-9th chord keyboard
     *   - Harmony 85–95%: Pure 7th chord tones (1, 3, 5, 7)
     *   - Harmony 96–100%: Pure triad pillars (1, 3, 5)
     */
    /**
     * Exact MIDI note at the bottom of the Center Axis (Root pitch class at `lowOctave`),
     * and effective octave span (`highOctave - lowOctave`, clamped >= 1.0).
     */
    getBottomMidi() {
      const rootPc = ((this.rootMidi % 12) + 12) % 12;
      const oct = Math.max(1, Math.min(6, Math.round(this.lowOctave || 2)));
      return Math.max(24, Math.min(84, (oct + 1) * 12 + rootPc));
    }

    getEffectiveSpan() {
      const low = Math.max(1, Math.min(6, this.lowOctave || 2));
      const high = Math.max(low + 1, Math.min(8, this.highOctave || 5.5));
      this.octaveSpan = high - low;
      return this.octaveSpan;
    }

    setPitchRange(lowOct, highOct) {
      let lo = Math.max(1, Math.min(6, Number(lowOct) || 2));
      let hi = Math.max(2, Math.min(8, Number(highOct) || 5.5));
      if (hi - lo < 1.0) {
        hi = Math.min(8, lo + 1.0);
        if (hi - lo < 1.0) lo = Math.max(1, hi - 1.0);
      }
      this.lowOctave = lo;
      this.highOctave = hi;
      this.octaveSpan = hi - lo;
      this.rebuildOrbVoicing();
    }

    getTrueScaleDegrees() {
      const intervals = global.PolyAudio.SCALES[this.scaleName] || global.PolyAudio.SCALES['Natural Minor'];
      const scaleLen = intervals.length;
      const totalDegrees = Math.round(this.getEffectiveSpan() * scaleLen);
      const w = Math.max(0, Math.min(1, this.consonanceWeight));

      let minCons = 0.0;
      if (w >= 0.96) minCons = 0.85;
      else if (w >= 0.85) minCons = 0.70;
      else if (w >= 0.55) minCons = 0.55;
      else if (w >= 0.20) minCons = 0.26;

      const degrees = [];
      for (let d = 0; d <= totalDegrees; d++) {
        if (d === 0) {
          degrees.push(0);
          continue;
        }
        if (minCons <= 0) {
          degrees.push(d);
          continue;
        }
        const oct = Math.floor(d / scaleLen);
        const semi = intervals[((d % scaleLen) + scaleLen) % scaleLen];
        const cons = this._intervalConsonance(semi, oct);
        if (cons >= minCons) {
          degrees.push(d);
        }
      }
      // Safety fallback for exotic scales (e.g. Whole Tone) so keyboard always stays rich
      if (degrees.length < 6) {
        degrees.length = 0;
        for (let d = 0; d <= totalDegrees; d++) degrees.push(d);
      }
      return degrees;
    }

    /**
     * Exact monotonic bar-position <-> note-index curve (and its exact inverse for the visual ruler!).
     * When Log Scale is ON:
     *   - Bass notes at the bottom (barFrac near 0) are SPREAD WIDER (fewer bass notes clustered down bottom).
     *   - Mid & upper zone (where most pendulums/orbs cross) gets the MOST key resolution & dynamic range!
     */
    barFracToNoteNorm(barFrac) {
      const f = Math.max(0, Math.min(1, barFrac));
      return this.useLogScale ? Math.pow(f, 1.38) : f;
    }

    noteNormToBarFrac(noteNorm) {
      const n = Math.max(0, Math.min(1, noteNorm));
      return this.useLogScale ? Math.pow(n, 1 / 1.38) : n;
    }

    /**
     * Precompute a musically balanced, consonance-weighted scale degree for every orb.
     * - Harmony = 0%: 100% pure raw scale steps along the curve (all 2nds/4ths/6ths intact).
     * - Harmony = 50–75%: lush 7th/9th chordal voicing avoiding muddy low-register clashes.
     * - Harmony = 100%: pure consonant chord pillars (Root, 3rd, 5th, octave/7th).
     * - Bottom-most orb is ALWAYS exact Root (degree 0 = C2).
     */
    rebuildOrbVoicing() {
      const N = this.orbs.length;
      if (!N) return;

      const intervals = global.PolyAudio.SCALES[this.scaleName] || global.PolyAudio.SCALES['Natural Minor'];
      const scaleLen = intervals.length;
      const bottomMidi = this.getBottomMidi();
      const totalDegrees = Math.round(this.getEffectiveSpan() * scaleLen);

      const w = Math.max(0, Math.min(1, this.consonanceWeight));

      // Assign from bottom orb (N-1, bass anchor) up to top orb (0, highs)
      let prevMidi = -999;
      let prevDeg = -999;
      for (let i = N - 1; i >= 0; i--) {
        const orb = this.orbs[i];
        const heightFrac = N > 1 ? (N - 1 - i) / (N - 1) : 0;
        const curveFrac = this.useLogScale
          ? (Math.log(1 + heightFrac * 4.5) / Math.log(1 + 4.5))
          : heightFrac;
        const idealDeg = curveFrac * totalDegrees;

        if (i === N - 1) {
          // Bottom-most orb ALWAYS anchors on exact bottom note (e.g. C2, D1, D3)
          orb.baseScaleDegree = 0;
          prevDeg = 0;
          prevMidi = global.PolyAudio.scaleDegreeToMidi(bottomMidi, this.scaleName, 0);
          orb.baseMidi = prevMidi;
          continue;
        }

        // At Harmony = 0%, map directly to raw scale degrees with ZERO consonance bias!
        if (w <= 0.01) {
          const rawDeg = Math.max(prevDeg + 1, Math.round(idealDeg));
          orb.baseScaleDegree = rawDeg;
          prevDeg = rawDeg;
          prevMidi = global.PolyAudio.scaleDegreeToMidi(bottomMidi, this.scaleName, rawDeg);
          orb.baseMidi = prevMidi;
          continue;
        }

        // Evaluate candidate scale degrees near the ideal slot
        const center = Math.round(idealDeg);
        const searchRad = w >= 0.70 ? 3 : 2;
        let bestDeg = Math.max(prevDeg + 1, center);
        let bestScore = -1e9;

        for (let d = Math.max(1, center - searchRad); d <= Math.min(totalDegrees + 4, center + searchRad); d++) {
          const oct = Math.floor(d / scaleLen);
          const semi = intervals[((d % scaleLen) + scaleLen) % scaleLen];
          const midi = global.PolyAudio.scaleDegreeToMidi(this.rootMidi, this.scaleName, d);
          const cons = this._intervalConsonance(semi, oct);

          // 1. Proximity to ideal slot (relaxes as Harmony increases so orbs snap to chord pillars!)
          const distPenalty = Math.abs(d - idealDeg) * (0.62 - w * 0.44);
          // 2. Musical consonance reward (favors 1, 3, 5, 7 over 2nds/6ths)
          let consReward = cons * (w * 2.2);
          // Above 75% Harmony, progressively filter out non-chord tones (2nds, 4ths, 6ths, tritones)
          // and at 95–100% lock strongly to pure triads/5ths (Root, 3rd, 5th)!
          if (w > 0.70 && cons < 0.70) {
            consReward -= (w - 0.70) * 5.2;
          }
          if (w > 0.90 && cons < 0.85) {
            consReward -= (w - 0.90) * 6.5;
          }
          // 3. Strongly avoid duplicate pitch or harsh minor-2nd rub with neighbor below
          let clashPenalty = 0;
          if (d <= prevDeg) clashPenalty += 3.5;
          if (Math.abs(midi - prevMidi) === 1) clashPenalty += 1.8 * w;
          if (Math.abs(midi - prevMidi) === 2 && oct < 2) clashPenalty += 0.85 * w;

          const score = consReward - distPenalty - clashPenalty;
          if (score > bestScore) {
            bestScore = score;
            bestDeg = d;
          }
        }

        orb.baseScaleDegree = bestDeg;
        prevDeg = bestDeg;
        prevMidi = global.PolyAudio.scaleDegreeToMidi(bottomMidi, this.scaleName, bestDeg);
        orb.baseMidi = prevMidi;
      }
      if (N > 0) {
        this.orbs[N - 1].baseMidi = global.PolyAudio.scaleDegreeToMidi(bottomMidi, this.scaleName, 0);
      }
    }

    setOrbChannel(orbIndex, ch) {
      const clamped = Math.max(1, Math.min(16, Math.round(ch)));
      this.orbChannels[orbIndex] = clamped;
      if (this.orbs[orbIndex]) this.orbs[orbIndex].midiChannel = clamped;
    }

    setOrbNoteShift(orbIndex, degShift) {
      const clamped = Math.max(-7, Math.min(7, Math.round(degShift)));
      this.orbNoteShifts[orbIndex] = clamped;
      if (this.orbs[orbIndex]) this.orbs[orbIndex].noteShiftDeg = clamped;
    }

    applyOrbChannelPreset(mode) {
      const N = this.orbs.length;
      for (let i = 0; i < N; i++) {
        let ch = 1;
        if (mode === 'all1') {
          ch = 1;
        } else if (mode === 'bands') {
          // Top highs = Ch 1, Mids = Ch 2, Lower bass = Ch 3
          const frac = N > 1 ? i / (N - 1) : 0;
          ch = frac < 0.38 ? 1 : (frac < 0.75 ? 2 : 3);
        } else if (mode === 'alt') {
          ch = (i % 2) + 1;
        } else if (mode === 'quad') {
          ch = (i % 4) + 1;
        } else if (mode === 'split') {
          ch = (i % 16) + 1;
        }
        this.setOrbChannel(i, ch);
      }
    }

    /**
     * Shapes a raw cosine/sine wave (-1..1) with `motionWarp`:
     *   motionWarp > 0: Gravity Whip (lingers at outer peaks, whips faster across center!)
     *   motionWarp < 0: Dreamy Hover (glides briskly outside, lingers softly near center!)
     */
    _warpWave(v) {
      if (Math.abs(this.motionWarp) < 0.01) return v;
      const s = Math.sign(v);
      const a = Math.abs(v);
      // Exponent < 1 pushes values toward +/-1 (lingers at edges, whips across 0)
      // Exponent > 1 pushes values toward 0 (hovers slowly near 0)
      const exp = this.motionWarp > 0
        ? (1 - this.motionWarp * 0.58)
        : (1 + (-this.motionWarp) * 1.15);
      return s * Math.pow(a, exp);
    }

    /**
     * Harmonic oscillation count per macro cycle for orb `i`.
     * Used as angular velocity for continuous phase integration so modulating Spread NEVER teleports orbs!
     */
    _orbOscCount(i) {
      const N = Math.max(1, this.orbCount);
      const u = N > 1 ? i / (N - 1) : 0.5;
      const slowFactor = Math.pow(1 - u, 0.72);
      if (this.apparatus === 'pendulum' || this.apparatus === 'wave') {
        return Math.max(3, Math.round(4 + slowFactor * (14 * this.phaseSpread)));
      }
      if (this.apparatus === 'orbit' || this.apparatus === 'infinity') {
        return Math.max(2, Math.round(3 + slowFactor * (12 * this.phaseSpread)));
      }
      if (this.apparatus === 'binary' || this.apparatus === 'comet') {
        return Math.max(2, Math.round(3 + slowFactor * (9 * this.phaseSpread)));
      }
      // gravity & vortex
      return Math.max(2, Math.round(3 + slowFactor * (11 * this.phaseSpread)));
    }

    computeOrbPosition(i, beat, explicitPhase) {
      const N = Math.max(1, this.orbCount);
      const frac = N > 1 ? i / (N - 1) : 0.5;
      const macroBeats = this.macroBars * 4;
      const cyclePhase = (beat / macroBeats) * Math.PI * 2;
      const orbRef = this.orbs[i];
      const visShift = orbRef ? (orbRef.harmonicVisualShift || 0) : 0;
      const oscCount = this._orbOscCount(i);
      const basePhase = explicitPhase !== undefined ? explicitPhase : (cyclePhase * oscCount);

      // Slow Drift (evolutionDrift): organic multi-bar amplitude breathing + subtle staggered phase sway!
      // At 0%, strictly 1.0 breath and 0.0 phase sway (100% rigid precision).
      const driftAmt = this.evolutionDrift;
      const driftWave = driftAmt > 0.001 ? Math.sin(beat * 0.22 + i * 0.55) : 0;
      const driftPhase = driftAmt > 0.001 ? (driftAmt * 0.28 * Math.sin(beat * 0.14 + i * 0.78)) : 0;

      if (this.apparatus === 'pendulum') {
        // MODE 1: Space Pendulum Wave
        const u = frac;
        const lenCurve = 0.45 * u + 0.55 * Math.pow(u, 1.85);
        const length = 0.30 + lenCurve * 1.18 + visShift * 0.045;

        const breath = 1 + driftAmt * 0.26 * driftWave;
        const thetaMax = 0.78 * breath;
        const theta = thetaMax * this._warpWave(Math.cos(basePhase + driftPhase));
        const pivotY = -0.84;
        const x = Math.sin(theta) * length;
        const y = pivotY + Math.cos(theta) * length;
        return { x, y, anchorX: 0, anchorY: pivotY, baseRadius: length, oscCount };
      }

      if (this.apparatus === 'orbit') {
        // MODE 2: Orbital Rings — concentric flyers sweeping cleanly across the Center Axis!
        const u = frac;
        const rCurve = 0.45 * u + 0.55 * Math.pow(u, 1.55);
        const radius = 0.14 + rCurve * 0.59 + visShift * 0.03;
        const dir = (i % 2 === 0) ? 1 : -1;
        // Strict monotonic eccentricity (|ecc| <= 0.44) prevents backwards jitter across x=0!
        const rawAngle = basePhase * dir + driftPhase;
        const ecc = Math.max(-0.44, Math.min(0.44, this.motionWarp * 0.35));
        const angle = rawAngle + ecc * Math.sin(rawAngle * 2);
        const breath = 1 + driftAmt * 0.16 * driftWave;
        const rEff = Math.min(0.83, radius * breath);
        const x = Math.cos(angle) * rEff;
        const y = Math.sin(angle) * rEff;
        return { x, y, anchorX: 0, anchorY: 0, baseRadius: rEff, oscCount };
      }

      if (this.apparatus === 'wave') {
        // MODE 3: Harmonic Wave Lanes — horizontal gliding orbs slicing through the Center Axis!
        const u = frac;
        const yCurve = 0.45 * u + 0.55 * Math.pow(u, 1.7);
        const y = -0.62 + yCurve * 1.24 + visShift * 0.04;
        const breath = 1 + driftAmt * 0.26 * driftWave;
        const amp = (0.48 + (1 - Math.abs(u - 0.5) * 1.2) * 0.28) * breath;
        const x = this._warpWave(Math.cos(basePhase + driftPhase)) * amp;
        return { x, y, anchorX: -amp, anchorY: y, laneAmp: amp, baseRadius: amp, oscCount };
      }

      if (this.apparatus === 'infinity') {
        // MODE 4: Infinity Ribbons — nested figure-8 lemniscates weaving through the Center Axis!
        const u = frac;
        const yCurve = 0.45 * u + 0.55 * Math.pow(u, 1.65);
        const centerY = -0.56 + yCurve * 1.12 + visShift * 0.04;
        const breath = 1 + driftAmt * 0.26 * driftWave;
        const t = basePhase + (i % 2 === 0 ? 0 : Math.PI) + driftPhase;
        const ampX = (0.36 + (1 - Math.abs(u - 0.5) * 1.1) * 0.40) * breath;
        const ampY = (0.11 + 0.06 * Math.sin(u * Math.PI)) * breath;
        // Classic lemniscate (∞) figure-8 centered at (0, centerY)
        const x = this._warpWave(Math.sin(t)) * ampX;
        const y = centerY + Math.sin(t * 2) * ampY;
        return { x, y, anchorX: 0, anchorY: centerY, baseRadius: ampX, ampY, oscCount };
      }

      if (this.apparatus === 'gravity') {
        // MODE 5: Gravity Slingshot — eccentric comet loops whipping fast through the Center Axis!
        const u = frac;
        const yCurve = 0.45 * u + 0.55 * Math.pow(u, 1.65);
        const centerY = -0.54 + yCurve * 1.08 + visShift * 0.04;
        const breath = 1 + driftAmt * 0.16 * driftWave;
        const dir = (i % 2 === 0) ? 1 : -1;
        const rawT = basePhase * dir + driftPhase;
        // Strict monotonic ecc <= 0.44 guarantees dt/d(rawT) >= 0.12 > 0 everywhere (zero triple-crossing!)
        const ecc = Math.max(-0.44, Math.min(0.44, 0.26 + this.motionWarp * 0.18));
        const t = rawT + ecc * Math.sin(rawT * 2);
        const rx = (0.44 + 0.32 * Math.sin((0.15 + u * 0.75) * Math.PI)) * breath;
        const ry = (0.13 + 0.07 * (1 - u)) * breath;
        const tilt = (i % 2 === 0 ? 0.20 : -0.20) + driftAmt * 0.10 * driftWave;
        const ex = Math.cos(t) * rx;
        const ey = Math.sin(t) * ry;
        const x = ex * Math.cos(tilt) - ey * Math.sin(tilt);
        const y = Math.max(-0.83, Math.min(0.83, centerY + ex * Math.sin(tilt) + ey * Math.cos(tilt)));
        return { x, y, anchorX: 0, anchorY: centerY, baseRadius: rx, ry, tilt, oscCount };
      }

      if (this.apparatus === 'binary') {
        // MODE 6: Binary Star Dance — twin orbiting gravity wells creating precessing rosette slingshots!
        const u = frac;
        const rCurve = 0.45 * u + 0.55 * Math.pow(u, 1.6);
        const dir = (i % 2 === 0) ? 1 : -1;
        const rawT = basePhase * dir + driftPhase;
        const ecc = Math.max(-0.44, Math.min(0.44, 0.24 + this.motionWarp * 0.20));
        const t = rawT + ecc * Math.sin(rawT * 2);
        // Slow gravitational precession rotates each elliptical petal over the macro cycle!
        const precess = cyclePhase * (i % 2 === 0 ? 1 : -1) + u * Math.PI * 0.65;
        const rx = Math.min(0.82, (0.28 + rCurve * 0.48) * (1 + driftAmt * 0.15 * driftWave));
        const ry = rx * (0.34 + 0.16 * Math.sin(u * Math.PI));
        const ex = Math.cos(t) * rx;
        const ey = Math.sin(t) * ry;
        const x = ex * Math.cos(precess) - ey * Math.sin(precess);
        const y = ex * Math.sin(precess) + ey * Math.cos(precess);
        return { x, y, anchorX: 0, anchorY: 0, baseRadius: rx, ry, tilt: precess, oscCount };
      }

      if (this.apparatus === 'comet') {
        // MODE 8: Comet Dive — spacious, meditative Keplerian comet orbits!
        // Orbs drift slowly high out in deep space, then plunge gracefully down through the Center Axis
        // ONLY twice per long orbit — lush generative breathing room + wide True Scale intervals!
        const u = frac;
        const yCurve = 0.42 * u + 0.58 * Math.pow(u, 1.55);
        const centerY = -0.48 + yCurve * 0.96 + visShift * 0.04;
        const dir = (i % 2 === 0) ? 1 : -1;
        const rawT = basePhase * dir + driftPhase;
        // Strict monotonic Keplerian speed-up near perihelion (center) & slow dreamy hover at aphelion (outer arc)
        const ecc = Math.max(-0.44, Math.min(0.44, 0.30 + this.motionWarp * 0.14));
        const t = rawT + ecc * Math.sin(rawT * 2);
        const breath = 1 + driftAmt * 0.15 * driftWave;
        const rx = (0.48 + 0.32 * Math.sin((0.12 + u * 0.78) * Math.PI)) * breath;
        const ry = (0.24 + 0.14 * (1 - Math.abs(u - 0.5) * 1.4)) * breath;
        // Gently alternating steep comet inclination so each orb crosses at contrasting high & low notes!
        const tilt = (i % 2 === 0 ? 0.42 : -0.42) + driftAmt * 0.12 * driftWave;
        const ex = Math.cos(t) * rx;
        const ey = Math.sin(t) * ry;
        const x = ex * Math.cos(tilt) - ey * Math.sin(tilt);
        const y = Math.max(-0.82, Math.min(0.82, centerY + ex * Math.sin(tilt) + ey * Math.cos(tilt)));
        return { x, y, anchorX: 0, anchorY: centerY, baseRadius: rx, ry, tilt, oscCount };
      }

      // MODE 7: Tidal Well Spiral — comets dive in fast toward the Center Axis, whip through, and arc back out!
      const u = frac;
      const yCurve = 0.45 * u + 0.55 * Math.pow(u, 1.65);
      const centerY = -0.56 + yCurve * 1.12 + visShift * 0.04;
      const dir = (i % 2 === 0) ? 1 : -1;
      const rawT = basePhase * dir + driftPhase;
      // Strict monotonic ecc <= 0.45 gives dramatic tidal acceleration into x=0 with ZERO backwards wiggle!
      const ecc = Math.max(-0.45, Math.min(0.45, 0.32 + this.motionWarp * 0.13));
      const t = rawT + ecc * Math.sin(rawT * 2);
      const breath = 1 + driftAmt * 0.22 * driftWave;
      const maxX = (0.42 + 0.36 * Math.sin((0.1 + u * 0.8) * Math.PI)) * breath;
      // Pinch Y inward near the center like a tidal gravitational funnel!
      const x = Math.cos(t) * maxX;
      const pinch = 0.25 + 0.75 * Math.abs(Math.cos(t));
      const y = centerY + Math.sin(t) * (0.18 * pinch);
      return { x, y, anchorX: 0, anchorY: centerY, baseRadius: maxX, oscCount };
    }

    /**
     * Evaluate position including live Attractor/Repeller gravity perturbations.
     */
    _orbPosWithFields(orb, beat, explicitPhase) {
      const p = this.computeOrbPosition(orb.index, beat, explicitPhase);
      return {
        ...p,
        x: p.x + (orb.fieldDx || 0),
        y: p.y + (orb.fieldDy || 0)
      };
    }

    step(dtSec, audioNow, onTrigger, clockAnchor) {
      for (const s of this.shapes) {
        s.flash = Math.max(0, s.flash - dtSec * 3.2);
        s.locatePulse = Math.max(0, (s.locatePulse || 0) - dtSec * 1.45);
        s.beamEnergy = (s.beamEnergy || 0) * Math.exp(-dtSec / 0.72);
        if (s.beamEnergy < 0.005) s.beamEnergy = 0;
      }
      for (const orb of this.orbs) {
        orb.flash = Math.max(0, orb.flash - dtSec * 3.6);
        // Quick, silky outer bloom pulse right around the ring/orbit (~0.45s smooth exponential decay)
        if (orb.ringBloom > 0) {
          orb.ringBloom *= Math.exp(-dtSec / 0.19);
          if (orb.ringBloom < 0.004) orb.ringBloom = 0;
        }
        // Lingering orbit/string illumination: hold bright for ~0.75s after crossing,
        // then smoothly decay exponentially over ~2.5–3s!
        if (orb.orbitHoldSec > 0) {
          orb.orbitHoldSec = Math.max(0, orb.orbitHoldSec - dtSec);
        } else if (orb.orbitGlow > 0) {
          orb.orbitGlow *= Math.exp(-dtSec / 1.25);
          if (orb.orbitGlow < 0.004) orb.orbitGlow = 0;
        }
        // Arc-proportional glow decay: slow wide-arc bass orbs fade luxuriously,
        // fast short-arc high orbs fade crisply until their next peak crossing!
        const tau = Math.max(0.28, (orb.halfPeriodSec || 1.2) * 0.52);
        orb.energy = 0.18 + (orb.energy - 0.18) * Math.exp(-dtSec / tau);
        // Smoothly glide visual drift indicator toward current harmonic offset
        const targetVis = orb.harmonicOffsetDeg !== 0 ? Math.sign(-orb.harmonicOffsetDeg) : 0;
        orb.harmonicVisualShift += (targetVis - orb.harmonicVisualShift) * Math.min(1, dtSec * 3.5);
      }
      for (let i = this.dust.length - 1; i >= 0; i--) {
        const d = this.dust[i];
        d.age += dtSec;
        d.x += d.vx * dtSec;
        d.y += d.vy * dtSec;
        d.vx *= (1 - dtSec * 1.4);
        d.vy *= (1 - dtSec * 1.4);
        if (d.age >= d.maxAge) this.dust.splice(i, 1);
      }
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.age += dtSec;
        if (r.age >= r.maxAge) this.ripples.splice(i, 1);
      }
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        sp.age += dtSec;
        sp.x += sp.vx * dtSec;
        sp.y += sp.vy * dtSec;
        // Natural fluid air-drag deceleration + tiny organic upward/lateral float
        const drag = Math.exp(-dtSec * (sp.drag || 2.6));
        sp.vx *= drag;
        sp.vy *= drag;
        sp.vy -= dtSec * 0.006;
        if (sp.age >= sp.maxAge) this.sparks.splice(i, 1);
      }
      for (let i = this.axisHotspots.length - 1; i >= 0; i--) {
        const hs = this.axisHotspots[i];
        hs.age += dtSec;
        if (hs.age >= hs.maxAge) this.axisHotspots.splice(i, 1);
      }

      // Hard-zero guarantee: if Harm Drift is turned down to 0%, snap all drifted orbs home immediately!
      if (this.harmonicDrift <= 0.005) {
        this.clearHarmonicDrift();
      }

      if (!this.playing) return;

      const beatsPerSec = this.bpm / 60;
      const startBeatPos = this.beatPos;
      const totalDeltaBeats = dtSec * beatsPerSec;
      if (this.harmony && this.harmony.enabled) {
        this.harmony.update(this.beatPos, this.getBottomMidi(), this.scaleName);
      }
      const subSteps = Math.max(2, Math.ceil(totalDeltaBeats / 0.008));
      const stepBeats = totalDeltaBeats / subSteps;
      const stepDt = dtSec / subSteps;
      const macroBeats = this.macroBars * 4;
      const fields = this.shapes.filter(s => s.isField && !s.muted);

      // Compute Attractor/Repeller targets once per frame, then smoothly integrate INSIDE subSteps
      // starting strictly from each orb's ACTUAL previous rendered position (orb.x, orb.y)!
      // This creates an UNBROKEN continuous polyline across frames so NO crossing can EVER be skipped!
      const fieldGoals = this.orbs.map((orb) => {
        let targetDx = 0;
        let targetDy = 0;
        let timeScale = 1.0;

        if (fields.length > 0) {
          const ox = orb.x;
          const oy = orb.y;
          for (const f of fields) {
            const dx = f.x - ox;
            const dy = f.y - oy;
            const d = Math.hypot(dx, dy);
            const range = Math.max(0.18, f.radius * 2.1);
            if (d < range && d > 0.005) {
              const falloff = Math.pow(1 - d / range, 1.6);
              const str = (f.fieldStrength || 0.75) * falloff;
              const nx = dx / d;
              const ny = dy / d;
              if (f.type === 'attractor') {
                targetDx += nx * str * 0.22;
                targetDy += ny * str * 0.22;
                timeScale -= str * 0.55; // local time dilation (hover)
                f.flash = Math.max(f.flash, falloff * 0.6);
              } else {
                targetDx -= nx * str * 0.26;
                targetDy -= ny * str * 0.26;
                timeScale += str * 0.85; // local kinetic slingshot (whip)
                f.flash = Math.max(f.flash, falloff * 0.7);
              }
            }
          }
        }
        return { targetDx, targetDy, timeScale: Math.max(0.18, Math.min(2.6, timeScale)) };
      });

      const relaxSub = 1 - Math.exp(-stepDt * 4.2);
      const curPos = this.orbs.map(o => ({ x: o.x, y: o.y, lastP: null }));

      for (let s = 0; s < subSteps; s++) {
        const b1 = startBeatPos + (s + 1) * stepBeats;

        for (let oi = 0; oi < this.orbs.length; oi++) {
          const orb = this.orbs[oi];
          const fg = fieldGoals[oi];
          const p0x = curPos[oi].x;
          const p0y = curPos[oi].y;

          // Continuously integrate per-orb phase & gravity displacement (ZERO jumps or teleports!)
          const oscCount = this._orbOscCount(orb.index);
          orb.phase += (stepBeats / macroBeats) * Math.PI * 2 * oscCount * fg.timeScale;
          orb.fieldDx += (fg.targetDx - orb.fieldDx) * relaxSub;
          orb.fieldDy += (fg.targetDy - orb.fieldDy) * relaxSub;

          const p1 = this._orbPosWithFields(orb, b1, orb.phase);
          curPos[oi].x = p1.x;
          curPos[oi].y = p1.y;
          curPos[oi].lastP = p1;

          const speed = Math.hypot(p1.x - p0x, p1.y - p0y) / Math.max(1e-6, stepBeats);

          for (const shape of this.shapes) {
            if (shape.isField || shape.muted) continue; // Attractors/Repellers & muted nodes don't trigger notes
            const crossPt = this._getShapeCrossingPoint(p0x, p0y, p1.x, p1.y, shape);
            if (crossPt) {
              const lastBeat = orb.lastHitBeat.get(shape.id) ?? -999;
              if (b1 - lastBeat < 0.04) continue;
              orb.lastHitBeat.set(shape.id, b1);

              const hitX = crossPt.x;
              const hitY = crossPt.y;
              const gridBeats = QUANTIZE_GRIDS[this.quantizeGrid] || 0;
              let scheduledBeat = b1;
              if (gridBeats > 0) {
                const nextGridBeat = Math.ceil((b1 - 1e-6) / gridBeats) * gridBeats;
                scheduledBeat = b1 + (nextGridBeat - b1) * this.quantizeStrength;
                // Dedupe only rapid micro-bounces landing on the exact same grid tick
                if (this.quantizeStrength >= 0.85 && (b1 - lastBeat) < 0.14) {
                  const prevSched = orb.lastScheduledBeat.get(shape.id);
                  if (prevSched !== undefined && Math.abs(scheduledBeat - prevSched) < 1e-4) {
                    continue;
                  }
                }
                orb.lastScheduledBeat.set(shape.id, scheduledBeat);
              }

              // Sample-accurate WebAudio scheduling anchored directly to the AudioContext beat clock!
              // Guarantees every note quantized to the same grid tick lands at the EXACT same audio sample (0ms flam)
              // even at slow BPM (30–50 BPM) on wide grids like 1/8, 1/4, and 1/2!
              let when;
              if (clockAnchor && clockAnchor.valid) {
                when = clockAnchor.audioOrigin + (scheduledBeat - clockAnchor.beatOrigin) / beatsPerSec + 0.018;
                if (when < audioNow + 0.005) when = audioNow + 0.005;
              } else {
                const offsetSec = Math.max(0, (scheduledBeat - startBeatPos) / beatsPerSec);
                when = audioNow + offsetSec + 0.018;
              }

              // Expressive musical velocity humanization + Slow Drift dynamic & timbral breathing
              // Center baseVel around ~0.58-0.74 so Vel Rand can create BOTH soft ghost notes AND bright accents!
              const baseVel = Math.max(0.36, Math.min(0.84, 0.42 + speed * 0.24));
              const randAmt = shape.randVol !== undefined ? shape.randVol : 0.18;
              // Smooth slightly-rounded random in [-1, 1] for unmistakable musical dynamic range
              const uRand = (Math.random() * 2 - 1);
              const shapedRand = 0.65 * uRand + 0.35 * (Math.random() + Math.random() - 1);
              const driftBreath = 1 + this.evolutionDrift * 0.30 * Math.sin(b1 * 0.28 + orb.index * 0.55);
              const driftTimbre = this.evolutionDrift > 0.005
                ? (this.evolutionDrift * 0.42 * Math.sin(b1 * 0.20 + orb.index * 0.45))
                : 0;
              // At randAmt=0 -> pure deterministic velocity; at randAmt=1.0 -> full expressive range (0.07..1.0)!
              const velScale = Math.max(0.08, 1 + shapedRand * randAmt * 1.18);
              const rawVel = Math.max(0.06, Math.min(1.0, baseVel * driftBreath * velScale));

              // Determine base scale degree from either:
              //   - 'bar' (True Scale, Default): exact intersection point on the bar maps 1:1 to the visual keyboard!
              //   - 'orb': each orb owns its consonance-weighted note
              let scaleDegree;
              if (this.pitchMode === 'bar') {
                const activeDegrees = this.getTrueScaleDegrees();
                let barFrac = 0.5;
                if (shape.type === 'line') {
                  const ep = lineEndpoints(shape);
                  // Measure exact projection along the line from its bottom endpoint (0.0) to top endpoint (1.0)
                  const topPt = ep.y1 <= ep.y2 ? { x: ep.x1, y: ep.y1 } : { x: ep.x2, y: ep.y2 };
                  const botPt = ep.y1 <= ep.y2 ? { x: ep.x2, y: ep.y2 } : { x: ep.x1, y: ep.y1 };
                  const ldx = topPt.x - botPt.x;
                  const ldy = topPt.y - botPt.y;
                  const len2 = Math.max(1e-6, ldx * ldx + ldy * ldy);
                  barFrac = Math.max(0, Math.min(1, ((hitX - botPt.x) * ldx + (hitY - botPt.y) * ldy) / len2));
                } else {
                  barFrac = Math.max(0, Math.min(1, (0.70 - hitY) / 1.40));
                }
                const noteNorm = this.barFracToNoteNorm(barFrac);
                const idx = Math.max(0, Math.min(activeDegrees.length - 1, Math.round(noteNorm * (activeDegrees.length - 1))));
                scaleDegree = activeDegrees[idx];
              } else {
                // 'orb' mode: consonance-weighted per-orb scale degree
                scaleDegree = orb.baseScaleDegree !== undefined ? orb.baseScaleDegree : 0;
              }

              // Harmonic Drift:
              //   - Strictly OFF at 0% (no lingering offsets!).
              //   - Scales smoothly from subtle (25-35%: 1-2 orbs occasionally shifting a 3rd/5th/7th)
              //     up to rich lively harmonic movement (80-100%: up to ~half the orbs weaving harmonies!).
              if (this.harmonicDrift <= 0.005) {
                orb.harmonicOffsetDeg = 0;
                orb.harmonicHitsLeft = 0;
              } else if (orb.harmonicHitsLeft > 0) {
                orb.harmonicHitsLeft--;
                if (orb.harmonicHitsLeft === 0) {
                  orb.harmonicOffsetDeg = 0;
                }
              } else if (orb.index < this.orbCount - 1) {
                const currentlyDrifted = this.orbs.filter(o => o.harmonicOffsetDeg !== 0).length;
                const maxDrifted = Math.max(1, Math.round(this.harmonicDrift * Math.max(2, Math.floor(this.orbCount * 0.5))));
                const triggerProb = Math.pow(this.harmonicDrift, 1.15) * 0.48;
                if (currentlyDrifted < maxDrifted && Math.random() < triggerProb) {
                  const scaleIntervals = global.PolyAudio.SCALES[this.scaleName] || global.PolyAudio.SCALES['Natural Minor'];
                  const sLen = scaleIntervals.length;
                  const choices = [-2, -2, -4, -4, -6, -3, 2, 4, 5];
                  // Filter candidate drift intervals according to Harmony Focus consonance
                  const minCons = 0.55 * this.consonanceWeight;
                  const goodChoices = choices.filter(c => {
                    const cand = scaleDegree + c;
                    if (cand < 1) return false;
                    const semi = scaleIntervals[((cand % sLen) + sLen) % sLen];
                    return this._intervalConsonance(semi, Math.floor(cand / sLen)) >= minCons;
                  });
                  const pool = goodChoices.length ? goodChoices : choices;
                  const pick = pool[Math.floor(Math.random() * pool.length)];
                  if (scaleDegree + pick >= 1) {
                    orb.harmonicOffsetDeg = pick;
                    orb.harmonicHitsLeft = 2 + Math.floor(Math.random() * 4);
                  }
                }
              }

              // Apply per-orb automatable Note Shift + occasional Harmonic Drift
              scaleDegree = Math.max(0, scaleDegree + (orb.noteShiftDeg || 0) + orb.harmonicOffsetDeg);

              const bottomMidi = this.getBottomMidi();
              const spanSemis = Math.max(12, this.getEffectiveSpan() * 12);
              let midiNote = global.PolyAudio.scaleDegreeToMidi(
                bottomMidi + shape.pitchOffset,
                this.scaleName,
                scaleDegree
              );

              // Evolving Harmonic Progression + Smooth Common-Tone Voice Leading!
              if (this.harmony && this.harmony.enabled) {
                const activeChord = this.harmony.getActiveChord(bottomMidi, this.scaleName);
                const shiftedMidi = global.PolyAudio.scaleDegreeToMidi(
                  activeChord.chordRootMidi + shape.pitchOffset,
                  activeChord.scaleName,
                  scaleDegree
                );
                const spatialNorm = Math.max(0, Math.min(1, (midiNote - (bottomMidi + shape.pitchOffset)) / spanSemis));
                if (this.harmony.voiceLead < 0.08) {
                  midiNote = shiftedMidi;
                } else {
                  const desiredMidi = Math.round(
                    midiNote * this.harmony.voiceLead + shiftedMidi * (1 - this.harmony.voiceLead)
                  );
                  midiNote = this.harmony.quantizeMidiToActiveChord(
                    desiredMidi, spatialNorm, bottomMidi, shape.pitchOffset
                  );
                }
              }

              // Clamp safely to musical piano/synth range (C1=24 .. F#8=114)
              midiNote = Math.max(24, Math.min(114, midiNote));

              // Register height normalized 0.0 (bottom note) .. 1.0 (top note)
              const pitchNorm = Math.max(0, Math.min(1, (midiNote - bottomMidi) / spanSemis));

              // Musical Breath (Sparsity / Rest Probability):
              // Bass stays grounding (35% of breath), dense upper crossings breathe gracefully (100% of breath)!
              if (this.breath > 0.005) {
                const skipProb = this.breath * (0.35 + 0.65 * pitchNorm);
                if (Math.random() < skipProb) {
                  orb.flash = Math.max(orb.flash, 0.24);
                  continue;
                }
              }

              // Apparatus Tonal Tilt (-1 = Bass Weight / tame busy highs, 0 = Balanced, +1 = High/Top Prominence)
              const tiltPos = pitchNorm * 2 - 1; // -1 at bass root .. +1 at highest top note
              const velTilt = Math.abs(this.tonalTilt) > 0.005
                ? Math.pow(10, (this.tonalTilt * tiltPos * 6.0) / 20)
                : 1.0;
              const tiltedVel = Math.max(0.05, Math.min(1.0, rawVel * velTilt));
              const tiltAudioGain = Math.abs(this.tonalTilt) > 0.005
                ? Math.pow(10, (this.tonalTilt * tiltPos * 3.5) / 20)
                : 1.0;

              // Register-Aware Sustain / Articulation:
              //   sustain > 0 (+Pedal): bass & mid notes ring into lush warm pedals while highs stay silky!
              //   sustain < 0 (-Pluck): tightens notes into nimble, crystalline droplets!
              let sustainMult = 1.0;
              if (this.sustain > 0.005) {
                const bassBias = 1.0 + (1.0 - pitchNorm) * 0.65;
                sustainMult = 1.0 + this.sustain * 1.45 * bassBias;
              } else if (this.sustain < -0.005) {
                sustainMult = Math.max(0.26, 1.0 + this.sustain * 0.72);
              }

              shape.flash = 1.0;
              shape.beamEnergy = Math.min(2.6, (shape.beamEnergy || 0) + 0.36);
              orb.flash = 1.0;
              orb.ringBloom = 1.0; // Triggers quick zero-banding soft halo bloom pulse around the ring/orbit!
              orb.orbitGlow = 1.0;
              orb.orbitHoldSec = 0.75; // Hold orbit/string brightly lit for 0.75s, then decay naturally!
              orb.energy = 1.0; // Blaze to full brightness right as it crosses the peak!

              // Organic, natural-decaying crossing bloom + directional liquid-light explosion in the orb's exact color!
              const dirX = Math.sign(p1.x - p0x) || 1;
              const dirY = (p1.y - p0y) / Math.max(1e-5, Math.hypot(p1.x - p0x, p1.y - p0y));

              this.ripples.push({
                x: hitX,
                y: hitY,
                dirX,
                hue: orb.hue,
                color: orb.color,
                age: 0,
                maxAge: 1.15,
                vel: rawVel
              });

              this.axisHotspots.push({
                x: hitX,
                y: hitY,
                dirX,
                dirY,
                shapeId: shape.id,
                hue: orb.hue,
                color: orb.color,
                age: 0,
                maxAge: 1.55,
                vel: rawVel
              });

              // Natural directional burst erupting cleanly out the EXIT side the orb comes through!
              const sparkCount = Math.min(22, 13 + Math.round(rawVel * 8));
              for (let k = 0; k < sparkCount && this.sparks.length < 360; k++) {
                // Tight forward exit cone (±55° strictly in the orb's exit direction!)
                const coneAngle = ((Math.random() + Math.random() - 1) * 0.96);
                const isMist = k >= sparkCount * 0.42;
                const spSpeed = isMist
                  ? (0.10 + Math.random() * 0.28)
                  : (0.18 + Math.random() * 0.42);
                const hueJitter = ((orb.hue + (Math.random() - 0.5) * 12) + 360) % 360;
                const light = k < 3 ? 84 : (isMist ? 66 : 75);
                this.sparks.push({
                  x: hitX + dirX * (0.008 + Math.random() * 0.014),
                  y: hitY + (Math.random() - 0.5) * 0.012,
                  vx: Math.cos(coneAngle) * spSpeed * dirX,
                  vy: Math.sin(coneAngle) * spSpeed + dirY * 0.04,
                  hue: hueJitter,
                  color: `hsl(${hueJitter.toFixed(0)}, 100%, ${light}%)`,
                  isMist,
                  drag: isMist ? 1.9 : 2.9,
                  age: 0,
                  maxAge: isMist ? (0.72 + Math.random() * 0.58) : (0.45 + Math.random() * 0.40),
                  size: isMist ? (4.5 + Math.random() * 6.5) : (1.1 + Math.random() * 1.9),
                  alpha: isMist ? 0.22 : 0.78
                });
              }

              // Per-orb MIDI channel routing (Center Axis uses each orb's own MIDI channel so you can
              // split high/mid/bass or individual orbs to different synths in Bitwig/REAPER!)
              const outChannel = (shape.label === 'Center Axis' || !shape.midiChannelOverride)
                ? (orb.midiChannel || 1)
                : shape.midiChannel;

              const eventObj = {
                when,
                beat: scheduledBeat,
                shape,
                orbIndex: orb.index,
                orbNorm: this.orbCount > 1 ? orb.index / (this.orbCount - 1) : 0.5,
                midiNote,
                noteName: global.PolyAudio.midiToName(midiNote),
                velocity: tiltedVel,
                tiltAudioGain,
                sustainMult,
                driftTimbre,
                pan: Math.max(-0.85, Math.min(0.85, p1.x * 0.95)),
                midiChannel: outChannel
              };

              this.midiLog.unshift({
                time: scheduledBeat.toFixed(2),
                note: eventObj.noteName,
                vel: Math.round(tiltedVel * 127),
                ch: outChannel,
                source: shape.label === 'Center Axis' ? `Orb ${orb.index + 1}` : shape.label,
                color: orb.color
              });
              if (this.midiLog.length > 10) this.midiLog.pop();

              if (onTrigger) onTrigger(eventObj);
            }
          }
        }
      }

      this.beatPos += totalDeltaBeats;

      const macroSec = (this.macroBars * 4) / beatsPerSec;
      for (let oi = 0; oi < this.orbs.length; oi++) {
        const orb = this.orbs[oi];
        const p = curPos[oi].lastP || this._orbPosWithFields(orb, this.beatPos, orb.phase);
        const dx = p.x - orb.x;
        const dy = p.y - orb.y;
        orb.prevX = orb.x;
        orb.prevY = orb.y;
        orb.x = p.x;
        orb.y = p.y;
        orb.anchorX = p.anchorX;
        orb.anchorY = p.anchorY;
        orb.baseRadius = p.baseRadius;
        orb.ampY = p.ampY;
        orb.ry = p.ry;
        orb.tilt = p.tilt;
        orb.kPetals = p.kPetals;
        if (p.oscCount) {
          orb.halfPeriodSec = macroSec / (2 * p.oscCount);
        }

        orb.trail.push({ x: p.x, y: p.y, energy: orb.energy });
        if (orb.trail.length > 42) orb.trail.shift();

        // Emit subtle shimmering stardust motes behind each moving orb (brighter right after crossing!)
        const speedNorm = Math.hypot(dx, dy);
        if (this.dust.length < 240 && speedNorm > 0.002 && Math.random() < (0.20 + orb.energy * 0.45)) {
          this.dust.push({
            x: p.x + (Math.random() - 0.5) * 0.016,
            y: p.y + (Math.random() - 0.5) * 0.016,
            vx: -dx * 2.2 + (Math.random() - 0.5) * 0.045,
            vy: -dy * 2.2 + (Math.random() - 0.5) * 0.045 - 0.012,
            color: Math.random() < 0.28 ? '#ffffff' : orb.color,
            age: 0,
            maxAge: 0.45 + Math.random() * 0.65,
            size: 0.8 + Math.random() * 1.4,
            alpha: 0.30 + orb.energy * 0.55
          });
        }
      }
    }

    /**
     * Returns exact geometric crossing point { x, y } if segment (x0,y0)->(x1,y1) crosses `shape`, or null.
     */
    _getShapeCrossingPoint(x0, y0, x1, y1, shape) {
      if (shape.type === 'line') {
        const ep = lineEndpoints(shape);
        return segmentIntersectionPoint(x0, y0, x1, y1, ep.x1, ep.y1, ep.x2, ep.y2);
      }

      if (shape.type === 'circle') {
        const d0 = dist(x0, y0, shape.x, shape.y);
        const d1 = dist(x1, y1, shape.x, shape.y);
        if ((d0 < shape.radius && d1 >= shape.radius) ||
            (d0 >= shape.radius && d1 < shape.radius)) {
          const denom = Math.abs(d1 - d0) > 1e-7 ? (shape.radius - d0) / (d1 - d0) : 0.5;
          const t = Math.max(0, Math.min(1, denom));
          return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t };
        }
        return null;
      }

      if (shape.type === 'triangle') {
        const v = triangleVertices(shape);
        const edges = [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]];
        for (const [a, b] of edges) {
          const pt = segmentIntersectionPoint(x0, y0, x1, y1, a.x, a.y, b.x, b.y);
          if (pt) return pt;
        }
        const in0 = pointInTriangle(x0, y0, v[0], v[1], v[2]);
        const in1 = pointInTriangle(x1, y1, v[0], v[1], v[2]);
        if (in0 !== in1) return { x: (x0 + x1) * 0.5, y: (y0 + y1) * 0.5 };
        return null;
      }

      return null;
    }

    _didCrossShape(x0, y0, x1, y1, shape) {
      return !!this._getShapeCrossingPoint(x0, y0, x1, y1, shape);
    }

    hitTestShape(nx, ny) {
      for (let i = this.shapes.length - 1; i >= 0; i--) {
        const s = this.shapes[i];
        if (s.type === 'circle' || s.type === 'attractor' || s.type === 'repeller') {
          if (dist(nx, ny, s.x, s.y) <= s.radius + 0.03) return s;
        } else if (s.type === 'line') {
          const ep = lineEndpoints(s);
          if (pointToSegmentDist(nx, ny, ep.x1, ep.y1, ep.x2, ep.y2) <= 0.045) return s;
        } else if (s.type === 'triangle') {
          const v = triangleVertices(s);
          if (pointInTriangle(nx, ny, v[0], v[1], v[2]) || dist(nx, ny, s.x, s.y) <= s.radius * 0.9) {
            return s;
          }
        }
      }
      return null;
    }

    resetPhase() {
      this.beatPos = 0;
      if (this.harmony) this.harmony.resetCycle(0);
      for (const orb of this.orbs) {
        orb.trail = [];
        orb.energy = 0.35;
        orb.ringBloom = 0;
        orb.orbitGlow = 0;
        orb.orbitHoldSec = 0;
        orb.harmonicOffsetDeg = 0;
        orb.harmonicHitsLeft = 0;
        orb.harmonicVisualShift = 0;
        orb.phase = 0;
        orb.fieldDx = 0;
        orb.fieldDy = 0;
        orb.phaseOffsetBeats = 0;
        orb.lastHitBeat.clear();
        if (orb.lastScheduledBeat) orb.lastScheduledBeat.clear();
        const p = this.computeOrbPosition(orb.index, 0, 0);
        orb.x = orb.prevX = p.x;
        orb.y = orb.prevY = p.y;
      }
      this.ripples = [];
      this.sparks = [];
      this.dust = [];
      this.axisHotspots = [];
    }
  }

  global.PolyEngine = {
    QUANTIZE_GRIDS,
    SHAPE_PALETTE,
    triangleVertices,
    lineEndpoints,
    PolyrhythmEngine
  };
})(window);
