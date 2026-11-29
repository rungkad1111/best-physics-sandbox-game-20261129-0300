// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and yard-complete. Winning a contract celebrates with a banner
// for three seconds, then the yard completes and the next one opens.
//
// ?seed=N fixes the random pattern. ?shot=cover|bridge|tower|wreck (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, PHYSICS, STEP, TOOL_COSTS } from './config.js';
import { createGame, dropBomb, stepGame, updateGame } from './world.js';
import {
  ACTION_CONFIRM, ACTION_DRIVE, ACTION_GRAVITY, ACTION_PAUSE, ACTION_RESET, ACTION_WIND, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { applyShot, modeForShot } from './shots.js';
import { addConstraint, addParticle } from './physics.js';
import { buildBall, buildBeam, buildBox, buildRope, buildWheel, findParticleAt } from './parts.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const TOOL_IDS = ['grab', 'beam', 'steel', 'box', 'ball', 'wheel', 'rope', 'spring', 'anchor', 'bomb', 'erase'];
const MODES = ['gap', 'tower', 'wreck', 'free'];
const MODE_NAMES = { gap: 'SPAN THE GAP', tower: 'SKYHOOK TOWER', wreck: 'WRECKING DAY', free: 'FREE YARD' };

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const game = createGame(modeForShot(name), seed);
  game.tool = 'beam';
  game.best = readBest();
  applyShot(game, name);
  // The HUD reads the contracts from the game state, so a staged shot must
  // evaluate them once or its banners show pre-shot zeros.
  updateGame(game);
  let painted = 0;
  function paint() {
    renderer.draw(game, SCREEN_PLAY, game.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let modeIndex = 0;
  let game = createGame(MODES[modeIndex], seed);
  game.tool = 'beam';
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let winTimer = 0;
  let scrapTimer = 0;
  let lastBreaks = 0;
  let dragStart = null;
  let grabbed = -1;
  let lastPointer = { x: 0, y: 0 };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function freshGame(mode) {
    game = createGame(mode, seed);
    game.tool = 'beam';
    game.best = best;
    lastBreaks = 0;
    winTimer = 0;
    dragStart = null;
    grabbed = -1;
  }

  function startGame() {
    freshGame(MODES[modeIndex]);
    screen = SCREEN_PLAY;
    announce(`Playing ${MODE_NAMES[MODES[modeIndex]]}.`);
  }

  function nextYard() {
    modeIndex = (modeIndex + 1) % MODES.length;
    startGame();
  }

  function yardComplete() {
    screen = SCREEN_OVER;
    if (game.score > best) {
      best = game.score;
      saveBest(best);
    }
    announce(`Yard complete. Score ${game.score}. Best ${best}.`);
  }

  function nearestParticle(x, y, maxD) {
    let bestI = -1;
    let bestD = maxD;
    for (let i = 0; i < game.world.particles.length; i += 1) {
      const p = game.world.particles[i];
      if (p.dead || p.pinned) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; bestI = i; }
    }
    return bestI;
  }

  function nearestPart(x, y, maxD) {
    let bestP = null;
    let bestD = maxD;
    for (const part of game.world.parts) {
      for (const pi of part.particles) {
        const p = game.world.particles[pi];
        if (!p || p.dead) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; bestP = part; }
      }
    }
    return bestP;
  }

  function pay(cost) {
    if (game.scrap < cost) return false;
    game.scrap -= cost;
    return true;
  }

  function buildAt(tool, x, y, x2, y2) {
    const world = game.world;
    switch (tool) {
      case 'box':
        if (!pay(TOOL_COSTS.box)) return;
        buildBox(world, x, y, 50, 50, 'wood', false);
        audio.play('build');
        break;
      case 'ball':
        if (!pay(TOOL_COSTS.ball)) return;
        buildBall(world, x, y, 16, 2);
        audio.play('thud');
        break;
      case 'wheel':
        if (!pay(TOOL_COSTS.wheel)) return;
        buildWheel(world, x, y, 24);
        audio.play('build');
        break;
      case 'anchor':
        if (!pay(TOOL_COSTS.anchor)) return;
        addParticle(world, x, y, { pinned: true, r: 4, solid: false });
        audio.play('click');
        break;
      case 'bomb':
        if (game.bombsLeft <= 0 || !pay(TOOL_COSTS.bomb)) return;
        if (dropBomb(game, x, y)) audio.play('boom');
        break;
      case 'beam':
      case 'steel': {
        if (x2 === undefined) return;
        const len = Math.hypot(x2 - x, y2 - y);
        if (len < 20 || len > 320) return;
        if (!pay(TOOL_COSTS[tool])) return;
        buildBeam(world, x, y, x2, y2, tool === 'steel' ? 'steel' : 'wood');
        audio.play('build');
        break;
      }
      case 'rope': {
        if (x2 === undefined) return;
        const len = Math.hypot(x2 - x, y2 - y);
        if (len < 20 || len > 320) return;
        if (!pay(TOOL_COSTS.rope)) return;
        buildRope(world, x, y, x2, y2, 6);
        audio.play('build');
        break;
      }
      case 'spring': {
        if (x2 === undefined) return;
        const len = Math.hypot(x2 - x, y2 - y);
        if (len < 20 || len > 320) return;
        if (!pay(TOOL_COSTS.spring)) return;
        const a = findParticleAt(world, x, y) !== -1 ? findParticleAt(world, x, y) : addParticle(world, x, y, { r: 3 });
        const b = findParticleAt(world, x2, y2) !== -1 ? findParticleAt(world, x2, y2) : addParticle(world, x2, y2, { r: 3 });
        addConstraint(world, a, b, { kind: 'spring', material: 'steel', stiffness: 1, breakImpulse: null });
        audio.play('build');
        break;
      }
      default:
        break;
    }
  }

  function handlePointer() {
    const pointer = input.pointer;
    if (input.takePressed()) {
      audio.resume();
      if (screen !== SCREEN_PLAY) return;
      const tool = game.tool;
      lastPointer = { x: pointer.x, y: pointer.y };
      if (tool === 'grab') {
        grabbed = nearestParticle(pointer.x, pointer.y, 40);
      } else if (tool === 'erase') {
        const part = nearestPart(pointer.x, pointer.y, 40);
        if (part) {
          for (const pi of part.particles) {
            const p = game.world.particles[pi];
            if (p) p.dead = true;
          }
          for (const ci of part.constraints) {
            const c = game.world.constraints[ci];
            if (c) c.dead = true;
          }
          audio.play('click');
        }
      } else if (tool === 'beam' || tool === 'steel' || tool === 'rope' || tool === 'spring') {
        dragStart = { x: pointer.x, y: pointer.y };
      } else {
        buildAt(tool, pointer.x, pointer.y);
      }
    }
    if (!pointer.down) {
      if (dragStart && (game.tool === 'beam' || game.tool === 'steel' || game.tool === 'rope' || game.tool === 'spring')) {
        buildAt(game.tool, dragStart.x, dragStart.y, pointer.x, pointer.y);
      }
      dragStart = null;
      grabbed = -1;
    } else if (grabbed !== -1) {
      const p = game.world.particles[grabbed];
      if (p && !p.dead) {
        const dx = pointer.x - lastPointer.x;
        const dy = pointer.y - lastPointer.y;
        p.x += dx;
        p.y += dy;
        p.px += dx;
        p.py += dy;
      }
      lastPointer = { x: pointer.x, y: pointer.y };
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const toolKey = input.takeToolKey();
    if (toolKey !== -1 && screen === SCREEN_PLAY) {
      game.tool = TOOL_IDS[toolKey];
      audio.play('click');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      if (screen === SCREEN_OVER) nextYard();
      else startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_DRIVE) {
      game.drive = !game.drive;
      announce(game.drive ? 'Drive on.' : 'Drive off.');
    }
    if (actions & ACTION_GRAVITY) {
      game.world.gravity = game.world.gravity > 0.3 ? 0.15 : PHYSICS.gravity;
      announce(game.world.gravity > 0.3 ? 'Full gravity.' : 'Low gravity.');
    }
    if (actions & ACTION_WIND) {
      game.world.wind = game.world.wind ? 0 : 0.05;
      announce(game.world.wind ? 'Wind on.' : 'Wind off.');
    }
    if (actions & ACTION_RESET) {
      freshGame(MODES[modeIndex]);
      announce('Yard reset.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      game.world.drive = false;
      return;
    }
    const wasWon = game.won;
    stepGame(game);
    if (!wasWon && game.won) {
      audio.play('win');
      winTimer = 180;
    }
    if (game.world.breaks > lastBreaks) {
      const fresh = game.world.breaks - lastBreaks;
      game.score += fresh * 5;
      audio.play('snap');
      lastBreaks = game.world.breaks;
    }
    scrapTimer += 1;
    if (scrapTimer >= 90 && game.scrap < 200) {
      game.scrap += 1;
      scrapTimer = 0;
    }
    if (game.won && winTimer > 0) {
      winTimer -= 1;
      if (winTimer === 0) yardComplete();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handlePointer();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    game.best = best;
    renderer.draw(game, screen, best);
  }

  // N opens the next yard; the title screen names the yards in order.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyN' && !event.repeat && screen === SCREEN_PLAY) nextYard();
  });

  // Leaving the tab pauses a running game rather than letting things fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Tumbleworks. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
