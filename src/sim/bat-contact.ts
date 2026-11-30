import { DIAMOND_METERS, MPH_TO_MPS, MPS_TO_MPH, type Vec3, vec3Length, vec3Normalize } from './coordinates';

const WOOD_BAT_COLLISION_Q = 0.2; // Alan Nathan ash/maple collision efficiency
const BARREL_RADIUS_M = 0.033; // 6.6 cm (2.6 in) wood barrel diameter
const MAX_EXIT_MPH = 116.0;

export interface BatContactInput {
  ballPrevPos: Vec3;
  ballPos: Vec3;
  ballVel: Vec3;
  swingPlaneZ: number;
  batSweetSpotXY: readonly [number, number];
  timingOffsetMs: number; // Negative = early (pull), Positive = late (oppo)
  batterHands: 'R' | 'L';
  swingType: 'contact' | 'power';
  contactRating: number; // 0..100
  powerRating: number; // 0..100
}

export interface BatContactResult {
  outcome: 'no_crossing' | 'swinging_miss' | 'foul_tip' | 'fair_or_foul_in_play';
  contactPoint: Vec3;
  exitVel: Vec3;
  exitVelocityMph: number;
  launchAngleDeg: number;
  sprayAngleDeg: number;
  battedSpinAxis: Vec3;
  battedSpinRpm: number;
}

export function resolveBatBallContact(input: BatContactInput): BatContactResult {
  const z0 = input.ballPrevPos[2];
  const z1 = input.ballPos[2];
  if (z0 > input.swingPlaneZ || z1 < input.swingPlaneZ) {
    return emptyResult('no_crossing', input.ballPos);
  }

  // Swept interpolation along the 120Hz ball segment to exact swing plane Z
  const denom = z1 - z0;
  const alpha = denom > 1e-8 ? (input.swingPlaneZ - z0) / denom : 0;
  const ballAtPlaneX = input.ballPrevPos[0] + (input.ballPos[0] - input.ballPrevPos[0]) * alpha;
  const ballAtPlaneY = input.ballPrevPos[1] + (input.ballPos[1] - input.ballPrevPos[1]) * alpha;
  const contactPoint: Vec3 = [ballAtPlaneX, ballAtPlaneY, input.swingPlaneZ];

  // Timing window check (ms): contact swing forgives wider timing than power swing
  const timingWindowMs =
    (input.swingType === 'contact' ? 46 : 34) + (input.contactRating / 100) * 14;
  if (Math.abs(input.timingOffsetMs) > timingWindowMs) {
    return emptyResult('swinging_miss', contactPoint);
  }

  // Combined collision radius (ball + wood barrel + contact-rating barrel control bonus)
  const combinedRadius =
    DIAMOND_METERS.ballRadius + BARREL_RADIUS_M + (input.contactRating / 100) * 0.022;
  const dx = ballAtPlaneX - input.batSweetSpotXY[0];
  const dy = ballAtPlaneY - input.batSweetSpotXY[1]; // >0 means ball is higher than barrel (undercut -> lift)
  const radialMiss = Math.hypot(dx, dy);

  if (radialMiss > combinedRadius) {
    return emptyResult('swinging_miss', contactPoint);
  }

  const normalizedOffset = radialMiss / combinedRadius; // 0 = dead sweet spot, 1 = grazing edge
  if (normalizedOffset > 0.88) {
    return {
      ...emptyResult('foul_tip', contactPoint),
      exitVel: [dx * 12, -6, 22],
      exitVelocityMph: 52,
    };
  }

  // Alan Nathan wood-bat master formula: v_exit = (1 + q)*v_bat + q*v_pitch
  const baseBatMph =
    (input.swingType === 'power' ? 68.5 : 63.0) + (input.powerRating / 100) * 11.5;
  const timingPenalty = 1 - Math.pow(input.timingOffsetMs / timingWindowMs, 2) * 0.22;
  const sweetSpotEfficiency = Math.cos(normalizedOffset * 1.15); // Drops sharply toward end/handle
  const effectiveQ = WOOD_BAT_COLLISION_Q * (0.45 + 0.55 * sweetSpotEfficiency);

  const vBatMps = baseBatMps(baseBatMph, timingPenalty, sweetSpotEfficiency);
  const vPitchMps = vec3Length(input.ballVel);
  const rawExitMps = (1 + effectiveQ) * vBatMps + effectiveQ * vPitchMps;
  const exitVelocityMph = Math.min(MAX_EXIT_MPH, rawExitMps * MPS_TO_MPH);
  const exitSpeedMps = exitVelocityMph * MPH_TO_MPS;

  // Vertical offset dy = ballY - barrelY:
  // dy > 0 (barrel slightly below ball center) -> positive launch angle & backspin
  // dy < 0 (barrel above ball center) -> ground ball & topspin
  const normalizedDy = Math.max(-1, Math.min(1, dy / combinedRadius));
  const basePlaneDeg = input.swingType === 'power' ? 11 : 7;
  const launchAngleDeg = basePlaneDeg + normalizedDy * 48;

  // Spray angle: RHB early (timingOffsetMs < 0) pulls to LF (-X, negative sprayAngleDeg)
  const pullSign = input.batterHands === 'R' ? 1 : -1;
  const sprayAngleDeg = (input.timingOffsetMs / timingWindowMs) * 46 * pullSign + dx * 110;

  const launchRad = (launchAngleDeg * Math.PI) / 180;
  const sprayRad = (sprayAngleDeg * Math.PI) / 180;
  const horizSpeed = exitSpeedMps * Math.cos(launchRad);
  const exitVel: Vec3 = [
    horizSpeed * Math.sin(sprayRad),
    exitSpeedMps * Math.sin(launchRad),
    -horizSpeed * Math.cos(sprayRad), // Fair territory extends toward -Z!
  ];

  // Batted ball traveling toward -Z: +X spin produces upward backspin carry!
  const backspinSign = normalizedDy >= -0.08 ? 1 : -1;
  const sideSlice = Math.sin(sprayRad) * 0.35;
  const battedSpinAxis = vec3Normalize([backspinSign, sideSlice, 0]);
  const battedSpinRpm = 1400 + Math.abs(normalizedDy) * 1800;

  return {
    outcome: 'fair_or_foul_in_play',
    contactPoint,
    exitVel,
    exitVelocityMph,
    launchAngleDeg,
    sprayAngleDeg,
    battedSpinAxis,
    battedSpinRpm,
  };
}

function baseBatMps(baseBatMph: number, timingPenalty: number, sweetSpot: number): number {
  return baseBatMph * MPH_TO_MPS * timingPenalty * (0.72 + 0.28 * sweetSpot);
}

function emptyResult(
  outcome: BatContactResult['outcome'],
  contactPoint: Vec3,
): BatContactResult {
  return {
    outcome,
    contactPoint,
    exitVel: [0, 0, 0],
    exitVelocityMph: 0,
    launchAngleDeg: 0,
    sprayAngleDeg: 0,
    battedSpinAxis: [1, 0, 0],
    battedSpinRpm: 0,
  };
}
