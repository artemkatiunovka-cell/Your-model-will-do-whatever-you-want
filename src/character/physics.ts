import type { BodyMorphs, PhysicsConfig } from './types';

export interface Vec3State {
  x: number;
  y: number;
  z: number;
}

export interface SpringNode {
  pos: Vec3State;
  vel: Vec3State;
}

export interface SoftBodyState {
  bustL: SpringNode;
  bustR: SpringNode;
  gluteL: SpringNode;
  gluteR: SpringNode;
  hair: SpringNode;
  breathPhase: number;
  swayPhase: number;
  bodyBounceY: number;
  bodyBounceVel: number;
  bodyTwist: number;
  bodyTwistVel: number;
  bodyTiltZ: number;
  lastActionTime: number;
}

export interface ExternalMotion {
  /** Angular velocity from camera/character rotation (rad/s) */
  turnVelocity: number;
  /** Vertical acceleration from jump/pose shift */
  verticalAccel: number;
  /** Lateral velocity from sway/dance */
  lateralAccel: number;
  /** Forward-back acceleration */
  forwardAccel: number;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

export function clampMorphs(morphs: BodyMorphs): BodyMorphs {
  return {
    height: clamp(morphs.height, 0.88, 1.16),
    shoulders: clamp(morphs.shoulders, 0.82, 1.24),
    waist: clamp(morphs.waist, 0.72, 1.24),
    bustSize: clamp(morphs.bustSize, 0.35, 2.0),
    bustLift: clamp(morphs.bustLift, 0, 1),
    hips: clamp(morphs.hips, 0.82, 1.32),
    gluteSize: clamp(morphs.gluteSize, 0.35, 2.0),
    gluteLift: clamp(morphs.gluteLift, 0, 1),
    thighs: clamp(morphs.thighs, 0.78, 1.32),
    muscle: clamp(morphs.muscle, 0, 1),
  };
}

function makeNode(): SpringNode {
  return {
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
  };
}

export function createSoftBodyState(): SoftBodyState {
  return {
    bustL: makeNode(),
    bustR: makeNode(),
    gluteL: makeNode(),
    gluteR: makeNode(),
    hair: makeNode(),
    breathPhase: 0,
    swayPhase: 0,
    bodyBounceY: 0,
    bodyBounceVel: 0,
    bodyTwist: 0,
    bodyTwistVel: 0,
    bodyTiltZ: 0,
    lastActionTime: 0,
  };
}

export function applyImpulseToNode(
  node: SpringNode,
  ix: number,
  iy: number,
  iz: number,
): void {
  node.vel.x = clamp(node.vel.x + ix, -2.5, 2.5);
  node.vel.y = clamp(node.vel.y + iy, -2.5, 2.5);
  node.vel.z = clamp(node.vel.z + iz, -2.5, 2.5);
}

/**
 * Triggers a playful, physically grounded impulse across bust, glutes, hair, and torso.
 */
export function triggerPhysicsImpulse(
  state: SoftBodyState,
  kind: 'tap' | 'jump' | 'spin' | 'bust' | 'glute' | 'transform',
  intensity = 1.0,
): void {
  const s = clamp(intensity, 0.1, 2.5);
  switch (kind) {
    case 'bust':
      applyImpulseToNode(state.bustL, 0.18 * s, 0.55 * s, 0.42 * s);
      applyImpulseToNode(state.bustR, -0.18 * s, 0.52 * s, 0.38 * s);
      applyImpulseToNode(state.hair, 0.1 * s, 0.12 * s, -0.18 * s);
      break;
    case 'glute':
      applyImpulseToNode(state.gluteL, -0.22 * s, 0.52 * s, -0.45 * s);
      applyImpulseToNode(state.gluteR, 0.22 * s, 0.55 * s, -0.48 * s);
      applyImpulseToNode(state.bustL, 0.08 * s, 0.24 * s, 0.18 * s);
      applyImpulseToNode(state.bustR, -0.08 * s, 0.24 * s, 0.18 * s);
      break;
    case 'jump':
      state.bodyBounceVel = 1.28 * s;
      applyImpulseToNode(state.bustL, 0.08 * s, -0.68 * s, 0.3 * s);
      applyImpulseToNode(state.bustR, -0.08 * s, -0.68 * s, 0.3 * s);
      applyImpulseToNode(state.gluteL, -0.09 * s, -0.62 * s, -0.28 * s);
      applyImpulseToNode(state.gluteR, 0.09 * s, -0.62 * s, -0.28 * s);
      applyImpulseToNode(state.hair, 0.04 * s, -0.55 * s, -0.22 * s);
      break;
    case 'spin':
      state.bodyTwistVel += 4.8 * s;
      applyImpulseToNode(state.bustL, 0.42 * s, 0.14 * s, 0.28 * s);
      applyImpulseToNode(state.bustR, 0.36 * s, 0.12 * s, -0.22 * s);
      applyImpulseToNode(state.gluteL, -0.38 * s, 0.12 * s, -0.26 * s);
      applyImpulseToNode(state.gluteR, -0.34 * s, 0.14 * s, 0.2 * s);
      applyImpulseToNode(state.hair, -0.75 * s, 0.1 * s, -0.35 * s);
      break;
    case 'transform':
      state.bodyBounceVel = 0.55 * s;
      applyImpulseToNode(state.bustL, 0.14 * s, 0.48 * s, 0.36 * s);
      applyImpulseToNode(state.bustR, -0.14 * s, 0.46 * s, 0.34 * s);
      applyImpulseToNode(state.gluteL, -0.14 * s, 0.44 * s, -0.34 * s);
      applyImpulseToNode(state.gluteR, 0.14 * s, 0.44 * s, -0.34 * s);
      applyImpulseToNode(state.hair, 0.2 * s, 0.35 * s, -0.45 * s);
      break;
    case 'tap':
    default:
      applyImpulseToNode(state.bustL, 0.24 * s, 0.48 * s, 0.36 * s);
      applyImpulseToNode(state.bustR, -0.2 * s, 0.44 * s, 0.32 * s);
      applyImpulseToNode(state.gluteL, -0.18 * s, 0.38 * s, -0.32 * s);
      applyImpulseToNode(state.gluteR, 0.2 * s, 0.4 * s, -0.34 * s);
      applyImpulseToNode(state.hair, 0.28 * s, 0.2 * s, -0.32 * s);
      break;
  }
}

function stepAxis(
  pos: number,
  vel: number,
  stiffness: number,
  damping: number,
  force: number,
  dt: number,
  maxOffset: number,
): [number, number] {
  // Semi-implicit Euler integration with sub-stepping guarantees stability
  const acc = -stiffness * pos - damping * vel + force;
  let nextVel = vel + acc * dt;
  let nextPos = pos + nextVel * dt;

  if (nextPos > maxOffset) {
    nextPos = maxOffset;
    if (nextVel > 0) nextVel *= -0.25;
  } else if (nextPos < -maxOffset) {
    nextPos = -maxOffset;
    if (nextVel < 0) nextVel *= -0.25;
  }

  return [
    Number.isFinite(nextPos) ? nextPos : 0,
    Number.isFinite(nextVel) ? nextVel : 0,
  ];
}

function stepNode(
  node: SpringNode,
  stiffness: number,
  damping: number,
  fx: number,
  fy: number,
  fz: number,
  dt: number,
  maxOffset: number,
): void {
  const [nx, vx] = stepAxis(node.pos.x, node.vel.x, stiffness, damping, fx, dt, maxOffset);
  const [ny, vy] = stepAxis(node.pos.y, node.vel.y, stiffness, damping, fy, dt, maxOffset);
  const [nz, vz] = stepAxis(node.pos.z, node.vel.z, stiffness, damping, fz, dt, maxOffset);
  node.pos.x = nx;
  node.vel.x = vx;
  node.pos.y = ny;
  node.vel.y = vy;
  node.pos.z = nz;
  node.vel.z = vz;
}

/**
 * Advances the entire soft-body & idle physics simulation using sub-stepped
 * 2nd-order damped harmonic oscillators. Larger bust/glute sizes naturally carry
 * slightly greater mass (lower effective stiffness, richer inertial sway).
 */
export function stepSoftBodyPhysics(
  state: SoftBodyState,
  config: PhysicsConfig,
  morphs: BodyMorphs,
  dtRaw: number,
  motion: ExternalMotion = {
    turnVelocity: 0,
    verticalAccel: 0,
    lateralAccel: 0,
    forwardAccel: 0,
  },
  isDancing = false,
): void {
  const dtTotal = clamp(dtRaw, 0, 0.05);
  if (dtTotal <= 0) return;

  const subSteps = 3;
  const dt = dtTotal / subSteps;

  const bustMassFactor = 0.65 + clamp(morphs.bustSize, 0.35, 2.0) * 0.42;
  const gluteMassFactor = 0.68 + clamp(morphs.gluteSize, 0.35, 2.0) * 0.4;

  // Lift increases firmness slightly
  const bustFirm = 0.85 + clamp(morphs.bustLift, 0, 1) * 0.32;
  const gluteFirm = 0.88 + clamp(morphs.gluteLift, 0, 1) * 0.3;

  const kBase = 68 * clamp(config.stiffness, 0.2, 2.0);
  const cBase = 5.4 * clamp(config.damping, 0.1, 1.6);

  const bustK = (kBase * bustFirm) / bustMassFactor;
  const bustC = cBase / Math.sqrt(bustMassFactor);
  const gluteK = (kBase * 1.12 * gluteFirm) / gluteMassFactor;
  const gluteC = (cBase * 1.08) / Math.sqrt(gluteMassFactor);
  const hairK = 36 * Math.max(0.5, config.stiffness * 0.85);
  const hairC = 3.8 * Math.max(0.4, config.damping * 0.8);

  const amp = config.enabled ? clamp(config.amplitude, 0, 2.2) : 0;
  const maxBustOffset = Math.min(0.032, 0.022 * (0.72 + morphs.bustSize * 0.34) * Math.max(0.25, amp));
  const maxGluteOffset = Math.min(0.028, 0.020 * (0.72 + morphs.gluteSize * 0.30) * Math.max(0.25, amp));
  const maxHairOffset = 0.16;

  for (let i = 0; i < subSteps; i++) {
    state.breathPhase += dt * (isDancing ? 3.2 : 1.75);
    state.swayPhase += dt * (isDancing ? 4.4 : 0.92);

    // Body bounce & twist springs
    const [by, bvy] = stepAxis(
      state.bodyBounceY,
      state.bodyBounceVel,
      36,
      5.2,
      isDancing ? Math.sin(state.swayPhase * 2) * 0.55 : 0,
      dt,
      0.24,
    );
    const bodyAccelY = (bvy - state.bodyBounceVel) / dt;
    state.bodyBounceY = by;
    state.bodyBounceVel = bvy;

    const [tw, twv] = stepAxis(
      state.bodyTwist,
      state.bodyTwistVel,
      14,
      3.4,
      isDancing ? Math.sin(state.swayPhase) * 2.2 : 0,
      dt,
      Math.PI * 4,
    );
    const twistAccel = (twv - state.bodyTwistVel) / dt;
    state.bodyTwist = tw;
    state.bodyTwistVel = twv;
    state.bodyTiltZ = isDancing
      ? Math.sin(state.swayPhase) * 0.055
      : Math.sin(state.swayPhase) * 0.012;

    if (!config.enabled) {
      stepNode(state.bustL, 180, 24, 0, 0, 0, dt, 0.001);
      stepNode(state.bustR, 180, 24, 0, 0, 0, dt, 0.001);
      stepNode(state.gluteL, 180, 24, 0, 0, 0, dt, 0.001);
      stepNode(state.gluteR, 180, 24, 0, 0, 0, dt, 0.001);
      stepNode(state.hair, 60, 8, -motion.turnVelocity * 0.12, 0, 0, dt, maxHairOffset);
      continue;
    }

    const breathForce = Math.sin(state.breathPhase) * config.breathing * 0.24;
    const danceLat = isDancing ? Math.cos(state.swayPhase) * 0.85 : 0;
    const danceVert = isDancing ? Math.abs(Math.sin(state.swayPhase)) * 0.45 : 0;

    // Inertial coupling from torso rotation, vertical bounce, and external camera spin
    const inertiaX = (-motion.lateralAccel - danceLat + motion.turnVelocity * 0.32 + twistAccel * 0.12) * amp;
    const inertiaY = (-bodyAccelY * 0.38 - motion.verticalAccel * 0.72 + breathForce + danceVert) * amp;
    const inertiaZ = (-motion.forwardAccel * 0.65) * amp;

    // Bust L/R receive slight anti-phase horizontal sway on turns for natural decoupling
    stepNode(
      state.bustL,
      bustK,
      bustC,
      inertiaX + twistAccel * 0.06 * amp,
      inertiaY + Math.sin(state.swayPhase + 0.3) * 0.05 * amp,
      inertiaZ + breathForce * 0.65,
      dt,
      maxBustOffset,
    );
    stepNode(
      state.bustR,
      bustK * 0.99,
      bustC,
      inertiaX - twistAccel * 0.06 * amp,
      inertiaY + Math.sin(state.swayPhase - 0.3) * 0.05 * amp,
      inertiaZ + breathForce * 0.65,
      dt,
      maxBustOffset,
    );

    // Glutes L/R trail pelvis bounce and lateral hip sway
    const gluteInertiaX = (inertiaX * 0.85 - twistAccel * 0.08 * amp);
    stepNode(
      state.gluteL,
      gluteK,
      gluteC,
      gluteInertiaX,
      inertiaY * 0.82 - breathForce * 0.45,
      -inertiaZ * 0.72,
      dt,
      maxGluteOffset,
    );
    stepNode(
      state.gluteR,
      gluteK * 0.99,
      gluteC,
      gluteInertiaX,
      inertiaY * 0.82 - breathForce * 0.45,
      -inertiaZ * 0.72,
      dt,
      maxGluteOffset,
    );

    // Hair trails head rotation and vertical acceleration
    stepNode(
      state.hair,
      hairK,
      hairC,
      (-motion.turnVelocity * 0.42 - twistAccel * 0.12 - danceLat * 0.35),
      -bodyAccelY * 0.25,
      -Math.abs(motion.turnVelocity) * 0.18 - 0.08 * Math.sin(state.breathPhase * 0.5),
      dt,
      maxHairOffset,
    );
  }
}

/**
 * Returns total instantaneous kinetic energy (useful for UI testing / idle sleep checks).
 */
export function getSoftBodyEnergy(state: SoftBodyState): number {
  const nodes = [state.bustL, state.bustR, state.gluteL, state.gluteR, state.hair];
  let sum = Math.abs(state.bodyBounceVel) + Math.abs(state.bodyTwistVel);
  for (const n of nodes) {
    sum +=
      Math.abs(n.vel.x) +
      Math.abs(n.vel.y) +
      Math.abs(n.vel.z) +
      Math.abs(n.pos.x) +
      Math.abs(n.pos.y) +
      Math.abs(n.pos.z);
  }
  return sum;
}
