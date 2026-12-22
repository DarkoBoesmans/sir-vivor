"""Zet ontdekt terrein om naar kleine 3D-tegels van 64 × 64 blokken.
Enkel wat daglicht raakt gaat mee: grotten, ertsen en alles onder water blijven geheim."""
import gzip
import hashlib
import json
import pathlib
import struct
import zlib
from concurrent.futures import ProcessPoolExecutor

import numpy as np

import kaart
from model import LUCHT, WATER, Modellen, ontleed, staat
from nbt import lees
from spel import Spel
from wereld import MIN_Y, _hoogte, _paletnaam, _uitpakken, af

VERSIE = "3"  # ophogen als het formaat of de keuze van blokken verandert
HOOG, KORST, DAGLICHT = 384, 4, 7
_m = None


class Regio:
    def __init__(self, pad):
        self.pad = pad
        with open(pad, "rb") as f:
            self.kop = f.read(8192)

    def stempel(self, cx, cz):
        i = ((cz & 31) * 32 + (cx & 31)) * 4
        return self.kop[4096 + i : 4100 + i]

    def chunk(self, cx, cz):
        i = ((cz & 31) * 32 + (cx & 31)) * 4
        if len(self.kop) < 8192 or not (o := int.from_bytes(self.kop[i : i + 3], "big") * 4096):
            return None
        try:
            with open(self.pad, "rb") as f:
                f.seek(o)
                n = int.from_bytes(f.read(4), "big")
                b = f.read(n)
            c = lees(zlib.decompress(b[1:]) if b[0] == 2 else b[1:])
            return c if af(c) and "WORLD_SURFACE" in c.get("Heightmaps", {}) else None
        except (zlib.error, struct.error, ValueError, IndexError):
            return None  # net aan het wegschrijven: volgende keer beter


def _licht(a):
    a = np.asarray(a).view(np.uint8)
    return np.stack([a & 15, a >> 4], 1).reshape(16, 16, 16)


def vermom(s):
    """Vondsten die je zelf moet ontdekken, zien eruit als gewone steen."""
    n = s.split("[")[0]
    if n.endswith("_ore") or n.startswith("raw_") or "amethyst" in n or n in ("spawner", "trial_spawner", "vault", "ancient_debris", "suspicious_sand", "suspicious_gravel"):
        return "deepslate" if n.startswith("deepslate") else {"suspicious_sand": "sand", "suspicious_gravel": "gravel"}.get(n, "stone")
    return s


def _schuif(a, d, leeg):
    """Waarde van de buur in richting d, voor elk blok."""
    uit = np.full_like(a, leeg)
    if d == 0:
        uit[:-1] = a[1:]
    elif d == 1:
        uit[:, 1:] = a[:, :-1]
    elif d == 2:
        uit[:, :-1] = a[:, 1:]
    elif d == 3:
        uit[:, :, 1:] = a[:, :, :-1]
    else:
        uit[:, :, :-1] = a[:, :, 1:]
    return uit


def bouw(chunks, modellen):
    """chunks: {(i, j): chunk} met i, j in 0..5; de buitenste ring telt enkel als buur."""
    ids, licht = np.zeros((HOOG, 96, 96), np.uint16), np.zeros((HOOG, 96, 96), np.uint8)
    bekend, top = np.zeros((96, 96), bool), np.zeros((96, 96), np.int32)
    palet, biomen, biome = {"air": 0}, {}, np.zeros((16, 16), np.uint8)
    for (i, j), c in chunks.items():
        vak = np.s_[j * 16 : j * 16 + 16, i * 16 : i * 16 + 16]
        bekend[vak] = True
        top[vak] = h = _hoogte(c["Heightmaps"]["WORLD_SURFACE"]) - 1
        met = [s["Y"] for s in c["sections"] if "SkyLight" in s]
        hoogste = max(met, default=-99)
        for s in c["sections"]:
            y = s["Y"] * 16 - MIN_Y
            if not 0 <= y < HOOG:
                continue
            if "SkyLight" in s:
                licht[y : y + 16][:, vak[0], vak[1]] = _licht(s["SkyLight"])
            elif s["Y"] > hoogste:
                licht[y : y + 16][:, vak[0], vak[1]] = 15
            if "block_states" not in s:
                continue
            p = np.array([palet.setdefault(vermom(staat(x)), len(palet)) for x in s["block_states"]["palette"]], np.uint16)
            ids[y : y + 16][:, vak[0], vak[1]] = p[_uitpakken(s["block_states"].get("data"), len(p), 4096, 4)].reshape(16, 16, 16)
            if 1 <= i <= 4 and 1 <= j <= 4:
                namen = [_paletnaam(x) for x in s["biomes"]["palette"]]
                b = _uitpakken(s["biomes"].get("data"), len(namen), 64, 1).reshape(4, 4, 4)
                for z in range(4):
                    for x in range(4):
                        if y <= (t := h[z * 4, x * 4]) < y + 16:
                            biome[(j - 1) * 4 + z, (i - 1) * 4 + x] = biomen.setdefault(namen[b[(t - y) >> 2, z, x]], len(biomen))
        boven = (hoogste + 1) * 16 - MIN_Y
        licht[max(0, boven) :, vak[0], vak[1]] = 15
    namen = list(palet)
    kaal_ = [ontleed(n) for n in namen]
    lucht = np.array([n in LUCHT for n, _ in kaal_])[ids]
    water = np.array([n in WATER for n, _ in kaal_])[ids]
    nat = np.array([e.get("waterlogged") == "true" for _, e in kaal_])[ids]
    dicht = np.array([modellen.bak(n)[0] for n in namen])[ids] | ~bekend
    buiten = (licht >= DAGLICHT) & ~dicht & ~water & ~nat
    vorm = ~lucht & ~water & ~dicht
    masker, raakt = np.zeros(ids.shape, np.uint8), buiten & vorm
    hoogte = np.arange(HOOG)[:, None, None]
    korst = (hoogte > top - KORST) & (hoogte <= top)
    oever = buiten | (water & _schuif(buiten, 0, True))  # water staat iets lager: de kant erlangs blijft zichtbaar
    for d in range(5):
        open_ = _schuif(buiten, d, False)
        rand = korst & ~_schuif(np.broadcast_to(bekend, ids.shape).copy(), d, True) if d else False
        masker |= np.where(vorm, ~_schuif(dicht, d, True), np.where(dicht & (d > 0), _schuif(oever, d, False), open_) | rand).astype(np.uint8) << d
        raakt |= vorm & open_
    masker[lucht | (vorm & ~raakt)] = 0
    mee = (np.where(vorm, raakt, masker > 0) & ~lucht & bekend)[:, 16:80, 16:80]
    z, x, y = np.nonzero(mee.transpose(1, 2, 0))
    if not len(y):
        return None
    i, m = ids[y, z + 16, x + 16], masker[y, z + 16, x + 16]
    gebruikt, plaats = np.unique(i, return_inverse=True)
    kleuren = []
    for b in biomen or {"minecraft:plains": 0}:
        gras, blad = modellen.spel._biome(b)
        kleuren.append([[int(v) for v in gras], [int(v) for v in blad], [(v + r) // 2 for v, r in zip(modellen.spel.waterkleur(b), (150, 205, 215))]])
    kop = json.dumps({"n": len(y), "staten": [namen[g] for g in gebruikt], "biomen": kleuren}, separators=(",", ":")).encode()
    kop += b" " * (-len(kop) % 4)
    delen = (np.bincount(z * 64 + x, minlength=4096).astype("<u2"), y.astype("<u2"), plaats.astype("<u2"), m.astype(np.uint8), biome)
    ruw = struct.pack("<I", len(kop)) + kop + b"".join(d.tobytes() for d in delen)
    return ruw, int(y.min()) + MIN_Y, int(y.max()) + MIN_Y + 1, [namen[g] for g in gebruikt]


def _start(prism, versie):
    global _m
    _m = Modellen(Spel(prism, versie))


def _tegel(werk):
    (tx, tz), map_, zicht, doel = werk
    regios, chunks = {}, {}
    for j in range(6):
        for i in range(6):
            cx, cz = tx * 4 + i - 1, tz * 4 + j - 1
            r = (cx >> 5, cz >> 5)
            if zicht[j][i] and r not in regios:
                pad = map_ / f"r.{r[0]}.{r[1]}.mca"
                regios[r] = Regio(pad) if pad.exists() else None
            if zicht[j][i] and regios[r] and (c := regios[r].chunk(cx, cz)):
                chunks[i, j] = c
    if not any(1 <= i <= 4 and 1 <= j <= 4 for i, j in chunks) or not (uit := bouw(chunks, _m)):
        return None
    ruw, laag, hoog, staten = uit
    pad = doel / f"{tx}.{tz}.bin"
    pad.write_bytes(gzip.compress(ruw, 9, mtime=0))
    return {"y": [laag, hoog], "v": hashlib.sha1(ruw).hexdigest()[:8], "staten": staten}


def maak(regios, map_, prism, versie, data, cache):
    """regios: {(rx, rz): .npz} met waar de speler was. Bouwt enkel tegels waarvan een chunk veranderde."""
    doel, merken = data / "blokken", cache / "blokken.json"
    doel.mkdir(parents=True, exist_ok=True)
    was = {}
    for k, pad in regios.items():
        with np.load(pad) as d:
            was[k] = d["was_hier"]
    oud = json.loads(merken.read_text()) if merken.exists() else {}
    nieuw, werk = {}, []
    koppen = {k: Regio(map_ / f"r.{k[0]}.{k[1]}.mca") for k in regios}
    for rx, rz in regios:
        g = kaart._gezien(was, (rx, rz))  # regio plus 2 chunks rand
        for a in range(8):
            for b in range(8):
                zicht = g[2 + b * 4 - 1 : 2 + b * 4 + 5, 2 + a * 4 - 1 : 2 + a * 4 + 5]
                if not zicht[1:5, 1:5].any():
                    continue
                tx, tz = rx * 8 + a, rz * 8 + b
                merk = hashlib.sha1(VERSIE.encode() + zicht.tobytes())
                for j, i in np.argwhere(zicht):
                    cx, cz = tx * 4 + int(i) - 1, tz * 4 + int(j) - 1
                    if k := koppen.get((cx >> 5, cz >> 5)):
                        merk.update(k.stempel(cx, cz))
                id_, merk = f"{tx}.{tz}", merk.hexdigest()[:16]
                if oud.get(id_, {}).get("merk") == merk and (oud[id_].get("leeg") or (doel / f"{id_}.bin").exists()):
                    nieuw[id_] = oud[id_]
                else:
                    werk.append((id_, merk, ((tx, tz), map_, zicht.tolist(), doel)))
    if werk:
        with ProcessPoolExecutor(min(4, len(werk)), initializer=_start, initargs=(prism, versie)) as pool:
            for (id_, merk, _), r in zip(werk, pool.map(_tegel, [w[2] for w in werk], chunksize=2)):
                nieuw[id_] = {"merk": merk, **(r or {"leeg": True})}
    vol = {k: v for k, v in nieuw.items() if not v.get("leeg")}
    for f in doel.glob("*.bin"):
        if f.stem not in vol:
            f.unlink()

    modellen = Modellen(Spel(pathlib.Path(prism), versie))
    vast = {"water": modellen.laag("block/water_still"), "lava": modellen.laag("block/lava_still")}
    staten = {s: modellen.bak(s) for s in sorted({s for v in vol.values() for s in v["staten"]})}
    lib = json.dumps({**vast, "staten": {s: [int(d), v] for s, (d, v) in staten.items()}}, separators=(",", ":"))
    (data / "blokmodellen.json").write_text(lib)
    modellen.strook().save(data / "bloktexturen.png", optimize=True)
    versie_ = hashlib.sha1(lib.encode() + b"".join(b.tobytes() for b in modellen.beelden)).hexdigest()[:8]
    index = sorted([*(int(n) for n in k.split(".")), *v["y"], v["v"]] for k, v in vol.items())
    (data / "blokken.json").write_text(json.dumps({"v": versie_, "tegels": index}, separators=(",", ":")))
    merken.write_text(json.dumps(nieuw))
    return len(vol), len(werk)
