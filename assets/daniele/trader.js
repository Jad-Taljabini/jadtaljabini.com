// Intraday trading: five seconds, three candles, and the account is where it was.
import { clamp, mix, part, smooth } from './kit.js';
import * as sound from './music.js';
import { pin, puppet, pull, spring } from './puppets.js';

const DANIELE = { cloth: 'camicia', legs: 'beige', tie: true, hands: ['mano-orologio', 'mano-camicia'] };
// Where the price starts and ends, and when. After each one he jumps on the next.
const CANDLES = [
  { slot: 0, open: 0, close: 10, from: 1.3, to: 2, leaves: 2.42, wax: 'green' },
  { slot: 1, open: 10, close: -5, from: 2.78, to: 3.48, leaves: 4.02, wax: 'red' },
  { slot: 2, open: -5, close: 0, from: 4.38, to: 4.92, leaves: Infinity, wax: 'green' },
];
const LEAP = .3, LANDS = .78;
export const pictures = () => ({ green: 'candela-verde', red: 'candela-rossa' });
const TRADED = 5.2; // the end of the trading, the beginning of the thought
const CUT = 12.95;         // the thought is not going to be finished
const WORDS = 'Vale tutto l’anno, tranne a';

const POSES = { // [shoulder, elbow] on both sides, and which photograph
  type: { arms: [[.42, -1.15], [.42, -1.15]], head: 'daniele' },
  win: { arms: [[2.4, .35], [2.55, .25]], head: 'daniele-vince' },
  lose: { arms: [[2.3, 1.4], [2.3, 1.4]], head: 'daniele-perde' },
  even: { arms: [[.4, -1.05], [.4, -1.05]], head: 'daniele' },
};
const PAST = (() => { // what the market did before, in pale colours
  const list = []; let price = 0, seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let slot = -1; slot > -14; slot--) { const open = price + (random() - .5) * 9 - price * .25; list.push({ slot, open, close: price, high: Math.max(open, price) + random() * 2.4, low: Math.min(open, price) - random() * 2.4 }); price = open; }
  return list;
})();

// The words around him, and the thought that comes after
const page = (screen, calm) => {
  const box = document.createElement('div');
  box.className = 'trade';
  box.innerHTML = `
    <p class="trade-title">Daniele fa intraday trading</p>
    <div class="trade-marks" aria-hidden="true">${[10, 5, 0, -5].map(price => `<i data-price="${price}">${price > 0 ? '+' : ''}${String(price).replace('-', '−')}</i>`).join('')}${[0, 1, 2].map(slot => `<i data-slot="${slot}">09:3${slot}</i>`).join('')}</div>
    <p class="trade-sum" aria-hidden="true"><b>0 €</b><span></span></p>
    <div class="motto" aria-live="polite" hidden>
      <p class="motto-count"><span class="is-up">+10</span> <span class="is-down">−15</span> <span class="is-up">+5</span> <span>= 0</span></p>
      <p class="motto-by">Come dice Jad:</p>
      <p class="motto-big" lang="en"><span>Life</span> <span>is</span> <span>a</span> <span><em>zero</em>-sum</span> <span>game.</span></p>
      <p class="motto-why">Quello che vinci da una parte lo perdi dall’altra. Alla fine il conto fa sempre zero.</p>
      <p class="motto-cut"><span aria-hidden="true"></span></p>
    </div>`;
  screen.append(box);
  const find = selector => box.querySelector(selector), all = selector => [...box.querySelectorAll(selector)];
  const title = find('.trade-title'), sum = find('.trade-sum'), figure = find('.trade-sum b'), remark = find('.trade-sum span'), motto = find('.motto'), cut = find('.motto-cut span');
  const marks = all('.trade-marks i'), counts = all('.motto-count span'), words = all('.motto-big > span'), by = find('.motto-by'), why = find('.motto-why');
  if (calm) { motto.hidden = false; [...counts, by, ...words, why].forEach(item => item.classList.add('is-on')); }
  // The last line writes itself, and is never finished
  const type = time => { const typed = Math.floor(part(time, CUT - 1.35, CUT - .4) * WORDS.length); if (cut.textContent.length !== typed) cut.textContent = WORDS.slice(0, typed); };
  return { box, title, sum, figure, remark, motto, marks, counts, words, by, why, type };
};
// Where nothing can be drawn: only the thought
export const createThought = screen => {
  const { box, title, type } = page(screen, true);
  title.hidden = true;
  return { frame(time) { type(time + TRADED); return time + TRADED >= CUT; }, end() { box.remove(); } };
};

export const createTrader = (stage, screen, { calm = false } = {}) => {
  const { box, title, sum, figure, remark, motto, marks, counts, words, by, why, type } = page(screen, calm);

  const squash = spring(), lean = spring(), nod = spring(), tie = spring(), joints = [0, 1, 2, 3].map(index => spring([.42, -1.15, .42, -1.15][index])), aside = spring(), follow = spring();
  let head = 'daniele', flip = 1, next = 0, shown = '', wasY = null, speed = 0, shake = 0, room = 0;
  const coins = [];
  const toss = (amount, up) => { for (let i = 0; i < amount; i++) { const side = i % 2 ? 1 : -1; coins.push({ x: side * (30 + Math.random() * 30), y: -60 - Math.random() * 60, u: side * (60 + Math.random() * 260), v: -up * (.55 + Math.random() * .6), turn: Math.random() * 6, spin: (Math.random() - .5) * 14, age: 0, fixed: null }); } };

  const price = (candle, time) => {
    const t = part(time, candle.from, candle.to);
    return mix(candle.open, candle.close, candle.close < candle.open ? t ** 1.7 : smooth(t)) + (t > 0 && t < 1 ? Math.sin(time * 46) * .3 * (1 - t) : 0);
  };
  const say = (value, text) => {
    const whole = Math.round(value), line = `${whole > 0 ? '+' : whole < 0 ? '−' : ''}${Math.abs(whole)} €`;
    if (line + text === shown) return;
    shown = line + text;
    figure.textContent = line; remark.textContent = text;
    sum.classList.toggle('is-up', whole > 0); sum.classList.toggle('is-down', whole < 0);
    room = sum.offsetWidth;
  };
  const cues = [
    [.06, () => sound.tick(.5, .7)],
    [LANDS, () => { sound.land(.9); squash.speed += 9; }],
    [1.0, () => sound.tick(.9, 1.2)], [1.1, () => sound.tick(.9, 1.1)], [1.22, () => { sound.tick(1.2, .8); sound.climb(.7); }],
    [2, () => { sound.cash(); toss(16, 620); }],
    [CANDLES[0].leaves, () => sound.hop()],
    [CANDLES[0].leaves + LEAP, () => { sound.land(.6); squash.speed += 5; }],
    [CANDLES[1].from, () => { sound.dive(CANDLES[1].to - CANDLES[1].from); toss(9, 260); }],
    [CANDLES[1].to, () => { squash.speed += 17; shake = 1; }],
    [CANDLES[1].leaves, () => sound.hop()],
    [CANDLES[1].leaves + LEAP, () => { sound.land(.6); squash.speed += 5; }],
    [CANDLES[2].from, () => sound.climb(.5, 6, 247)],
    [CANDLES[2].to, () => { sound.even(); squash.speed += 3; }],
    ...[0, 1, 2, 3].map(index => [TRADED + .15 + index * .2, () => { motto.hidden = false; counts[index].classList.add('is-on'); if (index < 3) sound.tick(.7, 1 + index * .1); else sound.knock(.6); }]),
    [TRADED + 1.1, () => by.classList.add('is-on')],
    ...words.map((word, index) => [TRADED + 1.45 + index * .13, () => word.classList.add('is-on')]),
    [TRADED + 2.75, () => why.classList.add('is-on')],
  ];

  return {
    // Draws the moment `time`, `passed` seconds after the one before. True when it has to stop.
    frame(time, passed) {
      if (calm) time += TRADED;
      while (next < cues.length && time >= cues[next][0]) { if (!calm) cues[next][1](); next += 1; }
      stage.begin(time, passed);
      stage.high = stage.low = [1, 1, 1];
      const W = stage.width, H = stage.height, tall = W < H * 1.05;
      const U = tall ? Math.min(W * .0021, H * .00104) : Math.min(H * .00124, W * .00095), E = tall ? H * .0135 : H * .0155;
      const wide = U * 152, pitch = wide * 1.32;
      const thought = calm ? 1 : smooth(part(time, TRADED + .1, TRADED + 1));
      pull(aside, thought, calm ? 9 : passed, 60, 15);
      const zero = H * (tall ? .635 : .655) + (tall ? H * .15 * aside.value : 0);

      // Who is where
      const at = CANDLES.findLastIndex(candle => candle.slot === 0 || time >= CANDLES[candle.slot - 1].leaves), here = CANDLES[at];
      const account = price(here, time), leap = at ? part(time, CANDLES[at - 1].leaves, CANDLES[at - 1].leaves + LEAP) : 1;
      let x = mix(here.slot - 1, here.slot, at ? smooth(leap) : 1) * pitch, y = zero - account * E - Math.sin(Math.PI * leap) * H * .1 * (leap < 1);
      const fall = part(time, .3, LANDS);
      if (time < LANDS) y = mix(-150 * U, y, fall * fall);
      pull(follow, x, calm ? 9 : passed, 70, 16);
      const middle = tall ? mix(W * .4, W * .5, aside.value) : mix(W / 2, W * .8, aside.value), jolt = shake > 0 ? Math.sin(time * 90) * shake * 9 * U : 0;
      shake = Math.max(0, shake - passed * 3.4);
      const left = middle - follow.value + jolt * .4, drop = jolt;
      if (wasY !== null && passed) speed = mix(speed, (y - wasY) / passed / U, .5);
      wasY = y;

      // The chart
      const drawn = calm ? 1 : smooth(part(time, 0, .5)), pale = drawn * .9;
      for (let level = -15; level <= 20; level += 5) stage.box(0, zero - level * E + drop, W * drawn, 1, [.95, .93, .87], (level ? .075 : 0) * pale);
      for (let slot = Math.floor(-left / pitch) - 1; slot * pitch + left < W + pitch; slot++) stage.box(slot * pitch + left, 0, 1, H, [.95, .93, .87], .045 * pale);
      for (const { slot, open, close, high, low } of PAST) {
        const cx = slot * pitch + left, w = pitch * .4, color = close > open ? [.39, .81, .58] : [1, .42, .29], y0 = zero - Math.max(open, close) * E, y1 = zero - Math.min(open, close) * E;
        if (cx < -w) continue;
        const seen = .17 * pale * (1 - thought * .8); // they leave room for the words
        stage.box(cx - w / 2, y0 + drop, w, Math.max(2, y1 - y0), color, seen);
        stage.box(cx - 1, zero - high * E + drop, 2, (high - low) * E, color, seen);
      }
      for (let dash = 0; dash * 18 < W * drawn; dash++) stage.box(dash * 18, zero - 1 + drop, 9, 2, [1, .545, .4], .8 * pale * (tall ? 1 : 1 - thought * (1 - smooth(part(dash * 18, W * .4, W * .5)))));

      // The candles of wax
      const light = [];
      for (const candle of CANDLES) {
        const born = candle.slot ? CANDLES[candle.slot - 1].leaves - .1 : .1, grown = calm ? 1 : smooth(part(time, born, born + .3));
        if (!grown) continue;
        const top = zero - price(candle, time) * E, cx = candle.slot * pitch + left, press = candle === here ? squash.value * 3 * U : 0;
        const lit = candle.slot === 2 ? 0 : calm ? 1 : part(time, candle.leaves + .06, candle.leaves + .24);
        stage.glow(cx, top - 24 * U, 210 * U, [1, .55, .2], .34 * lit);
        if (candle.close < candle.open && price(candle, time) < candle.open) {
          const from = zero - candle.open * E + drop, melted = top - from + drop;
          stage.box(cx - wide * .42, from, wide * .84, melted, [.86, .13, .06], .3);
          stage.box(cx - wide * .42, from, wide * .84, 1.5, [1, .48, .35], .8);
        }
        stage.candle(stage[candle.wax], cx, mix(H + 60 * U, top + press, grown) + drop, wide, H + 4, { open: candle.close < candle.open ? top + drop + 74 * U : zero - candle.open * E + drop, close: top + drop, warm: lit * .5, strength: 1 });
        if (lit) light.push([cx + 7 * U, top - 13 * U + drop, 58 * U * lit, candle.slot * 3 + 1, lit]);
      }
      for (const [fx, fy, size, seed, lit] of light) { stage.glow(fx, fy - size * .4, size * 1.5, [1, .62, .26], .6 * lit); stage.flame(fx, fy, size, seed, lit); }

      for (const coin of coins) {
        coin.fixed ??= [x, y];
        coin.age += passed; coin.v += 1500 * passed; coin.x += coin.u * passed; coin.y += coin.v * passed; coin.turn += coin.spin * passed;
        if (coin.age < 2) stage.card('moneta', pin([U, 0, 0, U, 0, 0], (coin.fixed[0] + left) / U + coin.x, coin.fixed[1] / U + coin.y, coin.turn * .3, .25 + .75 * Math.abs(Math.cos(coin.turn)), 1), { lift: 2, shade: .3 });
      }

      // Him
      const pose = time < 1.62 ? 'type' : time < CANDLES[1].from + .06 ? 'win' : time < CANDLES[2].from + .1 ? 'lose' : 'even';
      const target = POSES[pose], still = calm ? 9 : passed, typing = pose === 'type' && time > LANDS + .12 && time < 1.26 ? Math.sin(time * 52) * .14 : 0;
      target.arms.flat().forEach((angle, index) => pull(joints[index], angle + typing * (index % 2 ? 1 : 0) * (index > 1 ? -1 : 1) + (pose === 'win' ? Math.sin(time * 19 + index) * .13 : 0), still, 230, 19));
      pull(squash, 0, still, 260, 15);
      pull(lean, clamp((at && leap < 1 ? .13 : 0) + (pose === 'win' ? Math.sin(time * 9) * .05 : 0), -.4, .4), still, 120, 13);
      pull(nod, pose === 'type' ? .02 : pose === 'win' ? -.06 : pose === 'lose' ? Math.sin(time * 27) * .035 : Math.sin(time * 1.3) * .025, still, 150, 14);
      pull(tie, clamp(speed * -.0032, -.12, 2.7) * -1, still, 70, 9);
      if (head !== target.head) { flip -= passed * 13; if (flip <= -0) { head = target.head; flip = .02; } } else flip = Math.min(1, flip + passed * 13);
      if (calm) { head = target.head; flip = 1; }
      const sx = 1 + squash.value * .1, sy = 1 - squash.value * .13, seat = pin([U, 0, 0, U, 0, 0], (x + left) / U, (y + drop) / U + squash.value * 3, 0, sx, sy), m = pin(seat, 0, -124);
      const kick = clamp(speed * .0004, -.5, .9);
      const body = puppet(stage, m, { ...DANIELE, head }, { lean: lean.value, nod: nod.value, arms: [[joints[0].value, joints[1].value], [joints[2].value, joints[3].value]], feet: [.1 + kick + Math.sin(time * 5) * .05, .1 + kick - Math.sin(time * 5) * .05], knot: tie.value, flip: Math.max(.03, Math.abs(flip)) });
      stage.card('portatile', pin(body.chest, 0, 130, -lean.value * .6 + (pose === 'lose' ? .08 : 0)), { lift: 5 });

      stage.flush();

      // Words
      title.style.opacity = calm ? 0 : part(time, .1, .4) * (1 - part(time, TRADED - .1, TRADED + .3));
      say(time < LANDS ? 0 : account, pose === 'win' && time > 1.95 ? '«È facile.»' : pose === 'lose' && time > CANDLES[1].to ? '«È una correzione.»' : pose === 'even' && time > CANDLES[2].to ? '«In pari.»' : '');
      sum.style.opacity = calm ? 0 : part(time, LANDS, LANDS + .15) * (1 - part(time, TRADED + .1, TRADED + .5));
      const beside = Math.min(x + left + (tall ? 120 : 126) * U, W - room - 12), above = y - 246 * U + drop; // never past the edge
      sum.style.transform = `translate(${beside.toFixed(1)}px, ${above.toFixed(1)}px)`;
      for (const mark of marks) {
        const { price: level, slot } = mark.dataset;
        if (level !== undefined) mark.style.transform = `translate(0, ${(zero - level * E).toFixed(1)}px)`;
        else { mark.style.transform = `translate(${(slot * pitch + left).toFixed(1)}px, 0)`; mark.style.opacity = part(time, slot > 0 ? CANDLES[slot - 1].leaves : .2, (slot > 0 ? CANDLES[slot - 1].leaves : .2) + .2) * (1 - thought); }
        if (level !== undefined) mark.style.opacity = drawn * (1 - thought) * (tall ? smooth(part(Math.abs(zero - level * E - above - 34), 34, 58)) : 1);
      }
      type(time);
      return time >= CUT;
    },
    end() { box.remove(); },
  };
};
