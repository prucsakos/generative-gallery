# Gallery rules

## The index page is locked

The design of `index.html` is final. Do not restyle it, restructure it, rename
its classes, or change its header, its search section, its scripts, or the
index rules in `styles.css` (everything from `/* Index page */` down to the
piece page rules). A task that asks to improve the gallery means the pieces,
not the index page.

The only allowed change to `index.html` is adding, or fixing, one card. Copy
this format exactly and append it as the last item of `<ul class="grid">`:

```html
      <li data-patterns="flow field">
        <a class="card" href="pieces/NAME.html">
          <div class="card-art art-NAME"></div>
          <div class="card-body">
            <h2 class="card-title">Title of the Piece</h2>
            <p class="card-meta">One line that describes the piece</p>
          </div>
        </a>
      </li>
```

Do not put a static `<iframe>` inside `.card-art`: `index.html` mounts live
`<iframe class="card-preview">` thumbnails dynamically on scroll for
performance (and still adopts legacy static iframes if present).

The only allowed change to the index rules in `styles.css` is adding the
`.art-NAME` preview gradient for a new card.

The page shows the cards in categories. A script in `index.html` sorts them at
load time, from `data-patterns`. Do not sort or group the cards in the HTML,
and do not add category markup: keep one flat list and append to it.

## Every card needs data-patterns

`data-patterns` on the `<li>` is what the advanced search filters by. Its value
is the technique of the piece as a short lowercase name, with no hyphens. A
piece that combines techniques lists each one, separated by a comma and a
space, for example `data-patterns="boids, marching squares"`.

Reuse an existing name when the technique is already in the gallery:

boids, cellular automaton, circle packing, differential growth, falling sand,
flow field, fractal branching, gravity wells, l system, lissajous,
marching squares, phyllotaxis, reaction diffusion, spirograph,
strange attractor, truchet tiles, voronoi, wave interference

When a task names a pattern, use that name. Add a new name only for a
technique that is not in this list.
