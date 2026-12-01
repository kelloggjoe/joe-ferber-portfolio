# Decor schema (`decor.json`)

Everything you can move, add, remove or restyle in the courtyard lives in
`decor.json`. The pool, deck, hotel and the view beyond the walls are fixed and
are not part of this file.

Edit the JSON, reload the page, and the new layout appears. No build step.

## Coordinates

All measurements are in **meters**. The origin is near the middle of the
courtyard, at deck level.

| Axis | Direction | Courtyard range |
| --- | --- | --- |
| `x` | west (−) to east (+) | −21 (west wing, behind the pavilion) to 21 (east wing) |
| `z` | north (−) to south (+) | −17 (north wing) to 15 (low parapet on the south side, behind the bar and cabanas) |
| `y` | up | 0 is the deck. The deck is a rooftop, 7.5 m above the street |

The layout follows the walkthrough video (`reference/original/IMG_9835.MOV`).
Fixed landmarks to place things around:

- **Pool**: x −2.5 to 11.5, z −4.25 to 4.25 (coping adds 0.45 m all round). Circular steps on the east end.
- **Tall wings**: north facade at z = −17, west facade at x = −21, east facade at x = 21.
- **South side**: a low parapet along z = 15.2. Past it the deck drops to King Street, with Flagler College just across the street behind the bar.

`rotation` is in degrees around the vertical axis. 0 means the item's "front"
faces south (+z); 90 turns it to face east; 180 faces north; −90 faces west.
Each builder below says what its front is.

## File layout

```json
{
  "name": "Everyday",
  "version": 1,
  "categories": [{ "id": "furniture", "label": "Furniture" }, { "id": "pool", "label": "Pool" }],
  "toggles": [{ "group": "poolside", "label": "Loungers and umbrellas", "category": "furniture" }],
  "items": [
    { "type": "lounger", "group": "poolside", "position": [-17.25, -7.0], "rotation": 0, "params": { "towel": true } }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `name` | Label for this layout in the Setup menu. |
| `presets` | Other layout files (same folder) offered in a Setup menu, e.g. `[{ "label": "Evening event", "file": "decor-event.json" }]`. Optional; with none, there is no menu. |
| `categories` | Headings in the settings panel, in order. Each heading gets a "Show all / Hide all" button. |
| `toggles` | On/off switches. Add `"hides": ["group", ...]` to clear other groups while this one is on (their switches lock and come back after), and `"note"` for a line of small text under the label.
| | On/off switches. Each switches every item with that `group`, and sits under its `category`. Add `"default": false` to start hidden. |
| `items` | The decor list. |

### Item fields

| Field | Required | Meaning |
| --- | --- | --- |
| `type` | yes | Which builder to use (see below). |
| `position` | yes | `[x, z]` on the deck, or `[x, y, z]` to raise it. |
| `rotation` | no | Degrees around vertical. Or `[x, y, z]` degrees for a full rotation. |
| `scale` | no | Uniform scale, 1 = real size. |
| `group` | no | Name used by `toggles`. Items without a group go in `"other"`. |
| `params` | no | Builder options (below). Anything left out uses the default. |
| `repeat` | no | `{ "count": 6, "offset": [3.6, 0] }` makes a row: `count` copies, each moved by `offset` `[dx, dz]` from the last. |
| `solid` | no | `false` lets walk mode pass through the item. |

Colors are any CSS hex string, e.g. `"#e2a593"`.

## Builders and their params

### `lounger`: chaise lounge
Head end toward −z (north) at rotation 0, feet toward the front (+z).

| Param | Default | |
| --- | --- | --- |
| `color` | `#ecb6a4` | Sling fabric (salmon pink). |
| `frame` | `#1e3a2d` | Metal frame (dark green). |
| `backAngle` | 38 | Backrest angle in degrees (0 = flat). |
| `towel` | false | Rolled white towel at the head. |
| `length`, `width` | 2.0, 0.72 | Meters. |

### `sideTable`: small round table with a perforated base
`color` `#d29a82` (top), `base` `#d9d6cf`, `height` 0.5.

### `umbrella`: square market umbrella
| Param | Default | |
| --- | --- | --- |
| `size` | 2.7 | Canopy width in meters. |
| `height` | 2.45 | Height of the canopy edge. |
| `rise` | 0.5 | Height of the peak above the edge. |
| `colors` | `["#11513c", "#f4f2ec"]` | Stripe colors, repeating in order. Use three or more for multi-color stripes. |
| `stripes` | 14 | Stripes per side. |
| `pole`, `base` | `#ece8de`, `#f0efea` | Pole and weighted base colors. |
| `light` | true | Small light under the hub that glows at night. |

### `planter`: tapered terracotta pot with a plant
| Param | Default | |
| --- | --- | --- |
| `plant` | `christmasPalm` | `christmasPalm`, `agave`, `ladyPalm`, `cordyline`, `shrub`, or `none`. |
| `diameter`, `height` | 1.0, 0.95 | Pot size in meters. |
| `color` | `#ad7552` | Pot color. |
| `plantHeight` | depends | Height of palms / shrub. |
| `plantSize` | depends | Spread of agave / cordyline. |
| `stems` | 3 | Christmas palm trunks. |
| `leafColor` | `#7b3f37` | Cordyline leaf color. |
| `seed` | 1 | Change to get a differently shaped plant. |

### `cabana`: daybed cabana with peaked canopy and tied curtains
Open front toward +z at rotation 0 (the default layout uses 180 so they face the pool).

| Param | Default | |
| --- | --- | --- |
| `width`, `depth` | 3.4, 2.3 | Platform size. |
| `height` | 2.5 | Post height. |
| `rise` | 1.0 | Canopy peak height. |
| `cushion` | `#e6a48f` | Daybed and back cushions. |
| `canopy` | `#f4f2ec` | Canopy top. |
| `trim` | `#14513d` | Canopy band, valance, finial, curtain bands. |
| `curtain` | `#f6f4ef` | Curtain fabric. |
| `pillow` | `#d9ccb4` | Throw pillows. |

### `bar`: Soltana-style pool bar
Counter faces +z at rotation 0; the back bar and canopy back are toward −z.
The default layout places it at `[-9.0, 12.4]`, rotation 180, against the arcaded building on the south side.

| Param | Default | |
| --- | --- | --- |
| `length` | 7.5 | Counter length. |
| `canopyLength`, `canopyDepth` | 11, 5.6 | Canopy size. |
| `canopyHeight` | 3.5 | |
| `tile` | `#1f8a5e` | Zellige tile color. |
| `trim` | `#1f4a3a` | Scalloped canopy edge. |
| `underside` | `#c4452c` | Flower color in the canopy's printed underside. |
| `led` | `#39ff88` | Under-counter light strip. |
| `stools`, `lanterns` | 6, 3 | Counts. |

### `pavilion`: raised tented event pavilion
Stairs and porch toward +z at rotation 0. Default position `[-14.4, 0]`, rotation 90, in front of the west wing with the porch facing the pool. `stairOffset` −2.5 puts the stairs toward the bar, as in the video.

| Param | Default | |
| --- | --- | --- |
| `width`, `depth` | 13, 7.2 | Platform size. |
| `platformHeight` | 1.4 | |
| `tentHeight`, `roofRise` | 3.3, 1.7 | Post height and roof peak. |
| `stairWidth`, `stairOffset`, `steps` | 3.2, 0, 5 | `stairOffset` slides the stairs along x. |
| `porchDepth` | 4.4 | Floral-lined porch canopy over the stairs. |
| `porch`, `drape` | true, true | Turn off the porch canopy or the draped ceiling. |
| `chandeliers` | 4 | Black iron candle chandeliers. |
| `trim` | `#121212` | Valance edging. |

### `bistroSet`: square wood table with green metal chairs
`chairs` 4, `size` 0.8, `chairColor` `#244634`, `top` `#9b6a42`.

### `eventTable`: round banquet table with linen and gold chairs
`chairs` 8, `radius` 0.8, `linen` `#f5f3ee`, `chair` `#c9a45c`, `flowers` (list of colors).

### `stringLights`: bistro lights between points
Give `position` `[0, 0]` and put real coordinates in `points`.
`points` `[[x, y, z], ...]` (at least two), `sag` 0.6, `spacing` 0.7, `color` `#ffc777`.
Hang them from about y = 6 on the wing walls (x = −20.9, x = 20.5 or z = −16.9).

### `hedge`: low planting box with shrubs
`length` 4, `height` 1.1, `depth` 0.8, `seed`.

### `shrub`: free-standing shrub
`width` 1.4, `height` 1.0, `depth` 1.0, `color` `[r, g, b]` 0–255, `seed`.

### `palm`: Washington fan palm planted in the deck
`height` 16, `seed`.

### Celebration decor (`js/celebration.js`)

The default layout ("J & C celebration") uses these, each in its own group:

| Group | Category | What |
| --- | --- | --- |
| `dinnerTables` | Pavilion dinner | 5 `banquetTable`s x 8 gold Chiavari chairs = 40 seats, on the platform (y = 1.4) |
| `dinnerFlowers` | Pavilion dinner | a `centerpiece` on each table |
| `dinnerSettings` | Pavilion dinner | `placeSettings` for each table |
| `highTops` | Pool | 10 `highTop` cocktail tables around the pool |
| `palms` | Pool | 9 extra potted Christmas palms |
| `floats` | Pool | 5 `poolFloat`s with the J & C monogram |
| `pillows` | Pool | `monogramPillows` on each cabana daybed |
| `clamshell` | Bar | `wineClamshell` on the bar top |
| `barFlowers` | Bar | `flowerArrangement` on the bar top |
| `entranceUrns` | Entrance | two `entranceUrn`s flanking the guest entrance (north wing, x = −18, the corner to the right of the pavilion) |
| `stringLights` | Lighting | 7 strands of `stringLights` across the courtyard, high enough to clear the pavilion roof |
| `candles` | Lighting | `candles`: hurricanes at the pavilion stairs, entrance, pool corners and cabanas; votives on the bar and high-tops |

Items on the pavilion or bar top use a three-number position, `[x, y, z]`: y = 1.4 is the pavilion floor, y = 1.07 the bar top.

#### `banquetTable`
`chairs` 8, `radius` 0.85, `linen` `#f6f4ef`, `chair` `#c9a45c` (gold), `cushion` `#f1ead9`.

#### `centerpiece`: gold compote of blooms ringed by votives
`size` 1, `palette` (list of bloom colors), `candles` 6, `tableHeight` 0.765, `seed`.
Give it the same position as its table.

#### `placeSettings`: charger, plate, napkin, flatware, wine and water glass
`count` 8, `radius` 0.85, `napkin` `#f0d9d2`, `charger` `#c9a45c`. Same position as its table.

#### `highTop`: cocktail table in a fitted cover with a bud vase
`height` 1.1, `radius` 0.32, `linen` `#f6f4ef`, `vase` true, `flower` `#f0c7c4`.

#### `poolFloat`: round monogrammed float that bobs on the water
`radius` 0.62, `initials` `["J", "C"]`, `ink` `#14513d` (letters), `accent` `#e8a48f` (rim). Position inside the pool.

#### `monogramPillows`: pillows for a cabana daybed
Use the same position and rotation as the cabana. `count` 3, `initials` `["J", "C"]`, `ink` `#14513d`, `size` 0.5, `width` and `depth` matching the cabana.

#### `wineClamshell`: pearl clamshell of crushed ice with wine bottles
`size` 0.95 (width in meters), `bottles` 6, `lidAngle` 105.

#### `flowerArrangement`: large arrangement in a gold urn
`size` 1.6, `palette`, `vase` `#c8a052`.

#### `entranceUrn`: stone urn on a plinth with blooms, palm fronds and pampas
`height` 1.25 (urn only), `stone` `#ece6da`, `palette`, `seed`.

#### `candles`
`style` `hurricane` (up to 3 pillar candles of different heights in tall glass) or `votives` (a row of small glass votives), `count`, `spacing` 0.12 (votives), `scale` 1. Flames flicker and glow at night. Use `[x, y, z]` to set them on a table or the bar.

### Wedding weekend (`js/weekend.js`)

Everything for the welcome party (pavilion and pool) and the rehearsal dinner (pavilion) is in the one group `weekend`, under one switch. While it is on, the everyday loungers/umbrellas and bistro tables are cleared to make room.

| Builder | Where in the default layout |
| --- | --- |
| `floralArch` | top of the pavilion stairs (asymmetric, with pampas and palm fronds) |
| `railingGarland` (`points`) | pavilion balustrade and both stair railings |
| `postFloral` | every pavilion post |
| `floralHoop` | hanging over each dinner table |
| `dinnerLayers` | each dinner table: brass tapers, menus, place cards, green goblets, chair-back sprigs with blush ribbon |
| `welcomeSign` | easel by the entrance |
| `floorLanterns` (`sizes`) | lantern path from the entrance to the porch |
| `neonWall` | boxwood wall with a blush neon "J & C", north wing (photo spot) |
| `escortDisplay`, `guestbookTable` | porch under the pavilion |
| `lemonTree` | porch and north wall |
| `loungeVignette` (`seed`, `pillows`) | four kilim-rug lounges along the north and east sides |
| `champagneTower` (`levels`) | east side of the pool |
| `gelatoCart` | east side, near the cabanas |
| `floatingBlooms` (`blooms`, `candles`) | drifting on the pool |
| `musicians` | string trio between the pavilion and the bar |
| `cocktailSign`, `citrusBowl` (`fruit`), `canopyGarland` (`length`) | the bar |
| `monogramProjection` (`size`) | "J & C" light projected on the east wing at night |

To change the initials everywhere, edit `"initials"` on the `poolFloat` and `monogramPillows` items.

## Examples

Turn every umbrella blue and white:

```json
{ "type": "umbrella", "group": "poolside", "position": [-2.9, -6.6], "params": { "colors": ["#1f4e8c", "#f4f2ec"] }, "repeat": { "count": 4, "offset": [3.6, 0] } }
```

Add a fourth cabana to the row (the row starts at x 2 and steps 4 m):

```json
{ "type": "cabana", "group": "cabanas", "position": [2.0, 13.75], "rotation": 180, "repeat": { "count": 4, "offset": [4.0, 0] } }
```

Put string lights across the courtyard:

```json
{ "type": "stringLights", "group": "lights", "position": [0, 0], "params": { "points": [[-20.9, 6.5, -6], [20.5, 5.6, -4.5]] } }
```

and add `{ "group": "lights", "label": "String lights" }` to `toggles` to get a switch for them.

## Adding a new kind of decor

Builders live in `js/decor.js` in the `builders` object. A builder takes
`params` and returns a `THREE.Group` built at the origin, front facing +z.
Set `group.userData.collider = { w, d }` to make walk mode stop at it. Use the
`Parts` helper from `js/common.js` to batch geometry by material.
