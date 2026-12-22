/**
 * Particle system and multi-layer parallax cosmic environment
 * for Planetary Slingshot: Cosmic Journey.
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

export class CosmicEnvironment {
  constructor() {
    // 3 parallax star layers (far, mid, near)
    this.starLayers = [
      this._createStarLayer(110, 0.35, 0.8, 0.08),
      this._createStarLayer(70, 0.6, 1.3, 0.18),
      this._createStarLayer(35, 0.9, 1.9, 0.32),
    ];

    // Colorful nebula clouds
    this.nebulas = [
      { x: 240, y: 190, r: 360, color: 'rgba(114, 9, 183, 0.18)', depth: 0.06, phase: 0 },
      { x: 980, y: 520, r: 400, color: 'rgba(76, 201, 240, 0.15)', depth: 0.08, phase: 1.8 },
      { x: 640, y: 140, r: 320, color: 'rgba(247, 37, 133, 0.12)', depth: 0.05, phase: 3.1 },
      { x: 420, y: 580, r: 340, color: 'rgba(67, 97, 238, 0.14)', depth: 0.07, phase: 4.5 },
    ];

    // Distant spiral galaxies
    this.galaxies = [
      { x: 210, y: 140, size: 46, angle: 0.4, speed: 0.04, color: '#8be9fd', depth: 0.04 },
      { x: 1050, y: 150, size: 38, angle: 2.1, speed: -0.03, color: '#f72585', depth: 0.05 },
    ];

    // Distant background planets
    this.distantPlanets = [
      { x: 160, y: 560, r: 28, color: '#3a0ca3', rim: '#4cc9f0', ring: true, depth: 0.1 },
      { x: 1120, y: 460, r: 20, color: '#7209b7', rim: '#f72585', ring: false, depth: 0.09 },
    ];

    // Floating cosmic dust motes
    this.motes = Array.from({ length: 42 }, () => ({
      x: Math.random() * LOGICAL_WIDTH,
      y: Math.random() * LOGICAL_HEIGHT,
      vx: (Math.random() - 0.5) * 14,
      vy: (Math.random() - 0.5) * 10,
      r: Math.random() * 2 + 0.8,
      alpha: Math.random() * 0.45 + 0.15,
      color: Math.random() > 0.5 ? '#4cc9f0' : '#ffd166',
      depth: 0.25,
    }));

    this.parallaxX = 0;
    this.parallaxY = 0;
  }

  _createStarLayer(count, minR, maxR, depth) {
    const palette = ['#ffffff', '#cce6ff', '#ffe6cc', '#b8f2ff'];
    return {
      depth,
      stars: Array.from({ length: count }, () => ({
        x: Math.random() * LOGICAL_WIDTH,
        y: Math.random() * LOGICAL_HEIGHT,
        r: minR + Math.random() * (maxR - minR),
        alpha: 0.35 + Math.random() * 0.6,
        twinkleSpeed: 0.9 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        color: palette[Math.floor(Math.random() * palette.length)],
      })),
    };
  }

  update(dt, targetParallaxX = 0, targetParallaxY = 0) {
    // Smoothly interpolate parallax offset
    this.parallaxX += (targetParallaxX - this.parallaxX) * Math.min(1, dt * 4);
    this.parallaxY += (targetParallaxY - this.parallaxY) * Math.min(1, dt * 4);

    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < -10) m.x = LOGICAL_WIDTH + 10;
      if (m.x > LOGICAL_WIDTH + 10) m.x = -10;
      if (m.y < -10) m.y = LOGICAL_HEIGHT + 10;
      if (m.y > LOGICAL_HEIGHT + 10) m.y = -10;
    }
  }

  render(ctx, time) {
    // 1. Nebula clouds
    for (const n of this.nebulas) {
      const pulse = 1 + 0.06 * Math.sin(time * 0.5 + n.phase);
      const nx = n.x + this.parallaxX * n.depth;
      const ny = n.y + this.parallaxY * n.depth;
      const grad = ctx.createRadialGradient(nx, ny, 10, nx, ny, n.r * pulse);
      grad.addColorStop(0, n.color);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(nx, ny, n.r * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Distant spiral galaxies
    for (const g of this.galaxies) {
      const gx = g.x + this.parallaxX * g.depth;
      const gy = g.y + this.parallaxY * g.depth;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(g.angle + time * g.speed);
      ctx.globalAlpha = 0.35;

      const core = ctx.createRadialGradient(0, 0, 1, 0, 0, g.size);
      core.addColorStop(0, '#ffffff');
      core.addColorStop(0.25, g.color);
      core.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.ellipse(0, 0, g.size, g.size * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Multi-layer twinkling stars
    for (const layer of this.starLayers) {
      const ox = this.parallaxX * layer.depth;
      const oy = this.parallaxY * layer.depth;
      for (const s of layer.stars) {
        const flicker = 0.6 + 0.4 * Math.sin(time * s.twinkleSpeed + s.phase);
        const sx = ((s.x + ox) % LOGICAL_WIDTH + LOGICAL_WIDTH) % LOGICAL_WIDTH;
        const sy = ((s.y + oy) % LOGICAL_HEIGHT + LOGICAL_HEIGHT) % LOGICAL_HEIGHT;
        ctx.globalAlpha = s.alpha * flicker;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 4. Distant background planets
    for (const p of this.distantPlanets) {
      const px = p.x + this.parallaxX * p.depth;
      const py = p.y + this.parallaxY * p.depth;
      ctx.save();
      ctx.globalAlpha = 0.5;
      const grad = ctx.createRadialGradient(px - p.r * 0.35, py - p.r * 0.35, 2, px, py, p.r);
      grad.addColorStop(0, p.rim);
      grad.addColorStop(0.45, p.color);
      grad.addColorStop(1, '#050711');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();

      if (p.ring) {
        ctx.translate(px, py);
        ctx.rotate(-0.3);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.75, p.r * 0.38, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Floating cosmic dust motes
    for (const m of this.motes) {
      const mx = m.x + this.parallaxX * m.depth;
      const my = m.y + this.parallaxY * m.depth;
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

export class ParticleSystem {
  constructor(maxParticles = 320) {
    this.particles = [];
    this.maxParticles = maxParticles;
  }

  _push(p) {
    if (this.particles.length >= this.maxParticles) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  clear() {
    this.particles.length = 0;
  }

  emitTrail(x, y, vx, vy, color = '#4cc9f0') {
    this._push({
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

  emitLaunchBurst(x, y, angle) {
    const backAngle = angle + Math.PI;
    for (let i = 0; i < 20; i++) {
      const spread = backAngle + (Math.random() - 0.5) * 0.9;
      const speed = 90 + Math.random() * 140;
      const life = 0.35 + Math.random() * 0.3;
      this._push({
        x,
        y,
        vx: Math.cos(spread) * speed,
        vy: Math.sin(spread) * speed,
        life,
        maxLife: life,
        radius: Math.random() * 2.8 + 1.5,
        color: i % 2 === 0 ? '#4cc9f0' : '#ffffff',
      });
    }
  }

  emitSparks(x, y, count = 26, color = '#ff4d6d') {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 220;
      const life = 0.35 + Math.random() * 0.4;
      this._push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        radius: Math.random() * 2.2 + 1.0,
        color: i % 3 === 0 ? '#ffd166' : color,
      });
    }
  }

  emitVictory(x, y) {
    const palette = ['#4cc9f0', '#ffd166', '#f72585', '#06d6a0', '#ffffff'];
    for (let i = 0; i < 42; i++) {
      const angle = (Math.PI * 2 * i) / 42 + Math.random() * 0.25;
      const speed = 80 + Math.random() * 210;
      const life = 0.65 + Math.random() * 0.55;
      this._push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        radius: Math.random() * 3.2 + 1.6,
        color: palette[i % palette.length],
      });
    }
  }

  emitBurst(x, y, count = 24, color = '#ffd166', speed = 170) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const mag = (0.35 + Math.random() * 0.65) * speed;
      const life = 0.45 + Math.random() * 0.45;
      this._push({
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
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = ratio;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * ratio, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
