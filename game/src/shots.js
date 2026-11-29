// The screenshot scenes behind ?shot=cover|bridge|tower|wreck. Each one plays
// the real rules forward from a fresh game for a fixed, seeded stretch, so
// the frame is what a short game really looks like and the same seed always
// gives the same frame. No wall clock, no Math.random anywhere in here.
//
// cover  — a balsa ladder truss gives way under the iron crate: the collapse.
// bridge — a steel truss spans the chasm with the drive cart riding mid-gap.
// tower  — a three-storey tower holds its lantern above the sky-hook line.
// wreck  — two gentle blasts fold the Old Mill into rubble on the ground.

import { GROUND_Y } from './config.js';
import { applyBlast, stepWorld } from './physics.js';
import {
  buildCart, buildCrate, buildTower, buildTrussBridge, partCenter,
} from './parts.js';

function steps(game, n) {
  for (let i = 0; i < n; i += 1) stepWorld(game.world);
}

/** The cover: the weak truss breaks under the crate and the crate falls through it. */
function shotCover(game) {
  // Unanchored: a broken span has nothing to hang from, so the deck and the
  // crate fall into the pit instead of hammocking between the docks. The
  // crate sits centred on one deck beam (660–720), so when that beam gives
  // way both its corners lose support at once and it drops straight down —
  // a crate straddling a joint rolls onto the surviving beam instead.
  buildTrussBridge(game.world, false, 'balsa', false);
  const crate = buildCrate(game.world, 690, GROUND_Y - 24);
  game.crate = crate;
  buildCart(game.world, 400, GROUND_Y);
  // Step until the span has folded (enough beams snapped that the deck sags
  // and the crate rides the wreckage) or the crate drops through the gap.
  // The balsa gives way progressively, so the frame is caught while the
  // collapse is still over the chasm, before the crate rolls clear of it.
  for (let i = 0; i < 400; i += 1) {
    stepWorld(game.world);
    const c = partCenter(game.world, crate);
    if (game.world.breaks >= 8) break;
    if (game.world.breaks >= 1 && c && c.x > 560 && c.x < 780 && c.y > 648 && c.y < 690) break;
  }
  game.banner = 'COLLAPSE!';
  game.bannerSub = 'The balsa truss gave way under the iron crate';
}

/** The bridge: a rigid steel truss, the cart riding its mid-span. */
function shotBridge(game) {
  buildTrussBridge(game.world, true, 'steel');
  buildCart(game.world, 660, GROUND_Y);
  // The motor skids rather than rolls on a bare truss, so the shot stages the
  // cart mid-gap and lets it settle onto the deck instead of driving it in.
  steps(game, 30);
  game.banner = 'SPAN THE GAP';
  game.bannerSub = 'Steel truss across the chasm — cart mid-span';
}

/** The tower: three storeys, X-braced, lantern above the line. */
function shotTower(game) {
  const tower = buildTower(game.world, 300, GROUND_Y);
  game.tower = tower;
  game.lantern = tower.lantern;
  steps(game, 120);
  game.banner = 'SKYHOOK!';
  game.bannerSub = 'Lantern holding above the line — 3 storeys, no sway';
}

/** The wreck: two gentle blasts at the foot and the middle fold the mill. */
function shotWreck(game) {
  // One blast only leans it; two at the foot and the middle bring it down,
  // and gentle power keeps the rubble in frame instead of scattering it.
  applyBlast(game.world, 975, 626, 160, 4);
  applyBlast(game.world, 975, 490, 160, 4);
  steps(game, 150);
}

export function applyShot(game, name) {
  if (name === 'cover') shotCover(game);
  else if (name === 'bridge') shotBridge(game);
  else if (name === 'tower') shotTower(game);
  else if (name === 'wreck') shotWreck(game);
  else shotCover(game);
}

/** Which game mode a shot stages on. */
export function modeForShot(name) {
  if (name === 'tower') return 'tower';
  if (name === 'wreck') return 'wreck';
  return 'gap';
}
