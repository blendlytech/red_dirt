export type Vec3 = readonly [number, number, number];
export type MutableVec3 = [number, number, number];

export const ZERO_VEC3: Vec3 = [0, 0, 0];
export const FEET_TO_METERS = 0.3048;
export const MPH_TO_MPS = 0.44704;
export const MPS_TO_MPH = 2.23693629;

const BASEPATH_M = 90 * FEET_TO_METERS; // 27.432 m
const DIAG_HALF_M = BASEPATH_M / Math.SQRT2; // 19.397353 m

/**
 * Right-handed Three.js metric coordinate contract:
 * - Origin (0, 0, 0): Rear white apex of Home Plate on level ground.
 * - +Y: Skyward vertical up.
 * - -Z: From Home Plate straight through Pitcher's Rubber (-18.44m) & 2B (-38.795m) to CF.
 * - +X: First-Base / Right-Field side.
 * - -X: Third-Base / Left-Field side.
 */
export const DIAMOND_METERS = {
  basepath: BASEPATH_M,
  moundRubberZ: -60.5 * FEET_TO_METERS, // -18.4404 m
  pitchReleaseZ: -55.0 * FEET_TO_METERS, // -16.764 m (~5.5 ft extension in front of rubber)
  moundHeightY: 10 * 0.0254, // 0.254 m (10 inches)
  ballRadius: 0.0368,
  ballMassKg: 0.145,
} as const;

export const BASE_POSITIONS: Readonly<Record<'home' | 'first' | 'second' | 'third', Vec3>> = {
  home: [0, 0, 0],
  first: [DIAG_HALF_M, 0, -DIAG_HALF_M],
  second: [0, 0, -DIAG_HALF_M * 2],
  third: [-DIAG_HALF_M, 0, -DIAG_HALF_M],
};

export const STRIKE_ZONE = {
  halfWidthX: (17 * 0.0254) / 2, // 0.2159 m (half of 17-inch plate)
  bottomY: 0.48,
  topY: 1.08,
  frontPlateZ: -0.2159, // -8.5 in bevel/contact midpoint plane of 17-inch home plate
} as const;

export function vec3Add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function vec3AddInto(out: MutableVec3, a: Vec3, b: Vec3): MutableVec3 {
  out[0] = a[0] + b[0];
  out[1] = a[1] + b[1];
  out[2] = a[2] + b[2];
  return out;
}

export function vec3Sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vec3Scale(v: Vec3, s: number): Vec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}

export function vec3ScaleInto(out: MutableVec3, v: Vec3, s: number): MutableVec3 {
  out[0] = v[0] * s;
  out[1] = v[1] * s;
  out[2] = v[2] * s;
  return out;
}

export function vec3Dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vec3Cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1] || 0,
    a[2] * b[0] - a[0] * b[2] || 0,
    a[0] * b[1] - a[1] * b[0] || 0,
  ];
}

export function vec3CrossInto(out: MutableVec3, a: Vec3, b: Vec3): MutableVec3 {
  const x = a[1] * b[2] - a[2] * b[1] || 0;
  const y = a[2] * b[0] - a[0] * b[2] || 0;
  const z = a[0] * b[1] - a[1] * b[0] || 0;
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
}

export function vec3Length(v: Vec3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

export function vec3Distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function vec3Normalize(v: Vec3): Vec3 {
  const len = vec3Length(v);
  return len > 1e-8 ? [v[0] / len, v[1] / len, v[2] / len] : ZERO_VEC3;
}

export function vec3Lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}
