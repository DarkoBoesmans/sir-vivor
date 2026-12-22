# Plan: Sir Vivor, plakboek van een hardcore wereld
Level: Showcase · Start: geen design

## Next step
Darko: speel, maak een screenshot met de coördinaten in beeld, en kijk na 10 minuten op de site.

## Ontwerp
- **Doel**: een plakboek dat meegroeit met wat Darko ontdekt. Geen spoilers, nooit de seed.
- **Bron**: de save zelf, alleen-lezen. Geen Payload of database (afwijking van de vaste stack).
- **Ontdekt** = een screenshot met coördinaten (pin), of een chunk waar Darko in de buurt was (terrein).
- **Schatkaarten** in de rugzak = "nog te bezoeken".
- **Online**: GitHub Pages, branch `gh-pages`, telkens één commit (geen groeiende geschiedenis).
- **Stijl**: handschrift = wat de avonturier noteert, getypt label = feiten uit het spel. Kraftpapier, ruitjespapier, tape, kaart in inkt en waterverf.
- **Niet**: seed, aantallen of locaties van onontdekte plekken, spelersnaam of UUID.

## Overwogen
1. Enkel lokaal: afgevallen, Darko wil online.
2. Vercel: afgevallen, Darko koos GitHub Pages.
3. Statische site + sync-script op de pc: **gekozen**.

## Phases
- [x] 1. Sync: wereld, foto's, kaart
- [x] 2. Site: kaart, plekken, dagboek, rugzak, enchanten
- [x] 3. Testen (seedlek, calculator, mobiel, toetsenbord)
- [x] 4. Online + automatisch bijwerken
