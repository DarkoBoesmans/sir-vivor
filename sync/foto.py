"""Screenshots: coördinaten lezen uit de HUD en webversies maken."""
import io
import json
import re
import zipfile

import numpy as np
from PIL import Image

TEKENS = "XYZ:-.,0123456789"
PATROON = re.compile(r"X:(-?\d+\.\d+),?Y:(-?\d+\.\d+),?Z:(-?\d+\.\d+)")


FIJN = 4  # vergelijk op 4 × 4 punten per lettertypepixel


def lettertypes(spel, instantie):
    """ascii.png uit de actieve resourcepacks (laatste wint), daarna die van het spel."""
    pad, uit = "assets/minecraft/textures/font/ascii.png", []
    opties = (instantie / "minecraft/options.txt").read_text()
    if m := re.search(r"^resourcePacks:(\[.*\])$", opties, re.M):
        for naam in reversed(json.loads(m[1])):
            pack = instantie / "minecraft/resourcepacks" / naam.removeprefix("file/")
            if pack.is_dir() and (pack / pad).exists():
                uit.append((pack / pad).read_bytes())
            elif pack.is_file():
                with zipfile.ZipFile(pack) as z:
                    if pad in z.namelist():
                        uit.append(z.read(pad))
    uit.append(spel.zip.read(pad))
    return [sjablonen(np.array(Image.open(io.BytesIO(b)).convert("RGBA"))) for b in uit]


def _raster(g, breed):
    """Herbemonstert een glyph naar een vast raster van 8 hoog en `breed` lettertypepixels."""
    ys = ((np.arange(8 * FIJN) + 0.5) * g.shape[0] / (8 * FIJN)).astype(int)
    xs = ((np.arange(breed * FIJN) + 0.5) * g.shape[1] / (breed * FIJN)).astype(int)
    return g[np.ix_(ys, xs)]


def sjablonen(font: np.ndarray):
    """Glyphs uit een lettertypeblad (rooster van 16 × 16 tekens, elke resolutie)."""
    cel, uit = font.shape[0] // 16, {}
    for t in TEKENS:
        r, k = divmod(ord(t), 16)
        g = font[r * cel : (r + 1) * cel, k * cel : (k + 1) * cel, 3] > 100
        kol = np.flatnonzero(g.any(0))
        breed = max(1, round((kol[-1] + 1 - kol[0]) * 8 / cel))
        uit[t] = (breed, _raster(g[:, kol[0] : kol[-1] + 1], breed))
    return uit


def _groepen(aan):
    rand = np.flatnonzero(np.diff(np.r_[0, aan.astype(int), 0]))
    return list(zip(rand[::2], rand[1::2]))


def _lees_rij(masker, boven, s, glyphs):
    """Leest één tekstrij; s = schermpixels per lettertypepixel."""
    band = masker[boven : boven + 8 * s]
    if band.shape[0] < 8 * s:
        return ""
    tekst = ""
    for a, b in _groepen(band.any(0)):
        breed = round((b - a) / s)
        kans = [(np.mean(_raster(band[:, a:b], w) != g), t) for t, (w, g) in glyphs.items() if w == breed]
        fout, teken = min(kans, default=(1, "?"))
        tekst += teken if fout < 0.16 else "?"
    return tekst


def lees_coordinaten(beeld: Image.Image, fonts):
    a = np.asarray(beeld.convert("RGB"))
    h, w = a.shape[:2]
    hoek = a[: h // 5]
    for deel in (hoek[:, w * 3 // 4 :], hoek[:, : w // 4], hoek):
        masker = deel.min(2) >= 215
        for boven, onder in _groepen(masker.any(1)):
            for s in range(1, 9):
                if not 7 * s - 1 <= onder - boven <= 9 * s + 1:
                    continue
                for glyphs in fonts:
                    if m := PATROON.search(_lees_rij(masker, boven, s, glyphs)):
                        return tuple(float(x) for x in m.groups())
    return None


def bewaar(beeld, doel, naam):
    doel.mkdir(parents=True, exist_ok=True)
    for breed, achter in ((1920, ""), (720, "-klein")):
        pad = doel / f"{naam}{achter}.webp"
        if not pad.exists():
            k = beeld.convert("RGB")
            k.thumbnail((breed, breed))
            k.save(pad, quality=80)


def deelbeeld(fotos, pad):
    """Voorbeeldplaatje voor gedeelde links: laatste foto's op het bureau."""
    vel = Image.new("RGB", (1200, 630), "#2b4438")
    plek = [(610, 210, 4), (50, 190, -6), (290, 60, -1)]
    for beeld, (x, y, hoek) in zip(fotos[:3][::-1], plek[-len(fotos[:3]) :]):
        k = beeld.convert("RGB").resize((560, 315))
        kader = Image.new("RGBA", (600, 385), "#f4f3ec")
        kader.paste(k, (20, 20))
        kader = kader.rotate(hoek, expand=True, resample=Image.BICUBIC)
        vel.paste(kader, (x, y - 20), kader)
    vel.save(pad, quality=84)
