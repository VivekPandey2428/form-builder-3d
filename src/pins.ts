/* The pin screen: thousands of sprung pins drawn in one instanced WebGL2 call.
   Pins under a field square off into a block with the field printed on top.
   This only draws and reports pointer gestures; React owns the form itself. */
import type { FieldType } from './form';

export interface Block { id: string; type: FieldType; label: string; note: string; required: boolean; value: string; options: string[]; error: boolean; hidden: boolean; soft: boolean }
export type Mode = 'build' | 'fill' | 'export';
export interface Handlers { select(id: string): void; move(id: string, to: number): void }
interface Live extends Block { y: number; h: number; to: number; toH: number; gone: number }
type RGB = number[];

const phone = Math.min(innerWidth, screen.width) <= 860;
const C = phone ? 116 : 132, R = phone ? 138 : 158, N = C * R, MX = C / 2, MY = R / 2, S = R / 158;
const PW = Math.round(104 * S), PH = Math.round(140 * S), GAP = 2.6 * S, PX = phone ? 9 : 11; // form area in pins, and texture pixels per pin
const FONT = '"Anek Devanagari", system-ui, sans-serif';

const hex = (s: string): RGB => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255);
const THEMES = { // the portfolio's palettes
  build: { ink: '#ffffff', ground: '#241f52', low: '#40388c', high: '#8f84ff', high2: '#ffe01b', accent: '#ffe01b', on: '#241f52' },
  fill: { ink: '#ffffff', ground: '#00414d', low: '#007382', high: '#ffffff', high2: '#7fe9da', accent: '#ff3f86', on: '#2b0012' },
  export: { ink: '#2e1300', ground: '#ffb01f', low: '#ffc64f', high: '#ffffff', high2: '#ff7a45', accent: '#c40f4d', on: '#ffffff' },
};
const LOOKS = { build: { pitch: 1.0, yaw: -.22 }, fill: { pitch: 1.1, yaw: -.14 }, export: { pitch: .9, yaw: -.32 } };
const COLOURS = ['ground', 'low', 'high', 'high2', 'accent'] as const;

const POOL = `uniform vec3 ground,low; uniform vec4 pool;
vec3 bg(){vec2 d=(gl_FragCoord.xy/pool.zw*2.-1.-pool.xy)*vec2(pool.z/pool.w,max(1.,1.6*pool.w/pool.z))*.8;float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);return mix(ground,low,.8*exp(-dot(d,d)*1.3))+(n-.5)*.008;}`;
const VS = `#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec4 a; layout(location=1) in vec3 n;
uniform sampler2D tex; uniform vec3 cam,rt,up,fw,L; uniform vec4 lens;
out vec3 vn,vw; out vec4 vs; out vec2 ex; const ivec2 S=ivec2(${C},${R});
float hAt(vec2 p){ivec2 q=ivec2(floor(p+vec2(S)*.5+.5));if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,S)))return 0.;return texelFetch(tex,q,0).r;}
void main(){
  ivec2 q=ivec2(gl_InstanceID%S.x,gl_InstanceID/S.x); vec4 d=texelFetch(tex,q,0); float k=smoothstep(0.,1.,d.b);
  vec2 o=vec2(q)-vec2(S)*.5, u=a.xy/max(length(a.xy),1e-4);
  vec2 xz=a.xy*mix(1.,1.142/max(max(abs(u.x),abs(u.y)),.1),k);             // round pin to square tile
  vec3 w=vec3(o.x+xz.x, mix(d.r+a.z*(1.-k),-1.6,a.w), o.y+xz.y);
  float sh=0.; for(int i=1;i<=8;i++){float s=float(i)*1.2; sh=max(sh,smoothstep(.2,2.2,hAt(o+L.xz*s)-(w.y+L.y*s)));}
  float nb=(hAt(o+vec2(1,0))+hAt(o-vec2(1,0))+hAt(o+vec2(0,1))+hAt(o-vec2(0,1)))*.25;
  float ao=1.-clamp((nb-w.y)*.2,0.,.6), e=length(o/(vec2(S)*.5));
  vs=vec4(sh,ao,smoothstep(.66,1.,e)*(1.-k),d.g); ex=vec2(k,(o.x*.75+o.y)/float(S.x)+.5);
  vn=n.y>.4?normalize(mix(n,vec3(0,1,0),k)):n; vw=w;
  vec3 p=w-cam; float z=dot(p,fw);
  gl_Position=vec4(dot(p,rt)*lens.x+lens.z*z, dot(p,up)*lens.y+lens.w*z, (z*2010.-40000.)/1990., z);
}`;
const FS = `#version 300 es
precision highp float; in vec3 vn,vw; in vec4 vs; in vec2 ex; out vec4 o;
uniform vec3 L,cam,high,high2,accent; uniform sampler2D doc; ${POOL}
void main(){
  vec3 n=normalize(vn), v=normalize(cam-vw); float hh=vw.y/${S.toFixed(3)};
  vec3 b=mix(low,mix(high,high2,smoothstep(.2,.85,ex.y)),smoothstep(.8,6.,hh)); b=mix(b,accent,vs.w*smoothstep(.5,2.5,hh)*(1.-ex.x));
  vec2 uv=vw.xz/vec2(${PW}.,${PH}.)+.5; vec3 ink=texture(doc,clamp(uv,0.,1.)).rgb;
  b=mix(b,n.y>.5?ink:mix(mix(low,vec3(1),.5),accent,min(vs.w*1.2,1.)),ex.x);
  float d=max(dot(n,L),0.)*(1.-.75*vs.x), lit=clamp((.52+.7*d)*vs.y,0.,1.08);
  vec3 c=mix(b*mix(mix(ground,low,.35)*.75,mix(vec3(.55),low,.35),ex.x*.8),b,smoothstep(0.,1.,lit)*1.03);
  c+=(mix(high2,vec3(1),.4)*pow(1.-max(dot(n,v),0.),3.)*.16*vs.y+pow(max(dot(n,normalize(L+v)),0.),60.)*.42*(1.-vs.x))*(1.-ex.x);
  o=vec4(mix(c,bg(),vs.z),1);
}`;
const BV = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
const BF = `#version 300 es
precision highp float; out vec4 o; ${POOL} void main(){o=vec4(bg(),1);}`;

type Uniforms = Record<string, WebGLUniformLocation | null>;

export class PinForm {
  readonly ready: boolean;
  private gl: WebGL2RenderingContext | null;
  private H = new Float32Array(N); private V = new Float32Array(N); private A = new Float32Array(N); private P = new Float32Array(N); private tex = new Float32Array(N * 4);
  private plus = new Float32Array(N); private rows = new Int16Array(R);
  private blocks: Live[] = []; private mode: Mode = 'build'; private active = ''; private paused = false;
  private gap = -1; private drag: { id: string; off: number; z: number; moved: boolean; x: number; y: number } | null = null;
  private art = document.createElement('canvas'); private g: CanvasRenderingContext2D | null; private dirty = true;
  private prog!: WebGLProgram; private back!: WebGLProgram; private U!: Uniforms; private UB!: Uniforms; private count = 0; private docTex!: WebGLTexture;
  private eye = { pitch: 1, yaw: -.26, D: 0, x: .46, y: 0 }; private now = Object.fromEntries(COLOURS.map(k => [k, hex(THEMES.build[k])])) as Record<(typeof COLOURS)[number], RGB>;
  private view: { cam: RGB; fw: RGB; rt: RGB; up: RGB; fx: number; fy: number; x: number; y: number } | null = null;
  private mouse = { x: 0, z: 0, on: 0, want: 0, nx: 0, ny: 0 }; private ripple: { x: number; z: number; t: number } | null = null;
  private clock = 0; private prev = 0; private raf = 0; private slow = 0; private dpr = Math.min(devicePixelRatio || 1, 2); private off = new AbortController();

  constructor(private canvas: HTMLCanvasElement, private on: () => Handlers) {
    this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.art.width = PW * PX; this.art.height = PH * PX; this.g = this.art.getContext('2d');
    const bar = Math.round(6 * S), arm = Math.round(20 * S); // a plus sign, shown while the form is empty
    for (let i = 0; i < N; i++) { const x = Math.abs((i % C) - MX), z = Math.abs(Math.floor(i / C) - MY); if ((x < bar && z < arm) || (z < bar && x < arm)) this.plus[i] = 8 * S; }
    try { if (!this.gl || !this.g) throw Error('WebGL2 is not available'); this.init(this.gl); this.ready = true; } catch (e) { if (this.gl) console.warn(e); this.ready = false; }
    this.theme(); if (this.ready) this.listen();
  }

  /** Give the engine the current form. Everything else (sliding, rising, sinking) follows from it. */
  set(blocks: Block[], mode: Mode, active: string) {
    if (mode !== this.mode) { this.mode = mode; this.theme(); }
    this.active = active;
    const old = new Map(this.blocks.map(b => [b.id, b]));
    const next = blocks.map<Live>(b => { const o = old.get(b.id); old.delete(b.id); return { ...b, y: o?.y ?? NaN, h: o?.h ?? NaN, to: 0, toH: 0, gone: 0 }; });
    for (const o of old.values()) if (o.gone < 1 && !Number.isNaN(o.y)) next.push({ ...o, hidden: true, gone: o.gone || .001 }); // let removed blocks sink
    this.blocks = next; this.dirty = true; this.layout(); this.wake();
  }
  setPaused(v: boolean) { this.paused = v; this.wake(); }
  celebrate() { this.ripple = { x: 0, z: 0, t: this.clock }; }
  /** Where a new field would land for a pointer at this spot, or -1 if it is not over the form. */
  hoverGap(px: number, py: number): number {
    const p = this.pick(px, py), over = p && Math.abs(p.x) < PW / 2 + 6 && Math.abs(p.z) < PH / 2 + 8;
    const at = over ? this.indexAt(p.z) : -1; if (at !== this.gap) { this.gap = at; this.layout(); this.wake(); } return at;
  }
  clearGap() { this.gap = -1; this.layout(); this.wake(); }
  dispose() { this.off.abort(); cancelAnimationFrame(this.raf); this.raf = -1; }

  /* ---------- Layout: visible blocks share the height and slide to their places ---------- */
  private shownBlocks() { return this.blocks.filter(b => !b.hidden); }
  private indexAt(z: number) { const list = this.shownBlocks().filter(b => b.id !== this.drag?.id); let i = 0; for (const b of list) if (z > b.to + b.toH / 2) i++; return i; }
  private layout() {
    let list = this.shownBlocks(); const d = this.drag;
    if (d?.moved) { const me = list.find(b => b.id === d.id); if (me) { list = list.filter(b => b !== me); list.splice(this.indexAt(d.z), 0, me); } }
    const n = list.length + (this.gap >= 0 ? 1 : 0), h = Math.min(17 * S, (PH - GAP * (n - 1)) / Math.max(n, 1)); let y = -(n * h + (n - 1) * GAP) / 2;
    list.forEach((b, i) => { if (i === this.gap) y += h + GAP; b.to = y; b.toH = h; if (Number.isNaN(b.y)) { b.y = y; b.h = h; } y += h + GAP; });
    for (const b of this.blocks) if (Number.isNaN(b.y)) { b.y = b.to = 0; b.h = b.toH = h; }
  }
  private slide(dt: number, snap = false) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 13); let moving = false;
    for (const b of this.blocks) {
      if (b.gone) b.gone += dt * 2.2;
      const held = this.drag?.moved && this.drag.id === b.id, to = held ? this.drag!.z - this.drag!.off : b.to;
      if (!b.hidden || held) { const dy = to - b.y, dh = b.toH - b.h; if (Math.abs(dy) + Math.abs(dh) > .01) moving = true; b.y += dy * (held ? 1 : k); b.h += dh * k; }
    }
    const keep = this.blocks.filter(b => b.gone < 1 && !(snap && b.gone)); if (keep.length !== this.blocks.length) this.blocks = keep;
    if (moving) this.dirty = true;
  }

  /* ---------- Pins ---------- */
  private step(dt: number, snap = false) {
    const { H, V, A, P, tex, rows, mouse } = this, B = this.blocks, half = PW / 2, empty = !this.shownBlocks().length && this.gap < 0;
    rows.fill(-1); B.forEach((b, i) => { for (let r = Math.max(0, Math.ceil(b.y + MY)); r < Math.min(R, b.y + b.h + MY); r++) if (!b.hidden || rows[r] < 0) rows[r] = i; });
    const held = this.drag?.moved ? B.findIndex(b => b.id === this.drag!.id) : -1; if (held >= 0) { const b = B[held]; for (let r = Math.max(0, Math.ceil(b.y + MY)); r < Math.min(R, b.y + b.h + MY); r++) rows[r] = held; }
    mouse.on += (mouse.want - mouse.on) * Math.min(1, dt * 6); const rt = this.ripple ? this.clock - this.ripple.t : 9;
    for (let r = 0, i = 0; r < R; r++) {
      const z = r - MY, bi = rows[r], b = bi < 0 ? null : B[bi], fy = b ? (z + .5 - b.y) / b.h : 0;
      for (let c = 0; c < C; c++, i++) {
        const x = c - MX, on = b && !b.hidden && x >= -half && x < half - .5; let t = 0, a = 0;
        if (on) {
          const lit = b.id === this.active || bi === held;
          t = (bi === held ? 11 : lit ? 7 : b.soft ? 2.2 : 4) * S; a = lit ? 1 : 0;
          if (b.type === 'checkbox') { if (x < -half + b.h * .72 && x > -half + b.h * .24 && fy > .26 && fy < .74) t += b.value ? 1.4 * S : -1.4 * S; }
          else if (fy > .46 && fy < .88 && x > -half + 4 * S && x < half - 4.5 * S) t -= 1.3 * S; // the answer sits in a shallow tray
        } else {
          if (empty) { t = this.plus[i]; a = t ? 1 : 0; }
          t += .3 * Math.sin(c * .16 + this.clock * 1.1) * Math.cos(r * .19 - this.clock * .8);
          if (mouse.on > .01) { const dx = x - mouse.x, dz = z - mouse.z, d2 = dx * dx + dz * dz; if (d2 < 420) t += 2.6 * mouse.on * Math.exp(-d2 / 70); }
        }
        if (rt < 2.2) { const q = this.ripple!, d = Math.hypot(x - q.x, z - q.z) - rt * 62; if (d > -14 && d < 14) t += 4.5 * Math.exp(-d * d / 24) * (1 - rt / 2.2); }
        if (snap) { H[i] = t; V[i] = 0; A[i] = a; P[i] = on ? 1 : 0; }
        else { V[i] += ((t - H[i]) * 170 - V[i] * 18) * dt; H[i] += V[i] * dt; A[i] += (a - A[i]) * Math.min(1, dt * 12); P[i] += ((on ? 1 : 0) - P[i]) * Math.min(1, dt * 22); }
        const q = i * 4; tex[q] = H[i]; tex[q + 1] = A[i]; tex[q + 2] = P[i];
      }
    }
  }

  /* ---------- The artwork printed on the blocks ---------- */
  private print() {
    const g = this.g!, t = THEMES[this.mode], W = this.art.width; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, this.art.height); g.textBaseline = 'middle';
    const fit = (s: string, w: number) => { if (g.measureText(s).width <= w) return s; let n = s.length; while (n && g.measureText(s.slice(0, n) + '…').width > w) n--; return s.slice(0, n) + '…'; };
    const order = this.drag ? [...this.blocks].sort((a, b) => Number(a.id === this.drag!.id) - Number(b.id === this.drag!.id)) : this.blocks;
    for (const b of order) {
      if (b.hidden) continue; const y = (b.y + PH / 2) * PX, h = b.h * PX, lit = b.id === this.active || this.drag?.id === b.id, pad = 5.5 * S * PX;
      const face = lit ? t.accent : '#ffffff', ink = lit ? t.on : '#17212b', soft = lit ? t.on : '#566270'; g.fillStyle = face; g.fillRect(0, y - PX, W, h + PX * 2);
      if (b.error) { g.fillStyle = lit ? t.on : '#c40f3c'; g.fillRect(0, y - PX, 1.6 * S * PX, h + PX * 2); }
      if (b.type === 'checkbox') {
        const s = h * .48, x = h * .24, cy = y + h / 2; g.lineWidth = PX * .35; g.strokeStyle = ink; g.strokeRect(x, cy - s / 2, s, s);
        if (b.value) { g.lineWidth = PX * .9; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + s * .24, cy + s * .04); g.lineTo(x + s * .43, cy + s * .24); g.lineTo(x + s * .78, cy - s * .22); g.stroke(); }
        g.fillStyle = ink; g.font = `600 ${h * .25}px ${FONT}`; g.fillText(fit(b.label + (b.required ? ' *' : ''), W - h - pad), h * .92, cy + h * .02); continue;
      }
      g.font = `700 ${h * .25}px ${FONT}`; g.fillStyle = ink; let note = 0;
      if (b.note) { g.font = `500 ${h * .19}px ${FONT}`; const s = fit(b.note, W * .5); note = g.measureText(s).width + pad; g.fillStyle = soft; g.textAlign = 'right'; g.fillText(s, W - pad, y + h * .27); g.textAlign = 'left'; g.font = `700 ${h * .25}px ${FONT}`; g.fillStyle = ink; }
      g.fillText(fit(b.label + (b.required ? ' *' : ''), W - pad * 2 - note), pad, y + h * .27);
      g.fillStyle = lit ? '#ffffff' : '#e9edf2'; g.fillRect(4 * S * PX, y + h * .46, W - 8.5 * S * PX, h * .42);
      const cy = y + h * .685, w = W - pad * 2 - 2 * PX; g.font = `500 ${h * .22}px ${FONT}`;
      if (b.type === 'choice') {
        let x = pad + PX; for (const o of b.options) { const s = o || '…', cw = g.measureText(s).width + h * .24; if (x + cw > W - pad) { g.fillStyle = '#17212b'; g.fillText('…', x, cy); break; }
          const picked = b.value !== '' && o === b.value; g.fillStyle = picked ? '#17212b' : lit ? '#e3e8ee' : '#ffffff'; g.beginPath(); g.roundRect(x, y + h * .52, cw, h * .3, h * .15); g.fill(); g.fillStyle = picked ? '#ffffff' : '#17212b'; g.fillText(s, x + h * .12, cy + h * .01); x += cw + h * .1; }
      } else {
        const blank = { text: '', email: 'name@example.com', phone: '+91', number: '0', date: 'DD / MM / YYYY', file: 'Choose a file', checkbox: '' }[b.type], v = b.type === 'date' && b.value ? b.value.split('-').reverse().join(' / ') : b.value;
        g.fillStyle = v ? '#17212b' : '#6a7683'; g.fillText(fit(v || blank, w), pad + PX, cy);
      }
    }
    const gl = this.gl!; gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.art); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE0); this.dirty = false;
  }

  /* ---------- WebGL ---------- */
  private init(gl: WebGL2RenderingContext) {
    const shader = (type: number, src: string) => { const x = gl.createShader(type)!; gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x) ?? 'shader'); return x; };
    const link = (a: string, b: string) => { const p = gl.createProgram()!; gl.attachShader(p, shader(gl.VERTEX_SHADER, a)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, b)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) ?? 'program'); return p; };
    const locate = (p: WebGLProgram) => { const u: Uniforms = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const name = gl.getActiveUniform(p, i)!.name; u[name] = gl.getUniformLocation(p, name); } return u; };
    this.prog = link(VS, FS); this.back = link(BV, BF); this.U = locate(this.prog); this.UB = locate(this.back); gl.useProgram(this.prog);
    const profile = [[0, 0, 0, 0, 1], [.27, -.07, 0, .45, .9], [.44, -.4, 0, .8, .6], [.44, -.4, 0, 1, 0], [.44, -.4, 1, 1, 0]], seg = 16, vtx: number[] = [], idx: number[] = [];
    for (const [r, y, k, nr, ny] of profile) for (let s = 0; s < seg; s++) { const t = s / seg * Math.PI * 2, x = Math.cos(t), z = Math.sin(t), m = Math.hypot(nr, ny), q = Math.max(r, .0001); vtx.push(x * q, z * q, y, k, x * nr / m, ny / m, z * nr / m); }
    for (const j of [0, 1, 3]) for (let s = 0; s < seg; s++) { const a = j * seg + s, b = j * seg + (s + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg); }
    this.count = idx.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vtx), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
    this.docTex = gl.createTexture()!; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.docTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, C, R, 0, gl.RGBA, gl.FLOAT, this.tex);
    gl.uniform1i(this.U.tex, 0); gl.uniform1i(this.U.doc, 1); gl.enable(gl.DEPTH_TEST); const l = [-.55, .72, -.42], m = Math.hypot(...l); gl.uniform3fv(this.U.L, l.map(v => v / m)); this.dirty = true;
  }
  private theme() {
    const t = THEMES[this.mode], s = document.documentElement.style; s.setProperty('--ink', t.ink); s.setProperty('--accent', t.accent); s.setProperty('--on-accent', t.on);
    if (!this.ready || this.paused) s.setProperty('--ground', t.ground); document.querySelector<HTMLMetaElement>('meta[name=theme-color]')?.setAttribute('content', t.ground); this.dirty = true;
  }
  private render(dt: number, snap = false) {
    const { gl, canvas, eye, now, mouse, U, UB } = this; if (!gl) return;
    const w = canvas.clientWidth, h = canvas.clientHeight, W = Math.round(w * this.dpr), Hh = Math.round(h * this.dpr); if (!w || !h) return;
    if (canvas.width !== W || canvas.height !== Hh) { canvas.width = W; canvas.height = Hh; gl.viewport(0, 0, W, Hh); }
    if (this.dirty) this.print();
    const narrow = w <= 860, k = snap || !eye.D ? 1 : 1 - Math.exp(-dt * 2.8), L = LOOKS[this.mode], fy = 1 / Math.tan(.26), fx = fy / (w / h);
    const to = { pitch: L.pitch, yaw: L.yaw * (narrow ? .6 : 1), x: narrow ? 0 : .46, y: narrow ? .47 : -.03, D: Math.max((PH * Math.sin(L.pitch) + 12) * fy / 2 / (narrow ? .38 : .75), (PW + 6) * fx / 2 / (narrow ? .84 : .41)) };
    for (const p of ['pitch', 'yaw', 'x', 'y', 'D'] as const) eye[p] += (to[p] - eye[p]) * k;
    const kc = snap ? 1 : 1 - Math.exp(-dt * 7); let shifting = snap;
    for (const p of COLOURS) hex(THEMES[this.mode][p]).forEach((v, i) => { if (Math.abs(v - now[p][i]) > .002) shifting = true; now[p][i] += (v - now[p][i]) * kc; });
    if (shifting) document.documentElement.style.setProperty('--ground', `rgb(${now.ground.map(v => Math.round(v * 255)).join(' ')})`);
    const calm = this.drag ? 0 : .6, yaw = eye.yaw + mouse.nx * .07 * calm, pitch = eye.pitch - mouse.ny * .05 * calm, sp = Math.sin(pitch), cp = Math.cos(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw), D = eye.D;
    const cam = [D * sy * cp, D * sp, D * cy * cp], fw = [-sy * cp, -sp, -cy * cp], rt = [cy, 0, -sy], up = [-sy * sp, cp, -cy * sp]; this.view = { cam, fw, rt, up, fx, fy, x: eye.x, y: eye.y };
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(this.back); gl.disable(gl.DEPTH_TEST); gl.uniform3fv(UB.ground, now.ground); gl.uniform3fv(UB.low, now.low); gl.uniform4f(UB.pool, eye.x, eye.y, W, Hh); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(this.prog); gl.enable(gl.DEPTH_TEST); gl.uniform4f(U.pool, eye.x, eye.y, W, Hh); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, C, R, gl.RGBA, gl.FLOAT, this.tex);
    gl.uniform3fv(U.cam, cam); gl.uniform3fv(U.fw, fw); gl.uniform3fv(U.rt, rt); gl.uniform3fv(U.up, up); gl.uniform4f(U.lens, fx, fy, eye.x, eye.y); for (const p of COLOURS) gl.uniform3fv(U[p], now[p]);
    gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, N);
  }
  private frame = (ms: number) => {
    if (this.raf < 0) return; this.raf = 0; const real = (ms - this.prev) / 1000, dt = Math.min(real, .034); this.prev = ms; if (this.paused || document.hidden) return;
    this.clock += dt; this.slide(dt); this.step(dt / 2); this.step(dt / 2); this.render(dt);
    if (real < .2) this.slow = real > .026 ? this.slow + 1 : Math.max(0, this.slow - 1); if (this.slow > 50 && this.dpr > 1) { this.dpr = Math.max(1, this.dpr - .5); this.slow = 0; }
    this.raf = requestAnimationFrame(this.frame);
  };
  private wake() {
    if (!this.ready || this.raf < 0) return;
    if (this.paused) { this.slide(0, true); this.step(0, true); this.render(0, true); } else if (!this.raf) { this.prev = performance.now(); this.raf = requestAnimationFrame(this.frame); }
  }

  /* ---------- Pointer ---------- */
  private pick(px: number, py: number) {
    const v = this.view; if (!v) return null; const a = (px / innerWidth * 2 - 1 - v.x) / v.fx, b = (1 - py / innerHeight * 2 - v.y) / v.fy, d = v.fw.map((f, i) => f + v.rt[i] * a + v.up[i] * b);
    if (d[1] >= 0) return null; const t = (4 * S - v.cam[1]) / d[1]; return { x: v.cam[0] + d[0] * t, z: v.cam[2] + d[2] * t };
  }
  private blockAt(px: number, py: number) { const p = this.pick(px, py); return p && Math.abs(p.x) < PW / 2 ? { p, b: this.shownBlocks().find(b => p.z >= b.y && p.z <= b.y + b.h) } : null; }
  private listen() {
    const o = { signal: this.off.signal }, cv = this.canvas;
    cv.addEventListener('pointerdown', e => {
      if (e.button) return; const at = this.blockAt(e.clientX, e.clientY);
      if (!at?.b) { const p = this.pick(e.clientX, e.clientY); if (p) this.ripple = { ...p, t: this.clock }; return; }
      this.on().select(at.b.id); if (this.mode !== 'build') return;
      this.drag = { id: at.b.id, off: at.p.z - at.b.y, z: at.p.z, moved: false, x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId);
    }, o);
    cv.addEventListener('pointermove', e => {
      const d = this.drag; if (!d) { cv.style.cursor = this.mode !== 'export' && this.blockAt(e.clientX, e.clientY)?.b ? (this.mode === 'build' ? 'grab' : 'pointer') : ''; return; }
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return; const p = this.pick(e.clientX, e.clientY); if (!p) return;
      d.moved = true; d.z = Math.max(-PH / 2, Math.min(PH / 2, p.z)); cv.style.cursor = 'grabbing'; this.dirty = true; this.layout(); this.wake();
    }, o);
    const drop = (keep: boolean) => { const d = this.drag; if (!d) return; const to = this.indexAt(d.z); this.drag = null; cv.style.cursor = ''; this.dirty = true; if (d.moved && keep) this.on().move(d.id, to); this.layout(); this.wake(); };
    cv.addEventListener('pointerup', () => drop(true), o); cv.addEventListener('pointercancel', () => drop(false), o); addEventListener('keydown', e => { if (e.key === 'Escape') drop(false); }, o);
    addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; this.mouse.nx = e.clientX / innerWidth * 2 - 1; this.mouse.ny = e.clientY / innerHeight * 2 - 1; const p = this.pick(e.clientX, e.clientY); this.mouse.want = p && !this.drag ? 1 : 0; if (p) { this.mouse.x = p.x; this.mouse.z = p.z; } }, { ...o, passive: true });
    document.documentElement.addEventListener('pointerleave', () => { this.mouse.want = 0; }, o);
    addEventListener('resize', () => this.wake(), o); document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); }, o);
    document.fonts?.ready.then(() => { this.dirty = true; this.wake(); });
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(this.raf); this.raf = 0; }, o); cv.addEventListener('webglcontextrestored', () => { this.init(this.gl!); this.canvas.width = 0; this.wake(); }, o);
  }
}
