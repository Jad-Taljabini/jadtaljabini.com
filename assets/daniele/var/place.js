// The beach: what stands on it and never moves.
import { ground } from './engine.js';
import { chain, pitch, roll, shift, size, yaw } from './space.js';

const linear = hex => [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map(v => (v / 255) ** 2.2);
const stand = (mesh, x, z, turn = 0, scale = 1, extra = {}) => ({ mesh, a: chain(shift(x, ground(x, z) - (extra.sink || 0), z), yaw(turn), size(scale)), gloss: .85, ...extra });

export const TOWEL = [2.6, -11.6]; // where he throws himself at the end, as on the page
export const MONITOR = [-3.4, -7.6];

export const scenery = () => {
  const items = [stand('parasol', 3.5, -12.3, .4, 1, { gloss: .7 }), stand('towel', TOWEL[0], TOWEL[1], .16, 1.12, { gloss: .95 })];
  // The rows of a lido, as on every Italian beach
  for (let row = 0; row < 2; row++) for (let i = 0; i < 7; i++) {
    const x = -25 + i * 2.9 + (row ? .5 : 0), z = -9.6 - row * 3.4;
    items.push(stand('parasol', x, z, i * .8, .98, { gloss: .7, tint: row ? [1, 1, 1] : [1, 1, 1], mirror: !row }), stand('lounger', x - .62, z + .35, 3.05 + (i % 3) * .05, .95, { mirror: false }), stand('lounger', x + .62, z + .3, 3.2 - (i % 2) * .08, .95, { mirror: false }));
  }
  for (const [x, z, s, m, t] of [[-15, -29, 1.2, 1, 0], [-22, -33, 1.35, 2, 1], [-6.5, -34, 1.1, 2, 2.4], [3, -31, 1.25, 1, 4], [11, -35, 1.4, 2, 3.1], [19, -30, 1.15, 1, 5.2], [28, -34, 1.4, 2, .6], [-33, -30, 1.3, 1, 2], [39, -38, 1.5, 1, 1.1], [-46, -38, 1.5, 2, 4.4]]) items.push(stand(`pine${m}`, x, z, t, s, { gloss: .95, sink: .3, mirror: s > 1.2 }));
  for (let i = 0; i < 22; i++) { const x = -44 + i * 4.2 + Math.sin(i * 7.3) * 1.6, z = -20.5 - Math.abs(Math.sin(i * 3.7)) * 7; items.push(stand('scrub', x, z, i * 2.1, .8 + .5 * Math.abs(Math.sin(i * 5.1)), { gloss: .95, sink: .12, mirror: false })); }
  return items;
};
export { linear, stand };
