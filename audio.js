// Polyrhythm Prototype — WebAudio Synth, Sample Loader, Humanizer, Space FX & Live Meter

(function (global) {
  'use strict';

  const SCALES = {
    'Major 9 (Lush)':    [0, 2, 4, 7, 11],
    'Minor 9 (Lush)':    [0, 2, 3, 7, 10],
    'Minor 11 (Dream)':  [0, 2, 3, 5, 7, 10],
    'Lydian 9 (Lush)':   [0, 2, 4, 6, 7, 11],
    'Dorian 9 (Velvet)': [0, 2, 3, 7, 9, 10],
    'Major 6/9 (Warm)':  [0, 2, 4, 7, 9, 11],
    'Sus2 / 9 (Open)':   [0, 2, 7, 9],
    'Sus4 / 11 (Float)': [0, 2, 5, 7, 10],
    'Major Add9 (Pure)': [0, 2, 4, 7],
    'Minor Add9 (Deep)': [0, 2, 3, 7],
    'Natural Minor':     [0, 2, 3, 5, 7, 8, 10],
    'Major':             [0, 2, 4, 5, 7, 9, 11],
    'Dorian':            [0, 2, 3, 5, 7, 9, 10],
    'Lydian':            [0, 2, 4, 6, 7, 9, 11],
    'Mixolydian':        [0, 2, 4, 5, 7, 9, 10],
    'Pentatonic Maj':    [0, 2, 4, 7, 9],
    'Pentatonic Min':    [0, 3, 5, 7, 10],
    'Kumoi':             [0, 2, 3, 7, 9],
    'Hirajoshi':         [0, 2, 3, 7, 8]
  };

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function midiToName(midi) {
    const m = Math.round(midi);
    const oct = Math.floor(m / 12) - 1;
    return NOTE_NAMES[((m % 12) + 12) % 12] + oct;
  }

  function scaleDegreeToMidi(rootMidi, scaleName, degree) {
    const intervals = SCALES[scaleName] || SCALES['Pentatonic Maj'];
    const len = intervals.length;
    const oct = Math.floor(degree / len);
    const idx = ((degree % len) + len) % len;
    return rootMidi + oct * 12 + intervals[idx];
  }

  class PolyAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.dryGain = null;
      this.limiter = null;
      this.analyser = null;
      this.meterData = null;

      // Dedicated Reverb Bus (mirrors CloudSeedCore parameters)
      this.reverbSendGain = null;
      this.reverbPreDelay = null;
      this.reverbLowCut = null;
      this.reverbNode = null;
      this.reverbDampFilter = null;
      this.reverbShimmerGain = null;
      this.reverbParams = {
        send: 0.45,
        decay: 3.6,      // seconds (0.6..8.0)
        preDelayMs: 18,  // ms (0..140)
        dampingHz: 5800, // Hz (1000..16000)
        lowCutHz: 110,   // Hz (20..600)
        shimmer: 0.25    // 0..1 bright harmonic diffuse sheen
      };

      // Dedicated Delay Bus (mirrors signalsmith-dsp stereo/ping-pong delay)
      this.delaySendGain = null;
      this.delayL = null;
      this.delayR = null;
      this.delayFbL = null;
      this.delayFbR = null;
      this.delayFilterL = null;
      this.delayFilterR = null;
      this.delayModLfo = null;
      this.delayModDepthL = null;
      this.delayModDepthR = null;
      this.currentBpm = 112;
      this.delayParams = {
        send: 0.26,
        mode: 'pingpong',     // 'pingpong' | 'stereo'
        transition: 'xfade',  // 'xfade' (zero-warble dual-tap morph) | 'glide' (silky analog tape slew)
        divL: 0.75,           // Period A Left (beats: 1/8D = 0.75)
        divR: 1.0,            // Period A Right (beats: 1/4 = 1.0)
        divBL: 1.5,           // Period B Left (beats: 1/4D = 1.5)
        divBR: 2.0,           // Period B Right (beats: 1/2 = 2.0)
        morph: 0.0,           // 0..1 smooth transition between Period A (0%) and Period B (100%)!
        diffuse: 0.22,        // 0..1 Signalsmith 4-stage allpass smear diffuser!
        feedback: 0.38,       // 0..0.88
        toneHz: 3600,         // Hz (600..14000)
        mod: 0.20             // 0..1 subtle tape/chorus drift
      };

      // Dedicated Clouds Granularizer Bus (mirrors Mutable Instruments eurorack/clouds/dsp/parameters.h)
      this.cloudsSendGain = null;
      this.cloudsOutBus = null;
      this.cloudsFbGain = null;
      this.cloudsFbFilter = null;
      this.cloudsCaptureNode = null;
      this.cloudsRingL = null;
      this.cloudsRingR = null;
      this.cloudsRingLen = 0;
      this.cloudsWritePos = 0;
      this.cloudsGrainTimer = null;
      this.cloudsGrainAcc = 0;
      this.cloudsParams = {
        send: 0.28,       // Send from Polyrhythm unit into Clouds (dry_wet)
        position: 0.35,   // 0..1 buffer read position behind write head
        size: 0.55,       // 0..1 grain duration (~45ms .. 480ms)
        pitch: 0,         // -24..+24 semitones (0 = unison, +12 = octave shimmer!)
        density: 0.55,    // 0..1 grain trigger rate / overlap
        texture: 0.62,    // 0..1 window softness & diffuser filter warmth
        spread: 0.78,     // 0..1 stereo_spread per grain
        feedback: 0.28,   // 0..0.82 clouds feedback into buffer
        freeze: false     // freeze live buffer in granular stasis!
      };

      // Dedicated Rings Sympathetic Resonator Bus (Mutable Instruments Rings MIT authentic model!)
      this.ringsSendGain = null;
      this.ringsOutBus = null;
      this.ringsFbDelayL = null;
      this.ringsFbDelayR = null;
      this.ringsFbFilter = null;
      this.ringsFbGain = null;
      this.ringsBrightShelf = null;
      this.ringsToReverbGain = null;
      this.ringsToCloudsGain = null;
      this.ringsActiveVoices = [];
      this.currentRootMidi = 36;
      this.currentScaleName = 'Natural Minor';
      this.ringsParams = {
        send: 0.0,             // Default 0% (pure clean synth; turn up smoothly for lush Rings bloom!)
        mode: 'sympathetic',   // 'sympathetic' | 'modal' | 'inharmonic' | 'shimmer'
        polyphony: 4,          // Hardware Polyphony button: 1 | 2 | 4 voices
        structure: 0.48,       // 0..1 sympathetic chord interval / modal inharmonicity
        brightness: 0.65,      // 0..1 string/modal high-harmonic sparkle & loop cutoff
        damping: 0.68,         // 0..1 ring-out sustain time (0.25s .. 5.5s)
        position: 0.35,        // 0..1 virtual pluck/bow strike position along string
        feedback: 0.24,        // 0..0.85 resonant stereo sympathetic cavity feedback!
        transpose: 0,          // -12 | 0 | +12 semitones
        keyLock: true          // true = Follow Notes (V/OCT + Scale Sympathetics) | false = Fixed Key Drone
      };

      // Velvety Parallel Analog Warmth Stage (zero high-end dulling — mirrors airwindows PurestWarm / tape glue)
      this.warmth = 0.24; // 0..1 subtle velvety saturation underlying everything by default
      this.warmthDryGain = null;
      this.warmthDriveGain = null;
      this.warmthShaper = null;
      this.warmthBodyShelf = null;
      this.warmthAirShelf = null;
      this.warmthWetGain = null;

      this.masterVol = 0.88;
      this.muted = false;

      // Map<shapeId, { buffer: AudioBuffer, name: string }>
      this.samples = new Map();
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state !== 'running') {
          this.ctx.resume().catch(() => {});
        }
        return this.ctx.state;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return 'unsupported';
      try {
        this.ctx = new AC();
      } catch (err) {
        console.warn('AudioContext failed to initialize:', err);
        this.ctx = null;
        return 'error';
      }

      // Master dynamics limiter
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -4;
      this.limiter.knee.value = 10;
      this.limiter.ratio.value = 6;
      this.limiter.attack.value = 0.002;
      this.limiter.release.value = 0.10;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVol;

      // Live level meter analyser
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.meterData = new Float32Array(this.analyser.fftSize);

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 1.0;

      this.voiceBus = this.ctx.createGain();
      this.voiceBus.gain.value = 1.0;

      // Pre-cached short white-noise buffer for acoustic hammer thump, flute breath & cello bow rosin
      const nLen = Math.floor(this.ctx.sampleRate * 0.45);
      this._noiseBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
      const nData = this._noiseBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) nData[i] = Math.random() * 2 - 1;

      // Dry path
      this.voiceBus.connect(this.dryGain);
      this.dryGain.connect(this.limiter);

      // ---- Dedicated Reverb Bus (Send -> LowCut -> PreDelay -> Convolver -> Damping -> Limiter) ----
      this.reverbSendGain = this.ctx.createGain();
      this.reverbSendGain.gain.value = this.reverbParams.send;

      this.reverbLowCut = this.ctx.createBiquadFilter();
      this.reverbLowCut.type = 'highpass';
      this.reverbLowCut.frequency.value = this.reverbParams.lowCutHz;

      this.reverbPreDelay = this.ctx.createDelay(0.5);
      this.reverbPreDelay.delayTime.value = this.reverbParams.preDelayMs / 1000;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this._createSpaceIR(this.reverbParams.decay, 2.4, this.reverbParams.shimmer);

      this.reverbDampFilter = this.ctx.createBiquadFilter();
      this.reverbDampFilter.type = 'lowpass';
      this.reverbDampFilter.frequency.value = this.reverbParams.dampingHz;

      this.voiceBus.connect(this.reverbSendGain);
      this.reverbSendGain.connect(this.reverbLowCut);
      this.reverbLowCut.connect(this.reverbPreDelay);
      this.reverbPreDelay.connect(this.reverbNode);
      this.reverbNode.connect(this.reverbDampFilter);
      this.reverbDampFilter.connect(this.limiter);

      // ---- Dedicated Signalsmith Dual-Period Morphing Stereo / Ping-Pong Delay Bus ----
      this.delaySendGain = this.ctx.createGain();
      this.delaySendGain.gain.value = this.delayParams.send;

      // Period A delay bank
      this.delayL = this.ctx.createDelay(4.2);
      this.delayR = this.ctx.createDelay(4.2);
      this.delayFilterL = this.ctx.createBiquadFilter();
      this.delayFilterL.type = 'lowpass';
      this.delayFilterL.frequency.value = this.delayParams.toneHz;
      this.delayFilterR = this.ctx.createBiquadFilter();
      this.delayFilterR.type = 'lowpass';
      this.delayFilterR.frequency.value = this.delayParams.toneHz;
      this.delayFbL = this.ctx.createGain();
      this.delayFbR = this.ctx.createGain();
      this.delayFbL.gain.value = this.delayParams.feedback;
      this.delayFbR.gain.value = this.delayParams.feedback;

      // Period B delay bank (for click-free, zero-warble X-Fade Morphing between Period A <-> Period B!)
      this.delayBL = this.ctx.createDelay(4.2);
      this.delayBR = this.ctx.createDelay(4.2);
      this.delayFilterBL = this.ctx.createBiquadFilter();
      this.delayFilterBL.type = 'lowpass';
      this.delayFilterBL.frequency.value = this.delayParams.toneHz;
      this.delayFilterBR = this.ctx.createBiquadFilter();
      this.delayFilterBR.type = 'lowpass';
      this.delayFilterBR.frequency.value = this.delayParams.toneHz;
      this.delayFbBL = this.ctx.createGain();
      this.delayFbBR = this.ctx.createGain();
      this.delayFbBL.gain.value = this.delayParams.feedback;
      this.delayFbBR.gain.value = this.delayParams.feedback;

      // Equal-power morph crossfade gains for Bank A vs Bank B
      this.delayMixA = this.ctx.createGain();
      this.delayMixB = this.ctx.createGain();

      // Subtle stereo tape/chorus modulation LFO on both delay banks
      this.delayModLfo = this.ctx.createOscillator();
      this.delayModLfo.type = 'sine';
      this.delayModLfo.frequency.value = 0.42;
      this.delayModDepthL = this.ctx.createGain();
      this.delayModDepthR = this.ctx.createGain();
      const modAmtSec = this.delayParams.mod * 0.0035;
      this.delayModDepthL.gain.value = modAmtSec;
      this.delayModDepthR.gain.value = -modAmtSec;
      this.delayModLfo.connect(this.delayModDepthL);
      this.delayModLfo.connect(this.delayModDepthR);
      this.delayModDepthL.connect(this.delayL.delayTime);
      this.delayModDepthR.connect(this.delayR.delayTime);
      this.delayModDepthL.connect(this.delayBL.delayTime);
      this.delayModDepthR.connect(this.delayBR.delayTime);
      this.delayModLfo.start();

      this.delayMergerA = this.ctx.createChannelMerger(2);
      this.delayMergerB = this.ctx.createChannelMerger(2);
      this.delaySplitter = this.ctx.createChannelSplitter(2);
      this.delayOutBus = this.ctx.createGain();
      this.delayOutBus.gain.value = 1.0;

      // Signalsmith-inspired 4-Stage Allpass Diffuser (smears echoes into velvety ambient clouds!)
      this.delayDiffDry = this.ctx.createGain();
      this.delayDiffWet = this.ctx.createGain();
      const apFreqs = [317, 683, 1481, 3191];
      this.delayAllpasses = apFreqs.map((f) => {
        const ap = this.ctx.createBiquadFilter();
        ap.type = 'allpass';
        ap.frequency.value = f;
        ap.Q.value = 0.78;
        return ap;
      });
      this.delayDiffMicroL = this.ctx.createDelay(0.08);
      this.delayDiffMicroL.delayTime.value = 0.017;

      this.voiceBus.connect(this.delaySendGain);
      this.delaySendGain.connect(this.delaySplitter);

      this._wireDelayRouting();

      this.delayL.connect(this.delayMergerA, 0, 0);
      this.delayR.connect(this.delayMergerA, 0, 1);
      this.delayMergerA.connect(this.delayMixA);
      this.delayMixA.connect(this.delayOutBus);

      this.delayBL.connect(this.delayMergerB, 0, 0);
      this.delayBR.connect(this.delayMergerB, 0, 1);
      this.delayMergerB.connect(this.delayMixB);
      this.delayMixB.connect(this.delayOutBus);

      // Parallel Clean + 4-Stage Allpass Diffuser output into master limiter
      this.delayOutBus.connect(this.delayDiffDry);
      this.delayDiffDry.connect(this.limiter);

      this.delayOutBus.connect(this.delayAllpasses[0]);
      for (let i = 0; i < this.delayAllpasses.length - 1; i++) {
        this.delayAllpasses[i].connect(this.delayAllpasses[i + 1]);
      }
      this.delayAllpasses[this.delayAllpasses.length - 1].connect(this.delayDiffMicroL);
      this.delayDiffMicroL.connect(this.delayDiffWet);
      this.delayDiffWet.connect(this.limiter);

      this._applyDelayMorphAndDiff();
      this._applyDelayTimes();

      // ---- Dedicated Clouds Granularizer Bus (Mutable Instruments Clouds MIT parameter map) ----
      this._initCloudsBus();

      // ---- Dedicated Rings Sympathetic Resonator Bus (Mutable Instruments Rings MIT parameter map) ----
      this._initRingsBus();

      // ---- Velvety Parallel Analog Warmth Stage (preserves crisp highs while adding cozy analog glue!) ----
      this._initWarmthStage();

      this.limiter.connect(this.warmthDryGain);
      this.limiter.connect(this.warmthDriveGain);
      this.warmthDryGain.connect(this.masterGain);
      this.warmthWetGain.connect(this.masterGain);

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx.state;
    }

    /**
     * Synchronous touch audio unlock for iOS Safari & Android Chrome:
     * Resumes AudioContext and plays a 1-sample silent buffer inside a user tap!
     */
    unlockForTouch() {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      if (!this._touchUnlocked) {
        try {
          const buf = this.ctx.createBuffer(1, 1, 22050);
          const src = this.ctx.createBufferSource();
          src.buffer = buf;
          src.connect(this.ctx.destination);
          src.start(0);
          this._touchUnlocked = true;
        } catch (_) {}
      }
    }

    getState() {
      return this.ctx ? this.ctx.state : 'uninitialized';
    }

    getPeakLevel() {
      if (!this.analyser || !this.meterData) return 0;
      this.analyser.getFloatTimeDomainData(this.meterData);
      let peak = 0;
      for (let i = 0; i < this.meterData.length; i++) {
        const a = Math.abs(this.meterData[i]);
        if (a > peak) peak = a;
      }
      return Math.min(1, peak * 1.4);
    }

    playTestChime() {
      this.init();
      const now = this.ctx.currentTime + 0.02;
      const notes = [60, 64, 67, 72];
      notes.forEach((m, idx) => {
        const panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime((idx - 1.5) * 0.35, now + idx * 0.08);
        panner.connect(this.voiceBus);
        this._playGlassBell(now + idx * 0.08, midiToFreq(m), 0.85, 0.1, panner);
      });
    }

    _wireDelayRouting() {
      if (!this.ctx) return;
      try {
        this.delaySplitter.disconnect();
        this.delayFilterL.disconnect();
        this.delayFilterR.disconnect();
        this.delayFbL.disconnect();
        this.delayFbR.disconnect();
        this.delayFilterBL.disconnect();
        this.delayFilterBR.disconnect();
        this.delayFbBL.disconnect();
        this.delayFbBR.disconnect();
      } catch (_) {}

      // Wire both Bank A (Period A) and Bank B (Period B) cleanly for Ping-Pong or Stereo Dual
      const wireBank = (fltL, fltR, delL, delR, fbL, fbR) => {
        if (this.delayParams.mode === 'pingpong') {
          this.delaySplitter.connect(fltL, 0);
          this.delaySplitter.connect(fltL, 1);
          fltL.connect(delL);
          delL.connect(fbL);
          fbL.connect(fltR);
          fltR.connect(delR);
          delR.connect(fbR);
          fbR.connect(fltL);
        } else {
          this.delaySplitter.connect(fltL, 0);
          this.delaySplitter.connect(fltR, 1);
          fltL.connect(delL);
          fltR.connect(delR);
          delL.connect(fbL);
          fbL.connect(fltL);
          delR.connect(fbR);
          fbR.connect(fltR);
        }
      };

      wireBank(this.delayFilterL, this.delayFilterR, this.delayL, this.delayR, this.delayFbL, this.delayFbR);
      wireBank(this.delayFilterBL, this.delayFilterBR, this.delayBL, this.delayBR, this.delayFbBL, this.delayFbBR);
    }

    _applyDelayMorphAndDiff() {
      if (!this.ctx || !this.delayMixA) return;
      const now = this.ctx.currentTime;
      const m = Math.max(0, Math.min(1, this.delayParams.morph || 0));
      if (this.delayParams.transition === 'glide') {
        // Analog Tape Glide uses Bank A gliding smoothly between Period A and Period B
        this.delayMixA.gain.setTargetAtTime(1.0, now, 0.04);
        this.delayMixB.gain.setTargetAtTime(0.0, now, 0.04);
      } else {
        // Equal-power cosine crossfade between Bank A and Bank B (zero pitch wobble!)
        const gA = Math.cos(m * Math.PI * 0.5);
        const gB = Math.sin(m * Math.PI * 0.5);
        this.delayMixA.gain.setTargetAtTime(gA, now, 0.04);
        this.delayMixB.gain.setTargetAtTime(gB, now, 0.04);
      }
      const d = Math.max(0, Math.min(1, this.delayParams.diffuse || 0));
      if (this.delayDiffDry && this.delayDiffWet) {
        this.delayDiffDry.gain.setTargetAtTime(1.0 - d * 0.62, now, 0.03);
        this.delayDiffWet.gain.setTargetAtTime(d * 0.92, now, 0.03);
      }
    }

    _applyDelayTimes() {
      if (!this.ctx || !this.delayL) return;
      const beat = 60 / Math.max(20, Math.min(300, this.currentBpm));
      const now = this.ctx.currentTime;
      const tAL = Math.max(0.015, Math.min(4.0, beat * (this.delayParams.divL || 0.75)));
      const tAR = Math.max(0.015, Math.min(4.0, beat * (this.delayParams.divR || 1.0)));
      const tBL = Math.max(0.015, Math.min(4.0, beat * (this.delayParams.divBL || 1.5)));
      const tBR = Math.max(0.015, Math.min(4.0, beat * (this.delayParams.divBR || 2.0)));

      if (this.delayParams.transition === 'glide') {
        // Smooth analog tape slew between Period A and Period B!
        const m = Math.max(0, Math.min(1, this.delayParams.morph || 0));
        const gL = tAL + (tBL - tAL) * m;
        const gR = tAR + (tBR - tAR) * m;
        this.delayL.delayTime.setTargetAtTime(gL, now, 0.28);
        this.delayR.delayTime.setTargetAtTime(gR, now, 0.28);
      } else {
        this.delayL.delayTime.setTargetAtTime(tAL, now, 0.045);
        this.delayR.delayTime.setTargetAtTime(tAR, now, 0.045);
      }
      if (this.delayBL && this.delayBR) {
        this.delayBL.delayTime.setTargetAtTime(tBL, now, 0.045);
        this.delayBR.delayTime.setTargetAtTime(tBR, now, 0.045);
      }
    }

    _createSpaceIR(durationSec, decay, shimmerAmt) {
      const sr = this.ctx.sampleRate;
      const dur = Math.max(0.4, Math.min(8.5, durationSec));
      const len = Math.floor(sr * dur);
      const buf = this.ctx.createBuffer(2, len, sr);
      const shim = Math.max(0, Math.min(1, shimmerAmt || 0));
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        let lp = 0;
        let hp = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const env = Math.pow(1 - t, decay) * Math.min(1, i / (sr * 0.018));
          const noise = Math.random() * 2 - 1;
          const alpha = 0.14 + 0.38 * (1 - t);
          lp = lp + alpha * (noise - lp);
          // Subtle high-sheen shimmer component layered into the tail
          const bright = noise - lp;
          hp = hp * 0.65 + bright * 0.35;
          data[i] = (lp + hp * shim * 0.55) * env * 0.68;
        }
      }
      return buf;
    }

    setBpm(bpm) {
      this.currentBpm = bpm;
      this._applyDelayTimes();
    }

    setReverbParam(key, value) {
      this.reverbParams[key] = value;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (key === 'send' && this.reverbSendGain) {
        this.reverbSendGain.gain.setTargetAtTime(value, now, 0.025);
      } else if (key === 'preDelayMs' && this.reverbPreDelay) {
        this.reverbPreDelay.delayTime.setTargetAtTime(value / 1000, now, 0.03);
      } else if (key === 'dampingHz' && this.reverbDampFilter) {
        this.reverbDampFilter.frequency.setTargetAtTime(value, now, 0.03);
      } else if (key === 'lowCutHz' && this.reverbLowCut) {
        this.reverbLowCut.frequency.setTargetAtTime(value, now, 0.03);
      } else if ((key === 'decay' || key === 'shimmer') && this.reverbNode) {
        this.reverbNode.buffer = this._createSpaceIR(
          this.reverbParams.decay, 2.4, this.reverbParams.shimmer
        );
      }
    }

    setDelayParam(key, value) {
      this.delayParams[key] = value;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (key === 'send' && this.delaySendGain) {
        this.delaySendGain.gain.setTargetAtTime(value, now, 0.025);
      } else if (key === 'feedback' && this.delayFbL && this.delayFbR) {
        const fb = Math.max(0, Math.min(0.88, value));
        this.delayFbL.gain.setTargetAtTime(fb, now, 0.03);
        this.delayFbR.gain.setTargetAtTime(fb, now, 0.03);
        if (this.delayFbBL && this.delayFbBR) {
          this.delayFbBL.gain.setTargetAtTime(fb, now, 0.03);
          this.delayFbBR.gain.setTargetAtTime(fb, now, 0.03);
        }
      } else if (key === 'toneHz' && this.delayFilterL && this.delayFilterR) {
        this.delayFilterL.frequency.setTargetAtTime(value, now, 0.03);
        this.delayFilterR.frequency.setTargetAtTime(value, now, 0.03);
        if (this.delayFilterBL && this.delayFilterBR) {
          this.delayFilterBL.frequency.setTargetAtTime(value, now, 0.03);
          this.delayFilterBR.frequency.setTargetAtTime(value, now, 0.03);
        }
      } else if (key === 'mod' && this.delayModDepthL && this.delayModDepthR) {
        const sec = value * 0.0035;
        this.delayModDepthL.gain.setTargetAtTime(sec, now, 0.04);
        this.delayModDepthR.gain.setTargetAtTime(-sec, now, 0.04);
      } else if (key === 'divL' || key === 'divR' || key === 'divBL' || key === 'divBR') {
        this._applyDelayTimes();
      } else if (key === 'morph' || key === 'transition') {
        this._applyDelayMorphAndDiff();
        this._applyDelayTimes();
      } else if (key === 'diffuse') {
        this._applyDelayMorphAndDiff();
      } else if (key === 'mode') {
        this._wireDelayRouting();
      }
    }

    _initCloudsBus() {
      const sr = this.ctx.sampleRate;
      this.cloudsRingLen = Math.floor(sr * 4.0); // 4-second stereo granular buffer (classic Clouds length!)
      this.cloudsRingL = new Float32Array(this.cloudsRingLen);
      this.cloudsRingR = new Float32Array(this.cloudsRingLen);
      this.cloudsWritePos = 0;

      this.cloudsSendGain = this.ctx.createGain();
      this.cloudsSendGain.gain.value = this.cloudsParams.send;

      this.cloudsInputMix = this.ctx.createGain();
      this.cloudsInputMix.gain.value = 1.0;

      this.cloudsOutBus = this.ctx.createGain();
      this.cloudsOutBus.gain.value = 1.18;

      // Soft-filtered feedback loop back into the Clouds capture buffer
      this.cloudsFbFilter = this.ctx.createBiquadFilter();
      this.cloudsFbFilter.type = 'lowpass';
      this.cloudsFbFilter.frequency.value = 5600;

      this.cloudsFbGain = this.ctx.createGain();
      this.cloudsFbGain.gain.value = this.cloudsParams.feedback;

      // Stereo ring-buffer recorder node (silent passthrough; grains output via cloudsOutBus)
      const silentSink = this.ctx.createGain();
      silentSink.gain.value = 0.0;
      this.cloudsSilentSink = silentSink;

      this.voiceBus.connect(this.cloudsSendGain);
      this.cloudsSendGain.connect(this.cloudsInputMix);

      const writeChunkToRing = (inL, inR, alreadySoftClipped) => {
        if (this.cloudsParams.freeze) return;
        const len = this.cloudsRingLen;
        let wp = this.cloudsWritePos;
        if (alreadySoftClipped) {
          for (let i = 0; i < inL.length; i++) {
            this.cloudsRingL[wp] = inL[i];
            this.cloudsRingR[wp] = inR[i];
            wp++;
            if (wp >= len) wp = 0;
          }
        } else {
          for (let i = 0; i < inL.length; i++) {
            // Gentle soft-clip protection inside the recording buffer
            this.cloudsRingL[wp] = Math.tanh(inL[i]);
            this.cloudsRingR[wp] = Math.tanh(inR[i]);
            wp++;
            if (wp >= len) wp = 0;
          }
        }
        this.cloudsWritePos = wp;
      };

      const attachLegacyCapture = () => {
        if (typeof this.ctx.createScriptProcessor !== 'function') return;
        try {
          const cap = this.ctx.createScriptProcessor(2048, 2, 2);
          cap.onaudioprocess = (ev) => {
            writeChunkToRing(
              ev.inputBuffer.getChannelData(0),
              ev.inputBuffer.getChannelData(1),
              false
            );
          };
          this.cloudsCaptureNode = cap;
          this.cloudsInputMix.connect(cap);
          cap.connect(silentSink);
          silentSink.connect(this.ctx.destination);
        } catch (err) {
          console.warn('Clouds capture fallback unavailable:', err);
        }
      };

      const attachWorkletNode = () => {
        const node = new AudioWorkletNode(this.ctx, 'clouds-capture-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2]
        });
        node.port.onmessage = (ev) => {
          const data = ev.data;
          if (data && data.l && data.r) {
            writeChunkToRing(data.l, data.r, true);
          }
        };
        this.cloudsCaptureNode = node;
        this.cloudsInputMix.connect(node);
        node.connect(silentSink);
        silentSink.connect(this.ctx.destination);
      };

      if (this.ctx.audioWorklet && typeof AudioWorkletNode === 'function') {
        this.ctx.audioWorklet.addModule('clouds-worklet.js?v=34')
          .then(attachWorkletNode)
          .catch(() => {
            // Fallback to inline Blob URL if external worklet file cannot be loaded
            try {
              const workletCode = `
                class CloudsCaptureProcessor extends AudioWorkletProcessor {
                  constructor() {
                    super();
                    this._chunkSize = 2048;
                    this._bufL = new Float32Array(this._chunkSize);
                    this._bufR = new Float32Array(this._chunkSize);
                    this._pos = 0;
                  }
                  process(inputs) {
                    const input = inputs[0];
                    if (!input || input.length === 0) return true;
                    const inL = input[0];
                    const inR = input.length > 1 ? input[1] : inL;
                    if (!inL) return true;
                    for (let i = 0; i < inL.length; i++) {
                      this._bufL[this._pos] = Math.tanh(inL[i]);
                      this._bufR[this._pos] = Math.tanh(inR[i]);
                      this._pos++;
                      if (this._pos >= this._chunkSize) {
                        const outL = this._bufL;
                        const outR = this._bufR;
                        this.port.postMessage({ l: outL, r: outR }, [outL.buffer, outR.buffer]);
                        this._bufL = new Float32Array(this._chunkSize);
                        this._bufR = new Float32Array(this._chunkSize);
                        this._pos = 0;
                      }
                    }
                    return true;
                  }
                }
                registerProcessor('clouds-capture-processor', CloudsCaptureProcessor);
              `;
              const blobUrl = URL.createObjectURL(new Blob([workletCode], { type: 'application/javascript' }));
              this.ctx.audioWorklet.addModule(blobUrl)
                .then(() => {
                  URL.revokeObjectURL(blobUrl);
                  attachWorkletNode();
                })
                .catch(() => {
                  URL.revokeObjectURL(blobUrl);
                  attachLegacyCapture();
                });
            } catch (_) {
              attachLegacyCapture();
            }
          });
      } else {
        attachLegacyCapture();
      }

      // Clouds output -> Master Limiter + Feedback loop
      this.cloudsOutBus.connect(this.limiter);
      this.cloudsOutBus.connect(this.cloudsFbFilter);
      this.cloudsFbFilter.connect(this.cloudsFbGain);
      this.cloudsFbGain.connect(this.cloudsInputMix);

      // Overlapping Hann-windowed grain scheduler (~35 Hz tick)
      if (this.cloudsGrainTimer) clearInterval(this.cloudsGrainTimer);
      this.cloudsGrainTimer = setInterval(() => this._tickCloudsGrains(), 30);
    }

    _tickCloudsGrains() {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      const p = this.cloudsParams;
      if (p.send <= 0.005 && !p.freeze) return;

      // Map density (0..1) -> ~3 to ~26 grains/sec
      const grainsPerSec = 3.0 + Math.pow(p.density, 1.45) * 23.0;
      this.cloudsGrainAcc += grainsPerSec * 0.030;
      const count = Math.min(3, Math.floor(this.cloudsGrainAcc));
      this.cloudsGrainAcc -= count;

      const sr = this.ctx.sampleRate;
      const now = this.ctx.currentTime;
      const rate = Math.pow(2, p.pitch / 12);
      const grainDurSec = 0.055 + p.size * 0.42; // 55ms .. 475ms
      const srcSamples = Math.min(Math.floor(sr * 1.2), Math.max(512, Math.floor(grainDurSec * sr * rate)));

      for (let g = 0; g < count; g++) {
        // Read position behind write head (with slight organic jitter scaled by texture)
        const maxOffset = Math.max(srcSamples + 2048, Math.floor(this.cloudsRingLen * 0.85));
        const jitter = (Math.random() - 0.5) * 0.08 * this.cloudsRingLen * (0.3 + p.texture * 0.7);
        const offsetSamples = Math.floor(2048 + p.position * (maxOffset - 2048) + jitter);
        let readStart = (this.cloudsWritePos - offsetSamples) % this.cloudsRingLen;
        if (readStart < 0) readStart += this.cloudsRingLen;

        // Quick energy check so we skip silent grains and save CPU!
        let energy = 0;
        for (let s = 0; s < srcSamples; s += 32) {
          const idx = (readStart + s) % this.cloudsRingLen;
          energy += Math.abs(this.cloudsRingL[idx]) + Math.abs(this.cloudsRingR[idx]);
        }
        if (energy < 0.002) continue;

        // Copy & window the grain cleanly (raised-cosine Hann / Tukey shaped by texture)
        const buf = this.ctx.createBuffer(2, srcSamples, sr);
        const outL = buf.getChannelData(0);
        const outR = buf.getChannelData(1);
        const winPower = 0.65 + p.texture * 1.15; // softer bell window at high texture
        for (let s = 0; s < srcSamples; s++) {
          const idx = (readStart + s) % this.cloudsRingLen;
          const phase = s / (srcSamples - 1);
          const hann = 0.5 * (1 - Math.cos(2 * Math.PI * phase));
          const w = Math.pow(hann, winPower);
          outL[s] = this.cloudsRingL[idx] * w;
          outR[s] = this.cloudsRingR[idx] * w;
        }

        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.setValueAtTime(rate, now);

        // Texture lowpass diffuser warmth
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(1600 + p.texture * 11000, now);

        // Stereo spread per grain
        const pan = this.ctx.createStereoPanner();
        pan.pan.setValueAtTime((Math.random() * 2 - 1) * p.spread * 0.9, now);

        // Auto-gain compensation as density increases so clouds stay lush, present & warm without clipping
        const gain = this.ctx.createGain();
        const grainGain = (0.58 / Math.sqrt(1 + p.density * 3.1)) * (p.freeze ? Math.max(0.55, p.send) : 1.0);
        gain.gain.setValueAtTime(grainGain, now);

        src.connect(filt);
        filt.connect(pan);
        pan.connect(gain);
        gain.connect(this.cloudsOutBus);

        const startT = now + 0.006 + g * 0.008;
        src.start(startT);
      }
    }

    setCloudsParam(key, value) {
      this.cloudsParams[key] = value;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (key === 'send' && this.cloudsSendGain) {
        this.cloudsSendGain.gain.setTargetAtTime(value, now, 0.025);
      } else if (key === 'feedback' && this.cloudsFbGain) {
        this.cloudsFbGain.gain.setTargetAtTime(Math.max(0, Math.min(0.82, value)), now, 0.03);
      }
    }

    // Musical quadratic send taper for Rings:
    //   - 0% = exact 0.0000 true-zero bypass (zero effect on audio!)
    //   - 10–30% = delicate subtle sympathetic sheen behind your synth
    //   - 50–100% = lush prominent Mutable Instruments Rings bloom!
    _ringsEffectiveGain(sendNorm) {
      const s = Math.max(0, Math.min(1, sendNorm || 0));
      if (s <= 0.005) return 0.0;
      return Math.pow(s, 1.85) * 0.62;
    }

    // ---- Authentic Mutable Instruments Rings Engine (Karplus-Strong Waveguide + Modal + Feedback!) ----
    _initRingsBus() {
      this.ringsSendGain = this.ctx.createGain();
      this.ringsSendGain.gain.value = this._ringsEffectiveGain(this.ringsParams.send);

      // Internal resonator mix bus (all Rings waveguide/modal voices feed here)
      this.ringsOutBus = this.ctx.createGain();
      this.ringsOutBus.gain.value = 1.0;

      // Brightness sheen shelf on the resonator output
      this.ringsBrightShelf = this.ctx.createBiquadFilter();
      this.ringsBrightShelf.type = 'highshelf';
      this.ringsBrightShelf.frequency.value = 2600;
      this.ringsBrightShelf.gain.value = (this.ringsParams.brightness - 0.5) * 9.0;

      // Resonant stereo sympathetic cavity Feedback loop (cross-coupled warm acoustic halo!)
      this.ringsFbDelayL = this.ctx.createDelay(0.5);
      this.ringsFbDelayR = this.ctx.createDelay(0.5);
      this.ringsFbDelayL.delayTime.value = 0.043;
      this.ringsFbDelayR.delayTime.value = 0.061;

      this.ringsFbFilter = this.ctx.createBiquadFilter();
      this.ringsFbFilter.type = 'lowpass';
      this.ringsFbFilter.frequency.value = 3400;

      this.ringsFbGain = this.ctx.createGain();
      this.ringsFbGain.gain.value = this.ringsParams.feedback * 0.72;

      const fbMerger = this.ctx.createChannelMerger(2);
      const fbSplitter = this.ctx.createChannelSplitter(2);

      // Rings Out -> BrightShelf -> SendGain -> Limiter (+ subtle taps to Reverb & Clouds!)
      this.ringsOutBus.connect(this.ringsBrightShelf);
      this.ringsBrightShelf.connect(this.ringsSendGain);
      this.ringsSendGain.connect(this.limiter);

      // Stereo cross-fed sympathetic feedback cavity
      this.ringsOutBus.connect(fbSplitter);
      fbSplitter.connect(this.ringsFbDelayL, 0);
      fbSplitter.connect(this.ringsFbDelayR, 1);
      this.ringsFbDelayL.connect(fbMerger, 0, 1); // L -> R cross-resonance
      this.ringsFbDelayR.connect(fbMerger, 0, 0); // R -> L cross-resonance
      fbMerger.connect(this.ringsFbFilter);
      this.ringsFbFilter.connect(this.ringsFbGain);
      this.ringsFbGain.connect(this.ringsOutBus);

      // Classic Eurorack dream chain: Rings gently feeds Clouds & CloudSeed Reverb!
      this.ringsToReverbGain = this.ctx.createGain();
      this.ringsToReverbGain.gain.value = 0.42;
      this.ringsToCloudsGain = this.ctx.createGain();
      this.ringsToCloudsGain.gain.value = 0.35;

      if (this.reverbLowCut) {
        this.ringsSendGain.connect(this.ringsToReverbGain);
        this.ringsToReverbGain.connect(this.reverbLowCut);
      }
      if (this.cloudsInputMix) {
        this.ringsSendGain.connect(this.ringsToCloudsGain);
        this.ringsToCloudsGain.connect(this.cloudsInputMix);
      }
    }

    /**
     * Synthesizes a real fractional-delay Karplus-Strong plucked waveguide string into an AudioBuffer.
     * Supports exact pitch across C2..C6, authentic `position` pluck comb-notching,
     * `brightness` loop lowpass damping, and `damping` sustain!
     */
    _buildKarplusStringBuffer(freq, durSec, brightness, damping, position, inharmonic) {
      const sr = 24000; // Crisp 12kHz Nyquist, 2x faster synthesis (~0.15ms per voice!)
      const len = Math.max(1024, Math.min(sr * 5, Math.floor(sr * durSec)));
      const buf = this.ctx.createBuffer(1, len, sr);
      const out = buf.getChannelData(0);

      const fClamped = Math.max(55, Math.min(3200, freq));
      const periodF = sr / fClamped;
      const delayLen = Math.max(4, Math.floor(periodF));
      const frac = periodF - delayLen;
      const line = new Float32Array(delayLen + 2);

      // Filtered noise burst excitation with authentic Position comb-notching (simulates pluck location on string!)
      const posDelay = Math.max(1, Math.min(delayLen - 1, Math.round(delayLen * (0.08 + position * 0.42))));
      const noise = new Float32Array(delayLen + 2);
      let excLp = 0;
      const excAlpha = 0.14 + brightness * 0.72;
      for (let i = 0; i < delayLen; i++) {
        const raw = Math.random() * 2 - 1;
        excLp += excAlpha * (raw - excLp);
        noise[i] = excLp;
      }
      for (let i = 0; i < delayLen; i++) {
        const comb = noise[i] - 0.78 * noise[(i - posDelay + delayLen) % delayLen];
        line[i] = comb * 0.95;
      }

      // Loop lowpass brightness (0 = warm dark nylon, 1 = crisp sparkling harp)
      const lpMix = 0.12 + brightness * 0.72;
      const a = 0.5 + lpMix * 0.5;
      const b = 1.0 - a;
      // Compensate fundamental gain loss of the loop lowpass filter so the string rings for the FULL durSec
      // while upper harmonics still naturally melt warmer over time!
      const omega = (2 * Math.PI * fClamped) / sr;
      const lpFundGain = Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(omega));
      const targetDecayPerPeriod = Math.pow(0.012, periodF / Math.max(periodF * 2, len * 0.92));
      const fb = Math.max(0.92, Math.min(0.9996, targetDecayPerPeriod / Math.max(0.85, lpFundGain)));
      // Optional slight allpass dispersion for Inharmonic String mode
      const dispCoeff = inharmonic ? (0.18 + inharmonic * 0.35) : 0.0;
      let prevSample = 0;
      let apState = 0;
      let idx = 0;
      let dcPrevX = 0;
      let dcPrevY = 0;

      for (let n = 0; n < len; n++) {
        const idxNext = (idx + 1) % delayLen;
        // Fractional linear interpolation for exact musical tuning
        const s = line[idx] * (1 - frac) + line[idxNext] * frac;
        // One-pole string damping filter
        let filtered = s * a + prevSample * b;
        prevSample = s;
        if (dispCoeff > 0.001) {
          const apOut = -dispCoeff * filtered + apState;
          apState = filtered + dispCoeff * apOut;
          filtered = apOut;
        }
        // Gentle DC blocker so bass strings stay clean & full
        const y = filtered - dcPrevX + 0.9985 * dcPrevY;
        dcPrevX = filtered;
        dcPrevY = y;

        line[idx] = Math.max(-1.5, Math.min(1.5, y * fb));
        idx = idxNext;

        // Soft 4ms attack & smooth end fade to prevent any click
        let env = 1.0;
        if (n < 96) env = n / 96;
        else if (n > len - 480) env = (len - n) / 480;
        out[n] = y * env;
      }
      return buf;
    }

    /**
     * Triggers a live Mutable Instruments Rings voice on every incoming Polyrhythm note!
     * Respects Mode, Polyphony (1/2/4), Structure, Brightness, Damping, Position, Octave, and Key Lock.
     */
    _triggerRingsVoice(t, midiNote, vel, pan) {
      if (!this.ctx || !this.ringsOutBus) return;
      const p = this.ringsParams;
      if (p.send <= 0.005) return;

      // Enforce hardware Rings Polyphony (1 / 2 / 4) with smooth 35ms voice-stealing fade!
      const maxPoly = p.polyphony || 4;
      while (this.ringsActiveVoices.length >= maxPoly) {
        const oldest = this.ringsActiveVoices.shift();
        if (oldest && oldest.voiceGain) {
          try {
            oldest.voiceGain.gain.cancelScheduledValues(t);
            oldest.voiceGain.gain.setValueAtTime(Math.max(0.0001, oldest.voiceGain.gain.value), t);
            oldest.voiceGain.gain.linearRampToValueAtTime(0.0001, t + 0.035);
          } catch (_) {}
        }
      }

      const voiceGain = this.ctx.createGain();
      voiceGain.gain.setValueAtTime(1.0, t);
      const voicePan = this.ctx.createStereoPanner();
      voicePan.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan * 0.85)), t);
      voiceGain.connect(voicePan);
      voicePan.connect(this.ringsOutBus);

      // Anchor pitch: Follow Note (Key Lock ON) tracks incoming Polyrhythm pitch; Drone locks to active Root!
      const baseMidi = (p.keyLock ? midiNote : (this.currentRootMidi + 12)) + (p.transpose || 0);
      const clampedMidi = Math.max(36, Math.min(96, baseMidi));
      const baseFreq = midiToFreq(clampedMidi);

      // Damping (0..1) -> crisp 0.35s wood/pluck up to lush 4.6s shimmering harp/bell!
      const durSec = 0.35 + Math.pow(p.damping, 1.55) * 4.25;
      const voiceRecord = { voiceGain, endTime: t + durSec + 0.15 };
      this.ringsActiveVoices.push(voiceRecord);
      // Prune expired voices
      const now = this.ctx.currentTime;
      this.ringsActiveVoices = this.ringsActiveVoices.filter(v => v.endTime > now - 0.1);

      if (p.mode === 'modal') {
        // ---- MODEL 2: MODAL RESONATOR (6 acoustic marimba / harp / singing-bowl partials!) ----
        const baseRatios = [1.0, 2.0, 2.756, 3.98, 5.40, 6.95];
        const warpExp = 0.72 + p.structure * 0.56; // Structure warps harmonic wood -> bell -> singing bowl!
        for (let k = 0; k < baseRatios.length; k++) {
          let f = baseFreq * Math.pow(baseRatios[k], warpExp);
          if (f > 9500) continue;
          const osc = this.ctx.createOscillator();
          const eg = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, t);

          // Position shapes standing-wave strike node weights; Brightness boosts upper modes!
          const posWeight = 0.18 + 0.82 * Math.abs(Math.sin((k + 1) * Math.PI * (0.12 + p.position * 0.76)));
          const brightWeight = Math.pow(1 - k / 7.2, 1.75 - p.brightness * 1.45);
          const modeDur = Math.max(0.14, durSec * Math.pow(0.76 + p.brightness * 0.16, k));
          const amp = vel * 0.28 * posWeight * brightWeight;

          eg.gain.setValueAtTime(0.0001, t);
          eg.gain.linearRampToValueAtTime(amp, t + 0.004 + k * 0.001);
          eg.gain.exponentialRampToValueAtTime(0.0001, t + modeDur);

          osc.connect(eg);
          eg.connect(voiceGain);
          osc.start(t);
          osc.stop(t + modeDur + 0.04);
        }
        return;
      }

      if (p.mode === 'fmvoice') {
        // ---- MODEL 5: FM CHIME (Authentic Mutable Instruments Rings 2-Op Harmonic FM Voice!) ----
        // Structure sweeps pure consonant harmonic ratios (1:1 -> 3:2 -> 2:1 -> 3:1 -> 4:1)
        const ratios = [1.0, 1.5, 2.0, 3.0, 4.0];
        const rIdx = Math.min(ratios.length - 1, Math.floor(p.structure * ratios.length));
        const ratio = ratios[rIdx];
        const car = this.ctx.createOscillator();
        const mod = this.ctx.createOscillator();
        const sub = this.ctx.createOscillator();
        const modG = this.ctx.createGain();
        const subG = this.ctx.createGain();
        const env = this.ctx.createGain();

        car.type = 'sine';
        mod.type = 'sine';
        sub.type = 'sine';
        car.frequency.setValueAtTime(baseFreq, t);
        mod.frequency.setValueAtTime(Math.min(12000, baseFreq * ratio), t);
        sub.frequency.setValueAtTime(baseFreq * 2.0, t);

        const fmDepth = Math.max(8, baseFreq * (0.28 + p.brightness * 2.4) * Math.max(0.35, vel));
        const fmDecay = Math.max(0.12, durSec * (0.25 + p.position * 0.65));
        modG.gain.setValueAtTime(fmDepth, t);
        modG.gain.exponentialRampToValueAtTime(Math.max(0.8, baseFreq * 0.02), t + fmDecay);

        subG.gain.setValueAtTime(0.08 + p.position * 0.22, t);

        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(vel * 0.42, t + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, t + durSec);

        mod.connect(modG);
        modG.connect(car.frequency);
        car.connect(env);
        sub.connect(subG);
        subG.connect(env);
        env.connect(voiceGain);

        car.start(t); mod.start(t); sub.start(t);
        car.stop(t + durSec + 0.05); mod.stop(t + durSec + 0.05); sub.stop(t + durSec + 0.05);
        return;
      }

      // ---- MODELS 1, 3, 4, 6: KARPLUS-STRONG WAVEGUIDE STRINGS (Sympathetic / Inharmonic / Shimmer / Quantized Harp!) ----
      const inharmAmt = p.mode === 'inharmonic' ? (0.25 + p.structure * 0.75) : 0.0;
      const mainBuf = this._buildKarplusStringBuffer(baseFreq, durSec, p.brightness, p.damping, p.position, inharmAmt);
      const mainSrc = this.ctx.createBufferSource();
      mainSrc.buffer = mainBuf;
      const mainG = this.ctx.createGain();
      mainG.gain.setValueAtTime(vel * 0.72, t);
      mainSrc.connect(mainG);
      mainG.connect(voiceGain);
      mainSrc.start(t);

      // Sympathetic Harmonic Drone Strings (tuned cleanly by Structure & active Scale!)
      if (p.mode === 'sympathetic' || p.mode === 'shimmer' || p.mode === 'quantized') {
        const intervals = SCALES[this.currentScaleName] || SCALES['Natural Minor'];
        let semiOffsets;
        if (p.mode === 'quantized') {
          // Real Rings Sympathetic Quantized Strings: strictly open consonant 5ths/4ths/octaves/9ths (zero dissonance!)
          if (p.structure < 0.25) semiOffsets = [7, 12];
          else if (p.structure < 0.50) semiOffsets = [7, 12, 19];
          else if (p.structure < 0.75) semiOffsets = [5, 12, 14];
          else semiOffsets = [7, 14, 19, 24];
        } else if (p.mode === 'shimmer') {
          semiOffsets = [12, 19, 24];
        } else if (p.structure < 0.33) {
          semiOffsets = [12, 7];
        } else if (p.structure < 0.66) {
          const third = intervals.includes(3) ? 3 : 4;
          semiOffsets = [7, 12 + third, 12];
        } else {
          const seventh = intervals.includes(10) ? 10 : (intervals.includes(11) ? 11 : 7);
          semiOffsets = [7, seventh, 14, 19];
        }

        semiOffsets.forEach((semi, sIdx) => {
          let sympFreq = baseFreq * Math.pow(2, semi / 12);
          while (sympFreq > 3200) sympFreq *= 0.5;
          const sympDur = durSec * (0.85 + 0.12 * sIdx);
          const sympBuf = this._buildKarplusStringBuffer(
            sympFreq, sympDur, Math.min(1, p.brightness * 0.95 + 0.08), p.damping,
            (p.position + 0.22 * (sIdx + 1)) % 1.0, 0
          );
          const sSrc = this.ctx.createBufferSource();
          sSrc.buffer = sympBuf;
          const sGain = this.ctx.createGain();
          const sPan = this.ctx.createStereoPanner();
          sPan.pan.setValueAtTime((sIdx % 2 === 0 ? -1 : 1) * (0.35 + sIdx * 0.18), t);
          // Sympathetic strings swell in softly 14ms after the main strike (authentic acoustic body coupling!)
          const sympLevel = vel * (p.mode === 'shimmer' ? 0.34 : 0.26) * (0.55 + p.structure * 0.45);
          sGain.gain.setValueAtTime(0.0001, t);
          sGain.gain.linearRampToValueAtTime(sympLevel, t + 0.018 + sIdx * 0.008);
          sGain.gain.setValueAtTime(sympLevel, t + sympDur * 0.7);
          sGain.gain.exponentialRampToValueAtTime(0.0001, t + sympDur);

          sSrc.connect(sGain);
          sGain.connect(sPan);
          sPan.connect(voiceGain);
          sSrc.start(t + 0.006 * (sIdx + 1));
        });
      }
    }

    setMusicalKey(rootMidi, scaleName) {
      this.currentRootMidi = rootMidi;
      this.currentScaleName = scaleName;
    }

    setRingsParam(key, value) {
      this.ringsParams[key] = value;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (key === 'send' && this.ringsSendGain) {
        const eff = this._ringsEffectiveGain(value);
        this.ringsSendGain.gain.setTargetAtTime(eff, now, 0.02);
        // True-zero guarantee: if Send is at 0%, also silence any lingering resonator feedback cavity!
        if (eff === 0 && this.ringsFbGain) {
          this.ringsFbGain.gain.setTargetAtTime(0.0, now, 0.02);
        } else if (this.ringsFbGain) {
          this.ringsFbGain.gain.setTargetAtTime(Math.max(0, Math.min(0.82, this.ringsParams.feedback * 0.78)), now, 0.03);
        }
      } else if (key === 'feedback' && this.ringsFbGain) {
        const fbEff = this.ringsParams.send <= 0.005 ? 0.0 : Math.max(0, Math.min(0.82, value * 0.78));
        this.ringsFbGain.gain.setTargetAtTime(fbEff, now, 0.03);
      } else if (key === 'brightness' && this.ringsBrightShelf) {
        this.ringsBrightShelf.gain.setTargetAtTime((value - 0.5) * 9.5, now, 0.03);
        if (this.ringsFbFilter) {
          this.ringsFbFilter.frequency.setTargetAtTime(1400 + value * 5600, now, 0.04);
        }
      }
    }

    // ---- Velvety Parallel Analog Warmth Stage (zero high-end dulling!) ----
    _makeVelvetCurve() {
      const n = 2048;
      const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / (n - 1) - 1;
        // Silky asymmetric 2nd+3rd harmonic velvet soft-clip (tube/transformer warmth, zero fizz)
        const asym = x + 0.14 * x * x - 0.14 * 0.33;
        curve[i] = Math.tanh(asym * 1.55) / Math.tanh(1.55);
      }
      return curve;
    }

    _initWarmthStage() {
      this.warmthDryGain = this.ctx.createGain();
      this.warmthDriveGain = this.ctx.createGain();

      this.warmthShaper = this.ctx.createWaveShaper();
      this.warmthShaper.curve = this._makeVelvetCurve();
      this.warmthShaper.oversample = '4x';

      // Cozy low-mid analog body shelf (never muddy)
      this.warmthBodyShelf = this.ctx.createBiquadFilter();
      this.warmthBodyShelf.type = 'lowshelf';
      this.warmthBodyShelf.frequency.value = 185;
      this.warmthBodyShelf.gain.value = 0;

      // Crisp air-preservation shelf so highs stay sparkling & silky, never dulled!
      this.warmthAirShelf = this.ctx.createBiquadFilter();
      this.warmthAirShelf.type = 'highshelf';
      this.warmthAirShelf.frequency.value = 5200;
      this.warmthAirShelf.gain.value = 0;

      this.warmthWetGain = this.ctx.createGain();

      this.warmthDriveGain.connect(this.warmthShaper);
      this.warmthShaper.connect(this.warmthBodyShelf);
      this.warmthBodyShelf.connect(this.warmthAirShelf);
      this.warmthAirShelf.connect(this.warmthWetGain);

      this._applyWarmth();
    }

    _applyWarmth() {
      if (!this.ctx || !this.warmthDryGain) return;
      const w = Math.max(0, Math.min(1, this.warmth));
      const now = this.ctx.currentTime;
      // Parallel velvet blend: clean crisp path stays strong so transients & highs remain crystal clear!
      const wetMix = w * 0.52;
      const dryMix = 1.0 - wetMix * 0.62;
      const drive = 1.0 + w * 1.85;
      this.warmthDryGain.gain.setTargetAtTime(dryMix, now, 0.03);
      this.warmthWetGain.gain.setTargetAtTime(wetMix, now, 0.03);
      this.warmthDriveGain.gain.setTargetAtTime(drive, now, 0.03);
      this.warmthBodyShelf.gain.setTargetAtTime(w * 2.4, now, 0.03);
      this.warmthAirShelf.gain.setTargetAtTime(w * 1.1, now, 0.03);
    }

    setWarmth(v) {
      this.warmth = Math.max(0, Math.min(1, v));
      this._applyWarmth();
    }

    setMasterVolume(v) {
      this.masterVol = v;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, 0.02);
      }
    }

    async loadSampleForShape(shapeId, file) {
      this.init();
      const arrayBuf = await file.arrayBuffer();
      const audioBuf = await this.ctx.decodeAudioData(arrayBuf);
      this.samples.set(shapeId, { buffer: audioBuf, name: file.name });
      return { name: file.name, duration: audioBuf.duration };
    }

    clearSampleForShape(shapeId) {
      this.samples.delete(shapeId);
    }

    hasSample(shapeId) {
      return this.samples.has(shapeId);
    }

    getSampleName(shapeId) {
      const entry = this.samples.get(shapeId);
      return entry ? entry.name : null;
    }

    trigger(evt) {
      if (!this.ctx || this.muted) return;
      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      const now = this.ctx.currentTime;
      const t = Math.max(now + 0.004, evt.when);
      const shape = evt.shape;

      // Velocity is already humanized in engine.js so MIDI Out and Audio match!
      // Apply pitch & timbre randomization here.
      const randPitchCents = shape.randPitch || 0;
      const randTimbreAmt = shape.randTimbre || 0;

      // Expressive acoustic velocity response + Apparatus Tonal Tilt register weighting!
      const rawVel = Math.max(0.05, Math.min(1.0, evt.velocity));
      const tiltAudioGain = evt.tiltAudioGain !== undefined ? evt.tiltAudioGain : 1.0;
      const vel = Math.max(0.025, Math.min(1.45, Math.pow(rawVel, 1.38) * tiltAudioGain));
      this._noteSustainMult = Math.max(0.25, Math.min(3.8, evt.sustainMult !== undefined ? evt.sustainMult : 1.0));
      const pitchDetuneCents = (Math.random() * 2 - 1) * randPitchCents;
      const driftTimbre = evt.driftTimbre || 0;
      const timbreJitter = Math.max(-1, Math.min(1, (Math.random() * 2 - 1) * randTimbreAmt + driftTimbre));

      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, evt.pan || 0)), t);
      panner.connect(this.voiceBus);

      // Actively strum Mutable Instruments Rings resonator on every note when Rings Send > 0!
      if (this.ringsParams.send > 0.005) {
        this._triggerRingsVoice(t, evt.midiNote, vel, evt.pan || 0);
      }

      if (shape.soundMode === 'sample' && this.samples.has(shape.id)) {
        this._playSample(t, shape, evt.midiNote, vel, pitchDetuneCents, timbreJitter, panner);
        return;
      }

      const freq = midiToFreq(evt.midiNote) * Math.pow(2, pitchDetuneCents / 1200);
      const synthType = shape.synthType || 'warmfm';
      const orbNorm = evt.orbNorm !== undefined ? evt.orbNorm : 0.5;

      switch (synthType) {
        case 'warmfm':     this._playWarmFM(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'lush':       this._playLushSpectrum(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'prophet':    this._playProphetPad(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'kalimba':    this._playKalimba(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'feltpiano':  this._playFeltPiano(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'handpan':    this._playHandpan(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'starbell':   this._playStarlightBell(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'celesta':    this._playSoftCelesta(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'nylon':      this._playWarmNylon(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'bowedcello': this._playBowedCello(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'airflute':   this._playAirFlute(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'glassbow':   this._playCrystalBowl(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'koto':       this._playPluckedKoto(t, freq, vel, timbreJitter, orbNorm, panner); break;
        case 'marimba':    this._playKalimba(t, freq, vel, timbreJitter, orbNorm, panner); break; // legacy alias
        default:           this._playWarmFM(t, freq, vel, timbreJitter, orbNorm, panner); break;
      }
    }

    _playSample(t, shape, midiNote, vel, detuneCents, timbreJitter, dest) {
      const entry = this.samples.get(shape.id);
      if (!entry) return;

      const src = this.ctx.createBufferSource();
      src.buffer = entry.buffer;

      const semitoneShift = shape.pitchTrackSample ? (midiNote - 60) : 0;
      const totalCents = semitoneShift * 100 + detuneCents;
      src.playbackRate.setValueAtTime(Math.pow(2, totalCents / 1200), t);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const baseCutoff = shape.sampleCutoff || 9500;
      const cutoff = Math.max(300, Math.min(18000, baseCutoff * Math.pow(2, timbreJitter * 2.2)));
      filter.frequency.setValueAtTime(cutoff, t);
      filter.Q.setValueAtTime(0.8 + Math.max(0, timbreJitter) * 2.5, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vel * 0.85, t + 0.004);
      const sm = this._noteSustainMult || 1.0;
      const dur = Math.min(6.0, (entry.buffer.duration / src.playbackRate.value) * Math.min(1.0, sm));
      gain.gain.setValueAtTime(vel * 0.85, t + Math.max(0.02, dur - 0.04));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.02);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      src.start(t);
      src.stop(t + dur + 0.05);
    }

    // 0. Lush Analog Synth (Creamy Juno/OB-6 inspired warm analog polysynth built to swim into deep reverb!)
    _playLushSpectrum(t, freq, vel, timbreJitter, orbNorm, dest) {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const oscSub = this.ctx.createOscillator();
      const filter1 = this.ctx.createBiquadFilter();
      const filter2 = this.ctx.createBiquadFilter();
      const subGain = this.ctx.createGain();
      const env = this.ctx.createGain();

      const norm = orbNorm !== undefined ? orbNorm : 0.5;
      const brightness = 1 - norm;
      const isDeepBass = freq < 95;
      const tNorm = (timbreJitter + 1) * 0.5; // 0 (velvet dark analog) .. 1 (open warm brass sheen)

      // Classic warm analog saw + triangle + fundamental sub-oscillator
      oscA.type = 'sawtooth';
      oscB.type = isDeepBass ? 'triangle' : 'sawtooth';
      oscSub.type = 'sine';

      const detuneCents = isDeepBass ? 2.5 : (4.5 + tNorm * 3.5);
      oscA.frequency.setValueAtTime(freq * Math.pow(2, -detuneCents / 1200), t);
      oscB.frequency.setValueAtTime(freq * Math.pow(2, detuneCents / 1200), t);
      oscSub.frequency.setValueAtTime(isDeepBass ? freq : freq * 0.5, t);
      subGain.gain.setValueAtTime(isDeepBass ? 0.42 : (0.20 + norm * 0.14), t);

      // Creamy cascaded 24dB/oct analog lowpass bloom with expressive Timbre Rand cutoff & resonance!
      const cutMult = Math.pow(2.4, timbreJitter * 1.4);
      const startCut = Math.max(150, Math.min(1400, freq * (1.2 + tNorm * 0.55)));
      const peakCut = Math.max(220, Math.min(6800, freq * (2.6 + brightness * 2.2) * cutMult));
      const restCut = Math.max(130, Math.min(1350, freq * (1.15 + brightness * 0.55) * (0.7 + tNorm * 0.6)));
      const sm = this._noteSustainMult || 1.0;
      const decay = (1.85 + norm * 1.05) * sm;

      for (const flt of [filter1, filter2]) {
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(startCut, t);
        flt.frequency.linearRampToValueAtTime(peakCut, t + 0.048 + norm * 0.045);
        flt.frequency.exponentialRampToValueAtTime(restCut, t + decay * 0.85);
      }
      filter1.Q.setValueAtTime(1.25 + tNorm * 1.45, t);
      filter2.Q.setValueAtTime(0.75 + tNorm * 0.45, t);

      const attack = 0.032 + norm * 0.038;
      const registerTilt = 0.84 + norm * 0.30;
      const level = vel * (isDeepBass ? 0.34 : 0.23) * registerTilt;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(level, t + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      oscA.connect(filter1);
      oscB.connect(filter1);
      oscSub.connect(subGain);
      subGain.connect(filter1);
      filter1.connect(filter2);
      filter2.connect(env);
      env.connect(dest);

      oscA.start(t); oscB.start(t); oscSub.start(t);
      oscA.stop(t + decay + 0.08);
      oscB.stop(t + decay + 0.08);
      oscSub.stop(t + decay + 0.08);
    }

    // 0a. Silky Analog Pad (Rebuilt Prophet-inspired warm pad — ZERO chorusy wobble or mono phase-cancellation!)
    // Pure phase-coherent warm saw + triangle + fundamental sine through a creamy 24dB/oct lowpass bloom!
    _playProphetPad(t, freq, vel, timbreJitter, orbNorm, dest) {
      const oscSaw = this.ctx.createOscillator();
      const oscTri = this.ctx.createOscillator();
      const oscSub = this.ctx.createOscillator();
      const sawGain = this.ctx.createGain();
      const triGain = this.ctx.createGain();
      const subGain = this.ctx.createGain();
      const filter1 = this.ctx.createBiquadFilter();
      const filter2 = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      const norm = orbNorm !== undefined ? orbNorm : 0.5;
      const isDeepBass = freq < 110;

      // Exact phase-locked oscillators (no beating, no phaser notch, pure warm analog silk!)
      oscSaw.type = 'sawtooth';
      oscTri.type = 'triangle';
      oscSub.type = 'sine';

      oscSaw.frequency.setValueAtTime(freq, t);
      oscTri.frequency.setValueAtTime(freq, t);
      // Warm gentle octave-below cushion ONLY on upper/mid notes (bass stays tight on fundamental)
      oscSub.frequency.setValueAtTime(isDeepBass ? freq : freq * 0.5, t);

      sawGain.gain.setValueAtTime(isDeepBass ? 0.32 : 0.42, t);
      triGain.gain.setValueAtTime(0.46, t);
      subGain.gain.setValueAtTime(isDeepBass ? 0.44 : 0.24, t);

      // Creamy cascaded 24dB/oct analog lowpass filter with clear Timbre Rand sweep!
      filter1.type = 'lowpass';
      filter2.type = 'lowpass';
      const tNorm = (timbreJitter + 1) * 0.5;
      const cutScale = Math.pow(2.3, timbreJitter * 1.35);
      const startCut = Math.max(140, Math.min(1100, freq * (isDeepBass ? 1.35 : 1.1) * (0.65 + tNorm * 0.7)));
      const peakCut = Math.max(220, Math.min(4800, freq * (2.7 + (1 - norm) * 0.8) * cutScale));
      const tailCut = Math.max(130, Math.min(950, freq * 1.15 * (0.7 + tNorm * 0.6)));

      const filtAtk = Math.max(0.12, (0.34 - timbreJitter * 0.14) + norm * 0.14);
      const sm = this._noteSustainMult || 1.0;
      const decay = (3.1 + norm * 0.8) * sm;

      for (const flt of [filter1, filter2]) {
        flt.frequency.setValueAtTime(startCut, t);
        flt.frequency.linearRampToValueAtTime(peakCut, t + filtAtk);
        flt.frequency.exponentialRampToValueAtTime(tailCut, t + decay * 0.9);
      }
      filter1.Q.setValueAtTime(0.95, t);
      filter2.Q.setValueAtTime(0.75, t);

      const ampAtk = 0.20 + norm * 0.10;
      const registerTilt = 0.80 + norm * 0.38;
      const level = vel * (isDeepBass ? 0.34 : 0.24) * registerTilt;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(level, t + ampAtk);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      oscSaw.connect(sawGain); sawGain.connect(filter1);
      oscTri.connect(triGain); triGain.connect(filter1);
      oscSub.connect(subGain); subGain.connect(filter1);
      filter1.connect(filter2);
      filter2.connect(env);
      env.connect(dest);

      oscSaw.start(t); oscTri.start(t); oscSub.start(t);
      oscSaw.stop(t + decay + 0.08);
      oscTri.stop(t + decay + 0.08);
      oscSub.stop(t + decay + 0.08);
    }

    // 0b. Soft Celesta / Music Box (pure, intimate studio celesta — crystal whisper + glowing sine tail)
    _playSoftCelesta(t, freq, vel, timbreJitter, orbNorm, dest) {
      const fund = this.ctx.createOscillator();
      const oct = this.ctx.createOscillator();
      const bell = this.ctx.createOscillator();
      const envFund = this.ctx.createGain();
      const envOct = this.ctx.createGain();
      const envBell = this.ctx.createGain();

      const norm = orbNorm !== undefined ? orbNorm : 0.5;
      fund.type = 'sine';
      oct.type = 'sine';
      bell.type = 'triangle';
      fund.frequency.setValueAtTime(freq, t);
      oct.frequency.setValueAtTime(freq * 2.0, t);
      bell.frequency.setValueAtTime(Math.min(11000, freq * 4.0), t);

      const tNorm = (timbreJitter + 1) * 0.5;
      const tilt = 0.76 + norm * 0.40;
      const sm = this._noteSustainMult || 1.0;
      const decay = (1.9 + norm * 0.65) * sm;

      envFund.gain.setValueAtTime(0.0001, t);
      envFund.gain.linearRampToValueAtTime(vel * 0.36 * tilt, t + 0.006);
      envFund.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      // Timbre Rand morphs smoothly from warm muted music-box (0) -> sparkling crystal celesta (1)!
      envOct.gain.setValueAtTime(0.0001, t);
      envOct.gain.linearRampToValueAtTime(vel * (0.02 + tNorm * 0.28) * tilt, t + 0.004);
      envOct.gain.exponentialRampToValueAtTime(0.0001, t + 0.32 + tNorm * 0.38);

      envBell.gain.setValueAtTime(0.0001, t);
      envBell.gain.linearRampToValueAtTime(vel * (0.008 + tNorm * 0.15) * tilt, t + 0.002);
      envBell.gain.exponentialRampToValueAtTime(0.0001, t + 0.06 + tNorm * 0.12);

      fund.connect(envFund); oct.connect(envOct); bell.connect(envBell);
      envFund.connect(dest); envOct.connect(dest); envBell.connect(dest);

      fund.start(t); oct.start(t); bell.start(t);
      fund.stop(t + decay + 0.05); oct.stop(t + 0.54); bell.stop(t + 0.14);
    }

    // 0c. Warm Nylon Harp (soft finger-plucked acoustic nylon string — warm, zero buzzy harshness!)
    _playWarmNylon(t, freq, vel, timbreJitter, orbNorm, dest) {
      const body = this.ctx.createOscillator();
      const string = this.ctx.createOscillator();
      const strGain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      const norm = orbNorm !== undefined ? orbNorm : 0.5;
      body.type = 'sine';
      string.type = 'triangle';
      body.frequency.setValueAtTime(freq, t);
      string.frequency.setValueAtTime(freq * 2.0, t);

      const tNorm = (timbreJitter + 1) * 0.5;
      strGain.gain.setValueAtTime(0.06 + tNorm * 0.48, t);
      strGain.gain.exponentialRampToValueAtTime(0.02 + tNorm * 0.05, t + 0.36);

      filter.type = 'lowpass';
      const peakCut = Math.max(240, Math.min(7200, freq * 3.8 * Math.pow(2.4, timbreJitter * 1.3)));
      filter.frequency.setValueAtTime(peakCut, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(160, freq * (1.1 + tNorm * 0.9)), t + 0.85);
      filter.Q.setValueAtTime(0.8 + tNorm * 0.7, t);

      const tilt = 0.78 + norm * 0.38;
      const sm = this._noteSustainMult || 1.0;
      const decay = (1.65 + norm * 0.65) * sm;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.38 * tilt, t + 0.007);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      body.connect(filter);
      string.connect(strGain); strGain.connect(filter);
      filter.connect(env);
      env.connect(dest);

      body.start(t); string.start(t);
      body.stop(t + decay + 0.05); string.stop(t + decay + 0.05);
    }

    // 0d. Velvet Wood Marimba (warm rosewood mallet + silky rounded vibes tail)
    _playVelvetMarimba(t, freq, vel, timbreJitter, orbNorm, dest) {
      const fund = this.ctx.createOscillator();
      const wood = this.ctx.createOscillator();
      const envFund = this.ctx.createGain();
      const envWood = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      const norm = orbNorm !== undefined ? orbNorm : 0.5;
      fund.type = 'sine';
      wood.type = 'triangle';
      fund.frequency.setValueAtTime(freq, t);
      wood.frequency.setValueAtTime(Math.min(8500, freq * 4.0), t);

      const tNorm = (timbreJitter + 1) * 0.5;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(220, Math.min(6800, freq * 3.6 * Math.pow(2.3, timbreJitter * 1.35))), t);

      const tilt = 0.80 + norm * 0.38;
      const sm = this._noteSustainMult || 1.0;
      const decay = (1.15 + norm * 0.55) * sm;
      envFund.gain.setValueAtTime(0.0001, t);
      envFund.gain.linearRampToValueAtTime(vel * 0.42 * tilt, t + 0.005);
      envFund.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      // Timbre Rand morphs smoothly from soft yarn mallet -> crisp bright rosewood mallet!
      envWood.gain.setValueAtTime(0.0001, t);
      envWood.gain.linearRampToValueAtTime(vel * (0.02 + tNorm * 0.28) * tilt, t + 0.003);
      envWood.gain.exponentialRampToValueAtTime(0.0001, t + 0.04 + tNorm * 0.045);

      fund.connect(envFund); wood.connect(envWood);
      envFund.connect(filter); envWood.connect(filter);
      filter.connect(dest);

      fund.start(t); wood.start(t);
      fund.stop(t + decay + 0.05); wood.stop(t + 0.08);
    }

    // 0b. Velvet Choir Pad (slow-blooming 3-osc ambient synth pad)
    _playVelvetPad(t, freq, vel, timbreJitter, orbNorm, dest) {
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const o3 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      o1.type = 'sawtooth';
      o2.type = 'triangle';
      o3.type = 'sine';
      o1.frequency.setValueAtTime(freq * Math.pow(2, -9 / 1200), t);
      o2.frequency.setValueAtTime(freq * Math.pow(2, 9 / 1200), t);
      o3.frequency.setValueAtTime(freq * 0.5, t);

      filter.type = 'lowpass';
      const cut = Math.max(260, Math.min(4800, freq * (2.6 + timbreJitter * 1.6)));
      filter.frequency.setValueAtTime(Math.max(160, freq * 1.1), t);
      filter.frequency.linearRampToValueAtTime(cut, t + 0.35);
      filter.frequency.exponentialRampToValueAtTime(Math.max(150, freq * 1.0), t + 2.8);
      filter.Q.setValueAtTime(1.1, t);

      const tilt = 0.78 + orbNorm * 0.36;
      const decay = 3.0;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.22 * tilt, t + 0.22);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      o1.connect(filter);
      o2.connect(filter);
      o3.connect(filter);
      filter.connect(env);
      env.connect(dest);

      o1.start(t); o2.start(t); o3.start(t);
      o1.stop(t + decay + 0.08);
      o2.stop(t + decay + 0.08);
      o3.stop(t + decay + 0.08);
    }

    // 3. Warm Kalimba (organic thumb-piano tine + soft wooden knock, expressive Timbre Rand!)
    _playKalimba(t, freq, vel, timbreJitter, orbNorm, dest) {
      const body = this.ctx.createOscillator();
      const tine = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const envBody = this.ctx.createGain();
      const envTine = this.ctx.createGain();

      const tNorm = (timbreJitter + 1) * 0.5;
      body.type = 'sine';
      tine.type = 'triangle';
      body.frequency.setValueAtTime(freq, t);
      tine.frequency.setValueAtTime(freq * 2.92, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(320, Math.min(8200, freq * 3.8 * Math.pow(2.3, timbreJitter * 1.35))), t);

      const tilt = 0.78 + orbNorm * 0.38;
      const sm = this._noteSustainMult || 1.0;
      const decay = (1.25 + orbNorm * 0.35) * sm;
      envBody.gain.setValueAtTime(0.0001, t);
      envBody.gain.linearRampToValueAtTime(vel * 0.40 * tilt, t + 0.005);
      envBody.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      envTine.gain.setValueAtTime(0.0001, t);
      envTine.gain.linearRampToValueAtTime(vel * (0.03 + tNorm * 0.30) * tilt, t + 0.003);
      envTine.gain.exponentialRampToValueAtTime(0.0001, t + 0.10 + tNorm * 0.14);

      body.connect(envBody); tine.connect(envTine);
      envBody.connect(filter); envTine.connect(filter);
      filter.connect(dest);
      body.start(t); tine.start(t);
      body.stop(t + decay + 0.05); tine.stop(t + 0.28);
    }

    // 7. Studio Grand Piano (Natural acoustic 3-string stretched-partial grand + felt hammer strike + soundboard body!)
    _playFeltPiano(t, freq, vel, timbreJitter, orbNorm, dest) {
      const tNorm = (timbreJitter + 1) * 0.5;
      const sm = this._noteSustainMult || 1.0;
      // Real acoustic piano register scaling: lower strings sing long, top treble decays crisper!
      const pitchFactor = Math.max(0.45, Math.min(1.65, Math.pow(261.6 / Math.max(40, freq), 0.36)));
      const decay = Math.max(0.55, 2.35 * pitchFactor * sm);
      const tilt = 0.80 + (orbNorm !== undefined ? orbNorm : 0.5) * 0.34;

      // Soundboard resonance + dynamic hammer brightness lowpass
      const bodyEq = this.ctx.createBiquadFilter();
      bodyEq.type = 'peaking';
      bodyEq.frequency.setValueAtTime(245, t);
      bodyEq.Q.setValueAtTime(1.1, t);
      bodyEq.gain.setValueAtTime(3.2, t);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      const velBright = 0.65 + Math.min(1.0, vel) * 0.85;
      const peakCut = Math.max(360, Math.min(10500, freq * (4.6 * velBright) * Math.pow(2.1, timbreJitter * 1.15)));
      const tailCut = Math.max(200, Math.min(3400, freq * (1.45 + tNorm * 0.65)));
      lp.frequency.setValueAtTime(peakCut, t);
      lp.frequency.exponentialRampToValueAtTime(tailCut, t + Math.min(1.4, decay * 0.55));
      lp.Q.setValueAtTime(0.65, t);

      // Two-stage acoustic grand envelope: crisp hammer strike -> warm singing soundboard sustain
      const masterEnv = this.ctx.createGain();
      const peakLvl = vel * 0.38 * tilt;
      masterEnv.gain.setValueAtTime(0.0001, t);
      masterEnv.gain.linearRampToValueAtTime(peakLvl, t + 0.0045);
      masterEnv.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakLvl * 0.54), t + 0.16);
      masterEnv.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      // 3-string unison + authentic stretched piano partials (inharmonicity B gives unmistakable grand realism!)
      const partialSpecs = [
        { type: 'triangle', mult: 0.9992, gain: 0.52, dur: decay },
        { type: 'sine',     mult: 1.0009, gain: 0.44, dur: decay },
        { type: 'sine',     mult: 2.0008, gain: 0.24 + tNorm * 0.16, dur: decay * 0.72 },
        { type: 'sine',     mult: 3.0026, gain: 0.10 + tNorm * 0.14, dur: decay * 0.46 },
        { type: 'sine',     mult: 4.0065, gain: 0.04 + tNorm * 0.10, dur: Math.min(0.45, decay * 0.25) }
      ];

      for (const ps of partialSpecs) {
        const pf = freq * ps.mult;
        if (pf > 14000) continue;
        const osc = this.ctx.createOscillator();
        const pg = this.ctx.createGain();
        osc.type = ps.type;
        osc.frequency.setValueAtTime(pf, t);
        pg.gain.setValueAtTime(ps.gain, t);
        if (ps.dur < decay * 0.9) {
          pg.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.06, ps.dur));
        }
        osc.connect(pg);
        pg.connect(bodyEq);
        osc.start(t);
        osc.stop(t + ps.dur + 0.05);
      }

      // Authentic soft felt-hammer wood knock transient (~18ms)
      if (this._noiseBuf) {
        const hSrc = this.ctx.createBufferSource();
        hSrc.buffer = this._noiseBuf;
        const hBp = this.ctx.createBiquadFilter();
        hBp.type = 'bandpass';
        hBp.frequency.setValueAtTime(Math.max(420, Math.min(3800, freq * 2.4)), t);
        hBp.Q.setValueAtTime(1.8, t);
        const hEnv = this.ctx.createGain();
        hEnv.gain.setValueAtTime(0.0001, t);
        hEnv.gain.linearRampToValueAtTime(vel * (0.09 + tNorm * 0.08), t + 0.0025);
        hEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
        hSrc.connect(hBp);
        hBp.connect(hEnv);
        hEnv.connect(lp);
        hSrc.start(t);
        hSrc.stop(t + 0.03);
      }

      bodyEq.connect(lp);
      lp.connect(masterEnv);
      masterEnv.connect(dest);
    }

    // 7a. Bowed Cello / Warm Strings (Acoustic wooden cello body formants + slow bow swell + expressive vibrato!)
    _playBowedCello(t, freq, vel, timbreJitter, orbNorm, dest) {
      const tNorm = (timbreJitter + 1) * 0.5;
      const sm = this._noteSustainMult || 1.0;
      const norm = orbNorm !== undefined ? orbNorm : 0.5;
      const decay = (2.6 + norm * 0.9) * sm;
      const attack = Math.min(0.42, (0.20 + norm * 0.10) * Math.min(1.2, Math.max(0.45, sm)));

      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq * Math.pow(2, -4.5 / 1200), t);
      o2.frequency.setValueAtTime(freq * Math.pow(2, 4.5 / 1200), t);

      // Gentle expressive vibrato fading in after bow catches the string
      const vib = this.ctx.createOscillator();
      const vibG = this.ctx.createGain();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(4.8 + tNorm * 0.7, t);
      vibG.gain.setValueAtTime(0.0001, t);
      vibG.gain.linearRampToValueAtTime(freq * 0.0055, t + Math.min(0.8, decay * 0.45));
      vib.connect(vibG);
      vibG.connect(o1.frequency);
      vibG.connect(o2.frequency);

      // Dual acoustic wooden cello body formants (235 Hz belly + 590 Hz bridge warmth)
      const fBody1 = this.ctx.createBiquadFilter();
      fBody1.type = 'peaking';
      fBody1.frequency.setValueAtTime(235, t);
      fBody1.Q.setValueAtTime(1.6, t);
      fBody1.gain.setValueAtTime(5.0, t);

      const fBody2 = this.ctx.createBiquadFilter();
      fBody2.type = 'peaking';
      fBody2.frequency.setValueAtTime(590, t);
      fBody2.Q.setValueAtTime(1.8, t);
      fBody2.gain.setValueAtTime(3.2, t);

      // Rosin bow brightness lowpass (Timbre Rand shifts dark cello -> warm sunlit chamber strings!)
      const bowLp = this.ctx.createBiquadFilter();
      bowLp.type = 'lowpass';
      const bowPeak = Math.max(380, Math.min(4800, freq * (2.6 + tNorm * 2.8)));
      bowLp.frequency.setValueAtTime(Math.max(220, bowPeak * 0.48), t);
      bowLp.frequency.linearRampToValueAtTime(bowPeak, t + attack * 1.15);
      bowLp.frequency.exponentialRampToValueAtTime(Math.max(220, bowPeak * 0.55), t + decay);
      bowLp.Q.setValueAtTime(0.95, t);

      const env = this.ctx.createGain();
      const tilt = 0.80 + norm * 0.34;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.25 * tilt, t + attack);
      env.gain.setTargetAtTime(0.0001, t + attack, Math.max(0.18, (decay - attack) * 0.38));

      o1.connect(fBody1);
      o2.connect(fBody1);
      fBody1.connect(fBody2);
      fBody2.connect(bowLp);
      bowLp.connect(env);
      env.connect(dest);

      o1.start(t); o2.start(t); vib.start(t);
      o1.stop(t + decay + 0.12); o2.stop(t + decay + 0.12); vib.stop(t + decay + 0.12);
    }

    // 7b. Breathy Bamboo Flute (Expressive shakuhachi / wooden flute with chiffy breath onset & gentle scoop!)
    _playAirFlute(t, freq, vel, timbreJitter, orbNorm, dest) {
      const tNorm = (timbreJitter + 1) * 0.5;
      const sm = this._noteSustainMult || 1.0;
      const norm = orbNorm !== undefined ? orbNorm : 0.5;
      // Keep deep notes gently in warm alto flute register if very low
      const fEff = freq < 110 ? freq * 2.0 : freq;
      const attack = Math.min(0.24, (0.095 + norm * 0.04) * Math.min(1.2, Math.max(0.45, sm)));
      const decay = (1.85 + norm * 0.65) * sm;

      const fund = this.ctx.createOscillator();
      const oct = this.ctx.createOscillator();
      const octG = this.ctx.createGain();
      const env = this.ctx.createGain();

      fund.type = 'sine';
      oct.type = 'sine';
      // Signature subtle bamboo breath pitch-scoop into the note (-20 cents -> 0 over 55ms!)
      fund.frequency.setValueAtTime(fEff * 0.988, t);
      fund.frequency.exponentialRampToValueAtTime(fEff, t + 0.055);
      oct.frequency.setValueAtTime(Math.min(12000, fEff * 2.0 * 0.988), t);
      oct.frequency.exponentialRampToValueAtTime(Math.min(12000, fEff * 2.0), t + 0.055);

      // Gentle breath vibrato
      const vib = this.ctx.createOscillator();
      const vibG = this.ctx.createGain();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(4.6, t);
      vibG.gain.setValueAtTime(0.0001, t);
      vibG.gain.linearRampToValueAtTime(fEff * 0.006, t + 0.35);
      vib.connect(vibG);
      vibG.connect(fund.frequency);

      octG.gain.setValueAtTime(0.06 + tNorm * 0.24, t);
      octG.gain.exponentialRampToValueAtTime(0.02 + tNorm * 0.06, t + decay * 0.7);

      const tilt = 0.78 + norm * 0.34;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.34 * tilt, t + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      fund.connect(env);
      oct.connect(octG); octG.connect(env);
      env.connect(dest);

      // Filtered airy bamboo breath chiff (bandpass centered at 2x fundamental!)
      if (this._noiseBuf) {
        const bSrc = this.ctx.createBufferSource();
        bSrc.buffer = this._noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(Math.max(450, Math.min(7200, fEff * (1.8 + tNorm * 0.8))), t);
        bp.Q.setValueAtTime(4.2, t);
        const bEnv = this.ctx.createGain();
        bEnv.gain.setValueAtTime(0.0001, t);
        bEnv.gain.linearRampToValueAtTime(vel * (0.07 + tNorm * 0.11), t + 0.032);
        bEnv.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.32, decay * 0.4));
        bSrc.connect(bp);
        bp.connect(bEnv);
        bEnv.connect(dest);
        bSrc.start(t);
        bSrc.stop(t + 0.36);
      }

      fund.start(t); oct.start(t); vib.start(t);
      fund.stop(t + decay + 0.06); oct.stop(t + decay + 0.06); vib.stop(t + decay + 0.06);
    }

    // 7c. Singing Crystal Bowl (Rubbed quartz bowl / glass armonica with serene organic shimmer!)
    _playCrystalBowl(t, freq, vel, timbreJitter, orbNorm, dest) {
      const tNorm = (timbreJitter + 1) * 0.5;
      const sm = this._noteSustainMult || 1.0;
      const norm = orbNorm !== undefined ? orbNorm : 0.5;
      const attack = Math.min(0.45, (0.24 + norm * 0.08) * Math.min(1.2, Math.max(0.45, sm)));
      const decay = (3.3 + norm * 1.1) * sm;

      const o1 = this.ctx.createOscillator();
      const oBeat = this.ctx.createOscillator();
      const oRim = this.ctx.createOscillator();
      const beatG = this.ctx.createGain();
      const rimG = this.ctx.createGain();
      const env = this.ctx.createGain();

      o1.type = 'sine';
      oBeat.type = 'sine';
      oRim.type = 'sine';
      o1.frequency.setValueAtTime(freq, t);
      // Authentic crystal bowl slow shimmer beat (~0.85 Hz acoustic asymmetry!)
      oBeat.frequency.setValueAtTime(freq + 0.75 + tNorm * 0.55, t);
      oRim.frequency.setValueAtTime(Math.min(12000, freq * 2.756), t);

      beatG.gain.setValueAtTime(0.46, t);
      rimG.gain.setValueAtTime(0.02 + tNorm * 0.14, t);
      rimG.gain.exponentialRampToValueAtTime(0.002, t + Math.max(0.25, decay * 0.55));

      const tilt = 0.74 + norm * 0.36;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.30 * tilt, t + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      o1.connect(env);
      oBeat.connect(beatG); beatG.connect(env);
      oRim.connect(rimG); rimG.connect(env);
      env.connect(dest);

      o1.start(t); oBeat.start(t); oRim.start(t);
      o1.stop(t + decay + 0.08); oBeat.stop(t + decay + 0.08); oRim.stop(t + decay + 0.08);
    }

    // 7d. Plucked Koto (Physical-modeled Japanese silk string with expressive pluck pitch-scoop & wood body!)
    _playPluckedKoto(t, freq, vel, timbreJitter, orbNorm, dest) {
      const tNorm = (timbreJitter + 1) * 0.5;
      const sm = this._noteSustainMult || 1.0;
      const norm = orbNorm !== undefined ? orbNorm : 0.5;
      const durSec = Math.max(0.35, Math.min(4.8, (1.55 + norm * 0.65) * sm));

      const buf = this._buildKarplusStringBuffer(
        freq, durSec,
        0.38 + tNorm * 0.52, // brightness
        0.48 + norm * 0.25,  // damping
        0.14 + tNorm * 0.32, // crisp silk plectrum strike position!
        0.0
      );
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      // Signature subtle koto string-bend scoop on attack!
      const scoop = 0.986 - tNorm * 0.008;
      src.playbackRate.setValueAtTime(scoop, t);
      src.playbackRate.exponentialRampToValueAtTime(1.0, t + 0.042);

      // Paulownia wood soundboard resonance
      const body = this.ctx.createBiquadFilter();
      body.type = 'peaking';
      body.frequency.setValueAtTime(420, t);
      body.Q.setValueAtTime(1.5, t);
      body.gain.setValueAtTime(3.5, t);

      const g = this.ctx.createGain();
      const tilt = 0.80 + norm * 0.32;
      g.gain.setValueAtTime(vel * 0.68 * tilt, t);

      src.connect(body);
      body.connect(g);
      g.connect(dest);
      src.start(t);
    }

    // 8. Ethereal Glass Harp (silky bowed crystal singing glass)
    _playGlassHarp(t, freq, vel, timbreJitter, orbNorm, dest) {
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const o3 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      const g3 = this.ctx.createGain();
      const env = this.ctx.createGain();

      o1.type = 'sine';
      o2.type = 'sine';
      o3.type = 'sine';
      o1.frequency.setValueAtTime(freq, t);
      o2.frequency.setValueAtTime(freq * 2.002, t);
      o3.frequency.setValueAtTime(Math.min(12000, freq * 3.0), t);

      g2.gain.setValueAtTime(0.22 + timbreJitter * 0.08, t);
      g3.gain.setValueAtTime(0.07 + Math.max(0, timbreJitter * 0.06), t);

      const tilt = 0.75 + orbNorm * 0.40;
      const decay = 2.6 + orbNorm * 0.6;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.28 * tilt, t + 0.14);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      o1.connect(env);
      o2.connect(g2); g2.connect(env);
      o3.connect(g3); g3.connect(env);
      env.connect(dest);

      o1.start(t); o2.start(t); o3.start(t);
      o1.stop(t + decay + 0.08); o2.stop(t + decay + 0.08); o3.stop(t + decay + 0.08);
    }

    // 9. Analog Tape Brass (lush CS-80 / Juno warm blooming synth brass)
    _playWarmBrass(t, freq, vel, timbreJitter, orbNorm, dest) {
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const sub = this.ctx.createOscillator();
      const subG = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      sub.type = 'sine';
      o1.frequency.setValueAtTime(freq * Math.pow(2, -7 / 1200), t);
      o2.frequency.setValueAtTime(freq * Math.pow(2, 7 / 1200), t);
      sub.frequency.setValueAtTime(freq * 0.5, t);
      subG.gain.setValueAtTime(0.28, t);

      filter.type = 'lowpass';
      const peak = Math.max(320, Math.min(5200, freq * (4.0 + timbreJitter * 1.8)));
      filter.frequency.setValueAtTime(Math.max(160, freq * 1.1), t);
      filter.frequency.linearRampToValueAtTime(peak, t + 0.16);
      filter.frequency.exponentialRampToValueAtTime(Math.max(150, freq * 1.3), t + 2.1);
      filter.Q.setValueAtTime(1.4, t);

      const tilt = 0.74 + orbNorm * 0.42;
      const decay = 2.3;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.21 * tilt, t + 0.09);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      o1.connect(filter); o2.connect(filter);
      sub.connect(subG); subG.connect(filter);
      filter.connect(env);
      env.connect(dest);

      o1.start(t); o2.start(t); sub.start(t);
      o1.stop(t + decay + 0.08); o2.stop(t + decay + 0.08); sub.stop(t + decay + 0.08);
    }

    // 10. Hang Drum / Handpan (resonant melodic steel drum with expressive Timbre Rand bloom!)
    _playHandpan(t, freq, vel, timbreJitter, orbNorm, dest) {
      const f1 = this.ctx.createOscillator();
      const f2 = this.ctx.createOscillator();
      const f3 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const e1 = this.ctx.createGain();
      const e2 = this.ctx.createGain();
      const e3 = this.ctx.createGain();

      const tNorm = (timbreJitter + 1) * 0.5;
      f1.type = 'sine';
      f2.type = 'sine';
      f3.type = 'triangle';
      f1.frequency.setValueAtTime(freq, t);
      f2.frequency.setValueAtTime(freq * 2.0, t);
      f3.frequency.setValueAtTime(freq * 2.996, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(300, Math.min(8200, freq * 4.0 * Math.pow(2.3, timbreJitter * 1.35))), t);

      const tilt = 0.80 + orbNorm * 0.36;
      const sm = this._noteSustainMult || 1.0;
      const d1 = (1.8 + orbNorm * 0.5) * sm;
      e1.gain.setValueAtTime(0.0001, t);
      e1.gain.linearRampToValueAtTime(vel * 0.38 * tilt, t + 0.006);
      e1.gain.exponentialRampToValueAtTime(0.0001, t + d1);

      e2.gain.setValueAtTime(0.0001, t);
      e2.gain.linearRampToValueAtTime(vel * (0.04 + tNorm * 0.30) * tilt, t + 0.005);
      e2.gain.exponentialRampToValueAtTime(0.0001, t + 0.55 + tNorm * 0.55);

      e3.gain.setValueAtTime(0.0001, t);
      e3.gain.linearRampToValueAtTime(vel * (0.015 + tNorm * 0.18) * tilt, t + 0.004);
      e3.gain.exponentialRampToValueAtTime(0.0001, t + 0.28 + tNorm * 0.30);

      f1.connect(e1); f2.connect(e2); f3.connect(e3);
      e1.connect(filter); e2.connect(filter); e3.connect(filter);
      filter.connect(dest);
      f1.start(t); f2.start(t); f3.start(t);
      f1.stop(t + d1 + 0.05); f2.stop(t + 1.15); f3.stop(t + 0.62);
    }

    // 11. Shimmering Starlight Bell (warm dreamy vibraphone-bell hybrid with expressive Timbre Rand!)
    _playStarlightBell(t, freq, vel, timbreJitter, orbNorm, dest) {
      const car = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modG = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      const tNorm = (timbreJitter + 1) * 0.5;
      car.type = 'sine';
      mod.type = 'sine';
      car.frequency.setValueAtTime(freq, t);
      mod.frequency.setValueAtTime(freq * 3.0, t);

      const idx = Math.max(4, freq * (0.12 + tNorm * 1.35) * vel);
      modG.gain.setValueAtTime(idx, t);
      modG.gain.exponentialRampToValueAtTime(1.0, t + 0.32 + tNorm * 0.35);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(360, Math.min(9800, freq * 4.5 * Math.pow(2.3, timbreJitter * 1.3))), t);

      const tilt = 0.74 + orbNorm * 0.40;
      const sm = this._noteSustainMult || 1.0;
      const decay = (2.1 + orbNorm * 0.5) * sm;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.34 * tilt, t + 0.010);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      mod.connect(modG);
      modG.connect(car.frequency);
      car.connect(filter);
      filter.connect(env);
      env.connect(dest);

      car.start(t); mod.start(t);
      car.stop(t + decay + 0.06); mod.stop(t + decay + 0.06);
    }

    // 12. Celestial Organ Drone (warm breathy ambient drawbar organ)
    _playCelestialOrgan(t, freq, vel, timbreJitter, orbNorm, dest) {
      const drawbars = [0.5, 1.0, 2.0, 3.0];
      const weights = [0.22, 0.32, 0.14, 0.06 + Math.max(0, timbreJitter * 0.06)];
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(400, Math.min(4200, freq * 3.4)), t);

      const tilt = 0.74 + orbNorm * 0.40;
      const decay = 2.4;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.30 * tilt, t + 0.11);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      filter.connect(env);
      env.connect(dest);

      drawbars.forEach((mult, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx === 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq * mult * (1 + (idx - 1.5) * 0.0012), t);
        g.gain.setValueAtTime(weights[idx], t);
        osc.connect(g);
        g.connect(filter);
        osc.start(t);
        osc.stop(t + decay + 0.08);
      });
    }

    // 0b. Deep Lush Bass Core (warm, resonant, low sub-bass anchor)
    _playDeepLushBass(t, freq, vel, timbreJitter, dest) {
      const sub = this.ctx.createOscillator();
      const warm = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const warmGain = this.ctx.createGain();
      const env = this.ctx.createGain();

      // Force into deep bass register (~45 Hz – 115 Hz)
      let f = freq;
      while (f > 115) f *= 0.5;
      while (f < 42) f *= 2.0;

      sub.type = 'sine';
      warm.type = 'sawtooth';
      sub.frequency.setValueAtTime(f, t);
      warm.frequency.setValueAtTime(f * 1.003, t); // gentle analog beat

      warmGain.gain.setValueAtTime(0.32, t);

      filter.type = 'lowpass';
      const peakCut = Math.max(140, Math.min(520, f * (3.2 + timbreJitter * 1.5)));
      filter.frequency.setValueAtTime(f * 1.4, t);
      filter.frequency.linearRampToValueAtTime(peakCut, t + 0.05);
      filter.frequency.exponentialRampToValueAtTime(Math.max(90, f * 1.2), t + 1.8);
      filter.Q.setValueAtTime(1.8, t);

      const decay = 2.2;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.52, t + 0.035);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      sub.connect(env);
      warm.connect(warmGain);
      warmGain.connect(filter);
      filter.connect(env);
      env.connect(dest);

      sub.start(t);
      warm.start(t);
      sub.stop(t + decay + 0.08);
      warm.stop(t + decay + 0.08);
    }

    // 1. Crystal / Glass Bell (bright shimmering FM overtone)
    _playGlassBell(t, freq, vel, timbreJitter, dest) {
      const car = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      const env = this.ctx.createGain();

      car.type = 'sine';
      mod.type = 'sine';
      car.frequency.setValueAtTime(freq, t);
      const ratio = 2.756 + timbreJitter * 0.45;
      mod.frequency.setValueAtTime(freq * Math.max(1.5, ratio), t);

      const index = Math.max(20, freq * (1.8 + timbreJitter * 1.2) * vel);
      modGain.gain.setValueAtTime(index, t);
      modGain.gain.exponentialRampToValueAtTime(0.5, t + 0.35);

      const decay = 1.45 + Math.max(-0.4, timbreJitter * 0.4);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.38, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      mod.connect(modGain);
      modGain.connect(car.frequency);
      car.connect(env);
      env.connect(dest);

      car.start(t);
      mod.start(t);
      car.stop(t + decay + 0.05);
      mod.stop(t + decay + 0.05);
    }

    // 2. Woody Marimba / Kalimba Mallet (fundamental + woody 4th harmonic transient)
    _playMarimba(t, freq, vel, timbreJitter, dest) {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const env1 = this.ctx.createGain();
      const env2 = this.ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.frequency.setValueAtTime(freq * 4.0, t);

      const decay = 0.55 + Math.max(-0.15, timbreJitter * 0.25);
      env1.gain.setValueAtTime(0.0001, t);
      env1.gain.linearRampToValueAtTime(vel * 0.45, t + 0.003);
      env1.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      env2.gain.setValueAtTime(0.0001, t);
      env2.gain.linearRampToValueAtTime(vel * (0.20 + Math.max(-0.1, timbreJitter * 0.15)), t + 0.002);
      env2.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);

      osc1.connect(env1);
      osc2.connect(env2);
      env1.connect(dest);
      env2.connect(dest);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + decay + 0.04);
      osc2.stop(t + 0.09);
    }

    // 6. Plucked Harp / Acoustic String (crisp resonant saw-triangle pluck, bass-weighted)
    _playPluck(t, freq, vel, timbreJitter, orbNorm, dest) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);

      filter.type = 'lowpass';
      const peakCut = Math.max(460, Math.min(9500, freq * (6.2 + timbreJitter * 3.5)));
      filter.frequency.setValueAtTime(peakCut, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(160, freq * 1.25), t + 0.42);
      filter.Q.setValueAtTime(2.2, t);

      const tilt = 0.76 + (orbNorm !== undefined ? orbNorm : 0.5) * 0.40;
      const decay = 1.2;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.32 * tilt, t + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      osc.connect(filter);
      filter.connect(env);
      env.connect(dest);

      osc.start(t);
      osc.stop(t + decay + 0.05);
    }

    // 1. Warm FM Rhodes (Default! Vintage suitcase tine warmth + gentle stereo body & bass tilt)
    _playWarmFM(t, freq, vel, timbreJitter, orbNorm, dest) {
      const car = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const warmSub = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      const subGain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      const norm = orbNorm !== undefined ? orbNorm : 0.5;
      const tNorm = (timbreJitter + 1) * 0.5;
      car.type = 'sine';
      mod.type = 'sine';
      warmSub.type = 'sine';
      car.frequency.setValueAtTime(freq, t);
      mod.frequency.setValueAtTime(freq * 2.0, t);
      warmSub.frequency.setValueAtTime(freq * 1.0025, t); // silky stereo chorused warmth

      // Expressive Timbre Rand: morphs smoothly from dark velvety Rhodes body -> crisp bell-like suitcase tine!
      const modAmt = Math.max(5, freq * (0.20 + tNorm * 1.65) * Math.max(0.35, vel));
      modGain.gain.setValueAtTime(modAmt, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(1.2, freq * 0.035), t + 0.45 + tNorm * 0.35);

      subGain.gain.setValueAtTime(0.32, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(9200, Math.max(240, freq * 4.8 * Math.pow(2.3, timbreJitter * 1.35))), t);

      const tilt = 0.74 + norm * 0.46; // Rich warm bass, silky smooth highs!
      const sm = this._noteSustainMult || 1.0;
      const decay = (1.95 + norm * 0.65) * sm;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.34 * tilt, t + 0.011);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      mod.connect(modGain);
      modGain.connect(car.frequency);
      car.connect(filter);
      warmSub.connect(subGain);
      subGain.connect(filter);
      filter.connect(env);
      env.connect(dest);

      car.start(t);
      mod.start(t);
      warmSub.start(t);
      car.stop(t + decay + 0.06);
      mod.stop(t + decay + 0.06);
      warmSub.stop(t + decay + 0.06);
    }

    // 5. Soft Tuned Rim / Woodblock Percussion
    _playSoftPerc(t, freq, vel, timbreJitter, dest) {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const pitchStart = Math.max(180, freq * (1.6 + timbreJitter * 0.4));
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitchStart, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 0.9), t + 0.045);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.48, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

      osc.connect(env);
      env.connect(dest);
      osc.start(t);
      osc.stop(t + 0.13);
    }

    // 6. Deep Sub / Singing Bowl
    _playSubPulse(t, freq, vel, timbreJitter, dest) {
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const ovGain = this.ctx.createGain();

      let f = freq;
      while (f > 220) f *= 0.5;
      while (f < 55) f *= 2.0;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(f * 2.0, t);

      ovGain.gain.setValueAtTime(0.18 + Math.max(0, timbreJitter * 0.15), t);

      const decay = 1.65;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.44, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      osc.connect(env);
      overtone.connect(ovGain);
      ovGain.connect(env);
      env.connect(dest);

      osc.start(t);
      overtone.start(t);
      osc.stop(t + decay + 0.05);
      overtone.stop(t + decay + 0.05);
    }
  }

  global.PolyAudio = {
    SCALES,
    NOTE_NAMES,
    midiToFreq,
    midiToName,
    scaleDegreeToMidi,
    PolyAudioEngine
  };
})(window);
