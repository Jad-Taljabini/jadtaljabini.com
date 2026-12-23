// A paper stage: pieces of card with their shadows, wax candles, flames and lights, drawn by the graphics card.
import { createPainter, createPace } from './gl.js';
import { clamp } from './kit.js';
import { PIECES, SCALE, SHEET } from './pieces.js';

const PLAIN = 2, GLOW = 3, FLAME = 4; // 0 is a piece of card, 1 its shadow
const FLOATS = 20;

const VERTEX = `#version 300 es
layout(location = 0) in vec4 turn;
layout(location = 1) in vec4 place;  // x, y, kind, strength
layout(location = 2) in vec4 cut;    // its rectangle on the sheet
layout(location = 3) in vec4 from;   // its corner, measured from the pin; two numbers that depend on the kind
layout(location = 4) in vec4 color;
uniform vec2 screen;
out vec2 at, spot;
flat out vec4 box, tint;
flat out vec4 how;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4, gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5);
  bool card = place.z < 1.5;
  float pad = card ? (place.z > .5 ? from.z + 6. : 1.) : 0.;
  vec2 px = corner * (cut.zw + 2. * pad) - pad;
  spot = mat2(turn.xy, turn.zw) * (from.xy + (card ? px / ${SCALE.toFixed(2)} : px)) + place.xy;
  gl_Position = vec4(spot / screen * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  at = card ? cut.xy + px : corner;
  box = cut; tint = color; how = vec4(place.zw, from.zw);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D cards;
uniform vec3 high, low;  // the light at the top and at the foot of the stage
uniform vec2 span;
uniform float time;
in vec2 at, spot;
flat in vec4 box, tint;
flat in vec4 how;
out vec4 color;
const vec2 SHEET = vec2(${SHEET[0]}., ${SHEET[1]}.);
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float shape(vec2 p) { return all(greaterThan(p, box.xy)) && all(lessThan(p, box.xy + box.zw)) ? textureLod(cards, p / SHEET, how.w).a : 0.; }
void main() {
  if (how.x < .5) {
    color = texture(cards, at / SHEET) * how.y;
    color.rgb *= tint.rgb * mix(high, low, smoothstep(span.x, span.y, spot.y));
  } else if (how.x < 1.5) {
    float sum = 0.;
    for (int i = 0; i < 14; i++) { float a = float(i) * 2.4, r = sqrt((float(i) + .5) / 14.) * how.z; sum += shape(at + vec2(cos(a), sin(a)) * r); }
    color = vec4(0., 0., 0., sum / 14. * how.y);
  } else if (how.x < 2.5) {
    color = vec4(tint.rgb, 1.) * how.y;
  } else if (how.x < 3.5) {
    float d = max(0., 1. - length(at * 2. - 1.));
    color = vec4(max(vec3(0.), tint.rgb * (d * d * (.55 + .45 * d)) * how.y + (grain(gl_FragCoord.xy) - .5) / 255.), 0.);
  } else {
    // A flame: a drop that leans and trembles
    float y = 1. - at.y, x = at.x * 2. - 1.;
    x += (sin(time * 7.3 + how.z * 9. + y * 3.) + sin(time * 12.1 + how.z * 5. - y * 5.) * .6) * .13 * y * y;
    float wide = .62 * sqrt(y) * pow(max(0., 1. - y), .78), d = 1. - abs(x) / max(wide, .001);
    float body = smoothstep(0., .55, d) * smoothstep(0., .05, y);
    vec3 c = mix(vec3(1., .36, .05), vec3(1., .87, .52), smoothstep(.08, .85, d - y * .12));
    c = mix(c, vec3(.16, .3, .85), (1. - smoothstep(.02, .2, y)) * .75);
    color = vec4(c * body, body * .7) * how.y;
  }
}`;

// Any rectangle: for whole pictures, and for the shaders of the single scenes
export const RECT = `#version 300 es
uniform vec4 rect; uniform vec2 screen;
out vec2 at, spot;
void main() {
  at = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4, gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5);
  spot = rect.xy + at * rect.zw;
  gl_Position = vec4(spot / screen * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;
const PICTURE = `#version 300 es
precision highp float;
uniform sampler2D picture; uniform vec4 cut; uniform vec3 light; uniform float shade, blur, strength, solid;
in vec2 at, spot; out vec4 color;
void main() {
  vec2 p = cut.xy + at * cut.zw;
  if (shade > 0.) { vec2 e = smoothstep(vec2(0.), vec2(.02), p) * smoothstep(vec2(0.), vec2(.02), 1. - p); color = vec4(0., 0., 0., textureLod(picture, p, blur).a * shade * e.x * e.y); return; }
  color = texture(picture, p) * strength; color.rgb *= light; color.a *= solid;
}`;
// A candle as tall as needed: the melted top as it is, the plain wax below for as long as it takes
const WAX = `#version 300 es
precision highp float;
uniform sampler2D picture; uniform vec4 rect; uniform vec2 body; uniform float warm, strength, fade;
in vec2 at, spot; out vec4 color;
void main() {
  float y = (spot.y - rect.y) / (rect.z * 2.857), v = y < .5 ? y : .5 + .45 * (1. - exp((.5 - y) * .9));
  color = texture(picture, vec2(at.x, v)) * strength;
  // Bright between the opening and the closing price, dim outside: that is what makes it a chart
  float inside = smoothstep(body.x - 9., body.x + 3., spot.y) * (1. - smoothstep(body.y - 3., body.y + 14., spot.y));
  color.rgb *= mix(.2, 1.12, max(inside, 1. - smoothstep(0., .19, y))) * smoothstep(1., fade, at.y);
  color.rgb += color.rgb * vec3(2.6, 1.5, .7) * warm * exp(-max(0., y - .13) * 6.);
}`;

// ---------- Pins and turns ----------

export const pin = (m, x, y, turn = 0, wide = 1, tall = wide) => {
  const c = Math.cos(turn), s = Math.sin(turn);
  return [(m[0] * c + m[2] * s) * wide, (m[1] * c + m[3] * s) * wide, (m[2] * c - m[0] * s) * tall, (m[3] * c - m[1] * s) * tall, m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
};
export const spot = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

// Something that follows, goes too far and comes back
export const spring = (value = 0) => ({ value, speed: 0 });
export const pull = (item, to, passed, stiff = 190, damp = 17) => {
  for (let left = passed; left > 0; left -= 1 / 120) {
    const step = Math.min(left, 1 / 120);
    item.speed += ((to - item.value) * stiff - item.speed * damp) * step;
    item.value += item.speed * step;
  }
  return item.value;
};

export const createStage = canvas => {
  const painter = createPainter(canvas);
  if (!painter) return null;
  const { gl } = painter;
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const plain = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
  const cards = painter.texture({ mips: true });
  const draw = painter.program(FRAGMENT, VERTEX), show = painter.program(PICTURE, RECT), wax = painter.program(WAX, RECT);
  if (!draw || !show || !wax) return null;

  const layout = gl.createVertexArray(), buffer = gl.createBuffer();
  let list = new Float32Array(FLOATS * 256), count = 0;
  gl.bindVertexArray(layout);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (let index = 0; index < FLOATS / 4; index++) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 4, gl.FLOAT, false, FLOATS * 4, index * 16);
    gl.vertexAttribDivisor(index, 1);
  }
  gl.bindVertexArray(plain);

  const pace = createPace(2);
  const stage = {
    painter, width: 1, height: 1, ratio: 1, time: 0,
    high: [1, 1, 1], low: [1, 1, 1], span: [0, 1],

    // stage.sky, stage.tree… are there once their pictures are
    fetch: names => Promise.all(Object.entries(names).map(async ([key, name]) => { stage[key] = await painter.texture({ mips: true }).load(`/assets/daniele/${name}.webp`); })),
    load: names => Promise.all([cards.load('/assets/daniele/pupazzi.webp'), stage.fetch(names)]),

    begin(time, passed) {
      const ratio = pace(passed);
      stage.time = time;
      stage.width = document.documentElement.clientWidth;
      stage.height = innerHeight;
      stage.ratio = ratio;
      painter.resize(Math.round(stage.width * ratio), Math.round(stage.height * ratio));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      count = 0;
    },
    // Everything that was put down since the last time, in one go
    flush() {
      if (!count) return;
      gl.bindVertexArray(layout);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, list.subarray(0, count * FLOATS), gl.DYNAMIC_DRAW);
      draw({ cards, screen: [stage.width, stage.height], high: stage.high, low: stage.low, span: stage.span, time: stage.time }, { count: 6, instances: count });
      gl.bindVertexArray(plain);
      count = 0;
    },
    put(m, x, y, kind, strength, cut, corner, more, color) {
      if ((count + 1) * FLOATS > list.length) { const longer = new Float32Array(list.length * 2); longer.set(list); list = longer; }
      list.set([m[0], m[1], m[2], m[3], x, y, kind, strength, cut[0], cut[1], cut[2], cut[3], corner[0], corner[1], more[0], more[1], color[0], color[1], color[2], 1], count * FLOATS);
      count += 1;
    },
    // A piece of card on its pin. `lift` is how far it stands from what is behind it.
    card(name, m, { lift = 3, shade = .42, light = 1, tint } = {}) {
      const [x, y, w, h, x0, y0] = PIECES[name], size = Math.hypot(m[0], m[1]);
      if (shade) stage.put(m, m[4] + lift * size * .7, m[5] + lift * size * 1.25, 1, shade, [x, y, w, h], [x0, y0], [clamp(lift * 3.4, 4, 40), clamp(lift * .32, .6, 2.6)], [0, 0, 0]);
      stage.put(m, m[4], m[5], 0, 1, [x, y, w, h], [x0, y0], [0, 0], tint || [light, light, light]);
    },
    box(x, y, w, h, color, strength = 1) { stage.put([1, 0, 0, 1], x, y, PLAIN, strength, [0, 0, w, h], [0, 0], [0, 0], color); },
    glow(x, y, size, color, strength = 1, flat = 1) { stage.put([1, 0, 0, 1], x, y, GLOW, strength, [0, 0, size * 2, size * 2 * flat], [-size, -size * flat], [0, 0], color); },
    flame(x, y, size, seed, strength = 1, lean = 0) {
      const flicker = 1 + .06 * Math.sin(stage.time * 11 + seed * 7) + .05 * Math.sin(stage.time * 17.3 + seed * 3), h = size * flicker;
      stage.put([1, 0, lean, 1], x, y, FLAME, strength, [0, 0, size * .8, h], [-size * .4, -h * .95], [seed, 0], [1, 1, 1]);
    },
    // A whole picture in a rectangle, or part of it
    picture(texture, x, y, w, h, { cut = [0, 0, 1, 1], light = [1, 1, 1], shade = 0, blur = 3.4, strength = 1, solid = 1 } = {}) { // solid 0: light only, added to what is there
      stage.flush();
      show({ picture: texture, rect: [x, y, w, h], screen: [stage.width, stage.height], cut, light, shade, blur, strength, solid }, { count: 6 });
    },
    // A candle that stands at x with its rim at `top`; `open` and `close` are where its body begins and ends
    candle(texture, x, top, wide, foot, { open, close, warm = 0, strength = 1 }) {
      stage.flush();
      const y = top - wide * 2.857 * .15, high = foot - y;
      if (high <= 0) return;
      wax({ picture: texture, rect: [x - wide / 2, y, wide, high], screen: [stage.width, stage.height], body: [Math.min(open, close), Math.max(open, close)], warm, strength, fade: clamp(1 - wide * 2.6 / high, .1, .8) }, { count: 6 });
    },
    // Only inside this rectangle, until `free`
    clip(x, y, w, h) {
      stage.flush();
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(Math.round(x * stage.ratio), Math.round((stage.height - y - h) * stage.ratio), Math.max(0, Math.round(w * stage.ratio)), Math.max(0, Math.round(h * stage.ratio)));
    },
    free() { stage.flush(); gl.disable(gl.SCISSOR_TEST); },
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  return stage;
};

// ---------- Puppets ----------

// A person of card: a body, a real face, and arms and legs on brass pins. Angles are in radians; arms are [shoulder, elbow], 0 hanging down, positive outwards.
export const puppet = (stage, m, { cloth, legs, head, tie = false, hands = [`mano-${cloth}`, `mano-${cloth}`] }, { lean = 0, nod = 0, arms = [[.2, .1], [.2, .1]], feet = [0, 0], hat = null, knot = 0, light = 1, limbs = true, over = false, flip = 1 } = {}) => {
  const body = pin(m, 0, 126, lean), chest = pin(body, 0, -126), dressed = { light };
  if (limbs) [-1, 1].forEach((side, index) => stage.card(`gamba-${legs}`, pin(pin(chest, side * 25, 122, 0, side, 1), 0, 0, -feet[index]), dressed));
  const neck = pin(pin(chest, 0, 5, nod), 0, 0, 0, flip, 1);
  const face = () => {
    stage.card(`testa-${head}`, neck, { light, lift: 4 });
    if (hat) stage.card('cappello', pin(neck, hat.x || 0, -108 + (hat.y || 0), hat.turn || 0, hat.size || 1.06), { light, lift: 4 });
  };
  face();
  stage.card(`busto-${cloth}`, chest, { light, lift: 4 });
  if (tie) stage.card('cravatta', pin(chest, 0, 11, knot), { light, lift: 2 });
  if (over) face();
  const palms = [-1, 1].map((side, index) => {
    const shoulder = pin(pin(chest, side * 47, 21, 0, -side, 1), 0, 0, arms[index][0]);
    const elbow = pin(shoulder, 0, 47, arms[index][1]);
    stage.card(`braccio-${cloth}`, shoulder, dressed);
    stage.card(hands[index], elbow, dressed);
    stage.card('perno', pin(shoulder, 0, 0), { light, lift: 1 });
    return spot(elbow, 0, 70);
  });
  return { chest, neck, palms };
};
