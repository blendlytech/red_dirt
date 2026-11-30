import { describe, expect, it } from 'vitest';
import {
  BASE_POSITIONS,
  DIAMOND_METERS,
  STRIKE_ZONE,
  vec3Add,
  vec3Cross,
  vec3Distance,
  vec3Length,
  vec3Normalize,
  vec3Scale,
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
    const backspinAxis = vec3Normalize([-1, 0, 0]);
    const pitchDir = vec3Normalize([0, 0, 1]);
    const magnusDir = vec3Cross(backspinAxis, pitchDir);
    expect(magnusDir[0]).toBeCloseTo(0, 5);
    expect(magnusDir[1]).toBeCloseTo(1, 5);
    expect(magnusDir[2]).toBeCloseTo(0, 5);
  });

  it('defines regulation mound distance (18.44m) and 17-inch home plate strike zone', () => {
    expect(DIAMOND_METERS.moundRubberZ).toBeCloseTo(-18.44, 2);
    expect(DIAMOND_METERS.moundHeightY).toBeCloseTo(0.254, 3);
    expect(STRIKE_ZONE.halfWidthX * 2).toBeCloseTo(0.4318, 4);
    const v = vec3Add([1, 2, 3], vec3Scale([2, 0, -1], 2));
    expect(vec3Length(v)).toBeCloseTo(Math.hypot(5, 2, 1), 5);
  });
});
