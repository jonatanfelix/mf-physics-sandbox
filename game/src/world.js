// The yard's world: bodies, joints, forces, contacts and breakage. Builders add parts, the game
// presses run, and the world turns force into consequences with the engine in physics.js.
import {
  Body, Contact, GRAVITY, RevoluteJoint, WeldJoint, clampVelocity, collide, jointAnchor,
} from './physics.js';
import { PARTS, makePart } from './parts.js';

const SOLVER_ITERATIONS = 10;
const IDLE_DAMPING = 0.35;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class World {
  constructor(seed = 20261129) {
    this.bodies = [];
    this.joints = [];
    this.scars = [];
    this.contacts = [];
    this.time = 0;
    this.seed = seed;
    this.random = mulberry32(seed);
    this.onImpact = null;
    this.onBreak = null;
    this.onDestroy = null;
    this.onLost = null;
    this.impactsThisStep = 0;
    this.wheelSpeed = 16;
    this.wheelDriveTorque = 90000;
    this.wheelBrakeTorque = 46000;
    this.wheelCoastTorque = 600;
  }

  clear() {
    this.bodies.length = 0;
    this.joints.length = 0;
    this.scars.length = 0;
    this.contacts.length = 0;
    this.time = 0;
  }

  get dynamicBodies() {
    return this.bodies.filter((b) => !b.isStatic && !b.dead);
  }

  addBody(body) {
    this.bodies.push(body);
    return body;
  }

  addPart(kind, x, y, angle = 0, length = 0) {
    return this.addBody(makePart(kind, x, y, angle, length));
  }

  addStatic(x, y, width, height, kind = 'ground') {
    return this.addBody(new Body({
      x, y, width, height, isStatic: true, kind,
      friction: kind === 'ice' ? 0.05 : 0.85, restitution: 0.02,
    }));
  }

  removeBody(body) {
    if (body.dead) return;
    body.dead = true;
    for (const joint of this.joints) {
      if (joint.a === body || joint.b === body) joint.dead = true;
    }
    this.bodies = this.bodies.filter((b) => b !== body);
    this.joints = this.joints.filter((j) => !j.dead);
    this.scars = this.scars.filter((s) => s.joint.a !== body && s.joint.b !== body);
    if (this.onDestroy && body.kind !== 'ground') this.onDestroy(body);
  }

  connected(a, b) {
    for (const joint of this.joints) {
      if ((joint.a === a && joint.b === b) || (joint.a === b && joint.b === a)) return true;
    }
    return false;
  }

  nearestBody(point, maxDistance, filter = null) {
    let best = null;
    let bestDist = maxDistance;
    for (const body of this.bodies) {
      if (body.dead || body.isStatic || body.kind === 'ground' || body.kind === 'platform') continue;
      if (filter !== null && !filter(body)) continue;
      const dist = Math.hypot(body.x - point.x, body.y - point.y) - this.radiusOf(body);
      if (dist < bestDist) {
        bestDist = dist;
        best = body;
      }
    }
    return best;
  }

  /** Approximate bounding radius, used for broad-phase and nearest-body searches. */
  radiusOf(body) {
    return body.shape === 'circle'
      ? body.radius
      : Math.hypot(body.halfWidth, body.halfHeight);
  }

  weld(a, b, anchor, strengthScale = 1) {
    if (a === b || this.connected(a, b)) return null;
    const aStrength = PARTS[a.kind]?.weldBreak ?? 6000;
    const bStrength = PARTS[b.kind]?.weldBreak ?? 6000;
    const joint = new WeldJoint(a, b, anchor);
    joint.breakForce = Math.min(aStrength, bStrength) * strengthScale;
    joint.maxHealth = joint.breakForce;
    this.joints.push(joint);
    return joint;
  }

  revolute(a, b, anchor, options = {}) {
    if (a === b || this.connected(a, b)) return null;
    const joint = new RevoluteJoint(a, b, anchor, { noReaction: b.kind === 'wheel', ...options });
    joint.breakForce = Math.min(PARTS[a.kind]?.weldBreak ?? 8000, PARTS[b.kind]?.weldBreak ?? 8000) * 2.2;
    this.joints.push(joint);
    return joint;
  }

  /**
   * Bolt a freshly placed part into the yard: wheels pin to the nearest chassis, beams weld at
   * both ends, everything else welds at its middle to the nearest thing it touches.
   */
  autoJoin(body) {
    const added = [];
    if (body.kind === 'wheel') {
      const chassis = this.nearestBody(body, body.radius + 54, (other) => other !== body);
      if (chassis !== null) {
        const joint = this.revolute(chassis, body, { x: body.x, y: body.y }, { motorTorque: 0 });
        if (joint !== null) added.push(joint);
      }
      return added;
    }
    if (body.kind === 'plank') {
      const c = Math.cos(body.angle);
      const s = Math.sin(body.angle);
      const ends = [
        { x: body.x - body.halfWidth * c, y: body.y - body.halfWidth * s },
        { x: body.x + body.halfWidth * c, y: body.y + body.halfWidth * s },
      ];
      for (const end of ends) {
        const other = this.nearestBody(end, 30, (other) => other !== body);
        if (other !== null) {
          const joint = this.weld(body, other, end);
          if (joint !== null) added.push(joint);
        }
      }
      if (added.length === 0) {
        const other = this.nearestBody(body, 40, (other) => other !== body);
        if (other !== null) {
          const joint = this.weld(body, other, { x: body.x, y: body.y });
          if (joint !== null) added.push(joint);
        }
      }
      return added;
    }
    const other = this.nearestBody(body, this.radiusOf(body) + 26, (other) => other !== body);
    if (other !== null) {
      const joint = this.weld(body, other, {
        x: (body.x + other.x) / 2,
        y: (body.y + other.y) / 2,
      });
      if (joint !== null) added.push(joint);
    }
    return added;
  }

  /** Joints bolted to one body, for routing impact energy into their welds. */
  jointsOn(body) {
    const list = [];
    for (const joint of this.joints) {
      if (!joint.dead && (joint.a === body || joint.b === body)) list.push(joint);
    }
    return list;
  }

  /** The closest intact joint or broken-joint scar to a point, for the repair tool. */
  nearestJoint(point, maxDistance) {
    let best = null;
    let bestDist = maxDistance;
    for (const joint of this.joints) {
      if (joint.dead) continue;
      const at = jointAnchor(joint);
      const dist = Math.hypot((at.ax + at.bx) / 2 - point.x, (at.ay + at.by) / 2 - point.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = { joint, broken: false, x: (at.ax + at.bx) / 2, y: (at.ay + at.by) / 2 };
      }
    }
    for (const scar of this.scars) {
      const dist = Math.hypot(scar.x - point.x, scar.y - point.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = { joint: scar.joint, broken: true, x: scar.x, y: scar.y };
      }
    }
    return best;
  }

  /**
   * Re-bolt a snapped joint where the two bodies are now. Returns the fresh joint, or null when a
   * body is gone or the pair was already reconnected. The caller pays the scrap.
   */
  repairJoint(joint) {
    const scar = this.scars.find((s) => s.joint === joint);
    if (scar === undefined || joint.a.dead || joint.b.dead) return null;
    if (this.connected(joint.a, joint.b)) return null;
    const anchor = { x: (joint.a.x + joint.b.x) / 2, y: (joint.a.y + joint.b.y) / 2 };
    let repaired;
    if (joint.type === 'revolute') {
      repaired = new RevoluteJoint(joint.a, joint.b, anchor, { noReaction: joint.b.kind === 'wheel' });
    } else {
      repaired = new WeldJoint(joint.a, joint.b, anchor);
    }
    repaired.breakForce = joint.breakForce;
    repaired.maxHealth = joint.breakForce;
    this.joints.push(repaired);
    this.scars = this.scars.filter((s) => s !== scar);
    return repaired;
  }

  /** Patch a part back to full health in place. Returns false when it is already whole. */
  repairBody(body) {
    if (body.dead || body.health >= body.maxHealth) return false;
    body.health = body.maxHealth;
    body.damageFlash = 0;
    return true;
  }

  /** Snap a joint: keep its scar for the repair tool, drop it from the solver. */
  breakJoint(joint, ratio = 1) {
    if (joint.dead) return;
    const at = jointAnchor(joint);
    joint.dead = true;
    joint.broken = true;
    this.scars.push({ joint, x: (at.ax + at.bx) / 2, y: (at.ay + at.by) / 2, time: this.time });
    if (this.onBreak) this.onBreak(joint, joint.a, joint.b, ratio);
  }

  /** One physics step: gravity, controls, contacts, joints, breakage. */
  step(dt, controls = { left: false, right: false, up: false }) {
    const bodies = this.bodies;
    this.contacts.length = 0;

    for (const body of bodies) {
      if (body.isStatic) continue;
      body.vy += GRAVITY * dt;
      if (body.liftForce) body.vy -= body.liftForce * body.invMass * dt;
      const thrusting = body.thrustPower > 0 && (body.autothrust || controls.up);
      body.thrusting = thrusting;
      if (thrusting) {
        const fx = Math.sin(body.angle) * body.thrustPower;
        const fy = -Math.cos(body.angle) * body.thrustPower;
        body.vx += fx * body.invMass * dt;
        body.vy += fy * body.invMass * dt;
      }
      body.vx *= 1 - IDLE_DAMPING * dt;
      body.vy *= 1 - (body.liftForce ? 1.6 : 0.08) * dt;
      body.av *= 1 - 0.5 * dt;
    }

    const drive = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
    for (const joint of this.joints) {
      if (joint.type === 'revolute' && joint.b.kind === 'wheel') {
        const rolling = Math.abs(joint.b.vx) > 14 || drive !== 0;
        joint.motorSpeed = drive * this.wheelSpeed;
        joint.motorTorque = drive !== 0
          ? this.wheelDriveTorque
          : rolling ? this.wheelCoastTorque : this.wheelBrakeTorque;
      }
    }

    for (let i = 0; i < bodies.length; i += 1) {
      const a = bodies[i];
      if (a.dead || a.isStatic) continue;
      const ra = this.radiusOf(a);
      for (let k = i + 1; k < bodies.length; k += 1) {
        const b = bodies[k];
        if (b.dead || b.isStatic) continue;
        if (a.isStatic && b.isStatic) continue;
        const rb = this.radiusOf(b);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy > (ra + rb + 8) ** 2) continue;
        if (this.connected(a, b)) continue;
        const manifold = collide(a, b);
        if (manifold === null) continue;
        const contact = new Contact(a, b, manifold);
        contact.dt = dt;
        this.contacts.push(contact);
      }
      // Static ground is part of the pair scan above only when it is the first body: add those.
      for (const b of bodies) {
        if (!b.isStatic || b.dead) continue;
        const rb = this.radiusOf(b);
        if ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 > (ra + rb + 8) ** 2) continue;
        if (this.connected(a, b)) continue;
        const manifold = collide(a, b);
        if (manifold === null) continue;
        const contact = new Contact(a, b, manifold);
        contact.dt = dt;
        this.contacts.push(contact);
      }
    }

    for (const contact of this.contacts) contact.prepare();
    for (const joint of this.joints) joint.prepare(dt);

    for (let iteration = 0; iteration < SOLVER_ITERATIONS; iteration += 1) {
      for (const contact of this.contacts) contact.solve();
      for (const joint of this.joints) joint.solve();
    }

    for (const body of bodies) {
      if (body.isStatic) continue;
      body.x += body.vx * dt;
      body.y += body.vy * dt;
      body.angle += body.av * dt;
      clampVelocity(body);
    }

    this.resolveContacts(dt);
    this.resolveJoints(dt);
    this.prune();
    this.time += dt;
  }

  resolveContacts(dt) {
    this.impactsThisStep = 0;
    for (const contact of this.contacts) {
      const force = contact.peak;
      if (force <= 0) continue;
      if (force > 420) {
        this.impactsThisStep += 1;
        if (force > 900 && this.onImpact) {
          const p = contact.points[0];
          this.onImpact(p.x, p.y, force, contact.a, contact.b);
        }
      }
      if (force > 1600 && dt > 0) {
        // Impacts shunt energy into every weld on the struck parts: joints take damage from hits,
        // not just from the solver's own constraint load.
        const fatigue = Math.max(0, force - 1800) * dt * 0.00042;
        for (const body of [contact.a, contact.b]) {
          if (body.isStatic) continue;
          for (const joint of this.jointsOn(body)) joint.fatigue += fatigue;
          if (body.kind === 'cargo' || body.kind === 'anvil') continue;
          const tolerance = body.kind === 'plank' ? 4200 : 2300;
          if (force > tolerance) {
            body.health -= (force - tolerance) * 0.035;
            body.damageFlash = Math.min(1, body.damageFlash + 0.35);
            if (body.health <= 0) this.removeBody(body);
          }
        }
      }
      for (const p of contact.points) p.pn = 0;
    }
  }

  resolveJoints(dt) {
    for (const joint of this.joints) {
      if (joint.dead) continue;
      joint.load = Math.min(1, joint.stress / joint.breakForce);
      joint.peak = Math.max(joint.peak, joint.load);
      // Sustained overload work-hardens a weld until it snaps; sudden hits add fatigue directly.
      if (joint.load > 0.55) joint.fatigue += (joint.load - 0.55) * dt * 1.2;
      if (joint.load >= 1 || joint.fatigue >= 1) {
        this.breakJoint(joint, Math.max(1, joint.stress / joint.breakForce));
      }
    }
    if (this.joints.some((j) => j.dead)) {
      this.joints = this.joints.filter((j) => !j.dead);
    }
    for (const body of this.bodies) {
      if (body.damageFlash > 0) body.damageFlash = Math.max(0, body.damageFlash - 0.02);
    }
  }

  prune() {
    for (const body of this.bodies) {
      if (body.isStatic) continue;
      if (body.y > 980 || body.y < -800 || body.x < -1400 || body.x > 2680) {
        const lost = body.kind === 'cargo';
        const dead = body;
        this.removeBody(dead);
        if (lost && this.onLost) this.onLost(dead);
      }
    }
  }
}

