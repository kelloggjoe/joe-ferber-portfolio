// WebGL2 renderer: HDR scene, GPU particles, cube-map terrain that impacts are stamped into.
import * as S from "./shaders.js?v=2";

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
export const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const rotY = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]]; };
export const SUN = norm([.86, .34, .42]);

function cubeSphere(n) {
  const v = [], ix = [];
  for (let f = 0; f < 6; f++) {
    const base = v.length / 3, ax = f >> 1, s = f & 1 ? -1 : 1;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const p = [0, 0, 0]; p[ax] = s; p[(ax + 1) % 3] = Math.tan((i / n * 2 - 1) * Math.PI / 4) * s; p[(ax + 2) % 3] = Math.tan((j / n * 2 - 1) * Math.PI / 4); v.push(...norm(p));
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i; ix.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  }
  return [new Float32Array(v), new Uint32Array(ix)];
}

export class View {
  constructor(canvas, mobile) {
    this.canvas = canvas; this.mobile = mobile; this.scale = Math.min(devicePixelRatio || 1, mobile ? 1.75 : 2); this.maxScale = this.scale;
    const gl = this.gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance" });
    if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) throw new Error("no webgl2");
    this.hdr = gl.getExtension("EXT_color_buffer_float") ? gl.R11F_G11F_B10F : gl.RGBA16F; this.base = mobile ? 512 : 1024; this.dynN = mobile ? 320 : 512; this.N = mobile ? 30000 : 90000;
    this.progs = {};
    const P = (n, v, f, tf) => this.progs[n] = this.program(v, f, tf);
    P("bake", S.QUAD, S.BAKE); P("decal", S.QUAD, S.DECAL); P("flat", S.QUAD, S.FLAT); P("neb", S.QUAD, S.NEBULA);
    P("planet", S.PLANET_VS, S.PLANET_FS); P("cloud", S.CLOUD_VS, S.CLOUD_FS); P("air", S.AIR_VS, S.AIR_FS); P("sky", S.QUAD, S.SKY);
    P("rock", S.ROCK_VS, S.ROCK_FS); P("chunk", S.ROCK_VS, S.CHUNK_FS); P("sim", S.PSIM_VS, S.NULL_FS, ["vP", "vV"]); P("part", S.PART_VS, S.PART_FS); P("line", S.LINE_VS, S.LINE_FS);
    P("down", S.QUAD, S.DOWN); P("up", S.QUAD, S.UP); P("final", S.QUAD, S.FINAL);
    this.empty = gl.createVertexArray(); this.fbo = gl.createFramebuffer();
    this.ball = this.mesh(cubeSphere(mobile ? 80 : 128)); this.shell = this.mesh(cubeSphere(24));
    this.rocks = this.instanced(cubeSphere(mobile ? 8 : 12)); this.chunks = this.instanced(cubeSphere(mobile ? 4 : 6));
    this.baseT = this.cube(this.base, true); this.dynT = this.cube(this.dynN, false); this.nebT = this.cube(mobile ? 256 : 512, false);
    this.faces("neb", this.nebT, mobile ? 256 : 512); this.clearDyn();
    this.particles(); this.line = gl.createVertexArray(); this.lineB = gl.createBuffer();
    gl.bindVertexArray(this.line); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineB); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    const s = gl.getInternalformatParameter(gl.RENDERBUFFER, this.hdr, gl.SAMPLES); this.samples = s && s.length ? Math.min(4, s[0]) : 0;
    this.right = [1, 0, 0]; this.up = [0, 1, 0]; this.eye = [0, 0, 4];
  }
  program(vs, fs, tf) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(sh)); gl.attachShader(p, sh);
    }
    if (tf) gl.transformFeedbackVaryings(p, tf, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[k] = gl.getUniformLocation(p, k); }
    return { p, u };
  }
  use(n, set = {}) {
    const gl = this.gl, { p, u } = this.progs[n]; gl.useProgram(p);
    for (const k in set) {
      const l = u[k], v = set[k]; if (!l) continue;
      if (v.cube) { gl.activeTexture(gl.TEXTURE0 + v.unit); gl.bindTexture(gl.TEXTURE_CUBE_MAP, v.cube); gl.uniform1i(l, v.unit); }
      else if (v.tex) { gl.activeTexture(gl.TEXTURE0 + v.unit); gl.bindTexture(gl.TEXTURE_2D, v.tex); gl.uniform1i(l, v.unit); }
      else if (v.int !== undefined) gl.uniform1i(l, v.int);
      else if (typeof v === "number") gl.uniform1f(l, v);
      else if (v.v2) gl.uniform2fv(l, v.v2); else if (v.v4) gl.uniform4fv(l, v.v4); else if (v.m3) gl.uniformMatrix3fv(l, false, v.m3);
      else if (v.length === 16) gl.uniformMatrix4fv(l, false, v); else gl.uniform3fv(l, v);
    }
  }
  mesh([v, ix]) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
    return { vao, n: ix.length };
  }
  instanced(g) {
    const gl = this.gl, m = this.mesh(g); gl.bindVertexArray(m.vao); m.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
    gl.bindVertexArray(null); return m;
  }
  cube(n, mips) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, mips ? Math.log2(n) + 1 | 0 : 1, gl.RGBA16F, n, n);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, w, gl.CLAMP_TO_EDGE);
    return t;
  }
  faces(prog, tex, n, set = {}) {
    const gl = this.gl; this.use(prog, set); gl.bindVertexArray(this.empty); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, n, n); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, tex, 0);
      if (this.progs[prog].u.uFace) gl.uniform1i(this.progs[prog].u.uFace, f); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
  bake(seed, land) {
    const gl = this.gl; gl.disable(gl.BLEND); this.faces("bake", this.baseT, this.base, { uSeed: seed, uLand: land });
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.baseT); gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  }
  clearDyn() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.clearColor(0, 0, 0, 0); for (let f = 0; f < 6; f++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, this.dynT, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }
  // marks: {d, a, depth, heat, soot, seed}
  stamp(marks) {
    const gl = this.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = 0; i < marks.length; i += 12) {
      const m = marks.slice(i, i + 12), at = new Float32Array(48), how = new Float32Array(48);
      m.forEach((x, k) => { at.set([...x.d, x.a], k * 4); how.set([x.depth, x.heat, x.soot, x.seed], k * 4); });
      this.faces("decal", this.dynT, this.dynN, { uAt: { v4: at }, uHow: { v4: how }, uN: { int: m.length } });
    }
    gl.disable(gl.BLEND);
  }
  cool(dt) {
    const gl = this.gl; gl.enable(gl.BLEND); gl.blendColor(Math.exp(-dt * .002), Math.exp(-dt * .1), Math.exp(-dt * .006), Math.exp(-dt * .05)); gl.blendFuncSeparate(gl.ZERO, gl.CONSTANT_COLOR, gl.ZERO, gl.CONSTANT_ALPHA);
    this.faces("flat", this.dynT, this.dynN); gl.disable(gl.BLEND);
  }
  particles() {
    const gl = this.gl, N = this.N; this.cur = 0; this.head = 0; this.live = 0; this.until = 0; this.state = []; this.simV = []; this.drawV = [];
    this.meta = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.meta); gl.bufferData(gl.ARRAY_BUFFER, N * 16, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 2; i++) { this.state[i] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.state[i]); gl.bufferData(gl.ARRAY_BUFFER, N * 32, gl.DYNAMIC_COPY); }
    for (let i = 0; i < 2; i++) for (const [arr, div] of [[this.simV, 0], [this.drawV, 1]]) {
      const v = arr[i] = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, this.state[i]);
      for (let k = 0; k < 2; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, k * 16); gl.vertexAttribDivisor(k, div); }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.meta); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, div);
    }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); this.tf = gl.createTransformFeedback();
  }
  clearParticles() { this.live = 0; this.head = 0; }
  // st: 8 floats each (position, life, velocity, heat). mt: 4 floats each (size, kind, seed, life).
  emit(st, mt, n, now, longest) {
    const gl = this.gl; this.until = Math.max(this.until, now + longest); let done = 0;
    while (done < n) {
      const k = Math.min(n - done, this.N - this.head);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.state[this.cur]); gl.bufferSubData(gl.ARRAY_BUFFER, this.head * 32, st, done * 8, k * 8);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.meta); gl.bufferSubData(gl.ARRAY_BUFFER, this.head * 16, mt, done * 4, k * 4);
      this.head += k; this.live = Math.max(this.live, this.head); if (this.head >= this.N) this.head = 0; done += k;
    }
  }
  moveParticles(dt, s) {
    if (s.now > this.until) this.clearParticles();
    if (!this.live || dt <= 0) return;
    const gl = this.gl, o = 1 - this.cur; this.use("sim", { uDt: dt, uM: s.mass, uRad: s.solid, uMoon: { v4: s.moons } });
    gl.bindVertexArray(this.simV[this.cur]); gl.enable(gl.RASTERIZER_DISCARD); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.tf); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.state[o]);
    gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, this.live); gl.endTransformFeedback();
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.disable(gl.RASTERIZER_DISCARD); gl.bindVertexArray(null); this.cur = o;
  }
  resize() {
    const gl = this.gl, c = this.canvas, w = Math.max(2, Math.round(c.clientWidth * this.scale)), h = Math.max(2, Math.round(c.clientHeight * this.scale));
    if (w === this.w && h === this.h) return; this.w = c.width = w; this.h = c.height = h;
    const del = this.targets; if (del) { for (const f of del.fb) gl.deleteFramebuffer(f); for (const t of del.tx) gl.deleteTexture(t); for (const r of del.rb) gl.deleteRenderbuffer(r); }
    const T = this.targets = { fb: [], tx: [], rb: [] };
    const tex = (w, h) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, this.hdr, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); T.fb.push(f); T.tx.push(t); return { t, f, w, h }; };
    const rb = (fmt) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); if (this.samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, fmt, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h); T.rb.push(r); return r; };
    const ms = T.ms = gl.createFramebuffer(); T.fb.push(ms); gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb(this.hdr)); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH_COMPONENT24));
    T.scene = tex(w, h); T.bloom = []; let a = w, b = h; for (let i = 0; i < 6 && Math.min(a, b) > 12; i++) { a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); T.bloom.push(tex(a, b)); }
  }
  camera(eye, look, fov) {
    const f = norm(look.map((a, i) => a - eye[i])), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), asp = this.w / this.h, t = Math.tan(fov / 2), n = .05, far = 60;
    const proj = new Float32Array([1 / (t * asp), 0, 0, 0, 0, 1 / t, 0, 0, 0, -(this.shift || 0), -(far + n) / (far - n), -1, 0, 0, -2 * far * n / (far - n), 0]);
    const view = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1]);
    this.vp = mul(proj, view); this.inv = new Float32Array([...r, ...u, -f[0], -f[1], -f[2]]); this.tan = [t * asp, t]; this.eye = eye; this.right = r; this.up = u; this.fwd = f; this.px = 2 * t / this.h;
  }
  ray(x, y) { const a = (x * 2 - 1) * this.tan[0], b = (1 - y * 2 - (this.shift || 0)) * this.tan[1]; return norm(this.fwd.map((f, i) => f + this.right[i] * a + this.up[i] * b)); }
  draw(s) {
    const gl = this.gl, T = this.targets, sp = s.spin, c = Math.cos(sp), n = Math.sin(sp), spin = { m3: new Float32Array([c, 0, -n, 0, 1, 0, n, 0, c]) };
    const cam = rotY(this.eye, -sp), L = rotY(SUN, -sp), base = { cube: this.baseT, unit: 0 }, dyn = { cube: this.dynT, unit: 1 };
    const com = { uVP: this.vp, uSpin: spin, uBase: base, uDyn: dyn, uSea: s.sea, uMelt: s.melt, uR: s.radius, uTime: s.time, uCam: cam, uL: L, uShock: { v4: s.shock }, uShockI: { v2: s.shockI }, uLight: { v4: s.light }, uLightC: s.lightC, uKind: { int: s.kind }, uCloudSpin: s.cloudSpin, uCover: s.cover, uBeta: s.beta };
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, this.w, this.h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
    this.use("sky", { uInv: { m3: this.inv }, uTan: { v2: this.tan }, uL: SUN, uNeb: { cube: this.nebT, unit: 2 } }); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const solid = s.radius > .05;
    if (solid) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); this.use("planet", com); gl.bindVertexArray(this.ball.vao); gl.drawElements(gl.TRIANGLES, this.ball.n, gl.UNSIGNED_INT, 0); }
    gl.disable(gl.CULL_FACE);
    for (const [m, list, k] of [[this.rocks, s.rocks, s.rockN], [this.chunks, s.chunks, s.chunkN]]) if (k) {
      this.use(m === this.rocks ? "rock" : "chunk", { uVP: this.vp, uCamW: this.eye, uLW: SUN, uPl: { v4: [0, 0, 0, s.radius] }, uTime: s.time });
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferData(gl.ARRAY_BUFFER, list.subarray(0, k * 8), gl.STREAM_DRAW); gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, k);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.CULL_FACE);
    if (solid && s.cover > .01) { this.use("cloud", com); gl.bindVertexArray(this.ball.vao); gl.drawElements(gl.TRIANGLES, this.ball.n, gl.UNSIGNED_INT, 0); }
    if (solid) { this.use("air", com); gl.bindVertexArray(this.shell.vao); gl.drawElements(gl.TRIANGLES, this.shell.n, gl.UNSIGNED_INT, 0); }
    gl.disable(gl.CULL_FACE);
    if (this.live) { this.use("part", { uVP: this.vp, uCamW: this.eye, uLW: SUN, uRight: this.right, uUp: this.up, uPx: this.px, uRad: Math.max(s.radius, .02) }); gl.bindVertexArray(this.drawV[this.cur]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.live); }
    if (s.line && s.line.length) { this.use("line", { uVP: this.vp, uC: s.lineC, uDot: 4.5 * this.scale }); gl.bindVertexArray(this.line); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineB); gl.bufferData(gl.ARRAY_BUFFER, s.line, gl.STREAM_DRAW); gl.drawArrays(gl.POINTS, 0, s.line.length / 4); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.scene.f); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindVertexArray(this.empty); let src = T.scene;
    T.bloom.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this.use("down", { uT: { tex: src.t, unit: 0 }, uPix: { v2: [1 / src.w, 1 / src.h] }, uFirst: i ? 0 : 1 }); gl.drawArrays(gl.TRIANGLES, 0, 3); src = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = T.bloom.length - 1; i > 0; i--) { const a = T.bloom[i], b = T.bloom[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this.use("up", { uT: { tex: a.t, unit: 0 }, uPix: { v2: [1 / a.w, 1 / a.h] } }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h);
    this.use("final", { uT: { tex: T.scene.t, unit: 0 }, uB: { tex: T.bloom[0].t, unit: 1 }, uWhite: s.white }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }
}
