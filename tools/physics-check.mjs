// Headless physics sanity checks: a box must settle on the slab, a stack must stand, a wheeled
// cart must roll. Run with: node tools/physics-check.mjs
import assert from 'node:assert/strict';
import { World } from '../game/src/world.js';
import { makePart } from '../game/src/parts.js';

const STEP = 1 / 120;

function settle(world, seconds, controls = {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i += 1) world.step(STEP, controls);
}

{
  const world = new World(1);
  world.addStatic(640, 643, 1280, 154);
  const box = world.addPart('crate', 300, 300);
  settle(world, 2);
  console.log('crate rest', box.x.toFixed(1), box.y.toFixed(1), 'vy', box.vy.toFixed(1));
  assert.ok(box.y > 500 && box.y < 546, `crate should rest on slab, got ${box.y}`);
}

{
  const world = new World(2);
  world.addStatic(640, 643, 1280, 154);
  const cargo = world.addPart('cargo', 640, 400);
  settle(world, 2);
  console.log('cargo rest', cargo.y.toFixed(1));
  assert.ok(cargo.y > 520 && cargo.y < 546, `cargo should rest on slab, got ${cargo.y}`);
}

{
  const world = new World(3);
  world.addStatic(640, 643, 1280, 154);
  const boxes = [];
  for (let i = 0; i < 4; i += 1) boxes.push(world.addPart('crate', 640, 530 - i * 47));
  settle(world, 2);
  console.log('stack', boxes.map((b) => `${b.x.toFixed(0)},${b.y.toFixed(0)}`).join(' '));
  assert.ok(boxes[0].y < 560, 'stack should stand');
}

{
  const world = new World(4);
  world.addStatic(640, 643, 1280, 154);
  const chassis = world.addPart('plank', 400, 500, 0, 120);
  const wheelA = makePart('wheel', 360, 543);
  const wheelB = makePart('wheel', 440, 543);
  world.addBody(wheelA);
  world.addBody(wheelB);
  world.revolute(chassis, wheelA, { x: 360, y: 543 }, { motorTorque: 0 });
  world.revolute(chassis, wheelB, { x: 440, y: 543 }, { motorTorque: 0 });
  settle(world, 1.5, { right: true });
  console.log('cart', chassis.x.toFixed(0), chassis.y.toFixed(0), 'wheels', wheelA.y.toFixed(0), wheelA.av.toFixed(1));
  assert.ok(chassis.x > 420, `cart should roll right, got x ${chassis.x}`);
}

{
  const world = new World(5);
  world.addStatic(640, 643, 1280, 154);
  const a = world.addPart('plank', 400, 500, 0, 160);
  const b = world.addPart('plank', 560, 500, 0, 160);
  world.weld(a, b, { x: 480, y: 500 });
  world.weld(a, b, { x: 480, y: 500 });
  settle(world, 1.5);
  console.log('welded pair', a.y.toFixed(1), b.y.toFixed(1));
  assert.ok(Math.abs(a.y - b.y) < 12, 'weld should hold the pair level');
}

// A dropped anvil overloads a bridge weld until it snaps; the scar is then re-laid in place.
{
  const world = new World(6);
  world.addStatic(640, 643, 1280, 154);
  const pierL = makePart('crate', 430, 540);
  const pierR = makePart('crate', 850, 540);
  const left = makePart('plank', 530, 500, 0, 220);
  const right = makePart('plank', 750, 500, 0, 220);
  world.addBody(pierL);
  world.addBody(pierR);
  world.addBody(left);
  world.addBody(right);
  world.weld(left, right, { x: 640, y: 500 });
  world.weld(left, pierL, { x: 442, y: 512 });
  world.weld(right, pierR, { x: 838, y: 512 });
  const dropped = world.addPart('anvil', 640, 120);
  dropped.vy = 620;
  dropped.av = 0.6;
  for (let i = 0; i < Math.round(1.6 / STEP) && world.scars.length === 0; i += 1) world.step(STEP);
  console.log('impact break', world.scars.length, world.scars.map((s) => `${s.x.toFixed(0)},${s.y.toFixed(0)}`).join(' '));
  assert.ok(world.scars.length > 0, 'a dropped anvil should snap a bridge weld');
  const repaired = world.repairJoint(world.scars[0].joint);
  assert.ok(repaired !== null && world.scars.length === 0, 'repairJoint should re-lay the snapped weld');
  assert.ok(world.joints.includes(repaired), 'the repaired weld joins the solver');
}

console.log('physics checks passed');
