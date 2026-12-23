// The workshop, the motorbike and the road outside, painted as one picture.
// The road is a film. Its light falls on the chrome, and the lower strip of every frame is what the mirrors see.
import { createPainter } from './gl.js';

// Of the photographs: where the instrument sits on the motorbike, and the point the workshop is looking at
export const GAUGE = [767.5, 478], VANISH = [784, 392];
export const FILM = { width: 1280, height: 976, front: 720 };

const SCENE = `#version 300 es
precision highp float;
uniform sampler2D uShop, uBike, uFilm;
uniform vec2 uSize;
uniform float uRatio, uTime;
uniform vec4 uShopAt;  // the vanishing point on the screen, pixels per picture pixel, how far out of focus
uniform vec4 uBikeAt;  // the instrument on the screen, pixels per picture pixel, lean
uniform vec3 uRoad;    // the middle of the film, its horizon, pixels per picture pixel
uniform float uDoor, uThrough, uLamp, uDim, uRide, uGlow, uSun, uSoft, uBright, uFilmed;
out vec4 color;

const vec2 SHOP = vec2(1536., 1024.), GAUGE = vec2(${GAUGE.map(n => n.toFixed(1)).join(', ')}), VANISH = vec2(${VANISH.map(n => n.toFixed(1)).join(', ')});
const float FRONT = ${(FILM.front / FILM.height).toFixed(6)};

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 light(vec3 c) { return pow(c, vec3(2.2)); }

// The front half of the film: 0 to 1, from the top left
vec3 film(vec2 q, float lod) {
  q = clamp(q, vec2(.003), vec2(.997));
  return light(textureLod(uFilm, vec2(q.x, q.y * FRONT), lod).rgb);
}
vec3 road(vec2 view) {
  // Past the edges of the film everything goes on along its own line, towards the same far point
  const vec2 far = vec2(.5, 300. / 720.);
  vec2 d = (view - uRoad.xy) / (uRoad.z * vec2(1280., 720.)), room = (mix(vec2(.004), vec2(.996), step(0., d)) - far) / (d + vec2(1e-5));
  vec3 c = film(far + d * min(1., min(room.x, room.y)), 0.);
  // Headlamps look ahead: under the front wheel it is dark
  return c * mix(1., .16, smoothstep(.2, .6, d.y));
}

// The workshop, focused or not. Eight samples on a disc: a wide lens leaves discs, not squares
vec3 shop(vec2 at, float blur) {
  if (at.y > 1016.) at.y = 2032. - at.y; // a longer floor for tall screens
  vec2 uv = at / SHOP;
  float base = max(0., log2(1. / (uShopAt.z * uRatio)));
  if (blur < .05) return light(textureLod(uShop, uv, base).rgb);
  vec3 sum = light(textureLod(uShop, uv, blur * .8 + base).rgb);
  float reach = exp2(blur) * 1.5;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7854 + .4;
    sum += light(textureLod(uShop, uv + vec2(cos(a), sin(a)) * reach / SHOP, blur * .8 + base).rgb);
  }
  return sum / 9.;
}

vec4 bike(vec2 at, float lod) {
  vec2 uv = at / SHOP;
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return vec4(0.);
  return textureLod(uBike, uv, lod);
}

void main() {
  vec2 view = vec2(gl_FragCoord.x, uSize.y * uRatio - gl_FragCoord.y) / uRatio;
  vec2 across = view / uSize;
  vec3 result = vec3(0.);

  // ---------- Outside ----------
  bool outside = uFilmed > .5 && uDoor > .001;
  if (outside) result = road(view);

  // ---------- The workshop, until it is behind us ----------
  if (uThrough < .999) {
    float zoom = exp(uThrough * 3.4);
    vec2 at = (view - uShopAt.xy) / (uShopAt.z * zoom) + VANISH;
    float edge = mix(658., 60., uDoor);
    bool column = at.x > 465. && at.x < 1104. && at.y > 56.;
    float open = column ? smoothstep(edge - 1., edge + 3., at.y) * (1. - smoothstep(654., 660., at.y)) : 0.;
    vec2 from = column && at.y < edge ? vec2(at.x, at.y + 658. - edge) : at;
    vec3 inside = shop(from, uShopAt.w);
    // Going through the door smears the walls
    if (uThrough > .02) for (int i = 1; i < 6; i++) inside = mix(inside, shop((from - VANISH) * (1. - float(i) * .022 * uThrough) + VANISH, uShopAt.w + uThrough * 2.), 1. / float(i + 1));
    // The last slat has a lip
    if (column && at.y < edge && uDoor > .002) inside *= 1. - .75 * smoothstep(edge - 13., edge - 3., at.y);
    // The headlamp, on the metal and on the floor
    vec2 spot = (at - vec2(784., 470.)) / vec2(250., 190.);
    float lamp = exp(-dot(spot, spot) * 1.6) + .55 * exp(-pow(length(spot) - .92, 2.) * 14.);
    inside *= 1. + uLamp * lamp * vec3(2.9, 2.6, 2.05) * (1. - uDoor * .85);
    inside += uLamp * .02 * exp(-dot(spot, spot) * .7) * vec3(1., .9, .7);
    // What comes in from the street when the door goes up
    float floorLight = smoothstep(655., 690., at.y) * exp(-(at.y - 655.) / 170.) * smoothstep(520., 260., abs(at.x - 784.) - (at.y - 655.) * .55);
    if (outside) inside += film(vec2(.5, .35), 5.5) * floorLight * uDoor * 1.5 * (.4 + inside * 4.);
    // Quieter where there is something to read, and dark beyond the edges of the photograph
    vec2 text = (at - vec2(784., 360.)) / vec2(520., 420.);
    inside *= mix(1., .3, uDim * (1. - smoothstep(.45, 1.15, length(text))));
    inside *= mix(1., .52, uDim);
    vec2 beyond = smoothstep(vec2(-6., 0.), vec2(60., 150.), at) * vec2(smoothstep(-6., 60., SHOP.x - at.x), 1. - smoothstep(960., 1420., at.y));
    inside = mix(vec3(.0035, .0026, .002), inside, mix(1., beyond.x * beyond.y, step(uSize.x, uSize.y)));
    inside *= uBright;
    result = mix(inside, result, outside ? open : open * 0.);
    if (!outside && uDoor > .001) result = mix(result, vec3(.004, .006, .012), open);
  }

  // ---------- The motorbike ----------
  float c = cos(uBikeAt.w), s = sin(uBikeAt.w);
  vec2 q = view - uBikeAt.xy;
  q = vec2(q.x * c + q.y * s, q.y * c - q.x * s) / uBikeAt.z + GAUGE;
  float base = max(0., log2(1. / (uBikeAt.z * uRatio)));
  float soft = uSoft * smoothstep(110., 480., length(q - GAUGE));
  vec4 metal = bike(q, base + soft * .7);
  if (soft > .1) {
    for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; metal += bike(q + vec2(cos(a), sin(a)) * exp2(soft) * 1.3, base + soft * .7); }
    metal /= 7.;
  }

  // The mirrors: glass that swells a little, so that it sees more
  float side = q.x < 768. ? 0. : 1.;
  vec2 d = (q - vec2(mix(149.5, 1384.5, side), 216.5)) / 129.5;
  float r = length(d);
  if (r < 1.) {
    vec2 bent = d * (.76 + .27 * r * r);
    float u = 1. - (mix(.37, .63, side) + bent.x * .345), v = .53 + bent.y * .49;
    vec3 seen = light(textureLod(uShop, vec2(.5 - bent.x * .3 + (side - .5) * .3, .42 + bent.y * .4), 4.6).rgb) * .55 * uBright;
    if (uFilmed > .5) seen = mix(seen, light(textureLod(uFilm, vec2(clamp(u, .006, .994) * .3, FRONT + clamp(v, .012, .988) * (1. - FRONT)), 0.).rgb) * 1.6, uRide);
    seen *= .9 * (1. - .55 * smoothstep(.8, 1., r));
    seen += vec3(.03, .035, .045) * smoothstep(.3, 1., dot(normalize(d + 1e-4), vec2(-.5, -.86))) * r * mix(.5, .25, uRide);
    result = mix(result, seen, smoothstep(1., .985, r));
  }

  if (metal.a > .003) {
    vec3 paint = light(metal.rgb / metal.a);
    float lum = dot(paint, vec3(.25, .6, .15)), rich = max(paint.r, max(paint.g, paint.b)) - min(paint.r, min(paint.g, paint.b));
    float chrome = smoothstep(.1, .62, lum) * (1. - smoothstep(.12, .4, rich));
    float tank = smoothstep(.06, .3, paint.r - paint.g) * smoothstep(690., 830., q.y);
    // By the lamps of the workshop
    float left = exp(-pow((q.x - 120.) / 430., 2.)), right = exp(-pow((q.x - 1420.) / 430., 2.));
    vec3 lamps = vec3(1., .74, .48) * (.42 + .75 * left + .75 * right) + vec3(.1, .13, .2) * .6;
    vec3 here = paint * lamps * .82 + chrome * vec3(1., .72, .44) * (left + right) * .12;
    here *= mix(1., .8, uSoft * .3) * uBright;
    // By whatever the road throws at it
    if (uRide > .001 && uFilmed > .5) {
      float x = .5 + (view.x / uSize.x - .5) * .8;
      vec3 above = film(vec2(x, .06), 5.) * .6 + film(vec2(.5, .14), 6.) * .4, ahead = film(vec2(x, .42), 5.2), below = film(vec2(.5, .85), 5.6);
      vec3 out_ = paint * (above * 1.05 + ahead * .5 + below * .16 + vec3(.012, .017, .03));
      // Chrome is a crooked mirror, the tank a round one: lamps overhead slide down it towards the rider
      out_ += chrome * film(vec2(x + (lum - .4) * .35, mix(.62, .02, smoothstep(.1, .85, lum))), 3.4) * .85;
      float roll = clamp((q.y - 800.) / 224., 0., 1.);
      out_ += tank * film(vec2(.5 + (q.x - 768.) / 620. * .5, mix(.4, .0, roll)), 2.6) * mix(.34, .12, roll) * vec3(1., .82, .74);
      here = mix(here, out_, uRide);
    }
    // The instrument lights what is around it
    float near = length((q - GAUGE) * vec2(1., .9));
    here += paint * vec3(1., .82, .58) * uGlow * exp(-max(near - 78., 0.) / 62.) * .5;
    result = mix(result, here, metal.a);
  }

  // ---------- The end of the road ----------
  result = pow(clamp(result, 0., 1.), vec3(1. / 2.2));
  float corner = length((across - .5) * vec2(1., .9));
  result *= 1. - .34 * smoothstep(.42, .82, corner) * (1. - uSun);
  result += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .022 * (1. - uSun);
  if (uSun > 0.) {
    float away = length((view - vec2(uRoad.x + uSize.x * .015, uRoad.y - 6.)) / max(uSize.x, uSize.y));
    result += vec3(1., .72, .3) * exp(-away * 7.) * uSun * .8;
    result = mix(result, vec3(230., 177., 73.) / 255., 1. - smoothstep(uSun * 1.75 - .7, uSun * 1.75, away + .0001));
  }
  color = vec4(clamp(result, 0., 1.), 1.);
}`;

export const createGarage = canvas => {
  const painter = createPainter(canvas);
  if (!painter) return null;
  const paint = painter.program(SCENE);
  if (!paint) return null;
  const { gl } = painter;
  const shop = painter.texture({ mips: true }), bike = painter.texture({ mips: true }), film = painter.texture({ mips: true });
  let bright = 0, loaded = false, filmed = false, shown = -1;

  return {
    lost: painter.lost,
    // Fetched when the chapter is near
    load: async () => {
      const fetched = async (texture, address, premultiplied) => {
        const image = new Image();
        image.src = address;
        await image.decode();
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiplied);
        texture.set(image);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      };
      await Promise.all([fetched(shop, '/assets/daniele/officina.webp', false), fetched(bike, '/assets/daniele/moto.webp', true)]);
      loaded = true;
    },
    // A new frame of the film, if there is one
    show(video) {
      if (video.readyState < 2 || video.currentTime === shown) return;
      shown = video.currentTime;
      film.set(video);
      filmed = true;
    },
    draw({ width, height, ratio, passed, shopAt, bikeAt, road, door, through, lamp, dim, ride, glow, sun, soft, time }) {
      if (painter.lost()) return;
      if (loaded) bright = Math.min(1, bright + passed * 1.4);
      painter.resize(Math.round(width * ratio), Math.round(height * ratio));
      paint({
        uShop: shop, uBike: bike, uFilm: film, uSize: [width, height], uRatio: ratio, uTime: time, uShopAt: shopAt, uBikeAt: bikeAt, uRoad: road,
        uDoor: door, uThrough: through, uLamp: lamp, uDim: dim, uRide: ride, uGlow: glow, uSun: sun, uSoft: soft, uBright: bright, uFilmed: filmed ? 1 : 0,
      });
    },
  };
};
