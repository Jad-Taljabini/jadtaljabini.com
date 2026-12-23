// A paper theatre for Christmas. It starts from the dark, with a name that is also the beginning of a song.
import { BEAT, CHORUS, CODA, LETTERS, SONG, score } from './carol.js';
import { clamp, mix, part, smooth } from './kit.js';
import * as sound from './music.js';
import { TALL, TREE, WIDE } from './pieces.js';
import { RECT, pin, puppet, pull, spring } from './puppets.js';

const isTall = () => document.documentElement.clientWidth < innerHeight * 1.05;
// The theatre comes in two shapes; only the one that fits the screen is fetched
const SHAPES = { wide: { wide: 'teatro', wideName: 'teatro-nome', wideLamps: 'teatro-luci' }, tall: { tall: 'teatro-alto', tallName: 'teatro-alto-nome', tallLamps: 'teatro-alto-luci' } };
export const pictures = () => ({ sky: 'notte', peaks: 'cime', hills: 'colline', firs: 'abeti', bank: 'neve', tree: 'albero', shine: 'albero-luce', ...SHAPES[isTall() ? 'tall' : 'wide'] });

// Velvet: each half gathers towards its own side, and the hem comes along a little later
const VELVET = `#version 300 es
precision highp float;
uniform float gap, sway, time, lamp; uniform vec4 rect;
in vec2 at, spot; out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  bool right = at.x > .5;
  float x = right ? 1. - at.x : at.x, y = at.y;
  float open = clamp(gap - sway * y * y * .5, 0., 1.), edge = mix(.507, .062, open);
  edge += sin(y * 5. + time * 1.4 + (right ? 2. : 0.)) * .004 * (1. - open * .5);
  if (x > edge) { color = vec4(0., 0., 0., .62 * exp(-(x - edge) * 34.) * (1. - open * .35)); return; }
  float u = x / edge, folds = 11., wave = u * folds + sin(y * 2.6 + u * 7.) * .16 + sway * y * .9;
  float s = sin(wave * 6.2832), h = .5 + .5 * s, slope = cos(wave * 6.2832);
  float deep = mix(.34, .62, open);
  vec3 c = vec3(.46, .022, .028) * mix(1. - deep, 1.12, smoothstep(.0, .95, h));
  c += vec3(.62, .09, .07) * pow(abs(slope), 5.) * .24 * (.5 + .5 * h);          // the edge of every fold catches the light
  c *= mix(.42, 1., smoothstep(.0, .3, y)) * mix(1., .8, u * u * u);
  c += vec3(.8, .3, .1) * smoothstep(.72, 1., y) * .3 * h * lamp;
  c *= .93 + .14 * hash(floor(spot * 1.6));
  // Gold braid and fringe
  float hem = (y - .925 - .006 * s) * rect.w;
  if (hem > 0.) { float cord = 1. - smoothstep(6., 9., hem), thread = .55 + .45 * sin(x * rect.z * 1.7); c = mix(vec3(.75, .47, .14) * mix(.35, 1.1, h) * mix(thread, 1., cord), c, 1. - smoothstep(0., 2., hem)); }
  color = vec4(c * lamp, 1.);
}`;
// The front of the theatre: the picture, the name letter by letter, and the bulbs one by one
const FRONT = `#version 300 es
precision highp float;
uniform sampler2D board, name, lamps;
uniform float day, seven[7], row[7], power[24]; uniform vec2 bulbs[24]; uniform int many; uniform vec2 shape;
in vec2 at, spot; out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec4 c = texture(board, at);
  c.rgb *= day;
  float lit = seven[0];
  for (int i = 0; i < 6; i++) lit = mix(lit, seven[i + 1], smoothstep(.12, .8, (at.x - row[i]) / (row[i + 1] - row[i])));
  vec3 n = texture(name, at).rgb, soft = textureLod(name, at, 5.6).rgb * .16 + textureLod(name, at, 7.).rgb * .2;
  c.rgb += (n * .8 + soft * vec3(1., .82, .5)) * lit;
  vec3 l = texture(lamps, at).rgb;
  if (l.r + l.g + l.b > .012) {
    float sum = 0., all = 1e-5;
    for (int i = 0; i < many; i++) { vec2 d = (at - bulbs[i]) * shape; float w = exp(-dot(d, d) * 520.); sum += w * power[i]; all += w; }
    c.rgb += l * sum / all;
  }
  c.rgb += (hash(gl_FragCoord.xy) - .5) / 255.;
  color = vec4(max(c.rgb, 0.), c.a);
}`;
const FLAKES = `#version 300 es
uniform vec4 rect; uniform vec2 screen; uniform float time, size, near;
out vec2 at; flat out float deep;
void main() {
  float n = float(gl_InstanceID) + near * 311.; vec3 h = fract(sin(vec3(n * 12.9898 + 1., n * 78.233 + 2., n * 39.425 + 3.)) * 43758.5453);
  deep = h.z;
  float speed = mix(.045, .1, deep) * (1. + near * .9), y = fract(h.y + time * speed), x = fract(h.x + time * .012 * (h.z - .3)) + sin(time * (.5 + h.z) + h.x * 40.) * .014;
  vec2 corner = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4, gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5);
  at = corner * 2. - 1.;
  vec2 p = rect.xy + vec2(x, y * 1.08 - .04) * rect.zw + at * size * mix(.45, 1.35, deep * deep) * (1. + near * 1.6);
  gl_Position = vec4(p / screen * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;
const FLAKE = `#version 300 es
precision highp float;
uniform float near, strength; in vec2 at; flat in float deep; out vec4 color;
void main() { float d = length(at), a = (1. - smoothstep(mix(.62, .1, near), 1., d)) * mix(.55, .95, deep) * strength * mix(1., .4, near); color = vec4(mix(vec3(.72, .82, 1.), vec3(1., .985, .95), deep) * a, a); }`;

const DANIELE = { cloth: 'rosso', legs: 'jeans' }, JAD = { cloth: 'verde', legs: 'beige' };
const FLAGS = ['BUON', 'NATALE'];

// The words at the end, and the button that undoes everything
export const greeting = screen => {
  const box = document.createElement('div');
  box.className = 'xmas';
  box.innerHTML = `
    <div class="xmas-card" aria-live="polite">
      <h2>Buon Natale, Daniele.</h2>
      <p class="xmas-two">Oggi la somma fa due.</p>
      <p class="xmas-note">Le ultime tre note del tuo nome sono le prime tre di Jingle Bells.</p>
      <button class="btn btn-solid" type="button">Rimetti insieme il sito</button>
    </div>`;
  screen.append(box);
  return { box, words: box.querySelector('.xmas-card'), button: box.querySelector('button') };
};
// Where nothing can be drawn: a photograph of the show, and the song
export const createPhotograph = screen => {
  const { box, words, button } = greeting(screen), band = sound.startBand(score());
  box.insertAdjacentHTML('afterbegin', '<img class="xmas-photo" src="/assets/daniele/natale.webp" width="1400" height="956" alt="Un teatrino di Natale con scritto Daniele. Sul palco ci sono Daniele, Jad e in mezzo un orso con il cappello rosso, che regala due pizze.">');
  requestAnimationFrame(() => words.classList.add('is-on'));
  return { button, frame() { band.heard(); }, end() { band.fade(); box.remove(); } };
};

export const createTheatre = (stage, screen, { calm = false } = {}) => {
  const { painter } = stage;
  const velvet = painter.program(VELVET, RECT), front = painter.program(FRONT, RECT), flakes = painter.program(FLAKE, FLAKES);
  const { box, words, button } = greeting(screen);

  let band = null, fetching = '';
  const fresh = () => {
    const zoom = spring(1.34), aside = spring(), gap = spring(), drag = spring();
    const people = [0, 1].map(() => ({ rise: spring(-420), lean: spring(), nod: spring(), arms: [spring(.3), spring(.2), spring(.3), spring(.2)], hat: { x: 0, y: 0, turn: -.1, loose: false, u: 0, v: 0 }, flip: 1, head: 'daniele', y: 0 }));
    const bear = { rise: spring(-330), nod: spring(), turn: spring(), hold: spring(-190), hat: 0 };
    const flags = FLAGS.map(() => spring(-260));
    return { zoom, aside, gap, drag, people, bear, flags, clock: 0, next: 0 };
  };
  let now = fresh();
  const beat = number => SONG + number * BEAT;
  const cues = [
    [beat(16) - .02, () => sound.boing(1)], [beat(18) - .02, () => sound.boing(1.26)],
    [beat(41), () => sound.growl()],
    [beat(45), () => { sound.boing(1.7); now.people.forEach(({ rise }) => { rise.speed = 1450; }); }],
    [beat(47.2), () => { sound.land(1); sound.puff(); }],
    [beat(52), () => sound.boing(.7)],
    [beat(56), () => { sound.boing(1.12); sound.boing(1.4); }],
    [beat(CHORUS), () => { sound.cash(); words.classList.add('is-on'); }],
  ];

  const theatre = {
    button,
    // Everything at once, in the dark: the graphics card gets ready, and nobody sees it
    rehearse() { calm = !calm; theatre.frame(0, 0); calm = !calm; now = fresh(); words.classList.remove('is-on'); },
    frame(_, passed) {
      const { zoom, aside, gap, drag, people, bear, flags } = now;
      // The picture follows the music, where there is some
      now.clock += passed;
      if (passed) band ??= sound.startBand(score());
      const heard = band ? band.heard() : null;
      if (heard !== null) { const off = heard - now.clock; now.clock += Math.abs(off) > .25 ? off : off * Math.min(1, passed * 6); }
      if (calm) now.clock = beat(CHORUS + 6);
      const time = now.clock, b = (time - SONG) / BEAT, still = calm ? 9 : passed;
      while (now.next < cues.length && time >= cues[now.next][0]) { if (!calm) cues[now.next][1](); else if (now.next === cues.length - 1) words.classList.add('is-on'); now.next += 1; }

      stage.begin(calm ? 3 : time, passed);
      const W = stage.width, H = stage.height, wanted = isTall() ? 'tall' : 'wide';
      if (!stage[`${wanted}Lamps`] && fetching !== wanted) { fetching = wanted; stage.fetch(SHAPES[wanted]).catch(() => {}); }
      const high = stage[`${wanted}Lamps`] ? wanted === 'tall' : wanted !== 'tall', art = high ? TALL : WIDE, [aw, ah] = art.size;
      const [x0, y0, x1, y1] = art.opening, middle = (x0 + x1) / 2;
      const on = calm ? 1 : part(b, 1.9, 2.5), later = b >= CHORUS - .5, rest = calm ? 0 : smooth(part(b, 2 * CHORUS - 1, 2 * CHORUS + 3)); // they dance as long as there is music
      pull(zoom, calm || later ? 1 : b < 0 ? 1.34 : b < 3 ? 1.2 : b < 11 ? 1 : high ? 1.27 : 1.15, still, b < 11 ? 16 : 5, b < 11 ? 7.4 : 4.4); // in for the play, out again for the end
      pull(aside, later ? 1 : 0, still, 9, 6);
      const near = clamp(aside.value);
      // While it plays it fills the screen; then it makes room for the words
      const fit = high ? Math.min(W * 1.03 / aw, H * mix(.72, .6, near) / ah) : mix(Math.min(W * .985 / aw, H * .985 / ah), Math.min(W * .63 / aw, H * .9 / ah), near);
      const k = fit * zoom.value, cx = high ? W / 2 : mix(W / 2, W * .035 + W * .63 / 2, near), cy = high ? mix(H * .46, H * .335, near) : H / 2;
      const inside = calm ? 0 : smooth(part(b, 8, 16)) * (1 - near), focus = mix(mix(ah * .5, art.lettersY + ah * .1, clamp((zoom.value - 1) * 2.4)), high ? 660 : 668, inside), ox = cx - aw / 2 * k, oy = cy - focus * k;
      const X = x => ox + x * k, Y = y => oy + y * k, place = (x, y, size = 1) => [k * size, 0, 0, k * size, X(x), Y(y)];

      // ---------- Behind the curtain ----------
      const opening = calm ? 1 : smooth(part(b, 6, 11.5));
      pull(gap, opening, still, 60, 13);
      pull(drag, clamp(gap.speed * .32, -.2, .5), still, 90, 12);
      const lamp = calm ? 1 : part(b, 7, 12), jolly = b >= 56 || calm, danger = b >= 44 && b < 48;
      if (gap.value > .004) {
        stage.clip(X(x0) - 1, Y(y0) - 1, (x1 - x0) * k + 2, (y1 - y0) * k + 2);
        const lw = high ? 1310 : 1340, lh = lw * 875 / 1500, slide = calm ? 0 : 1 - smooth(part(b, 8, 15)), drift = calm ? 0 : Math.sin(time * .32) * 5;
        const layer = (texture, depth, { low = 0, cut = [0, 0, 1, 1], push = 0, shade = .5 } = {}) => {
          const w = lw * cut[2], x = middle - lw / 2 + lw * cut[0] + push + drift * depth, y = y1 + 10 - lh + low, light = [mix(.35, 1, lamp), mix(.38, 1, lamp), mix(.5, 1, lamp)];
          if (shade) stage.picture(texture, X(x + 9), Y(y + 13), w * k, lh * k, { cut, shade, blur: 4 });
          stage.picture(texture, X(x), Y(y), w * k, lh * k, { cut, light });
        };
        layer(stage.sky, .2, { shade: 0, low: 44 });
        layer(stage.peaks, .5, { low: 60 * slide });
        layer(stage.hills, .8, { low: 90 * slide });

        // The tree: green and red candles, once more
        const th = high ? 560 : 548, tw = th * TREE.size[0] / TREE.size[1], tx = middle - tw * TREE.star[0], ty = y1 - (high ? 74 : 70) - th * TREE.foot[1] + 640 * slide ** 2;
        stage.picture(stage.tree, X(tx + 9), Y(ty + 14), tw * k, th * k, { shade: .5, blur: 4 });
        stage.picture(stage.tree, X(tx), Y(ty), tw * k, th * k, { light: [mix(.35, 1, lamp), mix(.38, 1, lamp), mix(.5, 1, lamp)] });
        const row = level => calm ? 1 : part(b, 12 + (5 - level) * .62, 12.5 + (5 - level) * .62), full = (row(5) + row(3) + row(1)) / 3;
        if (full) stage.picture(stage.shine, X(tx), Y(ty), tw * k, th * k, { strength: full * (.94 + .06 * Math.sin(time * 9) * Math.sin(time * 5.3)), solid: 0 });
        TREE.flames.forEach(([fx, fy, level], index) => {
          const lit = row(level); if (!lit) return;
          stage.glow(X(tx + fx * tw), Y(ty + fy * th - 8), 40 * k, [1, .58, .22], .5 * lit);
          stage.flame(X(tx + fx * tw), Y(ty + fy * th + 2), 25 * k * lit, index * 1.7, lit);
        });
        const star = calm ? 1 : part(b, 15, 15.6), sx = tx + TREE.star[0] * tw, sy = ty + TREE.star[1] * th;
        if (star) { stage.glow(X(sx), Y(sy), 150 * k * (1 + .06 * Math.sin(time * 3)), [1, .74, .34], .75 * star); stage.glow(X(sx), Y(sy), 260 * k, [1, .8, .45], .42 * star, .05); stage.glow(X(sx), Y(sy), 190 * k, [1, .8, .45], .3 * star, 1.4 * .05); }

        // Firs come in from the wings
        const inwards = high ? 250 : 0;
        layer(stage.firs, 1.2, { cut: [0, 0, .5, 1], push: inwards - 520 * slide }); layer(stage.firs, 1.2, { cut: [.5, 0, .5, 1], push: -inwards + 520 * slide });

        // ---------- The company ----------
        stage.high = [.86, .88, 1]; stage.low = [1.1, 1, .88]; stage.span = [Y(y0), Y(y1)];
        const P = high ? 1.36 : 1.5, floor = y1 - (high ? 66 : 62), step = b >= 0 && !danger ? Math.abs(Math.sin(Math.PI * b)) * (1 - rest) : 0, side = mix(Math.sin(Math.PI * b / 2), Math.sin(time * 1.3) * .5, rest);
        const bearUp = calm ? 1 : b < 32 ? 0 : b < 36 ? .34 : b < 40 ? .62 : 1, B = high ? 1.26 : 1.5;
        pull(bear.rise, calm || b >= 52 ? 40 : mix(-330, -8, bearUp), still, b < 48 ? 26 : 60, 9);
        pull(bear.nod, jolly ? side * .1 : b > 49 && b < 52 ? Math.sin((b - 49) * 2.4) * .16 : 0, still, 90, 12);
        pull(bear.hold, calm || b >= 52 ? 0 : -260, still, 110, 11);
        const bx = middle + (jolly && !calm ? side * 9 : 0), root = place(bx, floor - bear.rise.value * B * .62 - 176 * B * .62 - (jolly && !calm ? step * 9 : 0), B);
        if (b > 31 || calm) {
          stage.card('orso-corpo', root, { lift: 7, shade: .5 });
          const paws = () => [-1, 1].forEach(sign => stage.card('orso-zampa', pin(pin(root, sign * 80, 34, 0, sign, 1), 0, 0, .16 * holding + side * sign * .03, 1, mix(1, .8, holding)), { lift: 5 })), holding = clamp(1 + bear.hold.value / 260);
          if (holding < .5) paws();
          const face = pin(root, 0, -20, bear.nod.value);
          stage.card('orso-testa', face, { lift: 7, shade: .5 });
          stage.card('sciarpa', pin(root, 0, 36, bear.nod.value * .4), { lift: 4 });
          if (bear.hat) stage.card('cappello', pin(face, 4, -66 + bear.hat, -.12, 1.02), { lift: 4 });
          if (bear.hold.value > -250) stage.card('pizze', pin(root, 0, 112 - bear.hold.value * .6, bear.nod.value * -.5, 1.08), { lift: 6, shade: .5 });
          if (holding >= .5) paws();
        }

        const poses = [
          { x: high ? 366 : 548, side: -1, up: b >= 16, who: DANIELE },
          { x: high ? 832 : 1250, side: 1, up: b >= 18, who: JAD },
        ];
        poses.forEach(({ x, side: flank, up, who }, index) => {
          const one = people[index], phase = index ? 0 : 1;
          let to = up ? 0 : -430;
          if (b >= 45 && b < 56) to = b > 54 ? -205 : -470; // under the snow; then just the eyes
          if (calm) to = 0;
          if (b >= 45 && b < 47.2) { one.rise.speed -= 4300 * passed; one.rise.value += one.rise.speed * passed; } else pull(one.rise, to, still, 150, 12.5);
          const wave = mix(Math.sin(Math.PI * b + phase * Math.PI), Math.sin(time * 1.3 + phase * 2) * .4, rest), scared = b >= 43.4 && b < 48;
          let arms = [.42 + wave * .3, .5 - wave * .25, .42 - wave * .3, .5 + wave * .25];
          if (b >= 16 && b < 20.5) { const hello = [2.35, .45 + Math.sin(time * 15) * .32]; arms = flank < 0 ? [...hello, .35, .2] : [.35, .2, ...hello]; }
          else if (b >= 30 && b < 32) arms = [2.5, .2, 2.5, .2];
          else if (scared) arms = b < 45 ? [.75, -.3, .75, -.3] : [2.7 + Math.sin(time * 30) * .2, .25, 2.7 - Math.sin(time * 30) * .2, .25];
          else if (rest > .5) arms = flank < 0 ? [.4 + wave * .1, .3, 2.25 + wave * .2, .4] : [2.25 - wave * .2, .4, .4 - wave * .1, .3];
          else if (jolly) { const lifted = Math.floor(b / 4) % 2; arms = lifted ? [2.4 + wave * .22, .3, 2.4 - wave * .22, .3] : [.5 + wave * .4, .7, .5 - wave * .4, .7]; }
          if (calm) arms = flank < 0 ? [.4, .3, 2.3, .4] : [2.3, .4, .4, .3];
          arms.forEach((angle, joint) => pull(one.arms[joint], angle, still, 170, 14));
          pull(one.lean, b < 43 || b > 56 ? (calm ? 0 : side * .075) : b < 45 ? flank * .12 : 0, still, 90, 11);
          // They only see it when it is behind them
          pull(one.nod, b >= 43 && b < 45 ? -flank * .22 : (calm ? 0 : -side * .06), still, 120, 11);
          const wanted = index ? 'jad' : scared ? 'daniele-perde' : jolly ? 'daniele-vince' : 'daniele';
          if (one.head !== wanted) { one.flip -= passed * 12; if (one.flip <= 0 || calm) { one.head = wanted; one.flip = .03; } } else one.flip = Math.min(1, one.flip + passed * 12);

          const y = floor - one.rise.value * P * .62 - 103 * P - (jolly || (b > 20 && b < 43) ? step * 13 : 0);
          const m = place(x, y, P);
          // Daniele's hat has other plans
          const hat = one.hat;
          if (!index && b >= 45.6 && !hat.loose && !calm) { hat.loose = true; hat.from = [x, y - 150 * P]; hat.age = 0; }
          if (hat.loose) {
            hat.age += passed; const t = clamp(hat.age / 1.5), target = [bx + 4 * B, floor - bear.rise.value * B * .62 - 176 * B * .62 - 90 * B];
            if (t < 1) stage.card('cappello', pin(place(mix(hat.from[0], target[0], t), mix(hat.from[1], target[1], t) - Math.sin(Math.PI * t) * 210, 1.36), 0, 0, -.1 + t * 6.283), { lift: 9, shade: .3 });
            else if (!bear.hat) { bear.hat = .001; bear.nod.speed += 2; sound.land(.35); }
          }
          if (calm && !index) bear.hat = .001;
          if (one.rise.value < -425) return;
          puppet(stage, m, { ...who, head: one.head }, { lean: one.lean.value, nod: one.nod.value, arms: [[one.arms[0].value, one.arms[1].value], [one.arms[2].value, one.arms[3].value]], feet: scared && b >= 45 ? [Math.sin(time * 26) * .7, -Math.sin(time * 26) * .7] : [.05, .05], hat: hat.loose || (calm && !index) ? null : { x: 2, y: index ? -4 : -9, turn: -.09 + one.lean.value * .5, size: index ? 1.1 : .97 }, flip: one.flip });
        });

        stage.flush();
        layer(stage.bank, 1.6, { shade: .35 });
        const snow = { rect: [X(x0), Y(y0), (x1 - x0) * k, (y1 - y0) * k], screen: [W, H], time: calm ? 5 : time, size: 3.6 * k * (high ? 1.3 : 1) };
        flakes({ ...snow, near: 0, strength: lamp }, { count: 6, instances: 110 });

        // Two garlands that start from the star
        FLAGS.forEach((word, half) => {
          pull(flags[half], calm || b >= 56 + half * 2 ? 0 : -260, still, 46, 6.5);
          if (flags[half].value < -255) return;
          const from = half ? [sx + 34, sy + 26] : [x0 + 14, y0 + 84], to = half ? [x1 - 14, y0 + 84] : [sx - 34, sy + 26], sag = 26 + Math.sin(time * 1.1 + half) * 2, lift = flags[half].value;
          const at = t => [mix(from[0], to[0], t), mix(from[1], to[1], t) + Math.sin(Math.PI * t) * sag + lift];
          for (let i = 0; i < 24; i++) { const [ax, ay] = at(i / 24), [ex, ey] = at((i + 1) / 24), long = Math.hypot(ex - ax, ey - ay) * k, turn = Math.atan2(ey - ay, ex - ax); stage.put(pin([1, 0, 0, 1, 0, 0], 0, 0, turn), X(ax), Y(ay), 2, 1, [0, 0, long + 1, Math.max(1, 2.4 * k)], [0, 0], [0, 0], [.93, .78, .5]); }
          const size = high ? (half ? .95 : 1.05) : 1.26;
          [...word].forEach((letter, index) => { const [fx, fy] = at((index + 1) / (word.length + 1)); stage.card(`b-${letter}`, pin(place(fx, fy, size), 0, 0, Math.sin(time * 2.1 + index * .7 + half * 2) * .045 + flags[half].speed * .0004), { lift: 6, shade: .45 }); });
        });

        // Light from the brass shells at the foot of the stage
        for (const fx of art.feet) stage.glow(X(fx), Y(art.feetY), 210 * k, [1, .62, .26], .17 * lamp, .8);
        stage.picture(stage[high ? 'tall' : 'wide'], X(0), Y(16), aw * k, ah * k, { shade: .75, blur: 5 });
        stage.free();
      }
      if (gap.value < .995) {
        stage.flush();
        if (on) velvet({ rect: [X(x0 - 6), Y(y0 - 4), (x1 - x0 + 12) * k, (y1 - y0 + 10) * k], screen: [W, H], gap: clamp(gap.value, 0, 1), sway: drag.value, time, lamp: on }, { count: 6 });
      } else {
        stage.flush();
        velvet({ rect: [X(x0 - 6), Y(y0 - 4), (x1 - x0 + 12) * k, (y1 - y0 + 10) * k], screen: [W, H], gap: 1, sway: drag.value, time, lamp: 1 }, { count: 6 });
      }

      // ---------- The front ----------
      const dim = calm ? 1 : 1 - .8 * smooth(part(time, CODA[0] - 1, CODA[0] - .2)); // and light up again with the last notes
      const seven = LETTERS.map((from, index) => calm ? 1 : part(time, from - .02, from + .05) * (1 - .22 * part(time, from + .05, from + .5) * (b < 2 ? 1 : 0)) * mix(dim, 1, part(time, CODA[index] - .02, CODA[index] + .06)) + .2 * part(time, CODA[index] - .02, CODA[index] + .06) * (1 - part(time, CODA[index] + .06, CODA[index] + .7)));
      const bulbs = art.bulbs, power = Array(24).fill(0);
      bulbs.forEach((_, index) => {
        // One yes and one no with the beat; all together when it matters
        const count = Math.floor(b), odd = (index + count) % 2, all = b < 4 || danger || (b >= 60 && b < 64);
        power[index] = calm ? .9 : on * (danger ? .16 : all ? 1 : mix(mix(.34, 1.08, odd ? 1 - (b - count) * .5 : (b - count) * .15), .78 + .14 * Math.sin(time * 1.7 + index * 1.9), rest));
      });
      const heart = [X(aw / 2), Y(ah * .42)];
      stage.glow(...heart, 1250 * k, [.62, .2, .07], .42 * on * (danger ? .3 : 1));
      stage.flush();
      front({ board: stage[high ? 'tall' : 'wide'], name: stage[high ? 'tallName' : 'wideName'], lamps: stage[high ? 'tallLamps' : 'wideLamps'], rect: [X(0), Y(0), aw * k, ah * k], screen: [W, H], day: calm ? 1 : mix(0, danger ? .62 : 1, on), seven, row: art.letters.map(x => x / aw), power, bulbs: [...bulbs, ...Array(24 - bulbs.length).fill([0, 0])].flatMap(([x, y]) => [x / aw, y / ah]), many: bulbs.length, shape: [aw / ah, 1].map(v => v * (ah / 1250)) }, { count: 6 });
      seven.forEach((lit, index) => { if (lit) stage.glow(X(art.letters[index]), Y(art.lettersY), 150 * k, [.95, .8, .5], .16 * lit); });
      bulbs.forEach(([x, y], index) => { if (power[index]) stage.glow(X(x), Y(y), 62 * k, [1, .58, .25], .38 * power[index]); });
      stage.flush();
      if (on) flakes({ rect: [0, 0, W, H], screen: [W, H], time: calm ? 5 : time, size: 4.4 * Math.min(1, W / 900), near: 1, strength: on * near }, { count: 6, instances: 34 });
      return false;
    },
    end() { band?.fade(); box.remove(); },
  };
  return theatre;
};
