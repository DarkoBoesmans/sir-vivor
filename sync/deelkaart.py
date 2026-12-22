"""De kaart die verschijnt als iemand de link deelt: 1200 × 630, telkens met de nieuwste cijfers."""
import pathlib

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

SPAR, INKT, KRAFT, PAPIER, TULP, ORANJE, FOTO = "#2b4438", "#25303b", "#cfb183", "#eeefe4", "#a92d25", "#e39a35", "#fafbf5"
LETTERS = pathlib.Path(__file__).resolve().parent.parent / "site/node_modules/@fontsource"


def _letter(naam, maat):
    return ImageFont.truetype(LETTERS / f"{naam.rsplit('-', 1)[0]}/files/{naam.rsplit('-', 1)[0]}-latin-{naam.rsplit('-', 1)[1]}-normal.woff", maat)


def _passend(tekst, naam, maat, breed):
    while (f := _letter(naam, maat)).getlength(tekst) > breed and maat > 24:
        maat -= 2
    return f


def _plak(vel, blad, midden, hoek):
    """Legt een blad schuin op het bureau, met schaduw."""
    blad = ImageOps.expand(blad.convert("RGBA"), 2, (0, 0, 0, 0)).rotate(hoek, expand=True, resample=Image.BICUBIC)
    x, y = midden[0] - blad.width // 2, midden[1] - blad.height // 2
    schaduw = Image.new("RGBA", vel.size)
    schaduw.paste((10, 20, 15, 130), (x + 3, y + 7), blad.getchannel("A"))
    vel.alpha_composite(schaduw.filter(ImageFilter.GaussianBlur(7)))
    vel.alpha_composite(blad, (max(x, 0), max(y, 0)), (max(-x, 0), max(-y, 0)))


def _tape(vel, midden, hoek):
    t = Image.new("RGBA", (110, 30), (232, 196, 92, 205)).rotate(hoek, expand=True, resample=Image.BICUBIC)
    vel.alpha_composite(t, (midden[0] - t.width // 2, max(0, midden[1] - t.height // 2)))


def _kaartblad(w, map_, breed, hoog):
    blad = Image.new("RGBA", (breed, hoog), PAPIER)
    d = ImageDraw.Draw(blad)
    for v in range(0, max(breed, hoog), 26):
        d.line((v, 0, v, hoog), "#cbd6cf")
        d.line((0, v, breed, v), "#cbd6cf")
    if not w["tegels"]:
        return blad
    x0, z0 = (min(t[i] for t in w["tegels"]) for i in (0, 1))
    nx, nz = (max(t[i] for t in w["tegels"]) - o + 1 for i, o in ((0, x0), (1, z0)))
    per = max(16, min(512, 2400 // max(nx, nz)))  # grote werelden blijven licht
    land = Image.new("RGBA", (nx * per, nz * per))
    for x, z in w["tegels"]:
        with Image.open(map_ / f"r.{x}.{z}.webp") as t:
            land.paste(t.convert("RGBA").resize((per, per), Image.LANCZOS), ((x - x0) * per, (z - z0) * per))
    vak = land.getbbox() or (0, 0, *land.size)
    land = land.crop(vak)
    s = min((breed - 60) / land.width, (hoog - 60) / land.height)
    land = land.resize((max(1, round(land.width * s)), max(1, round(land.height * s))), Image.LANCZOS)
    ox, oy = (breed - land.width) // 2, (hoog - land.height) // 2
    blad.alpha_composite(land, (ox, oy))
    for p in sorted((p for p in w["plekken"] if p["dim"] == "overworld"), key=lambda p: p["basis"]):
        x = ox + ((p["x"] / 512 - x0) * per - vak[0]) * s
        y = oy + ((p["z"] / 512 - z0) * per - vak[1]) * s
        r = 15 if p["basis"] else 9
        d.ellipse((x - r, y - r, x + r, y + r), ORANJE if p["basis"] else FOTO, INKT, 3)
        if p["basis"]:
            d.polygon([(x - 8, y), (x, y - 8), (x + 8, y), (x + 5, y), (x + 5, y + 7), (x - 5, y + 7), (x - 5, y)], INKT)
    return blad


def _polaroid(p, fotos, breed):
    with Image.open(fotos / f"{p['fotos'][-1]['naam']}.webp") as b:
        beeld = ImageOps.fit(b.convert("RGB"), (breed - 24, round((breed - 24) / 1.6)), Image.LANCZOS)
    blad = Image.new("RGBA", (breed, beeld.height + 66), FOTO)
    blad.paste(beeld, (12, 12))
    f = _passend(p["naam"], "caveat-brush-400", 34, breed - 32)
    ImageDraw.Draw(blad).text((16, beeld.height + 39), p["naam"], INKT, f, anchor="lm")
    return blad


def maak(w, data, pad):
    vel = Image.new("RGBA", (1200, 630), SPAR)
    _plak(vel, _kaartblad(w, data / "kaart", 440, 560), (660, 318), -2)
    _tape(vel, (650, 38), 3)
    basis = [p for p in w["plekken"] if p["basis"]]
    rest = sorted((p for p in w["plekken"] if not p["basis"]), key=lambda p: (p["soort"] != "spot", p["fotos"][-1]["tijd"]), reverse=True)
    for p, midden, hoek in zip((rest[:1] + basis + rest[1:])[:2], ((1030, 165), (1010, 455)), (5, -4)):
        _plak(vel, _polaroid(p, data / "fotos", 330), midden, hoek)

    d = ImageDraw.Draw(vel)
    d.text((52, 44), w["naam"], PAPIER, _passend(w["naam"], "caveat-brush-400", 116, 370))
    d.text((56, 176), "A Minecraft hardcore world", PAPIER, _letter("courier-prime-700", 23))
    d.text((56, 206), "by BloatedVirus", PAPIER, _letter("courier-prime-700", 23))
    staat = f"Died on day {w['dagen']}" if w["dood"] else f"Day {w['dagen']}, still alive"
    f = _passend(staat, "caveat-brush-400", 44, 330)
    strook = Image.new("RGBA", (round(f.getlength(staat)) + 36, 62), TULP)
    ImageDraw.Draw(strook).text((18, 31), staat, "white", f, anchor="lm")
    _plak(vel, strook, (56 + strook.width // 2, 290), 1.5)
    klaar = sum(t["klaar"] for t in w["prestatieGroepen"])
    for i, (n, wat) in enumerate(((len(w["plekken"]), "places found"), (len(w["biomen"]), f"of {w['biomenTotaal']} biomes"),
                                  (klaar, "achievements"), (round(w["gespeeld"] / 3600), "hours played"))):
        y = 378 + i * 58
        d.text((56, y), str(n), ORANJE, _letter("caveat-brush-400", 56), anchor="lm")
        d.text((72 + max(66, _letter("caveat-brush-400", 56).getlength(str(n))), y + 3), wat, PAPIER, _letter("courier-prime-700", 25), anchor="lm")
    vel.convert("RGB").save(pad, quality=86, optimize=True, progressive=True)
