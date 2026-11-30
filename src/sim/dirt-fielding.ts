import { BASE_POSITIONS, DIAMOND_METERS, type Vec3, vec3Distance } from './coordinates';
import type { FieldPosition } from './roster-pool';
import type { SeededRng } from './rng';

export type SurfaceZone =
  | 'infield_red_clay'
  | 'outfield_bermuda'
  | 'warning_track'
  | 'timber_wall'
  | 'corrugated_tin_wall'
  | 'chain_link';

export type FieldingGloveOutcome = 'clean_scoop' | 'chest_knockdown' | 'booted_error';

export const DEFAULT_FIELDER_SPOTS: Record<FieldPosition, Vec3> = {
  P: [0, DIAMOND_METERS.moundHeightY, DIAMOND_METERS.moundRubberZ],
  C: [0, 0, 1.45],
  '1B': [20.5, 0, -22.5],
  '2B': [11.5, 0, -40.5],
  SS: [-11.5, 0, -40.5],
  '3B': [-19.8, 0, -21.8],
  LF: [-42.0, 0, -76.0],
  CF: [0.0, 0, -92.0],
  RF: [42.0, 0, -74.0],
};

export function classifyGroundSurface(pos: Vec3, warningTrackStartRadius = 92): SurfaceZone {
  const distHome = Math.hypot(pos[0], pos[2]);
  if (distHome >= warningTrackStartRadius) return 'warning_track';
  const distMound = Math.hypot(pos[0], pos[2] - DIAMOND_METERS.moundRubberZ);
  // Skinned red-clay infield arc (~28.9m / 95ft from mound rubber) + base cutouts/paths
  if (distMound <= 28.95 && distHome >= 3.5) {
    const insideGrassCutout =
      distHome > 11.0 &&
      distMound > 2.8 &&
      Math.abs(pos[0]) < Math.abs(pos[2]) * 0.72 &&
      distHome < 25.0;
    return insideGrassCutout ? 'outfield_bermuda' : 'infield_red_clay';
  }
  if (distHome < 4.0) return 'infield_red_clay';
  return 'outfield_bermuda';
}

export function computeSurfaceBounce(
  vel: Vec3,
  zone: SurfaceZone,
  clayRoughness: number,
  rng: SeededRng,
): { vel: Vec3; isBadHop: boolean } {
  if (zone === 'infield_red_clay') {
    const hopRoll = rng.next();
    const isBadHop = hopRoll < 0.24 * clayRoughness + 0.05;
    const maxAngleRad = ((isBadHop ? 12 : 4.5) * clayRoughness * Math.PI) / 180;
    const yaw = (rng.next() * 2 - 1) * maxAngleRad;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const vx = vel[0] * 0.78;
    const vz = vel[2] * 0.78;
    const rotX = vx * cos - vz * sin;
    const rotZ = vx * sin + vz * cos;
    const vertBoost = isBadHop ? 0.56 + rng.next() * 0.16 : 0.42;
    // A clay pebble kicks even a flat skimmer upward, so bad hops get a minimum pop
    const vy = isBadHop ? Math.max(1.8, Math.abs(vel[1]) * vertBoost) : Math.abs(vel[1]) * vertBoost;
    return {
      vel: [rotX, vy, rotZ],
      isBadHop,
    };
  }

  if (zone === 'warning_track') {
    return { vel: [vel[0] * 0.7, Math.abs(vel[1]) * 0.36, vel[2] * 0.7], isBadHop: false };
  }

  // Mowed Bermuda grass deadens bounce cleanly
  const slightYaw = ((rng.next() * 2 - 1) * 1.8 * Math.PI) / 180;
  const cos = Math.cos(slightYaw);
  const sin = Math.sin(slightYaw);
  return {
    vel: [
      (vel[0] * cos - vel[2] * sin) * 0.68,
      Math.abs(vel[1]) * 0.31,
      (vel[0] * sin + vel[2] * cos) * 0.68,
    ],
    isBadHop: false,
  };
}

export function resolveFielderAttempt(
  handsRating: number,
  ballSpeedMps: number,
  isBadHop: boolean,
  rng: SeededRng,
): FieldingGloveOutcome {
  const speedStress = Math.max(0, (ballSpeedMps - 22) * 0.012);
  const hopPenalty = isBadHop ? 0.18 : 0.02;
  const skillShield = (handsRating / 100) * 0.24;
  const errorProb = Math.max(0.012, Math.min(0.42, 0.11 + speedStress + hopPenalty - skillShield));
  const roll = rng.next();
  if (roll < errorProb * 0.55) return 'booted_error';
  if (roll < errorProb) return 'chest_knockdown';
  return 'clean_scoop';
}

export function computeThrowArrivalSec(
  fromPos: Vec3,
  targetBase: keyof typeof BASE_POSITIONS,
  armStrengthRating: number,
  armAccuracyRating: number,
  meterQuality: number, // 0..1 (1 = green release)
  rng: SeededRng,
): { flightTimeSec: number; isWildThrow: boolean } {
  const dest = BASE_POSITIONS[targetBase];
  const dist = vec3Distance(fromPos, dest);
  const throwMps = 27.5 + (armStrengthRating / 100) * 12.5;
  const flightTimeSec = dist / throwMps + 0.38; // includes glove-to-hand transfer
  const wildChance = Math.max(
    0.008,
    (1 - armAccuracyRating / 100) * 0.14 + (1 - meterQuality) * 0.22,
  );
  return {
    flightTimeSec,
    isWildThrow: rng.next() < wildChance,
  };
}
