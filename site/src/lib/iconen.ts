/** Kleine inkttekeningen, 24 × 24. */
const p: Record<string, string> = {
  dorp: 'M3 12 12 4l9 8M6 10v10h12V10M10 20v-5h4v5',
  basis: 'M4 12 12 5l8 7M6 10v10h12V10M12 17.500c-4-2.500-2.500-5.500 0-3.500 2.500-2 4 1 0 3.500',
  schip: 'M3 15h18l-3 5H6zM12 15V3l7 9h-7',
  kamp: 'M12 4 3 20h18zM12 4l1-2M12 11l-3 9M12 11l3 9',
  portaal: 'M6 21V3h12v18M10 21V7h4v14M3 21h18',
  ruine: 'M3 21h18M5 21V9h4v12M15 21v-8h4v8M5 9V6M9 9V4M15 13v-3',
  grot: 'M3 20c0-9 4-15 9-15s9 6 9 15zM8 20c0-5 2-8 4-8s4 3 4 8',
  mod: 'M4 8h4a2.500 2.500 0 1 1 5 0h5v4a2.500 2.500 0 1 1 0 5v4H4z',
  camera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7',
  kruis: 'M5 5l14 14M19 5 5 19',
  bed: 'M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3H9v6M6 10h.01',
  vlag: 'M6 22V3M6 4h12l-3 4 3 4H6',
  ik: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M5 21c0-5 3-8 7-8s7 3 7 8',
  prestatie: 'M12 3l2.7 5.8 6.3.7-4.7 4.2 1.3 6.3-5.6-3.2L6.4 20l1.3-6.3L3 9.5l6.3-.7z',
  biome: 'M12 21V11M12 13c-5 0-7-3-7-8 5 0 7 3 7 8M12 11c0-4 2-6 7-6 0 5-2 7-7 7',
};
export const icoon = (naam: string) => `<svg class="c-icoon" viewBox="0 0 24 24" aria-hidden="true"><path d="${p[naam] ?? p.camera}"/></svg>`;
export function icoonVoor(soort: string): string {
  // namen van schatkaarten: "Cherry Grove Camp", "Woodland Mansion"
  if (/ Camp$/.test(soort)) return 'kamp';
  if (/ Village$/.test(soort)) return 'dorp';
  if (/Trial/.test(soort)) return 'grot';
  if (/Buried Treasure/.test(soort)) return 'kruis';
  if (soort.startsWith('village')) return 'dorp';
  if (soort.startsWith('shipwreck')) return 'schip';
  if (soort.startsWith('abandoned_camp')) return 'kamp';
  if (soort.startsWith('ruined_portal')) return 'portaal';
  if (/mineshaft|trial|ancient|stronghold/.test(soort)) return 'grot';
  return soort === 'spot' ? 'camera' : 'ruine';
}
