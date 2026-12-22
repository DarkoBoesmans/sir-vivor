import { WORTEL } from './adres';
const tekens: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const veilig = (s: string) => s.replace(/[&<>"']/g, (t) => tekens[t]!);
export const getal = (n: number, dec = 0) => n.toLocaleString('en-GB', { maximumFractionDigits: dec });
export const datum = (t: string) => new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Brussels' });
export const uur = (t: string) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Brussels' });
export const afstand = (cm: number) => (cm >= 100_000 ? `${getal(cm / 100_000, 1)} km` : `${getal(cm / 100)} m`);
export const speeltijd = (s: number) => `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
export const romeins = (n: number) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] ?? String(n);
export const foto = (naam: string, klein = false) => `${WORTEL}data/fotos/${encodeURIComponent(naam)}${klein ? '-klein' : ''}.webp`;
export const xz = (p: { x: number; z: number }) => `${p.x} / ${p.z}`;
/** Turfstreepjes: groepjes van vijf. */
export const turf = (n: number) => (n > 35 ? '' : '<span class="c-turf__vijf"></span>'.repeat(Math.floor(n / 5)) + '<span class="c-turf__een"></span>'.repeat(n % 5));
