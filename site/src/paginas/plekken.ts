import { openKaarten, type Wereld } from '../lib/data';
import { datum, foto, uur, veilig } from '../lib/tekst';
import { coordinaten, kopieerknop, polaroid } from './delen';

const afstandTot = (w: Wereld, p: { x: number; z: number }) => Math.round(Math.hypot(p.x - w.speler.x, p.z - w.speler.z));

export function plekkenPagina(blad: HTMLElement, w: Wereld) {
  const open = openKaarten(w);
  blad.innerHTML = `<header class="c-kop"><h1 class="c-titel c-titel--groot">Plekken</h1>
      <p class="c-getypt">${w.plekken.length} ontdekt en gefotografeerd.<br>${open.length} op een schatkaart, nog te bezoeken.</p></header>
    <ul class="c-plakwand">${[...w.plekken].reverse().map((p) => `<li class="c-plek">
      ${polaroid(p)}<h2 class="c-titel">${veilig(p.naam)}</h2>
      <p class="c-getypt">${p.naam !== p.type ? `${veilig(p.type)}. ` : ''}Gevonden ${datum(p.fotos[0]!.tijd)}, ${uur(p.fotos[0]!.tijd)}.${p.fotos.length > 1 ? ` ${p.fotos.length} foto's.` : ''}</p>
      ${p.notitie ? `<p class="c-notitie">${veilig(p.notitie)}</p>` : ''}${coordinaten(p)}
      <div class="c-plek__knoppen">${p.dim === 'overworld' ? `<a class="c-knop" href="#/kaart/${encodeURIComponent(p.id)}">Toon op kaart</a>` : ''}${kopieerknop(p)}</div>
      ${p.fotos.length > 1 ? `<div class="c-plek__meer">${p.fotos.slice(0, -1).reverse().map((_, i) => polaroid(p, i + 1)).join('')}</div>` : ''}</li>`).join('')}</ul>
    ${open.length ? `<section class="c-vel"><h2 class="c-titel">Nog te bezoeken</h2><ul class="c-schatten">${open.map((k) => `<li><a href="#/kaart/${encodeURIComponent(k.id)}">${veilig(k.naam)}</a>
      <span class="c-getypt">${k.x} / ${k.z}, op ${afstandTot(w, k).toLocaleString('nl-BE')} blokken van waar ik laatst was</span></li>`).join('')}</ul></section>` : ''}
    ${w.losseFotos.length ? `<section class="c-vel"><h2 class="c-titel">Losse foto's</h2><p class="c-notitie">Op deze foto's staan geen leesbare coördinaten.</p><div class="c-plek__meer">${w.losseFotos.map((f) => `<button class="c-foto" type="button" data-foto="${veilig(f.naam)}" data-alt="Foto van ${datum(f.tijd)}" aria-label="Foto vergroten"><img src="${foto(f.naam, true)}" alt="" loading="lazy" width="720" height="405"></button>`).join('')}</div></section>` : ''}
    <p class="c-notitie">Een plek een eigen naam of verhaal geven? <a href="https://github.com/DarkoBoesmans/sir-vivor/edit/main/logboek.json">Pas het logboek aan op GitHub</a>.</p>`;
}
