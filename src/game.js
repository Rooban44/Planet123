/**
 * Main game loop, rendering, and state management for
 * Planetary Slingshot: Cosmic Journey.
 */

import {
  LOGICAL_WIDTH,
  LOGICAL_HEIGHT,
  stepProbe,
  checkCircleCollision,
  checkSegmentCircleCollision,
  computeSlingshotVelocity,
  predictTrajectory,
  getInfluenceRadius,
} from './physics.js';
import { CosmicEnvironment, ParticleSystem } from './particles.js';
import { LEVELS } from './levels.js';
import { UIManager, SoundFX } from './ui.js';

const PROBE_RADIUS = 9;
const STAR_RADIUS = 14;
const OUT_OF_BOUNDS_MARGIN = 140;

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');

    this.cosmicEnv = new CosmicEnvironment();
    this.particles = new ParticleSystem();
    this.sound = new SoundFX();
    this.pointerParallax = { x: 0, y: 0 };

    this.ui = new UIManager({
      onStartGame: () => this.loadLevel(0),
      onResetLevel: () => this.loadLevel(this.currentLevelIndex),
      onNextLevel: () => this.loadLevel(this.currentLevelIndex + 1),
      onSelectLevel: (idx) => this.loadLevel(idx),
      onRequestLevelsList: () => this.ui.renderLevelSelect(LEVELS),
      onToggleSound: () => this.sound.toggleMute(),
      onMusicVolume: (v) => this.sound.setMusicVolume(v),
      onSfxVolume: (v) => this.sound.setSfxVolume(v),
      onToggleTrajectory: (enabled) => {
        this.showTrajectory = enabled;
      },
      onTogglePause: () => this.togglePause(),
      onReturnToMenu: () => {
        this.state = 'MENU';
        this.paused = false;
        this.sound.stopEngine();
        this.sound.startMusic('menu');
      },
    });

    this.showTrajectory = true;
    this.paused = false;
    this.score = 0;
    this.timeLeft = 60;
    this.currentPowerPct = null;

    this.currentLevelIndex = 0;
    this.level = null;
    this.state = 'MENU'; // MENU | READY | AIMING | FLYING | PAUSED | WON | LOST
    this.stateBeforePause = null;
    this.shots = 0;
    this.collectedStars = 0;
    this.stars = [];
    this.beaconAnims = [];
    this.impactAnims = [];
    this.shakeTime = 0;

    this.probe = { x: 0, y: 0, vx: 0, vy: 0, angle: 0 };
    this.isDragging = false;
    this.dragPos = { x: 0, y: 0 };
    this.trajectory = [];
    this.predictedCollision = null;

    this.lastTime = performance.now();
    this.elapsedTime = 0;

    this._resizeCanvas();
    window.addEventListener('resize', () => this._resizeCanvas());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this._resizeCanvas(), 100);
    });
    this._bindInput();

    requestAnimationFrame((t) => this._loop(t));
  }

  _resizeCanvas() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const targetAspect = LOGICAL_WIDTH / LOGICAL_HEIGHT;
    const windowAspect = vw / vh;

    let displayW, displayH;
    if (windowAspect > targetAspect) {
      displayH = vh;
      displayW = vh * targetAspect;
    } else {
      displayW = vw;
      displayH = vw / targetAspect;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.style.width = `${Math.floor(displayW)}px`;
    this.canvas.style.height = `${Math.floor(displayH)}px`;
    this.canvas.width = Math.floor(LOGICAL_WIDTH * dpr);
    this.canvas.height = Math.floor(LOGICAL_HEIGHT * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _toLogicalCoords(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
      y: ((clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
    };
  }

  _bindInput() {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'READY' && this.state !== 'AIMING') return;
      const pos = this._toLogicalCoords(e.clientX, e.clientY);
      const dist = Math.hypot(pos.x - this.probe.x, pos.y - this.probe.y);
      if (dist <= 95) {
        this.state = 'AIMING';
        this.isDragging = true;
        this.dragPos = pos;
        this.canvas.setPointerCapture(e.pointerId);
        this._updateAimPreview();
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const pos = this._toLogicalCoords(e.clientX, e.clientY);
      this.pointerParallax.x = (LOGICAL_WIDTH / 2 - pos.x) * 0.14;
      this.pointerParallax.y = (LOGICAL_HEIGHT / 2 - pos.y) * 0.14;
      if (!this.isDragging || this.state !== 'AIMING') return;
      this.dragPos = pos;
      this._updateAimPreview();
    });

    const releaseSlingshot = () => {
      if (!this.isDragging || this.state !== 'AIMING') return;
      this.isDragging = false;
      const { vx, vy, powerRatio } = computeSlingshotVelocity(this.probe, this.dragPos);
      this.trajectory = [];
      this.predictedCollision = null;

      if (powerRatio > 0.06) {
        this.probe.vx = vx;
        this.probe.vy = vy;
        this.probe.angle = Math.atan2(vy, vx);
        this.shots += 1;
        this.currentPowerPct = null;
        this.state = 'FLYING';
        this.particles.emitLaunchBurst(this.probe.x, this.probe.y, this.probe.angle);
        if (this.level.isTutorial) {
          this.ui.aimHint.textContent =
            'Step 2/2: Watch the planet’s gravity curve your path toward the Orbital Beacon!';
          this.ui.showAimHint(true);
        } else {
          this.ui.showAimHint(false);
        }
        this.ui.updateHUD(
          this.currentLevelIndex,
          LEVELS.length,
          this.level.name,
          this.shots,
          this.collectedStars,
          this.stars.length
        );
        this.sound.launch();
        this.sound.startEngine();
      } else {
        this.state = 'READY';
        this.currentPowerPct = null;
        this._syncHUD();
      }
    };

    this.canvas.addEventListener('pointerup', releaseSlingshot);
    this.canvas.addEventListener('pointercancel', releaseSlingshot);

    window.addEventListener('keydown', (e) => {
      if ((e.key === 'r' || e.key === 'R') && this.state !== 'MENU') {
        this.loadLevel(this.currentLevelIndex);
      } else if (
        (e.key === 'p' || e.key === 'P' || e.key === 'Escape') &&
        (this.state === 'READY' || this.state === 'AIMING' || this.state === 'FLYING' || this.state === 'PAUSED')
      ) {
        this.togglePause();
      }
    });
  }

  togglePause() {
    if (this.state === 'PAUSED') {
      this.paused = false;
      this.state = this.stateBeforePause || 'READY';
      this.stateBeforePause = null;
      this.ui.showPause(false);
      if (this.state === 'FLYING') {
        this.sound.startEngine();
      }
      return;
    }

    if (this.state !== 'READY' && this.state !== 'AIMING' && this.state !== 'FLYING') return;
    this.stateBeforePause = this.state;
    this.state = 'PAUSED';
    this.paused = true;
    this.isDragging = false;
    this.ui.showPause(true);
    this.sound.stopEngine();
  }

  _syncHUD() {
    this.ui.updateHUD(
      this.currentLevelIndex,
      LEVELS.length,
      this.level.name,
      this.shots,
      this.collectedStars,
      this.stars.length,
      this.score,
      this.timeLeft,
      this.currentPowerPct
    );
  }

  _updateAimPreview() {
    const vel = computeSlingshotVelocity(this.probe, this.dragPos);
    this.currentPowerPct = Math.round(vel.powerRatio * 100);
    this._syncHUD();
    if (vel.powerRatio > 0.06) {
      this.probe.angle = Math.atan2(vel.vy, vel.vx);
      const prediction = predictTrajectory(
        this.probe,
        vel,
        this.level.bodies,
        this.level.hazards,
        this.level.goal,
        PROBE_RADIUS
      );
      this.trajectory = prediction.points;
      this.predictedCollision = prediction.collision;
    } else {
      this.trajectory = [];
      this.predictedCollision = null;
    }
  }

  loadLevel(index) {
    const safeIndex = Math.max(0, Math.min(index, LEVELS.length - 1));
    this.currentLevelIndex = safeIndex;
    this.level = LEVELS[safeIndex];

    this.state = 'READY';
    this.stateBeforePause = null;
    this.paused = false;
    this.timeLeft = 60;
    this.currentPowerPct = null;
    this.ui.showPause(false);
    this.sound.stopEngine();
    this.sound.startMusic('game');
    this.shots = 0;
    this.collectedStars = 0;
    this.stars = this.level.stars.map((s) => ({ ...s, collected: false }));
    this.hazards = this.level.hazards.map((h) => ({
      ...h,
      originX: h.x,
      originY: h.y,
      originX1: h.x1,
      originY1: h.y1,
      originX2: h.x2,
      originY2: h.y2,
    }));
    this.beaconAnims = [];
    this.impactAnims = [];
    this.shakeTime = 0;
    this.particles.clear();
    this.trajectory = [];
    this.isDragging = false;

    this.probe = {
      x: this.level.spawn.x,
      y: this.level.spawn.y,
      vx: 0,
      vy: 0,
      angle: 0,
    };

    this.ui.showHUD(true);
    if (this.level.isTutorial) {
      this.ui.aimHint.textContent =
        'Step 1/2: Drag back from the spacecraft to aim, then release to launch!';
    } else {
      this.ui.aimHint.textContent =
        'Drag back from the probe to aim & slingshot • Collect beacons • Reach the Warp Gate';
    }
    this.ui.showAimHint(true);
    this.ui.updateHUD(
      this.currentLevelIndex,
      LEVELS.length,
      this.level.name,
      this.shots,
      this.collectedStars,
      this.stars.length
    );
  }

  _update(dt) {
    if (this.paused || this.state === 'PAUSED') return;
    this.elapsedTime += dt;
    this.particles.update(dt);

    if (this.state === 'READY' || this.state === 'AIMING' || this.state === 'FLYING') {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      this._syncHUD();
      if (this.timeLeft <= 0) {
        this._failLevel('Mission timer expired!');
        return;
      }
    }

    // Update beacon & impact animations
    for (let i = this.beaconAnims.length - 1; i >= 0; i--) {
      this.beaconAnims[i].life -= dt;
      if (this.beaconAnims[i].life <= 0) {
        this.beaconAnims.splice(i, 1);
      }
    }
    for (let i = this.impactAnims.length - 1; i >= 0; i--) {
      this.impactAnims[i].life -= dt;
      if (this.impactAnims[i].life <= 0) {
        this.impactAnims.splice(i, 1);
      }
    }
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    const targetPx =
      this.state === 'FLYING'
        ? (LOGICAL_WIDTH / 2 - this.probe.x) * 0.18
        : this.pointerParallax.x;
    const targetPy =
      this.state === 'FLYING'
        ? (LOGICAL_HEIGHT / 2 - this.probe.y) * 0.18
        : this.pointerParallax.y;
    this.cosmicEnv.update(dt, targetPx, targetPy);

    // Update dynamic hazards (even during aiming so players can time their launch)
    if (this.hazards) {
      for (const h of this.hazards) {
        if (h.type === 'dangerZone') {
          h.radius = h.baseRadius + Math.sin(this.elapsedTime * h.pulseSpeed) * h.pulseAmp;
        }
        if (h.motion) {
          const t = this.elapsedTime * h.motion.speed + (h.motion.phase || 0);
          if (h.motion.kind === 'oscillate') {
            const offset = Math.sin(t) * h.motion.amp;
            if (h.type === 'barrier') {
              if (h.motion.axis === 'x') {
                h.x1 = h.originX1 + offset;
                h.x2 = h.originX2 + offset;
              } else {
                h.y1 = h.originY1 + offset;
                h.y2 = h.originY2 + offset;
              }
            } else {
              if (h.motion.axis === 'x') h.x = h.originX + offset;
              else h.y = h.originY + offset;
            }
          } else if (h.motion.kind === 'orbit') {
            h.x = h.motion.cx + Math.cos(t) * h.motion.rx;
            h.y = h.motion.cy + Math.sin(t) * h.motion.ry;
          }
        }
      }
    }

    if (this.state !== 'FLYING') return;

    stepProbe(this.probe, this.level.bodies, dt, 4);
    const targetAngle = Math.atan2(this.probe.vy, this.probe.vx);
    // Smoothly interpolate angle toward velocity direction
    let angleDiff = targetAngle - this.probe.angle;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    this.probe.angle += angleDiff * Math.min(1, dt * 14);

    // Emit engine particle trail from rear thruster
    const exhaustX = this.probe.x - Math.cos(this.probe.angle) * (PROBE_RADIUS + 4);
    const exhaustY = this.probe.y - Math.sin(this.probe.angle) * (PROBE_RADIUS + 4);
    this.particles.emitTrail(exhaustX, exhaustY, this.probe.vx, this.probe.vy, '#4cc9f0');

    // Check orbital beacon collection
    for (const star of this.stars) {
      if (!star.collected && checkCircleCollision(this.probe, PROBE_RADIUS, star, STAR_RADIUS)) {
        star.collected = true;
        this.collectedStars += 1;
        this.score += 250;
        this.beaconAnims.push({ x: star.x, y: star.y, life: 0.45, maxLife: 0.45 });
        this.particles.emitBurst(star.x, star.y, 24, '#ffd166', 165);
        this.sound.star();
        this.ui.updateHUD(
          this.currentLevelIndex,
          LEVELS.length,
          this.level.name,
          this.shots,
          this.collectedStars,
          this.stars.length
        );

        if (this.level.completeOnBeacon) {
          this._winLevel(3);
          return;
        }
        if (this.level.completeOnAllBeacons && this.collectedStars >= this.stars.length) {
          this._winLevel(3);
          return;
        }
      }
    }

    // Check Warp Gate (Goal)
    if (
      this.level.goal &&
      checkCircleCollision(this.probe, PROBE_RADIUS, this.level.goal, this.level.goal.radius)
    ) {
      this.particles.emitBurst(this.level.goal.x, this.level.goal.y, 36, '#4cc9f0', 210);
      this._winLevel(this.collectedStars);
      return;
    }

    // Check Planet / Black Hole collisions
    for (const body of this.level.bodies) {
      if (checkCircleCollision(this.probe, PROBE_RADIUS, body, body.radius)) {
        this._failLevel(
          body.isBlackHole
            ? 'Pulled past the event horizon!'
            : 'Crashed into a planetary surface!'
        );
        return;
      }
    }

    // Check Space Obstacle collisions
    for (const hazard of this.hazards) {
      if (hazard.type === 'barrier') {
        if (
          checkSegmentCircleCollision(
            hazard.x1,
            hazard.y1,
            hazard.x2,
            hazard.y2,
            hazard.thickness,
            this.probe,
            PROBE_RADIUS
          )
        ) {
          this._failLevel('Intercepted by a stationary energy barrier!');
          return;
        }
      } else if (checkCircleCollision(this.probe, PROBE_RADIUS, hazard, hazard.radius)) {
        const label =
          hazard.type === 'debris'
            ? 'Hit floating space debris!'
            : hazard.type === 'rock'
              ? 'Collided with a space rock!'
              : hazard.type === 'dangerZone'
                ? 'Entered a pulsating danger zone!'
                : 'Struck an asteroid hazard!';
        this._failLevel(label);
        return;
      }
    }

    // Check Out of Bounds
    if (
      this.probe.x < -OUT_OF_BOUNDS_MARGIN ||
      this.probe.x > LOGICAL_WIDTH + OUT_OF_BOUNDS_MARGIN ||
      this.probe.y < -OUT_OF_BOUNDS_MARGIN ||
      this.probe.y > LOGICAL_HEIGHT + OUT_OF_BOUNDS_MARGIN
    ) {
      this._failLevel('Your probe drifted beyond deep-space comms range.');
    }
  }

  _winLevel(starsEarned) {
    this.state = 'WON';
    const completionTime = Math.max(0.1, 60 - this.timeLeft);
    const timeBonus = Math.round(this.timeLeft * 15);
    const attemptBonus = Math.max(0, 500 - (this.shots - 1) * 150);
    this.score += timeBonus + attemptBonus;

    const rating =
      this.shots <= 1 && completionTime <= 18
        ? 'S-RANK'
        : this.shots <= 2
          ? 'A-RANK'
          : 'B-RANK';

    this._syncHUD();
    this.sound.stopEngine();
    this.ui.showAimHint(false);
    this.particles.emitVictory(this.probe.x, this.probe.y);
    this.sound.win();
    this.ui.saveLevelResult(this.level.id, starsEarned, this.score);
    this.ui.showResult({
      won: true,
      stars: starsEarned,
      hasNext: this.currentLevelIndex < LEVELS.length - 1,
      reason: this.level.description,
      score: this.score,
      completionTime,
      attempts: this.shots,
      beacons: this.collectedStars,
      totalBeacons: this.stars.length,
      rating,
    });
  }

  _failLevel(reason) {
    this.state = 'LOST';
    this.sound.stopEngine();
    this.ui.showAimHint(false);
    this.shakeTime = 0.35;
    this.impactAnims.push({ x: this.probe.x, y: this.probe.y, life: 0.5, maxLife: 0.5 });
    this.particles.emitSparks(this.probe.x, this.probe.y, 30, '#ff4d6d');
    this.sound.crash();
    this.ui.showResult({
      won: false,
      stars: 0,
      hasNext: false,
      reason,
    });
  }

  _render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.save();
    if (this.shakeTime > 0) {
      const mag = (this.shakeTime / 0.35) * 8;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // Multi-layer Parallax Cosmic Environment
    this.cosmicEnv.render(ctx, this.elapsedTime);

    if (this.state === 'MENU') {
      this._renderMenuVista(ctx);
      ctx.restore();
      return;
    }

    if (!this.level) {
      ctx.restore();
      return;
    }

    // Gravity Wells & Planets
    for (const body of this.level.bodies) {
      this._renderBody(ctx, body);
    }

    // Asteroid Hazards
    for (const hazard of this.hazards) {
      this._renderHazard(ctx, hazard);
    }

    // Orbital Beacons
    for (const star of this.stars) {
      if (!star.collected) {
        this._renderStar(ctx, star.x, star.y);
      }
    }

    // Beacon collection shockwave animations
    for (const anim of this.beaconAnims) {
      const progress = 1 - anim.life / anim.maxLife;
      const radius = STAR_RADIUS + progress * 34;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3 * (1 - progress);
      ctx.beginPath();
      ctx.arc(anim.x, anim.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Warp Gate
    if (this.level.goal) {
      this._renderGoal(ctx, this.level.goal);
    }

    // Trajectory Preview & Slingshot Line
    if (this.state === 'AIMING' && this.isDragging) {
      this._renderSlingshot(ctx);
    }

    // Particles
    this.particles.render(ctx);

    // Impact shockwave animations
    for (const anim of this.impactAnims) {
      const progress = 1 - anim.life / anim.maxLife;
      const radius = 10 + progress * 46;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress);
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 4 * (1 - progress);
      ctx.beginPath();
      ctx.arc(anim.x, anim.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Probe
    if (this.state !== 'LOST') {
      this._renderProbe(ctx);
    }

    ctx.restore();
  }

  _renderBody(ctx, body) {
    // Glowing gravitational influence zone
    const auraRadius = getInfluenceRadius(body);
    const aura = ctx.createRadialGradient(body.x, body.y, body.radius * 0.85, body.x, body.y, auraRadius);
    aura.addColorStop(0, body.glow);
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(body.x, body.y, auraRadius, 0, Math.PI * 2);
    ctx.fill();

    // Subtle influence boundary ring
    ctx.save();
    ctx.strokeStyle = body.glow;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(body.x, body.y, auraRadius * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Planet body
    ctx.save();
    ctx.beginPath();
    ctx.arc(body.x, body.y, body.radius, 0, Math.PI * 2);
    if (body.isBlackHole) {
      ctx.fillStyle = '#050508';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ff4d6d';
      ctx.stroke();
    } else {
      const grad = ctx.createRadialGradient(
        body.x - body.radius * 0.3,
        body.y - body.radius * 0.3,
        body.radius * 0.15,
        body.x,
        body.y,
        body.radius
      );
      grad.addColorStop(0, '#ffffff44');
      grad.addColorStop(0.35, body.color);
      grad.addColorStop(1, '#080c1c');
      ctx.fillStyle = grad;
      ctx.fill();

      // Atmospheric rim glow
      ctx.strokeStyle = body.glow;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();

    // Optional planetary ring
    if (body.ring) {
      ctx.save();
      ctx.translate(body.x, body.y);
      ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, body.radius * 1.65, body.radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _renderHazard(ctx, hazard) {
    if (hazard.type === 'dangerZone') {
      const pulse = 0.55 + 0.45 * Math.sin(this.elapsedTime * 6);
      ctx.save();
      const grad = ctx.createRadialGradient(
        hazard.x,
        hazard.y,
        hazard.radius * 0.2,
        hazard.x,
        hazard.y,
        hazard.radius * 1.3
      );
      grad.addColorStop(0, `rgba(255, 77, 109, ${(0.45 * pulse).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(255, 77, 109, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.radius * 1.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 77, 109, ${(0.65 + 0.3 * pulse).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (hazard.type === 'barrier') {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(255, 77, 109, 0.85)';
      ctx.shadowBlur = 14;
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = hazard.thickness;
      ctx.beginPath();
      ctx.moveTo(hazard.x1, hazard.y1);
      ctx.lineTo(hazard.x2, hazard.y2);
      ctx.stroke();

      ctx.strokeStyle = '#ffd6e0';
      ctx.lineWidth = hazard.thickness * 0.35;
      ctx.beginPath();
      ctx.moveTo(hazard.x1, hazard.y1);
      ctx.lineTo(hazard.x2, hazard.y2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(hazard.x, hazard.y);

    if (hazard.type === 'debris') {
      ctx.rotate(-this.elapsedTime * 0.55);
      ctx.fillStyle = '#4a5759';
      ctx.strokeStyle = '#ff9f1c';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-hazard.radius * 0.9, -hazard.radius * 0.4);
      ctx.lineTo(hazard.radius * 0.8, -hazard.radius * 0.7);
      ctx.lineTo(hazard.radius * 0.5, hazard.radius * 0.8);
      ctx.lineTo(-hazard.radius * 0.6, hazard.radius * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Asteroid or space rock
    ctx.rotate(this.elapsedTime * (hazard.type === 'rock' ? 0.4 : 0.22));
    ctx.fillStyle = hazard.type === 'rock' ? '#6c757d' : '#5c677d';
    ctx.strokeStyle = '#adb5bd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const spikes = hazard.type === 'rock' ? 6 : 8;
    for (let i = 0; i < spikes; i++) {
      const angle = (Math.PI * 2 * i) / spikes;
      const r = hazard.radius * (i % 2 === 0 ? 1 : 0.78);
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _renderStar(ctx, x, y) {
    const pulse = 1 + 0.14 * Math.sin(this.elapsedTime * 4.5);
    ctx.save();
    ctx.translate(x, y);

    // Outer pulsating glow
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, STAR_RADIUS * 2.1 * pulse);
    glow.addColorStop(0, 'rgba(255, 209, 102, 0.7)');
    glow.addColorStop(0.5, 'rgba(76, 201, 240, 0.25)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, STAR_RADIUS * 2.1 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Outer rotating dashed orbital ring
    ctx.save();
    ctx.rotate(this.elapsedTime * 1.6);
    ctx.strokeStyle = '#4cc9f0';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, STAR_RADIUS * 1.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner counter-rotating ring
    ctx.save();
    ctx.rotate(-this.elapsedTime * 2.2);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, STAR_RADIUS * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Glowing beacon core
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#fff3b0';
    ctx.shadowColor = 'rgba(255, 209, 102, 0.95)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _renderGoal(ctx, goal) {
    const pulse = 1 + 0.08 * Math.sin(this.elapsedTime * 3.5);
    ctx.save();
    ctx.translate(goal.x, goal.y);

    // Outer glow
    const grad = ctx.createRadialGradient(0, 0, goal.radius * 0.2, 0, 0, goal.radius * 1.6);
    grad.addColorStop(0, 'rgba(76, 201, 240, 0.75)');
    grad.addColorStop(0.6, 'rgba(114, 9, 183, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, goal.radius * 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Rotating portal ring
    ctx.rotate(this.elapsedTime * 1.8);
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = '#4cc9f0';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, goal.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _renderMenuVista(ctx) {
    // Distant cosmic nebula / galaxy glows
    const nebula1 = ctx.createRadialGradient(260, 180, 20, 260, 180, 340);
    nebula1.addColorStop(0, 'rgba(114, 9, 183, 0.24)');
    nebula1.addColorStop(0.5, 'rgba(67, 97, 238, 0.1)');
    nebula1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = nebula1;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const nebula2 = ctx.createRadialGradient(1040, 540, 20, 1040, 540, 360);
    nebula2.addColorStop(0, 'rgba(76, 201, 240, 0.2)');
    nebula2.addColorStop(0.5, 'rgba(247, 37, 133, 0.08)');
    nebula2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = nebula2;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Decorative glowing planets
    this._renderBody(ctx, {
      x: 210,
      y: 520,
      radius: 82,
      color: '#4361ee',
      glow: 'rgba(67, 97, 238, 0.36)',
      ring: true,
    });

    this._renderBody(ctx, {
      x: 1060,
      y: 210,
      radius: 64,
      color: '#f72585',
      glow: 'rgba(247, 37, 133, 0.34)',
      ring: false,
    });

    // Orbiting probe around the upper-right planet
    const orbitAngle = this.elapsedTime * 0.7;
    const px = 1060 + Math.cos(orbitAngle) * 125;
    const py = 210 + Math.sin(orbitAngle) * 125;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(orbitAngle + Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#4cc9f0';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-8, -6);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _renderSlingshot(ctx) {
    const { vx, vy, powerRatio } = computeSlingshotVelocity(this.probe, this.dragPos);
    const isReady = powerRatio > 0.06;

    // Color shifts from cyan -> gold -> coral-pink as power increases
    const powerColor =
      !isReady
        ? 'rgba(147, 167, 209, 0.45)'
        : powerRatio < 0.55
          ? '#4cc9f0'
          : powerRatio < 0.85
            ? '#ffd166'
            : '#ff4d6d';

    // Trajectory dots
    if (this.showTrajectory && isReady) {
      const hasDanger =
        this.predictedCollision &&
        (this.predictedCollision.type === 'body' || this.predictedCollision.type === 'hazard');
      const hasGoal = this.predictedCollision && this.predictedCollision.type === 'goal';

      for (let i = 0; i < this.trajectory.length; i++) {
        const pt = this.trajectory[i];
        const alpha = Math.max(0.12, 1 - i / this.trajectory.length);
        ctx.fillStyle = hasDanger
          ? `rgba(255, 77, 109, ${alpha.toFixed(2)})`
          : hasGoal
            ? `rgba(6, 214, 160, ${alpha.toFixed(2)})`
            : `rgba(139, 233, 253, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }

      // Predicted collision / target lock marker
      if (this.predictedCollision) {
        const c = this.predictedCollision;
        ctx.save();
        ctx.translate(c.x, c.y);
        if (hasGoal) {
          ctx.strokeStyle = '#06d6a0';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeStyle = '#ff4d6d';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 10, 0, Math.PI * 2);
          ctx.moveTo(-5, -5);
          ctx.lineTo(5, 5);
          ctx.moveTo(5, -5);
          ctx.lineTo(-5, 5);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Pull-back tension line
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(this.probe.x, this.probe.y);
    ctx.lineTo(this.dragPos.x, this.dragPos.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Power indicator arc around spacecraft
    ctx.strokeStyle = powerColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(
      this.probe.x,
      this.probe.y,
      24,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * powerRatio
    );
    ctx.stroke();

    // Forward aiming arrow
    if (isReady) {
      const angle = Math.atan2(vy, vx);
      const arrowLen = 36 + powerRatio * 74;
      const tipX = this.probe.x + Math.cos(angle) * arrowLen;
      const tipY = this.probe.y + Math.sin(angle) * arrowLen;

      ctx.strokeStyle = powerColor;
      ctx.fillStyle = powerColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(this.probe.x + Math.cos(angle) * 20, this.probe.y + Math.sin(angle) * 20);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Arrowhead
      const headSize = 10;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(
        tipX - headSize * Math.cos(angle - Math.PI / 6),
        tipY - headSize * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        tipX - headSize * Math.cos(angle + Math.PI / 6),
        tipY - headSize * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
    }

    // Power percentage label
    ctx.fillStyle = powerColor;
    ctx.font = '700 12px Segoe UI, system-ui, sans-serif';
    ctx.textAlign = 'center';
    const pct = Math.round(powerRatio * 100);
    ctx.fillText(isReady ? `${pct}%` : 'PULL', this.probe.x, this.probe.y - 32);

    ctx.restore();
  }

  _renderProbe(ctx) {
    const speed = Math.hypot(this.probe.vx, this.probe.vy);
    const isFlying = this.state === 'FLYING';
    const flameScale = isFlying ? Math.min(1.5, 0.7 + speed / 420) : 0.35;
    const flicker = 0.85 + 0.3 * Math.sin(this.elapsedTime * 38);

    ctx.save();
    ctx.translate(this.probe.x, this.probe.y);
    ctx.rotate(this.probe.angle);

    // Animated twin engine flames
    const flameLen = (12 + 10 * flameScale) * flicker;
    const flameGrad = ctx.createLinearGradient(-10, 0, -10 - flameLen, 0);
    flameGrad.addColorStop(0, '#ffffff');
    flameGrad.addColorStop(0.35, '#4cc9f0');
    flameGrad.addColorStop(1, 'rgba(67, 97, 238, 0)');

    ctx.fillStyle = flameGrad;
    for (const offsetY of [-4.5, 4.5]) {
      ctx.beginPath();
      ctx.moveTo(-8, offsetY - 2.6);
      ctx.lineTo(-10 - flameLen, offsetY);
      ctx.lineTo(-8, offsetY + 2.6);
      ctx.closePath();
      ctx.fill();
    }

    // Rear thruster nozzles
    ctx.fillStyle = '#3a4664';
    ctx.fillRect(-11, -7, 4, 4.5);
    ctx.fillRect(-11, 2.5, 4, 4.5);

    // Swept-wing futuristic hull
    const hullGrad = ctx.createLinearGradient(-10, -12, 16, 12);
    hullGrad.addColorStop(0, '#8d99ae');
    hullGrad.addColorStop(0.5, '#edf2f4');
    hullGrad.addColorStop(1, '#4cc9f0');

    ctx.shadowColor = 'rgba(76, 201, 240, 0.65)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.moveTo(16, 0);          // Nose cone
    ctx.lineTo(3, -5.5);        // Forward fuselage
    ctx.lineTo(-7, -13);        // Left swept wingtip
    ctx.lineTo(-10, -7);        // Left wing root
    ctx.lineTo(-7, 0);          // Rear center
    ctx.lineTo(-10, 7);         // Right wing root
    ctx.lineTo(-7, 13);         // Right swept wingtip
    ctx.lineTo(3, 5.5);         // Forward fuselage
    ctx.closePath();
    ctx.fill();

    // Glowing cockpit canopy
    ctx.shadowBlur = 0;
    const canopyGrad = ctx.createLinearGradient(0, -3, 9, 3);
    canopyGrad.addColorStop(0, '#00b4d8');
    canopyGrad.addColorStop(1, '#caf0f8');
    ctx.fillStyle = canopyGrad;
    ctx.beginPath();
    ctx.ellipse(4, 0, 5.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wingtip navigation lights
    const pulse = 0.55 + 0.45 * Math.sin(this.elapsedTime * 8);
    ctx.fillStyle = `rgba(247, 37, 133, ${pulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(-7, -12, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(76, 201, 240, ${pulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(-7, 12, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _loop(now) {
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    this._update(dt);
    this._render();

    requestAnimationFrame((t) => this._loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new Game();
});
