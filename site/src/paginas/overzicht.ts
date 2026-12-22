import { Kaart, type Speld } from '../kaart/kaart';
import type { Wereld } from '../lib/data';
import { icoon, icoonVoor } from '../lib/iconen';
import { datum, getal, uur, veilig } from '../lib/tekst';
import { laatste } from './prestaties';
import { basisVan, coordinaten, kopieerknop, leeg, meer, plekDetail, polaroid, regels, tegel, telling, vitaal } from './delen';

const lagen = { plek: 'Discovered', schat: 'Treasure maps', zelf: 'Me, bed and spawn' };
let stand: [number, number, number] | null = null, gekozen = '';

export function overzichtPagina(blad: HTMLElement, w: Wereld, deel: string) {
  const boven = w.plekken.filter((p) => p.dim === 'overworld'), basis = basisVan(w);
  const nieuwste = [...w.plekken].sort((a, b) => b.fotos.at(-1)!.tijd.localeCompare(a.fotos.at(-1)!.tijd));
  const spelden: Speld[] = [
    { id: 'spawn', ...w.start, klasse: 'c-speld--zelf', html: icoon('vlag'), label: 'World spawn' },
    ...w.gevonden.map((k) => ({ id: k.id, x: k.x, z: k.z, klasse: 'c-speld--schat', html: icoon(icoonVoor(k.naam)), label: k.naam })),
    ...(w.bed?.dim === 'overworld' ? [{ id: 'bed', ...w.bed, klasse: 'c-speld--zelf', html: icoon('bed'), label: 'My bed' }] : []),
    ...(w.speler.dim === 'overworld' ? [{ id: 'me', x: w.speler.x, z: w.speler.z, klasse: 'c-speld--zelf c-speld--ik', html: icoon('ik'), label: 'Where I was last' }] : []),
    ...boven.filter((p) => !p.basis).map((p) => ({ id: p.id, x: p.x, z: p.z, klasse: 'c-speld--plek', html: icoon(icoonVoor(p.soort)), label: p.naam })),
    ...(basis?.dim === 'overworld' ? [{ id: basis.id, x: basis.x, z: basis.z, klasse: 'c-speld--plek c-speld--basis', html: icoon('basis'), label: basis.naam }] : []),
  ];
  blad.innerHTML = tegel('status', w.dood ? `Died on day ${getal(w.dagen)}` : `Day ${getal(w.dagen)}, still alive`,
      `${vitaal(w)}<p class="c-getypt">${w.hardcore ? 'One life. ' : ''}Updated ${datum(w.bijgewerkt)}, ${uur(w.bijgewerkt)}.</p>
      <p class="c-getypt" data-status hidden></p>
      ${basis ? `<button class="c-knop c-knop--basis" type="button" data-naar="${veilig(basis.id)}">${icoon('basis')}Base at ${basis.x} / ${basis.y} / ${basis.z}</button>` : ''}`, 'kaft')
    + `<section class="c-tegel c-tegel--kaart" style="--vak:map" data-vak="map" aria-label="Map of the discovered world"><div class="c-kaart__vlak">
        <canvas class="c-kaart__doek" tabindex="0" role="application" aria-label="Map. Arrow keys move, plus and minus zoom, zero shows everything."></canvas><div class="c-kaart__spelden"></div>
        <div class="c-kaart__knoppen"><button class="c-knop c-knop--rond" type="button" data-doe="in" aria-label="Zoom in">+</button><button class="c-knop c-knop--rond" type="button" data-doe="uit" aria-label="Zoom out">−</button><button class="c-knop" type="button" data-doe="alles">Show all</button></div>
        <output class="c-kaart__muis" aria-hidden="true"></output></div>
        <div class="c-kaart__balk"><fieldset class="c-lagen"><legend class="u-verborgen">Show on the map</legend>${Object.entries(lagen).filter(([id]) => id !== 'schat' || w.gevonden.length).map(([id, n]) => `<label class="c-vink"><input type="checkbox" value="${id}" checked>${n}</label>`).join('')}</fieldset>
        <form class="c-ganaar"><label>X <input name="x" type="number" inputmode="numeric" required></label><label>Z <input name="z" type="number" inputmode="numeric" enterkeyhint="go" required></label><button class="c-knop" type="submit">Go</button></form></div></section>`
    + tegel('place', '', '', 'ruit')
    + tegel('diary', 'Diary', w.dagboek.length ? regels([...w.dagboek].reverse().slice(0, 8)) : leeg('Nothing written yet.'), 'lijn', meer('diary', 'Read it all'))
    + tegel('photos', 'Latest photos', nieuwste.length ? `<div class="c-strook">${nieuwste.slice(0, 12).map((p) => `<figure>${polaroid(p)}<figcaption>${veilig(p.naam)}</figcaption></figure>`).join('')}</div>` : leeg('No photos yet.'), 'los', meer('places', `All ${w.plekken.length} places`))
    + tegel('feats', 'Achievements', laatste(w), 'lijn', meer('achievements', 'See all'))
    + tegel('kills', 'Defeated', telling(w.verslagen, 'Nobody. Keep it peaceful.'), 'ruit', meer('backpack', 'More stats'));

  const $ = <T extends Element>(s: string) => blad.querySelector<T>(s)!;
  const klad = $<HTMLElement>('[data-vak=place]'), muis = $<HTMLOutputElement>('.c-kaart__muis');
  klad.setAttribute('aria-live', 'polite');
  const vul = (titel: string, html: string) => { klad.querySelector('h2')!.textContent = titel; const i = klad.querySelector('.c-tegel__in')!; i.innerHTML = html; i.scrollTop = 0; };
  const kies = (id: string, vlieg = true) => {
    const s = spelden.find((x) => x.id === id), p = w.plekken.find((x) => x.id === id), k = w.gevonden.find((x) => x.id === id);
    if (!s) return false;
    gekozen = id;
    kaart.kies(id);
    if (vlieg) kaart.naar(s.x, s.z);
    if (p) vul(p.naam, plekDetail(p, w, false));
    else vul(k?.naam ?? s.label, `${k ? '<p class="c-notitie">Found with a treasure map. Take a screenshot there to add a photo.</p>' : ''}${coordinaten(s)}${kopieerknop(s)}`);
    return true;
  };
  const kaart = new Kaart($('.c-kaart__vlak'), $('canvas'), $('.c-kaart__spelden'), {
    tegels: w.tegels, spelden, begin: stand, opKlik: (id) => kies(id), opMuis: (x, z) => (muis.textContent = `${Math.floor(x)} / ${Math.floor(z)}`),
  });
  $('.c-kaart__knoppen').addEventListener('click', (e) => {
    const d = (e.target as HTMLElement).dataset.doe;
    if (d === 'in') kaart.zoom(1.6); else if (d === 'uit') kaart.zoom(1 / 1.6); else if (d === 'alles') kaart.alles();
  });
  blad.querySelector<HTMLElement>('[data-naar]')?.addEventListener('click', (e) => { kies((e.currentTarget as HTMLElement).dataset.naar!); klad.scrollIntoView({ block: 'nearest' }); });
  $('.c-lagen').addEventListener('change', () => {
    const aan = [...blad.querySelectorAll<HTMLInputElement>('.c-lagen input:checked')].map((i) => `c-speld--${i.value}`);
    kaart.filter((s) => aan.some((a) => s.klasse.includes(a)));
  });
  $<HTMLFormElement>('.c-ganaar').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target as HTMLFormElement);
    kaart.naar(Number(f.get('x')), Number(f.get('z')));
  });
  if (!(deel && deel !== gekozen && kies(deel)) && !(gekozen && kies(gekozen, false)) && !kies((basis ?? nieuwste[0])?.id ?? '', false))
    vul('No photos yet', leeg('Take a screenshot in the game with your coordinates visible. The place then appears on the map by itself.'));
  return () => { stand = kaart.stand(); kaart.weg(); };
}
