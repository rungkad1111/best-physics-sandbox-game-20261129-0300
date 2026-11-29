// The game's rules and state, with no drawing and no browser in it: the
// yard, the three contracts, scrap and score. step() lives in physics.js;
// updateGame() here reads the world once a frame and pays out the contracts.
// Nothing here allocates after createGame returns.

import {
  CONTRACTS, FLAG_ZONE, GAP, GROUND_Y, HOLD_FRAMES, SCRAP_START, SKYHOOK_Y,
} from './config.js';
import { createRandom } from './random.js';
import { applyBlast, addStatic, createWorld, stepWorld } from './physics.js';
import {
  buildAnchor, buildBall, buildBox, buildCrate, buildMill, buildRope, buildWheel, partCenter,
} from './parts.js';

/**
 * A fresh game in `mode` (gap | tower | wreck | free), staged from the seed.
 * The gap yard has a chasm and a crate on the left dock; the tower and wreck
 * yards are flat ground with the mill standing; the free yard is a toy box of
 * loose parts. The shots in shots.js build on top of these starts.
 */
export function createGame(mode, seed = 1) {
  const random = createRandom(seed);
  const world = createWorld({});
  if (mode === 'gap') {
    addStatic(world, -20, GROUND_Y, GAP.x1, GROUND_Y);
    addStatic(world, GAP.x2, GROUND_Y, 1300, GROUND_Y);
    addStatic(world, -20, 716, 1300, 716);
  } else {
    addStatic(world, -20, GROUND_Y, 1300, GROUND_Y);
  }
  const game = {
    mode,
    seed,
    random,
    world,
    frame: 0,
    score: 0,
    scrap: SCRAP_START,
    best: 0,
    won: false,
    banner: '',
    bannerSub: '',
    hold: { gap: 0, tower: 0 },
    stars: { gap: [false, false, false], tower: [false, false, false], wreck: [false, false, false] },
    gapCrossStart: 0,
    towerFirstAbove: 0,
    wreckFrac: 0,
    crate: null,
    lantern: null,
    mill: null,
    tower: null,
    debris: [],
    rings: [],
    bombsLeft: 3,
    drive: false,
  };
  if (mode === 'gap') {
    game.crate = buildCrate(world, 400, GROUND_Y - 24);
  } else if (mode === 'wreck') {
    game.mill = buildMill(world);
    buildBall(world, 700, GROUND_Y - 16, 16, 2);
    buildBall(world, 620, GROUND_Y - 12, 12, 1);
  } else if (mode === 'free') {
    buildBox(world, 300, GROUND_Y - 25, 50, 50, 'wood', false);
    buildBall(world, 500, GROUND_Y - 16, 16, 2);
    buildBall(world, 560, GROUND_Y - 12, 12, 1);
    buildBall(world, 640, GROUND_Y - 20, 20, 3);
    buildWheel(world, 800, GROUND_Y - 24, 24);
    game.crate = buildCrate(world, 980, GROUND_Y - 24);
    buildAnchor(world, 1120, 200);
    buildRope(world, 1120, 200, 1120, 320, 6);
  } else {
    // Tower yard: a couple of loose parts waiting to be built with.
    buildBall(world, 700, GROUND_Y - 16, 16, 2);
    buildBox(world, 820, GROUND_Y - 25, 50, 50, 'wood', false);
  }
  return game;
}

/** Fraction of the mill that is down: broken beams, or joints on the ground. */
function millDownFrac(game) {
  const mill = game.mill;
  if (!mill) return 0;
  const ground = new Set(mill.ground ?? []);
  let down = 0;
  let total = 0;
  for (const pi of mill.particles) {
    if (ground.has(pi)) continue;
    total += 1;
    const p = game.world.particles[pi];
    if (!p || p.dead || p.y > 600) down += 1;
  }
  // Beams snapped by a blast count even where their joints were thrown clear.
  let broken = 0;
  for (const ci of mill.constraints) {
    if (game.world.constraints[ci].dead) broken += 1;
  }
  const frac = total === 0 ? 0 : down / total;
  const beamFrac = mill.constraints.length === 0 ? 0 : broken / mill.constraints.length;
  return Math.max(frac, beamFrac);
}

/** The crate is whole while every one of its own beams still holds. */
function crateIntact(game) {
  if (!game.crate) return false;
  for (const ci of game.crate.constraints) {
    if (game.world.constraints[ci].dead) return false;
  }
  return true;
}

function completeContract(game, id, name, points) {
  game.won = true;
  game.score += points;
  const earned = game.stars[id].filter(Boolean).length;
  game.banner = `CONTRACT COMPLETE! ${name} ${'★'.repeat(earned)}${'☆'.repeat(3 - earned)} +${points} PTS`;
  game.bannerSub = CONTRACTS.find((c) => c.id === id).blurb;
}

/**
 * One frame of contract evaluation. The gap needs the crate held inside the
 * flag dock for HOLD_FRAMES; the tower needs the lantern held above the line
 * for the same; the wreck pays out the moment enough of the mill is down.
 * Stars: gap — reach the dock, cross the gap in 3 seconds (timed from the
 * first frame the crate is over the chasm), crate whole; tower — above the
 * line, no beam snaps, hold it in 10 seconds; wreck — 70 / 90 / 100 percent.
 */
export function updateGame(game) {
  game.frame += 1;
  const world = game.world;

  if (game.mode === 'gap' && game.crate && !game.won) {
    const c = partCenter(world, game.crate);
    if (c) {
      if (game.gapCrossStart === 0 && c.x > GAP.x1) game.gapCrossStart = game.frame;
      const inside = c.x >= FLAG_ZONE.x1 && c.x <= FLAG_ZONE.x2
        && c.y >= FLAG_ZONE.y1 && c.y <= FLAG_ZONE.y2;
      game.hold.gap = inside ? game.hold.gap + 1 : 0;
      if (game.hold.gap >= HOLD_FRAMES) {
        game.stars.gap[0] = true;
        game.stars.gap[1] = game.gapCrossStart > 0
          && game.frame - game.gapCrossStart <= 180;
        game.stars.gap[2] = crateIntact(game);
        completeContract(game, 'gap', 'SPAN THE GAP', 350);
      }
    }
  }

  if (game.mode === 'tower' && game.lantern !== null && !game.won) {
    const lampC = partCenter(world, game.lantern);
    if (lampC) {
      const above = lampC.y < SKYHOOK_Y;
      if (above && game.towerFirstAbove === 0) game.towerFirstAbove = game.frame;
      game.hold.tower = above ? game.hold.tower + 1 : 0;
      if (game.hold.tower >= HOLD_FRAMES) {
        game.stars.tower[0] = true;
        game.stars.tower[1] = world.breaks === 0;
        game.stars.tower[2] = game.frame <= 600;
        completeContract(game, 'tower', 'SKYHOOK TOWER', 350);
      }
    }
  }

  if (game.mode === 'wreck' && game.mill && !game.won) {
    game.wreckFrac = millDownFrac(game);
    if (game.wreckFrac >= 0.7) {
      game.stars.wreck[0] = game.wreckFrac >= 0.7;
      game.stars.wreck[1] = game.wreckFrac >= 0.9;
      game.stars.wreck[2] = game.wreckFrac >= 0.99;
      completeContract(game, 'wreck', 'WRECKING DAY', 350);
    }
  }

  // Blast rings fade; debris is only a render list.
  for (const ring of game.rings) ring.life -= 1;
  game.rings = game.rings.filter((r) => r.life > 0);
}

/** Drop a bomb at (x, y): the blast, a ring to draw, one bomb fewer. */
export function dropBomb(game, x, y) {
  if (game.bombsLeft <= 0) return false;
  game.bombsLeft -= 1;
  applyBlast(game.world, x, y, 200, 30);
  game.rings.push({ x, y, r: 10, life: 30 });
  return true;
}

/** One full game step: the physics, then the contracts. */
export function stepGame(game) {
  game.world.drive = game.drive;
  stepWorld(game.world);
  updateGame(game);
}
