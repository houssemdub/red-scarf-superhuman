import {
  Y_CAVES_START,
  Y_EXOSPHERE,
  Y_SPACE,
  type EvolutionStage,
  type GameSettings,
  type WeatherType,
} from '../types.ts';

export interface AudioFrameInput {
  speed: number;
  altitudeY: number;
  flying?: boolean;
  stage?: EvolutionStage;
  heatVisionActive?: boolean;
  beamCharging?: number; // 0..1
  beamFiring?: boolean;
  cryoActive?: boolean;
  windBreathActive?: boolean;
  auraActive?: boolean;
  weather?: WeatherType;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private unlocked = false;

  private masterGain: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;

  // Shared procedural noise buffer (2 seconds of stereo white noise)
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous layer nodes
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private ambientNoiseFilter: BiquadFilterNode | null = null;
  private ambientNoiseGain: GainNode | null = null;

  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;

  private beamOsc: OscillatorNode | null = null;
  private beamSubOsc: OscillatorNode | null = null;
  private beamFilter: BiquadFilterNode | null = null;
  private beamGain: GainNode | null = null;

  private settings: GameSettings['audio'] = {
    master: 0.7,
    ambient: 0.55,
    sfx: 0.8,
    bassLimiter: true,
  };

  private lastBoomAt = 0;
  private lastExplosionAt = 0;
  private lastCryoAt = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      try {
        const ctx = new AudioCtx();
        this.ctx = ctx;
        this.buildGraph(ctx);
        this.applySettings(this.settings);
      } catch {
        return;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  private buildGraph(ctx: AudioContext): void {
    const masterGain = ctx.createGain();
    const ambientBus = ctx.createGain();
    const sfxBus = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();

    limiter.threshold.value = -10;
    limiter.knee.value = 16;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.14;

    ambientBus.connect(masterGain);
    sfxBus.connect(masterGain);
    masterGain.connect(limiter);
    limiter.connect(ctx.destination);

    this.masterGain = masterGain;
    this.ambientBus = ambientBus;
    this.sfxBus = sfxBus;
    this.limiter = limiter;

    // Generate reusable 2-second procedural noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;

    // 1. Continuous flight wind rush (bandpass-filtered noise)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 260;
    windFilter.Q.value = 1.3;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(sfxBus);
    windSrc.start();
    this.windFilter = windFilter;
    this.windGain = windGain;

    // 2. Continuous ambient nature / rain breeze bed
    const ambSrc = ctx.createBufferSource();
    ambSrc.buffer = buf;
    ambSrc.loop = true;
    const ambFilter = ctx.createBiquadFilter();
    ambFilter.type = 'lowpass';
    ambFilter.frequency.value = 380;
    ambFilter.Q.value = 0.6;
    const ambGain = ctx.createGain();
    ambGain.gain.value = 0.025;
    ambSrc.connect(ambFilter);
    ambFilter.connect(ambGain);
    ambGain.connect(ambientBus);
    ambSrc.start();
    this.ambientNoiseFilter = ambFilter;
    this.ambientNoiseGain = ambGain;

    // 3. Altitude / Biome harmonic drone (cave resonance / cosmic space shimmer)
    const droneOscA = ctx.createOscillator();
    const droneOscB = ctx.createOscillator();
    droneOscA.type = 'sine';
    droneOscB.type = 'triangle';
    droneOscA.frequency.value = 65.41; // C2
    droneOscB.frequency.value = 98.0; // G2
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 220;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.015;
    droneOscA.connect(droneFilter);
    droneOscB.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(ambientBus);
    droneOscA.start();
    droneOscB.start();
    this.droneOscA = droneOscA;
    this.droneOscB = droneOscB;
    this.droneFilter = droneFilter;
    this.droneGain = droneGain;

    // 4. Continuous Heat Vision / Energy Beam / Aura hum
    const beamOsc = ctx.createOscillator();
    const beamSubOsc = ctx.createOscillator();
    beamOsc.type = 'sawtooth';
    beamSubOsc.type = 'sine';
    beamOsc.frequency.value = 140;
    beamSubOsc.frequency.value = 70;
    const beamFilter = ctx.createBiquadFilter();
    beamFilter.type = 'lowpass';
    beamFilter.frequency.value = 700;
    const beamGain = ctx.createGain();
    beamGain.gain.value = 0;
    beamOsc.connect(beamFilter);
    beamSubOsc.connect(beamFilter);
    beamFilter.connect(beamGain);
    beamGain.connect(sfxBus);
    beamOsc.start();
    beamSubOsc.start();
    this.beamOsc = beamOsc;
    this.beamSubOsc = beamSubOsc;
    this.beamFilter = beamFilter;
    this.beamGain = beamGain;
  }

  public applySettings(audio: GameSettings['audio']): void {
    this.settings = { ...audio };
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.ambientBus || !this.sfxBus || !this.limiter) return;

    const now = ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, audio.master)), now, 0.03);
    this.ambientBus.gain.setTargetAtTime(Math.max(0, Math.min(1, audio.ambient)), now, 0.03);
    this.sfxBus.gain.setTargetAtTime(Math.max(0, Math.min(1, audio.sfx)), now, 0.03);

    // Toggle soft vs hard bass-boom limiting without glitching audio graph routing
    if (audio.bassLimiter) {
      this.limiter.threshold.setTargetAtTime(-11, now, 0.04);
      this.limiter.ratio.setTargetAtTime(12, now, 0.04);
    } else {
      this.limiter.threshold.setTargetAtTime(-1, now, 0.04);
      this.limiter.ratio.setTargetAtTime(1.5, now, 0.04);
    }
  }

  public update(input: AudioFrameInput): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Atmosphere density (0 in deep space -> 1 below exosphere)
    const atmo = Math.max(0, Math.min(1, (input.altitudeY - Y_SPACE) / (Y_EXOSPHERE - Y_SPACE)));
    const spaceT = 1 - atmo;
    const caveT = Math.max(0, Math.min(1, (input.altitudeY - Y_CAVES_START) / 360));

    // 1. Flight wind rush
    if (this.windFilter && this.windGain) {
      const speedNorm = Math.max(0, Math.min(1, (input.speed - 25) / 420));
      const gustBoost = input.windBreathActive ? 0.24 : input.cryoActive ? 0.16 : 0;
      const targetGain = (speedNorm * speedNorm * 0.34 + gustBoost) * Math.max(0.05, atmo);
      const targetFreq = input.cryoActive
        ? 1100 + speedNorm * 600
        : input.windBreathActive
          ? 620 + speedNorm * 500
          : 220 + speedNorm * 1150;
      this.windGain.gain.setTargetAtTime(targetGain, now, 0.05);
      this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.06);
    }

    // 2. Ambient noise bed (breeze / weather rain / muffled underground)
    if (this.ambientNoiseFilter && this.ambientNoiseGain) {
      const weatherBoost =
        input.weather === 'storm' ? 0.12 : input.weather === 'rain' ? 0.08 : input.weather === 'snow' ? 0.03 : 0.025;
      const ambLevel = weatherBoost * atmo * (1 - caveT * 0.72);
      const ambFreq =
        input.weather === 'storm' ? 760 : input.weather === 'rain' ? 620 : caveT > 0.3 ? 180 : 340;
      this.ambientNoiseGain.gain.setTargetAtTime(ambLevel, now, 0.15);
      this.ambientNoiseFilter.frequency.setTargetAtTime(ambFreq, now, 0.15);
    }

    // 3. Altitude / Biome harmonic drone
    if (this.droneOscA && this.droneOscB && this.droneFilter && this.droneGain) {
      if (spaceT > 0.25) {
        // Ethereal cosmic fifth shimmer in outer space
        this.droneOscA.frequency.setTargetAtTime(110.0, now, 0.25);
        this.droneOscB.frequency.setTargetAtTime(164.81, now, 0.25);
        this.droneFilter.frequency.setTargetAtTime(360 + spaceT * 280, now, 0.25);
        this.droneGain.gain.setTargetAtTime(0.025 + spaceT * 0.065, now, 0.2);
      } else if (caveT > 0.15) {
        // Deep subterranean cavern resonance
        this.droneOscA.frequency.setTargetAtTime(48.99, now, 0.25);
        this.droneOscB.frequency.setTargetAtTime(73.42, now, 0.25);
        this.droneFilter.frequency.setTargetAtTime(140, now, 0.25);
        this.droneGain.gain.setTargetAtTime(0.025 + caveT * 0.075, now, 0.2);
      } else {
        // Gentle sunlit surface horizon pad
        this.droneOscA.frequency.setTargetAtTime(65.41, now, 0.3);
        this.droneOscB.frequency.setTargetAtTime(98.0, now, 0.3);
        this.droneFilter.frequency.setTargetAtTime(200, now, 0.3);
        this.droneGain.gain.setTargetAtTime(0.014, now, 0.25);
      }
    }

    // 4. Active Heat Vision / Beam charge & fire / Aura hum
    if (this.beamOsc && this.beamSubOsc && this.beamFilter && this.beamGain) {
      const charge = input.beamCharging ?? 0;
      let targetGain = 0;
      let freq = 140;
      let cutoff = 650;

      if (input.beamFiring) {
        targetGain = 0.26;
        freq = 165 + (input.stage ?? 0) * 35;
        cutoff = 1900;
      } else if (input.heatVisionActive) {
        targetGain = 0.18;
        freq = 210 + (input.stage ?? 0) * 28;
        cutoff = 1550;
      } else if (charge > 0.02) {
        targetGain = 0.06 + charge * 0.18;
        freq = 95 + charge * 290;
        cutoff = 500 + charge * 1500;
      } else if (input.auraActive) {
        targetGain = 0.065;
        freq = 86 + (input.stage ?? 0) * 18;
        cutoff = 360;
      }

      this.beamGain.gain.setTargetAtTime(targetGain, now, 0.03);
      this.beamOsc.frequency.setTargetAtTime(freq, now, 0.04);
      this.beamSubOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.04);
      this.beamFilter.frequency.setTargetAtTime(cutoff, now, 0.04);
    }
  }

  public playSonicBoom(intensity = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.noiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - this.lastBoomAt < 0.28) return;
    this.lastBoomAt = now;

    const amp = Math.max(0.25, Math.min(1.2, intensity));

    // Sub-bass double-crack shock pressure drop
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145 * amp, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.36);
    oscGain.gain.setValueAtTime(0.45 * amp, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(oscGain);
    oscGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.44);

    // High-energy sonic crack noise burst
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(2600, now);
    filt.frequency.exponentialRampToValueAtTime(180, now + 0.45);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.38 * amp, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    nSrc.connect(filt);
    filt.connect(nGain);
    nGain.connect(this.sfxBus);
    nSrc.start(now);
    nSrc.stop(now + 0.5);
  }

  public playJumpLaunch(power = 0.6): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.noiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const p = Math.max(0.2, Math.min(1.2, power));

    // Punchy upward air-whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.value = 1.4;
    filt.frequency.setValueAtTime(220, now);
    filt.frequency.exponentialRampToValueAtTime(1250 * p, now + 0.18);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.26 * p, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.26);

    // Ground thump kick
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    oGain.gain.setValueAtTime(0.28 * p, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(oGain);
    oGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playLandingImpact(intensity = 0.7): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.noiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const amp = Math.max(0.15, Math.min(1.3, intensity));

    // Heavy low impact thud
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95 + amp * 35, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.26);
    oGain.gain.setValueAtTime(0.42 * amp, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(oGain);
    oGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.32);

    // Gravel / rubble crunch noise
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(900 + amp * 700, now);
    filt.frequency.exponentialRampToValueAtTime(140, now + 0.22);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.25 * amp, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(filt);
    filt.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.28);
  }

  public playShockwave(power = 0.8): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.noiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const amp = Math.max(0.25, Math.min(1.25, power));

    // Thunderclap transient + deep resonant ring
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1600, now);
    hp.frequency.exponentialRampToValueAtTime(180, now + 0.38);
    hp.Q.value = 0.8;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.42 * amp, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(hp);
    hp.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.45);

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.48);
    oGain.gain.setValueAtTime(0.5 * amp, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    osc.connect(oGain);
    oGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.54);
  }

  public playBlink(): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.noiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Instant vacuum implosion snap
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.08);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.11);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = 1800;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    src.connect(filt);
    filt.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.09);
  }

  public playTransform(stage: EvolutionStage): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const baseFreqs: Record<EvolutionStage, number[]> = {
      0: [196, 146.8],
      1: [220, 329.6, 440],
      2: [246.9, 369.9, 493.9, 739.9],
      3: [146.8, 220, 329.6, 587.3],
      4: [196.0, 293.7, 440.0, 659.3],
      5: [130.8, 196.0, 311.1, 466.2],
      6: [261.6, 392.0, 523.2, 784.0, 1046.5],
      7: [293.7, 440.0, 659.3, 880.0, 1318.5],
      8: [246.9, 369.9, 554.4, 830.6, 1108.7],
      9: [164.8, 246.9, 392.0, 622.3, 987.8],
      10: [329.6, 493.9, 740.0, 1174.7, 1568.0],
    };
    const notes = baseFreqs[stage];
    const dur = stage === 0 ? 0.35 : 0.72 + Math.min(stage, 10) * 0.08;

    for (let i = 0; i < notes.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = (stage === 3 || stage === 5 || stage === 9) && i === 0 ? 'sawtooth' : 'triangle';
      const f = notes[i];
      osc.frequency.setValueAtTime(stage === 0 ? f * 1.15 : f * 0.72, now);
      osc.frequency.exponentialRampToValueAtTime(f, now + 0.22);

      const amp = 0.14 / Math.sqrt(notes.length);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(gain);
      gain.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    if (stage > 0) {
      this.playShockwave(0.45 + stage * 0.2);
    }
  }

  public playCryoBurst(): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.noiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - this.lastCryoAt < 0.14) return;
    this.lastCryoAt = now;

    // Crystalline high-frequency frost crackle
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2100 + Math.random() * 900, now);
    osc.frequency.exponentialRampToValueAtTime(3400, now + 0.14);
    oGain.gain.setValueAtTime(0.11, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(oGain);
    oGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.18);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3200;
    bp.Q.value = 2.0;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.16, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.22);
  }

  public playExplosion(intensity = 0.8): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.noiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - this.lastExplosionAt < 0.08) return;
    this.lastExplosionAt = now;

    const amp = Math.max(0.2, Math.min(1.25, intensity));

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400 * amp, now);
    lp.frequency.exponentialRampToValueAtTime(95, now + 0.55);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.4 * amp, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    src.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.6);

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.45);
    oGain.gain.setValueAtTime(0.45 * amp, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(oGain);
    oGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
