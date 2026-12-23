// At the end of the flight he gets out of the film, and from then on he lives on the page. He sits on its letters,
// holds on to them when the page runs, dives when he sees the sea, and can be picked up with a finger.
import { $, $$, clamp, guest, mix, part, smooth } from '../kit.js';
import * as sound from '../music.js';
import { breakout } from './breakout.js';
import * as moves from './moves.js';
import { createPuppet, REACH } from './puppet.js';

const WAIST = .95, TALL = 1.95, WEIGHT = 25; // metres, metres, metres per second squared: a bit more than on Earth, he is small
const FAST = 1500; // pixels per second: above this he has to hold on
const { abs, sin, cos, max, min, sqrt, PI, random } = Math;

export const mixed = (from, to, k) => {
  const made = {};
  for (const key in to) {
    const a = from[key] ?? to[key], b = to[key];
    made[key] = Array.isArray(b) ? b.map((limb, side) => limb.map((value, index) => mix(a[side][index] ?? value, value, k))) : key === 'wave' ? (k > .5 ? b : a) : mix(a, b, k);
  }
  return made;
};

// Where the ink of each letter begins, which is lower than the top of its box
const pen = document.createElement('canvas').getContext('2d'), range = document.createRange();
const inked = element => { range.selectNodeContents(element); return range.getBoundingClientRect(); };
const tops = element => {
  const found = [], walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === 1) {
      if (node.localName !== 'svg') continue;
      const box = node.getBoundingClientRect();
      if (box.width) found.push({ x: box.left + box.width / 2, y: box.top + scrollY, wide: box.width, foot: box.bottom + scrollY });
      continue;
    }
    const parent = node.parentElement;
    if (!node.data.trim() || parent.closest('.sr-only, svg')) continue;
    const style = getComputedStyle(parent);
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const rise = pen.measureText('x').fontBoundingBoxAscent;
    for (let index = 0; index < node.data.length; index++) {
      if (!/[\p{L}\p{N}?]/u.test(node.data[index])) continue;
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const box = range.getClientRects()[0];
      if (box?.width) found.push({ x: box.left + box.width / 2, y: box.top + rise - pen.measureText(node.data[index]).actualBoundingBoxAscent + scrollY, wide: box.width, foot: box.top + rise + scrollY });
    }
  }
  const first = min(...found.map(letter => letter.foot)); // nobody stands between two lines
  return found.filter(letter => letter.foot < first + 12);
};

const LETTERS = '.hero .own-text .title, .word, .loud, .finale h2, .object h2', EDGES = '.torch-view, .win, .tickets, .slot';
const shown = element => element.getClientRects().length > 0 && element.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false;

export const createRunaway = async () => {
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = new URL('fuga.css', import.meta.url).href;
  document.head.append(sheet);
  await new Promise(done => { sheet.onload = sheet.onerror = done; });

  const root = document.documentElement;
  const box = document.createElement('div'), grab = document.createElement('i'), note = document.createElement('p');
  box.className = 'fuga';
  box.setAttribute('aria-hidden', 'true');
  note.className = 'fuga-note';
  note.textContent = 'È scappato dal film. Prendilo.';
  let puppet = null;

  // How he is, and where: `at` is the point that holds him, on the page or on the screen
  const who = { scale: 60, pivot: 0, spin: 0, yaw: 0, flip: 0, tip: 0, size: 1.36, wet: 0, deep: 0, depth: 0, above: 0, aside: 0, grounded: 1, light: 'day', flame: 1, pose: moves.stand(0) };
  const at = { x: 0, y: 0, fixed: true };
  let want = who.pose, haste = 14, facing = 0, turning = 11, near = 1, stage = false, unseen = false, loose = 1;
  let task = { name: 'away', run: null, firm: true }, station = '', living = false, last = 0, time = 0, met = false, greeted = false;
  let told = 0, rush = 0, calm = 9, scrolled = scrollY, pointer = null, eye = null, seenEye = -9;

  const usual = () => clamp(min(innerHeight * .162, innerWidth * .27), 92, 152) / TALL;
  const room = () => who.scale * TALL;
  const wide = () => root.clientWidth;
  const sight = () => (at.fixed ? at.y : at.y - scrollY); // how far down the screen he is
  const onPage = () => { if (at.fixed) { at.y += scrollY; at.fixed = false; } };
  const onScreen = () => { if (!at.fixed) { at.y -= scrollY; at.fixed = true; } };
  // Changes the point that holds him, and leaves him where he is
  const hold = pivot => {
    const rise = (pivot - who.pivot) * who.scale;
    at.x -= sin(who.spin) * rise;
    at.y -= cos(who.spin) * rise;
    who.pivot = pivot;
  };
  const begin = (name, run, firm = false) => { guest.breath = 0; task = { name, run, firm }; };
  const near0 = value => value * .5 + .5;

  // ---------- Where he can stand ----------

  // A place stays tied to its element: if the element moves, so does he
  const tied = (element, x, y, more) => {
    const own = element.getBoundingClientRect(), dx = x - own.left, dy = y - scrollY - own.top;
    return { element, ...more, now: () => { const place = element.getBoundingClientRect(); return { x: place.left + dx, y: place.top + scrollY + dy, fixed: false }; } };
  };
  const ground = x => ({ floor: true, now: () => ({ x: clamp(x, room() * .4, wide() - room() * .4), y: innerHeight, fixed: true }) });
  // A point of a picture, also when the picture is crooked
  const within = (element, fx, fy, more) => ({ element, ...more, now: () => {
    const place = element.getBoundingClientRect(), angle = parseFloat(getComputedStyle(element.closest('.photo') || element).rotate) * PI / 180 || 0;
    const x = (fx - .5) * element.offsetWidth, y = (fy - .5) * element.offsetHeight;
    return { x: place.left + place.width / 2 + x * cos(angle) - y * sin(angle), y: place.top + scrollY + place.height / 2 + x * sin(angle) + y * cos(angle), fixed: false };
  } });

  const controls = () => $$('button, a, input, summary').map(element => element.getBoundingClientRect()).filter(({ width, bottom, top }) => width && bottom > 60 && top < innerHeight);
  const covers = (x, y, taken, tall = room()) => taken.some(({ left, right, top, bottom }) => x + tall * .24 > left && x - tall * .24 < right && y + tall * .2 > top && y - tall < bottom);
  const survey = ({ low = innerHeight - 6 } = {}) => {
    const found = [], tall = room(), side = tall * .34, taken = controls();
    const add = (element, x, y, worth, own) => { if (covers(x, y - scrollY, taken, tall)) worth -= .6; if (x > side && x < wide() - side && y - scrollY < low && y - scrollY > 40) found.push({ x, y, worth, ...own, spot: tied(element, x, y) }); };
    for (const element of $$(LETTERS)) {
      const area = element.getBoundingClientRect();
      if (area.bottom < 60 || area.top > innerHeight || !shown(element)) continue;
      const before = element.previousElementSibling, taken = before?.matches('.spelled') ? inked(before).right + side * .8 : -1;
      const all = tops(element);
      all.forEach((letter, index) => add(element, letter.x, letter.y, (letter.x > taken ? 1 : .35) + (index > all.length / 2 ? .1 : 0), { half: letter.wide / 2, letter: true }));
    }
    for (const element of $$(EDGES)) {
      const area = element.getBoundingClientRect();
      if (area.bottom < 60 || area.top > innerHeight || !shown(element)) continue;
      for (const share of [.13, .24, .77, .88]) add(element, area.left + area.width * share, area.top + scrollY, .74, { half: area.width * .06 });
    }
    return found;
  };
  const choose = (not = null) => {
    const tall = room(), top = tall + 58, me = { x: at.x, y: at.fixed ? at.y + scrollY : at.y };
    const best = survey().filter(({ y, x }) => y - scrollY > top && !(not && abs(x - not.x) < 8 && abs(y - not.y) < 8))
      .map(place => ({ ...place, score: place.worth - abs((place.y - scrollY) / innerHeight - .56) * .9 - Math.hypot(place.x - me.x, place.y - me.y) / 2600 + random() * .16 }))
      .sort((a, b) => b.score - a.score)[0];
    if (best && best.score > -.35) return best.spot;
    const taken = controls(), near = at.x < wide() / 2 ? [.1, .9, .3, .7, .5] : [.9, .1, .7, .3, .5];
    return ground(wide() * (near.find(share => !covers(clamp(share * wide(), tall * .4, wide() - tall * .4), innerHeight, taken, tall)) ?? near[0]));
  };
  const stay = spot => { const place = spot.now(); if (place.fixed) onScreen(); else onPage(); at.x = place.x; at.y = place.y; };

  // ---------- What he looks at ----------

  // The pointer when it moves, otherwise whoever is reading
  const glance = (base, weight = 1) => {
    if (!eye || time - seenEye > 5) return { ...base, turn: base.turn - who.yaw * .6 + .16 * sin(time * .45), gaze: base.gaze + .3 * sin(time * .7), nod: base.nod };
    const dx = eye.x - at.x, dy = eye.y - (sight() - (1.55 - who.pivot) * who.scale), k = weight * (1 - smooth((time - seenEye - 3.6) / 1.4));
    return { ...base, turn: base.turn + (clamp(dx / 330, -.95, .95) - who.yaw * .7) * k, nod: base.nod + clamp(dy / 420, -.42, .5) * k, gaze: clamp(dx / 210, -1, 1) * k, look: -clamp(dy / 230, -1, 1) * k, surprise: base.surprise + (Math.hypot(dx, dy) < 95 ? .35 : 0) };
  };
  const pause = function* (seconds, each) { for (let t = 0; t < seconds; t += yield) each?.(t / seconds, t); each?.(1, seconds); };

  // ---------- Getting around ----------

  // From where he is to the top of something, as high as it takes
  const leap = function* (spot, { ready = .12, sure = false, quiet = false } = {}) {
    hold(0);
    let to = spot.now();
    if (to.fixed) onScreen(); else onPage();
    // Too far away to be seen: he comes in from the edge
    const edge = to.fixed ? 0 : scrollY;
    if (at.y - edge < -room() * .2 || at.y - edge > innerHeight + room() * 1.3) { at.y = clamp(at.y, edge - room() * .2, edge + innerHeight + room() * 1.3); at.x = clamp(at.x, room() * .4, wide() - room() * .4); }
    const way = to.x - at.x;
    facing = clamp(way / 120, -1, 1) * 1.15;
    haste = 24;
    if (ready) yield* pause(ready, k => { want = moves.crouch(near0(k)); });
    const from = { x: at.x, y: at.y }, pull = WEIGHT * who.scale, over = clamp(abs(way) * .2 + room() * .3, room() * .4, room() * 1.25);
    const least = min(from.y, to.y), apex = min(least - 5, max(least - over, edge + room() * 1.04)), up = sqrt(2 * (from.y - apex) / pull), down = sqrt(2 * (to.y - apex) / pull), whole = up + down;
    const turns = whole > .86 ? 1 : 0, first = { ...to }, spun = who.spin, dip = who.flip;
    who.grounded = 0;
    if (!quiet) sound.footstep(.25);
    for (let t = 0; t < whole;) {
      t = min(whole, t + (yield));
      const k = t / whole;
      to = spot.now();
      at.x = mix(from.x, to.x, k);
      at.y = apex + pull / 2 * (t - up) ** 2 + (to.y - first.y) * k;
      who.spin = spun * (1 - smooth(k * 1.6));
      who.flip = dip * (1 - smooth(k * 2)) + turns * 2 * PI * smooth(part(k, .16, .8));
      want = k < .2 ? moves.rise() : turns && k < .74 ? moves.tuck() : k < .5 ? moves.rise() : moves.drop(time);
      haste = 17;
    }
    who.flip = who.spin = 0;
    who.grounded = 1;
    stay(spot);
    if (!quiet) sound.land(.32);
    haste = 34;
    yield* pause(sure ? .1 : .17, () => { stay(spot); want = moves.land(); });
    facing = 0;
    haste = 13;
  };

  // On the edge of something. The page moves: he keeps his balance. It stops: he sits down
  const rest = function* (spot) {
    let idle = 0, next = 6 + random() * 5, look = 0;
    const base = greeted ? 0 : 1;
    if (base) { greeted = true; yield* pause(2.1, () => { stay(spot); want = moves.hello(time, glance(moves.stand(time), .4)); haste = 12; }); }
    for (;;) {
      const passed = yield;
      stay(spot);
      const moving = abs(rush) > 90, woods = who.light === 'woods';
      idle = moving ? min(idle, .3) : idle + passed;
      if (moving) { want = glance(moves.wobble(time, clamp(abs(rush) / 900, .25, 1)), .3); haste = 12; next = max(next, idle + 4); }
      else if (idle < .95) { want = glance(moves.stand(time)); haste = 11; }
      else if (idle < 40 || (eye && time - seenEye < 4)) { want = glance(moves.sit(time)); haste = 9; }
      else { want = moves.nap(time); haste = 4; }
      if (woods && !moving) want = { ...want, ...moves.shake(time, 1), y: idle < .95 ? .8 : want.y, hands: idle < .95 ? moves.shake(time).hands : [-1, 1].map(s => [.15 * s, .5 + .012 * sin(time * 47 + s), .3, -.5, 0, .4 * s]), sway: .008 * sin(time * 43) };
      // Now and then, with nobody watching, he changes letter
      if (idle > next && idle < 38) {
        next = idle + 7 + random() * 7;
        const here = spot.now(), others = survey().filter(({ x, y, worth }) => worth > .5 && y - scrollY > room() + 58 && abs(x - here.x) > 20 && abs(x - here.x) < 330 && abs(y - here.y) < 190);
        const other = others[Math.floor(random() * others.length)];
        if (other && random() < .7) { yield* leap(other.spot); spot = other.spot; idle = .4; next = 7 + random() * 6; }
        else yield* pause(1.7, () => { stay(spot); want = moves.hello(time, glance(moves.sit(time), .3)); });
      }
      if (spot.floor && (look += passed) > .7) { look = 0; if (calm > .3) { const better = choose(); if (!better.floor) { yield* leap(better); spot = better; idle = 0; } } }
    }
  };
  const moveOn = function* (spot = choose()) {
    yield* leap(spot);
    task.name = 'rest';
    yield* rest(spot);
  };

  // The page runs: he grabs one of the seven letters of his name, up in the bar, and flies like a flag
  const cling = function* () {
    onScreen();
    at.y = clamp(at.y, -room() * .3, innerHeight + room());
    hold(moves.GRIP);
    const letters = $$('.spell a i').filter(shown).map(letter => letter.getBoundingClientRect()).sort((a, b) => abs(a.left - at.x) - abs(b.left - at.x));
    const own = letters[Math.min(letters.length - 1, Math.floor(random() * 3))];
    const grip = own ? { x: own.left + own.width / 2, y: own.top + own.height * .7 } : { x: clamp(at.x, 80, wide() - 80), y: 40 };
    const from = { x: at.x, y: at.y }, spun = who.spin, dip = who.flip;
    who.grounded = 0;
    haste = 26;
    facing = 0;
    sound.hop();
    yield* pause(.24, k => { const t = smooth(min(1, k * 1.12)); at.x = mix(from.x, grip.x, t); at.y = mix(from.y, grip.y, t); who.spin = spun * (1 - t); who.flip = dip * (1 - t); want = moves.rise(); });
    who.flip = 0;
    sound.tick(.8, .5);
    const side = grip.x < wide() / 2 ? -1 : 1;
    let speed = 0, slow = 0;
    while (slow < .3) {
      const passed = yield;
      Object.assign(at, grip);
      const wind = clamp(abs(rush) / 3000), wanted = rush > 0 ? side * 1.34 * smooth(wind * 1.5) : 0;
      speed += ((wanted - who.spin) * (34 + 90 * wind) - speed * (4 + 6 * wind) + wind * 34 * sin(time * 15)) * passed;
      who.spin += speed * passed;
      want = mixed(moves.hang(time, .7), moves.flag(time, max(.35, wind)), smooth(wind * 2.4));
      haste = 22;
      slow = abs(rush) < 260 ? slow + passed : 0;
    }
    sound.tick(.5, .8);
    station = around();
    task.name = station || 'leap';
    yield* station ? ACTS[station]() : moveOn();
  };

  // ---------- The sea ----------

  const beach = $('#agosto'), offshore = $('.offshore');
  const stir = (x, y, kind) => beach.dispatchEvent(new PointerEvent(kind, { clientX: x, clientY: y - scrollY })); // the water answers to anything that touches it
  const spray = (x, y, strong = 1) => {
    stir(x, y, 'pointerdown');
    sound.splash(.75 * strong);
    for (let index = 0; index < 15 * strong; index++) {
      const drop = document.createElement('i'), angle = random() * 2 * PI, far = (24 + random() * 62) * strong, size = 3 + random() * 6, high = 14 + random() * 46;
      const across = clamp(cos(angle) * far, 6 - x, wide() - x - 6);
      drop.className = 'fuga-drop';
      drop.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
      document.body.append(drop);
      drop.animate([{ transform: 'translate(-50%, -50%) scale(.5)', opacity: 1 }, { transform: `translate(${across * .55}px, ${sin(angle) * far * .4 - high}px) scale(1)`, opacity: 1, offset: .42, easing: 'ease-in' }, { transform: `translate(${across}px, ${sin(angle) * far * .7}px) scale(.35)`, opacity: 0 }], { duration: 460 + random() * 360, easing: 'ease-out' }).finished.then(() => drop.remove(), () => drop.remove());
    }
  };
  const seaside = () => { const area = offshore.getBoundingClientRect(); return { top: area.top + scrollY - 30, bottom: area.bottom + scrollY }; };
  const bathe = function* (here = null) {
    const lane = () => { const x = wide() * (wide() < 700 ? .1 : .13); return at.x < wide() / 2 ? x : wide() - x; };
    const depth = () => { const { top, bottom } = seaside(); return clamp(scrollY + innerHeight * .6, top + room() * .8, bottom - room() * .7); };
    if (!here) {
      // A dive, head first
      hold(0);
      onPage();
      const goal = { x: lane(), y: depth() }, way = goal.x - at.x;
      at.y = clamp(at.y, scrollY - room() * .2, scrollY + innerHeight + room());
      facing = way < 0 ? -1.25 : 1.25;
      haste = 22;
      yield* pause(.2, k => { want = moves.crouch(near0(k)); });
      hold(WAIST);
      who.grounded = 0;
      const from = { x: at.x, y: at.y }, pull = WEIGHT * who.scale, least = min(from.y, goal.y), apex = min(least - 5, max(least - room() * .75, scrollY + room() * .56)), up = sqrt(2 * (from.y - apex) / pull), whole = up + sqrt(2 * (goal.y - apex) / pull), spun = who.spin;
      sound.hop();
      for (let t = 0; t < whole;) {
        t = min(whole, t + (yield));
        const k = t / whole;
        at.x = mix(from.x, goal.x, k);
        at.y = apex + pull / 2 * (t - up) ** 2;
        who.spin = spun * (1 - k);
        who.flip = 2.75 * smooth(part(k, .3, .95));
        want = k < .3 ? moves.rise() : moves.dive();
        haste = 15;
      }
    }
    spray(at.x, at.y, 1.25);
    who.wet = who.deep = 1;
    who.light = 'sea';
    who.flip = 0;
    facing = who.yaw = 0;
    yield* pause(.8, k => { who.deep = 1 - smooth(part(k, .35, 1)); who.spin = .5 * sin(k * 3); want = moves.float(time); haste = 30; who.pose = want; });
    who.deep = 0;
    sound.splash(.3);
    let seat = { x: at.x, y: at.y }, stroke = 0, speed = 0, drift = 0;
    for (;;) {
      const passed = yield, goal = { x: lane(), y: depth() }, dx = goal.x - at.x, dy = goal.y - at.y, far = Math.hypot(dx, dy);
      const chase = speed > 0 ? far > 26 : far > innerHeight * .2;
      if (chase) {
        speed = min(speed + passed * 900, clamp(far * 2.6, 70, 560));
        at.x += dx / far * speed * passed;
        at.y += dy / far * speed * passed;
        const wanted = Math.atan2(-dx, -dy); // head first
        let off = (wanted - who.spin) % (2 * PI);
        if (off > PI) off -= 2 * PI; else if (off < -PI) off += 2 * PI;
        who.spin += off * (1 - Math.exp(-passed * 7));
        facing = PI;
        turning = 9;
        want = moves.crawl(time);
        haste = 20;
        seat = { x: at.x, y: at.y };
        drift = 0;
        if ((stroke += passed) > .3) { stroke = 0; stir(at.x + (random() - .5) * 26, at.y, 'pointermove'); if (random() < .4) sound.splash(.12); }
      } else {
        // On his back, hands behind his head
        speed = 0;
        drift += passed;
        const k = smooth(drift / 1.5);
        at.x = seat.x + k * (sin(time * .37) - sin((time - drift) * .37)) * room() * .16;
        at.y = seat.y + k * sin(drift * .52) * room() * .09;
        who.spin += (.34 * sin(time * .29) - ((who.spin + PI) % (2 * PI) + 2 * PI) % (2 * PI) + PI) * (1 - Math.exp(-passed * 1.6));
        facing = 0;
        turning = 5;
        want = glance(moves.float(time), .5);
        haste = 6;
        if ((stroke += passed) > 1.7) { stroke = 0; stir(at.x + (random() - .5) * 20, at.y + (random() - .5) * 20, 'pointermove'); }
      }
      onPage();
      const { top, bottom } = seaside();
      who.depth = smooth(part((at.y - top) / (bottom - top), .16, .52));
    }
  };
  const dryOff = () => { if (who.wet > .5) spray(at.x, at.fixed ? at.y + scrollY : at.y, .8); who.wet = who.deep = 0; turning = 11; };

  // ---------- The graduation: he studies his own face, then tries to do it ----------

  const mimic = function* () {
    const spot = within($('.b-laurel .photo-view'), wide() < 700 ? .17 : .1, 1.012);
    near = wide() < 700 ? 1.25 : 1.5;
    yield* leap(spot, { sure: true });
    const study = () => { stay(spot); facing = .5; want = { ...moves.stand(time), turn: .2, nod: -.55, gaze: .3, look: .7, smile: .1, surprise: .3, tilt: .1 }; haste = 11; };
    const face = (own, more) => (k, t) => { stay(spot); facing = 0; want = { ...moves.stand(time), ...own, ...more?.(k, t) }; haste = 13; };
    yield* pause(1.5, study);
    yield* pause(1.1, face({ smile: 1, open: .75, surprise: .4, tilt: -.08 })); // no
    yield* pause(.9, study);
    yield* pause(1, face({ smile: -1, open: .3, surprise: 1, tilt: .1 })); // not that either
    yield* pause(1.1, study);
    yield* pause(1.9, face(moves.SERIOUS, k => ({ sway: k > .55 ? .012 * sin(time * 50) * k : 0, smile: k > .55 ? mix(-.3, .25, (k - .55) * 2) : -.3 }))); // almost
    sound.puff();
    yield* pause(1.5, face({ smile: 1, open: .9, sleep: .85, nod: -.25 }, () => ({ bob: .035 * abs(sin(time * 13)), lean: .1 * sin(time * 13), hands: [-1, 1].map(s => [.17 * s, 1.02, .24, 0, 0, 0]) })));
    yield* pause(1, study);
    for (;;) { yield* pause(9, face(moves.SERIOUS)); yield* pause(1.2, study); } // and there it is
  };

  // ---------- The candles: he tries on his own ----------

  const party = $('#eccoci');
  const blow = function* () {
    const spot = within($('.cake'), .655, .705), out = () => party.classList.contains('is-blown');
    near = 1;
    yield* leap(spot, { sure: true });
    const pose = (own, rate = 12) => { stay(spot); facing = -1.05; haste = rate; want = { ...moves.stand(time), ...own }; };
    const puff = function* (breath, seconds) {
      yield* pause(.85, k => { pose({ lean: -.22 * smooth(k), nod: -.2, smile: -.6, open: .12 + .3 * k, surprise: .5, y: .834, bob: .03 * k, hands: [-1, 1].map(s => [.42 * s, .98, -.06, 0, 0, .3 * s]) }); });
      sound.puff();
      yield* pause(seconds, k => { const force = smooth(k * 7) * (1 - smooth(part(k, .72, 1))); guest.breath = -breath * force * (1 + .16 * sin(time * 34)); pose({ lean: .34, nod: .02, smile: -1, open: .42, sleep: .35, sway: .008 * sin(time * 40), hands: [-1, 1].map(s => [.4 * s, .82, -.24, 0, 0, .3 * s]) }, 16); });
      guest.breath = 0;
    };
    const tired = () => pose({ y: .7, lean: .62, nod: -.32, smile: -.1, open: .5 + .2 * sin(time * 9), sleep: .3, bob: .02 * sin(time * 9), hands: [-1, 1].map(s => [.17 * s, .62, .3, 0, 0, 0]) });
    let tries = 0, was = out();
    for (;;) {
      if (out() !== was) {
        was = out();
        if (was) { yield* pause(1.7, () => { stay(spot); facing = 0; haste = 20; want = moves.cheer(time); }); continue; }
        yield* pause(1.1, () => pose({ ...moves.flail(time), y: .834, feet: moves.stand(time).feet }, 20)); // they light up again
        tries = 3;
        continue;
      }
      if (out()) { stay(spot); facing = 0; want = glance(moves.sit(time)); haste = 9; yield; continue; }
      if (tries < 3) {
        yield* pause(.7, () => pose({ nod: .1, smile: .6, look: .1 }));
        if (out()) continue;
        yield* puff(.5 + .16 * tries, .75 + .3 * tries);
        if (out()) continue;
        if (tries < 2) yield* pause(.9, () => pose({ surprise: .9, smile: -.3, tilt: .15 })); // still there
        else yield* pause(2.2, tired);
        tries += 1;
        continue;
      }
      // Out of breath. He looks at whoever is reading: it takes two
      yield* pause(1.6, () => { stay(spot); facing = 0; haste = 9; want = moves.hello(time, { ...moves.stand(time), smile: .7 }); });
      yield* pause(6, () => { if (out() === was) { stay(spot); facing = 0; haste = 8; want = glance(moves.sit(time)); } });
    }
  };

  const ACTS = { sea: bathe, laurel: mimic, cake: blow };
  const around = () => {
    const high = innerHeight, sea = beach.getBoundingClientRect(), tall = usual() * TALL;
    if (sea.top < high && sea.bottom > 0) {
      const area = offshore.getBoundingClientRect(), from = max(0, area.top - 40), to = min(high, area.bottom);
      if (to - from > high * .42) return 'sea';
    }
    const photo = $('.b-laurel .photo-view').getBoundingClientRect();
    if (photo.bottom > high * .5 && photo.bottom < high + 2 && photo.top < high * .5) return 'laurel';
    const cake = $('.cake').getBoundingClientRect(), foot = cake.top + cake.height * .705;
    if (foot > tall + 62 && foot < high - 30) return 'cake';
    return '';
  };

  // ---------- Between two fingers ----------

  const drag = function* () {
    dryOff();
    near = 1;
    hold(moves.SCRUFF);
    who.grounded = 0;
    facing = 0;
    let speed = 0, before = { x: at.x, v: 0 }, panic = 1, held = 0;
    const from = { x: at.x, y: sight() };
    sound.boing(1.25);
    while (pointer) {
      const passed = max(.001, yield), k = smooth(held / .12);
      held += passed;
      at.x = mix(from.x, pointer.x, k);
      at.y = mix(from.y, pointer.y + 6, k) + (at.fixed ? 0 : scrollY);
      const v = (at.x - before.x) / passed, push = clamp((v - before.v) / passed / who.scale, -90, 90);
      before = { x: at.x, v };
      speed += (-WEIGHT * sin(who.spin) - push * cos(who.spin) * .8 - speed * 1.7) * passed;
      who.spin = clamp(who.spin + speed * passed, -2.6, 2.6);
      who.flip *= 1 - min(1, passed * 14);
      panic = clamp(panic - passed * .55 + abs(speed) * passed * .22);
      want = moves.dangle(time, panic);
      haste = 20;
    }
  };
  // Let go, or thrown: he lands on the first thing below him
  const fall = function* (vx = 0, vy = 0) {
    hold(WAIST);
    onPage();
    const places = survey({ low: innerHeight + 400 }).map(({ x, y, half, spot }) => ({ x, y, half: half + 9, spot })), pull = WEIGHT * who.scale;
    const whirl = clamp(-vx / 170, -8, 8), long = abs(vx) + abs(vy) > 500;
    let feet = at.y + WAIST * who.scale, t = 0;
    for (;;) {
      const passed = yield;
      t += passed;
      vy += pull * passed;
      at.x += vx * passed;
      at.y += vy * passed;
      const side = room() * .24;
      if (at.x < side || at.x > wide() - side) { at.x = clamp(at.x, side, wide() - side); vx *= -.5; sound.land(.7); } // the edges of the screen are hard
      if (vy < 0 && at.y - scrollY < room() * .5) { at.y = scrollY + room() * .5; vy *= -.28; sound.land(.8); }
      who.spin = long ? who.spin + whirl * passed : who.spin * (1 - min(1, passed * 7));
      want = t < .16 && !long ? moves.drop(time) : moves.flail(time);
      haste = 18;
      const was = feet;
      feet = at.y + WAIST * who.scale;
      const { top, bottom } = seaside();
      if (t > .24 && vy > 0 && at.y > top && at.y < bottom) { station = 'sea'; begin('sea', bathe(true)); return; }
      const under = vy > 0 && places.filter(({ x, y, half }) => was <= y + 2 && feet >= y && abs(at.x - x) < half).sort((a, b) => a.y - b.y)[0];
      const down = feet - scrollY >= innerHeight;
      if (!under && !down) continue;
      const spot = under ? under.spot : ground(at.x);
      who.spin = ((who.spin + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI;
      hold(0);
      const spun = who.spin, dip = who.flip, place = { x: at.x };
      who.grounded = 1;
      sound.land(clamp(vy / 1500, .3, 1));
      haste = 30;
      yield* pause(.24, k => { stay(spot); at.x = mix(place.x, at.x, smooth(k)); who.spin = spun * (1 - smooth(k * 1.4)); who.flip = dip * (1 - smooth(k)); want = moves.land(); });
      who.spin = who.flip = 0;
      station = around(); // he was put there: he stays there, as long as it can be seen
      task = { ...task, name: 'rest', firm: false };
      yield* rest(spot);
    }
  };

  grab.addEventListener('pointerdown', event => {
    if (event.button || !['rest', 'leap', 'sea', 'laurel', 'cake', 'cling', 'fall'].includes(task.name)) return;
    event.preventDefault();
    event.stopPropagation();
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, from: { x: event.clientX, y: event.clientY }, when: performance.now(), trail: [] };
    told = 9;
    box.classList.add('is-held');
    root.classList.add('has-hands-full');
    begin('drag', drag(), true);
  });
  addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' || pointer) { eye = { x: event.clientX, y: event.clientY }; seenEye = time; }
    if (pointer?.id !== event.pointerId) return;
    Object.assign(pointer, { x: event.clientX, y: event.clientY });
    pointer.trail.push({ x: event.clientX, y: event.clientY, when: performance.now() });
    if (pointer.trail.length > 12) pointer.trail.shift();
  }, { passive: true });
  const release = event => {
    if (pointer?.id !== event.pointerId) return;
    const now = performance.now(), recent = pointer.trail.filter(({ when }) => now - when < 90), first = recent[0], span = first ? max(16, now - first.when) / 1000 : 1;
    const vx = first ? clamp((pointer.x - first.x) / span, -2600, 2600) : 0, vy = first ? clamp((pointer.y - first.y) / span, -2200, 2200) : 0;
    pointer = null;
    box.classList.remove('is-held');
    root.classList.remove('has-hands-full');
    begin('fall', fall(vx, vy), true);
  };
  ['pointerup', 'pointercancel'].forEach(name => addEventListener(name, release));

  // ---------- The end of the page takes him with it ----------

  const doom = function* (screen) {
    onScreen();
    hold(0);
    // First he hears it, then he sees it
    yield* pause(1.1, () => { want = { ...moves.stand(time), turn: .9 * sin(time * 5), nod: -.25, surprise: 1, smile: -.4, open: .3 }; haste = 14; });
    yield* pause(2.06, () => { facing = 1.2 * Math.sign(sin(time * 7)); want = moves.walk(time * 5.6, 1); want.surprise = 1; want.smile = -.6; want.open = .8; haste = 30; });
    hold(WAIST);
    who.grounded = 0;
    const way = at.x < wide() / 2 ? 1 : -1;
    let vx = way * 130, vy = -820;
    for (let t = 0; at.y < innerHeight + room() * 1.5;) {
      const passed = yield;
      t += passed;
      const slow = t > .1 && t < 1.25 ? .1 : 1; // he hangs in the air with the pieces
      vy += WEIGHT * who.scale * passed * slow;
      at.x += vx * passed * slow;
      at.y += vy * passed * slow;
      who.spin -= way * 5.2 * passed * slow;
      want = moves.flail(time * (slow < 1 ? .3 : 1));
      haste = 20;
    }
    box.classList.add('is-away');
    while (screen.isConnected) yield;
  };
  new MutationObserver(records => {
    for (const { addedNodes, removedNodes } of records) {
      for (const node of addedNodes) if (living && node.classList?.contains('ending')) {
        new MutationObserver((_, watcher) => {
          if (!node.classList.contains('is-on')) return;
          watcher.disconnect();
          if (!living) return;
          pointer = null;
          node.append(box);
          dryOff();
          who.light = 'day';
          if (node.classList.contains('is-soft')) { begin('away', null, true); box.classList.add('is-away'); } else begin('doom', doom(node), true);
        }).observe(node, { attributeFilter: ['class'] });
      }
      // The page is whole again, and he comes back with it
      for (const node of removedNodes) if (living && node.classList?.contains('ending')) {
        document.body.append(box);
        box.classList.remove('is-away');
        Object.assign(at, { x: wide() * (random() < .5 ? .2 : .8), y: -room() * .2, fixed: true });
        Object.assign(who, { spin: 0, flip: 0, pivot: 0 });
        station = '';
        begin('leap', moveOn());
      }
    }
  }).observe(document.body, { childList: true });

  // ---------- Every frame ----------

  const decide = () => {
    if (task.firm) return;
    if (abs(rush) > FAST && task.name !== 'cling') { dryOff(); near = 1; begin('cling', cling()); return; }
    if (task.name === 'cling' || task.name === 'leap') return;
    const place = around();
    if (calm > .12 && place !== station) {
      const wet = who.wet > .5;
      dryOff();
      station = place;
      near = 1;
      begin(place || 'leap', place ? ACTS[place]() : moveOn());
      if (wet) sound.splash(.4);
      return;
    }
    const high = sight();
    if (task.name === 'rest' && (high < room() * .9 + 40 || high > innerHeight + 6)) begin('leap', moveOn());
  };
  const LIT = [['.till-band', 'dark'], ['.finale', 'dark'], ['.b-candles', 'candles'], ['.b-laurel', 'day'], ['.b-spain', 'day'], ['.b-workshop', 'dark'], ['.b-startup', 'day'], ['.beach', 'day'], ['.run', 'woods'], ['.b-mountain', 'woods']].map(([name, light]) => [$(name), light]);
  let lookedUp = 0, lost = -9;
  const pass = now => {
    if (!living) return;
    requestAnimationFrame(pass);
    const passed = clamp((now - last) / 1000, 0, .05);
    last = now;
    if (!passed || beach.classList.contains('is-halted')) { scrolled = scrollY; return; } // the referee has stopped play for him too
    time += passed;
    const speed = (scrollY - scrolled) / passed;
    scrolled = scrollY;
    rush += (clamp(speed, -9000, 9000) - rush) * (1 - Math.exp(-passed * 13));
    calm = abs(rush) < 60 ? calm + passed : 0;
    decide();
    try { task.run?.next(passed); } catch (error) {
      console.warn(error);
      living = false;
      box.remove();
      task.failed?.();
      return;
    }

    const k = 1 - Math.exp(-passed * haste);
    who.pose = mixed(who.pose, want, k);
    who.yaw += (facing - who.yaw) * (1 - Math.exp(-passed * turning));
    if (!stage) {
      const goal = usual() * near, next = who.scale + (goal - who.scale) * (1 - Math.exp(-passed * 5));
      who.scale = abs(goal - next) < .05 ? goal : next;
    }
    if (time - lookedUp > .2 && !stage && who.wet < .5 && task.name !== 'doom') {
      lookedUp = time;
      who.light = LIT.find(([band]) => band.getBoundingClientRect().top <= sight() + 2)?.[1] || 'day';
    }
    if (who.light === 'candles') who.flame = parseFloat(party.style.getPropertyValue('--flame')) || 0;
    const high = sight();
    who.above += ((high / innerHeight - .3) * .34 * (1 - who.wet) * loose - who.above) * k;
    who.aside = -(at.x / wide() - .5) * .34 * (1 - who.wet) * loose;
    const sign = met && told < 6.5 && task.name === 'rest' && calm > .2;
    if (sign) told += passed;
    note.classList.toggle('is-on', sign);
    note.classList.toggle('is-light', ['dark', 'woods', 'candles'].includes(who.light));
    if (puppet.lost()) { if (time - lost > 2) { lost = time; try { wake(); } catch { living = false; box.remove(); } } return; }
    if (!unseen) paint(passed);
  };
  const paint = passed => {
    if (stage) {
      box.style.transform = '';
      puppet.draw(who, { width: wide(), height: innerHeight, x: at.x, y: at.y }, time, passed);
      return;
    }
    const span = Math.ceil(max(who.scale, usual() * near) * REACH / 20) * 40, still = task.name === 'rest' && calm > .4;
    // His picture never sticks out at the side, or on a phone the whole page would become wider
    const x = clamp(at.x - span / 2, 0, max(0, wide() - span)), y = at.y - span / 2, dot = devicePixelRatio || 1, inside = at.x - x;
    box.classList.toggle('is-fixed', at.fixed);
    box.style.transform = still ? `translate3d(${Math.round(x * dot) / dot}px, ${Math.round(y * dot) / dot}px, 0)` : `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    puppet.draw(who, { width: span, height: span, x: inside, y: span / 2 }, time, passed);
    // Where a finger can take him
    const middle = who.pose.y + mix(.32, .12, clamp((who.pose.y - .11) / .72)), rise = (middle - who.pivot) * who.scale, half = span / 2;
    grab.style.cssText = `width:${(who.scale * .84).toFixed(1)}px;height:${(who.scale * mix(1.6, 1.98, clamp((who.pose.y - .11) / .72))).toFixed(1)}px;transform:translate(${(inside - sin(who.spin) * rise).toFixed(1)}px, ${(half - cos(who.spin) * rise).toFixed(1)}px) translate(-50%, -50%) rotate(${(-who.spin).toFixed(3)}rad)`;
    if (told > 7 && note.isConnected && !note.classList.contains('is-on')) note.hidden = true;
    if (!met || note.hidden) return;
    const reach = (note.offsetWidth || 220) / 2 + 10;
    note.style.transform = `translate(${(clamp(at.x, reach, wide() - reach) - x).toFixed(1)}px, ${(half - (who.pose.y + 1.24) * who.scale).toFixed(1)}px) translate(-50%, -100%)`;
  };

  const wake = () => {
    if (puppet?.lost()) { puppet.canvas.remove(); puppet = null; }
    puppet ??= createPuppet();
    if (!box.contains(puppet.canvas)) box.append(puppet.canvas, note, grab);
  };
  const live = () => { if (living) return; living = true; last = performance.now(); scrolled = scrollY; rush = 0; requestAnimationFrame(pass); };
  addEventListener('resize', () => { if (living && task.name === 'rest') begin('leap', moveOn()); });

  // What the film's end can do with him
  const kit = { who, at, box, moves, sound, mixed, pause, hold, usual, room, stir,
    want: (pose, rate) => { want = pose; if (rate) haste = rate; }, face: (angle, rate = 11) => { facing = angle; turning = rate; },
    stage: on => { stage = on; box.classList.toggle('is-stage', on); }, time: () => time, glance,
    unseen: on => { unseen = on; box.classList.toggle('is-away', on); }, tilt: on => { loose = on; if (!on) who.above = who.aside = 0; } };

  return {
    // The film starts again: he is back on board
    board() {
      pointer = null;
      living = false;
      begin('away', null, true);
      box.remove();
    },
    warm() { try { wake(); puppet.draw(who, { width: 60, height: 60, x: 30, y: 30 }, 0, 0); } catch { puppet = null; } },
    escape(film) {
      try { wake(); } catch { film.land(); return Promise.resolve(); }
      kit.unseen(true);
      film.dialog.append(box);
      return new Promise(done => {
        at.fixed = true;
        begin('breakout', breakout(kit, film, done), true);
        task.failed = () => { film.land(); done(); };
        live();
      });
    },
    // The film has closed. If he got out, he is still here
    free(anyway = false) {
      if (task.name !== 'breakout' && !greeted && !anyway) return;
      try { wake(); } catch { return; }
      kit.stage(false);
      kit.unseen(false);
      kit.tilt(1);
      document.body.append(box);
      if (task.name !== 'breakout') Object.assign(at, { x: wide() * .7, y: -room() * .2, fixed: true });
      hold(0);
      near = 1;
      station = '';
      Object.assign(who, { size: 1.36, wet: 0, deep: 0 });
      begin('leap', moveOn());
      live();
      met = true;
    },
    // For my own tests: where he is and what he is doing
    now: () => ({ task: task.name, station, x: at.x, y: at.y, sight: sight(), fixed: at.fixed, scale: who.scale, rush, wet: who.wet, spin: who.spin }),
  };
};
