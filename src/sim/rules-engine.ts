import { DIAMOND_METERS, type Vec3, vec3Distance } from './coordinates';
import type { ClubDefinition } from './clubs-data';
import {
  DEFAULT_FIELDER_SPOTS,
  type FieldingGloveOutcome,
  computeThrowArrivalSec,
  resolveFielderAttempt,
} from './dirt-fielding';
import type { FieldPosition, PitchType, RosterPool } from './roster-pool';
import { type SeededRng, createSeededRng } from './rng';

export type GameMode =
  | 'exhibition_1p'
  | 'exhibition_2p'
  | 'batting_practice'
  | 'fielding_drill'
  | 'home_run_derby';

export type StadiumId = 'washita_municipal' | 'ironworks_fairgrounds';

export type PlayOutcomeCode =
  | 'called_strike'
  | 'swinging_strike'
  | 'ball'
  | 'foul_ball'
  | 'walk'
  | 'strikeout_looking'
  | 'strikeout_swinging'
  | 'infield_fly_out'
  | 'fly_out'
  | 'ground_out'
  | 'double_play'
  | 'single'
  | 'bad_hop_single'
  | 'booted_error'
  | 'wild_throw_error'
  | 'double'
  | 'tin_wall_double'
  | 'triple'
  | 'home_run';

export interface PlayOutcomeEvent {
  code: PlayOutcomeCode;
  runsScored: number;
  outsRecorded: number;
  batterIndex: number;
  pitcherIndex: number;
  fielderPos?: FieldPosition;
  exitVelocityMph?: number;
  launchAngleDeg?: number;
  distanceFeet?: number;
  description: string;
}

export interface BaseOccupants {
  first: number | null;
  second: number | null;
  third: number | null;
}

export interface MatchSimSnapshot {
  mode: GameMode;
  stadiumId: StadiumId;
  inning: number;
  isTopInning: boolean;
  balls: number;
  strikes: number;
  outs: number;
  awayScore: number;
  homeScore: number;
  awayHits: number;
  homeHits: number;
  awayErrors: number;
  homeErrors: number;
  bases: BaseOccupants;
  currentBatterIndex: number;
  currentPitcherIndex: number;
  derbyOutsRemaining: number;
  derbyHomeRuns: number;
  isGameOver: boolean;
  lastEvent: PlayOutcomeEvent | null;
}

export interface MatchRulesConfig {
  mode: GameMode;
  stadiumId: StadiumId;
  awayClub: ClubDefinition;
  homeClub: ClubDefinition;
  pool: RosterPool;
  seed?: number;
}

export interface BattedBallLandingSummary {
  landingSpot: Vec3;
  peakHeightY: number;
  hangTimeSec: number;
  exitVelocityMph: number;
  launchAngleDeg: number;
  isOverFence: boolean;
  hitWall: boolean;
  isBadHop?: boolean;
  throwMeterQuality?: number;
}

const INFIELD_TURN_POSITIONS: readonly FieldPosition[] = ['SS', '2B', '3B', 'P'];

export class MatchRulesEngine {
  private readonly cfg: MatchRulesConfig;
  private readonly rng: SeededRng;
  // Engine-owned copies so in-game substitutions never leak into the caller's ClubDefinition
  private readonly awayAlignment: Record<FieldPosition, number>;
  private readonly homeAlignment: Record<FieldPosition, number>;

  private inning = 1;
  private isTopInning = true;
  private balls = 0;
  private strikes = 0;
  private outs = 0;
  private awayScore = 0;
  private homeScore = 0;
  private awayHits = 0;
  private homeHits = 0;
  private awayErrors = 0;
  private homeErrors = 0;
  private awayLineupSlot = 0;
  private homeLineupSlot = 0;
  private bases: BaseOccupants = { first: null, second: null, third: null };
  private derbyOutsRemaining = 10;
  private derbyHomeRuns = 0;
  private isGameOver = false;
  private lastEvent: PlayOutcomeEvent | null = null;

  constructor(cfg: MatchRulesConfig) {
    this.cfg = cfg;
    this.rng = createSeededRng(cfg.seed ?? 19570415);
    this.awayAlignment = { ...cfg.awayClub.fieldAlignment };
    this.homeAlignment = { ...cfg.homeClub.fieldAlignment };
  }

  private get battingClub(): ClubDefinition {
    return this.isTopInning ? this.cfg.awayClub : this.cfg.homeClub;
  }

  private get fieldingAlignment(): Record<FieldPosition, number> {
    return this.isTopInning ? this.homeAlignment : this.awayAlignment;
  }

  get currentBatterIndex(): number {
    const slot = this.isTopInning ? this.awayLineupSlot : this.homeLineupSlot;
    return this.battingClub.battingOrderIndices[slot % 9] ?? 0;
  }

  get currentPitcherIndex(): number {
    return this.fieldingAlignment.P;
  }

  getPitcherIndexForSide(isHome: boolean): number {
    return (isHome ? this.homeAlignment : this.awayAlignment).P;
  }

  getSnapshot(): MatchSimSnapshot {
    return {
      mode: this.cfg.mode,
      stadiumId: this.cfg.stadiumId,
      inning: this.inning,
      isTopInning: this.isTopInning,
      balls: this.balls,
      strikes: this.strikes,
      outs: this.outs,
      awayScore: this.awayScore,
      homeScore: this.homeScore,
      awayHits: this.awayHits,
      homeHits: this.homeHits,
      awayErrors: this.awayErrors,
      homeErrors: this.homeErrors,
      bases: { ...this.bases },
      currentBatterIndex: this.currentBatterIndex,
      currentPitcherIndex: this.currentPitcherIndex,
      derbyOutsRemaining: this.derbyOutsRemaining,
      derbyHomeRuns: this.derbyHomeRuns,
      isGameOver: this.isGameOver,
      lastEvent: this.lastEvent,
    };
  }

  forceBaseStateForTest(bases: BaseOccupants, outs: number): void {
    this.bases = { ...bases };
    this.outs = outs;
  }

  chooseAiPitch(): { pitchType: PitchType; targetPlateXY: [number, number]; effort: number } {
    const meta = this.cfg.pool.getMeta(this.currentPitcherIndex);
    const arsenal = meta.arsenal;
    const aheadInCount = this.strikes > this.balls;
    const idx = Math.floor(this.rng.next() * arsenal.length);
    const pitchType = (aheadInCount ? arsenal[idx] : arsenal[0]) ?? 'four_seam';
    const cornerX = (this.rng.next() < 0.5 ? -1 : 1) * (0.11 + this.rng.next() * 0.09);
    const targetY = pitchType === 'curveball' || pitchType === 'slider' ? 0.54 : 0.78;
    return {
      pitchType,
      targetPlateXY: [cornerX, targetY],
      effort: this.strikes === 2 ? 0.94 : 0.78,
    };
  }

  substituteReliever(isHomeClub: boolean, bullpenRosterIndex: number): void {
    const club = isHomeClub ? this.cfg.homeClub : this.cfg.awayClub;
    if (club.bullpenIndices.includes(bullpenRosterIndex)) {
      (isHomeClub ? this.homeAlignment : this.awayAlignment).P = bullpenRosterIndex;
    }
  }

  recordCalledPitch(isStrike: boolean): PlayOutcomeEvent {
    if (this.isGameOver) return this.lastEvent ?? this.emitSimple('ball', 'Game over.');
    if (isStrike) {
      this.strikes++;
      if (this.strikes >= 3) {
        return this.recordStrikeout('strikeout_looking', 'Called strike three on the corner.');
      }
      return this.emitSimple('called_strike', 'Strike called.');
    }

    this.balls++;
    if (this.balls >= 4) {
      return this.awardWalk();
    }
    return this.emitSimple('ball', 'Misses outside for a ball.');
  }

  recordSwingingStrike(isBuntFoul = false): PlayOutcomeEvent {
    if (this.isGameOver) return this.lastEvent ?? this.emitSimple('ball', 'Game over.');
    this.strikes++;
    if (this.strikes >= 3) {
      return this.recordStrikeout(
        'strikeout_swinging',
        isBuntFoul ? 'Bunts it foul with two strikes — strike three.' : 'Swung through it for strike three.',
      );
    }
    return this.emitSimple('swinging_strike', 'Swinging strike.');
  }

  recordFoulBall(isBunt: boolean): PlayOutcomeEvent {
    if (this.isGameOver) return this.lastEvent ?? this.emitSimple('ball', 'Game over.');
    if (isBunt && this.strikes >= 2) {
      return this.recordSwingingStrike(true);
    }
    if (this.strikes < 2) {
      this.strikes++;
    }
    return this.emitSimple('foul_ball', 'Fouled back into the screen.');
  }

  resolveBattedBallPlay(summary: BattedBallLandingSummary): PlayOutcomeEvent {
    if (this.isGameOver) return this.lastEvent ?? this.emitSimple('ball', 'Game over.');
    const batterIdx = this.currentBatterIndex;
    const pitcherIdx = this.currentPitcherIndex;
    const distMeters = Math.hypot(summary.landingSpot[0], summary.landingSpot[2]);
    const distFeet = Math.round(distMeters / 0.3048);

    // Fair/foul check: foul lines run at 45° (+X = -Z and -X = -Z for Z <= 0)
    const isFoul = summary.landingSpot[2] > 0 || Math.abs(summary.landingSpot[0]) > Math.abs(summary.landingSpot[2]);
    if (isFoul) return this.recordFoulBall(false);

    if (this.cfg.mode === 'home_run_derby') {
      if (summary.isOverFence) {
        this.derbyHomeRuns++;
        const ev: PlayOutcomeEvent = {
          code: 'home_run',
          runsScored: 1,
          outsRecorded: 0,
          batterIndex: batterIdx,
          pitcherIndex: pitcherIdx,
          exitVelocityMph: summary.exitVelocityMph,
          launchAngleDeg: summary.launchAngleDeg,
          distanceFeet: distFeet,
          description: `Crushed ${distFeet} feet over the wall!`,
        };
        this.lastEvent = ev;
        return ev;
      }
      return this.commitDerbyOut('fly_out');
    }

    this.cfg.pool.atBats[batterIdx] = (this.cfg.pool.atBats[batterIdx] ?? 0) + 1;

    // Over-the-fence Home Run
    if (summary.isOverFence) {
      const runnersOn =
        (this.bases.first !== null ? 1 : 0) +
        (this.bases.second !== null ? 1 : 0) +
        (this.bases.third !== null ? 1 : 0);
      const runs = 1 + runnersOn;
      this.bases = { first: null, second: null, third: null };
      this.addRuns(runs);
      this.recordHit(batterIdx, true);
      this.advanceLineupAndResetCount();
      const ev: PlayOutcomeEvent = {
        code: 'home_run',
        runsScored: runs,
        outsRecorded: 0,
        batterIndex: batterIdx,
        pitcherIndex: pitcherIdx,
        exitVelocityMph: summary.exitVelocityMph,
        launchAngleDeg: summary.launchAngleDeg,
        distanceFeet: distFeet,
        description: `${runs}-run shot (${distFeet} ft)!`,
      };
      this.lastEvent = ev;
      return ev;
    }

    // Infield Fly Rule: < 2 outs, runners on 1B & 2B (or bases loaded), high infield popup
    const hasFirstAndSecond = this.bases.first !== null && this.bases.second !== null;
    if (
      this.outs < 2 &&
      hasFirstAndSecond &&
      summary.launchAngleDeg >= 42 &&
      distMeters <= 34.0
    ) {
      return this.commitOuts(
        'infield_fly_out',
        1,
        'Infield fly rule called — batter is automatically out.',
      );
    }

    const nearest = this.findNearestFielder(summary.landingSpot);
    const fielderIdx = this.fieldingAlignment[nearest.pos];
    const fielderRange = this.cfg.pool.fieldingRange[fielderIdx] ?? 60;
    const fielderHands = this.cfg.pool.fieldingHands[fielderIdx] ?? 60;
    const fielderSpeedMps = 6.1 + (fielderRange / 100) * 2.5;
    const reactionDelay = 0.36 - (fielderRange / 100) * 0.16;

    // Fly ball / line drive catch check
    if (summary.launchAngleDeg >= 12 && summary.hangTimeSec > 1.05) {
      const coverableMeters = Math.max(0, summary.hangTimeSec - reactionDelay) * fielderSpeedMps;
      if (nearest.distance <= coverableMeters && !summary.hitWall) {
        // Caught in the air — check deep sac-fly tag-up from 3rd with < 2 outs
        let sacRuns = 0;
        if (this.outs < 2 && this.bases.third !== null && distMeters >= 66) {
          sacRuns = 1;
          this.bases.third = null;
          this.addRuns(1);
        }
        return this.commitOuts('fly_out', 1, `Tracked down by ${nearest.pos}.`, nearest.pos, sacRuns);
      }

      // Ball falls in or rattles off the timber/tin outfield wall
      if (summary.hitWall && this.cfg.stadiumId === 'ironworks_fairgrounds' && summary.landingSpot[0] > 18) {
        return this.advanceHit('tin_wall_double', 2, batterIdx, nearest.pos, summary, distFeet);
      }
      if (distMeters >= 84 || summary.hitWall) {
        const basesTaken = distMeters >= 104 && (this.cfg.pool.runSpeed[batterIdx] ?? 60) > 76 ? 3 : 2;
        return this.advanceHit(
          basesTaken === 3 ? 'triple' : 'double',
          basesTaken,
          batterIdx,
          nearest.pos,
          summary,
          distFeet,
        );
      }
      return this.advanceHit('single', 1, batterIdx, nearest.pos, summary, distFeet);
    }

    // Ground ball / hard one-hopper on the red clay
    const ballMps = (summary.exitVelocityMph * 0.44704) * 0.78;
    const interceptWindow = distMeters / Math.max(12, ballMps);
    const fielderReach = Math.max(0, interceptWindow - reactionDelay * 0.7) * fielderSpeedMps + 1.65;

    if (nearest.distance > fielderReach || distMeters > 45) {
      const code: PlayOutcomeCode = summary.isBadHop ? 'bad_hop_single' : 'single';
      return this.advanceHit(code, 1, batterIdx, nearest.pos, summary, distFeet);
    }

    const gloveResult: FieldingGloveOutcome = resolveFielderAttempt(
      fielderHands,
      ballMps,
      Boolean(summary.isBadHop),
      this.rng,
    );
    this.cfg.pool.addDirtStain(fielderIdx, gloveResult === 'clean_scoop' ? 0.08 : 0.24);

    if (gloveResult === 'booted_error') {
      return this.recordFieldingError('booted_error', batterIdx, fielderIdx, nearest.pos);
    }

    // Throw to 1st (or 6-4-3 / 4-6-3 double play when runner on 1st and < 2 outs)
    const batterSpeedMps = 6.4 + ((this.cfg.pool.runSpeed[batterIdx] ?? 55) / 100) * 2.4;
    const batterToFirstSec = DIAMOND_METERS.basepath / batterSpeedMps;
    const knockdownDelay = gloveResult === 'chest_knockdown' ? 0.72 : 0.0;

    const throwRes = computeThrowArrivalSec(
      DEFAULT_FIELDER_SPOTS[nearest.pos],
      'first',
      this.cfg.pool.armStrength[fielderIdx] ?? 65,
      this.cfg.pool.armAccuracy[fielderIdx] ?? 65,
      summary.throwMeterQuality ?? 0.85,
      this.rng,
    );

    if (throwRes.isWildThrow) {
      return this.recordFieldingError('wild_throw_error', batterIdx, fielderIdx, nearest.pos);
    }

    const totalDefenseSec = interceptWindow + knockdownDelay + throwRes.flightTimeSec;
    const beatsBatter = totalDefenseSec <= batterToFirstSec;
    if (
      beatsBatter &&
      !throwRes.isWildThrow &&
      gloveResult === 'clean_scoop' &&
      this.outs < 2 &&
      this.bases.first !== null &&
      INFIELD_TURN_POSITIONS.includes(nearest.pos) &&
      summary.exitVelocityMph >= 82
    ) {
      return this.turnDoublePlay(nearest.pos);
    }
    if (beatsBatter) {
      return this.commitOuts('ground_out', 1, `Retired ${nearest.pos}-3 at first.`, nearest.pos);
    }
    const beatOutCode: PlayOutcomeCode = summary.isBadHop ? 'bad_hop_single' : 'single';
    return this.advanceHit(beatOutCode, 1, batterIdx, nearest.pos, summary, distFeet);
  }

  private turnDoublePlay(fielderPos: FieldPosition): PlayOutcomeEvent {
    // Batter and the runner from 1st are retired. With nobody out the inning continues, so the
    // runner on 2nd moves up to 3rd (and a runner already on 3rd, forced by a full house, scores).
    let runs = 0;
    if (this.outs === 0 && this.bases.second !== null) {
      if (this.bases.third !== null) {
        runs = 1;
        this.addRuns(1);
      }
      this.bases.third = this.bases.second;
      this.bases.second = null;
    }
    this.bases.first = null;
    return this.commitOuts('double_play', 2, `Twin killing turned via ${fielderPos}!`, fielderPos, runs);
  }

  private recordStrikeout(code: 'strikeout_looking' | 'strikeout_swinging', description: string): PlayOutcomeEvent {
    if (this.cfg.mode === 'home_run_derby') return this.commitDerbyOut(code);
    const batterIndex = this.currentBatterIndex;
    const pitcherIndex = this.currentPitcherIndex;
    this.cfg.pool.atBats[batterIndex] = (this.cfg.pool.atBats[batterIndex] ?? 0) + 1;
    this.cfg.pool.strikeoutsRecorded[pitcherIndex] = (this.cfg.pool.strikeoutsRecorded[pitcherIndex] ?? 0) + 1;
    return this.commitOuts(code, 1, description);
  }

  /** Home Run Derby: every non-homer burns one of the batter's outs; innings never advance. */
  private commitDerbyOut(code: PlayOutcomeCode): PlayOutcomeEvent {
    this.balls = 0;
    this.strikes = 0;
    this.derbyOutsRemaining = Math.max(0, this.derbyOutsRemaining - 1);
    if (this.derbyOutsRemaining === 0) this.isGameOver = true;
    const ev = this.emitSimple(code, `Derby out (${this.derbyOutsRemaining} left).`);
    ev.outsRecorded = 1;
    return ev;
  }

  private findNearestFielder(spot: Vec3): { pos: FieldPosition; distance: number } {
    let bestPos: FieldPosition = 'CF';
    let bestDist = Infinity;
    (Object.keys(DEFAULT_FIELDER_SPOTS) as FieldPosition[]).forEach((pos) => {
      if (pos === 'C' && spot[2] < -6) return;
      const d = vec3Distance([spot[0], 0, spot[2]], [DEFAULT_FIELDER_SPOTS[pos][0], 0, DEFAULT_FIELDER_SPOTS[pos][2]]);
      if (d < bestDist) {
        bestDist = d;
        bestPos = pos;
      }
    });
    return { pos: bestPos, distance: bestDist };
  }

  private awardWalk(): PlayOutcomeEvent {
    const batterIdx = this.currentBatterIndex;
    let runs = 0;
    if (this.bases.first !== null && this.bases.second !== null && this.bases.third !== null) {
      runs = 1;
    }
    if (this.bases.first !== null && this.bases.second !== null) {
      this.bases.third = this.bases.second;
    }
    if (this.bases.first !== null) {
      this.bases.second = this.bases.first;
    }
    this.bases.first = batterIdx;
    this.addRuns(runs);
    this.advanceLineupAndResetCount();
    const ev: PlayOutcomeEvent = {
      code: 'walk',
      runsScored: runs,
      outsRecorded: 0,
      batterIndex: batterIdx,
      pitcherIndex: this.currentPitcherIndex,
      description: 'Ball four — batter takes first base.',
    };
    this.lastEvent = ev;
    return ev;
  }

  private advanceHit(
    code: PlayOutcomeCode,
    basesEarned: 1 | 2 | 3,
    batterIdx: number,
    fielderPos: FieldPosition,
    summary: BattedBallLandingSummary,
    distFeet: number,
  ): PlayOutcomeEvent {
    this.recordHit(batterIdx, false);
    const runs = this.pushRunners(batterIdx, basesEarned);
    this.advanceLineupAndResetCount();
    const ev: PlayOutcomeEvent = {
      code,
      runsScored: runs,
      outsRecorded: 0,
      batterIndex: batterIdx,
      pitcherIndex: this.currentPitcherIndex,
      fielderPos,
      exitVelocityMph: summary.exitVelocityMph,
      launchAngleDeg: summary.launchAngleDeg,
      distanceFeet: distFeet,
      description:
        code === 'tin_wall_double'
          ? 'Rattles loud off the right-field tin screen for a stand-up double!'
          : code === 'bad_hop_single'
            ? 'Nasty red-clay hop skips past the leather for a base hit!'
            : `Clean ${code.replace('_', ' ')} into the outfield.`,
    };
    this.lastEvent = ev;
    return ev;
  }

  private recordFieldingError(
    code: 'booted_error' | 'wild_throw_error',
    batterIdx: number,
    fielderIdx: number,
    fielderPos: FieldPosition,
  ): PlayOutcomeEvent {
    this.cfg.pool.errorsCommitted[fielderIdx] = (this.cfg.pool.errorsCommitted[fielderIdx] ?? 0) + 1;
    if (this.isTopInning) this.homeErrors++;
    else this.awayErrors++;
    const runs = this.pushRunners(batterIdx, 1);
    this.advanceLineupAndResetCount();
    const ev: PlayOutcomeEvent = {
      code,
      runsScored: runs,
      outsRecorded: 0,
      batterIndex: batterIdx,
      pitcherIndex: this.currentPitcherIndex,
      fielderPos,
      description:
        code === 'booted_error'
          ? `E-${fielderPos}: Eaten up by a rutted red-clay hop!`
          : `E-${fielderPos}: Throw sails wide of the bag at first!`,
    };
    this.lastEvent = ev;
    return ev;
  }

  private pushRunners(batterIdx: number, basesEarned: 1 | 2 | 3): number {
    let runs = 0;
    const prev = { ...this.bases };
    this.bases = { first: null, second: null, third: null };

    if (prev.third !== null) runs++;
    if (prev.second !== null) {
      if (basesEarned >= 2) runs++;
      else this.bases.third = prev.second;
    }
    if (prev.first !== null) {
      if (basesEarned === 3) runs++;
      else if (basesEarned === 2) this.bases.third = prev.first;
      else this.bases.second = prev.first;
    }

    if (basesEarned === 3) {
      this.bases.third = batterIdx;
      this.cfg.pool.addDirtStain(batterIdx, 0.3);
    } else if (basesEarned === 2) {
      this.bases.second = batterIdx;
      this.cfg.pool.addDirtStain(batterIdx, 0.2);
    } else {
      this.bases.first = batterIdx;
    }

    this.addRuns(runs);
    return runs;
  }

  private commitOuts(
    code: PlayOutcomeCode,
    count: number,
    description: string,
    fielderPos?: FieldPosition,
    runsBeforeThirdOut = 0,
  ): PlayOutcomeEvent {
    const batterIdx = this.currentBatterIndex;
    const pitcherIdx = this.currentPitcherIndex;
    this.outs += count;
    this.advanceLineupAndResetCount();

    if (this.outs >= 3 && (this.cfg.mode === 'exhibition_1p' || this.cfg.mode === 'exhibition_2p')) {
      this.transitionHalfInning();
    } else if (this.outs >= 3) {
      this.outs = 0;
      this.bases = { first: null, second: null, third: null };
    }

    const ev: PlayOutcomeEvent = {
      code,
      runsScored: runsBeforeThirdOut,
      outsRecorded: count,
      batterIndex: batterIdx,
      pitcherIndex: pitcherIdx,
      fielderPos,
      description,
    };
    this.lastEvent = ev;
    return ev;
  }

  private transitionHalfInning(): void {
    this.outs = 0;
    this.balls = 0;
    this.strikes = 0;
    this.bases = { first: null, second: null, third: null };

    if (this.isTopInning) {
      if (this.inning >= 9 && this.homeScore > this.awayScore) {
        this.isGameOver = true;
        return;
      }
      this.isTopInning = false;
    } else {
      if (this.inning >= 9 && this.homeScore !== this.awayScore) {
        this.isGameOver = true;
        return;
      }
      this.isTopInning = true;
      this.inning++;
    }
  }

  private addRuns(runs: number): void {
    if (runs <= 0) return;
    if (this.isTopInning) {
      this.awayScore += runs;
    } else {
      this.homeScore += runs;
      if (this.inning >= 9 && this.homeScore > this.awayScore) {
        this.isGameOver = true;
      }
    }
  }

  private recordHit(batterIdx: number, isHr: boolean): void {
    this.cfg.pool.hits[batterIdx] = (this.cfg.pool.hits[batterIdx] ?? 0) + 1;
    if (isHr) this.cfg.pool.homeRuns[batterIdx] = (this.cfg.pool.homeRuns[batterIdx] ?? 0) + 1;
    if (this.isTopInning) this.awayHits++;
    else this.homeHits++;
  }

  private advanceLineupAndResetCount(): void {
    this.balls = 0;
    this.strikes = 0;
    if (this.cfg.mode === 'exhibition_1p' || this.cfg.mode === 'exhibition_2p') {
      if (this.isTopInning) this.awayLineupSlot = (this.awayLineupSlot + 1) % 9;
      else this.homeLineupSlot = (this.homeLineupSlot + 1) % 9;
    }
  }

  private emitSimple(code: PlayOutcomeCode, description: string): PlayOutcomeEvent {
    const ev: PlayOutcomeEvent = {
      code,
      runsScored: 0,
      outsRecorded: 0,
      batterIndex: this.currentBatterIndex,
      pitcherIndex: this.currentPitcherIndex,
      description,
    };
    this.lastEvent = ev;
    return ev;
  }
}
