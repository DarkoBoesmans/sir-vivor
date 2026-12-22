"""Bakt blokmodellen uit de gamebestanden tot losse vlakken, klaar voor de 3D-kaart."""
import functools
import io
import json
import math

import numpy as np
from PIL import Image

from spel import GETINT_BLAD, VAST, kaal

# het spel laat standaardwaarden weg uit de save
STANDAARD = {"axis": "y", "facing": "north", "half": "bottom", "type": "bottom", "shape": "straight", "part": "foot", "hinge": "left",
             "layers": "1", "age": "0", "moisture": "0", "level": "0", "face": "wall", "attachment": "floor", "rotation": "0", "up": "true",
             "candles": "1", "flower_amount": "1", "segment_amount": "1", "pickles": "1", "eggs": "1", "hatch": "0", "bites": "0", "power": "0",
             "vertical_direction": "up", "thickness": "tip", "tilt": "none", "leaves": "none", "mode": "compare", "delay": "1"}
VAST_TINT = {**VAST, "leaf_litter": (225, 160, 95), "redstone_wire": (200, 20, 10), "melon_stem": (150, 170, 40), "pumpkin_stem": (150, 170, 40),
             "attached_melon_stem": (224, 199, 28), "attached_pumpkin_stem": (224, 199, 28)}
WATER = {"water", "kelp", "kelp_plant", "seagrass", "tall_seagrass", "bubble_column"}
LUCHT = {"air", "cave_air", "void_air", "light", "barrier", "structure_void"}
RICHTING = {"up": 0, "north": 1, "south": 2, "west": 3, "east": 4, "down": 5}
NORMAAL = np.array([(0, 1, 0), (0, 0, -1), (0, 0, 1), (-1, 0, 0), (1, 0, 0), (0, -1, 0)], float)
# hoekpunten per zijde, tegen de klok in van buitenaf; 0 = van, 1 = tot
HOEK = {"down": "001 000 100 101", "up": "010 011 111 110", "north": "110 100 000 010", "south": "011 001 101 111", "west": "010 000 001 011", "east": "111 101 100 110"}


def staat(p):
    """Palet-item -> 'oak_stairs[facing=east,half=top]'."""
    p = p.get("", p) if isinstance(p, dict) else p
    if isinstance(p, str):
        return kaal(p)
    e = p.get("Properties") or p.get("properties") or {}
    e = {k: str(v) for k, v in e.items() if k not in ("distance", "persistent")}
    naam = kaal(p.get("Name") or p.get("name") or p.get("id"))
    return naam + (f"[{','.join(f'{k}={e[k]}' for k in sorted(e))}]" if e else "")


def ontleed(s):
    naam, _, rest = s.partition("[")
    return naam, dict(x.split("=") for x in rest.rstrip("]").split(",")) if rest else {}


def _draai(as_, graden):
    c, s = math.cos(math.radians(graden)), math.sin(math.radians(graden))
    return np.array({"x": [[1, 0, 0], [0, c, -s], [0, s, c]], "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]], "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[as_])


def _plat(d, p):
    """Textuurplek van een punt als het vlak recht op de blokruimte ligt."""
    x, y, z = p
    return [(x, z), (16 - x, 16 - y), (x, 16 - y), (z, 16 - y), (16 - z, 16 - y), (x, 16 - z)][d]


class Modellen:
    def __init__(self, spel):
        self.spel, self.lagen, self.beelden = spel, {}, []

    # --- texturen: elke laag is 16 × 16 -----------------------------------
    def laag(self, naam, vast=None, vol=False):
        sleutel = (naam, vast, vol)
        if sleutel not in self.lagen:
            pad = f"assets/minecraft/textures/{naam}.png"
            b = Image.open(io.BytesIO(self.spel.zip.read(pad))).convert("RGBA") if pad in self.spel.namen else Image.new("RGBA", (16, 16), (125, 125, 125, 255))
            b = b.crop((0, 0, b.width, min(b.width, b.height)))
            self._voegtoe(sleutel, b, vast, vol)
        return self.lagen[sleutel]

    def _voegtoe(self, sleutel, b, vast=None, vol=False):
        a = np.array(b if b.size == (16, 16) else b.resize((16, 16), Image.NEAREST)).astype(float)
        zicht = a[..., 3] > 25
        if zicht.any():  # onder doorzichtige pixels een passende kleur, anders krijgen randen een zwarte zoom
            a[~zicht, :3] = a[zicht, :3].mean(0) * (0.55 if vol else 1)
        if vol:
            a[..., 3] = 255
        if vast:
            a[..., :3] *= np.array(vast) / 255
        self.lagen[sleutel] = len(self.beelden)
        self.beelden.append(a.astype(np.uint8))

    def strook(self):
        return Image.fromarray(np.concatenate(self.beelden or [np.zeros((16, 16, 4), np.uint8)]), "RGBA")

    # --- modellen ----------------------------------------------------------
    @functools.lru_cache(maxsize=None)
    def _model(self, naam):
        d = self.spel.json(f"assets/minecraft/models/{kaal(naam)}.json") if f"assets/minecraft/models/{kaal(naam)}.json" in self.spel.namen else {}
        ouder = self._model(d["parent"]) if "parent" in d and not d["parent"].startswith("builtin") else {}
        return {"elements": d.get("elements", ouder.get("elements", [])), "textures": {**ouder.get("textures", {}), **d.get("textures", {})}}

    def _keuzes(self, naam, eig):
        pad = f"assets/minecraft/blockstates/{naam}.json"
        if pad not in self.spel.namen:
            return []
        d = self.spel.json(pad)
        half = "lower" if '"half=lower' in json.dumps(d) or "half=lower" in json.dumps(d) else "bottom"

        def past(k, v):
            nu = eig.get(k) or (half if k == "half" else "none" if v in ("low", "tall", "none") else "0" if str(v).isdigit() and k not in STANDAARD else STANDAARD.get(k, "false"))
            return nu in str(v).lower().split("|")

        def geldt(w):
            if "OR" in w:
                return any(geldt(x) for x in w["OR"])
            if "AND" in w:
                return all(geldt(x) for x in w["AND"])
            return all(past(k, v) for k, v in w.items())

        eerste = lambda v: v[0] if isinstance(v, list) else v  # noqa: E731
        if "multipart" in d:
            return [eerste(m["apply"]) for m in d["multipart"] if geldt(m.get("when", {}))]
        for sleutel, v in d["variants"].items():
            if geldt(dict(x.split("=") for x in sleutel.split(",")) if sleutel else {}):
                return [eerste(v)]
        return [eerste(next(iter(d["variants"].values())))]

    def _kist(self, naam, eig):
        """Kisten tekent het spel apart; hier een doos met de echte kisttextuur."""
        pad = f"assets/minecraft/textures/entity/chest/{'ender' if 'ender' in naam else 'trapped' if 'trapped' in naam else 'normal'}.png"
        if (sleutel := (pad, "zij")) not in self.lagen:
            t = Image.open(io.BytesIO(self.spel.zip.read(pad))).convert("RGBA")
            zij, boven = Image.new("RGBA", (16, 16)), Image.new("RGBA", (16, 16))
            zij.paste(t.crop((14, 14, 28, 19)).transpose(Image.FLIP_TOP_BOTTOM), (1, 2))
            zij.paste(t.crop((14, 33, 28, 43)).transpose(Image.FLIP_TOP_BOTTOM), (1, 6))
            boven.paste(t.crop((14, 0, 28, 14)), (1, 1))
            self._voegtoe(sleutel, zij)
            self._voegtoe((pad, "boven"), boven)
        zij, boven = self.lagen[sleutel], self.lagen[pad, "boven"]
        voor = {"north": ([7, 7, 0], [9, 11, 1]), "south": ([7, 7, 15], [9, 11, 16]), "west": ([0, 7, 7], [1, 11, 9]), "east": ([15, 7, 7], [16, 11, 9])}[eig.get("facing", "north")]
        slot = self.laag("block/iron_block")
        return [v for van, tot, z, b in (([1, 0, 1], [15, 14, 15], zij, boven), (*voor, slot, slot)) for v in self._doos({"from": van, "to": tot}, lambda f: (b if f == "up" else z, 0), None)]

    def _doos(self, el, textuur, keuze):
        van, tot = np.array(el["from"], float), np.array(el["to"], float)
        vlakken = el.get("faces") or {k: {} for k in HOEK}
        draai = np.eye(3)
        for as_ in "zyx":
            if keuze and keuze.get(as_):
                draai = _draai(as_, -keuze[as_]) @ draai
        for zijde, f in vlakken.items():
            laag, tint = textuur(zijde) if callable(textuur) else textuur
            d = RICHTING[zijde]
            p = np.array([[tot[i] if c == "1" else van[i] for i, c in enumerate(h)] for h in HOEK[zijde].split()])
            uv = f.get("uv")
            if uv is None:
                q = [_plat(d, x) for x in p]
                uv = [min(a for a, _ in q), min(b for _, b in q), max(a for a, _ in q), max(b for _, b in q)]
            s = f.get("rotation", 0) // 90
            hoeken = [((uv[0] if (i + s) % 4 in (0, 1) else uv[2]), (uv[1] if (i + s) % 4 in (0, 3) else uv[3])) for i in range(4)]
            n = NORMAAL[d]
            if r := el.get("rotation"):
                o = np.array(r["origin"], float)
                assen = [(r["axis"], r["angle"])] if "axis" in r else [(a, r[a]) for a in "xyz" if r.get(a)]
                for as_, hoek in assen:
                    m = _draai(as_, hoek)
                    if r.get("rescale"):
                        k = 1 / max(abs(math.cos(math.radians(hoek))), abs(math.sin(math.radians(hoek))))
                        m = m @ np.diag([1 if a == as_ else k for a in "xyz"])
                    p, n = (p - o) @ m.T + o, n @ m.T
            p, n = (p - 8) @ draai.T + 8, n @ draai.T
            nd = int(np.argmax(NORMAAL @ n))
            if nd == 5:  # onderkanten ziet niemand
                continue
            if keuze and keuze.get("uvlock"):
                hoeken = [_plat(nd, x) for x in p]
            dicht = int(np.argmax(NORMAAL @ (draai @ NORMAAL[RICHTING[f["cullface"]]]))) if f.get("cullface") in RICHTING else -1
            yield [dicht, nd, tint, laag, *(round(float(v), 2) for v in p.ravel()), *(round(min(16, max(0, float(v))), 2) for h in hoeken for v in h)]

    @functools.lru_cache(maxsize=None)
    def bak(self, s):
        """-> (dicht, vlakken). Vlak: [afdekzijde, kijkzijde, tint, laag, 12 × plek, 8 × textuur]."""
        naam, eig = ontleed(s)
        if naam in LUCHT or naam in WATER or naam == "lava":
            return naam == "lava", []
        if naam.endswith("chest"):
            return False, self._kist(naam, eig)
        vol = naam.endswith("leaves") or naam in ("ice", "frosted_ice", "slime_block", "honey_block")
        uit = []
        for keuze in self._keuzes(naam, eig):
            m = self._model(keuze["model"])
            for el in m["elements"]:
                def textuur(zijde, el=el, t=m["textures"]):
                    f = el["faces"][zijde]
                    n = f["texture"]
                    for _ in range(9):
                        n = n.get("sprite") if isinstance(n, dict) else n
                        if n.startswith("#") or n in t:
                            n = t.get(n.lstrip("#"), "block/stone")
                    n = n.get("sprite") if isinstance(n, dict) else n
                    getint = "tintindex" in f
                    vast = VAST_TINT.get(naam) if getint else None
                    return self.laag(kaal(n), vast, vol), 0 if vast or not getint else 2 if naam in GETINT_BLAD else 1
                uit += self._doos(el, textuur, keuze)
        heel = {v[0] for v in uit if v[0] == v[1] and all(c in (0, 16) for c in v[4:16]) and (self.beelden[v[3]][..., 3] == 255).all()}
        return len(heel) == 5, uit
