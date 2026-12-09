// The Orchard Keeps Its Copper Blossom Through the Night: recursive fractal branching,
// read as an orchard in bloom at night, in burgundy and plum with brushed copper.
// Each tree is grown by a rule that divides a trunk into branches, and each branch
// into smaller ones, again and again. Rows of trees stand one behind another across
// the window, from a far row of small, faint trees in the plum haze to a near row of
// large bright ones. Each tree has its own size, lean and spacing, and sways at its
// own pace. Every branch sways slowly on its own rhythm, so the tips move most, and
// the tips carry blossom: small copper and rose points that glow and fade. The sky
// is plum, deepening to burgundy at the ground.
// Drawing every tree every frame is too slow, and a tip moves by under a pixel
// between renewals (at most about 8 pixels a second in the near row), so the
// trees are drawn into offscreen layers renewed on a fixed clock, a few trees each
// frame: the far rows, with the sky, 8 times a second, and the near row 24 times. Far trees also
// branch one level less, since their finest twigs would be under a pixel.
(function () {
  'use strict';

  const DEFAULT_SEED = 4747;
  const SKY_TOP = '#241034';
  const SKY_BOTTOM = '#4a1228';
  const GROUND = '#2a0a1a';
  const HAZE = [74, 18, 40]; // far trees fade toward the sky at the horizon
  const BRANCH_FAR = [150, 92, 76];
  const BRANCH_NEAR = [196, 124, 76];
  const BLOSSOM = [[232, 164, 122], [240, 191, 160], [217, 138, 154], [230, 178, 138]];
  const ROWS = 4;
  const MAX_DEPTH = 6;
  const SWAY_SPEED = 0.2; // radians per second of the wind's phase
  const SWAY_AMOUNT = 0.014; // per depth level, so the tips move furthest
  const TRUNK_NEAR = 0.175; // the near row's trunk length, as a fraction of the window's size
  const TRUNK_FAR = 0.045; // the far row's
  const HORIZON = 0.7; // the far row's base, as a fraction of the height
  const NEAR_BASE = 0.95; // the near row's base
  const BLOSSOM_SIZE = 2.6; // pixels, the radius of blossom on a tree of the old near row
  const FAR_REFRESH = 8; // times a second the far rows are drawn again
  const NEAR_REFRESH = 24; // and the near row

  // Add ?seed=<number> to the URL for a different orchard.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let trees = []; // far rows first, the near row last
  let background = null; // sky and ground, drawn once
  let farLayer = null; // the far rows over the background
  let nearLayer = null; // the near row, over nothing, cropped to where it reaches

  // Plants the orchard: rows from far to near, each tree grown from its own seed.
  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    const unit = Math.min(size.height, size.width * 1.2);
    const small = Math.min(1, unit / 800); // strokes and blossom shrink in small windows, such as card previews
    trees = [];
    let farCount = 0;
    for (let row = 0; row < ROWS; row++) {
      const near = row / (ROWS - 1); // 0 for the far row, 1 for the near row
      const trunk = unit * (TRUNK_FAR + (TRUNK_NEAR - TRUNK_FAR) * Math.pow(near, 1.4));
      const spacing = trunk * (2.4 - 0.4 * near);
      const count = Math.max(2, Math.ceil(size.width / spacing) + 1);
      const step = (size.width + spacing) / count;
      const offset = rng.range(-0.5, 0) * step;
      const baseY = size.height * (HORIZON + (NEAR_BASE - HORIZON) * Math.pow(near, 1.3));
      const haze = 0.45 * (1 - near);
      const colour = function (rgb, alpha) {
        return 'rgba(' + rgb.map(function (v, k) {
          return Math.round(v + (HAZE[k] - v) * haze);
        }).join(', ') + ', ' + alpha + ')';
      };
      const branch = BRANCH_FAR.map(function (v, k) {
        return v + (BRANCH_NEAR[k] - v) * near;
      });
      const blossom = BLOSSOM.map(function (rgb) {
        return colour(rgb, 1);
      });
      for (let i = 0; i < count; i++) {
        const nodes = Gallery.growBranchTree(rng, {
          maxDepth: near < 0.5 ? MAX_DEPTH - 1 : MAX_DEPTH,
          threeWayChance: 0.2,
          spreadMin: 0.34,
          spreadMax: 0.6,
          lengthMin: 0.62,
          lengthMax: 0.78,
          trunkLength: 1,
          trunkWidth: 1,
          widthRatio: 0.66,
        });
        const grow = rng.range(0.82, 1.18);
        const tips = [];
        for (let n = 0; n < nodes.length; n++) {
          if (nodes[n].tip) tips.push(n);
        }
        trees.push({
          nodes: nodes,
          tips: tips,
          x: offset + (i + 0.5 + rng.range(-0.3, 0.3)) * step,
          y: baseY + rng.range(-0.01, 0.01) * size.height,
          trunk: trunk * grow,
          width: (1.2 + 3.2 * near) * grow * small,
          lean: rng.range(-0.07, 0.07),
          sway: rng.range(0.85, 1.15), // this tree's pace in the wind
          stroke: colour(branch, (0.45 + 0.5 * near).toFixed(3)),
          blossom: blossom,
          radius: BLOSSOM_SIZE * (0.55 + 0.65 * near) * Math.sqrt(grow) * small,
          glow: 0.6 + 0.4 * near, // far blossom is fainter
          ends: new Float32Array(nodes.length * 2),
          starts: new Float32Array(nodes.length * 2),
          headings: new Float32Array(nodes.length),
        });
      }
      if (row === ROWS - 2) farCount = trees.length;
    }

    // The near row reaches no higher than its tallest crown, so its layer starts there.
    let top = size.height;
    for (let i = farCount; i < trees.length; i++) {
      top = Math.min(top, trees[i].y - trees[i].trunk * 4 - 3 * trees[i].radius);
    }
    top = Math.max(0, Math.floor(top));

    background = fitCanvas(background, ctx, size, 0);
    paintBackground(background.getContext('2d'), size);
    farLayer = fitLayer(farLayer, ctx, size, 0, FAR_REFRESH, 0, farCount, true);
    nearLayer = fitLayer(nearLayer, ctx, size, top, NEAR_REFRESH, farCount, trees.length, false);
  }

  // An offscreen canvas as wide as the window's canvas, from window height `top`
  // down to the bottom, drawn in window units.
  function fitCanvas(canvas, ctx, size, top) {
    canvas = canvas || document.createElement('canvas');
    const density = ctx.canvas.width / size.width;
    canvas.width = ctx.canvas.width;
    canvas.height = Math.max(1, Math.round((size.height - top) * density));
    canvas.getContext('2d').setTransform(density, 0, 0, density, 0, -top * density);
    return canvas;
  }

  // A layer of trees [from, to), renewed `rate` times a second, starting from the
  // background if `opaque`, else from clear. It has two canvases: front, last
  // finished and shown, and back, being drawn for the next tick; `built` counts
  // the trees drawn into back, or is -1 before its start.
  function fitLayer(layer, ctx, size, top, rate, from, to, opaque) {
    layer = layer || {};
    layer.opaque = opaque;
    layer.front = fitCanvas(layer.front, ctx, size, top);
    layer.back = fitCanvas(layer.back, ctx, size, top);
    layer.top = top;
    layer.rate = rate;
    layer.from = from;
    layer.to = to;
    layer.shown = -Infinity;
    layer.built = -1;
    return layer;
  }

  // The plum sky, then the ground from a hazy horizon down to burgundy, with a
  // soft mist along the far rows.
  function paintBackground(c, size) {
    const horizon = size.height * (HORIZON - 0.01);
    Gallery.fillLinearSky(c, size, SKY_TOP, SKY_BOTTOM);
    const ground = c.createLinearGradient(0, horizon, 0, size.height);
    ground.addColorStop(0, 'rgba(42, 10, 26, 0.35)');
    ground.addColorStop(0.5, GROUND);
    ground.addColorStop(1, GROUND);
    c.fillStyle = ground;
    c.fillRect(0, horizon, size.width, size.height - horizon);
    const top = horizon - size.height * 0.1;
    const bottom = horizon + size.height * 0.08;
    const mist = c.createLinearGradient(0, top, 0, bottom);
    mist.addColorStop(0, 'rgba(110, 40, 70, 0)');
    mist.addColorStop(0.6, 'rgba(110, 40, 70, 0.22)');
    mist.addColorStop(1, 'rgba(110, 40, 70, 0)');
    c.fillStyle = mist;
    c.fillRect(0, top, size.width, bottom - top);
  }

  // Places every branch of a tree at a time: each starts where its parent ends, and
  // turns with its parent, plus a slow sway of its own that grows with depth.
  function placeTree(tree, time) {
    const nodes = tree.nodes;
    const wind = time * SWAY_SPEED * tree.sway;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      let sx;
      let sy;
      let heading;
      if (n.parent < 0) {
        sx = tree.x;
        sy = tree.y;
        heading = -Math.PI / 2 + n.angle + tree.lean;
      } else {
        sx = tree.ends[n.parent * 2];
        sy = tree.ends[n.parent * 2 + 1];
        heading = tree.headings[n.parent] + n.angle;
      }
      heading += Math.sin(wind + n.phase) * SWAY_AMOUNT * n.depth;
      const length = n.length * tree.trunk;
      tree.starts[i * 2] = sx;
      tree.starts[i * 2 + 1] = sy;
      tree.headings[i] = heading;
      tree.ends[i * 2] = sx + Math.cos(heading) * length;
      tree.ends[i * 2 + 1] = sy + Math.sin(heading) * length;
    }
  }

  // Draws a tree placed at `time`: its branches one path per depth, since a depth
  // shares one width, then blossom at the tips.
  function drawTree(c, tree, time) {
    placeTree(tree, time);
    const nodes = tree.nodes;
    c.lineCap = 'round';
    c.strokeStyle = tree.stroke;
    for (let depth = 0; depth <= MAX_DEPTH; depth++) {
      c.lineWidth = Math.max(0.5, tree.width * Math.pow(0.66, depth));
      c.beginPath();
      for (let i = 0; i < nodes.length; i++) {
        if (nodes[i].depth !== depth) continue;
        c.moveTo(tree.starts[i * 2], tree.starts[i * 2 + 1]);
        c.lineTo(tree.ends[i * 2], tree.ends[i * 2 + 1]);
      }
      c.stroke();
    }

    // Blossom at the tips: a faint halo and a bright point, each glowing on its own phase.
    const radius = tree.radius;
    for (let k = 0; k < tree.tips.length; k++) {
      const i = tree.tips[k];
      const phase = nodes[i].phase;
      const glow = 0.55 + 0.45 * Math.sin(time * 0.5 + phase);
      const x = tree.ends[i * 2];
      const y = tree.ends[i * 2 + 1];
      c.fillStyle = tree.blossom[Math.floor(phase * 3) % BLOSSOM.length];
      c.globalAlpha = 0.16 * glow * tree.glow;
      c.beginPath();
      c.arc(x, y, radius * 3, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = (0.5 + 0.45 * glow) * tree.glow;
      c.beginPath();
      c.arc(x, y, radius, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  // Draws the layer's trees up to `to` into its back canvas, as they stand at
  // `time`, after starting it: the far layer from the background, the near
  // layer from clear.
  function buildBack(ctx, layer, size, to, time) {
    const c = layer.back.getContext('2d');
    if (layer.built < 0) {
      if (layer.opaque) {
        c.drawImage(background, 0, 0, size.width, size.height);
      } else {
        c.clearRect(0, layer.top, size.width, size.height - layer.top);
      }
      layer.built = layer.from;
    }
    if (layer.built >= to) return;
    for (; layer.built < to; layer.built++) {
      drawTree(c, trees[layer.built], time);
    }
    // The browser may hold a canvas's drawing back until the canvas is used, which
    // would put a whole tick's work into the frame that shows it. Using one pixel
    // of it now makes the browser draw this frame's share in this frame. The pixel
    // lands in the corner that the far layer covers a moment later.
    ctx.drawImage(layer.back, 0, 0, 1, 1, 0, 0, 1, 1);
  }

  // Brings a layer to `time`. Its canvas for tick k shows the trees at time
  // k / rate and is shown from that time on, so what is seen does not depend on
  // the frame rate. While tick k is shown, tick k + 1 is drawn a share at a time,
  // in step with the clock.
  function updateLayer(ctx, layer, size, time) {
    const tick = Math.floor(time * layer.rate);
    if (tick > layer.shown) {
      // Finish this tick's canvas (all of it, after a jump), and show it.
      if (tick > layer.shown + 1) layer.built = -1;
      buildBack(ctx, layer, size, layer.to, tick / layer.rate);
      const done = layer.back;
      layer.back = layer.front;
      layer.front = done;
      layer.shown = tick;
      layer.built = -1;
    }
    const share = time * layer.rate - tick;
    const due = layer.from + Math.ceil(share * (layer.to - layer.from));
    buildBack(ctx, layer, size, Math.min(layer.to, due), (tick + 1) / layer.rate);
  }

  function draw(ctx, size, dt, time) {
    updateLayer(ctx, farLayer, size, time);
    updateLayer(ctx, nearLayer, size, time);
    ctx.drawImage(farLayer.front, 0, 0, size.width, size.height);
    const top = nearLayer.top;
    ctx.drawImage(nearLayer.front, 0, top, size.width, size.height - top);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
