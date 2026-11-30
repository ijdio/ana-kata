// WebGL2 renderer for the "Plate" look. Immediate mode: call begin(), then camera/line/mesh/dot/ground
// any number of times (camera() may be called again for split layouts), then end().
//
// Passes, all at device resolution:
//   1. scene FBO (colour + aux, shared depth), per view (depth cleared in the view's rectangle): paper, ruled
//      ground (never occludes), hatched solids (aux gets view normal and linear depth, RGBA16F), washes
//      (multiply, depth-tested against hatched solids only, no depth write).
//   2. composite into ink + base: scene colour plus an ink outline found from the aux buffer (exact texel
//      fetches; normal difference, and a plane-aware second difference of 1/z for depth jumps).
//   3. lines and dots into ink, per view: instanced screen-space quads, analytic round caps and AA. `occlude`
//      lines are depth-tested against the view's own hatched solids (redrawn depth-only). Lines with `halo` are
//      drawn far to near and lay a paper (base) band under themselves that cuts the farther lines behind.
//   4. final to the canvas: night remap, paper grain (static) and vignette, soft bloom (only when night > 0).
// Everything is drawn in "paper space"; the night plate is a single colour remap at the end.
import type { V3 } from './math4';

export type RGBA = [number, number, number, number];
export interface LineStyle {
  color: RGBA;
  width: number;        // CSS px at the camera target distance; thins/thickens with depth
  dash?: number;        // dash length in CSS px (gap is 0.7×; never shorter than 3× the width); round-ended dashes
  glow?: number;        // 0..1 soft halo (meant for the night plate)
  occlude?: boolean;    // hidden by hatched solids (default false: lines draw over everything)
  flat?: boolean;       // no weight/tone falloff with distance (gizmos, diagrams)
  /** 0..1: a thin paper band under the line that cuts the farther lines it crosses (engraver's gap). Lines with a
   *  halo are drawn far to near within each run of consecutive halo calls. Default 0. */
  halo?: number;
  /** 0..1: a wider soft band of the line's own colour under it, so a highlighted outline keeps its weight when the
   *  face turns edge-on. Default 1 for palette.gold lines, 0 otherwise. */
  underlay?: number;
}
export interface CameraOpts {
  yaw: number; pitch: number; dist: number;
  target?: V3; fov?: number;                    // fov in degrees (default 30)
  viewport?: [number, number, number, number]; // x, y, w, h as fractions of the screen, origin top-left
  inset?: boolean;   // opaque: the view blanks its rectangle (paper) and covers views drawn before it
  overlay?: boolean; // transparent inset: drawn after the main views with its own depth, but does not blank its rectangle
}
export interface MeshOpts {
  color: RGBA; hatch?: boolean; wash?: boolean;
  /** Where the hatching is anchored. 'face' (default): each planar face carries its own frame, taken from its
   *  first triangle, so the lines ride on a rigid solid as it turns and moves. 'world': per-face directions from
   *  the face normal, positions in world space (sections that grow or change shape: drawSlice uses this).
   *  Smooth meshes (per-vertex normals that differ) are always hatched by fixed world planes. */
  anchor?: 'face' | 'world';
}

const hex = (h: string, a = 1): RGBA => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a];
};
export const palette = {
  paper: hex('#F1E9D8'), paperDeep: hex('#E3D8C0'), ink: hex('#1C1A17'), inkSoft: hex('#5B5448'),
  ana: hex('#C45500'), kata: hex('#0072B2'), gold: hex('#A78026'), wash: hex('#8A7D63', 0.25),
  night: hex('#14161C'),
  /** Darker variants for small text on paper (4.5:1). */
  anaText: hex('#AD4D00'), kataText: hex('#006EAC'), goldText: hex('#83651E'),
};
/** What ink, ana, kata and gold become on the night plate (white ink on black, hues kept). */
const nightInk = { ink: hex('#F1E9D8'), ana: hex('#F47548'), kata: hex('#6FBBF4'), gold: hex('#E8C56C') };
export const withAlpha = (c: RGBA, a: number): RGBA => [c[0], c[1], c[2], a];
export const mix = (a: RGBA, b: RGBA, t: number): RGBA =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
const isGold = (c: RGBA) => Math.abs(c[0] - palette.gold[0]) + Math.abs(c[1] - palette.gold[1]) + Math.abs(c[2] - palette.gold[2]) < 0.02;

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
layout(location=2) in vec4 aCA; layout(location=3) in vec4 aCB; layout(location=4) in vec4 aP; layout(location=5) in vec4 aQ;
uniform mat4 uVP, uV; uniform vec2 uRes; uniform float uRef, uDpr;
out vec2 vPos;
flat out vec2 vA, vB; flat out float vRA, vRB, vFA, vFB, vDash, vGlow, vSeed, vFlat, vHalo, vHaloW, vUnder;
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
  vec2 d = pb-pa; float L = length(d);
  vHalo = aQ.x; vUnder = aQ.y;
  if (aQ.x > 0. && !flatW) {
    // dense wireframes: far edges recede toward paper more, and edges foreshortened to a few px fade
    float sh = 1. - smoothstep(1.5*uDpr, 9.*uDpr, L);
    vFA = max(smoothstep(uRef*.85, uRef*1.35, za)*.42, sh*.6);
    vFB = max(smoothstep(uRef*.85, uRef*1.35, zb)*.42, sh*.6);
  } else {
    vFA = flatW ? 0. : smoothstep(uRef*.9, uRef*1.9, za)*.5;
    vFB = flatW ? 0. : smoothstep(uRef*.9, uRef*1.9, zb)*.5;
  }
  float nearness = clamp(uRef/max(.5*(za+zb), 1e-3) - .75, 0., 1.);
  vHaloW = aQ.x*(1. + 1.3*nearness)*uDpr;
  vDash = aP.y > 0. ? max(aP.y, 3.*aP.x)*uDpr : 0.;
  vGlow = aP.z; vFlat = aP.w; vSeed = fract(float(gl_InstanceID)*.6180339);
  vA = pa; vB = pb; vCA = aCA; vCB = aCB;
  vec2 dir = L > 1e-4 ? d/L : vec2(1.,0.); vec2 nrm = vec2(-dir.y, dir.x);
  float rm = max(vRA, vRB);
  float R = rm*1.2 + 1.5*uDpr + (aP.z > 0. ? 9.*uDpr*aP.z : 0.);
  R = max(R, rm + vHaloW + 1.5*uDpr);
  if (aQ.y > 0.) R = max(R, max(rm*2., 3.2*uDpr) + 1.5*uDpr);
  int i = gl_VertexID;
  vec2 base = (i < 2) ? pa - dir*R : pb + dir*R;
  vec2 p = base + nrm*R*((i == 0 || i == 2) ? -1. : 1.);
  vPos = p;
  float z = (i < 2) ? ca.z/ca.w : cb.z/cb.w;
  gl_Position = vec4(p/uRes*2.-1., z - aQ.z*3e-4, 1.);   // occluded lines sit a hair in front of their faces
}`;
const LINE_FS = GLSL_COMMON + `
in vec2 vPos;
flat in vec2 vA, vB; flat in float vRA, vRB, vFA, vFB, vDash, vGlow, vSeed, vFlat, vHalo, vHaloW, vUnder;
flat in vec4 vCA, vCB;
uniform float uDpr; uniform vec3 uPaper; uniform sampler2D uBase;
out vec4 o;
void main(){
  vec2 ab = vB - vA; float L = length(ab);
  float s = L > 1e-4 ? dot(vPos - vA, ab)/L : 0.;          // px along the segment
  float t = L > 1e-4 ? clamp(s/L, 0., 1.) : 0.;
  vec2 c = vA + ab*t;
  float d = length(vPos - c), d0 = d;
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
  if (vUnder > 0.) {   // soft underlay: the outline keeps its body when its face turns edge-on
    float ru = max(r*2., 3.2*uDpr);
    a = max(a, col.a*vUnder*.28*(1. - smoothstep(ru - 1.5*uDpr, ru, d0)));
  }
  if (vGlow > 0.) a = max(a, col.a*vGlow*.34*exp(-max(d-r,0.)*max(d-r,0.)/(26.*uDpr*uDpr)));
  float fade = mix(vFA, vFB, t);
  float ha = 0.;
  vec3 base = vec3(0.);
  if (vHalo > 0.) {    // paper band (the composed scene underneath, before any lines) cutting farther lines
    float hw = vHaloW;
    float band = 1. - smoothstep(r + hw - uDpr, r + hw, d0);
    float se = min(s, L - s)/uDpr;                         // no cut right at the joints
    band *= smoothstep(2.5, 7., se + r/uDpr);
    ha = clamp(band*(1. - fade*.8), 0., 1.)*(1. - a);
    base = texelFetch(uBase, ivec2(gl_FragCoord.xy), 0).rgb;
  }
  if (a + ha < .003) discard;
  vec3 rgb = mix(col.rgb, uPaper, fade);                     // tone falloff toward paper
  o = vec4(rgb*a + base*ha, a + ha);
}`;
const MESH_VS = GLSL_COMMON + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec3 aH;
uniform mat4 uVP, uV;
out vec3 vN; out float vZ; out vec4 vC; out vec3 vH; out vec3 vW;
void main(){ vN = mat3(uV)*aN; vZ = -(uV*vec4(aPos,1.)).z; vC = aC; vH = aH; vW = aPos; gl_Position = uVP*vec4(aPos,1.); }`;
const HATCH_FS = GLSL_COMMON + `
in vec3 vN; in float vZ; in vec4 vC; in vec3 vH; in vec3 vW;
uniform vec3 uPaper; uniform float uDpr, uZScale, uP0;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
// One set of parallel lines in face coordinates u (world units). Nested levels (spacing 2^k) keep the pitch
// between P0 and 2·P0 px at any distance: the finer level thins in as the coarse one opens up, and every coarse
// line coincides with a fine one, so nothing pops. wpx is the line thickness in px.
float lineSet(float u, float sp, float wu, float fw){
  float dd = abs(fract(u/sp + .5) - .5)*sp;
  return 1. - smoothstep(.5*wu - .5*fw, .5*wu + .5*fw, dd);
}
float hatch(float u, float fw, float wpx){                  // fw: u per px (derivatives taken in uniform flow)
  if (wpx <= 0.) return 0.;
  float kx = log2(uP0*fw), k0 = floor(kx), f = kx - k0;
  float spC = exp2(k0 + 1.), spF = exp2(k0);
  float w = max(wpx, .8);
  float thin = wpx < .8 ? wpx/.8 : 1.;                       // sub-pixel lines fade instead of aliasing
  float g = 1. - smoothstep(0., .55, f);                     // the fine level comes in only as the coarse one opens up
  float wf = w*g;
  float hc = lineSet(u, spC, w*fw, fw);
  float hf = g > .01 ? lineSet(u, spF, max(wf, .8)*fw, fw)*min(1., wf/.8)*g : 0.;
  return thin*max(hc, hf);
}
void main(){
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 Ld = normalize(vec3(-.5, .75, .45));
  float lam = clamp(dot(n, Ld)*.6 + .45, 0., 1.);            // wrapped light: no face goes fully black
  float tone = clamp((1. - lam)*.9, 0., 1.);
  float P = uP0/uDpr;                                        // pitch in CSS px
  float w1 = P*.6*smoothstep(.03, .08, tone)*(.2 + .8*smoothstep(.06, .62, tone))*uDpr;          // set 1 swells with tone
  float w2 = P*.34*smoothstep(.44, .86, tone)*uDpr;          // set 2 (across) comes in for the shade
  float w3 = P*.36*smoothstep(.78, 1., tone)*uDpr;           // set 3 only in the deepest
  float tr = .0011*sin(vH.y*9.1) + .0006*sin(vH.z*23.7);      // burin tremble, fixed to the face
  vec3 fw = max(sqrt(dFdx(vH)*dFdx(vH) + dFdy(vH)*dFdy(vH)), vec3(1e-7));
  float h = hatch(vH.x + tr, fw.x, w1);
  h = max(h, hatch(vH.y + tr, fw.y, w2));
  h = max(h, hatch(vH.z, fw.z, w3));
  vec3 fill = mix(uPaper, vC.rgb, .06);
  o0 = vec4(mix(fill, vC.rgb, h*.92), 1.);
  o1 = vec4(n*.5 + .5, max(vZ*uZScale, 1e-3));
}`;
const DEPTH_FS = GLSL_COMMON + `
out vec4 o; void main(){ o = vec4(0.); }`;
const WASH_FS = GLSL_COMMON + `
in vec3 vN; in float vZ; in vec4 vC;
uniform float uNight;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){ o0 = vec4(mix(vec3(1.), vC.rgb, vC.a*(1. - .6*uNight)), 1.); o1 = vec4(1.); }  // multiply blend: aux × 1 stays`;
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
  // rules finer than ~2 px per period fade out instead of beating into moire at grazing angles
  float dens = max(fwidth(vW.x), fwidth(vW.y));
  minor *= 1. - smoothstep(.06, .12, dens);
  major *= 1. - smoothstep(.25, .5, dens);
  float a = max(minor, major)*.13*(1. - smoothstep(.3, 1., r));
  o0 = vec4(uInk*a, a); o1 = vec4(0.);   // premultiplied blend: aux stays
}`;
const FS_VS = GLSL_COMMON + `
out vec2 vUv;
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;
const COMPOSITE_FS = GLSL_COMMON + `
in vec2 vUv; uniform sampler2D uCol; uniform highp sampler2D uAux; uniform float uDpr; uniform vec3 uInk;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
ivec2 P0, MX;
vec4 A(ivec2 q){ return texelFetch(uAux, clamp(P0 + q, ivec2(0), MX), 0); }
float nEdge(vec4 a, vec4 b){
  if (a.a == 0. && b.a == 0.) return 0.;
  if (a.a == 0. || b.a == 0.) return 1.;
  return smoothstep(.22, .42, length(a.rgb - b.rgb));
}
// depth jump: second difference of 1/z (linear in screen space on any plane, so oblique faces never register)
float dEdge(vec4 c, vec4 l, vec4 r){
  if (c.a == 0. || l.a == 0. || r.a == 0.) return 0.;
  float ic = 1./c.a;
  return smoothstep(.008, .03, abs(1./l.a + 1./r.a - 2.*ic)/ic);
}
void main(){
  P0 = ivec2(gl_FragCoord.xy); MX = textureSize(uAux, 0) - 1;
  vec4 c = texelFetch(uCol, P0, 0); vec4 n0 = A(ivec2(0));
  float e = 0.;
  ivec2 D[4] = ivec2[](ivec2(1,0), ivec2(0,1), ivec2(1,1), ivec2(1,-1));
  int R2 = uDpr > 1.5 ? 3 : 2;
  for (int i = 0; i < 4; i++) {
    for (int k = 1; k <= 2; k++) {
      int rr = k == 1 ? 1 : R2;
      vec4 p = A(D[i]*rr), m = A(-D[i]*rr);
      float de = dEdge(n0, p, m);
      float w = k == 1 ? 1. : .5;
      e += w*(max(nEdge(n0, p), de) + max(nEdge(n0, m), de));
    }
  }
  e = clamp(e/6.5, 0., 1.);
  o0 = vec4(mix(c.rgb, uInk, e*.92), 1.);
  o1 = o0;
}`;
// Night: a piecewise-linear remap of paper space. A pixel is read as paper plus some ink plus some of one hue
// (ana, kata or gold: whichever plane fits it best), and each part is replaced by its night ink: the ground
// goes to night black, ink to cream, each hue to its own light colour. Blends and AA stay linear, hues stay hues.
const NIGHTMAP = `
uniform vec3 uPaperC, uInkC, uNightC, uInkN; uniform vec3 uHueS[3]; uniform vec3 uHueN[3];
vec3 nightMap(vec3 c, float t){
  if (t <= 0.) return c;
  vec3 d = c - uPaperC, e1 = uInkC - uPaperC;
  float e11 = dot(e1, e1);
  float a = dot(d, e1)/e11;
  vec3 res = d - a*e1;
  vec3 n = uNightC + a*(uInkN - uNightC);
  float best = dot(res, res);
  for (int i = 0; i < 3; i++) {
    vec3 e2 = uHueS[i] - uPaperC;
    float e12 = dot(e1, e2), e22 = dot(e2, e2), det = e11*e22 - e12*e12;
    float d1 = dot(d, e1), d2 = dot(d, e2);
    float al = (d1*e22 - d2*e12)/det, be = (d2*e11 - d1*e12)/det;
    if (be <= 0.) continue;
    vec3 rr = d - al*e1 - be*e2;
    float q = dot(rr, rr);
    if (q < best*.7) { best = q; res = rr; n = uNightC + al*(uInkN - uNightC) + be*(uHueN[i] - uNightC); }
  }
  n += res*.3;                         // what no plane explains (washes, paper tints) stays faint and neutral
  return mix(c, clamp(n, 0., 1.), t);
}`;
const BRIGHT_FS = GLSL_COMMON + `
in vec2 vUv; uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uNight;
out vec4 o;` + NIGHTMAP + `
void main(){
  vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) { vec2 off = vec2(i & 1, i >> 1)*2. - 1.; c += nightMap(texture(uSrc, vUv + off*uTexel).rgb, uNight); }
  c *= .25;
  o = vec4(min(max(c - .2, 0.)*1.4, vec3(.75)), 1.);   // capped, so a dense tangle cannot add up to white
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
in vec2 vUv; uniform sampler2D uSrc, uBloom; uniform float uNight, uAspect, uDpr; uniform vec3 uDeep;
out vec4 o;` + NIGHTMAP + `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec3 c = nightMap(texture(uSrc, vUv).rgb, uNight);
  if (uNight > 0.) {   // halation of the white ink: screen-blended, low, so it never turns lines to neon
    vec3 b = texture(uBloom, vUv).rgb*uNight*1.05;
    c = 1. - (1. - c)*(1. - b);
  }
  vec2 px = gl_FragCoord.xy/uDpr;
  float fib = vnoise(px*vec2(.9, .22))*.6 + vnoise(px*.05)*.4;      // laid paper: fibres and cloud (static)
  float grain = hash(floor(gl_FragCoord.xy)) - .5;                   // static tooth: paper does not flicker
  c *= 1. + (fib - .5)*.04 + grain*.018;
  vec2 q = (vUv - vec2(.485, .51))*vec2(uAspect, 1.);
  float v = smoothstep(.35, 1.05, length(q)*1.15);
  vec3 deep = mix(uDeep/uPaperC, vec3(.72), uNight);
  c *= mix(vec3(1.), deep, v*.9);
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
const LINE_STRIDE = 22, MESH_STRIDE = 13;

interface View {
  vp: [number, number, number, number]; // device px, GL origin bottom-left
  css: [number, number, number, number]; // CSS px, origin top-left
  vpm: Float32Array; view: Float32Array; dist: number; eye: V3;
  lines: FBuf; occ: FBuf; hatch: FBuf; wash: FBuf; ground: { y: number; size: number } | null;
  inset: boolean; overlay: boolean;
  haloRun: number;   // start (in floats) of the current run of halo lines in `lines`, -1 when none
  runs: [number, number][];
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
const sameM = (a: Float32Array, b: Float32Array) => { for (let i = 0; i < 16; i++) if (Math.abs(a[i]! - b[i]!) > 1e-6) return false; return true; };

// Hatch frames. Fixed world directions: smooth meshes are hatched by these planes; 'world' faces project them.
const norm3 = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const G1 = norm3(0.62, -0.74, 0.26), G2 = norm3(-0.3, -0.35, 0.89), G3 = norm3(0.75, 0.2, 0.62);
const SET2 = (78 * Math.PI) / 180, SET3 = (-38 * Math.PI) / 180;   // cross sets, about the face normal
const FACE_TURN = [0.785, 0.785 + 0.42, 0.785 - 0.42];             // neighbouring faces take different directions

// ---------------------------------------------------------------------------------------------- renderer
export class Renderer {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  dpr = 1; width = 0; height = 0;     // device px
  /** Seconds of animated time; frozen when still. (The grain is static; kept for callers.) */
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
  private floatAux: boolean;
  private sortTmp = new Float32Array(0);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;
    this.floatAux = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.prog('line', LINE_VS, LINE_FS);
    this.prog('hatch', MESH_VS, HATCH_FS);
    this.prog('depth', MESH_VS, DEPTH_FS);
    this.prog('wash', MESH_VS, WASH_FS);
    this.prog('ground', GROUND_VS, GROUND_FS);
    this.prog('composite', FS_VS, COMPOSITE_FS);
    this.prog('bright', FS_VS, BRIGHT_FS);
    this.prog('blur', FS_VS, BLUR_FS);
    this.prog('final', FS_VS, FINAL_FS);

    this.lineVao = gl.createVertexArray()!; this.lineBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    const ls = LINE_STRIDE * 4;
    ([[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 4, 10], [4, 4, 14], [5, 4, 18]] as const).forEach(([loc, n, off]) => {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, ls, off * 4); gl.vertexAttribDivisor(loc, 1);
    });
    this.meshVao = gl.createVertexArray()!; this.meshBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.meshVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.meshBuf);
    const ms = MESH_STRIDE * 4;
    ([[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 3, 10]] as const).forEach(([loc, n, off]) => {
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
    const mk = (name: string, tw: number, th: number, fmt: number = gl.RGBA8, filter: number = gl.LINEAR) => {
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, tw, th);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.tex[name] = t;
    };
    mk('col', w, h); mk('aux', w, h, this.floatAux ? gl.RGBA16F : gl.RGBA8, gl.NEAREST); mk('ink', w, h); mk('base', w, h, gl.RGBA8, gl.NEAREST);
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
    fb('scene', ['col', 'aux'], true); fb('comp', ['ink', 'base'], false); fb('ink', ['ink'], true);
    fb('q1', ['q1'], false); fb('q2', ['q2'], false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Start a frame: clear the draw lists, track resizes. */
  begin(dt: number): void {
    this.resize();
    if (!this.still) this.time += dt;
    for (const v of this.views) this.pool.push(v);
    this.views = []; this.cur = null;
  }

  /** Set the camera for subsequent draws. A new viewport or camera starts a new view; calling it again with the
   *  same camera and viewport as an earlier plain view (e.g. restoring after an inset) continues that view. */
  camera(o: CameraOpts): void {
    this.lastCam = o;
    const vpf = o.viewport ?? [0, 0, 1, 1];
    const cssW = this.canvas.clientWidth, cssH = this.canvas.clientHeight;
    const css: [number, number, number, number] = [vpf[0] * cssW, vpf[1] * cssH, vpf[2] * cssW, vpf[3] * cssH];
    const d = this.dpr;
    // round both edges (not origin and size) so adjacent viewports neither overlap nor gap
    const x0 = Math.round(css[0] * d), x1 = Math.round((css[0] + css[2]) * d);
    const y0 = Math.round(this.height - (css[1] + css[3]) * d), y1 = Math.round(this.height - css[1] * d);
    const vp: [number, number, number, number] = [x0, y0, x1 - x0, y1 - y0];
    const t = o.target ?? [0, 0, 0];
    const p = Math.max(-1.5, Math.min(1.5, o.pitch));
    const eye: V3 = [t[0] + o.dist * Math.cos(p) * Math.sin(o.yaw), t[1] + o.dist * Math.sin(p), t[2] + o.dist * Math.cos(p) * Math.cos(o.yaw)];
    const view = lookAt(eye, t);
    const proj = perspective(((o.fov ?? 30) * Math.PI) / 180, Math.max(1e-3, css[2] / Math.max(1, css[3])), o.dist * 0.05, o.dist * 12);
    const vpm = mul4(proj, view);
    const inset = !!o.inset, overlay = !inset && !!o.overlay;
    if (!inset && !overlay) {
      const same = this.views.find((w) => !w.inset && !w.overlay && w.vp[0] === vp[0] && w.vp[1] === vp[1] && w.vp[2] === vp[2] && w.vp[3] === vp[3] && sameM(w.vpm, vpm));
      if (same) { this.cur = same; same.haloRun = -1; return; }
    }
    const v = this.pool.pop() ?? { vp, css, vpm, view, dist: 0, eye, lines: new FBuf(), occ: new FBuf(), hatch: new FBuf(), wash: new FBuf(), ground: null, inset: false, overlay: false, haloRun: -1, runs: [] };
    v.vp = vp; v.css = css; v.view = view; v.vpm = vpm; v.dist = o.dist; v.eye = eye;
    v.lines.n = 0; v.occ.n = 0; v.hatch.n = 0; v.wash.n = 0; v.ground = null; v.inset = inset; v.overlay = overlay;
    v.haloRun = -1; v.runs = [];
    this.views.push(v); this.cur = v;
  }

  /** The options of the last camera() call (to restore after drawing an inset). */
  get cameraOpts(): CameraOpts { return this.lastCam; }
  /** The eye position of the current view (world space). */
  get eye(): V3 { return this.view().eye; }

  private view(): View { if (!this.cur) this.camera(this.lastCam); return this.cur!; }

  private seg(buf: FBuf, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ca: RGBA, cb: RGBA, w: number, dash: number, glow: number, flat: number, halo: number, under: number, bias: number): void {
    const a = buf.reserve(LINE_STRIDE); let i = buf.n;
    a[i++] = ax; a[i++] = ay; a[i++] = az; a[i++] = bx; a[i++] = by; a[i++] = bz;
    a[i++] = ca[0]; a[i++] = ca[1]; a[i++] = ca[2]; a[i++] = ca[3];
    a[i++] = cb[0]; a[i++] = cb[1]; a[i++] = cb[2]; a[i++] = cb[3];
    a[i++] = w; a[i++] = dash; a[i++] = glow; a[i++] = flat;
    a[i++] = halo; a[i++] = under; a[i++] = bias; a[i++] = 0;
    buf.n = i;
  }

  /** Bookkeeping for depth-sorted runs: consecutive halo calls into the same buffer form one run. */
  private run(v: View, s: LineStyle): FBuf {
    const buf = s.occlude ? v.occ : v.lines;
    if (s.occlude) return buf;
    const halo = (s.halo ?? 0) > 0;
    if (halo && v.haloRun < 0) v.haloRun = buf.n;
    if (!halo && v.haloRun >= 0) { v.runs.push([v.haloRun, buf.n]); v.haloRun = -1; }
    return buf;
  }

  line(a: V3, b: V3, s: LineStyle): void {
    const v = this.view(); const buf = this.run(v, s);
    this.seg(buf, a[0], a[1], a[2], b[0], b[1], b[2], s.color, s.color, s.width, s.dash ?? 0, s.glow ?? 0, s.flat ? 1 : 0,
      s.halo ?? 0, s.underlay ?? (isGold(s.color) ? 1 : 0), s.occlude ? 1 : 0);
  }

  /** Many segments: xyz pairs (6 numbers per segment). perVertexColor: 4 numbers per vertex (8 per segment). */
  lines(xyz: Float32Array | number[], s: LineStyle, perVertexColor?: Float32Array): void {
    const v = this.view(); const buf = this.run(v, s);
    const n = Math.floor(xyz.length / 6);
    const ca: RGBA = [0, 0, 0, 0], cb: RGBA = [0, 0, 0, 0];
    const halo = s.halo ?? 0, under = s.underlay ?? (isGold(s.color) && !perVertexColor ? 1 : 0), bias = s.occlude ? 1 : 0;
    for (let k = 0; k < n; k++) {
      const o = k * 6;
      let A = s.color, B = s.color;
      if (perVertexColor) {
        const c = k * 8;
        for (let j = 0; j < 4; j++) { ca[j] = perVertexColor[c + j]!; cb[j] = perVertexColor[c + 4 + j]!; }
        A = ca; B = cb;
      }
      this.seg(buf, xyz[o]!, xyz[o + 1]!, xyz[o + 2]!, xyz[o + 3]!, xyz[o + 4]!, xyz[o + 5]!, A, B, s.width, s.dash ?? 0, s.glow ?? 0, s.flat ? 1 : 0, halo, under, bias);
    }
  }

  dot(p: V3, radiusPx: number, color: RGBA): void {
    const v = this.view(); const buf = this.run(v, { color, width: 0 });
    this.seg(buf, p[0], p[1], p[2], p[0], p[1], p[2], color, color, radiusPx * 2, 0, 0, 1, 0, 0, 0);
  }

  /** Triangles (xyz × 3 per triangle). normals may be null: flat normals are computed. Hatch coordinates are
   *  derived here from each face's plane (see MeshOpts.anchor). */
  mesh(positions: Float32Array | number[], normals: Float32Array | number[] | null, o: MeshOpts): void {
    const v = this.view(); const isWash = !!o.wash; const buf = isWash ? v.wash : v.hatch;
    const world = o.anchor === 'world';
    const nv = Math.floor(positions.length / 3) - (Math.floor(positions.length / 3) % 3);
    const a = buf.reserve(nv * MESH_STRIDE); let i = buf.n;
    // current face group (face anchoring): plane normal, origin, three directions
    let gN: V3 = [0, 0, 0], gO: V3 = [0, 0, 0], gid = -1;
    let T1: V3 = G1, T2: V3 = G2, T3: V3 = G3, ox = 0, oy = 0, oz = 0;
    const P = positions, N = normals;
    for (let t = 0; t < nv; t += 3) {
      const p0 = t * 3;
      const ux = P[p0 + 3]! - P[p0]!, uy = P[p0 + 4]! - P[p0 + 1]!, uz = P[p0 + 5]! - P[p0 + 2]!;
      const wx = P[p0 + 6]! - P[p0]!, wy = P[p0 + 7]! - P[p0 + 1]!, wz = P[p0 + 8]! - P[p0 + 2]!;
      let fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
      const fl = Math.hypot(fx, fy, fz);
      if (fl > 1e-12) { fx /= fl; fy /= fl; fz /= fl; } else { fx = gN[0]; fy = gN[1]; fz = gN[2]; }
      let smooth = false;
      if (N && !isWash) {
        const d01 = N[p0]! * N[p0 + 3]! + N[p0 + 1]! * N[p0 + 4]! + N[p0 + 2]! * N[p0 + 5]!;
        const d02 = N[p0]! * N[p0 + 6]! + N[p0 + 1]! * N[p0 + 7]! + N[p0 + 2]! * N[p0 + 8]!;
        smooth = d01 < 0.9995 || d02 < 0.9995;
      }
      if (isWash) { /* washes are not hatched: leave the frame as it is */ }
      else if (smooth) { T1 = G1; T2 = G2; T3 = G3; ox = oy = oz = 0; gid = -1; }
      else if (world) {
        // project a fixed world direction into the face plane (blend in a second one where the first is nearly normal)
        const pr = (g: V3): V3 => { const k = g[0] * fx + g[1] * fy + g[2] * fz; return [g[0] - k * fx, g[1] - k * fy, g[2] - k * fz]; };
        const q1 = pr(G1), l1 = Math.hypot(q1[0], q1[1], q1[2]);
        if (l1 < 0.5) { const q2 = pr(G2), b = (0.5 - l1) * 2; q1[0] += q2[0] * b; q1[1] += q2[1] * b; q1[2] += q2[2] * b; }
        T1 = norm3(q1[0], q1[1], q1[2]); ox = oy = oz = 0;
        [T2, T3] = this.cross(T1, fx, fy, fz);
      } else {
        const same = gid >= 0 && Math.abs(fx * gN[0] + fy * gN[1] + fz * gN[2]) > 0.9999 &&
          Math.abs(gN[0] * (P[p0]! - gO[0]) + gN[1] * (P[p0 + 1]! - gO[1]) + gN[2] * (P[p0 + 2]! - gO[2])) < 1e-4 * (1 + Math.abs(gO[0]) + Math.abs(gO[1]) + Math.abs(gO[2]));
        if (!same) {
          gid++; gN = [fx, fy, fz]; gO = [P[p0]!, P[p0 + 1]!, P[p0 + 2]!]; ox = gO[0]; oy = gO[1]; oz = gO[2];
          const e = norm3(ux, uy, uz), th = FACE_TURN[gid % 3]!;
          const c = Math.cos(th), s = Math.sin(th);
          const nx = fy * e[2] - fz * e[1], ny = fz * e[0] - fx * e[2], nz = fx * e[1] - fy * e[0];
          T1 = [e[0] * c + nx * s, e[1] * c + ny * s, e[2] * c + nz * s];
          [T2, T3] = this.cross(T1, fx, fy, fz);
        }
      }
      for (let k = 0; k < 3; k++) {
        const p = p0 + k * 3;
        const x = P[p]!, y = P[p + 1]!, z = P[p + 2]!;
        a[i++] = x; a[i++] = y; a[i++] = z;
        if (N) { a[i++] = N[p]!; a[i++] = N[p + 1]!; a[i++] = N[p + 2]!; } else { a[i++] = fx; a[i++] = fy; a[i++] = fz; }
        a[i++] = o.color[0]; a[i++] = o.color[1]; a[i++] = o.color[2]; a[i++] = o.color[3];
        const dx = x - ox, dy = y - oy, dz = z - oz;
        a[i++] = dx * T1[0] + dy * T1[1] + dz * T1[2];
        a[i++] = dx * T2[0] + dy * T2[1] + dz * T2[2];
        a[i++] = dx * T3[0] + dy * T3[1] + dz * T3[2];
      }
    }
    buf.n = i;
  }

  /** The two cross-hatch directions: t1 turned about the face normal. */
  private cross(t: V3, nx: number, ny: number, nz: number): [V3, V3] {
    const bx = ny * t[2] - nz * t[1], by = nz * t[0] - nx * t[2], bz = nx * t[1] - ny * t[0];
    const r = (th: number): V3 => { const c = Math.cos(th), s = Math.sin(th); return [t[0] * c + bx * s, t[1] * c + by * s, t[2] * c + bz * s]; };
    return [r(SET2), r(SET3)];
  }

  /** A faint ruled plane at height y, fading out at radius `size`. It is drawn under everything and hides nothing. */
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

  /** Sort each run of halo lines far to near (by the view depth of the segment midpoint). */
  private sortRuns(v: View): void {
    if (v.haloRun >= 0) { v.runs.push([v.haloRun, v.lines.n]); v.haloRun = -1; }
    const a = v.lines.a, m = v.view;
    for (const [s, e] of v.runs) {
      const n = (e - s) / LINE_STRIDE;
      if (n < 2) continue;
      const keys = new Float32Array(n), idx = new Uint32Array(n);
      for (let k = 0; k < n; k++) {
        const o = s + k * LINE_STRIDE;
        const x = (a[o]! + a[o + 3]!) * 0.5, y = (a[o + 1]! + a[o + 4]!) * 0.5, z = (a[o + 2]! + a[o + 5]!) * 0.5;
        keys[k] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;   // view z: more negative is farther
        idx[k] = k;
      }
      idx.sort((p, q) => keys[p]! - keys[q]!);
      if (this.sortTmp.length < e - s) this.sortTmp = new Float32Array(e - s);
      const tmp = this.sortTmp;
      for (let k = 0; k < n; k++) tmp.set(a.subarray(s + idx[k]! * LINE_STRIDE, s + (idx[k]! + 1) * LINE_STRIDE), k * LINE_STRIDE);
      a.set(tmp.subarray(0, e - s), s);
    }
  }

  /** Execute all passes. */
  end(): void {
    const gl = this.gl; const P = palette; const d = this.dpr;
    const paper3 = [P.paper[0], P.paper[1], P.paper[2]] as const;
    gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
    // insets and overlays go last, whatever order they were drawn in, so the views restored after them cannot cover them
    this.views = [...this.views.filter((v) => !v.inset && !v.overlay), ...this.views.filter((v) => v.inset || v.overlay)];
    const night = this.nightT;
    const scissor = (v: View) => { gl.enable(gl.SCISSOR_TEST); gl.scissor(v.vp[0], v.vp[1], v.vp[2], v.vp[3]); };

    // 1. scene
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo['scene']!);
    gl.viewport(0, 0, this.width, this.height);
    gl.depthMask(true); gl.colorMask(true, true, true, true);
    gl.clearBufferfv(gl.COLOR, 0, [P.paper[0], P.paper[1], P.paper[2], 1]);
    gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
    for (const v of this.views) {
      gl.viewport(v.vp[0], v.vp[1], v.vp[2], v.vp[3]);
      // every view gets its own depth: geometry in one view never hides or clips another
      scissor(v);
      gl.depthMask(true); gl.clearBufferfv(gl.DEPTH, 0, [1]);
      if (v.inset) {
        gl.clearBufferfv(gl.COLOR, 0, [P.paper[0], P.paper[1], P.paper[2], 1]);
        gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
      }
      gl.disable(gl.SCISSOR_TEST);
      if (v.ground) {
        const u = this.use('ground');
        gl.uniformMatrix4fv(u['uVP']!, false, v.vpm); gl.uniform1f(u['uY']!, v.ground.y); gl.uniform1f(u['uSize']!, v.ground.size);
        gl.uniform3f(u['uInk']!, P.inkSoft[0], P.inkSoft[1], P.inkSoft[2]);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
        gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (v.hatch.n) {
        const u = this.use('hatch');
        gl.uniformMatrix4fv(u['uVP']!, false, v.vpm); gl.uniformMatrix4fv(u['uV']!, false, v.view);
        gl.uniform3f(u['uPaper']!, ...paper3); gl.uniform1f(u['uDpr']!, d); gl.uniform1f(u['uP0']!, 4.2 * d);
        gl.uniform1f(u['uZScale']!, this.floatAux ? 1 : 1 / (v.dist * 3));
        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
        this.drawMesh(v.hatch);
      }
      if (v.wash.n) {
        const u = this.use('wash');
        gl.uniformMatrix4fv(u['uVP']!, false, v.vpm); gl.uniformMatrix4fv(u['uV']!, false, v.view);
        gl.uniform1f(u['uNight']!, night);
        gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO);
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(false);
        this.drawMesh(v.wash);
      }
      gl.depthMask(true);
    }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

    // 2. composite with outline, into ink (lines go on top) and base (what halos restore)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo['comp']!);
    gl.viewport(0, 0, this.width, this.height);
    gl.depthMask(false);
    const composite = () => {
      const u = this.use('composite');
      this.bindTex(0, 'col', u['uCol']); this.bindTex(1, 'aux', u['uAux']);
      gl.uniform1f(u['uDpr']!, d);
      gl.uniform3f(u['uInk']!, P.ink[0], P.ink[1], P.ink[2]);
      gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    composite();

    // 3. lines and dots
    for (const v of this.views) {
      if (v.inset) {   // re-composite this rectangle over the lines of earlier views
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo['comp']!);
        gl.disable(gl.BLEND); gl.viewport(0, 0, this.width, this.height);
        scissor(v); composite(); gl.disable(gl.SCISSOR_TEST);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo['ink']!);
      this.sortRuns(v);
      gl.viewport(v.vp[0], v.vp[1], v.vp[2], v.vp[3]);
      if (v.occ.n) {
        // this view's own depth, so its occluded lines are hidden by its own solids only
        scissor(v); gl.depthMask(true); gl.clearBufferfv(gl.DEPTH, 0, [1]); gl.disable(gl.SCISSOR_TEST);
        if (v.hatch.n) {
          const u = this.use('depth');
          gl.uniformMatrix4fv(u['uVP']!, false, v.vpm); gl.uniformMatrix4fv(u['uV']!, false, v.view);
          gl.colorMask(false, false, false, false); gl.disable(gl.BLEND);
          gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
          this.drawMesh(v.hatch);
          gl.colorMask(true, true, true, true);
        }
      }
      const u = this.use('line');
      this.bindTex(0, 'base', u['uBase']);
      gl.uniform1f(u['uDpr']!, d); gl.uniform3f(u['uPaper']!, ...paper3);
      gl.uniformMatrix4fv(u['uVP']!, false, v.vpm); gl.uniformMatrix4fv(u['uV']!, false, v.view);
      gl.uniform2f(u['uRes']!, v.vp[2], v.vp[3]); gl.uniform1f(u['uRef']!, v.dist);
      gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (v.occ.n) {
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
        gl.bufferData(gl.ARRAY_BUFFER, v.occ.a.subarray(0, v.occ.n), gl.STREAM_DRAW);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, v.occ.n / LINE_STRIDE);
        gl.disable(gl.DEPTH_TEST);
      }
      if (v.lines.n) {
        gl.bufferData(gl.ARRAY_BUFFER, v.lines.a.subarray(0, v.lines.n), gl.STREAM_DRAW);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, v.lines.n / LINE_STRIDE);
      }
      gl.disable(gl.BLEND);
    }
    gl.depthMask(true);

    // 4. bloom (night only), then final
    const setPal = (u: Record<string, WebGLUniformLocation | null>) => {
      gl.uniform3f(u['uPaperC']!, ...paper3); gl.uniform3f(u['uInkC']!, P.ink[0], P.ink[1], P.ink[2]);
      gl.uniform3f(u['uNightC']!, P.night[0], P.night[1], P.night[2]);
      const I = nightInk;
      gl.uniform3f(u['uInkN']!, I.ink[0], I.ink[1], I.ink[2]);
      gl.uniform3fv(u['uHueS']!, [...P.ana.slice(0, 3), ...P.kata.slice(0, 3), ...P.gold.slice(0, 3)]);
      gl.uniform3fv(u['uHueN']!, [...I.ana.slice(0, 3), ...I.kata.slice(0, 3), ...I.gold.slice(0, 3)]);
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
    gl.uniform1f(u['uNight']!, night);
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
