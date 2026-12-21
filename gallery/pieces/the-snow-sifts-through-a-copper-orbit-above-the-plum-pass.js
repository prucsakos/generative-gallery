// The Snow Sifts Through a Copper Orbit Above the Plum Pass: a strange attractor drawn point by point, read
// as snow falling on a mountain pass, in burgundy and plum with brushed copper. A strange attractor is the
// shape a very simple rule traces when it is applied to its own answer again and again: here the Clifford
// map, which turns a point (x, y) into the point (sin(a*y) + c*cos(a*x), sin(b*x) + d*cos(b*y)). The point
// never settles and never repeats, yet it stays inside a delicate, fixed shape. Forty-eight walkers run the
// rule, and every point they land on is counted in a grid of cells; the more often a cell is visited the
// brighter it is drawn, so the shape appears as a drift of fine dust or snow, thick where the orbit lingers
// and thin where it passes quickly. The counts fade as time goes by, and the four numbers a, b, c and d
// are moved very slowly, so the whole drift of snow slowly changes its shape. Colour follows the count: faint
// plum, then burgundy, then brushed copper where the snow lies deepest. Three ridges of the pass are drawn
// across the foot of the window in darker and darker plum.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3030;
  const CELLS = 220000; // cells in the grid, in the shape of the window
  const WALKERS = 48;
  const POINTS_PER_FRAME = 900; // points each walker lays down every frame
  const FADE_PER_SECOND = 0.7; // share of the counts left after one second
  const RANGE_X = 2.7; // the attractor spans about -RANGE..RANGE
  const RANGE_Y = 2.7;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let density = null;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let bg = null;
  let ridges = null;
  let top = 1; // the brightest count, smoothed
  const wx = new Float64Array(WALKERS);
  const wy = new Float64Array(WALKERS);

  // The colour ramp from faint to dense: plum, burgundy, copper, pale copper.
  const STOPS = [
    [0.0, 30, 10, 38],
    [0.22, 84, 26, 88],
    [0.5, 148, 34, 66],
    [0.76, 212, 122, 74],
    [1.0, 250, 214, 170],
  ];
  const RAMP = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
    const a = STOPS[k];
    const b = STOPS[k + 1];
    const f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
    RAMP[i * 3] = a[1] + (b[1] - a[1]) * f;
    RAMP[i * 3 + 1] = a[2] + (b[2] - a[2]) * f;
    RAMP[i * 3 + 2] = a[3] + (b[3] - a[3]) * f;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // A ridge line by midpoint displacement: a rough mountain profile.
  function ridgeLine(count, roughness) {
    let pts = [rng.range(0.3, 0.7), rng.range(0.3, 0.7)];
    let spread = 0.5;
    while (pts.length < count) {
      const next = [];
      for (let i = 0; i < pts.length - 1; i++) {
        next.push(pts[i]);
        next.push((pts[i] + pts[i + 1]) / 2 + (rng.next() - 0.5) * spread);
      }
      next.push(pts[pts.length - 1]);
      pts = next;
      spread *= roughness;
    }
    return pts;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const grid = Gallery.gridForBudget(CELLS, size, 24);
    gw = grid.width;
    gh = grid.height;
    density = new Float32Array(gw * gh);
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    top = 1;
    for (let i = 0; i < WALKERS; i++) {
      wx[i] = rng.range(-1, 1);
      wy[i] = rng.range(-1, 1);
    }

    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b0511');
      g.addColorStop(0.6, '#1a0a1c');
      g.addColorStop(1, '#2a0f22');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });

    // Three ridges of the pass, the far one lightest and the near one darkest.
    ridges = layer(ctx, function (c) {
      const layers = [
        { base: 0.8, amp: 0.2, rough: 0.55, col: '#2c1030', rim: 'rgba(214, 138, 82, 0.35)' },
        { base: 0.88, amp: 0.16, rough: 0.52, col: '#1c0a22', rim: 'rgba(214, 138, 82, 0.22)' },
        { base: 0.96, amp: 0.12, rough: 0.5, col: '#0d0510', rim: 'rgba(214, 138, 82, 0.12)' },
      ];
      for (const l of layers) {
        const line = ridgeLine(129, l.rough);
        c.beginPath();
        c.moveTo(0, h);
        for (let i = 0; i < line.length; i++) {
          const x = (i / (line.length - 1)) * w;
          const y = h * (l.base - (line[i] - 0.5) * l.amp * 1.4);
          c.lineTo(x, y);
        }
        c.lineTo(w, h);
        c.closePath();
        c.fillStyle = l.col;
        c.fill();
        c.beginPath();
        for (let i = 0; i < line.length; i++) {
          const x = (i / (line.length - 1)) * w;
          const y = h * (l.base - (line[i] - 0.5) * l.amp * 1.4);
          if (i === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.strokeStyle = l.rim;
        c.lineWidth = Math.max(1, 1.2 * unit);
        c.stroke();
      }
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(6, 2, 10, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function frame(ctx, size, dt, time) {
    // The four numbers of the map, moved very slowly so the drift of snow changes its shape.
    const a = -1.4 + 0.12 * Math.sin(time * 0.045) + 0.05 * Math.sin(time * 0.11);
    const b = 1.6 + 0.1 * Math.sin(time * 0.037 + 1.3);
    const c = 1.0 + 0.1 * Math.sin(time * 0.052 + 2.1);
    const d = 0.7 + 0.12 * Math.sin(time * 0.041 + 0.6);

    // The counts fade.
    const keep = Math.pow(FADE_PER_SECOND, Math.min(dt, 0.1));
    for (let i = 0; i < density.length; i++) density[i] *= keep;

    // Each walker applies the map to its own answer, and every point it lands on is counted.
    const sx = gw / (2 * RANGE_X);
    const sy = gh / (2 * RANGE_Y);
    for (let k = 0; k < WALKERS; k++) {
      let x = wx[k];
      let y = wy[k];
      for (let n = 0; n < POINTS_PER_FRAME; n++) {
        const nx = Math.sin(a * y) + c * Math.cos(a * x);
        const ny = Math.sin(b * x) + d * Math.cos(b * y);
        x = nx;
        y = ny;
        const ix = Math.floor((x + RANGE_X) * sx);
        const iy = Math.floor((y + RANGE_Y) * sy);
        if (ix >= 0 && ix < gw && iy >= 0 && iy < gh) density[iy * gw + ix] += 1;
      }
      wx[k] = x;
      wy[k] = y;
    }

    // The brightest count, smoothed, sets the scale of the colour.
    let peak = 1;
    for (let i = 0; i < density.length; i++) if (density[i] > peak) peak = density[i];
    top += (peak - top) * 0.05;
    const norm = 1 / Math.log(1 + top * 0.5);

    const data = image.data;
    for (let i = 0; i < density.length; i++) {
      const v = density[i];
      const o = i * 4;
      if (v < 0.05) {
        data[o + 3] = 0;
        continue;
      }
      const t = Math.min(1, Math.log(1 + v * 0.5) * norm);
      const idx = ((t * 255) | 0) * 3;
      data[o] = RAMP[idx];
      data[o + 1] = RAMP[idx + 1];
      data[o + 2] = RAMP[idx + 2];
      data[o + 3] = Math.min(255, t * 420);
    }
    offCtx.putImageData(image, 0, 0);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    ctx.drawImage(ridges, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    setup: setup,
    draw: frame,
  });
})();
