/**
 * Particle system and twinkling starfield for Planetary Slingshot: Cosmic Journey.
 */

import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from './physics.js';

export class Starfield {
  constructor(count = 150) {
    this.stars = Array.from({ length: count }, () => ({
      x: Math.random() * LOGICAL_WIDTH,
      y: Math.random() * LOGICAL_HEIGHT,
      radius: Math.random() * 1.6 + 0.4,
      alpha: Math.random() * 0.6 + 0.25,
      twinkleSpeed: Math.random() * 2.2 + 0.8,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  render(ctx, time) {
    for (const s of this.stars) {
      const flicker = 0.65 + 0.35 * Math.sin(time * s.twinkleSpeed + s.phase);
      ctx.fillStyle = `rgba(220, 235, 255, ${(s.alpha * flicker).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export class ParticleSystem {
  constructor() {
    this.particles = [];
  }

  clear() {
    this.particles.length = 0;
  }

  emitTrail(x, y, vx, vy, color = '#4cc9f0') {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 4,
      y: y + (Math.random() - 0.5) * 4,
      vx: -vx * 0.12 + (Math.random() - 0.5) * 24,
      vy: -vy * 0.12 + (Math.random() - 0.5) * 24,
      life: 0.45,
      maxLife: 0.45,
      radius: Math.random() * 2.4 + 1.4,
      color,
    });
  }

  emitBurst(x, y, count = 24, color = '#ffd166', speed = 170) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const mag = (0.35 + Math.random() * 0.65) * speed;
      const life = 0.45 + Math.random() * 0.45;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        life,
        maxLife: life,
        radius: Math.random() * 3 + 1.5,
        color,
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
    }
  }

  render(ctx) {
    for (const p of this.particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = ratio;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * ratio, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
