"""Kleine NBT-lezer: enkel lezen, nooit schrijven."""
import gzip
import struct
import zlib

import numpy as np

_GETAL = {1: ("b", 1), 2: ("h", 2), 3: ("i", 4), 4: ("q", 8), 5: ("f", 4), 6: ("d", 8)}
_REEKS = {7: (">i1", 1), 11: (">i4", 4), 12: (">i8", 8)}


def lees(b: bytes):
    if b[:2] == b"\x1f\x8b":
        b = gzip.decompress(b)
    p = 0

    def getal(t):
        nonlocal p
        f, n = _GETAL[t]
        v = struct.unpack_from(">" + f, b, p)[0]
        p += n
        return v

    def tekst():
        nonlocal p
        n = struct.unpack_from(">H", b, p)[0]
        v = b[p + 2 : p + 2 + n].decode("utf8", "replace")
        p += 2 + n
        return v

    def tag(t):
        nonlocal p
        if t in _GETAL:
            return getal(t)
        if t == 8:
            return tekst()
        if t in _REEKS:
            n = getal(3)
            d, g = _REEKS[t]
            v = np.frombuffer(b, d, n, p)
            p += n * g
            return v
        if t == 9:
            t2 = getal(1)
            return [tag(t2) for _ in range(getal(3))]
        if t == 10:
            d = {}
            while (t2 := getal(1)) != 0:
                k = tekst()
                d[k] = tag(t2)
            return d
        raise ValueError(f"onbekende NBT-tag {t}")

    t = getal(1)
    tekst()
    return tag(t)


def lees_bestand(pad):
    return lees(pad.read_bytes())


def chunks(pad):
    """Alle leesbare chunks van een .mca. Een half weggeschreven chunk slaan we over."""
    b = pad.read_bytes()
    if len(b) < 8192:
        return
    for i in range(1024):
        o = int.from_bytes(b[i * 4 : i * 4 + 3], "big") * 4096
        if not o or o + 5 > len(b):
            continue
        n = int.from_bytes(b[o : o + 4], "big")
        soort, data = b[o + 4], b[o + 5 : o + 4 + n]
        try:
            yield lees(zlib.decompress(data) if soort == 2 else data)
        except (zlib.error, struct.error, ValueError, IndexError):
            continue
