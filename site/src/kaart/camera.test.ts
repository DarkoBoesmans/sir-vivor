import { describe, expect, it } from 'vitest';
import { geraakt, kantel, kort, naarScherm, naarWereld, opHoogte, type Blik } from './camera';
const blik = (s: number): Blik => ({ cx: 100, cy: 70, cz: -40, s, draai: Math.PI / 2 });
describe('camera', () => {
  it('ver weg plat van boven, dichtbij schuin', () => { expect(kantel(2)).toBe(0); expect(kantel(9)).toBe(1); expect(naarScherm(blik(1), 110, 200, -30)).toEqual([10, expect.closeTo(10)]); });
  it.each([1, 4, 5, 14])('heen en terug klopt bij schaal %d', (s) => {
    const b = blik(s), [x, z] = naarWereld(b, 120, -45), p = naarScherm(b, x, b.cy, z);
    expect(p[0]).toBeCloseTo(120); expect(p[1]).toBeCloseTo(-45);
  });
  it('draaien stapelt niet op', () => {
    for (let i = -9; i < 9; i++) expect(Math.abs(kort(i * Math.PI / 2) + Math.PI / 4)).toBeLessThanOrEqual(Math.PI + 1e-9);
    expect(kort(2 * Math.PI)).toBeCloseTo(0);
  });
  it('draait om wat je ziet: de toren ervoor, niet de grond erachter', () => {
    const b = { ...blik(12), draai: -Math.PI / 4 }, toren = (_: number, z: number) => (z > -38 && z < -30 ? 78 : 64); // camera kijkt van +z
    const y = geraakt(b, toren)!; opHoogte(b, y);
    expect(y).toBeGreaterThan(70); expect(b.cz).toBeGreaterThan(-39);
    expect(geraakt(b, toren)).toBeCloseTo(y, 0); // blijft daarna liggen
  });
  it('ander draaipunt, zelfde beeld', () => {
    const b = blik(12), voor = naarScherm(b, 90, 80, -20); opHoogte(b, 95); const na = naarScherm(b, 90, 80, -20);
    expect(na[0]).toBeCloseTo(voor[0]); expect(na[1]).toBeCloseTo(voor[1]);
  });
});
