import { WORTEL } from '../lib/adres';
import { Blokken } from './blokken';
import { KANTEL_TOT, ZEE, geraakt, kantel, kort, naarScherm, naarWereld, opHoogte, type Blik } from './camera';

/** Uitvouwkaart: tegels op canvas, spelden als echte knoppen erboven. */
export interface Speld { id: string; x: number; y?: number; z: number; html: string; label: string; klasse: string }
export interface KaartOpties { tegels: [number, number][]; spelden: Speld[]; opKlik: (id: string) => void; opMuis: (x: number, z: number) => void; begin?: Stand | null; opKantel?: (schuin: boolean) => void }
export type Stand = Blik

const MIN = 0.04, MAX = 6, MAX_BLOKKEN = 48, LAAD_VAN = 2.4;
let blokken: Blokken | null | undefined; // blijft bestaan als de pagina ververst
const css = (el: Element, naam: string) => getComputedStyle(el).getPropertyValue(naam).trim();

export class Kaart {
  private b: Blik = { cx: 0, cy: ZEE, cz: 0, s: 0.25, draai: 0 };
  private index?: Promise<void>;
  private draaitNaar: number | null = null;
  private vast = false; // het draaipunt blijft liggen tot de bezoeker de kaart verschuift
  private schuin = false; private rust = 0;
  private ctx: CanvasRenderingContext2D;
  private beelden = new Map<string, HTMLImageElement>();
  private knoppen = new Map<string, { el: HTMLButtonElement; s: Speld }>();
  private vingers = new Map<number, { x: number; y: number }>();
  private gepland = 0; private animatie = 0;
  private stop = new AbortController();
  private kijker: ResizeObserver;

  constructor(private vlak: HTMLElement, private doek: HTMLCanvasElement, laag: HTMLElement, private o: KaartOpties) {
    this.ctx = doek.getContext('2d')!;
    for (const s of o.spelden) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `c-speld ${s.klasse}`;
      el.innerHTML = s.html;
      el.setAttribute('aria-label', s.label);
      el.title = s.label;
      el.addEventListener('click', () => o.opKlik(s.id));
      laag.append(el);
      this.knoppen.set(s.id, { el, s });
    }
    this.luister();
    if (blokken === undefined) blokken = Blokken.maak();
    if (blokken && !blokken.kapot) {
      doek.after(blokken.doek);
      blokken.opNieuw = () => { if (!this.vingers.size) this.grond(); this.teken(); };
    }
    this.kijker = new ResizeObserver(() => this.teken());
    this.kijker.observe(vlak);
    if (o.begin) { this.b = { ...o.begin }; this.teken(); } else this.alles(false);
  }

  stand(): Stand { return { ...this.b }; }
  private get blok() { return blokken && !blokken.kapot ? blokken : null; }
  private get max() { return this.blok ? MAX_BLOKKEN : MAX; }

  /** Laat de camera om de grond in het midden draaien in plaats van om zeeniveau. */
  private grond() {
    const { blok } = this;
    if (!blok || this.vast || this.draaitNaar !== null || kantel(this.b.s) < 0.02) return;
    const h = geraakt(this.b, (x, z) => blok.hoogte(x, z));
    if (h !== null && Math.abs(h - this.b.cy) > 1) opHoogte(this.b, h);
  }
  private straks() { clearTimeout(this.rust); this.rust = window.setTimeout(() => { this.grond(); this.teken(); }, 160); }

  /** Een kwartslag, om achter de huizen te kijken. */
  draai() {
    this.grond();
    this.vast = true;
    cancelAnimationFrame(this.animatie);
    // nog bezig? dan telt deze klik er een kwartslag bij op
    const van = { ...this.b }, tot = (this.draaitNaar ?? van.draai) + Math.PI / 2, s = Math.max(van.s, KANTEL_TOT), begin = performance.now();
    this.draaitNaar = tot;
    const klaar = () => { this.b.draai = kort(tot); this.b.s = s; this.draaitNaar = null; this.teken(); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return klaar();
    const stap = (nu: number) => {
      const t = Math.min(1, Math.max(0, (nu - begin) / 520)), e = t * t * (3 - 2 * t);
      this.b.draai = van.draai + (tot - van.draai) * e;
      this.b.s = van.s + (s - van.s) * e;
      this.nu();
      if (t < 1) this.animatie = requestAnimationFrame(stap); else klaar();
    };
    this.animatie = requestAnimationFrame(stap);
  }
  /** Iets anders begint: rond een lopende draai meteen af. */
  private stopAnimatie() {
    cancelAnimationFrame(this.animatie);
    if (this.draaitNaar !== null) { this.b.draai = kort(this.draaitNaar); this.draaitNaar = null; }
  }
  /** Schuif met pixels, in elke kijkrichting. */
  private schuif(px: number, py: number) { this.vast = false; [this.b.cx, this.b.cz] = naarWereld(this.b, -px, -py); }

  weg() { clearTimeout(this.rust); if (blokken) blokken.opNieuw = () => {}; this.stop.abort(); this.kijker.disconnect(); cancelAnimationFrame(this.gepland); cancelAnimationFrame(this.animatie); }

  /** Toon het hele ontdekte gebied, op vraag ook met de spelden erbuiten. */
  alles(zacht = true, metSpelden = zacht) {
    const t = this.o.tegels, extra = metSpelden ? this.o.spelden : [];
    if (!t.length && !extra.length) return this.teken();
    const xs = [...t.flatMap(([x]) => [x * 512, x * 512 + 512]), ...extra.flatMap((s) => [s.x - 300, s.x + 300])];
    const zs = [...t.flatMap(([, z]) => [z * 512, z * 512 + 512]), ...extra.flatMap((s) => [s.z - 300, s.z + 300])];
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const s = Math.min(this.vlak.clientWidth / (x1 - x0), this.vlak.clientHeight / (z1 - z0)) || 0.2;
    this.naar((x0 + x1) / 2, (z0 + z1) / 2, s, zacht);
  }

  naar(x: number, z: number, schaal = Math.max(this.b.s, 1), zacht = true, y?: number) {
    this.stopAnimatie();
    this.vast = y !== undefined;
    schaal = Math.min(this.max, Math.max(MIN, schaal));
    if (!zacht || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      Object.assign(this.b, { cx: x, cz: z, s: schaal, cy: y ?? this.blok?.hoogte(x, z) ?? this.b.cy });
      this.straks();
      return this.teken();
    }
    const van = { ...this.b }, cy = y ?? this.blok?.hoogte(x, z) ?? van.cy, begin = performance.now();
    const stap = (nu: number) => {
      const t = Math.min(1, (nu - begin) / 420), e = 1 - (1 - t) ** 3;
      this.b.cx = van.cx + (x - van.cx) * e;
      this.b.cz = van.cz + (z - van.cz) * e;
      this.b.cy = van.cy + (cy - van.cy) * e;
      this.b.s = Math.exp(Math.log(van.s) + (Math.log(schaal) - Math.log(van.s)) * e);
      this.nu();
      if (t < 1) this.animatie = requestAnimationFrame(stap);
    };
    this.animatie = requestAnimationFrame(stap);
  }

  zoom(f: number, px = this.vlak.clientWidth / 2, py = this.vlak.clientHeight / 2) {
    this.stopAnimatie();
    const [x, z] = this.wereld(px, py);
    if (kantel(this.b.s) < 0.02) this.b.cy = this.blok?.hoogte(x, z) ?? this.b.cy;
    this.b.s = Math.min(this.max, Math.max(MIN, this.b.s * f));
    if (Math.hypot(px - this.vlak.clientWidth / 2, py - this.vlak.clientHeight / 2) > 1) this.vast = false;
    const [x2, z2] = this.wereld(px, py); // het punt onder je muis blijft liggen
    this.b.cx += x - x2; this.b.cz += z - z2;
    this.straks();
    this.teken();
  }

  kies(id: string | null) {
    for (const [k, { el }] of this.knoppen) el.setAttribute('aria-pressed', String(k === id));
  }

  filter(toon: (s: Speld) => boolean) { for (const { el, s } of this.knoppen.values()) el.hidden = !toon(s); }

  private wereld(px: number, py: number): [number, number] {
    return naarWereld(this.b, px - this.vlak.clientWidth / 2, py - this.vlak.clientHeight / 2);
  }

  private luister() {
    const o = { signal: this.stop.signal };
    const plek = (e: PointerEvent | WheelEvent) => { const r = this.vlak.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    this.doek.addEventListener('pointerdown', (e) => {
      this.stopAnimatie();
      this.doek.setPointerCapture(e.pointerId);
      this.vingers.set(e.pointerId, plek(e));
    }, o);
    this.doek.addEventListener('pointermove', (e) => {
      const nu = plek(e), oud = this.vingers.get(e.pointerId);
      this.o.opMuis(...this.wereld(nu.x, nu.y));
      if (!oud) return;
      if (this.vingers.size === 2) {
        const ander = [...this.vingers].find(([id]) => id !== e.pointerId)![1];
        const f = Math.hypot(nu.x - ander.x, nu.y - ander.y) / Math.max(1, Math.hypot(oud.x - ander.x, oud.y - ander.y));
        this.zoom(f, (nu.x + ander.x) / 2, (nu.y + ander.y) / 2);
      }
      const deel = this.vingers.size;
      this.schuif((nu.x - oud.x) / deel, (nu.y - oud.y) / deel);
      this.vingers.set(e.pointerId, nu);
      this.teken();
    }, o);
    for (const t of ['pointerup', 'pointercancel'] as const) this.doek.addEventListener(t, (e) => { this.vingers.delete(e.pointerId); this.straks(); }, o);
    this.vlak.addEventListener('wheel', (e) => { e.preventDefault(); const p = plek(e); this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), p.x, p.y); }, { ...o, passive: false });
    this.doek.addEventListener('keydown', (e) => {
      const d = 90;
      const doe: Record<string, () => void> = {
        ArrowLeft: () => this.schuif(d, 0), ArrowRight: () => this.schuif(-d, 0), ArrowUp: () => this.schuif(0, d), ArrowDown: () => this.schuif(0, -d),
        '+': () => this.zoom(1.4), '=': () => this.zoom(1.4), '-': () => this.zoom(1 / 1.4), '0': () => this.alles(), r: () => this.draai(),
      };
      if (!doe[e.key]) return;
      e.preventDefault();
      doe[e.key]!();
      if (e.key.startsWith('Arrow')) { this.straks(); this.teken(); }
    }, o);
  }

  private teken() { cancelAnimationFrame(this.gepland); this.gepland = requestAnimationFrame(() => this.nu()); }

  private beeld(x: number, z: number) {
    const k = `${x}.${z}`;
    let b = this.beelden.get(k);
    if (!b) {
      b = new Image();
      b.onload = () => this.teken();
      b.src = `${WORTEL}data/kaart/r.${k}.webp`;
      this.beelden.set(k, b);
    }
    return b.complete && b.naturalWidth ? b : null;
  }

  private nu() {
    const { ctx, doek, b } = this, { s } = b, w = this.vlak.clientWidth, h = this.vlak.clientHeight, dpr = Math.min(devicePixelRatio, 2), t = kantel(s);
    if (!w || !h) return;
    if (doek.width !== Math.round(w * dpr) || doek.height !== Math.round(h * dpr)) { doek.width = Math.round(w * dpr); doek.height = Math.round(h * dpr); }
    if (t > 0.5 !== this.schuin) { this.schuin = t > 0.5; this.o.opKantel?.(this.schuin); }

    const blok = this.blok, aan = !!blok && s > LAAD_VAN;
    if (blok) {
      blok.doek.hidden = !aan;
      if (aan) { blok.teken(b, w, h, dpr, Math.min(1, (s - LAAD_VAN) / 0.6)); this.index ??= blok.ververs().catch(() => {}); }
    }

    // de getekende kaart ligt als een blad papier op zeeniveau en kantelt mee
    const punt = (x: number, z: number) => { const p = naarScherm(b, x, t ? ZEE : b.cy, z); return [p[0] + w / 2, p[1] + h / 2] as const; };
    const o0 = punt(0, 0), ox = punt(1, 0), oz = punt(0, 1);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, doek.width, doek.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // potloodraster met coördinaten
    const stap = [16, 32, 64, 128, 256, 512, 1024, 2048, 4096].find((v) => v * s >= 90) ?? 8192;
    const hoek = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => this.wereld(x!, y!)), rand = t ? 128 : 0;
    const x0 = Math.min(...hoek.map((p) => p[0])) - rand, x1 = Math.max(...hoek.map((p) => p[0])) + rand, z0 = Math.min(...hoek.map((p) => p[1])) - rand, z1 = Math.max(...hoek.map((p) => p[1])) + rand;
    const lijn = css(this.vlak, '--c-potlood'), inkt = css(this.vlak, '--c-inkt');
    const raster = () => {
      ctx.beginPath();
      for (let x = Math.ceil(x0 / stap) * stap; x < x1; x += stap) { ctx.moveTo(...punt(x, z0)); ctx.lineTo(...punt(x, z1)); }
      for (let z = Math.ceil(z0 / stap) * stap; z < z1; z += stap) { ctx.moveTo(...punt(x0, z)); ctx.lineTo(...punt(x1, z)); }
      ctx.stroke();
    };
    ctx.strokeStyle = lijn; ctx.lineWidth = 1;
    raster();
    ctx.imageSmoothingEnabled = s < 1.5;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = blok ? 1 - t : 1;
    ctx.setTransform(...([ox[0] - o0[0], ox[1] - o0[1], oz[0] - o0[0], oz[1] - o0[1], o0[0], o0[1]].map((v) => v * dpr) as [number, number, number, number, number, number]));
    if (ctx.globalAlpha > 0.01) for (const [x, z] of this.o.tegels) {
      if (x * 512 > x1 || z * 512 > z1 || x * 512 + 512 < x0 || z * 512 + 512 < z0) continue;
      const beeld = this.beeld(x, z);
      if (beeld) ctx.drawImage(beeld, x * 512, z * 512, 512 + 0.4 / s, 512 + 0.4 / s);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (t < 1) {
      ctx.globalAlpha = 0.35 * (1 - t); raster(); ctx.globalAlpha = 1 - t;
      ctx.fillStyle = inkt; ctx.font = '700 12px "Courier Prime", monospace';
      ctx.textAlign = 'center';
      for (let x = Math.ceil(x0 / stap) * stap; x < x1; x += stap) { const p = punt(x, b.cz)[0]; if (p > 50 && p < w - 30) ctx.fillText(String(x), p, 15); }
      ctx.textAlign = 'left';
      for (let z = Math.ceil(z0 / stap) * stap; z < z1; z += stap) { const p = punt(b.cx, z)[1]; if (p > 34 && p < h - 12) ctx.fillText(String(z), 6, p - 4); }
    }
    ctx.globalAlpha = 1;

    for (const { el, s: p } of this.knoppen.values()) {
      const v = naarScherm(b, p.x, t ? (p.y ?? blok?.hoogte(p.x, p.z) ?? ZEE) + 2 * t : b.cy, p.z), a = v[0] + w / 2, c = v[1] + h / 2 - 34 * t; // op een steeltje, zodat het huis zichtbaar blijft
      el.style.transform = `translate(${a.toFixed(1)}px, ${c.toFixed(1)}px)`;
      el.style.visibility = a < -30 || c < -30 || a > w + 30 || c > h + 30 ? 'hidden' : '';
    }
  }

  /** Eén klik: de blokken in, of terug naar de hele kaart. */
  dichtbij() {
    if (this.schuin) return this.alles();
    const s = [...this.knoppen.values()].find(({ el }) => el.getAttribute('aria-pressed') === 'true')?.s;
    if (s) this.naar(s.x, s.z, 16, true, s.y); else this.naar(this.b.cx, this.b.cz, Math.max(16, KANTEL_TOT));
  }
}
