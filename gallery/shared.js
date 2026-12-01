// Shared helpers for the gallery. Plain script, no modules, no build step.
// Everything is exposed on one global, `Gallery`, which each piece reads.
(function (global) {
  'use strict';

  // mulberry32: a small seeded PRNG. The same seed always gives the same
  // sequence, so a piece looks identical on every visit.
  function createRandom(seed) {
    let state = seed >>> 0;

    function next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    return {
      next: next,
      range: function (min, max) {
        return min + (max - min) * next();
      },
      pick: function (items) {
        return items[Math.floor(next() * items.length)];
      },
    };
  }

  // Hand-picked colour sets. Each is ordered from light to dark or from
  // warm to cool so a piece can index into it in a predictable way.
  const palettes = {
    dusk: ['#f2c4a0', '#e8877a', '#9d7bb0', '#5f8fb8', '#8fd0c4'],
    ember: ['#ffd27f', '#ff9a3c', '#e4572e', '#8c2f39', '#2b1d2e'],
    moss: ['#d8e3c0', '#a3c585', '#6f9f7a', '#3d6b5c', '#1f3b3a'],
    ink: ['#e9e6dd', '#b9b4a8', '#7d7a72', '#4b4a46', '#c7a86b'],
    neon: ['#ff2e88', '#00f0ff', '#b6ff3b', '#9d4dff', '#ffb000'],
    pastel: ['#c7e0b9', '#e9d7a3', '#e7c2b8', '#b9d2d6', '#d4c4e0'],
    dune: ['#e8c9a0', '#d9b8a0', '#c9d4c0', '#b8c8d4', '#d8c6e0'],
    indigo: ['#16304f', '#1f4068', '#2a5485', '#3c6e9f', '#5b8bb8'],
    forest: ['#e8b56b', '#d9a25f', '#c8674a', '#8c4a32', '#6b5a3a'],
    sunset: ['#4e2a80', '#9a4a8c', '#e0607a', '#ffa050'],
  };

  // Runs `setup(ctx, size)` once and again after every resize, then
  // `draw(ctx, size, dt, time)` on each animation frame. `size` is in CSS
  // pixels; the context is already scaled for the device pixel ratio.
  // `dt` is seconds since the last frame (capped, so a background tab does
  // not jump), and `time` is seconds since the page loaded.
  // Returns a `stop` function that ends the loop.
  //
  // Every piece fades in when it starts. A piece that has a natural end can ask for
  // a gentle restart by giving either of two options. `cycle` is a number of
  // seconds: once that much time has passed since the start, the piece fades out,
  // runs `setup` again from its seed, and fades back in. `done` is a function
  // that returns true when the piece has finished, for example when a crystal has
  // reached the window's edge or a pile of sand is full; it does the same. The
  // piece's `time` counts from zero at each restart. Neither option is needed for
  // a piece that never ends.
  //
  // Set by animate, so the piece page's keys can pause and resume the loop.
  let activeLoop = null;

  function animate(options) {
    const canvas = options.canvas;
    const ctx = canvas.getContext('2d');
    let size = null;
    let last = null;
    let frameId = 0;
    let running = false;

    // The loop runs only when none of these three reasons to wait holds.
    let userPaused = false; // the pause key
    let hidden = !!(global.document && global.document.hidden); // the tab is hidden
    let offscreen = false; // the canvas is scrolled out of view
    let pausedAt = null; // when the loop last stopped
    let offset = 0; // milliseconds spent paused, so a piece's clock does not jump

    // The piece's life: it fades in, runs, and, if it has an end, fades out and restarts.
    const FADE_MS = 2500;
    let phase = 'in'; // 'in', 'run' or 'out'
    let phaseStart = null; // the clock when the phase began, in milliseconds
    let epoch = 0; // the clock at the last restart, so a piece's time counts from its start

    function now() {
      return (global.performance || Date).now();
    }

    function fit() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size = { width: rect.width, height: rect.height };
      options.setup(ctx, size);
    }

    // The fade is the canvas's opacity, so no piece needs to draw it.
    function showOpacity(value) {
      if (canvas.style) canvas.style.opacity = String(value);
    }

    // True when the piece has reached its end and should fade out and restart.
    function isFinished(time) {
      if (options.cycle && time >= options.cycle) return true;
      return !!(options.done && options.done());
    }

    function frame(stamp) {
      const clock = stamp - offset;
      const dt = last === null ? 0 : Math.min((stamp - last) / 1000, 0.1);
      last = stamp;
      if (phaseStart === null) phaseStart = clock;

      let opacity = 1;
      if (phase === 'in') {
        opacity = Math.min(1, (clock - phaseStart) / FADE_MS);
        if (opacity >= 1) phase = 'run';
      } else if (phase === 'out') {
        opacity = Math.max(0, 1 - (clock - phaseStart) / FADE_MS);
        if (opacity <= 0) {
          // Fully faded: start the piece again from its seed, and fade it back in.
          epoch = clock;
          fit();
          phase = 'in';
          phaseStart = clock;
          opacity = 0;
        }
      }

      const time = (clock - epoch) / 1000;
      options.draw(ctx, size, dt, time);
      if (phase === 'run' && isFinished(time)) {
        phase = 'out';
        phaseStart = clock;
      }
      showOpacity(opacity);
      frameId = global.requestAnimationFrame(frame);
    }

    function resume() {
      if (running) return;
      running = true;
      last = null;
      if (pausedAt !== null) {
        offset += now() - pausedAt;
        pausedAt = null;
      }
      frameId = global.requestAnimationFrame(frame);
    }

    function pause() {
      if (!running) return;
      running = false;
      global.cancelAnimationFrame(frameId);
      pausedAt = now();
    }

    function update() {
      if (userPaused || hidden || offscreen) {
        pause();
      } else {
        resume();
      }
    }

    function onVisibility() {
      hidden = !!global.document.hidden;
      update();
    }

    fit();
    update();
    global.addEventListener('resize', fit);

    // A hidden tab stops drawing until it returns, and so does a canvas scrolled
    // out of view, such as a card preview. This saves CPU, and the piece's
    // clock does not run while it waits.
    let observer = null;
    if (global.IntersectionObserver) {
      observer = new global.IntersectionObserver(function (entries) {
        offscreen = !entries[0].isIntersecting;
        update();
      });
      observer.observe(canvas);
    }
    const watchesVisibility = !!(global.document && global.document.addEventListener);
    if (watchesVisibility) {
      global.document.addEventListener('visibilitychange', onVisibility);
    }

    const control = {
      // Flips the pause key's state, and returns true when the loop is now paused.
      toggle: function () {
        userPaused = !userPaused;
        update();
        return userPaused;
      },
      isPaused: function () {
        return userPaused;
      },
    };
    activeLoop = control;

    return function stop() {
      pause();
      if (observer) observer.disconnect();
      global.removeEventListener('resize', fit);
      if (watchesVisibility) {
        global.document.removeEventListener('visibilitychange', onVisibility);
      }
      if (activeLoop === control) activeLoop = null;
    };
  }

  // 2D value noise over a seeded lattice. Returns a value in [0, 1).
  // Smooth between lattice points, so it suits slowly changing fields.
  function createNoise(rng) {
    const SIZE = 256;
    const lattice = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < lattice.length; i++) {
      lattice[i] = rng.next();
    }

    function at(x, y) {
      return lattice[(y & 255) * SIZE + (x & 255)];
    }

    function smooth(t) {
      return t * t * (3 - 2 * t);
    }

    return function noiseAt(x, y) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const u = smooth(x - xi);
      const v = smooth(y - yi);
      const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * u;
      const bottom = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * u;
      return top + (bottom - top) * v;
    };
  }

  // Reads ?seed=<number> from the page URL. Falls back when it is missing or
  // not a number, so a piece always has a seed.
  // The seed the current piece is using, recorded when the piece asks for it.
  let usedSeed = null;

  function seedFromUrl(fallback) {
    usedSeed = Number(new URLSearchParams(global.location.search).get('seed')) || fallback;
    return usedSeed;
  }

  // Shows the seed in a small corner label, and adds two keys: N reloads the
  // piece with a new seed, S saves the canvas as a PNG. Preview frames on the
  // index page and in exhibition mode show neither.
  function installPieceChrome() {
    if (new URLSearchParams(global.location.search).has('preview')) return;

    const label = global.document.createElement('div');
    label.className = 'piece-chrome';
    const hint = 'seed ' + usedSeed + '  ·  N new seed  ·  S save PNG  ·  P pause';
    // Shows the hint, and says so when the animation is paused.
    function showLabel() {
      label.textContent = hint + (activeLoop && activeLoop.isPaused() ? '  ·  paused' : '');
    }
    showLabel();
    global.document.body.appendChild(label);

    global.addEventListener('keydown', function (event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();

      if (key === 'p' || key === ' ') {
        // Pauses or resumes the animation. Space would otherwise scroll the page.
        if (activeLoop) {
          event.preventDefault();
          activeLoop.toggle();
          showLabel();
        }
      } else if (key === 'n') {
        const next = Math.floor(Math.random() * 99999) + 1;
        global.location.search = '?seed=' + next;
      } else if (key === 's') {
        const canvas = global.document.querySelector('.piece-canvas');
        const name = global.location.pathname.split('/').pop().replace(/\.html$/, '');
        canvas.toBlob(function (blob) {
          const link = global.document.createElement('a');
          link.href = global.URL.createObjectURL(blob);
          link.download = name + '-seed-' + usedSeed + '.png';
          link.click();
          global.URL.revokeObjectURL(link.href);
        });
      }
    });
  }

  // Runs after every piece script has loaded, so the seed is known.
  global.addEventListener('load', installPieceChrome);

  // Paints the whole canvas one colour.
  function fillBackground(ctx, size, color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  // Sums noise at doubling frequency and halving amplitude, so broad
  // structure comes first and fine detail is added after. Result is in [0, 1).
  function createLayeredNoise(rng, octaves) {
    const noise = createNoise(rng);
    return function layeredNoiseAt(x, y) {
      let total = 0;
      let weight = 0;
      let amplitude = 1;
      let frequency = 1;
      for (let i = 0; i < octaves; i++) {
        total += amplitude * noise(x * frequency, y * frequency);
        weight += amplitude;
        amplitude *= 0.5;
        frequency *= 2.1;
      }
      return total / weight;
    };
  }

  // A field of particles that each travel along an angle and leave a stroke.
  // Every frame a translucent veil is painted over the canvas, so strokes
  // fade gradually rather than being cleared. Particles that leave the
  // canvas or outlive their life respawn at a random place.
  // Options:
  //   rng               seeded generator from createRandom
  //   background        colour painted at setup
  //   veil              CSS colour painted each frame; lower alpha, longer trails
  //   palette           colours; each particle takes one
  //   density           particles per square pixel of canvas
  //   speed             pixels per second
  //   lifeMin, lifeMax  particle lifetime range, in seconds
  //   alpha             peak stroke opacity, from 0 to 1
  //   lineWidth         stroke width in pixels
  //   angleAt(x, y, time)  direction of travel, in radians
  // Returns { setup, draw } for Gallery.animate.
  function createTrailField(options) {
    const rng = options.rng;
    let particles = [];

    function spawn(p, size) {
      p.x = rng.range(0, size.width);
      p.y = rng.range(0, size.height);
      p.age = 0;
      p.life = rng.range(options.lifeMin, options.lifeMax);
      p.color = rng.pick(options.palette);
    }

    function setup(ctx, size) {
      fillBackground(ctx, size, options.background);

      const count = Math.round(size.width * size.height * options.density);
      particles = [];
      for (let i = 0; i < count; i++) {
        const p = {};
        spawn(p, size);
        particles.push(p);
      }
    }

    function draw(ctx, size, dt, time) {
      ctx.fillStyle = options.veil;
      ctx.fillRect(0, 0, size.width, size.height);

      if (options.composite) {
        ctx.globalCompositeOperation = options.composite;
      }
      ctx.lineWidth = options.lineWidth;
      ctx.lineCap = 'round';

      for (const p of particles) {
        const outside = p.x < 0 || p.y < 0 || p.x > size.width || p.y > size.height;
        if (outside || p.age >= p.life) {
          spawn(p, size);
          continue;
        }

        const angle = options.angleAt(p.x, p.y, time);
        const fromX = p.x;
        const fromY = p.y;
        p.x += Math.cos(angle) * options.speed * dt;
        p.y += Math.sin(angle) * options.speed * dt;
        p.age += dt;

        // Fades in from zero and back out to zero over the particle's life.
        const envelope = Math.sin((Math.PI * p.age) / p.life);
        if (options.glowWidth) {
          // A wider, fainter stroke under the core gives the glow.
          ctx.globalAlpha = options.glowAlpha * envelope;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = options.glowWidth;
          ctx.beginPath();
          ctx.moveTo(fromX, fromY);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.lineWidth = options.lineWidth;
        }
        ctx.globalAlpha = options.alpha * envelope;
        ctx.strokeStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
      if (options.composite) {
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    return { setup: setup, draw: draw };
  }

  // A point on a hypotrochoid, the path of a pen held `pen` from the centre
  // of a circle of radius `rolling` that rolls inside a circle of radius
  // `outer`. `t` is the rolling circle's angle, in radians. Returns {x, y}
  // in the same units as the radii, centred on the outer circle's centre.
  function hypotrochoidPoint(outer, rolling, pen, t) {
    const gap = outer - rolling;
    const ratio = gap / rolling;
    return {
      x: gap * Math.cos(t) + pen * Math.cos(ratio * t),
      y: gap * Math.sin(t) - pen * Math.sin(ratio * t),
    };
  }

  // Strokes a whole hypotrochoid (see hypotrochoidPoint) as one polyline.
  // `curve` holds outer, rolling and pen; `scale` converts units to pixels.
  function strokeHypotrochoid(ctx, curve, scale, samples, turns) {
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const p = hypotrochoidPoint(curve.outer, curve.rolling, curve.pen, (turns * i) / samples);
      if (i === 0) {
        ctx.moveTo(p.x * scale, p.y * scale);
      } else {
        ctx.lineTo(p.x * scale, p.y * scale);
      }
    }
    ctx.stroke();
  }

  // Places `count` ring sources at random, each with its own period and
  // phase. Positions are fractions of the window, so they survive a resize.
  function createRingCentres(rng, count, periodMin, periodMax) {
    const centres = [];
    for (let i = 0; i < count; i++) {
      const period = rng.range(periodMin, periodMax);
      const u = rng.next();
      const v = rng.next();
      centres.push({ u: u, v: v, period: period, phase: rng.range(0, period) });
    }
    return centres;
  }

  // Each centre's ring at this time: where it is, how far it has grown, and
  // how strong it still is. Strength falls to zero as the period ends.
  function ringsAt(centres, time, size, ringSpeed) {
    return centres.map(function (c) {
      const age = (time + c.phase) % c.period;
      return {
        x: c.u * size.width,
        y: c.v * size.height,
        radius: age * ringSpeed,
        strength: 1 - age / c.period,
      };
    });
  }

  // How much a tile is turned by the rings: 0 far from every ring, 1 on a
  // ring's band at full strength.
  function ringWave(tile, rings, ringWidth) {
    let wave = 0;
    for (const ring of rings) {
      const offset = Math.hypot(tile.cx - ring.x, tile.cy - ring.y) - ring.radius;
      wave += ring.strength * Math.exp(-(offset * offset) / (2 * ringWidth * ringWidth));
    }
    return Math.min(1, wave);
  }

  // Lays out a grid of square Truchet tiles covering the window. Each tile
  // starts at a turn of 0 or a quarter turn, chosen from `seed`, so the same
  // seed always gives the same starting pattern.
  function createTruchetTiles(seed, size, tileFraction) {
    const rng = createRandom(seed);
    const tileSize = Math.min(size.width, size.height) * tileFraction;
    const cols = Math.ceil(size.width / tileSize);
    const rows = Math.ceil(size.height / tileSize);
    const tiles = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        tiles.push({
          cx: (col + 0.5) * tileSize,
          cy: (row + 0.5) * tileSize,
          base: rng.next() < 0.5 ? 0 : 1,
        });
      }
    }
    return { tiles: tiles, tileSize: tileSize };
  }

  // A repeating pattern of random dark and light specks, for a fixed fine
  // grain over a canvas. Built from `seed`, so the same seed gives the same
  // grain. Use it with ctx.fillStyle = pattern.
  function createGrainPattern(ctx, seed, size) {
    const canvas = global.document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const grainCtx = canvas.getContext('2d');
    const image = grainCtx.createImageData(size, size);
    const rng = createRandom(seed);
    for (let i = 0; i < image.data.length; i += 4) {
      const speck = rng.next() < 0.5 ? 0 : 255;
      image.data[i] = speck;
      image.data[i + 1] = speck;
      image.data[i + 2] = speck;
      image.data[i + 3] = 255;
    }
    grainCtx.putImageData(image, 0, 0);
    return ctx.createPattern(canvas, 'repeat');
  }

  // Builds an L-system. `axiom` is rewritten by `rule` `iterations` times,
  // where each F in the rule is replaced by the whole rule. The result is
  // read by a turtle: F draws a unit segment forward, + and - turn by
  // `angle` radians, and [ ] save and restore the turtle's position. Each
  // bracket level is `shrink` times the length of the level outside it.
  // `startAngle` is the turtle's first heading, in radians.
  // Returns levels: one array of {x1, y1, x2, y2} per bracket depth.
  function buildLSystemLevels(options) {
    let text = options.axiom;
    for (let i = 0; i < options.iterations; i++) {
      let next = '';
      for (const c of text) {
        next += c === 'F' ? options.rule : c;
      }
      text = next;
    }

    const levels = [];
    for (let d = 0; d <= options.iterations; d++) {
      levels.push([]);
    }
    const saved = [];
    let x = 0;
    let y = 0;
    let angle = options.startAngle;
    let depth = 0;

    for (const c of text) {
      if (c === 'F') {
        const length = Math.pow(options.shrink, depth);
        const nx = x + Math.cos(angle) * length;
        const ny = y + Math.sin(angle) * length;
        levels[depth].push({ x1: x, y1: y, x2: nx, y2: ny });
        x = nx;
        y = ny;
      } else if (c === '+') {
        angle += options.angle;
      } else if (c === '-') {
        angle -= options.angle;
      } else if (c === '[') {
        saved.push({ x: x, y: y, angle: angle });
        depth++;
      } else if (c === ']') {
        const state = saved.pop();
        x = state.x;
        y = state.y;
        angle = state.angle;
        depth--;
      }
    }
    return levels;
  }

  // Draws an L-system as it grows. `reach` runs from 0 (nothing drawn) up
  // to the number of levels (everything drawn). Each level appears in turn,
  // and within a level its segments appear whole, one after another, with
  // only the newest drawn part way. `options` gives widthAt(depth) and
  // alphaAt(depth). Returns the growing tip {x, y}, or null when nothing is
  // part way through.
  function drawLSystemGrowth(ctx, levels, reach, options) {
    let tip = null;
    ctx.lineCap = 'round';
    for (let depth = 0; depth < levels.length; depth++) {
      const amount = Math.min(1, Math.max(0, reach - depth));
      if (amount <= 0) continue;

      const segments = levels[depth];
      const visible = amount * segments.length;
      const whole = Math.floor(visible);
      const partial = visible - whole;

      ctx.globalAlpha = options.alphaAt(depth);
      ctx.lineWidth = options.widthAt(depth);
      ctx.beginPath();
      for (let i = 0; i < whole; i++) {
        const s = segments[i];
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
      }
      if (partial > 0 && whole < segments.length) {
        const s = segments[whole];
        const ex = s.x1 + (s.x2 - s.x1) * partial;
        const ey = s.y1 + (s.y2 - s.y1) * partial;
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(ex, ey);
        if (amount < 1) {
          tip = { x: ex, y: ey };
        }
      }
      ctx.stroke();
    }
    return tip;
  }

  // The colour at a fraction (0 to 1) along a palette of hex colours, as an
  // rgb() string. Colours blend linearly between neighbouring entries.
  function paletteAt(palette, fraction) {
    const position = Math.min(1, Math.max(0, fraction)) * (palette.length - 1);
    const index = Math.min(palette.length - 2, Math.floor(position));
    const t = position - index;
    const a = parseInt(palette[index].slice(1), 16);
    const b = parseInt(palette[index + 1].slice(1), 16);
    const channel = function (shift) {
      const from = (a >> shift) & 255;
      const to = (b >> shift) & 255;
      return Math.round(from + (to - from) * t);
    };
    return 'rgb(' + channel(16) + ', ' + channel(8) + ', ' + channel(0) + ')';
  }

  // Fills the canvas with a soft radial glow: `inner` at the centre, fading
  // to `outer` at 70% of the longer side.
  function fillRadialGlow(ctx, size, inner, outer) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const radius = Math.max(size.width, size.height) * 0.7;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    glow.addColorStop(0, inner);
    glow.addColorStop(1, outer);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  // Fills the canvas with a vertical gradient from `top` to `bottom`.
  function fillLinearSky(ctx, size, top, bottom) {
    const sky = ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, top);
    sky.addColorStop(1, bottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  // An offscreen canvas of `width` by `height` samples, for pixel-by-pixel
  // drawing. Returns { canvas, ctx, image }: write colours into image.data, then
  // ctx.putImageData(image, 0, 0), and stretch canvas onto the window with
  // drawStretched.
  function createPixelBuffer(width, height) {
    const canvas = global.document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    return { canvas: canvas, ctx: ctx, image: ctx.createImageData(width, height) };
  }

  // Stretches an offscreen canvas over the whole window. `smooth` picks smoothed
  // (true) or pixelated (false) scaling; most pieces use smoothed.
  function drawStretched(ctx, canvas, size, smooth) {
    ctx.imageSmoothingEnabled = smooth;
    ctx.drawImage(canvas, 0, 0, size.width, size.height);
  }

  // Wraps a value into [0, limit), so grids and windows can be read at their edges.
  function wrap(value, limit) {
    return ((value % limit) + limit) % limit;
  }

  // Linear blend of two [r, g, b] colours, with t from 0 to 1.
  function mix(a, b, t) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
  }

  // A small bird drawn as a chevron: two wings meeting at (x, y), pointing along
  // `heading` (radians), with each wing `size` pixels long.
  function drawChevron(ctx, x, y, heading, size) {
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(heading + 2.4) * size, y + Math.sin(heading + 2.4) * size);
    ctx.lineTo(x, y);
    ctx.lineTo(x + Math.cos(heading - 2.4) * size, y + Math.sin(heading - 2.4) * size);
    ctx.stroke();
  }

  // Greedy random circle packing. Tries `attempts` random circles, and keeps
  // each one that lies inside the window and clears every circle kept so far.
  // Radii are fractions of the shorter side, between minRadius and maxRadius.
  // `options.extra(rng)`, if given, returns fields to add to each kept
  // circle; it draws from rng in the order it runs.
  function packCircles(rng, size, options) {
    const side = Math.min(size.width, size.height);
    const placed = [];

    for (let i = 0; i < options.attempts; i++) {
      const r = side * rng.range(options.minRadius, options.maxRadius);
      const x = rng.range(r, size.width - r);
      const y = rng.range(r, size.height - r);

      let fits = true;
      for (const c of placed) {
        const dx = x - c.x;
        const dy = y - c.y;
        const clearance = r + c.r + options.gap;
        if (dx * dx + dy * dy < clearance * clearance) {
          fits = false;
          break;
        }
      }

      if (fits) {
        const extra = options.extra ? options.extra(rng) : {};
        placed.push(Object.assign({ x: x, y: y, r: r }, extra));
      }
    }
    return placed;
  }

  // A sandpile: a row of columns, each holding some grains. A grain added to a
  // column may push it steeper than `restSlope` above its neighbour; grains
  // then slide to the lower side until every slope is at rest.
  // Returns { heights, add(column), tallest(), clear() }; heights is an
  // Int32Array of grains per column.
  function createSandpile(columns, restSlope) {
    const heights = new Int32Array(columns);

    function settle() {
      let changed = true;
      while (changed) {
        changed = false;
        for (let i = 0; i < columns - 1; i++) {
          if (heights[i] - heights[i + 1] > restSlope) {
            heights[i] -= 1;
            heights[i + 1] += 1;
            changed = true;
          }
          if (heights[i + 1] - heights[i] > restSlope) {
            heights[i + 1] -= 1;
            heights[i] += 1;
            changed = true;
          }
        }
      }
    }

    return {
      heights: heights,
      add: function (column) {
        heights[column] += 1;
        settle();
      },
      tallest: function () {
        let tallest = 0;
        for (let i = 0; i < columns; i++) {
          if (heights[i] > tallest) tallest = heights[i];
        }
        return tallest;
      },
      clear: function () {
        heights.fill(0);
      },
    };
  }

  // Places boids at random, each with a random heading and speed. Each bird's
  // colour comes from options.colourOf(rng). Draws from rng in this order:
  // heading, speed, x, y, colour.
  function createBoids(rng, size, options) {
    const birds = [];
    for (let i = 0; i < options.count; i++) {
      const heading = rng.range(0, Math.PI * 2);
      const speed = rng.range(options.minSpeed, options.maxSpeed);
      birds.push({
        x: rng.range(0, size.width),
        y: rng.range(0, size.height),
        vx: Math.cos(heading) * speed,
        vy: Math.sin(heading) * speed,
        colour: options.colourOf(rng),
      });
    }
    return birds;
  }

  // Wraps a coordinate into [0, limit).
  function wrapCoordinate(value, limit) {
    return ((value % limit) + limit) % limit;
  }

  // Moves each bird by the boids rules, in pixels and seconds. Each bird
  // steers toward the average heading and position of nearby birds, and
  // away from any that come too close. The window wraps around its edges.
  // `rules` holds neighbourRange, separationRange, align, cohere, separate,
  // minSpeed and maxSpeed.
  function stepBoids(birds, size, dt, rules) {
    const neighbourSq = rules.neighbourRange * rules.neighbourRange;
    const separationSq = rules.separationRange * rules.separationRange;

    for (const bird of birds) {
      let count = 0;
      let sumVx = 0;
      let sumVy = 0;
      let sumX = 0;
      let sumY = 0;
      let pushX = 0;
      let pushY = 0;

      for (const other of birds) {
        if (other === bird) continue;
        const dx = other.x - bird.x;
        const dy = other.y - bird.y;
        const distSq = dx * dx + dy * dy;
        if (distSq >= neighbourSq) continue;

        count++;
        sumVx += other.vx;
        sumVy += other.vy;
        sumX += other.x;
        sumY += other.y;

        if (distSq < separationSq) {
          const dist = Math.sqrt(distSq) + 0.01;
          const closeness = (rules.separationRange - dist) / rules.separationRange;
          pushX -= (dx / dist) * closeness;
          pushY -= (dy / dist) * closeness;
        }
      }

      let ax = pushX * rules.separate;
      let ay = pushY * rules.separate;
      if (count > 0) {
        ax += rules.align * (sumVx / count - bird.vx);
        ay += rules.align * (sumVy / count - bird.vy);
        ax += rules.cohere * (sumX / count - bird.x);
        ay += rules.cohere * (sumY / count - bird.y);
      }

      bird.vx += ax * dt;
      bird.vy += ay * dt;

      const speed = Math.hypot(bird.vx, bird.vy) || 0.01;
      const clamped = Math.min(rules.maxSpeed, Math.max(rules.minSpeed, speed));
      bird.vx = (bird.vx / speed) * clamped;
      bird.vy = (bird.vy / speed) * clamped;

      bird.x = wrapCoordinate(bird.x + bird.vx * dt, size.width);
      bird.y = wrapCoordinate(bird.y + bird.vy * dt, size.height);
    }
  }

  // Grows a branching tree recursively. Each branch has a child count of two
  // or, with probability threeWayChance, three; children spread about the
  // parent's heading and are shorter and thinner. Branches at maxDepth are
  // tips. Returns a flat list of nodes, each with its parent's index (-1 for
  // the trunk), so a parent always comes before its children. Each node holds
  // depth, angle (relative to its parent), length, width, phase, and tip.
  // `options`: maxDepth, trunkLength, trunkWidth, widthRatio, lengthMin,
  // lengthMax, spreadMin, spreadMax, threeWayChance.
  function growBranchTree(rng, options) {
    const nodes = [];

    function grow(parent, depth, angle, length, width) {
      const index = nodes.length;
      const tip = depth === options.maxDepth;
      nodes.push({
        parent: parent,
        depth: depth,
        angle: angle,
        length: length,
        width: width,
        phase: rng.range(0, Math.PI * 2),
        tip: tip,
      });
      if (tip) {
        return;
      }

      const count = rng.next() < options.threeWayChance ? 3 : 2;
      const spread = rng.range(options.spreadMin, options.spreadMax);
      for (let k = 0; k < count; k++) {
        const offset = (k - (count - 1) / 2) * spread;
        grow(
          index,
          depth + 1,
          offset + rng.range(-0.1, 0.1),
          length * rng.range(options.lengthMin, options.lengthMax),
          width * options.widthRatio
        );
      }
    }

    grow(-1, 0, 0, options.trunkLength, options.trunkWidth);
    return nodes;
  }

  // Marching squares. Traces one contour, where a scalar field crosses
  // `level`, and strokes it. `corners` holds the field at each grid point,
  // row by row, with cols + 1 points per row; each grid cell is `cell` pixels
  // square. Cells are classified by which corners lie at or above the level,
  // and the crossings on their edges are joined into line segments. Saddle
  // cells are resolved by the centre value.
  const CONTOUR_EDGES_BY_CASE = [
    [], [[3, 2]], [[2, 1]], [[3, 1]],
    [[0, 1]], null, [[0, 2]], [[0, 3]],
    [[0, 3]], [[0, 2]], null, [[0, 1]],
    [[3, 1]], [[1, 2]], [[3, 2]], [],
  ];

  // The point where the level crosses edge `edge` (0 top, 1 right, 2 bottom,
  // 3 left) of the cell whose top-left corner is (x0, y0). a, b, c, d are the
  // corner values, clockwise from the top-left.
  function contourCrossing(edge, x0, y0, a, b, c, d, level, cell) {
    if (edge === 0) return [x0 + ((level - a) / (b - a)) * cell, y0];
    if (edge === 1) return [x0 + cell, y0 + ((level - b) / (c - b)) * cell];
    if (edge === 2) return [x0 + ((level - d) / (c - d)) * cell, y0 + cell];
    return [x0, y0 + ((level - a) / (d - a)) * cell];
  }

  function strokeContourLevel(ctx, corners, cols, rows, cell, level) {
    ctx.beginPath();
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const top = j * (cols + 1);
        const bottom = (j + 1) * (cols + 1);
        const a = corners[top + i];
        const b = corners[top + i + 1];
        const c = corners[bottom + i + 1];
        const d = corners[bottom + i];

        const caseIndex =
          (a >= level ? 8 : 0) +
          (b >= level ? 4 : 0) +
          (c >= level ? 2 : 0) +
          (d >= level ? 1 : 0);

        let pairs = CONTOUR_EDGES_BY_CASE[caseIndex];
        if (pairs === null) {
          const joined = (a + b + c + d) / 4 >= level;
          if (caseIndex === 5) {
            pairs = joined ? [[0, 3], [1, 2]] : [[0, 1], [2, 3]];
          } else {
            pairs = joined ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]];
          }
        }
        if (pairs.length === 0) continue;

        const x0 = i * cell;
        const y0 = j * cell;
        for (const pair of pairs) {
          const p = contourCrossing(pair[0], x0, y0, a, b, c, d, level, cell);
          const q = contourCrossing(pair[1], x0, y0, a, b, c, d, level, cell);
          ctx.moveTo(p[0], p[1]);
          ctx.lineTo(q[0], q[1]);
        }
      }
    }
    ctx.stroke();
  }

  // A Gray-Scott reaction-diffusion grid. Two chemicals, U and V, spread
  // across a grid with edges that wrap. V feeds on U, and U is replenished,
  // so V forms spots and stripes that split and drift. `seedCount` clusters of
  // V are placed at random from rng. Returns { u, v, step(), size() }, where
  // `step` advances one time step and `size` gives the grid's width and
  // height. Call `reset(width, height, rng, seedCount)` to resize and reseed.
  function createGrayScott(options) {
    const DIFFUSE_U = 1.0;
    const DIFFUSE_V = 0.5;
    const FEED = options.feed;
    const KILL = options.kill;
    let w = 0;
    let h = 0;
    let u = null;
    let v = null;
    let nextU = null;
    let nextV = null;

    function wrapIndex(value, limit) {
      return ((value % limit) + limit) % limit;
    }

    function reset(width, height, rng, seedCount) {
      w = width;
      h = height;
      const count = w * h;
      u = new Float32Array(count).fill(1);
      v = new Float32Array(count);
      nextU = new Float32Array(count);
      nextV = new Float32Array(count);
      for (let i = 0; i < seedCount; i++) {
        const cx = rng.range(0, w);
        const cy = rng.range(0, h);
        const radius = rng.range(options.seedRadiusMin, options.seedRadiusMax);
        for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
          for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
            const dx = x - cx;
            const dy = y - cy;
            if (dx * dx + dy * dy > radius * radius) continue;
            const index = wrapIndex(y, h) * w + wrapIndex(x, w);
            v[index] = 1;
            u[index] = 0.5;
          }
        }
      }
    }

    // One step. Each cell's Laplacian is a weighted sum of its neighbours,
    // with edges wrapping, so the pattern has no border.
    function step() {
      for (let y = 0; y < h; y++) {
        const up = wrapIndex(y - 1, h) * w;
        const row = y * w;
        const down = wrapIndex(y + 1, h) * w;
        for (let x = 0; x < w; x++) {
          const left = wrapIndex(x - 1, w);
          const right = wrapIndex(x + 1, w);
          const i = row + x;

          const lapU =
            0.2 * (u[row + left] + u[row + right] + u[up + x] + u[down + x]) +
            0.05 * (u[up + left] + u[up + right] + u[down + left] + u[down + right]) -
            u[i];
          const lapV =
            0.2 * (v[row + left] + v[row + right] + v[up + x] + v[down + x]) +
            0.05 * (v[up + left] + v[up + right] + v[down + left] + v[down + right]) -
            v[i];

          const reaction = u[i] * v[i] * v[i];
          nextU[i] = u[i] + DIFFUSE_U * lapU - reaction + FEED * (1 - u[i]);
          nextV[i] = v[i] + DIFFUSE_V * lapV + reaction - (FEED + KILL) * v[i];
        }
      }

      const swapU = u;
      u = nextU;
      nextU = swapU;
      const swapV = v;
      v = nextV;
      nextV = swapV;
    }

    return {
      reset: reset,
      step: step,
      get u() {
        return u;
      },
      get v() {
        return v;
      },
      size: function () {
        return { width: w, height: h };
      },
    };
  }

  // A closed line that grows by differential growth. Points repel one another
  // within repelRange, consecutive points spring toward a rest length, a
  // gentle outward push keeps the loop expanding, and any edge longer than
  // edgeSplit is split in two. All lengths are fractions of the shorter side
  // of the window. Options: startRadius, edgeRest, edgeSplit, repelRange,
  // repelPush, spring, growth, damping, maxPoints.
  // Returns { points, reset(size, count), step(size), scale() }.
  function createGrowingLoop(options) {
    let points = [];
    let scale = 1;

    function reset(size, count) {
      scale = Math.min(size.width, size.height);
      const radius = options.startRadius * scale;
      points = [];
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        points.push({
          x: size.width / 2 + Math.cos(angle) * radius,
          y: size.height / 2 + Math.sin(angle) * radius,
          vx: 0,
          vy: 0,
        });
      }
    }

    function applyForces() {
      const n = points.length;
      const repelRange = options.repelRange * scale;
      const repelSq = repelRange * repelRange;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = points[i];
          const b = points[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy;
          if (distSq >= repelSq || distSq === 0) continue;
          const dist = Math.sqrt(distSq);
          const push = ((repelRange - dist) / repelRange) * options.repelPush;
          const fx = (dx / dist) * push;
          const fy = (dy / dist) * push;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }

      const rest = options.edgeRest * scale;
      for (let i = 0; i < n; i++) {
        const a = points[i];
        const b = points[(i + 1) % n];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1e-6;
        const pull = ((dist - rest) / dist) * options.spring;
        a.vx += dx * pull * 0.5;
        a.vy += dy * pull * 0.5;
        b.vx -= dx * pull * 0.5;
        b.vy -= dy * pull * 0.5;
      }

      let cx = 0;
      let cy = 0;
      for (const p of points) {
        cx += p.x;
        cy += p.y;
      }
      cx /= n;
      cy /= n;
      for (const p of points) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1e-6;
        p.vx += (dx / dist) * options.growth * scale;
        p.vy += (dy / dist) * options.growth * scale;
      }

      for (const p of points) {
        p.vx *= options.damping;
        p.vy *= options.damping;
        p.x += p.vx;
        p.y += p.vy;
      }
    }

    function subdivide() {
      const limit = options.edgeSplit * scale;
      const next = [];
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        next.push(a);
        if (points.length + next.length - i >= options.maxPoints) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy > limit * limit) {
          next.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vx: 0, vy: 0 });
        }
      }
      points = next;
    }

    // Advances the loop one step: forces, then splitting of long edges.
    function step() {
      applyForces();
      subdivide();
    }

    return {
      get points() {
        return points;
      },
      reset: reset,
      step: step,
      scale: function () {
        return scale;
      },
    };
  }

  // Strokes the two quarter circles of a Truchet tile centred on the origin.
  // Together they form the arc pattern, and a tile turned by a quarter
  // turn swaps its arcs. `half` is half the tile's side length.
  function strokeTruchetArcs(ctx, half) {
    ctx.beginPath();
    ctx.arc(-half, -half, half, 0, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(half, half, half, Math.PI, (Math.PI * 3) / 2);
    ctx.stroke();
  }

  // A piece opened with ?preview from an index card shows only its canvas.
  if (new URLSearchParams(global.location.search).has('preview')) {
    global.document.documentElement.classList.add('is-preview');
  }

  global.Gallery = {
    createRandom: createRandom,
    createNoise: createNoise,
    createLayeredNoise: createLayeredNoise,
    createTrailField: createTrailField,
    fillBackground: fillBackground,
    seedFromUrl: seedFromUrl,
    hypotrochoidPoint: hypotrochoidPoint,
    strokeHypotrochoid: strokeHypotrochoid,
    createRingCentres: createRingCentres,
    ringsAt: ringsAt,
    ringWave: ringWave,
    createTruchetTiles: createTruchetTiles,
    createGrainPattern: createGrainPattern,
    packCircles: packCircles,
    createSandpile: createSandpile,
    createGrayScott: createGrayScott,
    createGrowingLoop: createGrowingLoop,
    createBoids: createBoids,
    growBranchTree: growBranchTree,
    strokeContourLevel: strokeContourLevel,
    stepBoids: stepBoids,
    buildLSystemLevels: buildLSystemLevels,
    fillRadialGlow: fillRadialGlow,
    paletteAt: paletteAt,
    fillLinearSky: fillLinearSky,
    wrap: wrap,
    createPixelBuffer: createPixelBuffer,
    drawStretched: drawStretched,
    mix: mix,
    drawChevron: drawChevron,
    drawLSystemGrowth: drawLSystemGrowth,
    strokeTruchetArcs: strokeTruchetArcs,
    palettes: palettes,
    animate: animate,
  };
})(window);
