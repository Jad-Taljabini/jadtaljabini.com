// Small tools shared by every scene.
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const mix = (from, to, t) => from + (to - from) * t;
export const part = (value, from, to) => clamp((value - from) / (to - from)); // how far value is between two others
export const smooth = t => { const s = clamp(t); return s * s * (3 - 2 * s); };
export const wait = ms => new Promise(done => setTimeout(done, ms));
export const still = matchMedia('(prefers-reduced-motion: reduce)');
export const count = number => number.toLocaleString('it-IT', { useGrouping: 'always' });
export const decimal = (number, digits = 2) => number.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits });

// What happened during the visit, for the receipt. It lives in this variable and nowhere else.
export const visit = { prints: 0, swims: 0, best: Infinity, startups: 0, rides: 0, flights: 0, smiles: 0, together: 0, card: '' };

// Somebody small who may be on the page, and may be blowing on the candles
export const guest = { breath: 0 };

// One animation loop for the whole page. A scene gets frames only while its element is near the screen.
const scenes = new Set();
let looping = false;
let last = 0;
const loop = now => {
  const passed = Math.min(.05, (now - last) / 1000);
  last = now;
  for (const scene of scenes) scene(now / 1000, passed);
  looping = scenes.size > 0;
  if (looping) requestAnimationFrame(loop);
};
export const animate = (element, frame, { margin = '0px', enter, leave } = {}) => {
  new IntersectionObserver(entries => {
    const { isIntersecting } = entries.at(-1);
    if (isIntersecting === scenes.has(frame)) return;
    if (isIntersecting) { scenes.add(frame); enter?.(); } else { scenes.delete(frame); leave?.(); }
    if (scenes.size && !looping) { looping = true; last = performance.now(); requestAnimationFrame(loop); }
  }, { rootMargin: margin }).observe(element);
};

// Runs once, the first time an element reaches a given height of the screen
export const once = (element, action, margin = '0px 0px -25% 0px') => {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    action();
  }, { rootMargin: margin });
  observer.observe(element);
};

export const pageY = element => element.getBoundingClientRect().top + scrollY;
export const jump = top => scrollTo({ top, behavior: 'instant' });

// Scrolls the page by hand. Resolves to false if the reader takes over.
export const glide = (to, seconds, { ease = smooth, each } = {}) => new Promise(done => {
  const from = scrollY;
  const began = performance.now();
  let taken = false;
  const events = ['wheel', 'touchstart', 'keydown', 'mousedown'];
  const take = () => { taken = true; };
  events.forEach(name => addEventListener(name, take, { passive: true }));
  const finish = result => { events.forEach(name => removeEventListener(name, take)); done(result); };
  if (still.matches || seconds <= 0) { jump(to); return finish(true); }
  const step = now => {
    if (taken) return finish(false);
    const t = clamp((now - began) / 1000 / seconds);
    jump(mix(from, to, ease(t)));
    each?.(t);
    if (t < 1) requestAnimationFrame(step); else finish(true);
  };
  requestAnimationFrame(step);
});

// Copies shared drawings into the page, so that style sheets can move their parts in every browser
export const inline = drawing => {
  for (let uses = $$('use', drawing); uses.length; uses = $$('use', drawing)) {
    for (const use of uses) {
      const copy = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      copy.innerHTML = $(use.getAttribute('href')).innerHTML;
      const x = use.getAttribute('x') || 0, y = use.getAttribute('y') || 0;
      if (+x || +y) copy.setAttribute('transform', `translate(${x} ${y})`);
      use.replaceWith(copy);
    }
  }
};
