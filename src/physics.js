/**
 * Physics engine for Planetary Slingshot: Cosmic Journey.
 * Operates in logical 1280x720 landscape coordinates.
 */

export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;
export const GRAVITY_G = 1400;
export const MAX_PULL_DISTANCE = 150;
export const LAUNCH_POWER_SCALE = 4.6;

/**
 * Computes net gravitational acceleration on a point from all massive bodies.
 * @param {{ x: number, y: number }} pos
 * @param {Array} bodies
 * @returns {{ ax: number, ay: number }}
 */
export function computeGravityAcceleration(pos, bodies) {
  let ax = 0;
  let ay = 0;

  for (const body of bodies) {
    const dx = body.x - pos.x;
    const dy = body.y - pos.y;
    const distSq = dx * dx + dy * dy;
    const softening = body.radius * body.radius * 0.25;
    const effectiveDistSq = Math.max(distSq, softening);
    const dist = Math.sqrt(effectiveDistSq);

    const forceMag = (GRAVITY_G * body.mass) / effectiveDistSq;
    ax += (dx / dist) * forceMag;
    ay += (dy / dist) * forceMag;
  }

  return { ax, ay };
}

/**
 * Advances the probe's position and velocity using sub-stepped integration.
 * @param {{ x: number, y: number, vx: number, vy: number }} probe
 * @param {Array} bodies
 * @param {number} dt
 * @param {number} subSteps
 */
export function stepProbe(probe, bodies, dt, subSteps = 4) {
  const subDt = dt / subSteps;

  for (let i = 0; i < subSteps; i++) {
    const { ax, ay } = computeGravityAcceleration(probe, bodies);
    probe.vx += ax * subDt;
    probe.vy += ay * subDt;
    probe.x += probe.vx * subDt;
    probe.y += probe.vy * subDt;
  }
}

/**
 * Checks circular collision between two entities.
 */
export function checkCircleCollision(a, aRadius, b, bRadius) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const minDist = aRadius + bRadius;
  return dx * dx + dy * dy <= minDist * minDist;
}

/**
 * Computes the launch velocity vector from a slingshot drag-back gesture.
 * @param {{ x: number, y: number }} anchor
 * @param {{ x: number, y: number }} dragPos
 * @returns {{ vx: number, vy: number, powerRatio: number }}
 */
export function computeSlingshotVelocity(anchor, dragPos) {
  const dx = anchor.x - dragPos.x;
  const dy = anchor.y - dragPos.y;
  const dist = Math.hypot(dx, dy);

  if (dist < 4) {
    return { vx: 0, vy: 0, powerRatio: 0 };
  }

  const clampedDist = Math.min(dist, MAX_PULL_DISTANCE);
  const powerRatio = clampedDist / MAX_PULL_DISTANCE;
  const scale = (clampedDist / dist) * LAUNCH_POWER_SCALE;

  return {
    vx: dx * scale,
    vy: dy * scale,
    powerRatio,
  };
}

/**
 * Predicts the probe's future trajectory for the aiming preview.
 * @param {{ x: number, y: number }} startPos
 * @param {{ vx: number, vy: number }} launchVel
 * @param {Array} bodies
 * @param {number} probeRadius
 * @param {number} steps
 * @param {number} dt
 * @returns {Array<{ x: number, y: number }>}
 */
export function predictTrajectory(startPos, launchVel, bodies, probeRadius = 8, steps = 55, dt = 0.032) {
  const sim = {
    x: startPos.x,
    y: startPos.y,
    vx: launchVel.vx,
    vy: launchVel.vy,
  };

  const points = [];
  for (let i = 0; i < steps; i++) {
    stepProbe(sim, bodies, dt, 2);
    points.push({ x: sim.x, y: sim.y });

    // Stop prediction if it collides with a planet
    let hit = false;
    for (const body of bodies) {
      if (checkCircleCollision(sim, probeRadius, body, body.radius)) {
        hit = true;
        break;
      }
    }
    if (hit) break;
  }

  return points;
}
