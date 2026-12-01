// The Branches Release Their Birds: recursive branching at the foot of a black
// sky, and above it a flock of white birds in V formation, led by one red bird.
// The tree is grown recursively and sways slowly. The flock travels a looping
// path across the window, each bird keeping its place in the formation.
(function () {
  'use strict';

  const DEFAULT_SEED = 4343;
  const BACKGROUND = '#050505';
  const INK = '#f2f2f0';
  const RED = '#d72620';
  const MAX_DEPTH = 7;
  const TRUNK_FRACTION = 0.16; // trunk length as a fraction of the shorter side
  const WIDTH_RATIO = 0.7;
  const SWAY_SPEED = 0.15; // radians per second of the wind's phase
  const SWAY_AMOUNT = 0.01; // per depth level, so tips move furthest
  const BASE_Y = 0.97; // the tree's foot, as a fraction of the height
  const BIRD_COUNT = 13;
  const FLOCK_SPEED = 0.03; // radians per second the flock travels its path
  const FLOCK_HEIGHT = 0.28; // how high the flock flies, as a fraction of the height
  const FORMATION_GAP = 0.035; // spacing of birds in the V, as a fraction of the shorter side
  const BIRD_SIZE = 6; // half the wingspan of each bird, in pixels

  // Add ?seed=<number> to the URL for a different tree and flock.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let nodes = [];
  let angles = new Float64Array(0);
  let ends = new Float64Array(0);
  let base = { x: 0, y: 0, trunkWidth: 0 };

  // Rebuilds the tree for the window's size. The seed is recreated here, so
  // the same seed gives the same tree at every size.
  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    const short = Math.min(size.width, size.height);
    nodes = Gallery.growBranchTree(rng, {
      maxDepth: MAX_DEPTH,
      trunkLength: short * TRUNK_FRACTION,
      trunkWidth: short * 0.016,
      widthRatio: WIDTH_RATIO,
      lengthMin: 0.7,
      lengthMax: 0.8,
      spreadMin: 0.35,
      spreadMax: 0.5,
      threeWayChance: 0.4,
    });
    angles = new Float64Array(nodes.length);
    ends = new Float64Array(nodes.length * 2);
    base = { x: size.width / 2, y: size.height * BASE_Y, trunkWidth: short * 0.016 };
  }

  // Works out where each branch ends this frame, sway included.
  function placeTree(time) {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const startX = node.parent < 0 ? base.x : ends[node.parent * 2];
      const startY = node.parent < 0 ? base.y : ends[node.parent * 2 + 1];
      const parentAngle = node.parent < 0 ? -Math.PI / 2 : angles[node.parent];
      const sway = SWAY_AMOUNT * node.depth * Math.sin(SWAY_SPEED * time + node.phase);
      const angle = parentAngle + node.angle + sway;
      angles[i] = angle;
      ends[i * 2] = startX + Math.cos(angle) * node.length;
      ends[i * 2 + 1] = startY + Math.sin(angle) * node.length;
    }
  }

  // The pointer's place, and the flock's gentle lean toward it. The lean eases
  // toward the pointer and back to rest when the pointer leaves or lifts.
  const POINTER_LEAN = 0.06; // how far the flock leans, as a fraction of the window
  const LEAN_EASE = 1.2; // how quickly the flock follows the pointer, per second
  let pointer = null;
  let leanX = 0;
  let leanY = 0;

  function trackPointer(event) {
    pointer = { x: event.clientX / window.innerWidth, y: event.clientY / window.innerHeight };
  }

  function forgetPointer() {
    pointer = null;
  }

  window.addEventListener('pointermove', trackPointer);
  window.addEventListener('pointerdown', trackPointer);
  window.addEventListener('pointerup', forgetPointer);
  window.addEventListener('pointercancel', forgetPointer);
  document.documentElement.addEventListener('pointerleave', forgetPointer);

  // Eases the lean toward the pointer, or back to zero without one.
  function updateLean(dt) {
    const targetX = pointer ? (pointer.x - 0.5) * 2 * POINTER_LEAN : 0;
    const targetY = pointer ? (pointer.y - 0.5) * 2 * POINTER_LEAN : 0;
    const follow = 1 - Math.exp(-LEAN_EASE * dt);
    leanX += (targetX - leanX) * follow;
    leanY += (targetY - leanY) * follow;
  }

  // Where the flock's leader is, and which way it is heading, at a time.
  function leaderAt(size, time) {
    const angle = FLOCK_SPEED * time;
    return {
      x: size.width * (0.5 + 0.4 * Math.sin(angle) + leanX),
      y: size.height * (FLOCK_HEIGHT + 0.05 * Math.sin(2 * angle) + leanY),
      heading: Math.cos(angle) * 0.4 * FLOCK_SPEED * size.width + Math.PI, // tangent of the path
    };
  }

  // A bird as a chevron, its point toward the heading.
  const drawBird = (ctx, x, y, heading, size) => Gallery.drawChevron(ctx, x, y, heading, BIRD_SIZE * size);

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    updateLean(dt);
    placeTree(time);
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const startX = node.parent < 0 ? base.x : ends[node.parent * 2];
      const startY = node.parent < 0 ? base.y : ends[node.parent * 2 + 1];
      ctx.lineWidth = node.width;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(ends[i * 2], ends[i * 2 + 1]);
      ctx.stroke();
    }

    // The flock: birds in a V behind the leader, all turning with its path.
    const leader = leaderAt(size, time);
    const short = Math.min(size.width, size.height);
    const gap = FORMATION_GAP * short;
    ctx.lineWidth = 1.5;
    for (let k = 0; k < BIRD_COUNT; k++) {
      const row = Math.ceil(k / 2);
      const side = k === 0 ? 0 : k % 2 === 1 ? 1 : -1;
      const back = row * gap;
      const across = side * row * gap * 0.7;
      const bx = leader.x - Math.cos(leader.heading) * back - Math.sin(leader.heading) * across;
      const by = leader.y - Math.sin(leader.heading) * back + Math.cos(leader.heading) * across;
      if (k === 0) {
        ctx.strokeStyle = RED;
        drawBird(ctx, bx, by, leader.heading, 1.4);
      } else {
        ctx.strokeStyle = INK;
        drawBird(ctx, bx, by, leader.heading, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
