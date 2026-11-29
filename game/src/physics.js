// TUMBLEWORKS verlet engine: position-based dynamics, no library, no network.
// Particles carry a position and a previous position (their velocity is the
// difference); constraints are distance links relaxed over several passes per
// substep. Nothing here touches the DOM, so the same module runs in the browser
// and in the headless logic tests.
//
// Breaking is force-based, not stretch-based. Each constraint records the
// solver correction of its first relaxation pass per substep as its "impulse"
// (px). A constraint snaps only after its impulse stays over its material
// limit for PHYSICS.breakSustain consecutive frames, so a landing spike or a
// tower's sway never kills a healthy structure.

import { GROUND_Y, PHYSICS } from './config.js';

export function createWorld(opts = {}) {
  return {
    particles: [],
    constraints: [],
    statics: [],
    parts: [],
    breaks: 0,
    drive: false,
    time: 0,
    gravity: opts.gravity ?? PHYSICS.gravity,
    substeps: opts.substeps ?? PHYSICS.substeps,
    passes: opts.passes ?? PHYSICS.passes,
  };
}

// ---- construction ------------------------------------------------------------

/** A point mass. `w` is its weight (gravity scales with it); `r` its radius. */
export function addParticle(world, x, y, opts = {}) {
  const index = world.particles.length;
  world.particles.push({
    x, y, px: x, py: y,
    w: opts.w ?? 1,
    r: opts.r ?? 1.5,
    pinned: opts.pinned ?? false,
    solid: opts.solid ?? true,
    dead: false,
  });
  return index;
}

export function addStatic(world, x1, y1, x2, y2) {
  const index = world.statics.length;
  world.statics.push({ x1, y1, x2, y2 });
  return index;
}

function materialLimit(material) {
  const table = PHYSICS.breakImpulse;
  return material in table ? table[material] : Infinity;
}

/**
 * A distance link. `kind` is beam | brace | rope | spring | spoke | rim.
 * Breaking: `breakImpulse: null` means unbreakable (spokes, rim, springs, a
 * crate's own beams). `breakAt` is an explicit impulse limit for the link.
 * Otherwise the material's limit from config applies. Ropes only pull when
 * stretched; springs are soft both ways; beams and braces are stiff.
 */
export function addConstraint(world, a, b, opts = {}) {
  const kind = opts.kind ?? 'beam';
  const material = opts.material ?? 'wood';
  let limit;
  if ('breakImpulse' in opts) limit = opts.breakImpulse;
  else if ('breakAt' in opts) limit = opts.breakAt;
  else limit = materialLimit(material);
  const pa = world.particles[a];
  const pb = world.particles[b];
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const index = world.constraints.length;
  world.constraints.push({
    a, b,
    rest: Math.hypot(dx, dy),
    kind, material,
    stiffness: opts.stiffness ?? 1,
    limit,
    impulse: 0,
    over: 0,
    dead: false,
    // Beams, struts, rims and spokes are solid segments a particle can rest
    // on; ropes, springs and braces are not.
    solid: kind === 'beam' || kind === 'rim' || kind === 'spoke',
  });
  return index;
}

export function worldConstraintCount(world) {
  let n = 0;
  for (const c of world.constraints) if (!c.dead) n += 1;
  return n;
}

export function worldParticleCount(world) {
  let n = 0;
  for (const p of world.particles) if (!p.dead) n += 1;
  return n;
}

// ---- integration ---------------------------------------------------------------

function integrate(world) {
  const g = world.gravity / world.substeps;
  const damp = PHYSICS.damping;
  const wind = world.wind ?? 0;
  for (const p of world.particles) {
    if (p.dead || p.pinned) continue;
    const vx = (p.x - p.px) * damp;
    const vy = (p.y - p.py) * damp;
    p.px = p.x;
    p.py = p.y;
    p.x += vx + wind;
    p.y += vy + g * p.w;
  }
}

// ---- constraints -----------------------------------------------------------------

function solveConstraints(world, recordImpulse) {
  const list = world.constraints;
  for (let pass = 0; pass < world.passes; pass += 1) {
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (c.dead) continue;
      const pa = world.particles[c.a];
      const pb = world.particles[c.b];
      if (pa.dead || pb.dead) continue;
      let dx = pb.x - pa.x;
      let dy = pb.y - pa.y;
      let d = Math.hypot(dx, dy);
      if (d === 0) continue; // Coincident joints: no axis, no impulse, no snap.
      const diff = d - c.rest;
      // A rope only pulls when stretched; it never pushes its ends apart.
      if (c.kind === 'rope' && diff <= 0) continue;
      const nx = dx / d;
      const ny = dy / d;
      // The first pass is the honest load reading; later passes ping-pong
      // between a tall structure's joints and would inflate it.
      if (recordImpulse && pass === 0) {
        const push = Math.abs(diff) * c.stiffness;
        if (push > c.impulse) c.impulse = push;
      }
      const stiff = c.kind === 'spring' ? c.stiffness * 0.25 : c.stiffness;
      const corr = diff * stiff;
      const wa = pa.pinned ? 0 : 1 / pa.w;
      const wb = pb.pinned ? 0 : 1 / pb.w;
      const sum = wa + wb;
      if (sum === 0) continue;
      const ka = (corr * wa) / sum;
      const kb = (corr * wb) / sum;
      pa.x += nx * ka;
      pa.y += ny * ka;
      pb.x -= nx * kb;
      pb.y -= ny * kb;
    }
  }
}

// ---- collisions --------------------------------------------------------------------

/**
 * Write a bounced velocity back as the particle's previous position. `vx, vy`
 * are the pre-snap velocity, captured BEFORE the position was moved: a snap
 * changes p.x/p.y but must never leave p.px/p.py behind, or the implied
 * velocity becomes the teleport distance and the particle launches. The normal
 * part is reflected at the restitution, the tangential part bled away.
 */
function bounceVelocity(p, nx, ny, vx, vy, restitution, tangentKeep) {
  const vn = vx * nx + vy * ny;
  const tx = -ny;
  const ty = nx;
  const vt = vx * tx + vy * ty;
  const vn2 = vn < 0 ? -vn * restitution : vn;
  const vt2 = vt * tangentKeep;
  const nvx = nx * vn2 + tx * vt2;
  const nvy = ny * vn2 + ty * vt2;
  p.px = p.x - nvx;
  p.py = p.y - nvy;
}

/** Which side of a segment the particle's previous position sat on. */
function prevSide(seg, p) {
  const ex = seg.x2 - seg.x1;
  const ey = seg.y2 - seg.y1;
  const rx = p.px - seg.x1;
  const ry = p.py - seg.y1;
  const cross = ex * ry - ey * rx;
  if (cross > 0) return 1;
  if (cross < 0) return -1;
  return 0;
}

function closestOnSegment(seg, x, y) {
  const ex = seg.x2 - seg.x1;
  const ey = seg.y2 - seg.y1;
  const len2 = ex * ex + ey * ey;
  let t = len2 === 0 ? 0 : ((x - seg.x1) * ex + (y - seg.y1) * ey) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: seg.x1 + ex * t, y: seg.y1 + ey * t, t };
}

function collideStatics(world) {
  for (const p of world.particles) {
    if (p.dead || p.pinned) continue;
    for (const s of world.statics) {
      const cp = closestOnSegment(s, p.x, p.y);
      let dx = p.x - cp.x;
      let dy = p.y - cp.y;
      let d = Math.hypot(dx, dy);
      const isFloor = s.y1 >= GROUND_Y - 1 && s.y2 >= GROUND_Y - 1 && s.y1 === s.y2;
      // A below-floor particle on a floor segment is snapped back up whatever
      // its distance: a fast fall must never tunnel under the world.
      if (isFloor && p.y > s.y1 + p.r && d >= p.r) {
        const vx = p.x - p.px;
        const vy = p.y - p.py;
        p.y = s.y1 - p.r;
        bounceVelocity(p, 0, -1, vx, vy, PHYSICS.restitution, PHYSICS.tangentKeep);
        continue;
      }
      if (d >= p.r) continue;
      let nx;
      let ny;
      if (d === 0) {
        // Exactly on the line: the particle has no side of its own, so the
        // previous position decides, falling back to straight up.
        const side = prevSide(s, p);
        if (side === 0) { nx = 0; ny = -1; }
        else {
          const len = Math.hypot(s.y2 - s.y1, s.x2 - s.x1) || 1;
          nx = (-side * (s.y2 - s.y1)) / len;
          ny = (side * (s.x2 - s.x1)) / len;
        }
      } else {
        nx = dx / d;
        ny = dy / d;
        // The current side can be a drift artefact; the previous position is
        // the honest one when the two disagree.
        const side = prevSide(s, p);
        if (side !== 0) {
          const len = Math.hypot(s.y2 - s.y1, s.x2 - s.x1) || 1;
          const pxn = (-side * (s.y2 - s.y1)) / len;
          const pyn = (side * (s.x2 - s.x1)) / len;
          if (nx * pxn + ny * pyn < 0) { nx = pxn; ny = pyn; }
        }
      }
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      p.x = cp.x + nx * p.r;
      p.y = cp.y + ny * p.r;
      bounceVelocity(p, nx, ny, vx, vy, PHYSICS.restitution, PHYSICS.tangentKeep);
    }
  }
}

/** Solid beams, rims and spokes are segments a particle can rest on. */
function collideConstraints(world) {
  for (const c of world.constraints) {
    if (c.dead || !c.solid) continue;
    const a = world.particles[c.a];
    const b = world.particles[c.b];
    if (a.dead || b.dead) continue;
    const seg = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    for (const p of world.particles) {
      if (p.dead || p.pinned || !p.solid) continue;
      if (p === a || p === b) continue;
      const cp = closestOnSegment(seg, p.x, p.y);
      // Ignore a particle sitting exactly on an endpoint joint: the joint's
      // own circle handles it, and the segment would wedge it.
      const atEnd = (Math.abs(cp.x - a.x) < 0.01 && Math.abs(cp.y - a.y) < 0.01)
        || (Math.abs(cp.x - b.x) < 0.01 && Math.abs(cp.y - b.y) < 0.01);
      if (atEnd) continue;
      const dx = p.x - cp.x;
      const dy = p.y - cp.y;
      const d = Math.hypot(dx, dy);
      if (d >= p.r) continue;
      let nx;
      let ny;
      if (d === 0) {
        const side = prevSide(seg, p);
        const len = Math.hypot(seg.y2 - seg.y1, seg.x2 - seg.x1) || 1;
        if (side === 0) { nx = 0; ny = -1; }
        else { nx = (-side * (seg.y2 - seg.y1)) / len; ny = (side * (seg.x2 - seg.x1)) / len; }
      } else {
        nx = dx / d;
        ny = dy / d;
        const side = prevSide(seg, p);
        if (side !== 0) {
          const len = Math.hypot(seg.y2 - seg.y1, seg.x2 - seg.x1) || 1;
          const pxn = (-side * (seg.y2 - seg.y1)) / len;
          const pyn = (side * (seg.x2 - seg.x1)) / len;
          if (nx * pxn + ny * pyn < 0) { nx = pxn; ny = pyn; }
        }
      }
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      const oldX = p.x;
      const oldY = p.y;
      p.x = cp.x + nx * p.r;
      p.y = cp.y + ny * p.r;
      // Reaction: the beam's joints take the load the particle was pushed out
      // of. Without it a crate resting on a deck loads only its own beams and
      // the truss underneath never feels a thing. The push is split between
      // the joints by inverse mass (a pinned joint takes none) and applied to
      // position and previous position alike, so it is a shift, not a shove.
      const pvx = p.x - oldX;
      const pvy = p.y - oldY;
      const wa = a.pinned ? 0 : 1 / a.w;
      const wb = b.pinned ? 0 : 1 / b.w;
      const sum = wa + wb;
      if (sum > 0) {
        const fa = wa / sum;
        const fb = wb / sum;
        a.x -= pvx * fa; a.px -= pvx * fa; a.y -= pvy * fa; a.py -= pvy * fa;
        b.x -= pvx * fb; b.px -= pvx * fb; b.y -= pvy * fb; b.py -= pvy * fb;
      }
      // A resting body must not keep its downward velocity after the push:
      // the normal part into the beam is killed, the slide along it kept.
      const vn = vx * nx + vy * ny;
      const tx = -ny;
      const ty = nx;
      const vt = vx * tx + vy * ty;
      const vn2 = vn < 0 ? 0 : vn;
      const vt2 = vt * PHYSICS.beamTangentKeep;
      p.px = p.x - (nx * vn2 + tx * vt2);
      p.py = p.y - (ny * vn2 + ty * vt2);
    }
  }
}

function collideParticles(world) {
  const ps = world.particles;
  for (let i = 0; i < ps.length; i += 1) {
    const a = ps[i];
    if (a.dead || a.pinned || !a.solid) continue;
    for (let j = i + 1; j < ps.length; j += 1) {
      const b = ps[j];
      if (b.dead || b.pinned || !b.solid) continue;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      const min = a.r + b.r;
      let d = Math.hypot(dx, dy);
      if (d >= min) continue;
      let nx;
      let ny;
      if (d === 0) {
        // Coincident joints separate along a deterministic vertical.
        nx = 0;
        ny = 1;
        d = 1;
      } else {
        nx = dx / d;
        ny = dy / d;
      }
      const push = (min - d) / 2;
      const wa = 1 / a.w;
      const wb = 1 / b.w;
      const sum = wa + wb;
      a.x -= nx * push * (2 * wa / sum);
      a.y -= ny * push * (2 * wa / sum);
      b.x += nx * push * (2 * wb / sum);
      b.y += ny * push * (2 * wb / sum);
    }
  }
}

// ---- motor ------------------------------------------------------------------------

/**
 * The motor is torque: each rim joint of a driven wheel gains tangential
 * velocity every substep, capped once the hub is already rolling fast. The
 * push is small per substep so a light cart is not pitched onto one wheel.
 */
function driveWheels(world) {
  if (!world.drive) return;
  for (const part of world.parts) {
    if (part.kind !== 'wheel' || part.dead) continue;
    const hub = world.particles[part.particles[0]];
    if (!hub || hub.dead) continue;
    const hvx = hub.x - hub.px;
    const hvy = hub.y - hub.py;
    if (Math.hypot(hvx, hvy) > PHYSICS.driveCap) continue;
    for (let k = 1; k < part.particles.length; k += 1) {
      const rim = world.particles[part.particles[k]];
      if (!rim || rim.dead || rim.pinned) continue;
      const ox = rim.x - hub.x;
      const oy = rim.y - hub.y;
      const len = Math.hypot(ox, oy);
      if (len === 0) continue;
      // Tangential direction for rolling right: (-oy, ox) / len.
      const tx = -oy / len;
      const ty = ox / len;
      rim.px -= tx * PHYSICS.drivePush;
      rim.py -= ty * PHYSICS.drivePush;
    }
  }
}

// ---- breaking ---------------------------------------------------------------------

function checkBreaks(world) {
  for (const c of world.constraints) {
    if (c.dead || c.limit === null || c.limit === Infinity) continue;
    if (c.impulse > c.limit) {
      c.over += 1;
      if (c.over >= PHYSICS.breakSustain) {
        c.dead = true;
        c.brokenBy = 'load';
        world.breaks += 1;
      }
    } else {
      c.over = 0;
    }
  }
}

// ---- blast --------------------------------------------------------------------------

/**
 * A bomb: every beam whose midpoint sits within 0.75x the radius snaps, whatever
 * the power — the blast cuts, it does not wait for the load. Power only sets
 * the throw: particles inside the radius are kicked radially, hardest at the
 * centre, so a gentle blast topples and a full one scatters.
 */
export function applyBlast(world, x, y, radius, power) {
  for (const c of world.constraints) {
    if (c.dead) continue;
    const a = world.particles[c.a];
    const b = world.particles[c.b];
    if (a.dead || b.dead) continue;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    if (Math.hypot(mx - x, my - y) <= radius * 0.75) {
      c.dead = true;
      c.brokenBy = 'blast';
      world.breaks += 1;
    }
  }
  for (const p of world.particles) {
    if (p.dead || p.pinned) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const d = Math.hypot(dx, dy);
    if (d >= radius || d === 0) continue;
    const fall = 1 - d / radius;
    const kick = power * fall;
    const nx = dx / d;
    const ny = dy / d;
    p.px -= nx * kick;
    p.py -= ny * kick;
  }
}

// ---- the frame ----------------------------------------------------------------------

export function stepWorld(world) {
  driveWheels(world);
  // The impulse is a per-frame reading: reset once, keep the largest pass-0
  // correction across the frame's substeps.
  for (const c of world.constraints) c.impulse = 0;
  for (let s = 0; s < world.substeps; s += 1) {
    integrate(world);
    solveConstraints(world, true);
    collideStatics(world);
    collideConstraints(world);
    collideParticles(world);
  }
  checkBreaks(world);
  world.time += 1;
}
