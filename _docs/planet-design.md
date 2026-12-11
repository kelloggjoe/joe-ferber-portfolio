# Planet builder: design note

Brief: a physics-based planet you can shape, with the look of high-end simulation software, that is fun in the first few seconds and can answer a question. Joe said "go", so these calls are mine.
(`_docs/` starts with an underscore, so GitHub Pages doesn't publish it.)

## The idea
You draw land on a globe. Nothing about the climate is painted on: temperature, wind, rain, rivers, ice and plants are solved from the land you drew and six planet settings. The first move is dragging to raise land. Asteroids and volcanoes are the toys. Baselines, data layers and a probe make it useful.

## Model (planet/lib/sim.js)
| Part | Method |
|---|---|
| Grid | Icosphere, so no pole problem. Air on 10,242 cells, ground on 40,962 (about 120 km apart) |
| Temperature | Energy balance model (Budyko, Sellers, North): daily sunlight by latitude and tilt, albedo of ocean, land, snow and ice, outgoing heat A + BT less CO2 forcing, heat spread by diffusion. Ocean stores more heat than land |
| Wind | Pressure bands whose width depends on day length, plus lows over warm ground, balanced against Coriolis force and drag |
| Rain | Conserved column moisture carried by the wind. Warm air holds more (Clausius-Clapeyron); air over high ground holds less, so it rains out. Rain shadows, deserts and the equatorial rain belt are results, not rules |
| Water | Fixed total. Sea level is solved from the volume, and ice on land lowers it |
| Rivers | Priority-flood drainage, runoff from rain and evaporation, lakes where basins get enough water |
| Erosion | Stream power law, solved implicitly. Sediment is conserved and settles on the sea floor |
| Ice | Snowfall against summer melt; spreads once its surface is too steep for ice to hold |
| Plants | Miami model (annual temperature and rain) |
| Impacts | Crater scaling from Collins and others (2005), conserved ejecta, dust that dims the sun |

Geology is far slower than seasons, so each climate year stands for a chosen number of geologic years. Climate modelers call this asynchronous coupling.

Left out, and said on the page: ocean currents, cloud feedback, plate tectonics, storms, a true 3D atmosphere.

## Interface
- Viewport first. Graphite, neutral, flat panels; one amber accent for what is active. Dark because the globe and color scales need a quiet surround.
- Tools on the left, settings and readouts on the right, transport along the bottom. On phones: tools under the globe and one sheet at a time.
- Drag on the planet uses the tool; drag the background, right-drag or use two fingers to turn it.
- The globe leans by its tilt, so that slider shows what it means.
- Every number has a unit. Energy imbalance says whether the climate has settled.
- "What if" experiments set a baseline first, so every readout and plot shows before and after.
- A link stores seed, settings and edits, then replays them.
