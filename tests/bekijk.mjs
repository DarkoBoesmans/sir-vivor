// Opent elke pagina op 3 breedtes: screenshots, consolefouten, overloop, axe.
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
const eis = createRequire(new URL('../site/package.json', import.meta.url));
const { chromium } = eis('playwright');
const axe = readFileSync(eis.resolve('axe-core/axe.min.js'), 'utf8');
const [basis = 'http://localhost:4175/', uit = '/tmp/sir-vivor'] = process.argv.slice(2);
mkdirSync(uit, { recursive: true });
const b = await chromium.launch();
let fout = 0;
await Promise.all([[1440, 900], [820, 1100], [375, 760]].map(async ([w, h]) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, reducedMotion: 'reduce' });
  const p = await c.newPage();
  p.setDefaultTimeout(6000);
  p.on('console', (m) => m.type() === 'error' && (fout++, console.log(w, 'CONSOLE', m.text())));
  p.on('pageerror', (e) => (fout++, console.log(w, 'FOUT', e.message)));
  for (const pag of ['kaart', 'plekken', 'dagboek', 'rugzak', 'enchanten']) {
    await p.goto(`${basis}#/${pag}`);
    await p.waitForSelector(`main[data-pagina=${pag}] h1`);
    await p.waitForLoadState('networkidle');
    if (pag === 'enchanten') for (const [e, l] of [['sharpness', 5], ['looting', 3], ['unbreaking', 3], ['mending', 1]]) await p.click(`[data-ench=${e}][data-level="${l}"]`);
    await p.screenshot({ path: `${uit}/${pag}-${w}.png`, fullPage: pag !== 'dagboek' });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) (fout++, console.log(w, pag, 'loopt over met', over));
    await p.evaluate(axe);
    const r = await p.evaluate(() => axe.run());
    for (const v of r.violations) (fout++, console.log(w, pag, v.impact, v.id, v.nodes.length, v.nodes[0].target.join(' '), v.nodes[0].failureSummary.split('\n')[1]));
  }
  await c.close();
}));
await b.close();
console.log(fout ? `${fout} problemen` : 'alles in orde');
process.exit(fout ? 1 : 0);
