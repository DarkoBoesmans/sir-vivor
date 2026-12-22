import '@fontsource/caveat-brush/latin-400.css';
import '@fontsource/gaegu/latin-400.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import './styles/main.scss';
import { haal, type Wereld } from './lib/data';
import { veilig } from './lib/tekst';
import { kaartPagina } from './paginas/kaart';
import { plekkenPagina } from './paginas/plekken';
import { dagboekPagina } from './paginas/dagboek';
import { rugzakPagina } from './paginas/rugzak';
import { enchantenPagina } from './paginas/enchanten';

/** Een pagina vult het blad en geeft eventueel een opruimfunctie terug. */
export type Pagina = (blad: HTMLElement, w: Wereld, deel: string) => void | (() => void) | Promise<void | (() => void)>;
const paginas: Record<string, { naam: string; toon: Pagina }> = {
  kaart: { naam: 'Kaart', toon: kaartPagina },
  plekken: { naam: 'Plekken', toon: plekkenPagina },
  dagboek: { naam: 'Dagboek', toon: dagboekPagina },
  rugzak: { naam: 'Rugzak', toon: rugzakPagina },
  enchanten: { naam: 'Enchanten', toon: enchantenPagina },
};

const blad = document.querySelector<HTMLElement>('.c-blad')!;
const tabs = document.querySelector<HTMLElement>('.c-tabs')!;
const kijker = document.querySelector<HTMLDialogElement>('.c-fotokijker')!;
let wereld: Wereld, opruimen: void | (() => void), huidig = '';

const adres = () => {
  const [p = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  return { p: p in paginas ? p : 'kaart', deel: decodeURIComponent(rest.join('/')) };
};

async function toon(eerste = false) {
  const { p, deel } = adres();
  const vul = async () => {
    opruimen?.();
    opruimen = undefined;
    blad.dataset.pagina = p;
    opruimen = await paginas[p]!.toon(blad, wereld, deel);
  };
  tabs.innerHTML = Object.entries(paginas).map(([id, t]) => `<a class="c-tabs__tab" data-tab="${id}" href="#/${id}"${id === p ? ' aria-current="page"' : ''}>${t.naam}</a>`).join('');
  document.title = `${p === 'kaart' ? wereld.naam : `${paginas[p]!.naam}, ${wereld.naam}`}, plakboek van een hardcore wereld`;
  const zelfde = p === huidig;
  huidig = p;
  if (!eerste && !zelfde && 'startViewTransition' in document && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await document.startViewTransition(vul).updateCallbackDone;
  } else await vul();
  if (!eerste && !zelfde) { scrollTo(0, 0); blad.focus({ preventScroll: true }); }
}

// foto's openen overal op dezelfde manier
document.addEventListener('click', (e) => {
  const knop = (e.target as Element).closest<HTMLElement>('[data-foto]');
  if (!knop) return;
  kijker.innerHTML = `<img src="data/fotos/${encodeURIComponent(knop.dataset.foto!)}.webp" alt="${veilig(knop.dataset.alt ?? '')}">
    <div class="c-fotokijker__onder"><p>${veilig(knop.dataset.alt ?? '')}</p><button class="c-knop" type="button">Foto sluiten</button></div>`;
  kijker.showModal();
});
kijker.addEventListener('click', (e) => { if (e.target === kijker || (e.target as Element).closest('button')) kijker.close(); });

/** Staat er nieuwe data online? Dan bijwerken zonder herladen. */
async function ververs() {
  if (document.hidden || kijker.open || huidig === 'enchanten') return;
  try {
    const nieuw = await haal<Wereld>('wereld');
    if (nieuw.bijgewerkt === wereld.bijgewerkt && nieuw.plekken.length === wereld.plekken.length) return;
    wereld = nieuw;
    await toon();
  } catch { /* offline: het oude blad blijft gewoon liggen */ }
}

try {
  wereld = await haal<Wereld>('wereld');
  await toon(true);
  addEventListener('hashchange', () => void toon());
  setInterval(() => void ververs(), 180_000);
} catch (fout) {
  console.error(fout);
  blad.innerHTML = '<h1 class="c-titel">Het plakboek gaat niet open</h1><p class="c-notitie">De gegevens van de wereld konden niet geladen worden. Kijk je verbinding na en herlaad de pagina.</p>';
}
