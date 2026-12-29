type AmbientType = 'none' | 'rain' | 'campfire' | 'brown';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private ambientStopper: (() => void) | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'triangle', gainPeak = 0.08, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTap(enabled: boolean) {
    if (!enabled) return;
    this.tone(520, 0.045, 'sine', 0.03);
  }

  playComplete(enabled: boolean, crit = false) {
    if (!enabled) return;
    this.tone(587.33, 0.11, 'triangle', 0.07, 0);
    this.tone(880, 0.16, 'triangle', 0.08, 0.07);
    if (crit) {
      this.tone(1174.66, 0.22, 'sine', 0.09, 0.14);
    }
  }

  playCoin(enabled: boolean) {
    if (!enabled) return;
    this.tone(987.77, 0.07, 'sine', 0.06, 0);
    this.tone(1318.51, 0.16, 'sine', 0.07, 0.06);
  }

  playLevelUp(enabled: boolean) {
    if (!enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.24, 'triangle', 0.09, i * 0.09));
  }

  playPet(enabled: boolean) {
    if (!enabled) return;
    this.tone(660, 0.08, 'sine', 0.045, 0);
    this.tone(820, 0.1, 'sine', 0.045, 0.06);
  }

  startAmbient(kind: AmbientType, enabled: boolean) {
    this.stopAmbient();
    if (!enabled || kind === 'none') return;
    const ctx = this.getContext();
    if (!ctx) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      if (kind === 'brown' || kind === 'campfire') {
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.8;
      } else {
        data[i] = white * 0.6;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = kind === 'rain' ? 'bandpass' : 'lowpass';
    filter.frequency.value = kind === 'rain' ? 1100 : kind === 'campfire' ? 320 : 220;

    const gain = ctx.createGain();
    gain.gain.value = kind === 'rain' ? 0.045 : 0.06;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.ambientStopper = () => {
      try {
        src.stop();
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
  }

  stopAmbient() {
    if (this.ambientStopper) {
      this.ambientStopper();
      this.ambientStopper = null;
    }
  }
}

export const sound = new SoundEngine();
