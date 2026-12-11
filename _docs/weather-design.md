# Chicago weather, painted: design doc

Brief: Chicago's live weather as a realistic Monet-style painting that the radar drives. Joe left the design calls to me.
(`_docs/` starts with an underscore, so GitHub Pages doesn't publish it.)

## Ten cycles

Each cycle starts from the concept left by the one before. P is the picky painter, V is the first-time visitor.

**1. The scene.** Start: an abstract canvas colored by the forecast.
- P: Monet never painted "weather". He painted one motif under changing light, the way he did Rouen and Parliament.
- V: I can't tell this is Chicago.
- Now: one fixed motif, the downtown skyline seen from Lake Michigan. Horizon low, two thirds sky, lake below, as in the Parliament pictures.

**2. How radar becomes paint.** Start: rain intensity turns the whole picture gray.
- P: That's a dimmer switch.
- V: A radar is a map. Where's the map?
- Now: the view faces west, where Chicago's weather comes from, and the sky *is* the radar. Left to right is compass bearing (southwest to northwest). Bottom to top is distance (90 miles out at the horizon, overhead at the top). A storm starts as a dark patch behind the buildings and climbs the canvas as it gets closer.

**3. What a storm looks like.** Start: radar cells drawn as dark blobs in the sky.
- P: Real storms have a dark underside and shafts of rain hanging to the horizon. Blobs read as bruises.
- V: Is that rain or a cloud?
- Now: two parts. The cloud base sits at the cell's distance. A rain curtain hangs from it to the horizon, leaning with the wind. Rain within a few miles veils the buildings and puts slanted strokes over everything.

**4. The brush engine.** Start: a photo-like render with an oil filter on top.
- P: A filter softens edges everywhere and has no strokes. Paint is laid on, stroke over stroke.
- V: Looks like a phone app.
- Now: no picture underneath. A scene function answers "what color is this spot?" and only strokes are ever drawn. Each stroke is a curved ribbon with bristle streaks, two half-mixed colors, some wet paint picked up from below, and a dry ragged tail. Strokes also write paint height, so a raking light shows ridges, with canvas weave where paint is thin.

**5. Color.** Start: each stroke takes the scene color.
- P: Flat. There's no black in Monet, and grays are made from color. The eye does the mixing.
- V: A bit dull.
- Now: every dab shifts in hue around its target while holding its value, in OKLab. Grays break into violet, ochre, rose and green. Shadows go blue-violet. Buildings dissolve toward the haze color at their feet.

**6. Light and weather palettes.** Start: day and night.
- P: The hour is the subject. The sun sets behind this skyline and rises behind the viewer, so evening is silhouette and morning is lit stone.
- V: I opened it at 8 am and 5 pm and want two different paintings.
- Now: palettes keyed to the real sun height and bearing, then bent by cloud cover, fog, storm and snow. Sun disc where it really is, window lights after dark, ice on the lake in hard cold, sailboats in warm months.

**7. Motion.** Start: a finished still, redrawn every five minutes.
- P: Moving brushwork looks like a screensaver.
- V: Is it live or a picture?
- Now: the painting is made in front of you in a few seconds, from big block-in strokes to small dabs. After that the painter keeps going, a few dabs at a time, mostly on the water. New radar means new dabs over the old paint. Between radar frames, storms are moved at the speed measured from the last half hour. Reduced motion skips straight to the finished picture.

**8. A clear day.** Start: an empty radar gives a blue sky and nothing else. Most days are like this.
- P: Fine, fair skies are worth painting. Use the real cloud cover.
- V: You said radar. It's not doing anything.
- Now: the caption says what the radar sees, including the nearest rain and how far. A row of buttons shows other weather (thunderstorm, snow, fog, sunset, night), clearly marked as samples. A "Show the radar" overlay draws the compass and distances over the sky.

**9. Phone and speed.** Start: the desktop picture, shrunk.
- P: A 375-pixel-wide panorama is a postage stamp.
- V: And my phone is warm.
- Now: phones get a portrait canvas with a tighter crop of the same skyline and proportionally bigger strokes. Paint stays in a GPU texture, so each frame only adds new strokes and relights. Resolution is capped, frame rate drops when only dabbing, and it stops when hidden or scrolled away.

**10. When things fail, and what to cut.** Start: a spinner until the data lands.
- P: A painter doesn't wait.
- V: If it breaks I'd rather see a painting than an error.
- Now: painting starts once data arrives or after 2.5 seconds, whichever is first. Radar down: rain is estimated from current conditions and the caption says so. Both down: the painting uses the time of day and the caption says so. Cut from the MVP: lightning, sound, saving an image, seasons archive, places other than Chicago.

## MVP

- `weather/lib/radar.js`: radar tiles, color to dBZ, bearing/distance grid, storm motion, nearest rain
- `weather/lib/scene.js`: sun, palettes, skyline, and "what color is this spot?"
- `weather/lib/painter.js`: which strokes to lay, in what order
- `weather/lib/canvas.js`: WebGL2 paint, height, and light
- `weather/app.js`: data feeds, captions, controls
- `_tests/weather.test.mjs`

## Data

| Feed | Use | Terms |
|---|---|---|
| Iowa State IEM NEXRAD N0Q tiles | radar, every 5 minutes, plus the past hour | public, no key, CORS `*`, credited on the page |
| Open-Meteo | temperature, wind, cloud, visibility | free for non-commercial use, CC BY 4.0, credited on the page |

RainViewer works too, but its terms limit it to personal and educational use and its tiles are pre-styled. IEM's pixels decode to exact dBZ, so it won.

## What building it changed

- Radar clutter: the mosaic shows Illinois wind farms as fixed 40 dBZ pixels, so echoes outside a solid patch are dropped before painting or captioning.
- Stroke size, color jitter and relief were all cut back from the first render, which looked closer to Van Gogh than Monet.
- The sun disc only shows below 13 degrees. Higher up it's just a glow.

## Version 2 (Joe's notes)

- The painting fills the screen. Title, captions and explanations are gone.
- Weather buttons are a small label at the bottom right. The radar overlay and time slider are gone. Radar still drives the sky.
- Changing weather repaints in one calm sweep across the canvas over about six seconds, broad strokes leading and fine ones following. New strokes ease in instead of popping.
- A frosted-glass widget at the top right shows Chicago's live weather, simple or detailed. It stays live even when a sample is being painted.
