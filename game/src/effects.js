// Impact garnish: dust, sparks, smoke and confetti, plus the camera shake that sells weight.
// Purely cosmetic, seeded so the showcase frames come out the same every time.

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

const MAX_PARTICLES = 620;

export class Effects {
  constructor(seed = 90210) {
    this.particles = [];
    this.random = mulberry32(seed);
    this.shake = 0;
    this.time = 0;
    this.completionGlow = 0;
  }

  reset() {
    this.particles.length = 0;
    this.shake = 0;
    this.completionGlow = 0;
  }

  add(particle) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push(particle);
  }

  dust(x, y, amount = 6, power = 1) {
    const r = this.random;
    for (let i = 0; i < amount; i += 1) {
      const angle = r() * Math.PI * 2;
      const speed = (20 + r() * 90) * power;
      this.add({
        kind: 'dust', x: x + (r() - 0.5) * 12, y: y + (r() - 0.5) * 8,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 18 * power,
        life: 0.5 + r() * 0.9, max: 1.4, size: 3 + r() * 8,
        color: r() > 0.55 ? '#a99072' : '#7d6a54',
      });
    }
  }

  sparks(x, y, amount = 8, power = 1) {
    const r = this.random;
    for (let i = 0; i < amount; i += 1) {
      const angle = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.4;
      const speed = (90 + r() * 320) * power;
      this.add({
        kind: 'spark', x, y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: 0.25 + r() * 0.45, max: 0.7, size: 1.4 + r() * 2.2,
        color: r() > 0.5 ? '#ffd27a' : '#ff8b3d',
      });
    }
  }

  smoke(x, y, amount = 5) {
    const r = this.random;
    for (let i = 0; i < amount; i += 1) {
      this.add({
        kind: 'smoke', x: x + (r() - 0.5) * 22, y: y + (r() - 0.5) * 16,
        vx: (r() - 0.5) * 36, vy: -26 - r() * 46,
        life: 0.9 + r() * 1.3, max: 2.2, size: 7 + r() * 15,
        color: r() > 0.5 ? '#2c333b' : '#3c434a',
      });
    }
  }

  debris(x, y, amount = 7, color = '#b4763f') {
    const r = this.random;
    for (let i = 0; i < amount; i += 1) {
      const angle = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.8;
      const speed = 90 + r() * 260;
      this.add({
        kind: 'debris', x, y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: 0.6 + r() * 0.8, max: 1.4, size: 2 + r() * 5,
        spin: (r() - 0.5) * 20, angle: r() * 6, color,
      });
    }
  }

  confetti(x, y, amount = 26) {
    const r = this.random;
    for (let i = 0; i < amount; i += 1) {
      const angle = -Math.PI / 2 + (r() - 0.5) * 1.9;
      const speed = 160 + r() * 300;
      this.add({
        kind: 'confetti', x, y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: 1.4 + r() * 1.2, max: 2.6, size: 3 + r() * 4,
        spin: (r() - 0.5) * 24, angle: r() * 6,
        color: ['#f2b544', '#4fc3b0', '#e8734a', '#f5e6c8'][Math.floor(r() * 4)],
      });
    }
  }

  impact(x, y, force) {
    const power = Math.min(2.4, force / 3000);
    if (force > 2600) {
      this.dust(x, y, 10, 1 + power);
      this.sparks(x, y, 8, 0.8 + power * 0.7);
      this.shake = Math.min(12, this.shake + 3 + power * 3);
    } else if (force > 1300) {
      this.dust(x, y, 4, 0.8);
      this.shake = Math.min(7, this.shake + 1.1);
    }
  }

  jointBreak(x, y) {
    this.sparks(x, y, 14, 1.5);
    this.dust(x, y, 5, 0.8);
    this.shake = Math.min(14, this.shake + 5);
  }

  destroy(x, y, color) {
    this.debris(x, y, 12, color);
    this.smoke(x, y, 4);
    this.shake = Math.min(12, this.shake + 4);
  }

  celebrate(x, y) {
    this.confetti(x, y, 36);
    this.completionGlow = 1;
  }

  update(dt) {
    this.time += dt;
    this.shake *= Math.pow(0.02, dt);
    if (this.shake < 0.1) this.shake = 0;
    this.completionGlow = Math.max(0, this.completionGlow - dt * 0.35);
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'spark') {
        p.vy += 620 * dt;
        p.vx *= 0.99;
      } else if (p.kind === 'debris') {
        p.vy += 900 * dt;
        p.angle = (p.angle ?? 0) + (p.spin ?? 0) * dt;
      } else if (p.kind === 'dust' || p.kind === 'smoke') {
        p.vx *= 0.985;
        p.vy -= 8 * dt;
        if (p.kind === 'smoke') p.size += 9 * dt;
        else p.size += 3 * dt;
      } else if (p.kind === 'confetti') {
        p.vy += 180 * dt;
        p.vx *= 0.995;
        p.angle = (p.angle ?? 0) + (p.spin ?? 0) * dt;
      }
    }
  }
}
