import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
// jsdom ships no typings and @types/jsdom is not a devDependency. Once it is added, tsc flags this directive as
// unused and it can simply be deleted.
// @ts-expect-error TS7016
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DUGOUT_DILEMMAS, type DugoutDilemma } from '../../src/events/dugout-events';
import { createDefaultClubs } from '../../src/sim/clubs-data';
import { STRIKE_ZONE } from '../../src/sim/coordinates';
import { MatchRulesEngine, type GameMode, type MatchSimSnapshot } from '../../src/sim/rules-engine';
import { BroadcastHud, escapeHtml, type HudCallbacks, type HudFrameExtras } from '../../src/ui/broadcast-hud';
import { InputController } from '../../src/ui/input-controller';
import {
  buildFallbackPortraitDataUri,
  buildGeminiPortraitPrompt,
  resetPortraitCache,
  resolvePortraitSrc,
} from '../../src/ui/portraits';

const SHELL = '<!doctype html><html><body><div id="root"></div></body></html>';

const openDom = () => {
  const { window } = new JSDOM(SHELL);
  return { window, root: window.document.getElementById('root')! as HTMLElement };
};

afterEach(() => {
  vi.unstubAllGlobals();
  resetPortraitCache();
});

describe('2K Portrait Pipeline, 1P/2P/Gamepad InputController & Regional Broadcast HUD', () => {
  it('constructs photorealistic normal-proportioned 35mm scouting portrait prompts and instant fallback URIs', () => {
    const { pool, clubs } = createDefaultClubs();
    const meta = pool.getMeta(clubs[0].battingOrderIndices[0]!);
    const prompt = buildGeminiPortraitPrompt(meta, clubs[0]);
    expect(prompt).toContain('35mm sports photography');
    expect(prompt).toContain('natural anatomical human head proportions');
    const fallback = buildFallbackPortraitDataUri(meta, clubs[0]);
    expect(fallback.startsWith('data:image/svg+xml;utf8,')).toBe(true);
  });

  it('supports independent 1P (WASD) and 2P (Arrow keys) aiming reticles plus gamepad disconnect alerts', () => {
    const { window } = openDom();
    const target = window as unknown as Window;
    let disconnected = false;
    const input = new InputController(target, () => {
      disconnected = true;
    });
    input.handleKeyDown('KeyD');
    input.stepReticles(0.1);
    expect(input.getPlayer1Aim()[0]).toBeGreaterThan(0);

    input.handleKeyDown('ArrowLeft');
    input.stepReticles(0.1);
    expect(input.getPlayer2Aim()[0]).toBeLessThan(0);

    window.dispatchEvent(new window.Event('gamepaddisconnected'));
    expect(disconnected).toBe(true);
    input.dispose();
  });

  it('renders scorebug, scouting portrait card, and count LEDs without DOM errors', () => {
    const { root } = openDom();
    const { pool, clubs } = createDefaultClubs();
    const engine = new MatchRulesEngine({
      mode: 'exhibition_1p',
      stadiumId: 'washita_municipal',
      awayClub: clubs[1],
      homeClub: clubs[0],
      pool,
    });
    const hud = new BroadcastHud(root, pool, clubs[1], clubs[0], {
      onSelectMode: () => {},
      onSelectStadium: () => {},
      onSelectCamera: () => {},
      onSelectQuality: () => {},
      onPitchAction: () => {},
      onSwingAction: () => {},
      onDugoutChoice: () => {},
    });
    hud.render(engine.getSnapshot(), {
      aimXY: [0, 0.78],
      selectedPitch: 'four_seam',
      lastPitchMph: 91.4,
      boothCaption: 'Hank Mercer: First pitch fastball on the black.',
      quality: 'integrated',
      cameraMode: 'batter',
    });
    expect(root.textContent).toContain('IRN');
    expect(root.textContent).toContain('WSH');
    expect(root.textContent).toContain('91.4 MPH');
  });
});

describe('InputController', () => {
  const setup = () => {
    const { window } = openDom();
    const input = new InputController(window as unknown as Window);
    const triggers: Array<[1 | 2, boolean]> = [];
    input.bindActionHandler((player, power) => triggers.push([player, power]));
    return { window, input, triggers };
  };

  const key = (window: ReturnType<typeof openDom>['window'], type: 'keydown' | 'keyup', code: string, repeat = false) =>
    window.dispatchEvent(new window.KeyboardEvent(type, { code, repeat }));

  it('maps 1-5 to the pitch arsenal', () => {
    const { input } = setup();
    expect(input.currentPitchSelection).toBe('four_seam');
    input.handleKeyDown('Digit3');
    expect(input.currentPitchSelection).toBe('curveball');
    input.handleKeyDown('Digit5');
    expect(input.currentPitchSelection).toBe('changeup');
  });

  it('steers each reticle on its own keys and stops when the key is released', () => {
    const { window, input } = setup();
    key(window, 'keydown', 'KeyW');
    key(window, 'keydown', 'ArrowRight');
    input.stepReticles(0.1);

    expect(input.getPlayer1Aim()[1]).toBeGreaterThan(0.78);
    expect(input.getPlayer1Aim()[0]).toBe(0);
    expect(input.getPlayer2Aim()[0]).toBeGreaterThan(0);
    expect(input.getPlayer2Aim()[1]).toBe(0.78);

    key(window, 'keyup', 'KeyW');
    const before = input.getPlayer1Aim();
    input.stepReticles(0.1);
    expect(input.getPlayer1Aim()).toEqual(before);
  });

  it('keeps both reticles within the strike zone plus a 14 cm miss margin', () => {
    const { input } = setup();
    for (const code of ['KeyA', 'KeyS', 'ArrowLeft', 'ArrowDown']) input.handleKeyDown(code);
    input.stepReticles(30);
    for (const aim of [input.getPlayer1Aim(), input.getPlayer2Aim()]) {
      expect(aim[0]).toBeCloseTo(-(STRIKE_ZONE.halfWidthX + 0.14), 6);
      expect(aim[1]).toBeCloseTo(STRIKE_ZONE.bottomY - 0.14, 6);
    }
    for (const code of ['KeyD', 'KeyW', 'ArrowRight', 'ArrowUp']) input.handleKeyDown(code);
    input.handleKeyUp('KeyA');
    input.handleKeyUp('KeyS');
    input.handleKeyUp('ArrowLeft');
    input.handleKeyUp('ArrowDown');
    input.stepReticles(60);
    for (const aim of [input.getPlayer1Aim(), input.getPlayer2Aim()]) {
      expect(aim[0]).toBeCloseTo(STRIKE_ZONE.halfWidthX + 0.14, 6);
      expect(aim[1]).toBeCloseTo(STRIKE_ZONE.topY + 0.14, 6);
    }
  });

  it('hands out aim copies so callers cannot steer the reticle by mutation', () => {
    const { input } = setup();
    const aim = input.getPlayer1Aim();
    aim[0] = 9;
    expect(input.getPlayer1Aim()[0]).toBe(0);
  });

  it('routes Space/F/Enter to the right player and swing power', () => {
    const { input, triggers } = setup();
    input.handleKeyDown('Space');
    input.handleKeyUp('Space');
    input.handleKeyDown('ShiftLeft');
    input.handleKeyDown('Space');
    input.handleKeyUp('Space');
    input.handleKeyUp('ShiftLeft');
    input.handleKeyDown('KeyF');
    input.handleKeyDown('Enter');
    input.handleKeyUp('Enter');
    input.handleKeyDown('ShiftRight');
    input.handleKeyDown('Enter');

    expect(triggers).toEqual([
      [1, false],
      [1, true],
      [1, true],
      [2, false],
      [2, true],
    ]);
  });

  it('ignores OS key auto-repeat so holding Space is one swing, not a machine gun', () => {
    const { window, triggers } = setup();
    key(window, 'keydown', 'Space');
    key(window, 'keydown', 'Space', true);
    key(window, 'keydown', 'Space', true);
    expect(triggers).toHaveLength(1);

    key(window, 'keyup', 'Space');
    key(window, 'keydown', 'Space');
    expect(triggers).toHaveLength(2);
  });

  it('forgets held keys when the window loses focus', () => {
    const { window, input } = setup();
    key(window, 'keydown', 'KeyD');
    window.dispatchEvent(new window.Event('blur'));
    input.stepReticles(0.5);
    expect(input.getPlayer1Aim()[0]).toBe(0);
  });

  it('stops listening after dispose', () => {
    const { window, input, triggers } = setup();
    let disconnects = 0;
    const watched = new InputController(window as unknown as Window, () => disconnects++);
    watched.dispose();
    input.dispose();

    key(window, 'keydown', 'KeyD');
    key(window, 'keydown', 'Space');
    window.dispatchEvent(new window.Event('gamepaddisconnected'));
    input.stepReticles(0.5);

    expect(input.getPlayer1Aim()[0]).toBe(0);
    expect(triggers).toHaveLength(0);
    expect(disconnects).toBe(0);
  });

  describe('gamepads', () => {
    interface FakePad {
      axes: number[];
      buttons: Array<{ pressed: boolean }>;
    }
    const makePad = (): FakePad => ({
      axes: [0, 0],
      buttons: [{ pressed: false }, { pressed: false }, { pressed: false }],
    });
    const plugIn = (window: ReturnType<typeof openDom>['window'], pads: Array<FakePad | null>) =>
      Object.defineProperty(window.navigator, 'getGamepads', { value: () => pads, configurable: true });

    it('steers with the stick past a deadzone (stick-up raises the aim)', () => {
      const { window, input } = setup();
      const pad = makePad();
      plugIn(window, [pad]);

      pad.axes = [0.1, -0.1];
      input.stepReticles(0.1);
      expect(input.getPlayer1Aim()).toEqual([0, 0.78]);

      pad.axes = [1, -1];
      input.stepReticles(0.1);
      expect(input.getPlayer1Aim()[0]).toBeGreaterThan(0);
      expect(input.getPlayer1Aim()[1]).toBeGreaterThan(0.78);
    });

    it('fires once per press, not once per frame the button is held', () => {
      const { window, input, triggers } = setup();
      const pad = makePad();
      plugIn(window, [pad]);

      pad.buttons[0]!.pressed = true;
      for (let frame = 0; frame < 5; frame++) input.stepReticles(1 / 60);
      expect(triggers).toEqual([[1, false]]);

      pad.buttons[0]!.pressed = false;
      input.stepReticles(1 / 60);
      pad.buttons[0]!.pressed = true;
      input.stepReticles(1 / 60);
      expect(triggers).toEqual([
        [1, false],
        [1, false],
      ]);
    });

    it('maps the power button on pad 1 and the second pad to player 2', () => {
      const { window, input, triggers } = setup();
      const pad1 = makePad();
      const pad2 = makePad();
      plugIn(window, [pad1, pad2]);

      pad1.buttons[2]!.pressed = true;
      pad2.buttons[0]!.pressed = true;
      pad2.axes = [-1, 0];
      input.stepReticles(0.1);

      expect(triggers).toEqual([
        [1, true],
        [2, false],
      ]);
      expect(input.getPlayer2Aim()[0]).toBeLessThan(0);
    });

    it('tolerates empty slots and browsers without a gamepad API', () => {
      const { window, input } = setup();
      plugIn(window, [null, null]);
      expect(() => input.stepReticles(0.1)).not.toThrow();
      Object.defineProperty(window.navigator, 'getGamepads', { value: undefined, configurable: true });
      expect(() => input.stepReticles(0.1)).not.toThrow();
    });
  });
});

describe('BroadcastHud', () => {
  const noop = () => {};
  const makeCallbacks = (over: Partial<HudCallbacks> = {}): HudCallbacks => ({
    onSelectMode: noop,
    onSelectStadium: noop,
    onSelectCamera: noop,
    onSelectQuality: noop,
    onPitchAction: noop,
    onSwingAction: noop,
    onDugoutChoice: noop,
    ...over,
  });
  const baseExtras: HudFrameExtras = {
    aimXY: [0, 0.78],
    selectedPitch: 'four_seam',
    lastPitchMph: 88.0,
    boothCaption: 'Hank Mercer: Play ball.',
    quality: 'integrated',
    cameraMode: 'batter',
  };

  const setupHud = (mode: GameMode = 'exhibition_1p', callbacks: Partial<HudCallbacks> = {}) => {
    const { window, root } = openDom();
    const { pool, clubs } = createDefaultClubs();
    const engine = new MatchRulesEngine({
      mode,
      stadiumId: 'washita_municipal',
      awayClub: clubs[1],
      homeClub: clubs[0],
      pool,
    });
    const hud = new BroadcastHud(root, pool, clubs[1], clubs[0], makeCallbacks(callbacks));
    return { window, root, pool, clubs, engine, hud, snap: engine.getSnapshot() };
  };

  it('shows the batter card, count, outs, bases and an honest AVG for a player with no at-bats', () => {
    const { root, hud, snap, pool, clubs } = setupHud();
    hud.render(snap, baseExtras);
    const text = root.textContent ?? '';
    const batter = pool.getMeta(clubs[1].battingOrderIndices[0]!);
    expect(text).toContain(`#${batter.jerseyNumber} ${batter.fullName}`);
    expect(text).toContain('TOP 1');
    expect(text).toContain('0 OUT');
    expect(text).toContain('0-0');
    expect(text).toContain('AVG .---');
    expect(text).toContain('FOUR SEAM');
  });

  it('computes AVG from real at-bats and lists occupied bases', () => {
    const { root, hud, snap, pool } = setupHud();
    pool.atBats[snap.currentBatterIndex] = 4;
    pool.hits[snap.currentBatterIndex] = 1;
    const withRunners: MatchSimSnapshot = {
      ...snap,
      bases: { first: snap.currentBatterIndex, second: null, third: snap.currentPitcherIndex },
    };
    hud.render(withRunners, baseExtras);
    expect(root.textContent).toContain('AVG .250');
    expect(root.textContent).toContain('BASES: 1B · 3B');
  });

  it('pins the reticle to the strike zone box: edges at 0%/100%, outside the box when it misses', () => {
    const { root, hud, snap } = setupHud();
    const reticleAt = (x: number, y: number) => {
      hud.render(snap, { ...baseExtras, aimXY: [x, y] });
      const el = root.querySelector<HTMLElement>('.rd-reticle')!;
      return { left: parseFloat(el.style.left), top: parseFloat(el.style.top) };
    };
    const midY = (STRIKE_ZONE.bottomY + STRIKE_ZONE.topY) / 2;

    const center = reticleAt(0, midY);
    expect(center.left).toBeCloseTo(50, 0);
    expect(center.top).toBeCloseTo(50, 0);

    const topLeft = reticleAt(-STRIKE_ZONE.halfWidthX, STRIKE_ZONE.topY);
    expect(topLeft.left).toBeCloseTo(0, 0);
    expect(topLeft.top).toBeCloseTo(0, 0);

    const bottomRight = reticleAt(STRIKE_ZONE.halfWidthX, STRIKE_ZONE.bottomY);
    expect(bottomRight.left).toBeCloseTo(100, 0);
    expect(bottomRight.top).toBeCloseTo(100, 0);

    const miss = reticleAt(STRIKE_ZONE.halfWidthX + 0.1, STRIKE_ZONE.bottomY - 0.1);
    expect(miss.left).toBeGreaterThan(100);
    expect(miss.top).toBeGreaterThan(100);
  });

  it('reflects the active mode, stadium, camera and graphics preset in the selectors', () => {
    const { root, hud, snap } = setupHud();
    hud.render(snap, { ...baseExtras, cameraMode: 'pitcher', quality: 'ultra' });
    expect(root.querySelector<HTMLSelectElement>('#rd-mode-sel')!.value).toBe('exhibition_1p');
    expect(root.querySelector<HTMLSelectElement>('#rd-stadium-sel')!.value).toBe('washita_municipal');
    expect(root.querySelector<HTMLSelectElement>('#rd-cam-sel')!.value).toBe('pitcher');
    expect(root.querySelector<HTMLSelectElement>('#rd-qual-sel')!.value).toBe('ultra');
  });

  it('shows the derby tally instead of the radar label in Home Run Derby', () => {
    const { root, hud, snap } = setupHud('home_run_derby');
    hud.render(snap, baseExtras);
    expect(root.textContent).toContain(`DERBY HR: ${snap.derbyHomeRuns} (${snap.derbyOutsRemaining} OUTS LEFT)`);
  });

  it('forwards selector changes and button presses to the callbacks', () => {
    const calls: string[] = [];
    const { window, root, hud, snap } = setupHud('exhibition_1p', {
      onSelectMode: (m) => calls.push(`mode:${m}`),
      onSelectStadium: (s) => calls.push(`stadium:${s}`),
      onSelectCamera: (c) => calls.push(`camera:${c}`),
      onSelectQuality: (q) => calls.push(`quality:${q}`),
      onPitchAction: () => calls.push('pitch'),
      onSwingAction: (power) => calls.push(`swing:${power}`),
    });
    hud.render(snap, baseExtras);

    const choose = (selector: string, value: string) => {
      const el = root.querySelector<HTMLSelectElement>(selector)!;
      el.value = value;
      el.dispatchEvent(new window.Event('change', { bubbles: true }));
    };
    choose('#rd-mode-sel', 'home_run_derby');
    choose('#rd-stadium-sel', 'ironworks_fairgrounds');
    choose('#rd-cam-sel', 'broadcast_high');
    choose('#rd-qual-sel', 'balanced');
    root.querySelector<HTMLElement>('#rd-pitch-btn')!.click();
    root.querySelector<HTMLElement>('#rd-swing-btn')!.click();
    root.querySelector<HTMLElement>('#rd-power-btn')!.click();

    expect(calls).toEqual([
      'mode:home_run_derby',
      'stadium:ironworks_fairgrounds',
      'camera:broadcast_high',
      'quality:balanced',
      'pitch',
      'swing:false',
      'swing:true',
    ]);
  });

  it('does not rebuild the DOM (and kill an open dropdown) when nothing on screen changed', () => {
    const { root, hud, snap } = setupHud();
    hud.render(snap, baseExtras);
    const firstSelect = root.querySelector('#rd-mode-sel');
    hud.render(snap, baseExtras);
    expect(root.querySelector('#rd-mode-sel')).toBe(firstSelect);

    hud.render(snap, { ...baseExtras, lastPitchMph: 93.2 });
    expect(root.querySelector('#rd-mode-sel')).not.toBe(firstSelect);
    expect(root.textContent).toContain('93.2 MPH');
  });

  describe('HTML escaping', () => {
    it('escapeHtml neutralizes markup, quotes and ampersands', () => {
      expect(escapeHtml(`<b onclick="x()">Tom & 'Jerry'</b>`)).toBe(
        '&lt;b onclick=&quot;x()&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/b&gt;',
      );
    });

    it('renders hostile booth captions, controller warnings and athlete names as plain text', () => {
      const { root, hud, snap, pool } = setupHud();
      const batter = pool.getMeta(snap.currentBatterIndex);
      batter.fullName = `Ty "Hammer" O'Neil <i>III</i>`;

      hud.render(snap, {
        ...baseExtras,
        boothCaption: '<img src=x onerror=alert(1)> & <script>alert(2)</script>',
        controllerWarning: '<b>Pad 2</b> unplugged',
      });

      expect(root.querySelector('script')).toBeNull();
      expect(root.querySelector('img[onerror]')).toBeNull();
      expect(root.querySelector('.rd-booth-ticker b')).toBeNull();
      expect(root.querySelector('.rd-player-meta i')).toBeNull();
      expect(root.textContent).toContain('<img src=x onerror=alert(1)> & <script>alert(2)</script>');
      expect(root.textContent).toContain('<b>Pad 2</b> unplugged');
      expect(root.querySelector('.rd-player-meta h3')!.textContent).toContain(`Ty "Hammer" O'Neil <i>III</i>`);
      expect(root.querySelector('#rd-active-portrait')!.getAttribute('alt')).toBe(
        `Ty "Hammer" O'Neil <i>III</i> scouting portrait`,
      );
    });

    it('renders hostile dilemma copy as plain text and hides the risk tags', () => {
      const { root, hud, snap } = setupHud();
      const base = DUGOUT_DILEMMAS[0]!;
      const hostile: DugoutDilemma = {
        ...base,
        title: '<u>Title</u>',
        situation: '<script>alert(3)</script> "quoted"',
        choices: [
          { ...base.choices[0], label: '<button id="evil">Take it</button>' },
          base.choices[1],
          base.choices[2],
        ],
      };
      hud.render(snap, { ...baseExtras, activeDilemma: hostile });

      expect(root.querySelector('script')).toBeNull();
      expect(root.querySelector('#evil')).toBeNull();
      expect(root.querySelector('.rd-dugout-modal u')).toBeNull();
      expect(root.querySelector('.rd-dugout-modal')!.textContent).toContain('<u>Title</u>');
    });
  });

  describe('dugout modal', () => {
    it('is absent without a dilemma, and lists every choice when one is active', () => {
      const { root, hud, snap } = setupHud();
      hud.render(snap, baseExtras);
      expect(root.querySelector('#rd-dugout-modal')).toBeNull();

      const dilemma = DUGOUT_DILEMMAS[2]!;
      hud.render(snap, { ...baseExtras, activeDilemma: dilemma });
      const modal = root.querySelector('#rd-dugout-modal')!;
      expect(modal.querySelector('[role="dialog"][aria-modal="true"]')).not.toBeNull();
      expect(modal.textContent).toContain(dilemma.title);
      const buttons = [...root.querySelectorAll('.rd-choice-btn')];
      expect(buttons).toHaveLength(dilemma.choices.length);
      expect(buttons.length).toBeGreaterThanOrEqual(3);
      dilemma.choices.forEach((choice, i) => expect(buttons[i]!.textContent).toContain(choice.label));
      expect(modal.innerHTML).not.toMatch(/substance|scandal|discipline|riskTag|risk-tag/i);
    });

    it('reports the clicked choice index', () => {
      const picked: number[] = [];
      const { root, hud, snap } = setupHud('exhibition_1p', { onDugoutChoice: (i) => picked.push(i) });
      hud.render(snap, { ...baseExtras, activeDilemma: DUGOUT_DILEMMAS[0]! });
      root.querySelectorAll<HTMLElement>('.rd-choice-btn')[2]!.click();
      root.querySelectorAll<HTMLElement>('.rd-choice-btn')[0]!.click();
      expect(picked).toEqual([2, 0]);
    });
  });

  describe('portrait upgrade', () => {
    class FakeImage {
      static instances: FakeImage[] = [];
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private current = '';
      constructor() {
        FakeImage.instances.push(this);
      }
      set src(value: string) {
        this.current = value;
      }
      get src(): string {
        return this.current;
      }
    }

    it('swaps the real photo into the card once it loads', () => {
      FakeImage.instances = [];
      vi.stubGlobal('Image', FakeImage);
      const { root, hud, snap, pool } = setupHud();
      hud.render(snap, baseExtras);
      const el = root.querySelector<HTMLImageElement>('#rd-active-portrait')!;
      expect(el.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);

      const key = pool.getMeta(snap.currentBatterIndex).portraitKey;
      expect(FakeImage.instances[0]!.src).toBe(`./assets/portraits/${key}.jpg`);
      FakeImage.instances[0]!.onload?.();
      expect(root.querySelector('#rd-active-portrait')!.getAttribute('src')).toBe(`./assets/portraits/${key}.jpg`);

      // the cached upgrade survives the next full re-render
      hud.render(snap, { ...baseExtras, lastPitchMph: 95 });
      expect(root.querySelector('#rd-active-portrait')!.getAttribute('src')).toBe(`./assets/portraits/${key}.jpg`);
    });

    it('never pastes a late photo onto the next batter’s card', () => {
      FakeImage.instances = [];
      vi.stubGlobal('Image', FakeImage);
      const { root, hud, snap, pool, clubs } = setupHud();
      hud.render(snap, baseExtras);
      const slowProbe = FakeImage.instances[0]!;

      const nextBatter = clubs[1].battingOrderIndices[1]!;
      expect(nextBatter).not.toBe(snap.currentBatterIndex);
      hud.render({ ...snap, currentBatterIndex: nextBatter }, baseExtras);
      const nextSrcBefore = root.querySelector('#rd-active-portrait')!.getAttribute('src');
      expect(nextSrcBefore).toMatch(/^data:image\/svg\+xml/);

      slowProbe.onload?.();
      expect(root.querySelector('#rd-active-portrait')!.getAttribute('src')).toBe(nextSrcBefore);
      expect(pool.getMeta(nextBatter).portraitKey).not.toBe(pool.getMeta(snap.currentBatterIndex).portraitKey);
    });
  });

  it('only uses CSS classes that styles.css actually defines', () => {
    const css = readFileSync(fileURLToPath(new URL('../../src/ui/styles.css', import.meta.url)), 'utf8');
    const { root, hud, snap } = setupHud();
    hud.render(snap, { ...baseExtras, activeDilemma: DUGOUT_DILEMMAS[0]!, controllerWarning: 'Pad lost' });

    const used = new Set<string>();
    root.querySelectorAll('[class]').forEach((el) => el.classList.forEach((c) => used.add(c)));
    expect(used.size).toBeGreaterThan(10);
    for (const cls of used) {
      expect(css, `missing .${cls} in styles.css`).toMatch(new RegExp(`\\.${cls}(?![\\w-])`));
    }
  });
});

describe('Portrait pipeline', () => {
  class FakeProbe {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private current = '';
    constructor(private readonly log: string[]) {}
    set src(value: string) {
      this.current = value;
      this.log.push(value);
    }
    get src(): string {
      return this.current;
    }
  }

  const harness = () => {
    const requested: string[] = [];
    const probes: FakeProbe[] = [];
    const createImage = (): HTMLImageElement => {
      const probe = new FakeProbe(requested);
      probes.push(probe);
      return probe as unknown as HTMLImageElement;
    };
    const { pool, clubs } = createDefaultClubs();
    const athlete = pool.getMeta(clubs[0].battingOrderIndices[0]!);
    return { requested, probes, createImage, athlete, club: clubs[0] };
  };

  it('answers instantly with the SVG scouting portrait while the real photo is probed .jpg first', () => {
    const { requested, createImage, athlete, club } = harness();
    const upgrades: string[] = [];
    const src = resolvePortraitSrc(athlete, club, (url) => upgrades.push(url), createImage);

    expect(src).toBe(buildFallbackPortraitDataUri(athlete, club));
    expect(requested).toEqual([`./assets/portraits/${athlete.portraitKey}.jpg`]);
    expect(upgrades).toEqual([]);
  });

  it('upgrades to the .jpg the moment it loads and keeps serving it afterwards', () => {
    const { requested, probes, createImage, athlete, club } = harness();
    const upgrades: string[] = [];
    resolvePortraitSrc(athlete, club, (url) => upgrades.push(url), createImage);
    probes[0]!.onload?.();

    const jpg = `./assets/portraits/${athlete.portraitKey}.jpg`;
    expect(upgrades).toEqual([jpg]);
    expect(requested).toEqual([jpg]);
    expect(resolvePortraitSrc(athlete, club, undefined, createImage)).toBe(jpg);
    expect(requested).toEqual([jpg]);
  });

  it('falls back to .png when the .jpg is missing, then upgrades to the .png', () => {
    const { requested, probes, createImage, athlete, club } = harness();
    const upgrades: string[] = [];
    resolvePortraitSrc(athlete, club, (url) => upgrades.push(url), createImage);
    probes[0]!.onerror?.();

    const png = `./assets/portraits/${athlete.portraitKey}.png`;
    expect(requested).toEqual([`./assets/portraits/${athlete.portraitKey}.jpg`, png]);
    expect(upgrades).toEqual([]);
    probes[1]!.onload?.();
    expect(upgrades).toEqual([png]);
    expect(resolvePortraitSrc(athlete, club, undefined, createImage)).toBe(png);
  });

  it('stays on the SVG, and stops probing, when neither photo exists', () => {
    const { requested, probes, createImage, athlete, club } = harness();
    const upgrades: string[] = [];
    resolvePortraitSrc(athlete, club, (url) => upgrades.push(url), createImage);
    probes[0]!.onerror?.();
    probes[1]!.onerror?.();

    expect(upgrades).toEqual([]);
    expect(requested).toHaveLength(2);
    const fallback = buildFallbackPortraitDataUri(athlete, club);
    expect(resolvePortraitSrc(athlete, club, undefined, createImage)).toBe(fallback);
    expect(requested).toHaveLength(2);
  });

  it('shares one in-flight probe across per-frame callers and notifies every one of them', () => {
    const { requested, probes, createImage, athlete, club } = harness();
    const first: string[] = [];
    const second: string[] = [];
    resolvePortraitSrc(athlete, club, (url) => first.push(url), createImage);
    resolvePortraitSrc(athlete, club, (url) => second.push(url), createImage);
    expect(requested).toHaveLength(1);

    probes[0]!.onload?.();
    expect(first).toHaveLength(1);
    expect(second).toEqual(first);
  });

  it('degrades to the SVG when there is no Image constructor (node, tests, SSR)', () => {
    const { athlete, club } = harness();
    expect(resolvePortraitSrc(athlete, club)).toBe(buildFallbackPortraitDataUri(athlete, club));
  });

  it('describes position, club kit and skin tone in the photo-shoot prompt', () => {
    const { athlete, club } = harness();
    const prompt = buildGeminiPortraitPrompt(athlete, club);
    expect(prompt).toContain(athlete.fullName);
    expect(prompt).toContain('center fielder');
    expect(prompt).not.toMatch(/\bCF\b/);
    expect(prompt).toContain(club.primaryHex);
    expect(prompt).toContain(athlete.skinToneHex);
  });

  it('builds a well-formed fallback SVG even for names with markup characters', () => {
    const { athlete, club } = harness();
    const uri = buildFallbackPortraitDataUri({ ...athlete, fullName: '<Ty> & "Bo"' }, club);
    const svg = decodeURIComponent(uri.slice('data:image/svg+xml;utf8,'.length));
    expect(svg).toContain('<svg');
    expect(svg).toContain(`#${athlete.jerseyNumber}`);
    expect(svg).not.toContain('<Ty>');
    expect(svg).not.toContain('&amp;amp;');
    const parsed = new JSDOM(svg, { contentType: 'image/svg+xml' });
    expect(parsed.window.document.querySelector('parsererror')).toBeNull();
  });

  it('ships real photos at the exact paths the loader probes for the starting pitchers and sluggers', () => {
    const { pool, clubs } = createDefaultClubs();
    const keys = clubs.flatMap((c) => c.rosterIndices.map((i) => pool.getMeta(i).portraitKey));
    for (const shipped of ['tommy_vance', 'caleb_harrell', 'boone_callahan']) {
      expect(keys).toContain(shipped);
      const file = fileURLToPath(new URL(`../../public/assets/portraits/${shipped}.jpg`, import.meta.url));
      expect(existsSync(file), `${shipped}.jpg should exist`).toBe(true);
    }
  });
});

describe('generate-portraits-manifest', () => {
  const scriptUrl = pathToFileURL(fileURLToPath(new URL('../../scripts/generate-portraits-manifest.mjs', import.meta.url))).href;

  it('indexes only image files, sorted, and never indexes its own manifest', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rd-portraits-'));
    try {
      for (const f of ['zed_cole.png', 'amy_ng.jpg', 'mid_case.webp', 'notes.txt', 'manifest.json', 'UPPER.JPG']) {
        writeFileSync(join(dir, f), 'x');
      }
      const mod = (await import(/* @vite-ignore */ scriptUrl)) as {
        buildPortraitManifest(dir: string): Promise<{ count: number; files: string[] }>;
      };
      const manifest = await mod.buildPortraitManifest(dir);
      // plain code-unit order (uppercase first) keeps the manifest identical on every machine and locale
      expect(manifest.files).toEqual(['UPPER.JPG', 'amy_ng.jpg', 'mid_case.webp', 'zed_cole.png']);
      expect(manifest.count).toBe(4);
      expect(Object.keys(manifest)).not.toContain('generatedAt');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
