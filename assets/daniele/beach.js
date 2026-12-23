// A come Agosto: the sea seen from above, the countdown the waves keep erasing, and the fastest swim of the year.
import { $, $$, animate, clamp, count, decimal, glide, jump, mix, once, part, smooth, still, visit, wait } from './kit.js';
import * as sound from './music.js';
import { createPace } from './gl.js';
import { createWater } from './water.js';

// Quick start, steady middle, brakes on the sand
const spurt = t => {
  const up = .14, down = .1, top = 1 / (1 - up / 2 - down / 2);
  if (t < up) return top * t * t / (2 * up);
  return t < 1 - down ? top * (t - up / 2) : 1 - top * (1 - t) ** 2 / (2 * down);
};

// Days to the next 15 August, in units that make more and more sense
const waits = () => {
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let summer = Date.UTC(now.getFullYear(), 7, 15);
  if (summer < today) summer = Date.UTC(now.getFullYear() + 1, 7, 15);
  const days = Math.round((summer - today) / 864e5);
  if (!days) return [['è', 'oggi', 'Ferragosto']];
  if (days === 1) return [['manca', '1 giorno', 'a Ferragosto']];
  return [
    ['mancano', `${count(days)} giorni`, 'a Ferragosto'],
    ['cioè', `${count(days * 24)} ore`, 'ma chi le conta'],
    ...(days > 13 ? [['ovvero', `${count(Math.round(days / 7))} domeniche`, 'pioggia inclusa']] : []),
    ['oppure', `${count(days)} startup`, 'a una al giorno'],
  ];
};

// The words, as a picture of how deep the stick went into the sand
const engrave = sand => {
  const SCALE = 1.5, MARGIN = 40;
  const sheet = document.createElement('canvas');
  const width = sand.offsetWidth, height = sand.offsetHeight + MARGIN * 2;
  sheet.width = Math.min(2048, Math.round(width * SCALE));
  sheet.height = Math.round(height * SCALE);
  const pen = sheet.getContext('2d');
  pen.scale(sheet.width / width, SCALE);
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = pen.strokeStyle = '#fff';
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  pen.lineJoin = 'round';
  for (const line of sand.children) {
    const { font, letterSpacing, fontSize } = getComputedStyle(line);
    pen.font = font;
    if ('letterSpacing' in pen) pen.letterSpacing = letterSpacing === 'normal' ? '0px' : letterSpacing;
    // Thin strokes would close again in real sand
    pen.lineWidth = Math.max(1.6, parseFloat(fontSize) * .022);
    const x = line.offsetLeft + line.offsetWidth / 2, y = line.offsetTop + MARGIN + line.offsetHeight * .5 + parseFloat(fontSize) * .32;
    pen.fillText(line.textContent, x, y);
    pen.strokeText(line.textContent, x, y);
  }
  return { sheet, width, height, margin: MARGIN };
};

export const beach = () => {
  const scene = $('.beach');
  const canvas = $('.sea');
  const shore = $('.shore'), offshore = $('.offshore');
  const sand = $('.sand');
  const water = createWater(canvas);
  scene.classList.toggle('no-sea', !water);

  const words = waits();
  let word = 0, carved = null;
  const carve = () => { if (water && sand.offsetWidth) { carved = engrave(sand); water.carve(carved.sheet); } };
  const write = () => {
    const [before, main, after] = words[word % words.length];
    sand.children[0].textContent = before;
    sand.children[1].textContent = main;
    sand.children[2].textContent = after;
    carve();
  };
  write();
  document.fonts?.ready.then(carve);
  let room = innerWidth;
  addEventListener('resize', () => { if (room !== innerWidth) { room = innerWidth; carve(); } });

  // Whatever touches the water leaves rings: a finger, a paddle, a swimmer
  let finger = null;
  scene.addEventListener('pointermove', ({ clientX, clientY }) => {
    const box = scene.getBoundingClientRect();
    const at = { x: clientX - box.width / 2, y: clientY - box.top };
    if (finger) {
      const moved = Math.hypot(at.x - finger.x, at.y - finger.y);
      if (moved < 9) return;
      water?.drop(at.x, at.y, 9, -Math.min(.5, moved * .02));
    }
    finger = at;
  }, { passive: true });
  scene.addEventListener('pointerdown', ({ clientX, clientY }) => { const box = scene.getBoundingClientRect(); water?.drop(clientX - box.width / 2, clientY - box.top, 12, -1.6); }, { passive: true });

  // Pictures of what is on the beach: fetched when the reader is on the way down
  new IntersectionObserver((entries, observer) => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    scene.classList.add('is-near');
    $$('img[data-src]', scene).forEach(async image => { image.src = image.dataset.src; await image.decode().catch(() => {}); image.classList.add('is-in'); });
  }, { rootMargin: '300% 0px' }).observe(scene);

  // Who rows, how fast, and where the blades go in
  const crews = $$('.canoe, .girl', scene).map((boat, index) => ({ boat, arms: $('.top', boat), beat: index * 1.9, side: 0, calm: [.8, .62, .5][index] }));
  const row = (now, passed, box) => {
    for (const crew of crews) {
      const { boat, arms } = crew, girl = boat.matches('.girl');
      if (girl && !scene.classList.contains('is-met')) continue;
      const arriving = girl && !scene.classList.contains('is-dared');
      crew.beat += passed * (arriving ? 4.4 : crew.calm * 1.7);
      const pull = still.matches ? 0 : Math.sin(crew.beat);
      arms.style.transform = `rotate(${(pull * (arriving ? 17 : 11)).toFixed(2)}deg)`;
      const side = Math.sign(Math.cos(crew.beat));
      if (side === crew.side || still.matches) continue;
      crew.side = side;
      const own = arms.getBoundingClientRect(), metre = boat.offsetWidth / 4.2;
      if (own.bottom < -100 || own.top > innerHeight + 100) continue;
      const seat = parseFloat(boat.style.getPropertyValue('--seat')) / 100;
      const x = boat.getBoundingClientRect().left + boat.getBoundingClientRect().width * seat - box.width / 2, y = own.top + own.height / 2 - box.top;
      water?.drop(x + (girl ? -.3 : .3) * metre, y - side * .82 * metre, .13 * metre, arriving ? -1.1 : -.55);
    }
  };

  const pace = createPace(1.75, .7);
  const boats = new Float32Array(16), swim = [0, 0, 0, 1];
  let wet = 0, began = 0, washed = false, written = 1, left = 1;
  const PERIOD = 8.2;
  animate(scene, (now, passed) => {
    if (scene.classList.contains('is-halted')) { sound.sea.set(.3, .1); return; } // the referee has stopped play
    const box = scene.getBoundingClientRect(), view = canvas.getBoundingClientRect();
    const waterline = shore.offsetHeight - 66;
    // The countdown is wiped while the reader watches, not before
    const words_ = sand.getBoundingClientRect();
    const watching = words_.top < innerHeight * .92 && words_.bottom > 60;
    if (!watching && !washed) began = now - PERIOD * .55;
    const phase = still.matches ? .8 : ((now - began) / PERIOD) % 1;
    const reach = waterline - sand.offsetTop + 34;
    const climb = phase < .2 ? smooth(phase / .2) : 1 - smooth(part(phase, .24, .62));
    row(now, passed, box);
    if (swimmer.dataset.does !== 'swims') swim[2] = Math.max(0, swim[2] - passed * .9);
    // Between two long ones, a small one
    const small = Math.max(0, Math.sin((phase - .66) / .2 * Math.PI)) * (phase > .66 && phase < .86) * 46;
    const surge = climb * reach + small + Math.sin(now * .9) * 7;
    if (watching && phase > .14 && phase < .3 && !washed && words.length > 1) { washed = true; sand.classList.add('is-washed'); }
    if (washed && phase > .2 && phase < .5) left = Math.max(0, left - passed * 2.4);
    if (phase > .56 && washed) { washed = false; word += 1; write(); written = 0; left = 1; sand.classList.remove('is-washed'); }
    written = still.matches ? 1 : Math.min(1, written + passed / 1.9);
    wet = Math.max(surge, mix(wet, 0, 1 - Math.exp(-passed * .32)));
    // The next long wave can be seen coming
    const coming = part(phase, .7, 1);
    const metre = crews[0].boat.offsetWidth / 4.2;
    $$('.canoe, .girl, .swimmer', scene).forEach((boat, index) => {
      const own = boat.getBoundingClientRect(), afloat = !boat.matches('.girl') || scene.classList.contains('is-met');
      const swims = boat.matches('.swimmer');
      const seen = own.bottom > -300 && own.top < innerHeight + 300 && afloat && (!swims || scene.classList.contains('is-off') && !scene.classList.contains('is-ashore'));
      boats.set(seen ? [own.left + own.width / 2 - box.width / 2, own.top + own.height / 2 - box.top, swims ? metre * .75 : boat.clientWidth * .47, swims ? 1.57 : boat.matches('.girl') ? -.24 : -.08] : [0, 0, 0, 0], index * 4);
    });
    water?.draw({
      width: view.width, height: view.height, ratio: pace(passed), top: view.top - box.top, shore: waterline, time: now % 3600, surge, wet,
      back: smooth(part(phase, .24, .34)) * (1 - part(phase, .56, .66)),
      crest: mix(330, -6, coming ** .8) - (phase < .12 ? climb * reach : 0), swell: phase > .7 ? smooth(coming * 2.2) : phase < .1 ? 1 - phase / .1 : 0,
      text: carved ? [sand.offsetLeft - box.width / 2, sand.offsetTop - carved.margin, carved.width, carved.height] : [0, 0, 1, 1], writing: carved ? [written, left] : [0, 0], boats, swim,
    });
    // Louder by the water
    const distance = Math.abs(box.top + waterline - innerHeight * .6) / innerHeight;
    sound.sea.set(clamp(1.15 - distance * .5, .2, 1), watching ? climb : .15 + .1 * Math.sin(now * .8));
  }, { enter: carve, leave: () => sound.sea.stop(1.2) }); // carved again on arrival: the page may have been covered until now

  // ---------- The story ----------

  const regatta = $('.regatta'), swimmer = $('.swimmer'), towel = $('.towel');
  const button = $('[data-try]'), lap = $('.lap'), record = $('.record'), spoken = $('[data-spoken]');
  const promises = ['Ci provo', 'Ok, stavolta ci provo', 'Giuro che ci provo', 'Ultima volta, davvero', 'Ci provo (non è vero)'];
  const times = [5.4, 4.3, 3.4, 2.7, 2.2];
  let turn = 0, swimming = false;

  // The VAR: fetched while the canoes meet, called when he comes out of the water. A repeat is not shown the whole film again
  const again = $('[data-var]');
  let booth = null, called = false;
  const study = () => (booth ??= import('./var/replay.js').then(({ prepare }) => prepare()).catch(() => (booth = null)));
  const review = async options => {
    const room_ = await Promise.race([study(), wait(1500)]);
    if (!room_) { study()?.then(ready => { again.hidden = !ready; }); return null; } // a slow line: he can still ask for it afterwards
    called = true;
    scene.classList.add('is-halted');
    const card = await room_.play({ ...options, notes: { splash: sound.splash, step: sound.footstep }, ending: () => scene.classList.remove('is-halted') });
    scene.classList.remove('is-halted');
    if (card) visit.card = scene.dataset.card = card;
    again.hidden = false;
    return card;
  };
  // iPhones let a page talk only after it has said something, even in silence, inside a tap
  let cleared = false;
  const cough = () => { if (cleared || !window.speechSynthesis || !sound.audible()) return; cleared = true; const nothing = new SpeechSynthesisUtterance(' '); nothing.lang = 'it-IT'; nothing.volume = 0; speechSynthesis.speak(nothing); };
  again.addEventListener('click', () => { if (!swimming) { cough(); review({}); } });

  once(regatta, async () => {
    scene.classList.add('is-met');
    study();
    await wait(still.matches ? 0 : 2500);
    scene.classList.add('is-dared');
    sound.tick(1, .5);
  }, '0px 0px -45% 0px');

  const back = () => {
    scene.classList.remove('is-off', 'is-ashore');
    swimmer.style.transform = '';
    swimmer.dataset.does = '';
    record.classList.remove('is-on');
    button.textContent = promises[Math.min(turn, promises.length - 1)];
  };
  const [swims, runs] = $$('i', swimmer);
  const frame = (sprite, index, columns, rows) => { sprite.style.backgroundPosition = `${index % columns / (columns - 1) * 100}% ${Math.floor(index / columns) / (rows - 1) * 100}%`; };

  button.addEventListener('click', async () => {
    if (swimming) return;
    swimming = true;
    cough();
    const page = scene.getBoundingClientRect(), high = page.top + scrollY, metre = crews[0].boat.offsetWidth / 4.2;
    const seat = $('.jad', scene).getBoundingClientRect(), rest = towel.getBoundingClientRect();
    swimmer.style.transform = '';
    const own = swimmer.getBoundingClientRect(); // a point without size
    const from = { x: seat.left, y: seat.top + scrollY }, to = { x: rest.left + rest.width * .5, y: rest.top + rest.height * .5 + scrollY };
    const origin = { x: own.left, y: own.top + scrollY };
    const place = (x, y, angle) => { swimmer.style.transform = `translate(${(x - origin.x).toFixed(1)}px, ${(y - origin.y).toFixed(1)}px) rotate(${angle.toFixed(1)}deg)`; };
    swimmer.dataset.does = 'swims';
    scene.classList.add('is-off');
    place(from.x, from.y, 0);
    sound.splash(1.1);
    water?.drop(from.x - page.width / 2, from.y - high, .5 * metre, -3);
    let mine = false; // the reader has taken the page back
    const take = () => { mine = true; }, hands = on => ['wheel', 'touchstart', 'keydown'].forEach(name => (on ? addEventListener : removeEventListener)(name, take, { passive: true }));
    hands(true);

    const seconds = still.matches ? 0 : times[Math.min(turn, times.length - 1)] + Math.random() * .12;
    let began = performance.now(), card = null;
    const start = scrollY, waterline = high + shore.offsetHeight - 66;
    let strokes = 0, steps = 0, last = from.y;
    lap.hidden = false;
    await new Promise(done => {
      const tick = async now => {
        const t = seconds ? clamp((now - began) / 1000 / seconds) : 1;
        const way = spurt(t);
        // First straight for the shore, then across the sand
        const x = mix(from.x, to.x, smooth(way)) + Math.sin(t * 9) * 16 * (1 - way);
        const y = mix(from.y, to.y, way);
        const dry = y < waterline - .3 * metre;
        place(x, y, clamp((to.x - from.x) / (dry ? 9 : 14), dry ? -28 : -16, dry ? 28 : 16) * Math.sin(way * Math.PI));
        if (!mine) jump(mix(start, y - innerHeight * .56, smooth(part(t, 0, .22))));
        lap.textContent = `${decimal((now - began) / 1000)} s`;
        if (!dry) {
          swim.splice(0, 4, x - page.width / 2, y - high, Math.min(1, t * 9), metre);
          const beat = t * seconds / .5; // two arms every half second: nobody swims like this
          frame(swims, Math.floor(beat * 12) % 12, 6, 2);
          if (Math.floor(beat * 2) !== strokes) {
            strokes = Math.floor(beat * 2);
            sound.splash(.35 + Math.random() * .15);
            water?.drop(x - page.width / 2 + (strokes % 2 ? .3 : -.3) * metre, y - high - .95 * metre, .2 * metre, -1.8);
          }
          if (Math.abs(last - y) > .25 * metre) { last = y; water?.drop(x - page.width / 2 + (Math.random() - .5) * .3 * metre, y - high + 1.1 * metre, .16 * metre, 1.5); }
        } else {
          if (swimmer.dataset.does !== 'runs') {
            swimmer.dataset.does = 'runs'; last = y; sound.splash(.9);
            if (!called || visit.card === 'again') {
              const stopped = performance.now();
              hands(false);
              frame(runs, 0, 5, 2);
              card = await review({ spot: { x, y: y - scrollY, metre }, short: called });
              began += performance.now() - stopped;
              hands(true);
              if (card === 'again') return done();
            }
          }
          const gone = Math.abs(last - y) / metre; // metres on the sand
          frame(runs, Math.floor(gone / 1.9 * 10) % 10, 5, 2);
          if (Math.floor(gone / .95) !== steps) {
            steps = Math.floor(gone / .95);
            sound.footstep(.5);
            const print = document.createElement('i');
            print.className = 'footprint';
            print.style.cssText = `left:${(x + (steps % 2 ? .13 : -.13) * metre - page.left).toFixed(1)}px;top:${(y - high + .25 * metre).toFixed(1)}px;rotate:${(clamp((to.x - from.x) / 9, -28, 28) * Math.sin(way * Math.PI) + (steps % 2 ? 7 : -7)).toFixed(0)}deg`;
            print.addEventListener('animationend', () => print.remove());
            shore.append(print);
          }
        }
        if (t < 1) requestAnimationFrame(tick); else done();
      };
      requestAnimationFrame(tick);
    });
    hands(false);
    if (card === 'again') { // back in the canoe, to do it properly this time
      lap.hidden = true;
      turn += 1;
      visit.swims += 1;
      back();
      swimming = false;
      glide(regatta.getBoundingClientRect().top + scrollY - innerHeight * .12, 1.1);
      return;
    }
    const spent = still.matches ? times[Math.min(turn, times.length - 1)] : (performance.now() - began) / 1000;
    swimmer.dataset.does = 'lies';
    place(to.x, to.y, 9);
    scene.classList.add('is-ashore');
    sound.stamp();
    lap.hidden = true;
    turn += 1;
    visit.swims += 1;
    visit.best = Math.min(visit.best, spent);
    record.innerHTML = `${decimal(spent)} s<br>${{ red: 'espulso', yellow: 'ammonito' }[card] || (turn > 1 ? 'nuovo record' : 'salvo')}`;
    record.classList.add('is-on');
    spoken.textContent = `Invece di provarci, a riva a nuoto in ${decimal(spent, 1)} secondi.`;
    swimming = false;
  });

  // Back in the canoe once nobody is looking at the towel
  animate(offshore, () => {
    if (!swimming && scene.classList.contains('is-ashore') && towel.getBoundingClientRect().bottom < -40) back();
  });
};
