// Where a siren is heard from, relative to the way the driver is facing.
export function sirenFrom(siren, p) {
  const x = siren.x - p.x,
    z = siren.z - p.z,
    d = Math.hypot(x, z);
  return { d, side: d > 1 ? (x * Math.cos(p.h) + z * Math.sin(p.h)) / d : 0 };
}
// Synthesized locally. Audio is off until the player enables it.
export class Sound {
  constructor() {
    this.enabled = false;
    this.lastBlink = false;
    this.lastMessage = -1;
  }
  init() {
    if (this.ctx) return;
    const ctx = (this.ctx = new AudioContext());
    const master = (this.master = ctx.createGain());
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    this.motor = ctx.createGain();
    this.motor.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 385;
    this.motor.connect(filter);
    filter.connect(master);
    this.voices = [1, 1.016, 2.008].map((ratio, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 2 ? 'sine' : 'triangle';
      osc.frequency.value = 40 * ratio;
      osc.connect(this.motor);
      osc.start();
      return { osc, ratio };
    });
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
      data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const road = ctx.createBufferSource();
    road.buffer = noise;
    road.loop = true;
    const low = ctx.createBiquadFilter();
    low.frequency.value = 635;
    this.road = ctx.createGain();
    this.road.gain.value = 0;
    road.connect(low);
    low.connect(this.road);
    this.road.connect(master);
    road.start();
  }
  // A rising and falling wail, louder and more to one side as it gets closer.
  // `at` is { d, side }, with side from -1 (left) to 1 (right), or null.
  siren(at) {
    if (!this.ctx || (!at && !this.wail)) return;
    if (!this.wail) {
      const ctx = this.ctx,
        osc = ctx.createOscillator(),
        sweep = ctx.createOscillator(),
        depth = ctx.createGain(),
        tone = ctx.createBiquadFilter(),
        gain = ctx.createGain(),
        pan = ctx.createStereoPanner();
      osc.type = 'sawtooth';
      osc.frequency.value = 930;
      sweep.type = 'triangle';
      sweep.frequency.value = 0.27;
      depth.gain.value = 330;
      tone.type = 'bandpass';
      tone.frequency.value = 1050;
      tone.Q.value = 0.9;
      gain.gain.value = 0;
      sweep.connect(depth);
      depth.connect(osc.frequency);
      osc.connect(tone);
      tone.connect(gain);
      gain.connect(pan);
      pan.connect(this.master);
      osc.start();
      sweep.start();
      this.wail = { gain, pan };
    }
    const t = this.ctx.currentTime;
    const level = at && this.enabled ? 0.2 / (1 + (at.d / 34) ** 2) + (at.d < 220 ? 0.006 : 0) : 0;
    this.wail.gain.gain.setTargetAtTime(level, t, 0.12);
    if (at) this.wail.pan.pan.setTargetAtTime(at.side * 0.7, t, 0.12);
  }
  toggle(on) {
    if (on) {
      try {
        this.init();
        this.ctx.resume();
      } catch {
        return false;
      }
    }
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.49 : 0, this.ctx.currentTime, 0.03);
    if (on) this.tone(660, 0.1, 0.14);
    return this.enabled;
  }
  tone(f, duration = 0.09, level = 0.18, delay = 0) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime + delay,
      osc = this.ctx.createOscillator(),
      gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }
  chime() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, 0.11, i * 0.09));
  }
  hush() {
    if (this.motor) {
      this.motor.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.road.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
    this.siren(null);
  }
  update(p, time, gas, siren = null) {
    if (!this.enabled) return;
    if (!p.belt || p.gear === 0 || p.retry || p.completed) {
      this.hush();
      return;
    }
    this.siren(siren ? sirenFrom(siren, p) : null);
    const t = this.ctx.currentTime,
      rpm = p.v < 5 ? 44 + p.v * 11 : p.v < 10 ? 58 + (p.v - 5) * 8 : 66 + (p.v - 10) * 6;
    for (const { osc, ratio } of this.voices)
      osc.frequency.setTargetAtTime((rpm + (gas ? 5 : 0)) * ratio, t, 0.146);
    this.motor.gain.setTargetAtTime(gas ? 0.106 : 0.064, t, 0.116);
    this.road.gain.setTargetAtTime(Math.min(0.286, p.v * 0.013 + (p.rain ? 0.102 : 0)), t, 0.23);
    const blink = !!p.sig && time % 0.82 < 0.41;
    if (blink !== this.lastBlink && p.sig) this.tone(blink ? 1046 : 770, 0.055, 0.17);
    this.lastBlink = blink;
    if (p.message && p.message.seq !== this.lastMessage) {
      this.lastMessage = p.message.seq;
      if (p.message.type === 'good') {
        this.tone(659, 0.19, 0.12);
        this.tone(880, 0.15, 0.1, 0.084);
      }
      if (p.message.type === 'bad') {
        this.tone(353, 0.22, 0.17);
        this.tone(264, 0.24, 0.14, 0.11);
      }
    }
  }
}
