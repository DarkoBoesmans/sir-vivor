import type { Wereld } from './data';
import type { PaginaId } from './adres';

const n = (aantal: number, een: string, meer = `${een}s`) => `${aantal} ${aantal === 1 ? een : meer}`;
export const behaald = (w: Wereld) => w.prestaties.filter((p) => p.tijd).sort((a, b) => b.tijd!.localeCompare(a.tijd!));

/** Titel en omschrijving voor zoekresultaat, tabblad en deelkaart; altijd met de laatste cijfers. */
export function meta(w: Wereld, p: PaginaId): { titel: string; tekst: string } {
  const plekken = n(w.plekken.length, 'place'), biomen = n(w.biomen.length, 'biome'), pr = n(behaald(w).length, 'achievement');
  const staat = w.dood ? `Died on day ${w.dagen}` : `Day ${w.dagen} and still alive`;
  return {
    overview: { titel: `${w.naam}: a Minecraft hardcore world by BloatedVirus`, tekst: `${staat}. Explore the map of my Minecraft hardcore world: ${plekken}, ${biomen} and ${pr} so far, with photos and coordinates.` },
    places: { titel: `${plekken} discovered in ${w.naam}, with coordinates`, tekst: `Every place I found in my Minecraft hardcore world, with photos and coordinates: my base, villages, shipwrecks, ruined portals and more.` },
    diary: { titel: `Diary of ${w.naam}, a Minecraft hardcore world`, tekst: `${staat}. Read what happened in my Minecraft hardcore world, day by day: new biomes, discoveries and achievements.` },
    backpack: { titel: `Backpack and stats of ${w.naam}, Minecraft hardcore`, tekst: `What I carry and wear in my Minecraft hardcore world, plus mobs defeated, blocks mined, items crafted and distance covered.` },
    achievements: { titel: `${pr} earned in ${w.naam}, Minecraft hardcore`, tekst: `${pr} earned in one hardcore life. See when I got each one, how far along the long ones are, and what is within reach next.` },
    enchanting: { titel: `Minecraft enchantment order calculator, ${w.naam}`, tekst: `Find the cheapest anvil order for your Minecraft enchantments. Pick an item and books, and get every step with its level cost.` },
    mods: { titel: `${n(w.mods.mods.length, 'mod')} I play ${w.naam} with, Minecraft ${w.versie}`, tekst: `Every mod in my Minecraft ${w.versie} hardcore world and what it does, in plain words, plus the shader and texture pack I use.` },
  }[p];
}
