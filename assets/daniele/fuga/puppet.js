// The passenger of flight DN 003, small and out of the film: one canvas that goes wherever he goes.
// He has his own light, and his shadow falls on the page behind him.
import * as T from '../volo/three.min.js';
import { passenger } from '../volo/daniele.js';
import { group, shadow } from '../volo/model.js';

const FIELD = 30, WAIST = .95, REST = .199; // the size the head was modelled at
export const REACH = 2.45; // metres of room he may need on each side of the point that holds him

// Sun, sky and the edge of light behind him, for every kind of place on the page
const LIGHTS = {
  day: { sun: [0xffe2b9, 2.19], rim: [0xffdda0, 3.02], sky: [0xf9f4ff, 0xd9b7ac, 1.55], from: [-3.3, 4.6, 4.8], shade: .3 },
  dark: { sun: [0xffe6c8, 2.35], rim: [0xffd29a, 5.2], sky: [0xcdd8f0, 0x7a675c, 1.5], from: [-3.3, 4.6, 4.8], shade: .36 },
  woods: { sun: [0xd8e5ff, 2], rim: [0xb4d0ff, 5], sky: [0xaec2e6, 0x4a5a54, 1.4], from: [-2.2, 5.4, 4.4], shade: .36 },
  candles: { sun: [0xffb061, 2.7], rim: [0xff9a48, 1.6], sky: [0xffc58c, 0x6b3417, .74], from: [-5.2, .6, 3.6], shade: .42 },
  gloom: { sun: [0x9db2e2, .85], rim: [0x9fb6ee, 2.6], sky: [0x8ea2cf, 0x2b3148, .8], from: [-2.6, 3.4, 4.2], shade: .3 }, // the candles are out
  film: { sun: [0xffe2b9, 2.19], rim: [0xffdda0, 3.02], sky: [0xf9f4ff, 0xd9b7ac, 1.55], from: [-3.3, 4.6, 4.8], shade: 0 },
  sea: { sun: [0xfff0cf, 2.3], rim: [0xcdf6ff, 2.2], sky: [0xe9fbff, 0x4fb3b8, 1.6], from: [-2.6, 4.6, 6], shade: 0 },
};

export function createPuppet() {
  const canvas = document.createElement('canvas');
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(FIELD, 1, .05, 400);
  // From the point that holds him down to his feet: tilt of the view, swing, facing, somersault
  const held = group(scene), swing = group(held), hung = group(swing), turn = group(hung), tumble = group(turn, 0, WAIST, 0);
  const dan = passenger(tumble);
  dan.root.position.y = -WAIST;
  const head = dan.chest.children.find(part => Math.abs(part.scale.x - REST) < 1e-4);
  const sole = shadow(turn, 0, .02, .92, .5, .55);

  const sun = new T.DirectionalLight(0xffffff, 1), rim = new T.DirectionalLight(0xffffff, 1), sky = new T.HemisphereLight(0xffffff, 0xffffff, 1);
  scene.add(sun, sun.target, rim, rim.target, sky);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = .009;
  Object.assign(sun.shadow.camera, { left: -2.3, right: 2.3, top: 2.3, bottom: -2.3, near: .5, far: 16 });
  const wall = new T.Mesh(new T.PlaneGeometry(90, 90), new T.ShadowMaterial({ opacity: .3, transparent: true }));
  wall.position.z = -.34;
  wall.receiveShadow = true;
  scene.add(wall);

  // The surface of the sea, painted only where he is: the water itself belongs to the page
  const veil = new T.Mesh(new T.PlaneGeometry(9, 9), new T.MeshBasicMaterial({ color: 0x2b98a2, transparent: true, opacity: .7, depthWrite: false, premultipliedAlpha: true }));
  Object.assign(veil.material, { blending: 5, blendSrc: 206, blendDst: 205 }); // his own alpha times the colour
  veil.renderOrder = 9;
  veil.visible = false;
  swing.add(veil);

  const glow = { sun: new T.Color(), rim: new T.Color(), sky: new T.Color(), ground: new T.Color(), from: new T.Vector3(...LIGHTS.day.from), powers: null };
  const tone = new T.Color(), way = new T.Vector3(), shallow = new T.Color(0x2fa9a8), abyss = new T.Color(0x0c5478);
  const light = (name, k, flame) => {
    const out = name === 'candles' && flame < .3, { sun: a, rim: b, sky: c, from, shade } = LIGHTS[out ? 'gloom' : name] || LIGHTS.day, lit = name === 'candles' && !out ? .5 + .5 * flame : 1;
    const powers = [a[1] * lit, b[1] * lit, c[2] * lit, shade], first = !glow.powers;
    glow.powers = first ? powers : glow.powers.map((value, index) => value + (powers[index] - value) * k);
    const share = first ? 1 : k;
    glow.sun.lerp(tone.set(a[0]), share); glow.rim.lerp(tone.set(b[0]), share); glow.sky.lerp(tone.set(c[0]), share); glow.ground.lerp(tone.set(c[1]), share);
    glow.from.lerp(way.set(...from), share);
    sun.color.copy(glow.sun); rim.color.copy(glow.rim); sky.color.copy(glow.sky); sky.groundColor.copy(glow.ground);
    [sun.intensity, rim.intensity, sky.intensity, wall.material.opacity] = glow.powers;
  };

  let wide = 0, tall = 0, sharp = 0;
  // `who` says how he is, `frame` how big the canvas is and where in it the point that holds him falls
  const draw = (who, { width, height, x, y }, time, passed) => {
    if (renderer.getContext().isContextLost()) return;
    const ratio = Math.min(devicePixelRatio || 1, Math.max(width, height) > 900 ? 1.5 : 2);
    if (width !== wide || height !== tall || ratio !== sharp) {
      [wide, tall, sharp] = [width, height, ratio];
      renderer.setSize(Math.round(width * ratio), Math.round(height * ratio), false);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      camera.aspect = width / height;
    }
    const { scale, pivot, spin, yaw, flip, tip, size, wet } = who;
    camera.position.z = height / scale / 2 / Math.tan(FIELD * Math.PI / 360);
    camera.updateProjectionMatrix();
    held.position.set((x - width / 2) / scale, (height / 2 - y) / scale, 0);
    held.rotation.set(who.above, who.aside, 0);
    swing.rotation.z = spin;
    hung.position.y = -pivot;
    turn.rotation.y = yaw;
    tumble.rotation.set(flip, 0, tip);
    head.scale.setScalar(REST * size);
    dan.act(time, who.pose);
    sole.material.opacity = .55 * who.grounded;
    sole.visible = who.grounded > .02;
    light(who.light, 1 - Math.exp(-passed * 4), who.flame);
    sun.target.position.copy(held.position); sun.target.position.y += (WAIST - pivot);
    sun.position.copy(sun.target.position).add(glow.from);
    rim.target.position.copy(sun.target.position);
    rim.position.copy(rim.target.position).add(way.set(-3, 4.6, -5.7));
    wall.visible = wet < .5 && glow.powers[3] > .01;
    veil.visible = wet > .01;
    if (veil.visible) {
      veil.material.opacity = .78 * wet;
      veil.material.color.copy(shallow).lerp(abyss, who.depth); // the same water he is in
      veil.position.set(0, .86 - pivot + .05 * Math.sin(time * 2.1), .05 + .025 * Math.sin(time * 1.3) + who.deep * 1.1);
      veil.rotation.set(-.42 + .03 * Math.sin(time * 1.7), .05 * Math.sin(time * 1.1), 0);
    }
    renderer.render(scene, camera);
  };
  return { canvas, draw, lost: () => renderer.getContext().isContextLost() };
}
