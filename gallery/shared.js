// Shared helpers for the gallery. Plain script, no modules, no build step.
// Everything is exposed on one global, `Gallery`, which each piece reads.
(function (global) {
  'use strict';

  const pageParams = new global.URLSearchParams(global.location ? global.location.search : '');
  const isPreview = pageParams.has('preview');
  let isCardFrame = false;
  try {
    isCardFrame = !!(global.frameElement && global.frameElement.classList &&
      global.frameElement.classList.contains('card-preview'));
  } catch (_) {
    isCardFrame = false;
  }
  const isThumbPreview = isPreview && (pageParams.has('thumb') || isCardFrame);

  // A piece opened with ?preview from an index card or exhibition shows only its canvas.
  // Card thumbnails additionally get `is-thumb` so styles can omit heavy overlays.
  if (isPreview && global.document && global.document.documentElement) {
    global.document.documentElement.classList.add('is-preview');
    if (isThumbPreview) {
      global.document.documentElement.classList.add('is-thumb');
    }
  }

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
    // Kept from a removed piece (#44, The Branches Release Their Birds): solid off-white ink and
    // one vivid red on near black, no greys between them. Light ink, accent, ground.
    signal: ['#f2f2f0', '#d72620', '#050505'],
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
  // piece's `time` counts from zero at each restart.
  //
  // A piece that gives neither option is restarted the same way after
  // DEFAULT_RUN_SECONDS, so no piece can end on a frozen or overfilled frame. A piece
  // that truly never ends can opt out with `cycle: 0`. Opening a piece with
  // `?run=<seconds>` replaces the default, which is handy for checking a restart.
  //
  // Set by animate, so the piece page's keys can pause and resume the loop.
  let activeLoop = null;

  function animate(options) {
    const canvas = options.canvas || global.document.querySelector('.piece-canvas');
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
    const DEFAULT_RUN_SECONDS = 300;
    const runParam = Number(pageParams.get('run'));
    const defaultRun = runParam > 0 ? runParam : DEFAULT_RUN_SECONDS;
    let phase = 'in'; // 'in', 'run' or 'out'
    let phaseStart = null; // the clock when the phase began, in milliseconds
    let epoch = 0; // the clock at the last restart, so a piece's time counts from its start
    let pendingRestart = false; // a restart occurred while the canvas was 0x0; reset on recovery
    let lastZeroCheck = null; // last timestamp a 0x0 canvas was probed, throttled by minFrameMs

    function now() {
      return (global.performance || Date).now();
    }

    // The canvas is drawn at the screen's pixel density, up to twice, so lines stay sharp on dense
    // screens. A piece's drawing is in CSS pixels whatever the density, so line widths and sizes
    // look the same. If a screen cannot keep up at that density, the loop steps the density down by
    // half a step, down to one, rather than let the piece stutter. Small index card thumbnails draw
    // at density 1 and a gentler frame rate while standalone and exhibition views stay full quality.
    let density = isThumbPreview ? 1 : Math.min(global.devicePixelRatio || 1, 2);
    let pendingDensity = null;
    const THUMB_FRAME_MS = 41; // ~24 fps cap for small card thumbnails
    const minFrameMs = isThumbPreview ? THUMB_FRAME_MS : 0;
    const SLOW_FRAME_MS = 45; // only step down density on genuine stutter (< ~22 fps)
    const WATCH_FRAMES = 90; // frames averaged before judging
    const WARM_UP_FRAMES = 20; // frames ignored after the canvas is refitted, while the piece settles
    let watched = 0;
    let watchedMs = 0;
    let warmUp = WARM_UP_FRAMES;

    function fit() {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        size = null;
        return false;
      }
      const dpr = density;
      warmUp = WARM_UP_FRAMES;
      watched = 0;
      watchedMs = 0;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size = { width: rect.width, height: rect.height };
      options.setup(ctx, size);
      return true;
    }

    let lastOpacity = null;
    // The fade is the canvas's opacity, so no piece needs to draw it.
    function showOpacity(value) {
      if (!canvas.style) return;
      const text = String(value);
      if (text !== lastOpacity) {
        canvas.style.opacity = text;
        lastOpacity = text;
      }
    }

    // True when the piece has reached its end and should fade out and restart.
    function isFinished(time) {
      // `cycle` wins when a piece gives it, and 0 means the piece never restarts on time.
      const limit = options.cycle === undefined ? defaultRun : options.cycle;
      if (limit > 0 && time >= limit) return true;
      return !!(options.done && options.done());
    }

    function frame(stamp) {
      if (!size) {
        if (minFrameMs > 0 && lastZeroCheck !== null && stamp - lastZeroCheck < minFrameMs) {
          frameId = global.requestAnimationFrame(frame);
          return;
        }
        if (!fit()) {
          lastZeroCheck = stamp;
          frameId = global.requestAnimationFrame(frame);
          return;
        }
        lastZeroCheck = null;
        last = null;
      } else if (minFrameMs > 0 && last !== null && stamp - last < minFrameMs) {
        frameId = global.requestAnimationFrame(frame);
        return;
      }

      const clock = stamp - offset;
      if (pendingRestart) {
        epoch = clock;
        phase = 'in';
        phaseStart = clock;
        pendingRestart = false;
      }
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
          // Fully faded: apply any pending density step-down, restart from seed, and fade back in.
          if (pendingDensity !== null) {
            density = pendingDensity;
            pendingDensity = null;
          }
          epoch = clock;
          phase = 'in';
          phaseStart = clock;
          pendingRestart = !fit();
          opacity = 0;
        }
      }

      // Watch how long frames really take once fully faded in, and smoothly
      // fade out to lower density only if the piece is genuinely stuttering.
      if (density > 1 && phase === 'run') {
        if (warmUp > 0) {
          warmUp--;
        } else if (dt > 0 && dt < 0.1) {
          watched++;
          watchedMs += dt * 1000;
          if (watched >= WATCH_FRAMES) {
            if (watchedMs / watched > SLOW_FRAME_MS && density > 1) {
              pendingDensity = Math.max(1, density - 0.5);
              phase = 'out';
              phaseStart = clock;
            }
            watched = 0;
            watchedMs = 0;
          }
        }
      }

      if (size) {
        const time = (clock - epoch) / 1000;
        options.draw(ctx, size, dt, time);
        if (phase === 'run' && isFinished(time)) {
          phase = 'out';
          phaseStart = clock;
        }
      }
      showOpacity(opacity);
      frameId = global.requestAnimationFrame(frame);
    }

    function resume() {
      if (running) return;
      if (!size) fit();
      running = true;
      last = null;
      lastZeroCheck = null;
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
      pause: function () {
        userPaused = true;
        update();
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
    if (isPreview) {
      // In fullscreen exhibition mode (non-thumb preview inside an iframe),
      // forward navigation and control keys to the parent so arrow keys and
      // shortcuts still work even after clicking inside the canvas (including file://).
      if (!isThumbPreview && global.parent && global.parent !== global) {
        const forwardedKeys = {
          ArrowLeft: true,
          ArrowRight: true,
          ' ': true,
          n: true,
          r: true,
          i: true,
          Escape: true,
        };
        global.addEventListener('keydown', function (event) {
          if (event.ctrlKey || event.metaKey || event.altKey) return;
          const k = event.key.length === 1 ? event.key.toLowerCase() : event.key;
          if (!forwardedKeys[k]) return;
          event.preventDefault();
          global.parent.postMessage({ type: 'exhibition-key', key: event.key }, '*');
        });
        global.addEventListener('message', function (event) {
          if (event.source !== global.parent) return;
          if (event.data && event.data.type === 'exhibition-pause' && activeLoop && activeLoop.pause) {
            activeLoop.pause();
          }
        });
      }
      return;
    }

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
  // Fluid motion at any refresh rate. A piece tuned frame by frame on a 60 Hz screen runs 2.4 times
  // too fast on a 144 Hz one, and its veils fade too fast. A ticker turns each frame's dt into a
  // whole number of fixed ticks and carries the remainder, so work that must stay in fixed steps (a
  // veil on an 8-bit canvas, a simulation step) keeps the pace it was tuned at. `fraction()` is how
  // far the clock is between the last tick and the next, from 0 to 1, for drawing between two states.
  // `count(perSecond, dt)` is the same for a rate: it returns the whole number of items due this
  // frame, such as points of an attractor, and carries the rest to the next frame.
  // Example: const ticker = Gallery.createTicker(60); in draw, for (let n = ticker.ticks(dt); n > 0; n--) step();
  function createTicker(hz) {
    const stepSeconds = 1 / (hz || 60);
    let carry = 0;
    let rateCarry = 0;
    return {
      ticks: function (dt) {
        carry += dt;
        // The small tolerance keeps a frame of exactly one step from rounding down to none
        // (and the next to two), which would stutter at the very rate the piece was tuned at.
        const n = Math.floor(carry / stepSeconds + 1e-6);
        carry = Math.max(0, carry - n * stepSeconds);
        return n;
      },
      fraction: function () {
        return carry / stepSeconds;
      },
      count: function (perSecond, dt) {
        rateCarry += perSecond * dt;
        const n = Math.floor(rateCarry);
        rateCarry -= n;
        return n;
      },
      reset: function () {
        carry = 0;
        rateCarry = 0;
      },
    };
  }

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
    // A wide glow stroke costs far more than a core stroke. With `glowEvery` of n, each
    // particle draws its glow on one frame in n, n times as strong, so the light comes to
    // the same strength for a fraction of the cost.
    const glowEvery = options.glowEvery || 1;
    // A very faint veil cannot fade a trail all the way: the canvas rounds each colour to a whole
    // number, so a pixel within about 0.5 / alpha levels of the veil's colour never changes. With
    // `veilEvery` of n, the veil is laid on one frame in n, n times as strong, which fades the same
    // amount over time but leaves far less haze behind.
    const veilEvery = options.veilEvery || 1;
    const veilStrong = veilEvery > 1
      ? options.veil.replace(/([\d.]+)\)\s*$/, function (m, a) {
        return Math.min(1, Number(a) * veilEvery) + ')';
      })
      : options.veil;
    let particles = [];
    let frame = 0;
    // With `fluid: true` the veil is laid on a 60 Hz clock rather than once a frame, and each
    // stroke's opacity follows the frame's share of a 60 Hz frame, so trails keep the same length and
    // brightness at 60, 120 or 144 Hz while the particles move on every frame.
    const fluid = !!options.fluid;
    const veilTicker = createTicker(60 / veilEvery);

    function spawn(p, size) {
      p.x = rng.range(0, size.width);
      p.y = rng.range(0, size.height);
      p.age = 0;
      p.life = rng.range(options.lifeMin, options.lifeMax);
      p.color = rng.pick(options.palette);
    }

    function setup(ctx, size) {
      fillBackground(ctx, size, options.background);
      veilTicker.reset();

      const count = Math.round(size.width * size.height * options.density);
      particles = [];
      for (let i = 0; i < count; i++) {
        const p = {};
        spawn(p, size);
        particles.push(p);
      }
    }

    function draw(ctx, size, dt, time) {
      if (fluid) {
        ctx.fillStyle = veilStrong;
        for (let n = veilTicker.ticks(dt); n > 0; n--) ctx.fillRect(0, 0, size.width, size.height);
      } else if (veilEvery === 1) {
        ctx.fillStyle = options.veil;
        ctx.fillRect(0, 0, size.width, size.height);
      } else if (frame % veilEvery === 0) {
        ctx.fillStyle = veilStrong;
        ctx.fillRect(0, 0, size.width, size.height);
      }

      if (options.composite) {
        ctx.globalCompositeOperation = options.composite;
      }
      ctx.lineWidth = options.lineWidth;
      ctx.lineCap = 'round';

      frame++;
      const share = fluid ? Math.min(1, dt * 60) : 1; // this frame's share of a 60 Hz frame
      for (let index = 0; index < particles.length; index++) {
        const p = particles[index];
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
        if (options.glowWidth && (glowEvery === 1 || (index + frame) % glowEvery === 0)) {
          // A wider, fainter stroke under the core gives the glow.
          ctx.globalAlpha = options.glowAlpha * glowEvery * envelope * share;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = options.glowWidth;
          ctx.beginPath();
          ctx.moveTo(fromX, fromY);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.lineWidth = options.lineWidth;
        }
        ctx.globalAlpha = options.alpha * envelope * share;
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

  // Truchet tiles that rotate in ripples, like drops of ink in water. The floor is a grid of square
  // tiles, each holding two quarter-circle arcs, so neighbouring arcs run on into winding threads.
  // Now and then a drop lands and sends a ring outward. As the ring passes under a tile the tile turns
  // a quarter and keeps its new turn, and it lights to `hot` at the crest, then cools through `warm`
  // back to its resting colour `floor`, so each ring leaves a long fading wake. Returns { setup, draw }
  // for Gallery.animate. Options: seed, rng (for the drops), tileFraction (a tile's size as a fraction of
  // the shorter side), dropEvery (seconds), maxDrops, ringSpeed (shorter sides per second), ringLife
  // (seconds), cool (per second), turnTime (seconds for a quarter turn), ground (a CSS colour), and the
  // [r, g, b] colours floor, warm and hot.
  function createTruchetRipples(options) {
    const random = options.rng;
    let tiles = [];
    let tileSize = 1;
    let drops = [];
    let nextDrop = 0;
    let last = 0;

    function setup(ctx, size) {
      const layout = createTruchetTiles(options.seed, size, options.tileFraction);
      tiles = layout.tiles;
      tileSize = layout.tileSize;
      for (const t of tiles) {
        t.turns = 0; // quarter turns made so far
        t.angle = t.base; // the angle now, in quarter turns, easing toward base + turns
        t.glow = 0;
      }
      drops = [];
      nextDrop = 0.6;
      last = 0;
    }

    function colourOf(glow) {
      // The resting colour, then the warm colour, then the hot one at the crest.
      let c;
      if (glow < 0.5) c = mix(options.floor, options.warm, glow / 0.5);
      else c = mix(options.warm, options.hot, (glow - 0.5) / 0.5);
      return 'rgb(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ')';
    }

    function draw(ctx, size, dt, time) {
      const short = Math.min(size.width, size.height);

      if (time >= nextDrop && drops.length < options.maxDrops) {
        drops.push({ x: random.range(0.08, 0.92) * size.width, y: random.range(0.1, 0.9) * size.height, born: time });
        nextDrop = time + random.range(0.6, 1.4) * options.dropEvery;
      }
      drops = drops.filter(function (d) {
        return time - d.born < options.ringLife;
      });

      // A tile turns, and lights, as a ring's edge passes over it.
      const cool = Math.exp(-options.cool * dt);
      const ease = Math.min(1, dt / options.turnTime * 3);
      for (const t of tiles) {
        t.glow *= cool;
        for (const d of drops) {
          const dist = Math.hypot(t.cx - d.x, t.cy - d.y);
          const now = (time - d.born) * options.ringSpeed * short;
          const before = (last - d.born) * options.ringSpeed * short;
          if (dist > before && dist <= now) {
            t.turns += 1;
            t.glow = Math.max(t.glow, 1 - (time - d.born) / options.ringLife * 0.45);
          }
        }
        const target = t.base + t.turns;
        t.angle += (target - t.angle) * ease;
      }
      last = time;

      fillBackground(ctx, size, options.ground);

      const half = tileSize / 2;
      ctx.lineCap = 'round';
      for (const t of tiles) {
        const hot = t.glow > 0.04;
        ctx.save();
        ctx.translate(t.cx, t.cy);
        ctx.rotate(t.angle * (Math.PI / 2));
        if (hot) {
          // A soft halo under a lit tile.
          ctx.strokeStyle = colourOf(t.glow);
          ctx.globalAlpha = 0.16 * t.glow;
          ctx.lineWidth = tileSize * 0.34;
          strokeTruchetArcs(ctx, half);
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = colourOf(t.glow);
        ctx.lineWidth = tileSize * (0.1 + 0.07 * t.glow);
        strokeTruchetArcs(ctx, half);
        ctx.restore();
      }
    }

    return { setup: setup, draw: draw };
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

  // The same colour as paletteAt, as [r, g, b] numbers, for pieces that mix colours
  // or write pixels.
  function paletteRgb(palette, fraction) {
    return paletteAt(palette, fraction).match(/\d+/g).map(Number);
  }

  // `count` colours spread evenly along a palette, as [r, g, b] arrays: a lookup table
  // that a piece reads by index instead of blending a colour for every cell.
  function paletteTable(palette, count) {
    const table = [];
    for (let i = 0; i < count; i++) {
      table.push(paletteRgb(palette, i / (count - 1)));
    }
    return table;
  }

  // A grid of about `budget` cells in the window's shape, as { width, height }. The
  // width comes from the shape and the height from the budget, so the count stays
  // close to the budget; neither side is smaller than `least`.
  function gridForBudget(budget, size, least) {
    const aspect = size.width / size.height;
    const width = Math.max(least, Math.round(Math.sqrt(budget * aspect)));
    return { width: width, height: Math.max(least, Math.round(budget / width)) };
  }

  // Like gridForBudget, but each side is worked out from the shape on its own.
  function gridForBudgetBySides(budget, size, least) {
    const aspect = size.width / size.height;
    return {
      width: Math.max(least, Math.round(Math.sqrt(budget * aspect))),
      height: Math.max(least, Math.round(Math.sqrt(budget / aspect))),
    };
  }

  // Follows a mouse or finger anywhere in the window. `onMove(event)` runs while it is
  // down or moving, and `onRest()` when it lifts, is cancelled, or leaves the page.
  function trackWindowPointer(onMove, onRest) {
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerdown', onMove);
    window.addEventListener('pointerup', onRest);
    window.addEventListener('pointercancel', onRest);
    document.documentElement.addEventListener('pointerleave', onRest);
  }

  // Follows a mouse or finger over a canvas. The result's `position` is { x, y } in
  // pixels from the canvas's top left corner while the pointer is there, and null
  // when it is away. A finger's position is also cleared when it lifts, if
  // `clearOnLift` is set. The canvas keeps touch-action: none, so a finger does not scroll.
  function trackCanvasPointer(canvas, clearOnLift) {
    const state = { position: null };
    function pointerFrom(event) {
      const box = canvas.getBoundingClientRect();
      state.position = { x: event.clientX - box.left, y: event.clientY - box.top };
    }
    function away() {
      state.position = null;
    }
    canvas.addEventListener('pointerdown', pointerFrom);
    canvas.addEventListener('pointermove', pointerFrom);
    canvas.addEventListener('pointerleave', away);
    canvas.addEventListener('pointercancel', away);
    if (clearOnLift) {
      canvas.addEventListener('pointerup', function (event) {
        if (event.pointerType !== 'mouse') away();
      });
    }
    return state;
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

  // The size unit most pieces scale their line widths and sizes by: 1 at an
  // 800 px short side, never below 0.8.
  function unitOf(width, height) {
    return Math.max(0.8, Math.min(width, height) / 800);
  }

  // Fills a width by height rectangle with a radial gradient centred on (cx, cy),
  // `inner` at radius r0 and `outer` at radius r1. Pieces use it for the vignette
  // that darkens the corners of the window.
  function fillRadialFade(ctx, cx, cy, r0, r1, inner, outer, width, height) {
    const fade = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
    fade.addColorStop(0, inner);
    fade.addColorStop(1, outer);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, width, height);
  }

  // Sprinkles fine one-pixel specks, light and dark, over a width by height area.
  // The count is (width * height) / divisor, kept within [min, max]. `light` and
  // `dark` are 'r, g, b' strings and `lightAlpha` and `darkAlpha` are [from, to]
  // opacity ranges. Each speck takes its random numbers from `rng` in the order
  // kind, opacity, x, y, so a piece's grain stays the same for a given seed.
  function scatterGrain(ctx, rng, width, height, options) {
    const count = Math.round(clamp((width * height) / options.divisor, options.min, options.max));
    const la = options.lightAlpha;
    const da = options.darkAlpha;
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = rng.next() < 0.5
        ? 'rgba(' + options.light + ',' + rng.range(la[0], la[1]) + ')'
        : 'rgba(' + options.dark + ',' + rng.range(da[0], da[1]) + ')';
      ctx.fillRect(rng.next() * width, rng.next() * height, 1, 1);
    }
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

  // Makes an offscreen canvas the size of the piece's canvas, with the same transform, and paints on it once with
  // paint(context). Pieces use it for static layers (a background, a vignette, a rock) that are drawn again every frame.
  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // Limits a number to [low, high].
  function clamp(value, low, high) {
    return value < low ? low : value > high ? high : value;
  }

  // Linear blend of two numbers, with t from 0 to 1.
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // Smooth ease from 0 at `edge0` to 1 at `edge1`, flat outside them: the clamped, cubic "smoothstep" curve.
  function smoothstep(edge0, edge1, value) {
    const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // A lookup table of 256 colours for a ramp through `stops`, an array of [r, g, b], eased between neighbouring stops.
  // Returns a Uint8Array of 256 * 3 numbers, so a piece reads index * 3 for red, + 1 for green and + 2 for blue.
  function createRamp(stops) {
    const ramp = new Uint8Array(256 * 3);
    for (let i = 0; i < 256; i++) {
      const t = (i / 255) * (stops.length - 1);
      const k = Math.min(stops.length - 2, Math.floor(t));
      const f = t - k;
      const e = f * f * (3 - 2 * f);
      for (let c = 0; c < 3; c++) ramp[i * 3 + c] = stops[k][c] + (stops[k + 1][c] - stops[k][c]) * e;
    }
    return ramp;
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

  // Dense circle packing from large to small. Each attempt's radius shrinks as the attempts
  // go on, from `biggest` to `smallest` (fractions of the shorter side, eased by `power`),
  // and a circle is kept only if it clears every circle kept so far by `gap` pixels. Big
  // circles settle first and ever smaller ones fill the gaps, so little space is left bare.
  // Returns the kept circles as { x, y, r }.
  function packCirclesDescending(rng, size, options) {
    const short = Math.min(size.width, size.height);
    const placed = [];
    for (let i = 0; i < options.attempts; i++) {
      const t = i / options.attempts;
      const r = short * (options.smallest + (options.biggest - options.smallest) * Math.pow(1 - t, options.power)) * rng.range(0.8, 1);
      const x = rng.range(r, size.width - r);
      const y = rng.range(r, size.height - r);
      let fits = true;
      for (let k = 0; k < placed.length; k++) {
        const dx = x - placed[k].x;
        const dy = y - placed[k].y;
        const clearance = r + placed[k].r + options.gap;
        if (dx * dx + dy * dy < clearance * clearance) {
          fits = false;
          break;
        }
      }
      if (fits) placed.push({ x: x, y: y, r: r });
    }
    return placed;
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

      bird.x = wrap(bird.x + bird.vx * dt, size.width);
      bird.y = wrap(bird.y + bird.vy * dt, size.height);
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
  // Where the level crosses one edge of a cell, written to crossX and crossY so that no
  // array is made for every crossing. The cell's top-left corner is (x0, y0), and a, b, c, d are
  // its corner values, clockwise from the top-left.
  let crossX = 0;
  let crossY = 0;
  function contourCrossing(edge, x0, y0, a, b, c, d, level, cell) {
    if (edge === 0) {
      crossX = x0 + ((level - a) / (b - a)) * cell;
      crossY = y0;
    } else if (edge === 1) {
      crossX = x0 + cell;
      crossY = y0 + ((level - b) / (c - b)) * cell;
    } else if (edge === 2) {
      crossX = x0 + ((level - d) / (c - d)) * cell;
      crossY = y0 + cell;
    } else {
      crossX = x0;
      crossY = y0 + ((level - a) / (d - a)) * cell;
    }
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
        for (let k = 0; k < pairs.length; k++) {
          contourCrossing(pairs[k][0], x0, y0, a, b, c, d, level, cell);
          const px = crossX;
          const py = crossY;
          contourCrossing(pairs[k][1], x0, y0, a, b, c, d, level, cell);
          ctx.moveTo(px, py);
          ctx.lineTo(crossX, crossY);
        }
      }
    }
    ctx.stroke();
  }

  // A slime mold simulation that follows the rain on a lake. Thousands of agents crawl over a grid:
  // each reads the trail ahead and to either side, turns toward the stronger, and lays down more as
  // it goes, while the trail spreads and fades. Now and then a raindrop lands and sends out a ring
  // that gives off scent as it widens, so the agents ride it outward and reinforce it into a glowing
  // arc. Returns { setup, draw } for Gallery.animate. Options: rng, cellBudget, agents, speed,
  // senseDistance, senseAngle, turn, jitter, deposit, decay, dropEvery, ringSpeed, ringLife,
  // ringScent, maxRings, brightness (how strongly the trail is lit) and palette (a list of hex colours).
  // Rain is optional: give no dropEvery for none. Optional `hubs` are fixed places, { x, y, start }, as
  // fractions of the window and a start time in seconds, that give off `hubScent` from their start on,
  // so a network of trails grows between them; `hubSpread` is how many cells wide each hub is. Each woken
  // hub also gives off a wide, smooth field that agents can sense from far away, `hubReach` wide (as a
  // fraction of the window's width) and `hubPull` strong, which draws them between hubs. An agent that
  // reaches a woken hub is absorbed there and set going again from another woken hub, so agents keep
  // streaming from hub to hub and do not pile up.
  function createRainSlime(options) {
    const random = options.rng;
    let w = 0;
    let h = 0;
    let trail = null;
    let spread = null;
    let agents = null;
    let rings = [];
    let nextDrop = 0;
    let offscreen = null;
    let offscreenCtx = null;
    let image = null;
    let lut = null;
    let hubField = null;
    let hubFrame = 0;
    let awake = []; // the hubs that have woken, in grid cells
    // With `fluid: true` the simulation steps on a fixed clock of `stepsPerSecond` (60 by default)
    // instead of once a frame, and each frame is painted between the last two steps, so the trails
    // glide at the same pace at 60, 120 or 144 Hz.
    const fluid = !!options.fluid;
    const stepTicker = createTicker(options.stepsPerSecond || 60);
    let before = null; // the trail before the last step, for painting between steps

    function setup(ctx, size) {
      const grid = gridForBudget(options.cellBudget, size, 40);
      w = grid.width;
      h = grid.height;
      trail = new Float32Array(w * h);
      spread = new Float32Array(w * h);
      before = fluid ? new Float32Array(w * h) : null;
      stepTicker.reset();
      hubField = options.hubs && options.hubReach ? new Float32Array(w * h) : null;
      hubFrame = 0;
      agents = new Float32Array(options.agents * 3);
      for (let i = 0; i < options.agents; i++) {
        agents[i * 3] = random.range(0, w);
        agents[i * 3 + 1] = random.range(0, h);
        agents[i * 3 + 2] = random.range(0, Math.PI * 2);
      }
      rings = [];
      nextDrop = 0;
      const pixels = createPixelBuffer(w, h);
      offscreen = pixels.canvas;
      offscreenCtx = pixels.ctx;
      image = pixels.image;
      lut = paletteTable(options.palette, 256);
    }

    function sample(x, y) {
      const ix = Math.min(w - 1, Math.max(0, Math.floor(x)));
      const iy = Math.min(h - 1, Math.max(0, Math.floor(y)));
      return hubField ? trail[iy * w + ix] + hubField[iy * w + ix] * options.hubPull : trail[iy * w + ix];
    }

    // Lets rain fall: a drop lands now and then, and its ring widens and fades.
    function rain(time) {
      if (time >= nextDrop && rings.length < options.maxRings) {
        rings.push({ x: random.range(0.06, 0.94) * w, y: random.range(0.08, 0.92) * h, born: time });
        nextDrop = time + random.range(0.5, 1.5) * options.dropEvery;
      }
      rings = rings.filter(function (r) {
        return time - r.born < options.ringLife;
      });
    }

    // Each ring gives off scent along its circle, which is what draws the agents to it.
    function scentRings(time) {
      for (const ring of rings) {
        const age = time - ring.born;
        const radius = age * options.ringSpeed;
        const strength = options.ringScent * (1 - age / options.ringLife);
        const samples = Math.max(12, Math.ceil(radius * 6.5));
        for (let k = 0; k < samples; k++) {
          const a = (k / samples) * Math.PI * 2;
          const x = Math.floor(ring.x + Math.cos(a) * radius);
          const y = Math.floor(ring.y + Math.sin(a) * radius);
          if (x < 0 || x >= w || y < 0 || y >= h) continue;
          trail[y * w + x] += strength;
        }
      }
    }

    // Each hub, once its time has come, gives off scent from a small patch of cells.
    function scentHubs(time) {
      awake = [];
      for (const hub of options.hubs) {
        if (time >= hub.start) awake.push({ x: hub.x * w, y: hub.y * h });
      }
      if (hubField && hubFrame++ % 12 === 0) {
        // The wide field of the hubs that have woken, worked out again every few frames.
        hubField.fill(0);
        const sigma = options.hubReach * w;
        const range = Math.ceil(sigma * 2.6);
        for (const hub of options.hubs) {
          if (time < hub.start) continue;
          const cx = Math.floor(hub.x * w);
          const cy = Math.floor(hub.y * h);
          for (let y = Math.max(0, cy - range); y <= Math.min(h - 1, cy + range); y++) {
            for (let x = Math.max(0, cx - range); x <= Math.min(w - 1, cx + range); x++) {
              const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
              hubField[y * w + x] += Math.exp(-d2 / (2 * sigma * sigma));
            }
          }
        }
      }
      const reach = options.hubSpread || 0;
      for (const hub of options.hubs) {
        if (time < hub.start) continue;
        const cx = Math.floor(hub.x * w);
        const cy = Math.floor(hub.y * h);
        for (let dy = -reach; dy <= reach; dy++) {
          for (let dx = -reach; dx <= reach; dx++) {
            const x = cx + dx;
            const y = cy + dy;
            if (x < 0 || x >= w || y < 0 || y >= h) continue;
            trail[y * w + x] += options.hubScent;
          }
        }
      }
    }

    function step() {
      const sense = options.senseDistance;
      for (let i = 0; i < options.agents; i++) {
        let x = agents[i * 3];
        let y = agents[i * 3 + 1];
        let heading = agents[i * 3 + 2];
        const ahead = sample(x + Math.cos(heading) * sense, y + Math.sin(heading) * sense);
        const left = sample(x + Math.cos(heading - options.senseAngle) * sense, y + Math.sin(heading - options.senseAngle) * sense);
        const right = sample(x + Math.cos(heading + options.senseAngle) * sense, y + Math.sin(heading + options.senseAngle) * sense);
        if (ahead >= left && ahead >= right) {
          // Keep going straight.
        } else if (left > right) {
          heading -= options.turn;
        } else {
          heading += options.turn;
        }
        heading += (random.next() - 0.5) * options.jitter * 2;
        // Agents bounce off the edges rather than wrapping, so none can circle the whole grid.
        x += Math.cos(heading) * options.speed;
        y += Math.sin(heading) * options.speed;
        if (x < 0 || x >= w) {
          heading = Math.PI - heading;
          x = Math.min(w - 0.01, Math.max(0, x));
        }
        if (y < 0 || y >= h) {
          heading = -heading;
          y = Math.min(h - 0.01, Math.max(0, y));
        }
        if (awake.length > 1) {
          // An agent that reaches a woken hub is absorbed, and starts again from another woken hub.
          for (let k = 0; k < awake.length; k++) {
            const dx = x - awake[k].x;
            const dy = y - awake[k].y;
            if (dx * dx + dy * dy < 9) {
              let to = Math.floor(random.next() * awake.length);
              if (to === k) to = (to + 1) % awake.length;
              x = awake[to].x;
              y = awake[to].y;
              heading = random.range(0, Math.PI * 2);
              break;
            }
          }
        }
        agents[i * 3] = x;
        agents[i * 3 + 1] = y;
        agents[i * 3 + 2] = heading;
        trail[Math.floor(y) * w + Math.floor(x)] += options.deposit;
      }

      // Spread each cell over its neighbours and fade it.
      for (let y = 0; y < h; y++) {
        const up = wrap(y - 1, h) * w;
        const row = y * w;
        const down = wrap(y + 1, h) * w;
        for (let x = 0; x < w; x++) {
          const left = wrap(x - 1, w);
          const right = wrap(x + 1, w);
          const sum =
            trail[up + left] + trail[up + x] + trail[up + right] +
            trail[row + left] + trail[row + x] * 2 + trail[row + right] +
            trail[down + left] + trail[down + x] + trail[down + right];
          const value = (sum / 10) * options.decay;
          spread[row + x] = value > 6 ? 6 : value;
        }
      }
      const swap = trail;
      trail = spread;
      spread = swap;
    }

    function draw(ctx, size, dt, time) {
      let mixAt = 1;
      if (fluid) {
        // Scent is laid once a step, like the agents' trail, so it too keeps its pace.
        if (options.dropEvery) rain(time);
        const steps = Math.min(stepTicker.ticks(dt), 6);
        for (let n = 0; n < steps; n++) {
          if (options.dropEvery) scentRings(time);
          if (options.hubs) scentHubs(time);
          if (n === steps - 1) before.set(trail);
          step();
        }
        mixAt = stepTicker.fraction();
      } else {
        if (options.dropEvery) {
          rain(time);
          scentRings(time);
        }
        if (options.hubs) scentHubs(time);
        step();
      }

      const data = image.data;
      for (let i = 0; i < w * h; i++) {
        const value = fluid ? before[i] + (trail[i] - before[i]) * mixAt : trail[i];
        const c = lut[Math.floor(Math.min(1, value * options.brightness) * 255)];
        data[i * 4] = c[0];
        data[i * 4 + 1] = c[1];
        data[i * 4 + 2] = c[2];
        data[i * 4 + 3] = 255;
      }
      offscreenCtx.putImageData(image, 0, 0);
      drawStretched(ctx, offscreen, size, true);
    }

    return { setup: setup, draw: draw };
  }

  // A grid of falling sand. Each cell is empty, stone, or a grain, held in `kind` (0 empty, 1 stone,
  // 2 and up a grain of that colour) with a brightness for it in `tone` (0 to 255). `reset(cols, rows)`
  // makes a fresh empty grid, and `step()` moves every grain that has room: it falls, or slides down
  // a slope, with a chance of `fallChance` on each step, so the sand falls softly. The caller lays
  // the stone, feeds grains in at the top, and paints the grid. `rng` supplies the random numbers.
  function createSandGrid(rng, fallChance) {
    let cols = 0;
    let rows = 0;
    let leftFirst = false;
    const grid = { kind: null, tone: null };

    grid.reset = function (columns, rowCount) {
      cols = columns;
      rows = rowCount;
      grid.kind = new Uint8Array(cols * rows);
      grid.tone = new Uint8Array(cols * rows);
    };

    grid.step = function () {
      const kind = grid.kind;
      const tone = grid.tone;
      leftFirst = !leftFirst;
      for (let y = rows - 2; y >= 0; y--) {
        for (let k = 0; k < cols; k++) {
          const x = leftFirst ? k : cols - 1 - k;
          const i = y * cols + x;
          if (kind[i] < 2) continue;
          if (rng.next() > fallChance) continue;
          const below = i + cols;
          let target = -1;
          if (kind[below] === 0) {
            target = below;
          } else {
            const dir = rng.next() < 0.5 ? -1 : 1;
            for (let t = 0; t < 2 && target < 0; t++) {
              const d = t === 0 ? dir : -dir;
              const nx = x + d;
              if (nx < 0 || nx >= cols) continue;
              if (kind[i + d] === 0 && kind[below + d] === 0) target = below + d;
            }
          }
          if (target >= 0) {
            kind[target] = kind[i];
            tone[target] = tone[i];
            kind[i] = 0;
          }
        }
      }
    };

    return grid;
  }

  // A strange attractor drawn point by point as a glowing density. Each new point follows from the last
  // by the two formulas x' = sin(a y) + c cos(a x) and y' = sin(b x) + d cos(b y), so the sequence
  // wanders for ever without repeating. Tens of thousands are laid down every frame into a grid that
  // counts how often each cell is visited; the counts fade a little each frame, and are shaded through
  // `palette` by their logarithm, so rarely visited cells glow faintly and the places the points keep
  // returning to shine. Returns { setup, draw }; `draw(ctx, size, time)` lays the points, paints the grid
  // and stretches it over the window. Options: cellBudget, pointsPerFrame, fade, extent (the figure's
  // reach, about [-extent, extent]), palette, x0 and y0 (where the first point starts), and
  // constants(time), which gives { a, b, c, d }.
  function createAttractorDensity(options) {
    let x = options.x0;
    let y = options.y0;
    let w = 0;
    let h = 0;
    let density = null;
    let offscreen = null;
    let offscreenCtx = null;
    let image = null;
    let lut = null;
    let peak = 1; // the busiest cell's count, followed smoothly, so the brightness stays steady

    function setup(ctx, size) {
      const grid = gridForBudget(options.cellBudget, size, 40);
      w = grid.width;
      h = grid.height;
      density = new Float32Array(w * h);
      const pixels = createPixelBuffer(w, h);
      offscreen = pixels.canvas;
      offscreenCtx = pixels.ctx;
      image = pixels.image;
      lut = paletteTable(options.palette, 256);
      peak = 1;
    }

    function lay(time) {
      const k = options.constants(time);
      const scale = Math.min(w, h) / 2 / options.extent;
      const cx = w / 2;
      const cy = h / 2;
      for (let i = 0; i < options.pointsPerFrame; i++) {
        const nx = Math.sin(k.a * y) + k.c * Math.cos(k.a * x);
        const ny = Math.sin(k.b * x) + k.d * Math.cos(k.b * y);
        x = nx;
        y = ny;
        const gx = Math.floor(cx + x * scale);
        const gy = Math.floor(cy - y * scale);
        if (gx >= 0 && gx < w && gy >= 0 && gy < h) density[gy * w + gx] += 1;
      }
    }

    function paint() {
      const data = image.data;
      let top = 0;
      for (let i = 0; i < density.length; i++) {
        density[i] *= options.fade;
        if (density[i] > top) top = density[i];
      }
      peak += (Math.max(1, top) - peak) * 0.05;
      const norm = 1 / Math.log(1 + peak * 0.6);
      for (let i = 0; i < density.length; i++) {
        const level = Math.min(1, Math.log(1 + density[i] * 0.6) * norm);
        const c = lut[Math.floor(level * 255)];
        const o = i * 4;
        data[o] = c[0];
        data[o + 1] = c[1];
        data[o + 2] = c[2];
        data[o + 3] = 255;
      }
      offscreenCtx.putImageData(image, 0, 0);
    }

    function draw(ctx, size, time) {
      lay(time);
      paint();
      drawStretched(ctx, offscreen, size, true);
    }

    return { setup: setup, draw: draw };
  }

  // The cells of a Hilbert curve of the given order, in the order the curve visits them. A Hilbert curve is
  // one unbroken line that folds back on itself until it has visited every cell of a square grid, 2^order
  // cells on a side, exactly once, and each step moves to a neighbouring cell. Returns { n, count, xs, ys }:
  // the grid's side, the number of cells, and each cell's column and row along the curve.
  function hilbertCells(order) {
    const n = Math.pow(2, order);
    const count = n * n;
    const xs = new Float32Array(count);
    const ys = new Float32Array(count);
    for (let d = 0; d < count; d++) {
      // The standard folding of the square, turn by turn.
      let x = 0;
      let y = 0;
      let t = d;
      for (let k = 1; k < n; k *= 2) {
        const rx = 1 & (t >> 1);
        const ry = 1 & (t ^ rx);
        if (ry === 0) {
          if (rx === 1) {
            x = k - 1 - x;
            y = k - 1 - y;
          }
          const swap = x;
          x = y;
          y = swap;
        }
        x += k * rx;
        y += k * ry;
        t >>= 2;
      }
      xs[d] = x;
      ys[d] = y;
    }
    return { n: n, count: count, xs: xs, ys: ys };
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
            const index = wrap(y, h) * w + wrap(x, w);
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
        const up = wrap(y - 1, h) * w;
        const row = y * w;
        const down = wrap(y + 1, h) * w;
        for (let x = 0; x < w; x++) {
          const left = wrap(x - 1, w);
          const right = wrap(x + 1, w);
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

  global.Gallery = {
    createRandom: createRandom,
    createNoise: createNoise,
    createLayeredNoise: createLayeredNoise,
    createTrailField: createTrailField,
    createTicker: createTicker,
    fillBackground: fillBackground,
    seedFromUrl: seedFromUrl,
    hypotrochoidPoint: hypotrochoidPoint,
    strokeHypotrochoid: strokeHypotrochoid,
    createRingCentres: createRingCentres,
    ringsAt: ringsAt,
    ringWave: ringWave,
    createTruchetTiles: createTruchetTiles,
    createTruchetRipples: createTruchetRipples,
    createGrainPattern: createGrainPattern,
    packCircles: packCircles,
    packCirclesDescending: packCirclesDescending,
    createSandpile: createSandpile,
    createGrayScott: createGrayScott,
    hilbertCells: hilbertCells,
    createAttractorDensity: createAttractorDensity,
    createSandGrid: createSandGrid,
    createRainSlime: createRainSlime,
    createGrowingLoop: createGrowingLoop,
    createBoids: createBoids,
    growBranchTree: growBranchTree,
    strokeContourLevel: strokeContourLevel,
    stepBoids: stepBoids,
    buildLSystemLevels: buildLSystemLevels,
    fillRadialGlow: fillRadialGlow,
    paletteAt: paletteAt,
    paletteRgb: paletteRgb,
    paletteTable: paletteTable,
    gridForBudget: gridForBudget,
    gridForBudgetBySides: gridForBudgetBySides,
    trackWindowPointer: trackWindowPointer,
    trackCanvasPointer: trackCanvasPointer,
    TAU: Math.PI * 2,
    fillLinearSky: fillLinearSky,
    unitOf: unitOf,
    fillRadialFade: fillRadialFade,
    scatterGrain: scatterGrain,
    wrap: wrap,
    createPixelBuffer: createPixelBuffer,
    drawStretched: drawStretched,
    mix: mix,
    layer: layer,
    clamp: clamp,
    lerp: lerp,
    smoothstep: smoothstep,
    createRamp: createRamp,
    drawChevron: drawChevron,
    drawLSystemGrowth: drawLSystemGrowth,
    strokeTruchetArcs: strokeTruchetArcs,
    palettes: palettes,
    animate: animate,
  };
})(window);
