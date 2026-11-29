// A small 2D rigid-body engine written for Scrapline: convex boxes and circles, sequential
// impulses with friction and restitution, plus welds (rigid joins) and revolute motor joints
// (wheels). Everything here is pure simulation; rendering and building live in other files.

export const GRAVITY = 1500;
const POSITION_BIAS = 0.2;
const SLOP = 0.6;
const VELOCITY_LIMIT = 2400;

const dot = (ax, ay, bx, by) => ax * bx + ay * by;
const cross = (ax, ay, bx, by) => ax * by - ay * bx;

function rotateTo(x, y, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: x * c - y * s, y: x * s + y * c };
}

let nextId = 1;

export class Body {
  constructor(options) {
    const {
      x, y, angle = 0, shape = 'box', width = 40, height = 40, radius = 20,
      mass = 1, isStatic = false, kind = 'crate', friction = 0.7, restitution = 0.04,
      health = 120, sleepable = true,
    } = options;
    this.id = nextId++;
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.vx = 0;
    this.vy = 0;
    this.av = 0;
    this.shape = shape;
    this.width = width;
    this.height = height;
    this.radius = radius;
    this.kind = kind;
    this.friction = friction;
    this.restitution = restitution;
    this.health = health;
    this.maxHealth = health;
    this.isStatic = isStatic;
    this.sleepable = sleepable;
    this.dead = false;
    this.damageFlash = 0;
    this.thrust = 0;
    this.thrustPower = 0;
    this.autothrust = false;
    this.control = null;
    if (isStatic) {
      this.mass = 0;
      this.invMass = 0;
      this.inertia = 0;
      this.invInertia = 0;
    } else {
      this.mass = mass;
      this.invMass = 1 / mass;
      const inertia = shape === 'circle'
        ? 0.5 * mass * radius * radius
        : (mass * (width * width + height * height)) / 12;
      this.inertia = inertia;
      this.invInertia = 1 / inertia;
    }
  }

  /** Half extents of a box, exposing the numbers collision code needs. */
  get halfWidth() { return this.width / 2; }
  get halfHeight() { return this.height / 2; }

  applyImpulse(ix, iy) {
    if (this.isStatic) return;
    this.vx += ix * this.invMass;
    this.vy += iy * this.invMass;
  }

  velocityAt(rx, ry) {
    return { x: this.vx - this.av * ry, y: this.vy + this.av * rx };
  }
}

export function boxCorners(body) {
  const hw = body.halfWidth;
  const hh = body.halfHeight;
  const local = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return local.map(([x, y]) => ({
    x: body.x + x * c - y * s,
    y: body.y + x * s + y * c,
  }));
}

/** Outward normal of every face, for a box's corners in order. */
function faceNormals(verts) {
  const normals = [];
  for (let i = 0; i < verts.length; i += 1) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey) || 1;
    normals.push({ x: ey / len, y: -ex / len });
  }
  return normals;
}

function project(verts, nx, ny) {
  let min = Infinity;
  let max = -Infinity;
  for (const v of verts) {
    const p = v.x * nx + v.y * ny;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

/** Clip a segment to one side of a plane; keep the points whose signed distance is <= 0. */
function clipSegment(points, nx, ny, offset) {
  const out = [];
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const d = p.x * nx + p.y * ny - offset;
    if (d <= 0) out.push(p);
  }
  if (out.length < 2) {
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const da = a.x * nx + a.y * ny - offset;
      const db = b.x * nx + b.y * ny - offset;
      if (da === db) continue;
      if ((da < 0) !== (db < 0)) {
        const t = da / (da - db);
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
  }
  return out;
}

/** Box-versus-box manifold by SAT and edge clipping, normal pointing from a to b. */
export function boxBox(a, b) {
  const va = boxCorners(a);
  const vb = boxCorners(b);
  const na = faceNormals(va);
  const nb = faceNormals(vb);
  let best = { overlap: Infinity, faceNormal: null, ref: null, refVerts: null, incVerts: null, refIndex: -1 };

  for (const [P, Pv, Pn, Q, Qv] of [[a, va, na, b, vb], [b, vb, nb, a, va]]) {
    for (let i = 0; i < Pn.length; i += 1) {
      let n = Pn[i];
      let face = i;
      // Keep the reference face on the side that actually faces the other polygon.
      if (dot(n.x, n.y, Q.x - P.x, Q.y - P.y) < 0) {
        n = { x: -n.x, y: -n.y };
        face = (i + Pn.length / 2) % Pn.length;
      }
      const p = project(Pv, n.x, n.y);
      const q = project(Qv, n.x, n.y);
      const overlap = Math.min(p.max, q.max) - Math.max(p.min, q.min);
      if (overlap <= 0) return null;
      if (overlap < best.overlap) {
        best = {
          overlap,
          faceNormal: { x: n.x, y: n.y },
          ref: P,
          refVerts: Pv,
          incVerts: Qv,
          refIndex: face,
        };
      }
    }
  }
  if (best.faceNormal === null) return null;

  const ref = best.refVerts;
  const r0 = ref[best.refIndex];
  const r1 = ref[(best.refIndex + 1) % ref.length];
  const tangent = { x: r1.x - r0.x, y: r1.y - r0.y };
  const tlen = Math.hypot(tangent.x, tangent.y) || 1;
  tangent.x /= tlen;
  tangent.y /= tlen;
  const refNormal = best.faceNormal;

  // The incident face is the one facing back toward the reference face.
  let incIndex = 0;
  let worst = Infinity;
  const incNormals = faceNormals(best.incVerts);
  for (let i = 0; i < incNormals.length; i += 1) {
    const d = dot(incNormals[i].x, incNormals[i].y, refNormal.x, refNormal.y);
    if (d < worst) {
      worst = d;
      incIndex = i;
    }
  }
  const i0 = best.incVerts[incIndex];
  const i1 = best.incVerts[(incIndex + 1) % best.incVerts.length];
  let clip = [i0, i1];

  const limit = dot(r0.x, r0.y, tangent.x, tangent.y);
  clip = clipSegment(clip, -tangent.x, -tangent.y, -limit);
  if (clip.length < 2) clip = [i0, i1];
  const limit2 = dot(r1.x, r1.y, tangent.x, tangent.y);
  clip = clipSegment(clip, tangent.x, tangent.y, limit2);
  if (clip.length < 2) clip = [i0, i1];

  const faceOffset = dot(r0.x, r0.y, refNormal.x, refNormal.y);
  const points = [];
  for (const p of clip) {
    const sep = dot(p.x, p.y, refNormal.x, refNormal.y) - faceOffset;
    if (sep <= SLOP) points.push({ x: p.x, y: p.y, pen: Math.min(best.overlap, Math.max(0.05, -sep)) });
  }
  if (points.length === 0) {
    const p = clip[0];
    points.push({ x: p.x, y: p.y, pen: Math.max(0.05, best.overlap) });
  }
  // The reference face's outward normal points away from its own polygon: from a to b only when
  // the reference polygon is a, and the opposite way when it is b.
  const normal = best.ref === a ? refNormal : { x: -refNormal.x, y: -refNormal.y };
  return { normal, points: points.slice(0, 2) };
}

/** Circle-versus-box manifold, normal pointing from the box to the circle. */
export function boxCircle(box, circle) {
  const verts = boxCorners(box);
  const normals = faceNormals(verts);
  let maxSep = -Infinity;
  let bestIndex = 0;
  for (let i = 0; i < normals.length; i += 1) {
    const sep = dot(normals[i].x, normals[i].y, circle.x - verts[i].x, circle.y - verts[i].y);
    if (sep > maxSep) {
      maxSep = sep;
      bestIndex = i;
    }
  }
  if (maxSep > circle.radius) return null;
  const n = normals[bestIndex];
  if (maxSep < 0) {
    // The circle's centre is inside the box: push out along the nearest face.
    return {
      normal: { x: n.x, y: n.y },
      points: [{ x: circle.x - n.x * circle.radius, y: circle.y - n.y * circle.radius, pen: circle.radius - maxSep }],
    };
  }
  // Centre is outside: find the closest point on the box's boundary.
  let closest = null;
  let closestDist = Infinity;
  for (let i = 0; i < verts.length; i += 1) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len2 = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, dot(circle.x - a.x, circle.y - a.y, ex, ey) / len2));
    const px = a.x + ex * t;
    const py = a.y + ey * t;
    const dist = Math.hypot(circle.x - px, circle.y - py);
    if (dist < closestDist) {
      closestDist = dist;
      closest = { x: px, y: py };
    }
  }
  if (closestDist > circle.radius) return null;
  let nx = circle.x - closest.x;
  let ny = circle.y - closest.y;
  const len = Math.hypot(nx, ny);
  if (len < 0.0001) {
    nx = n.x;
    ny = n.y;
  } else {
    nx /= len;
    ny /= len;
  }
  return {
    normal: { x: nx, y: ny },
    points: [{ x: closest.x, y: closest.y, pen: circle.radius - closestDist }],
  };
}

export function circleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const sum = a.radius + b.radius;
  if (dist >= sum) return null;
  const nx = dist > 0.0001 ? dx / dist : 1;
  const ny = dist > 0.0001 ? dy / dist : 0;
  return {
    normal: { x: nx, y: ny },
    points: [{ x: a.x + nx * a.radius, y: a.y + ny * a.radius, pen: sum - dist }],
  };
}

/** Collision manifold for a pair, normal from a to b, or null. */
export function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return circleCircle(a, b);
  if (a.shape === 'box' && b.shape === 'circle') return boxCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') {
    const m = boxCircle(b, a);
    if (m === null) return null;
    return { normal: { x: -m.normal.x, y: -m.normal.y }, points: m.points };
  }
  return boxBox(a, b);
}

/** A rigid join that keeps two bodies at a fixed offset and relative angle. */
export class WeldJoint {
  constructor(a, b, anchor) {
    this.type = 'weld';
    this.a = a;
    this.b = b;
    const ra = rotateTo(anchor.x - a.x, anchor.y - a.y, -a.angle);
    const rb = rotateTo(anchor.x - b.x, anchor.y - b.y, -b.angle);
    this.localA = ra;
    this.localB = rb;
    this.angleOffset = b.angle - a.angle;
    this.breakForce = Infinity;
    this.stress = 0;
    this.load = 0;
    this.peak = 0;
    this.fatigue = 0;
    this.broken = false;
    this.spark = 0;
  }

  prepare(dt) {
    const wa = rotateTo(this.localA.x, this.localA.y, this.a.angle);
    const wb = rotateTo(this.localB.x, this.localB.y, this.b.angle);
    this.rAx = wa.x;
    this.rAy = wa.y;
    this.rBx = wb.x;
    this.rBy = wb.y;
    this.biasX = 0.25 * (this.b.x + wb.x - (this.a.x + wa.x));
    this.biasY = 0.25 * (this.b.y + wb.y - (this.a.y + wa.y));
    const angleError = wrapAngle(this.angleOffset - (this.b.angle - this.a.angle));
    this.angleBias = 0.25 * angleError;
    this.stress = 0;
    this.dt = dt;
  }

  solve() {
    const a = this.a;
    const b = this.b;
    if (a.dead || b.dead) return;
    const dvx = b.vx - b.av * this.rBy - (a.vx - a.av * this.rAy) + this.biasX / this.dt;
    const dvy = b.vy + b.av * this.rBx - (a.vy + a.av * this.rAx) + this.biasY / this.dt;
    const k11 = a.invMass + b.invMass + a.invInertia * this.rAy * this.rAy + b.invInertia * this.rBy * this.rBy;
    const k12 = -a.invInertia * this.rAx * this.rAy - b.invInertia * this.rBx * this.rBy;
    const k22 = a.invMass + b.invMass + a.invInertia * this.rAx * this.rAx + b.invInertia * this.rBx * this.rBx;
    const det = k11 * k22 - k12 * k12;
    if (Math.abs(det) < 1e-9) return;
    const px = -(k22 * dvx - k12 * dvy) / det;
    const py = -(k11 * dvy - k12 * dvx) / det;
    a.vx -= px * a.invMass;
    a.vy -= py * a.invMass;
    a.av -= a.invInertia * (this.rAx * py - this.rAy * px);
    b.vx += px * b.invMass;
    b.vy += py * b.invMass;
    b.av += b.invInertia * (this.rBx * py - this.rBy * px);
    this.stress += Math.hypot(px, py);

    const relativeSpin = b.av - a.av;
    const kAng = a.invInertia + b.invInertia;
    if (kAng <= 0) return;
    const targetSpin = this.angleBias / this.dt;
    const angularImpulse = (targetSpin - relativeSpin) / kAng;
    a.av -= a.invInertia * angularImpulse;
    b.av += b.invInertia * angularImpulse;
    this.stress += Math.abs(angularImpulse) * 0.18;
  }
}

/** A pin joint (wheels) with an optional motor driving the pin. */
export class RevoluteJoint {
  constructor(a, b, anchor, options = {}) {
    this.type = 'revolute';
    this.a = a;
    this.b = b;
    this.localA = rotateTo(anchor.x - a.x, anchor.y - a.y, -a.angle);
    this.localB = rotateTo(anchor.x - b.x, anchor.y - b.y, -b.angle);
    this.motorSpeed = options.motorSpeed ?? 0;
    this.motorTorque = options.motorTorque ?? 0;
    this.noReaction = options.noReaction ?? false;
    this.breakForce = Infinity;
    this.stress = 0;
    this.load = 0;
    this.peak = 0;
    this.fatigue = 0;
    this.broken = false;
    this.spark = 0;
  }

  prepare(dt) {
    const wa = rotateTo(this.localA.x, this.localA.y, this.a.angle);
    const wb = rotateTo(this.localB.x, this.localB.y, this.b.angle);
    this.rAx = wa.x;
    this.rAy = wa.y;
    this.rBx = wb.x;
    this.rBy = wb.y;
    this.biasX = 0.3 * (this.b.x + wb.x - (this.a.x + wa.x));
    this.biasY = 0.3 * (this.b.y + wb.y - (this.a.y + wa.y));
    this.stress = 0;
    this.dt = dt;
  }

  solve() {
    const a = this.a;
    const b = this.b;
    if (a.dead || b.dead) return;
    const dvx = b.vx - b.av * this.rBy - (a.vx - a.av * this.rAy) + this.biasX / this.dt;
    const dvy = b.vy + b.av * this.rBx - (a.vy + a.av * this.rAx) + this.biasY / this.dt;
    const k11 = a.invMass + b.invMass + a.invInertia * this.rAy * this.rAy + b.invInertia * this.rBy * this.rBy;
    const k12 = -a.invInertia * this.rAx * this.rAy - b.invInertia * this.rBx * this.rBy;
    const k22 = a.invMass + b.invMass + a.invInertia * this.rAx * this.rAx + b.invInertia * this.rBx * this.rBx;
    const det = k11 * k22 - k12 * k12;
    if (Math.abs(det) < 1e-9) return;
    const px = -(k22 * dvx - k12 * dvy) / det;
    const py = -(k11 * dvy - k12 * dvx) / det;
    a.vx -= px * a.invMass;
    a.vy -= py * a.invMass;
    a.av -= a.invInertia * (this.rAx * py - this.rAy * px);
    b.vx += px * b.invMass;
    b.vy += py * b.invMass;
    b.av += b.invInertia * (this.rBx * py - this.rBy * px);
    this.stress += Math.hypot(px, py);

    if (this.motorTorque > 0) {
      const relative = b.av - a.av;
      const k = a.invInertia + b.invInertia;
      if (k > 0) {
        let j = (this.motorSpeed - relative) / k;
        const maxJ = this.motorTorque * this.dt;
        j = Math.max(-maxJ, Math.min(maxJ, j));
        if (this.noReaction) {
          b.av += b.invInertia * j;
        } else {
          a.av -= a.invInertia * j;
          b.av += b.invInertia * j;
        }
        this.stress += Math.abs(j) * 0.22;
      }
    }
  }
}

/** The world-space point an intact joint is pinned at, for drawing, selecting and repairing. */
export function jointAnchor(joint) {
  const ra = rotateTo(joint.localA.x, joint.localA.y, joint.a.angle);
  const rb = rotateTo(joint.localB.x, joint.localB.y, joint.b.angle);
  return {
    ax: joint.a.x + ra.x,
    ay: joint.a.y + ra.y,
    bx: joint.b.x + rb.x,
    by: joint.b.y + rb.y,
  };
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Contacts for a pair plus the impulses accumulated while solving them. */
export class Contact {
  constructor(a, b, manifold) {
    this.a = a;
    this.b = b;
    this.normal = manifold.normal;
    this.points = manifold.points.map((p) => ({ x: p.x, y: p.y, pen: p.pen, pn: 0, pt: 0 }));
    this.friction = Math.sqrt(a.friction * b.friction);
    this.restitution = Math.max(a.restitution, b.restitution);
    this.touch = 0;
    this.peak = 0;
  }

  prepare() {
    const a = this.a;
    const b = this.b;
    this.tangent = { x: -this.normal.y, y: this.normal.x };
    for (const p of this.points) {
      this.rAx = p.x - a.x;
      this.rAy = p.y - a.y;
      this.rBx = p.x - b.x;
      this.rBy = p.y - b.y;
      const rvx = b.vx - b.av * this.rBy - (a.vx - a.av * this.rAy);
      const rvy = b.vy + b.av * this.rBx - (a.vy + a.av * this.rAx);
      const vn = dot(rvx, rvy, this.normal.x, this.normal.y);
      p.target = vn < -70 ? -this.restitution * vn : 0;
      p.bias = Math.min(260, POSITION_BIAS * Math.max(0, p.pen - SLOP) / Math.max(1 / 120, this.dt));
    }
  }

  solve() {
    const a = this.a;
    const b = this.b;
    const n = this.normal;
    for (const p of this.points) {
      this.rAx = p.x - a.x;
      this.rAy = p.y - a.y;
      this.rBx = p.x - b.x;
      this.rBy = p.y - b.y;
      let rvx = b.vx - b.av * this.rBy - (a.vx - a.av * this.rAy);
      let rvy = b.vy + b.av * this.rBx - (a.vy + a.av * this.rAx);
      const vn = dot(rvx, rvy, n.x, n.y);
      const k = a.invMass + b.invMass
        + a.invInertia * cross(this.rAx, this.rAy, n.x, n.y) ** 2
        + b.invInertia * cross(this.rBx, this.rBy, n.x, n.y) ** 2;
      if (k <= 0.000001) continue;
      const jn = (Math.max(p.bias, p.target) - vn) / k;
      const total = Math.max(0, p.pn + jn);
      const applied = total - p.pn;
      p.pn = total;
      a.vx -= applied * n.x * a.invMass;
      a.vy -= applied * n.y * a.invMass;
      a.av -= a.invInertia * cross(this.rAx, this.rAy, applied * n.x, applied * n.y);
      b.vx += applied * n.x * b.invMass;
      b.vy += applied * n.y * b.invMass;
      b.av += b.invInertia * cross(this.rBx, this.rBy, applied * n.x, applied * n.y);

      rvx = b.vx - b.av * this.rBy - (a.vx - a.av * this.rAy);
      rvy = b.vy + b.av * this.rBx - (a.vy + a.av * this.rAx);
      const vt = dot(rvx, rvy, this.tangent.x, this.tangent.y);
      const kt = a.invMass + b.invMass
        + a.invInertia * cross(this.rAx, this.rAy, this.tangent.x, this.tangent.y) ** 2
        + b.invInertia * cross(this.rBx, this.rBy, this.tangent.x, this.tangent.y) ** 2;
      if (kt <= 0.000001) continue;
      let jt = -vt / kt;
      const max = this.friction * p.pn;
      const totalT = Math.max(-max, Math.min(max, p.pt + jt));
      jt = totalT - p.pt;
      p.pt = totalT;
      a.vx -= jt * this.tangent.x * a.invMass;
      a.vy -= jt * this.tangent.y * a.invMass;
      a.av -= a.invInertia * cross(this.rAx, this.rAy, jt * this.tangent.x, jt * this.tangent.y);
      b.vx += jt * this.tangent.x * b.invMass;
      b.vy += jt * this.tangent.y * b.invMass;
      b.av += b.invInertia * cross(this.rBx, this.rBy, jt * this.tangent.x, jt * this.tangent.y);
      this.touch = Math.max(this.touch, p.pn);
      this.peak = Math.max(this.peak, p.pn);
    }
  }

  get force() { return this.touch; }
}

export function clampVelocity(body) {
  const speed = Math.hypot(body.vx, body.vy);
  if (speed > VELOCITY_LIMIT) {
    body.vx = (body.vx / speed) * VELOCITY_LIMIT;
    body.vy = (body.vy / speed) * VELOCITY_LIMIT;
  }
  if (Math.abs(body.av) > 30) body.av = Math.sign(body.av) * 30;
}
