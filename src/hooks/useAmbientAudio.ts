import { useCallback, useEffect, useRef, useState } from 'react';
import { SoundProfile } from '../types/worlds';

interface AudioGraph {
  ctx: AudioContext;
  masterGain: GainNode;
  profileGains: Record<SoundProfile, GainNode>;
  stopAll: () => void;
}

const MAX_MASTER_GAIN = 0.16;

const ALL_PROFILES: SoundProfile[] = [
  'nature-desert',
  'nature-ocean',
  'nature-arctic',
  'nature-summit',
  'nature-forest',
  'nature-spring',
  'space-blackhole',
  'space-mars',
  'space-saturn',
  'space-magma',
  'space-europa',
  'space-nebula',
  'space-binary',
  'space-diamond',
  'fantasy-cave',
  'fantasy-cyberpunk',
  'fantasy-fractal',
  'fantasy-isles',
  'fantasy-mirror',
];

function createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.065;
      b6 = white * 0.115926;
      data[i] = pink;
    }
  }

  return buffer;
}

function createSparseImpulseBuffer(ctx: AudioContext, seconds: number, density: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let decay = 0;
    for (let i = 0; i < length; i++) {
      if (Math.random() < density) {
        decay = (Math.random() * 0.8 + 0.2) * (Math.random() < 0.5 ? 1 : -1);
      }
      data[i] = decay;
      decay *= 0.994;
    }
  }
  return buffer;
}

function buildFilteredWindBus(
  ctx: AudioContext,
  noiseBuffer: AudioBuffer,
  masterGain: GainNode,
  opts: {
    filterType: BiquadFilterType;
    baseFreq: number;
    q: number;
    freqLfoRate: number;
    freqLfoDepth: number;
    ampBase: number;
    ampLfoRate: number;
    ampLfoDepth: number;
  },
  stopCallbacks: Array<() => void>
): GainNode {
  const busGain = ctx.createGain();
  busGain.gain.value = 0.0001;
  busGain.connect(masterGain);

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.frequency.value = opts.baseFreq;
  filter.Q.value = opts.q;

  const breathGain = ctx.createGain();
  breathGain.gain.value = opts.ampBase;

  const freqLfo = ctx.createOscillator();
  freqLfo.type = 'sine';
  freqLfo.frequency.value = opts.freqLfoRate;
  const freqDepth = ctx.createGain();
  freqDepth.gain.value = opts.freqLfoDepth;
  freqLfo.connect(freqDepth);
  freqDepth.connect(filter.frequency);

  const ampLfo = ctx.createOscillator();
  ampLfo.type = 'sine';
  ampLfo.frequency.value = opts.ampLfoRate;
  const ampDepth = ctx.createGain();
  ampDepth.gain.value = opts.ampLfoDepth;
  ampLfo.connect(ampDepth);
  ampDepth.connect(breathGain.gain);

  src.connect(filter);
  filter.connect(breathGain);
  breathGain.connect(busGain);

  src.start();
  freqLfo.start();
  ampLfo.start();

  stopCallbacks.push(() => {
    src.stop();
    freqLfo.stop();
    ampLfo.stop();
  });

  return busGain;
}

function addOscillatorVoice(
  ctx: AudioContext,
  target: AudioNode,
  freq: number,
  type: OscillatorType,
  gainVal: number,
  stopCallbacks: Array<() => void>,
  lfoRate?: number,
  lfoDepth?: number
) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;

  const g = ctx.createGain();
  g.gain.value = gainVal;

  if (lfoRate && lfoDepth) {
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = lfoRate;
    const d = ctx.createGain();
    d.gain.value = lfoDepth;
    lfo.connect(d);
    d.connect(g.gain);
    lfo.start();
    stopCallbacks.push(() => lfo.stop());
  }

  osc.connect(g);
  g.connect(target);
  osc.start();
  stopCallbacks.push(() => osc.stop());
}

function buildAudioGraph(): AudioGraph | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();
  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.0001;
  masterGain.connect(ctx.destination);

  const stopCallbacks: Array<() => void> = [];
  const sharedPinkBuffer = createPinkNoiseBuffer(ctx, 6);
  const sparseImpulseBuffer = createSparseImpulseBuffer(ctx, 5, 0.00032);

  // ===========================================================================
  // NATURE (6 profiles)
  // ===========================================================================
  const desertGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'lowpass', baseFreq: 450, q: 1.1, freqLfoRate: 0.09, freqLfoDepth: 200, ampBase: 0.72, ampLfoRate: 0.13, ampLfoDepth: 0.24 },
    stopCallbacks
  );

  const oceanGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'lowpass', baseFreq: 340, q: 0.85, freqLfoRate: 0.11, freqLfoDepth: 190, ampBase: 0.68, ampLfoRate: 0.11, ampLfoDepth: 0.36 },
    stopCallbacks
  );

  const arcticGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'bandpass', baseFreq: 680, q: 1.4, freqLfoRate: 0.075, freqLfoDepth: 240, ampBase: 0.62, ampLfoRate: 0.10, ampLfoDepth: 0.22 },
    stopCallbacks
  );
  addOscillatorVoice(ctx, arcticGain, 523.25, 'sine', 0.025, stopCallbacks, 0.065, 0.018);

  const summitGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'bandpass', baseFreq: 560, q: 0.9, freqLfoRate: 0.08, freqLfoDepth: 210, ampBase: 0.66, ampLfoRate: 0.12, ampLfoDepth: 0.22 },
    stopCallbacks
  );

  const forestGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'bandpass', baseFreq: 860, q: 0.75, freqLfoRate: 0.14, freqLfoDepth: 260, ampBase: 0.56, ampLfoRate: 0.18, ampLfoDepth: 0.22 },
    stopCallbacks
  );

  const springGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'lowpass', baseFreq: 520, q: 0.95, freqLfoRate: 0.12, freqLfoDepth: 160, ampBase: 0.52, ampLfoRate: 0.15, ampLfoDepth: 0.18 },
    stopCallbacks
  );
  const bubbleSrc = ctx.createBufferSource();
  bubbleSrc.buffer = sharedPinkBuffer;
  bubbleSrc.loop = true;
  const bubbleFilter = ctx.createBiquadFilter();
  bubbleFilter.type = 'bandpass';
  bubbleFilter.frequency.value = 1350;
  bubbleFilter.Q.value = 4.2;
  const bubbleLfo = ctx.createOscillator();
  bubbleLfo.type = 'sine';
  bubbleLfo.frequency.value = 2.4;
  const bubbleDepth = ctx.createGain();
  bubbleDepth.gain.value = 420;
  bubbleLfo.connect(bubbleDepth);
  bubbleDepth.connect(bubbleFilter.frequency);
  const bubbleGain = ctx.createGain();
  bubbleGain.gain.value = 0.24;
  bubbleSrc.connect(bubbleFilter);
  bubbleFilter.connect(bubbleGain);
  bubbleGain.connect(springGain);
  bubbleSrc.start();
  bubbleLfo.start();
  stopCallbacks.push(() => {
    bubbleSrc.stop();
    bubbleLfo.stop();
  });

  // ===========================================================================
  // SPACE (8 distinct profiles)
  // ===========================================================================

  // 1. Black Hole Horizon: deep harmonic drone + subtle high crystalline overtone
  const blackholeGain = ctx.createGain();
  blackholeGain.gain.value = 0.0001;
  blackholeGain.connect(masterGain);
  const bhFilter = ctx.createBiquadFilter();
  bhFilter.type = 'lowpass';
  bhFilter.frequency.value = 390;
  bhFilter.connect(blackholeGain);
  addOscillatorVoice(ctx, bhFilter, 65.41, 'sine', 0.32, stopCallbacks);
  addOscillatorVoice(ctx, bhFilter, 98.0, 'triangle', 0.17, stopCallbacks);
  addOscillatorVoice(ctx, bhFilter, 130.81, 'sine', 0.20, stopCallbacks);
  addOscillatorVoice(ctx, bhFilter, 131.35, 'sine', 0.15, stopCallbacks);
  addOscillatorVoice(ctx, blackholeGain, 783.99, 'sine', 0.028, stopCallbacks, 0.07, 0.018);

  // 2. Mars Dust Canyon: dry airy hollow desert-wind hiss with slow low resonance
  const marsGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'bandpass', baseFreq: 640, q: 2.3, freqLfoRate: 0.065, freqLfoDepth: 220, ampBase: 0.70, ampLfoRate: 0.11, ampLfoDepth: 0.22 },
    stopCallbacks
  );
  addOscillatorVoice(ctx, marsGain, 73.42, 'sine', 0.13, stopCallbacks, 0.05, 0.05);

  // 3. Saturn Ring Horizon: vast icy crystalline high-harmonic drone pad
  const saturnGain = ctx.createGain();
  saturnGain.gain.value = 0.0001;
  saturnGain.connect(masterGain);
  addOscillatorVoice(ctx, saturnGain, 146.83, 'sine', 0.20, stopCallbacks, 0.06, 0.05);
  addOscillatorVoice(ctx, saturnGain, 293.66, 'sine', 0.13, stopCallbacks, 0.08, 0.045);
  addOscillatorVoice(ctx, saturnGain, 587.33, 'sine', 0.055, stopCallbacks, 0.055, 0.032);
  addOscillatorVoice(ctx, saturnGain, 880.0, 'sine', 0.032, stopCallbacks, 0.07, 0.020);
  addOscillatorVoice(ctx, saturnGain, 1174.66, 'sine', 0.016, stopCallbacks, 0.045, 0.012);

  // 4. Volcanic Magma World: deep warm subterranean rumble + very soft crackling pops
  const magmaGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'lowpass', baseFreq: 205, q: 1.2, freqLfoRate: 0.08, freqLfoDepth: 80, ampBase: 0.78, ampLfoRate: 0.12, ampLfoDepth: 0.22 },
    stopCallbacks
  );
  addOscillatorVoice(ctx, magmaGain, 55.0, 'sine', 0.21, stopCallbacks, 0.09, 0.06);
  const crackleSrc = ctx.createBufferSource();
  crackleSrc.buffer = sparseImpulseBuffer;
  crackleSrc.loop = true;
  const crackleFilter = ctx.createBiquadFilter();
  crackleFilter.type = 'bandpass';
  crackleFilter.frequency.value = 1850;
  crackleFilter.Q.value = 1.8;
  const crackleGain = ctx.createGain();
  crackleGain.gain.value = 0.09;
  crackleSrc.connect(crackleFilter);
  crackleFilter.connect(crackleGain);
  crackleGain.connect(magmaGain);
  crackleSrc.start();
  stopCallbacks.push(() => crackleSrc.stop());

  // 5. Sub-Ice Alien Ocean (Europa): muffled deep underwater harmonic swell with gentle slow pulsing
  const europaGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'lowpass', baseFreq: 230, q: 1.35, freqLfoRate: 0.07, freqLfoDepth: 90, ampBase: 0.56, ampLfoRate: 0.09, ampLfoDepth: 0.20 },
    stopCallbacks
  );
  addOscillatorVoice(ctx, europaGain, 82.41, 'sine', 0.21, stopCallbacks, 0.08, 0.08);
  addOscillatorVoice(ctx, europaGain, 164.81, 'sine', 0.11, stopCallbacks, 0.11, 0.05);

  // 6. Deep Space Nebula: lush serene ethereal chord drone with faint drifting overtones
  const nebulaGain = ctx.createGain();
  nebulaGain.gain.value = 0.0001;
  nebulaGain.connect(masterGain);
  const nebFilter = ctx.createBiquadFilter();
  nebFilter.type = 'lowpass';
  nebFilter.frequency.value = 920;
  nebFilter.connect(nebulaGain);
  addOscillatorVoice(ctx, nebFilter, 110.0, 'sine', 0.24, stopCallbacks, 0.05, 0.06);
  addOscillatorVoice(ctx, nebFilter, 164.81, 'sine', 0.18, stopCallbacks, 0.07, 0.05);
  addOscillatorVoice(ctx, nebFilter, 246.94, 'sine', 0.14, stopCallbacks, 0.06, 0.04);
  addOscillatorVoice(ctx, nebFilter, 329.63, 'sine', 0.10, stopCallbacks, 0.085, 0.04);
  addOscillatorVoice(ctx, nebFilter, 659.25, 'sine', 0.025, stopCallbacks, 0.045, 0.018);

  // 7. Binary-Sun Alien Dunes: warm dual-detuned desert wind harmonic shimmer
  const binaryGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'lowpass', baseFreq: 490, q: 1.0, freqLfoRate: 0.095, freqLfoDepth: 210, ampBase: 0.62, ampLfoRate: 0.12, ampLfoDepth: 0.20 },
    stopCallbacks
  );
  addOscillatorVoice(ctx, binaryGain, 196.0, 'sine', 0.09, stopCallbacks, 0.06, 0.03);
  addOscillatorVoice(ctx, binaryGain, 197.4, 'sine', 0.09, stopCallbacks, 0.075, 0.03);

  // 8. Diamond Rain Giant: soft deep storm breeze + delicate sparse glassy droplet pings
  const diamondGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'lowpass', baseFreq: 380, q: 0.9, freqLfoRate: 0.08, freqLfoDepth: 160, ampBase: 0.64, ampLfoRate: 0.10, ampLfoDepth: 0.20 },
    stopCallbacks
  );
  const dropletSrc = ctx.createBufferSource();
  dropletSrc.buffer = sparseImpulseBuffer;
  dropletSrc.loop = true;
  const dropletFilter = ctx.createBiquadFilter();
  dropletFilter.type = 'bandpass';
  dropletFilter.frequency.value = 2150;
  dropletFilter.Q.value = 12.0;
  const dropletGain = ctx.createGain();
  dropletGain.gain.value = 0.085;
  dropletSrc.connect(dropletFilter);
  dropletFilter.connect(dropletGain);
  dropletGain.connect(diamondGain);
  dropletSrc.start();
  stopCallbacks.push(() => dropletSrc.stop());

  // ===========================================================================
  // FANTASY (5 distinct profiles)
  // ===========================================================================

  // 1. Bioluminescent Crystal Cave: gentle shimmering crystal chords with slow soft swells
  const fantasyCaveGain = ctx.createGain();
  fantasyCaveGain.gain.value = 0.0001;
  fantasyCaveGain.connect(masterGain);

  const caveFilter = ctx.createBiquadFilter();
  caveFilter.type = 'lowpass';
  caveFilter.frequency.value = 1150;
  caveFilter.Q.value = 0.6;
  caveFilter.connect(fantasyCaveGain);

  const chordVoices: Array<{ freq: number; lfoRate: number; baseGain: number }> = [
    { freq: 220.0, lfoRate: 0.06, baseGain: 0.22 },
    { freq: 261.63, lfoRate: 0.085, baseGain: 0.18 },
    { freq: 329.63, lfoRate: 0.11, baseGain: 0.16 },
    { freq: 392.0, lfoRate: 0.075, baseGain: 0.13 },
    { freq: 493.88, lfoRate: 0.095, baseGain: 0.09 },
    { freq: 495.1, lfoRate: 0.055, baseGain: 0.06 },
  ];

  chordVoices.forEach((v) => {
    addOscillatorVoice(
      ctx,
      caveFilter,
      v.freq,
      'sine',
      v.baseGain * 0.65,
      stopCallbacks,
      v.lfoRate,
      v.baseGain * 0.35
    );
  });

  // 2. Cyberpunk Neon Rain: soft steady warm rain hiss + distant muffled low synth hum
  const fantasyCyberpunkGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'lowpass', baseFreq: 680, q: 0.75, freqLfoRate: 0.09, freqLfoDepth: 160, ampBase: 0.64, ampLfoRate: 0.14, ampLfoDepth: 0.14 },
    stopCallbacks
  );
  const cyberFilter = ctx.createBiquadFilter();
  cyberFilter.type = 'lowpass';
  cyberFilter.frequency.value = 340;
  cyberFilter.connect(fantasyCyberpunkGain);
  addOscillatorVoice(ctx, cyberFilter, 110.0, 'triangle', 0.14, stopCallbacks, 0.06, 0.04);
  addOscillatorVoice(ctx, cyberFilter, 164.81, 'sine', 0.12, stopCallbacks, 0.08, 0.035);
  addOscillatorVoice(ctx, cyberFilter, 220.4, 'sine', 0.07, stopCallbacks, 0.05, 0.025);

  // 3. Infinite Fractal Void: serene resonant harmonic cathedral pad
  const fantasyFractalGain = ctx.createGain();
  fantasyFractalGain.gain.value = 0.0001;
  fantasyFractalGain.connect(masterGain);
  const fractalFilter = ctx.createBiquadFilter();
  fractalFilter.type = 'lowpass';
  fractalFilter.frequency.value = 980;
  fractalFilter.connect(fantasyFractalGain);
  addOscillatorVoice(ctx, fractalFilter, 146.83, 'sine', 0.22, stopCallbacks, 0.05, 0.06);
  addOscillatorVoice(ctx, fractalFilter, 220.0, 'triangle', 0.11, stopCallbacks, 0.07, 0.04);
  addOscillatorVoice(ctx, fractalFilter, 293.66, 'sine', 0.16, stopCallbacks, 0.085, 0.05);
  addOscillatorVoice(ctx, fractalFilter, 440.0, 'sine', 0.08, stopCallbacks, 0.06, 0.035);
  addOscillatorVoice(ctx, fractalFilter, 587.33, 'sine', 0.035, stopCallbacks, 0.045, 0.02);

  // 4. Floating Mist Isles: open-sky wind swell + delicate distant waterfall mist shimmer
  const fantasyIslesGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'bandpass', baseFreq: 520, q: 0.85, freqLfoRate: 0.08, freqLfoDepth: 220, ampBase: 0.58, ampLfoRate: 0.11, ampLfoDepth: 0.20 },
    stopCallbacks
  );
  const mistSrc = ctx.createBufferSource();
  mistSrc.buffer = sharedPinkBuffer;
  mistSrc.loop = true;
  const mistFilter = ctx.createBiquadFilter();
  mistFilter.type = 'bandpass';
  mistFilter.frequency.value = 1480;
  mistFilter.Q.value = 0.9;
  const mistGain = ctx.createGain();
  mistGain.gain.value = 0.18;
  mistSrc.connect(mistFilter);
  mistFilter.connect(mistGain);
  mistGain.connect(fantasyIslesGain);
  mistSrc.start();
  stopCallbacks.push(() => mistSrc.stop());
  addOscillatorVoice(ctx, fantasyIslesGain, 293.66, 'sine', 0.045, stopCallbacks, 0.055, 0.025);

  // 5. Endless Mirror Horizon: pure glassy warm harmonic chord bed + whisper-soft breeze
  const fantasyMirrorGain = buildFilteredWindBus(
    ctx,
    sharedPinkBuffer,
    masterGain,
    { filterType: 'lowpass', baseFreq: 360, q: 0.7, freqLfoRate: 0.06, freqLfoDepth: 110, ampBase: 0.28, ampLfoRate: 0.09, ampLfoDepth: 0.10 },
    stopCallbacks
  );
  addOscillatorVoice(ctx, fantasyMirrorGain, 261.63, 'sine', 0.17, stopCallbacks, 0.055, 0.05);
  addOscillatorVoice(ctx, fantasyMirrorGain, 329.63, 'sine', 0.14, stopCallbacks, 0.07, 0.045);
  addOscillatorVoice(ctx, fantasyMirrorGain, 392.0, 'sine', 0.12, stopCallbacks, 0.06, 0.04);
  addOscillatorVoice(ctx, fantasyMirrorGain, 523.25, 'sine', 0.06, stopCallbacks, 0.08, 0.03);

  return {
    ctx,
    masterGain,
    profileGains: {
      'nature-desert': desertGain,
      'nature-ocean': oceanGain,
      'nature-arctic': arcticGain,
      'nature-summit': summitGain,
      'nature-forest': forestGain,
      'nature-spring': springGain,
      'space-blackhole': blackholeGain,
      'space-mars': marsGain,
      'space-saturn': saturnGain,
      'space-magma': magmaGain,
      'space-europa': europaGain,
      'space-nebula': nebulaGain,
      'space-binary': binaryGain,
      'space-diamond': diamondGain,
      'fantasy-cave': fantasyCaveGain,
      'fantasy-cyberpunk': fantasyCyberpunkGain,
      'fantasy-fractal': fantasyFractalGain,
      'fantasy-isles': fantasyIslesGain,
      'fantasy-mirror': fantasyMirrorGain,
    },
    stopAll: () => {
      stopCallbacks.forEach((fn) => {
        try {
          fn();
        } catch {
          // Ignore already stopped nodes
        }
      });
      ctx.close().catch(() => {});
    },
  };
}

export function useAmbientAudio(activeProfile: SoundProfile) {
  const [isMuted, setIsMuted] = useState(false);
  const graphRef = useRef<AudioGraph | null>(null);
  const isMutedRef = useRef(isMuted);
  const activeProfileRef = useRef(activeProfile);
  isMutedRef.current = isMuted;
  activeProfileRef.current = activeProfile;

  const applyMix = useCallback((profile: SoundProfile, muted: boolean) => {
    const graph = graphRef.current;
    if (!graph) return;
    const now = graph.ctx.currentTime;

    graph.masterGain.gain.setTargetAtTime(muted ? 0.0001 : MAX_MASTER_GAIN, now, 0.22);

    ALL_PROFILES.forEach((p) => {
      const target = p === profile ? 1.0 : 0.0001;
      graph.profileGains[p].gain.setTargetAtTime(target, now, 0.45);
    });
  }, []);

  const unlock = useCallback(async () => {
    if (!graphRef.current) {
      graphRef.current = buildAudioGraph();
    }
    const graph = graphRef.current;
    if (!graph) return;

    if (graph.ctx.state === 'suspended') {
      try {
        await graph.ctx.resume();
      } catch {
        // Ignore resume failure
      }
    }
    applyMix(activeProfileRef.current, isMutedRef.current);
  }, [applyMix]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (!next && !graphRef.current) {
        graphRef.current = buildAudioGraph();
      }
      if (graphRef.current && graphRef.current.ctx.state === 'suspended') {
        graphRef.current.ctx.resume().catch(() => {});
      }
      applyMix(activeProfileRef.current, next);
      return next;
    });
  }, [applyMix]);

  useEffect(() => {
    applyMix(activeProfile, isMuted);
  }, [activeProfile, isMuted, applyMix]);

  useEffect(() => {
    return () => {
      if (graphRef.current) {
        graphRef.current.stopAll();
        graphRef.current = null;
      }
    };
  }, []);

  return {
    isMuted,
    toggleMute,
    unlock,
  };
}
