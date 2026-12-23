// Light, sea, sky and lens of the reconstruction.
const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
`;

// Deep-water waves: direction and length, height, speed. The same numbers move the canoes (see story.js)
export const WAVES = [[.1536, -.6806, .046, 2.62], [-.415, -1.111, .026, 3.41], [1.257, -1.581, .013, 4.46], [-2.48, -2.183, .0035, 5.7], [2.6, -4.2, .0012, 6.96]];

const WORLD = `
uniform float T;
uniform vec3 EYE, SUN;
uniform vec4 VIRTUAL;   // where the drawing board starts, how far it has come, how much of it there is
uniform sampler2D GRAIN; // clouds in r and g, cells of foam in b, sparkle in a
const vec4 WAVE[5] = vec4[5](${WAVES.map(w => `vec4(${w.map(v => v.toFixed(4)).join(', ')})`).join(', ')});

float board(vec2 p) { return VIRTUAL.w * smoothstep(VIRTUAL.z, VIRTUAL.z - .9, distance(p, VIRTUAL.xy)); }
float edge(vec2 p) { float d = distance(p, VIRTUAL.xy) - VIRTUAL.z; return VIRTUAL.w * (exp(-d * d * 14.) + .35 * exp(-abs(d + .5) * 1.6) * step(d, 0.)) * step(VIRTUAL.z, 58.); }

// Height of the sea and its slope
vec3 swell(vec2 p) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < 5; i++) { vec4 w = WAVE[i]; float a = dot(w.xy, p) + w.w * T; sum += vec3(sin(a), cos(a) * w.xy) * w.z; }
  sum *= smoothstep(1., 9., p.y);
  // Near the shore: the water breathes, and small waves come in and break
  float shore = smoothstep(6., -1., p.y), a = T * .83 + .7 * sin(p.x * .23);
  sum.x += shore * (.062 * sin(a) + .016 * sin(p.x * .9 + T * .5));
  float turn = fract(T / 6.1 + .07 * sin(p.x * .19 + 1.)), from = mix(10., -.5, turn), high = .17 * pow(sin(3.1416 * turn), .8), d = p.y - from, wide = d < 0. ? .34 : .95;
  float crest = high * exp(-d * d / (wide * wide));
  sum += vec3(crest, 0., -2. * d / (wide * wide) * crest);
  return sum;
}
float crest(vec2 p) { float turn = fract(T / 6.1 + .07 * sin(p.x * .19 + 1.)), from = mix(10., -.5, turn), d = p.y - from; return smoothstep(.35, .8, turn) * exp(-max(d, 0.) * .95) * step(-.35, d) * smoothstep(-.35, -.05, d); }

vec3 heaven(vec3 d) {
  float up = max(d.y, 0.), s = max(dot(d, SUN), 0.);
  vec3 c = mix(vec3(.74, 1.05, 1.32), vec3(.09, .38, 1.02), pow(up, .5));
  c = mix(c, vec3(1.38, 1.36, 1.28), exp(-up * 10.) * .5);
  // High thin clouds and a few round ones
  vec2 q = d.xz / (up + .13);
  float thin = texture(GRAIN, q * vec2(.021, .05) + vec2(T * .0004, 0.)).r, puff = texture(GRAIN, q * vec2(.05, .066) + vec2(.31 + T * .0006, .4)).g;
  float veil = clamp(smoothstep(.42, .78, thin) * .34 + smoothstep(.5, .66, puff) * .85, 0., 1.);
  c = mix(c, vec3(1.62, 1.60, 1.58) * mix(.82, 1.06, smoothstep(.52, .7, puff)), veil * smoothstep(.015, .13, up) * .92);
  c += vec3(1., .82, .56) * (pow(s, 6.) * .13 + pow(s, 90.) * .55) + vec3(1., .93, .8) * smoothstep(.99955, .99985, s) * 26.;
  return c;
}
// Hills behind the beach, headlands at the sides
vec3 sky(vec3 d) {
  vec3 c = heaven(d);
  float a = atan(d.x, -d.z), land = smoothstep(2.35, 1.2, abs(a));
  for (int i = 0; i < 3; i++) {
    float f = float(i), h = (texture(GRAIN, vec2(a * (.11 + f * .05) + f * .37, .2 + f * .3)).r - .22) * (.21 - f * .05) * land - .012 * (1. - land);
    float ridge = smoothstep(h + .0022, h - .0022, d.y);
    vec3 tone = mix(vec3(.72, .92, 1.05), vec3(.27, .42, .30), f / 2.) * (.86 + .2 * texture(GRAIN, vec2(a * 2.6, d.y * 7.) + f).g);
    c = mix(c, mix(tone, vec3(1.05, 1.2, 1.26), .55 - f * .2), ridge * step(-.02, h));
  }
  return c;
}
vec3 studio(vec3 d) { // the drawing board has its own sky
  float up = d.y;
  vec3 c = mix(vec3(.012, .035, .075), vec3(.002, .006, .018), smoothstep(-.05, .55, up));
  c += vec3(.02, .16, .26) * exp(-abs(up) * 14.);
  return c;
}
vec3 air(vec3 d) { return VIRTUAL.w > 0. ? mix(sky(d), studio(d), smoothstep(14., 40., VIRTUAL.z) * VIRTUAL.w) : sky(d); }

// What the water itself looks like in a direction, from inside
vec3 deep(vec3 d) {
  float s = max(dot(d, normalize(vec3(SUN.x, SUN.y * 1.5, SUN.z))), 0.);
  vec3 c = mix(vec3(.01, .16, .27), vec3(.11, .74, .86), smoothstep(-.8, .95, d.y));
  c += vec3(.4, .85, .75) * pow(s, 5.) * .6;
  return mix(c, vec3(.004, .016, .034) + vec3(.01, .05, .08) * smoothstep(-.4, .8, d.y), VIRTUAL.w * smoothstep(8., 26., VIRTUAL.z));
}
const vec3 SOAK = vec3(.24, .045, .03);
vec3 murk(vec3 c, float far, vec3 d) { return mix(c * exp(-far * SOAK), deep(d), 1. - exp(-far * mix(.075, .02, VIRTUAL.w))); }
`;

const START = `
uniform vec4 LENS; // forward direction and distance of the glass
vec3 start(vec3 ray) { return EYE + ray * (LENS.w / max(dot(ray, LENS.xyz), .2)); }
`;

export const FULL = `${HEAD}
out vec2 uv;
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; uv = p; gl_Position = vec4(p * 2. - 1., 1., 1.); }`;

// ---------- Prepared once ----------
export const GRAIN = `${HEAD}
in vec2 uv; out vec4 color;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float value(vec2 p, float n) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h1(mod(i, n)), h1(mod(i + vec2(1, 0), n)), f.x), mix(h1(mod(i + vec2(0, 1), n)), h1(mod(i + vec2(1, 1), n)), f.x), f.y); }
float fbm(vec2 p, float n, float seed) { float s = 0., a = .5; for (int i = 0; i < 7; i++) { s += a * value(p * n + seed, n); n *= 2.; a *= .5; } return s; }
void main() {
  float a = fbm(uv, 4., 0.), b = fbm(uv + .13 * vec2(a, fbm(uv, 5., 9.)), 6., 17.);
  // Foam: the walls between cells, at two sizes
  float foam = 0.; for (int k = 0; k < 2; k++) { float n = k == 0 ? 14. : 37.; vec2 p = (uv + .02 * vec2(a, b)) * n, i = floor(p), f = fract(p); float d1 = 9., d2 = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), c = mod(i + o, n), q = o + vec2(h1(c + 3.1), h1(c + 7.7)) - f; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } foam += (1. - smoothstep(.0, .2, sqrt(d2) - sqrt(d1))) * (k == 0 ? .62 : .38); }
  color = vec4(a, b, foam, h1(gl_FragCoord.xy));
}`;

// ---------- Small moving pictures: ripples, light on the bottom, rings and foam ----------
const KNOTS = `const vec2 K[18] = vec2[18](vec2(1, 2), vec2(-2, 3), vec2(3, 1), vec2(2, -4), vec2(-4, 2), vec2(1, 5), vec2(5, 3), vec2(-3, 6), vec2(7, -2), vec2(4, 7), vec2(-8, 4), vec2(6, 8), vec2(-9, -5), vec2(11, 3), vec2(-5, 11), vec2(13, -6), vec2(8, 13), vec2(-15, 7));`;
export const RIPPLES = `${HEAD}
in vec2 uv; out vec4 color; uniform float T;
${KNOTS}
void main() { vec3 s = vec3(0.); for (int i = 0; i < 18; i++) { float n = length(K[i]), k = n * 1.1856, a = 6.28318 * dot(K[i], uv) + sqrt(9.81 * k) * T * (i % 5 == 3 ? -1. : 1.) + float(i) * 2.4, h = .0125 / pow(n, 1.55); s += vec3(cos(a) * K[i] * 1.1856 * h, sin(a) * h); } color = vec4(s, 1.); }`;
export const LIGHT_V = `${HEAD}
uniform float T; out vec2 from;
${KNOTS}
const int N = 170;
void main() {
  int cell = gl_VertexID / 6, c = gl_VertexID % 6; vec2 p = (vec2(cell % N, cell / N) + vec2(c == 1 || c == 2 || c == 4, c == 2 || c == 4 || c == 5)) / float(N) * 1.3 - .15, b = vec2(0.);
  for (int i = 0; i < 13; i++) { float n = length(K[i]); b += K[i] / n * cos(6.28318 * dot(K[i], p) + T * sqrt(n) * (i % 2 == 0 ? 1.15 : -.95) + float(i) * 2.4) / pow(n, 1.06); }
  from = p; gl_Position = vec4((p + b * .036) * 2. - 1., 0., 1.);
}`;
export const LIGHT = `${HEAD}
in vec2 from; out vec4 color; uniform float SIZE;
void main() { color = vec4(vec3(abs(determinant(mat2(dFdx(from), dFdy(from)))) * SIZE * SIZE * .34), 1.); }`;
export const MARKS = `${HEAD}
in vec2 uv; out vec4 color;
uniform vec4 AREA, RING[36], FOAM[48]; uniform int RINGS, FOAMS;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 p = AREA.xy + uv * AREA.zw; float h = 0., f = 0.;
  for (int i = 0; i < RINGS; i++) { vec4 r = RING[i]; float age = r.z, d = distance(p, r.xy), q = d - 1.25 * age, w = .2 + .2 * age; h += r.w * exp(-q * q / (w * w)) * cos(8.5 * (d - 1.9 * age)) * exp(-age * .8) / (1. + d * .8); }
  for (int i = 0; i < FOAMS; i++) { vec4 r = FOAM[i]; float w = .17 + .3 * sqrt(r.z), d = distance(p, r.xy); f += r.w * exp(-d * d / (w * w)) * exp(-r.z * .42); }
  color = vec4(h * .1, min(f, 1.5), 0., 1.);
}`;

// ---------- Solid things ----------
export const SOLID_V = `${HEAD}
uniform mat4 VIEW, A, B; uniform vec4 BOX;
layout(location = 0) in vec3 pos; layout(location = 1) in float bend; layout(location = 2) in vec3 normal; layout(location = 3) in vec4 paint;
out vec3 P, N, C, Q; out float shade;
void main() {
  vec3 p = pos * BOX.w + BOX.xyz; float w = max(bend, 0.);
  P = mix((A * vec4(p, 1.)).xyz, (B * vec4(p, 1.)).xyz, w); N = mix(mat3(A) * normal, mat3(B) * normal, w);
  C = paint.rgb; shade = paint.a; Q = p; gl_Position = VIEW * vec4(P, 1.);
}`;
export const DEPTH = `${HEAD}
void main() {}`;

// How much sun reaches a point: sixteen depths around it, compared by hand because not every phone does it well
const SHADOW = `
float sunlit(sampler2D map, vec2 at, float deep) {
  vec2 q = at * vec2(textureSize(map, 0)) - .5, f = fract(q); ivec2 o = ivec2(floor(q)) - 1; vec4 across = vec4(1. - f.x, 1., 1., f.x), down = vec4(1. - f.y, 1., 1., f.y); float s = 0.;
  for (int y = 0; y < 4; y++) s += down[y] * dot(across, step(vec4(deep), vec4(texelFetch(map, o + ivec2(0, y), 0).r, texelFetch(map, o + ivec2(1, y), 0).r, texelFetch(map, o + ivec2(2, y), 0).r, texelFetch(map, o + ivec2(3, y), 0).r)));
  return s / 9.;
}`;
export const SOLID = `${HEAD}
in vec3 P, N, C, Q; in float shade; out vec4 color;
uniform mat4 NEAR_LIGHT, FAR_LIGHT; uniform sampler2D NEAR_MAP, FAR_MAP, CAUSTIC, SAND, PRINT, PRINTS, MARK;
uniform int KIND; uniform vec3 TINT; uniform float GLOSS, WET, CLIP, GLOW, EVENT; uniform vec4 EXTRA, MORE, AREA;
${WORLD}${START}${SHADOW}
float lit(vec3 p, vec3 n) {
  p += n * .012; vec4 q = NEAR_LIGHT * vec4(p, 1.); q.xyz = q.xyz * .5 + .5; vec2 e = abs(q.xy - .5);
  if (max(e.x, e.y) < .49) return sunlit(NEAR_MAP, q.xy, q.z - .0006);
  q = FAR_LIGHT * vec4(p, 1.); q.xyz = q.xyz * .5 + .5; e = abs(q.xy - .5); return max(e.x, e.y) > .495 ? 1. : sunlit(FAR_MAP, q.xy, q.z - .0012);
}
float gloss(vec3 n, vec3 h, float rough) { float a = rough * rough, d = max(dot(n, h), 0.), q = d * d * (a * a - 1.) + 1.; return a * a / (3.1416 * q * q); }
vec3 raised(vec3 n, float h) { vec3 x = dFdx(P), y = dFdy(P), a = cross(y, n), b = cross(n, x); float d = dot(x, a); return normalize(abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b)); } // a surface that is h metres higher here
float strip(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0., 1.); return length(p - a - d * t) - mix(ra, rb, t); }
float inside(float d) { float w = fwidth(d) * .75 + .00001; return smoothstep(w, -w, d); }
void main() {
  if (CLIP > -90. && P.y < CLIP) discard;
  vec3 v = normalize(EYE - P), n = normalize(N); if (dot(n, v) < 0. && KIND != 3 && KIND != 5) n = -n;
  vec3 base = pow(C, vec3(2.2)) * TINT; float rough = GLOSS, wrap = 0., over = shade, wet = WET, alpha = 1.; vec3 glow = vec3(0.);
  float far = distance(EYE, P), sea = P.y < .35 ? swell(P.xz).x : -9., under = sea - P.y;
  if (KIND == 1) { // skin
    wrap = .32; base *= vec3(.90, 1., .97); float close = smoothstep(3.2, 1.1, far) * smoothstep(.3, .9, far);
    { vec2 g = vec2(Q.x + Q.z * .7, Q.y) * 2.6; float pores = texture(GRAIN, g * 2.).a * .5 + textureLod(GRAIN, g * 3., 1.5).r; n = raised(n, pores * .0004 * close); base *= mix(vec3(1.), vec3(1.05, .955, .94) + .07 * (texture(GRAIN, g).g - .45), close); }
    if (EXTRA.x > .5) { vec3 c = vec3(abs(Q.x) - .074, Q.y + .034, Q.z - .118), t = vec3(Q.x, Q.y + .026, Q.z - .182); base *= mix(vec3(1.), vec3(1.07, .77, .70), .4 * exp(-dot(c, c) / .0011) + .35 * exp(-dot(t, t) / .00042) + .4 * smoothstep(.150, .168, abs(Q.x)) * smoothstep(.05, -.0, abs(Q.y))); } // cheeks, nose and ears take the sun
    if (EXTRA.y > .5) { // his beard: only a crescent along the chin, as in the photo with the laurel
      vec3 q = vec3(abs(Q.x), Q.yz), a = vec3(.084, -.112, .082), b = vec3(.058, -.143, .106), c = vec3(.026, -.160, .118); vec2 g = vec2(Q.x + Q.z * .6, Q.y * .42) * 1.7; float hair = texture(GRAIN, g).a, fine = smoothstep(2.4, .5, fwidth(g.x) * 1024.);
      float d = min(strip(q, a, b, .001, .0105), min(strip(q, b, c, .0105, .0165), strip(q, c, vec3(0., -.163, .121), .0165, .0190)));
      float on = smoothstep(.0050, -.0050, d + (hair - .5) * .010 * fine); base = mix(base, vec3(.030, .018, .013) * mix(1., .5 + hair, fine), on * mix(.96, .84 + .16 * hair, fine)); rough = mix(rough, .82, on); n = raised(n, hair * .0009 * on * fine);
    }
  }
  if (KIND == 3) { // eyes: EXTRA.xyz is where they look
    vec3 d = normalize(Q); float a = acos(clamp(dot(d, EXTRA.xyz), -1., 1.)), iris = smoothstep(.56, .52, a), pupil = smoothstep(.25, .2, a), rim = smoothstep(.36, .56, a);
    base = mix(vec3(.80, .77, .74), mix(vec3(.17, .066, .022) * (1. + .9 * smoothstep(.2, .5, a) * smoothstep(-.6, .5, -d.y)), vec3(.018, .009, .006), rim), iris); base = mix(base, vec3(.003), pupil);
    over *= mix(.45, 1., smoothstep(.75, -.05, d.y)); rough = .12; wrap = .5;
    vec3 side = normalize(cross(vec3(0, 1, 0), v)); glow = vec3(1.) * smoothstep(.985, .992, dot(n, normalize(v + side * -.34 + vec3(0, .42, 0)))) * .9;
  }
  if (KIND == 4) { // the mouth: EXTRA is open, wide, smile, teeth; MORE.x a crooked corner
    float x = C.x * 2. - 1., y = 1. - 2. * C.y, w = EXTRA.y, e = clamp(1. - (x * x) / (w * w), 0., 1.), line = (EXTRA.z * (x * x / (w * w) - .45) + MORE.x * x / w) * .42, open = EXTRA.x * sqrt(e), up = y - line;
    float px = fwidth(y) * 1.2 + .001, lip = (.1 + .055 * EXTRA.x) * pow(e, .6), top = open * .55 + lip * (.82 - .3 * exp(-x * x * 60.)), low = open + lip * 1.15;
    float all = smoothstep(px, -px, up - top) * smoothstep(px, -px, -up - low) * smoothstep(0., .03, e), hole = smoothstep(px, -px, up - open * .55) * smoothstep(px, -px, -up - open) * step(.02, open);
    alpha = max(all, hole); if (alpha < .01) discard;
    vec3 lips = TINT * vec3(.66, .27, .24) * (up > 0. ? .8 : 1.05); float seam = smoothstep(.028 + px, .0, abs(up)) * (1. - step(.05, open)); lips *= 1. - .72 * seam;
    vec3 throat = mix(vec3(.05, .006, .006), vec3(.42, .07, .06), smoothstep(-open * .25, -open * .9, up) * .9); float bite = smoothstep(-px, px, up - open * mix(.5, -.12, EXTRA.w)) * step(.01, EXTRA.w); throat = mix(throat, vec3(.82, .79, .73), bite);
    base = mix(lips, throat, hole); n = normalize(n + v * 1.2); rough = mix(.36, .62, hole); wrap = .3; over = 1.;
  }
  if (KIND == 5) { // the ground
    vec2 g = P.xz; float land = smoothstep(-15.5, -19., g.y + 1.6 * sin(g.x * .35)); vec3 grit = pow(mix(texture(SAND, g * .34).rgb, texture(SAND, g.yx * vec2(.13, -.13) + .37).rgb, .42), vec3(2.2)); float big = texture(GRAIN, g * .021).r;
    base = mix(vec3(dot(grit, vec3(.35, .5, .15))), grit, .74) * vec3(1.13, 1.12, 1.08) * mix(.9, 1.1, big);
    float t = dot(grit, vec3(.4)), m = texture(GRAIN, g * .5).g; n = normalize(n + vec3((texture(SAND, g * .34 + vec2(.006, 0.)).g - texture(SAND, g * .34).g) * 1.4, 0., (texture(SAND, g * .34 + vec2(0., .006)).g - texture(SAND, g * .34).g) * 1.4) * smoothstep(30., 6., far));
    vec4 q = texture(PRINTS, (g - vec2(-7., -15.)) / vec2(14., 18.)); if (g.x > -7. && g.x < 7. && g.y > -15. && g.y < 3.) { float on = step(q.g * 32., EVENT) * q.a; n = normalize(n + vec3(q.r - .5, 0., q.b - .5) * 2.2 * on); base *= 1. - .3 * on; }
    float green = texture(GRAIN, g * .043 + .2).g + .35 * texture(GRAIN, g * .31).r; base = mix(base, vec3(.20, .23, .10) * (.55 + m), land * smoothstep(.52, .74, green) * .85);
    float damp = smoothstep(.34, .06, P.y) * step(-6., g.y); wet = max(wet, damp * .9); base *= mix(1., .5, damp); rough = mix(.95, .3, damp); if (damp > .5) n = normalize(mix(n, vec3(0, 1, 0), .6));
    if (under > 0.) { float r = sin(g.y * 9. + 2.4 * sin(g.x * .8) + 3. * big * 6.) * .5 + .5; base *= mix(.82, 1.06, r); n = normalize(n + vec3(0., 0., cos(g.y * 9. + 2.4 * sin(g.x * .8) + 18. * big) * .16)); }
  }
  if (KIND == 6) { // cloth: folds, and a knit that shows only from close by
    float k = clamp(abs(Q.z) * 1.7 / (abs(Q.x) + abs(Q.z) * 1.7 + .001) * 1.5 - .25, 0., 1.), px = fwidth(Q.x) + fwidth(Q.y) + fwidth(Q.z); vec2 a = Q.xy, b = vec2(Q.z + .41, Q.y);
    float fold = mix(textureLod(GRAIN, b * vec2(1.5, .8), 4.6).r, textureLod(GRAIN, a * vec2(1.5, .8), 4.6).r, k); n = raised(n, fold * .034);
    vec3 side_ = abs(cross(dFdx(Q), dFdy(Q))); vec2 g = (side_.y > max(side_.x, side_.z) ? Q.xz : side_.x > side_.z ? b : a) * 230.; g.x += .5 * mod(floor(g.y), 2.); vec2 q = fract(g) - .5; float hole = smoothstep(.34, .20, length(q * vec2(1., 1.1))) * smoothstep(.75, .25, px * 115.);
    if (EXTRA.x > .5) {
      float trim = 0.; base = TINT; vec3 dark = vec3(.020, .020, .024);
      if (EXTRA.x < 1.5) {
        float r = length(vec2(Q.x / .079, (Q.z - .003) / .076)), Y = .452 - Q.z * .24 + Q.x * Q.x * 1.2, collar = length(vec2((r - 1.) * .078, Q.y - Y)) - .0135, side = max(max(abs(Q.z + .004) - .034, .1 - abs(Q.x)), Q.y - .3);
        trim = max(inside(collar), inside(side)); if (r < .95 && Q.y > .36) { trim = 1.; over *= .5; }
        vec2 p = Q.xy - vec2(.078, .29); p = vec2(p.x * .9945 - p.y * .1045, p.x * .1045 + p.y * .9945); float pocket = max(abs(p.x) - .0335, abs(p.y) - .038);
        if (Q.z > 0.) { float seam = inside(abs(pocket + .0032) - .0005) * step(.36, fract((abs(p.x) > .029 ? p.y : p.x) * 210.)); base *= 1. - .42 * seam - .45 * exp(-abs(pocket) / .0011); trim = max(trim, inside(max(abs(p.x) - .0345, abs(p.y - .0355) - .0058))); vec4 t = texture(PRINT, clamp((p + vec2(0., .0055)) / .052 + .5, 0., 1.)); base = mix(base, pow(t.rgb, vec3(2.2)), t.a * step(pocket, 0.)); hole *= 1. - t.a * step(pocket, 0.); }
      } else trim = inside(-Q.y * -1. + .1505);
      base = mix(base, dark, trim); hole *= 1. - trim; n = raised(n, trim * .0012);
    }
    base *= 1. - .3 * hole;
  }
  if (KIND == 7) { vec4 t = texture(PRINT, C.xy); base = pow(t.rgb, vec3(2.2)) * TINT; alpha = t.a; if (alpha < .02) discard; }
  if (KIND == 8) { vec3 t = pow(texture(PRINT, C.xy).rgb, vec3(2.2)); glow = t * GLOW + vec3(.004, .007, .01); base = vec3(.01); rough = .1; }
  if (KIND == 9) { base = vec3(.02); alpha = .16; rough = .05; } // glasses
  if (KIND == 10) { glow = TINT * GLOW; base = vec3(0.); } // cards and lamps shine by themselves

  float ndl = dot(n, SUN), s = ndl > -wrap ? lit(P, n) : 0.; if (KIND == 1) s = mix(s, 1., .6 * step(.5, EXTRA.x)); vec3 sun = vec3(3.1, 2.72, 2.2);
  vec3 up = vec3(.50, .64, .84) * 1.15, low = mix(vec3(.66, .53, .37), vec3(.10, .32, .36), smoothstep(-2., 3., P.z)) * .95;
  if (under > 0.) { // light under water: weaker, bluer, dancing
    vec2 c = (P.xz + SUN.xz / SUN.y * under * .75) * .19; float soft = .4 + under * .3; vec2 c2 = vec2(c.x * .8 - c.y * .6, c.x * .6 + c.y * .8) * .71 + .37; vec3 dance = vec3(textureLod(CAUSTIC, c + .0025, soft).r, textureLod(CAUSTIC, c, soft).r, textureLod(CAUSTIC, c - .0025, soft).r) * .55 + vec3(textureLod(CAUSTIC, c2 + .002, soft).r, textureLod(CAUSTIC, c2, soft).r, textureLod(CAUSTIC, c2 - .002, soft).r) * .55;
    float foam = texture(MARK, (P.xz + SUN.xz / SUN.y * under - AREA.xy) / AREA.zw).g; sun *= exp(-under * vec3(.30, .055, .04)) * mix(vec3(1.), dance * 1.45, smoothstep(0., .35, under)) * (1. - .6 * min(foam, 1.)) * .95; up = mix(up, vec3(.24, .74, .80), .75) * exp(-under * vec3(.3, .07, .05)); low = vec3(.24, .56, .54) * .9; wet = max(wet, .3);
  }
  float d = clamp((ndl + wrap) / (1. + wrap), 0., 1.); vec3 light = sun * d * s;
  if (KIND == 1 || KIND == 4) light += sun * s * vec3(.17, .045, .02) * smoothstep(-.3, .12, ndl) * smoothstep(.55, .1, ndl); // light that comes out again through the skin
  float ground = n.y * .5 + .5; over = mix(over, 1., .06); light += mix(low, up, ground) * over + vec3(.10, .07, .04) * over * (1. - s) * step(0., -under);
  light += vec3(.62, .58, .52) * max(dot(n, normalize(v + vec3(0., .55, 0.))), 0.) * over * step(0., -under); // a little light from beside the camera
  vec3 h = normalize(v + SUN); float view = pow(1. - max(dot(n, v), 0.), 5.); rough = mix(rough, .16, wet); vec3 c = base * light;
  float shine = (KIND == 2 ? .055 : .04) + .0; c += sun * s * max(ndl, 0.) * gloss(n, h, max(rough, .07)) * (shine + (1. - shine) * pow(1. - max(dot(h, v), 0.), 5.)) * (.25 + .75 * (1. - rough)) * over;
  if (rough < .7) { vec3 r = reflect(-v, n); vec3 e = under > 0. ? deep(r) : (r.y > -.08 ? heaven(vec3(r.x, max(r.y, .02), r.z)) : low); c += e * (shine + (1. - shine) * view) * (1. - rough) * (1. - rough) * over * (KIND == 5 ? .55 : 1.); }
  c += base * up * view * (KIND == 6 ? 1.2 : .35) * over; // edges against the sky
  c += glow;

  float b = board(P.xz); if (b > 0.) { // on the drawing board: same people, studio light, a grid
    vec3 k = normalize(vec3(.35, .8, .5)); vec3 flat_ = base * (vec3(.22, .3, .42) * over + vec3(1.75, 1.7, 1.6) * clamp(dot(n, k) * .6 + .4, 0., 1.)) + vec3(.1, .5, .8) * pow(1. - max(dot(n, v), 0.), 2.6) * .9 + glow;
    if (KIND == 5) { vec2 g = abs(fract(P.xz + .5) - .5) / max(fwidth(P.xz), .0001); float line = 1. - min(min(g.x, g.y), 1.); flat_ = vec3(.004, .018, .04) + vec3(.02, .16, .26) * line * .5 * exp(-far * .03); }
    c = mix(c, flat_, b);
  }
  c += vec3(.12, .75, 1.) * edge(P.xz) * 1.5;

  vec3 ray = -v, from = start(ray); float eyeSea = from.y < .6 ? swell(from.xz).x : -9.;
  if (CLIP < -90. && from.y < eyeSea) c = murk(c, under > -.02 ? distance(from, P) : max(far - 11., 0.) * 1.6, ray);
  else if (under < 0.) c = mix(c, mix(vec3(1.0, 1.18, 1.3), studio(ray), VIRTUAL.w), (1. - exp(-max(far - 26., 0.) * .0042)) * (1. - .3 * VIRTUAL.w)); // haze
  color = vec4(min(c, vec3(30.)) * alpha, KIND == 4 || KIND == 9 || KIND == 7 ? alpha : far);
}`;

export const SKY = `${HEAD}
in vec2 uv; out vec4 color; uniform vec3 RX, RY, RZ; uniform float MIRROR;
${WORLD}${START}
void main() { vec2 p = uv * 2. - 1.; vec3 d = normalize(RX * p.x + RY * p.y + RZ); vec3 from = start(d); bool under = MIRROR < .5 && from.y < .6 && from.y < swell(from.xz).x; color = vec4(under ? deep(d) : air(d), 900.); }`;

// ---------- The sea ----------
export const SEA_V = `${HEAD}
uniform mat4 VIEW; uniform vec2 CENTRE; layout(location = 0) in vec3 at; out vec3 P; out float thick;
uniform sampler2D MARK; uniform vec4 AREA;
${WORLD}
void main() { vec2 p = CENTRE + at.xy; vec3 s = swell(p); float near = smoothstep(60., 20., length(at.xy)); vec2 q = (p - AREA.xy) / AREA.zw; float ring = all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.))) ? textureLod(MARK, q, 0.).r : 0.; float y = s.x * near + ring; y *= 1. - .96 * board(p); P = vec3(p.x, y, p.y); thick = y; gl_Position = VIEW * vec4(P, 1.); }`;
export const SEA = `${HEAD}
in vec3 P; in float thick; out vec4 color;
uniform sampler2D RIPPLE, MIRRORED, BEHIND, MARK, CAUSTIC; uniform vec2 SCREEN; uniform vec4 AREA, BOAT[3]; uniform float FAR_SIDE;
uniform mat4 NEAR_LIGHT; uniform sampler2D NEAR_MAP;
${WORLD}${START}${SHADOW}
void main() {
  vec3 ray = normalize(P - EYE); float far = distance(P, EYE); vec2 uv = gl_FragCoord.xy / SCREEN; vec3 from = start(ray); bool below = from.y < swell(from.xz).x && from.y < .6;
  vec3 s = swell(P.xz); vec2 slope = s.yz; float b = board(P.xz);
  // Ripples at three sizes; far away they become roughness
  vec3 r1 = texture(RIPPLE, P.xz * .19).xyz, r2 = texture(RIPPLE, vec2(P.x * .8 - P.z * .6, P.x * .6 + P.z * .8) * .47 + .3).xyz, r3 = texture(RIPPLE, vec2(P.x * .6 + P.z * .8, P.z * .6 - P.x * .8) * 1.3).xyz; float calm = smoothstep(-.3, 3., P.z);
  slope += 1.3 * (r1.xy + r2.xy * .85 + r3.xy * .55 * smoothstep(14., 4., far)) * mix(.5, 1., calm) * (1. - .85 * b);
  vec2 q = (P.xz - AREA.xy) / AREA.zw; float foam = 0.; vec2 inside = step(vec2(0.), q) * step(q, vec2(1.));
  if (inside.x * inside.y > 0.) { vec2 e = vec2(.004, .002); vec4 m = texture(MARK, q); slope += vec2(texture(MARK, q + vec2(e.x, 0.)).r - texture(MARK, q - vec2(e.x, 0.)).r, texture(MARK, q + vec2(0., e.y)).r - texture(MARK, q - vec2(0., e.y)).r) / (2. * e * AREA.zw); foam = m.g; }
  slope = clamp(slope, -1.4, 1.4); vec3 n = normalize(vec3(-slope.x, 1., -slope.y));

  if (below) { // the ceiling, from inside
    vec3 m = -n; float c = dot(-ray, m); vec3 t = refract(ray, m, 1.333), away = reflect(ray, m); vec2 bent = uv + slope * vec2(1., 1.) * .05 / max(far * .35, .35);
    vec4 seen = texture(BEHIND, clamp(bent, .002, .998)); vec3 out_ = dot(t, t) > 0. ? air(normalize(t)) * 1.05 : vec3(0.); if (seen.a > far + .02 && seen.a < 300.) out_ = seen.rgb;
    float open = dot(t, t) > 0. ? 1. - pow(1. - clamp(dot(t, vec3(0, 1, 0)), 0., 1.), 4.) : 0.; vec3 mirror = deep(away) * 1.12 + vec3(.02, .1, .1) * texture(CAUSTIC, P.xz * .19).r * .6;
    vec3 col = mix(mirror, out_, open); float white = smoothstep(.25, .9, foam * (.55 + texture(GRAIN, P.xz * .42 + T * .01).b)); col = mix(col, vec3(.34, .62, .66), white * .8); col += vec3(.12, .75, 1.) * edge(P.xz) * 1.2;
    color = vec4(murk(col, distance(from, P), ray), far); return;
  }
  float facing = max(dot(n, -ray), .02), fres = .02 + .98 * pow(1. - facing, 5.); fres = min(fres, .82);
  // Reflection: people and boats from the mirrored picture, the rest from the sky
  vec3 away = reflect(ray, n); away.y = abs(away.y) + .004; vec2 shake = slope * vec2(.55, .9) / max(far * .22, 1.); vec4 m = texture(MIRRORED, clamp(uv + shake * vec2(.35, .22), .002, .998)); vec3 mirror = min(mix(air(normalize(away)), m.rgb, m.a < 800. ? 1. : .35), vec3(1.5));
  // What lies below, bent and coloured by the water in between
  vec2 bent = uv + slope * .085 / max(far * .3, .45) * vec2(SCREEN.y / SCREEN.x, 1.); vec4 back = texture(BEHIND, clamp(bent, .002, .998)); if (back.a < far) back = texture(BEHIND, uv); float path = max(back.a - far, 0.), down = path * max(-ray.y, .06);
  vec3 through = exp(-path * vec3(.66, .085, .06)), own = mix(mix(vec3(.10, .72, .76), vec3(.02, .42, .62), smoothstep(.6, 5., down)), vec3(.010, .20, .43), smoothstep(26., 85., P.z)); float shoal = smoothstep(.0, .34, down) * smoothstep(1.9, .7, down); own = mix(own, vec3(.17, 1.02, .84), shoal * .75); vec3 body = back.rgb * through + own * (1. - exp(-path * .23 - shoal * 1.25)) * .95; // the shallows shine, as they do on a postcard
  float sh = 1.; { vec4 l = NEAR_LIGHT * vec4(P + vec3(0, .03, 0), 1.); l.xyz = l.xyz * .5 + .5; if (all(lessThan(abs(l.xy - .5), vec2(.49)))) sh = sunlit(NEAR_MAP, l.xy, l.z - .001); }
  body += vec3(.02, .16, .13) * smoothstep(.02, .14, s.x) * pow(max(dot(ray, SUN), 0.), 2.) * 2.2;
  vec3 col = mix(body, mirror, fres);
  // The sun, broken into sparks
  vec3 h = normalize(SUN - ray); float rough = mix(.055, .2, smoothstep(4., 70., far)), a2 = rough * rough * rough * rough, nh = max(dot(n, h), 0.), dn = nh * nh * (a2 - 1.) + 1.; col += vec3(3.4, 2.9, 2.2) * min(a2 / (3.1416 * dn * dn), 34.) * (.02 + .98 * pow(1. - max(dot(h, -ray), 0.), 5.)) * .62 * sh * (1. - b);
  // Foam: where the water is thin, on the breakers, where somebody has just been, along the hulls
  float thin = smoothstep(.17, .0, down) * smoothstep(5., 1., P.z), broken = crest(P.xz) * .95, hull = 0.;
  for (int i = 0; i < 3; i++) { vec2 d = P.xz - BOAT[i].xy, l = vec2(d.x * BOAT[i].z + d.y * BOAT[i].w, -d.x * BOAT[i].w + d.y * BOAT[i].z); float x = l.x / 1.93, half_ = .43 * pow(max(1. - pow(abs(x), 2.5), 0.), .72); hull += smoothstep(.1, .0, abs(abs(l.y) - half_ - .015)) * step(abs(x), 1.); }
  vec2 drift = P.xz * .42 + vec2(T * .012, -T * .02); float cells = texture(GRAIN, drift).b, fine = texture(GRAIN, P.xz * 1.7 - T * .015).b, patchy = texture(GRAIN, P.xz * .09).r;
  float amount = clamp(foam * 1.15 + thin * 1.1 + broken + hull * .42 * smoothstep(.35, .6, fine), 0., 1.6), white = smoothstep(1. - amount, 1.32 - amount * .55, cells * .62 + fine * .33 + patchy * .3); white = max(white, smoothstep(.95, 1.5, amount));
  col = mix(col, (vec3(.74, .84, .92) + vec3(1.9, 1.74, 1.5) * max(dot(n, SUN), 0.) * mix(.35, 1., sh)) * .72 * (.8 + .3 * fine), white * .93 * (1. - b));
  col = mix(col, vec3(.86, 1.12, 1.3), (1. - exp(-max(far - 60., 0.) * .0021)) * (1. - VIRTUAL.w));
  if (b > 0.) { vec2 w = max(fwidth(P.xz), .0002), g1 = abs(fract(P.xz + .5) - .5) / w, g5 = abs(fract(P.xz / 5. + .5) - .5) / (w / 5.); float line = (1. - min(min(g1.x, g1.y), 1.)) * .34 + (1. - min(min(g5.x, g5.y) * .6, 1.)) * .8; vec3 grid = vec3(.006, .026, .055) + vec3(.03, .33, .52) * line * exp(-far * .022) + m.rgb * step(m.a, 800.) * .34 * exp(-thick) + back.rgb * through * .2 + foam * vec3(.03, .2, .3); col = mix(col, grid, b); }
  col += vec3(.12, .75, 1.) * edge(P.xz) * 2.2;
  color = vec4(min(col, vec3(30.)), far);
}`;

// ---------- Drops and bubbles: every one a tiny lens ----------
export const DROPS_V = `${HEAD}
uniform mat4 VIEW; uniform vec3 RIGHT, TOP; uniform float EVENT, PIXEL;
layout(location = 0) in vec4 from; layout(location = 1) in vec4 speed; layout(location = 2) in vec4 kind; // place and birth; speed and life; size, type, seed
out vec2 at; out float fade; flat out float type; out vec3 P;
${WORLD}
void main() {
  float age = EVENT - from.w, life = speed.w; vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; at = corner; type = kind.y; fade = 0.; gl_Position = vec4(2., 2., 2., 1.); P = vec3(0.); if (age < 0. || age > life) return;
  float size = kind.x, u = age / life; vec3 p = from.xyz, v = speed.xyz;
  if (type < .5) { p += v * age - vec3(0., 4.9, 0.) * age * age; v.y -= 9.8 * age; fade = smoothstep(0., .02, age); if (p.y < swell(p.xz).x - .05) return; }
  else if (type < 1.5) { p += vec3(v.x * (1. - exp(-age * 3.)) / 3., v.y * age, v.z * (1. - exp(-age * 3.)) / 3.) + vec3(sin(age * 9. + kind.z * 6.) * .02, 0., cos(age * 8. + kind.z * 9.) * .02); fade = smoothstep(0., .08, age) * smoothstep(1., .75, u); size *= 1. + age * .25; if (p.y > swell(p.xz).x - .02) return; v = vec3(0.); }
  else { p += v * age * exp(-age * 1.2) - vec3(0., .55, 0.) * age * age; size *= 1. + u * 2.6; fade = smoothstep(0., .12, u) * (1. - u) * (1. - u); v = vec3(0.); }
  vec3 seen = vec3(dot(v, RIGHT), dot(v, TOP), 0.); float fast = length(seen.xy); vec2 along = fast > .05 ? seen.xy / fast : vec2(0., 1.), side = vec2(-along.y, along.x); float stretch = type < .5 ? 1. + min(fast * .16, 1.3) : 1.;
  vec4 c = VIEW * vec4(p, 1.); size = max(size, type < 1.5 ? c.w * PIXEL * .55 : 0.); vec2 o = (side * corner.x + along * corner.y * stretch) * size; P = p + RIGHT * o.x + TOP * o.y; gl_Position = VIEW * vec4(P, 1.);
}`;
export const DROPS = `${HEAD}
in vec2 at; in float fade; flat in float type; in vec3 P; out vec4 color; uniform vec3 RIGHT, TOP; uniform float UNDER;
${WORLD}
void main() {
  float d = dot(at, at); if (d > 1. || fade <= 0.) discard; vec3 ray = normalize(P - EYE);
  if (type > 1.5) { float a = exp(-d * 2.6) * (1. - d) * fade * (.35 + .65 * texture(GRAIN, at * .13 + P.xy * .2).r); color = vec4(vec3(1.25, 1.24, 1.2) * a * .42, a * .42); return; }
  vec3 n = normalize(RIGHT * at.x + TOP * at.y - ray * sqrt(1. - d)); float rim = pow(1. - sqrt(1. - d), 1.6), spark = pow(max(dot(n, normalize(SUN - ray)), 0.), 90.);
  if (type > .5) { vec3 c = mix(vec3(.25, .62, .68), vec3(.85, 1., 1.), smoothstep(-.4, .9, n.y)) * (.25 + rim * 1.5) + spark * 2.; float a = clamp(.12 + rim * .85 + spark, 0., 1.) * fade; float far = distance(EYE, P); c = murk(c, far, ray); color = vec4(c * a, a) * exp(-far * .05); return; }
  vec3 bend = refract(ray, n, .75); vec3 c = mix(heaven(vec3(bend.x, abs(bend.y), bend.z)), heaven(vec3(reflect(ray, n).x, abs(reflect(ray, n).y), reflect(ray, n).z)), .15 + .6 * rim) * .55 + vec3(1.05, 1.1, 1.12) * mix(.35, 1., smoothstep(-.7, .8, n.y)) + spark * vec3(6., 5.4, 4.6);
  float a = fade * smoothstep(1., .75, d) * .86; color = vec4(c * a, a);
}`;

// ---------- Lines drawn by the referees ----------
export const INK_V = `${HEAD}
uniform mat4 VIEW; uniform vec4 CORNER[4]; out vec2 at; out vec3 P; void main() { vec4 c = CORNER[gl_VertexID]; at = vec2(gl_VertexID & 1, gl_VertexID >> 1); P = c.xyz; gl_Position = VIEW * vec4(P, 1.); }`;
export const INK = `${HEAD}
in vec2 at; in vec3 P; out vec4 color; uniform vec4 PEN; uniform vec3 STYLE; // colour and strength; kind, drawn so far, length in metres
void main() {
  float a = PEN.a; vec3 c = PEN.rgb; vec2 px = fwidth(at);
  if (STYLE.x < .5) { float e = abs(at.y - .5) * 2.; a *= smoothstep(1., .72, e) * .95 + .0; c *= 1. + .8 * smoothstep(.5, 0., e); a *= step(at.x, STYLE.y); c += smoothstep(.02, 0., STYLE.y - at.x) * 2. * step(STYLE.y, .999); } // a line
  else if (STYLE.x < 1.5) { a *= (.10 + .26 * pow(1. - at.y, 2.) + .5 * smoothstep(px.y * 2.5, 0., at.y) + .16 * smoothstep(.035, .0, abs(fract(P.y * 5.) - .5) - .47)) * step(at.x, STYLE.y) * smoothstep(1., .55, at.y); } // a wall of light
  else if (STYLE.x < 2.5) { float dash = step(.5, fract(at.x * STYLE.z * 2.2)); float e = abs(at.y - .5) * 2.; a *= dash * smoothstep(1., .6, e) * step(at.x, STYLE.y); } // dashes
  else { float d = length(at - .5) * 2.; a *= smoothstep(1., .9, d) * (smoothstep(.62, .72, d) + .35); } // a ring
  if (a < .004) discard; color = vec4(c * a, a);
}`;

// ---------- The lens ----------
const BLUR = 'float blurred(float d) { return clamp((abs(d - FOCUS.x) - FOCUS.y) / (FOCUS.y * 2.2 + .4), 0., 1.); }';
// What is out of focus, on its own: so it can melt without drinking the colours of who is in focus
export const HAZE = `${HEAD}
in vec2 uv; out vec4 color; uniform sampler2D SCENE; uniform vec4 FOCUS;
${BLUR}
void main() {
  vec4 sum = vec4(0.); ivec2 at = ivec2(gl_FragCoord.xy) * 2, last = textureSize(SCENE, 0) - 1;
  for (int i = 0; i < 4; i++) { vec4 c = texelFetch(SCENE, min(at + ivec2(i & 1, i >> 1), last), 0); float w = smoothstep(.1, .5, blurred(c.a)) / (1. + .25 * max(c.r, max(c.g, c.b))); sum += vec4(min(c.rgb, vec3(6.)) * w, w); }
  color = sum * .25;
}`;
export const LENS = `${HEAD}
in vec2 uv; out vec4 color;
uniform sampler2D SCENE, HAZE; uniform vec2 SCREEN; uniform vec3 RX, RY, RZ; uniform vec4 FOCUS, FACE; uniform vec3 GRADE; uniform float WETNESS, FLASH; // distance, depth, amount; hidden face: x, y, size, blocks
${WORLD}${START}
${BLUR}
vec3 melt(vec2 p, float r) { // r is a part of the width of the picture
  float lod = max(log2(r * SCREEN.x * .5 * .36), 0.); vec4 s = vec4(0.);
  for (int i = 0; i < 26; i++) { float a = float(i) * 2.39996; s += textureLod(HAZE, p + vec2(cos(a), sin(a) * SCREEN.x / SCREEN.y) * sqrt((float(i) + .5) / 26.) * r, lod); }
  return s.a > .0001 ? s.rgb / s.a : textureLod(SCENE, p, 3.).rgb;
}
vec4 soft(vec2 p, float lod) { vec2 e = exp2(lod) * .5 / SCREEN; return .25 * (textureLod(SCENE, p + e * vec2(1, 1), lod) + textureLod(SCENE, p + e * vec2(-1, 1), lod) + textureLod(SCENE, p + e * vec2(1, -1), lod) + textureLod(SCENE, p - e, lod)); }
vec3 film(vec3 c) { // keeps colours clean and rounds off the brightest light
  c *= GRADE.x; float low = min(c.r, min(c.g, c.b)), off = low < .08 ? low - 6.25 * low * low : .04; c -= off * .22; float peak = max(c.r, max(c.g, c.b)); if (peak < .7) return max(c, 0.);
  float top = 1. - .09 / (peak + .3 - .7); c *= top / peak; float g = 1. - 1. / (.2 * (peak - top) + 1.); return mix(c, vec3(top), g);
}
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 p = uv, c = uv * 2. - 1.; vec3 ray = normalize(RX * c.x + RY * c.y + RZ), g = start(ray); float line = 9.;
  if (g.y < .5) line = (g.y - swell(g.xz).x) / max(LENS.w, .01) / max(length(RY), .2); // how far this point of the glass is above the water
  float edge_ = exp(-line * line * 2600.); if (line < 0.) p += vec2(sin(uv.y * 24. + T * 1.7), cos(uv.x * 21. + T * 1.4)) * .0011; p.y -= edge_ * .016 * sign(line);
  if (WETNESS > 0. && line > 0.) for (int k = 0; k < 2; k++) { float n = k == 0 ? 7. : 15.; vec2 q = vec2(uv.x * SCREEN.x / SCREEN.y, uv.y + T * (k == 0 ? .012 : .004)) * n, i = floor(q), f = fract(q) - .5; float r = h1(i + float(k) * 9.); vec2 o = (vec2(h1(i + 1.3), h1(i + 2.7)) - .5) * .5; float d = length((f - o) * vec2(1., .82)), s = .06 + .2 * fract(r * 7.); if (r > 1. - .34 * WETNESS && d < s) p += (f - o) / n * (1. - d * d / (s * s)) * -1.5; }
  vec4 near = textureLod(SCENE, p, 0.); vec3 col = near.rgb;
  if (FOCUS.z > 0.) { // on an outline, only the part that whoever is in front leaves uncovered is blurred
    float far = near.a, low = far, high = far; vec3 beyond = near.rgb;
    for (int i = 0; i < 4; i++) { vec4 t = textureLod(SCENE, p + (i < 2 ? vec2(float(i) * 2. - 1., 0.) : vec2(0., float(i) * 2. - 5.)) * 1.25 / SCREEN, 0.); if (t.a > high) { high = t.a; beyond = t.rgb; } low = min(low, t.a); }
    float own = blurred(far) * FOCUS.z, back = blurred(high) * FOCUS.z;
    if (blurred(low) < .2 && back > .1 && high > low + .3) col = max(near.rgb + (1. - clamp((high - far) / (high - low), 0., 1.)) * (melt(p, back * .017) - beyond) * smoothstep(0., .25, back), 0.);
    else if (own > .01) col = mix(col, melt(p, own * .017), smoothstep(0., .25, own));
  }
  if (FACE.z > 0.) { vec2 d = (uv - FACE.xy) * vec2(SCREEN.x / SCREEN.y, 1.); float n = FACE.z * 2. / FACE.w; vec2 q = (floor(d / n) + .5) * n; if (length(q * vec2(1., .86)) < FACE.z * .98) col = soft(FACE.xy + q / vec2(SCREEN.x / SCREEN.y, 1.), max(log2(n * SCREEN.y) - .6, 0.)).rgb; }
  vec3 bloom = (max(soft(p, 3.).rgb - 1.1, 0.) * .4 + max(soft(p, 5.).rgb - .9, 0.) * .45 + max(soft(p, 6.5).rgb - .7, 0.) * .3); col += min(bloom, vec3(2.5)) * .2;
  if (line < 0.) { vec2 s = vec2(ray.x * 2.2 - ray.y * .7, T * .05); float beam = texture(GRAIN, vec2(atan(ray.x - SUN.x * .4, 1.2 - ray.y) * .55 + T * .004, .37 + T * .006)).r; col += vec3(.16, .42, .42) * smoothstep(.45, .8, beam) * smoothstep(-.5, .8, ray.y) * .5 * (1. - VIRTUAL.w); }
  col *= 1. - .55 * edge_ * step(0., line) ; col += vec3(.5, .7, .72) * exp(-pow(line * 52. + 1.1, 2.)) * .3;
  col = film(col); float l = dot(col, vec3(.3, .59, .11)); col = mix(vec3(l), col, GRADE.y); col = (col - .5) * GRADE.z + .5; col = pow(max(col, 0.), vec3(1. / 2.2)); col *= 1. - .2 * pow(length(c * vec2(.72, .66)), 3.2); col = mix(col, vec3(1.), FLASH); color = vec4(col + (h1(gl_FragCoord.xy + fract(T) * 61.) - .5) / 160., 1.);
}`;
