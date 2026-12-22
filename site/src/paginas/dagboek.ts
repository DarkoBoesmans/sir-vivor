import type { Gebeurtenis, Wereld } from '../lib/data';
import { icoon } from '../lib/iconen';
import { datum, uur, veilig } from '../lib/tekst';

const zin = (g: Gebeurtenis) => ({
  prestatie: `<strong>${veilig(g.titel)}</strong><span class="c-getypt">${veilig(g.uitleg ?? '')}</span>`,
  biome: `Voor het eerst in: ${veilig(g.titel.toLowerCase())}`,
  plek: `<a href="#/kaart/${encodeURIComponent(g.plek ?? '')}">${veilig(g.titel)}</a> gevonden en op de foto gezet`,
})[g.soort];
const beeld = { prestatie: 'prestatie', biome: 'biome', plek: 'camera' };

export function dagboekPagina(blad: HTMLElement, w: Wereld) {
  const dagen = Map.groupBy([...w.dagboek].reverse(), (g) => datum(g.tijd));
  blad.innerHTML = `<header class="c-kop"><h1 class="c-titel c-titel--groot">Dagboek</h1><p class="c-getypt">Nieuwste bovenaan.</p></header>
    ${[...dagen].map(([d, lijst]) => `<section class="c-vel c-vel--lijntjes"><h2 class="c-titel">${d[0]!.toUpperCase() + d.slice(1)}</h2>
      <ol class="c-dagboek">${lijst.map((g) => `<li class="c-dagboek__regel c-dagboek__regel--${g.soort}"><time datetime="${g.tijd}">${uur(g.tijd)}</time>${icoon(beeld[g.soort])}<span>${zin(g)}</span></li>`).join('')}</ol></section>`).join('')}`;
}
