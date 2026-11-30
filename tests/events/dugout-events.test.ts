import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DUGOUT_DILEMMAS,
  hiddenSuccessChance,
  resolveDugoutChoice,
  type HiddenStat,
} from '../../src/events/dugout-events';
import { FieldAudioEngine } from '../../src/events/field-audio';
import { formatHankMercerCall } from '../../src/events/hank-mercer-booth';
import { createDefaultClubs } from '../../src/sim/clubs-data';
import { createSeededRng } from '../../src/sim/rng';
import type { PlayOutcomeCode, PlayOutcomeEvent } from '../../src/sim/rules-engine';

const HIDDEN_STATS: readonly HiddenStat[] = ['stamina', 'recklessness', 'wealth', 'fame'];

// [low, high] bounds the clubhouse engine clamps each stat into
const STAT_EXTREMES: Record<HiddenStat, readonly [number, number]> = {
  stamina: [0.1, 1.0],
  recklessness: [15, 99],
  wealth: [15, 99],
  fame: [15, 99],
};

describe('Hank Mercer Minor-League Booth & Gritty 3-Choice Dugout Event Engine', () => {
  it('enforces >= 3 distinct choices per dugout dilemma and resolves hidden probability outcomes cleanly', () => {
    expect(DUGOUT_DILEMMAS.length).toBeGreaterThanOrEqual(6);
    for (const dilemma of DUGOUT_DILEMMAS) {
      expect(dilemma.choices.length).toBeGreaterThanOrEqual(3);
    }

    const { pool, clubs } = createDefaultClubs();
    const pitcherIdx = clubs[0].fieldAlignment.P;
    const rng = createSeededRng(5150);
    const outcome = resolveDugoutChoice(DUGOUT_DILEMMAS[0]!, 0, pitcherIdx, pool, rng);
    expect(outcome.narrativeResult.length).toBeGreaterThan(15);
    expect(pool.stamina[pitcherIdx]).toBeGreaterThanOrEqual(0.1);
    expect(pool.stamina[pitcherIdx]).toBeLessThanOrEqual(1.0);
  });

  it('produces grounded, atmospheric Hank Mercer commentary reactive to red-clay errors and tin-wall hits', () => {
    const { pool, clubs } = createDefaultClubs();
    const batterIdx = clubs[0].battingOrderIndices[0]!;
    const pitcherIdx = clubs[1].fieldAlignment.P;

    const bootCall = formatHankMercerCall(
      {
        code: 'booted_error',
        runsScored: 0,
        outsRecorded: 0,
        batterIndex: batterIdx,
        pitcherIndex: pitcherIdx,
        fielderPos: 'SS',
        description: 'Booted at short.',
      },
      pool,
    );
    expect(bootCall).toContain('Hank Mercer:');
    expect(bootCall.toLowerCase()).toMatch(/clay|hop|short|leather/);
  });
});

describe('Dugout dilemma content', () => {
  it('ships unique dilemmas whose choices are genuinely distinct and never print their odds', () => {
    const ids = DUGOUT_DILEMMAS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const dilemma of DUGOUT_DILEMMAS) {
      const labels = dilemma.choices.map((c) => c.label.trim().toLowerCase());
      expect(new Set(labels).size).toBe(dilemma.choices.length);

      // A real dilemma offers different kinds of risk, not three flavors of the same bet
      const tags = new Set(dilemma.choices.map((c) => c.riskTag));
      expect(tags.size).toBeGreaterThanOrEqual(3);

      for (const choice of dilemma.choices) {
        expect(choice.label).not.toMatch(/\d+\s*%/);
      }
    }
  });

  it('covers boosters, greenies/cortisone, public scandal, and pitching through injury for scouts', () => {
    const corpus = DUGOUT_DILEMMAS.map((d) =>
      [d.title, d.situation, ...d.choices.map((c) => c.label)].join(' '),
    )
      .join(' ')
      .toLowerCase();
    expect(corpus).toMatch(/booster/);
    expect(corpus).toMatch(/envelope|cash/);
    expect(corpus).toMatch(/greenies/);
    expect(corpus).toMatch(/cortisone/);
    expect(corpus).toMatch(/scout/);
    expect(corpus).toMatch(/clip|video|scandal|headline/);

    const substanceChoices = DUGOUT_DILEMMAS.flatMap((d) => d.choices).filter(
      (c) => c.riskTag === 'substance',
    );
    expect(substanceChoices.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Hidden probability checks', () => {
  it('ties every choice to at least one hidden stat and keeps odds inside 5%-95% at any extreme', () => {
    const { pool, clubs } = createDefaultClubs();
    const idx = clubs[0].fieldAlignment.P;

    for (const choice of DUGOUT_DILEMMAS.flatMap((d) => d.choices)) {
      expect(Object.keys(choice.check.weights).length).toBeGreaterThanOrEqual(1);

      for (let mask = 0; mask < 16; mask++) {
        HIDDEN_STATS.forEach((stat, bit) => {
          const [low, high] = STAT_EXTREMES[stat];
          pool[stat][idx] = mask & (1 << bit) ? high : low;
        });
        const chance = hiddenSuccessChance(choice, idx, pool);
        expect(chance).toBeGreaterThanOrEqual(0.05);
        expect(chance).toBeLessThanOrEqual(0.95);
      }
    }
  });

  it.each(HIDDEN_STATS)('lets %s move the odds by >= 10 points in at least two different dilemmas', (stat) => {
    const { pool, clubs } = createDefaultClubs();
    const idx = clubs[0].fieldAlignment.P;
    const [low, high] = STAT_EXTREMES[stat];

    const dilemmasSwayed = DUGOUT_DILEMMAS.filter((dilemma) =>
      dilemma.choices.some((choice) => {
        pool[stat][idx] = low;
        const atLow = hiddenSuccessChance(choice, idx, pool);
        pool[stat][idx] = high;
        const atHigh = hiddenSuccessChance(choice, idx, pool);
        return Math.abs(atHigh - atLow) >= 0.1;
      }),
    );
    expect(dilemmasSwayed.length).toBeGreaterThanOrEqual(2);
  });

  it('rolls outcomes at the advertised hidden odds', () => {
    const { pool, clubs } = createDefaultClubs();
    const idx = clubs[0].fieldAlignment.P;
    const choice = DUGOUT_DILEMMAS[0]!.choices[0];
    const chance = hiddenSuccessChance(choice, idx, pool);

    const rng = createSeededRng(77);
    const draws = 3000;
    let wins = 0;
    for (let i = 0; i < draws; i++) {
      if (choice.resolve(idx, pool, rng).succeeded) wins++;
    }
    expect(Math.abs(wins / draws - chance)).toBeLessThan(0.04);
  });

  it('actually reads athlete stamina when rolling (a gassed arm fails the scout gamble more often)', () => {
    const { pool, clubs } = createDefaultClubs();
    const idx = clubs[0].fieldAlignment.P;
    const gamble = DUGOUT_DILEMMAS[0]!.choices[0];

    const winRate = (stamina: number): number => {
      pool.stamina[idx] = stamina;
      const rng = createSeededRng(404);
      let wins = 0;
      for (let i = 0; i < 1500; i++) if (gamble.resolve(idx, pool, rng).succeeded) wins++;
      return wins / 1500;
    };
    expect(winRate(1.0) - winRate(0.1)).toBeGreaterThan(0.25);
  });

  it('spends exactly one RNG draw per resolution so seeded replays stay in lockstep', () => {
    const { pool, clubs } = createDefaultClubs();
    const idx = clubs[0].fieldAlignment.P;

    for (const choice of DUGOUT_DILEMMAS.flatMap((d) => d.choices)) {
      const used = createSeededRng(99);
      const reference = createSeededRng(99);
      choice.resolve(idx, pool, used);
      reference.next();
      expect(used.next()).toBe(reference.next());
    }
  });

  it('is deterministic for a given seed', () => {
    const run = (): unknown => {
      const { pool, clubs } = createDefaultClubs();
      return resolveDugoutChoice(
        DUGOUT_DILEMMAS[1]!,
        0,
        clubs[0].battingOrderIndices[3]!,
        pool,
        createSeededRng(31337),
      );
    };
    expect(run()).toEqual(run());
  });
});

describe('resolveDugoutChoice stat application', () => {
  it('applies the returned deltas to the athlete and to nobody else', () => {
    for (const dilemma of DUGOUT_DILEMMAS) {
      dilemma.choices.forEach((_choice, choiceIdx) => {
        const { pool, clubs } = createDefaultClubs();
        const idx = clubs[0].battingOrderIndices[3]!;
        const bystander = clubs[1].battingOrderIndices[3]!;
        const snapshot = (i: number): number[] => [
          pool.stamina[i]!,
          pool.pitchControl[i]!,
          pool.power[i]!,
          pool.wealth[i]!,
          pool.recklessness[i]!,
          pool.fame[i]!,
        ];
        const before = snapshot(idx);
        const bystanderBefore = snapshot(bystander);

        const res = resolveDugoutChoice(dilemma, choiceIdx, idx, pool, createSeededRng(8 + choiceIdx));

        const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
        expect(pool.stamina[idx]).toBeCloseTo(clamp(before[0]! + res.staminaDelta, 0.1, 1), 5);
        expect(pool.pitchControl[idx]).toBeCloseTo(clamp(before[1]! + res.controlDelta, 15, 99), 5);
        expect(pool.power[idx]).toBeCloseTo(clamp(before[2]! + res.powerDelta, 15, 99), 5);
        expect(pool.wealth[idx]).toBeCloseTo(clamp(before[3]! + res.wealthDelta, 15, 99), 5);
        expect(pool.recklessness[idx]).toBeCloseTo(clamp(before[4]! + res.recklessnessDelta, 15, 99), 5);
        expect(pool.fame[idx]).toBeCloseTo(clamp(before[5]! + res.fameDelta, 15, 99), 5);
        expect(snapshot(bystander)).toEqual(bystanderBefore);
        expect(res.narrativeResult.length).toBeGreaterThan(15);
        expect(typeof res.succeeded).toBe('boolean');
      });
    }
  });

  it('never pushes stamina or ratings out of range, even from the extremes', () => {
    for (const start of ['low', 'high'] as const) {
      for (const dilemma of DUGOUT_DILEMMAS) {
        dilemma.choices.forEach((_choice, choiceIdx) => {
          for (let seed = 1; seed <= 12; seed++) {
            const { pool, clubs } = createDefaultClubs();
            const idx = clubs[0].fieldAlignment.P;
            const pick = (stat: HiddenStat): number => STAT_EXTREMES[stat][start === 'low' ? 0 : 1];
            pool.stamina[idx] = pick('stamina');
            pool.recklessness[idx] = pick('recklessness');
            pool.wealth[idx] = pick('wealth');
            pool.fame[idx] = pick('fame');
            pool.power[idx] = start === 'low' ? 15 : 99;
            pool.pitchControl[idx] = start === 'low' ? 15 : 99;

            resolveDugoutChoice(dilemma, choiceIdx, idx, pool, createSeededRng(seed));

            expect(pool.stamina[idx]).toBeGreaterThanOrEqual(0.1);
            expect(pool.stamina[idx]).toBeLessThanOrEqual(1.0);
            for (const rating of [pool.pitchControl, pool.power, pool.wealth, pool.recklessness, pool.fame]) {
              expect(rating[idx]).toBeGreaterThanOrEqual(15);
              expect(rating[idx]).toBeLessThanOrEqual(99);
            }
          }
        });
      }
    }
  });

  it('falls back to a disciplined choice, never a substance or scandal one, on a bad choice index', () => {
    for (const dilemma of DUGOUT_DILEMMAS) {
      const safe = dilemma.choices.find((c) => c.riskTag === 'discipline')!;
      for (const badIndex of [-1, 99, Number.NaN, 1.5]) {
        const { pool, clubs } = createDefaultClubs();
        const idx = clubs[0].fieldAlignment.P;
        const expected = safe.resolve(idx, pool, createSeededRng(12));
        const actual = resolveDugoutChoice(dilemma, badIndex, idx, pool, createSeededRng(12));
        expect(actual).toEqual(expected);
      }
    }
  });
});

describe('Booth & dugout stay decoupled from sim physics', () => {
  it('imports sim/render/ui modules in src/events as types only', () => {
    const dir = fileURLToPath(new URL('../../src/events/', import.meta.url));
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
    expect(files).toEqual(
      expect.arrayContaining(['dugout-events.ts', 'field-audio.ts', 'hank-mercer-booth.ts']),
    );

    const runtimeImport = /^import\s+(?!type\b)[^;]*?from\s+['"]\.\.\/(sim|render|ui)\//m;
    for (const file of files) {
      expect(readFileSync(`${dir}${file}`, 'utf8'), `${file} must use import type`).not.toMatch(runtimeImport);
    }
  });
});

const ALL_PLAY_CODES: Record<PlayOutcomeCode, true> = {
  called_strike: true,
  swinging_strike: true,
  ball: true,
  foul_ball: true,
  walk: true,
  strikeout_looking: true,
  strikeout_swinging: true,
  infield_fly_out: true,
  fly_out: true,
  ground_out: true,
  double_play: true,
  single: true,
  bad_hop_single: true,
  booted_error: true,
  wild_throw_error: true,
  double: true,
  tin_wall_double: true,
  triple: true,
  home_run: true,
};

describe('Hank Mercer booth calls', () => {
  const { pool, clubs } = createDefaultClubs();
  const batterIndex = clubs[0].battingOrderIndices[0]!;
  const pitcherIndex = clubs[1].fieldAlignment.P;
  const batter = pool.getMeta(batterIndex).fullName;
  const batterLast = batter.split(' ').pop()!;

  const makeEvent = (code: PlayOutcomeCode, over: Partial<PlayOutcomeEvent> = {}): PlayOutcomeEvent => ({
    code,
    runsScored: 0,
    outsRecorded: 0,
    batterIndex,
    pitcherIndex,
    description: 'Generic play description.',
    ...over,
  });

  it.each(Object.keys(ALL_PLAY_CODES) as PlayOutcomeCode[])(
    'has a clean, spoken-style call for %s without placeholders or assumed pronouns',
    (code) => {
      const call = formatHankMercerCall(makeEvent(code), pool);
      expect(call.startsWith('Hank Mercer: ')).toBe(true);
      expect(call.length).toBeGreaterThan(30);
      expect(call).not.toMatch(/undefined|NaN|null|\[object/);
      expect(call).not.toMatch(/\b(he|his|him|himself|she|her|hers|herself)\b/i);
    },
  );

  it('does not mutate the outcome event it narrates', () => {
    const frozen = Object.freeze(makeEvent('home_run', { distanceFeet: 402 }));
    expect(() => formatHankMercerCall(frozen, pool)).not.toThrow();
  });

  it('reports the real distance on a homer and never invents one', () => {
    const measured = formatHankMercerCall(makeEvent('home_run', { distanceFeet: 411.6 }), pool);
    expect(measured).toContain('412 feet');
    expect(measured).toContain(batterLast);

    const unmeasured = formatHankMercerCall(makeEvent('home_run'), pool);
    expect(unmeasured).not.toMatch(/\d{3} feet/);
  });

  it('speaks fielder positions like a broadcaster instead of leaking position codes', () => {
    const short = formatHankMercerCall(makeEvent('booted_error', { fielderPos: 'SS' }), pool);
    expect(short).toMatch(/at short/);
    expect(short).not.toMatch(/\bSS\b/);

    const unknown = formatHankMercerCall(makeEvent('bad_hop_single'), pool);
    expect(unknown).not.toMatch(/undefined/);
    expect(unknown.toLowerCase()).toMatch(/clay|infield/);
  });

  it('keeps the tin-wall call on the corrugated tin', () => {
    expect(formatHankMercerCall(makeEvent('tin_wall_double'), pool).toLowerCase()).toContain('tin');
  });
});

interface FakeParam {
  setValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
}
interface FakeNode {
  connect: ReturnType<typeof vi.fn>;
}
interface FakeOsc extends FakeNode {
  type: string;
  frequency: FakeParam;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}
interface FakeGain extends FakeNode {
  gain: FakeParam;
}

const makeParam = (): FakeParam => ({ setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });

function installFakeAudio(initialState: 'running' | 'suspended' = 'running') {
  const oscillators: FakeOsc[] = [];
  const gains: FakeGain[] = [];
  const contexts: FakeAudioContext[] = [];

  class FakeAudioContext {
    state = initialState;
    currentTime = 2.5;
    destination = { id: 'destination' };
    resume = vi.fn(async () => {});
    constructor() {
      contexts.push(this);
    }
    createOscillator(): FakeOsc {
      const osc: FakeOsc = {
        type: 'sine',
        frequency: makeParam(),
        start: vi.fn(),
        stop: vi.fn(),
        connect: vi.fn((node: unknown) => node),
      };
      oscillators.push(osc);
      return osc;
    }
    createGain(): FakeGain {
      const gain: FakeGain = { gain: makeParam(), connect: vi.fn((node: unknown) => node) };
      gains.push(gain);
      return gain;
    }
  }

  vi.stubGlobal('window', { AudioContext: FakeAudioContext });
  return { oscillators, gains, contexts };
}

describe('FieldAudioEngine', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is a silent no-op outside a browser (no window, no AudioContext)', () => {
    const engine = new FieldAudioEngine();
    expect(() => {
      engine.playWoodBatCrack(104);
      engine.playMittPop();
      engine.playTinWallBang();
      engine.speakBoothLine('Hank Mercer: Nobody home.');
    }).not.toThrow();

    vi.stubGlobal('window', {});
    expect(() => engine.playMittPop()).not.toThrow();
  });

  it('wires oscillator -> gain -> destination and schedules start/stop for every field sound', () => {
    const { oscillators, gains, contexts } = installFakeAudio();
    const engine = new FieldAudioEngine();

    engine.playWoodBatCrack(98);
    engine.playMittPop();
    engine.playTinWallBang();

    expect(contexts).toHaveLength(1);
    expect(oscillators).toHaveLength(3);
    expect(oscillators.map((o) => o.type)).toEqual(['triangle', 'sine', 'sawtooth']);
    oscillators.forEach((osc, i) => {
      expect(osc.connect).toHaveBeenCalledWith(gains[i]);
      expect(gains[i]!.connect).toHaveBeenCalledWith(contexts[0]!.destination);
      expect(osc.start).toHaveBeenCalledWith(2.5);
      const stopAt = osc.stop.mock.calls[0]![0] as number;
      expect(stopAt).toBeGreaterThan(2.5);
      expect(stopAt).toBeLessThan(3.0);
    });
  });

  it('pitches the bat crack up with exit velocity but clamps nonsense inputs', () => {
    const { oscillators } = installFakeAudio();
    const engine = new FieldAudioEngine();
    const crackPitch = (mph: number): number => {
      engine.playWoodBatCrack(mph);
      return oscillators.at(-1)!.frequency.setValueAtTime.mock.calls[0]![0] as number;
    };

    expect(crackPitch(110)).toBeGreaterThan(crackPitch(80));
    expect(crackPitch(20)).toBe(720);
    expect(crackPitch(Number.NaN)).toBe(720);
    expect(crackPitch(500)).toBe(1200);
  });

  it('resumes a suspended context (autoplay policy) and reuses one context', () => {
    const { contexts } = installFakeAudio('suspended');
    const engine = new FieldAudioEngine();
    engine.playMittPop();
    engine.playMittPop();
    expect(contexts).toHaveLength(1);
    expect(contexts[0]!.resume).toHaveBeenCalled();
  });

  it('speaks the booth line without the speaker tag, cancelling any line still being read', () => {
    const order: string[] = [];
    const spoken: Array<{ text: string }> = [];
    class FakeUtterance {
      pitch = 1;
      rate = 1;
      volume = 1;
      constructor(public text: string) {}
    }
    vi.stubGlobal('window', {
      speechSynthesis: {
        cancel: vi.fn(() => order.push('cancel')),
        speak: vi.fn((u: { text: string }) => {
          order.push('speak');
          spoken.push(u);
        }),
      },
    });
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);

    new FieldAudioEngine().speakBoothLine('Hank Mercer: Foul ball into the cheap seats.');
    expect(order).toEqual(['cancel', 'speak']);
    expect(spoken[0]!.text).toBe('Foul ball into the cheap seats.');
  });
});
