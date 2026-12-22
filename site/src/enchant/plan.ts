/** Goedkoopste volgorde op het aambeeld, exact berekend met dynamisch programmeren. */
export interface Boek { id: string; naam: string; level: number; kost: number }
export interface Stap { links: string; rechts: string; kost: number }
export interface Plan { stappen: Stap[]; totaal: number; werk: number }
export type Doel = 'levels' | 'werk';

/** Vanaf 40 levels zegt het spel "Too Expensive!". */
export const MAX_STAP = 39;
const boete = (werk: number) => 2 ** werk - 1;

interface Knoop { kost: number; links?: [number, number]; rechts?: [number, number] }

export function berekenPlan(voorwerp: string, werkNu: number, boeken: Boek[], doel: Doel): Plan | null {
  const n = boeken.length;
  const vol = (1 << n) - 1;
  const waarde = new Array<number>(vol + 1).fill(0);
  for (let s = 1; s <= vol; s++) {
    const i = 31 - Math.clz32(s);
    waarde[s] = waarde[s ^ (1 << i)]! + boeken[i]!.level * boeken[i]!.kost;
  }
  // per verzameling boeken: laagste kost per aantal keer "bewerkt"
  const stapel: Map<number, Knoop>[] = Array.from({ length: vol + 1 }, () => new Map());
  const gerei: Map<number, Knoop>[] = Array.from({ length: vol + 1 }, () => new Map());
  for (let i = 0; i < n; i++) stapel[1 << i]!.set(0, { kost: 0 });
  gerei[0]!.set(werkNu, { kost: 0 });

  const combineer = (doelMap: Map<number, Knoop>, a: Map<number, Knoop>, as: number, bs: number) => {
    for (const [wa, ka] of a) for (const [wb, kb] of stapel[bs]!) {
      const stap = boete(wa) + boete(wb) + waarde[bs]!;
      if (stap > MAX_STAP) continue;
      const kost = ka.kost + kb.kost + stap;
      const werk = Math.max(wa, wb) + 1;
      if (kost < (doelMap.get(werk)?.kost ?? Infinity)) doelMap.set(werk, { kost, links: [as, wa], rechts: [bs, wb] });
    }
  };
  for (let s = 1; s <= vol; s++) {
    for (let deel = (s - 1) & s; deel; deel = (deel - 1) & s) combineer(stapel[s]!, stapel[s ^ deel]!, s ^ deel, deel);
    for (let deel = s; deel; deel = (deel - 1) & s) combineer(gerei[s]!, gerei[s ^ deel]!, s ^ deel, deel);
  }

  const einde = [...gerei[vol]!].sort(([wa, a], [wb, b]) => (doel === 'levels' ? a.kost - b.kost || wa - wb : wa - wb || a.kost - b.kost))[0];
  if (!einde) return null;

  const stappen: Stap[] = [];
  const naam = (s: number) => boeken.filter((_, i) => s & (1 << i)).map((b) => b.naam).join(' + ');
  const bouw = (kaart: Map<number, Knoop>[], s: number, werk: number, isGerei: boolean): string => {
    const k = kaart[s]!.get(werk)!;
    if (k.links && k.rechts) {
      const links = bouw(kaart, k.links[0], k.links[1], isGerei);
      const rechts = bouw(stapel, k.rechts[0], k.rechts[1], false);
      stappen.push({ links, rechts, kost: boete(k.links[1]) + boete(k.rechts[1]) + waarde[k.rechts[0]]! });
    }
    if (!isGerei) return `Book: ${naam(s)}`;
    return s ? `${voorwerp} with ${naam(s)}` : voorwerp;
  };
  bouw(gerei, vol, einde[0], true);
  return { stappen, totaal: einde[1].kost, werk: einde[0] };
}
