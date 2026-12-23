// The last seconds of the flight. He notices the buttons of the film, and uses them to get out of it.
import { $, clamp, mix, part, smooth } from '../kit.js';

const { sin, PI, hypot, atan2, max } = Math;

// Something that gives way under his weight, and comes back
const spring = (stiff, soft, show) => {
  let bend = 0, speed = 0;
  return { push: value => { speed += value; }, step: (passed, load = 0) => { speed += (load - bend * stiff - speed * soft) * passed; bend += speed * passed; show(bend); return bend; } };
};

export const breakout = function* (him, film, done) {
  const { who, at, moves, sound, mixed, pause, hold, usual } = him, { dialog, acting, end } = film;
  const exit = $('.dn-exit', dialog), tools = $('.dn-tools', dialog), route = $('.dn-route', dialog), line = $('.dn-route i', dialog), plane = $('.dn-route svg', dialog);
  const wide = () => dialog.clientWidth, high = () => dialog.clientHeight;
  dialog.classList.add('dn-escape');

  // ---------- Still in the film ----------

  him.unseen(true);
  let mine = 0;
  acting.pose = own => (mine ? mixed(own, who.pose, mine) : own);
  who.pose = moves.hello(him.time(), moves.stand(him.time()));
  const stand = own => ({ ...moves.stand(him.time()), ...own });
  const corner = { turn: .62, nod: -.4, gaze: .95, look: .8 };
  yield* pause(.45, k => { mine = smooth(k); him.want(stand({ smile: .7 }), 9); });
  exit.classList.add('dn-eyed');
  sound.tick(.7, 1.7);
  yield* pause(.8, () => him.want(stand({ ...corner, surprise: 1, smile: .05, open: .3 }), 13)); // what is that
  yield* pause(.62, k => him.want(stand({ turn: -.05, nod: .06, surprise: k > .4 ? .9 : .3, smile: .9, tilt: -.1, look: .1 }), 12)); // are you thinking what I am thinking
  yield* pause(.3, () => him.want(stand({ ...corner, surprise: .3, smile: 1 }), 14));
  yield* pause(.26, k => him.want({ ...moves.crouch(smooth(k)), turn: .5, nod: -.5, look: .7 }, 20));

  // ---------- Out of the picture ----------

  const [foot, crown] = acting.marks.map(({ x, y }) => ({ x: x * wide(), y: y * high() }));
  Object.assign(at, foot, { fixed: true });
  Object.assign(who, { scale: hypot(crown.x - foot.x, crown.y - foot.y) / 1.8, size: 1, yaw: acting.yaw, spin: -atan2(crown.x - foot.x, foot.y - crown.y), flip: 0, pivot: 0, grounded: 0, light: 'film', wet: 0 });
  him.tilt(0);
  him.unseen(false);
  him.stage(true);
  acting.away = true;
  film.seek(end);

  const small = usual() * 1.34; // a little bigger than on the page: the film has more air around him
  const button = () => { const own = exit.getBoundingClientRect(); return { x: own.left + own.width / 2, y: own.top + own.height * .66 }; };
  const pill = spring(210, 5.5, bend => { tools.style.transform = `translateY(${(bend * .5).toFixed(2)}px) rotate(${bend.toFixed(2)}deg)`; });
  const rope = spring(330, 6.5, bend => { route.style.transform = `translateY(${bend.toFixed(2)}px)`; });
  let from = { x: at.x, y: at.y, scale: who.scale, spin: who.spin };
  sound.hop();
  him.face(.9);
  yield* pause(.8, k => {
    const goal = button(), size = smooth(k * 1.08);
    who.scale = mix(from.scale, small, size);
    who.size = mix(1, 1.36, size);
    who.spin = from.spin * (1 - k);
    who.light = k > .12 ? 'day' : 'film';
    at.x = mix(from.x, goal.x, k);
    at.y = mix(from.y, goal.y + moves.GRIP * small, k) - sin(k * PI) * high() * .16;
    who.flip = 2 * PI * smooth(part(k, .14, .78));
    him.want(k < .16 ? moves.rise() : k < .72 ? moves.tuck() : moves.hang(him.time(), 1), 20);
  });
  who.flip = 0;

  // ---------- Hanging from the button that closes the film ----------

  hold(moves.GRIP);
  him.face(0);
  pill.push(120);
  sound.knock(.7);
  sound.boing(.8);
  let last = 0;
  const dangling = (t, own) => { const passed = max(0, t - last); last = t; pill.step(passed, 900); Object.assign(at, button()); who.spin = .2 * sin(t * 5.2) * Math.exp(-t * .8); him.want({ ...moves.hang(him.time(), 1), ...own }, 16); };
  yield* pause(.7, (k, t) => dangling(t, { surprise: 1 }));
  let tugs = 0;
  yield* pause(.72, (k, t) => { // it does not come off
    if (k > tugs * .5) { tugs += 1; pill.push(80); sound.knock(.45); exit.animate([{ scale: 1 }, { scale: 1.3, rotate: '16deg' }, { scale: 1 }], { duration: 260, easing: 'ease-out' }); }
    dangling(t + .7, { surprise: .2, smile: -.7, open: .25, sleep: .45, nod: -.3, y: .83 + .1 * Math.abs(sin(k * 2 * PI)) });
  });
  yield* pause(.42, (k, t) => dangling(t + 1.42, { nod: .5, turn: -.55, look: -.9, gaze: -.7, surprise: .8, smile: .6 })); // then he sees the bar down there

  // ---------- Down to the bar of the route ----------

  const track = share => { const own = line.getBoundingClientRect(); return { x: own.left + own.width * share, y: own.top }; };
  const swing = who.spin;
  yield* pause(.26, (k, t) => { dangling(t + 1.84, {}); who.spin = mix(swing, .62, smooth(k)); });
  pill.push(-150);
  sound.hop();
  from = { x: at.x, y: at.y };
  last = 0;
  yield* pause(.62, (k, t) => {
    pill.step(t - last); last = t;
    const goal = track(.8);
    at.x = mix(from.x, goal.x, k);
    at.y = from.y + (goal.y - from.y) * (k * k * .92 + k * .08);
    who.spin = .62 * (1 - k) - .35 * sin(k * PI);
    him.want(k < .7 ? moves.flail(him.time()) : moves.hang(him.time(), 1), 20);
  });
  rope.push(330);
  sound.boing(1.1);
  last = 0;
  // Two hands, a head of hair, two eyes
  yield* pause(.5, (k, t) => { pill.step(t - last); rope.step(t - last, 1500); last = t; Object.assign(at, track(.8)); who.spin = .3 * sin(k * 9) * (1 - k); him.want({ ...moves.hang(him.time(), 1), look: .6, surprise: .9, smile: .2 }, 18); });
  who.spin = 0;
  hold(0);
  last = 0;
  const below = k => (k < .5 ? mix(moves.GRIP - .03, 1.02, smooth(k / .5)) : mix(1.02, 0, smooth(part(k, .5, .94))));
  yield* pause(.86, (k, t) => { rope.step(t - last, 1500); last = t; const own = track(.8), up = below(k); at.x = own.x; at.y = own.y + up * who.scale; him.want(moves.climb(k, up), 34); });
  sound.tick(.6, .7);

  // ---------- And here is a plane ----------

  who.grounded = 1;
  last = 0;
  yield* pause(.42, (k, t) => { rope.step(t - last, 1300); last = t; Object.assign(at, track(.8)); him.want({ ...moves.wobble(him.time(), .7), turn: .9, nod: .3, gaze: .9, look: -.5, surprise: .9, smile: .8 }, 15); });
  const deck = () => { const own = plane.getBoundingClientRect(); return { x: own.left + own.width / 2, y: own.top + own.height * .28 }; };
  from = { x: at.x, y: at.y };
  last = 0;
  him.face(.8);
  yield* pause(.32, (k, t) => { rope.step(t - last, 600); last = t; const goal = deck(); at.x = mix(from.x, goal.x, k); at.y = mix(from.y, goal.y, k) - sin(k * PI) * 34; him.want(k < .6 ? moves.rise() : moves.land(), 20); });
  rope.push(150);
  sound.land(.5);
  him.face(-.35);
  last = 0;
  yield* pause(.3, (k, t) => { rope.step(t - last, 1200); last = t; Object.assign(at, deck()); him.want(moves.surf(him.time(), -1), 18); });
  // He flies it back towards home, and the film goes back with him
  const far = .2;
  let ticks = 0;
  sound.dive(1.05);
  yield* pause(1.12, (k, t) => {
    const share = mix(1, far, k * k * (1.6 - .6 * k));
    film.seek(end * share);
    route.style.setProperty('--along', `${share * 100}%`);
    rope.step(t - last, 1200); last = t;
    if (t > ticks * .07) { ticks += 1; sound.tick(.5, 1.9 - k); }
    Object.assign(at, deck());
    him.want(moves.surf(him.time(), -1), 18);
  });

  // ---------- The plane stops, he does not ----------

  sound.crack(.7);
  sound.knock(1);
  rope.push(-260);
  hold(.95);
  who.grounded = 0;
  dialog.classList.add('dn-out');
  him.face(0);
  from = { x: at.x, y: at.y, scale: who.scale };
  const near = high() * .5; // so close that he does not fit in the screen
  let shown = false, called = false;
  last = 0;
  const seat = () => {
    const board = $('.dn-landed .dn-board', dialog).getBoundingClientRect(), letter = $('.dn-landed .dn-board i', dialog).offsetWidth;
    return board.width ? { x: board.right - letter * .45, y: board.top } : { x: wide() * .62, y: high() * .72 };
  };
  yield* pause(1.55, (k, t) => {
    rope.step(t - last); last = t;
    if (!called && k > .12) { called = true; sound.boing(.6); }
    if (k < .5) { const share = mix(far, 1, smooth(part(k, .08, .42))); film.seek(end * share); route.style.setProperty('--along', `${share * 100}%`); }
    if (!shown && k > .5) { shown = true; film.seek(end); film.land(); }
    const goal = shown ? seat() : { x: wide() * .62, y: high() * .72 }, bump = sin(PI * Math.pow(k, .86)) ** 1.5;
    who.scale = mix(from.scale, small, k) + (near - small) * bump;
    const x = mix(from.x, goal.x, smooth(part(k, .5, 1))), y = mix(from.y, goal.y - .4 * small, smooth(part(k, .5, 1)));
    at.x = mix(x, wide() * .5, smooth(bump * 1.1));
    at.y = mix(y, high() * .5, smooth(bump * 1.2)) - sin(k * PI) * high() * .03;
    who.flip = 2 * PI * (smooth(part(k, .04, .34)) + smooth(part(k, .62, .94)));
    him.want(k < .3 ? moves.tuck() : k < .64 ? { ...moves.drop(him.time()), smile: 1, open: .9, surprise: .8 } : k < .9 ? moves.tuck() : moves.sit(him.time()), 17);
  });
  who.flip = 0;
  who.scale = small;
  hold(0);
  Object.assign(at, seat());
  him.tilt(1);
  him.stage(false);
  sound.land(.6);
  ['transform'].forEach(name => { tools.style[name] = ''; route.style[name] = ''; });
  exit.classList.remove('dn-eyed');
  acting.pose = null;
  done();

  // ---------- Sitting on the answer, until the film is closed ----------

  who.grounded = 1;
  yield* pause(.16, () => { Object.assign(at, seat()); him.want(moves.land(), 30); });
  for (let t = 0; ; t += yield) {
    Object.assign(at, seat());
    const waves = t > .9 && t % 7 < 2.4 && t < 12;
    him.want(waves ? moves.hello(him.time(), him.glance(moves.sit(him.time()), .3)) : him.glance(moves.sit(him.time())), 9);
  }
};
