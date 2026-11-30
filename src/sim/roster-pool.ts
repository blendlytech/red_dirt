export type PitchType = 'four_seam' | 'two_seam' | 'curveball' | 'slider' | 'changeup';
export type FieldPosition = 'P' | 'C' | '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF';

export interface AthleteRatingsInput {
  contact: number;
  power: number;
  plateVision: number;
  runSpeed: number;
  fieldingHands: number;
  fieldingRange: number;
  armStrength: number;
  armAccuracy: number;
  pitchVelocity: number;
  pitchBreak: number;
  pitchControl: number;
  wealth: number;
  recklessness: number;
  fame: number;
}

export interface AthleteRegistration {
  id: string;
  fullName: string;
  jerseyNumber: number;
  bats: 'R' | 'L' | 'S';
  throws: 'R' | 'L';
  primaryPos: FieldPosition;
  portraitKey: string;
  skinToneHex: string;
  heightMeters: number;
  ratings: AthleteRatingsInput;
  arsenal: readonly PitchType[];
}

export class RosterPool {
  readonly capacity: number;
  private cursor = 0;
  private readonly metadata: AthleteRegistration[] = [];

  readonly contact: Float32Array;
  readonly power: Float32Array;
  readonly plateVision: Float32Array;
  readonly runSpeed: Float32Array;
  readonly fieldingHands: Float32Array;
  readonly fieldingRange: Float32Array;
  readonly armStrength: Float32Array;
  readonly armAccuracy: Float32Array;
  readonly pitchVelocity: Float32Array;
  readonly pitchBreak: Float32Array;
  readonly pitchControl: Float32Array;
  readonly stamina: Float32Array;
  readonly dirtWear: Float32Array;

  // Decoupled internal attributes read/modified at inning boundaries by clubhouse events
  readonly wealth: Float32Array;
  readonly recklessness: Float32Array;
  readonly fame: Float32Array;

  // Counting stats
  readonly atBats: Uint16Array;
  readonly hits: Uint16Array;
  readonly homeRuns: Uint16Array;
  readonly errorsCommitted: Uint16Array;
  readonly pitchesThrown: Uint16Array;
  readonly strikeoutsRecorded: Uint16Array;

  constructor(capacity = 512) {
    this.capacity = capacity;
    this.contact = new Float32Array(capacity);
    this.power = new Float32Array(capacity);
    this.plateVision = new Float32Array(capacity);
    this.runSpeed = new Float32Array(capacity);
    this.fieldingHands = new Float32Array(capacity);
    this.fieldingRange = new Float32Array(capacity);
    this.armStrength = new Float32Array(capacity);
    this.armAccuracy = new Float32Array(capacity);
    this.pitchVelocity = new Float32Array(capacity);
    this.pitchBreak = new Float32Array(capacity);
    this.pitchControl = new Float32Array(capacity);
    this.stamina = new Float32Array(capacity);
    this.dirtWear = new Float32Array(capacity);
    this.wealth = new Float32Array(capacity);
    this.recklessness = new Float32Array(capacity);
    this.fame = new Float32Array(capacity);
    this.atBats = new Uint16Array(capacity);
    this.hits = new Uint16Array(capacity);
    this.homeRuns = new Uint16Array(capacity);
    this.errorsCommitted = new Uint16Array(capacity);
    this.pitchesThrown = new Uint16Array(capacity);
    this.strikeoutsRecorded = new Uint16Array(capacity);
  }

  get size(): number {
    return this.cursor;
  }

  registerAthlete(entry: AthleteRegistration): number {
    if (this.cursor >= this.capacity) {
      throw new Error(`RosterPool capacity (${this.capacity}) exceeded`);
    }
    const i = this.cursor++;
    this.metadata[i] = entry;
    const r = entry.ratings;
    this.contact[i] = r.contact;
    this.power[i] = r.power;
    this.plateVision[i] = r.plateVision;
    this.runSpeed[i] = r.runSpeed;
    this.fieldingHands[i] = r.fieldingHands;
    this.fieldingRange[i] = r.fieldingRange;
    this.armStrength[i] = r.armStrength;
    this.armAccuracy[i] = r.armAccuracy;
    this.pitchVelocity[i] = r.pitchVelocity;
    this.pitchBreak[i] = r.pitchBreak;
    this.pitchControl[i] = r.pitchControl;
    this.stamina[i] = 1.0;
    this.dirtWear[i] = 0.0;
    this.wealth[i] = r.wealth;
    this.recklessness[i] = r.recklessness;
    this.fame[i] = r.fame;
    return i;
  }

  getMeta(index: number): AthleteRegistration {
    const item = this.metadata[index];
    if (!item) throw new Error(`Invalid athlete index: ${index}`);
    return item;
  }

  applyPitchFatigue(index: number, effort: number): void {
    const drain = 0.0075 + Math.max(0, Math.min(1, effort)) * 0.0045;
    this.stamina[index] = Math.max(0.1, (this.stamina[index] ?? 1) - drain);
    this.pitchesThrown[index] = (this.pitchesThrown[index] ?? 0) + 1;
  }

  addDirtStain(index: number, amount: number): void {
    this.dirtWear[index] = Math.min(1.0, (this.dirtWear[index] ?? 0) + amount);
  }
}
