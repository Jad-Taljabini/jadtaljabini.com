// Every sound on the page is synthesised on the spot: there is nothing to download.
// All functions are safe to call before the first tap, or where Web Audio is missing: they just stay silent.
const Context = window.AudioContext || window.webkitAudioContext;

let context = null; // created by the first tap, as browsers require
let out, dry, wet, hiss;
let muted = false;

const running = () => !!context && context.state === 'running';
export const audible = () => running() && !muted;

const gain = (value, to) => {
  const node = context.createGain();
  node.gain.value = value;
  if (to) node.connect(to);
  return node;
};
const filter = (type, frequency, q, to) => {
  const node = context.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  if (to) node.connect(to);
  return node;
};

// A small room: noise that fades, darker as it goes
const echo = seconds => {
  const length = Math.round(seconds * context.sampleRate);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let side = 0; side < 2; side++) {
    const data = buffer.getChannelData(side);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const damping = .25 + .7 * t;
      last = last * damping + (Math.random() * 2 - 1) * (1 - damping);
      data[i] = last * Math.exp(-5.5 * t) * Math.min(1, i / 300);
    }
  }
  return buffer;
};

const wire = () => {
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.knee.value = 6;
  limiter.ratio.value = 14;
  limiter.attack.value = .003;
  limiter.release.value = .2;
  limiter.connect(context.destination);
  out = gain(muted ? 0 : .9, limiter);
  dry = gain(1, out);
  const space = context.createConvolver();
  space.buffer = echo(2.4);
  space.connect(gain(1.5, out));
  wet = gain(1, space);
  hiss = context.createBuffer(1, 2 * context.sampleRate, context.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
};

// Call from a tap or a key press. Resolves once it can be heard
export const unlock = () => {
  if (!Context) return;
  // Let iPhones play even with the ring switch off, where Safari allows it
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  if (!context) {
    context = new Context({ latencyHint: 'interactive' });
    wire();
  }
  return context.state === 'running' ? undefined : context.resume().catch(() => {});
};

export const mute = value => {
  muted = value;
  if (context) out.gain.setTargetAtTime(muted ? 0 : .9, context.currentTime, .03);
};
document.addEventListener('visibilitychange', () => {
  if (!context) return;
  if (document.hidden) context.suspend().catch(() => {}); else context.resume().catch(() => {});
});

// ---------- Building blocks ----------

const noise = ({ at = 0, length = .1, type = 'bandpass', from = 1000, to = from, q = 1, level = .3, attack = .002, room = 0, into = dry }) => {
  const start = context.currentTime + at;
  const source = context.createBufferSource();
  source.buffer = hiss;
  source.loop = true;
  const envelope = gain(0, into);
  if (room) envelope.connect(gain(room, wet));
  const shape = filter(type, from, q, envelope);
  if (to !== from) shape.frequency.exponentialRampToValueAtTime(to, start + length);
  source.connect(shape);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(level, start + attack);
  envelope.gain.exponentialRampToValueAtTime(.0005, start + Math.max(length, attack + .01));
  source.start(start, Math.random() * 1.5);
  source.stop(start + length + .05);
};
const tone = ({ at = 0, length = .2, type = 'sine', from = 200, to = from, level = .3, attack = .003, room = 0, into = dry }) => {
  const start = context.currentTime + at;
  const source = context.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(from, start);
  if (to !== from) source.frequency.exponentialRampToValueAtTime(to, start + length);
  const envelope = gain(0, into);
  if (room) envelope.connect(gain(room, wet));
  source.connect(envelope);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(level, start + attack);
  envelope.gain.exponentialRampToValueAtTime(.0005, start + length);
  source.start(start);
  source.stop(start + length + .05);
};

// ---------- The music box ----------

// One plucked steel tooth. A tooth held at one end rings at 1, 6.27 and 17.5 times its pitch.
// The lower voice gets extra harmonics, or phone speakers would lose it.
const tooth = (frequency, { at = context.currentTime, velocity = 1, pan = 0, deep = false, into }) => {
  const sources = [];
  const place = context.createStereoPanner ? context.createStereoPanner() : gain(1);
  if (place.pan) place.pan.value = pan;
  place.connect(into);
  const ring = 2.6 * Math.sqrt(600 / frequency);
  const partials = deep
    ? [[1, .5, 1.15], [2, .26, .8], [3, .13, .5], [4.02, .07, .3], [6.27, .06, .12]]
    : [[1, .5, 1], [1.003, .16, 1], [2, .075, .45], [6.27, .085, .13], [17.5, .02, .035]];
  for (const [ratio, level, decay] of partials) {
    if (frequency * ratio > 17000) continue;
    const source = context.createOscillator();
    source.frequency.value = frequency * ratio;
    const envelope = gain(0, place);
    source.connect(envelope);
    const peak = level * velocity * .55;
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(peak, at + .003);
    envelope.gain.exponentialRampToValueAtTime(peak * .0008, at + ring * decay + .02);
    source.start(at);
    source.stop(at + ring * decay + .1);
    sources.push(source);
  }
  // The pin letting go
  const click = context.createBufferSource();
  click.buffer = hiss;
  const snap = gain(0, place);
  click.connect(filter('highpass', 3200, .7, snap));
  snap.gain.setValueAtTime(.05 * velocity, at);
  snap.gain.exponentialRampToValueAtTime(.0004, at + .02);
  click.start(at, Math.random(), .04);
  sources.push(click);
  return sources;
};
const chimes = () => {
  const bus = gain(1, dry);
  bus.connect(gain(.42, wet));
  return bus;
};

export const note = (frequency, options = {}) => {
  if (running()) tooth(frequency, { ...options, at: context.currentTime + (options.after || 0), into: chimes() });
};

// Plays notes [{ time, frequency, velocity, pan, deep }] and says how far the tune is, so the picture can follow it.
export const startTune = (notes, lead = .15) => {
  let sources = [], bus = null;
  let begun = performance.now() / 1000 + lead;
  if (running()) {
    bus = chimes();
    const start = context.currentTime + lead;
    sources = notes.flatMap(item => tooth(item.frequency, { ...item, at: start + item.time, into: bus }));
    begun += context.outputLatency || context.baseLatency || 0;
  }
  return {
    elapsed: () => performance.now() / 1000 - begun,
    stop() {
      if (!bus) return;
      bus.gain.setTargetAtTime(0, context.currentTime, .12);
      sources.forEach(source => { try { source.stop(context.currentTime + .7); } catch { /* already over */ } });
      bus = null;
    },
  };
};

// ---------- Everything else ----------

const when = play => (...values) => { if (running()) play(...values); };
// For scenes that bring instruments of their own: same room, same volume
export const bench = use => (running() ? use({ context, gain, filter, noise, tone, dry, wet, hiss }) : null);

export const knock = when((strength = 1) => {
  tone({ from: 230, to: 100, length: .14, level: .75 * strength, room: .25 });
  noise({ from: 760, q: 1.2, length: .05, level: 1.8 * strength, room: .15 });
});
export const drawer = when(() => {
  noise({ from: 260, to: 520, q: .8, length: .55, level: .32, attack: .18, type: 'lowpass' });
  tone({ at: .5, from: 150, to: 70, length: .16, level: .45, room: .2 });
  noise({ at: .5, from: 900, q: 1, length: .05, level: .3 });
});
export const tick = when((strength = 1, pitch = 1) => {
  noise({ from: 2600 * pitch, q: 2, length: .028, level: 1.1 * strength });
  tone({ from: 1500 * pitch, to: 900 * pitch, length: .03, level: .12 * strength });
});
export const footstep = when((strength = 1) => {
  noise({ from: 340 + Math.random() * 160, type: 'lowpass', q: .8, length: .1, level: 2.2 * strength, attack: .006 });
  noise({ from: 2400, q: .8, length: .05, level: .3 * strength });
});
// A dry branch, somewhere behind you
export const twig = when(() => {
  [0, .035, .05, .11].forEach((at, index) => noise({ at, from: 1700 + index * 500, q: 1.6, length: .035, level: 1.5 - index * .25, room: .9 }));
});
export const splash = when((strength = 1) => {
  noise({ from: 1500, to: 500, q: .5, length: .5 * strength + .15, level: .7 * strength, attack: .012, room: .15 });
  noise({ at: .04, from: 420, to: 180, type: 'lowpass', q: .6, length: .3, level: .8 * strength });
});
export const stamp = when(() => {
  tone({ from: 150, to: 52, length: .3, level: 1.1, room: .3 });
  noise({ from: 900, type: 'lowpass', q: .7, length: .12, level: 1.6 });
});
export const rattle = when(() => {
  for (let i = 0; i < 7; i++) noise({ at: .05 + i * .07 + Math.random() * .05, from: 500 + Math.random() * 1800, q: 2, length: .07, level: 1.1 * (1 - i * .1), room: .3 });
});
export const tear = when(() => {
  for (let i = 0; i < 15; i++) noise({ at: i * .017 + Math.random() * .008, from: 2300 + i * 130, q: .7, length: .035, level: .3 + Math.random() * .3 });
  noise({ at: .24, from: 900, to: 2600, q: .6, length: .35, level: .07, attack: .08 });
});
export const puff = when(() => {
  noise({ from: 700, to: 300, type: 'lowpass', q: .4, length: .75, level: .5, attack: .12 });
});
export const ping = when(() => {
  [[2350, .16, .7], [3870, .1, .45], [5210, .06, .3]].forEach(([from, level, length]) => tone({ from, length, level, room: .5 }));
  noise({ from: 3000, q: 1, length: .03, level: .3 });
});
export const printer = when(seconds => {
  for (let at = 0; at < seconds; at += .1) noise({ at, from: 1900 + (at * 10 % 3) * 260, q: 4, length: .07, level: .45, attack: .004 });
});

// Impact wrench: one hammer blow at a time, called while a bolt is held
export const wrench = when(() => {
  tone({ type: 'square', from: 210, to: 130, length: .05, level: .2 });
  noise({ from: 2100, q: 1.6, length: .04, level: 1.1 });
});

// Sounds that last: each returns a handle with a level to follow the page
const lasting = make => {
  let voice = null;
  return {
    set(...values) {
      if (!running()) return;
      voice = voice || make();
      voice.set(...values);
    },
    stop(seconds = .4) {
      if (!voice) return;
      voice.stop(seconds);
      voice = null;
    },
  };
};
const loop = () => {
  const source = context.createBufferSource();
  source.buffer = hiss;
  source.loop = true;
  source.start(0, Math.random());
  return source;
};

// Waves: level is how close the shore is, swell follows the drawn wave
export const sea = lasting(() => {
  const level = gain(0, dry);
  level.connect(gain(.2, wet));
  const body = filter('lowpass', 420, .4, level), froth = gain(0, level);
  const low = loop(), high = loop();
  low.connect(body);
  high.connect(filter('bandpass', 2600, .5, froth));
  return {
    set(near, swell) {
      const t = context.currentTime;
      level.gain.setTargetAtTime(near * .5, t, .3);
      body.frequency.setTargetAtTime(320 + swell * 700, t, .12);
      froth.gain.setTargetAtTime(.05 + swell * swell * .42, t, .1);
    },
    stop(seconds) {
      level.gain.setTargetAtTime(0, context.currentTime, seconds / 3);
      [low, high].forEach(source => source.stop(context.currentTime + seconds * 1.5));
    },
  };
});

// Two people on a small organ: Re for one key, Do for the other. With both, Fa and La join in
export const organ = lasting(() => {
  const all = gain(.9, dry), breathing = context.createOscillator(), depth = gain(.05, all.gain);
  all.connect(gain(.8, wet));
  breathing.frequency.value = 4.6;
  breathing.connect(depth);
  breathing.start();
  const soft = filter('lowpass', 900, .3, all), sources = [breathing];
  const pipe = (frequencies, level) => {
    const own = gain(0, soft);
    for (const frequency of frequencies) for (const [ratio, amount, off] of [[1, .5, 0], [1, .32, 5], [2, .2, -4], [3, .07, 3], [4, .035, -6]]) {
      const source = context.createOscillator();
      source.frequency.value = frequency * ratio;
      source.detune.value = off;
      source.connect(gain(amount * level, own));
      source.start();
      sources.push(source);
    }
    return own;
  };
  const yours = pipe([73.42, 146.83, 293.66], .085), mine = pipe([130.81, 261.63], .095), rest = pipe([174.61, 220, 349.23], .066);
  return {
    set(left, right) {
      const t = context.currentTime, both = left * right;
      yours.gain.setTargetAtTime(left, t, left ? .12 : .35);
      mine.gain.setTargetAtTime(right, t, right ? .12 : .35);
      rest.gain.setTargetAtTime(both, t, both ? .7 : .3);
      soft.frequency.setTargetAtTime(700 + (left + right) * 260 + both * 1500, t, .8);
    },
    stop(seconds) {
      const t = context.currentTime;
      [yours, mine, rest].forEach(voice => voice.gain.setTargetAtTime(0, t, seconds / 4));
      sources.forEach(source => source.stop(t + seconds * 1.6));
    },
  };
});

// Air rushing past while the page runs
export const rush = lasting(() => {
  const level = gain(0, dry);
  const air = loop();
  const band = filter('bandpass', 500, .7, level);
  air.connect(band);
  return {
    set(speed) {
      level.gain.setTargetAtTime(Math.min(1, speed) ** 1.5 * .55, context.currentTime, .08);
      band.frequency.setTargetAtTime(300 + Math.min(1, speed) * 1500, context.currentTime, .1);
    },
    stop(seconds) {
      level.gain.setTargetAtTime(0, context.currentTime, seconds / 3);
      air.stop(context.currentTime + seconds * 1.5);
    },
  };
});

// A four-stroke twin. The firing rate follows the revs, the exhaust pipe keeps its own voice.
export const engine = lasting(() => {
  const level = gain(0, dry);
  const room = gain(.08, wet);
  level.connect(room);
  const muffler = filter('lowpass', 600, .9, level);
  const pipe = filter('peaking', 190, 1.6, muffler);
  pipe.gain.value = 9;
  const bark = filter('peaking', 860, 1.4, pipe);
  bark.gain.value = 7;
  const clip = context.createWaveShaper();
  clip.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh((i / 511.5 - 1) * 3.2));
  clip.connect(bark);
  const mix = gain(.5, clip);
  const parts = [['sawtooth', 1, .8], ['sawtooth', .5, .55], ['triangle', 1.5, .3], ['square', 2, .12]].map(([type, ratio, amount]) => {
    const source = context.createOscillator();
    source.type = type;
    source.frequency.value = 20 * ratio;
    source.connect(gain(amount, mix));
    source.start();
    return { source, ratio };
  });
  // Mechanical hiss, chopped by the firing
  const chop = gain(.12, bark);
  const air = loop();
  air.connect(filter('bandpass', 1700, .8, chop));
  parts[0].source.connect(gain(.12, chop.gain));
  return {
    set(rpm, throttle, space = 0) { // space: how much the walls around it answer
      const t = context.currentTime;
      room.gain.setTargetAtTime(.08 + space * .55, t, .15);
      const wobble = 1 + (Math.random() - .5) * .05 * Math.max(0, 1 - rpm / 4000);
      parts.forEach(({ source, ratio }) => source.frequency.setTargetAtTime(rpm / 60 * ratio * wobble, t, .025));
      muffler.frequency.setTargetAtTime(380 + rpm * .16 + throttle * 1700, t, .05);
      level.gain.setTargetAtTime(rpm < 250 ? 0 : .09 + throttle * .06, t, .05);
    },
    stop(seconds) {
      const t = context.currentTime;
      parts.forEach(({ source }) => source.frequency.setTargetAtTime(8, t, seconds / 3));
      level.gain.setTargetAtTime(0, t, seconds / 2.5);
      [air, ...parts.map(part => part.source)].forEach(source => source.stop(t + seconds * 1.6));
    },
  };
});
export const starter = when(() => {
  for (let i = 0; i < 7; i++) {
    tone({ at: i * .1, type: 'sawtooth', from: 118 + i * 3, to: 96, length: .1, level: .13, attack: .02 });
    noise({ at: i * .1, from: 900, q: .8, length: .09, level: .12, attack: .02 });
  }
});
// A roller shutter going up, slat after slat
export const shutter = when(seconds => {
  for (let at = 0, gap = .085; at < seconds; at += gap, gap = Math.max(.034, gap * .93)) {
    noise({ at, from: 1500 + Math.random() * 1300, q: 1.8, length: .05, level: .75, room: .35 });
    tone({ at, type: 'square', from: 310 + Math.random() * 90, to: 190, length: .04, level: .05, room: .3 });
  }
  noise({ from: 240, type: 'lowpass', q: .7, length: seconds, level: .8, attack: .15, room: .2 });
  tone({ at: seconds, from: 120, to: 55, length: .22, level: .8, room: .4 });
});
// Something large, right behind you
export const growl = when(() => {
  for (let i = 0; i < 26; i++) {
    const at = i * .047 + Math.random() * .012, swell = Math.sin(Math.PI * (i + 1) / 27);
    noise({ at, from: 210 + swell * 330 + Math.random() * 60, q: 2.2, length: .06, level: 2.6 * swell, room: .25 });
    tone({ at, type: 'sawtooth', from: 74 + swell * 26, to: 60 + swell * 20, length: .055, level: .34 * swell });
  }
});
export const overtake = when(() => {
  noise({ from: 380, to: 1900, q: .7, length: .5, level: .5, attack: .4 });
  noise({ at: .45, from: 1700, to: 240, q: .7, length: .8, level: .8, attack: .05 });
  tone({ at: .4, type: 'sawtooth', from: 170, to: 96, length: .8, level: .07, attack: .12 });
});
// An engine giving up
export const sputter = when(() => {
  [0, .16, .27, .5, .82, 1.05].forEach((at, index) => {
    noise({ at, from: 520 - index * 50, type: 'lowpass', q: .8, length: .11, level: 1.9 - index * .22, room: .2 });
    tone({ at, type: 'square', from: 92 - index * 7, to: 48, length: .1, level: .26 });
  });
  noise({ at: 1.3, from: 3200, to: 1500, q: .6, length: 1.3, level: .16, attack: .1 });
});
// ---------- After the receipt ----------

// Glass giving way: one dry snap, then crumbs
export const crack = when((strength = 1) => {
  noise({ from: 4400, q: .7, length: .014, level: 2 * strength, attack: .0006 });
  noise({ from: 1500, q: 1.2, length: .03, level: 1.1 * strength, attack: .0008, room: .2 });
  tone({ from: 230, to: 84, length: .08, level: .55 * strength });
  for (let i = 0; i < 4 + strength * 12; i++) {
    noise({ at: .01 + Math.random() ** 2 * (.07 + .2 * strength), from: 2300 + Math.random() * 5600, q: 3.5, length: .012 + Math.random() * .02, level: (.4 + Math.random()) * strength, attack: .0006, room: .12 });
  }
});
// Something going faster and faster, 0 to 1
export const surge = lasting(() => {
  const level = gain(0, dry), body = filter('lowpass', 500, 2.4, level);
  level.connect(gain(.22, wet));
  const air = loop(), low = loop(), wind = filter('bandpass', 260, 1.3, gain(.9, level));
  air.connect(wind);
  low.connect(filter('lowpass', 80, 1, gain(2.2, level)));
  const wheels = [1, 1.498, 2.006, 3.01].map((ratio, index) => {
    const source = context.createOscillator();
    source.type = 'sawtooth';
    source.connect(gain([.16, .1, .07, .035][index], body));
    source.start();
    return [source, ratio];
  });
  return {
    set(amount) {
      const t = context.currentTime;
      level.gain.setTargetAtTime(.04 + amount * amount * .55, t, .05);
      wind.frequency.setTargetAtTime(240 * 2 ** (amount * 4.4), t, .05);
      body.frequency.setTargetAtTime(260 * 2 ** (amount * 3.6), t, .05);
      wheels.forEach(([source, ratio]) => source.frequency.setTargetAtTime(46 * ratio * 2 ** (amount * 3.3), t, .05));
    },
    stop(seconds) {
      level.gain.setTargetAtTime(0, context.currentTime, seconds / 3);
      [air, low, ...wheels.map(([source]) => source)].forEach(source => source.stop(context.currentTime + seconds * 1.5));
    },
  };
});
const chip = (at, level) => {
  const from = 2100 + Math.random() ** 1.4 * 7200, length = .05 + Math.random() * .3;
  tone({ at, from, length, level, attack: .0008, room: .5 });
  tone({ at, from: from * 1.52, length: length * .6, level: level * .5, attack: .0008 });
};
// All of it at once. The middle is slow on screen, so it is slow here too
export const smash = when((held = 1.2) => {
  tone({ from: 150, to: 30, length: 1.1, level: 1.05 });
  noise({ from: 1400, to: 90, type: 'lowpass', q: .7, length: .8, level: 1.4, attack: .001, room: .4 });
  noise({ from: 3000, type: 'highpass', q: .6, length: .75, level: .68, attack: .001, room: .35 });
  for (let i = 0; i < 46; i++) noise({ at: Math.random() ** 2 * .42, from: 1800 + Math.random() * 7000, q: 5, length: .02 + Math.random() * .05, level: .85 + Math.random() * .7, attack: .0006, room: .15 });
  tone({ at: .12, from: 58, to: 41, length: held + .5, level: .75, attack: .2 });
  noise({ at: .15, from: 240, to: 420, q: .9, length: held + .3, level: .5, attack: held * .8 });
  for (let i = 0; i < 12; i++) chip(.2 + Math.random() * held, .035);
  noise({ at: held + .1, from: 500, to: 3600, q: .8, length: .9, level: .7, attack: .3, room: .2 });
  for (let i = 0; i < 90; i++) chip(held + .12 + Math.random() ** 1.5 * 1.9, .03 + Math.random() * .06);
});
// The last piece: a creak, then the floor, somewhere below
export const creak = when(() => {
  [0, .2, .47].forEach((at, index) => { for (let i = 0; i < 7; i++) noise({ at: at + i * .017, from: 900 + index * 170 + i * 45, q: 11, length: .016, level: 1.3 - index * .25, attack: .001 }); });
});
export const tinkle = when(() => {
  [[0, 1], [.17, .6], [.28, .4], [.35, .28], [.4, .18]].forEach(([at, strength]) => {
    [[2380, .3], [3710, .22], [6150, .12]].forEach(([from, length]) => tone({ at, from: from * (1 + at * .12), length: length * strength + .04, level: .15 * strength, attack: .0008, room: .7 }));
    noise({ at, from: 5200, q: 1, length: .012, level: .7 * strength, attack: .0006 });
  });
});

// The smash, backwards: crumbs that gather, and a last click as it all fits
export const mend = when((seconds = 1.7) => {
  noise({ from: 260, to: 3800, q: .7, length: seconds, level: .5, attack: seconds * .96, room: .2 });
  for (let i = 0; i < 80; i++) chip(seconds * (1 - Math.random() ** 1.8), .03 + Math.random() * .05);
  tone({ at: seconds, from: 170, to: 70, length: .2, level: .9, room: .25 });
  noise({ at: seconds, from: 2600, q: 1, length: .03, level: 1.3 });
});

// Two wicks catching fire again
export const strike = when(() => {
  [0, .14].forEach(at => {
    noise({ at, from: 5200, to: 2400, q: .6, length: .16, level: .5, attack: .01, room: .15 });
    noise({ at: at + .1, from: 900, to: 420, type: 'lowpass', q: .5, length: .35, level: .5, attack: .05 });
  });
});

// ---------- Intraday ----------

export const hop = when(() => tone({ type: 'triangle', from: 250, to: 640, length: .14, level: .5, room: .15 }));
export const land = when((strength = 1) => {
  tone({ from: 190, to: 66, length: .15, level: .95 * strength, room: .15 });
  noise({ from: 640, type: 'lowpass', q: .7, length: .06, level: 1.3 * strength });
});
// Up: a ladder of quick notes. Down: a whistle that falls, and the floor
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
export const climb = when((seconds = .7, steps = 14, base = 330) => {
  for (let i = 0; i < steps; i++) tone({ at: seconds * (i / steps) ** .85, type: 'triangle', from: base * 2 ** (LADDER[i] / 12), length: .13, level: .26, room: .25 });
});
export const dive = when((seconds = .75) => {
  tone({ type: 'triangle', from: 1500, to: 130, length: seconds, level: .42, attack: seconds * .8, room: .25 });
  noise({ from: 3200, to: 260, q: .8, length: seconds, level: .8, attack: seconds * .85 });
  tone({ at: seconds, from: 130, to: 36, length: .55, level: 1, room: .2 });
  noise({ at: seconds, from: 520, type: 'lowpass', q: .7, length: .12, level: 1.4 });
});
export const cash = when(() => {
  noise({ from: 5200, q: 1.4, length: .03, level: .8 });
  [[2093, 0], [2637, .02], [3136, .045]].forEach(([from, at]) => tone({ at, from, length: .7, level: .17, attack: .001, room: .4 }));
  for (let i = 0; i < 9; i++) tone({ at: .1 + i * .045 + Math.random() * .03, from: 3400 + Math.random() * 3200, length: .12, level: .07, attack: .0008, room: .25 });
});
export const even = when(() => tone({ from: 660, length: .5, level: .3, room: .5 }));
// The main switch
export const blackout = when(() => {
  noise({ from: 1700, q: 1, length: .02, level: 1.5, attack: .0006 });
  tone({ from: 120, to: 34, length: .42, level: 1.05, attack: .001 });
  noise({ at: .03, from: 260, type: 'lowpass', q: .8, length: .16, level: 1.5, room: .5 });
});

// ---------- The carol ----------

export const boing = when((pitch = 1) => {
  tone({ type: 'triangle', from: 170 * pitch, to: 520 * pitch, length: .2, level: .42 });
  tone({ at: .1, type: 'triangle', from: 520 * pitch, to: 380 * pitch, length: .22, level: .2 });
});
const VOICES = {
  box: ({ frequency, velocity = 1, pan }, at, into) => tooth(frequency, { at, velocity: velocity * .8, pan, into }),
  low: ({ frequency, velocity = 1 }, at, into) => {
    tone({ at: at - context.currentTime, type: 'triangle', from: frequency, length: .42, level: .5 * velocity, attack: .006, into });
    tone({ at: at - context.currentTime, from: frequency * 2, length: .26, level: .2 * velocity, attack: .004, into });
  },
  // A strap of little sleigh bells, shaken
  bells: ({ velocity = 1 }, at, into) => {
    const from = at - context.currentTime;
    [0, .027, .058].forEach((late, index) => noise({ at: from + late, from: 7600 + index * 900, q: 2, length: .075, level: .55 * velocity * (1 - index * .24), attack: .001, into }));
    [5230, 6480, 7920, 9350].forEach(pitch => tone({ at: from, from: pitch * (.985 + Math.random() * .03), length: .13, level: .03 * velocity, attack: .001, into }));
  },
  whip: (_, at, into) => {
    const from = at - context.currentTime;
    noise({ at: from, from: 2100, q: .7, length: .035, level: 2.6, attack: .0006, into });
    noise({ at: from + .012, from: 900, q: .8, length: .06, level: 1.4, attack: .0006, into });
  },
};
// Plays a score [{ time, voice, … }] a second at a time, and says where the music is: null when it cannot be heard
export const startBand = (score, lead = .08) => {
  if (!running()) return { heard: () => null, fade() {} };
  const bus = gain(.64, dry), start = context.currentTime + lead, late = context.outputLatency || context.baseLatency || 0;
  bus.connect(gain(.34, wet));
  let next = 0;
  return {
    heard() {
      if (!running()) return null;
      const now = context.currentTime - start;
      for (; next < score.length && score[next].time < now + 1; next++) {
        if (score[next].time > now) VOICES[score[next].voice](score[next], start + score[next].time, bus);
      }
      return now - late;
    },
    fade: (seconds = .6) => { next = score.length; bus.gain.setTargetAtTime(0, context.currentTime, seconds / 3); },
  };
};
