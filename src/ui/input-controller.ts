import { STRIKE_ZONE } from '../sim/coordinates';
import type { PitchType } from '../sim/roster-pool';

type Aim = [number, number];
type ActionHandler = (player: 1 | 2, powerMode: boolean) => void;

const PITCH_HOTKEYS: Record<string, PitchType> = {
  Digit1: 'four_seam',
  Digit2: 'two_seam',
  Digit3: 'curveball',
  Digit4: 'slider',
  Digit5: 'changeup',
};

const STICK_DEADZONE = 0.15;
const AIM_MARGIN_M = 0.14;
const AIM_SPEED_X = 0.55;
const AIM_SPEED_Y = 0.65;
const CENTER_OF_ZONE_Y = (STRIKE_ZONE.bottomY + STRIKE_ZONE.topY) / 2;

// Face-button 0 is the plain action, button 2 the power action; pad N drives player N + 1.
const PAD_ACTIONS: ReadonlyArray<{ button: number; power: boolean }> = [
  { button: 0, power: false },
  { button: 2, power: true },
];

export class InputController {
  private readonly keysDown = new Set<string>();
  // Pad buttons currently held, so a held button fires once instead of once per frame
  private readonly padButtonsHeld = new Set<string>();
  private readonly p1Aim: Aim = [0, CENTER_OF_ZONE_Y];
  private readonly p2Aim: Aim = [0, CENTER_OF_ZONE_Y];
  private selectedPitch: PitchType = 'four_seam';
  private onPitchOrSwingTrigger: ActionHandler | null = null;

  constructor(
    private readonly win: Window = window,
    private readonly onGamepadDisconnected?: () => void,
  ) {
    this.win.addEventListener('keydown', this.onWindowKeyDown as EventListener);
    this.win.addEventListener('keyup', this.onWindowKeyUp as EventListener);
    this.win.addEventListener('blur', this.onWindowBlur);
    this.win.addEventListener('gamepaddisconnected', this.onPadLost as EventListener);
  }

  bindActionHandler(fn: ActionHandler): void {
    this.onPitchOrSwingTrigger = fn;
  }

  get currentPitchSelection(): PitchType {
    return this.selectedPitch;
  }

  getPlayer1Aim(): [number, number] {
    return [...this.p1Aim];
  }

  getPlayer2Aim(): [number, number] {
    return [...this.p2Aim];
  }

  handleKeyDown(code: string): void {
    this.keysDown.add(code);
    const mappedPitch = PITCH_HOTKEYS[code];
    if (mappedPitch) {
      this.selectedPitch = mappedPitch;
    }
    if (code === 'Space') {
      this.onPitchOrSwingTrigger?.(1, this.keysDown.has('ShiftLeft'));
    } else if (code === 'KeyF') {
      this.onPitchOrSwingTrigger?.(1, true);
    } else if (code === 'Enter') {
      this.onPitchOrSwingTrigger?.(2, this.keysDown.has('ShiftRight'));
    }
  }

  handleKeyUp(code: string): void {
    this.keysDown.delete(code);
  }

  stepReticles(dt: number): void {
    const speedX = AIM_SPEED_X * dt;
    const speedY = AIM_SPEED_Y * dt;

    // Player 1: WASD
    if (this.keysDown.has('KeyA')) this.p1Aim[0] -= speedX;
    if (this.keysDown.has('KeyD')) this.p1Aim[0] += speedX;
    if (this.keysDown.has('KeyW')) this.p1Aim[1] += speedY;
    if (this.keysDown.has('KeyS')) this.p1Aim[1] -= speedY;

    // Player 2: Arrow Keys
    if (this.keysDown.has('ArrowLeft')) this.p2Aim[0] -= speedX;
    if (this.keysDown.has('ArrowRight')) this.p2Aim[0] += speedX;
    if (this.keysDown.has('ArrowUp')) this.p2Aim[1] += speedY;
    if (this.keysDown.has('ArrowDown')) this.p2Aim[1] -= speedY;

    this.pollGamepads(speedX, speedY);

    this.clampAim(this.p1Aim);
    this.clampAim(this.p2Aim);
  }

  dispose(): void {
    this.win.removeEventListener('keydown', this.onWindowKeyDown as EventListener);
    this.win.removeEventListener('keyup', this.onWindowKeyUp as EventListener);
    this.win.removeEventListener('blur', this.onWindowBlur);
    this.win.removeEventListener('gamepaddisconnected', this.onPadLost as EventListener);
    this.keysDown.clear();
    this.padButtonsHeld.clear();
  }

  private pollGamepads(speedX: number, speedY: number): void {
    const nav = this.win.navigator;
    if (!nav || typeof nav.getGamepads !== 'function') return;
    const pads = nav.getGamepads();
    const aims: readonly Aim[] = [this.p1Aim, this.p2Aim];

    aims.forEach((aim, padIndex) => {
      const pad = pads[padIndex];
      const player: 1 | 2 = padIndex === 0 ? 1 : 2;
      if (pad) {
        const stickX = pad.axes[0] ?? 0;
        const stickY = pad.axes[1] ?? 0;
        if (Math.abs(stickX) > STICK_DEADZONE) aim[0] += stickX * speedX;
        // Stick-up reads negative on every standard mapping, so it raises the aim
        if (Math.abs(stickY) > STICK_DEADZONE) aim[1] -= stickY * speedY;
      }
      for (const { button, power } of PAD_ACTIONS) {
        const id = `${padIndex}:${button}`;
        if (!pad?.buttons[button]?.pressed) {
          this.padButtonsHeld.delete(id);
        } else if (!this.padButtonsHeld.has(id)) {
          this.padButtonsHeld.add(id);
          this.onPitchOrSwingTrigger?.(player, power);
        }
      }
    });
  }

  private clampAim(aim: Aim): void {
    const maxX = STRIKE_ZONE.halfWidthX + AIM_MARGIN_M;
    aim[0] = Math.max(-maxX, Math.min(maxX, aim[0]));
    aim[1] = Math.max(STRIKE_ZONE.bottomY - AIM_MARGIN_M, Math.min(STRIKE_ZONE.topY + AIM_MARGIN_M, aim[1]));
  }

  private readonly onWindowKeyDown = (e: KeyboardEvent): void => {
    // Holding a key makes the OS spam keydown; only the first one is a real press
    if (e.repeat) return;
    this.handleKeyDown(e.code);
  };

  private readonly onWindowKeyUp = (e: KeyboardEvent): void => {
    this.handleKeyUp(e.code);
  };

  // Alt-tabbing away swallows the keyup, which would leave the reticle drifting forever
  private readonly onWindowBlur = (): void => {
    this.keysDown.clear();
  };

  private readonly onPadLost = (): void => {
    this.onGamepadDisconnected?.();
  };
}
