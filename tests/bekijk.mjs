// Opent elke pagina op 5 vensters en met 3 datasets (echt, leeg, extreem):
// past alles in 100vw × 100vh, geen consolefouten, axe schoon.
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
const eis = createRequire(new URL('../site/package.json', import.meta.url));
const { chromium } = eis('playwright');
const axe = readFileSync(eis.resolve('axe-core/axe.min.js'), 'utf8');
const [basis = 'http://localhost:4175/sir-vivor/', uit = '/tmp/sir-vivor'] = process.argv.slice(2);
mkdirSync(uit, { recursive: true });

const data = {
  echt: (w) => w,
  leeg: (w) => ({ ...w, plekken: [], losseFotos: [], gevonden: [], tegels: [], dagboek: [], biomen: [], rugzak: [], prestaties: [], prestatieGroepen: w.prestatieGroepen.map((g) => ({ ...g, klaar: 0 })), uitrusting: {}, stats: {}, verslagen: [], gedolven: [], gemaakt: [], mods: { lader: 'Fabric', pack: null, mods: [], packs: [], shader: null }, bed: null, dagen: 0 }),
  extreem: (w) => ({ ...w, dagen: 12843, dood: true, speler: { ...w.speler, leven: 0.5, level: 1284 },
    plekken: Array.from({ length: 60 }, (_, i) => ({ ...w.plekken[i % w.plekken.length], id: `x-${i}`, basis: i === 7, x: -29999984 + i * 900, z: 29999984,
      naam: i % 3 ? 'Jo' : 'The old mangrove lighthouse Aleksandra Wiśniewska-Kowalczyk and I built after the third raid', notitie: i % 2 ? '' : 'Bring at least two stacks of torches, the cave under the lighthouse goes all the way down to bedrock.' })),
    verslagen: Array.from({ length: 70 }, (_, i) => ({ naam: i % 2 ? 'Zombified Piglin' : 'Bat', aantal: 10 ** (i % 7) })),
    mods: { ...w.mods, mods: Array.from({ length: 140 }, (_, i) => ({ ...w.mods.mods[i % w.mods.mods.length], naam: 'YetAnotherConfigurationLibraryForMinecraftModpacks', door: 'Aleksandra Wiśniewska-Kowalczyk and others', icoon: '', eigen: i % 3 === 0 })) },
    gevonden: [{ id: 'k', naam: 'Cherry Grove Camp', x: 900, z: 900 }],
    prestaties: Array.from({ length: 127 }, (_, i) => ({ ...w.prestaties[i % w.prestaties.length], titel: 'Who is the Pillager Now, and Other Remarkably Long Titles', ...(i % 2 ? { tijd: w.bijgewerkt } : { stap: [i, 1284] }) })),
    rugzak: Array.from({ length: 36 }, (_, i) => ({ id: 'iron_sword', naam: 'Waxed Lightly Weathered Cut Copper Stairs', aantal: 64, vak: i })) }),
};
const proef = [['echt', 1440, 900], ['echt', 1920, 1080], ['echt', 1280, 640], ['echt', 820, 1100], ['echt', 375, 760], ['leeg', 1440, 900], ['leeg', 375, 760], ['extreem', 1440, 900], ['extreem', 375, 760]];
const b = await chromium.launch();
let fout = 0;
const meld = (...a) => { fout++; console.log(...a); };
await Promise.all(proef.map(async ([soort, w, h]) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
  p.setDefaultTimeout(9000);
  await p.route('**/data/wereld.json', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, json: data[soort](await a.json()) }); });
  await p.route('**/status/status.json', (r) => r.fulfill({ json: { online: soort !== 'leeg', since: new Date(Date.now() - 36e5).toISOString(), seen: new Date().toISOString() } }));
  p.on('console', (m) => m.type() === 'error' && meld(soort, w, 'CONSOLE', m.text()));
  p.on('pageerror', (e) => meld(soort, w, 'FOUT', e.message));
  for (const pag of ['overview', 'places', 'diary', 'backpack', 'achievements', 'enchanting', 'mods']) {
    await p.goto(basis + (pag === 'overview' ? '' : `${pag}/`));
    await p.waitForSelector(`main[data-pagina=${pag}] .c-voet`);
    if (pag === 'enchanting') for (const [e, l] of [['sharpness', 5], ['looting', 3], ['unbreaking', 3], ['mending', 1]]) await p.click(`[data-ench=${e}][data-level="${l}"]`);
    await p.waitForLoadState('networkidle');
    await p.evaluate(() => { document.querySelector('main').scrollTop = 0; });
    await p.screenshot({ path: `${uit}/${soort}-${pag}-${w}.png` });
    const mis = await p.evaluate(() => {
      const d = document.documentElement, m = document.querySelector('main'), uit = [];
      if (d.scrollWidth > innerWidth || d.scrollHeight > innerHeight) uit.push(`pagina ${d.scrollWidth}×${d.scrollHeight}`);
      const r = document.body.getBoundingClientRect();
      if (Math.round(r.width) !== innerWidth || Math.round(r.height) !== innerHeight) uit.push(`body ${r.width}×${r.height}`);
      if (Math.round(m.getBoundingClientRect().width) !== innerWidth) uit.push('bento vult de breedte niet');
      const tb = document.querySelector('.c-tabs'), laatste = tb.lastElementChild.getBoundingClientRect(); if (tb.scrollWidth > tb.clientWidth + 1 || laatste.right > innerWidth + 1) uit.push('tabs passen niet');
      if (m.scrollWidth > m.clientWidth) uit.push(`bento te breed: ${m.scrollWidth} > ${m.clientWidth}`);
      if (innerWidth >= 992 && innerHeight >= 608) {
        if (m.scrollHeight > m.clientHeight) uit.push(`bento te hoog: ${m.scrollHeight} > ${m.clientHeight}`);
        const vak = [...m.querySelectorAll('.c-tegel')].filter((t) => t.offsetParent).map((t) => [t.dataset.vak, t.getBoundingClientRect()]);
        vak.forEach(([a, p], i) => vak.slice(i + 1).forEach(([b, q]) => { if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) uit.push(`${a} ligt over ${b}`); }));
        for (const t of m.querySelectorAll('.c-tegel')) { const i = t.querySelector('.c-tegel__in'); if (i && t.offsetParent && i.clientHeight < 30) uit.push(`tegel ${t.dataset.vak} maar ${i.clientHeight}px hoog`); }
      }
      for (const i of m.querySelectorAll('.c-tegel__in:not(:has(.c-strook))')) if (i.scrollWidth > i.clientWidth + 1) uit.push(`${i.parentElement.dataset.vak} loopt opzij over`);
      return uit;
    });
    for (const x of mis) meld(soort, `${w}×${h}`, pag, x);
    await p.evaluate(axe);
    const r = await p.evaluate(() => axe.run());
    for (const v of r.violations) meld(soort, w, pag, v.impact, v.id, v.nodes.length, v.nodes[0].target.join(' '), v.nodes[0].failureSummary.split('\n')[1]);
  }
  await p.close();
}));
await b.close();
console.log(fout ? `${fout} problemen` : `alles in orde: ${proef.length * 7} schermen`);
process.exit(fout ? 1 : 0);
