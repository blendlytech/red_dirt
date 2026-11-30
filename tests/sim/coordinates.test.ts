import { describe, expect, it } from 'vitest';
import {
  BASE_POSITIONS,
  DIAMOND_METERS,
  MPH_TO_MPS,
  MPS_TO_MPH,
  MutableVec3,
  STRIKE_ZONE,
  ZERO_VEC3,
  vec3Add,
  vec3AddInto,
  vec3Cross,
  vec3CrossInto,
  vec3Distance,
  vec3Dot,
  vec3Length,
  vec3Lerp,
  vec3Normalize,
  vec3Scale,
  vec3ScaleInto,
  vec3Sub,
} from '../../src/sim/coordinates';

describe('Diamond Right-Handed Metric Coordinate Contract', () => {
  it('places bases exactly 90 feet (27.432m) apart in Three.js right-handed space', () => {
    expect(BASE_POSITIONS.home).toEqual([0, 0, 0]);
    expect(vec3Distance(BASE_POSITIONS.home, BASE_POSITIONS.first)).toBeCloseTo(27.432, 3);
    expect(vec3Distance(BASE_POSITIONS.first, BASE_POSITIONS.second)).toBeCloseTo(27.432, 3);
    expect(vec3Distance(BASE_POSITIONS.second, BASE_POSITIONS.third)).toBeCloseTo(27.432, 3);
    expect(vec3Distance(BASE_POSITIONS.third, BASE_POSITIONS.home)).toBeCloseTo(27.432, 3);
    expect(BASE_POSITIONS.first[0]).toBeGreaterThan(0);
    expect(BASE_POSITIONS.third[0]).toBeLessThan(0);
    expect(BASE_POSITIONS.second[2]).toBeLessThan(0);
  });

  it('produces +Y upward Magnus direction for RHP 4-seam backspin (-X spin x +Z velocity)', () => {
    const backspinAxis = vec3Normalize([-3, 0, 0]);
    const pitchDir = vec3Normalize([0, 0, 5]);
    const magnusDir = vec3Cross(backspinAxis, pitchDir);
    expect(magnusDir[0]).toBeCloseTo(0, 5);
    expect(magnusDir[1]).toBeCloseTo(1, 5);
    expect(magnusDir[2]).toBeCloseTo(0, 5);
    expect(vec3Normalize([0, 0, 0])).toBe(ZERO_VEC3);
  });

  it('supports vector ops, round-trip unit conversions, and zero-allocation out-buffers', () => {
    expect(DIAMOND_METERS.moundRubberZ).toBeCloseTo(-18.44, 2);
    expect(DIAMOND_METERS.moundHeightY).toBeCloseTo(0.254, 3);
    expect(STRIKE_ZONE.halfWidthX * 2).toBeCloseTo(0.4318, 4);
    expect(95 * MPH_TO_MPS * MPS_TO_MPH).toBeCloseTo(95, 5);

    const v = vec3Add([1, 2, 3], vec3Scale([2, 0, -1], 2));
    expect(vec3Length(v)).toBeCloseTo(Math.hypot(5, 2, 1), 5);
    expect(vec3Sub([5, 4, 3], [2, 1, 3])).toEqual([3, 3, 0]);
    expect(vec3Dot([1, 0, 0], [0, 1, 0])).toBe(0);
    expect(vec3Lerp([0, 0, 0], [10, 20, -30], 0.5)).toEqual([5, 10, -15]);

    const scratch: MutableVec3 = [0, 0, 0];
    expect(vec3AddInto(scratch, [1, 2, 3], [4, 5, 6])).toBe(scratch);
    expect(scratch).toEqual([5, 7, 9]);
    expect(vec3ScaleInto(scratch, scratch, 2)).toEqual([10, 14, 18]);
    expect(vec3CrossInto(scratch, [-1, 0, 0], [0, 0, 1])).toEqual([0, 1, 0]);
  });
});
