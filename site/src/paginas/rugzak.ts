import type { Wereld } from '../lib/data';
import { veilig } from '../lib/tekst';
import { leeg, paklijst, reis, tegel, telling, vitaal } from './delen';

const plaats: Record<string, string> = { head: 'Head', chest: 'Chest', legs: 'Legs', feet: 'Feet', offhand: 'Off hand' };
export function rugzakPagina(blad: HTMLElement, w: Wereld) {
  const aan = Object.entries(plaats).filter(([k]) => w.uitrusting[k]);
  blad.innerHTML = tegel('gear', `Level ${w.speler.level}`, `${vitaal(w)}<dl class="c-paren">${aan.map(([k, n]) => `<div><dt>${n}</dt><dd>${veilig(w.uitrusting[k]!.naam)}</dd></div>`).join('')}</dl>${aan.length ? '' : leeg('No armour on. Brave.')}`, 'kaft')
    + tegel('pack', 'What I carry', w.rugzak.length ? `<ul class="c-paklijst">${[...w.rugzak].sort((a, b) => (a.vak ?? 0) - (b.vak ?? 0)).map(paklijst).join('')}</ul>` : leeg('Empty pockets.'), 'lijn')
    + tegel('travel', 'Distance covered', reis(w))
    + tegel('kills', 'Defeated', telling(w.verslagen, 'Nobody. Keep it peaceful.'))
    + tegel('mined', 'Mined', telling(w.gedolven, 'Nothing mined yet.'))
    + tegel('crafted', 'Crafted', telling(w.gemaakt, 'Nothing crafted yet.'));
}
