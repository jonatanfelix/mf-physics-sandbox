// Build mode: the ghost that follows the pointer, grid snapping, stretch-to-length beams,
// auto-bolting a placed part to its neighbours, and the eraser. It never runs physics itself.
import { PARTS, makePart } from './parts.js';
import { collide } from './physics.js';

const GRID = 10;
const BUILD_TOP = 96;
const BUILD_BOTTOM = 612;

const snap = (v) => Math.round(v / GRID) * GRID;

export class Builder {
  constructor(world, level) {
    this.world = world;
    this.level = level;
    this.kind = 'plank';
    this.angle = 0;
    this.erase = false;
    this.pointer = { x: 640, y: 400, inside: false };
    this.dragging = false;
    this.dragStart = { x: 0, y: 0 };
    this.ghost = null;
    this.placed = 0;
  }

  reset(world, level, kind = this.kind) {
    this.world = world;
    this.level = level;
    this.kind = kind;
    this.angle = 0;
    this.erase = false;
    this.dragging = false;
    this.ghost = null;
    this.placed = 0;
  }

  selectPart(kind) {
    this.kind = kind;
    this.erase = false;
    this.refreshGhost();
  }

  toggleErase() {
    this.erase = !this.erase;
    this.refreshGhost();
  }

  rotate() {
    this.angle += Math.PI / 8;
    this.refreshGhost();
  }

  move(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.inside = x > 8 && x < 1272 && y > BUILD_TOP && y < BUILD_BOTTOM;
    this.refreshGhost();
  }

  down(x, y) {
    this.move(x, y);
    if (this.erase) {
      this.eraseAt(x, y);
      return;
    }
    this.dragging = true;
    this.dragStart = { x: snap(x), y: snap(y) };
    this.refreshGhost();
  }

  up(x, y) {
    if (!this.dragging || this.erase) return null;
    this.move(x, y);
    this.dragging = false;
    return this.commit();
  }

  cancel() {
    this.dragging = false;
    this.refreshGhost();
  }

  eraseAt(x, y) {
    const body = this.world.nearestBody({ x, y }, 26);
    if (body === null || body.kind === 'cargo' || body.kind === 'target') return null;
    // Tearing a part down mid-contract salvages half its scrap: rebuilding is a real choice.
    this.level.scrap += Math.floor((PARTS[body.kind]?.cost ?? 0) / 2);
    this.world.removeBody(body);
    this.refreshGhost();
    return body;
  }

  /** The part that would be placed right now, with the numbers the renderer draws. */
  refreshGhost() {
    const pointer = this.pointer;
    if (!pointer.inside) {
      this.ghost = null;
      return;
    }
    if (this.erase) {
      this.ghost = { tool: 'erase', x: pointer.x, y: pointer.y };
      return;
    }

    let x = snap(pointer.x);
    let y = snap(pointer.y);
    let angle = this.angle;
    let length = 0;
    if (this.kind === 'plank') {
      if (this.dragging) {
        const dx = pointer.x - this.dragStart.x;
        const dy = pointer.y - this.dragStart.y;
        const dist = Math.hypot(dx, dy);
        length = Math.max(70, Math.min(260, dist));
        if (dist > 4) angle = Math.atan2(dy, dx);
        x = this.dragStart.x + Math.cos(angle) * (length / 2);
        y = this.dragStart.y + Math.sin(angle) * (length / 2);
      } else {
        length = 150;
        x = snap(pointer.x);
        y = snap(pointer.y);
      }
    }
    const candidate = makePart(this.kind, x, y, angle, length);
    const valid = this.fits(candidate);
    this.ghost = {
      tool: 'part', kind: this.kind, x, y, angle, length,
      width: candidate.width, height: candidate.height,
      radius: candidate.radius, shape: candidate.shape, valid,
    };
  }

  /** A part may not be dropped inside a slab, and must sit inside the playfield. */
  fits(candidate) {
    let minX = candidate.x;
    let maxX = candidate.x;
    let minY = candidate.y;
    let maxY = candidate.y;
    if (candidate.shape === 'box') {
      const c = Math.abs(Math.cos(candidate.angle));
      const s = Math.abs(Math.sin(candidate.angle));
      const ex = candidate.halfWidth * c + candidate.halfHeight * s;
      const ey = candidate.halfWidth * s + candidate.halfHeight * c;
      minX -= ex; maxX += ex; minY -= ey; maxY += ey;
    } else {
      minX -= candidate.radius; maxX += candidate.radius;
      minY -= candidate.radius; maxY += candidate.radius;
    }
    if (minX < 12 || maxX > 1268 || minY < BUILD_TOP + 4 || maxY > BUILD_BOTTOM) return false;
    for (const body of this.world.bodies) {
      if (!body.isStatic) continue;
      if (collide(candidate, body) !== null) return false;
    }
    return true;
  }

  commit() {
    if (this.ghost === null || this.ghost.valid !== true || this.ghost.tool !== 'part') return null;
    const g = this.ghost;
    const cost = PARTS[g.kind]?.cost ?? 0;
    if (this.level.scrap < cost) return { error: 'scrap', need: cost };
    const body = this.world.addPart(g.kind, g.x, g.y, g.angle, g.length);
    const joints = this.world.autoJoin(body);
    this.level.scrap -= cost;
    this.placed += 1;
    this.refreshGhost();
    return { body, joints, cost };
  }
}
