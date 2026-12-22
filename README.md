# Sir Vivor

The scrapbook of a Minecraft hardcore world, by BloatedVirus: https://darkoboesmans.github.io/sir-vivor/

The site grows along with the world. `publish.sh` reads the save (read-only), reads the coordinates from new screenshots and puts the site back online.

- **New place**: take a screenshot with your coordinates visible.
- **Own name or story**: fill in `name` or `note` for that place in `logbook.json`. `"hide": true` removes it.
- **Moved house?** Move `"base": true` to another place in `logbook.json`.
- **Place a photo without coordinates**: add to `photos` in `logbook.json`: `"2026-12-22_21.49.34": { "x": 100, "z": 200 }`.
- **Mods**: the list follows the mods folder. Write what a mod does in `mods.json`; without a line there, the mod's own description is shown.
- **3D view**: zoom in on the map and it tilts into real blocks. Only terrain near the travelled route that is lit by daylight is included. Caves, ores and anything under water stay hidden.
- **Treasure maps** stay on this computer. A destination only appears on the map once you have been there.
- **Online or offline**: `sync/status.py` checks every minute whether the world is open and pushes `status.json` to the `status` branch.
- **Achievements** come straight from the save. Hidden ones stay hidden until earned.
- **Share card** (`share.jpg`), page titles and descriptions are rebuilt with the latest numbers on every publish.
- **Update now**: `./publish.sh`

`sync/controle.py` blocks every publication if the seed, a UUID or a local path ends up in the output.

To run it locally: create `config.local.json` with `prism`, `instantie` and `wereld`, then `python3 sync/sync.py` and `cd site && npm i && npm run dev`.

Fan project. Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
