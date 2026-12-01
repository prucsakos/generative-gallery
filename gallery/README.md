# Generative Gallery

A static gallery of generative art. Each piece is a canvas animation written in plain HTML, CSS and JavaScript. There are no dependencies and no build step.

## Run it

Open `index.html` in a browser. Nothing needs to be installed or served.

## Layout

```
index.html                          Gallery page: one card per piece
styles.css                          Shared stylesheet (dark theme, cards, piece pages)
shared.js                           Shared helpers, exposed as the global `Gallery`
pieces/
  <name>.html                       Page for one piece
  <name>.js                         Code for that piece
```

## Keys and seeds on each piece

Every piece page shows its seed in the bottom-right corner. Three keys work on every piece:

- **N** draws a new random seed (1 to 99,999) and reloads the piece with it, so the URL becomes `?seed=<number>`.
- **S** saves the canvas as a PNG named `<piece>-seed-<number>.png`. The fixed grain layer and the header are not in the image, because they are page layers, not canvas drawing.
- **P** or **Space** pauses and resumes the animation. While it is paused the corner label ends with `· paused`. The piece's clock does not run while paused, so it resumes exactly where it stopped.

The animation also pauses by itself while the browser tab is hidden, and resumes when the tab returns. It does the same for a canvas scrolled out of view. This is handled once, in `Gallery.animate`, so every piece gets it without any code of its own.

Preview frames on the gallery page and in exhibition mode show neither the label nor the keys. They still pause while their tab is hidden.

## Fading in and starting again

Every piece fades in when it starts, over about two and a half seconds. This is the canvas's opacity, handled once in `Gallery.animate`, so a piece draws nothing for it.

A piece that has a natural end asks the loop to fade it out and start it again, with one of two options on `Gallery.animate`:

- `cycle: <seconds>` restarts the piece after that many seconds. Growing outlines, reaction-diffusion fields and the other pieces that settle into a fixed pattern use it, so none of them ends on a frozen frame.
- `done: function () { return <true when finished>; }` restarts the piece when it reports that it is finished, for example when a crystal has reached the window's edge or a pile of sand has reached the top.

When either fires, the piece fades out over the same two and a half seconds (it keeps drawing while it fades), `setup` runs again from the piece's seed, the piece's `time` starts again from zero, and it fades back in. A piece that sets neither option restarts after 300 seconds by default; `cycle: 0` opts out. Add `?run=<seconds>` to any piece's URL to change the restart time, for example `?run=10` to see the fade and restart quickly.

## Sharp on dense screens

`Gallery.animate` sizes each canvas to the screen's pixel density, up to twice, and scales the drawing context to match. A piece still draws in CSS pixels, so line widths and particle sizes look the same on any screen; the lines are only drawn with more device pixels, so they stay sharp. Pieces that simulate on a coarse grid and stretch it over the window (the reaction-diffusion, slime and fire pieces, for example) keep their soft look on purpose.

If a screen cannot keep up at that density, the loop watches the frame time. When 90 frames average slower than about 41 frames a second, it lowers the density by half a step, down to one, and the piece starts again with a fade-in. A fast screen stays at full sharpness, and a slow one stays smooth.

## Exhibition mode

Open `index.html?exhibition` (or use the "Exhibition mode" link under the gallery title). Each piece fills the window for one minute, then cross-fades into the next. "Exit" returns to the gallery. The piece list is the set of cards on `index.html`, so adding a card adds the piece to the exhibition.

## Shared helpers (`shared.js`)

Every helper is a property of the global `Gallery`.

- `Gallery.seedFromUrl(fallback)` returns the number in `?seed=<number>`, or `fallback` when it is missing.
- `Gallery.createRandom(seed)` returns a seeded generator with `next()`, `range(min, max)` and `pick(items)`. The same seed always gives the same output.
- `Gallery.createNoise(rng)` returns a 2D value-noise function `noise(x, y)` in [0, 1). Its lattice is filled from `rng`.
- `Gallery.createLayeredNoise(rng, octaves)` returns a noise function that sums several octaves, with each octave at twice the frequency and half the amplitude.
- `Gallery.createTrailField(options)` returns `{ setup, draw }` for a field of particles that each follow an angle and leave a fading stroke. See below.
- `Gallery.fillBackground(ctx, size, color)` paints the whole canvas one colour.
- `Gallery.paletteAt(palette, fraction)` returns the colour at a fraction (0 to 1) along a palette, as an `rgb()` string, blending between neighbouring colours. The `sunset` palette runs from violet to orange.
- `Gallery.paletteRgb(palette, fraction)` returns the same colour as `paletteAt` as `[r, g, b]` numbers, for pieces that mix colours or write pixels.
- `Gallery.paletteTable(palette, count)` returns `count` colours spread evenly along a palette, as `[r, g, b]` arrays. A piece builds this lookup table once (for example 256 entries) and reads it by index, instead of blending a colour for every cell.
- `Gallery.gridForBudget(budget, size, least)` returns `{ width, height }`: a grid of about `budget` cells in the window's shape, no side smaller than `least`. `Gallery.gridForBudgetBySides(budget, size, least)` does the same but works each side out from the shape on its own (the reaction-diffusion pieces use it). Both keep a piece's cost the same on any window.
- `Gallery.trackWindowPointer(onMove, onRest)` follows a mouse or finger anywhere in the window. `onMove(event)` runs while it is down or moving, and `onRest()` when it lifts, is cancelled or leaves the page.
- `Gallery.trackCanvasPointer(canvas, clearOnLift)` follows a mouse or finger over a canvas and returns an object whose `position` is `{ x, y }` in pixels from the canvas's top left corner while the pointer is there, and `null` when it is away. With `clearOnLift` set, a finger's position is also cleared when it lifts.
- `Gallery.TAU` is two pi.
- `Gallery.fillRadialGlow(ctx, size, inner, outer)` paints a soft radial glow, `inner` at the centre fading to `outer`.
- `Gallery.fillLinearSky(ctx, size, top, bottom)` paints a vertical gradient from `top` to `bottom`.
- `Gallery.hypotrochoidPoint(outer, rolling, pen, t)` returns `{x, y}` on a spirograph curve: a pen `pen` from the centre of a circle of radius `rolling` rolling inside a circle of radius `outer`, at angle `t`.
- `Gallery.strokeHypotrochoid(ctx, curve, scale, samples, turns)` strokes a whole spirograph as one polyline. `curve` holds `outer`, `rolling` and `pen`.
- `Gallery.createRingCentres(rng, count, periodMin, periodMax)` returns `count` ring sources, each with a random position (as fractions of the window), period and phase.
- `Gallery.ringsAt(centres, time, size, ringSpeed)` returns each source's ring at `time`: position, radius and strength.
- `Gallery.ringWave(tile, rings, ringWidth)` returns how far the rings turn a tile, from 0 to 1.
- `Gallery.buildLSystemLevels({ axiom, rule, iterations, angle, shrink, startAngle })` rewrites `axiom` by `rule` and reads the result with a turtle (F forward, + and - turn, [ ] branch). Returns segments grouped by bracket depth, in unit lengths.
- `Gallery.drawLSystemGrowth(ctx, scaledLevels, reach, { widthAt, alphaAt })` draws an L-system as it grows. `reach` runs from 0 to the number of levels. Segments appear whole, one after another. Returns the growing tip, or null.
- `Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, level)` strokes one contour of a scalar field by marching squares. `corners` holds the field at each grid point, row by row, with `cols + 1` points per row; `cell` is the cell size in pixels.
- `Gallery.growBranchTree(rng, options)` grows a recursive branching tree and returns its nodes, parents first. `options` sets the depth, trunk size, width and length ratios, the spread of branches, and the chance of three-way forks. Each node has `parent`, `depth`, `angle` (relative to its parent), `length`, `width`, `phase` and `tip`.
- `Gallery.createBoids(rng, size, { count, minSpeed, maxSpeed, colourOf })` places birds at random, with headings and speeds. `colourOf(rng)` gives each bird's colour.
- `Gallery.stepBoids(birds, size, dt, rules)` moves birds by the flocking rules. `rules` holds `neighbourRange`, `separationRange`, `align`, `cohere`, `separate`, `minSpeed` and `maxSpeed`.
- `Gallery.wrap(value, limit)` wraps a number into `[0, limit)`, so a grid or window can be read past its edges. Every piece and `shared.js` itself use this one function. `Gallery.mix(a, b, t)` blends two `[r, g, b]` colours, with `t` from 0 to 1.
- `Gallery.createPixelBuffer(width, height)` returns `{ canvas, ctx, image }` for drawing one sample per pixel: write colours into `image.data`, call `ctx.putImageData(image, 0, 0)`, then stretch the canvas over the window. Used by the grid pieces (fire, ink, lichen, sand and others) instead of each building its own offscreen canvas.
- `Gallery.drawStretched(ctx, canvas, size, smooth)` stretches an offscreen canvas over the whole window. `smooth` is `true` for smoothed scaling and `false` for pixelated scaling (the borders piece uses `false`).
- `Gallery.drawChevron(ctx, x, y, heading, size)` draws a small bird as two wings meeting at `(x, y)`, pointing along `heading` (radians), each wing `size` pixels long. Pieces that draw birds use it instead of their own copy.
- `Gallery.createGrowingLoop(options)` returns a closed line that grows by differential growth. `reset(size, count)` starts a small loop at the centre, `step()` advances it, and `points` holds its `{x, y}` points. Options are `startRadius`, `edgeRest`, `edgeSplit`, `repelRange`, `repelPush`, `spring`, `growth`, `damping` and `maxPoints`, the lengths as fractions of the shorter side.
- `Gallery.createTruchetRipples(options)` returns `{ setup, draw }` for Truchet tiles that turn in ripples, like drops of ink in water: a drop lands now and then, its ring turns each tile it crosses a quarter and keeps the turn, and the tile lights to a hot colour at the crest and cools back to its resting colour. Options set the tile size, the drop and ring timing, and the resting, warm and hot colours. The two ink-drop truchet pieces use it with different palettes.
- `Gallery.createRainSlime(options)` returns `{ setup, draw }` for a slime mold simulation that follows rain on a lake: agents follow and reinforce fading trails, and each raindrop's widening ring gives off a scent that draws them outward. Options set the agent count, sensing, trail strength and decay, the rain and ring timing, and the palette. The two rain-slime pieces use it with different colours. It can also take fixed scent `hubs` (places that wake at set times and give off scent, with a wide smooth field that draws agents, and absorbing the agents that reach them) instead of rain. No piece uses that yet: a network between hubs did not come out well enough to keep.
- `Gallery.createGrayScott({ feed, kill, seedRadiusMin, seedRadiusMax })` returns a Gray-Scott reaction-diffusion grid. Call `reset(width, height, rng, seedCount)` to set it up, `step()` to advance it, and read `u`, `v` and `size()`.
- `Gallery.createAttractorDensity(options)` returns `{ setup, draw }` for a strange attractor drawn point by point as a glowing density: tens of thousands of points are laid down each frame into a grid of visit counts that fade and are shaded through a palette by their logarithm. Options set the grid size, points per frame, fade, the figure's reach, the palette, the start, and `constants(time)`, which gives the formulas' slowly drifting constants. The rose window and night city attractor pieces use it.
- `Gallery.hilbertCells(order)` returns `{ n, count, xs, ys }`: the cells of a Hilbert curve in the order it visits them, on a grid `n` cells (`2^order`) on a side. The curve is one unbroken line that visits every cell exactly once, each step to a neighbouring cell. The two Hilbert-curve pieces use it.
- `Gallery.createSandGrid(rng, fallChance)` returns a grid of falling sand with `kind` and `tone` arrays, `reset(cols, rows)` and `step()`. Each cell is empty (0), stone (1) or a grain (2 and up, by colour). `step()` makes every grain with room fall, or slide down a slope, with the given chance. The caller lays the stone, feeds grains in at the top and paints the grid; the two sand-drawing pieces use it.
- `Gallery.createSandpile(columns, restSlope)` returns a sandpile: `add(column)` drops a grain and lets the pile settle, `heights` holds the grains per column, `tallest()` and `clear()` do what they say.
- `Gallery.packCircles(rng, size, { attempts, minRadius, maxRadius, gap, extra })` packs non-overlapping circles at random. Radii are fractions of the shorter side. `extra(rng)`, optional, adds fields to each circle.
- `Gallery.createGrainPattern(ctx, seed, size)` returns a repeating pattern of random specks, for `ctx.fillStyle`. Painting it every frame makes it build up over a veil, so for a fixed grain use the `grain-overlay` layer described below.
- `Gallery.createTruchetTiles(seed, size, tileFraction)` returns `{ tiles, tileSize }`: a grid of Truchet tiles covering the window, each with a random starting turn.
- `Gallery.strokeTruchetArcs(ctx, half)` strokes the two quarter-circle arcs of a Truchet tile centred on the current origin. `half` is half the tile's side.
- `Gallery.palettes` holds named colour arrays: `dusk`, `ember`, `moss`, `ink`, `neon`, `pastel`, `dune` and `indigo`.
- `Gallery.animate({ canvas, setup, draw })` runs an animation loop. `setup(ctx, size)` runs once and again after each resize. `draw(ctx, size, dt, time)` runs every frame, where `dt` is seconds since the last frame and `time` is seconds since the page loaded. It returns a `stop()` function.

### `createTrailField` options

| Option | Meaning |
| --- | --- |
| `rng` | Generator from `createRandom`, used to place and colour particles |
| `background` | Colour painted at setup |
| `veil` | CSS colour painted each frame. A lower alpha gives longer trails. |
| `palette` | Array of colours. Each particle takes one. |
| `density` | Particles per square pixel of canvas |
| `speed` | Pixels per second |
| `lifeMin`, `lifeMax` | Particle lifetime range, in seconds |
| `alpha` | Peak stroke opacity, from 0 to 1 |
| `lineWidth` | Stroke width, in pixels |
| `angleAt(x, y, time)` | Returns the direction of travel, in radians |

Example: a particle field whose direction is a fixed angle with a little noise.

```js
const field = Gallery.createTrailField({
  rng: random,
  background: '#f3ecdf',
  veil: 'rgba(243, 236, 223, 0.01)',
  palette: Gallery.palettes.dune,
  density: 1 / 900,
  speed: 16,
  lifeMin: 8,
  lifeMax: 16,
  alpha: 0.9,
  lineWidth: 1.8,
  angleAt: (x, y, time) => 0.2 + noise(x * 0.002, y * 0.002 + time * 0.02),
});
Gallery.animate({ canvas, setup: field.setup, draw: field.draw });
```

## Pieces

| Piece | Page | Technique |
| --- | --- | --- |
| Flow Field | `pieces/flow-field.html` | Particles following a single-octave noise field |
| Where the Light Forgets Its Way | `pieces/where-the-light-forgets.html` | Seven Lissajous curves with drifting phases |
| Moss Keeps the Long Patience | `pieces/moss-keeps-the-long-patience.html` | Recursive branching tree with lichen tips |
| Wind Writes Slowly on Sand | `pieces/wind-writes-slowly-on-sand.html` | Trail field driven by three-octave noise |
| Borders the Wind Keeps Moving | `pieces/borders-the-wind-keeps-moving.html` | Voronoi diagram with drifting seeds |
| What the Shuttle Carries Across | `pieces/what-the-shuttle-carries-across.html` | Greedy circle packing with a sweeping warm line |
| Each Drop Turns the Water's Page | `pieces/each-drop-turns-the-waters-page.html` | Truchet tiles turning in rings from falling drops |
| The Storm Learns to Turn | `pieces/the-storm-learns-to-turn.html` | Nested hypotrochoids (spirographs) that brighten and quicken as a storm swells |
| A Flock Learns the Lake's Rhythm | `pieces/a-flock-learns-the-lakes-rhythm.html` | Boids flocking simulation with gold rain rings |
| Frost Writes What the Breath Forgets | `pieces/frost-writes-what-the-breath-forgets.html` | Monochrome Truchet tiles in frost-like ripples over a fixed grain |
| A Thread of Cooling Glass | `pieces/a-thread-of-cooling-glass.html` | Lissajous curves drawn as glowing monochrome glass, with hot cores |
| A Tide of Heat Through the Glass | `pieces/a-tide-of-heat-through-the-glass.html` | Truchet tiles of molten glass with glowing arcs, in a violet-to-orange sunset |
| The Loom Keeps the Dusk Thread | `pieces/the-loom-keeps-the-dusk-thread.html` | Truchet tiles in a violet-to-orange sunset, woven over warp threads |
| The Reef Keeps Turning Its Small Suns | `pieces/the-reef-keeps-turning-its-small-suns.html` | Nested spirographs in coral and sand tones, with polyps travelling their curves |
| A Thousand Wings in a Strange Current | `pieces/a-thousand-wings-in-a-strange-current.html` | Clifford strange attractor drawn point by point, in monochrome over a fine grain |
| Slow Branches Charting the Old Heavens | `pieces/slow-branches-charting-the-old-heavens.html` | L-system plant growing over faint star-chart rings |
| A Storm Writes Its Name in Light | `pieces/a-storm-writes-its-name-in-light.html` | L-system lightning bolt growing down a darkening sky, then flashing |
| A Curtain of Light Is Pulled North | `pieces/a-curtain-of-light-is-pulled-north.html` | Particles pulled by drifting gravity wells, drawn as monochrome northern lights |
| The Frost Hums in Ochre | `pieces/the-frost-hums-in-ochre.html` | Lissajous curves in warm earth tones, each haloed in pale frost |
| A Plume of Colour in Still Water | `pieces/a-plume-of-colour-in-still-water.html` | Clifford strange attractor in pastel, drawn point by point with multiply blending |
| The Routes of the Birds Unfold | `pieces/the-routes-of-the-birds-unfold.html` | L-system of migration routes in deep blue, with birds at the ends and one warm accent |
| The Forest Turns at Dusk | `pieces/the-forest-turns-at-dusk.html` | Nested spirographs in warm earth tones above a treeline at dusk |
| A Loom Weaves the Grains of Gold | `pieces/a-loom-weaves-the-grains-of-gold.html` | Sandpile in muted greens warming to gold, with warp threads over it |
| Where the Waves Meet in the Glass | `pieces/where-the-waves-meet-in-the-glass.html` | Interference of ripples from drifting sources, shaded in warm earth tones |
| Birds Fly the Routes as They Grow | `pieces/birds-fly-the-routes-as-they-grow.html` | L-system flyways that grow over time, with birds flying their routes |
| Ink Unfurls in Warm Water | `pieces/ink-unfurls-in-warm-water.html` | L-system of earth-toned ink spreading through pale water, multiplied where it meets |
| A Frost of Neon Circles | `pieces/a-frost-of-neon-circles.html` | Packed circles, dark centres with neon rims, shimmering like frost |
| Ink Spreads by Its Own Rule | `pieces/ink-spreads-by-its-own-rule.html` | Cellular automaton of ink blots in deep blue water, with a warm fresh edge |
| The Branches Release Their Birds | `pieces/the-branches-release-their-birds.html` | Recursive tree beneath a looping flock of birds, black, white and one red |
| Two Copper Skies Slip Out of Register | `pieces/two-copper-skies-slip-out-of-register.html` | Moire fringes from two fine copper line grids turning slowly against each other, over burgundy and plum |
| Soft Lichen Writes Its Slow Rosettes on Stone | `pieces/soft-lichen-writes-its-slow-rosettes-on-stone.html` | L-system rosettes of pastel lichen growing outward from scattered colonies on pale stone |
| The Wind Gathers the Blue Grains into Dunes | `pieces/the-wind-gathers-the-blue-grains-into-dunes.html` | Particle system with a steady wind and moving gravity wells: blue grains gather into drifting ridges around one gold well |
| Candles Light the Nave of a Strange Attractor | `pieces/candles-light-the-nave-of-a-strange-attractor.html` | Svensson strange attractor in mirrored neon points on near-black, with a row of flickering candle flames |
| Wind Writes the Dune Ridges in Ink | `pieces/wind-writes-the-dune-ridges-in-ink.html` | Differential growth of a closed ink line sheared by wind into a crescent, leaving nested dune ridges on pale paper |
| Circles Gather Their Light from the Nave Candles | `pieces/circles-gather-their-light-from-the-nave-candles.html` | Circle packing in monochrome, lit from below by a row of flickering candle flames |
| The Wind Builds a Copper Crystal Grain by Grain | `pieces/the-wind-builds-a-copper-crystal-grain-by-grain.html` | Diffusion-limited aggregation: wandering grains stick and grow a branching burgundy, plum and copper crystal that leans into the wind |
| Snow Falls Through the Gold of the Pass | `pieces/snow-falls-through-the-gold-of-the-pass.html` | Lorenz strange attractor drawn point by point as pale gold snow behind dark green mountain ridges |
| The Reef Grows Its Green Coral Toward the Light | `pieces/the-reef-grows-its-green-coral-toward-the-light.html` | Gray-Scott reaction-diffusion coral in muted greens, glowing gold where it is thickest |
| The Rain Circles the Wells of the Sunset Lake | `pieces/the-rain-circles-the-wells-of-the-sunset-lake.html` | Particle system pulled and turned by moving gravity wells into rings, on a lake shaded violet to orange |
| A Rose Window Is Strung in Gold by Candlelight | `pieces/a-rose-window-is-strung-in-gold-by-candlelight.html` | String art: gold and green straight chords round a circle with a slowly changing multiplier, over flickering candles |
| Seven Candles Ripple the Pale Nave | `pieces/seven-candles-ripple-the-pale-nave.html` | Wave interference from seven swaying candle sources, in pastel bands over pale stone |
| Lichen Rings Gather on the Grey Stone | `pieces/lichen-rings-gather-on-the-grey-stone.html` | Marching-squares contour rings like lichen crusts, gathering in drifting patches on grey stone |
| White Moss and One Red Lichen Spread on Black Stone | `pieces/white-moss-and-one-red-lichen-spread-on-black-stone.html` | Gray-Scott reaction-diffusion colonies in black and white, with the one strongest spot red |
| The Orchard Keeps Its Copper Blossom Through the Night | `pieces/the-orchard-keeps-its-copper-blossom-through-the-night.html` | Recursive fractal branching: two rows of copper trees under a plum night sky, their tips glowing with blossom |
| A Teal Curtain Sways in the Falling Snow | `pieces/a-teal-curtain-sways-in-the-falling-snow.html` | Hanging cloth of points and springs swaying in a soft wind, in charcoal and teal with pale silver folds, with snow falling in front |
| Pale Curtains of Light Grow Down from the Sky | `pieces/pale-curtains-of-light-grow-down-from-the-sky.html` | Diffusion-limited aggregation seeded along the top edge: branching pastel curtains hang down like the northern lights |
| Ivory Dunes Ripple Across the Indigo Night | `pieces/ivory-dunes-ripple-across-the-indigo-night.html` | Lissajous ripples with drifting phases, stacked in ivory lines on deep indigo like rows of dunes |
| The Slime Finds Its Way Between Unread Books | `pieces/the-slime-finds-its-way-between-unread-books.html` | Slime mold simulation: agents follow and reinforce fading trails, drawn in warm earth tones as veins between book spines |
| A Charcoal Ring Folds in the Falling Snow | `pieces/a-charcoal-ring-folds-in-the-falling-snow.html` | Differential growth of a closed line shaded from teal to pale silver, with snow falling before charcoal mountain ridges |
| A Constellation Is Drawn Branch by Branch | `pieces/a-constellation-is-drawn-branch-by-branch.html` | L-system growing seven fine ink arms with a star at each branch point, inside a ring of degree ticks |
| A Lantern Drifts Through the Deep Water Bands | `pieces/a-lantern-drifts-through-the-deep-water-bands.html` | Wave interference from five drifting sources in deep blue bands that darken with depth, with one amber lantern source |
| Northern Lights Spin Their Slow Blue Orbits | `pieces/northern-lights-spin-their-slow-blue-orbits.html` | Spirograph of three nested rotating circles tracing glowing blue curtains, with one warm point at the pen |
| The Orchard Strings Its Blossom in Blue Thread | `pieces/the-orchard-strings-its-blossom-in-blue-thread.html` | String art: seven tree crowns of straight blue chords with drifting multipliers, one crown glowing warm |
| White-Hot Veins Run Through the Black Glass | `pieces/white-hot-veins-run-through-the-black-glass.html` | Slime mold simulation in black, white and one red: white-hot veins between drifting heat sources, with the hottest point red |
| The Slime Rides the Ripples of Three Slow Suns | `pieces/the-slime-rides-the-ripples-of-three-slow-suns.html` | Combines slime mold with wave interference: agents grow green and gold veins along the sliding bright bands of ripples from three suns |
| Pastel Glass Pours Through Slow Currents | `pieces/pastel-glass-pours-through-slow-currents.html` | Flow field driven by three layers of noise, with pastel trails pouring over a pale ground like molten glass |
| A Sheet of Glass Swirls Around Its Bright Heart | `pieces/a-sheet-of-glass-swirls-around-its-bright-heart.html` | Phyllotaxis spiral of soft white discs, brightest at the centre, on dark molten glass in monochrome |
| Ripples Pass Through the Golden Sunflower | `pieces/ripples-pass-through-the-golden-sunflower.html` | Combines phyllotaxis with wave interference: the seeds of a golden-angle sunflower swell and turn gold as ripples from three sources pass through them |
| Two Sunset Skies Drift out of Register | `pieces/two-sunset-skies-drift-out-of-register.html` | Moire fringes from two fine cream and rose line grids turning slowly against each other, over a violet to orange sunset sky |
| Candle Heat Lifts the Dust into Arches | `pieces/candle-heat-lifts-the-dust-into-arches.html` | Particle system pulled and lifted by seven swaying candle gravity wells, streaming up in arches through a violet-to-orange nave |
| The Snow Keeps One Lamp Lit on the Pass | `pieces/the-snow-keeps-one-lamp-lit-on-the-pass.html` | Flow field driven by three layers of noise, biased downward into falling snow in deep blues, with one amber lamp on the pass |
| The Wind Draws the Dunes in White Thread | `pieces/the-wind-draws-the-dunes-in-white-thread.html` | String art: white chords round a window-sized circle with a drifting multiplier, a few red threads |
| A Pale Chart of Six Wandering Stars | `pieces/a-pale-chart-of-six-wandering-stars.html` | Wave interference: six drifting stars, pastel bands on a pale ground, faint star-chart ink; the stars lean toward a mouse or finger |
| A Green Veil of Gold Stars Stirs in the Wind | `pieces/a-green-veil-of-gold-stars-stirs-in-the-wind.html` | Cloth simulation: a hanging cloth of points and springs in muted greens, with a gold graticule and constellations |
| Ivory Lines Wander the Indigo Chart | `pieces/ivory-lines-wander-the-indigo-chart.html` | Reaction diffusion: long winding ivory lines on deep indigo, with faint star-chart rings and ticks |
| The Shelves Keep Their Unread Rule of Ivory | `pieces/the-shelves-keep-their-unread-rule-of-ivory.html` | Cellular automaton: Rule 110 generations as shelves of ivory book spines on deep indigo |
| Neon Grains Settle on the Lichen Stone | `pieces/neon-grains-settle-on-the-lichen-stone.html` | Falling sand: neon grains pile in layers over dark stone ledges, on near black |
| The Loom Turns Its Teal Thread in Ripples | `pieces/the-loom-turns-its-teal-thread-in-ripples.html` | Truchet tiles: broad teal and silver threads turning in slow ripples on charcoal, like cloth on a loom |
| Blue Lichen Fills the Stone Ring by Ring | `pieces/blue-lichen-fills-the-stone-ring-by-ring.html` | Circle packing: deep blue lichen rosettes spreading over dark stone, with one amber circle |
| Rain Writes Its Branches on the Grey Lake | `pieces/rain-writes-its-branches-on-the-grey-lake.html` | L-system: bare monochrome trees growing on a shore, reflected in a lake dotted with rain rings |
| The Scarf Folds Its Copper Light in Slow Air | `pieces/the-scarf-folds-its-copper-light-in-slow-air.html` | Marching squares: close burgundy and plum contour folds with fine brushed copper lines, like silk |
| Grey Wind Drives the Snow Through the Pass | `pieces/grey-wind-drives-the-snow-through-the-pass.html` | Flow field: monochrome snow swirling slantwise past three darkening mountain ridges |
| The Wind Combs the Silver Brush Across the Dunes | `pieces/the-wind-combs-the-silver-brush-across-the-dunes.html` | Fractal branching: teal and silver shrubs growing and leaning in gusts on charcoal dunes under a pale moon |
| The Clockmaker Turns Two Copper Wheels Against the Dark | `pieces/the-clockmaker-turns-two-copper-wheels-against-the-dark.html` | Moire: straight copper hairlines and a dial of spokes turning against each other, with a toothed wheel and a tick dial |
| A Green Silk Grows Its Gold Ferns in Slow Air | `pieces/a-green-silk-grows-its-gold-ferns-in-slow-air.html` | L-system: muted green fern fronds with gold tips growing across a rippling silk cloth with gold hems |
| The Unread Pages Roll Up in Black and White | `pieces/the-unread-pages-roll-up-in-black-and-white.html` | Circle packing: black and white circles with turning page spirals, one of them red |
| The Night City Turns Its Lights Around Five Plazas | `pieces/the-night-city-turns-its-lights-around-five-plazas.html` | Gravity wells: warm terracotta, ochre and gold lights circling five drifting plazas over a faint street grid |
| Ivory Ridges March Before the Indigo Wind | `pieces/ivory-ridges-march-before-the-indigo-wind.html` | Cellular automaton: sand slabs carried downwind into dunes, drawn as ivory contour lines on deep indigo |
| The Shuttles Weave a Pastel Cloth from Their Flight | `pieces/the-shuttles-weave-a-pastel-cloth-from-their-flight.html` | Boids: a flock of shuttles lays pastel threads over a pale warp, over one and under the next, weaving cloth |
| The Clockmaker Strings the Blue Hours Round One Gold Hand | `pieces/the-clockmaker-strings-the-blue-hours-round-one-gold-hand.html` | String art: blue chords around a circle with a slowly changing multiplier, a tick dial, and one amber hand |
| Rose Slime Traces the Rings of the Rain | `pieces/rose-slime-traces-the-rings-of-the-rain.html` | Slime mold: agents ride widening rain rings, reinforcing them into rose and amber trails that fade to black |
| A Spiral of Small Gears Turns in Pastel Hours | `pieces/a-spiral-of-small-gears-turns-in-pastel-hours.html` | Phyllotaxis: pastel toothed wheels set along a golden spiral, each turning against its neighbours |
| The Last Embers Drift Up and Go Grey | `pieces/the-last-embers-drift-up-and-go-grey.html` | Flow field: monochrome sparks rising on layered-noise currents from a bed of coals as the fire dies; a mouse or finger blows the embers aside |
| A Green Rose Window Is Lit by a Thousand Gold Points | `pieces/a-green-rose-window-is-lit-by-a-thousand-gold-points.html` | Strange attractor: a muted green and gold figure laid down point by point, framed by a gothic arch and candles |
| A Silver Bloom Uncurls in the Dark Water | `pieces/a-silver-bloom-uncurls-in-the-dark-water.html` | Flow field: drops of teal and silver ink burst and pull out into tendrils on layered-noise currents over charcoal |
| The Butterfly of Unread Pages Opens on the Shelf | `pieces/the-butterfly-of-unread-pages-opens-on-the-shelf.html` | Strange attractor: six ivory Lorenz paths drawn point by point, turning slowly before faint shelves on deep indigo |
| The Deep Water Braids Its Copper Ribbons in the Dark | `pieces/the-deep-water-braids-its-copper-ribbons-in-the-dark.html` | Lissajous: thirty-two burgundy and plum curves with drifting phases and copper lines, folding like a deep current |
| Teal Ink Spreads Its Pale Coral Through the Dark | `pieces/teal-ink-spreads-its-pale-coral-through-the-dark.html` | Reaction diffusion: teal and silver ink growing in branching ridges on charcoal as new drops land |
| Blue Traffic Hums Through the Sleeping Grid | `pieces/blue-traffic-hums-through-the-sleeping-grid.html` | Cellular automaton: cars following four local rules jam and flow along a night street grid, with one amber boulevard |
| The Grey Train of Wheels Turns in Silver Thread | `pieces/the-grey-train-of-wheels-turns-in-silver-thread.html` | Flow field: monochrome threads circling six unseen meshed wheels, bent by layered noise |
| The Old Sky Is Packed with Silver Rings | `pieces/the-old-sky-is-packed-with-silver-rings.html` | Circle packing: a monochrome star chart of packed stars of every magnitude, turning inside a still tick ring, with dashed constellations |
| A Violet Silk Ripples into Orange in Slow Air | `pieces/a-violet-silk-ripples-into-orange-in-slow-air.html` | Reaction diffusion: long winding silk-like stripes, stretched sideways, shaded from violet to orange |
| The Round Loom Strings Its Copper Pins with Plum Thread | `pieces/the-round-loom-strings-its-copper-pins-with-plum-thread.html` | String art: burgundy, plum and copper threads strung between copper pins on a round loom while the multiplier creeps up |
| Amber Ink Turns the Tiles of the Dark Water | `pieces/amber-ink-turns-the-tiles-of-the-dark-water.html` | Truchet tiles: ink-drop rings turn tiles, which glow amber, cool to rose and fade to black |
| Gold Slime Gathers the Green Rings of the Rain | `pieces/gold-slime-gathers-the-green-rings-of-the-rain.html` | Slime mold: agents ride widening rain rings, reinforcing them into moss green and gold trails that fade to dark |
| The Swifts of the Nave Turn Toward the Candles | `pieces/the-swifts-of-the-nave-turn-toward-the-candles.html` | Boids: a flock of pale blue birds wheels through a dark nave, drawn toward a row of amber candles |
| Five Silver Blossoms Turn in the Night Orchard | `pieces/five-silver-blossoms-turn-in-the-night-orchard.html` | Spirograph: five teal and silver rosettes on charcoal trunks, opening and closing, with drifting petals |
| Grey Lichen Creeps Along the Currents of the Stone | `pieces/grey-lichen-creeps-along-the-currents-of-the-stone.html` | Flow field: pale and dark colonies send out tendrils that creep along layered-noise currents across speckled grey stone |
| Gold Snow Turns the Green Tiles of the Pass | `pieces/gold-snow-turns-the-green-tiles-of-the-pass.html` | Truchet tiles: muted green tile arcs on a mountain slope turn and flash gold in small rings where gold snow lands |
| The Ochre Orchard Sways Its Looping Blossom by Night | `pieces/the-ochre-orchard-sways-its-looping-blossom-by-night.html` | Lissajous: looping crowns of ten warm earth-toned curves with drifting phases on four night orchard trees; a mouse or finger draws nearby crowns gently toward it |
| The Blue Storm Gathers Its Spirals from Chance | `pieces/the-blue-storm-gathers-its-spirals-from-chance.html` | Cellular automaton: an excitable-medium rule draws spiral waves from random noise in deep blues, with amber fronts |
| Gold Sand Banks Against the Stars of the Chart | `pieces/gold-sand-banks-against-the-stars-of-the-chart.html` | Falling sand: moss green and gold grains bank against stone stars and constellation ridges inside a tick ring |
| A Candle Walks the Hilbert Aisles of the Nave | `pieces/a-candle-walks-the-hilbert-aisles-of-the-nave.html` | Hilbert curve: a deep blue space-filling line traced slowly by an amber flame, its colour shifting along its length |
| Three Pale Circles Draw the Old Chart Star | `pieces/three-pale-circles-draw-the-old-chart-star.html` | Spirograph: three nested turning circles trace a looping pastel star over a pale star chart |
| Burgundy Ink Turns the Tiles and Leaves a Copper Wake | `pieces/burgundy-ink-turns-the-tiles-and-leaves-a-copper-wake.html` | Truchet tiles: ink-drop rings turn plum tiles, which glow copper, cool to burgundy and fade back to plum |
| Pastel Currents Sway the Sea Fans of the Reef | `pieces/pastel-currents-sway-the-sea-fans-of-the-reef.html` | Flow field: soft pastel threads sway upward on layered-noise currents above a low reef of rounded coral |
| Six Green Storm Fronts Close In on a Gold Eye | `pieces/six-green-storm-fronts-close-in-on-a-gold-eye.html` | Wave interference: six sources spiral inward, their muted green and gold ripples tightening into a gold eye |
| The Gold Flocks Go North over the Green Dusk | `pieces/the-gold-flocks-go-north-over-the-green-dusk.html` | Boids: a flock of birds, gold low and green high, streams north in ribbons across a dusk sky over dark hills |
| Violet Spines Fade to Orange Along the Unread Shelf | `pieces/violet-spines-fade-to-orange-along-the-unread-shelf.html` | Reaction diffusion: tall winding stripes like book spines, shaded violet to orange across five dark shelves |
| Teal Avenues Light the Night City Point by Point | `pieces/teal-avenues-light-the-night-city-point-by-point.html` | Strange attractor: a charcoal, teal and silver figure laid down point by point over a faint city street grid |
| Copper Snow Fills the Plum Pass Grain by Grain | `pieces/copper-snow-fills-the-plum-pass-grain-by-grain.html` | Falling sand: copper, rose and plum snow banks on two burgundy ridges and slowly fills the pass between them |
| A Single Coral Thread Fills the Reef in Pastel | `pieces/a-single-coral-thread-fills-the-reef-in-pastel.html` | Hilbert curve: one folded line grown slowly as a pastel coral tube, its colour shifting along its length, on pale |
| Nine Hundred Ochre Wings Turn on the Golden Angle | `pieces/nine-hundred-ochre-wings-turn-on-the-golden-angle.html` | Phyllotaxis: nine hundred earth-toned birds on a golden-angle spiral, all flying north-east, with a rippling wingbeat |
| Gold Frost Grows Fern by Fern on the Green Pass | `pieces/gold-frost-grows-fern-by-fern-on-the-green-pass.html` | Diffusion-limited aggregation: falling snow sticks to a mountain ridge and grows muted green and gold frost ferns |
| The Last Violet Light Bends the Bare Tree Before the Storm | `pieces/the-last-violet-light-bends-the-bare-tree-before-the-storm.html` | Recursive fractal branching: a bare tree grows under a violet to orange sky as storm clouds gather |
| The City Lights Learn Their Own Rhythm | `pieces/the-city-lights-learn-their-own-rhythm.html` | Life-style automaton of city windows in deep blue, with newly lit windows flashing warm |
| A Slow Vein Cools Through the Glass | `pieces/a-slow-vein-cools-through-the-glass.html` | L-system that grows over time, drawn as a glowing vein in warm glass, gold at the tips and umber at the roots |
| A Ring of Unread Spines Grows Along the Shelf | `pieces/a-ring-of-unread-spines-grows-along-the-shelf.html` | Differential growth of a closed line drawn as a ring of muted green book spines with gold bands |
| Neon Lights Climb the Spiral of the Night | `pieces/neon-lights-climb-the-spiral-of-the-night.html` | Phyllotaxis spiral of neon city lights, joined by neon streets, on near-black |
| The City Glow Is Drawn in Pastel Rings | `pieces/the-city-glow-is-drawn-in-pastel-rings.html` | Marching-squares rings of pastel city light, brightest at the centre, on a pale ground |
| A Forest of Blue Crowns Keeps One Warm Light | `pieces/a-forest-of-blue-crowns-keeps-one-warm-light.html` | Phyllotaxis spiral of deep blue tree crowns, with one warm light at dusk |
| Each Packed Star Draws Its Own Thread | `pieces/each-packed-star-draws-its-own-thread.html` | Combines circle packing with Lissajous curves: each packed circle holds its own drifting thread |
| A Chart of Packed Stars Keeps Its Gold Rings | `pieces/a-chart-of-packed-stars-keeps-its-gold-rings.html` | Circle packing drawn as gold-ringed stars on green, under slowly turning meridian circles |
| A Pale Loom Weaves Its Slow Cells | `pieces/a-pale-loom-weaves-its-slow-cells.html` | Voronoi cells in pastel, drifting over a fine warp-and-weft weave on a pale ground |
| Four Sources Draw the Glass Into Its Bands | `pieces/four-sources-draw-the-glass-into-its-bands.html` | Interference from four drifting sources, in black and white bands with red cores |
| Unread Threads Wait Along the Dark Shelves | `pieces/unread-threads-wait-along-the-dark-shelves.html` | Neon Lissajous curves drawn as rows of faint spines over dark shelf rules |
| A Dune Folds Its Crescent in the Wind | `pieces/a-dune-folds-its-crescent-in-the-wind.html` | Differential growth of a closed sand-coloured line, pushed by wind into a crescent over ripples |
| Rain Draws Its Rings Across the Drifting Threads | `pieces/rain-draws-its-rings-across-the-drifting-threads.html` | Pastel Lissajous threads with drifting phases over a pale lake struck by rain rings |
| Grains Hold the Last Red Light of the Sky | `pieces/grains-hold-the-last-red-light-of-the-sky.html` | Sandpile of white grains on black under a drifting aurora band, with one red column |
| A City Seen From Above Keeps Its Golden Lamps | `pieces/a-city-seen-from-above-keeps-its-golden-lamps.html` | Phyllotaxis spiral of flickering warm lamps, joined by faint streets, lighting a city at night |
| A Silent Circle Frosts as It Folds | `pieces/a-silent-circle-frosts-as-it-folds.html` | Combines differential growth with the Hopalong attractor: each point of a folding ink line grows its own frost crystal |
| A Loom of Deep Blue Threads Keeps One Gold | `pieces/a-loom-of-deep-blue-threads-keeps-one-gold.html` | Dense marching-squares contours in two deep blues, woven like cloth with one gold thread |
| Embers Ride the Ridges of the Wind | `pieces/embers-ride-the-ridges-of-the-wind.html` | Combines boids with the dune field: the flock is steered by the same noise that draws the ridges |
| A Drop of Green Ink Learns the Water's Shape | `pieces/a-drop-of-green-ink-learns-the-waters-shape.html` | Differential growth of a closed ink line through green water, shifting from green to gold |
| The Dunes Are Written by the Wind | `pieces/the-dunes-are-written-by-the-wind.html` | Marching-squares contours of sideways-stretched noise, drifting as neon ridges on near-black |
| The Glass Turns Its Slow Molten Spirals | `pieces/the-glass-turns-its-slow-molten-spirals.html` | Cyclic automaton: muted green fronts roll and curl into gold, like cooling glass |
| A Hopalong Frost Forgets Its Pattern | `pieces/a-hopalong-frost-forgets-its-pattern.html` | Hopalong attractor drawn as grey marks that form and melt like frost |
| The Loom Keeps Its Phases in Grey Thread | `pieces/the-loom-keeps-its-phases-in-grey-thread.html` | Monochrome Lissajous threads with drifting phases, reweaving a grey cloth |
| A Flock Crosses the Circles of Grey | `pieces/a-flock-crosses-the-circles-of-grey.html` | Circle packing with a monochrome flock of ink birds migrating over grey discs |
| The Old Sky Folds Its Silent Circle | `pieces/the-old-sky-folds-its-silent-circle.html` | Differential growth of a closed ink line strewn with stars, over faint meridian circles on parchment |
| The Blue Stones Keep One Warm Lichen | `pieces/the-blue-stones-keep-one-warm-lichen.html` | Voronoi stones in deep blues that shift slowly, with one warm lichen patch moving across them |
| The Canopy Holds the Last of the Light | `pieces/the-canopy-holds-the-last-of-the-light.html` | Recursive branching canopy seen from below, swaying over a dusk sky with gold-lit tips |
| A Strange Loom Weaves the Pale Cloth | `pieces/a-strange-loom-weaves-the-pale-cloth.html` | De Jong attractor plotted point by point, weaving pastel bands of colour into cloth |
| Unopened Volumes Drift Along the Quiet Shelves | `pieces/unopened-volumes-drift-along-the-quiet-shelves.html` | Boids as pastel book spines flocking over pale shelf rules |
| What the Sand Keeps of the Dropped Ink | `pieces/what-the-sand-keeps-of-the-dropped-ink.html` | Falling-sand automaton: warm ink grains fall through pale water, leaving plumes, and pile up |
| A Flock of Embers Unrolls the Northern Light | `pieces/a-flock-of-embers-unrolls-the-northern-light.html` | Boids leave fading warm streaks on a night sky, building into curtains of light |
| The Forest Keeps Its One Red Fire | `pieces/the-forest-keeps-its-one-red-fire.html` | Forest-fire automaton: white trees on black ground, with one red fire passing through |
| The Lake Remembers Each Falling Drop | `pieces/the-lake-remembers-each-falling-drop.html` | Greenberg-Hastings automaton: gold rain rings on deep green water, cooling as they fade |
| The Unread Shelves Fold Quietly Inward | `pieces/the-unread-shelves-fold-quietly-inward.html` | Differential growth of a closed umber line over shelf rules, on warm parchment |
| Birds Cross the Contours of the Land | `pieces/birds-cross-the-contours-of-the-land.html` | Earth-toned marching-squares contours of a land, with birds migrating across them |
| The Canopy Keeps the Sunset | `pieces/the-canopy-keeps-the-sunset.html` | Marching-squares contours of a forest canopy in a violet-to-orange sunset |
| The Circles Tremble Before the Storm | `pieces/the-circles-tremble-before-the-storm.html` | Packed muted-green circles with gold rims that tremble as a storm gathers |
| Weft Is Drawn by Unseen Wells | `pieces/weft-is-drawn-by-unseen-wells.html` | Particles pulled by drifting gravity wells, drawn as monochrome threads over warp lines |
| A City Is Drawn by Its Own Edge | `pieces/a-city-is-drawn-by-its-own-edge.html` | Differential-growth outline of a town at night, with warm lamps inside |
| A Ring Folds Itself on Still Water | `pieces/a-ring-folds-itself-on-still-water.html` | Differential growth of a closed line over a deep blue lake, with one warm stretch |
| Light Writes Its Own Curtains | `pieces/curtains-the-reaction-leaves-of-light.html` | Gray-Scott reaction-diffusion curtains in black and white, with one red crest |
| A Storm Draws Its Contours in Neon | `pieces/a-storm-draws-its-contours-in-neon.html` | Marching-squares contours in neon, crowding together as a storm gathers |
| A City Unfolds Its Streets at Night | `pieces/a-city-unfolds-its-streets-at-night.html` | L-system of white streets growing outward at night, with lamps and one red tip |
| Lichen Finds the Seams of Stone | `pieces/lichen-finds-the-seams-of-stone.html` | Voronoi stones on near black, with neon lichen along shifting seams |
| Curtains of Light Turn in the Dark | `pieces/curtains-of-light-turn-in-the-dark.html` | Truchet tiles turning in drifting neon bands, like northern lights on near black |
| A Forest Keeps the Last Gold | `pieces/a-forest-keeps-the-last-gold.html` | Layers of recursive branching trees in muted green, lit gold at dusk |
| Grains Fall Where the Rain Is Still | `pieces/grains-fall-where-the-rain-is-still.html` | Greyscale sandpile over black water, with a red crest and rain rings |
| A Sand Keeps the Aurora | `pieces/a-sand-keeps-the-aurora.html` | Sandpile in warm earth tones beneath swaying curtains of ochre light |
| A Flock of Threads on the Loom | `pieces/a-flock-of-threads-on-the-loom.html` | Boids drawn as pastel threads across a pale woven cloth |
| A City of Lamps Settles in Gold | `pieces/a-city-of-lamps-settles-in-gold.html` | Sandpile in muted greens and gold, with lamps in the dark, like a city at night |
| What the Glass Remembers of Falling Sand | `pieces/what-the-glass-remembers-of-falling-sand.html` | Sandpile built grain by grain from a swinging source, shaded like glass, over a fine grain |
| The Spiral Grows in the Dusk | `pieces/the-spiral-grows-in-the-dusk.html` | Phyllotaxis spiral of grey points growing on a charcoal ground, over a fine grain |
| A Drop of Ink Finds the Water | `pieces/a-drop-of-ink-finds-the-water.html` | Packed pastel circles blooming like ink in still water, overlapping by multiply |
| A Slow Fire in the Glass | `pieces/a-slow-fire-in-the-glass.html` | Cyclic cellular automaton of neon waves on near-black glass |
| Light Slants Through the Last Trees | `pieces/light-slants-through-the-last-trees.html` | Layered-noise flow field of ochre and rust streaks at dusk |
| A Tree of Stars on Old Parchment | `pieces/a-tree-of-stars-on-old-parchment.html` | Recursive branching drawn as a star chart on parchment, in warm earth tones |
| The Reef Draws Its Own Shore | `pieces/the-reef-draws-its-own-shore.html` | Marching-squares contour lines of a drifting noise field, in coral and sand tones |
| Lights Gather Over the Sleeping City | `pieces/lights-gather-over-the-sleeping-city.html` | Gray-Scott reaction-diffusion spots in deep blue with a warm accent, like city lights from above |

Pieces that accept `?seed=<number>` in the URL show a different arrangement for each seed.

Where the Light Forgets Its Way responds to the pointer. Moving the mouse or dragging a finger shifts the curves' phases gently toward it, and they ease back to rest when the pointer leaves or lifts. It uses pointer events, so mouse and touch behave the same. The canvas sets `touch-action: none` so a touch on the art does not scroll the page.

## Add a piece

1. Copy `pieces/flow-field.html` to `pieces/<name>.html`. Change the `<title>`, the header text, the canvas `aria-label` and the script name to `<name>.js`. Add `piece-page--pale` to the `<body>` class for a light background, or `piece-page--header-fade` for a busy one.
2. Create `pieces/<name>.js`. Wrap it in an IIFE, get the seed with `Gallery.seedFromUrl`, and create a generator with `Gallery.createRandom`. Either build a `createTrailField` or write your own `setup` and `draw`, then call `Gallery.animate` on `.piece-canvas`. Paint the background in `setup`, because a resize clears the canvas. Before writing a helper of your own, check `shared.js`: sizing a grid (`gridForBudget`), building a colour table (`paletteTable`), following the pointer (`trackCanvasPointer`, `trackWindowPointer`), wrapping coordinates (`wrap`) and filling the background (`fillBackground`, `fillLinearSky`) are already there.
3. In `index.html`, add an `<li>` containing a card link to `pieces/<name>.html`. Copy an existing card for its structure, and set `data-patterns` on the `<li>` to the piece's technique (see `CLAUDE.md`); the advanced search on the index page filters by it. The index page design itself is locked, as `CLAUDE.md` describes.
   For a fixed grain over a piece, add `<div class="grain-overlay" aria-hidden="true"></div>` after the canvas. It is a page layer, so it does not build up over time.
4. In `styles.css`, add an `.art-<name>` rule with a background gradient for the card preview, and set that class on the card's `card-art` element.
