// A crowd made of arithmetic, in a worker so that nobody has to wait for it: many throats, one after the other, added up.
const RATE = 24000, BLOCK = 48;
const VOWELS = { a: [740, 1240, 2550], e: [500, 1820, 2560], i: [300, 2220, 2950], o: [500, 900, 2480], u: [330, 760, 2420] };
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a), pick = list => list[Math.floor(Math.random() * list.length)];
const ease = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

const sing = ({ seconds, many, low, high, vowels, bend = [1, 1, 1], late = .15, talk, laugh, loop = 0, air = 0 }) => {
  const total = Math.round((seconds + loop) * RATE), left = new Float32Array(total), right = new Float32Array(total);
  for (let i = 0; i < many; i++) {
    const base = low * (high / low) ** Math.random(), starts = rnd(0, late), side = rnd(.08, .92), l = Math.cos(side * Math.PI / 2), r = Math.sin(side * Math.PI / 2), size = rnd(.92, 1.1), own = rnd(.95, 1.05);
    const loud = rnd(.45, 1) * 3.2 / many, stop = seconds * rnd(.55, .85), sway = rnd(4.6, 6.4), sways = rnd(0, 6), giggle = rnd(4.4, 5.8), breath = rnd(.12, .4);
    let phase = Math.random(), f = VOWELS[vowels[0]].slice(), now = VOWELS[vowels[0]], level = 0, aim = 0, tune = 1, until = 0;
    const y1 = [0, 0, 0], y2 = [0, 0, 0], a1 = [0, 0, 0], a2 = [0, 0, 0], g = [0, 0, 0]; let old = 0, older = 0;
    for (let n = 0; n < total; n += BLOCK) {
      const t = n / RATE; let pitch;
      if (talk) { // people chatting: syllables, pauses, their own tune
        if (t >= until) { const says = Math.random() < .74; until = t + (says ? rnd(.09, .2) : rnd(.12, .6)); aim = says ? rnd(.35, 1) : 0; if (says) { now = VOWELS[pick(['a', 'e', 'i', 'o', 'a', 'e'])]; tune = rnd(.86, 1.25); } }
        else if (until - t < .03) aim *= .5;
        pitch = base * tune; level += (aim - level) * .1;
      } else {
        const k = t / seconds; pitch = base * own * (k < .28 ? bend[0] + (bend[1] - bend[0]) * ease(k / .28) : bend[1] + (bend[2] - bend[1]) * ease((k - .28) / .72));
        now = VOWELS[vowels[Math.min(vowels.length - 1, Math.floor(k * vowels.length))]];
        level = ease((t - starts) / .16) * (1 - ease((t - stop) / (seconds - stop)));
        if (laugh) { const beat = (t - starts) * giggle; level *= beat > 0 ? Math.max(0, Math.sin((beat % 1) * Math.PI * 1.35)) * (1 - .4 * k) : 0; pitch *= 1 - .1 * (beat % 1); }
      }
      pitch *= 1 + .017 * Math.sin(t * sway * 6.283 + sways);
      for (let k = 0; k < 3; k++) { // three resonances: that is a vowel
        f[k] += (now[k] * size - f[k]) * .045; const w = 6.2832 * f[k] / RATE, q = [5, 8, 10][k], al = Math.sin(w) / (2 * q), a0 = 1 + al;
        g[k] = al / a0 * [1.9, 1.3, .7][k]; a1[k] = -2 * Math.cos(w) / a0; a2[k] = (1 - al) / a0;
      }
      const step = pitch / RATE, end = Math.min(total, n + BLOCK), force = level * loud;
      if (force < 1e-5) { phase = (phase + step * BLOCK) % 1; continue; }
      for (let j = n; j < end; j++) {
        phase += step; if (phase >= 1) phase -= 1;
        let saw = 2 * phase - 1; if (phase < step) { const p = phase / step; saw -= p + p - p * p - 1; } else if (phase > 1 - step) { const p = (phase - 1) / step; saw -= p * p + p + p + 1; }
        const x = saw + (Math.random() * 2 - 1) * breath; let sum = 0;
        for (let k = 0; k < 3; k++) { const y = g[k] * (x - older) - a1[k] * y1[k] - a2[k] * y2[k]; y2[k] = y1[k]; y1[k] = y; sum += y; }
        older = old; old = x; sum *= force; left[j] += sum * l; right[j] += sum * r;
      }
    }
  }
  if (air) { // everybody else, too far away to be told apart
    for (const side of [left, right]) { let a = 0, b = 0; for (let j = 0; j < total; j++) { const t = j / RATE / seconds, force = talk ? .5 : ease(t / .12) * (1 - ease((t - .5) / .5)), x = Math.random() * 2 - 1; a += (x - a) * .22; b += (a - b) * .07; side[j] += (a - b) * air * force; } }
  }
  if (loop) { // the end melts into the beginning
    const n = Math.round(loop * RATE), length = total - n;
    return [left, right].map(from => { const to = from.slice(0, length); for (let j = 0; j < n; j++) { const k = j / n; to[j] = from[j] * Math.sqrt(k) + from[length + j] * Math.sqrt(1 - k); } return to; });
  }
  return [left, right];
};

onmessage = ({ data: [name, score] }) => { const sides = sing(score); postMessage([name, RATE, sides], sides.map(side => side.buffer)); };
