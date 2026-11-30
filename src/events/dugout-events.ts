import type { SeededRng } from '../sim/rng';
import type { RosterPool } from '../sim/roster-pool';

export type RiskTag = 'grit' | 'substance' | 'scandal' | 'discipline';

/** The four clubhouse stats that quietly bend every dugout gamble. Never shown in the HUD. */
export type HiddenStat = 'stamina' | 'recklessness' | 'wealth' | 'fame';

export interface HiddenCheck {
  /** Odds the gamble pays off for an athlete sitting at the 0.5 pivot on every weighted stat. */
  base: number;
  /** Signed odds swing per stat: odds += weight * (stat01 - 0.5). Negative weights punish a high stat. */
  weights: Readonly<Partial<Record<HiddenStat, number>>>;
}

export interface DugoutResolution {
  narrativeResult: string;
  succeeded: boolean;
  staminaDelta: number;
  controlDelta: number;
  powerDelta: number;
  wealthDelta: number;
  recklessnessDelta: number;
  fameDelta: number;
}

export interface DugoutChoice {
  label: string;
  riskTag: RiskTag;
  check: HiddenCheck;
  /** Pure: rolls the hidden check with exactly one rng draw and reports the outcome; mutates nothing. */
  resolve(athleteIdx: number, pool: RosterPool, rng: SeededRng): DugoutResolution;
}

export interface DugoutDilemma {
  id: string;
  title: string;
  situation: string;
  choices: readonly [DugoutChoice, DugoutChoice, DugoutChoice, ...DugoutChoice[]];
}

const MIN_CHANCE = 0.05;
const MAX_CHANCE = 0.95;
const STAT_PIVOT = 0.5;
const STAMINA_FLOOR = 0.1;
const RATING_FLOOR = 15;
const RATING_CEIL = 99;

function clampRating(v: number): number {
  return Math.max(RATING_FLOOR, Math.min(RATING_CEIL, v));
}

/** Normalizes a pool stat onto 0..1 (stamina is stored 0..1, the clubhouse ratings 0..99). */
function statUnit(stat: HiddenStat, idx: number, pool: RosterPool): number {
  switch (stat) {
    case 'stamina':
      return pool.stamina[idx] ?? 1;
    case 'recklessness':
      return (pool.recklessness[idx] ?? 40) / 100;
    case 'wealth':
      return (pool.wealth[idx] ?? 25) / 100;
    case 'fame':
      return (pool.fame[idx] ?? 25) / 100;
  }
}

/** Odds that the gamble pays off for this athlete right now, always kept inside 5%..95%. */
export function hiddenSuccessChance(choice: DugoutChoice, athleteIdx: number, pool: RosterPool): number {
  const { base, weights } = choice.check;
  let chance = base;
  for (const stat of Object.keys(weights) as HiddenStat[]) {
    chance += (weights[stat] ?? 0) * (statUnit(stat, athleteIdx, pool) - STAT_PIVOT);
  }
  return Math.max(MIN_CHANCE, Math.min(MAX_CHANCE, chance));
}

interface Deltas {
  stamina?: number;
  control?: number;
  power?: number;
  wealth?: number;
  reckless?: number;
  fame?: number;
}

type Outcome = Omit<DugoutResolution, 'succeeded'>;

function outcome(narrativeResult: string, d: Deltas): Outcome {
  return {
    narrativeResult,
    staminaDelta: d.stamina ?? 0,
    controlDelta: d.control ?? 0,
    powerDelta: d.power ?? 0,
    wealthDelta: d.wealth ?? 0,
    recklessnessDelta: d.reckless ?? 0,
    fameDelta: d.fame ?? 0,
  };
}

interface GambleSpec {
  label: string;
  riskTag: RiskTag;
  base: number;
  weights: HiddenCheck['weights'];
  win: Outcome;
  lose: Outcome;
}

function gamble(spec: GambleSpec): DugoutChoice {
  const choice: DugoutChoice = {
    label: spec.label,
    riskTag: spec.riskTag,
    check: { base: spec.base, weights: spec.weights },
    resolve: (athleteIdx, pool, rng) => {
      const succeeded = rng.next() < hiddenSuccessChance(choice, athleteIdx, pool);
      return { ...(succeeded ? spec.win : spec.lose), succeeded };
    },
  };
  return choice;
}

// "You" is whichever athlete the caller hands to resolveDugoutChoice, so every scene is written second-person.
export const DUGOUT_DILEMMAS: readonly DugoutDilemma[] = [
  {
    id: 'scout_radar_barking_elbow',
    title: 'Radar Gun Behind the Screen',
    situation:
      'A Double-A crosschecker just clicked his Stalker gun on behind home plate, and your forearm seized up on that last slider. The skipper has not looked your way yet.',
    choices: [
      gamble({
        label: 'Hide the grimace, rub dirt on your fingers, and empty the tank for the scout.',
        riskTag: 'grit',
        base: 0.5,
        weights: { stamina: 0.45, recklessness: 0.2 },
        win: outcome(
          'Touched 94 on the gun. The scout underlined something twice, though the elbow throbs all the way to the bus.',
          { stamina: -0.18, control: -2, wealth: 4, reckless: 6, fame: 11 },
        ),
        lose: outcome(
          'Snapped off a hanger as the forearm seized. The scout shut his notebook and went looking for the nachos.',
          { stamina: -0.32, control: -8, reckless: 5, fame: -6 },
        ),
      }),
      gamble({
        label: 'Duck into the tunnel for the trainer’s unlabeled cortisone-and-amphetamine shot.',
        riskTag: 'substance',
        base: 0.62,
        weights: { fame: -0.5, recklessness: -0.2 },
        win: outcome(
          'Numb inside ninety seconds, pulse hammering, arm weightless for now. Nobody saw a thing.',
          { stamina: 0.28, control: -2, wealth: -2, reckless: 10, fame: 4 },
        ),
        lose: outcome(
          'A beat writer clocked the trainer’s sharps tin through the cracked door. By the seventh it is all anyone is whispering about.',
          { stamina: 0.22, control: -4, wealth: -5, reckless: 12, fame: -10 },
        ),
      }),
      gamble({
        label: 'Wave the skipper out and ice the forearm before something tears.',
        riskTag: 'discipline',
        base: 0.8,
        weights: { fame: 0.25 },
        win: outcome(
          'You hand over the ball intact. The scout notes the makeup, and you will still have an arm in July.',
          { stamina: 0.12, control: 2, reckless: -6, fame: 2 },
        ),
        lose: outcome(
          'The skipper pulls you, but the scout is already in the concession line and nobody remembers the gun reading.',
          { stamina: 0.08, control: 1, reckless: -3, fame: -4 },
        ),
      }),
    ],
  },
  {
    id: 'booster_cash_handshake',
    title: 'Car-Dealership Booster Envelope',
    situation:
      'Between innings a local car-lot booster leans over the dugout rail with $800 in a grease-stained envelope. All he wants is one over the right-field porch tonight. Nobody in this league has seen that kind of money since the last bus breakdown.',
    choices: [
      gamble({
        label: 'Pocket the envelope and swing out of your shoes for the porch.',
        riskTag: 'scandal',
        base: 0.68,
        weights: { fame: -0.45, recklessness: -0.25 },
        win: outcome(
          'Bills folded into the cleat bag. Rent is covered, though every uppercut swing feels heavier.',
          { stamina: -0.04, power: 4, wealth: 12, reckless: 9, fame: 2 },
        ),
        lose: outcome(
          'A fan filmed the handoff from Section B. The league office is already calling the clubhouse phone.',
          { stamina: -0.05, power: 3, wealth: 8, reckless: 14, fame: -15 },
        ),
      }),
      gamble({
        label: 'Push the envelope back and tell the ushers to walk him out.',
        riskTag: 'discipline',
        base: 0.72,
        weights: { wealth: 0.4 },
        win: outcome(
          'The booster curses your bus stipend all the way up the concrete steps. The dugout hears every word, and respects it.',
          { stamina: 0.04, control: 2, power: 1, reckless: -7, fame: 5 },
        ),
        lose: outcome(
          'He pulls his outfield-fence ad money by Friday. Management docks the meal money to cover the hole, and nobody thanks you.',
          { stamina: 0.02, wealth: -4, reckless: -4, fame: 1 },
        ),
      }),
      gamble({
        label: 'Tip off the radio stringer and let Hank Mercer burn the booster on air.',
        riskTag: 'grit',
        base: 0.55,
        weights: { fame: 0.4, recklessness: -0.15 },
        win: outcome(
          'Hank Mercer drops a veiled jab on the broadcast. The league never calls, and the cheap seats eat it up.',
          { wealth: -2, reckless: 2, fame: 8 },
        ),
        lose: outcome(
          'The booster hears who talked. The ad check disappears and the skipper docks your meal money.',
          { wealth: -4, reckless: 2, fame: 2 },
        ),
      }),
    ],
  },
  {
    id: 'clubhouse_greenies_coffee',
    title: 'Two Pots in the Clubhouse',
    situation:
      'After a nine-hour overnight bus ride through West Texas, a veteran utility man sets down two tin coffee pots. One is plain black. The other is laced with old-school greenies.',
    choices: [
      gamble({
        label: 'Pour a full cup from the laced pot to wake your body up.',
        riskTag: 'substance',
        base: 0.58,
        weights: { stamina: -0.35, recklessness: -0.2 },
        win: outcome(
          'Hands twitch on the pine tar rag. The ball looks like a beach ball and the clubhouse clock finally stops crawling.',
          { stamina: 0.2, control: -5, power: 6, reckless: 11 },
        ),
        lose: outcome(
          'Heart is at 140 in the box. Cold sweat blurs the slider spin and the dugout rail seems a mile away.',
          { stamina: -0.12, control: -7, power: -3, reckless: 11, fame: -3 },
        ),
      }),
      gamble({
        label: 'Drink the plain black mud and tape your blisters.',
        riskTag: 'discipline',
        base: 0.72,
        weights: { stamina: 0.3 },
        win: outcome('Bitter as axle grease, but your eyes track the release window clean.', {
          stamina: 0.06,
          control: 2,
          reckless: -4,
          fame: 1,
        }),
        lose: outcome(
          'One tin cup does not cut it after nine hours on a bus seat. Your legs stay heavy through the middle innings.',
          { stamina: -0.04, control: -1, reckless: -2 },
        ),
      }),
      gamble({
        label: 'Dump the laced pot down the shower drain in front of the rookies.',
        riskTag: 'grit',
        base: 0.55,
        weights: { fame: 0.35, recklessness: -0.3 },
        win: outcome(
          'The veteran glares, but the nineteen-year-olds breathe easier and somebody quietly takes your side.',
          { stamina: -0.03, control: 3, power: 1, reckless: -5, fame: 4 },
        ),
        lose: outcome(
          'A shoving match breaks out by the lockers before the skipper breaks it up. Everyone’s hands are shaking for the wrong reasons.',
          { stamina: -0.08, control: -2, reckless: 6, fame: -2 },
        ),
      }),
    ],
  },
  {
    id: 'bonus_baby_watch_flex',
    title: 'Signing-Bonus Gold Watch',
    situation:
      'You wore a $14,000 gold watch, bought with your signing bonus, into a clubhouse that pays $1,100 a month. Nobody backed you up on that last relay throw.',
    choices: [
      gamble({
        label: 'Pick up post-game steaks for the whole bus to clear the air.',
        riskTag: 'discipline',
        base: 0.6,
        weights: { wealth: 0.6 },
        win: outcome(
          'Steaks on paper plates settle the clubhouse. Infield chatter is back by the next bus stop.',
          { stamina: 0.08, control: 2, power: 2, wealth: -8, reckless: -4, fame: 3 },
        ),
        lose: outcome(
          'Your card declines on the second tab. The silence is awkward, but the gesture registers.',
          { stamina: 0.03, control: 1, wealth: -2, reckless: -2, fame: -1 },
        ),
      }),
      gamble({
        label: 'Take the kangaroo-court fine from the veterans and hock the watch to cover it.',
        riskTag: 'grit',
        base: 0.65,
        weights: { recklessness: -0.35, wealth: -0.2 },
        win: outcome(
          'Tape across your locker and $200 in the jar. Old-school bush-league justice, and you are finally one of them.',
          { stamina: 0.04, control: 1, power: 1, wealth: -3, reckless: -3, fame: 2 },
        ),
        lose: outcome(
          'The pawn shop offers $900 on a $14,000 watch. The vets still make you pay the full fine, and the story gets around anyway.',
          { wealth: -6, reckless: 2, fame: -2 },
        ),
      }),
      gamble({
        label: 'Wear it louder and play angry through the freeze-out.',
        riskTag: 'scandal',
        base: 0.4,
        weights: { fame: 0.4, recklessness: 0.2 },
        win: outcome('You channel the spite into blistering exit velocity, and nobody says a word at the box score.', {
          stamina: -0.05,
          power: 4,
          reckless: 7,
          fame: 1,
        }),
        lose: outcome('Frosty communication up the middle leaves nobody covering second, and the skipper notices.', {
          stamina: -0.05,
          control: -4,
          power: 2,
          reckless: 8,
          fame: -4,
        }),
      }),
    ],
  },
  {
    id: 'backstop_heckler_chirp',
    title: 'Drunk Heckler Behind the Backstop',
    situation:
      'A sunburned regular pressed against the chain-link has been reading out a rumor about your overdue child support through a megaphone for three straight innings.',
    choices: [
      gamble({
        label: 'Keep your eyes on the pine tar and let the next at-bat do the talking.',
        riskTag: 'discipline',
        base: 0.66,
        weights: { stamina: 0.25, recklessness: -0.35 },
        win: outcome('Stone-cold focus at the dish. The dugout nods and the megaphone goes quiet by the next inning.', {
          stamina: 0.03,
          control: 3,
          power: 2,
          reckless: -5,
          fame: 3,
        }),
        lose: outcome(
          'You hold it together, but each line lands a little deeper. By the fifth you are grinding the handle to powder.',
          { stamina: -0.04, control: -2, reckless: 2 },
        ),
      }),
      gamble({
        label: 'Slam your ash into the chain-link inches from his fingers.',
        riskTag: 'scandal',
        base: 0.45,
        weights: { fame: 0.3, recklessness: -0.2 },
        win: outcome(
          'He spills a tallboy scrambling backward. The crowd roars and the umpire only issues a bench warning.',
          { stamina: 0.05, control: -3, power: 5, reckless: 12, fame: 7 },
        ),
        lose: outcome('The crew chief hands you an automatic $150 league fine before the next frame.', {
          stamina: -0.05,
          control: -5,
          wealth: -6,
          reckless: 12,
          fame: -6,
        }),
      }),
      gamble({
        label: 'Flip a scuffed batting-practice ball to his kid sitting two seats over.',
        riskTag: 'grit',
        base: 0.7,
        weights: { fame: 0.25, recklessness: -0.15 },
        win: outcome('The kid beams, and the rest of the row tells the megaphone guy to sit down.', {
          stamina: 0.05,
          control: 2,
          power: 1,
          reckless: -4,
          fame: 6,
        }),
        lose: outcome('He snatches the ball out of the kid’s hands and keeps right on talking. At least the row noticed.', {
          stamina: -0.01,
          reckless: -1,
          fame: 1,
        }),
      }),
    ],
  },
  {
    id: 'corked_ash_bat_rack',
    title: 'Cracked Ash & the Heavy Barrel',
    situation:
      'Your gamer split at the handle on an inside sinker. The bat rack holds a teammate’s clean 33-inch ash and an unmarked training barrel with a suspicious plug in the end cap.',
    choices: [
      gamble({
        label: 'Grab the unmarked barrel and pray nobody checks the end cap.',
        riskTag: 'scandal',
        base: 0.62,
        weights: { recklessness: -0.3, fame: -0.35 },
        win: outcome('The ball jumps off the barrel with an eerie hollow thwack. Nobody checks the grain.', {
          stamina: 0.02,
          power: 7,
          reckless: 10,
          fame: 5,
        }),
        lose: outcome(
          'Cork dust and a superball spill down the baseline on a jammed check swing. Instant humiliation, and the ump keeps the barrel.',
          { stamina: -0.06, control: -4, power: -4, wealth: -5, reckless: 15, fame: -14 },
        ),
      }),
      gamble({
        label: 'Choke up half an inch on the teammate’s clean 33-inch ash.',
        riskTag: 'discipline',
        base: 0.78,
        weights: { stamina: 0.2 },
        win: outcome('The shorter lever trades raw loft for crisp barrel control.', {
          stamina: 0.02,
          control: 4,
          power: -2,
          reckless: -4,
          fame: 1,
        }),
        lose: outcome('The borrowed ash feels like a toothpick. You weak-roll one to short and hand it back red-faced.', {
          power: -3,
          reckless: -2,
        }),
      }),
      gamble({
        label: 'Wrap athletic tape around the cracked gamer’s handle for one more at-bat.',
        riskTag: 'grit',
        base: 0.55,
        weights: { stamina: 0.25, recklessness: 0.1 },
        win: outcome('It stings your palms like winter iron, but the sweet spot holds together.', {
          stamina: -0.04,
          control: 1,
          power: 1,
          reckless: 3,
          fame: 2,
        }),
        lose: outcome('The first foul off the label buzzes both hands numb, and the handle splits the rest of the way.', {
          stamina: -0.06,
          control: -2,
          power: -2,
          reckless: 3,
          fame: -1,
        }),
      }),
    ],
  },
  {
    id: 'parking_lot_phone_clip',
    title: 'The Parking-Lot Clip',
    situation:
      'A fan’s phone clip from the parking lot, with you three beers deep and kicking the team-bus door after Saturday’s loss, is making the rounds on the county Facebook group. The GM wants a word before first pitch and the radio stringer is already outside the clubhouse.',
    choices: [
      gamble({
        label: 'Own it and apologize on the pregame radio show before anyone asks.',
        riskTag: 'discipline',
        base: 0.62,
        weights: { fame: 0.3, recklessness: -0.3 },
        win: outcome(
          'Hank Mercer reads your apology straight on air. By the second inning the group has forgiven you and moved on to the umpire.',
          { stamina: 0.02, control: 1, reckless: -6, fame: 4 },
        ),
        lose: outcome(
          'The apology sounds scripted and the group chews on it all night. The GM docks a game check anyway.',
          { stamina: -0.03, wealth: -4, reckless: -3, fame: -3 },
        ),
      }),
      gamble({
        label: 'Swear it was not you and call the fan a liar.',
        riskTag: 'scandal',
        base: 0.42,
        weights: { fame: -0.4, wealth: 0.2 },
        win: outcome('The video is too dark to prove anything and the story dies by the seventh. You know what you did, though.', {
          stamina: 0.02,
          reckless: 8,
          fame: 2,
        }),
        lose: outcome(
          'Somebody posts a second angle with your jersey number in frame. The lie travels faster than an apology would have.',
          { stamina: -0.05, control: -3, wealth: -3, reckless: 10, fame: -14 },
        ),
      }),
      gamble({
        label: 'Slip the fan $300 and a signed ball to take it down.',
        riskTag: 'grit',
        base: 0.5,
        weights: { wealth: 0.55 },
        win: outcome('The clip vanishes before the third inning. Nobody asks where the cash came from, and neither of you says.', {
          stamina: 0.01,
          wealth: -6,
          reckless: 4,
          fame: 1,
        }),
        lose: outcome('He screenshots your payment, posts that too, and the story gets uglier.', {
          stamina: -0.04,
          control: -2,
          wealth: -8,
          reckless: 6,
          fame: -12,
        }),
      }),
    ],
  },
];

/**
 * Settles one clubhouse choice and writes the stat deltas into the pool. Meant to run between half-innings.
 * An out-of-range index (a stale click, a NaN from the DOM) falls back to the disciplined option rather than
 * silently committing the athlete to a substance or scandal gamble.
 */
export function resolveDugoutChoice(
  dilemma: DugoutDilemma,
  choiceIndex: number,
  athleteIdx: number,
  pool: RosterPool,
  rng: SeededRng,
): DugoutResolution {
  const choice =
    dilemma.choices[choiceIndex] ?? dilemma.choices.find((c) => c.riskTag === 'discipline') ?? dilemma.choices[0];
  const res = choice.resolve(athleteIdx, pool, rng);

  pool.stamina[athleteIdx] = Math.max(STAMINA_FLOOR, Math.min(1.0, (pool.stamina[athleteIdx] ?? 1) + res.staminaDelta));
  pool.pitchControl[athleteIdx] = clampRating((pool.pitchControl[athleteIdx] ?? 60) + res.controlDelta);
  pool.power[athleteIdx] = clampRating((pool.power[athleteIdx] ?? 60) + res.powerDelta);
  pool.wealth[athleteIdx] = clampRating((pool.wealth[athleteIdx] ?? 25) + res.wealthDelta);
  pool.recklessness[athleteIdx] = clampRating((pool.recklessness[athleteIdx] ?? 40) + res.recklessnessDelta);
  pool.fame[athleteIdx] = clampRating((pool.fame[athleteIdx] ?? 25) + res.fameDelta);

  return res;
}
