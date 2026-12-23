// Breaks a picture of the screen the way glass breaks: a web of long cracks from one point,
// then large shards that fly off, then the shards themselves going to pieces.
import { clamp, mix } from './kit.js';
import { createPainter } from './gl.js';

// ---------- Cutting ----------

// Keeps the part of a shape where nx·x + ny·y ≤ limit. Every corner remembers which crack its next side belongs to.
const cut = (shape, nx, ny, limit, crack) => {
  const kept = [];
  shape.forEach((a, index) => {
    const b = shape[(index + 1) % shape.length];
    const from = nx * a.x + ny * a.y - limit, to = nx * b.x + ny * b.y - limit;
    if (from <= 0) kept.push(a);
    if (from <= 0 !== to <= 0) {
      const t = from / (from - to);
      kept.push({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), crack: from <= 0 ? crack : a.crack });
    }
  });
  return kept;
};
const areaOf = shape => Math.abs(shape.reduce((sum, a, index) => { const b = shape[(index + 1) % shape.length]; return sum + a.x * b.y - b.x * a.y; }, 0)) / 2;
const middleOf = shape => {
  let x = 0, y = 0, whole = 0;
  shape.forEach((a, index) => {
    const b = shape[(index + 1) % shape.length], part = a.x * b.y - b.x * a.y;
    whole += part; x += (a.x + b.x) * part; y += (a.y + b.y) * part;
  });
  return { x: x / whole / 3, y: y / whole / 3 };
};
const NONE = { kind: 0, late: 0 }, EDGE = { kind: 3, late: 0 }; // between small pieces; the side of the screen

const web = (width, height, hit, reach) => {
  const rays = width < 700 ? 11 : 15, rings = 6, split = 3;
  const angles = Array.from({ length: rays }, (_, ray) => (ray + (Math.random() - .5) * .7) / rays * Math.PI * 2);
  const radial = angles.map(() => ({ kind: 1, late: Math.random() }));
  const corners = angles.map(angle => {
    let bend = 0;
    return Array.from({ length: rings + 1 }, (_, ring) => {
      bend += (Math.random() - .5) * .11;
      const far = reach * (ring / rings) ** 1.6 * (ring === rings ? 1.25 : 1 + (Math.random() - .5) * .34);
      return { x: hit.x + Math.cos(angle + bend) * far, y: hit.y + Math.sin(angle + bend) * far };
    });
  });
  const between = Array.from({ length: rays }, () => Array.from({ length: rings + 1 }, () => ({ kind: 2, late: Math.random() })));
  const shards = [];
  const add = corners => {
    let shape = corners;
    for (const [nx, ny, limit] of [[-1, 0, 0], [1, 0, width], [0, -1, 0], [0, 1, height]]) shape = cut(shape, nx, ny, limit, EDGE);
    if (shape.length > 2 && areaOf(shape) > 6) shards.push(shape);
  };
  for (let ray = 0; ray < rays; ray++) {
    const next = (ray + 1) % rays, a = corners[ray], b = corners[next];
    const mid = ring => { const t = .5 + Math.sin(ray * 7.3 + ring) * .14; return { x: mix(a[ring].x, b[ring].x, t), y: mix(a[ring].y, b[ring].y, t) }; };
    const branch = { kind: 1, late: .5 + Math.random() * .5 }, forked = Math.random() < .72;
    let inner = null;
    for (let ring = 0; ring < rings; ring++) {
      const near = between[ray][ring], far = between[ray][ring + 1];
      if (ring < split || !forked) {
        // Clockwise: along one crack, across, back along the other
        const shape = [{ ...a[ring], crack: radial[ray] }, { ...a[ring + 1], crack: far }];
        if (forked && ring === split - 1) { inner = mid(split); shape.push({ ...inner, crack: far }); }
        shape.push({ ...b[ring + 1], crack: radial[next] });
        if (ring) shape.push({ ...b[ring], crack: near });
        add(shape);
      } else {
        const outer = mid(ring + 1);
        add([{ ...a[ring], crack: radial[ray] }, { ...a[ring + 1], crack: far }, { ...outer, crack: branch }, { ...inner, crack: near }]);
        add([{ ...inner, crack: branch }, { ...outer, crack: far }, { ...b[ring + 1], crack: radial[next] }, { ...b[ring], crack: near }]);
        inner = outer;
      }
    }
  }
  return shards;
};

// Small pieces inside a shard: it snaps across its longest side, again and again, never quite straight
const crumble = (shape, size) => {
  if (areaOf(shape) < size * (.45 + Math.random() * 1.5)) return [shape];
  let long = 0, along = 0;
  for (const a of shape) for (const b of shape) {
    const far = Math.hypot(b.x - a.x, b.y - a.y);
    if (far > long) { long = far; along = Math.atan2(b.y - a.y, b.x - a.x); }
  }
  const angle = along + (Math.random() - .5) * 1.5, nx = Math.cos(angle), ny = Math.sin(angle), { x, y } = middleOf(shape);
  const limit = nx * x + ny * y + (Math.random() - .5) * long * .22;
  return [cut(shape, nx, ny, limit, NONE), cut(shape, -nx, -ny, -limit, NONE)].filter(part => part.length > 2 && areaOf(part) > 1).flatMap(part => crumble(part, size));
};

// ---------- Drawing ----------

const FLOATS = 16;
const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPlace;   // x, y, depth (0 front, 1 back), distance from the nearest side
layout(location = 1) in vec4 aFace;    // direction it looks; kind of crack along this side + how late it opens
layout(location = 2) in vec4 aPiece;   // middle of the small piece, two dice
layout(location = 3) in vec4 aShard;   // middle of the shard, two dice (the second is negative for the last one)
uniform vec2 uSize, uHit;
uniform float uReach, uThick, uEye, uTime, uFront, uFine, uStress, uShake, uLast;
out vec2 vAt; out vec3 vFace, vSpot; out float vSide, vOpen, vLoose; flat out vec2 vCrack; flat out vec4 vDice;

float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 spin(vec3 v, vec3 axis, float angle) { float c = cos(angle), s = sin(angle); return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1. - c); }
vec3 way(vec2 seed) { return normalize(vec3(dice(seed), dice(seed + 7.1), dice(seed + 3.7)) - .5 + vec3(0., 0., .001)); }

void main() {
  bool last = aShard.w < 0.;
  float roll = abs(aShard.w), far = length(aShard.xy - uHit);
  vec2 away = (aShard.xy - uHit) / (far + 40.);
  vec3 face = aFace.xyz;
  // Before it goes: every shard whose cracks have opened sits a little crooked
  float open = smoothstep(0., .12, uFront - far / uReach);
  vec3 crooked = way(aShard.zw + 1.3);
  float lean = (.006 + .02 * roll) * open * (.4 + uStress) + sin(uStress * 90. + roll * 40.) * .004 * uStress * open;
  // After: a shove away from the blow and towards whoever is watching, then gravity
  float t = last ? 0. : max(0., uTime - far / uReach * .13 - roll * .05);
  float fall = last ? uLast : 0.;
  vec3 push = vec3(away * mix(640., 260., far / uReach) * (.5 + aShard.z), mix(980., 420., far / uReach) * (aShard.z < .24 ? -.7 : .35 + roll));
  push.y -= 170. * aShard.z;
  vec3 axis = way(aShard.zw), axis2 = way(aPiece.zw);
  float turn = t * mix(1.6, 6.4, aPiece.z * 0. + dice(aShard.wz)) * (roll > .5 ? 1. : -1.);
  // The shard comes apart on the way
  float apart = t - .16 - dice(aShard.zw + 9.) * .75, loose = max(0., apart);
  vec3 grain = vec3(aPlace.xy - aPiece.xy, -aPlace.z * uThick);
  float tumble = loose * mix(3., 13., aPiece.w) * (aPiece.z > .5 ? 1. : -1.);
  grain = spin(grain, axis2, tumble);
  face = spin(face, axis2, tumble);
  vec3 within = vec3(aPiece.xy - aShard.xy, 0.);
  within += (vec3(within.xy / (length(within.xy) + 20.), aPiece.w - .4) * (60. + 210. * aPiece.z)) * loose;
  vec3 spot = within + grain;
  spot = spin(spin(spot, axis, turn), crooked, lean);
  face = spin(spin(face, axis, turn), crooked, lean);
  if (last && fall > 0.) {
    // Hangs from one corner for a moment, swings, lets go
    float swing = smoothstep(0., .12, fall) * sin(fall * 9.) * exp(-fall * 1.6) * .55 + .16 * smoothstep(0., .3, fall), drop = max(0., fall - .95);
    vec2 nail = vec2(-46., -9.);
    spot = spin(spot - vec3(nail, 0.), vec3(0., 0., 1.), swing + drop * 3.2) + vec3(nail, 0.);
    spot = spin(spot, vec3(1., 0., 0.), drop * 5.);
    spot.y += 1250. * drop * drop;
    face = spin(face, vec3(1., 0., 0.), drop * 5.);
  }
  spot += vec3(aShard.xy, 0.) + push * t + vec3(0., 1150., 0.) * t * t * .5;
  spot += vec3(sin(uShake * 91.) , cos(uShake * 73.), 0.) * uStress * uStress * 3.2 * step(uTime, 0.);
  vec3 seen = vec3(spot.xy - uSize * .5, uEye - spot.z);
  gl_Position = vec4(seen.x * 2. * uEye / uSize.x, -seen.y * 2. * uEye / uSize.y, (seen.z * (uEye * 6. + 20.) - 2. * uEye * 6. * 20.) / (uEye * 6. - 20.), seen.z);
  vAt = aPlace.xy; vFace = face; vSpot = vec3(seen.xy, -seen.z); vSide = aPlace.w;
  vOpen = last ? 1. : open; vLoose = smoothstep(-.1, -.02, apart) * step(.0001, t); vCrack = vec2(floor(aFace.w), fract(aFace.w)); vDice = vec4(aShard.zw, aPiece.zw);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt; in vec3 vFace, vSpot; in float vSide, vOpen, vLoose; flat in vec2 vCrack; flat in vec4 vDice;
uniform sampler2D uPage;
uniform vec2 uSize, uHit;
uniform float uReach, uTime, uFront, uFine, uStress, uRatio, uGone, uEye;
out vec4 color;

float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float grit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + 1.), f.x), f.y); }
// The room the glass reflects: a large warm window up on the left, a thin cold tube on the right, a faint floor
vec3 room(vec3 d) {
  vec3 light = vec3(1., .93, .8) * smoothstep(.34, .05, abs(d.x + .5)) * smoothstep(.5, .12, abs(d.y + .52)) * step(0., d.z + .3) * 3.2;
  light += vec3(.62, .82, 1.) * smoothstep(.1, .015, abs(d.x - .62)) * smoothstep(.95, .4, abs(d.y)) * 1.9;
  return light + vec3(.05, .055, .06) * (1. - d.y);
}
void main() {
  vec3 look = normalize(vSpot), face = normalize(vFace);
  bool wall = vCrack.x > 3.5, back = dot(face, look) > 0.;
  if (back) face = -face;
  float facing = clamp(-dot(face, look), 0., 1.), sheen = .035 + .965 * pow(1. - facing, 5.);
  vec3 shine = room(reflect(look, face));
  float moving = smoothstep(0., .05, uTime);
  vec3 tone;
  if (wall) {
    // The thickness of the glass: pale green, brighter where the light comes in
    float lit = .35 + .65 * clamp(dot(face, normalize(vec3(-.45, -.7, .5))), 0., 1.);
    tone = mix(vec3(.2, .34, .31), vec3(.78, .95, .88), lit) * (.55 + .45 * grit(vAt * .7)) + shine * .5;
  } else {
    vec2 bend = (vDice.xy - .5) * vec2(5., 4.) * vOpen;
    tone = textureGrad(uPage, (vAt + bend * (vDice.y < 0. ? 0. : 1.)) / uSize, dFdx(vAt) / uSize, dFdy(vAt) / uSize).rgb;
    if (back) tone = tone * .1 + vec3(.012, .016, .018);
    float light = mix(1., .72 + .4 * clamp(dot(face, normalize(vec3(-.45, -.6, .75))), 0., 1.), moving);
    tone *= light * (1. + (vDice.x - .5) * .14 * vOpen);
    tone += shine * sheen * mix(vOpen * .5, 1.6, moving);
  }
  // Cracks: a bright hair with a dark one beside it. The long ones open from the blow outwards, the fine ones at the very end.
  if (!wall && !back) {
    float far = length(vAt - uHit) / uReach, px = 1. / uRatio;
    float shown = 0., thick = 1.;
    if (vCrack.x > .5 && vCrack.x < 2.5) shown = smoothstep(0., .012, uFront - far - vCrack.y * (vCrack.x > 1.5 ? .16 : .07) - (vCrack.x > 1.5 ? .05 : 0.));
    else if (vCrack.x < .5) { shown = max(vLoose * .8, step(vDice.w + far * .3, uFine) * .5); thick = .55; }
    float rough = .5 + grit(vAt * .16 + vCrack.y * 50.) * 1.1, near = exp(-far * 5.);
    float hair = smoothstep(thick * (.75 + near * .9) * rough + px * .6, thick * .1, vSide);
    float dark = smoothstep(3.4 * thick + near * 3., .4, vSide) * .5;
    float glint = .45 + .75 * grit(vAt * .05 + 11.) + near * .5;
    tone = mix(tone, tone * .35, dark * shown);
    tone = mix(tone, vec3(.93, .97, .96) * glint, hair * shown * .92);
    // White dust where it was hit
    tone += vec3(.8, .85, .83) * smoothstep(.055, 0., far) * grit(vAt * .55) * smoothstep(0., .1, uFront) * .5 * (1. - moving);
  }
  // What flies away from the light goes dark
  tone *= exp(min(0., vSpot.z + uEye) / 620.);
  color = vec4(clamp(tone, 0., 1.), 1.) * (1. - uGone * step(0., vDice.y));
}`;

// `hit` is where it is struck, `keep` the rectangle that stays up when everything else has gone
export const createShatter = (canvas, picture, { width, height, hit, keep }) => {
  const painter = createPainter(canvas, { alpha: true, antialias: true });
  if (!painter) return null;
  const { gl } = painter;
  const paint = painter.program(FRAGMENT, VERTEX);
  if (!paint) return null;
  painter.resize(picture.width, picture.height);
  const page = painter.texture({ mips: true }).set(picture);

  const reach = Math.max(...[[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => Math.hypot(x - hit.x, y - hit.y)));
  const size = clamp(width * height / 1300, 330, 1500), thick = clamp(width * .006, 4, 8);
  const data = [];
  const put = (x, y, z, side, nx, ny, nz, crack, piece, shard) => data.push(x, y, z, side, nx, ny, nz, crack, ...piece, ...shard);
  for (const shape of web(width, height, hit, reach)) {
    const heart = middleOf(shape), dice = [Math.random(), .02 + Math.random() * .97];
    for (const part of crumble(shape, size)) {
      const middle = middleOf(part), piece = [middle.x, middle.y, Math.random(), Math.random()];
      const under = [[-1, 0, -keep.left], [1, 0, keep.right], [0, -1, -keep.top], [0, 1, keep.bottom]].reduce((shape, [nx, ny, limit]) => cut(shape, nx, ny, limit, NONE), part);
      const stays = under.length > 2 && areaOf(under) > 3;
      const shard = stays ? [(keep.left + keep.right) / 2, (keep.top + keep.bottom) / 2, .5, -.5] : [heart.x, heart.y, ...dice];
      part.forEach((a, index) => {
        const b = part[(index + 1) % part.length], long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        let nx = (b.y - a.y) / long, ny = (a.x - b.x) / long;
        let depth = (a.x - middle.x) * nx + (a.y - middle.y) * ny;
        if (depth < 0) { nx = -nx; ny = -ny; depth = -depth; }
        const crack = a.crack.kind + Math.min(.99, a.crack.late);
        for (const z of [0, 1]) {
          const nz = z ? -1 : 1;
          put(middle.x, middle.y, z, depth, 0, 0, nz, crack, piece, shard);
          put(a.x, a.y, z, 0, 0, 0, nz, crack, piece, shard);
          put(b.x, b.y, z, 0, 0, 0, nz, crack, piece, shard);
        }
        for (const [p, z] of [[a, 0], [b, 0], [a, 1], [a, 1], [b, 0], [b, 1]]) put(p.x, p.y, z, 0, nx, ny, 0, 4.5, piece, shard);
      });
    }
  }
  const count = data.length / FLOATS;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  for (let index = 0; index < 4; index++) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 4, gl.FLOAT, false, FLOATS * 4, index * 16);
  }
  const fixed = { uSize: [width, height], uHit: [hit.x, hit.y], uReach: reach, uThick: thick, uEye: Math.max(width, height) * 1.05, uRatio: picture.width / width, uPage: page };
  return {
    // time: since it burst · front: how far the cracks have run, 0 to 1.3 · fine: how many small ones · stress: how hard it shakes · last: since the last piece let go · gone: 1 clears the rest
    draw({ time = 0, front = 0, fine = 0, stress = 0, shake = 0, last = 0, gone = 0 }) {
      if (painter.lost()) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      paint({ ...fixed, uTime: time, uFront: front, uFine: fine, uStress: stress, uShake: shake, uLast: last, uGone: gone }, { count });
    },
    count,
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
};
