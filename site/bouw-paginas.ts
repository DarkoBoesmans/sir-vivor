import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { NAMEN, SITE, link, pad, tabs, type PaginaId } from './src/lib/adres';
import type { Wereld } from './src/lib/data';
import { behaald, meta } from './src/lib/seo';
import { datum, veilig } from './src/lib/tekst';

const lijst = (l: string[]) => (l.length ? `<ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');

/** Wat zoekmachines en bezoekers zonder JavaScript lezen. */
const inhoud = (w: Wereld, p: PaginaId) => ({
  overview: lijst(w.plekken.map((x) => `<a href="${veilig(link('overview', x.id))}">${veilig(x.naam)}</a> at ${x.x} / ${x.y} / ${x.z}`)),
  places: lijst(w.plekken.map((x) => `${veilig(x.naam)}: X ${x.x}, Y ${x.y}, Z ${x.z}. ${veilig(x.notitie)}`)),
  diary: lijst([...w.dagboek].reverse().map((g) => `${datum(g.tijd)}: ${{ prestatie: '', biome: 'New biome: ', plek: 'Photographed ' }[g.soort]}${veilig(g.titel)}`)),
  backpack: lijst(w.rugzak.map((i) => `${i.aantal}× ${veilig(i.naam)}`)),
  achievements: lijst(behaald(w).map((a) => `${veilig(a.titel)}: ${veilig(a.uitleg)}`)),
  enchanting: '',
  mods: lijst(w.mods.mods.map((m) => `${veilig(m.naam)}: ${veilig(m.wat)}`)),
})[p];

/** Maakt van de ene index.html een echte pagina per tab, plus de sitemap. */
export function bouwPaginas(): Plugin {
  let uit = 'dist';
  return {
    name: 'bouw-paginas',
    apply: 'build',
    configResolved(c) { uit = c.build.outDir; },
    closeBundle() {
      if (!existsSync(`${uit}/index.html`)) return;
      const w = JSON.parse(readFileSync(`${uit}/data/wereld.json`, 'utf8')) as Wereld;
      const sjabloon = readFileSync(`${uit}/index.html`, 'utf8');
      // andere cijfers = ander adres, anders blijven apps de oude kaart tonen
      const beeld = `${SITE}share.jpg?v=${createHash('sha1').update(readFileSync(`${uit}/share.jpg`)).digest('hex').slice(0, 8)}`;
      const ids = Object.keys(NAMEN) as PaginaId[];
      for (const p of ids) {
        const { titel, tekst } = meta(w, p), url = SITE + pad(p), kop = p === 'overview' ? w.naam : NAMEN[p];
        const alt = `Scrapbook page of ${w.naam}: a map of the discovered world, photos, and the number of days, places, biomes and achievements`;
        const maker = { '@type': 'Person', name: 'BloatedVirus' };
        const ld = { '@context': 'https://schema.org', '@graph': [
          { '@type': 'WebSite', '@id': `${SITE}#site`, url: SITE, name: w.naam, inLanguage: 'en', author: maker, about: { '@type': 'VideoGame', name: 'Minecraft' } },
          { '@type': 'WebPage', url, name: titel, description: tekst, inLanguage: 'en', isPartOf: { '@id': `${SITE}#site` }, dateModified: w.bijgewerkt, primaryImageOfPage: beeld, author: maker },
          ...(p === 'overview' ? [] : [{ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: w.naam, item: SITE }, { '@type': 'ListItem', position: 2, name: kop, item: url }] }]),
        ] };
        const v = { titel, tekst, url, beeld, naam: w.naam, alt };
        const html = sjabloon
          .replace(/%(titel|tekst|url|beeld|naam|alt)%/g, (_, k: keyof typeof v) => veilig(v[k]))
          .replace('<!--ld-->', () => `<script type="application/ld+json">${JSON.stringify(ld).replaceAll('<', '\\u003c')}</script>`)
          .replace('<!--kop-->', () => veilig(kop))
          .replace('<!--tabs-->', () => tabs(p))
          .replace('<!--inhoud-->', () => `<section class="c-tegel c-tegel--ruit"><div class="c-tegel__in c-voorblad"><p class="c-notitie">${veilig(tekst)}</p>${inhoud(w, p)}</div></section>`);
        mkdirSync(`${uit}/${pad(p)}`, { recursive: true });
        writeFileSync(`${uit}/${pad(p)}index.html`, html);
      }
      writeFileSync(`${uit}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${ids.map((p) => `<url><loc>${SITE}${pad(p)}</loc><lastmod>${w.bijgewerkt}</lastmod></url>`).join('\n')}\n</urlset>\n`);
    },
  };
}
