// Scrapline's entry point: boots the yard, owns edit/run mode and the fixed physics clock, wires
// input to the builder, mission and audio, and starts the deterministic showcase when a shot is
// requested. The game itself is plain static files: no build step, no network, no libraries.
import { createLevel, LEVELS } from './missions.js';
import { Builder } from './builder.js';
import { Effects } from './effects.js';
import { renderScene } from './render.js';
import { YardAudio } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { PART_ORDER, PARTS, REPAIR_COST } from './parts.js';
import { setupShowcase } from './showcase.js';
import { jointAnchor } from './physics.js';

const FIXED_STEP = 1 / 120;
const MAX_STEPS = 8;

const KIND_COLORS = {
  crate: '#a9743e',
  plank: '#8c99a2',
  wheel: '#3a4046',
  thruster: '#5a646e',
  balloon: '#4e9d95',
  anvil: '#5b5866',
  target: '#c4453a',
};

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = new YardAudio();
    this.effects = new Effects();
    this.time = 0;
    this.mode = 'title';
    this.accumulator = 0;
    this.level = null;
    this.world = null;
    this.builder = null;
    this.runStartedAt = 0;
    this.placed = 0;
    this.selected = 'drop';
    this.tool = 'build';
    this.selectedJoint = null;
    this.pointer = { x: 640, y: 400 };
    this.lastThud = 0;
    this.announced = { complete: false, failed: false };
    this.frames = 0;
    this.fps = 60;
    this.showcase = false;
    this.frozen = false;
    this.ui = new UI(this);
    this.input = new Input(canvas, {
      audio: this.audio,
      onMove: (x, y) => this.movePointer(x, y),
      onDown: (x, y) => this.pointerDown(x, y),
      onUp: (x, y) => this.pointerUp(x, y),
      onErase: (x, y) => this.eraseAt(x, y),
      onCancel: () => this.builder.cancel(),
      onLeave: () => this.builder.cancel(),
      onRotate: (dir) => this.rotate(dir),
      onKey: (key, event) => this.key(key, event),
    });
    this.load('drop');
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (shot !== null) {
      setupShowcase(this, shot, params);
    } else {
      this.showTitle();
    }
    requestAnimationFrame((now) => this.frame(now, now));
  }

  get elapsed() {
    if (this.mode === 'title') return 0;
    return Math.max(0, this.world.time - this.runStartedAt);
  }

  load(id) {
    this.selected = id;
    this.level = createLevel(id);
    this.world = this.level.world;
    this.builder = new Builder(this.world, this.level, 'plank');
    this.builder.selectPart('plank');
    this.mode = 'edit';
    this.accumulator = 0;
    this.runStartedAt = 0;
    this.placed = 0;
    this.tool = 'build';
    this.selectedJoint = null;
    this.announced = { complete: false, failed: false };
    this.effects.reset();
    this.wireWorld();
    this.ui.setLevel(this.level);
    this.ui.setMode(this.mode);
    this.ui.setSelected(this.builder.kind, this.builder.erase);
    this.ui.setRepair(false);
    this.ui.hideComplete();
  }

  wireWorld() {
    const world = this.world;
    world.onImpact = (x, y, force) => {
      this.effects.impact(x, y, force);
      if (force > 1700 && this.time - this.lastThud > 0.07) {
        this.lastThud = this.time;
        this.audio.thud(force);
      }
    };
    world.onBreak = (joint) => {
      const at = jointAnchor(joint);
      this.effects.jointBreak((at.ax + at.bx) / 2, (at.ay + at.by) / 2);
      this.audio.crack();
      // Select the break so the joint meter reads BROKEN and the repair cost is on screen.
      this.selectedJoint = joint;
      if (this.mode === 'run') {
        const cost = joint.type === 'revolute' ? REPAIR_COST.axle : REPAIR_COST.weld;
        this.ui.toast(`${joint.type === 'revolute' ? 'AXLE' : 'WELD'} TORN — F REPAIRS FOR ${cost} SCRAP`, 'warn');
      }
    };
    world.onDestroy = (body) => {
      this.effects.destroy(body.x, body.y, KIND_COLORS[body.kind] ?? '#9a8a74');
      this.audio.crack();
    };
    world.onLost = () => {
      this.ui.toast('FREIGHT LOST — PRESS R TO RESET', 'warn');
      this.audio.fail();
    };
  }

  maxStress() {
    let max = 0;
    for (const joint of this.world.joints) {
      if (joint.dead || !Number.isFinite(joint.breakForce) || joint.breakForce <= 0) continue;
      max = Math.max(max, joint.load ?? joint.stress / joint.breakForce);
    }
    return Math.min(1, max);
  }

  frame(now, previous) {
    const dt = Math.min(0.05, Math.max(0.001, (now - previous) / 1000));
    this.fps = this.fps * 0.94 + (1 / dt) * 0.06;
    this.time += dt;

    if (this.mode === 'run' && !this.frozen) {
      this.accumulator += dt;
      let steps = 0;
      while (this.accumulator >= FIXED_STEP && steps < MAX_STEPS) {
        this.world.step(FIXED_STEP, {
          left: this.input.left,
          right: this.input.right,
          up: this.input.up,
        });
        this.level.mission.update(FIXED_STEP);
        this.accumulator -= FIXED_STEP;
        steps += 1;
      }
      if (steps === MAX_STEPS) this.accumulator = 0;
      this.missionEvents();
    } else {
      this.accumulator = 0;
    }

    const idleRate = this.frozen ? 0.25 : this.mode === 'run' ? 1 : 0.55;
    this.effects.update(dt * idleRate);
    if (this.mode === 'edit' && this.tool === 'build') this.builder.refreshGhost();
    this.ui.update(dt);
    renderScene(this.ctx, this);
    this.frames += 1;
    if (this.frames === 3) window.__scraplineReady = true;
    requestAnimationFrame((next) => this.frame(next, now));
  }

  missionEvents() {
    const mission = this.level.mission;
    if (mission.complete && !this.announced.complete) {
      this.announced.complete = true;
      const pad = this.level.pad;
      this.effects.celebrate(pad === null ? 700 : pad.x, pad === null ? 320 : pad.y - 20);
      this.audio.success();
      this.ui.markClear(this.level.id, this.elapsed);
      this.ui.showComplete(this.level, { time: this.elapsed, parts: this.placed });
    }
    if (mission.failed && !this.announced.failed) {
      this.announced.failed = true;
      this.audio.fail();
    }
  }

  movePointer(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
    if (this.tool === 'repair') {
      // Hovering a weld reads its stress on the joint meter; no click needed to inspect.
      const target = this.world.nearestJoint({ x, y }, 46);
      this.builder.ghost = null;
      if (target !== null) this.selectedJoint = target.joint;
      return;
    }
    this.builder.move(x, y);
  }

  pointerDown(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
    if (this.tool === 'repair') {
      this.repairAt(x, y);
      return;
    }
    if (this.mode !== 'edit') return;
    this.builder.down(x, y);
  }

  pointerUp(x, y) {
    if (this.tool === 'repair' || this.mode !== 'edit') return;
    const result = this.builder.up(x, y);
    if (result === null) return;
    if (result.error === 'scrap') {
      this.ui.toast(`NOT ENOUGH SCRAP — ${result.need} NEEDED`, 'warn');
      return;
    }
    this.placed = this.builder.placed;
    this.audio.place();
    this.effects.dust(result.body.x, result.body.y, 5, 0.6);
  }

  eraseAt(x, y) {
    if (this.tool !== 'build' || this.mode !== 'edit') return;
    const body = this.builder.eraseAt(x, y);
    if (body !== null) {
      this.effects.dust(body.x, body.y, 6, 0.7);
      this.audio.erase();
    }
  }

  /**
   * The repair tool: re-lay a snapped weld/axle in place, or patch a cracked part, paid in scrap.
   * It works while the simulation runs, so a failing build can be saved mid-collapse.
   */
  repairAt(x, y) {
    const target = this.world.nearestJoint({ x, y }, 46);
    if (target !== null) {
      this.selectedJoint = target.joint;
      if (!target.broken) {
        this.ui.toast('JOINT SELECTED — WATCH ITS STRESS, OR PRESS F TO LEAVE REPAIR');
        return;
      }
      const cost = target.joint.type === 'revolute' ? REPAIR_COST.axle : REPAIR_COST.weld;
      if (this.level.scrap < cost) {
        this.ui.toast(`NEED ${cost} SCRAP TO RE-LAY THIS JOINT`, 'warn');
        return;
      }
      const repaired = this.world.repairJoint(target.joint);
      if (repaired === null) {
        this.ui.toast('CANNOT REPAIR — A PART WAS DESTROYED', 'warn');
        return;
      }
      this.level.scrap -= cost;
      this.selectedJoint = repaired;
      this.effects.sparks(target.x, target.y, 16, 1.4);
      this.audio.repair();
      this.ui.toast(`${repaired.type === 'revolute' ? 'AXLE' : 'WELD'} RE-LAID — ${cost} SCRAP`);
      return;
    }
    const body = this.world.nearestBody({ x, y }, 30, (b) => b.health < b.maxHealth);
    if (body !== null) {
      const cost = Math.max(2, Math.ceil(REPAIR_COST.part * (1 - body.health / body.maxHealth)));
      if (this.level.scrap < cost) {
        this.ui.toast(`NEED ${cost} SCRAP TO PATCH THIS PART`, 'warn');
        return;
      }
      this.world.repairBody(body);
      this.level.scrap -= cost;
      this.effects.sparks(body.x, body.y, 12, 1);
      this.audio.repair();
      this.ui.toast(`PART PATCHED — ${cost} SCRAP`);
      return;
    }
    this.ui.toast('NOTHING TO REPAIR HERE', 'warn');
  }

  toggleRepair() {
    this.tool = this.tool === 'repair' ? 'build' : 'repair';
    this.builder.cancel();
    this.ui.setRepair(this.tool === 'repair');
    this.ui.toast(this.tool === 'repair'
      ? 'REPAIR MODE — CLICK A CRACKED WELD OR PART; IT COSTS SCRAP'
      : 'BUILD MODE — DRAG PARTS INTO PLACE');
  }

  selectPart(kind) {
    this.tool = 'build';
    this.ui.setRepair(false);
    this.builder.selectPart(kind);
    this.ui.setSelected(kind, false);
  }

  toggleErase() {
    this.tool = 'build';
    this.ui.setRepair(false);
    this.builder.toggleErase();
    this.ui.setSelected(this.builder.kind, this.builder.erase);
  }

  rotate(dir) {
    if (this.mode !== 'edit') return;
    this.builder.angle += dir * (Math.PI / 16);
    this.builder.refreshGhost();
  }

  toggleRun() {
    this.audio.unlock();
    if (this.mode === 'title') {
      this.startSelected();
      return;
    }
    if (this.mode === 'edit') {
      if (this.level.mission.complete) {
        this.ui.toast('CONTRACT ALREADY CLEARED — RESET TO BUILD AGAIN', 'warn');
        return;
      }
      if (this.level.mission.failed) {
        this.resetLevel();
        return;
      }
      this.builder.cancel();
      this.mode = 'run';
      if (this.runStartedAt === 0) this.runStartedAt = this.world.time;
      this.ui.setMode(this.mode);
      this.ui.toast('PHYSICS LIVE — ARROWS DRIVE WHEELS, W FIRES THRUSTERS');
    } else if (this.mode === 'run') {
      this.mode = 'edit';
      this.ui.setMode(this.mode);
      this.ui.toast('PAUSED — KEEP BUILDING');
    }
  }

  resetLevel() {
    this.load(this.selected);
    this.ui.toast(`${this.level.name.toUpperCase()} RESET`);
  }

  startNext() {
    const index = LEVELS.findIndex((level) => level.id === this.selected);
    const next = LEVELS[(index + 1) % LEVELS.length];
    this.load(next.id);
    this.ui.hideTitle();
    this.ui.toast(`${next.name.toUpperCase()} — BUILD, THEN PRESS SPACE`);
  }

  chooseLevel(id) {
    if (id !== this.selected) this.load(id);
    this.ui.setLevel(this.level);
  }

  showTitle() {
    this.mode = 'title';
    this.tool = 'build';
    this.selectedJoint = null;
    this.builder.cancel();
    this.ui.setMode('edit');
    this.ui.setRepair(false);
    this.ui.showTitle();
  }

  startSelected() {
    this.ui.hideTitle();
    this.mode = 'edit';
    this.ui.setMode('edit');
    this.ui.toast(`${this.level.name.toUpperCase()} — DRAG BEAMS, THEN PRESS SPACE`);
  }

  key(key, event) {
    if (key === ' ') {
      this.toggleRun();
      return;
    }
    if (key === 'r') {
      this.resetLevel();
      return;
    }
    if (key === 'x') {
      this.toggleErase();
      return;
    }
    if (key === 'f') {
      this.toggleRepair();
      return;
    }
    if (key === 'escape') {
      this.builder.cancel();
      if (this.mode === 'run') {
        this.mode = 'edit';
        this.ui.setMode('edit');
      }
      return;
    }
    if (key === 'q') {
      this.rotate(-1);
      return;
    }
    if (key === 'e') {
      this.rotate(1);
      return;
    }
    const index = PART_ORDER.findIndex((kind) => PARTS[kind].key === key);
    if (index >= 0) {
      this.selectPart(PART_ORDER[index]);
    }
    if (key === 'm') {
      const muted = this.audio.toggleMute();
      this.ui.toast(muted ? 'AUDIO MUTED' : 'AUDIO ON');
    }
    if (event !== undefined && event.key === 'Tab') event.preventDefault();
  }
}

const canvas = document.getElementById('yard');
window.scrapline = new Game(canvas);
