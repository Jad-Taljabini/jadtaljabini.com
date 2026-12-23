// The birthday photo by candlelight. The light, the two flames and the smoke are painted on top of the real picture.
import { createPainter } from './gl.js';
import { clamp } from './kit.js';

// Where the wicks are, in parts of the picture
const WICKS = [[.3765, .5745], [.4535, .5885]];

const SCENE = `#version 300 es
precision highp float;
uniform sampler2D uPhoto;
uniform vec2 uSize, uWick0, uWick1, uAlive, uGone; // alive: how much of each flame is there; gone: seconds since it went out
uniform float uTime, uWind, uReady;
out vec4 color;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y);
}
float cloud(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .28 + noise(p * 4.3 + 3.) * .17; }

// One flame, standing on its wick. x and y are in flame heights, y upwards
vec3 flame(vec2 p, float seed, float alive, float wind) {
  if (alive < .01) return vec3(0.);
  float t = uTime * 1.9 + seed * 31.;
  float tall = alive * (1. + .10 * (noise(vec2(t * 1.7, seed)) - .5) - min(.45, abs(wind) * .38));
  float y = p.y / tall, up = max(y, 0.);
  float sway = (noise(vec2(t, up * 1.6 - t * 1.1)) - .5) * .16 * up + (noise(vec2(t * .43, 9.)) - .5) * .07 * up;
  float x = p.x - sway - wind * (up * .35 + up * up * .75);
  float body = .235 * sqrt(clamp(y + .035, 0., 1.)) * pow(clamp(1.03 - y, 0., 1.), .82) * 1.42 * (1. - .22 * abs(wind));
  float edge = smoothstep(1.15, .35, abs(x) / max(body, .0008)) * step(-.035, y) * step(y, 1.03);
  float hollow = 1. - .72 * exp(-pow(x / .055, 2.)) * smoothstep(.34, .03, y); // darker round the wick
  vec3 hot = mix(vec3(1., .30, .035), vec3(1., .74, .30), smoothstep(.95, .28, y) * edge);
  vec3 c = hot * edge * hollow * mix(5.4, 9.5, smoothstep(.02, .34, y) * smoothstep(1., .45, y));
  c += vec3(.06, .22, 1.) * edge * smoothstep(.17, .0, y) * 1.5; // the blue foot
  float far = length(vec2(x, (y - .42) * .62));
  c += vec3(1., .43, .12) * (exp(-far * 5.2) * .55 + exp(-far * 1.55) * .085) * alive;
  return c;
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uSize;
  float ratio = uSize.y / uSize.x, H = .092;
  vec2 q = vec2(uv.x, uv.y * ratio), w0 = vec2(uWick0.x, uWick0.y * ratio), w1 = vec2(uWick1.x, uWick1.y * ratio);
  // Hot air trembles
  vec2 a = q - w0, b = q - w1;
  float heat = uAlive.x * exp(-pow(a.x / .035, 2.)) * smoothstep(0., -.09, a.y) * smoothstep(-.4, -.1, a.y) + uAlive.y * exp(-pow(b.x / .035, 2.)) * smoothstep(0., -.09, b.y) * smoothstep(-.4, -.1, b.y);
  vec2 bend = (vec2(cloud(vec2(q.x * 40., q.y * 26. + uTime * 3.4)), cloud(vec2(q.x * 40. + 9., q.y * 26. + uTime * 3.4))) - .5) * .0045 * heat;
  vec3 photo = pow(texture(uPhoto, uv + bend).rgb, vec3(2.2));

  float f0 = uAlive.x * (.9 + .2 * noise(vec2(uTime * 7., 1.)) * noise(vec2(uTime * 2.3, 4.))), f1 = uAlive.y * (.9 + .2 * noise(vec2(uTime * 6.3, 5.)) * noise(vec2(uTime * 2.7, 8.)));
  vec2 l0 = a + vec2(-uWind * .03, .045), l1 = b + vec2(-uWind * .03, .045);
  float near = f0 / (1. + pow(length(l0) / .30, 2.)) + f1 / (1. + pow(length(l1) / .30, 2.));
  float lit = max(uAlive.x, uAlive.y);
  vec3 evening = vec3(.050, .056, .075) + vec3(.085, .052, .028) * lit;
  vec3 c = photo * (evening + vec3(1.02, .60, .30) * near * .98);

  // Smoke, for the ones that went out
  for (int i = 0; i < 2; i++) {
    float age = i == 0 ? uGone.x : uGone.y;
    vec2 p = i == 0 ? a : b;
    if (age > 7. || age < 0.) continue;
    float rise = -p.y / .42, top = age * .42;
    float x = p.x + (cloud(vec2(rise * 2.4 - age * .85, float(i) * 9. + 2.)) - .5) * .20 * rise + (noise(vec2(rise * 7. - age * 2., 3.)) - .5) * .028 * rise - uWind * .1 * rise;
    float wide = .0045 + .030 * rise;
    float thick = exp(-pow(x / wide, 2.)) * smoothstep(0., .03, rise) * smoothstep(top, top * .55, rise) * smoothstep(7., 2., age) * (.55 + .7 * cloud(vec2(rise * 9. - age * 3., x * 60.)));
    c = mix(c, vec3(.30, .30, .33) * (.35 + near), clamp(thick, 0., 1.) * .42 / (1. + rise * 1.5));
    c += vec3(1., .16, .02) * exp(-dot(p + vec2(0., .002), p + vec2(0., .002)) / .000009) * smoothstep(2.6, .2, age) * 2.; // the wick still glows
  }
  c += flame(vec2(a.x, -a.y) / H, 1., uAlive.x, uWind) + flame(vec2(b.x, -b.y) / H, 2., uAlive.y, uWind * .92);
  c = 1. - exp(-c * 1.55);
  c = pow(c, vec3(1. / 2.2));
  c += (hash(gl_FragCoord.xy + fract(uTime) * 71.) - .5) * .018;
  color = vec4(c, 1.) * uReady;
}`;

export const createCandles = (canvas, image) => {
  const painter = createPainter(canvas, { alpha: true });
  const paint = painter?.program(SCENE);
  if (!paint) return null;
  const photo = painter.texture();
  let ready = 0, there = false;
  image.decode().then(() => { photo.set(image); there = true; }).catch(() => {});
  return {
    draw({ ratio, time, passed, alive, gone, wind }) {
      if (painter.lost() || !there) return;
      ready = Math.min(1, ready + passed * 1.2);
      painter.resize(Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio));
      paint({ uPhoto: photo, uSize: [canvas.width, canvas.height], uWick0: WICKS[0], uWick1: WICKS[1], uAlive: alive, uGone: gone, uTime: time, uWind: wind, uReady: ready });
    },
  };
};

// How hard someone is blowing, from 0 to 1. Nothing is recorded, nothing leaves the page.
// Breath is plain noise, a voice is made of separate tones: only the first one counts.
// A private Safari window scrambles what a page hears, and some values stop being numbers:
// they count as silence, because one of them would put the candles out for good.
export const listen = async () => {
  const session = navigator.audioSession, before = session?.type;
  if (session) session.type = 'play-and-record';
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const context = new (window.AudioContext || window.webkitAudioContext)();
  if (context.state === 'suspended') await context.resume().catch(() => {});
  const meter = context.createAnalyser();
  meter.fftSize = 2048;
  meter.smoothingTimeConstant = 0;
  context.createMediaStreamSource(stream).connect(meter);
  const wave = new Uint8Array(meter.fftSize), spectrum = new Float32Array(meter.frequencyBinCount);
  const bin = frequency => Math.round(frequency / context.sampleRate * meter.fftSize);
  const bands = [[260, 520], [520, 1040], [1040, 2080], [2080, 4160]].map(ends => ends.map(bin));
  let quiet = .01, heard = 0, plain = 0;
  return {
    level() {
      meter.getByteTimeDomainData(wave);
      meter.getFloatFrequencyData(spectrum);
      const loud = Math.sqrt(wave.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / wave.length);
      heard += 1;
      quiet += (Math.min(loud, .06) - quiet) * (heard < 15 ? .25 : loud < quiet ? .08 : .0015); // the room, on its own
      // How far each band is from flat, in decibels: about -2.5 for noise, much less for a voice
      const flat = bands.reduce((sum, [from, to]) => {
        let logs = 0, power = 0;
        for (let index = from; index < to; index++) { const decibels = spectrum[index] > -140 ? spectrum[index] : -140; logs += decibels; power += 10 ** (decibels / 10); }
        return sum + logs / (to - from) - 10 * Math.log10(power / (to - from));
      }, 0) / bands.length;
      plain += (clamp((flat + 6.2) / 2.2) - plain) * .3;
      return clamp((loud - quiet * 1.7 - .007) / .05) * plain || 0;
    },
    stop() {
      stream.getTracks().forEach(track => track.stop());
      context.close().catch(() => {});
      if (session) session.type = before === 'auto' ? 'auto' : 'playback';
    },
  };
};

// The light the flames throw on the tablecloth, painted once. After that only its strength changes, which costs nothing:
// as a style sheet with a mask, Safari had to paint the whole table again at every frame.
const WARM = [[0, 255, 190, 110, 1], [.14, 236, 142, 62, .82], [.34, 188, 92, 34, .5], [.58, 110, 50, 20, .2], [.8, 110, 50, 20, 0]];
const FADE = [[0, 1], [.22, .8], [.48, .3], [.76, 0]];
export function createGlow(table) {
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), linen = new Image();
  if (!pen) return;
  canvas.className = 'glow';
  canvas.setAttribute('aria-hidden', 'true');
  let width = 0, height = 0;
  const paint = () => {
    if (table.clientWidth === width && table.clientHeight === height) return;
    [width, height] = [table.clientWidth, table.clientHeight];
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.style.width = '95vmax';
    const x = width * .74, y = height * .46, reach = canvas.offsetWidth;
    canvas.style.width = '';
    [canvas.width, canvas.height] = [Math.round(width * ratio), Math.round(height * ratio)];
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    const cover = Math.max(width / linen.naturalWidth, height / linen.naturalHeight), w = linen.naturalWidth * cover, h = linen.naturalHeight * cover;
    pen.drawImage(linen, (width - w) / 2, (height - h) / 2, w, h);
    const warm = pen.createRadialGradient(x, y, 0, x, y, reach), fade = pen.createRadialGradient(x, y, 0, x, y, reach);
    for (let index = 1; index < WARM.length; index++) {
      const [from, ...a] = WARM[index - 1], [to, ...b] = WARM[index];
      for (let step = 0; step <= 12; step++) {
        const k = step / 12, alpha = a[3] + (b[3] - a[3]) * k, tint = [0, 1, 2].map(part => (alpha ? (a[part] * a[3] * (1 - k) + b[part] * b[3] * k) / alpha : b[part]).toFixed(2));
        warm.addColorStop(from + (to - from) * k, `rgba(${tint}, ${alpha.toFixed(4)})`);
      }
    }
    for (const [stop, alpha] of FADE) fade.addColorStop(stop, `rgba(0, 0, 0, ${alpha})`);
    pen.globalCompositeOperation = 'multiply';
    pen.fillStyle = warm;
    pen.fillRect(0, 0, width, height);
    pen.globalCompositeOperation = 'destination-in';
    pen.fillStyle = fade;
    pen.fillRect(0, 0, width, height);
    pen.globalCompositeOperation = 'source-over';
  };
  linen.onload = () => {
    table.prepend(canvas);
    paint();
    table.classList.add('is-glowing');
    new ResizeObserver(paint).observe(table);
  };
  linen.src = '/assets/daniele/lino.webp';
}
