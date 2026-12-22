"""Namen, blokkleuren en enchantmentregels uit de eigen gamebestanden."""
import base64
import io
import json
import re
import zipfile

import numpy as np
from PIL import Image

GETINT_GRAS = {"grass_block", "short_grass", "tall_grass", "fern", "large_fern", "sugar_cane", "bush"}
GETINT_BLAD = {"oak_leaves", "jungle_leaves", "acacia_leaves", "dark_oak_leaves", "mangrove_leaves", "vine"}
IJS = {"ice": (203, 219, 226), "packed_ice": (186, 207, 220), "blue_ice": (156, 189, 214)}
VAST = {"birch_leaves": (128, 167, 85), "spruce_leaves": (97, 153, 97), "lily_pad": (32, 128, 48)}

ITEMS = [
    ("Sword", "diamond_sword"), ("Pickaxe", "diamond_pickaxe"), ("Axe", "diamond_axe"),
    ("Shovel", "diamond_shovel"), ("Hoe", "diamond_hoe"), ("Spear", "diamond_spear"),
    ("Mace", "mace"), ("Trident", "trident"), ("Bow", "bow"), ("Crossbow", "crossbow"),
    ("Shield", "shield"), ("Helmet", "diamond_helmet"), ("Turtle Shell", "turtle_helmet"),
    ("Chestplate", "diamond_chestplate"), ("Leggings", "diamond_leggings"), ("Boots", "diamond_boots"),
    ("Elytra", "elytra"), ("Fishing Rod", "fishing_rod"), ("Shears", "shears"), ("Brush", "brush"),
    ("Flint and Steel", "flint_and_steel"), ("Carrot on a Stick", "carrot_on_a_stick"),
    ("Warped Fungus on a Stick", "warped_fungus_on_a_stick"), ("Carved Pumpkin", "carved_pumpkin"),
]


def kaal(naam: str) -> str:
    return naam.split(":")[-1]


class Spel:
    def __init__(self, prism, versie):
        self.zip = zipfile.ZipFile(prism / f"libraries/com/mojang/minecraft/{versie}/minecraft-{versie}-client.jar")
        self.namen = set(self.zip.namelist())
        self.en = self.json("assets/minecraft/lang/en_us.json")
        self._kleur = {}
        self._gras = self._beeld("assets/minecraft/textures/colormap/grass.png")
        self._blad = self._beeld("assets/minecraft/textures/colormap/foliage.png")
        self._biomen = {}

    def json(self, pad):
        return json.loads(self.zip.read(pad))

    def _beeld(self, pad, modus="RGB"):
        return np.array(Image.open(io.BytesIO(self.zip.read(pad))).convert(modus))

    def vertaal(self, sleutel, terugval=None):
        return self.en.get(sleutel) or terugval or kaal(sleutel)

    def naam(self, soort, id_):
        n = kaal(id_)
        for s in (soort, "block", "item"):
            if v := self.en.get(f"{s}.minecraft.{n}"):
                return v
        return n.replace("_", " ").capitalize()

    # --- blokkleuren -----------------------------------------------------
    def _textuur(self, blok):
        basis = re.sub(r"_(slab|stairs|fence_gate|fence|wall|pressure_plate|button|carpet|trapdoor|bed)$", "", blok)
        opties = [f"{blok}_top", blok, f"{blok}_still", basis, f"{basis}_top", f"{basis}_planks", f"{basis}s",
                  f"{basis}_wool", blok.replace("_wood", "_log"), "stone"]
        for o in opties:
            if (pad := f"assets/minecraft/textures/block/{o}.png") in self.namen:
                a = self._beeld(pad, "RGBA").reshape(-1, 4).astype(float)
                a = a[a[:, 3] > 20]
                if len(a):
                    return a[:, :3].mean(0)
        return np.array([125.0, 125.0, 125.0])

    def _biome(self, biome):
        if biome not in self._biomen:
            pad = f"data/minecraft/worldgen/biome/{kaal(biome)}.json"
            d = self.json(pad) if pad in self.namen else {"temperature": 0.7, "downfall": 0.8, "effects": {}}
            t = min(max(d["temperature"], 0), 1)
            v = min(max(d["downfall"], 0), 1) * t
            y, x = int((1 - v) * 255), int((1 - t) * 255)

            def hex_(k, anders):
                w = d["effects"].get(k)
                if isinstance(w, str):
                    return np.array([int(w[i : i + 2], 16) for i in (1, 3, 5)], float)
                if isinstance(w, int):
                    return np.array([w >> 16 & 255, w >> 8 & 255, w & 255], float)
                return anders

            self._biomen[biome] = (hex_("grass_color", self._gras[y, x].astype(float)),
                                   hex_("foliage_color", self._blad[y, x].astype(float)))
        return self._biomen[biome]

    def waterkleur(self, biome):
        pad = f"data/minecraft/worldgen/biome/{kaal(biome)}.json"
        w = self.json(pad)["effects"].get("water_color", 0x3F76E4) if pad in self.namen else 0x3F76E4
        w = int(w[1:7], 16) if isinstance(w, str) else w
        return [w >> 16 & 255, w >> 8 & 255, w & 255]

    def kleur(self, blok, biome):
        blok = kaal(blok)
        getint = blok in GETINT_GRAS or blok in GETINT_BLAD
        k = (blok, biome if getint else "")
        if k not in self._kleur:
            c = np.array(IJS[blok], float) if blok in IJS else self._textuur(blok)
            if getint:
                c = c * self._biome(biome)[blok in GETINT_BLAD] / 255
            elif blok in VAST:
                c = c * np.array(VAST[blok]) / 255
            self._kleur[k] = np.clip(c, 0, 255).astype(np.uint8)
        return self._kleur[k]

    # --- enchantments ----------------------------------------------------
    def _tag(self, soort, naam):
        uit = set()
        for w in self.json(f"data/minecraft/tags/{soort}/{kaal(naam.lstrip('#'))}.json")["values"]:
            w = w["id"] if isinstance(w, dict) else w
            uit |= self._tag(soort, w) if w.startswith("#") else {kaal(w)}
        return uit

    def _verzameling(self, soort, w):
        if not w:
            return set()
        if isinstance(w, list):
            return {kaal(x) for x in w}
        return self._tag(soort, w) if w.startswith("#") else {kaal(w)}

    def enchantments(self):
        regels, past = {}, {}
        for pad in sorted(n for n in self.namen if re.fullmatch(r"data/minecraft/enchantment/\w+\.json", n)):
            d, id_ = self.json(pad), pad.split("/")[-1][:-5]
            regels[id_] = {
                "naam": self.en.get(f"enchantment.minecraft.{id_}", id_), "max": d["max_level"],
                "kost": max(1, d["anvil_cost"] // 2),  # boeken kosten de helft
                "vloek": id_.endswith("_curse"),
                "botst": self._verzameling("enchantment", d.get("exclusive_set")) - {id_},
            }
            past[id_] = self._verzameling("item", d["supported_items"])
        for a, r in regels.items():  # botsingen gelden in beide richtingen
            for b in r["botst"]:
                regels[b]["botst"].add(a)
        for r in regels.values():
            r["botst"] = sorted(r["botst"])
        items = [{"id": i, "naam": n, "kan": [e for e in regels if i in past[e]]} for n, i in ITEMS]
        return {"regels": regels, "items": [i for i in items if i["kan"]]}

    # --- advancements ----------------------------------------------------
    def prestatie(self, id_):
        pad = f"data/minecraft/advancement/{kaal(id_)}.json"
        if pad not in self.namen or "display" not in (d := self.json(pad)):
            return None
        d = d["display"]
        return {"titel": self.vertaal(d["title"].get("translate", "")),
                "uitleg": self.vertaal(d["description"].get("translate", ""))}

    def _icoon(self, id_):
        """Pictogram van een item als data-url; leeg als het spel er enkel een 3D-model van heeft."""
        n = kaal(id_)
        for t in (f"item/{n}", f"item/{n}_standby", f"block/{n}", f"block/{n}_front", f"block/{n}_side", f"block/{n}_top",
                  f"block/{n}_side0", f"block/{n}_north"):
            if (pad := f"assets/minecraft/textures/{t}.png") in self.namen:
                b = Image.open(io.BytesIO(self.zip.read(pad))).convert("RGBA")
                uit = io.BytesIO()
                b.crop((0, 0, b.width, b.width)).save(uit, "PNG", optimize=True)  # eerste beeldje van een animatie
                return "data:image/png;base64," + base64.b64encode(uit.getvalue()).decode()
        return ""

    def prestaties(self, stand):
        """Behaald, plus wat het spel zelf al laat zien: de volgende stap na iets dat je hebt.
        Verborgen prestaties blijven verborgen tot ze behaald zijn."""
        uit, groepen = [], {}
        for pad in sorted(self.namen):
            m = re.fullmatch(r"data/minecraft/advancement/((?!recipes)(\w+)/\w+)\.json", pad)
            if not m or "display" not in (d := self.json(pad)):
                continue
            id_, tab, toon = m[1], m[2], d["display"]
            groep = groepen.setdefault(tab, {"naam": self.vertaal(f"advancements.{tab}.root.title"), "klaar": 0, "van": 0})
            mijn = stand.get(f"minecraft:{id_}", {})
            klaar = bool(mijn.get("done"))
            groep["van"] += 1
            groep["klaar"] += klaar
            ouder = stand.get(d.get("parent", ""), {}).get("done")
            if not klaar and (toon.get("hidden") or not (ouder or mijn.get("criteria"))):
                continue
            eisen = d.get("requirements") or [[c] for c in d["criteria"]]
            p = {"id": id_, "groep": groep["naam"], **self.prestatie(id_), "soort": toon.get("frame", "task"), "icoon": self._icoon(toon["icon"]["id"])}
            if klaar:
                p["tijd"] = max(mijn["criteria"].values())
            elif len(eisen) > 1:
                p["stap"] = [sum(any(c in mijn.get("criteria", {}) for c in e) for e in eisen), len(eisen)]
            uit.append(p)
        volgorde = ("story", "nether", "end", "adventure", "husbandry")
        return uit, [groepen[t] for t in sorted(groepen, key=lambda t: volgorde.index(t) if t in volgorde else 9)]

    def aantal_biomen(self):
        return len(self.json("data/minecraft/advancement/adventure/adventuring_time.json")["criteria"])
