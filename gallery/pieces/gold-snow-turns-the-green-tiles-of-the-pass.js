// Gold Snow Turns the Green Tiles of the Pass: Truchet tiles that rotate in ripples, read as snow
// falling on a mountain pass, in muted greens and gold. The mountainside is a floor of square tiles,
// each holding two quarter-circle arcs, so neighbouring arcs run on into winding threads like the
// paths and tree-lines of a hillside, in muted greens that lighten toward the ridge. The ridge dips
// in a pass, and above it hangs the dark sky. Snow falls through the sky in drifting flecks of pale
// gold, and where a flake lands on the mountain it sends out a small quick ring. As a ring passes
// under a tile, the tile turns a quarter and keeps its new turn, and flashes gold before it settles
// back to green, so the slope is rewritten and sparkles wherever the snow falls.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8123;
  const TILE_FRACTION = 0.05; // tile size as a fraction of the shorter side
  const FLAKES = 150; // flakes in the sky
  const LANDING_FLAKES = 26; // how many of them open a ring where they land; the rest are only snow
  const FALL = [14, 34]; // pixels per second a flake falls, slowest and fastest
  const RING_SPEED = 120; // pixels per second a ring widens
  const RING_LIFE = 1.7; // seconds a ring keeps turning tiles
  const MAX_RINGS = 12;
  const COOL = 2.2; // how quickly a lit tile cools, per second
  const SKY_TOP = '#0b110e';
  const SKY_LOW = '#1a251d';
  const GREEN_DARK = [30, 52, 38];
  const GREEN_LIGHT = [112, 142, 100];
  const GOLD = [236, 200, 106];

  // Add ?seed=<number> to the URL for a different fall of snow.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const ridgeNoise = Gallery.createLayeredNoise(random, 3);

  let tiles = [];
  let tileSize = 1;
  let flakes = [];
  let rings = [];
  let ridgeY = null; // a function of x
  let last = 0;

  function setup(ctx, size) {
    const layout = Gallery.createTruchetTiles(seed, size, TILE_FRACTION);
    tileSize = layout.tileSize;
    // The ridge, with a broad dip in it for the pass.
    ridgeY = function (x) {
      const dip = Math.exp(-Math.pow((x / size.width - 0.56) / 0.13, 2));
      return size.height * (0.34 + 0.2 * dip) - size.height * 0.1 * (ridgeNoise(x * 0.0021, 4) - 0.5);
    };
    tiles = [];
    for (const t of layout.tiles) {
      const ridge = ridgeY(t.cx);
      if (t.cy < ridge) continue; // above the ridge is sky
      t.turns = 0;
      t.angle = t.base;
      t.glow = 0;
      // How far down the slope the tile lies, from the ridge to the foot of the window.
      t.depth = Math.min(1, (t.cy - ridge) / Math.max(1, size.height - ridge));
      tiles.push(t);
    }
    flakes = [];
    const rng = Gallery.createRandom(seed + 2);
    for (let i = 0; i < FLAKES; i++) {
      flakes.push({ x: rng.range(0, size.width), y: rng.range(0, size.height * 0.6), fall: rng.range(FALL[0], FALL[1]), sway: rng.range(0, TAU), size: rng.range(0.8, 2.1), lands: i < LANDING_FLAKES });
    }
    rings = [];
    last = 0;
  }

  function rgb(c) {
    return 'rgb(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ')';
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_LOW);

    // Snow falls through the sky; where a flake reaches the slope it opens a ring and starts again.
    ctx.fillStyle = 'rgba(236, 214, 150, 0.75)';
    for (const f of flakes) {
      f.y += f.fall * dt;
      const x = f.x + Math.sin(time * 0.3 + f.sway) * 10;
      if (f.y >= ridgeY(x)) {
        if (f.lands && rings.length < MAX_RINGS) rings.push({ x: x, y: f.y + tileSize * random.range(0.4, 3), born: time });
        f.y = -4;
        f.x = random.range(0, size.width);
        continue;
      }
      ctx.beginPath();
      ctx.arc(x, f.y, f.size, 0, TAU);
      ctx.fill();
    }
    rings = rings.filter(function (r) {
      return time - r.born < RING_LIFE;
    });

    // A tile turns, and flashes, as a ring's edge passes over it.
    const cool = Math.exp(-COOL * dt);
    const ease = Math.min(1, dt * 5);
    for (const t of tiles) {
      t.glow *= cool;
      for (const r of rings) {
        const dist = Math.hypot(t.cx - r.x, t.cy - r.y);
        const now = (time - r.born) * RING_SPEED;
        const before = (last - r.born) * RING_SPEED;
        if (dist > before && dist <= now) {
          t.turns += 1;
          t.glow = 0.9;
        }
      }
      t.angle += (t.base + t.turns - t.angle) * ease;
    }
    last = time;

    const half = tileSize / 2;
    ctx.lineCap = 'round';
    for (const t of tiles) {
      // Lighter green near the ridge, darker toward the foot, flashing gold when it has just turned.
      const rest = Gallery.mix(GREEN_LIGHT, GREEN_DARK, Math.min(1, t.depth * 1.6));
      const colour = rgb(Gallery.mix(rest, GOLD, t.glow));
      ctx.save();
      ctx.translate(t.cx, t.cy);
      ctx.rotate(t.angle * (Math.PI / 2));
      if (t.glow > 0.05) {
        ctx.strokeStyle = colour;
        ctx.globalAlpha = 0.18 * t.glow;
        ctx.lineWidth = tileSize * 0.34;
        Gallery.strokeTruchetArcs(ctx, half);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = colour;
      ctx.lineWidth = tileSize * (0.11 + 0.05 * t.glow);
      Gallery.strokeTruchetArcs(ctx, half);
      ctx.restore();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
