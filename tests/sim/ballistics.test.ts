import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../src/sim/rng';
import {
  computeBallAerodynamicAccel,
  createPitchDelivery,
  simulateFullPitchTrajectory,
  stepPitchBallistics,
  SIM_DT,
  type PitchDeliveryInput,
} from '../../src/sim/ballistics';
import { STRIKE_ZONE } from '../../src/sim/coordinates';

describe('120 Hz Swept Pitch Ballistics (Alan Nathan Drag + Magnus Lift)', () => {
  it('runs at exact 1/120s fixed step and keeps 4-seam fastballs higher at the plate than 12-6 curveballs', () => {
    expect(SIM_DT).toBeCloseTo(1 / 120, 6);
    const rng = createSeededRng(42);
    const target: [number, number] = [0, 0.78];

    const fastball = createPitchDelivery({
      pitchType: 'four_seam',
      throws: 'R',
      targetPlateXY: target,
      velocityRating: 85,
      breakRating: 75,
      controlRating: 95,
      stamina: 1.0,
      effort: 0.9,
      rng,
    });
    const curve = createPitchDelivery({
      pitchType: 'curveball',
      throws: 'R',
      targetPlateXY: target,
      velocityRating: 85,
      breakRating: 85,
      controlRating: 95,
      stamina: 1.0,
      effort: 0.85,
      rng,
    });

    const fbRes = simulateFullPitchTrajectory(fastball);
    const cbRes = simulateFullPitchTrajectory(curve);

    expect(fbRes.releaseMph).toBeGreaterThan(88);
    expect(cbRes.releaseMph).toBeLessThan(fbRes.releaseMph - 10);
    // Pure gravity vs upward Magnus carry vs downward topspin bite
    expect(fbRes.magnusDeltaY).toBeGreaterThan(0.12);
    expect(cbRes.magnusDeltaY).toBeLessThan(-0.10);
  });

  it('increases release target scatter and lowers spin when pitcher stamina is depleted', () => {
    const freshRng = createSeededRng(100);
    const tiredRng = createSeededRng(100);

    let freshMissSum = 0;
    let tiredMissSum = 0;
    for (let i = 0; i < 40; i++) {
      const fresh = simulateFullPitchTrajectory(
        createPitchDelivery({
          pitchType: 'slider',
          throws: 'R',
          targetPlateXY: [0.1, 0.75],
          velocityRating: 82,
          breakRating: 80,
          controlRating: 65,
          stamina: 1.0,
          effort: 0.9,
          rng: freshRng,
        }),
      );
      const tired = simulateFullPitchTrajectory(
        createPitchDelivery({
          pitchType: 'slider',
          throws: 'R',
          targetPlateXY: [0.1, 0.75],
          velocityRating: 82,
          breakRating: 80,
          controlRating: 65,
          stamina: 0.2,
          effort: 0.9,
          rng: tiredRng,
        }),
      );
      freshMissSum += Math.hypot(fresh.plateX - 0.1, fresh.plateY - 0.75);
      tiredMissSum += Math.hypot(tired.plateX - 0.1, tired.plateY - 0.75);
    }
    expect(tiredMissSum).toBeGreaterThan(freshMissSum * 1.6);

    const base = {
      pitchType: 'slider',
      throws: 'R',
      targetPlateXY: [0.1, 0.75],
      velocityRating: 82,
      breakRating: 80,
      controlRating: 65,
      effort: 0.9,
    } as const;
    const freshSpin = createPitchDelivery({ ...base, stamina: 1.0, rng: createSeededRng(1) }).spinRpm;
    const tiredSpin = createPitchDelivery({ ...base, stamina: 0.2, rng: createSeededRng(1) }).spinRpm;
    expect(tiredSpin).toBeLessThan(freshSpin);
  });

  it('crosses the front plate plane exactly once in a realistic flight window and lands near a pinpoint target', () => {
    const input: PitchDeliveryInput = {
      pitchType: 'four_seam',
      throws: 'R',
      targetPlateXY: [0, 0.78],
      velocityRating: 85,
      breakRating: 75,
      controlRating: 100,
      stamina: 1.0,
      effort: 0.9,
      rng: createSeededRng(9),
    };
    const res = simulateFullPitchTrajectory(createPitchDelivery(input));

    // 95+ mph from 55 ft takes ~0.38–0.45 s to reach the plate
    expect(res.flightTimeSec).toBeGreaterThan(0.33);
    expect(res.flightTimeSec).toBeLessThan(0.5);
    expect(res.samples.length).toBe(Math.round(res.flightTimeSec / SIM_DT) + 1);
    // Lead compensation + elite control keeps the ball within ~a ball-width of target
    expect(Math.hypot(res.plateX - 0, res.plateY - 0.78)).toBeLessThan(0.18);
    expect(res.isStrikeZone).toBe(true);

    const last = res.samples[res.samples.length - 1]!;
    const prev = res.samples[res.samples.length - 2]!;
    expect(prev[2]).toBeLessThanOrEqual(STRIKE_ZONE.frontPlateZ);
    expect(last[2]).toBeGreaterThanOrEqual(STRIKE_ZONE.frontPlateZ);
  });

  it('mirrors release side and horizontal break for left-handed pitchers', () => {
    const mk = (throws: 'R' | 'L') =>
      createPitchDelivery({
        pitchType: 'slider',
        throws,
        targetPlateXY: [0, 0.7],
        velocityRating: 80,
        breakRating: 80,
        controlRating: 80,
        stamina: 1.0,
        effort: 0.8,
        rng: createSeededRng(5),
      });
    const rhp = mk('R');
    const lhp = mk('L');
    expect(rhp.pos[0]).toBeLessThan(0); // RHP releases from 3B side
    expect(lhp.pos[0]).toBeGreaterThan(0);
    const rAccel = computeBallAerodynamicAccel(rhp.vel, rhp.spinAxis, rhp.spinRpm);
    const lAccel = computeBallAerodynamicAccel(lhp.vel, lhp.spinAxis, lhp.spinRpm);
    expect(Math.sign(rAccel[0])).toBe(-Math.sign(lAccel[0]));
  });

  it('applies pure gravity at rest and opposes motion with drag when spinless', () => {
    const rest = computeBallAerodynamicAccel([0, 0, 0], [1, 0, 0], 2400);
    expect(rest[0]).toBe(0);
    expect(rest[1]).toBeCloseTo(-9.80665, 5);
    expect(rest[2]).toBe(0);

    const a = computeBallAerodynamicAccel([0, 0, 40], [1, 0, 0], 0);
    expect(a[2]).toBeLessThan(0);
    expect(a[0]).toBeCloseTo(0, 9);
    expect(a[1]).toBeCloseTo(-9.80665, 5);
  });

  it('steps deterministically and never mutates the previous state', () => {
    const s0 = createPitchDelivery({
      pitchType: 'changeup',
      throws: 'R',
      targetPlateXY: [0, 0.6],
      velocityRating: 70,
      breakRating: 70,
      controlRating: 70,
      stamina: 0.8,
      effort: 0.7,
      rng: createSeededRng(3),
    });
    const snapshotPos = [...s0.pos];
    const s1a = stepPitchBallistics(s0);
    const s1b = stepPitchBallistics(s0);
    expect(s1a.pos).toEqual(s1b.pos);
    expect(s1a.prevPos).toEqual(s0.pos);
    expect(s1a.elapsedSec).toBeCloseTo(SIM_DT, 9);
    expect([...s0.pos]).toEqual(snapshotPos);
  });

  it('never leaks shared scratch buffers into returned states or accelerations', () => {
    const s0 = createPitchDelivery({
      pitchType: 'slider',
      throws: 'R',
      targetPlateXY: [0, 0.7],
      velocityRating: 80,
      breakRating: 80,
      controlRating: 90,
      stamina: 1,
      effort: 0.8,
      rng: createSeededRng(5),
    });
    const s1 = stepPitchBallistics(s0);
    const s1Pos = [...s1.pos];
    const s1Vel = [...s1.vel];
    const s2 = stepPitchBallistics(s1);
    expect(s2.pos).not.toBe(s1.pos);
    expect(s2.vel).not.toBe(s1.vel);
    expect([...s1.pos]).toEqual(s1Pos);
    expect([...s1.vel]).toEqual(s1Vel);

    const a = computeBallAerodynamicAccel(s0.vel, s0.spinAxis, s0.spinRpm);
    const aCopy = [...a];
    const b = computeBallAerodynamicAccel(s1.vel, s1.spinAxis, s1.spinRpm);
    expect(b).not.toBe(a);
    expect([...a]).toEqual(aCopy);
  });
});
