// The broadcast: which camera, how fast, and what is said. Every shot is a function of its own time, so it can be paused and searched.
import { ground } from './engine.js';
import { ACT, RECT, accused, arriving, monitor, referee, screenAt, watching } from './trial.js';
import { WHEN, boat, bump, clamp, part, person, ramp, scene, sea, smooth, tide, where } from './story.js';
import { add, between, cross, long, point, put, sub, times, unit } from './space.js';

const PI = Math.PI, sin = Math.sin, cos = Math.cos;
const metres = v => v.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const PASS = 4.86, STOPPED = WHEN.whistle; // «Provaci», and the whistle

// ---------- What can be measured ----------
export const FACTS = (() => {
  const [jad, viola, daniele] = ['jad', 'viola', 'daniele'].map(name => person(name, PASS).joints), flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  let speed = 0;
  for (let e = WHEN.sprint; e < WHEN.feet - .1; e += .05) speed = Math.max(speed, (where(e)[2] - where(e + .05)[2]) / .05 * 3.6);
  const his = Math.min(...Object.values(jad).filter(p => p.length === 3).map(p => p[2])) - .06, hers = Math.max(...Object.values(viola).filter(p => p.length === 3).map(p => p[2])) + .06;
  return { jad, viola, daniele, his, hers, onside: his - hers, girl: flat(jad.pelvis, viola.pelvis), friend: flat(jad.pelvis, daniele.pelvis), shore: jad.pelvis[2], speed };
})();

// ---------- Cameras ----------
export const orbit = (target, turn, rise, far) => ({ eye: add(target, times([sin(turn) * cos(rise), sin(rise), cos(turn) * cos(rise)], far)), look: target, up: [-sin(turn) * sin(rise), cos(rise), -cos(turn) * sin(rise)] });
// The same picture on a tall screen needs a wider lens
const lens = (degrees, aspect, much = .72) => 2 * Math.atan(Math.tan(degrees * PI / 360) * Math.max(1, (1.45 / aspect) ** much));
const held = (camera, t, much = 1) => { const far = long(sub(camera.look, camera.eye)) * .0042 * much; return { ...camera, look: add(camera.look, [far * (sin(t * 1.31) + .5 * sin(t * 2.93)), far * (sin(t * 1.73 + 1) + .4 * sin(t * 3.71)), far * sin(t * 1.13 + 2)]) }; };
const path = (points, k) => { const n = points.length - 1, i = Math.min(n - 1, Math.floor(k * n)), f = k * n - i, p = j => points[clamp(j, 0, n)], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2); return b.map((v, x) => .5 * (2 * v + (c[x] - a[x]) * f + (2 * a[x] - 5 * v + 4 * c[x] - d[x]) * f * f + (3 * v - a[x] - 3 * c[x] + d[x]) * f * f * f)); };

export const NAMES = [['Drone', 'dall’alto'], ['Boa', 'a pelo d’acqua'], ['Sott’acqua', 'a un metro e mezzo'], ['Viola', 'quello che ha visto lei']];
// The four cameras can look at any moment of the action
export const CAMERAS = [
  (e, aspect, { turn = .3, rise = 1.02, far = 10.5 } = {}) => { // the drone
    const f = ramp(e, 8.9, 10.8) * .9, him = where(e);
    return { ...orbit([between(-.35, him[0], f), .2, between(22, him[2], f)], turn, rise, far * (1 - .3 * f)), fov: lens(38, aspect) };
  },
  (e, aspect) => { // the buoy: half of the lens under water
    const him = where(e), x = -2.75, z = 18.2, f = ramp(e, 8.55, 9.4), y = sea(x, z, e + tide)[0];
    return { eye: [x, y + .008, z], look: between([-.3, y - .02, 21.6], [him[0], y + .03, him[2]], f), fov: lens(50 - 6 * f - 18 * ramp(e, 10, 11.5), aspect), wet: .7 * bump(e, 8.32, 8.5, 9.6, 11.5), near: .06, level: y, focus: [between(4, Math.max(2, long(sub(him, [x, y, z]))), f), 2.6, .5] };
  },
  (e, aspect) => { // under water
    const him = where(e), f = ramp(e, 8.5, 9.6), x = between(2.1, him[0] + 1.9, f), z = between(19.1, him[2] - 1.5, f), y = Math.max(-1.5, ground(x, z) + .3);
    return { eye: [x, Math.min(y, -.16), z], look: [between(-.1, him[0], f), between(-.42, Math.max(-.35, him[1] - .1), f), between(20.5, him[2], f)], fov: lens(56, aspect), near: .06, grade: [.80, 1.16, 1.08] };
  },
  (e, aspect) => { // from her eyes
    const her = person('viola', e), eye = add(her.joints.head, add(point(her.head, [0, .02, .06]), [0, .03, 0])), him = where(e), turn = ramp(e, 8.3, 9.9), last = sub(him, eye);
    const aim = between(unit(sub([-.95, .72, 24], eye)), unit(sub(add(him, [0, .3, 0]), eye)), Math.max(.65 * ramp(e, 6.9, 7.5), turn));
    return { eye, look: add(eye, times(unit(aim), 3)), fov: lens(58 - 13 * bump(e, 3.8, 6.6, 7.25, 7.6) - 18 * ramp(e, 10, 11.5), aspect, .5), wet: bump(e, 8.2, 8.32, 9.2, 11), near: .05, focus: [Math.min(9, long(last)), 3, .35] };
  },
];
const action = (e, extra = {}, from = {}) => { const now = scene(e, from); return { items: now.items, boats: now.boats, rings: now.rings, foams: now.foams, level: now.level, time: e + tide, event: e, centre: [clamp(where(e)[0], -1, 1.2), .3, e < 9 ? 22 : where(e)[2]], radius: e < 9 ? 6.4 : 5, people: now.people, ...extra }; };
export const watch = (index, e, aspect, how) => { const view = action(e, {}, index === 3 ? { from: 'viola' } : index === 1 ? { from: 'buoy' } : {}); const camera = CAMERAS[index](e, aspect, how); return { ...view, camera, level: camera.level ?? view.level }; };

// ---------- Lines drawn on the picture ----------
const four = (...points) => points.flatMap(p => [...p, 1]);
const stripe = (a, b, wide, pen, drawn, { style = 0, over = false } = {}) => { const d = unit([b[0] - a[0], 0, b[2] - a[2]]), n = [-d[2] * wide / 2, 0, d[0] * wide / 2]; return { corners: four(sub(a, n), sub(b, n), add(a, n), add(b, n)), pen, style: [style, drawn, long(sub(b, a))], over }; };
const wall = (z, high, pen, drawn, x0 = 9, x1 = -9) => ({ corners: four([x0, .03, z], [x1, .03, z], [x0, high, z], [x1, high, z]), pen, style: [1, drawn, 18], over: false });
const plumb = (p, pen, drawn) => ({ corners: four([p[0], p[1], p[2] - .014], [p[0], .03, p[2] - .014], [p[0], p[1], p[2] + .014], [p[0], .03, p[2] + .014]), pen, style: [0, drawn, p[1]], over: true });
const ring = (p, r, pen) => ({ corners: four([p[0] - r, .05, p[2] - r], [p[0] + r, .05, p[2] - r], [p[0] - r, .05, p[2] + r], [p[0] + r, .05, p[2] + r]), pen, style: [3, 1, 1], over: false });
const TEAL = [.12, .85, .95], VIOLET = [.62, .42, 1.3], RED = [1.3, .22, .12], WHITE = [1.1, 1.1, 1.1], LIME = [1.15, 1.05, .1];
const at = (colour, strength) => [...colour, strength];
export const offside = (t, done = 9) => {
  const a = smooth(part(t, .7, 1.5)), b = smooth(part(t, 1.7, 2.5)), gap = smooth(part(t, 3, 3.5));
  return [wall(FACTS.his, 1.5, at(TEAL, .85), a), wall(FACTS.hers, 1.5, at(VIOLET, .95), b), stripe([9, .035, FACTS.his], [-9, .035, FACTS.his], .07, at(TEAL, .95), a), stripe([9, .035, FACTS.hers], [-9, .035, FACTS.hers], .07, at(VIOLET, 1), b),
    ...(gap > 0 ? [stripe([2.7, .05, FACTS.his], [2.7, .05, FACTS.hers], .09, at(LIME, .95), gap, { over: true })] : []), ring(FACTS.jad.pelvis, .95, at(TEAL, .5 * a)), ring(FACTS.viola.pelvis, .95, at(VIOLET, .5 * b))];
};
const level = (p, y = .62) => [p[0], y, p[2]];
export const measures = t => {
  const { jad, viola, daniele } = FACTS, a = smooth(part(t, .35, .9)), b = smooth(part(t, 1.1, 1.8)), c = smooth(part(t, 3.0, 4.4)), away = [jad.pelvis[0], .06, .1];
  return [stripe(level(daniele.pelvis), level(jad.pelvis), .06, at(WHITE, .9), a, { over: true }), stripe(level(jad.pelvis), level(viola.pelvis), .085, at(LIME, 1), b, { over: true }), stripe([jad.pelvis[0], .06, jad.pelvis[2] - .4], away, .15, at(RED, 1), c, { over: true }), ring(jad.pelvis, .95, at(TEAL, .45)), ring(viola.pelvis, .95, at(VIOLET, .5 * b))];
};
const tag = (id, p, text, tone, show, note = '') => ({ id, at: p, text, tone, show, note });
const above = (p, h = .34) => [p[0], p[1] + h, p[2]];

// ---------- On the beach, after ----------
const others = t => scene(30 + t, { without: 'jad' });
const court = (t, people, camera, extra = {}) => { const now = others(t); return { items: [...now.items, ...people.flatMap(p => p.items), ...monitor()], boats: now.boats, rings: [], foams: [], time: 40 + t, event: 99, noDrops: true, centre: camera.look, radius: 4.6, camera, ...extra }; };

// ---------- The film ----------
// say: [from, to, words, voice]   voices: '' the commentator, 'b' the other one, 'tu' Daniele in the canoe, 'folla' the crowd, 'arbitro'
export const FILM = [
  { id: 'pagina', span: 1.7, bare: true, e: () => STOPPED },
  { id: 'fermo', span: 3.7, e: () => STOPPED, say: [[.1, 1.95, 'Fermi tutti. C’è qualcosa al VAR.'], [2.05, 3.65, 'Secondo me ha visto la ragazza.', 'b']],
    paint(t, { aspect, spot, width, height }) {
      const him = where(STOPPED), k = smooth(part(t, .25, 3.1)), first = lens(30, aspect, 0), high = height / (2 * spot.metre * Math.tan(first / 2)), middle = [him[0] - (spot.x - width / 2) / spot.metre, 0, him[2] - (spot.y - height / 2) / spot.metre];
      const camera = orbit(between(middle, [him[0], .78, him[2]], smooth(part(t, .2, 1.8))), between(0, 2.5, k) + .12 * part(t, 2.4, 3.7), between(PI / 2 - .0005, .16, smooth(part(t, .3, 2.7))), Math.exp(between(Math.log(high), Math.log(3.5), smooth(part(t, .2, 2.6)))));
      return action(STOPPED, { camera: { ...camera, fov: between(first, lens(40, aspect, .5), k) }, virtual: [him[0], him[2], 46 * part(t, 2.75, 4.3) ** 1.6, ramp(t, 2.7, 2.9)] });
    } },
  { id: 'indietro', span: 3.5, rewind: true, e: t => between(STOPPED, .25, smooth(part(t, .1, 3.2))), say: [[.3, 2.6, 'Ricostruzione tridimensionale dell’accaduto.']],
    paint(t, { aspect }) {
      const e = this.e(t), him = where(e), k = smooth(part(t, 0, 3.3));
      const camera = orbit(between([him[0], .78, him[2]], [.6, .5, 21.8], smooth(part(t, 1.6, 3.4))), between(2.62, .636, k), between(.16, .253, k) + .3 * sin(PI * k), between(3.5, 10.8, k) + 2.5 * sin(PI * k));
      return action(e, { camera: { ...camera, fov: lens(40, aspect) }, virtual: [between(where(STOPPED)[0], 0, k), between(where(STOPPED)[2], 22, k), 46 + 20 * part(t, 0, .8), 1] });
    } },
  { id: 'arrivo', span: 5.2, e: t => between(.25, 3.5, t / 5.2), say: [[.15, 2.75, 'Due canoe, mare calmo, nessuno sospetta niente.'], [2.9, 5.1, 'E dal lato corto arriva lei: Viola!']],
    third: [2.9, 5.2, 'Viola', 'Nome di fantasia: quello vero non lo sa nessuno'],
    paint(t, { aspect }) {
      const e = this.e(t), k = smooth(t / 5.2), view = action(e), off = 1 - ramp(t, .15, 1.0);
      return { ...view, camera: held({ eye: between([6.8, 3.2, 30.2], [4.3, 2.1, 28.4], k), look: between([.6, .5, 21.8], [-.35, .62, 22.4], k), fov: lens(40, aspect) }, t), virtual: off > 0 ? [0, 22, 46 * off, 1] : undefined, face: { at: add(view.people.viola.joints.head, [0, -.005, 0]), size: .165, blocks: 6 } };
    } },
  { id: 'provaci', span: 3.0, e: t => 3.5 + t * .717, say: [[.05, 1.75, 'Nicolia la vede, si gira…'], [1.9, 2.95, 'Provaci.', 'tu']],
    paint(t, { aspect }) { const e = this.e(t), k = t / 3; return action(e, { camera: held({ eye: between([-.2, 1.36, 25.5], [-.38, 1.3, 25.2], k), look: between([-2.35, .92, 22.7], [-2.6, .95, 22.55], k), fov: lens(33, aspect), focus: [3.7, 1.5, .8] }, t), centre: [-1.6, .3, 23.2], radius: 4 }); } },
  { id: 'dubbio', span: 4.2, e: t => 5.65 + (t < 3.2 ? t * .35 : 1.12 + (t - 3.2) * .294), say: [[.05, 2.65, 'Che assist! Taljabini è solo davanti alla porta.'], [2.8, 4.15, 'Qui non si può sbagliare.', 'b']],
    paint(t, { aspect }) { const e = this.e(t), k = smooth(t / 4.2); return action(e, { camera: held({ eye: between([-.05, 1.16, 22.0], [-.42, 1.06, 22.75], k), look: between([-.7, .98, 24.1], [-.72, 1.02, 24.1], k), fov: lens(between(31, 26, k), aspect, .5), focus: [between(2.15, 1.38, k), .5, .75] }, t, .7), centre: [-.4, .4, 23.8], radius: 3 }); } },
  { id: 'tuffo', span: 2.15, e: t => 7.06 + t * .95, say: [[.3, 1.15, 'E si tuffa!'], [1.25, 2.15, 'Ma dove va?!']],
    paint(t, { aspect }) { const e = this.e(t), k = t / 2.15; return action(e, { camera: held({ eye: between([4.7, 1.0, 23.4], [4.3, 1.05, 22.6], k), look: between([-.5, .98, 23.1], [-.35, .55, 21.4], smooth(k)), fov: lens(45, aspect) }, t, 1.6) }); } },
  { id: 'fuga', span: 4.3, e: t => 9.1 + t * 1.0, say: [[.1, 1.35, 'Sta tornando a riva!'], [1.45, 2.4, 'A nuoto!'], [2.5, 4.2, 'Però, che bracciata.', 'b']], speed: true,
    paint(t, { aspect }) { const e = this.e(t), him = where(e), k = smooth(t / 4.3); return action(e, { camera: held({ eye: [him[0] + between(-2.5, 1.6, k), .78 + .3 * sin(PI * k), him[2] - between(2.6, 3.9, k)], look: add(him, [between(.2, 0, k), .12, .7]), fov: lens(46, aspect) }, t, 2) }); } },
  { id: 'riva', span: 1.55, e: t => 13.4 + Math.min(1.26, t * .9), say: [[.1, 1.5, 'E Viola è ancora lì che saluta!']],
    paint(t, { aspect }) { const e = this.e(t), him = where(e); return action(e, { camera: held({ eye: [2.7, .62, -4.3], look: add(him, [-.1, .3 + .35 * ramp(e, 14.15, 14.5), 0]), fov: lens(between(30, 40, part(t, .5, 1.5)), aspect) }, t, 1.5), flash: .85 * bump(t, 1.4, 1.42, 1.44, 1.55) }); } },

  { id: 'regia', span: 3.3, wipe: true, tiles: true, e: t => 7.2 + t * .5, say: [[.2, 2.9, 'Rivediamolo. Quattro telecamere, nessuna scusa.']] },
  { id: 'drone', span: 4.6, replay: 0, slow: .5, e: t => 7.25 + t * .5, say: [[.3, 2.2, 'Dal drone è ancora peggio.'], [2.4, 4.4, 'Lei è lì. Lui va di là.', 'b']],
    paint(t, { aspect }) { const e = this.e(t); return watch(0, e, aspect, { turn: .5 - .1 * t, rise: 1.1 - .03 * t, far: 10.6 - .3 * t }); } },
  { id: 'boa', span: 4.5, wipe: true, replay: 1, slow: .38, e: t => 7.82 + t * .38, say: [[.15, 2.4, 'Dalla boa: ingresso in acqua perfetto.'], [2.55, 4.35, 'Come tuffo è da dieci.', 'b']],
    paint(t, { aspect }) { return watch(1, this.e(t), aspect); } },
  { id: 'sotto', span: 4.6, wipe: true, replay: 2, slow: .28, e: t => 8.14 + t * .28, say: [[.25, 2.0, 'Attenzione, le passa sotto.'], [2.2, 4.5, 'Più vicino di così a Viola non ci è mai stato.', 'b']],
    paint(t, { aspect }) { return watch(2, this.e(t), aspect); } },
  { id: 'viola', span: 6.0, wipe: true, replay: 3, slow: 1, e: t => (t < 2.6 ? 3.5 + t * 1.42 : 7.192 + (t - 2.6) * .38), say: [[.2, 2.0, 'E questo è quello che ha visto lei.'], [2.6, 3.9, 'Lei saluta.', 'b'], [4.1, 5.9, 'Lui evapora.', 'b']],
    paint(t, { aspect }) { return watch(3, this.e(t), aspect); },
    tags(t) { const head = person('jad', this.e(t)).joints.head; return [tag('a', above(head, .36), 'Taljabini', 'teal', bump(t, .3, .6, 3.0, 3.3))]; } },

  { id: 'linee', span: 6.5, wipe: true, board: 'Linee del fuorigioco', e: () => PASS, say: [[.2, 1.9, 'Fuorigioco? Tiriamo le linee.'], [3.0, 4.6, 'Regolare. Regolarissimo.'], [4.7, 6.4, 'Tra lui e Viola non c’era nessuno.', 'b']],
    paint(t, { aspect }) {
      const k = smooth(part(t, 0, 2.6)), camera = orbit([between(-.6, .1, k), .45, 22.3], between(.75, PI / 2 - .12, k), between(.5, .34, k), between(8.6, 10.4, k));
      return action(PASS, { camera: { ...camera, fov: lens(38, aspect) }, virtual: [0, 22.3, 130 * part(t, 0, 1.7) ** 2, 1], ink: offside(t) });
    },
    tags(t) { const show = ramp(t, 3.1, 3.4); return [tag('a', above(FACTS.jad.head), 'Taljabini', 'teal', ramp(t, .9, 1.2)), tag('b', above(FACTS.viola.head), 'Viola', 'violet', ramp(t, 1.9, 2.2)), tag('c', [2.7, .2, (FACTS.his + FACTS.hers) / 2], `+${metres(FACTS.onside)} m`, 'lime', show)]; },
    chip: [3.1, 'In gioco', 'Difensori tra lui e Viola: 0'] },
  { id: 'distanze', span: 6.6, board: 'Distanze', e: () => PASS, say: [[.5, 2.2, `Da Viola: ${metres(FACTS.girl)} metri.`], [3.0, 4.5, `Da riva: ${Math.round(FACTS.shore)}.`], [4.8, 6.4, 'Ha scelto la riva.', 'b']],
    paint(t, { aspect }) {
      const k = smooth(part(t, 0, 2)), far = smooth(part(t, 2.5, 4.8)), tall = aspect < 1;
      const camera = orbit(between(between([.1, .45, 22.3], [-.8, .3, 22.4], k), [-.4, 0, tall ? 12.6 : 12.4], far), between(between(PI / 2 - .12, .5, k), tall ? .1 : 1.32, far), between(between(.34, .92, k), .7, far), between(between(10.4, 8.4, k), tall ? 27 : 26.5, far));
      return action(PASS, { camera: { ...camera, fov: lens(38, aspect) }, virtual: [0, 22.3, 130, 1], ink: measures(t), centre: between([0, .3, 22.4], [0, .3, 14], far), radius: between(6.4, 13, far) });
    },
    tags(t) { const { jad, viola, daniele } = FACTS, mid = (a, b) => between(level(a), level(b), .5); return [tag('d', mid(daniele.pelvis, jad.pelvis), `${metres(FACTS.friend)} m`, 'white', ramp(t, .6, .9) * (1 - ramp(t, 2.6, 3))), tag('e', mid(jad.pelvis, viola.pelvis), `${metres(FACTS.girl)} m`, 'lime', ramp(t, 1.4, 1.7)), tag('f', [jad.pelvis[0], .1, 11.5], `${metres(FACTS.shore)} m`, 'red', ramp(t, 3.7, 4))]; } },
  { id: 'numeri', span: 5.4, wipe: true, stats: true, e: t => 14.2 + t * .15, say: [[.3, 2.4, 'Guardiamo i numeri.'], [2.8, 5.2, 'Come nuotatore, niente da dire.', 'b']],
    paint(t, { aspect }) { const e = this.e(t), him = where(e), eye = [between(2.2, 1.9, t / 5.4), .92, -7.2], k = part(t, 0, 5.4); return action(e, { camera: { eye, look: add(him, [aspect < 1 ? .05 : -.62, .32 + .2 * ramp(e, 14.2, 14.5), 0]), fov: lens(between(19, 23, k), aspect, .55), shift: [0, aspect < 1 ? .42 : 0], focus: [long(sub(him, eye)), .7, 1] }, centre: him, radius: 3.4 }); } },
  { id: 'arbitro', span: 4.6, wipe: true, third: [.5, 4.5, 'Daniele Nicolia', 'Arbitro, sezione di Induno Olona.\nÈ lo stesso che ha detto «Provaci»'], say: [[.1, 1.6, 'L’arbitro va al monitor!'], [1.75, 3.2, 'Arbitro, gli occhiali!', 'folla'], [3.4, 4.5, 'Li ha già.', 'b']],
    paint(t, { aspect }) { const daniele = arriving(t * .62), k = smooth(part(t, 0, 4)), camera = held({ eye: between([-4.5, 1.25, -4.6], [-4.75, 1.62, -5.6], k), look: add(daniele.joints.chest, [0, .3, 0]), fov: lens(between(40, 36, k), aspect, .5), focus: [long(sub(daniele.joints.chest, [-4.6, 1.4, -5])), 1.2, .6] }, t, 1.4); return court(t, [daniele], camera, { centre: daniele.joints.pelvis, radius: 3.4 }); } },
  { id: 'monitor', span: 3.6, monitor: t => 7.2 + t * .5, say: [[.2, 2.4, 'Adesso decide lui.']],
    paint(t, { aspect }) {
      const daniele = watching(t + 3), { middle, front } = screenAt(), k = part(t, 1.0, 3.45), f = lens(36, aspect, .5), close = .444 / 2 / Math.tan(f / 2) * Math.min(1, 1.7 / aspect), last = add(middle, times(front, close));
      const eye = path([[-1.75, 2.05, -4.75], [-1.95, 2.05, -5.0], [-2.62, 1.86, -6.25], last], smooth(k)), aim = between([-3.3, 1.62, -7.0], middle, smooth(part(k, .1, .85)));
      return court(t, [daniele], { eye, look: aim, fov: f, near: .04 }, { centre: [-3.3, 1, -7], radius: 3.2 });
    } },
];
let begin = 0;
for (const shot of FILM) { shot.from = begin; begin += shot.span; }
export const LONG = begin;

// ---------- The sentence ----------
export const VERDICTS = {
  red: { colour: [1.25, .02, .015], card: 'rosso', words: [[ACT.speak, 7.1, 'Dopo revisione, confermo la decisione.', 'arbitro'], [7.3, 8.95, 'Mancanza di palle.', 'arbitro'], [9.25, 11.3, 'Cartellino rosso per Taljabini.', 'arbitro'], [11.5, 13.9, 'Rosso diretto! E ci sta tutto.']], head: 'Espulso', note: 'Mancanza di palle' },
  yellow: { colour: [1.2, .78, .01], card: 'giallo', words: [[ACT.speak, 7.1, 'Dopo revisione, cambio la decisione.', 'arbitro'], [7.3, 8.95, 'Ha simulato: si è tuffato.', 'arbitro'], [9.25, 11.3, 'Cartellino giallo per Taljabini.', 'arbitro'], [11.5, 13.9, 'Se la cava. Viola no, sta ancora salutando.', 'b']], head: 'Ammonito', note: 'Simulazione: si è tuffato' },
  again: { colour: null, card: 'da ripetere', words: [[ACT.speak, 7.1, 'Dopo revisione, l’azione è da ripetere.', 'arbitro'], [7.3, 8.95, 'Viola è ancora lì.', 'arbitro'], [9.25, 11.3, 'Taljabini, torna in canoa.', 'arbitro'], [11.5, 13.9, 'Per lui è peggio del rosso.', 'b']], head: 'Si ripete', note: 'Taljabini torna in canoa' },
};
const JUDGED = ACT.end;
export const sentence = (kind, t, { aspect }) => {
  const { colour } = VERDICTS[kind], daniele = referee(t, { colour, point: kind === 'again' }), jad = accused(t, kind), people = [daniele, jad], chest = daniele.joints.chest, tall = aspect < 1;
  let camera, extra = {};
  if (t < ACT.stop - .05) camera = held({ eye: between([.55, 1.2, -1.75], [.75, 1.35, -1.9], t / 2.3), look: add(chest, [0, .22, 0]), fov: lens(between(40, 37, t / 2.3), aspect, .5) }, t, 1.6);
  else if (t < ACT.framed + .1) { const k = smooth(part(t, ACT.stop, ACT.framed)); camera = held({ eye: between([2.05, 1.95, -1.95], [1.75, 1.9, -2.15], k), look: [tall ? -.4 : -.3, 1.5, -4.05], fov: lens(38, aspect, .45) }, t, .7); extra.ink = drawnInAir(daniele, t); }
  else if (t < ACT.pocket - .1) { const k = part(t, ACT.framed, ACT.pocket); camera = held({ eye: between([.95, 1.82, -2.95], [.62, 1.8, -3.2], k), look: between([-.52, 1.72, -4.1], [-.52, 1.76, -4.1], k), fov: lens(29, aspect, .4), focus: [1.75, .5, .8] }, t, .8); }
  else if (t < ACT.card + .85) { const k = part(t, ACT.pocket, ACT.card + .8); camera = held({ eye: between([.95, .62, -2.7], [.85, .5, -2.75], k), look: between([-.55, 1.72, -4.1], [-.58, 2.0, -4.12], smooth(part(t, ACT.card - .4, ACT.card + .1))), fov: lens(between(44, 40, k), aspect, .45) }, t); extra.flash = .5 * bump(t, ACT.card - .02, ACT.card + .02, ACT.card + .04, ACT.card + .3); }
  else if (t < 12.9) { const k = part(t, ACT.card + .8, 12.9), low = ramp(t, ACT.fall, ACT.fall + .8), down = ramp(t, ACT.fall + 1.1, ACT.fall + 1.9), sad = kind === 'yellow' ? 0 : 1; camera = held({ eye: between([-1.0, 1.72, -5.5], [-.5, 1.3, -4.95], k), look: [1.2, 1.35 - sad * (.55 * low + .55 * down), -3.3], fov: lens(between(40, 34, k), aspect, .5) }, t, .8); }
  else { const k = smooth(part(t, 12.9, JUDGED + 3)); camera = { ...orbit([.35, between(.8, .9, k), -3.6], between(-.5, .45, k), between(.2, .34, k), between(4.4, 6.6, k)), fov: lens(38, aspect, .5) }; }
  return court(t, people, camera, { centre: [.4, .8, -3.8], radius: 3.6, ...extra });
};
// The television he draws in the air with two fingers stays there for a moment, made of light
const drawnInAir = (daniele, t) => {
  const pen = at([1.3, 1.25, .5], .95 * (1 - ramp(t, ACT.framed + .02, ACT.framed + .1))), out = [], spot = daniele.spot, corner = RECT, far = part(t, ACT.frame + .1, ACT.framed - .15) * 3, p = (x, y) => put(daniele.chest, [x, y - .02, .52]);
  for (let i = 0; i < 3 && i <= far; i++) for (const s of [1, -1]) { const a = corner[i], b = i < Math.floor(far) ? corner[i + 1] : spot, v = p(s * a[0], a[1]), w = p(s * b[0], b[1]), d = sub(w, v); if (long(d) < .004) continue; const face = point(daniele.chest, [0, 0, 1]), n = times(unit(cross(unit(d), face)), .011); out.push({ corners: four(sub(v, n), sub(w, n), add(v, n), add(w, n)), pen, style: [0, 1, 1], over: true }); }
  return out;
};
export { ACT, JUDGED };
