import type { Mod, Pakje, Wereld } from '../lib/data';
import { WORTEL } from '../lib/adres';
import { icoon } from '../lib/iconen';
import { veilig } from '../lib/tekst';
import { leeg, tegel } from './delen';

const plaatje = (p: Pakje) => `<span class="c-zegel c-zegel--mod">${p.icoon ? `<img src="${WORTEL}data/mods/${encodeURIComponent(p.icoon)}" alt="" width="48" height="48" loading="lazy">` : icoon('mod')}</span>`;
const kaartje = (p: Pakje & Partial<Mod>) => `<li class="c-prestatie">${plaatje(p)}<div><h3 class="c-prestatie__naam">${p.link ? `<a href="${veilig(p.link)}" target="_blank" rel="noopener">${veilig(p.naam)}</a>` : veilig(p.naam)}</h3>
  ${p.eigen ? '<p class="c-eigen">My own pick</p>' : ''}${p.wat ? `<p class="c-getypt">${veilig(p.wat)}</p>` : ''}<p class="c-getypt c-bron">${[p.versie, p.door && `by ${p.door}`].filter(Boolean).map((x) => veilig(x!)).join(' ')}</p></div></li>`;
const lijst = (l: Pakje[], anders: string) => (l.length ? `<ul class="c-prestaties">${l.map(kaartje).join('')}</ul>` : leeg(anders));

export function modsPagina(blad: HTMLElement, w: Wereld) {
  const { mods, pack, packs, shader, lader } = w.mods, van = (g: Mod['groep']) => mods.filter((m) => m.groep === g), eigen = mods.filter((m) => m.eigen).length;
  const rijen: [string, string][] = [['Minecraft', w.versie], ['Mod loader', lader], ...(pack ? [['Modpack', `${pack.naam} ${pack.versie}`] as [string, string]] : []), ...(pack && eigen ? [['Added by me', String(eigen)] as [string, string]] : [])];
  blad.innerHTML = tegel('setup', `${mods.length} ${mods.length === 1 ? 'mod' : 'mods'}`, `<dl class="c-opzet">${rijen.map(([a, b]) => `<div><dt>${a}</dt><dd>${veilig(b)}</dd></div>`).join('')}</dl>`, 'kaft')
    + tegel('style', 'Shader and textures', lijst([...(shader ? [shader] : []), ...packs], 'Plain Minecraft, no shader or texture pack.'))
    + tegel('looks', 'Prettier world', lijst(van('looks'), 'None right now.'))
    + tegel('speed', 'Smoother game', lijst(van('speed'), 'None right now.'), 'lijn')
    + tegel('comfort', 'Handy extras', lijst(van('comfort'), 'None right now.'))
    + tegel('under', 'Under the hood', lijst(van('under'), 'None right now.'), 'lijn');
}
