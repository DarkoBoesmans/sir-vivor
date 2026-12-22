import { WORTEL } from '../lib/adres';
/** Uitvouwkaart: tegels op canvas, spelden als echte knoppen erboven. */
export interface Speld { id: string; x: number; z: number; html: string; label: string; klasse: string }
export interface KaartOpties { tegels: [number, number][]; spelden: Speld[]; opKlik: (id: string) => void; opMuis: (x: number, z: number) => void; begin?: [number, number, number] | null }

const MIN = 0.04, MAX = 6;
const css = (el: Element, naam: string) => getComputedStyle(el).getPropertyValue(naam).trim();

export class Kaart {
  private cx = 0; private cz = 0; private schaal = 0.25;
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
    this.kijker = new ResizeObserver(() => this.teken());
    this.kijker.observe(vlak);
    if (o.begin) this.naar(...o.begin, false); else this.alles(false);
  }

  stand(): [number, number, number] { return [this.cx, this.cz, this.schaal]; }

  weg() { this.stop.abort(); this.kijker.disconnect(); cancelAnimationFrame(this.gepland); cancelAnimationFrame(this.animatie); }

  /** Toon het hele ontdekte gebied, op vraag ook met de verre schatkaarten. */
  alles(zacht = true, metSpelden = zacht) {
    const t = this.o.tegels, extra = metSpelden ? this.o.spelden : [];
    if (!t.length && !extra.length) return this.teken();
    const xs = [...t.flatMap(([x]) => [x * 512, x * 512 + 512]), ...extra.flatMap((s) => [s.x - 300, s.x + 300])];
    const zs = [...t.flatMap(([, z]) => [z * 512, z * 512 + 512]), ...extra.flatMap((s) => [s.z - 300, s.z + 300])];
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const s = Math.min(this.vlak.clientWidth / (x1 - x0), this.vlak.clientHeight / (z1 - z0)) || 0.2;
    this.naar((x0 + x1) / 2, (z0 + z1) / 2, s, zacht);
  }

  naar(x: number, z: number, schaal = Math.max(this.schaal, 1), zacht = true) {
    cancelAnimationFrame(this.animatie);
    schaal = Math.min(MAX, Math.max(MIN, schaal));
    if (!zacht || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      [this.cx, this.cz, this.schaal] = [x, z, schaal];
      return this.teken();
    }
    const van = [this.cx, this.cz, Math.log(this.schaal)] as const, begin = performance.now();
    const stap = (nu: number) => {
      const t = Math.min(1, (nu - begin) / 420), e = 1 - (1 - t) ** 3;
      this.cx = van[0] + (x - van[0]) * e;
      this.cz = van[1] + (z - van[1]) * e;
      this.schaal = Math.exp(van[2] + (Math.log(schaal) - van[2]) * e);
      this.nu();
      if (t < 1) this.animatie = requestAnimationFrame(stap);
    };
    this.animatie = requestAnimationFrame(stap);
  }

  zoom(f: number, px = this.vlak.clientWidth / 2, py = this.vlak.clientHeight / 2) {
    cancelAnimationFrame(this.animatie);
    const [x, z] = this.wereld(px, py);
    this.schaal = Math.min(MAX, Math.max(MIN, this.schaal * f));
    this.cx = x - (px - this.vlak.clientWidth / 2) / this.schaal;
    this.cz = z - (py - this.vlak.clientHeight / 2) / this.schaal;
    this.teken();
  }

  kies(id: string | null) {
    for (const [k, { el }] of this.knoppen) el.setAttribute('aria-pressed', String(k === id));
  }

  filter(toon: (s: Speld) => boolean) { for (const { el, s } of this.knoppen.values()) el.hidden = !toon(s); }

  private wereld(px: number, py: number): [number, number] {
    return [this.cx + (px - this.vlak.clientWidth / 2) / this.schaal, this.cz + (py - this.vlak.clientHeight / 2) / this.schaal];
  }

  private luister() {
    const o = { signal: this.stop.signal };
    const plek = (e: PointerEvent | WheelEvent) => { const r = this.vlak.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    this.doek.addEventListener('pointerdown', (e) => {
      cancelAnimationFrame(this.animatie);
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
      this.cx -= (nu.x - oud.x) / this.schaal / deel;
      this.cz -= (nu.y - oud.y) / this.schaal / deel;
      this.vingers.set(e.pointerId, nu);
      this.teken();
    }, o);
    for (const t of ['pointerup', 'pointercancel'] as const) this.doek.addEventListener(t, (e) => this.vingers.delete(e.pointerId), o);
    this.vlak.addEventListener('wheel', (e) => { e.preventDefault(); const p = plek(e); this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), p.x, p.y); }, { ...o, passive: false });
    this.doek.addEventListener('keydown', (e) => {
      const d = 90 / this.schaal;
      const doe: Record<string, () => void> = {
        ArrowLeft: () => (this.cx -= d), ArrowRight: () => (this.cx += d), ArrowUp: () => (this.cz -= d), ArrowDown: () => (this.cz += d),
        '+': () => this.zoom(1.4), '=': () => this.zoom(1.4), '-': () => this.zoom(1 / 1.4), '0': () => this.alles(),
      };
      if (!doe[e.key]) return;
      e.preventDefault();
      doe[e.key]!();
      this.teken();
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
    const { ctx, doek, schaal: s } = this, w = this.vlak.clientWidth, h = this.vlak.clientHeight, dpr = Math.min(devicePixelRatio, 2);
    if (doek.width !== Math.round(w * dpr) || doek.height !== Math.round(h * dpr)) { doek.width = Math.round(w * dpr); doek.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const sx = (x: number) => (x - this.cx) * s + w / 2, sz = (z: number) => (z - this.cz) * s + h / 2;

    // potloodraster met coördinaten
    const stap = [64, 128, 256, 512, 1024, 2048, 4096].find((v) => v * s >= 90) ?? 8192;
    const [x0, z0] = this.wereld(0, 0), [x1, z1] = this.wereld(w, h);
    const lijn = css(this.vlak, '--c-potlood'), inkt = css(this.vlak, '--c-inkt');
    const raster = () => {
      ctx.beginPath();
      for (let x = Math.ceil(x0 / stap) * stap; x < x1; x += stap) { ctx.moveTo(sx(x), 0); ctx.lineTo(sx(x), h); }
      for (let z = Math.ceil(z0 / stap) * stap; z < z1; z += stap) { ctx.moveTo(0, sz(z)); ctx.lineTo(w, sz(z)); }
      ctx.stroke();
    };
    ctx.strokeStyle = lijn; ctx.lineWidth = 1;
    raster();
    ctx.imageSmoothingEnabled = s < 1.5;
    ctx.imageSmoothingQuality = 'high';
    for (const [x, z] of this.o.tegels) {
      const a = sx(x * 512), b = sz(z * 512), g = 512 * s;
      if (a > w || b > h || a + g < 0 || b + g < 0) continue;
      const beeld = this.beeld(x, z);
      if (beeld) ctx.drawImage(beeld, a, b, g + 0.4, g + 0.4);
    }
    ctx.globalAlpha = 0.35; raster(); ctx.globalAlpha = 1;
    ctx.fillStyle = inkt; ctx.font = '700 12px "Courier Prime", monospace';
    ctx.textAlign = 'center';
    for (let x = Math.ceil(x0 / stap) * stap; x < x1; x += stap) if (sx(x) > 50 && sx(x) < w - 30) ctx.fillText(String(x), sx(x), 15);
    ctx.textAlign = 'left';
    for (let z = Math.ceil(z0 / stap) * stap; z < z1; z += stap) if (sz(z) > 34 && sz(z) < h - 12) ctx.fillText(String(z), 6, sz(z) - 4);

    for (const { el, s: p } of this.knoppen.values()) {
      const a = sx(p.x), b = sz(p.z), buiten = a < -30 || b < -30 || a > w + 30 || b > h + 30;
      el.style.transform = `translate(${a.toFixed(1)}px, ${b.toFixed(1)}px)`;
      el.style.visibility = buiten ? 'hidden' : '';
    }
  }
}
