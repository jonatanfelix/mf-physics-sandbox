// Contracts: the four things a salvage crew can be hired to do, the yard each one starts in,
// and the sensor that decides when the job is done. Free Play is the same yard with no sensor.
import { Body } from './physics.js';
import { makePart } from './parts.js';
import { World } from './world.js';

export const LEVELS = [
  {
    id: 'drop',
    name: 'Drop Zone',
    tag: 'HAULAGE 01',
    brief: 'A freight case sits on the west slab. The beacon pad is across the pit, east. Bolt something together that gets it there in one piece.',
    objective: 'Deliver the freight case to the beacon pad.',
    scrap: 170, goal: { kind: 'freight', target: 1 },
  },
  {
    id: 'break',
    name: 'Stack Breaker',
    tag: 'DEMOLITION 02',
    brief: 'Three marked crates are stacked on the center tower. Knock every one of them clear of the platform. Iron is your friend.',
    objective: 'Topple all three marked crates.',
    scrap: 150, goal: { kind: 'crates', target: 3 },
  },
  {
    id: 'sky',
    name: 'Sky Freight',
    tag: 'AIRFREIGHT 03',
    brief: 'The east dock is up in the gantry, too high to bridge. Balloons and thrusters are stocked for a reason.',
    objective: 'Land the freight case on the sky dock.',
    scrap: 190, goal: { kind: 'freight', target: 1 },
  },
  {
    id: 'free',
    name: 'Free Play',
    tag: 'OPEN YARD',
    brief: 'No contract, no clock. The whole yard, every part, and as much chaos as the engine will hold.',
    objective: 'Build it. Break it.',
    scrap: 320, goal: { kind: 'free', target: 0 },
  },
];

const GROUND_TOP = 566;
const GROUND_Y = (720 + GROUND_TOP) / 2;
const GROUND_H = 720 - GROUND_TOP;

function ground(world, x0, x1) {
  return world.addStatic((x0 + x1) / 2, GROUND_Y, x1 - x0, GROUND_H, 'ground');
}

function crateStack(world, x, baseY, count, kind = 'crate') {
  const bodies = [];
  for (let i = 0; i < count; i += 1) {
    const y = baseY - 23 - i * 46;
    const body = kind === 'crate'
      ? makePart('crate', x, y)
      : new Body({
        x, y, width: 42, height: 42, mass: 1.9, kind: 'target',
        friction: 0.7, restitution: 0.03, health: 999,
      });
    if (kind !== 'crate') {
      body.startY = y;
      body.startX = x;
    }
    world.addBody(body);
    bodies.push(body);
  }
  return bodies;
}

function addGantry(world) {
  world.addStatic(1030, 360, 26, 120, 'platform');
  world.addStatic(1180, 360, 26, 120, 'platform');
  world.addStatic(1105, 300, 180, 20, 'platform');
}

/** Build one contract's starting yard. Returns the level state the game and renderer share. */
export function createLevel(id, seed = 20261129) {
  const def = LEVELS.find((l) => l.id === id) ?? LEVELS[0];
  const world = new World(seed);
  const level = {
    id: def.id,
    name: def.name,
    tag: def.tag,
    brief: def.brief,
    objective: def.objective,
    world,
    scrap: def.scrap,
    goal: def.goal,
    cargo: null,
    targets: [],
    pad: null,
    skyPad: false,
    decor: [],
  };

  if (def.id === 'drop') {
    ground(world, -40, 442);
    ground(world, 838, 1320);
    world.addStatic(250, 566, 64, 18, 'platform');
    world.addStatic(930, 566, 96, 18, 'platform');
    crateStack(world, 344, GROUND_TOP, 2);
    world.addPart('crate', 300, GROUND_TOP - 24);
    level.cargo = world.addPart('cargo', 144, GROUND_TOP - 30);
    level.pad = { x: 1060, y: 512, w: 156, h: 54, label: 'BEACON PAD' };
    level.decor = [
      { type: 'sign', x: 74, y: 520, text: 'WEST SLAB' },
      { type: 'lamp', x: 395, y: 540 },
      { type: 'lamp', x: 880, y: 540 },
      { type: 'cone', x: 960, y: 548 },
      { type: 'cone', x: 1006, y: 552 },
      { type: 'cable', x: 1120, y: 90, length: 92 },
    ];
  } else if (def.id === 'break') {
    ground(world, -40, 1320);
    world.addStatic(700, 536, 400, 26, 'platform');
    world.addStatic(700, 548, 428, 12, 'platform');
    crateStack(world, 700, 522, 3, 'target');
    crateStack(world, 590, 522, 2);
    crateStack(world, 812, 522, 2);
    level.cargo = world.addPart('cargo', 180, GROUND_TOP - 30);
    level.targets = world.bodies.filter((b) => b.kind === 'target');
    level.pad = null;
    level.decor = [
      { type: 'sign', x: 560, y: 470, text: 'KEEP CLEAR' },
      { type: 'lamp', x: 470, y: 520 },
      { type: 'lamp', x: 930, y: 520 },
      { type: 'cone', x: 420, y: 548 },
      { type: 'cone', x: 980, y: 548 },
      { type: 'cable', x: 640, y: 70, length: 78 },
    ];
  } else if (def.id === 'sky') {
    ground(world, -40, 470);
    world.addStatic(1090, 352, 340, 22, 'platform');
    world.addStatic(935, 392, 20, 104, 'platform');
    world.addStatic(1245, 392, 20, 104, 'platform');
    addGantry(world);
    crateStack(world, 330, GROUND_TOP, 2);
    level.cargo = world.addPart('cargo', 150, GROUND_TOP - 30);
    level.pad = { x: 1088, y: 326, w: 132, h: 62, label: 'SKY DOCK' };
    level.skyPad = true;
    level.decor = [
      { type: 'sign', x: 72, y: 470, text: 'WEST SLAB' },
      { type: 'lamp', x: 430, y: 540 },
      { type: 'crane', x: 1010, y: 190 },
      { type: 'cable', x: 980, y: 214, length: 96 },
      { type: 'cone', x: 400, y: 548 },
    ];
  } else {
    ground(world, -40, 1320);
    world.addStatic(230, 500, 160, 20, 'platform');
    world.addStatic(250, 470, 80, 20, 'platform');
    world.addStatic(990, 470, 220, 18, 'platform');
    crateStack(world, 616, GROUND_TOP, 4);
    crateStack(world, 288, 490, 1);
    crateStack(world, 980, 470, 3);
    world.addPart('anvil', 470, GROUND_TOP - 26);
    world.addPart('balloon', 780, 210);
    world.addPart('wheel', 560, GROUND_TOP - 26);
    world.addPart('wheel', 830, GROUND_TOP - 26);
    world.addPart('thruster', 700, GROUND_TOP - 20);
    level.cargo = null;
    level.pad = null;
    level.decor = [
      { type: 'sign', x: 120, y: 430, text: 'OPEN YARD' },
      { type: 'lamp', x: 520, y: 540 },
      { type: 'lamp', x: 900, y: 540 },
      { type: 'cable', x: 380, y: 80, length: 110 },
      { type: 'cone', x: 700, y: 548 },
      { type: 'cone', x: 880, y: 552 },
    ];
  }

  level.mission = new Mission(level);
  return level;
}

/** Watches one contract: the beacon, the marked crates, or nothing at all in Free Play. */
export class Mission {
  constructor(level) {
    this.level = level;
    this.id = level.id;
    this.complete = false;
    this.failed = false;
    this.hold = 0;
    this.down = 0;
    this.cargoLost = false;
    this.finishTime = 0;
  }

  get active() {
    return !this.complete && !this.failed;
  }

  update(dt) {
    if (!this.active) return;
    const world = this.level.world;
    if (this.id === 'free') return;

    if (this.id === 'break') {
      let down = 0;
      for (const target of this.level.targets) {
        if (target.dead) {
          down += 1;
          continue;
        }
        const fallen = Math.abs(target.angle) > 0.7
          || target.y > target.startY + 46
          || target.x < 470 || target.x > 930;
        if (fallen) down += 1;
      }
      this.down = down;
      if (down >= this.level.targets.length) {
        this.complete = true;
        this.finishTime = world.time;
      }
      return;
    }

    const cargo = this.level.cargo;
    if (cargo === null || cargo.dead || !world.bodies.includes(cargo)) {
      this.failed = true;
      this.cargoLost = true;
      return;
    }
    const pad = this.level.pad;
    const inside = cargo.x > pad.x - pad.w / 2 + 8 && cargo.x < pad.x + pad.w / 2 - 8
      && cargo.y > pad.y - 34 && cargo.y < pad.y + 34;
    const settled = Math.hypot(cargo.vx, cargo.vy) < 110;
    if (inside && settled) {
      this.hold += dt;
      if (this.hold > 0.35) {
        this.complete = true;
        this.finishTime = world.time;
      }
    } else {
      this.hold = Math.max(0, this.hold - dt * 2);
    }
  }
}
