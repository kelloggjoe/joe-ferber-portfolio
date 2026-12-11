// WebGL2 drawing: globe, rivers, clouds, wind and impact effects. It only reads frames; it never changes the planet.
import { grid, nearest } from "./grid.js?v=1";

export const G = grid(6), A5 = grid(5);
export const SCALE = 30 / 6.371e6; // heights drawn 30 times too tall
const N = G.n, M = A5.n;

const NOISE = `
uint hs(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; return v.x; }
float hf(ivec3 p){ return float(hs(uvec3(p+32768))>>8u)/16777216.; }
float vn(vec3 p){ ivec3 i=ivec3(floor(p)); vec3 f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(mix(hf(i),hf(i+ivec3(1,0,0)),f.x),mix(hf(i+ivec3(0,1,0)),hf(i+ivec3(1,1,0)),f.x),f.y),mix(mix(hf(i+ivec3(0,0,1)),hf(i+ivec3(1,0,1)),f.x),mix(hf(i+ivec3(0,1,1)),hf(i+ivec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return vn(p)*.5+vn(p*2.03)*.27+vn(p*4.1)*.15+vn(p*8.3)*.08; }`;

const GLOBE_V = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec4 A; layout(location=2) in vec4 B; layout(location=3) in vec4 nrm; layout(location=4) in float ann; layout(location=5) in float val;
uniform mat4 mvp; uniform float scale;
out vec3 vP, vN, vW; out vec4 vA, vB; out float vT, vV;
void main(){ float s=max(A.x,A.y)+B.w*.4; vec3 p=pos*(1.+s*scale); vP=pos; vW=p; vN=nrm.xyz; vA=A; vB=B; vT=ann; vV=val; gl_Position=mvp*vec4(p,1.); }`;
const GLOBE_F = `#version 300 es
precision highp float; precision highp int;
in vec3 vP, vN, vW; in vec4 vA, vB; in float vT, vV; out vec4 o;
uniform vec3 eye, sun; uniform vec4 brush, pin, shock; uniform vec2 range; uniform float over, landOnly, lines, tilt, dust, px; uniform sampler2D ramp; uniform vec3 brushCol;
${NOISE}
float ring(vec3 p, vec4 r, float w){ float a=acos(clamp(dot(p,r.xyz),-1.,1.)); return 1.-smoothstep(0.,w*px,abs(a-r.w)); }
float lat(float y, float d){ return 1.-smoothstep(0.,1.2*px,abs(asin(clamp(y,-1.,1.))-d)); }
void main(){
 vec3 p=normalize(vP), n=normalize(vN), V=normalize(eye-vW);
 float n1=fbm(p*26.), n2=fbm(p*70.+7.);
 float d=vA.x-vA.y + (n1+n2*.6-.8)*420.*smoothstep(1400.,60.,abs(vA.x-vA.y));
 float w=max(fwidth(d),1.), land=smoothstep(-w*.6,w*.6,d);
 float day=smoothstep(-.12,.38,dot(p,sun));
 vec3 c;
 if(over<.5){
  float e=max(vA.x-vA.y,0.), veg=vB.z+(n2-.5)*.22, t=vT+(n1-.5)*5.;
  vec3 sand=mix(vec3(.69,.53,.34),vec3(.80,.68,.47),n2), tundra=mix(vec3(.36,.34,.29),vec3(.47,.44,.36),n2), rock=mix(vec3(.33,.29,.26),vec3(.50,.45,.40),n2);
  vec3 bare=mix(tundra,sand,smoothstep(-2.,15.,t));
  vec3 grass=mix(vec3(.34,.37,.22),vec3(.50,.50,.23),smoothstep(0.,22.,t));
  vec3 wood=mix(mix(vec3(.10,.21,.15),vec3(.15,.31,.11),smoothstep(2.,12.,t)),vec3(.05,.22,.07),smoothstep(17.,25.,t));
  vec3 L=mix(bare,grass,smoothstep(.06,.34,veg)); L=mix(L,wood*(.8+.45*n2),smoothstep(.30,.72,veg));
  float steep=1.-dot(n,p);
  L=mix(L,rock,clamp(smoothstep(.03,.16,steep)*.75+smoothstep(2600.,5200.,e)*.6,0.,.9));
  float sn=max(smoothstep(.1,.75,vA.z/(vA.z+25.)+(n2-.5)*.5),smoothstep(10.,260.,vB.w+(n2-.5)*160.));
  L=mix(L,mix(vec3(.80,.86,.92),vec3(.96,.97,.98),n2),sn);
  float depth=max(-d,0.);
  vec3 S=mix(vec3(.13,.43,.47),vec3(.045,.20,.34),1.-exp(-depth/420.)); S=mix(S,vec3(.018,.075,.165),1.-exp(-depth/3600.));
  float si=smoothstep(-1.5,-5.,vB.x+(n2-.5)*4.); S=mix(S,mix(vec3(.74,.82,.88),vec3(.92,.95,.97),n1),si);
  vec3 bump=normalize(n+(vec3(vn(p*120.),vn(p*120.+31.),vn(p*120.+57.))*.5+vec3(n2,n1,vn(p*210.))*.5-.5)*.4*land);
  vec3 nn=normalize(mix(p,bump,max(land,si*.6)));
  c=mix(S,L,land);
  float dl=max(dot(nn,sun),0.);
  vec3 lit=c*(vec3(.27,.29,.33)+vec3(1.22,1.17,1.08)*dl*mix(.75,1.,day));
  vec3 H=normalize(sun+V); lit+=vec3(1.,.93,.8)*pow(max(dot(p,H),0.),90.)*.5*(1.-land)*(1.-si)*day;
  float glow=vA.w*(.55+.9*n2); lit=mix(lit,mix(vec3(.9,.16,.02),vec3(1.,.78,.32),smoothstep(.5,1.1,glow)),smoothstep(.08,.6,glow));
  float rim=pow(1.-max(dot(p,V),0.),3.2); lit=mix(lit,vec3(.50,.69,.95)*(.12+.95*day),rim*.72);
  lit=mix(lit,vec3(.30,.25,.21)*(.3+.8*day),clamp(dust*.5,0.,.65));
  c=lit;
 } else {
  vec3 up=normalize(eye)*.6+vec3(0.,.8,0.)+cross(vec3(0.,1.,0.),normalize(eye))*-.7;
  float hl=.80+.42*dot(n,normalize(up))*mix(.75,1.,land);
  vec3 k=texture(ramp,vec2(clamp((vV-range.x)/(range.y-range.x),0.,1.),.5)).rgb;
  if(landOnly>.5) k=mix(vec3(.16,.18,.20),k,land);
  c=k*clamp(hl,.45,1.12);
  c=mix(c,vec3(.04),(1.-smoothstep(0.,1.6*w,abs(d)))*.75);
  c*=mix(.72,1.,smoothstep(0.,.5,dot(p,V)));
 }
 if(lines>.5){
  float la=asin(clamp(p.y,-1.,1.)), lo=atan(p.x,p.z), st=.5235988, cl=max(cos(la),.02);
  float g=max(1.-smoothstep(0.,1.*px,abs(la-round(la/st)*st)),(1.-smoothstep(0.,1.*px,abs(lo-round(lo/st)*st)*cl))*step(abs(la),1.4));
  c=mix(c,vec3(1.),g*.2);
  float s=max(max(lat(p.y,tilt),lat(p.y,-tilt)),max(lat(p.y,1.5708-tilt),lat(p.y,tilt-1.5708)));
  c=mix(c,vec3(.97,.73,.28),s*.75);
 }
 if(pin.w>0.){ c=mix(c,vec3(.05),ring(p,pin,4.)*.6); c=mix(c,vec3(.97,.73,.28),ring(p,pin,2.)); }
 if(brush.w>0.){ float a=acos(clamp(dot(p,brush.xyz),-1.,1.)); c=mix(c,brushCol,.10*smoothstep(brush.w,0.,a)); c=mix(c,vec3(0.),ring(p,brush,3.2)*.45); c=mix(c,brushCol,ring(p,brush,1.7)); }
 if(shock.w>0.){ float f=exp(-shock.w*1.6); c+=vec3(1.,.8,.5)*ring(p,shock,14.)*f; }
 o=vec4(c,1.);
}`;
const PLAIN_V = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec4 col; uniform mat4 mvp; out vec4 vC; out vec3 vP; void main(){ vC=col; vP=pos; gl_Position=mvp*vec4(pos,1.); }`;
const RIVER_F = `#version 300 es
precision highp float; in vec4 vC; in vec3 vP; uniform vec3 sun; uniform float flatLit; out vec4 o;
void main(){ float l=mix(.22+.95*smoothstep(-.1,.7,dot(normalize(vP),sun)),1.,flatLit); o=vec4(vC.rgb*l,vC.a); }`;
const LINE_F = `#version 300 es
precision highp float; in vec4 vC; in vec3 vP; out vec4 o; void main(){ o=vC; }`;
const POINT_V = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec4 col; layout(location=2) in float size; uniform mat4 mvp; uniform float dpr; out vec4 vC; void main(){ vC=col; gl_Position=mvp*vec4(pos,1.); gl_PointSize=size*dpr; }`;
const POINT_F = `#version 300 es
precision highp float; in vec4 vC; out vec4 o; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.1,r); o=vec4(vC.rgb,vC.a*a); }`;
const CLOUD_V = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in float rain; uniform mat4 mvp; out vec3 vP; out float vR; void main(){ vP=pos; vR=rain; gl_Position=mvp*vec4(pos*1.021,1.); }`;
const CLOUD_F = `#version 300 es
precision highp float; precision highp int; in vec3 vP; in float vR; uniform vec3 sun, eye; uniform float time, dust; out vec4 o;
${NOISE}
void main(){ vec3 p=normalize(vP); float a=time*.012*(1.-.5*p.y*p.y), cs=cos(a), sn=sin(a); vec3 q=vec3(p.x*cs-p.z*sn,p.y,p.x*sn+p.z*cs);
 vec3 wq=q*3.2+(vec3(vn(q*4.),vn(q*4.+9.),vn(q*4.+19.))-.5)*1.1;
 float f=fbm(wq)+.22*(fbm(q*15.)-.5), r=clamp(vR/1600.,0.,1.), th=mix(.72,.45,sqrt(r));
 float k=smoothstep(th,th+.19,f), l=smoothstep(-.12,.6,dot(p,sun)), edge=smoothstep(.0,.35,dot(p,normalize(eye-p)));
 vec3 c=mix(vec3(.92,.94,.97),vec3(.45,.40,.36),clamp(dust,0.,1.)*.7)*(.14+.95*l); o=vec4(c,k*.82*edge); }`;
const AIR_F = `#version 300 es
precision highp float; in vec4 vC; in vec3 vP; uniform vec3 sun, eye; uniform float dust; out vec4 o;
void main(){ vec3 v=normalize(eye-vP), q=eye-v*dot(eye,v); float b=length(q); float h=clamp((b-1.)/.085,0.,1.); float d=smoothstep(-.35,.55,dot(q/b,sun));
 float a=exp(-h*3.6)*(1.-h)*.85; o=vec4(mix(vec3(.46,.66,.95),vec3(.50,.38,.28),clamp(dust,0.,1.))*(.10+.9*d),a); }`;
const BACK_V = `#version 300 es
out vec2 u; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); u=p; gl_Position=vec4(p,1.,1.); }`;
const BACK_F = `#version 300 es
precision highp float; in vec2 u; out vec4 o; void main(){ float v=u.y*.5+.5; vec3 c=mix(vec3(.205,.215,.225),vec3(.075,.08,.085),smoothstep(0.,1.,v)); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.)-.5)/255.; o=vec4(c,1.); }`;

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const norm = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const place = (lat, lon) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
const rnd = (i, k) => { let h = Math.imul(i + 1, 374761393) ^ Math.imul(k + 1, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5; };

export class View {
  constructor(canvas) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no webgl2");
    Object.assign(this, { canvas, gl, lat: 0.32, lon: 0.6, dist: 4.75, zoom: 1, lift: 0, tilt: 0.41, sun: [0, 0, 1], decl: 0, dayLight: false, sunLon: 0, over: false, landOnly: false, range: [0, 1], lines: false, clouds: true, windOn: false, rivers: true, brush: null, brushCol: [1, 1, 1], pin: null, shock: null, dust: 0, gravity: 9.8, frame: null, time: 0, parts: [], meteors: [] });
    this.prog = {};
    for (const [k, v, f] of [["globe", GLOBE_V, GLOBE_F], ["river", PLAIN_V, RIVER_F], ["line", PLAIN_V, LINE_F], ["point", POINT_V, POINT_F], ["cloud", CLOUD_V, CLOUD_F], ["air", PLAIN_V, AIR_F], ["back", BACK_V, BACK_F]]) this.prog[k] = this.program(v, f);
    const buf = (data, usage = gl.DYNAMIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; };
    this.b = { pos: buf(Float32Array.from(G.pos), gl.STATIC_DRAW), A: buf(N * 16), B: buf(N * 16), C: buf(N * 4), V: buf(N * 4), nrm: buf(N * 4), river: buf(), riverC: buf(), wind: buf(), axis: buf(), pts: buf(), rain: buf(M * 4) };
    const vao = (setup) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); setup(); gl.bindVertexArray(null); return v; };
    const at = (b, loc, n, type = gl.FLOAT, nz = false, stride = 0, off = 0) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, nz, stride, off); };
    const idx = (a) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW); };
    const airB = buf(Float32Array.from(A5.pos, (x) => x * 1.088), gl.STATIC_DRAW), b = this.b;
    this.v = {
      globe: vao(() => { at(b.pos, 0, 3); at(b.A, 1, 4); at(b.B, 2, 4); at(b.nrm, 3, 4, gl.BYTE, true); at(b.C, 4, 1); at(b.V, 5, 1); idx(G.faces); }),
      cloud: vao(() => { at(b.pos, 0, 3); at(b.rain, 1, 1); idx(A5.faces); }),
      air: vao(() => { at(airB, 0, 3); idx(A5.faces); }),
      river: vao(() => { at(b.river, 0, 3); at(b.riverC, 1, 4, gl.UNSIGNED_BYTE, true); }),
      wind: vao(() => { at(b.wind, 0, 3, gl.FLOAT, false, 28, 0); at(b.wind, 1, 4, gl.FLOAT, false, 28, 12); }),
      axis: vao(() => { at(b.axis, 0, 3, gl.FLOAT, false, 28, 0); at(b.axis, 1, 4, gl.FLOAT, false, 28, 12); }),
      pts: vao(() => { at(b.pts, 0, 3, gl.FLOAT, false, 32, 0); at(b.pts, 1, 4, gl.FLOAT, false, 32, 12); at(b.pts, 2, 1, gl.FLOAT, false, 32, 28); }),
      none: gl.createVertexArray(),
    };
    const ax = [[0, 1.03, 0, 0], [0, 1.17, 0, 0.9], [0, -1.03, 0, 0], [0, -1.15, 0, 0.6]].flatMap(([x, y, z, a]) => [x, y, z, 0.97, 0.73, 0.28, a || 0.9]);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.axis); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ax), gl.STATIC_DRAW);
    this.tex = gl.createTexture();
    // Wind tracers.
    this.W = 1300; this.L = 12; this.tr = new Float32Array(this.W * this.L * 3); this.life = new Float32Array(this.W); this.cell = new Int32Array(this.W); this.wbuf = new Float32Array(this.W * (this.L - 1) * 2 * 7);
    for (let i = 0; i < this.W; i++) this.seedTracer(i);
    this.windRange = 14;
  }
  program(v, f) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.linkProgram(p); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  setRamp(colors) {
    const gl = this.gl, a = new Uint8Array(colors.length * 4); colors.forEach((c, i) => a.set([...c, 255], i * 4));
    gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, colors.length, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, a);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  up(b, data) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); }
  setFrame(f) {
    this.frame = f; this.up(this.b.A, f.A); this.up(this.b.B, f.B); this.up(this.b.C, f.C); this.up(this.b.nrm, f.nrm);
    const r = this.rainBuf ||= new Float32Array(M); for (let i = 0; i < M; i++) r[i] = f.B[i * 4 + 1]; this.up(this.b.rain, r);
    if (f.riv) this.buildRivers(f);
  }
  setValues(v) { this.up(this.b.V, v); }
  height(i) { const A = this.frame.A, o = i * 4; return 1 + (Math.max(A[o], A[o + 1]) + this.frame.B[o + 3] * 0.4) * SCALE; }

  // Ribbons along the drainage network, curved through the middle of each cell so the grid doesn't show.
  buildRivers({ riv }) {
    const gl = this.gl, { from, to, next, q } = riv, n = from.length, S = 4, pos = new Float32Array(n * S * 18), col = new Uint8Array(n * S * 24), P = G.pos, j = G.spacing * 0.5;
    const pt = (i, o) => { const r = this.height(i) + 0.0016, x = P[i * 3] + rnd(i, 0) * j, y = P[i * 3 + 1] + rnd(i, 1) * j, z = P[i * 3 + 2] + rnd(i, 2) * j, l = r / Math.hypot(x, y, z); o[0] = x * l; o[1] = y * l; o[2] = z * l; };
    const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], A = [0, 0, 0], C = [0, 0, 0]; let k = 0, w = 0;
    const fed = new Uint8Array(N); for (let s = 0; s < n; s++) fed[to[s]] = 1;
    const emit = (p, alpha) => { pos[k++] = p[0]; pos[k++] = p[1]; pos[k++] = p[2]; col[w++] = 46; col[w++] = 110; col[w++] = 150; col[w++] = alpha; };
    for (let s = 0; s < n; s++) {
      pt(from[s], a); pt(to[s], b); const end = next[s] >= 0; if (end) pt(next[s], c);
      for (let t = 0; t < 3; t++) { A[t] = fed[from[s]] ? (a[t] + b[t]) / 2 : a[t]; C[t] = end ? (b[t] + c[t]) / 2 : b[t]; }
      const wide = Math.min(0.0062, 0.0011 + 0.0000245 * Math.sqrt(q[s])), alpha = Math.min(235, 70 + 1.5 * Math.sqrt(q[s]));
      let px = A[0], py = A[1], pz = A[2], pl = null, pr = null;
      for (let t = 1; t <= S; t++) {
        const u = t / S, v = 1 - u, x = v * v * A[0] + 2 * u * v * b[0] + u * u * C[0], y = v * v * A[1] + 2 * u * v * b[1] + u * u * C[1], z = v * v * A[2] + 2 * u * v * b[2] + u * u * C[2];
        const side = norm(cross([x, y, z], [x - px, y - py, z - pz])).map((e) => e * wide / 2);
        pl ||= [px + side[0], py + side[1], pz + side[2]]; pr ||= [px - side[0], py - side[1], pz - side[2]];
        const nl = [x + side[0], y + side[1], z + side[2]], nr = [x - side[0], y - side[1], z - side[2]];
        for (const p of [pl, pr, nl, nl, pr, nr]) emit(p, alpha);
        pl = nl; pr = nr; px = x; py = y; pz = z;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.b.river); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.b.riverC); gl.bufferData(gl.ARRAY_BUFFER, col, gl.DYNAMIC_DRAW);
    this.riverCount = n * S * 6;
  }

  seedTracer(i) {
    const y = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - y * y), x = r * Math.cos(a), z = r * Math.sin(a), L = this.L;
    for (let k = 0; k < L; k++) { this.tr[(i * L + k) * 3] = x; this.tr[(i * L + k) * 3 + 1] = y; this.tr[(i * L + k) * 3 + 2] = z; }
    this.life[i] = 0.5 + Math.random() * 3; this.cell[i] = nearest(A5, x, y, z, this.cell[i] || 0);
  }
  moveWind(dt) {
    const { tr, L, W, wbuf } = this, wind = this.frame.wind; let o = 0; const add = this.windTick = (this.windTick || 0) + dt, shift = add > 0.045; if (shift) this.windTick = 0;
    for (let i = 0; i < W; i++) {
      this.life[i] -= dt; if (this.life[i] < 0) this.seedTracer(i);
      const h = i * L * 3; if (shift) tr.copyWithin(h + 3, h, h + (L - 1) * 3);
      let x = tr[h], y = tr[h + 1], z = tr[h + 2]; const c = this.cell[i] = nearest(A5, x, y, z, this.cell[i]) , k = dt * 0.016;
      const u = wind[c * 3], v = wind[c * 3 + 1], w = wind[c * 3 + 2], sp = Math.min(1, Math.hypot(u, v, w) / 10);
      x += u * k; y += v * k; z += w * k; const l = 1 / Math.hypot(x, y, z); tr[h] = x * l; tr[h + 1] = y * l; tr[h + 2] = z * l;
      const fade = Math.min(1, this.life[i] * 2) * (0.25 + 0.75 * sp);
      for (let s = 0; s < L - 1; s++) for (let e = 0; e < 2; e++) {
        const p = h + (s + e) * 3; wbuf[o++] = tr[p] * 1.028; wbuf[o++] = tr[p + 1] * 1.028; wbuf[o++] = tr[p + 2] * 1.028; wbuf[o++] = 1; wbuf[o++] = 1; wbuf[o++] = 1; wbuf[o++] = fade * (1 - (s + e) / (L - 1)) * 0.75;
      }
    }
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.b.wind); gl.bufferData(gl.ARRAY_BUFFER, wbuf, gl.DYNAMIC_DRAW);
  }

  // ---- effects ----
  dropMeteor(cell, km, done) {
    const p = [...G.pos.slice(cell * 3, cell * 3 + 3)], side = norm(cross(p, [0.3, 1, 0.2]));
    this.meteors.push({ p, from: p.map((x, i) => x * 2.3 + side[i] * 1.1), t: 0, km, done, cell });
  }
  burst(cell, n, speed, hot) {
    const p = [...G.pos.slice(cell * 3, cell * 3 + 3)], r = this.height(cell);
    for (let i = 0; i < n && this.parts.length < 1600; i++) {
      const t = norm(cross(p, norm([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]))), s = speed * (0.35 + Math.random() * 0.75), up = 0.55 + Math.random() * 0.55;
      this.parts.push({ x: p.map((v) => v * r), v: p.map((v, k) => v * s * up + t[k] * s * (hot ? 0.8 : 0.22)), life: hot ? 1 + Math.random() * 1.8 : 1.6, age: 0, hot });
    }
  }
  stepEffects(dt) {
    for (const m of this.meteors) { m.t += dt / 0.75; if (m.t >= 1) { this.burst(m.cell, 120 + m.km * 4, 0.45 + m.km / 260, true); this.shock = { p: m.p, r: 0.02 }; m.done(); } }
    this.meteors = this.meteors.filter((m) => m.t < 1);
    if (this.shock) { this.shock.r += dt * 0.75; if (this.shock.r > 2.6) this.shock = null; }
    const g = 0.55 * this.gravity / 9.8;
    for (const p of this.parts) { p.age += dt; const r = Math.hypot(...p.x), k = -g * dt / r / r / r; for (let i = 0; i < 3; i++) { p.v[i] += p.x[i] * k; p.x[i] += p.v[i] * dt; } if (r < 1) p.age = 99; }
    this.parts = this.parts.filter((p) => p.age < p.life);
  }

  // ---- camera ----
  matrices() {
    const { canvas, lat, lon, dist } = this, asp = canvas.width / canvas.height, f = 1 / Math.tan(0.262), fit = Math.min(1, asp * 1.02) * 1.02 * (1 - this.lift * 0.75);
    const d = dist / this.zoom, dir = place(lat, lon), eye = dir.map((x) => x * d), near = Math.max(0.1, d - 2.6), far = d + 2.6;
    let right = norm(cross([0, 1, 0], dir)), up = cross(dir, right);
    const c = Math.cos(-this.tilt), s = Math.sin(-this.tilt), R = right.map((x, i) => x * c + up[i] * s), U = up.map((x, i) => x * c - right[i] * s);
    Object.assign(this, { eye, right: R, upv: U, fwd: dir, fx: f * fit / asp, fy: f * fit });
    const view = new Float32Array([R[0], U[0], dir[0], 0, R[1], U[1], dir[1], 0, R[2], U[2], dir[2], 0, -dot(R, eye), -dot(U, eye), -dot(dir, eye), 1]);
    const proj = new Float32Array([this.fx, 0, 0, 0, 0, this.fy, 0, 0, 0, -this.lift, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
    this.mvp = mul(proj, view);
    const rad = this.fy * canvas.height / 2 / Math.sqrt(d * d - 1); this.radiusPx = rad;
    this.px = (canvas.dpr || 1) / rad; // one CSS pixel as an angle near the middle of the globe
  }
  turn(dx, dy) { // a drag in CSS pixels, turned to follow the leaning axis
    const k = (this.canvas.dpr || 1) / this.radiusPx, c = Math.cos(this.tilt), s = Math.sin(this.tilt), x = dx * c - dy * s, y = dx * s + dy * c;
    this.lon -= x * k / Math.max(0.35, Math.cos(this.lat)); this.lat = Math.max(-1.45, Math.min(1.45, this.lat + y * k));
  }
  zoomBy(f) { this.zoom = Math.max(0.6, Math.min(3.2, this.zoom * f)); }
  project(p) { const m = this.mvp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * 0.5 + 0.5), (0.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * 0.5)]; }
  // Unit direction on the globe under a point in the canvas (0..1), or null.
  pick(u, v) {
    if (!this.eye) return null;
    const x = (u * 2 - 1) / this.fx, y = (1 - v * 2 - this.lift) / this.fy, d = norm(this.right.map((r, i) => r * x + this.upv[i] * y - this.fwd[i])), b = dot(this.eye, d), c = dot(this.eye, this.eye) - 1.012, q = b * b - c;
    if (q < 0) return null;
    const t = -b - Math.sqrt(q); return norm(this.eye.map((e, i) => e + d[i] * t));
  }
  pickCell(u, v) { const p = this.pick(u, v); return p ? (this.lastCell = nearest(G, ...p, this.lastCell || 0)) : -1; }

  draw(dt) {
    const gl = this.gl, f = this.frame; if (!f || gl.isContextLost()) return;
    this.time += dt; this.stepEffects(dt); this.matrices();
    this.sun = this.dayLight ? place(this.decl, (this.sunLon -= dt * 0.25)) : place(this.decl * 0.75 + this.lat * 0.25, this.lon - 0.6);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT);
    const use = (k, set = {}) => { const { p, u } = this.prog[k]; gl.useProgram(p); for (const [n, v] of Object.entries({ mvp: this.mvp, sun: this.sun, eye: this.eye, ...set })) { if (!u[n]) continue; if (typeof v === "number") gl.uniform1f(u[n], v); else if (v.length === 16) gl.uniformMatrix4fv(u[n], false, v); else gl[`uniform${v.length}fv`](u[n], v); } };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.v.none); use("back"); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const over = this.over, ci = A5.faces.length;
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.CULL_FACE);
    if (!over) { gl.cullFace(gl.FRONT); gl.bindVertexArray(this.v.air); use("air", { dust: this.dust }); gl.drawElements(gl.TRIANGLES, ci, gl.UNSIGNED_INT, 0); }
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.cullFace(gl.BACK);
    gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.bindVertexArray(this.v.globe);
    const b = this.brush, pin = this.pin, sh = this.shock;
    use("globe", { scale: SCALE, over: over ? 1 : 0, range: this.range, landOnly: this.landOnly ? 1 : 0, lines: this.lines ? 1 : 0, tilt: this.tiltTrue ?? 0, dust: this.dust, px: this.px, brush: b ? [...b.p, b.r] : [0, 0, 1, 0], brushCol: this.brushCol, pin: pin ? [...pin, 4.5 * this.px] : [0, 0, 1, 0], shock: sh ? [...sh.p, sh.r] : [0, 0, 1, 0] });
    gl.drawElements(gl.TRIANGLES, G.faces.length, gl.UNSIGNED_INT, 0);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    if (this.rivers && this.riverCount) { gl.bindVertexArray(this.v.river); use("river", { flatLit: over ? 1 : 0 }); gl.drawArrays(gl.TRIANGLES, 0, this.riverCount); }
    gl.bindVertexArray(this.v.axis); use("line"); gl.drawArrays(gl.LINES, 0, 4);
    if (this.clouds && !over) { gl.enable(gl.CULL_FACE); gl.bindVertexArray(this.v.cloud); use("cloud", { time: this.time, dust: this.dust }); gl.drawElements(gl.TRIANGLES, ci, gl.UNSIGNED_INT, 0); gl.disable(gl.CULL_FACE); }
    if (this.windOn) { this.moveWind(dt); gl.bindVertexArray(this.v.wind); use("line"); gl.drawArrays(gl.LINES, 0, this.W * (this.L - 1) * 2); }
    if (this.parts.length || this.meteors.length) {
      const o = [];
      for (const p of this.parts) { const k = 1 - p.age / p.life; p.hot ? o.push(...p.x, 1, 0.35 + 0.5 * k, 0.1 + 0.4 * k * k, k, 4 + 5 * k) : o.push(...p.x, 0.45, 0.4, 0.37, k * 0.5, 16 - 8 * k); }
      for (const m of this.meteors) for (let s = 0; s < 26; s++) { const t = m.t * m.t - s * 0.016; if (t < 0) continue; o.push(...m.p.map((x, i) => m.from[i] + (x - m.from[i]) * t), 1, 0.9 - s * 0.022, 0.65 - s * 0.024, 1 - s / 26, (10 + m.km / 6) * (1 - s / 32)); }
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.bindBuffer(gl.ARRAY_BUFFER, this.b.pts); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(o), gl.DYNAMIC_DRAW);
      gl.bindVertexArray(this.v.pts); use("point", { dpr: this.canvas.dpr || 1 }); gl.drawArrays(gl.POINTS, 0, o.length / 8);
    }
    gl.depthMask(true); gl.bindVertexArray(null);
  }
}
