// The sea seen from above: sand, wet sand, a sheet of water that comes and goes, light that gathers on the bottom.
import { createPainter } from './gl.js';

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { float n = hash(p); return vec2(n, hash(p + n + 17.17)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * .56 + noise(p * 2.07 + 7.3) * .28 + noise(p * 4.21 + 3.1) * .16; }
`;

// Rays of sunlight, bent by small waves and collected on the bottom. A grid of light is moved about; where it bunches up, it is brighter.
const RAYS_VERTEX = `#version 300 es
precision highp float;
uniform float uTime;
out vec2 vFrom;
const int N = 150;
void main() {
  int cell = gl_VertexID / 6, corner = gl_VertexID % 6;
  vec2 at = vec2(cell % N, cell / N) + vec2(corner == 1 || corner == 2 || corner == 4, corner == 2 || corner == 4 || corner == 5);
  vec2 p = at / float(N) * 1.24 - .12;
  vec2 bend = vec2(0.);
  // Whole numbers of waves, so that the picture repeats without a seam
  const vec2 w[11] = vec2[11](vec2(1., 2.), vec2(-2., 2.), vec2(3., 1.), vec2(2., -3.), vec2(-4., 1.), vec2(1., 5.), vec2(5., 3.), vec2(-3., 6.), vec2(7., -2.), vec2(4., 7.), vec2(-8., -4.));
  for (int i = 0; i < 11; i++) {
    float size = length(w[i]);
    bend += w[i] / size * cos(6.2832 * dot(w[i], p) + uTime * sqrt(size) * (i % 2 == 0 ? 1.15 : -.95) + float(i) * 2.4) / pow(size, 1.12);
  }
  vFrom = p;
  gl_Position = vec4((p + bend * .034) * 2. - 1., 0., 1.);
}`;
const RAYS = `#version 300 es
precision highp float;
in vec2 vFrom;
out vec4 color;
void main() {
  float gathered = abs(determinant(mat2(dFdx(vFrom), dFdy(vFrom)))) * 262144.;
  color = vec4(vec3(gathered * .16), 1.);
}`;

// Rings on the water: height in x, height one step earlier in y
const RINGS = `#version 300 es
precision highp float;
uniform sampler2D uBefore;
uniform vec2 uGrid;    // cells
uniform vec2 uShift;   // how far the page moved, in cells
uniform vec4 uDrops[6]; // x, y (cells), radius, strength
out vec4 color;
void main() {
  vec2 at = gl_FragCoord.xy + uShift, px = 1. / uGrid;
  vec2 uv = at * px;
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) { color = vec4(0.); return; }
  vec2 now = texture(uBefore, uv).xy;
  float around = texture(uBefore, uv + vec2(px.x, 0.)).x + texture(uBefore, uv - vec2(px.x, 0.)).x + texture(uBefore, uv + vec2(0., px.y)).x + texture(uBefore, uv - vec2(0., px.y)).x;
  float next = (around * .5 - now.y) * .978;
  for (int i = 0; i < 6; i++) { vec2 d = gl_FragCoord.xy - uDrops[i].xy; next += uDrops[i].w * exp(-dot(d, d) / (uDrops[i].z * uDrops[i].z)); }
  vec2 rim = smoothstep(vec2(0.), vec2(6.), gl_FragCoord.xy) * smoothstep(vec2(0.), vec2(6.), uGrid - gl_FragCoord.xy);
  color = vec4(clamp(next, -4., 4.) * rim.x * rim.y, now.x, 0., 1.);
}`;

const SEA = `#version 300 es
precision highp float;
uniform vec2 uSize;    // canvas, in CSS pixels
uniform float uRatio;
uniform float uTop;    // canvas top, from the top of the beach
uniform float uShore;  // waterline, from the top of the beach
uniform float uTime;
uniform float uSurge;  // how far the water has climbed, and how far the sand is still wet
uniform float uWet;
uniform float uBack;   // 1 while the water runs back
uniform float uCrest;  // the next wave: distance from the shore, and strength
uniform float uSwell;
uniform sampler2D uSand, uRays, uRings, uCarve;
uniform float uRinging;
uniform vec4 uText;    // the writing: left, top, width, height, from the middle and the top of the beach
uniform vec2 uWriting; // how much of it has been written, how much the water has left
uniform vec4 uSwim; // who is swimming: where, how hard, one metre
uniform vec4 uBoats[4]; // x, y, half length, angle: what floats there throws a shadow
out vec4 color;
${NOISE}
const vec2 SUN = vec2(-.58, -.81);

// Two pictures of the same sand, mixed in patches, so that the eye finds no repetition
vec3 sand(vec2 p) {
  vec2 uv = p / 640.;
  vec3 a = texture(uSand, uv).rgb, b = texture(uSand, mat2(.93, -.367, .367, .93) * uv * 1.13 + .37).rgb;
  vec3 c = mix(a, b, smoothstep(.38, .62, noise(p * .0045)));
  return pow(c, vec3(.82)) * vec3(1.13, 1.105, 1.03);
}
// Nearest and second nearest of scattered points: the walls between them are the lace of the foam
vec2 cells(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float one = 8., two = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = hash2(i + g);
    vec2 r = g + .5 + .42 * sin(uTime * .5 + 6.283 * o) - f;
    float d = dot(r, r);
    if (d < one) { two = one; one = d; } else if (d < two) two = d;
  }
  return sqrt(vec2(one, two));
}
// Bubbles pop from the middle: round holes that grow until only threads are left
float foam(vec2 p, float amount) {
  if (amount <= .01) return 0.;
  p += (vec2(noise(p * .021 + uTime * .07), noise(p * .021 + 31. - uTime * .07)) - .5) * 58. + (vec2(noise(p * .11 + 5.), noise(p * .11 + 47.)) - .5) * 9.;
  vec2 a = cells(p / 27.), b = cells(p / 11. + 9.), c = cells(p / 4.6 + 3.);
  float large = a.x / a.y, medium = b.x / b.y, fine = c.x / c.y;
  float patchy = (noise(p * .017 + 3.) - .5) * .42;
  float open = clamp(1.04 - amount + patchy * (1. - amount), 0., 1.2);
  float lace = smoothstep(open - .1, open + .07, large * .72 + medium * .28);
  lace *= mix(1., smoothstep(open * .62 - .12, open * .62 + .12, medium), .8);
  lace *= mix(1., smoothstep(.1, .5, fine), .5 * (1. - amount * amount));
  return lace * smoothstep(0., .22, amount);
}
// Slopes of the open water: a few long waves towards the shore, many short ones across
vec2 waves(vec2 p, float t, float size) {
  vec2 slope = vec2(0.);
  p += vec2(noise(p * .006 + t * .03), noise(p * .006 + 40. - t * .03)) * 90.;
  float k = .024, a = .05, turn = 1.9;
  for (int i = 0; i < 11; i++) {
    vec2 d = vec2(sin(turn) * .8, -abs(cos(turn)) - .25);
    d = normalize(i > 4 ? vec2(sin(turn), cos(turn)) : d);
    slope += d * a * cos(dot(d, p) * k - t * sqrt(932. * k) * .62 + float(i) * 1.7);
    k *= 1.31; a *= .955; turn += 2.4;
  }
  return slope * size;
}

void main() {
  vec2 view = vec2(gl_FragCoord.x / uRatio, uSize.y - gl_FragCoord.y / uRatio);
  vec2 p = vec2(view.x - uSize.x * .5, uTop + view.y);
  float y = p.y - uShore;

  // Where the water ends, at this moment
  float tongues = abs(noise(vec2(p.x * .0072 + 3., uTime * .03)) * 2. - 1.) * 44. + abs(noise(vec2(p.x * .019 + 40., uTime * .06)) * 2. - 1.) * 15.;
  float uneven = (noise(vec2(p.x * .0026 + 3., uTime * .02)) - .5) * 96. + (noise(vec2(p.x * .05, uTime * .12)) - .5) * 6. + 26. - tongues;
  float edge = uneven - uSurge * (1. + (noise(vec2(p.x * .004 + 8., floor(uTime / 8.2))) - .5) * .22) + sin(uTime * .9 + p.x * .006) * 5.;
  float past = y - edge; // positive: under water
  float soaked = y - (uneven * .9 - uWet - 6. + (noise(p * .035) - .5) * 16.);

  // ---------- Dry and wet sand ----------
  vec3 ground = sand(p);
  float grain = hash(floor(p * uRatio * .8)) - .5;
  ground *= 1. + grain * .07;

  // The writing: a groove, its shaded side, its lit side, and the sand pushed out along the rim
  vec2 inText = (p - uText.xy) / uText.zw;
  if (uWriting.x > 0. && inText.x > -.05 && inText.x < 1.05 && inText.y > -.2 && inText.y < 1.2) {
    vec2 shake = (vec2(noise(p * .2), noise(p * .2 + 9.)) - .5) * 2.6 / uText.zw;
    vec2 at = inText + shake, e = 1.7 / uText.zw;
    #define DEEP(q) (textureLod(uCarve, q, .9).r * .5 + textureLod(uCarve, q, 2.4).r * .5)
    float here = DEEP(at), written = smoothstep(0., .06, uWriting.x * 1.1 - at.x + (noise(p * .06) - .5) * .05);
    float left = written * uWriting.y * (1. - .97 * smoothstep(-26., 10., past));
    vec2 slope = vec2(DEEP(at + vec2(e.x, 0.)) - DEEP(at - vec2(e.x, 0.)), DEEP(at + vec2(0., e.y)) - DEEP(at - vec2(0., e.y)));
    float rim = smoothstep(.02, .16, textureLod(uCarve, at, 3.6).r) * (1. - smoothstep(.12, .5, here));
    float lit = dot(slope, SUN);
    ground *= 1. + left * (clamp(lit * 1.25, -.62, .5) - here * .24 + rim * .09);
    ground = mix(ground, ground * vec3(.9, .85, .78), here * left * .7);
  }

  float wet = smoothstep(-8., 10., soaked) * (1. - step(0., past) * .0);
  vec3 damp = mix(vec3(dot(ground, vec3(.3, .55, .15))), ground, .8) * vec3(.655, .625, .6);
  // Wet sand is a poor mirror for the sky
  float shine = smoothstep(0., 60., soaked) * (.35 + .65 * uBack);
  damp += vec3(.34, .41, .46) * shine * (.1 + .16 * noise(p * vec2(.011, .034)) + .1 * (dot(ground, vec3(.33)) - .62));
  vec3 result = mix(ground, damp, wet);

  if (past > -3.) {
    // ---------- Water ----------
    float far = max(past, 0.), open = smoothstep(20., 420., y);
    float bed = (fbm(p * .0052 + 11.) - .5) * 1.1;
    float depth = far * .0016 + pow(max(y, 0.) / 820., 1.7) * 3.4 * (1. + bed * .55);
    depth = max(depth, .012) + smoothstep(100., 420., y) * bed * .32;
    depth = max(depth, .012);

    vec2 slope = waves(p, uTime, mix(.32, 1., open));
    if (uRinging > .5) {
      vec2 uv = vec2(view.x, uSize.y - view.y) / uSize, e = vec2(2.6) / uSize;
      slope += vec2(texture(uRings, uv + vec2(e.x, 0.)).x - texture(uRings, uv - vec2(e.x, 0.)).x, texture(uRings, uv - vec2(0., e.y)).x - texture(uRings, uv + vec2(0., e.y)).x) * .34;
    }
    // The wave that is about to arrive: a soft hump with a steep front
    float along = y - uCrest - uneven * 1.25 - (fbm(vec2(p.x * .009, uTime * .05 + 20.)) - .5) * 44.;
    float front = along < 0. ? exp(-along * along / 190.) : exp(-along * along / 2600.);
    float lift = uSwell * front;
    slope.y += uSwell * (along < 0. ? front * -along * .055 : -front * along * .0052);

    // What the water shows of the bottom, moved by the slopes and by where you look from
    vec2 lean = vec2(p.x, view.y - uSize.y * .5) * -.022 * depth;
    vec2 floorAt = p + slope * (14. + 34. * min(depth, 2.4)) + lean;
    vec3 bottom = pow(sand(floorAt), vec3(1.35)) * vec3(.93, .93, .9);
    // Seagrass meadows and a few stones, further out
    float patches = fbm(floorAt * .0031 + vec2(4.7, 1.3)) + (noise(floorAt * .045) - .5) * .12;
    float meadow = smoothstep(.565, .63, patches) * smoothstep(430., 900., y);
    bottom = mix(bottom, vec3(.075, .125, .07) * (.55 + noise(floorAt * vec2(.16, .07)) * .9), meadow * .86);

    // Sunlight gathered on it: two layers that never line up
    float blur = clamp(.4 + depth * .75, 0., 4.);
    vec2 r1 = floorAt / 430. + vec2(.011, .017) * uTime, r2 = mat2(.8, .6, -.6, .8) * floorAt / 300. - vec2(.013, .008) * uTime;
    vec2 split = slope * .006 + .0011;
    vec3 rays = vec3(textureLod(uRays, r1 + split, blur).r + textureLod(uRays, r2 + split, blur).r, textureLod(uRays, r1, blur).r + textureLod(uRays, r2, blur).r, textureLod(uRays, r1 - split, blur).r + textureLod(uRays, r2 - split, blur).r) * 3.1;
    float sunny = smoothstep(.015, .2, depth);
    bottom *= mix(vec3(1.), .5 + rays * .56, sunny * exp(-depth * .16));

    // Shadows of what floats, on the bottom and swaying with it
    float shade = 0.;
    for (int i = 0; i < 4; i++) {
      vec4 b = uBoats[i];
      if (b.z <= 0.) continue;
      vec2 d = p + slope * 60. - b.xy + SUN * -1. * vec2(-26., -40.) * 1.;
      float c = cos(b.w), s = sin(b.w);
      d = vec2(d.x * c + d.y * s, -d.x * s + d.y * c) / vec2(b.z, b.z * .235);
      float inside = length(vec2(pow(abs(d.x), 1.35), d.y));
      shade = max(shade, 1. - smoothstep(.55, 1.25, inside));
    }
    bottom *= 1. - shade * .62;

    // Water takes the red away first, then gives back its own colour
    vec3 through = exp(-depth * vec3(1.7, .36, .24));
    vec3 own = mix(vec3(.19, .655, .68), vec3(.014, .245, .335), smoothstep(.1, 5.6, depth));
    vec3 water = bottom * through + own * (1. - exp(-depth * vec3(.75, .62, .6))) * (1. - shade * .3);

    // The skin: sky, the sides of the waves, sparks of sun
    vec3 n = normalize(vec3(-slope, 1.));
    float facing = dot(n.xy, SUN);
    water += vec3(.62, .82, .95) * (.022 + .16 * max(0., facing)) * mix(.45, 1., open);
    water *= 1. + facing * mix(.24, .62, smoothstep(1.2, 4., depth));
    vec2 fine = slope + (vec2(noise(p * .33 + uTime * 1.7), noise(p * .33 + 50. - uTime * 1.6)) - .5) * .3;
    vec3 half_ = normalize(vec3(SUN * .52, 1.));
    float spark = pow(max(0., dot(normalize(vec3(-fine, 1.)), half_)), 900.);
    water += vec3(1., .97, .88) * min(spark * 1.6, 1.4) * smoothstep(30., 260., y);
    // Light through the top of the wave
    water = mix(water, vec3(.42, .86, .78), lift * .24 * smoothstep(-34., -4., along) * smoothstep(60., 6., along));

    // ---------- Foam ----------
    float line = exp(-far / (2.5 + 7. * noise(vec2(p.x * .034, uTime * .3)))) * (.72 + .28 * noise(p * .5));
    float tongue = mix(74., 150., uBack) * (.55 + noise(vec2(p.x * .008, uTime * .06)));
    float sheet = exp(-far / tongue) * mix(.86, .52, uBack) * smoothstep(-4., 26., uSurge + 20.);
    float left = .33 * smoothstep(0., 40., far) * exp(-far / 210.) * noise(p * .013 + uTime * .02);
    float breaking = uSwell * smoothstep(-16., -2., along) * exp(-max(along, 0.) / 46.) * (.62 + .6 * noise(vec2(p.x * .012, uTime * .1)));
    vec2 drift = p + vec2(0., uSurge * .55) + slope * 22.;
    float white = max(foam(drift, clamp(max(sheet, breaking) + left, 0., .97)), line * .95);
    if (uSwim.z > .01) { // kicked up by the feet, thrown forward by the hands
      vec2 d = (p - uSwim.xy) / uSwim.w;
      float wide = .2 + max(d.y, 0.) * .2;
      float churned = exp(-d.x * d.x / (wide * wide)) * smoothstep(.1, .8, d.y) * exp(-max(d.y - 1.1, 0.) / 1.1);
      vec2 hand = vec2(abs(d.x) - .34, d.y + .72);
      churned += exp(-dot(hand, hand) * 16.) * .8 + exp(-pow(length(d * vec2(1.15, .62)) - .42, 2.) * 60.) * .34;
      white = max(white, foam(drift * 1.8 + 90., clamp(churned * 1.15, 0., .96) * uSwim.z));
    }
    vec3 froth = vec3(.99, .99, .97) * (.9 + .12 * noise(p * .8)) - .06 * smoothstep(.2, 1., noise(p * .2));
    // A thin shadow below the lace
    float under = foam(drift + vec2(5., 7.), clamp(max(sheet, breaking) * .9, 0., .9)) * smoothstep(8., 60., far);
    water *= 1. - under * .16;
    water = mix(water, froth, white * mix(.72, .97, clamp(max(sheet, breaking) * 1.5, 0., 1.)));

    result = mix(result, water, smoothstep(-1.2, 1.2, past));
    // The edge of the sheet bends the light: dark in front, bright behind
  }
  result *= 1. - .22 * smoothstep(-9., -1., past) * (1. - smoothstep(-1., .5, past));
  // Its first metres lie over the end of the path
  float there = smoothstep(8., 150., p.y + (noise(p * .02) - .5) * 60.);
  color = vec4(clamp(result, 0., 1.) * there, there);
}`;

export const createWater = canvas => {
  const painter = createPainter(canvas, { alpha: true });
  if (!painter) return null;
  const { gl } = painter;
  const paint = painter.program(SEA);
  const gather = painter.program(RAYS, RAYS_VERTEX);
  const ring = painter.floats && painter.program(RINGS);
  if (!paint || !gather) return null;
  const sand = painter.texture({ repeat: true, mips: true });
  const carve = painter.texture({ mips: true });
  const rays = painter.target(512, 512, { repeat: true, mips: true });
  let rings = null, turn = 0, before = null;
  const drops = new Float32Array(24);
  const waiting = [];

  return {
    lost: painter.lost,
    ready: sand.load('/assets/daniele/sabbia.webp?v=1'),
    carve: source => carve.set(source),
    // Something touches the water, in CSS pixels from the middle and the top of the beach
    drop: (x, y, radius, strength) => { if (waiting.length < 40) waiting.push([x, y, radius, strength]); },
    draw: ({ width, height, ratio, top, shore, time, surge, wet, back, crest, swell, text, writing, boats, swim }) => {
      painter.resize(Math.round(width * ratio), Math.round(height * ratio));
      gather({ uTime: time * .9 }, { target: rays, count: 150 * 150 * 6, blend: true, clear: true });
      rays.refresh();
      if (ring) {
        const w = Math.round(width / 3), h = Math.round(height / 3);
        if (!rings || rings[0].width !== w || rings[0].height !== h) { rings = [painter.target(w, h, { precise: true }), painter.target(w, h, { precise: true })]; before = top; }
        const moved = (top - before) / 3;
        before = top;
        for (let step = 0; step < 2; step++) {
          drops.fill(0);
          for (let i = 0; i < 6 && waiting.length; i++) { const [x, y, radius, strength] = waiting.shift(); drops.set([(x + width / 2) / 3, h - (y - top) / 3, radius / 3, strength], i * 4); }
          ring({ uBefore: rings[turn], uGrid: [w, h], uShift: [0, step ? 0 : -moved], uDrops: drops }, { target: rings[1 - turn] });
          turn = 1 - turn;
        }
      }
      paint({
        uSize: [width, height], uRatio: ratio, uTop: top, uShore: shore, uTime: time, uSurge: surge, uWet: wet, uBack: back, uCrest: crest, uSwell: swell,
        uSand: sand, uRays: rays, uCarve: carve, ...(rings && { uRings: rings[turn] }), uRinging: rings ? 1 : 0, uText: text, uWriting: writing, uBoats: boats, uSwim: swim,
      });
    },
  };
};
