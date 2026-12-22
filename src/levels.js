/**
 * Level definitions for Planetary Slingshot: Cosmic Journey.
 * Logical coordinate space: 1280 x 720.
 */

export const LEVELS = [
  {
    id: 1,
    name: 'First Orbit',
    description: 'Use the planet’s gravity well to curve your spacecraft into the Orbital Beacon.',
    isTutorial: true,
    completeOnBeacon: true,
    spawn: { x: 150, y: 500 },
    goal: null,
    bodies: [
      {
        x: 640,
        y: 370,
        radius: 60,
        mass: 52,
        color: '#4895ef',
        glow: 'rgba(72, 149, 239, 0.35)',
        ring: false,
      },
    ],
    hazards: [
      { type: 'rock', x: 390, y: 560, radius: 18 },
      { type: 'asteroid', x: 890, y: 510, radius: 22 },
    ],
    stars: [
      { x: 1090, y: 220 },
    ],
  },
  {
    id: 2,
    name: 'Dual Gravity Challenge',
    description: 'Thread both gravity wells with precision to collect both Orbital Beacons.',
    completeOnAllBeacons: true,
    spawn: { x: 130, y: 360 },
    goal: null,
    bodies: [
      {
        x: 470,
        y: 225,
        radius: 52,
        mass: 46,
        color: '#f77f00',
        glow: 'rgba(247, 127, 0, 0.34)',
        ring: false,
      },
      {
        x: 820,
        y: 495,
        radius: 56,
        mass: 50,
        color: '#4cc9f0',
        glow: 'rgba(76, 201, 240, 0.34)',
        ring: true,
      },
    ],
    hazards: [
      { type: 'rock', x: 310, y: 500, radius: 20 },
      { type: 'debris', x: 645, y: 200, radius: 20 },
      { type: 'barrier', x1: 990, y1: 180, x2: 990, y2: 310, thickness: 10 },
    ],
    stars: [
      { x: 470, y: 365 },
      { x: 820, y: 350 },
    ],
  },
  {
    id: 3,
    name: 'Asteroid Belt',
    description: 'Avoid the drifting rock hazards while riding the planetary pull.',
    spawn: { x: 140, y: 560 },
    goal: { x: 1130, y: 170, radius: 34 },
    bodies: [
      {
        x: 610,
        y: 400,
        radius: 66,
        mass: 58,
        color: '#7209b7',
        glow: 'rgba(114, 9, 183, 0.38)',
        ring: true,
      },
    ],
    hazards: [
      { type: 'asteroid', x: 370, y: 310, radius: 24 },
      { type: 'rock', x: 425, y: 225, radius: 16 },
      { type: 'debris', x: 860, y: 465, radius: 22 },
      { type: 'rock', x: 920, y: 365, radius: 17 },
    ],
    stars: [
      { x: 450, y: 440 },
      { x: 610, y: 260 },
      { x: 900, y: 230 },
    ],
  },
  {
    id: 4,
    name: 'Event Horizon',
    description: 'A dense singularity bends space sharply. Don’t get pulled in!',
    spawn: { x: 150, y: 200 },
    goal: { x: 1120, y: 540, radius: 34 },
    bodies: [
      {
        x: 640,
        y: 360,
        radius: 36,
        mass: 85,
        color: '#0b090a',
        glow: 'rgba(255, 77, 109, 0.48)',
        isBlackHole: true,
      },
    ],
    hazards: [
      { type: 'debris', x: 410, y: 525, radius: 22 },
      { type: 'asteroid', x: 870, y: 195, radius: 22 },
    ],
    stars: [
      { x: 490, y: 240 },
      { x: 760, y: 310 },
      { x: 890, y: 490 },
    ],
  },
  {
    id: 5,
    name: 'Nebula Corridor',
    description: 'Chain three gravity wells together to reach the distant Warp Gate.',
    spawn: { x: 120, y: 360 },
    goal: { x: 1150, y: 360, radius: 34 },
    bodies: [
      {
        x: 380,
        y: 500,
        radius: 46,
        mass: 38,
        color: '#06d6a0',
        glow: 'rgba(6, 214, 160, 0.32)',
      },
      {
        x: 650,
        y: 210,
        radius: 52,
        mass: 46,
        color: '#ef476f',
        glow: 'rgba(239, 71, 111, 0.32)',
      },
      {
        x: 920,
        y: 500,
        radius: 48,
        mass: 42,
        color: '#118ab2',
        glow: 'rgba(17, 138, 178, 0.34)',
      },
    ],
    hazards: [
      { type: 'barrier', x1: 650, y1: 420, x2: 650, y2: 590, thickness: 12 },
      { type: 'debris', x: 490, y: 240, radius: 18 },
    ],
    stars: [
      { x: 380, y: 370 },
      { x: 650, y: 330 },
      { x: 920, y: 370 },
    ],
  },
  {
    id: 6,
    name: 'Cosmic Finale',
    description: 'Master the gravity wells and asteroid field to complete your journey.',
    spawn: { x: 130, y: 580 },
    goal: { x: 1140, y: 150, radius: 34 },
    bodies: [
      {
        x: 420,
        y: 270,
        radius: 50,
        mass: 44,
        color: '#f72585',
        glow: 'rgba(247, 37, 133, 0.34)',
        ring: true,
      },
      {
        x: 780,
        y: 440,
        radius: 58,
        mass: 56,
        color: '#4361ee',
        glow: 'rgba(67, 97, 238, 0.36)',
      },
    ],
    hazards: [
      { type: 'rock', x: 300, y: 465, radius: 19 },
      { type: 'barrier', x1: 590, y1: 310, x2: 625, y2: 430, thickness: 12 },
      { type: 'debris', x: 975, y: 255, radius: 22 },
    ],
    stars: [
      { x: 320, y: 330 },
      { x: 610, y: 230 },
      { x: 920, y: 360 },
    ],
  },
];
