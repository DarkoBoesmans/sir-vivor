#!/usr/bin/env python3
"""Houdt publicatie tegen als de seed, speler-UUID, spelersnaam of een lokaal pad in de output staat.
Toont nooit de gevonden waarde zelf."""
import json
import pathlib
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from nbt import lees_bestand  # noqa: E402

W = pathlib.Path(__file__).resolve().parent.parent


def seeds(d):
    for k, v in d.items():
        if isinstance(v, dict):
            yield from seeds(v)
        elif "seed" in k.lower() and isinstance(v, int):
            yield v


def main():
    cfg = json.loads((W / "config.local.json").read_text())
    mc = pathlib.Path(cfg["instantie"]) / "minecraft"
    save = mc / "saves" / cfg["wereld"]
    geheim = {}
    for bestand, naam in ((save / "data/minecraft/world_gen_settings.dat", "seed"),
                          (next((save / "players/data").glob("*.dat")), "xp-seed")):
        for s in seeds(lees_bestand(bestand)):
            for vorm in {str(s), str(abs(s)), str(s % 2**64)}:
                if len(vorm) >= 5:
                    geheim[vorm.encode()] = naam
    if "seed" not in geheim.values():
        sys.exit("GESTOPT: seed niet gevonden in de wereld, dus de controle kan niets bewijzen")
    for u in json.loads((mc / "usercache.json").read_text()):
        geheim[u["uuid"].encode()] = "speler-UUID"
        geheim[f'"{u["name"]}"'.encode()] = "spelersnaam"
    geheim[str(pathlib.Path.home()).encode()] = "lokaal pad"

    git = subprocess.run(["git", "-C", str(W), "ls-files", "-co", "--exclude-standard"], capture_output=True, text=True, check=True)
    paden = [W / p for p in git.stdout.splitlines()] + [p for p in (W / "site/dist").rglob("*") if p.is_file()]
    lekken = {(str(p.relative_to(W)), n) for p in paden if p.is_file() for g, n in geheim.items() if g in p.read_bytes()}
    for pad, naam in sorted(lekken):
        print(f"LEK: {naam} in {pad}")
    if lekken:
        sys.exit(1)
    print(f"veilig: {len(paden)} bestanden nagekeken op {len(set(geheim.values()))} soorten geheimen")


if __name__ == "__main__":
    main()
