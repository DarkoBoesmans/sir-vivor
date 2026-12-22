/** Worker: maakt van een tegel blokken een hoop driehoeken. */
export type Vlak = number[]; // [afdekzijde, kijkzijde, tint, laag, 12 × plek, 8 × textuur]
export interface Modellen { water: number; lava: number; staten: Record<string, [number, Vlak[]]> }
export interface Bouwsel { punten: ArrayBuffer; vlakken: number; hoogte: Int16Array<ArrayBuffer> }

const LICHT = [1, 0.8, 0.8, 0.64, 0.64], N = 64;
const STAP = [[0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]] as const;

export function bouw(ruw: ArrayBuffer, m: Modellen): Bouwsel {
  const dv = new DataView(ruw), kl = dv.getUint32(0, true), kop = JSON.parse(new TextDecoder().decode(new Uint8Array(ruw, 4, kl))) as { n: number; staten: string[]; biomen: number[][][] };
  let o = 4 + kl;
  const pak16 = (n: number) => { const a = new Uint16Array(ruw.slice(o, o + n * 2)); o += n * 2; return a; };
  const per = pak16(N * N), ys = pak16(kop.n), st = pak16(kop.n), mask = new Uint8Array(ruw, o, kop.n), biome = new Uint8Array(ruw, o + kop.n, 256);
  const modellen = kop.staten.map((s) => m.staten[s] ?? [0, []] as [number, Vlak[]]);
  const nat = kop.staten.map((s) => /^(water|kelp|seagrass|tall_seagrass|bubble_column)/.test(s) ? 1 : /^lava/.test(s) ? 2 : 0);
  const laag = Math.max(0, ys.reduce((a, b) => Math.min(a, b), 999) - 1), hoog = ys.reduce((a, b) => Math.max(a, b), 0) + 3 - laag;
  const vol = new Uint8Array(N * N * hoog), hoogte = new Int16Array(N * N).fill(-999);
  const dicht = (x: number, y: number, z: number) => x < 0 || z < 0 || x >= N || z >= N || y < 0 || y >= hoog ? 0 : vol[(y * N + z) * N + x]!;
  for (let k = 0, i = 0; k < N * N; k++) for (let e = i + per[k]!; i < e; i++) {
    if (modellen[st[i]!]![0]) vol[(ys[i]! - laag) * N * N + k] = 1;
    if (modellen[st[i]!]![0] || nat[st[i]!]) hoogte[k] = ys[i]! - 63;
  }

  let ruimte = kop.n * 3, buf = new ArrayBuffer(ruimte * 64), s16 = new Int16Array(buf), u8 = new Uint8Array(buf), q = 0;
  const punt = (v: number, x: number, y: number, z: number, l: number, u: number, w: number, kleur: number[] | null, licht: number) => {
    const a = (q * 4 + v) * 8, b = a * 2;
    s16[a] = x; s16[a + 1] = y; s16[a + 2] = z; s16[a + 3] = l;
    u8[b + 8] = Math.round(u * 8); u8[b + 9] = Math.round(w * 8);
    for (let c = 0; c < 3; c++) u8[b + 12 + c] = (kleur ? kleur[c]! : 255) * licht;
    u8[b + 15] = 255;
  };
  const plaats = () => {
    if (q < ruimte) return;
    ruimte = Math.ceil(ruimte * 1.5); const nieuw = new ArrayBuffer(ruimte * 64); new Uint8Array(nieuw).set(u8); buf = nieuw; s16 = new Int16Array(buf); u8 = new Uint8Array(buf);
  };
  // schaduw in hoeken: hoe meer blokken er rond een hoekpunt staan, hoe donkerder
  const hoek = (d: number, x: number, y: number, z: number, px: number, py: number, pz: number) => {
    const [nx, ny, nz] = STAP[d]!, a = px > 8 ? 1 : -1, b = py > 8 ? 1 : -1, c = pz > 8 ? 1 : -1;
    const X = x + nx, Y = y + ny, Z = z + nz;
    const [p, r, t] = d === 0 ? [dicht(X + a, Y, Z), dicht(X, Y, Z + c), dicht(X + a, Y, Z + c)] : d < 3 ? [dicht(X + a, Y, Z), dicht(X, Y + b, Z), dicht(X + a, Y + b, Z)] : [dicht(X, Y, Z + c), dicht(X, Y + b, Z), dicht(X, Y + b, Z + c)];
    return 1 - (p && r ? 3 : p + r + t) * 0.15;
  };
  for (let k = 0, i = 0; k < N * N; k++) {
    const x = k % N, z = (k / N) | 0, kleuren = kop.biomen[biome[(z >> 2) * 16 + (x >> 2)]!] ?? kop.biomen[0]!;
    for (let e = i + per[k]!; i < e; i++) {
      const y = ys[i]!, s = st[i]!, mk = mask[i]!, yl = y - laag, [heel, vlakken] = modellen[s]!;
      if (nat[s]) {
        const h = mk & 1 ? 14 : 16, l = nat[s] === 1 ? m.water : m.lava, kl2 = nat[s] === 1 ? kleuren[2]! : null;
        const zij = [[0, h, 0, 0, h, 16, 16, h, 16, 16, h, 0], [16, h, 0, 16, 0, 0, 0, 0, 0, 0, h, 0], [0, h, 16, 0, 0, 16, 16, 0, 16, 16, h, 16], [0, h, 0, 0, 0, 0, 0, 0, 16, 0, h, 16], [16, h, 16, 16, 0, 16, 16, 0, 0, 16, h, 0]];
        for (let d = 0; d < 5; d++) if (mk >> d & 1) {
          plaats();
          for (let v = 0; v < 4; v++) punt(v, x * 64 + zij[d]![v * 3]! * 4, y * 64 + zij[d]![v * 3 + 1]! * 4, z * 64 + zij[d]![v * 3 + 2]! * 4, l, v < 2 ? 0 : 16, v === 0 || v === 3 ? 0 : 16, kl2, LICHT[d]!);
          q++;
        }
        continue;
      }
      for (const f of vlakken) {
        const d = f[1]!;
        if (f[0]! >= 0 && f[0]! < 5 && !(mk >> f[0]! & 1)) continue;
        plaats();
        const kleur = f[2] ? kleuren[f[2]! - 1]! : null;
        for (let v = 0; v < 4; v++) {
          const px = f[4 + v * 3]!, py = f[5 + v * 3]!, pz = f[6 + v * 3]!;
          punt(v, Math.round((x * 16 + px) * 4), Math.round((y * 16 + py) * 4), Math.round((z * 16 + pz) * 4), f[3]!, f[16 + v * 2]!, f[17 + v * 2]!, kleur, LICHT[d]! * (heel ? hoek(d, x, yl, z, px, py, pz) : 1));
        }
        q++;
      }
    }
  }
  return { punten: buf.slice(0, q * 64), vlakken: q, hoogte };
}
