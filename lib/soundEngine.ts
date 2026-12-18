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
    this.resume();
    if (this.muted) {
      this.setMuted(false);
      this.startBgm(activeBgm, fast);
    } else if (this.isSuspended()) {
      this.startBgm(activeBgm, fast);
    } else {
      this.setMuted(true);
    }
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
    this.ensureContext();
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
