// Polyrhythm — Evolving Harmonic Progression Engine
// Designed for hours-long, deeply musical ambient generation that evolves gracefully
// without ever turning dissonant or harsh.
//
// Features:
//   - 7 Curated Harmonic Progression Lanes (Dream Drift, Velvet Minor, Floating Dorian,
//     Fifths Journey, Lydian Horizon, Modal Cloud, Endless Markov)
//   - Smooth Voice Leading: bass anchors firmly to the new chord root while mid/upper voices
//     glide to nearest common tones in the active chord's lush scale!
//   - Gentle Cycle Evolution: morphs chord voicings & safe diatonic substitutions across cycles,
//     with optional Circle-of-Fifths pivot modulations at higher Evolve levels.
//   - Interactive 4-chord lane: click any chord to jump, or right-click to re-voice it!

(function (global) {
  'use strict';

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  // Strictly lush, consonant chord voicings mapped directly to our curated SCALES in audio.js
  const CHORD_VOICINGS = {
    maj9:     { suffix: 'maj9',    scale: 'Major 9 (Lush)',    family: 'maj' },
    maj69:    { suffix: '6/9',     scale: 'Major 6/9 (Warm)',  family: 'maj' },
    lyd9:     { suffix: 'maj9#11', scale: 'Lydian 9 (Lush)',   family: 'maj' },
    add9:     { suffix: 'add9',    scale: 'Major Add9 (Pure)', family: 'maj' },
    min9:     { suffix: 'm9',      scale: 'Minor 9 (Lush)',    family: 'min' },
    min11:    { suffix: 'm11',     scale: 'Minor 11 (Dream)',  family: 'min' },
    dor9:     { suffix: 'm9(13)',  scale: 'Dorian 9 (Velvet)', family: 'min' },
    madd9:    { suffix: 'm(add9)', scale: 'Minor Add9 (Deep)', family: 'min' },
    sus2:     { suffix: 'sus2',    scale: 'Sus2 / 9 (Open)',   family: 'sus' },
    sus4:     { suffix: 'sus4',    scale: 'Sus4 / 11 (Float)', family: 'sus' }
  };

  // Curated progression lane archetypes (offsets in semitones relative to song root)
  const PROGRESSION_LANES = {
    dream: {
      name: 'Dream Drift (I–vi–IV–V)',
      mode: 'major',
      steps: [
        { offset: 0,  voicing: 'maj9'  }, // I maj9
        { offset: 9,  voicing: 'min9'  }, // vi m9
        { offset: 5,  voicing: 'lyd9'  }, // IV maj9#11
        { offset: 7,  voicing: 'maj69' }  // V 6/9
      ],
      pool: [
        { offset: 0, voicing: 'maj9' },  { offset: 0, voicing: 'maj69' }, { offset: 0, voicing: 'add9' },
        { offset: 2, voicing: 'min11' }, { offset: 2, voicing: 'dor9' },
        { offset: 4, voicing: 'min9' },  { offset: 4, voicing: 'madd9' },
        { offset: 5, voicing: 'lyd9' },  { offset: 5, voicing: 'maj9' },  { offset: 5, voicing: 'maj69' },
        { offset: 7, voicing: 'sus2' },  { offset: 7, voicing: 'maj69' }, { offset: 7, voicing: 'sus4' },
        { offset: 9, voicing: 'min9' },  { offset: 9, voicing: 'min11' }
      ]
    },
    velvet: {
      name: 'Velvet Minor (i–VI–III–VII)',
      mode: 'minor',
      steps: [
        { offset: 0,  voicing: 'min9'  }, // i m9
        { offset: 8,  voicing: 'maj9'  }, // bVI maj9
        { offset: 3,  voicing: 'maj69' }, // bIII 6/9
        { offset: 10, voicing: 'sus2'  }  // bVII sus2
      ],
      pool: [
        { offset: 0,  voicing: 'min9' },  { offset: 0,  voicing: 'min11' }, { offset: 0,  voicing: 'madd9' },
        { offset: 3,  voicing: 'maj9' },  { offset: 3,  voicing: 'maj69' },
        { offset: 5,  voicing: 'min9' },  { offset: 5,  voicing: 'min11' }, { offset: 5,  voicing: 'dor9' },
        { offset: 7,  voicing: 'min9' },  { offset: 7,  voicing: 'sus4' },
        { offset: 8,  voicing: 'lyd9' },  { offset: 8,  voicing: 'maj9' },
        { offset: 10, voicing: 'sus2' },  { offset: 10, voicing: 'add9' }
      ]
    },
    dorian: {
      name: 'Floating Dorian (i–IV–v–bVII)',
      mode: 'minor',
      steps: [
        { offset: 0,  voicing: 'dor9'  }, // i m9(13)
        { offset: 5,  voicing: 'maj69' }, // IV 6/9
        { offset: 7,  voicing: 'min11' }, // v m11
        { offset: 10, voicing: 'sus2'  }  // bVII sus2
      ],
      pool: [
        { offset: 0,  voicing: 'dor9' },  { offset: 0,  voicing: 'min9' }, { offset: 0,  voicing: 'min11' },
        { offset: 2,  voicing: 'min9' },  { offset: 2,  voicing: 'sus4' },
        { offset: 3,  voicing: 'lyd9' },  { offset: 3,  voicing: 'maj9' },
        { offset: 5,  voicing: 'maj69' }, { offset: 5,  voicing: 'add9' }, { offset: 5,  voicing: 'sus2' },
        { offset: 7,  voicing: 'min11' }, { offset: 7,  voicing: 'min9' },
        { offset: 10, voicing: 'sus2' },  { offset: 10, voicing: 'maj9' }
      ]
    },
    fifths: {
      name: 'Fifths Journey (Cycle Drift)',
      mode: 'major',
      steps: [
        { offset: 0,  voicing: 'maj9'  }, // I
        { offset: 7,  voicing: 'sus2'  }, // V
        { offset: 2,  voicing: 'min11' }, // ii
        { offset: 5,  voicing: 'lyd9'  }  // IV
      ],
      pool: [
        { offset: 0,  voicing: 'maj9' },  { offset: 0,  voicing: 'sus2' },
        { offset: 7,  voicing: 'maj69' }, { offset: 7,  voicing: 'sus2' },
        { offset: 2,  voicing: 'min11' }, { offset: 2,  voicing: 'dor9' },
        { offset: 9,  voicing: 'min9' },  { offset: 9,  voicing: 'madd9' },
        { offset: 4,  voicing: 'min9' },  { offset: 5,  voicing: 'lyd9' }, { offset: 5, voicing: 'maj9' }
      ]
    },
    lydian: {
      name: 'Lydian Horizon (I–II–vi–IV)',
      mode: 'major',
      steps: [
        { offset: 0,  voicing: 'lyd9'  }, // I maj9#11
        { offset: 2,  voicing: 'add9'  }, // II add9 (sunlit lift!)
        { offset: 9,  voicing: 'min11' }, // vi m11
        { offset: 5,  voicing: 'maj69' }  // IV 6/9
      ],
      pool: [
        { offset: 0, voicing: 'lyd9' },  { offset: 0, voicing: 'maj9' },  { offset: 0, voicing: 'maj69' },
        { offset: 2, voicing: 'add9' },  { offset: 2, voicing: 'sus2' },
        { offset: 4, voicing: 'min9' },  { offset: 4, voicing: 'min11' },
        { offset: 7, voicing: 'maj9' },  { offset: 7, voicing: 'sus2' },
        { offset: 9, voicing: 'min9' },  { offset: 9, voicing: 'min11' },
        { offset: 5, voicing: 'maj69' }, { offset: 5, voicing: 'lyd9' }
      ]
    },
    modal: {
      name: 'Modal Cloud (i–bIII–IV–sus)',
      mode: 'minor',
      steps: [
        { offset: 0,  voicing: 'min11' }, // i m11
        { offset: 3,  voicing: 'maj9'  }, // bIII maj9
        { offset: 5,  voicing: 'add9'  }, // IV add9
        { offset: 0,  voicing: 'sus2'  }  // I sus2
      ],
      pool: [
        { offset: 0,  voicing: 'min11' }, { offset: 0,  voicing: 'min9' }, { offset: 0, voicing: 'sus2' },
        { offset: 3,  voicing: 'maj9' },  { offset: 3,  voicing: 'lyd9' },
        { offset: 5,  voicing: 'add9' },  { offset: 5,  voicing: 'dor9' }, { offset: 5, voicing: 'min9' },
        { offset: 7,  voicing: 'sus4' },  { offset: 7,  voicing: 'min11' },
        { offset: 8,  voicing: 'maj9' },  { offset: 10, voicing: 'sus2' }
      ]
    },
    markov: {
      name: 'Endless Ambient (Self-Writing)',
      mode: 'major',
      steps: [
        { offset: 0,  voicing: 'maj9'  },
        { offset: 9,  voicing: 'min11' },
        { offset: 5,  voicing: 'lyd9'  },
        { offset: 2,  voicing: 'dor9'  }
      ],
      pool: [
        { offset: 0, voicing: 'maj9' },  { offset: 0, voicing: 'maj69' }, { offset: 0, voicing: 'sus2' },
        { offset: 2, voicing: 'dor9' },  { offset: 2, voicing: 'min11' },
        { offset: 4, voicing: 'min9' },
        { offset: 5, voicing: 'lyd9' },  { offset: 5, voicing: 'maj9' },  { offset: 5, voicing: 'maj69' },
        { offset: 7, voicing: 'sus2' },  { offset: 7, voicing: 'sus4' },  { offset: 7, voicing: 'maj69' },
        { offset: 9, voicing: 'min9' },  { offset: 9, voicing: 'min11' }, { offset: 9, voicing: 'madd9' }
      ]
    }
  };

  // Consonant functional Markov transitions (semitone offset -> smooth musical next offsets)
  const MARKOV_NEXT = {
    0:  [9, 5, 2, 7, 4],
    2:  [7, 5, 9, 0],
    4:  [9, 5, 2, 0],
    5:  [0, 7, 2, 9],
    7:  [0, 9, 5, 4],
    9:  [5, 2, 7, 0, 4]
  };

  const STEP_BAR_OPTIONS = [2, 4, 8, 16, 32];

  function cloneStep(s) {
    return { offset: ((s.offset % 12) + 12) % 12, voicing: s.voicing, evolved: false };
  }

  class PolyHarmonyEngine {
    constructor() {
      this.enabled = false;
      this.laneId = 'dream';
      this.stepBars = 8;        // bars per chord (2, 4, 8, 16, 32)
      this.evolve = 0.35;       // 0..1: probability & richness of gentle cross-cycle evolution
      this.voiceLead = 0.65;    // 0..1: smooth common-tone voice leading for mid/upper notes
      this.keyDriftOffset = 0;  // smooth Circle-of-Fifths tonal center drift (semitones, 0..11)

      this.steps = PROGRESSION_LANES.dream.steps.map(cloneStep);
      this.currentStepIdx = 0;
      this.stepProgress = 0;    // 0..1 progress bar within current chord
      this.lastAbsStep = -1;
      this.completedCycles = 0;
      this.lastEventMsg = '';
      this.lastChangeToken = 0;
    }

    setLane(laneId) {
      const lane = PROGRESSION_LANES[laneId] || PROGRESSION_LANES.dream;
      this.laneId = PROGRESSION_LANES[laneId] ? laneId : 'dream';
      this.steps = lane.steps.map(cloneStep);
      this.keyDriftOffset = 0;
      this.completedCycles = 0;
      this.currentStepIdx = 0;
      this.lastAbsStep = -1;
      this.lastEventMsg = '';
      this.lastChangeToken++;
    }

    resetCycle(beatPos) {
      const stepBeats = Math.max(4, this.stepBars * 4);
      const absStep = Math.floor(Math.max(0, beatPos || 0) / stepBeats);
      this.currentStepIdx = ((absStep % this.steps.length) + this.steps.length) % this.steps.length;
      this.stepProgress = ((beatPos || 0) % stepBeats) / stepBeats;
      this.lastAbsStep = absStep;
    }

    jumpToStep(idx) {
      if (idx < 0 || idx >= this.steps.length) return;
      this.currentStepIdx = idx;
      this.lastChangeToken++;
    }

    // Cycle a single chord slot through safe consonant choices in the active lane's pool!
    cycleStepVoicing(idx) {
      if (idx < 0 || idx >= this.steps.length) return;
      const lane = PROGRESSION_LANES[this.laneId] || PROGRESSION_LANES.dream;
      const pool = lane.pool;
      const cur = this.steps[idx];
      const curIdx = pool.findIndex(p => p.offset === cur.offset && p.voicing === cur.voicing);
      const next = pool[(curIdx + 1) % pool.length];
      this.steps[idx] = { offset: next.offset, voicing: next.voicing, evolved: false };
      this.lastChangeToken++;
    }

    getStepChordInfo(idx, baseRootMidi) {
      const step = this.steps[idx] || this.steps[0];
      const v = CHORD_VOICINGS[step.voicing] || CHORD_VOICINGS.maj9;
      const effectiveBase = 36 + ((((baseRootMidi - 36) + this.keyDriftOffset) % 12) + 12) % 12;
      const chordPc = (((effectiveBase - 36) + step.offset) % 12 + 12) % 12;
      // Keep chord bass root warmly in octave 2 (C2=36 .. B2=47) so bass is always rich and never muddy
      const chordRootMidi = 36 + chordPc;
      const label = NOTE_NAMES[chordPc] + v.suffix;
      return {
        idx,
        offset: step.offset,
        voicing: step.voicing,
        scaleName: v.scale,
        family: v.family,
        chordRootMidi,
        label,
        evolved: !!step.evolved
      };
    }

    getActiveChord(baseRootMidi, fallbackScaleName) {
      if (!this.enabled) {
        const pc = ((baseRootMidi % 12) + 12) % 12;
        return {
          enabled: false,
          idx: -1,
          chordRootMidi: baseRootMidi,
          scaleName: fallbackScaleName || 'Natural Minor',
          label: `${NOTE_NAMES[pc]} (Fixed)`,
          progress: 0
        };
      }
      const info = this.getStepChordInfo(this.currentStepIdx, baseRootMidi);
      return {
        enabled: true,
        ...info,
        progress: this.stepProgress
      };
    }

    /**
     * Advances progression clock tightly synced to engine.beatPos.
     * Returns true whenever the active chord changed (so UI & Rings can smoothly update!).
     */
    update(beatPos, baseRootMidi) {
      if (!this.enabled) return false;
      const stepBeats = Math.max(4, this.stepBars * 4);
      const safeBeat = Math.max(0, beatPos);
      const absStep = Math.floor(safeBeat / stepBeats);
      this.stepProgress = (safeBeat % stepBeats) / stepBeats;

      if (this.lastAbsStep === -1) {
        this.lastAbsStep = absStep;
        this.currentStepIdx = absStep % this.steps.length;
        this.lastChangeToken++;
        return true;
      }

      if (absStep !== this.lastAbsStep) {
        const prevStep = this.lastAbsStep;
        this.lastAbsStep = absStep;
        const nextIdx = ((absStep % this.steps.length) + this.steps.length) % this.steps.length;

        // Endless Markov lane: gently writes the incoming slot based on the chord we just left!
        if (this.laneId === 'markov' && absStep > prevStep) {
          this._writeMarkovSlot(nextIdx, this.currentStepIdx, baseRootMidi);
        }

        // Cross-cycle evolution when wrapping back to slot 0
        if (absStep > prevStep && nextIdx === 0) {
          this.completedCycles++;
          this._evolveOnCycle(baseRootMidi);
        }

        this.currentStepIdx = nextIdx;
        this.lastChangeToken++;
        return true;
      }
      return false;
    }

    _writeMarkovSlot(targetIdx, prevIdx, baseRootMidi) {
      const prev = this.steps[prevIdx] || this.steps[0];
      const candidates = MARKOV_NEXT[prev.offset] || [0, 5, 9, 7];
      // Bias slightly toward tonic resolution on slot 0 so phrases always feel grounded!
      let nextOffset;
      if (targetIdx === 0 && Math.random() < 0.65) {
        nextOffset = 0;
      } else {
        const filtered = candidates.filter(o => o !== prev.offset);
        nextOffset = filtered[Math.floor(Math.random() * filtered.length)] ?? 0;
      }
      const lane = PROGRESSION_LANES.markov;
      const matching = lane.pool.filter(p => p.offset === nextOffset);
      const pick = matching.length
        ? matching[Math.floor(Math.random() * matching.length)]
        : lane.pool[0];
      this.steps[targetIdx] = { offset: pick.offset, voicing: pick.voicing, evolved: true };
      const info = this.getStepChordInfo(targetIdx, baseRootMidi);
      this.lastEventMsg = `Markov → ${info.label}`;
    }

    _evolveOnCycle(baseRootMidi) {
      if (this.evolve <= 0.02) {
        this.steps.forEach(s => { s.evolved = false; });
        return;
      }
      const lane = PROGRESSION_LANES[this.laneId] || PROGRESSION_LANES.dream;
      this.steps.forEach(s => { s.evolved = false; });

      // 1. Optional gentle Circle-of-Fifths tonal drift every 3-4 cycles when Evolve >= 55%
      if (this.evolve >= 0.55 && this.completedCycles > 0 && (this.completedCycles % 3 === 0)) {
        if (Math.random() < (this.evolve - 0.35)) {
          // Move by a musical 4th (+5) or 5th (+7) — always smooth & familiar!
          const shift = Math.random() < 0.5 ? 5 : 7;
          this.keyDriftOffset = (this.keyDriftOffset + shift) % 12;
          const pc = (((baseRootMidi - 36) + this.keyDriftOffset) % 12 + 12) % 12;
          this.lastEventMsg = `Key Drift → ${NOTE_NAMES[pc]}`;
          return;
        }
      }

      // 2. Smooth consonant chord mutation on 1 slot (preserving home anchor on slot 0 most of the time)
      if (Math.random() < Math.min(0.95, 0.25 + this.evolve * 0.75)) {
        const slotPool = this.evolve > 0.65 ? [0, 1, 2, 3] : [1, 2, 3];
        const slotIdx = slotPool[Math.floor(Math.random() * slotPool.length)];
        const prevSlot = this.steps[(slotIdx + this.steps.length - 1) % this.steps.length];
        const nextSlot = this.steps[(slotIdx + 1) % this.steps.length];
        const cur = this.steps[slotIdx];

        // At gentle Evolve (<0.45), prefer re-voicing the same root (e.g. maj9 <-> 6/9, min9 <-> min11)
        const sameRootAlts = lane.pool.filter(p => p.offset === cur.offset && p.voicing !== cur.voicing);
        const diffRootAlts = lane.pool.filter(p =>
          p.offset !== cur.offset &&
          p.offset !== prevSlot.offset &&
          p.offset !== nextSlot.offset
        );

        let pick = null;
        if (sameRootAlts.length && Math.random() < (0.65 - this.evolve * 0.40)) {
          pick = sameRootAlts[Math.floor(Math.random() * sameRootAlts.length)];
        } else if (diffRootAlts.length) {
          pick = diffRootAlts[Math.floor(Math.random() * diffRootAlts.length)];
        } else if (sameRootAlts.length) {
          pick = sameRootAlts[Math.floor(Math.random() * sameRootAlts.length)];
        }

        if (pick) {
          this.steps[slotIdx] = { offset: pick.offset, voicing: pick.voicing, evolved: true };
          const info = this.getStepChordInfo(slotIdx, baseRootMidi);
          this.lastEventMsg = `Evolved #${slotIdx + 1} → ${info.label}`;
        }
      }
    }

    /**
     * Smooth Voice-Leading Quantizer:
     * Given a desired spatial MIDI pitch (computed from the stable bar/orb position),
     * snaps it to the nearest tone in the active chord's lush scale!
     * - Low bass notes (pitchNorm < 0.22) lock strongly to chordRootMidi (root/5th foundation)
     * - Mid/High notes smoothly voice-lead via common tones & minimal 1-2 semitone steps!
     */
    quantizeMidiToActiveChord(desiredMidi, pitchNorm, baseRootMidi, pitchOffset) {
      const chord = this.getActiveChord(baseRootMidi);
      const scaleIntervals = (global.PolyAudio && global.PolyAudio.SCALES[chord.scaleName])
        ? global.PolyAudio.SCALES[chord.scaleName]
        : [0, 2, 4, 7, 11];
      const chordRoot = chord.chordRootMidi + (pitchOffset || 0);
      const rootPc = ((chordRoot % 12) + 12) % 12;

      // Bass foundation: keep lowest notes firmly anchored on chord root / warm fifth
      if (pitchNorm < 0.16) {
        return chordRoot;
      }

      // Snap desiredMidi to the nearest pitch belonging to (chordRoot + scaleIntervals)
      let bestMidi = desiredMidi;
      let bestDist = 999;
      for (let delta = -6; delta <= 6; delta++) {
        const cand = desiredMidi + delta;
        const pc = (((cand - rootPc) % 12) + 12) % 12;
        if (scaleIntervals.includes(pc)) {
          const d = Math.abs(delta);
          if (d < bestDist) {
            bestDist = d;
            bestMidi = cand;
          }
        }
      }
      return bestMidi;
    }

    serialize() {
      return {
        enabled: !!this.enabled,
        laneId: this.laneId,
        stepBars: this.stepBars,
        evolve: this.evolve,
        voiceLead: this.voiceLead,
        keyDriftOffset: this.keyDriftOffset,
        steps: this.steps.map(s => ({ offset: s.offset, voicing: s.voicing }))
      };
    }

    deserialize(data) {
      if (!data || typeof data !== 'object') return;
      this.enabled = !!data.enabled;
      this.laneId = PROGRESSION_LANES[data.laneId] ? data.laneId : 'dream';
      this.stepBars = STEP_BAR_OPTIONS.includes(data.stepBars) ? data.stepBars : 8;
      this.evolve = data.evolve !== undefined ? Math.max(0, Math.min(1, data.evolve)) : 0.35;
      this.voiceLead = data.voiceLead !== undefined ? Math.max(0, Math.min(1, data.voiceLead)) : 0.65;
      this.keyDriftOffset = typeof data.keyDriftOffset === 'number' ? ((data.keyDriftOffset % 12) + 12) % 12 : 0;
      if (Array.isArray(data.steps) && data.steps.length === 4) {
        this.steps = data.steps.map(s => ({
          offset: ((s.offset % 12) + 12) % 12,
          voicing: CHORD_VOICINGS[s.voicing] ? s.voicing : 'maj9',
          evolved: false
        }));
      } else {
        this.steps = PROGRESSION_LANES[this.laneId].steps.map(cloneStep);
      }
      this.currentStepIdx = 0;
      this.lastAbsStep = -1;
      this.completedCycles = 0;
      this.lastEventMsg = '';
      this.lastChangeToken++;
    }
  }

  global.PolyHarmony = {
    PROGRESSION_LANES,
    CHORD_VOICINGS,
    STEP_BAR_OPTIONS,
    PolyHarmonyEngine
  };
})(window);
