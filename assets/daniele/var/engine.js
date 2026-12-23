// The reconstruction in real time: solid things, sea, drops, lines and lens, drawn with plain WebGL.
import * as shade from './shaders.js';
import { add, box, look, multiply, perspective, put, shift, still, sub, unit, cross, times } from './space.js';

export const SUN = unit([-.47, .74, -.60]);
const AREA = [-10, -4, 20, 36]; // the stretch of sea that remembers rings and foam

// Height of the ground: beach on the north side (z below zero), sea floor on the other
export const ground = (x, z) => {
  const soft = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
  if (z >= 0) return -3.5 * Math.tanh(.0325 * z) + .02 * Math.sin(x * .5 + z * .3) * soft(0, 6, z);
  const back = -z, beach = .078 * back - .0016 * back * back * soft(4, 14, back), flat = Math.min(beach, .82);
  const dunes = soft(15, 24, back) * (1.1 + .75 * Math.sin(x * .19 + 1) * Math.sin(back * .21) + .4 * Math.sin(x * .43 + back * .3)) + soft(28, 70, back) * 5;
  return flat + dunes + .012 * Math.sin(x * 2.1 + Math.sin(z * 1.3)) * soft(1, 4, back) + .018 * Math.sin(z * 1.7 + x * .6) * soft(2, 5, back);
};

export const createStage = (canvas, { detail = 1 } = {}) => {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  const samples = detail < 1 ? 0 : Math.min(4, Math.max(0, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || [0])));
  const parallel = gl.getExtension('KHR_parallel_shader_compile'), programs = [];
  let failed = false;

  // ---------- Programs: uniforms are set by name ----------
  const program = (vertex, fragment) => {
    const made = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(made, shader);
    }
    gl.linkProgram(made); programs.push(made);
    let set = null;
    const ready = () => {
      if (set) return;
      set = {};
      if (!gl.getProgramParameter(made, gl.LINK_STATUS)) {
        failed = true;
        if (!gl.isContextLost()) for (const shader of gl.getAttachedShaders(made)) { const log = gl.getShaderInfoLog(shader); if (log) console.warn(log); }
        console.warn(gl.getProgramInfoLog(made));
        return;
      }
      let unit = 0;
      for (let index = 0; index < gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS); index++) {
        const { name, type } = gl.getActiveUniform(made, index), at = gl.getUniformLocation(made, name), slot = unit;
        if (type === gl.SAMPLER_2D) unit += 1;
        set[name.replace('[0]', '')] = {
          [gl.FLOAT]: value => gl.uniform1f(at, value), [gl.INT]: value => gl.uniform1i(at, value),
          [gl.FLOAT_VEC2]: value => gl.uniform2fv(at, value), [gl.FLOAT_VEC3]: value => gl.uniform3fv(at, value), [gl.FLOAT_VEC4]: value => gl.uniform4fv(at, value),
          [gl.FLOAT_MAT4]: value => gl.uniformMatrix4fv(at, false, value),
          [gl.SAMPLER_2D]: value => { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, value); gl.uniform1i(at, slot); },
        }[type];
      }
    };
    const use = uniforms => { ready(); gl.useProgram(made); use.set(uniforms); };
    use.set = uniforms => { for (const name in uniforms) set[name]?.(uniforms[name]); };
    use.ready = ready;
    return use;
  };
  const P = {
    grain: program(shade.FULL, shade.GRAIN), ripples: program(shade.FULL, shade.RIPPLES), light: program(shade.LIGHT_V, shade.LIGHT), marks: program(shade.FULL, shade.MARKS),
    solid: program(shade.SOLID_V, shade.SOLID), depth: program(shade.SOLID_V, shade.DEPTH), sky: program(shade.FULL, shade.SKY), sea: program(shade.SEA_V, shade.SEA),
    drops: program(shade.DROPS_V, shade.DROPS), ink: program(shade.INK_V, shade.INK), haze: program(shade.FULL, shade.HAZE), lens: program(shade.FULL, shade.LENS),
  };

  // ---------- Textures and frames ----------
  const texture = (width, height, { format = gl.RGBA16F, repeat = false, mips = false, nearest = false } = {}) => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : nearest ? gl.NEAREST : gl.LINEAR);
    if (width) gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1, format, width, height);
    return made;
  };
  const frame = (colour, { depth = null, buffer = null } = {}) => {
    const made = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, made);
    if (colour) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colour, 0);
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    if (buffer) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, buffer);
    return made;
  };
  const store = (format, width, height, many = 0) => {
    const made = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, made);
    if (many) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, many, format, width, height); else gl.renderbufferStorage(gl.RENDERBUFFER, format, width, height);
    return made;
  };
  const shadowMap = side => {
    const map = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, side, side);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    return { map, frame: frame(null, { depth: map }), side };
  };
  // Everything that depends on the size of the picture
  const createSet = (width, height, many) => {
    const half = [Math.max(2, Math.round(width / 2)), Math.max(2, Math.round(height / 2))];
    const behind = texture(width, height), scene = texture(width, height, { mips: true }), mirrored = texture(...half), haze = texture(...half, { mips: true });
    const colour = many ? store(gl.RGBA16F, width, height, many) : null, depth = store(gl.DEPTH_COMPONENT24, width, height, many), low = store(gl.DEPTH_COMPONENT24, ...half);
    const set = { width, height, half, behind, scene, mirrored, haze, many, frames: { behind: frame(behind), scene: frame(scene), haze: frame(haze), mirrored: frame(mirrored, { buffer: low }) } };
    // Without extra samples the picture is painted straight on its texture, and copied for the sea to look through
    set.frames.main = many ? gl.createFramebuffer() : frame(scene, { buffer: depth });
    if (many) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, set.frames.main);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    }
    set.drop = () => { [behind, scene, mirrored, haze].forEach(t => gl.deleteTexture(t)); [colour, depth, low].forEach(b => b && gl.deleteRenderbuffer(b)); Object.values(set.frames).forEach(f => gl.deleteFramebuffer(f)); };
    return set;
  };

  const empty = gl.createVertexArray();
  const grain = texture(1024, 1024, { format: gl.RGBA8, repeat: true, mips: true }), ripple = texture(256, 256, { repeat: true, mips: true }), caustic = texture(256, 256, { repeat: true, mips: true }), mark = texture(512, 896);
  const small = { ripple: frame(ripple), caustic: frame(caustic), mark: frame(mark) };
  const near = shadowMap(detail < 1 ? 1024 : 2048), far = shadowMap(2048);
  const plain = colour => { const made = texture(1, 1, { format: gl.RGBA8 }); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(colour)); return made; };
  let sand = plain([222, 196, 150, 255]), prints = plain([128, 0, 128, 0]);
  const pictures = { none: plain([255, 255, 255, 255]) };
  const full = target => { gl.bindVertexArray(empty); gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // ---------- Shapes ----------
  const meshes = {};
  const take = async address => {
    const answer = await fetch(address);
    if (!answer.ok) throw new Error(address);
    const data = await answer.arrayBuffer(), head = new Uint32Array(data, 0, 3), index = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 12, head[0]))), first = 12 + head[0];
    const vertices = gl.createBuffer(), corners = gl.createBuffer();
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, first, head[1]), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, corners);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(data, first + head[1], head[2]), gl.STATIC_DRAW);
    for (const [name, [at, , start, count, wide, ...numbers]] of Object.entries(index)) {
      const array = gl.createVertexArray();
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, corners);
      gl.vertexAttribPointer(0, 3, gl.SHORT, true, 16, at);
      gl.vertexAttribPointer(1, 1, gl.SHORT, true, 16, at + 6);
      gl.vertexAttribPointer(2, 4, gl.INT_2_10_10_10_REV, true, 16, at + 8);
      gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 16, at + 12);
      for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
      meshes[name] = { array, start, count, type: wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, box: numbers.slice(0, 4), low: numbers.slice(4, 7), high: numbers.slice(7, 10) };
    }
    gl.bindVertexArray(null);
  };
  const shape = (name, positions, normals, faces, paint) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    [[0, positions, 3], [2, normals, 3], [3, paint, 4]].forEach(([slot, data, size]) => {
      if (!data) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(slot);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(faces), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    meshes[name] = { array, start: 0, count: faces.length, type: gl.UNSIGNED_INT, box: [0, 0, 0, 1] };
  };
  { // the ground, finer by the water
    const nx = 150, nz = 190, positions = [], normals = [], faces = [], spread = (t, near, wide) => near * t + (wide - near) * t ** 3;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = spread(i / nx * 2 - 1, 26, 210), z = spread(j / nz * 2 - 1, 22, j / nz < .5 ? 130 : 150), e = .08;
      positions.push(x, ground(x, z), z);
      normals.push(...unit([ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)]));
      if (i && j) { const k = j * (nx + 1) + i, u = k - nx - 1; faces.push(u - 1, k - 1, k, u - 1, k, u); }
    }
    shape('ground', positions, normals, faces);
  }
  { // the sea: rings around the camera, further and further apart
    const rings = 130, sides = 168, positions = [0, 0, 0], faces = [];
    for (let r = 1; r <= rings; r++) for (let s = 0; s < sides; s++) {
      const radius = .12 * r + 900 * (r / rings) ** 6.5, angle = s / sides * 2 * Math.PI, k = 1 + (r - 1) * sides;
      positions.push(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      const next = (s + 1) % sides;
      if (r === 1) faces.push(0, k + s, k + next); else faces.push(k + s - sides, k + s, k + next, k + s - sides, k + next, k + next - sides);
    }
    shape('sea', positions, null, faces);
  }
  let drops = { array: null, count: 0 };
  // Drops never change: they are born, fly and fall as functions of time
  const splash = list => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    drops = { array, count: list.length / 12 };
  };
  const print = (name, source) => {
    const made = texture(source.width, source.height, { format: gl.RGBA8, mips: true });
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    pictures[name] = made;
  };
  const tracks = (width, height, data) => { prints = texture(width, height, { format: gl.RGBA8 }); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data); };
  const beach = async address => {
    const image = new Image();
    image.src = address;
    await image.decode();
    const made = texture(image.naturalWidth, image.naturalHeight, { format: gl.RGBA8, repeat: true, mips: true });
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    sand = made;
  };

  // ---------- One picture ----------
  const sunlight = (centre, radius) => { const view = look(add(centre, times(SUN, 60)), centre, [0, 0, -1]); return multiply(box(radius, radius, 1, 130), view); };
  const WHITE = [1, 1, 1], NONE = [0, 0, 0, 0];
  const paintItem = (item, use) => {
    const mesh = meshes[item.mesh];
    if (!mesh) return;
    use.set({ A: item.a || still, B: item.b || item.a || still, BOX: mesh.box });
    gl.bindVertexArray(mesh.array);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, mesh.start);
  };
  const dress = item => ({ KIND: item.kind || 0, TINT: item.tint || WHITE, GLOSS: item.gloss ?? .8, WET: item.wet || 0, EXTRA: item.extra || NONE, MORE: item.more || NONE, GLOW: item.glow || 0, PRINT: item.print === 'monitor' && sets.monitor ? sets.monitor.out : pictures[item.print] || pictures.none });
  const cast = (map, matrix, items) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, map.frame);
    gl.viewport(0, 0, map.side, map.side);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.6, 3);
    P.depth({ VIEW: matrix });
    for (const item of items) if (item.shadow !== false && !(item.kind >= 7) && item.kind !== 4) paintItem(item, P.depth);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  };
  const farLight = sunlight([0, 0, -14], 40);
  let scenery = [], settled = false;
  const sets = { main: null, monitor: null, tile: null };

  const optics = (camera, aspect) => {
    const near_ = camera.near || .1, [side, up] = camera.shift || [0, 0], projection = perspective(camera.fov, aspect, near_, 1400), view = look(camera.eye, camera.look, camera.up || [0, 1, 0]);
    const z = unit(sub(camera.look, camera.eye)), x = unit(cross(z, camera.up || [0, 1, 0])), y = cross(x, z), h = Math.tan(camera.fov / 2), RX = times(x, h * aspect), RY = times(y, h);
    projection[8] = -side; projection[9] = -up; // the film moves behind the lens: the subject goes aside, the perspective stays
    return { matrix: multiply(projection, view), projection, view, RX, RY, RZ: sub(z, add(times(RX, side), times(RY, up))), ahead: z, x, y, near: near_ };
  };

  // `into` is a corner of the screen, for more than one picture at a time: [left, bottom, width, height] from 0 to 1
  // One picture, pass by pass: the film runs through them at once, the rehearsal takes a breath after each
  const passes = function* (view, name = 'main', into = null) {
    if (failed || gl.isContextLost()) return false;
    const set = sets[name], { camera } = view, lens = optics(camera, set.width / set.height), items = view.items, all = [...items, ...scenery];
    const nearLight = sunlight(view.centre, view.radius || 7), time = view.time;
    const world = { T: time, EYE: camera.eye, SUN, VIRTUAL: view.virtual || NONE, GRAIN: grain, LENS: [...lens.ahead, lens.near] };
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);

    // Ripples, light on the bottom, rings and foam
    gl.viewport(0, 0, 256, 256);
    P.ripples({ T: time }); full(small.ripple);
    gl.bindTexture(gl.TEXTURE_2D, ripple); gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, small.caustic); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    P.light({ T: time * 1.1, SIZE: 256 }); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 170 * 170 * 6);
    gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, caustic); gl.generateMipmap(gl.TEXTURE_2D); yield;
    gl.viewport(0, 0, 512, 896);
    const rings = view.rings || [], foams = view.foams || [];
    P.marks({ AREA, RINGS: Math.min(36, rings.length / 4), FOAMS: Math.min(48, foams.length / 4), ...(rings.length ? { RING: rings.slice(0, 144) } : {}), ...(foams.length ? { FOAM: foams.slice(0, 192) } : {}) }); full(small.mark); yield;

    // Shadows: the beach once, people every time
    if (!settled && scenery.length) { cast(far, farLight, scenery); settled = true; }
    cast(near, nearLight, all); yield;

    const common = { ...world, NEAR_LIGHT: nearLight, FAR_LIGHT: farLight, NEAR_MAP: near.map, FAR_MAP: far.map, CAUSTIC: caustic, SAND: sand, PRINTS: prints, MARK: mark, AREA, EVENT: view.event ?? 99 };
    const solids = function* (list, extra, sky) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      P.solid({ ...common, CLIP: -99, ...extra });
      const paint = item => { P.solid.set(dress(item)); paintItem(item, P.solid); };
      list.forEach(item => { if (item.kind !== 4 && item.kind !== 7 && item.kind !== 9) paint(item); });
      P.solid.set(dress({ kind: 5, gloss: .95 })); paintItem({ mesh: 'ground' }, P.solid); yield;
      sky(); yield;
      P.solid({ ...extra });
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
      list.forEach(item => { if (item.kind === 4 || item.kind === 7 || item.kind === 9) paint(item); });
      gl.depthMask(true); gl.disable(gl.BLEND); yield;
    };

    // What the water mirrors
    const dry = camera.eye[1] > .02 && !view.noMirror;
    gl.bindFramebuffer(gl.FRAMEBUFFER, set.frames.mirrored);
    gl.viewport(0, 0, ...set.half);
    gl.clearColor(0, 0, 0, 900); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (dry) {
      const height = view.level || 0, flip = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 2 * height, 0, 1], below = v => [v[0], -v[1], v[2]]; // the water stands a little higher or lower under the boats
      yield* solids(all.filter(item => item.mirror !== false), { VIEW: multiply(lens.matrix, flip), EYE: add(below(camera.eye), [0, 2 * height, 0]), CLIP: height, LENS: [...below(lens.ahead), 0] }, () => { P.sky({ ...world, EYE: below(camera.eye), RX: below(lens.RX), RY: below(lens.RY), RZ: below(lens.RZ), MIRROR: 1 }); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); });
    }

    // Everything that is not water
    gl.bindFramebuffer(gl.FRAMEBUFFER, set.frames.main);
    gl.viewport(0, 0, set.width, set.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    yield* solids(all, { VIEW: lens.matrix, EYE: camera.eye, CLIP: -99, LENS: world.LENS }, () => { P.sky({ ...world, RX: lens.RX, RY: lens.RY, RZ: lens.RZ, MIRROR: 0 }); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); });
    const copy = target => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, set.frames.main); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target); gl.blitFramebuffer(0, 0, set.width, set.height, 0, 0, set.width, set.height, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, set.frames.main); };
    copy(set.frames.behind);

    // The sea, then drops, then lines
    gl.enable(gl.DEPTH_TEST);
    P.sea({ ...world, VIEW: lens.matrix, CENTRE: [camera.eye[0], camera.eye[2]], RIPPLE: ripple, MIRRORED: set.mirrored, BEHIND: set.behind, MARK: mark, CAUSTIC: caustic, SCREEN: [set.width, set.height], AREA, BOAT: view.boats && camera.eye[1] > .4 ? view.boats : [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0], NEAR_LIGHT: nearLight, NEAR_MAP: near.map });
    gl.bindVertexArray(meshes.sea.array);
    gl.drawElements(gl.TRIANGLES, meshes.sea.count, meshes.sea.type, 0); yield;
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    if (drops.count && view.event !== undefined && !view.noDrops) {
      P.drops({ ...world, VIEW: lens.matrix, RIGHT: lens.x, TOP: lens.y, EVENT: view.event, PIXEL: 2 * Math.tan(camera.fov / 2) / set.height, UNDER: 0 });
      gl.bindVertexArray(drops.array);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, drops.count); yield;
    }
    if (view.ink?.length) {
      gl.bindVertexArray(empty);
      for (const { corners, pen, style, over } of view.ink) {
        if (over) gl.disable(gl.DEPTH_TEST);
        P.ink({ VIEW: lens.matrix, CORNER: corners, PEN: pen, STYLE: style });
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (over) gl.enable(gl.DEPTH_TEST);
      }
    }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    if (set.many) copy(set.frames.scene);
    gl.bindTexture(gl.TEXTURE_2D, set.scene); gl.generateMipmap(gl.TEXTURE_2D);

    // Through the lens
    const focus = [...(camera.focus || [5, 3, 0]), 0];
    if (focus[2] > 0) { gl.viewport(0, 0, ...set.half); P.haze({ SCENE: set.scene, FOCUS: focus }); full(set.frames.haze); gl.bindTexture(gl.TEXTURE_2D, set.haze); gl.generateMipmap(gl.TEXTURE_2D); yield; }
    let face = NONE;
    if (view.face) { const p = put4(lens.matrix, view.face.at); if (p[3] > .1) { const q = put4(lens.matrix, add(view.face.at, times(lens.y, view.face.size))); face = [p[0] / p[3] * .5 + .5, p[1] / p[3] * .5 + .5, Math.hypot(q[0] / q[3] - p[0] / p[3], q[1] / q[3] - p[1] / p[3]) * .5, view.face.blocks || 7]; } }
    if (into) gl.viewport(...into.map((v, i) => Math.round(v * (i % 2 ? canvas.height : canvas.width)))); else gl.viewport(0, 0, set.width, set.height);
    P.lens({ ...world, SCENE: set.scene, HAZE: set.haze, SCREEN: [set.width, set.height], RX: lens.RX, RY: lens.RY, RZ: lens.RZ, FOCUS: focus, FACE: face, GRADE: camera.grade || [.62, 1.05, 1.03], WETNESS: camera.wet || 0, FLASH: view.flash || 0 });
    full(set.frames.out || null);
    if (name === 'monitor') { gl.bindTexture(gl.TEXTURE_2D, set.out); gl.generateMipmap(gl.TEXTURE_2D); }
    return true;
  };
  const draw = (...picture) => { const run = passes(...picture); let step; do step = run.next(); while (!step.done); return step.value; };
  const put4 = (m, p) => [0, 1, 2, 3].map(r => m[r] * p[0] + m[r + 4] * p[1] + m[r + 8] * p[2] + m[r + 12]);

  const resize = (width, height, name = 'main') => {
    width = Math.max(2, Math.round(width)); height = Math.max(2, Math.round(height));
    if (sets[name]?.width === width && sets[name]?.height === height) return;
    sets[name]?.drop();
    if (name === 'main') { canvas.width = width; canvas.height = height; }
    sets[name] = createSet(width, height, name === 'main' ? samples : 0);
    if (name === 'monitor') { sets[name].out = texture(width, height, { format: gl.RGBA8, mips: true }); sets[name].frames.out = frame(sets[name].out); }
  };
  // Where a point of the world lands on the picture, from 0 to 1; the third number is its distance
  const project = (camera, point_, name = 'main') => { const set = sets[name], p = put4(optics(camera, set.width / set.height).matrix, point_); return [p[0] / p[3] * .5 + .5, .5 - p[1] / p[3] * .5, p[3]]; };

  // Some computers take seconds to translate the shaders: the page goes on while they do
  const compiled = async () => { if (parallel) for (const made of programs) while (!gl.isContextLost() && !gl.getProgramParameter(made, parallel.COMPLETION_STATUS_KHR)) await new Promise(done => setTimeout(done, 25)); };
  const begin = () => {
    gl.viewport(0, 0, 1024, 1024);
    P.grain({}); full(frame(grain));
    gl.bindTexture(gl.TEXTURE_2D, grain); gl.generateMipmap(gl.TEXTURE_2D);
    Object.values(P).forEach(use => use.ready());
    return !failed;
  };
  // Resolves when the card has really finished what it was given, without holding the page
  const done = async () => { const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (!sync) return; while (!gl.isContextLost() && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise(next => setTimeout(next, 20)); gl.deleteSync(sync); };
  const rehearse = async (slowly, ...picture) => { if (slowly) for (const _ of passes(...picture)) await done(); else draw(...picture); await done(); };
  const drop = () => { gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  return { gl, take, beach, compiled, begin, rehearse, print, tracks, splash, draw, resize, project, drop, samples, lost: () => failed || gl.isContextLost(), scenery: list => { scenery = list; settled = false; }, meshes, sets };
};
