// The physical side of the painting: lays strokes into a paint layer (color + thickness) on the GPU,
// then lights it. Strokes persist, so each frame only pays for the new ones.

import { STRIDE } from "./painter.js";

const SEG = 10;

const STROKE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 a0; // x y angle length
layout(location=1) in vec4 a1; // halfwidth curve r g
layout(location=2) in vec4 a2; // b r2 g2 b2
layout(location=3) in vec4 a3; // seed alpha thick dry
uniform float aspect; uniform float px;
out vec2 vUv; flat out vec3 c1; flat out vec3 c2; flat out vec4 k; flat out vec2 dim; out vec2 dir;
void main(){
  float u=float(gl_VertexID/2)/${SEG}.0, v=float(gl_VertexID%2)*2.-1.;
  float s=u-.5, L=a0.w, W=a1.x*1.12;
  vec2 p=vec2(s*L, a1.y*L*(.25-s*s)*.8);
  vec2 t=normalize(vec2(1., -a1.y*s*1.6));
  p+=vec2(-t.y,t.x)*v*W;
  float c=cos(a0.z), n=sin(a0.z);
  vec2 q=a0.xy+vec2(c*p.x-n*p.y, n*p.x+c*p.y);
  dir=vec2(c*t.x-n*t.y, n*t.x+c*t.y);
  vUv=vec2(u,v*1.12); c1=vec3(a1.zw,a2.x); c2=a2.yzw; k=a3; dim=vec2(L,a1.x)*px;
  gl_Position=vec4(q.x/aspect*2., 1.-q.y*2., 0., 1.);
}`;

const NOISE = `
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n1(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }`;

const STROKE_FS = `#version 300 es
precision highp float;
in vec2 vUv; flat in vec3 c1; flat in vec3 c2; flat in vec4 k; flat in vec2 dim; in vec2 dir;
uniform sampler2D under; uniform vec2 res;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oH;
${NOISE}
void main(){
  float u=vUv.x, v=vUv.y, L=dim.x, W=max(dim.y,.6), av=abs(v), sd=k.x*97.;
  float f=clamp(W*.42,1.2,8.);
  float run=u*L/W;
  float b1=n1(vec2(v*f+sd, run*.22+sd*3.)), b2=n1(vec2(v*f*2.6+sd*2., run*.5+sd));
  float b=b1*.62+b2*.38;
  float capA=smoothstep(0.,.55, run-v*v*.6+(b-.5)*.7+.12);
  float tail=(1.-u)*L/W;
  float capB=smoothstep(0.,.8, tail-v*v*.6+(b-.5)*2.2+.15);
  float side=smoothstep(1.05,.74, av+(b-.5)*.55);
  float dry=mix(1., smoothstep(.3,.52,b), smoothstep(.08,.95,u)*k.w);
  float a=smoothstep(.14,.8,capA*capB*side*dry)*k.y;
  if(a<.01) discard;
  vec3 c=mix(c1,c2,smoothstep(.32,.68,n1(vec2(v*2.2+sd*5.,run*.12+sd))));
  c*=.95+.1*b;
  vec2 here=gl_FragCoord.xy/res;
  vec3 wet=texture(under, here-vec2(dir.x,-dir.y)*min(u*L*.55,W*3.)/res).rgb;
  c=mix(c,wet,(.06+.3*u)*smoothstep(.25,.8,b2)*.75);
  float ridge=smoothstep(.5,.8,av)*(1.-smoothstep(.8,1.05,av));
  float h=k.z*(.28+.55*b+.28*ridge+.26*smoothstep(.7,.92,u)*(1.-smoothstep(.95,1.,u)));
  oC=vec4(c,a); oH=vec4(h,0.,0.,a);
}`;

const QUAD_VS = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

// Raking light from the upper left over paint ridges, and canvas weave where paint is thin.
const LIGHT_FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D paint, height, old; uniform vec2 res; uniform float thread, fade; uniform bool keep;
${NOISE}
float thick(vec2 p,float k){ float h=texture(height,p/res).r; return k>=1.?h:mix(texture(old,p/res).a,h,k); }
float weave(vec2 p){
  vec2 q=p/thread; q+=(vec2(n1(q*.11),n1(q*.11+7.))-.5)*1.4;
  vec2 c=fract(q)-.5; float odd=mod(floor(q.x)+floor(q.y),2.);
  float wx=cos(c.y*3.14159)*(.72+.28*cos(c.x*3.14159)), wy=cos(c.x*3.14159)*(.72+.28*cos(c.y*3.14159));
  return mix(wx,wy,odd)*(.8+.4*n1(q*.7));
}
float H(vec2 p,float k){ float h=thick(p,k); return h+weave(p)*mix(.13,.03,smoothstep(.08,.45,h)); }
void main(){
  vec2 p=uv*res; float k=fade, flat0=thick(p,k);
  float h=H(p,k), dx=H(p+vec2(1,0),k)-H(p-vec2(1,0),k), dy=H(p+vec2(0,1),k)-H(p-vec2(0,1),k);
  vec3 n=normalize(vec3(-dx*1.9,-dy*1.9,1.)), l=normalize(vec3(-.55,.62,.62));
  float d=dot(n,l)/l.z;
  float r=3.*max(1.,thread/4.), ao=(thick(p+vec2(r,0),k)+thick(p-vec2(r,0),k)+thick(p+vec2(0,r),k)+thick(p-vec2(0,r),k))*.25;
  vec3 c=texture(paint,uv).rgb;
  if(k<1.) c=mix(texture(old,uv).rgb,c,k);
  if(keep){ o=vec4(c,flat0); return; }
  c*=1.+clamp(d-1.,-.5,.5)*.36;
  c*=1.-clamp(ao-flat0,0.,.3)*.22;
  float s=pow(max(dot(n,normalize(l+vec3(0,0,1))),0.),38.);
  c+=vec3(1.,.98,.94)*max(s-.2,0.)*.055*smoothstep(.1,.5,h);
  o=vec4(c,1.);
}`;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}

export class PaintCanvas {
  constructor(el) {
    this.el = el;
    const gl = this.gl = el.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!gl) throw new Error("no webgl2");
    this.build();
  }
  build() {
    const gl = this.gl;
    gl.clearColor(0.83, 0.78, 0.69, 1); gl.clear(gl.COLOR_BUFFER_BIT); // bare canvas until the paint starts
    // Slow easing rounds off to nothing in 8 bits, so use floats where we can.
    this.float = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
    this.stroke = program(gl, STROKE_VS, STROKE_FS);
    this.light = program(gl, QUAD_VS, LIGHT_FS);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    this.empty = gl.createVertexArray();
  }
  resize(w, h, dpr) {
    const gl = this.gl;
    this.el.width = this.w = w; this.el.height = this.h = h; this.thread = Math.max(2.6, 2.5 * dpr);
    for (const t of this.tex || []) gl.deleteTexture(t);
    for (const f of this.fbos || []) gl.deleteFramebuffer(f);
    const tex = (f) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.tex = [0, 1, 2, 3, 4].map((i) => tex(i > 2 && this.float ? gl.RGBA16F : gl.RGBA8)); // paint, thickness, wet paint snapshot, two for easing
    this.easing = false;
    this.fbos = Array.from({ length: 4 }, () => gl.createFramebuffer());
    const attach = (f, ...ts) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
      gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    };
    attach(this.fbos[0], this.tex[0], this.tex[1]);
    attach(this.fbos[1], this.tex[2]);
    attach(this.fbos[2], this.tex[0]);
    attach(this.fbos[3], this.tex[4]);
    this.clear();
  }
  clear() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos[0]);
    gl.clearBufferfv(gl.COLOR, 0, [0.83, 0.78, 0.69, 1]);
    gl.clearBufferfv(gl.COLOR, 1, [0.02, 0, 0, 1]);
  }
  strokes(data) {
    const gl = this.gl, n = data.length / STRIDE;
    if (!n) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbos[2]);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fbos[1]);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos[0]);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.stroke.p);
    gl.uniform1f(this.stroke.u.aspect, this.w / this.h);
    gl.uniform1f(this.stroke.u.px, this.h);
    gl.uniform2f(this.stroke.u.res, this.w, this.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex[2]); gl.uniform1i(this.stroke.u.under, 0);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STREAM_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, n);
    gl.disable(gl.BLEND);
  }
  // Let new strokes ease onto the screen instead of popping: call with the share (0 to 1) to move toward the wet paint.
  ease(share) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos[3]);
    this.draw(true, this.easing ? share : 1);
    [this.tex[3], this.tex[4]] = [this.tex[4], this.tex[3]];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos[3]);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex[4], 0);
    this.easing = true;
  }
  show() {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    this.draw(false, this.easing ? 0 : 1);
  }
  draw(keep, fade) {
    const gl = this.gl;
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.light.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex[0]); gl.uniform1i(this.light.u.paint, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex[1]); gl.uniform1i(this.light.u.height, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.tex[3]); gl.uniform1i(this.light.u.old, 2);
    gl.uniform1f(this.light.u.fade, fade); gl.uniform1i(this.light.u.keep, keep ? 1 : 0);
    gl.uniform2f(this.light.u.res, this.w, this.h);
    gl.uniform1f(this.light.u.thread, this.thread);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
