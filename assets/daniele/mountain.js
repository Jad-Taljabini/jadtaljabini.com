// D come Dietrofront: a wood at night, a torch, a footprint. And something that looks back.
import { $, animate, clamp, mix, part, smooth, still, visit } from './kit.js';
import { createPace, createPainter } from './gl.js';
import * as sound from './music.js';

const COMMON = `#version 300 es
precision highp float;
uniform vec2 uSize;    // canvas, in CSS pixels
uniform float uRatio;
uniform float uTime;
uniform vec2 uTorch;   // where it points
uniform float uReach;
uniform float uPower;
out vec4 color;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { float n = hash(p); return vec2(n, hash(p + n + 17.17)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
// The spot of a torch that has been in many backpacks: a bright middle, a ring, a wide weak halo
vec2 torch(vec2 at) {
  float r = length((at - uTorch) / uReach);
  float lens = 1. + .07 * sin(atan(at.y - uTorch.y, at.x - uTorch.x) * 3. + 1.);
  float core = exp(-r * r * 4.6 * lens), halo = exp(-r * r * 1.05);
  return vec2(core * 1.2 + halo * .34 + .1 * exp(-pow((r * lens - .66) / .09, 2.)), halo);
}
vec3 film(vec3 light) { return pow(1. - exp(-light * 1.55), vec3(1. / 2.2)); }
`;

const WOOD = COMMON + `
uniform sampler2D uWood;
uniform vec2 uWoodSize;
uniform vec4 uFrame;   // picture on canvas: scale, and what is in the middle
uniform vec2 uVanish;  // where the path disappears
uniform float uWalk;
uniform vec3 uEyes;    // where, and how open
void main() {
  vec2 view = vec2(gl_FragCoord.x / uRatio, uSize.y - gl_FragCoord.y / uRatio);
  vec2 uv = (view - uSize * .5) / (uWoodSize * uFrame.x) + uFrame.yz;
  // Walking in: what is near spreads faster than what is far
  vec2 away = uv - uVanish;
  float near = smoothstep(.03, .72, length(away * vec2(1.05, 1.)));
  uv = uVanish + away * (1. - uWalk * (.02 + .17 * near)) + (uTorch / uSize - .5) * -.012 * near;

  vec3 wood = pow(texture(uWood, uv).rgb, vec3(2.2)), blurred = pow(textureLod(uWood, uv, 2.2).rgb, vec3(2.2));
  wood = max(vec3(0.), wood + (wood - blurred) * .45);
  vec2 beam = torch(view) * uPower;
  float mist = smoothstep(.3, .9, noise(view * .0042 + vec2(uTime * .05, uTime * -.02)) * .65 + noise(view * .011 - vec2(uTime * .04, 0.)) * .35);

  vec3 light = wood * beam.x * mix(.95, 1.5, near) * vec3(1.05, .97, .84) * 1.35;
  light += dot(wood, vec3(.25, .6, .15)) * vec3(.03, .05, .08) + vec3(.0013, .002, .0029);
  // Its light also catches on the damp air, more where there is more air in between
  light += vec3(.4, .45, .42) * (beam.x * .02 + beam.y * .012) * mist * mix(2.2, .5, near);
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 q = view / (52. + k * 38.) + vec2(sin(uTime * .11 + k) * .5, uTime * (.05 + k * .03));
    vec2 cell = floor(q), h = hash2(cell + k * 7.3);
    vec2 at = .5 + .34 * sin(uTime * (.25 + h * .5) + 6.283 * h.yx);
    float size = .008 + .017 * h.x * h.x;
    light += smoothstep(size, size * .2, length(fract(q) - at)) * step(.52, h.y) * beam.y * vec3(.95, .9, .74) * (.12 + .5 * h.x);
  }
  // Two eyes, giving the light back
  if (uEyes.z > .01) {
    vec2 e = (uv - uEyes.xy) * uWoodSize * uFrame.x;
    float unit = uFrame.w;
    e = vec2(abs(e.x + e.y * .12) - unit, e.y) / unit;
    float lid = mix(.05, .42, uEyes.z);
    light += vec3(1., .62, .16) * exp(-pow(length(e * vec2(1., .42 / lid)) / .42, 2.) * 1.6) * 2.6 * uEyes.z + vec3(.9, .45, .1) * exp(-dot(e, e) * .8) * .1 * uEyes.z;
  }
  light *= 1. - .35 * smoothstep(.55, 1.15, length((view / uSize - .5) * vec2(1.2, 1.)) * 1.5);
  color = vec4(film(light) + (hash(view + fract(uTime)) - .5) * .018, 1.);
}`;

const GROUND = COMMON + `
uniform sampler2D uGround;
uniform float uDay;    // once found, the whole picture
const vec2 TEXEL = vec2(1. / 1200., 1. / 1600.);
float high(vec2 q, float lod) { return dot(textureLod(uGround, q, lod).rgb, vec3(.34, .5, .16)); }
vec2 slope(vec2 q, float lod) { vec2 e = TEXEL * exp2(lod) * .9; return vec2(high(q + vec2(e.x, 0.), lod) - high(q - vec2(e.x, 0.), lod), high(q + vec2(0., e.y), lod) - high(q - vec2(0., e.y), lod)); }
void main() {
  vec2 view = vec2(gl_FragCoord.x / uRatio, uSize.y - gl_FragCoord.y / uRatio), uv = view / uSize;
  vec3 photo = pow(texture(uGround, uv).rgb, vec3(2.2));
  vec2 beam = torch(view) * uPower;
  // Bright is high, dark is deep: enough to let the light rake across it
  vec3 n = normalize(vec3(-(slope(uv, 1.2) * 1.5 + slope(uv, 3.) * 2.1 + slope(uv, 4.6) * 2.2), 1.));
  vec2 hand = vec2(uSize.x * .62, uSize.y * 1.25) + (uTorch - uSize * .5) * .35;
  vec3 from = normalize(vec3((hand - view) / uSize.x + (uTorch - view) / uReach * .5, .62));
  float lit = max(0., dot(n, from)) / .62;
  vec3 half_ = normalize(from + vec3(0., 0., 1.));
  float mud = 1. - smoothstep(.02, .14, dot(photo, vec3(.33)));
  float glint = pow(max(0., dot(n, half_)), 70.) * (.15 + mud * .6) * (.6 + .8 * noise(view * .8));
  vec3 light = photo * beam.x * (.16 + 1.12 * lit) * vec3(1.08, .98, .82) * 1.9 + glint * beam.x * vec3(1., .95, .8) * .32;
  light += photo * vec3(.012, .017, .024) + beam.y * vec3(.0035, .004, .0035);
  vec3 seen = mix(film(light), pow(photo, vec3(1. / 2.2)) * mix(1., .55 + .5 * clamp(lit, 0., 1.6), .5), uDay * .9);
  color = vec4(seen + (hash(view + fract(uTime)) - .5) * .016, 1.);
}`;

// Two pictures of the same wood. In each: where the path ends, and the dark gaps between the trunks.
const TALL = { file: 'bosco-alto', size: [1024, 1536], middle: [.5, .47], vanish: [.5, .5], gaps: [[.505, .425], [.285, .405], [.607, .43], [.757, .452]] };
const WIDE = { file: 'bosco', size: [1536, 1024], middle: [.5, .49], vanish: [.52, .53], gaps: [[.522, .4], [.19, .285], [.868, .47], [.452, .3], [.7, .44]] };

export const mountain = () => {
  const chapter = $('#dietrofront');
  const sheet = $('.woods canvas'), view = $('.torch-view'), ground = $('.torch-view canvas');
  const warmth = $('.warmth');
  const print = { x: .495, y: .559 };
  // One torch for the whole chapter, in pixels of the window
  const aim = { x: innerWidth * .62, y: innerHeight * .4 }, light = { ...aim };
  let touched = -1e4, close = 0, found = false, surrendered = false, day = 0;

  const point = ({ clientX, clientY }) => { if (surrendered) return; aim.x = clientX; aim.y = clientY; touched = performance.now(); };
  chapter.addEventListener('pointerdown', point);
  chapter.addEventListener('pointermove', point);
  // Keeps following the finger while the page scrolls under it
  chapter.addEventListener('touchmove', event => point(event.touches[0]), { passive: true });

  const find = () => {
    if (found) return;
    found = true;
    visit.prints = 1;
    chapter.classList.add('is-found');
    if (view.getBoundingClientRect().bottom > 0) { sound.twig(); setTimeout(() => sound.stamp(), 1250); }
  };
  $('[data-find]').addEventListener('click', () => { surrendered = true; });

  // Moves the torch: by hand, by itself, or straight to the point for those who give up
  const steer = (now, passed) => {
    const box = view.getBoundingClientRect(), searching = box.top < innerHeight * .62 && box.bottom > innerHeight * .3;
    const idle = performance.now() - touched > 2600 && !surrendered;
    if (surrendered || found && searching) { aim.x = box.left + print.x * box.width; aim.y = box.top + print.y * box.height; }
    else if (idle && searching) { aim.x = box.left + box.width * (.5 + .33 * Math.sin(now * .55 + 3.6)); aim.y = box.top + box.height * (.2 + .12 * Math.sin(now * .9)); }
    else if (idle) { aim.x = innerWidth * (.6 + .27 * Math.sin(now * .37)); aim.y = innerHeight * (.42 + .16 * Math.sin(now * .61 + 1)); }
    const pull = 1 - Math.exp(-passed * (idle ? 2.5 : surrendered ? 3 : 14));
    light.x = mix(light.x, aim.x, pull);
    light.y = mix(light.y, aim.y, pull);
    return { box, idle };
  };

  // ---------- The wood ----------

  const wood = createPainter(sheet);
  const paint = wood?.program(WOOD);
  chapter.classList.toggle('no-woods', !paint);
  if (paint) {
    const pace = createPace(1.5, .6), picture = wood.texture({ mips: true });
    let shown = null, ready = false;
    const eyes = { at: null, open: 0, shut: false, next: 5, fright: 0 };
    animate($('.woods'), (now, passed) => {
      const width = sheet.clientWidth, height = sheet.clientHeight;
      const best = width / height < .95 ? TALL : WIDE;
      if (best !== shown) { shown = best; ready = false; eyes.at = null; picture.load(`/assets/daniele/${best.file}.webp?v=1`).then(() => { if (shown === best) { ready = true; chapter.classList.add('has-woods'); } }); }
      if (!ready) return;
      if (view.getBoundingClientRect().top > innerHeight * .62) steer(now, passed);
      const scale = Math.max(width / best.size[0], height / best.size[1]) * 1.12;
      // Keeps the path in sight, and never shows the edge of the picture
      const spare = [(1 - width / (best.size[0] * scale)) / 2, (1 - height / (best.size[1] * scale)) / 2];
      const middle = best.middle.map((value, axis) => clamp(value, .5 - spare[axis] * .9, .5 + spare[axis] * .9));
      const walk = clamp(part(-chapter.getBoundingClientRect().top, -height * .5, chapter.offsetHeight));
      const reach = Math.max(150, Math.min(width * .34, height * .42));
      const place = ([u, v]) => [(u - middle[0]) * best.size[0] * scale + width / 2, (v - middle[1]) * best.size[1] * scale + height / 2];

      // Someone is watching. Point the torch at them and they are gone.
      let power = 1 + .03 * Math.sin(now * 31) * Math.sin(now * 7.3);
      if (!eyes.at && now > eyes.next) {
        const free = best.gaps.filter(gap => { const [x, y] = place(gap); return x > 30 && x < width - 30 && Math.hypot(x - light.x, y - light.y) > reach * .95; });
        if (free.length) Object.assign(eyes, { at: free[Math.floor(Math.random() * free.length)], open: 0, shut: false, seen: 0 });
      }
      if (eyes.at) {
        const [x, y] = place(eyes.at), far = Math.hypot(x - light.x, y - light.y) / reach;
        const catches = clamp(1.65 - far) * (far < 1.65);
        if (!eyes.shut && far < .42) { eyes.seen += passed; if (eyes.seen > .16) { eyes.shut = true; eyes.fright = 1; sound.twig(); } }
        const blink = Math.sin(now * 1.7) > .985 ? 0 : 1;
        eyes.open = mix(eyes.open, eyes.shut ? 0 : catches * blink, 1 - Math.exp(-passed * (eyes.shut ? 26 : 9)));
        if (eyes.shut && eyes.open < .02) { eyes.at = null; eyes.next = now + 5 + Math.random() * 6; }
      }
      eyes.fright = Math.max(0, eyes.fright - passed * 1.1);
      if (eyes.fright > 0 && !still.matches) power *= Math.sin(now * 47) + Math.sin(now * 29) > .2 - eyes.fright * .9 ? 1 : .25; // and the battery, of course

      const ratio = pace(passed);
      wood.resize(Math.round(width * ratio), Math.round(height * ratio));
      paint({
        uSize: [width, height], uRatio: ratio, uTime: now % 1000, uTorch: [light.x, light.y - sheet.getBoundingClientRect().top], uReach: reach, uPower: power,
        uWood: picture, uWoodSize: best.size, uFrame: [scale, ...middle, clamp(width * .0062, 4.5, 9)], uVanish: best.vanish, uWalk: walk, uEyes: eyes.at ? [...eyes.at, eyes.open] : [0, 0, 0],
      });
    }, { margin: '10% 0px' });
  }

  // ---------- The ground ----------

  const soil = createPainter(ground);
  const rake = soil?.program(GROUND);
  view.classList.toggle('no-relief', !rake);
  const photo = $('img', view);
  let relief = null;
  const load = () => { if (rake && !relief) { relief = soil.texture({ mips: true }); relief.load(photo.currentSrc || photo.src).then(() => view.classList.add('has-relief')); } };
  const pace = createPace(2, .8);
  animate(view, (now, passed) => {
    load();
    const { box, idle } = steer(now, passed);
    const at = { x: (light.x - box.left) / box.width, y: (light.y - box.top) / box.height };
    const target = { x: (aim.x - box.left) / box.width, y: (aim.y - box.top) / box.height };
    if (!found) {
      if (box.bottom < innerHeight * .42) find(); // walked past it
      const away = Math.hypot(at.x - print.x, (at.y - print.y) * box.height / box.width);
      const outside = target.x < -.05 || target.x > 1.05 || target.y < -.05 || target.y > 1.05;
      const [word, heat] = idle || outside ? ['Buio', '#a6b09f'] : away > .44 ? ['Acqua', '#8db9c3'] : away > .2 ? ['Fuochino', '#e6b149'] : ['Fuoco!', '#ff6a3d'];
      if (warmth.textContent !== word) { warmth.textContent = word; warmth.style.setProperty('--heat', heat); }
      close = away < .13 && !idle || surrendered && away < .13 ? close + passed : 0;
      if (close > .3) find();
    }
    day = mix(day, found ? 1 : 0, 1 - Math.exp(-passed * 1.5));
    view.style.setProperty('--x', `${(at.x * 100).toFixed(2)}%`);
    view.style.setProperty('--y', `${(at.y * 100).toFixed(2)}%`);
    if (!view.classList.contains('has-relief')) return;
    const ratio = pace(passed);
    soil.resize(Math.round(box.width * ratio), Math.round(box.height * ratio));
    rake({
      uSize: [box.width, box.height], uRatio: ratio, uTime: now % 1000, uTorch: [light.x - box.left, light.y - box.top], uGround: relief,
      uReach: box.width * mix(.4, .95, smooth(day)), uPower: 1 + .03 * Math.sin(now * 31) * Math.sin(now * 7.3), uDay: smooth(day) * .8,
    });
  });
};
