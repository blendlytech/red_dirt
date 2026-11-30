import { describe, expect, it } from 'vitest';
import { computeSurfaceBounce, computeThrowArrivalSec } from '../../src/sim/dirt-fielding';
import { createSeededRng } from '../../src/sim/rng';
import {
  MatchRulesEngine,
  type BaseOccupants,
  type BattedBallLandingSummary,
  type GameMode,
  type StadiumId,
} from '../../src/sim/rules-engine';
import { createDefaultClubs } from '../../src/sim/clubs-data';
import type { RosterPool } from '../../src/sim/roster-pool';

function makeEngine(mode: GameMode = 'exhibition_1p', seed = 2026, stadiumId: StadiumId = 'washita_municipal') {
  const { pool, clubs } = createDefaultClubs();
  const engine = new MatchRulesEngine({ mode, stadiumId, awayClub: clubs[1], homeClub: clubs[0], pool, seed });
  return { engine, pool, clubs };
}

const HOMER: BattedBallLandingSummary = {
  landingSpot: [0, 0, -128],
  peakHeightY: 30,
  hangTimeSec: 5,
  exitVelocityMph: 107,
  launchAngleDeg: 28,
  isOverFence: true,
  hitWall: false,
};

// Grounder straight at the shortstop's default spot (42 m from home, inside the 45 m infield cap)
function grounderToShort(exitVelocityMph: number, isBadHop = false): BattedBallLandingSummary {
  return {
    landingSpot: [-11.5, 0, -40.5],
    peakHeightY: 0.4,
    hangTimeSec: 0.5,
    exitVelocityMph,
    launchAngleDeg: -4,
    isOverFence: false,
    hitWall: false,
    isBadHop,
    throwMeterQuality: 1,
  };
}

const DEEP_CF_FLY: BattedBallLandingSummary = {
  landingSpot: [0, 0, -88],
  peakHeightY: 28,
  hangTimeSec: 5,
  exitVelocityMph: 96,
  launchAngleDeg: 32,
  isOverFence: false,
  hitWall: false,
};

function strikeOutHalfInning(engine: MatchRulesEngine): void {
  for (let i = 0; i < 9; i++) engine.recordSwingingStrike(false);
}

function poolStats(pool: RosterPool): number[][] {
  return [pool.atBats, pool.hits, pool.homeRuns, pool.errorsCommitted, pool.strikeoutsRecorded, pool.dirtWear].map(
    (arr) => Array.from(arr),
  );
}

function expectFrozenAfterGameOver(engine: MatchRulesEngine, pool: RosterPool): void {
  const before = engine.getSnapshot();
  expect(before.isGameOver).toBe(true);
  const statsBefore = poolStats(pool);
  const plays = [
    () => engine.recordCalledPitch(true),
    () => engine.recordCalledPitch(false),
    () => engine.recordSwingingStrike(false),
    () => engine.recordFoulBall(true),
    () => engine.recordFoulBall(false),
    () => engine.resolveBattedBallPlay(HOMER),
    () => engine.resolveBattedBallPlay(grounderToShort(95)),
    () => engine.resolveBattedBallPlay(DEEP_CF_FLY),
  ];
  for (const play of plays) {
    expect(play()).toBe(before.lastEvent);
  }
  expect(engine.getSnapshot()).toEqual(before);
  expect(poolStats(pool)).toEqual(statsBefore);
}

/** Replays the same grounder across seeds and collects outcomes (glove/throw rolls are RNG-driven). */
function sweepGrounders(
  summary: BattedBallLandingSummary,
  setup: (engine: MatchRulesEngine) => void,
  seeds = 40,
) {
  const results = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const ctx = makeEngine('exhibition_1p', seed);
    setup(ctx.engine);
    const before = ctx.engine.getSnapshot();
    const ev = ctx.engine.resolveBattedBallPlay(summary);
    results.push({ ev, before, after: ctx.engine.getSnapshot() });
  }
  return results;
}

describe('Rules engine edge cases (game over, substitutions, derby, situational plays)', () => {
  it('ignores every play once a Home Run Derby has ended', () => {
    const { engine, pool } = makeEngine('home_run_derby');
    for (let i = 0; i < 10; i++) engine.resolveBattedBallPlay(DEEP_CF_FLY);
    expectFrozenAfterGameOver(engine, pool);
  });

  it('ignores every play once a regulation game has ended', () => {
    const { engine, pool } = makeEngine();
    strikeOutHalfInning(engine); // top 1
    engine.resolveBattedBallPlay(HOMER); // home leads 1-0
    for (let half = 1; half < 17; half++) strikeOutHalfInning(engine); // through top 9
    expect(engine.getSnapshot().inning).toBe(9);
    expectFrozenAfterGameOver(engine, pool);
  });

  it('counts Home Run Derby strikeouts against derby outs instead of innings', () => {
    const { engine, pool } = makeEngine('home_run_derby');
    const batter = engine.getSnapshot().currentBatterIndex;
    engine.recordCalledPitch(true);
    engine.recordCalledPitch(true);
    const ev = engine.recordCalledPitch(true);
    expect(ev.code).toBe('strikeout_looking');
    expect(ev.outsRecorded).toBe(1);
    let snap = engine.getSnapshot();
    expect(snap.derbyOutsRemaining).toBe(9);
    expect(snap.outs).toBe(0);
    expect(snap.strikes).toBe(0);
    expect(snap.inning).toBe(1);
    expect(snap.isTopInning).toBe(true);
    expect(pool.atBats[batter]).toBe(0);

    for (let i = 0; i < 27; i++) engine.recordSwingingStrike(false);
    snap = engine.getSnapshot();
    expect(snap.derbyOutsRemaining).toBe(0);
    expect(snap.isGameOver).toBe(true);
    expect(snap.inning).toBe(1);
    expect(snap.isTopInning).toBe(true);
  });

  it('keeps reliever substitutions inside the engine without mutating the caller ClubDefinition', () => {
    const { engine, clubs, pool } = makeEngine();
    const homeAlignmentBefore = { ...clubs[0].fieldAlignment };
    const starter = clubs[0].fieldAlignment.P;
    const reliever = clubs[0].bullpenIndices[0]!;

    engine.substituteReliever(true, reliever);
    expect(clubs[0].fieldAlignment).toEqual(homeAlignmentBefore);
    expect(clubs[0].fieldAlignment.P).toBe(starter);
    expect(engine.getPitcherIndexForSide(true)).toBe(reliever);
    expect(engine.getPitcherIndexForSide(false)).toBe(clubs[1].fieldAlignment.P);
    expect(engine.getSnapshot().currentPitcherIndex).toBe(reliever);

    // A fresh engine built from the same clubs still starts the original ace
    const rematch = new MatchRulesEngine({
      mode: 'exhibition_1p',
      stadiumId: 'washita_municipal',
      awayClub: clubs[1],
      homeClub: clubs[0],
      pool,
    });
    expect(rematch.getSnapshot().currentPitcherIndex).toBe(starter);
  });

  it('scores a clean infield beat-out as a plain single, reserving bad_hop_single for actual bad hops', () => {
    // Slow 40 mph chopper to deep short vs. the 82-speed Ironworks leadoff man: the throw can't win
    const clean = sweepGrounders(grounderToShort(40, false), () => {});
    const cleanCodes = clean.map((r) => r.ev.code);
    expect(cleanCodes).toContain('single');
    expect(cleanCodes).not.toContain('bad_hop_single');
    for (const code of cleanCodes) expect(['single', 'booted_error', 'wild_throw_error']).toContain(code);

    const hopped = sweepGrounders(grounderToShort(40, true), () => {});
    expect(hopped.map((r) => r.ev.code)).toContain('bad_hop_single');
  });

  it('scores a sac fly from 3rd with fewer than two outs but not on the inning-ending catch', () => {
    const oneOut = makeEngine();
    oneOut.engine.forceBaseStateForTest({ first: null, second: null, third: 5 }, 1);
    const sac = oneOut.engine.resolveBattedBallPlay(DEEP_CF_FLY);
    expect(sac.code).toBe('fly_out');
    expect(sac.runsScored).toBe(1);
    let snap = oneOut.engine.getSnapshot();
    expect(snap.awayScore).toBe(1);
    expect(snap.outs).toBe(2);
    expect(snap.bases.third).toBeNull();

    const twoOuts = makeEngine();
    twoOuts.engine.forceBaseStateForTest({ first: null, second: null, third: 5 }, 2);
    const third = twoOuts.engine.resolveBattedBallPlay(DEEP_CF_FLY);
    expect(third.code).toBe('fly_out');
    expect(third.runsScored).toBe(0);
    snap = twoOuts.engine.getSnapshot();
    expect(snap.awayScore).toBe(0);
    expect(snap.isTopInning).toBe(false);
    expect(snap.bases).toEqual({ first: null, second: null, third: null });
  });

  it('turns a double play with nobody out and moves the runner from 2nd up to 3rd', () => {
    const bases: BaseOccupants = { first: 7, second: 8, third: null };
    const sweep = sweepGrounders(grounderToShort(100), (e) => e.forceBaseStateForTest(bases, 0));
    for (const { ev } of sweep) {
      // chest knockdowns (+0.72 s) can let the batter beat it out; only clean scoops get turned
      expect(['double_play', 'ground_out', 'single', 'booted_error', 'wild_throw_error']).toContain(ev.code);
    }
    const dps = sweep.filter((r) => r.ev.code === 'double_play');
    expect(dps.length).toBeGreaterThan(0);
    for (const { ev, after } of dps) {
      expect(ev.outsRecorded).toBe(2);
      expect(ev.runsScored).toBe(0);
      expect(after.outs).toBe(2);
      expect(after.bases).toEqual({ first: null, second: null, third: 8 });
    }
  });

  it('scores the forced runner from 3rd on a bases-loaded, nobody-out double play', () => {
    const bases: BaseOccupants = { first: 6, second: 7, third: 8 };
    const dps = sweepGrounders(grounderToShort(100), (e) => e.forceBaseStateForTest(bases, 0)).filter(
      (r) => r.ev.code === 'double_play',
    );
    expect(dps.length).toBeGreaterThan(0);
    for (const { ev, after } of dps) {
      expect(ev.runsScored).toBe(1);
      expect(after.awayScore).toBe(1);
      expect(after.bases).toEqual({ first: null, second: null, third: 7 });
    }
  });

  it('ends the half-inning on a one-out double play', () => {
    const dps = sweepGrounders(grounderToShort(100), (e) =>
      e.forceBaseStateForTest({ first: 7, second: 8, third: null }, 1),
    ).filter((r) => r.ev.code === 'double_play');
    expect(dps.length).toBeGreaterThan(0);
    for (const { after } of dps) {
      expect(after.isTopInning).toBe(false);
      expect(after.outs).toBe(0);
      expect(after.bases).toEqual({ first: null, second: null, third: null });
    }
  });

  it('rattles balls off the Ironworks right-field tin for a tin_wall_double, but a plain double elsewhere', () => {
    const offTheTin: BattedBallLandingSummary = {
      landingSpot: [30, 0, -95],
      peakHeightY: 14,
      hangTimeSec: 3.5,
      exitVelocityMph: 101,
      launchAngleDeg: 22,
      isOverFence: false,
      hitWall: true,
    };
    const ironworks = makeEngine('exhibition_1p', 2026, 'ironworks_fairgrounds');
    const batter = ironworks.engine.getSnapshot().currentBatterIndex;
    const tin = ironworks.engine.resolveBattedBallPlay(offTheTin);
    expect(tin.code).toBe('tin_wall_double');
    const snap = ironworks.engine.getSnapshot();
    expect(snap.bases.second).toBe(batter);
    expect(snap.awayHits).toBe(1);

    const washita = makeEngine('exhibition_1p', 2026, 'washita_municipal');
    expect(washita.engine.resolveBattedBallPlay(offTheTin).code).toBe('double');
  });
});

describe('Surface bounce and throw-accuracy edge cases', () => {
  it('damps warning-track bounces deterministically without consuming RNG', () => {
    const rng = createSeededRng(9);
    const out = computeSurfaceBounce([3, -8, -20], 'warning_track', 1, rng);
    expect(out.isBadHop).toBe(false);
    expect(out.vel[0]).toBeCloseTo(2.1, 9);
    expect(out.vel[1]).toBeCloseTo(2.88, 9);
    expect(out.vel[2]).toBeCloseTo(-14, 9);
    expect(rng.next()).toBe(createSeededRng(9).next());
  });

  it('gives flat grounders a minimum upward kick when they catch a clay pebble', () => {
    const rng = createSeededRng(21);
    let badHops = 0;
    for (let i = 0; i < 200; i++) {
      const out = computeSurfaceBounce([0, -0.5, -30], 'infield_red_clay', 1, rng);
      if (out.isBadHop) {
        badHops++;
        expect(out.vel[1]).toBeGreaterThanOrEqual(1.8);
      } else {
        expect(out.vel[1]).toBeCloseTo(0.21, 9);
      }
    }
    expect(badHops).toBeGreaterThan(20);
  });

  it('scales wild-throw odds with poor accuracy and a bad throw meter, never touching flight time', () => {
    const from: [number, number, number] = [-11.5, 0, -40.5];
    const wildRate = (accuracy: number, meter: number, seed: number): number => {
      const rng = createSeededRng(seed);
      let wild = 0;
      for (let i = 0; i < 4000; i++) {
        if (computeThrowArrivalSec(from, 'first', 70, accuracy, meter, rng).isWildThrow) wild++;
      }
      return wild / 4000;
    };
    expect(wildRate(30, 1, 1)).toBeGreaterThan(wildRate(90, 1, 2) + 0.05); // ~9.8% vs ~1.4%
    expect(wildRate(70, 0, 3)).toBeGreaterThan(wildRate(70, 1, 4) + 0.15); // ~26% vs ~4.2%
    const floor = wildRate(100, 1, 5); // 0.8% floor even for a perfect arm + green release
    expect(floor).toBeGreaterThan(0);
    expect(floor).toBeLessThan(0.02);

    const sloppy = computeThrowArrivalSec(from, 'first', 70, 10, 0, createSeededRng(1));
    const crisp = computeThrowArrivalSec(from, 'first', 70, 99, 1, createSeededRng(1));
    expect(sloppy.flightTimeSec).toBeCloseTo(crisp.flightTimeSec, 12);
  });
});
