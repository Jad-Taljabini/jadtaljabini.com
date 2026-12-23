// The little WebGL that the painted scenes have in common: full-canvas shaders, textures, off-screen targets.
const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;

export const createPainter = (canvas, { alpha = false, antialias = false } = {}) => {
  const gl = canvas.getContext('webgl2', { alpha, antialias, powerPreference: 'high-performance' });
  if (!gl) return null;
  gl.bindVertexArray(gl.createVertexArray());
  const floats = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  let units = 0;

  const program = (fragment, vertex = VERTEX) => {
    const made = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn(gl.getShaderInfoLog(shader));
      gl.attachShader(made, shader);
    }
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return null;
    // Uniforms are set by name; their type comes from the shader
    const set = {};
    for (let index = 0; index < gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS); index++) {
      const { name, type } = gl.getActiveUniform(made, index);
      const at = gl.getUniformLocation(made, name);
      set[name.replace('[0]', '')] = {
        [gl.FLOAT]: value => (value.length ? gl.uniform1fv(at, value) : gl.uniform1f(at, value)),
        [gl.INT]: value => gl.uniform1i(at, value),
        [gl.FLOAT_VEC2]: value => gl.uniform2fv(at, value),
        [gl.FLOAT_VEC3]: value => gl.uniform3fv(at, value),
        [gl.FLOAT_VEC4]: value => gl.uniform4fv(at, value),
        [gl.SAMPLER_2D]: value => { gl.activeTexture(gl.TEXTURE0 + value.unit); gl.bindTexture(gl.TEXTURE_2D, value.texture); gl.uniform1i(at, value.unit); },
      }[type];
    }
    return (uniforms, { target = null, count = 3, instances = 1, blend = false, clear = false } = {}) => {
      gl.useProgram(made);
      for (const name in uniforms) set[name]?.(uniforms[name]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.frame : null);
      gl.viewport(0, 0, target ? target.width : canvas.width, target ? target.height : canvas.height);
      if (clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
      if (blend) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
      gl.drawArraysInstanced(gl.TRIANGLES, 0, count, instances);
      if (blend) gl.disable(gl.BLEND);
    };
  };

  const texture = ({ repeat = false, mips = false } = {}) => {
    const made = { texture: gl.createTexture(), unit: units++, width: 1, height: 1 };
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    const use = () => { gl.activeTexture(gl.TEXTURE0 + made.unit); gl.bindTexture(gl.TEXTURE_2D, made.texture); };
    use();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    made.set = (source, format = gl.RGBA) => {
      use();
      gl.texImage2D(gl.TEXTURE_2D, 0, format === gl.RED ? gl.R8 : gl.RGBA, format, gl.UNSIGNED_BYTE, source);
      if (mips) gl.generateMipmap(gl.TEXTURE_2D);
      made.width = source.videoWidth || source.naturalWidth || source.width;
      made.height = source.videoHeight || source.naturalHeight || source.height;
      return made;
    };
    made.refresh = () => { use(); gl.generateMipmap(gl.TEXTURE_2D); };
    // Decoded away from the main thread; resolves once it is on the graphics card
    made.load = async address => {
      const image = new Image();
      image.src = address;
      await image.decode();
      if (!gl.isContextLost()) made.set(image);
      return made;
    };
    return made;
  };

  // A texture that can be painted on. `precise` holds signed numbers, where the card allows it.
  const target = (width, height, { precise = false, repeat = false, mips = false } = {}) => {
    const made = texture({ repeat, mips });
    gl.activeTexture(gl.TEXTURE0 + made.unit);
    gl.bindTexture(gl.TEXTURE_2D, made.texture);
    if (precise) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    made.frame = gl.createFramebuffer();
    made.width = width;
    made.height = height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, made.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made.texture, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return made;
  };

  const resize = (width, height) => { if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; } };
  return { gl, floats, program, texture, target, resize, lost: () => gl.isContextLost() };
};

// Fewer pixels for slower computers: call it at every frame, it answers how many to draw per CSS pixel
export const createPace = (best = 2, least = .6) => {
  let ratio = Math.min(devicePixelRatio || 1, best), slow = 0;
  return passed => {
    if (passed > .026) slow += 1; else if (slow > 0) slow -= .5;
    if (slow > 24 && ratio > least) { ratio = Math.max(least, ratio * .8); slow = 0; }
    return ratio;
  };
};
