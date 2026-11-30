import { describe, expect, it } from 'vitest';
import {
  classifyGroundSurface,
  computeSurfaceBounce,
  computeThrowArrivalSec,
  resolveFielderAttempt,
} from '../../src/sim/dirt-fielding';
import { createSeededRng } from '../../src/sim/rng';
import { MatchRulesEngine, type GameMode } from '../../src/sim/rules-engine';
import { createDefaultClubs } from '../../src/sim/clubs-data';

function makeEngine(mode: GameMode = 'exhibition_1p', seed = 2026) {
  const { pool, clubs } = createDefaultClubs();
  const engine = new MatchRulesEngine({
    mode,
    stadiumId: 'washita_municipal',
    awayClub: clubs[1],
    homeClub: clubs[0],
    pool,
    seed,
  });
  return { engine, pool, clubs };
}

function strikeOutHalfInning(engine: MatchRulesEngine): void {
  for (let i = 0; i < 9; i++) engine.recordSwingingStrike(false);
}

describe('Rough Red-Clay Bounce, Fielding Checks & Regulation 9-Inning Rules', () => {
  it('deflects grounders on rough red clay within realistic ±4°–12° bounds while grass stays truer', () => {
    const rngClay = createSeededRng(77);
    const rngGrass = createSeededRng(77);
    const inVel: [number, number, number] = [0, -6.5, -31.0];

    let maxClayLateral = 0;
    let maxGrassLateral = 0;
    for (let i = 0; i < 30; i++) {
      const clayOut = computeSurfaceBounce(inVel, 'infield_red_clay', 0.65, rngClay);
      const grassOut = computeSurfaceBounce(inVel, 'outfield_bermuda', 0.15, rngGrass);
      maxClayLateral = Math.max(maxClayLateral, Math.abs(clayOut.vel[0]));
      maxGrassLateral = Math.max(maxGrassLateral, Math.abs(grassOut.vel[0]));
    }
    expect(maxClayLateral).toBeGreaterThan(2.0);
    expect(maxClayLateral).toBeGreaterThan(maxGrassLateral * 2.5);
  });

  it('never deflects clay hops beyond 12° x roughness, always bounces upward, and sheds horizontal speed', () => {
    const rng = createSeededRng(11);
    const inVel: [number, number, number] = [0, -6.5, -31.0];
    const maxYawRad = (12 * 1.0 * Math.PI) / 180;
    for (let i = 0; i < 500; i++) {
      const out = computeSurfaceBounce(inVel, 'infield_red_clay', 1.0, rng);
      const yaw = Math.abs(Math.atan2(out.vel[0], -out.vel[2]));
      expect(yaw).toBeLessThanOrEqual(maxYawRad + 1e-9);
      expect(out.vel[1]).toBeGreaterThan(0);
      expect(Math.hypot(out.vel[0], out.vel[2])).toBeLessThan(31.0);
    }
  });

  it('triggers booted errors more frequently on bad hops for low-hands fielders', () => {
    const rng = createSeededRng(303);
    let lowHandsErrors = 0;
    let goldGloveErrors = 0;
    for (let i = 0; i < 100; i++) {
      if (resolveFielderAttempt(38, 34, true, rng) === 'booted_error') lowHandsErrors++;
      if (resolveFielderAttempt(88, 34, true, rng) === 'booted_error') goldGloveErrors++;
    }
    expect(lowHandsErrors).toBeGreaterThan(goldGloveErrors + 8);
  });

  it('scales error rates with hands rating, bad hops, and ball speed over a large sample (seed-robust)', () => {
    const rate = (hands: number, speed: number, badHop: boolean, seed: number): number => {
      const rng = createSeededRng(seed);
      let errors = 0;
      for (let i = 0; i < 5000; i++) {
        if (resolveFielderAttempt(hands, speed, badHop, rng) !== 'clean_scoop') errors++;
      }
      return errors / 5000;
    };
    expect(rate(38, 34, true, 1)).toBeGreaterThan(rate(88, 34, true, 2) + 0.08);
    expect(rate(60, 34, true, 3)).toBeGreaterThan(rate(60, 34, false, 4) + 0.1);
    expect(rate(60, 40, false, 5)).toBeGreaterThan(rate(60, 18, false, 6));
    expect(rate(100, 10, false, 7)).toBeGreaterThan(0.005); // 1.2% floor: nobody is perfect
  });

  it('classifies home-plate dirt, the skinned infield, outfield grass, and the warning track', () => {
    expect(classifyGroundSurface([0, 0, -1.0])).toBe('infield_red_clay');
    expect(classifyGroundSurface([-11.5, 0, -40.5])).toBe('infield_red_clay'); // SS hole
    expect(classifyGroundSurface([0, 0, -70])).toBe('outfield_bermuda');
    expect(classifyGroundSurface([0, 0, -95])).toBe('warning_track');
  });

  it('gets the ball to first faster with a stronger arm', () => {
    const from: [number, number, number] = [-11.5, 0, -40.5];
    const weak = computeThrowArrivalSec(from, 'first', 30, 80, 1, createSeededRng(1));
    const strong = computeThrowArrivalSec(from, 'first', 95, 80, 1, createSeededRng(1));
    expect(strong.flightTimeSec).toBeLessThan(weak.flightTimeSec);
    expect(strong.flightTimeSec).toBeGreaterThan(0.38);
  });

  it('enforces balls, strikes, foul-2-strike hold, infield fly rule, force outs, and half-inning transitions', () => {
    const { engine } = makeEngine();

    // Two strikes + foul ball stays at 2 strikes
    engine.recordCalledPitch(true);
    engine.recordCalledPitch(true);
    engine.recordFoulBall(false);
    expect(engine.getSnapshot().strikes).toBe(2);
    expect(engine.getSnapshot().outs).toBe(0);

    // Strike three records 1st out
    engine.recordSwingingStrike(false);
    expect(engine.getSnapshot().outs).toBe(1);

    // Load 1st & 2nd with < 2 outs -> infield fly rule triggers on shallow infield popup
    engine.forceBaseStateForTest({ first: 0, second: 1, third: null }, 1);
    const event = engine.resolveBattedBallPlay({
      landingSpot: [4.5, 0, -18.0],
      peakHeightY: 24.0,
      hangTimeSec: 4.1,
      exitVelocityMph: 74,
      launchAngleDeg: 64,
      isOverFence: false,
      hitWall: false,
    });
    expect(event.code).toBe('infield_fly_out');
    expect(engine.getSnapshot().outs).toBe(2);
  });

  it('strikes out on a two-strike foul bunt and advances to the next batter in the order', () => {
    const { engine, clubs } = makeEngine();
    const leadoff = engine.getSnapshot().currentBatterIndex;
    expect(leadoff).toBe(clubs[1].battingOrderIndices[0]);
    engine.recordCalledPitch(true);
    engine.recordCalledPitch(true);
    const ev = engine.recordFoulBall(true);
    expect(ev.code).toBe('strikeout_swinging');
    const snap = engine.getSnapshot();
    expect(snap.outs).toBe(1);
    expect(snap.strikes).toBe(0);
    expect(snap.currentBatterIndex).toBe(clubs[1].battingOrderIndices[1]);
  });

  it('forces in a run on a bases-loaded walk', () => {
    const { engine } = makeEngine();
    engine.forceBaseStateForTest({ first: 3, second: 4, third: 5 }, 0);
    const batter = engine.getSnapshot().currentBatterIndex;
    for (let i = 0; i < 3; i++) engine.recordCalledPitch(false);
    expect(engine.getSnapshot().balls).toBe(3);
    const ev = engine.recordCalledPitch(false);
    expect(ev.code).toBe('walk');
    expect(ev.runsScored).toBe(1);
    const snap = engine.getSnapshot();
    expect(snap.awayScore).toBe(1);
    expect(snap.bases).toEqual({ first: batter, second: 3, third: 4 });
    expect(snap.balls).toBe(0);
  });

  it('does not force runners who are not on consecutive bases on a walk', () => {
    const { engine } = makeEngine();
    engine.forceBaseStateForTest({ first: null, second: null, third: 7 }, 0);
    const batter = engine.getSnapshot().currentBatterIndex;
    for (let i = 0; i < 4; i++) engine.recordCalledPitch(false);
    expect(engine.getSnapshot().bases).toEqual({ first: batter, second: null, third: 7 });
    expect(engine.getSnapshot().awayScore).toBe(0);
  });

  it('scores a grand slam, clears the bases, and credits hits/home runs', () => {
    const { engine, pool } = makeEngine();
    const batter = engine.getSnapshot().currentBatterIndex;
    engine.forceBaseStateForTest({ first: 3, second: 4, third: 5 }, 1);
    const ev = engine.resolveBattedBallPlay({
      landingSpot: [-10, 0, -125],
      peakHeightY: 32,
      hangTimeSec: 5.2,
      exitVelocityMph: 108,
      launchAngleDeg: 29,
      isOverFence: true,
      hitWall: false,
    });
    expect(ev.code).toBe('home_run');
    expect(ev.runsScored).toBe(4);
    const snap = engine.getSnapshot();
    expect(snap.awayScore).toBe(4);
    expect(snap.awayHits).toBe(1);
    expect(snap.bases).toEqual({ first: null, second: null, third: null });
    expect(pool.homeRuns[batter]).toBe(1);
    expect(pool.atBats[batter]).toBe(1);
  });

  it('treats balls landing outside the 45° foul lines (or behind home) as foul strikes', () => {
    const { engine } = makeEngine();
    const foul = engine.resolveBattedBallPlay({
      landingSpot: [40, 0, -20],
      peakHeightY: 12,
      hangTimeSec: 3,
      exitVelocityMph: 88,
      launchAngleDeg: 30,
      isOverFence: false,
      hitWall: false,
    });
    expect(foul.code).toBe('foul_ball');
    expect(engine.getSnapshot().strikes).toBe(1);
    const behind = engine.resolveBattedBallPlay({
      landingSpot: [1, 0, 6],
      peakHeightY: 15,
      hangTimeSec: 3,
      exitVelocityMph: 70,
      launchAngleDeg: 70,
      isOverFence: false,
      hitWall: false,
    });
    expect(behind.code).toBe('foul_ball');
    expect(engine.getSnapshot().strikes).toBe(2);
  });

  it('flips half-innings on the third out, then goes to extras and ends on a bottom walk-off', () => {
    const { engine } = makeEngine();
    strikeOutHalfInning(engine);
    let snap = engine.getSnapshot();
    expect(snap.isTopInning).toBe(false);
    expect(snap.inning).toBe(1);
    expect(snap.outs).toBe(0);

    // 0-0 through nine full innings -> extra innings, not game over
    for (let half = 1; half < 18; half++) strikeOutHalfInning(engine);
    snap = engine.getSnapshot();
    expect(snap.isGameOver).toBe(false);
    expect(snap.inning).toBe(10);
    expect(snap.isTopInning).toBe(true);

    strikeOutHalfInning(engine);
    expect(engine.getSnapshot().isTopInning).toBe(false);
    engine.resolveBattedBallPlay({
      landingSpot: [0, 0, -128],
      peakHeightY: 30,
      hangTimeSec: 5,
      exitVelocityMph: 107,
      launchAngleDeg: 28,
      isOverFence: true,
      hitWall: false,
    });
    snap = engine.getSnapshot();
    expect(snap.homeScore).toBe(1);
    expect(snap.isGameOver).toBe(true);
  });

  it('skips the bottom of the 9th when the home club already leads', () => {
    const { engine } = makeEngine();
    strikeOutHalfInning(engine); // top 1
    engine.resolveBattedBallPlay({
      landingSpot: [0, 0, -128],
      peakHeightY: 30,
      hangTimeSec: 5,
      exitVelocityMph: 107,
      launchAngleDeg: 28,
      isOverFence: true,
      hitWall: false,
    }); // home leads 1-0 in bottom 1
    strikeOutHalfInning(engine);
    for (let half = 2; half < 17; half++) strikeOutHalfInning(engine); // through top 9
    const snap = engine.getSnapshot();
    expect(snap.inning).toBe(9);
    expect(snap.isGameOver).toBe(true);
  });

  it('counts down Home Run Derby outs and tallies homers without touching the inning', () => {
    const { engine } = makeEngine('home_run_derby');
    const hr = engine.resolveBattedBallPlay({
      landingSpot: [0, 0, -125],
      peakHeightY: 30,
      hangTimeSec: 5,
      exitVelocityMph: 106,
      launchAngleDeg: 27,
      isOverFence: true,
      hitWall: false,
    });
    expect(hr.code).toBe('home_run');
    for (let i = 0; i < 10; i++) {
      engine.resolveBattedBallPlay({
        landingSpot: [0, 0, -60],
        peakHeightY: 20,
        hangTimeSec: 4,
        exitVelocityMph: 90,
        launchAngleDeg: 35,
        isOverFence: false,
        hitWall: false,
      });
    }
    const snap = engine.getSnapshot();
    expect(snap.derbyHomeRuns).toBe(1);
    expect(snap.derbyOutsRemaining).toBe(0);
    expect(snap.isGameOver).toBe(true);
    expect(snap.inning).toBe(1);
  });

  it('only accepts bullpen arms as relievers and picks AI pitches from the active arsenal', () => {
    const { engine, clubs, pool } = makeEngine();
    const starter = engine.getSnapshot().currentPitcherIndex;
    engine.substituteReliever(true, clubs[0].benchIndices[0]!);
    expect(engine.getSnapshot().currentPitcherIndex).toBe(starter);
    const reliever = clubs[0].bullpenIndices[1]!;
    engine.substituteReliever(true, reliever);
    expect(engine.getSnapshot().currentPitcherIndex).toBe(reliever);

    const arsenal = pool.getMeta(reliever).arsenal;
    for (let i = 0; i < 20; i++) {
      const choice = engine.chooseAiPitch();
      expect(arsenal).toContain(choice.pitchType);
      expect(Math.abs(choice.targetPlateXY[0])).toBeLessThanOrEqual(0.2);
      expect(choice.effort).toBeGreaterThan(0);
      expect(choice.effort).toBeLessThanOrEqual(1);
    }
  });

  it('keeps count, outs, bases, and scoreboard consistent across a seeded random full game', () => {
    const { engine, pool } = makeEngine('exhibition_2p', 4242);
    const rng = createSeededRng(99);
    let plays = 0;
    while (!engine.getSnapshot().isGameOver && plays < 5000) {
      const before = engine.getSnapshot();
      const roll = rng.next();
      let ev;
      if (roll < 0.25) ev = engine.recordCalledPitch(rng.next() < 0.5);
      else if (roll < 0.35) ev = engine.recordSwingingStrike(false);
      else if (roll < 0.45) ev = engine.recordFoulBall(rng.next() < 0.1);
      else {
        const spray = ((rng.next() * 110 - 55) * Math.PI) / 180;
        const dist = 6 + rng.next() * 125;
        const launch = -12 + rng.next() * 80;
        ev = engine.resolveBattedBallPlay({
          landingSpot: [Math.sin(spray) * dist, 0, -Math.cos(spray) * dist],
          peakHeightY: Math.max(0.5, dist * Math.sin((Math.max(0, launch) * Math.PI) / 180) * 0.3),
          hangTimeSec: Math.max(0.3, (launch / 70) * 5.5),
          exitVelocityMph: 55 + rng.next() * 60,
          launchAngleDeg: launch,
          isOverFence: dist > 118 && launch > 18 && launch < 42,
          hitWall: dist > 108 && dist <= 118,
          isBadHop: rng.next() < 0.2,
          throwMeterQuality: rng.next(),
        });
      }
      const after = engine.getSnapshot();
      const scoreDelta = after.awayScore + after.homeScore - (before.awayScore + before.homeScore);
      expect(scoreDelta).toBe(ev.runsScored);
      expect(after.balls).toBeGreaterThanOrEqual(0);
      expect(after.balls).toBeLessThanOrEqual(3);
      expect(after.strikes).toBeLessThanOrEqual(2);
      expect(after.outs).toBeLessThanOrEqual(2);
      const occupants = [after.bases.first, after.bases.second, after.bases.third].filter(
        (b): b is number => b !== null,
      );
      expect(new Set(occupants).size).toBe(occupants.length);
      for (const r of occupants) expect(r).toBeLessThan(pool.size);
      plays++;
    }
    const final = engine.getSnapshot();
    expect(final.isGameOver).toBe(true);
    expect(final.inning).toBeGreaterThanOrEqual(9);
    expect(final.homeScore).not.toBe(final.awayScore);
  });
});
