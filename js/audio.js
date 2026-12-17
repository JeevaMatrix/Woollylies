// All sounds are synthesized with the Web Audio API, so there are no files to load.
let ctx, master, noise, muted = false;
try { muted = localStorage.getItem('woolly-muted') === '1'; } catch {}

function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : .5;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
}
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);

function envelope(at, length, volume) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(volume, .001), at + .015);
  g.gain.exponentialRampToValueAtTime(.0001, at + length);
  g.connect(master);
  return g;
}
function tone(type, from, to, delay, length, volume, filter, wobble) {
  const at = ctx.currentTime + delay, osc = ctx.createOscillator();
  let out = envelope(at, length, volume);
  if (filter) {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = filter; f.Q.value = 2;
    f.connect(out); out = f;
  }
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  if (wobble) {
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = wobble; depth.gain.value = from * .07;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(at); lfo.stop(at + length);
  }
  osc.connect(out);
  osc.start(at); osc.stop(at + length);
}
function hiss(type, from, to, delay, length, volume) {
  const at = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  src.buffer = noise;
  f.type = type;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + length);
  src.connect(f).connect(envelope(at, length, volume));
  src.start(at); src.stop(at + length);
}
const chord = (notes, step, type) => notes.forEach((n, i) => tone(type, n, n, i * step, .9, .22));

const SOUNDS = {
  baa: v => { const p = 260 + Math.random() * 220; tone('sawtooth', p, p * .85, 0, .55, .5 * v, 1000, 9); },
  whistle: v => { tone('sine', 1700, 2500, 0, .18, .35 * v); tone('sine', 2500, 1900, .2, .35, .35 * v); },
  bark: v => [0, .24].forEach(d => { tone('sawtooth', 430, 160, d, .16, .8 * v, 700); hiss('lowpass', 1500, 300, d, .12, .3 * v); }),
  chomp: v => { tone('square', 200, 50, 0, .12, .4 * v); tone('square', 160, 40, .1, .12, .4 * v); hiss('lowpass', 2500, 200, .12, .4, .6 * v); },
  puff: v => hiss('lowpass', 1800, 200, 0, .3, .5 * v),
  shot: v => { hiss('highpass', 500, 4000, 0, .22, .6 * v); tone('sine', 180, 40, 0, .25, .8 * v); },
  heart: v => { tone('sine', 75, 45, 0, .16, v); tone('sine', 65, 40, .2, .16, .7 * v); },
  win: () => chord([523, 659, 784, 1047], .14, 'triangle'),
  lose: () => chord([392, 311, 262, 196], .22, 'triangle')
};

export const sfx = {
  get muted() { return muted; },
  toggle() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : .5;
    try { localStorage.setItem('woolly-muted', muted ? '1' : '0'); } catch {}
    return muted;
  },
  play(name, volume = 1) { if (ctx?.state === 'running' && !muted) SOUNDS[name]?.(volume); }
};
