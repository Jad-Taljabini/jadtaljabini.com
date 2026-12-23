// The unlisted page: opens as a copy of the homepage, then shows what is under it.
import { beach } from './beach.js';
import { run } from './descent.js';
import { ending } from './ending.js';
import { finale } from './finale.js';
import { $, $$, animate, clamp, glide, inline, jump, mix, once, pageY, part, smooth, still, wait } from './kit.js';
import { glyph } from './letters.js';
import { mountain } from './mountain.js';
import * as sound from './music.js';
import { FIRST } from './score.js';
import { READ_NAME } from './object.js';
import { candles, graduation, startup, tickets } from './scenes.js';
import { dim, drag, draw, fit, measure, moveTo, phaseOf, settle, size } from './stage.js';
import { till } from './till.js';
import { workshop } from './workshop.js';

const root = document.documentElement;
$$('[data-glyph]').forEach(slot => { slot.innerHTML = glyph(slot.dataset.glyph); });
$$('main svg').forEach(inline);

// ---------- Sound ----------

const volume = $('.volume');
let silenced = false;
const wake = () => sound.unlock();
['pointerup', 'touchend', 'click', 'keydown'].forEach(name => addEventListener(name, wake, { passive: true }));
volume.addEventListener('click', () => {
  silenced = !silenced;
  sound.mute(silenced);
  volume.setAttribute('aria-pressed', String(!silenced));
  if (!silenced) sound.note(FIRST[0].frequency, { velocity: .8 });
});

// ---------- The knock ----------

const desk = $('.desk');
const bar = $('.bar');
const heading = $('.hero-text');
const handle = $('[data-open]');
let rattled = 0, opening = false;

const uncover = () => {
  if (!root.classList.contains('is-twin')) return;
  const before = [bar.offsetWidth, heading.offsetHeight];
  // It stays closed until somebody opens it: browsers keep a page silent before the first click, and scrolling is not one
  root.classList.replace('is-twin', 'is-closed');
  root.classList.remove('is-startled');
  rattled = performance.now();
  if (still.matches) return;
  bar.animate([{ width: `${before[0]}px`, overflow: 'clip' }, { width: `${bar.offsetWidth}px`, overflow: 'clip' }], { duration: 800, easing: 'cubic-bezier(.2, .75, .15, 1)' });
  heading.animate([{ height: `${before[1]}px` }, { height: `${heading.offsetHeight}px` }], { duration: 900, easing: 'cubic-bezier(.2, .75, .15, 1)' });
};

const knock = strength => {
  desk.classList.remove('is-knocked');
  void desk.offsetWidth;
  desk.classList.add('is-knocked');
  sound.knock(strength);
};

const overture = async () => {
  const clock = $('#local-time');
  clock.textContent = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' }).format(new Date());
  if (document.hidden) await new Promise(shown => document.addEventListener('visibilitychange', shown, { once: true }));
  // Anyone who tries to use the page finds out right away
  let hurry;
  const impatient = new Promise(done => { hurry = done; });
  const signs = ['wheel', 'touchmove', 'keydown', 'pointerdown'];
  signs.forEach(name => addEventListener(name, hurry, { passive: true, once: true }));
  const pause = ms => Promise.race([wait(ms), impatient]);
  const [first, second] = $$('.toc');

  await pause(2300);
  first.classList.add('is-on');
  knock(.8);
  await pause(1000);
  second.classList.add('is-on');
  knock(1);
  await pause(190);
  knock(1);
  await pause(620);
  root.classList.add('is-startled');
  await wait(still.matches ? 0 : 380);
  uncover();
  signs.forEach(name => removeEventListener(name, hurry));
};
history.scrollRestoration = 'manual'; // a reload starts from the closed drawer
overture();

const open = async () => {
  if (opening) return;
  opening = true;
  uncover();
  const closed = root.classList.contains('is-closed'), from = scrollY;
  root.classList.remove('is-closed');
  Promise.race([sound.unlock(), wait(500)]).then(() => sound.drawer());
  desk.classList.add('is-pulled');
  await wait(still.matches ? 0 : 520);
  // An address that names a section leads there
  const named = closed && document.getElementById(location.hash.slice(1))?.closest('main > :not(.hero)');
  if (named) jump(pageY(named)); else if (Math.abs(scrollY - from) < 4) await glide(pageY($('#oggetto')), 1.5);
  desk.classList.remove('is-pulled');
  opening = false;
};
handle.addEventListener('click', open);
$('.secret').addEventListener('click', open);
// While it is closed any click will do, and the keys that would scroll. Scrolling only makes it rattle
addEventListener('click', event => { if (root.classList.contains('is-closed') && !event.target.closest('.volume, .skip')) open(); });
addEventListener('keydown', event => {
  if (!root.classList.contains('is-closed') || event.target.closest?.('a, button') || ![' ', 'Enter', 'ArrowDown', 'PageDown', 'End'].includes(event.key)) return;
  event.preventDefault();
  open();
});
const rattle = event => {
  if (!root.classList.contains('is-closed') || event.deltaY < 0 || scrollY + innerHeight < root.scrollHeight - 2 || performance.now() - rattled < 1100) return;
  rattled = performance.now();
  knock(.6);
  if (!still.matches) handle.animate({ scale: [1, 1.12, .97, 1.05, 1] }, { duration: 560, easing: 'ease-out' });
};
['wheel', 'touchmove'].forEach(name => addEventListener(name, rattle, { passive: true }));

// ---------- Letters ----------

const chapters = $$('[data-letter]');
const letters = $$('.spell a');
const strike = index => {
  letters[index].classList.add('is-lit');
  chapters[index].classList.add('is-lit');
};
chapters.forEach((chapter, index) => {
  once($('.word', chapter), () => {
    const passed = chapter.getBoundingClientRect().bottom < 0; // skipped with a link: light it, but quietly
    strike(index);
    if (passed) return;
    sound.note(FIRST[index].frequency, { after: still.matches ? 0 : .3 });
    if (sound.audible()) root.classList.add('has-heard');
  });
});
letters.forEach((link, index) => link.addEventListener('click', () => sound.note(FIRST[index].frequency)));

let current = null;
const tint = $('meta[name="theme-color"]');
const bands = $$('[data-tint]');
const locate = () => {
  const under = bands.findLast(band => band.getClientRects().length && band.getBoundingClientRect().top <= 40);
  tint.content = under ? under.dataset.tint : '#f4efe4';
  const middle = innerHeight * .45;
  let next = null;
  for (const chapter of chapters) if (chapter.getBoundingClientRect().top <= middle) next = chapter;
  if (next && next === chapters.at(-1) && next.getBoundingClientRect().bottom <= middle) next = null;
  if (next === current) return;
  current = next;
  if (current) strike(chapters.indexOf(current));
  letters.forEach((link, index) => link.classList.toggle('is-current', chapters[index] === current));
};

// ---------- The object ----------

const first = $('.object'), firstStage = $('.stage', first);
animate(first, (now, passed) => {
  measure(firstStage);
  const phase = phaseOf(first);
  dim(first);
  settle(passed);
  const reading = smooth(part(phase, .3, .92));
  const sway = still.matches ? 0 : Math.sin(now * .55) * .09 * (1 - reading);
  draw({
    turn: mix(.35 * clamp(phase, -1, 0), READ_NAME, reading) + sway + drag.turn,
    tilt: mix(.5, .03, reading),
    zoom: mix(fit(11.4, 6.8), fit(8.5, 3.6), reading),
    y: -size.height * (size.width < 700 ? .15 : .11),
  }, passed);
}, { enter: () => moveTo(firstStage) });

addEventListener('scroll', locate, { passive: true });
addEventListener('resize', locate);
locate();

// Blocks that fade in, as on the homepage
const appear = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-in'); appear.unobserve(entry.target); }
}, { rootMargin: '0px 0px -12% 0px' });
$$('[data-reveal]').forEach(element => appear.observe(element));

[mountain, run, beach, startup, workshop, tickets, graduation, candles, finale, till, ending].forEach(scene => scene());
