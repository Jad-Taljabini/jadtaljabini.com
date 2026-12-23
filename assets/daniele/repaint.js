// A page cannot take a photo of itself. This paints the receipt's screen onto a canvas instead,
// reading every position and colour from the real thing, so that swapping the two goes unnoticed.
import { $, $$ } from './kit.js';

const SKEW = Math.tan(-8 * Math.PI / 180); // the slant of the drawer mark

// Paper grain: the same picture the style sheet lays over the page
const grain = async ratio => {
  const { backgroundImage } = getComputedStyle(document.body, '::after');
  const address = backgroundImage.match(/^url\("(.*)"\)$/)?.[1];
  if (!address) return null;
  const image = new Image();
  image.src = address.replaceAll('\\"', '"');
  await image.decode();
  const tile = document.createElement('canvas');
  tile.width = tile.height = Math.round(180 * ratio);
  tile.getContext('2d').drawImage(image, 0, 0, tile.width, tile.height);
  return tile;
};

export const repaint = async ratio => {
  const width = document.documentElement.clientWidth, height = innerHeight;
  const texture = await grain(ratio).catch(() => null);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const pen = canvas.getContext('2d');
  pen.scale(canvas.width / width, canvas.height / height);

  const pill = ({ left, top, width: w, height: h }, radius, inset = 0) => {
    const r = Math.min(radius, h / 2, w / 2) - inset, x = left + inset, y = top + inset, right = left + w - inset, bottom = top + h - inset;
    pen.beginPath();
    pen.moveTo(x + r, y);
    pen.arcTo(right, y, right, bottom, r);
    pen.arcTo(right, bottom, x, bottom, r);
    pen.arcTo(x, bottom, x, y, r);
    pen.arcTo(x, y, right, y, r);
    pen.closePath();
  };
  const fade = (x0, y0, x1, y1, ...stops) => {
    const made = pen.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([at, color]) => made.addColorStop(at, color));
    return made;
  };
  const shadow = (y, blur, color) => { pen.shadowColor = color; pen.shadowBlur = blur * ratio; pen.shadowOffsetY = y * ratio; };
  const visible = element => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';

  // One character at a time, where the browser put it
  const range = document.createRange();
  const write = root => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!node.data.trim() || parent.closest('.sr-only, svg') || !visible(parent)) continue;
      const style = getComputedStyle(parent);
      pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      pen.fillStyle = style.color;
      pen.textBaseline = 'alphabetic';
      if (root.classList.contains('receipt')) shadow(0, .6, 'rgb(35 34 30 / .45)');
      const rise = pen.measureText('x').fontBoundingBoxAscent;
      const text = style.textTransform === 'uppercase' ? node.data.toUpperCase() : node.data;
      for (let index = 0; index < text.length; index++) {
        if (!text[index].trim()) continue;
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const place = range.getClientRects()[0];
        if (place?.width) pen.fillText(text[index], place.left, Math.round((place.top + rise) * ratio) / ratio);
      }
      shadow(0, 0, 'transparent');
    }
  };

  const mark = element => {
    const place = element.getBoundingClientRect(), side = element.offsetWidth;
    pen.save();
    pen.translate(place.left + place.width / 2, place.top + place.height / 2);
    pen.transform(1, SKEW, 0, 1, 0, 0);
    $$('i', element).forEach((bar, index) => {
      pen.fillStyle = getComputedStyle(bar).backgroundColor;
      const from = index ? 0 : side * .22;
      pen.fillRect(from - side / 2, index * 6 - 8, side - from, 4);
    });
    pen.restore();
  };

  const draw = drawing => {
    if (!visible(drawing)) return;
    const place = drawing.getBoundingClientRect(), [x, y, w, h] = drawing.getAttribute('viewBox').split(' ').map(Number);
    const stretched = drawing.getAttribute('preserveAspectRatio') === 'none';
    const across = place.width / w, down = stretched ? place.height / h : across;
    pen.save();
    pen.translate(place.left - x * across, place.top - y * down);
    pen.scale(across, down);
    for (const shape of $$('path, rect', drawing)) {
      const style = getComputedStyle(shape);
      if (style.display === 'none') continue;
      const form = new Path2D(shape.getAttribute('d') || '');
      if (shape.localName === 'rect') form.rect(+shape.getAttribute('x'), 0, +shape.getAttribute('width'), 1);
      if (style.fill !== 'none') { pen.fillStyle = style.fill; pen.fill(form, style.fillRule); }
      if (style.stroke !== 'none') { pen.strokeStyle = style.stroke; pen.lineWidth = parseFloat(style.strokeWidth); pen.lineCap = style.strokeLinecap; pen.lineJoin = style.strokeLinejoin; pen.stroke(form); }
    }
    pen.restore();
  };

  // ---------- Wall and slot ----------

  const band = $('.till-band').getBoundingClientRect();
  pen.fillStyle = '#14171a';
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = fade(0, band.top, 0, band.bottom, [0, '#14171a'], [1, '#1a1a16']);
  pen.fillRect(0, band.top, width, band.height);

  const slot = $('.slot'), body = slot.getBoundingClientRect();
  shadow(12, 26, 'rgb(0 0 0 / .4)');
  pen.fillStyle = fade(0, body.top, 0, body.bottom, [0, '#292c26'], [1, '#20231e']);
  pill(body, 16);
  pen.fill();
  shadow(0, 0, 'transparent');
  pen.strokeStyle = fade(0, body.top, 0, body.bottom, [0, 'rgb(255 255 255 / .1)'], [.12, 'rgb(255 255 255 / .04)'], [1, 'rgb(255 255 255 / .04)']);
  pen.lineWidth = 1;
  pill(body, 16, .5);
  pen.stroke();
  const led = $('.led', slot).getBoundingClientRect();
  [[6.5, 'rgb(63 155 92 / .1)'], [3.5, getComputedStyle($('.led', slot)).backgroundColor]].forEach(([r, color]) => {
    pen.fillStyle = color;
    pen.beginPath();
    pen.arc(led.left + led.width / 2, led.top + led.height / 2, r, 0, 7);
    pen.fill();
  });
  pen.fillStyle = 'rgb(243 238 226 / .08)';
  pill($('.reprint', slot).getBoundingClientRect(), 99);
  pen.fill();
  pen.fillStyle = '#060706';
  pill($('.slit', slot).getBoundingClientRect(), 4);
  pen.fill();
  write(slot);
  $$('svg', slot).forEach(draw);

  // ---------- Paper ----------

  const receipt = $('.receipt'), { left, right, bottom, width: wide, top } = receipt.getBoundingClientRect(), edge = Math.ceil(top * ratio) / ratio;
  const paper = { left, right, bottom, width: wide, top: edge, height: bottom - edge };
  pen.beginPath();
  pen.moveTo(paper.left, paper.top);
  pen.lineTo(paper.right, paper.top);
  const teeth = Math.ceil(paper.width / 10), start = paper.left + (paper.width - teeth * 10) / 2;
  pen.lineTo(paper.right, paper.bottom - 5);
  for (let tooth = teeth - 1; tooth >= 0; tooth--) {
    pen.lineTo(Math.min(paper.right, start + tooth * 10 + 5), paper.bottom);
    pen.lineTo(Math.max(paper.left, start + tooth * 10), paper.bottom - 5);
  }
  pen.closePath();
  shadow(22, 20, 'rgb(0 0 0 / .45)');
  pen.fillStyle = fade(0, paper.top, 0, paper.bottom, [0, '#e9e4d6'], [46 / paper.height, '#f6f2e7'], [1, '#f9f6ed']);
  pen.fill();
  shadow(0, 0, 'transparent');
  pen.save();
  pen.clip();
  [[paper.left, 1], [paper.right, -1]].forEach(([edge, way]) => {
    pen.fillStyle = fade(edge, 0, edge + way * 11, 0, [0, 'rgb(0 0 0 / .13)'], [.4, 'rgb(0 0 0 / .05)'], [1, 'rgb(0 0 0 / 0)']);
    pen.fillRect(edge - 11, paper.top, 22, paper.height);
  });
  pen.fillStyle = fade(0, paper.top, 0, paper.top + 16, [0, 'rgb(0 0 0 / .28)'], [1, 'rgb(0 0 0 / 0)']);
  pen.fillRect(paper.left, paper.top, paper.width, 16);
  pen.restore();

  for (const part of receipt.children) {
    if (!visible(part)) continue;
    const lines = getComputedStyle(part).backgroundImage.split('linear-gradient').length - 1, place = part.getBoundingClientRect();
    pen.fillStyle = 'rgb(35 34 30 / .55)';
    for (let line = 0; line < lines; line++) {
      for (let x = 0; x < place.width; x += 6) pen.fillRect(place.left + x, place.top + line * 3, Math.min(3, place.width - x), 1);
    }
  }
  pen.fillStyle = 'rgb(35 34 30 / .4)';
  $$('.r-items i', receipt).forEach(leader => {
    const place = leader.getBoundingClientRect();
    for (let x = place.left + .75; x < place.right; x += 3) { pen.beginPath(); pen.arc(x, place.bottom - .75, .75, 0, 7); pen.fill(); }
  });
  write(receipt);
  $$('.drawer-mark', receipt).forEach(mark);
  $$('svg', receipt).forEach(draw);

  // ---------- Glass bar ----------

  const bar = $('.bar'), glass = bar.getBoundingClientRect();
  // Blurred by shrinking what lies under it, half at a time, and stretching it back
  let under = canvas, from = [glass.left - 24, glass.top - 24, glass.width + 48, glass.height + 48].map(value => value * ratio);
  const reach = from.map(value => value / ratio);
  for (let step = 0; step < 5; step++) {
    const half = document.createElement('canvas');
    half.width = Math.max(1, Math.round(from[2] / 2));
    half.height = Math.max(1, Math.round(from[3] / 2));
    half.getContext('2d').drawImage(under, ...from, 0, 0, half.width, half.height);
    under = half;
    from = [0, 0, half.width, half.height];
  }
  pen.save();
  pill(glass, 99);
  pen.clip();
  pen.drawImage(under, ...reach);
  pen.fillStyle = 'rgb(255 252 244 / .64)';
  pen.fillRect(glass.left, glass.top, glass.width, glass.height);
  pen.restore();
  pen.strokeStyle = fade(0, glass.top, 0, glass.top + 5, [0, 'rgb(255 255 255 / .5)'], [1, 'rgb(255 255 255 / 0)']);
  pill(glass, 99, 1.5);
  pen.stroke();
  pen.strokeStyle = 'rgb(26 26 22 / .08)';
  pill(glass, 99, .5);
  pen.stroke();
  const current = $('.spell a.is-current', bar);
  if (current) { pen.fillStyle = getComputedStyle(current).backgroundColor; pill(current.getBoundingClientRect(), 10); pen.fill(); }
  write(bar);
  $$('.drawer-mark', bar).forEach(mark);
  $$('svg', bar).forEach(draw);

  if (texture) {
    pen.globalAlpha = .16;
    for (let y = 0; y < height; y += 180) for (let x = 0; x < width; x += 180) pen.drawImage(texture, x, y, 180, 180);
    pen.globalAlpha = 1;
  }
  return canvas;
};
