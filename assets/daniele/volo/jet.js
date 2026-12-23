// DN 003. Local coordinates in metres, nose towards -X, port wing towards +Z.
import * as T from './three.min.js';
import { mix, part, smooth } from '../kit.js';

import { stage } from './airport.js';
import { paint } from './model.js';

const tau = Math.PI * 2;
const ease = (t, a, b) => smooth(part(t, a, b));
const ink = '#003b49', amber = '#ffae13';
const metal = (color, map = null, gloss = 40) => new T.MeshPhongMaterial({
  color, map, shininess: gloss, specular: 0x555560, side: T.DoubleSide,
});
const mesh = (parent, geometry, material) => {
  const m = new T.Mesh(geometry, material);
  parent.add(m);
  return m;
};

// A skin through successive cross-sections. Each station has its own UVs.
const skin = (parent, material, stations, segments, vertex, reverse = false) => {
  const points = [], uv = [], faces = [];
  stations.forEach((section, row) => {
    for (let i = 0; i <= segments; i++) {
      const [x, y, z, u, v] = vertex(section, i / segments);
      const n = points.length / 3, prev = n - segments - 1;
      points.push(x, y, z);
      uv.push(u, v);
      if (row && i) faces.push(prev - 1, n - 1, n, prev - 1, n, prev);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(reverse ? faces.reverse() : faces);
  g.computeVertexNormals();
  return mesh(parent, g, material);
};

const hullArt = (ctx, w, h) => {
  // The door, emergency exits, cockpit glazing and frames are painted onto the curved fuselage.
  ctx.scale(w / 36, h / (Math.PI * 1.94));
  ctx.translate(18, Math.PI * .97);
  const fill = (x, y, a, b, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, a, b); };
  const rect = (x, y, a, b, r, color, line, width) => {
    ctx.beginPath();
    ctx.roundRect(x, y, a, b, r);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = width;
    ctx.strokeStyle = line;
    ctx.stroke();
  };
  fill(-18, -3.1, 36, 6.2, '#fffaf0');
  fill(-18, .38, 36, .18, amber);
  fill(-18, .62, 36, .035, ink);
  fill(-18, 1.36, 36, 2, '#b4c1c6');
  for (let i = -16; i < 17; i += 1.32) fill(i, -3.1, .012, 6.2, '#00000017');
  for (const x of [-12.87, 11.6]) {
    rect(x - .46, -1.02, .92, 2.08, .19, '#f7f5eb', '#566068', .024);
    rect(x - .095, -.58, .19, .23, .08, '#243041', '#c4bcb0', .022);
    fill(x - .11, -.05, .23, .042, '#555');
    fill(x - .17, -.146, .34, .028, '#bf4124');
  }
  for (const x of [-.54, .12]) rect(x - .3, -.76, .6, 1.34, .09, '#fffaf0', '#656368', .018);
  const glaze = ctx.createLinearGradient(0, -.54, 0, -.08);
  glaze.addColorStop(0, '#738d9e');
  glaze.addColorStop(.33, '#253546');
  glaze.addColorStop(1, '#101e2b');
  for (let i = -17; i <= 16; i++) {
    const x = .12 + i * .66;
    rect(x - .176, -.566, .352, .492, .158, '#d7d4ca', '#9d9c97', .014);
    rect(x - .133, -.52, .266, .4, .124, glaze, '#62616a', .018);
    if (i % 5 === 1) fill(x - .103, -.433, .206, .03, '#ffdc9b');
  }
  for (const coords of [
    [[-17.45,-1.47],[-16.72,-1.2],[-16.08,-.28],[-16.7,-.29]],
    [[-16.64,-1.17],[-15.98,-.95],[-15.62,-.3],[-15.99,-.28]],
    [[-15.91,-.94],[-15.28,-.85],[-15.06,-.44],[-15.55,-.3]],
    [[-15.21,-.85],[-14.73,-.84],[-14.72,-.56],[-14.99,-.43]],
  ]) {
    ctx.beginPath();
    coords.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fillStyle = '#122635';
    ctx.fill();
    ctx.strokeStyle = '#778a92';
    ctx.lineWidth = .028;
    ctx.stroke();
  }
  ctx.fillStyle = ink;
  ctx.font = 'italic bold 1.12px Georgia';
  ctx.fillText('Nicolia', -11.34, -.82, 5.4);
  ctx.font = 'bold .22px monospace';
  ctx.fillText('I-DANI', 9, -.87);
  fill(-14.35, -.48, .23, .33, '#00894c');
  fill(-13.89, -.48, .23, .33, '#d6352c');
  const shadow = ctx.createRadialGradient(1, 1.22, .1, 1, 1.22, 4.7);
  shadow.addColorStop(0, '#16283c82');
  shadow.addColorStop(1, '#16283c00');
  ctx.scale(1, .4);
  ctx.translate(0, 1.8);
  fill(-4, -4, 10, 10, shadow);
};

const wingArt = (ctx, w, h) => {
  ctx.fillStyle = '#dfe3e4';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#a1acb4';
  ctx.fillRect(0, 0, w * .09, h);
  ctx.fillStyle = '#fff';
  ctx.fillRect(w * .1, 0, w * .008, h);
  ctx.fillStyle = '#cbd2d4';
  ctx.fillRect(w * .2, 0, w * .51, h);
  ctx.fillStyle = '#364352a0';
  for (const x of [.09,.2,.62,.72,.74,.92]) ctx.fillRect(x * w, 0, 1.6, h);
  for (let y = .05; y < 1; y += .12) {
    ctx.fillRect(0, y * h, w, 1);
    ctx.fillRect(.72 * w, y * h, .28 * w, 3);
  }
  ctx.fillStyle = amber;
  ctx.fillRect(0, 0, w, h * .04);
};

// Each cross-section follows the sweep, taper and dihedral, including the upturned tips.
const foil = (body, material, sections, side) => skin(body, material, sections, 32, ([z, leading, chord, y, depth], a) => {
  const x = .5 - .5 * Math.cos(a * tau);
  return [leading + x * chord, y + depth * Math.sin(a * tau) * (1 - .67 * x), z * side, x, z / sections.at(-1)[0]];
}, side < 0);

const nacelle = (body, side, fan, teal, silver, dark) => {
  const engine = new T.Group();
  engine.position.set(-2.95, -2.02, side * 5.65);
  body.add(engine);
  const turn = (profile, mat) => skin(engine, mat, profile, 64, ([x, r], a) => [x, r * Math.sin(a * tau), r * Math.cos(a * tau), x, a]);
  turn([[-1.88,1.12],[-1.53,1.2],[-.65,1.23],[.5,1.18],[1.04,1.07]], teal);
  turn([[-1.84,.965],[-1.98,.988],[-2,1.04],[-1.95,1.1],[-1.88,1.125]], silver);
  turn([[-1.31,0],[-1.31,.97],[-1.84,.968]], dark);
  turn([[1.04,1.07],[1.09,1.05],[1.1,.78],[1.85,.56],[1.85,0]], silver);
  turn([[1.86,.43],[2.28,.22],[2.44,0]], dark);
  const spinner = mesh(engine, new T.PlaneGeometry(1.95, 1.95), fan);
  spinner.position.x = -1.34;
  spinner.rotation.y = -Math.PI / 2;
  const pylon = mesh(engine, new T.BoxGeometry(2.45, .52, .32), silver);
  pylon.position.set(1.65, .96, 0);
  pylon.rotation.z = .14;
  return spinner;
};

function build(body) {
  const hull = metal(0xffffff, paint(4096, 768, hullArt));
  const wing = metal(0xffffff, paint(512, 1024, wingArt));
  const gold = metal(amber), teal = metal(ink), silver = metal('#a1abb1'), dark = metal(0x151f26);
  const fan = new T.MeshBasicMaterial({ transparent: true, map: paint(192, 192, ctx => {
    ctx.translate(96, 96);
    for (let i = 0; i < 32; i++) {
      ctx.rotate(tau / 32);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(32, -40, 4, -92);
      ctx.quadraticCurveTo(48, -44, 0, 0);
      ctx.fillStyle = '#465159';
      ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, 0, 19, 0, tau);
    ctx.fillStyle = '#0c141d'; ctx.fill();
    ctx.beginPath(); ctx.arc(1, 1, 8, 0, 4.7);
    ctx.strokeStyle = '#e0cab1'; ctx.lineWidth = 2; ctx.stroke();
  }) });
  const motors = [], lights = [];
  const stations = [
    [-18,.01,.01,-.59], [-17.95,.32,.28,-.59], [-17.8,.57,.53,-.57], [-17.5,.87,.79,-.56],
    [-17,1.19,1.04,-.51], [-16.55,1.4,1.21,-.46], [-16.25,1.51,1.31,-.42], [-15.4,1.76,1.71,-.15],
    [-14.45,1.89,1.9,-.04],[-13.2,1.94,1.94,0],[10,1.94,1.94,0],[11.5,1.86,1.87,.05],
    [13,1.58,1.58,.26],[15,1.12,1.15,.62],[17,.58,.64,.98],[17.95,.19,.23,1.17],[18,.01,.01,1.2],
  ];
  for (const side of [-1, 1]) {
    skin(body, hull, stations, 64, ([x, width, height, y], v) => {
      const angle = Math.PI * (v - .5);
      return [x, y + height * Math.sin(angle), side * width * Math.cos(angle), (18 + x) / 36, v];
    }, side < 0);
    foil(body, wing, [[.8,-4.55,9.3,-1.07,.62],[3,-3.45,7.3,-1.01,.5],[6,-2,5.25,-.73,.34],
      [13,1.45,2.85,-.06,.16],[16.4,3.2,1.64,.55,.09],[16.88,3.64,1.31,.95,.077],
      [17.36,4.7,.61,2.53,.042],[17.37,5.06,.03,2.55,.006]], side);
    foil(body, silver, [[.3,12.12,4.6,.65,.26],[5.9,15.91,1.28,1.34,.075],[6.02,16.58,.04,1.37,.01]], side);
    motors.push(nacelle(body, side, fan, teal, silver, dark));
    const bulb = mesh(body, new T.SphereGeometry(.084, 10, 8), new T.MeshBasicMaterial({ color: side > 0 ? 0xff3220 : 0x1bffbc }));
    bulb.position.set(3.91,.96,side * 16.91);
    lights.push(bulb);
  }
  const fin = foil(body, gold, [[1.45,9.85,7.18,0,.28],[2.3,12.1,4.85,0,.24],[7.95,15.44,1.9,0,.074],[8,16,.85,0,.01]], 1);
  fin.rotation.x = -Math.PI / 2;
  const logo = new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide, map: paint(256,256,ctx => {
    ctx.fillStyle = ink;
    ctx.font = 'italic bold 217px Georgia';
    ctx.fillText('D',34,207);
  }) });
  for (const side of [-1,1]) {
    const decal = mesh(body, new T.PlaneGeometry(2.85, 2.85), logo);
    decal.position.set(15.27,5,side * .16);
    decal.rotation.x = -.025 * side;
  }
  const light = paint(128, 128, ctx => {
    const g = ctx.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#fff'); g.addColorStop(.06,'#fff8cd'); g.addColorStop(.19,'#ffb66655'); g.addColorStop(1,'#ffad5900');
    ctx.fillStyle = g; ctx.fillRect(0,0,128,128);
  });
  const glints = lights.map(bulb => {
    const flash = new T.Sprite(new T.SpriteMaterial({ map: light, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    bulb.add(flash);
    return flash;
  });
  return time => {
    motors.forEach(motor => { motor.rotation.x = time * 38; });
    const lit = (time * .89) % 1;
    const size = lit < .034 || (lit > .1 && lit < .135) ? 3.2 : .22;
    glints.forEach(s => s.scale.setScalar(size));
  };
}

export function aeroplane(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(33, 1, .05, 380);
  const body = new T.Group();
  scene.add(body);
  const engine = build(body);
  const sun = new T.DirectionalLight(0xffdfae, 2.32), rim = new T.DirectionalLight(0xffdda0, 2);
  sun.position.set(-7, 4.4, 1.5);
  rim.position.set(3, 5, -6);
  const sky = new T.HemisphereLight(0xe4eeff, 0x98b1d6, 1.46);
  scene.add(sun, rim, sky);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const set = stage(scene, camera, body, sun, rim, sky);
  scene.fog = new T.FogExp2(0xfff0d9, .004);
  let width, height;
  const draw = (name, time, duration, bank, press, acting) => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || renderer.getContext().isContextLost()) return;
    if (width !== w || height !== h) {
      width = w; height = h;
      const scale = Math.min(1.65, devicePixelRatio, 1720 / Math.max(w,h));
      renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
      camera.aspect = w / h;
      scene.fog.density = .004 * Math.min(1, camera.aspect / 1.5);
    }
    set(name,time,bank,press,acting);
    const t = part(time,0,duration);
    engine(time);
    const aspect = camera.aspect;
    if (name === 'cielo') {
      // Chase the nose around to port, then dive into the window of row twelve.
      const chase = ease(t, 0, .84), close = ease(t, .73, 1);
      const angle = mix(1.35, .29, chase), size = Math.max(46, 83 / aspect);
      const range = mix(size * (1.7 - .96 * ease(t, 0, .52) + .21 * chase), 2.13, close);
      const look = mix(-1.7, -6.48, close), tilt = (bank * .42 + Math.sin(t * 5.6) * .28) * (1 - close);
      body.rotation.set(tilt,0, mix(-.072,0,close));
      const height = mix((- .09 + .34 * chase) * range, .32, close);
      camera.position.set(look - range * Math.sin(angle) * (1 - close), height, range * Math.cos(angle * (1 - close)));
      camera.fov = 33;
      camera.lookAt(look, mix(.72,.32,close), 0);
      camera.rotateZ(-.07 * (1 - close) - tilt * .16);
    } else if (name === 'costa') {
      body.rotation.set(.022 * Math.sin(time*2.7), 0, 0);
      camera.fov = 54;
      camera.position.set(-5.45, .34, 2.05);
      camera.lookAt((aspect < 1 ? 3.32 : 1.35) + bank * .9, 3.3 - 1.6 * t, 16.55);
      camera.rotateZ(-.08 + t * .1);
    }
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  const dispose = () => {
    sun.shadow.dispose();
    scene.traverse(m => {
      m.material?.map?.dispose();
      m.material?.dispose();
      m.geometry?.dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss();
  };
  return { draw, dispose };
}
