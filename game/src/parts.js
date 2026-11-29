// The part catalog: the six things a player bolts together, each with its own weight, grip,
// strength and look. Parts are plain bodies from physics.js; this file only decides their numbers.
import { Body, GRAVITY } from './physics.js';

// Every part costs scrap to bolt on; the repair shop charges scrap to patch a part or re-lay a
// snapped weld. That is the trade: pay to save a bent build, or tear it down and start over.
export const PARTS = {
  crate: {
    name: 'Crate',
    key: '1',
    hint: 'Light timber box. Cheap, quick, snaps under a hard hit.',
    width: 46, height: 46, mass: 2.4, health: 95, weldBreak: 12000, cost: 6,
    friction: 0.72, restitution: 0.05, color: '#b4763f', accent: '#e0a45f',
  },
  plank: {
    name: 'Beam',
    key: '2',
    hint: 'Drag to stretch a steel beam. Weld beams into trusses and bridges.',
    width: 150, height: 16, mass: 1.9, health: 280, weldBreak: 26000, cost: 10,
    friction: 0.62, restitution: 0.03, color: '#7f8b96', accent: '#b9c4cd',
  },
  wheel: {
    name: 'Wheel',
    key: '3',
    hint: 'Drops a driven wheel. Pin it to a beam, then hold A / D to roll.',
    width: 46, height: 46, radius: 23, mass: 1.5, health: 220, weldBreak: 30000, cost: 12,
    friction: 1.25, restitution: 0.02, color: '#2f343a', accent: '#d8a24a',
  },
  thruster: {
    name: 'Thruster',
    key: '4',
    hint: 'Burns upward while you hold W. Rotate with R before you place it.',
    width: 40, height: 26, mass: 1.2, health: 150, weldBreak: 20000, cost: 14,
    friction: 0.5, restitution: 0.04, color: '#555f6b', accent: '#ff8a3d',
    thrust: 7000,
  },
  balloon: {
    name: 'Balloon',
    key: '5',
    hint: 'Lifts whatever it is welded to. Net up, steady in a wobble.',
    width: 44, height: 44, radius: 22, mass: 0.38, health: 60, weldBreak: 7000, cost: 8,
    friction: 0.4, restitution: 0.12, color: '#3f8f8a', accent: '#9fe2d6',
    lift: 3.2,
  },
  anvil: {
    name: 'Anvil',
    key: '6',
    hint: 'Nine kilos of cast iron. The wrecking weight every yard needs.',
    width: 58, height: 44, mass: 9, health: 999, weldBreak: 42000, cost: 18,
    friction: 0.6, restitution: 0.01, color: '#4a4650', accent: '#8e8a96',
  },
};

export const REPAIR_COST = { weld: 10, axle: 14, part: 14 };

export const PART_ORDER = ['crate', 'plank', 'wheel', 'thruster', 'balloon', 'anvil'];

export const CARGO = {
  kind: 'cargo',
  name: 'Freight case',
  width: 54, height: 54, mass: 6, health: 1200, weldBreak: 36000,
  friction: 0.7, restitution: 0.03, color: '#c08a37', accent: '#ffe0a0',
};

/** A body for one catalog part. `length` stretches a beam beyond its stock width. */
export function makePart(kind, x, y, angle = 0, length = 0) {
  if (kind === 'cargo') {
    return new Body({
      x, y, angle, shape: 'box', width: CARGO.width, height: CARGO.height,
      mass: CARGO.mass, kind: 'cargo', friction: CARGO.friction,
      restitution: CARGO.restitution, health: CARGO.health,
    });
  }
  const spec = PARTS[kind];
  if (spec === undefined) throw new Error(`unknown part ${kind}`);
  if (kind === 'plank') {
    const width = Math.max(70, Math.min(260, length || spec.width));
    const mass = 0.8 + width * 0.008;
    return new Body({
      x, y, angle, shape: 'box', width, height: spec.height, mass,
      kind, friction: spec.friction, restitution: spec.restitution,
      health: spec.health,
    });
  }
  if (kind === 'wheel' || kind === 'balloon') {
    const body = new Body({
      x, y, angle, shape: 'circle', radius: spec.radius, mass: spec.mass,
      kind, friction: spec.friction, restitution: spec.restitution,
      health: spec.health,
    });
    if (kind === 'balloon') body.liftForce = GRAVITY * spec.mass * spec.lift;
    return body;
  }
  const body = new Body({
    x, y, angle, shape: 'box', width: spec.width, height: spec.height,
    mass: spec.mass, kind, friction: spec.friction, restitution: spec.restitution,
    health: spec.health,
  });
  if (kind === 'thruster') {
    body.thrustPower = spec.thrust;
  }
  return body;
}


