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
 * Computes the visual & effective gravitational influence radius for a body.
 * Scales with both physical radius and mass.
 * @param {{ radius: number, mass: number, isBlackHole?: boolean }} body
 * @returns {number}
 */
export function getInfluenceRadius(body) {
  const massFactor = Math.sqrt(Math.max(10, body.mass || 40)) * 18;
  return Math.max(body.radius * 2.1, body.radius + massFactor);
}

/**
 * Advances the probe's position and velocity using sub-stepped Velocity Verlet
 * integration for stable orbital curves and energy conservation.
 * @param {{ x: number, y: number, vx: number, vy: number }} probe
 * @param {Array} bodies
 * @param {number} dt
 * @param {number} subSteps
 */
export function stepProbe(probe, bodies, dt, subSteps = 4) {
  const subDt = dt / subSteps;
  const halfDtSq = 0.5 * subDt * subDt;

  for (let i = 0; i < subSteps; i++) {
    const a1 = computeGravityAcceleration(probe, bodies);
    probe.x += probe.vx * subDt + a1.ax * halfDtSq;
    probe.y += probe.vy * subDt + a1.ay * halfDtSq;

    const a2 = computeGravityAcceleration(probe, bodies);
    probe.vx += 0.5 * (a1.ax + a2.ax) * subDt;
    probe.vy += 0.5 * (a1.ay + a2.ay) * subDt;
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
 * Checks collision between a line-segment barrier (with thickness) and a circle.
 */
export function checkSegmentCircleCollision(x1, y1, x2, y2, thickness, circle, radius) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, ((circle.x - x1) * dx + (circle.y - y1) * dy) / lenSq));
  }
  const closestX = x1 + t * dx;
  const closestY = y1 + t * dy;
  const distSq = (circle.x - closestX) ** 2 + (circle.y - closestY) ** 2;
  const hitRadius = radius + thickness * 0.5;
  return distSq <= hitRadius * hitRadius;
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
 * Predicts the probe's future trajectory for the aiming preview,
 * using the exact same Velocity Verlet sub-stepping as live flight.
 * @param {{ x: number, y: number }} startPos
 * @param {{ vx: number, vy: number }} launchVel
 * @param {Array} bodies
 * @param {Array} hazards
 * @param {{ x: number, y: number, radius: number } | null} goal
 * @param {number} probeRadius
 * @param {number} steps
 * @param {number} dt
 * @returns {{ points: Array<{ x: number, y: number }>, collision: { x: number, y: number, type: string } | null }}
 */
export function predictTrajectory(
  startPos,
  launchVel,
  bodies,
  hazards = [],
  goal = null,
  probeRadius = 9,
  steps = 70,
  dt = 0.028
) {
  const sim = {
    x: startPos.x,
    y: startPos.y,
    vx: launchVel.vx,
    vy: launchVel.vy,
  };

  const points = [];
  let collision = null;

  for (let i = 0; i < steps; i++) {
    stepProbe(sim, bodies, dt, 4);
    points.push({ x: sim.x, y: sim.y });

    // Check Warp Gate lock
    if (goal && checkCircleCollision(sim, probeRadius, goal, goal.radius)) {
      collision = { x: sim.x, y: sim.y, type: 'goal' };
      break;
    }

    // Check Planet / Black Hole collision
    for (const body of bodies) {
      if (checkCircleCollision(sim, probeRadius, body, body.radius)) {
        collision = { x: sim.x, y: sim.y, type: 'body' };
        break;
      }
    }
    if (collision) break;

    // Check Space Obstacle collision
    for (const hazard of hazards) {
      if (hazard.type === 'barrier') {
        if (
          checkSegmentCircleCollision(
            hazard.x1,
            hazard.y1,
            hazard.x2,
            hazard.y2,
            hazard.thickness,
            sim,
            probeRadius
          )
        ) {
          collision = { x: sim.x, y: sim.y, type: 'hazard' };
          break;
        }
      } else if (checkCircleCollision(sim, probeRadius, hazard, hazard.radius)) {
        collision = { x: sim.x, y: sim.y, type: 'hazard' };
        break;
      }
    }
    if (collision) break;
  }

  return { points, collision };
}
