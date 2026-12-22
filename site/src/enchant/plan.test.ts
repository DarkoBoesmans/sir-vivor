import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { berekenPlan, type Boek } from './plan';

const boek = (naam: string, level: number, kost: number): Boek => ({ id: naam, naam, level, kost });

/** Domme controle: probeer elke volgorde van samenvoegen. */
function allesProberen(werk: number, boeken: Boek[]): number {
  type D = { g: boolean; w: number; v: number };
  let best = Infinity;
  const ga = (d: D[], kost: number) => {
    if (kost >= best) return;
    if (d.length === 1) { best = kost; return; }
    d.forEach((a, i) => d.forEach((b, j) => {
      if (i === j || b.g) return;
      const stap = 2 ** a.w - 1 + 2 ** b.w - 1 + b.v;
      if (stap > 39) return;
      ga([...d.filter((_, k) => k !== i && k !== j), { g: a.g, w: Math.max(a.w, b.w) + 1, v: a.v + b.v }], kost + stap);
    }));
  };
  ga([{ g: true, w: werk, v: 0 }, ...boeken.map((b) => ({ g: false, w: 0, v: b.level * b.kost }))], 0);
  return best;
}

describe('berekenPlan', () => {
  it('één boek kost level × boekprijs', () => {
    expect(berekenPlan('Sword', 0, [boek('Sharpness V', 5, 1)], 'levels')).toEqual({
      stappen: [{ links: 'Sword', rechts: 'Book: Sharpness V', kost: 5 }], totaal: 5, werk: 1,
    });
  });
  it('is even goedkoop als alle volgordes proberen', () => {
    const set = [boek('a', 5, 1), boek('b', 3, 2), boek('c', 2, 2), boek('d', 1, 2), boek('e', 3, 1)];
    for (const werk of [0, 1, 2]) for (let n = 1; n <= 5; n++) {
      expect(berekenPlan('X', werk, set.slice(0, n), 'levels')!.totaal).toBe(allesProberen(werk, set.slice(0, n)));
    }
  });
  it('de stappen tellen op tot het totaal en blijven onder 40', () => {
    const p = berekenPlan('X', 0, [4, 4, 3, 3, 9, 3, 2, 1].map((v, i) => boek(`b${i}`, v, 1)), 'werk')!;
    expect(p.stappen).toHaveLength(8);
    expect(p.stappen.reduce((s, x) => s + x.kost, 0)).toBe(p.totaal);
    expect(Math.max(...p.stappen.map((s) => s.kost))).toBeLessThan(40);
  });
  it('minst bewerken geeft nooit een hogere boete dan minst levels', () => {
    const b = [5, 4, 3, 2, 2, 1].map((v, i) => boek(`b${i}`, v, 2));
    expect(berekenPlan('X', 0, b, 'werk')!.werk).toBeLessThanOrEqual(berekenPlan('X', 0, b, 'levels')!.werk);
  });
  it('zegt eerlijk dat het niet kan', () => expect(berekenPlan('X', 6, [boek('a', 1, 1)], 'levels')).toBeNull());
  it('de spelregels kloppen: botsingen in twee richtingen', () => {
    const { regels, items } = JSON.parse(readFileSync('public/data/enchantments.json', 'utf8'));
    for (const [id, r] of Object.entries<{ botst: string[] }>(regels)) for (const b of r.botst) expect(regels[b].botst).toContain(id);
    expect(items.find((i: { id: string }) => i.id === 'diamond_sword').kan).toContain('sharpness');
    expect(regels.silk_touch.botst).toContain('fortune');
  });
});
