# Sir Vivor

Plakboek van een Minecraft-hardcorewereld: https://darkoboesmans.github.io/sir-vivor/

De site groeit mee: `publiceer.sh` leest de save (alleen-lezen), leest de coördinaten uit nieuwe screenshots en zet de site opnieuw online.

- **Nieuwe plek**: maak een screenshot met de coördinaten in beeld.
- **Eigen naam of verhaal**: vul `naam` of `notitie` in bij de plek in `logboek.json`. `"verberg": true` haalt ze weg.
- **Foto zonder coördinaten plaatsen**: zet bij `fotos` in `logboek.json`: `"2026-12-22_21.49.34": { "x": 100, "z": 200 }`.
- **Nu bijwerken**: `./publiceer.sh`

`sync/controle.py` houdt elke publicatie tegen als de seed, een UUID, de spelersnaam of een lokaal pad in de output staat.

Lokaal: maak `config.local.json` met `prism`, `instantie` en `wereld`; daarna `python3 sync/sync.py` en `cd site && npm i && npm run dev`.

Fanproject. Geen officieel Minecraft-product, niet goedgekeurd door of verbonden met Mojang of Microsoft.
