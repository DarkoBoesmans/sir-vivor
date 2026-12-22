import { datum, uur } from './tekst';

/** Staat op een eigen tak, los van de site: zo is er geen nieuwe publicatie nodig om online te gaan. */
const ADRES = 'https://raw.githubusercontent.com/DarkoBoesmans/sir-vivor/status/status.json';
export interface Status { online: boolean; since: string; seen: string }
let laatste: Status | null = null;

/** Een oud teken van leven telt niet: dan viel de pc uit terwijl de wereld open stond. */
export const isOnline = (s: Status, nu = Date.now()) => s.online && nu - Date.parse(s.seen) < 25 * 60_000;

export function toonStatus() {
  if (!laatste) return;
  const aan = isOnline(laatste), sinds = aan || !laatste.online ? laatste.since : laatste.seen;
  for (const el of document.querySelectorAll<HTMLElement>('[data-status]')) {
    el.hidden = false;
    el.dataset.status = aan ? 'online' : 'offline';
    const tekst = el.classList.contains('c-status') ? (aan ? 'Online' : 'Offline')
      : aan ? `BloatedVirus is playing right now, since ${uur(sinds)}.` : `BloatedVirus is offline, last seen ${datum(sinds)}, ${uur(sinds)}.`;
    if (el.textContent !== tekst) el.textContent = tekst;
  }
}
export async function haalStatus() {
  if (document.hidden) return;
  try {
    const r = await fetch(ADRES, { cache: 'no-cache' });
    if (r.ok) laatste = (await r.json()) as Status;
  } catch { /* geen verbinding: laatste status blijft staan tot ze verloopt */ }
  toonStatus();
}
