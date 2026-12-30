// Polyrhythm — Pigments-Style Multi-Source / Multi-Target Modulation Engine
// 6 Color-Coded Sources: LFO 1, LFO 2, RND 1, RND 2, ORB DENSITY, MACRO 1
// Any source can modulate any number of targets; any target sums multiple stacked sources!
// Mandatory Timing Standard:
//   - HOST: BPM-synced musical divisions (4 Bar -> 1/128), locked while playing
//   - INT:  Internal BPM-synced musical divisions (4 Bar -> 1/128), free-running
//   - FREE: Continuous Hz (0.02 Hz -> 12.0 Hz)

(function (global) {
  'use strict';

  const SYNC_DIVISIONS = [
    { label: '4 Bar',  beats: 16.0 },
    { label: '2 Bar',  beats: 8.0 },
    { label: '1 Bar',  beats: 4.0 },
    { label: '1/2D',   beats: 3.0 },
    { label: '1/2',    beats: 2.0 },
    { label: '1/2T',   beats: 4.0 / 3.0 },
    { label: '1/4D',   beats: 1.5 },
    { label: '1/4',    beats: 1.0 },
    { label: '1/4T',   beats: 2.0 / 3.0 },
    { label: '1/8D',   beats: 0.75 },
    { label: '1/8',    beats: 0.5 },
    { label: '1/8T',   beats: 1.0 / 3.0 },
    { label: '1/16D',  beats: 0.375 },
    { label: '1/16',   beats: 0.25 },
    { label: '1/16T',  beats: 1.0 / 6.0 },
    { label: '1/32D',  beats: 0.1875 },
    { label: '1/32',   beats: 0.125 },
    { label: '1/32T',  beats: 1.0 / 12.0 },
    { label: '1/64',   beats: 0.0625 },
    { label: '1/64T',  beats: 1.0 / 24.0 },
    { label: '1/128',  beats: 0.03125 }
  ];

  const MOD_TARGETS = [
    // Apparatus & Master
    { id: 'phaseSpread',     label: 'Spread',          group: 'Apparatus' },
    { id: 'motionWarp',      label: 'Curve',           group: 'Apparatus' },
    { id: 'evolutionDrift',  label: 'Slow Drift',      group: 'Apparatus' },
    { id: 'tonalTilt',       label: 'Tonal Tilt',      group: 'Apparatus' },
    { id: 'warmth',          label: 'Warmth',          group: 'Master' },
    // Harmony & Breath
    { id: 'harmonyEvolve',   label: 'Prog Evolve',     group: 'Harmony' },
    { id: 'breath',          label: 'Breath',          group: 'Harmony' },
    { id: 'sustain',         label: 'Sustain',         group: 'Harmony' },
    // Node / Humanize
    { id: 'randVol',         label: 'Vel Rand',        group: 'Node' },
    { id: 'randPitch',       label: 'Pitch Rand',      group: 'Node' },
    { id: 'randTimbre',      label: 'Timbre Rand',     group: 'Node' },
    { id: 'fieldStrength',   label: 'Field Strength',  group: 'Node' },
    // Rings
    { id: 'ringsSend',       label: 'Rings Send',      group: 'Rings' },
    { id: 'ringsStructure',  label: 'Rings Struct',    group: 'Rings' },
    { id: 'ringsBrightness', label: 'Rings Bright',    group: 'Rings' },
    { id: 'ringsDamping',    label: 'Rings Damp',      group: 'Rings' },
    { id: 'ringsPosition',   label: 'Rings Pos',       group: 'Rings' },
    { id: 'ringsFeedback',   label: 'Rings Fb',        group: 'Rings' },
    // Clouds
    { id: 'cloudsSend',      label: 'Clouds Send',     group: 'Clouds' },
    { id: 'cloudsPosition',  label: 'Clouds Pos',      group: 'Clouds' },
    { id: 'cloudsSize',      label: 'Clouds Size',     group: 'Clouds' },
    { id: 'cloudsPitch',     label: 'Clouds Pitch',    group: 'Clouds' },
    { id: 'cloudsDensity',   label: 'Clouds Dens',     group: 'Clouds' },
    { id: 'cloudsTexture',   label: 'Clouds Tex',      group: 'Clouds' },
    { id: 'cloudsSpread',    label: 'Clouds Spread',   group: 'Clouds' },
    { id: 'cloudsFeedback',  label: 'Clouds Fb',       group: 'Clouds' },
    // Reverb
    { id: 'reverbSend',      label: 'Rev Send',        group: 'Reverb' },
    { id: 'reverbPreDelay',  label: 'Rev PreDel',      group: 'Reverb' },
    { id: 'reverbDamp',      label: 'Rev Damp',        group: 'Reverb' },
    { id: 'reverbLowCut',    label: 'Rev LowCut',      group: 'Reverb' },
    // Delay
    { id: 'delaySend',       label: 'Del Send',        group: 'Delay' },
    { id: 'delayMorph',      label: 'Del Morph',       group: 'Delay' },
    { id: 'delayFeedback',   label: 'Del Fb',          group: 'Delay' },
    { id: 'delayDiffuse',    label: 'Del Diffuse',     group: 'Delay' },
    { id: 'delayTone',       label: 'Del Tone',        group: 'Delay' },
    { id: 'delayMod',        label: 'Del Drift',       group: 'Delay' },
    // Stage Special
    { id: 'orbitFields',     label: 'Orbit Gravity',   group: 'Stage' }
  ];

  const MOD_TARGET_BY_ID = Object.create(null);
  MOD_TARGETS.forEach(t => { MOD_TARGET_BY_ID[t.id] = t; });

  function gaussianRand() {
    // Box-Muller / Irwin-Hall smooth Gaussian approximation in [-1, 1]
    return ((Math.random() + Math.random() + Math.random()) / 1.5) - 1.0;
  }

  class PolyModEngine {
    constructor() {
      this.sources = [
        {
          id: 'lfo1',
          name: 'LFO 1',
          short: 'LFO 1',
          kind: 'lfo',
          color: '#38bdf8',
          enabled: true,
          syncMode: 'HOST',   // 'HOST' | 'INT' | 'FREE'
          divIndex: 0,        // '4 Bar'
          rateHz: 0.12,
          wave: 'sine',       // 'sine' | 'tri' | 'saw' | 'ramp' | 'pulse' | 'sh'
          bipolar: true,
          phaseDeg: 0,
          slew: 0.0,
          phase: 0,
          shHeld: 0,
          lastCycle: -1,
          value: 0,
          history: new Float32Array(72)
        },
        {
          id: 'lfo2',
          name: 'LFO 2',
          short: 'LFO 2',
          kind: 'lfo',
          color: '#a78bfa',
          enabled: true,
          syncMode: 'HOST',
          divIndex: 1,        // '2 Bar'
          rateHz: 0.18,
          wave: 'tri',
          bipolar: true,
          phaseDeg: 90,
          slew: 0.0,
          phase: 0,
          shHeld: 0,
          lastCycle: -1,
          value: 0,
          history: new Float32Array(72)
        },
        {
          id: 'rnd1',
          name: 'RND 1',
          short: 'RND 1',
          kind: 'rnd',
          color: '#34d399',
          enabled: true,
          syncMode: 'FREE',   // Pure free-running randomizer (0.005 Hz = 200s .. 6.0 Hz!)
          divIndex: 7,
          rateHz: 0.45,
          dist: 'brownian',   // 'brownian' | 'gaussian' | 'uniform' | 'binary'
          swingOn: false,
          swing: 0.50,        // 0..0.75 (0 = straight, 0.50 = jazzy swing, 0.67 = triplet swing)
          bipolar: true,
          slew: 0.30,         // 0 = crisp instant S&H steps, 1 = slow silky ambient glide!
          phase: 0,
          lastStep: -1,
          targetVal: 0,
          curVal: 0,
          value: 0,
          history: new Float32Array(72)
        },
        {
          id: 'rnd2',
          name: 'RND 2',
          short: 'RND 2',
          kind: 'rnd',
          color: '#f472b6',
          enabled: true,
          syncMode: 'FREE',
          divIndex: 4,
          rateHz: 0.14,       // ~7s per step
          dist: 'uniform',
          swingOn: false,
          swing: 0.55,
          bipolar: true,
          slew: 0.45,
          phase: 0,
          lastStep: -1,
          targetVal: 0,
          curVal: 0,
          value: 0,
          history: new Float32Array(72)
        },
        {
          id: 'rnd3',
          name: 'RND 3',
          short: 'RND 3',
          kind: 'rnd',
          color: '#fb923c',
          enabled: true,
          syncMode: 'FREE',
          divIndex: 2,
          rateHz: 0.03,       // ~33s ultra-slow ambient evolution!
          dist: 'brownian',
          swingOn: false,
          swing: 0.50,
          bipolar: true,
          slew: 0.68,
          phase: 0,
          lastStep: -1,
          targetVal: 0,
          curVal: 0,
          value: 0,
          history: new Float32Array(72)
        },
        {
          id: 'density',
          name: 'DENSITY',
          short: 'DENS',
          kind: 'density',
          color: '#fbbf24',
          enabled: true,
          syncMode: 'INT',
          divIndex: 4,
          rateHz: 0.55,       // release speed (0.1..4.0)
          slew: 0.55,         // attack smoothness
          bipolar: false,     // unipolar 0..1 naturally (bipolar toggle supported too!)
          envRaw: 0,
          value: 0,
          history: new Float32Array(72)
        },
        {
          id: 'macro1',
          name: 'MACRO 1',
          short: 'MAC 1',
          kind: 'macro',
          color: '#fb7185',
          enabled: true,
          macroVal: 0.0,      // 0..1 performance macro knob!
          bipolar: false,
          value: 0,
          history: new Float32Array(72)
        }
      ];

      this.sourceById = Object.create(null);
      this.sources.forEach(s => { this.sourceById[s.id] = s; });

      // Multi-Route Pigments Matrix: [{ src: 'lfo1', tgt: 'ringsBrightness', depth: 0.30 }, ...]
      this.routes = [
        { src: 'lfo1', tgt: 'ringsBrightness', depth: 0.28 },
        { src: 'lfo2', tgt: 'cloudsPosition',  depth: 0.25 },
        { src: 'rnd1', tgt: 'cloudsTexture',   depth: 0.22 }
      ];

      this.histTimer = 0;
    }

    getSource(srcId) {
      return this.sourceById[srcId] || null;
    }

    getRouteDepth(srcId, tgtId) {
      const r = this.routes.find(x => x.src === srcId && x.tgt === tgtId);
      return r ? r.depth : 0;
    }

    setRouteDepth(srcId, tgtId, depth) {
      const d = Math.abs(depth) < 0.008 ? 0 : Math.max(-1, Math.min(1, depth));
      const idx = this.routes.findIndex(x => x.src === srcId && x.tgt === tgtId);
      if (d === 0) {
        if (idx >= 0) this.routes.splice(idx, 1);
        return;
      }
      if (idx >= 0) {
        this.routes[idx].depth = d;
      } else {
        this.routes.push({ src: srcId, tgt: tgtId, depth: d });
      }
      // Auto-enable source when the user assigns a route from it!
      const src = this.getSource(srcId);
      if (src) src.enabled = true;
    }

    removeRoute(srcId, tgtId) {
      this.setRouteDepth(srcId, tgtId, 0);
    }

    clearSourceRoutes(srcId) {
      this.routes = this.routes.filter(r => r.src !== srcId);
    }

    clearAllRoutes() {
      this.routes = [];
    }

    getRoutesForSource(srcId) {
      return this.routes.filter(r => r.src === srcId);
    }

    getRoutesForTarget(tgtId) {
      return this.routes.filter(r => r.tgt === tgtId);
    }

    triggerRandom(srcId) {
      const s = this.getSource(srcId);
      if (!s || s.kind !== 'rnd') return;
      s.targetVal = this._sampleDist(s);
    }

    registerOrbHit() {
      const d = this.sourceById.density;
      if (!d) return;
      d.envRaw = Math.min(1.0, d.envRaw + 0.24);
    }

    _sampleDist(s) {
      if (s.dist === 'uniform') {
        // Wide full-range modular Sample & Hold jumps (-1 .. +1)
        return Math.random() * 2 - 1;
      }
      if (s.dist === 'binary') {
        // Crisp rhythmic coin-flip between high (+1) and low (-1)
        return Math.random() < 0.5 ? 1.0 : -1.0;
      }
      if (s.dist === 'brownian') {
        // Connected Drunk Walk: gentle continuous steps that wander without abrupt leaps
        const step = (Math.random() * 2 - 1) * 0.42;
        let next = (s.targetVal || 0) + step;
        if (next > 1) next = 2 - next;
        if (next < -1) next = -2 - next;
        return Math.max(-1, Math.min(1, next));
      }
      // Gaussian (Center-Weighted): clusters smoothly around 0 with rare expressive peaks
      const g = ((Math.random() + Math.random() + Math.random() + Math.random()) / 2) - 1.0;
      return Math.max(-1, Math.min(1, g * 1.15));
    }

    _evalLfoWave(s, p) {
      switch (s.wave) {
        case 'sine':  return Math.sin(p * Math.PI * 2);
        case 'tri':   return p < 0.25 ? p * 4 : (p < 0.75 ? 2 - p * 4 : p * 4 - 4);
        case 'saw':   return 1 - p * 2;
        case 'ramp':  return p * 2 - 1;
        case 'pulse': return p < 0.5 ? 1 : -1;
        case 'sh':    return s.shHeld;
        default:      return Math.sin(p * Math.PI * 2);
      }
    }

    _cyclesPerSec(s, bpm, playing) {
      if (s.kind === 'rnd' || s.syncMode === 'FREE') {
        return Math.max(0.004, s.rateHz || 0.15);
      }
      if (s.syncMode === 'HOST' && !playing) {
        return 0;
      }
      const div = SYNC_DIVISIONS[s.divIndex] || SYNC_DIVISIONS[0];
      return (Math.max(20, bpm) / 60) / div.beats;
    }

    step(dtSec, bpm, playing) {
      for (const s of this.sources) {
        if (s.kind === 'lfo') {
          const cps = this._cyclesPerSec(s, bpm, playing);
          s.phase += dtSec * cps;
          const shifted = s.phase + (s.phaseDeg || 0) / 360;
          const cycleNum = Math.floor(shifted);
          if (cycleNum !== s.lastCycle) {
            s.lastCycle = cycleNum;
            s.shHeld = Math.random() * 2 - 1;
          }
          const p = ((shifted % 1) + 1) % 1;
          let raw = this._evalLfoWave(s, p);
          if (!s.bipolar) raw = raw * 0.5 + 0.5;
          if (s.slew > 0.01) {
            const tau = 0.005 + s.slew * 0.35;
            s.value += (raw - s.value) * (1 - Math.exp(-dtSec / tau));
          } else {
            s.value = raw;
          }
        } else if (s.kind === 'rnd') {
          const cps = this._cyclesPerSec(s, bpm, playing);
          s.phase += dtSec * cps;

          // Musical Swing timing for Randomizers!
          // Straight (swingOn=false): triggers at 0, 1, 2, 3...
          // Swung (swingOn=true): pairs of steps [2k, 2k + 1 + swing*0.5] give authentic triplet/dotted groove!
          let stepNum;
          if (s.swingOn && (s.swing || 0) > 0.01) {
            const pairIdx = Math.floor(s.phase * 0.5);
            const inPair = s.phase - pairIdx * 2;
            const oddThresh = 1.0 + Math.max(0, Math.min(0.75, s.swing)) * 0.52;
            stepNum = pairIdx * 2 + (inPair >= oddThresh ? 1 : 0);
          } else {
            stepNum = Math.floor(s.phase);
          }

          if (stepNum !== s.lastStep) {
            s.lastStep = stepNum;
            s.targetVal = this._sampleDist(s);
          }

          // Slew (Smooth): 0% = instant crisp stepped S&H; 1..100% = smooth exponential glide!
          if ((s.slew || 0) <= 0.015) {
            s.curVal = s.targetVal;
          } else {
            const tau = 0.012 + Math.pow(s.slew, 2.0) * 1.65;
            s.curVal += (s.targetVal - s.curVal) * (1 - Math.exp(-dtSec / tau));
          }
          s.value = s.bipolar ? s.curVal : (s.curVal * 0.5 + 0.5);
        } else if (s.kind === 'density') {
          const relTau = Math.max(0.18, 2.8 - (s.rateHz || 0.55) * 0.62);
          s.envRaw *= Math.exp(-dtSec / relTau);
          if (s.envRaw < 0.001) s.envRaw = 0;
          const atkTau = 0.02 + (s.slew || 0.5) * 0.22;
          const target = s.bipolar ? (s.envRaw * 2 - 1) : s.envRaw;
          s.value += (target - s.value) * (1 - Math.exp(-dtSec / atkTau));
        } else if (s.kind === 'macro') {
          const target = s.bipolar ? (s.macroVal * 2 - 1) : s.macroVal;
          s.value += (target - s.value) * (1 - Math.exp(-dtSec / 0.025));
        }
      }

      // Accumulate stacked modulation offsets per target (with dominant source color for knob rings!)
      const offsets = Object.create(null);
      const colors = Object.create(null);
      const maxContrib = Object.create(null);

      for (const r of this.routes) {
        const src = this.sourceById[r.src];
        if (!src || !src.enabled || Math.abs(r.depth) < 0.005) continue;
        const contrib = src.value * r.depth;
        offsets[r.tgt] = (offsets[r.tgt] || 0) + contrib;
        const absC = Math.abs(r.depth);
        if (absC >= (maxContrib[r.tgt] || 0)) {
          maxContrib[r.tgt] = absC;
          colors[r.tgt] = src.color;
        }
      }

      // Push rolling oscilloscope history (~22 Hz)
      this.histTimer += dtSec;
      if (this.histTimer >= 0.045) {
        this.histTimer = 0;
        for (const s of this.sources) {
          s.history.copyWithin(0, 1);
          s.history[s.history.length - 1] = s.value;
        }
      }

      return { offsets, colors };
    }

    serialize() {
      return {
        sources: this.sources.map(s => ({
          id: s.id,
          enabled: s.enabled,
          syncMode: s.syncMode,
          divIndex: s.divIndex,
          rateHz: s.rateHz,
          wave: s.wave,
          dist: s.dist,
          swingOn: !!s.swingOn,
          swing: s.swing !== undefined ? s.swing : 0.5,
          bipolar: s.bipolar,
          phaseDeg: s.phaseDeg,
          slew: s.slew,
          macroVal: s.macroVal
        })),
        routes: this.routes.map(r => ({ src: r.src, tgt: r.tgt, depth: r.depth }))
      };
    }

    deserialize(data) {
      if (!data) return;
      if (Array.isArray(data.sources)) {
        for (const sd of data.sources) {
          const s = this.getSource(sd.id);
          if (!s) continue;
          if (sd.enabled !== undefined) s.enabled = !!sd.enabled;
          if (sd.syncMode !== undefined) s.syncMode = s.kind === 'rnd' ? 'FREE' : sd.syncMode;
          if (sd.divIndex !== undefined) s.divIndex = sd.divIndex;
          if (sd.rateHz !== undefined) s.rateHz = sd.rateHz;
          if (sd.wave !== undefined) s.wave = sd.wave;
          if (sd.dist !== undefined) s.dist = sd.dist;
          if (sd.swingOn !== undefined) s.swingOn = !!sd.swingOn;
          if (sd.swing !== undefined) s.swing = Math.max(0, Math.min(0.75, sd.swing));
          if (sd.bipolar !== undefined) s.bipolar = !!sd.bipolar;
          if (sd.phaseDeg !== undefined) s.phaseDeg = sd.phaseDeg;
          if (sd.slew !== undefined) s.slew = sd.slew;
          if (sd.macroVal !== undefined) s.macroVal = sd.macroVal;
        }
      }
      if (Array.isArray(data.routes)) {
        this.routes = data.routes
          .filter(r => r && this.getSource(r.src) && MOD_TARGET_BY_ID[r.tgt] && Math.abs(r.depth) >= 0.005)
          .map(r => ({ src: r.src, tgt: r.tgt, depth: Math.max(-1, Math.min(1, r.depth)) }));
      }
    }
  }

  global.PolyMod = {
    SYNC_DIVISIONS,
    MOD_TARGETS,
    MOD_TARGET_BY_ID,
    PolyModEngine
  };
})(window);
