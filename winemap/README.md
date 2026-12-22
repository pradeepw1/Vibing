# World wine map

91 wines from 32 countries on a world map you can zoom, sorted by how they taste: dry to
sweet, bitter, tart, tannic, bold, light and fruity.

## Open it

Download this folder and double-click `index.html`. There is nothing to install. It also
works without internet; you just get your computer's own fonts.

## What's on the page

- **Map.** A dot for each wine, colored by the taste you pick, or whole countries colored
  instead. Wines that sit close together share a numbered circle until you zoom in.
- **Taste buttons and filters.** Taste, wine type, country and search. The map and the
  charts follow them.
- **From dry to sweet.** The wines lined up by the sugar left in them.
- **Taste map.** Pick two tastes and see where each wine lands.
- **Find your wine.** Set the tastes you like and get the five closest wines.
- **Compare wines.** Up to three side by side.
- **Country by country, wine types and flavor wheel.**
- **A table** of every wine that you can sort.
- **Taste words** explained simply, including what "Brut" and "Extra Dry" mean.

## About the numbers

- Sugar and alcohol are the usual range for each style, not one bottle. Real wines differ
  by producer and year.
- The taste scores (0 to 10) are estimates of how each style usually tastes. Nobody
  measured them.
- The sweetness score is worked out from the sugar.
- Only a few of the sweet wines had their sugar checked against outside sources. The rest
  comes from general wine knowledge. Commandaria's range in particular is a guess: no
  published figure turned up.

## Add or fix a wine

Each wine is one line in `wines.js`. Copy a line, change it, and give it a new `id`.

- Spell the country as the map does, in English. England is already handled.
- A new flavor word also goes into `FLAVORS` in `app.js`, or the flavor wheel won't show it.

## Files

| File | What it is |
|---|---|
| `index.html` | The page and how it looks |
| `app.js` | The map and the charts |
| `wines.js` | The wines |
| `map-data.js` | Country outlines, built by the script below. Don't edit it by hand |
| `build_map.py` | Rebuilds `map-data.js`. Instructions are at the top of the file |

Country outlines come from [Natural Earth](https://www.naturalearthdata.com/) through the
`world-atlas` package. They are public domain.
