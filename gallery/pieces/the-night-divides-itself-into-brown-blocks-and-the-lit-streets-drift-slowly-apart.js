// The Night Divides Itself Into Brown Blocks and the Lit Streets Drift Slowly Apart: a Voronoi diagram that slowly shifts, read as a city seen from
// above at night, in warm earth tones. Scatter points over the window and give every pixel to its nearest point, and the window falls into cells
// whose walls run exactly halfway between neighbouring points. Here each cell is a city block and each wall is a street. The points drift very
// slowly, each on its own small looping path, so the blocks swell, shrink and slide past one another, and streets lengthen, bend and
// vanish where a block is squeezed out. Blocks are umber, sienna and ochre, a little lighter toward their centres where a courtyard glows; streets
// are a thin gold that brightens where the blocks are small and the city is dense. Nothing is drawn but the diagram: the city is only its walls.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6464;
  const CYCLE = 260;
  const SEEDS = 96;
  const PIXEL = 5; // size of one pixel of the diagram, in window pixels

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let bx = null;
  let by = null;
  let ax = null;
  let ay = null;
  let fx = null;
  let fy = null;
  let px = null;
  let py = null;
  let sx = null;
  let sy = null;
  let tone = null;
  let lit = null;
  let density = null;
  let buffer = null;
  let back = null;
  let front = null;
  const EARTH = [[52, 30, 20], [70, 40, 24], [88, 52, 30], [62, 38, 30], [96, 66, 38], [46, 30, 26], [78, 46, 34]];

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const step = PIXEL * Math.max(1, unit * 0.9);
    gw = Math.ceil(w / step);
    gh = Math.ceil(h / step);
    buffer = Gallery.createPixelBuffer(gw, gh);
    bx = new Float32Array(SEEDS); by = new Float32Array(SEEDS);
    ax = new Float32Array(SEEDS); ay = new Float32Array(SEEDS);
    fx = new Float32Array(SEEDS); fy = new Float32Array(SEEDS);
    px = new Float32Array(SEEDS); py = new Float32Array(SEEDS);
    sx = new Float32Array(SEEDS); sy = new Float32Array(SEEDS);
    tone = new Uint8Array(SEEDS);
    lit = new Float32Array(SEEDS);
    density = new Float32Array(SEEDS);
    // Seeds on a loose, jittered grid, so blocks are fairly even. Smaller blocks toward the middle: a denser centre.
    const cols = Math.round(Math.sqrt((SEEDS * w) / h));
    const rows = Math.ceil(SEEDS / cols);
    for (let i = 0; i < SEEDS; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      bx[i] = ((c + 0.5 + rng.range(-0.38, 0.38)) / cols) * w;
      by[i] = ((r + 0.5 + rng.range(-0.38, 0.38)) / rows) * h;
      ax[i] = rng.range(0.4, 1.0) * (w / cols) * 0.55;
      ay[i] = rng.range(0.4, 1.0) * (h / rows) * 0.55;
      fx[i] = rng.range(0.012, 0.03);
      fy[i] = rng.range(0.012, 0.03);
      px[i] = rng.range(0, TAU);
      py[i] = rng.range(0, TAU);
      tone[i] = (rng.next() * EARTH.length) | 0;
      lit[i] = rng.range(0.7, 1.35);
    }
    back = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#0b0705';
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(6, 3, 1, 0)');
      v.addColorStop(1, 'rgba(6, 3, 1, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 226, 170,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function moveSeeds(time) {
    for (let i = 0; i < SEEDS; i++) {
      sx[i] = bx[i] + ax[i] * Math.sin(time * fx[i] * TAU + px[i]);
      sy[i] = by[i] + ay[i] * Math.sin(time * fy[i] * TAU + py[i]);
    }
  }

  function paintDiagram() {
    const data = buffer.image.data;
    const cellW = w / gw;
    const cellH = h / gh;
    const courtyard = Math.min(w, h) * 0.05;
    const streetW = 5.5 * unit;
    let p = 0;
    for (let j = 0; j < gh; j++) {
      const y = (j + 0.5) * cellH;
      for (let i = 0; i < gw; i++) {
        const x = (i + 0.5) * cellW;
        let d1 = 1e12;
        let d2 = 1e12;
        let near = 0;
        let second = 0;
        for (let s = 0; s < SEEDS; s++) {
          const dx = sx[s] - x;
          const dy = sy[s] - y;
          const d = dx * dx + dy * dy;
          if (d < d1) { d2 = d1; second = near; d1 = d; near = s; }
          else if (d < d2) { d2 = d; second = s; }
        }
        const r1 = Math.sqrt(d1);
        // Exact distance from this pixel to the wall between its two nearest seeds.
        const sepX = sx[near] - sx[second];
        const sepY = sy[near] - sy[second];
        const gap = (d2 - d1) / (2 * (Math.sqrt(sepX * sepX + sepY * sepY) + 0.001));
        const street = Math.max(0, 1 - gap / streetW);
        const base = EARTH[tone[near]];
        const glow = Math.max(0, 1 - r1 / courtyard) * 0.6;
        const k = lit[near] * (0.7 + glow);
        let r = base[0] * k;
        let g = base[1] * k;
        let b = base[2] * k;
        const e = street * street;
        // Streets: a thin gold line, a little brighter toward the middle of the window where the city is dense.
        const mid = 1 - Math.min(1, Math.hypot(x - w / 2, y - h / 2) / (Math.hypot(w, h) * 0.5));
        const lamp = 0.55 + 0.6 * mid;
        r += (246 * lamp - r) * e;
        g += (176 * lamp - g) * e;
        b += (84 * lamp - b) * e;
        data[p] = r > 255 ? 255 : r;
        data[p + 1] = g > 255 ? 255 : g;
        data[p + 2] = b > 255 ? 255 : b;
        data[p + 3] = 255;
        p += 4;
      }
    }
    buffer.ctx.putImageData(buffer.image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    moveSeeds(time);
    paintDiagram();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    Gallery.drawStretched(ctx, buffer.canvas, size, true);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
