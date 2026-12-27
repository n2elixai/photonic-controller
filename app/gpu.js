// The solver of src/flat.js on the graphics card (WebGPU), and its picture.
export async function device() { const a = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); return a ? a.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: a.limits.maxStorageBufferBindingSize, maxBufferSize: a.limits.maxBufferSize } }) : null; }
const STEP = g => `
struct F { h: f32, x: f32, y: f32, d: f32 }
@group(0) @binding(0) var<storage, read_write> f: array<F>;
@group(0) @binding(1) var<storage, read> m: array<vec4f>;   // cx, cy, silicon, -
@group(0) @binding(2) var<storage, read> src: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> n: array<u32>;
const nx = ${g.nx}u; const ny = ${g.ny}u; const S = ${g.S}; const col = ${g.is}u; const per = ${g.per}u; const ramp = ${g.ramp}.0;
fn wave() -> vec2f { let e = select(0.5 - 0.5 * cos(3.14159265 * f32(n[0]) / ramp), 1.0, f32(n[0]) >= ramp); let a = 6.28318531 * f32(n[0] % per) / f32(per); return e * vec2f(cos(a), -sin(a)); }
@compute @workgroup_size(16, 8) fn magnetic(@builtin(global_invocation_id) p: vec3u) {
  if (p.x >= nx - 1u || p.y >= ny - 1u) { return; } let k = p.x + nx * p.y;
  var h = f[k].d * (f[k].h + S * (f[k + nx].x - f[k].x - f[k + 1u].y + f[k].y)); if (p.x + 1u == col) { h += dot(src[p.y].xy, wave()); } f[k].h = h; }
@compute @workgroup_size(16, 8) fn electric(@builtin(global_invocation_id) p: vec3u) {
  if (p.x == 0u || p.y == 0u || p.x >= nx || p.y >= ny) { return; } let k = p.x + nx * p.y; let h = f[k].h; let d = f[k].d;
  f[k].x = d * (f[k].x + m[k].x * (h - f[k - nx].h)); var y = d * (f[k].y - m[k].y * (h - f[k - 1u].h)); if (p.x == col) { y += m[k].y * dot(src[p.y].zw, wave()); } f[k].y = y; }
@compute @workgroup_size(1) fn tick() { n[0] = n[0] + 1u; }`;
const DRAW = g => `
struct F { h: f32, x: f32, y: f32, d: f32 }
struct V { box: vec4f, size: vec2f, dark: f32, gain: f32 }   // box = x, y, width, height in cells
@group(0) @binding(0) var<storage, read> f: array<F>; @group(0) @binding(1) var<storage, read> m: array<vec4f>; @group(0) @binding(2) var<uniform> v: V;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
fn at(p: vec2i) -> vec2f { let q = clamp(p, vec2i(0), vec2i(${g.nx - 1}, ${g.ny - 1})); let k = u32(q.x + ${g.nx} * q.y); return vec2f(f[k].h, m[k].z); }
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let q = vec2f(v.box.x + p.x / v.size.x * v.box.z, v.box.y + (1.0 - p.y / v.size.y) * v.box.w) - 0.5; let bg = select(vec3f(0.965, 0.973, 0.984), vec3f(0.043, 0.063, 0.102), v.dark > 0.5);
  if (q.x < -0.5 || q.y < -0.5 || q.x > ${g.nx - 1}.5 || q.y > ${g.ny - 1}.5) { return vec4f(bg, 1.0); }
  let i = vec2i(floor(q)); let t = q - floor(q); let s = mix(mix(at(i), at(i + vec2i(1, 0)), t.x), mix(at(i + vec2i(0, 1)), at(i + vec2i(1, 1)), t.x), t.y);
  let si = select(vec3f(0.80, 0.84, 0.90), vec3f(0.13, 0.18, 0.27), v.dark > 0.5); let base = mix(bg, si, s.y); let a = clamp(abs(s.x) * v.gain, 0.0, 1.0);
  let c = select(vec3f(0.10, 0.36, 0.86), vec3f(0.86, 0.17, 0.13), s.x > 0.0); let cd = select(vec3f(0.25, 0.62, 1.0), vec3f(1.0, 0.42, 0.25), s.x > 0.0);
  return vec4f(mix(base, select(c, cd, v.dark > 0.5), pow(a, 0.75)), 1.0); }`;
export class Flat {
  constructor(dev, g, canvas) {
    this.dev = dev; this.g = g; this.canvas = canvas; this.n = 0; const B = GPUBufferUsage, mk = (data, usage) => { const b = dev.createBuffer({ size: data.byteLength, usage: usage | B.COPY_DST }); dev.queue.writeBuffer(b, 0, data); return b; };
    const f = new Float32Array(4 * g.N), m = new Float32Array(4 * g.N); for (let k = 0; k < g.N; k++) { f[4 * k + 3] = g.damp[k]; m[4 * k] = g.cx[k]; m[4 * k + 1] = g.cy[k]; m[4 * k + 2] = g.si[k]; }
    this.f = mk(f, B.STORAGE | B.COPY_SRC); this.m = mk(m, B.STORAGE); this.src = mk(g.src, B.STORAGE); this.cnt = mk(new Uint32Array(4), B.STORAGE); this.view = mk(new Float32Array(8), B.UNIFORM); this.read = dev.createBuffer({ size: f.byteLength, usage: B.MAP_READ | B.COPY_DST });
    const mod = dev.createShaderModule({ code: STEP(g) }), S = GPUShaderStage.COMPUTE, layout = dev.createBindGroupLayout({ entries: ['storage', 'read-only-storage', 'read-only-storage', 'storage'].map((type, binding) => ({ binding, visibility: S, buffer: { type } })) }), pl = dev.createPipelineLayout({ bindGroupLayouts: [layout] });
    this.pipes = ['magnetic', 'electric', 'tick'].map(entryPoint => dev.createComputePipeline({ layout: pl, compute: { module: mod, entryPoint } })); this.group = dev.createBindGroup({ layout, entries: [this.f, this.m, this.src, this.cnt].map((buffer, binding) => ({ binding, resource: { buffer } })) });
    if (canvas) { const format = navigator.gpu.getPreferredCanvasFormat(); this.ctx = canvas.getContext('webgpu'); this.ctx.configure({ device: dev, format, alphaMode: 'opaque' }); const d = dev.createShaderModule({ code: DRAW(g) }); this.pic = dev.createRenderPipeline({ layout: 'auto', vertex: { module: d, entryPoint: 'vs' }, fragment: { module: d, entryPoint: 'fs', targets: [{ format }] } }); this.pg = dev.createBindGroup({ layout: this.pic.getBindGroupLayout(0), entries: [this.f, this.m, this.view].map((buffer, binding) => ({ binding, resource: { buffer } })) }); }
  }
  run(count) { const e = this.dev.createCommandEncoder(), p = e.beginComputePass(), X = Math.ceil(this.g.nx / 16), Y = Math.ceil(this.g.ny / 8); p.setBindGroup(0, this.group); for (let i = 0; i < count; i++) { p.setPipeline(this.pipes[0]); p.dispatchWorkgroups(X, Y); p.setPipeline(this.pipes[1]); p.dispatchWorkgroups(X, Y); p.setPipeline(this.pipes[2]); p.dispatchWorkgroups(1); } p.end(); this.dev.queue.submit([e.finish()]); this.n += count; }
  draw(box, dark, gain = 0.9) { this.dev.queue.writeBuffer(this.view, 0, new Float32Array([...box, this.canvas.width, this.canvas.height, dark ? 1 : 0, gain])); const e = this.dev.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: this.ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(this.pic); p.setBindGroup(0, this.pg); p.draw(3); p.end(); this.dev.queue.submit([e.finish()]); }
  async field() { const e = this.dev.createCommandEncoder(); e.copyBufferToBuffer(this.f, 0, this.read, 0, this.read.size); this.dev.queue.submit([e.finish()]); await this.read.mapAsync(GPUMapMode.READ); const a = new Float32Array(this.read.getMappedRange()), h = new Float32Array(this.g.N); for (let k = 0; k < h.length; k++) h[k] = a[4 * k]; this.read.unmap(); return h; }
  free() { for (const b of [this.f, this.m, this.src, this.cnt, this.view, this.read]) b.destroy(); }
}
