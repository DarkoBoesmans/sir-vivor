// Leest elke pagina zoals WhatsApp en Google dat doen: enkel de HTML, zonder JavaScript.
import assert from 'node:assert/strict';
const basis = process.argv[2] ?? 'http://localhost:4175/sir-vivor/', SITE = 'https://darkoboesmans.github.io/sir-vivor/';
const haal = async (u) => { const r = await fetch(u.replace(SITE, basis), { signal: AbortSignal.timeout(9000) }); assert.equal(r.status, 200, u); return r; };
const titels = new Set(), teksten = new Set();
const urls = [...(await (await haal(`${SITE}sitemap.xml`)).text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
assert.equal(urls.length, 6);
await Promise.all(urls.map(async (u) => {
  const h = await (await haal(u)).text();
  const m = (k) => h.match(new RegExp(`(?:name|property)="${k}" content="([^"]*)"`))?.[1] ?? assert.fail(`${u}: ${k} ontbreekt`);
  const titel = h.match(/<title>(.*?)<\/title>/)[1], tekst = m('description');
  assert.ok(!/%\w+%|<!--/.test(h), `${u}: niet ingevuld`);
  assert.ok(titel.length >= 30 && titel.length <= 62, `${titel.length} titel: ${titel}`);
  assert.ok(tekst.length >= 100 && tekst.length <= 162, `${tekst.length} tekst: ${tekst}`);
  assert.ok(h.includes(`rel="canonical" href="${u}"`)); assert.equal(m('og:url'), u); assert.equal(m('og:title'), titel);
  assert.equal(m('twitter:card'), 'summary_large_image'); assert.equal(m('og:image'), m('twitter:image'));
  const b = Buffer.from(await (await haal(m('og:image'))).arrayBuffer());
  assert.ok(b.length < 300_000, 'WhatsApp wil minder dan 300 KB');
  let i = 2; while (b[i + 1] < 0xc0 || b[i + 1] > 0xc2) i += 2 + b.readUInt16BE(i + 2);
  assert.deepEqual([b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)], [2400, 1260]);
  assert.equal(JSON.parse(h.match(/ld\+json">(.*?)<\/script>/)[1])['@graph'][1].url, u);
  titels.add(titel); teksten.add(tekst);
  console.log(`${titel}\n   ${tekst}`);
}));
assert.equal(titels.size, 6); assert.equal(teksten.size, 6);
for (const x of ['icoon.svg', 'icon-180.png', 'icon-512.png', 'site.webmanifest']) await haal(SITE + x);
console.log('seo in orde');
