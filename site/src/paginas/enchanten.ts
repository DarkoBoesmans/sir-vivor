import { berekenPlan, MAX_STAP, type Boek, type Doel } from '../enchant/plan';
import { haal, type Enchantments, type Item, type Wereld } from '../lib/data';
import { romeins, veilig } from '../lib/tekst';

let regelsCache: Enchantments | undefined;
/** iron_sword -> diamond_sword: de regels zijn per soort gelijk. */
const soort = (id: string, e: Enchantments) => e.items.find((i) => i.id === id || i.id === id.replace(/^(wooden|stone|copper|iron|golden|netherite|leather|chainmail)_/, 'diamond_'));

export async function enchantenPagina(blad: HTMLElement, w: Wereld) {
  const e = (regelsCache ??= await haal<Enchantments>('enchantments'));
  const eigen = [...Object.values(w.uitrusting), ...w.rugzak].filter((i) => soort(i.id, e));
  const naam = (id: string, l: number) => (e.regels[id]!.max === 1 ? e.regels[id]!.naam : `${e.regels[id]!.naam} ${romeins(l)}`);
  let gekozen = new Map<string, number>(), huidig: Item | null = null;

  blad.innerHTML = `<header class="c-kop"><h1 class="c-titel c-titel--groot">Enchanten</h1><p class="c-getypt">De goedkoopste volgorde op het aambeeld.<br>Regels uit versie ${veilig(w.versie)}.</p></header>
    <div class="c-kaartblad"><form class="c-vel c-smid">
      <label class="c-veld">Voorwerp<select name="item"><optgroup label="Elk voorwerp">${e.items.map((i) => `<option value="${i.id}">${i.naam}</option>`).join('')}</optgroup>
        ${eigen.length ? `<optgroup label="Uit mijn rugzak">${eigen.map((i, n) => `<option value="eigen-${n}">${veilig(i.naam)}</option>`).join('')}</optgroup>` : ''}</select></label>
      <fieldset class="c-smid__lijst"><legend>Welke enchantments wil je?</legend><div class="c-smid__rijen"></div></fieldset>
      <label class="c-veld">Al bewerkt op een aambeeld<select name="werk">${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}">${n === 0 ? 'nog nooit' : `${n} keer`}</option>`).join('')}</select></label>
      <fieldset class="c-lagen"><legend>Zo zuinig mogelijk met</legend><label class="c-vink"><input type="radio" name="doel" value="levels" checked>levels</label><label class="c-vink"><input type="radio" name="doel" value="werk">bewerkingen</label></fieldset>
    </form><section class="c-kladje c-plan" aria-live="polite"></section></div>`;
  const form = blad.querySelector('form')!, rijen = blad.querySelector('.c-smid__rijen')!, uit = blad.querySelector('.c-plan')!;
  const veld = (n: string) => (form.elements.namedItem(n) as HTMLSelectElement | RadioNodeList).value;

  const type = () => (huidig ? soort(huidig.id, e) : e.items.find((i) => i.id === veld('item')))!;
  const teken = () => {
    const kan = type().kan, al = huidig?.ench ?? {};
    const actief = [...gekozen.keys(), ...Object.keys(al)];
    rijen.innerHTML = kan.map((id) => {
      const r = e.regels[id]!, botst = r.botst.find((b) => actief.includes(b));
      return `<div class="c-smid__rij"${botst ? ' data-uit' : ''}><span class="${r.vloek ? 'is-vloek' : ''}">${veilig(r.naam)}${botst ? `<small>gaat niet samen met ${veilig(e.regels[botst]!.naam)}</small>` : al[id] ? `<small>heeft al ${romeins(al[id])}</small>` : ''}</span>
        <span class="c-smid__levels">${Array.from({ length: r.max }, (_, i) => i + 1).map((l) => `<button type="button" data-ench="${id}" data-level="${l}" aria-pressed="${gekozen.get(id) === l}" aria-label="${veilig(naam(id, l))}${r.max === 1 ? ', ja' : ''}"${botst || l <= (al[id] ?? 0) ? ' disabled' : ''}>${r.max === 1 ? 'ja' : romeins(l)}</button>`).join('')}</span></div>`;
    }).join('');
    reken();
  };
  const reken = () => {
    const boeken: Boek[] = [...gekozen].map(([id, level]) => ({ id, level, kost: e.regels[id]!.kost, naam: naam(id, level) }));
    const voorwerp = huidig?.naam ?? type().naam;
    if (!boeken.length) { uit.innerHTML = `<h2 class="c-titel">Kies je boeken</h2><p class="c-notitie">Duid links aan wat je op je ${veilig(voorwerp.toLowerCase())} wil. Hier komt dan de volgorde.</p>`; return; }
    const p = berekenPlan(voorwerp, Number(veld('werk')), boeken, veld('doel') as Doel);
    uit.innerHTML = p ? `<h2 class="c-titel">${p.totaal} levels in ${p.stappen.length} ${p.stappen.length === 1 ? 'stap' : 'stappen'}</h2>
      <p class="c-getypt">Duurste stap: ${Math.max(...p.stappen.map((s) => s.kost))} levels. Zoveel moet je minstens hebben. Je kan tussen de stappen XP bijsprokkelen.</p>
      <ol class="c-stappen">${p.stappen.map((s) => `<li><span><small>Links</small>${veilig(s.links)}</span><span><small>Rechts</small>${veilig(s.rechts)}</span><b>${s.kost} levels</b></li>`).join('')}</ol>
      <p class="c-notitie">Daarna is het ${p.werk} keer bewerkt.</p>`
      : `<h2 class="c-titel">Dit lukt niet in survival</h2><p class="c-notitie">Elke volgorde heeft een stap boven ${MAX_STAP} levels: "Too Expensive!". Laat een enchantment weg of begin met een voorwerp dat minder bewerkt is.</p>`;
  };

  form.addEventListener('submit', (x) => x.preventDefault());
  form.addEventListener('change', (x) => {
    if ((x.target as HTMLSelectElement).name === 'item') {
      gekozen = new Map();
      huidig = veld('item').startsWith('eigen-') ? eigen[Number(veld('item').slice(6))]! : null;
      (form.elements.namedItem('werk') as HTMLSelectElement).value = String(Math.min(5, Math.round(Math.log2((huidig?.werk ?? 0) + 1))));
      teken();
    } else reken();
  });
  form.addEventListener('click', (x) => {
    const k = (x.target as Element).closest<HTMLElement>('button');
    if (k?.dataset.ench) {
      const { ench, level } = k.dataset as { ench: string; level: string };
      if (gekozen.get(ench) === Number(level)) gekozen.delete(ench); else gekozen.set(ench, Number(level));
      teken();
      form.querySelector<HTMLElement>(`[data-ench="${ench}"][data-level="${level}"]`)?.focus();
    }
  });
  teken();
}
