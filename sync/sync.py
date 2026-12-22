#!/usr/bin/env python3
"""Leest de wereld (alleen-lezen) en schrijft de data voor de site."""
import json
import math
import pathlib
import sys
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime

from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import blokken  # noqa: E402
import deelkaart  # noqa: E402
import foto  # noqa: E402
import kaart  # noqa: E402
import mods  # noqa: E402
import wereld  # noqa: E402
from nbt import lees_bestand  # noqa: E402
from spel import Spel, kaal  # noqa: E402

WORTEL = pathlib.Path(__file__).resolve().parent.parent
DATA = WORTEL / "site/public/data"
CACHE = WORTEL / ".cache"
LOGBOEK = WORTEL / "logbook.json"
KAARTEN = WORTEL / "maps.local.json"  # blijft op deze pc: verklapt plekken


def laad(pad, anders):
    return json.loads(pad.read_text()) if pad.exists() else anders


def schrijf(pad, data):
    pad.parent.mkdir(parents=True, exist_ok=True)
    tekst = json.dumps(data, ensure_ascii=False, indent=1, default=json_getal) + "\n"
    if not pad.exists() or pad.read_text() != tekst:
        pad.write_text(tekst)


def tijd(t):  # "2026-12-22 18:16:29 +0100"
    return datetime.strptime(t, "%Y-%m-%d %H:%M:%S %z").isoformat()


def in_rugzak(items):
    """Alle items, ook die in bundels en shulkers."""
    for i in items:
        yield i
        c = i.get("components", {})
        yield from in_rugzak(c.get("minecraft:bundle_contents", []))
        yield from in_rugzak([x.get("item", {}) for x in c.get("minecraft:container", [])])


def item(i, spel):
    c = i.get("components", {})
    ench = c.get("minecraft:enchantments") or c.get("minecraft:stored_enchantments") or {}
    ench = ench.get("levels", ench)
    uit = {"id": kaal(i["id"]), "naam": spel.naam("item", i["id"]), "aantal": i.get("count", 1)}
    if v := c.get("minecraft:item_name", {}):
        uit["naam"] = spel.vertaal(v["translate"]) if isinstance(v, dict) and "translate" in v else uit["naam"]
    if isinstance(v := c.get("minecraft:custom_name"), str):
        uit["naam"] = v.strip('"')
    if c.get("minecraft:damage"):
        uit["schade"] = int(c["minecraft:damage"])
    if ench:
        uit["ench"] = {kaal(k): int(v) for k, v in ench.items()}
    if c.get("minecraft:repair_cost"):
        uit["werk"] = int(c["minecraft:repair_cost"])
    if b := c.get("minecraft:bundle_contents"):
        uit["inhoud"] = [item(x, spel) for x in b]
    return uit


def schatkaarten(speler, spel, regios, plek):
    """Onthoudt schatkaarten op deze pc, maar geeft enkel terug waar de speler echt geweest is.
    Is er al een foto van die plek, dan staat ze al op de kaart."""
    bekend = {k["id"]: k for k in laad(KAARTEN, [])}
    for i in in_rugzak(speler.get("Inventory", []) + speler.get("EnderItems", [])):
        for d in i.get("components", {}).get("minecraft:map_decorations", {}).values():
            id_ = f"{kaal(d['type'])}-{int(d['x'])}-{int(d['z'])}"
            bekend[id_] = {"id": id_, "type": kaal(d["type"]), "name": item(i, spel)["naam"],
                           "x": int(d["x"]), "z": int(d["z"])}
    schrijf(KAARTEN, list(bekend.values()))
    return [{"id": k["id"], "naam": k["name"].removesuffix(" Map"), "x": k["x"], "z": k["z"]} for k in bekend.values()
            if wereld.geweest(regios, k["x"], k["z"])
            and not any(p["dim"] == "overworld" and math.hypot(p["x"] - k["x"], p["z"] - k["z"]) < 150 for p in plek)]


def plekken(shots, dims, spel, logboek, fonts):
    cache_pad = CACHE / "fotos.json"
    cache, uit, los = laad(cache_pad, {}), {}, []
    for pad in shots:
        naam = pad.stem.removesuffix("_4K")
        eigen = logboek["photos"].get(naam, {})
        if eigen.get("hide"):
            continue
        c = cache.get(naam)
        if not c:
            with Image.open(pad) as beeld:
                beeld.load()
                xyz = foto.lees_coordinaten(beeld, fonts)
                foto.bewaar(beeld, DATA / "fotos", naam)
            c = cache[naam] = {"xyz": xyz, "klaar": False}
        elif not (DATA / "fotos" / f"{naam}-klein.webp").exists():
            with Image.open(pad) as beeld:
                foto.bewaar(beeld, DATA / "fotos", naam)
        xyz = [eigen["x"], eigen.get("y", 64), eigen["z"]] if "x" in eigen else c["xyz"]
        f = {"naam": naam, "tijd": datetime.fromtimestamp(pad.stat().st_mtime).astimezone().isoformat("T", "seconds"),
             "notitie": eigen.get("note", "")}
        if not xyz:
            los.append(f)
            continue
        if not c["klaar"] or c.get("voor") != list(xyz):
            for dim, regiomap in dims.items():
                bestaat, st, biome = wereld.plek_bij(regiomap, *xyz)
                if bestaat:
                    c.update(klaar=True, voor=list(xyz), dim=dim, structuur=st, biome=biome)
                    break
        st, dim = c.get("structuur"), c.get("dim", "overworld")
        sleutel = f"{st['id']}-{st['chunk'][0]}-{st['chunk'][1]}" if st else f"spot-{round(xyz[0] / 64)}-{round(xyz[2] / 64)}"
        if sleutel not in uit:
            biome = spel.naam("biome", c["biome"]) if c.get("biome") else ""
            basis = wereld.structuurnaam(st["id"], spel) if st else (biome or "Unknown spot")
            e = logboek["places"].setdefault(sleutel, {"name": "", "note": ""})
            if e.get("hide"):
                continue
            uit[sleutel] = {"id": sleutel, "naam": e.get("name") or basis, "soort": st["id"] if st else "spot",
                            "type": basis, "biome": biome, "dim": dim, "notitie": e.get("note", ""), "basis": bool(e.get("base")),
                            "x": round(xyz[0]), "y": round(xyz[1]), "z": round(xyz[2]), "fotos": []}
        uit[sleutel]["fotos"].append(f)
    schrijf(cache_pad, cache)
    return list(uit.values()), los


def dagboek(prestaties, plek, spel):
    uit = []
    for id_, a in prestaties.items():
        if isinstance(a, dict) and a.get("done") and "recipes/" not in id_ and (p := spel.prestatie(id_)):
            uit.append({"soort": "prestatie", "tijd": tijd(max(a["criteria"].values())), **p})
    biomen = prestaties.get("minecraft:adventure/adventuring_time", {}).get("criteria", {})
    for b, t in biomen.items():
        uit.append({"soort": "biome", "tijd": tijd(t), "titel": spel.naam("biome", b)})
    for p in plek:
        uit.append({"soort": "plek", "tijd": p["fotos"][0]["tijd"], "titel": p["naam"], "plek": p["id"]})
    return sorted(uit, key=lambda x: x["tijd"])


def json_getal(v):
    return v.item()  # numpy-getallen


_spel = None


def _start_werker(prism, versie):
    global _spel
    _spel = Spel(prism, versie)


def _lees_regio(pad):
    return wereld.regio_uit_cache(pad, _spel, CACHE / "regio")


def main():
    cfg = json.loads((WORTEL / "config.local.json").read_text())
    prism, instantie = pathlib.Path(cfg["prism"]), pathlib.Path(cfg["instantie"])
    save = instantie / "minecraft/saves" / cfg["wereld"]
    level = lees_bestand(save / "level.dat")["Data"]
    spel = Spel(prism, level["Version"]["Name"])
    speler = lees_bestand(next((save / "players/data").glob("*.dat")))
    stats = json.loads(next((save / "players/stats").glob("*.json")).read_text())["stats"]
    prestaties = json.loads(next((save / "players/advancements").glob("*.json")).read_text())
    klok = lees_bestand(save / "data/minecraft/world_clocks.dat")["data"]
    dims = {d: save / f"dimensions/minecraft/{d}/region" for d in ("overworld", "the_nether", "the_end")}

    logboek = laad(LOGBOEK, {"places": {}, "photos": {}})
    shots = sorted((instantie / "minecraft/screenshots").glob("*.png"))
    plek, los = plekken(shots, dims, spel, logboek, foto.lettertypes(spel, instantie))
    schrijf(LOGBOEK, logboek)

    paden = sorted(dims["overworld"].glob("r.*.mca"))
    with ProcessPoolExecutor(6, initializer=_start_werker, initargs=(prism, level["Version"]["Name"])) as pool:
        regios = {tuple(int(v) for v in p.stem.split(".")[1:]): r for p, r in zip(paden, pool.map(_lees_regio, paden))}
    tegels = kaart.maak_tegels(regios, DATA / "kaart", CACHE / "tegels.json")

    n3d, vers = blokken.maak(regios, dims["overworld"], prism, level["Version"]["Name"], DATA, CACHE)

    behaald, groepen = spel.prestaties(prestaties)
    for p in behaald:
        if "tijd" in p:
            p["tijd"] = tijd(p["tijd"])
    eigen = stats.get("minecraft:custom", {})
    kort = lambda s: {kaal(k): v for k, v in s.items()}  # noqa: E731
    top = lambda g, soort: [{"naam": spel.naam(soort, k), "aantal": v}  # noqa: E731
                            for k, v in sorted(stats.get(f"minecraft:{g}", {}).items(), key=lambda x: -x[1])]
    biomen = prestaties.get("minecraft:adventure/adventuring_time", {}).get("criteria", {})
    bed, start = speler.get("respawn"), level["spawn"]["pos"]
    w = {
        "naam": level["LevelName"], "versie": level["Version"]["Name"],
        "hardcore": bool(level["difficulty_settings"]["hardcore"]),
        "dood": eigen.get("minecraft:deaths", 0) > 0,
        "dagen": int(klok["minecraft:overworld"]["total_ticks"]) // 24000,
        "gespeeld": eigen.get("minecraft:play_time", 0) // 20,
        "bijgewerkt": datetime.fromtimestamp(level["LastPlayed"] / 1000).astimezone().isoformat("T", "seconds"),
        "speler": {"x": round(speler["Pos"][0]), "y": round(speler["Pos"][1]), "z": round(speler["Pos"][2]),
                   "dim": kaal(speler["Dimension"]), "leven": round(float(speler.get("Health", 20)), 1),
                   "honger": speler["foodLevel"], "level": speler["XpLevel"]},
        "bed": {"x": int(bed["pos"][0]), "z": int(bed["pos"][2]), "dim": kaal(bed["dimension"])} if bed else None,
        "start": {"x": start[0], "z": start[2]},
        "plekken": plek, "losseFotos": los, "gevonden": schatkaarten(speler, spel, regios, plek), "tegels": tegels,
        "prestaties": behaald, "prestatieGroepen": groepen,
        "dagboek": dagboek(prestaties, plek, spel),
        "biomen": [spel.naam("biome", b) for b in biomen], "biomenTotaal": spel.aantal_biomen(),
        "rugzak": [{**item(i, spel), "vak": i["Slot"]} for i in speler.get("Inventory", [])],
        "uitrusting": {k: item(v, spel) for k, v in speler.get("equipment", {}).items() if "id" in v},
        "stats": kort(eigen), "verslagen": top("killed", "entity"), "gedolven": top("mined", "block")[:12],
        "gemaakt": top("crafted", "item")[:12],
        "mods": mods.lees(instantie, laad(WORTEL / "mods.json", {}), DATA),
    }
    schrijf(DATA / "wereld.json", w)
    deelkaart.maak(w, DATA, WORTEL / "site/public/share.jpg")
    schrijf(DATA / "enchantments.json", spel.enchantments())
    print(f"{len(plek)} plekken, {len(los)} foto's zonder coördinaten, {len(tegels)} kaarttegels, {n3d} blokkentegels ({vers} vernieuwd), {len(w['mods']['mods'])} mods")


if __name__ == "__main__":
    main()
