// What happens after the receipt. Nobody asked for it, and there is no warning.
import { $, animate, clamp, glide, mix, part, still, wait } from './kit.js';
import * as sound from './music.js';
import { repaint } from './repaint.js';
import { createShatter } from './shatter.js';

const READING = 5.5; // seconds with the receipt before the first crack
const CRACKS = [0, .74, 1.24, 1.61, 1.9, 2.13, 2.32, 2.48, 2.61, 2.72, 2.81, 2.89, 2.96, 3.02, 3.07]; // each one sooner than the last
const BURST = 3.16;
const HELD = 1.15; // how long the pieces hang in the air

// A clock that stops when the page is hidden. Calls `frame` until it answers true.
export const run = frame => new Promise(done => {
  let time = 0, last = performance.now();
  const step = now => {
    const passed = Math.min(.05, Math.max(0, now - last) / 1000);
    last = now;
    time += passed;
    if (frame(time, passed) === true) done(); else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
});

const breaking = async (screen, pointer) => {
  const width = document.documentElement.clientWidth, height = innerHeight, ratio = Math.min(devicePixelRatio || 1, 2);
  const picture = await repaint(ratio);
  const canvas = document.createElement('canvas');
  canvas.className = 'ending-glass';
  canvas.style.cssText = `width: ${width}px; height: ${height}px`;
  // It starts where the reader is pointing, as if it were their fault
  const due = $('[data-r="due"]').getBoundingClientRect();
  const hit = pointer && pointer.y < height ? { x: clamp(pointer.x, width * .12, width * .88), y: clamp(pointer.y, height * .16, height * .84) } : { x: width * .6, y: height * .42 };
  const seen = due.bottom > 0 && due.top < height && due.width;
  const glass = createShatter(canvas, picture, { width, height, hit, keep: seen ? { left: due.left, right: due.right, top: due.top, bottom: due.bottom } : { left: 0, right: 0, top: 0, bottom: 0 } });
  if (!glass) return false;
  glass.draw({});
  screen.append(canvas);
  screen.classList.add('is-on');

  // Cracks, each one sooner than the last
  let done = 0, front = 0;
  await run(time => {
    while (done < CRACKS.length && time >= CRACKS[done]) {
      sound.crack(mix(.35, 1, done / CRACKS.length));
      done += 1;
    }
    const stress = clamp(time / BURST), aim = .1 + 1.25 * (done / CRACKS.length) ** 1.15 + stress * .03;
    front += (aim - front) * .34;
    sound.surge.set(stress ** 1.5);
    glass.draw({ front, stress: stress ** 2, shake: time, fine: clamp((stress - .72) / .28) * .5 });
    return time >= BURST;
  });

  // Fast, then almost still, then fast again
  sound.surge.stop(.06);
  sound.smash(HELD);
  let flown = 0;
  await run((time, passed) => {
    const held = part(time, .07, .2) * (1 - part(time, HELD, HELD + .5));
    flown += passed * mix(1.5, .085, held);
    glass.draw({ front: 1.6, stress: 1, fine: .5, time: flown });
    return flown > 2.75;
  });

  // Everything has gone, except what is owed
  if (seen) {
    let fallen = false, creaked = false;
    await run(time => {
      if (!creaked && time > .5) { creaked = true; sound.creak(); }
      const last = Math.max(0, time - .5);
      if (!fallen && last > 1.9) { fallen = true; sound.tinkle(); }
      glass.draw({ front: 1.6, time: 9, gone: 1, last });
      return last > 1.95;
    });
  }
  canvas.hidden = true;
  return { glass, canvas, width, height };
};

// The same film backwards: every piece finds its way home
const mending = async (screen, { glass, canvas, width, height }) => {
  if (width !== document.documentElement.clientWidth || height !== innerHeight) { canvas.remove(); glass.end(); return false; }
  screen.append(canvas);
  canvas.hidden = false;
  sound.mend();
  await run(time => {
    const back = clamp(time / 1.7), flown = 2.4 * (1 - back) ** 2.2;
    glass.draw({ front: 1.6, stress: 1 - back, fine: .5, time: flown });
    return back >= 1;
  });
  await run(time => {
    const healed = clamp(time / .55);
    glass.draw({ front: 1.6 * (1 - healed) ** 1.6, stress: 0, fine: .5 * (1 - healed * 2) });
    return healed >= 1;
  });
  canvas.remove();
  glass.end();
  return true;
};

// Everything the show needs, fetched while the receipt is being read
const prepare = async () => {
  const [{ createStage }, trader, theatre] = await Promise.all([import('./puppets.js'), import('./trader.js'), import('./theatre.js')]);
  const canvas = document.createElement('canvas');
  canvas.className = 'ending-stage';
  const stage = createStage(canvas);
  const drawn = !!stage && await stage.load({ ...trader.pictures(), ...theatre.pictures() }).then(() => true, () => false);
  return { canvas, stage, drawn, ...trader, ...theatre };
};

export const ending = () => {
  const root = document.documentElement, box = $('.till'), band = $('.till-band');
  let reading = 0, playing = false, pointer = null, touched = 0, show = null;
  ['pointermove', 'pointerdown'].forEach(name => addEventListener(name, event => { pointer = { x: event.clientX, y: event.clientY }; }, { passive: true }));
  addEventListener('scroll', () => { touched = performance.now(); }, { passive: true });

  // Intraday trading, a thought that nobody finishes, and Christmas
  const perform = async (screen, gone, leave) => {
    const calm = still.matches;
    let left = false;
    gone.then(() => { left = true; });
    const [made] = await Promise.all([Promise.race([show, wait(9000)]), wait(700)]);
    if (!made || left) return;
    const { canvas, stage, drawn } = made;
    if (drawn) screen.prepend(canvas);
    const trader = drawn ? made.createTrader(stage, screen, { calm }) : made.createThought(screen);
    await run((time, passed) => trader.frame(time, passed) || left);
    trader.end();
    screen.classList.add('is-dark');
    if (!left) {
      sound.blackout();
      await wait(120);
      const theatre = drawn ? made.createTheatre(stage, screen, { calm }) : made.createPhotograph(screen);
      theatre.rehearse?.();
      await Promise.race([gone, wait(880)]);
      screen.classList.remove('is-dark');
      const tools = document.createElement('div'), volume = $('.volume').cloneNode(true);
      tools.className = 'ending-tools';
      tools.append(volume);
      screen.append(tools);
      setTimeout(() => tools.classList.add('is-on'), 4000);
      // The same button as in the bar, which is out of reach for now
      volume.addEventListener('click', () => { const real = $('.bar .volume'); real.click(); ['aria-pressed', 'aria-label'].forEach(name => { if (real.hasAttribute(name)) volume.setAttribute(name, real.getAttribute(name)); }); });
      theatre.button.addEventListener('click', leave, { once: true });
      await run((time, passed) => { theatre.frame(time, passed); return left; });
      theatre.end();
      tools.remove();
      canvas.classList.add('is-going');
      await run((time, passed) => { theatre.frame(time, passed); return time > .5; });
    }
    canvas.remove();
    stage?.end();
  };

  const play = async () => {
    playing = true;
    const place = band.getBoundingClientRect();
    if (place.top > 0 || place.bottom < innerHeight - 1) await glide(root.scrollHeight - innerHeight, .6);
    const page = [...document.body.children].filter(item => !item.inert), screen = document.createElement('div');
    screen.className = 'ending';
    document.body.append(screen);
    page.forEach(item => { item.inert = true; }); // out of reach of the keyboard and of screen readers
    const broken = !still.matches && await breaking(screen, pointer).catch(error => { console.warn(error); return false; });
    if (!broken) { screen.classList.add('is-on', 'is-soft'); await wait(1400); }
    root.classList.add('is-over');
    document.activeElement?.blur();
    const keys = event => { if (event.key !== 'Tab') event.stopImmediatePropagation(); if (event.key === 'Escape') leave(); };
    let leave, gone = new Promise(done => { leave = () => done(true); });
    ['keydown', 'keyup'].forEach(name => addEventListener(name, keys, true));
    await perform(screen, gone, leave).catch(error => console.warn(error));
    screen.classList.remove('is-dark');
    ['keydown', 'keyup'].forEach(name => removeEventListener(name, keys, true));

    // Back to the receipt
    root.classList.remove('is-over');
    const mended = broken && await mending(screen, broken);
    screen.classList.add('is-leaving');
    await wait(mended ? 0 : 700);
    screen.remove();
    page.forEach(item => { item.inert = false; });
  };

  animate(box, (now, passed) => {
    if (playing) return;
    if (!box.classList.contains('is-out')) { reading = 0; return; }
    show ??= prepare().catch(error => { console.warn(error); return null; });
    // Still scrolling down to the end of it: wait until they stop
    if (reading < READING - 1.2 || performance.now() - touched > 900) reading += passed;
    if (reading >= READING) play();
  });
};
