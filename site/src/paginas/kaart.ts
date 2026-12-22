import { Kaart, type Speld } from '../kaart/kaart';
import { openKaarten, type Wereld } from '../lib/data';
import { icoon, icoonVoor } from '../lib/iconen';
import { datum, getal, uur, veilig, xz } from '../lib/tekst';
import { coordinaten, kopieerknop, polaroid } from './delen';

const lagen = { plek: 'Ontdekt', schat: 'Nog te bezoeken', zelf: 'Ik, bed en start' };

export function kaartPagina(blad: HTMLElement, w: Wereld, deel: string) {
  const open = openKaarten(w), boven = w.plekken.filter((p) => p.dim === 'overworld');
  const spelden: Speld[] = [
    { id: 'start', ...w.start, klasse: 'c-speld--zelf', html: icoon('vlag'), label: 'Startpunt van de wereld' },
    ...open.map((k) => ({ id: k.id, x: k.x, z: k.z, klasse: 'c-speld--schat', html: icoon('kruis'), label: `Nog te bezoeken: ${k.naam}` })),
    ...boven.map((p) => ({ id: p.id, x: p.x, z: p.z, klasse: 'c-speld--plek', html: icoon(icoonVoor(p.soort)), label: p.naam })),
    ...(w.bed?.dim === 'overworld' ? [{ id: 'bed', ...w.bed, klasse: 'c-speld--zelf', html: icoon('bed'), label: 'Mijn bed' }] : []),
    ...(w.speler.dim === 'overworld' ? [{ id: 'ik', x: w.speler.x, z: w.speler.z, klasse: 'c-speld--zelf c-speld--ik', html: icoon('ik'), label: 'Hier was ik het laatst' }] : []),
  ];
  blad.innerHTML = `
    <header class="c-kop"><h1 class="c-titel c-titel--groot">${veilig(w.naam)}</h1>
      <p class="c-getypt">${w.dood ? `Gevallen op dag ${getal(w.dagen)}.` : `Dag ${getal(w.dagen)} en nog in leven.`} ${w.hardcore ? 'Hardcore, dus één leven.' : ''}<br>Bijgewerkt ${datum(w.bijgewerkt)} om ${uur(w.bijgewerkt)}.</p></header>
    <div class="c-kaartblad">
      <section class="c-kaart" aria-label="Kaart van het ontdekte gebied">
        <div class="c-kaart__vlak"><canvas class="c-kaart__doek" tabindex="0" role="application" aria-label="Kaart. Pijltjes verschuiven, plus en min zoomen, nul toont alles."></canvas><div class="c-kaart__spelden"></div>
          <div class="c-kaart__knoppen"><button class="c-knop c-knop--rond" type="button" data-doe="in" aria-label="Inzoomen">+</button><button class="c-knop c-knop--rond" type="button" data-doe="uit" aria-label="Uitzoomen">−</button><button class="c-knop" type="button" data-doe="alles">Alles tonen</button></div>
          <output class="c-kaart__muis" aria-hidden="true"></output></div>
        <div class="c-kaart__balk">
          <fieldset class="c-lagen"><legend class="u-verborgen">Toon op de kaart</legend>${Object.entries(lagen).map(([id, n]) => `<label class="c-vink"><input type="checkbox" value="${id}" checked>${n}</label>`).join('')}</fieldset>
          <form class="c-ganaar"><label>X <input name="x" type="number" inputmode="numeric" required></label><label>Z <input name="z" type="number" inputmode="numeric" enterkeyhint="go" required></label><button class="c-knop" type="submit">Ga erheen</button></form>
        </div>
      </section>
      <aside class="c-kladje" aria-live="polite"></aside>
    </div>`;
  const $ = <T extends Element>(s: string) => blad.querySelector<T>(s)!;
  const klad = $<HTMLElement>('.c-kladje'), muis = $<HTMLOutputElement>('.c-kaart__muis');

  const kies = (id: string, vlieg = true) => {
    const s = spelden.find((x) => x.id === id), p = w.plekken.find((x) => x.id === id), k = open.find((x) => x.id === id);
    if (!s) return;
    kaart.kies(id);
    if (vlieg) kaart.naar(s.x, s.z);
    if (p) klad.innerHTML = `${polaroid(p, 0, false)}<h2 class="c-titel">${veilig(p.naam)}</h2>
      ${p.notitie ? `<p class="c-notitie">${veilig(p.notitie)}</p>` : ''}${p.naam !== p.type || (p.biome && !p.naam.includes(p.biome)) ? `<p class="c-getypt">${veilig([p.naam !== p.type ? p.type : '', p.biome].filter(Boolean).join(', '))}</p>` : ''}
      ${coordinaten(p)}${kopieerknop(p)}`;
    else klad.innerHTML = `<h2 class="c-titel">${veilig(k?.naam ?? s.label)}</h2>
      ${k ? '<p class="c-notitie">Hier ben ik nog niet geweest. De plek komt van een schatkaart.</p>' : ''}${coordinaten(s)}${kopieerknop(s)}`;
  };
  const kaart = new Kaart($('.c-kaart__vlak'), $('canvas'), $('.c-kaart__spelden'), {
    tegels: w.tegels, spelden, opKlik: (id) => kies(id), opMuis: (x, z) => (muis.textContent = `${Math.floor(x)} / ${Math.floor(z)}`),
  });

  $('.c-kaart__knoppen').addEventListener('click', (e) => {
    const d = (e.target as HTMLElement).dataset.doe;
    if (d === 'in') kaart.zoom(1.6); else if (d === 'uit') kaart.zoom(1 / 1.6); else if (d === 'alles') kaart.alles();
  });
  $('.c-lagen').addEventListener('change', () => {
    const aan = [...blad.querySelectorAll<HTMLInputElement>('.c-lagen input:checked')].map((i) => `c-speld--${i.value}`);
    kaart.filter((s) => aan.some((a) => s.klasse.includes(a)));
  });
  $<HTMLFormElement>('.c-ganaar').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target as HTMLFormElement);
    kaart.naar(Number(f.get('x')), Number(f.get('z')));
  });

  const laatste = [...boven].sort((a, b) => b.fotos.at(-1)!.tijd.localeCompare(a.fotos.at(-1)!.tijd))[0];
  if (deel) kies(deel);
  else if (laatste) kies(laatste.id, false);
  else klad.innerHTML = `<h2 class="c-titel">Nog geen foto's</h2><p class="c-notitie">Maak in het spel een screenshot met je coördinaten in beeld. De plek komt dan vanzelf op de kaart. Je start op ${xz(w.start)}.</p>`;
  return () => kaart.weg();
}
