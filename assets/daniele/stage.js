// One canvas for the whole page: the object is drawn once per frame, in whichever section holds it.
import { $, $$, clamp, mix, part, smooth } from './kit.js';
import { glyph } from './letters.js';
import { createObject } from './object.js';

const canvas = $('.solids');
let object = null;
const build = () => {
  try { object = createObject(canvas); } catch (error) { object = null; console.warn(error); }
};
build();
canvas.addEventListener('webglcontextlost', event => event.preventDefault());
canvas.addEventListener('webglcontextrestored', () => { build(); shown = ''; });
// Without WebGL 2 the names are simply written out
document.documentElement.classList.toggle('no-solids', !object);
if (!object) {
  canvas.hidden = true;
  $$('.stage').forEach((stage, index) => stage.insertAdjacentHTML('beforeend', `<p class="flat" aria-hidden="true">${[...['DANIELE', 'NICOLIA'][index]].map(glyph).join('')}</p>`));
}

// Which step of a section the reader is on: 1.5 is halfway between the second and the third
export const phaseOf = section => {
  const rests = $$('.step', section).map(step => step.offsetTop + step.offsetHeight - innerHeight + step.parentElement.offsetTop);
  const at = -section.getBoundingClientRect().top;
  if (at <= rests[0]) return (at - rests[0]) / innerHeight;
  for (let index = 1; index < rests.length; index++) if (at <= rests[index]) return index - 1 + (at - rests[index - 1]) / (rests[index] - rests[index - 1]);
  return rests.length - 1 + (at - rests.at(-1)) / innerHeight;
};
// Text leaves before it runs into the object
export const dim = section => {
  for (const step of $$('.step', section)) {
    const left = smooth(part(step.getBoundingClientRect().bottom, innerHeight * .5, innerHeight * .82));
    step.style.opacity = left.toFixed(3);
    step.classList.toggle('is-past', left < .05);
  }
};

export const size = { width: 1, height: 1, ratio: Math.min(devicePixelRatio || 1, 2) };
export const fit = (across, up = 6, most = 118) => Math.min(size.width * .94 / across, size.height * .5 / up, most);

// The object can be turned by hand, and always turns back
export const drag = { turn: 0, speed: 0, held: false, x: 0 };
canvas.addEventListener('pointerdown', event => {
  drag.held = true;
  drag.x = event.clientX;
  drag.speed = 0;
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (!drag.held) return;
  const moved = (event.clientX - drag.x) * .0085;
  drag.x = event.clientX;
  drag.turn += moved;
  drag.speed = mix(drag.speed, moved * 60, .4);
});
['pointerup', 'pointercancel'].forEach(name => canvas.addEventListener(name, () => { drag.held = false; }));
export const settle = passed => {
  if (drag.held) return;
  drag.turn += drag.speed * passed;
  drag.speed *= Math.exp(-passed * 3);
  drag.turn = Math.atan2(Math.sin(drag.turn), Math.cos(drag.turn)); // the short way round
  drag.turn *= Math.exp(-passed * (Math.abs(drag.speed) < .6 ? 2.6 : 0));
  if (Math.abs(drag.turn) < .0004) drag.turn = 0;
};

export const measure = stage => {
  if (stage.clientWidth === size.width && stage.clientHeight === size.height) return;
  size.width = stage.clientWidth;
  size.height = stage.clientHeight;
  shown = '';
};
export const moveTo = stage => {
  if (canvas.parentElement !== stage) { stage.prepend(canvas); shown = ''; }
};

let shown = '';
let slow = 0;
export const draw = (pose, passed) => {
  if (!object || object.lost()) return;
  // Slower phones get fewer pixels
  if (passed > .026) slow += 1; else if (slow > 0) slow -= .5;
  if (slow > 26 && size.ratio > 1) { size.ratio = Math.max(1, size.ratio * .8); slow = 0; shown = ''; }
  const key = JSON.stringify(pose, (_, value) => typeof value === 'number' ? +value.toFixed(4) : value);
  if (key === shown) return;
  shown = key;
  object.resize(size.width, size.height, size.ratio);
  object.render(pose);
};

// Poses set at given steps, with everything in between: [[phase, pose], …]
export const between = (poses, phase) => {
  const next = poses.findIndex(([at]) => at > phase);
  if (next === 0) return { ...poses[0][1] };
  if (next < 0) return { ...poses.at(-1)[1] };
  const [from, a] = poses[next - 1], [to, b] = poses[next];
  const t = smooth(clamp((phase - from) / (to - from)));
  return Object.fromEntries(Object.keys(b).map(name => [name, mix(a[name], b[name], t)]));
};
