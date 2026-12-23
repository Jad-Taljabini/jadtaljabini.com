// Everything the broadcast sounds like: crowd, whistle, commentators. Nothing is recorded, nothing is downloaded.
import { audible, bench } from '../music.js';

const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

// ---------- The crowd: sung by a worker, kept as plain samples until there is somebody to play them ----------
const SCORE = {
  murmur: { seconds: 6, many: 30, low: 95, high: 230, vowels: ['a'], talk: true, loop: .6, air: .05 },
  ooh: { seconds: 2.5, many: 44, low: 120, high: 340, vowels: ['o', 'o', 'u'], bend: [.94, 1.16, .74], late: .22, air: .3 },
  roar: { seconds: 4.2, many: 50, low: 150, high: 430, vowels: ['e', 'a', 'a', 'e'], bend: [.9, 1.2, 1.02], late: .3, air: .6 },
  boo: { seconds: 2.6, many: 36, low: 90, high: 190, vowels: ['u', 'u'], bend: [1.04, .98, .84], late: .3, air: .15 },
  laugh: { seconds: 2.4, many: 34, low: 130, high: 360, vowels: ['a', 'a', 'e'], bend: [1.12, 1.04, .82], late: .3, laugh: true, air: .1 },
};
let sung = null;
const learn = () => new Promise(done => {
  const heard = {}, names = Object.keys(SCORE); let choir;
  try { choir = new Worker(new URL('choir.js', import.meta.url)); } catch { return done(heard); }
  choir.onmessage = ({ data: [name, rate, sides] }) => { heard[name] = { rate, sides }; if (Object.keys(heard).length === names.length) { choir.terminate(); done(heard); } };
  choir.onerror = () => { choir.terminate(); done(heard); };
  for (const name of names) choir.postMessage([name, SCORE[name]]);
});
export const rehearse = () => { voices(); return (sung ??= learn()); };

// ---------- The commentary: read by the Italian voice this device already has. If it has none, the subtitles do ----------
const NOVELTY = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)/;
const ROLES = { '': [1.12, 1, 1.08], b: [.74, .95, 1.04], tu: [.86, 1, 1], arbitro: [.58, 1, .98], folla: [1.5, .8, 1.1] }; // pitch, volume, pace when there is time
const SAFARI = /^Apple/.test(navigator.vendor); // it takes a small step in the rate for a big one: 1.1 is a third faster, not a tenth
const speaker = window.speechSynthesis;
const voices = () => { const local = (speaker?.getVoices() || []).filter(voice => voice.localService && /^it/i.test(voice.lang)), real = local.filter(voice => !NOVELTY.test(voice.name)); return real.length ? real : local; };

export const openStadium = () => bench(({ context, gain, filter, noise, tone, dry, wet }) => {
  const master = gain(.86, dry), veil = filter('lowpass', 18000, .5, master), air = gain(.16, wet); veil.connect(air);
  const stands = gain(1, veil), crowd = gain(0, stands), effects = gain(1, veil); // everybody in the stands lowers their voice when somebody speaks
  let buffers = {}, bed = null, closed = false;
  const now = () => context.currentTime;
  const play = (name, { level = 1, rate = 1, loop = false, at = 0, into = stands } = {}) => { const buffer = buffers[name]; if (!buffer || closed) return null; const source = context.createBufferSource(), loud = gain(level, into); source.buffer = buffer; source.loop = loop; source.playbackRate.value = rate; source.connect(loud); source.start(now() + at); return { source, loud }; };
  rehearse().then(done => {
    if (closed) return;
    for (const name in done) { const { rate, sides } = done[name], buffer = context.createBuffer(2, sides[0].length, rate); sides.forEach((side, i) => buffer.copyToChannel(side, i)); buffers[name] = buffer; }
    bed = play('murmur', { loop: true, into: crowd });
  });

  let spoken = null, tide = .28;
  const settle = () => { crowd.gain.setTargetAtTime(tide, now(), .18); stands.gain.setTargetAtTime(spoken ? .5 : 1, now(), spoken ? .06 : .3); };
  const finish = line => { if (spoken === line) { spoken = null; settle(); } };
  const hush = () => { if (!spoken) return; finish(spoken); speaker.cancel(); speaker.resume(); };
  const say = (text, { seconds = 2, who = '', heat = 0 } = {}) => {
    const [first, second = first] = voices(), [pitch, volume, eager] = ROLES[who] || ROLES[''], other = who === 'b' && second !== first;
    if (!first || !audible() || closed) return;
    if (speaker.pending) speaker.cancel(); // never more than one line behind
    const line = new SpeechSynthesisUtterance(text.replace('…', ',')), pace = Math.min(1.36, Math.max(eager, (text.length * .066 + .1) / seconds));
    Object.assign(line, { voice: other ? second : first, lang: 'it-IT', pitch: (other ? 1 : pitch) + (who === '' || who === 'b' ? heat * .26 : 0), volume, rate: SAFARI ? 1 + (pace - 1) / 3.1 : pace });
    let begun = false;
    line.onstart = () => { begun = true; };
    line.onend = line.onerror = () => finish(line);
    setTimeout(() => { if (!begun) finish(line); }, 2500); // a device that says it can talk, and then does not
    spoken = line; settle(); speaker.speak(line);
  };
  const away = () => { if (document.hidden) hush(); };
  document.addEventListener('visibilitychange', away);
  if (speaker?.speaking || speaker?.pending) speaker.cancel();

  // The referee's whistle: three close notes and a ball that rattles inside
  const pea = (at, long, bend = 1) => {
    const start = now() + at, loud = gain(0, effects), rattle = context.createOscillator(), shake = gain(.42, loud.gain), body = filter('bandpass', 3000, .8, loud); loud.connect(gain(.5, wet));
    rattle.type = 'triangle'; rattle.frequency.setValueAtTime(22, start); rattle.frequency.linearRampToValueAtTime(37, start + Math.min(.12, long * .4)); rattle.connect(shake); shake.gain.setValueAtTime(0, start); shake.gain.setTargetAtTime(.045, start, .02); shake.gain.setTargetAtTime(0, start + long - .02, .012);
    loud.gain.setValueAtTime(0, start); loud.gain.linearRampToValueAtTime(.1, start + .012); loud.gain.setValueAtTime(.1, start + long - .03); loud.gain.linearRampToValueAtTime(0, start + long + .03);
    for (const [f, level] of [[2790, 1], [3085, .85], [3350, .55], [5600, .12]]) { const note = context.createOscillator(); note.type = 'sine'; note.frequency.setValueAtTime(f * .9, start); note.frequency.exponentialRampToValueAtTime(f, start + .03); note.frequency.setValueAtTime(f, start + long * .7); note.frequency.exponentialRampToValueAtTime(f * .95 * bend, start + long + .03); const wob = gain(f * .012, note.frequency); rattle.connect(wob); note.connect(gain(level, body)); note.start(start); note.stop(start + long + .06); }
    noise({ at, length: long, type: 'bandpass', from: 3300, q: 1.5, level: .03, attack: .01, room: .3, into: effects }); rattle.start(start); rattle.stop(start + long + .08);
  };
  const whistle = (kind = 'stop') => { if (kind === 'stop') { pea(0, .16); pea(.24, .85); } else if (kind === 'short') pea(0, .3); else { pea(0, .26); pea(.36, .26); pea(.72, 1.1, .9); } };

  const api = {
    say, whistle, quiet: hush,
    excite(value) { tide = .28 + value * 1.05; settle(); },
    check() { if (spoken && !audible()) hush(); },
    under(yes) { veil.frequency.setTargetAtTime(yes ? 420 : 18000, now(), yes ? .05 : .12); },
    ooh: (level = .9) => play('ooh', { level }), roar: (level = .9) => play('roar', { level: level * .75 }), boo: (level = .8) => play('boo', { level }), laugh: (level = .9) => play('laugh', { level: level * 1.7 }),
    clap(times = 8, level = 1) { for (let beat = 0; beat < times; beat++) for (let i = 0; i < 9; i++) noise({ at: beat * .46 + (beat % 4 === 3 ? -.12 : 0) + rnd(0, .035), length: rnd(.03, .07), type: 'bandpass', from: rnd(900, 1900), q: 1.4, level: level * rnd(.2, .5), room: .5, into: effects }); },
    swoosh() { noise({ length: .5, type: 'bandpass', from: 260, to: 2600, q: 1.1, level: .34, attack: .2, room: .2, into: effects }); tone({ at: .3, from: 120, to: 44, length: .5, level: .32, into: effects }); },
    boom() { tone({ from: 95, to: 34, length: 1.1, level: .5, room: .4, into: effects }); noise({ length: .7, type: 'lowpass', from: 600, to: 120, q: .5, level: .4, room: .4, into: effects }); },
    rewind(seconds) { for (let t = 0; t < seconds; t += .052) { const f = 500 + 1500 * Math.sin(Math.PI * t / seconds) * rnd(.6, 1.2); tone({ at: t, type: 'sawtooth', from: f, to: f * rnd(1.2, 1.9), length: .045, level: .07, into: effects }); } noise({ length: seconds, type: 'bandpass', from: 700, to: 2600, q: 1.6, level: .26, attack: .3, into: effects }); play('murmur', { level: .5, rate: 2.7 })?.source.stop(now() + seconds); },
    draw() { noise({ length: .7, type: 'bandpass', from: 700, to: 3800, q: 6, level: .22, attack: .05, room: .3, into: effects }); tone({ from: 260, to: 780, length: .7, type: 'triangle', level: .16, attack: .04, room: .4, into: effects }); },
    pop(pitch = 1) { tone({ from: 520 * pitch, to: 880 * pitch, length: .16, type: 'triangle', level: .3, room: .3, into: effects }); },
    plunge(rate = 1) { const k = 1 / Math.sqrt(rate); noise({ length: 1.2 * k, type: 'lowpass', from: 2800 * rate ** .4, to: 260, q: .6, level: .75, attack: .008, room: .3, into: effects }); noise({ at: .05, length: 1.6 * k, type: 'bandpass', from: 1700 * rate ** .3, to: 700, q: .7, level: .3, attack: .05, room: .3, into: effects }); tone({ from: 150 * rate ** .5, to: 42, length: .6 * k, level: .7, into: effects }); },
    bubbles(seconds) { for (let t = 0; t < seconds; t += rnd(.03, .12)) { const f = rnd(280, 900); tone({ at: t, from: f, to: f * rnd(1.4, 2.2), length: rnd(.04, .1), level: rnd(.03, .12), into: effects }); } },
    swing() { noise({ length: .28, type: 'bandpass', from: 700, to: 2200, q: 1.8, level: .3, attack: .06, into: effects }); },
    horn() { for (const f of [311, 370, 466]) tone({ type: 'sawtooth', from: f, to: f * .985, length: .95, level: .12, attack: .02, room: .5, into: effects }); },
    hold(yes) { master.gain.setTargetAtTime(yes ? 0 : .86, now(), .04); if (spoken) speaker[yes ? 'pause' : 'resume'](); },
    close(seconds = .8) { closed = true; hush(); document.removeEventListener('visibilitychange', away); master.gain.setTargetAtTime(0, now(), seconds / 3); setTimeout(() => { try { bed?.source.stop(); } catch { /* never started */ } master.disconnect(); }, seconds * 1500); },
  };
  return api;
}) || new Proxy({}, { get: () => () => null });
