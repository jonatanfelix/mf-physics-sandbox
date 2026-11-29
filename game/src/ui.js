// The DOM layer: the part toolbar, the contract card, the mission board on the title screen and
// the completion banner. The canvas draws the yard; this file makes it readable and clickable.
import { LEVELS } from './missions.js';
import { PARTS, PART_ORDER } from './parts.js';

const PROGRESS_KEY = 'scrapline.progress.v1';

const ICONS = {
  crate: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9h18M3 15h18M12 4v16"/></svg>',
  plank: '<svg viewBox="0 0 24 24"><rect x="2" y="10" width="20" height="4" rx="1" transform="rotate(-18 12 12)"/><circle cx="6" cy="14" r="1"/><circle cx="18" cy="10" r="1"/></svg>',
  wheel: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.4"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>',
  thruster: '<svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="10" rx="1.5"/><path d="M8 13h8l2 5H6z"/><path d="M11 18v4M13 18v3"/></svg>',
  balloon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="6.5"/><path d="M12 15.5V19M9.5 19h5"/></svg>',
  anvil: '<svg viewBox="0 0 24 24"><path d="M4 7h11l5 3-2 3H4z"/><path d="M7 13h9l-1 5H8z"/><path d="M5 20h14"/></svg>',
};

function svgFor(kind) {
  return ICONS[kind] ?? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>';
}

function loadProgress() {
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    return raw === null ? {} : JSON.parse(raw);
  } catch {
    return {};
  }
}

function saveProgress(progress) {
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Storage is a convenience, never a requirement.
  }
}

export class UI {
  constructor(game) {
    this.game = game;
    this.progress = loadProgress();
    this.toastTimer = 0;
    this.last = {};
    this.buildToolbar();
    this.buildMissionBoard();
    this.bind();
  }

  buildToolbar() {
    const holder = document.getElementById('parts');
    holder.innerHTML = PART_ORDER.map((kind) => {
      const spec = PARTS[kind];
      return `<button class="part" data-part="${kind}" title="${spec.hint}">
        <span class="part-key">${spec.key}</span>
        <span class="part-icon">${svgFor(kind)}</span>
        <span class="part-name">${spec.name}</span>
      </button>`;
    }).join('');
  }

  buildMissionBoard() {
    const board = document.getElementById('mission-board');
    board.innerHTML = LEVELS.map((level) => `<button class="mission" data-level="${level.id}">
      <span class="mission-tag">${level.tag}</span>
      <strong>${level.name}</strong>
      <span class="mission-brief">${level.brief}</span>
      <span class="mission-progress"><span class="mission-bar"><i></i></span><b class="mission-count"></b></span>
      <span class="mission-clear">OPEN</span>
    </button>`).join('');
    this.refreshMissionBadges();
  }

  isClear(id) {
    const value = this.progress[id];
    return value === true || (typeof value === 'object' && value !== null && value.cleared === true);
  }

  markClear(id, seconds = 0) {
    const previous = this.progress[id];
    const best = typeof previous === 'object' && previous !== null ? previous.best ?? Infinity : Infinity;
    this.progress[id] = { cleared: true, best: Math.min(best, seconds) };
    saveProgress(this.progress);
    this.refreshMissionBadges();
  }

  /** Where a contract stands: live counters while it is loaded, else its saved cleared state. */
  progressOf(def) {
    const live = this.game.level !== null && this.game.level.id === def.id ? this.game.level : null;
    const target = def.goal?.target ?? 0;
    if (def.goal?.kind === 'free') return { done: 0, target: 0, sandbox: true };
    if (live !== null) {
      const done = def.goal.kind === 'crates' ? live.mission.down : live.mission.complete ? 1 : 0;
      return { done, target, sandbox: false };
    }
    return { done: this.isClear(def.id) ? target : 0, target, sandbox: false };
  }

  refreshMissionBadges() {
    let done = 0;
    let next = null;
    for (const def of LEVELS) {
      const button = document.querySelector(`.mission[data-level="${def.id}"]`);
      const clear = this.isClear(def.id);
      if (clear) done += 1;
      else if (next === null) next = def.name;
      if (button === null) continue;
      const state = button.querySelector('.mission-clear');
      if (state !== null) state.textContent = clear ? 'CLEARED' : 'OPEN';
      const progress = this.progressOf(def);
      const fill = button.querySelector('.mission-bar i');
      const count = button.querySelector('.mission-count');
      if (fill !== null) fill.style.width = progress.sandbox ? '100%' : `${Math.min(100, (progress.done / Math.max(1, progress.target)) * 100)}%`;
      if (count !== null) {
        count.textContent = progress.sandbox
          ? 'SANDBOX'
          : `${progress.done}/${progress.target}${this.progress[def.id]?.best !== undefined ? ` · BEST ${this.progress[def.id].best.toFixed(1)}s` : ''}`;
      }
      button.classList.toggle('is-clear', clear);
    }
    const counter = document.getElementById('title-count');
    if (counter !== null) counter.textContent = `${done} / ${LEVELS.length} CONTRACTS CLEARED${next === null ? ' · YARD MASTERED' : ` · NEXT: ${next.toUpperCase()}`}`;
  }

  bind() {
    const game = this.game;
    document.querySelectorAll('.part').forEach((button) => {
      button.addEventListener('click', () => {
        game.selectPart(button.dataset.part);
        game.audio.unlock();
      });
    });
    document.getElementById('run').addEventListener('click', () => game.toggleRun());
    document.getElementById('repair').addEventListener('click', () => game.toggleRepair());
    document.getElementById('erase').addEventListener('click', () => game.toggleErase());
    document.getElementById('reset').addEventListener('click', () => game.resetLevel());
    document.getElementById('enter').addEventListener('click', () => game.startSelected());
    document.getElementById('title-toggle').addEventListener('click', () => game.showTitle());
    document.getElementById('stay').addEventListener('click', () => this.hideComplete());
    document.getElementById('again').addEventListener('click', () => {
      this.hideComplete();
      game.resetLevel();
    });
    document.getElementById('next').addEventListener('click', () => {
      this.hideComplete();
      game.startNext();
    });
    document.querySelectorAll('.mission').forEach((button) => {
      button.addEventListener('click', () => {
        game.chooseLevel(button.dataset.level);
        document.getElementById('enter').focus();
      });
    });
  }

  setSelected(kind, erase) {
    document.querySelectorAll('.part').forEach((button) => {
      button.classList.toggle('is-selected', !erase && button.dataset.part === kind);
    });
    document.getElementById('erase').classList.toggle('is-selected', erase);
  }

  setRepair(active) {
    document.getElementById('repair').classList.toggle('is-selected', active);
    document.getElementById('stage').dataset.tool = active ? 'repair' : 'build';
  }

  setMode(mode) {
    const run = document.getElementById('run');
    run.innerHTML = mode === 'run' ? 'PAUSE <kbd>SPACE</kbd>' : 'RUN TEST <kbd>SPACE</kbd>';
    run.classList.toggle('is-running', mode === 'run');
    document.getElementById('stage').dataset.mode = mode;
  }

  setLevel(level) {
    document.getElementById('contract-tag').textContent = level.tag;
    document.getElementById('contract-name').textContent = level.name;
    document.getElementById('objective').textContent = level.objective;
    document.querySelectorAll('.mission').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.level === level.id);
    });
  }

  showTitle() {
    document.getElementById('title').classList.remove('is-hidden');
    this.refreshMissionBadges();
  }

  hideTitle() {
    document.getElementById('title').classList.add('is-hidden');
  }

  showComplete(level, stats) {
    const panel = document.getElementById('complete');
    panel.querySelector('#complete-title').textContent = level.id === 'free' ? 'YARD NOTEBOOK' : 'CONTRACT COMPLETE';
    panel.querySelector('#complete-copy').textContent = level.id === 'break'
      ? 'Stack broken. The yard crew will pretend they were not impressed.'
      : level.id === 'free' ? 'Free play has no finish line. Keep bolting.' : 'Freight delivered intact. Clean hands, paid hands.';
    panel.querySelector('#complete-time').textContent = `${stats.time.toFixed(1)}s`;
    panel.querySelector('#complete-parts').textContent = `${stats.parts}`;
    panel.classList.remove('is-hidden');
  }

  hideComplete() {
    document.getElementById('complete').classList.add('is-hidden');
  }

  toast(text, tone = 'normal') {
    const el = document.getElementById('toast');
    el.textContent = text;
    el.className = `is-visible ${tone}`;
    this.toastTimer = 2.6;
  }

  /** The per-joint stress readout: selected weld or axle, its load, and the repair price. */
  updateJointMeter() {
    const game = this.game;
    const joint = game.selectedJoint;
    const meter = document.getElementById('joint-meter');
    meter.style.display = game.mode === 'title' ? 'none' : '';
    const scar = joint === null || joint === undefined
      ? undefined
      : game.world.scars.find((s) => s.joint === joint);
    if (joint === null || joint === undefined || (joint.dead && scar === undefined)) {
      meter.classList.add('is-idle');
      meter.classList.remove('is-hot', 'is-broken');
      document.getElementById('joint-kind').textContent = 'NO JOINT SELECTED';
      document.getElementById('joint-pct').textContent = '--';
      document.getElementById('joint-bar').style.width = '0%';
      document.getElementById('joint-hint').textContent = 'F REPAIR TOOL · CLICK A WELD TO READ IT';
      return;
    }
    const broken = scar !== undefined;
    const ratio = broken ? 1 : Math.min(1, joint.load ?? 0);
    const pct = Math.round(ratio * 100);
    const cost = joint.type === 'revolute' ? 14 : 10;
    meter.classList.remove('is-idle');
    meter.classList.toggle('is-hot', !broken && ratio > 0.62);
    meter.classList.toggle('is-broken', broken);
    document.getElementById('joint-kind').textContent =
      `${joint.type === 'revolute' ? 'AXLE' : 'WELD'} · ${joint.a.kind.toUpperCase()}—${joint.b.kind.toUpperCase()}`;
    document.getElementById('joint-pct').textContent = broken ? 'BROKEN' : `${pct}%`;
    document.getElementById('joint-bar').style.width = `${pct}%`;
    document.getElementById('joint-hint').textContent = broken
      ? `PEAK ${Math.round((joint.peak ?? 1) * 100)}% · F RE-WELDS IT FOR ${cost} SCRAP`
      : `IMPACT STRESS · F REPAIRS A SNAPPED JOINT FOR ${cost} SCRAP`;
  }

  update(dt) {
    const game = this.game;
    this.toastTimer -= dt;
    if (this.toastTimer <= 0) document.getElementById('toast').className = '';

    const world = game.world;
    if (world === null) return;
    this.updateJointMeter();
    const stress = game.maxStress();
    const bodies = world.bodies.filter((b) => !b.isStatic).length;
    const modeText = game.mode === 'run' ? 'RUNNING' : game.mode === 'title' ? 'STANDBY' : 'EDIT';
    const elapsed = game.mode === 'run' || game.mode === 'paused' ? world.time : 0;
    const scrap = game.level.scrap;
    const key = `${modeText}|${bodies}|${elapsed.toFixed(1)}|${Math.round(stress)}|${game.level.mission.down}|${game.level.mission.complete}|${scrap}`;
    if (key === this.last.hud) return;
    this.last.hud = key;

    document.getElementById('mode-label').textContent = modeText;
    document.getElementById('bodies').textContent = String(bodies);
    document.getElementById('scrap').textContent = String(scrap);
    document.getElementById('clock').textContent = `${elapsed.toFixed(1)}s`;
    document.getElementById('stress').textContent = `${Math.round(stress * 100)}%`;
    const bar = document.getElementById('stress-bar');
    bar.style.width = `${Math.min(100, stress * 100)}%`;
    bar.classList.toggle('is-hot', stress > 0.62);
    if (!document.getElementById('title').classList.contains('is-hidden')) this.refreshMissionBadges();
    const objective = document.getElementById('objective-state');
    if (game.level.mission.id === 'break') {
      objective.textContent = `${game.level.mission.down} / ${game.level.targets.length} MARKED CRATES DOWN`;
    } else if (game.level.id === 'free') {
      objective.textContent = 'NO CONTRACT — PURE SANDBOX';
    } else if (game.level.mission.complete) {
      objective.textContent = 'FREIGHT SECURED';
    } else if (game.level.mission.failed) {
      objective.textContent = 'FREIGHT LOST — RESET THE YARD';
    } else {
      objective.textContent = 'FREIGHT IN TRANSIT';
    }
    const banner = document.getElementById('result');
    banner.textContent = game.mode === 'run' ? 'SIMULATION LIVE' : 'PHYSICS PAUSED';
    banner.classList.toggle('is-live', game.mode === 'run');
    document.getElementById('status').textContent = `${modeText}. ${objective.textContent}`;
  }
}

