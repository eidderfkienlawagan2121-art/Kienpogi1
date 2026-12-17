/** All sound is synthesised with the Web Audio API, so no audio files are needed. */
import type { WeaponConfig } from '../weapons/config';

export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  volume = 0.7;
  hitVolume = 0.8;

  /** Must be called from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx!.createGain();
      const comp = this.ctx!.createDynamicsCompressor();
      this.master.connect(comp); comp.connect(this.ctx!.destination);
      this.noise = this.ctx!.createBuffer(1, this.ctx!.sampleRate, this.ctx!.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    void this.ctx!.resume();
  }
  private env(gain: number, dur: number, delay: number) {
    const c = this.ctx!, g = c.createGain(), t = c.currentTime + delay;
    this.master.gain.value = this.volume;
    g.gain.setValueAtTime(Math.max(gain, 0.0001), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.master);
    return { g, t };
  }
  private tone(freq: number, end: number, dur: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
    if (!this.ctx) return;
    const { g, t } = this.env(gain, dur, delay), o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(end, 20), t + dur);
    o.connect(g); o.start(t); o.stop(t + dur);
    o.onended = () => g.disconnect();
  }
  private burst(cutoff: number, dur: number, gain: number, type: BiquadFilterType = 'lowpass', delay = 0) {
    if (!this.ctx) return;
    const { g, t } = this.env(gain, dur, delay), s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    s.buffer = this.noise; f.type = type; f.frequency.value = cutoff;
    s.connect(f); f.connect(g); s.start(t, Math.random() * 0.5, dur);
    s.onended = () => g.disconnect();
  }
  shot(cfg: WeaponConfig) {
    const s = cfg.sound;
    this.burst(6500, s.decay, s.gain);
    this.burst(2500, 0.03, s.gain, 'highpass');
    this.tone(s.pitch, 40, s.body, s.gain);
    this.burst(900, s.decay * 3, s.gain * 0.12, 'lowpass', 0.07); // room tail
  }
  reload(cfg: WeaponConfig, stage: number) {
    const k = cfg.reloadSound;
    if (stage === 0) { this.burst(2600 * k, 0.05, 0.35, 'bandpass'); this.tone(420 * k, 180, 0.07, 0.12, 'square'); }
    else if (stage === 1) { this.burst(1500 * k, 0.09, 0.5, 'bandpass'); this.tone(200 * k, 90, 0.1, 0.25, 'triangle'); }
    else { this.burst(3400 * k, 0.05, 0.4, 'bandpass'); this.burst(2200 * k, 0.07, 0.4, 'bandpass', 0.09); }
  }
  dryFire() { this.tone(900, 500, 0.03, 0.15, 'square'); }
  equip() { this.burst(1800, 0.1, 0.18, 'bandpass'); this.burst(3000, 0.04, 0.2, 'bandpass', 0.18); }
  inspect() { [0, 0.55, 1.6, 2.3].forEach((d, i) => this.burst(1400 + i * 500, 0.07, 0.14, 'bandpass', d)); }
  hit() { this.tone(1250, 900, 0.07, 0.22 * this.hitVolume, 'triangle'); }
  kill() { this.tone(880, 1760, 0.1, 0.28 * this.hitVolume); this.burst(5000, 0.12, 0.18 * this.hitVolume, 'highpass'); }
  step(intensity: number) { this.burst(420, 0.08, 0.2 * intensity); }
  land(intensity: number) { this.burst(300, 0.16, 0.45 * intensity); }
  slide() { this.burst(1100, 0.55, 0.16, 'bandpass'); }
  beep(high = false) { this.tone(high ? 1200 : 640, high ? 1200 : 640, 0.14, 0.25); }
  dispose() { void this.ctx?.close(); this.ctx = null; }
}
