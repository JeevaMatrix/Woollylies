// Thriller soundscape, fully synthesized with the Web Audio API.
let ctx, master, verb, white, muted = false;
try { muted = localStorage.getItem('woolly-muted') === '1'; } catch {}

function buffer(seconds, fill, channels = 1) {
  const b = ctx.createBuffer(channels, ctx.sampleRate * seconds, ctx.sampleRate);
  for (let c = 0; c < channels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = fill(i / d.length); }
  return b;
}
function node(type, props, to) {
  const n = ctx[`create${type}`]();
  for (const [k, v] of Object.entries(props)) if (n[k] instanceof AudioParam) n[k].value = v; else n[k] = v;
  if (to) n.connect(to);
  return n;
}
function unlock() {
  if (ctx) return void ctx.resume();
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = node('Gain', { gain: muted ? 0 : .6 }, ctx.destination);
  verb = node('Convolver', { buffer: buffer(2, t => (Math.random() * 2 - 1) * (1 - t) ** 3, 2) }, node('Gain', { gain: .5 }, master));
  white = buffer(2, () => Math.random() * 2 - 1);
  let last = 0;
  const brown = buffer(6, () => (last = (last + .02 * (Math.random() * 2 - 1)) / 1.02) * 3.5);
  const windGain = node('Gain', { gain: .12 }, master);
  const windFilter = node('BiquadFilter', { type: 'lowpass', frequency: 420 }, windGain);
  node('BufferSource', { buffer: brown, loop: true }, windFilter).start();
  const gust = node('Oscillator', { frequency: .09 });
  gust.connect(node('Gain', { gain: 220 }, windFilter.frequency)); gust.start();
  for (const f of [55, 55.7, 82.4]) node('Oscillator', { frequency: f }, node('Gain', { gain: .025 }, master)).start();
}
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);

function out(at, length, volume, attack, wet) {
  const g = node('Gain', { gain: 0 }, master);
  g.gain.setValueAtTime(.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(volume, .001), at + attack);
  g.gain.exponentialRampToValueAtTime(.0001, at + length);
  if (wet) g.connect(verb);
  return g;
}
// o: d delay, len, v volume, a attack, lp low-pass, wet reverb, wob vibrato Hz
function tone(type, from, to, o) {
  const { d = 0, len = .3, v = .3, a = .015, lp, wet, wob } = o, at = ctx.currentTime + d;
  let dest = out(at, len, v, a, wet);
  if (lp) dest = node('BiquadFilter', { type: 'lowpass', frequency: lp }, dest);
  const osc = node('Oscillator', { type }, dest);
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + len);
  if (wob) { const l = node('Oscillator', { frequency: wob }); l.connect(node('Gain', { gain: from * .04 }, osc.frequency)); l.start(at); l.stop(at + len); }
  osc.start(at); osc.stop(at + len);
}
function noise(filter, freq, o) {
  const { d = 0, len = .3, v = .3, a = .01, wet } = o, at = ctx.currentTime + d;
  const src = node('BufferSource', { buffer: white }, node('BiquadFilter', { type: filter, frequency: freq, Q: 3 }, out(at, len, v, a, wet)));
  src.start(at); src.stop(at + len);
}
const cello = notes => notes.forEach((f, i) => [1, 1.004].forEach(m => tone('sawtooth', f * m, f * m, { d: i * .25, len: 2.6, v: .13, a: .35, lp: 700, wet: true, wob: 5 })));

const SOUNDS = {
  baa: v => { const p = 180 + Math.random() * 170; tone('sawtooth', p, p * .85, { len: .6, v: .35 * v, a: .05, lp: 900, wob: 8 }); },
  click: v => [2300, 3400].forEach((f, i) => tone('square', f, f * .8, { d: i * .05, len: .05, v: .12 * v })),
  whistle: v => [[900, 0], [700, .28]].forEach(([f, d]) => { tone('sine', f, f * 1.25, { d, len: .45, v: .2 * v, a: .06, wet: true }); noise('bandpass', f * 1.1, { d, len: .45, v: .3 * v, wet: true }); }),
  bark: v => [0, .3].forEach(d => { tone('sawtooth', 210, 75, { d, len: .2, v: .8 * v, lp: 500, wet: true }); noise('lowpass', 700, { d, len: .14, v: .3 * v }); }),
  chomp: v => { tone('square', 140, 40, { len: .14, v: .4 * v, lp: 600 }); noise('lowpass', 900, { d: .1, len: .35, v: .7 * v }); },
  puff: v => noise('lowpass', 800, { len: .35, v: .5 * v }),
  shot: v => { noise('lowpass', 1400, { len: .4, v: .9 * v, wet: true }); tone('sine', 120, 35, { len: .45, v: v }); },
  heart: v => [0, .19].forEach(d => tone('sine', 55, 40, { d, len: .16, v: v * (d ? .7 : 1), lp: 120 })),
  eagle: v => { tone('sawtooth', 900, 2100, { len: .7, v: .12 * v, lp: 2600, wet: true, wob: 14 }); [1320, 1980].forEach(f => tone('sine', f, f, { d: .5, len: 1.6, v: .15 * v, wet: true })); },
  alarm: v => [0, .45].forEach(d => [220, 233].forEach(f => tone('sawtooth', f, f, { d, len: .4, v: .3 * v, a: .05, lp: 1200 }))),
  howl: v => tone('sawtooth', 240, 520, { len: 1.4, v: .4 * v, a: .4, lp: 800, wet: true, wob: 6 }),
  win: () => cello([73.4, 110, 146.8, 174.6]),
  lose: () => cello([146.8, 116.5, 87.3, 69.3])
};

export const sfx = {
  get muted() { return muted; },
  toggle() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : .6;
    try { localStorage.setItem('woolly-muted', muted ? '1' : '0'); } catch {}
    return muted;
  },
  play(name, volume = 1) { if (ctx?.state === 'running' && !muted) SOUNDS[name]?.(volume); }
};
