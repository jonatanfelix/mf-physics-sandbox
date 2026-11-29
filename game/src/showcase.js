// Screenshot scenes: real physics, run forward from a fresh yard with the same parts and engine
// the player uses, then frozen at the moment worth photographing. ?shot=cover|title|collapse|stress.
const STEP = 1 / 120;

function part(world, kind, x, y, angle = 0, length = 0) {
  return world.addPart(kind, x, y, angle, length);
}

function beam(world, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.min(258, Math.hypot(dx, dy));
  const angle = Math.atan2(dy, dx);
  const body = part(world, 'plank', (ax + bx) / 2, (ay + by) / 2, angle, length);
  world.autoJoin(body);
  return body;
}

function wheel(world, chassis, x, y) {
  const body = part(world, 'wheel', x, y);
  world.revolute(chassis, body, { x, y }, { motorTorque: 0 });
  return body;
}

function simulate(game, seconds, controls) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    game.world.step(STEP, controls);
    game.level.mission.update(STEP);
  }
  game.mode = 'run';
  game.runStartedAt = 0;
  game.frozen = true;
  game.ui.setMode('run');
}

export function buildBridgeAndCart(game) {
  const world = game.world;
  if (game.level.cargo !== null) world.removeBody(game.level.cargo);
  // Two bolted crate piers at the pit lips, a three-segment steel deck, a lower chord and braces.
  for (const [x, y] of [[430, 543], [430, 497], [860, 543], [860, 497]]) {
    world.autoJoin(part(world, 'crate', x, y));
  }
  beam(world, 452, 466, 580, 466);
  beam(world, 580, 466, 708, 466);
  beam(world, 708, 466, 838, 466);
  beam(world, 452, 526, 580, 526);
  beam(world, 580, 526, 708, 526);
  beam(world, 708, 526, 838, 526);
  beam(world, 580, 466, 580, 526);
  beam(world, 708, 466, 708, 526);
  beam(world, 452, 466, 580, 526);
  beam(world, 708, 466, 838, 526);

  // The hauler: a plank chassis on two driven wheels, the freight case strapped on top.
  const chassis = part(world, 'plank', 480, 404, 0, 108);
  wheel(world, chassis, 454, 435);
  wheel(world, chassis, 506, 435);
  const cargo = part(world, 'cargo', 480, 368);
  world.weld(chassis, cargo, { x: 480, y: 384 });
  game.level.cargo = cargo;
  const thruster = part(world, 'thruster', 436, 390, Math.PI / 2);
  world.weld(chassis, thruster, { x: 436, y: 392 });
}

export function buildRam(game) {
  const world = game.world;
  const chassis = part(world, 'plank', 560, 469, 0, 190);
  for (const dx of [-70, -20, 20, 70]) wheel(world, chassis, 560 + dx, 500);
  const anvil = part(world, 'anvil', 660, 469);
  world.weld(chassis, anvil, { x: 640, y: 469 });
  const thruster = part(world, 'thruster', 450, 459, Math.PI / 2);
  world.weld(chassis, thruster, { x: 460, y: 469 });
  thruster.autothrust = true;
}

/** A pit bridge whose center weld tears under a dropped wrecking anvil, frozen mid-collapse. */
export function buildRepair(game) {
  const world = game.world;
  // Two crate piers carry a two-span deck over the pit. The center weld is the weak point.
  part(world, 'crate', 430, 540);
  part(world, 'crate', 850, 540);
  const pierLTop = part(world, 'crate', 430, 494);
  const pierRTop = part(world, 'crate', 850, 494);
  const left = part(world, 'plank', 530, 430, 0, 220);
  const right = part(world, 'plank', 750, 430, 0, 220);
  world.weld(left, right, { x: 640, y: 430 });
  world.weld(left, pierLTop, { x: 442, y: 450 });
  world.weld(right, pierRTop, { x: 838, y: 450 });
  part(world, 'crate', 560, 384);
  part(world, 'crate', 720, 384);
  const anvil = part(world, 'anvil', 640, 120);
  anvil.vy = 620;
  anvil.av = 0.6;
}

/**
 * Run real physics until the first weld snaps, then a few more steps so the frame catches the
 * structure sagging and the sparks still falling. Returns the fresh scar.
 */
function simulateUntilBreak(game, seconds, controls, after = 12) {
  const steps = Math.round(seconds / STEP);
  let scar = null;
  for (let i = 0; i < steps; i += 1) {
    game.world.step(STEP, controls);
    game.level.mission.update(STEP);
    if (game.world.scars.length > 0) {
      scar = game.world.scars[0];
      for (let k = 0; k < after; k += 1) {
        game.world.step(STEP, controls);
        game.level.mission.update(STEP);
      }
      break;
    }
  }
  game.mode = 'run';
  game.runStartedAt = 0;
  game.frozen = true;
  game.ui.setMode('run');
  return scar;
}

export function buildStress(game) {
  const world = game.world;
  // A wheeled freight sled with live thrusters.
  const sled = part(world, 'plank', 300, 430, 0, 190);
  const cargo = part(world, 'cargo', 300, 392);
  world.weld(sled, cargo, { x: 300, y: 412 });
  wheel(world, sled, 248, 452);
  wheel(world, sled, 352, 452);
  for (const x of [272, 328]) {
    const t = part(world, 'thruster', x, 452, 0);
    world.weld(sled, t, { x, y: 444 });
    t.autothrust = true;
  }
  // A balloon cascade trying to lift an anvil (and failing).
  const frame = part(world, 'plank', 930, 330, 0, 210);
  const anvil = part(world, 'anvil', 930, 372);
  world.weld(frame, anvil, { x: 930, y: 352 });
  for (const x of [860, 900, 960, 1000]) {
    const b = part(world, 'balloon', x, 262 + (x % 20));
    world.weld(frame, b, { x, y: 300 });
  }
  // A stack coming apart under a rolling ram.
  for (let i = 0; i < 4; i += 1) part(world, 'crate', 700, 543 - i * 46);
  const ram = part(world, 'anvil', 500, 545);
  ram.vx = 700;
  ram.vy = -60;
  ram.av = 6;
  // Loose beams and wheels falling into the yard.
  for (let i = 0; i < 4; i += 1) {
    const b = beam(world, 560 + i * 46, 150 + i * 38, 660 + i * 46, 210 + i * 38);
    b.av = (i - 2) * 2.4;
  }
  part(world, 'wheel', 1180, 470);
  part(world, 'wheel', 1140, 430);
  part(world, 'crate', 1080, 300);
  part(world, 'balloon', 1120, 250);
}

/** Stage the requested screenshot scene and freeze it. */
export function setupShowcase(game, name, params) {
  game.showcase = true;
  document.documentElement.classList.add('shot-mode');
  const screen = name === 'title' ? 'free'
    : name === 'cover' || name === 'repair' ? 'drop'
      : name === 'collapse' ? 'break' : 'free';
  game.load(screen);
  game.ui.hideTitle();
  game.ui.hideComplete();

  if (name === 'title') {
    buildStress(game);
    game.effects.reset();
    simulate(game, 1.0, { left: true, right: false, up: true });
    game.mode = 'title';
    game.tool = 'build';
    game.selectedJoint = null;
    game.ui.setMode('edit');
    game.ui.setRepair(false);
    game.ui.showTitle();
    game.builder.cancel();
    return;
  }

  if (name === 'collapse') {
    buildRam(game);
    game.effects.reset();
    simulate(game, 0.85, { left: false, right: true, up: true });
    game.ui.setSelected('anvil', false);
    return;
  }

  if (name === 'stress') {
    buildStress(game);
    game.effects.reset();
    simulate(game, 1.35, { left: false, right: true, up: true });
    game.ui.setSelected('wheel', false);
    return;
  }

  if (name === 'repair') {
    buildRepair(game);
    game.effects.reset();
    const scar = simulateUntilBreak(game, 1.6, {}, 20);
    game.tool = 'repair';
    game.selectedJoint = scar === null ? null : scar.joint;
    game.pointer = { x: scar === null ? 640 : scar.x, y: scar === null ? 500 : scar.y };
    game.ui.setSelected('plank', false);
    game.ui.setRepair(true);
    return;
  }

  buildBridgeAndCart(game);
  game.effects.reset();
  game.world.wheelSpeed = 13;
  game.world.wheelDriveTorque = 40000;
  simulate(game, 0.68, { left: false, right: true, up: true });
  game.ui.setSelected('plank', false);
  game.builder.cancel();
}




