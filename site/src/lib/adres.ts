/** Echte adressen per pagina, zodat elke pagina een eigen titel en deelkaart heeft. */
export const WORTEL = '/sir-vivor/';
export const SITE = `https://darkoboesmans.github.io${WORTEL}`;
export const NAMEN = { overview: 'Overview', places: 'Places', diary: 'Diary', backpack: 'Backpack', achievements: 'Achievements', enchanting: 'Enchanting', mods: 'Mods' };
export type PaginaId = keyof typeof NAMEN;

export const pad = (p: PaginaId) => (p === 'overview' ? '' : `${p}/`);
export const link = (p: PaginaId, deel = '') => `${WORTEL}${pad(p)}${deel && `#${encodeURIComponent(deel)}`}`;
export const isPagina = (p: string): p is PaginaId => p in NAMEN;
export const tabs = (huidig: PaginaId) => (Object.keys(NAMEN) as PaginaId[]).map((id) => `<a class="c-tabs__tab" data-tab="${id}" href="${link(id)}"${id === huidig ? ' aria-current="page"' : ''}>${NAMEN[id]}</a>`).join('');

// links van vroeger: #/places, en de Nederlandse namen daarvoor
const oud: Record<string, PaginaId> = { kaart: 'overview', plekken: 'places', dagboek: 'diary', rugzak: 'backpack', enchanten: 'enchanting' };
export function lees(pathname: string, hash: string): { p: PaginaId; deel: string; oud: boolean } {
  const veilig = (s: string) => { try { return decodeURIComponent(s); } catch { return ''; } };
  if (hash.startsWith('#/')) {
    const [ruw = '', ...rest] = hash.slice(2).split('/'), p = oud[ruw] ?? ruw;
    return { p: isPagina(p) ? p : 'overview', deel: veilig(rest.join('/')), oud: true };
  }
  const p = pathname.slice(WORTEL.length).split('/')[0]!;
  return { p: isPagina(p) ? p : 'overview', deel: veilig(hash.slice(1)), oud: false };
}
