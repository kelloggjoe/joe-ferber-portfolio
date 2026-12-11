# Planet sandbox: design note

The first version was a climate simulator you sculpted. Joe said it wasn't smooth, didn't look good, and that he'd rather launch asteroids with physics and particles. This replaced it. The old one is in git history before this change.
(`_docs/` starts with an underscore, so GitHub Pages doesn't publish it.)

## Physics (`planet/lib/physics.js`, tested)
- Units: planet radius, mass and gravity are 1. A speed of 1 is 7.9 km/s.
- Rocks and moons: leapfrog integration under the planet and up to six moons. `predict` draws the aim line and `aim` solves a throw that hits a tapped spot.
- Craters: Collins, Melosh and Marcus (2005). Energy is half mass times speed squared.
- A moon breaks when hits add up to its binding energy, or when it drifts slowly inside 1.6 planet radii.
- The planet breaks at 2.24e32 J in total. It becomes a few hundred chunks (`Rubble`), each pulling on every other, with inelastic contact. Chunks that reach the middle become the new planet.

## Drawing (`view.js`, `shaders.js`)
- Particles: transform feedback, up to 90,000 (30,000 on phones).
- Terrain is baked to a cube map once per world. Impacts are stamped into a second cube map (height, heat, soot, cleared clouds), which fades to cool.
- HDR scene, 4x MSAA, bloom, ACES.
- Smoothness: pixel count is capped and `tune` in app.js drops resolution when frames run long. Big soft particles are the expensive thing, so smoke size and count are capped.
- On localhost, `__planet.run(seconds)` steps by hand and `__planet.bench(n)` times real GPU frames.
