import { berekenPlan, MAX_STAP, type Boek, type Doel } from '../enchant/plan';
import { haal, type Enchantments, type Item, type Wereld } from '../lib/data';
import { romeins, veilig } from '../lib/tekst';
import { leeg, tegel } from './delen';

let regelsCache: Enchantments | undefined;
/** iron_sword -> diamond_sword: de regels zijn per soort gelijk. */
const soort = (id: string, e: Enchantments) => e.items.find((i) => i.id === id || i.id === id.replace(/^(wooden|stone|copper|iron|golden|netherite|leather|chainmail)_/, 'diamond_'));

export async function enchantenPagina(blad: HTMLElement, w: Wereld) {
  const e = (regelsCache ??= await haal<Enchantments>('enchantments'));
  const eigen = [...Object.values(w.uitrusting), ...w.rugzak].filter((i) => soort(i.id, e));
  const naam = (id: string, l: number) => (e.regels[id]!.max === 1 ? e.regels[id]!.naam : `${e.regels[id]!.naam} ${romeins(l)}`);
  let gekozen = new Map<string, number>(), huidig: Item | null = null;

  blad.innerHTML = tegel('item', 'On the anvil', `<div class="c-smid">
      <label class="c-veld">Item<select name="item"><optgroup label="Any item">${e.items.map((i) => `<option value="${i.id}">${i.naam}</option>`).join('')}</optgroup>${eigen.length ? `<optgroup label="From my backpack">${eigen.map((i, n) => `<option value="own-${n}">${veilig(i.naam)}</option>`).join('')}</optgroup>` : ''}</select></label>
      <label class="c-veld">Used on an anvil before<select name="werk">${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}">${['never', 'once', 'twice'][n] ?? `${n} times`}</option>`).join('')}</select></label>
      <fieldset><legend>Spend as little as possible on</legend><label class="c-vink"><input type="radio" name="doel" value="levels" checked>total levels</label><label class="c-vink"><input type="radio" name="doel" value="werk">prior work penalty</label></fieldset>
      <p class="c-getypt">Rules taken from version ${veilig(w.versie)}. Every order is checked, so the plan is the cheapest there is.</p></div>`, 'kaft')
    + tegel('books', 'Which enchantments?', '<div class="c-smid__rijen"></div>')
    + tegel('plan', '', '', 'lijn')
    + tegel('own', 'From my backpack', eigen.length ? `<div class="c-rij">${eigen.map((i, n) => `<button class="c-knop c-knop--stil" type="button" data-own="${n}">${veilig(i.naam)}</button>`).join('')}</div>` : leeg('Nothing enchantable in there right now.'));
  const rijen = blad.querySelector('.c-smid__rijen')!, plan = blad.querySelector<HTMLElement>('[data-vak=plan]')!;
  plan.setAttribute('aria-live', 'polite');
  const kies = (n: string) => blad.querySelector<HTMLSelectElement>(`select[name=${n}]`)!;
  const doel = () => blad.querySelector<HTMLInputElement>('[name=doel]:checked')!.value as Doel;
  const type = () => (huidig ? soort(huidig.id, e) : e.items.find((i) => i.id === kies('item').value))!;
  const uit = (titel: string, html: string) => { plan.querySelector('h2')!.textContent = titel; plan.querySelector('.c-tegel__in')!.innerHTML = html; };

  const teken = () => {
    const al = huidig?.ench ?? {}, actief = [...gekozen.keys(), ...Object.keys(al)];
    rijen.innerHTML = type().kan.map((id) => {
      const r = e.regels[id]!, botst = r.botst.find((b) => actief.includes(b));
      return `<div class="c-smid__rij"${botst ? ' data-uit' : ''}><span class="${r.vloek ? 'is-vloek' : ''}">${veilig(r.naam)}${botst ? `<small>conflicts with ${veilig(e.regels[botst]!.naam)}</small>` : al[id] ? `<small>already has ${romeins(al[id])}</small>` : ''}</span>
        <span class="c-smid__levels">${Array.from({ length: r.max }, (_, i) => i + 1).map((l) => `<button type="button" data-ench="${id}" data-level="${l}" aria-pressed="${gekozen.get(id) === l}" aria-label="${veilig(naam(id, l))}${r.max === 1 ? ', add' : ''}"${botst || l <= (al[id] ?? 0) ? ' disabled' : ''}>${r.max === 1 ? 'add' : romeins(l)}</button>`).join('')}</span></div>`;
    }).join('');
    reken();
  };
  const reken = () => {
    const boeken: Boek[] = [...gekozen].map(([id, level]) => ({ id, level, kost: e.regels[id]!.kost, naam: naam(id, level) }));
    const voorwerp = huidig?.naam ?? type().naam;
    if (!boeken.length) return uit('Pick your books', `<p class="c-notitie">Choose what you want on your ${veilig(voorwerp.toLowerCase())}. The order appears here.</p>`);
    const p = berekenPlan(voorwerp, Number(kies('werk').value), boeken, doel());
    if (!p) return uit('Not possible in survival', `<p class="c-notitie">Every order has a step above ${MAX_STAP} levels: "Too Expensive!". Drop an enchantment, or start with an item that has been on the anvil less.</p>`);
    uit(`${p.totaal} ${p.totaal === 1 ? 'level' : 'levels'} in ${p.stappen.length} ${p.stappen.length === 1 ? 'step' : 'steps'}`, `<p class="c-getypt">The priciest step costs ${Math.max(...p.stappen.map((s) => s.kost))} levels, so that is the least you need at once.</p>
      <ol class="c-stappen">${p.stappen.map((s) => `<li><span><small>Left slot</small>${veilig(s.links)}</span><span><small>Right slot</small>${veilig(s.rechts)}</span><b>${s.kost} ${s.kost === 1 ? 'level' : 'levels'}</b></li>`).join('')}</ol>
      <p class="c-notitie">After this, the anvil counts ${p.werk} ${p.werk === 1 ? 'use' : 'uses'} on it.</p>`);
  };

  const wijzig = (x: Event) => {
    if ((x.target as HTMLSelectElement).name !== 'item') return reken();
    const v = kies('item').value;
    gekozen = new Map();
    huidig = v.startsWith('own-') ? eigen[Number(v.slice(4))]! : null;
    kies('werk').value = String(Math.min(5, Math.round(Math.log2((huidig?.werk ?? 0) + 1))));
    teken();
  };
  blad.querySelector('.c-smid')!.addEventListener('change', wijzig);
  blad.querySelector('[data-vak=own]')!.addEventListener('click', (x) => {
    const k = (x.target as Element).closest<HTMLElement>('[data-own]');
    if (!k) return;
    kies('item').value = `own-${k.dataset.own}`;
    kies('item').dispatchEvent(new Event('change', { bubbles: true }));
  });
  rijen.addEventListener('click', (x) => {
    const k = (x.target as Element).closest<HTMLElement>('[data-ench]');
    if (!k) return;
    const { ench, level } = k.dataset as { ench: string; level: string };
    if (gekozen.get(ench) === Number(level)) gekozen.delete(ench); else gekozen.set(ench, Number(level));
    teken();
    rijen.querySelector<HTMLElement>(`[data-ench="${ench}"][data-level="${level}"]`)?.focus();
  });
  teken();
}
