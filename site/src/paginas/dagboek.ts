import type { Wereld } from '../lib/data';
import { datum, getal, speeltijd, veilig } from '../lib/tekst';
import { leeg, regels, reis, tegel } from './delen';

export function dagboekPagina(blad: HTMLElement, w: Wereld) {
  const dagen = Map.groupBy([...w.dagboek].reverse(), (g) => datum(g.tijd));
  const prestaties = w.dagboek.filter((g) => g.soort === 'prestatie').length;
  blad.innerHTML = tegel('log', 'What happened', dagen.size ? [...dagen].map(([d, l]) => `<h3 class="c-dag">${d}</h3>${regels(l)}`).join('') : leeg('Nothing written yet. Your first advancement starts the diary.'), 'lijn')
    + tegel('days', `${getal(w.dagen)} days survived`, `<dl class="c-paren"><div><dt>Time played</dt><dd>${speeltijd(w.gespeeld)}</dd></div><div><dt>Advancements</dt><dd>${prestaties}</dd></div><div><dt>Places found</dt><dd>${w.plekken.length}</dd></div></dl>`, 'kaft')
    + tegel('biomes', `${w.biomen.length} of ${w.biomenTotaal} biomes seen`, `<div class="c-voortgang" role="img" aria-label="${w.biomen.length} of ${w.biomenTotaal} biomes"><i style="--deel:${((w.biomen.length / Math.max(1, w.biomenTotaal)) * 100).toFixed(1)}%"></i></div><p class="c-notitie">${veilig(w.biomen.join(', ')) || 'None yet.'}</p>`)
    + tegel('travel', 'Distance covered', reis(w));
}
