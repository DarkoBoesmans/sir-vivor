"""Leest welke mods, resource packs en shader aan staan (alleen-lezen).
De uitleg komt uit mods.json; een nieuwe mod zonder uitleg toont zijn eigen omschrijving."""
import io
import json
import re
import tomllib
import zipfile
from urllib.parse import urlparse

from PIL import Image

GROEPEN = ("speed", "looks", "comfort", "under")
SITES = ("modrinth.com", "curseforge.com", "github.com")


def _icoon(z, pad, doel):
    """Klein icoon uit het bestand zelf; geeft de bestandsnaam terug, of niets."""
    if isinstance(pad, dict):
        pad = pad[max(pad, key=int)]
    try:
        with Image.open(io.BytesIO(z.read(pad))) as b:
            b = b.convert("RGBA").crop((0, 0, b.width, min(b.width, b.height)))  # geanimeerd: enkel het eerste beeld
            b.thumbnail((96, 96), Image.LANCZOS)
            uit = io.BytesIO()
            b.save(uit, "WEBP", quality=88)
    except (KeyError, OSError, ValueError, TypeError, AttributeError):
        return ""
    doel.parent.mkdir(parents=True, exist_ok=True)
    if not doel.exists() or doel.read_bytes() != uit.getvalue():
        doel.write_bytes(uit.getvalue())
    return doel.name


def _adres(m, project):
    for u in (m.get("contact", {}).get("homepage") or "", m.get("contact", {}).get("sources") or ""):
        d = urlparse(u)
        if d.scheme == "https" and any((d.hostname or "").endswith(s) for s in SITES):
            return u
    return f"https://www.curseforge.com/projects/{project}" if project else ""


def _naam(n):  # "ComplementaryReimagined_r5.10.1.zip" -> naam en versie
    n = n.removeprefix("file/").removesuffix(".zip")
    m = re.match(r"(.*?)[-_. ]+[rv]?(\d[\w.]*x?)(?:[-_].*)?$", n)
    return (m[1], m[2]) if m else (n, "")


def _mooi(n):
    return re.sub(r"(?<=[a-z])(?=[A-Z])", " ", n).replace("-", " ").replace("_", " ")


def lees(instantie, uitleg, data):
    mc, uit, iconen = instantie / "minecraft", [], set()
    bron = {}
    for t in (mc / "mods/.index").glob("*.toml"):
        d = tomllib.loads(t.read_text())
        bron[d["filename"]] = d.get("update", {}).get("curseforge", {}).get("project-id")
    manifest = instantie / "flame/manifest.json"
    pack = json.loads(manifest.read_text()) if manifest.exists() else None
    uit_pack = {f["projectID"] for f in pack["files"]} if pack else set()
    extra = instantie / "flame/overrides.txt"
    extra = extra.read_text() if extra.exists() else ""

    for jar in sorted((mc / "mods").glob("*.jar")):
        try:
            with zipfile.ZipFile(jar) as z:
                m = json.loads(z.read("fabric.mod.json"), strict=False)
                e = uitleg.get(m["id"], {})
                if e.get("hide"):
                    continue
                icoon = _icoon(z, m.get("icon"), data / "mods" / f"{re.sub(r'[^a-z0-9_-]', '', m['id'].lower())}.webp")
        except (zipfile.BadZipFile, KeyError, json.JSONDecodeError):
            continue
        iconen.add(icoon)
        project, badge = bron.get(jar.name), m.get("custom", {}).get("modmenu", {}).get("badges", [])
        makers = [a if isinstance(a, str) else a["name"] for a in m.get("authors", [])]
        uit.append({"id": m["id"], "naam": e.get("name") or re.sub(r" v[\d.]+$", "", m.get("name") or m["id"]),
                    "versie": re.split(r"[+]|-(?:fabric|build)", m["version"])[0],
                    "door": ", ".join(re.sub(r" \(.*\)", "", x) for x in makers[:2]) + (" and others" if len(makers) > 2 else ""),
                    "wat": e.get("what") or (m.get("description") or "").strip().split("\n")[0][:200],
                    "groep": e.get("group") if e.get("group") in GROEPEN else ("under" if "library" in badge else "comfort"),
                    "eigen": bool(pack) and project not in uit_pack and jar.name not in extra,
                    "icoon": icoon, "link": e.get("link") or _adres(m, project)})
    rang = {k: i for i, k in enumerate(uitleg)}
    uit.sort(key=lambda x: (rang.get(x["id"], -1), x["naam"].lower()))

    opties = dict(r.split(":", 1) for r in (mc / "options.txt").read_text().splitlines() if ":" in r)
    packs = []
    for n in reversed(json.loads(opties.get("resourcePacks", "[]"))):  # bovenste pack eerst
        pad = mc / "resourcepacks" / n.removeprefix("file/")
        naam, versie = _naam(n)
        e = uitleg.get(naam, {})
        if not n.startswith("file/") or e.get("hide") or not pad.exists():
            continue
        icoon = ""
        if pad.is_file():
            with zipfile.ZipFile(pad) as z:
                icoon = _icoon(z, "pack.png", data / "mods" / f"pack-{re.sub(r'[^a-z0-9]', '', naam.lower())}.webp")
        iconen.add(icoon)
        packs.append({"naam": e.get("name") or _mooi(naam), "versie": versie, "wat": e.get("what", ""), "icoon": icoon})

    shader, iris = None, mc / "config/iris.properties"
    if iris.exists() and any(m["id"] == "iris" for m in uit):
        p = dict(r.split("=", 1) for r in iris.read_text().splitlines() if "=" in r)
        if p.get("enableShaders") == "true" and p.get("shaderPack"):
            naam, versie = _naam(p["shaderPack"])
            shader = {"naam": _mooi(naam), "versie": versie, "wat": uitleg.get(naam, {}).get("what", ""), "icoon": ""}

    for oud in (data / "mods").glob("*.webp"):
        if oud.name not in iconen:
            oud.unlink()  # zelf gemaakt icoon van een mod die weg is
    lader = next((c["version"] for c in json.loads((instantie / "mmc-pack.json").read_text())["components"]
                  if c["uid"] == "net.fabricmc.fabric-loader"), "")
    return {"lader": f"Fabric {lader}".strip(), "pack": {"naam": pack["name"], "versie": pack["version"]} if pack else None,
            "mods": uit, "packs": packs, "shader": shader}
