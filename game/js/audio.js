// audio.js — procedural WebAudio: engine, wind, ring chime, stall alarm
export class DuskAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.alarmTimer = 0;
  }

  startOnFirstGesture() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);

    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 52;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();

    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer; windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    windSource.connect(windFilter).connect(this.windGain).connect(this.master);
    windSource.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    return this.muted;
  }

  updateEngine(throttle, speed, stalled, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(48 + throttle * 118 + speed * 0.35, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.015 + throttle * 0.075, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.14, speed * 0.0016), t, 0.15);
    if (stalled) {
      this.alarmTimer -= dt;
      if (this.alarmTimer <= 0) { this.beep(880, 0.14, 0.08); this.alarmTimer = 0.55; }
    }
  }

  beep(freq, seconds, volume) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(); osc.stop(this.ctx.currentTime + seconds);
  }

  ringChime(combo) {
    const base = 660 * Math.pow(1.059, Math.min(combo, 8));
    this.beep(base, 0.35, 0.11);
    setTimeout(() => this.beep(base * 1.5, 0.45, 0.09), 90);
  }

  lanternChime() { this.beep(1180, 0.5, 0.08); setTimeout(() => this.beep(1560, 0.6, 0.06), 120); }
  thud() { this.beep(72, 0.4, 0.22); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.beep(f, 0.6, 0.1), i * 160)); }
}
