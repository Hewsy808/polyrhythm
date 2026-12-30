// Polyrhythm — Curated Factory Presets (INIT + 7 Musical Scenes)

(function (global) {
  'use strict';

  const FACTORY_PRESETS = [
    {
      name: 'Space Pendulum',
      apparatus: 'pendulum',
      bpm: 112,
      quantizeGrid: '1/128',
      quantizeStrength: 1.0,
      rootMidi: 36, // C2
      scaleName: 'Natural Minor',
      orbCount: 12,
      macroBars: 32,
      phaseSpread: 1.0,
      motionWarp: 0.0,
      consonanceWeight: 0.75,
      harmonicDrift: 0.30,
      evolutionDrift: 0.25,
      synthType: 'warmfm',
      reverb: { send: 0.45, decay: 3.6, preDelayMs: 18, dampingHz: 5800, lowCutHz: 110, shimmer: 0.25 },
      delay:  { send: 0.26, mode: 'pingpong', divL: 0.75, divR: 1.0, feedback: 0.38, toneHz: 3600, mod: 0.20 }
    },
    {
      name: 'Gravity Slingshot',
      apparatus: 'gravity',
      bpm: 108,
      quantizeGrid: '1/64',
      quantizeStrength: 0.90,
      rootMidi: 38, // D2
      scaleName: 'Dorian',
      orbCount: 11,
      macroBars: 32,
      phaseSpread: 1.15,
      motionWarp: 0.35,
      consonanceWeight: 0.80,
      harmonicDrift: 0.35,
      evolutionDrift: 0.30,
      synthType: 'warmfm',
      reverb: { send: 0.52, decay: 4.4, preDelayMs: 24, dampingHz: 5200, lowCutHz: 120, shimmer: 0.35 },
      delay:  { send: 0.34, mode: 'pingpong', divL: 0.75, divR: 0.5, feedback: 0.46, toneHz: 3200, mod: 0.30 }
    },
    {
      name: 'Binary Star Rosette',
      apparatus: 'binary',
      bpm: 96,
      quantizeGrid: '1/32',
      quantizeStrength: 0.85,
      rootMidi: 41, // F2
      scaleName: 'Lydian',
      orbCount: 10,
      macroBars: 48,
      phaseSpread: 0.95,
      motionWarp: 0.20,
      consonanceWeight: 0.85,
      harmonicDrift: 0.40,
      evolutionDrift: 0.35,
      synthType: 'feltpiano',
      reverb: { send: 0.60, decay: 5.2, preDelayMs: 30, dampingHz: 6800, lowCutHz: 140, shimmer: 0.50 },
      delay:  { send: 0.32, mode: 'stereo', divL: 0.75, divR: 1.5, feedback: 0.44, toneHz: 4200, mod: 0.25 }
    },
    {
      name: 'Tidal Funnel',
      apparatus: 'vortex',
      bpm: 118,
      quantizeGrid: '1/128',
      quantizeStrength: 1.0,
      rootMidi: 36, // C2
      scaleName: 'Minor 9 (Lush)',
      orbCount: 12,
      macroBars: 24,
      phaseSpread: 1.25,
      motionWarp: 0.45,
      consonanceWeight: 0.80,
      harmonicDrift: 0.25,
      evolutionDrift: 0.20,
      synthType: 'kalimba',
      reverb: { send: 0.44, decay: 3.4, preDelayMs: 14, dampingHz: 5000, lowCutHz: 100, shimmer: 0.20 },
      delay:  { send: 0.30, mode: 'pingpong', divL: 0.5, divR: 0.75, feedback: 0.42, toneHz: 3400, mod: 0.15 }
    },
    {
      name: 'Infinity Loom',
      apparatus: 'infinity',
      bpm: 104,
      quantizeGrid: '1/64',
      quantizeStrength: 0.95,
      rootMidi: 43, // G2
      scaleName: 'Major 9 (Lush)',
      orbCount: 10,
      macroBars: 40,
      phaseSpread: 0.90,
      motionWarp: -0.20,
      consonanceWeight: 0.85,
      harmonicDrift: 0.35,
      evolutionDrift: 0.30,
      synthType: 'warmfm',
      reverb: { send: 0.55, decay: 4.8, preDelayMs: 22, dampingHz: 6200, lowCutHz: 120, shimmer: 0.40 },
      delay:  { send: 0.28, mode: 'pingpong', divL: 0.75, divR: 1.0, feedback: 0.40, toneHz: 4000, mod: 0.30 }
    },
    {
      name: '1/16 Crystal Grid',
      apparatus: 'wave',
      bpm: 124,
      quantizeGrid: '1/16',
      quantizeStrength: 1.0,
      rootMidi: 36, // C2
      scaleName: 'Pentatonic Min',
      orbCount: 10,
      macroBars: 16,
      phaseSpread: 1.35,
      motionWarp: 0.50,
      consonanceWeight: 0.75,
      harmonicDrift: 0.20,
      evolutionDrift: 0.15,
      synthType: 'starbell',
      reverb: { send: 0.38, decay: 2.8, preDelayMs: 12, dampingHz: 7500, lowCutHz: 150, shimmer: 0.35 },
      delay:  { send: 0.36, mode: 'pingpong', divL: 0.5, divR: 0.75, feedback: 0.45, toneHz: 5200, mod: 0.10 }
    },
    {
      name: 'Deep Cathedral Pad',
      apparatus: 'orbit',
      bpm: 82,
      quantizeGrid: '1/32',
      quantizeStrength: 0.65,
      rootMidi: 36, // C2
      scaleName: 'Major 9 (Lush)',
      orbCount: 8,
      macroBars: 64,
      phaseSpread: 0.70,
      motionWarp: -0.40,
      consonanceWeight: 0.95,
      harmonicDrift: 0.45,
      evolutionDrift: 0.45,
      synthType: 'prophet',
      reverb: { send: 0.72, decay: 7.2, preDelayMs: 42, dampingHz: 4400, lowCutHz: 95, shimmer: 0.55 },
      delay:  { send: 0.22, mode: 'stereo', divL: 1.0, divR: 1.5, feedback: 0.35, toneHz: 2800, mod: 0.40 }
    },
    {
      name: 'INIT',
      apparatus: 'pendulum',
      bpm: 120,
      quantizeGrid: '1/128',
      quantizeStrength: 1.0,
      rootMidi: 36,
      scaleName: 'Major',
      orbCount: 8,
      macroBars: 32,
      phaseSpread: 1.0,
      motionWarp: 0.0,
      consonanceWeight: 0.70,
      harmonicDrift: 0.0,
      evolutionDrift: 0.0,
      synthType: 'warmfm',
      reverb: { send: 0.25, decay: 2.6, preDelayMs: 12, dampingHz: 6000, lowCutHz: 100, shimmer: 0.15 },
      delay:  { send: 0.12, mode: 'pingpong', divL: 0.75, divR: 1.0, feedback: 0.25, toneHz: 4000, mod: 0.10 }
    }
  ];

  global.PolyPresets = FACTORY_PRESETS;
})(window);
