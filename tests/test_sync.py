import json
import pathlib
import sys
import tempfile
import unittest
from datetime import datetime, timezone

import numpy as np
from PIL import Image

W = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(W / "sync"))
import blokken  # noqa: E402
import foto  # noqa: E402
import kaart  # noqa: E402
import mods  # noqa: E402
import status  # noqa: E402
import wereld  # noqa: E402
from model import Modellen  # noqa: E402
from spel import Spel  # noqa: E402

CFG = json.loads((W / "config.local.json").read_text())


class Hud(unittest.TestCase):
    def test_leest_de_vier_eerste_screenshots(self):
        inst = pathlib.Path(CFG["instantie"])
        fonts = foto.lettertypes(Spel(pathlib.Path(CFG["prism"]), "26.4"), inst)
        juist = {"21.49.34": (2021.66, 63.09, 1731.16), "22.11.15": (2484.30, 66.0, 2535.25),
                 "22.19.40": (1694.08, 71.0, 2344.27), "22.29.07": (560.79, 67.0, 1651.92)}
        for t, xyz in juist.items():
            pad = inst / f"minecraft/screenshots/2026-12-22_{t}_4K.png"
            if pad.exists():
                with Image.open(pad) as b:
                    self.assertEqual(foto.lees_coordinaten(b, fonts), xyz)

    def test_beeld_zonder_hud(self):
        glyphs = foto.sjablonen(np.zeros((128, 128, 4), np.uint8) + 255)
        self.assertIsNone(foto.lees_coordinaten(Image.new("RGB", (1920, 1080), "white"), [glyphs]))


class Status(unittest.TestCase):
    def test_stuurt_enkel_bij_wijziging_of_na_tien_minuten(self):
        t = lambda m: datetime(2026, 12, 22, 20, m, tzinfo=timezone.utc)  # noqa: E731
        aan = status.volgende(None, True, t(0), t(0))
        self.assertTrue(aan["online"])
        self.assertIsNone(status.volgende(aan, True, t(5), t(0)))
        self.assertEqual(status.volgende(aan, True, t(11), t(9))["since"], aan["since"])
        uit = status.volgende(aan, False, t(12), t(12))
        self.assertFalse(uit["online"])
        self.assertIsNone(status.volgende(uit, False, t(59), t(59)))


class Geweest(unittest.TestCase):
    def test_schat_pas_zichtbaar_als_je_er_was(self):
        with tempfile.TemporaryDirectory() as m:
            was = np.zeros((32, 32), bool)
            was[10:21, 10:21] = True
            np.savez(f"{m}/r.npz", was_hier=was)
            r = {(0, 0): f"{m}/r.npz"}
            self.assertTrue(wereld.geweest(r, 15 * 16, 15 * 16))
            self.assertFalse(wereld.geweest(r, 20 * 16, 15 * 16))  # enkel in de buurt
            self.assertFalse(wereld.geweest(r, 5000, 5000))


class Blokken(unittest.TestCase):
    def setUp(self):
        self.m = Modellen(Spel(pathlib.Path(CFG["prism"]), "26.4"))

    def test_modellen(self):
        self.assertTrue(self.m.bak("oak_log[axis=x]")[0] and self.m.bak("grass_block")[0] and self.m.bak("spruce_leaves")[0])
        for s in ("glass", "oak_stairs[facing=east]", "torch", "chest[facing=south]", "white_bed[part=head]", "oak_door[half=upper]"):
            self.assertFalse(self.m.bak(s)[0], s)
            self.assertTrue(self.m.bak(s)[1], s)

    def test_grot_en_erts_blijven_geheim(self):
        # 16 lagen steen met een donkere grot van glas en erts, daarboven lucht
        def chunk():
            ids = np.zeros((16, 16, 16), np.uint64)
            ids[8:12, 4:12, 4:12] = 1
            ids[10, 6, 6], ids[7, 6, 6], ids[15, 3, 3] = 2, 3, 3
            data = (ids.reshape(-1, 16) << (np.arange(16, dtype=np.uint64) * np.uint64(4))).sum(1, dtype=np.uint64).view(np.int64)
            hoogte = np.array([sum(80 << (9 * i) for i in range(7))] * 37, np.int64)
            licht = np.zeros(2048, np.int8)
            return {"status": "full", "Heightmaps": {"WORLD_SURFACE": hoogte}, "sections": [
                {"Y": 0, "SkyLight": licht, "block_states": {"palette": ["stone", "air", "glass", "diamond_ore"], "data": data}, "biomes": {"palette": ["minecraft:plains"]}}]}
        ruw, laag, hoog, staten = blokken.bouw({(i, j): chunk() for i in range(6) for j in range(6)}, self.m)
        self.assertEqual((laag, hoog, staten), (15, 16, ["stone"]))


class Mods(unittest.TestCase):
    def test_lijst_en_nieuwe_mod(self):
        inst, uitleg = pathlib.Path(CFG["instantie"]), json.loads((W / "mods.json").read_text())
        with tempfile.TemporaryDirectory() as t:
            m = mods.lees(inst, uitleg, pathlib.Path(t))
            self.assertEqual(len(m["mods"]), len(list((inst / "minecraft/mods").glob("*.jar"))))
            self.assertTrue(all(x["naam"] and x["versie"] and x["wat"] and x["groep"] in mods.GROEPEN for x in m["mods"]))
            self.assertTrue(all(x["link"] == "" or x["link"].startswith("https://") for x in m["mods"]))
            kaal = {x["id"]: x for x in mods.lees(inst, {}, pathlib.Path(t))["mods"]}  # zonder eigen uitleg
            self.assertTrue(kaal["sodium"]["wat"].startswith("Sodium is"))

    def test_naam(self):
        self.assertEqual(mods._naam("file/Faithful-32x-26.4.zip")[0], "Faithful")
        self.assertEqual(mods._naam("ComplementaryReimagined_r5.10.1.zip"), ("ComplementaryReimagined", "5.10.1"))


class Prestaties(unittest.TestCase):
    def test_enkel_behaald_en_volgende_stap(self):
        spel = Spel(pathlib.Path(CFG["prism"]), "26.4")
        t = "2026-12-22 18:16:29 +0100"
        lijst, groepen = spel.prestaties({"minecraft:story/root": {"done": True, "criteria": {"crafting_table": t}}})
        self.assertEqual({p["id"]: "tijd" in p for p in lijst}, {"story/root": True, "story/mine_stone": False})
        self.assertEqual((groepen[0]["naam"], groepen[0]["klaar"]), ("Minecraft", 1))


class Terrein(unittest.TestCase):
    def test_uitpakken(self):
        # 5 bits per waarde, 12 per long, aangevuld met nul
        w = [i % 17 for i in range(24)]
        longs = np.array([sum(v << (5 * i) for i, v in enumerate(w[d : d + 12])) for d in (0, 12)], dtype=np.int64)
        self.assertEqual(wereld._uitpakken(longs, 17, 24, 4).tolist(), w)

    def test_niets_buiten_je_route(self):
        was = {(0, 0): np.zeros((32, 32), bool)}
        was[0, 0][16, 16] = True
        g = kaart._gezien(was, (0, 0))
        self.assertTrue(g[18, 18] and g[18, 21])
        self.assertFalse(g[18, 22] or g[0, 0])


if __name__ == "__main__":
    unittest.main()
