// Part builders: every structure the game or a shot can stage, assembled from
// the engine's particles and constraints. Each builder registers its part in
// world.parts (kind, who built it, its particles and constraints) so the game
// can find it again — the cart body, the mill, the crate, the lantern.
//
// Two rules run through every builder. First, a joint shared by several beams
// is one particle, never a stack of coincident ones: findParticleAt reuses a
// live joint within a couple of pixels. Second, deck joints and anchors are
// not solid: a wheel rim or a crate corner wedges against a solid joint
// particle and locks, so the joints a vehicle rolls over are ghosts.

import { GROUND_Y, MILL } from './config.js';
import { addConstraint, addParticle } from './physics.js';

export function findParticleAt(world, x, y, tol = 2.5) {
  for (let i = 0; i < world.particles.length; i += 1) {
    const p = world.particles[i];
    if (p.dead) continue;
    if (Math.abs(p.x - x) <= tol && Math.abs(p.y - y) <= tol) return i;
  }
  return -1;
}

function joint(world, x, y, opts = {}) {
  const found = findParticleAt(world, x, y);
  if (found !== -1) return found;
  return addParticle(world, x, y, opts);
}

function register(world, part) {
  world.parts.push(part);
  return part;
}

/** A pinned joint: an anchor holds whatever is tied to it, and nothing else. */
export function buildAnchor(world, x, y) {
  return addParticle(world, x, y, { pinned: true, r: 4, solid: false });
}

/**
 * A beam between two points, reusing a joint that is already there. Used by
 * the gap contract's test truss as well as by the builders below.
 */
export function buildBeam(world, x1, y1, x2, y2, material = 'wood') {
  const a = joint(world, x1, y1);
  const b = joint(world, x2, y2);
  const ci = addConstraint(world, a, b, { kind: 'beam', material, stiffness: 1 });
  return register(world, { kind: 'beam', builtBy: 'script', particles: [a, b], constraints: [ci] });
}

/** A rope chain between two points, sagging in `segments` links. */
export function buildRope(world, x1, y1, x2, y2, segments = 6) {
  const particles = [joint(world, x1, y1)];
  const constraints = [];
  let prev = particles[0];
  for (let i = 1; i < segments; i += 1) {
    const t = i / segments;
    const p = addParticle(world, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, { r: 2 });
    particles.push(p);
    constraints.push(addConstraint(world, prev, p, { kind: 'rope', material: 'rope', stiffness: 1 }));
    prev = p;
  }
  const end = joint(world, x2, y2);
  particles.push(end);
  constraints.push(addConstraint(world, prev, end, { kind: 'rope', material: 'rope', stiffness: 1 }));
  return register(world, { kind: 'rope', builtBy: 'script', particles, constraints });
}

/** A single heavy ball. */
export function buildBall(world, x, y, r = 16, weight = 2) {
  const p = addParticle(world, x, y, { r, w: weight });
  return register(world, { kind: 'ball', builtBy: 'script', particles: [p], constraints: [] });
}

/**
 * The iron crate: a 48px box whose corners weigh 3 each. Its own beams are
 * unbreakable — the crate is the objective, it must not fall apart in the
 * player's hands while it is dragged across a bridge.
 */
export function buildCrate(world, cx, cy) {
  const h = 24;
  const corners = [
    addParticle(world, cx - h, cy - h, { r: 6, w: 3 }),
    addParticle(world, cx + h, cy - h, { r: 6, w: 3 }),
    addParticle(world, cx + h, cy + h, { r: 6, w: 3 }),
    addParticle(world, cx - h, cy + h, { r: 6, w: 3 }),
  ];
  const constraints = [];
  const edge = (a, b) => constraints.push(addConstraint(world, a, b, {
    kind: 'beam', material: 'wood', stiffness: 1, breakImpulse: null,
  }));
  edge(corners[0], corners[1]);
  edge(corners[1], corners[2]);
  edge(corners[2], corners[3]);
  edge(corners[3], corners[0]);
  // One diagonal brace keeps the box square without ever blocking a wheel.
  constraints.push(addConstraint(world, corners[0], corners[2], {
    kind: 'brace', material: 'wood', stiffness: 1, breakImpulse: null,
  }));
  return register(world, { kind: 'crate', builtBy: 'script', particles: corners, constraints });
}

/**
 * A wheel: a heavy hub, eight rim joints, unbreakable spokes and a solid rim
 * the ground can push against. particles[0] is the hub.
 */
export function buildWheel(world, x, y, r = 24) {
  const hub = addParticle(world, x, y, { r: 6, w: 1.5 });
  const rim = [];
  const constraints = [];
  const N = 8;
  for (let i = 0; i < N; i += 1) {
    const a = (i / N) * Math.PI * 2;
    rim.push(addParticle(world, x + Math.cos(a) * r, y + Math.sin(a) * r, { r: 4 }));
  }
  for (let i = 0; i < N; i += 1) {
    constraints.push(addConstraint(world, hub, rim[i], {
      kind: 'spoke', material: 'steel', stiffness: 1, breakImpulse: null,
    }));
    const next = rim[(i + 1) % N];
    constraints.push(addConstraint(world, rim[i], next, {
      kind: 'rim', material: 'steel', stiffness: 1, breakImpulse: null,
    }));
  }
  return register(world, {
    kind: 'wheel', builtBy: 'script', particles: [hub, ...rim], constraints,
  });
}

/**
 * A box of width `w` and height `h`. `hollow` leaves the bottom and side
 * edges as braces (non-solid), so a wheel under the body never locks on a
 * beam at hub height; only the top edge stays a solid beam the rim can never
 * reach.
 */
export function buildBox(world, cx, cy, w, h, material = 'wood', hollow = false) {
  const hw = w / 2;
  const hh = h / 2;
  const corners = [
    addParticle(world, cx - hw, cy - hh, { r: 4 }),
    addParticle(world, cx + hw, cy - hh, { r: 4 }),
    addParticle(world, cx + hw, cy + hh, { r: 4 }),
    addParticle(world, cx - hw, cy + hh, { r: 4 }),
  ];
  const constraints = [];
  const edge = (a, b, kind) => constraints.push(addConstraint(world, a, b, {
    kind, material, stiffness: 1,
  }));
  edge(corners[0], corners[1], 'beam');
  edge(corners[1], corners[2], hollow ? 'brace' : 'beam');
  edge(corners[2], corners[3], hollow ? 'brace' : 'beam');
  edge(corners[3], corners[0], hollow ? 'brace' : 'beam');
  return register(world, { kind: 'box', builtBy: 'script', particles: corners, constraints });
}

/**
 * The Old Mill: three storeys of cross-braced timber, 190 wide and 300 tall,
 * standing on the ground on its own joints. Segmented columns share one joint
 * per floor, so the load runs down the columns instead of through the
 * diagonals: a single 180px column with floating floor joints pushed all its
 * load through 45-degree ties and folded.
 */
export function buildMill(world) {
  const cols = [MILL.x, MILL.x + MILL.w / 2, MILL.x + MILL.w];
  const floors = [MILL.y, MILL.y - 100, MILL.y - 200, MILL.y - 300];
  const grid = [];
  for (let f = 0; f < floors.length; f += 1) {
    grid.push(cols.map((x) => joint(world, x, floors[f])));
  }
  const particles = grid.flat();
  const constraints = [];
  const beam = (a, b) => constraints.push(addConstraint(world, a, b, {
    kind: 'beam', material: 'wood', stiffness: 1,
  }));
  for (let f = 0; f < floors.length - 1; f += 1) {
    for (let c = 0; c < cols.length; c += 1) beam(grid[f][c], grid[f + 1][c]);
    for (let c = 0; c < cols.length - 1; c += 1) beam(grid[f][c], grid[f][c + 1]);
    for (let c = 0; c < cols.length - 1; c += 1) {
      beam(grid[f][c], grid[f + 1][c + 1]);
      beam(grid[f][c + 1], grid[f + 1][c]);
    }
  }
  for (let c = 0; c < cols.length - 1; c += 1) beam(grid[3][c], grid[3][c + 1]);
  const part = register(world, { kind: 'mill', builtBy: 'script', particles, constraints });
  // The joints that start on the ground line never count as "fallen".
  part.ground = particles.filter((pi) => world.particles[pi].y >= MILL.y - 1);
  return part;
}

/**
 * A three-storey X-braced tower with a mast and a lantern on top. The lantern
 * hangs from the mast tip on a short stiff beam, so it stays above the
 * sky-hook line while the tower stands.
 */
export function buildTower(world, baseX, groundY = GROUND_Y) {
  const cols = [baseX, baseX + 60, baseX + 120];
  const storeyH = 150;
  const floors = [groundY, groundY - storeyH, groundY - 2 * storeyH, groundY - 3 * storeyH];
  const grid = [];
  for (let f = 0; f < floors.length; f += 1) {
    grid.push(cols.map((x) => joint(world, x, floors[f])));
  }
  const particles = grid.flat();
  const constraints = [];
  const beam = (a, b) => constraints.push(addConstraint(world, a, b, {
    kind: 'beam', material: 'wood', stiffness: 1,
  }));
  for (let f = 0; f < floors.length - 1; f += 1) {
    for (let c = 0; c < cols.length; c += 1) beam(grid[f][c], grid[f + 1][c]);
    for (let c = 0; c < cols.length - 1; c += 1) beam(grid[f][c], grid[f][c + 1]);
    for (let c = 0; c < cols.length - 1; c += 1) {
      beam(grid[f][c], grid[f + 1][c + 1]);
      beam(grid[f][c + 1], grid[f + 1][c]);
    }
  }
  for (let c = 0; c < cols.length - 1; c += 1) beam(grid[3][c], grid[3][c + 1]);
  // Mast from the top centre, lantern on a short beam below its tip.
  const mastTop = joint(world, baseX + 60, floors[3] - 40);
  beam(grid[3][1], mastTop);
  const lantern = addParticle(world, baseX + 60, floors[3] - 20, { r: 12, w: 1 });
  const lanternBeam = addConstraint(world, mastTop, lantern, {
    kind: 'beam', material: 'steel', stiffness: 1, breakImpulse: null,
  });
  constraints.push(lanternBeam);
  particles.push(mastTop, lantern);
  const part = register(world, {
    kind: 'tower', builtBy: 'script', particles, constraints,
  });
  // The lantern is its own part, so a shot or a contract can ask for its centre.
  part.lantern = register(world, {
    kind: 'lantern', builtBy: 'script', particles: [lantern], constraints: [lanternBeam],
  });
  return part;
}

/**
 * A truss across the chasm. Deck joints sit on the ground line, the top chord
 * 62px above them, zigzag diagonals between. `full` adds the second diagonal
 * per cell (a rigid truss); the ladder form has one diagonal per cell and can
 * be broken. Deck joints are not solid, so a wheel or crate corner rolls over
 * them instead of wedging. `anchored` pins the two end joints to the docks:
 * unanchored, a broken span has nothing to hang from and falls into the pit.
 */
export function buildTrussBridge(world, full, material = 'wood', anchored = true) {
  const deckY = GROUND_Y;
  const topY = GROUND_Y - 62;
  const xs = [540, 600, 660, 720, 780];
  const topXs = [570, 630, 690, 750];
  // End anchors hold the span: pinned, never solid. The deck joints reuse
  // them, so each end is one particle, not a stack of coincident ones.
  if (anchored) {
    buildAnchor(world, 540, deckY);
    buildAnchor(world, 780, deckY);
  }
  const deck = xs.map((x) => {
    const p = joint(world, x, deckY);
    world.particles[p].solid = false;
    return p;
  });
  const top = topXs.map((x) => joint(world, x, topY));
  const particles = [...deck, ...top];
  const constraints = [];
  const beam = (a, b) => constraints.push(addConstraint(world, a, b, {
    kind: 'beam', material, stiffness: 1,
  }));
  for (let i = 0; i < deck.length - 1; i += 1) beam(deck[i], deck[i + 1]);
  for (let i = 0; i < top.length - 1; i += 1) beam(top[i], top[i + 1]);
  for (let i = 0; i < top.length; i += 1) {
    beam(deck[i], top[i]);
    beam(top[i], deck[i + 1]);
    if (full) beam(deck[i + 1], top[i]);
  }
  return register(world, {
    kind: 'truss', builtBy: 'script', particles, constraints,
  });
}

/**
 * A drive cart: two wheels and a hollow box body riding on them. Staged
 * mid-span for the bridge shot; the motor skids rather than rolls on a bare
 * truss, so the shot places the cart instead of driving it in.
 */
export function buildCart(world, x, groundY = GROUND_Y) {
  const wheelR = 18;
  const left = buildWheel(world, x - 32, groundY - wheelR, wheelR);
  const right = buildWheel(world, x + 32, groundY - wheelR, wheelR);
  // The body rides just above the rims: its bottom edge clears the rim tops
  // (hub height minus the radius) by more than the two radii, so no corner
  // ever sits inside a wheel.
  const body = buildBox(world, x, groundY - wheelR * 2 - 23, 76, 30, 'wood', true);
  const constraints = [...body.constraints];
  const link = (a, b) => constraints.push(addConstraint(world, a, b, {
    kind: 'beam', material: 'steel', stiffness: 1, breakImpulse: null,
  }));
  // Body corners down to the hubs: diagonals, never at hub height.
  link(body.particles[3], left.particles[0]);
  link(body.particles[2], right.particles[0]);
  return { kind: 'cart', builtBy: 'script', wheels: [left, right], body, constraints };
}

/** The centre of a part: the mean of its live particles. */
export function partCenter(world, part) {
  let x = 0;
  let y = 0;
  let n = 0;
  for (const pi of part.particles) {
    const p = world.particles[pi];
    if (!p || p.dead) continue;
    x += p.x;
    y += p.y;
    n += 1;
  }
  if (n === 0) return null;
  return { x: x / n, y: y / n };
}
