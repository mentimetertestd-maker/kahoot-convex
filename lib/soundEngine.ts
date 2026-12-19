'use client';

type BgmType = 'lobby' | 'quiz' | null;
type SfxType =
  | 'playerJoin'
  | 'countdownBeep'
  | 'optionClick'
  | 'correctFanfare'
  | 'wrongBuzzer'
  | 'drumroll'
  | 'podiumFanfare';

export interface SoundState {
  muted: boolean;
  suspended: boolean;
  volume: number;
  currentBgm: BgmType;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private volume = 0.75;
  private currentBgm: BgmType = null;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private fastMode = false;
  private customAudio: HTMLAudioElement | null = null;
  private stateListeners = new Set<(state: SoundState) => void>();

  private notifyState(): void {
    const state = this.getState();
    this.stateListeners.forEach((cb) => cb(state));
  }

  public getState(): SoundState {
    return {
      muted: this.muted,
      suspended: this.isSuspended(),
      volume: this.volume,
      currentBgm: this.currentBgm,
    };
  }

  public subscribe(cb: (state: SoundState) => void): () => void {
    this.stateListeners.add(cb);
    cb(this.getState());
    return () => this.stateListeners.delete(cb);
  }

  public isSuspended(): boolean {
    if (!this.ctx) return true;
    return this.ctx.state !== 'running';
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.ctx.onstatechange = () => this.notifyState();
    }
    return this.ctx;
  }

  /**
   * Must be called inside a user gesture (click/tap/keydown) to unlock Web Audio.
   */
  public async resume(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
    }
    if (this.customAudio && this.customAudio.paused && !this.muted) {
      this.customAudio.play().catch(() => {});
    }
    this.notifyState();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    if (this.customAudio) {
      this.customAudio.muted = muted;
    }
    this.notifyState();
  }

  public toggleBgm(activeBgm: Exclude<BgmType, null>, fast = false): void {
    const wasMuted = this.muted;
    const wasSuspended = this.isSuspended();
    if (wasMuted || wasSuspended) {
      this.setMuted(false);
      void this.resume().then(() => {
        if (!this.bgmTimer || this.currentBgm !== activeBgm || this.fastMode !== fast) {
          this.currentBgm = null;
          this.startBgm(activeBgm, fast);
        }
        this.notifyState();
      });
    } else {
      this.setMuted(true);
    }
  }

  public startLobbyBgm(): void {
    this.startBgm('lobby', false);
  }

  public startQuizBgm(fast = false): void {
    this.startBgm('quiz', fast);
  }

  /**
   * Call inside any user gesture (click / pointerdown / keydown / "게임 시작")
   * to guarantee AudioContext unlocks and the BGM matching current status plays immediately.
   */
  public unlockAndSync(status: string | null | undefined, fast = false): void {
    const targetBgm: BgmType =
      status === 'lobby' || status === 'waiting'
        ? 'lobby'
        : status === 'question'
        ? 'quiz'
        : null;

    void this.resume().then(() => {
      if (targetBgm) {
        if (this.currentBgm !== targetBgm || this.fastMode !== fast || !this.bgmTimer) {
          this.currentBgm = null;
          this.startBgm(targetBgm, fast);
        }
      }
      this.notifyState();
    });
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
    if (this.customAudio) {
      this.customAudio.volume = this.volume;
    }
    this.notifyState();
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.28,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playChord(freqs: number[], duration: number, gainVal = 0.11): void {
    freqs.forEach((f) => this.playTone(f, duration, 'triangle', gainVal));
  }

  private playDrum(kind: 'kick' | 'hihat' | 'snare'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (kind === 'kick') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(155, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (kind === 'snare') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.11);
    } else {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1200, now);
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  }

  public startBgm(type: Exclude<BgmType, null>, fast = false): void {
    if (this.currentBgm === type && this.fastMode === fast) return;
    this.stopBgm();
    this.currentBgm = type;
    this.fastMode = fast;
    this.step = 0;

    // Optional override only when NEXT_PUBLIC_CUSTOM_AUDIO=true and file exists
    if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_CUSTOM_AUDIO === 'true') {
      const audio = new Audio(`/audio/${type}.mp3`);
      audio.loop = true;
      audio.volume = this.volume;
      audio.muted = this.muted;
      audio
        .play()
        .then(() => {
          this.customAudio = audio;
          this.notifyState();
        })
        .catch(() => {
          this.startSequencer(type, fast);
        });
      return;
    }

    this.startSequencer(type, fast);
  }

  private startSequencer(type: Exclude<BgmType, null>, fast: boolean): void {
    if (this.bgmTimer) clearInterval(this.bgmTimer);
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          this.notifyState();
        })
        .catch(() => {});
    }
    this.notifyState();

    // Lobby: 4-bar upbeat C - G - Am - F progression (32 eighth-note steps)
    const intervalMs = type === 'lobby' ? 210 : fast ? 185 : 230;
    const lobbyChords: Record<number, number[]> = {
      0: [261.63, 329.63, 392.0], // C
      8: [196.0, 246.94, 293.66], // G
      16: [220.0, 261.63, 329.63], // Am
      24: [174.61, 220.0, 261.63], // F
    };
    const lobbyBass = [
      130.81, 0, 130.81, 164.81, 196.0, 0, 164.81, 130.81,
      98.0, 0, 98.0, 123.47, 146.83, 0, 123.47, 98.0,
      110.0, 0, 110.0, 130.81, 164.81, 0, 130.81, 110.0,
      87.31, 0, 87.31, 110.0, 130.81, 0, 110.0, 87.31,
    ];
    const lobbyLead = [
      523.25, 0, 659.25, 587.33, 523.25, 0, 783.99, 0,
      587.33, 0, 783.99, 659.25, 587.33, 0, 493.88, 0,
      440.0, 0, 523.25, 659.25, 587.33, 523.25, 440.0, 0,
      349.23, 440.0, 523.25, 0, 659.25, 587.33, 523.25, 0,
    ];

    const quizBass = [110.0, 0, 110.0, 0, 130.81, 0, 146.83, 0];
    const quizArp = [440.0, 523.25, 659.25, 523.25, 440.0, 587.33, 659.25, 783.99];

    this.bgmTimer = setInterval(() => {
      if (this.muted || this.currentBgm !== type) return;
      if (!this.ctx || this.ctx.state !== 'running') return;

      if (type === 'lobby') {
        const idx = this.step % 32;
        if (idx % 8 === 0 && lobbyChords[idx]) {
          this.playChord(lobbyChords[idx], 0.9, 0.11);
        }
        if (idx % 4 === 0) this.playDrum('kick');
        else if (idx % 4 === 2) this.playDrum('snare');
        else this.playDrum('hihat');

        const bass = lobbyBass[idx];
        if (bass > 0) this.playTone(bass, 0.18, 'triangle', 0.28);

        const lead = lobbyLead[idx];
        if (lead > 0) this.playTone(lead, 0.16, 'sine', 0.2);
      } else {
        const idx = this.step % 8;
        if (idx % 2 === 0) this.playDrum('kick');
        else this.playDrum('hihat');

        const tickFreq = idx % 2 === 0 ? 880 : 660;
        this.playTone(tickFreq, 0.06, 'triangle', 0.15);

        const bass = quizBass[idx];
        if (bass > 0) this.playTone(bass, 0.16, 'sawtooth', 0.14);

        this.playTone(quizArp[idx], 0.12, 'sine', 0.14);
      }

      this.step += 1;
    }, intervalMs);
  }

  public stopBgm(): void {
    this.currentBgm = null;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio = null;
    }
    this.notifyState();
  }

  private playClapBurst(delay: number, gainVal = 0.08, freq = 1400): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime + delay;
    const dur = 0.055;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(1.4, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    source.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    source.start(now);
    source.stop(now + dur + 0.01);
  }

  private playSynthesizedCheer(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const duration = 1.6;

    // 1. Pink noise buffer for warm crowd "우와~~!" swell
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }

    // Soften high frequencies so it never sounds harsh
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(2200, now);
    lowpass.connect(this.masterGain);

    // 3 formant bandpass sweeps ("우와~~!")
    const formants = [
      { start: 460, peak: 620, end: 480, q: 2.2, gain: 0.45 },
      { start: 780, peak: 1080, end: 760, q: 2.8, gain: 0.32 },
      { start: 1050, peak: 1280, end: 980, q: 3.0, gain: 0.22 },
    ];

    formants.forEach((f) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f.start, now);
      bp.frequency.exponentialRampToValueAtTime(f.peak, now + 0.45);
      bp.frequency.exponentialRampToValueAtTime(f.end, now + duration);
      bp.Q.setValueAtTime(f.q, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(f.gain, now + 0.28);
      g.gain.setValueAtTime(f.gain * 0.9, now + 0.75);
      g.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(bp);
      bp.connect(g);
      g.connect(lowpass);
      src.start(now);
      src.stop(now + duration + 0.05);
    });

    // 2. Randomized cheerful clapping bursts
    for (let i = 0; i < 16; i++) {
      const delay = 0.05 + i * 0.075 + Math.random() * 0.04;
      const freq = 1100 + Math.random() * 700;
      const gain = 0.06 + Math.random() * 0.05;
      this.playClapBurst(delay, gain, freq);
    }

    // 3. Bright major chord arpeggio chime / synth bell
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      this.playTone(freq, 0.35, 'triangle', 0.16, idx * 0.08);
      this.playTone(freq * 2, 0.22, 'sine', 0.05, idx * 0.08);
    });
  }

  public playRevealCheer(): void {
    if (this.muted) return;
    if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_CUSTOM_AUDIO === 'true') {
      const audio = new Audio('/audio/cheer.mp3');
      audio.volume = this.volume;
      audio.play().catch(() => {
        this.playSynthesizedCheer();
      });
      return;
    }
    this.playSynthesizedCheer();
  }

  public playSfx(sfx: SfxType): void {
    if (this.muted) return;
    switch (sfx) {
      case 'playerJoin':
        this.playTone(523.25, 0.09, 'sine', 0.22, 0);
        this.playTone(659.25, 0.12, 'sine', 0.22, 0.07);
        break;
      case 'countdownBeep':
        this.playTone(880, 0.12, 'sine', 0.26, 0);
        break;
      case 'optionClick':
        this.playTone(440, 0.06, 'triangle', 0.22, 0);
        break;
      case 'correctFanfare':
        this.playTone(523.25, 0.12, 'triangle', 0.25, 0);
        this.playTone(659.25, 0.12, 'triangle', 0.25, 0.1);
        this.playTone(783.99, 0.25, 'triangle', 0.28, 0.2);
        this.playClapBurst(0.18, 0.07, 1300);
        this.playClapBurst(0.28, 0.08, 1500);
        this.playClapBurst(0.38, 0.06, 1250);
        break;
      case 'wrongBuzzer':
        this.playTone(185, 0.18, 'sawtooth', 0.18, 0);
        this.playTone(155, 0.28, 'sawtooth', 0.18, 0.15);
        break;
      case 'drumroll':
        for (let i = 0; i < 12; i++) {
          this.playTone(130 + i * 8, 0.06, 'triangle', 0.14 + i * 0.01, i * 0.075);
        }
        break;
      case 'podiumFanfare':
        this.playTone(523.25, 0.14, 'triangle', 0.26, 0);
        this.playTone(659.25, 0.14, 'triangle', 0.26, 0.12);
        this.playTone(783.99, 0.14, 'triangle', 0.26, 0.24);
        this.playTone(1046.5, 0.45, 'triangle', 0.3, 0.36);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
