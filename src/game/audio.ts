export class DesiAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private hornCooldown = 0;
  private noiseBuffer: AudioBuffer | null = null;
  private driveCurve: Float32Array<ArrayBuffer> | null = null;
  private masterOut: AudioNode | null = null;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    const now = this.ctx.currentTime;

    // Master dynamics compressor prevents digital clipping during heavy gunfights & explosions
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-14, now);
    comp.knee.setValueAtTime(16, now);
    comp.ratio.setValueAtTime(4.5, now);
    comp.attack.setValueAtTime(0.002, now);
    comp.release.setValueAtTime(0.14, now);
    comp.connect(this.ctx.destination);
    this.masterOut = comp;

    // Pre-allocate 1.5s pink-weighted white noise buffer (zero GC during rapid gunfire)
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * 1.5);
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const ch = this.noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.045;
      b1 = 0.985 * b1 + white * 0.075;
      b2 = 0.95 * b2 + white * 0.14;
      ch[i] = Math.max(-1, Math.min(1, white * 0.62 + (b0 + b1 + b2) * 0.38));
    }

    // Pre-compute soft-saturation waveshaper curve for punchy analog transient crack
    const curveLen = 256;
    const curve = new Float32Array(new ArrayBuffer(curveLen * 4));
    for (let i = 0; i < curveLen; i++) {
      const x = (i * 2) / curveLen - 1;
      curve[i] = Math.tanh(x * 3.2);
    }
    this.driveCurve = curve;

    // Continuous engine oscillator (volume modulated by vehicle state)
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.setValueAtTime(55, now);

    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.setValueAtTime(260, now);

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0, now);

    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterOut);
    this.engineOsc.start();

    // Police siren oscillator
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.setValueAtTime(620, now);

    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.setValueAtTime(0, now);

    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.masterOut);
    this.sirenOsc.start();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.ctx) {
      const now = this.ctx.currentTime;
      this.engineGain?.gain.setTargetAtTime(0, now, 0.05);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateContinuous(
    dt: number,
    inVehicle: boolean,
    speedRatio: number,
    isAuto: boolean,
    wantedStars: number,
    playing: boolean,
  ): void {
    this.hornCooldown = Math.max(0, this.hornCooldown - dt);
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.sirenOsc || !this.sirenGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.muted || !playing) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      this.sirenGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    if (inVehicle) {
      const baseFreq = isAuto ? 62 : 44;
      const pitchSpan = isAuto ? 105 : 78;
      this.engineOsc.frequency.setTargetAtTime(
        baseFreq + Math.min(1, speedRatio) * pitchSpan,
        now,
        0.08,
      );
      this.engineGain.gain.setTargetAtTime(
        0.032 + Math.min(1, speedRatio) * 0.04,
        now,
        0.08,
      );
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
    }

    if (wantedStars > 0) {
      const wail = Math.sin(now * 6.5) > 0 ? 780 : 540;
      this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.04);
      this.sirenGain.gain.setTargetAtTime(0.024, now, 0.08);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  public playHorn(): void {
    if (this.muted || !this.ctx || this.hornCooldown > 0) return;
    this.hornCooldown = 0.38;
    const now = this.ctx.currentTime;

    // Classic Indian double-beep + long horn
    const playTone = (start: number, dur: number, f1: number, f2: number) => {
      if (!this.ctx) return;
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o1.type = 'sawtooth';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(f1, start);
      o2.frequency.setValueAtTime(f2, start);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, start);

      g.gain.setValueAtTime(0.001, start);
      g.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
      g.gain.setValueAtTime(0.085, start + dur - 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);

      o1.connect(filter);
      o2.connect(filter);
      filter.connect(g);
      g.connect(this.ctx.destination);
      o1.start(start);
      o2.start(start);
      o1.stop(start + dur);
      o2.stop(start + dur);
    };

    playTone(now, 0.09, 415, 523);
    playTone(now + 0.12, 0.22, 415, 523);
  }

  public playChime(positive = true): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = positive ? [523.25, 659.25, 783.99, 1046.5] : [392, 311.13];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.08, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public playBoost(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.28);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playImpact(strength: number): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this.masterOut ?? this.ctx.destination;
    const vol = Math.min(0.24, 0.07 + strength * 0.12);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.19);

    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const nFilter = this.ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.setValueAtTime(920, now);
      nFilter.frequency.exponentialRampToValueAtTime(240, now + 0.12);
      nFilter.Q.value = 1.1;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(vol * 0.9, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      nSrc.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(dest);
      nSrc.start(now, Math.random() * 0.4, 0.14);
    }
  }

  public playFlightTakeoff(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this.masterOut ?? this.ctx.destination;
    // Two-tone cabin chime + smooth turbine spool-up sweep
    const notes = [587.33, 880.0];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.14;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.46);
    });

    const jetOsc = this.ctx.createOscillator();
    const jetFilter = this.ctx.createBiquadFilter();
    const jetGain = this.ctx.createGain();
    jetOsc.type = 'sawtooth';
    jetOsc.frequency.setValueAtTime(75, now + 0.08);
    jetOsc.frequency.exponentialRampToValueAtTime(220, now + 0.75);
    jetFilter.type = 'lowpass';
    jetFilter.frequency.setValueAtTime(320, now + 0.08);
    jetFilter.frequency.exponentialRampToValueAtTime(1100, now + 0.75);
    jetGain.gain.setValueAtTime(0.001, now + 0.08);
    jetGain.gain.exponentialRampToValueAtTime(0.065, now + 0.35);
    jetGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    jetOsc.connect(jetFilter);
    jetFilter.connect(jetGain);
    jetGain.connect(dest);
    jetOsc.start(now + 0.08);
    jetOsc.stop(now + 0.82);
  }

  public playMeleeSwing(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this.masterOut ?? this.ctx.destination;

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(640, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.13);
      filter.Q.value = 1.6;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(now, Math.random() * 0.4, 0.15);
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playGunshot(kind: 'pistol' | 'rifle'): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this.masterOut ?? this.ctx.destination;
    const isRifle = kind === 'rifle';
    const jitter = 0.94 + Math.random() * 0.12;

    // 1. Supersonic muzzle crack & powder blast (filtered noise -> soft saturation)
    if (this.noiseBuffer) {
      const blastSrc = this.ctx.createBufferSource();
      blastSrc.buffer = this.noiseBuffer;
      const blastFilter = this.ctx.createBiquadFilter();
      blastFilter.type = 'bandpass';
      blastFilter.frequency.setValueAtTime((isRifle ? 1980 : 1380) * jitter, now);
      blastFilter.frequency.exponentialRampToValueAtTime(isRifle ? 620 : 440, now + (isRifle ? 0.07 : 0.09));
      blastFilter.Q.value = isRifle ? 0.78 : 0.92;

      const blastGain = this.ctx.createGain();
      blastGain.gain.setValueAtTime(0.001, now);
      blastGain.gain.linearRampToValueAtTime(isRifle ? 0.36 : 0.4, now + 0.002);
      blastGain.gain.exponentialRampToValueAtTime(0.001, now + (isRifle ? 0.075 : 0.095));

      blastSrc.connect(blastFilter);
      if (this.driveCurve) {
        const shaper = this.ctx.createWaveShaper();
        shaper.curve = this.driveCurve;
        blastFilter.connect(shaper);
        shaper.connect(blastGain);
      } else {
        blastFilter.connect(blastGain);
      }
      blastGain.connect(dest);
      blastSrc.start(now, Math.random() * 0.5, 0.12);

      // 2. Crisp mechanical slide / bolt snap transient
      const boltSrc = this.ctx.createBufferSource();
      boltSrc.buffer = this.noiseBuffer;
      const boltFilter = this.ctx.createBiquadFilter();
      boltFilter.type = 'highpass';
      boltFilter.frequency.setValueAtTime(isRifle ? 3400 : 2800, now);
      const boltGain = this.ctx.createGain();
      boltGain.gain.setValueAtTime(isRifle ? 0.18 : 0.14, now);
      boltGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      boltSrc.connect(boltFilter);
      boltFilter.connect(boltGain);
      boltGain.connect(dest);
      boltSrc.start(now, Math.random() * 0.5, 0.04);

      // 3. Urban street canyon echo tail
      const tailSrc = this.ctx.createBufferSource();
      tailSrc.buffer = this.noiseBuffer;
      const tailFilter = this.ctx.createBiquadFilter();
      tailFilter.type = 'lowpass';
      tailFilter.frequency.setValueAtTime(isRifle ? 980 : 760, now + 0.015);
      tailFilter.frequency.exponentialRampToValueAtTime(165, now + (isRifle ? 0.34 : 0.28));
      const tailGain = this.ctx.createGain();
      tailGain.gain.setValueAtTime(0.001, now + 0.012);
      tailGain.gain.linearRampToValueAtTime(isRifle ? 0.11 : 0.1, now + 0.025);
      tailGain.gain.exponentialRampToValueAtTime(0.001, now + (isRifle ? 0.35 : 0.29));
      tailSrc.connect(tailFilter);
      tailFilter.connect(tailGain);
      tailGain.connect(dest);
      tailSrc.start(now + 0.012, Math.random() * 0.4, 0.38);
    }

    // 4. Low-end chamber punch & metallic hammer ping
    const punchOsc = this.ctx.createOscillator();
    const punchGain = this.ctx.createGain();
    punchOsc.type = 'triangle';
    punchOsc.frequency.setValueAtTime((isRifle ? 215 : 175) * jitter, now);
    punchOsc.frequency.exponentialRampToValueAtTime(42, now + 0.055);
    punchGain.gain.setValueAtTime(isRifle ? 0.28 : 0.32, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    punchOsc.connect(punchGain);
    punchGain.connect(dest);
    punchOsc.start(now);
    punchOsc.stop(now + 0.07);

    const pingOsc = this.ctx.createOscillator();
    const pingGain = this.ctx.createGain();
    pingOsc.type = 'sine';
    pingOsc.frequency.setValueAtTime((isRifle ? 2850 : 2300) * jitter, now);
    pingOsc.frequency.exponentialRampToValueAtTime(980, now + 0.02);
    pingGain.gain.setValueAtTime(0.075, now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    pingOsc.connect(pingGain);
    pingGain.connect(dest);
    pingOsc.start(now);
    pingOsc.stop(now + 0.025);
  }

  public playRocketLaunch(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this.masterOut ?? this.ctx.destination;

    // 1. Tube ignition thump
    const thumpOsc = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thumpOsc.type = 'triangle';
    thumpOsc.frequency.setValueAtTime(155, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    thumpGain.gain.setValueAtTime(0.28, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    thumpOsc.connect(thumpGain);
    thumpGain.connect(dest);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.14);

    // 2. Pressurized rocket propellant roar & whoosh
    if (this.noiseBuffer) {
      const whooshSrc = this.ctx.createBufferSource();
      whooshSrc.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(1250, now + 0.14);
      filter.frequency.exponentialRampToValueAtTime(340, now + 0.54);
      filter.Q.value = 1.25;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

      whooshSrc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      whooshSrc.start(now, Math.random() * 0.3, 0.58);
    }
  }

  public playExplosion(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this.masterOut ?? this.ctx.destination;

    // 1. Sub-bass chest shockwave
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(98, now);
    subOsc.frequency.exponentialRampToValueAtTime(19, now + 0.72);
    subGain.gain.setValueAtTime(0.45, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    subOsc.connect(subGain);
    subGain.connect(dest);
    subOsc.start(now);
    subOsc.stop(now + 0.8);

    // 2. Detonation crack + heavy fireball rumble
    if (this.noiseBuffer) {
      const boomSrc = this.ctx.createBufferSource();
      boomSrc.buffer = this.noiseBuffer;
      const boomFilter = this.ctx.createBiquadFilter();
      boomFilter.type = 'lowpass';
      boomFilter.frequency.setValueAtTime(2800, now);
      boomFilter.frequency.exponentialRampToValueAtTime(115, now + 0.92);

      const boomGain = this.ctx.createGain();
      boomGain.gain.setValueAtTime(0.001, now);
      boomGain.gain.linearRampToValueAtTime(0.46, now + 0.005);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.96);

      boomSrc.connect(boomFilter);
      if (this.driveCurve) {
        const shaper = this.ctx.createWaveShaper();
        shaper.curve = this.driveCurve;
        boomFilter.connect(shaper);
        shaper.connect(boomGain);
      } else {
        boomFilter.connect(boomGain);
      }
      boomGain.connect(dest);
      boomSrc.start(now, Math.random() * 0.2, 1.0);

      // 3. High-frequency shrapnel / debris scatter
      const debrisSrc = this.ctx.createBufferSource();
      debrisSrc.buffer = this.noiseBuffer;
      const debrisFilter = this.ctx.createBiquadFilter();
      debrisFilter.type = 'bandpass';
      debrisFilter.frequency.setValueAtTime(1750, now + 0.02);
      debrisFilter.frequency.exponentialRampToValueAtTime(420, now + 0.55);
      debrisFilter.Q.value = 1.8;
      const debrisGain = this.ctx.createGain();
      debrisGain.gain.setValueAtTime(0.22, now + 0.02);
      debrisGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      debrisSrc.connect(debrisFilter);
      debrisFilter.connect(debrisGain);
      debrisGain.connect(dest);
      debrisSrc.start(now + 0.02, Math.random() * 0.3, 0.6);
    }
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.sirenOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
    this.ctx = null;
  }
}
