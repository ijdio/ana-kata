// Placeholder: rotating wireframe tesseract in raw WebGL2. To be replaced.
const canvas = document.getElementById('c') as HTMLCanvasElement;
const gl = canvas.getContext('webgl2');
if (!gl) throw new Error('WebGL2 unavailable');

const vs = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
const fs = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(.4, .9, 1., 1.); }`;
function shader(type: number, src: string): WebGLShader {
  const s = gl!.createShader(type)!;
  gl!.shaderSource(s, src);
  gl!.compileShader(s);
  if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(s) ?? 'shader');
  return s;
}
const prog = gl.createProgram()!;
gl.attachShader(prog, shader(gl.VERTEX_SHADER, vs));
gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, fs));
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
gl.useProgram(prog);

const verts: number[][] = [];
for (let i = 0; i < 16; i++) verts.push([0, 1, 2, 3].map((b) => ((i >> b) & 1 ? 1 : -1)));
const edges: number[] = [];
for (let i = 0; i < 16; i++) for (let b = 0; b < 4; b++) if (!((i >> b) & 1)) edges.push(i, i | (1 << b));

const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
const loc = gl.getAttribLocation(prog, 'p');
gl.enableVertexAttribArray(loc);
gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
const data = new Float32Array(edges.length * 2);

function project(v: number[], t: number): [number, number] {
  let [x, y, z, w] = v as [number, number, number, number];
  let c = Math.cos(t), s = Math.sin(t);
  [x, w] = [x * c - w * s, x * s + w * c];
  c = Math.cos(t * 0.7); s = Math.sin(t * 0.7);
  [y, z] = [y * c - z * s, y * s + z * c];
  const k1 = 1 / (3 - w), k2 = 1 / (3 - z * k1 * 1.5);
  return [x * k1 * k2 * 2.2, y * k1 * k2 * 2.2];
}

function frame(ms: number): void {
  const g = gl!;
  const dpr = devicePixelRatio || 1;
  const w = Math.floor(innerWidth * dpr), h = Math.floor(innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  g.viewport(0, 0, w, h);
  g.clearColor(0.02, 0.03, 0.06, 1);
  g.clear(g.COLOR_BUFFER_BIT);
  const t = ms / 1000 * 0.6, aspect = w / h;
  const pts = verts.map((v) => project(v, t));
  edges.forEach((e, i) => { data[i * 2] = pts[e]![0] / aspect; data[i * 2 + 1] = pts[e]![1]; });
  g.bufferData(g.ARRAY_BUFFER, data, g.DYNAMIC_DRAW);
  g.drawArrays(g.LINES, 0, edges.length);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

const known = new Set<number>();
function scanPads(): void {
  for (const p of navigator.getGamepads()) {
    if (p && !known.has(p.index)) { known.add(p.index); console.log(`gamepad ${p.index}: ${p.id}`); }
  }
}
addEventListener('gamepadconnected', (e) => console.log(`gamepad connected: ${e.gamepad.id}`));
setInterval(scanPads, 1000);
(window as unknown as { __done: boolean }).__done = true;
