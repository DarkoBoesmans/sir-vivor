/** Eén camera voor de platte kaart én de blokken: hoe dichter, hoe schuiner. */
export interface Blik { cx: number; cy: number; cz: number; s: number; draai: number }
export const KANTEL_VAN = 3, KANTEL_TOT = 6.5;
export const ZEE = 62.9;

export const kantel = (s: number) => { const t = Math.min(1, Math.max(0, (s - KANTEL_VAN) / (KANTEL_TOT - KANTEL_VAN))); return t * t * (3 - 2 * t); };
export function hoeken(b: Blik) {
  const t = kantel(b.s), yaw = t * (Math.PI / 4 + b.draai), pitch = Math.PI / 2 - t * (Math.PI / 2 - Math.atan(Math.SQRT1_2) - 0.06);
  return { t, c: Math.cos(yaw), n: Math.sin(yaw), sp: Math.sin(pitch), cp: Math.cos(pitch) };
}
/** Wereld naar pixels, gemeten vanaf het midden van de kaart. */
export function naarScherm(b: Blik, x: number, y: number, z: number): [number, number] {
  const h = hoeken(b), dx = x - b.cx, dz = z - b.cz;
  return [(dx * h.c - dz * h.n) * b.s, ((dx * h.n + dz * h.c) * h.sp - (y - b.cy) * h.cp) * b.s];
}
/** Pixels vanaf het midden naar de wereld, op de hoogte waar de camera naar kijkt. */
export function naarWereld(b: Blik, px: number, py: number): [number, number] {
  const h = hoeken(b), rx = px / b.s, rz = py / (b.s * h.sp);
  return [b.cx + rx * h.c + rz * h.n, b.cz - rx * h.n + rz * h.c];
}
/** Zet het draaipunt op een andere hoogte zonder dat het beeld verspringt. */
export function opHoogte(b: Blik, y: number) {
  const h = hoeken(b), rz = ((y - b.cy) * h.cp) / h.sp;
  b.cx += rz * h.n; b.cz += rz * h.c; b.cy = y;
}
