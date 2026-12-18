# Apartment walkthrough: design note and handoff

An explorable three.js model of Joe's Miami apartment, rebuilt from a phone walkthrough video, a few photos and the building's published floor plan (mirrored, since his unit is flipped). Live at `/apartment/`, with a full-width card on the homepage.
(`_docs/` starts with an underscore, so GitHub Pages doesn't publish it.)

## Where things live
- `_tools/apartment/index.html` is the source. Edit this, not `apartment/index.html`. It runs standalone (three.js from jsdelivr), so it can be opened directly or served from that folder with `apartment/assets` copied beside it.
- `python3 _tools/apartment/build.py` writes `apartment/index.html`: the site `<head>`, the vendored three.js import map, and `?v=` on images. Running it on an unchanged source gives no diff.
- `apartment/assets/` holds the textures and art. People in photos are blurred facsimiles on purpose. Don't add real photos of people.
- `apartment/vendor/three/` is three.js r170 plus the addons the page imports. To add an addon, copy it from `three@0.170.0/examples/jsm/` into the same path.
- The homepage card is drawn, not a screenshot: an isometric SVG of the plan in the site's lavender style, built by the `svg.iso.apt` script in the root `index.html`, with the tour route and floating mode and tour panels. Its walls and furniture are hand-placed from the model's coordinates, so move them there too if the layout changes.
- `node _tools/apartment/check.cjs [base]` is the smoke test (desktop and phone, Tour, Next stop). Serve the repo root on 8790 first, or pass `https://joeferber.com`.

## How the model is built
- Units are metres. X is east, Z is south, Y is up. Ceiling `H` = 2.75, wall thickness `T` = 0.12, east wall at `WD` = 10.2.
- Helpers: `box(parent,w,h,d,mat,x,y,z,layer)` (y is the bottom), `cyl` (y is the centre), `grp(x,z,rot,y,parent)`, `solid(x1,z1,x2,z2)` adds a walk collider and `solidLocal` does the same in a group's space. `wallX`, `wallZ` and `glassRun` take door or opening spans.
- Static geometry is merged by material and layer, and the shadow map renders once. Frames draw only when `dirty` is set.
- Layers: 0 main, 1 ceiling, 2 wall caps, 3 exterior, 4 the 3D city outside, 5 unused (the old photo view).
- Leaves are heart-shaped geometry with alpha test, and alpha-tested meshes are left out of the AO pass, which otherwise drew light squares around them.

## Views and tour
- Dollhouse is the default. `#walk`, `#floor-plan` and `#tour` open the other modes.
- The tour is a list of stops `S(...)` and waypoints `V(...)` joined by a centripetal Catmull-Rom curve, 10 stops from the entry to the balcony. Next stop hurries forward along the path, and pressing it again skips ahead. It never moves backwards.
- When changing furniture, check that the tour path still clears every collider: on localhost, `__dbg.tourCheck()` lists samples within 0.12 m of one. `__dbg` also has `look`, `setMode`, `jump(i)`, `startTour` and `step(n,dt)` for scripted screenshots.

## Styling
Matches the site: Inter and Source Code Pro, ink `#0a2540`, accent `#635bff`, pill buttons, a "Joe Ferber" pill linking home. On phones the Quality button is hidden and the dollhouse camera pulls back to fit the unit.

## Decisions Joe made
- Dining table runs with its short side to the wall with the corner column, long side along the west glass.
- The botanical print hangs on the corner column where the entry wall meets the glass, not on a free-standing pillar.
- The island runs into the wall with no gap.
- The outside view is a 3D city, not a photo. Entry wall photos are rough facsimiles.
- Primary bath: the tub runs to the north wall and the shower takes the rest.
- Bath 2: toilet ahead as you walk in, vanity and mirror on the left, shower opposite.
- Kitchen: the white console is centered between a floor-to-ceiling pilaster and the wall end. There's no step stool.
- Den: a pothos in a pot at the top left of the hutch, books in the open bookcase.

## Where it stopped (December 2026)
Everything Joe asked for is live (PRs #94 to #96, the last one being the drawn homepage card). Nothing is half done. Ideas if he asks for more:
- Room labels crowd each other in the phone dollhouse view.
