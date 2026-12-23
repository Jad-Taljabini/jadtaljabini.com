// Bodies: a pelvis, a chest, a head, and arms and legs that reach for what they are told to reach.
import { add, chain, cross, dot, frame, long, multiply, pitch, point, pose, put, roll, shift, size, still, sub, times, unit, yaw } from './space.js';

const linear = hex => [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map(v => (v / 255) ** 2.2);
const over = (a, b) => a.map((v, i) => v / b[i]);
const SKIN = { jad: linear(0xe3a37f), daniele: linear(0xe8a683), dunia: linear(0xdc9872), sorella: linear(0xe2a17b), viola: linear(0xe9b092) };
const BLACK = [.03, .03, .035];

// Who wears what. `top` is sewn on the chest, `legs` covers the thighs
export const LOOKS = {
  jad: { face: 'jad', top: ['tee', 0x1f8f9e], sleeve: 'sleeve', bottom: ['shorts', 0xf0642a], legs: 'shortLeg' },
  swimmer: { face: 'jad', top: null, bottom: ['shorts', 0xf0642a], legs: 'shortLeg' },
  daniele: { face: 'daniele', top: ['tee', 0xf3f0e8], sleeve: 'sleeve', bottom: ['shorts', 0x3d5580], legs: 'shortLeg', cap: true, glasses: true },
  referee: { face: 'daniele', top: ['jersey', 0xf2e01c], kit: true, sleeve: 'sleeve', bottom: ['shorts', 0x2c2d33], legs: 'shortLeg', socks: true, glasses: true, headset: true },
  dunia: { face: 'dunia', girl: true, top: ['blouse', 0x8fd0e6], sleeve: 'sleeveS', bottom: ['skort', 0x3a4f78], legs: 'skortLeg', shades: true },
  sorella: { face: 'sorella', girl: true, top: ['blouse', 0xd8382a], sleeve: 'sleeveS', bottom: ['skort', 0x3a4f78], legs: 'skortLeg', shades: true },
  viola: { face: 'viola', girl: true, top: ['blouse', 0xf4f1ec], sleeve: 'sleeveS', bottom: ['skort', 0x2f2f38], legs: 'skortLeg' },
};

const HIP = [.099, -.035, 0], SHOULDER = [.214, .378, -.012], ARM = [.287, .263], LEG = [.4, .39];
export const STAND = .035 + .79 + .069; // how high the pelvis is on straight legs

// Two bones towards a point; `side` is where the elbow or the knee goes. `flex` is 1 for knees, -1 for elbows
const bones = (from, to, [a, b], side, flex) => {
  const way = sub(to, from), d = Math.min(a + b - .002, Math.max(Math.abs(a - b) + .02, long(way))), dir = unit(way), out = unit(sub(side, times(dir, dot(side, dir))));
  const c = (a * a + d * d - b * b) / (2 * a * d), joint = add(from, add(times(dir, a * c), times(out, a * Math.sqrt(Math.max(0, 1 - c * c))))), end = add(from, times(dir, d));
  const y1 = unit(sub(from, joint)), z = times(out, flex), z1 = unit(sub(z, times(y1, dot(z, y1)))), x = cross(y1, z1), y2 = unit(sub(joint, end)), z2 = cross(x, y2);
  return { upper: frame(x, y1, z1, from), lower: frame(x, y2, z2, add(joint, times(y2, a))), joint, end, along: times(y2, -1), front: z2, side: x };
};
const facing = (y, z, at) => { const up = unit(y), front = unit(sub(z, times(up, dot(z, up)))); return frame(cross(up, front), up, front, at); };

export const figure = (who, now = {}) => {
  const look = LOOKS[who], items = [], skin = SKIN[look.face], tone = over(skin, SKIN.jad), wet = now.wet || 0, thin = look.girl ? .98 : 1.2, slim = size(thin, 1, thin), wide = look.girl ? size(1.03, 1, 1.02) : size(1.17, 1, 1.13), big = look.girl ? 1.02 : 1.2;
  const push = (mesh, a, extra = {}) => { items.push({ mesh, a, ...extra }); };
  const sew = (mesh, a, extra) => push(mesh, multiply(a, wide), { ...extra, ...(extra.b ? { b: multiply(extra.b, wide) } : {}) });
  const root = now.root || chain(shift(...(now.at || [0, STAND, 0])), yaw(now.turn || 0), pitch(now.lean || 0), roll(now.side || 0), yaw(now.twist || 0));
  const chest = chain(root, shift(0, .1, 0), pose(now.chest), shift(0, -.1, 0));
  const head = chain(chest, shift(0, .53, -.018), pose(now.head), shift(0, .172, .014), size(look.girl ? .95 : 1));
  const place = (spec, fallback) => { const at = spec?.to || fallback; return spec?.space === 'world' ? at : put(spec?.space === 'chest' ? chest : spec?.space === 'head' ? head : root, at); };
  const heading = (spec, dir) => (spec?.space === 'world' ? dir : point(spec?.space === 'chest' ? chest : spec?.space === 'head' ? head : root, dir));

  // Clothes and trunk
  if (look.top) sew(look.top[0], root, { b: chest, kind: 6, tint: linear(look.top[1]), gloss: .92 - wet * .3, wet: wet * .35, ...(look.kit ? { extra: [1, 0, 0, 0], print: 'badge' } : {}) });
  else sew('torso', root, { b: chest, tint: tone, kind: 1, gloss: .52, wet });
  if (look.bottom) sew(look.bottom[0], root, { kind: 6, tint: linear(look.bottom[1]), gloss: .85, wet: wet * .5 });

  const joints = { pelvis: put(root, [0, 0, 0]), chest: put(chest, [0, .3, 0]), neck: put(chest, [0, .5, -.01]), head: put(head, [0, .02, 0]) };
  [1, -1].forEach((s, i) => {
    const name = i ? 'R' : 'L', own = s > 0 ? still : size(-1, 1, 1);
    // Arm and hand
    const hand = now.hands?.[i] || {}, shoulder = put(chest, [SHOULDER[0] * s * (look.girl ? .88 : 1), SHOULDER[1], SHOULDER[2]]);
    const arm = bones(shoulder, place(hand, [s * .26, -.08, .06]), ARM, unit(heading({ space: hand.space === 'world' ? 'root' : hand.space }, hand.elbow || [s * .5, -.25, -1])), -1);
    push(look.sleeve ? 'armLow' : 'jad.arm', multiply(arm.upper, slim), { b: multiply(arm.lower, slim), tint: tone, kind: 1, gloss: .52, wet });
    if (look.sleeve) push(look.sleeve, multiply(arm.upper, size(look.girl ? 1 : 1.12, 1, look.girl ? 1 : 1.12)), { kind: 6, tint: linear(look.top[1]), gloss: .92, wet: wet * .35, ...(look.kit ? { extra: [2, 0, 0, 0] } : {}) });
    const fingers = hand.fingers ? unit(heading(hand, hand.fingers)) : arm.along, palm = hand.palm ? heading(hand, hand.palm) : add(times(arm.side, -s * 1.0), times(arm.front, .15));
    const grip = multiply(facing(times(fingers, -1), palm, add(arm.end, times(fingers, .006))), i ? still : size(-1, 1, 1)); // the sculpted hand is a right one
    push(`hand.${hand.shape || 'relax'}`, multiply(grip, size(big * (look.girl ? .9 : 1))), { tint: tone, kind: 1, gloss: .5, wet });
    joints[`shoulder${name}`] = shoulder; joints[`elbow${name}`] = arm.joint; joints[`hand${name}`] = arm.end; joints[`grip${name}`] = grip;
    // Leg and foot
    const foot = now.feet?.[i] || {}, hip = put(root, [HIP[0] * s, HIP[1], HIP[2]]);
    const leg = bones(hip, place(foot, [s * .1, -(STAND - .069), .0]), LEG, unit(heading({ space: foot.space === 'world' ? 'root' : foot.space }, foot.knee || [s * .15, .1, 1])), 1);
    push(look.socks ? 'sockLeg' : 'jad.leg', multiply(leg.upper, slim), { b: multiply(leg.lower, slim), tint: look.socks ? [1, 1, 1] : tone, kind: 1, gloss: .55, wet });
    push(look.legs, chain(root, shift(HIP[0] * s, HIP[1], HIP[2]), size(look.girl ? 1 : 1.13, 1, look.girl ? 1 : 1.13)), { b: multiply(leg.upper, size(look.girl ? 1 : 1.13, 1, look.girl ? 1 : 1.13)), kind: 6, tint: linear(look.bottom[1]), gloss: .85, wet: wet * .5 });
    const toes = foot.toes ? unit(heading(foot, foot.toes)) : leg.front, sole = foot.up ? heading(foot, foot.up) : times(leg.along, -1), z = unit(sub(toes, times(unit(sole), 0))), up = unit(sub(sole, times(z, dot(sole, z))));
    const stand = multiply(frame(cross(up, z), up, z, leg.end), own);
    if (look.socks) { const wear = multiply(stand, size(1.12, 1, 1.12)); push('foot', wear, { tint: [.045, .06, .09], gloss: .9 }); push('sandal', wear, { gloss: .6 }); } else push('foot', multiply(stand, size(look.girl ? .92 : 1.12, 1, look.girl ? .92 : 1.12)), { tint: tone, kind: 1, gloss: .55, wet });
    joints[`hip${name}`] = hip; joints[`knee${name}`] = leg.joint; joints[`foot${name}`] = leg.end;
  });

  // Face
  const face = now.face || {}, [open = 0, wide_ = .62, smile = .3, teeth = 0] = face.mouth || [], [raise = 0, cross_ = 0] = face.brow || [], blink = face.blink ?? .06, f = look.face;
  const jaw = chain(head, shift(0, -.03, -.01), pitch(open * .27), shift(0, .03, .01)), mirror = size(-1, 1, 1);
  push(`${f}.head`, head, { b: jaw, kind: 1, extra: [1, f === 'jad' ? 1 : 0, 0, 0], gloss: .5, wet });
  push(`${f}.mouth`, head, { b: jaw, kind: 4, tint: skin, extra: [.03 + open * .5, wide_, smile, teeth], more: [face.crooked || 0, 0, 0, 0], shadow: false, mirror: false });
  push(look.cap && !now.bareHead ? 'daniele.hairCap' : `${f}.hair`, head, { kind: 2, gloss: .6 - wet * .34, wet: wet * .7, tint: wet ? [1 - .35 * wet, 1 - .35 * wet, 1 - .35 * wet] : [1, 1, 1] });
  const [side = 0, height = 0] = face.look || [], gaze = [Math.sin(side) * Math.cos(height), Math.sin(height), Math.cos(side) * Math.cos(height), 0], lidTint = times(skin, .93);
  if (!look.shades) for (const s of [1, -1]) {
    const at = multiply(head, shift(s * .0572, .0145, .1195));
    push('eye', at, { kind: 3, extra: gaze, gloss: .1, shadow: false });
    push('lid', multiply(at, pitch(-.66 + blink * 1.75 - height * .25)), { kind: 1, tint: lidTint, gloss: .55, shadow: false });
    push('lid', multiply(at, pitch(Math.PI + .74 - blink * .35 - (face.squint || 0) * .5)), { kind: 1, tint: lidTint, gloss: .55, shadow: false });
  }
  const lift = f === 'jad' ? raise * .007 - .004 : raise * .016; // his curls start lower
  for (const s of [1, -1]) push(`${f}.brow`, chain(head, s > 0 ? still : mirror, shift(.06, .07 + lift, .13), roll(cross_ * .32), shift(-.06, -.07, -.13)), { kind: 2, gloss: .6, shadow: false });
  if (look.glasses || look.shades) { push('glasses', head, { gloss: .3, tint: look.shades ? [.5, .5, .55] : [1, 1, 1] }); push('lenses', head, look.shades ? { tint: [.012, .014, .02], gloss: .12, shadow: false } : { kind: 9, shadow: false, mirror: false }); }
  if (look.cap && !now.bareHead) { push('cap', head, { gloss: .9 }); push('capD', head, { gloss: .8, shadow: false }); }
  if (look.headset) push('headset', head, { gloss: .4 });
  return { items, joints, root, chest, head };
};

// A canoe where it floats: position, heading (0 points towards +x), rocking
export const float = ([x, y, z], heading = 0, [tip = 0, tilt = 0] = []) => chain(shift(x, y, z), [Math.cos(heading), 0, -Math.sin(heading), 0, 0, 1, 0, 0, Math.sin(heading), 0, Math.cos(heading), 0, 0, 0, 0, 1], roll(tip), pitch(tilt));
