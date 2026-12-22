import type { Prestatie, Wereld } from '../lib/data';
import { icoon } from '../lib/iconen';
import { behaald } from '../lib/seo';
import { datum, uur, veilig } from '../lib/tekst';
import { leeg, tegel } from './delen';

const soort = { task: '', goal: 'Goal. ', challenge: 'Challenge. ' };
const balk = (a: number, b: number, naam: string) => `<div class="c-voortgang" role="img" aria-label="${veilig(naam)}: ${a} of ${b}"><i style="--deel:${((a / Math.max(1, b)) * 100).toFixed(1)}%"></i></div>`;
export const zegel = (p: Prestatie) => `<span class="c-zegel c-zegel--${p.soort}${p.tijd ? '' : ' c-zegel--open'}">${p.icoon ? `<img src="${p.icoon}" alt="" width="32" height="32">` : icoon('prestatie')}</span>`;
const kaartje = (p: Prestatie) => `<li class="c-prestatie">${zegel(p)}<div><h3 class="c-prestatie__naam">${veilig(p.titel)}</h3><p class="c-getypt">${soort[p.soort]}${veilig(p.uitleg)}</p>
  ${p.tijd ? `<time class="c-getypt" datetime="${p.tijd}">${datum(p.tijd)}, ${uur(p.tijd)}</time>` : ''}${p.stap ? `${balk(...p.stap, p.titel)}<p class="c-getypt">${p.stap[0]} of ${p.stap[1]}</p>` : ''}</div></li>`;
const lijst = (l: Prestatie[], anders: string) => (l.length ? `<ul class="c-prestaties">${l.map(kaartje).join('')}</ul>` : leeg(anders));

export function prestatiesPagina(blad: HTMLElement, w: Wereld) {
  const klaar = behaald(w), open = w.prestaties.filter((p) => !p.tijd), bezig = open.filter((p) => p.stap?.[0]);
  bezig.sort((a, b) => b.stap![0] / b.stap![1] - a.stap![0] / a.stap![1]);
  const totaal = w.prestatieGroepen.reduce((s, g) => s + g.van, 0);
  blad.innerHTML = tegel('count', `${klaar.length} of ${totaal} earned`, `<dl class="c-groepen">${w.prestatieGroepen.map((g) => `<div><dt>${veilig(g.naam)}</dt><dd>${g.klaar} of ${g.van}</dd><dd>${balk(g.klaar, g.van, g.naam)}</dd></div>`).join('')}</dl>`, 'kaft')
    + tegel('earned', 'Earned', lijst(klaar, 'None yet. Open your inventory to earn the first one.'))
    + tegel('busy', 'Underway', lijst(bezig, 'Nothing half finished right now.'), 'lijn')
    + tegel('next', 'Within reach', lijst(open.filter((p) => !bezig.includes(p)), 'Nothing new in sight. Earn one to reveal the next.'), 'lijn');
}

export const laatste = (w: Wereld) => {
  const l = behaald(w).slice(0, 12);
  return l.length ? `<ul class="c-laatste">${l.map((p) => `<li>${zegel(p)}<span>${veilig(p.titel)}</span></li>`).join('')}</ul>` : leeg('None yet.');
};
