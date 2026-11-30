import {
  DIAMOND_METERS,
  MPH_TO_MPS,
  MPS_TO_MPH,
  STRIKE_ZONE,
  type Vec3,
  vec3Add,
  vec3Cross,
  vec3Length,
  vec3Normalize,
  vec3Scale,
} from './coordinates';
import type { PitchType } from './roster-pool';
import type { SeededRng } from './rng';

export const SIM_DT = 1 / 120;
const GRAVITY_Y = -9.80665;
const AIR_DENSITY = 1.2; // kg/m^3
const BALL_AREA = Math.PI * DIAMOND_METERS.ballRadius * DIAMOND_METERS.ballRadius; // 0.004254 m^2
const DRAG_CD = 0.33;

export interface PitchDeliveryInput {
  pitchType: PitchType;
  throws: 'R' | 'L';
  targetPlateXY: readonly [number, number];
  velocityRating: number; // 0..100
  breakRating: number; // 0..100
  controlRating: number; // 0..100
  stamina: number; // 0.1..1.0
  effort: number; // 0..1
  rng: SeededRng;
}

export interface PitchState {
  pitchType: PitchType;
  pos: Vec3;
  prevPos: Vec3;
  vel: Vec3;
  spinAxis: Vec3;
  spinRpm: number;
  releaseMph: number;
  elapsedSec: number;
  crossedPlate: boolean;
  plateX: number;
  plateY: number;
  isStrikeZone: boolean;
}

export interface PitchTrajectorySummary {
  releaseMph: number;
  plateX: number;
  plateY: number;
  flightTimeSec: number;
  isStrikeZone: boolean;
  magnusDeltaY: number;
  samples: Vec3[];
}

interface PitchArchetype {
  baseMph: number;
  velScale: number;
  baseRpm: number;
  spinRhp: Vec3; // Right-handed spin axis (left-handed mirrors Y & Z components across X)
}

const ARCHETYPES: Record<PitchType, PitchArchetype> = {
  // RHP throwing +Z: -X spin = upward ride (+Y); -Y spin = arm-side run (-X); +Y spin = glove-side break (+X)
  four_seam: { baseMph: 84, velScale: 0.14, baseRpm: 2220, spinRhp: [-0.96, -0.26, 0.08] },
  two_seam: { baseMph: 82.5, velScale: 0.13, baseRpm: 2080, spinRhp: [-0.68, -0.72, 0.12] },
  curveball: { baseMph: 71, velScale: 0.09, baseRpm: 2480, spinRhp: [0.94, 0.31, -0.12] },
  slider: { baseMph: 78.5, velScale: 0.11, baseRpm: 2380, spinRhp: [-0.22, 0.78, 0.58] },
  changeup: { baseMph: 75.5, velScale: 0.1, baseRpm: 1680, spinRhp: [-0.62, -0.77, 0.14] },
};

export function computeBallAerodynamicAccel(vel: Vec3, spinAxis: Vec3, spinRpm: number): Vec3 {
  const speed = vec3Length(vel);
  if (speed < 0.05) return [0, GRAVITY_Y, 0];

  const dyn = 0.5 * AIR_DENSITY * BALL_AREA * speed * speed;
  const vHat = vec3Normalize(vel);
  const dragAccel = vec3Scale(vHat, (-dyn * DRAG_CD) / DIAMOND_METERS.ballMassKg);

  const omegaRad = (spinRpm * 2 * Math.PI) / 60;
  const spinFactor = (DIAMOND_METERS.ballRadius * omegaRad) / speed;
  const liftCl = spinFactor > 1e-4 ? 1 / (2.32 + 0.4 / spinFactor) : 0;
  const magnusDir = vec3Cross(spinAxis, vHat);
  const magnusAccel = vec3Scale(magnusDir, (dyn * liftCl) / DIAMOND_METERS.ballMassKg);

  return [
    dragAccel[0] + magnusAccel[0],
    GRAVITY_Y + dragAccel[1] + magnusAccel[1],
    dragAccel[2] + magnusAccel[2],
  ];
}

export function createPitchDelivery(input: PitchDeliveryInput): PitchState {
  const arch = ARCHETYPES[input.pitchType];
  const staminaFactor = 0.72 + 0.28 * Math.max(0.1, Math.min(1, input.stamina));
  const effortBoost = (input.effort - 0.5) * 3.2;
  const releaseMph =
    (arch.baseMph + input.velocityRating * arch.velScale + effortBoost) *
    (0.88 + 0.12 * staminaFactor);
  const speedMps = releaseMph * MPH_TO_MPS;

  const handSign = input.throws === 'R' ? -1 : 1; // RHP releases on 3B side (-X)
  const releasePos: Vec3 = [handSign * 0.52, DIAMOND_METERS.moundHeightY + 1.62, DIAMOND_METERS.pitchReleaseZ];

  const spinRpm =
    arch.baseRpm * (0.75 + (input.breakRating / 100) * 0.35) * staminaFactor;
  const rawAxis: Vec3 =
    input.throws === 'R'
      ? arch.spinRhp
      : [arch.spinRhp[0], -arch.spinRhp[1], -arch.spinRhp[2]];
  const spinAxis = vec3Normalize(rawAxis);

  // Control + stamina scatter around intended plate target
  const controlNorm = Math.max(0, Math.min(1, input.controlRating / 100));
  const fatiguePenalty = 1 + (1 - input.stamina) * 1.85;
  const sigmaMeters = (0.035 + (1 - controlNorm) * 0.145) * fatiguePenalty;
  const aimedX = input.targetPlateXY[0] + input.rng.gaussian() * sigmaMeters;
  const aimedY = input.targetPlateXY[1] + input.rng.gaussian() * sigmaMeters;

  // Estimate lead compensation for gravity + nominal Magnus so pitcher aims the break into target
  const distZ = STRIKE_ZONE.frontPlateZ - releasePos[2];
  const approxTime = distZ / (speedMps * 0.92);
  const approxAccel = computeBallAerodynamicAccel([0, 0, speedMps * 0.92], spinAxis, spinRpm);
  const compX = aimedX - 0.5 * approxAccel[0] * approxTime * approxTime;
  const compY = aimedY - 0.5 * approxAccel[1] * approxTime * approxTime;

  const launchDir = vec3Normalize([
    compX - releasePos[0],
    compY - releasePos[1],
    distZ,
  ]);
  const vel = vec3Scale(launchDir, speedMps);

  return {
    pitchType: input.pitchType,
    pos: releasePos,
    prevPos: releasePos,
    vel,
    spinAxis,
    spinRpm,
    releaseMph: speedMps * MPS_TO_MPH,
    elapsedSec: 0,
    crossedPlate: false,
    plateX: aimedX,
    plateY: aimedY,
    isStrikeZone: false,
  };
}

export function stepPitchBallistics(state: PitchState, dt = SIM_DT): PitchState {
  const a1 = computeBallAerodynamicAccel(state.vel, state.spinAxis, state.spinRpm);
  const midVel = vec3Add(state.vel, vec3Scale(a1, dt * 0.5));
  const a2 = computeBallAerodynamicAccel(midVel, state.spinAxis, state.spinRpm);
  const nextVel = vec3Add(state.vel, vec3Scale(a2, dt));
  const nextPos = vec3Add(state.pos, vec3Scale(vec3Add(state.vel, nextVel), dt * 0.5));

  let crossedPlate = state.crossedPlate;
  let plateX = state.plateX;
  let plateY = state.plateY;
  let isStrikeZone = state.isStrikeZone;

  if (!crossedPlate && state.pos[2] <= STRIKE_ZONE.frontPlateZ && nextPos[2] >= STRIKE_ZONE.frontPlateZ) {
    const denom = nextPos[2] - state.pos[2];
    const alpha = denom > 1e-8 ? (STRIKE_ZONE.frontPlateZ - state.pos[2]) / denom : 0;
    plateX = state.pos[0] + (nextPos[0] - state.pos[0]) * alpha;
    plateY = state.pos[1] + (nextPos[1] - state.pos[1]) * alpha;
    crossedPlate = true;
    const r = DIAMOND_METERS.ballRadius;
    isStrikeZone =
      Math.abs(plateX) <= STRIKE_ZONE.halfWidthX + r &&
      plateY >= STRIKE_ZONE.bottomY - r &&
      plateY <= STRIKE_ZONE.topY + r;
  }

  return {
    ...state,
    prevPos: state.pos,
    pos: nextPos,
    vel: nextVel,
    elapsedSec: state.elapsedSec + dt,
    crossedPlate,
    plateX,
    plateY,
    isStrikeZone,
  };
}

export function simulateFullPitchTrajectory(initial: PitchState): PitchTrajectorySummary {
  let cur = initial;
  let spinless: PitchState = { ...initial, spinRpm: 0 };
  const samples: Vec3[] = [initial.pos];

  while (!cur.crossedPlate && cur.elapsedSec < 1.5 && cur.pos[2] < 1.2) {
    cur = stepPitchBallistics(cur, SIM_DT);
    spinless = stepPitchBallistics(spinless, SIM_DT);
    samples.push(cur.pos);
  }

  return {
    releaseMph: initial.releaseMph,
    plateX: cur.plateX,
    plateY: cur.plateY,
    flightTimeSec: cur.elapsedSec,
    isStrikeZone: cur.isStrikeZone,
    magnusDeltaY: cur.pos[1] - spinless.pos[1],
    samples,
  };
}
