// Draws the object with plain WebGL 2: seven solids on a lacquered turntable.
// Object space is (a, y, b): a runs along the first name, b along the surname, both at 45° to the row of solids.
import { TALL, contours, distanceField, outline, solid } from './letters.js';
import { BEATS, FIRST, SECOND } from './score.js';

const NAME = 'DANIELE', SURNAME = 'NICOLIA';
export const READ_NAME = Math.PI / 4;      // turn at which the first name faces the viewer
export const READ_SURNAME = -Math.PI / 4;  // and the surname
export const TABLE = 7.4;                  // turntable radius
export const STEP = 1.12;                  // distance between letters
const RINGS = [{ notes: FIRST, radius: 6.72, size: .62 }, { notes: SECOND, radius: 5.93, size: .5 }];

const DEPTH = .34;       // turntable thickness
const PAD = .16;         // margin around each letter in the distance field
const PER_UNIT = 72;     // its resolution
const EXTRA = 7;         // index of the eighth solid, the T
const SHADOW = 2048;     // shadow map size, and the half width it covers
const COVER = 6.2;
const WALL = 7.9;       // the two walls of the last scene, and how far their lamps are
const LAMP = 20;
const CENTRE = 1.3;
const PAIRS = [...NAME].map((letter, index) => [letter, SURNAME[index]]).concat([['T', 'T']]);
const ATLAS = [...new Set(PAIRS.flat())];

const VERTEX = `#version 300 es
in vec4 aPoint; // a, y, b, part (0–7 solids, 8 turntable, 9 ground, 10–11 walls)
uniform vec4 uBlock[8];
uniform mat4 uView;
out vec3 vPoint;
flat out int vPart;
void main() {
  vPart = int(aPoint.w + .5);
  vPoint = aPoint.xyz;
  if (vPart < 8) vPoint += uBlock[vPart].xzy;
  gl_Position = uView * vec4(vPoint, 1.);
}`;

// The sun only needs to know how far things are
const DEPTH_ONLY = `#version 300 es
precision mediump float;
void main() {}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
in vec3 vPoint;
flat in int vPart;
out vec4 color;

uniform sampler2D uField;   // signed distance to each letter
uniform sampler2D uRings;   // gold inlay on the turntable
uniform highp sampler2D uDepth;        // what the sun sees, read as distances…
uniform highp sampler2DShadow uShade;  // …and as a comparison
uniform mat4 uSunView;
uniform vec4 uBlock[8];     // a, b, lift, glow
uniform vec2 uLetters[8];   // cells in uField
uniform int uCount;
uniform vec3 uSun;          // directions, in object space
uniform vec3 uEye;
uniform float uNight;
uniform vec3 uTint[8];
uniform vec3 uGlow[8];
uniform vec4 uNeedle;       // needle direction (a, b), glow of the outer and inner ring
uniform float uCells;
uniform vec3 uLamps;        // the lamp behind the first name, the one behind the surname, and how much of the room is there

const float TALL = ${TALL.toFixed(2)};
const float PAD = ${PAD.toFixed(2)};
const float RIM = ${TABLE.toFixed(2)};
const float DEPTH = ${DEPTH.toFixed(2)};
const float TEXEL = ${(.5 / PER_UNIT).toFixed(5)};
const float BEVEL = .04;
const vec3 GROUND = vec3(20., 23., 26.) / 255.; // --dark in page.css
const float WALL = ${WALL.toFixed(2)};
const float LAMP = ${LAMP.toFixed(2)};
const vec3 WARM = vec3(1.32, .74, .36);
const vec3 COOL = vec3(.42, .80, 1.32);

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y);
}

float letter(float cell, vec2 p) {
  vec2 q = clamp(p, vec2(TEXEL - PAD), vec2(1. + PAD, TALL + PAD) - TEXEL);
  return textureLod(uField, vec2((cell + (q.x + PAD) / (1. + 2. * PAD)) / uCells, (q.y + PAD) / (TALL + 2. * PAD)), 0.).r + distance(p, q);
}
vec3 local(int i, vec3 p) { return p - uBlock[i].xzy; }

float solids(vec3 p) {
  float nearest = 1e3;
  for (int i = 0; i < uCount; i++) {
    vec3 q = local(i, p);
    vec3 half3 = vec3(.5, TALL * .5, .5);
    float box = length(max(abs(q - half3) - half3, 0.));
    if (box >= nearest) continue;
    nearest = min(nearest, box > .22 ? box : max(letter(uLetters[i].x, q.xy), letter(uLetters[i].y, q.zy)));
  }
  return nearest;
}
float table(vec3 p) {
  vec2 q = vec2(length(p.xz) - RIM, abs(p.y + DEPTH * .5) - DEPTH * .5);
  return min(max(q.x, q.y), 0.) + length(max(q, 0.));
}

// The solid with softened edges, for normals only
float softened(int i, vec3 p) {
  vec3 q = local(i, p);
  vec2 d = vec2(letter(uLetters[i].x, q.xy), letter(uLetters[i].y, q.zy)) + BEVEL;
  return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - BEVEL;
}
vec3 normalOf(int i, vec3 p) {
  const vec2 e = vec2(1., -1.) * .016;
  return normalize(e.xyy * softened(i, p + e.xyy) + e.yyx * softened(i, p + e.yyx) + e.yxy * softened(i, p + e.yxy) + e.xxx * softened(i, p + e.xxx));
}

// Shadows get softer the further they fall from what casts them
const mat2 GOLDEN = mat2(-.7373688, .6754903, -.6754903, -.7373688);
float sunlight(vec3 p) {
  vec3 at = (uSunView * vec4(p, 1.)).xyz * .5 + .5;
  float angle = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec2 way = vec2(cos(angle), sin(angle)), step1 = way;
  float gap = 0., found = 0.;
  for (int i = 0; i < 10; i++) {
    float z = textureLod(uDepth, at.xy + step1 * sqrt((float(i) + .5) / 10.) * .012, 0.).r;
    if (z < at.z) { gap += at.z - z; found += 1.; }
    step1 = GOLDEN * step1;
  }
  if (found < .5) return 1.;
  float reach = clamp(gap / found * .075, .0007, .012), light = 0.;
  for (int i = 0; i < 20; i++) {
    light += textureLod(uShade, vec3(at.xy + way * sqrt((float(i) + .5) / 20.) * reach, at.z), 0.);
    way = GOLDEN * way;
  }
  return light / 20.;
}
float openness(vec3 p, vec3 n, bool withTable) {
  float shut = 0., weight = 1.;
  for (int i = 1; i <= 4; i++) {
    float reach = .1 * float(i * i) * .55 + .03;
    float d = solids(p + n * reach);
    if (withTable) d = min(d, table(p + n * reach));
    shut += weight * max(reach - d, 0.) / reach;
    weight *= .72;
  }
  return clamp(1. - shut * .36, .22, 1.);
}
// Light given off by the solids that are sounding
vec3 lamps(vec3 p, vec3 n, int self) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < uCount; i++) {
    float glow = uBlock[i].w;
    if (glow < .004 || i == self) continue;
    vec3 toward = uBlock[i].xzy + vec3(.5, TALL * .5, .5) - p;
    float d2 = dot(toward, toward);
    sum += uGlow[i] * glow * (.35 + .65 * max(dot(n, toward / sqrt(d2)), 0.)) / (.5 + d2);
  }
  return sum;
}
vec3 surroundings(vec3 r) {
  vec3 day = mix(vec3(.62, .52, .4), vec3(1., .96, .88), smoothstep(-.3, .5, r.y));
  day += vec3(1.5, 1.35, 1.1) * smoothstep(.86, .99, dot(r, normalize(uSun + vec3(0., .25, 0.))));
  vec3 night = mix(vec3(.006, .008, .012), vec3(.035, .045, .07), smoothstep(-.2, .8, r.y));
  // A tall softbox on each side of the viewer, warm and cool: they run along the edges as the object turns
  vec3 ahead = normalize(vec3(uEye.x, 0., uEye.z));
  float turned = atan(dot(r, vec3(ahead.z, 0., -ahead.x)), dot(r, ahead));
  float box = smoothstep(.34, .20, abs(abs(turned) - 1.12)) * smoothstep(-.42, -.18, r.y) * smoothstep(.97, .72, r.y);
  float above = smoothstep(.16, .06, abs(r.y - .80)) * smoothstep(1.5, .9, abs(turned));
  night += (turned > 0. ? vec3(.62, .92, 1.25) : vec3(1.25, .86, .56)) * box * 1.5 + vec3(.85, .92, 1.05) * above * .55;
  return mix(day, night, uNight);
}

// ---------- Two lamps, two walls ----------
// Each lamp stands at the level of the table, straight in front of one of the two names.
// What reaches the wall is the light that passes between the letters.
float between(int name, float along, float y) {
  float open = 1.;
  for (int i = 0; i < 7; i++) {
    float centre = uBlock[i].x + .5, depth = name == 0 ? centre : -centre;
    float t = (depth + LAMP) / (WALL + LAMP);
    float soft = .012 + .085 * t * (WALL - depth) / (depth + LAMP);
    float d = letter(name == 0 ? uLetters[i].x : uLetters[i].y, vec2(along * t - centre + .5, y * t - uBlock[i].z));
    open = min(open, smoothstep(-soft, soft, d));
  }
  return open;
}
vec3 wall(int name, float along, float y) {
  float mine = name == 0 ? uLamps.x : uLamps.y, other = name == 0 ? uLamps.y : uLamps.x;
  vec3 tint = name == 0 ? WARM : COOL, second = name == 0 ? COOL : WARM;
  float middle = name == 0 ? -.9 : .9; // the letters grow towards the corner, and so does the light
  float r = length(vec2((along - middle) / 8.3, (y - 1.35) / (y > 1.35 ? 4.9 : 7.)));
  float pool = smoothstep(1.02, .50, r) * (.72 + .5 * exp(-r * r * 3.2));
  vec3 rim = mix(vec3(1.), tint, smoothstep(.55, .95, r) * .7);
  float rough = noise(vec2(along, y) * 1.3) * .10 + noise(vec2(along, y) * 7.) * .08 + noise(vec2(along, y) * 38.) * .10;
  float corner = name == 0 ? along + WALL : WALL - along;
  float shut = smoothstep(0., .9, corner) * .35 + .65; // corners are always a little darker
  vec3 light = tint * rim * mine * pool * between(name, along, y) * smoothstep(-.02, .05, y) * 1.05;
  light += second * other * .085 * exp(-corner * .30) * smoothstep(5.5, 0., y);
  light += tint * mine * .022 * exp(-r * 1.4);
  float ends = smoothstep(7.6, 4.2, y) * smoothstep(WALL + 2.6, WALL - 1.6, name == 0 ? along : -along); // no edges in the dark
  return light * (.86 + rough) * shut * ends;
}
// The same walls, seen in the lacquer
vec3 room(vec3 p, vec3 r) {
  if (uLamps.z < .01) return vec3(0.);
  if (r.z > .001) { vec3 h = p + r * (WALL - p.z) / r.z; if (h.x > -WALL && h.y > 0.) return wall(0, h.x, h.y) * uLamps.z; }
  if (r.x < -.001) { vec3 h = p + r * (-WALL - p.x) / r.x; if (h.z < WALL && h.y > 0.) return wall(1, h.z, h.y) * uLamps.z; }
  return vec3(0.);
}
vec3 beams(vec3 n) {
  vec3 straight = WARM * uLamps.x * max(-n.z, 0.) + COOL * uLamps.y * max(n.x, 0.);
  vec3 back = WARM * uLamps.x * max(-n.z * -.7 + .25 + n.y * .2, 0.) + COOL * uLamps.y * max(n.x * -.7 + .25 + n.y * .2, 0.);
  return (straight * 2.3 + back * .13) * uLamps.z;
}
vec3 sun() { return mix(vec3(2.5, 2.2, 1.85), vec3(.3, .35, .5), uNight); }
vec3 sky(vec3 n) { return mix(mix(vec3(.42, .31, .22), vec3(.62, .64, .66), n.y * .5 + .5), mix(vec3(.014, .015, .022), vec3(.065, .075, .115), n.y * .5 + .5), uNight); }

vec3 paint(int i, vec3 p, vec3 n, float lit, float open) {
  vec3 base = uTint[i];
  vec3 light = sun() * max(dot(n, uSun), 0.) * lit + sky(n) * open + lamps(p, n, i) * 2.2 + beams(n) * (.4 + .6 * open);
  vec3 result = base * light;
  vec3 r = reflect(-uEye, n);
  float fresnel = .042 + .5 * pow(1. - max(dot(n, uEye), 0.), 5.);
  result += surroundings(r) * fresnel * open;
  vec3 h = normalize(uSun + uEye);
  result += sun() * lit * .16 * pow(max(dot(n, h), 0.), 42.);
  result += (WARM * uLamps.x * pow(max(dot(n, normalize(uEye + vec3(0., 0., -1.))), 0.), 60.) + COOL * uLamps.y * pow(max(dot(n, normalize(uEye + vec3(1., 0., 0.))), 0.), 60.)) * uLamps.z * .55;
  return result + uGlow[i] * uBlock[i].w * (.75 + .5 * n.y * n.y);
}

int nearestSolid(vec3 p) {
  int found = 0; float nearest = 1e3;
  for (int i = 0; i < uCount; i++) {
    vec3 q = local(i, p) - vec3(.5, TALL * .5, .5);
    float d = length(max(abs(q) - vec3(.5, TALL * .5, .5), 0.));
    if (d < nearest) { nearest = d; found = i; }
  }
  return found;
}

vec3 finish(vec3 linear) {
  linear = linear / (1. + linear * .18);
  return pow(clamp(linear, 0., 1.), vec3(.4545));
}

// Light laid over the dark page. Written so that no colour is brighter than its own opacity:
// browsers disagree on what to do with those.
vec4 over(vec3 light, float shade) {
  vec3 seen = min(light + GROUND * (1. - shade), 1.);
  vec3 more = (seen - GROUND) / (1. - GROUND), less = 1. - seen / GROUND;
  float opacity = clamp(max(max(max(more.r, more.g), more.b), max(max(less.r, less.g), less.b)), 0., 1.);
  return vec4(max(seen - GROUND * (1. - opacity), 0.), opacity);
}

void main() {
  if (vPart < 8) {
    vec3 n = normalOf(vPart, vPoint);
    vec3 p = vPoint + n * .012;
    color = vec4(finish(paint(vPart, vPoint, n, sunlight(vPoint + n * .02), openness(p, n, true))), 1.);
    return;
  }
  if (vPart == 8) {
    bool top = vPoint.y > -.004;
    vec3 n = top ? vec3(0., 1., 0.) : normalize(vec3(vPoint.x, 0., vPoint.z));
    float edge = smoothstep(RIM - .05, RIM, length(vPoint.xz));
    if (top) n = normalize(mix(n, vec3(vPoint.x / RIM, .6, vPoint.z / RIM), edge * .8));
    vec3 p = vPoint + n * .012;
    float lit = top ? sunlight(p) : 1., open = top ? openness(p, n, false) : 1.;
    vec2 flat2 = vec2(vPoint.x + vPoint.z, vPoint.x - vPoint.z) * .70710678;
    float gold = top ? texture(uRings, flat2 / (2. * RIM) + .5).r : smoothstep(.02, .0, abs(vPoint.y + .07) - .012);
    vec3 base = mix(vec3(.004, .0165, .0115), vec3(.5, .31, .1), gold);
    vec3 light = sun() * max(dot(n, uSun), 0.) * lit + sky(n) * open + lamps(p, n, -1) * 1.5 + beams(n);
    vec3 r = reflect(-uEye, n);
    float base0 = mix(.007, .42, gold);
    float fresnel = base0 + (1. - base0) * pow(1. - max(dot(n, uEye), 0.), 5.) * mix(mix(.24, .62, uLamps.z), .55, gold);
    vec3 mirror = surroundings(r) * open + (top ? room(p, r) : vec3(0.));
    if (top && fresnel > .05) {
      // The solids, mirrored in the lacquer
      float t = .02;
      for (int i = 0; i < 30; i++) {
        vec3 q = p + r * t;
        float d = solids(q);
        if (d < .012) {
          int hit = nearestSolid(q);
          vec3 m = normalOf(hit, q);
          mirror = uTint[hit] * (sun() * max(dot(m, uSun), 0.) * .8 + sky(m) * .8 + beams(m)) + uGlow[hit] * uBlock[hit].w;
          break;
        }
        t += max(d, .02);
        if (q.y > TALL + 3.) break;
      }
    }
    vec3 result = base * light + mirror * fresnel * mix(vec3(1.), vec3(1., .78, .42), gold);
    result += sun() * lit * mix(.12, .5, gold) * pow(max(dot(n, normalize(uSun + uEye)), 0.), 60.);
    // Turned on a lathe: the light opens like a fan, as on a record
    if (top) {
      float radius = max(length(vPoint.xz), .4);
      vec3 along = vec3(-vPoint.z, 0., vPoint.x) / radius, h = normalize(uSun + uEye);
      float groove = noise(vec2(radius * 46., 1.)) * .6 + noise(vec2(radius * 170., 5.)) * .4;
      float fan = pow(max(1. - pow(dot(along, h), 2.) * 3.2, 0.), 14.) * smoothstep(.4, 2.6, radius);
      result += mix(vec3(.055, .060, .052), vec3(.020, .026, .036), uNight) * fan * (.35 + groove) * (.35 + .65 * lit) * (1. - edge) * mix(1., 2.6, gold);
    }
    // Letters passing under the needle light up
    if (top) {
      float radius = length(vPoint.xz);
      float near = smoothstep(.955, .997, dot(vPoint.xz / max(radius, .01), uNeedle.xy));
      float outer = near * uNeedle.z * smoothstep(.55, .3, abs(radius - ${RINGS[0].radius.toFixed(2)}));
      float inner = near * uNeedle.w * smoothstep(.5, .25, abs(radius - ${RINGS[1].radius.toFixed(2)}));
      result += (uGlow[0] * outer + uGlow[7] * inner) * (gold * 2.6 + .07);
    }
    color = vec4(finish(result), 1.);
    return;
  }
  if (vPart > 9) {
    // Nothing but light: where no lamp reaches, the walls are not there
    color = over(finish(wall(vPart - 10, vPart == 10 ? vPoint.x : vPoint.z, vPoint.y) * uLamps.z), 0.);
    return;
  }
  // Paper: only the shadow and the spilled light are drawn, the page shows through
  float away = length(vPoint.xz);
  float fade = smoothstep(15.5, 9.5, away);
  if (fade <= 0.) discard;
  vec2 thrown = -uSun.xz / uSun.y * DEPTH;
  float along = clamp(dot(vPoint.xz, thrown) / dot(thrown, thrown), 0., 1.);
  float lit = smoothstep(-.03 - .07 * along, .03 + .09 * along, length(vPoint.xz - thrown * along) - RIM);
  float d = table(vPoint + vec3(0., .02, 0.));
  float contact = exp(-d * 1.9) * .5 + exp(-d * 7.) * .3;
  float dark = max((1. - lit) * .52, contact * .62) * mix(1., .55, uNight) * fade;
  vec3 spill = pow(lamps(vPoint, vec3(0., 1., 0.), -1) * .35, vec3(.6)) * uNight * fade * .5;
  // The floor gets what the walls send back
  vec3 sent = WARM * uLamps.x * exp(-(WALL - vPoint.z) * .62) * smoothstep(8.5, 2., abs(vPoint.x + .9)) + COOL * uLamps.y * exp(-(vPoint.x + WALL) * .62) * smoothstep(8.5, 2., abs(vPoint.z - .9));
  if (vPoint.z < WALL && vPoint.x > -WALL) spill += pow(sent * uLamps.z * .10 * (1. - dark), vec3(.6));
  vec3 paper = vec3(.16, .085, .03) * dark * (1. - uNight) + spill;
  color = uNight > 0. ? over(paper, dark) : vec4(paper, dark);
}`;

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
};

const unit = v => { const length = Math.hypot(...v); return v.map(value => value / length); };

// Two rings of gold letters: each sits at the angle where it sounds, one turn for the whole tune.
const inlay = size => {
  const image = document.createElement('canvas');
  image.width = image.height = size;
  const pen = image.getContext('2d');
  const scaled = size / (2 * TABLE);
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, size, size);
  pen.translate(size / 2, size / 2);
  pen.scale(scaled, scaled);
  pen.strokeStyle = pen.fillStyle = '#f00';
  for (const [radius, width] of [[7.16, .035], [6.33, .02], [5.56, .035]]) {
    pen.lineWidth = width;
    pen.beginPath();
    pen.arc(0, 0, radius, 0, 7);
    pen.stroke();
  }
  for (const ring of RINGS) for (const note of ring.notes) {
    pen.save();
    pen.rotate(note.beat / BEATS * 2 * Math.PI);
    pen.translate(0, -ring.radius);
    const scale = ring.size / 180;
    pen.scale(scale, scale);
    pen.translate(-50, -90);
    pen.fill(new Path2D(outline(note.letter)), 'evenodd');
    pen.restore();
  }
  return image;
};

export const createObject = canvas => {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const link = fragment => {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
    gl.bindAttribLocation(program, 0, 'aPoint');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    return program;
  };
  const casting = link(DEPTH_ONLY);
  const castBlock = gl.getUniformLocation(casting, 'uBlock'), castView = gl.getUniformLocation(casting, 'uView');
  const program = link(FRAGMENT);
  gl.useProgram(program);
  const at = name => gl.getUniformLocation(program, name);
  const uniforms = Object.fromEntries(['uBlock', 'uView', 'uSunView', 'uCount', 'uSun', 'uEye', 'uNight', 'uNeedle', 'uLamps'].map(name => [name, at(name)]));

  // Geometry
  const points = [];
  const ends = PAIRS.map(([first, second], part) => {
    for (const triangle of solid(contours(first), contours(second))) for (const point of triangle) points.push(...point, part);
    return points.length / 4;
  });
  const solidsEnd = ends[EXTRA - 1], tableStart = ends[EXTRA];
  const sides = 128;
  const spoke = (index, radius) => [Math.cos(index / sides * 2 * Math.PI) * radius, Math.sin(index / sides * 2 * Math.PI) * radius];
  for (let i = 0; i < sides; i++) {
    const [p, q] = [spoke(i, TABLE), spoke(i + 1, TABLE)];
    points.push(0, 0, 0, 8, p[0], 0, p[1], 8, q[0], 0, q[1], 8);
    points.push(p[0], 0, p[1], 8, p[0], -DEPTH, p[1], 8, q[0], 0, q[1], 8, q[0], 0, q[1], 8, p[0], -DEPTH, p[1], 8, q[0], -DEPTH, q[1], 8);
  }
  const opaque = points.length / 4;
  const quad = corner => { for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) points.push(...corner(s, t)); };
  quad((s, t) => [s * 16, -DEPTH, t * 16, 9]);
  const upTo = t => (t < 0 ? -DEPTH : 8);
  quad((s, t) => [s < 0 ? -WALL : WALL + 3, upTo(t), WALL, 10]);
  quad((s, t) => [-WALL, upTo(t), s < 0 ? -WALL - 3 : WALL, 11]);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);

  // Textures
  const texture = (unit, name) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.uniform1i(at(name), unit);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  };
  const field = distanceField(ATLAS, PER_UNIT, PAD);
  texture(0, 'uField');
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, field.width, field.height, 0, gl.RED, gl.FLOAT, field.data);
  texture(1, 'uRings');
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, inlay(2048));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));

  // Shadow map: one texture, two ways of reading it
  const depth = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, depth);
  [gl.NEAREST, gl.LINEAR].forEach((filter, index) => {
    const reader = gl.createSampler();
    gl.samplerParameteri(reader, gl.TEXTURE_MIN_FILTER, filter);
    gl.samplerParameteri(reader, gl.TEXTURE_MAG_FILTER, filter);
    gl.samplerParameteri(reader, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(reader, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (index) gl.samplerParameteri(reader, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    if (index) gl.samplerParameteri(reader, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.bindSampler(2 + index, reader);
  });
  gl.uniform1i(at('uDepth'), 2);
  gl.uniform1i(at('uShade'), 3);
  const sunside = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, sunside);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  gl.uniform1f(at('uCells'), ATLAS.length);
  gl.uniform2fv(at('uLetters'), PAIRS.flatMap(([first, second]) => [ATLAS.indexOf(first), ATLAS.indexOf(second)]));
  gl.uniform3fv(at('uTint'), PAIRS.flatMap((_, index) => index === EXTRA ? [.1, .3, .4] : [.5, .042, .011]));
  gl.uniform3fv(at('uGlow'), PAIRS.flatMap((_, index) => index === EXTRA ? [.28, .78, 1.15] : [1.25, .26, .08]));
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const blocks = new Float32Array(32);
  const view = new Float32Array(16), sunView = new Float32Array(16);
  let width = 1, height = 1, pixels = [1, 1];

  // Where each solid stands; `open` makes room for the T between the first two letters.
  const place = (index, open) => {
    if (index === EXTRA) return -2.5 * STEP;
    return (index - 3) * STEP + open * STEP * (index === 0 ? -.5 : .5);
  };
  const axes = turn => {
    const c = Math.cos(turn), s = Math.sin(turn), k = Math.SQRT1_2;
    // world x and z of the a and b axes after the turn
    return { a: [k * c + k * s, -k * s + k * c], b: [k * c - k * s, -k * s - k * c] };
  };

  return {
    lost: () => gl.isContextLost(),
    resize(nextWidth, nextHeight, ratio) {
      width = nextWidth;
      height = nextHeight;
      const w = Math.round(width * ratio), h = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      pixels = [w, h];
    },
    // Screen position of a solid's centre, in CSS pixels from the canvas corner
    project({ turn, tilt, zoom, x = 0, y = 0, open = 0 }, index, up = TALL / 2) {
      const { a, b } = axes(turn);
      const p = place(index, open);
      return [width / 2 + x + p * (a[0] + b[0]) * zoom, height / 2 + y - (up * Math.cos(tilt) - p * (a[1] + b[1]) * Math.sin(tilt)) * zoom];
    },
    render({ turn, tilt, zoom, x = 0, y = 0, night = 0, open = 0, extra = 0, lifts = [], glows = [], rings = [0, 0], lamps = [0, 0, 0] }) {
      const { a, b } = axes(turn);
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      const sx = 2 * zoom / width, sy = 2 * zoom / height, sz = -1 / 40;
      // columns: a, y, b, origin
      view.set([
        a[0] * sx, -a[1] * st * sy, a[1] * ct * sz, 0,
        0, ct * sy, st * sz, 0,
        b[0] * sx, -b[1] * st * sy, b[1] * ct * sz, 0,
        2 * x / width, -2 * y / height, 0, 1,
      ]);
      for (let index = 0; index < 8; index++) {
        const p = place(index, open) - .5;
        blocks.set([p, p, (lifts[index] || 0), glows[index] || 0], index * 4);
      }
      const into = (wx, wy, wz) => [wx * a[0] + wz * a[1], wy, wx * b[0] + wz * b[1]];
      const sun = unit(into(-.36, .84, .52));
      const side = unit([sun[2], 0, -sun[0]]);
      const rise = [sun[1] * side[2] - sun[2] * side[1], sun[2] * side[0] - sun[0] * side[2], sun[0] * side[1] - sun[1] * side[0]];
      sunView.set([
        side[0] / COVER, rise[0] / COVER, -sun[0] / COVER, 0,
        side[1] / COVER, rise[1] / COVER, -sun[1] / COVER, 0,
        side[2] / COVER, rise[2] / COVER, -sun[2] / COVER, 0,
        -side[1] * CENTRE / COVER, -rise[1] * CENTRE / COVER, sun[1] * CENTRE / COVER, 1,
      ]);
      const drawSolids = () => {
        gl.drawArrays(gl.TRIANGLES, 0, solidsEnd);
        if (extra > 0) gl.drawArrays(gl.TRIANGLES, solidsEnd, tableStart - solidsEnd);
      };

      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sunside);
      gl.viewport(0, 0, SHADOW, SHADOW);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(casting);
      gl.uniform4fv(castBlock, blocks);
      gl.uniformMatrix4fv(castView, false, sunView);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 4);
      drawSolids();
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, ...pixels);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, depth);

      gl.useProgram(program);
      gl.uniform4fv(uniforms.uBlock, blocks);
      gl.uniformMatrix4fv(uniforms.uView, false, view);
      gl.uniform1i(uniforms.uCount, extra > 0 ? 8 : 7);
      gl.uniformMatrix4fv(uniforms.uSunView, false, sunView);
      gl.uniform3fv(uniforms.uSun, sun);
      gl.uniform3fv(uniforms.uEye, into(0, st, ct));
      gl.uniform1f(uniforms.uNight, night);
      const needle = into(0, 0, -1);
      gl.uniform4f(uniforms.uNeedle, needle[0], needle[2], rings[0], rings[1]);
      gl.uniform3fv(uniforms.uLamps, lamps);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      drawSolids();
      gl.drawArrays(gl.TRIANGLES, tableStart, opaque - tableStart);
      gl.enable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, opaque, lamps[2] > 0 ? 18 : 6);
    },
  };
};
