// Synthesised sound effects (Web Audio): no audio files, nothing plays until the visitor interacts.
let ctx = null, master = null, servo = null;
let enabled = true;
try { enabled = localStorage.getItem("sound") !== "off"; } catch (e) {}

function ensure() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = enabled ? 0.55 : 0;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  return ctx;
}

function tone(freq, dur, { type = "square", vol = 0.12, slide = 0, delay = 0, attack = 0.004 } = {}) {
  if (!ensure() || !enabled) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, { vol = 0.08, freq = 2000, q = 1, delay = 0 } = {}) {
  if (!ensure() || !enabled) return;
  const t = ctx.currentTime + delay;
  const len = Math.ceil(ctx.sampleRate * dur);
  const b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = b;
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
}

export const sfx = {
  unlock() { ensure(); },
  get on() { return enabled; },
  toggle() {
    enabled = !enabled;
    try { localStorage.setItem("sound", enabled ? "on" : "off"); } catch (e) {}
    if (ensure()) master.gain.setTargetAtTime(enabled ? 0.55 : 0, ctx.currentTime, 0.05);
    if (enabled) this.select();
    return enabled;
  },
  move() { tone(880, 0.05, { vol: 0.07 }); },
  select() { tone(660, 0.06, { vol: 0.09 }); tone(1320, 0.09, { vol: 0.07, delay: 0.05 }); },
  back() { tone(520, 0.07, { vol: 0.08, slide: -220 }); },
  deny() { tone(140, 0.12, { type: "sawtooth", vol: 0.06 }); },
  click() { noise(0.03, { vol: 0.12, freq: 3800, q: 4 }); },
  hover() { tone(1760, 0.025, { vol: 0.03, type: "sine" }); },
  boot() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, { vol: 0.08, delay: i * 0.085 }));
    tone(1568, 0.5, { vol: 0.05, type: "triangle", delay: 0.36 });
  },
  powerOn() { noise(0.25, { vol: 0.06, freq: 900, q: .7 }); tone(90, 0.35, { type: "sine", vol: 0.12, slide: 500 }); tone(2400, 0.08, { vol: 0.03, type: "sine", delay: 0.22 }); },
  powerOff() { tone(700, 0.3, { type: "sine", vol: 0.1, slide: -640 }); noise(0.12, { vol: 0.05, freq: 1200 }); },
  whoosh() { noise(0.5, { vol: 0.05, freq: 500, q: .5 }); },
  drop() { tone(180, 0.09, { type: "sine", vol: 0.12, slide: -90 }); noise(0.04, { vol: 0.07, freq: 2500, q: 2 }); },

  // Continuous servo whine, driven by how fast the arms move (0..1).
  servo(level) {
    if (!ctx || !enabled || ctx.state !== "running") return;
    if (!servo) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = "sawtooth"; o2.type = "square";
      f.type = "bandpass"; f.Q.value = 6; f.frequency.value = 1400;
      g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g).connect(master);
      o.start(); o2.start();
      servo = { o, o2, f, g };
    }
    const t = ctx.currentTime, l = Math.min(Math.max(level, 0), 1);
    servo.o.frequency.setTargetAtTime(180 + l * 260, t, 0.08);
    servo.o2.frequency.setTargetAtTime(362 + l * 520, t, 0.08);
    servo.f.frequency.setTargetAtTime(900 + l * 1800, t, 0.1);
    servo.g.gain.setTargetAtTime(l > 0.04 ? 0.012 + l * 0.03 : 0, t, 0.12);
  },
};
