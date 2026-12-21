// The Flock Draws Its Own Green Panes and Every Quarrel Becomes a Gold Edge: two techniques from the gallery, joined. From "The Flock
// Hangs Its Amber and Rose Curtains in the Dark and Lets Them Fade", boids: a flock in which every bird follows three small rules about
// its near neighbours, to steer clear of the close ones, to match their heading and to drift toward their centre. From "The Glass Lets Its
// Cold Blue Panes Drift Apart and One Pane Keeps the Candle", a Voronoi diagram: the window shared out among a set of points, each point
// owning every place nearer to it than to any other. Here the points of the Voronoi diagram are the birds themselves. As they fly and
// the flock gathers and splits, the panes of the diagram are carried along with them, and a pane is coloured by the way its bird is
// heading, from deep green through moss to pale gold. Birds that have fallen into step make panes of one colour, and wide fields of
// green or gold appear where the flock agrees; where two flocks pass each other going opposite ways, the edge between their panes
// burns bright gold, in proportion to how sharply the two headings differ. Neither technique makes this alone: the flock has no
// panes, and the diagram has no one to steer its points.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7878;
  const BIRDS = 96;
  const CYCLE = 270;

  const RAMP = Gallery.createRamp([[16, 44, 38], [34, 100, 84], [92, 140, 78], [176, 164, 82], [232, 206, 132]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let X = null;
  let Y = null;
  let VX = null;
  let VY = null;
  let backdrop = null;
  let vignette = null;
  let phase = 0;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    phase = rng.range(0, TAU);
    X = new Float32Array(BIRDS);
    Y = new Float32Array(BIRDS);
    VX = new Float32Array(BIRDS);
    VY = new Float32Array(BIRDS);
    for (let i = 0; i < BIRDS; i++) {
      X[i] = rng.range(0.05, 0.95) * w;
      Y[i] = rng.range(0.05, 0.95) * h;
      // Two flocks to begin with, going opposite ways, so there is a quarrel to see at once.
      const a = (X[i] < w / 2 ? 0 : Math.PI) + rng.range(-0.9, 0.9);
      const s = rng.range(38, 62) * unit;
      VX[i] = Math.cos(a) * s;
      VY[i] = Math.sin(a) * s;
    }
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#07100e');
      g.addColorStop(1, '#0d1a14');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    vignette = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // The boids rules, as in the flock piece, with a soft push away from the window's edges.
  function fly(dt, time) {
    const sepR = 64 * unit;
    const nearR = 120 * unit;
    const maxS = 70 * unit;
    const minS = 30 * unit;
    const margin = Math.min(w, h) * 0.12;
    for (let i = 0; i < BIRDS; i++) {
      let sx = 0, sy = 0, ax = 0, ay = 0, qx = 0, qy = 0, n = 0;
      for (let j = 0; j < BIRDS; j++) {
        if (j === i) continue;
        const dx = X[j] - X[i];
        const dy = Y[j] - Y[i];
        const d2 = dx * dx + dy * dy;
        if (d2 > nearR * nearR) continue;
        n++;
        ax += VX[j]; ay += VY[j];
        qx += dx; qy += dy;
        if (d2 < sepR * sepR && d2 > 0.01) { const d = Math.sqrt(d2); sx -= dx / d * (sepR - d) / sepR; sy -= dy / d * (sepR - d) / sepR; }
      }
      let fx = 0;
      let fy = 0;
      if (n > 0) {
        fx += (ax / n - VX[i]) * 0.8 + (qx / n) * 0.0;
        fy += (ay / n - VY[i]) * 0.8 + (qy / n) * 0.0;
      }
      fx += sx * 320 * unit;
      fy += sy * 320 * unit;
      if (X[i] < margin) fx += (margin - X[i]) * 1.6;
      if (X[i] > w - margin) fx -= (X[i] - (w - margin)) * 1.6;
      if (Y[i] < margin) fy += (margin - Y[i]) * 1.6;
      if (Y[i] > h - margin) fy -= (Y[i] - (h - margin)) * 1.6;
      // A slow swirl keeps the flocks from settling into one heading for good.
      fx += Math.sin(Y[i] / h * TAU + time * 0.07 + phase) * 9 * unit;
      fy += Math.cos(X[i] / w * TAU - time * 0.06 + phase) * 9 * unit;
      VX[i] += fx * dt;
      VY[i] += fy * dt;
      const s = Math.hypot(VX[i], VY[i]) || 1;
      const c = Gallery.clamp(s, minS, maxS) / s;
      VX[i] *= c;
      VY[i] *= c;
    }
    for (let i = 0; i < BIRDS; i++) {
      X[i] = Gallery.clamp(X[i] + VX[i] * dt, 2, w - 2);
      Y[i] = Gallery.clamp(Y[i] + VY[i] * dt, 2, h - 2);
    }
  }

  // Cut a pane (points with the label of the neighbour across each edge) to the side of the line halfway to bird j that is nearer bird i.
  function clip(px, py, lab, sx, sy, ox, oy, j) {
    const nx = ox - sx;
    const ny = oy - sy;
    const c = (ox * ox + oy * oy - sx * sx - sy * sy) / 2;
    const outP = [];
    const outL = [];
    const n = lab.length;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      const ax = px[i], ay = py[i], bx = px[k], by = py[k];
      const da = nx * ax + ny * ay - c;
      const db = nx * bx + ny * by - c;
      const L = lab[i];
      if (da <= 0) {
        outP.push(ax, ay); outL.push(L);
        if (db > 0) {
          const t = da / (da - db);
          outP.push(ax + (bx - ax) * t, ay + (by - ay) * t); outL.push(j);
        }
      } else if (db <= 0) {
        const t = da / (da - db);
        outP.push(ax + (bx - ax) * t, ay + (by - ay) * t); outL.push(L);
      }
    }
    return [outP, outL];
  }

  function draw(ctx, size, dt, time) {
    fly(Math.min(dt, 0.05), time);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const heading = new Float32Array(BIRDS);
    for (let i = 0; i < BIRDS; i++) heading[i] = Math.atan2(VY[i], VX[i]);
    const edges = [];
    const idx = new Array(BIRDS);
    for (let i = 0; i < BIRDS; i++) {
      const x0 = X[i];
      const y0 = Y[i];
      for (let j = 0; j < BIRDS; j++) idx[j] = j;
      idx.sort(function (a, b) {
        return (X[a] - x0) * (X[a] - x0) + (Y[a] - y0) * (Y[a] - y0) - ((X[b] - x0) * (X[b] - x0) + (Y[b] - y0) * (Y[b] - y0));
      });
      let px = [0, 0, w, 0, w, h, 0, h];
      px = [0, w, w, 0];
      let py = [0, 0, h, h];
      let lab = [-1, -1, -1, -1];
      let reach = Infinity;
      for (let q = 1; q < BIRDS; q++) {
        const j = idx[q];
        const dd = Math.hypot(X[j] - x0, Y[j] - y0);
        if (dd / 2 > reach) break;
        const r = clip(px, py, lab, x0, y0, X[j], Y[j], j);
        const flat = r[0];
        if (flat.length < 6) break;
        // The clip returns interleaved x, y pairs; split them back.
        px = []; py = [];
        for (let k = 0; k < flat.length; k += 2) { px.push(flat[k]); py.push(flat[k + 1]); }
        lab = r[1];
        reach = 0;
        for (let k = 0; k < px.length; k++) reach = Math.max(reach, Math.hypot(px[k] - x0, py[k] - y0));
      }
      const n = px.length;
      if (n < 3) continue;

      // The pane takes its colour from its bird's heading, and is brighter when the bird is quick.
      const a = heading[i];
      const speed = Math.hypot(VX[i], VY[i]) / (70 * unit);
      const t = 0.5 + 0.5 * Math.cos(a - 0.6);
      const idxc = Math.round(Gallery.clamp(t, 0, 1) * 255) * 3;
      const k = 0.6 + 0.5 * Gallery.clamp(speed, 0, 1);
      ctx.fillStyle = 'rgb(' + Math.round(RAMP[idxc] * k) + ',' + Math.round(RAMP[idxc + 1] * k) + ',' + Math.round(RAMP[idxc + 2] * k) + ')';
      ctx.beginPath();
      ctx.moveTo(px[0], py[0]);
      for (let m = 1; m < n; m++) ctx.lineTo(px[m], py[m]);
      ctx.closePath();
      ctx.fill();

      for (let m = 0; m < n; m++) {
        const jn = lab[m];
        if (jn < 0 || jn < i) continue; // each shared edge once
        let diff = Math.abs(heading[jn] - a);
        if (diff > Math.PI) diff = TAU - diff;
        edges.push(px[m], py[m], px[(m + 1) % n], py[(m + 1) % n], diff / Math.PI);
      }
    }

    // The edges: faint where two birds are in step, bright gold where their headings clash.
    for (let e = 0; e < edges.length; e += 5) {
      const q = edges[e + 4];
      ctx.beginPath();
      ctx.moveTo(edges[e], edges[e + 1]);
      ctx.lineTo(edges[e + 2], edges[e + 3]);
      ctx.strokeStyle = 'rgba(236, 206, 120,' + (0.05 + 0.2 * q).toFixed(3) + ')';
      ctx.lineWidth = (2 + 6 * q) * unit;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(248, 226, 160,' + (0.14 + 0.8 * q * q).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.7, (0.7 + 1.1 * q) * unit);
      ctx.stroke();
    }

    // The birds themselves.
    ctx.fillStyle = 'rgba(248, 240, 214, 0.9)';
    ctx.beginPath();
    for (let i = 0; i < BIRDS; i++) {
      ctx.moveTo(X[i] + 1.8 * unit, Y[i]);
      ctx.arc(X[i], Y[i], 1.8 * unit, 0, TAU);
    }
    ctx.fill();
    ctx.drawImage(vignette, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
