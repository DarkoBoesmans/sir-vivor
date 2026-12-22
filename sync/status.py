#!/usr/bin/env python3
"""Zet online of de wereld nu open staat. Draait elke minuut, maar stuurt enkel iets bij een wijziging
en elke 10 minuten een teken van leven. Zonder dat teken toont de site vanzelf 'offline'."""
import fcntl
import json
import pathlib
import struct
import subprocess
import tempfile
from datetime import datetime

W = pathlib.Path(__file__).resolve().parent.parent
BEWAARD = W / ".cache/status.json"
SLAG = 600


def bezet(pad):
    """Vraagt aan het systeem of het spel dit bestand vergrendelt; neemt zelf nooit een slot."""
    if not pad.exists():
        return False
    vraag = struct.pack("hhqqi4x", fcntl.F_WRLCK, 0, 0, 0, 0)
    with open(pad, "rb") as f:
        return struct.unpack("hhqqi4x", fcntl.fcntl(f, fcntl.F_GETLK, vraag))[0] != fcntl.F_UNLCK


def volgende(oud, online, nu, sinds):
    """De nieuwe status, of None als er niets te melden is."""
    if oud and oud["online"] == online and (not online or (nu - datetime.fromisoformat(oud["seen"])).total_seconds() < SLAG):
        return None
    if oud and oud["online"] == online:
        sinds = datetime.fromisoformat(oud["since"])
    return {"online": online, "since": sinds.isoformat(timespec="seconds"), "seen": nu.isoformat(timespec="seconds")}


def stuur(status):
    git = lambda *a, map_=W: subprocess.run(["git", "-C", str(map_), *a], check=True, capture_output=True, text=True, timeout=45).stdout.strip()  # noqa: E731
    with tempfile.TemporaryDirectory() as t:
        (pathlib.Path(t) / "status.json").write_text(json.dumps(status) + "\n")
        git("init", "-q", "-b", "status", map_=t)
        git("add", "status.json", map_=t)
        git("-c", f"user.name={git('config', 'user.name')}", "-c", f"user.email={git('config', 'user.email')}", "commit", "-qm", "Status", map_=t)
        git("-c", "credential.helper=!gh auth git-credential", "push", "-qf", git("remote", "get-url", "origin"), "status", map_=t)


def main():
    cfg = json.loads((W / "config.local.json").read_text())
    slot = pathlib.Path(cfg["instantie"]) / "minecraft/saves" / cfg["wereld"] / "session.lock"
    oud = json.loads(BEWAARD.read_text()) if BEWAARD.exists() else None
    online, nu = bezet(slot), datetime.now().astimezone()
    sinds = datetime.fromtimestamp(slot.stat().st_mtime).astimezone() if online else nu
    if not (status := volgende(oud, online, nu, sinds)):
        return
    stuur(status)
    BEWAARD.write_text(json.dumps(status))
    print("online" if online else "offline")
    if oud and oud["online"] and not online:  # net gestopt: meteen de laatste save tonen
        subprocess.run(["systemctl", "--user", "start", "--no-block", "sir-vivor.service"], check=False)


if __name__ == "__main__":
    main()
