// The Tides Turn the Tiles Where Their Waves Cross in the Teal Dark: a combination of two techniques in the
// gallery, truchet tiles and wave interference. Truchet tiles are square tiles each holding two
// quarter-circle arcs; a tile can lie in one of two turns, a quarter apart, and the arcs of neighbours run
// on into winding threads. Wave interference is what happens where rings of waves from several sources
// overlap: they add, so the water rises where crests meet and stays flat where a crest meets a trough. On
// their own, Truchet tiles are turned at random and wave sources draw only rings. Here four slow sources
// drift about the window and send out circular waves, and every tile reads the sum of the waves at its
// centre. Where the sum is high a tile takes one turn and where it is low, the other, so the tile
// field is cut by the waves into regions of a different weave, and as the waves travel the tiles swing
// through a quarter turn one after another, wavefront by wavefront. A tile is bright where the waves
// reinforce each other and dim along the still lines where they cancel, so the interference pattern
// shows both in the turn of the tiles and in their light.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3737;
  const TILE = 0.034; // tile size as a share of the shorter side
  const SOURCES = 4;
  const WAVELENGTH = 0.27; // in shorter sides
  const SPEED = 0.035; // wave speed, in shorter sides a second
  const LEVELS = 8; // brightness levels
  const TURN_RATE = 2.4; // how fast a tile swings to its new turn, in turns a second

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let short = 1;
  let size = 1;
  let cols = 0;
  let rows = 0;
  let ox = 0;
  let oy = 0;
  let base = null; // the tile's random turn, 0 or 1
  let turn = null; // the tile's current turn, 0 to 1
  let bg = null;
  let veil = null;
  const sources = [];

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function setup(ctx, dims) {
    w = dims.width;
    h = dims.height;
    short = Math.min(w, h);
    unit = Math.max(0.8, short / 800);
    size = short * TILE;
    cols = Math.ceil(w / size) + 1;
    rows = Math.ceil(h / size) + 1;
    ox = (w - cols * size) / 2;
    oy = (h - rows * size) / 2;
    base = new Uint8Array(cols * rows);
    turn = new Float32Array(cols * rows);
    for (let i = 0; i < base.length; i++) base[i] = rng.next() < 0.5 ? 0 : 1;

    sources.length = 0;
    for (let k = 0; k < SOURCES; k++) {
      sources.push({
        cx: rng.range(0.3, 0.7),
        cy: rng.range(0.3, 0.7),
        ax: rng.range(0.16, 0.34),
        ay: rng.range(0.14, 0.3),
        fx: rng.range(0.012, 0.03),
        fy: rng.range(0.012, 0.03),
        px: rng.range(0, TAU),
        py: rng.range(0, TAU),
        phase: rng.range(0, TAU),
      });
    }

    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#071a22');
      g.addColorStop(1, '#030b10');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, short * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(1, 6, 9, 0.7)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    // Place the turns at their starting values so the first frame is not a wave of swinging tiles.
    primed = false;
  }

  let primed = false;
  const sx = new Float32Array(SOURCES);
  const sy = new Float32Array(SOURCES);

  // The sum of the waves at a point, between -1 and 1.
  function field(x, y, t) {
    const k = TAU / (WAVELENGTH * short);
    const speed = SPEED * short;
    let sum = 0;
    for (let s = 0; s < SOURCES; s++) {
      const d = Math.hypot(x - sx[s], y - sy[s]);
      sum += Math.cos(k * d - (TAU / WAVELENGTH) * (speed / short) * t * 1 - sources[s].phase);
    }
    return sum / SOURCES;
  }

  function draw(ctx, dims, dt, time) {
    for (let s = 0; s < SOURCES; s++) {
      const o = sources[s];
      sx[s] = (o.cx + o.ax * Math.sin(time * o.fx * TAU + o.px)) * w;
      sy[s] = (o.cy + o.ay * Math.sin(time * o.fy * TAU + o.py)) * h;
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, dims.width, dims.height);

    const step = Math.min(dt, 0.05) * TURN_RATE;
    const half = size / 2;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.2, size * 0.13);
    const paths = [];
    for (let l = 0; l < LEVELS; l++) paths.push(new Path2D());
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const x = ox + c * size + half;
        const y = oy + r * size + half;
        const f = field(x, y, time);
        const target = base[i] ^ (f > 0 ? 1 : 0);
        if (!primed) turn[i] = target;
        else if (turn[i] < target) turn[i] = Math.min(target, turn[i] + step);
        else if (turn[i] > target) turn[i] = Math.max(target, turn[i] - step);

        // Bright where the waves reinforce each other, dim along the still lines where they cancel.
        // Tiles are grouped into a few brightness levels, so each level is stroked as one path.
        const strength = Math.min(1, Math.abs(f) * 1.7);
        const level = Math.min(LEVELS - 1, Math.floor(Math.pow(strength, 1.3) * LEVELS));
        const th = turn[i] * Math.PI * 0.5;
        const ct = Math.cos(th);
        const st = Math.sin(th);
        // The tile's two arcs are centred on opposite corners; turning the tile turns the corners and the arcs.
        const ccx = (-half) * ct - (-half) * st;
        const ccy = (-half) * st + (-half) * ct;
        const p = paths[level];
        p.moveTo(x + ccx + half * ct, y + ccy + half * st);
        p.arc(x + ccx, y + ccy, half, th, th + Math.PI * 0.5);
        p.moveTo(x - ccx + half * Math.cos(th + Math.PI), y - ccy + half * Math.sin(th + Math.PI));
        p.arc(x - ccx, y - ccy, half, th + Math.PI, th + Math.PI * 1.5);
      }
    }
    for (let l = 0; l < LEVELS; l++) {
      const lit = (l + 0.5) / LEVELS;
      ctx.strokeStyle = 'rgba(' + ((30 + 214 * lit) | 0) + ',' + ((104 + 118 * lit) | 0) + ',' + ((112 + 40 * lit) | 0) + ',' + (0.3 + 0.65 * lit).toFixed(3) + ')';
      ctx.stroke(paths[l]);
    }
    primed = true;
    ctx.drawImage(veil, 0, 0, dims.width, dims.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
