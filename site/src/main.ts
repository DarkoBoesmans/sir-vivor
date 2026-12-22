import '@fontsource/caveat-brush/latin-400.css';
import '@fontsource/gaegu/latin-400.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import './styles/main.scss';
import { haal, type Wereld } from './lib/data';
import { veilig } from './lib/tekst';
import { overzichtPagina } from './paginas/overzicht';
import { plekkenPagina } from './paginas/plekken';
import { dagboekPagina } from './paginas/dagboek';
import { rugzakPagina } from './paginas/rugzak';
import { enchantenPagina } from './paginas/enchanten';

/** Een pagina vult de bento en geeft eventueel een opruimfunctie terug. */
type Pagina = (blad: HTMLElement, w: Wereld, deel: string) => void | (() => void) | Promise<void | (() => void)>;
const paginas: Record<string, { naam: string; toon: Pagina }> = {
  overview: { naam: 'Overview', toon: overzichtPagina },
  places: { naam: 'Places', toon: plekkenPagina },
  diary: { naam: 'Diary', toon: dagboekPagina },
  backpack: { naam: 'Backpack', toon: rugzakPagina },
  enchanting: { naam: 'Enchanting', toon: enchantenPagina },
};
// oude Nederlandse links blijven werken
const oud: Record<string, string> = { kaart: 'overview', plekken: 'places', dagboek: 'diary', rugzak: 'backpack', enchanten: 'enchanting' };
const VOET = '<p class="c-voet">Fan project by BloatedVirus. Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.</p>';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const blad = $('.c-bento'), tabs = $('.c-tabs'), kop = $('.c-rug__naam'), kijker = $<HTMLDialogElement>('.c-fotokijker');
let wereld: Wereld, opruimen: void | (() => void), huidig = '';

/** Tegels die scrollen zijn ook met het toetsenbord te bereiken. */
const bereikbaar = () => {
  blad.tabIndex = blad.scrollHeight > blad.clientHeight + 1 ? 0 : -1;
  for (const el of blad.querySelectorAll<HTMLElement>('.c-tegel__in')) {
    if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) el.tabIndex = 0; else el.removeAttribute('tabindex');
  }
};
new MutationObserver(bereikbaar).observe(blad, { childList: true, subtree: true });
addEventListener('resize', bereikbaar);

const adres = () => {
  const [ruw = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  const p = oud[ruw] ?? ruw;
  return { p: p in paginas ? p : 'overview', deel: decodeURIComponent(rest.join('/')) };
};

async function toon(eerste = false) {
  const { p, deel } = adres(), zelfde = p === huidig;
  const vul = async () => {
    opruimen?.();
    opruimen = undefined;
    blad.dataset.pagina = p;
    kop.textContent = p === 'overview' ? wereld.naam : paginas[p]!.naam;
    opruimen = await paginas[p]!.toon(blad, wereld, deel);
    blad.insertAdjacentHTML('beforeend', VOET);
  };
  tabs.innerHTML = Object.entries(paginas).map(([id, t]) => `<a class="c-tabs__tab" data-tab="${id}" href="#/${id}"${id === p ? ' aria-current="page"' : ''}>${t.naam}</a>`).join('');
  document.title = `${p === 'overview' ? wereld.naam : `${paginas[p]!.naam}, ${wereld.naam}`}, the scrapbook of a hardcore world`;
  huidig = p;
  if (!eerste && !zelfde && 'startViewTransition' in document && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await document.startViewTransition(vul).updateCallbackDone;
  } else await vul();
  if (!eerste && !zelfde) { blad.scrollTop = 0; blad.focus({ preventScroll: true }); }
}

document.addEventListener('click', async (e) => {
  const doel = e.target as Element, knop = doel.closest<HTMLElement>('[data-foto]'), kopie = doel.closest<HTMLElement>('[data-kopie]');
  if (knop) {
    const alt = veilig(knop.dataset.alt ?? '');
    kijker.innerHTML = `<img src="data/fotos/${encodeURIComponent(knop.dataset.foto!)}.webp" alt="${alt}"><div class="c-fotokijker__onder"><p>${alt}</p><button class="c-knop" type="button">Close photo</button></div>`;
    kijker.showModal();
  } else if (kopie) {
    try { await navigator.clipboard.writeText(kopie.dataset.kopie!); kopie.textContent = 'Copied'; } catch { kopie.textContent = kopie.dataset.kopie!; }
    setTimeout(() => (kopie.textContent = 'Copy coordinates'), 1800);
  }
});
kijker.addEventListener('click', (e) => { if (e.target === kijker || (e.target as Element).closest('button')) kijker.close(); });

/** Staat er nieuwe data online? Dan bijwerken zonder herladen, met behoud van scrollplek. */
async function ververs() {
  if (document.hidden || kijker.open || huidig === 'enchanting') return;
  try {
    const nieuw = await haal<Wereld>('wereld');
    if (nieuw.bijgewerkt === wereld.bijgewerkt && nieuw.plekken.length === wereld.plekken.length) return;
    wereld = nieuw;
    const stand = [blad, ...blad.querySelectorAll('.c-tegel__in')].map((el) => [el.scrollTop, el.scrollLeft] as const);
    await toon();
    [blad, ...blad.querySelectorAll('.c-tegel__in')].forEach((el, i) => el.scrollTo(stand[i]?.[1] ?? 0, stand[i]?.[0] ?? 0));
  } catch { /* offline: het oude blad blijft gewoon liggen */ }
}

try {
  wereld = await haal<Wereld>('wereld');
  await toon(true);
  addEventListener('hashchange', () => void toon());
  setInterval(() => void ververs(), 180_000);
} catch (fout) {
  console.error(fout);
  blad.innerHTML = '<section class="c-tegel"><h2 class="c-titel">The scrapbook will not open</h2><p class="c-notitie">The world data could not be loaded. Check your connection and reload the page.</p></section>';
}
