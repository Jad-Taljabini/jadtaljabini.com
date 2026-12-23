// From the mountain to the sea, all in one go: a hundred and twelve metres of path, two people and what falls out of their backpacks.
import { $, $$, animate, clamp, count, glide, jump, mix, pageY, part, smooth, still, wait } from './kit.js';
import * as sound from './music.js';

const FRAMES = 14, COLUMNS = 7;
// The path is not quite straight: metres from the middle, for a place along the strip
const bend = level => { const y = (.5 - level) * 116.4; return .42 * Math.sin(y * .13) + .2 * Math.sin(y * .31 + 1); };

// What the hour does to the colours of the two of them
const HOURS = [
  [0, [.5, .62, -12, 0]], [.3, [.56, .66, -10, 0]], [.46, [.76, .86, 0, .16]], [.6, [.88, 1, 0, .22]], [.76, [1.02, 1, 0, .06]], [1, [1.12, 1, 0, 0]],
];
const hour = level => {
  const next = Math.max(1, HOURS.findIndex(([at]) => at >= level));
  const [[from, a], [to, b]] = [HOURS[next - 1], HOURS[next]];
  const t = part(level, from, to);
  return a.map((value, index) => mix(value, b[index], t));
};

export const run = () => {
  const strip = $('.run');
  const crew = $('.run-crew');
  const height = $('.height b', strip);
  const runners = $$('.runner', strip).map((element, index) => ({ element, figure: $('i', element), index }));
  const cones = $('.cones', strip), rays = $('.rays', strip), mist = $$('.mist', strip);
  const near = $$('.near img', strip), lost = $$('.lost', strip);
  const dust = $('.dust', strip), pen = dust.getContext('2d');
  const grains = [];

  // The pictures of the way down are heavy: fetched when the reader is one chapter away
  new IntersectionObserver((entries, observer) => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    strip.classList.add('is-near');
    $$('img[data-src]', strip).forEach(image => { image.src = image.dataset.src; });
    // Phones see a third of the width, and get a picture of that
    const small = innerWidth <= 700 ? 's' : '';
    $$('[data-tile]', strip).forEach(async image => { image.src = `/assets/daniele/discesa-${image.dataset.tile}${small}.webp?v=1`; await image.decode().catch(() => {}); image.classList.add('is-in'); });
  }, { rootMargin: '250% 0px' }).observe(strip);

  let before = scrollY, stride = 0, speed = 0, foot = 0;
  animate(strip, (now, passed) => {
    const top = strip.getBoundingClientRect().top, long = strip.offsetHeight, metre = long / 74.8;
    const moved = scrollY - before;
    before = scrollY;
    const feet = crew.getBoundingClientRect().top - top + runners[0].element.offsetTop + runners[0].element.offsetHeight * .86;
    const level = clamp(feet / long), middle = clamp((innerHeight * .5 - top) / long);
    speed = mix(speed, passed ? Math.abs(moved) / passed / innerHeight : 0, .2); // screens per second
    height.textContent = `${count(Math.round(middle < .49 ? mix(1900, 272, middle / .49) : mix(272, 0, part(middle, .49, .9))))} m`;
    height.parentElement.classList.toggle('is-low', middle > .78);

    stride += Math.min(Math.abs(moved) / (innerHeight * .085), passed * 26);
    if (Math.floor(stride / Math.PI) !== foot) {
      foot = Math.floor(stride / Math.PI);
      if (speed > .12) {
        sound.footstep(clamp(.35 + speed * .4));
        if (!still.matches) for (const { element } of runners) for (let i = 0; i < 5; i++) grains.push({ x: element.offsetLeft + element.offsetWidth * (.35 + Math.random() * .12), y: element.offsetTop + element.offsetHeight * .84, u: (Math.random() - .5) * 46, v: -20 - Math.random() * 40, age: 0, size: 5 + Math.random() * 11, level });
      }
    }
    sound.rush.set(speed / 2.6);

    const [bright, rich, turn, warm] = hour(level), dark = 1 - smooth(part(level, .28, .52));
    for (const { element, figure, index } of runners) {
      const phase = stride / (2 * Math.PI) * FRAMES + index * 3;
      const frame = Math.floor(phase % FRAMES);
      figure.style.backgroundPosition = `${(frame % COLUMNS) / (COLUMNS - 1) * 100}% ${Math.floor(frame / COLUMNS) * 100}%`;
      const own = level + index * -.012, wander = Math.sin(now * (.9 + index * .37) + index * 2) * .07;
      element.style.transform = `translateX(${((bend(own) + (index ? .52 : -.5) + wander) * metre).toFixed(1)}px)`;
      figure.style.filter = `brightness(${bright.toFixed(3)}) saturate(${rich.toFixed(3)}) hue-rotate(${turn.toFixed(1)}deg) sepia(${warm.toFixed(3)})`;
    }
    cones.style.opacity = (dark * (.92 + .08 * Math.sin(now * 23))).toFixed(3);
    cones.style.transform = `translateX(${(bend(level) * metre + Math.sin(stride) * 9).toFixed(1)}px)`;
    strip.style.setProperty('--dark', dark.toFixed(3));

    // Fog in the valley, then the sun through what is left of it
    const fog = smooth(part(-top, innerHeight * .1, innerHeight * .8)) * (1 - smooth(part(middle, .4, .62)));
    mist.forEach((layer, index) => {
      layer.style.opacity = (fog * (index ? .34 : .5)).toFixed(3);
      layer.style.backgroundPosition = `${(now * (index ? 14 : -9)).toFixed(1)}px ${(-(scrollY * (index ? 1.25 : 1.08)) + now * 4).toFixed(1)}px`;
    });
    rays.style.opacity = (smooth(part(middle, .36, .5)) * (1 - smooth(part(middle, .62, .78))) * (.85 + .15 * Math.sin(now * .7))).toFixed(3);

    // Nearer than the ground: passes faster
    const drift = middle * long - innerHeight * .5;
    for (const image of near) image.style.transform = `translateY(${((+image.dataset.at * long - drift - innerHeight * .5) * .42).toFixed(1)}px) scaleX(${image.dataset.flip || 1})`;
    for (const thing of lost) {
      const at = +thing.dataset.at, gap = (at - level) * long / innerHeight; // screens still to go
      thing.style.transform = `translateY(${(gap * innerHeight * .2).toFixed(1)}px)`;
      thing.firstElementChild.style.transform = `rotate(${(+thing.dataset.lean + gap * 170 * +thing.dataset.spin).toFixed(1)}deg) scale(${(1 + .12 * Math.cos(clamp(gap, -1, 1) * Math.PI)).toFixed(3)})`;
    }

    // Dust behind the boots
    const w = crew.clientWidth, h = crew.clientHeight;
    if (dust.width !== w || dust.height !== h) { dust.width = w; dust.height = h; }
    pen.clearRect(0, 0, w, h);
    for (let i = grains.length - 1; i >= 0; i--) {
      const grain = grains[i];
      grain.age += passed * 1.5;
      if (grain.age >= 1) { grains.splice(i, 1); continue; }
      grain.x += grain.u * passed;
      grain.y += grain.v * passed - moved;
      const light = Math.round(mix(58, 214, smooth(part(grain.level, .25, .8))));
      const size = grain.size * (1 + grain.age * 2.6), cloud = pen.createRadialGradient(grain.x, grain.y, 0, grain.x, grain.y, size);
      cloud.addColorStop(0, `rgb(${light} ${Math.round(light * .88)} ${Math.round(light * .72)} / ${(.3 * (1 - grain.age)).toFixed(3)})`);
      cloud.addColorStop(1, `rgb(${light} ${Math.round(light * .88)} ${Math.round(light * .72)} / 0)`);
      pen.fillStyle = cloud;
      pen.fillRect(grain.x - size, grain.y - size, size * 2, size * 2);
    }
  }, { margin: '10% 0px', leave: () => { sound.rush.stop(); speed = 0; grains.length = 0; } });

  // Slowly, as the leaflet says. Then a branch snaps.
  const dash = t => { // quick off the mark, brakes at the water
    const up = .2, down = .16, top = 1 / (1 - up / 2 - down / 2);
    if (t < up) return top * t * t / (2 * up);
    if (t < 1 - down) return top * (t - up / 2);
    return 1 - top * (1 - t) ** 2 / (2 * down);
  };
  $('[data-flee]').addEventListener('click', async () => {
    const start = pageY(strip) - innerHeight * .28;
    if (still.matches) return jump(pageY($('#agosto')));
    if (!await glide(start, 2.8, { ease: t => t })) return;
    await wait(260);
    sound.twig();
    crew.classList.add('is-startled');
    await wait(720);
    crew.classList.remove('is-startled');
    glide(pageY($('#agosto')), 5.2, { ease: dash });
  });
};
