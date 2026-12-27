// The wave on the whole chip, drawn along the guides (WebGL 2). Not solved here: amplitude, phase and arrival come from src/wave.js.
const VS = n => `#version 300 es
in vec2 pos; in float off; in vec4 meta; in float heat; ${Array.from({ length: n }, (_, i) => `in vec4 q${i};`).join('')}
uniform mat4 cam; uniform float z; uniform float grow; uniform float phi; /* heater phase added after load() */ out float o; out float hw; ${Array.from({ length: n }, (_, i) => `out vec4 v${i};`).join('')}
void main() { vec2 p = pos + meta.xy * off * (meta.z + grow); o = off * (meta.z + grow); hw = meta.z; ${Array.from({ length: n }, (_, i) => `v${i} = q${i};${i < 2 ? ` v${i}.z -= phi * ${i ? 'heat' : 'meta.w'};` : ''}`).join('')} gl_Position = cam * vec4(p, z, 1.); }`;
const FS = n => `#version 300 es
precision highp float; in float o; in float hw; ${Array.from({ length: n }, (_, i) => `in vec4 v${i};`).join('')} out vec4 c; uniform float wide;
uniform vec3 tint; /* 0: red and blue crests; else one colour, added to the others */ uniform float front; uniform float osc; uniform float crest; uniform float dark; uniform float scale; uniform vec4 lap; uniform float series; // lap = r (size, angle), 1 - r; series = optical length of a lap, 0 without ring
vec2 mul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 laps(float u) { // same as laps() in src/ring.js
  if (u < 0.) return vec2(0.); float m = floor(u / series); float g = pow(max(lap.x, 1e-6), m), t = m * lap.y; vec2 p = g * vec2(cos(t), sin(t)); float dd = dot(lap.zw, lap.zw); vec2 q = vec2(1., 0.) - p;
  vec2 h = dd < 1e-10 ? vec2(m, 0.) : vec2(dot(q, lap.zw), q.y * lap.z - q.x * lap.w) / dd; return h + smoothstep(0., 6., u - m * series) * p; }
void main() { vec2 s = vec2(0.); ${Array.from({ length: n }, (_, i) => `{ float u = front - v${i}.w; vec2 g = ${i === 1 ? 'series > 0. ? laps(u) : ' : ''}vec2(smoothstep(0., 6., u), 0.); vec2 r = vec2(cos(v${i}.z), sin(v${i}.z)); s += mul(g, mul(v${i}.xy, r)); }`).join('')}
  float prof = exp(-pow(max(abs(o) - hw * .55, 0.) / wide, 1.3)); s *= scale; float amp = length(s); float re = s.x * cos(osc) - s.y * sin(osc);
  float v = mix(amp, re, crest) * prof; float a = pow(clamp(abs(v), 0., 1.), .75); 
  vec3 hot = dark > .5 ? vec3(1., .42, .25) : vec3(.86, .17, .13), cold = dark > .5 ? vec3(.25, .62, 1.) : vec3(.10, .36, .86);
  vec3 k = mix(hot, v > 0. ? hot : cold, crest); if (tint.r + tint.g + tint.b > 0.) c = vec4(tint * a * mix(1., v > 0. ? 1. : .3, crest), a * .35); else c = vec4(k * a, a); }`;
export class Chip {
  constructor(canvas) { this.canvas = canvas; this.gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: true }); }
  load(w) { // phase is taken out in turns at each station and must stay continuous along a guide
    if (!this.gl) return; const gl = this.gl, n = Math.max(...w.guides.map(g => g.st[0].c.length), 1), size = 8 + 4 * n, data = []; this.n = n; this.w = w; this.count = 0; this.strips = []; let at = 0;
    for (const g of w.guides) { const m0 = g.st[0].c.map(q => Math.round(q.ph / (2 * Math.PI)) * 2 * Math.PI), start = at; for (const z of g.st) { const p = g.path.at(z.s), nx = -Math.sin(p.dir), ny = Math.cos(p.dir); for (const s of [1, -1]) { data.push(p.x, p.y, s, nx, ny, g.path.width(z.s) / 2, z.c[0]?.h ?? 0, z.c[1]?.h ?? 0); for (let i = 0; i < n; i++) { const q = z.c[i]; q ? data.push(q.a[0], q.a[1], q.ph - m0[i], q.d) : data.push(0, 0, 0, 0); } at++; } } this.strips.push([start, at - start]); }
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    if (this.prog) gl.deleteProgram(this.prog); this.prog = gl.createProgram(); gl.attachShader(this.prog, sh(gl.VERTEX_SHADER, VS(n))); gl.attachShader(this.prog, sh(gl.FRAGMENT_SHADER, FS(n))); gl.linkProgram(this.prog); if (!gl.getProgramParameter(this.prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.prog));
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); if (this.buf) gl.deleteBuffer(this.buf); this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    const attr = (name, c, off) => { const l = gl.getAttribLocation(this.prog, name); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, size * 4, off * 4); }; attr('pos', 2, 0); attr('off', 1, 2); attr('meta', 4, 3); attr('heat', 1, 7); for (let i = 0; i < n; i++) attr('q' + i, 4, 8 + 4 * i);
  }
  /** v = { x, y, k } for the flat view, or { cam, z, k } with a matrix, drawn over what is there. phi: heater phase; amp: size of the light that enters; r: lap factor that goes with it. */
  draw(v, { front, osc, crest, dark, phi = 0, amp = 1, tint = [0, 0, 0] }) { if (!this.gl) return; /* no WebGL 2: the page goes on without the light */ const gl = this.gl, c = this.canvas; gl.viewport(0, 0, c.width, c.height); if (!v.cam) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } if (!this.prog) return; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(this.prog); gl.bindVertexArray(this.vao); const u = (n, ...a) => gl['uniform' + a.length + 'f'](gl.getUniformLocation(this.prog, n), ...a);
    const sx = 2 * v.k / c.clientWidth, sy = 2 * v.k / c.clientHeight; gl.uniformMatrix4fv(gl.getUniformLocation(this.prog, 'cam'), false, v.cam ?? [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, 1, 0, -v.x * sx, -v.y * sy, 0, 1]); u('z', v.z ?? 0); u('phi', phi); u('tint', ...tint); u('grow', Math.max(0.35, 2 / v.k)); u('wide', Math.max(0.16, 0.9 / v.k)); u('front', front); u('osc', osc); u('crest', crest); u('dark', dark ? 1 : 0); const w = this.w, r0 = w.r ?? [0, 0], r = [r0[0] * Math.cos(phi) + r0[1] * Math.sin(phi), r0[1] * Math.cos(phi) - r0[0] * Math.sin(phi)]; u('scale', (w.scale ?? 1) * amp); u('series', w.r ? w.lap : 0); u('lap', Math.hypot(...r), Math.atan2(r[1], r[0]), 1 - r[0], -r[1]); for (const [a, n] of this.strips) gl.drawArrays(gl.TRIANGLE_STRIP, a, n); }
}
