// One small scene per letter (the sea has its own file).
import { createCandles, createGlow, listen } from './candle.js';
import { createPace } from './gl.js';
import { $, $$, animate, clamp, count, guest, once, still, visit, wait } from './kit.js';
import * as sound from './music.js';

// Same numbers at every visit
const dice = seed => () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };

// ---------- N: the company that lasts a day ----------

export const startup = () => {
  const win = $('.win');
  const button = $('[data-found]');
  const log = $('.su-log');
  const age = $('[data-su="age"]');
  const verdict = $('.su-verdict'), again = $('[data-refound]');
  const random = dice(77);
  $$('.su-top, .su-badge, h3, .su-pitch > p, .su-cta, .su-robot, .su-team li, .su-numbers div', win).forEach(piece => {
    const small = piece.matches('.su-team li');
    piece.style.setProperty('--dx', `${Math.round((random() - .5) * 90)}px`);
    piece.style.setProperty('--dy', `${Math.round(420 + random() * 260)}px`);
    piece.style.setProperty('--dr', `${((random() - .5) * (small ? 9 : 70)).toFixed(1)}deg`);
  });
  // The number at the end of a line is how far the car falls apart
  const days = [
    { lasts: '24 ore', took: 24, lines: [
      [0, 'Idea.'], [.4, 'Questa volta è quella giusta.'], [1.75, 'Il nome lo decidiamo dopo.'], [3.5, 'Pausa pranzo.'],
      [6.2, 'Il robot ripara la prima auto.', 9], [8.6, 'Il robot continua a ripararla.', 17], [10, 'Il robot dice che era già così.', 27],
      [13.2, 'Siamo i prossimi.'], [17.5, 'Ma chi lo costruisce, il robot?'], [23.8, 'Buongiorno. Dicevamo?'],
    ], says: 'Ventiquattr’ore. <em>Come le altre.</em>' },
    { lasts: '12 ore', took: 12, lines: [[0, 'Rieccoci.'], [1, 'Stavolta partiamo dal nome.'], [3.5, 'Pausa pranzo.', 9], [11, 'Il nome era già preso.', 17]], says: 'Dodici ore. <em>Stiamo migliorando.</em>' },
    { lasts: '6 ore', took: 6, lines: [[0, 'Meno parole, più robot.', 9], [3.5, 'Pausa pranzo.', 27], [5.5, 'Il pranzo è andato bene.']], says: 'Sei ore. <em>Compreso il pranzo.</em>' },
    { lasts: '3 ore', took: 3, lines: [[0, 'Idea.', 17], [2.5, 'Era la stessa.', 27]], says: 'Tre ore. <em>Un modello di efficienza.</em>' },
    { lasts: '1 minuto', took: 1 / 60, lines: [[0, 'No, dai.', 27]], says: 'Un minuto. <em>Record.</em>' },
  ];
  // The robot waves until someone founds the company, then it gets to work. The car only goes one way
  const layers = $$('.su-robot i', win), sheets = [[7, 4], [8, 4]];
  const frame = (layer, index) => { const [columns, rows] = sheets[layer]; layers[layer].style.backgroundPosition = `${index % columns / (columns - 1) * 100}% ${Math.floor(index / columns) / (rows - 1) * 100}%`; };
  let step = 0, wreck = 0, ruin = 0;
  animate(win, (now, passed) => {
    step = (step + passed * (still.matches ? 0 : 13)) % 16;
    frame(1, (win.classList.contains('is-founded') ? 16 : 0) + Math.floor(step));
    wreck = still.matches ? ruin : Math.min(ruin, wreck + passed * Math.max(13, (ruin - wreck) * 2.6));
    frame(0, Math.floor(wreck));
  });
  const clock = hours => { const minutes = Math.round((9 + hours) * 60) % 1440; return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`; };
  let turn = 0;

  button.addEventListener('click', async () => {
    const day = days[Math.min(turn, days.length - 1)];
    win.classList.remove('is-closed');
    ruin = wreck = 0;
    $$('[data-su="ex"]', win).forEach(slot => { slot.textContent = ''; });
    button.disabled = true;
    button.textContent = 'Fondata';
    win.classList.add('is-founded');
    sound.tick(1);
    // Quieter days take less of the reader's time too
    const pace = still.matches ? 700 : turn ? 820 : 1080;
    for (const [hour, text, damage] of day.lines) {
      $('time', log).textContent = clock(hour);
      $('span', log).textContent = text;
      age.textContent = hour < 1 ? `${Math.round(hour * 60)} minuti` : `${count(Math.round(hour))} ${Math.round(hour) === 1 ? 'ora' : 'ore'}`;
      sound.tick(.7, .7);
      if (damage) { ruin = damage; setTimeout(() => sound.rattle(), 300); }
      await wait(pace);
    }
    age.textContent = day.lasts;
    $('time', log).textContent = clock(day.took);
    $('span', log).textContent = 'Chiusa.';
    await wait(620);
    verdict.innerHTML = day.says;
    again.textContent = turn + 1 < days.length ? 'Rifondiamola' : 'Un’altra ancora';
    win.style.setProperty('--room', `${$('.su-team', win).getBoundingClientRect().top - win.getBoundingClientRect().top - 60}px`);
    win.classList.add('is-closed');
    win.classList.remove('is-founded');
    sound.stamp();
    setTimeout(() => sound.rattle(), 420);
    win.classList.add('is-shaken');
    setTimeout(() => win.classList.remove('is-shaken'), 400);
    $$('[data-su="ex"]', win).forEach(slot => { slot.textContent = 'Ex '; });
    turn += 1;
    visit.startups += 1;
  });
  again.addEventListener('click', () => { button.disabled = false; button.click(); });
};

// ---------- E: tickets that never end ----------

export const tickets = () => {
  const pile = $('.tickets');
  const tally = $('.tally b');
  // Only España has a flight. Start getting the scenery while he tears the first two tickets.
  let flight, boarding = false;
  const prepare = () => flight ??= import('./volo/flight.js').then(module => module.prepare()).catch(() => null);
  // One passenger will not stay in the film
  let runaway = null;
  const recruit = () => { if (!still.matches) import('./fuga/fuga.js').then(module => module.createRunaway()).then(made => { runaway = made; }).catch(() => {}); };
  const flyAgain = document.createElement('button');
  flyAgain.type = 'button';
  flyAgain.className = 'plain';
  flyAgain.textContent = 'Rivedi il volo';
  const embark = async () => {
    if (boarding) return;
    boarding = true;
    try {
      const film = await prepare();
      if (film) {
        const before = runaway;
        before?.board();
        setTimeout(() => runaway?.warm(), 2100); // behind the title, where nobody notices the pause
        await film.play(() => runaway);
        runaway?.free();
      } else flight = null;
    } finally {
      if (!flyAgain.isConnected) tally.parentElement.after(flyAgain);
      boarding = false;
    }
  };
  flyAgain.addEventListener('click', embark);
  const excuses = [
    'Il clima.', 'Il basket.', 'Halloween.', 'Capodanno.', 'Ho lasciato là il caricatore.', 'Devo restituire il caricatore.',
    'Studio lo spagnolo.', 'La siesta.', 'Era in offerta.', 'Passavo di lì.', 'Ho dimenticato di tornare.', 'Finite. Vado e basta.',
  ];
  const plane = '<svg class="plane" viewBox="0 0 90 24" fill="none" aria-hidden="true"><path d="M2 12h26M62 12h26" stroke="#cbbd99" stroke-width="2" stroke-dasharray="4 5"/><path fill="#2b1b02" d="M58 12c0-1.5-2-2.3-4-2.3h-6L41 1h-3l3.5 8.7H36l-2.5-3.2H31l2 5.5-2 5.5h2.5l2.5-3.2h5.5L38 23h3l7-8.7h6c2 0 4-.8 4-2.3z"/></svg>';
  const bars = Array.from({ length: 26 }, (_, index) => `<rect x="${index * 4}" width="${1 + (index * 7 + 3) % 3}" height="40"/>`).join('');
  const build = number => {
    const ticket = document.createElement('div');
    ticket.className = 'ticket';
    ticket.innerHTML = `
      <div class="ticket-main">
        <small>Carta d’imbarco</small>
        <div class="route"><span>QUA</span>${plane}<span>LÀ</span></div>
        <div class="ticket-row"><p><small>Passeggero</small><b>NICOLIA/DANIELE</b></p><p><small>Ad attenderti</small><b>DUNIA</b></p></div>
        <p class="excuse"><small>Scusa ufficiale n. ${number}</small><b>${excuses[(number - 1) % excuses.length]}</b></p>
      </div>
      <div class="ticket-stub"><small>Andata</small><b>SÌ</b><svg class="bars" viewBox="0 0 102 40" preserveAspectRatio="none" aria-hidden="true">${bars}</svg><small style="margin-top:10px">Ritorno</small><b>VEDIAMO</b></div>`;
    pile.prepend(ticket);
    return ticket;
  };
  let next = 1;
  const stack = [build(next++), build(next++), build(next++)];
  const arrange = () => stack.forEach((ticket, index) => { ticket.style.setProperty('--depth', index); ticket.setAttribute('aria-hidden', String(index > 0)); });
  const tear = () => {
    if (boarding) return;
    const top = stack.shift();
    top.style.translate = '';
    top.style.zIndex = 2;
    top.classList.add('is-torn');
    sound.tear();
    if (!still.matches) { launch(); swing += 34; }
    setTimeout(() => top.remove(), still.matches ? 0 : 1300);
    stack.push(build(next++));
    arrange();
    visit.flights += 1;
    tally.textContent = count(visit.flights);
    if (visit.flights === 1) { prepare(); recruit(); }
    if (visit.flights === 3) embark();
  };
  arrange();
  $('[data-tear]').addEventListener('click', tear);

  // Every ticket leaves as a paper plane: a dip, a loop, and off to the other side of the wall
  const holder = $('.pile');
  let swing = 0, hang = 0;
  const planes = new Set();
  const launch = () => {
    const parts = ['dart shade', 'dart'].map(name => { const made = document.createElement('i'); made.className = name; made.style.opacity = 0; holder.append(made); return made; });
    planes.add({ parts, age: -.34, turn: 0, reach: Math.max(620, innerWidth * .62), loop: 86 + Math.random() * 34 });
  };
  const fly = plane => {
    const t = plane.age / 2.1, at = q => {
      const loop = Math.min(1, Math.max(0, (q - .30) / .34)), angle = loop * Math.PI * 2;
      return [plane.reach * (q * .42 + q ** 3 * .95) + Math.sin(angle) * plane.loop, Math.sin(Math.min(1, q / .3) * Math.PI) * 34 - q ** 2 * 460 * Math.min(1, innerHeight / 800) - (1 - Math.cos(angle)) * plane.loop];
    };
    const [x, y] = at(t), [nx, ny] = at(t + .004), heading = Math.atan2(ny - y, nx - x);
    let turn = heading - plane.turn % (Math.PI * 2);
    plane.turn += Math.atan2(Math.sin(turn), Math.cos(turn)); // never the long way round
    const size = .62 + .38 * Math.min(1, t * 5) + t * .35, far = 14 + t * 190, spin = `rotate(${plane.turn.toFixed(3)}rad) scale(${size.toFixed(3)}, ${(size * (1 - .35 * Math.abs(Math.sin(plane.turn * .5)))).toFixed(3)})`;
    plane.parts[0].style.transform = `translate(${(x + far * .9).toFixed(1)}px, ${(y + far * .8).toFixed(1)}px) ${spin}`;
    plane.parts[1].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${spin}`;
    plane.parts[0].style.opacity = (.42 / (1 + t * 1.6)).toFixed(2);
    plane.parts[1].style.opacity = 1;
  };
  animate(holder, (now, passed) => {
    // The pile hangs from a nail
    if (!still.matches) {
      swing += (-hang * 46 - swing * 1.5 + Math.sin(now * .9) * 1.6) * passed;
      hang += swing * passed;
      holder.style.rotate = `${hang.toFixed(2)}deg`;
    }
    for (const plane of planes) {
      plane.age += passed;
      if (plane.age < 0) continue;
      if (plane.age > 2.1) { plane.parts.forEach(made => made.remove()); planes.delete(plane); } else fly(plane);
    }
  }, { margin: '60% 0px' });
  // Or pull it off
  let from = null;
  pile.addEventListener('pointerdown', event => { from = event.clientX; pile.setPointerCapture(event.pointerId); });
  pile.addEventListener('pointermove', event => {
    if (from === null) return;
    const pulled = event.clientX - from;
    stack[0].style.translate = `${pulled * .5}px ${Math.abs(pulled) * .08}px`;
    if (Math.abs(pulled) > 90) { from = null; tear(); }
  });
  ['pointerup', 'pointercancel'].forEach(name => pile.addEventListener(name, () => { from = null; stack[0].style.translate = ''; }));
};

// ---------- L: happiness, measured ----------

export const graduation = () => {
  const chapter = $('#laurea');
  const button = $('[data-scan]');
  const verdict = $('.verdict', chapter);
  const mine = $('.face-jad b'), yours = $('.face-tu b');
  const tries = [
    ['0%', 'Sorriso non trovato.'],
    ['0%', 'Ho guardato meglio. Niente.'],
    ['0,3%', 'Un angolo della bocca, forse. Falso allarme.'],
    ['Errore', 'Lo strumento funziona: su di me segna cento.'],
    ['100%', 'Trovato. È proprio la tua faccia felice.'],
  ];
  let turn = 0;
  button.addEventListener('click', async () => {
    button.disabled = true;
    verdict.textContent = '';
    if (!turn) {
      mine.textContent = 'Felicità 0%';
      yours.textContent = 'Felicità…';
    }
    chapter.classList.add('is-scanning');
    yours.textContent = 'Cerco…';
    for (let step = 0; step <= 12; step++) {
      if (!turn) mine.textContent = `Felicità ${Math.round(step / 12 * 100)}%`;
      sound.tick(.4, 1.2 + step * .05);
      await wait(still.matches ? 10 : 90);
    }
    const [value, text] = tries[turn];
    await wait(420);
    yours.textContent = `Felicità ${value}`.replace('Felicità Errore', 'Errore');
    verdict.textContent = text;
    turn += 1;
    if (turn < tries.length) {
      sound.tick(1, .35);
      button.textContent = 'Riprova';
      button.disabled = false;
    } else {
      chapter.classList.add('is-content');
      visit.smiles = 1;
      sound.ping();
      button.textContent = 'Misurata';
    }
  });
};

// ---------- E: the candles ----------

export const candles = () => {
  const chapter = $('#eccoci'), cake = $('.cake'), view = $('.candlelight', cake), wish = $('.wish');
  const breath = $('[data-breath]'), blow = $('[data-blow]'), hint = $('.hint', chapter);
  const scene = createCandles(view, $('img', cake));
  const pace = createPace(1.5);
  chapter.classList.toggle('is-lit-by-hand', !scene);
  once(chapter, () => createGlow(chapter), '80% 0px');
  const alive = [1, 1], gone = [-1, -1];
  let here = false, waited = 0, state = 'burning', times = 0, wind = 0, push = 0, effort = 0, microphone = null;

  const puffed = async () => {
    if (state !== 'burning') return;
    state = 'out';
    times += 1;
    sound.puff();
    chapter.classList.add('is-blown');
    hint.textContent = '';
    if (times === 1) { // the kind that lights up again
      await wait(still.matches ? 600 : 1900);
      sound.strike();
      chapter.classList.remove('is-blown');
      state = 'burning';
      effort = push = 0;
      gone.fill(-1);
      wish.innerHTML = 'Ah, già. Sono quelle <em>che si riaccendono.</em>';
      blow.textContent = 'Soffia più forte';
      return;
    }
    microphone?.stop();
    microphone = null;
    breath.style.visibility = blow.style.visibility = 'hidden';
    await wait(still.matches ? 0 : 1300);
    wish.innerHTML = 'Il desiderio non dirlo. Tanto lo so: <em>un’altra startup.</em>';
  };

  breath.hidden = !(navigator.mediaDevices?.getUserMedia && scene);
  if (breath.hidden) blow.textContent = 'Soffia';
  breath.addEventListener('click', async () => {
    if (microphone || breath.disabled) return;
    breath.disabled = true;
    hint.textContent = 'Il browser ti chiede il microfono: digli di sì.';
    try {
      const heard = await listen();
      if (!here || state !== 'burning' || breath.style.visibility) { heard.stop(); breath.disabled = false; hint.textContent = ''; return; } // the answer came too late
      microphone = heard;
      breath.classList.add('is-listening');
      hint.textContent = 'Ora soffia sulle candeline. Il microfono ascolta solo il fiato e non registra niente.';
      waited = 0;
    } catch {
      breath.hidden = true;
      blow.textContent = 'Soffia';
      hint.textContent = 'Niente microfono. Va bene lo stesso, soffia con il dito.';
      breath.disabled = false;
    }
  });
  blow.addEventListener('click', () => { push = 1; puffed(); });

  animate(chapter, (now, passed) => {
    const level = state === 'burning' && microphone ? microphone.level() : 0;
    effort = Math.max(0, effort + (level > .2 ? passed * (.5 + level) : -passed * .5));
    if (microphone && state === 'burning' && (waited += passed) > 9 && !times) { hint.textContent = 'Più forte. O più vicino al microfono.'; waited = -9e9; }
    chapter.style.setProperty('--breath', level.toFixed(2));
    if (effort > .5) { push = 1; puffed(); }
    push = Math.max(0, push - passed * 1.5);
    const gust = Math.max(level, push);
    wind += ((gust > .02 ? gust * (1.1 + Math.sin(now * 31) * .16 + Math.sin(now * 19) * .12) : guest.breath || Math.sin(now * .7) * .035) - wind) * (1 - Math.exp(-passed * (gust > .02 || guest.breath ? 14 : 5)));
    alive.forEach((value, index) => {
      const wanted = state === 'out' ? 0 : 1 - level * .35 - Math.abs(guest.breath) * .3;
      if (state === 'out' && value < .06 && gone[index] < 0) gone[index] = 0;
      if (gone[index] >= 0) gone[index] += passed;
      alive[index] = clamp(value + (wanted - value) * (1 - Math.exp(-passed * (state === 'out' ? 16 - index * 7 : 5))));
    });
    // The table is lit by the same two flames
    chapter.style.setProperty('--flame', ((alive[0] + alive[1]) / 2 * (still.matches ? 1 : .93 + Math.sin(now * 9) * .025 + Math.sin(now * 23 + 1) * .02 + Math.sin(now * 5.3) * .02)).toFixed(3));
    scene?.draw({ ratio: pace(passed), time: still.matches ? 3 : now, passed, alive, gone, wind });
  }, { enter: () => { here = true; }, leave: () => { here = false; microphone?.stop(); microphone = null; breath.disabled = false; breath.classList.remove('is-listening'); hint.textContent = ''; } });
};
