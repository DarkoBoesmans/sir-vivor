import type { Plek } from '../lib/data';
import { datum, foto, uur, veilig } from '../lib/tekst';

export const polaroid = (p: Plek, i = 0, lui = true) => {
  const f = p.fotos.at(-1 - i) ?? p.fotos[0]!;
  const alt = `${p.naam}, ${datum(f.tijd)} om ${uur(f.tijd)}`;
  return `<button class="c-foto" type="button" data-foto="${veilig(f.naam)}" data-alt="${veilig(alt)}" aria-label="Foto vergroten: ${veilig(alt)}">
    <img src="${foto(f.naam, true)}" alt="" width="720" height="405"${lui ? ' loading="lazy"' : ''}></button>`;
};
const DIM: Record<string, string> = { the_nether: 'in de Nether', the_end: 'in de End' };
export const coordinaten = (p: { x: number; z: number; y?: number; dim?: string }) => `<dl class="c-label">
  <div><dt>X</dt><dd>${p.x}</dd></div>${p.y === undefined ? '' : `<div><dt>Y</dt><dd>${p.y}</dd></div>`}<div><dt>Z</dt><dd>${p.z}</dd></div>
  ${DIM[p.dim ?? ''] ? `<div class="c-label__breed"><dt>Waar</dt><dd>${DIM[p.dim!]}</dd></div>` : `<div class="c-label__breed"><dt>Nether</dt><dd>${Math.floor(p.x / 8)} / ${Math.floor(p.z / 8)}</dd></div>`}</dl>`;
export const kopieerknop = (p: { x: number; y?: number; z: number }) =>
  `<button class="c-knop c-knop--stil" type="button" data-kopie="${[p.x, p.y, p.z].filter((v) => v !== undefined).join(' ')}">Kopieer coördinaten</button>`;

document.addEventListener('click', async (e) => {
  const k = (e.target as Element).closest<HTMLElement>('[data-kopie]');
  if (!k) return;
  const oud = k.textContent;
  try { await navigator.clipboard.writeText(k.dataset.kopie!); k.textContent = 'Gekopieerd'; } catch { k.textContent = k.dataset.kopie!; }
  setTimeout(() => (k.textContent = oud), 1800);
});
