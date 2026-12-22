"""Terrein en plekken uit de wereld. Leest nooit world_gen_settings of iets met een seed."""
import hashlib
import math

import numpy as np

from nbt import chunks

MIN_Y = -64
STRUCTUUR = {
    "village_plains": "Plains village", "village_snowy": "Snowy village", "village_taiga": "Taiga village",
    "village_desert": "Desert village", "village_savanna": "Savanna village", "shipwreck": "Shipwreck",
    "shipwreck_beached": "Beached shipwreck", "monument": "Ocean monument", "mansion": "Woodland mansion",
    "swamp_hut": "Witch hut", "desert_pyramid": "Desert temple", "jungle_pyramid": "Jungle temple",
    "ocean_ruin_cold": "Cold ocean ruins", "ocean_ruin_warm": "Warm ocean ruins", "mineshaft_mesa": "Badlands mineshaft",
    "fortress": "Nether fortress",
}


def structuurnaam(id_, spel):
    k = id_.split(":")[-1]
    if k in STRUCTUUR:
        return STRUCTUUR[k]
    if k.startswith("abandoned_camp"):
        biome = k.removeprefix("abandoned_camp").strip("_")
        return f"Abandoned camp ({spel.naam('biome', biome).lower()})" if biome else "Abandoned camp"
    if k.startswith("ruined_portal"):
        return "Ruined portal"
    return k.replace("_", " ").capitalize()


def _paletnaam(p):
    if isinstance(p, dict) and "" in p:
        p = p[""]
    return p.get("Name") or p.get("name") or p.get("id") if isinstance(p, dict) else p


def _uitpakken(data, n, aantal, minimum):
    if n <= 1 or data is None or len(data) == 0:
        return np.zeros(aantal, np.int32)
    bits = max(minimum, math.ceil(math.log2(n)))
    per = 64 // bits
    d = data.astype(np.uint64)
    r = (d[:, None] >> (np.arange(per, dtype=np.uint64) * np.uint64(bits))) & np.uint64((1 << bits) - 1)
    return r.reshape(-1)[:aantal].astype(np.int32)


def _hoogte(data):
    return _uitpakken(np.asarray(data), 512, 256, 9).reshape(16, 16)


def af(c):
    return str(c.get("status", "")).endswith("full")


def bezocht(c):
    return c.get("InhabitedTime", 0) > 0 and af(c)


def geweest(regios, x, z, straal=4):
    """Was de speler echt ter plaatse? Dan zijn ook alle chunks rondom actief geweest."""
    for dz in (-straal, 0, straal):
        for dx in (-straal, 0, straal):
            cx, cz = (x >> 4) + dx, (z >> 4) + dz
            if not (pad := regios.get((cx >> 5, cz >> 5))):
                return False
            with np.load(pad) as d:
                if not d["was_hier"][cz & 31, cx & 31]:
                    return False
    return True


def lees_regio(pad, spel):
    """Bovenaanzicht van één regio (512 × 512 blokken) en welke chunks bezocht zijn."""
    was_hier = np.zeros((32, 32), bool)
    kleur = np.zeros((512, 512, 3), np.uint8)
    hoogte = np.zeros((512, 512), np.int16)
    diepte = np.zeros((512, 512), np.uint8)
    masker = np.zeros((512, 512), bool)
    for c in chunks(pad):
        if not af(c) or "WORLD_SURFACE" not in c.get("Heightmaps", {}):
            continue
        zx, zz = (c["xPos"] & 31) * 16, (c["zPos"] & 31) * 16
        was_hier[zz // 16, zx // 16] = bezocht(c)
        top = _hoogte(c["Heightmaps"]["WORLD_SURFACE"]) - 1 + MIN_Y
        bodem = _hoogte(c["Heightmaps"]["OCEAN_FLOOR"]) - 1 + MIN_Y
        rgb, water = np.zeros((16, 16, 3), np.uint8), np.zeros((16, 16), bool)
        for s in c["sections"]:
            hier = (top >> 4) == s["Y"]
            if not hier.any() or "block_states" not in s:
                continue
            pal = [_paletnaam(p) for p in s["block_states"]["palette"]]
            bio = [_paletnaam(p) for p in s["biomes"]["palette"]]
            blok = _uitpakken(s["block_states"].get("data"), len(pal), 4096, 4).reshape(16, 16, 16)
            bi = _uitpakken(s["biomes"].get("data"), len(bio), 64, 1).reshape(4, 4, 4)
            for z, x in zip(*np.nonzero(hier)):
                y = top[z, x] & 15
                b = pal[blok[y, z, x]]
                rgb[z, x] = spel.kleur(b, bio[bi[y >> 2, z >> 2, x >> 2]])
                water[z, x] = b.split(":")[-1] in ("water", "kelp", "kelp_plant", "seagrass", "tall_seagrass", "bubble_column")
        vak = np.s_[zz : zz + 16, zx : zx + 16]
        kleur[vak], hoogte[vak], masker[vak] = rgb, top, True
        diepte[vak] = np.where(water, np.clip(top - bodem, 1, 255), 0)
    return {"kleur": kleur, "hoogte": hoogte, "diepte": diepte, "masker": masker, "was_hier": was_hier}


def regio_uit_cache(pad, spel, cache):
    st = pad.stat()
    naam = hashlib.sha1(f"v2{pad.parent}{pad.name}{st.st_mtime_ns}{st.st_size}".encode()).hexdigest()[:16]
    doel = cache / f"{pad.stem}-{naam}.npz"
    if not doel.exists():
        r = lees_regio(pad, spel)
        merk = hashlib.sha1(b"".join(v.tobytes() for v in r.values())).hexdigest()[:12]
        cache.mkdir(parents=True, exist_ok=True)
        for oud in cache.glob(f"{pad.stem}-*.npz"):
            oud.unlink()
        np.savez_compressed(doel, merk=merk, **r)
    return doel


def _omvang(start):
    d = [k["BB"] for k in start.get("Children", []) if "BB" in k]
    if not d:
        return None
    a = np.array([list(x) for x in d])
    return [*a[:, :3].min(0).tolist(), *a[:, 3:].max(0).tolist()]


def plek_bij(regiomap, x, y, z, marge=16):
    """Wat staat er op deze coördinaat? Geeft (gevonden chunk?, structuur, biome)."""
    cx, cz = int(x) >> 4, int(z) >> 4
    beste, biome, bestaat = None, None, False
    for rx in {(cx - 9) >> 5, (cx + 9) >> 5}:
        for rz in {(cz - 9) >> 5, (cz + 9) >> 5}:
            pad = regiomap / f"r.{rx}.{rz}.mca"
            if not pad.exists():
                continue
            for c in chunks(pad):
                if (c["xPos"], c["zPos"]) == (cx, cz) and bezocht(c):
                    bestaat = True
                    for s in c["sections"]:
                        if s["Y"] == int(y) >> 4 and "biomes" in s:
                            bio = [_paletnaam(p) for p in s["biomes"]["palette"]]
                            i = _uitpakken(s["biomes"].get("data"), len(bio), 64, 1).reshape(4, 4, 4)
                            biome = bio[i[(int(y) & 15) >> 2, (int(z) & 15) >> 2, (int(x) & 15) >> 2]]
                for id_, st in c.get("structures", {}).get("starts", {}).items():
                    if st.get("id") == "INVALID" or not (o := _omvang(st)):
                        continue
                    afstand = math.dist((0, 0, 0), [max(o[i] - p, 0, p - o[i + 3]) for i, p in enumerate((x, y, z))])
                    if afstand <= marge and (beste is None or afstand < beste["afstand"]):
                        beste = {"id": id_.split(":")[-1], "x": (o[0] + o[3]) // 2, "z": (o[2] + o[5]) // 2,
                                 "chunk": [c["xPos"], c["zPos"]], "afstand": afstand}
    return bestaat, beste, biome
