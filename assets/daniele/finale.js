// The surname, what the notes were for, and the one that was missing.
import { $, $$, animate, clamp, mix, part, smooth, still, visit } from './kit.js';
import { glyph } from './letters.js';
import * as sound from './music.js';
import { READ_NAME, READ_SURNAME, TABLE } from './object.js';
import { BEATS, FIRST, SECOND, nameOf } from './score.js';
import { between, dim, drag, draw, fit, measure, moveTo, phaseOf, settle, size } from './stage.js';

const GUEST = 7; // the eighth solid
const SOLO = 60 / 104, DUET = 60 / 98; // seconds per beat
const RE = 293.66, FA = 349.23, LA = 440;
const angle = beat => beat / BEATS * 2 * Math.PI;

// A spring gives up over its last three beats
const LAST = 3;
const spring = energy => {
  const free = energy - LAST;
  return {
    beat: t => t / SOLO < free ? t / SOLO : energy - LAST * Math.exp((free - t / SOLO) / LAST),
    time: beat => (beat < free ? beat : free + LAST * Math.log(LAST / (energy - beat))) * SOLO,
  };
};
// Two names, three beats of upbeat, and no hurry to finish
const SLOW = .2;
const together = {
  time: beat => (beat < 21 ? beat : beat + SLOW * (beat - 21) ** 2) * DUET,
  beat: t => {
    const beats = t / DUET;
    if (beats < 21) return beats;
    const x = (Math.sqrt(1 + 4 * SLOW * (beats - 21)) - 1) / (2 * SLOW);
    if (x < 3) return 21 + x;
    const over = beats - together.time(24) / DUET, pace = 1 / (1 + 6 * SLOW);
    return 24 + pace * .8 * (1 - Math.exp(-over / .8));
  },
};

// Wide windows have room for the disc and the text side by side
const beside = () => size.width >= 760 && size.width > size.height;

const poses = () => {
  const { width, height } = size, small = width < 700, side = beside();
  const row = fit(8.5, 3.6), close = Math.min(width * .94 / 4.3, height * .5 / 3.5, 180), plate = fit(14.9, 11.8);
  const top = height * .165, middle = height * .45;
  // ember: how much the letters glow on their own
  const reading = { tilt: .03, zoom: row, x: 0, y: -height * (small ? .15 : .11), open: 0, night: 1, ember: .3 };
  const corner = { turn: 0, tilt: .42, zoom: fit(11.4, 7), x: 0, y: -height * (small ? .24 : .2), open: 0, night: 1, ember: .14 };
  const disc = side
    ? { turn: 0, tilt: .86, zoom: Math.min(width * .47 / 14.9, height * .78 / 11.4), x: -width * .245, y: height * .05, open: 0, night: 1, ember: .05 }
    : { turn: 0, tilt: height < 720 ? .7 : .86, zoom: plate, x: 0, y: -height * .17, open: 0, night: 1, ember: .05 };
  const gap = { turn: READ_NAME, tilt: .05, zoom: close, x: 2.8 * close, y: -height * (small ? .13 : .09), open: 1, night: 1, ember: .12 };
  const above = side
    ? { turn: 0, tilt: 1.53, zoom: Math.min(width * .47, height * .78) / 14.9, x: -width * .245, y: height * .055, open: 1, night: 1, ember: .1 }
    : { turn: 0, tilt: 1.53, zoom: (middle - top) / TABLE, x: 0, y: middle - height / 2, open: 1, night: 1, ember: .1 };
  // A corner of a dark room: both walls have to fit
  const across = Math.min(width * .97 / 17.8, height * (small ? .4 : .56) / 7.6, 100);
  const room = { turn: 0, tilt: .25, zoom: across, x: 0, y: 1.95 * across - height * (small ? .19 : .145), open: 0, night: 1, ember: .03 };
  const rest = { turn: .5, tilt: .4, zoom: fit(12.6, 7.4), x: 0, y: height * (small ? .22 : .24), open: 1, night: .72, ember: .3 };
  return [
    [-.6, { ...reading, turn: READ_NAME }], [-.08, { ...reading, turn: READ_SURNAME }], [.2, { ...reading, turn: READ_SURNAME }],
    [.86, corner], [1.12, corner], [1.86, disc], [2.2, disc], [2.86, gap], [4.2, gap], [4.86, above], [5.25, above], [5.86, room], [6.3, room], [6.95, rest],
  ];
};

export const finale = () => {
  const section = $('.finale'), stage = $('.stage', section), needle = $('.needle', section);

  // ---------- The comb: one tooth per note, and the letters that pluck it ----------

  const comb = $('.comb'), slots = [];
  ['C', 'D', 'E', 'F', 'G', 'A', 'B'].forEach((note, column) => {
    const name = nameOf(note);
    const tooth = document.createElement('div');
    tooth.innerHTML = `<p class="letters">${FIRST.filter(item => nameOf(item.letter) === name).map(item => glyph(item.letter)).join('')}</p><i class="tine" style="--long:${66 - column * 5}px"></i><small>${name}</small>`;
    comb.append(tooth);
    FIRST.filter(item => nameOf(item.letter) === name).forEach((item, order) => { slots[item.index] = { letter: $$('.glyph', tooth)[order], tine: $('.tine', tooth) }; });
    tooth.classList.toggle('is-missing', name === 'Fa');
  });

  // ---------- The two names, one D above the other ----------

  const spell = (line, word, split) => {
    line.innerHTML = [...word].map((letter, index) => (index === split ? '<span class="gap"></span>' : '') + glyph(letter)).join('');
    return $$('.glyph', line);
  };
  const names = { tu: spell($('.name-tu'), 'DANIELENICOLIA', 7), jad: spell($('.name-jad'), 'JADTALJABINI', 3) };

  // ---------- Ringing ----------

  let clock = 0;
  const rung = Array(8).fill(-9), force = Array(8).fill(0);
  const ring = (index, strength = 1) => { rung[index] = clock; force[index] = strength; };
  const flash = (letter, after = 300) => {
    letter.classList.add('is-ringing');
    clearTimeout(letter.fading);
    letter.fading = setTimeout(() => letter.classList.remove('is-ringing'), after);
  };
  const pluck = item => {
    if (item.duet) {
      const letter = names[item.who][item.index];
      flash(letter, 420);
      letter.classList.add('is-done');
      if (item.who === 'tu') ring(item.index % 7); else ring(GUEST, item.letter === 'T' ? 1.3 : .55);
      return;
    }
    ring(item.index % 7);
    const { letter, tine } = slots[item.index];
    flash(letter);
    if (!still.matches) tine.animate([-34, 20, -11, 5, 0].map(tip => ({ transform: `perspective(200px) rotateX(${tip}deg)` })), { duration: 520, easing: 'ease-out' });
  };

  // ---------- Playing ----------

  let tune = null, spin = 0;
  const stop = () => { tune?.handle.stop(); tune = null; };
  const play = ({ notes, pace, lead, end, energy = 0, tell = Infinity, done }) => {
    stop();
    const timed = notes.map(item => ({ ...item, time: pace.time(item.beat) - pace.time(notes[0].beat) })).sort((a, b) => a.time - b.time);
    const offset = pace.time(notes[0].beat);
    tune = { notes: timed, next: 0, energy, tell, done, end: pace.time(end) - offset, beat: t => pace.beat(t + offset), handle: sound.startTune(timed, lead) };
  };
  const follow = () => {
    const t = tune.handle.elapsed();
    if (!still.matches) spin = angle(tune.beat(t));
    while (tune?.next < tune.notes.length && tune.notes[tune.next].time <= t) pluck(tune.notes[tune.next++]);
    if (tune.energy) button.style.setProperty('--wound', clamp(1 - tune.beat(t) / tune.energy).toFixed(3));
    if (t > tune.tell) reveal();
    if (t > tune.end) { const { done } = tune; tune = null; done?.(); }
  };

  // ---------- Winding it up ----------

  const button = $('[data-wind]'), label = $('span', button), told = $('.after-tune').parentElement;
  const wind = { amount: 0, held: false, alone: false };
  const say = text => { if (label.textContent !== text) label.textContent = text; };
  const grab = () => {
    if (wind.held || wind.alone) return;
    button.style.minWidth = `${button.offsetWidth}px`;
    stop();
    wind.amount = 0;
    say('Carica…');
  };
  const release = () => {
    const energy = 2 + 22 * wind.amount, back = 1.5 * wind.amount, whole = wind.amount > .97;
    wind.held = wind.alone = false;
    const notes = FIRST.filter(item => item.beat < energy - .35).map(item => ({ ...item, velocity: item.beat % 3 ? .82 : 1 }));
    say(whole ? 'Senti' : 'Poca corda');
    play({
      notes, pace: spring(energy), lead: back * SOLO + .06, energy, end: energy - .2, tell: whole ? 21 * SOLO + 1.6 : Infinity,
      done: () => {
        button.style.setProperty('--wound', 0);
        say(whole ? 'Ancora' : 'Ancora un po’ di corda');
      },
    });
  };
  const reveal = () => { told.classList.add('is-told'); comb.classList.add('is-searching'); };
  button.addEventListener('pointerdown', event => {
    if (event.button) return;
    grab();
    wind.held = true;
    button.setPointerCapture(event.pointerId);
  });
  // A quick tap winds it all the way by itself
  ['pointerup', 'pointercancel'].forEach(name => button.addEventListener(name, () => {
    if (!wind.held) return;
    wind.held = false;
    if (wind.amount < .2) wind.alone = true; else release();
  }));
  button.addEventListener('click', event => { if (!event.detail && !wind.held) { grab(); wind.alone = true; } }); // keyboard
  button.addEventListener('contextmenu', event => event.preventDefault());
  const winding = passed => {
    if (!wind.held && !wind.alone) return;
    const before = wind.amount;
    wind.amount = Math.min(1, before + passed / 1.15);
    if (Math.floor(before * 13) !== Math.floor(wind.amount * 13)) sound.tick(.7, .8 + wind.amount * .5);
    button.style.setProperty('--wound', wind.amount.toFixed(3));
    spin = still.matches ? 0 : mix(spin, angle(-1.5 * wind.amount), .3);
    if (wind.amount === 1) { say('Lascia'); if (wind.alone) release(); }
  };

  // ---------- The missing note ----------

  const strum = notes => notes.forEach(([solid, frequency], order) => {
    sound.note(frequency, { after: order * .14, velocity: .95, deep: true });
    setTimeout(() => ring(solid), order * 140);
  });
  $('[data-fifth]').addEventListener('click', () => strum([[0, RE], [1, LA]]));
  $('[data-chord]').addEventListener('click', () => strum([[0, RE], [GUEST, FA], [1, LA]]));

  // The surname introduces itself with the seven notes nobody has heard yet
  let greeted = false;
  const greet = () => {
    greeted = true;
    FIRST.slice(7).forEach((item, index) => {
      sound.note(item.frequency, { after: index * .19, velocity: .6 });
      setTimeout(() => ring(index, .95), index * 190);
    });
  };

  const guest = { here: false, since: 0, landed: false };
  const FALL = .52;
  const guestLift = height => {
    const t = clock - guest.since;
    if (!guest.here) return height * smooth(t / .4);
    if (t < FALL && !still.matches) return height * (1 - (t / FALL) ** 2);
    if (!guest.landed) {
      guest.landed = true;
      ring(GUEST, 1.4);
      sound.knock(.55);
      sound.note(FA, { deep: true });
    }
    const bounce = clamp((t - FALL) / .24);
    return still.matches ? 0 : .5 * bounce * (1 - bounce);
  };

  // ---------- Both names at once ----------

  let ready = null; // the disc backs up to the first note, then starts
  $('[data-duet]').addEventListener('click', () => {
    stop();
    Object.values(names).flat().forEach(letter => letter.classList.remove('is-done', 'is-ringing'));
    sound.drawer();
    ready = { since: clock, from: spin };
  });
  const duet = () => {
    const mine = { duet: true, who: 'jad', deep: true, velocity: .85, pan: -.28 }, yours = { duet: true, who: 'tu', velocity: .95, pan: .24 };
    const [jay, ay, dee, ...rest] = SECOND;
    play({
      notes: [
        { ...jay, ...mine, beat: -3 }, { ...ay, ...mine, beat: -1 },
        ...[dee, ...rest].map(item => ({ ...item, ...mine })), ...FIRST.map(item => ({ ...item, ...yours })),
        { ...jay, ...mine }, { ...ay, ...mine }, { ...dee, ...mine, beat: 24 }, { ...FIRST[0], ...yours, beat: 24 },
      ],
      pace: together, lead: DUET, end: 24.25,
    });
  };

  // ---------- One lamp each ----------

  // D lights the first name, J the surname. In the photographs too, Daniele is on the left
  const step = $('.step-lamps'), headline = $('.loud', step), under = $('[data-under]', step);
  const lamps = ['d', 'j'].map(letter => ({ letter, key: $(`[data-lamp="${letter}"]`), held: new Set(), since: 0, until: 0, level: 0, lit: false }));
  if (matchMedia('(pointer: coarse)').matches) under.textContent = under.dataset.rest = 'Un dito a testa, insieme';
  let inRoom = false, bothFor = 0, whole = false;
  const hold = (lamp, by) => {
    if (!inRoom || lamp.held.has(by)) return;
    if (!lamp.held.size) lamp.since = clock;
    lamp.held.add(by);
  };
  const leave = (lamp, by) => {
    if (!lamp.held.delete(by) || lamp.held.size) return;
    if (clock - lamp.since < .3) lamp.until = clock + 4; // a quick press leaves it on for a while, like the lights on the stairs
  };
  for (const lamp of lamps) {
    lamp.key.addEventListener('pointerdown', event => { if (event.button) return; hold(lamp, event.pointerId); lamp.key.setPointerCapture(event.pointerId); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name => lamp.key.addEventListener(name, event => leave(lamp, event.pointerId)));
    lamp.key.addEventListener('click', event => { if (!event.detail && inRoom) lamp.until = clock + 4; }); // enter or space
    lamp.key.addEventListener('contextmenu', event => event.preventDefault());
  }
  const typed = (event, { letter }) => event.key?.toLowerCase() === letter || event.code === `Key${letter.toUpperCase()}`;
  addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const lamp = lamps.find(lamp => typed(event, lamp));
    if (lamp && inRoom) hold(lamp, 'keyboard');
  });
  addEventListener('keyup', event => lamps.forEach(lamp => { if (typed(event, lamp)) leave(lamp, 'keyboard'); }));
  addEventListener('blur', () => lamps.forEach(lamp => lamp.held.clear()));
  const dark = () => { lamps.forEach(lamp => { lamp.held.clear(); lamp.until = 0; lamp.lit = false; lamp.key.classList.remove('is-lit'); }); whole = false; bothFor = 0; sound.organ.stop(1.6); };
  const shine = passed => {
    for (const lamp of lamps) {
      const on = inRoom && (whole || lamp.held.size > 0 || clock < lamp.until);
      if (on !== lamp.lit) {
        lamp.lit = on;
        lamp.at = clock;
        lamp.key.classList.toggle('is-lit', on);
        sound.tick(on ? 1 : .6, on ? .5 : .4);
      }
      // A bulb: it stutters once, then warms up
      const t = clock - (lamp.at ?? -9), stutter = on && !still.matches && t < .16 ? (t < .05 ? .55 : t < .1 ? .12 : .7) : 1;
      lamp.level += ((on ? 1 : 0) - lamp.level) * (1 - Math.exp(-passed * (on ? 16 : 5.5)));
      lamp.shown = lamp.level * stutter;
    }
    const [mine, yours] = [lamps[1].lit, lamps[0].lit];
    if (mine || yours) sound.organ.set(+yours, +mine); else sound.organ.stop(1.2);
    bothFor = mine && yours ? bothFor + passed : 0;
    if (!whole) {
      const line = mine && yours ? 'Fermi così…' : yours ? 'Con la tua luce c’è il nome.' : mine ? 'Con la mia, il cognome.' : under.dataset.rest;
      if (under.textContent !== line) under.textContent = line;
    }
    if (bothFor > 1.5 && !whole) {
      whole = true;
      visit.together = 1;
      step.classList.add('is-whole');
      headline.innerHTML = 'Da solo ne leggi metà. <em>In due, tutto.</em>';
      $('.note', step).textContent = 'Re, Fa, La, Do: sono le note di D, T, A e J. La più bassa, quella che regge tutte le altre, è la tua.';
      under.textContent = 'Ora potete lasciare';
      [RE, FA, LA, 523.25, RE * 2, FA * 2, LA * 2].forEach((frequency, order) => {
        sound.note(frequency, { after: order * .13, velocity: .8, deep: order < 3 });
        setTimeout(() => ring(order, 1.1), order * 130);
      });
    }
  };

  // ---------- Every frame ----------

  // The last sentence, word by word
  const last = $('.step-last', section);
  let spoken = true, order = 0;
  const split = node => [...node.childNodes].forEach(child => {
    if (child.nodeType !== Node.TEXT_NODE) return split(child);
    child.replaceWith(...child.data.split(/(\s+)/).filter(Boolean).map(bit => {
      if (!bit.trim()) return bit;
      const word = Object.assign(document.createElement('span'), { className: 'word-in', textContent: bit });
      word.style.setProperty('--n', order++);
      return word;
    }));
  });
  split($('.loud', last));

  let list = [], drawnFor = '';
  animate(section, (now, passed) => {
    clock = now;
    measure(stage);
    if (drawnFor !== `${size.width}×${size.height}`) { list = poses(); drawnFor = `${size.width}×${size.height}`; }
    const phase = phaseOf(section);
    dim(section);
    settle(passed);

    winding(passed);
    if (ready) {
      const t = smooth((now - ready.since) / .7);
      spin = still.matches ? 0 : mix(ready.from, angle(-4), t);
      if (t === 1) { ready = null; duet(); }
    } else if (tune) {
      const home = tune.energy ? 2 : 5;
      if (Math.abs(phase - home) > .72) { stop(); say('Tieni premuto per caricare'); button.style.setProperty('--wound', 0); } else follow();
    } else if (!wind.held && !wind.alone) {
      spin = Math.atan2(Math.sin(spin), Math.cos(spin)) * Math.exp(-passed * 1.6);
      if (Math.abs(spin) < .0005) spin = 0;
    }
    if (phase > 2.3) reveal();
    if (!greeted && phase > -.16) { if (phase < .6) greet(); else greeted = true; }

    const pose = between(list, phase);
    const arriving = phase > 3.72 && phase < 5.42 || phase > 6.5; // the friend steps aside while the names are read
    if (arriving !== guest.here) { guest.here = arriving; guest.since = now; guest.landed = false; }
    const above = (size.height / 2 + pose.y) / pose.zoom + .4;
    const extra = guest.here || now - guest.since < .4 && guest.since > 0 ? 1 : 0;
    // Up close only the first two matter
    const near = part(phase, 2.4, 2.9) - part(phase, 4.3, 4.8), breath = still.matches ? 0 : .25;
    const glows = rung.map((at, index) => {
      const ember = pose.ember * (index > 1 && index < GUEST ? 1 - .75 * near : 1) * (1 + breath * Math.sin(now * 1.1 + index * .9));
      return Math.max(ember, force[index] * Math.exp((at - now) * 2.1));
    });
    const lifts = rung.map((at, index) => still.matches || index === GUEST ? 0 : .3 * force[index] * Math.sin(Math.PI * clamp((now - at) / .3)));
    if (extra) lifts[GUEST] = guestLift(above);
    if (spoken !== phase > (spoken ? 6.5 : 6.78)) { spoken = !spoken; last.classList.toggle('is-waiting', !spoken); }
    const evening = smooth(part(phase, 6.45, 6.95));
    const walls = smooth(part(phase, 5.5, 5.84) - part(phase, 6.28, 6.6));
    const inside = phase > 5.62 && phase < 6.5;
    if (inside !== inRoom) { inRoom = inside; if (!inside) dark(); }
    if (walls > 0) shine(passed);
    stage.style.setProperty('--veil', beside() ? 0 : smooth(part(phase, 4.5, 4.9) - part(phase, 5.2, 5.5)).toFixed(3));
    stage.style.setProperty('--edges', smooth(near).toFixed(3));
    const plain = $('.flat', stage); // no 3D here: the drawn name makes room for the words
    if (plain) {
      const aside = beside() ? smooth([2, 5].reduce((sum, at) => sum + part(phase, at - .6, at - .3) - part(phase, at + .3, at + .6), 0)) : 0;
      plain.style.translate = `${-25 * aside}% 0`;
      plain.style.scale = 1 - .5 * aside;
      plain.style.opacity = 1 - smooth(part(phase, 6.45, 6.75));
    }

    const busy = tune ? 1 : 0, recent = Math.exp((Math.max(...rung) - now) * 1.3);
    draw({
      ...pose,
      turn: pose.turn + spin * (1 - evening) + (tune || ready || walls > 0 ? 0 : drag.turn) + evening * (still.matches ? 0 : Math.sin(now * .35) * .28),
      extra, lifts, glows,
      rings: [busy * (.35 + .65 * recent), tune && !tune.energy ? .35 + .65 * recent : 0],
      lamps: [lamps[0].shown || 0, lamps[1].shown || 0, walls],
    }, passed);

    needle.classList.toggle('is-on', phase > 1.8 && phase < 2.3 || phase > 4.8 && phase < 5.35);
    needle.style.transform = `translate(${pose.x.toFixed(1)}px, ${(size.height / 2 + pose.y - (TABLE - .12) * Math.sin(pose.tilt) * pose.zoom - 26).toFixed(1)}px)`;
  }, {
    enter: () => {
      moveTo(stage);
      const title = $('[data-heard]', section);
      if (document.documentElement.classList.contains('has-heard') && title.dataset.heard) { title.innerHTML = title.dataset.heard; title.dataset.heard = ''; }
    },
    leave: () => { stop(); ready = null; wind.held = wind.alone = false; inRoom = false; dark(); },
  });
};
