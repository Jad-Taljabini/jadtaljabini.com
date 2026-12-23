// The workshop: three loose bolts, a motorbike that starts again, and the road it was waiting for.
import { $, $$, animate, clamp, glide, mix, once, pageY, part, smooth, still, visit, wait } from './kit.js';
import { createGarage, GAUGE, VANISH } from './garage.js';
import { createPace } from './gl.js';
import * as sound from './music.js';

const UNIT = 69.1; // the bracket of the instrument, in pixels of the photograph
const FULL = 1.5; // turns to tighten a bolt
const SAGS = [14, 8, 3, 0]; // how crooked it hangs, by number of tight bolts
const GEARS = [.17, .3, .45, .62, .8, 1.04]; // the speed each gear can reach

// The road, four times a second: how much the rider leans, in degrees. Left is positive.
const LEAN = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .1, .3, 1, 2.2, 3.7, 5.4, 7.3, 9.1, 10.4, 10.4, 8.5, 5.3, 1.4, -2.8, -7.2, -11.5, -14.9, -16, -13.9, -9.8, -5.3, -1.1, 2.6, 5.8, 8.4, 10.4, 11.7, 12.1, 12.2, 12.4, 12.1, 11.3, 9.9, 7.6, 4.4, .1, -4.7, -9.7, -14.5, -18.5, -20.3, -18.2, -12.5, -4.8, 3.6, 11.4, 16.1, 16.3, 13.5, 9.9, 6.2, 3, 1.7, 2.2, 3.4, 4.8, 6, 7, 7.4, 7.5, 7.4, 7.3, 7.3, 7.2, 7.1, 7, 7, 6.9, 6.8, 6.7, 6.7, 6.6, 6.4, 6, 5.2, 3.9, 2.6, 1.2, -.4, -1, -.3, -.8, -3.5, -7.9, -11.6, -11.4, -7.5, -2.4, 2.9, 8, 12.7, 16.2, 17.2, 15.4, 11.4, 5.4, -2.3, -9.5, -15, -18.5, -19.5, -18.2, -16.1, -13.8, -11.4, -8.9, -6.4, -4.1, -2, -.7, -.1];
const leanAt = time => { const i = clamp(time * 4, 0, LEAN.length - 1.001); return mix(LEAN[i | 0], LEAN[(i | 0) + 1], i % 1); };
const between = (time, from, to, fade = 1) => smooth(part(time, from, from + fade)) * (1 - smooth(part(time, to - fade, to)));
const BEAR = [15.1, 18.6], TUNNEL = [17.7, 23.7], CAR = 27.1, END = 36.4;

// What is said on the way
const SAYINGS = [
  [1.2, 4.6, 'Dove si va? Indovina.'],
  [9.4, 12.4, 'Di notte, nel bosco, da solo. Bravo.'],
  [15.4, 19.2, 'Gli oggetti nello specchietto sono più vicini di quanto sembrano.'],
  [20.6, 23.6, 'L’abbiamo seminato. Credo.'],
  [27.3, 31, 'Una canoa viola. Salutamela. Anzi no.'],
];

const drawDial = dial => {
  const at = (value, radius) => { const angle = (-135 + value / 12 * 270) * Math.PI / 180; return [200 + Math.sin(angle) * radius, 200 - Math.cos(angle) * radius].map(number => number.toFixed(1)).join(' '); };
  dial.innerHTML = `
    <path class="limit" fill="none" stroke-width="12" d="M${at(10, 143)}A143 143 0 0 1 ${at(12, 143)}"/>
    ${Array.from({ length: 49 }, (_, index) => `<path class="mark" stroke-width="${index % 4 ? 2 : 5}" d="M${at(index / 4, 150)}L${at(index / 4, index % 4 ? 139 : 127)}"/>`).join('')}
    <g class="digits" font-weight="600" font-size="31" text-anchor="middle">${Array.from({ length: 13 }, (_, value) => { const [x, y] = at(value, 103).split(' '); return `<text x="${x}" y="${+y + 11}">${value}</text>`; }).join('')}
      <text x="200" y="152" font-size="13" font-weight="500" letter-spacing=".6">×1000 giri/min</text></g>
    <rect class="lcd" x="147" y="240" width="106" height="30" rx="5"/><text class="left" x="200" y="260.5" text-anchor="middle" font-size="16.5"></text>
    <circle class="lamp lamp-n" cx="176" cy="305" r="8"/><text class="label" x="176" y="329" font-size="12.5" font-weight="700" text-anchor="middle">N</text>
    <circle class="lamp lamp-red" cx="224" cy="305" r="8"/><text class="label" x="224" y="329" font-size="12.5" font-weight="700" text-anchor="middle">OLIO</text>`;
};

export const workshop = () => {
  const section = $('.b-workshop'), garage = $('.garage'), view = $('.garage-view');
  const cluster = $('.cluster'), gauge = $('.gauge'), hand = $('.hand'), say = $('.bench-say');
  const start = $('[data-start]'), gas = $('[data-gas]');
  const bolts = $$('.bolt', cluster).map(element => ({ element, face: $('i', element), turned: 0, held: false }));
  drawDial($('.dial', cluster));
  const distance = $('.left', cluster);

  const scene = still.matches ? null : createGarage(view);
  const pace = createPace(1.75, .55);
  section.classList.toggle('is-flat', !scene);
  let bike; // without the painted scene, the photograph alone
  if (!scene) {
    bike = new Image(1536, 1024);
    bike.className = 'bike';
    bike.alt = '';
    cluster.before(bike);
  }

  // ---------- The film ----------
  const video = document.createElement('video');
  Object.assign(video, { muted: true, playsInline: true, preload: 'auto' });
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  video.className = 'film';
  let film = 'none'; // none → coming → ready, or missing
  let fresh = false;
  const fetchFilm = async () => {
    if (!scene || film !== 'none') return;
    film = 'coming';
    try {
      const light = (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700) || navigator.connection?.saveData;
      const answer = await fetch(`/assets/daniele/viaggio${light ? '-piccolo' : ''}.mp4`);
      if (!answer.ok) throw new Error(answer.status);
      const address = URL.createObjectURL(await answer.blob());
      await new Promise((ready, failed) => {
        video.addEventListener('loadedmetadata', ready, { once: true }); // iPhones wait for play before they read any further
        video.addEventListener('error', failed, { once: true });
        garage.append(video);
        video.src = address;
      });
      film = 'ready';
      const next = () => { fresh = true; video.requestVideoFrameCallback(next); };
      if (video.requestVideoFrameCallback) next();
    } catch { film = 'missing'; }
  };
  once(section, () => {
    if (scene) scene.load().catch(() => {}); else bike.src = '/assets/daniele/moto.webp';
    fetchFilm();
  }, '150% 0px');

  // ---------- Where things are on the screen ----------
  let W = 0, H = 0, poses;
  const place = () => {
    W = garage.clientWidth;
    H = garage.clientHeight;
    const tall = H > W * 1.05;
    const cover = tall ? Math.max(W / 900, H / 1024 * .62) : Math.max(W / 1536, H / 1024);
    const riding = tall ? W / 1536 * 1.36 : Math.min(H / 1024 * 1.1, W / 1536);
    const near = Math.min(400, W * .67, H * .52) / (2.4 * UNIT);
    const horizon = H * (tall ? .41 : .34);
    const low = H - (1024 - GAUGE[1]) * riding + (tall ? 14 : 34);
    poses = {
      tall, near, horizon,
      // the vanishing point on the screen, scale and blur of the workshop; the instrument, scale and softness of the bike
      wide: { shop: [W / 2 + (VANISH[0] - 768) * cover, tall ? H * .41 : H / 2 + (VANISH[1] - 512) * cover, cover, 0], bike: [W / 2, H + 640 * riding, riding * 1.2, 0] },
      saddle: { shop: [W / 2, horizon, cover * (tall ? 1.12 : 1.04), 0], bike: [W / 2, low, riding, 0] },
      bench: { shop: [W / 2, H * .27, cover * 1.35, 3.2], bike: [W / 2, H * (H < 640 ? .41 : .43), near, 2.3] },
      road: Math.max(W / 1280, horizon / 320, (H * .82 - horizon) / 420) * 1.03,
    };
    cluster.style.width = `${3.1 * UNIT * near}px`;
  };
  const blend = (from, to, t) => ['shop', 'bike'].map(what => from[what].map((value, index) => (index === 2 ? value ** (1 - t) * to[what][2] ** t : mix(value, to[what][index], t))));

  // ---------- What happens ----------
  let state = 'broken'; // broken → fixed → starting → running → leaving → riding → dying → arrived
  let rpm = 0, throttle = 0, speed = 0, gear = 0, clutch = 0, strain = 0, revved = 0, blow = 0;
  let sit = 0, door = 0, through = 0, sun = 0, lamp = 0, glow = 0, glance = 0, time = 0, sag = SAGS[0], swing = 0, told = -1, passed_ = false, growled = false;
  const tight = () => bolts.filter(bolt => bolt.turned >= FULL).length;
  const on = () => ['running', 'leaving', 'riding'].includes(state);
  const show = () => {
    section.dataset.state = state;
    start.disabled = state !== 'fixed';
    gas.disabled = !on();
    start.hidden = !['broken', 'fixed', 'starting'].includes(state);
    gas.hidden = !start.hidden;
    cluster.classList.toggle('is-on', on() || state === 'starting');
    cluster.classList.toggle('is-moving', state === 'leaving' || state === 'riding');
    bolts.forEach(bolt => { bolt.element.disabled = state !== 'broken'; });
  };
  const tell = text => { say.textContent = text; say.classList.remove('is-new'); void say.offsetWidth; say.classList.add('is-new'); };
  const dress = bolt => {
    bolt.face.style.backgroundPositionX = `${Math.floor(bolt.turned * 6 % 1 * 12) / 11 * 100}%`;
    bolt.face.style.scale = (1.14 - .14 * bolt.turned / FULL).toFixed(3);
    bolt.element.classList.toggle('is-tight', bolt.turned >= FULL);
  };

  const tighten = (bolt, amount) => {
    if (bolt.turned >= FULL || state !== 'broken') return;
    bolt.turned = Math.min(FULL, bolt.turned + amount);
    swing += (Math.random() - .5) * 14;
    dress(bolt);
    if (bolt.turned < FULL) return;
    sound.ping();
    const left = 3 - tight();
    tell(left > 1 ? 'Ancora due.' : left ? 'Ancora uno.' : 'Dritto. Adesso accendila.');
    if (!left) state = 'fixed';
    show();
  };
  for (const bolt of bolts) {
    bolt.element.addEventListener('pointerdown', event => { bolt.held = true; bolt.element.setPointerCapture?.(event.pointerId); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name => bolt.element.addEventListener(name, () => { bolt.held = false; }));
    bolt.element.addEventListener('contextmenu', event => event.preventDefault());
    // A tap, or a key press, is worth a third of the job
    bolt.element.addEventListener('click', () => { tighten(bolt, FULL / 3); sound.wrench(); });
  }

  const loosen = kick => {
    bolts.forEach(bolt => { bolt.turned = 0; bolt.held = false; dress(bolt); });
    swing += kick;
    sound.ping();
    setTimeout(() => { sound.ping(); sound.rattle(); }, 160);
  };
  const breakAgain = () => {
    state = 'broken';
    throttle = strain = 0;
    sound.engine.stop(.9);
    loosen(300);
    tell('Ecco. Rotta di nuovo: il lavoro non ti manca mai.');
    show();
  };
  // Back to the closed workshop, out of sight
  const reset = () => {
    sound.engine.stop(.4);
    sound.rush.stop(.3);
    if (!video.paused) video.pause();
    throttle = 0;
    if (!['leaving', 'riding', 'dying', 'arrived'].includes(state)) return;
    state = 'broken';
    door = through = sun = lamp = sit = glance = time = rpm = 0;
    section.classList.remove('is-out');
    bolts.forEach(bolt => { bolt.turned = 0; dress(bolt); });
    say.textContent = 'Ecco. Rotta di nuovo: il lavoro non ti manca mai.';
    show();
  };

  // Phones may let a film start only from a tap: the first tap after it has arrived is the one
  let primed = false;
  const prime = () => {
    if (primed || film !== 'ready') return;
    primed = true;
    video.play().then(() => { if (!['leaving', 'riding', 'dying'].includes(state)) video.pause(); }).catch(() => { primed = false; });
  };

  start.addEventListener('click', async () => {
    if (state !== 'fixed') return;
    state = 'starting';
    show();
    prime();
    sound.starter();
    await wait(760);
    if (state !== 'starting') return;
    state = 'running';
    rpm = 2600;
    tell('Senti qui. Ora un po’ di gas.');
    show();
    gas.focus({ preventScroll: true });
  });
  const pull = () => { if (on()) throttle = 1; };
  const release = () => { throttle = 0; };
  let typed = false; // held from the keyboard
  const lift = () => { if (typed) { typed = false; release(); } };
  gas.addEventListener('pointerdown', event => { gas.setPointerCapture?.(event.pointerId); pull(); });
  gas.addEventListener('keydown', event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); typed = true; pull(); } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name => gas.addEventListener(name, release));
  // Safari on a Mac takes the focus off a button as it is clicked: only a key can let go that way
  ['keyup', 'blur'].forEach(name => gas.addEventListener(name, lift));
  gas.addEventListener('click', prime);
  gas.addEventListener('contextmenu', event => event.preventDefault());
  // With a mouse, the whole motorbike is the throttle
  view.addEventListener('pointerdown', event => { if (event.pointerType === 'mouse' && event.button === 0) pull(); });
  addEventListener('pointerup', release);

  const leave = () => {
    state = 'leaving';
    visit.rides = (visit.rides || 0) + 1;
    speed = gear = revved = 0;
    told = -1;
    passed_ = growled = false;
    video.currentTime = 0;
    say.textContent = '';
    sound.shutter(1.3);
    show();
  };
  const arrive = async () => {
    state = 'arrived';
    show();
    const arrived = await glide(pageY($('#espana')), 1.3);
    if (!arrived) await wait(900);
    if (state === 'arrived' && !arrived) reset();
  };

  cluster.addEventListener('focusin', () => { if (-section.getBoundingClientRect().top < H * 1.1) glide(pageY(section) + H * 1.35, .9); });
  let mouse = [0, 0], lens = [0, 0];
  addEventListener('pointermove', event => { mouse = [event.clientX / innerWidth - .5, event.clientY / innerHeight - .5]; }, { passive: true });

  animate(section, (now, passed) => {
    if (garage.clientWidth !== W || garage.clientHeight !== H) place();
    const scrolled = -section.getBoundingClientRect().top / H;
    let near = part(scrolled, .12, 1.12);
    if (!scene) near = near > .5 ? 1 : 0;

    // Bolts under the wrench
    for (const bolt of bolts) {
      if (!bolt.held || bolt.turned >= FULL || state !== 'broken') continue;
      tighten(bolt, passed * 1.9);
      if (now - blow > .055) { blow = now; sound.wrench(); }
    }
    swing += ((SAGS[state === 'dying' || state === 'arrived' ? 0 : tight()] - sag) * 90 - swing * 4.2) * passed;
    sag += swing * passed;

    // The engine, on the stand or on the road
    const moving = state === 'riding' || (state === 'leaving' && through > 0);
    if (moving) {
      speed += ((throttle ? 1 : .5) - speed) * passed * (throttle ? .24 : .3);
      const revs = speed / GEARS[gear] * 9800;
      if (clutch > 0) clutch -= passed;
      else if (revs > (throttle ? 9500 : 6900) && gear < 5) { gear += 1; clutch = .22; sound.tick(.5, .5); } else if (revs < 3400 && gear > 0) { gear -= 1; clutch = .16; }
      rpm = mix(rpm, Math.max(1900, speed / GEARS[gear] * 9800 * (clutch > 0 ? .86 : 1)), 1 - Math.exp(-passed * 14));
    } else {
      const target = on() ? mix(1350 + Math.sin(now * 7) * 60 + Math.sin(now * 17.3) * 45, scene ? 8600 : 12200, throttle) : 0;
      rpm = mix(rpm, target, 1 - Math.exp(-passed * (throttle ? 2.1 : 2.6)));
    }
    hand.style.rotate = `${(-135 + clamp(rpm / 12000) * 270).toFixed(2)}deg`;
    cluster.classList.toggle('is-hot', state === 'dying' || rpm > 9900);
    if (on()) sound.engine.set(rpm, clutch > 0 ? .1 : throttle, moving ? between(time, ...TUNNEL, .5) : .4 * (1 - door));

    // Out of the door
    if (state === 'running') {
      if (scene && film !== 'missing') {
        revved = throttle && rpm > 4200 ? revved + passed : 0;
        if (revved > .25 && film === 'ready') leave();
        else if (revved > .4 && revved - passed <= .4) tell('La serranda è lenta. Tieni il gas.');
      } else {
        strain = rpm > 10000 || (scene && rpm > 8000) ? strain + passed : Math.max(0, strain - passed);
        if (strain > .25 && strain - passed <= .25) tell('Piano, piano, piano…');
        if (strain > 1.35) breakAgain();
      }
    }
    if (state === 'leaving') {
      door = Math.min(1, door + passed / 1.35);
      if (door > .45) {
        if (video.paused) video.play().catch(() => { film = 'missing'; reset(); });
        through = Math.min(1, through + passed / 1.9);
      }
      if (through >= 1) { state = 'riding'; show(); }
    }
    if (moving || state === 'dying') {
      time = video.currentTime;
      const wanted = clamp(state === 'dying' ? .7 : mix(.72, 1.42, speed), .5, 2);
      if (Math.abs(video.playbackRate - wanted) > .03) video.playbackRate = wanted;
      sound.rush.set(state === 'dying' ? .25 : mix(.1, .56, speed) * (1 - .5 * between(time, ...TUNNEL)));
      const saying = SAYINGS.findIndex(([from, to]) => time > from && time < to);
      if (saying !== told && state === 'riding') { told = saying; tell(saying < 0 ? '' : SAYINGS[saying][2]); }
      if (!growled && time > BEAR[0]) { growled = true; sound.growl(); }
      if (!passed_ && time > CAR - .5) { passed_ = true; sound.overtake(); }
      if (state === 'riding' && time > END) {
        state = 'dying';
        throttle = 0;
        sound.engine.stop(.8);
        sound.sputter();
        loosen(280);
        tell('Rotta di nuovo. Proprio là, guarda il caso.');
        show();
      }
    }
    if (state === 'dying' && (time > 37.2 || video.ended)) {
      sun = Math.min(1, sun + passed / 1.7);
      if (sun >= 1) arrive();
    }

    // The camera
    const eased = rate => 1 - Math.exp(-passed * rate);
    sit += ((['starting', 'running', 'leaving', 'riding', 'dying', 'arrived'].includes(state) ? 1 : 0) - sit) * eased(state === 'broken' ? 1.6 : 2.4);
    lamp += ((state === 'starting' ? (Math.random() > .45 ? .5 : 0) : on() ? 1 : 0) - lamp) * eased(14);
    glow += ((on() ? 1 : 0) - glow) * eased(7);
    glance += ((moving && time > BEAR[0] - .2 && time < BEAR[1] ? 1 : 0) - glance) * eased(2.6);
    let [shop, moto] = near < .55 ? blend(poses.wide, poses.saddle, smooth(near / .55)) : blend(poses.saddle, poses.bench, smooth((near - .55) / .45) * (1 - smooth(sit)));
    const lean = moving || state === 'dying' ? leanAt(time) : 0;
    const buzz = still.matches ? 0 : on() ? .35 + rpm / 12000 * 1.5 : 0;
    const road = [W / 2, poses.horizon, poses.road];
    if (glance > .001) { // a look at the mirror
      const closer = 1 + (poses.tall ? .3 : .1) * glance, aside = (poses.tall ? W * .4 - (W / 2 + (149.5 - GAUGE[0]) * moto[2] * 1.3) : W * .045) * smooth(glance);
      moto = [moto[0] + aside, moto[1] + (poses.tall ? 40 : 26) * glance, moto[2] * closer, moto[3]];
      road[0] += aside;
    }
    const bump = moving ? Math.sin(now * 27) * .9 + Math.sin(now * 11.3) * 1.3 : 0;
    moto[0] += (Math.random() - .5) * buzz * 1.6 - lean * .5;
    moto[1] += (Math.random() - .5) * buzz * 1.6 + bump * mix(.3, 1, speed);
    const steer = -lean * .0028;

    // The instrument is a real button box: it follows the motorbike in the picture
    lens = lens.map((value, index) => value + (mouse[index] - value) * eased(5));
    const shown = scene ? smooth(part(near, .3, .5)) : near;
    cluster.style.transform = `translate(${moto[0].toFixed(2)}px, ${moto[1].toFixed(2)}px) translate(-50%, -50%) rotate(${steer.toFixed(4)}rad) scale(${(moto[2] / poses.near).toFixed(4)})`;
    cluster.style.visibility = shown > 0 && sun < .75 ? '' : 'hidden';
    gauge.style.rotate = `${sag.toFixed(2)}deg`;
    cluster.style.setProperty('--look', `${(lens[0] * 26).toFixed(1)}px ${(lens[1] * 22).toFixed(1)}px`);
    const ride = smooth(part(through, .12, .8));
    cluster.style.setProperty('--lit', mix(1, .5 + .35 * between(time, ...TUNNEL, .6) + .5 * part(time, 24, 31), ride).toFixed(2));
    distance.textContent = on() || state === 'dying' ? `LÀ ${Math.max(0, Math.round(1000 * (1 - time / (END + .6)) ** .9)) || 0} km` : '';
    section.style.setProperty('--ui', smooth(part(near, .8, 1)).toFixed(3));
    section.classList.toggle('is-out', through > .5);
    section.classList.toggle('is-dawn', time > 25); // from here on dark letters read better on the sky

    if (!scene) {
      bike.style.transform = `translate(${moto[0]}px, ${moto[1]}px) scale(${moto[2]}) translate(${-GAUGE[0]}px, ${-GAUGE[1]}px)`;
      return;
    }
    if (moving || state === 'dying' || state === 'leaving') {
      if (video.requestVideoFrameCallback ? fresh : true) scene.show(video);
      fresh = false;
    }
    scene.draw({
      width: W, height: H, ratio: pace(passed), passed, time: now,
      shopAt: shop, bikeAt: [moto[0], moto[1], moto[2], steer], road,
      door: smooth(door), through: through ** 1.7, lamp: lamp * (1 - .5 * throttle * Math.random() * .2), dim: 1 - smooth(part(near, .05, .5)),
      ride, glow, sun: smooth(sun), soft: moto[3],
    });
  }, { margin: '10% 0px', leave: reset });
  show();
  bolts.forEach(dress);
};
