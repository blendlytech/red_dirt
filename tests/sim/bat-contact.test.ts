import { describe, expect, it } from 'vitest';
import { resolveBatBallContact, type BatContactInput } from '../../src/sim/bat-contact';
import { MPH_TO_MPS, vec3Length } from '../../src/sim/coordinates';

describe('Swept Wood-Bat Contact Physics (Alan Nathan q=0.20)', () => {
  it('detects swept segment intersection at 100 mph without tunneling and caps exit velocity <= 116 mph', () => {
    const pitchSpeedMps = 100 * MPH_TO_MPS; // 44.7 m/s (~0.37 m per 120Hz step)
    const result = resolveBatBallContact({
      ballPrevPos: [0.0, 0.78, -0.42],
      ballPos: [0.0, 0.78, -0.05],
      ballVel: [0, -1.2, pitchSpeedMps],
      swingPlaneZ: -0.2159,
      batSweetSpotXY: [0.0, 0.765], // Slightly under center -> line drive / carry
      timingOffsetMs: -4, // Slightly early pull for RHB
      batterHands: 'R',
      swingType: 'power',
      contactRating: 82,
      powerRating: 88,
    });

    expect(result.outcome).toBe('fair_or_foul_in_play');
    expect(result.exitVelocityMph).toBeGreaterThan(96);
    expect(result.exitVelocityMph).toBeLessThanOrEqual(116);
    expect(result.launchAngleDeg).toBeGreaterThan(10);
    expect(result.launchAngleDeg).toBeLessThan(34);
    expect(result.sprayAngleDeg).toBeLessThan(0); // RHB early pull goes toward LF (-X)
  });

  it('produces weak topped grounders when barrel strikes above ball center and foul tips on grazing misses', () => {
    const topped = resolveBatBallContact({
      ballPrevPos: [0.02, 0.72, -0.4],
      ballPos: [0.02, 0.72, -0.05],
      ballVel: [0, -1.5, 38],
      swingPlaneZ: -0.2159,
      batSweetSpotXY: [0.02, 0.765], // Barrel above ball center -> grounder
      timingOffsetMs: 12,
      batterHands: 'R',
      swingType: 'contact',
      contactRating: 70,
      powerRating: 60,
    });
    expect(topped.outcome).toBe('fair_or_foul_in_play');
    expect(topped.launchAngleDeg).toBeLessThan(2);

    const whiff = resolveBatBallContact({
      ballPrevPos: [0.0, 0.75, -0.4],
      ballPos: [0.0, 0.75, -0.05],
      ballVel: [0, -1.5, 41],
      swingPlaneZ: -0.2159,
      batSweetSpotXY: [0.35, 1.05],
      timingOffsetMs: 65,
      batterHands: 'R',
      swingType: 'power',
      contactRating: 60,
      powerRating: 70,
    });
    expect(whiff.outcome).toBe('swinging_miss');
  });

  const centered: BatContactInput = {
    ballPrevPos: [0.0, 0.75, -0.4],
    ballPos: [0.0, 0.75, -0.05],
    ballVel: [0, -1.5, 41],
    swingPlaneZ: -0.2159,
    batSweetSpotXY: [0.0, 0.75],
    timingOffsetMs: 0,
    batterHands: 'R',
    swingType: 'power',
    contactRating: 60,
    powerRating: 70,
  };

  it('reports no_crossing when the 120 Hz ball segment has not yet reached (or already passed) the swing plane', () => {
    const early = resolveBatBallContact({ ...centered, ballPrevPos: [0, 0.75, -1.2], ballPos: [0, 0.75, -0.8] });
    expect(early.outcome).toBe('no_crossing');
    const late = resolveBatBallContact({ ...centered, ballPrevPos: [0, 0.75, -0.1], ballPos: [0, 0.75, 0.25] });
    expect(late.outcome).toBe('no_crossing');
    expect(late.exitVelocityMph).toBe(0);
  });

  it('interpolates the exact plane-crossing contact point along a diagonal swept segment', () => {
    const res = resolveBatBallContact({
      ...centered,
      ballPrevPos: [-0.1, 0.9, -0.6],
      ballPos: [0.1, 0.7, 0.0],
      batSweetSpotXY: [0.0, 0.78],
    });
    const alpha = (-0.2159 + 0.6) / 0.6;
    expect(res.contactPoint[0]).toBeCloseTo(-0.1 + 0.2 * alpha, 6);
    expect(res.contactPoint[1]).toBeCloseTo(0.9 - 0.2 * alpha, 6);
    expect(res.contactPoint[2]).toBeCloseTo(-0.2159, 9);
    expect(res.outcome).toBe('fair_or_foul_in_play');
  });

  it('returns a weak foul tip when the barrel only grazes the ball edge', () => {
    const tip = resolveBatBallContact({ ...centered, batSweetSpotXY: [0.078, 0.75] });
    expect(tip.outcome).toBe('foul_tip');
    expect(tip.exitVelocityMph).toBeLessThan(60);
  });

  it('hard-caps exit velocity at 116 mph even with elite ratings vs extreme pitch speed', () => {
    const res = resolveBatBallContact({
      ...centered,
      ballVel: [0, 0, 60],
      contactRating: 100,
      powerRating: 100,
    });
    expect(res.exitVelocityMph).toBe(116);
    expect(vec3Length(res.exitVel)).toBeCloseTo(116 * MPH_TO_MPS, 6);
  });

  it('sends fair balls toward -Z with consistent launch geometry and mirrors pull side for LHB', () => {
    const rhb = resolveBatBallContact({ ...centered, batSweetSpotXY: [0, 0.735], timingOffsetMs: -10 });
    const lhb = resolveBatBallContact({ ...centered, batSweetSpotXY: [0, 0.735], timingOffsetMs: -10, batterHands: 'L' });
    expect(rhb.exitVel[2]).toBeLessThan(0);
    expect(rhb.exitVel[1]).toBeGreaterThan(0);
    expect(rhb.sprayAngleDeg).toBeLessThan(0);
    expect(lhb.sprayAngleDeg).toBeCloseTo(-rhb.sprayAngleDeg, 9);
    expect(lhb.exitVel[0]).toBeGreaterThan(0); // LHB pull goes to RF (+X)
    const launchFromVec = (Math.atan2(rhb.exitVel[1], Math.hypot(rhb.exitVel[0], rhb.exitVel[2])) * 180) / Math.PI;
    expect(launchFromVec).toBeCloseTo(rhb.launchAngleDeg, 6);
    // Backspin carry on a lofted ball (spin axis +X for a ball travelling -Z)
    expect(rhb.battedSpinAxis[0]).toBeGreaterThan(0);
  });

  it('forgives wider timing on a contact swing than on a power swing', () => {
    const late = { ...centered, timingOffsetMs: 48, contactRating: 50 };
    expect(resolveBatBallContact({ ...late, swingType: 'power' }).outcome).toBe('swinging_miss');
    expect(resolveBatBallContact({ ...late, swingType: 'contact' }).outcome).toBe('fair_or_foul_in_play');
  });
});
