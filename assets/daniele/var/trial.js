// On the beach, after the event: the referee goes to the monitor, decides, and pulls out the card.
import { ground } from './engine.js';
import { STAND, figure } from './rig.js';
import { MONITOR } from './place.js';
import { blend, bump, clamp, part, ramp, running, smooth } from './story.js';
import { add, between, chain, multiply, pitch, point, put, roll, shift, size, sub, yaw } from './space.js';

const PI = Math.PI, sin = Math.sin, cos = Math.cos;
const on = (x, z, lower = 0) => [x, ground(x, z) + STAND - lower, z];
export const WATCH = [MONITOR[0] + .1, MONITOR[1] + 1.12]; // where he stands to look at it
export const STOP = [-.55, -4.1]; // where he gives the sentence
export const GUILTY = [1.35, -3.3]; // where Jad waits for it
const wrap = a => Math.atan2(sin(a), cos(a));
const toward = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]);

const feet = (wide = .12, ahead = 0) => [1, -1].map(s => ({ space: 'root', to: [s * wide, -(STAND - .072), s * ahead], knee: [s * .25, .1, 1], toes: [s * .28, 0, 1], up: [0, 1, 0] }));
const hanging = [1, -1].map(s => ({ space: 'chest', to: [s * .31, -.1, .08], elbow: [s * .6, -.2, -1], shape: 'relax' }));
const ear = { space: 'head', to: [.235, -.03, -.02], elbow: [1, -.7, .1], fingers: [-.5, .85, .1], palm: [-1, -.2, 0], shape: 'open' }; // a hand on the headset
const breathe = t => .012 * sin(t * 2.2);
const blink = (t, seed) => .06 + .94 * Math.max(0, 1 - Math.abs((t * .29 + seed) % 1 - .5) * 42);
// Lips for what is being said: `loud` comes from the voice, or from a rhythm of syllables
export const talk = (t, on_ = 1) => on_ * (.16 + .5 * Math.abs(sin(t * 10.7) * sin(t * 6.1 + 1)) + .2 * Math.abs(sin(t * 17.3)));

// ---------- The referee ----------
// Watching the replay: weight on one leg, a hand on the ear, small nods
export const watching = t => {
  const look = { chest: [.12 + breathe(t), 0, 0], head: [.1 + .05 * sin(t * .9), .06 * sin(t * .53), .05 * sin(t * .37)], feet: feet(.15), hands: [ear, { space: 'chest', to: [-.2, .02, .26], elbow: [-1, -.4, -.4], fingers: [1, .1, .3], palm: [0, .2, -1], shape: 'fist' }],
    face: { look: [.12 * sin(t * 1.7), .02], blink: blink(t, .2), brow: [-.2 + .4 * bump(t % 5, 1.5, 1.9, 2.8, 3.3), .7], mouth: [.02, .5, -.25, 0], crooked: .3 } };
  return figure('referee', { ...look, at: on(...WATCH), turn: PI, lean: .06 });
};

// On his way to the monitor: `t` goes from 0 to 2.6
export const arriving = t => {
  const from = [1.9, -4.6], way = part(t, 0, 2.1), go = 1 - (1 - way) ** 1.6, x = between(from[0], WATCH[0], go), z = between(from[1], WATCH[1], go), stride = go * 26, moving = 1 - ramp(t, 1.7, 2.15), there = ramp(t, 3, 3.5);
  const rest = { chest: [.12, 0, 0], head: [.1, 0, 0], feet: feet(.15), hands: [ear, { space: 'chest', to: [-.2, .02, .26], elbow: [-1, -.4, -.4], fingers: [1, .1, .3], palm: [0, .2, -1], shape: 'fist' }], twist: 0, side: 0 };
  const now = blend(rest, { ...running(stride, { high: .8, reach: .36 }), head: [-.02, 0, 0] }, moving), at = on(x, z); at[1] += moving * .045 * Math.abs(sin(stride)) - .01;
  return figure('referee', { ...now, at, turn: toward(from, WATCH) + wrap(PI - toward(from, WATCH)) * there, lean: .13 * moving + .06 * there, face: { look: [0, 0], blink: blink(t, .1), brow: [-.1, .7], mouth: [.08, .55, -.2, .4] } });
};

// The announcement. `t` starts when he leaves the monitor
export const ACT = { turn: .2, run: .75, stop: 2.35, frame: 2.55, framed: 4.35, speak: 4.6, pocket: 9.0, card: 9.75, fall: 10.5, end: 14.5 };
export const RECT = [[0, .6], [.36, .6], [.36, .22], [0, .22]]; // the television, drawn in the air with two fingers
const drawn = t => { const u = clamp(t) * 3, i = Math.min(2, Math.floor(u)), f = smooth(u - i); return between(RECT[i], RECT[i + 1], f); };
export const referee = (t, { colour = [1, 0, 0], point: sends = false } = {}) => { // a card, or an arm towards the sea
  const way = part(t, ACT.run, ACT.stop), go = smooth(way), x = between(WATCH[0], STOP[0], go), z = between(WATCH[1], STOP[1], go), heading = toward(WATCH, STOP), face_ = toward(STOP, GUILTY);
  const turn = t < ACT.stop - .25 ? PI + wrap(heading - PI) * ramp(t, ACT.turn, ACT.run + .2) : between(heading, face_, ramp(t, ACT.stop - .25, ACT.stop + .2));
  const stride = go * 15.5, moving = bump(t, ACT.run, ACT.run + .2, ACT.stop - .2, ACT.stop + .05);
  let now = { chest: [breathe(t), 0, 0], head: [0, 0, 0], feet: feet(.13), hands: hanging.map(h => ({ ...h })), twist: 0, side: 0 };
  now = blend(now, { ...running(stride, { high: .8, reach: .34 }), head: [-.05, 0, 0] }, moving);
  const framing = bump(t, ACT.frame - .2, ACT.frame + .1, ACT.framed, ACT.framed + .25), spot = drawn((t - ACT.frame - .1) / (ACT.framed - ACT.frame - .25));
  if (framing > 0) now.hands = now.hands.map((h, i) => { const s = i ? -1 : 1; return blend(h, { space: 'chest', to: [s * (spot[0] + .03), spot[1] - .14, .44], elbow: [s * .9, -.7, -.3], fingers: [-s * .12, 1, .15], palm: [0, .1, -1], shape: 'point' }, framing); });
  const speaks = bump(t, ACT.speak - .25, ACT.speak, ACT.pocket + 1.8, ACT.pocket + 2.2), mic = bump(t, ACT.speak - .3, ACT.speak + .1, ACT.pocket - .35, ACT.pocket);
  if (mic > 0) now.hands[0] = blend(now.hands[0], ear, mic);
  const pocket = bump(t, ACT.pocket - .25, ACT.pocket + .12, ACT.card - .32, ACT.card - .16), high = ramp(t, ACT.card - .3, ACT.card);
  const chestPocket = { space: 'chest', to: [-.02, .33, .22], elbow: [-1, -.5, .1], fingers: [.75, -.25, -.55], palm: [-.3, .1, -1], shape: 'pinch' }, raised = { space: 'chest', to: [-.24, .905, .06], elbow: [-1, .1, -.2], fingers: [.04, 1, .05], palm: [0, 0, 1], shape: 'pinch' };
  if (sends) { const sea = { space: 'chest', to: [-.62, .47, .12], elbow: [-.6, -.8, -.4], fingers: [-1, .06, .2], palm: [0, -1, 0], shape: 'point' }; now.hands[1] = blend(now.hands[1], sea, high); }
  else if (pocket > 0) now.hands[1] = blend(now.hands[1], chestPocket, pocket);
  if (!sends && high > 0) now.hands[1] = blend(chestPocket, raised, high);
  const words = speaks * (t < ACT.pocket - .1 || t > ACT.card - .1 ? talk(t) : 0), stern = ramp(t, ACT.frame, ACT.speak);
  now.chest = [now.chest[0] - .05 * stern - .07 * high, now.chest[1], .05 * high];
  now.head = [now.head[0] - .04 * stern + .03 * sin(t * 6.3) * speaks - .06 * high, now.head[1] + .05 * sin(t * 2.7) * speaks, .02 * sin(t * 3.9) * speaks];
  now.face = { look: [0, .02], blink: high > .5 ? .06 : blink(t, .4), brow: [.05 + .25 * sin(t * 4.4) * speaks - .3 * stern, .55 + .3 * stern], mouth: [words, .6, -.12, .7 * speaks], squint: .5 * stern };
  const at = on(x, z); at[1] += moving * .045 * Math.abs(sin(stride)) - .01;
  const made = figure('referee', { ...now, at, turn, lean: .13 * moving });
  if (t > ACT.pocket + .1) { // the card
    const grip = made.joints.gripR;
    if (colour && t > ACT.card - .32) made.items.push({ mesh: 'card', a: chain(grip, shift(-.045, -.178, .064), pitch(-.16), size(1.75)), kind: 10, tint: colour, glow: 1.05, mirror: false });
  }
  return { ...made, at, turn, spot, framing };
};

// ---------- The accused ----------
// He waits, breathless; `t` as above. Before the referee moves, t is negative
export const accused = (t, mood = 'red') => {
  const worry = ramp(t, ACT.frame, ACT.speak), sad = mood === 'yellow' ? 0 : 1, hit = ramp(t, ACT.card, ACT.card + .28), kneel = sad * ramp(t, ACT.fall, ACT.fall + .55), down = sad * ramp(t, ACT.fall + 1.15, ACT.fall + 1.85), pant = sin(t * 5.4), turn = toward(GUILTY, t < ACT.run ? WATCH : between(WATCH, STOP, part(t, ACT.run, ACT.stop)));
  const hips = [1, -1].map(s => ({ space: 'root', to: [s * .185, .1, .01], elbow: [s * 1, 0, -.35], fingers: [-s * .55, -.5, .75], palm: [-s * .8, 0, -.4], shape: 'open' })), pray = [1, -1].map(s => ({ space: 'chest', to: [s * .034, .17 + .03 * sin(t * 7), .36], elbow: [s * .9, -.8, 0], fingers: [0, .95, .35], palm: [-s, 0, 0], shape: 'flat' })), hair = [1, -1].map(s => ({ space: 'head', to: [s * .19, .13, .03], elbow: [s * 1, .25, .15], fingers: [-s * .62, .72, -.1], palm: [-s * .6, -.5, -.1], shape: 'open' }));
  let hands = blend(hips, pray, worry); hands = blend(hands, sad ? hair : [1, -1].map(s => ({ space: 'chest', to: [s * .42, .16 + .02 * sin(t * 6), .3], elbow: [s * .8, -.8, -.3], fingers: [s * .5, .1, .9], palm: [0, 1, .1], shape: 'open' })), ramp(t, ACT.card + .1, ACT.card + .4)); // «Io?»
  const legs = feet(.13), knees = [1, -1].map(s => ({ space: 'root', to: [s * .13, -.42, -.36], knee: [s * .15, -.55, 1], toes: [0, -.9, -.45], up: [0, .35, -1] }));
  const flat = { chest: [-.1, 0, 0], head: [-.25, .75, 0], feet: [1, -1].map(s => ({ space: 'root', to: [s * .14, -.84, -.06], knee: [s * .1, 0, 1], toes: [s * .2, -1, .1], up: [0, .1, -1] })), hands: [1, -1].map(s => ({ space: 'chest', to: [s * .42, .74, .04], elbow: [s * 1, .1, -.3], fingers: [s * .3, 1, 0], palm: [0, 0, 1], shape: 'open' })) };
  let now = { chest: [.14 + .035 * pant * (1 - hit) - .3 * hit, 0, 0], head: [-.04 - .03 * pant - .3 * hit, 0, .0], feet: blend(legs, knees, kneel), hands };
  if (down > 0) now = blend(now, flat, down);
  now.face = { look: [0, .05 + .25 * hit], blink: down > .7 ? 1 : hit > .1 ? 0 : blink(t, .7), brow: [.35 + .5 * worry + .3 * hit, -.55 * worry - .5 * hit], mouth: [Math.max(.2 + .1 * pant * (1 - worry), hit * (1 - .6 * down)), .6 - .06 * worry, -.05 - .4 * worry, .7] };
  const base = ground(...GUILTY), high = between(between(STAND - .012, .46, kneel), .088, down), ahead = .5 * down, at = [GUILTY[0] + sin(turn) * ahead, base + high, GUILTY[1] + cos(turn) * ahead];
  return figure('swimmer', { ...now, at, turn, lean: between(.05, PI / 2 - .03, down), wet: .75 });
};

// ---------- The monitor, with whatever is on air ----------
export const monitor = () => { const m = chain(shift(MONITOR[0], ground(...MONITOR), MONITOR[1]), yaw(.06)); return [{ mesh: 'monitor', a: m, gloss: .45 }, { mesh: 'screen', a: m, kind: 8, print: 'monitor', glow: .95 }, { mesh: 'plate', a: chain(m, shift(0, 1.69, .15), size(.5, .13, 1)), kind: 7, print: 'sign' }]; };
export const screenAt = () => { const m = chain(shift(MONITOR[0], ground(...MONITOR), MONITOR[1]), yaw(.06)); return { middle: put(m, [0, 1.32, .036]), front: point(m, [0, 0, 1]) }; };
