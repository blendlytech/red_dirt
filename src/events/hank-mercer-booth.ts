import type { FieldPosition, RosterPool } from '../sim/roster-pool';
import type { PlayOutcomeEvent } from '../sim/rules-engine';

// Read-only on both sides: the booth narrates plays, it never touches sim state.
type BoothPool = Pick<RosterPool, 'getMeta'>;

const SPOKEN_POSITION: Readonly<Record<FieldPosition, string>> = {
  P: 'on the mound',
  C: 'behind the plate',
  '1B': 'at first',
  '2B': 'at second',
  '3B': 'at third',
  SS: 'at short',
  LF: 'in left',
  CF: 'in center',
  RF: 'in right',
};

// Roster data carries no pronouns, so every line is written without any.
function lastName(fullName: string): string {
  return fullName.trim().split(/\s+/).pop() ?? fullName;
}

export function formatHankMercerCall(ev: Readonly<PlayOutcomeEvent>, pool: BoothPool): string {
  const batter = lastName(pool.getMeta(ev.batterIndex).fullName);
  const pitcher = lastName(pool.getMeta(ev.pitcherIndex).fullName);
  const where = ev.fielderPos ? SPOKEN_POSITION[ev.fielderPos] : 'in the infield';

  switch (ev.code) {
    case 'called_strike':
      return `Hank Mercer: ${pitcher} catches the black and ${batter} gives the umpire a long, quiet look. Strike called.`;
    case 'swinging_strike':
      return `Hank Mercer: ${batter} lunges and comes up empty. ${pitcher} had the tail on that one.`;
    case 'ball':
      return `Hank Mercer: ${pitcher} yanks one into the dirt and the catcher has to smother it. Ball.`;
    case 'foul_ball':
      return `Hank Mercer: Rattles off the screen behind the plate. Foul ball, and some kid in the front row is going home happy.`;
    case 'walk':
      return `Hank Mercer: Misses low for ball four. ${pitcher} is losing the release point and the bullpen gate is finally creaking open.`;
    case 'strikeout_looking':
      return `Hank Mercer: ${pitcher} paints the outer black. ${batter} never moved the ash off the shoulder.`;
    case 'strikeout_swinging':
      return `Hank Mercer: ${pitcher} pulls the string and ${batter} swings through nothing but warm evening air.`;
    case 'infield_fly_out':
      return `Hank Mercer: Mile-high pop on the skin and the umpire points skyward for the infield fly before anybody tries getting cute.`;
    case 'fly_out':
      return `Hank Mercer: ${batter} gets under it. Lazy fly, settles into the leather ${where}, and the crowd barely stirs.`;
    case 'ground_out':
      return `Hank Mercer: One-hopper over the red clay, fielded clean ${where} and thrown across. ${batter} is out by a step.`;
    case 'double_play':
      return `Hank Mercer: Turned clean across the bag. Two gone, and ${pitcher} gets out of it on a tired arm.`;
    case 'single':
      return `Hank Mercer: ${batter} pokes one through the hole for a base hit, and the regulars behind the dugout are on their feet.`;
    case 'bad_hop_single':
      return `Hank Mercer: Found a pebble on the lip of the red clay and kicked sideways past the leather ${where}. Ugly counts the same in the box score.`;
    case 'booted_error':
      return `Hank Mercer: That red clay has not seen a drag screen since Tuesday. It skips right off the leather ${where}, the scorer rules it an error, and ${pitcher} just stares at the dirt.`;
    case 'wild_throw_error':
      return `Hank Mercer: Rushed the transfer ${where} and air-mailed it into the beer signage down the line.`;
    case 'double':
      return `Hank Mercer: ${batter} splits the gap and stands on second with a double, dust still settling around the bag.`;
    case 'tin_wall_double':
      return `Hank Mercer: ${batter} smokes a liner off the corrugated tin in right! Woke up half the fairgrounds. Stand-up double.`;
    case 'triple':
      return `Hank Mercer: ${batter} turns on the jets and slides into third ahead of the throw. That is a triple, and a lot of red dirt in the air.`;
    case 'home_run': {
      const distance =
        ev.distanceFeet !== undefined ? `${Math.round(ev.distanceFeet)} feet` : 'a long, long way';
      return `Hank Mercer: ${batter} gets the barrel head out. ${distance[0]!.toUpperCase()}${distance.slice(1)} over the wall and out toward the gravel lot.`;
    }
    default: {
      const unhandled: never = ev.code;
      void unhandled;
      return `Hank Mercer: ${batter} against ${pitcher}. ${ev.description}`;
    }
  }
}
