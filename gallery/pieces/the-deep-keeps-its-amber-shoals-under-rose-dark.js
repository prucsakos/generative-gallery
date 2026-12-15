// The Deep Keeps Its Amber Shoals Under Rose Dark: marching squares over a noise field, read as
// the deep ocean. A smooth noise field, drifting very slowly through its third dimension, is the
// depth of a sea floor. Marching squares walks the grid and, for each of 17 chosen depths, finds
// in every cell where the field crosses that depth and joins the crossings into line segments:
// together they are the contour lines of the field, like the isobaths on a chart. The lines are
// coloured by depth, wine-dark in the trenches, rose on the slopes, amber on the shoals, over a
// black sea with a soft glow that follows the same field. Marine snow sinks through it.
//
// Every frame is a pure function of `time`.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 3307;
  const LEVELS = 17;
  const LOW = -0.5; // the field's contour range
  const HIGH = 0.58;
  const FIELD_SPEED = 0.028; // how fast the field moves through its third dimension
  const SCALE = 1.7; // field features across the short side of the window

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let cell = 8;
  let cols = 0;
  let rows = 0;
  let field = null;
  let perm = null;
  let vals = null;
  let glow = null;
  let glowCtx = null;
  let glowImage = null;
  let ground = null;
  let veil = null;
  let snow = [];
  let ramp = [];

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function smooth(a, b, v) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function mix(a, b, t) {
    return a + (b - a) * t;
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

  // Smooth value noise in three dimensions, from a seeded lattice of random values.
  function lattice(x, y, z) {
    return vals[perm[(perm[(perm[x & 255] + y) & 255] + z) & 255]];
  }
  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function noise(x, y, z) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const u = fade(x - xi);
    const v = fade(y - yi);
    const t = fade(z - zi);
    const a = mix(mix(lattice(xi, yi, zi), lattice(xi + 1, yi, zi), u), mix(lattice(xi, yi + 1, zi), lattice(xi + 1, yi + 1, zi), u), v);
    const b = mix(mix(lattice(xi, yi, zi + 1), lattice(xi + 1, yi, zi + 1), u), mix(lattice(xi, yi + 1, zi + 1), lattice(xi + 1, yi + 1, zi + 1), u), v);
    return mix(a, b, t);
  }
  function depthAt(x, y, z) {
    return noise(x, y, z) * 0.62 + noise(x * 2.1 + 17, y * 2.1 + 5, z * 1.6) * 0.26 + noise(x * 4.3 + 3, y * 4.3 + 11, z * 2.4) * 0.1;
  }

  // Colour for a depth in 0..1: from near black wine, through rose, to amber.
  const STOPS = [
    [0.0, [92, 22, 52]],
    [0.45, [196, 70, 96]],
    [0.75, [244, 128, 120]],
    [1.0, [255, 190, 96]],
  ];
  function rampAt(t) {
    let k = 1;
    while (k < STOPS.length - 1 && t > STOPS[k][0]) k++;
    const a = STOPS[k - 1];
    const b = STOPS[k];
    const f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
    return [mix(a[1][0], b[1][0], f), mix(a[1][1], b[1][1], f), mix(a[1][2], b[1][2], f)];
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    cell = (thumb ? 12 : 7.5) * unit;
    cols = Math.ceil(w / cell) + 2;
    rows = Math.ceil(h / cell) + 2;
    field = new Float32Array(cols * rows);

    const rng = Gallery.createRandom(seed);
    perm = new Uint8Array(256);
    for (let i = 0; i < 256; i++) perm[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const t = perm[i];
      perm[i] = perm[j];
      perm[j] = t;
    }
    vals = new Float32Array(256);
    for (let i = 0; i < 256; i++) vals[i] = rng.next() * 2 - 1;

    ramp = [];
    for (let i = 0; i < LEVELS; i++) ramp.push(rampAt(i / (LEVELS - 1)));

    const pix = Gallery.createPixelBuffer(cols, rows);
    glow = pix.canvas;
    glowCtx = pix.ctx;
    glowImage = pix.image;

    snow = [];
    for (let i = 0; i < (thumb ? 30 : 140); i++) {
      snow.push({
        x: rng.next(),
        y: rng.next(),
        v: rng.range(0.004, 0.012),
        sway: rng.range(0.004, 0.016),
        f: rng.range(0.2, 0.6),
        p: rng.range(0, TAU),
        r: rng.range(0.5, 1.6) * unit,
        a: rng.range(0.2, 0.6),
      });
    }

    ground = layer(ctx, function (c) {
      c.fillStyle = '#07030a';
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(3, 1, 6, 0.74)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // Marching squares. Corners in cell order tl, tr, br, bl; edges 0 top, 1 right, 2 bottom, 3 left.
  const SEGMENTS = [
    [], [[3, 2]], [[2, 1]], [[3, 1]], [[0, 1]], null, [[0, 2]], [[0, 3]],
    [[0, 3]], [[0, 2]], null, [[0, 1]], [[3, 1]], [[2, 1]], [[3, 2]], [],
  ];

  function edgePoint(edge, level, x0, y0, tl, tr, br, bl, out) {
    let t;
    switch (edge) {
      case 0:
        t = (level - tl) / (tr - tl);
        out.x = x0 + t * cell;
        out.y = y0;
        break;
      case 1:
        t = (level - tr) / (br - tr);
        out.x = x0 + cell;
        out.y = y0 + t * cell;
        break;
      case 2:
        t = (level - bl) / (br - bl);
        out.x = x0 + t * cell;
        out.y = y0 + cell;
        break;
      default:
        t = (level - tl) / (bl - tl);
        out.x = x0;
        out.y = y0 + t * cell;
    }
  }

  const pa = { x: 0, y: 0 };
  const pb = { x: 0, y: 0 };

  // Adds the contour of `level` to the path.
  function contour(path, level) {
    for (let j = 0; j < rows - 1; j++) {
      const y0 = j * cell - cell;
      for (let i = 0; i < cols - 1; i++) {
        const k = j * cols + i;
        const tl = field[k];
        const tr = field[k + 1];
        const bl = field[k + cols];
        const br = field[k + cols + 1];
        const idx = (tl > level ? 8 : 0) | (tr > level ? 4 : 0) | (br > level ? 2 : 0) | (bl > level ? 1 : 0);
        if (idx === 0 || idx === 15) continue;
        const x0 = i * cell - cell;
        let segs = SEGMENTS[idx];
        if (segs === null) {
          // A saddle: the centre decides which corners are joined.
          const centre = (tl + tr + br + bl) * 0.25 > level;
          if (idx === 5) segs = centre ? [[0, 3], [1, 2]] : [[0, 1], [2, 3]];
          else segs = centre ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]];
        }
        for (let s = 0; s < segs.length; s++) {
          edgePoint(segs[s][0], level, x0, y0, tl, tr, br, bl, pa);
          edgePoint(segs[s][1], level, x0, y0, tl, tr, br, bl, pb);
          path.moveTo(pa.x, pa.y);
          path.lineTo(pb.x, pb.y);
        }
      }
    }
  }

  function draw(ctx, size, dt, time) {
    const z = time * FIELD_SPEED;
    const f = (SCALE / Math.min(w, h)) * cell;
    // The field is sampled one cell outside the window on every side. A slow drift across it
    // carries the features sideways as well as through depth.
    const driftX = time * 0.006;
    const driftY = time * -0.004;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        field[j * cols + i] = depthAt((i - 1) * f + driftX, (j - 1) * f + driftY, z);
      }
    }

    // The glow beneath: the field itself as soft colour, brightest on the shoals.
    const data = glowImage.data;
    for (let k = 0; k < field.length; k++) {
      const t = clamp((field[k] - LOW) / (HIGH - LOW), 0, 1);
      const a = smooth(0.25, 1, t) * 0.5;
      const c = rampAt(0.2 + 0.8 * t);
      const o = k * 4;
      data[o] = 7 + (c[0] - 7) * a;
      data[o + 1] = 3 + (c[1] - 3) * a;
      data[o + 2] = 10 + (c[2] - 10) * a;
      data[o + 3] = 255;
    }
    glowCtx.putImageData(glowImage, 0, 0);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    // The glow image has one pixel per grid point; the grid starts one cell outside the window.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(glow, -cell * 1.5, -cell * 1.5, cols * cell, rows * cell);

    // The contour lines, deepest first. Every fourth is a stronger index line.
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let L = 0; L < LEVELS; L++) {
      const level = mix(LOW, HIGH, L / (LEVELS - 1));
      const path = new Path2D();
      contour(path, level);
      const c = ramp[L];
      const major = L % 4 === 0;
      const shoal = L / (LEVELS - 1);
      ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.06 + 0.06 * shoal) + ')';
      ctx.lineWidth = (major ? 6 : 4) * unit;
      ctx.stroke(path);
      ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + ((major ? 0.95 : 0.62) * (0.45 + 0.55 * shoal)) + ')';
      ctx.lineWidth = (major ? 1.7 : 0.95) * unit;
      ctx.stroke(path);
    }

    // Marine snow sinking and swaying.
    ctx.fillStyle = 'rgb(250, 190, 170)';
    for (const p of snow) {
      const y = ((p.y + p.v * time) % 1.06) - 0.03;
      const x = p.x + p.sway * Math.sin(time * p.f + p.p);
      ctx.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(time * 0.8 + p.p));
      ctx.beginPath();
      ctx.arc(x * size.width, y * size.height, p.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 300,
  });
})();
