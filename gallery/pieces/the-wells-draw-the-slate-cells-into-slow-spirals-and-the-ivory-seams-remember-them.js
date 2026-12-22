// The Wells Draw the Slate Cells Into Slow Spirals and the Ivory Seams Remember Them: two techniques from the gallery, joined. From the voronoi
// pieces, a tessellation: scatter points over the window and give every pixel to its nearest point, and the window falls into cells whose
// walls run exactly halfway between neighbours. From the gravity-well pieces, attraction: a point pulled toward a heavy centre falls into an
// orbit around it. Here the points of the tessellation are the bodies that orbit. Three wells wander the window on slow looping paths, and
// every seed is pulled toward them and swings round them, so the cells are dragged into long curved wedges that wind into spirals around each
// well and loosen again when the well moves on. A static voronoi diagram never moves, and orbiting points alone have no cells; together the
// seams between the cells draw the field of the wells. Cells are slate and blue, the seams are ivory, and cells close to a well warm to amber.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7373;
  const CYCLE = 280;
  const SEEDS = 54;
  const WELLS = 3;
  const PIXEL = 5; // size of one grid pixel of the diagram, in window pixels
  const PULL = 6.5e5; // strength of a well
  const SOFT = 0.12; // how soft the core of a well is, as a fraction of the shorter side
  const DRAG = 0.05; // slow loss of speed, per second

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let sx = null;
  let sy = null;
  let vx = null;
  let vy = null;
  let tone = null;
  let wells = [];
  let buffer = null;
  let back = null;
  let front = null;
  const SLATE = [[26, 38, 58], [34, 56, 84], [44, 74, 104], [58, 92, 118], [30, 48, 70]];

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const px = PIXEL * Math.max(1, unit * 0.9);
    gw = Math.ceil(w / px);
    gh = Math.ceil(h / px);
    buffer = Gallery.createPixelBuffer(gw, gh);
    sx = new Float32Array(SEEDS);
    sy = new Float32Array(SEEDS);
    vx = new Float32Array(SEEDS);
    vy = new Float32Array(SEEDS);
    tone = new Uint8Array(SEEDS);
    wells = [];
    for (let k = 0; k < WELLS; k++) {
      wells.push({
        cx: rng.range(0.3, 0.7), cy: rng.range(0.35, 0.65),
        ax: rng.range(0.14, 0.3), ay: rng.range(0.12, 0.26),
        fx: rng.range(0.025, 0.05), fy: rng.range(0.03, 0.055),
        px: rng.range(0, TAU), py: rng.range(0, TAU),
        x: 0, y: 0,
      });
    }
    for (let i = 0; i < SEEDS; i++) {
      sx[i] = rng.range(0, w);
      sy[i] = rng.range(0, h);
      const a = rng.range(0, TAU);
      const s = rng.range(20, 60) * unit;
      vx[i] = Math.cos(a) * s;
      vy[i] = Math.sin(a) * s;
      tone[i] = (rng.next() * SLATE.length) | 0;
    }
    back = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#060a12';
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 4, 8, 0)');
      v.addColorStop(1, 'rgba(2, 4, 8, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(236, 232, 214,' + rng.range(0.02, 0.05) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function moveWells(time) {
    for (let k = 0; k < wells.length; k++) {
      const q = wells[k];
      q.x = (q.cx + q.ax * Math.sin(time * q.fx * TAU + q.px)) * w;
      q.y = (q.cy + q.ay * Math.sin(time * q.fy * TAU + q.py)) * h;
    }
  }

  function stepSeeds(dt) {
    const soft = SOFT * Math.min(w, h);
    const soft2 = soft * soft;
    const pull = PULL * unit * unit * unit;
    const apart = 64 * unit; // seeds push each other away inside this distance, so they never pile up in a well
    const keep = Math.exp(-DRAG * dt);
    for (let i = 0; i < SEEDS; i++) {
      let ax = 0;
      let ay = 0;
      for (let k = 0; k < wells.length; k++) {
        const dx = wells[k].x - sx[i];
        const dy = wells[k].y - sy[i];
        const d2 = dx * dx + dy * dy + soft2;
        const inv = pull / (d2 * Math.sqrt(d2));
        ax += dx * inv;
        ay += dy * inv;
      }
      for (let j = 0; j < SEEDS; j++) {
        if (j === i) continue;
        const dx = sx[i] - sx[j];
        const dy = sy[i] - sy[j];
        const dd = Math.sqrt(dx * dx + dy * dy) + 0.01;
        if (dd < apart) {
          const push = ((apart - dd) / apart) * 260 * unit;
          ax += (dx / dd) * push;
          ay += (dy / dd) * push;
        }
      }
      vx[i] = (vx[i] + ax * dt) * keep;
      vy[i] = (vy[i] + ay * dt) * keep;
      const sp = Math.hypot(vx[i], vy[i]);
      const cap = 110 * unit;
      if (sp > cap) { vx[i] *= cap / sp; vy[i] *= cap / sp; }
      sx[i] += vx[i] * dt;
      sy[i] += vy[i] * dt;
      // Soft walls: a seed that leaves the window is turned back in.
      if (sx[i] < 0) { sx[i] = 0; vx[i] = Math.abs(vx[i]); }
      else if (sx[i] > w) { sx[i] = w; vx[i] = -Math.abs(vx[i]); }
      if (sy[i] < 0) { sy[i] = 0; vy[i] = Math.abs(vy[i]); }
      else if (sy[i] > h) { sy[i] = h; vy[i] = -Math.abs(vy[i]); }
    }
  }

  function paintDiagram() {
    const data = buffer.image.data;
    const cellW = w / gw;
    const cellH = h / gh;
    const reach = Math.min(w, h) * 0.5;
    let p = 0;
    for (let j = 0; j < gh; j++) {
      const y = (j + 0.5) * cellH;
      for (let i = 0; i < gw; i++) {
        const x = (i + 0.5) * cellW;
        let d1 = 1e12;
        let d2 = 1e12;
        let near = 0;
        for (let s = 0; s < SEEDS; s++) {
          const dx = sx[s] - x;
          const dy = sy[s] - y;
          const d = dx * dx + dy * dy;
          if (d < d1) { d2 = d1; d1 = d; near = s; }
          else if (d < d2) d2 = d;
        }
        const r1 = Math.sqrt(d1);
        const gap = Math.sqrt(d2) - r1; // 0 on a seam, larger inside a cell
        const seam = Math.max(0, 1 - gap / (7 * unit));
        // Warmth: how close the cell's seed is to its nearest well.
        let wd = 1e9;
        for (let k = 0; k < wells.length; k++) {
          const dx = wells[k].x - sx[near];
          const dy = wells[k].y - sy[near];
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < wd) wd = d;
        }
        const warm = Math.max(0, 1 - wd / (reach * 0.8));
        const base = SLATE[tone[near]];
        const glow = Math.max(0, 1 - r1 / (reach * 0.22)) * 0.5;
        let r = base[0] * (0.6 + glow) + warm * 70;
        let g = base[1] * (0.6 + glow) + warm * 70;
        let b = base[2] * (0.6 + glow) - warm * 10;
        const e = seam * seam;
        r += (246 - r) * e;
        g += (238 - g) * e;
        b += (214 - b) * e;
        data[p] = r > 255 ? 255 : r < 0 ? 0 : r;
        data[p + 1] = g > 255 ? 255 : g < 0 ? 0 : g;
        data[p + 2] = b > 255 ? 255 : b < 0 ? 0 : b;
        data[p + 3] = 255;
        p += 4;
      }
    }
    buffer.ctx.putImageData(buffer.image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    moveWells(time);
    stepSeeds(d);
    paintDiagram();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    Gallery.drawStretched(ctx, buffer.canvas, size, true);
    // The wells: small soft amber lights.
    for (let k = 0; k < wells.length; k++) {
      const q = wells[k];
      const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 26 * unit);
      g.addColorStop(0, 'rgba(255, 214, 140, 0.9)');
      g.addColorStop(1, 'rgba(255, 170, 80, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(q.x - 26 * unit, q.y - 26 * unit, 52 * unit, 52 * unit);
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
