// TUMBLEWORKS — every tuning number and colour in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. Ground line, the chasm, the flag dock, the
// sky-hook line and the Old Mill are all fixed landmarks the contracts read.

// ---- playfield ---------------------------------------------------------------
export const FIELD = { width: 1280, height: 720 };
export const GROUND_Y = 640;
export const PIT_FLOOR_Y = 716;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The chasm the gap contract must be crossed over. */
export const GAP = { x1: 560, x2: 780 };

/** The flag dock: hold the iron crate inside this box and the gap is spanned. */
export const FLAG_ZONE = { x1: 800, x2: 920, y1: 540, y2: 640 };

/** The sky-hook line: hold the lantern above this height and the tower stands. */
export const SKYHOOK_Y = 190;

/** The Old Mill: a cross-braced timber tower the wrecking contract must flatten. */
export const MILL = { x: 880, y: 640, w: 190, h: 300 };

/** How long a contract's condition must hold, in frames, before it pays out. */
export const HOLD_FRAMES = 45;

/** Blast radius of the player's bomb tool. */
export const BOMB_RADIUS = 200;

// ---- physics -----------------------------------------------------------------
export const PHYSICS = {
  /** Gravity in px per frame squared (applied per substep, scaled). */
  gravity: 0.6,
  /** Verlet substeps per frame. */
  substeps: 2,
  /** Constraint relaxation passes per substep. Only pass 0 records impulse. */
  passes: 4,
  /** Velocity kept each substep (1 = no damping). */
  damping: 0.999,
  /** Restitution of a particle bouncing off a static segment. */
  restitution: 0.3,
  /** Tangential velocity kept after a static bounce. */
  tangentKeep: 0.9,
  /** Tangential velocity kept after sliding along a solid beam. */
  beamTangentKeep: 0.95,
  /**
   * Impulse (px of solver correction in one frame) a material takes before it
   * starts counting down to a snap. Calibrated on this engine's own probe:
   * a settled tower peaks at 1.51 and a crate on a flat wood deck at 1.80, so
   * wood holds at 2.2; the same crate on the balsa ladder truss sustains
   * 0.90 on its deck beams and 0.35–0.63 on its diagonals, so balsa gives way
   * at 0.2 and the whole span — deck, diagonals and top chord — folds under
   * the crate instead of catching it; steel holds the cart.
   */
  breakImpulse: { wood: 2.2, steel: 8, rope: 2.5, balsa: 0.2 },
  /** Consecutive over-limit frames before a constraint snaps. Spikes don't kill. */
  breakSustain: 12,
  /** Drive push added to each wheel rim joint per substep. */
  drivePush: 0.15,
  /** Hub speed (px/frame) above which the motor stops pushing. */
  driveCap: 2.0,
};

// ---- economy -----------------------------------------------------------------
export const SCRAP_START = 120;
export const TOOL_COSTS = {
  grab: 0, beam: 5, steel: 8, box: 10, ball: 6, wheel: 12,
  rope: 4, spring: 8, anchor: 3, bomb: 15, erase: 0,
};

// ---- contracts ----------------------------------------------------------------
export const CONTRACTS = [
  { id: 'gap', name: 'SPAN THE GAP', blurb: 'Roll the crate to the flag dock', stars: ['Reach the dock', 'Reach it in 4 seconds', 'Crate stays whole'] },
  { id: 'tower', name: 'SKYHOOK TOWER', blurb: 'Hold the lantern above the line', stars: ['Lantern above the line', 'No beam snaps', 'Hold it in 10 seconds'] },
  { id: 'wreck', name: 'WRECKING DAY', blurb: 'Flatten the Old Mill, 3 bombs', stars: ['Mill down 70%', 'Mill down 90%', 'Mill down flat'] },
];

// ---- palette: a dusk construction yard ----------------------------------------
export const PALETTE = {
  backdrop: '#141126',
  skyTop: '#1c1740',
  skyMid: '#2c2140',
  skyLow: '#4a2c4a',
  duskBand: '#c96f3f',
  ground: '#241a12',
  groundTop: '#3a2c1c',
  pit: '#0d0a14',
  wood: '#c98f4e',
  woodDark: '#8a5a28',
  balsa: '#e8c98f',
  steel: '#7fa3b8',
  steelDark: '#4a6a7d',
  rope: '#d8c49a',
  iron: '#5a6270',
  ironDark: '#333945',
  wheel: '#3d4454',
  tire: '#22242e',
  lantern: '#ffd76a',
  flag: '#ff5a5a',
  panel: '#1e1930',
  panelEdge: '#3a2f5c',
  text: '#f2ead8',
  muted: '#a89ec2',
  accent: '#57d9c5',
  danger: '#ff6b5e',
  star: '#ffd76a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'tumbleworks.best';
