/* WB.gl — thin WebGL2 wrapper used by every render module. One context object `g` per canvas:
     const g = WB.gl.create(canvas, opts)   // → null when WebGL2 is unavailable
   It owns: capability probe, program builder (#include chunks from WB.glsl, error excerpts, typed
   uniform setters, UBO + sampler binding), meshes (fixed attribute locations), instance buffers,
   textures, render targets, UBOs, a GL state cache, a fullscreen-triangle helper, per-frame counters,
   procedural textures (tiling noise, blue noise) and context-loss bookkeeping.
   Reference: docs/api/render.md. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};

/** Fixed vertex attribute locations (MeshData order). Instance attributes start at 4. */
const LOC = { aPos: 0, aNrm: 1, aCol: 2, aUv: 3 };
/** Fixed uniform-block binding points. Other block names get 3, 4, … on first sight. */
const BLOCKS = { Frame: 0, Pass: 1, Lights: 2 };
/** Global sampler units (bound by WB.view each frame). Module samplers get units 0..9. */
const GLOBAL_UNITS = { uSceneDepth: 10, uSceneColor: 11, uNoise2: 12, uWashi: 13, uBlueNoise: 14, uShadowMap: 15 };
const MAX_LOCAL_UNIT = 9;

function create(canvas, opts = {}) {
  let gl = null;
  try {
    gl = canvas.getContext('webgl2', Object.assign({ antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false,
      preserveDrawingBuffer: false, powerPreference: 'high-performance' }, opts.context || {}));
  } catch (e) { gl = null; }
  if (!gl) return null;

  const g = { gl, canvas, LOC, BLOCKS, GLOBAL_UNITS, caps: {}, log: [], lost: false,
    counters: { draws: 0, tris: 0, instances: 0 }, programs: new Map(), resources: new Set() };

  // ------------------------------------------------------------------ capabilities
  function probe() {
    const c = g.caps;
    c.colorFloat = !!gl.getExtension('EXT_color_buffer_float');
    c.colorHalf = c.colorFloat || !!gl.getExtension('EXT_color_buffer_half_float');
    c.floatLinear = !!gl.getExtension('OES_texture_float_linear');
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    c.anisoExt = an; c.maxAniso = an ? gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
    c.hdrFormat = c.colorHalf ? 'rgba16f' : 'rgba8';
    c.maxSamples = 0;
    try {
      const fmt = c.colorHalf ? gl.RGBA16F : gl.RGBA8;
      const s = gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES);
      c.maxSamples = s && s.length ? Math.max.apply(null, s) : 0;
    } catch (e) { c.maxSamples = 0; }
    c.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    c.maxLayers = gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS);
    c.maxUniformBlockSize = gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE);
    c.parallel = gl.getExtension('KHR_parallel_shader_compile');
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    c.renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  }
  probe();

  // ------------------------------------------------------------------ state cache
  const st = {};
  function resetState() {
    st.blend = null; st.depthTest = null; st.depthWrite = null; st.depthFunc = null; st.cull = null; st.colorMask = null;
    st.offset = null; st.program = null; st.fbo = undefined; st.vx = st.vy = st.vw = st.vh = -1;
  }
  resetState();
  /** blend: 'off' | 'alpha' (straight) | 'premul' (ONE, 1−a) | 'add' (ONE, ONE) | 'mul' */
  function blend(mode) {
    if (st.blend === mode) return; st.blend = mode;
    if (mode === 'off') { gl.disable(gl.BLEND); return; }
    gl.enable(gl.BLEND);
    if (mode === 'alpha') gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    else if (mode === 'premul') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    else if (mode === 'add') gl.blendFunc(gl.ONE, gl.ONE);
    else if (mode === 'mul') gl.blendFunc(gl.DST_COLOR, gl.ZERO);
  }
  /** One call for the common states. s: {blend, depthTest, depthWrite, depthFunc:'less'|'lequal'|'always'|'greater', cull:'back'|'front'|'none', offset:[factor,units]|null, colorMask:bool} — omitted keys keep their value. */
  function state(s) {
    if (s.blend !== undefined) blend(s.blend);
    if (s.depthTest !== undefined && st.depthTest !== s.depthTest) { st.depthTest = s.depthTest; s.depthTest ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); }
    if (s.depthWrite !== undefined && st.depthWrite !== s.depthWrite) { st.depthWrite = s.depthWrite; gl.depthMask(s.depthWrite); }
    if (s.depthFunc !== undefined && st.depthFunc !== s.depthFunc) {
      st.depthFunc = s.depthFunc; gl.depthFunc({ less: gl.LESS, lequal: gl.LEQUAL, always: gl.ALWAYS, greater: gl.GREATER, equal: gl.EQUAL }[s.depthFunc]);
    }
    if (s.cull !== undefined && st.cull !== s.cull) {
      st.cull = s.cull;
      if (s.cull === 'none') gl.disable(gl.CULL_FACE); else { gl.enable(gl.CULL_FACE); gl.cullFace(s.cull === 'front' ? gl.FRONT : gl.BACK); }
    }
    if (s.offset !== undefined) {
      const o = s.offset;
      if (!o) { if (st.offset !== false) { st.offset = false; st.of = st.ou = NaN; gl.disable(gl.POLYGON_OFFSET_FILL); } }
      else if (st.offset !== true || st.of !== o[0] || st.ou !== o[1]) { st.offset = true; st.of = o[0]; st.ou = o[1]; gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(o[0], o[1]); }
    }
    if (s.colorMask !== undefined && st.colorMask !== s.colorMask) { st.colorMask = s.colorMask; gl.colorMask(s.colorMask, s.colorMask, s.colorMask, s.colorMask); }
  }
  /** Default opaque state: no blend, depth test+write LESS, back-face culling. */
  const OPAQUE = { blend: 'off', depthTest: true, depthWrite: true, depthFunc: 'less', cull: 'back', offset: null, colorMask: true };
  function viewport(x, y, w, h) {
    if (st.vx === x && st.vy === y && st.vw === w && st.vh === h) return;
    st.vx = x; st.vy = y; st.vw = w; st.vh = h; gl.viewport(x, y, w, h);
  }
  function bindFramebuffer(fbo) { if (st.fbo !== fbo) { st.fbo = fbo; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); } }
  function useProgram(p) { if (st.program !== p) { st.program = p; gl.useProgram(p); } }

  // ------------------------------------------------------------------ programs
  const blockNext = { n: 3 };
  function blockBinding(name) { if (!(name in BLOCKS)) BLOCKS[name] = blockNext.n++; return BLOCKS[name]; }

  /** Expand `#include <name>` from WB.glsl (each chunk once per shader) and prepend version/defines. */
  function preprocess(src, defines, stage) {
    const seen = new Set();
    const expand = (s, depth) => s.replace(/^[ \t]*#include\s*<([\w.]+)>[^\n]*$/gm, (m, name) => {
      if (seen.has(name)) return '// (' + name + ' already included)';
      const chunk = WB.glsl && WB.glsl[name];
      if (typeof chunk !== 'string') throw new Error('unknown #include <' + name + '>');
      if (depth > 8) throw new Error('#include nesting too deep at <' + name + '>');
      seen.add(name);
      return '// <' + name + '>\n' + expand(chunk, depth + 1) + '\n// </' + name + '>';
    });
    let head = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2DArrayShadow;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\n';
    head += '#define ' + (stage === 'vs' ? 'VERTEX' : 'FRAGMENT') + ' 1\n';
    for (const k in defines || {}) { const v = defines[k]; if (v === false || v === null || v === undefined) continue; head += '#define ' + k + ' ' + (v === true ? 1 : v) + '\n'; }
    return head + expand(src.replace(/^\s*#version[^\n]*\n/, ''), 0);
  }
  function excerpt(src, log) {
    const lines = src.split('\n'), want = new Set();
    for (const m of log.matchAll(/(?:ERROR|WARNING):\s*\d+:(\d+)/g)) { const n = Number(m[1]); for (let i = n - 3; i <= n + 2; i++) if (i >= 1 && i <= lines.length) want.add(i); }
    const out = [];
    let prev = 0;
    for (const i of [...want].sort((a, b) => a - b)) { if (prev && i > prev + 1) out.push('   …'); out.push(String(i).padStart(4) + '| ' + lines[i - 1]); prev = i; }
    return out.join('\n');
  }
  function compile(type, src, name) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src.endsWith('\n') ? src : src + '\n'); gl.compileShader(sh); // [orch] 8t WebKit warns when the last #endif has no line of its own
    const log = (gl.getShaderInfoLog(sh) || '').trim();
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      const msg = '[WB.gl] ' + name + ' ' + (type === gl.VERTEX_SHADER ? 'vertex' : 'fragment') + ' shader failed:\n' + log + '\n' + excerpt(src, log);
      gl.deleteShader(sh); throw new Error(msg);
    }
    if (log) { g.log.push(name + ': ' + log); console.warn('[WB.gl] ' + name + ' shader log:\n' + log + '\n' + excerpt(src, log)); }
    return sh;
  }
  const SETTERS = {};
  function setterFor(type, loc) {
    switch (type) {
      case gl.FLOAT: return (v) => gl.uniform1f(loc, v);
      case gl.FLOAT_VEC2: return (v) => gl.uniform2fv(loc, v);
      case gl.FLOAT_VEC3: return (v) => gl.uniform3fv(loc, v);
      case gl.FLOAT_VEC4: return (v) => gl.uniform4fv(loc, v);
      case gl.INT: case gl.BOOL: return (v) => gl.uniform1i(loc, v);
      case gl.INT_VEC2: return (v) => gl.uniform2iv(loc, v);
      case gl.INT_VEC3: return (v) => gl.uniform3iv(loc, v);
      case gl.INT_VEC4: return (v) => gl.uniform4iv(loc, v);
      case gl.UNSIGNED_INT: return (v) => gl.uniform1ui(loc, v);
      case gl.FLOAT_MAT3: return (v) => gl.uniformMatrix3fv(loc, false, v);
      case gl.FLOAT_MAT4: return (v) => gl.uniformMatrix4fv(loc, false, v);
      case gl.FLOAT_MAT2: return (v) => gl.uniformMatrix2fv(loc, false, v);
      default: return (v) => gl.uniform1i(loc, v);
    }
  }
  const SAMPLER_TYPES = () => new Set([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_ARRAY_SHADOW,
    gl.INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_2D, gl.INT_SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_3D]);
  const TARGET_OF = () => ({ [gl.SAMPLER_3D]: gl.TEXTURE_3D, [gl.INT_SAMPLER_3D]: gl.TEXTURE_3D, [gl.UNSIGNED_INT_SAMPLER_3D]: gl.TEXTURE_3D,
    [gl.SAMPLER_2D_ARRAY]: gl.TEXTURE_2D_ARRAY, [gl.SAMPLER_2D_ARRAY_SHADOW]: gl.TEXTURE_2D_ARRAY, [gl.SAMPLER_CUBE]: gl.TEXTURE_CUBE_MAP });

  /**
   * Build (or fetch from cache) a program. vs/fs are GLSL ES 3.00 bodies without #version.
   * opts.defines: {NAME: value|true}. Returns P:
   *   P.use() · P.set(name, value) (unknown names ignored) · P.tex(name, texture) (binds to the sampler's unit)
   *   P.has(name) · P.uniforms (name → {loc, type, set}) · P.units (sampler name → unit)
   */
  function program(name, vs, fs, opts = {}) {
    const key = name + '|' + JSON.stringify(opts.defines || {});
    const cached = g.programs.get(key);
    if (cached && cached.vsSrc === vs && cached.fsSrc === fs) return cached;
    const vsrc = preprocess(vs, opts.defines, 'vs'), fsrc = preprocess(fs, opts.defines, 'fs');
    const v = compile(gl.VERTEX_SHADER, vsrc, name), f = compile(gl.FRAGMENT_SHADER, fsrc, name);
    const p = gl.createProgram();
    gl.attachShader(p, v); gl.attachShader(p, f);
    for (const a in LOC) gl.bindAttribLocation(p, LOC[a], a);
    gl.linkProgram(p);
    const plog = (gl.getProgramInfoLog(p) || '').trim();
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('[WB.gl] ' + name + ' link failed:\n' + plog);
    if (plog) { g.log.push(name + ' link: ' + plog); console.warn('[WB.gl] ' + name + ' link log:\n' + plog); }
    gl.detachShader(p, v); gl.detachShader(p, f); gl.deleteShader(v); gl.deleteShader(f);
    const P = { name, prog: p, vsSrc: vs, fsSrc: fs, uniforms: Object.create(null), units: Object.create(null), targets: Object.create(null) };
    const samplers = SAMPLER_TYPES(), targets = TARGET_OF();
    let unit = 0;
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    useProgram(p);
    // uniforms inside blocks are reported too; skip them (blockIndex ≠ -1)
    const idx = []; for (let i = 0; i < n; i++) idx.push(i);
    const blockIdx = n ? gl.getActiveUniforms(p, idx, gl.UNIFORM_BLOCK_INDEX) : [];
    for (let i = 0; i < n; i++) {
      if (blockIdx[i] !== -1) continue;
      const info = gl.getActiveUniform(p, i);
      const uname = info.name.replace(/\[0\]$/, '');
      const loc = gl.getUniformLocation(p, info.name);
      if (samplers.has(info.type)) {
        let u = GLOBAL_UNITS[uname];
        if (u === undefined) { u = unit++; if (u > MAX_LOCAL_UNIT) throw new Error('[WB.gl] ' + name + ': more than 10 local samplers'); }
        gl.uniform1i(loc, u);
        P.units[uname] = u; P.targets[uname] = targets[info.type] || gl.TEXTURE_2D;
        P.uniforms[uname] = { loc, type: info.type, set: null };
      } else {
        P.uniforms[uname] = { loc, type: info.type, size: info.size, set: setterFor(info.type, loc) };
      }
    }
    const nb = gl.getProgramParameter(p, gl.ACTIVE_UNIFORM_BLOCKS);
    for (let i = 0; i < nb; i++) gl.uniformBlockBinding(p, i, blockBinding(gl.getActiveUniformBlockName(p, i)));
    P.use = () => useProgram(p);
    P.has = (u) => !!P.uniforms[u];
    P.set = (u, val) => { const e = P.uniforms[u]; if (e && e.set) { useProgram(p); e.set(val); } return P; };
    P.tex = (u, t) => {
      const unitN = P.units[u]; if (unitN === undefined) return P;
      useProgram(p); bindTexture(unitN, t); return P;
    };
    P.dispose = () => { gl.deleteProgram(p); g.programs.delete(key); };
    g.programs.set(key, P);
    return P;
  }
  /** Bind a texture wrapper (or raw WebGLTexture + target) to a unit. */
  function bindTexture(unit, t, target) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    if (!t) { gl.bindTexture(target || gl.TEXTURE_2D, null); return; }
    gl.bindTexture(t.target || target || gl.TEXTURE_2D, t.tex || t);
  }

  // ------------------------------------------------------------------ buffers, meshes, instances
  function buffer(target, data, usage) {
    const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage || gl.STATIC_DRAW); return b;
  }
  /** Default values of attributes a mesh does not supply (generic attribute state is global, set once). */
  function attribDefaults() { gl.vertexAttrib3f(LOC.aNrm, 0, 1, 0); gl.vertexAttrib4f(LOC.aCol, 1, 1, 1, 1); gl.vertexAttrib2f(LOC.aUv, 0, 0); }
  attribDefaults();

  /**
   * Instance buffer with a declared layout: [{loc: 4.., size: 1..4, name?}] (floats, tightly packed, interleaved).
   * I.update(float32Array, count) uploads count instances · I.count · I.stride (floats) · I.max
   */
  function instances(layout, max, opts = {}) {
    let stride = 0; for (const a of layout) { a.offset = stride; stride += a.size; }
    const I = { layout, stride, max, count: 0, buf: gl.createBuffer(), divisor: opts.divisor || 1 };
    gl.bindBuffer(gl.ARRAY_BUFFER, I.buf); gl.bufferData(gl.ARRAY_BUFFER, max * stride * 4, gl.DYNAMIC_DRAW);
    I.update = (data, count) => {
      count = Math.min(count, I.max);
      gl.bindBuffer(gl.ARRAY_BUFFER, I.buf);
      if (count > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * stride);
      I.count = count; return I;
    };
    I.dispose = () => { gl.deleteBuffer(I.buf); g.resources.delete(I); };
    g.resources.add(I);
    return I;
  }
  function bindInstances(I) {
    gl.bindBuffer(gl.ARRAY_BUFFER, I.buf);
    for (const a of I.layout) {
      gl.enableVertexAttribArray(a.loc);
      gl.vertexAttribPointer(a.loc, a.size, gl.FLOAT, false, I.stride * 4, a.offset * 4);
      gl.vertexAttribDivisor(a.loc, I.divisor);
    }
  }
  /**
   * MeshData → GPU mesh. opts: {dynamic, instances: I, mode: 'triangles'|'lines'|'points'|'strip'}.
   * M.draw(instanceCount?) · M.update(MeshData) (same or smaller sizes when dynamic) · M.count · M.bounds · M.dispose()
   */
  function mesh(data, opts = {}) {
    const usage = opts.dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const M = { vao, bufs: {}, bounds: data.bounds || null, inst: opts.instances || null, mode: { triangles: gl.TRIANGLES, lines: gl.LINES, points: gl.POINTS, strip: gl.TRIANGLE_STRIP }[opts.mode || 'triangles'] };
    const attr = (key, loc, size) => {
      if (!data[key]) return;
      M.bufs[key] = buffer(gl.ARRAY_BUFFER, data[key], usage);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    // pos4: a mesh whose shader reads its own four numbers per vertex (folded grass)
    attr('pos', LOC.aPos, 3); attr('pos4', LOC.aPos, 4); attr('nrm', LOC.aNrm, 3); attr('col', LOC.aCol, 4); attr('uv', LOC.aUv, 2);
    if (data.idx) {
      M.idxType = data.idx instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
      M.bufs.idx = buffer(gl.ELEMENT_ARRAY_BUFFER, data.idx, usage); M.count = data.idx.length;
    } else M.count = data.pos.length / 3;
    if (M.inst) bindInstances(M.inst);
    gl.bindVertexArray(null);
    M.update = (d) => {
      gl.bindVertexArray(null);
      for (const k of ['pos', 'nrm', 'col', 'uv']) if (d[k] && M.bufs[k]) { gl.bindBuffer(gl.ARRAY_BUFFER, M.bufs[k]); gl.bufferData(gl.ARRAY_BUFFER, d[k], usage); }
      if (d.idx && M.bufs.idx) { gl.bindVertexArray(vao); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.idx, usage); gl.bindVertexArray(null); M.count = d.idx.length; }
      else if (!M.bufs.idx && d.pos) M.count = d.pos.length / 3;
      if (d.bounds) M.bounds = d.bounds;
      return M;
    };
    /** count: optional element count override (draw a prefix). */
    M.draw = (instanceCount, count) => {
      const n = count === undefined ? M.count : count;
      if (!n) return;
      gl.bindVertexArray(vao);
      const per = M.mode === gl.TRIANGLES ? n / 3 : M.mode === gl.TRIANGLE_STRIP ? n - 2 : 0;
      if (instanceCount !== undefined) {
        if (instanceCount <= 0) return;
        if (M.bufs.idx) gl.drawElementsInstanced(M.mode, n, M.idxType, 0, instanceCount); else gl.drawArraysInstanced(M.mode, 0, n, instanceCount);
        g.counters.tris += per * instanceCount; g.counters.instances += instanceCount;
      } else {
        if (M.bufs.idx) gl.drawElements(M.mode, n, M.idxType, 0); else gl.drawArrays(M.mode, 0, n);
        g.counters.tris += per;
      }
      g.counters.draws++;
    };
    M.dispose = () => { for (const k in M.bufs) gl.deleteBuffer(M.bufs[k]); gl.deleteVertexArray(vao); g.resources.delete(M); };
    g.resources.add(M);
    return M;
  }

  // ------------------------------------------------------------------ fullscreen triangle
  g.emptyVao = gl.createVertexArray();
  /** Use with WB.glsl.fullscreenVS: draws one triangle covering the viewport (attribute-less). */
  function fullscreen() { gl.bindVertexArray(g.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); g.counters.draws++; g.counters.tris++; }

  // ------------------------------------------------------------------ textures
  const FMT = () => ({
    rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], srgba8: [gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE],
    rg8: [gl.RG8, gl.RG, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE],
    rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT], r16f: [gl.R16F, gl.RED, gl.HALF_FLOAT],
    rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], rg32f: [gl.RG32F, gl.RG, gl.FLOAT], r32f: [gl.R32F, gl.RED, gl.FLOAT],
    r11g11b10f: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
    depth24: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], depth32f: [gl.DEPTH_COMPONENT32F, gl.DEPTH_COMPONENT, gl.FLOAT],
  });
  const fmts = FMT();
  /** Upload type for given data: Float32Array data into half-float textures is allowed. */
  const dataType = (f, data) => (data instanceof Float32Array ? gl.FLOAT : f[2]);
  function params(target, o) {
    const lin = o.filter !== 'nearest';
    const wrap = { repeat: gl.REPEAT, clamp: gl.CLAMP_TO_EDGE, mirror: gl.MIRRORED_REPEAT }[o.wrap || 'clamp'];
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, o.mips ? (lin ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST) : (lin ? gl.LINEAR : gl.NEAREST));
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
    if (target === gl.TEXTURE_3D || target === gl.TEXTURE_2D_ARRAY) gl.texParameteri(target, gl.TEXTURE_WRAP_R, wrap);
    if (o.aniso && g.caps.anisoExt) gl.texParameterf(target, g.caps.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(o.aniso, g.caps.maxAniso));
    if (o.compare) { gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  }
  /**
   * 2D texture. o: {w, h, format:'rgba8'|'srgba8'|'r8'|'rg8'|'rgba16f'|'r16f'|'rgba32f'|'depth24'|'depth32f'|…, data?, filter:'linear'|'nearest',
   * wrap:'clamp'|'repeat'|'mirror', mips, aniso, compare}. T: {tex, target, w, h, format, upload(data), resize(w,h), dispose()}
   */
  function texture(o) {
    const T = { tex: gl.createTexture(), target: gl.TEXTURE_2D, w: o.w, h: o.h, format: o.format || 'rgba8', opts: o };
    const f = fmts[T.format]; if (!f) throw new Error('[WB.gl] unknown texture format ' + T.format);
    gl.bindTexture(gl.TEXTURE_2D, T.tex);
    if (o.data === undefined || o.data === null) gl.texImage2D(gl.TEXTURE_2D, 0, f[0], T.w, T.h, 0, f[1], f[2], null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, f[0], T.w, T.h, 0, f[1], dataType(f, o.data), o.data);
    params(gl.TEXTURE_2D, o);
    if (o.mips) gl.generateMipmap(gl.TEXTURE_2D);
    T.upload = (data, x = 0, y = 0, w = T.w, h = T.h) => { gl.bindTexture(gl.TEXTURE_2D, T.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, f[1], dataType(f, data), data); if (o.mips) gl.generateMipmap(gl.TEXTURE_2D); return T; };
    T.resize = (w, h) => { if (w === T.w && h === T.h) return T; T.w = w; T.h = h; gl.bindTexture(gl.TEXTURE_2D, T.tex); gl.texImage2D(gl.TEXTURE_2D, 0, f[0], w, h, 0, f[1], f[2], null); return T; };
    T.dispose = () => { gl.deleteTexture(T.tex); g.resources.delete(T); };
    g.resources.add(T);
    return T;
  }
  /** 3D texture (o.d = depth) — same options as texture(). */
  function texture3d(o) {
    const T = { tex: gl.createTexture(), target: gl.TEXTURE_3D, w: o.w, h: o.h, d: o.d, format: o.format || 'rgba8' };
    const f = fmts[T.format];
    gl.bindTexture(gl.TEXTURE_3D, T.tex);
    gl.texImage3D(gl.TEXTURE_3D, 0, f[0], o.w, o.h, o.d, 0, f[1], o.data ? dataType(f, o.data) : f[2], o.data || null);
    params(gl.TEXTURE_3D, o);
    if (o.mips) gl.generateMipmap(gl.TEXTURE_3D);
    T.dispose = () => { gl.deleteTexture(T.tex); g.resources.delete(T); };
    g.resources.add(T);
    return T;
  }
  /** 2D array texture (o.layers). Depth formats with o.compare → sampler2DArrayShadow. */
  function textureArray(o) {
    const T = { tex: gl.createTexture(), target: gl.TEXTURE_2D_ARRAY, w: o.w, h: o.h, layers: o.layers, format: o.format || 'rgba8' };
    const f = fmts[T.format];
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, T.tex);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, f[0], o.w, o.h, o.layers, 0, f[1], o.data ? dataType(f, o.data) : f[2], o.data || null);
    params(gl.TEXTURE_2D_ARRAY, o);
    T.dispose = () => { gl.deleteTexture(T.tex); g.resources.delete(T); };
    g.resources.add(T);
    return T;
  }
  /** Texture from a canvas / ImageData / ImageBitmap (sRGB content → format 'srgba8' to sample linear). */
  function textureFromCanvas(src, o = {}) {
    const fmt = o.format || 'srgba8', f = fmts[fmt];
    const T = { tex: gl.createTexture(), target: gl.TEXTURE_2D, w: src.width, h: src.height, format: fmt };
    gl.bindTexture(gl.TEXTURE_2D, T.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!o.flipY);
    gl.texImage2D(gl.TEXTURE_2D, 0, f[0], f[1], f[2], src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    params(gl.TEXTURE_2D, Object.assign({ mips: true, wrap: 'repeat', aniso: 8 }, o));
    if (o.mips !== false) gl.generateMipmap(gl.TEXTURE_2D);
    T.dispose = () => { gl.deleteTexture(T.tex); g.resources.delete(T); };
    g.resources.add(T);
    return T;
  }
  const depthTexture = (w, h, o = {}) => texture(Object.assign({ w, h, format: 'depth24', filter: 'nearest' }, o));

  // ------------------------------------------------------------------ render targets
  /**
   * Framebuffer. o: {w, h, colors: ['rgba16f', …] (textures), depth: 'texture'|'renderbuffer'|null, depthFormat: 'depth24',
   *   samples: n (>0 → multisample renderbuffers for colour AND depth; resolve with blit), filter}.
   * RT: {fbo, w, h, colors: [T]|[rb], depth: T|rb, samples, bind(), resize(w,h), blitTo(dst, {color, depth, filter}), dispose()}
   */
  function target(o) {
    const RT = { fbo: null, w: o.w | 0, h: o.h | 0, colors: [], depth: null, samples: o.samples || 0, opts: o };
    const build = () => {
      if (RT.fbo) free();
      RT.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, RT.fbo); st.fbo = RT.fbo;
      const cfs = o.colors || [];
      const bufs = [];
      cfs.forEach((fmt, i) => {
        if (RT.samples > 0) {
          const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, RT.samples, fmts[fmt][0], RT.w, RT.h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.RENDERBUFFER, rb);
          RT.colors.push({ rb, format: fmt });
        } else if (o.colorRenderbuffer) {
          const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
          gl.renderbufferStorage(gl.RENDERBUFFER, fmts[fmt][0], RT.w, RT.h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.RENDERBUFFER, rb);
          RT.colors.push({ rb, format: fmt });
        } else {
          const t = texture({ w: RT.w, h: RT.h, format: fmt, filter: o.filter || 'linear', wrap: 'clamp' });
          g.resources.delete(t);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0);
          RT.colors.push(t);
        }
        bufs.push(gl.COLOR_ATTACHMENT0 + i);
      });
      gl.drawBuffers(bufs.length ? bufs : [gl.NONE]);
      if (!bufs.length) gl.readBuffer(gl.NONE);
      const df = o.depthFormat || 'depth24';
      if (o.depth === 'texture' && RT.samples === 0) {
        RT.depth = texture({ w: RT.w, h: RT.h, format: df, filter: 'nearest', compare: o.compare });
        g.resources.delete(RT.depth);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, RT.depth.tex, 0);
      } else if (o.depth) {
        const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        if (RT.samples > 0) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, RT.samples, fmts[df][0], RT.w, RT.h);
        else gl.renderbufferStorage(gl.RENDERBUFFER, fmts[df][0], RT.w, RT.h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
        RT.depth = { rb, format: df };
      }
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      RT.complete = status === gl.FRAMEBUFFER_COMPLETE;
      bindFramebuffer(null);
    };
    const free = () => {
      for (const c of RT.colors) c.rb ? gl.deleteRenderbuffer(c.rb) : c.dispose();
      if (RT.depth) RT.depth.rb ? gl.deleteRenderbuffer(RT.depth.rb) : RT.depth.dispose();
      gl.deleteFramebuffer(RT.fbo); if (st.fbo === RT.fbo) st.fbo = undefined;
      RT.colors = []; RT.depth = null; RT.fbo = null;
    };
    build();
    RT.bind = () => { bindFramebuffer(RT.fbo); viewport(0, 0, RT.w, RT.h); return RT; };
    RT.resize = (w, h, samples) => {
      w = Math.max(1, w | 0); h = Math.max(1, h | 0);
      if (w === RT.w && h === RT.h && (samples === undefined || samples === RT.samples)) return RT;
      RT.w = w; RT.h = h; if (samples !== undefined) RT.samples = samples; build(); return RT;
    };
    /** Copy (resolve) into dst (another RT, or null = canvas). Depth blits need identical depth formats. */
    RT.blitTo = (dst, b = {}) => {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, RT.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst ? dst.fbo : null);
      const dw = dst ? dst.w : gl.drawingBufferWidth, dh = dst ? dst.h : gl.drawingBufferHeight;
      let mask = 0;
      if (b.color !== false) mask |= gl.COLOR_BUFFER_BIT;
      if (b.depth) mask |= gl.DEPTH_BUFFER_BIT;
      gl.readBuffer(b.color === false ? gl.NONE : gl.COLOR_ATTACHMENT0);
      gl.blitFramebuffer(0, 0, RT.w, RT.h, 0, 0, dw, dh, mask, b.filter === 'linear' && !(mask & gl.DEPTH_BUFFER_BIT) ? gl.LINEAR : gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      st.fbo = undefined;
    };
    RT.dispose = () => { free(); g.resources.delete(RT); };
    g.resources.add(RT);
    return RT;
  }
  /** Depth-only framebuffer onto one layer of an array texture (shadow cascades). */
  function layerTarget(arrayTex, layer) {
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, arrayTex.tex, 0, layer);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    const L = { fbo, w: arrayTex.w, h: arrayTex.h, complete: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE };
    st.fbo = fbo; bindFramebuffer(null);
    L.bind = () => { bindFramebuffer(fbo); viewport(0, 0, L.w, L.h); return L; };
    L.dispose = () => { gl.deleteFramebuffer(fbo); g.resources.delete(L); };
    g.resources.add(L);
    return L;
  }
  /** Bind the canvas framebuffer with a full viewport. */
  function bindScreen() { bindFramebuffer(null); viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); }

  // ------------------------------------------------------------------ UBO helper
  /** Uniform buffer for block `name` (std140; author the Float32Array layout yourself). U.data · U.update(nFloats?) · U.bind() */
  function ubo(name, floats) {
    const U = { name, data: new Float32Array(floats), buf: gl.createBuffer(), binding: blockBinding(name) };
    gl.bindBuffer(gl.UNIFORM_BUFFER, U.buf); gl.bufferData(gl.UNIFORM_BUFFER, U.data.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, U.binding, U.buf);
    U.update = (n) => { gl.bindBuffer(gl.UNIFORM_BUFFER, U.buf); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, U.data, 0, n || U.data.length); return U; };
    U.bind = () => { gl.bindBufferBase(gl.UNIFORM_BUFFER, U.binding, U.buf); return U; };
    U.dispose = () => { gl.deleteBuffer(U.buf); g.resources.delete(U); };
    g.resources.add(U);
    return U;
  }

  // ------------------------------------------------------------------ procedural textures
  /** Periodic gradient noise (period p lattice cells) in [-1,1]. */
  const H = WB.math.hashi;
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function grad3(ix, iy, iz, p, seed, dx, dy, dz) {
    const h = H(((ix % p) + p) % p, ((iy % p) + p) % p, ((iz % p) + p) % p, seed) & 15;
    const u = h < 8 ? dx : dy, v = h < 4 ? dy : (h === 12 || h === 14 ? dx : dz);
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  }
  function pnoise3(x, y, z, p, seed) {
    const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), fx = x - x0, fy = y - y0, fz = z - z0;
    const u = fade(fx), v = fade(fy), w = fade(fz);
    const L = (a, b, t) => a + (b - a) * t;
    return L(
      L(L(grad3(x0, y0, z0, p, seed, fx, fy, fz), grad3(x0 + 1, y0, z0, p, seed, fx - 1, fy, fz), u),
        L(grad3(x0, y0 + 1, z0, p, seed, fx, fy - 1, fz), grad3(x0 + 1, y0 + 1, z0, p, seed, fx - 1, fy - 1, fz), u), v),
      L(L(grad3(x0, y0, z0 + 1, p, seed, fx, fy, fz - 1), grad3(x0 + 1, y0, z0 + 1, p, seed, fx - 1, fy, fz - 1), u),
        L(grad3(x0, y0 + 1, z0 + 1, p, seed, fx, fy - 1, fz - 1), grad3(x0 + 1, y0 + 1, z0 + 1, p, seed, fx - 1, fy - 1, fz - 1), u), v), w);
  }
  /** Periodic worley F1 (period p cells), ≈ [0,1]. */
  function pworley3(x, y, z, p, seed) {
    const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
    let best = 9;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = x0 + i, cy = y0 + j, cz = z0 + k;
      const h = H(((cx % p) + p) % p, ((cy % p) + p) % p, ((cz % p) + p) % p, seed);
      const px = cx + (h & 1023) / 1024, py = cy + ((h >>> 10) & 1023) / 1024, pz = cz + ((h >>> 20) & 1023) / 1024;
      const d = (px - x) * (px - x) + (py - y) * (py - y) + (pz - z) * (pz - z);
      if (d < best) best = d;
    }
    return Math.min(1, Math.sqrt(best));
  }
  /** 256² RGBA8 tiling noise: R = fbm (4 oct, base period 8), G = fbm (period 16), B = worley F1 (period 8), A = fbm (period 32). Repeat-wrapped, mipmapped. */
  function makeNoise2() {
    const N = 256, d = new Uint8Array(N * N * 4);
    const fbm = (x, y, p, oct, seed) => { let s = 0, a = 0.5, n = 0; for (let o = 0; o < oct; o++) { s += a * pnoise3(x, y, 0.5, p, seed + o); n += a; a *= 0.5; x *= 2; y *= 2; p *= 2; } return s / n; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N, o = (j * N + i) * 4;
      d[o] = Math.max(0, Math.min(255, 128 + 150 * fbm(u * 8, v * 8, 8, 4, 11)));
      d[o + 1] = Math.max(0, Math.min(255, 128 + 150 * fbm(u * 16, v * 16, 16, 3, 23)));
      d[o + 2] = 255 * pworley3(u * 8, v * 8, 0.5, 8, 37);
      d[o + 3] = Math.max(0, Math.min(255, 128 + 150 * fbm(u * 32, v * 32, 32, 2, 51)));
    }
    return texture({ w: N, h: N, format: 'rgba8', data: d, wrap: 'repeat', mips: true, aniso: 4 });
  }
  /** 64² blue noise (R8, rank / N), void-and-cluster style energy picking on a torus. */
  function makeBlueNoise() {
    const N = 64, NN = N * N, R = 5, sigma2 = 2 * 1.9 * 1.9;
    const energy = new Float32Array(NN), set = new Uint8Array(NN), out = new Uint8Array(NN);
    const ker = []; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) ker.push(x, y, Math.exp(-(x * x + y * y) / sigma2));
    // deterministic tiny jitter breaks ties without Math.random
    for (let i = 0; i < NN; i++) energy[i] = (H(i, 7, 3, 99) & 1023) * 1e-7;
    for (let rank = 0; rank < NN; rank++) {
      let best = -1, be = Infinity;
      for (let i = 0; i < NN; i++) if (!set[i] && energy[i] < be) { be = energy[i]; best = i; }
      set[best] = 1; out[best] = Math.floor(rank * 256 / NN);
      const bx = best % N, by = (best / N) | 0;
      for (let k = 0; k < ker.length; k += 3) { const x = (bx + ker[k] + N) % N, y = (by + ker[k + 1] + N) % N; energy[y * N + x] += ker[k + 2]; }
    }
    return texture({ w: N, h: N, format: 'r8', data: out, filter: 'nearest', wrap: 'repeat' });
  }
  /**
   * [paper] The sheet everything is folded from: P² RGBA8, tiling (3.2 m), mipmapped. A real relief that answers the light, not a stain:
   *   RG slope of the surface, 0.5 = flat, ± 0.5 = ± 0.5 m per m: crumple (tents along short straight creases: flat facets that meet in lines), long
   *      kozo fibres lying proud, the tooth of the mould
   *   B  pigment, 0.5 = mean: cloudy formation, pale fibres above, dark bark fibres and flecks below
   *   A  creases, 0.5 = none: a worn pale ridge above, a dark groove below
   */
  function makePaper(P = 1024) {
    const PP = P * P, M = P - 1, h = new Float32Array(PP), pig = new Float32Array(PP), fib = new Float32Array(PP), dark = new Float32Array(PP), mark = new Float32Array(PP), d = new Uint8Array(PP * 4), S = P / 1024;
    let seed = 20261222; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    // crumple: every crease a tent along a short straight line, tapering to its ends
    for (let k = 0; k < 70; k++) {
      const cx = rnd() * P, cy = rnd() * P, a = rnd() * Math.PI, dx = Math.cos(a), dy = Math.sin(a), len = (70 + 250 * rnd() * rnd()) * S, w = (26 + 120 * rnd() * rnd()) * S, up = rnd() < 0.55 ? 1 : -1, amp = up * w * (0.05 + 0.08 * rnd()), wear = 0.25 + 0.6 * rnd() * rnd();
      const bx = Math.ceil(Math.abs(dx) * len + Math.abs(dy) * w), by = Math.ceil(Math.abs(dy) * len + Math.abs(dx) * w), x0 = Math.floor(cx), y0 = Math.floor(cy);
      for (let y = y0 - by; y <= y0 + by; y++) { const Y = (y & M) * P; for (let x = x0 - bx; x <= x0 + bx; x++) {
        const px = x - cx, py = y - cy, t = Math.abs(px * dx + py * dy) / len, s = Math.abs(py * dx - px * dy);
        if (t >= 1 || s >= w) continue;
        const e = 1 - t * t, i = Y + (x & M); h[i] += amp * (1 - s / w) * e;
        if (s < 2.4 * S) { const m = up * wear * e * (1 - s / (2.4 * S)); if (Math.abs(m) > Math.abs(mark[i])) mark[i] = m; }
      } }
    }
    const splat = (A, x, y, k) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, X = x0 & M, X1 = (x0 + 1) & M, Y = (y0 & M) * P, Y1 = ((y0 + 1) & M) * P;
      A[Y + X] = Math.max(A[Y + X], k * (1 - fx) * (1 - fy)); A[Y + X1] = Math.max(A[Y + X1], k * fx * (1 - fy)); A[Y1 + X] = Math.max(A[Y1 + X], k * (1 - fx) * fy); A[Y1 + X1] = Math.max(A[Y1 + X1], k * fx * fy); };
    const fibre = (A, len, k, cur, wide) => { let x = rnd() * P, y = rnd() * P, a = rnd() * 6.2832; const c = (rnd() - 0.5) * cur, c2 = (rnd() - 0.5) * cur * 0.06;
      for (let t = 0; t < len; t += 0.5) { const e = k * Math.min(1, Math.min(t, len - t) / 14); splat(A, x, y, e); if (wide) splat(A, x - Math.sin(a), y + Math.cos(a), e * 0.8); x += Math.cos(a) * 0.5; y += Math.sin(a) * 0.5; a += (c + c2 * t) * 0.5; } };
    const nf = 1.0 * S * S;
    for (let f = 0; f < 1150 * nf; f++) fibre(fib, (40 + 240 * rnd() * rnd()) * S, 0.3 + 0.7 * rnd(), 0.035, rnd() < 0.5);         // pale kozo, long and loose
    for (let f = 0; f < 330 * nf; f++) fibre(dark, (24 + 130 * rnd() * rnd()) * S, 0.3 + 0.7 * rnd() * rnd(), 0.05, rnd() < 0.2);      // dyed and dark ones
    for (let f = 0; f < 240 * nf; f++) fibre(dark, (4 + 12 * rnd()) * S, 0.7 + 0.3 * rnd(), 0.2, true);                                // flecks of bark
    // formation (pigment) and tooth (relief): value noise on tiling lattices
    const layer = (n, A, amp) => { const L = new Float32Array(n * n), c = P / n; for (let i = 0; i < n * n; i++) L[i] = (rnd() - 0.5) * 2 * amp;
      const fx = new Float32Array(P), ix = new Int32Array(P), jx = new Int32Array(P); for (let x = 0; x < P; x++) { const q = x / c, i = Math.floor(q), t = q - i; ix[x] = i % n; jx[x] = (i + 1) % n; fx[x] = t * t * (3 - 2 * t); }
      for (let y = 0; y < P; y++) { const a = ix[y] * n, b = jx[y] * n, s = fx[y], o = y * P; for (let x = 0; x < P; x++) { const i = ix[x], j = jx[x], t = fx[x], u = L[a + i] + (L[a + j] - L[a + i]) * t, v = L[b + i] + (L[b + j] - L[b + i]) * t; A[o + x] += u + (v - u) * s; } } };
    layer(8, pig, 0.07); layer(20, pig, 0.07); layer(50, pig, 0.07); layer(128, pig, 0.05);
    layer(64, h, 1.1 * S); layer(170, h, 0.62 * S); layer(341, h, 0.34 * S);
    for (let i = 0; i < PP; i++) h[i] += fib[i] * 0.95 * S + dark[i] * 0.6 * S;
    const q = (n) => (n <= 0 ? 0 : n >= 1 ? 255 : Math.round(n * 255));
    for (let y = 0; y < P; y++) { const Y = y * P, Yu = ((y + 1) & M) * P, Yd = ((y - 1) & M) * P;
      for (let x = 0; x < P; x++) { const i = Y + x, o = i * 4;
        d[o] = q(0.5 + (h[Y + ((x + 1) & M)] - h[Y + ((x - 1) & M)]) * 0.5); d[o + 1] = q(0.5 + (h[Yu + x] - h[Yd + x]) * 0.5);
        d[o + 2] = q(0.5 + pig[i] + fib[i] * 0.48 - dark[i] * 0.42); d[o + 3] = q(0.5 + mark[i] * 0.5); } }
    return texture({ w: P, h: P, format: 'rgba8', data: d, filter: 'linear', wrap: 'repeat', mips: true, aniso: 8 });
  }

  // ------------------------------------------------------------------ context loss
  const lossHandlers = { lost: [], restored: [] };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); g.lost = true; for (const f of lossHandlers.lost) f(); }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    g.lost = false; g.programs.clear(); g.resources.clear(); resetState(); probe(); attribDefaults();
    g.emptyVao = gl.createVertexArray();
    for (const f of lossHandlers.restored) f();
  }, false);
  /** f('lost'|'restored', fn) — restored handlers must recreate every GL object (old handles are dead). */
  g.onContext = (kind, fn) => lossHandlers[kind].push(fn);

  /** Reset per-frame counters (WB.view calls this at the start of V.draw). */
  g.beginFrame = () => { g.counters.draws = 0; g.counters.tris = 0; g.counters.instances = 0; };

  Object.assign(g, { state, OPAQUE, blend, viewport, bindFramebuffer, bindScreen, useProgram, resetState, program, preprocess, blockBinding, bindTexture,
    buffer, mesh, instances, fullscreen, texture, texture3d, textureArray, textureFromCanvas, depthTexture, target, layerTarget, ubo,
    makeNoise2, makeBlueNoise, makePaper });
  return g;
}

WB.gl = { create, LOC, BLOCKS, GLOBAL_UNITS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
