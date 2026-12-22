import type { Item, Telling, Wereld } from '../lib/data';
import { afstand, getal, speeltijd, turf, veilig } from '../lib/tekst';

const plaats: Record<string, string> = { head: 'Hoofd', chest: 'Borst', legs: 'Benen', feet: 'Voeten', offhand: 'Andere hand' };
const item = (i: Item): string => `<li>${i.aantal > 1 ? `<b>${i.aantal}×</b> ` : ''}${veilig(i.naam)}${i.inhoud ? `<ul>${i.inhoud.map(item).join('')}</ul>` : ''}</li>`;
const lijst = (t: Telling[]) => `<ul class="c-telling">${t.map((x) => `<li><span>${veilig(x.naam)}</span><span class="c-turf" aria-hidden="true">${turf(x.aantal)}</span><b>${getal(x.aantal)}</b></li>`).join('')}</ul>`;
const meter = (naam: string, waarde: number, klasse: string) => `<div class="c-meter"><span>${naam}</span><span class="c-meter__rij" role="img" aria-label="${waarde / 2} van 10">${Array.from({ length: 10 }, (_, i) => `<i class="${klasse}" data-vol="${waarde >= i * 2 + 2 ? 'heel' : waarde > i * 2 ? 'half' : 'leeg'}"></i>`).join('')}</span></div>`;

export function rugzakPagina(blad: HTMLElement, w: Wereld) {
  const s = w.stats, reis: [string, number | undefined][] = [
    ['Gewandeld', s.walk_one_cm], ['Gelopen', s.sprint_one_cm], ['Gevaren', s.boat_one_cm], ['Te paard', s.horse_one_cm], ['Gezwommen', s.swim_one_cm],
    ['Geklommen', s.climb_one_cm], ['Met elytra', s.aviate_one_cm], ['In een mijnkar', s.minecart_one_cm], ['Gevallen', s.fall_one_cm]];
  blad.innerHTML = `<header class="c-kop"><h1 class="c-titel c-titel--groot">Rugzak</h1><p class="c-getypt">${speeltijd(w.gespeeld)} gespeeld.<br>Level ${w.speler.level}.</p></header>
    <div class="c-spreiding">
      <div>
      <section class="c-vel"><h2 class="c-titel">Hoe het met me gaat</h2>${meter('Leven', w.speler.leven, 'is-hart')}${meter('Honger', w.speler.honger, 'is-bout')}
        <dl class="c-paren">${Object.entries(plaats).filter(([k]) => w.uitrusting[k]).map(([k, n]) => `<div><dt>${n}</dt><dd>${veilig(w.uitrusting[k]!.naam)}</dd></div>`).join('')}</dl></section>
      <section class="c-vel"><h2 class="c-titel">Afgelegde weg</h2><dl class="c-paren">${reis.filter(([, v]) => v).map(([n, v]) => `<div><dt>${n}</dt><dd>${afstand(v!)}</dd></div>`).join('')}</dl></section>
      <section class="c-vel"><h2 class="c-titel">Verslagen</h2>${lijst(w.verslagen)}</section>
      </div><div>
      <section class="c-vel"><h2 class="c-titel">Gedolven</h2>${lijst(w.gedolven)}</section>
      <section class="c-vel"><h2 class="c-titel">Zelf gemaakt</h2>${lijst(w.gemaakt)}</section>
      <section class="c-vel"><h2 class="c-titel">Biomen gezien</h2><p class="c-getypt">${w.biomen.length} van ${w.biomenTotaal}</p><p class="c-notitie">${veilig(w.biomen.join(', '))}</p></section>
      </div>
    </div>
    <section class="c-vel c-vel--lijntjes"><h2 class="c-titel">Wat ik bij me heb</h2><ul class="c-paklijst">${[...w.rugzak].sort((a, b) => (a.vak ?? 0) - (b.vak ?? 0)).map(item).join('')}</ul></section>`;
}
