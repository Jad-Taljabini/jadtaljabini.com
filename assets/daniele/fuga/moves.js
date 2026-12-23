// What his body can do. Every move answers with a pose: where feet and hands go, in metres from the ground he stands on, and what the face does.
import { clamp, mix, smooth } from '../kit.js';

const { sin, cos, PI, max } = Math;
const EASY = { y: .834, bob: 0, sway: 0, twist: 0, lean: 0, roll: 0, wave: 0, turn: 0, nod: 0, tilt: 0, gaze: 0, look: 0, sleep: 0, smile: .5, open: 0, surprise: 0 };
const both = make => [make(-1), make(1)];
const pose = (feet, hands, rest) => ({ ...EASY, feet, hands, ...rest });

export const stand = t => pose(both(s => [.125 * s, .101, .015 * s, 0, .2 * s]), both(s => [.345 * s, .8 + .012 * sin(t * 1.9 + s), .08, .1, -.35 * s, .14 * s]),
  { bob: .007 * sin(t * 1.9) - .012, sway: .012 * sin(t * .8), roll: .012 * sin(t * .8) });

// Counted in steps. The foot that carries him stays where it is on the ground
export const walk = (steps, run = 0) => {
  const swing = cos(steps * PI), stride = mix(.46, .84, run);
  const feet = [-1, 1].map((s, index) => {
    const cycle = ((steps + 2 - index) % 2 + 2) % 2, air = clamp(cycle - 1), lift = sin(air * PI);
    return [.1 * s, .101 + lift * (.13 + .15 * run), stride * (2 * smooth((air - .08) / .9) + .5 - cycle - .1 * lift), lift * (.7 - .6 * air) + .4 * run * lift, .06 * s];
  });
  const bounce = -cos(steps * 2 * PI);
  return pose(feet, both(s => [.33 * s, mix(.84, 1.02, run), .06 + mix(.22, .42, run) * swing * s, -.3 - .5 * run, -.2 * s, .1 * s]),
    { bob: bounce * (.018 + .03 * run) - .012, sway: .022 * cos(steps * PI), twist: -.13 * swing, roll: -.035 * cos(steps * PI), lean: mix(.05, .26, run), nod: -.12 * run, smile: .55 + .3 * run, open: .22 * run });
};

export const crouch = (k = 1) => pose(both(s => [.155 * s, .101, 0, 0, .15 * s]), both(s => [.4 * s, mix(.8, .66, k), mix(.08, -.34, k), 0, 0, .3 * s]),
  { y: mix(.834, .55, k), lean: .46 * k, nod: -.34 * k, smile: .5, surprise: .1 });
export const rise = () => pose([[-.11, .1, -.2, 1, 0], [.12, .36, .14, .2, 0]], both(s => [.36 * s, 1.84, .1, 0, 0, -.25 * s]), { lean: -.05, nod: -.2, smile: .9, open: .5, surprise: .4 });
export const tuck = () => pose(both(s => [.13 * s, .5, .2, .5, 0]), both(s => [.24 * s, .74, .42, 0, 0, 0]), { lean: .55, nod: .35, smile: .8, open: .3 });
export const drop = t => pose(both(s => [.17 * s, .13, .1 * s + .06 * sin(t * 13 + s), .5, 0]), both(s => [.6 * s, 1.58 + .07 * sin(t * 15 + s), -.02, 0, 0, -.9 * s]), { nod: .22, smile: .5, open: .4, surprise: .6 });
export const land = () => pose(both(s => [.2 * s, .101, 0, 0, .25 * s]), both(s => [.56 * s, .74, .22, 0, 0, .7 * s]), { y: .5, lean: .34, nod: -.06, smile: .5, sleep: .5 });

// Hands above, everything else follows. The point that holds him is between the two hands
export const GRIP = 2.02;
export const hang = (t, kick = 1) => pose(both(s => [.12 * s, .05 + .05 * kick * max(0, sin(t * 6 + s * 1.5)), .16 * kick * sin(t * 6 + s * 1.5), .8, 0]), both(s => [.3 * s, GRIP, .06, 0, 0, -.12 * s]),
  { y: .83, nod: -.12, smile: .15, open: .25 * kick, surprise: .4, sway: .02 * kick * sin(t * 6) });
export const flag = (t, wind) => pose(both(s => [.09 * s + .1 * wind * sin(t * 17 + s), -.03, .12 * wind * sin(t * 21 + s * 2), 1.1, 0]), both(s => [.27 * s, GRIP + .03, .06, 0, 0, -.12 * s]),
  { y: .8, sway: .05 * wind * sin(t * 19), roll: .07 * wind * sin(t * 23 + 1), nod: -.1 + .06 * wind * sin(t * 26), smile: -.2, open: .55 * wind, surprise: .9, tilt: .08 * wind * sin(t * 24) });

// From hanging to standing on the same edge. `up` is how far his feet still are below it
export const climb = (k, up) => {
  const push = smooth(clamp(k / .5)), step = smooth(clamp((k - .42) / .3)), other = smooth(clamp((k - .62) / .34));
  return pose([[-.13, mix(.06, up + .101, other), mix(.02, 0, other) + .22 * sin(other * PI), .7 * (1 - other), 0], [.15, mix(.08, up + .101, step), .3 * sin(step * PI), .7 * (1 - step), 0]],
    both(s => [mix(.3, .36, push) * s, k < .78 ? up + .03 : mix(up + .03, .8, smooth((k - .78) / .22)), .12, 0, 0, -.1 * s]),
    { y: .834, lean: .32 * sin(k * PI), nod: -.2 + .3 * k, smile: .1, open: .3 * sin(k * PI), surprise: .2, roll: .08 * sin(k * 7) });
};

// Sitting on an edge that is at height 0, legs hanging over it
export const sit = (t, swing = 1) => pose(both(s => { const own = sin(t * 2.3 + (s > 0 ? PI : 0)) * swing; return [.135 * s, -.27 + .03 * max(0, own), .36 + .1 * own, .2 + .32 * own, .1 * s]; }),
  both(s => [.37 * s, .07, .1, .2, 0, .1 * s]), { y: .11, lean: .03, bob: .004 * sin(t * 1.9), sway: .006 * sin(t * .9), roll: .02 * sin(t * .9) });
export const nap = t => ({ ...sit(t, .12), hands: both(s => [.1 * s, .2, .33, .4, 0, 0]), lean: .13, nod: .46 + .05 * sin(t * 1.3), tilt: .16, sleep: 1, smile: .25, open: .1 + .1 * max(0, sin(t * 1.3)), bob: .012 * sin(t * 1.3) });

// By the scruff of the neck, between two fingers
export const SCRUFF = 1.36;
export const dangle = (t, panic) => pose(both(s => [.12 * s, .02 + .09 * panic * max(0, sin(t * 15 + s * 1.6)), .05 + .26 * panic * sin(t * 15 + s * 1.6), .7, 0]),
  both(s => [mix(.34, .46, panic) * s, mix(.78, 1.08, panic) + .16 * panic * sin(t * 13 + s), .12 + .12 * panic * cos(t * 13 + s), 0, 0, .1 * s]),
  { y: .8, lean: .07, nod: -.12, look: .5, smile: mix(.35, -.1, panic), open: .5 * panic, surprise: mix(.35, 1, panic), roll: .05 * panic * sin(t * 15) });
export const flail = t => pose(both(s => [.18 * s, .16 + .1 * sin(t * 12 + s), .24 * sin(t * 12 + s * 1.6), .5, 0]), both(s => [.52 * s, 1.5 + .3 * sin(t * 16 + s * 1.3), .2 * cos(t * 16 + s), 0, 0, -.7 * s]),
  { nod: .1, smile: -.1, open: .75, surprise: 1, twist: .2 * sin(t * 12) });

export const wobble = (t, k = 1) => pose([[-.07, .101, .11, 0, -.1], [.07, .101, -.09, 0, .1]], both(s => [.62 * s, 1.24 + .2 * k * sin(t * 8 + s * 1.5), .03, 0, 0, -1.1 * s]),
  { y: .79, roll: .13 * k * sin(t * 6.4), sway: .05 * k * sin(t * 6.4), lean: .05, smile: .1, open: .3 * k, surprise: .7 * k, look: -.6, nod: .16 });
export const surf = (t, way = -1) => pose(both(s => [.31 * s, .101, 0, 0, .3 * s]), [[-.62, way < 0 ? 1.05 : 1.42, .16, 0, 0, .9], [.62, way < 0 ? 1.42 : 1.05, .16, 0, 0, -.9]],
  { y: .6 + .02 * sin(t * 21), lean: .2, roll: -.16 * way + .05 * sin(t * 9), turn: .75 * way, nod: -.08, smile: 1, open: .62, surprise: .45 });

export const dive = () => pose(both(s => [.05 * s, .03, 0, 1.25, 0]), both(s => [.07 * s, 2.0, .04, 0, 0, 0]), { y: .85, nod: -.35, smile: .3, sleep: .6 });
// Seen from above, like everything else at sea: on his back, or swimming away from us
export const float = t => pose(both(s => [.13 * s + .012 * sin(t * .9 + s), .1 + .02 * sin(t * 1.4 + s * 2), .06, -.5, .3 * s]), both(s => [.36 * s, 1.66 + .02 * sin(t * 1.1), -.06, 0, 0, .8 * s]),
  { nod: -.05, tilt: .06 * sin(t * .8), smile: .85, sleep: .72 + .28 * smooth(sin(t * .5) * 3), roll: .03 * sin(t * .8) });
export const crawl = t => pose(both(s => [.09 * s, .06 + .03 * sin(t * 17 + s), .09 * sin(t * 17 + s * 1.6), 1, 0]),
  both(s => { const a = t * 6.4 + (s > 0 ? PI : 0); return [.3 * s, 1.3 + .62 * cos(a), -.04 - .34 * max(0, -sin(a)) + .2 * max(0, sin(a)), 0, 0, 0]; }), { nod: -.35, roll: .1 * sin(t * 6.4), twist: .24 * sin(t * 6.4), smile: .5 });

export const cheer = t => pose(both(s => [.17 * s, .101 + .15 * max(0, sin(t * 10)), 0, .3 * max(0, sin(t * 10)), .2 * s]), both(s => [.38 * s, 1.82 + .09 * sin(t * 20 + s), .08, 0, 0, -.2 * s]),
  { bob: .15 * max(0, sin(t * 10)) - .03 * max(0, -sin(t * 10)), smile: 1, open: .75, surprise: .4, nod: -.12, tilt: .1 * sin(t * 5) });
export const shake = (t, k = 1) => ({ hands: both(s => [.15 * s, 1.2 + .014 * k * sin(t * 47 + s), .27, -.5, 0, .4 * s]), sway: .008 * k * sin(t * 43), y: .8, surprise: .9, smile: -.45, open: .22 + .06 * sin(t * 39) }); // teeth and knees
export const hello = (t, base) => ({ ...base, hands: [base.hands[0], [.5, 1.62, .1, -.1, -.35, -.5 + .42 * sin(t * 12)]], wave: 1, smile: 1, open: .35, tilt: -.1, surprise: .2 });

export const SERIOUS = { smile: -.3, open: 0, sleep: .16, surprise: -.12, tilt: 0 };
