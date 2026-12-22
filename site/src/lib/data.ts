import { WORTEL } from './adres';

export interface Foto { naam: string; tijd: string; notitie: string }
export interface Plek { id: string; naam: string; soort: string; type: string; biome: string; dim: string; notitie: string; basis: boolean; x: number; y: number; z: number; fotos: Foto[] }
/** Bestemming van een schatkaart, pas zichtbaar als de speler er geweest is. */
export interface Vondst { id: string; naam: string; x: number; z: number }
export interface Gebeurtenis { soort: 'prestatie' | 'biome' | 'plek'; tijd: string; titel: string; uitleg?: string; plek?: string }
export interface Prestatie { id: string; groep: string; titel: string; uitleg: string; soort: 'task' | 'goal' | 'challenge'; icoon: string; tijd?: string; stap?: [number, number] }
export interface Item { id: string; naam: string; aantal: number; schade?: number; ench?: Record<string, number>; werk?: number; inhoud?: Item[]; vak?: number }
export interface Telling { naam: string; aantal: number }
/** Iets wat aan staat: een mod, resource pack of shader. */
export interface Pakje { naam: string; versie: string; wat: string; icoon: string }
export interface Mod extends Pakje { id: string; door: string; groep: 'speed' | 'looks' | 'comfort' | 'under'; eigen: boolean; link: string }
export interface Mods { lader: string; pack: { naam: string; versie: string } | null; mods: Mod[]; packs: Pakje[]; shader: Pakje | null }
export interface Wereld {
  mods: Mods;
  naam: string; versie: string; hardcore: boolean; dood: boolean; dagen: number; gespeeld: number; bijgewerkt: string;
  speler: { x: number; y: number; z: number; dim: string; leven: number; honger: number; level: number };
  bed: { x: number; z: number; dim: string } | null; start: { x: number; z: number };
  plekken: Plek[]; losseFotos: Foto[]; gevonden: Vondst[]; tegels: [number, number][];
  prestaties: Prestatie[]; prestatieGroepen: { naam: string; klaar: number; van: number }[];
  dagboek: Gebeurtenis[]; biomen: string[]; biomenTotaal: number; rugzak: Item[]; uitrusting: Record<string, Item>;
  stats: Record<string, number>; verslagen: Telling[]; gedolven: Telling[]; gemaakt: Telling[];
}
export interface Regel { naam: string; max: number; kost: number; vloek: boolean; botst: string[] }
export interface Enchantments { regels: Record<string, Regel>; items: { id: string; naam: string; kan: string[] }[] }

export async function haal<T>(naam: string): Promise<T> {
  const r = await fetch(`${WORTEL}data/${naam}.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${naam}.json returned ${r.status}`);
  return r.json() as Promise<T>;
}
