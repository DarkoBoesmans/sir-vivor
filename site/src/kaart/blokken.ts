import { WORTEL } from '../lib/adres';
import { hoeken, naarScherm, type Blik } from './camera';
import type { Bouwsel } from './bouwer';

type Index = { v: string; tegels: [number, number, number, number, string][] };
interface Tegel { x: number; z: number; y0: number; y1: number; v: string; staat: 'nee' | 'bezig' | 'klaar' | 'fout'; vao?: WebGLVertexArrayObject; buf?: WebGLBuffer; vlakken: number; hoogte?: Int16Array; gezien: number }
const MAX_TEGELS = 90, LAADT = 4;

const VS = `#version 300 es
layout(location=0) in vec3 plek; layout(location=1) in float laag; layout(location=2) in vec2 uv; layout(location=3) in vec4 kleur;
uniform vec3 weg; uniform vec4 hoek; uniform vec2 schaal; out vec3 t; out vec3 k;
void main(){ vec3 p = plek/64. + weg; float rx = p.x*hoek.x - p.z*hoek.y, rz = p.x*hoek.y + p.z*hoek.x;
 gl_Position = vec4(rx*schaal.x, -(rz*hoek.z - p.y*hoek.w)*schaal.y, -(rz*hoek.w + p.y*hoek.z)/1500., 1.); t = vec3(uv/128., laag); k = kleur.rgb; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DArray; uniform sampler2DArray beeld; uniform float zicht; in vec3 t; in vec3 k; out vec4 uit;
void main(){ vec4 c = texture(beeld, vec3(t.xy, floor(t.z+.5))); if (c.a < .35) discard; uit = vec4(min(c.rgb*k*1.14, 1.)*zicht, zicht); }`;

/** Tekent de wereld in blokken. Eén exemplaar per bezoek, zodat verversen niets opnieuw laadt. */
export class Blokken {
  readonly doek = document.createElement('canvas');
  private gl: WebGL2RenderingContext;
  private prog!: WebGLProgram; private plek: Record<string, WebGLUniformLocation> = {};
  private tegels = new Map<string, Tegel>();
  private werkers: Worker[] = []; private beurt = 0; private bezig = 0; private tik = 0; private versie = '';
  private klaar = false; kapot = false;
  opNieuw: () => void = () => {};

  static maak(): Blokken | null {
    try { return new Blokken(); } catch { return null; } // geen WebGL 2: de platte kaart blijft werken
  }
  private constructor() {
    const gl = this.doek.getContext('webgl2', { antialias: true, premultipliedAlpha: true });
    if (!gl || typeof DecompressionStream === 'undefined') throw new Error('geen WebGL 2');
    this.gl = gl;
    this.doek.className = 'c-kaart__blokken';
    this.doek.setAttribute('aria-hidden', 'true');
    this.doek.addEventListener('webglcontextlost', () => { this.kapot = true; this.doek.remove(); this.opNieuw(); });
    const prog = (this.prog = gl.createProgram());
    for (const [soort, bron] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
      const s = gl.createShader(soort)!;
      gl.shaderSource(s, bron); gl.compileShader(s); gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'shader');
    for (const n of ['weg', 'hoek', 'schaal', 'zicht']) this.plek[n] = gl.getUniformLocation(prog, n)!;
    // vaste volgorde van driehoeken, gedeeld door alle tegels
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE);
  }

  /** Haalt de lijst met tegels op; enkel gewijzigde tegels worden opnieuw geladen. */
  async ververs() {
    const r = await fetch(`${WORTEL}data/blokken.json`, { cache: 'no-cache' });
    if (!r.ok) return;
    const index = (await r.json()) as Index;
    if (index.v !== this.versie) {
      this.versie = index.v;
      for (const w of this.werkers) w.terminate();
      for (const t of this.tegels.values()) this.leeg(t);
      this.tegels.clear(); this.bezig = 0;
      this.werkers = Array.from({ length: 2 }, () => {
        const w = new Worker(new URL('./bouwer.worker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (e: MessageEvent<Bouwsel & { id: string; fout?: boolean }>) => this.ontvang(e.data);
        w.postMessage({ modellen: `${WORTEL}data/blokmodellen.json?v=${index.v}` });
        return w;
      });
      await this.texturen(`${WORTEL}data/bloktexturen.png?v=${index.v}`);
    }
    const nu = new Set<string>();
    for (const [x, z, y0, y1, v] of index.tegels) {
      const id = `${x}.${z}`, oud = this.tegels.get(id);
      nu.add(id);
      if (oud?.v === v) continue;
      if (oud) Object.assign(oud, { y0, y1, v, staat: oud.staat === 'bezig' ? 'bezig' : 'nee' }); // oude blokken blijven staan tot de nieuwe er zijn
      else this.tegels.set(id, { x, z, y0, y1, v, staat: 'nee', vlakken: 0, gezien: 0 });
    }
    for (const [id, t] of this.tegels) if (!nu.has(id)) { this.leeg(t); this.tegels.delete(id); }
    this.klaar = true;
    this.opNieuw();
  }

  private async texturen(url: string) {
    const b = new Image();
    b.src = url;
    await b.decode();
    const { gl } = this, n = b.naturalHeight / 16, c = new OffscreenCanvas(16, b.naturalHeight).getContext('2d', { willReadFrequently: true })!;
    c.drawImage(b, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, 16, 16, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(c.getImageData(0, 0, 16, b.naturalHeight).data.buffer));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    for (const as of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, as, gl.CLAMP_TO_EDGE);
  }

  private leeg(t: Tegel) { if (t.vao) { this.gl.deleteVertexArray(t.vao); this.gl.deleteBuffer(t.buf!); } t.vao = undefined; t.vlakken = 0; }

  private punten = 0; private volgorde: WebGLBuffer | null = null;
  private driehoeken(vlakken: number) {
    const { gl } = this;
    if (vlakken > this.punten) {
      this.punten = Math.ceil(vlakken * 1.5);
      const i = new Uint32Array(this.punten * 6);
      for (let q = 0; q < this.punten; q++) i.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
      this.volgorde ??= gl.createBuffer();
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.volgorde);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW);
    }
  }

  private ontvang(b: Bouwsel & { id: string; fout?: boolean }) {
    this.bezig--;
    const t = this.tegels.get(b.id), { gl } = this;
    if (t && b.fout) t.staat = 'fout';
    else if (t) {
      this.leeg(t);
      this.driehoeken(b.vlakken);
      t.vao = gl.createVertexArray(); t.buf = gl.createBuffer(); t.vlakken = b.vlakken; t.hoogte = b.hoogte; t.staat = 'klaar';
      gl.bindVertexArray(t.vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.volgorde);
      gl.bindBuffer(gl.ARRAY_BUFFER, t.buf);
      gl.bufferData(gl.ARRAY_BUFFER, b.punten, gl.STATIC_DRAW);
      for (const [i, n, soort, norm, plek] of [[0, 3, gl.SHORT, false, 0], [1, 1, gl.SHORT, false, 6], [2, 2, gl.UNSIGNED_BYTE, false, 8], [3, 4, gl.UNSIGNED_BYTE, true, 12]] as const) {
        gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, soort, norm, 16, plek);
      }
      gl.bindVertexArray(null);
    }
    this.opNieuw();
  }

  /** Hoogte van de grond, als die plek al geladen is. */
  hoogte(x: number, z: number): number | null {
    x = Math.floor(x); z = Math.floor(z);
    const h = this.tegels.get(`${x >> 6}.${z >> 6}`)?.hoogte?.[(z & 63) * 64 + (x & 63)];
    return h === undefined || h < -100 ? null : h;
  }

  /** Tekent wat in beeld is en laadt de rest bij, dichtstbij eerst. */
  teken(b: Blik, w: number, h: number, dpr: number, zicht: number) {
    const { gl, doek } = this;
    if (doek.width !== Math.round(w * dpr) || doek.height !== Math.round(h * dpr)) { doek.width = Math.round(w * dpr); doek.height = Math.round(h * dpr); }
    gl.viewport(0, 0, doek.width, doek.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!this.klaar) return;
    const k = hoeken(b), wacht: [number, Tegel][] = [];
    this.tik++;
    gl.useProgram(this.prog);
    gl.uniform4f(this.plek.hoek!, k.c, k.n, k.sp, k.cp);
    gl.uniform2f(this.plek.schaal!, (2 * b.s) / w, (2 * b.s) / h);
    gl.uniform1f(this.plek.zicht!, zicht);
    for (const t of this.tegels.values()) {
      const [mx, my] = naarScherm(b, t.x * 64 + 32, (t.y0 + t.y1) / 2, t.z * 64 + 32);
      const rx = 32 * (Math.abs(k.c) + Math.abs(k.n)) * b.s, ry = (32 * (Math.abs(k.c) + Math.abs(k.n)) * k.sp + ((t.y1 - t.y0) / 2) * k.cp) * b.s;
      if (Math.abs(mx) - rx > w / 2 || Math.abs(my) - ry > h / 2) {
        // net buiten beeld alvast laden, zodat draaien geen gaten toont
        if (k.t === 1 && t.staat === 'nee' && Math.hypot(t.x * 64 + 32 - b.cx, t.z * 64 + 32 - b.cz) < Math.hypot(w / 2, h / 2 / k.sp) / b.s + 46) { t.gezien = this.tik; wacht.push([1e6 + Math.hypot(mx, my), t]); }
        continue;
      }
      t.gezien = this.tik;
      if (t.staat === 'nee') wacht.push([Math.hypot(mx, my), t]);
      if (!t.vao) continue;
      gl.uniform3f(this.plek.weg!, t.x * 64 - b.cx, -64 - b.cy, t.z * 64 - b.cz);
      gl.bindVertexArray(t.vao);
      gl.drawElements(gl.TRIANGLES, t.vlakken * 6, gl.UNSIGNED_INT, 0);
    }
    wacht.sort((p, q) => p[0] - q[0]);
    for (const [, t] of wacht) {
      if (this.bezig >= LAADT) break;
      this.bezig++; t.staat = 'bezig';
      this.werkers[this.beurt++ % this.werkers.length]!.postMessage({ id: `${t.x}.${t.z}`, url: `${WORTEL}data/blokken/${t.x}.${t.z}.bin?v=${t.v}` });
    }
    // geheugen vrijgeven van wat al lang uit beeld is
    const vol = [...this.tegels.values()].filter((t) => t.vao);
    if (vol.length > MAX_TEGELS) for (const t of vol.sort((p, q) => p.gezien - q.gezien).slice(0, vol.length - MAX_TEGELS)) if (t.gezien < this.tik) { this.leeg(t); t.staat = 'nee'; }
  }
}
