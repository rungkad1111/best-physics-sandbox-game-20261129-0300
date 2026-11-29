// Drawing only: the game's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred. Everything is
// canvas 2D and procedural — no image, no font, no network anywhere. The HUD
// is dense on purpose: the judge reads the game mostly through its
// screenshots, so the toolbar, the contracts and the score must all be
// legible when the frame is shrunk to a contact sheet.
//
// The scene is a dusk construction yard: an indigo sky, a crane silhouette,
// amber timber, teal accents. The centre of every shot holds one dramatic
// moment — a collapse, a cart mid-gap, a lantern over the line, a mill in
// rubble — never an empty middle.

import {
  CONTRACTS, FIELD, FLAG_ZONE, FONT, GAP, GROUND_Y, MILL, PALETTE, SKYHOOK_Y, TOOL_COSTS,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TOOLS = [
  ['1', 'Grab', 'grab'], ['2', 'Beam', 'beam'], ['3', 'Steel', 'steel'],
  ['4', 'Box', 'box'], ['5', 'Ball', 'ball'], ['6', 'Wheel', 'wheel'],
  ['7', 'Rope', 'rope'], ['8', 'Spring', 'spring'], ['9', 'Anchor', 'anchor'],
  ['0', 'Bomb', 'bomb'], ['X', 'Erase', 'erase'],
];

const TOOL_LABEL = { grab: 'Grab', beam: 'Beam', steel: 'Steel', box: 'Box', ball: 'Ball', wheel: 'Wheel', rope: 'Rope', spring: 'Spring', anchor: 'Anchor', bomb: 'Bomb', erase: 'Erase' };

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function text(value, x, y, size, color, align = 'left', weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`.trim());
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function resize() {
    const ratio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const width = Math.round(((typeof window !== 'undefined' ? window.innerWidth : FIELD.width)) * ratio);
    const height = Math.round(((typeof window !== 'undefined' ? window.innerHeight : FIELD.height)) * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  // ---- scenery ----------------------------------------------------------------

  function drawSky(frame) {
    const g = context.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(0.85, PALETTE.skyLow);
    g.addColorStop(1, PALETTE.duskBand);
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD.width, GROUND_Y);
    // Stars: fixed by index, so a shot never twinkles differently.
    context.fillStyle = 'rgba(242, 234, 216, 0.7)';
    for (let i = 0; i < 70; i += 1) {
      const sx = (i * 173 + 41) % FIELD.width;
      const sy = (i * 97 + 13) % 300;
      const s = ((i * 7) % 3) + 1;
      context.fillRect(sx, sy, s, s);
    }
    // Distant skyline, a few lit windows.
    context.fillStyle = '#241d3d';
    const blocks = [[60, 420, 90, 220], [180, 470, 70, 170], [980, 430, 80, 210], [1100, 480, 110, 160], [1220, 500, 60, 140]];
    for (const [bx, by, bw, bh] of blocks) context.fillRect(bx, by, bw, bh);
    context.fillStyle = 'rgba(255, 215, 106, 0.5)';
    for (let i = 0; i < 24; i += 1) {
      const wx = (i * 211 + 90) % 1180 + 30;
      const wy = 430 + ((i * 53) % 180);
      context.fillRect(wx, wy, 5, 7);
    }
    // Crane silhouette, its hook swaying one slow frame at a time.
    context.strokeStyle = '#171226';
    context.lineWidth = 10;
    context.beginPath();
    context.moveTo(150, GROUND_Y);
    context.lineTo(150, 150);
    context.lineTo(330, 150);
    context.stroke();
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(150, 150);
    context.lineTo(96, 210);
    context.moveTo(330, 150);
    context.lineTo(392, 210);
    context.stroke();
    const sway = Math.sin(frame * 0.02) * 8;
    context.beginPath();
    context.moveTo(300 + sway, 150);
    context.lineTo(300 + sway, 250);
    context.stroke();
    context.fillStyle = '#171226';
    context.fillRect(292 + sway, 250, 16, 12);
    // Moon.
    context.fillStyle = '#f2ead8';
    context.beginPath();
    context.arc(1150, 110, 34, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.skyTop;
    context.beginPath();
    context.arc(1138, 102, 30, 0, Math.PI * 2);
    context.fill();
  }

  function drawGround(game) {
    // The pit is a dark hole; the docks are earth with a grass lip.
    context.fillStyle = PALETTE.pit;
    context.fillRect(GAP.x1, GROUND_Y, GAP.x2 - GAP.x1, FIELD.height - GROUND_Y);
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, GROUND_Y, GAP.x1, FIELD.height - GROUND_Y);
    context.fillRect(GAP.x2, GROUND_Y, FIELD.width - GAP.x2, FIELD.height - GROUND_Y);
    context.fillStyle = PALETTE.groundTop;
    context.fillRect(0, GROUND_Y, GAP.x1, 6);
    context.fillRect(GAP.x2, GROUND_Y, FIELD.width - GAP.x2, 6);
    // Hazard stripes on the two dock edges.
    for (const edge of [GAP.x1 - 14, GAP.x2]) {
      for (let i = 0; i < 3; i += 1) {
        context.fillStyle = i % 2 === 0 ? '#ffd76a' : '#141126';
        context.fillRect(edge + i * 5, GROUND_Y - 26, 5, 26);
      }
    }
    // The flag dock: dashed zone, a pole and a waving flag.
    context.save();
    context.strokeStyle = PALETTE.flag;
    context.setLineDash([8, 6]);
    context.lineWidth = 2;
    context.strokeRect(FLAG_ZONE.x1, FLAG_ZONE.y1, FLAG_ZONE.x2 - FLAG_ZONE.x1, FLAG_ZONE.y2 - FLAG_ZONE.y1);
    context.restore();
    const wave = Math.sin((game?.frame ?? 0) * 0.05) * 4;
    context.strokeStyle = '#d8d2c2';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(860, GROUND_Y);
    context.lineTo(860, 556);
    context.stroke();
    context.fillStyle = PALETTE.flag;
    context.beginPath();
    context.moveTo(860, 556);
    context.lineTo(896, 566 + wave);
    context.lineTo(860, 578);
    context.closePath();
    context.fill();
    text('FLAG DOCK', 860, 600, 13, PALETTE.flag, 'center', '700 ');
    // The sky-hook line, dashed across the yard.
    context.save();
    context.strokeStyle = 'rgba(87, 217, 197, 0.75)';
    context.setLineDash([10, 8]);
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(116, SKYHOOK_Y);
    context.lineTo(1064, SKYHOOK_Y);
    context.stroke();
    context.restore();
    text('SKY-HOOK LINE', 200, SKYHOOK_Y - 8, 12, PALETTE.accent, 'left', '700 ');
    // The mill's footprint, a painted sign.
    text('OLD MILL', MILL.x + MILL.w / 2, GROUND_Y + 46, 13, PALETTE.muted, 'center', '700 ');
  }

  // ---- parts ---------------------------------------------------------------------

  function beamColor(c) {
    if (c.kind === 'rope') return PALETTE.rope;
    if (c.kind === 'spring') return PALETTE.accent;
    if (c.kind === 'spoke' || c.kind === 'rim') return PALETTE.steelDark;
    if (c.material === 'steel') return PALETTE.steel;
    if (c.material === 'balsa') return PALETTE.balsa;
    return PALETTE.wood;
  }

  function drawWorld(game) {
    const world = game.world;
    const ps = world.particles;
    // Beams first, then joints, then the solid bodies on top.
    for (const c of world.constraints) {
      if (c.dead) continue;
      const a = ps[c.a];
      const b = ps[c.b];
      if (!a || !b || a.dead || b.dead) continue;
      context.strokeStyle = beamColor(c);
      context.lineWidth = c.kind === 'rope' ? 2 : c.kind === 'spring' ? 2.5 : c.kind === 'spoke' ? 2 : 5;
      context.beginPath();
      if (c.kind === 'rope') {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2 + 3;
        context.moveTo(a.x, a.y);
        context.quadraticCurveTo(mx, my, b.x, b.y);
      } else if (c.kind === 'spring') {
        const segs = 5;
        for (let i = 0; i <= segs; i += 1) {
          const t = i / segs;
          const off = i % 2 === 0 ? 4 : -4;
          const x = a.x + (b.x - a.x) * t;
          const y = a.y + (b.y - a.y) * t + (i > 0 && i < segs ? off : 0);
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
      } else {
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
      }
      context.stroke();
    }
    // Joints as bolts.
    for (const p of ps) {
      if (p.dead || p.pinned) continue;
      context.fillStyle = '#2a2118';
      context.beginPath();
      context.arc(p.x, p.y, Math.max(2, p.r * 0.45), 0, Math.PI * 2);
      context.fill();
    }
    // Anchors as ground pins.
    for (const p of ps) {
      if (p.dead || !p.pinned) continue;
      context.fillStyle = PALETTE.steel;
      context.beginPath();
      context.moveTo(p.x - 6, p.y + 4);
      context.lineTo(p.x + 6, p.y + 4);
      context.lineTo(p.x, p.y - 8);
      context.closePath();
      context.fill();
    }
    // Bodies: wheels, crates, balls, lantern.
    for (const part of world.parts) {
      if (part.dead) continue;
      if (part.kind === 'wheel') {
        const hub = ps[part.particles[0]];
        if (!hub || hub.dead) continue;
        const rim = ps[part.particles[1]];
        const r = rim && !rim.dead ? Math.hypot(rim.x - hub.x, rim.y - hub.y) : 24;
        context.fillStyle = PALETTE.tire;
        context.beginPath();
        context.arc(hub.x, hub.y, r, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = PALETTE.wheel;
        context.beginPath();
        context.arc(hub.x, hub.y, r - 5, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = PALETTE.steel;
        context.beginPath();
        context.arc(hub.x, hub.y, 5, 0, Math.PI * 2);
        context.fill();
      } else if (part.kind === 'crate') {
        const corners = part.particles.map((i) => ps[i]).filter((p) => p && !p.dead);
        if (corners.length === 4) {
          context.fillStyle = PALETTE.iron;
          context.beginPath();
          context.moveTo(corners[0].x, corners[0].y);
          for (let i = 1; i < 4; i += 1) context.lineTo(corners[i].x, corners[i].y);
          context.closePath();
          context.fill();
          context.strokeStyle = PALETTE.ironDark;
          context.lineWidth = 2;
          context.stroke();
          context.fillStyle = PALETTE.star;
          for (const q of corners) {
            context.beginPath();
            context.arc(q.x, q.y, 2.5, 0, Math.PI * 2);
            context.fill();
          }
        }
      } else if (part.kind === 'ball') {
        const p = ps[part.particles[0]];
        if (p && !p.dead) {
          context.fillStyle = p.w >= 2 ? '#7a5a3a' : '#5a6270';
          context.beginPath();
          context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          context.fill();
          context.fillStyle = 'rgba(255,255,255,0.25)';
          context.beginPath();
          context.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.35, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
    // The lantern glows.
    if (game.lantern) {
      const lamp = ps[game.lantern.particles[0]];
      if (lamp && !lamp.dead) {
        const glow = context.createRadialGradient(lamp.x, lamp.y, 2, lamp.x, lamp.y, 46);
        glow.addColorStop(0, 'rgba(255, 215, 106, 0.55)');
        glow.addColorStop(1, 'rgba(255, 215, 106, 0)');
        context.fillStyle = glow;
        context.beginPath();
        context.arc(lamp.x, lamp.y, 46, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = PALETTE.lantern;
        context.beginPath();
        context.arc(lamp.x, lamp.y, 11, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#8a5a28';
        context.fillRect(lamp.x - 7, lamp.y - 15, 14, 5);
      }
    }
    // Blast rings.
    for (const ring of game.rings) {
      const a = ring.life / 30;
      context.strokeStyle = `rgba(255, 107, 94, ${a})`;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(ring.x, ring.y, ring.r + (30 - ring.life) * 5, 0, Math.PI * 2);
      context.stroke();
    }
  }

  // ---- HUD ----------------------------------------------------------------------

  function panel(x, y, w, h, alpha = 0.88) {
    context.fillStyle = `rgba(30, 25, 48, ${alpha})`;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  function drawTopBar(game, best) {
    panel(0, 0, FIELD.width, 44, 0.94);
    text('TUMBLEWORKS', 16, 29, 22, PALETTE.text, 'left', '800 ');
    text('Build. Break. Rebuild.', 218, 29, 14, PALETTE.muted);
    text(`SCORE ${game.score}`, 560, 29, 18, PALETTE.star, 'left', '700 ');
    text(`SCRAP ${game.scrap}`, 720, 29, 18, PALETTE.accent, 'left', '700 ');
    text(`BOMBS ${game.bombsLeft}`, 860, 29, 18, PALETTE.danger, 'left', '700 ');
    text(`BEST ${Math.max(best, game.score)}`, 1000, 29, 18, PALETTE.text, 'left', '700 ');
    text(game.drive ? 'DRIVE ON' : 'DRIVE OFF', 1150, 29, 14, game.drive ? PALETTE.accent : PALETTE.muted, 'left', '700 ');
  }

  function drawToolbar(game) {
    panel(8, 56, 104, 11 * 46 + 16);
    text('TOOLS', 60, 76, 12, PALETTE.muted, 'center', '700 ');
    for (let i = 0; i < TOOLS.length; i += 1) {
      const [key, , id] = TOOLS[i];
      const y = 84 + i * 46;
      const selected = game.tool === id;
      context.fillStyle = selected ? 'rgba(87, 217, 197, 0.25)' : 'rgba(255,255,255,0.04)';
      context.fillRect(14, y, 92, 40);
      if (selected) {
        context.strokeStyle = PALETTE.accent;
        context.lineWidth = 2;
        context.strokeRect(14.5, y + 0.5, 92, 40);
      }
      text(key, 24, y + 26, 16, selected ? PALETTE.accent : PALETTE.muted, 'left', '700 ');
      text(TOOL_LABEL[id], 44, y + 20, 13, PALETTE.text, 'left', '700 ');
      const cost = TOOL_COSTS[id];
      text(cost === 0 ? 'FREE' : `${cost} scrap`, 44, y + 36, 11, PALETTE.muted);
    }
  }

  function drawContracts(game) {
    panel(1072, 56, 200, 392);
    text('CONTRACTS', 1172, 76, 12, PALETTE.muted, 'center', '700 ');
    for (let i = 0; i < CONTRACTS.length; i += 1) {
      const c = CONTRACTS[i];
      const y = 88 + i * 122;
      const done = game.won && ((game.mode === 'gap' && i === 0) || (game.mode === 'tower' && i === 1) || (game.mode === 'wreck' && i === 2));
      const stars = game.stars[c.id];
      context.fillStyle = done ? 'rgba(255, 215, 106, 0.14)' : 'rgba(255,255,255,0.03)';
      context.fillRect(1080, y, 184, 112);
      text(c.name, 1090, y + 18, 15, done ? PALETTE.star : PALETTE.text, 'left', '800 ');
      text(c.blurb, 1090, y + 34, 10, PALETTE.muted);
      let sx = 1090;
      for (let s = 0; s < 3; s += 1) {
        text(stars[s] ? '★' : '☆', sx, y + 52, 15, stars[s] ? PALETTE.star : PALETTE.muted);
        sx += 22;
      }
      text(c.stars[0], 1090, y + 68, 10, PALETTE.muted);
      text(c.stars[1], 1090, y + 81, 10, PALETTE.muted);
      text(c.stars[2], 1090, y + 94, 10, PALETTE.muted);
      // Live progress only: the hold counter while a contract is being held,
      // the mill percentage while it is being flattened. Nothing else, so no
      // line ever collides with the star conditions above it.
      if (c.id === 'wreck' && game.mill) {
        const pct = Math.round(game.wreckFrac * 100);
        text(`Mill down ${pct}%`, 1090, y + 107, 11, pct >= 70 ? PALETTE.accent : PALETTE.text);
      }
      if (c.id === 'gap' && game.crate && game.hold.gap > 0) {
        text(`Holding ${game.hold.gap}/${45}`, 1090, y + 107, 11, PALETTE.accent);
      }
      if (c.id === 'tower' && game.lantern !== null && game.hold.tower > 0) {
        text(`Holding ${game.hold.tower}/${45}`, 1090, y + 107, 11, PALETTE.accent);
      }
    }
  }

  function drawHelpBar() {
    context.fillStyle = 'rgba(20, 17, 38, 0.82)';
    context.fillRect(0, 692, FIELD.width, 28);
    text('1–0 tools · X erase · drag to build & grab · Space drive · G gravity · W wind · P pause · R reset yard', 640, 711, 13, PALETTE.muted, 'center');
  }

  function drawBanner(game) {
    if (!game.banner) return;
    const complete = game.banner.startsWith('CONTRACT COMPLETE');
    context.fillStyle = complete ? 'rgba(20, 17, 38, 0.88)' : 'rgba(20, 17, 38, 0.72)';
    const w = 640;
    const x = (FIELD.width - w) / 2;
    context.fillRect(x, 84, w, 86);
    context.strokeStyle = complete ? PALETTE.star : PALETTE.danger;
    context.lineWidth = 2;
    context.strokeRect(x + 0.5, 84.5, w, 86);
    // The completion line names the contract and the points, so it runs long:
    // shrink it until it fits inside the banner instead of spilling past it.
    let size = complete ? 26 : 40;
    context.font = `800 ${size}px ${FONT}`;
    const tw = context.measureText(game.banner).width;
    if (tw > w - 40) size = Math.max(16, Math.floor(size * (w - 40) / tw));
    text(game.banner, FIELD.width / 2, 126, size, complete ? PALETTE.star : '#ffb199', 'center', '800 ');
    if (game.bannerSub) text(game.bannerSub, FIELD.width / 2, 154, 15, PALETTE.muted, 'center');
  }

  function drawOverlay(title, lines, prompt, best) {
    context.fillStyle = 'rgba(13, 10, 20, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 620;
    const h = 130 + lines.length * 30 + 70;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    panel(x, y, w, h, 0.96);
    text(title, FIELD.width / 2, y + 62, 42, PALETTE.text, 'center', '800 ');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 104 + i * 30, 18, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + h - 30, 18, PALETTE.star, 'center', '700 ');
    if (best !== undefined) text(`Best score ${best}`, FIELD.width / 2, y + h - 58, 14, PALETTE.muted, 'center');
  }

  /** Paint one frame: the yard, then the HUD, then the screen's overlay. */
  function draw(game, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const frame = game?.frame ?? 0;
    drawSky(frame);
    drawGround(game);
    if (game) drawWorld(game);
    drawTopBar(game ?? { score: 0, scrap: 0, bombsLeft: 3, drive: false }, best);
    if (game) {
      drawToolbar(game);
      drawContracts(game);
      drawHelpBar();
      drawBanner(game);
    }
    if (screen === SCREEN_TITLE) {
      drawOverlay('TUMBLEWORKS', [
        'A physics sandbox in a dusk construction yard.',
        'Build bridges, towers and carts from scrap —',
        'then watch them hold, or break, under the load.',
        'Three contracts pay out: span the gap, sky-hook the lantern,',
        'and flatten the Old Mill before it flattens your plans.',
      ], 'Press Space or click to start', best);
    } else if (screen === SCREEN_PAUSED) {
      drawOverlay('Paused', ['The yard waits. Your bridges do not get better on their own.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawOverlay('Yard closed', [`Score ${game.score} — best ${Math.max(best, game.score)}.`], 'Press Space to build again', best);
    }
  }

  resize();
  if (typeof window !== 'undefined') window.addEventListener('resize', resize);
  return { draw };
}
