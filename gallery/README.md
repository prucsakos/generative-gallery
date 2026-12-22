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

## The same pace at 60 to 144 Hz

`Gallery.animate` draws on every display frame, so on a 144 Hz screen `draw` runs 144 times a second. A piece must therefore not count work per frame: a piece that lays 1500 points a frame, or paints a fading veil once a frame, runs 2.4 times too fast at 144 Hz. `Gallery.createTicker(hz)` turns each frame's `dt` into whole fixed ticks and carries the rest:

- `ticker.count(perSecond, dt)` is the number of items due this frame, for example `ticker.count(1500 * 60, dt)` points.
- `ticker.ticks(dt)` is the number of fixed steps due this frame, for a simulation step or a canvas veil. A veil must keep its alpha and be laid on the fixed clock: scaling a small alpha down for a fast screen leaves a haze, because the canvas rounds colours to whole numbers.
- `ticker.fraction()` is how far the clock is between two steps, from 0 to 1, for drawing between the last two states of a simulation.

`createTrailField` and `createRainSlime` take `fluid: true` for the same behaviour. The kept pieces up to #139 use it; the pieces after #139 are unchanged.

## Exhibition mode

Each card's number (#ID, shown with "Show IDs") is fixed in `data-id` on its link, so removing a piece does not renumber the rest. A new card without `data-id` takes the number after the card before it.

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
- `Gallery.TAU` is two pi. Pieces write `Gallery.TAU` (or `const TAU = Gallery.TAU`) and not `Math.PI * 2`.
- `Gallery.fillRadialGlow(ctx, size, inner, outer)` paints a soft radial glow, `inner` at the centre fading to `outer`.
- `Gallery.fillLinearSky(ctx, size, top, bottom)` paints a vertical gradient from `top` to `bottom`. `size` is any object with `width` and `height`, so a piece that paints on an offscreen layer passes `{ width: w, height: h }`.
- `Gallery.fillRadialFade(ctx, cx, cy, r0, r1, inner, outer, width, height)` fills a `width` by `height` rectangle with a radial gradient centred on `(cx, cy)`, `inner` at radius `r0` fading to `outer` at radius `r1`. Pieces use it for the vignette that darkens the corners of the window.
- `Gallery.scatterGrain(ctx, rng, width, height, { divisor, min, max, light, lightAlpha, dark, darkAlpha })` sprinkles fine one-pixel specks, light and dark, over the area. The count is `width * height / divisor`, kept within `[min, max]`; `light` and `dark` are `'r, g, b'` strings and the two alpha options are `[from, to]` ranges. Example: `Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '240, 232, 200', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] })`. Each speck takes its random numbers from `rng` in a fixed order, so a piece's grain does not change for a given seed.
- `Gallery.unitOf(width, height)` returns the size unit pieces scale line widths and sizes by: `Math.max(0.8, Math.min(width, height) / 800)`, so 1 at an 800 px short side and never below 0.8.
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
- `Gallery.layer(ctx, paint)` makes an offscreen canvas the size of the piece's canvas, with the same transform, and calls `paint(context)` on it once. It returns the canvas. Pieces use it for a static layer (a background, a vignette, a rock) that is built in `setup` and drawn back each frame with `ctx.drawImage(layer, 0, 0, size.width, size.height)`. For a layer that is painted later, pass an empty `paint` and call `layer.getContext('2d')`, which keeps the same transform.
- `Gallery.smoothstep(edge0, edge1, value)` eases from 0 at `edge0` to 1 at `edge1` (flat outside them) along the cubic smoothstep curve.
- `Gallery.createRamp(stops)` builds a 256-colour lookup table from `stops`, an array of `[r, g, b]`, eased between neighbouring stops. It returns a `Uint8Array` of 256 × 3 numbers: for an index `i`, red is at `i * 3`, green at `i * 3 + 1` and blue at `i * 3 + 2`. Grid pieces that colour each cell by a concentration use it.
- `Gallery.clamp(value, low, high)` limits a number to `[low, high]`. `Gallery.lerp(a, b, t)` blends two numbers, with `t` from 0 to 1 (`Gallery.mix` does the same for `[r, g, b]` colours).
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
- `Gallery.animate({ setup, draw })` runs an animation loop on the page's `.piece-canvas` element. `canvas` is optional: pass `canvas: someElement` only for a piece that draws on a different canvas. `setup(ctx, size)` runs once and again after each resize. `draw(ctx, size, dt, time)` runs every frame, where `dt` is seconds since the last frame and `time` is seconds since the page loaded. It returns a `stop()` function.

- `Gallery.createTicker(hz)` keeps a piece's pace the same at any refresh rate. See "The same pace at 60 to 144 Hz".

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
| `fluid` | `true` lays the veil on a 60 Hz clock and scales each stroke by the frame's share of a 60 Hz frame, so trails look the same at any refresh rate |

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

## Screensaver

`screensaver.html` is the page the Windows screensaver (in the `screensaver` folder of the generative-gallery repository) shows on each display. `screensaver.json` says, for each piece, whether it has one main element (`"layout": "main"`: only the widest display plays it, the others show its `ambient` background colour) or not (`"all"`: every display plays it, each with its own seed), and how long it stays (`holdSeconds`, default 300). A piece missing from the file plays on all displays.

## Pieces

| Piece | Page | Technique |
| --- | --- | --- |
| Wind Writes Slowly on Sand | `pieces/wind-writes-slowly-on-sand.html` | Trail field driven by three-octave noise |
| Borders the Wind Keeps Moving | `pieces/borders-the-wind-keeps-moving.html` | Voronoi diagram with drifting seeds |
| What the Shuttle Carries Across | `pieces/what-the-shuttle-carries-across.html` | Greedy circle packing with a sweeping warm line |
| The Storm Learns to Turn | `pieces/the-storm-learns-to-turn.html` | Nested hypotrochoids (spirographs) that brighten and quicken as a storm swells |
| A Thousand Wings in a Strange Current | `pieces/a-thousand-wings-in-a-strange-current.html` | Strange attractor, long exposure: pale bands of light build slowly over a quarter hour on a dark ground, like birds migrating |
| Slow Branches Charting the Old Heavens | `pieces/slow-branches-charting-the-old-heavens.html` | L-system: a forest of plants grows level by level in hazy rows under faint star-chart rings, one red tip marking the central plant |
| A Storm Writes Its Name in Light | `pieces/a-storm-writes-its-name-in-light.html` | L-system lightning bolt growing down a darkening sky, then flashing |
| The Frost Hums in Ochre | `pieces/the-frost-hums-in-ochre.html` | Lissajous curves in warm earth tones, each haloed in pale frost |
| A Plume of Colour in Still Water | `pieces/a-plume-of-colour-in-still-water.html` | Strange attractor, long exposure: pastel plumes spread and deepen like ink in water over a quarter hour, filling the window |
| A Frost of Neon Circles | `pieces/a-frost-of-neon-circles.html` | Packed circles, dark centres with neon rims, shimmering like frost |
| Two Copper Skies Slip Out of Register | `pieces/two-copper-skies-slip-out-of-register.html` | Moire fringes from two fine copper line grids turning slowly against each other, over burgundy and plum |
| Candles Light the Nave of a Strange Attractor | `pieces/candles-light-the-nave-of-a-strange-attractor.html` | Mirrored Svensson attractor, long exposure: neon lace builds slowly above a row of candle flames, shifting colour like a cathedral nave |
| Snow Falls Through the Gold of the Pass | `pieces/snow-falls-through-the-gold-of-the-pass.html` | Lorenz attractor, long exposure: pale gold snow slowly builds into a turning butterfly above dark green mountain ridges |
| A Rose Window Is Strung in Gold by Candlelight | `pieces/a-rose-window-is-strung-in-gold-by-candlelight.html` | String art: gold and green straight chords round a circle with a slowly changing multiplier, over flickering candles |
| The Orchard Keeps Its Copper Blossom Through the Night | `pieces/the-orchard-keeps-its-copper-blossom-through-the-night.html` | Fractal branching: an orchard of copper trees in rows fading into plum haze, swaying slowly, their tips glowing with blossom |
| The Slime Finds Its Way Between Unread Books | `pieces/the-slime-finds-its-way-between-unread-books.html` | Slime mold simulation: agents follow and reinforce fading trails, drawn in warm earth tones as veins between book spines |
| A Lantern Drifts Through the Deep Water Bands | `pieces/a-lantern-drifts-through-the-deep-water-bands.html` | Wave interference from five drifting sources in deep blue bands that darken with depth, with one amber lantern source |
| Northern Lights Spin Their Slow Blue Orbits | `pieces/northern-lights-spin-their-slow-blue-orbits.html` | Spirograph of three nested rotating circles tracing glowing blue curtains, with one warm point at the pen |
| The Orchard Strings Its Blossom in Blue Thread | `pieces/the-orchard-strings-its-blossom-in-blue-thread.html` | String art: an orchard of thread crowns in rows fading into blue haze, each multiplier drifting at its own pace, one tree glowing warm |
| Pastel Glass Pours Through Slow Currents | `pieces/pastel-glass-pours-through-slow-currents.html` | Flow field driven by three layers of noise, with pastel trails pouring over a pale ground like molten glass |
| A Sheet of Glass Swirls Around Its Bright Heart | `pieces/a-sheet-of-glass-swirls-around-its-bright-heart.html` | Phyllotaxis spiral of soft white discs, brightest at the centre, on dark molten glass in monochrome |
| Two Sunset Skies Drift out of Register | `pieces/two-sunset-skies-drift-out-of-register.html` | Moire fringes from two fine cream and rose line grids turning slowly against each other, over a violet to orange sunset sky |
| Candle Heat Lifts the Dust into Arches | `pieces/candle-heat-lifts-the-dust-into-arches.html` | Particle system pulled and lifted by seven swaying candle gravity wells, streaming up in arches through a violet-to-orange nave |
| Neon Grains Settle on the Lichen Stone | `pieces/neon-grains-settle-on-the-lichen-stone.html` | Falling sand: neon grains pile in layers over dark stone ledges, on near black |
| Rain Writes Its Branches on the Grey Lake | `pieces/rain-writes-its-branches-on-the-grey-lake.html` | L-system: a forest of bare trees grows level by level along a misty shore, reflected in a grey lake broken by rain rings |
| The Scarf Folds Its Copper Light in Slow Air | `pieces/the-scarf-folds-its-copper-light-in-slow-air.html` | Marching squares: close burgundy and plum contour folds with fine brushed copper lines, like silk |
| Ivory Ridges March Before the Indigo Wind | `pieces/ivory-ridges-march-before-the-indigo-wind.html` | Cellular automaton: sand slabs carried downwind into dunes, drawn as ivory contour lines on deep indigo |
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
| Neon Lights Climb the Spiral of the Night | `pieces/neon-lights-climb-the-spiral-of-the-night.html` | Phyllotaxis spiral of neon city lights, joined by neon streets, on near-black |
| Each Packed Star Draws Its Own Thread | `pieces/each-packed-star-draws-its-own-thread.html` | Combines circle packing with Lissajous curves: each packed circle holds its own drifting thread |
| A Chart of Packed Stars Keeps Its Gold Rings | `pieces/a-chart-of-packed-stars-keeps-its-gold-rings.html` | Circle packing drawn as gold-ringed stars on green, under slowly turning meridian circles |
| Four Sources Draw the Glass Into Its Bands | `pieces/four-sources-draw-the-glass-into-its-bands.html` | Interference from four drifting sources, in black and white bands with red cores |
| A Silent Circle Frosts as It Folds | `pieces/a-silent-circle-frosts-as-it-folds.html` | Differential growth with Hopalong frost: a furry ink ring slowly widens over a quarter hour, leaving fading rings of frost |
| The Dunes Are Written by the Wind | `pieces/the-dunes-are-written-by-the-wind.html` | Marching-squares contours of sideways-stretched noise, drifting as neon ridges on near-black |
| The Glass Turns Its Slow Molten Spirals | `pieces/the-glass-turns-its-slow-molten-spirals.html` | Cyclic automaton: muted green fronts roll and curl into gold, like cooling glass |
| A Hopalong Frost Forgets Its Pattern | `pieces/a-hopalong-frost-forgets-its-pattern.html` | Hopalong attractor: grey feathered frost that keeps forming at the centre and thawing back to bare glass, without end |
| The Blue Stones Keep One Warm Lichen | `pieces/the-blue-stones-keep-one-warm-lichen.html` | Voronoi stones in deep blues that shift slowly, with one warm lichen patch moving across them |
| The Forest Keeps Its One Red Fire | `pieces/the-forest-keeps-its-one-red-fire.html` | Forest-fire automaton: white trees on black ground, with one red fire passing through |
| Birds Cross the Contours of the Land | `pieces/birds-cross-the-contours-of-the-land.html` | Earth-toned marching-squares contours of a land, with birds migrating across them |
| Light Writes Its Own Curtains | `pieces/curtains-the-reaction-leaves-of-light.html` | Gray-Scott reaction-diffusion curtains in black and white, with one red crest |
| Curtains of Light Turn in the Dark | `pieces/curtains-of-light-turn-in-the-dark.html` | Truchet tiles turning in drifting neon bands, like northern lights on near black |
| Light Slants Through the Last Trees | `pieces/light-slants-through-the-last-trees.html` | Layered-noise flow field of ochre and rust streaks at dusk |
| Lights Gather Over the Sleeping City | `pieces/lights-gather-over-the-sleeping-city.html` | Gray-Scott reaction-diffusion spots in deep blue with a warm accent, like city lights from above |

Pieces that accept `?seed=<number>` in the URL show a different arrangement for each seed.

Where the Light Forgets Its Way responds to the pointer. Moving the mouse or dragging a finger shifts the curves' phases gently toward it, and they ease back to rest when the pointer leaves or lifts. It uses pointer events, so mouse and touch behave the same. The canvas sets `touch-action: none` so a touch on the art does not scroll the page.

## Add a piece

1. Copy `pieces/wind-writes-slowly-on-sand.html` to `pieces/<name>.html`. Change the `<title>`, the header text, the canvas `aria-label` and the script name to `<name>.js`. Add `piece-page--pale` to the `<body>` class for a light background, or `piece-page--header-fade` for a busy one.
2. Create `pieces/<name>.js`. Wrap it in an IIFE, get the seed with `Gallery.seedFromUrl`, and create a generator with `Gallery.createRandom`. Either build a `createTrailField` or write your own `setup` and `draw`, then call `Gallery.animate` on `.piece-canvas`. Paint the background in `setup`, because a resize clears the canvas. Before writing a helper of your own, check `shared.js`: sizing a grid (`gridForBudget`), building a colour table (`paletteTable`), following the pointer (`trackCanvasPointer`, `trackWindowPointer`), wrapping coordinates (`wrap`), filling the background (`fillBackground`, `fillLinearSky`), static offscreen layers (`layer`), limiting, easing and blending numbers (`clamp`, `smoothstep`, `lerp`, `mix`) and colour lookup tables (`createRamp`, `paletteTable`) are already there. A piece calls them as `Gallery.layer(...)`, and does not define a local copy.
3. In `index.html`, add an `<li>` containing a card link to `pieces/<name>.html`. Copy an existing card for its structure, and set `data-patterns` on the `<li>` to the piece's technique (see `CLAUDE.md`); the advanced search on the index page filters by it. The index page design itself is locked, as `CLAUDE.md` describes.
   For a fixed grain over a piece, add `<div class="grain-overlay" aria-hidden="true"></div>` after the canvas. It is a page layer, so it does not build up over time.
4. In `styles.css`, add an `.art-<name>` rule with a background gradient for the card preview, and set that class on the card's `card-art` element.
