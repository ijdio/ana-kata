// WebGL2 renderer for the "Plate" look. Immediate mode: call begin(), then camera/line/mesh/dot/ground
// any number of times (camera() may be called again for split layouts), then end().
//
// Passes, all at device resolution:
//   1. scene FBO (colour + aux, shared depth): paper, ruled ground, hatched solids (aux gets normal and depth),
//      washes (multiply, depth-tested, no depth write).
//   2. composite into ink FBO: scene colour plus an ink outline found from the aux buffer.
//   3. lines and dots into the ink FBO: instanced screen-space quads, analytic round caps and AA.
//   4. final to the canvas: night remap, paper grain and vignette, bloom (only when night > 0).
// Everything is drawn in "paper space"; the night plate is a single colour remap at the end.
import type { V3 } from './math4';

export type RGBA = [number, number, number, number];
export interface LineStyle {
  color: RGBA;
  width: number;        // CSS px at the camera target distance; thins/thickens with depth
  dash?: number;        // dash length in CSS px (gap is 0.7×); round-ended dashes
  glow?: number;        // 0..1 soft halo (meant for the night plate)
  occlude?: boolean;    // hidden by hatched solids (default false: lines draw over everything)
  flat?: boolean;       // no weight/tone falloff with distance (gizmos, diagrams)
}
export interface CameraOpts {
  yaw: number; pitch: number; dist: number;
  target?: V3; fov?: number;                    // fov in degrees (default 30)
  viewport?: [number, number, number, number]; // x, y, w, h as fractions of the screen, origin top-left
  inset?: boolean;   // opaque: the view blanks its rectangle (paper) and covers views drawn before it
}
export interface MeshOpts { color: RGBA; hatch?: boolean; wash?: boolean }

const hex = (h: string, a = 1): RGBA => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a];
};
export const palette = {
  paper: hex('#F1E9D8'), paperDeep: hex('#E3D8C0'), ink: hex('#1C1A17'), inkSoft: hex('#5B5448'),
  ana: hex('#D55E00'), kata: hex('#0072B2'), gold: hex('#C99A2E'), wash: hex('#8A7D63', 0.25),
  night: hex('#14161C'),
};
export const withAlpha = (c: RGBA, a: number): RGBA => [c[0], c[1], c[2], a];
export const mix = (a: RGBA, b: RGBA, t: number): RGBA =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];

/** Ink for w ≈ 0, shading to ana (vermilion) for w > 0 and kata (blue) for w < 0. w is in object units; ±0.6 is full colour. */
export function wColor(w: number): RGBA {
  const t = Math.min(1, Math.abs(w) / 0.6);
  const e = t * t * (3 - 2 * t);
  return mix(palette.ink, w >= 0 ? palette.ana : palette.kata, Math.min(1, e * 1.15));
}

// ---------------------------------------------------------------------------------------------- shaders
const GLSL_COMMON = `#version 300 es
precision highp float;
`;
const LINE_VS = GLSL_COMMON + `
layout(location=0) in vec3 aA; layout(location=1) in vec3 aB;
layout(location=2) in vec4 aCA; layout(location=3) in vec4 aCB; layout(location=4) in vec4 aP;
uniform mat4 uVP, uV; uniform vec2 uRes; uniform float uRef, uDpr;
out vec2 vPos;
flat out vec2 vA, vB; flat out float vRA, vRB, vFA, vFB, vDash, vGlow, vSeed, vFlat;
flat out vec4 vCA, vCB;
void main(){
  vec4 ca = uVP*vec4(aA,1.), cb = uVP*vec4(aB,1.);
  float near = 1e-3;
  if (ca.w < near && cb.w < near) { gl_Position = vec4(2.,2.,2.,1.); return; }
  if (ca.w < near) ca = mix(ca, cb, (near-ca.w)/(cb.w-ca.w));
  if (cb.w < near) cb = mix(cb, ca, (near-cb.w)/(ca.w-cb.w));
  vec2 pa = (ca.xy/ca.w*.5+.5)*uRes, pb = (cb.xy/cb.w*.5+.5)*uRes;
  bool flatW = aP.w > .5;
  float za = -(uV*vec4(aA,1.)).z, zb = -(uV*vec4(aB,1.)).z;
  float sa = flatW ? 1. : clamp(pow(uRef/max(za,1e-3), .9), .45, 1.7);
  float sb = flatW ? 1. : clamp(pow(uRef/max(zb,1e-3), .9), .45, 1.7);
  vRA = .5*aP.x*uDpr*sa; vRB = .5*aP.x*uDpr*sb;
  vFA = flatW ? 0. : smoothstep(uRef*.9, uRef*1.9, za)*.5;
  vFB = flatW ? 0. : smoothstep(uRef*.9, uRef*1.9, zb)*.5;
  vDash = aP.y*uDpr; vGlow = aP.z; vFlat = aP.w; vSeed = fract(float(gl_InstanceID)*.6180339);
  vA = pa; vB = pb; vCA = aCA; vCB = aCB;
  vec2 d = pb-pa; float L = length(d);
  vec2 dir = L > 1e-4 ? d/L : vec2(1.,0.); vec2 nrm = vec2(-dir.y, dir.x);
  float R = max(vRA, vRB)*1.2 + 1.5*uDpr + (aP.z > 0. ? 9.*uDpr*aP.z : 0.);
  int i = gl_VertexID;
  vec2 base = (i < 2) ? pa - dir*R : pb + dir*R;
  vec2 p = base + nrm*R*((i == 0 || i == 2) ? -1. : 1.);
  vPos = p;
  float z = (i < 2) ? ca.z/ca.w : cb.z/cb.w;
  gl_Position = vec4(p/uRes*2.-1., z, 1.);
}`;
const LINE_FS = GLSL_COMMON + `
in vec2 vPos;
flat in vec2 vA, vB; flat in float vRA, vRB, vFA, vFB, vDash, vGlow, vSeed, vFlat;
flat in vec4 vCA, vCB;
uniform vec3 uPaper; uniform float uDpr;
out vec4 o;
void main(){
  vec2 ab = vB - vA; float L = length(ab);
  float s = L > 1e-4 ? dot(vPos - vA, ab)/L : 0.;          // px along the segment
  float t = L > 1e-4 ? clamp(s/L, 0., 1.) : 0.;
  vec2 c = vA + ab*t;
  float d = length(vPos - c);
  float r = mix(vRA, vRB, t);
  float sc = s/uDpr;
  if (vFlat < .5) r *= 1. + .10*sin(sc*.043 + vSeed*6.283) + .05*sin(sc*.161 + vSeed*19.);  // hand-pulled
  if (vDash > 0.) {
    float period = vDash*1.7;
    float ph = mod(s, period);
    float lo = min(r, vDash*.5), hi = max(vDash - r, vDash*.5);
    float da = max(0., max(lo - ph, ph - hi));
    da = min(da, max(0., lo - (ph - period)));
    float dp = L > 1e-4 ? abs(dot(vPos - vA, vec2(-ab.y, ab.x)/L)) : d;
    d = max(d, sqrt(dp*dp + da*da));
  }
  float cov = r >= .5 ? clamp(r - d + .5, 0., 1.) : clamp(1. - d, 0., 1.)*r*2.;
  float ink = .9 + .1*sin(sc*.021 + vSeed*40.);
  vec4 col = mix(vCA, vCB, t);
  float a = col.a*cov*(vFlat > .5 ? 1. : ink);
  if (vGlow > 0.) a = max(a, col.a*vGlow*.38*exp(-max(d-r,0.)*max(d-r,0.)/(30.*uDpr*uDpr)));
  if (a < .003) discard;
  vec3 rgb = mix(col.rgb, uPaper, mix(vFA, vFB, t));
  o = vec4(rgb*a, a);
}`;
const MESH_VS = GLSL_COMMON + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC;
uniform mat4 uVP, uV;
out vec3 vN; out float vZ; out vec4 vC;
void main(){ vN = mat3(uV)*aN; vZ = -(uV*vec4(aPos,1.)).z; vC = aC; gl_Position = uVP*vec4(aPos,1.); }`;
const HATCH_FS = GLSL_COMMON + `
in vec3 vN; in float vZ; in vec4 vC;
uniform vec3 uPaper; uniform float uDpr, uFar;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
float hatch(vec2 p, float ang, float sp, float w){
  float u = dot(p, vec2(cos(ang), sin(ang)))/sp;
  u += .06*sin(dot(p, vec2(-sin(ang), cos(ang)))*.035);        // slight tremble of the burin
  float d = abs(fract(u) - .5)*sp;
  float aa = max(fwidth(u)*sp, .5);
  return w <= 0. ? 0. : 1. - smoothstep(w*.5 - aa*.5, w*.5 + aa*.5, d);
}
void main(){
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 Ld = normalize(vec3(-.5, .75, .45));
  float lam = clamp(dot(n, Ld)*.6 + .45, 0., 1.);            // wrapped light: no face goes fully black
  float tone = clamp((1. - lam)*.9, 0., 1.);
  vec2 p = gl_FragCoord.xy/uDpr;
  float h = hatch(p, .785, 5., tone > .06 ? .55 + 2.1*tone : 0.);
  h = max(h, hatch(p, -.785, 5., tone > .45 ? (tone - .45)*3.4 : 0.));
  h = max(h, hatch(p, 0., 4., tone > .78 ? (tone - .78)*5. : 0.));
  vec3 fill = mix(uPaper, vC.rgb, .06);
  o0 = vec4(mix(fill, vC.rgb, h*.92), 1.);
  o1 = vec4(n*.5 + .5, clamp(vZ/uFar, .004, 1.));
}`;
const WASH_FS = GLSL_COMMON + `
in vec3 vN; in float vZ; in vec4 vC;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){ o0 = vec4(mix(vec3(1.), vC.rgb, vC.a), 1.); o1 = vec4(1.); }  // multiply blend: aux × 1 stays`;
const GROUND_VS = GLSL_COMMON + `
uniform mat4 uVP; uniform float uY, uSize; out vec2 vW;
void main(){
  vec2 c = vec2((gl_VertexID & 1) == 0 ? -1. : 1., (gl_VertexID & 2) == 0 ? -1. : 1.)*uSize;
  vW = c; gl_Position = uVP*vec4(c.x, uY, c.y, 1.);
}`;
const GROUND_FS = GLSL_COMMON + `
in vec2 vW; uniform float uSize; uniform vec3 uInk;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
float rule(float x, float step, float w){ float u = x/step; float d = abs(fract(u+.5)-.5)/fwidth(u); return 1. - clamp(d - w + .5, 0., 1.); }
void main(){
  float minor = max(rule(vW.x, .25, .45), rule(vW.y, .25, .45))*.5;
  float major = max(rule(vW.x, 1., .7), rule(vW.y, 1., .7));
  float r = length(vW)/uSize;
  float a = max(minor, major)*.13*(1. - smoothstep(.3, 1., r));
  o0 = vec4(uInk*a, a); o1 = vec4(0.);   // premultiplied blend: aux stays
}`;
const FS_VS = GLSL_COMMON + `
out vec2 vUv;
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;
const COMPOSITE_FS = GLSL_COMMON + `
in vec2 vUv; uniform sampler2D uCol, uAux; uniform vec2 uTexel; uniform float uDpr; uniform vec3 uInk;
out vec4 o;
float edge(vec4 a, vec4 b){
  if (a.a == 0. && b.a == 0.) return 0.;
  if (a.a == 0. || b.a == 0.) return 1.;
  float nd = smoothstep(.22, .42, length(a.rgb - b.rgb));
  float dd = smoothstep(.06, .14, abs(a.a - b.a)/max(a.a, b.a));
  return max(nd, dd);
}
void main(){
  vec4 c = texture(uCol, vUv); vec4 n0 = texture(uAux, vUv);
  float e = 0.; float r = 1.1*uDpr;
  for (int i = 0; i < 8; i++) {
    float ang = float(i)*.785398;
    vec2 off = vec2(cos(ang), sin(ang))*uTexel*r;
    e += edge(n0, texture(uAux, vUv + off));
    e += .5*edge(n0, texture(uAux, vUv + off*.5));
  }
  e = clamp(e/5., 0., 1.);
  o = vec4(mix(c.rgb, uInk, e*.92), 1.);
}`;
const NIGHTMAP = `
vec3 nightMap(vec3 c, float t){
  if (t <= 0.) return c;
  vec3 W = vec3(.2126,.7152,.0722);
  float LP = dot(uPaperC, W), LI = dot(uInkC, W);
  float L = dot(c, W);
  float k = clamp((LP - L)/(LP - LI), 0., 1.15);
  vec3 rel = (c - L) - mix(uPaperC - LP, uInkC - LI, clamp(k, 0., 1.));   // chroma beyond the paper's/ink's own
  vec3 n = mix(uNightC, uPaperC, k) + rel*1.05;
  return mix(c, clamp(n, 0., 1.), t);
}`;
const BRIGHT_FS = GLSL_COMMON + `
in vec2 vUv; uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uNight; uniform vec3 uPaperC, uInkC, uNightC;
out vec4 o;` + NIGHTMAP + `
void main(){
  vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) { vec2 off = vec2(i & 1, i >> 1)*2. - 1.; c += nightMap(texture(uSrc, vUv + off*uTexel).rgb, uNight); }
  c *= .25;
  o = vec4(max(c - .28, 0.)*1.35, 1.);
}`;
const BLUR_FS = GLSL_COMMON + `
in vec2 vUv; uniform sampler2D uSrc; uniform vec2 uDir; out vec4 o;
void main(){
  float w[5] = float[](.227, .195, .122, .054, .016);
  vec3 c = texture(uSrc, vUv).rgb*w[0];
  for (int i = 1; i < 5; i++) { c += texture(uSrc, vUv + uDir*float(i)).rgb*w[i]; c += texture(uSrc, vUv - uDir*float(i)).rgb*w[i]; }
  o = vec4(c, 1.);
}`;
const FINAL_FS = GLSL_COMMON + `
in vec2 vUv; uniform sampler2D uSrc, uBloom; uniform float uNight, uSeed, uAspect, uDpr; uniform vec3 uPaperC, uInkC, uNightC, uDeep;
out vec4 o;` + NIGHTMAP + `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec3 c = nightMap(texture(uSrc, vUv).rgb, uNight);
  if (uNight > 0.) c += texture(uBloom, vUv).rgb*uNight*.85;
  vec2 px = gl_FragCoord.xy/uDpr;
  float fib = vnoise(px*vec2(.9, .22))*.6 + vnoise(px*.05)*.4;      // laid paper: fibres and cloud
  float grain = hash(floor(gl_FragCoord.xy) + uSeed) - .5;
  c *= 1. + (fib - .5)*.045 + grain*.022;
  vec2 q = (vUv - .5)*vec2(uAspect, 1.);
  float v = smoothstep(.35, 1.05, length(q)*1.15);
  vec3 deep = mix(uDeep/uPaperC, vec3(.72), uNight);
  c *= mix(vec3(1.), deep, v*.95);
  o = vec4(c, 1.);
}`;

// ---------------------------------------------------------------------------------------------- helpers
class FBuf {
  a = new Float32Array(4096); n = 0;
  reserve(k: number): Float32Array {
    if (this.n + k > this.a.length) {
      let m = this.a.length * 2;
      while (m < this.n + k) m *= 2;
      const b = new Float32Array(m); b.set(this.a.subarray(0, this.n)); this.a = b;
    }
    return this.a;
  }
}
const LINE_STRIDE = 18, MESH_STRIDE = 10;

interface View {
  vp: [number, number, number, number]; // device px, GL origin bottom-left
  css: [number, number, number, number]; // CSS px, origin top-left
  vpm: Float32Array; view: Float32Array; dist: number;
  lines: FBuf; occ: FBuf; hatch: FBuf; wash: FBuf; ground: { y: number; size: number } | null; inset: boolean;
}

function perspective(fovy: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
function lookAt(e: V3, t: V3): Float32Array {
  let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = zz, xy = 0, xz = -zx; // up × z with up = (0,1,0)
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1,
  ]);
}
function mul4(a: Float32Array, b: Float32Array): Float32Array {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r]! * b[c * 4 + k]!; o[c * 4 + r] = s;
  }
  return o;
}

// ---------------------------------------------------------------------------------------------- renderer
export class Renderer {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  dpr = 1; width = 0; height = 0;     // device px
  /** Seconds of animated time (grain); frozen when still. */
  time = 0;
  still = false;
  private nightT = 0;
  private views: View[] = [];
  private pool: View[] = [];
  private cur: View | null = null;
  private lastCam: CameraOpts = { yaw: 0, pitch: 0.3, dist: 4 };
  private progs: Record<string, { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }> = {};
  private lineVao: WebGLVertexArrayObject; private lineBuf: WebGLBuffer;
  private meshVao: WebGLVertexArrayObject; private meshBuf: WebGLBuffer;
  private emptyVao: WebGLVertexArrayObject;
  private tex: Record<string, WebGLTexture> = {};
  private fbo: Record<string, WebGLFramebuffer> = {};
  private depth: WebGLRenderbuffer | null = null;
  private qw = 0; private qh = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;
    this.prog('line', LINE_VS, LINE_FS);
    this.prog('hatch', MESH_VS, HATCH_FS);
    this.prog('wash', MESH_VS, WASH_FS);
    this.prog('ground', GROUND_VS, GROUND_FS);
    this.prog('composite', FS_VS, COMPOSITE_FS);
    this.prog('bright', FS_VS, BRIGHT_FS);
    this.prog('blur', FS_VS, BLUR_FS);
    this.prog('final', FS_VS, FINAL_FS);

    this.lineVao = gl.createVertexArray()!; this.lineBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    const ls = LINE_STRIDE * 4;
    ([[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 4, 10], [4, 4, 14]] as const).forEach(([loc, n, off]) => {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, ls, off * 4); gl.vertexAttribDivisor(loc, 1);
    });
    this.meshVao = gl.createVertexArray()!; this.meshBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.meshVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.meshBuf);
    const ms = MESH_STRIDE * 4;
    ([[0, 3, 0], [1, 3, 3], [2, 4, 6]] as const).forEach(([loc, n, off]) => {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, ms, off * 4);
    });
    this.emptyVao = gl.createVertexArray()!;
    gl.bindVertexArray(null);
  }

  private prog(name: string, vs: string, fs: string): void {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name}: ${gl.getProgramInfoLog(p)}`);
    const u: Record<string, WebGLUniformLocation | null> = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i)!; u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name); }
    this.progs[name] = { p, u };
  }

  private use(name: string) { const pr = this.progs[name]!; this.gl.useProgram(pr.p); return pr.u; }

  private resize(): void {
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr)), h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (w === this.width && h === this.height && dpr === this.dpr) return;
    this.dpr = dpr; this.width = w; this.height = h;
    this.canvas.width = w; this.canvas.height = h;
    for (const t of Object.values(this.tex)) gl.deleteTexture(t);
    for (const f of Object.values(this.fbo)) gl.deleteFramebuffer(f);
    if (this.depth) gl.deleteRenderbuffer(this.depth);
    const mk = (name: string, tw: number, th: number) => {
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, tw, th);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.tex[name] = t;
    };
    mk('col', w, h); mk('aux', w, h); mk('ink', w, h);
    this.qw = Math.max(1, w >> 2); this.qh = Math.max(1, h >> 2);
    mk('q1', this.qw, this.qh); mk('q2', this.qw, this.qh);
    this.depth = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    const fb = (name: string, cols: string[], depth: boolean) => {
      const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      cols.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, this.tex[c]!, 0));
      if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
      gl.drawBuffers(cols.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      this.fbo[name] = f;
    };
    fb('scene', ['col', 'aux'], true); fb('ink', ['ink'], true); fb('q1', ['q1'], false); fb('q2', ['q2'], false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Start a frame: clear the draw lists, track resizes, advance grain. */
  begin(dt: number): void {
    this.resize();
    if (!this.still) this.time += dt;
    for (const v of this.views) this.pool.push(v);
    this.views = []; this.cur = null;
  }

  /** Set the camera for subsequent draws. A new viewport (or any call) starts a new view. */
  camera(o: CameraOpts): void {
    this.lastCam = o;
    const vpf = o.viewport ?? [0, 0, 1, 1];
    const cssW = this.canvas.clientWidth, cssH = this.canvas.clientHeight;
    const css: [number, number, number, number] = [vpf[0] * cssW, vpf[1] * cssH, vpf[2] * cssW, vpf[3] * cssH];
    const d = this.dpr;
    const vp: [number, number, number, number] = [Math.round(css[0] * d), Math.round(this.height - (css[1] + css[3]) * d), Math.round(css[2] * d), Math.round(css[3] * d)];
    const t = o.target ?? [0, 0, 0];
    const p = Math.max(-1.5, Math.min(1.5, o.pitch));
    const eye: V3 = [t[0] + o.dist * Math.cos(p) * Math.sin(o.yaw), t[1] + o.dist * Math.sin(p), t[2] + o.dist * Math.cos(p) * Math.cos(o.yaw)];
    const view = lookAt(eye, t);
    const proj = perspective(((o.fov ?? 30) * Math.PI) / 180, Math.max(1e-3, css[2] / Math.max(1, css[3])), o.dist * 0.05, o.dist * 12);
    const v = this.pool.pop() ?? { vp, css, vpm: view, view, dist: 0, lines: new FBuf(), occ: new FBuf(), hatch: new FBuf(), wash: new FBuf(), ground: null, inset: false };
    v.vp = vp; v.css = css; v.view = view; v.vpm = mul4(proj, view); v.dist = o.dist;
    v.lines.n = 0; v.occ.n = 0; v.hatch.n = 0; v.wash.n = 0; v.ground = null; v.inset = !!o.inset;
    this.views.push(v); this.cur = v;
  }

  /** The options of the last camera() call (to restore after drawing an inset). */
  get cameraOpts(): CameraOpts { return this.lastCam; }

  private view(): View { if (!this.cur) this.camera(this.lastCam); return this.cur!; }

  private seg(buf: FBuf, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ca: RGBA, cb: RGBA, w: number, dash: number, glow: number, flat: number): void {
    const a = buf.reserve(LINE_STRIDE); let i = buf.n;
    a[i++] = ax; a[i++] = ay; a[i++] = az; a[i++] = bx; a[i++] = by; a[i++] = bz;
    a[i++] = ca[0]; a[i++] = ca[1]; a[i++] = ca[2]; a[i++] = ca[3];
    a[i++] = cb[0]; a[i++] = cb[1]; a[i++] = cb[2]; a[i++] = cb[3];
    a[i++] = w; a[i++] = dash; a[i++] = glow; a[i++] = flat;
    buf.n = i;
  }

  line(a: V3, b: V3, s: LineStyle): void {
    const v = this.view();
    this.seg(s.occlude ? v.occ : v.lines, a[0], a[1], a[2], b[0], b[1], b[2], s.color, s.color, s.width, s.dash ?? 0, s.glow ?? 0, s.flat ? 1 : 0);
  }

  /** Many segments: xyz pairs (6 numbers per segment). perVertexColor: 4 numbers per vertex (8 per segment). */
  lines(xyz: Float32Array | number[], s: LineStyle, perVertexColor?: Float32Array): void {
    const v = this.view(); const buf = s.occlude ? v.occ : v.lines;
    const n = Math.floor(xyz.length / 6);
    const ca: RGBA = [0, 0, 0, 0], cb: RGBA = [0, 0, 0, 0];
    for (let k = 0; k < n; k++) {
      const o = k * 6;
      let A = s.color, B = s.color;
      if (perVertexColor) {
        const c = k * 8;
        for (let j = 0; j < 4; j++) { ca[j] = perVertexColor[c + j]!; cb[j] = perVertexColor[c + 4 + j]!; }
        A = ca; B = cb;
      }
      this.seg(buf, xyz[o]!, xyz[o + 1]!, xyz[o + 2]!, xyz[o + 3]!, xyz[o + 4]!, xyz[o + 5]!, A, B, s.width, s.dash ?? 0, s.glow ?? 0, s.flat ? 1 : 0);
    }
  }

  dot(p: V3, radiusPx: number, color: RGBA): void {
    this.seg(this.view().lines, p[0], p[1], p[2], p[0], p[1], p[2], color, color, radiusPx * 2, 0, 0, 1);
  }

  /** Triangles (xyz × 3 per triangle). normals may be null: flat normals are computed. */
  mesh(positions: Float32Array | number[], normals: Float32Array | number[] | null, o: MeshOpts): void {
    const v = this.view(); const buf = o.wash ? v.wash : v.hatch;
    const nv = Math.floor(positions.length / 3);
    const a = buf.reserve(nv * MESH_STRIDE); let i = buf.n;
    for (let k = 0; k < nv; k++) {
      const p = k * 3;
      let nx: number, ny: number, nz: number;
      if (normals) { nx = normals[p]!; ny = normals[p + 1]!; nz = normals[p + 2]!; }
      else {
        const t = p - (p % 9);
        const ux = positions[t + 3]! - positions[t]!, uy = positions[t + 4]! - positions[t + 1]!, uz = positions[t + 5]! - positions[t + 2]!;
        const wx = positions[t + 6]! - positions[t]!, wy = positions[t + 7]! - positions[t + 1]!, wz = positions[t + 8]! - positions[t + 2]!;
        nx = uy * wz - uz * wy; ny = uz * wx - ux * wz; nz = ux * wy - uy * wx;
        const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      }
      a[i++] = positions[p]!; a[i++] = positions[p + 1]!; a[i++] = positions[p + 2]!;
      a[i++] = nx; a[i++] = ny; a[i++] = nz;
      a[i++] = o.color[0]; a[i++] = o.color[1]; a[i++] = o.color[2]; a[i++] = o.color[3];
    }
    buf.n = i;
  }

  /** A faint ruled plane at height y, fading out at radius `size`. */
  ground(y: number, size: number): void { this.view().ground = { y, size }; }

  night(t: number): void { this.nightT = Math.max(0, Math.min(1, t)); }
  get nightAmount(): number { return this.nightT; }

  /** Project a world point with the current camera to CSS px (top-left origin); null if behind or far off screen. */
  toScreen(p: V3): [number, number] | null {
    const v = this.view(); const m = v.vpm;
    const x = m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!;
    const y = m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!;
    const w = m[3]! * p[0] + m[7]! * p[1] + m[11]! * p[2] + m[15]!;
    if (w <= 1e-4) return null;
    const nx = x / w, ny = y / w;
    if (Math.abs(nx) > 1.2 || Math.abs(ny) > 1.2) return null;
    return [v.css[0] + (nx * 0.5 + 0.5) * v.css[2], v.css[1] + (1 - (ny * 0.5 + 0.5)) * v.css[3]];
  }

  /** Execute all passes. */
  end(): void {
    const gl = this.gl; const P = palette; const d = this.dpr;
    const paper3 = [P.paper[0], P.paper[1], P.paper[2]] as const;
    gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
    // insets go last, whatever order they were drawn in, so the views restored after them cannot cover them
    this.views = [...this.views.filter((v) => !v.inset), ...this.views.filter((v) => v.inset)];

    // 1. scene
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo['scene']!);
    gl.viewport(0, 0, this.width, this.height);
    gl.depthMask(true); gl.colorMask(true, true, true, true);
    gl.clearBufferfv(gl.COLOR, 0, [P.paper[0], P.paper[1], P.paper[2], 1]);
    gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
    gl.clearBufferfv(gl.DEPTH, 0, [1]);
    for (const v of this.views) {
      gl.viewport(v.vp[0], v.vp[1], v.vp[2], v.vp[3]);
      if (v.inset) {
        gl.enable(gl.SCISSOR_TEST); gl.scissor(v.vp[0], v.vp[1], v.vp[2], v.vp[3]);
        gl.depthMask(true);
        gl.clearBufferfv(gl.COLOR, 0, [P.paper[0], P.paper[1], P.paper[2], 1]);
        gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
        gl.disable(gl.SCISSOR_TEST);
      }
      if (v.ground) {
        const u = this.use('ground');
        gl.uniformMatrix4fv(u['uVP']!, false, v.vpm); gl.uniform1f(u['uY']!, v.ground.y); gl.uniform1f(u['uSize']!, v.ground.size);
        gl.uniform3f(u['uInk']!, P.inkSoft[0], P.inkSoft[1], P.inkSoft[2]);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
        gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (v.hatch.n) {
        const u = this.use('hatch');
        gl.uniformMatrix4fv(u['uVP']!, false, v.vpm); gl.uniformMatrix4fv(u['uV']!, false, v.view);
        gl.uniform3f(u['uPaper']!, ...paper3); gl.uniform1f(u['uDpr']!, d); gl.uniform1f(u['uFar']!, v.dist * 3);
        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
        this.drawMesh(v.hatch);
      }
      if (v.wash.n) {
        const u = this.use('wash');
        gl.uniformMatrix4fv(u['uVP']!, false, v.vpm); gl.uniformMatrix4fv(u['uV']!, false, v.view);
        gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO);
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(false);
        this.drawMesh(v.wash);
        gl.depthMask(true);
      }
    }

    // 2. composite with outline
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo['ink']!);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND);
    const composite = () => {
      const u = this.use('composite');
      this.bindTex(0, 'col', u['uCol']); this.bindTex(1, 'aux', u['uAux']);
      gl.uniform2f(u['uTexel']!, 1 / this.width, 1 / this.height); gl.uniform1f(u['uDpr']!, d);
      gl.uniform3f(u['uInk']!, P.ink[0], P.ink[1], P.ink[2]);
      gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    composite();

    // 3. lines and dots
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    {
      for (const v of this.views) {
        if (v.inset) {   // re-composite this rectangle over the lines of earlier views
          gl.disable(gl.BLEND); gl.viewport(0, 0, this.width, this.height);
          gl.enable(gl.SCISSOR_TEST); gl.scissor(v.vp[0], v.vp[1], v.vp[2], v.vp[3]);
          composite();
          gl.disable(gl.SCISSOR_TEST); gl.enable(gl.BLEND);
        }
        const u = this.use('line');
        gl.uniform3f(u['uPaper']!, ...paper3); gl.uniform1f(u['uDpr']!, d);
        gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
        gl.viewport(v.vp[0], v.vp[1], v.vp[2], v.vp[3]);
        gl.uniformMatrix4fv(u['uVP']!, false, v.vpm); gl.uniformMatrix4fv(u['uV']!, false, v.view);
        gl.uniform2f(u['uRes']!, v.vp[2], v.vp[3]); gl.uniform1f(u['uRef']!, v.dist);
        if (v.occ.n) {
          gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
          gl.bufferData(gl.ARRAY_BUFFER, v.occ.a.subarray(0, v.occ.n), gl.STREAM_DRAW);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, v.occ.n / LINE_STRIDE);
          gl.disable(gl.DEPTH_TEST);
        }
        if (v.lines.n) {
          gl.bufferData(gl.ARRAY_BUFFER, v.lines.a.subarray(0, v.lines.n), gl.STREAM_DRAW);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, v.lines.n / LINE_STRIDE);
        }
      }
    }
    gl.disable(gl.BLEND);

    // 4. bloom (night only), then final
    const night = this.nightT;
    const setPal = (u: Record<string, WebGLUniformLocation | null>) => {
      gl.uniform3f(u['uPaperC']!, ...paper3); gl.uniform3f(u['uInkC']!, P.ink[0], P.ink[1], P.ink[2]);
      gl.uniform3f(u['uNightC']!, P.night[0], P.night[1], P.night[2]);
    };
    gl.bindVertexArray(this.emptyVao);
    if (night > 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo['q1']!); gl.viewport(0, 0, this.qw, this.qh);
      let u = this.use('bright'); setPal(u);
      this.bindTex(0, 'ink', u['uSrc']); gl.uniform2f(u['uTexel']!, 1 / this.width, 1 / this.height); gl.uniform1f(u['uNight']!, night);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      u = this.use('blur');
      for (let k = 0; k < 2; k++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo['q2']!); this.bindTex(0, 'q1', u['uSrc']); gl.uniform2f(u['uDir']!, 1.3 / this.qw, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo['q1']!); this.bindTex(0, 'q2', u['uSrc']); gl.uniform2f(u['uDir']!, 0, 1.3 / this.qh);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.width, this.height);
    const u = this.use('final'); setPal(u);
    this.bindTex(0, 'ink', u['uSrc']); this.bindTex(1, 'q1', u['uBloom']);
    gl.uniform1f(u['uNight']!, night); gl.uniform1f(u['uSeed']!, this.still ? 0 : Math.floor(this.time * 12) % 97);
    gl.uniform1f(u['uAspect']!, this.width / this.height); gl.uniform1f(u['uDpr']!, d);
    gl.uniform3f(u['uDeep']!, P.paperDeep[0], P.paperDeep[1], P.paperDeep[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  private drawMesh(buf: FBuf): void {
    const gl = this.gl;
    gl.bindVertexArray(this.meshVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.meshBuf);
    gl.bufferData(gl.ARRAY_BUFFER, buf.a.subarray(0, buf.n), gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, buf.n / MESH_STRIDE);
  }

  private bindTex(unit: number, name: string, loc: WebGLUniformLocation | null | undefined): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, this.tex[name]!);
    if (loc) gl.uniform1i(loc, unit);
  }
}
