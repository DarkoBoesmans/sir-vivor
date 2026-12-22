import type { Wereld } from '../lib/data';
import { foto, getal, uur, veilig } from '../lib/tekst';
import { leeg, plekDetail, schatten, tegel } from './delen';

let gekozen = '';
export function plekkenPagina(blad: HTMLElement, w: Wereld) {
  const lijst = [...w.plekken].reverse().sort((a, b) => Number(b.basis) - Number(a.basis));
  const los = w.losseFotos.map((f) => `<button class="c-plek" type="button" data-foto="${veilig(f.naam)}" data-alt="Photo without coordinates, ${uur(f.tijd)}"><img src="${foto(f.naam, true)}" alt="" loading="lazy" width="720" height="405"><span class="c-plek__naam">No coordinates</span></button>`);
  blad.innerHTML = `<section class="c-tegel c-tegel--los" style="--vak:wall" data-vak="wall" aria-label="All places"><div class="c-tegel__in"><div class="c-muur">${lijst.map((p) => `<button class="c-plek${p.basis ? ' c-plek--groot' : ''}" type="button" data-plek="${veilig(p.id)}" aria-pressed="false">
      <img src="${foto(p.fotos.at(-1)!.naam, !p.basis)}" alt="" loading="lazy" width="720" height="405"><span class="c-plek__naam">${veilig(p.naam)}</span><span class="c-plek__xyz">${p.x} / ${p.z}</span></button>`).join('')}${los.join('')}</div>${lijst.length + los.length ? '' : leeg('No places yet. Take a screenshot in the game with your coordinates visible.')}</div></section>`
    + tegel('detail', '', '', 'ruit')
    + tegel('quests', 'To visit', schatten(w), 'lijn')
    + tegel('naming', `${getal(w.plekken.length)} ${w.plekken.length === 1 ? 'place' : 'places'} found`, '<p class="c-getypt">Name a place or write a note in <a href="https://github.com/DarkoBoesmans/sir-vivor/edit/main/logbook.json">the logbook on GitHub</a>.</p>', 'kaft');
  const vak = blad.querySelector<HTMLElement>('[data-vak=detail]')!;
  vak.setAttribute('aria-live', 'polite');
  const kies = (id: string | undefined) => {
    const p = lijst.find((x) => x.id === id) ?? lijst[0];
    const binnen = vak.querySelector('.c-tegel__in')!;
    if (!p) { vak.querySelector('h2')!.textContent = 'Nothing here yet'; return; }
    gekozen = p.id;
    vak.querySelector('h2')!.textContent = p.naam;
    binnen.innerHTML = plekDetail(p, w, true);
    binnen.scrollTop = 0;
    for (const k of blad.querySelectorAll<HTMLElement>('[data-plek]')) k.setAttribute('aria-pressed', String(k.dataset.plek === p.id));
  };
  blad.querySelector('.c-muur')!.addEventListener('click', (e) => {
    const k = (e.target as Element).closest<HTMLElement>('[data-plek]');
    if (!k) return;
    kies(k.dataset.plek);
    if (matchMedia('(max-width: 62rem)').matches) vak.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  kies(gekozen);
}
