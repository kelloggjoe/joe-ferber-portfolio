# joeferber.com

Static site served by GitHub Pages from `main`. There's no build step. Each page is a single HTML file with inline CSS and JS.

- `index.html`: the homepage
- `books/index.html`: Book recommendations
- `trains/`: the Chicago 'L' tracker and its case study (`trains/about/` uses the root `styles.css`)
- `st-augustine/`: Bridge of Lions traffic simulator (`lib/sim.js` is the engine, tested in `_tests/st-augustine.test.mjs`)
- `casa-monica/`: 3D model of the Casa Monica pool courtyard. It is generated: edit it in `kelloggjoe/casa-monica-pool-model` and run `python3 tools/deploy_portfolio.py /path/to/joe-ferber-portfolio` there, which copies the site in with `?v=` hashes on every script.
- `casa-monica-detail/`: the detail version of the same model (`docs/DETAIL.md` in that repo), generated the same way with `--detail`.
- `planet/`: Planet sandbox (`lib/physics.js` is the physics, tested in `_tests/planet.test.mjs`; `lib/view.js` and `lib/shaders.js` draw it; design notes in `_docs/planet-design.md`). Imports carry `?v=`; bump them all together.
- `apartment/`: 3D walkthrough of Joe's Miami apartment. It is generated: edit `_tools/apartment/index.html` and run `python3 _tools/apartment/build.py`. Smoke test `_tools/apartment/check.cjs`; design notes and Joe's layout decisions in `_docs/apartment-design.md`.
- `rally-park/`: Rally Park, an arcade baseball game. Its source is `index.html` in `kelloggjoe/rally-park`, one self-contained file (three.js, fonts and CC0 crowd sounds inlined). Edit it there. The only site change is the `<head>` meta block, so to update the site, copy the file in and put that block back.
- `rooftop-ruckus/`: Rooftop Ruckus, a five-a-side arcade soccer game (`lib/sim.js` is the match engine, tested in `_tests/ruckus.test.mjs`; `lib/view.js` draws it with the three.js copy in `apartment/vendor/`). Imports carry `?v=`; bump them all together.
- `space-cowboy/`: Space Cowboy, a 3D platformer. One generated file: edit it in `kelloggjoe/3dplatformer`, run `npx vite build` there, copy `dist/index.html` in and put the `<head>` meta block back. `social.jpg` is a shot of its title screen. The debug sound menu is hidden here unless the address ends in `#sounds`.
- `loose-ball/`: Loose Ball, a chase game where you're the ball. It is generated: edit it in `loose-ball/` in `kelloggjoe/go-live-readiness`, run `npm test` there, then `python3 _tools/loose-ball.py /path/to/go-live-readiness/loose-ball` here, which copies it in with `?v=` hashes and the `<head>` meta block. `loose-ball/social.jpg` is a shot of its title screen, and the card images are in `assets/loose-ball/`.
- `rooftop-spike/`: Rooftop Spike, two- to six-a-side volleyball with the Rooftop Ruckus characters. It is generated: edit it in `rooftop-spike/` in `kelloggjoe/go-live-readiness`, run `npm test` there, then `python3 _tools/rooftop-spike.py /path/to/go-live-readiness/rooftop-spike` here, which copies it in with `?v=` hashes, the `<head>` meta block and the link back to the homepage. `rooftop-spike/social.jpg` is a shot of its title screen, and the card images are in `assets/rooftop-spike/`.
- `posture-trainer/`: Joe’s Posture Trainer, a posture and workout page. It is generated: edit it in `little-bones/` in `kelloggjoe/go-live-readiness` (its first name was Little Bones), then run `python3 _tools/posture-trainer.py /path/to/go-live-readiness/little-bones` here. `posture-trainer/social.jpg` is a shot of its first screen, and the card images are in `assets/posture-trainer/`. `little-bones/` only redirects the old address. Its reminders are sent by the Cloudflare Worker in `_posture-push/`, which is deployed by hand (see its README).
- `weather/`: Chicago weather as a live painting (`lib/` is the engine, tested in `_tests/weather.test.mjs`; design notes in `_docs/weather-design.md`)

## Merging

Joe has pre-approved merging PRs to this repo. Don't ask before merging. Open a PR, verify it, merge it, then confirm the change on the live site.

1. Work on a branch and open a PR. Never push to `main` directly.
2. Before merging, run `for t in _tests/*.mjs; do node "$t"; done`. Serve the site locally (`python3 -m http.server`) and check desktop and phone widths, the browser console, and every link you touched.
3. Squash-merge, wait for the Pages deploy, and check the live page.
4. Tell Joe what went live.

Still ask before anything outward-facing in a new way: deleting a page, changing the domain or DNS, adding analytics or third-party scripts, or publishing personal information.

## Writing

Write site copy in Joe's voice: plain and first person, with no slogans, forced lists of three, buzzwords, or em dashes. Use only facts from his resume, his projects, or his own reviews. Never invent numbers, claims, or quotes.
