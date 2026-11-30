import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../src/sim/rng';
import { AthleteRegistration, RosterPool } from '../../src/sim/roster-pool';
import { createDefaultClubs } from '../../src/sim/clubs-data';

const HARRELL: AthleteRegistration = {
  id: 'washita_p1',
  fullName: 'Caleb Harrell',
  jerseyNumber: 34,
  bats: 'R',
  throws: 'R',
  primaryPos: 'P',
  portraitKey: 'caleb_harrell',
  skinToneHex: '#d19c78',
  heightMeters: 1.88,
  ratings: {
    contact: 32,
    power: 28,
    plateVision: 35,
    runSpeed: 48,
    fieldingHands: 62,
    fieldingRange: 58,
    armStrength: 86,
    armAccuracy: 71,
    pitchVelocity: 88,
    pitchBreak: 76,
    pitchControl: 69,
    wealth: 22,
    recklessness: 64,
    fame: 31,
  },
  arsenal: ['four_seam', 'two_seam', 'slider', 'changeup'],
};

describe('Structure-of-Arrays RosterPool & Independent League Clubs', () => {
  it(' produces deterministic sequences from Mulberry32 PRNG', () => {
    const a = createSeededRng(1984);
    const b = createSeededRng(1984);
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });

  it('keeps PRNG output in [0, 1), diverges across seeds, and honours range() bounds', () => {
    const a = createSeededRng(1);
    const b = createSeededRng(2);
    expect(a.next()).not.toEqual(b.next());

    const rng = createSeededRng(7);
    let minU = Infinity;
    let maxU = -Infinity;
    let minR = Infinity;
    let maxR = -Infinity;
    let allGaussiansFinite = true;
    for (let i = 0; i < 2000; i++) {
      const u = rng.next();
      const r = rng.range(-3, 5);
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minR = Math.min(minR, r);
      maxR = Math.max(maxR, r);
      allGaussiansFinite &&= Number.isFinite(rng.gaussian());
    }
    expect(minU).toBeGreaterThanOrEqual(0);
    expect(maxU).toBeLessThan(1);
    expect(minR).toBeGreaterThanOrEqual(-3);
    expect(maxR).toBeLessThan(5);
    expect(allGaussiansFinite).toBe(true);
  });

  it('allocates contiguous typed arrays for 512 athletes and decays pitcher stamina cleanly', () => {
    const pool = new RosterPool(512);
    const idx = pool.registerAthlete(HARRELL);

    expect(pool.stamina[idx]).toBeCloseTo(1.0, 4);
    pool.applyPitchFatigue(idx, 1.0); // high-effort fastball
    expect(pool.stamina[idx]!).toBeLessThan(1.0);
    expect(pool.stamina[idx]!).toBeGreaterThan(0.97);
    expect(pool.pitchesThrown[idx]).toBe(1);
  });

  it('floors stamina at 0.1, caps dirt wear at 1.0, and rejects over-capacity / invalid indices', () => {
    const pool = new RosterPool(1);
    const idx = pool.registerAthlete(HARRELL);
    expect(pool.size).toBe(1);
    expect(pool.contact[idx]).toBe(32);
    expect(pool.getMeta(idx).fullName).toBe('Caleb Harrell');

    for (let i = 0; i < 400; i++) pool.applyPitchFatigue(idx, 1.0);
    expect(pool.stamina[idx]).toBeCloseTo(0.1, 5);
    expect(pool.pitchesThrown[idx]).toBe(400);

    pool.addDirtStain(idx, 0.7);
    pool.addDirtStain(idx, 0.7);
    expect(pool.dirtWear[idx]).toBe(1.0);

    expect(() => pool.registerAthlete(HARRELL)).toThrow(/capacity/);
    expect(() => pool.getMeta(5)).toThrow(/Invalid athlete index/);
  });

  it('populates two 15-man independent clubs (30 normal-height athletes, 9 starters + 6 bullpen/bench each)', () => {
    const { pool, clubs } = createDefaultClubs();
    expect(clubs).toHaveLength(2);
    expect(clubs[0]!.rosterIndices).toHaveLength(15);
    expect(clubs[1]!.rosterIndices).toHaveLength(15);
    expect(clubs[0]!.battingOrderIndices).toHaveLength(9);
    for (const club of clubs) {
      for (const idx of club.rosterIndices) {
        const meta = pool.getMeta(idx);
        expect(meta.heightMeters).toBeGreaterThanOrEqual(1.78);
        expect(meta.heightMeters).toBeLessThanOrEqual(1.95);
      }
    }
  });

  it('fills all nine defensive positions from the starters with a pitcher who has an arsenal', () => {
    const { pool, clubs } = createDefaultClubs();
    expect(pool.size).toBe(30);
    const positions = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const;
    for (const club of clubs) {
      expect(club.bullpenIndices).toHaveLength(3);
      expect(club.benchIndices).toHaveLength(3);
      for (const pos of positions) {
        const idx = club.fieldAlignment[pos];
        expect(club.battingOrderIndices).toContain(idx);
        expect(pool.getMeta(idx).primaryPos).toBe(pos);
      }
      expect(pool.getMeta(club.fieldAlignment.P).arsenal.length).toBeGreaterThanOrEqual(3);
      for (const reliever of club.bullpenIndices) {
        expect(pool.getMeta(reliever).primaryPos).toBe('P');
      }
    }
    const ids = new Set(clubs.flatMap((c) => c.rosterIndices.map((i) => pool.getMeta(i).id)));
    expect(ids.size).toBe(30);
  });
});
