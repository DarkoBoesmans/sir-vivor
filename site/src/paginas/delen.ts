import { link, type PaginaId } from '../lib/adres';
import { openKaarten, type Gebeurtenis, type Item, type Plek, type Telling, type Wereld } from '../lib/data';
import { icoon } from '../lib/iconen';
import { afstand, datum, foto, getal, turf, uur, veilig } from '../lib/tekst';

/** Eén tegel in de bento: titel blijft staan, de inhoud scrolt. */
export const tegel = (vak: string, titel: string, html: string, soort = 'ruit', extra = '') =>
  `<section class="c-tegel c-tegel--${soort}" style="--vak:${vak}" data-vak="${vak}"><header class="c-tegel__kop"><h2 class="c-titel">${titel}</h2>${extra}</header><div class="c-tegel__in">${html}</div></section>`;
export const meer = (pagina: PaginaId, tekst: string) => `<a class="c-meer" href="${link(pagina)}">${tekst}</a>`;
export const leeg = (tekst: string) => `<p class="c-notitie">${tekst}</p>`;

export const polaroid = (p: Plek, i = 0) => {
  const f = p.fotos.at(-1 - i)!, alt = `${p.naam}, ${datum(f.tijd)} at ${uur(f.tijd)}`;
  return `<button class="c-foto" type="button" data-foto="${veilig(f.naam)}" data-alt="${veilig(alt)}" aria-label="Enlarge photo: ${veilig(alt)}"><img src="${foto(f.naam, true)}" alt="" width="720" height="405"></button>`;
};
const DIM: Record<string, string> = { the_nether: 'The Nether', the_end: 'The End' };
export const coordinaten = (p: { x: number; z: number; y?: number; dim?: string }) => `<dl class="c-label">
  <div><dt>X</dt><dd>${p.x}</dd></div>${p.y === undefined ? '' : `<div><dt>Y</dt><dd>${p.y}</dd></div>`}<div><dt>Z</dt><dd>${p.z}</dd></div>
  ${DIM[p.dim ?? ''] ? `<div><dt>Where</dt><dd>${DIM[p.dim!]}</dd></div>` : `<div><dt>Nether</dt><dd>${Math.floor(p.x / 8)} / ${Math.floor(p.z / 8)}</dd></div>`}</dl>`;
export const kopieerknop = (p: { x: number; y?: number; z: number }) =>
  `<button class="c-knop c-knop--stil" type="button" data-kopie="${[p.x, p.y, p.z].filter((v) => v !== undefined).join(' ')}">Copy coordinates</button>`;

export const basisVan = (w: Wereld) => w.plekken.find((p) => p.basis);
const vanBasis = (w: Wereld, p: { x: number; z: number }) => {
  const b = basisVan(w) ?? w.start;
  return `${getal(Math.round(Math.hypot(p.x - b.x, p.z - b.z)))} blocks from ${basisVan(w) ? 'base' : 'spawn'}`;
};

export const plekDetail = (p: Plek, w: Wereld, opKaart: boolean) => `${polaroid(p)}
  ${p.notitie ? `<p class="c-notitie">${veilig(p.notitie)}</p>` : ''}
  <p class="c-getypt">${p.naam !== p.type ? `${veilig(p.type)}. ` : ''}Found ${datum(p.fotos[0]!.tijd)} at ${uur(p.fotos[0]!.tijd)}${p.basis || p.dim !== 'overworld' ? '' : `, ${vanBasis(w, p)}`}.</p>
  ${coordinaten(p)}<div class="c-rij">${opKaart && p.dim === 'overworld' ? `<a class="c-knop" href="${veilig(link('overview', p.id))}">Show on map</a>` : ''}${kopieerknop(p)}</div>
  ${p.fotos.length > 1 ? `<div class="c-fotorij">${p.fotos.slice(0, -1).map((_, i) => polaroid(p, i + 1)).join('')}</div>` : ''}`;

export const schatten = (w: Wereld) => {
  const open = openKaarten(w);
  return open.length ? `<ul class="c-schatten">${open.map((k) => `<li><a href="${veilig(link('overview', k.id))}">${veilig(k.naam)}</a><span class="c-getypt">${k.x} / ${k.z}, ${vanBasis(w, k)}</span></li>`).join('')}</ul>`
    : leeg('No open treasure maps. Pick one up and carry it: the destination shows up here.');
};

const zin = (g: Gebeurtenis) => ({
  prestatie: `<strong>${veilig(g.titel)}</strong><span class="c-getypt">${veilig(g.uitleg ?? '')}</span>`,
  biome: `New biome: ${veilig(g.titel)}`,
  plek: `Photographed <a href="${veilig(link('overview', g.plek ?? ''))}">${veilig(g.titel)}</a>`,
})[g.soort];
const beeld = { prestatie: 'prestatie', biome: 'biome', plek: 'camera' };
export const regels = (lijst: Gebeurtenis[]) => `<ol class="c-dagboek">${lijst.map((g) => `<li class="c-dagboek__regel c-dagboek__regel--${g.soort}"><time datetime="${g.tijd}">${uur(g.tijd)}</time>${icoon(beeld[g.soort])}<span>${zin(g)}</span></li>`).join('')}</ol>`;

export const telling = (t: Telling[], anders: string) => (t.length ? `<ul class="c-telling">${t.map((x) => `<li><span>${veilig(x.naam)}</span><span class="c-turf" aria-hidden="true">${turf(x.aantal)}</span><b>${getal(x.aantal)}</b></li>`).join('')}</ul>` : leeg(anders));

const meter = (naam: string, waarde: number, klasse: string) => `<div class="c-meter"><span>${naam}</span><span class="c-meter__rij" role="img" aria-label="${getal(waarde / 2, 1)} out of 10">${Array.from({ length: 10 }, (_, i) => `<i class="${klasse}" data-vol="${waarde >= i * 2 + 2 ? 'heel' : waarde > i * 2 ? 'half' : 'leeg'}"></i>`).join('')}</span></div>`;
export const vitaal = (w: Wereld) => `${meter('Health', w.speler.leven, 'is-hart')}${meter('Food', w.speler.honger, 'is-bout')}
  ${!w.dood && w.speler.leven <= 6 ? `<p class="c-alarm">Only ${getal(w.speler.leven / 2, 1)} hearts left. Eat something!</p>` : ''}`;

/** Balken voor grootte: één kleur, waarde altijd ernaast. */
export const reis = (w: Wereld) => {
  const s = w.stats, rijen = ([['Walked', s.walk_one_cm], ['Sprinted', s.sprint_one_cm], ['By boat', s.boat_one_cm], ['On horseback', s.horse_one_cm], ['Swum', s.swim_one_cm], ['Climbed', s.climb_one_cm],
    ['By elytra', s.aviate_one_cm], ['By minecart', s.minecart_one_cm], ['Fallen', s.fall_one_cm]] as [string, number | undefined][]).filter((r): r is [string, number] => !!r[1]).sort((a, b) => b[1] - a[1]);
  return rijen.length ? `<dl class="c-balken">${rijen.map(([n, v]) => `<div style="--deel:${((v / rijen[0]![1]) * 100).toFixed(1)}%"><dt>${n}</dt><dd>${afstand(v)}</dd></div>`).join('')}</dl>` : leeg('No distance covered yet.');
};
export const paklijst = (i: Item): string => `<li>${i.aantal > 1 ? `<b>${getal(i.aantal)}×</b> ` : ''}${veilig(i.naam)}${i.inhoud ? `<ul>${i.inhoud.map(paklijst).join('')}</ul>` : ''}</li>`;
