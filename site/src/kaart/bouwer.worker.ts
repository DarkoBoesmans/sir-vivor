import { bouw, type Modellen } from './bouwer';
let modellen: Promise<Modellen>;
onmessage = async (e: MessageEvent<{ modellen?: string; id?: string; url?: string }>) => {
  const { id, url } = e.data;
  if (e.data.modellen) { modellen = fetch(e.data.modellen).then((r) => r.json()); return; }
  try {
    const r = await fetch(url!);
    if (!r.ok) throw new Error(String(r.status));
    const ruw = await new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const b = bouw(ruw, await modellen);
    postMessage({ id, ...b }, { transfer: [b.punten, b.hoogte.buffer] });
  } catch { postMessage({ id, fout: true }); }
};
