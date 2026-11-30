import { RosterPool, type AthleteRegistration, type FieldPosition, type PitchType } from './roster-pool';

export interface ClubDefinition {
  id: 'washita_redhawks' | 'ironworks_railmen';
  city: string;
  nickname: string;
  abbreviation: string;
  primaryHex: string;
  secondaryHex: string;
  jerseyBaseHex: string;
  rosterIndices: number[];
  battingOrderIndices: number[];
  fieldAlignment: Record<FieldPosition, number>;
  bullpenIndices: number[];
  benchIndices: number[];
}

const SKIN_TONES = ['#e4b696', '#d19c78', '#b87d56', '#8d5838', '#5e3823', '#ecc4a8'] as const;

interface RawPlayerSeed {
  name: string;
  num: number;
  pos: FieldPosition;
  bats: 'R' | 'L' | 'S';
  throws: 'R' | 'L';
  ht: number;
  con: number;
  pow: number;
  vis: number;
  spd: number;
  hnd: number;
  rng: number;
  arm: number;
  acc: number;
  vel: number;
  brk: number;
  ctl: number;
  arsenal: readonly PitchType[];
}

const WASHITA_SEEDS: readonly RawPlayerSeed[] = [
  { name: 'Tommy Vance', num: 7, pos: 'CF', bats: 'L', throws: 'R', ht: 1.82, con: 74, pow: 48, vis: 71, spd: 84, hnd: 72, rng: 80, arm: 68, acc: 66, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Mateo Delgado', num: 12, pos: 'SS', bats: 'S', throws: 'R', ht: 1.80, con: 71, pow: 44, vis: 68, spd: 76, hnd: 67, rng: 75, arm: 77, acc: 64, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Boone Callahan', num: 25, pos: '1B', bats: 'L', throws: 'L', ht: 1.92, con: 66, pow: 83, vis: 58, spd: 42, hnd: 59, rng: 47, arm: 56, acc: 61, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Darius Mercer', num: 29, pos: 'RF', bats: 'R', throws: 'R', ht: 1.89, con: 63, pow: 79, vis: 54, spd: 67, hnd: 61, rng: 65, arm: 85, acc: 62, vel: 48, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Cole Pruitt', num: 16, pos: '3B', bats: 'R', throws: 'R', ht: 1.85, con: 65, pow: 71, vis: 60, spd: 55, hnd: 58, rng: 60, arm: 81, acc: 59, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Raymundo Soto', num: 21, pos: 'C', bats: 'R', throws: 'R', ht: 1.83, con: 62, pow: 64, vis: 66, spd: 39, hnd: 76, rng: 52, arm: 79, acc: 75, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Garrett Hollis', num: 9, pos: 'LF', bats: 'L', throws: 'L', ht: 1.84, con: 64, pow: 61, vis: 59, spd: 69, hnd: 56, rng: 63, arm: 60, acc: 58, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Jun-Ho Park', num: 4, pos: '2B', bats: 'L', throws: 'R', ht: 1.79, con: 70, pow: 39, vis: 74, spd: 73, hnd: 74, rng: 72, arm: 61, acc: 73, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Caleb Harrell', num: 34, pos: 'P', bats: 'R', throws: 'R', ht: 1.88, con: 28, pow: 24, vis: 31, spd: 46, hnd: 60, rng: 56, arm: 84, acc: 68, vel: 86, brk: 74, ctl: 67, arsenal: ['four_seam', 'two_seam', 'slider', 'changeup'] },
  { name: 'Hector Villalobos', num: 41, pos: 'P', bats: 'L', throws: 'L', ht: 1.86, con: 25, pow: 20, vis: 28, spd: 44, hnd: 58, rng: 55, arm: 80, acc: 65, vel: 81, brk: 82, ctl: 64, arsenal: ['two_seam', 'curveball', 'changeup', 'slider'] },
  { name: 'Travis McBride', num: 52, pos: 'P', bats: 'R', throws: 'R', ht: 1.91, con: 22, pow: 25, vis: 24, spd: 42, hnd: 52, rng: 50, arm: 90, acc: 57, vel: 92, brk: 78, ctl: 55, arsenal: ['four_seam', 'slider', 'curveball'] },
  { name: 'Nolan Greer', num: 38, pos: 'P', bats: 'R', throws: 'R', ht: 1.85, con: 26, pow: 22, vis: 29, spd: 45, hnd: 61, rng: 57, arm: 76, acc: 72, vel: 77, brk: 71, ctl: 74, arsenal: ['two_seam', 'changeup', 'curveball'] },
  { name: 'Wade Stinson', num: 14, pos: 'C', bats: 'R', throws: 'R', ht: 1.84, con: 55, pow: 58, vis: 52, spd: 41, hnd: 70, rng: 50, arm: 73, acc: 70, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Devon Ketchum', num: 3, pos: 'SS', bats: 'R', throws: 'R', ht: 1.81, con: 59, pow: 42, vis: 61, spd: 78, hnd: 68, rng: 71, arm: 70, acc: 66, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Lyle Tatum', num: 31, pos: 'LF', bats: 'L', throws: 'R', ht: 1.87, con: 57, pow: 74, vis: 49, spd: 58, hnd: 53, rng: 55, arm: 69, acc: 56, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
];

const IRONWORKS_SEEDS: readonly RawPlayerSeed[] = [
  { name: 'Marcus Bell', num: 2, pos: '2B', bats: 'S', throws: 'R', ht: 1.80, con: 73, pow: 45, vis: 72, spd: 82, hnd: 71, rng: 77, arm: 64, acc: 70, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Roman Kowalski', num: 18, pos: 'LF', bats: 'R', throws: 'R', ht: 1.88, con: 69, pow: 76, vis: 63, spd: 64, hnd: 59, rng: 62, arm: 74, acc: 63, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Javier Morales', num: 27, pos: '3B', bats: 'R', throws: 'R', ht: 1.86, con: 68, pow: 81, vis: 57, spd: 54, hnd: 63, rng: 61, arm: 83, acc: 61, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Gideon Cross', num: 44, pos: '1B', bats: 'L', throws: 'L', ht: 1.93, con: 61, pow: 86, vis: 55, spd: 38, hnd: 57, rng: 45, arm: 58, acc: 60, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Kendrick Sims', num: 11, pos: 'CF', bats: 'L', throws: 'L', ht: 1.83, con: 66, pow: 56, vis: 64, spd: 86, hnd: 75, rng: 83, arm: 71, acc: 67, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Sal Lombardo', num: 8, pos: 'C', bats: 'R', throws: 'R', ht: 1.82, con: 64, pow: 62, vis: 68, spd: 40, hnd: 78, rng: 54, arm: 76, acc: 77, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Eliot Vance', num: 19, pos: 'RF', bats: 'L', throws: 'R', ht: 1.87, con: 63, pow: 68, vis: 58, spd: 66, hnd: 62, rng: 64, arm: 82, acc: 65, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Luis Navarro', num: 6, pos: 'SS', bats: 'R', throws: 'R', ht: 1.79, con: 67, pow: 41, vis: 69, spd: 75, hnd: 73, rng: 78, arm: 78, acc: 69, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Wyatt Odom', num: 36, pos: 'P', bats: 'R', throws: 'R', ht: 1.90, con: 26, pow: 24, vis: 29, spd: 45, hnd: 58, rng: 55, arm: 85, acc: 69, vel: 85, brk: 79, ctl: 68, arsenal: ['four_seam', 'curveball', 'slider', 'changeup'] },
  { name: 'Dante Rios', num: 47, pos: 'P', bats: 'R', throws: 'R', ht: 1.84, con: 24, pow: 20, vis: 27, spd: 48, hnd: 60, rng: 58, arm: 88, acc: 60, vel: 90, brk: 76, ctl: 59, arsenal: ['four_seam', 'two_seam', 'slider'] },
  { name: 'Owen Halvorsen', num: 33, pos: 'P', bats: 'L', throws: 'L', ht: 1.89, con: 27, pow: 22, vis: 30, spd: 43, hnd: 62, rng: 56, arm: 78, acc: 71, vel: 79, brk: 80, ctl: 72, arsenal: ['two_seam', 'curveball', 'changeup'] },
  { name: 'Brady Sullins', num: 55, pos: 'P', bats: 'R', throws: 'R', ht: 1.86, con: 23, pow: 21, vis: 26, spd: 44, hnd: 55, rng: 52, arm: 83, acc: 64, vel: 84, brk: 73, ctl: 65, arsenal: ['four_seam', 'slider', 'changeup'] },
  { name: 'Mitch Carver', num: 22, pos: 'C', bats: 'L', throws: 'R', ht: 1.85, con: 56, pow: 60, vis: 54, spd: 41, hnd: 71, rng: 51, arm: 72, acc: 71, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Trey Gentry', num: 15, pos: '3B', bats: 'R', throws: 'R', ht: 1.83, con: 60, pow: 55, vis: 59, spd: 68, hnd: 66, rng: 67, arm: 74, acc: 65, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
  { name: 'Andre Baptiste', num: 24, pos: 'RF', bats: 'R', throws: 'R', ht: 1.88, con: 58, pow: 73, vis: 50, spd: 71, hnd: 58, rng: 65, arm: 80, acc: 58, vel: 45, brk: 30, ctl: 35, arsenal: ['four_seam'] },
];

function buildClub(
  pool: RosterPool,
  id: ClubDefinition['id'],
  city: string,
  nickname: string,
  abbreviation: string,
  primaryHex: string,
  secondaryHex: string,
  jerseyBaseHex: string,
  seeds: readonly RawPlayerSeed[],
): ClubDefinition {
  const rosterIndices: number[] = [];
  seeds.forEach((s, idx) => {
    const cleanName = s.name.trim().replace(/^[a-z]/, (c) => c.toUpperCase());
    const portraitKey = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const reg: AthleteRegistration = {
      id: `${id}_${portraitKey}`,
      fullName: cleanName,
      jerseyNumber: s.num,
      bats: s.bats,
      throws: s.throws,
      primaryPos: s.pos,
      portraitKey,
      skinToneHex: SKIN_TONES[idx % SKIN_TONES.length] ?? '#d19c78',
      heightMeters: s.ht,
      ratings: {
        contact: s.con,
        power: s.pow,
        plateVision: s.vis,
        runSpeed: s.spd,
        fieldingHands: s.hnd,
        fieldingRange: s.rng,
        armStrength: s.arm,
        armAccuracy: s.acc,
        pitchVelocity: s.vel,
        pitchBreak: s.brk,
        pitchControl: s.ctl,
        wealth: 18 + ((idx * 13) % 45),
        recklessness: 25 + ((idx * 19) % 60),
        fame: 15 + ((idx * 11) % 50),
      },
      arsenal: s.arsenal,
    };
    rosterIndices.push(pool.registerAthlete(reg));
  });

  const starters = rosterIndices.slice(0, 9);
  const starterAt = (pos: FieldPosition): number => {
    const pIdx = starters.find((s) => pool.getMeta(s).primaryPos === pos);
    if (pIdx === undefined) throw new Error(`${id} starting nine has no ${pos}`);
    return pIdx;
  };
  // Explicit literal: the compiler proves all 9 positions are present, no cast needed
  const fieldAlignment: Record<FieldPosition, number> = {
    P: starterAt('P'),
    C: starterAt('C'),
    '1B': starterAt('1B'),
    '2B': starterAt('2B'),
    '3B': starterAt('3B'),
    SS: starterAt('SS'),
    LF: starterAt('LF'),
    CF: starterAt('CF'),
    RF: starterAt('RF'),
  };

  return {
    id,
    city,
    nickname,
    abbreviation,
    primaryHex,
    secondaryHex,
    jerseyBaseHex,
    rosterIndices,
    battingOrderIndices: starters,
    fieldAlignment,
    bullpenIndices: rosterIndices.slice(9, 12),
    benchIndices: rosterIndices.slice(12, 15),
  };
}

export function createDefaultClubs(): { pool: RosterPool; clubs: [ClubDefinition, ClubDefinition] } {
  const pool = new RosterPool(512);
  const washita = buildClub(
    pool,
    'washita_redhawks',
    'Washita',
    'RedHawks',
    'WSH',
    '#8c2318',
    '#d9a441',
    '#f2ede2',
    WASHITA_SEEDS,
  );
  const ironworks = buildClub(
    pool,
    'ironworks_railmen',
    'Ironworks',
    'Railmen',
    'IRN',
    '#1f3247',
    '#c45a28',
    '#d8dce0',
    IRONWORKS_SEEDS,
  );
  return { pool, clubs: [washita, ironworks] };
}
