// The eleven capitals drawn for this page, and the solids cut from them.
// A solid reads as one letter from one side and as another from the side next to it:
// it is what two extruded letters, crossed at a right angle, have in common.

export const TALL = 1.8; // letter height, with the letter width as the unit

// Closed contours on a 100 × 180 grid: [x, y, corner radius]. The second contour onwards are holes.
const GLYPHS = {
  A: [[[0, 0], [28, 0], [33.7, 34], [66.3, 34], [72, 0], [100, 0], [70, 180], [30, 180]], [[38.3, 62], [50, 130, 2], [61.7, 62]]],
  B: [[[0, 0], [100, 0, 40], [100, 94, 26], [94, 96, 0], [94, 180, 40], [0, 180]], [[34, 29], [66, 29, 15], [66, 78, 15], [34, 78]], [[34, 105], [61, 105, 14], [61, 151, 14], [34, 151]]],
  C: [[[0, 0, 50], [100, 0, 50], [100, 64], [66, 64], [66, 30, 16], [34, 30, 16], [34, 150, 16], [66, 150, 16], [66, 116], [100, 116], [100, 180, 50], [0, 180, 50]]],
  D: [[[0, 0], [100, 0, 48], [100, 180, 48], [0, 180]], [[34, 30], [66, 30, 18], [66, 150, 18], [34, 150]]],
  E: [[[0, 0], [100, 0], [100, 30], [34, 30], [34, 76], [88, 76], [88, 104], [34, 104], [34, 150], [100, 150], [100, 180], [0, 180]]],
  I: [[[0, 0], [100, 0], [100, 30], [67, 30], [67, 150], [100, 150], [100, 180], [0, 180], [0, 150], [33, 150], [33, 30], [0, 30]]],
  J: [[[0, 0, 50], [100, 0, 50], [100, 180], [66, 180], [66, 30, 16], [34, 30, 16], [34, 64], [0, 64]]],
  L: [[[0, 0], [100, 0], [100, 30], [34, 30], [34, 180], [0, 180]]],
  N: [[[0, 0], [32, 0], [32, 104], [68, 0], [100, 0], [100, 180], [68, 180], [68, 76], [32, 180], [0, 180]]],
  O: [[[0, 0, 50], [100, 0, 50], [100, 180, 50], [0, 180, 50]], [[34, 30, 16], [66, 30, 16], [66, 150, 16], [34, 150, 16]]],
  T: [[[33, 0], [67, 0], [67, 150], [100, 150], [100, 180], [0, 180], [0, 150], [33, 150]]],
};

// Replace every corner with a short arc.
const rounded = contour => contour.flatMap(([x, y, radius = 3], index) => {
  const [px, py] = contour.at(index - 1);
  const [nx, ny] = contour[(index + 1) % contour.length];
  const before = Math.hypot(px - x, py - y);
  const after = Math.hypot(nx - x, ny - y);
  const ux = (px - x) / before, uy = (py - y) / before;
  const vx = (nx - x) / after, vy = (ny - y) / after;
  const half = Math.acos(Math.min(1, Math.max(-1, ux * vx + uy * vy))) / 2;
  const cut = Math.min(radius / Math.tan(half), before / 2, after / 2);
  if (cut < .01) return [[x, y]];
  const reach = cut * Math.tan(half) / Math.sin(half);
  const bx = ux + vx, by = uy + vy, bisector = Math.hypot(bx, by);
  const cx = x + bx / bisector * reach, cy = y + by / bisector * reach;
  const from = Math.atan2(y + uy * cut - cy, x + ux * cut - cx);
  let sweep = Math.atan2(y + vy * cut - cy, x + vx * cut - cx) - from;
  if (sweep > Math.PI) sweep -= 2 * Math.PI;
  if (sweep < -Math.PI) sweep += 2 * Math.PI;
  const steps = Math.max(2, Math.ceil(Math.abs(sweep) * (radius > 10 ? 7 : 2)));
  const r = cut * Math.tan(half);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const angle = from + sweep * step / steps;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  });
});

const cache = new Map();
export const contours = letter => {
  if (!cache.has(letter)) {
    cache.set(letter, GLYPHS[letter].map(contour => {
      const line = rounded(contour).map(([x, y]) => [+(x / 100).toFixed(5), +(y / 100).toFixed(5)]);
      // Arcs that meet share a point: keep it once
      return line.filter(([x, y], index) => { const [px, py] = line.at(index - 1); return Math.hypot(x - px, y - py) > 1e-4; });
    }));
  }
  return cache.get(letter);
};

// SVG path in a 100 × 180 box, y down.
export const outline = letter => contours(letter)
  .map(line => `M${line.map(([x, y]) => `${+(x * 100).toFixed(2)} ${+(180 - y * 100).toFixed(2)}`).join('L')}Z`).join('');

export const glyph = letter => `<svg class="glyph" viewBox="-1 -1 102 182" aria-hidden="true"><path fill-rule="evenodd" d="${outline(letter)}"/></svg>`;

// ---------- Solids ----------

// Where a letter is filled between two heights: [left at the bottom, left at the top, right at the bottom, right at the top].
const spans = (shape, low, high) => {
  const crossings = [];
  for (const line of shape) {
    line.forEach(([x0, y0], index) => {
      const [x1, y1] = line[(index + 1) % line.length];
      const bottom = Math.min(y0, y1), top = Math.max(y0, y1);
      if (top - bottom < 1e-9 || bottom > low + 1e-7 || top < high - 1e-7) return;
      const at = y => x0 + (x1 - x0) * (y - y0) / (y1 - y0);
      crossings.push([at(low), at(high)]);
    });
  }
  crossings.sort((p, q) => p[0] + p[1] - q[0] - q[1]);
  const filled = [];
  for (let i = 0; i + 1 < crossings.length; i += 2) filled.push([...crossings[i], ...crossings[i + 1]]);
  return filled;
};
const unique = values => [...values].sort((p, q) => p - q).filter((value, index, list) => !index || value - list[index - 1] > 1e-6);
const covers = (list, value, side) => list.some(span => value > span[side] && value < span[side + 2]);

// Watertight triangles in (a, y, b): a runs along the first letter, b along the second.
export const solid = (first, second) => {
  const heights = unique([first, second].flatMap(shape => shape.flatMap(line => line.map(point => point[1]))));
  const slabs = heights.slice(1).map((high, index) => ({
    low: heights[index], high,
    a: spans(first, heights[index], high),
    b: spans(second, heights[index], high),
  }));
  // Every coordinate in use at a given height, from the slab below and the slab above, so that neighbours share vertices.
  const grid = heights.map((_, index) => Object.fromEntries(['a', 'b'].map(axis => [axis, unique([
    ...(slabs[index - 1]?.[axis] || []).flatMap(span => [span[1], span[3]]),
    ...(slabs[index]?.[axis] || []).flatMap(span => [span[0], span[2]]),
  ])])));
  const triangles = [];
  const face = (p, q, r, normal) => {
    const u = q.map((value, axis) => value - p[axis]), v = r.map((value, axis) => value - p[axis]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.hypot(...n) < 1e-10) return;
    triangles.push(n[0] * normal[0] + n[1] * normal[1] + n[2] * normal[2] > 0 ? [p, q, r] : [p, r, q]);
  };
  // Stitch the bottom edge of a wall to its top edge.
  const wall = (bottom, top, normal) => {
    const along = (line, index) => index / (line.length - 1);
    let i = 0, j = 0;
    while (i < bottom.length - 1 || j < top.length - 1) {
      const lower = i < bottom.length - 1 && (j === top.length - 1 || along(bottom, i + 1) <= along(top, j + 1));
      if (lower) { face(bottom[i], bottom[i + 1], top[j], normal); i += 1; } else { face(top[j], top[j + 1], bottom[i], normal); j += 1; }
    }
  };
  const between = (list, from, to) => [from, ...list.filter(value => value > from + 1e-6 && value < to - 1e-6), to];

  slabs.forEach(({ low, high, a, b }, index) => {
    for (const [al0, al1, ar0, ar1] of a) for (const [bl0, bl1, br0, br1] of b) {
      const acrossB = [between(grid[index].b, bl0, br0), between(grid[index + 1].b, bl1, br1)];
      const acrossA = [between(grid[index].a, al0, ar0), between(grid[index + 1].a, al1, ar1)];
      wall(acrossB[0].map(value => [al0, low, value]), acrossB[1].map(value => [al1, high, value]), [-1, 0, 0]);
      wall(acrossB[0].map(value => [ar0, low, value]), acrossB[1].map(value => [ar1, high, value]), [1, 0, 0]);
      wall(acrossA[0].map(value => [value, low, bl0]), acrossA[1].map(value => [value, high, bl1]), [0, 0, -1]);
      wall(acrossA[0].map(value => [value, low, br0]), acrossA[1].map(value => [value, high, br1]), [0, 0, 1]);
    }
  });
  heights.forEach((y, index) => {
    const below = slabs[index - 1], above = slabs[index];
    const { a, b } = grid[index];
    for (let i = 0; i + 1 < a.length; i++) for (let j = 0; j + 1 < b.length; j++) {
      const middle = [(a[i] + a[i + 1]) / 2, (b[j] + b[j + 1]) / 2];
      const under = !!below && covers(below.a, middle[0], 1) && covers(below.b, middle[1], 1);
      const over = !!above && covers(above.a, middle[0], 0) && covers(above.b, middle[1], 0);
      if (under === over) continue;
      const normal = [0, under ? 1 : -1, 0];
      const corner = (s, t) => [a[i + s], y, b[j + t]];
      face(corner(0, 0), corner(1, 0), corner(1, 1), normal);
      face(corner(0, 0), corner(1, 1), corner(0, 1), normal);
    }
  });
  return triangles;
};

// ---------- Distance field ----------

// Signed distance to each letter's outline, side by side in one image. The shader reads it for shadows, occlusion and edges.
export const distanceField = (letters, perUnit, pad) => {
  const cellWidth = Math.round((1 + 2 * pad) * perUnit), height = Math.round((TALL + 2 * pad) * perUnit);
  const width = cellWidth * letters.length;
  const data = new Float32Array(width * height);
  letters.forEach((letter, cell) => {
    const edges = contours(letter).flatMap(line => line.map((point, index) => {
      const next = line[(index + 1) % line.length];
      const dx = next[0] - point[0], dy = next[1] - point[1];
      return [point[0], point[1], dx, dy, 1 / (dx * dx + dy * dy)];
    }));
    for (let row = 0; row < height; row++) {
      const y = (row + .5) / perUnit - pad;
      for (let column = 0; column < cellWidth; column++) {
        const x = (column + .5) / perUnit - pad;
        let nearest = Infinity, inside = false;
        for (const [ex, ey, dx, dy, inverse] of edges) {
          const px = x - ex, py = y - ey;
          const t = Math.min(1, Math.max(0, (px * dx + py * dy) * inverse));
          const ox = px - dx * t, oy = py - dy * t;
          nearest = Math.min(nearest, ox * ox + oy * oy);
          if ((ey > y) !== (ey + dy > y) && x < ex + dx * (y - ey) / dy) inside = !inside;
        }
        data[row * width + cell * cellWidth + column] = Math.sqrt(nearest) * (inside ? -1 : 1);
      }
    }
  });
  return { data, width, height, cellWidth };
};
