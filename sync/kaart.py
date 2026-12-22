"""Maakt van ruw terrein een kaart in inkt en waterverf, per tegel van 512 × 512."""
import hashlib
import json

import numpy as np
from PIL import Image

VERSIE = "2"  # ophogen als de tekenstijl verandert
RAND = 32  # overlap met de buurtegels, zodat lijnen doorlopen
PAPIER = np.array([238, 239, 228], float)
INKT = np.array([37, 48, 59], float)


def _ruis(x, z, schaal):
    """Vloeiende ruis op wereldcoördinaten: elke tegel sluit aan op zijn buur."""
    gx, gz = np.floor_divide(x, schaal), np.floor_divide(z, schaal)
    fx, fz = (x % schaal) / schaal, (z % schaal) / schaal
    fx, fz = fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)

    def h(a, b):
        n = (a * 374761393 + b * 668265263) & 0xFFFFFFFF
        n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFF) / 65535

    return ((h(gx, gz) * (1 - fx) + h(gx + 1, gz) * fx) * (1 - fz)
            + (h(gx, gz + 1) * (1 - fx) + h(gx + 1, gz + 1) * fx) * fz)


def _vaag(a, r):
    a = a.astype(float)
    for as_ in (0, 1):
        n = a.shape[as_]
        vorm = [(r + 1, r) if i == as_ else (0, 0) for i in range(2)]
        c = np.cumsum(np.pad(a, vorm, "edge"), axis=as_)
        a = (np.take(c, range(2 * r + 1, n + 2 * r + 1), as_) - np.take(c, range(n), as_)) / (2 * r + 1)
    return a


def _groei(m):
    p = np.pad(m, 1, "edge")
    return p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]


def _meng(rgb, kleur, sterkte):
    return rgb + (kleur - rgb) * np.asarray(sterkte)[..., None]


def teken(r, x0, z0):
    kleur, hoogte, diepte, masker = r["kleur"].astype(float), r["hoogte"].astype(float), r["diepte"], r["masker"]
    zz, xx = np.mgrid[z0 : z0 + masker.shape[0], x0 : x0 + masker.shape[1]]
    water = diepte > 0

    # land: rustiger kleur, papier schijnt door
    grijs = kleur.mean(2, keepdims=True)
    rgb = _meng(grijs + (kleur - grijs) * 1.15, PAPIER, 0.26 + 0.18 * _ruis(xx, zz, 23))
    helling = np.clip((np.roll(hoogte, 1, 0) + np.roll(hoogte, 1, 1) - 2 * hoogte) / 8, -1, 1)
    helling[~masker] = 0
    rgb = rgb * (1 - 0.30 * helling[..., None])
    trap = np.floor(_vaag(hoogte, 3) / 12)
    lijn = (trap != np.roll(trap, 1, 0)) | (trap != np.roll(trap, 1, 1))
    rgb = _meng(rgb, INKT, 0.22 * (lijn & ~water))

    # water: lichte wassing, donkerder in de diepte, met golflijnen langs de kust
    diep = np.clip(_vaag(diepte, 2) / 34, 0, 1)
    zee = _meng(np.broadcast_to(np.array([176.0, 206, 210]), rgb.shape), np.array([84.0, 134, 156]), diep * 0.85)
    zee = _meng(zee, PAPIER, 0.16 * _ruis(xx, zz, 31))
    rgb = np.where(water[..., None], zee, rgb)
    kust = water & _groei(~water & masker)
    zone = ~water & masker
    for stap in range(1, 14):
        nieuw = _groei(zone)
        if stap in (5, 12):
            rgb = _meng(rgb, INKT, (0.30 if stap == 5 else 0.16) * (nieuw & ~zone & water & (_ruis(xx, zz, 9) > 0.35)))
        zone = nieuw
    rgb = _meng(rgb, INKT, 0.78 * kust)

    # rand van het ontdekte gebied: verf die op het papier stopt
    zacht = _vaag(_vaag(masker, 7), 7) + (_ruis(xx, zz, 19) - 0.5) * 0.34 + (_ruis(xx, zz, 5) - 0.5) * 0.12
    dek = np.clip((zacht - 0.52) * 9, 0, 1) * masker
    rgb = _meng(rgb, INKT, 0.26 * np.clip(1 - np.abs(zacht - 0.62) * 9, 0, 1) * masker)
    return np.dstack([np.clip(rgb, 0, 255), dek * 255]).astype(np.uint8)


def _gezien(was_hier, sleutel):
    """Chunks binnen 3 chunks van je route, voor deze regio plus een rand van 4 chunks."""
    vel = np.zeros((32 * 3, 32 * 3), bool)
    for dz in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if (b := was_hier.get((sleutel[0] + dx, sleutel[1] + dz))) is not None:
                vel[(dz + 1) * 32 : (dz + 2) * 32, (dx + 1) * 32 : (dx + 2) * 32] = b
    uit = np.zeros_like(vel)
    for z, x in np.argwhere(vel):
        for dz in range(-3, 4):
            for dx in range(-3, 4):
                if dz * dz + dx * dx <= 10 and 0 <= z + dz < 96 and 0 <= x + dx < 96:
                    uit[z + dz, x + dx] = True
    r = RAND // 16
    return uit[32 - r : 64 + r, 32 - r : 64 + r]


def maak_tegels(regios, doel, merken_pad):
    """regios: {(rx, rz): pad naar .npz}. Hertekent enkel tegels waar iets veranderde."""
    doel.mkdir(parents=True, exist_ok=True)
    merk, was_hier = {}, {}
    for k, pad in regios.items():
        with np.load(pad) as d:
            merk[k], was_hier[k] = str(d["merk"]), d["was_hier"]
    oud = json.loads(merken_pad.read_text()) if merken_pad.exists() else {}
    nieuw, n = {}, 512 + 2 * RAND
    actief = {k for k, v in was_hier.items() if v.any()}
    for rx, rz in regios:
        buren = [(rx + a, rz + b) for a in (-1, 0, 1) for b in (-1, 0, 1)]
        if not actief.intersection(buren):
            continue
        sleutel = f"r.{rx}.{rz}"
        nu = VERSIE + "".join(merk.get(b, "-") for b in buren)
        if oud.get(sleutel, {}).get("merk") == nu:
            nieuw[sleutel] = oud[sleutel]
            continue
        gezien = _gezien(was_hier, (rx, rz))
        leeg = not gezien[RAND // 16 : -RAND // 16, RAND // 16 : -RAND // 16].any()
        nieuw[sleutel] = {"merk": nu, "leeg": leeg}
        if leeg:
            continue
        vel = {}
        for dz in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if (rx + dx, rz + dz) not in regios:
                    continue

                def vak(d):  # (doel, bron)
                    return {-1: (slice(0, RAND), slice(512 - RAND, 512)), 0: (slice(RAND, RAND + 512), slice(0, 512)),
                            1: (slice(RAND + 512, n), slice(0, RAND))}[d]

                (zd, zb), (xd, xb) = vak(dz), vak(dx)
                with np.load(regios[rx + dx, rz + dz]) as d:
                    for k in ("kleur", "hoogte", "diepte", "masker"):
                        bron = d[k]
                        vel.setdefault(k, np.zeros((n, n) + bron.shape[2:], bron.dtype))[zd, xd] = bron[zb, xb]
        vel["masker"] &= np.kron(gezien, np.ones((16, 16), bool))
        beeld = teken(vel, rx * 512 - RAND, rz * 512 - RAND)[RAND:-RAND, RAND:-RAND]
        Image.fromarray(beeld, "RGBA").save(doel / f"{sleutel}.webp", quality=88, method=4)
    vol = {k for k, v in nieuw.items() if not v["leeg"]}
    for bestand in doel.glob("r.*.webp"):
        if bestand.stem not in vol:
            bestand.unlink()
    merken_pad.write_text(json.dumps(nieuw))
    return sorted([int(v) for v in k.split(".")[1:]] for k in vol)
