// What happened that day, second by second. Everything is a function of the time `e`: it can be stopped, slowed down and played backwards.
import { WAVES } from './shaders.js';
import { ground } from './engine.js';
import { STAND, figure, float } from './rig.js';
import { linear } from './place.js';
import { add, between, chain, cross, dot, frame, multiply, pitch, point, put, roll, shift, size, sub, times, unit, yaw } from './space.js';

export const END = 15.6;
export const WHEN = { arrives: 0, hello: 3.5, dare: 4.6, doubt: 5.6, up: 6.75, jump: 7.45, entry: 8.12, under: 8.62, out: 9.3, sprint: 9.5, feet: 14.15, whistle: 14.66 };
const PI = Math.PI, sin = Math.sin, cos = Math.cos;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const part = (v, a, b) => clamp((v - a) / (b - a));
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const ramp = (v, a, b) => smooth(part(v, a, b));
export const bump = (v, a, b, c, d) => ramp(v, a, b) * (1 - ramp(v, c, d)); // rises, stays, falls
const settle = (e, from, speed, fade) => (e < from ? 0 : Math.exp(-(e - from) * fade) * sin((e - from) * speed)); // rocks and calms down
const wrap = a => Math.atan2(sin(a), cos(a));

// Any mixture of two poses; words change half way
export const blend = (a, b, t) => {
  if (t <= 0) return a;
  if (t >= 1) return b;
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => blend(v, b[i], t));
  if (a && b && typeof a === 'object' && typeof b === 'object') { const out = { ...a }; for (const key in b) out[key] = key in a ? blend(a[key], b[key], t) : b[key]; return out; }
  return t < .5 ? a ?? b : b ?? a;
};

// The same waves as in the shader, away from the shore
export const sea = (x, z, t) => { let h = 0, dx = 0, dz = 0; for (const [kx, kz, a, w] of WAVES) { const p = kx * x + kz * z + w * t; h += sin(p) * a; dx += cos(p) * kx * a; dz += cos(p) * kz * a; } return [h, dx, dz]; };
export const tide = 12; // the sea was already moving when it all began

// ---------- Canoes ----------
const SEAT = .2, BACK = -.78, FRONT = .72;
export const COLOUR = { red: linear(0xe8391c), yellow: linear(0xf6b81a), violet: linear(0x7c4ee4) };
const rest = { red: [-2.2, 22.4, .04], yellow: [.05, 24.1, .05], violet: [.25, 20.5, PI + .24] };
const drift = e => 1 - (1 - part(e, 0, 3.7)) ** 2.4; // how Viola glides in and stops
export const boat = (name, e) => {
  let [x, z, h] = rest[name];
  if (name === 'violet') { const t = drift(e); x = between(8.6, x, t); z = between(13.8, z, t); h += (1 - t) * .42; }
  const [y, dx, dz] = sea(x, z, e + tide), along = dx * cos(h) - dz * sin(h), across = dx * sin(h) + dz * cos(h);
  let tip = along * .8, tilt = -across * .7, sink = 0;
  if (name === 'yellow') { tilt += -.16 * bump(e, 6.75, 7.3, 7.42, 7.6) + .3 * settle(e, 7.5, 6.2, .62); tip += .03 * settle(e, 7.5, 4.1, .6); sink = .05 * settle(e, 7.45, 7, 1); }
  if (name === 'violet') { tilt += -.17 * settle(e, 8.25, 6.6, .75) + .12 * settle(e, 8.7, 5.6, .6); sink = -.07 * bump(e, 8.4, 8.62, 8.7, 9); }
  if (name === 'red') { tilt += .05 * settle(e, 8.7, 5, .5); z += .1 * bump(e, 8.4, 10, 20, 21); }
  return { at: [x, y + .035 - sink, z], heading: h, rock: [tip, tilt], matrix: float([x, y + .035 - sink, z], h, [tip, tilt]) };
};

// ---------- People sitting in them ----------
const blink = (e, seed) => { const t = (e * .31 + seed * .37) % 1; return .06 + .94 * Math.max(0, 1 - Math.abs(t - .5) * 42); };
// Turns head and eyes towards a point: the body gives something too, if it is far to the side
const watch = (at, turn, target, { limit = 1.25, body = .25 } = {}) => {
  const d = sub(target, at), side = wrap(Math.atan2(d[0], d[2]) - turn), high = Math.atan2(d[1], Math.hypot(d[0], d[2])), twist = side * body, own = clamp(side - twist, -limit, limit);
  return { chest: [0, twist, 0], head: [-high * .7, own * .82, 0], eyes: [clamp(own * .28, -.5, .5), clamp(high * .3, -.35, .35)] };
};
const seated = (canoe, x, { lean = -.08, slump = .1 } = {}) => {
  const at = put(canoe.matrix, [x, SEAT, 0]), turn = canoe.heading + PI / 2, spot = p => put(canoe.matrix, p);
  return { at, turn, lean: lean - canoe.rock[0], side: canoe.rock[1] * .6, chest: [slump, 0, 0], head: [-.05, 0, 0],
    feet: [-1, 1].map(s => ({ space: 'world', to: spot([x + (x > .5 ? .6 : .7), .165, s * (x > .5 ? .13 : .17)]), knee: [-s * .35, 1, .3], toes: point(canoe.matrix, [.45, .9, 0]), up: point(canoe.matrix, [-.9, .45, 0]) })),
    hands: [-1, 1].map(s => ({ space: 'world', to: spot([x + .37, .31, s * .19]), elbow: [-s * .7, -.1, -.7], fingers: point(canoe.matrix, [1, -.25, -s * .1]), palm: [0, -1, 0], shape: 'relax' })) };
};
// The paddle: `beat` is where the stroke is, `power` how wide
const PADDLE = [.42, .5];
const rowing = (canoe, x, beat, power, lift = 0) => {
  const matrix = chain(canoe.matrix, shift(x + PADDLE[0] + .06 * cos(beat) * power, PADDLE[1] + lift, 0), yaw(PI / 2 + .42 * sin(beat) * power), roll(.4 * cos(beat) * power)), grips = [1, -1].map(s => {
    const bar = put(matrix, [s * .33, 0, 0]), fingers = unit(point(canoe.matrix, [1, .1, 0])), palm = point(canoe.matrix, [.1, -1, 0]);
    return { space: 'world', to: sub(sub(bar, times(fingers, .1)), times(unit(palm), .035)), elbow: [s * .8, -.7, -.25], fingers, palm, shape: 'grip' };
  });
  return { matrix, grips };
};
const oar = matrix => ({ mesh: 'paddle', a: matrix, gloss: .45 });
const hull = (mesh, canoe, tint) => ({ mesh, a: canoe.matrix, tint, gloss: .3 });
const laugh = e => .5 + .5 * sin(e * 17) * sin(e * 5.3);

// ---------- Jad ----------
const HOME = e => put(boat('yellow', e).matrix, [BACK, SEAT, 0]);
const LEAP = { from: [-.72, .92, 23.72], to: [-.48, -.12, 21.75] };
const flight = t => [between(LEAP.from[0], LEAP.to[0], t), between(LEAP.from[1], LEAP.to[1], t) + 1.02 * 4 * t * (1 - t) * .62, between(LEAP.from[2], LEAP.to[2], t)];
// Under Viola's canoe and out on the other side
const dive = t => { const u = 1 - (1 - t) ** 1.25; return [between(LEAP.to[0], -.2, u), -.12 - .78 * Math.sin(PI * clamp(u * 1.02)) ** .8, between(LEAP.to[2], 18.3, u)]; };
const DASH = WHEN.feet - WHEN.out;
const dash = t => { const u = t * t * .22 + t * .78; return [between(-.2, 1.15, smooth(t)) + .1 * sin(t * 13) * (1 - t), -.1, between(18.3, 1.75, u)]; };
const SPRINT = 5.1; // metres a second, on foot
export const where = e => { // the middle of his body
  if (e < WHEN.up) return HOME(e);
  if (e < WHEN.jump) return between(HOME(e), LEAP.from, ramp(e, WHEN.up, WHEN.jump - .02));
  if (e < WHEN.entry) return flight(part(e, WHEN.jump, WHEN.entry));
  if (e < WHEN.out) return dive(part(e, WHEN.entry, WHEN.out));
  if (e < WHEN.feet) { const p = dash(part(e, WHEN.out, WHEN.feet)); return [p[0], p[1] + sea(p[0], p[2], e + tide)[0] * .7 * smooth(part(p[2], 3, 9)), p[2]]; }
  const run = e - WHEN.feet, z = 1.75 - SPRINT * (run - .16 * (1 - Math.exp(-run * 4))), x = 1.15 + run * .34, up = ramp(e, WHEN.feet, WHEN.feet + .34);
  return [x, between(-.1, ground(x, z) + STAND - .1, up), z];
};
const beatAt = e => { const t = Math.max(0, e - WHEN.out); return t * 13.5 + 2.2 * Math.min(t, 1.2); }; // arms, in radians
const stepAt = e => Math.max(0, e - WHEN.feet) * 14.6; // legs, in radians

const tucked = (e, canoe) => { // standing up on the edge of the canoe
  const feet = [1, -1].map(s => ({ space: 'world', to: put(canoe.matrix, [BACK + .1 - s * .15, .2, -.12]), knee: [s * .3, .1, 1], toes: [0, 0, -1], up: [0, 1, 0] }));
  return { at: LEAP.from, turn: PI, lean: .55, side: 0, chest: [.35, 0, 0], head: [-.5, 0, 0], feet, hands: [1, -1].map(s => ({ space: 'chest', to: [s * .3, .2, -.42], elbow: [s * .6, .3, -1], shape: 'open' })) };
};
const stretched = (t, kick = 0) => ({ // arms ahead, like a cartoon hero
  chest: [-.12, 0, 0], head: [-.35, 0, 0], twist: 0, side: 0,
  hands: [1, -1].map(s => ({ space: 'chest', to: [s * .09, .93, -.02], elbow: [s, .2, -.35], palm: [0, 0, 1], fingers: [0, 1, 0], shape: 'flat' })),
  feet: [1, -1].map(s => ({ space: 'root', to: [s * .085, -.85 + Math.abs(kick) * .05, -.05 - kick * .2], knee: [s * .15, 0, 1], toes: [0, -1, .15], up: [0, .1, -1] })),
});
const crawl = e => {
  const a = beatAt(e), k = e * 33;
  return {
    chest: [-.1, .16 * sin(a), 0], head: [-.42, .1 * sin(a), 0], twist: .34 * sin(a), side: 0,
    hands: [1, -1].map(s => { const p = a + (s > 0 ? 0 : PI), below = sin(p); return { space: 'root', to: [s * (.27 - .07 * Math.max(0, below)), .44 + .52 * cos(p), .02 + (below > 0 ? .5 : .4) * below], elbow: [s * 1.1, .15, below > 0 ? .1 : -1.2], palm: [0, -.4, 1], shape: 'flat' }; }),
    feet: [1, -1].map(s => ({ space: 'root', to: [s * .1, -.83, -.03 + .15 * sin(k + (s > 0 ? 0 : PI))], knee: [s * .12, 0, 1], toes: [0, -1, .1], up: [0, .1, -1] })),
  };
};
export const running = (p, { high = 1, arms = 1, reach = .42 } = {}) => ({
  chest: [.05, .2 * sin(p) * arms, 0], twist: 0, side: 0,
  feet: [1, -1].map(s => { const q = p + (s > 0 ? 0 : PI), lift = Math.max(0, -sin(q)); return { space: 'root', to: [s * .1, -(STAND - .075) + .1 + lift * .4 * high, .02 + reach * cos(q) + lift * .14], knee: [s * .12, .2, 1], toes: [0, -.25 - lift * .4, 1], up: [0, 1, .2] }; }),
  hands: [1, -1].map(s => { const q = p + (s > 0 ? PI : 0); return { space: 'chest', to: [s * (.3 - .05 * cos(q)), .17 + .14 * cos(q), .12 + .3 * cos(q)], elbow: [s * .7, -.5, -1], shape: 'fist' }; }),
});
const PANIC = { look: [0, .1], blink: 0, brow: [1.1, -.7], mouth: [.75, .7, -.35, .8] };

export const jad = e => {
  const canoe = boat('yellow', e), at = where(e), violet = boat('violet', e).at, girl = add(violet, [0, .85, 0]), friend = add(boat('red', e).at, [-.78, .95, 0]);
  if (e < WHEN.jump) {
    const sit = seated(canoe, BACK, { slump: .12 }), eye = add(sit.at, [0, .75, 0]);
    const one = watch(eye, sit.turn, girl, { body: .3 }), two = watch(eye, sit.turn, friend, { body: .42, limit: 1.5 }), three = watch(eye, sit.turn, [-.6, .6, 0], { body: .35 });
    // Viola; the friend who says it; Viola again; the shore
    let aim = blend({ chest: [0, 0, 0], head: [-.04, .1, 0], eyes: [0, 0] }, one, ramp(e, 1.2, 2.1)); aim = blend(aim, two, bump(e, 4.75, 5.15, 5.55, 5.95)); aim = blend(aim, three, ramp(e, 6.2, 6.5));
    const fear = ramp(e, 5.2, 5.75), gulp = bump(e, 6.0, 6.08, 6.14, 6.28);
    const still_ = { ...sit, chest: [sit.chest[0] + .05 * sin(e * 1.7) * .4 - .12 * fear, aim.chest[1], 0], head: aim.head.map((v, i) => v + (i === 0 ? .1 * gulp : 0) + (fear * sin(e * 43) * .012)), hands: [
      { ...sit.hands[0], shape: 'relax' }, { ...sit.hands[1], shape: 'relax' }],
      face: { look: aim.eyes, blink: fear > .5 ? 0 : blink(e, 1), brow: [.15 + 1.1 * fear, -.8 * fear], mouth: [.02 + .16 * fear * (1 - gulp), .62 - .22 * fear, .3 - .75 * fear, .7 * fear] } };
    const rise = ramp(e, WHEN.up, WHEN.jump - .06);
    return ['jad', blend(still_, { ...tucked(e, canoe), face: PANIC, at: undefined }, rise), { at: at, turn: between(sit.turn, PI, rise) }];
  }
  const wet = ramp(e, WHEN.entry - .02, WHEN.entry + .05);
  if (e < WHEN.entry) { const t = part(e, WHEN.jump, WHEN.entry), take = blend({ ...tucked(e, canoe), twist: 0 }, stretched(t), ramp(t, 0, .34)); return ['swimmer', { ...take, face: PANIC }, { at, turn: PI, lean: between(.55, 2.25, t ** .8), wet }]; }
  if (e < WHEN.feet) {
    const next = where(e + .02), way = sub(next, at), slope = Math.atan2(way[1], Math.abs(way[2])), swims = ramp(e, WHEN.out - .12, WHEN.sprint), body = blend(stretched(0, sin(e * 19)), crawl(e), swims);
    const rise = ramp(e, WHEN.feet - .12, WHEN.feet);
    return ['swimmer', { ...body, face: { ...PANIC, mouth: [swims > .5 ? .5 : .05, .6, -.3, .7], look: [0, .2] } }, { at, turn: PI - (way[0] / Math.max(.01, Math.abs(way[2]))) * .8, lean: PI / 2 - slope * .8 - .05 * swims - rise * .1, wet: 1 }];
  }
  const p = stepAt(e), up = ramp(e, WHEN.feet, WHEN.feet + .34), stride = running(p, { high: 1.15 - .3 * ramp(e, 14.6, 15.2) });
  return ['swimmer', { ...blend(crawl(e), stride, up), head: blend([-.42, 0, 0], [-.1, .1 * sin(p), 0], up), face: PANIC }, { at: [at[0], at[1] + .05 * Math.abs(sin(p)) * up, at[2]], turn: PI + .06, lean: between(PI / 2 - .05, .24, up), wet: 1 }];
};

// ---------- The others ----------
const daniele = e => {
  const canoe = boat('red', e), sit = seated(canoe, BACK), eye = add(sit.at, [0, .75, 0]), him = add(where(Math.min(e, WHEN.jump)), [0, .7, 0]), girl = add(boat('violet', e).at, [0, .8, 0]), runs = add(where(e), [0, .4, 0]);
  const row = rowing(canoe, BACK, e * 2.1, .55 * (1 - ramp(e, 2.6, 3.4)), -.08 * ramp(e, 2.6, 3.4) * 1.2);
  let aim = blend(watch(eye, sit.turn, girl, { body: .15 }), watch(eye, sit.turn, him, { body: .45 }), ramp(e, 3.9, 4.35)); aim = blend(aim, watch(eye, sit.turn, girl, { body: .35 }), bump(e, 4.95, 5.2, 5.45, 5.7)); aim = blend(aim, watch(eye, sit.turn, runs, { body: .4 }), ramp(e, 7.6, 7.9));
  const says = bump(e, 4.6, 4.66, 5.2, 5.3), chat = says * Math.abs(sin((e - 4.6) * 11)), shock = bump(e, 7.5, 7.65, 9.2, 9.8), palm = ramp(e, 10.1, 10.6), nudge = bump(e, 4.4, 4.75, 5.3, 5.8);
  const thumb = { space: 'chest', to: [.2, .42, .42], elbow: [.8, -.5, -.3], fingers: [.55, .55, .6], palm: [-.6, .2, .3], shape: 'point' }, face_ = { space: 'head', to: [-.02, -.125, .275], elbow: [.9, -.6, .3], fingers: [-.1, 1, -.12], palm: [0, .05, -1], shape: 'open' };
  let left = blend(row.grips[0], { space: 'world', to: put(multiply(shift(...sit.at), yaw(sit.turn)), [.42, .55, .42]), elbow: [.8, -.5, -.3], fingers: unit(sub(girl, eye)), palm: [0, -1, .1], shape: 'point' }, nudge); if (palm > 0) left = palm < .5 ? { ...left } : { ...face_ };
  if (palm > 0 && palm < 1) { const from = row.grips[0].to, body = figureSpot(sit, aim, [-.02, -.125, .275]); left = { ...(palm < .5 ? row.grips[0] : { ...face_, space: 'world', fingers: [0, 1, 0], palm: [cos(sit.turn), 0, 0] }), space: 'world', to: between(from, body, palm) }; if (palm >= .5) { left.fingers = [0, 1, 0]; left.palm = [-1, 0, 0]; } }
  const shake = palm * .16 * sin(e * 5.2) * (1 - ramp(e, 13.5, 14.5));
  return ['daniele', { ...sit, chest: [sit.chest[0] + .1 * palm, aim.chest[1], 0], head: [aim.head[0] + .22 * palm, aim.head[1] * (1 - .6 * palm) + shake, -.05 * nudge], hands: [left, row.grips[1]],
    face: { look: aim.eyes, blink: palm > .5 ? .95 : blink(e, 2), brow: [.2 + .7 * nudge + 1.2 * shock - .4 * palm, .25 * palm], mouth: [Math.max(.55 * chat, .8 * shock), .66 + .08 * nudge - .2 * shock, .5 + .35 * nudge - .5 * shock - .7 * palm, .8 * says], crooked: .45 * nudge } }, {}, [hull('canoe', canoe, COLOUR.red), oar(row.matrix)]];
};
// Where a point of the head is, roughly, for a hand on its way there
const figureSpot = (sit, aim, p) => { const chest = chain(shift(...sit.at), yaw(sit.turn), pitch(sit.lean), shift(0, .1, 0), yaw(aim.chest[1]), shift(0, -.1, 0)); return put(chain(chest, shift(0, .53, -.018), yaw(aim.head[1] * .4), shift(0, .172, .014)), p); };

const dunia = e => {
  const canoe = boat('red', e), sit = seated(canoe, FRONT), eye = add(sit.at, [0, .72, 0]), girl = add(boat('violet', e).at, [0, .8, 0]), aim = blend(watch(eye, sit.turn, girl, { body: .2 }), watch(eye, sit.turn, add(where(e), [0, .4, 0]), { body: .3 }), ramp(e, 7.5, 7.9)), fun = ramp(e, 9.4, 10), ha = laugh(e) * fun, hello = bump(e, 3.3, 3.7, 4.7, 5.1);
  const wave = { space: 'chest', to: [.36 + .07 * sin(e * 11), .66, .14], elbow: [.9, -.6, .1], fingers: [.15 * sin(e * 11), 1, .1], palm: [0, 0, 1], shape: 'open' };
  return ['dunia', { ...sit, chest: [sit.chest[0] - .06 + ha * .12 * fun, aim.chest[1], 0], head: [aim.head[0] - .16 * fun * (1 - ha), aim.head[1], .07 * fun], hands: [blend(chestSpace(sit, sit.hands[0]), wave, hello), sit.hands[1]], face: { mouth: [.65 * ha + .3 * bump(e, 7.5, 7.7, 9, 9.5), .7, .7, 1], brow: [.3, 0] } }, {}];
};
const chestSpace = (sit, hand) => { const back = undoRoot(sit), p = put(back, hand.to); return { ...hand, space: 'chest', to: p, fingers: point(back, hand.fingers), palm: point(back, hand.palm) }; };
const undoRoot = sit => { const m = chain(shift(...sit.at), yaw(sit.turn), pitch(sit.lean)), at = [m[12], m[13], m[14]], c = i => [m[i], m[i + 1], m[i + 2]]; return [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, -dot(c(0), at), -dot(c(4), at), -dot(c(8), at), 1]; };

const sorella = e => {
  const canoe = boat('yellow', e), sit = seated(canoe, FRONT), eye = add(sit.at, [0, .72, 0]), girl = add(boat('violet', e).at, [0, .8, 0]), row = rowing(canoe, FRONT, e * 1.9 + 1, .5 * (1 - ramp(e, 2.4, 3.2)) + .5 * bump(e, 7.5, 7.7, 9.6, 10.6) * .8, .12 * bump(e, 7.5, 7.7, 9.6, 10.6)), aim = blend(watch(eye, sit.turn, girl, { body: .2 }), watch(eye, sit.turn, add(where(e), [0, .4, 0]), { body: .3 }), ramp(e, 7.6, 8)), shock = bump(e, 7.5, 7.7, 9.8, 10.6), fun = ramp(e, 10.8, 11.4), ha = laugh(e + .4) * fun;
  return ['sorella', { ...sit, chest: [sit.chest[0] - .1 * shock + ha * .1, aim.chest[1], -.14 * settle(e, 7.5, 6.2, .7)], head: [aim.head[0] - .12 * fun, aim.head[1], .2 * settle(e, 7.5, 6.2, .7)], hands: row.grips, face: { mouth: [Math.max(.85 * shock, .6 * ha), .56 + .14 * fun, -.1 + .8 * fun, 1], brow: [.3 + shock, 0] } }, {}, [hull('canoe', canoe, COLOUR.yellow), oar(row.matrix)]];
};
export const viola = (e, { own = false } = {}) => { // `own`: as she sees it herself
  const canoe = boat('violet', e), x = -.1, sit = seated(canoe, x), eye = add(sit.at, [0, .72, 0]), group = [-.6, .8, 23.6], him = add(where(e), [0, .5, 0]), row = rowing(canoe, x, e * 5.2, 1.1 * (1 - ramp(e, 2.7, 3.4)), -.06 * ramp(e, 2.7, 3.4));
  let aim = blend(watch(eye, sit.turn, group, { body: .1 }), watch(eye, sit.turn, him, { body: .4 }), ramp(e, 7.5, 7.75)); // follows him: over, into the water, under her own seat…
  const lost = bump(e, 8.75, 9, 9.6, 9.9), search = { chest: [0, .5 * sin((e - 8.75) * 6.2), 0], head: [.35, .7 * sin((e - 8.75) * 6.2), 0], eyes: [0, -.3] }; aim = blend(aim, search, lost); aim = blend(aim, watch(eye, sit.turn, him, { body: .55, limit: 1.4 }), ramp(e, 9.6, 10.1));
  const hello = ramp(e, WHEN.hello, 3.85) * (1 - .55 * ramp(e, 10.6, 11.6)), swing = sin(e * 10.5) * (1 - ramp(e, 7.4, 7.7)), flinch = bump(e, 8.1, 8.2, 8.6, 9);
  const wave = own ? { space: 'head', to: [-.27 - .06 * swing, -.13 - .1 * ramp(e, 10.8, 11.8), .47], elbow: [-.7, -1, .1], fingers: [-.2 * swing, 1, .1], palm: [0, 0, 1], shape: 'open' } : { space: 'chest', to: [-.34 - .08 * swing, .68 - .14 * ramp(e, 10.6, 11.6), .16], elbow: [-.9, -.6, .1], fingers: [-.18 * swing, 1, .1], palm: [0, 0, 1], shape: 'open' };
  return ['viola', { ...sit, chest: [sit.chest[0] - .16 * flinch, aim.chest[1], .1 * settle(e, 8.25, 6.6, .8)], head: aim.head, hands: [row.grips[0], own ? wave : blend(chestSpace(sit, row.grips[1]), wave, hello)], face: { look: aim.eyes, blink: flinch > .3 ? .9 : blink(e, 4), mouth: [.3 * flinch, .6, .5 - .7 * ramp(e, 9, 10), .5], brow: [.4, 0] }, wet: .8 * ramp(e, 8.2, 8.4) }, {}, [hull('kayak', canoe, COLOUR.violet), oar(row.matrix)]];
};

// The shirt he was wearing stays where it was, thinks about it, and falls
const shirt = e => {
  if (e < WHEN.jump) return [];
  const canoe = boat('yellow', e), up = [-.72, .92, 23.72], fall = Math.max(0, e - 8.95), down = put(canoe.matrix, [BACK + .06, .27, 0]), t = Math.min(1, (4.9 * fall * fall) / Math.max(.1, up[1] - down[1])), flat = ramp(e, 9.22, 9.4), puzzled = .05 * sin((e - 7.45) * 7) * (1 - part(e, 7.45, 8.9));
  const m = chain(shift(...between(up, down, t)), yaw(PI / 2 + .3 + .9 * t), pitch(.08 * (1 - t) + 1.2 * flat), roll(puzzled + .1 * sin(fall * 9) * (1 - flat)), size(1.12, 1 - .15 * flat, 1.08 - .7 * flat)), cloth = { tint: linear(0x1f8f9e), gloss: .92 };
  const arm = s => ({ mesh: 'sleeve', a: chain(m, shift(s * .185, .375, 0), roll(s * (1.35 - .6 * t))), ...cloth });
  return [{ mesh: 'tee', a: m, ...cloth }, arm(1), arm(-1)];
};

export const CAST = { jad, daniele, dunia, sorella, viola };
export const person = (name, e, how) => { const [look, now, body = {}, extra = []] = CAST[name](e, how), made = figure(look, { ...now, ...body }); made.items.push(...extra); return made; };

export const BUOY = [-3.3, 17.1];
export const buoyAt = e => { const [x, z] = BUOY, [y, dx, dz] = sea(x, z, e + tide); return chain(shift(x, y - .03, z), yaw(2.35), pitch(-dz * 1.6), roll(dx * 1.6)); };
// `from`: the camera is in the eyes of Viola, or in the buoy, and does not see itself
export const scene = (e, { from, without } = {}) => {
  const people = Object.fromEntries(Object.keys(CAST).filter(name => name !== without).map(name => [name, person(name, e, name === 'viola' ? { own: from === 'viola' } : undefined)]));
  if (from === 'viola') people.viola.items = people.viola.items.filter(item => !/^(viola\.|eye|lid|blouse|sleeveS)/.test(item.mesh));
  const items = [...Object.values(people).flatMap(p => p.items), ...shirt(e), ...(from === 'buoy' ? [] : [{ mesh: 'buoy', a: buoyAt(e), gloss: .4 }])];
  const boats = ['red', 'yellow', 'violet'].flatMap(name => { const b = boat(name, e); return [b.at[0], b.at[2], cos(b.heading), -sin(b.heading)]; });
  const level = ['red', 'yellow', 'violet'].reduce((sum, name) => { const [x, , z] = boat(name, e).at; return sum + sea(x, z, e + tide)[0] / 3; }, 0);
  return { people, items, boats, level, ...water(e) };
};

// ---------- What the water remembers ----------
const chance = seed => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
const RINGS = [], FOAM = [], DROPS = [];
export const STROKES = [], STEPS = []; // when a hand or a foot is heard
{
  const rnd = chance(77), drop = (at, born, speed, life, size, type) => DROPS.push(...at, born, ...speed, life, size, type, rnd(), 0);
  const burst = (at, born, many, { up = 3, out = 1.4, push = [0, 0], size: s = .010, spread = .12, over = .06 }) => { for (let i = 0; i < many; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()), v = up * (.35 + .65 * rnd()) * (1.15 - .5 * r); drop([at[0] + cos(a) * r * spread, at[1], at[2] + sin(a) * r * spread], born + rnd() * over, [cos(a) * out * r + push[0], v, sin(a) * out * r + push[1]], 2.4, s * (.45 + rnd() ** 3 * 1.9), 0); } };
  const mist = (at, born, many, wide, high) => { for (let i = 0; i < many; i++) { const a = rnd() * 6.283, r = rnd(); drop([at[0] + cos(a) * wide * r * .4, at[1] + .08, at[2] + sin(a) * wide * r * .4], born + rnd() * .1, [cos(a) * wide * r * 1.4, high * (.4 + rnd() * .8), sin(a) * wide * r * 1.4], .8 + rnd() * .7, .16 + rnd() * .22, 2); } };
  const bubbles = (at, born, many, wide, s = .012, life = 1.6) => { for (let i = 0; i < many; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * wide; drop([at[0] + cos(a) * r, at[1] + (rnd() - .5) * wide, at[2] + sin(a) * r], born + rnd() * .12, [(rnd() - .5) * .9, .22 + rnd() * .5, (rnd() - .5) * .9], life * (.5 + rnd()), s * (.35 + rnd() ** 2 * 1.8), 1); } };
  const ring = (x, z, t, strength) => RINGS.push([x, z, t, strength]), foam = (x, z, t, strength) => FOAM.push([x, z, t, strength]);
  // The great dive: a crown, a column, spray over Viola
  const E = WHEN.entry, [ex, , ez] = LEAP.to;
  burst([ex, .02, ez], E, 900, { up: 4.6, out: 2.5, push: [.1, -.9], size: .0105, spread: .3, over: .1 }); burst([ex, .02, ez - .1], E + .12, 460, { up: 5.6, out: .7, push: [0, -.3], size: .0115, spread: .14, over: .16 }); burst([ex, .02, ez], E + .02, 300, { up: 2.4, out: 3.6, size: .009, spread: .34 }); mist([ex, 0, ez], E, 34, .7, 1.5);
  ring(ex, ez, E, 1.5); ring(ex + .1, ez - .1, E + .16, 1.1); ring(ex, ez, E + .42, .7); for (let i = 0; i < 6; i++) foam(ex + cos(i * 1.05) * .4, ez + sin(i * 1.05) * .35, E + .03 * i, .8); foam(ex, ez, E, 1.3);
  for (let i = 0; i < 26; i++) { const t = E + i * .042, p = where(t); bubbles(p, t, i < 8 ? 34 : 12, i < 8 ? .34 : .2, .013, 1.9); }
  // Coming out, then the fastest crawl on record: every arm, every kick
  { const p = where(WHEN.out); burst([p[0], .02, p[2] - .5], WHEN.out - .04, 150, { up: 2.6, out: 1.2, push: [0, -1.6], size: .011, spread: .2 }); ring(p[0], p[2] - .4, WHEN.out, .8); foam(p[0], p[2] - .3, WHEN.out, .8); }
  for (let t = WHEN.sprint - .1, last = 0; t < WHEN.feet; t += .008) { const beat = Math.floor((beatAt(t) + .5) / PI); if (beat !== last) { if (last) { STROKES.push(t); const p = where(t), s = beat % 2 ? 1 : -1; burst([p[0] + s * .24, .02, p[2] - .95], t, 30, { up: 2.2, out: 1, push: [0, -.8], size: .0095, spread: .1 }); ring(p[0] + s * .24, p[2] - .9, t, .34); bubbles([p[0] + s * .2, -.2, p[2] - .7], t, 12, .12, .01, 1.1); } last = beat; } }
  for (let t = WHEN.sprint; t < WHEN.feet + .1; t += .03) { const p = where(t); burst([p[0], .03, p[2] + .92], t, 9, { up: 2.7, out: .75, push: [0, 1.9], size: .0105, spread: .13, over: .03 }); bubbles([p[0], -.14, p[2] + .85], t, 5, .16, .011, 1.2); }
  for (let t = WHEN.sprint; t < WHEN.feet; t += .135) { const p = where(t); foam(p[0], p[2] + .8, t, .78); }
  for (let t = WHEN.sprint; t < WHEN.feet; t += .24) { const p = where(t); mist([p[0], .05, p[2] + 1], t, 2, .3, .8); ring(p[0], p[2] - .2, t, .3); }
  // Running through the shallows
  for (let t = WHEN.feet + .1, last = Math.floor(stepAt(t) / PI); t < 15.2; t += .008) { const step = Math.floor(stepAt(t) / PI); if (step !== last) { last = step; STEPS.push(t); const p = where(t), s = step % 2 ? 1 : -1; if (p[2] > -.5) { burst([p[0] + s * .1, .02, p[2] - .25], t, 90, { up: 3, out: 1.7, push: [0, -1.1], size: .012, spread: .12 }); foam(p[0] + s * .1, p[2] - .2, t, .9); ring(p[0] + s * .1, p[2] - .2, t, .5); } } }
  // Drips from the paddles while Viola arrives, and from the hulls
  for (let t = .1; t < 3.2; t += .604) { const b = boat('violet', t), s = Math.round(t / .604) % 2 ? 1 : -1, p = put(b.matrix, [.3, 0, s * .8]); burst([p[0], .02, p[2]], t, 16, { up: 1.3, out: .5, size: .008, spread: .08 }); ring(p[0], p[2], t, .3); }
  for (let i = 0; i < 7; i++) { ring(rest.yellow[0] - .4 + i * .2, rest.yellow[1] + (i % 2 ? .5 : -.5), 7.5 + i * .26, .34); ring(rest.violet[0] - .3 + i * .15, rest.violet[1] + (i % 2 ? .45 : -.45), 8.4 + i * .24, .3); }
}
RINGS.sort((a, b) => a[2] - b[2]); FOAM.sort((a, b) => a[2] - b[2]);
export const drops = DROPS;
const alive = (list, e, most, longest) => { const out = []; for (let i = list.length - 1; i >= 0 && out.length < most * 4; i--) { const [x, z, t, s] = list[i], age = e - t; if (age >= 0 && age < longest) out.push(x, z, age, s); } return out; };
const water = e => ({ rings: alive(RINGS, e, 36, 4.5), foams: alive(FOAM, e, 48, 9) });

// Footprints on the sand: a picture that knows when each one was made
export const footprints = () => {
  const W = 1024, H = 1316, data = new Uint8Array(W * H * 4); for (let i = 0; i < data.length; i += 4) { data[i] = 128; data[i + 2] = 128; }
  for (let t = WHEN.feet + .1, last = Math.floor(stepAt(t) / PI); t < END + .2; t += .004) { const step = Math.floor(stepAt(t) / PI); if (step === last) continue; last = step; const p = where(t), s = step % 2 ? 1 : -1, cx = (p[0] + s * .1 + 7) / 14 * W, cz = (p[2] - .32 + 15) / 18 * H, k = W / 14; if (p[2] > .3) continue; for (let j = -14; j <= 14; j++) for (let i = -9; i <= 9; i++) { const x = i / k / .052, z = j / k / .14, heel = Math.hypot(x, z) - (z < 0 ? .1 * Math.cos(x * 2) : 0); if (heel > 1.25) continue; const at = (Math.round(cz + j) * W + Math.round(cx + i)) * 4, deep = Math.max(0, 1 - Math.abs(heel - .85) * 2.4), a = Math.atan2(j, i); data[at] = 128 + cos(a) * 110 * deep; data[at + 2] = 128 + sin(a) * 110 * deep; data[at + 1] = Math.min(255, t * 8); data[at + 3] = 255 * Math.min(1, (1.25 - heel) * 4); } }
  return [W, H, data];
};
