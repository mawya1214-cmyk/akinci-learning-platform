// Procedural Web Audio API alerts for Ground Control Station (zero external audio files)

class FlightAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastWarningAt = 0;
  private lastCautionAt = 0;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(freq: number, durationSec: number, type: OscillatorType, gainVal: number, delaySec = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playAutopilotDisengage() {
    this.playTone(720, 0.09, 'triangle', 0.14, 0);
    this.playTone(480, 0.14, 'triangle', 0.12, 0.1);
  }

  public playRedWarning() {
    const now = performance.now();
    if (now - this.lastWarningAt < 1800) return;
    this.lastWarningAt = now;
    this.playTone(880, 0.14, 'sawtooth', 0.09, 0);
    this.playTone(660, 0.14, 'sawtooth', 0.09, 0.17);
  }

  public playYellowCaution() {
    const now = performance.now();
    if (now - this.lastCautionAt < 3000) return;
    this.lastCautionAt = now;
    this.playTone(580, 0.12, 'sine', 0.1, 0);
  }

  public playScenarioSuccess() {
    this.playTone(523.25, 0.12, 'sine', 0.12, 0);
    this.playTone(659.25, 0.12, 'sine', 0.12, 0.12);
    this.playTone(783.99, 0.24, 'sine', 0.14, 0.24);
  }
}

export const flightAudio = new FlightAudioEngine();
